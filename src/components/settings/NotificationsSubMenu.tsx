import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Gift,
  LifeBuoy,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  UserPlus,
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Megaphone,
  Paperclip,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  X,
  Loader2
} from 'lucide-react';
import { ApiService } from '../../services/ApiService';
import {
  AppNotification,
  NotificationAttachment,
  NotificationCategory,
  NotificationEventType
} from '../../services/ReferralService';
import {
  DeviceNotificationPermission,
  DeviceNotificationService
} from '../../services/DeviceNotificationService';
import { CloudStatsService } from '../../services/CloudStatsService';
import { cn } from '../../lib/utils';

export interface NotificationsSubMenuProps {
  notifications: AppNotification[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onMarkRead: (ids?: string[]) => Promise<void>;
  onOpenPaymentInfo?: () => void;
  onOpenSupport?: () => void;
  onToast?: (msg: string) => void;
}

type FilterTab = 'ALL' | NotificationCategory;

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'ADMIN', label: 'Updates' },
  { id: 'REFERRAL', label: 'Referrals' },
  { id: 'PAYMENT', label: 'Payments' },
  { id: 'SUPPORT', label: 'Support' }
];

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'File';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getEventPresentation(eventType: NotificationEventType) {
  switch (eventType) {
    case 'ADMIN_MESSAGE':
      return {
        Icon: Megaphone,
        iconBg: 'bg-[#FF6B00]/20 text-[#FF8533]',
        categoryLabel: 'Talky Bean Team'
      };
    case 'REFERRAL_SIGNED_UP':
      return {
        Icon: UserPlus,
        iconBg: 'bg-[#FF6B00]/15 text-[#FF8533]',
        categoryLabel: 'Referral Signup'
      };
    case 'REFERRAL_PAID':
    case 'DISCOUNT_INCREASED':
      return {
        Icon: TrendingUp,
        iconBg: 'bg-emerald-500/15 text-emerald-400',
        categoryLabel: 'Discount Unlocked'
      };
    case 'DISCOUNT_REVOKED':
      return {
        Icon: TrendingDown,
        iconBg: 'bg-amber-500/15 text-amber-400',
        categoryLabel: 'Discount Adjusted'
      };
    case 'PAYMENT_CONFIRMED':
      return {
        Icon: CheckCircle2,
        iconBg: 'bg-emerald-500/15 text-emerald-400',
        categoryLabel: 'Payment Confirmed'
      };
    case 'PAYMENT_FAILED':
      return {
        Icon: AlertTriangle,
        iconBg: 'bg-red-500/15 text-red-400',
        categoryLabel: 'Payment Attention'
      };
    case 'COMPLAINT_REGISTERED':
      return {
        Icon: LifeBuoy,
        iconBg: 'bg-sky-500/15 text-sky-400',
        categoryLabel: 'Support Ticket'
      };
    case 'COMPLAINT_RESOLVED':
      return {
        Icon: CheckCheck,
        iconBg: 'bg-emerald-500/15 text-emerald-400',
        categoryLabel: 'Support Update'
      };
    default:
      return {
        Icon: Bell,
        iconBg: 'bg-[#FF6B00]/15 text-[#FF8533]',
        categoryLabel: 'Activity'
      };
  }
}

function extractAttachments(item: AppNotification): NotificationAttachment[] {
  const raw = item.metadata_json?.attachments;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (a: any): a is NotificationAttachment =>
      a &&
      typeof a === 'object' &&
      typeof a.id === 'string' &&
      typeof a.name === 'string' &&
      typeof a.url === 'string' &&
      a.url.startsWith('/api/notifications/attachments/')
  );
}

