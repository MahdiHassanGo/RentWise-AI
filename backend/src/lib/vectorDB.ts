import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as lancedb from '@lancedb/lancedb';
import type { Property } from '@prisma/client';
import { getEnv } from '../config/env';
import { computePropertyCosts } from '../services/cost';
import { createEmbeddingsProvider, type EmbeddingsProvider } from './embeddings';

export const VECTOR_TABLE_NAME = 'public_listings';
export const VECTOR_SCHEMA_VERSION = 2;

export interface VectorManifest {
  schemaVersion: number;
  embeddingProvider: string;
  embeddingModel: string;
  embeddingDimensions: number;
  calibratedThreshold: number;
  metric: 'cosine';
  docCount: number;
  indexedAt: string;
}

export interface PublicListingVectorDoc {
  docId: string;
  propertyId: string;
  version: number;
  status: string;
  neighborhood: string;
  propertyType: string;
  bedrooms: number;
  totalMonthlyCostMinor: number;
  amenitiesCsv: string;
  sourceType: string;
  isSynthetic: boolean;
  updatedAt: string;
  text: string;
  vector: number[];
  [key: string]: unknown;
}

export interface VectorSearchHit {
  propertyId: string;
  docId: string;
  version: number;
  similarity: number;
  distance: number;
}

export function resolveLanceDbDir(): string {
  const env = getEnv();
  if (process.env.VERCEL && env.LANCEDB_DIR === './lancedb_data') {
    return '/tmp/lancedb_data';
  }
  return resolve(process.cwd(), env.LANCEDB_DIR);
}

export function buildPublicListingDocumentText(p: Property): string {
  const costs = computePropertyCosts(p);
  const totalMajor =
    costs.totalMonthlyCost !== null ? Math.round(costs.totalMonthlyCost / 100) : 'unknown';
  const rentMajor = Math.round(p.monthlyRent / 100);
  const amenitiesText = p.amenities.map((a) => a.toLowerCase().replace(/_/g, ' ')).join(', ');
  return [
    `${p.title} in ${p.neighborhood}, ${p.city}.`,
    `Type: ${p.propertyType.toLowerCase()}, ${p.bedrooms} bedroom(s), ${p.bathrooms} bathroom(s), ${p.areaSqft} sqft.`,
    `Status: ${p.status}. Furnishing: ${p.furnishing.toLowerCase().replace(/_/g, ' ')}.`,
    `Rent: ${p.currency} ${rentMajor}. Total monthly estimated cost: ${p.currency} ${totalMajor}.`,
    `Amenities: ${amenitiesText}. Pets allowed: ${p.petsAllowed ? 'yes' : 'no'}.`,
    `Transit distance: ${p.estimatedTransitDistanceM}m. Noise: ${p.estimatedNoiseLevel.toLowerCase()}.`,
    p.description,
  ].join(' ');
}

export function readVectorManifest(dbDir = resolveLanceDbDir()): VectorManifest | null {
  const manifestPath = resolve(dbDir, 'manifest.json');
  if (!existsSync(manifestPath)) return null;
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf-8')) as VectorManifest;
  } catch {
    return null;
  }
}

