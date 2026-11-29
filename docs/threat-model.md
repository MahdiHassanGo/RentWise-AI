# RentWise AI — STRIDE Threat Model

## 1. Assets & Security Objectives
- **Canonical Property & Review Integrity**: Published listings, prices, availability, and moderation states in PostgreSQL.
- **User Credentials & Sessions**: Argon2id password hashes, TOTP admin MFA secrets, opaque session tokens, reset/verification tokens.
- **User Private Data**: Favorites, private chat sessions/messages, audit events, user profile/email.
- **Provider Credentials & Quotas**: Anthropic, OpenAI, Tavily, and Local Studio API keys; LLM token budgets.
- **Derived Vector Index**: LanceDB files on local volume (must contain only public non-PII listing content).

## 2. Trust Boundaries & Data Flows
1. **Browser <-> Next.js / Reverse Proxy**: Untrusted network. Protected by TLS in prod, strict CSP (`object-src 'none'`, `frame-ancestors 'none'`, no `unsafe-eval`), HttpOnly cookies.
2. **Next.js / Client <-> Express API (`/api/v1`)**: Untrusted inputs. Enforced via CORS allowlist, CSRF token + Origin validation, rate limiting, Zod strict parsing, 64 KiB body limit.
3. **Express API <-> PostgreSQL**: Runtime DB role restricted to DML; Prisma typed queries; owner/role checks inside service/repository methods.
4. **Express API <-> LanceDB**: Derived read/index boundary; single-writer outbox worker; SQL canonical recheck on every retrieved property ID.
5. **Express API <-> LLM / Search Providers**: Fixed server-configured base URLs; PII redaction before outbound calls; strict schema + numeric/citation verification on inbound LLM output; Tavily domain/protocol/IP blocklist.

## 3. STRIDE Analysis

| Component | Threat (STRIDE) | Abuse Case | Mitigations |
|---|---|---|---|
| Browser / UI | **Tampering / Info Disclosure (XSS)** | Malicious review or AI Markdown injects `<script>` or `javascript:` links. | React text escaping, `react-markdown` with `skipHtml`, strict `http:`/`https:` link allowlist, no remote images in chat, CSP defense-in-depth. |
| Auth / Session | **Spoofing / Elevation of Privilege** | Session fixation, credential stuffing, stolen cookie, privilege escalation via registration payload. | CSPRNG opaque tokens hashed in DB, rotation on login/MFA/reset, idle+absolute expiry, Argon2id, strict Zod schemas rejecting `role`, per-account+IP rate limits, TOTP MFA for prod admin. |
| API Routes | **Tampering / Elevation (IDOR, CSRF, Mass Assignment)** | User A accesses User B's chat/favorites/SSE stream; CSRF forces chat or account delete. | Owner-scoped queries returning 404 for unauthorized private IDs; CSRF token + Origin header on all state-changing cookie routes; `.strict()` Zod DTOs. |
| PostgreSQL | **Tampering / Info Disclosure (SQLi)** | Filter/sort query string injects SQL or leaks unpublished drafts. | Prisma typed queries, allowlisted sort enums, explicit `status` filtering on public routes, separate migration vs runtime DB roles. |
| LanceDB Vector Store | **Info Disclosure / Tampering** | Unpublished property or unapproved review remains in vector index and leaks into chat. | Outbox-driven atomic index sync; public-only index; canonical SQL recheck of `status` and eligibility before returning evidence. |
| LLM / RAG Pipeline | **Tampering / Repudiation / DoS (Prompt Injection, Hallucination, Cost Spike)** | Indirect prompt injection in review overrides rent or leaks system prompt; unbounded SSE loops drain API credits. | Delimited untrusted evidence blocks, system policy isolation, deterministic SQL cost engine, server-minted evidence IDs (`P1`/`R1`/`W1`), Zod + numeric verifier with safe fallback, per-user/global token caps & circuit breaker. |
| Tavily Web Search | **Tampering / Info Disclosure (SSRF, PII Leak)** | User query leaks PII to search engine or causes server to fetch internal metadata IP `169.254.169.254`. | Query redaction, fixed `api.tavily.com` host, no auto-fetch of result URLs, private/link-local IP blocklist, HTTPS-only result validation. |
| Indexing Worker & Logs | **Repudiation / Info Disclosure** | Secrets, session cookies, or full chat prompts written to logs. | Pino redaction paths (`req.headers.cookie`, `authorization`, `password`, `token`), structured append-only `AuditEvent` table without secrets. |
