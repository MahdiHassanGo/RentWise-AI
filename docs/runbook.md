# RentWise AI — Operations Runbook

## 1. Local Development Setup
```bash
# Install dependencies (frozen lockfile once generated)
bun install

# Start Postgres + optional Redis via Docker Compose (or use local Postgres 18)
docker compose up -d db

# Run Prisma migrations and idempotent seed (120 properties, 720 reviews)
bun run --cwd backend db:migrate
bun run --cwd backend db:seed

# Bootstrap a development admin account (interactive / explicit env; never committed)
bun run --cwd backend admin:bootstrap

# Build LanceDB derived vector index (mock embeddings in local mock mode)
bun run --cwd backend vector:index

# Start backend (4000) & client (3000)
bun run dev
```

## 2. Database Migration & Least-Privilege Roles
- **Migration User**: Owns schema (`CREATE`, `ALTER`, `DROP`) used only by `prisma migrate deploy` in CI/release jobs.
- **Runtime User**: Granted `SELECT, INSERT, UPDATE, DELETE` only on application tables; cannot alter schema.
- **Backup & Restore Verification**:
  ```bash
  pg_dump --format=custom --no-owner "$DATABASE_URL" > backup.dump
  pg_restore --clean --if-exists --dbname="$RESTORE_TEST_DB_URL" backup.dump
  ```

## 3. Secret Rotation & Production Guardrails
- `NODE_ENV=production` refuses startup if `AI_MODE=mock`, if `SESSION_SECRET` / `CSRF_SECRET` are missing or `< 32` chars, if `CORS_ORIGIN` contains `*`, or if `ALLOW_SYNTHETIC_DEMO=true` is not explicitly isolated.
- Rotate `SESSION_SECRET` / `CSRF_SECRET` during maintenance window or via dual-key verification; rotate provider API keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `TAVILY_API_KEY`, `LOCAL_LLM_API_KEY`) in secret manager and restart API pods with graceful SIGTERM drain.

## 4. Incident Response & Circuit Breakers
- **Provider Outage / Cost Spike**: Circuit breaker opens after consecutive transient provider failures and returns HTTP `503` / SSE `error` event cleanly without hallucinating listing data.
- **Index Drift**: Check `GET /api/v1/admin/index-jobs`; re-run `POST /api/v1/admin/index-jobs/retry` or `bun run --cwd backend vector:index` to rebuild manifest atomically.
- **Account Deletion**: `DELETE /api/v1/account` requires password re-authentication + CSRF and cascades user sessions, favorites, and chat history while anonymizing/removing authored reviews per policy.
