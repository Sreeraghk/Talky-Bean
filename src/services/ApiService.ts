import { CloudStatsService } from './CloudStatsService';
import { platformService } from './PlatformService';

/**
 * Canonical endpoints across Talky Bean
 */
export const API_ENDPOINTS = {
  AI_GENERATE_CONTENT: '/api/ai/generateContent',
  AI_GENERATE_CONTENT_STREAM: '/api/ai/generateContentStream',
  READING_MODULES_GENERATE: '/api/reading-modules/generate',
  READING_MODULES_BASE: '/api/reading-modules',
  READING_MODULES_PENDING: '/api/reading-modules/jobs/pending',
  PAYMENTS_DODO_CHECKOUT: '/api/payments/dodo/checkout',
  PAYMENTS_DODO_WEBHOOK: '/api/payments/dodo/webhook',
  PAYMENTS_SUBSCRIPTION_STATUS: '/api/payments/subscription-status',
  PAYMENTS_CANCEL_SUBSCRIPTION: '/api/payments/cancel-subscription',
  PAYMENTS_COMPLIANCE_REPORT: '/api/payments/compliance-report',
  USER_SYNC_REGISTRATION: '/api/user/sync-registration',
  USER_PERSONAL_GOALS: '/api/user/personal-goals',
  REFERRALS_SUMMARY: '/api/referrals/summary',
  REFERRALS_BIND: '/api/referrals/bind',
  REFERRALS_PREVIEW_CHECKOUT: '/api/referrals/preview-checkout',
  ADMIN_REFERRAL_TREE: '/api/admin/referral-tree',
  SUPPORT_CHAT_SESSION: '/api/support-chat/session',
  SUPPORT_CHAT_MESSAGE: '/api/support-chat/message',
  ADMIN_SUPPORT_CHATS_OVERVIEW: '/api/admin/support-chats/overview',
  ADMIN_SUPPORT_CHATS_BASE: '/api/admin/support-chats',
  NOTIFICATIONS_LIST: '/api/notifications',
  NOTIFICATIONS_MARK_READ: '/api/notifications/mark-read',
  REALTIME_TICKET: '/api/realtime/ticket',
  REALTIME_EVENTS: '/api/realtime/events',
  HEALTH: '/api/health',
} as const;

export type ApiEndpointKey = keyof typeof API_ENDPOINTS;

/**
 * Centralized API service & configuration
 * Supports seamless execution across:
 *  - Local Vite development (same-origin relative URLs)
 *  - Web production deployments (custom domain / Cloud Run)
 *  - Native mobile apps via Capacitor (resolves to authoritative backend host)
 */
export class ApiService {
  private static defaultProductionHost = 'https://talkybean.com';

  /**
   * Resolves the base URL depending on platform and environment configuration
   */
  static getBaseUrl(): string {
    const configuredBase = (typeof import.meta !== 'undefined' && (import.meta as any).env) 
      ? (import.meta as any).env.VITE_API_BASE_URL 
      : (typeof process !== 'undefined' ? process.env?.VITE_API_BASE_URL : undefined);
    if (configuredBase && typeof configuredBase === 'string' && configuredBase.trim().length > 0) {
      return configuredBase.trim().replace(/\/+$/, '');
    }

    // In native Capacitor (Android / iOS), relative requests to /api fail because
    // the webview runs under capacitor:// or https://localhost.
    // Native apps must target the remote production backend API.
    if (platformService.isNative()) {
      return this.defaultProductionHost;
    }

    // In web browser (dev server, preview, and production web),
    // relative paths keep requests on the current origin with zero CORS friction.
    return '';
  }

  /**
   * Formats a complete endpoint URL
   */
  static getEndpointUrl(endpoint: string): string {
    if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
      return endpoint;
    }
    const base = this.getBaseUrl();
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return base ? `${base}${cleanEndpoint}` : cleanEndpoint;
  }

  /**
   * Assembles standard HTTP headers including verified Firebase ID token when signed in
   */
  static async getAuthHeaders(customHeaders: Record<string, string> = {}, forceRefresh = false): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...customHeaders
    };

    try {
      const idToken = await CloudStatsService.getIdToken(forceRefresh);
      if (idToken) {
        headers['Authorization'] = `Bearer ${idToken}`;
      }
    } catch (e) {
      // Proceed without token if user is unauthenticated guest
    }

    return headers;
  }

  /**
   * Centralized authenticated fetch wrapper
   */
  static async fetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
    const url = this.getEndpointUrl(endpoint);
    const existingHeaders = (options.headers as Record<string, string>) || {};
    const headers = await this.getAuthHeaders(existingHeaders);

    return fetch(url, {
      ...options,
      headers
    });
  }

  /**
   * Initializes a Dodo Payments checkout session through the secure server endpoint
   */
  static async createCheckoutSession(
    planId: string,
    options?: { referralCode?: string; deviceFingerprint?: string }
  ): Promise<{
    checkoutUrl?: string;
    subscriptionId?: string;
    isSandbox?: boolean;
    environment?: string;
    metadata?: any;
    billingBreakdown?: {
      currency: string;
      base_amount: number;
      discount_pct: number;
      discount_amount: number;
      discounted_base: number;
      tax_rate_pct: number;
      tax_amount: number;
      platform_fee: number;
      net_payable: number;
    };
  }> {
    const response = await this.fetch(API_ENDPOINTS.PAYMENTS_DODO_CHECKOUT, {
      method: 'POST',
      body: JSON.stringify({
        planId,
        referralCode: options?.referralCode,
        deviceFingerprint: options?.deviceFingerprint
      })
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.error || `Payment session error (HTTP ${response.status})`);
    }

    return response.json();
  }

  /**
   * Queries the server for verified subscription status
   */
  static async getSubscriptionStatus(): Promise<{
    userId: string;
    isPro: boolean;
    entitlement: string;
    statutoryCompliance?: any;
    auditLogs?: any[];
  }> {
    const response = await this.fetch(API_ENDPOINTS.PAYMENTS_SUBSCRIPTION_STATUS, {
      method: 'GET'
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.error || `Subscription check error (HTTP ${response.status})`);
    }

    return response.json();
  }
}
