import { Router } from 'express';
import { prisma } from '../lib/db';
import { getLatestDevMail } from '../lib/mailSink';
import { requireAuth } from '../middleware/auth';
import { csrfProtection, issuePreAuthCsrfCookie } from '../middleware/csrf';
import { buildRateLimiters } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import {
  loginSchema,
  mfaVerifySchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  registerSchema,
  verifyEmailSchema,
} from '../schemas/auth';
import {
  confirmAdminTotpEnrollment,
  confirmPasswordReset,
  createUserSession,
  enrollAdminTotp,
  loginUser,
  logoutSession,
  registerUser,
  requestPasswordReset,
  verifyEmailToken,
} from '../services/auth';
import { generateOpaqueToken, sha256Hex } from '../utils/crypto';

export function createAuthRouter(): Router {
  const router = Router();
  const limiters = buildRateLimiters();

  router.get('/csrf', async (req, res, next) => {
    try {
      if (req.auth) {
        const freshCsrf = generateOpaqueToken(32);
        await prisma.session.update({
          where: { id: req.auth.sessionId },
          data: { csrfTokenHash: sha256Hex(freshCsrf) },
        });
        res.status(200).json({ data: { csrfToken: freshCsrf } });
        return;
      }
      const csrfToken = issuePreAuthCsrfCookie(res);
      res.status(200).json({ data: { csrfToken } });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const u = req.auth!;
      res.status(200).json({
        data: {
          user: {
            id: u.userId,
            email: u.email,
            displayName: u.displayName,
            role: u.role,
            emailVerified: u.emailVerifiedAt !== null,
            totpEnabled: u.totpEnabled,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/register',
    limiters.authRecovery,
    csrfProtection,
    validateBody(registerSchema),
    async (req, res, next) => {
      try {
        const result = await registerUser({
          email: req.body.email,
          password: req.body.password,
          displayName: req.body.displayName,
          requestId: req.requestId ?? 'unknown',
        });
        const { csrfToken } = await createUserSession(result.user.id, res);
        const devToken =
          process.env.NODE_ENV !== 'production'
            ? getLatestDevMail(result.user.email, 'EMAIL_VERIFY')?.token
            : undefined;
        res.status(201).json({
          data: {
            user: result.user,
            csrfToken,
            ...(process.env.NODE_ENV === 'test' && devToken ? { devVerifyToken: devToken } : {}),
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/login',
    limiters.loginAccountIp,
    csrfProtection,
    validateBody(loginSchema),
    async (req, res, next) => {
      try {
        const result = await loginUser(
          {
            email: req.body.email,
            password: req.body.password,
            totpCode: req.body.totpCode,
            requestId: req.requestId ?? 'unknown',
          },
          res,
        );
        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/logout', requireAuth, csrfProtection, async (req, res, next) => {
    try {
      await logoutSession(
        req.auth!.sessionId,
        req.auth!.userId,
        req.auth!.role,
        req.requestId ?? 'unknown',
        res,
      );
      res.status(200).json({ data: { loggedOut: true } });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/verify-email',
    limiters.authRecovery,
    csrfProtection,
    validateBody(verifyEmailSchema),
    async (req, res, next) => {
      try {
        await verifyEmailToken(req.body.token, req.requestId ?? 'unknown');
        res.status(200).json({ data: { verified: true } });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/password-reset/request',
    limiters.authRecovery,
    csrfProtection,
    validateBody(passwordResetRequestSchema),
    async (req, res, next) => {
      try {
        await requestPasswordReset(req.body.email, req.requestId ?? 'unknown');
        res.status(200).json({
          data: {
            message: 'If an active account matches that email, reset instructions were sent.',
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/password-reset/confirm',
    limiters.authRecovery,
    csrfProtection,
    validateBody(passwordResetConfirmSchema),
    async (req, res, next) => {
      try {
        await confirmPasswordReset(
          req.body.token,
          req.body.newPassword,
          req.requestId ?? 'unknown',
        );
        res.status(200).json({ data: { reset: true } });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/mfa/enroll', requireAuth, csrfProtection, async (req, res, next) => {
    try {
      const setup = await enrollAdminTotp(req.auth!.userId);
      res.status(200).json({ data: setup });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/mfa/confirm',
    requireAuth,
    csrfProtection,
    validateBody(mfaVerifySchema),
    async (req, res, next) => {
      try {
        await confirmAdminTotpEnrollment(
          req.auth!.userId,
          req.body.totpCode,
          req.requestId ?? 'unknown',
        );
        res.status(200).json({ data: { totpEnabled: true } });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
