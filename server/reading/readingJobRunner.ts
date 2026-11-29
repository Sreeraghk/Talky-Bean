import crypto from "crypto";
import { GoogleGenAI, Type } from "@google/genai";
import { getReadingLengthProfile } from "../../src/data/reading/types";
import { GeminiContextCacheManager, ContextCacheResolution } from "./contextCacheManager";
import {
  TempReadingModuleStore,
  ReadingJobRecord,
  GeneratedReadingModulePayload,
  GeneratedReadingQuestionPayload
} from "./tempModuleStore";

/**
 * Lightweight, zero-dependency FIFO concurrency-bounded async queue.
 * Compatible with both ESM (`tsx server.ts`) and bundled CJS (`dist/server.cjs`).
 */
class BoundedAsyncQueue {
  private readonly concurrency: number;
  private activeCount = 0;
  private readonly waiting: Array<() => void> = [];

  constructor(options: { concurrency: number }) {
    this.concurrency = Math.max(1, Math.floor(options.concurrency || 1));
  }

  public get size(): number {
    return this.waiting.length;
  }

  public get pending(): number {
    return this.activeCount;
  }

  public add<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const execute = () => {
        this.activeCount += 1;
        Promise.resolve()
          .then(() => task())
          .then(resolve, reject)
          .finally(() => {
            this.activeCount -= 1;
            const next = this.waiting.shift();
            if (next) {
              next();
            }
          });
      };

      if (this.activeCount < this.concurrency) {
        execute();
      } else {
        this.waiting.push(execute);
      }
    });
  }
}

const LANGUAGE_META: Record<string, { name: string; framework: string; sources: string; tfOptions: [string, string] }> = {
  de: { name: "German", framework: "CEFR", sources: "German.net, Deutsche Welle (DW), Spiegel, Zeit Online", tfOptions: ["Richtig", "Falsch"] },
  fr: { name: "French", framework: "CEFR", sources: "TV5Monde (Apprendre) / Lawless French", tfOptions: ["Vrai", "Faux"] },
  es: { name: "Spanish", framework: "CEFR", sources: "CVC Cervantes (Lecturas Paso a Paso)", tfOptions: ["Verdadero", "Falso"] },
  it: { name: "Italian", framework: "CEFR", sources: "Online Italian Club / Easy Italian News", tfOptions: ["True", "False"] },
  pt: { name: "Portuguese", framework: "CEFR", sources: "Instituto Camões (e-Learning) / Practice Portuguese", tfOptions: ["True", "False"] },
  zh: { name: "Mandarin Chinese", framework: "HSK 3.0", sources: "HSKReading.com / ChineseGradedReader", tfOptions: ["True", "False"] },
  ko: { name: "Korean", framework: "TOPIK", sources: "TOPIK Guide / TTMIK Reading Stories", tfOptions: ["True", "False"] },
  ja: { name: "Japanese", framework: "JLPT", sources: "NHK News Web Easy / Bento Japanese (JLPT)", tfOptions: ["True", "False"] },
  ru: { name: "Russian", framework: "TORFL", sources: "Lingua.com (Russian) / RT Learn Russian", tfOptions: ["True", "False"] },
  ga: { name: "Irish", framework: "CEFR", sources: "Nuacht Mhall / Foras na Gaeilge", tfOptions: ["True", "False"] },
  fi: { name: "Finnish", framework: "YKI", sources: "Yle Uutiset Selkosuomeksi / Gimara", tfOptions: ["True", "False"] },
  en: { name: "English", framework: "CEFR", sources: "BBC Learning English / The Guardian Features", tfOptions: ["True", "False"] }
};

