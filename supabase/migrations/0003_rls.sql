-- RLS on everything, in four shapes:
--
--   owner read/write  profiles, courses, syllabi, assessments, attempts
--   owner read-only   ai_usage, usage_daily, calendar_tokens
--   signed-in read    catalog, prereqs, shared_syllabi
--   sealed            waitlist
--
-- auth.uid() is always wrapped as (select auth.uid()). Postgres then works it
-- out once for the query instead of once for every row.

alter table public.profiles        enable row level security;
alter table public.courses         enable row level security;
alter table public.syllabi         enable row level security;
alter table public.assessments     enable row level security;
alter table public.calendar_tokens enable row level security;
alter table public.shared_syllabi  enable row level security;
alter table public.attempts        enable row level security;
alter table public.usage_daily     enable row level security;
alter table public.catalog         enable row level security;
alter table public.prereqs         enable row level security;
alter table public.ai_usage        enable row level security;
alter table public.waitlist        enable row level security;

-- profiles -------------------------------------------------------------
-- No insert policy, the trigger in 0004 makes these. No delete either, that
-- cascades from auth.users.

create policy "profiles: owner reads"
  on public.profiles for select
  using (id = (select auth.uid()));

create policy "profiles: owner updates"
  on public.profiles for update
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ================================================  owner read/write  courses

create policy "courses: owner reads"
  on public.courses for select
  using (user_id = (select auth.uid()));

create policy "courses: owner inserts"
  on public.courses for insert
  with check (user_id = (select auth.uid()));

create policy "courses: owner updates"
  on public.courses for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "courses: owner deletes"
  on public.courses for delete
  using (user_id = (select auth.uid()));

-- ================================================  owner read/write  syllabi

create policy "syllabi: owner reads"
  on public.syllabi for select
  using (user_id = (select auth.uid()));

create policy "syllabi: owner inserts"
  on public.syllabi for insert
  with check (user_id = (select auth.uid()));

create policy "syllabi: owner updates"
  on public.syllabi for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "syllabi: owner deletes"
  on public.syllabi for delete
  using (user_id = (select auth.uid()));

-- assessments ----------------------------------------------------------
-- user_id gets filled in by a trigger (0004) from whoever owns the course.
-- That runs before this WITH CHECK, so pointing an assessment at someone
-- else's course writes their id and then fails the policy. You can't claim
-- ownership by lying in the request.

create policy "assessments: owner reads"
  on public.assessments for select
  using (user_id = (select auth.uid()));

create policy "assessments: owner inserts"
  on public.assessments for insert
  with check (user_id = (select auth.uid()));

create policy "assessments: owner updates"
  on public.assessments for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "assessments: owner deletes"
  on public.assessments for delete
  using (user_id = (select auth.uid()));

-- attempts -------------------------------------------------------------
-- They can add and delete their own. Update too, but see the column grant
-- below, which is what stops anyone editing the AI's answer.

create policy "attempts: owner reads"
  on public.attempts for select
  using (user_id = (select auth.uid()));

create policy "attempts: owner inserts"
  on public.attempts for insert
  with check (user_id = (select auth.uid()));

create policy "attempts: owner updates feedback"
  on public.attempts for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "attempts: owner deletes"
  on public.attempts for delete
  using (user_id = (select auth.uid()));

-- RLS can't do columns, so the grant does. Thumbs up and the flag button,
-- nothing else.
revoke update on public.attempts from authenticated;
grant update (helpful, flagged) on public.attempts to authenticated;

-- ai_usage -------------------------------------------------------------
-- Read-only here, written with the service key. If you could delete your own
-- rows the daily limit would mean nothing.

create policy "ai_usage: owner reads"
  on public.ai_usage for select
  using (user_id = (select auth.uid()));

-- usage_daily ----------------------------------------------------------
-- Same idea. You can see how many checks you have left, not change it.

create policy "usage_daily: owner reads"
  on public.usage_daily for select
  using (user_id = (select auth.uid()));

-- calendar_tokens ------------------------------------------------------
-- Read your own feed URL. Resetting it goes through the server, so the new
-- token is actually random instead of whatever the client sent.

create policy "calendar_tokens: owner reads"
  on public.calendar_tokens for select
  using (user_id = (select auth.uid()));

-- reference tables -----------------------------------------------------
-- Anyone signed in can read. Nobody writes from the browser. catalog and
-- prereqs come from the seed script; shared_syllabi goes through a route that
-- checks you actually confirmed that syllabus first. Otherwise one person
-- could push wrong dates to a whole class.

create policy "catalog: signed-in reads"
  on public.catalog for select
  to authenticated
  using (true);

create policy "prereqs: signed-in reads"
  on public.prereqs for select
  to authenticated
  using (true);

create policy "shared_syllabi: signed-in reads"
  on public.shared_syllabi for select
  to authenticated
  using (true);

-- waitlist -------------------------------------------------------------
-- RLS on, no policies. Nothing gets in or out except with the service key.
-- Empty on purpose.
