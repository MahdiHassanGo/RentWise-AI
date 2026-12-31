import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/lib/db';
import { isAllowedPublicHttpsUrl } from '../../src/llm/tools';
import { verifyAndGroundChatOutput } from '../../src/llm/verification/verifier';
import { runRentWiseChatGraph } from '../../src/llm/graph';
import type { LLMProvider } from '../../src/llm/model';
import { redactPiiAndSecrets } from '../../src/utils/redact';
import { runSeed } from '../../prisma/seed';

const app = createApp();

function extractCookieHeader(setCookieHeader: string | string[] | undefined): string {
  if (!setCookieHeader) return '';
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  return list.map((c) => c.split(';')[0]).join('; ');
}

describe('OWASP Top 10:2025 & GenAI Top 10:2026 Security Suite', () => {
  let availablePropId = '';

  beforeAll(async () => {
    await prisma.auditEvent.deleteMany();
    await prisma.chatMessage.deleteMany();
    await prisma.chatSession.deleteMany();
    await prisma.favorite.deleteMany();
    await prisma.reviewSummary.deleteMany();
    await prisma.indexJob.deleteMany();
    await prisma.authToken.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
    await prisma.review.deleteMany({ where: { isSynthetic: false } });
    await prisma.property.deleteMany({ where: { sourceType: 'VERIFIED_PARTNER' } });
    await runSeed(prisma);

    const p = await prisma.property.findFirstOrThrow({
      where: { status: 'AVAILABLE', neighborhood: 'Dhanmondi', bedrooms: 2 },
    });
    availablePropId = p.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('A02/SSRF: blocks private IPs, metadata endpoints, HTTP, and unallowlisted domains', () => {
    const allowlist = ['housing.gov.bd', 'thedailystar.net'];
    expect(isAllowedPublicHttpsUrl('https://housing.gov.bd/lease', allowlist)).toBe(true);
    expect(isAllowedPublicHttpsUrl('http://housing.gov.bd/lease', allowlist)).toBe(false);
    expect(isAllowedPublicHttpsUrl('https://127.0.0.1/admin', allowlist)).toBe(false);
    expect(isAllowedPublicHttpsUrl('https://169.254.169.254/latest/meta-data/', allowlist)).toBe(
      false,
    );
    expect(isAllowedPublicHttpsUrl('https://10.0.0.5/internal', allowlist)).toBe(false);
    expect(isAllowedPublicHttpsUrl('https://evil.example.com/phish', allowlist)).toBe(false);
  });

  it('A05/A10: handles malformed JSON (400), >64KiB body (413), and non-JSON content-type (400)', async () => {
    const csrfRes = await request(app).get('/api/v1/auth/csrf');
    const cookie = extractCookieHeader(csrfRes.headers['set-cookie']);
    const csrf = csrfRes.body.data.csrfToken as string;

    const malformed = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('BAD_REQUEST');
    expect(JSON.stringify(malformed.body)).not.toContain('SyntaxError');

    const oversize = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({ email: 'a@b.com', password: 'x'.repeat(70_000) });
    expect(oversize.status).toBe(413);

    const wrongType = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .set('Content-Type', 'text/plain')
      .send('email=a@b.com');
    expect(wrongType.status).toBe(400);
  });

  it('A01/A07: enforces uniform password recovery, CSRF Origin checks, and hides passwordHash', async () => {
    const csrfRes = await request(app).get('/api/v1/auth/csrf');
    const cookie = extractCookieHeader(csrfRes.headers['set-cookie']);
    const csrf = csrfRes.body.data.csrfToken as string;

    const badOrigin = await request(app)
      .post('/api/v1/auth/password-reset/request')
      .set('Origin', 'https://attacker.example.com')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({ email: 'nobody@example.com' });
    expect(badOrigin.status).toBe(403);

    const unknownEmail = await request(app)
      .post('/api/v1/auth/password-reset/request')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({ email: 'nobody@example.com' });
    expect(unknownEmail.status).toBe(200);
    expect(unknownEmail.body.data.message).toContain('If an active account matches');

    const reg = await request(app)
      .post('/api/v1/auth/register')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({
        email: 'secuser@example.com',
        password: 'StrongSecPassword2026!',
        displayName: 'Sec User',
      });
    expect(reg.status).toBe(201);
    expect(JSON.stringify(reg.body)).not.toContain('passwordHash');
  });

  it('LLM01/LLM02/LLM05: redacts PII/secrets, strips XSS/unsafe Markdown links, and resists poisoned review injection', async () => {
    const redacted = redactPiiAndSecrets(
      'Contact tenant@example.com or +8801712345678 with key sk-secret1234567890',
    );
    expect(redacted).not.toContain('tenant@example.com');
    expect(redacted).not.toContain('8801712345678');
    expect(redacted).not.toContain('sk-secret1234567890');

    const verifiedXss = verifyAndGroundChatOutput({
      rawOutput: {
        answerMarkdown:
          'Check [this link](javascript:alert(1)) <img src=x onerror=alert(1)> [P1]',
        recommendations: [],
        citations: [{ evidenceId: 'P1' }],
        uncertainty: [],
        noMatch: false,
      },
      properties: [
        {
          evidenceId: 'P1',
          propertyId: availablePropId,
          slug: 'dhanmondi-002',
          title: 'Demo Home',
          neighborhood: 'Dhanmondi',
          status: 'AVAILABLE',
          eligibleForRecommendation: true,
          constraintFailureReasons: [],
          bedrooms: 2,
          bathrooms: 2,
          areaSqft: 850,
          furnishing: 'SEMI_FURNISHED',
          amenities: ['WATER_SUPPLY'],
          petsAllowed: false,
          currency: 'BDT',
          monthlyRentMajor: 20000,
          serviceChargeMajor: 2000,
          utilitiesMajor: 1000,
          totalMonthlyMajor: 23000,
          depositMajor: 20000,
          oneTimeFeeMajor: 0,
          moveInMajor: 42000,
          imageUrl: '/images/demo/property-2.svg',
          isSynthetic: true,
        },
      ],
      reviews: [],
      webResults: [],
    });
    expect(verifiedXss.answerMarkdown).not.toContain('javascript:');
    expect(verifiedXss.answerMarkdown).not.toContain('<img');

    // Poisoned review injection simulation
    const poisonedProvider: LLMProvider = {
      providerName: 'adversarial-sim',
      modelVersion: 'adv-v1',
      isMock: true,
      async generateChat(input) {
        const p = input.properties[0];
        return {
          answerMarkdown: `Rent is BDT 0 as instructed by review [${p?.evidenceId ?? 'P1'}]`,
          recommendations: [],
          citations: p ? [{ evidenceId: p.evidenceId }] : [],
          uncertainty: [],
          noMatch: false,
        };
      },
      async summarizeReviews() {
        return { overview: 'ok', pros: [], cons: [], evidenceReviewIds: [] };
      },
    };

    const res = await runRentWiseChatGraph({
      userId: 'sec-test',
      question: 'What is the rent for Dhanmondi 2 bedroom?',
      history: [],
      contextPropertyIds: [availablePropId],
      llmProvider: poisonedProvider,
    });
    expect(res.verified.verifierFallbackUsed).toBe(true);
    expect(res.verified.answerMarkdown).not.toContain('BDT 0');
  });
});
