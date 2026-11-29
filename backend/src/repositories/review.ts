import { ModerationStatus, ReviewAspect } from '@prisma/client';
import { prisma } from '../lib/db';
import { conflict, notFound } from '../utils/errors';

export interface PublicReviewDTO {
  id: string;
  propertyId: string;
  displayName: string;
  rating: number;
  aspect: ReviewAspect;
  content: string;
  isSynthetic: boolean;
  createdAt: string;
}

export async function listApprovedReviewsForProperty(propertyId: string, limit = 50): Promise<{
  reviews: PublicReviewDTO[];
  totalApproved: number;
  averageRating: number | null;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}> {
  const prop = await prisma.property.findFirst({
    where: { id: propertyId, status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
    select: { id: true },
  });
  if (!prop) {
    throw notFound('Property not found');
  }

  const [rows, grouped] = await Promise.all([
    prisma.review.findMany({
      where: { propertyId, moderationStatus: 'APPROVED' },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: limit,
      select: {
        id: true,
        propertyId: true,
        displayName: true,
        rating: true,
        aspect: true,
        content: true,
        isSynthetic: true,
        createdAt: true,
      },
    }),
    prisma.review.groupBy({
      by: ['rating'],
      where: { propertyId, moderationStatus: 'APPROVED' },
      _count: { _all: true },
    }),
  ]);

  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let totalApproved = 0;
  let weightedSum = 0;
  for (const g of grouped) {
    const r = g.rating as 1 | 2 | 3 | 4 | 5;
    if (r >= 1 && r <= 5) {
      distribution[r] = g._count._all;
      totalApproved += g._count._all;
      weightedSum += r * g._count._all;
    }
  }

  return {
    reviews: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    totalApproved,
    averageRating: totalApproved > 0 ? Number((weightedSum / totalApproved).toFixed(2)) : null,
    distribution,
  };
}

export async function createUserReview(params: {
  propertyId: string;
  authorUserId: string;
  displayName: string;
  rating: number;
  aspect: ReviewAspect;
  content: string;
}): Promise<{ id: string; moderationStatus: ModerationStatus }> {
  const prop = await prisma.property.findFirst({
    where: { id: params.propertyId, status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
    select: { id: true },
  });
  if (!prop) {
    throw notFound('Property not found');
  }

  const existing = await prisma.review.findFirst({
    where: { propertyId: params.propertyId, authorUserId: params.authorUserId },
    select: { id: true },
  });
  if (existing) {
    throw conflict('You have already submitted a review for this property');
  }

  const created = await prisma.review.create({
    data: {
      propertyId: params.propertyId,
      authorUserId: params.authorUserId,
      displayName: params.displayName,
      rating: params.rating,
      aspect: params.aspect,
      content: params.content,
      moderationStatus: 'PENDING',
      isSynthetic: false,
    },
    select: { id: true, moderationStatus: true },
  });

  return created;
}

export async function moderateReviewAndInvalidateSummary(
  reviewId: string,
  decision: 'APPROVED' | 'REJECTED',
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({ where: { id: reviewId } });
    if (!existing) {
      throw notFound('Review not found');
    }

    const updated = await tx.review.update({
      where: { id: reviewId },
      data: { moderationStatus: decision },
      select: {
        id: true,
        propertyId: true,
        moderationStatus: true,
        updatedAt: true,
      },
    });

    // Immediately invalidate cached ReviewSummary whenever moderation changes
    await tx.reviewSummary.deleteMany({
      where: { propertyId: existing.propertyId },
    });

    return updated;
  });
}
