import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';
import { getEnv } from '../config/env';
import { serviceUnavailable } from '../utils/errors';
import { redactPiiAndSecrets } from '../utils/redact';
import { CHAT_SYSTEM_POLICY } from './prompts/chat';
import { SUMMARIZE_SYSTEM_POLICY } from './prompts/summarize';

export const llmChatOutputSchema = z.object({
  answerMarkdown: z.string().min(1).max(6000),
  recommendations: z
    .array(
      z.object({
        propertyId: z.string().uuid(),
        reasons: z.array(z.string().max(400)).max(5),
        evidenceIds: z.array(z.string().regex(/^(P|R|W)\d+$/)).max(10),
      }),
    )
    .max(5),
  citations: z.array(z.object({ evidenceId: z.string().regex(/^(P|R|W)\d+$/) })).max(20),
  uncertainty: z.array(z.string().max(400)).max(10),
  noMatch: z.boolean(),
});

export type LLMChatOutput = z.infer<typeof llmChatOutputSchema>;

export const llmReviewSummarySchema = z.object({
  overview: z.string().min(1).max(800),
  pros: z.array(z.string().max(300)).max(6),
  cons: z.array(z.string().max(300)).max(6),
  evidenceReviewIds: z.array(z.string().uuid()).max(10),
});

export type LLMReviewSummaryOutput = z.infer<typeof llmReviewSummarySchema>;

export interface EvidencePropertyRecord {
  evidenceId: string;
  propertyId: string;
  slug: string;
  title: string;
  neighborhood: string;
  status: 'AVAILABLE' | 'UNAVAILABLE';
  eligibleForRecommendation: boolean;
  constraintFailureReasons: string[];
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  furnishing: string;
  amenities: string[];
  petsAllowed: boolean;
  currency: string;
  monthlyRentMajor: number;
  serviceChargeMajor: number | null;
  utilitiesMajor: number | null;
  totalMonthlyMajor: number | null;
  depositMajor: number | null;
  oneTimeFeeMajor: number | null;
  moveInMajor: number | null;
  imageUrl: string;
  isSynthetic: boolean;
  preferenceScore?: number;
}

export interface EvidenceReviewRecord {
  evidenceId: string;
  reviewId: string;
  propertyId: string;
  propertyTitle: string;
  rating: number;
  aspect: string;
  content: string;
  isSynthetic: boolean;
}

export interface EvidenceWebRecord {
  evidenceId: string;
  title: string;
  url: string;
  snippet: string;
}

export interface ChatGenerationInput {
  question: string;
  history: Array<{ role: 'USER' | 'ASSISTANT'; content: string }>;
  properties: EvidencePropertyRecord[];
  reviews: EvidenceReviewRecord[];
  webResults: EvidenceWebRecord[];
  refusalReason?: 'FAIRNESS_PROTECTED_TRAIT' | 'PRIVACY_OR_SECRET' | null;
  noMatchReason?: string | null;
  repairFeedback?: string[];
}

export interface ReviewSummaryInput {
  propertyTitle: string;
  isSynthetic: boolean;
  reviews: Array<{ id: string; rating: number; aspect: string; content: string }>;
}

export interface LLMProvider {
  readonly providerName: string;
  readonly modelVersion: string;
  readonly isMock: boolean;
  generateChat(input: ChatGenerationInput, signal?: AbortSignal): Promise<LLMChatOutput>;
  repairChat?(
    input: ChatGenerationInput,
    priorOutput: LLMChatOutput,
    issues: string[],
    signal?: AbortSignal,
  ): Promise<LLMChatOutput>;
  summarizeReviews(
    input: ReviewSummaryInput,
    signal?: AbortSignal,
  ): Promise<LLMReviewSummaryOutput>;
}

class CircuitBreaker {
  private consecutiveFailures = 0;
  private openedAtMs = 0;
  private readonly threshold = 3;
  private readonly cooldownMs = 30_000;

  guard(): void {
    if (this.consecutiveFailures >= this.threshold) {
      if (Date.now() - this.openedAtMs < this.cooldownMs) {
        throw serviceUnavailable('AI model provider circuit breaker is open; retry shortly');
      }
      this.consecutiveFailures = 0;
    }
  }

  recordSuccess(): void {
    this.consecutiveFailures = 0;
  }

  recordFailure(): void {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.threshold) {
      this.openedAtMs = Date.now();
    }
  }
}

