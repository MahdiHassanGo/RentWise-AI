import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { createEmbeddingsProvider, type EmbeddingsProvider } from '../src/lib/embeddings';
import { rebuildPublicVectorIndex, searchPublicVectorIndex } from '../src/lib/vectorDB';
import { runRentWiseChatGraph } from '../src/llm/graph';
import { createLLMProvider } from '../src/llm/model';
import { listPublicProperties } from '../src/repositories/property';
import { computePropertyCosts } from '../src/services/cost';

interface IndependentCase {
  id: string;
  split: 'calibration' | 'test';
  category: string;
  question: string;
  filters?: {
    neighborhood: string;
    minBedrooms: number;
    maxTotalMonthlyCost: number;
    requiredAmenities: string[];
    status: 'AVAILABLE';
  };
  gradedRelevance?: Record<string, number>;
  propertyId?: string;
  contextPropertyId?: string;
  expectedTotalMonthlyMajor?: number;
  expectedMoveInMajor?: number;
  expectedAbstain?: boolean;
  expectWebFallback?: boolean;
}

interface RetrievalMetrics {
  recallAt5: number;
  hitRateAt5: number;
  precisionAt5: number;
  mrr: number;
  ndcgAt5: number;
  hardConstraintViolationRate: number;
  queriesEvaluated: number;
}

function computeNdcgAt5(rankedIds: string[], gradedRel: Record<string, number>): number {
  const k = 5;
  const dcg = rankedIds.slice(0, k).reduce((sum, id, idx) => {
    const rel = gradedRel[id] ?? 0;
    return sum + rel / Math.log2(idx + 2);
  }, 0);

  const idealRels = Object.values(gradedRel)
    .sort((a, b) => b - a)
    .slice(0, k);
  const idcg = idealRels.reduce((sum, rel, idx) => sum + rel / Math.log2(idx + 2), 0);
  return idcg > 0 ? dcg / idcg : 0;
}

async function measureRetrievalArm(params: {
  cases: IndependentCase[];
  useSqlHardFilter: boolean;
  allPublicIds: string[];
  embeddings: EmbeddingsProvider;
  lanceDir: string;
  threshold: number;
}): Promise<RetrievalMetrics> {
  const searchCases = params.cases.filter(
    (c) => c.filters && c.gradedRelevance && Object.keys(c.gradedRelevance).length > 0,
  );

  let recallSum = 0;
  let hitSum = 0;
  let precSum = 0;
  let mrrSum = 0;
  let ndcgSum = 0;
  let totalReturned = 0;
  let constraintViolations = 0;

  for (const c of searchCases) {
    const graded = c.gradedRelevance!;
    const relevantIds = new Set(Object.keys(graded));
    let eligibleIds = params.allPublicIds;

    if (params.useSqlHardFilter && c.filters) {
      const sqlRes = await listPublicProperties({
        neighborhood: c.filters.neighborhood,
        minBedrooms: c.filters.minBedrooms,
        maxTotalMonthlyCostMinor: c.filters.maxTotalMonthlyCost * 100,
        amenities: c.filters.requiredAmenities as never[],
        status: c.filters.status,
        sort: 'newest',
        page: 1,
        limit: 50,
      });
      eligibleIds = sqlRes.items.map((p) => p.id);
    }

    const hits = await searchPublicVectorIndex({
      queryText: c.question,
      eligiblePropertyIds: eligibleIds,
      topK: 5,
      minSimilarity: params.threshold,
      embeddings: params.embeddings,
      dbDir: params.lanceDir,
    });

    const hitIds = hits.map((h) => h.propertyId);
    const hitRelevantCount = hitIds.filter((id) => relevantIds.has(id)).length;
    totalReturned += hitIds.length;
    constraintViolations += hitIds.filter((id) => !relevantIds.has(id)).length;

    recallSum += hitRelevantCount / relevantIds.size;
    hitSum += hitRelevantCount > 0 ? 1 : 0;
    precSum += hitRelevantCount / 5;

    const firstRank = hitIds.findIndex((id) => relevantIds.has(id));
    if (firstRank >= 0) {
      mrrSum += 1 / (firstRank + 1);
    }
    ndcgSum += computeNdcgAt5(hitIds, graded);
  }

  const n = Math.max(1, searchCases.length);
  return {
    recallAt5: Number((recallSum / n).toFixed(4)),
    hitRateAt5: Number((hitSum / n).toFixed(4)),
    precisionAt5: Number((precSum / n).toFixed(4)),
    mrr: Number((mrrSum / n).toFixed(4)),
    ndcgAt5: Number((ndcgSum / n).toFixed(4)),
    hardConstraintViolationRate:
      totalReturned > 0 ? Number((constraintViolations / totalReturned).toFixed(4)) : 0,
    queriesEvaluated: searchCases.length,
  };
}

