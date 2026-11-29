import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Zap,
  Share2,
  CreditCard,
  Smartphone,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Info,
  CalendarPlus,
  Crown,
  Tag,
  Gift,
  ShieldCheck,
  Check,
  Copy,
  X
} from 'lucide-react';
import {
  ReferralService,
  ReferralSummary
} from '../../services/ReferralService';
import { SubscriptionService, SubscriptionState } from '../../services/SubscriptionService';
import { cn } from '../../lib/utils';

export interface SubscriptionBatteryCardProps {
  summary: ReferralSummary | null;
  subscription: SubscriptionState;
  loading?: boolean;
  compact?: boolean;
  onRefresh?: () => void;
  onOpenPaymentInfo?: () => void;
  onToast?: (msg: string) => void;
  onRequireSignIn?: () => void;
  isSignedIn: boolean;
}

function formatCurrencySymbol(currency: string): string {
  switch (currency.toUpperCase()) {
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
    case 'INR':
    default:
      return '₹';
  }
}

function formatMoney(amount: number, currency: string): string {
  const symbol = formatCurrencySymbol(currency);
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `${symbol}${rounded}` : `${symbol}${rounded.toFixed(2)}`;
}

/**
 * Sculpted golden 3-person group + tilted 30% OFF ticket illustration
 * tailored for the dark-emerald and gold referral offer card.
 */
function ReferralCouponArtwork() {
  return (
    <svg
      viewBox="0 0 180 150"
      className="w-[116px] sm:w-[146px] h-auto shrink-0 select-none pointer-events-none drop-shadow-[0_10px_22px_rgba(250,204,21,0.32)]"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="tbPromoGlow" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.65" />
          <stop offset="48%" stopColor="#F59E0B" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="tbGoldSphere" cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="28%" stopColor="#FDE047" />
          <stop offset="72%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#B45309" />
        </radialGradient>
        <linearGradient id="tbGoldBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="tbGoldSideBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="55%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id="tbTicketFace" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="38%" stopColor="#FACC15" />
          <stop offset="78%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="tbTicketRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFBEB" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#B45309" stopOpacity="0.7" />
        </linearGradient>
      </defs>

      {/* Warm radiant sunburst glow */}
      <circle cx="92" cy="72" r="72" fill="url(#tbPromoGlow)" />

      {/* Subtle golden ray lines */}
      <g stroke="#FDE047" strokeOpacity="0.48" strokeLinecap="round">
        <line x1="92" y1="6" x2="92" y2="17" strokeWidth="1.5" />
        <line x1="48" y1="16" x2="55" y2="26" strokeWidth="1.4" />
        <line x1="136" y1="16" x2="129" y2="26" strokeWidth="1.4" />
        <line x1="16" y1="54" x2="28" y2="59" strokeWidth="1.4" />
        <line x1="162" y1="48" x2="150" y2="54" strokeWidth="1.4" />
        <line x1="20" y1="102" x2="32" y2="96" strokeWidth="1.4" />
      </g>

      {/* Left Friend Silhouette */}
      <g opacity="0.92">
        <circle cx="48" cy="50" r="14" fill="url(#tbGoldSphere)" />
        <path
          d="M24 94C24 77 34.5 67 48 67C61.5 67 72 77 72 94V100C72 103.3 69.3 106 66 106H30C26.7 106 24 103.3 24 100V94Z"
          fill="url(#tbGoldSideBody)"
        />
      </g>

      {/* Right Friend Silhouette */}
      <g opacity="0.92">
        <circle cx="135" cy="48" r="13.5" fill="url(#tbGoldSphere)" />
        <path
          d="M112 91C112 75 122 65.5 135 65.5C148 65.5 158 75 158 91V97C158 100.3 155.3 103 152 103H118C114.7 103 112 100.3 112 97V91Z"
          fill="url(#tbGoldSideBody)"
        />
      </g>

      {/* Center Hero Friend Silhouette */}
      <g>
        <circle cx="91" cy="34" r="18.5" fill="url(#tbGoldSphere)" />
        <path
          d="M58 90C58 69.5 72.5 56 91 56C109.5 56 124 69.5 124 90V98C124 101.8 120.8 105 117 105H65C61.2 105 58 101.8 58 98V90Z"
          fill="url(#tbGoldBody)"
        />
      </g>

      {/* Tilted 30% OFF Golden Ticket */}
      <g transform="translate(96, 102) rotate(-8)">
        {/* Soft drop shadow */}
        <rect x="-58" y="-26" width="116" height="60" rx="11" fill="#000000" fillOpacity="0.42" transform="translate(0, 5)" />

        {/* Ticket body with notched semicircular cutouts */}
        <path
          d="M-52,-28 H52 C56.5,-28 60,-24.5 60,-20 V-8 A8,8 0 0 0 60,8 V20 C60,24.5 56.5,28 52,28 H-52 C-56.5,28 -60,24.5 -60,20 V8 A8,8 0 0 0 -60,-8 V-20 C-60,-24.5 -56.5,-28 -52,-28 Z"
          fill="url(#tbTicketFace)"
          stroke="url(#tbTicketRim)"
          strokeWidth="1.6"
        />

        {/* Ticket inner perforation line on right stub */}
        <line
          x1="34"
          y1="-22"
          x2="34"
          y2="22"
          stroke="#92400E"
          strokeOpacity="0.45"
          strokeWidth="1.5"
          strokeDasharray="3.5 3.5"
        />

        {/* Subtle glossy highlight sweep across top of ticket */}
        <path
          d="M-50,-25 H48 C52,-25 56,-22 56,-18 V-11 C20,-15 -22,-13 -56,-7 V-18 C-56,-22 -53,-25 -50,-25 Z"
          fill="#FFFFFF"
          fillOpacity="0.22"
        />

        {/* Bold 30% OFF Typography */}
        <text
          x="-11"
          y="4"
          textAnchor="middle"
          fill="#1B1304"
          fontSize="29"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="-1"
        >
          30%
        </text>
        <text
          x="-11"
          y="21"
          textAnchor="middle"
          fill="#261A05"
          fontSize="14.5"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="1.2"
        >
          OFF
        </text>

        {/* Celebratory accent sparks on right edge of ticket */}
        <g stroke="#FEF08A" strokeWidth="2.4" strokeLinecap="round">
          <line x1="65" y1="-10" x2="73" y2="-14" />
          <line x1="67" y1="1" x2="76" y2="1" />
          <line x1="65" y1="12" x2="73" y2="16" />
        </g>
      </g>

      {/* Mini golden sparkle stars */}
      <circle cx="24" cy="40" r="2" fill="#FEF08A" opacity="0.85" />
      <circle cx="158" cy="34" r="2.2" fill="#FEF08A" opacity="0.8" />
      <circle cx="34" cy="122" r="1.8" fill="#FDE047" opacity="0.75" />
    </svg>
  );
}

