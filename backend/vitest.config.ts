import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

function loadEnvMap(): Record<string, string> {
  const envPath = resolve(__dirname, '..', '.env');
  const map: Record<string, string> = {};
  try {
    const raw = readFileSync(envPath, 'utf-8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx === -1) continue;
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      map[key] = val;
    }
  } catch {
    // Fallback to process env (e.g. CI)
  }
  return map;
}

const fileEnv = loadEnvMap();
const testDbUrl =
  process.env.TEST_DATABASE_URL ??
  fileEnv.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  fileEnv.DATABASE_URL ??
  '';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20_000,
    env: {
      ...fileEnv,
      NODE_ENV: 'test',
      DATABASE_URL: testDbUrl,
      AI_MODE: 'mock',
      EMBEDDING_PROVIDER: 'mock',
      SIMILARITY_THRESHOLD: '0.25',
      LANCEDB_DIR: '/tmp/rw_vitest_lancedb',
      ALLOW_SYNTHETIC_DEMO: 'true',
      ADMIN_REQUIRE_MFA: 'false',
    },
  },
});
