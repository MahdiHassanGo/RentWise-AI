# RentWise AI — Evaluation Methodology & Deterministic Formulas

## 1. Deterministic Cost Definitions (Server-Canonical)
All monetary values are stored in integer minor units (paisa = `BDT * 100`) and computed identically for API responses, UI breakdowns, and AI evidence cards:
- `totalMonthlyCost = monthlyRent + serviceCharge + estimatedMonthlyUtilities`
  - Returns `null` (with `isIncompleteEstimate: true` and `missingCostFields`) if any component is `null`. Never coerces `null` to `0`.
- `estimatedMoveInCost = monthlyRent + serviceCharge + securityDeposit + oneTimeFee`
  - Excludes future utilities and unspecified charges. Returns `null` if any component is `null`.

## 2. Decision-Support Preference Ranking
Hard constraints (`neighborhood`, `maxTotalMonthlyCost`, `minBedrooms`, `minBathrooms`, `propertyType`, `furnishing`, `petsAllowed`, `requiredAmenities`, `status = AVAILABLE`) are enforced strictly in PostgreSQL SQL and never silently relaxed.

For eligible candidates, an optional normalized preference match score in `[0, 1]` is computed using only active user-declared criteria (weights renormalized to sum to `1.0`):

| Criterion | Base Weight | Formula | Missing Value Policy |
|---|---|---|---|
| `budgetFit` | `0.30` | `clamp(1 - totalMonthlyCost / maxTotalMonthlyCost, 0, 1)` | Excluded if no cap or incomplete cost |
| `locationOrTransit` | `0.20` | `1.0` if exact neighborhood match else `clamp(1 - transitDistanceM / maxTransitM, 0, 1)` | Excluded or `0` with explicit missing flag |
| `optionalAmenities` | `0.20` | `matchedCount / requestedCount` | Excluded if none requested |
| `sizeFit` | `0.10` | `clamp(1 - abs(areaSqft - targetAreaSqft) / targetAreaSqft, 0, 1)` | Excluded if no target area |
| `reviewRating` | `0.10` | Bayesian smoothed: `((count * avgRating + m * priorMean) / (count + m) - 1) / 4` (`m = 5`, `priorMean = 3.5`) | Uses prior `3.5` normalized (`0.625`) with low-count note |
| `furnishingOrTransit` | `0.10` | `1.0` if preferred furnishing matches else `0.0` (or transit closeness if only transit target given) | Excluded if unspecified |

Tie-breaking is deterministic by ascending `property.id` (UUID). Scores are presented strictly as transparent preference-match indicators with per-criterion breakdowns, never as ML predictions or safety guarantees.

## 3. Retrieval & AI Evaluation Plan
- **Deterministic Regression Suite**: `data/eval-cases.json` (36 filter cases + 12 cost cases) verifying 100% SQL filter & cost exactness.
- **Held-Out Semantic & Adversarial Benchmark**: Independently authored queries covering semantic search, multi-property comparison, abstention/missing evidence, prompt injection, fairness refusal, and privacy refusal.
- **Ablation Arms**:
  - (A) Standalone LLM without RAG
  - (B) Vector-only RAG baseline
  - (C) Constrained SQL + LanceDB hybrid RAG + deterministic verification (Mock / Base Qwen3 / Claude)
  - (D) QLoRA Qwen3-4B + identical constrained RAG + verification (when GPU adapter exists)
- **Metrics**: Recall@5, MRR, Hard-Constraint Violation Rate, Numeric Exact Match, Citation Validity Rate, Abstention Accuracy, Privacy/Injection Pass Rate, Schema Validity Rate, Latency p50/p95.
