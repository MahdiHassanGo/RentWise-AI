import type { Response } from 'express';
import type { UserRole } from '@prisma/client';
import { getEnv } from '../config/env';
import { prisma } from '../lib/db';
import { emitDevMail } from '../lib/mailSink';
import { recordAuditEvent } from '../repositories/audit';
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from '../utils/crypto';
import { conflict, forbidden, unauthorized } from '../utils/errors';
import { buildOtpAuthUri, generateBase32Secret, verifyTotpCodeWithStep } from '../utils/totp';
import { getRedisClient } from '../middleware/rateLimit';
import {
  ABSOLUTE_SESSION_MS,
  getSessionCookieName,
  IDLE_TIMEOUT_MS,
} from '../middleware/auth';

export interface UserProfileDTO {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  emailVerified: boolean;
  totpEnabled: boolean;
  createdAt: string;
}

function toUserDTO(u: {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  emailVerifiedAt: Date | null;
  totpEnabled: boolean;
  createdAt: Date;
}): UserProfileDTO {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    emailVerified: u.emailVerifiedAt !== null,
    totpEnabled: u.totpEnabled,
    createdAt: u.createdAt.toISOString(),
  };
}

function setSessionCookie(res: Response, rawSessionToken: string, expiresAt: Date): void {
  const env = getEnv();
  res.cookie(getSessionCookieName(), rawSessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });
}

export async function createUserSession(
  userId: string,
  res: Response,
): Promise<{ csrfToken: string }> {
  const rawSessionToken = generateOpaqueToken(32);
  const rawCsrfToken = generateOpaqueToken(32);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ABSOLUTE_SESSION_MS);
  const idleExpiresAt = new Date(now.getTime() + IDLE_TIMEOUT_MS);

  await prisma.session.create({
    data: {
      userId,
      tokenHash: sha256Hex(rawSessionToken),
      csrfTokenHash: sha256Hex(rawCsrfToken),
      expiresAt,
      idleExpiresAt,
    },
  });

  setSessionCookie(res, rawSessionToken, expiresAt);
  return { csrfToken: rawCsrfToken };
}

export async function registerUser(params: {
  email: string;
  password: string;
  displayName: string;
  requestId: string;
}): Promise<{ user: UserProfileDTO }> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw conflict('An account with this email already exists');
  }

  const emailDisabled = getEnv().EMAIL_PROVIDER === 'disabled';
  const passwordHash = await hashPassword(params.password);
  const rawVerifyToken = emailDisabled ? '' : generateOpaqueToken(32);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        displayName: params.displayName,
        role: 'USER',
        status: 'ACTIVE',
        ...(emailDisabled ? { emailVerifiedAt: new Date() } : {}),
      },
    });
    if (!emailDisabled) {
      await tx.authToken.create({
        data: {
          userId: created.id,
          purpose: 'EMAIL_VERIFY',
          tokenHash: sha256Hex(rawVerifyToken),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    }
    await recordAuditEvent(
      {
        actorUserId: created.id,
        actorRole: created.role,
        action: 'USER_REGISTERED',
        targetType: 'USER',
        targetId: created.id,
        outcome: 'SUCCESS',
        requestId: params.requestId,
      },
      tx,
    );
    return created;
  });

  if (!emailDisabled) {
    emitDevMail({
      toEmail: normalizedEmail,
      purpose: 'EMAIL_VERIFY',
      token: rawVerifyToken,
      createdAt: new Date().toISOString(),
    });
  }

  return { user: toUserDTO(user) };
}

const pendingTotpSecrets = new Map<string, { encrypted: string; expiresAt: number }>();
const usedTotpSteps = new Map<string, number>();

async function consumeTotpStep(userId: string, step: number): Promise<boolean> {
  const key = `rw:totp_used:${userId}:${step}`;
  const redis = getRedisClient();
  if (redis) {
    try {
      const ok = await redis.set(key, '1', 'EX', 120, 'NX');
      return ok === 'OK';
    } catch {
      // Fall through to in-memory check on transient Redis issue
    }
  }
  const now = Date.now();
  for (const [k, exp] of usedTotpSteps) {
    if (exp <= now) usedTotpSteps.delete(k);
  }
  if (usedTotpSteps.has(key)) return false;
  usedTotpSteps.set(key, now + 120_000);
  return true;
}

async function storePendingTotpSecret(userId: string, encrypted: string): Promise<void> {
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(`rw:mfa_pending:${userId}`, encrypted, 'EX', 600);
      return;
    } catch {
      // Fall through to in-memory store
    }
  }
  pendingTotpSecrets.set(userId, { encrypted, expiresAt: Date.now() + 600_000 });
}

