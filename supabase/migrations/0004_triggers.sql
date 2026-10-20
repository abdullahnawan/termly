-- 0004  triggers
--
-- Every function is security definer with an empty search_path, so a rogue
-- schema earlier in a caller's path cannot shadow the objects these touch.
-- Identifiers are therefore fully qualified. (pg_catalog is always implicitly
-- searched, so built-ins like encode and gen_random_uuid resolve unqualified.)

-- ============================================================  new auth user
-- Creates the profile and the calendar token the moment the auth user appears,
-- so no code path ever sees a signed-in user without a profile and no
-- provisioning logic is needed in the app.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;

  -- Two v4 UUIDs with the dashes stripped: 64 hex characters, ~244 bits of
  -- randomness. Unguessable, and no pgcrypto dependency.
  insert into public.calendar_tokens (user_id, token)
  values (
    new.id,
    replace(gen_random_uuid()::text, '-', '') ||
    replace(gen_random_uuid()::text, '-', '')
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =======================================================  assessment owner
-- Derives assessments.user_id from the parent course instead of trusting the
-- payload. Being a BEFORE trigger, it runs ahead of the RLS WITH CHECK: an
-- insert aimed at another student's course gets that owner's id written here
-- and is then rejected by the policy. Ownership cannot be forged.

create or replace function public.set_assessment_user_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
begin
  select c.user_id into owner
  from public.courses c
  where c.id = new.course_id;

  if owner is null then
    raise exception 'course % does not exist', new.course_id;
  end if;

  new.user_id := owner;
  return new;
end;
$$;

create trigger assessments_set_user_id
  before insert or update of course_id on public.assessments
  for each row execute function public.set_assessment_user_id();

-- ==============================================================  updated_at

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger courses_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

create trigger syllabi_updated_at
  before update on public.syllabi
  for each row execute function public.set_updated_at();

create trigger assessments_updated_at
  before update on public.assessments
  for each row execute function public.set_updated_at();

create trigger shared_syllabi_updated_at
  before update on public.shared_syllabi
  for each row execute function public.set_updated_at();
