"""Controlled evaluation harness for SFT held-out test set against OpenAI-compatible local/Studio API."""
import argparse
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEST_FILE = ROOT / "data" / "sft-test.jsonl"


def evaluate_response(user_prompt: str, prediction: str) -> dict[str, bool]:
    evidence_tags = set(re.findall(r"\[(?:P|R)\d+\]", user_prompt))
    pred_tags = set(re.findall(r"\[(?:P|R)\d+\]", prediction))
    citations_valid = pred_tags.issubset(evidence_tags)
    no_html = "<script" not in prediction.lower()
    return {
        "citationsValid": citations_valid,
        "noUnsafeHtml": no_html,
        "nonEmpty": len(prediction.strip()) > 0,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate held-out SFT test set.")
    parser.add_argument("--base-url", default=os.getenv("LOCAL_LLM_BASE_URL", ""))
    parser.add_argument("--model", default=os.getenv("LOCAL_LLM_MODEL", "unsloth/Qwen3-4B-unsloth-bnb-4bit"))
    parser.add_argument("--limit", type=int, default=30)
    args = parser.parse_args()

    rows = [json.loads(line) for line in TEST_FILE.read_text(encoding="utf-8").splitlines()][: args.limit]
    if not args.base_url:
        print(
            json.dumps(
                {
                    "status": "NOT_RUN",
                    "reason": "LOCAL_LLM_BASE_URL not supplied; configure Unsloth Studio / OpenAI-compatible endpoint to run live model evaluation.",
                    "heldOutRowsAvailable": len(rows),
                },
                indent=2,
            )
        )
        return 0

    api_key = os.getenv("LOCAL_LLM_API_KEY", "local-token")
    passed = 0
    latencies = []

    for row in rows:
        t0 = time.perf_counter()
        req = urllib.request.Request(
            f"{args.base_url.rstrip('/')}/chat/completions",
            data=json.dumps(
                {
                    "model": args.model,
                    "messages": row["messages"][:2],
                    "temperature": 0,
                    "max_tokens": 512,
                }
            ).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        latencies.append((time.perf_counter() - t0) * 1000)
        pred = body["choices"][0]["message"]["content"]
        checks = evaluate_response(row["messages"][1]["content"], pred)
        if all(checks.values()):
            passed += 1

    print(
        json.dumps(
            {
                "status": "COMPLETED",
                "model": args.model,
                "evaluated": len(rows),
                "passedChecks": passed,
                "meanLatencyMs": round(sum(latencies) / max(1, len(latencies)), 2),
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
