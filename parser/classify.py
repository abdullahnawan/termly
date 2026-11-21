"""Map an assessment name onto the fixed type list. Keyword order matters:
"final exam" is an exam, "lab quiz" is a quiz, "lab report" is a lab.
"""

from __future__ import annotations

import re

ASSESSMENT_TYPES = (
    "exam",
    "midterm",
    "quiz",
    "assignment",
    "lab",
    "project",
    "participation",
    "other",
)

# First match wins. "Midterm exam" is a midterm, "lab quiz" is a quiz,
# "final project" is a project. A bare "exam" is the final.
_RULES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("midterm", re.compile(r"\b(mid-?terms?|term\s+tests?)\b", re.I)),
    ("quiz", re.compile(r"\b(quizzes|quiz|pop\s+tests?)\b", re.I)),
    ("project", re.compile(r"\bprojects?\b", re.I)),
    (
        "participation",
        re.compile(r"\b(participation|attendance|professionalism)\b", re.I),
    ),
    ("lab", re.compile(r"\b(labs?|practicals?)\b", re.I)),
    (
        "assignment",
        re.compile(
            r"\b(assignments?|homework|essays?|papers?|reports?|write-?ups?|problem\s+sets?|worksheets?)\b",
            re.I,
        ),
    ),
    ("exam", re.compile(r"\b(final\s+exams?|examinations?|exams?)\b", re.I)),
)


def assessment_type(name: str) -> str:
    for label, pattern in _RULES:
        if pattern.search(name or ""):
            return label
    return "other"
