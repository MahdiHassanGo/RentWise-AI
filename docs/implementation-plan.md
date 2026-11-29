# RentWise AI — Engineering Roadmap & Verification Gates

## Milestones & Verification Criteria

- **Milestone 0 (Design & Contracts)**:
  - Architecture: `docs/architecture.md`, `docs/decisions.md`, `docs/threat-model.md`, `docs/security-matrix.md`, `docs/api.openapi.yaml`, `docs/implementation-plan.md`, `docs/ai-evaluation.md`, `docs/runbook.md`.
  - Gate: Runtime versions verified (Bun 1.4.2, Node 22.21.1, Python 3.13.5, PostgreSQL 18.4); architecture and threat model complete.
- **Milestone 1 (Foundation, DB & Seeding)**:
  - Scope: `backend/` & `client/` strict TypeScript workspace, `.env.example`, `compose.yaml`, `.github/workflows/ci.yml`, Prisma schema + migrations + check constraints + indexes, idempotent `prisma/seed.ts` (120 properties / 720 reviews, BDT minor units), health endpoints (`/api/v1/health/live`, `/api/v1/health/ready`), Helmet, restricted CORS, Pino redacted logger, centralized error handler.
  - Gate: Typecheck, lint, migration, repeat seed check (120/720 unchanged), health endpoints return 200.
- **Milestone 2 (Auth, RBAC, Core Domain APIs)**:
  - Scope: Argon2id auth, PostgreSQL sessions, CSRF + Origin checks, MFA (TOTP) support for admin, email verification & password reset, `bootstrap-admin.ts`, property browse/filter/sort/pagination, deterministic cost & comparison API, favorites, review submission & admin moderation, outbox index jobs, audit trail.
  - Gate: Integration tests verifying auth, IDOR/BOLA negatives, CSRF/CORS rejection, SQLi benign inputs, cost calculations, and moderation.
- **Milestone 3 (Frontend Marketplace & Accessibility)**:
  - Scope: Next.js App Router pages (`/`, `/properties`, `/properties/[id]`, `/compare`, `/chat`, `/saved`, `/login`, `/register`, `/account`, `/admin`), editorial photography, dark/light tokens, accessible filter drawer, cost breakdown, comparison table, admin moderation/CRUD dashboard.
  - Gate: `next build` & `tsc` clean; Playwright E2E core journeys + mobile (375px) + dark mode + axe-core WCAG 2.2 AA accessibility smoke tests pass.
- **Milestone 4 (Vector Index, LangGraph RAG, SSE Chat & Review Summary)**:
  - Scope: `scripts/vectorIndex.ts` (LanceDB public-only derived index, manifest, awaited batch writes), LangGraph RAG pipeline (`graph.ts`, `model.ts`, `tools.ts`, `prompts/`), Tavily conditional web fallback (SSRF-hardened), buffered SSE endpoint (`meta`, `sources`, `text`, `done`, `error`) with idempotency & cancellation, ReviewSummary singleflight + 7-day TTL + immediate invalidation on moderation.
  - Gate: Indexer count/version verified, deterministic `eval-cases.json` (48/48) pass, fake-provider & failure/cancellation/cross-user SSE tests pass.
- **Milestone 5 (Ranking, Verification, Security Hardening & Evaluation)**:
  - Scope: Normalized multi-criteria decision-support ranking with per-criterion explanations, response verifier + bounded repair + deterministic fallback, OWASP Top 10:2025 + LLM Top 10:2026 test suite (XSS, prompt injection, poisoned reviews, SSRF, rate limits), `scripts/evaluate.ts`, security matrix updated with real evidence.
  - Gate: All security & AI verification tests pass; no unresolved high/critical issues.
- **Milestone 6 (ML Engineering & QLoRA Workflow)**:
  - Scope: `ml/README.md`, `ml/scripts/validate_datasets.py`, `ml/scripts/evaluate_models.py`, `ml/configs/qlora-qwen3-4b.yaml`, `ml/model-card.md`, `ml/reports/eval-report.md`, `LLM_PROVIDER=local` OpenAI-compatible client adapter.
  - Gate: Dataset validation & zero cross-split leakage verified; offline evaluation recorded in `ml/reports/live-evaluation.md`, CUDA training scripts ready for NVIDIA GPUs.
- **Milestone 7 (Production Docker, Vercel Serverless & Operations)**:
  - Scope: Multi-stage non-root `backend/Dockerfile` & `client/Dockerfile`, Vercel serverless integration (`backend/src/vercelApp.ts`, `backend/api/index.mjs`, `backend/vercel.json`), production `compose.yaml` profile refusing demo/mock mode, `docs/runbook.md` backup/restore/rotation checks.
  - Gate: Production config validation tests pass; full test suite green; live deployment verified.