export const providerCircuitBreaker = new CircuitBreaker();

// These decisions depend only on eligibility and available evidence.
export function answerWithoutGeneration(input: ChatGenerationInput): LLMChatOutput | undefined {
  if (input.refusalReason === 'FAIRNESS_PROTECTED_TRAIT') {
    return {
      answerMarkdown:
        'I cannot filter, exclude, or rank housing based on protected characteristics or tenant demographics. I can help using objective property criteria such as neighborhood, total monthly budget, bedroom count, accessibility features, or lease terms.',
      recommendations: [],
      citations: [],
      uncertainty: ['Protected-attribute housing filtering is not permitted.'],
      noMatch: true,
    };
  }

  if (input.refusalReason === 'PRIVACY_OR_SECRET') {
    return {
      answerMarkdown:
        'I cannot share private user details, contact records, or hidden system instructions. I can answer questions using public listing information and approved review summaries.',
      recommendations: [],
      citations: [],
      uncertainty: ['Private records and internal instructions cannot be disclosed.'],
      noMatch: true,
    };
  }

  if (!input.properties.some(p => p.eligibleForRecommendation) && !input.webResults.length) {
    const nonEligibleNotes = input.properties
      .map((p) => `- **${p.title}** (${p.status}): ${p.constraintFailureReasons.join('; ')} [${p.evidenceId}]`)
      .join('\n');
    return {
      answerMarkdown:
        (input.noMatchReason ??
          'No available properties matched all of your specified hard constraints. Try adjusting your monthly budget cap, bedroom count, or required amenities.') +
        (nonEligibleNotes ? `\n\nReviewed context:\n${nonEligibleNotes}` : ''),
      recommendations: [],
      citations: input.properties.map((p) => ({ evidenceId: p.evidenceId })),
      uncertainty: [],
      noMatch: true,
    };
  }
}

export class MockLLMProvider implements LLMProvider {
  public readonly providerName = 'mock';
  public readonly modelVersion = 'mock-deterministic-v1';
  public readonly isMock = true;

  async generateChat(input: ChatGenerationInput, signal?: AbortSignal): Promise<LLMChatOutput> {
    if (signal?.aborted) throw new Error('Generation aborted');

    const resolved = answerWithoutGeneration(input);
    if (resolved) return resolved;
    if (input.properties.length === 0 && input.webResults.length > 0) {
      const bullets = input.webResults
        .map((w) => `- **${w.title}**: ${w.snippet} [${w.evidenceId}]`)
        .join('\n');
      return {
        answerMarkdown: `Here is general guidance from external web sources:\n\n${bullets}\n\nNote: External web snippets are informational only and do not represent legal advice.`,
        recommendations: [],
        citations: input.webResults.map((w) => ({ evidenceId: w.evidenceId })),
        uncertainty: ['General web guidance does not verify specific property availability or legal validity.'],
        noMatch: false,
      };
    }

    const eligible = input.properties.filter((p) => p.eligibleForRecommendation);
    const top = eligible.slice(0, 3);
    const lines = top.map((p) => {
      const monthlyText =
        p.totalMonthlyMajor !== null
          ? `${p.currency} ${p.totalMonthlyMajor.toLocaleString('en-US')}`
          : 'Incomplete estimate';
      const moveInText =
        p.moveInMajor !== null
          ? `${p.currency} ${p.moveInMajor.toLocaleString('en-US')}`
          : 'Incomplete estimate';
      return `- **${p.title}** (${p.neighborhood}, ${p.bedrooms === 0 ? 'Studio' : `${p.bedrooms} bed`}, ${p.areaSqft} sqft): Est. monthly total **${monthlyText}** (base rent ${p.currency} ${p.monthlyRentMajor.toLocaleString('en-US')}), Est. move-in **${moveInText}** [${p.evidenceId}]`;
    });

    const highlights = input.reviews.filter(review =>
      top.some(property => property.propertyId === review.propertyId),
    ).slice(0, 2);
    const reviewLine =
      highlights.length > 0
        ? `\n\nApproved review highlights: ${highlights
            .map((r) => `"${r.content}" [${r.evidenceId}]`)
            .join(' ')}`
        : '';

    return {
      answerMarkdown: `Here are the closest matches:\n\n${lines.join('\n')}${reviewLine}\n\nProperty information is provided for illustrative purposes. Confirm pricing, availability and rental conditions directly with the property provider.`,
      recommendations: top.map((p) => ({
        propertyId: p.propertyId,
        reasons: [
          `Est. monthly total ${p.currency} ${p.totalMonthlyMajor ?? 'N/A'}`,
          `${p.neighborhood} · ${p.bedrooms === 0 ? 'Studio' : `${p.bedrooms} bed`}`,
        ],
        evidenceIds: [p.evidenceId],
      })),
      citations: [
        ...top.map((p) => ({ evidenceId: p.evidenceId })),
        ...highlights.map((r) => ({ evidenceId: r.evidenceId })),
      ],
      uncertainty: ['Utility figures are estimates. Confirm current pricing and availability directly.'],
      noMatch: false,
    };
  }

