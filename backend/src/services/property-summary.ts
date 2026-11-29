import { prisma } from '../lib/db';
import { createLLMProvider, type LLMProvider } from '../llm/model';
import { SUMMARIZE_PROMPT_VERSION } from '../llm/prompts/summarize';
import { sha256Hex } from '../utils/crypto';
import { notFound } from '../utils/errors';
import { redactPiiAndSecrets } from '../utils/redact';

const SUMMARY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const inFlightSummaries = new Map<string, Promise<ReviewSummaryResponse>>();

export interface ReviewSummaryResponse {
  propertyId: string;
  status: 'READY' | 'PENDING' | 'NO_REVIEWS';
  approvedReviewCount: number;
  summary: {
    overview: string;
    pros: string[];
    cons: string[];
    evidenceReviewIds: string[];
    reviewCount: number;
    averageRating: number;
    lowSampleNotice: boolean;
    generatedAt: string;
    expiresAt: string;
    modelVersion: string;
    promptVersion: string;
  } | null;
}

export async function refreshPropertyReviewSummary(
  propertyId: string,
  customProvider?: LLMProvider,
  signal?: AbortSignal,
): Promise<ReviewSummaryResponse> {
  const existingFlight = inFlightSummaries.get(propertyId);
  if (existingFlight) {
    return existingFlight;
  }

  const job = (async (): Promise<ReviewSummaryResponse> => {
    const property = await prisma.property.findFirst({
      where: { id: propertyId, status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
      select: { id: true, title: true, isSynthetic: true },
    });
    if (!property) {
      throw notFound('Property not found');
    }

    const [newestApproved, aggregate] = await Promise.all([
      prisma.review.findMany({
        where: { propertyId, moderationStatus: 'APPROVED' },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: 10,
      }),
      prisma.review.aggregate({
        where: { propertyId, moderationStatus: 'APPROVED' },
        _count: { _all: true },
        _avg: { rating: true },
      }),
    ]);

    const approvedCount = aggregate._count._all;
    if (approvedCount === 0) {
      await prisma.reviewSummary.deleteMany({ where: { propertyId } });
      return {
        propertyId,
        status: 'NO_REVIEWS',
        approvedReviewCount: 0,
        summary: null,
      };
    }

    const provider = customProvider ?? createLLMProvider();
    const inputHash = sha256Hex(
      JSON.stringify({
        ids: newestApproved.map((r) => `${r.id}:${r.updatedAt.toISOString()}`),
        total: approvedCount,
        modelVersion: provider.modelVersion,
        promptVersion: SUMMARIZE_PROMPT_VERSION,
      }),
    );

    const now = new Date();
    const cached = await prisma.reviewSummary.findUnique({ where: { propertyId } });
    if (cached && cached.inputHash === inputHash && cached.expiresAt > now) {
      return {
        propertyId,
        status: 'READY',
        approvedReviewCount: cached.reviewCount,
        summary: {
          overview: cached.overview,
          pros: cached.pros as string[],
          cons: cached.cons as string[],
          evidenceReviewIds: cached.evidenceReviewIds,
          reviewCount: cached.reviewCount,
          averageRating: Number((cached.averageRatingX100 / 100).toFixed(2)),
          lowSampleNotice: cached.reviewCount < 3,
          generatedAt: cached.generatedAt.toISOString(),
          expiresAt: cached.expiresAt.toISOString(),
          modelVersion: cached.modelVersion,
          promptVersion: cached.promptVersion,
        },
      };
    }

    const generated = await provider.summarizeReviews(
      {
        propertyTitle: property.title,
        isSynthetic: property.isSynthetic,
        reviews: newestApproved.map((r) => ({
          id: r.id,
          rating: r.rating,
          aspect: r.aspect,
          content: redactPiiAndSecrets(r.content),
        })),
      },
      signal,
    );

    const allowedIds = new Set(newestApproved.map((r) => r.id));
    const validEvidenceIds = generated.evidenceReviewIds.filter((id) => allowedIds.has(id));
    const avgRating = aggregate._avg.rating ?? 0;
    const avgX100 = Math.round(avgRating * 100);
    const expiresAt = new Date(now.getTime() + SUMMARY_TTL_MS);

    // Re-check latest approved set hash before storing to prevent stale writes during concurrent moderation
    const latestCheck = await prisma.review.findMany({
      where: { propertyId, moderationStatus: 'APPROVED' },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 10,
      select: { id: true, updatedAt: true },
    });
    const latestCount = await prisma.review.count({
      where: { propertyId, moderationStatus: 'APPROVED' },
    });
    const latestHash = sha256Hex(
      JSON.stringify({
        ids: latestCheck.map((r) => `${r.id}:${r.updatedAt.toISOString()}`),
        total: latestCount,
        modelVersion: provider.modelVersion,
        promptVersion: SUMMARIZE_PROMPT_VERSION,
      }),
    );

    if (latestHash !== inputHash) {
      return {
        propertyId,
        status: 'PENDING',
        approvedReviewCount: latestCount,
        summary: null,
      };
    }

    const saved = await prisma.reviewSummary.upsert({
      where: { propertyId },
      update: {
        overview: generated.overview,
        pros: generated.pros,
        cons: generated.cons,
        evidenceReviewIds: validEvidenceIds,
        reviewCount: approvedCount,
        averageRatingX100: avgX100,
        generatedAt: now,
        expiresAt,
        inputHash,
        modelVersion: provider.modelVersion,
        promptVersion: SUMMARIZE_PROMPT_VERSION,
      },
      create: {
        propertyId,
        overview: generated.overview,
        pros: generated.pros,
        cons: generated.cons,
        evidenceReviewIds: validEvidenceIds,
        reviewCount: approvedCount,
        averageRatingX100: avgX100,
        generatedAt: now,
        expiresAt,
        inputHash,
        modelVersion: provider.modelVersion,
        promptVersion: SUMMARIZE_PROMPT_VERSION,
      },
    });

    return {
      propertyId,
      status: 'READY',
      approvedReviewCount: saved.reviewCount,
      summary: {
        overview: saved.overview,
        pros: saved.pros as string[],
        cons: saved.cons as string[],
        evidenceReviewIds: saved.evidenceReviewIds,
        reviewCount: saved.reviewCount,
        averageRating: Number((saved.averageRatingX100 / 100).toFixed(2)),
        lowSampleNotice: saved.reviewCount < 3,
        generatedAt: saved.generatedAt.toISOString(),
        expiresAt: saved.expiresAt.toISOString(),
        modelVersion: saved.modelVersion,
        promptVersion: saved.promptVersion,
      },
    };
  })();

  inFlightSummaries.set(propertyId, job);
  try {
    return await job;
  } finally {
    inFlightSummaries.delete(propertyId);
  }
}
