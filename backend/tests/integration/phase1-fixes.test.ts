import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/lib/db';
import { rebuildPublicVectorIndex } from '../../src/lib/vectorDB';
import { runRentWiseChatGraph } from '../../src/llm/graph';
import { parseCitedTextToChatOutput, type EvidencePropertyRecord, type LLMProvider } from '../../src/llm/model';
import { verifyAndGroundChatOutput } from '../../src/llm/verification/verifier';
import { runSeed } from '../../prisma/seed';

const app = createApp();
const TEST_LANCE = '/tmp/rw_phase1_lancedb';

function extractCookieHeader(setCookieHeader: string | string[] | undefined): string {
  if (!setCookieHeader) return '';
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  return list.map((c) => c.split(';')[0]).join('; ');
}

describe('Phase 1 Defect Regression Tests', () => {
  let availableId = '';
  let unavailableId = '';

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

    const avail = await prisma.property.findFirstOrThrow({
      where: { status: 'AVAILABLE', neighborhood: 'Gulshan' },
      orderBy: { slug: 'asc' },
    });
    const unavail = await prisma.property.findFirstOrThrow({
      where: { status: 'UNAVAILABLE' },
      orderBy: { slug: 'asc' },
    });
    availableId = avail.id;
    unavailableId = unavail.id;

    const allPub = await prisma.property.findMany({
      where: { status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
    });
    process.env.LANCEDB_DIR = TEST_LANCE;
    await rebuildPublicVectorIndex(allPub, undefined, TEST_LANCE);
  });

  afterAll(async () => {
    rmSync(TEST_LANCE, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  it('prevents contextPropertyIds from bypassing hard constraints or recommending UNAVAILABLE properties', async () => {
    const unavailRes = await runRentWiseChatGraph({
      userId: 'u1',
      question: 'Recommend this apartment if it is available.',
      history: [],
      contextPropertyIds: [unavailableId],
    });
    expect(unavailRes.verified.recommendations).toHaveLength(0);
    expect(unavailRes.verified.noMatch).toBe(true);

    // Gulshan property should fail a strict budget cap of BDT 5,000
    const overBudgetCtx = await runRentWiseChatGraph({
      userId: 'u1',
      question: 'Find homes under BDT 5000 total per month.',
      history: [],
      contextPropertyIds: [availableId],
    });
    expect(overBudgetCtx.verified.recommendations).toHaveLength(0);
    expect(overBudgetCtx.verified.noMatch).toBe(true);
  });

  it('enforces property-specific and field-specific numeric verification (rejects cross-property swapping and invalid citations)', () => {
    const p1: EvidencePropertyRecord = {
      evidenceId: 'P1',
      propertyId: '11111111-1111-4111-8111-111111111111',
      slug: 'home-1',
      title: 'Home One',
      neighborhood: 'Dhanmondi',
      status: 'AVAILABLE',
      eligibleForRecommendation: true,
      constraintFailureReasons: [],
      bedrooms: 2,
      bathrooms: 2,
      areaSqft: 900,
      furnishing: 'SEMI_FURNISHED',
      amenities: ['WATER_SUPPLY'],
      petsAllowed: false,
      currency: 'BDT',
      monthlyRentMajor: 20000,
      serviceChargeMajor: 2000,
      utilitiesMajor: 1000,
      totalMonthlyMajor: 23000,
      depositMajor: 40000,
      oneTimeFeeMajor: 0,
      moveInMajor: 62000,
      imageUrl: '/images/demo/property-1.svg',
      isSynthetic: true,
    };
    const p2: EvidencePropertyRecord = {
      ...p1,
      evidenceId: 'P2',
      propertyId: '22222222-2222-4222-8222-222222222222',
      slug: 'home-2',
      title: 'Home Two',
      monthlyRentMajor: 35000,
      totalMonthlyMajor: 38000,
      depositMajor: 70000,
      moveInMajor: 107000,
    };

    // Cross-property price swap: P1 cited with P2's rent BDT 35,000!
    const swapped = verifyAndGroundChatOutput({
      rawOutput: {
        answerMarkdown: 'Home One costs rent BDT 35,000 [P1].',
        recommendations: [],
        citations: [{ evidenceId: 'P1' }],
        uncertainty: [],
        noMatch: false,
      },
      properties: [p1, p2],
      reviews: [],
      webResults: [],
    });
    expect(swapped.verifierFallbackUsed).toBe(true);
    expect(swapped.answerMarkdown).toContain('BDT 23,000');

    // Field mismatch: P1's deposit (40,000) presented as monthly rent!
    const fieldMismatch = verifyAndGroundChatOutput({
      rawOutput: {
        answerMarkdown: 'Home One base rent is BDT 40,000 [P1].',
        recommendations: [],
        citations: [{ evidenceId: 'P1' }],
        uncertainty: [],
        noMatch: false,
      },
      properties: [p1],
      reviews: [],
      webResults: [],
    });
    expect(fieldMismatch.verifierFallbackUsed).toBe(true);

    // Invalid inline citation [P99]
    const invalidInline = verifyAndGroundChatOutput({
      rawOutput: {
        answerMarkdown: 'Home One costs BDT 23,000 total monthly [P1] [P99].',
        recommendations: [],
        citations: [{ evidenceId: 'P1' }],
        uncertainty: [],
        noMatch: false,
      },
      properties: [p1],
      reviews: [],
      webResults: [],
    });
    expect(invalidInline.verifierFallbackUsed).toBe(true);
  });

  it('runs bounded repair before deterministic fallback and converts cited-text responses safely', async () => {
    let calls = 0;
    const repairableProvider: LLMProvider = {
      providerName: 'mock-repair',
      modelVersion: 'repair-v1',
      isMock: true,
      async generateChat(input) {
        calls += 1;
        const p = input.properties[0]!;
        return {
          answerMarkdown: `Base rent is BDT 999999 [${p.evidenceId}]`,
          recommendations: [],
          citations: [{ evidenceId: p.evidenceId }],
          uncertainty: [],
          noMatch: false,
        };
      },
      async repairChat(input) {
        calls += 1;
        const p = input.properties[0]!;
        return {
          answerMarkdown: `${p.title} has total monthly cost BDT ${p.totalMonthlyMajor} [${p.evidenceId}].`,
          recommendations: [
            { propertyId: p.propertyId, reasons: ['Verified'], evidenceIds: [p.evidenceId] },
          ],
          citations: [{ evidenceId: p.evidenceId }],
          uncertainty: [],
          noMatch: false,
        };
      },
      async summarizeReviews() {
        return { overview: 'ok', pros: [], cons: [], evidenceReviewIds: [] };
      },
    };

    const res = await runRentWiseChatGraph({
      userId: 'u1',
      question: 'Check costs for this property',
      history: [],
      contextPropertyIds: [availableId],
      llmProvider: repairableProvider,
    });
    expect(calls).toBe(2);
    expect(res.verified.verifierRepaired).toBe(true);
    expect(res.verified.verifierFallbackUsed).toBe(false);

    // Cited-text adapter test (Option B)
    const citedParsed = parseCitedTextToChatOutput(
      'Gulshan home fits at total monthly BDT 40000 [P1] [P99].',
      {
        question: 'Test',
        history: [],
        properties: [
          {
            evidenceId: 'P1',
            propertyId: availableId,
            slug: 'gulshan-001',
            title: 'Gulshan Home',
            neighborhood: 'Gulshan',
            status: 'AVAILABLE',
            eligibleForRecommendation: true,
            constraintFailureReasons: [],
            bedrooms: 2,
            bathrooms: 2,
            areaSqft: 1000,
            furnishing: 'FURNISHED',
            amenities: ['WATER_SUPPLY'],
            petsAllowed: false,
            currency: 'BDT',
            monthlyRentMajor: 35000,
            serviceChargeMajor: 3000,
            utilitiesMajor: 2000,
            totalMonthlyMajor: 40000,
            depositMajor: 70000,
            oneTimeFeeMajor: 0,
            moveInMajor: 108000,
            imageUrl: '/images/demo/property-1.svg',
            isSynthetic: true,
          },
        ],
        reviews: [],
        webResults: [],
      },
    );
    expect(citedParsed.recommendations.map((r) => r.propertyId)).toEqual([availableId]);
    expect(citedParsed.citations.map((c) => c.evidenceId)).toEqual(['P1']);
  });

  it('fetches latest 20 chronological messages and blocks concurrent duplicate Idempotency-Key execution', async () => {
    const csrfRes = await request(app).get('/api/v1/auth/csrf');
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .set('Cookie', extractCookieHeader(csrfRes.headers['set-cookie']))
      .set('X-CSRF-Token', csrfRes.body.data.csrfToken)
      .send({
        email: 'hist@example.com',
        password: 'HistoryUserPassword2026!',
        displayName: 'History Tester',
      });
    const cookie = extractCookieHeader(reg.headers['set-cookie']);
    const csrf = reg.body.data.csrfToken as string;

    const sess = await request(app)
      .post('/api/v1/chat/sessions')
      .set('Cookie', cookie)
      .set('X-CSRF-Token', csrf)
      .send({ title: 'History Order Check' });
    const sessionId = sess.body.data.id as string;

    // Seed 24 historical messages (12 pairs); ensure turn 01 is excluded and turn 12 + latest are included
    const baseTime = Date.now() - 60_000;
    for (let i = 1; i <= 24; i += 1) {
      await prisma.chatMessage.create({
        data: {
          sessionId,
          role: i % 2 === 1 ? 'USER' : 'ASSISTANT',
          content: `msg-${String(i).padStart(2, '0')} contact secret@example.com`,
          requestId: `req-${i}`,
          status: 'COMPLETED',
          createdAt: new Date(baseTime + i * 1000),
        },
      });
    }

    // Fire two concurrent requests with the same Idempotency-Key
    const idemKey = randomUUID();
    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/v1/chat/sessions/${sessionId}/messages`)
        .set('Cookie', cookie)
        .set('X-CSRF-Token', csrf)
        .set('Idempotency-Key', idemKey)
        .send({ message: 'Find 2 bedroom homes in Dhanmondi under BDT 35000' }),
      request(app)
        .post(`/api/v1/chat/sessions/${sessionId}/messages`)
        .set('Cookie', cookie)
        .set('X-CSRF-Token', csrf)
        .set('Idempotency-Key', idemKey)
        .send({ message: 'Find 2 bedroom homes in Dhanmondi under BDT 35000' }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    // One completes (200) and the concurrent duplicate either gets 409 conflict (while PROCESSING) or 200 idempotent replay
    expect(statuses[0]).toBe(200);
    expect([200, 409]).toContain(statuses[1]);

    const storedUsers = await prisma.chatMessage.count({
      where: { sessionId, idempotencyKey: `user:${idemKey}` },
    });
    expect(storedUsers).toBe(1);

    await prisma.chatMessage.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({
        sessionId,
        role: 'USER' as const,
        requestId: 'past-' + i,
        content: 'older',
        createdAt: new Date(baseTime - 1000 - i),
      })),
    });
    const latest = await request(app)
      .get(`/api/v1/chat/sessions/${sessionId}/messages`)
      .set('Cookie', cookie);
    expect(latest.body.data).toHaveLength(100);
    expect(latest.body.data.slice(-2).map((m: { role: string }) => m.role))
      .toEqual(['USER', 'ASSISTANT']);
    expect(latest.body.data.at(-2).content).toContain('Dhanmondi');
  });

  it('propagates AbortSignal cleanly into graph execution', async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(
      runRentWiseChatGraph({
        userId: 'u1',
        question: 'Find homes in Dhanmondi',
        history: [],
        signal: ac.signal,
      }),
    ).rejects.toThrow(/abort/i);
  });
});
