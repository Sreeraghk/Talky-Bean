import type { BillingLineItems } from "./billingMath";

export type BillingProvider = "DODO" | "APPLE_IAP" | "GOOGLE_PLAY";

export interface ProviderDiscountSyncParams {
  userId: string;
  provider: BillingProvider;
  providerSubscriptionId?: string | null;
  effectiveDiscountPct: number;
  breakdown: BillingLineItems;
  reason: string;
}

export interface ProviderSyncResult {
  synced: boolean;
  provider: BillingProvider;
  mode: "live_api" | "skipped_unconfigured" | "error";
  detail: string;
}

/**
 * Synchronizes the user's recalculated next-cycle referral discount with the active
 * billing provider so the upcoming renewal invoice matches `next_cycle_payable_amount`:
 * - Web (Dodo Payments): Updates subscription metadata / discount tier via Dodo API.
 * - Mobile (Apple IAP / Google Play via RevenueCat): Updates RevenueCat subscriber
 *   attributes so StoreKit / Play Billing promotional offer entitlements stay aligned.
 */
export async function syncProviderDiscountState(
  params: ProviderDiscountSyncParams
): Promise<ProviderSyncResult> {
  const { userId, provider, providerSubscriptionId, effectiveDiscountPct, breakdown, reason } = params;

  if (provider === "DODO") {
    const dodoApiKey = process.env.DODO_PAYMENTS_API_KEY;
    const dodoEnv = process.env.DODO_PAYMENTS_ENVIRONMENT || "test_mode";
    const baseUrl =
      dodoEnv === "live_mode"
        ? "https://live.dodopayments.com/v1"
        : "https://test.dodopayments.com/v1";

    if (
      !dodoApiKey ||
      dodoApiKey === "MISSING_KEY" ||
      dodoApiKey.includes("YOUR_") ||
      !providerSubscriptionId ||
      providerSubscriptionId.startsWith("sub_sandbox_")
    ) {
      return {
        synced: false,
        provider,
        mode: "skipped_unconfigured",
        detail: "Dodo Payments API key or live subscription ID not active; local billing state updated."
      };
    }

    try {
      const response = await fetch(
        `${baseUrl}/subscriptions/${encodeURIComponent(providerSubscriptionId)}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${dodoApiKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            metadata: {
              userId,
              referral_discount_pct: String(effectiveDiscountPct),
              next_cycle_base_amount: String(breakdown.base_amount),
              next_cycle_discount_amount: String(breakdown.discount_amount),
              next_cycle_tax_amount: String(breakdown.tax_amount),
              next_cycle_payable_amount: String(breakdown.net_payable),
              discount_sync_reason: reason,
              discount_synced_at: new Date().toISOString()
            }
          })
        }
      );

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        console.warn(`[ProviderSync][Dodo] HTTP ${response.status} syncing ${providerSubscriptionId}: ${body.slice(0, 240)}`);
        return {
          synced: false,
          provider,
          mode: "error",
          detail: `Dodo API returned HTTP ${response.status}`
        };
      }

      console.log(
        `[ProviderSync][Dodo] Synced subscription ${providerSubscriptionId} -> ${effectiveDiscountPct}% discount (next payable: ${breakdown.currency} ${breakdown.net_payable})`
      );
      return {
        synced: true,
        provider,
        mode: "live_api",
        detail: `Dodo subscription ${providerSubscriptionId} updated to ${effectiveDiscountPct}% discount.`
      };
    } catch (err: any) {
      console.warn("[ProviderSync][Dodo] Network error:", err?.message || err);
      return {
        synced: false,
        provider,
        mode: "error",
        detail: err?.message || "Dodo network failure"
      };
    }
  }

  // Mobile IAP: Apple App Store / Google Play orchestrated via RevenueCat Subscriber Attributes
  const rcSecretKey = process.env.REVENUECAT_SECRET_KEY;
  if (!rcSecretKey || rcSecretKey === "MISSING_KEY" || rcSecretKey.includes("YOUR_")) {
    return {
      synced: false,
      provider,
      mode: "skipped_unconfigured",
      detail: "REVENUECAT_SECRET_KEY not configured; mobile offer tier recorded in billing state."
    };
  }

  try {
    const offerTier =
      effectiveDiscountPct >= 100
        ? "REFERRAL_100_FREE"
        : effectiveDiscountPct > 0
        ? `REFERRAL_${effectiveDiscountPct}_OFF`
        : "STANDARD_BASE";

    const response = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}/attributes`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${rcSecretKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          attributes: {
            referral_discount_pct: { value: String(effectiveDiscountPct) },
            referral_offer_tier: { value: offerTier },
            next_cycle_payable_amount: { value: String(breakdown.net_payable) },
            discount_sync_reason: { value: reason }
          }
        })
      }
    );

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      console.warn(`[ProviderSync][RevenueCat] HTTP ${response.status} for ${userId}: ${body.slice(0, 240)}`);
      return {
        synced: false,
        provider,
        mode: "error",
        detail: `RevenueCat API returned HTTP ${response.status}`
      };
    }

    console.log(
      `[ProviderSync][RevenueCat] Synced subscriber ${userId} -> ${offerTier} (${effectiveDiscountPct}% off)`
    );
    return {
      synced: true,
      provider,
      mode: "live_api",
      detail: `RevenueCat subscriber attributes updated to ${offerTier}.`
    };
  } catch (err: any) {
    console.warn("[ProviderSync][RevenueCat] Network error:", err?.message || err);
    return {
      synced: false,
      provider,
      mode: "error",
      detail: err?.message || "RevenueCat network failure"
    };
  }
}

