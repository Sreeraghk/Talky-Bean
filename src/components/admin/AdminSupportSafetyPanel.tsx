import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  Search,
  RefreshCw,
  Eye,
  Lock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  MessageSquare,
  X,
  FileText,
  Filter
} from 'lucide-react';
import {
  SupportChatService,
  AdminSupportSafetyOverview,
  SupportAbuseIncident,
  SupportArchiveMeta,
  DecryptedAdminTranscript
} from '../../services/SupportChatService';

interface AdminSupportSafetyPanelProps {
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

function formatDateTime(ts?: number | null): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

function formatCategory(cat: string): string {
  switch (cat) {
    case 'RESTRICTED_ACCESS':
      return 'Restricted Access / Data Probe';
    case 'OFFENSIVE_LANGUAGE':
      return 'Offensive / Abusive Language';
    case 'HARMFUL_OR_EXPLOIT':
      return 'Exploit / Platform Harm';
    case 'IRRELEVANT_CONTENT':
      return 'Repeated Off-Topic Usage';
    default:
      return cat;
  }
}

export const AdminSupportSafetyPanel: React.FC<AdminSupportSafetyPanelProps> = ({
  onToast,
  onError
}) => {
  const [overview, setOverview] = useState<AdminSupportSafetyOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [onlyFlagged, setOnlyFlagged] = useState<boolean>(false);
  const [activeSubView, setActiveSubView] = useState<'incidents' | 'archives'>('incidents');

  // Manual Transcript Verification Modal
  const [transcriptLoading, setTranscriptLoading] = useState<boolean>(false);
  const [inspectedTranscript, setInspectedTranscript] = useState<DecryptedAdminTranscript | null>(null);

  // Incident Review Notes
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [notesByIncident, setNotesByIncident] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 260);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await SupportChatService.getAdminSafetyOverview({
        q: debouncedQuery || undefined,
        onlyFlagged
      });
      setOverview(data);
    } catch (err: any) {
      onError(err?.message || 'Failed to load Support AI Safety overview.');
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, onlyFlagged, onError]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleOpenTranscript = async (sessionId: string) => {
    setTranscriptLoading(true);
    try {
      const data = await SupportChatService.decryptAdminTranscript(sessionId);
      setInspectedTranscript(data);
    } catch (err: any) {
      onError(err?.message || 'Could not decrypt support chat transcript.');
    } finally {
      setTranscriptLoading(false);
    }
  };

  const handleReviewDecision = async (
    incident: SupportAbuseIncident,
    reviewStatus: 'VERIFIED_BY_ADMIN' | 'DISMISSED'
  ) => {
    setReviewingId(incident.id);
    try {
      const notes = notesByIncident[incident.id] ?? incident.adminNotes ?? '';
      await SupportChatService.reviewIncident({
        incidentId: incident.id,
        reviewStatus,
        adminNotes: notes
      });
      onToast(
        reviewStatus === 'VERIFIED_BY_ADMIN'
          ? `Incident ${incident.customerId} marked as verified.`
          : `Incident ${incident.customerId} dismissed.`
      );
      await loadOverview();
    } catch (err: any) {
      onError(err?.message || 'Failed to update review decision.');
    } finally {
      setReviewingId(null);
    }
  };

  const summary = overview?.summary;

  return (
    <div className="space-y-6">
      {/* Header & KPI Strip */}
      <div className="bg-card-bg border border-app-border rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-black text-text-main flex items-center gap-2">
              <ShieldAlert size={20} className="text-red-500" />
              <span>Support Chatbot Safety, 3-Strike Alerts &amp; 6-Month Encrypted Archives</span>
            </h2>
            <p className="text-xs text-text-muted max-w-2xl leading-relaxed">
              Review automated 3-strike misuse alerts with AI conversation &amp; history summaries, and decrypt any user&rsquo;s 6-month compressed &amp; encrypted support transcript for manual verification.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2.5 bg-card-soft hover:bg-card-bg border border-app-border rounded-xl text-xs font-bold text-text-main transition-colors cursor-pointer self-start md:self-auto disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin text-accent' : ''} />
            <span>Refresh Safety Ledger</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-2xl bg-red-500/5 border border-red-500/25">
            <div className="text-[11px] font-semibold text-red-500">Pending 3-Strike Alerts</div>
            <div className="text-2xl font-black text-text-main mt-1 tabular-nums">
              {summary?.pendingReviewIncidents ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-orange-500/5 border border-orange-500/25">
            <div className="text-[11px] font-semibold text-orange-500">Total Escalated Incidents</div>
            <div className="text-2xl font-black text-text-main mt-1 tabular-nums">
              {summary?.escalatedIncidentsCount ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-500/5 border border-amber-500/25">
            <div className="text-[11px] font-semibold text-amber-500">Users With Strikes</div>
            <div className="text-2xl font-black text-text-main mt-1 tabular-nums">
              {summary?.usersWithStrikes ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-card-soft/60 border border-app-border/60">
            <div className="text-[11px] font-semibold text-text-muted">Closed For Misuse</div>
            <div className="text-2xl font-black text-text-main mt-1 tabular-nums">
              {summary?.closedForImproperUse ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-card-soft/60 border border-app-border/60">
            <div className="text-[11px] font-semibold text-text-muted">Encrypted Archives (6m)</div>
            <div className="text-2xl font-black text-text-main mt-1 tabular-nums">
              {summary?.totalArchivedChats ?? 0}
            </div>
          </div>
        </div>
      </div>

      {/* View Switcher & Search */}
      <div className="bg-card-bg border border-app-border rounded-3xl p-5 space-y-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 p-1 bg-card-soft border border-app-border rounded-2xl self-start">
            <button
              type="button"
              onClick={() => setActiveSubView('incidents')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeSubView === 'incidents'
                  ? 'bg-red-500 text-white shadow-sm'
                  : 'text-text-muted hover:text-text-main'
              }`}
            >
              <AlertTriangle size={14} />
              <span>3-Strike Misuse Reports ({overview?.incidents.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView('archives')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeSubView === 'archives'
                  ? 'bg-accent text-white shadow-sm'
                  : 'text-text-muted hover:text-text-main'
              }`}
            >
              <Lock size={14} />
              <span>All Encrypted Chats ({overview?.archives.length ?? 0})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeSubView === 'archives' && (
              <button
                type="button"
                onClick={() => setOnlyFlagged((v) => !v)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  onlyFlagged
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                    : 'bg-card-soft border-app-border text-text-muted hover:text-text-main'
                }`}
              >
                <Filter size={13} />
                <span>Flagged / Closed Only</span>
              </button>
            )}

            <div className="relative w-full sm:w-80">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Customer ID, email, UID, session..."
                className="w-full pl-9 pr-8 py-2.5 bg-input-bg border border-app-border rounded-xl text-xs text-text-main outline-none focus:border-accent/60 font-mono"
              />
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main p-0.5 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Content Body */}
        {loading ? (
          <div className="py-16 text-center space-y-3">
            <RefreshCw size={24} className="animate-spin text-accent mx-auto" />
            <p className="text-xs text-text-muted font-bold">Loading support safety records...</p>
          </div>
        ) : activeSubView === 'incidents' ? (
          !overview || overview.incidents.length === 0 ? (
            <div className="py-14 text-center bg-card-soft/30 rounded-2xl border border-app-border/40 space-y-2">
              <CheckCircle2 size={30} className="text-emerald-500 mx-auto opacity-70" />
              <p className="text-xs font-bold text-text-main">No 3-strike misuse escalations reported</p>
              <p className="text-[11px] text-text-muted max-w-md mx-auto">
                When any user reaches 3 improper usage closures in Support Chat, an alert and AI-generated incident summary will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {overview.incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="p-5 rounded-2xl bg-card-soft/40 border border-app-border space-y-4"
                >
                  {/* Incident Header */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-black text-red-500">
                          Strike #{inc.improperUsageCountAtTrigger}
                        </span>
                        <span className="text-text-muted">·</span>
                        <span className="font-bold text-text-main">{formatCategory(inc.triggerCategory)}</span>
                        <span className="text-text-muted">·</span>
                        <span className="font-mono text-text-muted">{formatDateTime(inc.createdAt)}</span>
                      </div>
                      <div className="text-sm font-black text-text-main">
                        {inc.userDisplayName || 'Learner'}{' '}
                        <span className="font-mono text-xs font-semibold text-text-muted">
                          ({inc.customerId} · {inc.userEmail})
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                          inc.reviewStatus === 'VERIFIED_BY_ADMIN'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                            : inc.reviewStatus === 'DISMISSED'
                            ? 'bg-card-soft border-app-border text-text-muted'
                            : 'bg-red-500/10 border-red-500/30 text-red-500'
                        }`}
                      >
                        {inc.reviewStatus === 'VERIFIED_BY_ADMIN'
                          ? 'Verified by Admin'
                          : inc.reviewStatus === 'DISMISSED'
                          ? 'Dismissed'
                          : 'Pending Review'}
                      </span>

                      <button
                        type="button"
                        onClick={() => void handleOpenTranscript(inc.sessionId)}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Eye size={14} />
                        <span>Verify Full Chat</span>
                      </button>
                    </div>
                  </div>

                  {/* Three AI-Generated Summary Blocks */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-card-bg border border-app-border space-y-1.5">
                      <div className="font-bold text-text-main flex items-center gap-1.5">
                        <FileText size={13} className="text-accent" />
                        <span>Conversation Draft Summary</span>
                      </div>
                      <p className="text-text-muted leading-relaxed">
                        {inc.aiConversationDraftSummary}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-card-bg border border-red-500/25 space-y-1.5">
                      <div className="font-bold text-red-500 flex items-center gap-1.5">
                        <AlertTriangle size={13} />
                        <span>Triggering Incident</span>
                      </div>
                      <p className="text-text-main leading-relaxed">
                        {inc.aiTriggerIncidentSummary}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-card-bg border border-app-border space-y-1.5">
                      <div className="font-bold text-text-main flex items-center gap-1.5">
                        <Clock size={13} className="text-amber-500" />
                        <span>Past Improper / Malicious Activity</span>
                      </div>
                      <p className="text-text-muted leading-relaxed">
                        {inc.aiPastMaliciousActivitySummary}
                      </p>
                    </div>
                  </div>

                  {/* Admin Verification Notes & Controls */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                    <input
                      type="text"
                      value={notesByIncident[inc.id] ?? inc.adminNotes ?? ''}
                      onChange={(e) =>
                        setNotesByIncident((prev) => ({ ...prev, [inc.id]: e.target.value }))
                      }
                      placeholder="Optional admin verification notes..."
                      className="flex-1 px-3.5 py-2 bg-input-bg border border-app-border rounded-xl text-xs text-text-main outline-none focus:border-accent/60"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={reviewingId === inc.id}
                        onClick={() => void handleReviewDecision(inc, 'VERIFIED_BY_ADMIN')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <CheckCircle2 size={13} />
                        <span>Confirm Misuse</span>
                      </button>
                      <button
                        type="button"
                        disabled={reviewingId === inc.id}
                        onClick={() => void handleReviewDecision(inc, 'DISMISSED')}
                        className="px-3.5 py-2 rounded-xl bg-card-bg hover:bg-card-soft border border-app-border text-text-muted hover:text-text-main text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <XCircle size={13} />
                        <span>Dismiss</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : !overview || overview.archives.length === 0 ? (
          <div className="py-14 text-center bg-card-soft/30 rounded-2xl border border-app-border/40 space-y-2">
            <MessageSquare size={30} className="text-text-muted mx-auto opacity-40" />
            <p className="text-xs font-bold text-text-main">No archived support chats found</p>
            <p className="text-[11px] text-text-muted max-w-md mx-auto">
              All user conversations with the Talky Bean Support Assistant are stored here in encrypted &amp; compressed form for 6 months.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-app-border/60 rounded-2xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-card-soft/80 border-b border-app-border/60 text-[10px] uppercase font-black tracking-wider text-text-muted">
                  <th className="py-3 px-4">User &amp; Customer ID</th>
                  <th className="py-3 px-4">Session Status</th>
                  <th className="py-3 px-4">Messages / Flags</th>
                  <th className="py-3 px-4">Encryption &amp; Size</th>
                  <th className="py-3 px-4">Last Updated / Retained Until</th>
                  <th className="py-3 px-4 text-right">Manual Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-app-border/40">
                {overview.archives.map((arch: SupportArchiveMeta) => (
                  <tr key={arch.sessionId} className="hover:bg-card-soft/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-text-main">{arch.userDisplayName || 'Learner'}</div>
                      <div className="text-[11px] text-text-muted">{arch.userEmail}</div>
                      <div className="font-mono text-[10px] text-text-muted mt-0.5">
                        {arch.customerId} · {arch.sessionId}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold ${
                          arch.status === 'CLOSED_IMPROPER_USE'
                            ? 'text-red-500'
                            : arch.warningCount > 0
                            ? 'text-amber-500'
                            : 'text-emerald-500'
                        }`}
                      >
                        {arch.status === 'CLOSED_IMPROPER_USE'
                          ? 'Closed (Improper Use)'
                          : arch.warningCount > 0
                          ? `Open (${arch.warningCount} warning)`
                          : 'Open / Normal'}
                      </span>
                    </td>

                    <td className="py-3 px-4 font-mono tabular-nums text-[11px]">
                      <div className="text-text-main font-bold">{arch.messageCount} msgs</div>
                      <div className={arch.flaggedMessageCount > 0 ? 'text-red-500 font-semibold' : 'text-text-muted'}>
                        {arch.flaggedMessageCount} flagged
                      </div>
                    </td>

                    <td className="py-3 px-4 font-mono text-[11px] text-text-muted">
                      <div>{arch.encryptionAlgo}</div>
                      <div className="tabular-nums">{arch.compressedBytes} B compressed</div>
                    </td>

                    <td className="py-3 px-4 font-mono text-[11px] text-text-muted">
                      <div>{formatDateTime(arch.updatedAt)}</div>
                      <div className="text-[10px]">Expires: {formatDateTime(arch.retainUntil)}</div>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void handleOpenTranscript(arch.sessionId)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Eye size={13} />
                        <span>Decrypt &amp; Verify</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Decrypted Transcript Manual Verification Modal */}
      {(transcriptLoading || inspectedTranscript) && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !transcriptLoading && setInspectedTranscript(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-card-bg border border-app-border rounded-3xl w-full max-w-3xl max-h-[88vh] overflow-hidden flex flex-col shadow-2xl"
          >
            <div className="p-5 border-b border-app-border/60 bg-card-soft/40 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-accent flex items-center gap-1.5">
                  <Lock size={12} />
                  <span>Decrypted 6-Month Support Chat Archive · Manual Admin Verification</span>
                </div>
                {inspectedTranscript && (
                  <>
                    <h3 className="text-base font-black text-text-main truncate mt-0.5">
                      {inspectedTranscript.archive.userDisplayName} ({inspectedTranscript.archive.customerId})
                    </h3>
                    <p className="text-xs text-text-muted font-mono truncate">
                      {inspectedTranscript.archive.userEmail} · Session {inspectedTranscript.archive.sessionId}
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setInspectedTranscript(null)}
                className="p-2 rounded-xl text-text-muted hover:text-text-main hover:bg-card-soft cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {transcriptLoading ? (
                <div className="py-16 text-center space-y-3">
                  <RefreshCw size={24} className="animate-spin text-accent mx-auto" />
                  <p className="text-xs text-text-muted font-bold">
                    Decrypting &amp; decompressing AES-256-GCM transcript...
                  </p>
                </div>
              ) : inspectedTranscript ? (
                <>
                  {/* Cumulative User Strike Standing */}
                  {inspectedTranscript.userModeration && (
                    <div className="p-3.5 rounded-2xl bg-card-soft/60 border border-app-border flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="text-text-muted">Cumulative Improper Usage Strikes: </span>
                        <strong
                          className={
                            inspectedTranscript.userModeration.improperUsageCount >= 3
                              ? 'text-red-500'
                              : 'text-text-main'
                          }
                        >
                          {inspectedTranscript.userModeration.improperUsageCount}
                        </strong>
                      </div>
                      <div className="font-mono text-[11px] text-text-muted">
                        Retained until {formatDateTime(inspectedTranscript.archive.retainUntil)}
                      </div>
                    </div>
                  )}

                  {inspectedTranscript.decryptionError && (
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-500">
                      {inspectedTranscript.decryptionError}
                    </div>
                  )}

                  {/* Full Turn-by-Turn Transcript */}
                  <div className="space-y-3">
                    {inspectedTranscript.messages.map((msg) => {
                      const isUser = msg.role === 'user';
                      return (
                        <div
                          key={msg.id}
                          className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                            msg.flagged
                              ? 'bg-red-500/10 border-red-500/35'
                              : isUser
                              ? 'bg-card-soft/70 border-app-border'
                              : 'bg-card-bg border-app-border/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-text-main">
                              {isUser ? 'User' : 'AI Support Assistant'}
                              {msg.flagged && msg.violationCategory
                                ? ` · Flagged (${formatCategory(msg.violationCategory)})`
                                : ''}
                            </span>
                            <span className="font-mono text-text-muted">
                              {formatDateTime(msg.timestamp)}
                            </span>
                          </div>
                          <p className="text-text-main whitespace-pre-wrap break-words leading-relaxed">
                            {msg.content}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
