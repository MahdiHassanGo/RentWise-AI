import type { Amenity, Furnishing } from '@prisma/client';
import { computePropertyCosts } from './cost';

export interface RankingPreferences {
  neighborhood?: string;
  maxTotalMonthlyCostMinor?: number;
  maxTransitDistanceM?: number;
  optionalAmenities?: Amenity[];
  targetAreaSqft?: number;
  preferredFurnishing?: Furnishing;
  weights?: Partial<Record<CriterionKey, number>>;
}

export type CriterionKey =
  | 'budgetFit'
  | 'locationOrTransit'
  | 'optionalAmenities'
  | 'sizeFit'
  | 'reviewRating'
  | 'furnishingOrTransit';

export interface RankableProperty {
  id: string;
  neighborhood: string;
  areaSqft: number;
  furnishing: Furnishing;
  amenities: Amenity[];
  estimatedTransitDistanceM: number;
  currency: string;
  monthlyRent: number;
  serviceCharge: number | null;
  estimatedMonthlyUtilities: number | null;
  securityDeposit: number | null;
  oneTimeFee: number | null;
  approvedReviewCount: number;
  approvedAverageRating: number | null;
}

export interface CriterionBreakdown {
  criterion: CriterionKey;
  rawScore: number | null;
  weight: number;
  explanation: string;
}

export interface RankedPropertyResult {
  propertyId: string;
  preferenceMatchScore: number;
  activeCriteriaCount: number;
  criteria: CriterionBreakdown[];
  missingDataPenalties: string[];
}

const DEFAULT_WEIGHTS: Record<CriterionKey, number> = {
  budgetFit: 0.3,
  locationOrTransit: 0.2,
  optionalAmenities: 0.2,
  sizeFit: 0.1,
  reviewRating: 0.1,
  furnishingOrTransit: 0.1,
};

const BAYESIAN_PRIOR_MEAN = 3.5;
const BAYESIAN_PRIOR_WEIGHT = 5;

function clamp01(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1, val));
}

export function computeBayesianRatingNormalized(
  count: number,
  averageRating: number | null,
): { normalized: number; smoothedRating: number; lowSampleNote: boolean } {
  const effectiveAvg = count > 0 && averageRating !== null ? averageRating : BAYESIAN_PRIOR_MEAN;
  const smoothed =
    (count * effectiveAvg + BAYESIAN_PRIOR_WEIGHT * BAYESIAN_PRIOR_MEAN) /
    (count + BAYESIAN_PRIOR_WEIGHT);
  return {
    normalized: clamp01((smoothed - 1) / 4),
    smoothedRating: Number(smoothed.toFixed(2)),
    lowSampleNote: count < 3,
  };
}

