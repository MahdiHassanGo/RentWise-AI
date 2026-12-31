import { Router } from 'express';
import { createSession } from 'better-sse';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/db';
import { runRentWiseChatGraph } from '../llm/graph';
import { requireAuth } from '../middleware/auth';
import { csrfProtection } from '../middleware/csrf';
import { buildRateLimiters, getRedisClient } from '../middleware/rateLimit';
import { validateBody, validateParams } from '../middleware/validate';
import { recordAuditEvent } from '../repositories/audit';
import {
  createOwnerChatSession,
  deleteOwnerChatSession,
  getOwnerChatSessionOrThrow,
  listOwnerChatMessages,
  listOwnerChatSessions,
} from '../repositories/chat';
import { uuidParamSchema } from '../schemas/property';
import { badRequest, conflict, rateLimited } from '../utils/errors';

const createSessionSchema = z
  .object({
    title: z.string().trim().min(1).max(120).default('Rental decision chat'),
  })
  .strict();

const sendMessageSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(1, 'Message cannot be empty')
      .max(2000, 'Message exceeds 2000 characters'),
    contextPropertyIds: z.array(z.string().uuid()).max(4).optional(),
  })
  .strict();

const activeStreamsByUser = new Map<string, number>();

async function acquireStreamSlot(userId: string): Promise<'redis' | 'memory'> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const key = `rw:streams:${userId}`;
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, 90);
      }
      if (count > 2) {
        await redis.decr(key);
        throw rateLimited('Maximum 2 concurrent chat streams allowed per user');
      }
      return 'redis';
    } catch (err) {
      if (err instanceof Error && err.name === 'AppError') throw err;
    }
  }
  const currentActive = activeStreamsByUser.get(userId) ?? 0;
  if (currentActive >= 2) {
    throw rateLimited('Maximum 2 concurrent chat streams allowed per user');
  }
  activeStreamsByUser.set(userId, currentActive + 1);
  return 'memory';
}

async function releaseStreamSlot(userId: string, mode: 'redis' | 'memory'): Promise<void> {
  if (mode === 'redis') {
    const redis = getRedisClient();
    if (redis) {
      try {
        const key = `rw:streams:${userId}`;
        const nextVal = await redis.decr(key);
        if (nextVal <= 0) await redis.del(key);
        return;
      } catch {
        // Ignore cleanup failure; 90s TTL bounds lock lifetime
      }
    }
  }
  const prev = activeStreamsByUser.get(userId) ?? 1;
  if (prev <= 1) {
    activeStreamsByUser.delete(userId);
  } else {
    activeStreamsByUser.set(userId, prev - 1);
  }
}

