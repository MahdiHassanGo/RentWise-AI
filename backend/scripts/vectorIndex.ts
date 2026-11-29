import { PrismaClient } from '@prisma/client';
import { rebuildPublicVectorIndex } from '../src/lib/vectorDB';

async function loadPublicPropertiesWithRetry(prisma: PrismaClient) {
  try {
    return await prisma.property.findMany({
      where: { status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
      orderBy: { slug: 'asc' },
    });
  } catch {
    await new Promise((r) => setTimeout(r, 2000));
    return prisma.property.findMany({
      where: { status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
      orderBy: { slug: 'asc' },
    });
  }
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const publicProperties = await loadPublicPropertiesWithRetry(prisma);
    const manifest = await rebuildPublicVectorIndex(publicProperties);

    await prisma.indexJob.updateMany({
      where: { status: { in: ['PENDING', 'FAILED'] } },
      data: { status: 'SUCCEEDED', lastError: null },
    });

    console.warn(
      `Indexed ${manifest.docCount} public listings into LanceDB (${manifest.embeddingProvider}, dim=${manifest.embeddingDimensions})`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Vector indexing failed:', err);
  process.exit(1);
});
