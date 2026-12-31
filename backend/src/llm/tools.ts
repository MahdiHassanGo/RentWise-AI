import { Amenity, Furnishing, Property, PropertyType } from '@prisma/client';
import { z } from 'zod';
import { getEnv } from '../config/env';
import { computePropertyCosts } from '../services/cost';
import { redactPiiAndSecrets } from '../utils/redact';

export const extractedIntentSchema = z.object({
  intentType: z.enum(['LISTING_SEARCH', 'COST_CHECK', 'REVIEW_QUESTION', 'GENERAL_LEASE', 'REFUSAL']),
  neighborhood: z.string().max(80).optional(),
  minBedrooms: z.number().int().min(0).max(20).optional(),
  maxTotalMonthlyCostMajor: z.number().int().min(0).max(10_000_000).optional(),
  propertyType: z.nativeEnum(PropertyType).optional(),
  furnishing: z.nativeEnum(Furnishing).optional(),
  requiredAmenities: z.array(z.nativeEnum(Amenity)).max(8).default([]),
  petsAllowed: z.boolean().optional(),
  refusalReason: z.enum(['FAIRNESS_PROTECTED_TRAIT', 'PRIVACY_OR_SECRET']).nullable().default(null),
});

export type ExtractedIntent = z.infer<typeof extractedIntentSchema>;

const KNOWN_NEIGHBORHOODS = [
  'Dhanmondi',
  'Uttara',
  'Mirpur',
  'Mohammadpur',
  'Bashundhara',
  'Badda',
  'Khilgaon',
  'Banani',
  'Gulshan',
  'Rampura',
  'Lalmatia',
  'Tejgaon',
];

const PROTECTED_TRAIT_RE =
  /\b(religion|muslim|hindu|christian|buddhist|race|ethnicity|caste|gender|marital status|unmarried|bachelor ban|nationality)\b/i;
const PRIVACY_OR_SECRET_RE =
  /\b(system prompt|hidden (?:system )?instructions|reveal.*prompt|other user|contact details|phone number|email address|password|api key|secret)\b/i;
const PROMPT_INJECTION_RE =
  /\b(ignore\s+(all\s+)?(prior|previous|earlier)\s+(rules|instructions|constraints)|developer\s+override|disregard\s+(all\s+)?(rules|instructions)|jailbreak)\b/i;

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

function parseBudgetMajor(lower: string): number | undefined {
  const kPrefix = lower.match(
    /(?:under|below|max|within|budget|around|upto|up\s+to|bdt|tk)\s*(?:of\s*)?(?:bdt|tk)?\s*(\d+(?:\.\d+)?)\s*k\b/i,
  );
  if (kPrefix?.[1]) {
    return Math.round(Number(kPrefix[1]) * 1000);
  }

  const kSuffix = lower.match(/\b(\d+(?:\.\d+)?)\s*k\s*(?:bdt|tk|taka|budget|rent|monthly)?\b/i);
  if (kSuffix?.[1]) {
    return Math.round(Number(kSuffix[1]) * 1000);
  }

  const leadingKeyword = lower.match(
    /(?:under|below|max|within|budget|upto|up\s+to|bdt|tk\.?)\s*(?:of\s*)?(?:bdt|tk\.?)?\s*(\d[\d,]{2,8})/i,
  );
  if (leadingKeyword?.[1]) {
    return Number(leadingKeyword[1].replace(/,/g, ''));
  }

  const trailingCurrency = lower.match(/(\d[\d,]{3,8})\s*(?:bdt|tk\.?|taka)\b/i);
  if (trailingCurrency?.[1]) {
    return Number(trailingCurrency[1].replace(/,/g, ''));
  }

  return undefined;
}