const SERVER_TOPIC_POOL: string[] = [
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

export interface ReadingJobRunnerDeps {
  getAiClient: () => GoogleGenAI;
  getCandidateModelChain: (requestedModel?: string) => string[];
  isModelDecommissioned: (model: string) => boolean;
  recordModelSuccess: (model: string, latencyMs: number) => void;
  recordModelFailure: (model: string, err: any, latencyMs: number) => void;
  recordCircuitSuccess: () => void;
  recordCircuit503Cascade: () => void;
  is503Error: (err: any) => boolean;
  is429Error: (err: any) => boolean;
  is402Error: (err: any) => boolean;
  recordTokenUsage: (userId: string, totalTokens: number) => void;
}

/**
 * Concurrency-bounded Reading Module Job Runner.
 *
 * - Caps simultaneous outbound Gemini generation jobs via `GEMINI_CONCURRENCY` (default: 5).
 * - Splits each reading module into fast, checkpointed stages so NO single Gemini call
 *   ever approaches the hosting platform's 120-second timeout (`GEMINI_STAGE_TIMEOUT_MS`, default: 55s).
 * - Integrates GeminiContextCacheManager for static rubric token savings with safe fallback.
 * - Handles retries with exponential backoff + jitter on transient 429/5xx/network errors.
 */
export class ReadingModuleJobRunner {
  private readonly queue: BoundedAsyncQueue;
  private readonly concurrency: number;
  private readonly stageTimeoutMs: number;
  private readonly maxStageRetries: number;
  private readonly store: TempReadingModuleStore;
  private readonly cacheManager: GeminiContextCacheManager;
  private readonly deps: ReadingJobRunnerDeps;

  constructor(
    store: TempReadingModuleStore,
    cacheManager: GeminiContextCacheManager,
    deps: ReadingJobRunnerDeps
  ) {
    const parsedConcurrency = parseInt(process.env.GEMINI_CONCURRENCY || "5", 10);
    this.concurrency = Number.isFinite(parsedConcurrency) && parsedConcurrency >= 1
      ? Math.min(parsedConcurrency, 25)
      : 5;

    // Keep every single stage call strictly below the 120s host timeout (default 55s per stage)
    const parsedStageTimeout = parseInt(process.env.GEMINI_STAGE_TIMEOUT_MS || "55000", 10);
    this.stageTimeoutMs = Number.isFinite(parsedStageTimeout) && parsedStageTimeout >= 10000
      ? Math.min(parsedStageTimeout, 95000)
      : 55000;

    const parsedRetries = parseInt(process.env.GEMINI_STAGE_MAX_RETRIES || "2", 10);
    this.maxStageRetries = Number.isFinite(parsedRetries) && parsedRetries >= 0
      ? Math.min(parsedRetries, 4)
      : 2;

    this.queue = new BoundedAsyncQueue({ concurrency: this.concurrency });
    this.store = store;
    this.cacheManager = cacheManager;
    this.deps = deps;

    console.log(
      `[ReadingJobRunner] Initialized job queue (concurrency=${this.concurrency}, ` +
      `stageTimeoutMs=${this.stageTimeoutMs}ms, maxStageRetries=${this.maxStageRetries})`
    );
  }

  public getQueueMetrics(): { concurrency: number; size: number; pending: number } {
    return {
      concurrency: this.concurrency,
      size: this.queue.size,
      pending: this.queue.pending
    };
  }

  /**
   * Enqueues a reading module generation job to run asynchronously in the background.
   * Returns immediately so the HTTP 202 response closes in milliseconds.
   */
  public enqueue(job: ReadingJobRecord): void {
    this.queue.add(async () => {
      await this.executeJob(job.jobId);
    }).catch((err) => {
      console.error(`[ReadingJobRunner] Unhandled queue error for ${job.jobId}:`, err);
    });
  }

  private async executeJob(jobId: string): Promise<void> {
    const job = this.store.get(jobId);
    if (!job) return;

    const jobStart = Date.now();
    const langCode = (job.language || "de").toLowerCase().trim();
    const langMeta = LANGUAGE_META[langCode] || {
      name: langCode.toUpperCase(),
      framework: "CEFR",
      sources: "Authentic open-access journalism and educational publications",
      tfOptions: ["True", "False"] as [string, string]
    };

    const lengthProfile = getReadingLengthProfile(langCode, job.level);
    const isExtendedTier = ["B1", "B2", "C1"].includes(lengthProfile.normalizedTier);
    const chosenTopic = (job.customTopic && job.customTopic.trim())
      ? job.customTopic.trim()
      : SERVER_TOPIC_POOL[crypto.randomInt(0, SERVER_TOPIC_POOL.length)];

    let totalTokensUsed = 0;
    let cachedTokensUsed = 0;
    let lastCacheStatus = "bypass_disabled";

    try {
      // =====================================================================
      // STAGE 1: Passage Generation (fast, bounded <= stageTimeoutMs)
      // =====================================================================
      this.store.update(jobId, {
        status: "processing",
        stage: "generating_passage",
        progress: 20
      });

      const stage1Start = Date.now();
      const personalGoals = (job.personalGoals || "").trim();
      const personalGoalsAssessment = (job.personalGoalsAssessment || "").trim();

      const topPriorityGoalDirectiveStage1 = personalGoals
        ? `[TOP-PRIORITY PERSONALIZATION DIRECTIVE — 40% MANDATORY USER GOAL CONTENT]:
USER PERSONAL LEARNING GOAL (HIGHEST PRIORITY): "${personalGoals}"
${personalGoalsAssessment ? `LEARNER PROFILE SUMMARY: "${personalGoalsAssessment}"` : ""}
MANDATORY CONTENT RATIO (40% USER GOAL / 60% CORE MODULE TOPIC):
- Exactly ~40% of this reading article's content (themes, real-world situations, concrete examples, perspectives, and domain-relevant vocabulary) MUST directly originate from or connect organically to the user's Personal Learning Goal above.
- The remaining ~60% develops the core module topic ("${chosenTopic}") naturally at level ${job.level}.
- Blend the 40% goal-aligned material seamlessly into the prose (such as dedicated paragraphs, practical scenarios, case studies, or relevant terminology) so the entire reading module feels authentically personalized to the learner's stated goal.
- This 40% personalization mandate is TOP PRIORITY and must not be ignored or treated as an afterthought.

`
        : "";

      const stage1Prompt = `${topPriorityGoalDirectiveStage1}TASK: Write a fresh, authentic news or feature article in ${langMeta.name} focused on the topic: "${chosenTopic}".
PUBLICATION STYLE: Modeled after premier open-source media outlets in ${langMeta.name} (such as ${langMeta.sources}).
FRAMEWORK: ${langMeta.framework}
LEVEL TARGET: ${job.level} (equivalent to CEFR ${lengthProfile.normalizedTier})

[LEVEL LENGTH & STYLE SPECIFICATION]:
- Target Length: Approximately ${lengthProfile.minLength}-${lengthProfile.maxLength} ${lengthProfile.unit}.
- Paragraph Structure: Organize the article into ${lengthProfile.paragraphGuidance}.
- Linguistic Profile (${lengthProfile.normalizedTier}): ${lengthProfile.styleGuidance}
${isExtendedTier ? "- Depth & Flow: Develop the topic naturally across paragraphs (context, key developments, expert perspectives or implications, and conclusion) so the article reaches the target length organically without padding or repetition." : ""}

[OUTPUT REQUIREMENT]:
Return ONLY valid JSON matching schema: { "title": "Headline in ${langMeta.name}", "text": "Full article text in ${langMeta.name} with \\n\\n between paragraphs" }`.trim();

      const stage1Schema = {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          text: { type: Type.STRING }
        },
        required: ["title", "text"]
      };

      const stage1Exec = await this.callGeminiStage(
        "stage1_passage",
        stage1Prompt,
        stage1Schema,
        isExtendedTier ? 4096 : 2048
      );

      const stage1Ms = Date.now() - stage1Start;
      totalTokensUsed += stage1Exec.totalTokens;
      cachedTokensUsed += stage1Exec.cachedTokens;
      lastCacheStatus = stage1Exec.cacheStatus;

      const parsedPassage = this.safeParseJson(stage1Exec.text);
      const title = typeof parsedPassage?.title === "string" && parsedPassage.title.trim().length > 0
        ? parsedPassage.title.trim()
        : chosenTopic;
      const passageText = typeof parsedPassage?.text === "string" ? parsedPassage.text.trim() : "";

      if (passageText.length < 50) {
        throw new Error("Generated reading passage was unexpectedly short or empty.");
      }

      // Checkpoint Stage 1 result immediately
      this.store.update(jobId, {
        stage: "generating_exercises",
        progress: 60,
        checkpoint: {
          title,
          passage: passageText,
          topicChosen: chosenTopic,
          modelUsed: stage1Exec.modelUsed
        }
      });

      // =====================================================================
      // STAGE 2: Comprehension Questions Generation (5 MCQ + 5 T/F)
      // =====================================================================
      const stage2Start = Date.now();
      const tfLabelsJson = JSON.stringify(langMeta.tfOptions);

      const topPriorityGoalDirectiveStage2 = personalGoals
        ? `[TOP-PRIORITY PERSONALIZATION DIRECTIVE — 40% GOAL-ALIGNED ASSESSMENT]:
USER PERSONAL LEARNING GOAL (HIGHEST PRIORITY): "${personalGoals}"
- Ensure ~40% of the comprehension assessment (2 out of the 5 Multiple Choice questions AND 2 out of the 5 True/False questions) directly evaluates details, vocabulary, and scenarios in the passage connected to the user's Personal Learning Goal above.
- The remaining 60% (3 MCQ + 3 T/F) evaluates general comprehension of the broader passage.

`
        : "";

      const stage2Prompt = `${topPriorityGoalDirectiveStage2}TASK: Comprehension Question Generation for the following ${job.level} (${lengthProfile.normalizedTier}) text in ${langMeta.name}.
REQUIREMENTS:
1. Generate EXACTLY 5 Multiple Choice questions ("mcqQuestions") based on the text.
   - Each question MUST have exactly 4 plausible options in ${langMeta.name}.
   - "correctAnswerIndex" MUST be an integer 0, 1, 2, or 3 corresponding to the correct option.
   - "explanation" MUST cite and explain the exact textual reason in ${langMeta.name}.
2. Generate EXACTLY 5 True/False questions ("tfQuestions") based on the text.
   - Each question MUST have options ${tfLabelsJson}.
   - "correctAnswerIndex" MUST be 0 (True) or 1 (False).
   - "explanation" MUST provide the exact proof from the text in ${langMeta.name}.
3. Questions must test reading comprehension appropriate for ${job.level}.

INPUT PASSAGE:
${passageText}`.trim();

      const stage2Schema = {
        type: Type.OBJECT,
        properties: {
          mcqQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswerIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING }
              },
              required: ["question", "options", "correctAnswerIndex", "explanation"]
            }
          },
          tfQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswerIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING }
              },
              required: ["question", "options", "correctAnswerIndex", "explanation"]
            }
          }
        },
        required: ["mcqQuestions", "tfQuestions"]
      };

      const stage2Exec = await this.callGeminiStage(
        "stage2_exercises",
        stage2Prompt,
        stage2Schema,
        3072
      );

      const stage2Ms = Date.now() - stage2Start;
      totalTokensUsed += stage2Exec.totalTokens;
      cachedTokensUsed += stage2Exec.cachedTokens;
      lastCacheStatus = stage2Exec.cacheStatus;

      // =====================================================================
      // STAGE 3: Validation, Assembly & 24-Hour Temp Buffer Staging
      // =====================================================================
      this.store.update(jobId, {
        stage: "finalizing",
        progress: 92
      });

      const parsedQuestions = this.safeParseJson(stage2Exec.text);
      const mcqQuestions = this.sanitizeQuestions(parsedQuestions?.mcqQuestions, "mcq", langMeta.tfOptions);
      const tfQuestions = this.sanitizeQuestions(parsedQuestions?.tfQuestions, "tf", langMeta.tfOptions);

      const modulePayload: GeneratedReadingModulePayload = {
        id: `rm-${job.level}-${job.moduleNumber}-${Date.now()}`,
        level: job.level,
        language: langCode,
        moduleNumber: job.moduleNumber,
        theme: title,
        exercises: [
          {
            id: "ex-0",
            passage: passageText,
            questions: mcqQuestions,
            vocabularyHints: {},
            type: "mcq"
          },
          {
            id: "ex-1",
            passage: passageText,
            questions: tfQuestions,
            vocabularyHints: {},
            type: "tf"
          }
        ],
        isCompleted: false,
        maxScore: 10,
        createdAt: Date.now(),
        generatedByServerJobId: jobId
      };

      const totalDurationMs = Date.now() - jobStart;
      this.deps.recordTokenUsage(job.userId, totalTokensUsed);

      this.store.update(jobId, {
        status: "completed",
        stage: "completed",
        progress: 100,
        result: modulePayload,
        metrics: {
          modelUsed: stage2Exec.modelUsed || stage1Exec.modelUsed,
          totalDurationMs,
          stage1PassageMs: stage1Ms,
          stage2ExercisesMs: stage2Ms,
          totalTokensUsed,
          cachedTokensUsed,
          cacheStatus: lastCacheStatus
        }
      });

      console.log(
        `[ReadingJobRunner] Completed job ${jobId} (user=${job.userId}, ${langCode}/${job.level}) ` +
        `in ${totalDurationMs}ms (stage1=${stage1Ms}ms, stage2=${stage2Ms}ms, tokens=${totalTokensUsed}, cached=${cachedTokensUsed}).`
      );
    } catch (err: any) {
      if (totalTokensUsed > 0) {
        this.deps.recordTokenUsage(job.userId, totalTokensUsed);
      }
      const status = err?.status || err?.response?.status || 500;
      const is402 = this.deps.is402Error(err);
      const is429 = this.deps.is429Error(err);
      const is503 = this.deps.is503Error(err);

      const errorCode = is402
        ? "PREPAYMENT_CREDITS_DEPLETED"
        : is429
        ? "RATE_LIMITED"
        : is503
        ? "SERVICE_UNAVAILABLE"
        : err?.code || "GENERATION_FAILED";

      const friendlyError = is402
        ? "AI prepayment credits are temporarily depleted."
        : is429
        ? "AI generation rate limit reached. Please retry shortly."
        : is503
        ? "The AI service is experiencing high demand. Please retry shortly."
        : err?.message || "Failed to generate reading module.";

      console.warn(`[ReadingJobRunner] Job ${jobId} failed (${errorCode}): ${err?.message || err}`);

      this.store.update(jobId, {
        status: "failed",
        stage: "failed",
        error: friendlyError,
        errorCode,
        errorStatus: is402 ? 402 : is429 ? 429 : is503 ? 503 : status,
        retryable: !is402
      });
    }
  }

  /**
   * Executes a single bounded Gemini stage across candidate models with:
   * - Context caching resolution & automatic fallback to inline systemInstruction
   * - Per-stage timeout strictly under 120s (default 55s) with clearTimeout cleanup
   * - Exponential backoff with jitter on transient 429/5xx/network errors
   */
  private async callGeminiStage(
    stageLabel: string,
    userPrompt: string,
    responseSchema: any,
    maxOutputTokens: number
  ): Promise<{
    text: string;
    modelUsed: string;
    totalTokens: number;
    cachedTokens: number;
    cacheStatus: string;
  }> {
    const client = this.deps.getAiClient();
    const candidates = this.deps.getCandidateModelChain();
    let lastError: any = null;

    for (const currentModel of candidates) {
      if (this.deps.isModelDecommissioned(currentModel)) continue;

      let attempt = 0;
      while (attempt <= this.maxStageRetries) {
        const modelStart = Date.now();
        let cacheResolution: ContextCacheResolution = await this.cacheManager.resolveReadingContext(
          client,
          currentModel
        );

        const config: Record<string, any> = {
          responseMimeType: "application/json",
          responseSchema,
          maxOutputTokens
        };

        if (cacheResolution.cachedContentName) {
          config.cachedContent = cacheResolution.cachedContentName;
        } else if (cacheResolution.systemInstruction) {
          config.systemInstruction = cacheResolution.systemInstruction;
        }

        let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
        try {
          const timeoutPromise = new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(() => {
              const timeoutErr: any = new Error(
                `Stage ${stageLabel} on ${currentModel} exceeded ${this.stageTimeoutMs}ms budget`
              );
              timeoutErr.code = "STAGE_TIMEOUT";
              timeoutErr.status = 504;
              reject(timeoutErr);
            }, this.stageTimeoutMs);
          });

          let response: any;
          try {
            response = await Promise.race([
              client.models.generateContent({
                model: currentModel,
                contents: [{ role: "user", parts: [{ text: userPrompt }] }],
                config
              }),
              timeoutPromise
            ]);
          } finally {
            if (timeoutHandle) clearTimeout(timeoutHandle);
          }

          const elapsed = Date.now() - modelStart;
          this.deps.recordModelSuccess(currentModel, elapsed);
          this.deps.recordCircuitSuccess();
          this.cacheManager.logUsageTelemetry(stageLabel, currentModel, cacheResolution, response?.usageMetadata);

          const text = response?.text || "";
          const promptTokens = response?.usageMetadata?.promptTokenCount || Math.ceil(userPrompt.length / 3.8);
          const outputTokens = response?.usageMetadata?.candidatesTokenCount || Math.ceil(text.length / 3.8);
          const totalTokens = response?.usageMetadata?.totalTokenCount || (promptTokens + outputTokens);
          const cachedTokens = response?.usageMetadata?.cachedContentTokenCount || 0;

          return {
            text,
            modelUsed: currentModel,
            totalTokens,
            cachedTokens,
            cacheStatus: cacheResolution.cacheStatus
          };
        } catch (err: any) {
          lastError = err;
          const elapsed = Date.now() - modelStart;
          const msg = (err?.message || "").toLowerCase();

          // If a cachedContent handle expired or was rejected, evict and retry immediately without cache
          if (cacheResolution.cachedContentName && (msg.includes("cachedcontent") || msg.includes("cached content") || msg.includes("not found"))) {
            console.warn(`[ReadingJobRunner] Cached content rejected for ${currentModel}; retrying with inline systemInstruction.`);
            this.cacheManager.invalidateModelCache(currentModel);
            attempt++;
            continue;
          }

          this.deps.recordModelFailure(currentModel, err, elapsed);

          if (this.deps.is402Error(err)) {
            throw err;
          }

          const status = err?.status || err?.response?.status;
          const isPermanent =
            status === 400 || status === 401 || status === 403 || status === 404 ||
            msg.includes("api key") || msg.includes("permission_denied");

          if (isPermanent) {
            break; // Cascade to next candidate model
          }

          const isRetryableTransient =
            this.deps.is429Error(err) ||
            this.deps.is503Error(err) ||
            status === 500 ||
            status === 502 ||
            status === 504 ||
            err?.code === "STAGE_TIMEOUT" ||
            msg.includes("fetch failed") ||
            msg.includes("econnreset") ||
            msg.includes("etimedout");

          if (isRetryableTransient && attempt < this.maxStageRetries) {
            const backoffMs = Math.min(8000, 1200 * Math.pow(2, attempt) + crypto.randomInt(0, 450));
            console.warn(
              `[ReadingJobRunner] Transient error on ${currentModel} (${stageLabel}, attempt ${attempt + 1}): ` +
              `${msg.slice(0, 100)}. Backing off ${backoffMs}ms...`
            );
            await new Promise((r) => setTimeout(r, backoffMs));
            attempt++;
            continue;
          }

          break; // Exhausted retries for this model -> cascade to next candidate model
        }
      }
    }

    if (this.deps.is503Error(lastError)) {
      this.deps.recordCircuit503Cascade();
    }
    throw lastError || new Error(`All candidate models failed during ${stageLabel}.`);
  }

  private safeParseJson(raw: string): any {
    if (!raw || typeof raw !== "string") {
      throw new Error("Empty model output.");
    }
    const clean = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try {
      return JSON.parse(clean);
    } catch {
      const startObj = clean.indexOf("{");
      const endObj = clean.lastIndexOf("}");
      if (startObj !== -1 && endObj > startObj) {
        return JSON.parse(clean.slice(startObj, endObj + 1).replace(/,\s*([\]}])/g, "$1"));
      }
      throw new Error("Malformed JSON returned by model.");
    }
  }

  private sanitizeQuestions(
    rawQuestions: any,
    type: "mcq" | "tf",
    defaultTfOptions: [string, string]
  ): GeneratedReadingQuestionPayload[] {
    const validList: GeneratedReadingQuestionPayload[] = [];
    const list = Array.isArray(rawQuestions) ? rawQuestions : [];

    list.forEach((q: any, i: number) => {
      if (!q || typeof q !== "object") return;
      const questionText = typeof q.question === "string" && q.question.trim().length > 0
        ? q.question.trim()
        : `Comprehension Query ${i + 1}`;

      let options: string[];
      if (type === "tf") {
        options = Array.isArray(q.options) && q.options.length === 2
          ? q.options.map((o: any) => String(o).trim())
          : [...defaultTfOptions];
      } else {
        options = Array.isArray(q.options)
          ? q.options.map((opt: any) => String(opt || "").trim()).filter(Boolean)
          : [];
        if (options.length < 2) {
          options = ["Option A", "Option B", "Option C", "Option D"];
        }
      }

      let correctIdx = typeof q.correctAnswerIndex === "number" ? Math.floor(q.correctAnswerIndex) : 0;
      if (correctIdx < 0 || correctIdx >= options.length) {
        correctIdx = 0;
      }

      const explanation = typeof q.explanation === "string" && q.explanation.trim().length > 0
        ? q.explanation.trim()
        : "Refer to the reading passage to verify this statement.";

      validList.push({
        id: `q-${type}-${i}`,
        type: type === "mcq" ? "multiple-choice" : "true-false",
        question: questionText,
        options,
        correctAnswerIndex: correctIdx,
        explanation,
        vocabularyHints: {}
      });
    });

    while (validList.length < 5) {
      const idx = validList.length;
      if (type === "tf") {
        validList.push({
          id: `q-tf-${idx}`,
          type: "true-false",
          question: "The passage provides authentic factual context for this topic.",
          options: [...defaultTfOptions],
          correctAnswerIndex: 0,
          explanation: "The text provides educational context about the subject.",
          vocabularyHints: {}
        });
      } else {
        validList.push({
          id: `q-mcq-${idx}`,
          type: "multiple-choice",
          question: "What is the central subject of this passage?",
          options: ["The primary theme overview", "An unrelated matter", "A secondary footnote", "An incorrect detail"],
          correctAnswerIndex: 0,
          explanation: "The passage directly focuses on introducing and exploring this subject.",
          vocabularyHints: {}
        });
      }
    }

    return validList.slice(0, 5);
  }
}
