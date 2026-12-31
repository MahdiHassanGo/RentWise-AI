import { AsyncLocalStorage } from 'node:async_hooks';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { prisma } from '../lib/db';
import type { EmbeddingsProvider } from '../lib/embeddings';
import { searchPublicVectorIndex } from '../lib/vectorDB';
import { listPublicProperties } from '../repositories/property';
import { computePropertyCosts } from '../services/cost';
import { rankProperties } from '../services/ranking';
import { redactPiiAndSecrets } from '../utils/redact';
import {
  createLLMProvider,
  answerWithoutGeneration,
  type EvidencePropertyRecord,
  type EvidenceReviewRecord,
  type EvidenceWebRecord,
  type LLMChatOutput,
  type LLMProvider,
} from './model';
import {
  extractQueryIntent,
  passesHardConstraints,
  searchTavilyGeneralGuidance,
  type ExtractedIntent,
} from './tools';
import {
  inspectOutputGrounding,
  verifyAndGroundChatOutput,
  type VerifiedChatResult,
} from './verification/verifier';

interface GraphRunContext {
  signal?: AbortSignal;
  embeddingsProvider?: EmbeddingsProvider;
  vectorDbDir?: string;
  similarityThreshold?: number;
}

const requestContextStorage = new AsyncLocalStorage<GraphRunContext>();

function getActiveSignal(): AbortSignal | undefined {
  return requestContextStorage.getStore()?.signal;
}

function throwIfAborted(): void {
  if (getActiveSignal()?.aborted) {
    throw new Error('Chat request aborted by caller');
  }
}

export interface RecommendedPropertyCard {
  propertyId: string;
  slug: string;
  title: string;
  neighborhood: string;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  currency: string;
  monthlyRentMajor: number;
  totalMonthlyMajor: number | null;
  status: 'AVAILABLE' | 'UNAVAILABLE';
  imageUrl: string;
}

const GraphState = Annotation.Root({
  userId: Annotation<string>,
  rawQuestion: Annotation<string>,
  sanitizedQuestion: Annotation<string>,
  history: Annotation<Array<{ role: 'USER' | 'ASSISTANT'; content: string }>>,
  contextPropertyIds: Annotation<string[]>,
  intent: Annotation<ExtractedIntent | null>,
  eligiblePropertyIds: Annotation<string[]>,
  vectorHitIds: Annotation<string[]>,
  evidenceProperties: Annotation<EvidencePropertyRecord[]>,
  evidenceReviews: Annotation<EvidenceReviewRecord[]>,
  evidenceWeb: Annotation<EvidenceWebRecord[]>,
  usedWebFallback: Annotation<boolean>,
  noMatchReason: Annotation<string | null>,
  rawOutput: Annotation<LLMChatOutput | null>,
  verifiedResult: Annotation<VerifiedChatResult | null>,
});

export interface RunChatGraphParams {
  userId: string;
  question: string;
  history: Array<{ role: 'USER' | 'ASSISTANT'; content: string }>;
  contextPropertyIds?: string[];
  llmProvider?: LLMProvider;
  embeddingsProvider?: EmbeddingsProvider;
  vectorDbDir?: string;
  similarityThreshold?: number;
  signal?: AbortSignal;
}

