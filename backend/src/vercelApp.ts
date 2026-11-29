import express from 'express';
import { createApp } from './app';
import { logger } from './lib/logger';
import { ensurePublicVectorIndexWarm } from './services/vectorBootstrap';

const root = express();

// Ensure writable /tmp LanceDB index is ready once per warm serverless container on first chat turn
root.post('/api/v1/chat/sessions/:id/messages', (_req, _res, next) => {
  void ensurePublicVectorIndexWarm()
    .catch((err) => {
      logger.warn({ err }, 'Serverless warm vector bootstrap failed; using SQL fallback');
    })
    .finally(() => next());
});

root.use(createApp());

export default root;
