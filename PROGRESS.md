# Termly — progress

Last updated 2026-11-21 (Phase 3 complete). This is the plan of record.
`README.md`, `termly-instructions.md` and `syllabussync-instructions.md` were rewritten
on 2026-11-19 to match the one-feature scope.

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
| Parse rationing (`consume_ai_check`, `src/lib/ai/limits.ts`) | done | yes — dollars dropped, daily count kept |
| Vercel hosting, Node pinned | done | yes — plus somewhere to run Python |
| 29 unit tests passing, plus 10 parser rule tests | done | yes |

## What's left

### Phase 2 — Extraction, measured 2026-11-19

Done. The corpus is 150 Fall 2025 University of Guelph outlines. The Colleague catalog
lists subjects and does not host syllabi, so each subject was searched on the public
course-outline index and the published PDF was saved. Gold labels come from the
instructor's assessment table on the same page. `corpus/raw/` is gitignored; re-download
with `python -m parser.collect --term F25 --limit 150`.

The parser is rules, not a model: `pdfplumber` tables, a line fallback, dates left null
unless the cell states exactly one. `python -m parser.baseline some.pdf` prints the JSON.
Zod checks that shape in `src/lib/validation/parser.ts` before anything is saved.

Held-out 20, frozen in `corpus/split.json` before the final measurement, and not used to
change the parser:

| | name | type | due date | weight | micro |
| --- | --- | --- | --- | --- | --- |
| train (130) | 94.6% | 95.7% | 95.5% | 95.8% | 95.4% |
| held out (20) | 100% | 100% | 99.1% | 100% | 99.8% |

No learned layer. The baseline cleared 90%, and a classifier on top of a corpus that is
one university's template would mostly learn that template. Hosting follows from that:
pdfplumber and the rules fit a Vercel Python function when upload exists. A transformer
was not trained, so there is no separate box.

The number is real and narrow. These are CourseLeaf outlines, which share a layout. A
professor's own PDF is a different problem, and the review-screen corrections in Phase 3
are what teach the parser that. Do not quote 99.8% as accuracy on syllabi in general.

**Rules that do not move:** output is validated with Zod before anything is saved, and the
review screen is mandatory. A parser you trained yourself makes the review screen more
important, not less — it is the thing standing between a misread date and a missed exam.

### Phase 3 — Upload → review → confirm

- [x] Onboarding: school + term into `profiles`
- [x] Upload: drag-and-drop and mobile camera into Supabase Storage, row in `syllabi`
- [x] `shared_syllabi` lookup **before** parsing. Now a headline path, not a nicety: a
      classmate-confirmed import costs zero compute and is more accurate than any parse.
      Miss path runs the local `rules-1` baseline and stores `raw_ai_json` as `parsed`.
- [x] Review screen: editable table, low-confidence fields highlighted, weight-sum flag,
      vague dates (`Week 7`, `TBA`) left null rather than guessed, "Confirm" sets
      `assessments.confirmed` and the course to `in_progress`
- [x] Upsert the cleaned list into `shared_syllabi`, with the `confirmed_by_count` rule
- [x] **Feed corrections back as labels.** Every edit on the review screen is a labelled
      example of something the parser got wrong. Store the before/after in
      `parse_corrections` and this becomes the training set that keeps improving without
      you collecting another PDF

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

Two of these are now settled and written: the dollar-budget machinery is deleted and replaced
by a per-student daily parse count (`src/lib/ai/limits.ts`, rule split into `limit-policy.ts`),
and the three dead tables are dropped in `0008` along with the cost columns and
`ai_spend_this_month()`. `ai_usage` keeps latency and accuracy logging instead of cost.
Neither has touched a database yet — see Loose ends.

1. **Calendar scope.** `calendar.app.created` (own calendar only, safer, easier approval) vs
   full `calendar.events` (can write into their existing calendar, more to justify).
2. **How the ML gets written up.** A trained classifier over PDF layout features is real,
   defensible ML work for a co-op interview — but only if the eval harness and the held-out
   numbers exist. Build `evals/` as if a recruiter will ask what your accuracy is, because one
   will.

## Loose ends

- **`0008` has not been run anywhere.** The Supabase project is paused, so the live schema
  still has the three dead tables and the cost columns, and `tests/rls.test.ts` as written
  would fail against it. Unpause the project, apply `0008`, then `npm run test:rls`. It is
  irreversible and drops a storage bucket, so read it once more before you run it
- No screenshots in the README
- `npm audit`: 5 highs, all lint-time `braces` via `eslint-config-next`, left alone on purpose
