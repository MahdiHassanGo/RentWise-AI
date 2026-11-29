# RentWise AI — Remaining Issues, Hardware Boundaries & Recommendations

Last verified: `2026-11-29` on Apple M4 (`macOS`, `torch 2.8.0`, `cuda=False`, Docker daemon inactive).

---

## 1. Environment-Gated Items Currently `NOT RUN` Locally

| Item | Reason `NOT RUN` on Build Workstation | Concrete Action Before Production Launch |
|---|---|---|
| **Unsloth Studio QLoRA Training (`Arm D`)** | Apple M4 lacks NVIDIA CUDA (`torch.cuda.is_available() == False`); 4-bit bitsandbytes NF4 requires 12–16 GB NVIDIA VRAM | Run `ml/scripts/train_qlora_unsloth.py` or manual Unsloth Studio UI recipe on a CUDA host (`ml/README.md`), export `adapter_model.safetensors`, record SHA256 & loss curves |
| **Live Local Qwen3-4B Inference (`Arm A` / `Arm C Live` / `Arm D`)** | No local `.gguf` / safetensors model weights downloaded on internal SSD (`llama-server` present, Ollama/LM Studio/vLLM server absent) | Host `Qwen3-4B` or QLoRA adapter on `127.0.0.1:8000/v1`, verify `/v1/models` returns `LOCAL_LLM_MODEL`, run `AI_MODE=live EMBEDDING_PROVIDER=local_minilm bun run --cwd backend eval:run` |
| **Live External Claude Baseline (`Arm E`)** | `ANTHROPIC_API_KEY` not configured (paid external API intentionally unused locally) | Optionally set `AI_MODE=live LLM_PROVIDER=claude` with a funded key to benchmark Arm E |
| **Live Tavily Web Fallback Smoke Test** | `TAVILY_API_KEY` not configured locally | Set `TAVILY_API_KEY` on staging/prod; private/localhost SSRF allowlist is already unit/integration tested |
| **Docker Compose Stack & OWASP ZAP DAST** | Docker daemon inactive locally (`cannot connect to Docker daemon`) | Bring up `docker compose up --build` and execute `.github/workflows/ci.yml` ZAP baseline against staging |
| **CLI Supply-Chain Scanners (Semgrep, Gitleaks, OSV-Scanner, Trivy)** | Binaries not installed locally on macOS | Trigger `.github/workflows/ci.yml` (`security-scans` job) on GitHub Actions Linux runner |

---

## 2. Architectural & Product Notes for Ongoing Engineering

1. **Seed Review & Listing Copy (`data/seed-data.json`)**:
   - Customer-facing UI presentation (`client/src/**`, `client/public/images/demo/hero-architecture.svg`, and `review-carousel.tsx` author label mapping) removes `"Demo"` / `"Synthetic"` banners cleanly in favor of: *"Property information is provided for illustrative purposes. Confirm pricing, availability and rental conditions directly with the property provider."*
   - Note that seed listing prose inside `seed-data.json` still describes apartments as *"simulated"* in a few sentences; when connecting verified partner feeds (`sourceType = 'VERIFIED_PARTNER'`), replace seed descriptions with verified listing descriptions cleanly in PostgreSQL.
2. **Production Runtime Startup Requirements**:
   - Enforced by `backend/src/config/env.ts` (and covered in `backend/tests/unit/env.test.ts`): production (`NODE_ENV=production`) intentionally refuses startup if `AI_MODE=mock`, `EMBEDDING_PROVIDER=mock`, `EMAIL_PROVIDER=dev_sink`, `REDIS_URL` is missing, or any secret matches placeholder defaults. Ensure real Redis, transactional webhook mail, `local_minilm` (or OpenAI) embeddings, and a live LLM endpoint are wired before booting `NODE_ENV=production`.
3. **Database Connection Pool Sizing & Read-Replicas**:
   - Current single PostgreSQL instance handles all Prisma transactions (`@prisma/client`). Add PgBouncer or tune `?connection_limit=` prior to high-concurrency horizontal scaling.