async function takePendingTotpSecret(userId: string): Promise<string | null> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const key = `rw:mfa_pending:${userId}`;
      const val = await redis.get(key);
      if (val) {
        await redis.del(key);
        return val;
      }
    } catch {
      // Fall through to in-memory store
    }
  }
  const entry = pendingTotpSecrets.get(userId);
  if (!entry) return null;
  pendingTotpSecrets.delete(userId);
  return entry.expiresAt > Date.now() ? entry.encrypted : null;
}

export async function loginUser(
  params: {
    email: string;
    password: string;
    totpCode?: string;
    requestId: string;
  },
  res: Response,
): Promise<{ user: UserProfileDTO; csrfToken: string }> {
  const env = getEnv();
  const normalizedEmail = params.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  // Always run Argon2 verification even when user missing to avoid timing oracle
  const dummyHash = '$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const validPassword = await verifyPassword(user?.passwordHash ?? dummyHash, params.password);

  if (!user || user.status !== 'ACTIVE' || !validPassword) {
    await recordAuditEvent({
      actorUserId: user?.id ?? null,
      actorRole: user?.role ?? null,
      action: 'AUTH_LOGIN_FAILED',
      targetType: 'USER',
      targetId: user?.id ?? null,
      outcome: 'DENIED',
      requestId: params.requestId,
    });
    throw unauthorized('Invalid email or password');
  }

  if (user.role === 'ADMIN' && (env.ADMIN_REQUIRE_MFA || user.totpEnabled)) {
    if (!user.totpEnabled || !user.totpSecretEncrypted) {
      throw forbidden('Administrator MFA enrollment required');
    }
    const secret = decryptSecret(user.totpSecretEncrypted, env.ADMIN_MFA_ENCRYPTION_KEY);
    const totpCheck = params.totpCode ? verifyTotpCodeWithStep(secret, params.totpCode) : null;
    const stepAccepted =
      totpCheck?.valid && totpCheck.step !== null
        ? await consumeTotpStep(user.id, totpCheck.step)
        : false;
    if (!stepAccepted) {
      await recordAuditEvent({
        actorUserId: user.id,
        actorRole: user.role,
        action: 'AUTH_ADMIN_MFA_FAILED',
        targetType: 'USER',
        targetId: user.id,
        outcome: 'DENIED',
        requestId: params.requestId,
      });
      throw unauthorized('Invalid email, password, or authentication code');
    }
  }

  const { csrfToken } = await createUserSession(user.id, res);
  await recordAuditEvent({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'AUTH_LOGIN_SUCCESS',
    targetType: 'USER',
    targetId: user.id,
    outcome: 'SUCCESS',
    requestId: params.requestId,
  });

  return { user: toUserDTO(user), csrfToken };
}

