import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/lib/db';
import { runSeed } from '../../prisma/seed';
import { hashPassword } from '../../src/utils/crypto';
import { generateBase32Secret, generateTotpCode } from '../../src/utils/totp';
import { encryptSecret } from '../../src/utils/crypto';
import { getEnv } from '../../src/config/env';

const app = createApp();

function extractCookieHeader(setCookieHeader: string | string[] | undefined): string {
  if (!setCookieHeader) return '';
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  return list.map((c) => c.split(';')[0]).join('; ');
}

describe('Core API & Security Integration Tests', () => {
  let samplePropertyId1 = '';
  let samplePropertyId2 = '';
  let draftPropertyId = '';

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

    const available = await prisma.property.findMany({
      where: { status: 'AVAILABLE' },
      take: 2,
      orderBy: { slug: 'asc' },
    });
    samplePropertyId1 = available[0]!.id;
    samplePropertyId2 = available[1]!.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('serves health endpoints without leaking topology', async () => {
    const live = await request(app).get('/api/v1/health/live');
    expect(live.status).toBe(200);
    expect(live.body.data.status).toBe('ok');

    const ready = await request(app).get('/api/v1/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.status).toBe('ready');
  });

  it('rejects disallowed CORS origin and missing CSRF token', async () => {
    const corsRes = await request(app)
      .get('/api/v1/properties')
      .set('Origin', 'https://evil.example.com');
    expect(corsRes.headers['access-control-allow-origin']).toBeUndefined();

    const noCsrf = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'nocsrf@example.com',
        password: 'VeryStrongPassword2026!',
        displayName: 'No Csrf',
      });
    expect(noCsrf.status).toBe(403);
  });

  it('blocks mass assignment of role during registration and enforces password length', async () => {
    const csrfRes = await request(app).get('/api/v1/auth/csrf');
    const csrfToken = csrfRes.body.data.csrfToken as string;
    const preCookie = extractCookieHeader(csrfRes.headers['set-cookie']);

    const roleAttempt = await request(app)
      .post('/api/v1/auth/register')
      .set('Cookie', preCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        email: 'hacker@example.com',
        password: 'VeryStrongPassword2026!',
        displayName: 'Hacker',
        role: 'ADMIN',
      });
    expect(roleAttempt.status).toBe(400);

    const weakPwd = await request(app)
      .post('/api/v1/auth/register')
      .set('Cookie', preCookie)
      .set('X-CSRF-Token', csrfToken)
      .send({
        email: 'weak@example.com',
        password: 'short',
        displayName: 'Weak',
      });
    expect(weakPwd.status).toBe(400);
  });

  it('filters, paginates, compares properties, and resists SQLi search payloads', async () => {
    const listRes = await request(app).get(
      '/api/v1/properties?neighborhood=Dhanmondi&minBedrooms=2&limit=5',
    );
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeLessThanOrEqual(5);
    expect(listRes.body.meta.total).toBeGreaterThan(0);

    const sqliRes = await request(app).get(
      "/api/v1/properties?q=' OR 1=1 --&status=AVAILABLE",
    );
    expect(sqliRes.status).toBe(200);
    expect(sqliRes.body.data.length).toBe(0);

    const compareRes = await request(app).get(
      `/api/v1/properties/compare?ids=${samplePropertyId1},${samplePropertyId2}&maxTotalMonthlyCost=35000`,
    );
    expect(compareRes.status).toBe(200);
    expect(compareRes.body.data.properties).toHaveLength(2);
    expect(compareRes.body.data.rankings).toHaveLength(2);
  });

  it('enforces user auth, email verification for reviews, admin RBAC/MFA, moderation, and account deletion', async () => {
    // 1. Register User A
    const csrf1 = await request(app).get('/api/v1/auth/csrf');
    const regA = await request(app)
      .post('/api/v1/auth/register')
      .set('Cookie', extractCookieHeader(csrf1.headers['set-cookie']))
      .set('X-CSRF-Token', csrf1.body.data.csrfToken)
      .send({
        email: 'usera@example.com',
        password: 'UserAPassword2026!',
        displayName: 'User A',
      });
    expect(regA.status).toBe(201);
    const cookieA = extractCookieHeader(regA.headers['set-cookie']);
    const csrfA = regA.body.data.csrfToken as string;
    const verifyTokenA = regA.body.data.devVerifyToken as string;

    // 2. Unverified review submission is forbidden
    const unverifiedReview = await request(app)
      .post(`/api/v1/properties/${samplePropertyId1}/reviews`)
      .set('Cookie', cookieA)
      .set('X-CSRF-Token', csrfA)
      .send({
        rating: 4,
        aspect: 'MAINTENANCE',
        content: 'Nice building maintenance in this test review.',
      });
    expect(unverifiedReview.status).toBe(403);

    // 3. Verify email and submit review (enters PENDING, hidden from public)
    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .set('Cookie', cookieA)
      .set('X-CSRF-Token', csrfA)
      .send({ token: verifyTokenA });
    expect(verifyRes.status).toBe(200);

    const reviewRes = await request(app)
      .post(`/api/v1/properties/${samplePropertyId1}/reviews`)
      .set('Cookie', cookieA)
      .set('X-CSRF-Token', csrfA)
      .send({
        rating: 5,
        aspect: 'VALUE',
        content: 'Great value and clean hallways in this test review.',
      });
    expect(reviewRes.status).toBe(201);
    expect(reviewRes.body.data.moderationStatus).toBe('PENDING');
    const reviewId = reviewRes.body.data.id as string;

    // 4. User A cannot access admin endpoints
    const nonAdminAttempt = await request(app)
      .get('/api/v1/admin/audit')
      .set('Cookie', cookieA);
    expect(nonAdminAttempt.status).toBe(403);

    // 5. Favorites flow for User A
    const favAdd = await request(app)
      .post('/api/v1/favorites')
      .set('Cookie', cookieA)
      .set('X-CSRF-Token', csrfA)
      .send({ propertyId: samplePropertyId1 });
    expect(favAdd.status).toBe(201);

    const favList = await request(app).get('/api/v1/favorites').set('Cookie', cookieA);
    expect(favList.status).toBe(200);
    expect(favList.body.data).toHaveLength(1);

    // 6. Create Admin user directly with TOTP and verify admin login + draft isolation + moderation
    const totpSecret = generateBase32Secret();
    const env = getEnv();
    await prisma.user.create({
      data: {
        email: 'admin@example.com',
        passwordHash: await hashPassword('AdminSuperSecret2026!'),
        displayName: 'Test Admin',
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        totpSecretEncrypted: encryptSecret(totpSecret, env.ADMIN_MFA_ENCRYPTION_KEY),
        totpEnabled: true,
      },
    });

    const csrfAdminPre = await request(app).get('/api/v1/auth/csrf');
    const loginAdmin = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', extractCookieHeader(csrfAdminPre.headers['set-cookie']))
      .set('X-CSRF-Token', csrfAdminPre.body.data.csrfToken)
      .send({
        email: 'admin@example.com',
        password: 'AdminSuperSecret2026!',
        totpCode: generateTotpCode(totpSecret),
      });
    expect(loginAdmin.status).toBe(200);
    const adminCookie = extractCookieHeader(loginAdmin.headers['set-cookie']);
    const adminCsrf = loginAdmin.body.data.csrfToken as string;

    // Create DRAFT property and confirm it does NOT leak publicly
    const createDraft = await request(app)
      .post('/api/v1/admin/properties')
      .set('Cookie', adminCookie)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        slug: 'draft-secret-001',
        title: 'Secret Draft Property',
        neighborhood: 'Gulshan',
        propertyType: 'APARTMENT',
        bedrooms: 2,
        bathrooms: 2,
        areaSqft: 1100,
        monthlyRentMajor: 45000,
        serviceChargeMajor: 5000,
        estimatedMonthlyUtilitiesMajor: 3000,
        securityDepositMajor: 90000,
        oneTimeFeeMajor: 0,
        minimumLeaseMonths: 12,
        furnishing: 'FURNISHED',
        amenities: ['WATER_SUPPLY', 'LIFT'],
        petsAllowed: false,
        estimatedTransitDistanceM: 400,
        estimatedNoiseLevel: 'LOW',
        status: 'DRAFT',
        description: 'Draft property that must not leak to public routes.',
        imageUrls: ['/images/demo/property-1.svg'],
      });
    expect(createDraft.status).toBe(201);
    draftPropertyId = createDraft.body.data.id as string;

    const draftPublicFetch = await request(app).get(`/api/v1/properties/${draftPropertyId}`);
    expect(draftPublicFetch.status).toBe(404);

    // Approve User A's review
    const modRes = await request(app)
      .post(`/api/v1/admin/reviews/${reviewId}/moderation`)
      .set('Cookie', adminCookie)
      .set('X-CSRF-Token', adminCsrf)
      .send({ decision: 'APPROVED' });
    expect(modRes.status).toBe(200);
    expect(modRes.body.data.moderationStatus).toBe('APPROVED');

    // Audit log check
    const auditRes = await request(app).get('/api/v1/admin/audit').set('Cookie', adminCookie);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThan(0);

    // User A account deletion requires correct password
    const badDel = await request(app)
      .delete('/api/v1/account')
      .set('Cookie', cookieA)
      .set('X-CSRF-Token', csrfA)
      .send({ password: 'WrongPassword123!' });
    expect(badDel.status).toBe(401);

    const goodDel = await request(app)
      .delete('/api/v1/account')
      .set('Cookie', cookieA)
      .set('X-CSRF-Token', csrfA)
      .send({ password: 'UserAPassword2026!' });
    expect(goodDel.status).toBe(200);

    // Revoked/deleted session can no longer call /auth/me
    const afterDelMe = await request(app).get('/api/v1/auth/me').set('Cookie', cookieA);
    expect(afterDelMe.status).toBe(401);
  });
});
