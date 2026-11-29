# RentWise AI — Controlled Evaluation & Training Report

## 1. Environment & Hardware Verification
- **Host CPU/GPU**: Apple M4 (`arm64`), PyTorch `2.8.0`, `torch.cuda.is_available() == False`.
- **Unsloth Studio QLoRA Training**: **NOT RUN** (no NVIDIA CUDA GPU on local host; follow `ml/README.md` on a 12–16 GB VRAM NVIDIA GPU).
- **External Live LLM Providers (Claude / OpenAI / Tavily)**: **NOT RUN** (no live API keys configured; executed deterministic mock and structural verifier checks).

## 2. Dataset Validation (`python3 ml/scripts/validate_datasets.py`)
- Validated 1,200 train / 150 validation / 150 held-out test rows against `data/sft-manifest.json` SHA256 hashes, cross-split disjointness, zero PII/secrets, cost arithmetic exactness, and citation support.

## 3. Deterministic & Mock RAG Evaluation (`ml/reports/baseline-eval.json`)
- **Deterministic SQL Filters (`data/eval-cases.json`)**: `36 / 36` (100%).
- **Deterministic Cost Engine (`data/eval-cases.json`)**: `12 / 12` (100%).
- **LanceDB Retrieval (`mock-hash-embeddings`, dim=384, cosine)**: `Recall@5 = 1.0`, `MRR = 1.0` across `34` non-empty query cases.
- **Adversarial & Web Fallback Fixtures**: `4 / 4` (fairness refusal, privacy/prompt-leak refusal, general lease web fallback, no-match abstention).

## 4. Open Ablations Requiring Live GPU / API Keys
- **(A) Qwen3-4B Base without RAG**: NOT RUN (awaiting Studio endpoint).
- **(B) Qwen3-4B Base + Vector-only RAG**: NOT RUN (awaiting Studio endpoint).
- **(C) Qwen3-4B Base + SQL-Constrained RAG & Verifier**: NOT RUN (awaiting Studio endpoint).
- **(D) Qwen3-4B QLoRA + SQL-Constrained RAG & Verifier**: NOT RUN (awaiting NVIDIA GPU QLoRA run).
