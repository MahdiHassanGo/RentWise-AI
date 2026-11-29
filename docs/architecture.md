# RentWise AI — Architecture & ADRs

## 1. System Overview

RentWise AI is an evidence-grounded rental property decision assistant built with a clean **Next.js App Router (`client/`)** + **Express 5 TypeScript (`backend/`)** architecture, backed by **PostgreSQL** (canonical relational store + server-side sessions + outbox) and **LanceDB** (derived public listing vector index).

```
[Browser / Next.js Client]
        |  Same-origin /api/v1/* (prod proxy) or explicit allowlisted CORS (dev)
        |  HttpOnly Session Cookie + X-CSRF-Token + CSP Nonce
        v
[Express 5 API (`backend/`)]
   |-- Security Middleware: Helmet, CORS allowlist, Request ID, Rate Limiter, CSRF, AuthN/AuthZ
   |-- Thin Routes & Controllers (Zod strict validation, 64 KiB JSON cap)
   |-- Services (Deterministic Cost Engine, Preference Ranking, Moderation, Review Summary, Chat Orchestrator)
   |-- Repositories (Prisma ORM, owner-scoped & role-scoped queries, Outbox)
   |-- AI / RAG Pipeline (LangGraph: Redact -> Intent/Filter Zod -> SQL Hard Filter -> LanceDB Top-K -> Tavily Conditional Fallback -> Scoring -> LLM Provider -> Output Verifier)
        |                     |                        |
        v                     v                        v
  [PostgreSQL]           [LanceDB]             [External/Local LLM & Search]
  (Canonical DB,         (Derived Public       (Mock / Anthropic Claude /
   Sessions, Audit,       Listing Index;        OpenAI Embeddings / Tavily /
   Outbox)                no PII/private data)  Local Qwen3 via Studio API)
```

## 2. Trust Boundaries

1. **Browser <-> Edge/Proxy <-> Express API**: Untrusted client input. Enforced via Zod strict schemas, Content-Type validation, 64 KiB body limit, CSRF double-submit/session-bound token + `Origin` verification, HttpOnly/SameSite=Lax cookies (`__Host-` in HTTPS prod), and strict CSP.
2. **Express API <-> PostgreSQL**: Least-privilege runtime DB role (DML only, no DDL); migrations run via separate migration role/CLI. Parameterized Prisma queries only.
3. **Express API <-> LanceDB**: Derived public-only index (`AVAILABLE` and permitted `UNAVAILABLE` public records). Never stores PII, private chats, or unapproved reviews. Every retrieved ID is re-verified in canonical PostgreSQL before serving.
4. **Express API <-> LLM / Embeddings / Tavily Providers**: Untrusted model output and external search snippets. Server-only API keys and fixed allowlisted base URLs. Strict output schema validation (Zod), server-minted evidence IDs (`P1`, `R1`, `W1`), deterministic cost arithmetic, and safe fallback on verification failure.
5. **Admin / ML Operator <-> Studio Training UI**: Local/private only, never exposed publicly. Training artifacts (`sft-*.jsonl`) kept strictly disjoint from runtime database and evaluation test sets.

## 3. Architectural Decision Records (ADRs)

### ADR-001: Package Manager & TypeScript Runtime
- **Decision**: Use **Bun 1.4.2** (`bun` workspace / package manager) with Node.js 22 LTS / Bun compatible TypeScript (`strict: true`).
- **Rationale**: Spec mandates Bun with pinned version and frozen lockfile (`bun.lock`). Express 5 (`express@^5.1.0`), Prisma (`@prisma/client` + `prisma`), Zod (`zod`), LangChain/LangGraph (`@langchain/core`, `@langchain/langgraph`), and `@lancedb/lancedb` run cleanly on Node 22 / Bun.

### ADR-002: Money Representation (Integer Major vs Minor Units)
- **Decision**: Store money in **integer minor units (paisa, 1 BDT = 100 paisa)** in PostgreSQL (`BigInt` or `Int` — since BDT rental amounts fit well within 32-bit `Int` up to 21M BDT, `Int` in paisa is safe up to 21,474,836.47 BDT; we use `Int` with `CHECK >= 0` or `BigInt` serialized cleanly, actually `Int` in minor units up to 20M BDT or `BigInt` — let's use `Int` with explicit documentation and `CHECK` upper bound or `Decimal(14,2)`? Spec says: *"Seed uses integer BDT major units; use Decimal or integer minor units consistently in DB/API (if integer minor units chosen, multiply seed amounts by 100 explicitly; never float for money)."*). Let's use **integer minor units (`Int` in paisa, `seedAmount * 100`)** across DB and internal APIs, with explicit currency metadata (`currency: "BDT"`, `minorUnitFactor: 100`) and server-side formatting helpers so floating-point arithmetic is impossible.
- **Consequences**: Seed loader multiplies `monthlyRent`, `serviceCharge`, `estimatedMonthlyUtilities`, `securityDeposit`, `oneTimeFee` by `100`. All cost formulas operate purely in integer minor units.

### ADR-003: Server-Side Sessions in PostgreSQL
- **Decision**: Implement opaque CSPRNG 32-byte session tokens stored as SHA-256 hashes in PostgreSQL `Session` table, bound to `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` (HTTPS prod, `__Host-rw_session` in HTTPS prod; `rw_session` on localhost dev).
- **Rationale**: Meets OWASP ASVS 5.0 Level 2 session management (instant revocation, rotation on login/privilege change, idle 30m + absolute 24h expiry, zero JWT secret/localStorage exposure).

### ADR-004: Deterministic Cost Engine & Two-Stage Grounded RAG
- **Decision**: All `totalMonthlyCost` and `estimatedMoveInCost` computations are performed deterministically on the server from canonical PostgreSQL fields. The LangGraph pipeline uses a two-stage contract: (1) extract/validate structured filters (`Zod`), run SQL hard filters, retrieve via LanceDB over eligible IDs; (2) generate response with server-minted evidence IDs (`[P1]`, `[R1]`, `[W1]`), then verify every cited ID and numeric claim before buffered SSE streaming (`meta`, `sources`, `text`, `done`, `error`).
- **Rationale**: Eliminates hallucinated prices, unauthorized listing leakage, and unverified citations. Works identically across `AI_MODE=mock`, `LLM_PROVIDER=claude`, and `LLM_PROVIDER=local` (Qwen3-4B base/QLoRA).

### ADR-005: Design System & Accessibility Architecture
- **Decision**: Follow the prompt's visual palette (`#0D9488` deep teal primary, `#0F172A` dark navy ink/dark surface, `#F8FAFC` off-white canvas, `#F59E0B` amber accent) paired with `Plus Jakarta Sans` + `Inter` (via `next/font/google` or local fallback), semantic CSS variables for light/dark themes, Lucide SVG icons, 6 original architectural SVG illustrations, and WCAG 2.2 AA compliance (4.5:1 contrast, visible focus rings, `prefers-reduced-motion`, 44x44px touch targets, semantic landmarks).
