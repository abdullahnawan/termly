"""Freeze the held-out set. Run once, after the corpus exists, before measuring.

Twenty outlines are held out. CIS*1250 from Fall 2025 stays in train: that
page was read while building the labeler, so it cannot be a fair test.
"""

from __future__ import annotations

import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CORPUS = ROOT / "corpus"
# Outlines opened while the parser was being written. They stay in train.
SEEN = {"F25-CIS-1250-01", "F25-ACCT-1220-01"}
HELD_OUT = 20
SEED = 2027


def main() -> None:
    manifest = json.loads((CORPUS / "manifest.json").read_text(encoding="utf-8"))
    ids = sorted(item["id"] for item in manifest)
    pool = [ident for ident in ids if ident not in SEEN]
    if len(pool) <= HELD_OUT:
        raise SystemExit(f"need more than {HELD_OUT} unseen outlines, have {len(pool)}")
    rng = random.Random(SEED)
    held = sorted(rng.sample(pool, HELD_OUT))
    train = sorted(ident for ident in ids if ident not in held)
    out = {"seed": SEED, "held_out": held, "train": train}
    (CORPUS / "split.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"train {len(train)}, held out {len(held)}")


if __name__ == "__main__":
    main()
