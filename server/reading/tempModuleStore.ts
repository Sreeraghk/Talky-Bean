import crypto from "crypto";
import fs from "fs";
import path from "path";

export type ReadingJobStatus = "queued" | "processing" | "completed" | "failed";
export type ReadingJobStage =
  | "queued"
  | "generating_passage"
  | "generating_exercises"
  | "finalizing"
  | "completed"
  | "failed";

export interface GeneratedReadingQuestionPayload {
  id: string;
  type: "multiple-choice" | "true-false";
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
  vocabularyHints: Record<string, string>;
}

export interface GeneratedReadingModulePayload {
  id: string;
  level: string;
  language: string;
  moduleNumber: number;
  theme: string;
  exercises: [
    {
      id: "ex-0";
      passage: string;
      questions: GeneratedReadingQuestionPayload[];
      vocabularyHints: Record<string, string>;
      type: "mcq";
    },
    {
      id: "ex-1";
      passage: string;
      questions: GeneratedReadingQuestionPayload[];
      vocabularyHints: Record<string, string>;
      type: "tf";
    }
  ];
  isCompleted: false;
  maxScore: 10;
  createdAt: number;
  generatedByServerJobId: string;
}

export interface ReadingJobMetrics {
  modelUsed?: string;
  totalDurationMs?: number;
  stage1PassageMs?: number;
  stage2ExercisesMs?: number;
  totalTokensUsed?: number;
  cachedTokensUsed?: number;
  cacheStatus?: string;
}

export interface ReadingJobRecord {
  jobId: string;
  userId: string;
  userEmail?: string;
  dedupeKey: string;
  language: string;
  level: string;
  moduleNumber: number;
  customTopic?: string;
  personalGoals?: string;
  personalGoalsAssessment?: string;
  nativeLanguage: string;
  status: ReadingJobStatus;
  stage: ReadingJobStage;
  progress: number;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  /** Checkpoint from Stage 1 so passage is preserved between stages */
  checkpoint?: {
    title: string;
    passage: string;
    topicChosen: string;
    modelUsed: string;
  };
  /** Final completed reading module payload held ONLY until fetched or 24h TTL expires */
  result?: GeneratedReadingModulePayload;
  metrics?: ReadingJobMetrics;
  error?: string;
  errorCode?: string;
  errorStatus?: number;
  retryable?: boolean;
}

export interface CreateReadingJobInput {
  userId: string;
  userEmail?: string;
  language: string;
  level: string;
  moduleNumber: number;
  customTopic?: string;
  personalGoals?: string;
  personalGoalsAssessment?: string;
  nativeLanguage: string;
}

/**
 * 24-Hour Temporary Reading Module Staging Store.
 *
 * Design goals:
 * - Keeps heavy generated reading content completely OUT of Firebase Firestore.
 * - Uses an in-memory Map for microsecond status polls + optional ephemeral/mounted
 *   disk staging files (READING_TEMP_STORE_DIR) so jobs survive graceful process restarts
 *   when backed by a mounted disk volume.
 * - Enforces a strict 24-hour TTL (`expiresAt`) with automatic background sweeps.
 * - Supports one-time fetch-and-delete (`consume`) AND explicit `delete(jobId)` cleanup
 *   once the mobile/web client commits the module into on-device IndexedDB.
 */
export class TempReadingModuleStore {
  private readonly ttlMs: number;
  private readonly maxJobsInMemory: number;
  private readonly storeDir: string | null;
  private readonly jobs = new Map<string, ReadingJobRecord>();
  private readonly dedupeIndex = new Map<string, string>(); // dedupeKey -> jobId
  private sweepTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    const parsedTtlHours = parseFloat(process.env.READING_JOB_TTL_HOURS || "24");
    const safeHours = Number.isFinite(parsedTtlHours) && parsedTtlHours > 0 ? Math.min(parsedTtlHours, 48) : 24;
    this.ttlMs = Math.round(safeHours * 60 * 60 * 1000);

    const parsedMax = parseInt(process.env.READING_TEMP_STORE_MAX_JOBS || "2000", 10);
    this.maxJobsInMemory = Number.isFinite(parsedMax) && parsedMax >= 50 ? parsedMax : 2000;

    const configuredDir = (process.env.READING_TEMP_STORE_DIR ?? "/tmp/talkybean-reading-jobs").trim();
    if (configuredDir && configuredDir.toLowerCase() !== "memory") {
      this.storeDir = path.resolve(configuredDir);
      this.initDiskDirectory();
      this.hydrateFromDisk();
    } else {
      this.storeDir = null;
    }

