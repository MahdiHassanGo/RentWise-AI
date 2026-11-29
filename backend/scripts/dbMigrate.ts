import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function resolveMigrationDatabaseUrl(): string {
  const explicitDirect = process.env.DIRECT_URL?.trim();
  if (explicitDirect) {
    return explicitDirect;
  }
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) {
    throw new Error('DATABASE_URL environment variable is required to run migrations.');
  }
  try {
    const parsed = new URL(raw);
    // Neon pooler endpoints (PgBouncer transaction mode) stall session-level pg_advisory_lock;
    // switch automatically to the non-pooler Neon host during schema migrations unless overridden.
    if (parsed.hostname.endsWith('.neon.tech') && parsed.hostname.includes('-pooler.')) {
      parsed.hostname = parsed.hostname.replace('-pooler.', '.');
      return parsed.toString();
    }
  } catch {
    // Fallback to raw DATABASE_URL if URL parsing fails
  }
  return raw;
}

function runPrismaMigrate(databaseUrl: string, cwd: string): number {
  const res = spawnSync('bun', ['run', 'prisma', 'migrate', 'deploy'], {
    cwd,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
    },
    stdio: 'inherit',
  });
  return res.status ?? 1;
}

async function main(): Promise<void> {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const backendDir = resolve(currentDir, '..');
  const targetUrl = resolveMigrationDatabaseUrl();

  let exitCode = runPrismaMigrate(targetUrl, backendDir);
  if (exitCode !== 0) {
    // Brief retry in case a serverless Postgres instance is resuming from suspend
    await new Promise((r) => setTimeout(r, 2500));
    exitCode = runPrismaMigrate(targetUrl, backendDir);
  }
  process.exit(exitCode);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

