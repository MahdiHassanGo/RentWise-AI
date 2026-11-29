import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { csrfProtection } from '../middleware/csrf';
import { validateBody, validateParams } from '../middleware/validate';
import {
  addUserFavorite,
  listUserFavorites,
  removeUserFavorite,
} from '../repositories/favorite';
import { favoriteBodySchema, propertyIdParamSchema } from '../schemas/property';

export function createFavoritesRouter(): Router {
  const router = Router();

  router.get('/', requireAuth, async (req, res, next) => {
    try {
      const items = await listUserFavorites(req.auth!.userId);
      res.status(200).json({ data: items });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireAuth,
    csrfProtection,
    validateBody(favoriteBodySchema),
    async (req, res, next) => {
      try {
        await addUserFavorite(req.auth!.userId, req.body.propertyId);
        res.status(201).json({ data: { favorited: true, propertyId: req.body.propertyId } });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete(
    '/:propertyId',
    requireAuth,
    csrfProtection,
    validateParams(propertyIdParamSchema),
    async (req, res, next) => {
      try {
        const { propertyId } = res.locals.validatedParams as { propertyId: string };
        await removeUserFavorite(req.auth!.userId, propertyId);
        res.status(200).json({ data: { removed: true, propertyId } });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
