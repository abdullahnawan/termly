"""Attach concrete due dates from Assessment Details to breakdown rows.

Only one calendar day (or an explicit clock time) is kept. Week spans and
"as set by Registrar" stay blank — same rule as the rest of the parser.
"""

from __future__ import annotations

import re

from parser.dates import parse_single_date, parse_single_time
from parser.rows import clean

_STOP = {
    "a",
    "an",
    "and",
    "the",
    "of",
    "to",
    "in",
    "for",
    "on",
    "by",
    "individual",
    "team",
    "required",
    "assessment",
    "project",
    "report",
    "feedback",
    "n",
    "na",
}

_SECTION_HEADS = re.compile(
    r"^(?:Quizzes|Lab Activities|Project|Assignment|Reflective Activities|Exam)\s*$",
    re.I,
)
_CLO = re.compile(r"^Course Learning Outcomes Assessed\b", re.I)
_DUE_LINE = re.compile(r"^(?:DUE|DATE)\s*:\s*(.*)$", re.I)
_DUE_BY = re.compile(r"due by\s+(.+?)(?:\.|$)", re.I)
_PAGE_HEADER = re.compile(r"^[A-Z]{2,6}\*\d{4}\b.*-\s*\d+$")


def _tokens(name: str) -> set[str]:
    text = name.lower()
    text = re.sub(r"\(.*?\)", " ", text)
    text = re.sub(r"\d+(?:\.\d+)?\s*%", " ", text)
    text = re.sub(r"[^a-z0-9#]+", " ", text)
    return {token for token in text.split() if token and token not in _STOP}


def _score(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    overlap = len(a & b)
    if overlap == 0:
        return 0.0
    # Short detail titles ("Sketching") should still match long breakdown names.
    return overlap / min(len(a), len(b))


def _title_line(line: str) -> bool:
    if not line or _SECTION_HEADS.match(line) or _CLO.match(line):
        return False
    if _PAGE_HEADER.match(line):
        return False
    lowered = line.lower()
    if lowered.startswith(
        (
            "start:",
            "due:",
            "date:",
            "•",
            "*",
            "course learning",
            "individual assessment",
            "team assessment",
            "graduate attributes",
            "log book formative",
            "logbooks will",
            "peer evaluations",
            "pass:",
            "incomplete:",
            "fail:",
            "note ",
        )
    ):
        return False
    if "deduction" in lowered or "formative feedback checks" in lowered:
        return False
    # Titles are short-ish and usually carry a weight, n/a, or *.
    if len(line) > 100:
        return False
    return bool(
        re.search(r"(?:\d+(?:\.\d+)?\s*%|\bn/?a\b|\*|\brequired\b)", line, re.I)
        or re.match(
            r"^(?:Entrance Survey|Lab Quiz|Ethics|Design|Critical Reflection|Self\s*&\s*Peer|Sketching|Final Exam|Log Book)",
            line,
            re.I,
        )
    )


def detail_blocks(region: str) -> list[tuple[str, str]]:
    """(title, body) chunks from an Assessment Details section."""
    lines = []
    for raw in region.splitlines():
        line = clean(raw)
        if line and not _PAGE_HEADER.match(line):
            lines.append(line)

    blocks: list[tuple[str, str]] = []
    title: str | None = None
    body: list[str] = []

    def flush() -> None:
        nonlocal title, body
        if title:
            blocks.append((title, "\n".join(body)))
        title = None
        body = []

    for line in lines:
        if _CLO.match(line):
            flush()
            continue
        if _title_line(line):
            flush()
            title = re.sub(r"\s+\d+(?:\.\d+)?\s*%\s*$", "", line).strip()
            title = re.sub(r"\s+n/?a\s*$", "", title, flags=re.I).strip()
            title = re.sub(r"\s+\*\s*$", "", title).strip()
            body = []
            continue
        if title is not None:
            body.append(line)
    flush()
    return blocks


def _due_texts(body: str) -> list[str]:
    found: list[str] = []
    for raw in body.splitlines():
        line = clean(raw)
        match = _DUE_LINE.match(line)
        if match:
            found.append(match.group(1).strip())
            continue
        by = _DUE_BY.search(line)
        if by:
            found.append(by.group(1).strip())
    return found


def due_from_body(body: str, term: str) -> tuple[str | None, str | None]:
    """First concrete calendar day (and optional time) in a detail body."""
    time = parse_single_time(body)
    for text in _due_texts(body):
        if re.search(r"\bregistrar\b", text, re.I):
            continue
        date = parse_single_date(text, term)
        if date:
            return date, time
    return None, time


def apply_detail_dates(assessments: list[dict], region: str, term: str) -> None:
    """Fill blank due_at fields when Assessment Details names a single day."""
    if not region or not assessments:
        return
    blocks = detail_blocks(region)
    if not blocks:
        return

    used: set[int] = set()
    for item in assessments:
        if item.get("due_date"):
            continue
        want = _tokens(item["name"])
        best_i = -1
        best_score = 0.0
        for index, (title, _body) in enumerate(blocks):
            if index in used:
                continue
            score = _score(want, _tokens(title))
            if score > best_score:
                best_score = score
                best_i = index
        if best_i < 0 or best_score < 0.4:
            continue
        date, time = due_from_body(blocks[best_i][1], term)
        used.add(best_i)
        if date:
            item["due_date"] = date
            item["source_quote"] = (item["source_quote"] + f" · Date: {date}")[:500]
            # Concrete detail dates beat the generic table confidence.
            item["confidence"] = max(float(item.get("confidence") or 0), 0.82)
        if time and not item.get("due_time"):
            item["due_time"] = time
