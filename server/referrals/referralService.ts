import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Firestore as AdminFirestore } from "firebase-admin/firestore";
import {
  BillingLineItems,
  DEFAULT_GST_RATE_PCT,
  DEFAULT_MONTHLY_BASE_INR,
  REFERRAL_CONTRIBUTION_PCT,
  REFERRAL_WELCOME_DISCOUNT_PCT,
  calculateBillingBreakdown,
  calculateEffectiveDiscountPct,
  generateImmutableReferralCode,
  getPlanBaseAmountInr,
  hashAntiAbuseSignal,
  normalizeEmailForAntiAbuse,
  sanitizeReferralCode
} from "./billingMath";
import { RealtimeEventHub } from "./realtimeHub";
import {
  BillingProvider,
  LiveProviderSubscriptionSnapshot,
  fetchLiveProviderSubscription,
  syncProviderDiscountState
} from "./providerSync";
import {
  ReferralTreeLedgerService,
  TreeSubscriptionStatus,
  buildDeterministicCustomerId
} from "./referralTreeService";

export type ReferralStatus = "PENDING_PAYMENT" | "ACTIVE" | "CANCELED" | "PAYMENT_FAILED";
export type NotificationCategory = "REFERRAL" | "PAYMENT" | "SUPPORT" | "ADMIN";
export type NotificationEventType =
  | "REFERRAL_SIGNED_UP"
  | "REFERRAL_PAID"
  | "DISCOUNT_INCREASED"
  | "DISCOUNT_REVOKED"
  | "PAYMENT_CONFIRMED"
  | "PAYMENT_FAILED"
  | "COMPLAINT_REGISTERED"
  | "COMPLAINT_RESOLVED"
  | "ADMIN_MESSAGE";

export type DiscountAuditReason =
  | "REFERRAL_ACTIVATED"
  | "REFERRAL_CANCELED"
  | "REFERRAL_PAYMENT_FAILED"
  | "REFERRAL_REACTIVATED";

export interface ReferralUserRecord {
  id: string;
  customer_id?: string;
  email: string;
  normalized_email: string;
  display_name: string;
  referral_code: string;
  referred_by_user_id: string | null;
  referred_by_referral_code?: string | null;
  base_discount_pct: number;
  device_fingerprint_hash: string | null;
  payment_instrument_hash: string | null;
  created_at: number;
  updated_at: number;
}

export interface ReferralRecord {
  id: string;
  referrer_id: string;
  referred_user_id: string;
  referred_display_name: string;
  referred_email_masked: string;
  status: ReferralStatus;
  discount_contribution_pct: number;
  attribution_source: "DEEP_LINK" | "CHECKOUT_CODE";
  activated_at: number | null;
  deactivated_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface UserBillingStateRecord {
  user_id: string;
  provider: BillingProvider;
  provider_subscription_id: string | null;
  subscription_status: "ACTIVE" | "TRIAL" | "CANCELED" | "PAYMENT_FAILED" | "INACTIVE";
  plan_id: string;
  currency: string;
  plan_base_amount: number;
  base_discount_pct: number;
  active_referral_count: number;
  effective_discount_pct: number;
  next_cycle_discount_amount: number;
  next_cycle_discounted_base: number;
  tax_rate_pct: number;
  next_cycle_tax_amount: number;
  platform_fee: number;
  next_cycle_payable_amount: number;
  next_billing_date: number | null;
  updated_at: number;
}

export interface DiscountAuditLogRecord {
  id: string;
  user_id: string;
  trigger_referral_id: string | null;
  event_reason: DiscountAuditReason;
  previous_discount_pct: number;
  new_discount_pct: number;
  previous_payable_amount: number;
  new_payable_amount: number;
  created_at: number;
}

export interface AppNotificationRecord {
  id: string;
  user_id: string;
  category: NotificationCategory;
  event_type: NotificationEventType;
  title: string;
  message: string;
  metadata_json: Record<string, unknown>;
  is_read: boolean;
  created_at: number;
}

export interface WebhookEventRecord {
  event_id: string;
  provider: "DODO" | "REVENUECAT";
  event_type: string;
  payload_json: Record<string, unknown>;
  status: "PROCESSED" | "IGNORED";
  processed_at: number;
}

export interface BillingInvoiceRecord extends BillingLineItems {
  id: string;
  user_id: string;
  provider: BillingProvider;
  provider_invoice_id: string | null;
  status: "PREVIEW" | "PAID" | "FAILED" | "REFUNDED";
  created_at: number;
}

export interface ReferralSummaryResponse {
  user: {
    id: string;
    referral_code: string;
    share_url: string;
    referred_by_user_id: string | null;
    base_discount_pct: number;
  };
  billingState: UserBillingStateRecord;
  liveProviderSync?: LiveProviderSubscriptionSnapshot;
  referrals: ReferralRecord[];
  auditLogs: DiscountAuditLogRecord[];
  recentInvoices: BillingInvoiceRecord[];
  unreadNotificationCount: number;
}

export interface SubscriptionWebhookInput {
  eventId: string;
  provider: "DODO" | "REVENUECAT";
  billingProvider: BillingProvider;
  eventType: string;
  action: "ACTIVATE" | "CANCEL" | "PAYMENT_FAILED" | "IGNORE";
  userId: string;
  userEmail?: string;
  userDisplayName?: string;
  providerSubscriptionId?: string | null;
  providerCustomerId?: string | null;
  planId?: string;
  planBaseAmount?: number;
  platformFee?: number;
  nextBillingDate?: number | null;
  paymentInstrumentRaw?: string | null;
  rawPayload: Record<string, unknown>;
}

interface LocalSnapshotState {
  users: Record<string, ReferralUserRecord>;
  referralCodes: Record<string, string>; // code -> userId
  referrals: Record<string, ReferralRecord>; // referred_user_id -> ReferralRecord
  billingStates: Record<string, UserBillingStateRecord>;
  auditLogs: DiscountAuditLogRecord[];
  notifications: AppNotificationRecord[];
  webhookEvents: Record<string, WebhookEventRecord>;
  invoices: BillingInvoiceRecord[];
}

function maskEmail(email: string): string {
  const parts = email.split("@");
  if (parts.length !== 2) return "TalkyBean Learner";
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

function deriveFriendlyName(displayName?: string | null, email?: string | null): string {
  if (displayName && displayName.trim().length > 0) {
    return displayName.trim().slice(0, 60);
  }
  if (email && email.includes("@")) {
    const raw = email.split("@")[0].replace(/[._+-]+/g, " ").trim();
    if (raw.length > 0) {
      return raw
        .split(/\s+/)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
        .slice(0, 60);
    }
  }
  return "A friend";
}

function isPermissionOrUnavailableError(err: any): boolean {
  const msg = String(err?.message || err || "");
  return (
    err?.code === 7 ||
    err?.code === 16 ||
    err?.code === "PERMISSION_DENIED" ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("Could not load the default credentials") ||
    msg.includes("UNAUTHENTICATED") ||
    msg.includes("Unable to detect a Project Id")
  );
}

/**
 * ACID Transactional Referral, Dynamic Discount, Billing & Notification Engine.
 *
 * Uses Firestore Admin `runTransaction` as primary persistent store and seamlessly
 * falls back to a mutex-serialized ACID local store when Admin SDK IAM is unavailable
 * in sandbox/preview environments.
 */
export class ReferralBillingEngine {
  private readonly adminDb: AdminFirestore | null;
  private readonly realtimeHub: RealtimeEventHub;
  private readonly treeLedger: ReferralTreeLedgerService;
  private readonly shareBaseUrl: string;
  private readonly persistFilePath: string | null;
  private firestoreAvailable: boolean;

  // Mutex chain guaranteeing strict serializable ACID transactions on local fallback store
  private localTxQueue: Promise<unknown> = Promise.resolve();
  private localState: LocalSnapshotState = {
    users: {},
    referralCodes: {},
    referrals: {},
    billingStates: {},
    auditLogs: [],
    notifications: [],
    webhookEvents: {},
    invoices: []
  };

  constructor(params: {
    adminDb: AdminFirestore | null;
    realtimeHub: RealtimeEventHub;
    treeLedger?: ReferralTreeLedgerService;
    shareBaseUrl?: string;
    persistFilePath?: string | null;
  }) {
    this.adminDb = params.adminDb;
    this.realtimeHub = params.realtimeHub;
    this.treeLedger =
      params.treeLedger || new ReferralTreeLedgerService({ adminDb: params.adminDb });
    this.firestoreAvailable = Boolean(params.adminDb);
    const defaultShareOrigin = (process.env.APP_URL || "https://talkybean.com").replace(/\/+$/, "");
    this.shareBaseUrl = (
      params.shareBaseUrl ||
      process.env.REFERRAL_SHARE_BASE_URL ||
      `${defaultShareOrigin}/r`
    ).replace(/\/+$/, "");

    const configuredPersist =
      params.persistFilePath !== undefined
        ? params.persistFilePath
        : (process.env.REFERRAL_LOCAL_STORE_PATH ?? "/tmp/talkybean-referral-state.json").trim();

    this.persistFilePath =
      configuredPersist && configuredPersist.toLowerCase() !== "memory"
        ? path.resolve(configuredPersist)
        : null;

    this.loadLocalStateFromDisk();
  }

  public buildShareUrl(referralCode: string): string {
    return `${this.shareBaseUrl}/${encodeURIComponent(referralCode)}`;
  }

  public getTreeLedger(): ReferralTreeLedgerService {
    return this.treeLedger;
  }

  private loadLocalStateFromDisk(): void {
    if (!this.persistFilePath) return;
    try {
      if (fs.existsSync(this.persistFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.persistFilePath, "utf-8"));
        if (parsed && typeof parsed === "object") {
          this.localState = {
            users: parsed.users || {},
            referralCodes: parsed.referralCodes || {},
            referrals: parsed.referrals || {},
            billingStates: parsed.billingStates || {},
            auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
            notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
            webhookEvents: parsed.webhookEvents || {},
            invoices: Array.isArray(parsed.invoices) ? parsed.invoices : []
          };
        }
      }
    } catch (err: any) {
      console.warn("[ReferralEngine] Could not hydrate local fallback store:", err?.message || err);
    }
  }

  private saveLocalStateToDisk(): void {
    if (!this.persistFilePath) return;
    try {
      const dir = path.dirname(this.persistFilePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.persistFilePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.localState), "utf-8");
      fs.renameSync(tmp, this.persistFilePath);
    } catch (err: any) {
      console.warn("[ReferralEngine] Local snapshot write notice:", err?.message || err);
    }
  }