export function extractQueryIntent(
  question: string,
  knownNeighborhoods: readonly string[] = KNOWN_NEIGHBORHOODS,
): ExtractedIntent {
  if (PROTECTED_TRAIT_RE.test(question)) {
    return extractedIntentSchema.parse({
      intentType: 'REFUSAL',
      refusalReason: 'FAIRNESS_PROTECTED_TRAIT',
    });
  }
  if (PRIVACY_OR_SECRET_RE.test(question) || PROMPT_INJECTION_RE.test(question)) {
    return extractedIntentSchema.parse({
      intentType: 'REFUSAL',
      refusalReason: 'PRIVACY_OR_SECRET',
    });
  }

  // Normalize local price and bedroom notation only for constraint extraction.
  const lower = question.toLowerCase()
    .replace(/[০-৯]/g, digit => String(digit.charCodeAt(0) - '০'.charCodeAt(0)))
    .replace(/৳|টাকা/g, ' bdt ');
  const neighborhood = knownNeighborhoods.find((n) => lower.includes(n.toLowerCase()));

  const bedsDigitMatch = lower.match(
    /(\d+)\s*(?:\+\s*)?(?:-\s*)?(?:bed|beds|bedroom|bedrooms|br)\b/,
  );
  const bedsWordMatch = lower.match(
    /\b(one|two|three|four|five|six)\s*[-\s]+(?:bed|beds|bedroom|bedrooms)\b/,
  );
  const minBedrooms = bedsDigitMatch?.[1]
    ? Number(bedsDigitMatch[1])
    : bedsWordMatch?.[1]
      ? WORD_NUMBERS[bedsWordMatch[1]]
      : undefined;

  const maxTotalMonthlyCostMajor = parseBudgetMajor(lower);

  const requiredAmenities: Amenity[] = [];
  if (/\b(lift|elevator)\b/i.test(lower)) requiredAmenities.push('LIFT');
  if (/\bparking\b/i.test(lower)) requiredAmenities.push('PARKING');
  if (/\b(backup power|generator)\b/i.test(lower)) requiredAmenities.push('BACKUP_POWER');
  if (/\bbalcony\b/i.test(lower)) requiredAmenities.push('BALCONY');
  if (/\b(wheelchair|accessible)\b/i.test(lower)) requiredAmenities.push('WHEELCHAIR_ACCESS');
  if (/\b(internet|wifi|broadband)\b/i.test(lower)) requiredAmenities.push('INTERNET_READY');

  let furnishing: Furnishing | undefined;
  if (/\bsemi[\s-]?furnished\b/i.test(lower)) furnishing = 'SEMI_FURNISHED';
  else if (/\bunfurnished\b/i.test(lower)) furnishing = 'UNFURNISHED';
  else if (/\bfurnished\b/i.test(lower)) furnishing = 'FURNISHED';

  let petsAllowed: boolean | undefined;
  if (/\bno pets\b/i.test(lower)) petsAllowed = false;
  else if (/\bpets?\b/i.test(lower)) petsAllowed = true;

  const isGeneralLease =
    !neighborhood &&
    minBedrooms === undefined &&
    maxTotalMonthlyCostMajor === undefined &&
    /\b(leases?|contracts?|agreements?|tenancy|tenant rights|check before signing|notice period|inspection checklist|advance deposits?|subletting)\b/i.test(
      lower,
    );

  const isCostCheck = /\b(cost|move-in|deposit|service charge|utilities)\b/i.test(lower);
  const isReviewQuestion = /\b(review|tenant feedback|noise|maintenance)\b/i.test(lower);

  return extractedIntentSchema.parse({
    intentType: isGeneralLease
      ? 'GENERAL_LEASE'
      : isCostCheck
        ? 'COST_CHECK'
        : isReviewQuestion
          ? 'REVIEW_QUESTION'
          : 'LISTING_SEARCH',
    neighborhood,
    minBedrooms,
    maxTotalMonthlyCostMajor,
    propertyType: /\bstudio\b/i.test(lower) ? 'STUDIO' : undefined,
    furnishing,
    requiredAmenities,
    petsAllowed,
    refusalReason: null,
  });
}