export interface LiveProviderSubscriptionSnapshot {
  source: "REVENUECAT" | "DODO_PAYMENTS" | "BILLING_LEDGER";
  provider: BillingProvider;
  providerLabel: string;
  liveVerified: boolean;
  subscriptionStatus: "ACTIVE" | "TRIAL" | "CANCELED" | "PAYMENT_FAILED" | "INACTIVE";
  baseSubscriptionAmount: number;
  currency: string;
  productId: string | null;
  providerSubscriptionId: string | null;
  nextBillingDate: number | null;
  syncedAt: number;
}

const liveProviderCache = new Map<string, { expiresAt: number; data: LiveProviderSubscriptionSnapshot }>();
const LIVE_CACHE_TTL_MS = 45_000;

/**
 * Fetches live subscription pricing, currency, status, and renewal date directly from
 * RevenueCat (Apple App Store / Google Play) or Dodo Payments (Web), falling back safely
 * to the server's authoritative billing ledger when keys/subscriptions are not yet active.
 */
export async function fetchLiveProviderSubscription(params: {
  userId: string;
  currentProvider: BillingProvider;
  providerSubscriptionId: string | null;
  fallbackStatus: "ACTIVE" | "TRIAL" | "CANCELED" | "PAYMENT_FAILED" | "INACTIVE";
  fallbackAmount: number;
  fallbackCurrency: string;
  fallbackPlanId: string;
  fallbackNextBillingDate: number | null;
}): Promise<LiveProviderSubscriptionSnapshot> {
  const cacheKey = `${params.userId}:${params.currentProvider}:${params.providerSubscriptionId || "none"}`;
  const cached = liveProviderCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const now = Date.now();
  const dodoApiKey = process.env.DODO_PAYMENTS_API_KEY;
  const dodoEnv = process.env.DODO_PAYMENTS_ENVIRONMENT || "test_mode";
  const dodoBaseUrl =
    dodoEnv === "live_mode"
      ? "https://live.dodopayments.com/v1"
      : "https://test.dodopayments.com/v1";
  const rcSecretKey = process.env.REVENUECAT_SECRET_KEY;

  // 1. Check RevenueCat live API first for mobile providers (or whenever RC key is configured)
  const shouldQueryRevenueCat =
    Boolean(rcSecretKey && rcSecretKey !== "MISSING_KEY" && !rcSecretKey.includes("YOUR_")) &&
    (params.currentProvider === "APPLE_IAP" ||
      params.currentProvider === "GOOGLE_PLAY" ||
      !params.providerSubscriptionId);

  if (shouldQueryRevenueCat && rcSecretKey) {
    try {
      const rcRes = await fetch(
        `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(params.userId)}`,
        {
          headers: {
            Authorization: `Bearer ${rcSecretKey}`,
            "Content-Type": "application/json"
          },
          signal: AbortSignal.timeout(4000)
        }
      );

      if (rcRes.ok) {
        const rcData: any = await rcRes.json();
        const subscriber = rcData?.subscriber || {};
        const ent = subscriber?.entitlements?.["TALKY_BEAN_PRO"];
        const subscriptionsMap: Record<string, any> = subscriber?.subscriptions || {};
        const activeSubKey =
          ent?.product_identifier ||
          Object.keys(subscriptionsMap).find((k) => {
            const exp = subscriptionsMap[k]?.expires_date
              ? new Date(subscriptionsMap[k].expires_date).getTime()
              : null;
            return !exp || exp > now;
          }) ||
          null;
        const subObj = activeSubKey ? subscriptionsMap[activeSubKey] : null;

        if (ent || subObj) {
          const store = String(subObj?.store || ent?.store || "").toLowerCase();
          const detectedProvider: BillingProvider = store.includes("app_store")
            ? "APPLE_IAP"
            : store.includes("play_store")
            ? "GOOGLE_PLAY"
            : params.currentProvider === "APPLE_IAP"
            ? "APPLE_IAP"
            : "GOOGLE_PLAY";

          const expiresMs = (subObj?.expires_date || ent?.expires_date)
            ? new Date(subObj?.expires_date || ent?.expires_date).getTime()
            : params.fallbackNextBillingDate;
          const isTrial = String(subObj?.period_type || "").toLowerCase() === "trial";
          const hasBillingIssue = Boolean(subObj?.billing_issues_detected_at);
          const isUnsubscribed = Boolean(subObj?.unsubscribe_detected_at);
          const isStillValid = !expiresMs || expiresMs > now;

          let liveStatus: LiveProviderSubscriptionSnapshot["subscriptionStatus"] = params.fallbackStatus;
          if (hasBillingIssue) liveStatus = "PAYMENT_FAILED";
          else if (isTrial && isStillValid) liveStatus = "TRIAL";
          else if (isStillValid) liveStatus = isUnsubscribed ? "CANCELED" : "ACTIVE";
          else liveStatus = "INACTIVE";

          const livePrice =
            typeof subObj?.price?.amount === "number" && subObj.price.amount > 0
              ? subObj.price.amount
              : params.fallbackAmount;
          const liveCurrency =
            typeof subObj?.price?.currency === "string" && subObj.price.currency.trim()
              ? subObj.price.currency.trim().toUpperCase()
              : params.fallbackCurrency;

          const snapshot: LiveProviderSubscriptionSnapshot = {
            source: "REVENUECAT",
            provider: detectedProvider,
            providerLabel:
              detectedProvider === "APPLE_IAP"
                ? "RevenueCat · Apple App Store"
                : "RevenueCat · Google Play",
            liveVerified: true,
            subscriptionStatus: liveStatus,
            baseSubscriptionAmount: livePrice,
            currency: liveCurrency,
            productId: activeSubKey || params.fallbackPlanId,
            providerSubscriptionId: subObj?.store_transaction_id || params.providerSubscriptionId,
            nextBillingDate: expiresMs || params.fallbackNextBillingDate,
            syncedAt: now
          };

          liveProviderCache.set(cacheKey, { expiresAt: now + LIVE_CACHE_TTL_MS, data: snapshot });
          return snapshot;
        }
      }
    } catch (err: any) {
      console.warn("[ProviderSync][RevenueCat Live Fetch]:", err?.message || err);
    }
  }

  // 2. Check Dodo Payments live API when web subscription ID & API key are available
  const shouldQueryDodo =
    Boolean(dodoApiKey && dodoApiKey !== "MISSING_KEY" && !dodoApiKey.includes("YOUR_")) &&
    Boolean(params.providerSubscriptionId && !params.providerSubscriptionId.startsWith("sub_sandbox_"));

  if (shouldQueryDodo && dodoApiKey && params.providerSubscriptionId) {
    try {
      const dodoRes = await fetch(
        `${dodoBaseUrl}/subscriptions/${encodeURIComponent(params.providerSubscriptionId)}`,
        {
          headers: {
            Authorization: `Bearer ${dodoApiKey}`,
            "Content-Type": "application/json"
          },
          signal: AbortSignal.timeout(4000)
        }
      );

      if (dodoRes.ok) {
        const dodoData: any = await dodoRes.json();
        const rawStatus = String(dodoData?.status || "").toLowerCase();
        let liveStatus: LiveProviderSubscriptionSnapshot["subscriptionStatus"] = params.fallbackStatus;
        if (rawStatus === "active") liveStatus = "ACTIVE";
        else if (rawStatus === "trialing" || rawStatus === "trial") liveStatus = "TRIAL";
        else if (rawStatus === "cancelled" || rawStatus === "canceled" || rawStatus === "expired") liveStatus = "CANCELED";
        else if (rawStatus === "on_hold" || rawStatus === "failed" || rawStatus === "past_due") liveStatus = "PAYMENT_FAILED";

        // Dodo recurring_pre_tax_amount is typically in minor units (paise/cents)
        const minorAmount = Number(dodoData?.recurring_pre_tax_amount || 0);
        const liveAmount =
          Number.isFinite(minorAmount) && minorAmount > 0
            ? Math.round((minorAmount / 100) * 100) / 100
            : params.fallbackAmount;
        const liveCurrency =
          typeof dodoData?.currency === "string" && dodoData.currency.trim()
            ? dodoData.currency.trim().toUpperCase()
            : params.fallbackCurrency;
        const nextDateMs = dodoData?.next_billing_date
          ? new Date(dodoData.next_billing_date).getTime()
          : params.fallbackNextBillingDate;

        const snapshot: LiveProviderSubscriptionSnapshot = {
          source: "DODO_PAYMENTS",
          provider: "DODO",
          providerLabel: "Dodo Payments · Web",
          liveVerified: true,
          subscriptionStatus: liveStatus,
          baseSubscriptionAmount: liveAmount,
          currency: liveCurrency,
          productId: dodoData?.product_id || params.fallbackPlanId,
          providerSubscriptionId: params.providerSubscriptionId,
          nextBillingDate: Number.isFinite(nextDateMs) ? nextDateMs : params.fallbackNextBillingDate,
          syncedAt: now
        };

        liveProviderCache.set(cacheKey, { expiresAt: now + LIVE_CACHE_TTL_MS, data: snapshot });
        return snapshot;
      }
    } catch (err: any) {
      console.warn("[ProviderSync][Dodo Live Fetch]:", err?.message || err);
    }
  }

  // 3. Authoritative fallback from billing ledger (synced via Dodo & RevenueCat webhooks)
  const fallbackLabel =
    params.currentProvider === "APPLE_IAP"
      ? "RevenueCat · Apple App Store"
      : params.currentProvider === "GOOGLE_PLAY"
      ? "RevenueCat · Google Play"
      : "Dodo Payments · Web";

  const snapshot: LiveProviderSubscriptionSnapshot = {
    source: "BILLING_LEDGER",
    provider: params.currentProvider,
    providerLabel: fallbackLabel,
    liveVerified: false,
    subscriptionStatus: params.fallbackStatus,
    baseSubscriptionAmount: params.fallbackAmount,
    currency: params.fallbackCurrency,
    productId: params.fallbackPlanId,
    providerSubscriptionId: params.providerSubscriptionId,
    nextBillingDate: params.fallbackNextBillingDate,
    syncedAt: now
  };

  liveProviderCache.set(cacheKey, { expiresAt: now + 15_000, data: snapshot });
  return snapshot;
}

