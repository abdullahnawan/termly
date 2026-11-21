"""Gold labels from a published outline page.

The assessment table on the HTML page is the instructor's own list. It is
the answer key. The parser is scored on the PDF and never reads this HTML.
"""

from __future__ import annotations

import re
from html.parser import HTMLParser

from parser.dates import date_following, parse_single_date, parse_single_time
from parser.rows import clean, column_index, row_to_assessment

_SECTION = re.compile(
    r'<section\b[^>]*\bid="(?P<id>[^"]+)"[^>]*>(?P<body>.*?)</section>',
    re.IGNORECASE | re.DOTALL,
)
_ROW = re.compile(r"<tr\b[^>]*>(.*?)</tr>", re.IGNORECASE | re.DOTALL)
_CELL = re.compile(r"<t[dh]\b[^>]*>(.*?)</t[dh]>", re.IGNORECASE | re.DOTALL)
_TAG = re.compile(r"<[^>]+>")
_TITLE = re.compile(
    r'<h2\b[^>]*class="course-title"[^>]*>\s*([^<]+?)\s*</h2>',
    re.IGNORECASE,
)
_PDF = re.compile(
    r'<a\b[^>]*\bid="download-pdf-btn"[^>]*\bhref="([^"]+)"',
    re.IGNORECASE,
)


class _Text(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._skip = 0

    def handle_starttag(self, tag: str, attrs) -> None:
        if tag in {"script", "style"}:
            self._skip += 1
        if tag in {"p", "br", "li", "tr", "h2", "div"}:
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in {"script", "style"} and self._skip:
            self._skip -= 1

    def handle_data(self, data: str) -> None:
        if not self._skip:
            self.parts.append(data)

    def text(self) -> str:
        return re.sub(r"[ \t]+", " ", "".join(self.parts))


def _cell_text(html: str) -> str:
    return clean(_TAG.sub(" ", html))


def _sections(html: str) -> dict[str, str]:
    return {match.group("id"): match.group("body") for match in _SECTION.finditer(html)}


def _table_rows(section_html: str) -> list[list[str]]:
    rows = []
    for row in _ROW.findall(section_html):
        cells = [_cell_text(cell) for cell in _CELL.findall(row)]
        if any(cells):
            rows.append(cells)
    return rows


def pdf_href(html: str) -> str | None:
    match = _PDF.search(html)
    return match.group(1) if match else None


def _apply_final_exam(assessments: list[dict], final_html: str, term: str) -> None:
    text = _Text()
    text.feed(final_html)
    body = text.text()
    date_line = date_following(body)
    date = parse_single_date(date_line, term) if date_line else None
    time = parse_single_time(date_line) or parse_single_time(body)
    if not date and not time:
        return
    for item in assessments:
        if item["type"] != "exam" or item["due_date"] is not None:
            continue
        if date:
            item["due_date"] = date
        if time and item["due_time"] is None:
            item["due_time"] = time
        if date:
            item["source_quote"] = (item["source_quote"] + f" · Date: {date}").strip()
        break


def label_outline(html: str, *, term: str, course_code: str, section: str, url: str) -> dict | None:
    sections = _sections(html)
    table = sections.get("assessmenttable")
    if not table:
        return None
    rows = _table_rows(table)
    if len(rows) < 2:
        return None
    columns = column_index(rows[0])
    if columns is None:
        return None
    assessments = []
    for row in rows[1:]:
        def cell(key: str) -> str:
            index = columns.get(key)
            if index is None or index >= len(row):
                return ""
            return row[index]

        item = row_to_assessment(cell("name"), cell("weight"), cell("due"), term, confidence=1)
        if item:
            assessments.append(item)
    if not assessments:
        return None
    if "finalexam" in sections:
        _apply_final_exam(assessments, sections["finalexam"], term)

    title_match = _TITLE.search(html)
    title = clean(title_match.group(1)) if title_match else course_code
    # "CIS*1250 - Software Design I" -> the part after the dash.
    if " - " in title:
        title = title.split(" - ", 1)[1].strip()

    notes = ""
    if "gradingschemes" in sections:
        text = _Text()
        text.feed(sections["gradingschemes"])
        notes = clean(text.text())
        notes = re.sub(r"^Grading Schemes\s*", "", notes).strip()
        notes = notes[:500]

    return {
        "course_code": course_code,
        "course_title": title or course_code,
        "term": term,
        "section": section,
        "source_url": url,
        "assessments": assessments,
        "grading_notes": notes or None,
    }
