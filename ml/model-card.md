# Model Card — RentWise AI Decision-Support Adapter

## Model Summary
- **Target Base Model**: `unsloth/Qwen3-4B-unsloth-bnb-4bit` (4-bit NF4 QLoRA adapter; Qwen3 non-thinking chat template).
- **Output Adapter Contract**: **Option B (`CitedTextAdapter`)** — accepts human-readable cited responses (`[P#]`, `[R#]`, `[W#]`) from fine-tuned models and converts them into schema-validated `LLMChatOutput` objects against canonical server evidence without trusting model-emitted property IDs or prices.
- **Training Status**: **NOT RUN** on the current local macOS Apple M4 build host (`torch.cuda.is_available() == False`). Reproducible CUDA training script (`ml/scripts/train_qlora_unsloth.py`) and SHA256-verified dataset splits (`ml/data/sft-aug-*.jsonl`) are staged for execution on a 12–16 GB NVIDIA GPU.
- **Companion Retrieval Model**: `sentence-transformers/all-MiniLM-L6-v2` (384-dim cosine dense vectors via `backend/scripts/local_embed_server.py`) gated behind PostgreSQL hard-constraint SQL filtering.

## Intended Use & Out-of-Scope Use
- **Intended**: Grounded rental search synthesis, monthly/move-in cost explanation, multi-listing comparison, and polite abstention/refusal within the RentWise AI platform.
- **Out-of-Scope**: Autonomous property availability guarantees, real-estate legal representation, demographic/protected-trait screening, or ungrounded pricing recall without live PostgreSQL evidence.

## Training Data & Anti-Leakage Safeguards
- **Augmented Splits**: `1,540` train / `160` validation / `160` held-out template-family & paraphrase test rows (`ml/data/sft-aug-manifest.json`), strictly verified for zero duplicate prompt hashes across splits and zero email/API-key PII.
- **Price Memorization Prevention**: Synthetic out-of-distribution neighborhood names and runtime-injected PostgreSQL evidence keep current rental availability and prices decoupled from model weights.

## Limitations & Safety Boundaries
- Model adaptation does **not** serve as a security boundary. Runtime protection relies on:
  - Zod intent extraction + protected-trait / prompt-injection refusal gating (`backend/src/llm/tools.ts`).
  - Canonical PostgreSQL re-verification prior to recommendation (`backend/src/llm/graph.ts`).
  - Field-level numeric & inline-citation verifier with bounded 1-step repair and deterministic fallback (`backend/src/llm/verification/verifier.ts`).
