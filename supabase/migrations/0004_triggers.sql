-- These run as security definer with an empty search_path, so nothing earlier
-- in a caller's path can shadow what they touch. That's why everything is
-- schema-qualified. pg_catalog is always searched, so built-ins are fine
-- unqualified.

-- Makes the profile and the calendar token as soon as the auth user exists,
-- so there's no setup code in the app and no window where a signed-in user
-- doesn't have a profile.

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

  -- Two UUIDs with the dashes taken out. 64 hex chars, plenty random, and
  -- no pgcrypto needed.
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

-- Takes user_id from the course rather than believing the request. It's a
-- BEFORE trigger, so it runs ahead of the RLS check: aim an assessment at
-- someone else's course and this writes their id, then the policy rejects it.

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
