import { IndexAction, Prisma, Property, PropertyStatus } from '@prisma/client';
import { prisma } from '../lib/db';
import { computePropertyCosts, type PropertyCostBreakdown } from '../services/cost';

export interface PublicPropertyDTO {
  id: string;
  slug: string;
  title: string;
  city: string;
  country: string;
  neighborhood: string;
  currency: string;
  propertyType: Property['propertyType'];
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  minimumLeaseMonths: number;
  furnishing: Property['furnishing'];
  amenities: Property['amenities'];
  petsAllowed: boolean;
  estimatedTransitDistanceM: number;
  estimatedNoiseLevel: Property['estimatedNoiseLevel'];
  status: 'AVAILABLE' | 'UNAVAILABLE';
  availableFrom: string | null;
  description: string;
  imageUrls: string[];
  sourceType: Property['sourceType'];
  isSynthetic: boolean;
  updatedAt: string;
  publishedAt: string | null;
  costs: PropertyCostBreakdown;
  reviewStats: {
    approvedCount: number;
    averageRating: number | null;
  };
}

export interface PropertyFilterParams {
  q?: string;
  neighborhood?: string;
  propertyType?: Property['propertyType'];
  furnishing?: Property['furnishing'];
  minBedrooms?: number;
  minBathrooms?: number;
  maxMonthlyRentMinor?: number;
  maxTotalMonthlyCostMinor?: number;
  petsAllowed?: boolean;
  amenities?: Property['amenities'];
  status: 'AVAILABLE' | 'UNAVAILABLE' | 'ALL';
  sort: 'total_cost_asc' | 'total_cost_desc' | 'rent_asc' | 'rent_desc' | 'newest' | 'rating_desc';
  page: number;
  limit: number;
}

export function toPublicPropertyDTO(
  p: Property,
  reviewStats: { approvedCount: number; averageRating: number | null },
): PublicPropertyDTO {
  if (p.status !== 'AVAILABLE' && p.status !== 'UNAVAILABLE') {
    throw new Error(`Attempted to serialize non-public property status: ${p.status}`);
  }
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    city: p.city,
    country: p.country,
    neighborhood: p.neighborhood,
    currency: p.currency,
    propertyType: p.propertyType,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    areaSqft: p.areaSqft,
    minimumLeaseMonths: p.minimumLeaseMonths,
    furnishing: p.furnishing,
    amenities: p.amenities,
    petsAllowed: p.petsAllowed,
    estimatedTransitDistanceM: p.estimatedTransitDistanceM,
    estimatedNoiseLevel: p.estimatedNoiseLevel,
    status: p.status,
    availableFrom: p.availableFrom ? p.availableFrom.toISOString().slice(0, 10) : null,
    description: p.description,
    imageUrls: p.imageUrls,
    sourceType: p.sourceType,
    isSynthetic: p.isSynthetic,
    updatedAt: p.updatedAt.toISOString(),
    publishedAt: p.publishedAt ? p.publishedAt.toISOString() : null,
    costs: computePropertyCosts(p),
    reviewStats,
  };
}

export function buildPublicWhereClause(params: Omit<PropertyFilterParams, 'sort' | 'page' | 'limit'>): Prisma.PropertyWhereInput {
  const allowedStatuses: PropertyStatus[] =
    params.status === 'ALL' ? ['AVAILABLE', 'UNAVAILABLE'] : [params.status];

  const where: Prisma.PropertyWhereInput = {
    status: { in: allowedStatuses },
  };

  if (params.q) {
    where.OR = [
      { title: { contains: params.q, mode: 'insensitive' } },
      { neighborhood: { contains: params.q, mode: 'insensitive' } },
      { description: { contains: params.q, mode: 'insensitive' } },
    ];
  }
  if (params.neighborhood) {
    where.neighborhood = { equals: params.neighborhood, mode: 'insensitive' };
  }
  if (params.propertyType) {
    where.propertyType = params.propertyType;
  }
  if (params.furnishing) {
    where.furnishing = params.furnishing;
  }
  if (params.minBedrooms !== undefined) {
    where.bedrooms = { gte: params.minBedrooms };
  }
  if (params.minBathrooms !== undefined) {
    where.bathrooms = { gte: params.minBathrooms };
  }
  if (params.maxMonthlyRentMinor !== undefined) {
    where.monthlyRent = { lte: params.maxMonthlyRentMinor };
  }
  if (params.petsAllowed !== undefined) {
    where.petsAllowed = params.petsAllowed;
  }
  if (params.amenities && params.amenities.length > 0) {
    where.amenities = { hasEvery: params.amenities };
  }

  return where;
}

async function getApprovedReviewStatsMap(
  propertyIds: string[],
): Promise<Map<string, { approvedCount: number; averageRating: number | null }>> {
  const statsMap = new Map<string, { approvedCount: number; averageRating: number | null }>();
  if (propertyIds.length === 0) return statsMap;

  const grouped = await prisma.review.groupBy({
    by: ['propertyId'],
    where: {
      propertyId: { in: propertyIds },
      moderationStatus: 'APPROVED',
    },
    _count: { _all: true },
    _avg: { rating: true },
  });

  for (const row of grouped) {
    statsMap.set(row.propertyId, {
      approvedCount: row._count._all,
      averageRating:
        row._avg.rating !== null ? Number(row._avg.rating.toFixed(2)) : null,
    });
  }
  return statsMap;
}

