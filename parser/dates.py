"""Turn the dates an outline actually writes into ISO dates, or into nothing.

A vague date ("Week 7", "TBA", "Weekly") stays empty. A list of dates stays
empty too: the row is one assessment, and picking one of the dates would be
a guess. The year comes from the term, not from the line.
"""

from __future__ import annotations

import re

MONTHS = {
    "jan": 1,
    "january": 1,
    "feb": 2,
    "february": 2,
    "mar": 3,
    "march": 3,
    "apr": 4,
    "april": 4,
    "may": 5,
    "jun": 6,
    "june": 6,
    "jul": 7,
    "july": 7,
    "aug": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "oct": 10,
    "october": 10,
    "nov": 11,
    "november": 11,
    "dec": 12,
    "december": 12,
}

# A single calendar date, with the year optional. "Sep 26", "September 26, 2025",
# "2025-09-26", "9/26/2025".
_MONTH = "|".join(sorted(MONTHS, key=len, reverse=True))
DATE_RE = re.compile(
    rf"""
    (?:
        (?P<month>{_MONTH})\.?\s+(?P<day>\d{{1,2}})(?:st|nd|rd|th)?
        (?:[\s,]+(?P<year>\d{{4}}))?
      | (?P<iso>\d{{4}}-\d{{2}}-\d{{2}})
      | (?P<mdy_m>\d{{1,2}})/(?P<mdy_d>\d{{1,2}})/(?P<mdy_y>\d{{2,4}})
    )
    """,
    re.IGNORECASE | re.VERBOSE,
)

TIME_RE = re.compile(
    r"\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b",
    re.IGNORECASE,
)


def term_anchor(term: str) -> tuple[int, str]:
    """Return (year, season) for a code like F25 / W26 / S25."""
    season = term[0].upper()
    year = 2000 + int(term[1:])
    return year, season


def _year_for(month: int, term: str) -> int:
    year, season = term_anchor(term)
    if season == "F":
        # Fall runs into January for deferred exams.
        return year + 1 if month <= 4 else year
    if season == "W":
        return year - 1 if month >= 9 else year
    # Summer.
    return year


def iso_from_month_day(month: int, day: int, term: str) -> str | None:
    if not (1 <= month <= 12 and 1 <= day <= 31):
        return None
    year = _year_for(month, term)
    return f"{year:04d}-{month:02d}-{day:02d}"


def parse_single_date(text: str, term: str) -> str | None:
    """One concrete date, or None when the cell is blank, vague, or several dates."""
    if text is None:
        return None
    raw = " ".join(str(text).replace("\xa0", " ").split())
    if not raw:
        return None
    found = list(DATE_RE.finditer(raw))
    # "Week 6, Thursday October 9" is October 9. "Week 7" and "Sep 26, Oct 25"
    # are not one date, so they stay empty rather than a guess.
    if len(found) != 1:
        return None
    match = found[0]
    # "Nov. 23 - 27" / "Nov 23-27" is a span, not one calendar day.
    after = raw[match.end() :]
    if re.match(r"\s*[-–—]\s*\d{1,2}\b", after):
        return None
    if match.group("iso"):
        return match.group("iso")
    if match.group("mdy_m"):
        month = int(match.group("mdy_m"))
        day = int(match.group("mdy_d"))
        year = int(match.group("mdy_y"))
        if year < 100:
            year += 2000
    else:
        month = MONTHS[match.group("month").lower().rstrip(".")]
        day = int(match.group("day"))
        year = int(match.group("year")) if match.group("year") else _year_for(month, term)
    if not (1 <= month <= 12 and 1 <= day <= 31):
        return None
    return f"{year:04d}-{month:02d}-{day:02d}"


def date_following(text: str) -> str:
    """The value of a 'Date:' line. The date is often on the next line in the HTML."""
    lines = [" ".join(line.replace("\xa0", " ").split()) for line in text.splitlines()]
    lines = [line for line in lines if line]
    for index, line in enumerate(lines):
        if line.lower().startswith("date:"):
            rest = line.split(":", 1)[1].strip()
            if rest:
                return rest
            if index + 1 < len(lines):
                return lines[index + 1]
            return ""
    return ""


def parse_single_time(text: str) -> str | None:
    """First clock time on a line, as HH:MM. A range keeps the start."""
    if not text:
        return None
    match = TIME_RE.search(str(text))
    if not match:
        return None
    hour = int(match.group(1))
    minute = int(match.group(2) or "0")
    ampm = match.group(3).lower().replace(".", "")
    if ampm == "pm" and hour < 12:
        hour += 12
    if ampm == "am" and hour == 12:
        hour = 0
    if hour > 23 or minute > 59:
        return None
    return f"{hour:02d}:{minute:02d}"
