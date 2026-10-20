-- 0002  tables
-- Twelve tables: the union of the four spec files. Ownership columns are
-- named user_id throughout so every owner-scoped RLS policy is the same shape.

-- ===========================================================  shared / auth

-- One row per auth user, created by a trigger (see 0004) so no code path ever
-- sees a signed-in user without a profile.
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  school         text,
  program        text,
  -- Academic/work-term sequence, e.g. {F24:A, W25:A, S25:WT, F25:A}.
  -- ":A" = academic term, ":WT" = co-op work term. PathPlanner reads this.
  term_sequence  text[] not null default '{}',
  daily_ai_cap   integer not null default 10 check (daily_ai_cap >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ==========================================================  syllabus sync

create table public.courses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  course_code  text not null,
  title        text,
  term         text not null,
  status       public.course_status not null default 'planned',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- One row per course per term per student.
  unique (user_id, course_code, term)
);
create index courses_user_id_idx on public.courses (user_id);
create index courses_user_status_idx on public.courses (user_id, status);

create table public.syllabi (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  course_id     uuid references public.courses (id) on delete cascade,
  file_path     text not null,
  parse_status  public.parse_status not null default 'pending',
  raw_ai_json   jsonb,
  model         text,
  token_cost    numeric(10, 6),
  error_message text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index syllabi_user_id_idx on public.syllabi (user_id);
create index syllabi_course_id_idx on public.syllabi (course_id);

create table public.assessments (
  id             uuid primary key default gen_random_uuid(),
  course_id      uuid not null references public.courses (id) on delete cascade,
  -- Denormalised from courses.user_id and filled by a trigger (0004) so RLS is
  -- a column compare instead of a per-row subquery through courses.
  user_id        uuid not null references auth.users (id) on delete cascade,
  name           text not null,
  type           public.assessment_type not null default 'other',
  -- Null when the syllabus gave a vague date (Week 7, TBA). Never guessed.
  due_at         timestamptz,
  -- True when due_at carries a real time; false means render as all-day.
  has_due_time   boolean not null default false,
  weight_pct     numeric(5, 2) check (weight_pct >= 0 and weight_pct <= 100),
  confidence     numeric(3, 2) check (confidence >= 0 and confidence <= 1),
  -- The syllabus text each value came from, shown on the review screen.
  source_quote   text,
  -- No unconfirmed AI date reaches a calendar; the .ics route filters on this.
  confirmed      boolean not null default false,
  grade_received numeric(5, 2),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index assessments_user_id_idx on public.assessments (user_id);
create index assessments_course_id_idx on public.assessments (course_id);
-- Drives the .ics feed and crunch-week grouping.
create index assessments_user_confirmed_due_idx
  on public.assessments (user_id, confirmed, due_at);

-- Secret, revocable token authenticating the per-user .ics feed. Separate from
-- profiles so Reset link rotates one row and never touches profile data.
create table public.calendar_tokens (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  token      text not null unique,
  created_at timestamptz not null default now()
);

-- Class-sourced deadlines: no user_id, no grades. One row per course offering.
create table public.shared_syllabi (
  id                 uuid primary key default gen_random_uuid(),
  school             text not null,
  course_code        text not null,
  term               text not null,
  assessments_json   jsonb not null,
  confirmed_by_count integer not null default 1 check (confirmed_by_count > 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (school, course_code, term)
);

-- ============================================================  checkmywork

create table public.attempts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  course_id        uuid references public.courses (id) on delete set null,
  topic            text,
  -- 1-3 photos: the question and the student's work.
  image_paths      text[] not null default '{}',
  question_text    text,
  verdict          public.cmw_verdict not null,
  -- Index into the steps the model read back; null unless verdict=error_found.
  wrong_step_index integer,
  wrong_step_text  text,
  explanation      text,
  hint             text,
  -- Short label such as sign-error or unit-conversion. Powers weak-spots.
  mistake_tag      text,
  confidence       numeric(3, 2) check (confidence >= 0 and confidence <= 1),
  helpful          boolean,          -- null until the student votes
  flagged          boolean not null default false,
  -- Set when the leak guard had to cut a solution out of the response.
  leak_guard_hit   boolean not null default false,
  model            text,
  token_cost       numeric(10, 6),
  created_at       timestamptz not null default now()
);
create index attempts_user_id_idx on public.attempts (user_id);
create index attempts_user_course_idx on public.attempts (user_id, course_id);
-- Recent mistakes list, and the weak-spots profile later.
create index attempts_user_tag_idx on public.attempts (user_id, mistake_tag)
  where verdict = 'error_found';

-- Cheap per-day counter so the daily cap is enforced without aggregating
-- ai_usage on every request. ai_usage remains the authoritative cost ledger.
create table public.usage_daily (
  user_id     uuid not null references auth.users (id) on delete cascade,
  day         date not null default current_date,
  checks_used integer not null default 0 check (checks_used >= 0),
  primary key (user_id, day)
);

-- =============================================================  pathplanner

create table public.catalog (
  id             uuid primary key default gen_random_uuid(),
  school         text not null,
  course_code    text not null,
  title          text,
  description    text,
  credits        numeric(4, 2),
  terms_offered  public.term_offering[] not null default '{}',
  source_url     text,
  scraped_at     timestamptz,
  unique (school, course_code)
);
create index catalog_school_idx on public.catalog (school);

create table public.prereqs (
  id           uuid primary key default gen_random_uuid(),
  school       text not null,
  course_code  text not null,
  kind         public.prereq_kind not null default 'prereq',
  -- Boolean tree, not flat pairs:
  -- {"op":"and","items":["ENGG*1500",{"op":"or","items":["MATH*1200","MATH*1210"]}]}
  expression   jsonb not null,
  -- Kept beside the tree so a bad parse is always fixable by hand.
  raw_text     text not null,
  -- True when the rule-based parser could not handle the line and the AI
  -- produced the tree. Surfaced for manual review before it is trusted.
  needs_review boolean not null default false,
  unique (school, course_code, kind)
);
create index prereqs_school_course_idx on public.prereqs (school, course_code);

-- ==================================================  cost ledger / waitlist

-- Append-only. The source for AI cost per active user, so clients may read
-- but never write: a student who could delete rows could defeat the cap.
create table public.ai_usage (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  feature       public.ai_feature not null,
  model         text not null,
  input_tokens  integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd      numeric(10, 6) not null default 0,
  created_at    timestamptz not null default now()
);
create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at);

-- Pre-launch email capture. RLS on with zero policies (0003): service-role only.
create table public.waitlist (
  id         uuid primary key default gen_random_uuid(),
  email      citext not null unique,
  source     text,
  created_at timestamptz not null default now()
);