    // Automatic TTL cleanup sweep every 15 minutes (.unref so it never blocks shutdown)
    this.sweepTimer = setInterval(() => {
      this.purgeExpired();
    }, 15 * 60 * 1000);
    if (typeof this.sweepTimer.unref === "function") {
      this.sweepTimer.unref();
    }
  }

  public getTtlMs(): number {
    return this.ttlMs;
  }

  public buildDedupeKey(input: Pick<CreateReadingJobInput, "userId" | "language" | "level" | "moduleNumber" | "customTopic" | "personalGoals">): string {
    const topicPart = (input.customTopic || "").trim().toLowerCase();
    const goalPart = (input.personalGoals || "").trim();
    const goalHash = goalPart
      ? crypto.createHash("sha256").update(goalPart.toLowerCase()).digest("hex").slice(0, 10)
      : "no-goal";
    return `${input.userId}::${input.language.toLowerCase()}::${input.level.toUpperCase()}::${input.moduleNumber}::${topicPart}::${goalHash}`;
  }

  /**
   * Returns an existing active (queued, processing, or unfetched completed) job for the same request
   * to prevent duplicate Gemini generation calls on double-taps or reconnects.
   */
  public findActiveDuplicate(dedupeKey: string): ReadingJobRecord | null {
    const existingId = this.dedupeIndex.get(dedupeKey);
    if (!existingId) return null;

    const record = this.get(existingId);
    if (!record) {
      this.dedupeIndex.delete(dedupeKey);
      return null;
    }

    if (record.status === "failed") {
      this.dedupeIndex.delete(dedupeKey);
      return null;
    }

    return record;
  }

  public createJob(input: CreateReadingJobInput): ReadingJobRecord {
    this.purgeExpired();
    this.enforceMemoryCapacity();

    const now = Date.now();
    const jobId = `rmj_${crypto.randomUUID()}`;
    const dedupeKey = this.buildDedupeKey(input);

    const record: ReadingJobRecord = {
      jobId,
      userId: input.userId,
      userEmail: input.userEmail,
      dedupeKey,
      language: input.language,
      level: input.level,
      moduleNumber: input.moduleNumber,
      customTopic: input.customTopic,
      personalGoals: input.personalGoals,
      personalGoalsAssessment: input.personalGoalsAssessment,
      nativeLanguage: input.nativeLanguage,
      status: "queued",
      stage: "queued",
      progress: 5,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + this.ttlMs
    };

    this.jobs.set(jobId, record);
    this.dedupeIndex.set(dedupeKey, jobId);
    this.persistRecordToDisk(record);
    return record;
  }

  public get(jobId: string): ReadingJobRecord | null {
    if (!jobId || !/^rmj_[a-zA-Z0-9-]+$/.test(jobId)) {
      return null;
    }
    const record = this.jobs.get(jobId);
    if (!record) return null;

    if (Date.now() >= record.expiresAt) {
      this.delete(jobId);
      return null;
    }
    return record;
  }

  public update(jobId: string, patch: Partial<ReadingJobRecord>): ReadingJobRecord | null {
    const existing = this.jobs.get(jobId);
    if (!existing) return null;

    const updated: ReadingJobRecord = {
      ...existing,
      ...patch,
      updatedAt: Date.now()
    };

    // Keep TTL anchored to completion time when completed so user gets a full 24h pickup window
    if (patch.status === "completed") {
      updated.expiresAt = Date.now() + this.ttlMs;
    }

    this.jobs.set(jobId, updated);
    if (updated.status === "failed") {
      if (this.dedupeIndex.get(updated.dedupeKey) === jobId) {
        this.dedupeIndex.delete(updated.dedupeKey);
      }
    }
    this.persistRecordToDisk(updated);
    return updated;
  }

  /**
   * Lists all non-expired jobs belonging to a specific user (used for fetch-on-return recovery).
   */
  public listByUser(userId: string): ReadingJobRecord[] {
    const now = Date.now();
    const results: ReadingJobRecord[] = [];
    for (const [id, record] of this.jobs.entries()) {
      if (now >= record.expiresAt) {
        this.delete(id);
        continue;
      }
      if (record.userId === userId) {
        results.push(record);
      }
    }
    return results.sort((a, b) => b.createdAt - a.createdAt);
  }

  /**
   * Deletes the temporary job and staged module payload from memory and disk immediately.
   */
  public delete(jobId: string): boolean {
    const existing = this.jobs.get(jobId);
    if (!existing) {
      this.removeRecordFromDisk(jobId);
      return false;
    }
    this.jobs.delete(jobId);
    if (this.dedupeIndex.get(existing.dedupeKey) === jobId) {
      this.dedupeIndex.delete(existing.dedupeKey);
    }
    this.removeRecordFromDisk(jobId);
    return true;
  }

  /**
   * Removes all expired records from memory and disk.
   */
  public purgeExpired(): number {
    const now = Date.now();
    let purged = 0;
    for (const [id, record] of this.jobs.entries()) {
      if (now >= record.expiresAt) {
        this.delete(id);
        purged++;
      }
    }
    if (purged > 0) {
      console.log(`[TempReadingStore] Purged ${purged} expired reading module staging record(s).`);
    }
    return purged;
  }

  public getStats(): { totalJobs: number; queued: number; processing: number; completedWaitingPickup: number; failed: number } {
    this.purgeExpired();
    let queued = 0;
    let processing = 0;
    let completedWaitingPickup = 0;
    let failed = 0;

    for (const job of this.jobs.values()) {
      if (job.status === "queued") queued++;
      else if (job.status === "processing") processing++;
      else if (job.status === "completed") completedWaitingPickup++;
      else if (job.status === "failed") failed++;
    }

    return {
      totalJobs: this.jobs.size,
      queued,
      processing,
      completedWaitingPickup,
      failed
    };
  }

  private enforceMemoryCapacity(): void {
    if (this.jobs.size < this.maxJobsInMemory) return;
    // Evict oldest completed/failed jobs first so active in-flight jobs are never evicted prematurely
    const candidates = Array.from(this.jobs.values())
      .filter((j) => j.status === "completed" || j.status === "failed")
      .sort((a, b) => a.updatedAt - b.updatedAt);

    while (this.jobs.size >= this.maxJobsInMemory && candidates.length > 0) {
      const oldest = candidates.shift()!;
      this.delete(oldest.jobId);
    }
  }

  private getDiskFilePath(jobId: string): string | null {
    if (!this.storeDir) return null;
    // Strict allowlisted filename prevents any path traversal
    if (!/^rmj_[a-zA-Z0-9-]+$/.test(jobId)) return null;
    return path.join(this.storeDir, `${jobId}.json`);
  }

  private initDiskDirectory(): void {
    if (!this.storeDir) return;
    try {
      fs.mkdirSync(this.storeDir, { recursive: true });
    } catch (err: any) {
      console.warn("[TempReadingStore] Could not initialize temp disk directory:", err?.message || err);
    }
  }

  private hydrateFromDisk(): void {
    if (!this.storeDir) return;
    try {
      const files = fs.readdirSync(this.storeDir);
      const now = Date.now();
      let restored = 0;
      let interrupted = 0;

      for (const file of files) {
        if (!/^rmj_[a-zA-Z0-9-]+\.json$/.test(file)) continue;
        const fullPath = path.join(this.storeDir, file);
        try {
          const parsed = JSON.parse(fs.readFileSync(fullPath, "utf-8")) as ReadingJobRecord;
          if (!parsed?.jobId || !parsed?.expiresAt || now >= parsed.expiresAt) {
            fs.unlinkSync(fullPath);
            continue;
          }
          // Any job that was mid-flight before a restart cannot resume an old memory worker automatically;
          // mark it cleanly as retryable failed while keeping already-completed modules ready for pickup!
          if (parsed.status === "queued" || parsed.status === "processing") {
            parsed.status = "failed";
            parsed.stage = "failed";
            parsed.error = "Server restarted while generating this reading module. Please tap retry to resume.";
            parsed.errorCode = "SERVER_RESTARTED";
            parsed.retryable = true;
            parsed.updatedAt = now;
            interrupted++;
          } else if (parsed.status === "completed") {
            this.dedupeIndex.set(parsed.dedupeKey, parsed.jobId);
          }
          this.jobs.set(parsed.jobId, parsed);
          restored++;
        } catch {
          try {
            fs.unlinkSync(fullPath);
          } catch {}
        }
      }

      if (restored > 0) {
        console.log(
          `[TempReadingStore] Hydrated ${restored} staged job(s) from ${this.storeDir} ` +
          `(${interrupted} interrupted mid-flight marked retryable).`
        );
      }
    } catch (err: any) {
      console.warn("[TempReadingStore] Disk hydration skipped:", err?.message || err);
    }
  }

  private persistRecordToDisk(record: ReadingJobRecord): void {
    const filePath = this.getDiskFilePath(record.jobId);
    if (!filePath) return;
    // Asynchronous non-blocking write so the Express event loop is never stalled
    fs.promises.writeFile(filePath, JSON.stringify(record), "utf-8").catch((err) => {
      console.warn(`[TempReadingStore] Non-fatal disk persist warning for ${record.jobId}:`, err?.message || err);
    });
  }

  private removeRecordFromDisk(jobId: string): void {
    const filePath = this.getDiskFilePath(jobId);
    if (!filePath) return;
    fs.promises.unlink(filePath).catch(() => {});
  }
}
