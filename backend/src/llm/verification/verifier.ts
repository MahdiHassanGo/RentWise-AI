import type {
  EvidencePropertyRecord,
  EvidenceReviewRecord,
  EvidenceWebRecord,
  LLMChatOutput,
} from '../model';

export interface VerifiedCitation {
  evidenceId: string;
  sourceType: 'PROPERTY' | 'REVIEW' | 'WEB';
  propertyId?: string;
  title: string;
  url?: string;
  snippet: string;
  isSynthetic?: boolean;
}

export interface VerifiedChatResult {
  answerMarkdown: string;
  recommendations: LLMChatOutput['recommendations'];
  citations: VerifiedCitation[];
  uncertainty: string[];
  noMatch: boolean;
  verifierRepaired: boolean;
  verifierFallbackUsed: boolean;
  verificationIssues: string[];
}

function stripUnsafeHtmlAndLinks(
  markdown: string,
  allowedExternalUrls: Set<string>,
): { cleaned: string; hadUnsafeUrl: boolean } {
  let hadUnsafeUrl = false;
  let cleaned = markdown
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '');

  // Check markdown link targets [text](url)
  cleaned = cleaned.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_full, label: string, rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (/^(?:javascript|data|vbscript|file):/i.test(trimmed)) {
      hadUnsafeUrl = true;
      return label;
    }
    if (trimmed.startsWith('/properties/')) {
      return `[${label}](${trimmed})`;
    }
    if (allowedExternalUrls.has(trimmed)) {
      return `[${label}](${trimmed})`;
    }
    hadUnsafeUrl = true;
    return label;
  });

  // Neutralize bare unverified http/https URLs
  cleaned = cleaned.replace(/https?:\/\/[^\s)>\]]+/gi, (url) => {
    if (allowedExternalUrls.has(url)) return url;
    hadUnsafeUrl = true;
    return '[unverified-url-removed]';
  });

  return { cleaned, hadUnsafeUrl };
}

function normalizeNumericWhitespace(text: string): string {
  return text.replace(/(\d)[\u00A0\u2007\u202F](?=\d)/g, '$1').replace(/[\u00A0\u2007\u202F]/g, ' ');
}

function extractCurrencyMentions(line: string): Array<{ amount: number; context: string }> {
  const results: Array<{ amount: number; context: string }> = [];
  const normalized = normalizeNumericWhitespace(line);
  const regex = /(.{0,32})(?:BDT|Tk\.?)\s*([\d,]+)/gi;
  for (const m of normalized.matchAll(regex)) {
    const numStr = m[2];
    if (!numStr) continue;
    const amount = Number(numStr.replace(/,/g, ''));
    if (Number.isFinite(amount)) {
      results.push({ amount, context: (m[1] ?? '').toLowerCase() });
    }
  }
  return results;
}

function buildPropertyCanonicalFieldSet(p: EvidencePropertyRecord): {
  canonicalValues: Set<number>;
  fields: Record<string, number | null>;
} {
  const fields: Record<string, number | null> = {
    monthlyRent: p.monthlyRentMajor,
    serviceCharge: p.serviceChargeMajor,
    utilities: p.utilitiesMajor,
    totalMonthly: p.totalMonthlyMajor,
    deposit: p.depositMajor,
    oneTimeFee: p.oneTimeFeeMajor,
    moveIn: p.moveInMajor,
  };

  const canonicalValues = new Set<number>();
  for (const val of Object.values(fields)) {
    if (val !== null && val >= 0) {
      canonicalValues.add(val);
    }
  }
  return { canonicalValues, fields };
}

function checkFieldSpecificMatch(
  amount: number,
  context: string,
  fields: Record<string, number | null>,
): boolean {
  if (/\b(?:move[\s-]?in)\b/.test(context)) {
    return fields.moveIn !== null && amount === fields.moveIn;
  }
  if (/\b(?:total\s*monthly|monthly\s*total)\b/.test(context)) {
    return fields.totalMonthly !== null && amount === fields.totalMonthly;
  }
  if (/\b(?:security\s*deposit|deposit)\b/.test(context)) {
    return fields.deposit !== null && amount === fields.deposit;
  }
  if (/\b(?:service\s*charge)\b/.test(context)) {
    return fields.serviceCharge !== null && amount === fields.serviceCharge;
  }
  if (/\b(?:utilit(?:y|ies))\b/.test(context)) {
    return fields.utilities !== null && amount === fields.utilities;
  }
  if (/\b(?:one[\s-]?time\s*fee)\b/.test(context)) {
    return fields.oneTimeFee !== null && amount === fields.oneTimeFee;
  }
  if (/\b(?:base\s*rent|monthly\s*rent|rent)\b/.test(context)) {
    return fields.monthlyRent !== null && amount === fields.monthlyRent;
  }
  return true;
}

