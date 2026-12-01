import type { Property } from '@prisma/client';
import { prisma } from '../lib/db';
import { createEmbeddingsProvider, type EmbeddingsProvider } from '../lib/embeddings';
import {
  VECTOR_SCHEMA_VERSION,
  readVectorManifest,
  rebuildPublicVectorIndex,
  resolveLanceDbDir,
} from '../lib/vectorDB';

export interface VectorBootstrapDeps {
  dbDir?: string;
  embeddings?: EmbeddingsProvider;
  loadPublicProperties?: () => Promise<Property[]>;
  markIndexJobsSucceeded?: () => Promise<void>;
  isIndexStale?: (indexedAtIso: string) => Promise<boolean>;
}

async function checkDefaultIndexStale(indexedAtIso: string): Promise<boolean> {
  const indexedAt = new Date(indexedAtIso);
  if (Number.isNaN(indexedAt.getTime())) return true;
  const [pendingCount, latestProp] = await Promise.all([
    prisma.indexJob.count({ where: { status: 'PENDING' } }),
    prisma.property.findFirst({
      where: { status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
      orderBy: { updatedAt: 'desc' },
      select: { updatedAt: true },
    }),
  ]);
  return pendingCount > 0 || Boolean(latestProp && latestProp.updatedAt > indexedAt);
}

/**
 * Ensures LanceDB contains an up-to-date vector index matching the active runtime embeddings config.
 * Skips embedding calls when an existing manifest matches provider, model, dimensions, schema version, and freshness.
 */
export async function ensurePublicVectorIndexReady(
  deps: VectorBootstrapDeps = {},
): Promise<{ status: 'ready' | 'rebuilt' | 'empty'; docCount: number }> {
  const dbDir = deps.dbDir ?? resolveLanceDbDir();
  const embeddings = deps.embeddings ?? createEmbeddingsProvider();
  const manifest = readVectorManifest(dbDir);

  if (
    manifest &&
    manifest.docCount > 0 &&
    manifest.schemaVersion === VECTOR_SCHEMA_VERSION &&
    manifest.embeddingProvider === embeddings.name &&
    manifest.embeddingModel === embeddings.model &&
    manifest.embeddingDimensions === embeddings.dimensions
  ) {
    const staleChecker = deps.isIndexStale ?? (deps.loadPublicProperties ? undefined : checkDefaultIndexStale);
    const stale = staleChecker ? await staleChecker(manifest.indexedAt) : false;
    if (!stale) {
      return { status: 'ready', docCount: manifest.docCount };
    }
  }

  const publicProperties = await (deps.loadPublicProperties ??
    (() =>
      prisma.property.findMany({
        where: { status: { in: ['AVAILABLE', 'UNAVAILABLE'] } },
        orderBy: { slug: 'asc' },
      })))();

  if (publicProperties.length === 0) {
    return { status: 'empty', docCount: 0 };
  }

  const rebuilt = await rebuildPublicVectorIndex(publicProperties, embeddings, dbDir);

  if (deps.markIndexJobsSucceeded) {
    await deps.markIndexJobsSucceeded();
  } else {
    await prisma.indexJob.updateMany({
      where: { status: { in: ['PENDING', 'FAILED'] } },
      data: { status: 'SUCCEEDED', lastError: null },
    });
  }

  return { status: 'rebuilt', docCount: rebuilt.docCount };
}

let inFlightBootstrap: Promise<{ status: 'ready' | 'rebuilt' | 'empty'; docCount: number }> | null =
  null;

/**
 * Single-flight warm bootstrap for serverless containers so concurrent cold-start chat requests
 * share one LanceDB initialization pass rather than rebuilding concurrently.
 */
export async function ensurePublicVectorIndexWarm(
  deps: VectorBootstrapDeps = {},
): Promise<{ status: 'ready' | 'rebuilt' | 'empty'; docCount: number }> {
  if (inFlightBootstrap) {
    return inFlightBootstrap;
  }
  inFlightBootstrap = ensurePublicVectorIndexReady(deps).finally(() => {
    inFlightBootstrap = null;
  });
  return inFlightBootstrap;
}
