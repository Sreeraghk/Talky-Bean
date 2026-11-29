import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";

export interface ContextCacheResolution {
  /** Gemini CachedContent resource name (e.g. "cachedContents/abc123") when active */
  cachedContentName?: string;
  /** Inline fallback system instruction (set ONLY when cachedContentName is undefined) */
  systemInstruction?: string;
  /** Diagnostic metadata for observability & token savings telemetry */
  cacheStatus: "hit" | "created" | "bypass_below_threshold" | "bypass_disabled" | "bypass_cooldown" | "fallback_error";
  estimatedPromptTokens: number;
  model: string;
}

interface CacheEntry {
  name: string;
  model: string;
  fingerprint: string;
  expiresAtMs: number;
  estimatedTokens: number;
}

/**
 * Reusable static editorial & pedagogical rubric corpus for TalkyBean reading modules.
 * Because this corpus is shared across every language, level, and user, caching it
 * via Gemini Context Caching avoids re-billing static rubric tokens on every stage call.
 * When below a model's minimum cache threshold or when caching is unavailable, the
 * manager automatically falls back to passing a concise inline systemInstruction.
 */
export const TALKYBEAN_READING_RUBRIC_CORPUS = `
You are the TalkyBean Multilingual Reading Assessment & Editorial Engine.
Every response MUST strictly adhere to these universal production rules, CEFR/international exam rubrics, and JSON formatting contracts.

================================================================================
SECTION 1: CORE EDITORIAL & SAFETY MANDATE
================================================================================
1. Single-Chunk Execution: Generate ONLY the exact stage requested in the user prompt (either a reading article OR comprehension exercises). Never mix stages or wrap JSON in prose commentary.
2. Strict JSON Output: Output exactly one valid, parseable JSON object matching the declared responseSchema. Never emit markdown code fences, comments, or trailing commas.
3. Content Safety & Neutrality: All articles and questions must be strictly educational, accurate, culturally respectful, non-defamatory, and suitable for adult learners (18+). Avoid graphic violence, hate speech, misinformation, or partisan propaganda.
4. Authentic Contemporary Voice: Write in natural, idiomatic target-language prose modeled after respected international public broadcasters and educational news outlets (such as Deutsche Welle, TV5Monde, CVC Cervantes, Easy Italian News, Instituto Camoes, NHK News Web Easy, Yle Selkouutiset, and Lingua.com).
5. Originality & Zero Repetition: Never reproduce copyrighted verbatim articles or reuse stale textbook clichés. Craft fresh, engaging feature reporting with concrete examples, vivid domain vocabulary, and cohesive paragraph transitions.
6. Paragraph Formatting Contract: Separate paragraphs cleanly using double newlines (\\n\\n) inside the "text" field so client typography renders clear visual breaks. Never insert HTML tags, markdown headings (#), or bullet lists inside article prose.

================================================================================
SECTION 2: INTERNATIONAL LEVEL EQUIVALENCE & LINGUISTIC RUBRICS
================================================================================
All supported exam frameworks map to five normalized proficiency tiers:

- Tier A1 (CEFR A1 | JLPT N5 | HSK 3.0 L1 | TOPIK L1 | TORFL TEU | YKI 1):
  * Target length: 150-220 words (alphabetic) or 260-380 characters (Chinese/Japanese).
  * Structure: 1-2 short, clear paragraphs.
  * Grammar & Lexis: Present tense, simple subject-verb-object sentences, everyday concrete nouns, high-frequency core verbs, minimal subordination, explicit referents.

- Tier A2 (CEFR A2 | JLPT N4 | HSK 3.0 L2 | TOPIK L2 | TORFL TBU | YKI 2):
  * Target length: 200-260 words (alphabetic) or 340-450 characters (Chinese/Japanese).
  * Structure: 2 clear paragraphs.
  * Grammar & Lexis: Simple compound clauses (because, when, although), basic past and future tenses, accessible narrative and everyday informational tone, familiar connectors.

- Tier B1 (CEFR B1 | JLPT N3 | HSK 3.0 L3 | TOPIK L3 | TORFL TRKI-1 | YKI 3):
  * Target length: 250-325 words (alphabetic) or 425-560 characters (Chinese/Japanese).
  * Structure: 3 well-structured paragraphs separated by \\n\\n (introduction & context -> central development -> practical impact/conclusion).
  * Grammar & Lexis: Standard journalistic prose, relative clauses, basic passive constructions, modal nuance, clear main arguments, domain-relevant vocabulary without opaque jargon.

- Tier B2 (CEFR B2 | JLPT N2 | HSK 3.0 L4 | TOPIK L4 | TORFL TRKI-2 | YKI 4):
  * Target length: 315-405 words (alphabetic) or 530-700 characters (Chinese/Japanese).
  * Structure: 4 well-structured paragraphs separated by \\n\\n (context -> mechanism/evidence -> perspectives or trade-offs -> broader implications).
  * Grammar & Lexis: Formal media vocabulary, complex multi-clause syntax, abstract concepts, hedging and attribution, nuanced cause-and-effect reporting.

- Tier C1 (CEFR C1 | JLPT N1 | HSK 3.0 L5 | TOPIK L5 | TORFL TRKI-3 | YKI 5):
  * Target length: 395-505 words (alphabetic) or 665-875 characters (Chinese/Japanese).
  * Structure: 4-5 well-structured paragraphs separated by \\n\\n (framing thesis -> structural analysis -> competing viewpoints/counter-evidence -> synthesis & outlook).
  * Grammar & Lexis: Advanced editorial prose, idiomatic precision, nominalization, subjunctive/hypothetical framing where natural to the target language, subtle discourse markers, analytical depth without padding or filler.

================================================================================
SECTION 3: STAGE 1 — PASSAGE GENERATION CONTRACT
================================================================================
When executing Stage 1 (retrieve_passage):
- Output schema: { "title": string, "text": string }.
- "title" must be a compelling journalistic headline written strictly in the target language.
- "text" must hit the specified tier length range organically through substantive topic development rather than repetition.
- Ensure rich vocabulary density (content nouns, active verbs, descriptive adjectives) so the client-side offline dictionary and lemmatizer can extract meaningful study terms seamlessly.
- Preserve correct target-language orthography, diacritics, punctuation, and script conventions (e.g., German noun capitalization, French/Spanish/Portuguese/Italian accents, CJK punctuation, Cyrillic/Finnish/Irish morphology).

================================================================================
SECTION 4: STAGE 2 — COMPREHENSION EXERCISE CONTRACT
================================================================================
When executing Stage 2 (generate_all_questions):
- Output schema: { "mcqQuestions": Question[], "tfQuestions": Question[] }.
- Multiple Choice ("mcqQuestions"):
  * Produce EXACTLY 5 distinct questions grounded strictly in the provided passage.
  * Each question MUST contain EXACTLY 4 plausible options in the target language.
  * Distractors must be realistic, grammatically parallel, and never obviously absurd or trivially eliminated by length alone.
  * Vary "correctAnswerIndex" across 0, 1, 2, and 3 naturally so answers are balanced rather than clustered on index 0.
  * Mix comprehension skills across the 5 items: main idea, explicit detail, causal relationship, contextual meaning/inference, and author perspective or conclusion.
  * "explanation" must cite and justify the exact textual evidence in the target language.
- True / False ("tfQuestions"):
  * Produce EXACTLY 5 distinct statements evaluating factual fidelity to the provided passage.
  * Each statement MUST use the exact localized two-element "options" array specified in the user prompt (e.g. ["Richtig", "Falsch"], ["Vrai", "Faux"], ["Verdadero", "Falso"], or ["True", "False"]).
  * "correctAnswerIndex" MUST be 0 (True) or 1 (False), balanced across true and false statements (typically 2-3 True and 2-3 False).
  * False statements must contradict or distort a specific claim in the passage rather than introducing random unrelated facts.
  * "explanation" must quote or paraphrase the exact textual proof in the target language.

================================================================================
SECTION 5: QUALITY VERIFICATION CHECKLIST BEFORE EMITTING JSON
================================================================================
Before finalizing output, internally verify:
1. Language consistency: Headline, passage, questions, options, and explanations are all written in the requested target language.
2. Level fidelity: Sentence complexity, tense range, and word count align with the requested tier.
3. Exact counts: Stage 2 contains exactly 5 MCQ items (4 options each) and exactly 5 T/F items (2 options each).
4. Valid indices: Every MCQ correctAnswerIndex is in [0..3]; every T/F correctAnswerIndex is in [0..1].
5. Strict JSON validity: All internal quotes and newlines are properly JSON-escaped (\\n\\n for paragraph breaks).
`.trim();

