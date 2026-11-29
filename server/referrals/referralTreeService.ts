import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Firestore as AdminFirestore } from "firebase-admin/firestore";
import type { BillingProvider } from "./providerSync";
import { RUNTIME_CONFIG } from "../config/runtimeConfig";

export type TreeLifecycleEventType =
  | "USER_REGISTERED"
  | "REFERRAL_LINKED"
  | "PAYMENT_STARTED"
  | "PAYMENT_ACTIVATED"
  | "SUBSCRIPTION_CANCELED"
  | "PAYMENT_DECLINED";

export type TreeSubscriptionStatus =
  | "ACTIVE"
  | "TRIAL"
  | "PENDING_PAYMENT"
  | "CANCELED"
  | "PAYMENT_DECLINED"
  | "INACTIVE";

export interface TreeChildSummary {
  user_id: string;
  customer_id: string;
  display_name: string;
  email_masked: string;
  referral_code: string;
  referral_status: "PENDING_PAYMENT" | "ACTIVE" | "CANCELED" | "PAYMENT_FAILED";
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
  provider: BillingProvider | "NONE";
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
  provider: BillingProvider | "NONE";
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

interface LocalTreeStoreState {
  nodes: Record<string, ReferralTreeNode>;
  events: ReferralTreeEvent[];
  eventKeys: Record<string, string>; // idempotencyKey -> eventId
}

/**
 * Generates a deterministic, immutable TalkyBean Customer ID from Firebase UID.
 * Matches existing `CUST-<8 uppercase chars>` format used across support & compliance logs.
 */
export function buildDeterministicCustomerId(userId: string): string {
  const cleaned = String(userId || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
  if (cleaned.length >= 8) {
    return `CUST-${cleaned.slice(0, 8)}`;
  }
  const hash = crypto
    .createHash("sha256")
    .update(String(userId || "unknown"))
    .digest("hex")
    .toUpperCase();
  return `CUST-${(cleaned + hash).slice(0, 8)}`;
}

function maskEmailAddress(email: string): string {
  const parts = String(email || "").split("@");
  if (parts.length !== 2) return "TalkyBean User";
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

function isFirestoreUnavailable(err: any): boolean {
  const msg = String(err?.message || err || "");
  return (
    err?.code === 7 ||
    err?.code === 16 ||
    err?.code === "PERMISSION_DENIED" ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("Could not load the default credentials") ||
    msg.includes("UNAUTHENTICATED") ||
    msg.includes("Unable to detect a Project Id")
  );
}

/**
 * Foolproof, server-authoritative Referral Genealogy Tree & Payment Lifecycle Ledger.
 *
 * Persists every user's tree branch (`referral_tree_nodes`) and immutable lifecycle log
 * (`referral_tree_events`) in Firestore (with mutex-serialized local ACID fallback).
 */
export class ReferralTreeLedgerService {
  private readonly adminDb: AdminFirestore | null;
  private readonly persistFilePath: string | null;
  private firestoreAvailable: boolean;
  private localTxQueue: Promise<unknown> = Promise.resolve();
  private localState: LocalTreeStoreState = {
    nodes: {},
    events: [],
    eventKeys: {}
  };

  constructor(params: {
    adminDb: AdminFirestore | null;
    persistFilePath?: string | null;
  }) {
    this.adminDb = params.adminDb;
    this.firestoreAvailable = Boolean(params.adminDb);
    const configuredPath =
      params.persistFilePath !== undefined
        ? params.persistFilePath
        : RUNTIME_CONFIG.tempStoragePaths.referralTree;

    this.persistFilePath =
      configuredPath && configuredPath.toLowerCase() !== "memory"
        ? path.resolve(configuredPath)
        : null;

    this.loadLocalState();
  }

  private loadLocalState(): void {
    if (!this.persistFilePath) return;
    try {
      if (fs.existsSync(this.persistFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.persistFilePath, "utf-8"));
        if (parsed && typeof parsed === "object") {
          this.localState = {
            nodes: parsed.nodes || {},
            events: Array.isArray(parsed.events) ? parsed.events : [],
            eventKeys: parsed.eventKeys || {}
          };
        }
      }
    } catch (err: any) {
      console.warn("[ReferralTreeLedger] Local hydration notice:", err?.message || err);
    }
  }

  private saveLocalState(): void {
    if (!this.persistFilePath) return;
    try {
      const dir = path.dirname(this.persistFilePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmp = `${this.persistFilePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.localState), "utf-8");
      fs.renameSync(tmp, this.persistFilePath);
    } catch (err: any) {
      console.warn("[ReferralTreeLedger] Local snapshot write notice:", err?.message || err);
    }
  }

  private async runLocalTx<T>(fn: (state: LocalTreeStoreState) => T | Promise<T>): Promise<T> {
    const next = this.localTxQueue.then(async () => {
      const snapshot: LocalTreeStoreState = JSON.parse(JSON.stringify(this.localState));
      const result = await fn(snapshot);
      this.localState = snapshot;
      this.saveLocalState();
      return result;
    });
    this.localTxQueue = next.catch(() => undefined);
    return next;
  }

  /**
   * Returns true if `candidateDescendantId` already appears as an ancestor of `userId`,
   * preventing multi-hop referral tree loops (e.g., A -> B -> C -> A).
   */
  public async wouldCreateCycle(referrerId: string, referredUserId: string): Promise<boolean> {
    if (referrerId === referredUserId) return true;

    const visited = new Set<string>([referredUserId]);
    let cursor: string | null = referrerId;
    let hops = 0;

    while (cursor && hops < 25) {
      if (visited.has(cursor)) return true;
      visited.add(cursor);
      const node = await this.getNode(cursor);
      cursor = node?.parent_user_id || null;
      hops++;
    }
    return false;
  }

  public async getNode(userId: string): Promise<ReferralTreeNode | null> {
    if (!userId) return null;
    if (this.firestoreAvailable && this.adminDb) {
      try {
        const snap = await this.adminDb.collection("referral_tree_nodes").doc(userId).get();
        if (snap.exists) {
          return snap.data() as ReferralTreeNode;
        }
      } catch (err: any) {
        if (isFirestoreUnavailable(err)) {
          this.firestoreAvailable = false;
        } else {
          console.warn("[ReferralTreeLedger] getNode error:", err?.message || err);
        }
      }
    }
    return this.localState.nodes[userId] || null;
  }

  /**
   * Atomically synchronizes a user's node, links/updates their parent branch node,
   * and appends an immutable lifecycle event into `referral_tree_events`.
   */
  public async recordLifecycleEvent(params: {
    eventType: TreeLifecycleEventType;
    idempotencyKey?: string | null;
    userId: string;
    customerId?: string | null;
    providerCustomerId?: string | null;
    email?: string;
    displayName?: string;
    referralCode: string;
    parentUserId?: string | null;
    parentCustomerId?: string | null;
    parentReferralCode?: string | null;
    parentEmail?: string;
    parentDisplayName?: string;
    subscriptionStatus: TreeSubscriptionStatus;
    referralStatusForParent?: "PENDING_PAYMENT" | "ACTIVE" | "CANCELED" | "PAYMENT_FAILED";
    provider?: BillingProvider | "NONE";
    providerEventId?: string | null;
    planId?: string | null;
    amount?: number | null;
    currency?: string;
    baseDiscountPct?: number;
    effectiveDiscountPct?: number;
    parentDiscountBeforePct?: number | null;
    parentDiscountAfterPct?: number | null;
    notes?: string;
  }): Promise<{ node: ReferralTreeNode; event: ReferralTreeEvent | null; duplicate: boolean }> {
    const now = Date.now();
    const customerId = params.customerId || buildDeterministicCustomerId(params.userId);
    const parentCustomerId =
      params.parentUserId
        ? params.parentCustomerId || buildDeterministicCustomerId(params.parentUserId)
        : null;
    const provider: BillingProvider | "NONE" = params.provider || "NONE";
    const eventDocId = params.idempotencyKey
      ? `evt_${crypto.createHash("sha256").update(params.idempotencyKey).digest("hex").slice(0, 32)}`
      : `evt_${now}_${crypto.randomBytes(6).toString("hex")}`;

    const buildUpdatedNodeAndEvent = (
      existingNode: ReferralTreeNode | null,
      existingParentNode: ReferralTreeNode | null,
      alreadyLoggedEvent: boolean
    ): {
      updatedNode: ReferralTreeNode;
      updatedParentNode: ReferralTreeNode | null;
      eventRecord: ReferralTreeEvent | null;
    } => {
      const resolvedParentId =
        params.parentUserId !== undefined
          ? params.parentUserId
          : existingNode?.parent_user_id ?? null;
      const resolvedParentCustomerId = resolvedParentId
        ? parentCustomerId ||
          existingParentNode?.customer_id ||
          existingNode?.parent_customer_id ||
          buildDeterministicCustomerId(resolvedParentId)
        : null;
      const resolvedParentReferralCode = resolvedParentId
        ? params.parentReferralCode ||
          existingParentNode?.referral_code ||
          existingNode?.parent_referral_code ||
          null
        : null;

      // Compute safe cycle-free ancestry chain from parent node
      const parentAncestors = existingParentNode?.ancestor_user_ids || [];
      const ancestorUserIds = resolvedParentId
        ? Array.from(new Set([...parentAncestors, resolvedParentId]))
            .filter((id) => id !== params.userId)
            .slice(0, 20)
        : existingNode?.ancestor_user_ids || [];

      const existingChildren = Array.isArray(existingNode?.children) ? existingNode.children : [];
      const activeChildrenCount = existingChildren.filter((c) => c.referral_status === "ACTIVE").length;

      const updatedNode: ReferralTreeNode = {
        user_id: params.userId,
        customer_id: existingNode?.customer_id || customerId,
        provider_customer_id:
          params.providerCustomerId ?? existingNode?.provider_customer_id ?? null,
        email: params.email || existingNode?.email || "",
        display_name: params.displayName || existingNode?.display_name || "TalkyBean Learner",
        referral_code: params.referralCode || existingNode?.referral_code || "",
        parent_user_id: resolvedParentId,
        parent_customer_id: resolvedParentCustomerId,
        parent_referral_code: resolvedParentReferralCode,
        ancestor_user_ids: ancestorUserIds,
        tree_depth: ancestorUserIds.length,
        subscription_status: params.subscriptionStatus,
        provider: provider !== "NONE" ? provider : existingNode?.provider || "NONE",
        base_discount_pct:
          params.baseDiscountPct !== undefined
            ? params.baseDiscountPct
            : existingNode?.base_discount_pct ?? 0,
        effective_discount_pct:
          params.effectiveDiscountPct !== undefined
            ? params.effectiveDiscountPct
            : existingNode?.effective_discount_pct ?? 0,
        children: existingChildren,
        total_children_count: existingChildren.length,
        active_children_count: activeChildrenCount,
        registered_at: existingNode?.registered_at || now,
        last_event_type: params.eventType,
        last_event_at: now,
        updated_at: now
      };

      // Synchronize parent node's `children` branch array if this user has a parent referrer
      let updatedParentNode: ReferralTreeNode | null = null;
      if (resolvedParentId) {
        const baseParent: ReferralTreeNode = existingParentNode || {
          user_id: resolvedParentId,
          customer_id: resolvedParentCustomerId || buildDeterministicCustomerId(resolvedParentId),
          provider_customer_id: null,
          email: params.parentEmail || "",
          display_name: params.parentDisplayName || "TalkyBean Parent",
          referral_code: resolvedParentReferralCode || "",
          parent_user_id: null,
          parent_customer_id: null,
          parent_referral_code: null,
          ancestor_user_ids: [],
          tree_depth: 0,
          subscription_status: "INACTIVE",
          provider: "NONE",
          base_discount_pct: 0,
          effective_discount_pct: params.parentDiscountAfterPct ?? 0,
          children: [],
          total_children_count: 0,
          active_children_count: 0,
          registered_at: now,
          last_event_type: "USER_REGISTERED",
          last_event_at: now,
          updated_at: now
        };

        const derivedRefStatus: TreeChildSummary["referral_status"] =
          params.referralStatusForParent ||
          (params.subscriptionStatus === "ACTIVE"
            ? "ACTIVE"
            : params.subscriptionStatus === "PAYMENT_DECLINED"
            ? "PAYMENT_FAILED"
            : params.subscriptionStatus === "CANCELED"
            ? "CANCELED"
            : "PENDING_PAYMENT");

        const existingChildIdx = baseParent.children.findIndex(
          (c) => c.user_id === updatedNode.user_id
        );
        const childEntry: TreeChildSummary = {
          user_id: updatedNode.user_id,
          customer_id: updatedNode.customer_id,
          display_name: updatedNode.display_name,
          email_masked: maskEmailAddress(updatedNode.email),
          referral_code: updatedNode.referral_code,
          referral_status: derivedRefStatus,
          subscription_status: updatedNode.subscription_status,
          discount_contribution_pct: derivedRefStatus === "ACTIVE" ? 30 : 0,
          linked_at:
            existingChildIdx >= 0 ? baseParent.children[existingChildIdx].linked_at : now,
          updated_at: now
        };

        const nextParentChildren = [...baseParent.children];
        if (existingChildIdx >= 0) {
          nextParentChildren[existingChildIdx] = childEntry;
        } else {
          nextParentChildren.unshift(childEntry);
        }

        const nextParentActiveCount = nextParentChildren.filter(
          (c) => c.referral_status === "ACTIVE"
        ).length;

        updatedParentNode = {
          ...baseParent,
          effective_discount_pct:
            params.parentDiscountAfterPct !== undefined && params.parentDiscountAfterPct !== null
              ? params.parentDiscountAfterPct
              : baseParent.effective_discount_pct,
          children: nextParentChildren.slice(0, 200),
          total_children_count: nextParentChildren.length,
          active_children_count: nextParentActiveCount,
          updated_at: now
        };
      }

      if (alreadyLoggedEvent) {
        return { updatedNode, updatedParentNode, eventRecord: null };
      }

      const eventRecord: ReferralTreeEvent = {
        id: eventDocId,
        event_type: params.eventType,
        timestamp: now,
        user_id: updatedNode.user_id,
        customer_id: updatedNode.customer_id,
        provider_customer_id: updatedNode.provider_customer_id,
        user_email: updatedNode.email,
        user_display_name: updatedNode.display_name,
        user_referral_code: updatedNode.referral_code,
        parent_user_id: updatedNode.parent_user_id,
        parent_customer_id: updatedNode.parent_customer_id,
        parent_referral_code: updatedNode.parent_referral_code,
        children_customer_ids: updatedNode.children.map((c) => c.customer_id).slice(0, 50),
        children_referral_codes: updatedNode.children
          .map((c) => c.referral_code)
          .filter(Boolean)
          .slice(0, 50),
        active_children_count: updatedNode.active_children_count,
        subscription_status: updatedNode.subscription_status,
        provider: updatedNode.provider,
        provider_event_id: params.providerEventId ?? null,
        plan_id: params.planId ?? null,
        amount: params.amount ?? null,
        currency: params.currency || "INR",
        parent_discount_before_pct: params.parentDiscountBeforePct ?? null,
        parent_discount_after_pct: params.parentDiscountAfterPct ?? null,
        user_discount_pct: updatedNode.effective_discount_pct,
        notes: params.notes || ""
      };

      return { updatedNode, updatedParentNode, eventRecord };
    };

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const db = this.adminDb;
        const result = await db.runTransaction(async (tx) => {
          const nodeRef = db.collection("referral_tree_nodes").doc(params.userId);
          const eventRef = db.collection("referral_tree_events").doc(eventDocId);
          const userDocRef = db.collection("users").doc(params.userId);

          const [nodeSnap, eventSnap] = await Promise.all([
            tx.get(nodeRef),
            params.idempotencyKey ? tx.get(eventRef) : Promise.resolve(null)
          ]);

          const existingNode = nodeSnap.exists ? (nodeSnap.data() as ReferralTreeNode) : null;
          const resolvedParentId =
            params.parentUserId !== undefined
              ? params.parentUserId
              : existingNode?.parent_user_id ?? null;

          let existingParentNode: ReferralTreeNode | null = null;
          const parentNodeRef = resolvedParentId
            ? db.collection("referral_tree_nodes").doc(resolvedParentId)
            : null;
          if (parentNodeRef) {
            const parentSnap = await tx.get(parentNodeRef);
            if (parentSnap.exists) {
              existingParentNode = parentSnap.data() as ReferralTreeNode;
            }
          }

          const alreadyLogged = Boolean(eventSnap && eventSnap.exists);
          const { updatedNode, updatedParentNode, eventRecord } = buildUpdatedNodeAndEvent(
            existingNode,
            existingParentNode,
            alreadyLogged
          );

          tx.set(nodeRef, updatedNode);
          if (parentNodeRef && updatedParentNode) {
            tx.set(parentNodeRef, updatedParentNode);
          }
          if (eventRecord) {
            tx.set(eventRef, eventRecord);
          }

          // Mirror immutable customerId & parent_referral_code onto /users/{userId} for unified lookups
          tx.set(
            userDocRef,
            {
              customerId: updatedNode.customer_id,
              parent_referral_code: updatedNode.parent_referral_code,
              updatedAt: now
            },
            { merge: true }
          );

          return {
            node: updatedNode,
            event: eventRecord,
            duplicate: alreadyLogged
          };
        });

        // Also mirror into local cache so reads remain instantaneous
        await this.runLocalTx((state) => {
          state.nodes[result.node.user_id] = result.node;
          if (result.event) {
            state.events.unshift(result.event);
            if (state.events.length > 2000) state.events = state.events.slice(0, 2000);
            if (params.idempotencyKey) {
              state.eventKeys[params.idempotencyKey] = result.event.id;
            }
          }
        });

        return result;
      } catch (err: any) {
        if (isFirestoreUnavailable(err)) {
          this.firestoreAvailable = false;
        } else {
          console.error("[ReferralTreeLedger] Firestore transaction error:", err?.message || err);
        }
      }
    }

    // Mutex-serialized ACID local fallback
    return this.runLocalTx((state) => {
      const existingNode = state.nodes[params.userId] || null;
      const resolvedParentId =
        params.parentUserId !== undefined
          ? params.parentUserId
          : existingNode?.parent_user_id ?? null;
      const existingParentNode = resolvedParentId ? state.nodes[resolvedParentId] || null : null;
      const alreadyLogged = Boolean(params.idempotencyKey && state.eventKeys[params.idempotencyKey]);

      const { updatedNode, updatedParentNode, eventRecord } = buildUpdatedNodeAndEvent(
        existingNode,
        existingParentNode,
        alreadyLogged
      );

      state.nodes[updatedNode.user_id] = updatedNode;
      if (updatedParentNode) {
        state.nodes[updatedParentNode.user_id] = updatedParentNode;
      }
      if (eventRecord) {
        state.events.unshift(eventRecord);
        if (state.events.length > 2000) {
          state.events = state.events.slice(0, 2000);
        }
        if (params.idempotencyKey) {
          state.eventKeys[params.idempotencyKey] = eventRecord.id;
        }
      }

      return {
        node: updatedNode,
        event: eventRecord,
        duplicate: alreadyLogged
      };
    });
  }

  /**
   * Builds the complete hierarchical Referral Genealogy Tree & Audit Ledger for the Admin Console.
   */
  public async getAdminTreeSnapshot(filters?: {
    query?: string;
    eventType?: string;
    limitEvents?: number;
  }): Promise<AdminReferralTreeSnapshot> {
    const nodesMap = new Map<string, ReferralTreeNode>();
    let events: ReferralTreeEvent[] = [];

    // Seed with local state first
    for (const node of Object.values(this.localState.nodes)) {
      nodesMap.set(node.user_id, node);
    }
    events = [...this.localState.events];

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const [nodesSnap, eventsSnap] = await Promise.all([
          this.adminDb.collection("referral_tree_nodes").limit(1000).get(),
          this.adminDb
            .collection("referral_tree_events")
            .orderBy("timestamp", "desc")
            .limit(filters?.limitEvents || 300)
            .get()
            .catch(() => this.adminDb!.collection("referral_tree_events").limit(300).get())
        ]);

        nodesSnap.forEach((doc) => {
          const data = doc.data() as ReferralTreeNode;
          if (data?.user_id) {
            nodesMap.set(data.user_id, data);
          }
        });

        const firestoreEvents: ReferralTreeEvent[] = [];
        eventsSnap.forEach((doc) => {
          const data = doc.data() as ReferralTreeEvent;
          if (data?.id) {
            firestoreEvents.push(data);
          }
        });

        if (firestoreEvents.length > 0) {
          const byId = new Map<string, ReferralTreeEvent>();
          for (const e of [...firestoreEvents, ...events]) {
            byId.set(e.id, e);
          }
          events = Array.from(byId.values());
        }
      } catch (err: any) {
        if (isFirestoreUnavailable(err)) {
          this.firestoreAvailable = false;
        } else {
          console.warn("[ReferralTreeLedger] Admin snapshot read notice:", err?.message || err);
        }
      }
    }

    const allNodes = Array.from(nodesMap.values()).sort(
      (a, b) => (b.updated_at || 0) - (a.updated_at || 0)
    );
    events.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    // Filter events if requested
    const q = (filters?.query || "").trim().toLowerCase();
    const eventTypeFilter = (filters?.eventType || "ALL").toUpperCase();

    const filteredEvents = events
      .filter((e) => {
        if (eventTypeFilter !== "ALL" && e.event_type !== eventTypeFilter) {
          return false;
        }
        if (!q) return true;
        return (
          e.customer_id.toLowerCase().includes(q) ||
          e.user_id.toLowerCase().includes(q) ||
          e.user_email.toLowerCase().includes(q) ||
          e.user_display_name.toLowerCase().includes(q) ||
          e.user_referral_code.toLowerCase().includes(q) ||
          (e.parent_referral_code || "").toLowerCase().includes(q) ||
          (e.parent_customer_id || "").toLowerCase().includes(q) ||
          (e.provider_customer_id || "").toLowerCase().includes(q)
        );
      })
      .slice(0, filters?.limitEvents || 250);

    // Construct recursive tree branches (parent -> children -> grandchildren)
    const branchMap = new Map<string, NestedTreeBranch>();
    for (const n of allNodes) {
      branchMap.set(n.user_id, {
        ...n,
        child_branches: []
      });
    }

    const roots: NestedTreeBranch[] = [];
    for (const branch of branchMap.values()) {
      if (
        branch.parent_user_id &&
        branch.parent_user_id !== branch.user_id &&
        branchMap.has(branch.parent_user_id)
      ) {
        branchMap.get(branch.parent_user_id)!.child_branches.push(branch);
      } else {
        roots.push(branch);
      }
    }

    // Prioritize branches that have active referrals or children at the top
    const sortBranches = (list: NestedTreeBranch[]) => {
      list.sort((a, b) => {
        const diffChildren = b.total_children_count - a.total_children_count;
        if (diffChildren !== 0) return diffChildren;
        return (b.updated_at || 0) - (a.updated_at || 0);
      });
      for (const b of list) {
        if (b.child_branches.length > 0) {
          sortBranches(b.child_branches);
        }
      }
    };
    sortBranches(roots);

    const summary = {
      totalNodes: allNodes.length,
      rootNodesCount: roots.length,
      referredNodesCount: allNodes.filter((n) => Boolean(n.parent_user_id)).length,
      activeProNodesCount: allNodes.filter((n) => n.subscription_status === "ACTIVE").length,
      canceledNodesCount: allNodes.filter((n) => n.subscription_status === "CANCELED").length,
      declinedNodesCount: allNodes.filter((n) => n.subscription_status === "PAYMENT_DECLINED").length,
      totalEventsLogged: events.length
    };

    return {
      summary,
      roots,
      nodes: allNodes,
      events: filteredEvents
    };
  }
}
