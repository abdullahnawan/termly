-- 0003  row-level security
--
-- Every table has RLS enabled, in four patterns:
--
--   owner read/write  profiles, courses, syllabi, assessments, attempts
--   owner read-only   ai_usage, usage_daily, calendar_tokens
--   signed-in read    catalog, prereqs, shared_syllabi
--   sealed            waitlist
--
-- Every auth.uid() is written (select auth.uid()). Postgres then evaluates it
-- once per statement as an InitPlan rather than once per row.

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

-- ===============================================  owner read/write  profiles
-- No insert policy: the on_auth_user_created trigger (0004) owns creation.
-- No delete policy: deleting the auth user cascades.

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

-- ============================================  owner read/write  assessments
-- assessments.user_id is trigger-filled from the parent course (0004). The
-- trigger runs BEFORE this WITH CHECK, so attaching an assessment to someone
-- else's course writes the real owner's id and is then rejected here: a client
-- cannot forge ownership even by lying in the payload.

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

-- ===============================================  owner read/write  attempts
-- Insert and delete are the student's (delete-my-data). Update is theirs too,
-- but narrowed to the feedback columns by the column grant below, so a student
-- cannot rewrite the AI's verdict and skew the helpful-rate metric.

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

-- RLS cannot restrict columns, so do it with the grant: the only columns a
-- student may write are their own feedback.
revoke update on public.attempts from authenticated;
grant update (helpful, flagged) on public.attempts to authenticated;

-- ==============================================  owner read-only  ai_usage
-- Append-only ledger. Writes go through the service-role key. If a student
-- could delete usage rows the daily AI cap would be trivially defeatable.

create policy "ai_usage: owner reads"
  on public.ai_usage for select
  using (user_id = (select auth.uid()));

-- ============================================  owner read-only  usage_daily
-- Same reasoning: the student may see their remaining checks, never reset them.

create policy "usage_daily: owner reads"
  on public.usage_daily for select
  using (user_id = (select auth.uid()));

-- ========================================  owner read-only  calendar_tokens
-- The student reads their feed URL. Rotation is a server route using the
-- service-role key, so a new token is always cryptographically strong rather
-- than whatever a client chose to write.

create policy "calendar_tokens: owner reads"
  on public.calendar_tokens for select
  using (user_id = (select auth.uid()));

-- ==============================================  signed-in read  reference
-- Any signed-in student reads these. No client writes: catalog and prereqs
-- come from the seed script, and shared_syllabi is written by a server route
-- that verifies the contributor confirmed that syllabus themselves. Direct
-- inserts would let one student push bad deadlines to a whole class.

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

-- ==========================================================  sealed  waitlist
-- RLS enabled with zero policies: no anon or authenticated request gets a row
-- in or out. Only the service-role key, which bypasses RLS, can write it.
-- Deliberately empty.
