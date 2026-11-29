import { prisma } from '../lib/db';
import { createEmbeddingsProvider } from '../lib/embeddings';
import { rebuildPublicVectorIndex, resolveLanceDbDir } from '../lib/vectorDB';

export async function processPendingIndexJobs(): Promise<{
  processedJobs: number;
  indexedDocCount: number;
}> {
  const now = new Date();
  const pendingJobs = await prisma.indexJob.findMany({
    where: {
      status: 'PENDING',
      nextRetryAt: { lte: now },
    },
    orderBy: { createdAt: 'asc' },
    take: 100,
  });

  if (pendingJobs.length === 0) {
    return { processedJobs: 0, indexedDocCount: 0 };
  }

  const jobIds = pendingJobs.map((j) => j.id);
  await prisma.indexJob.updateMany({
    where: { id: { in: jobIds }, status: 'PENDING' },
    data: { status: 'PROCESSING', attempts: { increment: 1 } },
  });

  try {
    const publicProperties = await prisma.property.findMany({
      where: { status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
      orderBy: { slug: 'asc' },
    });
    const manifest = await rebuildPublicVectorIndex(
      publicProperties,
      createEmbeddingsProvider(),
      resolveLanceDbDir(),
    );

    await prisma.indexJob.updateMany({
      where: { id: { in: jobIds } },
      data: { status: 'SUCCEEDED', lastError: null },
    });

    return { processedJobs: jobIds.length, indexedDocCount: manifest.docCount };
  } catch (err) {
    const msg = err instanceof Error ? err.message.slice(0, 500) : 'Index job failed';
    await prisma.indexJob.updateMany({
      where: { id: { in: jobIds } },
      data: {
        status: 'FAILED',
        lastError: msg,
        nextRetryAt: new Date(Date.now() + 60_000),
      },
    });
    throw err;
  }
}
