"""Rules baseline. Reads a syllabus PDF and returns the parser JSON.

It looks for a table whose header is a description, a weight, and a due date,
which is how a course outline states its assessments. When that table is
missing it falls back to lines that contain a percentage. A date that is not
exactly one calendar date is left null. Nothing here calls a model.
"""

from __future__ import annotations

import re
from pathlib import Path

from parser.dates import date_following, parse_single_date, parse_single_time
from parser.rows import clean, column_index, row_to_assessment

MODEL = "rules-1"

_CODE = re.compile(r"\b([A-Z]{2,6}\*\d{4})\b")
_TERM = re.compile(r"\b(Fall|Winter|Summer)\s+(20)?(\d{2})\b", re.I)
_SEASON = {"fall": "F", "winter": "W", "summer": "S"}
_PERCENT_LINE = re.compile(r"(.{3,80}?)(\d+(?:\.\d+)?)\s*%")


def _pdfium_text(path: Path) -> str:
    import pypdfium2 as pdfium

    doc = pdfium.PdfDocument(path)
    try:
        return "\n".join(page.get_textpage().get_text_bounded() for page in doc)
    finally:
        doc.close()


def _text_and_tables(path: Path) -> tuple[str, list[list[list[str | None]]]]:
    import pdfplumber

    texts: list[str] = []
    tables: list[list[list[str | None]]] = []
    try:
        with pdfplumber.open(path) as pdf:
            for page in pdf.pages:
                texts.append(page.extract_text() or "")
                for table in page.extract_tables() or []:
                    tables.append(table)
        return "\n".join(texts), tables
    except pdfplumber.utils.exceptions.PdfminerException:
        # A few outlines are PDFs pdfminer rejects. The text is still readable.
        return _pdfium_text(path), []


def _term_from_text(text: str, filename: str) -> str:
    match = _TERM.search(text)
    if match:
        return f"{_SEASON[match.group(1).lower()]}{match.group(3)}"
    named = re.search(r"\b([FWS]\d{2})\b", filename)
    return named.group(1) if named else ""


def _title(text: str, code: str) -> str:
    # The real title line is "CIS*1250 - Software Design I". Page headers look
    # like "CIS*1250 01: Software Design I - 2", and the " - 2" is a page number.
    for line in text.splitlines():
        line = clean(line)
        if code and line.startswith(f"{code} - "):
            title = line.split(" - ", 1)[1].strip()
            if title and not re.fullmatch(r"\d+", title):
                return title
    return code


def _slice(text: str, start: str, ends: tuple[str, ...]) -> str:
    match = re.search(re.escape(start), text, re.I)
    if not match:
        return ""
    rest = text[match.end() :]
    stop = len(rest)
    for end in ends:
        found = re.search(re.escape(end), rest, re.I)
        if found:
            stop = min(stop, found.start())
    return rest[:stop]


_PAGE_HEADER = re.compile(r"^[A-Z]{2,6}\*\d{4}\b.*-\s*\d+$")
_REGION_ENDS = ("Assessment Details", "Grading Schemes", "Last Day to Drop", "Course Grading")


def _table_rows(table: list[list[str | None]]) -> list[list[str]]:
    rows = [[clean(cell) for cell in (row or [])] for row in table]
    return [row for row in rows if any(row)]


def _items_from_headered(rows: list[list[str]], term: str) -> list[dict] | None:
    columns = column_index(rows[0])
    if columns is None:
        return None
    found = []
    for row in rows[1:]:
        def cell(key: str, row: list[str] = row) -> str:
            index = columns.get(key)
            if index is None or index >= len(row):
                return ""
            return row[index]

        item = row_to_assessment(cell("name"), cell("weight"), cell("due"), term, confidence=0.84)
        if item:
            found.append(item)
    return found


def _continuation(rows: list[list[str]], term: str) -> list[dict]:
    """A table that starts on the next page has no header row. Keep rows with a percent."""
    if not rows or column_index(rows[0]) is not None:
        return []
    found = []
    for row in rows:
        if len(row) < 2 or "%" not in row[1]:
            continue
        due = row[2] if len(row) > 2 else ""
        item = row_to_assessment(row[0], row[1], due, term, confidence=0.8)
        if item:
            found.append(item)
    return found