export function createChatRouter(): Router {
  const router = Router();
  const limiters = buildRateLimiters();

  router.use(requireAuth);

  router.get('/sessions', async (req, res, next) => {
    try {
      const sessions = await listOwnerChatSessions(req.auth!.userId);
      res.status(200).json({ data: sessions });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/sessions',
    csrfProtection,
    validateBody(createSessionSchema),
    async (req, res, next) => {
      try {
        const session = await createOwnerChatSession(req.auth!.userId, req.body.title);
        res.status(201).json({ data: session });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/sessions/:id', validateParams(uuidParamSchema), async (req, res, next) => {
    try {
      const { id } = res.locals.validatedParams as { id: string };
      const session = await getOwnerChatSessionOrThrow(id, req.auth!.userId);
      res.status(200).json({ data: session });
    } catch (err) {
      next(err);
    }
  });

  router.delete(
    '/sessions/:id',
    csrfProtection,
    validateParams(uuidParamSchema),
    async (req, res, next) => {
      try {
        const { id } = res.locals.validatedParams as { id: string };
        await deleteOwnerChatSession(id, req.auth!.userId);
        res.status(200).json({ data: { deleted: true } });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/sessions/:id/messages',
    validateParams(uuidParamSchema),
    async (req, res, next) => {
      try {
        const { id } = res.locals.validatedParams as { id: string };
        const messages = await listOwnerChatMessages(id, req.auth!.userId);
        res.status(200).json({ data: messages });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/sessions/:id/messages',
    limiters.chatPerUser,
    csrfProtection,
    validateParams(uuidParamSchema),
    validateBody(sendMessageSchema),
    async (req, res, next) => {
      const userId = req.auth!.userId;
      const { id: sessionId } = res.locals.validatedParams as { id: string };
      const requestId = req.requestId ?? 'unknown';

      const idempotencyKey = req.header('idempotency-key');
      if (!idempotencyKey || !z.string().uuid().safeParse(idempotencyKey).success) {
        next(badRequest('Idempotency-Key header with valid UUID is required'));
        return;
      }

      let slotMode: 'redis' | 'memory';
      try {
        slotMode = await acquireStreamSlot(userId);
      } catch (err) {
        next(err);
        return;
      }
      const abortController = new AbortController();
      let disconnected = false;
      res.on('close', () => {
        if (!res.writableEnded) {
          disconnected = true;
          abortController.abort();
        }
      });

      let claimedAssistantId: string | null = null;

      try {
        await getOwnerChatSessionOrThrow(sessionId, userId);

        // Fetch LATEST 20 completed messages in chronological order before claiming current turn
        const latestHistoryDesc = await prisma.chatMessage.findMany({
          where: { sessionId, status: 'COMPLETED' },
          orderBy: [{ createdAt: 'desc' }, { role: 'desc' }, { id: 'desc' }],
          take: 20,
          select: { role: true, content: true },
        });
        const chronologicalHistory = latestHistoryDesc.reverse();

        // Atomic idempotency claim using unique (sessionId, idempotencyKey)
        const existingAssistant = await prisma.chatMessage.findFirst({
          where: {
            sessionId,
            idempotencyKey: `assistant:${idempotencyKey}`,
          },
        });

        let isReplay = false;
        let replayMessage = existingAssistant;
        if (existingAssistant) {
          if (existingAssistant.status === 'PROCESSING') {
            throw conflict('A request with this Idempotency-Key is already in progress');
          }
          if (existingAssistant.status === 'COMPLETED') {
            isReplay = true;
          } else {
            // Prior attempt failed or was cancelled: allow explicit manual retry by resetting claim atomically
            const resetRes = await prisma.chatMessage.updateMany({
              where: {
                id: existingAssistant.id,
                status: { in: ['FAILED', 'CANCELLED'] },
              },
              data: { status: 'PROCESSING', content: '', requestId },
            });
            if (resetRes.count === 0) {
              throw conflict('Unable to acquire retry lock for this Idempotency-Key');
            }
            claimedAssistantId = existingAssistant.id;
          }
        } else {
          try {
            const claimed = await prisma.$transaction(async (tx) => {
              await tx.chatMessage.create({
                data: {
                  sessionId,
                  role: 'USER',
                  content: req.body.message,
                  requestId,
                  idempotencyKey: `user:${idempotencyKey}`,
                  status: 'COMPLETED',
                },
              });
              return tx.chatMessage.create({
                data: {
                  sessionId,
                  role: 'ASSISTANT',
                  content: '',
                  requestId,
                  idempotencyKey: `assistant:${idempotencyKey}`,
                  status: 'PROCESSING',
                },
              });
            });
            claimedAssistantId = claimed.id;
          } catch (err) {
            if (
              typeof err === 'object' &&
              err !== null &&
              'code' in err &&
              (err as { code?: unknown }).code === 'P2002'
            ) {
              const winner = await prisma.chatMessage.findFirst({
                where: { sessionId, idempotencyKey: `assistant:${idempotencyKey}` },
              });
              if (winner?.status === 'COMPLETED') {
                isReplay = true;
                replayMessage = winner;
              } else {
                throw conflict('Duplicate concurrent request with same Idempotency-Key is in progress');
              }
            } else {
              throw err;
            }
          }
        }

        if (isReplay && replayMessage) {
          res.setHeader('Cache-Control', 'no-store, no-transform');
          res.setHeader('X-Accel-Buffering', 'no');
          const sse = await createSession(req, res);
          const meta = (replayMessage.metadata as Record<string, unknown> | null) ?? {};
          sse.push(
            { index: 0, payload: { bufferedStreaming: true, idempotentReplay: true, ...meta } },
            'meta',
          );
          sse.push({ index: 1, payload: { sources: replayMessage.citations ?? [] } }, 'sources');
          sse.push({ index: 2, payload: { chunk: replayMessage.content } }, 'text');
          sse.push({ index: 3, payload: { messageId: replayMessage.id } }, 'done');
          res.end();
          return;
        }

        // Run graph & verification BEFORE committing response (return safe 503 if live provider unavailable)
        const graphResult = await runRentWiseChatGraph({
          userId,
          question: req.body.message,
          history: chronologicalHistory
            .filter((m) => m.role === 'USER' || m.role === 'ASSISTANT')
            .map((m) => ({
              role: m.role as 'USER' | 'ASSISTANT',
              content: m.content.slice(0, 800),
            })),
          contextPropertyIds: req.body.contextPropertyIds,
          signal: abortController.signal,
        });

        if (disconnected || abortController.signal.aborted) {
          if (claimedAssistantId) {
            await prisma.chatMessage.updateMany({
              where: { id: claimedAssistantId, status: 'PROCESSING' },
              data: { status: 'CANCELLED', content: 'Generation cancelled by user.' },
            });
          }
          return;
        }

        const metaPayload = {
          bufferedStreaming: true,
          contextPropertyIds: req.body.contextPropertyIds ?? [],
          aiMode: graphResult.isMock ? 'mock' : 'live',
          provider: graphResult.providerName,
          modelVersion: graphResult.modelVersion,
          usedWebFallback: graphResult.usedWebFallback,
          uncertainty: graphResult.verified.uncertainty,
          noMatch: graphResult.verified.noMatch,
          verifierRepaired: graphResult.verified.verifierRepaired,
          verifierFallbackUsed: graphResult.verified.verifierFallbackUsed,
          recommendedPropertyIds: graphResult.verified.recommendations.map((r) => r.propertyId),
          recommendedCards: graphResult.recommendedCards,
        };

        await prisma.$transaction(async (tx) => {
          await tx.chatMessage.update({
            where: { id: claimedAssistantId! },
            data: {
              content: graphResult.verified.answerMarkdown,
              citations: graphResult.verified.citations as unknown as Prisma.InputJsonValue,
              metadata: metaPayload as unknown as Prisma.InputJsonValue,
              status: 'COMPLETED',
            },
          });
          await tx.chatSession.update({
            where: { id: sessionId },
            data: { updatedAt: new Date() },
          });
        });

        res.setHeader('Cache-Control', 'no-store, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        const sse = await createSession(req, res);
        let eventIndex = 0;
        const emit = (event: 'meta' | 'sources' | 'text' | 'done' | 'error', payload: unknown) => {
          if (disconnected) return;
          sse.push({ index: eventIndex++, payload }, event);
        };

        emit('meta', metaPayload);
        emit('sources', { sources: graphResult.verified.citations });

        const fullText = graphResult.verified.answerMarkdown;
        const chunkSize = 120;
        for (let i = 0; i < fullText.length; i += chunkSize) {
          if (disconnected) break;
          emit('text', { chunk: fullText.slice(i, i + chunkSize) });
        }

        emit('done', { messageId: claimedAssistantId });
        res.end();
      } catch (err) {
        if (claimedAssistantId) {
          await prisma.chatMessage
            .updateMany({
              where: { id: claimedAssistantId, status: 'PROCESSING' },
              data: {
                status: abortController.signal.aborted ? 'CANCELLED' : 'FAILED',
                content: 'Unable to complete response.',
              },
            })
            .catch(() => undefined);
        }

        if (!res.headersSent) {
          next(err);
          return;
        }
        await recordAuditEvent({
          actorUserId: userId,
          actorRole: req.auth!.role,
          action: 'CHAT_STREAM_ERROR',
          targetType: 'CHAT_SESSION',
          targetId: sessionId,
          outcome: 'FAILURE',
          requestId,
        });
        const safePayload = JSON.stringify({
          index: 9999,
          payload: { message: 'Unable to complete response; please retry.' },
        });
        res.write(`event: error\ndata: ${safePayload}\n\n`);
        res.end();
      } finally {
        await releaseStreamSlot(userId, slotMode);
      }
    },
  );

  return router;
}
