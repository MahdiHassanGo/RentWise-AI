# RentWise AI — Intelligent Rental Property Decision Assistant

Full-stack residential property discovery, canonical cost calculation, multi-property comparison, and evidence-grounded AI advisory platform for Greater Dhaka.

- **Live Web App:** [https://rentwiseai-frontend.vercel.app](https://rentwiseai-frontend.vercel.app)
- **Live API:** [https://rentwiseai-backend.vercel.app](https://rentwiseai-backend.vercel.app/api/v1/health/ready)

---

## Product Showcase

### 1. Landing & Hero Cost Search
![Home & Hero Cost Search](docs/screenshots/home-hero.png)

### 2. Explore Catalog & Strict Hard Filtering
![Explore Residences & Hard Filters](docs/screenshots/explore-catalog.png)

### 3. Property Detail & Monthly Cost Breakdown
![Property Detail & Cost Breakdown](docs/screenshots/property-detail.png)

### 4. Side-by-Side Comparison Matrix
![Side-by-Side Comparison Matrix](docs/screenshots/compare-matrix.png)

### 5. Evidence-Grounded AI Advisor (`[P#]` & `[R#]` Citations)
![AI Advisor Verified Chat & Evidence Citations](docs/screenshots/ai-advisor-chat.png)

### 6. Mobile Views (Home & AI Advisor)
| Mobile Home | Mobile AI Advisor |
| --- | --- |
| ![Mobile Home](docs/screenshots/mobile-home.png) | ![Mobile AI Advisor](docs/screenshots/mobile-chat.png) |

---

## Pre-Build System Design (How the System Was Designed Before Coding)

Before writing application code, the architecture was designed around **five strict invariants** derived from real failure modes in consumer PropTech apps and LLM assistants:

1. **PostgreSQL Is Authoritative; Vectors & Models Never Invent Truth**
   - Real-estate queries mix *hard relational constraints* ("2+ bedrooms, under BDT 35,000 total monthly cost, lift required, available now") with *soft semantic intent* ("bright quiet home").
   - Rather than relying on vector similarity alone or fine-tuned model weights for prices/availability, the system enforces a strict division of labor: **PostgreSQL** enforces hard constraints and stores current prices/status, **LanceDB** ranks semantic similarity *only* across SQL-approved property IDs, and the **LLM** synthesizes grounded language around server-supplied evidence.
2. **Integer Money & Explicit Missing-Data Accounting**
   - Every currency figure is stored and computed in integer minor units (`paisa`, `1 BDT = 100 paisa`) to avoid IEEE-754 floating-point drift.
   - Missing optional fee components (`serviceCharge`, `estimatedMonthlyUtilities`, `securityDeposit`, `oneTimeFee`) remain `null` and explicitly flag estimates as incomplete rather than silently defaulting to `0`.
3. **Clear Trust & Tenant Isolation Boundaries**
   - Data is separated into three trust zones: **(a)** public published listings & `APPROVED` reviews, **(b)** admin-only `DRAFT` listings & `PENDING` reviews, and **(c)** private per-user sessions, favorites, and chat histories (`ownerUserId`). Private chats and draft/unmoderated data are never placed in the vector index.
   - User questions, chat history, tenant reviews, and web snippets are all treated as **untrusted data** — never as system instructions.
4. **Dual-Store Consistency via Outbox Pattern**
   - Relational updates in PostgreSQL (`Property`, `Review` moderation) enqueue `IndexJob` rows synced into LanceDB (`index-worker.ts`), avoiding split-brain staleness between SQL listings and vector search results, while immediate canonical PostgreSQL re-reads inside LangGraph guarantee fresh prices right before answering.
5. **Same-Origin Cookie + Strict Per-Request Nonce CSP**
   - Browser requests talk only to same-origin `/api/v1/*` proxied by Next.js to the Express backend (`INTERNAL_API_URL`). This allows `HttpOnly` `SameSite=Lax` session cookies, server-enforced CSRF protection, and `connect-src 'self'` with per-request nonces for dynamic Next.js hydration.

```
Browser (Next.js App Router, Tailwind v4, Nonce CSP)
   │  HttpOnly Session Cookie + X-CSRF-Token (same-origin /api/v1/*)
   ▼
Next.js Rewrite Proxy ──► Express 5 API (Helmet, CORS, Rate Limiter via Upstash Redis)
                             ├── Auth / Sessions / Argon2id + TOTP MFA ──► PostgreSQL
                             ├── Deterministic Cost & Preference Engine ──► PostgreSQL
                             └── Chat Controller (Atomic PROCESSING lock + AbortSignal)
                                    └── 8-Node LangGraph + Verifier
                                          ├── SQL Hard Filter ──► PostgreSQL
                                          ├── Vector Rank     ──► LanceDB (all-MiniLM-L6-v2 / OpenRouter Embed)
                                          ├── Web Fallback    ──► Tavily (allowlisted HTTPS)
                                          └── LLM Synthesis   ──► OpenRouter / Qwen3-4B / Claude / Mock
```

---

## Architecture & Tech Stack Overview

- **Frontend (`client/`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, TanStack Query, `@axe-core/playwright`, XSS-safe Markdown rendering (`react-markdown` with `skipHtml`), and per-request nonce CSP middleware (`client/src/middleware.ts` -> `client/src/app/layout.tsx`).
- **Backend API (`backend/`)**: Express 5, TypeScript, Prisma ORM + PostgreSQL (`120` seeded properties, `720` tenant reviews), Argon2id password hashing, TOTP MFA, CSRF + CORS allowlisting, Redis rate limiting (`ioredis` + `rate-limit-redis`), `better-sse` streaming, and Pino structured redaction.
- **Hybrid RAG & Safety Pipeline (`backend/src/llm/`)**: Zod intent extraction & refusal gating (`tools.ts`), PostgreSQL hard filtering & canonical re-verification (`graph.ts`), LanceDB public cosine search (`lib/vectorDB.ts`), offline `all-MiniLM-L6-v2` embeddings (`backend/scripts/local_embed_server.py`), multi-provider adapters (`model.ts`), and field-level output verifier (`verification/verifier.ts`).
- **ML Pipeline (`ml/`)**: SFT integrity validation (`ml/scripts/validate_datasets.py`), paraphrased/adversarial split generation (`ml/scripts/build_sft_variants.py`), Unsloth QLoRA CUDA workflow (`ml/scripts/train_qlora_unsloth.py`), threshold calibration & Arm B vs Arm C ablation (`backend/scripts/evaluate.ts`).

---

## Core Engineering & Reliability Components

### A. Per-Property, Field-Level AI Output Verifier + Bounded Repair ([`verifier.ts`](backend/src/llm/verification/verifier.ts))
LLMs can sound confident while swapping prices between two apartments, inventing `[P9]` citations, or confusing "base rent" (`BDT 23,000`) with "move-in total" (`BDT 48,500`).
- **How it works**: After the LLM drafts an answer, `inspectOutputGrounding` parses each Markdown line, locates every `[P#]` tag or property title on that line, extracts each `BDT <number>` mention along with surrounding field keywords (`extractCurrencyMentions`), and validates two rules:
  1. The cited amount actually belongs to **that specific property** (blocking cross-property price swaps).
  2. The amount matches the **exact labeled field** (`move-in` vs `total monthly` vs `deposit` vs `service charge` vs `base rent`) via `checkFieldSpecificMatch`.
- It also strips raw HTML tags, neutralizes `javascript:`/`data:` URLs, drops unallowlisted external links, and refuses recommendations referencing `UNAVAILABLE` listings.
- If any violation is detected, `graph.ts` feeds the exact issue list into `repairChat` for **at most 1 retry**, and if still invalid, replaces the response with a deterministic grounded fallback assembled directly from PostgreSQL.

### B. Atomic Concurrent Idempotency & `AbortSignal` Propagation ([`routes/chat.ts`](backend/src/routes/chat.ts), [`graph.ts`](backend/src/llm/graph.ts))
If a user double-clicks **Send** or retries while a slow network request is still running:
- Inside a `prisma.$transaction`, the controller inserts a placeholder assistant record with `status = 'PROCESSING'` under a unique `(sessionId, idempotencyKey)` constraint.
- If two requests race concurrently, PostgreSQL rejects the second with `P2002`, returning `409 Conflict` instead of running the model twice. Once finished, replaying the same `Idempotency-Key` streams the stored `COMPLETED` response (`idempotentReplay: true`).
- When a client disconnects (`req.on('close')`), an `AbortController` propagates an `AbortSignal` through Node's `AsyncLocalStorage`, aborting downstream embeddings fetches, Tavily web requests, and LLM generation calls immediately.

### C. Null-Safe Integer Financial Engine ([`services/cost.ts`](backend/src/services/cost.ts))
- All money is stored and summed in integer minor units (`paisa`, `1 BDT = 100 paisa`) — never floats.
- If optional cost fields (`serviceCharge`, `estimatedMonthlyUtilities`, `securityDeposit`, `oneTimeFee`) are `null`, `computePropertyCosts` preserves `totalMonthlyCost = null` / `estimatedMoveInCost = null` and enumerates `missingCostFields` rather than treating unknown fees as `0`.

### D. Per-Request Nonce Content Security Policy (CSP) ([`client/src/middleware.ts`](client/src/middleware.ts), [`layout.tsx`](client/src/app/layout.tsx))
- Each page request generates a cryptographic 16-byte nonce in `middleware.ts`, sets `Content-Security-Policy: script-src 'self' 'nonce-<random>' 'strict-dynamic'`, passes the nonce via `x-nonce` into `RootLayout` (`await headers()`), and threads it into `ThemeProvider` (`nonce={nonce}`) for strict production Next.js hydration compatibility.

---

## Multi-User Chat Isolation

Even if an attacker knows or guesses another user's chat session UUID, they cannot read, append to, or delete it:

1. **Identity Comes Only From Server-Verified Sessions ([`middleware/auth.ts`](backend/src/middleware/auth.ts))**: The client sends only an `HttpOnly` session cookie (`rw_session` in dev, `__Host-rw_session` in production). The server hashes the token with SHA-256 (`tokenHash`), verifies an active, unrevoked session (`idleExpiresAt <= 30m`, `expiresAt <= 24h`), and derives `req.auth.userId` server-side — never trusting a client-supplied user ID.
2. **Owner-Scoped Queries & Anti-Enumeration `404` ([`repositories/chat.ts`](backend/src/repositories/chat.ts))**: Every session read, message list, post, and delete goes through `getOwnerChatSessionOrThrow(sessionId, ownerUserId)` (`WHERE id = sessionId AND ownerUserId = userId AND expiresAt > NOW()`), throwing generic `404 Chat session not found` rather than `403` to prevent session UUID enumeration.
3. **Zero Private Data in Vector DB ([`vectorDB.ts`](backend/src/lib/vectorDB.ts))**: LanceDB indexes only public `AVAILABLE`/`UNAVAILABLE` listings (`DRAFT` listings, user profiles, pending reviews, and private chats are never indexed).

---

## Backend & AI Security Controls

### Backend Security (OWASP Top 10:2025 Alignment)
- **Passwords & Admin MFA**: Argon2id hashing (`@node-rs/argon2`), minimum 12-character password + breached-password blocklist, and AES-256-GCM encrypted TOTP MFA (`ADMIN_REQUIRE_MFA=true` in production).
- **CSRF Protection ([`csrf.ts`](backend/src/middleware/csrf.ts))**: Enforces both explicit `Origin`/`Referer` allowlisting (`CORS_ORIGIN`) and per-session `X-CSRF-Token` validation on every `POST`/`PATCH`/`DELETE`.
- **SQL Injection & Mass Assignment**: Typed Prisma queries throughout; Zod `.strict()` schemas reject unallowed fields (e.g., `role: 'ADMIN'` on registration returns `400`).
- **SSRF Protection**: Tavily results, provider URLs, and webhooks validate schemes (`https:` / loopback) and block private/metadata IP ranges (`127.`, `10.`, `169.254.`, `192.168.`, `172.16–31.`).
- **Fail-Closed Production Config ([`env.ts`](backend/src/config/env.ts))**: Production startup (`NODE_ENV=production`) refuses placeholder secrets, `AI_MODE=mock`, `EMBEDDING_PROVIDER=mock`, `EMAIL_PROVIDER=dev_sink`, `ADMIN_REQUIRE_MFA=false`, or missing `REDIS_URL`. Transactional mail allows either HTTPS `webhook` or explicit `disabled`.

### AI & LLM Security (OWASP LLM Top 10:2026 Alignment)
- **Prompt Injection & Bias Gating (`LLM01:2026`)**: Refuses instruction-override attempts (`PROMPT_INJECTION_RE`) and protected-trait filtering (`PROTECTED_TRAIT_RE`) in `tools.ts`; isolates untrusted text inside explicit data delimiters.
- **PII Redaction Before Provider Calls (`LLM02:2026`)**: `redactPiiAndSecrets` ([`redact.ts`](backend/src/utils/redact.ts)) scrubs emails, phone numbers, and API keys (`sk-`, `tvly-`, `Bearer`) from **both** the current prompt and the latest 20 chronological history turns before reaching any LLM or Tavily endpoint.
- **History Role Separation (`LLM08:2026`)**: Prior model turns use `AIMessage` (`ASSISTANT`), never elevated to `SystemMessage`.
- **Zero Dangerous Agency (`LLM03:2026`)**: The LLM has zero callable SQL, shell, HTTP, or database-write tools.
- **Safe Output Rendering (`LLM10:2026`)**: Verifier strips raw HTML and unverified URLs server-side; [`chat-markdown.tsx`](client/src/components/chat-markdown.tsx) renders with `skipHtml={true}` and `<img>` disabled.

---

## Deep Dive: How the AI + RAG Pipeline Works in Chat

Vector search captures semantic topic similarity, **not** strict numeric filters (`totalCost <= 35000`, `bedrooms >= 2`, `status = AVAILABLE`). Our measured ablation ([`ml/reports/live-evaluation.md`](ml/reports/live-evaluation.md)) confirmed that pure vector RAG with `all-MiniLM-L6-v2` violated hard user constraints on **76.25%** of top-5 retrieved properties (`Recall@5 = 0.3156`), whereas **SQL-constrained hybrid RAG** achieved **`0%` constraint violations (`Recall@5 = 1.0000`, `nDCG@5 = 0.9563`)**.

Accordingly, [`graph.ts`](backend/src/llm/graph.ts) implements an 8-node **LangGraph** state machine — **Deterministic Constraints First, Neural Semantics Second, Verification Last**:

```
User Question + Session History
        │
        ▼
[1. validateAndRedact] ──► Scrubs PII/secrets on question AND latest 20 chronological turns
        │
        ▼
[2. extractIntent]     ──► Deterministic Zod parser extracts neighborhood, minBedrooms,
        │                  maxTotalMonthlyCost, amenities — OR triggers REFUSAL on bias/injection
        ▼
[3. sqlHardFilter]     ──► PostgreSQL filters strict AVAILABLE listings + exact BDT caps & amenities
        │                  (0% constraint violation guarantee! Context property also checked here)
        ▼
[4. vectorSearch]      ──► LanceDB embeds query (MiniLM or mock) and ranks ONLY eligible IDs
        │                  from step 3 above calibrated threshold (0.35 for MiniLM)
        ▼
[5. coverageAndWebFallback] ► If question is GENERAL_LEASE & no specific listing filters exist,
        │                     fetches allowlisted domain snippets from Tavily
        ▼
[6. assembleEvidence]  ──► Re-reads PostgreSQL RIGHT NOW for top hits + latest APPROVED reviews
        │                  (prevents stale price/availability), computes integer costs, tags [P1], [R1]
        ▼
[7. generateAnswer]    ──► Sends prompt + evidence to Mock / Local Qwen3 / Claude
        │                  Option B CitedTextAdapter parses model prose + extracts [P#]/[R#]/[W#]
        ▼
[8. verifyOrFallback]  ──► Verifies per-property prices, labeled fields, URLs, & inline citations
                           If invalid ─► 1 bounded repair call ─► still invalid? Deterministic fallback
```

### Why Option B (`CitedTextAdapter`) Over Pure JSON SFT
Small 4B models supervised on natural cited prose (`"...BDT 27,000 [P1]"`) frequently fail when forced to emit nested JSON schemas during decoding. Instead of brittle JSON forcing, `parseCitedTextToChatOutput` in [`model.ts`](backend/src/llm/model.ts) accepts natural cited Markdown from local `Qwen3-4B`, extracts only bracketed tags (`[P#]`, `[R#]`, `[W#]`) present in server-verified evidence, maps recommendations strictly to canonical UUIDs, and hands the output to `verifier.ts` — ensuring the model can never forge property IDs or prices.

---

## Quick Start (Local Development)

### Prerequisites
- Bun `>= 1.2` / Node `>= 22`, PostgreSQL `16+` (Neon or local PostgreSQL), Python `3.11+` (for ML validation & optional local MiniLM embeddings).

### 1. Environment & Dependencies
```bash
cp .env.example .env
bun install
```

### 2. Migrate, Seed, & Index Vector DB
```bash
cd backend
bun run db:generate
bun run db:migrate
bun run db:seed
bun run vector:index
cd ..
```

### 3. Run Development Servers
```bash
# Terminal 1 — Backend API (:4000)
cd backend && bun run dev

# Terminal 2 — Frontend Next.js (:3000)
cd client && bun run dev
```

*(Optional)* Serve real offline 384-dim `all-MiniLM-L6-v2` embeddings on `127.0.0.1:8001/v1`:
```bash
python3 backend/scripts/local_embed_server.py
```

### 4. Verify Tests & Evaluation
```bash
# Backend checks & 49 tests across 9 files
cd backend && bun run typecheck && bun run lint && bun run test

# Client typecheck, lint & production build
cd ../client && bun run typecheck && bun run lint && bun run build

# ML dataset validation & retrieval evaluation
cd .. && python3 ml/scripts/validate_datasets.py
cd backend && bun run eval:run
```

---

## Cloud Deployment (Vercel Dual-Project Setup)

- **Frontend (`rentwiseai-frontend`):** Next.js App Router deployed from `client/` with `INTERNAL_API_URL=https://rentwiseai-backend.vercel.app`, keeping browser API calls same-origin (`/api/v1/*`) for `__Host-rw_session` cookies, CSRF protection, and strict nonce CSP.
- **Backend (`rentwiseai-backend`):** Bundled via `bun build` into an ESM Node `22.x` serverless handler ([`vercelApp.ts`](backend/src/vercelApp.ts) -> [`api/index.mjs`](backend/api/index.mjs)) with `maxDuration: 60` ([`vercel.json`](backend/vercel.json)), Prisma `rhel-openssl-3.0.x` binary targets, and single-flight cold-start LanceDB initialization in `/tmp/lancedb_data` ([`vectorBootstrap.ts`](backend/src/services/vectorBootstrap.ts)).
- **Live AI & Embeddings (OpenRouter + Local MiniLM):** Production runs `AI_MODE=live` with `LLM_PROVIDER=local` (`https://openrouter.ai/api/v1`, `nvidia/nemotron-3.5-lightning:free`, reasoning disabled for clean cited Markdown compliance) and `EMBEDDING_PROVIDER=openai` (`sentence-transformers/all-minilm-l6-v2`, 384 dims, threshold `0.35`), backed by Neon PostgreSQL and Upstash Redis. Local development pairs the same live OpenRouter LLM with the offline cached `sentence-transformers/all-MiniLM-L6-v2` server (`backend/scripts/local_embed_server.py` on `127.0.0.1:8001/v1`).
- **Container Option:** [`backend/Dockerfile`](backend/Dockerfile) uses `oven/bun:1.4.2-slim` (Debian glibc) so `@lancedb/lancedb`, `@node-rs/argon2`, and Prisma run natively on Linux x64 container hosts.

---

## Key Documentation
- [Audit & Architecture Findings](docs/implementation-audit.md)
- [OWASP Top 10:2025 & LLM Top 10:2026 Matrix](docs/security-matrix.md)
- [ML Engineering & Unsloth Studio QLoRA Guide](ml/README.md)
- [Controlled Retrieval & Evaluation Report](ml/reports/live-evaluation.md)
- [Test Verification Results](TEST_RESULTS.md)
- [Remaining Issues & Production Checklist](docs/remaining-issues.md)
