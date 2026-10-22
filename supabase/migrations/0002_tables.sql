-- Twelve tables. The owner column is called user_id everywhere so the RLS
-- policies all come out the same shape.

-- ===========================================================  shared / auth

-- Made by a trigger (0004) when the auth user appears, so nothing downstream
-- has to deal with a signed-in user that has no profile.
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  school         text,
  program        text,
  -- e.g. {F24:A, W25:A, S25:WT}. :A is a school term, :WT a work term.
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
  -- Copied from the course by a trigger (0004). Means RLS is a column
  -- compare instead of a subquery back through courses on every row.
  user_id        uuid not null references auth.users (id) on delete cascade,
  name           text not null,
  type           public.assessment_type not null default 'other',
  -- Null when the outline says something like "Week 7" or "TBA".
  due_at         timestamptz,
  -- False means show it as all-day.
  has_due_time   boolean not null default false,
  weight_pct     numeric(5, 2) check (weight_pct >= 0 and weight_pct <= 100),
  confidence     numeric(3, 2) check (confidence >= 0 and confidence <= 1),
  -- The line this came from, shown on the review screen.
  source_quote   text,
  -- The .ics feed filters on this. Nothing unconfirmed gets out.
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

-- The secret in the .ics feed URL. Its own table so resetting the link
-- touches one row and nothing else.
create table public.calendar_tokens (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  token      text not null unique,
  created_at timestamptz not null default now()
);

-- Deadlines shared between classmates. No user_id, no grades.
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
  -- 1 to 3 photos: the question, and their working.
  image_paths      text[] not null default '{}',
  question_text    text,
  verdict          public.cmw_verdict not null,
  -- Points into the steps it read back. Null unless something was wrong.
  wrong_step_index integer,
  wrong_step_text  text,
  explanation      text,
  hint             text,
  -- Short label like sign-error or unit-conversion.
  mistake_tag      text,
  confidence       numeric(3, 2) check (confidence >= 0 and confidence <= 1),
  helpful          boolean,          -- null until the student votes
  flagged          boolean not null default false,
  -- True if the guard had to cut a solution out of the response.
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

-- Just a counter, so checking someone's daily limit doesn't mean summing
-- ai_usage on every request.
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
  -- A tree, not flat pairs, because prereqs read like "A and (B or C)":
  -- {"op":"and","items":["ENGG*1500",{"op":"or","items":["MATH*1200","MATH*1210"]}]}
  expression   jsonb not null,
  -- Keep the original text. A bad parse needs something to fix it from.
  raw_text     text not null,
  -- The parser couldn't handle this one and the AI did it instead. Worth
  -- a look before trusting it.
  needs_review boolean not null default false,
  unique (school, course_code, kind)
);
create index prereqs_school_course_idx on public.prereqs (school, course_code);

-- ==================================================  cost ledger / waitlist

-- Append-only. Where the cost-per-user number comes from, and clients can't
-- write to it: deleting your own rows would get you around the limit.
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

-- RLS on with no policies (0003), so only the service key gets in.
create table public.waitlist (
  id         uuid primary key default gen_random_uuid(),
  email      citext not null unique,
  source     text,
  created_at timestamptz not null default now()
);