export async function rebuildPublicVectorIndex(
  properties: Property[],
  embeddings: EmbeddingsProvider = createEmbeddingsProvider(),
  dbDir = resolveLanceDbDir(),
  signal?: AbortSignal,
): Promise<VectorManifest> {
  const env = getEnv();
  mkdirSync(dbDir, { recursive: true });
  const publicRecords = properties.filter(
    (p) => p.status === 'AVAILABLE' || p.status === 'UNAVAILABLE',
  );

  const batchSize = 24;
  const docs: PublicListingVectorDoc[] = [];

  for (let i = 0; i < publicRecords.length; i += batchSize) {
    if (signal?.aborted) throw new Error('Vector indexing aborted');
    const slice = publicRecords.slice(i, i + batchSize);
    const texts = slice.map((p) => buildPublicListingDocumentText(p));
    const vectors = await embeddings.embedBatch(texts, signal);
    for (let j = 0; j < slice.length; j += 1) {
      const p = slice[j]!;
      const vec = vectors[j];
      const text = texts[j]!;
      if (!vec || vec.length !== embeddings.dimensions) {
        throw new Error(`Invalid embedding dimension for property ${p.id}`);
      }
      const costs = computePropertyCosts(p);
      docs.push({
        docId: `${p.id}:v${p.version}:listing`,
        propertyId: p.id,
        version: p.version,
        status: p.status,
        neighborhood: p.neighborhood,
        propertyType: p.propertyType,
        bedrooms: p.bedrooms,
        totalMonthlyCostMinor: costs.totalMonthlyCost ?? -1,
        amenitiesCsv: p.amenities.join(','),
        sourceType: p.sourceType,
        isSynthetic: p.isSynthetic,
        updatedAt: p.updatedAt.toISOString(),
        text,
        vector: vec,
      });
    }
  }

  const db = await lancedb.connect(dbDir);
  if (docs.length > 0) {
    await db.createTable(VECTOR_TABLE_NAME, docs, { mode: 'overwrite' });
  }

  const manifest: VectorManifest = {
    schemaVersion: VECTOR_SCHEMA_VERSION,
    embeddingProvider: embeddings.name,
    embeddingModel: embeddings.model,
    embeddingDimensions: embeddings.dimensions,
    calibratedThreshold:
      embeddings.name === 'mock-hash-embeddings' ? 0.1 : env.SIMILARITY_THRESHOLD,
    metric: 'cosine',
    docCount: docs.length,
    indexedAt: new Date().toISOString(),
  };
  writeFileSync(resolve(dbDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
  return manifest;
}

export async function searchPublicVectorIndex(params: {
  queryText: string;
  eligiblePropertyIds: string[];
  topK?: number;
  minSimilarity?: number;
  embeddings?: EmbeddingsProvider;
  dbDir?: string;
  signal?: AbortSignal;
}): Promise<VectorSearchHit[]> {
  if (params.signal?.aborted) throw new Error('Vector search aborted');
  const env = getEnv();
  const dbDir = params.dbDir ?? resolveLanceDbDir();
  const manifest = readVectorManifest(dbDir);
  if (!manifest || manifest.docCount === 0 || params.eligiblePropertyIds.length === 0) {
    return [];
  }

  const embeddings = params.embeddings ?? createEmbeddingsProvider();
  if (
    embeddings.dimensions !== manifest.embeddingDimensions ||
    embeddings.name !== manifest.embeddingProvider ||
    embeddings.model !== manifest.embeddingModel
  ) {
    throw new Error(
      `Vector index mismatch (runtime=${embeddings.name}:${embeddings.model}:${embeddings.dimensions}, manifest=${manifest.embeddingProvider}:${manifest.embeddingModel}:${manifest.embeddingDimensions}). Rebuild index via vector:index.`,
    );
  }

  const db = await lancedb.connect(dbDir);
  const tableNames = await db.tableNames();
  if (!tableNames.includes(VECTOR_TABLE_NAME)) {
    return [];
  }

  const table = await db.openTable(VECTOR_TABLE_NAME);
  const queryVec = await embeddings.embedText(params.queryText, params.signal);
  const topK = params.topK ?? 5;
  // shortcut: caps unfiltered LanceDB pool at 5000, add a scalar index + prefilter if catalog exceeds 5000
  const boundedPool = Math.min(5000, Math.max(manifest.docCount, topK * 8, 50));

  const rows = await table
    .vectorSearch(queryVec)
    .distanceType('cosine')
    .limit(boundedPool)
    .toArray();

  const eligibleSet = new Set(params.eligiblePropertyIds);
  const minSim = params.minSimilarity ?? manifest.calibratedThreshold ?? env.SIMILARITY_THRESHOLD;
  const hits: VectorSearchHit[] = [];

  for (const row of rows) {
    const propertyId = typeof row.propertyId === 'string' ? row.propertyId : '';
    if (!eligibleSet.has(propertyId)) continue;
    const rawDist =
      typeof row._distance === 'number' && Number.isFinite(row._distance) ? row._distance : 1;
    const similarity = Math.max(-1, Math.min(1, 1 - rawDist));
    if (similarity < minSim) continue;

    hits.push({
      propertyId,
      docId: typeof row.docId === 'string' ? row.docId : '',
      version: typeof row.version === 'number' ? row.version : 1,
      similarity: Number(similarity.toFixed(4)),
      distance: Number(rawDist.toFixed(4)),
    });
    if (hits.length >= topK) break;
  }

  return hits;
}
