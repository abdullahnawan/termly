"""Attach due dates from Assessment Details to breakdown rows.

Prefers a single named calendar day. When the outline only gives a week
window or "N days after Week K lab", resolve it from the stated range or
the weekly schedule table — still never invent a registrar final.
"""

from __future__ import annotations

import re
from datetime import date, timedelta

from parser.dates import (
    DATE_RE,
    MONTHS,
    iso_from_month_day,
    parse_single_date,
    parse_single_time,
)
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
_MONTH_ALT = "|".join(sorted(MONTHS, key=len, reverse=True))
_WEEK_RANGE = re.compile(
    rf"""
    Week\s*(?P<num>\d+)\s*
    (?:
        \(\s*
          (?P<m1>{_MONTH_ALT})\.?
          \s*(?P<d1>\d{{1,2}})
          \s*[-–—]\s*
          (?:(?P<m2>{_MONTH_ALT})\.?\s*)?
          (?P<d2>\d{{1,2}})
        \s*\)
      | :\s*
          (?P<m1b>{_MONTH_ALT})\.?
          \s*(?P<d1b>\d{{1,2}})
          \s*[-–—]\s*
          (?:(?P<m2b>{_MONTH_ALT})\.?\s*)?
          (?P<d2b>\d{{1,2}})
    )
    """,
    re.I | re.VERBOSE,
)
_WEEK_ONLY = re.compile(r"\bWeek\s*(\d+)\b", re.I)
_DAYS_AFTER_WEEK_LAB = re.compile(
    r"(\d+)\s*days?\s+after\s+Week\s*(\d+)\s+design\s+lab",
    re.I,
)
_DAYS_AFTER_PERFORMANCE = re.compile(
    r"(\d+)\s*days?\s+after\s+Design\s+(?:Challenge\s+)?Performance",
    re.I,
)
_WEEK_THEN_DAYS_AFTER = re.compile(
    r"Week\s*(\d+)\s*[–\-—,]\s*(\d+)\s*days?\s+after",
    re.I,
)
_SCHED_LINE = re.compile(r"^(\d{1,2})/(\d{1,2})\s+(.+)$")
_ONE_WEEK_AFTER = re.compile(
    r"one week after.*?computer lab.*?\(in\s+(Week\s*\d+\s*[:\(][^)]+)\)?",
    re.I,
)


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


def _month_num(name: str) -> int:
    return MONTHS[name.lower().rstrip(".")]


def _add_days(iso: str, days: int) -> str | None:
    try:
        year, month, day = (int(part) for part in iso.split("-"))
        nxt = date(year, month, day) + timedelta(days=days)
    except ValueError:
        return None
    return nxt.isoformat()


def week_windows(text: str, term: str) -> dict[int, tuple[str, str]]:
    """Week number → (start_iso, end_iso) from 'Week 8 (Nov 2 - 6)' phrases."""
    found: dict[int, tuple[str, str]] = {}
    for match in _WEEK_RANGE.finditer(text):
        num = int(match.group("num"))
        m1 = match.group("m1") or match.group("m1b")
        d1 = match.group("d1") or match.group("d1b")
        m2 = match.group("m2") or match.group("m2b") or m1
        d2 = match.group("d2") or match.group("d2b")
        if not (m1 and d1 and d2):
            continue
        start = iso_from_month_day(_month_num(m1), int(d1), term)
        end = iso_from_month_day(_month_num(m2), int(d2), term)
        if start and end:
            found[num] = (start, end)
    return found


def schedule_days(text: str, term: str) -> list[tuple[str, str]]:
    """(iso_date, row_text) from weekly timetable lines like '11/2 AutoCAD Quiz …'."""
    rows: list[tuple[str, str]] = []
    for raw in text.splitlines():
        line = clean(raw)
        match = _SCHED_LINE.match(line)
        if not match:
            continue
        iso = iso_from_month_day(int(match.group(1)), int(match.group(2)), term)
        if iso:
            rows.append((iso, match.group(3)))
    return rows


def _schedule_hit(rows: list[tuple[str, str]], *needles: str) -> str | None:
    for iso, label in rows:
        low = label.lower()
        if all(needle.lower() in low for needle in needles):
            return iso
    return None


def _design_lab_day(weeks: dict[int, tuple[str, str]], schedule: list[tuple[str, str]], week: int) -> str | None:
    # Prefer a schedule row in that week that mentions design / prototype / performance.
    window = weeks.get(week)
    if window:
        start, end = window
        for iso, label in schedule:
            if start <= iso <= end and re.search(
                r"design|prototype|performance|challenge", label, re.I
            ):
                return iso
        return start
    return _schedule_hit(schedule, "prototype") or _schedule_hit(schedule, "design project")


