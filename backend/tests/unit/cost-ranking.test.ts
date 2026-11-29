import { describe, expect, it } from 'vitest';
import { computePropertyCosts, formatMoneyMinorUnits } from '../../src/services/cost';
import {
  computeBayesianRatingNormalized,
  rankProperties,
  scorePropertyPreferences,
} from '../../src/services/ranking';
import { generateBase32Secret, generateTotpCode, verifyTotpCode } from '../../src/utils/totp';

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
    expect(formatMoneyMinorUnits(result.totalMonthlyCost, 'BDT')).toBe('BDT 30,000');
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
  it('generates and verifies 6-digit RFC 6238 codes', () => {
    const secret = generateBase32Secret();
    const now = Date.now();
    const code = generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, now)).toBe(true);
    expect(verifyTotpCode(secret, '000000', now)).toBe(false);
  });
});
