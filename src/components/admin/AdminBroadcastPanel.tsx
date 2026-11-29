import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Paperclip,
  Users,
  UserCheck,
  Crown,
  Clock,
  Search,
  X,
  FileText,
  Image as ImageIcon,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  BellRing,
  Loader2,
  Megaphone
} from 'lucide-react';
import { CloudStatsService } from '../../services/CloudStatsService';
import { ApiService } from '../../services/ApiService';
import type { UserRecord } from '../AdminDashboard';

export type BroadcastAudience =
  | 'preferred_user'
  | 'trial_users'
  | 'pro_users'
  | 'all_users';

interface DraftAttachment {
  localId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  base64Data: string;
  previewUrl?: string;
}

interface SentBroadcast {
  id: string;
  audience: BroadcastAudience;
  audienceLabel: string;
  title: string;
  message: string;
  senderEmail: string;
  recipientCount: number;
  pushSentCount: number;
  attachments: Array<{
    id: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    url: string;
  }>;
  createdAt: number;
}

interface AdminBroadcastPanelProps {
  users: UserRecord[];
  preselectedUser?: UserRecord | null;
  onClearPreselectedUser?: () => void;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

const ALLOWED_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain';
const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain'
]);
const MAX_FILES = 3;
const MAX_FILE_BYTES = 2.5 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function classifyUserSegment(u: UserRecord): 'pro' | 'trial' | 'free' {
  const now = Date.now();
  const sub = u.subscription || {};
  const isTrial =
    (sub.platform === 'free_trial' && Boolean(sub.isActive)) ||
    (Number(sub.trialExpiresAt || 0) > now && !u.isProMember && !u.isPro);
  if (isTrial) return 'trial';
  if (u.isProMember || u.isPro || sub.isActive) return 'pro';
  return 'free';
}

