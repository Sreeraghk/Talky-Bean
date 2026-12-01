/**
 * Centralized Non-Secret Production Runtime Configuration for Talky Bean
 *
 * Keeps all safe operational defaults (domain, CORS allowlist, reverse proxy,
 * Firebase public identifiers, Gemini Flash fallback hierarchy, balanced AI
 * token budgets, reading pipeline caching, and temp paths) directly inside the
 * codebase so deployment setup only requires genuine AI & payment secrets.
 *
 * NEVER store API keys, webhook secrets, or private credentials in this file.
 */
export const RUNTIME_CONFIG = {
  // Canonical public origin & allowed CORS origins
  appOrigin: "https://talkybean.com",
  allowedCorsOrigins: [
    "https://talkybean.com",
    "https://www.talkybean.com",
    "capacitor://localhost",
    "https://localhost",
    "http://localhost",
  ] as const,

  // Reverse-proxy & security header defaults
  trustProxyHops: 1,
  cspFrameAncestorsProd: "'self'",
  cspFrameAncestorsDev:
    "'self' https://aistudio.google.com https://*.googleusercontent.com https://*.google.com",

  // Public Firebase identifiers (fallback if firebase-applet-config.json is absent)
  firebase: {
    defaultProjectId: "dependable-epigram-mcf5x",
    defaultDatabaseId: "ai-studio-0230c0e0-1707-4404-bc00-f37577c217d9",
  },

  // Owner administrator identifiers (always enforced via verified Firebase ID token)
  admin: {
    uid: "jruhO3mtqrcBDUxJ2CuPJhs2clf1",
    email: "sreeraghk@gmail.com",
  },

  // Authoritative descending Gemini Flash model fallback chain
  geminiModelChain: [
    "gemini-flash-latest",
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
  ] as const,

  // Balanced generous AI token budgets & anti-abuse rate limits
  aiTokenLimits: {
    // Global bankruptcy-proof kill switch across all users + guests combined
    maxDailyGlobalTokens: 5_000_000,
    maxMonthlyGlobalTokens: 80_000_000,

    // Authenticated learner allowances (generous for heavy daily practice)
    userDailyTokens: 250_000,
    userMonthlyTokens: 4_000_000,
    userWindowTokens: 45_000,
    adminDailyTokens: 1_000_000,

    // Unauthenticated guest allowances (tight per-IP anti-bot caps)
    guestDailyTokens: 30_000,
    guestMonthlyTokens: 150_000,
    guestWindowTokens: 12_000,
    guestDailyRequests: 40,

    // Per-request input & output token guardrails
    maxInputTokensUser: 24_000,
    maxInputTokensGuest: 8_000,
    maxOutputTokensStandard: 4_096,
    maxOutputTokensLongForm: 8_192,
    maxOutputTokensGuest: 2_048,

    // Sliding burst window (5 min) & Firestore sync cadence (1 min)
    windowMs: 5 * 60 * 1000,
    firestoreSyncTtlMs: 60 * 1000,
  },

  // Async reading module pipeline & Gemini context cache settings
  readingPipeline: {
    concurrency: 5,
    stageTimeoutMs: 55_000,
    maxStageRetries: 2,
    contextCacheEnabled: true,
    contextCacheTtlSeconds: 3_600,
    contextCacheMinTokens: 1_024,
    jobTtlHours: 24,
    tempStoreMaxJobs: 2_000,
    tempStoreDir: "/tmp/talkybean-reading-jobs",
  },

  // Referral sharing & local /tmp fallback storage paths
  referralShareBaseUrl: "https://talkybean.com/r",
  tempStoragePaths: {
    referralState: "/tmp/talkybean-referral-state.json",
    referralTree: "/tmp/talkybean-referral-tree.json",
    adminAttachmentsDir: "/tmp/talkybean-admin-attachments",
    adminBroadcasts: "/tmp/talkybean-admin-broadcasts.json",
    supportChats: "/tmp/talkybean-support-chats.json",
    adultEligibility: "/tmp/talkybean-adult-eligibility.json",
  },
} as const;