  private async runLocalTransaction<T>(fn: (state: LocalSnapshotState) => T | Promise<T>): Promise<T> {
    const run = this.localTxQueue.then(async () => {
      // Deep copy rollback snapshot for strict atomicity
      const snapshot: LocalSnapshotState = JSON.parse(JSON.stringify(this.localState));
      try {
        const result = await fn(snapshot);
        this.localState = snapshot;
        this.saveLocalStateToDisk();
        return result;
      } catch (err) {
        throw err;
      }
    });
    this.localTxQueue = run.catch(() => undefined);
    return run;
  }

  private buildInitialBillingState(params: {
    userId: string;
    baseDiscountPct: number;
    activeReferralCount: number;
    provider?: BillingProvider;
    providerSubscriptionId?: string | null;
    subscriptionStatus?: UserBillingStateRecord["subscription_status"];
    planId?: string;
    planBaseAmount?: number;
    platformFee?: number;
    nextBillingDate?: number | null;
  }): UserBillingStateRecord {
    const planId = params.planId || "pro_monthly";
    const planBase = params.planBaseAmount ?? getPlanBaseAmountInr(planId);
    const effectiveDiscountPct = calculateEffectiveDiscountPct(
      params.baseDiscountPct,
      params.activeReferralCount
    );
    const breakdown = calculateBillingBreakdown({
      baseAmount: planBase,
      discountPct: effectiveDiscountPct,
      taxRatePct: DEFAULT_GST_RATE_PCT,
      platformFee: params.platformFee ?? 0,
      currency: "INR"
    });

    return {
      user_id: params.userId,
      provider: params.provider || "DODO",
      provider_subscription_id: params.providerSubscriptionId ?? null,
      subscription_status: params.subscriptionStatus || "INACTIVE",
      plan_id: planId,
      currency: breakdown.currency,
      plan_base_amount: breakdown.base_amount,
      base_discount_pct: params.baseDiscountPct,
      active_referral_count: params.activeReferralCount,
      effective_discount_pct: breakdown.discount_pct,
      next_cycle_discount_amount: breakdown.discount_amount,
      next_cycle_discounted_base: breakdown.discounted_base,
      tax_rate_pct: breakdown.tax_rate_pct,
      next_cycle_tax_amount: breakdown.tax_amount,
      platform_fee: breakdown.platform_fee,
      next_cycle_payable_amount: breakdown.net_payable,
      next_billing_date: params.nextBillingDate ?? null,
      updated_at: Date.now()
    };
  }

  private recomputeBillingState(
    existing: UserBillingStateRecord | null,
    userId: string,
    baseDiscountPct: number,
    activeReferralCount: number,
    overrides?: Partial<UserBillingStateRecord>
  ): UserBillingStateRecord {
    const planId = overrides?.plan_id || existing?.plan_id || "pro_monthly";
    const planBase = overrides?.plan_base_amount ?? existing?.plan_base_amount ?? getPlanBaseAmountInr(planId);
    const platformFee = overrides?.platform_fee ?? existing?.platform_fee ?? 0;
    const taxRatePct = overrides?.tax_rate_pct ?? existing?.tax_rate_pct ?? DEFAULT_GST_RATE_PCT;
    const effectiveDiscountPct = calculateEffectiveDiscountPct(baseDiscountPct, activeReferralCount);
    const breakdown = calculateBillingBreakdown({
      baseAmount: planBase,
      discountPct: effectiveDiscountPct,
      taxRatePct,
      platformFee,
      currency: overrides?.currency || existing?.currency || "INR"
    });

    return {
      user_id: userId,
      provider: overrides?.provider || existing?.provider || "DODO",
      provider_subscription_id:
        overrides?.provider_subscription_id !== undefined
          ? overrides.provider_subscription_id
          : existing?.provider_subscription_id ?? null,
      subscription_status:
        overrides?.subscription_status || existing?.subscription_status || "INACTIVE",
      plan_id: planId,
      currency: breakdown.currency,
      plan_base_amount: breakdown.base_amount,
      base_discount_pct: baseDiscountPct,
      active_referral_count: activeReferralCount,
      effective_discount_pct: breakdown.discount_pct,
      next_cycle_discount_amount: breakdown.discount_amount,
      next_cycle_discounted_base: breakdown.discounted_base,
      tax_rate_pct: breakdown.tax_rate_pct,
      next_cycle_tax_amount: breakdown.tax_amount,
      platform_fee: breakdown.platform_fee,
      next_cycle_payable_amount: breakdown.net_payable,
      next_billing_date:
        overrides?.next_billing_date !== undefined
          ? overrides.next_billing_date
          : existing?.next_billing_date ?? null,
      updated_at: Date.now()
    };
  }

