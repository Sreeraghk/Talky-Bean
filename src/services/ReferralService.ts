import { ApiService, API_ENDPOINTS } from './ApiService';
import { SubscriptionService } from './SubscriptionService';

export type BillingProvider = 'DODO' | 'APPLE_IAP' | 'GOOGLE_PLAY';
export type ReferralStatus = 'PENDING_PAYMENT' | 'ACTIVE' | 'CANCELED' | 'PAYMENT_FAILED';
export type NotificationCategory = 'REFERRAL' | 'PAYMENT' | 'SUPPORT' | 'ADMIN';
export type NotificationEventType =
  | 'REFERRAL_SIGNED_UP'
  | 'REFERRAL_PAID'
  | 'DISCOUNT_INCREASED'
  | 'DISCOUNT_REVOKED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_FAILED'
  | 'COMPLAINT_REGISTERED'
  | 'COMPLAINT_RESOLVED'
  | 'ADMIN_MESSAGE';

export interface NotificationAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export interface LiveProviderSubscriptionSnapshot {
  source: 'REVENUECAT' | 'DODO_PAYMENTS' | 'BILLING_LEDGER';
  provider: BillingProvider;
  providerLabel: string;
  liveVerified: boolean;
  subscriptionStatus: 'ACTIVE' | 'TRIAL' | 'CANCELED' | 'PAYMENT_FAILED' | 'INACTIVE';
  baseSubscriptionAmount: number;
  currency: string;
  productId: string | null;
  providerSubscriptionId: string | null;
  nextBillingDate: number | null;
  syncedAt: number;
}

export interface BillingLineItems {
  currency: string;
  base_amount: number;
  discount_pct: number;
  discount_amount: number;
  discounted_base: number;
  tax_rate_pct: number;
  tax_amount: number;
  platform_fee: number;
  net_payable: number;
}

