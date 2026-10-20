-- 0006  hardening, from the findings of Supabase's security advisor
--
-- Run the advisor after any DDL change:
--   security  https://supabase.com/docs/guides/database/database-linter

-- citext backs waitlist.email, but an extension does not belong in the
-- API-exposed public schema.
alter extension citext set schema extensions;

-- Postgres grants EXECUTE on a new function to PUBLIC by default. For these
-- three that means they were reachable as RPC endpoints at
-- /rest/v1/rpc/<name>, and two of them are SECURITY DEFINER. They are trigger
-- functions only: a trigger executes as the table owner and needs no EXECUTE
-- grant, so the grant is pure exposure.
revoke execute on function public.handle_new_user()         from anon, authenticated, public;
revoke execute on function public.set_assessment_user_id()  from anon, authenticated, public;
revoke execute on function public.set_updated_at()          from anon, authenticated, public;

-- After this migration the advisor reports only one finding:
--   INFO  public.waitlist has RLS enabled but no policies
-- which is the intended "sealed" pattern -- service-role access only.

-- Moving the extension relocates the citext TYPE too, but PostgREST caches the
-- schema and goes on resolving waitlist.email as public.citext, so every insert
-- fails with: type "public.citext" does not exist. Tell it to re-read.
-- Without this line a fresh run of these migrations leaves the waitlist broken.
notify pgrst, 'reload schema';