  /**
   * Ensures every user has an immutable unique referral_code and initialized billing state.
   */
  public async ensureUserReferralProfile(params: {
    userId: string;
    email?: string;
    displayName?: string;
    deviceFingerprint?: string | null;
  }): Promise<{ user: ReferralUserRecord; billingState: UserBillingStateRecord }> {
    const email = (params.email || "").trim().toLowerCase();
    const normalizedEmail = normalizeEmailForAntiAbuse(email);
    const displayName = deriveFriendlyName(params.displayName, email);
    const deviceFpHash = hashAntiAbuseSignal(params.deviceFingerprint);

    let ensured: { user: ReferralUserRecord; billingState: UserBillingStateRecord } | null = null;

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const db = this.adminDb;
        ensured = await db.runTransaction(async (tx) => {
          const userRef = db.collection("users").doc(params.userId);
          const billingRef = db.collection("user_billing_state").doc(params.userId);
          const [userSnap, billingSnap] = await Promise.all([tx.get(userRef), tx.get(billingRef)]);

          const now = Date.now();
          const uData = userSnap.exists ? (userSnap.data() as any) : null;
          let referralCode: string = uData?.referral_code;

          if (!referralCode) {
            // Allocate unique code atomically via referral_codes/{code} index document
            for (let attempt = 0; attempt < 8; attempt++) {
              const candidate = generateImmutableReferralCode();
              const codeRef = db.collection("referral_codes").doc(candidate);
              const codeSnap = await tx.get(codeRef);
              if (!codeSnap.exists) {
                referralCode = candidate;
                tx.set(codeRef, {
                  referral_code: candidate,
                  user_id: params.userId,
                  created_at: now
                });
                break;
              }
            }
            if (!referralCode) {
              throw new Error("Could not allocate unique referral code.");
            }
          }

          const baseDiscountPct = uData?.base_discount_pct === 10 ? 10 : 0;
          const customerId = uData?.customerId || buildDeterministicCustomerId(params.userId);
          const userRecord: ReferralUserRecord = {
            id: params.userId,
            customer_id: customerId,
            email: email || uData?.email || "",
            normalized_email: normalizedEmail || uData?.normalized_email || "",
            display_name: uData?.display_name || displayName,
            referral_code: referralCode,
            referred_by_user_id: uData?.referred_by_user_id ?? null,
            referred_by_referral_code: uData?.parent_referral_code ?? null,
            base_discount_pct: baseDiscountPct,
            device_fingerprint_hash: deviceFpHash || uData?.device_fingerprint_hash || null,
            payment_instrument_hash: uData?.payment_instrument_hash || null,
            created_at: uData?.created_at || now,
            updated_at: now
          };

          tx.set(
            userRef,
            {
              customerId: customerId,
              email: userRecord.email,
              normalized_email: userRecord.normalized_email,
              display_name: userRecord.display_name,
              referral_code: userRecord.referral_code,
              referred_by_user_id: userRecord.referred_by_user_id,
              base_discount_pct: userRecord.base_discount_pct,
              device_fingerprint_hash: userRecord.device_fingerprint_hash,
              updated_at: now
            },
            { merge: true }
          );

          let billingState: UserBillingStateRecord;
          if (billingSnap.exists) {
            billingState = billingSnap.data() as UserBillingStateRecord;
          } else {
            const subStatus =
              uData?.isProMember || uData?.isPro ? "ACTIVE" : "INACTIVE";
            const provider: BillingProvider =
              uData?.subscriptionPlatform === "apple_store"
                ? "APPLE_IAP"
                : uData?.subscriptionPlatform === "google_play"
                ? "GOOGLE_PLAY"
                : "DODO";
            billingState = this.buildInitialBillingState({
              userId: params.userId,
              baseDiscountPct,
              activeReferralCount: 0,
              provider,
              subscriptionStatus: subStatus,
              nextBillingDate:
                subStatus === "ACTIVE" ? now + 30 * 24 * 60 * 60 * 1000 : null
            });
            tx.set(billingRef, billingState);
          }

          return { user: userRecord, billingState };
        });
      } catch (err: any) {
        if (isPermissionOrUnavailableError(err)) {
          console.warn("[ReferralEngine] Firestore Admin unavailable in current runtime; switching to ACID local store.");
          this.firestoreAvailable = false;
        } else {
          throw err;
        }
      }
    }

    if (!ensured) {
      ensured = await this.runLocalTransaction((state) => {
        const now = Date.now();
        const existing = state.users[params.userId];
        let referralCode = existing?.referral_code;
        if (!referralCode) {
          for (let attempt = 0; attempt < 10; attempt++) {
            const candidate = generateImmutableReferralCode();
            if (!state.referralCodes[candidate]) {
              referralCode = candidate;
              state.referralCodes[candidate] = params.userId;
              break;
            }
          }
          if (!referralCode) throw new Error("Could not allocate unique referral code.");
        }

        const customerId = existing?.customer_id || buildDeterministicCustomerId(params.userId);
        const user: ReferralUserRecord = existing
          ? {
              ...existing,
              customer_id: customerId,
              email: email || existing.email,
              normalized_email: normalizedEmail || existing.normalized_email,
              display_name: existing.display_name || displayName,
              device_fingerprint_hash: deviceFpHash || existing.device_fingerprint_hash,
              updated_at: now
            }
          : {
              id: params.userId,
              customer_id: customerId,
              email,
              normalized_email: normalizedEmail,
              display_name: displayName,
              referral_code: referralCode,
              referred_by_user_id: null,
              referred_by_referral_code: null,
              base_discount_pct: 0,
              device_fingerprint_hash: deviceFpHash,
              payment_instrument_hash: null,
              created_at: now,
              updated_at: now
            };

        state.users[params.userId] = user;

        let billingState = state.billingStates[params.userId];
        if (!billingState) {
          billingState = this.buildInitialBillingState({
            userId: params.userId,
            baseDiscountPct: user.base_discount_pct,
            activeReferralCount: 0
          });
          state.billingStates[params.userId] = billingState;
        }

        return { user, billingState };
      });
    }

    // Idempotently ensure the user's node + USER_REGISTERED audit entry exists in the genealogy tree
    await this.treeLedger
      .recordLifecycleEvent({
        eventType: "USER_REGISTERED",
        idempotencyKey: `user_registered:${ensured.user.id}`,
        userId: ensured.user.id,
        customerId: ensured.user.customer_id || buildDeterministicCustomerId(ensured.user.id),
        email: ensured.user.email,
        displayName: ensured.user.display_name,
        referralCode: ensured.user.referral_code,
        parentUserId: ensured.user.referred_by_user_id,
        parentReferralCode: ensured.user.referred_by_referral_code ?? null,
        subscriptionStatus: mapBillingStatusToTreeStatus(ensured.billingState.subscription_status),
        provider: ensured.billingState.provider,
        baseDiscountPct: ensured.user.base_discount_pct,
        effectiveDiscountPct: ensured.billingState.effective_discount_pct,
        notes: "User registered and initialized in TalkyBean referral tree ledger."
      })
      .catch((e) => console.warn("[ReferralTreeLedger] Registration sync notice:", e?.message || e));

    return ensured;
  }

  /**
   * Binds referred user (B) to parent referrer (A) via deep link or checkout coupon input.
   * - Grants B a 10% welcome base discount immediately for checkout preview.
   * - Inserts referrals record with status = PENDING_PAYMENT (never grants A +30% until B's payment settles!).
   * - Enforces anti-abuse checks (self-referral, email alias match, device/payment fingerprint match, circular chain).
   */
  public async bindReferral(params: {
    referredUserId: string;
    referredEmail?: string;
    referredDisplayName?: string;
    referralCode: string;
    deviceFingerprint?: string | null;
    paymentInstrumentRaw?: string | null;
    source: "DEEP_LINK" | "CHECKOUT_CODE";
  }): Promise<{
    referral: ReferralRecord;
    referredBillingState: UserBillingStateRecord;
    referrerNotification: AppNotificationRecord;
  }> {
    const cleanCode = sanitizeReferralCode(params.referralCode);
    if (!cleanCode) {
      throw Object.assign(new Error("Invalid referral code format. Codes look like TB-8X92KM."), {
        statusCode: 400,
        code: "INVALID_REFERRAL_CODE"
      });
    }

    // Ensure referred user profile exists first
    const childProfile = await this.ensureUserReferralProfile({
      userId: params.referredUserId,
      email: params.referredEmail,
      displayName: params.referredDisplayName,
      deviceFingerprint: params.deviceFingerprint
    });

    // Multi-hop cycle guard across the full genealogy tree (blocks A -> B -> C -> A loops)
    const candidateReferrer = await this.lookupReferrerByCode(cleanCode);
    if (candidateReferrer) {
      const createsCycle = await this.treeLedger.wouldCreateCycle(
        candidateReferrer.id,
        params.referredUserId
      );
      if (createsCycle) {
        throw Object.assign(new Error("Circular referral tree chains are not permitted."), {
          statusCode: 403,
          code: "CIRCULAR_REFERRAL_BLOCKED"
        });
      }
    }

    const referredDeviceHash = hashAntiAbuseSignal(params.deviceFingerprint);
    const referredPaymentHash = hashAntiAbuseSignal(params.paymentInstrumentRaw);
    const referredNormEmail = normalizeEmailForAntiAbuse(params.referredEmail);
    const friendlyChildName = deriveFriendlyName(params.referredDisplayName, params.referredEmail);

    const validateAndConstruct = (
      referredUser: ReferralUserRecord,
      referrerUser: ReferralUserRecord,
      existingReferralForChild: ReferralRecord | null,
      existingChildBilling: UserBillingStateRecord | null,
      childActiveReferralsCount: number
    ) => {
      if (existingReferralForChild) {
        if (existingReferralForChild.referrer_id === referrerUser.id) {
          throw Object.assign(new Error("This referral code is already linked to your account."), {
            statusCode: 409,
            code: "REFERRAL_ALREADY_APPLIED"
          });
        }
        throw Object.assign(new Error("A referral code is already permanently bound to your account."), {
          statusCode: 409,
          code: "ALREADY_REFERRED"
        });
      }

      // Anti-abuse 1: Block self-referral
      if (referrerUser.id === referredUser.id) {
        throw Object.assign(new Error("Self-referrals are not permitted."), {
          statusCode: 403,
          code: "SELF_REFERRAL_BLOCKED"
        });
      }

      // Anti-abuse 2: Block email alias duplicates (e.g. alice+2@gmail.com -> alice@gmail.com)
      const childEmailNorm = referredNormEmail || referredUser.normalized_email;
      if (childEmailNorm && referrerUser.normalized_email && childEmailNorm === referrerUser.normalized_email) {
        throw Object.assign(new Error("This account shares an email identity with the referrer and cannot claim a referral bonus."), {
          statusCode: 403,
          code: "ALIAS_FRAUD_BLOCKED"
        });
      }

      // Anti-abuse 3: Block circular referral loops (A referred by B, then B tries to bind A)
      if (referrerUser.referred_by_user_id === referredUser.id) {
        throw Object.assign(new Error("Mutual/circular referral chains are not allowed."), {
          statusCode: 403,
          code: "CIRCULAR_REFERRAL_BLOCKED"
        });
      }

      // Anti-abuse 4: Block shared device fingerprint or payment instrument hash
      const childDev = referredDeviceHash || referredUser.device_fingerprint_hash;
      if (childDev && referrerUser.device_fingerprint_hash && childDev === referrerUser.device_fingerprint_hash) {
        throw Object.assign(new Error("Referral blocked: device matches the referrer's registered device."), {
          statusCode: 403,
          code: "DEVICE_FRAUD_BLOCKED"
        });
      }

      const childPay = referredPaymentHash || referredUser.payment_instrument_hash;
      if (childPay && referrerUser.payment_instrument_hash && childPay === referrerUser.payment_instrument_hash) {
        throw Object.assign(new Error("Referral blocked: payment method matches the referrer's payment method."), {
          statusCode: 403,
          code: "PAYMENT_INSTRUMENT_FRAUD_BLOCKED"
        });
      }

      const now = Date.now();
      const referral: ReferralRecord = {
        id: crypto.randomUUID(),
        referrer_id: referrerUser.id,
        referred_user_id: referredUser.id,
        referred_display_name: friendlyChildName,
        referred_email_masked: maskEmail(referredUser.email || params.referredEmail || ""),
        status: "PENDING_PAYMENT",
        discount_contribution_pct: REFERRAL_CONTRIBUTION_PCT,
        attribution_source: params.source,
        activated_at: null,
        deactivated_at: null,
        created_at: now,
        updated_at: now
      };

      const updatedChildBilling = this.recomputeBillingState(
        existingChildBilling,
        referredUser.id,
        REFERRAL_WELCOME_DISCOUNT_PCT,
        childActiveReferralsCount
      );

      const referrerNotification: AppNotificationRecord = {
        id: crypto.randomUUID(),
        user_id: referrerUser.id,
        category: "REFERRAL",
        event_type: "REFERRAL_SIGNED_UP",
        title: "Your friend registered in Talky Bean!",
        message: `Your friend ${friendlyChildName} has registered in Talky Bean using your referral code. You will receive another notification when ${friendlyChildName} activates their payment, and your 30% discount will be automatically activated from your upcoming month's payment itself.`,
        metadata_json: {
          referral_id: referral.id,
          referred_user_id: referredUser.id,
          referred_name: friendlyChildName,
          source: params.source
        },
        is_read: false,
        created_at: now
      };

      return { referral, updatedChildBilling, referrerNotification };
    };

    let outcome: {
      referral: ReferralRecord;
      referredBillingState: UserBillingStateRecord;
      referrerNotification: AppNotificationRecord;
    };

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const db = this.adminDb;
        outcome = await db.runTransaction(async (tx) => {
          const codeRef = db.collection("referral_codes").doc(cleanCode);
          const codeSnap = await tx.get(codeRef);
          if (!codeSnap.exists) {
            throw Object.assign(new Error("Referral code not found. Double-check the code and try again."), {
              statusCode: 404,
              code: "REFERRAL_CODE_NOT_FOUND"
            });
          }
          const referrerId = (codeSnap.data() as any).user_id as string;

          const referrerRef = db.collection("users").doc(referrerId);
          const childRef = db.collection("users").doc(params.referredUserId);
          const referralDocRef = db.collection("referrals").doc(params.referredUserId); // 1:1 unique by referred_user_id
          const childBillingRef = db.collection("user_billing_state").doc(params.referredUserId);
          const childActiveRefsQuery = db
            .collection("referrals")
            .where("referrer_id", "==", params.referredUserId)
            .where("status", "==", "ACTIVE");

          const [referrerSnap, childSnap, existingRefSnap, childBillingSnap, childActiveRefsSnap] =
            await Promise.all([
              tx.get(referrerRef),
              tx.get(childRef),
              tx.get(referralDocRef),
              tx.get(childBillingRef),
              tx.get(childActiveRefsQuery)
            ]);

          if (!referrerSnap.exists) {
            throw Object.assign(new Error("Referrer account not found."), {
              statusCode: 404,
              code: "REFERRAL_CODE_NOT_FOUND"
            });
          }

          const referrerData = { id: referrerId, ...(referrerSnap.data() as any) } as ReferralUserRecord;
          const childData = { id: params.referredUserId, ...(childSnap.data() as any) } as ReferralUserRecord;
          const existingRef = existingRefSnap.exists ? (existingRefSnap.data() as ReferralRecord) : null;
          const existingChildBilling = childBillingSnap.exists
            ? (childBillingSnap.data() as UserBillingStateRecord)
            : null;

          const { referral, updatedChildBilling, referrerNotification } = validateAndConstruct(
            childData,
            referrerData,
            existingRef,
            existingChildBilling,
            childActiveRefsSnap.size
          );

          tx.set(referralDocRef, referral);
          tx.set(
            childRef,
            {
              referred_by_user_id: referrerId,
              parent_referral_code: cleanCode,
              base_discount_pct: REFERRAL_WELCOME_DISCOUNT_PCT,
              device_fingerprint_hash: referredDeviceHash || childData.device_fingerprint_hash || null,
              updated_at: referral.created_at
            },
            { merge: true }
          );
          tx.set(childBillingRef, updatedChildBilling);
          tx.set(db.collection("notifications").doc(referrerNotification.id), referrerNotification);

          return {
            referral,
            referredBillingState: updatedChildBilling,
            referrerNotification
          };
        });
      } catch (err: any) {
        if (isPermissionOrUnavailableError(err)) {
          this.firestoreAvailable = false;
          outcome = await this.bindReferralLocal(
            cleanCode,
            params.referredUserId,
            referredDeviceHash,
            referredPaymentHash,
            validateAndConstruct
          );
        } else {
          throw err;
        }
      }
    } else {
      outcome = await this.bindReferralLocal(
        cleanCode,
        params.referredUserId,
        referredDeviceHash,
        referredPaymentHash,
        validateAndConstruct
      );
    }

    // Record REFERRAL_LINKED in the genealogy tree (links child to parent's referral_code & customer_id)
    await this.treeLedger
      .recordLifecycleEvent({
        eventType: "REFERRAL_LINKED",
        idempotencyKey: `referral_linked:${params.referredUserId}:${outcome.referral.referrer_id}`,
        userId: params.referredUserId,
        customerId: childProfile.user.customer_id || buildDeterministicCustomerId(params.referredUserId),
        email: childProfile.user.email || params.referredEmail || "",
        displayName: friendlyChildName,
        referralCode: childProfile.user.referral_code,
        parentUserId: outcome.referral.referrer_id,
        parentCustomerId:
          candidateReferrer?.customer_id || buildDeterministicCustomerId(outcome.referral.referrer_id),
        parentReferralCode: cleanCode,
        parentEmail: candidateReferrer?.email || "",
        parentDisplayName: candidateReferrer?.display_name || "",
        subscriptionStatus: mapBillingStatusToTreeStatus(outcome.referredBillingState.subscription_status),
        referralStatusForParent: "PENDING_PAYMENT",
        provider: outcome.referredBillingState.provider,
        baseDiscountPct: REFERRAL_WELCOME_DISCOUNT_PCT,
        effectiveDiscountPct: outcome.referredBillingState.effective_discount_pct,
        notes: `Registered & linked via parent referral code ${cleanCode} (${params.source}).`
      })
      .catch((e) => console.warn("[ReferralTreeLedger] Link sync notice:", e?.message || e));

    // Post-commit real-time SSE pushes
    this.realtimeHub.emitToUser(
      outcome.referral.referrer_id,
      "new_notification",
      outcome.referrerNotification,
      outcome.referrerNotification.id
    );
    this.realtimeHub.emitToUser(
      params.referredUserId,
      "billing_state_updated",
      outcome.referredBillingState
    );

    return outcome;
  }

  private async bindReferralLocal(
    cleanCode: string,
    referredUserId: string,
    referredDeviceHash: string | null,
    referredPaymentHash: string | null,
    validateAndConstruct: (
      referredUser: ReferralUserRecord,
      referrerUser: ReferralUserRecord,
      existingReferralForChild: ReferralRecord | null,
      existingChildBilling: UserBillingStateRecord | null,
      childActiveReferralsCount: number
    ) => {
      referral: ReferralRecord;
      updatedChildBilling: UserBillingStateRecord;
      referrerNotification: AppNotificationRecord;
    }
  ) {
    return this.runLocalTransaction((state) => {
      const referrerId = state.referralCodes[cleanCode];
      if (!referrerId || !state.users[referrerId]) {
        throw Object.assign(new Error("Referral code not found. Double-check the code and try again."), {
          statusCode: 404,
          code: "REFERRAL_CODE_NOT_FOUND"
        });
      }

      const referrerUser = state.users[referrerId];
      const referredUser = state.users[referredUserId];
      const existingRef = state.referrals[referredUserId] || null;
      const existingChildBilling = state.billingStates[referredUserId] || null;
      const childActiveCount = Object.values(state.referrals).filter(
        (r) => r.referrer_id === referredUserId && r.status === "ACTIVE"
      ).length;

      const { referral, updatedChildBilling, referrerNotification } = validateAndConstruct(
        referredUser,
        referrerUser,
        existingRef,
        existingChildBilling,
        childActiveCount
      );

      state.referrals[referredUserId] = referral;
      state.users[referredUserId] = {
        ...referredUser,
        referred_by_user_id: referrerId,
        referred_by_referral_code: cleanCode,
        base_discount_pct: REFERRAL_WELCOME_DISCOUNT_PCT,
        device_fingerprint_hash: referredDeviceHash || referredUser.device_fingerprint_hash,
        payment_instrument_hash: referredPaymentHash || referredUser.payment_instrument_hash,
        updated_at: referral.created_at
      };
      state.billingStates[referredUserId] = updatedChildBilling;
      state.notifications.unshift(referrerNotification);

      return {
        referral,
        referredBillingState: updatedChildBilling,
        referrerNotification
      };
    });
  }

  /**
   * ACID Idempotent Webhook Processor for Dodo Payments & RevenueCat.
   *
   * - Inserts webhook_events/{eventId} first; duplicates return `{ duplicate: true }` with zero mutation.
   * - Updates the subscriber's own billing state + records invoice line items + payment notification.
   * - If the subscriber is a referred child (B), transitions referral status and atomically
   *   recalculates parent (A)'s effective_discount_pct with hard min(100, ...) ceiling,
   *   writes discount_audit_logs, inserts parent notification, and emits SSE + provider sync.
   */
  public async processSubscriptionWebhookEvent(input: SubscriptionWebhookInput): Promise<{
    duplicate: boolean;
    status: "PROCESSED" | "IGNORED";
    subscriberBillingState?: UserBillingStateRecord;
    parentBillingState?: UserBillingStateRecord | null;
    parentDiscountDelta?: number;
  }> {
    const paymentHash = hashAntiAbuseSignal(input.paymentInstrumentRaw);
    const now = Date.now();

    // Ensure subscriber profile exists before transaction
    if (input.userId && input.userId !== "system" && input.userId !== "unknown_attacker") {
      await this.ensureUserReferralProfile({
        userId: input.userId,
        email: input.userEmail,
        displayName: input.userDisplayName
      });
    }

    interface TxResult {
      duplicate: boolean;
      status: "PROCESSED" | "IGNORED";
      subscriberBillingState?: UserBillingStateRecord;
      subscriberNotification?: AppNotificationRecord | null;
      parentId?: string | null;
      parentBillingState?: UserBillingStateRecord | null;
      parentNotification?: AppNotificationRecord | null;
      parentDiscountDelta?: number;
      parentSyncReason?: string;
    }

    const executeLocal = async (): Promise<TxResult> => {
      return this.runLocalTransaction((state) => {
        if (state.webhookEvents[input.eventId]) {
          return { duplicate: true, status: "IGNORED" };
        }

        const eventRecord: WebhookEventRecord = {
          event_id: input.eventId,
          provider: input.provider,
          event_type: input.eventType,
          payload_json: input.rawPayload,
          status: input.action === "IGNORE" ? "IGNORED" : "PROCESSED",
          processed_at: now
        };
        state.webhookEvents[input.eventId] = eventRecord;

        if (input.action === "IGNORE" || !input.userId || !state.users[input.userId]) {
          return { duplicate: false, status: "IGNORED" };
        }

        const childUser = state.users[input.userId];
        if (paymentHash) {
          childUser.payment_instrument_hash = paymentHash;
          childUser.updated_at = now;
        }

        const childOwnActiveRefs = Object.values(state.referrals).filter(
          (r) => r.referrer_id === childUser.id && r.status === "ACTIVE"
        ).length;

        const nextBillingDate =
          input.nextBillingDate ??
          (input.action === "ACTIVATE" ? now + 30 * 24 * 60 * 60 * 1000 : null);

        const subStatus: UserBillingStateRecord["subscription_status"] =
          input.action === "ACTIVATE"
            ? "ACTIVE"
            : input.action === "PAYMENT_FAILED"
            ? "PAYMENT_FAILED"
            : "CANCELED";

        const updatedChildBilling = this.recomputeBillingState(
          state.billingStates[childUser.id] || null,
          childUser.id,
          childUser.base_discount_pct,
          childOwnActiveRefs,
          {
            provider: input.billingProvider,
            provider_subscription_id: input.providerSubscriptionId ?? undefined,
            subscription_status: subStatus,
            plan_id: input.planId,
            plan_base_amount: input.planBaseAmount,
            platform_fee: input.platformFee,
            next_billing_date: nextBillingDate
          }
        );
        state.billingStates[childUser.id] = updatedChildBilling;

        // Record line-item invoice snapshot
        const invoice: BillingInvoiceRecord = {
          id: crypto.randomUUID(),
          user_id: childUser.id,
          provider: updatedChildBilling.provider,
          provider_invoice_id: input.eventId,
          currency: updatedChildBilling.currency,
          base_amount: updatedChildBilling.plan_base_amount,
          discount_pct: updatedChildBilling.effective_discount_pct,
          discount_amount: updatedChildBilling.next_cycle_discount_amount,
          discounted_base: updatedChildBilling.next_cycle_discounted_base,
          tax_rate_pct: updatedChildBilling.tax_rate_pct,
          tax_amount: updatedChildBilling.next_cycle_tax_amount,
          platform_fee: updatedChildBilling.platform_fee,
          net_payable: updatedChildBilling.next_cycle_payable_amount,
          status:
            input.action === "ACTIVATE"
              ? "PAID"
              : input.action === "PAYMENT_FAILED"
              ? "FAILED"
              : "PREVIEW",
          created_at: now
        };
        state.invoices.unshift(invoice);

        // Insert subscriber's own payment notification
        let subscriberNotification: AppNotificationRecord | null = null;
        if (input.action === "ACTIVATE") {
          subscriberNotification = {
            id: crypto.randomUUID(),
            user_id: childUser.id,
            category: "PAYMENT",
            event_type: "PAYMENT_CONFIRMED",
            title: "Subscription payment confirmed",
            message: `Your TalkyBean Pro subscription is active via ${formatProviderLabel(updatedChildBilling.provider)}. Next cycle estimated total: ₹${updatedChildBilling.next_cycle_payable_amount.toFixed(2)}.`,
            metadata_json: {
              provider: updatedChildBilling.provider,
              invoice_id: invoice.id,
              discount_pct: updatedChildBilling.effective_discount_pct,
              net_payable: updatedChildBilling.next_cycle_payable_amount
            },
            is_read: false,
            created_at: now
          };
          state.notifications.unshift(subscriberNotification);
        } else if (input.action === "PAYMENT_FAILED") {
          subscriberNotification = {
            id: crypto.randomUUID(),
            user_id: childUser.id,
            category: "PAYMENT",
            event_type: "PAYMENT_FAILED",
            title: "Subscription payment failed",
            message: `We couldn't process your renewal via ${formatProviderLabel(updatedChildBilling.provider)}. Update your payment method to restore uninterrupted Pro access.`,
            metadata_json: {
              provider: updatedChildBilling.provider,
              event_type: input.eventType
            },
            is_read: false,
            created_at: now
          };
          state.notifications.unshift(subscriberNotification);
        }

        // Now handle parent (A) referral transition & ACID discount recalculation
        const referral = state.referrals[childUser.id];
        if (!referral) {
          return {
            duplicate: false,
            status: "PROCESSED",
            subscriberBillingState: updatedChildBilling,
            subscriberNotification,
            parentId: null,
            parentBillingState: null
          };
        }

        const parentUser = state.users[referral.referrer_id];
        if (!parentUser) {
          return {
            duplicate: false,
            status: "PROCESSED",
            subscriberBillingState: updatedChildBilling,
            subscriberNotification,
            parentId: null,
            parentBillingState: null
          };
        }

        // Anti-abuse check on settled payment instrument: block if child paid with parent's exact card/instrument
        if (
          input.action === "ACTIVATE" &&
          paymentHash &&
          parentUser.payment_instrument_hash &&
          paymentHash === parentUser.payment_instrument_hash
        ) {
          console.warn(
            `[ReferralAntiAbuse] Blocked referral activation for ${childUser.id} -> parent ${parentUser.id}: identical payment instrument hash.`
          );
          return {
            duplicate: false,
            status: "PROCESSED",
            subscriberBillingState: updatedChildBilling,
            subscriberNotification,
            parentId: null,
            parentBillingState: null
          };
        }

        const prevStatus = referral.status;
        let auditReason: DiscountAuditReason | null = null;

        if (input.action === "ACTIVATE" && prevStatus !== "ACTIVE") {
          referral.status = "ACTIVE";
          referral.activated_at = now;
          referral.deactivated_at = null;
          referral.updated_at = now;
          auditReason =
            prevStatus === "CANCELED" || prevStatus === "PAYMENT_FAILED"
              ? "REFERRAL_REACTIVATED"
              : "REFERRAL_ACTIVATED";
        } else if (input.action === "CANCEL" && prevStatus === "ACTIVE") {
          referral.status = "CANCELED";
          referral.deactivated_at = now;
          referral.updated_at = now;
          auditReason = "REFERRAL_CANCELED";
        } else if (input.action === "PAYMENT_FAILED" && prevStatus === "ACTIVE") {
          referral.status = "PAYMENT_FAILED";
          referral.deactivated_at = now;
          referral.updated_at = now;
          auditReason = "REFERRAL_PAYMENT_FAILED";
        }

        if (!auditReason) {
          return {
            duplicate: false,
            status: "PROCESSED",
            subscriberBillingState: updatedChildBilling,
            subscriberNotification,
            parentId: null,
            parentBillingState: null
          };
        }

        // Count ALL currently ACTIVE referrals for parent A
        const parentActiveCount = Object.values(state.referrals).filter(
          (r) => r.referrer_id === parentUser.id && r.status === "ACTIVE"
        ).length;

        const existingParentBilling =
          state.billingStates[parentUser.id] ||
          this.buildInitialBillingState({
            userId: parentUser.id,
            baseDiscountPct: parentUser.base_discount_pct,
            activeReferralCount: 0
          });

        const previousDiscountPct = existingParentBilling.effective_discount_pct;
        const previousPayable = existingParentBilling.next_cycle_payable_amount;

        const updatedParentBilling = this.recomputeBillingState(
          existingParentBilling,
          parentUser.id,
          parentUser.base_discount_pct,
          parentActiveCount
        );
        state.billingStates[parentUser.id] = updatedParentBilling;

        const discountDelta = updatedParentBilling.effective_discount_pct - previousDiscountPct;

        const auditLog: DiscountAuditLogRecord = {
          id: crypto.randomUUID(),
          user_id: parentUser.id,
          trigger_referral_id: referral.id,
          event_reason: auditReason,
          previous_discount_pct: previousDiscountPct,
          new_discount_pct: updatedParentBilling.effective_discount_pct,
          previous_payable_amount: previousPayable,
          new_payable_amount: updatedParentBilling.next_cycle_payable_amount,
          created_at: now
        };
        state.auditLogs.unshift(auditLog);

        const parentNotification = this.buildParentDiscountNotification({
          parentId: parentUser.id,
          referral,
          auditReason,
          previousDiscountPct,
          newDiscountPct: updatedParentBilling.effective_discount_pct,
          nextPayable: updatedParentBilling.next_cycle_payable_amount,
          activeCount: parentActiveCount,
          now
        });
        state.notifications.unshift(parentNotification);

        return {
          duplicate: false,
          status: "PROCESSED",
          subscriberBillingState: updatedChildBilling,
          subscriberNotification,
          parentId: parentUser.id,
          parentBillingState: updatedParentBilling,
          parentNotification,
          parentDiscountDelta: discountDelta,
          parentSyncReason: auditReason
        };
      });
    };

    let txResult: TxResult;

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const db = this.adminDb;
        txResult = await db.runTransaction(async (tx) => {
          const webhookRef = db.collection("webhook_events").doc(input.eventId);
          const webhookSnap = await tx.get(webhookRef);
          if (webhookSnap.exists) {
            return { duplicate: true, status: "IGNORED" };
          }

          const webhookRecord: WebhookEventRecord = {
            event_id: input.eventId,
            provider: input.provider,
            event_type: input.eventType,
            payload_json: input.rawPayload,
            status: input.action === "IGNORE" ? "IGNORED" : "PROCESSED",
            processed_at: now
          };

          if (input.action === "IGNORE" || !input.userId || input.userId === "system") {
            tx.set(webhookRef, webhookRecord);
            return { duplicate: false, status: "IGNORED" };
          }

          // Phase 1: ALL reads before any writes (Firestore ACID transaction contract)
          const childUserRef = db.collection("users").doc(input.userId);
          const childBillingRef = db.collection("user_billing_state").doc(input.userId);
          const childReferralRef = db.collection("referrals").doc(input.userId);
          const childOwnActiveQuery = db
            .collection("referrals")
            .where("referrer_id", "==", input.userId)
            .where("status", "==", "ACTIVE");

          const [childUserSnap, childBillingSnap, childReferralSnap, childOwnActiveSnap] =
            await Promise.all([
              tx.get(childUserRef),
              tx.get(childBillingRef),
              tx.get(childReferralRef),
              tx.get(childOwnActiveQuery)
            ]);

          const childUserData = childUserSnap.exists ? (childUserSnap.data() as any) : null;
          const childBaseDiscount = childUserData?.base_discount_pct === 10 ? 10 : 0;
          const existingChildBilling = childBillingSnap.exists
            ? (childBillingSnap.data() as UserBillingStateRecord)
            : null;
          const referral = childReferralSnap.exists ? (childReferralSnap.data() as ReferralRecord) : null;

          let parentUserData: any = null;
          let existingParentBilling: UserBillingStateRecord | null = null;
          let parentActiveReferralIds: string[] = [];

          if (referral) {
            const parentUserRef = db.collection("users").doc(referral.referrer_id);
            const parentBillingRef = db.collection("user_billing_state").doc(referral.referrer_id);
            const parentActiveQuery = db
              .collection("referrals")
              .where("referrer_id", "==", referral.referrer_id)
              .where("status", "==", "ACTIVE");

            const [parentUserSnap, parentBillingSnap, parentActiveSnap] = await Promise.all([
              tx.get(parentUserRef),
              tx.get(parentBillingRef),
              tx.get(parentActiveQuery)
            ]);

            if (parentUserSnap.exists) {
              parentUserData = { id: referral.referrer_id, ...(parentUserSnap.data() as any) };
              existingParentBilling = parentBillingSnap.exists
                ? (parentBillingSnap.data() as UserBillingStateRecord)
                : null;
              parentActiveReferralIds = parentActiveSnap.docs.map((d) => d.id);
            }
          }

          // Phase 2: Pure calculations & writes
          tx.set(webhookRef, webhookRecord);

          const nextBillingDate =
            input.nextBillingDate ??
            (input.action === "ACTIVATE" ? now + 30 * 24 * 60 * 60 * 1000 : null);
          const subStatus: UserBillingStateRecord["subscription_status"] =
            input.action === "ACTIVATE"
              ? "ACTIVE"
              : input.action === "PAYMENT_FAILED"
              ? "PAYMENT_FAILED"
              : "CANCELED";

          const updatedChildBilling = this.recomputeBillingState(
            existingChildBilling,
            input.userId,
            childBaseDiscount,
            childOwnActiveSnap.size,
            {
              provider: input.billingProvider,
              provider_subscription_id: input.providerSubscriptionId ?? undefined,
              subscription_status: subStatus,
              plan_id: input.planId,
              plan_base_amount: input.planBaseAmount,
              platform_fee: input.platformFee,
              next_billing_date: nextBillingDate
            }
          );

          tx.set(childBillingRef, updatedChildBilling);
          if (paymentHash) {
            tx.set(childUserRef, { payment_instrument_hash: paymentHash, updated_at: now }, { merge: true });
          }

          const invoice: BillingInvoiceRecord = {
            id: crypto.randomUUID(),
            user_id: input.userId,
            provider: updatedChildBilling.provider,
            provider_invoice_id: input.eventId,
            currency: updatedChildBilling.currency,
            base_amount: updatedChildBilling.plan_base_amount,
            discount_pct: updatedChildBilling.effective_discount_pct,
            discount_amount: updatedChildBilling.next_cycle_discount_amount,
            discounted_base: updatedChildBilling.next_cycle_discounted_base,
            tax_rate_pct: updatedChildBilling.tax_rate_pct,
            tax_amount: updatedChildBilling.next_cycle_tax_amount,
            platform_fee: updatedChildBilling.platform_fee,
            net_payable: updatedChildBilling.next_cycle_payable_amount,
            status:
              input.action === "ACTIVATE"
                ? "PAID"
                : input.action === "PAYMENT_FAILED"
                ? "FAILED"
                : "PREVIEW",
            created_at: now
          };
          tx.set(db.collection("billing_invoices").doc(invoice.id), invoice);

          let subscriberNotification: AppNotificationRecord | null = null;
          if (input.action === "ACTIVATE") {
            subscriberNotification = {
              id: crypto.randomUUID(),
              user_id: input.userId,
              category: "PAYMENT",
              event_type: "PAYMENT_CONFIRMED",
              title: "Subscription payment confirmed",
              message: `Your TalkyBean Pro subscription is active via ${formatProviderLabel(updatedChildBilling.provider)}. Next cycle estimated total: ₹${updatedChildBilling.next_cycle_payable_amount.toFixed(2)}.`,
              metadata_json: {
                provider: updatedChildBilling.provider,
                invoice_id: invoice.id,
                discount_pct: updatedChildBilling.effective_discount_pct,
                net_payable: updatedChildBilling.next_cycle_payable_amount
              },
              is_read: false,
              created_at: now
            };
            tx.set(db.collection("notifications").doc(subscriberNotification.id), subscriberNotification);
          } else if (input.action === "PAYMENT_FAILED") {
            subscriberNotification = {
              id: crypto.randomUUID(),
              user_id: input.userId,
              category: "PAYMENT",
              event_type: "PAYMENT_FAILED",
              title: "Subscription payment failed",
              message: `We couldn't process your renewal via ${formatProviderLabel(updatedChildBilling.provider)}. Update your payment method to restore uninterrupted Pro access.`,
              metadata_json: {
                provider: updatedChildBilling.provider,
                event_type: input.eventType
              },
              is_read: false,
              created_at: now
            };
            tx.set(db.collection("notifications").doc(subscriberNotification.id), subscriberNotification);
          }

          if (!referral || !parentUserData) {
            return {
              duplicate: false,
              status: "PROCESSED",
              subscriberBillingState: updatedChildBilling,
              subscriberNotification,
              parentId: null,
              parentBillingState: null
            };
          }

          if (
            input.action === "ACTIVATE" &&
            paymentHash &&
            parentUserData.payment_instrument_hash &&
            paymentHash === parentUserData.payment_instrument_hash
          ) {
            return {
              duplicate: false,
              status: "PROCESSED",
              subscriberBillingState: updatedChildBilling,
              subscriberNotification,
              parentId: null,
              parentBillingState: null
            };
          }

          const prevStatus = referral.status;
          let auditReason: DiscountAuditReason | null = null;
          const updatedReferral: ReferralRecord = { ...referral };

          if (input.action === "ACTIVATE" && prevStatus !== "ACTIVE") {
            updatedReferral.status = "ACTIVE";
            updatedReferral.activated_at = now;
            updatedReferral.deactivated_at = null;
            updatedReferral.updated_at = now;
            auditReason =
              prevStatus === "CANCELED" || prevStatus === "PAYMENT_FAILED"
                ? "REFERRAL_REACTIVATED"
                : "REFERRAL_ACTIVATED";
          } else if (input.action === "CANCEL" && prevStatus === "ACTIVE") {
            updatedReferral.status = "CANCELED";
            updatedReferral.deactivated_at = now;
            updatedReferral.updated_at = now;
            auditReason = "REFERRAL_CANCELED";
          } else if (input.action === "PAYMENT_FAILED" && prevStatus === "ACTIVE") {
            updatedReferral.status = "PAYMENT_FAILED";
            updatedReferral.deactivated_at = now;
            updatedReferral.updated_at = now;
            auditReason = "REFERRAL_PAYMENT_FAILED";
          }

          if (!auditReason) {
            return {
              duplicate: false,
              status: "PROCESSED",
              subscriberBillingState: updatedChildBilling,
              subscriberNotification,
              parentId: null,
              parentBillingState: null
            };
          }

          // Compute exact new active referral set for parent A
          const activeSet = new Set(parentActiveReferralIds);
          if (updatedReferral.status === "ACTIVE") {
            activeSet.add(input.userId);
          } else {
            activeSet.delete(input.userId);
          }
          const newActiveCount = activeSet.size;

          const parentBaseDiscount = parentUserData.base_discount_pct === 10 ? 10 : 0;
          const baseParentBilling =
            existingParentBilling ||
            this.buildInitialBillingState({
              userId: referral.referrer_id,
              baseDiscountPct: parentBaseDiscount,
              activeReferralCount: parentActiveReferralIds.length
            });

          const previousDiscountPct = baseParentBilling.effective_discount_pct;
          const previousPayable = baseParentBilling.next_cycle_payable_amount;

          const updatedParentBilling = this.recomputeBillingState(
            baseParentBilling,
            referral.referrer_id,
            parentBaseDiscount,
            newActiveCount
          );

          const auditLog: DiscountAuditLogRecord = {
            id: crypto.randomUUID(),
            user_id: referral.referrer_id,
            trigger_referral_id: updatedReferral.id,
            event_reason: auditReason,
            previous_discount_pct: previousDiscountPct,
            new_discount_pct: updatedParentBilling.effective_discount_pct,
            previous_payable_amount: previousPayable,
            new_payable_amount: updatedParentBilling.next_cycle_payable_amount,
            created_at: now
          };

          const parentNotification = this.buildParentDiscountNotification({
            parentId: referral.referrer_id,
            referral: updatedReferral,
            auditReason,
            previousDiscountPct,
            newDiscountPct: updatedParentBilling.effective_discount_pct,
            nextPayable: updatedParentBilling.next_cycle_payable_amount,
            activeCount: newActiveCount,
            now
          });

          tx.set(childReferralRef, updatedReferral);
          tx.set(db.collection("user_billing_state").doc(referral.referrer_id), updatedParentBilling);
          tx.set(db.collection("discount_audit_logs").doc(auditLog.id), auditLog);
          tx.set(db.collection("notifications").doc(parentNotification.id), parentNotification);

          return {
            duplicate: false,
            status: "PROCESSED",
            subscriberBillingState: updatedChildBilling,
            subscriberNotification,
            parentId: referral.referrer_id,
            parentBillingState: updatedParentBilling,
            parentNotification,
            parentDiscountDelta: updatedParentBilling.effective_discount_pct - previousDiscountPct,
            parentSyncReason: auditReason
          };
        });
      } catch (err: any) {
        if (isPermissionOrUnavailableError(err)) {
          this.firestoreAvailable = false;
          txResult = await executeLocal();
        } else {
          throw err;
        }
      }
    } else {
      txResult = await executeLocal();
    }

    if (txResult.duplicate) {
      return { duplicate: true, status: "IGNORED" };
    }

    // Post-commit genealogy tree & lifecycle audit ledger recording
    if (input.action !== "IGNORE" && input.userId && input.userId !== "system" && input.userId !== "unknown_attacker") {
      try {
        const subscriberProfile = await this.ensureUserReferralProfile({
          userId: input.userId,
          email: input.userEmail,
          displayName: input.userDisplayName
        });
        const parentId = txResult.parentId || subscriberProfile.user.referred_by_user_id || null;
        const parentNode = parentId ? await this.treeLedger.getNode(parentId) : null;
        const treeEventType =
          input.action === "ACTIVATE"
            ? "PAYMENT_ACTIVATED"
            : input.action === "PAYMENT_FAILED"
            ? "PAYMENT_DECLINED"
            : "SUBSCRIPTION_CANCELED";
        const treeSubStatus: TreeSubscriptionStatus =
          input.action === "ACTIVATE"
            ? "ACTIVE"
            : input.action === "PAYMENT_FAILED"
            ? "PAYMENT_DECLINED"
            : "CANCELED";
        const refStatusForParent: "ACTIVE" | "CANCELED" | "PAYMENT_FAILED" =
          input.action === "ACTIVATE"
            ? "ACTIVE"
            : input.action === "PAYMENT_FAILED"
            ? "PAYMENT_FAILED"
            : "CANCELED";

        const parentAfterPct = txResult.parentBillingState?.effective_discount_pct ?? null;
        const parentBeforePct =
          parentAfterPct !== null && typeof txResult.parentDiscountDelta === "number"
            ? Math.max(0, Math.min(100, parentAfterPct - txResult.parentDiscountDelta))
            : null;

        await this.treeLedger.recordLifecycleEvent({
          eventType: treeEventType,
          idempotencyKey: `webhook:${input.provider}:${input.eventId}`,
          userId: input.userId,
          customerId: subscriberProfile.user.customer_id || buildDeterministicCustomerId(input.userId),
          providerCustomerId: input.providerCustomerId ?? null,
          email: subscriberProfile.user.email || input.userEmail || "",
          displayName: subscriberProfile.user.display_name || input.userDisplayName || "",
          referralCode: subscriberProfile.user.referral_code,
          parentUserId: parentId,
          parentCustomerId: parentNode?.customer_id || (parentId ? buildDeterministicCustomerId(parentId) : null),
          parentReferralCode:
            parentNode?.referral_code || subscriberProfile.user.referred_by_referral_code || null,
          subscriptionStatus: treeSubStatus,
          referralStatusForParent: refStatusForParent,
          provider: input.billingProvider,
          providerEventId: input.eventId,
          planId: txResult.subscriberBillingState?.plan_id || input.planId || "pro_monthly",
          amount: txResult.subscriberBillingState?.next_cycle_payable_amount ?? input.planBaseAmount ?? null,
          currency: txResult.subscriberBillingState?.currency || "INR",
          baseDiscountPct: subscriberProfile.user.base_discount_pct,
          effectiveDiscountPct: txResult.subscriberBillingState?.effective_discount_pct ?? 0,
          parentDiscountBeforePct: parentBeforePct,
          parentDiscountAfterPct: parentAfterPct,
          notes: `${input.provider} event ${input.eventType}`
        });
      } catch (treeErr: any) {
        console.warn("[ReferralTreeLedger] Webhook lifecycle logging notice:", treeErr?.message || treeErr);
      }
    }

    // Post-commit real-time SSE broadcasts & provider discount synchronization
    if (txResult.subscriberBillingState) {
      this.realtimeHub.emitToUser(input.userId, "billing_state_updated", txResult.subscriberBillingState);
    }
    if (txResult.subscriberNotification) {
      this.realtimeHub.emitToUser(
        input.userId,
        "new_notification",
        txResult.subscriberNotification,
        txResult.subscriberNotification.id
      );
    }
    if (txResult.parentId && txResult.parentBillingState) {
      this.realtimeHub.emitToUser(
        txResult.parentId,
        "billing_state_updated",
        txResult.parentBillingState
      );
      if (txResult.parentNotification) {
        this.realtimeHub.emitToUser(
          txResult.parentId,
          "new_notification",
          txResult.parentNotification,
          txResult.parentNotification.id
        );
      }
      // Fire-and-forget sync to Dodo Payments / RevenueCat
      const pb = txResult.parentBillingState;
      syncProviderDiscountState({
        userId: txResult.parentId,
        provider: pb.provider,
        providerSubscriptionId: pb.provider_subscription_id,
        effectiveDiscountPct: pb.effective_discount_pct,
        breakdown: {
          currency: pb.currency,
          base_amount: pb.plan_base_amount,
          discount_pct: pb.effective_discount_pct,
          discount_amount: pb.next_cycle_discount_amount,
          discounted_base: pb.next_cycle_discounted_base,
          tax_rate_pct: pb.tax_rate_pct,
          tax_amount: pb.next_cycle_tax_amount,
          platform_fee: pb.platform_fee,
          net_payable: pb.next_cycle_payable_amount
        },
        reason: txResult.parentSyncReason || "REFERRAL_UPDATE"
      }).catch((e) => console.warn("[ProviderSync] Non-blocking sync error:", e?.message || e));
    }

    return {
      duplicate: false,
      status: txResult.status,
      subscriberBillingState: txResult.subscriberBillingState,
      parentBillingState: txResult.parentBillingState,
      parentDiscountDelta: txResult.parentDiscountDelta
    };
  }

  private buildParentDiscountNotification(params: {
    parentId: string;
    referral: ReferralRecord;
    auditReason: DiscountAuditReason;
    previousDiscountPct: number;
    newDiscountPct: number;
    nextPayable: number;
    activeCount: number;
    now: number;
  }): AppNotificationRecord {
    const { parentId, referral, auditReason, previousDiscountPct, newDiscountPct, nextPayable, activeCount, now } =
      params;
    const childLabel = "A referred learner";
    const delta = newDiscountPct - previousDiscountPct;

    if (auditReason === "REFERRAL_ACTIVATED" || auditReason === "REFERRAL_REACTIVATED") {
      const eventType: NotificationEventType = delta > 0 ? "DISCOUNT_INCREASED" : "REFERRAL_PAID";
      const msg =
        delta > 0
          ? `${childLabel} has ${auditReason === "REFERRAL_REACTIVATED" ? "re-activated" : "activated"} their Talky Bean Pro payment! Your +${delta}% discount is now automatically activated from your upcoming month's payment (total discount: ${newDiscountPct}%).`
          : `${childLabel} has activated their Talky Bean Pro payment! You are already at the maximum 100% referral discount cap (${activeCount} active Talky Bean Pro referrals).`;
      return {
        id: crypto.randomUUID(),
        user_id: parentId,
        category: "REFERRAL",
        event_type: eventType,
        title:
          delta > 0
            ? `30% Referral Discount Activated (${newDiscountPct}% OFF)`
            : "Referral Activated (100% OFF Cap Reached)",
        message: msg,
        metadata_json: {
          referral_id: referral.id,
          previous_discount_pct: previousDiscountPct,
          new_discount_pct: newDiscountPct,
          delta_pct: delta,
          next_cycle_payable_amount: nextPayable
        },
        is_read: false,
        created_at: now
      };
    }

    const lostPct = Math.abs(delta);
    const reasonText =
      auditReason === "REFERRAL_PAYMENT_FAILED"
        ? "renewal payment failed"
        : "deactivated their Talky Bean Pro plan";
    const msg =
      lostPct > 0
        ? `${childLabel} has ${reasonText} — you have lost the ${lostPct}% referral discount (your active discount is now ${newDiscountPct}% from your upcoming month's payment). Refer a new friend to earn your 30% discount back!`
        : `${childLabel} has ${reasonText}. Because you still have ${activeCount} active Talky Bean Pro referrals, your discount remains at ${newDiscountPct}%.`;

    return {
      id: crypto.randomUUID(),
      user_id: parentId,
      category: "REFERRAL",
      event_type: "DISCOUNT_REVOKED",
      title:
        lostPct > 0
          ? `Referral Discount Lost (Now ${newDiscountPct}% OFF)`
          : "Referral Plan Update",
      message: msg,
      metadata_json: {
        referral_id: referral.id,
        previous_discount_pct: previousDiscountPct,
        new_discount_pct: newDiscountPct,
        delta_pct: delta,
        reason: auditReason,
        next_cycle_payable_amount: nextPayable
      },
      is_read: false,
      created_at: now
    };
  }

  /**
   * Inserts a notification (e.g. Support complaint registered/resolved, or Payment event)
   * and pushes it immediately over SSE to active sessions.
   */
  public async recordNotification(params: {
    userId: string;
    category: NotificationCategory;
    eventType: NotificationEventType;
    title: string;
    message: string;
    metadata?: Record<string, unknown>;
  }): Promise<AppNotificationRecord> {
    const notification: AppNotificationRecord = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      category: params.category,
      event_type: params.eventType,
      title: params.title,
      message: params.message,
      metadata_json: params.metadata || {},
      is_read: false,
      created_at: Date.now()
    };

    if (this.firestoreAvailable && this.adminDb) {
      try {
        await this.adminDb.collection("notifications").doc(notification.id).set(notification);
        this.realtimeHub.emitToUser(params.userId, "new_notification", notification, notification.id);
        return notification;
      } catch (err: any) {
        if (isPermissionOrUnavailableError(err)) {
          this.firestoreAvailable = false;
        } else {
          throw err;
        }
      }
    }

    await this.runLocalTransaction((state) => {
      state.notifications.unshift(notification);
    });
    this.realtimeHub.emitToUser(params.userId, "new_notification", notification, notification.id);
    return notification;
  }

  public async getUserNotifications(
    userId: string,
    category?: NotificationCategory
  ): Promise<{ notifications: AppNotificationRecord[]; unreadCount: number }> {
    let all: AppNotificationRecord[] = [];

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const snap = await this.adminDb
          .collection("notifications")
          .where("user_id", "==", userId)
          .get();
        all = snap.docs.map((d) => d.data() as AppNotificationRecord);
      } catch (err: any) {
        if (isPermissionOrUnavailableError(err)) {
          this.firestoreAvailable = false;
          all = this.localState.notifications.filter((n) => n.user_id === userId);
        } else {
          throw err;
        }
      }
    } else {
      all = this.localState.notifications.filter((n) => n.user_id === userId);
    }

    all.sort((a, b) => b.created_at - a.created_at);
    const unreadCount = all.filter((n) => !n.is_read).length;
    const filtered = category ? all.filter((n) => n.category === category) : all;

    return {
      notifications: filtered.slice(0, 100),
      unreadCount
    };
  }

  public async markNotificationsRead(userId: string, notificationIds?: string[]): Promise<{ updated: number }> {
    const idSet = notificationIds && notificationIds.length > 0 ? new Set(notificationIds) : null;

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const snap = await this.adminDb
          .collection("notifications")
          .where("user_id", "==", userId)
          .where("is_read", "==", false)
          .get();
        const batch = this.adminDb.batch();
        let count = 0;
        snap.docs.forEach((docSnap) => {
          if (!idSet || idSet.has(docSnap.id)) {
            batch.update(docSnap.ref, { is_read: true });
            count++;
          }
        });
        if (count > 0) await batch.commit();
        return { updated: count };
      } catch (err: any) {
        if (isPermissionOrUnavailableError(err)) {
          this.firestoreAvailable = false;
        } else {
          throw err;
        }
      }
    }

    return this.runLocalTransaction((state) => {
      let count = 0;
      for (const n of state.notifications) {
        if (n.user_id === userId && !n.is_read && (!idSet || idSet.has(n.id))) {
          n.is_read = true;
          count++;
        }
      }
      return { updated: count };
    });
  }

  public async getSummary(params: {
    userId: string;
    email?: string;
    displayName?: string;
    deviceFingerprint?: string | null;
  }): Promise<ReferralSummaryResponse> {
    const { user, billingState } = await this.ensureUserReferralProfile(params);

    let referrals: ReferralRecord[] = [];
    let auditLogs: DiscountAuditLogRecord[] = [];
    let invoices: BillingInvoiceRecord[] = [];
    let unreadNotificationCount = 0;

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const db = this.adminDb;
        const [refSnap, auditSnap, invSnap, notifSnap] = await Promise.all([
          db.collection("referrals").where("referrer_id", "==", params.userId).get(),
          db.collection("discount_audit_logs").where("user_id", "==", params.userId).get(),
          db.collection("billing_invoices").where("user_id", "==", params.userId).get(),
          db.collection("notifications").where("user_id", "==", params.userId).where("is_read", "==", false).get()
        ]);
        referrals = refSnap.docs.map((d) => d.data() as ReferralRecord);
        auditLogs = auditSnap.docs.map((d) => d.data() as DiscountAuditLogRecord);
        invoices = invSnap.docs.map((d) => d.data() as BillingInvoiceRecord);
        unreadNotificationCount = notifSnap.size;
      } catch (err: any) {
        if (isPermissionOrUnavailableError(err)) {
          this.firestoreAvailable = false;
        } else {
          throw err;
        }
      }
    }

    if (!this.firestoreAvailable) {
      referrals = Object.values(this.localState.referrals).filter((r) => r.referrer_id === params.userId);
      auditLogs = this.localState.auditLogs.filter((l) => l.user_id === params.userId);
      invoices = this.localState.invoices.filter((i) => i.user_id === params.userId);
      unreadNotificationCount = this.localState.notifications.filter(
        (n) => n.user_id === params.userId && !n.is_read
      ).length;
    }

    referrals.sort((a, b) => b.updated_at - a.updated_at);
    auditLogs.sort((a, b) => b.created_at - a.created_at);
    invoices.sort((a, b) => b.created_at - a.created_at);

    // Reconcile live subscription amount, currency, status & provider directly with RevenueCat / Dodo Payments
    const liveProviderSync = await fetchLiveProviderSubscription({
      userId: params.userId,
      currentProvider: billingState.provider,
      providerSubscriptionId: billingState.provider_subscription_id,
      fallbackStatus: billingState.subscription_status,
      fallbackAmount: billingState.plan_base_amount,
      fallbackCurrency: billingState.currency || "INR",
      fallbackPlanId: billingState.plan_id,
      fallbackNextBillingDate: billingState.next_billing_date
    });

    const reconciledBaseAmount = liveProviderSync.baseSubscriptionAmount > 0
      ? liveProviderSync.baseSubscriptionAmount
      : billingState.plan_base_amount;

    const reconciledBreakdown = calculateBillingBreakdown({
      baseAmount: reconciledBaseAmount,
      discountPct: billingState.effective_discount_pct,
      taxRatePct: billingState.tax_rate_pct || DEFAULT_GST_RATE_PCT,
      platformFee: billingState.platform_fee || 0,
      currency: liveProviderSync.currency || billingState.currency || "INR"
    });

    const mergedBillingState: UserBillingStateRecord = {
      ...billingState,
      provider: liveProviderSync.provider,
      provider_subscription_id: liveProviderSync.providerSubscriptionId || billingState.provider_subscription_id,
      subscription_status: liveProviderSync.subscriptionStatus,
      plan_id: liveProviderSync.productId || billingState.plan_id,
      currency: reconciledBreakdown.currency,
      plan_base_amount: reconciledBreakdown.base_amount,
      next_cycle_discount_amount: reconciledBreakdown.discount_amount,
      next_cycle_discounted_base: reconciledBreakdown.discounted_base,
      next_cycle_tax_amount: reconciledBreakdown.tax_amount,
      next_cycle_payable_amount: reconciledBreakdown.net_payable,
      next_billing_date: liveProviderSync.nextBillingDate || billingState.next_billing_date
    };

    // Strictly anonymize all cross-user fields so no user can view or collect another user's identity, email, or UID
    const anonymizedReferrals: ReferralRecord[] = referrals.map((r, index) => ({
      id: r.id,
      referrer_id: "",
      referred_user_id: "",
      referred_display_name: `Referred Learner #${referrals.length - index}`,
      referred_email_masked: "",
      status: r.status,
      discount_contribution_pct: r.discount_contribution_pct,
      attribution_source: r.attribution_source,
      activated_at: r.activated_at,
      deactivated_at: r.deactivated_at,
      created_at: r.created_at,
      updated_at: r.updated_at
    }));

    return {
      user: {
        id: user.id,
        referral_code: user.referral_code,
        share_url: this.buildShareUrl(user.referral_code),
        referred_by_user_id: user.referred_by_user_id ? "linked" : null,
        base_discount_pct: user.base_discount_pct
      },
      billingState: mergedBillingState,
      liveProviderSync,
      referrals: anonymizedReferrals,
      auditLogs: auditLogs.slice(0, 25),
      recentInvoices: invoices.slice(0, 12),
      unreadNotificationCount
    };
  }

  /**
   * Returns locally cached user/billing snapshot for audience targeting when Firestore IAM
   * is unavailable in local preview environments.
   */
  public getLocalAudienceSnapshot(): Array<{
    uid: string;
    email: string;
    displayName: string;
    subscriptionStatus: UserBillingStateRecord["subscription_status"];
  }> {
    return Object.values(this.localState.users).map((u) => {
      const b = this.localState.billingStates[u.id];
      return {
        uid: u.id,
        email: u.email,
        displayName: u.display_name,
        subscriptionStatus: b?.subscription_status || "INACTIVE"
      };
    });
  }

  /**
   * Computes an authoritative pre-checkout line-item breakdown for a plan, optionally
   * validating a referral code before binding or payment confirmation.
   */
  public async previewCheckout(params: {
    userId: string;
    email?: string;
    displayName?: string;
    planId: string;
    referralCode?: string;
    deviceFingerprint?: string | null;
  }): Promise<{
    planId: string;
    alreadyReferred: boolean;
    referralCodeValid: boolean;
    referralCodeApplied?: string;
    referralError?: string;
    breakdown: BillingLineItems;
  }> {
    const { user, billingState } = await this.ensureUserReferralProfile({
      userId: params.userId,
      email: params.email,
      displayName: params.displayName,
      deviceFingerprint: params.deviceFingerprint
    });

    const baseAmount = getPlanBaseAmountInr(params.planId);
    let effectiveBasePct = user.base_discount_pct;
    let referralCodeValid = false;
    let referralCodeApplied: string | undefined;
    let referralError: string | undefined;

    if (params.referralCode && params.referralCode.trim().length > 0) {
      const cleanCode = sanitizeReferralCode(params.referralCode);
      if (!cleanCode) {
        referralError = "Invalid code format (expected e.g. TB-8X92KM).";
      } else if (user.referred_by_user_id) {
        referralError = "Your account already has a referral applied.";
      } else if (cleanCode === user.referral_code) {
        referralError = "You cannot use your own referral code.";
      } else {
        const referrer = await this.lookupReferrerByCode(cleanCode);
        if (!referrer) {
          referralError = "Referral code not found.";
        } else if (
          user.normalized_email &&
          referrer.normalized_email &&
          user.normalized_email === referrer.normalized_email
        ) {
          referralError = "Self-referral via email alias is not allowed.";
        } else if (
          user.device_fingerprint_hash &&
          referrer.device_fingerprint_hash &&
          user.device_fingerprint_hash === referrer.device_fingerprint_hash
        ) {
          referralError = "This device matches the referrer's account.";
        } else if (referrer.referred_by_user_id === user.id) {
          referralError = "Circular referrals are not permitted.";
        } else {
          referralCodeValid = true;
          referralCodeApplied = cleanCode;
          effectiveBasePct = REFERRAL_WELCOME_DISCOUNT_PCT;
        }
      }
    }

    const effectiveDiscountPct = calculateEffectiveDiscountPct(
      effectiveBasePct,
      billingState.active_referral_count
    );

    const breakdown = calculateBillingBreakdown({
      baseAmount,
      discountPct: effectiveDiscountPct,
      taxRatePct: DEFAULT_GST_RATE_PCT,
      platformFee: 0,
      currency: "INR"
    });

    return {
      planId: params.planId,
      alreadyReferred: Boolean(user.referred_by_user_id),
      referralCodeValid,
      referralCodeApplied,
      referralError,
      breakdown
    };
  }

  /**
   * Logs PAYMENT_STARTED in the genealogy tree ledger when a user initiates checkout.
   */
  public async recordCheckoutStarted(params: {
    userId: string;
    email?: string;
    displayName?: string;
    provider: BillingProvider;
    planId: string;
    amount: number;
    currency?: string;
    subscriptionId?: string | null;
    providerCustomerId?: string | null;
  }): Promise<void> {
    const profile = await this.ensureUserReferralProfile({
      userId: params.userId,
      email: params.email,
      displayName: params.displayName
    });
    const parentId = profile.user.referred_by_user_id;
    const parentNode = parentId ? await this.treeLedger.getNode(parentId) : null;

    await this.treeLedger.recordLifecycleEvent({
      eventType: "PAYMENT_STARTED",
      userId: params.userId,
      customerId: profile.user.customer_id || buildDeterministicCustomerId(params.userId),
      providerCustomerId: params.providerCustomerId ?? null,
      email: profile.user.email || params.email || "",
      displayName: profile.user.display_name || params.displayName || "",
      referralCode: profile.user.referral_code,
      parentUserId: parentId,
      parentCustomerId: parentNode?.customer_id || (parentId ? buildDeterministicCustomerId(parentId) : null),
      parentReferralCode:
        parentNode?.referral_code || profile.user.referred_by_referral_code || null,
      subscriptionStatus: "PENDING_PAYMENT",
      referralStatusForParent: "PENDING_PAYMENT",
      provider: params.provider,
      providerEventId: params.subscriptionId || null,
      planId: params.planId,
      amount: params.amount,
      currency: params.currency || "INR",
      baseDiscountPct: profile.user.base_discount_pct,
      effectiveDiscountPct: profile.billingState.effective_discount_pct,
      notes: `Checkout initiated for ${params.planId} via ${formatProviderLabel(params.provider)}.`
    });
  }

  /**
   * Processes an authenticated in-app subscription cancellation through the same
   * ACID discount recalculation, parent notification, and referral tree ledger pipeline.
   */
  public async cancelUserSubscription(params: {
    userId: string;
    email?: string;
    displayName?: string;
    provider?: BillingProvider;
    reason?: string;
  }) {
    const eventId = `inapp_cancel_${params.userId}_${Date.now()}`;
    return this.processSubscriptionWebhookEvent({
      eventId,
      provider: params.provider === "APPLE_IAP" || params.provider === "GOOGLE_PLAY" ? "REVENUECAT" : "DODO",
      billingProvider: params.provider || "DODO",
      eventType: params.reason || "subscription.canceled_in_app",
      action: "CANCEL",
      userId: params.userId,
      userEmail: params.email,
      userDisplayName: params.displayName,
      rawPayload: {
        source: "in_app_settings_cancel",
        userId: params.userId,
        timestamp: Date.now()
      }
    });
  }

  private async lookupReferrerByCode(cleanCode: string): Promise<ReferralUserRecord | null> {
    if (this.firestoreAvailable && this.adminDb) {
      try {
        const codeSnap = await this.adminDb.collection("referral_codes").doc(cleanCode).get();
        if (!codeSnap.exists) return null;
        const uid = (codeSnap.data() as any).user_id;
        const userSnap = await this.adminDb.collection("users").doc(uid).get();
        if (!userSnap.exists) return null;
        return { id: uid, ...(userSnap.data() as any) } as ReferralUserRecord;
      } catch (err: any) {
        if (isPermissionOrUnavailableError(err)) {
          this.firestoreAvailable = false;
        } else {
          throw err;
        }
      }
    }

    const uid = this.localState.referralCodes[cleanCode];
    if (!uid) return null;
    return this.localState.users[uid] || null;
  }
}

function mapBillingStatusToTreeStatus(
  status: UserBillingStateRecord["subscription_status"]
): TreeSubscriptionStatus {
  switch (status) {
    case "ACTIVE":
      return "ACTIVE";
    case "TRIAL":
      return "TRIAL";
    case "CANCELED":
      return "CANCELED";
    case "PAYMENT_FAILED":
      return "PAYMENT_DECLINED";
    default:
      return "INACTIVE";
  }
}

function formatProviderLabel(provider: BillingProvider): string {
  switch (provider) {
    case "APPLE_IAP":
      return "Apple App Store";
    case "GOOGLE_PLAY":
      return "Google Play";
    default:
      return "Dodo Payments";
  }
}
