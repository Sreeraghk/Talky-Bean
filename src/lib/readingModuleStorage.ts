import { openDB, IDBPDatabase } from 'idb';
import { ReadingModule } from '../types';

const DB_NAME = 'talkybean_reading_db';
const DB_VERSION = 1;
const MODULES_STORE = 'modules';
const PENDING_JOBS_STORE = 'pending_jobs';
const LEGACY_LOCALSTORAGE_PREFIX = 'langeasy_reading_modules_';

export interface StoredReadingModuleRecord {
  /** Composite key: `${language}:${module.id}` */
  key: string;
  language: string;
  moduleId: string;
  level: string;
  moduleNumber: number;
  updatedAt: number;
  module: ReadingModule;
}

export interface PendingReadingJobRecord {
  jobId: string;
  language: string;
  level: string;
  moduleNumber: number;
  customTopic?: string;
  stage?: string;
  progress?: number;
  createdAt: number;
  expiresAt: number;
}

let dbPromise: Promise<IDBPDatabase | null> | null = null;
const memoryModulesByLang = new Map<string, ReadingModule[]>();
const migratedLanguages = new Set<string>();

function getDB(): Promise<IDBPDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }

  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(MODULES_STORE)) {
          const store = db.createObjectStore(MODULES_STORE, { keyPath: 'key' });
          store.createIndex('by_language', 'language', { unique: false });
        }
        if (!db.objectStoreNames.contains(PENDING_JOBS_STORE)) {
          db.createObjectStore(PENDING_JOBS_STORE, { keyPath: 'jobId' });
        }
      },
    }).catch((err) => {
      console.warn('[ReadingModuleStorage] IndexedDB unavailable; falling back to localStorage/memory:', err);
      return null;
    });
  }
  return dbPromise;
}