/**
 * Concise inline fallback instruction used when explicit Gemini Context Caching
 * is disabled, below minimum token threshold, or unsupported on the active model.
 */
export const CONCISE_READING_SYSTEM_INSTRUCTION =
  'You are the TalkyBean Multilingual Reading Assessment & Editorial Engine. ' +
  'Respond strictly with a single valid JSON object matching the requested schema. ' +
  'Write authentic, level-calibrated educational journalism separated by double newlines (\\n\\n), ' +
  'and build text-grounded comprehension questions with balanced answer indices and target-language explanations.';

export class GeminiContextCacheManager {
  private readonly enabled: boolean;
  private readonly ttlSeconds: number;
  private readonly minTokensThreshold: number;
  private readonly renewalBufferMs = 5 * 60 * 1000; // Refresh cache 5 min before expiry
  private readonly unsupportedCooldownMs = 30 * 60 * 1000; // 30 min cooldown after cache API rejection

  private readonly activeCaches = new Map<string, CacheEntry>();
  private readonly inflightCreations = new Map<string, Promise<CacheEntry | null>>();
  private readonly unsupportedModels = new Map<string, number>();

  constructor() {
    const rawEnabled = (process.env.GEMINI_CONTEXT_CACHE_ENABLED ?? "true").trim().toLowerCase();
    this.enabled = rawEnabled !== "false" && rawEnabled !== "0" && rawEnabled !== "off";

    const parsedTtl = parseInt(process.env.GEMINI_CONTEXT_CACHE_TTL_SECONDS || "3600", 10);
    this.ttlSeconds = Number.isFinite(parsedTtl) && parsedTtl >= 300 ? Math.min(parsedTtl, 86400) : 3600;

    // Gemini explicit context caching typically enforces >= 1,024–4,096 tokens depending on model family.
    const parsedMin = parseInt(process.env.GEMINI_CONTEXT_CACHE_MIN_TOKENS || "1024", 10);
    this.minTokensThreshold = Number.isFinite(parsedMin) && parsedMin >= 256 ? parsedMin : 1024;
  }

