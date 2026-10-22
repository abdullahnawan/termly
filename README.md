<div align="center">

# Termly

**An AI semester planner for university students.**

Upload your course outlines, get every deadline in your calendar.

[![Next.js](https://img.shields.io/badge/Next.js-16-000000)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ecf8e)](https://supabase.com)
[![Tailwind](https://img.shields.io/badge/Tailwind-v4-38bdf8)](https://tailwindcss.com)

**[termly-beige.vercel.app](https://termly-beige.vercel.app)**

</div>

---

## What it is

Three features for students, sharing one account and one database:

| | |
| --- | --- |
| **Syllabus Sync** | Upload a course outline PDF. It pulls out every assessment with its due date and weight. You check the result, then subscribe to a calendar feed. |
| **CheckMyWork** | Photograph a problem you've worked through. It finds the first step that's wrong. Never the full solution. |
| **PathPlanner** | Your degree as a prerequisite graph, planned around co-op work terms. |

They share a database on purpose. Once all three are in, Termly can say things none of them could alone, like *your thermo midterm is in 9 days and you've missed the same step four times.*

**Status:** Phase 1 of 8. Sign-in and the waitlist are live. Syllabus Sync is next.

## Stack

| | |
| --- | --- |
| App | Next.js 16 (App Router), TypeScript, Tailwind v4 |
| Database, auth, files | Supabase: Postgres, Google sign-in, row-level security |
| AI | Claude API. PDF input for syllabi, image input for CheckMyWork |
| Calendar | Per-user `.ics` feed behind a secret token |
| Graph | React Flow |
| Catalog | Python scraper writes JSON, a seed script loads it |
| Hosting | Vercel |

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
| `AI_MONTHLY_BUDGET_USD` | spending ceiling, defaults to 10 |
| `NEXT_PUBLIC_POSTHOG_KEY` | optional. Analytics does nothing without it |
| `ANTHROPIC_API_KEY` | not needed until Phase 2 |

### Schema

Run the files in `supabase/migrations/` in order. If `0005` fails with *must be owner of table objects*, make the two buckets from the Storage UI instead and add the six policies there. The SQL editor role doesn't always get policy rights on `storage.objects`.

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

**Row-level security** is on for all twelve tables, in four shapes:

- *Owner read/write* — `profiles`, `courses`, `syllabi`, `assessments`, `attempts`
- *Owner read-only* — `ai_usage`, `usage_daily`, `calendar_tokens`. Written by the server
- *Signed-in read* — `catalog`, `prereqs`, `shared_syllabi`
- *Sealed* — `waitlist`. RLS on, no policies, so only the service key gets in

A few of those are doing real work:

`assessments.user_id` is copied from the parent course by a trigger. The trigger runs before the policy check, so pointing an assessment at someone else's course writes the real owner's id and then gets rejected. You can't claim ownership by lying in the request body.

`ai_usage` and `usage_daily` are read-only to students. If you could reset your own check count, the daily AI limit would mean nothing.

`attempts` has a column grant: students can write `helpful` and `flagged`, nothing else. Otherwise you could edit the AI's verdict and the helpful-rate number stops meaning anything.

Policies write `(select auth.uid())` rather than `auth.uid()`. Postgres then works it out once per query instead of once per row.

**Requests** go through `src/proxy.ts`. Next 16 renamed the old `middleware` file to `proxy`; it runs on Node only now. It refreshes the auth cookie, sends signed-out users at `/dashboard` to `/login`, and signed-in users at `/login` to `/dashboard`.

Signing in: Google, then Supabase, then `/auth/callback`, which trades the code for a cookie. The `next` parameter is checked before redirecting, since `//evil.com` is absolute to a browser and would turn the callback into an open redirect.

There's no profile-creation code anywhere. A trigger makes the profile row and the calendar token when the auth user appears, so nothing downstream has to handle a user without one.

**Spending.** Two ceilings, both in Postgres so a bug in a route can't get past them. `ai_spend_this_month()` refuses anything that would push the month past `AI_MONTHLY_BUDGET_USD`. `consume_ai_check()` takes one of your daily checks, atomically, so two requests can't both get the last one. The check is spent before the API call, not after, and given back if the call fails. All three functions are revoked from `anon` and `authenticated` — they take a user id, so a reachable endpoint would let anyone drain someone else's quota.

**Rules the code enforces, not just the UI:**

- No unconfirmed AI date reaches a calendar. `assessments.confirmed` starts false and the feed filters on it
- CheckMyWork never returns a full solution. It's in the prompt, in the response schema, and in a guard that strips anything past the wrong step
- Every AI response is checked with Zod before anything is saved

## Tests

The parts where a quiet bug is expensive: API input, row-level security, spend limits. Grade maths, `.ics` output and the prerequisite parser get the same treatment as they land.

`tests/rls.test.ts` makes two throwaway users and has each try to reach the other's data, across every table, plus the sealed waitlist, the column grant and the storage folders. Policies are only a claim until Postgres enforces them, so this is the one that matters. It skips itself unless `.env.local` has all three keys. Point it at a development project, it creates and deletes users.

## Roadmap

| Phase | Week | What | State |
| --- | --- | --- | --- |
| 1 | Oct 19–25 | Schema, RLS, Google sign-in, landing page, waitlist | done |
| 2 | Oct 26–Nov 1 | Syllabus Sync: upload, extraction, review screen, `.ics` feed | next |
| 3 | Nov 2–8 | Grade calculator, crunch weeks, private beta | |
| 4 | Nov 9–15 | CheckMyWork | |
| 5 | Nov 16–22 | CheckMyWork beta for finals | |
| 6 | Nov 23–29 | PathPlanner, Guelph catalog | |
| 7 | Nov 30–Dec 6 | Co-op planning, a second school | |
| 8 | Dec 7–13 | Dashboard, onboarding, delete-my-data, mobile polish | |

## Notes

`npm audit` reports 5 highs. They're all one thing, `braces` reached through `eslint-config-next`, and they only exist at lint time. npm's suggested fix downgrades `eslint-config-next` to 14.x, which doesn't match Next 16. Left alone on purpose.

If vitest says `Cannot find native binding`, npm dropped rolldown's platform binary again. `rm -rf node_modules package-lock.json && npm install`.

## Security

Found something? Email 1abdullah0awan1@gmail.com rather than opening an issue.