function readLegacyLocalStorage(language: string): ReadingModule[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${LEGACY_LOCALSTORAGE_PREFIX}${language}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLegacyBackup(language: string, modules: ReadingModule[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${LEGACY_LOCALSTORAGE_PREFIX}${language}`, JSON.stringify(modules));
  } catch {
    // Expected when IndexedDB holds many large B2/C1 modules exceeding localStorage's ~5MB cap
  }
}

/**
 * On-Device Reading Module Persistence Layer (IndexedDB primary, memory mirror for sync reads).
 *
 * Keeps full reading passages and exercises strictly on the user's device so Firebase
 * stores ONLY lightweight user stats, progress scores, and subscription entitlements.
 */
export const ReadingModuleStorage = {
  /**
   * Synchronous read from the fast in-memory mirror (with one-time fallback to legacy localStorage).
   * Call `hydrateLanguage(language)` on mount to pull the full IndexedDB catalog into memory.
   */
  getModulesSync(language: string): ReadingModule[] {
    const cached = memoryModulesByLang.get(language);
    if (cached) return [...cached];

    const legacy = readLegacyLocalStorage(language);
    memoryModulesByLang.set(language, legacy);
    return [...legacy];
  },

  /**
   * Loads all persisted modules for a language from IndexedDB and migrates any legacy localStorage entries.
   */
  async hydrateLanguage(language: string): Promise<ReadingModule[]> {
    const db = await getDB();
    if (!db) {
      return this.getModulesSync(language);
    }

    try {
      const records = (await db.getAllFromIndex(MODULES_STORE, 'by_language', language)) as StoredReadingModuleRecord[];
      const mapById = new Map<string, ReadingModule>();

      for (const rec of records) {
        if (rec?.module?.id) {
          mapById.set(rec.module.id, rec.module);
        }
      }

      // One-time migration from legacy localStorage into IndexedDB so existing learners lose nothing
      if (!migratedLanguages.has(language)) {
        migratedLanguages.add(language);
        const legacy = readLegacyLocalStorage(language);
        if (legacy.length > 0) {
          const tx = db.transaction(MODULES_STORE, 'readwrite');
          for (const mod of legacy) {
            if (!mod?.id || mapById.has(mod.id)) continue;
            mapById.set(mod.id, mod);
            await tx.store.put({
              key: `${language}:${mod.id}`,
              language,
              moduleId: mod.id,
              level: mod.level,
              moduleNumber: mod.moduleNumber,
              updatedAt: mod.createdAt || Date.now(),
              module: mod
            } as StoredReadingModuleRecord);
          }
          await tx.done;
        }
      }

      const list = Array.from(mapById.values()).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      memoryModulesByLang.set(language, list);
      return [...list];
    } catch (err) {
      console.warn('[ReadingModuleStorage] IndexedDB hydrate failed:', err);
      return this.getModulesSync(language);
    }
  },

  /**
   * Saves a completed reading module locally on-device (IndexedDB + in-memory mirror).
   */
  async saveModule(language: string, module: ReadingModule): Promise<ReadingModule[]> {
    const current = this.getModulesSync(language);
    const existingIndex = current.findIndex(
      (m) =>
        m.id === module.id ||
        (m.level === module.level && m.moduleNumber === module.moduleNumber && m.moduleNumber !== 999)
    );

    let finalModule = module;
    let replacedOldId: string | null = null;

    if (existingIndex > -1) {
      const prev = current[existingIndex];
      if (prev.id !== module.id) {
        replacedOldId = prev.id;
      }
      finalModule = {
        ...module,
        isCompleted: prev.isCompleted || module.isCompleted,
        score: prev.score !== undefined ? Math.max(prev.score, module.score ?? 0) : module.score
      };
      current[existingIndex] = finalModule;
    } else {
      current.push(finalModule);
    }

    memoryModulesByLang.set(language, current);
    writeLegacyBackup(language, current);

    const db = await getDB();
    if (db) {
      try {
        const tx = db.transaction(MODULES_STORE, 'readwrite');
        if (replacedOldId) {
          await tx.store.delete(`${language}:${replacedOldId}`);
        }
        await tx.store.put({
          key: `${language}:${finalModule.id}`,
          language,
          moduleId: finalModule.id,
          level: finalModule.level,
          moduleNumber: finalModule.moduleNumber,
          updatedAt: Date.now(),
          module: finalModule
        } as StoredReadingModuleRecord);
        await tx.done;
      } catch (err) {
        console.warn('[ReadingModuleStorage] IndexedDB save warning:', err);
      }
    }

    return [...current];
  },

  /**
   * Deletes a reading module from on-device storage.
   */
  async deleteModule(language: string, moduleId: string): Promise<ReadingModule[]> {
    const current = this.getModulesSync(language).filter((m) => m.id !== moduleId);
    memoryModulesByLang.set(language, current);
    writeLegacyBackup(language, current);

    const db = await getDB();
    if (db) {
      try {
        await db.delete(MODULES_STORE, `${language}:${moduleId}`);
      } catch (err) {
        console.warn('[ReadingModuleStorage] IndexedDB delete warning:', err);
      }
    }

    return [...current];
  },

  /**
   * Persists an active server jobId on-device so the client can fetch-on-return
   * even after app backgrounding, browser refresh, or mobile OS suspension.
   */
  async savePendingJob(job: PendingReadingJobRecord): Promise<void> {
    const db = await getDB();
    if (db) {
      try {
        await db.put(PENDING_JOBS_STORE, job);
        return;
      } catch (err) {
        console.warn('[ReadingModuleStorage] Pending job IndexedDB save warning:', err);
      }
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const existing = this.getPendingJobsFallback();
        const filtered = existing.filter((j) => j.jobId !== job.jobId);
        filtered.push(job);
        localStorage.setItem('talkybean_pending_reading_jobs', JSON.stringify(filtered));
      } catch {}
    }
  },

  async getPendingJobs(): Promise<PendingReadingJobRecord[]> {
    const now = Date.now();
    const db = await getDB();
    if (db) {
      try {
        const all = (await db.getAll(PENDING_JOBS_STORE)) as PendingReadingJobRecord[];
        const active: PendingReadingJobRecord[] = [];
        for (const item of all) {
          if (item.expiresAt && now >= item.expiresAt) {
            await db.delete(PENDING_JOBS_STORE, item.jobId).catch(() => {});
          } else {
            active.push(item);
          }
        }
        return active;
      } catch (err) {
        console.warn('[ReadingModuleStorage] Pending jobs read warning:', err);
      }
    }
    return this.getPendingJobsFallback().filter((j) => !j.expiresAt || now < j.expiresAt);
  },

  async removePendingJob(jobId: string): Promise<void> {
    const db = await getDB();
    if (db) {
      try {
        await db.delete(PENDING_JOBS_STORE, jobId);
      } catch {}
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const remaining = this.getPendingJobsFallback().filter((j) => j.jobId !== jobId);
        localStorage.setItem('talkybean_pending_reading_jobs', JSON.stringify(remaining));
      } catch {}
    }
  },

  getPendingJobsFallback(): PendingReadingJobRecord[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem('talkybean_pending_reading_jobs');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
};
