import { Amenity, Furnishing, PropertyStatus, PropertyType, ReviewAspect } from '@prisma/client';
import { z } from 'zod';

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid UUID identifier'),
});

export const propertyIdParamSchema = z.object({
  propertyId: z.string().uuid('Invalid property UUID'),
});

const csvEnumArray = <T extends string>(enumValues: readonly T[], maxItems: number) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((val) => {
      if (!val) return [] as T[];
      const items = Array.isArray(val) ? val : val.split(',');
      return items.map((s) => s.trim()).filter(Boolean);
    })
    .pipe(
      z
        .array(z.enum(enumValues as [T, ...T[]]))
        .max(maxItems, `Maximum ${maxItems} items allowed`),
    );

export const propertyListQuerySchema = z
  .object({
    q: z.string().trim().max(120, 'Search query max 120 characters').optional(),
    neighborhood: z.string().trim().max(80).optional(),
    propertyType: z.nativeEnum(PropertyType).optional(),
    furnishing: z.nativeEnum(Furnishing).optional(),
    minBedrooms: z.coerce.number().int().min(0).max(20).optional(),
    minBathrooms: z.coerce.number().int().min(1).max(20).optional(),
    maxMonthlyRent: z.coerce.number().int().min(0).max(10_000_000).optional(),
    maxTotalMonthlyCost: z.coerce.number().int().min(0).max(10_000_000).optional(),
    petsAllowed: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true')),
    amenities: csvEnumArray(Object.values(Amenity), 8),
    status: z.enum(['AVAILABLE', 'UNAVAILABLE', 'ALL']).default('AVAILABLE'),
    sort: z
      .enum(['total_cost_asc', 'total_cost_desc', 'rent_asc', 'rent_desc', 'newest', 'rating_desc'])
      .default('newest'),
    page: z.coerce.number().int().min(1).max(500).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .strict();

export const propertyCompareQuerySchema = z
  .object({
    ids: z
      .string()
      .trim()
      .min(1)
      .transform((s) =>
        Array.from(
          new Set(
            s
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
          ),
        ),
      )
      .pipe(
        z
          .array(z.string().uuid('Each compare ID must be a valid UUID'))
          .min(2, 'Select at least 2 properties to compare')
          .max(4, 'Compare at most 4 properties'),
      ),
    maxTotalMonthlyCost: z.coerce.number().int().min(0).max(10_000_000).optional(),
    targetAreaSqft: z.coerce.number().int().min(100).max(50000).optional(),
    neighborhood: z.string().trim().max(80).optional(),
    preferredFurnishing: z.nativeEnum(Furnishing).optional(),
    optionalAmenities: csvEnumArray(Object.values(Amenity), 8),
  })
  .strict();

export const createReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    aspect: z.nativeEnum(ReviewAspect),
    content: z
      .string()
      .trim()
      .min(10, 'Review must be at least 10 characters')
      .max(2000, 'Review must be at most 2000 characters'),
  })
  .strict();

export const adminCreatePropertySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase alphanumeric and hyphens only')
      .min(3)
      .max(120),
    title: z.string().trim().min(3).max(200),
    city: z.string().trim().min(2).max(80).default('Dhaka'),
    country: z.string().trim().min(2).max(80).default('Bangladesh'),
    neighborhood: z.string().trim().min(2).max(80),
    currency: z.literal('BDT').default('BDT'),
    propertyType: z.nativeEnum(PropertyType),
    bedrooms: z.number().int().min(0).max(20),
    bathrooms: z.number().int().min(1).max(20),
    areaSqft: z.number().int().min(100).max(50000),
    monthlyRentMajor: z.number().int().nonnegative().max(10_000_000),
    serviceChargeMajor: z.number().int().nonnegative().max(10_000_000).nullable(),
    estimatedMonthlyUtilitiesMajor: z.number().int().nonnegative().max(10_000_000).nullable(),
    securityDepositMajor: z.number().int().nonnegative().max(50_000_000).nullable(),
    oneTimeFeeMajor: z.number().int().nonnegative().max(10_000_000).nullable(),
    minimumLeaseMonths: z.number().int().min(1).max(120),
    furnishing: z.nativeEnum(Furnishing),
    amenities: z.array(z.nativeEnum(Amenity)).max(8),
    petsAllowed: z.boolean(),
    estimatedTransitDistanceM: z.number().int().nonnegative().max(100000),
    estimatedNoiseLevel: z.enum(['LOW', 'MODERATE', 'HIGH']),
    status: z.nativeEnum(PropertyStatus).default('DRAFT'),
    availableFrom: z.string().date().nullable().optional(),
    description: z.string().trim().min(10).max(4000),
    imageUrls: z
      .array(
        z.string().regex(/^\/images\/(?:properties|demo)\/[a-z0-9-]+\.(?:jpg|jpeg|webp|png|svg)$/),
      )
      .min(1)
      .max(6),
  })
  .strict();

export const adminUpdatePropertySchema = adminCreatePropertySchema.partial().strict();

export const adminModerationSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
  })
  .strict();

export const favoriteBodySchema = z
  .object({
    propertyId: z.string().uuid('Invalid property UUID'),
  })
  .strict();
