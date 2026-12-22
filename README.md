<div align="center">

# Termly

**Course outlines in. Deadlines in your calendar.**

Upload a syllabus PDF. Termly reads out every assessment with its date and weight,
you check the result, and it writes them to your Google Calendar.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ecf8e)](https://supabase.com)
[![Tailwind](https://img.shields.io/badge/Tailwind-v4-38bdf8)](https://tailwindcss.com)

**[termly-beige.vercel.app](https://termly-beige.vercel.app)**

</div>

---

## What it is

Every term a student gets five or six course outlines, each with the same information buried in a different layout, and copies the dates into their phone by hand. Or doesn't, and finds out about the midterm four days before it.

Termly does that copying. Upload the PDF, and it pulls out every assessment with its type, due date and weight. You get a review screen with the low-confidence fields highlighted and the quote each value came from, you fix anything it got wrong, and the confirmed deadlines go into a calendar.

Two things worth knowing about the design:

**The review screen is not optional.** A parser that is wrong about a date is worse than no parser, because a student who trusts it misses an exam. Nothing reaches a calendar until a human has looked at it, and a vague date (`Week 7`, `TBA`) is left blank rather than guessed.

**The parser is ours.** Extraction is a set of layout rules over the PDF (tables, dates, percentages) written for this project, not a paid API, so an upload costs no money and there is nothing to pass on to students. There is no trained model: the rules got 99.8% of fields right on 20 held-out University of Guelph outlines, so a learned layer was not added. Those outlines share one template, so that figure is not accuracy on syllabi in general. Every correction a student makes on the review screen is saved as a labelled example of something the parser got wrong.

Termly used to be three features: this one, a work-checker and a degree planner. Cutting the other two was the best decision in the project — one thing that works beats three that half-work. The scope cut and what's left is in [PROGRESS.md](PROGRESS.md).

**Status:** Phase 1–3 are in for Syllabus Sync: upload, classmate import, parse-on-miss, review/confirm, shared upsert, and correction labels. Phase 4 is Google Calendar.

## Stack

| | |
| --- | --- |
| App | Next.js 16 (App Router), TypeScript, Tailwind v4 |
| Database, auth, files | Supabase: Postgres, Google sign-in, row-level security |
| Extraction | Python. `pdfplumber` for text and table structure, plus layout rules. No ML model and no paid API, so a parse costs CPU and not dollars |
| Calendar | Google Calendar API, with a per-user `.ics` feed as the fallback for Outlook and Apple, and for while OAuth review is pending |
| Hosting | Vercel |
| Analytics | PostHog |

## Running it locally

Termly is hosted, so you only need this if you want to read the code with it running. Needs Node 24+ and your own Supabase project.

```bash
git clone https://github.com/abdullahnawan/termly.git
cd termly
npm install
cp .env.example .env.local   # fill it in
npm run dev
```

### Environment

| Variable | Where it comes from |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase, Project settings, API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | same page. Public, ships to the browser |
| `SUPABASE_SERVICE_ROLE_KEY` | same page, `service_role`. Skips row-level security, server only |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000`, or the real origin in production |
| `GOOGLE_OAUTH_CLIENT_ID` | same Google OAuth client as Supabase Auth → Google |
| `GOOGLE_OAUTH_CLIENT_SECRET` | same client secret; used to refresh Google tokens server-side |
| `TOKEN_ENCRYPTION_KEY` | `openssl rand -base64 32` — seals Google refresh tokens at rest |
| `NEXT_PUBLIC_POSTHOG_KEY` | optional. Analytics does nothing without it |

### Schema

Run the files in `supabase/migrations/` in order. If `0005` fails with *must be owner of table objects*, make the `syllabi` bucket from the Storage UI instead and add its three policies there. The SQL editor role doesn't always get policy rights on `storage.objects`.

`0008` is destructive — it drops the tables, columns and bucket the dropped features used. Run it against a development project first.

### Google sign-in

The redirect URI you give Google points at **Supabase**, not at the app. Getting that backwards is the usual cause of `redirect_uri_mismatch`.

```
Authorized JavaScript origin:  http://localhost:3000
Authorized redirect URI:       https://<project-ref>.supabase.co/auth/v1/callback
```

Then in Supabase, Authentication, Providers, Google: paste the client ID and secret. Under URL Configuration add `http://localhost:3000/auth/callback` to the redirect list.

## Commands

| | |
| --- | --- |
| `npm run dev` | dev server |
| `npm run build` | production build |
| `npm run typecheck` | route types, then `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | unit tests, no database needed |
| `npm run test:rls` | row-level security tests, needs a dev Supabase project |
| `npm run test:all` | everything |

`typecheck` regenerates route types first. Without that, adding a page gives you a confusing type error on a line you didn't touch.

## How it's put together

**Three clients, three permission levels.** Which one a file imports is its permission level.

| | Key | Acts as |
| --- | --- | --- |
| `lib/supabase/client.ts` | publishable | the student, in the browser |
| `lib/supabase/server.ts` | publishable | the student, on the server. Same rules apply |
| `lib/supabase/admin.ts` | service-role | nobody. Skips row-level security |

`admin.ts` starts with `import "server-only"`, so importing it from a client component is a build error instead of a leaked key.

**Row-level security** is on for all tables, in four shapes:

- *Owner read/write* — `profiles`, `courses`, `syllabi`, `assessments`
- *Owner read-only* — `ai_usage`, `usage_daily`, `calendar_tokens`. Written by the server
- *Signed-in read* — `shared_syllabi`
- *Sealed* — `waitlist`, `google_tokens`. RLS on, no policies, so only the service key gets in

A couple of those are doing real work:

`assessments.user_id` is copied from the parent course by a trigger. The trigger runs before the policy check, so pointing an assessment at someone else's course writes the real owner's id and then gets rejected. You can't claim ownership by lying in the request body.

`ai_usage` and `usage_daily` are read-only to students. If you could reset your own parse count, the daily limit would mean nothing.

Policies write `(select auth.uid())` rather than `auth.uid()`. Postgres then works it out once per query instead of once per row.

**Requests** go through `src/proxy.ts`. Next 16 renamed the old `middleware` file to `proxy`; it runs on Node only now. It refreshes the auth cookie, sends signed-out users at `/dashboard` to `/login`, and signed-in users at `/login` to `/dashboard`.

Signing in: Google, then Supabase, then `/auth/callback`, which trades the code for a cookie. The `next` parameter is checked before redirecting, since `//evil.com` is absolute to a browser and would turn the callback into an open redirect.

There's no profile-creation code anywhere. A trigger makes the profile row and the calendar token when the auth user appears, so nothing downstream has to handle a user without one.

**Rationing.** `consume_ai_check()` takes one of a student's daily parses, atomically, so two requests can't both get the last one. It lives in Postgres rather than in a route, so a bug in the calling code can't get past it. A parse is spent before the work starts and given back by `refund_ai_check()` if it fails. Both are revoked from `anon` and `authenticated` — they take a user id, so a reachable endpoint would let anyone drain someone else's quota. The cap itself is `profiles.daily_ai_cap`, so a beta tester can be raised without a deploy.

There used to be a dollar ceiling next to it, metering spend against a monthly budget. It went when the paid API did: a parse on our own hardware costs no money. It still costs CPU and queue time, so the count stays. The rule is in `src/lib/ai/limit-policy.ts`, unit-tested with no database, and the Postgres side of it is in `limits.ts`.

**Rules the code enforces, not just the UI:**

- No unconfirmed date reaches a calendar. `assessments.confirmed` starts false and the calendar writer filters on it
- A date the parser isn't sure of is stored as null, never as a guess
- Every parser output is checked with Zod before anything is saved

## Tests

The parts where a quiet bug is expensive: API input, row-level security, parse limits, and the shape of a parse. Extraction accuracy is `python -m evals.score`. It reads `corpus/split.json` and reports name, type, due date and weight separately for the training outlines and the 20 held out. Grade maths and calendar output get the same treatment as they land.

Parsing one file: `parser/.venv/Scripts/python -m parser.baseline path.pdf` after `python -m venv parser/.venv` and `pip install -r parser/requirements.txt`. The PDFs are not in git. `python -m parser.collect --term F25 --limit 150` downloads them again.

`tests/rls.test.ts` makes two throwaway users and has each try to reach the other's data, across every table, plus the sealed waitlist and the storage folders. Policies are only a claim until Postgres enforces them, so this is the one that matters. It skips itself unless `.env.local` has all three keys. Point it at a development project, it creates and deletes users.

## Roadmap

| Phase | What | State |
| --- | --- | --- |
| 1 | Schema, RLS, Google sign-in, landing page, waitlist | done |
| 2 | Extraction: 150 Guelph outlines, rules baseline, eval harness | done — 99.8% of fields on 20 held out |
| 3 | Upload, classmate-confirmed import, review screen, confirm | done |
| 4 | Google Calendar write path, `.ics` fallback, OAuth verification | in progress — write path + `.ics` shipped; Google verification still open |
| 5 | Grade calculator, crunch-week warnings, dashboard, delete-my-data, mobile polish | |

Target is a public launch in the first week of Winter term. Phase 2 is measured, not eyeballed: 90%+ of fields correct on a held-out set before a student edits anything.

## Notes

`npm audit` reports 5 highs. They're all one thing, `braces` reached through `eslint-config-next`, and they only exist at lint time. npm's suggested fix downgrades `eslint-config-next` to 14.x, which doesn't match Next 16. Left alone on purpose.

If vitest says `Cannot find native binding`, npm dropped rolldown's platform binary again. `rm -rf node_modules package-lock.json && npm install`.

## Security

Found something? Email 1abdullah0awan1@gmail.com
