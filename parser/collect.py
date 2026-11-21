"""Collect published University of Guelph course outlines.

The Colleague catalog at colleague-ss.uoguelph.ca/Student/Courses lists every
subject. It does not store syllabi. Each subject code from that catalog is
searched on the public course-outline index (calendar.uoguelph.ca), and a
section whose outline is actually published is saved as a PDF plus a gold
label taken from the instructor's assessment table.

Raw PDFs stay on disk and out of git. They are the university's documents.
What gets committed is the manifest: course, term, URL, and the label file
names. Re-run this script to fetch the PDFs again.

Usage:
    python -m parser.collect --term F25 --limit 150
"""

from __future__ import annotations

import argparse
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from parser.gold import label_outline, pdf_href

ROOT = Path(__file__).resolve().parents[1]
CORPUS = ROOT / "corpus"
RAW = CORPUS / "raw"
LABELS = CORPUS / "labels"
API = "https://calendar.uoguelph.ca/class-search/api/?page=fose&route="
SEARCH_PAGE = "https://calendar.uoguelph.ca/class-search/"
UA = "termly-corpus/0.1 (University of Guelph student project; public course outlines)"

# Subjects on the Colleague catalog that are not academic courses.
SKIP_SUBJECTS = {"COOP", "WKEX", "UNIV"}


def _request(url: str, data: bytes | None = None, accept: str = "*/*") -> bytes:
    req = urllib.request.Request(
        url,
        data=data,
        headers={"User-Agent": UA, "Accept": accept},
    )
    with urllib.request.urlopen(req, timeout=60) as response:
        return response.read()


def _api(route: str, payload: dict) -> dict:
    # The outline app reads a URI-encoded JSON body, same as its own page does.
    body = urllib.parse.quote(json.dumps(payload), safe="").encode()
    raw = _request(
        API + route,
        data=body,
        accept="application/json",
    )
    return json.loads(raw.decode("utf-8"))


def subject_codes() -> list[str]:
    html = _request(SEARCH_PAGE, accept="text/html").decode("utf-8", "replace")
    select = re.search(
        r'<select id="crit-subject".*?</select>',
        html,
        re.DOTALL,
    )
    if not select:
        raise RuntimeError("subject dropdown missing from the outline search page")
    codes = re.findall(r'<option value="([A-Z]{2,6})">', select.group(0))
    # The page lists each subject once. Drop anything we cannot search.
    seen: list[str] = []
    for code in codes:
        if code not in seen and code not in SKIP_SUBJECTS:
            seen.append(code)
    if not seen:
        raise RuntimeError("no subject codes on the outline search page")
    return seen


def sections_for(subject: str, term: str) -> list[dict]:
    payload = {"other": {"srcdb": term}, "criteria": [{"field": "subject", "value": subject}]}
    result = _api("search", payload)
    if result.get("fatal"):
        raise RuntimeError(result["fatal"])
    # One outline per course. Section 01 wins; otherwise the first section.
    by_code: dict[str, dict] = {}
    for item in result.get("results") or []:
        code = item.get("code") or ""
        if not re.fullmatch(r"[A-Z]{2,6}\*\d{4}", code):
            continue
        current = by_code.get(code)
        if current is None or item.get("no") == "01":
            by_code[code] = item
    return list(by_code.values())


def outline_url(details: dict) -> str | None:
    html = details.get("syllabus") or ""
    if "No course outline" in html:
        return None
    match = re.search(r'href="(/syllabi/[^"]+/index\.html)"', html)
    return "https://calendar.uoguelph.ca" + match.group(1) if match else None


def fetch_outline(url: str) -> str | None:
    try:
        return _request(url, accept="text/html").decode("utf-8", "replace")
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise


def save_pdf(page_url: str, href: str, dest: Path) -> None:
    pdf_url = urllib.parse.urljoin(page_url, href)
    data = _request(pdf_url, accept="application/pdf")
    if not data.startswith(b"%PDF"):
        raise RuntimeError(f"not a pdf: {pdf_url}")
    dest.write_bytes(data)


def doc_id(term: str, code: str, section: str) -> str:
    return f"{term}-{code.replace('*', '-')}-{section}"


