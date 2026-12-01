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

function buildPublicSqlWhere(params: Omit<PropertyFilterParams, 'sort' | 'page' | 'limit'>): Prisma.Sql {
  const allowedStatuses: PropertyStatus[] =
    params.status === 'ALL' ? ['AVAILABLE', 'UNAVAILABLE'] : [params.status];

  const conditions: Prisma.Sql[] = [
    Prisma.sql`p."status"::text IN (${Prisma.join(allowedStatuses)})`,
  ];

  if (params.q) {
    const pattern = `%${params.q}%`;
    conditions.push(
      Prisma.sql`(p."title" ILIKE ${pattern} OR p."neighborhood" ILIKE ${pattern} OR p."description" ILIKE ${pattern})`,
    );
  }
  if (params.neighborhood) {
    conditions.push(Prisma.sql`LOWER(p."neighborhood") = LOWER(${params.neighborhood})`);
  }
  if (params.propertyType) {
    conditions.push(Prisma.sql`p."propertyType"::text = ${params.propertyType}`);
  }
  if (params.furnishing) {
    conditions.push(Prisma.sql`p."furnishing"::text = ${params.furnishing}`);
  }
  if (params.minBedrooms !== undefined) {
    conditions.push(Prisma.sql`p."bedrooms" >= ${params.minBedrooms}`);
  }
  if (params.minBathrooms !== undefined) {
    conditions.push(Prisma.sql`p."bathrooms" >= ${params.minBathrooms}`);
  }
  if (params.maxMonthlyRentMinor !== undefined) {
    conditions.push(Prisma.sql`p."monthlyRent" <= ${params.maxMonthlyRentMinor}`);
  }
  if (params.petsAllowed !== undefined) {
    conditions.push(Prisma.sql`p."petsAllowed" = ${params.petsAllowed}`);
  }
  if (params.amenities && params.amenities.length > 0) {
    conditions.push(
      Prisma.sql`p."amenities" @> ARRAY[${Prisma.join(
        params.amenities.map((a) => Prisma.sql`${a}::"Amenity"`),
      )}]`,
    );
  }
  if (params.maxTotalMonthlyCostMinor !== undefined) {
    conditions.push(
      Prisma.sql`(p."serviceCharge" IS NOT NULL AND p."estimatedMonthlyUtilities" IS NOT NULL AND (p."monthlyRent" + p."serviceCharge" + p."estimatedMonthlyUtilities") <= ${params.maxTotalMonthlyCostMinor})`,
    );
  }

  return Prisma.join(conditions, ' AND ');
}

function buildPublicSqlOrder(sort: PropertyFilterParams['sort']): Prisma.Sql {
  const totalCostExpr = Prisma.sql`CASE WHEN p."serviceCharge" IS NOT NULL AND p."estimatedMonthlyUtilities" IS NOT NULL THEN (p."monthlyRent" + p."serviceCharge" + p."estimatedMonthlyUtilities") ELSE NULL END`;
  switch (sort) {
    case 'total_cost_asc':
      return Prisma.sql`${totalCostExpr} ASC NULLS LAST, p."id" ASC`;
    case 'total_cost_desc':
      return Prisma.sql`${totalCostExpr} DESC NULLS LAST, p."id" ASC`;
    case 'rent_asc':
      return Prisma.sql`p."monthlyRent" ASC, p."id" ASC`;
    case 'rent_desc':
      return Prisma.sql`p."monthlyRent" DESC, p."id" ASC`;
    case 'rating_desc':
      return Prisma.sql`COALESCE(r.avg_rating, 0) DESC, p."id" ASC`;
    case 'newest':
    default:
      return Prisma.sql`p."updatedAt" DESC, p."id" ASC`;
  }
}

export async function listPublicProperties(params: PropertyFilterParams): Promise<{
  items: PublicPropertyDTO[];
  total: number;
  page: number;
  limit: number;
}> {
  const sqlWhere = buildPublicSqlWhere(params);
  const sqlOrder = buildPublicSqlOrder(params.sort);
  const offset = (params.page - 1) * params.limit;
  const ratingJoin =
    params.sort === 'rating_desc'
      ? Prisma.sql`LEFT JOIN (SELECT "propertyId", AVG("rating")::float AS avg_rating FROM "Review" WHERE "moderationStatus" = 'APPROVED' GROUP BY "propertyId") r ON r."propertyId" = p."id"`
      : Prisma.empty;

  const [countRows, idRows] = await Promise.all([
    prisma.$queryRaw<Array<{ total: bigint }>>(
      Prisma.sql`SELECT COUNT(*)::bigint AS total FROM "Property" p WHERE ${sqlWhere}`,
    ),
    prisma.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`SELECT p."id" FROM "Property" p ${ratingJoin} WHERE ${sqlWhere} ORDER BY ${sqlOrder} LIMIT ${params.limit} OFFSET ${offset}`,
    ),
  ]);

  const total = Number(countRows[0]?.total ?? 0);
  const pageIds = idRows.map((r) => r.id);
  if (pageIds.length === 0) {
    return { items: [], total, page: params.page, limit: params.limit };
  }

  const [rows, statsMap] = await Promise.all([
    prisma.property.findMany({ where: { id: { in: pageIds } } }),
    getApprovedReviewStatsMap(pageIds),
  ]);
  const byId = new Map(rows.map((p) => [p.id, p]));
  const ordered = pageIds
    .map((id) => byId.get(id))
    .filter((p): p is Property => Boolean(p));

  return {
    items: ordered.map((p) =>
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