export function NotificationsSubMenu({
  notifications,
  unreadCount,
  loading,
  error,
  onRefresh,
  onMarkRead,
  onOpenPaymentInfo,
  onOpenSupport,
  onToast
}: NotificationsSubMenuProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [markingAll, setMarkingAll] = useState(false);
  const [osPerm, setOsPerm] = useState<DeviceNotificationPermission>(() =>
    DeviceNotificationService.getPermissionStatus()
  );
  const [enablingPush, setEnablingPush] = useState(false);
  const [loadingAttachmentId, setLoadingAttachmentId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<{
    name: string;
    mimeType: string;
    objectUrl: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (previewAttachment?.objectUrl) {
        URL.revokeObjectURL(previewAttachment.objectUrl);
      }
    };
  }, [previewAttachment]);

  const categoryCounts = useMemo(() => {
    const counts: Record<FilterTab, number> = {
      ALL: notifications.length,
      ADMIN: 0,
      REFERRAL: 0,
      PAYMENT: 0,
      SUPPORT: 0
    };
    for (const item of notifications) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [notifications]);

  const filtered = useMemo(() => {
    if (activeTab === 'ALL') return notifications;
    return notifications.filter((n) => n.category === activeTab);
  }, [notifications, activeTab]);

  const handleMarkAll = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await onMarkRead();
    } finally {
      setMarkingAll(false);
    }
  };

  const handleEnablePhoneAlerts = async () => {
    if (enablingPush) return;
    setEnablingPush(true);
    try {
      const next = await DeviceNotificationService.requestPermissionAndRegister();
      setOsPerm(next);
      if (next === 'granted') {
        onToast?.('Phone & device alerts enabled!');
      } else if (next === 'denied') {
        onToast?.('Notifications are blocked in your browser or phone settings.');
      } else {
        onToast?.('Device alerts are not supported in this browser.');
      }
    } finally {
      setEnablingPush(false);
    }
  };

  const handleOpenAttachment = async (
    e: React.MouseEvent,
    att: NotificationAttachment,
    mode: 'preview' | 'download'
  ) => {
    e.stopPropagation();
    if (loadingAttachmentId) return;
    setLoadingAttachmentId(att.id);
    try {
      const idToken = await CloudStatsService.getIdToken();
      if (!idToken) {
        onToast?.('Please sign in again to view attachments.');
        return;
      }
      const res = await fetch(ApiService.getEndpointUrl(att.url), {
        headers: {
          Authorization: `Bearer ${idToken}`
        }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not load attachment.');
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);

      if (mode === 'preview' && att.mimeType.startsWith('image/')) {
        if (previewAttachment?.objectUrl) {
          URL.revokeObjectURL(previewAttachment.objectUrl);
        }
        setPreviewAttachment({
          name: att.name,
          mimeType: att.mimeType,
          objectUrl
        });
      } else {
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = att.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      }
    } catch (err: any) {
      onToast?.(err?.message || 'Failed to open attachment.');
    } finally {
      setLoadingAttachmentId(null);
    }
  };

  return (
    <div className="space-y-5 text-left">
      {/* Unified Inbox Surface */}
      <div className="bg-[#0B0D10] border border-white/10 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FF6B00]/15 border border-[#FF6B00]/30 flex items-center justify-center text-[#FF8533]">
                <Bell size={17} />
              </div>
              <div>
                <h3 className="text-lg font-bold tracking-tight text-white">
                  Notifications Inbox
                </h3>
                <p className="text-xs text-zinc-400">
                  Team announcements, referral rewards, billing & support updates
                  {unreadCount > 0 ? ` · ${unreadCount} unread` : ' · All caught up'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
            {osPerm !== 'unsupported' && (
              <button
                type="button"
                onClick={handleEnablePhoneAlerts}
                disabled={enablingPush || osPerm === 'granted'}
                className={cn(
                  'px-3 py-2 rounded-xl border text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0',
                  osPerm === 'granted'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 cursor-default'
                    : 'bg-[#12151B] hover:bg-[#191D26] border-white/10 text-zinc-200 cursor-pointer'
                )}
              >
                <BellRing size={13} />
                <span>
                  {osPerm === 'granted'
                    ? 'Phone Alerts On'
                    : enablingPush
                    ? 'Enabling...'
                    : 'Enable Phone Alerts'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-3 py-2 rounded-xl bg-[#12151B] hover:bg-[#191D26] border border-white/10 text-zinc-300 hover:text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw size={13} className={cn(loading && 'animate-spin')} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleMarkAll}
              disabled={unreadCount === 0 || markingAll}
              className="px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <CheckCheck size={14} />
              <span>{markingAll ? 'Updating...' : 'Mark all read'}</span>
            </button>
          </div>
        </div>

        {/* Interactive Filter Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-[#12151B] border border-white/[0.08] rounded-2xl overflow-x-auto">
          {FILTER_TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            const count = categoryCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex-1 min-w-[74px] px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5',
                  isSelected
                    ? 'bg-[#FF6B00] text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'font-mono tabular-nums text-[11px]',
                    isSelected ? 'text-white/90' : 'text-zinc-500'
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Error State */}
        {error && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/25 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-red-300">
              <AlertTriangle size={16} className="text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && notifications.length === 0 ? (
          <div className="space-y-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-[#12151B] border border-white/[0.06] animate-pulse flex items-start gap-3.5"
              >
                <div className="w-10 h-10 rounded-xl bg-white/[0.06] shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/3 rounded bg-white/[0.08]" />
                  <div className="h-3 w-4/5 rounded bg-white/[0.05]" />
                  <div className="h-2.5 w-1/4 rounded bg-white/[0.04]" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          /* Empty State */
          <div className="py-12 px-4 text-center space-y-3 rounded-2xl bg-[#12151B] border border-white/[0.06]">
            <div className="w-12 h-12 rounded-2xl bg-[#FF6B00]/10 border border-[#FF6B00]/20 text-[#FF8533] flex items-center justify-center mx-auto">
              <Inbox size={22} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                {activeTab === 'ALL'
                  ? 'No notifications yet'
                  : `No ${FILTER_TABS.find((t) => t.id === activeTab)?.label.toLowerCase()} notifications yet`}
              </p>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">
                Team announcements, referral rewards, payment confirmations, and support replies will appear here in real time.
              </p>
            </div>
            <div className="pt-2 flex items-center justify-center gap-2.5 flex-wrap">
              {onOpenPaymentInfo && (
                <button
                  type="button"
                  onClick={onOpenPaymentInfo}
                  className="px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Gift size={14} />
                  <span>Share Referral Link</span>
                </button>
              )}
              {onOpenSupport && activeTab === 'SUPPORT' && (
                <button
                  type="button"
                  onClick={onOpenSupport}
                  className="px-4 py-2 rounded-xl bg-[#191D26] hover:bg-[#222733] border border-white/10 text-zinc-200 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <LifeBuoy size={14} />
                  <span>Open Support Portal</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Chronological Notification List */
          <div className="space-y-2.5">
            <AnimatePresence initial={false}>
              {filtered.map((item) => {
                const { Icon, iconBg, categoryLabel } = getEventPresentation(item.event_type);
                const deltaPct =
                  typeof item.metadata_json?.delta_pct === 'number'
                    ? (item.metadata_json.delta_pct as number)
                    : null;
                const attachments = extractAttachments(item);

                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    onClick={() => {
                      if (!item.is_read) {
                        void onMarkRead([item.id]);
                      }
                    }}
                    className={cn(
                      'p-4 rounded-2xl border transition-colors cursor-pointer flex items-start gap-3.5',
                      item.is_read
                        ? 'bg-[#12151B] border-white/[0.06] hover:border-white/15'
                        : 'bg-[#161A22] border-[#FF6B00]/35 hover:border-[#FF8533]/60'
                    )}
                  >
                    <div
                      className={cn(
                        'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                        iconBg
                      )}
                    >
                      <Icon size={18} />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold text-white leading-snug">
                          {item.title}
                        </p>
                        {deltaPct !== null && deltaPct !== 0 && (
                          <span
                            className={cn(
                              'font-mono tabular-nums text-xs font-bold shrink-0',
                              deltaPct > 0 ? 'text-emerald-400' : 'text-amber-400'
                            )}
                          >
                            {deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                        {item.message}
                      </p>

                      {/* Interactive Attachments from Admin Messages */}
                      {attachments.length > 0 && (
                        <div className="pt-2 space-y-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
                            <Paperclip size={12} className="text-[#FF8533]" />
                            <span>
                              {attachments.length} attachment{attachments.length > 1 ? 's' : ''}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {attachments.map((att) => {
                              const isImage = att.mimeType.startsWith('image/');
                              const isBusy = loadingAttachmentId === att.id;
                              return (
                                <div
                                  key={att.id}
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0B0D10] border border-white/10 text-xs max-w-full"
                                >
                                  {isImage ? (
                                    <ImageIcon size={14} className="text-[#FF8533] shrink-0" />
                                  ) : (
                                    <FileText size={14} className="text-sky-400 shrink-0" />
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-zinc-200 font-medium truncate max-w-[160px]">
                                      {att.name}
                                    </p>
                                    <p className="text-[10px] text-zinc-500 font-mono tabular-nums">
                                      {formatFileSize(att.sizeBytes)}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-1 pl-1 shrink-0">
                                    {isImage && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={(e) => handleOpenAttachment(e, att, 'preview')}
                                        className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200 transition-colors cursor-pointer"
                                        title="Preview image"
                                      >
                                        {isBusy ? (
                                          <Loader2 size={13} className="animate-spin" />
                                        ) : (
                                          <Eye size={13} />
                                        )}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={(e) => handleOpenAttachment(e, att, 'download')}
                                      className="p-1.5 rounded-lg bg-[#FF6B00]/15 hover:bg-[#FF6B00]/30 text-[#FF8533] transition-colors cursor-pointer"
                                      title="Download attachment"
                                    >
                                      {isBusy && !isImage ? (
                                        <Loader2 size={13} className="animate-spin" />
                                      ) : (
                                        <Download size={13} />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Clean unboxed metadata row */}
                      <div className="pt-1 flex items-center gap-2 text-[11px] text-zinc-500 font-medium">
                        <span>{categoryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatRelativeTime(item.created_at)}</span>
                        {!item.is_read && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#FF8533] font-semibold">Unread</span>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Authenticated Image Attachment Lightbox Modal */}
      <AnimatePresence>
        {previewAttachment && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              URL.revokeObjectURL(previewAttachment.objectUrl);
              setPreviewAttachment(null);
            }}
            className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[120] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#12151B] border border-white/15 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-white truncate">
                  {previewAttachment.name}
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href={previewAttachment.objectUrl}
                    download={previewAttachment.name}
                    className="px-3 py-1.5 rounded-lg bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Download size={12} />
                    <span>Save</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(previewAttachment.objectUrl);
                      setPreviewAttachment(null);
                    }}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
              <div className="p-4 bg-[#0B0D10] flex items-center justify-center max-h-[75vh] overflow-auto">
                <img
                  src={previewAttachment.objectUrl}
                  alt={previewAttachment.name}
                  className="max-w-full max-h-[68vh] rounded-lg object-contain"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
