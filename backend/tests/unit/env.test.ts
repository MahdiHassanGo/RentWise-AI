import { describe, expect, it } from 'vitest';
import { validateEnv } from '../../src/config/env';

const baseEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'development',
  PORT: '4000',
  APP_ORIGIN: 'http://localhost:3000',
  CORS_ORIGIN: 'http://localhost:3000',
  DATABASE_URL: 'postgresql://asif@localhost:5432/rentwise_dev?schema=public',
  SESSION_SECRET: 'a'.repeat(32),
  CSRF_SECRET: 'b'.repeat(32),
  ADMIN_MFA_ENCRYPTION_KEY: 'c'.repeat(64),
  AI_MODE: 'mock',
};

describe('validateEnv', () => {
  it('accepts valid development config', () => {
    const parsed = validateEnv(baseEnv);
    expect(parsed.AI_MODE).toBe('mock');
    expect(parsed.allowedOrigins).toEqual(['http://localhost:3000']);
  });

  it('rejects wildcard CORS_ORIGIN', () => {
    expect(() => validateEnv({ ...baseEnv, CORS_ORIGIN: '*' })).toThrow(/CORS_ORIGIN/);
  });

  it('rejects AI_MODE=mock in production', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        AI_MODE: 'mock',
        ADMIN_REQUIRE_MFA: 'true',
      }),
    ).toThrow(/refuses AI_MODE=mock/);
  });

  it('rejects missing ADMIN_REQUIRE_MFA in production', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        AI_MODE: 'live',
        EMBEDDING_PROVIDER: 'local_minilm',
        LLM_PROVIDER: 'claude',
        ANTHROPIC_API_KEY: 'sk-ant-test',
        REDIS_URL: 'redis://127.0.0.1:6379',
        EMAIL_PROVIDER: 'webhook',
        EMAIL_WEBHOOK_URL: 'https://mail.internal.example/send',
        ADMIN_REQUIRE_MFA: 'false',
      }),
    ).toThrow(/ADMIN_REQUIRE_MFA=true/);
  });

  it('rejects missing REDIS_URL and dev mail sink in production', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        AI_MODE: 'live',
        EMBEDDING_PROVIDER: 'local_minilm',
        LLM_PROVIDER: 'claude',
        ANTHROPIC_API_KEY: 'sk-ant-test',
        ADMIN_REQUIRE_MFA: 'true',
      }),
    ).toThrow(/REDIS_URL/);
  });

  it('rejects unallowlisted OPENAI_BASE_URL', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        OPENAI_BASE_URL: 'https://evil.example.com/v1',
      }),
    ).toThrow(/not allowlisted/);
  });

  it('accepts EMAIL_PROVIDER=disabled with OpenRouter live config in production', () => {
    const parsed = validateEnv({
      ...baseEnv,
      NODE_ENV: 'production',
      AI_MODE: 'live',
      LLM_PROVIDER: 'local',
      LOCAL_LLM_BASE_URL: 'https://openrouter.ai/api/v1',
      LOCAL_LLM_MODEL: 'nvidia/nemotron-3.5-lightning:free',
      LOCAL_LLM_API_KEY: 'sk-or-test',
      EMBEDDING_PROVIDER: 'openai',
      OPENAI_BASE_URL: 'https://openrouter.ai/api/v1',
      OPENAI_API_KEY: 'sk-or-test',
      EMBEDDING_MODEL: 'nvidia/nemotron-3.5-embed-1b:free',
      REDIS_URL: 'rediss://default:token@example.upstash.io:6379',
      EMAIL_PROVIDER: 'disabled',
      ADMIN_REQUIRE_MFA: 'true',
    });
    expect(parsed.EMAIL_PROVIDER).toBe('disabled');
  });

  it('rejects malformed CLI strings pasted into REDIS_URL', () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        REDIS_URL: 'redis-cli --tls -u redis://default:token@example.upstash.io:6379',
      }),
    ).toThrow(/REDIS_URL must be a valid/);
  });
});