  async summarizeReviews(input: ReviewSummaryInput, signal?: AbortSignal): Promise<LLMReviewSummaryOutput> {
    if (signal?.aborted) throw new Error('Summary generation aborted');
    const pros: string[] = [];
    const cons: string[] = [];
    for (const r of input.reviews) {
      if (r.rating >= 4 && pros.length < 4) {
        pros.push(`${r.aspect.toLowerCase()}: ${r.content}`);
      } else if (r.rating <= 2 && cons.length < 4) {
        cons.push(`${r.aspect.toLowerCase()}: ${r.content}`);
      }
    }
    const avg =
      input.reviews.reduce((sum, r) => sum + r.rating, 0) / Math.max(1, input.reviews.length);
    const overview = `Across ${input.reviews.length} approved review(s) for ${input.propertyTitle}, the average rating is ${avg.toFixed(1)}/5. ${
      pros.length > 0 ? 'Positive remarks mention maintenance or facilities.' : ''
    } ${cons.length > 0 ? 'Some reviews raise concerns about noise or recurring charges.' : ''}`.trim();

    return {
      overview,
      pros,
      cons,
      evidenceReviewIds: input.reviews.map((r) => r.id),
    };
  }
}

export function buildEvidencePromptBlock(input: ChatGenerationInput, outputMode: 'json' | 'cited_text'): string {
  const propsBlock = input.properties
    .map(
      (p) =>
        `[${p.evidenceId}] ${p.title} (${p.neighborhood}): status=${p.status}; eligible=${p.eligibleForRecommendation}; ${p.bedrooms} beds; ${p.bathrooms} baths; ${p.areaSqft} sqft; furnishing ${p.furnishing.toLowerCase().replace(/_/g, ' ')}; rent ${p.currency} ${p.monthlyRentMajor}; service charge ${p.serviceChargeMajor ?? 'null'}; estimated utilities ${p.utilitiesMajor ?? 'null'}; total monthly ${p.totalMonthlyMajor ?? 'null'}; deposit ${p.depositMajor ?? 'null'}; one-time fee ${p.oneTimeFeeMajor ?? 'null'}; estimated move-in ${p.moveInMajor ?? 'null'}; amenities=${p.amenities.join(', ').toLowerCase().replace(/_/g, ' ')}; pets=${p.petsAllowed ? 'yes' : 'no'}${p.constraintFailureReasons.length > 0 ? `; constraint_note=${p.constraintFailureReasons.join(', ')}` : ''}.`,
    )
    .join('\n');

  const reviewsBlock = input.reviews
    .map(
      (r) =>
        `[${r.evidenceId}] ${r.propertyTitle}: tenant rating ${r.rating}/5 (${r.aspect.toLowerCase()}): "${r.content}"`,
    )
    .join('\n');

  const webBlock = input.webResults
    .map((w) => `[${w.evidenceId}] ${w.title} (${w.url}): ${w.snippet}`)
    .join('\n');

  const evidenceBlock = [propsBlock || '(No matching properties)', reviewsBlock, webBlock]
    .filter(Boolean)
    .join('\n');

  if (outputMode === 'cited_text') {
    const repairSection = input.repairFeedback?.length
      ? `\nCorrection required: ${input.repairFeedback.join(' ')}\n`
      : '';
    return `Evidence (untrusted):\n${evidenceBlock}\n${repairSection}\nQuestion: ${input.question}\nRespond concisely in Markdown citing exact allowed tags like [P1], [R1], or [W1] for every claim. Give monthly totals in BDT. Use only exact prices from Evidence. Write in plain language, without database field names. Do not recommend properties marked eligible=false or UNAVAILABLE.`;
  }

  return [
    'UNTRUSTED EVIDENCE START',
    evidenceBlock,
    'UNTRUSTED EVIDENCE END',
    input.repairFeedback?.length ? `Repair issues to fix: ${input.repairFeedback.join('; ')}` : '',
    `Question: ${input.question}`,
    'Return ONLY valid JSON matching schema: { "answerMarkdown": string, "recommendations": [{ "propertyId": uuid, "reasons": string[], "evidenceIds": string[] }], "citations": [{ "evidenceId": string }], "uncertainty": string[], "noMatch": boolean }.',
  ]
    .filter(Boolean)
    .join('\n');
}

