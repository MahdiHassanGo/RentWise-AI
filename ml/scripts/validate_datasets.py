"""Validate legacy SFT splits (data/) and augmented SFT splits (ml/data/) for SHA256 integrity, zero split leakage, PII/secrets, cost arithmetic, and citation grounding."""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "data"
AUG_DATA_DIR = ROOT / "ml" / "data"

LEGACY_COUNTS = {"train": 1200, "validation": 150, "test": 150}
AUG_COUNTS = {"train": 1540, "validation": 160, "test_holdout": 160}

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
SECRET_RE = re.compile(r"\b(?:sk-[a-zA-Z0-9_-]{12,}|tvly-[a-zA-Z0-9_-]{12,})\b")
COST_PROMPT_RE = re.compile(
    r"rent BDT (\d+); service charge (\d+); estimated utilities (\d+); total monthly (\d+); deposit (\d+); one-time fee (\d+)"
)
COST_ANS_RE = re.compile(
    r"Estimated monthly cost: BDT (\d+) rent \+ (\d+) service \+ (\d+) estimated utilities = BDT (\d+).*Move-in cost.*: BDT (\d+)"
)


def validate_suite(
    base_dir: Path,
    manifest_name: str,
    expected_counts: dict[str, int],
    require_unique_scenarios: bool,
) -> dict[str, dict[str, object]]:
    manifest_path = base_dir / manifest_name
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    splits = manifest["splits"]

    seen_user_hashes: dict[str, str] = {}
    seen_scenario_ids: dict[str, str] = {}
    summary: dict[str, dict[str, object]] = {}

    for split_name, expected_rows in expected_counts.items():
        split_meta = splits[split_name]
        file_path = base_dir / split_meta["file"]
        actual_sha = hashlib.sha256(file_path.read_bytes()).hexdigest()
        assert actual_sha == split_meta["sha256"], (
            f"SHA256 mismatch for {file_path.name}: {actual_sha} != {split_meta['sha256']}"
        )

        lines = file_path.read_text(encoding="utf-8").splitlines()
        assert len(lines) == expected_rows, (
            f"Row count mismatch for {manifest_name}:{split_name}: {len(lines)} != {expected_rows}"
        )

        cost_checked = 0
        citation_checked = 0

        for idx, line in enumerate(lines):
            rec = json.loads(line)
            msgs = rec.get("messages")
            assert isinstance(msgs, list) and len(msgs) == 3, f"Bad messages shape in {split_name}:{idx}"
            roles = [m.get("role") for m in msgs]
            assert roles == ["system", "user", "assistant"], f"Bad roles {roles} in {split_name}:{idx}"

            user_txt = msgs[1]["content"]
            asst_txt = msgs[2]["content"]
            assert isinstance(user_txt, str) and isinstance(asst_txt, str)
            assert not EMAIL_RE.search(user_txt + "\n" + asst_txt), (
                f"Unexpected email PII in {manifest_name}:{split_name}:{idx}"
            )
            assert not SECRET_RE.search(user_txt + "\n" + asst_txt), (
                f"Unexpected secret in {manifest_name}:{split_name}:{idx}"
            )

            u_hash = hashlib.sha256(user_txt.encode("utf-8")).hexdigest()
            assert u_hash not in seen_user_hashes, (
                f"Cross-split/duplicate prompt collision {manifest_name}:{split_name}:{idx} vs {seen_user_hashes[u_hash]}"
            )
            seen_user_hashes[u_hash] = f"{split_name}:{idx}"

            if require_unique_scenarios:
                m_scen = re.match(r"^Scenario (SYN-\d{5})\.", user_txt)
                assert m_scen, f"Missing scenario ID in {split_name}:{idx}"
                scen_id = m_scen.group(1)
                assert scen_id not in seen_scenario_ids, f"Scenario ID collision {scen_id} across splits"
                seen_scenario_ids[scen_id] = split_name

            m_cost_p = COST_PROMPT_RE.search(user_txt)
            m_cost_a = COST_ANS_RE.search(asst_txt)
            if m_cost_p and m_cost_a:
                rent, svc, util, _total, dep, fee = map(int, m_cost_p.groups())
                a_rent, a_svc, a_util, a_total, a_move = map(int, m_cost_a.groups())
                assert (a_rent, a_svc, a_util) == (rent, svc, util)
                assert a_total == rent + svc + util
                assert a_move == rent + svc + dep + fee
                cost_checked += 1

            cited_tags = set(re.findall(r"\[(?:P|R)\d+\]", asst_txt))
            for tag in cited_tags:
                assert tag in user_txt, f"Unsupported citation {tag} in {manifest_name}:{split_name}:{idx}"
                citation_checked += 1

        summary[split_name] = {
            "rows": len(lines),
            "sha256": actual_sha,
            "costArithmeticChecked": cost_checked,
            "citationsChecked": citation_checked,
        }

    return summary


def main() -> int:
    legacy = validate_suite(DATA_DIR, "sft-manifest.json", LEGACY_COUNTS, require_unique_scenarios=True)
    augmented = validate_suite(
        AUG_DATA_DIR, "sft-aug-manifest.json", AUG_COUNTS, require_unique_scenarios=False
    )
    print(json.dumps({"status": "PASS", "legacy": legacy, "augmented": augmented}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