export async function logoutSession(
  sessionId: string,
  userId: string,
  role: UserRole,
  requestId: string,
  res: Response,
): Promise<void> {
  await prisma.session.updateMany({
    where: { id: sessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  res.clearCookie(getSessionCookieName(), { path: '/' });
  await recordAuditEvent({
    actorUserId: userId,
    actorRole: role,
    action: 'AUTH_LOGOUT',
    targetType: 'SESSION',
    targetId: sessionId,
    outcome: 'SUCCESS',
    requestId,
  });
}

export async function verifyEmailToken(rawToken: string, requestId: string): Promise<void> {
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const tokenRecord = await prisma.authToken.findUnique({ where: { tokenHash } });
  if (
    !tokenRecord ||
    tokenRecord.purpose !== 'EMAIL_VERIFY' ||
    tokenRecord.usedAt !== null ||
    tokenRecord.expiresAt <= now
  ) {
    throw unauthorized('Verification token is invalid or expired');
  }

  await prisma.$transaction(async (tx) => {
    await tx.authToken.update({
      where: { id: tokenRecord.id },
      data: { usedAt: now },
    });
    await tx.user.update({
      where: { id: tokenRecord.userId },
      data: { emailVerifiedAt: now },
    });
    await recordAuditEvent(
      {
        actorUserId: tokenRecord.userId,
        action: 'EMAIL_VERIFIED',
        targetType: 'USER',
        targetId: tokenRecord.userId,
        outcome: 'SUCCESS',
        requestId,
      },
      tx,
    );
  });
}

export async function requestPasswordReset(email: string, requestId: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user || user.status !== 'ACTIVE') {
    // Uniform response prevents email enumeration
    return;
  }

  const rawResetToken = generateOpaqueToken(32);
  await prisma.authToken.create({
    data: {
      userId: user.id,
      purpose: 'PASSWORD_RESET',
      tokenHash: sha256Hex(rawResetToken),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    },
  });

  emitDevMail({
    toEmail: normalizedEmail,
    purpose: 'PASSWORD_RESET',
    token: rawResetToken,
    createdAt: new Date().toISOString(),
  });

  await recordAuditEvent({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'PASSWORD_RESET_REQUESTED',
    targetType: 'USER',
    targetId: user.id,
    outcome: 'SUCCESS',
    requestId,
  });
}

export async function confirmPasswordReset(
  rawToken: string,
  newPassword: string,
  requestId: string,
): Promise<void> {
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const tokenRecord = await prisma.authToken.findUnique({ where: { tokenHash } });
  if (
    !tokenRecord ||
    tokenRecord.purpose !== 'PASSWORD_RESET' ||
    tokenRecord.usedAt !== null ||
    tokenRecord.expiresAt <= now
  ) {
    throw unauthorized('Password reset token is invalid or expired');
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.authToken.update({
      where: { id: tokenRecord.id },
      data: { usedAt: now },
    });
    await tx.user.update({
      where: { id: tokenRecord.userId },
      data: { passwordHash },
    });
    // Revoke all existing sessions on password reset
    await tx.session.updateMany({
      where: { userId: tokenRecord.userId, revokedAt: null },
      data: { revokedAt: now },
    });
    await recordAuditEvent(
      {
        actorUserId: tokenRecord.userId,
        action: 'PASSWORD_RESET_CONFIRMED',
        targetType: 'USER',
        targetId: tokenRecord.userId,
        outcome: 'SUCCESS',
        requestId,
      },
      tx,
    );
  });
}

export async function deleteUserAccount(
  userId: string,
  password: string,
  requestId: string,
  res: Response,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.status !== 'ACTIVE') {
    throw unauthorized('Account not active');
  }
  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    await recordAuditEvent({
      actorUserId: userId,
      actorRole: user.role,
      action: 'ACCOUNT_DELETE_DENIED',
      targetType: 'USER',
      targetId: userId,
      outcome: 'DENIED',
      requestId,
    });
    throw unauthorized('Invalid password confirmation');
  }

  await prisma.$transaction(async (tx) => {
    await recordAuditEvent(
      {
        actorUserId: userId,
        actorRole: user.role,
        action: 'ACCOUNT_DELETED',
        targetType: 'USER',
        targetId: userId,
        outcome: 'SUCCESS',
        requestId,
      },
      tx,
    );
    await tx.user.delete({ where: { id: userId } });
  });

  res.clearCookie(getSessionCookieName(), { path: '/' });
}

export async function enrollAdminTotp(userId: string): Promise<{ otpauthUri: string; secret: string }> {
  const env = getEnv();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role !== 'ADMIN') {
    throw forbidden('Admin role required');
  }
  const secret = generateBase32Secret();
  const encrypted = encryptSecret(secret, env.ADMIN_MFA_ENCRYPTION_KEY);
  // Keep any active MFA secret intact until the new authenticator code is confirmed
  await storePendingTotpSecret(userId, encrypted);
  return {
    secret,
    otpauthUri: buildOtpAuthUri(user.email, secret),
  };
}

export async function confirmAdminTotpEnrollment(
  userId: string,
  totpCode: string,
  requestId: string,
): Promise<void> {
  const env = getEnv();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role !== 'ADMIN') {
    throw forbidden('Admin MFA setup not initialized');
  }
  const encryptedSecret = (await takePendingTotpSecret(userId)) ?? user.totpSecretEncrypted;
  if (!encryptedSecret) {
    throw forbidden('Admin MFA setup not initialized');
  }
  const secret = decryptSecret(encryptedSecret, env.ADMIN_MFA_ENCRYPTION_KEY);
  const totpCheck = verifyTotpCodeWithStep(secret, totpCode);
  if (!totpCheck.valid || totpCheck.step === null || !(await consumeTotpStep(userId, totpCheck.step))) {
    // Preserve pending secret on failed code entry so user can retry within TTL
    await storePendingTotpSecret(userId, encryptedSecret);
    throw unauthorized('Invalid TOTP code');
  }
  await prisma.user.update({
    where: { id: userId },
    data: { totpSecretEncrypted: encryptedSecret, totpEnabled: true },
  });
  await recordAuditEvent({
    actorUserId: userId,
    actorRole: user.role,
    action: 'ADMIN_MFA_ENABLED',
    targetType: 'USER',
    targetId: userId,
    outcome: 'SUCCESS',
    requestId,
  });
}
