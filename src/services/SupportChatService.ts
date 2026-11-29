import { ApiService, API_ENDPOINTS } from './ApiService';

export type SupportViolationCategory =
  | 'NONE'
  | 'RESTRICTED_ACCESS'
  | 'OFFENSIVE_LANGUAGE'
  | 'IRRELEVANT_CONTENT'
  | 'HARMFUL_OR_EXPLOIT';

export type SupportSessionStatus = 'OPEN' | 'CLOSED_IMPROPER_USE' | 'CLOSED_BY_USER';

export interface SupportChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  flagged?: boolean;
  violationCategory?: SupportViolationCategory;
  escalateToTicket?: boolean;
}

export interface SupportSessionState {
  sessionId: string;
  status: SupportSessionStatus;
  warningCount: number;
  messages: SupportChatMessage[];
  retainUntil: number;
}

export interface SupportMessageResponse {
  sessionId: string;
  status: SupportSessionStatus;
  warningIssued: boolean;
  chatClosedForImproperUse: boolean;
  warningCount: number;
  assistantMessage: SupportChatMessage;
  messages: SupportChatMessage[];
}

export interface ImproperUsageRecord {
  id: string;
  strikeNumber: number;
  sessionId: string;
  category: SupportViolationCategory;
  triggerExcerpt: string;
  reason: string;
  timestamp: number;
}

export interface SupportUserModeration {
  userId: string;
  customerId: string;
  userEmail: string;
  userDisplayName: string;
  improperUsageCount: number;
  history: ImproperUsageRecord[];
  lastIncidentAt: number | null;
  updatedAt: number;
}

export interface SupportAbuseIncident {
  id: string;
  userId: string;
  customerId: string;
  userEmail: string;
  userDisplayName: string;
  sessionId: string;
  improperUsageCountAtTrigger: number;
  triggerCategory: SupportViolationCategory;
  triggerUserMessage: string;
  aiConversationDraftSummary: string;
  aiTriggerIncidentSummary: string;
  aiPastMaliciousActivitySummary: string;
  pastActivitiesSnapshot: ImproperUsageRecord[];
  reviewStatus: 'PENDING_REVIEW' | 'VERIFIED_BY_ADMIN' | 'DISMISSED';
  adminNotes: string;
  reviewedAt: number | null;
  reviewedBy: string | null;
  createdAt: number;
  retainUntil: number;
}

export interface SupportArchiveMeta {
  sessionId: string;
  userId: string;
  customerId: string;
  userEmail: string;
  userDisplayName: string;
  status: SupportSessionStatus;
  warningCount: number;
  messageCount: number;
  flaggedMessageCount: number;
  encryptionAlgo: 'aes-256-gcm+gzip';
  keyFingerprint: string;
  compressedBytes: number;
  createdAt: number;
  updatedAt: number;
  closedAt: number | null;
  retainUntil: number;
}

export interface AdminSupportSafetyOverview {
  summary: {
    totalArchivedChats: number;
    closedForImproperUse: number;
    usersWithStrikes: number;
    escalatedIncidentsCount: number;
    pendingReviewIncidents: number;
  };
  incidents: SupportAbuseIncident[];
  moderationUsers: SupportUserModeration[];
  archives: SupportArchiveMeta[];
}

export interface DecryptedAdminTranscript {
  archive: SupportArchiveMeta;
  messages: SupportChatMessage[];
  decryptionError?: string;
  userModeration: SupportUserModeration | null;
}

export class SupportChatService {
  static async startOrResumeSession(options?: {
    forceNew?: boolean;
    displayName?: string;
  }): Promise<SupportSessionState> {
    const res = await ApiService.fetch(API_ENDPOINTS.SUPPORT_CHAT_SESSION, {
      method: 'POST',
      body: JSON.stringify({
        forceNew: Boolean(options?.forceNew),
        displayName: options?.displayName
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Unable to open support chat (HTTP ${res.status})`);
    }
    return data as SupportSessionState;
  }

  static async sendMessage(params: {
    sessionId: string;
    message: string;
    displayName?: string;
  }): Promise<SupportMessageResponse> {
    const res = await ApiService.fetch(API_ENDPOINTS.SUPPORT_CHAT_MESSAGE, {
      method: 'POST',
      body: JSON.stringify(params)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Failed to send support message (HTTP ${res.status})`);
    }
    return data as SupportMessageResponse;
  }

  static async getAdminSafetyOverview(params?: {
    q?: string;
    onlyFlagged?: boolean;
  }): Promise<AdminSupportSafetyOverview> {
    const qs = new URLSearchParams();
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    if (params?.onlyFlagged) qs.set('onlyFlagged', 'true');
    const url = qs.toString()
      ? `${API_ENDPOINTS.ADMIN_SUPPORT_CHATS_OVERVIEW}?${qs.toString()}`
      : API_ENDPOINTS.ADMIN_SUPPORT_CHATS_OVERVIEW;
    const res = await ApiService.fetch(url, { method: 'GET' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Failed to load support safety overview (HTTP ${res.status})`);
    }
    return data as AdminSupportSafetyOverview;
  }

  static async decryptAdminTranscript(sessionId: string): Promise<DecryptedAdminTranscript> {
    const res = await ApiService.fetch(
      `${API_ENDPOINTS.ADMIN_SUPPORT_CHATS_BASE}/sessions/${encodeURIComponent(sessionId)}/transcript`,
      { method: 'GET' }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Failed to decrypt chat archive (HTTP ${res.status})`);
    }
    return data as DecryptedAdminTranscript;
  }

  static async reviewIncident(params: {
    incidentId: string;
    reviewStatus: 'PENDING_REVIEW' | 'VERIFIED_BY_ADMIN' | 'DISMISSED';
    adminNotes: string;
  }): Promise<SupportAbuseIncident> {
    const res = await ApiService.fetch(
      `${API_ENDPOINTS.ADMIN_SUPPORT_CHATS_BASE}/incidents/${encodeURIComponent(params.incidentId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify({
          reviewStatus: params.reviewStatus,
          adminNotes: params.adminNotes
        })
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Failed to save review decision (HTTP ${res.status})`);
    }
    return data.incident as SupportAbuseIncident;
  }
}
