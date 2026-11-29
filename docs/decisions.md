# Decision Log

| Date | ID | Decision | Rationale | Status |
|---|---|---|---|---|
| 2026-11-28 | DEC-001 | Detected environment: Bun 1.4.2, Node 22.21.1, Python 3.13.5, PostgreSQL 18.4 (Postgres.app running on 5432), Docker CLI 29.7.2 (daemon inactive), Apple M4 (no CUDA GPU). | Verified via tool execution before scaffolding. | Verified |
| 2026-11-28 | DEC-002 | Store monetary values as integer minor units (paisa = BDT * 100) in PostgreSQL `Int` with `CHECK >= 0`. | Eliminates floating-point precision bugs; seed loader multiplies integer BDT by 100 explicitly. | Accepted |
| 2026-11-28 | DEC-003 | Use `backend/` + `client/` workspace layout with root `package.json` workspaces managed by Bun (`bun.lock`). | Preserves original `client/` + `backend/` structure while enabling deterministic frozen installs. | Accepted |
| 2026-11-28 | DEC-004 | Use PostgreSQL `Session` table with SHA-256 hashed 32-byte CSPRNG opaque cookie tokens and session-bound HMAC/CSPRNG CSRF tokens. | Satisfies OWASP ASVS 5.0 L2; supports instant revocation, rotation, idle (30m) and absolute (24h) expiry. | Accepted |
| 2026-11-28 | DEC-005 | Implement `LLMProvider` and `EmbeddingsProvider` behind strict server-side interfaces supporting `mock`, `claude`, and `local` (OpenAI-compatible Unsloth Studio / Qwen3-4B) modes. | Enables deterministic offline testing and seamless swap to Qwen3-4B QLoRA or Claude Haiku without concealing mock/base mode. | Accepted |
| 2026-11-28 | DEC-006 | Because local hardware is Apple M4 (`cuda: False`), actual Unsloth Studio 4-bit bnb QLoRA training cannot execute locally; provide full dataset validation, training script, runbook, and local adapter integration for CUDA hosts. | Local M4 GPU lacks CUDA support; offline evaluation and dataset validation run locally while CUDA QLoRA training targets NVIDIA GPUs. | Accepted |
