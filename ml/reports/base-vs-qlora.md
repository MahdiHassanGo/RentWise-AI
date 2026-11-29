# RentWise AI — Controlled Configuration Matrix (`Arm A` – `Arm E`)

This document defines the controlled experimental comparison required for live base Qwen3-4B, Unsloth QLoRA, and optional external frontier evaluation, strictly separating **actually measured local results** from **NOT RUN CUDA/live-API cells**.

> **Honesty & Anti-Fabrication Policy**: No synthetic LLM accuracy scores, placeholder loss numbers, or unmeasured latency/VRAM readings appear in this table.

| Configuration | LLM Engine | Retrieval & Guardrails | Recall@5 | Hard-Constraint Violation Rate | Live Citation & Numeric Accuracy | GPU VRAM / Decoding Latency | Execution Status |
|---|---|---|---|---|---|---|---|
| **Arm A** — Qwen3-4B Base (No RAG) | `Qwen3-4B` Base (ungrounded) | None | N/A | `NOT RUN` | `NOT RUN` | `NOT RUN` | **NOT RUN** (no CUDA / local GGUF) |
| **Arm B** — Vector-Only RAG | Retrieval ablation (see below); Live Qwen3-4B synthesis `NOT RUN` | `all-MiniLM-L6-v2` + LanceDB top-5 (no SQL hard filter) | **`0.3156`** (n=16) | **`0.7625`** (76.25% top-5 hits violate filters) | `NOT RUN` (live LLM) | `NOT RUN` | **Retrieval PASS**; Live LLM **NOT RUN** |
| **Arm C** — SQL-Constrained RAG + Verifier (Current Verified Stack) | Live Qwen3-4B `NOT RUN`; Pipeline verified with `AI_MODE=mock` + `all-MiniLM-L6-v2` | PostgreSQL SQL hard constraints -> `all-MiniLM-L6-v2` (`th=0.35`) -> Canonical recheck -> `verifier.ts` | **`1.0000`** (n=16) | **`0.0000` (0%)** | Deterministic verifier **`1.0000`** (n=52) | Pipeline P50 `2.45 ms` / P95 `17.97 ms`; Live LLM `NOT RUN` | **Pipeline & MiniLM Retrieval PASS**; Live Qwen3-4B **NOT RUN** |
| **Arm D** — Qwen3-4B QLoRA + SQL-Constrained RAG + Verifier | Fine-tuned `unsloth/Qwen3-4B-unsloth-bnb-4bit` (`ml/data/sft-aug-train.jsonl`) via `CitedTextAdapter` | Same Arm C SQL + MiniLM + Verifier | Inherited `1.0000` | Inherited `0.0000` | `NOT RUN` | `NOT RUN` (requires 12–16 GB CUDA GPU) | **NOT RUN** (`cuda=False` on Apple M4) |
| **Arm E** — Claude Optional External Baseline | `claude-sonnet-4-20250514` (`LLM_PROVIDER=claude`) | Same Arm C SQL + MiniLM + Verifier + identical prompt | Inherited `1.0000` | Inherited `0.0000` | `NOT RUN` | `NOT RUN` | **NOT RUN** (no `ANTHROPIC_API_KEY` provisioned) |

## Reproducing Full Arm A–E Live Measurements on a CUDA Workstation

Once an NVIDIA GPU host (12–16 GB VRAM) and Unsloth Studio / vLLM server are available:
1. Validate dataset integrity: `python3 ml/scripts/validate_datasets.py`
2. Run QLoRA fine-tuning: `python3 ml/scripts/train_qlora_unsloth.py`
3. Start local semantic embeddings: `python3 backend/scripts/local_embed_server.py`
4. Run Arm C (base `MODEL_VARIANT=base`) and Arm D (`MODEL_VARIANT=qlora`) under identical decoding settings (`temperature=0.1`, `LOCAL_LLM_OUTPUT_MODE=cited_text`, `AI_MODE=live`):
   ```bash
   AI_MODE=live LLM_PROVIDER=local MODEL_VARIANT=base EMBEDDING_PROVIDER=local_minilm bun run --cwd backend eval:run
   AI_MODE=live LLM_PROVIDER=local MODEL_VARIANT=qlora EMBEDDING_PROVIDER=local_minilm bun run --cwd backend eval:run
   ```
5. Optionally run Arm E (`AI_MODE=live LLM_PROVIDER=claude`) if `ANTHROPIC_API_KEY` is configured.
6. Record observed outputs (P50/P95 decoding latency, `nvidia-smi` peak VRAM, output schema validity, entailment, and refusal accuracy) into a dated revision of this report without altering held-out evaluation files.
