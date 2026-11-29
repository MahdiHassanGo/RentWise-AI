import { Router } from 'express';
import { prisma } from '../lib/db';

export const healthRouter = Router();

healthRouter.get('/health/live', (_req, res) => {
  res.status(200).json({
    data: {
      status: 'ok',
    },
  });
});

healthRouter.get('/health/ready', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      data: {
        status: 'ready',
      },
    });
  } catch {
    res.status(503).json({
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Service dependencies are not ready',
        requestId: req.requestId ?? 'unknown',
      },
    });
  }
});
