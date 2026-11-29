import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  GitBranch,
  Search,
  RefreshCw,
  Download,
  ChevronDown,
  ChevronRight,
  Users,
  Award,
  XCircle,
  AlertOctagon,
  UserPlus,
  Link2,
  CreditCard,
  CheckCircle2,
  Copy,
  Check,
  ShieldCheck,
  Clock,
  X,
  ListFilter,
  Network
} from 'lucide-react';
import {
  ReferralService,
  AdminReferralTreeSnapshot,
  NestedTreeBranch,
  ReferralTreeEvent,
  ReferralTreeNode,
  TreeLifecycleEventType,
  TreeSubscriptionStatus
} from '../../services/ReferralService';

interface AdminReferralTreePanelProps {
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

const EVENT_TYPE_OPTIONS: Array<{ value: TreeLifecycleEventType | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All Events' },
  { value: 'USER_REGISTERED', label: 'Registered' },
  { value: 'REFERRAL_LINKED', label: 'Referral Linked' },
  { value: 'PAYMENT_STARTED', label: 'Payment Started' },
  { value: 'PAYMENT_ACTIVATED', label: 'Payment Activated' },
  { value: 'SUBSCRIPTION_CANCELED', label: 'Cancelled' },
  { value: 'PAYMENT_DECLINED', label: 'Payment Declined' }
];

function formatTimestamp(ts?: number | null): string {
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

/**
 * Escapes CSV cell values safely, neutralizing leading spreadsheet formula triggers (=, +, -, @, tab, CR).
 */
function escapeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

function getStatusBadgeStyle(status: TreeSubscriptionStatus): {
  bg: string;
  text: string;
  label: string;
} {
  switch (status) {
    case 'ACTIVE':
      return {
        bg: 'bg-emerald-500/15 border-emerald-500/35',
        text: 'text-emerald-600 dark:text-emerald-400',
        label: 'Active Pro'
      };
    case 'TRIAL':
      return {
        bg: 'bg-blue-500/15 border-blue-500/35',
        text: 'text-blue-600 dark:text-blue-400',
        label: 'Trial'
      };
    case 'PENDING_PAYMENT':
      return {
        bg: 'bg-amber-500/15 border-amber-500/35',
        text: 'text-amber-600 dark:text-amber-400',
        label: 'Checkout Started'
      };
    case 'CANCELED':
      return {
        bg: 'bg-orange-500/15 border-orange-500/35',
        text: 'text-orange-600 dark:text-orange-400',
        label: 'Cancelled'
      };
    case 'PAYMENT_DECLINED':
      return {
        bg: 'bg-red-500/15 border-red-500/35',
        text: 'text-red-500',
        label: 'Payment Declined'
      };
    default:
      return {
        bg: 'bg-card-soft border-app-border',
        text: 'text-text-muted',
        label: 'Registered'
      };
  }
}

function getEventBadge(eventType: TreeLifecycleEventType): {
  bg: string;
  text: string;
  label: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
} {
  switch (eventType) {
    case 'USER_REGISTERED':
      return {
        bg: 'bg-sky-500/15 border-sky-500/30',
        text: 'text-sky-600 dark:text-sky-400',
        label: 'Registered',
        Icon: UserPlus
      };
    case 'REFERRAL_LINKED':
      return {
        bg: 'bg-violet-500/15 border-violet-500/30',
        text: 'text-violet-600 dark:text-violet-400',
        label: 'Referral Linked',
        Icon: Link2
      };
    case 'PAYMENT_STARTED':
      return {
        bg: 'bg-amber-500/15 border-amber-500/30',
        text: 'text-amber-600 dark:text-amber-400',
        label: 'Payment Started',
        Icon: CreditCard
      };
    case 'PAYMENT_ACTIVATED':
      return {
        bg: 'bg-emerald-500/15 border-emerald-500/30',
        text: 'text-emerald-600 dark:text-emerald-400',
        label: 'Payment Activated',
        Icon: CheckCircle2
      };
    case 'SUBSCRIPTION_CANCELED':
      return {
        bg: 'bg-orange-500/15 border-orange-500/30',
        text: 'text-orange-600 dark:text-orange-400',
        label: 'Cancelled',
        Icon: XCircle
      };
    case 'PAYMENT_DECLINED':
      return {
        bg: 'bg-red-500/15 border-red-500/30',
        text: 'text-red-500',
        label: 'Payment Declined',
        Icon: AlertOctagon
      };
  }
}

interface TreeBranchNodeCardProps {
  branch: NestedTreeBranch;
  depth: number;
  expandedIds: Set<string>;
  onToggleExpand: (userId: string) => void;
  onSelectNode: (node: ReferralTreeNode) => void;
  onCopy: (value: string, key: string) => void;
  copiedKey: string | null;
}

const TreeBranchNodeCard: React.FC<TreeBranchNodeCardProps> = ({
  branch,
  depth,
  expandedIds,
  onToggleExpand,
  onSelectNode,
  onCopy,
  copiedKey
}) => {
  const hasChildBranches = branch.child_branches && branch.child_branches.length > 0;
  const isExpanded = expandedIds.has(branch.user_id);
  const statusStyle = getStatusBadgeStyle(branch.subscription_status);
  const lastEvent = getEventBadge(branch.last_event_type);

  return (
    <div className={depth > 0 ? 'relative pl-5 sm:pl-7 mt-2.5' : 'mt-3 first:mt-0'}>
      {depth > 0 && (
        <>
          <div
            aria-hidden="true"
            className="absolute left-2 sm:left-3 top-0 bottom-0 w-px bg-app-border/70"
          />
          <div
            aria-hidden="true"
            className="absolute left-2 sm:left-3 top-6 w-3 sm:w-4 h-px bg-app-border/70"
          />
        </>
      )}

      <div className="bg-card-bg border border-app-border hover:border-accent/45 rounded-2xl p-4 transition-all shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Expand toggle + User Identity */}
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={() => hasChildBranches && onToggleExpand(branch.user_id)}
              disabled={!hasChildBranches}
              className={`mt-0.5 w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 transition-all ${
                hasChildBranches
                  ? 'bg-card-soft border-app-border hover:border-accent/50 text-text-main cursor-pointer'
                  : 'bg-card-soft/40 border-app-border/40 text-text-muted/40 cursor-default'
              }`}
              title={hasChildBranches ? (isExpanded ? 'Collapse branch' : 'Expand referred children') : 'No referred children yet'}
            >
              {hasChildBranches ? (
                isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />
              ) : (
                <GitBranch size={12} />
              )}
            </button>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-black text-sm text-text-main truncate">
                  {branch.display_name || 'TalkyBean Learner'}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider ${statusStyle.bg} ${statusStyle.text}`}
                >
                  {statusStyle.label}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-card-soft border border-app-border/60 text-[10px] font-bold text-text-muted">
                  Level {branch.tree_depth}
                </span>
                {branch.effective_discount_pct > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[10px] font-black">
                    {branch.effective_discount_pct}% Discount
                  </span>
                )}
              </div>

              <div className="text-[11px] text-text-muted truncate">
                {branch.email || 'No email recorded'}
              </div>

              {/* Core IDs row: Customer ID, Own Referral Code, Parent Referral ID */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono">
                <button
                  type="button"
                  onClick={() => onCopy(branch.customer_id, `cust_${branch.user_id}`)}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-card-soft border border-app-border hover:border-accent/40 text-text-main cursor-pointer transition-colors"
                  title="Copy Customer ID"
                >
                  <span className="text-text-muted text-[10px] uppercase font-sans font-bold">Customer</span>
                  <span className="font-bold">{branch.customer_id}</span>
                  {copiedKey === `cust_${branch.user_id}` ? (
                    <Check size={11} className="text-emerald-500" />
                  ) : (
                    <Copy size={11} className="text-text-muted" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onCopy(branch.referral_code, `ref_${branch.user_id}`)}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-orange-500/10 border border-orange-500/30 hover:border-orange-500/60 text-orange-600 dark:text-orange-400 cursor-pointer transition-colors"
                  title="Copy User Referral Code"
                >
                  <span className="text-[10px] uppercase font-sans font-bold opacity-80">Code</span>
                  <span className="font-black">{branch.referral_code}</span>
                  {copiedKey === `ref_${branch.user_id}` ? (
                    <Check size={11} className="text-emerald-500" />
                  ) : (
                    <Copy size={11} />
                  )}
                </button>

                {branch.parent_referral_code ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-violet-500/10 border border-violet-500/30 text-violet-600 dark:text-violet-400">
                    <span className="text-[10px] uppercase font-sans font-bold opacity-80">Parent</span>
                    <span className="font-bold">{branch.parent_referral_code}</span>
                    {branch.parent_customer_id && (
                      <span className="text-[10px] opacity-80">({branch.parent_customer_id})</span>
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-card-soft/70 border border-app-border/60 text-text-muted text-[10px] font-sans font-semibold">
                    Root Account (No Parent)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Children count, last event, inspect button */}
          <div className="flex flex-wrap items-center gap-2 lg:justify-end shrink-0">
            <div className="px-2.5 py-1.5 rounded-xl bg-card-soft/70 border border-app-border/60 text-right">
              <div className="text-[10px] uppercase font-bold tracking-wider text-text-muted">
                Referred Users
              </div>
              <div className="text-xs font-black text-text-main">
                {branch.total_children_count} total ·{' '}
                <span className="text-emerald-600 dark:text-emerald-400">
                  {branch.active_children_count} active Pro
                </span>
              </div>
            </div>

            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${lastEvent.bg} ${lastEvent.text}`}
              title={`Last logged at ${formatTimestamp(branch.last_event_at)}`}
            >
              <lastEvent.Icon size={13} />
              <span>{lastEvent.label}</span>
            </div>

            <button
              type="button"
              onClick={() => onSelectNode(branch)}
              className="px-3 py-1.5 bg-card-soft hover:bg-accent hover:text-white border border-app-border hover:border-accent rounded-xl text-xs font-bold text-text-main transition-all cursor-pointer"
            >
              Inspect
            </button>
          </div>
        </div>

        {/* Inline quick list of direct children who used this user's referral ID */}
        {branch.children.length > 0 && !isExpanded && (
          <div className="mt-3 pt-2.5 border-t border-app-border/50 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted mr-1">
              Used {branch.referral_code}:
            </span>
            {branch.children.slice(0, 6).map((child) => (
              <span
                key={child.user_id}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold ${
                  child.referral_status === 'ACTIVE'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                    : child.referral_status === 'CANCELED'
                    ? 'bg-orange-500/10 border-orange-500/30 text-orange-600 dark:text-orange-400'
                    : child.referral_status === 'PAYMENT_FAILED'
                    ? 'bg-red-500/10 border-red-500/30 text-red-500'
                    : 'bg-card-soft border-app-border text-text-muted'
                }`}
              >
                <span>{child.customer_id}</span>
                <span className="font-sans font-semibold opacity-80">
                  ({child.display_name || child.email_masked})
                </span>
              </span>
            ))}
            {branch.children.length > 6 && (
              <span className="text-[10px] font-bold text-text-muted">
                +{branch.children.length - 6} more
              </span>
            )}
          </div>
        )}
      </div>

      {/* Recursive child branches */}
      {hasChildBranches && isExpanded && (
        <div className="space-y-2">
          {branch.child_branches.map((childBranch) => (
            <TreeBranchNodeCard
              key={childBranch.user_id}
              branch={childBranch}
              depth={depth + 1}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onSelectNode={onSelectNode}
              onCopy={onCopy}
              copiedKey={copiedKey}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const AdminReferralTreePanel: React.FC<AdminReferralTreePanelProps> = ({
  onToast,
  onError
}) => {
  const [snapshot, setSnapshot] = useState<AdminReferralTreeSnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [eventFilter, setEventFilter] = useState<TreeLifecycleEventType | 'ALL'>('ALL');
  const [viewMode, setViewMode] = useState<'tree' | 'ledger'>('tree');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [selectedNode, setSelectedNode] = useState<ReferralTreeNode | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadTreeSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const data = await ReferralService.getAdminReferralTree({
        q: debouncedQuery || undefined,
        eventType: eventFilter,
        limit: 300
      });
      setSnapshot(data);
      // Auto-expand root branches that have referred children so the tree structure is immediately visible
      setExpandedIds((prev) => {
        if (prev.size > 0) return prev;
        const next = new Set<string>();
        const collectWithChildren = (branches: NestedTreeBranch[]) => {
          for (const b of branches) {
            if (b.child_branches && b.child_branches.length > 0) {
              next.add(b.user_id);
              collectWithChildren(b.child_branches);
            }
          }
        };
        collectWithChildren(data.roots || []);
        return next;
      });
    } catch (err: any) {
      onError(err?.message || 'Failed to load referral genealogy tree from parent database.');
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, eventFilter, onError]);

  useEffect(() => {
    void loadTreeSnapshot();
  }, [loadTreeSnapshot]);

  const handleToggleExpand = (userId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const handleExpandAll = () => {
    if (!snapshot) return;
    const all = new Set<string>();
    for (const node of snapshot.nodes) {
      if (node.total_children_count > 0) all.add(node.user_id);
    }
    setExpandedIds(all);
  };

  const handleCollapseAll = () => {
    setExpandedIds(new Set());
  };

  const handleCopy = (value: string, key: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const selectedNodeEvents = useMemo(() => {
    if (!selectedNode || !snapshot) return [];
    return snapshot.events.filter(
      (ev) =>
        ev.user_id === selectedNode.user_id ||
        ev.parent_user_id === selectedNode.user_id
    );
  }, [selectedNode, snapshot]);

  const handleExportCsv = () => {
    if (!snapshot) return;
    const isLedger = viewMode === 'ledger';
    let rows: string[][] = [];
    let filename = '';

    if (isLedger) {
      filename = `talkybean-referral-lifecycle-events-${new Date().toISOString().slice(0, 10)}.csv`;
      rows = [
        [
          'Event ID',
          'Timestamp',
          'Event Type',
          'Customer ID',
          'Provider Customer ID',
          'User Email',
          'User Display Name',
          'User Referral Code',
          'Parent Customer ID',
          'Parent Referral Code',
          'Children Customer IDs',
          'Children Referral Codes',
          'Active Children Count',
          'Subscription Status',
          'Provider',
          'Plan ID',
          'Amount',
          'Currency',
          'Parent Discount Before %',
          'Parent Discount After %',
          'User Discount %',
          'Notes'
        ],
        ...snapshot.events.map((ev) => [
          ev.id,
          new Date(ev.timestamp).toISOString(),
          ev.event_type,
          ev.customer_id,
          ev.provider_customer_id || '',
          ev.user_email,
          ev.user_display_name,
          ev.user_referral_code,
          ev.parent_customer_id || '',
          ev.parent_referral_code || '',
          ev.children_customer_ids.join(' | '),
          ev.children_referral_codes.join(' | '),
          String(ev.active_children_count),
          ev.subscription_status,
          ev.provider,
          ev.plan_id || '',
          ev.amount !== null ? String(ev.amount) : '',
          ev.currency,
          ev.parent_discount_before_pct !== null ? String(ev.parent_discount_before_pct) : '',
          ev.parent_discount_after_pct !== null ? String(ev.parent_discount_after_pct) : '',
          String(ev.user_discount_pct),
          ev.notes
        ])
      ];
    } else {
      filename = `talkybean-referral-tree-nodes-${new Date().toISOString().slice(0, 10)}.csv`;
      rows = [
        [
          'Customer ID',
          'Provider Customer ID',
          'Firebase UID',
          'Display Name',
          'Email',
          'Referral Code',
          'Parent Customer ID',
          'Parent Referral Code',
          'Tree Depth',
          'Subscription Status',
          'Provider',
          'Effective Discount %',
          'Total Referred Children',
          'Active Pro Children',
          'Referred Children (Customer IDs)',
          'Last Event',
          'Last Event Time'
        ],
        ...snapshot.nodes.map((n) => [
          n.customer_id,
          n.provider_customer_id || '',
          n.user_id,
          n.display_name,
          n.email,
          n.referral_code,
          n.parent_customer_id || '',
          n.parent_referral_code || '',
          String(n.tree_depth),
          n.subscription_status,
          n.provider,
          String(n.effective_discount_pct),
          String(n.total_children_count),
          String(n.active_children_count),
          n.children.map((c) => `${c.customer_id} (${c.referral_status})`).join(' | '),
          n.last_event_type,
          new Date(n.last_event_at).toISOString()
        ])
      ];
    }

    const csvText = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onToast(`Exported ${rows.length - 1} records to ${filename}`);
  };

  const summary = snapshot?.summary;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-card-bg border border-app-border rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wider">
              <ShieldCheck size={13} />
              <span>Parent Database · Server-Authoritative Ledger</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-text-main flex items-center gap-2">
              <GitBranch size={19} className="text-accent" />
              <span>Referral Genealogy Tree &amp; Payment Lifecycle Ledger</span>
            </h2>
            <p className="text-xs text-text-muted max-w-2xl leading-relaxed">
              Every registration, referral link, checkout start, Pro activation, cancellation, and payment decline is logged atomically with immutable Customer IDs, parent referral IDs, and referred child branches.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!snapshot || loading}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-card-soft hover:bg-accent hover:text-white border border-app-border hover:border-accent rounded-xl text-xs font-bold text-text-main transition-all cursor-pointer disabled:opacity-40"
            >
              <Download size={14} />
              <span>Export {viewMode === 'ledger' ? 'Events' : 'Tree'} CSV</span>
            </button>

            <button
              type="button"
              onClick={() => void loadTreeSnapshot()}
              disabled={loading}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-card-bg hover:bg-card-soft border border-app-border rounded-xl text-xs font-bold text-text-main transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-accent' : ''} />
              <span>Sync Ledger</span>
            </button>
          </div>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
          <div className="p-3.5 rounded-2xl bg-card-soft/60 border border-app-border/60">
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Users size={12} className="text-accent" />
              <span>Customers</span>
            </div>
            <div className="text-2xl font-black text-text-main mt-1">
              {summary?.totalNodes ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-violet-500/5 border border-violet-500/25">
            <div className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400 flex items-center gap-1.5">
              <Link2 size={12} />
              <span>Referred</span>
            </div>
            <div className="text-2xl font-black text-text-main mt-1">
              {summary?.referredNodesCount ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/25">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <Award size={12} />
              <span>Active Pro</span>
            </div>
            <div className="text-2xl font-black text-text-main mt-1">
              {summary?.activeProNodesCount ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-orange-500/5 border border-orange-500/25">
            <div className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
              <XCircle size={12} />
              <span>Cancelled</span>
            </div>
            <div className="text-2xl font-black text-text-main mt-1">
              {summary?.canceledNodesCount ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-red-500/5 border border-red-500/25">
            <div className="text-[10px] font-bold uppercase tracking-wider text-red-500 flex items-center gap-1.5">
              <AlertOctagon size={12} />
              <span>Declined</span>
            </div>
            <div className="text-2xl font-black text-text-main mt-1">
              {summary?.declinedNodesCount ?? 0}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-card-soft/60 border border-app-border/60">
            <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
              <Clock size={12} className="text-sky-500" />
              <span>Audit Events</span>
            </div>
            <div className="text-2xl font-black text-text-main mt-1">
              {summary?.totalEventsLogged ?? 0}
            </div>
          </div>
        </div>
      </div>

      {/* Controls: View Switcher, Search, Event Filters */}
      <div className="bg-card-bg border border-app-border rounded-3xl p-5 space-y-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* View Mode Toggle */}
          <div className="inline-flex items-center gap-1.5 p-1 bg-card-soft border border-app-border rounded-2xl self-start">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-accent text-white shadow-sm'
                  : 'text-text-muted hover:text-text-main'
              }`}
            >
              <Network size={14} />
              <span>Branch Tree ({snapshot?.nodes.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ledger')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                viewMode === 'ledger'
                  ? 'bg-accent text-white shadow-sm'
                  : 'text-text-muted hover:text-text-main'
              }`}
            >
              <ListFilter size={14} />
              <span>Lifecycle Audit Log ({snapshot?.events.length ?? 0})</span>
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-96">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Customer ID, Referral Code (TB-...), email, or UID..."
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

        {/* Sub-toolbar: Expand/Collapse for Tree OR Event Type Filter for Ledger */}
        {viewMode === 'tree' ? (
          <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-app-border/40">
            <p className="text-[11px] text-text-muted">
              Showing <strong className="text-text-main">{snapshot?.roots.length ?? 0}</strong> root branches across{' '}
              <strong className="text-text-main">{snapshot?.nodes.length ?? 0}</strong> tracked customers.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExpandAll}
                className="px-2.5 py-1 bg-card-soft hover:bg-card-bg border border-app-border rounded-lg text-[11px] font-bold text-text-main cursor-pointer"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={handleCollapseAll}
                className="px-2.5 py-1 bg-card-soft hover:bg-card-bg border border-app-border rounded-lg text-[11px] font-bold text-text-muted hover:text-text-main cursor-pointer"
              >
                Collapse All
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto pt-1 border-t border-app-border/40 pb-1">
            {EVENT_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setEventFilter(opt.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  eventFilter === opt.value
                    ? 'bg-accent text-white shadow-sm'
                    : 'bg-card-soft text-text-muted hover:text-text-main'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* Main Content Area */}
        {loading ? (
          <div className="py-16 text-center space-y-3">
            <RefreshCw size={26} className="animate-spin text-accent mx-auto" />
            <p className="text-xs text-text-muted font-bold">
              Loading referral genealogy tree &amp; lifecycle ledger...
            </p>
          </div>
        ) : viewMode === 'tree' ? (
          !snapshot || snapshot.roots.length === 0 ? (
            <div className="py-14 text-center bg-card-soft/30 rounded-2xl border border-app-border/40 space-y-2">
              <GitBranch size={30} className="text-text-muted mx-auto opacity-40" />
              <p className="text-xs font-bold text-text-main">No referral tree branches found</p>
              <p className="text-[11px] text-text-muted max-w-md mx-auto">
                {debouncedQuery
                  ? `No customer node matched "${debouncedQuery}".`
                  : 'As users register, link referral codes, or start/cancel payments, their branches will automatically appear here.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {snapshot.roots.map((rootBranch) => (
                <TreeBranchNodeCard
                  key={rootBranch.user_id}
                  branch={rootBranch}
                  depth={0}
                  expandedIds={expandedIds}
                  onToggleExpand={handleToggleExpand}
                  onSelectNode={setSelectedNode}
                  onCopy={handleCopy}
                  copiedKey={copiedKey}
                />
              ))}
            </div>
          )
        ) : !snapshot || snapshot.events.length === 0 ? (
          <div className="py-14 text-center bg-card-soft/30 rounded-2xl border border-app-border/40 space-y-2">
            <Clock size={30} className="text-text-muted mx-auto opacity-40" />
            <p className="text-xs font-bold text-text-main">No lifecycle events recorded yet</p>
            <p className="text-[11px] text-text-muted max-w-md mx-auto">
              Try switching the event filter to &ldquo;All Events&rdquo; or clearing your search query.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-app-border/60 rounded-2xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-card-soft/80 border-b border-app-border/60 text-[10px] uppercase font-black tracking-wider text-text-muted">
                  <th className="py-3 px-3.5">Timestamp</th>
                  <th className="py-3 px-3.5">Lifecycle Event</th>
                  <th className="py-3 px-3.5">Customer &amp; Referral Code</th>
                  <th className="py-3 px-3.5">Parent (Discount Benefactor)</th>
                  <th className="py-3 px-3.5">Referred Children</th>
                  <th className="py-3 px-3.5">Provider / Amount</th>
                  <th className="py-3 px-3.5">Parent Discount Shift</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-app-border/40">
                {snapshot.events.map((ev: ReferralTreeEvent) => {
                  const badge = getEventBadge(ev.event_type);
                  return (
                    <tr key={ev.id} className="hover:bg-card-soft/40 transition-colors align-top">
                      <td className="py-3 px-3.5 font-mono text-[11px] text-text-muted whitespace-nowrap">
                        {formatTimestamp(ev.timestamp)}
                      </td>

                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-black uppercase tracking-wider ${badge.bg} ${badge.text}`}
                        >
                          <badge.Icon size={12} />
                          <span>{badge.label}</span>
                        </span>
                        {ev.notes && (
                          <div className="text-[10px] text-text-muted mt-1 max-w-[220px] whitespace-normal leading-snug">
                            {ev.notes}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3.5">
                        <div className="font-bold text-text-main">{ev.user_display_name || 'Learner'}</div>
                        <div className="text-[10px] text-text-muted truncate max-w-[190px]">{ev.user_email}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 font-mono text-[10px]">
                          <span className="px-1.5 py-0.5 rounded bg-card-soft border border-app-border font-bold text-text-main">
                            {ev.customer_id}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-orange-500/10 border border-orange-500/30 text-orange-600 dark:text-orange-400 font-bold">
                            {ev.user_referral_code}
                          </span>
                        </div>
                        {ev.provider_customer_id && (
                          <div className="text-[10px] font-mono text-text-muted mt-0.5">
                            Gateway ID: {ev.provider_customer_id}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3.5 font-mono text-[11px]">
                        {ev.parent_referral_code ? (
                          <div className="space-y-0.5">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-violet-500/10 border border-violet-500/30 text-violet-600 dark:text-violet-400 font-bold">
                              {ev.parent_referral_code}
                            </span>
                            {ev.parent_customer_id && (
                              <div className="text-[10px] text-text-muted">{ev.parent_customer_id}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-text-muted font-sans text-[11px]">Root (None)</span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 font-mono text-[10px]">
                        {ev.children_customer_ids.length > 0 ? (
                          <div className="space-y-1 max-w-[180px]">
                            <div className="font-sans font-bold text-text-main">
                              {ev.children_customer_ids.length} total ({ev.active_children_count} active)
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {ev.children_customer_ids.slice(0, 4).map((cid) => (
                                <span
                                  key={cid}
                                  className="px-1.5 py-0.5 rounded bg-card-soft border border-app-border text-text-muted"
                                >
                                  {cid}
                                </span>
                              ))}
                              {ev.children_customer_ids.length > 4 && (
                                <span className="text-text-muted">+{ev.children_customer_ids.length - 4}</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-text-muted font-sans text-[11px]">None</span>
                        )}
                      </td>

                      <td className="py-3 px-3.5 font-mono text-[11px] whitespace-nowrap">
                        <div className="font-bold text-text-main">{ev.provider}</div>
                        {ev.amount !== null ? (
                          <div className="text-[10px] text-text-muted">
                            {ev.currency} {ev.amount} {ev.plan_id ? `· ${ev.plan_id}` : ''}
                          </div>
                        ) : (
                          <div className="text-[10px] text-text-muted">{ev.plan_id || '—'}</div>
                        )}
                      </td>

                      <td className="py-3 px-3.5 font-mono text-[11px] whitespace-nowrap">
                        {ev.parent_discount_before_pct !== null && ev.parent_discount_after_pct !== null ? (
                          <span
                            className={`font-black ${
                              ev.parent_discount_after_pct > ev.parent_discount_before_pct
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : ev.parent_discount_after_pct < ev.parent_discount_before_pct
                                ? 'text-red-500'
                                : 'text-text-muted'
                            }`}
                          >
                            {ev.parent_discount_before_pct}% → {ev.parent_discount_after_pct}%
                          </span>
                        ) : (
                          <span className="text-text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Node Inspector Modal */}
      {selectedNode && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedNode(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-card-bg border border-app-border rounded-3xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col shadow-2xl"
          >
            <div className="p-5 border-b border-app-border/60 bg-card-soft/40 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-accent">
                  Referral Tree Node Record
                </div>
                <h3 className="text-base font-black text-text-main truncate">
                  {selectedNode.display_name || 'TalkyBean Learner'} ({selectedNode.customer_id})
                </h3>
                <p className="text-xs text-text-muted truncate">{selectedNode.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNode(null)}
                className="p-2 text-text-muted hover:text-text-main hover:bg-card-soft rounded-xl cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {/* Identity & Lineage Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-card-soft/50 border border-app-border/60 space-y-1">
                  <div className="text-[10px] uppercase font-bold text-text-muted">Customer ID</div>
                  <div className="font-mono font-black text-text-main">{selectedNode.customer_id}</div>
                  {selectedNode.provider_customer_id && (
                    <div className="text-[10px] font-mono text-text-muted">
                      Gateway: {selectedNode.provider_customer_id}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-card-soft/50 border border-app-border/60 space-y-1">
                  <div className="text-[10px] uppercase font-bold text-text-muted">Unique Referral ID</div>
                  <div className="font-mono font-black text-orange-600 dark:text-orange-400">
                    {selectedNode.referral_code}
                  </div>
                  <div className="text-[10px] text-text-muted">
                    Effective Discount: <strong className="text-text-main">{selectedNode.effective_discount_pct}%</strong>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-card-soft/50 border border-app-border/60 space-y-1">
                  <div className="text-[10px] uppercase font-bold text-text-muted">Parent Benefactor</div>
                  {selectedNode.parent_referral_code ? (
                    <>
                      <div className="font-mono font-black text-violet-600 dark:text-violet-400">
                        {selectedNode.parent_referral_code}
                      </div>
                      <div className="text-[10px] font-mono text-text-muted">
                        Customer: {selectedNode.parent_customer_id || 'N/A'}
                      </div>
                    </>
                  ) : (
                    <div className="text-text-muted font-semibold">Root Account (No Parent)</div>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-card-soft/50 border border-app-border/60 space-y-1">
                  <div className="text-[10px] uppercase font-bold text-text-muted">Subscription &amp; Provider</div>
                  <div className="font-black text-text-main">
                    {getStatusBadgeStyle(selectedNode.subscription_status).label} · {selectedNode.provider}
                  </div>
                  <div className="text-[10px] text-text-muted">
                    Registered: {formatTimestamp(selectedNode.registered_at)}
                  </div>
                </div>
              </div>

              {/* Referred Children Table */}
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-text-main">
                  Users Who Used {selectedNode.referral_code} ({selectedNode.children.length})
                </h4>
                {selectedNode.children.length === 0 ? (
                  <p className="text-xs text-text-muted p-3 rounded-xl bg-card-soft/40 border border-app-border/50">
                    No users have registered with this referral ID yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedNode.children.map((child) => (
                      <div
                        key={child.user_id}
                        className="p-3 rounded-xl bg-card-soft/40 border border-app-border/60 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-bold text-text-main">
                            {child.display_name || 'Learner'}{' '}
                            <span className="font-mono text-[11px] text-text-muted">({child.customer_id})</span>
                          </div>
                          <div className="text-[10px] font-mono text-text-muted">
                            {child.email_masked} · Code: {child.referral_code}
                          </div>
                        </div>
                        <div className="text-right">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              child.referral_status === 'ACTIVE'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : child.referral_status === 'CANCELED'
                                ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
                                : child.referral_status === 'PAYMENT_FAILED'
                                ? 'bg-red-500/15 text-red-500'
                                : 'bg-card-soft text-text-muted'
                            }`}
                          >
                            {child.referral_status}
                          </span>
                          <div className="text-[10px] text-text-muted mt-0.5">
                            +{child.discount_contribution_pct}% discount
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Chronological History for this Node */}
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-text-main">
                  Logged Lifecycle Events ({selectedNodeEvents.length})
                </h4>
                {selectedNodeEvents.length === 0 ? (
                  <p className="text-xs text-text-muted">No matching events in current filter window.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedNodeEvents.slice(0, 25).map((ev) => {
                      const badge = getEventBadge(ev.event_type);
                      return (
                        <div
                          key={ev.id}
                          className="p-3 rounded-xl bg-card-soft/30 border border-app-border/50 flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="space-y-0.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-black uppercase ${badge.bg} ${badge.text}`}
                            >
                              <badge.Icon size={11} />
                              <span>{badge.label}</span>
                            </span>
                            <div className="text-[11px] text-text-main font-medium">{ev.notes}</div>
                          </div>
                          <div className="text-[10px] font-mono text-text-muted whitespace-nowrap">
                            {formatTimestamp(ev.timestamp)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
