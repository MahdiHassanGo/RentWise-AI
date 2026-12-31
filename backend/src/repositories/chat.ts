import { prisma } from '../lib/db';
import { notFound } from '../utils/errors';

const CHAT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function listOwnerChatSessions(ownerUserId: string) {
  return prisma.chatSession.findMany({
    where: {
      ownerUserId,
      expiresAt: { gt: new Date() },
    },
    orderBy: { updatedAt: 'desc' },
    take: 50,
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      expiresAt: true,
    },
  });
}

export async function createOwnerChatSession(ownerUserId: string, title: string) {
  return prisma.chatSession.create({
    data: {
      ownerUserId,
      title: title.slice(0, 120),
      expiresAt: new Date(Date.now() + CHAT_SESSION_TTL_MS),
    },
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      expiresAt: true,
    },
  });
}

export async function getOwnerChatSessionOrThrow(sessionId: string, ownerUserId: string) {
  const session = await prisma.chatSession.findFirst({
    where: {
      id: sessionId,
      ownerUserId,
      expiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      expiresAt: true,
    },
  });
  if (!session) {
    throw notFound('Chat session not found');
  }
  return session;
}

export async function deleteOwnerChatSession(sessionId: string, ownerUserId: string): Promise<void> {
  const res = await prisma.chatSession.deleteMany({
    where: { id: sessionId, ownerUserId },
  });
  if (res.count === 0) {
    throw notFound('Chat session not found');
  }
}

export async function listOwnerChatMessages(sessionId: string, ownerUserId: string) {
  await getOwnerChatSessionOrThrow(sessionId, ownerUserId);
  const messages = await prisma.chatMessage.findMany({
    where: { sessionId },
    // USER precedes ASSISTANT for messages created in a single transaction.
    orderBy: [{ createdAt: 'desc' }, { role: 'desc' }, { id: 'desc' }],
    take: 100,
    select: {
      id: true,
      role: true,
      content: true,
      citations: true,
      metadata: true,
      status: true,
      createdAt: true,
    },
  });
  return messages.reverse();
}
