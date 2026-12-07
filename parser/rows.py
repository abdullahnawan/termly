"""Turn one assessment-table row into the JSON the rest of the app expects.

Shared by the gold-label builder and the PDF parser so a date is read the
same way on both sides. The quote is the cells themselves, which is what a
review screen shows next to a value.
"""

from __future__ import annotations

import html
import re

from parser.dates import parse_single_date, parse_single_time
from parser.classify import assessment_type

_WEIGHT_PCT = re.compile(r"(\d+(?:\.\d+)?)\s*%")
_WEIGHT_BARE = re.compile(r"^\d+(?:\.\d+)?$")


def clean(value: object) -> str:
    if value is None:
        return ""
    text = html.unescape(str(value))
    text = text.replace("\xa0", " ").replace("\u200b", "").replace("\ufeff", "")
    text = " ".join(text.split())
    # A line break in the PDF lands as "in- person". Join it back.
    return re.sub(r"([A-Za-z])-\s+([A-Za-z])", r"\1-\2", text)


def parse_weight(text: str) -> float | None:
    raw = clean(text)
    if not raw or raw in {"-", "—", "n/a"}:
        return None
    match = _WEIGHT_PCT.search(raw)
    if match:
        return float(match.group(1))
    if _WEIGHT_BARE.fullmatch(raw):
        return float(raw)
    return None


def column_index(headers: list[str]) -> dict[str, int] | None:
    """Map name / weight / due onto header cells. None when it is not that table."""
    found: dict[str, int] = {}
    for index, header in enumerate(headers):
        h = clean(header).lower()
        if not h:
            continue
        if h in {"description", "assessment", "assessments", "component", "item", "activity"}:
            found["name"] = index
        elif "weight" in h or h in {"%", "percent", "percentage", "worth"}:
            found["weight"] = index
        elif "due" in h or h in {"date", "dates", "deadline"}:
            found["due"] = index
    if {"name", "weight"} <= found.keys():
        return found
    return None


def row_to_assessment(
    name: str,
    weight_text: str,
    due_text: str,
    term: str,
    *,
    confidence: float,
) -> dict | None:
    name = clean(name)
    weight_text = clean(weight_text)
    due_text = clean(due_text)
    if not name or name.lower() in {"description", "assessment", "total"}:
        return None
    weight = parse_weight(weight_text)
    # A row with neither a weight nor a date is a heading, not an assessment.
    if weight is None and not due_text:
        return None
    quote = " · ".join(part for part in (name, weight_text, due_text) if part)
    return {
        # Zod + the review UI cap names at 200; long PDF cells get clipped.
        "name": name[:200],
        "type": assessment_type(name),
        "due_date": parse_single_date(due_text, term),
        "due_time": parse_single_time(due_text),
        "weight_pct": weight,
        "confidence": confidence,
        "source_quote": quote[:500],
    }