export function AdminBroadcastPanel({
  users,
  preselectedUser,
  onClearPreselectedUser,
  onToast,
  onError
}: AdminBroadcastPanelProps) {
  const [audience, setAudience] = useState<BroadcastAudience>('all_users');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [userPickerQuery, setUserPickerQuery] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [attachments, setAttachments] = useState<DraftAttachment[]>([]);
  const [sending, setSending] = useState(false);

  const [history, setHistory] = useState<SentBroadcast[]>([]);
  const [serverCounts, setServerCounts] = useState<{
    all: number;
    pro: number;
    trial: number;
    free: number;
  } | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (preselectedUser) {
      const uid = preselectedUser.uid || preselectedUser.id;
      if (uid) {
        setAudience('preferred_user');
        setSelectedUserIds([uid]);
      }
      onClearPreselectedUser?.();
    }
  }, [preselectedUser, onClearPreselectedUser]);

  const localCounts = useMemo(() => {
    let pro = 0;
    let trial = 0;
    let free = 0;
    for (const u of users) {
      const seg = classifyUserSegment(u);
      if (seg === 'pro') pro++;
      else if (seg === 'trial') trial++;
      else free++;
    }
    return { all: users.length, pro, trial, free };
  }, [users]);

  const counts = serverCounts && serverCounts.all >= localCounts.all ? serverCounts : localCounts;

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const idToken = await CloudStatsService.getIdToken();
      const res = await fetch(ApiService.getEndpointUrl('/api/admin/messages'), {
        headers: {
          Authorization: `Bearer ${idToken}`
        }
      });
      if (!res.ok) {
        throw new Error('Failed to load sent messages.');
      }
      const data = await res.json();
      setHistory(Array.isArray(data.broadcasts) ? data.broadcasts : []);
      if (data.audienceCounts) {
        setServerCounts(data.audienceCounts);
      }
    } catch (err: any) {
      onError(err?.message || 'Unable to load broadcast history.');
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    void fetchHistory();
  }, []);

  const filteredPickerUsers = useMemo(() => {
    const q = userPickerQuery.trim().toLowerCase();
    return users
      .filter((u) => {
        if (!q) return true;
        return (
          (u.email || '').toLowerCase().includes(q) ||
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.uid || u.id || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [users, userPickerQuery]);

  const toggleTargetUser = (uid: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleFileSelection = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const incoming = Array.from(files);

    if (attachments.length + incoming.length > MAX_FILES) {
      onError(`You can attach up to ${MAX_FILES} files per message.`);
      return;
    }

    const nextDrafts: DraftAttachment[] = [];
    for (const file of incoming) {
      if (!ALLOWED_MIMES.has(file.type)) {
        onError(
          `"${file.name}" is not supported. Allowed types: PNG, JPEG, WebP, GIF, PDF, or TXT.`
        );
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        onError(`"${file.name}" exceeds the 2.5 MB attachment limit.`);
        continue;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
        reader.readAsDataURL(file);
      });

      const draftKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}_${file.size}_${nextDrafts.length}`;

      nextDrafts.push({
        localId: draftKey,
        name: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        base64Data: dataUrl,
        previewUrl: file.type.startsWith('image/') ? dataUrl : undefined
      });
    }

    if (nextDrafts.length > 0) {
      setAttachments((prev) => [...prev, ...nextDrafts].slice(0, MAX_FILES));
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveAttachment = (localId: string) => {
    setAttachments((prev) => prev.filter((a) => a.localId !== localId));
  };

  const estimatedRecipientCount =
    audience === 'preferred_user'
      ? selectedUserIds.length
      : audience === 'trial_users'
      ? counts.trial
      : audience === 'pro_users'
      ? counts.pro
      : counts.all;

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      onError('Please enter both a subject title and message body.');
      return;
    }
    if (audience === 'preferred_user' && selectedUserIds.length === 0) {
      onError('Select at least one preferred user to receive this message.');
      return;
    }

    setSending(true);
    onError('');
    try {
      const idToken = await CloudStatsService.getIdToken();
      const res = await fetch(ApiService.getEndpointUrl('/api/admin/messages/send'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          audience,
          targetUserIds: audience === 'preferred_user' ? selectedUserIds : undefined,
          title: title.trim(),
          message: message.trim(),
          attachments: attachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            base64Data: a.base64Data
          }))
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send broadcast message.');
      }

      const b: SentBroadcast = data.broadcast;
      onToast(
        `Delivered to ${b.recipientCount} ${b.recipientCount === 1 ? 'user' : 'users'} (Notifications tab + phone alerts)!`
      );
      setTitle('');
      setMessage('');
      setAttachments([]);
      if (audience === 'preferred_user') {
        setSelectedUserIds([]);
      }
      setHistory((prev) => [b, ...prev]);
    } catch (err: any) {
      onError(err?.message || 'Failed to deliver message.');
    } finally {
      setSending(false);
    }
  };

  const audienceOptions: Array<{
    id: BroadcastAudience;
    label: string;
    desc: string;
    count: number;
    Icon: React.ComponentType<{ size?: number; className?: string }>;
  }> = [
    {
      id: 'preferred_user',
      label: 'Preferred User(s)',
      desc: 'Send directly to selected learners',
      count: selectedUserIds.length,
      Icon: UserCheck
    },
    {
      id: 'trial_users',
      label: 'All Trial Users',
      desc: 'Learners currently on free trial',
      count: counts.trial,
      Icon: Clock
    },
    {
      id: 'pro_users',
      label: 'All Pro Users',
      desc: 'Active paying Pro subscribers',
      count: counts.pro,
      Icon: Crown
    },
    {
      id: 'all_users',
      label: 'All App Users',
      desc: 'Every registered Talky Bean account',
      count: counts.all,
      Icon: Users
    }
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-left">
      {/* Left 7 Columns: Broadcast Composer */}
      <form
        onSubmit={handleSendBroadcast}
        className="lg:col-span-7 bg-card-bg border border-app-border rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm"
      >
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-app-border/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF6B00]/15 border border-[#FF6B00]/30 flex items-center justify-center text-[#FF6B00] shrink-0">
              <Megaphone size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-text-main">Send Message to Users</h2>
              <p className="text-xs text-text-muted">
                Appears in recipients’ Settings → Notifications inbox and sends phone push alerts.
              </p>
            </div>
          </div>
        </div>

        {/* Audience Selection Grid */}
        <div className="space-y-2.5">
          <label className="text-xs font-semibold text-text-muted">Select Target Audience</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {audienceOptions.map((opt) => {
              const Icon = opt.Icon;
              const isSelected = audience === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAudience(opt.id)}
                  className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                    isSelected
                      ? 'bg-[#FF6B00]/12 border-[#FF6B00] text-text-main'
                      : 'bg-card-soft/60 border-app-border text-text-muted hover:text-text-main hover:border-[#FF6B00]/40'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon
                      size={16}
                      className={`mt-0.5 shrink-0 ${isSelected ? 'text-[#FF6B00]' : 'text-text-muted'}`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-text-main truncate">{opt.label}</p>
                      <p className="text-[11px] text-text-muted mt-0.5">{opt.desc}</p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-bold text-[#FF6B00] shrink-0">
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred User Picker */}
        {audience === 'preferred_user' && (
          <div className="rounded-xl bg-card-soft/60 border border-app-border p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-text-main">
                Choose Recipients ({selectedUserIds.length} selected)
              </span>
              {selectedUserIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedUserIds([])}
                  className="text-[11px] font-semibold text-red-500 hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>

            {selectedUserIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedUserIds.map((uid) => {
                  const found = users.find((u) => (u.uid || u.id) === uid);
                  const label = found?.email || found?.displayName || uid;
                  return (
                    <span
                      key={uid}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FF6B00]/15 border border-[#FF6B00]/30 text-xs font-medium text-text-main"
                    >
                      <span className="truncate max-w-[180px]">{label}</span>
                      <button
                        type="button"
                        onClick={() => toggleTargetUser(uid)}
                        className="text-text-muted hover:text-text-main cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              />
              <input
                type="text"
                value={userPickerQuery}
                onChange={(e) => setUserPickerQuery(e.target.value)}
                placeholder="Search users by email, name, or UID..."
                className="w-full pl-9 pr-3 py-2 bg-input-bg border border-app-border rounded-lg text-xs text-text-main placeholder:text-text-muted/60 focus:border-[#FF6B00] outline-none"
              />
            </div>

            <div className="max-h-44 overflow-y-auto divide-y divide-app-border/60 rounded-lg border border-app-border bg-card-bg">
              {filteredPickerUsers.length === 0 ? (
                <p className="p-3 text-xs text-text-muted text-center">No matching users found.</p>
              ) : (
                filteredPickerUsers.map((u) => {
                  const uid = u.uid || u.id;
                  const checked = selectedUserIds.includes(uid);
                  const seg = classifyUserSegment(u);
                  return (
                    <button
                      key={uid}
                      type="button"
                      onClick={() => toggleTargetUser(uid)}
                      className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                        checked ? 'bg-[#FF6B00]/10' : 'hover:bg-card-soft/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-text-main truncate">
                          {u.displayName || u.email || uid}
                        </p>
                        <p className="text-[11px] text-text-muted truncate">
                          {u.email || uid} · {seg === 'pro' ? 'Pro' : seg === 'trial' ? 'Trial' : 'Free'}
                        </p>
                      </div>
                      <div
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-[#FF6B00] border-[#FF6B00] text-white'
                            : 'border-app-border'
                        }`}
                      >
                        {checked && <CheckCircle2 size={11} />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Subject Title */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="broadcast-title" className="text-xs font-semibold text-text-muted">
              Notification Title
            </label>
            <span className="text-[11px] font-mono tabular-nums text-text-muted">
              {title.length}/140
            </span>
          </div>
          <input
            id="broadcast-title"
            type="text"
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., New Fluency Speaking Drills Now Live!"
            className="w-full px-3.5 py-2.5 bg-input-bg border border-app-border rounded-xl text-sm text-text-main placeholder:text-text-muted/60 focus:border-[#FF6B00] outline-none"
          />
        </div>

        {/* Message Body */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="broadcast-body" className="text-xs font-semibold text-text-muted">
              Message
            </label>
            <span className="text-[11px] font-mono tabular-nums text-text-muted">
              {message.length}/3000
            </span>
          </div>
          <textarea
            id="broadcast-body"
            rows={4}
            maxLength={3000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your announcement, offer, or personalized message for your learners..."
            className="w-full px-3.5 py-3 bg-input-bg border border-app-border rounded-xl text-sm text-text-main placeholder:text-text-muted/60 focus:border-[#FF6B00] outline-none resize-y"
          />
        </div>

        {/* Attachments Upload */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text-muted">
              Attachments (Optional · Max {MAX_FILES} files, 2.5 MB each)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ALLOWED_ACCEPT}
              onChange={(e) => void handleFileSelection(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              disabled={attachments.length >= MAX_FILES}
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-card-soft hover:bg-card-bg border border-app-border text-xs font-semibold text-text-main transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Paperclip size={13} className="text-[#FF6B00]" />
              <span>Attach File</span>
            </button>
          </div>

          {attachments.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {attachments.map((att) => (
                <div
                  key={att.localId}
                  className="p-2.5 rounded-xl bg-card-soft border border-app-border flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="w-9 h-9 rounded-lg object-cover border border-app-border shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-card-bg border border-app-border flex items-center justify-center text-sky-400 shrink-0">
                        <FileText size={16} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-text-main truncate">{att.name}</p>
                      <p className="text-[10px] text-text-muted font-mono tabular-nums">
                        {formatBytes(att.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(att.localId)}
                    className="p-1.5 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
                    aria-label={`Remove ${att.name}`}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Delivery Channel Summary + Submit */}
        <div className="pt-2 border-t border-app-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <BellRing size={14} className="text-[#FF6B00] shrink-0" />
            <span>
              Delivers to Notifications tab & phone alerts ({estimatedRecipientCount}{' '}
              {estimatedRecipientCount === 1 ? 'recipient' : 'recipients'})
            </span>
          </div>

          <button
            type="submit"
            disabled={sending || !title.trim() || !message.trim() || estimatedRecipientCount === 0}
            className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#FF8533] text-white text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            <span>{sending ? 'Sending...' : 'Send Notification'}</span>
          </button>
        </div>
      </form>

      {/* Right 5 Columns: Sent Broadcast History */}
      <div className="lg:col-span-5 bg-card-bg border border-app-border rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-app-border/60">
          <div>
            <h3 className="text-sm font-bold text-text-main">Sent Messages History</h3>
            <p className="text-xs text-text-muted">Recent announcements & direct messages</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchHistory()}
            disabled={loadingHistory}
            className="p-2 rounded-lg bg-card-soft hover:bg-card-bg border border-app-border text-text-muted hover:text-text-main transition-colors cursor-pointer"
            title="Refresh history"
          >
            <RefreshCw size={14} className={loadingHistory ? 'animate-spin' : ''} />
          </button>
        </div>

        {loadingHistory && history.length === 0 ? (
          <div className="py-10 text-center text-xs text-text-muted">Loading sent messages...</div>
        ) : history.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <AlertTriangle size={20} className="mx-auto text-text-muted/60" />
            <p className="text-xs font-semibold text-text-main">No broadcasts sent yet</p>
            <p className="text-[11px] text-text-muted">
              Messages you send to learners will be logged here with recipient & push counts.
            </p>
          </div>
        ) : (
          <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
            {history.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-card-soft/60 border border-app-border space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-bold text-text-main leading-snug">{item.title}</p>
                  <span className="text-[10px] font-mono tabular-nums text-text-muted shrink-0">
                    {new Date(item.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                </div>

                <p className="text-xs text-text-muted line-clamp-3 leading-relaxed">
                  {item.message}
                </p>

                {item.attachments && item.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {item.attachments.map((att) => (
                      <span
                        key={att.id}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-text-main bg-card-bg border border-app-border px-2 py-0.5 rounded-md"
                      >
                        {att.mimeType.startsWith('image/') ? (
                          <ImageIcon size={10} className="text-[#FF6B00]" />
                        ) : (
                          <FileText size={10} className="text-sky-400" />
                        )}
                        <span className="truncate max-w-[120px]">{att.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-1 flex items-center gap-2 text-[11px] text-text-muted flex-wrap">
                  <span className="font-semibold text-[#FF6B00]">{item.audienceLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{item.recipientCount} inbox</span>
                  {item.pushSentCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-emerald-500">
                        {item.pushSentCount} push sent
                      </span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