export interface UserBillingState {
  user_id: string;
  provider: BillingProvider;
  provider_subscription_id: string | null;
  subscription_status: 'ACTIVE' | 'TRIAL' | 'CANCELED' | 'PAYMENT_FAILED' | 'INACTIVE';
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

export interface ReferralEntry {
  id: string;
  referrer_id: string;
  referred_user_id: string;
  referred_display_name: string;
  referred_email_masked: string;
  status: ReferralStatus;
  discount_contribution_pct: number;
  attribution_source: 'DEEP_LINK' | 'CHECKOUT_CODE';
  activated_at: number | null;
  deactivated_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface DiscountAuditLog {
  id: string;
  user_id: string;
  trigger_referral_id: string | null;
  event_reason: 'REFERRAL_ACTIVATED' | 'REFERRAL_CANCELED' | 'REFERRAL_PAYMENT_FAILED' | 'REFERRAL_REACTIVATED';
  previous_discount_pct: number;
  new_discount_pct: number;
  previous_payable_amount: number;
  new_payable_amount: number;
  created_at: number;
}

export interface AppNotification {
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

export interface ReferralSummary {
  user: {
    id: string;
    referral_code: string;
    share_url: string;
    referred_by_user_id: string | null;
    base_discount_pct: number;
  };
  billingState: UserBillingState;
  liveProviderSync?: LiveProviderSubscriptionSnapshot;
  referrals: ReferralEntry[];
  auditLogs: DiscountAuditLog[];
  recentInvoices: Array<BillingLineItems & { id: string; provider: BillingProvider; status: string; created_at: number }>;
  unreadNotificationCount: number;
}

export interface CheckoutPreviewResult {
  planId: string;
  alreadyReferred: boolean;
  referralCodeValid: boolean;
  referralCodeApplied?: string;
  referralError?: string;
  breakdown: BillingLineItems;
}

export type TreeLifecycleEventType =
  | 'USER_REGISTERED'
  | 'REFERRAL_LINKED'
  | 'PAYMENT_STARTED'
  | 'PAYMENT_ACTIVATED'
  | 'SUBSCRIPTION_CANCELED'
  | 'PAYMENT_DECLINED';

export type TreeSubscriptionStatus =
  | 'ACTIVE'
  | 'TRIAL'
  | 'PENDING_PAYMENT'
  | 'CANCELED'
  | 'PAYMENT_DECLINED'
  | 'INACTIVE';

export interface TreeChildSummary {
  user_id: string;
  customer_id: string;
  display_name: string;
  email_masked: string;
  referral_code: string;
  referral_status: 'PENDING_PAYMENT' | 'ACTIVE' | 'CANCELED' | 'PAYMENT_FAILED';
  subscription_status: TreeSubscriptionStatus;
  discount_contribution_pct: number;
  linked_at: number;
  updated_at: number;
}

export interface ReferralTreeNode {
  user_id: string;
  customer_id: string;
  provider_customer_id: string | null;
  email: string;
  display_name: string;
  referral_code: string;
  parent_user_id: string | null;
  parent_customer_id: string | null;
  parent_referral_code: string | null;
  ancestor_user_ids: string[];
  tree_depth: number;
  subscription_status: TreeSubscriptionStatus;
  provider: BillingProvider | 'NONE';
  base_discount_pct: number;
  effective_discount_pct: number;
  children: TreeChildSummary[];
  total_children_count: number;
  active_children_count: number;
  registered_at: number;
  last_event_type: TreeLifecycleEventType;
  last_event_at: number;
  updated_at: number;
}

export interface ReferralTreeEvent {
  id: string;
  event_type: TreeLifecycleEventType;
  timestamp: number;
  user_id: string;
  customer_id: string;
  provider_customer_id: string | null;
  user_email: string;
  user_display_name: string;
  user_referral_code: string;
  parent_user_id: string | null;
  parent_customer_id: string | null;
  parent_referral_code: string | null;
  children_customer_ids: string[];
  children_referral_codes: string[];
  active_children_count: number;
  subscription_status: TreeSubscriptionStatus;
  provider: BillingProvider | 'NONE';
  provider_event_id: string | null;
  plan_id: string | null;
  amount: number | null;
  currency: string;
  parent_discount_before_pct: number | null;
  parent_discount_after_pct: number | null;
  user_discount_pct: number;
  notes: string;
}

export interface NestedTreeBranch extends ReferralTreeNode {
  child_branches: NestedTreeBranch[];
}

export interface AdminReferralTreeSnapshot {
  summary: {
    totalNodes: number;
    rootNodesCount: number;
    referredNodesCount: number;
    activeProNodesCount: number;
    canceledNodesCount: number;
    declinedNodesCount: number;
    totalEventsLogged: number;
  };
  roots: NestedTreeBranch[];
  nodes: ReferralTreeNode[];
  events: ReferralTreeEvent[];
}

const PENDING_REFERRAL_STORAGE_KEY = 'talkybean_pending_referral_code_v1';

/**
 * Client service for TalkyBean Referrals, Dynamic Discounts, Billing Previews,
 * Unified Notifications, Native OS Share Sheet, and Real-Time SSE Subscription.
 */
export class ReferralService {
  /**
   * Captures referral codes from deep links like:
   * - https://talkybean.app/r/TB-8X92KM
   * - https://talkybean.app/?ref=TB-8X92KM
   */
  static captureReferralFromLocation(): string | null {
    if (typeof window === 'undefined') return null;

    let candidate: string | null = null;
    const pathMatch = window.location.pathname.match(/^\/r\/([A-Za-z0-9-]+)\/?$/i);
    if (pathMatch && pathMatch[1]) {
      candidate = pathMatch[1].trim().toUpperCase();
    } else {
      const params = new URLSearchParams(window.location.search);
      const queryRef = params.get('ref') || params.get('referral') || params.get('code');
      if (queryRef) {
        candidate = queryRef.trim().toUpperCase();
      }
    }

    if (candidate && /^TB-[A-Z0-9]{5,10}$/.test(candidate)) {
      try {
        localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, candidate);
      } catch {
        // Ignore storage quota errors
      }
      return candidate;
    }

    return this.getPendingReferralCode();
  }