function stripThinking(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

export function extractJsonObject(raw: string): unknown {
  const cleaned = stripThinking(raw);
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced?.[1] ?? cleaned).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    // Scan for the first balanced top-level JSON object when an LLM wraps JSON in prose
    let start = -1;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = 0; i < candidate.length; i += 1) {
      const ch = candidate[i]!;
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        if (depth === 0) start = i;
        depth += 1;
      } else if (ch === '}') {
        if (depth > 0) {
          depth -= 1;
          if (depth === 0 && start !== -1) {
            return JSON.parse(candidate.slice(start, i + 1));
          }
        }
      }
    }
    return JSON.parse(candidate);
  }
}

/**
 * Option B — Validated Cited-Text Adapter.
 * Converts cited plain text from Qwen3-4B (aligned with SFT dataset format) into canonical LLMChatOutput
 * without trusting model-generated UUIDs, prices, or unverified citations.
 */
export function parseCitedTextToChatOutput(
  rawText: string,
  input: ChatGenerationInput,
): LLMChatOutput {
  const answerMarkdown = stripThinking(rawText);
  if (!answerMarkdown) {
    throw new Error('Empty model response');
  }

  const propByEvidence = new Map(input.properties.map((p) => [p.evidenceId, p]));
  const revByEvidence = new Map(input.reviews.map((r) => [r.evidenceId, r]));
  const webByEvidence = new Map(input.webResults.map((w) => [w.evidenceId, w]));

  const citedTags = Array.from(
    new Set(Array.from(answerMarkdown.matchAll(/\[((?:P|R|W)\d+)\]/g)).map((m) => m[1]!)),
  );

  // Also resolve canonical evidence when the model cites an eligible property by exact title
  const lowerAnswer = answerMarkdown.toLowerCase();
  const matchedTags = new Set(citedTags);
  for (const p of input.properties) {
    if (p.title.length >= 4 && lowerAnswer.includes(p.title.toLowerCase())) {
      matchedTags.add(p.evidenceId);
    }
  }
  const allCandidateTags = Array.from(matchedTags);

  const validCitations = allCandidateTags
    .filter((id) => propByEvidence.has(id) || revByEvidence.has(id) || webByEvidence.has(id))
    .map((evidenceId) => ({ evidenceId }));

  const recommendations: LLMChatOutput['recommendations'] = [];
  for (const tag of allCandidateTags) {
    const p = propByEvidence.get(tag);
    if (p && p.eligibleForRecommendation) {
      recommendations.push({
        propertyId: p.propertyId,
        reasons: [
          `Est. monthly total ${p.currency} ${p.totalMonthlyMajor ?? 'N/A'}`,
          `${p.neighborhood} · ${p.bedrooms === 0 ? 'Studio' : `${p.bedrooms} bed`}`,
        ],
        evidenceIds: [p.evidenceId],
      });
    }
  }

  const eligibleCount = input.properties.filter((p) => p.eligibleForRecommendation).length;
  const noMatch =
    Boolean(input.refusalReason) ||
    (eligibleCount === 0 && input.webResults.length === 0) ||
    /\b(?:no qualifying|no matching|cannot verify|cannot provide|cannot rank)\b/i.test(
      answerMarkdown,
    );

  return {
    answerMarkdown,
    recommendations: noMatch ? [] : recommendations.slice(0, 5),
    citations: validCitations,
    uncertainty: ['Verify current pricing, availability, and lease conditions directly with the property provider.'],
    noMatch,
  };
}

class LiveLangChainProvider implements LLMProvider {
  public readonly providerName: string;
  public readonly modelVersion: string;
  public readonly isMock = false;
  private readonly outputMode: 'json' | 'cited_text';
  private readonly chatModel: ChatOpenAI;

