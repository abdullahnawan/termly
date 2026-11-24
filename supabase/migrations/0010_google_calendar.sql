-- Phase 4: Google Calendar write path + event ids for upsert-on-reconfirm.
-- calendar_tokens (the .ics feed secret) already exists from 0002.

-- Encrypted Google OAuth tokens. Sealed: RLS on, no policies. Only the
-- service-role client (admin.ts) reads or writes this table.
create table public.google_tokens (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  refresh_token_enc  text not null,
  access_token_enc   text,
  access_expires_at  timestamptz,
  -- Google id of the secondary "Termly" calendar this student owns.
  calendar_id        text,
  updated_at         timestamptz not null default now()
);

alter table public.google_tokens enable row level security;

create trigger google_tokens_updated_at
  before update on public.google_tokens
  for each row execute function public.set_updated_at();

-- So re-confirm updates a Google event instead of creating a duplicate.
alter table public.assessments
  add column if not exists google_event_id text;

create index if not exists assessments_google_event_id_idx
  on public.assessments (google_event_id)
  where google_event_id is not null;

notify pgrst, 'reload schema';
