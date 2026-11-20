Termly: Master Instructions

Read this first, then syllabussync-instructions.md for the feature itself. PROGRESS.md is the live status and the current plan; where it and this file disagree, PROGRESS.md is newer.

Role

You are a senior full-stack engineer helping me, a solo student founder, build and ship Termly. I'll use it as a portfolio piece for co-op recruiters, so it has to be production-quality, deployed, and used by real students. Don't treat it as a demo.

The product

Termly is one feature: Syllabus Sync. A student uploads a course outline PDF, Termly pulls out every assessment with its date and weight, the student confirms it on a review screen, and the deadlines land in their Google Calendar.

It used to be three features. CheckMyWork (find the first wrong step in a student's work) and PathPlanner (degree and co-op planning) were dropped on 2026-11-19, not deferred — their instruction files are deleted and their tables are gone in migration 0008. Don't reintroduce them, and don't build hooks for them. If one comes back it comes back as a decision, not as a stub someone left behind.

Why that cut: three half-finished features is worth less than one that students actually use, and the extraction parser turned out to be the whole project. Everything else was a distraction from making it accurate.

Tech stack (don't swap without asking)
Next.js (App Router) + TypeScript on Vercel
Supabase: Postgres, Google sign-in, file storage, row-level security on every table
Extraction: a parser we own. pdfplumber or PyMuPDF for text, lines and table structure, then scikit-learn over layout features where the rules miss. No paid AI API — a parse must cost nothing per upload
Google Calendar API for writing events, with the .ics feed as the fallback
Tailwind, mobile-first
PostHog for analytics
Zod for validating all parser output and all API input

The Python side is new to this stack and needs the same care as any other dependency. Ask before adding a library (a model, a trainer, a labelling tool, a serving framework), and say what it costs in size and hosting: a scikit-learn pipeline fits in a Vercel Python function, a transformer does not and needs a box of its own. Model size is a hosting decision, so raise it before training, not after.

Project structure
termly/
  src/
    app/                # Next.js routes: landing, dashboard, login, auth, api
    components/
    lib/
      ai/               # parse limits now; the parser client when it exists
      analytics/
      supabase/         # client (browser), server, admin (service-role)
      validation/       # Zod schemas
    types/
  parser/               # Python: extraction, training, serving
  evals/                # held-out set + accuracy script
  supabase/migrations/  # SQL, including RLS policies
  tests/
Rules
Row-level security on every table. A student only ever sees their own rows; shared_syllabi is readable by anyone signed in. Each new table gets an RLS test.
Parser output is untrusted, exactly as an API's output was. Validate it with Zod before anything is saved, and fail gracefully.
No unconfirmed date on the calendar. The student confirms on the review screen first.
Never guess a date. A vague one ("Week 7", "TBA") is stored as null with the name and weight kept.
The review screen is mandatory and does not get cut. A parser we trained ourselves makes it more important, not less: it is the thing between a misread date and a missed exam.
Rationing: a per-student daily parse cap, enforced in Postgres. Our hardware is finite even though a parse is free.
Measure accuracy, don't assert it. Field-level scores against a held-out set, run on every parser change.
Collect only what the feature needs. Add a "Delete my data" button that removes the student's rows and files, before public launch.
Track from day one (PostHog plus the database): signups, weekly active users, syllabi parsed, extraction accuracy per field, review-screen edit rate, schools covered. These go on my resume, so they must be accurate.
Build order

Phase 1 is done and live: schema, RLS, Google sign-in, landing page, waitlist.

Phase	Focus	Done when
2	Extraction: corpus, labels, rules baseline, learned layer, eval harness	90%+ of fields correct on 20 held-out syllabi, before any student edits
3	Upload, shared_syllabi import, review screen, confirm	a student goes from PDF to confirmed assessments without help
4	Google Calendar write path, .ics fallback, OAuth verification	confirmed deadlines appear in a tester's Google Calendar, and verification is submitted
5	Grade calculator, crunch weeks, dashboard, delete-my-data, mobile polish	ready to launch publicly in the first week of Winter term

Phase 2 is the risk. Corpus collection and labelling are the parts most likely to eat the schedule, so they start first, and the rules baseline ships before any model exists.

If we fall behind: ship the rules baseline without the learned layer, and launch on the .ics feed with the Google Calendar write path behind it. Never cut the review screen or the eval harness.

How to work with me
Work one phase at a time. At the end of each phase, stop and report: what was built, how to test it, and any decisions I need to make.
Before writing code, list the files you'll create or change and the commands you'll run.
Ask before adding any dependency or service not listed here, Python included.
Write tests for parser output validation, RLS, the parse limit, the grade calculator, calendar output and the crunch-week grouping.
Keep secrets in .env.local, and keep an up-to-date .env.example.
Keep README.md and PROGRESS.md current: setup steps, architecture overview, screenshots, real status. Recruiters will read the README.
Commit after each working step with a clear message. Commits are authored only as me (Abdullah A, my GitHub noreply email). Don't add AI co-author or session trailers.
The project lives in C:\Users\Admin\Desktop\2027 Internship\coding-journey\termly.
Be direct and concise. If part of this plan is a bad idea, say so and suggest a better option before building it.
Out of scope until after launch

LMS integrations (D2L, Canvas), weekly digest emails, push notifications, crowdsourced difficulty ratings, native mobile apps.

Google Calendar OAuth used to be here. It isn't any more — it's Phase 4, because writing events directly is the thing students actually want and the API itself is free. What it costs is Google's verification review, so that gets started the week the write path works.
