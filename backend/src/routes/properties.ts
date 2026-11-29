import { Router } from 'express';
import { prisma } from '../lib/db';
import { requireAuth, requireVerifiedEmail } from '../middleware/auth';
import { csrfProtection } from '../middleware/csrf';
import { buildRateLimiters } from '../middleware/rateLimit';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import {
  getPublicPropertiesByIds,
  getPublicPropertyById,
  listPublicProperties,
} from '../repositories/property';
import {
  createUserReview,
  listApprovedReviewsForProperty,
} from '../repositories/review';
import { recordAuditEvent } from '../repositories/audit';
import {
  createReviewSchema,
  propertyCompareQuerySchema,
  propertyListQuerySchema,
  uuidParamSchema,
} from '../schemas/property';
import { refreshPropertyReviewSummary } from '../services/property-summary';
import { rankProperties } from '../services/ranking';
import { badRequest, notFound } from '../utils/errors';

export function createPropertiesRouter(): Router {
  const router = Router();
  const limiters = buildRateLimiters();

  router.get(
    '/',
    limiters.publicRead,
    validateQuery(propertyListQuerySchema),
    async (_req, res, next) => {
      try {
        const q = res.locals.validatedQuery as ReturnType<typeof propertyListQuerySchema.parse>;
        const result = await listPublicProperties({
          q: q.q,
          neighborhood: q.neighborhood,
          propertyType: q.propertyType,
          furnishing: q.furnishing,
          minBedrooms: q.minBedrooms,
          minBathrooms: q.minBathrooms,
          maxMonthlyRentMinor:
            q.maxMonthlyRent !== undefined ? q.maxMonthlyRent * 100 : undefined,
          maxTotalMonthlyCostMinor:
            q.maxTotalMonthlyCost !== undefined ? q.maxTotalMonthlyCost * 100 : undefined,
          petsAllowed: q.petsAllowed,
          amenities: q.amenities,
          status: q.status,
          sort: q.sort,
          page: q.page,
          limit: q.limit,
        });

        res.status(200).json({
          data: result.items,
          meta: {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
            listingNotice:
              'Property information is provided for illustrative purposes. Confirm pricing, availability and rental conditions directly with the property provider.',
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/compare',
    limiters.publicRead,
    validateQuery(propertyCompareQuerySchema),
    async (_req, res, next) => {
      try {
        const q = res.locals.validatedQuery as ReturnType<typeof propertyCompareQuerySchema.parse>;
        const properties = await getPublicPropertiesByIds(q.ids);
        if (properties.length < 2) {
          throw notFound('At least 2 authorized published properties are required for comparison');
        }

        const currencies = new Set(properties.map((p) => p.currency));
        if (currencies.size > 1) {
          throw badRequest('Cannot compare properties with different currencies without conversion');
        }

        const rankings = rankProperties(
          properties.map((p) => ({
            id: p.id,
            neighborhood: p.neighborhood,
            areaSqft: p.areaSqft,
            furnishing: p.furnishing,
            amenities: p.amenities,
            estimatedTransitDistanceM: p.estimatedTransitDistanceM,
            currency: p.currency,
            monthlyRent: p.costs.monthlyRent,
            serviceCharge: p.costs.serviceCharge,
            estimatedMonthlyUtilities: p.costs.estimatedMonthlyUtilities,
            securityDeposit: p.costs.securityDeposit,
            oneTimeFee: p.costs.oneTimeFee,
            approvedReviewCount: p.reviewStats.approvedCount,
            approvedAverageRating: p.reviewStats.averageRating,
          })),
          {
            neighborhood: q.neighborhood,
            maxTotalMonthlyCostMinor:
              q.maxTotalMonthlyCost !== undefined ? q.maxTotalMonthlyCost * 100 : undefined,
            targetAreaSqft: q.targetAreaSqft,
            preferredFurnishing: q.preferredFurnishing,
            optionalAmenities: q.optionalAmenities,
          },
        );

        res.status(200).json({
          data: {
            properties,
            rankings,
          },
          meta: {
            count: properties.length,
            scoringNote:
              'Preference match scores reflect weighted objective property criteria only, not ML predictions or safety guarantees.',
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:id',
    limiters.publicRead,
    validateParams(uuidParamSchema),
    async (_req, res, next) => {
      try {
        const { id } = res.locals.validatedParams as { id: string };
        const property = await getPublicPropertyById(id);
        if (!property) {
          throw notFound('Property not found');
        }
        res.status(200).json({ data: property });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:id/reviews',
    limiters.publicRead,
    validateParams(uuidParamSchema),
    async (_req, res, next) => {
      try {
        const { id } = res.locals.validatedParams as { id: string };
        const result = await listApprovedReviewsForProperty(id);
        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:id/reviews',
    requireAuth,
    requireVerifiedEmail,
    csrfProtection,
    validateParams(uuidParamSchema),
    validateBody(createReviewSchema),
    async (req, res, next) => {
      try {
        const { id } = res.locals.validatedParams as { id: string };
        const created = await createUserReview({
          propertyId: id,
          authorUserId: req.auth!.userId,
          displayName: req.auth!.displayName,
          rating: req.body.rating,
          aspect: req.body.aspect,
          content: req.body.content,
        });
        await recordAuditEvent({
          actorUserId: req.auth!.userId,
          actorRole: req.auth!.role,
          action: 'REVIEW_SUBMITTED',
          targetType: 'PROPERTY',
          targetId: id,
          outcome: 'SUCCESS',
          requestId: req.requestId ?? 'unknown',
          metadata: { reviewId: created.id },
        });
        res.status(201).json({ data: created });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/:id/summary',
    limiters.publicRead,
    validateParams(uuidParamSchema),
    async (_req, res, next) => {
      try {
        const { id } = res.locals.validatedParams as { id: string };
        const prop = await getPublicPropertyById(id);
        if (!prop) {
          throw notFound('Property not found');
        }

        const cached = await prisma.reviewSummary.findUnique({
          where: { propertyId: id },
        });

        if (!cached || cached.expiresAt <= new Date()) {
          res.status(200).json({
            data: {
              propertyId: id,
              status: prop.reviewStats.approvedCount === 0 ? 'NO_REVIEWS' : 'PENDING',
              approvedReviewCount: prop.reviewStats.approvedCount,
              summary: null,
            },
          });
          return;
        }

        res.status(200).json({
          data: {
            propertyId: id,
            status: 'READY',
            approvedReviewCount: cached.reviewCount,
            summary: {
              overview: cached.overview,
              pros: cached.pros,
              cons: cached.cons,
              evidenceReviewIds: cached.evidenceReviewIds,
              reviewCount: cached.reviewCount,
              averageRating: Number((cached.averageRatingX100 / 100).toFixed(2)),
              lowSampleNotice: cached.reviewCount < 3,
              generatedAt: cached.generatedAt.toISOString(),
              expiresAt: cached.expiresAt.toISOString(),
              modelVersion: cached.modelVersion,
              promptVersion: cached.promptVersion,
            },
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/:id/summary/refresh',
    requireAuth,
    limiters.summaryRefresh,
    csrfProtection,
    validateParams(uuidParamSchema),
    async (req, res, next) => {
      const ac = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) ac.abort();
      });
      try {
        const { id } = res.locals.validatedParams as { id: string };
        const result = await refreshPropertyReviewSummary(id, undefined, ac.signal);
        res.status(200).json({ data: result });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