def collect(term: str, limit: int) -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    LABELS.mkdir(parents=True, exist_ok=True)
    manifest_path = CORPUS / "manifest.json"
    done: dict[str, dict] = {}
    if manifest_path.exists():
        done = {item["id"]: item for item in json.loads(manifest_path.read_text(encoding="utf-8"))}

    subjects = subject_codes()
    print(f"{len(subjects)} subjects, term {term}, have {len(done)}, want {limit}")

    # Round-robin so one big department does not fill the corpus.
    queues: dict[str, list[dict]] = {}
    for subject in subjects:
        if len(done) >= limit:
            break
        try:
            queues[subject] = sections_for(subject, term)
        except (urllib.error.URLError, TimeoutError, RuntimeError) as error:
            print(f"  {subject}: search failed ({error})")
            queues[subject] = []
        time.sleep(0.15)
        print(f"  {subject}: {len(queues[subject])} courses", flush=True)

    pending = {subject: list(items) for subject, items in queues.items()}
    while len(done) < limit and any(pending.values()):
        for subject in subjects:
            if len(done) >= limit:
                break
            if not pending[subject]:
                continue
            item = pending[subject].pop(0)
            code = item["code"]
            section = item.get("no") or "01"
            ident = doc_id(term, code, section)
            if ident in done:
                continue
            try:
                details = _api(
                    "details",
                    {
                        "group": f"code:{code}",
                        "key": f"crn:{item['crn']}",
                        "srcdb": term,
                        "matched": f"crn:{item['crn']}",
                    },
                )
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
                print(f"  {ident}: details failed ({error})")
                time.sleep(0.3)
                continue
            url = outline_url(details)
            if not url:
                continue
            html = fetch_outline(url)
            if not html:
                continue
            href = pdf_href(html)
            if not href:
                continue
            label = label_outline(
                html,
                term=term,
                course_code=code,
                section=section,
                url=url,
            )
            if label is None:
                continue
            pdf_path = RAW / f"{ident}.pdf"
            try:
                save_pdf(url, href, pdf_path)
            except (urllib.error.URLError, TimeoutError, RuntimeError) as error:
                print(f"  {ident}: pdf failed ({error})")
                continue
            (LABELS / f"{ident}.json").write_text(
                json.dumps(label, indent=2),
                encoding="utf-8",
            )
            done[ident] = {
                "id": ident,
                "subject": subject,
                "course_code": code,
                "section": section,
                "term": term,
                "title": label["course_title"],
                "url": url,
                "pdf": str(pdf_path.relative_to(ROOT)).replace("\\", "/"),
                "label": f"corpus/labels/{ident}.json",
                "assessments": len(label["assessments"]),
            }
            manifest_path.write_text(
                json.dumps(list(done.values()), indent=2),
                encoding="utf-8",
            )
            print(f"  saved {ident} ({len(label['assessments'])} assessments) [{len(done)}/{limit}]", flush=True)
            time.sleep(0.1)

    print(f"done: {len(done)} outlines")


def relabel() -> None:
    """Rebuild gold labels from the published pages. Does not touch the PDFs."""
    manifest = json.loads((CORPUS / "manifest.json").read_text(encoding="utf-8"))
    for item in manifest:
        html = fetch_outline(item["url"])
        if not html:
            raise RuntimeError(f"outline page gone: {item['url']}")
        label = label_outline(
            html,
            term=item["term"],
            course_code=item["course_code"],
            section=item["section"],
            url=item["url"],
        )
        if label is None:
            raise RuntimeError(f"no assessment table: {item['id']}")
        (LABELS / f"{item['id']}.json").write_text(json.dumps(label, indent=2), encoding="utf-8")
        item["assessments"] = len(label["assessments"])
        item["title"] = label["course_title"]
        print(f"  relabeled {item['id']} ({len(label['assessments'])})", flush=True)
        time.sleep(0.05)
    manifest_path = CORPUS / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"relabeled {len(manifest)}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--term", default="F25")
    parser.add_argument("--limit", type=int, default=150)
    parser.add_argument("--relabel", action="store_true")
    args = parser.parse_args()
    if args.relabel:
        relabel()
    else:
        collect(args.term, args.limit)


if __name__ == "__main__":
    main()