  static getPendingReferralCode(): string | null {
    try {
      const saved = localStorage.getItem(PENDING_REFERRAL_STORAGE_KEY);
      if (saved && /^TB-[A-Z0-9]{5,10}$/.test(saved)) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  }

  static setPendingReferralCode(code: string): void {
    const clean = code.trim().toUpperCase();
    try {
      if (clean && /^TB-[A-Z0-9]{5,10}$/.test(clean)) {
        localStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, clean);
      } else if (!clean) {
        localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  static clearPendingReferralCode(): void {
    try {
      localStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Attempts to bind a previously captured /r/<code> deep link as soon as the user authenticates.
   */
  static async claimPendingDeepLinkReferral(displayName?: string): Promise<boolean> {
    const pendingCode = this.getPendingReferralCode();
    if (!pendingCode) return false;

    try {
      await this.bindReferralCode(pendingCode, 'DEEP_LINK', displayName);
      this.clearPendingReferralCode();
      return true;
    } catch (err: any) {
      const code = err?.code || '';
      // Clear unrecoverable / already-bound codes so we don't retry infinitely
      if (
        code === 'REFERRAL_ALREADY_APPLIED' ||
        code === 'ALREADY_REFERRED' ||
        code === 'SELF_REFERRAL_BLOCKED' ||
        code === 'ALIAS_FRAUD_BLOCKED' ||
        code === 'CIRCULAR_REFERRAL_BLOCKED' ||
        code === 'REFERRAL_CODE_NOT_FOUND'
      ) {
        this.clearPendingReferralCode();
      }
      return false;
    }
  }

  /**
   * Idempotently ensures the authenticated user has an immutable Customer ID,
   * unique referral code, and a USER_REGISTERED node in the referral tree ledger.
   */
  static async syncRegistration(displayName?: string): Promise<{
    success: boolean;
    customerId?: string;
    referralCode?: string;
  }> {
    try {
      const deviceId = await SubscriptionService.getDeviceId().catch(() => '');
      const res = await ApiService.fetch(API_ENDPOINTS.USER_SYNC_REGISTRATION, {
        method: 'POST',
        headers: deviceId ? { 'X-Device-Fingerprint': deviceId } : undefined,
        body: JSON.stringify({ displayName })
      });
      if (!res.ok) {
        return { success: false };
      }
      return res.json();
    } catch {
      return { success: false };
    }
  }

  /**
   * Cancels the signed-in user's Pro subscription on the server so parent
   * referral discounts are recalculated, notifications sent, and SUBSCRIPTION_CANCELED
   * is logged in the referral tree ledger.
   */
  static async cancelSubscription(platform?: string): Promise<{
    success: boolean;
    status?: string;
    affectedReferrerId?: string | null;
    newReferrerDiscountPct?: number | null;
  }> {
    const res = await ApiService.fetch(API_ENDPOINTS.PAYMENTS_CANCEL_SUBSCRIPTION, {
      method: 'POST',
      body: JSON.stringify({ platform })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Failed to cancel subscription (HTTP ${res.status})`);
    }
    return data;
  }

  /**
   * Admin-only endpoint: fetches the complete referral genealogy tree & lifecycle audit ledger.
   */
  static async getAdminReferralTree(params?: {
    q?: string;
    eventType?: TreeLifecycleEventType | 'ALL';
    limit?: number;
  }): Promise<AdminReferralTreeSnapshot> {
    const qs = new URLSearchParams();
    if (params?.q && params.q.trim()) qs.set('q', params.q.trim());
    if (params?.eventType && params.eventType !== 'ALL') qs.set('eventType', params.eventType);
    if (params?.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString();
    const url = queryStr
      ? `${API_ENDPOINTS.ADMIN_REFERRAL_TREE}?${queryStr}`
      : API_ENDPOINTS.ADMIN_REFERRAL_TREE;
    const res = await ApiService.fetch(url, { method: 'GET' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Failed to load referral tree ledger (HTTP ${res.status})`);
    }
    return data as AdminReferralTreeSnapshot;
  }

  static async getSummary(): Promise<ReferralSummary> {
    const deviceId = await SubscriptionService.getDeviceId().catch(() => '');
    const res = await ApiService.fetch(API_ENDPOINTS.REFERRALS_SUMMARY, {
      method: 'GET',
      headers: deviceId ? { 'X-Device-Fingerprint': deviceId } : undefined
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to fetch referral summary (HTTP ${res.status})`);
    }
    return res.json();
  }

  static async bindReferralCode(
    referralCode: string,
    source: 'DEEP_LINK' | 'CHECKOUT_CODE' = 'CHECKOUT_CODE',
    displayName?: string
  ): Promise<{ success: boolean; billingState: UserBillingState; message: string }> {
    const deviceFingerprint = await SubscriptionService.getDeviceId().catch(() => undefined);
    const res = await ApiService.fetch(API_ENDPOINTS.REFERRALS_BIND, {
      method: 'POST',
      body: JSON.stringify({
        referralCode: referralCode.trim().toUpperCase(),
        source,
        deviceFingerprint,
        displayName
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.error || `Could not apply referral code (HTTP ${res.status})`) as Error & { code?: string };
      error.code = data.code;
      throw error;
    }
    return data;
  }

  static async previewCheckout(
    planId: 'pro_monthly' | 'pro_yearly',
    referralCode?: string
  ): Promise<CheckoutPreviewResult> {
    const deviceFingerprint = await SubscriptionService.getDeviceId().catch(() => undefined);
    const res = await ApiService.fetch(API_ENDPOINTS.REFERRALS_PREVIEW_CHECKOUT, {
      method: 'POST',
      body: JSON.stringify({
        planId,
        referralCode: referralCode?.trim() || undefined,
        deviceFingerprint
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to preview checkout pricing (HTTP ${res.status})`);
    }
    return res.json();
  }

  static async getNotifications(
    category?: NotificationCategory
  ): Promise<{ notifications: AppNotification[]; unreadCount: number }> {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    const res = await ApiService.fetch(`${API_ENDPOINTS.NOTIFICATIONS_LIST}${query}`, {
      method: 'GET'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to load notifications (HTTP ${res.status})`);
    }
    return res.json();
  }

  static async markNotificationsRead(notificationIds?: string[]): Promise<{ updated: number }> {
    const res = await ApiService.fetch(API_ENDPOINTS.NOTIFICATIONS_MARK_READ, {
      method: 'POST',
      body: JSON.stringify({ notificationIds })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Failed to update read status (HTTP ${res.status})`);
    }
    return res.json();
  }

  /**
   * Triggers the native OS share sheet via Web Share API (works on modern web, iOS, and Android WebViews).
   * Zero third-party WhatsApp/Telegram/SMS SDKs or API keys.
   * Gracefully falls back to clipboard copy on unsupported desktop browsers.
   */
  static async shareReferralLink(params: {
    referralCode: string;
    shareUrl: string;
  }): Promise<{ method: 'native_share' | 'clipboard' | 'cancelled'; message: string }> {
    const shareTitle = 'Learn languages faster with TalkyBean';
    const shareText = `Join me on TalkyBean and get 10% off your Pro plan using my referral code ${params.referralCode}:`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: params.shareUrl
        });
        return { method: 'native_share', message: 'Referral link shared!' };
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return { method: 'cancelled', message: 'Share cancelled.' };
        }
        // Fall through to clipboard copy if share sheet failed
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(`${shareText} ${params.shareUrl}`);
      return { method: 'clipboard', message: 'Referral link copied to clipboard!' };
    }

    throw new Error('Sharing is unavailable on this browser. Copy your referral link manually.');
  }

  /**
   * Subscribes to real-time SSE updates (`billing_state_updated`, `new_notification`)
   * using a single-use server ticket + automatic exponential backoff reconnect.
   */
  static subscribeRealtime(handlers: {
    onBillingUpdate?: (billingState: UserBillingState) => void;
    onNewNotification?: (notification: AppNotification) => void;
    onConnectionChange?: (connected: boolean) => void;
  }): () => void {
    let closed = false;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;
    const seenEventIds = new Set<string>();

    const connect = async () => {
      if (closed) return;
      try {
        const ticketRes = await ApiService.fetch(API_ENDPOINTS.REALTIME_TICKET, {
          method: 'POST'
        });
        if (!ticketRes.ok) {
          throw new Error(`Ticket HTTP ${ticketRes.status}`);
        }
        const { ticket } = await ticketRes.json();
        if (closed || !ticket) return;

        const streamUrl = ApiService.getEndpointUrl(
          `${API_ENDPOINTS.REALTIME_EVENTS}?ticket=${encodeURIComponent(ticket)}`
        );

        eventSource = new EventSource(streamUrl);

        eventSource.addEventListener('connected', () => {
          retryAttempt = 0;
          handlers.onConnectionChange?.(true);
        });

        eventSource.addEventListener('billing_state_updated', (ev: MessageEvent) => {
          if (ev.lastEventId && seenEventIds.has(ev.lastEventId)) return;
          if (ev.lastEventId) seenEventIds.add(ev.lastEventId);
          try {
            const parsed = JSON.parse(ev.data) as UserBillingState;
            handlers.onBillingUpdate?.(parsed);
          } catch {
            // Ignore malformed frame
          }
        });

        eventSource.addEventListener('new_notification', (ev: MessageEvent) => {
          if (ev.lastEventId && seenEventIds.has(ev.lastEventId)) return;
          if (ev.lastEventId) seenEventIds.add(ev.lastEventId);
          try {
            const parsed = JSON.parse(ev.data) as AppNotification;
            handlers.onNewNotification?.(parsed);
          } catch {
            // Ignore malformed frame
          }
        });

        eventSource.onerror = () => {
          handlers.onConnectionChange?.(false);
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          scheduleReconnect();
        };
      } catch {
        handlers.onConnectionChange?.(false);
        scheduleReconnect();
      }
    };

    const scheduleReconnect = () => {
      if (closed) return;
      const delayMs = Math.min(30_000, 1500 * Math.pow(2, retryAttempt));
      retryAttempt = Math.min(retryAttempt + 1, 5);
      reconnectTimer = setTimeout(() => {
        void connect();
      }, delayMs);
    };

    void connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      handlers.onConnectionChange?.(false);
    };
  }
}
