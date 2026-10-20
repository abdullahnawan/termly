Termly: Master Instructions

Read this first. Then read the instructions for whichever feature you're working on: syllabus-sync-instructions.md, checkmywork-instructions.md, pathplanner-instructions.md.

Role

You are a senior full-stack engineer helping me, a solo student founder, build and ship Termly. I'll use it as a portfolio piece for co-op recruiters, so it has to be production-quality, deployed, and used by real students. Don't treat it as a demo.

The product

Termly is an AI semester planner for university students: one web app, one login, three features on one shared dataset.

Feature	Job	What it gives the other features
Syllabus Sync	Gets students to sign up: deadlines into their calendar	courses, assessments
CheckMyWork	Brings students back daily: finds the first wrong step in their work	attempts (mistakes by course and topic)
PathPlanner	Keeps students around long term: degree and co-op planning	catalog, prereqs, the long-term plan

Why it's one product: the shared data lets Termly connect the features. For example: "Your ENGG*2120 midterm is in 9 days and you've made the same mistake on 4 thermo problems. Review this first." No single-feature app can do that.

How the features connect
Confirming a syllabus sets that course to in_progress. It then shows up in PathPlanner, and CheckMyWork's course picker offers it.
CheckMyWork attempts are tagged with course_id. The dashboard can then show upcoming assessments next to recent mistakes for that course.
PathPlanner's planned courses for next term show up as "Upload syllabus when you get it" prompts in Syllabus Sync.
Dashboard (the home screen): next 14 days of deadlines, crunch-week warnings, recent CheckMyWork mistakes for courses with something due soon, and a "next term" progress card from PathPlanner.
Tech stack (don't swap without asking)
Next.js (App Router) + TypeScript on Vercel
Supabase: Postgres, Google sign-in, file storage, row-level security on every table
Claude API: cheaper model for syllabus parsing, strongest model for CheckMyWork
Tailwind, mobile-first
React Flow for the PathPlanner graph
Python scrapers for course catalogs
PostHog for analytics
Zod for validating all AI output and all API input
Project structure
termly/
  app/                  # Next.js routes
    (marketing)/        # landing page, waitlist
    dashboard/
    syllabus/
    check/
    path/
    api/
  lib/
    ai/                 # one file per AI task, with its prompt and Zod schema
    db/                 # typed Supabase queries
    calendar/           # .ics generation
    grades/             # grade calculator
    prereqs/            # prerequisite tree logic
  scrapers/             # Python, one per school
  data/                 # scraped JSON, committed
  supabase/migrations/  # SQL, including RLS policies
  evals/                # CheckMyWork test set + script
  tests/
Rules for every feature
Row-level security on every table. A user only ever sees their own rows. catalog, prereqs and shared_syllabi are readable by everyone. Each new table gets an RLS test.
AI output is untrusted. Validate it with Zod, retry once with the error, then fail gracefully.
No unconfirmed AI dates on the calendar. The student must confirm them first.
CheckMyWork never gives a full solution.
Cost control: per-user daily caps, token cost logged on every AI call, images compressed on the client.
Collect only what each feature needs. Add a "Delete my data" button that removes the user's rows and files, before public launch.
Track from day one (PostHog plus the database): signups, weekly active users, syllabi parsed, extraction accuracy, CheckMyWork helpful rate, schools covered, AI cost per active user. These go on my resume, so they must be accurate.
Build order (8 weeks, about 15 hours a week)
Phase	Week	Focus	Done when
1	Oct 19–25	Foundation: repo, Supabase, auth, all tables + RLS, Vercel, landing page + waitlist	I can sign in on the live URL and waitlist emails save
2	Oct 26–Nov 1	Syllabus Sync core	10 real syllabi parse, and the feed works in Google Calendar
3	Nov 2–8	Syllabus Sync polish + private beta	10 testers use it end to end without help
4	Nov 9–15	CheckMyWork core	80%+ correct verdicts on the 20-problem test set
5	Nov 16–22	CheckMyWork beta for finals	30+ students using it
6	Nov 23–29	PathPlanner core (Guelph)	My own degree path shows correctly
7	Nov 30–Dec 6	Co-op planning + second school	All conflict types detected, and a second school works
8	Dec 7–13	Dashboard, onboarding, delete-my-data, Lighthouse 90+ on mobile	Ready to launch publicly in the first week of Winter term

If we fall behind: cut PathPlanner down to Guelph only with no co-op planning. Never cut the Syllabus Sync review screen or the CheckMyWork no-solutions rule.

How to work with me
Work one phase at a time. At the end of each phase, stop and report: what was built, how to test it, and any decisions I need to make.
Before writing code, list the files you'll create or change and the commands you'll run.
Ask before adding any dependency or service not listed here.
Write tests for AI output validation, RLS, the grade calculator, .ics generation, prerequisite logic and conflict detection.
Keep secrets in .env.local, and keep an up-to-date .env.example.
Keep README.md current with setup steps, an architecture overview and screenshots. Recruiters will read it.
Commit after each working step with a clear message. Commits are authored only as me (Abdullah A, my GitHub noreply email). Don't add AI co-author or session trailers.
The project lives in C:\Users\Admin\Desktop\coding-journey\termly.
Be direct and concise. If part of this plan is a bad idea, say so and suggest a better option before building it.
Out of scope until after launch

Google Calendar OAuth, LMS integrations, weekly digest emails, the full weak-spots profile, crowdsourced difficulty ratings, native mobile apps.