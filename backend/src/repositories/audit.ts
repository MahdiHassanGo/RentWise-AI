import { Prisma } from '@prisma/client';
import { prisma } from '../lib/db';
import { logger } from '../lib/logger';

export interface AuditInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  outcome: 'SUCCESS' | 'DENIED' | 'FAILURE';
  requestId: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export async function recordAuditEvent(
  input: AuditInput,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<void> {
  try {
    await tx.auditEvent.create({
      data: {
        actorUserId: input.actorUserId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        outcome: input.outcome,
        requestId: input.requestId,
        metadata: input.metadata ?? undefined,
      },
    });
  } catch (err) {
    logger.warn({ err, action: input.action, requestId: input.requestId }, 'Failed to persist audit event');
  }
}

export async function listAuditEvents(page: number, limit: number) {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    prisma.auditEvent.findMany({
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      select: {
        id: true,
        actorUserId: true,
        actorRole: true,
        action: true,
        targetType: true,
        targetId: true,
        outcome: true,
        requestId: true,
        metadata: true,
        createdAt: true,
      },
    }),
    prisma.auditEvent.count(),
  ]);
  return { items, total };
}