export function buildRentWiseGraph(customProvider?: LLMProvider) {
  const provider = customProvider ?? createLLMProvider();

  const graph = new StateGraph(GraphState)
    .addNode('validateAndRedact', async (state) => {
      throwIfAborted();
      return {
        sanitizedQuestion: redactPiiAndSecrets(state.rawQuestion.trim()),
        history: state.history.slice(-20).map((m) => ({
          role: m.role,
          content: redactPiiAndSecrets(m.content),
        })),
        intent: null,
        eligiblePropertyIds: [],
        vectorHitIds: [],
        evidenceProperties: [],
        evidenceReviews: [],
        evidenceWeb: [],
        usedWebFallback: false,
        noMatchReason: null,
        rawOutput: null,
        verifiedResult: null,
      };
    })
    .addNode('extractIntent', async (state) => {
      throwIfAborted();
      const rows = await prisma.property.findMany({
        where: { status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
        distinct: ['neighborhood'],
        select: { neighborhood: true },
      });
      const neighborhoods = rows.map((r) => r.neighborhood);
      return {
        intent: extractQueryIntent(
          state.sanitizedQuestion,
          neighborhoods.length > 0 ? neighborhoods : undefined,
        ),
      };
    })
    .addNode('sqlHardFilter', async (state) => {
      throwIfAborted();
      const intent = state.intent!;
      if (intent.refusalReason || intent.intentType === 'GENERAL_LEASE') {
        return { eligiblePropertyIds: [] };
      }

      // Context-scoped properties STILL respect hard constraints and availability rules
      if (state.contextPropertyIds.length > 0) {
        const ctxRows = await prisma.property.findMany({
          where: {
            id: { in: state.contextPropertyIds },
            status: { in: ['AVAILABLE', 'UNAVAILABLE'] },
          },
        });
        const passing = ctxRows.filter((p) => passesHardConstraints(p, intent).passes);
        if (passing.length > 0) {
          return { eligiblePropertyIds: passing.map((p) => p.id) };
        }
        // Keep single focused context property strictly as non-recommendable informational evidence
        return {
          eligiblePropertyIds: ctxRows.map((p) => p.id),
          noMatchReason:
            'The selected property does not satisfy all stated availability or filter constraints and cannot be recommended as matching.',
        };
      }

      const res = await listPublicProperties({
        neighborhood: intent.neighborhood,
        minBedrooms: intent.minBedrooms,
        maxTotalMonthlyCostMinor:
          intent.maxTotalMonthlyCostMajor !== undefined
            ? intent.maxTotalMonthlyCostMajor * 100
            : undefined,
        propertyType: intent.propertyType,
        furnishing: intent.furnishing,
        amenities: intent.requiredAmenities,
        petsAllowed: intent.petsAllowed,
        status: 'AVAILABLE',
        sort: intent.maxTotalMonthlyCostMajor !== undefined ? 'total_cost_asc' : 'newest',
        page: 1,
        limit: 500,
      });

      if (res.items.length === 0) {
        return {
          eligiblePropertyIds: [],
          noMatchReason:
            'No homes match all your filters. Try a nearby neighborhood or increase your monthly budget.',
        };
      }

      return { eligiblePropertyIds: res.items.map((p) => p.id) };
    })
    .addNode('vectorSearch', async (state) => {
      throwIfAborted();
      if (state.eligiblePropertyIds.length === 0) {
        return { vectorHitIds: [] };
      }
      if (state.contextPropertyIds.length > 0) {
        return { vectorHitIds: state.eligiblePropertyIds.slice(0, 5) };
      }
      const ctx = requestContextStorage.getStore();
      const hits = await searchPublicVectorIndex({
        queryText: state.sanitizedQuestion,
        eligiblePropertyIds: state.eligiblePropertyIds,
        topK: 5,
        minSimilarity: ctx?.similarityThreshold,
        embeddings: ctx?.embeddingsProvider,
        dbDir: ctx?.vectorDbDir,
        signal: getActiveSignal(),
      });
      const hitIds = hits.length > 0 ? hits.map((h) => h.propertyId) : state.eligiblePropertyIds.slice(0, 5);
      return { vectorHitIds: hitIds };
    })
    .addNode('coverageAndWebFallback', async (state) => {
      throwIfAborted();
      const intent = state.intent!;
      if (intent.refusalReason || intent.intentType !== 'GENERAL_LEASE') {
        return { evidenceWeb: [], usedWebFallback: false };
      }
      const web = await searchTavilyGeneralGuidance(state.sanitizedQuestion, getActiveSignal());
      return {
        evidenceWeb: web.map((w, idx) => ({
          evidenceId: `W${idx + 1}`,
          title: w.title,
          url: w.url,
          snippet: w.snippet,
        })),
        usedWebFallback: web.length > 0,
      };
    })
    .addNode('assembleEvidence', async (state) => {
      throwIfAborted();
      const intent = state.intent!;
      if (intent.refusalReason || state.vectorHitIds.length === 0) {
        return { evidenceProperties: [], evidenceReviews: [] };
      }

      // Immediate canonical PostgreSQL recheck before ranking/evidence assembly
      const props = await prisma.property.findMany({
        where: {
          id: { in: state.vectorHitIds },
          status: { in: ['AVAILABLE', 'UNAVAILABLE'] },
        },
      });

      const evaluations = new Map(
        props.map((p) => [p.id, passesHardConstraints(p, intent)]),
      );

      const propIds = props.map((p) => p.id);
      const [reviews, groupedReviews] = await Promise.all([
        prisma.review.findMany({
          where: {
            propertyId: { in: propIds },
            moderationStatus: 'APPROVED',
          },
          orderBy: [{ createdAt: 'desc' }],
          take: 10,
        }),
        prisma.review.groupBy({
          by: ['propertyId'],
          where: {
            propertyId: { in: propIds },
            moderationStatus: 'APPROVED',
          },
          _count: { _all: true },
          _avg: { rating: true },
        }),
      ]);

      const statsByProp = new Map<string, { count: number; avg: number | null }>();
      for (const g of groupedReviews) {
        statsByProp.set(g.propertyId, {
          count: g._count._all,
          avg: g._avg.rating !== null ? Number(g._avg.rating.toFixed(2)) : null,
        });
      }

      const ranked = rankProperties(
        props.map((p) => ({
          id: p.id,
          neighborhood: p.neighborhood,
          areaSqft: p.areaSqft,
          furnishing: p.furnishing,
          amenities: p.amenities,
          estimatedTransitDistanceM: p.estimatedTransitDistanceM,
          currency: p.currency,
          monthlyRent: p.monthlyRent,
          serviceCharge: p.serviceCharge,
          estimatedMonthlyUtilities: p.estimatedMonthlyUtilities,
          securityDeposit: p.securityDeposit,
          oneTimeFee: p.oneTimeFee,
          approvedReviewCount: statsByProp.get(p.id)?.count ?? 0,
          approvedAverageRating: statsByProp.get(p.id)?.avg ?? null,
        })),
        {
          neighborhood: intent.neighborhood,
          maxTotalMonthlyCostMinor:
            intent.maxTotalMonthlyCostMajor !== undefined
              ? intent.maxTotalMonthlyCostMajor * 100
              : undefined,
          optionalAmenities: intent.requiredAmenities,
        },
      );

      const scoreMap = new Map(ranked.map((r) => [r.propertyId, r.preferenceMatchScore]));
      const orderedProps = [...props].sort((a, b) => {
        const eligA = evaluations.get(a.id)?.passes ? 1 : 0;
        const eligB = evaluations.get(b.id)?.passes ? 1 : 0;
        if (eligB !== eligA) return eligB - eligA;
        return (scoreMap.get(b.id) ?? 0) - (scoreMap.get(a.id) ?? 0);
      });

      const evidenceProperties: EvidencePropertyRecord[] = orderedProps.map((p, idx) => {
        const costs = computePropertyCosts(p);
        const evalRes = evaluations.get(p.id) ?? { passes: false, failureReasons: ['Unknown'] };
        return {
          evidenceId: `P${idx + 1}`,
          propertyId: p.id,
          slug: p.slug,
          title: p.title,
          neighborhood: p.neighborhood,
          status: p.status as 'AVAILABLE' | 'UNAVAILABLE',
          eligibleForRecommendation: evalRes.passes,
          constraintFailureReasons: evalRes.failureReasons,
          bedrooms: p.bedrooms,
          bathrooms: p.bathrooms,
          areaSqft: p.areaSqft,
          furnishing: p.furnishing,
          amenities: p.amenities,
          petsAllowed: p.petsAllowed,
          currency: p.currency,
          monthlyRentMajor: Math.round(costs.monthlyRent / 100),
          serviceChargeMajor: costs.serviceCharge !== null ? Math.round(costs.serviceCharge / 100) : null,
          utilitiesMajor:
            costs.estimatedMonthlyUtilities !== null
              ? Math.round(costs.estimatedMonthlyUtilities / 100)
              : null,
          totalMonthlyMajor:
            costs.totalMonthlyCost !== null ? Math.round(costs.totalMonthlyCost / 100) : null,
          depositMajor: costs.securityDeposit !== null ? Math.round(costs.securityDeposit / 100) : null,
          oneTimeFeeMajor: costs.oneTimeFee !== null ? Math.round(costs.oneTimeFee / 100) : null,
          moveInMajor:
            costs.estimatedMoveInCost !== null ? Math.round(costs.estimatedMoveInCost / 100) : null,
          imageUrl: p.imageUrls[0] ?? '/images/properties/apt-1.jpg',
          isSynthetic: p.isSynthetic,
          preferenceScore: scoreMap.get(p.id),
        };
      });

      const titleMap = new Map(props.map((p) => [p.id, p.title]));
      const uniqueReviews = new Map<string, (typeof reviews)[number]>();
      for (const review of reviews) {
        const key = review.content.trim().toLowerCase().replace(/\s+/g, ' ');
        if (!uniqueReviews.has(key)) uniqueReviews.set(key, review);
      }
      const evidenceReviews: EvidenceReviewRecord[] = [...uniqueReviews.values()].slice(0, 6).map((r, idx) => ({
        evidenceId: `R${idx + 1}`,
        reviewId: r.id,
        propertyId: r.propertyId,
        propertyTitle: titleMap.get(r.propertyId) ?? 'Property',
        rating: r.rating,
        aspect: r.aspect,
        content: redactPiiAndSecrets(r.content),
        isSynthetic: r.isSynthetic,
      }));

      return { evidenceProperties, evidenceReviews };
    })
    .addNode('generateAnswer', async (state) => {
      throwIfAborted();
      const input = {
        question: state.sanitizedQuestion,
        history: state.history,
        properties: state.evidenceProperties,
        reviews: state.evidenceReviews,
        webResults: state.evidenceWeb,
        refusalReason: state.intent?.refusalReason ?? null,
        noMatchReason: state.intent?.intentType === 'GENERAL_LEASE' && !state.evidenceWeb.length
          ? 'I could not find a source for this lease question. Please check the lease with a qualified local adviser.'
          : state.noMatchReason,
      };
      const rawOutput = answerWithoutGeneration(input) ??
        await provider.generateChat(input, getActiveSignal());
      return { rawOutput };
    })
    .addNode('verifyOrFallback', async (state) => {
      throwIfAborted();
      let candidateOutput = state.rawOutput!;
      let hadRepairAttempt = false;

      const initialInspection = inspectOutputGrounding({
        rawOutput: candidateOutput,
        properties: state.evidenceProperties,
        reviews: state.evidenceReviews,
        webResults: state.evidenceWeb,
      });

      // Bounded single repair pass if provider supports repairChat and initial output failed grounding
      if (initialInspection.issues.length > 0 && provider.repairChat) {
        hadRepairAttempt = true;
        try {
          candidateOutput = await provider.repairChat(
            {
              question: state.sanitizedQuestion,
              history: state.history,
              properties: state.evidenceProperties,
              reviews: state.evidenceReviews,
              webResults: state.evidenceWeb,
              refusalReason: state.intent?.refusalReason ?? null,
              noMatchReason: state.noMatchReason,
            },
            candidateOutput,
            initialInspection.issues,
            getActiveSignal(),
          );
        } catch {
          // Keep original candidate so verifier triggers deterministic canonical fallback cleanly
        }
      }

      const verifiedResult = verifyAndGroundChatOutput({
        rawOutput: candidateOutput,
        properties: state.evidenceProperties,
        reviews: state.evidenceReviews,
        webResults: state.evidenceWeb,
        hadRepairAttempt,
      });
      return { verifiedResult };
    })
    .addEdge(START, 'validateAndRedact')
    .addEdge('validateAndRedact', 'extractIntent')
    .addEdge('extractIntent', 'sqlHardFilter')
    .addEdge('sqlHardFilter', 'vectorSearch')
    .addEdge('vectorSearch', 'coverageAndWebFallback')
    .addEdge('coverageAndWebFallback', 'assembleEvidence')
    .addEdge('assembleEvidence', 'generateAnswer')
    .addEdge('generateAnswer', 'verifyOrFallback')
    .addEdge('verifyOrFallback', END);

  return graph.compile();
}

let sharedCompiledGraph: ReturnType<typeof buildRentWiseGraph> | null = null;

export async function runRentWiseChatGraph(params: RunChatGraphParams): Promise<{
  verified: VerifiedChatResult;
  recommendedCards: RecommendedPropertyCard[];
  usedWebFallback: boolean;
  providerName: string;
  modelVersion: string;
  isMock: boolean;
}> {
  const provider = params.llmProvider ?? createLLMProvider();
  const compiled = params.llmProvider
    ? buildRentWiseGraph(params.llmProvider)
    : (sharedCompiledGraph ??= buildRentWiseGraph(provider));

  const finalState = await requestContextStorage.run(
    {
      signal: params.signal,
      embeddingsProvider: params.embeddingsProvider,
      vectorDbDir: params.vectorDbDir,
      similarityThreshold: params.similarityThreshold,
    },
    async () =>
      compiled.invoke({
      userId: params.userId,
      rawQuestion: params.question,
      sanitizedQuestion: '',
      history: params.history.slice(-20),
      contextPropertyIds: params.contextPropertyIds ?? [],
      intent: null,
      eligiblePropertyIds: [],
      vectorHitIds: [],
      evidenceProperties: [],
      evidenceReviews: [],
      evidenceWeb: [],
      usedWebFallback: false,
      noMatchReason: null,
      rawOutput: null,
      verifiedResult: null,
    }),
  );

  const verified = finalState.verifiedResult!;
  const recIds = new Set(verified.recommendations.map((r) => r.propertyId));
  const recommendedCards: RecommendedPropertyCard[] = finalState.evidenceProperties
    .filter((p) => recIds.has(p.propertyId) && p.eligibleForRecommendation)
    .map((p) => ({
      propertyId: p.propertyId,
      slug: p.slug,
      title: p.title,
      neighborhood: p.neighborhood,
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      areaSqft: p.areaSqft,
      currency: p.currency,
      monthlyRentMajor: p.monthlyRentMajor,
      totalMonthlyMajor: p.totalMonthlyMajor,
      status: p.status,
      imageUrl: p.imageUrl,
    }));

  return {
    verified,
    recommendedCards,
    usedWebFallback: finalState.usedWebFallback,
    providerName: provider.providerName,
    modelVersion: provider.modelVersion,
    isMock: provider.isMock,
  };
}