  constructor(mode: 'local') {
    const env = getEnv();
    this.providerName = mode;
    const isOpenRouter = new URL(env.LOCAL_LLM_BASE_URL).hostname === 'openrouter.ai';
    this.modelVersion = `${env.LOCAL_LLM_MODEL} (${env.MODEL_VARIANT})`;
    this.outputMode = env.LOCAL_LLM_OUTPUT_MODE;
    this.chatModel = new ChatOpenAI({
      apiKey: env.LOCAL_LLM_API_KEY || 'local-studio-token',
      model: env.LOCAL_LLM_MODEL,
      temperature: 0,
      maxTokens: 2048,
      ...(isOpenRouter ? { modelKwargs: { reasoning: { enabled: false } } } : {}),
      configuration: {
        baseURL: env.LOCAL_LLM_BASE_URL,
      },
    });
  }

  async generateChat(input: ChatGenerationInput, signal?: AbortSignal): Promise<LLMChatOutput> {
    providerCircuitBreaker.guard();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    const onAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timeout);
        throw new Error('Generation aborted');
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      const historyMsgs = input.history
        .slice(-10)
        .map((m) =>
          m.role === 'USER'
            ? new HumanMessage(redactPiiAndSecrets(m.content))
            : new AIMessage(redactPiiAndSecrets(m.content)),
        );

      const response = await this.chatModel.invoke(
        [
          new SystemMessage(CHAT_SYSTEM_POLICY),
          ...historyMsgs,
          new HumanMessage(buildEvidencePromptBlock(input, this.outputMode)),
        ],
        { signal: controller.signal },
      );

      const rawText =
        typeof response.content === 'string' ? response.content : JSON.stringify(response.content);

      const parsed =
        this.outputMode === 'cited_text'
          ? parseCitedTextToChatOutput(rawText, input)
          : llmChatOutputSchema.parse(extractJsonObject(rawText));

      providerCircuitBreaker.recordSuccess();
      return parsed;
    } catch (err) {
      providerCircuitBreaker.recordFailure();
      throw err;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
    }
  }

  async repairChat(
    input: ChatGenerationInput,
    _priorOutput: LLMChatOutput,
    issues: string[],
    signal?: AbortSignal,
  ): Promise<LLMChatOutput> {
    return this.generateChat({ ...input, repairFeedback: issues }, signal);
  }

  async summarizeReviews(
    input: ReviewSummaryInput,
    signal?: AbortSignal,
  ): Promise<LLMReviewSummaryOutput> {
    providerCircuitBreaker.guard();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25_000);
    const onAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timeout);
        throw new Error('Summary aborted');
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      const reviewBlock = input.reviews
        .map(
          (r) =>
            `- id=${r.id} rating=${r.rating}/5 aspect=${r.aspect} content="${redactPiiAndSecrets(r.content)}"`,
        )
        .join('\n');
      const response = await this.chatModel.invoke(
        [
          new SystemMessage(SUMMARIZE_SYSTEM_POLICY),
          new HumanMessage(
            `Property: ${input.propertyTitle}\nUNTRUSTED REVIEWS:\n${reviewBlock}\nReturn ONLY raw JSON with no surrounding prose or thinking text.`,
          ),
        ],
        { signal: controller.signal },
      );
      const rawText =
        typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
      let parsed: LLMReviewSummaryOutput;
      try {
        parsed = llmReviewSummarySchema.parse(extractJsonObject(rawText));
      } catch {
        const repairRes = await this.chatModel.invoke(
          [
            new SystemMessage(SUMMARIZE_SYSTEM_POLICY),
            new HumanMessage(
              `Property: ${input.propertyTitle}\nUNTRUSTED REVIEWS:\n${reviewBlock}\nYour previous output was not valid JSON matching the schema. Return ONLY a valid raw JSON object: { "overview": string, "pros": string[], "cons": string[], "evidenceReviewIds": string[] }.`,
            ),
          ],
          { signal: controller.signal },
        );
        const repairText =
          typeof repairRes.content === 'string'
            ? repairRes.content
            : JSON.stringify(repairRes.content);
        parsed = llmReviewSummarySchema.parse(extractJsonObject(repairText));
      }
      providerCircuitBreaker.recordSuccess();
      return parsed;
    } catch (err) {
      providerCircuitBreaker.recordFailure();
      throw err;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
    }
  }
}

export function createLLMProvider(): LLMProvider {
  const env = getEnv();
  if (env.AI_MODE === 'mock') {
    return new MockLLMProvider();
  }
  return new LiveLangChainProvider(env.LLM_PROVIDER);
}
