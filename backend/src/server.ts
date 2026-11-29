import { createApp } from './app';
import { getEnv } from './config/env';
import { disconnectDb } from './lib/db';
import { logger } from './lib/logger';
import { ensurePublicVectorIndexReady } from './services/vectorBootstrap';

const env = getEnv();
const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      nodeEnv: env.NODE_ENV,
      aiMode: env.AI_MODE,
      llmProvider: env.LLM_PROVIDER,
      modelVariant: env.MODEL_VARIANT,
    },
    'RentWise AI API listening',
  );

  if (env.NODE_ENV !== 'test') {
    void ensurePublicVectorIndexReady()
      .then((res) => {
        logger.info(res, 'Startup vector index verification finished');
      })
      .catch((err) => {
        logger.warn({ err }, 'Startup vector index bootstrap failed; continuing with SQL fallback');
      });
  }
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Graceful shutdown initiated');

  server.close(async () => {
    try {
      await disconnectDb();
      logger.info('Database disconnected; exiting');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error during shutdown');
      process.exit(1);
    }
  });

  setTimeout(() => {
    logger.error('Forced shutdown timeout reached');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
