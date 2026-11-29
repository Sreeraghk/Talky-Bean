import { AiService } from "./AiService";
import { ApiService, API_ENDPOINTS } from "./ApiService";
import { ReadingModule, ReadingExercise, ReadingQuestion, LanguageLevel } from "../types";
import { getPremadeFallbackPassage, extractDictionaryVocabulary } from "../data/readingPassages";
import { getReadingLengthProfile } from "../data/reading/types";
import { getLanguageConfig } from "../config/languages";
import { StorageService } from "./StorageService";
import { NATIVE_LANGUAGE_NAMES } from "./LocalizationService";
import { DictionaryService } from "./dictionary";
import { ReadingModuleStorage, PendingReadingJobRecord } from "../lib/readingModuleStorage";
import { UserService } from "./UserService";

const SCHEMA_TYPE = {
  OBJECT: "OBJECT",
  STRING: "STRING",
  ARRAY: "ARRAY",
  INTEGER: "INTEGER"
} as const;

export interface ReadingJobProgressEvent {
  jobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  stage: string;
  progress: number;
  expiresAt?: number;
}

export class ReadingService {
  private static STORAGE_KEY_PREFIX = 'langeasy_reading_modules_';

  private static TOPIC_POOL_50: string[] = [
    "Modern Architecture & Urban Design",
    "Digital Nomads & Future of Remote Work",
    "Quantum Computing & Next-Gen Tech",
    "Sustainable Fashion & Circular Textiles",
    "Silk Road & Historical Trade Networks",
    "Commercial Space Exploration & Astronomy",
    "Biomimicry in Modern Engineering",
    "Urban Gardening & Vertical Farming",
    "AI Ethics & Algorithmic Society",
    "Renewable Energy & Power Grid Transition",
    "Marine Biology & Ocean Conservation",
    "Archaeological Discoveries & Lost Civilizations",
    "Cybersecurity & Data Privacy in the Digital Era",
    "Culinary Innovations & Modern Gastronomy",
    "Autonomous Transportation & Electric Vehicles",
    "Ancient Philosophies for Daily Life",
    "Smart Cities & Intelligent Infrastructure",
    "Cognitive Psychology & Human Habit Loops",
    "Regenerative Agriculture & Soil Health",
    "History of Cartography & World Exploration",
    "Evolution of Global E-Commerce",
    "Virtual Reality in Modern Classrooms",
    "Music Therapy & Neurological Healing",
    "Renaissance Art & Architectural Masterpieces",
    "Micro-Living & Tiny House Movement",
    "Clean Water Infrastructure & Desalination",
    "Volcanology & Tectonic Earth Dynamics",
    "Circular Economy & Industrial Recycling",
    "History of Cryptography & Secret Codes",
    "Traditional Crafts & Artisanal Preservation",
    "Biotechnology & Modern Health Breakthroughs",
    "Glacier Retreat & Polar Ecosystem Studies",
    "Global Audio Renaissance & Podcast Culture",
    "Philosophy of Time & Human Perception",
    "Evolution of Writing Systems & Alphabet History",
    "Astrobiology & the Search for Extraterrestrial Life",
    "Eco-Friendly Tourism & Cultural Heritage",
    "Origami Mathematics in Spacecraft Design",
    "Neuroscience of Mindfulness & Concentration",
    "Minimalism & Consumerism Trends",
    "Solar Weather & Geomagnetic Phenomena",
    "Artisanal Fermentation & Food Science",
    "Mythologies & Folklore Across Cultures",
    "High-Speed Rail Networks & Future Transit",
    "Wildlife Corridors & Biodiversity Hotspots",
    "Drone Logistics & Next-Gen Delivery",
    "Endangered Language Preservation",
    "Zero-Waste Urban Infrastructure",
    "Ocean Plastic Interceptors & Marine Technology",
    "Deep Space Observatories & James Webb Insights"
  ];