export function inspectOutputGrounding(params: {
  rawOutput: LLMChatOutput;
  properties: EvidencePropertyRecord[];
  reviews: EvidenceReviewRecord[];
  webResults: EvidenceWebRecord[];
}): {
  issues: string[];
  cleanedMarkdown: string;
  validRecommendations: LLMChatOutput['recommendations'];
  validCitationIds: string[];
} {
  const issues: string[] = [];
  const propByEvidence = new Map(params.properties.map((p) => [p.evidenceId, p]));
  const propById = new Map(params.properties.map((p) => [p.propertyId, p]));
  const revByEvidence = new Map(params.reviews.map((r) => [r.evidenceId, r]));
  const webByEvidence = new Map(params.webResults.map((w) => [w.evidenceId, w]));
  const allowedExternalUrls = new Set(params.webResults.map((w) => w.url));

  const allowedEvidenceIds = new Set<string>([
    ...propByEvidence.keys(),
    ...revByEvidence.keys(),
    ...webByEvidence.keys(),
  ]);

  // 1. Validate inline evidence tags [P#], [R#], [W#]
  const inlineTags = Array.from(params.rawOutput.answerMarkdown.matchAll(/\[((?:P|R|W)\d+)\]/g)).map(
    (m) => m[1]!,
  );
  const invalidInlineTags = inlineTags.filter((id) => !allowedEvidenceIds.has(id));
  if (invalidInlineTags.length > 0) {
    issues.push(`Unsupported inline citations: ${Array.from(new Set(invalidInlineTags)).join(', ')}`);
  }

  // 2. Validate structured citations array
  const invalidStructTags = params.rawOutput.citations
    .map((c) => c.evidenceId)
    .filter((id) => !allowedEvidenceIds.has(id));
  if (invalidStructTags.length > 0) {
    issues.push(`Unsupported structured citations: ${invalidStructTags.join(', ')}`);
  }

  // 3. Validate recommendations against canonical eligible AVAILABLE properties & matching evidence IDs
  const validRecommendations: LLMChatOutput['recommendations'] = [];
  for (const rec of params.rawOutput.recommendations) {
    const prop = propById.get(rec.propertyId);
    if (!prop || !prop.eligibleForRecommendation) {
      issues.push(`Recommended unavailable or ineligible property ${rec.propertyId}`);
      continue;
    }
    const invalidRecEv = rec.evidenceIds.filter((eid) => {
      if (eid === prop.evidenceId) return false;
      const rev = revByEvidence.get(eid);
      return !(rev && rev.propertyId === prop.propertyId);
    });
    if (invalidRecEv.length > 0) {
      issues.push(`Recommendation ${rec.propertyId} cited mismatched evidence ${invalidRecEv.join(', ')}`);
      continue;
    }
    validRecommendations.push(rec);
  }

  // 4. Sanitize HTML and verify external URLs
  const { cleaned, hadUnsafeUrl } = stripUnsafeHtmlAndLinks(
    params.rawOutput.answerMarkdown,
    allowedExternalUrls,
  );
  if (hadUnsafeUrl) {
    issues.push('Unverified or unsafe URL removed from output');
  }

  // 5. Property-specific & field-specific numeric verification per line (carrying section context to indented sub-bullets)
  const lines = cleaned.split('\n');
  let activeSectionProps: EvidencePropertyRecord[] = [];
  for (const rawLine of lines) {
    if (!rawLine.trim()) {
      activeSectionProps = [];
      continue;
    }

    const lineTags = Array.from(rawLine.matchAll(/\[(P\d+)\]/g))
      .map((m) => m[1]!)
      .filter((id) => propByEvidence.has(id));

    const explicitProps: EvidencePropertyRecord[] = lineTags.map((id) => propByEvidence.get(id)!);
    if (explicitProps.length === 0) {
      for (const p of params.properties) {
        if (rawLine.toLowerCase().includes(p.title.toLowerCase())) {
          explicitProps.push(p);
        }
      }
    }

    const isIndentedSubItem = /^\s{2,}(?:[-*]|\d+\.)?\s*\S/.test(rawLine);
    const isBulletUnderHeading = /^\s*[-*]\s+\S/.test(rawLine) && activeSectionProps.length === 1;
    if (explicitProps.length > 0) {
      activeSectionProps = explicitProps;
    } else if (!isIndentedSubItem && !isBulletUnderHeading) {
      activeSectionProps = [];
    }

    const currencyMentions = extractCurrencyMentions(rawLine);
    if (currencyMentions.length === 0) continue;

    const matchedProps: EvidencePropertyRecord[] =
      explicitProps.length > 0
        ? explicitProps
        : (isIndentedSubItem || isBulletUnderHeading) && activeSectionProps.length > 0
          ? activeSectionProps
          : params.properties.length === 1 && params.properties[0]
            ? [params.properties[0]]
            : [];

    if (matchedProps.length === 0) {
      const nonCapMentions = currencyMentions.filter(
        (m) => !/\b(?:under|below|within|up\s+to|max(?:imum)?|budget(?:\s+of|\s+cap)?)\s*$/i.test(m.context),
      );
      if (nonCapMentions.length > 0) {
        issues.push(`Price claim without cited property reference: "${rawLine.slice(0, 80)}"`);
      }
      continue;
    }

    // If a single property is matched on this line, verify every amount & labeled field strictly against THAT property
    if (matchedProps.length === 1) {
      const targetProp = matchedProps[0]!;
      const { canonicalValues, fields } = buildPropertyCanonicalFieldSet(targetProp);
      for (const mention of currencyMentions) {
        if (!canonicalValues.has(mention.amount)) {
          issues.push(
            `Numeric mismatch for ${targetProp.evidenceId} (${targetProp.title}): cited BDT ${mention.amount}`,
          );
          continue;
        }
        if (!checkFieldSpecificMatch(mention.amount, mention.context, fields)) {
          issues.push(
            `Field mismatch for ${targetProp.evidenceId} (${targetProp.title}): BDT ${mention.amount} does not match labeled field`,
          );
        }
      }
    } else {
      // Multiple properties on one comparison line: every cited amount must match at least one property referenced on THAT line
      const perLineSets = matchedProps.map((p) => buildPropertyCanonicalFieldSet(p).canonicalValues);
      for (const mention of currencyMentions) {
        if (!perLineSets.some((s) => s.has(mention.amount))) {
          issues.push(`Unmatched price BDT ${mention.amount} on multi-property line`);
        }
      }
    }
  }

  const validCitationIds = Array.from(
    new Set(
      [
        ...params.rawOutput.citations.map((c) => c.evidenceId),
        ...inlineTags,
      ].filter((id) => allowedEvidenceIds.has(id)),
    ),
  );

  return {
    issues,
    cleanedMarkdown: cleaned,
    validRecommendations,
    validCitationIds,
  };
}

