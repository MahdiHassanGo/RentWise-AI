import { z } from 'zod';

export const costBreakdownSchema = z.object({
  currency: z.string(),
  minorUnitFactor: z.number(),
  monthlyRent: z.number(),
  serviceCharge: z.number().nullable(),
  estimatedMonthlyUtilities: z.number().nullable(),
  securityDeposit: z.number().nullable(),
  oneTimeFee: z.number().nullable(),
  totalMonthlyCost: z.number().nullable(),
  estimatedMoveInCost: z.number().nullable(),
  isIncompleteMonthlyEstimate: z.boolean(),
  isIncompleteMoveInEstimate: z.boolean(),
  missingCostFields: z.array(z.string()),
  costNotes: z.array(z.string()),
});

export const propertyDtoSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  city: z.string(),
  country: z.string(),
  neighborhood: z.string(),
  currency: z.string(),
  propertyType: z.enum(['STUDIO', 'APARTMENT']),
  bedrooms: z.number().int(),
  bathrooms: z.number().int(),
  areaSqft: z.number().int(),
  minimumLeaseMonths: z.number().int(),
  furnishing: z.enum(['UNFURNISHED', 'SEMI_FURNISHED', 'FURNISHED']),
  amenities: z.array(z.string()),
  petsAllowed: z.boolean(),
  estimatedTransitDistanceM: z.number().int(),
  estimatedNoiseLevel: z.enum(['LOW', 'MODERATE', 'HIGH']),
  status: z.enum(['AVAILABLE', 'UNAVAILABLE']),
  availableFrom: z.string().nullable(),
  description: z.string(),
  imageUrls: z.array(z.string()),
  sourceType: z.enum(['SYNTHETIC', 'VERIFIED_PARTNER']),
  isSynthetic: z.boolean(),
  updatedAt: z.string(),
  publishedAt: z.string().nullable(),
  costs: costBreakdownSchema,
  reviewStats: z.object({
    approvedCount: z.number().int(),
    averageRating: z.number().nullable(),
  }),
});

export type PropertyDTO = z.infer<typeof propertyDtoSchema>;
export type CostBreakdownDTO = z.infer<typeof costBreakdownSchema>;

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: 'USER' | 'ADMIN';
  emailVerified: boolean;
  totpEnabled: boolean;
}

export interface ReviewItem {
  id: string;
  propertyId: string;
  displayName: string;
  rating: number;
  aspect: string;
  content: string;
  isSynthetic: boolean;
  createdAt: string;
}

export interface ReviewSummaryPayload {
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

export interface RankingResult {
  propertyId: string;
  preferenceMatchScore: number;
  activeCriteriaCount: number;
  criteria: Array<{
    criterion: string;
    rawScore: number | null;
    weight: number;
    explanation: string;
  }>;
  missingDataPenalties: string[];
}
