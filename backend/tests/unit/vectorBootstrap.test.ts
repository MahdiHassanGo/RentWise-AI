import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Property } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MockEmbeddingsProvider } from '../../src/lib/embeddings';
import { VECTOR_SCHEMA_VERSION, readVectorManifest } from '../../src/lib/vectorDB';
import {
  ensurePublicVectorIndexReady,
  ensurePublicVectorIndexWarm,
} from '../../src/services/vectorBootstrap';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'rentwise-vec-boot-'));
  tempDirs.push(dir);
  return dir;
}

function makeSampleProperty(): Property {
  const now = new Date();
  return {
    id: '11111111-1111-4111-8111-111111111111',
    slug: 'sample-banani-2br',
    title: 'Sample Banani Residence',
    city: 'Dhaka',
    country: 'Bangladesh',
    neighborhood: 'Banani',
    currency: 'BDT',
    propertyType: 'APARTMENT',
    bedrooms: 2,
    bathrooms: 2,
    areaSqft: 1150,
    monthlyRent: 3500000,
    serviceCharge: 400000,
    estimatedMonthlyUtilities: 300000,
    securityDeposit: 7000000,
    oneTimeFee: 0,
    minimumLeaseMonths: 12,
    furnishing: 'SEMI_FURNISHED',
    amenities: ['LIFT', 'BACKUP_POWER', 'CCTV_COMMON_AREAS'],
    petsAllowed: false,
    estimatedTransitDistanceM: 400,
    estimatedNoiseLevel: 'LOW',
    status: 'AVAILABLE',
    availableFrom: now,
    version: 1,
    description: 'Bright 2-bedroom apartment close to Kemal Ataturk Avenue with backup power.',
    imageUrls: ['/images/properties/01.jpg'],
    sourceType: 'SYNTHETIC',
    isSynthetic: true,
    sourceUrl: null,
    sourceDate: now,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('ensurePublicVectorIndexReady', () => {
  it('rebuilds index when manifest is missing and marks jobs succeeded', async () => {
    const dbDir = createTempDir();
    const embeddings = new MockEmbeddingsProvider(384);
    const markJobs = vi.fn(async () => undefined);

    const res = await ensurePublicVectorIndexReady({
      dbDir,
      embeddings,
      loadPublicProperties: async () => [makeSampleProperty()],
      markIndexJobsSucceeded: markJobs,
    });

    expect(res).toEqual({ status: 'rebuilt', docCount: 1 });
    expect(markJobs).toHaveBeenCalledTimes(1);
    const manifest = readVectorManifest(dbDir);
    expect(manifest?.docCount).toBe(1);
    expect(manifest?.embeddingProvider).toBe(embeddings.name);
  });

  it('skips rebuild when existing manifest matches active embeddings config', async () => {
    const dbDir = createTempDir();
    const embeddings = new MockEmbeddingsProvider(384);
    writeFileSync(
      join(dbDir, 'manifest.json'),
      JSON.stringify({
        schemaVersion: VECTOR_SCHEMA_VERSION,
        embeddingProvider: embeddings.name,
        embeddingModel: embeddings.model,
        embeddingDimensions: embeddings.dimensions,
        calibratedThreshold: 0.1,
        metric: 'cosine',
        docCount: 12,
        indexedAt: new Date().toISOString(),
      }),
      'utf-8',
    );
    const loader = vi.fn(async () => [makeSampleProperty()]);

    const res = await ensurePublicVectorIndexReady({
      dbDir,
      embeddings,
      loadPublicProperties: loader,
    });

    expect(res).toEqual({ status: 'ready', docCount: 12 });
    expect(loader).not.toHaveBeenCalled();
  });

  it('returns empty status cleanly when catalog has no public listings', async () => {
    const dbDir = createTempDir();
    const embeddings = new MockEmbeddingsProvider(384);

    const res = await ensurePublicVectorIndexReady({
      dbDir,
      embeddings,
      loadPublicProperties: async () => [],
    });

    expect(res).toEqual({ status: 'empty', docCount: 0 });
  });

  it('deduplicates concurrent warm bootstrap calls via single-flight promise', async () => {
    const dbDir = createTempDir();
    const embeddings = new MockEmbeddingsProvider(384);
    const loader = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return [makeSampleProperty()];
    });
    const markJobs = vi.fn(async () => undefined);

    const [a, b] = await Promise.all([
      ensurePublicVectorIndexWarm({
        dbDir,
        embeddings,
        loadPublicProperties: loader,
        markIndexJobsSucceeded: markJobs,
      }),
      ensurePublicVectorIndexWarm({
        dbDir,
        embeddings,
        loadPublicProperties: loader,
        markIndexJobsSucceeded: markJobs,
      }),
    ]);

    expect(a).toEqual({ status: 'rebuilt', docCount: 1 });
    expect(b).toEqual({ status: 'rebuilt', docCount: 1 });
    expect(loader).toHaveBeenCalledTimes(1);
    expect(markJobs).toHaveBeenCalledTimes(1);
  });

  it('rebuilds when existing manifest is flagged stale by DB freshness check', async () => {
    const dbDir = createTempDir();
    const embeddings = new MockEmbeddingsProvider(384);
    writeFileSync(
      join(dbDir, 'manifest.json'),
      JSON.stringify({
        schemaVersion: VECTOR_SCHEMA_VERSION,
        embeddingProvider: embeddings.name,
        embeddingModel: embeddings.model,
        embeddingDimensions: embeddings.dimensions,
        calibratedThreshold: 0.1,
        metric: 'cosine',
        docCount: 1,
        indexedAt: new Date(Date.now() - 60_000).toISOString(),
      }),
      'utf-8',
    );
    const loader = vi.fn(async () => [makeSampleProperty()]);
    const markJobs = vi.fn(async () => undefined);

    const res = await ensurePublicVectorIndexReady({
      dbDir,
      embeddings,
      isIndexStale: async () => true,
      loadPublicProperties: loader,
      markIndexJobsSucceeded: markJobs,
    });

    expect(res).toEqual({ status: 'rebuilt', docCount: 1 });
    expect(loader).toHaveBeenCalledTimes(1);
    expect(markJobs).toHaveBeenCalledTimes(1);
  });
});
