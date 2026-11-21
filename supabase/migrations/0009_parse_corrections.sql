-- Review-screen edits are training labels: what the parser said vs what the
-- student confirmed. One row per changed assessment (or added/removed row).

create table public.parse_corrections (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  syllabus_id  uuid not null references public.syllabi (id) on delete cascade,
  -- Parser release that produced the "before" value, when known.
  model        text,
  -- Null means the row was added (before) or removed (after).
  before_json  jsonb,
  after_json   jsonb,
  created_at   timestamptz not null default now()
);

create index parse_corrections_user_id_idx on public.parse_corrections (user_id);
create index parse_corrections_syllabus_id_idx on public.parse_corrections (syllabus_id);
create index parse_corrections_model_idx on public.parse_corrections (model);

alter table public.parse_corrections enable row level security;

-- Students can read and write their own labels. Nobody else can.
create policy "parse_corrections: owner reads"
  on public.parse_corrections for select
  using (user_id = (select auth.uid()));

create policy "parse_corrections: owner inserts"
  on public.parse_corrections for insert
  with check (user_id = (select auth.uid()));
