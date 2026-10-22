-- 0007  AI spend guards
--
-- Two independent ceilings, both enforced in the database rather than in
-- application code, so neither can be bypassed by a bug in a route:
--
--   1. a GLOBAL monthly spend ceiling, which protects the project owner
--   2. a PER-USER daily check count, which stops one student exhausting it
--
-- Both are read and written only by the service-role key. Clients already have
-- select-only policies on ai_usage and usage_daily (0003), so a student can see
-- their own numbers and change neither.

-- The monthly sum scans by date, so give it an index before there is data.
create index ai_usage_created_at_idx on public.ai_usage (created_at);

-- ============================================================  global spend

-- Total USD spent on AI this calendar month, in UTC. `stable` so repeated
-- calls inside one statement are not re-evaluated.
create or replace function public.ai_spend_this_month()
returns numeric
language sql
security definer
set search_path = ''
stable
as $$
  select coalesce(sum(cost_usd), 0)::numeric
  from public.ai_usage
  where created_at >= date_trunc('month', (now() at time zone 'utc'));
$$;

-- =========================================================  per-user daily

-- Atomically consume one of a student's daily AI checks.
--
-- Returns the new count on success, or -1 when the cap is already reached and
-- nothing was consumed. The UPDATE takes a row lock, so two concurrent
-- requests cannot both be granted the last check.
--
-- The caller must consume BEFORE spending money, not after: a crash between
-- the API call and the recording would otherwise hand out a free check.
create or replace function public.consume_ai_check(
  p_user_id uuid,
  p_cap     integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_count integer;
begin
  if p_cap is null or p_cap <= 0 then
    return -1;
  end if;

  -- Make sure today's row exists, without disturbing an existing count.
  insert into public.usage_daily (user_id, day, checks_used)
  values (p_user_id, (now() at time zone 'utc')::date, 0)
  on conflict (user_id, day) do nothing;

  update public.usage_daily
     set checks_used = checks_used + 1
   where user_id = p_user_id
     and day = (now() at time zone 'utc')::date
     and checks_used < p_cap
  returning checks_used into new_count;

  if new_count is null then
    return -1;   -- at or over the cap; nothing was consumed
  end if;

  return new_count;
end;
$$;

-- Give a check back when the AI call failed and cost nothing. Never drops
-- below zero.
create or replace function public.refund_ai_check(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.usage_daily
     set checks_used = greatest(checks_used - 1, 0)
   where user_id = p_user_id
     and day = (now() at time zone 'utc')::date;
$$;

-- =================================================================  grants
-- As in 0006: these are called with the service-role key from server code
-- only. Postgres grants EXECUTE to PUBLIC by default, which would expose them
-- at /rest/v1/rpc/<name> — and consume_ai_check takes a user id, so an
-- anonymous caller could burn any student's daily quota.
revoke execute on function public.ai_spend_this_month()                from anon, authenticated, public;
revoke execute on function public.consume_ai_check(uuid, integer)      from anon, authenticated, public;
revoke execute on function public.refund_ai_check(uuid)                from anon, authenticated, public;

notify pgrst, 'reload schema';
