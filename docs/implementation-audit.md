# RentWise AI — Architecture & Security Audit

Technical audit and remediation log across `backend/` and `client/`.

## 1. Identified Backend & RAG Defects

| ID | Location | Defect | Resolution |
|---|---|---|---|
| AUD-001 | `backend/src/llm/graph.ts:76-79` | `contextPropertyIds` branch bypassed SQL hard constraints (`neighborhood`, `bedrooms`, `maxTotalMonthlyCost`, `amenities`, `pets`) and returned `UNAVAILABLE` properties alongside `AVAILABLE` ones. | Filter `contextPropertyIds` strictly against extracted hard constraints and mark `eligibleForRecommendation` based on canonical `status === 'AVAILABLE'` + constraint satisfaction. |
| AUD-002 | `backend/src/llm/graph.ts:145-150` | `assembleEvidence` queried `AVAILABLE` and `UNAVAILABLE` without re-verifying recommendation eligibility against latest canonical PostgreSQL fields before ranking. | Re-verify canonical SQL rows and hard constraints in `assembleEvidence`; exclude `UNAVAILABLE` / `DRAFT` / `ARCHIVED` from `recommendations`. |
| AUD-003 | `backend/src/llm/verification/verifier.ts:64-106` | Used a single global `canonicalNumbers` set across all properties; failed to verify property-specific & field-specific prices, invalid inline citations (`[P99]`), unverified URLs, and lacked bounded repair before fallback. | Implemented per-property & per-field numeric matching, inline citation validity check, strict URL allowlist check, recommendation eligibility check, 1 bounded repair turn, and deterministic fallback. |
| AUD-004 | `backend/src/routes/chat.ts:152-157` | History query used `orderBy: { createdAt: 'asc' }, take: 20`, retrieving the oldest 20 messages instead of the latest 20 messages. | Query `orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20` and reverse in memory for chronological latest-20 ordering. |
| AUD-005 | `backend/src/llm/model.ts:344` | Assistant conversation history was injected as `SystemMessage('Prior assistant: ...')` instead of `AIMessage`, risking role confusion and missing redaction on history. | Use `AIMessage` for assistant turns and apply `redactPiiAndSecrets` to both history and current input. |
| AUD-006 | `backend/src/llm/graph.ts:47` | `AbortSignal` parameter on `runRentWiseChatGraph` was unused; embeddings, Tavily fetch, and LLM calls continued after client SSE disconnect. | Propagate `AbortSignal` per request via `AsyncLocalStorage` into embeddings, Tavily search, and LLM provider calls, cleaning up event listeners. |
| AUD-007 | `backend/src/routes/chat.ts:144-239` | Non-atomic `findFirst` check before `create` allowed concurrent duplicate requests with the same `Idempotency-Key` to double-invoke the LLM and race on `P2002`. | Added `PROCESSING` state to `ChatMessageStatus` and atomic transaction claim + singleflight coordination before LLM invocation. |
| AUD-008 | `backend/src/lib/embeddings.ts` & `vectorDB.ts` | Only `mock` and `openai` embeddings were implemented; no real local neural embedding provider or index drift check across model changes. | Added local `all-MiniLM-L6-v2` OpenAI-compatible embedding server (`127.0.0.1:8001/v1`) and manifest model/dimension/threshold validation + `IndexJob` outbox worker. |
| AUD-009 | `backend/src/llm/model.ts` vs `data/sft-*.jsonl` | SFT dataset used cited plain text (`[P1]`, `[R1]`) while live provider required JSON, creating train/inference mismatch. | Selected Option B: Added `CitedTextAdapter` converting validated cited prose into canonical `LLMChatOutput` without trusting LLM UUIDs/prices, plus augmented SFT validation. |
| AUD-010 | `backend/scripts/evaluate.ts:109` | Computed Hit Rate@5 under the label `recallAt5`. | Separated true `recallAt5`, `hitRate5`, `precisionAt5`, `mrr`, `ndcgAt5`, numeric accuracy, citation validity/completeness, and constraint violation rate. |

## 2. Identified Security & Frontend Defects

| ID | Location | Defect | Resolution |
|---|---|---|---|
| SEC-001 | `client/next.config.ts:8` | Production CSP used `"script-src 'self'"` without per-request nonce, which blocks Next.js inline hydration scripts in `next start`. | Added per-request nonce CSP in `client/src/middleware.ts` wired to `layout.tsx` and verified against `next start` in Chromium. |
| SEC-002 | `backend/src/config/env.ts` & `rateLimit.ts` | Production mode allowed missing `REDIS_URL` and default `ADMIN_MFA_ENCRYPTION_KEY` placeholder. | Enforce non-placeholder keys, `REDIS_URL`, and non-dev mail provider in production mode. |
| SEC-003 | `docs/security-matrix.md` | Used 2025 LLM category numbering instead of verified official OWASP LLM Top 10:2026 (`LLM05`–`LLM10`). | Updated to official OWASP Top 10:2025 and OWASP LLM Top 10:2026 identifiers. |
| UX-001 | `client/src/` & `backend/src/routes/properties.ts` | Customer-facing UI contained prohibited words (`Demo`, `Synthetic`) and basic CRUD styling. | Removed all prohibited customer-facing words, standardized illustrative notices, and redesigned UI with editorial PropTech hierarchy. |
