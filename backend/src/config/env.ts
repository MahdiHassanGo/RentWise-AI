import { z } from 'zod';

const boolFlag = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => v === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_ORIGIN: z.string().url().default('http://localhost:3000'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:3000'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),

  DATABASE_URL: z.string().min(1),
  TEST_DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional().default(''),

  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  CSRF_SECRET: z.string().min(32, 'CSRF_SECRET must be at least 32 characters'),
  ADMIN_MFA_ENCRYPTION_KEY: z
    .string()
    .min(32, 'ADMIN_MFA_ENCRYPTION_KEY must be at least 32 characters'),

  ALLOW_SYNTHETIC_DEMO: boolFlag,
  ADMIN_REQUIRE_MFA: boolFlag,

  EMAIL_PROVIDER: z.enum(['dev_sink', 'webhook', 'disabled']).default('dev_sink'),
  EMAIL_WEBHOOK_URL: z.string().optional().default(''),

  AI_MODE: z.enum(['mock', 'live']).default('mock'),
  LLM_PROVIDER: z.enum(['claude', 'local']).default('local'),
  MODEL_VARIANT: z.enum(['base', 'qlora']).default('base'),
  LOCAL_LLM_OUTPUT_MODE: z.enum(['json', 'cited_text']).default('cited_text'),

  EMBEDDING_PROVIDER: z.enum(['mock', 'local_minilm', 'openai']).default('mock'),
  EMBEDDING_MODEL: z.string().min(1).default('sentence-transformers/all-MiniLM-L6-v2'),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().min(64).max(4096).default(384),
  LOCAL_EMBEDDINGS_BASE_URL: z.string().url().default('http://127.0.0.1:8001/v1'),
  SIMILARITY_THRESHOLD: z.coerce.number().min(-1).max(1).default(0.25),

  ANTHROPIC_API_KEY: z.string().optional().default(''),
  ANTHROPIC_MODEL: z.string().min(1).default('claude-haiku-4-5-20251001'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  TAVILY_API_KEY: z.string().optional().default(''),
  TAVILY_ALLOWED_DOMAINS: z
    .string()
    .default('dhakatribune.com,thedailystar.net,bdlaws.minlaw.gov.bd,housing.gov.bd'),

  LOCAL_LLM_BASE_URL: z.string().url().default('http://127.0.0.1:8000/v1'),
  LOCAL_LLM_MODEL: z.string().min(1).default('unsloth/Qwen3-4B-unsloth-bnb-4bit'),
  LOCAL_LLM_API_KEY: z.string().optional().default(''),

  LANCEDB_DIR: z.string().min(1).default('./lancedb_data'),
});

export type AppEnv = z.infer<typeof envSchema> & {
  allowedOrigins: string[];
  tavilyAllowedDomains: string[];
};

const ALLOWED_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const ALLOWED_OPENAI_HOSTS = new Set(['api.openai.com', 'openrouter.ai']);

export function validateEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;
  if (data.REDIS_URL) {
    let redisUrl: URL;
    try {
      redisUrl = new URL(data.REDIS_URL);
    } catch {
      throw new Error(
        'REDIS_URL must be a valid redis:// or rediss:// URL (remove any CLI flags such as "redis-cli --tls -u")',
      );
    }
    if (redisUrl.protocol !== 'redis:' && redisUrl.protocol !== 'rediss:') {
      throw new Error('REDIS_URL must use redis:// or rediss:// scheme');
    }
  }

  const allowedOrigins = data.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (allowedOrigins.length === 0 || allowedOrigins.includes('*')) {
    throw new Error('CORS_ORIGIN must list explicit origins and never contain "*"');
  }
  for (const origin of allowedOrigins) {
    const u = new URL(origin);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      throw new Error(`CORS_ORIGIN invalid protocol: ${origin}`);
    }
  }

  const openaiUrl = new URL(data.OPENAI_BASE_URL);
  if (openaiUrl.protocol !== 'https:' || !ALLOWED_OPENAI_HOSTS.has(openaiUrl.hostname)) {
    throw new Error(`OPENAI_BASE_URL host not allowlisted: ${openaiUrl.hostname}`);
  }

  const localUrl = new URL(data.LOCAL_LLM_BASE_URL);
  if (
    data.NODE_ENV === 'production' &&
    localUrl.protocol !== 'https:' &&
    !ALLOWED_LOCAL_HOSTS.has(localUrl.hostname)
  ) {
    throw new Error('LOCAL_LLM_BASE_URL in production must use HTTPS or loopback private host');
  }

  const localEmbedUrl = new URL(data.LOCAL_EMBEDDINGS_BASE_URL);
  if (
    data.NODE_ENV === 'production' &&
    localEmbedUrl.protocol !== 'https:' &&
    !ALLOWED_LOCAL_HOSTS.has(localEmbedUrl.hostname)
  ) {
    throw new Error('LOCAL_EMBEDDINGS_BASE_URL in production must use HTTPS or loopback host');
  }

  if (data.NODE_ENV === 'production') {
    if (data.AI_MODE === 'mock') {
      throw new Error('Production mode refuses AI_MODE=mock');
    }
    if (data.EMBEDDING_PROVIDER === 'mock') {
      throw new Error('Production mode refuses EMBEDDING_PROVIDER=mock');
    }
    if (!data.ADMIN_REQUIRE_MFA) {
      throw new Error('Production mode requires ADMIN_REQUIRE_MFA=true');
    }
    if (!data.REDIS_URL) {
      throw new Error('Production mode requires REDIS_URL for shared rate limiting');
    }
    if (data.EMAIL_PROVIDER === 'dev_sink') {
      throw new Error('Production mode refuses EMAIL_PROVIDER=dev_sink');
    }
    if (data.EMAIL_PROVIDER === 'webhook') {
      if (!data.EMAIL_WEBHOOK_URL) {
        throw new Error(
          'Production mode requires configured transactional EMAIL_PROVIDER=webhook and EMAIL_WEBHOOK_URL',
        );
      }
      const emailUrl = new URL(data.EMAIL_WEBHOOK_URL);
      if (emailUrl.protocol !== 'https:') {
        throw new Error('EMAIL_WEBHOOK_URL must use HTTPS in production');
      }
    }
    if (
      data.SESSION_SECRET.includes('dev-') ||
      data.SESSION_SECRET.includes('replace-with') ||
      data.CSRF_SECRET.includes('dev-') ||
      data.CSRF_SECRET.includes('replace-with') ||
      data.ADMIN_MFA_ENCRYPTION_KEY.startsWith('0123456789abcdef') ||
      data.ADMIN_MFA_ENCRYPTION_KEY.includes('replace-with')
    ) {
      throw new Error('Production mode refuses placeholder development secrets');
    }
    if (data.AI_MODE === 'live' && data.LLM_PROVIDER === 'claude' && !data.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY required when AI_MODE=live and LLM_PROVIDER=claude');
    }
    if (data.AI_MODE === 'live' && data.EMBEDDING_PROVIDER === 'openai' && !data.OPENAI_API_KEY) {
      throw new Error('OPENAI_API_KEY required when AI_MODE=live and EMBEDDING_PROVIDER=openai');
    }
  }

  const tavilyAllowedDomains = data.TAVILY_ALLOWED_DOMAINS.split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  return {
    ...data,
    allowedOrigins,
    tavilyAllowedDomains,
  };
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = validateEnv();
  }
  return cachedEnv;
}

export function resetEnvCacheForTest(): void {
  cachedEnv = null;
}
