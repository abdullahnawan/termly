Syllabus Sync: Instructions

Feature 1 of 3 in Termly. Read termly-instructions.md first for the stack, shared rules and conventions.

Purpose

Syllabus Sync is why students sign up. A student uploads a course outline PDF and ends up with every deadline in their calendar, a grade calculator and early warnings about heavy weeks. It also creates the courses and assessments data the other two features depend on.

User flow
The student picks their school and term during onboarding.
They upload one or more syllabus PDFs (drag-and-drop, or the camera on mobile).
Before parsing, check shared_syllabi for the same school, course code and term. If a match exists, offer "Import 14 deadlines confirmed by classmates" and skip parsing.
Otherwise, send the PDF to the Claude API (PDF input) and get structured JSON back.
Review screen (required): a table of extracted assessments the student can edit. Low-confidence fields are highlighted. The student presses "Confirm."
Only confirmed assessments go on the calendar.
The student copies their personal .ics feed URL into Google Calendar, Outlook or Apple Calendar once. New courses then show up automatically.
Data
Table	Columns used
courses	user_id, course_code, title, term, status (set to in_progress on confirm)
syllabi	user_id, course_id, file_path, parse_status (pending / parsed / failed / confirmed), raw_ai_json, model, token_cost
assessments	course_id, name, type (exam / midterm / quiz / assignment / lab / project / participation / other), due_at (timestamptz, nullable), weight_pct, confidence, confirmed, grade_received
shared_syllabi	school, course_code, term, assessments_json, confirmed_by_count
calendar_tokens	user_id, token (random, revocable)
AI extraction
Use the cheaper Claude model and pass the PDF directly.
Return JSON only, validated with Zod before anything is saved:
json
{
  "course_code": "ENGG*2120",
  "course_title": "Material Science",
  "term": "W27",
  "assessments": [
    {"name": "Midterm 1", "type": "midterm", "due_date": "2027-02-12", "due_time": null, "weight_pct": 20, "confidence": 0.92, "source_quote": "Midterm 1 (20%) – Feb 12"}
  ],
  "grading_notes": "Best 4 of 5 quizzes count"
}
source_quote is required for every item, so the review screen can show where each value came from.
If a date is vague ("Week 7", "TBA"), set due_date to null and fill in name and weight_pct. Never guess a date.
If the weights don't add up to roughly 100%, flag it on the review screen. Don't fix it silently.
If parsing fails or Zod rejects the output, retry once with the validation error included in the prompt. If it fails again, set the status to failed and offer manual entry.
Grade calculator
Inputs: the grades the student has received so far, and the weights.
Output: "You need X% on the final to finish with Y%" for a target grade of their choice, plus their current running average.
Handles drop-lowest rules entered on the review screen ("best 4 of 5").
If the required grade is over 100%, say so plainly.
Crunch-week warnings
Group confirmed assessments by ISO week across all of the student's courses.
Show a warning when a week has 3 or more assessments, or a total weight of 40% or more.
Show it on the dashboard 14 days ahead, with a suggested start date for each item (default: 7 days before an exam, 5 days before an assignment).
.ics feed
Route: /api/calendar/[token].ics. Public, but the token can't be guessed.
One event per confirmed assessment with a date. All-day if there's no time.
Event title: ENGG*2120 · Midterm 1 (20%).
A "Reset link" button revokes the old token and issues a new one.
Sharing to shared_syllabi
When a student confirms a course, upsert the cleaned assessment list into shared_syllabi (no user id, no grades).
If the import matches the existing entry, increment confirmed_by_count. If it differs, keep the version with the most confirmations.
Done when
 10 real syllabi from different programs parse, with 90%+ of fields correct before review
 Confirmed dates appear in Google Calendar through the feed within its refresh window
 The grade calculator matches hand-calculated results on 5 test cases, including a drop-lowest rule
 Importing from shared_syllabi works for a second account
 Row-level security tests prove user A can't read user B's syllabi, assessments or calendar token
Tests
Zod schema: valid, missing-field and wrong-type cases
Grade calculator: unit tests, including edge cases (no grades yet, over 100% required, drop-lowest)
.ics generator: snapshot test, plus a check that it parses with an .ics library
Crunch-week grouping across courses
Out of scope for now

Google Calendar OAuth, LMS integrations (D2L, Canvas), push notifications.