def _performance_day(weeks: dict[int, tuple[str, str]], schedule: list[tuple[str, str]]) -> str | None:
    hit = _schedule_hit(schedule, "performance")
    if hit:
        return hit
    if 11 in weeks:
        return weeks[11][0]
    return None


def resolve_due_text(
    text: str,
    term: str,
    *,
    weeks: dict[int, tuple[str, str]],
    schedule: list[tuple[str, str]],
) -> str | None:
    """Turn one DUE/DATE value into YYYY-MM-DD when the outline supports it."""
    if not text or re.search(r"\bregistrar\b", text, re.I):
        return None

    direct = parse_single_date(text, term)
    if direct:
        return direct

    after_lab = _DAYS_AFTER_WEEK_LAB.search(text)
    if after_lab:
        base = _design_lab_day(weeks, schedule, int(after_lab.group(2)))
        if base:
            return _add_days(base, int(after_lab.group(1)))

    week_then = _WEEK_THEN_DAYS_AFTER.search(text)
    if week_then:
        days = int(week_then.group(2))
        week_num = int(week_then.group(1))
        if re.search(r"performance", text, re.I):
            base = _performance_day(weeks, schedule)
        else:
            base = _design_lab_day(weeks, schedule, week_num)
        if base:
            return _add_days(base, days)

    after_perf = _DAYS_AFTER_PERFORMANCE.search(text)
    if after_perf:
        base = _performance_day(weeks, schedule)
        if base:
            return _add_days(base, int(after_perf.group(1)))

    one_week = _ONE_WEEK_AFTER.search(text)
    if one_week:
        # "one week after the computer lab (in Week 3: Sep. 27 - Oct. 2)"
        # Prefer schedule sketch day + 7; else first day of that week + 7.
        sketch = _schedule_hit(schedule, "sketch")
        if sketch:
            return _add_days(sketch, 7)
        week_ref = _WEEK_RANGE.search(one_week.group(0)) or _WEEK_RANGE.search(text)
        if week_ref:
            num = int(week_ref.group("num"))
            window = weeks.get(num)
            if window:
                return _add_days(window[0], 7)
            m1 = week_ref.group("m1") or week_ref.group("m1b")
            d1 = week_ref.group("d1") or week_ref.group("d1b")
            if m1 and d1:
                start = iso_from_month_day(_month_num(m1), int(d1), term)
                if start:
                    return _add_days(start, 7)

    week_range = _WEEK_RANGE.search(text)
    if week_range:
        m1 = week_range.group("m1") or week_range.group("m1b")
        d1 = week_range.group("d1") or week_range.group("d1b")
        m2 = week_range.group("m2") or week_range.group("m2b") or m1
        d2 = week_range.group("d2") or week_range.group("d2b")
        start = iso_from_month_day(_month_num(m1), int(d1), term) if m1 and d1 else None
        end = iso_from_month_day(_month_num(m2), int(d2), term) if m2 and d2 else None
        # In-lab / "takes place during" → first day (usually the scheduled lab).
        # Otherwise treat the window end as the deadline.
        if re.search(r"takes place|during the|performance in", text, re.I):
            if start and end:
                for iso, _label in schedule:
                    if start <= iso <= end:
                        return iso
            return start
        return end

    week_only = _WEEK_ONLY.search(text)
    if week_only and (window := weeks.get(int(week_only.group(1)))):
        if re.search(r"takes place|during the|performance", text, re.I):
            return window[0]
        return window[1]

    return None


def due_from_body(
    body: str,
    term: str,
    *,
    weeks: dict[int, tuple[str, str]] | None = None,
    schedule: list[tuple[str, str]] | None = None,
    full_text: str = "",
) -> tuple[str | None, str | None]:
    """Best due date (and optional time) in a detail body."""
    weeks = weeks if weeks is not None else week_windows(full_text or body, term)
    schedule = schedule if schedule is not None else schedule_days(full_text or body, term)
    time = parse_single_time(body)
    for text in _due_texts(body):
        date = resolve_due_text(text, term, weeks=weeks, schedule=schedule)
        if date:
            return date, time
    return None, time


def apply_detail_dates(assessments: list[dict], region: str, term: str, full_text: str = "") -> None:
    """Fill blank due fields from Assessment Details (+ week/schedule resolution)."""
    if not region or not assessments:
        return
    blocks = detail_blocks(region)
    if not blocks:
        return

    corpus = f"{full_text}\n{region}"
    weeks = week_windows(corpus, term)
    schedule = schedule_days(corpus, term)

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
        date, time = due_from_body(
            blocks[best_i][1],
            term,
            weeks=weeks,
            schedule=schedule,
            full_text=corpus,
        )
        used.add(best_i)
        if date:
            item["due_date"] = date
            item["source_quote"] = (item["source_quote"] + f" · Date: {date}")[:500]
            item["confidence"] = max(float(item.get("confidence") or 0), 0.8)
        if time and not item.get("due_time"):
            item["due_time"] = time
