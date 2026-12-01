import { describe, expect, it } from 'vitest';
import { extractQueryIntent } from '../../src/llm/tools';
import { verifyAndGroundChatOutput } from '../../src/llm/verification/verifier';
import { computePropertyCosts } from '../../src/services/cost';
import {
  computeBayesianRatingNormalized,
  rankProperties,
  scorePropertyPreferences,
} from '../../src/services/ranking';
import {
  generateBase32Secret,
  generateTotpCode,
  verifyTotpCode,
  verifyTotpCodeWithStep,
} from '../../src/utils/totp';

describe('computePropertyCosts', () => {
  it('computes deterministic monthly and move-in totals in integer minor units', () => {
    const result = computePropertyCosts({
      currency: 'BDT',
      monthlyRent: 25000_00,
      serviceCharge: 3500_00,
      estimatedMonthlyUtilities: 1500_00,
      securityDeposit: 50000_00,
      oneTimeFee: 0,
    });
    expect(result.totalMonthlyCost).toBe(30000_00);
    expect(result.estimatedMoveInCost).toBe(78500_00);
    expect(result.isIncompleteMonthlyEstimate).toBe(false);
    expect(result.isIncompleteMoveInEstimate).toBe(false);
    expect(result.missingCostFields).toEqual([]);
  });

  it('returns null totals and flags incomplete estimates instead of coercing null to zero', () => {
    const result = computePropertyCosts({
      currency: 'BDT',
      monthlyRent: 20000_00,
      serviceCharge: null,
      estimatedMonthlyUtilities: 2000_00,
      securityDeposit: 40000_00,
      oneTimeFee: null,
    });
    expect(result.totalMonthlyCost).toBeNull();
    expect(result.estimatedMoveInCost).toBeNull();
    expect(result.isIncompleteMonthlyEstimate).toBe(true);
    expect(result.isIncompleteMoveInEstimate).toBe(true);
    expect(result.missingCostFields).toEqual(['serviceCharge', 'oneTimeFee']);
  });
});

describe('rankProperties', () => {
  it('scores normalized preferences, renormalizes active weights, and breaks ties by ID', () => {
    const ranked = rankProperties(
      [
        {
          id: '00000000-0000-0000-0000-000000000002',
          neighborhood: 'Dhanmondi',
          areaSqft: 900,
          furnishing: 'SEMI_FURNISHED',
          amenities: ['WATER_SUPPLY', 'LIFT'],
          estimatedTransitDistanceM: 800,
          currency: 'BDT',
          monthlyRent: 22000_00,
          serviceCharge: 2000_00,
          estimatedMonthlyUtilities: 1000_00,
          securityDeposit: 22000_00,
          oneTimeFee: 0,
          approvedReviewCount: 6,
          approvedAverageRating: 4.5,
        },
        {
          id: '00000000-0000-0000-0000-000000000001',
          neighborhood: 'Dhanmondi',
          areaSqft: 900,
          furnishing: 'UNFURNISHED',
          amenities: ['WATER_SUPPLY'],
          estimatedTransitDistanceM: 1200,
          currency: 'BDT',
          monthlyRent: 28000_00,
          serviceCharge: 2000_00,
          estimatedMonthlyUtilities: 1000_00,
          securityDeposit: 28000_00,
          oneTimeFee: 0,
          approvedReviewCount: 0,
          approvedAverageRating: null,
        },
      ],
      {
        neighborhood: 'Dhanmondi',
        maxTotalMonthlyCostMinor: 40000_00,
        optionalAmenities: ['LIFT'],
        preferredFurnishing: 'SEMI_FURNISHED',
      },
    );

    expect(ranked[0]?.propertyId).toBe('00000000-0000-0000-0000-000000000002');
    expect(ranked[0]!.preferenceMatchScore).toBeGreaterThan(ranked[1]!.preferenceMatchScore);
    const weightSum = ranked[0]!.criteria.reduce((s, c) => s + c.weight, 0);
    expect(weightSum).toBeCloseTo(1, 3);
  });

  it('penalizes missing cost data rather than inflating score', () => {
    const scored = scorePropertyPreferences(
      {
        id: '00000000-0000-0000-0000-000000000003',
        neighborhood: 'Uttara',
        areaSqft: 700,
        furnishing: 'FURNISHED',
        amenities: ['WATER_SUPPLY'],
        estimatedTransitDistanceM: 500,
        currency: 'BDT',
        monthlyRent: 20000_00,
        serviceCharge: null,
        estimatedMonthlyUtilities: null,
        securityDeposit: null,
        oneTimeFee: null,
        approvedReviewCount: 0,
        approvedAverageRating: null,
      },
      { maxTotalMonthlyCostMinor: 30000_00 },
    );
    expect(scored.missingDataPenalties.length).toBeGreaterThan(0);
    expect(computeBayesianRatingNormalized(0, null).lowSampleNote).toBe(true);
  });
});

