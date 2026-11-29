import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';
import {
  Amenity,
  Furnishing,
  ModerationStatus,
  NoiseLevel,
  PrismaClient,
  PropertyStatus,
  PropertyType,
  ReviewAspect,
  SourceType,
} from '@prisma/client';

const seedPropertySchema = z
  .object({
    id: z.string().uuid(),
    slug: z.string().min(1).max(120),
    title: z.string().min(1).max(200),
    city: z.string().min(1).max(80),
    country: z.string().min(1).max(80),
    neighborhood: z.string().min(1).max(80),
    currency: z.literal('BDT'),
    propertyType: z.nativeEnum(PropertyType),
    bedrooms: z.number().int().min(0).max(20),
    bathrooms: z.number().int().min(1).max(20),
    areaSqft: z.number().int().min(100).max(50000),
    monthlyRent: z.number().int().nonnegative(),
    serviceCharge: z.number().int().nonnegative().nullable(),
    estimatedMonthlyUtilities: z.number().int().nonnegative().nullable(),
    securityDeposit: z.number().int().nonnegative().nullable(),
    oneTimeFee: z.number().int().nonnegative().nullable(),
    minimumLeaseMonths: z.number().int().min(1).max(120),
    furnishing: z.nativeEnum(Furnishing),
    amenities: z.array(z.nativeEnum(Amenity)),
    petsAllowed: z.boolean(),
    estimatedTransitDistanceM: z.number().int().nonnegative(),
    estimatedNoiseLevel: z.nativeEnum(NoiseLevel),
    status: z.enum(['AVAILABLE', 'UNAVAILABLE']),
    availableFrom: z.string().nullable(),
    description: z.string().min(1).max(4000),
    imageUrls: z
      .array(
        z.string().regex(/^\/images\/(?:properties|demo)\/[a-z0-9-]+\.(?:jpg|jpeg|webp|png|svg)$/),
      )
      .min(1),
    sourceType: z.nativeEnum(SourceType),
    isSynthetic: z.boolean(),
    updatedAt: z.string().datetime(),
  })
  .strict();

const seedReviewSchema = z
  .object({
    id: z.string().uuid(),
    propertyId: z.string().uuid(),
    displayName: z.string().min(1).max(120),
    rating: z.number().int().min(1).max(5),
    aspect: z.nativeEnum(ReviewAspect),
    content: z.string().min(1).max(2000),
    moderationStatus: z.nativeEnum(ModerationStatus),
    isSynthetic: z.boolean(),
    createdAt: z.string().datetime(),
  })
  .strict();

const seedFileSchema = z.object({
  schemaVersion: z.literal(1),
  seed: z.number().int(),
  notice: z.string().min(1),
  properties: z.array(seedPropertySchema).length(120),
  reviews: z.array(seedReviewSchema).length(720),
});

const MINOR_UNIT_FACTOR = 100;

export async function runSeed(client: PrismaClient, seedPath?: string): Promise<{
  propertiesCount: number;
  reviewsCount: number;
}> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SYNTHETIC_DEMO !== 'true') {
    throw new Error('Refusing synthetic seed in production unless ALLOW_SYNTHETIC_DEMO=true');
  }

  const currentDir = dirname(fileURLToPath(import.meta.url));
  const resolvedPath =
    seedPath ?? resolve(currentDir, '../..', 'data', 'seed-data.json');
  const raw = JSON.parse(readFileSync(resolvedPath, 'utf-8')) as unknown;
  const parsed = seedFileSchema.parse(raw);

  const propertyIds = new Set(parsed.properties.map((p) => p.id));
  for (const r of parsed.reviews) {
    if (!propertyIds.has(r.propertyId)) {
      throw new Error(`Review ${r.id} references unknown property ${r.propertyId}`);
    }
  }

  const propertyRows = parsed.properties.map((p) => ({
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
    monthlyRent: p.monthlyRent * MINOR_UNIT_FACTOR,
    serviceCharge: p.serviceCharge !== null ? p.serviceCharge * MINOR_UNIT_FACTOR : null,
    estimatedMonthlyUtilities:
      p.estimatedMonthlyUtilities !== null
        ? p.estimatedMonthlyUtilities * MINOR_UNIT_FACTOR
        : null,
    securityDeposit: p.securityDeposit !== null ? p.securityDeposit * MINOR_UNIT_FACTOR : null,
    oneTimeFee: p.oneTimeFee !== null ? p.oneTimeFee * MINOR_UNIT_FACTOR : null,
    minimumLeaseMonths: p.minimumLeaseMonths,
    furnishing: p.furnishing,
    amenities: p.amenities,
    petsAllowed: p.petsAllowed,
    estimatedTransitDistanceM: p.estimatedTransitDistanceM,
    estimatedNoiseLevel: p.estimatedNoiseLevel,
    status: p.status as PropertyStatus,
    availableFrom: p.availableFrom ? new Date(p.availableFrom) : null,
    description: p.description,
    imageUrls: p.imageUrls,
    sourceType: p.sourceType,
    isSynthetic: p.isSynthetic,
    publishedAt: new Date(p.updatedAt),
  }));

  const existingProps = await client.property.findMany({
    where: { id: { in: propertyRows.map((p) => p.id) } },
    select: { id: true, status: true, monthlyRent: true, imageUrls: true },
  });
  const existingPropMap = new Map(existingProps.map((p) => [p.id, p]));

  const missingProps = propertyRows.filter((p) => !existingPropMap.has(p.id));
  if (missingProps.length > 0) {
    await client.property.createMany({ data: missingProps, skipDuplicates: true });
  }

  const changedProps = propertyRows.filter((p) => {
    const prev = existingPropMap.get(p.id);
    return (
      prev !== undefined &&
      (prev.status !== p.status ||
        prev.monthlyRent !== p.monthlyRent ||
        JSON.stringify(prev.imageUrls) !== JSON.stringify(p.imageUrls))
    );
  });
  for (let i = 0; i < changedProps.length; i += 40) {
    const chunk = changedProps.slice(i, i + 40);
    await client.$transaction(
      chunk.map((p) => {
        const { id, ...fields } = p;
        return client.property.update({ where: { id }, data: fields });
      }),
    );
  }

  const reviewRows = parsed.reviews.map((r) => ({
    id: r.id,
    propertyId: r.propertyId,
    displayName: r.displayName,
    rating: r.rating,
    aspect: r.aspect,
    content: r.content,
    moderationStatus: r.moderationStatus,
    isSynthetic: r.isSynthetic,
    createdAt: new Date(r.createdAt),
  }));

  const existingReviewsCount = await client.review.count({
    where: { id: { in: reviewRows.map((r) => r.id) } },
  });
  if (existingReviewsCount < reviewRows.length) {
    await client.review.createMany({ data: reviewRows, skipDuplicates: true });
  }

  const [propertiesCount, reviewsCount] = await Promise.all([
    client.property.count(),
    client.review.count(),
  ]);

  return { propertiesCount, reviewsCount };
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const prisma = new PrismaClient();
  runSeed(prisma)
    .then(async (counts) => {
      console.warn(
        `Seeded RentWise AI catalog: ${counts.propertiesCount} properties, ${counts.reviewsCount} reviews`,
      );
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
