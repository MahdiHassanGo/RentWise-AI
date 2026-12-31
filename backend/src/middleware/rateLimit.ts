import type { Request, Response } from 'express';
import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import Redis from 'ioredis';
import { RedisStore } from 'rate-limit-redis';
import { getEnv } from '../config/env';
import { logger } from '../lib/logger';
import { recordAuditEvent } from '../repositories/audit';

let redisClient: Redis | null = null;

export function getRedisClient(): Redis | null {
  const env = getEnv();
  if (env.NODE_ENV === 'test' && process.env.ENABLE_REDIS_IN_TEST !== 'true') {
    return null;
  }
  if (!env.REDIS_URL) return null;
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      connectTimeout: 5000,
      keepAlive: 10_000,
      enableReadyCheck: false,
      enableOfflineQueue: true,
    });
    redisClient.on('error', (err) => {
      logger.warn({ err }, 'Redis rate-limit store error');
    });
  }
  return redisClient;
}

function makeStore(prefix: string) {
  const client = getRedisClient();
  if (!client) return undefined;
  return new RedisStore({
    prefix: `rw:rl:${prefix}:`,
    // @ts-expect-error ioredis call signature matches RedisStore sendCommand
    sendCommand: (...args: string[]) => client.call(...args),
  });
}

function createLimiter(options: {
  prefix: string;
  windowMs: number;
  limit: number;
  skipSuccessfulRequests?: boolean;
  keyGenerator?: (req: Request) => string;
}): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    store: makeStore(options.prefix),
    keyGenerator: options.keyGenerator ?? ((req) => req.ip ?? 'unknown'),
    handler(req: Request, res: Response) {
      void recordAuditEvent({
        actorUserId: req.auth?.userId ?? null,
        actorRole: req.auth?.role ?? null,
        action: 'RATE_LIMIT_TRIGGERED',
        targetType: 'ENDPOINT',
        targetId: req.path,
        outcome: 'DENIED',
        requestId: req.requestId ?? 'unknown',
      });
      const seconds = Number(res.getHeader('Retry-After'));
      const minutes = Math.ceil(seconds / 60);
      const retry = Number.isFinite(seconds) && seconds > 0
        ? `Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`
        : 'Please try again later.';
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: `Too many requests. ${retry}`,
          requestId: req.requestId ?? 'unknown',
        },
      });
    },
  });
}

export function buildRateLimiters() {
  const isTest = process.env.NODE_ENV === 'test';
  const testMultiplier = isTest && process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true' ? 1000 : 1;

  return {
    publicRead: createLimiter({
      prefix: 'pub',
      windowMs: 60 * 1000,
      limit: 120 * testMultiplier,
    }),
    loginAccountIp: createLimiter({
      prefix: 'login',
      windowMs: 15 * 60 * 1000,
      limit: 5 * (isTest && process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true' ? 100 : 1),
      skipSuccessfulRequests: true,
      keyGenerator: (req) => {
        const email =
          typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : 'anon';
        return `${req.ip ?? 'unknown'}:${email}`;
      },
    }),
    authRecovery: createLimiter({
      prefix: 'auth_rec',
      windowMs: 60 * 60 * 1000,
      limit: 5 * testMultiplier,
    }),
    chatPerUser: createLimiter({
      prefix: 'chat',
      windowMs: 60 * 1000,
      limit: 10 * testMultiplier,
      keyGenerator: (req) => req.auth?.userId ?? req.ip ?? 'unknown',
    }),
    summaryRefresh: createLimiter({
      prefix: 'sum_ref',
      windowMs: 60 * 60 * 1000,
      limit: 3 * testMultiplier,
      keyGenerator: (req) => req.auth?.userId ?? req.ip ?? 'unknown',
    }),
  };
}