  public estimateTokens(text: string): number {
    if (!text) return 0;
    return Math.ceil(text.length / 3.8);
  }

  private buildCacheKey(model: string, corpusText: string): { key: string; fingerprint: string } {
    const fingerprint = crypto.createHash("sha256").update(corpusText).digest("hex").slice(0, 16);
    return { key: `${model}::${fingerprint}`, fingerprint };
  }

  /**
   * Resolves either an active Gemini CachedContent handle or a safe inline fallback systemInstruction.
   * Never throws: any cache API failure degrades smoothly to standard systemInstruction.
   */
  public async resolveReadingContext(
    client: GoogleGenAI,
    model: string,
    staticCorpus: string = TALKYBEAN_READING_RUBRIC_CORPUS,
    fallbackInstruction: string = CONCISE_READING_SYSTEM_INSTRUCTION
  ): Promise<ContextCacheResolution> {
    const estimatedPromptTokens = this.estimateTokens(staticCorpus);

    if (!this.enabled) {
      return {
        systemInstruction: fallbackInstruction,
        cacheStatus: "bypass_disabled",
        estimatedPromptTokens,
        model
      };
    }

    if (estimatedPromptTokens < this.minTokensThreshold) {
      return {
        systemInstruction: fallbackInstruction,
        cacheStatus: "bypass_below_threshold",
        estimatedPromptTokens,
        model
      };
    }

    const cooldownUntil = this.unsupportedModels.get(model);
    if (cooldownUntil && Date.now() < cooldownUntil) {
      return {
        systemInstruction: fallbackInstruction,
        cacheStatus: "bypass_cooldown",
        estimatedPromptTokens,
        model
      };
    }

    const { key, fingerprint } = this.buildCacheKey(model, staticCorpus);
    const now = Date.now();
    const existing = this.activeCaches.get(key);

    if (existing && existing.expiresAtMs - this.renewalBufferMs > now) {
      return {
        cachedContentName: existing.name,
        cacheStatus: "hit",
        estimatedPromptTokens: existing.estimatedTokens,
        model
      };
    }

    // Coalesce concurrent cache creations for the same (model, corpus) pair
    let creationPromise = this.inflightCreations.get(key);
    if (!creationPromise) {
      creationPromise = this.createCacheEntry(client, model, staticCorpus, fingerprint, estimatedPromptTokens);
      this.inflightCreations.set(key, creationPromise);
    }

    try {
      const created = await creationPromise;
      if (created) {
        this.activeCaches.set(key, created);
        return {
          cachedContentName: created.name,
          cacheStatus: "created",
          estimatedPromptTokens: created.estimatedTokens,
          model
        };
      }
    } finally {
      this.inflightCreations.delete(key);
    }

    return {
      systemInstruction: fallbackInstruction,
      cacheStatus: "fallback_error",
      estimatedPromptTokens,
      model
    };
  }

