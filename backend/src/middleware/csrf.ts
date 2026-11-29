import type { NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env';
import { constantTimeEqualHex, generateOpaqueToken, hmacSha256Hex, sha256Hex } from '../utils/crypto';
import { forbidden } from '../utils/errors';
import { getPreAuthCsrfCookieName } from './auth';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function issuePreAuthCsrfCookie(res: Response): string {
  const env = getEnv();
  const rawToken = generateOpaqueToken(32);
  const signedHash = hmacSha256Hex(env.CSRF_SECRET, rawToken);
  res.cookie(getPreAuthCsrfCookieName(), signedHash, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: 2 * 60 * 60 * 1000,
  });
  return rawToken;
}

export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const env = getEnv();
  const origin = req.header('origin');
  const referer = req.header('referer');

  // Verify Origin or Referer matches explicit allowlist when supplied by browser
  if (origin) {
    if (!env.allowedOrigins.includes(origin)) {
      next(forbidden('CSRF origin check failed'));
      return;
    }
  } else if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!env.allowedOrigins.includes(refOrigin)) {
        next(forbidden('CSRF referer check failed'));
        return;
      }
    } catch {
      next(forbidden('Invalid referer header'));
      return;
    }
  }

  const headerToken = req.header('x-csrf-token');
  if (!headerToken || typeof headerToken !== 'string' || headerToken.length < 16) {
    next(forbidden('Missing or invalid X-CSRF-Token header'));
    return;
  }

  if (req.auth) {
    const expectedHash = req.auth.csrfTokenHash;
    const providedHash = sha256Hex(headerToken);
    if (!constantTimeEqualHex(expectedHash, providedHash)) {
      next(forbidden('CSRF token mismatch'));
      return;
    }
    next();
    return;
  }

  // Pre-auth CSRF verification (for login, register, password-reset)
  const preCookieHash = req.cookies?.[getPreAuthCsrfCookieName()] as string | undefined;
  if (!preCookieHash || typeof preCookieHash !== 'string') {
    next(forbidden('Missing pre-auth CSRF cookie; fetch /api/v1/auth/csrf first'));
    return;
  }
  const expectedPreHash = hmacSha256Hex(env.CSRF_SECRET, headerToken);
  if (!constantTimeEqualHex(preCookieHash, expectedPreHash)) {
    next(forbidden('Pre-auth CSRF token mismatch'));
    return;
  }
  next();
}