def _from_tables(tables: list[list[list[str | None]]], term: str, text: str) -> list[dict]:
    parsed: list[tuple[int, list[dict]]] = []
    for index, table in enumerate(tables):
        rows = _table_rows(table)
        if len(rows) < 2:
            continue
        items = _items_from_headered(rows, term)
        if items:
            parsed.append((index, items))
    if not parsed:
        return []
    region = _slice(text, "Assessment Breakdown", _REGION_ENDS)

    def hits(items: list[dict]) -> int:
        if not region:
            return 0
        return sum(1 for item in items if item["name"][:48] in region)

    # The breakdown table, not a later table that repeats the work in more detail.
    index, items = max(parsed, key=lambda pair: (hits(pair[1]), -pair[0]))
    if index + 1 < len(tables):
        have = {item["name"] for item in items}
        for extra in _continuation(_table_rows(tables[index + 1]), term):
            if extra["name"] not in have:
                items.append(extra)
    return items


def _from_lines(text: str, term: str) -> list[dict]:
    region = _slice(text, "Assessment Breakdown", _REGION_ENDS)
    lines = []
    for raw in (region or text).splitlines():
        line = clean(raw)
        if line and not _PAGE_HEADER.match(line):
            lines.append(line)
    found = []
    index = 0
    while index < len(lines):
        match = _PERCENT_LINE.search(lines[index])
        if not match:
            index += 1
            continue
        name = clean(match.group(1)).strip(" -:|")
        due = clean(lines[index][match.end() :])
        extra: list[str] = []
        nxt = index + 1
        while nxt < len(lines) and not _PERCENT_LINE.search(lines[nxt]):
            lowered = lines[nxt].lower()
            if lowered.startswith(("assessment detail", "grading scheme", "description weighting")):
                break
            extra.append(lines[nxt])
            if len(extra) == 12:
                nxt += 1
                break
            nxt += 1
        full_name = clean(" ".join([name, *extra])) or name
        if len(name) >= 3 and name.lower() not in {"weighting", "weight", "description"}:
            item = row_to_assessment(full_name, match.group(2) + "%", due, term, confidence=0.55)
            if item:
                found.append(item)
        index = max(nxt, index + 1)
    return found


def _apply_final(assessments: list[dict], text: str, term: str) -> None:
    block = _slice(text, "Final Exam", ("Grading Schemes", "Last Day to Drop", "Course Grading"))
    date_line = date_following(block)
    date = parse_single_date(date_line, term) if date_line else None
    time = parse_single_time(date_line) or parse_single_time(block)
    if not date and not time:
        return
    for item in assessments:
        if item["type"] != "exam" or item["due_date"] is not None:
            continue
        if date:
            item["due_date"] = date
            item["source_quote"] = (item["source_quote"] + f" · Date: {date}")[:500]
        if time and not item["due_time"]:
            item["due_time"] = time
        break


def parse_pdf(path: str | Path) -> dict:
    path = Path(path)
    text, tables = _text_and_tables(path)
    code_match = _CODE.search(text)
    code = code_match.group(1) if code_match else ""
    term = _term_from_text(text, path.stem)
    assessments = _from_tables(tables, term, text) or _from_lines(text, term)
    _apply_final(assessments, text, term)
    notes = clean(_slice(text, "Grading Schemes", ("Last Day to Drop", "Course Grading Policies")))
    notes = re.sub(r"^Grading Schemes\s*", "", notes).strip()
    return {
        "course_code": code,
        "course_title": _title(text, code)[:200],
        "term": term,
        "assessments": assessments,
        "grading_notes": notes[:500] or None,
        "model": MODEL,
    }


def main() -> None:
    import json
    import sys

    if len(sys.argv) != 2:
        raise SystemExit("usage: python -m parser.baseline <syllabus.pdf>")
    json.dump(parse_pdf(sys.argv[1]), sys.stdout, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