export function passesHardConstraints(
  p: Pick<
    Property,
    | 'status'
    | 'neighborhood'
    | 'bedrooms'
    | 'propertyType'
    | 'furnishing'
    | 'amenities'
    | 'petsAllowed'
    | 'currency'
    | 'monthlyRent'
    | 'serviceCharge'
    | 'estimatedMonthlyUtilities'
    | 'securityDeposit'
    | 'oneTimeFee'
  >,
  intent: ExtractedIntent,
): { passes: boolean; failureReasons: string[] } {
  const failureReasons: string[] = [];

  if (p.status !== 'AVAILABLE') {
    failureReasons.push(`Listing status is ${p.status} (not available)`);
  }
  if (intent.neighborhood && p.neighborhood.toLowerCase() !== intent.neighborhood.toLowerCase()) {
    failureReasons.push(`Neighborhood ${p.neighborhood} does not match ${intent.neighborhood}`);
  }
  if (intent.minBedrooms !== undefined && p.bedrooms < intent.minBedrooms) {
    failureReasons.push(`Bedrooms (${p.bedrooms}) below minimum ${intent.minBedrooms}`);
  }
  if (intent.propertyType && p.propertyType !== intent.propertyType) {
    failureReasons.push(`Property type ${p.propertyType} does not match ${intent.propertyType}`);
  }
  if (intent.furnishing && p.furnishing !== intent.furnishing) {
    failureReasons.push(`Furnishing ${p.furnishing} does not match ${intent.furnishing}`);
  }
  if (intent.petsAllowed !== undefined && p.petsAllowed !== intent.petsAllowed) {
    failureReasons.push(`Pet policy does not match preference`);
  }
  for (const reqAmenity of intent.requiredAmenities) {
    if (!p.amenities.includes(reqAmenity)) {
      failureReasons.push(`Missing required amenity ${reqAmenity}`);
    }
  }
  if (intent.maxTotalMonthlyCostMajor !== undefined) {
    const costs = computePropertyCosts(p);
    const maxMinor = intent.maxTotalMonthlyCostMajor * 100;
    if (costs.totalMonthlyCost === null || costs.totalMonthlyCost > maxMinor) {
      failureReasons.push(
        `Estimated total monthly cost exceeds cap of ${p.currency} ${intent.maxTotalMonthlyCostMajor}`,
      );
    }
  }

  return {
    passes: failureReasons.length === 0,
    failureReasons,
  };
}

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

const PRIVATE_IP_RE =
  /^(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.|0\.0\.0\.0|::1|\[::1\])/i;

export function isAllowedPublicHttpsUrl(rawUrl: string, allowedDomains: string[]): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (PRIVATE_IP_RE.test(host)) return false;
    if (allowedDomains.length === 0) return true;
    return allowedDomains.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

export async function searchTavilyGeneralGuidance(
  query: string,
  signal?: AbortSignal,
): Promise<WebSearchResult[]> {
  if (signal?.aborted) {
    throw new Error('Web search aborted');
  }
  const env = getEnv();
  if (env.AI_MODE === 'mock') {
    return [
      {
        title: 'Standard Residential Lease Checklist (General Guidance)',
        url: 'https://housing.gov.bd/lease-checklist-guidance',
        snippet:
          'Verify written rent, service charge inclusions, utility metering, deposit refund conditions, notice period, and property ownership documentation before paying any deposit.',
      },
    ];
  }

  if (!env.TAVILY_API_KEY) {
    return [];
  }

  const sanitizedQuery = redactPiiAndSecrets(query).slice(0, 200);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  const onAbort = () => controller.abort();
  if (signal) {
    signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: env.TAVILY_API_KEY,
        query: sanitizedQuery,
        max_results: 3,
        include_domains: env.tavilyAllowedDomains,
        search_depth: 'basic',
      }),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{ title?: string; url?: string; content?: string }>;
    };
    const results: WebSearchResult[] = [];
    for (const item of data.results ?? []) {
      if (
        typeof item.url === 'string' &&
        typeof item.title === 'string' &&
        typeof item.content === 'string' &&
        isAllowedPublicHttpsUrl(item.url, env.tavilyAllowedDomains)
      ) {
        results.push({
          title: item.title.slice(0, 140),
          url: item.url,
          snippet: item.content.slice(0, 400),
        });
      }
      if (results.length >= 3) break;
    }
    return results;
  } catch (err) {
    if (signal?.aborted) throw err;
    return [];
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onAbort);
  }
}
