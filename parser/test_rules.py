"""Rules that do not need a PDF or the corpus."""

from __future__ import annotations

import unittest

from parser.baseline import _from_breakdown_region, parse_looks_usable
from parser.dates import date_following, parse_single_date, parse_single_time
from parser.details import detail_blocks, due_from_body, resolve_due_text, week_windows
from parser.rows import column_index, row_to_assessment
from parser.classify import assessment_type


class Dates(unittest.TestCase):
    def test_one_date_gets_the_term_year(self) -> None:
        self.assertEqual(parse_single_date("Sep 26", "F25"), "2025-09-26")

    def test_a_january_exam_in_a_fall_course_is_the_next_year(self) -> None:
        self.assertEqual(parse_single_date("Jan 8", "F25"), "2026-01-08")

    def test_a_week_label_with_one_real_date_keeps_the_date(self) -> None:
        self.assertEqual(
            parse_single_date("Week 6 - Thursday: October 9", "F25"),
            "2025-10-09",
        )

    def test_several_dates_are_not_a_guess(self) -> None:
        self.assertIsNone(parse_single_date("Sep 26, Oct 25, Nov 7", "F25"))
        self.assertIsNone(parse_single_date("Week 11 (Nov. 23 - 27)", "F26"))

    def test_vague_dates_stay_empty(self) -> None:
        self.assertIsNone(parse_single_date("Weekly", "F25"))
        self.assertIsNone(parse_single_date("TBA", "W26"))
        self.assertIsNone(parse_single_date("Week 7", "F25"))

    def test_the_date_line_may_be_split(self) -> None:
        self.assertEqual(date_following("Date:\nDec 12\nTime: Fri 11:30am"), "Dec 12")

    def test_time_is_the_start_of_a_range(self) -> None:
        self.assertEqual(parse_single_time("Fri 11:30am-1:30pm"), "11:30")


class Types(unittest.TestCase):
    def test_specific_names(self) -> None:
        self.assertEqual(assessment_type("Final Exam"), "exam")
        self.assertEqual(assessment_type("Midterm exam"), "midterm")
        self.assertEqual(assessment_type("Lab quiz"), "quiz")
        self.assertEqual(assessment_type("Final project"), "project")
        self.assertEqual(assessment_type("Lab report"), "lab")
        self.assertEqual(assessment_type("Participation"), "participation")
        self.assertEqual(assessment_type("Something else"), "other")


class Rows(unittest.TestCase):
    def test_header_maps(self) -> None:
        columns = column_index(["Description", "Weighting (%)", "Due Date"])
        self.assertEqual(columns, {"name": 0, "weight": 1, "due": 2})

    def test_row(self) -> None:
        item = row_to_assessment(
            "Quizzes (2)",
            "20%",
            "Oct 7, Nov 11",
            "F25",
            confidence=0.84,
        )
        assert item is not None
        self.assertEqual(item["type"], "quiz")
        self.assertEqual(item["weight_pct"], 20)
        self.assertIsNone(item["due_date"])
        self.assertIn("Quizzes", item["source_quote"])


