import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Gift,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Users,
  AlertTriangle,
  Calendar,
  ArrowUpRight
} from 'lucide-react';
import {
  BillingProvider,
  ReferralService,
  ReferralStatus,
  ReferralSummary
} from '../../services/ReferralService';
import { cn } from '../../lib/utils';

export interface PaymentInfoSubMenuProps {
  summary: ReferralSummary | null;
  loading: boolean;
  error: string | null;
  liveConnected: boolean;
  lastPulseTimestamp: number;
  onRefresh: () => void;
  onViewTerms?: () => void;
  onManageSubscription?: () => void;
  onToast?: (msg: string) => void;
}

/**
 * Smoothly interpolates numeric currency/percentage transitions over 380ms
 * whenever SSE pushes a real-time discount or billing update.
 */
function AnimatedCurrency({ value, prefix = '₹' }: { value: number; prefix?: string }) {
  const [displayValue, setDisplayValue] = useState(value);
  const previousRef = useRef(value);

  useEffect(() => {
    const startVal = previousRef.current;
    const endVal = value;
    if (startVal === endVal) return;

    const duration = 380;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(startVal + (endVal - startVal) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        previousRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <span className="font-mono tabular-nums">
      {prefix}
      {displayValue.toFixed(2)}
    </span>
  );
}

function getProviderMeta(provider: BillingProvider) {
  switch (provider) {
    case 'APPLE_IAP':
      return { label: 'Apple App Store', sublabel: 'StoreKit via RevenueCat', Icon: Smartphone };
    case 'GOOGLE_PLAY':
      return { label: 'Google Play', sublabel: 'Play Billing via RevenueCat', Icon: Smartphone };
    default:
      return { label: 'Dodo Payments', sublabel: 'Web Recurring Billing', Icon: CreditCard };
  }
}

function formatRenewalDate(ts: number | null): string {
  if (!ts) return 'Not scheduled yet';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function getStatusText(status: ReferralStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'ACTIVE':
      return { label: 'Active · +30%', colorClass: 'text-emerald-700 dark:text-emerald-400' };
    case 'PENDING_PAYMENT':
      return { label: 'Signed up · Awaiting payment', colorClass: 'text-text-muted dark:text-zinc-400' };
    case 'PAYMENT_FAILED':
      return { label: 'Payment failed · Paused', colorClass: 'text-amber-700 dark:text-amber-400' };
    case 'CANCELED':
      return { label: 'Canceled · Removed', colorClass: 'text-red-600 dark:text-red-400' };
  }
}

export function PaymentInfoSubMenu({
  summary,
  loading,
  error,
  liveConnected,
  lastPulseTimestamp,
  onRefresh,
  onViewTerms,
  onManageSubscription,
  onToast
}: PaymentInfoSubMenuProps) {
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [pulseActive, setPulseActive] = useState(false);

  useEffect(() => {
    if (!lastPulseTimestamp) return;
    setPulseActive(true);
    const timer = setTimeout(() => setPulseActive(false), 1200);
    return () => clearTimeout(timer);
  }, [lastPulseTimestamp]);

  const handleNativeShare = async () => {
    if (!summary || sharing) return;
    setSharing(true);
    try {
      const outcome = await ReferralService.shareReferralLink({
        referralCode: summary.user.referral_code,
        shareUrl: summary.user.share_url
      });
      if (outcome.method !== 'cancelled') {
        onToast?.(outcome.message);
      }
    } catch (err: any) {
      onToast?.(err?.message || 'Could not open share sheet.');
    } finally {
      setSharing(false);
    }
  };

  const handleCopyCode = async () => {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary.user.share_url);
      setCopied(true);
      onToast?.('Referral link copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.('Copy failed. Select the link manually.');
    }
  };

  if (loading && !summary) {
    return (
      <div className="bg-card-bg dark:bg-[#0B0D10] border border-app-border dark:border-white/10 rounded-3xl p-6 space-y-5 animate-pulse">
        <div className="h-5 w-48 rounded bg-card-soft dark:bg-white/10" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-64 rounded-2xl bg-card-soft dark:bg-[#12151B]" />
          <div className="h-64 rounded-2xl bg-card-soft dark:bg-[#12151B]" />
        </div>
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="bg-card-bg dark:bg-[#0B0D10] border border-red-500/25 rounded-3xl p-6 text-left space-y-3">
        <div className="flex items-center gap-2.5 text-red-600 dark:text-red-400">
          <AlertTriangle size={18} />
          <h3 className="text-sm font-bold text-text-main dark:text-white">Unable to load Payment Info</h3>
        </div>
        <p className="text-xs text-text-muted dark:text-zinc-400">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs font-semibold cursor-pointer"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (!summary) return null;

  const billing = summary.billingState;
  const providerMeta = getProviderMeta(billing.provider);
  const ProviderIcon = providerMeta.Icon;

  // Determine how many active paying referrals are needed to reach the 100% cap:
  // If user has 10% welcome base: 10 + 3*30 = 100% (target = 3).
  // If user has 0% base: 0 + 4*30 = min(100, 120) = 100% (target = 4, with 3 giving 90%).
  const targetReferralsForMax = summary.user.base_discount_pct >= 10 ? 3 : 4;
  const activeCount = billing.active_referral_count;
  const progressRatio = Math.min(1, billing.effective_discount_pct / 100);
  const remainingForFree = Math.max(0, targetReferralsForMax - activeCount);

  return (
    <div className="space-y-5 text-left">
      {/* Main Billing & Referral Hub */}
      <div className="bg-card-bg dark:bg-[#0B0D10] border border-app-border dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-subtle dark:shadow-2xl space-y-6">
        {/* Top Row: Provider + Renewal Date + Live Stream Indicator */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-app-border dark:border-white/[0.08]">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-card-soft dark:bg-[#12151B] border border-app-border dark:border-white/10 flex items-center justify-center text-[#EA580C] dark:text-[#FF8533] shrink-0">
              <ProviderIcon size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-bold tracking-tight text-text-main dark:text-white">
                  Payment Info & Live Billing
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs text-text-muted dark:text-zinc-400 flex-wrap mt-0.5">
                <span className="text-text-main dark:text-zinc-200 font-medium">{providerMeta.label}</span>
                <span aria-hidden="true">·</span>
                <span>{providerMeta.sublabel}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar size={12} className="text-text-subtle dark:text-zinc-500" />
                  Next renewal: {formatRenewalDate(billing.next_billing_date)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            {liveConnected && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 px-2 py-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                Live sync
              </span>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-card-soft hover:bg-surface dark:bg-[#12151B] dark:hover:bg-[#191D26] border border-app-border dark:border-white/10 text-text-muted hover:text-text-main dark:text-zinc-300 dark:hover:text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
              <span>Sync</span>
            </button>
            {onManageSubscription && (
              <button
                type="button"
                onClick={onManageSubscription}
                className="px-3.5 py-2 rounded-xl bg-card-soft hover:bg-surface dark:bg-[#12151B] dark:hover:bg-[#191D26] border border-app-border dark:border-white/10 text-text-main dark:text-zinc-200 dark:hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Manage Plan
              </button>
            )}
          </div>
        </div>

        {/* Two-Column Primary Surface: Left = Real-Time Next Bill Calculator | Right = Referral Progress & Native Share */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {/* LEFT: Real-Time Next Monthly Payment Breakdown */}
          <motion.div
            animate={
              pulseActive
                ? {
                    borderColor: ['rgba(255,107,0,0.9)', 'rgba(232,224,213,0.9)']
                  }
                : undefined
            }
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className="bg-card-soft/60 dark:bg-[#12151B] border border-app-border dark:border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between space-y-5"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-text-muted dark:text-zinc-400">
                    Next Billing Cycle Preview
                  </p>
                  <p className="text-base font-bold text-text-main dark:text-white mt-0.5">
                    {billing.plan_id === 'pro_yearly'
                      ? 'TalkyBean Pro Annual'
                      : 'TalkyBean Pro Monthly'}
                  </p>
                </div>

                <motion.div
                  key={billing.effective_discount_pct}
                  initial={{ scale: 0.92, opacity: 0.7 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className="text-right"
                >
                  <span className="font-mono tabular-nums text-sm font-bold text-[#EA580C] dark:text-[#FF8533]">
                    {billing.effective_discount_pct}% OFF
                  </span>
                  <p className="text-[11px] text-text-subtle dark:text-zinc-500">Capped at 100%</p>
                </motion.div>
              </div>

              {/* Explicit Line-Item Ledger */}
              <div className="space-y-3 pt-2 border-t border-app-border dark:border-white/[0.06] text-xs">
                <div className="flex items-center justify-between text-text-main dark:text-zinc-300">
                  <span>Base Plan Price</span>
                  <AnimatedCurrency value={billing.plan_base_amount} />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-text-main dark:text-zinc-300">
                    Active Referral Discount ({billing.effective_discount_pct}%)
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    −<AnimatedCurrency value={billing.next_cycle_discount_amount} />
                  </span>
                </div>

                <div className="flex items-center justify-between text-text-muted dark:text-zinc-400">
                  <span>Discounted Subscription Base</span>
                  <AnimatedCurrency value={billing.next_cycle_discounted_base} />
                </div>

                <div className="flex items-center justify-between text-text-main dark:text-zinc-300">
                  <span>
                    Applicable GST ({billing.tax_rate_pct}% on ₹{billing.plan_base_amount.toFixed(0)} gross)
                  </span>
                  <span>
                    +<AnimatedCurrency value={billing.next_cycle_tax_amount} />
                  </span>
                </div>

                {billing.platform_fee > 0 && (
                  <div className="flex items-center justify-between text-text-muted dark:text-zinc-400">
                    <span>Gateway / Store Fee</span>
                    <span>
                      +<AnimatedCurrency value={billing.platform_fee} />
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Highlighted Estimated Next Monthly Total */}
            <div className="pt-4 border-t border-app-border dark:border-white/[0.08] space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-text-main dark:text-zinc-300">
                    Estimated Next Monthly Total
                  </p>
                  <p className="text-[11px] text-text-subtle dark:text-zinc-500">
                    Updates automatically before renewal
                  </p>
                </div>
                <motion.div
                  key={billing.next_cycle_payable_amount}
                  initial={{ scale: 0.96, opacity: 0.75 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.25 }}
                  className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EA580C] dark:text-[#FF6B00]"
                >
                  <AnimatedCurrency value={billing.next_cycle_payable_amount} />
                </motion.div>
              </div>
            </div>
          </motion.div>

          {/* RIGHT: Referral Progress Tracker & Native Share Sheet */}
          <div className="bg-card-soft/60 dark:bg-[#12151B] border border-app-border dark:border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-text-muted dark:text-zinc-400">
                    Referral Rewards Progress
                  </p>
                  <p className="text-base font-bold text-text-main dark:text-white mt-0.5">
                    {billing.effective_discount_pct >= 100
                      ? '100% Base Plan Discount Reached'
                      : `${activeCount} / ${targetReferralsForMax} referrals toward 100% free tier`}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-xl bg-[#FF6B00]/12 text-[#EA580C] dark:bg-[#FF6B00]/15 dark:text-[#FF8533] flex items-center justify-center shrink-0">
                  <Gift size={17} />
                </div>
              </div>

              {/* Clean Progress Bar */}
              <div className="space-y-2">
                <div className="h-2.5 w-full rounded-full bg-surface dark:bg-[#0B0D10] overflow-hidden border border-app-border dark:border-white/[0.06]">
                  <motion.div
                    initial={false}
                    animate={{ width: `${Math.round(progressRatio * 100)}%` }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full bg-gradient-to-r from-[#FF6B00] to-[#FF8533]"
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-text-muted dark:text-zinc-400">
                  <span>
                    Base {summary.user.base_discount_pct}% + {activeCount} × 30% active
                  </span>
                  <span className="font-mono tabular-nums text-text-main dark:text-zinc-300">
                    {billing.effective_discount_pct}% / 100%
                  </span>
                </div>
              </div>

              <p className="text-xs text-text-muted dark:text-zinc-400 leading-relaxed">
                {billing.effective_discount_pct >= 100
                  ? 'You have unlocked the maximum 100% discount off your base subscription price. Keep active referrals renewed to retain this rate.'
                  : `Friends who join with your link receive 10% off immediately. Each active paying friend unlocks +30% off your next renewal — just ${remainingForFree} more to hit 100%.`}
              </p>

              {/* Immutable Referral Code Box */}
              <div className="p-3.5 rounded-xl bg-card-bg dark:bg-[#0B0D10] border border-app-border dark:border-white/[0.08] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-text-subtle dark:text-zinc-500">Your Personal Referral Code</p>
                  <p className="font-mono tabular-nums text-base font-bold tracking-wider text-text-main dark:text-white">
                    {summary.user.referral_code}
                  </p>
                  <p className="text-[11px] text-text-subtle dark:text-zinc-500 truncate">
                    {summary.user.share_url}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="p-2.5 rounded-xl bg-card-soft hover:bg-surface dark:bg-[#191D26] dark:hover:bg-[#232936] border border-app-border dark:border-white/10 text-text-main dark:text-zinc-200 dark:hover:text-white transition-colors cursor-pointer shrink-0"
                  title="Copy referral link"
                  aria-label="Copy referral link"
                >
                  {copied ? <Check size={16} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={16} />}
                </button>
              </div>
            </div>

            {/* Native OS Share Sheet CTA */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleNativeShare}
                disabled={sharing}
                className="w-full py-3 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-[#FF6B00]/15 disabled:opacity-60"
              >
                <Share2 size={16} />
                <span>{sharing ? 'Opening Share Sheet...' : 'Share Referral Link'}</span>
              </button>

              <div className="flex items-center justify-between text-[11px] text-text-subtle dark:text-zinc-500 pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck size={12} className="text-text-muted dark:text-zinc-400" />
                  Payment-gated · No cash credit
                </span>
                {onViewTerms && (
                  <button
                    type="button"
                    onClick={onViewTerms}
                    className="text-text-muted hover:text-[#EA580C] dark:text-zinc-300 dark:hover:text-[#FF8533] underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Referral & Tax Terms</span>
                    <ArrowUpRight size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Referred Learners Roster */}
        <div className="pt-4 border-t border-app-border dark:border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users size={15} className="text-[#EA580C] dark:text-[#FF8533]" />
              <h4 className="text-sm font-bold text-text-main dark:text-white">Your Referred Learners</h4>
            </div>
            <span className="text-xs text-text-muted dark:text-zinc-400 font-mono tabular-nums">
              {activeCount} active · {summary.referrals.length} total
            </span>
          </div>

          {summary.referrals.length === 0 ? (
            <div className="p-4 rounded-2xl bg-card-soft/60 dark:bg-[#12151B] border border-app-border dark:border-white/[0.06] text-xs text-text-muted dark:text-zinc-400">
              No referrals yet. Share your link using WhatsApp, Messages, Telegram, or email via your device share sheet — once a friend activates Pro, +30% off appears here immediately.
            </div>
          ) : (
            <div className="divide-y divide-app-border dark:divide-white/[0.06] rounded-2xl bg-card-soft/60 dark:bg-[#12151B] border border-app-border dark:border-white/[0.06] overflow-hidden">
              {summary.referrals.map((ref) => {
                const st = getStatusText(ref.status);
                return (
                  <div
                    key={ref.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-text-main dark:text-white truncate">
                        {ref.referred_display_name || 'Referred Learner'}
                      </p>
                      <p className="text-[11px] text-text-subtle dark:text-zinc-500 truncate">
                        Joined{' '}
                        {new Date(ref.created_at).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short'
                        })}
                      </p>
                    </div>
                    <span className={cn('font-semibold shrink-0 tabular-nums', st.colorClass)}>
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Terms & Tax Calculation Summary Footnote */}
        <div className="p-4 rounded-2xl bg-card-soft/60 dark:bg-[#12151B] border border-app-border dark:border-white/[0.06] text-[11px] text-text-muted dark:text-zinc-400 leading-relaxed space-y-1">
          <p className="font-semibold text-text-main dark:text-zinc-200">Billing, Revocation & Tax Disclosure</p>
          <p>
            Discounts stack up to a hard 100% cap on the base subscription price and apply automatically to future billing cycles only after a referred learner&apos;s payment settles. If a referred learner cancels or their renewal payment declines, their 30% slice is revoked immediately for your next cycle. Applicable GST ({billing.tax_rate_pct}%) is computed on the full gross plan price (₹{billing.plan_base_amount.toFixed(2)}) per statutory tax rules.
            {onViewTerms && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={onViewTerms}
                  className="text-[#EA580C] dark:text-[#FF8533] hover:underline inline-flex items-center gap-0.5 font-semibold cursor-pointer"
                >
                  Read full Terms &amp; Conditions
                  <ExternalLink size={10} />
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