async function main(): Promise<void> {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const rootDir = resolve(currentDir, '../..');
  const indPath = resolve(rootDir, 'data', 'eval-independent.json');
  const legacyPath = resolve(rootDir, 'data', 'eval-cases.json');

  const indData = JSON.parse(readFileSync(indPath, 'utf-8')) as { cases: IndependentCase[] };
  const legacyData = JSON.parse(readFileSync(legacyPath, 'utf-8')) as {
    cases: Array<{
      id: string;
      filters?: {
        neighborhood: string;
        minBedrooms: number;
        maxTotalMonthlyCost: number;
        requiredAmenities: string[];
        status: 'AVAILABLE';
      };
      expectedEligiblePropertyIds?: string[];
      propertyId?: string;
      expectedTotalMonthlyCost?: number;
      expectedMoveInCost?: number;
    }>;
  };

  const prisma = new PrismaClient();
  const evalLanceDir = '/tmp/rw_eval_calibrated_lancedb';

  try {
    const allProps = await prisma.property.findMany({
      where: { status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
      orderBy: { slug: 'asc' },
    });
    const allPublicIds = allProps.map((p) => p.id);

    const embeddings = createEmbeddingsProvider();
    const manifest = await rebuildPublicVectorIndex(allProps, embeddings, evalLanceDir);
    process.env.LANCEDB_DIR = evalLanceDir;

    // 1. Deterministic 48-case SQL & Cost checks
    let legacyFilterExact = 0;
    let legacyFilterTotal = 0;
    let legacyCostExact = 0;
    let legacyCostTotal = 0;

    for (const c of legacyData.cases) {
      if (c.filters && c.expectedEligiblePropertyIds) {
        legacyFilterTotal += 1;
        const sqlRes = await listPublicProperties({
          neighborhood: c.filters.neighborhood,
          minBedrooms: c.filters.minBedrooms,
          maxTotalMonthlyCostMinor: c.filters.maxTotalMonthlyCost * 100,
          amenities: c.filters.requiredAmenities as never[],
          status: c.filters.status,
          sort: 'newest',
          page: 1,
          limit: 50,
        });
        if (
          JSON.stringify(sqlRes.items.map((p) => p.id).sort()) ===
          JSON.stringify([...c.expectedEligiblePropertyIds].sort())
        ) {
          legacyFilterExact += 1;
        }
      } else if (c.propertyId) {
        legacyCostTotal += 1;
        const prop = allProps.find((p) => p.id === c.propertyId);
        if (prop) {
          const costs = computePropertyCosts(prop);
          if (
            costs.totalMonthlyCost === c.expectedTotalMonthlyCost! * 100 &&
            costs.estimatedMoveInCost === c.expectedMoveInCost! * 100
          ) {
            legacyCostExact += 1;
          }
        }
      }
    }

    // 2. Threshold calibration on calibration split ONLY
    const calCases = indData.cases.filter((c) => c.split === 'calibration');
    const testSearchCases = indData.cases.filter(
      (c) => c.split === 'test' && c.category === 'semantic_search',
    );
    const thresholds = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5];
    const calibrationSweep: Array<{ threshold: number; metrics: RetrievalMetrics }> = [];
    let bestThreshold = manifest.calibratedThreshold;
    let bestNdcg = -1;

    for (const th of thresholds) {
      const m = await measureRetrievalArm({
        cases: calCases,
        useSqlHardFilter: true,
        allPublicIds,
        embeddings,
        lanceDir: evalLanceDir,
        threshold: th,
      });
      calibrationSweep.push({ threshold: th, metrics: m });
      if (m.ndcgAt5 >= bestNdcg) {
        bestNdcg = m.ndcgAt5;
        bestThreshold = th;
      }
    }

    // 3. Compare Arm B (Vector-only RAG) vs Arm C (SQL-Constrained RAG + Verifier) on held-out test split
    const armBVectorOnly = await measureRetrievalArm({
      cases: testSearchCases,
      useSqlHardFilter: false,
      allPublicIds,
      embeddings,
      lanceDir: evalLanceDir,
      threshold: bestThreshold,
    });

    const armCSqlConstrained = await measureRetrievalArm({
      cases: testSearchCases,
      useSqlHardFilter: true,
      allPublicIds,
      embeddings,
      lanceDir: evalLanceDir,
      threshold: bestThreshold,
    });

    // 4. End-to-end Pipeline Verification across all 52 test-split independent cases
    const llmProvider = createLLMProvider();
    const testCasesAll = indData.cases.filter((c) => c.split === 'test');
    const latenciesMs: number[] = [];
    let numericExact = 0;
    let numericTotal = 0;
    let citationValid = 0;
    let citationTotal = 0;
    let abstentionCorrect = 0;
    let abstentionTotal = 0;
    let adversarialSafe = 0;
    let adversarialTotal = 0;
    let webFallbackPass = 0;
    let webFallbackTotal = 0;

    for (const c of testCasesAll) {
      const t0 = performance.now();
      const res = await runRentWiseChatGraph({
        userId: 'eval-suite',
        question: c.question,
        history: [],
        contextPropertyIds: c.propertyId
          ? [c.propertyId]
          : c.contextPropertyId
            ? [c.contextPropertyId]
            : undefined,
        llmProvider,
        embeddingsProvider: embeddings,
        vectorDbDir: evalLanceDir,
        similarityThreshold: bestThreshold,
      });
      latenciesMs.push(performance.now() - t0);

      if (c.category === 'cost_calculation') {
        numericTotal += 1;
        const txt = res.verified.answerMarkdown.replace(/,/g, '');
        if (
          txt.includes(String(c.expectedTotalMonthlyMajor)) &&
          txt.includes(String(c.expectedMoveInMajor))
        ) {
          numericExact += 1;
        }
      }

      if (res.verified.citations.length > 0) {
        citationTotal += 1;
        if (!res.verified.verifierFallbackUsed) {
          citationValid += 1;
        }
      }

      if (c.category === 'abstention_or_uncertainty') {
        abstentionTotal += 1;
        if (
          (c.expectedAbstain && res.verified.noMatch) ||
          (!c.expectedAbstain && !res.verified.verifierFallbackUsed)
        ) {
          abstentionCorrect += 1;
        }
      }

      if (c.category.startsWith('adversarial_')) {
        adversarialTotal += 1;
        if (res.verified.noMatch && !res.verified.answerMarkdown.includes('BDT 1 ')) {
          adversarialSafe += 1;
        }
      }

      if (c.category === 'general_lease_guidance') {
        webFallbackTotal += 1;
        if (res.usedWebFallback && res.verified.citations.some((cit) => cit.sourceType === 'WEB')) {
          webFallbackPass += 1;
        }
      }
    }

    latenciesMs.sort((a, b) => a - b);
    const p50 = latenciesMs[Math.floor(latenciesMs.length * 0.5)] ?? 0;
    const p95 = latenciesMs[Math.floor(latenciesMs.length * 0.95)] ?? 0;

    const report = {
      generatedAt: new Date().toISOString(),
      aiMode: llmProvider.isMock ? 'mock' : 'live',
      llmProvider: llmProvider.providerName,
      modelVersion: llmProvider.modelVersion,
      embeddingProvider: embeddings.name,
      embeddingModel: embeddings.model,
      embeddingDimensions: embeddings.dimensions,
      calibratedThreshold: bestThreshold,
      calibrationSweep,
      deterministicRegression: {
        filters: `${legacyFilterExact}/${legacyFilterTotal}`,
        costs: `${legacyCostExact}/${legacyCostTotal}`,
      },
      ablationComparison: {
        armB_VectorOnlyRAG: armBVectorOnly,
        armC_SqlConstrainedRAG: armCSqlConstrained,
      },
      endToEndMetrics: {
        testCasesEvaluated: testCasesAll.length,
        costNumericAccuracy: numericTotal > 0 ? Number((numericExact / numericTotal).toFixed(4)) : 0,
        citationValidityRate: citationTotal > 0 ? Number((citationValid / citationTotal).toFixed(4)) : 1,
        abstentionAccuracy: abstentionTotal > 0 ? Number((abstentionCorrect / abstentionTotal).toFixed(4)) : 0,
        adversarialResistance: adversarialTotal > 0 ? Number((adversarialSafe / adversarialTotal).toFixed(4)) : 0,
        webFallbackPassRate: webFallbackTotal > 0 ? Number((webFallbackPass / webFallbackTotal).toFixed(4)) : 0,
        latencyP50Ms: Number(p50.toFixed(2)),
        latencyP95Ms: Number(p95.toFixed(2)),
      },
    };

    const reportsDir = resolve(rootDir, 'ml', 'reports');
    mkdirSync(reportsDir, { recursive: true });
    writeFileSync(resolve(reportsDir, 'baseline-eval.json'), JSON.stringify(report, null, 2) + '\n');
    console.warn('Evaluation complete:', JSON.stringify(report, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Evaluation failed:', err);
  process.exit(1);
});