describe('TOTP utility', () => {
  it('generates and verifies 6-digit RFC 6238 codes with step number', () => {
    const secret = generateBase32Secret();
    const now = Date.now();
    const code = generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCodeWithStep(secret, code, now)).toEqual({
      valid: true,
      step: Math.floor(now / 30_000),
    });
    expect(verifyTotpCode(secret, '000000', now)).toBe(false);
  });
});

describe('RAG intent parsing and verifier', () => {
  it('parses k-shorthand budgets, word bedrooms, and custom neighborhoods', () => {
    const intent = extractQueryIntent('Two bedroom flat in Baridhara DOHS under 35k BDT', [
      'Dhanmondi',
      'Baridhara DOHS',
    ]);
    expect(intent.neighborhood).toBe('Baridhara DOHS');
    expect(intent.minBedrooms).toBe(2);
    expect(intent.maxTotalMonthlyCostMajor).toBe(35000);
  });

  it('normalizes Unicode thin spaces and carries [P#] citations to indented sub-bullets', () => {
    const verified = verifyAndGroundChatOutput({
      rawOutput: {
        answerMarkdown:
          '- **Maple House** [P1]\n  - Est. monthly: BDT 22\u202f500\n  - Base rent: BDT 18\u202f000',
        recommendations: [
          {
            propertyId: '11111111-1111-4111-8111-111111111111',
            reasons: ['Fits budget'],
            evidenceIds: ['P1'],
          },
        ],
        citations: [{ evidenceId: 'P1' }],
        uncertainty: [],
        noMatch: false,
      },
      properties: [
        {
          evidenceId: 'P1',
          propertyId: '11111111-1111-4111-8111-111111111111',
          slug: 'maple-house',
          title: 'Maple House',
          neighborhood: 'Mohammadpur',
          status: 'AVAILABLE',
          eligibleForRecommendation: true,
          constraintFailureReasons: [],
          bedrooms: 2,
          bathrooms: 1,
          areaSqft: 800,
          furnishing: 'UNFURNISHED',
          amenities: ['WATER_SUPPLY'],
          petsAllowed: false,
          currency: 'BDT',
          monthlyRentMajor: 18000,
          serviceChargeMajor: 2500,
          utilitiesMajor: 2000,
          totalMonthlyMajor: 22500,
          depositMajor: 36000,
          oneTimeFeeMajor: 500,
          moveInMajor: 57000,
          imageUrl: '/images/demo/property-1.svg',
          isSynthetic: true,
        },
        {
          evidenceId: 'P2',
          propertyId: '22222222-2222-4222-8222-222222222222',
          slug: 'oak-flat',
          title: 'Oak Flat',
          neighborhood: 'Uttara',
          status: 'AVAILABLE',
          eligibleForRecommendation: true,
          constraintFailureReasons: [],
          bedrooms: 2,
          bathrooms: 1,
          areaSqft: 900,
          furnishing: 'UNFURNISHED',
          amenities: ['WATER_SUPPLY'],
          petsAllowed: false,
          currency: 'BDT',
          monthlyRentMajor: 25000,
          serviceChargeMajor: 3000,
          utilitiesMajor: 2000,
          totalMonthlyMajor: 30000,
          depositMajor: 50000,
          oneTimeFeeMajor: 0,
          moveInMajor: 78000,
          imageUrl: '/images/demo/property-2.svg',
          isSynthetic: true,
        },
      ],
      reviews: [],
      webResults: [],
    });
    expect(verified.verifierFallbackUsed).toBe(false);
    expect(verified.verificationIssues).toEqual([]);
  });
});