  private static getNextUnvisitedTopic(languageCode: string, level: string, customTopic?: string): { topic: string; topicIndex: number } {
    if (customTopic && customTopic.trim()) {
      return { topic: customTopic.trim(), topicIndex: -1 };
    }

    const pool = this.TOPIC_POOL_50;
    const storageKey = `langeasy_visited_topics_${languageCode}_${level}`;
    let visitedIndices: number[] = [];

    if (typeof localStorage !== 'undefined') {
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) {
          visitedIndices = JSON.parse(stored);
          if (!Array.isArray(visitedIndices)) visitedIndices = [];
        }
      } catch {
        visitedIndices = [];
      }
    }

    let unvisited = pool.map((_, idx) => idx).filter(idx => !visitedIndices.includes(idx));

    if (unvisited.length === 0) {
      visitedIndices = [];
      unvisited = pool.map((_, idx) => idx);
    }

    const randomIndex = unvisited[Math.floor(Math.random() * unvisited.length)];
    visitedIndices.push(randomIndex);

    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(storageKey, JSON.stringify(visitedIndices));
      } catch (e) {
        console.warn("Could not persist visited topic indices:", e);
      }
    }

    return { topic: pool[randomIndex], topicIndex: randomIndex };
  }

  /**
   * Resilient JSON parser that handles markdown fencing, boundary extraction,
   * trailing commas, and truncated model outputs without naive curly-brace slicing.
   */
  static safeParseJson(raw: string): any {
    if (!raw || typeof raw !== 'string') {
      throw new Error("Empty or non-string model output.");
    }

    const trimmed = raw.trim();

    // 1. Remove markdown fences
    let clean = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    // 2. Direct JSON.parse
    try {
      return JSON.parse(clean);
    } catch {
      // Continue to structured extraction
    }

    // 3. Locate outer boundaries
    const firstObj = clean.indexOf('{');
    const firstArr = clean.indexOf('[');
    let startIdx = -1;
    let endIdx = -1;

    if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
      startIdx = firstObj;
      endIdx = clean.lastIndexOf('}');
    } else if (firstArr !== -1) {
      startIdx = firstArr;
      endIdx = clean.lastIndexOf(']');
    }

    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      const candidate = clean.substring(startIdx, endIdx + 1);
      try {
        return JSON.parse(candidate.replace(/,\s*([\]}])/g, '$1'));
      } catch {
        // Fall through to truncation repair
      }
    }

    // 4. Truncation repair: close strings and brackets safely using a LIFO delimiter stack
    try {
      let candidate = (startIdx !== -1) ? clean.substring(startIdx) : clean;
      candidate = candidate.replace(/,\s*$/, '');

      // Check open quotes and scan unescaped delimiters outside strings
      let inString = false;
      let isEscaped = false;
      const stack: string[] = [];

      for (let i = 0; i < candidate.length; i++) {
        const char = candidate[i];
        if (char === '\\' && inString) {
          isEscaped = !isEscaped;
          continue;
        }
        if (char === '"' && !isEscaped) {
          inString = !inString;
        } else if (!inString) {
          if (char === '{') stack.push('}');
          else if (char === '[') stack.push(']');
          else if (char === '}' || char === ']') {
            if (stack.length > 0 && stack[stack.length - 1] === char) {
              stack.pop();
            }
          }
        }
        isEscaped = false;
      }

      // If string was left open, close it
      if (inString) {
        candidate += '"';
      }

      // Remove any trailing commas that might now be invalid before closing brackets
      candidate = candidate.replace(/,\s*$/, '');

      // Close all remaining delimiters in reverse order of opening
      while (stack.length > 0) {
        candidate += stack.pop();
      }

      return JSON.parse(candidate.replace(/,\s*([\]}])/g, '$1'));
    } catch (e) {
      console.warn("[ReadingService] JSON recovery failed for raw snippet:", trimmed.slice(0, 160));
      throw new Error("Data sanitization failure. Response format was malformed.");
    }
  }

  /**
   * Sanitizes and validates questions into robust ReadingQuestion objects.
   * Guarantees at least 5 valid questions per exercise with valid answer keys and options.
   */
  private static sanitizeQuestions(rawQuestions: any[], type: 'mcq' | 'tf', langCode: string): ReadingQuestion[] {
    const defaultTfOptions = langCode === 'es' ? ['Verdadero', 'Falso'] :
      langCode === 'fr' ? ['Vrai', 'Faux'] :
      langCode === 'de' ? ['Richtig', 'Falsch'] :
      ['True', 'False'];

    const validList: ReadingQuestion[] = [];
    const list = Array.isArray(rawQuestions) ? rawQuestions : [];

    list.forEach((q: any, i: number) => {
      if (!q || typeof q !== 'object') return;
      const questionText = typeof q.question === 'string' && q.question.trim().length > 0
        ? q.question.trim()
        : `Comprehension Query ${i + 1}`;

      let options: string[] = [];
      if (type === 'tf') {
        options = Array.isArray(q.options) && q.options.length === 2
          ? q.options.map((o: any) => String(o).trim())
          : defaultTfOptions;
      } else {
        if (Array.isArray(q.options) && q.options.length >= 2) {
          options = q.options.map((opt: any) => String(opt || "").trim()).filter(Boolean);
        }
        if (options.length < 2) {
          options = ["Option A", "Option B", "Option C", "Option D"];
        }
      }

      let correctIdx = typeof q.correctAnswerIndex === 'number' ? Math.floor(q.correctAnswerIndex) : 0;
      if (correctIdx < 0 || correctIdx >= options.length) {
        correctIdx = 0;
      }

      const explanation = typeof q.explanation === 'string' && q.explanation.trim().length > 0
        ? q.explanation.trim()
        : "Refer to the reading passage to verify this statement.";

      validList.push({
        id: `q-${type}-${i}`,
        type: type === 'mcq' ? 'multiple-choice' : 'true-false',
        question: questionText,
        options,
        correctAnswerIndex: correctIdx,
        explanation,
        vocabularyHints: {}
      });
    });

    // Enforce 5 questions per exercise
    while (validList.length < 5) {
      const idx = validList.length;
      if (type === 'tf') {
        validList.push({
          id: `q-tf-${idx}`,
          type: 'true-false',
          question: `The passage provides authentic factual context for this topic.`,
          options: defaultTfOptions,
          correctAnswerIndex: 0,
          explanation: "The text provides educational context about the subject.",
          vocabularyHints: {}
        });
      } else {
        validList.push({
          id: `q-mcq-${idx}`,
          type: 'multiple-choice',
          question: `What is the central subject of this passage?`,
          options: ["The primary theme overview", "An unrelated matter", "A secondary footnote", "An incorrect detail"],
          correctAnswerIndex: 0,
          explanation: "The passage directly focuses on introducing and exploring this subject.",
          vocabularyHints: {}
        });
      }
    }

    return validList.slice(0, 5);
  }

  /**
   * Loads a verified precompiled fallback module matching the language and level.
   * Tracks recently selected fallback titles to avoid repetitive presentation.
   */
  static getPremadeFallbackModule(language: string, level: LanguageLevel, moduleNumber: number): ReadingModule | null {
    const storageKey = `langeasy_used_fallback_${language}_${level}`;
    let usedTitles: string[] = [];
    if (typeof localStorage !== 'undefined') {
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) usedTitles = JSON.parse(stored);
      } catch {
        usedTitles = [];
      }
    }

    const passage = getPremadeFallbackPassage(language, level, usedTitles);
    if (!passage) return null;

    if (typeof localStorage !== 'undefined') {
      try {
        if (!usedTitles.includes(passage.title)) {
          usedTitles.push(passage.title);
          localStorage.setItem(storageKey, JSON.stringify(usedTitles));
        }
      } catch (e) {
        console.warn("Could not persist used fallback titles:", e);
      }
    }

    const mcqQuestions: ReadingQuestion[] = (passage.mcqQuestions || []).map((q, idx) => ({
      id: `q-mcq-${idx}`,
      type: 'multiple-choice',
      question: q.question,
      options: q.options,
      correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0,
      vocabularyHints: {},
      explanation: q.explanation || "Refer to the text above."
    }));

    const tfDefaultOptions = language === 'es' ? ['Verdadero', 'Falso'] :
      language === 'fr' ? ['Vrai', 'Faux'] :
      language === 'de' ? ['Richtig', 'Falsch'] :
      ['True', 'False'];

    const tfQuestions: ReadingQuestion[] = (passage.tfQuestions || []).map((q, idx) => ({
      id: `q-tf-${idx}`,
      type: 'true-false',
      question: q.question,
      options: q.options || tfDefaultOptions,
      correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0,
      vocabularyHints: {},
      explanation: q.explanation || "Refer to the text above."
    }));

    const rawVocabHints = {
      ...extractDictionaryVocabulary(passage.text, language, 12, 500),
      ...(passage.vocabularyHints || {})
    };

    const module: ReadingModule = {
      id: `rm-${level}-${moduleNumber}-fallback-${Date.now()}`,
      level,
      moduleNumber,
      theme: passage.title,
      exercises: [
        {
          id: 'ex-0',
          passage: passage.text,
          questions: mcqQuestions,
          vocabularyHints: rawVocabHints,
          type: 'mcq'
        },
        {
          id: 'ex-1',
          passage: passage.text,
          questions: tfQuestions,
          vocabularyHints: rawVocabHints,
          type: 'tf'
        }
      ],
      isCompleted: false,
      maxScore: 10,
      createdAt: Date.now(),
      isFallback: true,
      fallbackNotice: 'Precompiled Master Library'
    };

    return module;
  }

  /**
   * Normalizes vocabulary hints into fast lookup keys (cleaned, verbatim, and multi-word tokens).
   */
  private static normalizeVocabularyHints(meanings: Record<string, string>): Record<string, string> {
    const normalizedHints: Record<string, string> = {};
    const cleanRegex = /[.,!?:;()„“"»«[\]/|\\—–\s]/g;

    Object.entries(meanings).forEach(([word, translation]) => {
      const lowerWord = word.toLowerCase().trim();
      const cleanWord = lowerWord.replace(cleanRegex, '');
      if (cleanWord && cleanWord.length > 1) {
        normalizedHints[cleanWord] = translation;
      }
      if (lowerWord && lowerWord.length > 1) {
        normalizedHints[lowerWord] = translation;
      }

      const parts = lowerWord.split(/\s+/);
      if (parts.length > 1) {
        const commonMarkers = new Set([
          'der', 'die', 'das', 'dem', 'den', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines', 'und', 'ist', 'sind',
          'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'et', 'est',
          'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'es',
          'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', "un'", 'e', 'è',
          'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'e', 'é',
          'the', 'a', 'an', 'and', 'is', 'are', 'to', 'of', 'in', 'on', 'at'
        ]);
        parts.forEach(part => {
          const cleanPart = part.replace(cleanRegex, '').trim();
          if (cleanPart.length > 2 && !commonMarkers.has(cleanPart)) {
            if (!normalizedHints[cleanPart]) {
              normalizedHints[cleanPart] = translation;
            }
          }
        });
      }
    });

    return normalizedHints;
  }

  /**
   * Enriches a server-generated ReadingModule using the on-device offline dictionary,
   * lemmatizer, and hybrid Stage C batching so interactive vocabulary tooltips work identically.
   */
  static async hydrateServerModuleWithLocalDictionary(
    rawModule: ReadingModule,
    language: string,
    nativeLang?: string
  ): Promise<ReadingModule> {
    const passage = rawModule?.exercises?.[0]?.passage || "";
    if (!passage) return rawModule;

    const targetNative = nativeLang || StorageService.load<string>('native_language', undefined, 'en');
    let vocabMeanings: Record<string, string> = {};
    try {
      vocabMeanings = await DictionaryService.extractPassageVocabulary(
        passage,
        language,
        targetNative,
        rawModule.level
      );
    } catch (err) {
      console.warn("[ReadingService] Dictionary vocabulary extraction notice:", err);
    }

    const fallbackTerms = extractDictionaryVocabulary(passage, language, 12, 800);
    const merged: Record<string, string> = { ...fallbackTerms, ...vocabMeanings };
    const normalizedHints = this.normalizeVocabularyHints(merged);

    return {
      ...rawModule,
      exercises: (rawModule.exercises || []).map((ex) => ({
        ...ex,
        vocabularyHints: {
          ...normalizedHints,
          ...(ex.vocabularyHints || {})
        }
      }))
    };
  }

  private static async authenticatedApiFetch(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<Response> {
    let response = await ApiService.fetch(endpoint, options);
    if (response.status === 401) {
      const refreshedHeaders = await ApiService.getAuthHeaders(
        (options.headers as Record<string, string>) || {},
        true
      );
      if (refreshedHeaders['Authorization']) {
        response = await fetch(ApiService.getEndpointUrl(endpoint), {
          ...options,
          headers: refreshedHeaders
        });
      }
    }
    return response;
  }

  /**
   * Enqueues an asynchronous reading module generation job on the backend (HTTP 202 Accepted).
   * Persists the returned jobId immediately into on-device IndexedDB for fetch-on-return resilience.
   */
  static async enqueueReadingModuleJob(
    level: LanguageLevel,
    language: string,
    moduleNumber: number,
    customTopic?: string
  ): Promise<{
    jobId: string;
    status: 'queued' | 'processing' | 'completed' | 'failed';
    stage: string;
    progress: number;
    expiresAt: number;
    deduplicated?: boolean;
  }> {
    const nativeLanguage = StorageService.load<string>('native_language', undefined, 'en');
    const resolvedGoals = await UserService.resolvePersonalGoals().catch(() => ({ goals: '' as string, aiAssessment: undefined as string | undefined }));
    const response = await this.authenticatedApiFetch(API_ENDPOINTS.READING_MODULES_GENERATE, {
      method: 'POST',
      body: JSON.stringify({
        level,
        language,
        moduleNumber,
        customTopic: customTopic?.trim() || undefined,
        personalGoals: resolvedGoals.goals || undefined,
        personalGoalsAssessment: resolvedGoals.aiAssessment || undefined,
        nativeLanguage
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err: any = new Error(data?.error || `Failed to enqueue reading job (HTTP ${response.status})`);
      err.status = response.status;
      err.code = data?.code || (response.status === 401 ? 'UNAUTHORIZED' : response.status === 403 && data?.requiresAgeConfirmation ? 'AGE_CONFIRMATION_REQUIRED' : response.status === 429 ? 'RATE_LIMITED' : 'ENQUEUE_ERROR');
      err.requiresAgeConfirmation = Boolean(data?.requiresAgeConfirmation);
      throw err;
    }

    const pendingRecord: PendingReadingJobRecord = {
      jobId: data.jobId,
      language,
      level,
      moduleNumber,
      customTopic: customTopic?.trim() || undefined,
      stage: data.stage || 'queued',
      progress: data.progress || 5,
      createdAt: Date.now(),
      expiresAt: data.expiresAt || (Date.now() + 24 * 60 * 60 * 1000)
    };
    await ReadingModuleStorage.savePendingJob(pendingRecord);

    return data;
  }

  /**
   * Polls a staged job via GET /api/reading-modules/:jobId.
   * Uses retainUntilAck=true so the client commits safely to IndexedDB before issuing DELETE cleanup.
   */
  static async fetchReadingModuleJob(
    jobId: string,
    retainUntilAck = true
  ): Promise<{
    jobId: string;
    status: 'queued' | 'processing' | 'completed' | 'failed';
    stage: string;
    progress: number;
    expiresAt?: number;
    module?: ReadingModule;
    metrics?: any;
    error?: string;
    errorCode?: string;
    errorStatus?: number;
  }> {
    const query = retainUntilAck ? '?retainUntilAck=true' : '';
    const response = await this.authenticatedApiFetch(
      `${API_ENDPOINTS.READING_MODULES_BASE}/${encodeURIComponent(jobId)}${query}`,
      { method: 'GET' }
    );

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err: any = new Error(data?.error || `Failed to fetch reading job (HTTP ${response.status})`);
      err.status = response.status;
      err.code = data?.code || (response.status === 404 ? 'JOB_NOT_FOUND_OR_EXPIRED' : 'FETCH_JOB_ERROR');
      throw err;
    }
    return data;
  }

  /**
   * Confirms on-device IndexedDB commit and immediately deletes the temporary server buffer copy.
   */
  static async acknowledgeAndDeleteServerJob(jobId: string): Promise<void> {
    try {
      await this.authenticatedApiFetch(
        `${API_ENDPOINTS.READING_MODULES_BASE}/${encodeURIComponent(jobId)}`,
        { method: 'DELETE' }
      );
    } catch (err) {
      console.warn(`[ReadingService] Non-fatal server buffer cleanup notice for ${jobId}:`, err);
    }
    await ReadingModuleStorage.removePendingJob(jobId);
  }

  /**
   * Fetch-on-return synchronization: checks both local pending jobIds in IndexedDB and the
   * server's 24-hour buffer list. Any completed module is downloaded, enriched with local
   * offline dictionary hints, saved permanently to IndexedDB, and deleted from the server buffer.
   */
  static async syncPendingJobsOnReturn(
    onModuleRecovered?: (language: string, module: ReadingModule, jobId: string) => void
  ): Promise<{ recovered: Array<{ language: string; module: ReadingModule; jobId: string }>; stillPending: PendingReadingJobRecord[] }> {
    const recovered: Array<{ language: string; module: ReadingModule; jobId: string }> = [];
    const stillPending: PendingReadingJobRecord[] = [];
    const seenJobIds = new Set<string>();

    const localPending = await ReadingModuleStorage.getPendingJobs();
    const candidates: PendingReadingJobRecord[] = [...localPending];
    localPending.forEach((j) => seenJobIds.add(j.jobId));

    // Also ask server for any completed/active jobs for this signed-in user (e.g., if tab closed immediately after POST)
    try {
      const res = await this.authenticatedApiFetch(API_ENDPOINTS.READING_MODULES_PENDING, { method: 'GET' });
      if (res.ok) {
        const data = await res.json().catch(() => ({ jobs: [] }));
        const serverJobs = Array.isArray(data?.jobs) ? data.jobs : [];
        for (const sj of serverJobs) {
          if (sj?.jobId && !seenJobIds.has(sj.jobId)) {
            seenJobIds.add(sj.jobId);
            const rec: PendingReadingJobRecord = {
              jobId: sj.jobId,
              language: sj.language,
              level: sj.level,
              moduleNumber: sj.moduleNumber,
              customTopic: sj.customTopic,
              stage: sj.stage,
              progress: sj.progress,
              createdAt: sj.createdAt || Date.now(),
              expiresAt: sj.expiresAt || (Date.now() + 24 * 60 * 60 * 1000)
            };
            candidates.push(rec);
            await ReadingModuleStorage.savePendingJob(rec);
          }
        }
      }
    } catch {
      // Ignore network/unauthenticated errors during background return sync
    }

    for (const pending of candidates) {
      try {
        const statusRes = await this.fetchReadingModuleJob(pending.jobId, true);

        if (statusRes.status === 'completed' && statusRes.module) {
          const hydrated = await this.hydrateServerModuleWithLocalDictionary(
            statusRes.module,
            pending.language
          );
          await this.saveModuleAsync(pending.language, hydrated);
          await this.acknowledgeAndDeleteServerJob(pending.jobId);
          recovered.push({ language: pending.language, module: hydrated, jobId: pending.jobId });
          if (onModuleRecovered) {
            onModuleRecovered(pending.language, hydrated, pending.jobId);
          }
        } else if (statusRes.status === 'failed') {
          await ReadingModuleStorage.removePendingJob(pending.jobId);
        } else {
          stillPending.push({
            ...pending,
            stage: statusRes.stage,
            progress: statusRes.progress
          });
        }
      } catch (err: any) {
        if (err?.status === 404 || err?.code === 'JOB_NOT_FOUND_OR_EXPIRED') {
          await ReadingModuleStorage.removePendingJob(pending.jobId);
        } else {
          stillPending.push(pending);
        }
      }
    }

    return { recovered, stillPending };
  }

  /**
   * Primary Production Async Pipeline:
   * 1. Enqueues job via POST /api/reading-modules/generate (HTTP 202 in milliseconds — never hits 120s timeout).
   * 2. Polls GET /api/reading-modules/:jobId?retainUntilAck=true until completed (with visibility wake-up).
   * 3. Hydrates interactive vocabulary hints via local offline dictionary & lemmatizer.
   * 4. Saves completed module permanently on-device (IndexedDB) and deletes the temporary server buffer copy.
   * 5. Gracefully falls back to precompiled library on transient outage (strictly preserving 401/403).
   */
  static async generateReadingModuleAsync(
    level: LanguageLevel,
    language: string,
    moduleNumber: number,
    customTopic?: string,
    onProgress?: (event: ReadingJobProgressEvent) => void,
    existingServerJobId?: string
  ): Promise<ReadingModule> {
    const langConfig = getLanguageConfig(language);
    const langName = langConfig.name;

    try {
      let jobId = existingServerJobId;
      let expiresAt = Date.now() + 24 * 60 * 60 * 1000;

      if (!jobId) {
        const enqueued = await this.enqueueReadingModuleJob(level, language, moduleNumber, customTopic);
        jobId = enqueued.jobId;
        expiresAt = enqueued.expiresAt;
        onProgress?.({
          jobId,
          status: enqueued.status,
          stage: enqueued.stage,
          progress: enqueued.progress,
          expiresAt
        });
      }

      const maxWaitMs = 6 * 60 * 1000; // Up to 6 minutes of lightweight polling (each GET takes <200ms)
      const pollStart = Date.now();
      let consecutiveNetworkErrors = 0;

      while (Date.now() - pollStart < maxWaitMs) {
        let statusRes;
        try {
          statusRes = await this.fetchReadingModuleJob(jobId, true);
          consecutiveNetworkErrors = 0;
        } catch (pollErr: any) {
          if (
            pollErr?.status === 401 ||
            pollErr?.status === 403 ||
            pollErr?.status === 404 ||
            pollErr?.code === 'JOB_NOT_FOUND_OR_EXPIRED'
          ) {
            throw pollErr;
          }
          consecutiveNetworkErrors++;
          if (consecutiveNetworkErrors >= 5) {
            throw pollErr;
          }
          await this.sleepWithVisibilityWake(3000);
          continue;
        }

        onProgress?.({
          jobId,
          status: statusRes.status,
          stage: statusRes.stage,
          progress: statusRes.progress,
          expiresAt: statusRes.expiresAt || expiresAt
        });

        if (statusRes.status === 'completed' && statusRes.module) {
          const hydrated = await this.hydrateServerModuleWithLocalDictionary(
            statusRes.module,
            language
          );
          // Commit permanently on-device in IndexedDB BEFORE deleting the server staging copy
          await this.saveModuleAsync(language, hydrated);
          await this.acknowledgeAndDeleteServerJob(jobId);
          return hydrated;
        }

        if (statusRes.status === 'failed') {
          await ReadingModuleStorage.removePendingJob(jobId);
          const failErr: any = new Error(statusRes.error || "Reading module generation failed.");
          failErr.code = statusRes.errorCode || 'GENERATION_FAILED';
          failErr.status = statusRes.errorStatus || 500;
          throw failErr;
        }

        const elapsed = Date.now() - pollStart;
        const pollDelayMs = elapsed < 20000 ? 2200 : 3500;
        await this.sleepWithVisibilityWake(pollDelayMs);
      }

      const timeoutErr: any = new Error("Reading module is still generating in the background. It will appear automatically when you return.");
      timeoutErr.code = 'POLL_TIMEOUT_STILL_RUNNING';
      timeoutErr.status = 504;
      throw timeoutErr;
    } catch (error: any) {
      // Strictly preserve Authentication (401) and 18+ Age Eligibility (403)
      if (
        error?.status === 401 ||
        error?.status === 403 ||
        error?.code === 'UNAUTHORIZED' ||
        error?.code === 'AGE_CONFIRMATION_REQUIRED' ||
        error?.requiresAgeConfirmation
      ) {
        throw error;
      }

      // If still running on server, keep pending job tracked without overwriting with fallback
      if (error?.code === 'POLL_TIMEOUT_STILL_RUNNING') {
        throw error;
      }

      const fallbackModule = this.getPremadeFallbackModule(language, level, moduleNumber);
      if (fallbackModule) {
        console.warn(`[ReadingService] Async generation unavailable (${error?.message}); seamless precompiled fallback activated: "${fallbackModule.theme}"`);
        await this.saveModuleAsync(language, fallbackModule);
        return fallbackModule;
      }

      const noFallbackErr: any = new Error(
        `AI generation service is temporarily unavailable (${error?.message || 'rate limit or timeout'}), and no precompiled fallback passage is available for ${langName} at level ${level}. Please try again shortly.`
      );
      noFallbackErr.code = error?.code || 'NO_FALLBACK';
      noFallbackErr.status = error?.status || 503;
      throw noFallbackErr;
    }
  }

  private static sleepWithVisibilityWake(ms: number): Promise<void> {
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisible);
        }
        resolve();
      };
      const onVisible = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          done();
        }
      };
      const timer = setTimeout(done, ms);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisible);
      }
    });
  }

  /**
   * Generates a complete ReadingModule (direct chunked fallback path / test compatibility).
   * Interactive web & mobile clients use `generateReadingModuleAsync` (HTTP 202 + 24h temp buffer + IndexedDB).
   */
  static async generateReadingModule(
    level: LanguageLevel,
    language: string,
    moduleNumber: number,
    customTopic?: string
  ): Promise<ReadingModule> {
    const langConfig = getLanguageConfig(language);
    const langName = langConfig.name;
    const levelConfig = langConfig.levels.find(l => l.code === level);
    const levelName = levelConfig?.name || level;
    const framework = langConfig.framework;

    let theme = customTopic || `Module ${moduleNumber}`;
    let baseText = "";

    try {
      const resolvedGoals = await UserService.resolvePersonalGoals().catch(() => ({ goals: '' as string, aiAssessment: undefined as string | undefined }));

      // Step 1: Generate passage once
      const retrievalResult = await this.executeChunkTask({
        task_type: "retrieve_passage",
        level,
        levelName,
        framework,
        language: langName,
        languageCode: language,
        module_index: moduleNumber,
        customTopic,
        personalGoals: resolvedGoals.goals || undefined,
        personalGoalsAssessment: resolvedGoals.aiAssessment || undefined,
        seed: Date.now()
      });

      theme = retrievalResult.title || theme;
      baseText = (retrievalResult.text || "").trim();

      if (!baseText || baseText.length < 50) {
        throw new Error("Retrieved passage is too short or empty.");
      }

      console.log(`[ReadingService] Retrieved passage: "${theme}". Launching intelligent dictionary-first vocabulary & questions pipeline.`);

      // Step 2: Intelligent Dictionary-First Vocabulary Processing & Questions Generation
      const nativeLang = StorageService.load<string>('native_language', undefined, 'en');
      const [vocabMeanings, questionsOutcome] = await Promise.all([
        DictionaryService.extractPassageVocabulary(baseText, language, nativeLang, level),
        this.executeChunkTask({
          task_type: "generate_all_questions",
          passage: baseText,
          languageCode: language,
          language: langName,
          level,
          personalGoals: resolvedGoals.goals || undefined
        }).then(val => ({ status: 'fulfilled' as const, value: val })).catch(err => ({ status: 'rejected' as const, reason: err }))
      ]);

      // Step 3: Populate vocabulary hints from dictionary pipeline across full passage
      const meanings: Record<string, string> = { ...vocabMeanings };

      const fallbackTerms = extractDictionaryVocabulary(baseText, language, 12, 800);
      Object.entries(fallbackTerms).forEach(([w, t]) => {
        if (!meanings[w]) meanings[w] = t;
      });

      // Step 4: Process questions with single bounded recovery if initial questions call failed
      let rawMcq: any[] = [];
      let rawTf: any[] = [];

      if (questionsOutcome.status === 'fulfilled' && questionsOutcome.value) {
        rawMcq = questionsOutcome.value.mcqQuestions || [];
        rawTf = questionsOutcome.value.tfQuestions || [];
      } else {
        console.warn("[ReadingService] Initial question generation failed; running single bounded retry...");
        try {
          const retryResult = await this.executeChunkTask({
            task_type: "generate_all_questions",
            passage: baseText,
            languageCode: language,
            language: langName,
            level,
            personalGoals: resolvedGoals.goals || undefined
          }, 1);
          rawMcq = retryResult?.mcqQuestions || [];
          rawTf = retryResult?.tfQuestions || [];
        } catch (retryErr) {
          console.warn("[ReadingService] Question generation retry failed; synthesizing comprehension questions from passage text.", retryErr);
          rawMcq = [];
          rawTf = [];
        }
      }

      const mcqQuestions = this.sanitizeQuestions(rawMcq, 'mcq', language);
      const tfQuestions = this.sanitizeQuestions(rawTf, 'tf', language);

      // Step 5: Normalize vocabulary hints for interactive token lookup
      const normalizedHints = this.normalizeVocabularyHints(meanings);

      const module: ReadingModule = {
        id: `rm-${level}-${moduleNumber}-${Date.now()}`,
        level,
        moduleNumber,
        theme,
        exercises: [
          {
            id: 'ex-0',
            passage: baseText,
            questions: mcqQuestions,
            vocabularyHints: normalizedHints,
            type: 'mcq'
          },
          {
            id: 'ex-1',
            passage: baseText,
            questions: tfQuestions,
            vocabularyHints: normalizedHints,
            type: 'tf'
          }
        ],
        isCompleted: false,
        maxScore: 10,
        createdAt: Date.now()
      };

      return module;
    } catch (error: any) {
      // Do NOT bypass Authentication (401) or 18+ Age Eligibility (403)
      if (
        error?.status === 401 ||
        error?.status === 403 ||
        error?.code === 'UNAUTHORIZED' ||
        error?.code === 'AGE_CONFIRMATION_REQUIRED' ||
        error?.requiresAgeConfirmation
      ) {
        throw error;
      }

      // Check if we can gracefully fallback to precompiled authentic passages
      const fallbackModule = this.getPremadeFallbackModule(language, level, moduleNumber);
      if (fallbackModule) {
        console.warn(`[ReadingService] Live generation rate-limited/busy; seamless precompiled fallback activated: "${fallbackModule.theme}"`);
        return fallbackModule;
      }

      console.warn("[ReadingService] AI generation failure and no fallback available:", error?.message || error);
      // If no precompiled passage exists for requested language / level, throw recoverable error
      const noFallbackErr: any = new Error(
        `AI generation service is temporarily unavailable (${error?.message || 'rate limit or timeout'}), and no precompiled fallback passage is available for ${langName} at level ${level}. Please try again shortly.`
      );
      noFallbackErr.code = error?.code || 'NO_FALLBACK';
      noFallbackErr.status = error?.status || 503;
      throw noFallbackErr;
    }
  }

  private static async executeChunkTask(params: any, retries = 2): Promise<any> {
    const ai = AiService.getClient();
    const modelName = AiService.getModelName();
    const nativeLang = StorageService.load<string>('native_language', undefined, 'en');
    const nativeName = NATIVE_LANGUAGE_NAMES[nativeLang] || 'English';

    let schema: any;
    let taskSpecificPrompt = "";

    const LANGUAGE_SOURCES: Record<string, string> = {
      'es': 'CVC Cervantes (Lecturas Paso a Paso)',
      'fr': 'TV5Monde (Apprendre) / Lawless French',
      'it': 'Online Italian Club / Easy Italian News',
      'pt': 'Instituto Camões (e-Learning) / Practice Portuguese',
      'zh': 'HSKReading.com / ChineseGradedReader',
      'ko': 'TOPIK Guide / TTMIK Reading Stories',
      'ja': 'NHK News Web Easy / Bento Japanese (JLPT)',
      'ru': 'Lingua.com (Russian) / RT Learn Russian',
      'ga': 'Nuacht Mhall / Foras na Gaeilge',
      'fi': 'Yle Uutiset Selkosuomeksi / Gimara',
      'de': 'German.net, Deutsche Welle (DW), Spiegel, Zeit Online'
    };

    const targetSource = LANGUAGE_SOURCES[params.languageCode] || 'Generic authentic literature and news sources';

    switch (params.task_type) {
      case 'retrieve_passage': {
        const { topic: chosenTopic } = this.getNextUnvisitedTopic(
          params.languageCode,
          params.level,
          params.customTopic
        );

        const lengthProfile = getReadingLengthProfile(params.languageCode, params.level);
        const isExtendedTier = ['B1', 'B2', 'C1'].includes(lengthProfile.normalizedTier);
        const personalGoals = typeof params.personalGoals === 'string' ? params.personalGoals.trim() : '';
        const personalGoalsAssessment = typeof params.personalGoalsAssessment === 'string' ? params.personalGoalsAssessment.trim() : '';

        const topPriorityGoalBlock = personalGoals
          ? `
          [TOP-PRIORITY PERSONALIZATION DIRECTIVE — 40% MANDATORY USER GOAL CONTENT]:
          USER PERSONAL LEARNING GOAL (HIGHEST PRIORITY): "${personalGoals}"
          ${personalGoalsAssessment ? `LEARNER PROFILE SUMMARY: "${personalGoalsAssessment}"` : ''}
          MANDATORY CONTENT RATIO (40% USER GOAL / 60% CORE MODULE TOPIC):
          - Exactly ~40% of this reading article's substance (themes, real-world scenarios, examples, and domain vocabulary) MUST directly connect to the user's Personal Learning Goal above.
          - The remaining ~60% covers the core module topic ("${chosenTopic}") naturally at level ${params.level}.
          - Blend the 40% goal-aligned content seamlessly across the article so the experience feels deeply tailored to the learner's real-world objective.
          `
          : '';

        taskSpecificPrompt = `${topPriorityGoalBlock}
          TASK: Write a fresh, authentic news or feature article in ${params.language} focused on the topic: "${chosenTopic}".
          PUBLICATION STYLE: Modeled after premier open-source media outlets in ${params.language} (such as ${targetSource}).
          FRAMEWORK: ${params.framework}
          LEVEL TARGET: ${params.levelName} (${params.level} — equivalent to CEFR ${lengthProfile.normalizedTier})

          [LEVEL LENGTH & STYLE SPECIFICATION]:
          - Target Length: Approximately ${lengthProfile.minLength}-${lengthProfile.maxLength} ${lengthProfile.unit}.
          - Paragraph Structure: Organize the article into ${lengthProfile.paragraphGuidance}.
          - Linguistic Profile (${lengthProfile.normalizedTier}): ${lengthProfile.styleGuidance}
          ${isExtendedTier ? `- Depth & Flow: Develop the topic naturally across paragraphs (context, key developments, expert perspectives or implications, and conclusion) so the article reaches the target length organically without padding or repetition.` : ''}

          [EDITORIAL MANDATE]:
          1. The article MUST sound like a real, contemporary feature report published by an open media network in ${params.language}.
          2. The content MUST be cohesive, informative, and tailored precisely to level ${params.level} (CEFR ${lengthProfile.normalizedTier}).
          3. Do NOT repeat fixed canned passages — generate a fresh, unique article with high educational vocabulary value.
          4. Separate paragraphs cleanly using double newlines (\\n\\n) inside the "text" field.
          5. Provide a compelling headline in ${params.language} for the output title.

          OUTPUT SCHEMA: { "title": "Headline in ${params.language}", "text": "Full article text in ${params.language}" }
        `;
        schema = {
          type: SCHEMA_TYPE.OBJECT,
          properties: {
            title: { type: SCHEMA_TYPE.STRING },
            text: { type: SCHEMA_TYPE.STRING }
          },
          required: ["title", "text"]
        };
        break;
      }

      case 'extract_and_translate': {
        taskSpecificPrompt = `
          TASK: High-Density Educational Vocabulary Extraction.
          MANDATE:
          1. Identify key nouns, verbs, adjectives, and educational words from the passage.
          2. Extract up to 40-60 distinct, important vocabulary terms exactly as inflected in the passage.
          3. Provide concise 1-2 word ${nativeName} translations based on context.
          4. Exclude extremely basic function words (articles, basic prepositions).

          INPUT PASSAGE: ${params.passage}
          OUTPUT SCHEMA: { "items": [ { "original": "...", "translation": "..." }, ... ] }
        `;
        schema = {
          type: SCHEMA_TYPE.OBJECT,
          properties: {
            items: {
              type: SCHEMA_TYPE.ARRAY,
              items: {
                type: SCHEMA_TYPE.OBJECT,
                properties: {
                  original: { type: SCHEMA_TYPE.STRING },
                  translation: { type: SCHEMA_TYPE.STRING }
                },
                required: ["original", "translation"]
              }
            }
          },
          required: ["items"]
        };
        break;
      }

      case 'generate_all_questions': {
        const tfOptionLabels = params.languageCode === 'es' ? '["Verdadero", "Falso"]' :
          params.languageCode === 'fr' ? '["Vrai", "Faux"]' :
          params.languageCode === 'de' ? '["Richtig", "Falsch"]' :
          '["True", "False"]';
        const personalGoalsQ = typeof params.personalGoals === 'string' ? params.personalGoals.trim() : '';
        const topPriorityQuestionGoalBlock = personalGoalsQ
          ? `
          [TOP-PRIORITY PERSONALIZATION DIRECTIVE — 40% GOAL-ALIGNED ASSESSMENT]:
          USER PERSONAL LEARNING GOAL: "${personalGoalsQ}"
          - Ensure ~40% of the questions (2 of 5 MCQ AND 2 of 5 True/False) directly test comprehension of details, vocabulary, and scenarios in the passage tied to the user's Personal Learning Goal.
          `
          : '';

        taskSpecificPrompt = `${topPriorityQuestionGoalBlock}
          TASK: Comprehension Question Generation for the following ${params.level} text in ${params.language}.
          REQUIREMENTS:
          1. Generate EXACTLY 5 Multiple Choice questions ("mcqQuestions") based on the text.
             - Each question MUST have exactly 4 plausible options in ${params.language}.
             - "correctAnswerIndex" MUST be an integer 0, 1, 2, or 3 corresponding to the correct option.
             - "explanation" MUST cite and explain the exact textual reason in ${params.language}.
          2. Generate EXACTLY 5 True/False questions ("tfQuestions") based on the text.
             - Each question MUST have options ${tfOptionLabels}.
             - "correctAnswerIndex" MUST be 0 (True) or 1 (False).
             - "explanation" MUST provide the exact proof from the text in ${params.language}.
          3. Questions must test reading comprehension appropriate for ${params.level}.

          INPUT PASSAGE: ${params.passage}
        `;
        schema = {
          type: SCHEMA_TYPE.OBJECT,
          properties: {
            mcqQuestions: {
              type: SCHEMA_TYPE.ARRAY,
              items: {
                type: SCHEMA_TYPE.OBJECT,
                properties: {
                  question: { type: SCHEMA_TYPE.STRING },
                  options: { type: SCHEMA_TYPE.ARRAY, items: { type: SCHEMA_TYPE.STRING } },
                  correctAnswerIndex: { type: SCHEMA_TYPE.INTEGER },
                  explanation: { type: SCHEMA_TYPE.STRING }
                },
                required: ["question", "options", "correctAnswerIndex", "explanation"]
              }
            },
            tfQuestions: {
              type: SCHEMA_TYPE.ARRAY,
              items: {
                type: SCHEMA_TYPE.OBJECT,
                properties: {
                  question: { type: SCHEMA_TYPE.STRING },
                  options: { type: SCHEMA_TYPE.ARRAY, items: { type: SCHEMA_TYPE.STRING } },
                  correctAnswerIndex: { type: SCHEMA_TYPE.INTEGER },
                  explanation: { type: SCHEMA_TYPE.STRING }
                },
                required: ["question", "options", "correctAnswerIndex", "explanation"]
              }
            }
          },
          required: ["mcqQuestions", "tfQuestions"]
        };
        break;
      }

      case 'translate_single': {
        taskSpecificPrompt = `
          TASK: Provide a concise translation for the single word "${params.word}".
          LANGUAGE: ${params.language}
          OUTPUT SCHEMA: { "translation": "..." }
        `;
        schema = {
          type: SCHEMA_TYPE.OBJECT,
          properties: { translation: { type: SCHEMA_TYPE.STRING } },
          required: ["translation"]
        };
        break;
      }

      default:
        throw new Error(`Unsupported task type: ${params.task_type}`);
    }

    const prompt = `
      ROLE: Educational API endpoint for "Talky Bean". Response must be direct JSON.
      CORE DIRECTIVES:
      1. Single-Chunk Execution: Generate ONLY exactly what is requested.
      2. Content Safety: Strictly educational.
      3. Structural Stability: Output EXACTLY one valid, sanitised JSON object matching schema.
      
      ${taskSpecificPrompt}
    `;

    try {
      const result = await ai.models.generateContent({
        model: modelName,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        isLongForm: true,
        timeoutMs: 300000,
        config: {
          responseMimeType: "application/json",
          responseSchema: schema
        }
      });

      const text = result.text || "";
      return this.safeParseJson(text);
    } catch (error: any) {
      // Do NOT retry permanent errors (401, 403, invalid args)
      if (
        error?.status === 401 ||
        error?.status === 403 ||
        error?.code === 'UNAUTHORIZED' ||
        error?.code === 'AGE_CONFIRMATION_REQUIRED' ||
        error?.requiresAgeConfirmation
      ) {
        throw error;
      }

      const errorStr = JSON.stringify(error) + " " + (error?.message || "");

      // Fail fast on 503, UNAVAILABLE, or CIRCUIT_BREAKER_OPEN so precompiled fallback is served immediately
      if (
        error?.status === 503 ||
        error?.code === 'CIRCUIT_BREAKER_OPEN' ||
        error?.code === 'UNAVAILABLE' ||
        errorStr.includes("CIRCUIT_BREAKER_OPEN") ||
        errorStr.includes("503") ||
        errorStr.includes("UNAVAILABLE")
      ) {
        throw error;
      }

      // Do NOT retry 429 quota exhaustion
      if (error?.status === 429 || errorStr.includes("429") || errorStr.includes("RESOURCE_EXHAUSTED")) {
        throw error;
      }

      // Reserve exponential backoff with jitter strictly for transient socket/network drops
      const isNetworkRetryable =
        errorStr.includes("Rpc failed") ||
        errorStr.includes("xhr error") ||
        errorStr.includes("timeout") ||
        errorStr.includes("NetworkError") ||
        errorStr.includes("Failed to fetch") ||
        errorStr.includes("ECONNRESET") ||
        errorStr.includes("ETIMEDOUT");

      if (retries > 0 && isNetworkRetryable) {
        const jitter = Math.floor(Math.random() * 250);
        const backoffMs = 1200 * (3 - retries) + jitter;
        console.warn(`[ReadingService] Transient network error. Retrying in ${backoffMs}ms... (${retries} retries left)`);
        await new Promise(r => setTimeout(r, backoffMs));
        return this.executeChunkTask(params, retries - 1);
      }
      throw error;
    }
  }

  static async translateWord(word: string, languageCode: string): Promise<string> {
    const cleanWord = word.toLowerCase().trim().replace(/[.,!?:;()„“"»«[\]/]/g, '');

    // Check offline dictionary & lemmatizer first to eliminate API overhead
    try {
      const dictResult = await DictionaryService.lookupWord(languageCode, cleanWord);
      if (dictResult && dictResult.translation) {
        return dictResult.translation;
      }
    } catch {
      // Continue to AI lookup on lookup exception
    }

    const ai = AiService.getClient();
    const modelName = AiService.getModelName();

    const langConfig = getLanguageConfig(languageCode);
    const sourceLang = langConfig.name;
    const nativeLangCode = StorageService.load<string>('native_language', undefined, 'en');
    const targetLang = NATIVE_LANGUAGE_NAMES[nativeLangCode] || 'English';

    const prompt = `Translate this ${sourceLang} word to ${targetLang}: ${cleanWord}. Return ONLY the direct translation, 1-2 words tops.`;

    try {
      const result = await ai.models.generateContent({
        model: modelName,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          maxOutputTokens: 10
        }
      });

      const text = result.text || "";
      if (text) return text.trim().replace(/[.]/g, '');
    } catch (err) {
      console.warn(`[ReadingService] Translation failed`, err);
    }

    return "Error";
  }

  /**
   * Ensures that a module and all its exercises have adequate vocabulary hints.
   * If hints are missing or sparse (< 6 items), automatically populates them from the dictionary.
   */
  static ensureModuleVocabulary(module: ReadingModule, language: string): ReadingModule {
    if (!module || !Array.isArray(module.exercises)) return module;
    let modified = false;

    const updatedExercises = module.exercises.map(ex => {
      const hintCount = ex.vocabularyHints ? Object.keys(ex.vocabularyHints).length : 0;
      if (hintCount < 6 && ex.passage) {
        modified = true;
        const dictHints = extractDictionaryVocabulary(ex.passage, language, 12, 25);
        return {
          ...ex,
          vocabularyHints: { ...(ex.vocabularyHints || {}), ...dictHints }
        };
      }
      return ex;
    });

    if (modified) {
      return { ...module, exercises: updatedExercises };
    }
    return module;
  }

  /**
   * Hydrates on-device IndexedDB reading modules for a language (with legacy localStorage migration).
   */
  static async hydrateLocalModules(language: string): Promise<ReadingModule[]> {
    const raw = await ReadingModuleStorage.hydrateLanguage(language);
    return raw.map((m) => this.ensureModuleVocabulary(m, language));
  }

  static getSavedModules(language: string): ReadingModule[] {
    try {
      const saved = ReadingModuleStorage.getModulesSync(language);
      return saved.map((m) => this.ensureModuleVocabulary(m, language));
    } catch {
      return [];
    }
  }

  static async saveModuleAsync(language: string, module: ReadingModule): Promise<ReadingModule[]> {
    const enrichedModule = this.ensureModuleVocabulary(module, language);
    return ReadingModuleStorage.saveModule(language, enrichedModule);
  }

  static saveModule(language: string, module: ReadingModule) {
    const enrichedModule = this.ensureModuleVocabulary(module, language);
    void ReadingModuleStorage.saveModule(language, enrichedModule);
  }

  static deleteModule(language: string, moduleId: string) {
    void ReadingModuleStorage.deleteModule(language, moduleId);
  }
}
