Syllabus Sync: Instructions

The whole of Termly. Read termly-instructions.md first for the stack, shared rules and conventions, and PROGRESS.md for current status.

Purpose

A student uploads a course outline PDF and ends up with every deadline in their calendar, a grade calculator and early warnings about heavy weeks.

User flow
The student picks their school and term during onboarding.
They upload one or more syllabus PDFs (drag-and-drop, or the camera on mobile).
Before parsing, check shared_syllabi for the same school, course code and term. If a match exists, offer "Import 14 deadlines confirmed by classmates" and skip parsing. This is a headline path, not a nicety: it costs no compute and is more accurate than any parse.
Otherwise, run the parser and get structured JSON back.
Review screen (required): a table of extracted assessments the student can edit. Low-confidence fields are highlighted. The student presses "Confirm."
Only confirmed assessments reach a calendar.
Termly writes the deadlines into a "Termly" calendar in their Google Calendar. Outlook and Apple users, and anyone signing in while Google's OAuth review is pending, use the .ics feed instead.
Data
Table	Columns used
courses	user_id, course_code, title, term, status (set to in_progress on confirm)
syllabi	user_id, course_id, file_path, parse_status (pending / parsed / failed / confirmed), raw_ai_json, model
assessments	course_id, name, type (exam / midterm / quiz / assignment / lab / project / participation / other), due_at (timestamptz, nullable), weight_pct, confidence, confirmed, grade_received
shared_syllabi	school, course_code, term, assessments_json, confirmed_by_count
calendar_tokens	user_id, token (random, revocable)

syllabi.model records which version of our parser produced a row, so a regression can be traced to a release. There is no cost column: extraction runs on our own model, so there is nothing to meter in dollars. The per-student daily parse cap is what rations it.

Extraction

Built baseline-first. Each stage works on its own, and the learned layer replaces a scoring function rather than the pipeline.

Corpus: 100-150 real course outline PDFs. University outlines are mostly public, so this is collection, not recruitment. Hold out 20 from the start and don't look at them until you are measuring.
Labels: tag text spans against the assessments columns - name, type, due date, weight, and the source_quote span.
Baseline, no ML: pdfplumber or PyMuPDF for text, lines and table structure, then date parsing and percent matching grouped by table row or nearby lines. Score it per field on the held-out set. This is what ships first.
Learned layer where the baseline misses: a line/span classifier over features the baseline already computes - font size, bold, x/y position, has-date, has-percent, keyword hits. Logistic regression or gradient boosting first. Only reach for a fine-tuned transformer if that plateaus below target, and raise the hosting cost before training it.
Serving: decide where Python runs before the model is chosen, because it constrains model size.
Evals: evals/, field-level accuracy against the held-out 20, scored on every change.

Output is JSON only, validated with Zod before anything is saved:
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
If Zod rejects the output, set the status to failed and offer manual entry. There is no retry prompt to rewrite - a deterministic parser given the same PDF returns the same thing, so a second attempt is wasted work. Log the rejection; a schema violation is a parser bug, and it belongs in the eval set.
Corrections are training data. Every edit on the review screen is a labelled example of something the parser got wrong, so store the before and after. This is how accuracy improves without collecting another PDF, and it is the reason the review screen pays for itself twice.
Grade calculator
Inputs: the grades the student has received so far, and the weights.
Output: "You need X% on the final to finish with Y%" for a target grade of their choice, plus their current running average.
Handles drop-lowest rules entered on the review screen ("best 4 of 5").
If the required grade is over 100%, say so plainly.
Crunch-week warnings
Group confirmed assessments by ISO week across all of the student's courses.
Show a warning when a week has 3 or more assessments, or a total weight of 40% or more.
Show it on the dashboard 14 days ahead, with a suggested start date for each item (default: 7 days before an exam, 5 days before an assignment).
Google Calendar
Add the calendar scope to the Google sign-in. Use the narrowest one that works: calendar.app.created only touches a calendar Termly created, so a bad write can't damage the student's existing events, and a narrow scope is easier to get approved.
Supabase hands you provider_token / provider_refresh_token on the sign-in session only, and does not refresh Google's token for you. Expect to capture the refresh token yourself, encrypted, and refresh against Google's endpoint. Prove this on day one of the phase - if it doesn't work the way you expect, the whole phase changes shape.
One "Termly" calendar per student. One event per confirmed assessment, all-day when there's no time, titled ENGG*2120 · Midterm 1 (20%).
Store the Google event id so re-confirming updates an event instead of duplicating it.
Calendar scopes count as sensitive, so until Google approves the app users see an "unverified app" warning and the app is capped at 100 users. Fine for a private beta, fatal for a launch. Submission needs a privacy policy page, a verified domain, written scope justification and a demo video of the OAuth flow.
.ics feed (the fallback)
Route: /api/calendar/[token].ics. Public, but the token can't be guessed.
No OAuth and no Google review, so it covers Outlook and Apple and keeps the product working while verification is pending.
One event per confirmed assessment with a date. All-day if there's no time. Same title format.
A "Reset link" button revokes the old token and issues a new one.
Sharing to shared_syllabi
When a student confirms a course, upsert the cleaned assessment list into shared_syllabi (no user id, no grades).
If the import matches the existing entry, increment confirmed_by_count. If it differs, keep the version with the most confirmations.
Done when
 90%+ of fields correct on the 20 held-out syllabi, before review
 10 real syllabi from different programs go PDF to confirmed without help
 Confirmed dates appear in a tester's Google Calendar, and in Outlook through the feed
 The grade calculator matches hand-calculated results on 5 test cases, including a drop-lowest rule
 Importing from shared_syllabi works for a second account
 Row-level security tests prove user A can't read user B's syllabi, assessments or calendar token
Tests
Zod schema: valid, missing-field and wrong-type cases
Parse limit: cap reached, cap of zero, refund after a failure
Grade calculator: unit tests, including edge cases (no grades yet, over 100% required, drop-lowest)
Calendar output: a snapshot of the event payload, and an .ics that parses with an .ics library
Crunch-week grouping across courses
Out of scope for now

LMS integrations (D2L, Canvas), push notifications.
