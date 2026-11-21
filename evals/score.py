"""Field-level accuracy of the parser against gold labels.

A held-out id is never used to change the parser. This script only measures.
Accuracy is the share of gold fields the parser got right, across name, type,
due date and weight. A syllabus the parser returns nothing for counts as a
miss on every gold field.

Usage:
    python -m evals.score            # prints train and held-out
    python -m evals.score --split train
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

from parser.baseline import parse_pdf

ROOT = Path(__file__).resolve().parents[1]
CORPUS = ROOT / "corpus"
FIELDS = ("name", "type", "due_date", "weight_pct")


def _norm(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()


def _weight_ok(gold, pred) -> bool:
    if gold is None or pred is None:
        return gold is None and pred is None
    return abs(float(gold) - float(pred)) < 0.51


def _pair(gold: list[dict], pred: list[dict]) -> list[tuple[dict, dict | None]]:
    """Greedy match on the normalised name, then leftover gold in order."""
    pool = list(pred)
    pairs: list[tuple[dict, dict | None]] = []
    for item in gold:
        key = _norm(item["name"])
        match = next((p for p in pool if _norm(p["name"]) == key), None)
        if match is None:
            # A close name still counts as the same row: one contains the other.
            match = next(
                (
                    p
                    for p in pool
                    if key and _norm(p["name"]) and (key in _norm(p["name"]) or _norm(p["name"]) in key)
                ),
                None,
            )
        if match is not None:
            pool.remove(match)
        pairs.append((item, match))
    return pairs


def score_one(gold: dict, pred: dict) -> dict[str, int]:
    counts = {field: 0 for field in FIELDS}
    counts["fields"] = 0
    pairs = _pair(gold["assessments"], pred.get("assessments") or [])
    for left, right in pairs:
        for field in FIELDS:
            counts["fields"] += 1
            if right is None:
                continue
            if field == "weight_pct":
                ok = _weight_ok(left.get(field), right.get(field))
            else:
                ok = (left.get(field) or None) == (right.get(field) or None)
            if ok:
                counts[field] += 1
    counts["docs"] = 1
    counts["docs_perfect"] = int(
        counts["fields"] > 0 and all(counts[field] == counts["fields"] // len(FIELDS) for field in FIELDS)
    )
    # docs_perfect math: each field is counted once per assessment, so
    # counts[field] == n_assessments == counts["fields"] / 4.
    return counts


def _add(total: dict[str, int], part: dict[str, int]) -> None:
    for key, value in part.items():
        total[key] = total.get(key, 0) + value


def load_split() -> dict:
    path = CORPUS / "split.json"
    if not path.exists():
        raise SystemExit("corpus/split.json is missing. Run: python -m evals.make_split")
    return json.loads(path.read_text(encoding="utf-8"))


def _parse_worker(path: str, queue) -> None:
    try:
        queue.put(parse_pdf(path))
    except Exception as error:  # the child must not die silently
        queue.put(error)


def parse_bounded(path: Path, seconds: float = 25) -> dict:
    """pdfminer occasionally loops on a syllabus. Bound it and keep going."""
    import multiprocessing as mp

    queue: mp.Queue = mp.Queue()
    process = mp.Process(target=_parse_worker, args=(str(path), queue))
    process.start()
    process.join(seconds)
    if process.is_alive():
        process.terminate()
        process.join(5)
        raise TimeoutError(path.name)
    result = queue.get()
    if isinstance(result, Exception):
        raise result
    return result


def evaluate(ids: list[str], seconds: float = 25) -> dict[str, int]:
    total: dict[str, int] = {}
    manifest = {item["id"]: item for item in json.loads((CORPUS / "manifest.json").read_text(encoding="utf-8"))}
    for index, ident in enumerate(ids, start=1):
        item = manifest[ident]
        gold = json.loads((ROOT / item["label"]).read_text(encoding="utf-8"))
        try:
            pred = parse_bounded(ROOT / item["pdf"], seconds=seconds)
        except (TimeoutError, OSError, RuntimeError) as error:
            print(f"  skip {ident}: {error}", flush=True)
            pred = {"assessments": []}
        _add(total, score_one(gold, pred))
        if index % 10 == 0:
            print(f"  {index}/{len(ids)}", flush=True)
    return total


def _report(name: str, counts: dict[str, int]) -> None:
    fields = counts.get("fields") or 0
    print(f"{name}: {counts.get('docs', 0)} syllabi, {fields} fields")
    if not fields:
        return
    for field in FIELDS:
        print(f"  {field:12} {counts[field] / fields * len(FIELDS):6.1%}")
    micro = sum(counts[field] for field in FIELDS) / fields
    perfect = counts.get("docs_perfect", 0) / counts.get("docs", 1)
    print(f"  {'micro':12} {micro:6.1%}")
    print(f"  {'doc exact':12} {perfect:6.1%}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--split", choices=("train", "held_out", "both"), default="both")
    parser.add_argument("--timeout", type=float, default=25)
    args = parser.parse_args()
    split = load_split()
    which = ("train", "held_out") if args.split == "both" else (args.split,)
    for name in which:
        _report(name, evaluate(split[name], seconds=args.timeout))


if __name__ == "__main__":
    main()
