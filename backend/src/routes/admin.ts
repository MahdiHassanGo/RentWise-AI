import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/db';
import { logger } from '../lib/logger';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { csrfProtection } from '../middleware/csrf';
import { validateBody, validateParams, validateQuery } from '../middleware/validate';
import { listAuditEvents, recordAuditEvent } from '../repositories/audit';
import {
  adminCreatePropertyWithOutbox,
  adminUpdatePropertyWithOutbox,
} from '../repositories/property';
import { moderateReviewAndInvalidateSummary } from '../repositories/review';
import {
  adminCreatePropertySchema,
  adminModerationSchema,
  adminUpdatePropertySchema,
  uuidParamSchema,
} from '../schemas/property';
import { computePropertyCosts } from '../services/cost';
import { processPendingIndexJobs } from '../services/index-worker';
import { notFound } from '../utils/errors';

const paginationQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(500).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  })
  .strict();

export function createAdminRouter(): Router {
  const router = Router();

  router.use(requireAuth, requireAdmin);

  router.get('/properties', validateQuery(paginationQuerySchema), async (_req, res, next) => {
    try {
      const { page, limit } = res.locals.validatedQuery as { page: number; limit: number };
      const [items, total] = await Promise.all([
        prisma.property.findMany({
          orderBy: { updatedAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.property.count(),
      ]);

      res.status(200).json({
        data: items.map((p) => ({
          id: p.id,
          slug: p.slug,
          title: p.title,
          neighborhood: p.neighborhood,
          status: p.status,
          version: p.version,
          isSynthetic: p.isSynthetic,
          updatedAt: p.updatedAt.toISOString(),
          costs: computePropertyCosts(p),
        })),
        meta: { page, limit, total },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/properties',
    csrfProtection,
    validateBody(adminCreatePropertySchema),
    async (req, res, next) => {
      try {
        const b = req.body as z.infer<typeof adminCreatePropertySchema>;
        const created = await adminCreatePropertyWithOutbox({
          slug: b.slug,
          title: b.title,
          city: b.city,
          country: b.country,
          neighborhood: b.neighborhood,
          currency: b.currency,
          propertyType: b.propertyType,
          bedrooms: b.bedrooms,
          bathrooms: b.bathrooms,
          areaSqft: b.areaSqft,
          monthlyRent: b.monthlyRentMajor * 100,
          serviceCharge: b.serviceChargeMajor !== null ? b.serviceChargeMajor * 100 : null,
          estimatedMonthlyUtilities:
            b.estimatedMonthlyUtilitiesMajor !== null
              ? b.estimatedMonthlyUtilitiesMajor * 100
              : null,
          securityDeposit:
            b.securityDepositMajor !== null ? b.securityDepositMajor * 100 : null,
          oneTimeFee: b.oneTimeFeeMajor !== null ? b.oneTimeFeeMajor * 100 : null,
          minimumLeaseMonths: b.minimumLeaseMonths,
          furnishing: b.furnishing,
          amenities: b.amenities,
          petsAllowed: b.petsAllowed,
          estimatedTransitDistanceM: b.estimatedTransitDistanceM,
          estimatedNoiseLevel: b.estimatedNoiseLevel,
          status: b.status,
          availableFrom: b.availableFrom ? new Date(b.availableFrom) : null,
          description: b.description,
          imageUrls: b.imageUrls,
          sourceType: 'VERIFIED_PARTNER',
          isSynthetic: false,
          publishedAt: b.status === 'AVAILABLE' || b.status === 'UNAVAILABLE' ? new Date() : null,
        });

        await processPendingIndexJobs().catch((err) =>
          logger.warn({ err, propertyId: created.id }, 'Deferred vector index sync after create'),
        );

        await recordAuditEvent({
          actorUserId: req.auth!.userId,
          actorRole: req.auth!.role,
          action: 'ADMIN_PROPERTY_CREATED',
          targetType: 'PROPERTY',
          targetId: created.id,
          outcome: 'SUCCESS',
          requestId: req.requestId ?? 'unknown',
          metadata: { status: created.status, version: created.version },
        });

        res.status(201).json({
          data: {
            id: created.id,
            slug: created.slug,
            status: created.status,
            version: created.version,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    '/properties/:id',
    csrfProtection,
    validateParams(uuidParamSchema),
    validateBody(adminUpdatePropertySchema),
    async (req, res, next) => {
      try {
        const { id } = res.locals.validatedParams as { id: string };
        const b = req.body as z.infer<typeof adminUpdatePropertySchema>;

        const updated = await adminUpdatePropertyWithOutbox(id, {
          ...(b.title !== undefined ? { title: b.title } : {}),
          ...(b.neighborhood !== undefined ? { neighborhood: b.neighborhood } : {}),
          ...(b.bedrooms !== undefined ? { bedrooms: b.bedrooms } : {}),
          ...(b.bathrooms !== undefined ? { bathrooms: b.bathrooms } : {}),
          ...(b.areaSqft !== undefined ? { areaSqft: b.areaSqft } : {}),
          ...(b.monthlyRentMajor !== undefined ? { monthlyRent: b.monthlyRentMajor * 100 } : {}),
          ...(b.serviceChargeMajor !== undefined
            ? {
                serviceCharge:
                  b.serviceChargeMajor !== null ? b.serviceChargeMajor * 100 : null,
              }
            : {}),
          ...(b.estimatedMonthlyUtilitiesMajor !== undefined
            ? {
                estimatedMonthlyUtilities:
                  b.estimatedMonthlyUtilitiesMajor !== null
                    ? b.estimatedMonthlyUtilitiesMajor * 100
                    : null,
              }
            : {}),
          ...(b.securityDepositMajor !== undefined
            ? {
                securityDeposit:
                  b.securityDepositMajor !== null ? b.securityDepositMajor * 100 : null,
              }
            : {}),
          ...(b.oneTimeFeeMajor !== undefined
            ? { oneTimeFee: b.oneTimeFeeMajor !== null ? b.oneTimeFeeMajor * 100 : null }
            : {}),
          ...(b.status !== undefined
            ? {
                status: b.status,
                publishedAt:
                  b.status === 'AVAILABLE' || b.status === 'UNAVAILABLE' ? new Date() : undefined,
              }
            : {}),
          ...(b.description !== undefined ? { description: b.description } : {}),
          ...(b.petsAllowed !== undefined ? { petsAllowed: b.petsAllowed } : {}),
          ...(b.amenities !== undefined ? { amenities: b.amenities } : {}),
        });

        if (!updated) {
          throw notFound('Property not found');
        }

        await processPendingIndexJobs().catch((err) =>
          logger.warn({ err, propertyId: updated.id }, 'Deferred vector index sync after update'),
        );

        await recordAuditEvent({
          actorUserId: req.auth!.userId,
          actorRole: req.auth!.role,
          action: 'ADMIN_PROPERTY_UPDATED',
          targetType: 'PROPERTY',
          targetId: updated.id,
          outcome: 'SUCCESS',
          requestId: req.requestId ?? 'unknown',
          metadata: { status: updated.status, version: updated.version },
        });

        res.status(200).json({
          data: {
            id: updated.id,
            status: updated.status,
            version: updated.version,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/reviews', validateQuery(paginationQuerySchema), async (_req, res, next) => {
    try {
      const { page, limit, status } = res.locals.validatedQuery as {
        page: number;
        limit: number;
        status?: 'PENDING' | 'APPROVED' | 'REJECTED';
      };
      const where = status ? { moderationStatus: status } : {};
      const [items, total] = await Promise.all([
        prisma.review.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          select: {
            id: true,
            propertyId: true,
            displayName: true,
            rating: true,
            aspect: true,
            content: true,
            moderationStatus: true,
            isSynthetic: true,
            createdAt: true,
          },
        }),
        prisma.review.count({ where }),
      ]);
      res.status(200).json({ data: items, meta: { page, limit, total } });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/reviews/:id/moderation',
    csrfProtection,
    validateParams(uuidParamSchema),
    validateBody(adminModerationSchema),
    async (req, res, next) => {
      try {
        const { id } = res.locals.validatedParams as { id: string };
        const updated = await moderateReviewAndInvalidateSummary(id, req.body.decision);

        await recordAuditEvent({
          actorUserId: req.auth!.userId,
          actorRole: req.auth!.role,
          action: 'ADMIN_REVIEW_MODERATED',
          targetType: 'REVIEW',
          targetId: id,
          outcome: 'SUCCESS',
          requestId: req.requestId ?? 'unknown',
          metadata: { decision: req.body.decision, propertyId: updated.propertyId },
        });

        res.status(200).json({ data: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/index-jobs', validateQuery(paginationQuerySchema), async (_req, res, next) => {
    try {
      const { page, limit } = res.locals.validatedQuery as { page: number; limit: number };
      const [items, total] = await Promise.all([
        prisma.indexJob.findMany({
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.indexJob.count(),
      ]);
      res.status(200).json({ data: items, meta: { page, limit, total } });
    } catch (err) {
      next(err);
    }
  });

  router.post('/index-jobs/retry', csrfProtection, async (req, res, next) => {
    try {
      const updated = await prisma.indexJob.updateMany({
        where: { status: 'FAILED' },
        data: { status: 'PENDING', nextRetryAt: new Date() },
      });
      const workerResult = await processPendingIndexJobs();
      await recordAuditEvent({
        actorUserId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ADMIN_INDEX_JOBS_RETRY',
        targetType: 'INDEX_JOB',
        outcome: 'SUCCESS',
        requestId: req.requestId ?? 'unknown',
        metadata: {
          resetCount: updated.count,
          processedJobs: workerResult.processedJobs,
          indexedDocCount: workerResult.indexedDocCount,
        },
      });
      res.status(200).json({
        data: {
          retriedCount: updated.count,
          processedJobs: workerResult.processedJobs,
          indexedDocCount: workerResult.indexedDocCount,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/audit', validateQuery(paginationQuerySchema), async (_req, res, next) => {
    try {
      const { page, limit } = res.locals.validatedQuery as { page: number; limit: number };
      const result = await listAuditEvents(page, limit);
      res.status(200).json({ data: result.items, meta: { page, limit, total: result.total } });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
