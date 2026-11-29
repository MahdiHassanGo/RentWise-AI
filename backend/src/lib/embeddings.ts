import { getEnv } from '../config/env';

export interface EmbeddingsProvider {
  readonly name: string;
  readonly model: string;
  readonly dimensions: number;
  embedText(text: string, signal?: AbortSignal): Promise<number[]>;
  embedBatch(texts: string[], signal?: AbortSignal): Promise<number[][]>;
}

/**
 * Deterministic local embedding provider using signed feature hashing over tokens and character trigrams.
 * Used exclusively when EMBEDDING_PROVIDER=mock (offline unit/CI tests). Never allowed in production.
 */
export class MockEmbeddingsProvider implements EmbeddingsProvider {
  public readonly name = 'mock-hash-embeddings';
  public readonly model: string;
  public readonly dimensions: number;

  constructor(dimensions: number, model = 'mock-hash-v1') {
    this.dimensions = dimensions;
    this.model = model;
  }

  private hashToken(token: string): { index: number; sign: number } {
    let h1 = 2166136261;
    for (let i = 0; i < token.length; i += 1) {
      h1 ^= token.charCodeAt(i);
      h1 = Math.imul(h1, 16777619);
    }
    const index = (h1 >>> 0) % this.dimensions;
    const sign = (h1 & 1) === 0 ? 1 : -1;
    return { index, sign };
  }

  private encodeSingle(text: string): number[] {
    const vec = new Array<number>(this.dimensions).fill(0);
    const normalized = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
    const tokens = normalized.split(/\s+/).filter(Boolean);

    for (const tok of tokens) {
      const { index, sign } = this.hashToken(`w:${tok}`);
      vec[index] = (vec[index] ?? 0) + sign * 2;
      if (tok.length >= 3) {
        for (let i = 0; i <= tok.length - 3; i += 1) {
          const tri = tok.slice(i, i + 3);
          const triHash = this.hashToken(`g:${tri}`);
          vec[triHash.index] = (vec[triHash.index] ?? 0) + triHash.sign * 0.5;
        }
      }
    }

    let normSq = 0;
    for (const v of vec) normSq += v * v;
    const norm = Math.sqrt(normSq);
    if (norm === 0) {
      vec[0] = 1;
      return vec;
    }
    return vec.map((v) => v / norm);
  }

  async embedText(text: string, signal?: AbortSignal): Promise<number[]> {
    if (signal?.aborted) throw new Error('Embedding request aborted');
    return this.encodeSingle(text);
  }

  async embedBatch(texts: string[], signal?: AbortSignal): Promise<number[][]> {
    if (signal?.aborted) throw new Error('Embedding batch aborted');
    return texts.map((t) => this.encodeSingle(t));
  }
}

export class OpenAICompatibleEmbeddingsProvider implements EmbeddingsProvider {
  public readonly name: string;
  public readonly model: string;
  public readonly dimensions: number;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly sendDimensions: boolean;

  constructor(params: {
    name: string;
    baseUrl: string;
    apiKey: string;
    model: string;
    dimensions: number;
    sendDimensions: boolean;
  }) {
    this.name = params.name;
    this.baseUrl = params.baseUrl.replace(/\/$/, '');
    this.apiKey = params.apiKey;
    this.model = params.model;
    this.dimensions = params.dimensions;
    this.sendDimensions = params.sendDimensions;
  }

  async embedText(text: string, signal?: AbortSignal): Promise<number[]> {
    const [vec] = await this.embedBatch([text], signal);
    if (!vec) throw new Error(`${this.name} returned empty vector`);
    return vec;
  }

  async embedBatch(texts: string[], signal?: AbortSignal): Promise<number[][]> {
    if (texts.length === 0) return [];
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    const onAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timeout);
        throw new Error('Embedding batch aborted');
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    try {
      const res = await fetch(`${this.baseUrl}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: this.model,
          input: texts,
          ...(this.sendDimensions ? { dimensions: this.dimensions } : {}),
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`${this.name} HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        data?: Array<{ index: number; embedding: number[] }>;
      };
      if (!Array.isArray(json.data)) {
        throw new Error(`Malformed response from ${this.name}`);
      }
      return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onAbort);
    }
  }
}

export function createEmbeddingsProvider(): EmbeddingsProvider {
  const env = getEnv();
  if (env.EMBEDDING_PROVIDER === 'local_minilm') {
    return new OpenAICompatibleEmbeddingsProvider({
      name: 'local-minilm-embeddings',
      baseUrl: env.LOCAL_EMBEDDINGS_BASE_URL,
      apiKey: '',
      model: env.EMBEDDING_MODEL,
      dimensions: env.EMBEDDING_DIMENSIONS,
      sendDimensions: false,
    });
  }
  if (env.AI_MODE === 'mock' || env.EMBEDDING_PROVIDER === 'mock') {
    return new MockEmbeddingsProvider(env.EMBEDDING_DIMENSIONS);
  }
  if (!env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is required for live OpenAI embeddings');
  }
  return new OpenAICompatibleEmbeddingsProvider({
    name: 'openai-embeddings',
    baseUrl: env.OPENAI_BASE_URL,
    apiKey: env.OPENAI_API_KEY,
    model: env.EMBEDDING_MODEL,
    dimensions: env.EMBEDDING_DIMENSIONS,
    sendDimensions: true,
  });
}