class BreakdownLines(unittest.TestCase):
    SAMPLE = """
Name Weighting (%)
Entrance Survey (REQUIRED, INDIVIDUAL) 0
Lab Quiz 1 - AutoCAD (INDIVIDUAL) 15
Critical Reflection #1 & Feedback (INDIVIDUAL) *
Critical Reflection #2 & Feedback (INDIVIDUAL) *
Critical Reflection #3 & Feedback (INDIVIDUAL) *
Critical Reflection #4 & Feedback (INDIVIDUAL) *
Critical Reflection #5 & Feedback (INDIVIDUAL) 5
Final Exam (INDIVIDUAL) 25
Total 100
* = drop two lowest. In other words, best two of Reflections#1 - #4 is worth 7%
Log Books
• Fail: Logbook not present (-100% deduction of Team Deliverables)
"""

    def test_bare_weights_without_percent_sign(self) -> None:
        items = _from_breakdown_region(self.SAMPLE, "F26")
        names = [item["name"] for item in items]
        self.assertIn("Lab Quiz 1 - AutoCAD (INDIVIDUAL)", names)
        self.assertIn("Final Exam (INDIVIDUAL)", names)
        quiz = next(item for item in items if "AutoCAD" in item["name"])
        self.assertEqual(quiz["weight_pct"], 15)

    def test_star_rows_kept_individually(self) -> None:
        items = _from_breakdown_region(self.SAMPLE, "F26")
        stars = [item for item in items if "Reflection #" in item["name"] and item["weight_pct"] is None]
        self.assertGreaterEqual(len(stars), 3)

    def test_stops_before_footnotes(self) -> None:
        items = _from_breakdown_region(self.SAMPLE, "F26")
        for item in items:
            self.assertNotIn("drop two lowest", item["name"].lower())
            self.assertNotIn("Logbook", item["name"])

    def test_rejects_footnote_scrape(self) -> None:
        junk = [
            {
                "name": "mplete' and 'Fail' resulting in a deduction",
                "weight_pct": 25,
            },
            {"name": "Peer Evaluations. (", "weight_pct": 50},
            {"name": "w words). Additional evidence", "weight_pct": 100},
        ]
        self.assertFalse(parse_looks_usable(junk))


class DetailDates(unittest.TestCase):
    def test_due_by_weekday_month_day(self) -> None:
        date, time = due_from_body(
            "Individual Assessment. Submit in Feedback Fruits, by 11:59 pm\n"
            "DUE: Reflection due by Sunday, September 27\n",
            "F26",
        )
        self.assertEqual(date, "2026-09-27")
        self.assertEqual(time, "23:59")

    def test_week_span_resolves_to_lab_day(self) -> None:
        date, _time = due_from_body(
            "DUE: Quiz takes place during the Computer Lab in Week 8 (Nov 2 - 6)\n",
            "F26",
        )
        self.assertEqual(date, "2026-11-02")

    def test_days_after_week_lab(self) -> None:
        weeks = week_windows("Week 7 (Oct. 26 - 30)", "F26")
        schedule = [("2026-10-26", "AutoCAD 4 - Section Views Project Prototype Demonstration")]
        date = resolve_due_text(
            "Report due 2 days after Week 7 Design Lab",
            "F26",
            weeks=weeks,
            schedule=schedule,
        )
        self.assertEqual(date, "2026-10-28")

    def test_one_week_after_lab_colon_week(self) -> None:
        weeks = week_windows("Week 3: Sep. 27 - Oct. 2", "F26")
        date = resolve_due_text(
            "Sketch is due one week after the computer lab (in Week 3: Sep. 27 - Oct. 2)",
            "F26",
            weeks=weeks,
            schedule=[("2026-09-21", "Hand Sketch – Perspective")],
        )
        self.assertEqual(date, "2026-09-28")
        # Without a schedule row, fall back to week-start + 7 days.
        fallback = resolve_due_text(
            "Sketch is due one week after the computer lab (in Week 3: Sep. 27 - Oct. 2)",
            "F26",
            weeks=weeks,
            schedule=[],
        )
        self.assertEqual(fallback, "2026-10-04")

    def test_registrar_stays_blank(self) -> None:
        date = resolve_due_text(
            "As set by Registrar. Location: In-person",
            "F26",
            weeks={},
            schedule=[],
        )
        self.assertIsNone(date)

    def test_blocks_split_on_outcomes(self) -> None:
        region = (
            "Quizzes\n"
            "Entrance Survey (Required) n/a\n"
            "DUE: October 1, 2026\n"
            "Course Learning Outcomes Assessed: 7\n"
            "Critical Reflection 1 *\n"
            "DUE: Reflection due by Sunday, September 27\n"
            "Course Learning Outcomes Assessed: 8\n"
        )
        blocks = detail_blocks(region)
        self.assertEqual(len(blocks), 2)
        self.assertEqual(blocks[0][0], "Entrance Survey (Required)")


if __name__ == "__main__":
    unittest.main()