export function scorePropertyPreferences(
  property: RankableProperty,
  prefs: RankingPreferences,
): RankedPropertyResult {
  const costs = computePropertyCosts(property);
  const missingDataPenalties: string[] = [];
  const rawCriteria: Array<{
    criterion: CriterionKey;
    rawScore: number;
    baseWeight: number;
    explanation: string;
  }> = [];

  const getWeight = (k: CriterionKey): number => {
    const w = prefs.weights?.[k];
    return typeof w === 'number' && Number.isFinite(w) && w >= 0 ? w : DEFAULT_WEIGHTS[k];
  };

  if (prefs.maxTotalMonthlyCostMinor !== undefined && prefs.maxTotalMonthlyCostMinor > 0) {
    if (costs.totalMonthlyCost !== null) {
      const score = clamp01(1 - costs.totalMonthlyCost / prefs.maxTotalMonthlyCostMinor);
      rawCriteria.push({
        criterion: 'budgetFit',
        rawScore: score,
        baseWeight: getWeight('budgetFit'),
        explanation: `Estimated monthly cost ${Math.round(costs.totalMonthlyCost / 100)} vs cap ${Math.round(prefs.maxTotalMonthlyCostMinor / 100)}`,
      });
    } else {
      missingDataPenalties.push('budgetFit: incomplete monthly cost inputs');
      rawCriteria.push({
        criterion: 'budgetFit',
        rawScore: 0,
        baseWeight: getWeight('budgetFit'),
        explanation: 'Incomplete cost data (conservative 0 score applied)',
      });
    }
  }

  if (prefs.neighborhood || prefs.maxTransitDistanceM !== undefined) {
    let score = 0;
    let explanation = '';
    if (prefs.neighborhood) {
      const matches = property.neighborhood.toLowerCase() === prefs.neighborhood.toLowerCase();
      score = matches ? 1 : 0;
      explanation = matches
        ? `Matches requested neighborhood (${property.neighborhood})`
        : `Different neighborhood (${property.neighborhood})`;
    } else if (prefs.maxTransitDistanceM && prefs.maxTransitDistanceM > 0) {
      score = clamp01(1 - property.estimatedTransitDistanceM / prefs.maxTransitDistanceM);
      explanation = `Estimated transit distance ${property.estimatedTransitDistanceM}m vs ${prefs.maxTransitDistanceM}m preference`;
    }
    rawCriteria.push({
      criterion: 'locationOrTransit',
      rawScore: score,
      baseWeight: getWeight('locationOrTransit'),
      explanation,
    });
  }

  if (prefs.optionalAmenities && prefs.optionalAmenities.length > 0) {
    const matched = prefs.optionalAmenities.filter((a) => property.amenities.includes(a));
    const score = matched.length / prefs.optionalAmenities.length;
    rawCriteria.push({
      criterion: 'optionalAmenities',
      rawScore: score,
      baseWeight: getWeight('optionalAmenities'),
      explanation: `Matched ${matched.length}/${prefs.optionalAmenities.length} requested optional amenities`,
    });
  }

  if (prefs.targetAreaSqft !== undefined && prefs.targetAreaSqft > 0) {
    const score = clamp01(
      1 - Math.abs(property.areaSqft - prefs.targetAreaSqft) / prefs.targetAreaSqft,
    );
    rawCriteria.push({
      criterion: 'sizeFit',
      rawScore: score,
      baseWeight: getWeight('sizeFit'),
      explanation: `${property.areaSqft} sqft vs ${prefs.targetAreaSqft} sqft target`,
    });
  }

  const bayesian = computeBayesianRatingNormalized(
    property.approvedReviewCount,
    property.approvedAverageRating,
  );
  rawCriteria.push({
    criterion: 'reviewRating',
    rawScore: bayesian.normalized,
    baseWeight: getWeight('reviewRating'),
    explanation:
      property.approvedReviewCount === 0
        ? `No approved reviews yet; Bayesian prior ${bayesian.smoothedRating}/5`
        : `${property.approvedReviewCount} approved reviews (Bayesian smoothed ${bayesian.smoothedRating}/5)`,
  });

  if (prefs.preferredFurnishing !== undefined) {
    const matches = property.furnishing === prefs.preferredFurnishing;
    rawCriteria.push({
      criterion: 'furnishingOrTransit',
      rawScore: matches ? 1 : 0,
      baseWeight: getWeight('furnishingOrTransit'),
      explanation: matches
        ? `Matches ${property.furnishing.toLowerCase().replace('_', ' ')}`
        : `Listed as ${property.furnishing.toLowerCase().replace('_', ' ')}`,
    });
  }

  const totalActiveWeight = rawCriteria.reduce((acc, item) => acc + item.baseWeight, 0);
  const criteria: CriterionBreakdown[] = rawCriteria.map((item) => {
    const normalizedWeight = totalActiveWeight > 0 ? item.baseWeight / totalActiveWeight : 0;
    return {
      criterion: item.criterion,
      rawScore: Number(item.rawScore.toFixed(4)),
      weight: Number(normalizedWeight.toFixed(4)),
      explanation: item.explanation,
    };
  });

  const preferenceMatchScore = criteria.reduce(
    (acc, item) => acc + (item.rawScore ?? 0) * item.weight,
    0,
  );

  return {
    propertyId: property.id,
    preferenceMatchScore: Number(clamp01(preferenceMatchScore).toFixed(4)),
    activeCriteriaCount: criteria.length,
    criteria,
    missingDataPenalties,
  };
}

export function rankProperties(
  properties: RankableProperty[],
  prefs: RankingPreferences,
): RankedPropertyResult[] {
  return properties
    .map((p) => scorePropertyPreferences(p, prefs))
    .sort((a, b) => {
      if (b.preferenceMatchScore !== a.preferenceMatchScore) {
        return b.preferenceMatchScore - a.preferenceMatchScore;
      }
      return a.propertyId.localeCompare(b.propertyId);
    });
}
