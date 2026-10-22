# Termly

An AI semester planner for university students: one app, one login, three
features on one shared dataset.

| Feature | What it does | What it contributes |
| --- | --- | --- |
| **Syllabus Sync** | Upload a course outline PDF. AI extracts every assessment with its due date and weight, you confirm the result, and the term becomes a subscribable calendar feed. | `courses`, `assessments` |
| **CheckMyWork** | Photograph a problem you have worked through. It finds the first step that is wrong — never the full solution. | `attempts` |
| **PathPlanner** | Your degree as a prerequisite graph, planned around co-op work terms. | `catalog`, `prereqs` |

The shared dataset is the point. Because the three features write to one
schema, Termly can eventually say the thing none of them could alone: *your
ENGG\*2120 midterm is in 9 days and you have missed the same thermo step four
times.*

**Live at [termly-beige.vercel.app](https://termly-beige.vercel.app)**

> **Status: Phase 1 of 8.** Schema, row-level security, Google sign-in, landing
> page and waitlist are built and deployed, and the waitlist is verified end to
> end against production. See [Build status](#build-status).

## Stack

| Concern | Choice |
| --- | --- |
| App | Next.js 16 (App Router) + TypeScript, on Vercel |
| Database, auth, storage | Supabase — Postgres, Google sign-in, RLS on every table |
| AI | Claude API — PDF input for syllabi, image input for CheckMyWork |
| Calendar | Per-user `.ics` feed authenticated by a secret URL token |
| Graph UI | React Flow |
| Course catalog | Python scraper writing JSON, loaded by a seed script |
| Analytics | PostHog |
| Styling | Tailwind CSS v4 |
| Validation | Zod, on all API input and all AI output |

## Setup

Requires Node 24+ and a Supabase project.

```bash
git clone https://github.com/abdullahnawan/termly.git && cd termly
npm install
cp .env.example .env.local   # then fill it in
npm run dev
```

### Filling in `.env.local`

| Variable | Where it comes from |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | same page; public, ships to the browser |
| `SUPABASE_SERVICE_ROLE_KEY` | same page, `service_role`; **bypasses RLS, server-side only** |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` locally, the real origin in production |
| `NEXT_PUBLIC_POSTHOG_KEY` | optional — analytics is a no-op without it |
| `ANTHROPIC_API_KEY` | not needed until Phase 2 |
| `AI_MONTHLY_BUDGET_USD` | hard ceiling on AI spend per month; defaults to 10 |

### Applying the schema

Run the migrations in filename order:

```
supabase/migrations/0001_extensions_and_types.sql
supabase/migrations/0002_tables.sql
supabase/migrations/0003_rls.sql
supabase/migrations/0004_triggers.sql
supabase/migrations/0005_storage.sql
supabase/migrations/0006_harden_extension_and_function_grants.sql
supabase/migrations/0007_ai_budget_guards.sql
```

`0005` creates the storage buckets and their policies. If it fails with *must be
owner of table objects*, the SQL editor role lacks policy rights on
`storage.objects` — create the two buckets from the Storage UI and add the six
policies there instead.

### Enabling Google sign-in

The redirect URI registered with Google points at **Supabase**, not at this app.
Getting that backwards is the usual cause of `redirect_uri_mismatch`.

In Google Cloud Console → Credentials → OAuth client ID → Web application:

```
Authorized JavaScript origin:  http://localhost:3000
Authorized redirect URI:       https://<project-ref>.supabase.co/auth/v1/callback
```

Then in Supabase → Authentication → Providers → Google, paste the client ID and
secret, and under URL Configuration add:

```
Site URL:       http://localhost:3000
Redirect URLs:  http://localhost:3000/auth/callback
                https://<your-domain>/auth/callback
```

## Architecture

### Three clients, three permission levels

Which Supabase client a file imports *is* its permission level:

| Module | Key | Acts as |
| --- | --- | --- |
| `src/lib/supabase/client.ts` | publishable | the student, in the browser |
| `src/lib/supabase/server.ts` | publishable | the student, on the server — RLS still applies |
| `src/lib/supabase/admin.ts` | service-role | nobody; **bypasses RLS entirely** |

A server component is not a privilege escalation: `server.ts` uses the same
publishable key as the browser, so the database enforces the same rules.

`admin.ts` opens with `import "server-only"`, so pulling it into a client
component is a build error rather than a leaked secret. It exists for four
jobs: waitlist inserts, `ai_usage` and `usage_daily` writes, publishing to
`shared_syllabi`, and serving the `.ics` feed (authenticated by URL token, not
by cookie).

### Row-level security

RLS is enabled on all twelve tables, in four patterns:

- **Owner read/write** — `profiles`, `courses`, `syllabi`, `assessments`,
  `attempts`. A student reads and writes only rows where
  `user_id = auth.uid()`.
- **Owner read-only** — `ai_usage`, `usage_daily`, `calendar_tokens`. Visible
  to their owner, written only by the server.
- **Signed-in read** — `catalog`, `prereqs`, `shared_syllabi`. Any signed-in
  student reads; no client writes.
- **Sealed** — `waitlist`. RLS on with zero policies, so only the service-role
  key gets through.

Four of those decisions are load-bearing:

**`assessments.user_id` is denormalised** from its parent course and filled by a
trigger, so RLS is a plain column compare instead of a per-row subquery. Because
the trigger runs *before* the RLS `WITH CHECK`, attaching an assessment to
another student's course writes the real owner's id and is then rejected —
ownership cannot be forged by lying in the payload. `tests/rls.test.ts` proves
this.

**`ai_usage` and `usage_daily` are read-only to clients.** A student who could
reset `checks_used` or delete usage rows would defeat the daily AI cap.

**`attempts` has a column-level grant.** RLS cannot restrict columns, so
`UPDATE` is revoked and re-granted on `(helpful, flagged)` only. A student can
rate a check but cannot rewrite the AI's verdict, which keeps the
CheckMyWork helpful-rate metric honest.

**`shared_syllabi` is read-only to clients.** Direct inserts would let one
student push bad deadlines to a whole class, so writes go through a server route
that checks the contributor confirmed that syllabus themselves.

Every `auth.uid()` in a policy is written `(select auth.uid())`, which Postgres
evaluates once per statement as an InitPlan rather than once per row.

### Request path

Next 16 renamed the `middleware` file convention to `proxy`, and the named
export with it. Unlike middleware, `proxy` runs on the **nodejs** runtime only.

```
request → src/proxy.ts → updateSession()
                           ├─ refreshes the Supabase auth cookie
                           ├─ /dashboard with no user → /login?next=…
                           └─ /login with a user      → /dashboard
```

Sign-in goes `GoogleSignInButton` → Supabase OAuth → `/auth/callback` →
`exchangeCodeForSession` → cookie. The `next` parameter is validated before
redirecting, since `//evil.com` is absolute to a browser and would otherwise
turn the callback into an open redirect.

The profile row needs no provisioning code: the `on_auth_user_created` trigger
creates the profile *and* the calendar token the moment the auth user appears,
so no code path ever sees a signed-in user without a profile.

`getUser()` is used everywhere rather than `getSession()`, because a session
read straight from the cookie is attacker-controlled and must not gate anything.

### Rendering

`/` and `/login` are partial prerenders: a static shell with the request-time
parts (the session-dependent nav link, the `next` and `error` query parameters)
streamed in behind `<Suspense>`. `/dashboard` is entirely the student's own
data, so it sets `export const instant = false` and blocks.

### Product rules enforced in code, not just in the UI

- **No unconfirmed AI date reaches a calendar.** `assessments.confirmed`
  defaults to `false` and the `.ics` route filters on it.
- **CheckMyWork never returns a full solution.** Enforced in the system prompt,
  in the output schema, in a leak guard that strips any final answer or any step
  past the wrong one, and stated in the UI.
- **Every AI call is capped and costed, by the database.** Two independent
  ceilings, both in `supabase/migrations/0007_ai_budget_guards.sql`:
  `ai_spend_this_month()` enforces a global monthly USD cap
  (`AI_MONTHLY_BUDGET_USD`) so no bug or busy week can produce a bill nobody
  agreed to, and `consume_ai_check()` atomically spends one of a student's
  `profiles.daily_ai_cap` checks so one person cannot exhaust it. The check is
  consumed *before* the API call, and `refund_ai_check()` returns it when the
  call fails and costs nothing. All three are revoked from `anon` and
  `authenticated` — they take a user id, so a public RPC endpoint would let
  anyone burn another student's quota.
- **All AI output is validated with Zod** before anything is saved.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | dev server |
| `npm run build` | production build |
| `npm run typecheck` | `next typegen && tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | unit tests (no database needed) |
| `npm run test:rls` | row-level security tests — **needs a dev Supabase project** |
| `npm run test:all` | everything |

`typecheck` runs `next typegen` first because the `PageProps` and `LayoutProps`
helpers are generated from the route tree; without it, adding a route produces a
confusing type error on an unrelated line.

### Testing

Tests cover the places where a silent bug is expensive: API input validation,
RLS policies, and — from Phase 2 — AI output validation, the grade calculator,
`.ics` generation and the prerequisite parser.

`tests/rls.test.ts` creates two throwaway users and has each try to reach the
other's data across every owner-scoped table, plus the sealed waitlist, the
read-only tables, the column grant and storage folder isolation. Nothing proves
RLS works except Postgres enforcing it, so this is the real verification of the
security model above. It **self-skips** unless `.env.local` has a URL, a
publishable key and a service-role key — point it at a development project,
since it creates and deletes users.

## Build status

| Phase | Week | Scope | State |
| --- | --- | --- | --- |
| 1 | Oct 19–25 | Foundation: schema, RLS, Google sign-in, landing page + waitlist | deployed; **Google sign-in pending** the production origin |
| 2 | Oct 26–Nov 1 | Syllabus Sync core: PDF upload, AI extraction, review screen, `.ics` feed | not started |
| 3 | Nov 2–8 | Syllabus Sync polish + private beta | not started |
| 4 | Nov 9–15 | CheckMyWork core | not started |
| 5 | Nov 16–22 | CheckMyWork beta for finals | not started |
| 6 | Nov 23–29 | PathPlanner core (Guelph) | not started |
| 7 | Nov 30–Dec 6 | Co-op planning + a second school | not started |
| 8 | Dec 7–13 | Dashboard, onboarding, delete-my-data, Lighthouse 90+ | not started |

**Verified:** 14 schema tests and 25 RLS tests pass against live Postgres;
`typecheck`, `lint` and `build` are clean; Supabase's security advisor reports
no warnings. Against the deployed site: the waitlist route saves a real row,
rejects a malformed address with a readable message, treats a duplicate as
success rather than an error; `/dashboard` 307s to `/login?next=/dashboard`
while signed out; and `GET /auth/signout` is refused with a 405.

**Not yet verified:** the Google sign-in round trip in a browser. It needs
`https://termly-beige.vercel.app` added to the OAuth client's authorized
JavaScript origins and `/auth/callback` on that domain added to Supabase's
redirect list — until both are in, sign-in fails with `redirect_uri_mismatch`.

Phase 1 closes when sign-in works on the deployed URL. Waitlist emails already
save.

### Deployment

Vercel builds from source with `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and
`NEXT_PUBLIC_SITE_URL` configured per environment. The last one is read at
module load and inlined into the client bundle, so it must be correct *before*
the build rather than fixed afterwards.

Push-to-deploy is not connected yet: the Vercel GitHub App has no access to the
repository, so `gitRepository` linking fails with `repo_not_found`. Connect it
from the project's Settings → Git, or run `vercel git connect`, once the app is
installed.

## Notes for anyone running this

- **`npm audit` reports 5 high-severity advisories.** All five are one root
  cause — `braces` → `micromatch` → `fast-glob` → `eslint-config-next` — and
  live entirely in the lint-time toolchain; nothing there serves a request or
  ships in the bundle. npm's suggested fix downgrades `eslint-config-next` from
  16.4.2 to 14.2.35, a major version backwards that desyncs from Next 16. Left
  as-is deliberately.
- **If vitest fails with `Cannot find native binding`**, npm has dropped
  rolldown's optional platform binary — a known npm bug that recurs on any
  `npm install`/`uninstall`. Fix with
  `rm -rf node_modules package-lock.json && npm install`.

## Metrics tracked from day one

Signups, weekly active users, syllabi parsed, deadlines extracted, extraction
accuracy (the share of extracted fields a student had to edit), CheckMyWork
helpful rate, schools covered, and AI cost per active user. Event names live in
one place in `src/lib/analytics/posthog.ts`, because a typo'd event name is a
silently wrong metric.
