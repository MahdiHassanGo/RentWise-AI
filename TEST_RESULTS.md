# RentWise AI — Verification & Test Execution Record

Every result below was directly observed on `2026-11-29`. Checks requiring unavailable GPU, Docker daemon, CLI scanners, or paid external keys are honestly reported as **`NOT RUN`**.

---

## 1. Automated Software & Security Test Suites

| Check | Exact Command | Outcome | Observed Evidence |
|---|---|---|---|
| **Backend Static Checks** | `cd backend && bun run typecheck && bun run lint` | **PASS** | `tsc --noEmit` & `eslint src prisma scripts tests`: exit code `0`, 0 errors/warnings |
| **Backend Test Suite (Unit + Integration + Phase 1 + OWASP)** | `cd backend && bun run test` | **PASS (`6` files, `30/30` tests)** | `ai-rag.test.ts` (5/5), `api-core.test.ts` (5/5), `phase1-fixes.test.ts` (5/5), `owasp-suite.test.ts` (4/4), `cost-ranking.test.ts` (5/5), `env.test.ts` (6/6) |
| **Client Prohibited Terms Scan** | `grep -rnE -i "(demo\|synthetic)" client/src client/public` | **PASS (`0` UI copy hits)** | Only image asset path `/images/demo/...svg` & internal API schema flags (`isSynthetic`, `SYNTHETIC`) match |
| **Frontend Static Checks & Prod Build** | `cd client && bun run typecheck && bun run lint && bun run build` | **PASS** | `tsc --noEmit`, `eslint src`, `next build` (13 routes compiled clean, Middleware `34.6 kB`) |
| **Playwright E2E + WCAG 2.2 AA + Prod CSP Nonce + Mobile** | `PW_SCREENSHOT_DIR=... ./client/node_modules/.bin/playwright test` (against live `backend` `:4000` & prod `next start` `:3000`) | **PASS (`2/2` suites, `5.1s`)** | Home, Explore filters, Detail breakdown, Compare toggle, Dark mode toggle, Register->Save->Chat SSE streaming->RecommendedCards->Logout; **0 Axe WCAG 2.2 AA violations**, **0 CSP/page/JS errors**, **0 horizontal overflow at 375px** |
| **Production CSP Header Check** | `curl -sI http://127.0.0.1:3000/` (on `next start`) | **PASS** | Emits per-request random nonce: `script-src 'self' 'nonce-...' 'strict-dynamic'` |
| **Visual Screenshot Audit** | Read rendered PNGs (`desktop-home`, `desktop-explore`, `desktop-detail`, `desktop-compare`, `desktop-chat`, `mobile-home`, `mobile-chat`) | **PASS** | Crisp layouts, zero text overlap, single-line buttons, rendered property cards & SVGs |
| **Vector Indexing (LanceDB)** | `cd backend && bun run vector:index` | **PASS** | `Indexed 120 public listings into LanceDB (mock-hash-embeddings, dim=384)` |

---

## 2. ML Dataset & Retrieval Ablation Evaluations

| Evaluation | Exact Command | Outcome | Observed Evidence |
|---|---|---|---|
| **SFT Dataset Integrity & Anti-Leakage** | `python3 ml/scripts/validate_datasets.py` | **PASS** | Legacy (`1200`/`150`/`150`) & Augmented (`1540`/`160`/`160`) SHA256 hashes matched, 0 cross-split duplicate prompts, 0 email/secret PII, 100% cost & citation checks |
| **Threshold Calibration & Ablation (`mock-hash-v1`)** | `cd backend && bun run eval:run` | **PASS** | Deterministic SQL/Cost `48/48`; Calibrated `th=0.30`; Arm B (`Recall@5=0.2062`, `Viol=0.825`) vs Arm C (`Recall@5=1.0`, `nDCG@5=0.9557`, `Viol=0`); E2E 52-case verifier `1.0000` |
| **Threshold Calibration & Ablation (`all-MiniLM-L6-v2` Neural Embeddings)** | `python3 backend/scripts/local_embed_server.py` + `EMBEDDING_PROVIDER=local_minilm bun --env-file=../.env scripts/evaluate.ts` | **PASS** | Calibrated `th=0.35` (peak calibration `nDCG@5=0.9765`); Arm B (`Recall@5=0.3156`, `Viol=0.7625`) vs Arm C (`Recall@5=1.0`, `Precision@5=0.7125`, `MRR=1.0`, `nDCG@5=0.9563`, **`Viol=0`**); E2E 52-case verifier `1.0000`, P50 `2.45 ms`, P95 `17.97 ms` |
| **Unsloth QLoRA CUDA Training (`Arm D`)** | `python3 ml/scripts/train_qlora_unsloth.py` | **NOT RUN** | Returned `{"status": "NOT_RUN", "reason": "NVIDIA CUDA GPU unavailable ..."}` on Apple M4 (`torch 2.8.0`) |
| **Live Local Qwen3-4B / Claude Inference (`Arm A` / `Arm C Live` / `Arm D` / `Arm E`)** | N/A | **NOT RUN** | Requires NVIDIA CUDA GPU or local GGUF / funded `ANTHROPIC_API_KEY` |

---

## 3. Infrastructure & Supply-Chain Security Scans

| Scan / Test | Status | Evidence / Rationale |
|---|---|---|
| OWASP Integration Suite (`tests/security/owasp-suite.test.ts`) | **PASS (`4/4`)** | IDOR/BOLA 404, SQLi, XSS, SSRF private-IP blocklist, CSRF/CORS, mass-assignment, session/MFA, output grounding verified |
| Production Nonce CSP Enforcement | **PASS** | `securitypolicyviolation` browser listener recorded `0` violations across `next start` |
| OWASP ZAP Baseline (`compose` staging) | **NOT RUN** | Docker daemon inactive locally; configured in `.github/workflows/ci.yml` |
| Semgrep / Gitleaks / OSV-Scanner / Trivy SBOM | **NOT RUN** | Binaries not installed locally; configured in `.github/workflows/ci.yml` (`security-scans` job) |
