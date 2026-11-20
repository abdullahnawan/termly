# Termly — progress

Last updated 2026-11-19. Supersedes the 8-phase roadmap in `termly-instructions.md` and the
"three features" framing in `README.md` — both still describe the old plan and need updating.

## The plan now

**One product: Syllabus Sync.** A student uploads a course outline PDF, a model Termly owns
pulls out every assessment with its date and weight, the student confirms it, and the
deadlines land in their Google Calendar.

Two decisions made 2026-11-19 that change the build:

1. **No paid AI API.** Extraction runs on a model trained in-house so there is no
   per-upload cost and nothing to pass on to students. This replaces the Claude API path
   that the Phase 1 spend guards were built for.
2. **Google Calendar API**, writing events directly, instead of (or ahead of) the `.ics`
   feed. The API itself is free; the real cost is OAuth verification. See *Phase 4*.

**Dropped, not deferred:** CheckMyWork and PathPlanner. `checkmywork-instructions.md` and
`pathplanner-instructions.md` are dead documents. The `attempts`, `catalog` and `prereqs`
tables are now unused.

## Where it stands

Phase 1 is done and live at [termly-beige.vercel.app](https://termly-beige.vercel.app):
sign in with Google, join the waitlist. Nothing behind the login yet — the dashboard shows a
name and a school.

Last commit is Oct 21; today is Nov 19, so about four weeks have passed with no build. The
Winter-term launch target is still reachable because the scope just got much smaller, but the
training corpus is the thing most likely to eat the schedule.

| Area | State | Still useful? |
| --- | --- | --- |
| 12 tables, 7 migrations | done | 9 of 12 tables |
| RLS on every table, proven by `tests/rls.test.ts` | done | yes |
| Google sign-in, callback with open-redirect check, cookie refresh, route guards | done | yes — needs calendar scope added |
| Profile + calendar-token trigger | done | yes |
| Landing page, `TermGrid`, waitlist API, sealed `waitlist` table | done | yes |
| Dashboard shell | done | placeholder |
| PostHog analytics | done | yes |
| AI dollar-budget guards (`0007`, `src/lib/ai/*`) | done | **mostly obsolete** — see Decisions |
| Vercel hosting, Node pinned | done | yes — plus somewhere to run Python |
| 34 unit tests passing (verified today) | done | `ai.budget.test.ts` goes with the budget code |

## What's left

### Phase 2 — Extraction, built in the order that keeps it shippable

The parser is now the hard part of the whole project, so it gets built baseline-first. Every
stage below produces something that works on its own; the learned model replaces a scoring
function, not the pipeline.

**2a. Corpus** — 100–150 real course outline PDFs. University course outlines are mostly
public, so this is collection, not recruitment. Hold out 20 from the start and never look at
them until you are measuring.

**2b. Labels** — tag text spans against the `assessments` columns: name, type, due date,
weight, plus the `source_quote` span. Label Studio locally, or a spreadsheet keyed to
extracted line numbers. Realistically a few evenings, and it is the gate on everything after.

**2c. Baseline, no ML** — `pdfplumber` or PyMuPDF for text, lines and table structure, then
date parsing and percent matching, grouped by table row or nearby lines. Score it on the
held-out set per field. A table-shaped syllabus often gets most of the way here, and this is
what ships first.

**2d. Learned layer where the baseline misses** — a line/span classifier over features the
baseline already computes: font size, bold, x/y position, has-date, has-percent, keyword
hits. scikit-learn logistic regression or gradient boosting, a few megabytes, CPU, runs in
milliseconds. Only reach for a fine-tuned DistilBERT or LayoutLM if the simple classifier
plateaus below target — those are hundreds of megabytes and change the hosting answer.

**2e. Serving** — the stack has no Python web service yet. A scikit-learn pipeline fits in a
Vercel Python function; a transformer almost certainly does not and needs a small box
(Hugging Face Spaces, Fly.io, Render) with a wake-up delay on free tiers. Decide this before
2d, because it constrains model size.

**2f. Eval harness** — `evals/`, field-level accuracy against the held-out 20, scored on
every change. The existing target stands: 90%+ of fields correct *before* the student edits
anything.

**Rules that do not move:** output is validated with Zod before anything is saved, and the
review screen is mandatory. A parser you trained yourself makes the review screen more
important, not less — it is the thing standing between a misread date and a missed exam.

### Phase 3 — Upload → review → confirm

- [ ] Onboarding: school + term into `profiles`
- [ ] Upload: drag-and-drop and mobile camera into Supabase Storage, row in `syllabi`
- [ ] `shared_syllabi` lookup **before** parsing. Now a headline path, not a nicety: a
      classmate-confirmed import costs zero compute and is more accurate than any parse
- [ ] Review screen: editable table, low-confidence fields highlighted, weight-sum flag,
      vague dates (`Week 7`, `TBA`) left null rather than guessed, "Confirm" sets
      `assessments.confirmed` and the course to `in_progress`
- [ ] Upsert the cleaned list into `shared_syllabi`, with the `confirmed_by_count` rule
- [ ] **Feed corrections back as labels.** Every edit on the review screen is a labelled
      example of something the parser got wrong. Store the before/after and this becomes the
      training set that keeps improving without you collecting another PDF

### Phase 4 — Google Calendar

Cost is not the problem: the Calendar API is free, with per-minute rather than daily caps
(10,000 requests/minute per project, 600/minute per user). Termly writes a handful of events
per student per term and will never come near them. The cost is OAuth review.

- [ ] Add calendar scope to the Google sign-in. Use the narrowest scope that works —
      `calendar.app.created` only touches a calendar Termly creates, so a bad write cannot
      damage the student's existing events, and a narrow scope is easier to get approved
- [ ] Store and refresh the Google refresh token. **Wrinkle to verify early:** Supabase hands
      you `provider_token` / `provider_refresh_token` on the sign-in session only, and does
      not refresh Google's token for you. Expect to capture the refresh token yourself
      (encrypted) and refresh against Google's token endpoint. Prove this on day one of the
      phase — if it does not work the way you expect, the whole phase changes shape
- [ ] Create one "Termly" calendar per student, write one event per confirmed assessment,
      all-day when there is no time, titled `ENGG*2120 · Midterm 1 (20%)`
- [ ] Store the Google event id so re-confirming updates an event instead of duplicating it
- [ ] Keep the `.ics` feed as the fallback. It needs no OAuth and no Google review, so it
      covers Outlook and Apple users and keeps the product working while verification is
      pending. `calendar_tokens` and its reset button already exist for this
- [ ] OAuth verification: calendar scopes count as *sensitive*, so until Google approves the
      app, users see an "unverified app" warning and the app is capped at 100 users. That cap
      is fine for a private beta and fatal for a launch. Submission needs a privacy policy
      page, a verified domain, written scope justification and a demo video of the OAuth flow;
      Google quotes 3–5 business days when there are no problems, and it is not a restricted
      scope, so there is no paid security assessment and no annual re-review. Start it the
      week the write path works, not the week you want to launch

### Phase 5 — Launch readiness

Grade calculator ("you need X% on the final", drop-lowest rules, over-100% stated plainly),
crunch-week warnings (ISO week grouping, 3+ items or 40%+ total weight, 14 days out),
dashboard showing the next 14 days, **delete-my-data** before any public launch, mobile polish
to Lighthouse 90+. Tests for the calculator and the week grouping.

## Decisions waiting on you

1. **The obsolete spend machinery.** `ai_spend_this_month()`, `src/lib/ai/budget.ts`,
   `pricing.ts`, `syllabi.model`, `syllabi.token_cost` and `tests/ai.budget.test.ts` all exist
   to meter dollars against an API you are no longer calling. Recommendation: delete the
   dollar budget, keep `consume_ai_check()` and `daily_ai_cap` as an uploads-per-day limit —
   self-hosted still means finite compute and someone will upload 500 PDFs. Keep `ai_usage`
   for latency and accuracy logging instead of cost.
2. **The three dead tables** — `attempts`, `catalog`, `prereqs`. Harmless if left, but they
   are in the README's architecture section and in an RLS test. Drop them in a migration?
3. **Calendar scope.** `calendar.app.created` (own calendar only, safer, easier approval) vs
   full `calendar.events` (can write into their existing calendar, more to justify).
4. **How the ML gets written up.** A trained classifier over PDF layout features is real,
   defensible ML work for a co-op interview — but only if the eval harness and the held-out
   numbers exist. Build `evals/` as if a recruiter will ask what your accuracy is, because one
   will.

## Loose ends

- `.gitignore` has an uncommitted change (ignores `.claude/`)
- `README.md` sells three features, a Claude API stack and the old 8-phase roadmap. It is your
  portfolio piece, so it needs the rewrite most
- `termly-instructions.md`: Phases 4–7 gone, Claude API no longer the extraction path, and
  "ask before adding dependencies" now has to cover a Python ML stack. It also points at
  `syllabus-sync-instructions.md` (the file is `syllabussync-instructions.md`) and gives the
  project path without `2027 Internship`
- `syllabussync-instructions.md` still specifies Claude PDF input and lists Google Calendar
  OAuth as out of scope. Both are now wrong
- No screenshots in the README
- `npm audit`: 5 highs, all lint-time `braces` via `eslint-config-next`, left alone on purpose
