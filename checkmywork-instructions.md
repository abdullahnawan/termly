CheckMyWork: Instructions
Feature 2 of 3 in Termly. Read termly-instructions.md first for the stack, shared rules and conventions.

Purpose
CheckMyWork is the feature students use every day. A student photographs a problem they've already worked through. The AI finds the first step that's wrong and explains why. It never gives the full solution. That rule is what makes it different from answer apps, and it's what makes it safe to use under academic-integrity rules.

User flow
The student taps "Check my work" and picks a course (from their courses) and a topic (free text, with suggestions from past attempts).
They take or upload 1–3 photos: the question, and their handwritten or typed work.
Optionally, they type in the question text if the photo is unclear.
The AI returns one of:
Looks correct: a short confirmation, with the confidence level
First wrong step found: that step highlighted, what's wrong with it, and a hint pointing toward the fix
Can't read it: asks for a clearer photo
Every result shows its confidence level, a thumbs up/down, a "Flag this check" button, and "Double-check with your TA or professor."
Data
Table	Columns
attempts	user_id, course_id, topic, image_paths[], question_text, verdict (correct / error_found / unreadable), wrong_step_index, wrong_step_text, explanation, hint, mistake_tag, confidence, helpful (bool, nullable), flagged (bool), model, token_cost, created_at
usage_daily	user_id, date, checks_used
mistake_tag is a short label such as sign-error, unit-conversion or wrong-formula. It powers the weak-spots profile later.

AI design
Use the strongest Claude model with image input.
The system prompt must state:
You are a tutor checking a student's work, not solving the problem.
Never write the final answer or any step after the first wrong one.
If the work is correct, say so. Don't invent an error.
If you're unsure, give low confidence. Don't guess.
Return JSON only, validated with Zod:
json
{
  "verdict": "error_found",
  "steps_read": ["F = ma", "a = 9.8 / 2", "..."],
  "wrong_step_index": 1,
  "wrong_step_text": "a = 9.8 / 2",
  "explanation": "Acceleration was divided by mass, but the net force here is not just gravity.",
  "hint": "Draw the free-body diagram again and include friction.",
  "mistake_tag": "missing-force",
  "confidence": 0.74
}
Solution leak guard: after parsing, run a cheap second check (rules first, then a small-model call if needed) for any final numeric answer or any steps after wrong_step_index. If it finds one, cut it and log the event.
Pass the course title and topic as context. Don't send any other personal data.
Limits and cost
10 checks per user per day by default (configurable). Show the remaining count.
Compress images on the client (max 1600 px on the long edge) before upload.
Log token_cost on every call. Show average cost per check on the admin dashboard.
Weak-spots data (collect now, display later)
Save mistake_tag and topic on every error_found attempt.
Show nothing yet beyond a simple "Your recent mistakes" list. The full profile and digest come after launch.
Done when
 A test set of 20 problems (10 correct, 10 with a planted mistake, across 3 subjects) gets the right verdict at least 80% of the time, and the correct ones are never flagged as wrong
 No full solution appears in any of the 20 outputs (checked by the leak guard plus a manual read)
 It works from a phone camera, with photos taken at an angle and in poor lighting
 Hitting the daily cap shows a clear message and blocks further calls on the server, not just in the UI
 Row-level security tests prove attempts and images are private to their owner
Tests
Zod schema validation for all three verdict types
Leak guard: unit tests with outputs that contain a final answer
Daily cap enforced in the API route (an integration test)
An evaluation script for the 20-problem set, run before every prompt change, that prints accuracy
Out of scope for now
Full weak-spots profile, weekly digest emails, LaTeX/typed math input, practice-problem generation.


