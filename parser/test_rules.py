"""Rules that do not need a PDF or the corpus."""

from __future__ import annotations

import unittest

from parser.dates import date_following, parse_single_date, parse_single_time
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


if __name__ == "__main__":
    unittest.main()
