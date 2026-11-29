import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { getEnv } from './config/env';
import { logger } from './lib/logger';
import { attachSessionMiddleware } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { requestIdMiddleware } from './middleware/requestId';
import { requireJsonContentType } from './middleware/validate';
import { createAccountRouter } from './routes/account';
import { createAdminRouter } from './routes/admin';
import { createAuthRouter } from './routes/auth';
import { createChatRouter } from './routes/chat';
import { createFavoritesRouter } from './routes/favorites';
import { healthRouter } from './routes/health';
import { createPropertiesRouter } from './routes/properties';

export function createApp(): express.Express {
  const env = getEnv();
  const app = express();

  app.disable('x-powered-by');
  if (env.TRUST_PROXY_HOPS > 0) {
    app.set('trust proxy', env.TRUST_PROXY_HOPS);
  }

  app.use(requestIdMiddleware);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
      hsts: env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false,
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Idempotency-Key', 'X-Request-Id'],
    }),
  );

  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => (req as express.Request).requestId ?? 'unknown',
      customLogLevel(_req, res, err) {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    }),
  );

  app.use(cookieParser());
  app.use(requireJsonContentType);
  app.use(express.json({ limit: '64kb', strict: true }));
  app.use(attachSessionMiddleware);

  app.use('/api/v1', healthRouter);
  app.use('/api/v1/auth', createAuthRouter());
  app.use('/api/v1/properties', createPropertiesRouter());
  app.use('/api/v1/favorites', createFavoritesRouter());
  app.use('/api/v1/chat', createChatRouter());
  app.use('/api/v1/account', createAccountRouter());
  app.use('/api/v1/admin', createAdminRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
