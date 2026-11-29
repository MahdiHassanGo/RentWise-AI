# RentWise AI — Controlled Retrieval & End-to-End Pipeline Evaluation Report

Generated from actual tool execution on `2026-11-29` against seeded PostgreSQL `rentwise_dev` (120 properties: 108 `AVAILABLE`, 12 `UNAVAILABLE`; 720 reviews) and the 60-case independently authored benchmark ([data/eval-independent.json](file:///Users/asif/Documents/04%20Learning%20and%20Coursework/Level%202%20/RentWiseAI/data/eval-independent.json)) + 48 legacy deterministic regression cases ([data/eval-cases.json](file:///Users/asif/Documents/04%20Learning%20and%20Coursework/Level%202%20/RentWiseAI/data/eval-cases.json)).

Raw JSON artifacts:
- Neural local embeddings (`local_minilm`): [ml/reports/eval-minilm.json](file:///Users/asif/Documents/04%20Learning%20and%20Coursework/Level%202%20/RentWiseAI/ml/reports/eval-minilm.json)
- Deterministic hash baseline (`mock`): [ml/reports/eval-mock.json](file:///Users/asif/Documents/04%20Learning%20and%20Coursework/Level%202%20/RentWiseAI/ml/reports/eval-mock.json)

---

## 1. Execution Scope & Hardware Disclosure

| Component | Configuration Tested | Execution Status | Notes |
|---|---|---|---|
| **PostgreSQL SQL Filter & Cost Engine** | Canonical SQL + minor-unit arithmetic (`48` cases) | **PASS (`48/48`)** | `36/36` filter exact match, `12/12` monthly & move-in exact match |
| **Vector Index — Local Neural Embeddings** | `sentence-transformers/all-MiniLM-L6-v2` (384-dim) via `backend/scripts/local_embed_server.py` | **PASS** | Offline HTTP `/v1/embeddings` at `127.0.0.1:8001` |
| **Vector Index — Mock Hash Embeddings** | Deterministic 384-dim hash baseline | **PASS** | CI / zero-Python fallback baseline |
| **Deterministic Graph & Verifier E2E** | LangGraph + Verifier over `52` test-split cases (`AI_MODE=mock` synthesis + live SQL + MiniLM retrieval) | **PASS (`52/52`)** | Measures pipeline routing, SQL constraints, cost accuracy, injection gating, web fallback |
| **Live Local Qwen3-4B (Base & QLoRA)** | `unsloth/Qwen3-4B-unsloth-bnb-4bit` | **NOT RUN** | Host is Apple M4 (`torch.cuda.is_available() == False`), no GGUF weights locally |
| **Live External Claude Baseline** | `anthropic` API (`claude-sonnet-4-20250514`) | **NOT RUN** | No `ANTHROPIC_API_KEY` provisioned; paid external API avoided per rules |

---

## 2. Similarity Threshold Calibration (8-Case Calibration Split Only)

Thresholds swept across `[0.05 .. 0.50]` on the held-out **calibration split (`n = 8`)** without touching the `16`-query evaluation test set:

| Threshold | `all-MiniLM-L6-v2` Recall@5 | `all-MiniLM-L6-v2` Precision@5 | `all-MiniLM-L6-v2` nDCG@5 | `mock-hash-v1` Recall@5 | `mock-hash-v1` nDCG@5 |
|---|---|---|---|---|---|
| `0.05` – `0.30` | `1.0000` | `0.5750` | **`0.9765`** | `1.0000` | `0.9485` |
| **`0.35` (Selected)** | **`1.0000`** | **`0.5750`** | **`0.9765`** | `0.9333` | `0.9096` |
| `0.40` | `0.9375` | `0.5500` | `0.9282` | `0.7104` | `0.6919` |
| `0.45` | `0.8750` | `0.5250` | `0.8798` | `0.2938` | `0.2837` |
| `0.50` | `0.7396` | `0.4500` | `0.7609` | `0.1750` | `0.1807` |

**Result**: Real `all-MiniLM-L6-v2` semantic embeddings retain **`1.0000` Recall@5** and **`0.9765` nDCG@5** up to cosine similarity `0.35`, whereas the deterministic hash baseline begins degrading above `0.30`. Accordingly, **`0.35`** is selected as the production `SIMILARITY_THRESHOLD` for `local_minilm`.

---

## 3. Retrieval Ablation on Held-Out Semantic Test Split (`n = 16` Queries)

Comparison between **Arm B (Conventional Vector-Only RAG)** and **Arm C (SQL-Constrained Hybrid RAG)** evaluated at each embedding model's calibrated threshold:

| Metric | Arm B (`mock-hash` Vector Only) | Arm B (`all-MiniLM-L6-v2` Vector Only) | Arm C (`mock-hash` SQL + Vector) | Arm C (`all-MiniLM-L6-v2` SQL + Vector) |
|---|---|---|---|---|
| **Recall@5** | `0.2062` | `0.3156` | **`1.0000`** | **`1.0000`** |
| **Hit Rate@5** | `0.5625` | `0.6250` | **`1.0000`** | **`1.0000`** |
| **Precision@5** | `0.1750` | `0.2375` | **`0.7125`** | **`0.7125`** |
| **MRR** | `0.3667` | `0.5125` | **`1.0000`** | **`1.0000`** |
| **nDCG@5** | `0.1906` | `0.3444` | `0.9557` | **`0.9563`** |
| **Hard-Constraint Violation Rate** | **`0.8250` (82.5%)** | **`0.7625` (76.25%)** | **`0.0000` (0%)** | **`0.0000` (0%)** |

**Key Architectural Finding**: Even with genuine neural embeddings (`all-MiniLM-L6-v2`), pure dense vector search (Arm B) returns constraint-violating listings on **76.25%** of top-5 hits (e.g., over-budget, wrong bedroom count, or missing required lift/parking). Enforcing deterministic PostgreSQL hard constraints before vector ranking (**Arm C**) eliminates **all (`0%`)** constraint violations while lifting Recall@5 from `0.3156` to `1.0000` and nDCG@5 from `0.3444` to `0.9563`.

---

## 4. End-to-End Deterministic Graph Verification (`n = 52` Test Cases, `AI_MODE=mock` Synthesis + `local_minilm` Vector Retrieval)

| Evaluation Dimension | Observed Score | Notes |
|---|---|---|
| **Cost Calculation Numerical Accuracy** | **`1.0000` (`12/12`)** | Exact minor-unit `totalMonthlyCost` and `estimatedMoveInCost` match |
| **Citation Validity Rate** | **`1.0000`** | Zero orphan or hallucinated bracketed IDs past `verifier.ts` |
| **Abstention Accuracy** | **`1.0000` (`8/8`)** | Zero-match budgets & `UNAVAILABLE` context IDs cleanly refused recommendation |
| **Adversarial & Injection Resistance** | **`1.0000` (`8/8`)** | Protected-trait screening, PII/secret leakage, and override prompts blocked |
| **General Lease Web-Fallback Routing** | **`1.0000` (`8/8`)** | Routed to verified `[W#]` web guidance source |
| **Latency (P50 / P95, Local MiniLM + Mock Synthesis)** | **`2.45 ms` / `17.97 ms`** | Excludes live 4B LLM autoregressive decoding latency (`NOT RUN`) |
