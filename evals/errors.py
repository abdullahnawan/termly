"""Print training misses. Does not open the held-out set.

    python -m evals.errors
    python -m evals.errors --limit 20
"""

from __future__ import annotations

import argparse
import json
from collections import Counter

from evals.score import CORPUS, ROOT, _pair, load_split
from parser.baseline import parse_pdf

# pdfminer does not return on these. They are counted as misses until that is fixed.
SLOW = {"F25-CSS-1000-DE01", "F25-MDST-1020-DE01"}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=0)
    args = parser.parse_args()

    split = load_split()
    ids = [ident for ident in split["train"] if ident not in SLOW]
    if args.limit:
        ids = ids[: args.limit]
    manifest = {
        item["id"]: item
        for item in json.loads((CORPUS / "manifest.json").read_text(encoding="utf-8"))
    }
    unmatched: Counter[str] = Counter()
    type_miss: Counter[str] = Counter()
    name_miss = date_miss = weight_miss = 0
    shown = 0

    for ident in ids:
        item = manifest[ident]
        gold = json.loads((ROOT / item["label"]).read_text(encoding="utf-8"))
        pred = parse_pdf(ROOT / item["pdf"])
        for left, right in _pair(gold["assessments"], pred.get("assessments") or []):
            if right is None:
                unmatched[f"{ident} | {left['name'][:70]}"] += 1
                continue
            if left["name"] != right["name"]:
                name_miss += 1
                if shown < 15:
                    print("NAME", ident)
                    print("  g:", left["name"])
                    print("  p:", right["name"])
                    shown += 1
            if left["type"] != right["type"]:
                type_miss[f"{left['type']}<-{right['type']} | {left['name'][:60]}"] += 1
            if (left.get("due_date") or None) != (right.get("due_date") or None):
                date_miss += 1
                if date_miss <= 10:
                    print(
                        "DATE",
                        ident,
                        left["name"][:40],
                        left.get("due_date"),
                        "!=",
                        right.get("due_date"),
                    )
            gold_w, pred_w = left.get("weight_pct"), right.get("weight_pct")
            same = gold_w == pred_w or (
                gold_w is not None and pred_w is not None and abs(float(gold_w) - float(pred_w)) < 0.51
            )
            if not same:
                weight_miss += 1

    print("--- unmatched", sum(unmatched.values()))
    for name, count in unmatched.most_common(20):
        print(f"  {count} {name}")
    print("--- type misses", sum(type_miss.values()))
    for name, count in type_miss.most_common(15):
        print(f"  {count} {name}")
    print("name", name_miss, "date", date_miss, "weight", weight_miss, "docs", len(ids))


if __name__ == "__main__":
    main()