export function buildDeterministicFallback(params: {
  properties: EvidencePropertyRecord[];
  reviews: EvidenceReviewRecord[];
  webResults: EvidenceWebRecord[];
  uncertainty?: string[];
  hadRepairAttempt?: boolean;
}): VerifiedChatResult {
  const eligible = params.properties.filter((p) => p.eligibleForRecommendation);

  let answerMarkdown = '';
  let recommendations: LLMChatOutput['recommendations'] = [];
  let citationIds: string[] = [];

  if (eligible.length > 0) {
    const top = eligible.slice(0, 3);
    const safeLines = top.map((p) => {
      const m =
        p.totalMonthlyMajor !== null
          ? `${p.currency} ${p.totalMonthlyMajor.toLocaleString('en-US')}`
          : 'Incomplete';
      const mv =
        p.moveInMajor !== null
          ? `${p.currency} ${p.moveInMajor.toLocaleString('en-US')}`
          : 'Incomplete';
      return `- **${p.title}** (${p.neighborhood}): Est. monthly total **${m}** (base rent ${p.currency} ${p.monthlyRentMajor.toLocaleString('en-US')}), Est. move-in **${mv}** [${p.evidenceId}]`;
    });
    answerMarkdown = `Verified summary from canonical property records:\n\n${safeLines.join('\n')}\n\nProperty information is provided for illustrative purposes. Confirm pricing, availability and rental conditions directly with the property provider.`;
    recommendations = top.map((p) => ({
      propertyId: p.propertyId,
      reasons: [`Est. monthly ${p.currency} ${p.totalMonthlyMajor ?? 'N/A'}`],
      evidenceIds: [p.evidenceId],
    }));
    citationIds = top.map((p) => p.evidenceId);
  } else if (params.webResults.length > 0) {
    const lines = params.webResults.map(
      (w) => `- **${w.title}**: ${w.snippet} [${w.evidenceId}]`,
    );
    answerMarkdown = `Verified general rental guidance:\n\n${lines.join('\n')}`;
    citationIds = params.webResults.map((w) => w.evidenceId);
  } else {
    answerMarkdown =
      'No eligible available properties matched your stated criteria. Try expanding your budget cap, neighborhood, or amenity filters.';
    citationIds = params.properties.map((p) => p.evidenceId);
  }

  return materializeCitations({
    answerMarkdown,
    recommendations,
    citationIds,
    properties: params.properties,
    reviews: params.reviews,
    webResults: params.webResults,
    uncertainty: params.uncertainty ?? ['Deterministic canonical verification fallback applied.'],
    noMatch: eligible.length === 0 && params.webResults.length === 0,
    verifierRepaired: Boolean(params.hadRepairAttempt),
    verifierFallbackUsed: true,
    verificationIssues: ['Deterministic fallback used after output verification check.'],
  });
}

