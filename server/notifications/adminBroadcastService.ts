import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Firestore as AdminFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import type { ReferralBillingEngine } from "../referrals/referralService";

export type BroadcastAudience =
  | "preferred_user"
  | "trial_users"
  | "pro_users"
  | "all_users";

export interface IncomingAttachmentPayload {
  name: string;
  mimeType: string;
  base64Data: string; // raw base64 or data URL
}

export interface StoredAttachmentMeta {
  id: string;
  broadcastId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  diskFilename: string;
  recipientUserIds: string[];
  createdAt: number;
}

export interface PublicAttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export interface AdminBroadcastRecord {
  id: string;
  audience: BroadcastAudience;
  audienceLabel: string;
  title: string;
  message: string;
  senderEmail: string;
  recipientCount: number;
  recipientIds: string[];
  pushSentCount: number;
  pushFailedCount: number;
  attachments: PublicAttachmentMeta[];
  createdAt: number;
}

export interface ResolvedAudienceUser {
  uid: string;
  email: string;
  displayName: string;
  segment: "pro" | "trial" | "free";
}

interface LocalBroadcastSnapshot {
  broadcasts: AdminBroadcastRecord[];
  attachments: Record<string, StoredAttachmentMeta>;
  pushTokens: Record<string, Array<{ token: string; platform: string; updatedAt: number }>>;
}

const ALLOWED_MIME_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "application/pdf": ".pdf",
  "text/plain": ".txt"
};

const MAX_ATTACHMENTS_PER_MESSAGE = 3;
const MAX_ATTACHMENT_BYTES = 2.5 * 1024 * 1024; // 2.5 MB per file

function sanitizeFilename(raw: string, extFallback: string): string {
  const base = path.basename(String(raw || "attachment")).replace(/[^a-zA-Z0-9._ -]/g, "_").trim();
  const clipped = (base || `attachment${extFallback}`).slice(0, 96);
  return clipped.includes(".") ? clipped : `${clipped}${extFallback}`;
}

function isFirestoreUnavailable(err: any): boolean {
  const code = String(err?.code || "").toUpperCase();
  const msg = String(err?.message || "").toLowerCase();
  return (
    code === "7" ||
    code.includes("PERMISSION_DENIED") ||
    code.includes("UNAVAILABLE") ||
    msg.includes("permission_denied") ||
    msg.includes("insufficient permission") ||
    msg.includes("could not load the default credentials")
  );
}

export class AdminBroadcastService {
  private readonly adminDb: AdminFirestore | null;
  private readonly referralEngine: ReferralBillingEngine;
  private readonly attachmentsDir: string;
  private readonly localMetaFile: string;
  private firestoreAvailable: boolean;
  private localStore: LocalBroadcastSnapshot;

  constructor(params: {
    adminDb: AdminFirestore | null;
    referralEngine: ReferralBillingEngine;
  }) {
    this.adminDb = params.adminDb;
    this.referralEngine = params.referralEngine;
    this.firestoreAvailable = Boolean(params.adminDb);
    this.attachmentsDir = path.resolve(
      process.env.ADMIN_ATTACHMENTS_DIR || "/tmp/talkybean-admin-attachments"
    );
    this.localMetaFile = path.resolve(
      process.env.ADMIN_BROADCAST_STORE_PATH || "/tmp/talkybean-admin-broadcasts.json"
    );

    try {
      fs.mkdirSync(this.attachmentsDir, { recursive: true });
    } catch (err: any) {
      console.warn("[AdminBroadcastService] Attachment dir init notice:", err?.message || err);
    }

    this.localStore = this.loadLocalStore();
  }