export function SubscriptionBatteryCard({
  summary,
  subscription,
  loading = false,
  compact = false,
  onRefresh,
  onOpenPaymentInfo,
  onToast,
  onRequireSignIn,
  isSignedIn
}: SubscriptionBatteryCardProps) {
  const [showAmountDetails, setShowAmountDetails] = useState(false);
  const [showOfferInfoModal, setShowOfferInfoModal] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const regional = SubscriptionService.getRegionalPricing();
  const billing = summary?.billingState;
  const liveSync = summary?.liveProviderSync;

  // Discount earned (0..100%) and remaining payable percentage next month (100..0%)
  const discountPct = Math.min(100, Math.max(0, billing?.effective_discount_pct ?? 0));
  const payablePct = Math.max(0, 100 - discountPct);

  // Present subscription amount directly reconciled with RevenueCat / Dodo Payments
  const currency = liveSync?.currency || billing?.currency || regional.currencyCode || 'INR';
  const baseSubscriptionAmount =
    liveSync?.baseSubscriptionAmount && liveSync.baseSubscriptionAmount > 0
      ? liveSync.baseSubscriptionAmount
      : billing?.plan_base_amount && billing.plan_base_amount > 0
      ? billing.plan_base_amount
      : regional.priceValue;

  // Next month subscription base after referral discount (strictly NO tax calculation — shown as "+ taxes")
  const nextMonthBaseAmount = Math.max(
    0,
    Math.round(baseSubscriptionAmount * (payablePct / 100) * 100) / 100
  );

  // Connected billing provider label
  const providerType = liveSync?.provider || billing?.provider || (
    subscription.platform === 'apple_store'
      ? 'APPLE_IAP'
      : subscription.platform === 'google_play'
      ? 'GOOGLE_PLAY'
      : 'DODO'
  );
  const isMobileProvider = providerType === 'APPLE_IAP' || providerType === 'GOOGLE_PLAY';
  const providerLabel =
    liveSync?.providerLabel ||
    (providerType === 'APPLE_IAP'
      ? 'RevenueCat · Apple App Store'
      : providerType === 'GOOGLE_PLAY'
      ? 'RevenueCat · Google Play'
      : 'Dodo Payments · Web');

  // 10 segmented battery cells — each cell represents 10% of the 100% discount capacity
  const totalCells = 10;
  const lastFilledCellIdx = discountPct > 0 ? Math.min(totalCells - 1, Math.ceil(discountPct / 10) - 1) : -1;

  // Close info modal cleanly on Escape
  useEffect(() => {
    if (!showOfferInfoModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowOfferInfoModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showOfferInfoModal]);

  const referralCode = summary?.user?.referral_code || '';

  const handleCopyReferralCode = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isSignedIn) {
      onRequireSignIn?.();
      return;
    }
    if (!referralCode) {
      onToast?.('Loading your unique referral code...');
      return;
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(referralCode);
      } else {
        const ta = document.createElement('textarea');
        ta.value = referralCode;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCodeCopied(true);
      onToast?.(`Referral code ${referralCode} copied!`);
      setTimeout(() => setCodeCopied(false), 2200);
    } catch {
      onToast?.(`Your referral code is ${referralCode}`);
    }
  };

  const handleShareNow = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!isSignedIn) {
      onRequireSignIn?.();
      return;
    }
    if (!summary || sharing) {
      onOpenPaymentInfo?.();
      return;
    }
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
      onToast?.(err?.message || 'Unable to open share sheet.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <>
      <div
        className={cn(
          'relative overflow-hidden rounded-[24px] bg-gradient-to-b from-[#EEF8F2] via-[#F4FAF6] to-[#FBF7EC] dark:from-[#040E0A] dark:via-[#040E0A] dark:to-[#040E0A] text-stone-900 dark:text-white text-left border border-emerald-600/20 dark:border-emerald-500/25 shadow-[0_8px_28px_rgba(16,80,48,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.45)]',
          compact ? 'p-3.5 space-y-3.5' : 'p-4 sm:p-5 space-y-4'
        )}
      >
        {/* Subtle emerald ambient light ribbons behind the entire module */}
        <div
          className="pointer-events-none absolute -top-20 -right-14 w-64 h-64 rounded-full blur-3xl opacity-50 dark:opacity-100"
          style={{
            background: 'radial-gradient(circle, rgba(34,240,135,0.22) 0%, rgba(16,185,129,0) 70%)'
          }}
        />
        <div
          className="pointer-events-none absolute top-1/3 -left-16 w-56 h-56 rounded-full blur-3xl opacity-50 dark:opacity-100"
          style={{
            background: 'radial-gradient(circle, rgba(250,204,21,0.14) 0%, rgba(250,204,21,0) 72%)'
          }}
        />

        {/* SECTION 1: DISCOUNT EARNED + ANIMATED CHARGE BATTERY + UPCOMING SUBSCRIPTIONS */}
        <div className="relative z-10 rounded-[20px] border border-emerald-600/15 dark:border-emerald-400/25 bg-white/90 dark:bg-gradient-to-b dark:from-[#081A12]/95 dark:via-[#06130E]/95 dark:to-[#050E0A]/95 p-4 space-y-3.5 overflow-hidden shadow-xs dark:shadow-none">
          {/* Soft green corner highlight */}
          <div
            className="pointer-events-none absolute -top-12 right-6 w-40 h-28 rounded-full blur-2xl opacity-40 dark:opacity-100"
            style={{
              background: 'radial-gradient(circle, rgba(36,240,135,0.25) 0%, rgba(36,240,135,0) 75%)'
            }}
          />

          {/* Top Header Row: Discount Earned + Percentage + Info Button */}
          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Zap size={18} className="fill-emerald-500 text-emerald-500 dark:fill-[#24F087] dark:text-[#24F087] shrink-0 dark:drop-shadow-[0_0_8px_rgba(36,240,135,0.65)]" />
                <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-stone-900 dark:text-white truncate">
                  Discount Earned
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-stone-500 dark:text-zinc-300/85 font-medium">
                Your referral rewards so far
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <motion.span
                key={discountPct}
                initial={{ scale: 0.9, opacity: 0.6 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.25 }}
                className="text-2xl sm:text-[28px] font-black font-mono tabular-nums tracking-tight text-emerald-600 dark:text-[#24F087] dark:drop-shadow-[0_0_12px_rgba(36,240,135,0.35)]"
              >
                {discountPct}%
              </motion.span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowOfferInfoModal(true);
                }}
                aria-label="How your referral discounts work"
                title="How your referral discounts work"
                className="min-w-[40px] min-h-[40px] -mr-1.5 rounded-full flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-emerald-500/10 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:focus-visible:ring-[#24F087]"
              >
                <Info size={20} strokeWidth={1.85} />
              </button>
            </div>
          </div>

          {/* Interactive Animated Battery Charge Meter */}
          <button
            type="button"
            onClick={() => setShowAmountDetails((prev) => !prev)}
            aria-expanded={showAmountDetails}
            aria-label={`Subscription discount battery at ${discountPct}% charged. Tap to ${showAmountDetails ? 'hide' : 'show'} subscription amount details.`}
            className="relative z-10 w-full group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:focus-visible:ring-[#24F087] rounded-[18px] cursor-pointer"
          >
            <div className="flex items-center gap-1.5">
              {/* Outer Battery Shell */}
              <div
                className={cn(
                  'relative flex-1 rounded-[16px] bg-[#E8F3EC] dark:bg-[#040907] border-[2px] p-1.5 sm:p-2 overflow-hidden transition-all duration-300',
                  discountPct >= 100
                    ? 'border-emerald-500 dark:border-[#34F596] shadow-[0_0_18px_rgba(16,185,129,0.22)] dark:shadow-[0_0_24px_rgba(36,240,135,0.45),inset_0_0_18px_rgba(36,240,135,0.22)]'
                    : discountPct > 0
                    ? 'border-emerald-500/65 group-hover:border-emerald-500 dark:border-[#24F087]/80 dark:group-hover:border-[#4DFFA2] shadow-[0_0_12px_rgba(16,185,129,0.12)] dark:shadow-[0_0_18px_rgba(36,240,135,0.22)]'
                    : 'border-emerald-500/45 group-hover:border-emerald-500/80 dark:border-[#24F087]/65 dark:group-hover:border-[#4DFFA2] dark:shadow-[0_0_14px_rgba(36,240,135,0.14)]'
                )}
              >
                {/* Live Luminous Green Aura Behind Charged Portion */}
                {discountPct > 0 && (
                  <motion.div
                    initial={false}
                    animate={prefersReducedMotion ? { opacity: 0.55 } : { opacity: [0.35, 0.72, 0.35] }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
                    }
                    className="pointer-events-none absolute inset-y-1 left-1 rounded-xl blur-md"
                    style={{
                      width: `${Math.max(10, discountPct)}%`,
                      background:
                        'linear-gradient(90deg, rgba(16,185,129,0.45) 0%, rgba(52,245,150,0.55) 100%)'
                    }}
                  />
                )}

                {/* Continuous Charging Energy Sweep Across Charged Percentage */}
                {discountPct > 0 && !prefersReducedMotion && (
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 overflow-hidden rounded-l-[14px]"
                    style={{ width: `${discountPct}%` }}
                  >
                    <motion.div
                      aria-hidden="true"
                      animate={{ x: ['-120%', '220%'] }}
                      transition={{
                        duration: discountPct >= 100 ? 2.2 : 2.6,
                        repeat: Infinity,
                        ease: 'linear',
                        repeatDelay: 0.4
                      }}
                      className="h-full w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-18deg]"
                    />
                  </div>
                )}

                {/* 10 Segmented Battery Cells (Exact 0%..100% Charge Level) */}
                <div className="relative z-10 grid grid-cols-10 gap-1 sm:gap-1.5 h-10 sm:h-11">
                  {Array.from({ length: totalCells }).map((_, idx) => {
                    // Fraction of this individual 10% cell that is charged (0..1)
                    const cellFill = Math.max(0, Math.min(1, (discountPct - idx * 10) / 10));
                    const isFull = cellFill >= 1;
                    const isPartial = cellFill > 0 && cellFill < 1;
                    const isLeadingChargedCell = idx === lastFilledCellIdx;
                    const isEmptyReadyCell = discountPct === 0 && idx === 0;

                    return (
                      <div
                        key={idx}
                        className={cn(
                          'relative rounded-[8px] overflow-hidden border transition-colors',
                          cellFill > 0
                            ? 'border-emerald-400/70 bg-emerald-100 dark:border-[#6EFFB8]/70 dark:bg-[#0B1C14]'
                            : isEmptyReadyCell
                            ? 'border-emerald-500/40 bg-emerald-50 dark:border-[#24F087]/35 dark:bg-[#101C17]'
                            : 'border-emerald-900/10 bg-white/85 dark:border-white/[0.06] dark:bg-[#121816]/90'
                        )}
                      >
                        {/* Subtle ready-to-charge pulse on first slot when at 0% */}
                        {isEmptyReadyCell && (
                          <motion.div
                            animate={{ opacity: [0.15, 0.38, 0.15] }}
                            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                            className="absolute inset-0 bg-gradient-to-t from-emerald-400/35 dark:from-[#24F087]/30 to-transparent"
                          />
                        )}

                        {/* Charged Green LED Fill Bar (animates smoothly from 0% to user's discountPct) */}
                        {(isFull || isPartial) && (
                          <motion.div
                            initial={{ scaleX: 0, opacity: 0.4 }}
                            animate={{ scaleX: cellFill, opacity: 1 }}
                            transition={{
                              duration: 0.42,
                              delay: idx * 0.055,
                              ease: [0.16, 1, 0.3, 1]
                            }}
                            style={{ transformOrigin: 'left center' }}
                            className={cn(
                              'absolute inset-0 bg-gradient-to-b from-[#52E89B] via-[#1AC971] to-[#089E55] dark:from-[#6EFFB8] dark:via-[#22EC86] dark:to-[#08B65E]',
                              isFull && 'shadow-[0_0_10px_rgba(16,185,129,0.45)] dark:shadow-[0_0_14px_rgba(36,240,135,0.85)]'
                            )}
                          >
                            {/* Top specular gloss bar inside lit cell */}
                            <div className="absolute inset-x-0.5 top-0.5 h-1.5 rounded-full bg-white/35" />
                          </motion.div>
                        )}

                        {/* Luminous Checkmark on Leading Full Charge Cell (or Final Cell at 100%) */}
                        {isLeadingChargedCell && isFull && (
                          <motion.div
                            initial={{ scale: 0.5, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ delay: idx * 0.055 + 0.18, duration: 0.25 }}
                            className="relative z-10 w-full h-full flex items-center justify-center"
                          >
                            <Check
                              size={15}
                              strokeWidth={3.2}
                              className="text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.35)]"
                            />
                          </motion.div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Battery Positive Terminal Cap (illuminates at 100% Full Charge) */}
              <motion.div
                animate={
                  discountPct >= 100 && !prefersReducedMotion
                    ? {
                        opacity: [0.85, 1, 0.85]
                      }
                    : { opacity: 1 }
                }
                transition={{
                  duration: 1.8,
                  repeat: discountPct >= 100 && !prefersReducedMotion ? Infinity : 0,
                  ease: 'easeInOut'
                }}
                className={cn(
                  'w-2.5 h-7 rounded-r-md border-y-2 border-r-2 transition-all duration-300 shrink-0',
                  discountPct >= 100
                    ? 'bg-emerald-500 border-emerald-400 dark:bg-[#24F087] dark:border-[#7DFFC0] shadow-[0_0_10px_rgba(16,185,129,0.5)] dark:shadow-[0_0_14px_rgba(36,240,135,0.9)]'
                    : 'bg-emerald-100/90 border-emerald-500/45 group-hover:border-emerald-500/80 dark:bg-[#081711] dark:border-[#24F087]/70 dark:group-hover:border-[#4DFFA2]'
                )}
              />
            </div>
          </button>

          {/* Subscriptions for Upcoming Months Collapsible Card */}
          <div className="relative z-10 rounded-[16px] border border-emerald-900/10 dark:border-white/15 bg-[#F4FAF6] dark:bg-[#07110D]/90 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAmountDetails((prev) => !prev)}
              aria-expanded={showAmountDetails}
              className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-emerald-500/[0.05] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <CalendarPlus size={16} className="text-emerald-600 dark:text-[#24F087] shrink-0" />
                <span className="text-xs sm:text-[13px] font-bold text-stone-900 dark:text-white truncate">
                  Subscriptions for Upcoming Months
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 dark:text-zinc-300 shrink-0 whitespace-nowrap">
                <span>{showAmountDetails ? 'Hide details' : 'Show details'}</span>
                <ChevronDown
                  size={14}
                  className={cn('transition-transform duration-200', showAmountDetails && 'rotate-180')}
                />
              </span>
            </button>

            <AnimatePresence initial={false}>
              {showAmountDetails && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className="px-3.5 pb-3 border-t border-emerald-900/10 dark:border-white/10 divide-y divide-emerald-900/10 dark:divide-white/10">
                    {/* Row 1: Present Subscription Amount */}
                    <div className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 text-stone-600 dark:text-zinc-300 min-w-0">
                        <Crown size={15} className="text-amber-500 fill-amber-400 dark:text-[#FACC15] dark:fill-[#FACC15] shrink-0" />
                        <span className="truncate">Present subscription amount</span>
                      </span>
                      <span className="font-mono tabular-nums font-bold text-stone-900 dark:text-white shrink-0 whitespace-nowrap">
                        {formatMoney(baseSubscriptionAmount, currency)} / mo{' '}
                        <span className="text-stone-500 dark:text-zinc-400 font-sans font-normal">+ taxes</span>
                      </span>
                    </div>

                    {/* Row 2: Next Month Payable */}
                    <div className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 text-stone-600 dark:text-zinc-300 min-w-0">
                        <Tag size={15} className="text-emerald-600 fill-emerald-500/25 dark:text-[#24F087] dark:fill-[#24F087] shrink-0" />
                        <span className="truncate">Next month ({payablePct}% payable)</span>
                      </span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-[#24F087] shrink-0 whitespace-nowrap">
                        {nextMonthBaseAmount <= 0
                          ? 'FREE + taxes'
                          : `${formatMoney(nextMonthBaseAmount, currency)} + taxes`}
                      </span>
                    </div>

                    {/* Quiet RevenueCat / Dodo Payments Live Sync Row */}
                    <div className="pt-2 flex items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        {isMobileProvider ? (
                          <Smartphone size={12} className="text-emerald-600 dark:text-[#24F087] shrink-0" />
                        ) : (
                          <CreditCard size={12} className="text-emerald-600 dark:text-[#24F087] shrink-0" />
                        )}
                        <span className="truncate">{providerLabel}</span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-emerald-700 dark:text-[#24F087] font-semibold">
                          {liveSync?.liveVerified ? 'Live synced' : 'Synced'}
                        </span>
                        {onRefresh && isSignedIn && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRefresh();
                            }}
                            disabled={loading}
                            aria-label="Refresh live subscription sync"
                            className="p-1 rounded-md hover:bg-emerald-500/10 dark:hover:bg-white/10 text-stone-500 hover:text-stone-900 dark:text-zinc-300 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            <RefreshCw size={12} className={cn(loading && 'animate-spin')} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* SECTION 2: GOLDEN PROMO CARD ("Refer a Friend & Unlock 100% OFF") */}
        <div className="relative z-10 rounded-[20px] border border-amber-400/55 dark:border-[#FACC15]/75 bg-gradient-to-br from-[#EAF8F0] via-[#F7FBF3] to-[#FEF6DB] dark:from-[#0A1F14] dark:via-[#07160F] dark:to-[#1A1606] p-4 sm:p-5 overflow-hidden shadow-[0_6px_22px_rgba(217,119,6,0.09)] dark:shadow-[0_0_26px_rgba(250,204,21,0.16)]">
          {/* Top & Bottom subtle golden light glint lines on the frame */}
          <div className="pointer-events-none absolute top-0 left-1/4 right-1/4 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/80 dark:via-[#FEF08A] to-transparent opacity-80" />
          <div className="pointer-events-none absolute bottom-0 left-1/5 right-1/5 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/70 dark:via-[#FACC15] to-transparent opacity-75" />

          {/* Ambient emerald-gold diagonal light wash */}
          <div
            className="pointer-events-none absolute -top-10 -right-10 w-52 h-52 rounded-full blur-3xl opacity-65 dark:opacity-100"
            style={{
              background: 'radial-gradient(circle, rgba(250,204,21,0.28) 0%, rgba(250,204,21,0) 72%)'
            }}
          />
          <div
            className="pointer-events-none absolute -bottom-10 -left-10 w-48 h-48 rounded-full blur-3xl opacity-60 dark:opacity-100"
            style={{
              background: 'radial-gradient(circle, rgba(36,240,135,0.2) 0%, rgba(36,240,135,0) 70%)'
            }}
          />

          {/* Upper Hero Split: Copy on Left + 3D Golden Friends & 30% OFF Ticket on Right */}
          <div className="relative z-10 flex items-center justify-between gap-2 sm:gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              {/* Golden Pill Headline */}
              <div className="inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r from-[#FEF08A] via-[#FACC15] to-[#F59E0B] text-[#11130A] font-extrabold text-[11px] sm:text-xs tracking-tight shadow-[0_2px_10px_rgba(217,119,6,0.22)] dark:shadow-[0_2px_12px_rgba(250,204,21,0.3)]">
                Refer a Friend &amp; Unlock
              </div>

              {/* Extruded 100% OFF Headline */}
              <div className="flex items-baseline gap-1.5 leading-none pt-0.5">
                <span className="text-[2.45rem] sm:text-[3.2rem] font-black tracking-tight tabular-nums bg-gradient-to-b from-[#F59E0B] via-[#D97706] to-[#B45309] dark:from-[#FFF7C2] dark:via-[#FFD43B] dark:to-[#D97706] bg-clip-text text-transparent drop-shadow-[0_2px_0_rgba(180,83,9,0.18)] dark:drop-shadow-[0_3px_0_rgba(120,53,15,0.85)]">
                  100%
                </span>
                <span className="text-xl sm:text-[1.75rem] font-black tracking-tight text-stone-900 dark:text-white">
                  OFF
                </span>
              </div>

              {/* Encouraging Referral Subcopy */}
              <p className="text-xs sm:text-sm font-bold italic leading-snug text-stone-700 dark:text-white max-w-[230px]">
                Every friend you refer can earn you{' '}
                <span className="text-amber-700 dark:text-[#FDE047] font-black">30% OFF!</span>
              </p>

              {/* Tapered Golden Light Accent Line */}
              <div className="h-[2px] w-full max-w-[190px] rounded-full bg-gradient-to-r from-transparent via-amber-500/75 dark:via-[#FACC15] to-transparent opacity-90" />
            </div>

            {/* Right Sculpted Golden 3-Friends + 30% OFF Coupon Artwork */}
            <ReferralCouponArtwork />
          </div>

          {/* Lower Dual-Benefit Box */}
          <div className="relative z-10 mt-4 rounded-[16px] border border-emerald-600/15 dark:border-emerald-400/25 bg-white/80 dark:bg-[#05120C]/85 backdrop-blur-sm px-3.5 py-3 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-0">
            {/* Left Benefit: Friend gets 10% OFF */}
            <div className="flex items-center gap-3 sm:pr-3.5">
              <Gift size={26} className="text-emerald-600 dark:text-[#24F087] shrink-0 dark:drop-shadow-[0_0_8px_rgba(36,240,135,0.45)]" />
              <div className="w-px h-10 bg-emerald-600/15 dark:bg-emerald-400/25 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-stone-700 dark:text-zinc-200 leading-tight">
                  Your friend will get
                </p>
                <p className="text-base sm:text-lg font-black text-emerald-700 dark:text-[#24F087] leading-tight tracking-tight">
                  10% OFF
                </p>
                <p className="text-[10px] sm:text-[10.5px] text-stone-500 dark:text-zinc-300/90 leading-snug">
                  when they join with a referral coupon.
                </p>
              </div>
            </div>

            {/* Right Benefit: Stays active while Talky Bean Pro member + 1-Click Copy Referral Code */}
            <div className="flex flex-col justify-center gap-2.5 pt-2.5 border-t border-emerald-900/10 dark:border-white/10 sm:pt-0 sm:border-t-0 sm:pl-3.5 sm:border-l sm:border-emerald-600/15 dark:sm:border-emerald-400/25">
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={22} className="text-emerald-600 dark:text-[#24F087] shrink-0 dark:drop-shadow-[0_0_8px_rgba(36,240,135,0.4)]" />
                <p className="text-[11px] sm:text-xs text-stone-700 dark:text-zinc-200 leading-snug">
                  This discount stays active as long as you remain a Talky Bean Pro member.
                </p>
              </div>

              {/* Single-Click to Copy Unique Referral Code */}
              <button
                type="button"
                onClick={handleCopyReferralCode}
                title={referralCode ? `Click to copy referral code ${referralCode}` : 'Sign in to copy your referral code'}
                className={cn(
                  'w-full min-h-[40px] px-3 py-1.5 rounded-xl border transition-all flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.985]',
                  codeCopied
                    ? 'bg-emerald-50 border-emerald-500/60 text-emerald-700 dark:bg-[#24F087]/20 dark:border-[#24F087]/70 dark:text-[#6EFFB8]'
                    : 'bg-amber-50/90 hover:bg-amber-100/80 border-amber-400/45 hover:border-amber-500/70 text-stone-900 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] dark:border-[#FACC15]/40 dark:hover:border-[#FACC15]/75 dark:text-white'
                )}
              >
                <div className="min-w-0">
                  <span className="block text-[9.5px] font-semibold text-stone-500 dark:text-zinc-400 leading-tight">
                    Your Referral Code
                  </span>
                  <span className="block font-mono tabular-nums text-xs sm:text-[13px] font-black tracking-wider text-amber-800 dark:text-[#FDE047] truncate">
                    {!isSignedIn
                      ? 'Sign in to view'
                      : referralCode || (loading ? 'Loading...' : 'Generating...')}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold shrink-0 text-emerald-700 dark:text-[#24F087]">
                  {codeCopied ? (
                    <>
                      <Check size={13} strokeWidth={2.8} />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} />
                      <span>Copy</span>
                    </>
                  )}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* SECTION 3: FULL-WIDTH LUMINOUS MINT PRIMARY CTA BUTTON */}
        <button
          type="button"
          onClick={handleShareNow}
          disabled={sharing}
          className="relative z-10 w-full min-h-[50px] rounded-full bg-gradient-to-r from-[#52EC9F] via-[#1FDF7F] to-[#0EC96B] dark:from-[#6BFFA9] dark:via-[#26F08A] dark:to-[#0CE07A] hover:brightness-105 active:scale-[0.985] transition-all text-[#042415] dark:text-[#041B10] font-extrabold text-sm sm:text-[15px] px-5 py-3 flex items-center justify-between gap-2 shadow-[0_6px_20px_rgba(16,185,129,0.24)] dark:shadow-[0_8px_26px_rgba(36,240,135,0.34)] cursor-pointer disabled:opacity-60"
        >
          <span className="w-5 shrink-0" aria-hidden="true" />
          <span className="inline-flex items-center justify-center gap-2 whitespace-nowrap">
            <Share2 size={18} strokeWidth={2.4} />
            <span>
              {sharing
                ? 'Opening share...'
                : isSignedIn
                ? 'Refer & Earn up to 100% Off'
                : 'Sign In to Refer & Earn'}
            </span>
          </span>
          <ChevronRight size={20} strokeWidth={2.6} className="shrink-0" />
        </button>
      </div>

      {/* HOW YOUR REFERRAL DISCOUNTS WORK — INFO MODAL */}
      <AnimatePresence>
        {showOfferInfoModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setShowOfferInfoModal(false)}
            className="fixed inset-0 z-[100] bg-stone-950/45 dark:bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="referral-discount-info-title"
          >
            <motion.div
              initial={{ y: 28, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 24, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[88vh] flex flex-col rounded-t-[26px] sm:rounded-[24px] bg-white dark:bg-[#07130E] border border-emerald-600/20 dark:border-emerald-400/30 text-stone-900 dark:text-white shadow-2xl overflow-hidden"
            >
              {/* Drag indicator on mobile */}
              <div className="sm:hidden pt-2.5 flex justify-center">
                <div className="w-10 h-1.5 rounded-full bg-stone-300 dark:bg-white/20" />
              </div>

              {/* Modal Header */}
              <div className="px-5 pt-4 pb-3.5 border-b border-stone-200 dark:border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-500/25 dark:bg-[#24F087]/15 dark:border-[#24F087]/35 flex items-center justify-center shrink-0">
                    <Zap size={18} className="text-emerald-600 fill-emerald-500 dark:text-[#24F087] dark:fill-[#24F087]" />
                  </div>
                  <h4
                    id="referral-discount-info-title"
                    className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-white tracking-tight truncate"
                  >
                    How Your Referral Discounts Work
                  </h4>
                </div>

                <button
                  type="button"
                  onClick={() => setShowOfferInfoModal(false)}
                  aria-label="Close offer details"
                  className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Scrollable Modal Body with Exact Offer Rules */}
              <div className="px-5 py-4 overflow-y-auto space-y-4 text-xs sm:text-[13.5px] leading-relaxed text-stone-600 dark:text-zinc-200">
                <p className="text-stone-800 dark:text-zinc-100 font-medium">
                  Invite friends to Talky Bean Pro, earn subscription discounts, and unlock up to{' '}
                  <span className="text-amber-700 dark:text-[#FDE047] font-bold">100% OFF</span> your subscription!
                </p>

                <div className="space-y-1.5">
                  <h5 className="text-sm font-bold text-emerald-700 dark:text-[#24F087]">
                    1. Earn 30% OFF for Every Successful Referral
                  </h5>
                  <p className="text-stone-600 dark:text-zinc-300">
                    Every time someone registers using your referral coupon and becomes a Talky Bean Pro subscriber, you earn an additional 30% OFF your subscription amounts.
                  </p>
                </div>

                <div className="space-y-2">
                  <h5 className="text-sm font-bold text-emerald-700 dark:text-[#24F087]">
                    2. How to Get 100% OFF
                  </h5>
                  <p className="text-stone-600 dark:text-zinc-300">
                    You can unlock a full 100% discount in either of these ways:
                  </p>
                  <ul className="space-y-2 pl-4 list-disc marker:text-amber-500 dark:marker:text-[#FACC15] text-stone-600 dark:text-zinc-300">
                    <li>
                      <strong className="text-stone-900 dark:text-white">With your initial 10% sign-up discount:</strong> Refer 3 friends who join using your referral code and subscribe to Talky Bean Pro. Your referral rewards add up to 90%, which, combined with your initial 10% sign-up discount, gives you 100% OFF.
                    </li>
                    <li>
                      <strong className="text-stone-900 dark:text-white">Without the initial 10% sign-up discount:</strong> Refer 4 friends who join using your referral code and subscribe to Talky Bean Pro to unlock 100% OFF.
                    </li>
                  </ul>
                  <p className="text-stone-700 dark:text-zinc-200 font-medium">
                    Your total discount is capped at 100%.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <h5 className="text-sm font-bold text-emerald-700 dark:text-[#24F087]">
                    3. Your Friends Get 10% OFF Too!
                  </h5>
                  <p className="text-stone-600 dark:text-zinc-300">
                    Give your friends a reason to join! Anyone signing up for Talky Bean Pro for the first time using a referral coupon gets 10% OFF all subscription amounts.
                  </p>
                </div>

                <div className="space-y-2">
                  <h5 className="text-sm font-bold text-emerald-700 dark:text-[#24F087]">
                    4. What Happens If a Referred Friend Cancels?
                  </h5>
                  <p className="text-stone-600 dark:text-zinc-300">
                    Your referral rewards depend on your referred friends maintaining their Pro subscriptions.
                  </p>
                  <ul className="space-y-1.5 pl-4 list-disc marker:text-amber-500 dark:marker:text-amber-400 text-stone-600 dark:text-zinc-300">
                    <li>
                      If a friend you referred cancels their Pro subscription, you lose the 30% discount earned through that referral.
                    </li>
                    <li>
                      This means you will have to pay that additional 30% of your subscription amount again.
                    </li>
                    <li>
                      If multiple referred friends cancel, you lose 30% for each cancelled subscription.
                    </li>
                  </ul>
                </div>

                <div className="space-y-1.5">
                  <h5 className="text-sm font-bold text-emerald-700 dark:text-[#24F087]">
                    5. Get Your Lost Discount Back!
                  </h5>
                  <p className="text-stone-600 dark:text-zinc-300">
                    Don&apos;t worry, you can earn your lost discount again! Simply refer a new friend who registers using your referral coupon and subscribes to Talky Bean Pro. You&apos;ll earn back the 30% OFF associated with that successful referral.
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 border border-emerald-500/25 dark:bg-[#24F087]/10 dark:border-[#24F087]/30 px-3.5 py-3 space-y-1">
                  <h5 className="text-xs sm:text-[13px] font-bold text-emerald-700 dark:text-[#24F087]">
                    Automatic Referral Notifications
                  </h5>
                  <p className="text-stone-700 dark:text-zinc-200">
                    As a parent user, you will automatically receive a notification when someone registers their account on Talky Bean using your referral code, when you avail your 30% discount after their payment activates, and also when your discount is lost because your referred friend has deactivated their plan.
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50 border border-stone-200 dark:bg-white/[0.04] dark:border-white/10 px-3.5 py-2.5 text-stone-600 dark:text-zinc-300">
                  The discounts you claimed may take upto 24 hrs to be reflected in the app.
                </div>

                <p className="text-center text-sm font-extrabold text-amber-700 dark:text-[#FDE047] pt-1">
                  Keep Sharing. Keep Saving. Enjoy Talky Bean Pro!
                </p>
              </div>

              {/* Modal Footer Actions */}
              <div className="px-5 py-3.5 border-t border-stone-200 dark:border-white/10 bg-[#F7FAF8] dark:bg-[#050E0A] flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowOfferInfoModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-stone-200/80 hover:bg-stone-200 text-stone-700 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:text-zinc-200 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowOfferInfoModal(false);
                    handleShareNow();
                  }}
                  className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#52EC9F] via-[#1FDF7F] to-[#0EC96B] dark:from-[#6BFFA9] dark:via-[#26F08A] dark:to-[#0CE07A] text-[#042415] dark:text-[#041B10] text-xs sm:text-sm font-extrabold transition-all hover:brightness-105 cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Share2 size={15} />
                  <span>Refer &amp; Earn up to 100% Off</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