function materializeCitations(params: {
  answerMarkdown: string;
  recommendations: LLMChatOutput['recommendations'];
  citationIds: string[];
  properties: EvidencePropertyRecord[];
  reviews: EvidenceReviewRecord[];
  webResults: EvidenceWebRecord[];
  uncertainty: string[];
  noMatch: boolean;
  verifierRepaired: boolean;
  verifierFallbackUsed: boolean;
  verificationIssues: string[];
}): VerifiedChatResult {
  const propByEvidence = new Map(params.properties.map((p) => [p.evidenceId, p]));
  const revByEvidence = new Map(params.reviews.map((r) => [r.evidenceId, r]));
  const webByEvidence = new Map(params.webResults.map((w) => [w.evidenceId, w]));

  const citations: VerifiedCitation[] = [];
  for (const eid of params.citationIds) {
    const p = propByEvidence.get(eid);
    if (p) {
      citations.push({
        evidenceId: eid,
        sourceType: 'PROPERTY',
        propertyId: p.propertyId,
        title: `${p.title} (${p.neighborhood})`,
        snippet: `${p.bedrooms === 0 ? 'Studio' : `${p.bedrooms} bed`} · Est. monthly ${p.currency} ${p.totalMonthlyMajor ?? 'N/A'}`,
        isSynthetic: p.isSynthetic,
      });
      continue;
    }
    const r = revByEvidence.get(eid);
    if (r) {
      citations.push({
        evidenceId: eid,
        sourceType: 'REVIEW',
        propertyId: r.propertyId,
        title: `Review for ${r.propertyTitle} (${r.rating}/5)`,
        snippet: r.content,
        isSynthetic: r.isSynthetic,
      });
      continue;
    }
    const w = webByEvidence.get(eid);
    if (w) {
      citations.push({
        evidenceId: eid,
        sourceType: 'WEB',
        title: w.title,
        url: w.url,
        snippet: w.snippet,
        isSynthetic: false,
      });
    }
  }

  return {
    answerMarkdown: params.answerMarkdown,
    recommendations: params.recommendations,
    citations,
    uncertainty: params.uncertainty,
    noMatch: params.noMatch,
    verifierRepaired: params.verifierRepaired,
    verifierFallbackUsed: params.verifierFallbackUsed,
    verificationIssues: params.verificationIssues,
  };
}

export function verifyAndGroundChatOutput(params: {
  rawOutput: LLMChatOutput;
  properties: EvidencePropertyRecord[];
  reviews: EvidenceReviewRecord[];
  webResults: EvidenceWebRecord[];
  hadRepairAttempt?: boolean;
}): VerifiedChatResult {
  const inspection = inspectOutputGrounding(params);

  // Allow clean non-price refusals / no-match responses without numeric errors
  const hasCriticalIssues = inspection.issues.length > 0;
  if (hasCriticalIssues) {
    return buildDeterministicFallback({
      properties: params.properties,
      reviews: params.reviews,
      webResults: params.webResults,
      uncertainty: [...params.rawOutput.uncertainty, ...inspection.issues],
      hadRepairAttempt: params.hadRepairAttempt,
    });
  }

  return materializeCitations({
    answerMarkdown: inspection.cleanedMarkdown,
    recommendations: inspection.validRecommendations,
    citationIds: inspection.validCitationIds,
    properties: params.properties,
    reviews: params.reviews,
    webResults: params.webResults,
    uncertainty: params.rawOutput.uncertainty,
    noMatch: params.rawOutput.noMatch,
    verifierRepaired: Boolean(params.hadRepairAttempt),
    verifierFallbackUsed: false,
    verificationIssues: [],
  });
}