export async function listPublicProperties(params: PropertyFilterParams): Promise<{
  items: PublicPropertyDTO[];
  total: number;
  page: number;
  limit: number;
}> {
  const where = buildPublicWhereClause(params);
  const candidates = await prisma.property.findMany({
    where,
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
  });

  // Deterministic totalMonthlyCost hard filter (reject null/incomplete costs when cap specified)
  const filtered =
    params.maxTotalMonthlyCostMinor !== undefined
      ? candidates.filter((p) => {
          const costs = computePropertyCosts(p);
          return (
            costs.totalMonthlyCost !== null &&
            costs.totalMonthlyCost <= (params.maxTotalMonthlyCostMinor as number)
          );
        })
      : candidates;

  const statsMap = await getApprovedReviewStatsMap(filtered.map((p) => p.id));

  const sorted = [...filtered].sort((a, b) => {
    const costA = computePropertyCosts(a).totalMonthlyCost ?? Number.MAX_SAFE_INTEGER;
    const costB = computePropertyCosts(b).totalMonthlyCost ?? Number.MAX_SAFE_INTEGER;
    const ratingA = statsMap.get(a.id)?.averageRating ?? 0;
    const ratingB = statsMap.get(b.id)?.averageRating ?? 0;

    switch (params.sort) {
      case 'total_cost_asc':
        return costA - costB || a.id.localeCompare(b.id);
      case 'total_cost_desc':
        return costB - costA || a.id.localeCompare(b.id);
      case 'rent_asc':
        return a.monthlyRent - b.monthlyRent || a.id.localeCompare(b.id);
      case 'rent_desc':
        return b.monthlyRent - a.monthlyRent || a.id.localeCompare(b.id);
      case 'rating_desc':
        return ratingB - ratingA || a.id.localeCompare(b.id);
      case 'newest':
      default:
        return b.updatedAt.getTime() - a.updatedAt.getTime() || a.id.localeCompare(b.id);
    }
  });

  const total = sorted.length;
  const start = (params.page - 1) * params.limit;
  const sliced = sorted.slice(start, start + params.limit);

  return {
    items: sliced.map((p) =>
      toPublicPropertyDTO(p, statsMap.get(p.id) ?? { approvedCount: 0, averageRating: null }),
    ),
    total,
    page: params.page,
    limit: params.limit,
  };
}

export async function getPublicPropertyById(id: string): Promise<PublicPropertyDTO | null> {
  const p = await prisma.property.findFirst({
    where: {
      id,
      status: { in: ['AVAILABLE', 'UNAVAILABLE'] },
    },
  });
  if (!p) return null;
  const statsMap = await getApprovedReviewStatsMap([p.id]);
  return toPublicPropertyDTO(p, statsMap.get(p.id) ?? { approvedCount: 0, averageRating: null });
}

export async function getPublicPropertiesByIds(ids: string[]): Promise<PublicPropertyDTO[]> {
  if (ids.length === 0) return [];
  const props = await prisma.property.findMany({
    where: {
      id: { in: ids },
      status: { in: ['AVAILABLE', 'UNAVAILABLE'] },
    },
  });
  const statsMap = await getApprovedReviewStatsMap(props.map((p) => p.id));
  const byId = new Map(
    props.map((p) => [
      p.id,
      toPublicPropertyDTO(p, statsMap.get(p.id) ?? { approvedCount: 0, averageRating: null }),
    ]),
  );
  return ids.map((id) => byId.get(id)).filter((x): x is PublicPropertyDTO => Boolean(x));
}

export async function adminCreatePropertyWithOutbox(
  data: Prisma.PropertyCreateInput,
): Promise<Property> {
  return prisma.$transaction(async (tx) => {
    const created = await tx.property.create({ data });
    const action: IndexAction =
      created.status === 'AVAILABLE' || created.status === 'UNAVAILABLE' ? 'UPSERT' : 'DELETE';
    await tx.indexJob.create({
      data: {
        propertyId: created.id,
        propertyVersion: created.version,
        action,
        status: 'PENDING',
      },
    });
    return created;
  });
}

export async function adminUpdatePropertyWithOutbox(
  id: string,
  data: Prisma.PropertyUpdateInput,
): Promise<Property | null> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.property.findUnique({ where: { id } });
    if (!existing) return null;

    const updated = await tx.property.update({
      where: { id },
      data: {
        ...data,
        version: { increment: 1 },
      },
    });

    const action: IndexAction =
      updated.status === 'AVAILABLE' || updated.status === 'UNAVAILABLE' ? 'UPSERT' : 'DELETE';
    await tx.indexJob.create({
      data: {
        propertyId: updated.id,
        propertyVersion: updated.version,
        action,
        status: 'PENDING',
      },
    });
    return updated;
  });
}