  private loadLocalStore(): LocalBroadcastSnapshot {
    try {
      if (fs.existsSync(this.localMetaFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.localMetaFile, "utf8"));
        return {
          broadcasts: Array.isArray(parsed.broadcasts) ? parsed.broadcasts : [],
          attachments: parsed.attachments && typeof parsed.attachments === "object" ? parsed.attachments : {},
          pushTokens: parsed.pushTokens && typeof parsed.pushTokens === "object" ? parsed.pushTokens : {}
        };
      }
    } catch {
      // ignore corrupted local snapshot
    }
    return { broadcasts: [], attachments: {}, pushTokens: {} };
  }

  private saveLocalStore(): void {
    try {
      fs.mkdirSync(path.dirname(this.localMetaFile), { recursive: true });
      fs.writeFileSync(this.localMetaFile, JSON.stringify(this.localStore), "utf8");
    } catch (err: any) {
      console.warn("[AdminBroadcastService] Persist notice:", err?.message || err);
    }
  }

  /**
   * Registers an FCM / device push token for a signed-in user so server broadcasts
   * can wake up their phone's OS notification tray.
   */
  public async registerDeviceToken(params: {
    userId: string;
    token: string;
    platform: string;
  }): Promise<void> {
    const cleanToken = String(params.token || "").trim();
    if (!cleanToken || cleanToken.length < 16 || cleanToken.length > 512) {
      throw new Error("Invalid device push token.");
    }
    const cleanPlatform = ["android", "ios", "web"].includes(params.platform)
      ? params.platform
      : "web";
    const now = Date.now();

    const existing = this.localStore.pushTokens[params.userId] || [];
    const deduped = [
      { token: cleanToken, platform: cleanPlatform, updatedAt: now },
      ...existing.filter((item) => item.token !== cleanToken)
    ].slice(0, 6);
    this.localStore.pushTokens[params.userId] = deduped;
    this.saveLocalStore();

    if (this.firestoreAvailable && this.adminDb) {
      try {
        await this.adminDb
          .collection("user_push_tokens")
          .doc(params.userId)
          .set({ userId: params.userId, tokens: deduped, updatedAt: now }, { merge: true });
      } catch (err: any) {
        if (isFirestoreUnavailable(err)) {
          this.firestoreAvailable = false;
        }
      }
    }
  }

  /**
   * Resolves all registered application users and classifies each user into pro / trial / free.
   */
  public async resolveAllUsers(): Promise<ResolvedAudienceUser[]> {
    const userMap = new Map<string, ResolvedAudienceUser>();
    const now = Date.now();

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const snap = await this.adminDb.collection("users").get();
        snap.forEach((docSnap) => {
          const data: any = docSnap.data() || {};
          const uid = String(data.uid || docSnap.id || "").trim();
          if (!uid) return;

          const sub = data.subscription || {};
          const subPlatform = String(sub.platform || data.subscriptionPlatform || "").toLowerCase();
          const trialExpiresAt = Number(sub.trialExpiresAt || data.trialExpiresAt || 0);
          const isTrialActive =
            (subPlatform === "free_trial" && Boolean(sub.isActive)) ||
            (trialExpiresAt > now && !data.isProMember && !data.isPro);
          const isProActive =
            !isTrialActive &&
            Boolean(data.isProMember || data.isPro || sub.isActive);

          const segment: "pro" | "trial" | "free" = isTrialActive
            ? "trial"
            : isProActive
            ? "pro"
            : "free";

          userMap.set(uid, {
            uid,
            email: String(data.email || ""),
            displayName: String(data.displayName || data.name || data.email || "Learner"),
            segment
          });
        });
      } catch (err: any) {
        if (isFirestoreUnavailable(err)) {
          this.firestoreAvailable = false;
        } else {
          console.warn("[AdminBroadcastService] Firestore users read notice:", err?.message || err);
        }
      }
    }

    // Merge with local referral/billing registry so preview or newly-synced users are always reachable
    for (const localUser of this.referralEngine.getLocalAudienceSnapshot()) {
      if (!userMap.has(localUser.uid)) {
        const segment: "pro" | "trial" | "free" =
          localUser.subscriptionStatus === "TRIAL"
            ? "trial"
            : localUser.subscriptionStatus === "ACTIVE"
            ? "pro"
            : "free";
        userMap.set(localUser.uid, {
          uid: localUser.uid,
          email: localUser.email,
          displayName: localUser.displayName,
          segment
        });
      }
    }

    return Array.from(userMap.values());
  }

  /**
   * Validates and stores incoming attachments safely on disk (path-confined, strict MIME allowlist).
   */
  private storeAttachments(
    broadcastId: string,
    incoming: IncomingAttachmentPayload[],
    recipientUserIds: string[]
  ): { stored: StoredAttachmentMeta[]; publicList: PublicAttachmentMeta[] } {
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return { stored: [], publicList: [] };
    }
    if (incoming.length > MAX_ATTACHMENTS_PER_MESSAGE) {
      throw new Error(`Maximum ${MAX_ATTACHMENTS_PER_MESSAGE} attachments allowed per message.`);
    }

    const stored: StoredAttachmentMeta[] = [];
    const publicList: PublicAttachmentMeta[] = [];
    const now = Date.now();

    for (const item of incoming) {
      const mimeType = String(item?.mimeType || "").trim().toLowerCase();
      const ext = ALLOWED_MIME_TYPES[mimeType];
      if (!ext) {
        throw new Error(
          `Unsupported attachment type "${mimeType || "unknown"}". Allowed: PNG, JPEG, WebP, GIF, PDF, TXT.`
        );
      }

      const rawBase64 = String(item?.base64Data || "").trim();
      const strippedBase64 = rawBase64.includes(",")
        ? rawBase64.slice(rawBase64.indexOf(",") + 1)
        : rawBase64;
      if (!strippedBase64) {
        throw new Error(`Attachment "${item?.name || "file"}" has empty content.`);
      }

      const buffer = Buffer.from(strippedBase64, "base64");
      if (buffer.length === 0) {
        throw new Error(`Attachment "${item?.name || "file"}" could not be decoded.`);
      }
      if (buffer.length > MAX_ATTACHMENT_BYTES) {
        throw new Error(
          `Attachment "${item?.name || "file"}" exceeds the 2.5 MB file size limit.`
        );
      }

      const id = `att_${crypto.randomBytes(12).toString("hex")}`;
      const diskFilename = `${id}${ext}`;
      const resolvedPath = path.resolve(this.attachmentsDir, diskFilename);
      if (!resolvedPath.startsWith(this.attachmentsDir + path.sep)) {
        throw new Error("Invalid attachment storage path.");
      }

      fs.mkdirSync(this.attachmentsDir, { recursive: true });
      fs.writeFileSync(resolvedPath, buffer);

      const safeName = sanitizeFilename(item.name, ext);
      const url = `/api/notifications/attachments/${id}`;

      const meta: StoredAttachmentMeta = {
        id,
        broadcastId,
        name: safeName,
        mimeType,
        sizeBytes: buffer.length,
        url,
        diskFilename,
        recipientUserIds,
        createdAt: now
      };
      stored.push(meta);
      publicList.push({
        id,
        name: safeName,
        mimeType,
        sizeBytes: buffer.length,
        url
      });
    }

    return { stored, publicList };
  }

  /**
   * Looks up a stored attachment and verifies that the requesting user is authorized to access it.
   */
  public async getAuthorizedAttachmentFile(params: {
    attachmentId: string;
    requesterUid: string;
    isAdmin: boolean;
  }): Promise<{ filePath: string; mimeType: string; filename: string } | null> {
    const cleanId = String(params.attachmentId || "").trim();
    if (!/^att_[a-f0-9]{24}$/.test(cleanId)) {
      return null;
    }

    let meta: StoredAttachmentMeta | null = this.localStore.attachments[cleanId] || null;
    if (!meta && this.firestoreAvailable && this.adminDb) {
      try {
        const snap = await this.adminDb.collection("admin_attachments").doc(cleanId).get();
        if (snap.exists) {
          meta = snap.data() as StoredAttachmentMeta;
        }
      } catch (err: any) {
        if (isFirestoreUnavailable(err)) {
          this.firestoreAvailable = false;
        }
      }
    }

    if (!meta) return null;

    if (!params.isAdmin && !meta.recipientUserIds.includes(params.requesterUid)) {
      const forbidden: any = new Error("Forbidden: You do not have access to this attachment.");
      forbidden.statusCode = 403;
      throw forbidden;
    }

    const resolvedPath = path.resolve(this.attachmentsDir, path.basename(meta.diskFilename));
    if (!resolvedPath.startsWith(this.attachmentsDir + path.sep) || !fs.existsSync(resolvedPath)) {
      return null;
    }

    return {
      filePath: resolvedPath,
      mimeType: meta.mimeType,
      filename: meta.name
    };
  }

  /**
   * Sends an admin message + optional attachments to the chosen audience:
   * - Inserts persistent in-app notification into every recipient's Settings -> Notifications inbox
   * - Pushes immediately over SSE (which also triggers live browser/phone OS alerts)
   * - Dispatches FCM mobile/web push notifications to any registered device push tokens
   */
  public async sendBroadcast(params: {
    senderEmail: string;
    audience: BroadcastAudience;
    targetUserIds?: string[];
    title: string;
    message: string;
    attachments?: IncomingAttachmentPayload[];
  }): Promise<AdminBroadcastRecord> {
    const cleanTitle = String(params.title || "").trim().slice(0, 140);
    const cleanMessage = String(params.message || "").trim().slice(0, 3000);
    if (!cleanTitle) throw new Error("Message title is required.");
    if (!cleanMessage) throw new Error("Message body is required.");

    const validAudiences: BroadcastAudience[] = [
      "preferred_user",
      "trial_users",
      "pro_users",
      "all_users"
    ];
    if (!validAudiences.includes(params.audience)) {
      throw new Error("Invalid target audience.");
    }

    const allUsers = await this.resolveAllUsers();
    let recipients: ResolvedAudienceUser[] = [];
    let audienceLabel = "All Users";

    if (params.audience === "preferred_user") {
      const requestedIds = Array.isArray(params.targetUserIds)
        ? Array.from(
            new Set(
              params.targetUserIds
                .filter((id): id is string => typeof id === "string" && id.trim().length > 0 && id.length <= 128)
                .map((id) => id.trim())
            )
          )
        : [];
      if (requestedIds.length === 0) {
        throw new Error("Please select at least one user to message.");
      }

      const byUid = new Map(allUsers.map((u) => [u.uid, u]));
      recipients = requestedIds.map((uid) => {
        const found = byUid.get(uid);
        return (
          found || {
            uid,
            email: "",
            displayName: uid,
            segment: "free" as const
          }
        );
      });
      audienceLabel =
        recipients.length === 1
          ? `User: ${recipients[0].displayName || recipients[0].email || recipients[0].uid}`
          : `${recipients.length} Selected Users`;
    } else if (params.audience === "trial_users") {
      recipients = allUsers.filter((u) => u.segment === "trial");
      audienceLabel = "All Trial Users";
    } else if (params.audience === "pro_users") {
      recipients = allUsers.filter((u) => u.segment === "pro");
      audienceLabel = "All Pro Users";
    } else {
      recipients = allUsers;
      audienceLabel = "All App Users";
    }

    if (recipients.length === 0) {
      throw new Error(`No users currently match the "${audienceLabel}" audience.`);
    }

    const broadcastId = `bcast_${crypto.randomBytes(10).toString("hex")}`;
    const recipientIds = recipients.map((r) => r.uid);
    const { stored, publicList } = this.storeAttachments(
      broadcastId,
      params.attachments || [],
      recipientIds
    );

    // Save attachment metadata locally + Firestore
    for (const att of stored) {
      this.localStore.attachments[att.id] = att;
      if (this.firestoreAvailable && this.adminDb) {
        try {
          await this.adminDb.collection("admin_attachments").doc(att.id).set(att);
        } catch (err: any) {
          if (isFirestoreUnavailable(err)) this.firestoreAvailable = false;
        }
      }
    }

    // 1. Record in-app notification + SSE real-time push for each recipient
    await Promise.all(
      recipientIds.map((uid) =>
        this.referralEngine
          .recordNotification({
            userId: uid,
            category: "ADMIN",
            eventType: "ADMIN_MESSAGE",
            title: cleanTitle,
            message: cleanMessage,
            metadata: {
              broadcast_id: broadcastId,
              audience: params.audience,
              sender_name: "Talky Bean Team",
              attachments: publicList
            }
          })
          .catch((err) => {
            console.warn(`[AdminBroadcastService] Notification error for ${uid}:`, err?.message || err);
          })
      )
    );

    // 2. Dispatch Firebase Cloud Messaging (FCM) push notifications to registered mobile/web tokens
    const pushOutcome = await this.dispatchFcmPushNotifications({
      recipientIds,
      title: cleanTitle,
      body:
        publicList.length > 0
          ? `${cleanMessage.slice(0, 140)} (${publicList.length} attachment${publicList.length > 1 ? "s" : ""})`
          : cleanMessage.slice(0, 180),
      broadcastId
    });

    const record: AdminBroadcastRecord = {
      id: broadcastId,
      audience: params.audience,
      audienceLabel,
      title: cleanTitle,
      message: cleanMessage,
      senderEmail: params.senderEmail,
      recipientCount: recipientIds.length,
      recipientIds,
      pushSentCount: pushOutcome.sentCount,
      pushFailedCount: pushOutcome.failedCount,
      attachments: publicList,
      createdAt: Date.now()
    };

    this.localStore.broadcasts.unshift(record);
    this.localStore.broadcasts = this.localStore.broadcasts.slice(0, 100);
    this.saveLocalStore();

    if (this.firestoreAvailable && this.adminDb) {
      try {
        await this.adminDb.collection("admin_broadcasts").doc(broadcastId).set(record);
      } catch (err: any) {
        if (isFirestoreUnavailable(err)) this.firestoreAvailable = false;
      }
    }

    return record;
  }

  private async dispatchFcmPushNotifications(params: {
    recipientIds: string[];
    title: string;
    body: string;
    broadcastId: string;
  }): Promise<{ sentCount: number; failedCount: number }> {
    const tokenSet = new Set<string>();

    for (const uid of params.recipientIds) {
      const localTokens = this.localStore.pushTokens[uid] || [];
      for (const t of localTokens) {
        if (t.token) tokenSet.add(t.token);
      }
    }

    if (this.firestoreAvailable && this.adminDb) {
      try {
        // Batch-fetch push token docs in groups of 30
        for (let i = 0; i < params.recipientIds.length; i += 30) {
          const slice = params.recipientIds.slice(i, i + 30);
          const refs = slice.map((uid) => this.adminDb!.collection("user_push_tokens").doc(uid));
          const snaps = await this.adminDb.getAll(...refs);
          for (const snap of snaps) {
            if (!snap.exists) continue;
            const data: any = snap.data() || {};
            const tokens = Array.isArray(data.tokens) ? data.tokens : [];
            for (const item of tokens) {
              if (typeof item?.token === "string" && item.token.length >= 16) {
                tokenSet.add(item.token);
              }
            }
          }
        }
      } catch (err: any) {
        if (isFirestoreUnavailable(err)) {
          this.firestoreAvailable = false;
        }
      }
    }

    const tokens = Array.from(tokenSet);
    if (tokens.length === 0) {
      return { sentCount: 0, failedCount: 0 };
    }

    let sentCount = 0;
    let failedCount = 0;

    try {
      const messaging = getMessaging();
      // FCM multicast limit is 500 tokens per batch
      for (let i = 0; i < tokens.length; i += 500) {
        const batch = tokens.slice(i, i + 500);
        const res = await messaging.sendEachForMulticast({
          tokens: batch,
          notification: {
            title: params.title,
            body: params.body
          },
          data: {
            broadcastId: params.broadcastId,
            category: "ADMIN",
            route: "/settings/notifications"
          },
          android: {
            priority: "high",
            notification: {
              channelId: "talkybean_updates",
              sound: "default"
            }
          },
          apns: {
            payload: {
              aps: {
                sound: "default",
                badge: 1
              }
            }
          }
        });
        sentCount += res.successCount;
        failedCount += res.failureCount;
      }
    } catch (err: any) {
      console.warn("[AdminBroadcastService] FCM push dispatch notice:", err?.message || err);
    }

    return { sentCount, failedCount };
  }

  public async listBroadcasts(): Promise<{
    broadcasts: AdminBroadcastRecord[];
    audienceCounts: { all: number; pro: number; trial: number; free: number };
  }> {
    let broadcasts: AdminBroadcastRecord[] = [...this.localStore.broadcasts];

    if (this.firestoreAvailable && this.adminDb) {
      try {
        const snap = await this.adminDb.collection("admin_broadcasts").get();
        const remote = snap.docs.map((d) => d.data() as AdminBroadcastRecord);
        const merged = new Map<string, AdminBroadcastRecord>();
        for (const b of broadcasts) merged.set(b.id, b);
        for (const b of remote) merged.set(b.id, b);
        broadcasts = Array.from(merged.values());
      } catch (err: any) {
        if (isFirestoreUnavailable(err)) {
          this.firestoreAvailable = false;
        }
      }
    }

    broadcasts.sort((a, b) => b.createdAt - a.createdAt);

    const allUsers = await this.resolveAllUsers();
    const pro = allUsers.filter((u) => u.segment === "pro").length;
    const trial = allUsers.filter((u) => u.segment === "trial").length;
    const free = allUsers.filter((u) => u.segment === "free").length;

    return {
      broadcasts: broadcasts.slice(0, 50),
      audienceCounts: {
        all: allUsers.length,
        pro,
        trial,
        free
      }
    };
  }
}
