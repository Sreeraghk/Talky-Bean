import crypto from "crypto";

export const REFERRAL_WELCOME_DISCOUNT_PCT = 10;
export const REFERRAL_CONTRIBUTION_PCT = 30;
export const MAX_DISCOUNT_PCT = 100;
export const DEFAULT_MONTHLY_BASE_INR = 500;
export const DEFAULT_YEARLY_BASE_INR = 4800;
export const DEFAULT_GST_RATE_PCT = 18;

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

/**
 * Exact 2-decimal currency rounding using scaled integers to avoid IEEE-754 drift.
 */
export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Enforces the hard 100% referral discount ceiling:
 *   Effective Discount % = min(100, Base Discount % + 30 * N_active_paid_referrals)
 * Never exceeds 100% and never produces negative amounts or withdrawable wallet credit.
 */
export function calculateEffectiveDiscountPct(
  baseDiscountPct: number,
  activePaidReferralCount: number
): number {
  const safeBase = baseDiscountPct >= REFERRAL_WELCOME_DISCOUNT_PCT ? REFERRAL_WELCOME_DISCOUNT_PCT : 0;
  const safeActiveCount = Math.max(0, Math.floor(Number.isFinite(activePaidReferralCount) ? activePaidReferralCount : 0));
  return Math.min(MAX_DISCOUNT_PCT, safeBase + REFERRAL_CONTRIBUTION_PCT * safeActiveCount);
}

/**
 * Computes transparent line-item billing amounts per TalkyBean tax & discount rules:
 * - Referral discount percentage deducts from the base subscription price (capped at 100%).
 * - Applicable tax (default 18% GST) is computed on the full gross `baseAmount`.
 * - Example: ₹500 base with 50% discount -> discounted_base ₹250.00 + GST ₹90.00 (18% of ₹500) = ₹340.00 net payable.
 */
export function calculateBillingBreakdown(params: {
  baseAmount: number;
  discountPct: number;
  taxRatePct?: number;
  platformFee?: number;
  currency?: string;
}): BillingLineItems {
  const base_amount = roundCurrency(Math.max(0, params.baseAmount));
  const discount_pct = Math.max(0, Math.min(MAX_DISCOUNT_PCT, Math.round(params.discountPct)));
  const tax_rate_pct = Number.isFinite(params.taxRatePct) ? Math.max(0, params.taxRatePct!) : DEFAULT_GST_RATE_PCT;
  const platform_fee = roundCurrency(Math.max(0, params.platformFee ?? 0));

  const discount_amount = roundCurrency((base_amount * discount_pct) / 100);
  const discounted_base = roundCurrency(Math.max(0, base_amount - discount_amount));
  // Statutory tax rule: calculate applicable GST on full gross subscription base amount
  const tax_amount = roundCurrency((base_amount * tax_rate_pct) / 100);
  const net_payable = roundCurrency(discounted_base + tax_amount + platform_fee);

  return {
    currency: params.currency || "INR",
    base_amount,
    discount_pct,
    discount_amount,
    discounted_base,
    tax_rate_pct,
    tax_amount,
    platform_fee,
    net_payable
  };
}

/**
 * Generates an immutable, cryptographically random, non-sequential referral code
 * using an unambiguous alphanumeric alphabet (excludes 0, O, I, 1, L).
 * Example: TB-8X92KM
 */
const REFERRAL_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function generateImmutableReferralCode(): string {
  const bytes = crypto.randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += REFERRAL_ALPHABET[bytes[i] % REFERRAL_ALPHABET.length];
  }
  return `TB-${suffix}`;
}

/**
 * Validates user-supplied referral code syntax safely (blocks injection/malformed strings).
 */
export function sanitizeReferralCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const normalized = raw.trim().toUpperCase();
  if (!/^TB-[A-Z0-9]{5,10}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

/**
 * Canonicalizes email addresses for self-referral / alias fraud blocking:
 * - Lowercases & trims
 * - Strips "+alias" tags on local part
 * - Removes dots in Gmail/Googlemail local parts and normalizes googlemail.com -> gmail.com
 */
export function normalizeEmailForAntiAbuse(email?: string | null): string {
  if (!email || typeof email !== "string") return "";
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return trimmed;

  let local = trimmed.slice(0, atIndex);
  let domain = trimmed.slice(atIndex + 1);

  if (domain === "googlemail.com") {
    domain = "gmail.com";
  }

  const plusIdx = local.indexOf("+");
  if (plusIdx !== -1) {
    local = local.slice(0, plusIdx);
  }

  if (domain === "gmail.com") {
    local = local.replace(/\./g, "");
  }

  return `${local}@${domain}`;
}

/**
 * One-way SHA-256 hash for sensitive anti-abuse signals (device ID, payment method fingerprint).
 */
export function hashAntiAbuseSignal(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  return crypto.createHash("sha256").update(`talkybean:antiabuse:${cleaned}`).digest("hex");
}

export function getPlanBaseAmountInr(planId: string): number {
  return planId === "pro_yearly" ? DEFAULT_YEARLY_BASE_INR : DEFAULT_MONTHLY_BASE_INR;
}
