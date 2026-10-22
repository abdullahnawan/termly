-- Fixes for what Supabase's security advisor flagged. Worth re-running it
-- after any schema change:
--   https://supabase.com/docs/guides/database/database-linter

-- citext is behind waitlist.email, but extensions shouldn't sit in the
-- schema the API exposes.
alter extension citext set schema extensions;

-- Postgres hands EXECUTE to PUBLIC on every new function, which made these
-- callable at /rest/v1/rpc/<name>. Two of them are security definer. They're
-- only ever used as triggers, and triggers run as the table owner, so the
-- grant bought nothing and exposed them for free.
revoke execute on function public.handle_new_user()         from anon, authenticated, public;
revoke execute on function public.set_assessment_user_id()  from anon, authenticated, public;
revoke execute on function public.set_updated_at()          from anon, authenticated, public;

-- After this the advisor only reports waitlist having RLS with no policies,
-- which is what we want.

-- Moving the extension moves the type with it, but PostgREST has the old
-- schema cached and keeps looking for public.citext, so every insert fails
-- with: type "public.citext" does not exist. Without this line a fresh run of
-- these migrations leaves the waitlist broken.
notify pgrst, 'reload schema';
