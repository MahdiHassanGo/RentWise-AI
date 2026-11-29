export interface CostInputs {
  currency: string;
  monthlyRent: number;
  serviceCharge: number | null;
  estimatedMonthlyUtilities: number | null;
  securityDeposit: number | null;
  oneTimeFee: number | null;
}

export interface PropertyCostBreakdown {
  currency: string;
  minorUnitFactor: 100;
  monthlyRent: number;
  serviceCharge: number | null;
  estimatedMonthlyUtilities: number | null;
  securityDeposit: number | null;
  oneTimeFee: number | null;
  totalMonthlyCost: number | null;
  estimatedMoveInCost: number | null;
  isIncompleteMonthlyEstimate: boolean;
  isIncompleteMoveInEstimate: boolean;
  missingCostFields: string[];
  costNotes: string[];
}

export function computePropertyCosts(input: CostInputs): PropertyCostBreakdown {
  const missingCostFields: string[] = [];
  if (input.serviceCharge === null) missingCostFields.push('serviceCharge');
  if (input.estimatedMonthlyUtilities === null) {
    missingCostFields.push('estimatedMonthlyUtilities');
  }
  if (input.securityDeposit === null) missingCostFields.push('securityDeposit');
  if (input.oneTimeFee === null) missingCostFields.push('oneTimeFee');

  const isIncompleteMonthlyEstimate =
    input.serviceCharge === null || input.estimatedMonthlyUtilities === null;

  const isIncompleteMoveInEstimate =
    input.serviceCharge === null || input.securityDeposit === null || input.oneTimeFee === null;

  const totalMonthlyCost = isIncompleteMonthlyEstimate
    ? null
    : input.monthlyRent + (input.serviceCharge as number) + (input.estimatedMonthlyUtilities as number);

  const estimatedMoveInCost = isIncompleteMoveInEstimate
    ? null
    : input.monthlyRent +
      (input.serviceCharge as number) +
      (input.securityDeposit as number) +
      (input.oneTimeFee as number);

  const costNotes = [
    'Monthly utilities are estimates and may vary with actual consumption.',
    'Estimated move-in cost covers first month rent, service charge, security deposit, and one-time fee (excludes future utilities and unspecified charges).',
  ];

  if (missingCostFields.length > 0) {
    costNotes.push(
      `Incomplete estimate: missing ${missingCostFields.join(', ')}; unknown values are never assumed to be zero.`,
    );
  }

  return {
    currency: input.currency,
    minorUnitFactor: 100,
    monthlyRent: input.monthlyRent,
    serviceCharge: input.serviceCharge,
    estimatedMonthlyUtilities: input.estimatedMonthlyUtilities,
    securityDeposit: input.securityDeposit,
    oneTimeFee: input.oneTimeFee,
    totalMonthlyCost,
    estimatedMoveInCost,
    isIncompleteMonthlyEstimate,
    isIncompleteMoveInEstimate,
    missingCostFields,
    costNotes,
  };
}

export function formatMoneyMinorUnits(minorAmount: number | null, currency = 'BDT'): string {
  if (minorAmount === null) return 'Not specified';
  const major = Math.trunc(minorAmount / 100);
  const remainder = Math.abs(minorAmount % 100);
  const formattedMajor = major.toLocaleString('en-US');
  return remainder === 0
    ? `${currency} ${formattedMajor}`
    : `${currency} ${formattedMajor}.${String(remainder).padStart(2, '0')}`;
}