  private async createCacheEntry(
    client: GoogleGenAI,
    model: string,
    staticCorpus: string,
    fingerprint: string,
    estimatedTokens: number
  ): Promise<CacheEntry | null> {
    try {
      const cachesApi = (client as any).caches;
      if (!cachesApi || typeof cachesApi.create !== "function") {
        this.unsupportedModels.set(model, Date.now() + this.unsupportedCooldownMs);
        return null;
      }

      const cached = await cachesApi.create({
        model,
        config: {
          displayName: `talkybean-reading-rubric-${fingerprint}`,
          systemInstruction: staticCorpus,
          ttl: `${this.ttlSeconds}s`
        }
      });

      if (!cached?.name) {
        console.warn(`[ContextCache] Model ${model} returned empty cache handle; using inline systemInstruction fallback.`);
        this.unsupportedModels.set(model, Date.now() + this.unsupportedCooldownMs);
        return null;
      }

      const expiresAtMs = cached.expireTime
        ? new Date(cached.expireTime).getTime()
        : Date.now() + this.ttlSeconds * 1000;

      const reportedTokens = cached.usageMetadata?.totalTokenCount || estimatedTokens;
      console.log(
        `[ContextCache] Created Gemini context cache for ${model}: ${cached.name} ` +
        `(~${reportedTokens} tokens, TTL=${this.ttlSeconds}s)`
      );

      return {
        name: cached.name,
        model,
        fingerprint,
        expiresAtMs,
        estimatedTokens: reportedTokens
      };
    } catch (err: any) {
      const msg = err?.message || String(err);
      console.warn(
        `[ContextCache] Cache creation unavailable for ${model} (${msg.slice(0, 140)}). ` +
        `Falling back cleanly to inline systemInstruction.`
      );
      // Avoid retrying cache creation on every request when a model alias or small-token floor rejects caching
      this.unsupportedModels.set(model, Date.now() + this.unsupportedCooldownMs);
      return null;
    }
  }

  /**
   * Evicts a cached handle if Gemini returns 404/expired for a cachedContent reference mid-flight.
   */
  public invalidateModelCache(model: string): void {
    for (const [key, entry] of this.activeCaches.entries()) {
      if (entry.model === model) {
        this.activeCaches.delete(key);
      }
    }
  }

  /**
   * Logs clean cache/token telemetry after a Gemini response completes.
   */
  public logUsageTelemetry(
    stage: string,
    model: string,
    resolution: ContextCacheResolution,
    usageMetadata?: any
  ): void {
    const promptTokens = usageMetadata?.promptTokenCount ?? 0;
    const cachedTokens = usageMetadata?.cachedContentTokenCount ?? 0;
    const outputTokens = usageMetadata?.candidatesTokenCount ?? 0;
    const totalTokens = usageMetadata?.totalTokenCount ?? (promptTokens + outputTokens);
    const cacheHitPct = promptTokens > 0 ? Math.round((cachedTokens / promptTokens) * 100) : 0;

    console.log(
      `[ReadingCache Telemetry] stage=${stage} model=${model} cacheStatus=${resolution.cacheStatus} ` +
      `promptTokens=${promptTokens} cachedTokens=${cachedTokens} (${cacheHitPct}%) ` +
      `outputTokens=${outputTokens} totalTokens=${totalTokens}`
    );
  }
}
