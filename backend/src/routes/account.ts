import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { csrfProtection } from '../middleware/csrf';
import { validateBody } from '../middleware/validate';
import { deleteAccountSchema } from '../schemas/auth';
import { deleteUserAccount } from '../services/auth';

export function createAccountRouter(): Router {
  const router = Router();

  router.delete(
    '/',
    requireAuth,
    csrfProtection,
    validateBody(deleteAccountSchema),
    async (req, res, next) => {
      try {
        await deleteUserAccount(
          req.auth!.userId,
          req.body.password,
          req.requestId ?? 'unknown',
          res,
        );
        res.status(200).json({ data: { deleted: true } });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
