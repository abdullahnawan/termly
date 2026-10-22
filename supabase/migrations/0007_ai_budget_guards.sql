-- Two spending limits, both in the database rather than in a route, so a bug
-- in the code that calls Claude can't get round them:
--
--   1. a monthly dollar cap across everyone
--   2. a daily check count per student
--
-- Only the service key touches these. Students already have select-only
-- policies on both tables from 0003.

-- The monthly sum filters on date. Index it now, before there's data.
create index ai_usage_created_at_idx on public.ai_usage (created_at);

-- ============================================================  global spend

-- Spend so far this month, UTC. Marked stable so it isn't recalculated
-- several times in one statement.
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

-- Spends one of a student's daily checks.
--
-- Gives back the new count, or -1 if they were already at the cap and nothing
-- was taken. The UPDATE locks the row, so two requests at once can't both get
-- the last check.
--
-- Call this before spending money, not after. Crash in between and the check
-- comes free.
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

  -- Make sure today's row is there without touching an existing count.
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
    return -1;   -- at the cap, nothing taken
  end if;

  return new_count;
end;
$$;

-- Give a check back after a call that failed and cost nothing.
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

-- Same as 0006: server-side only, and Postgres would otherwise expose these
-- at /rest/v1/rpc/<name>. consume_ai_check takes a user id, so leaving that
-- open would let anyone burn through someone else's quota.
revoke execute on function public.ai_spend_this_month()                from anon, authenticated, public;
revoke execute on function public.consume_ai_check(uuid, integer)      from anon, authenticated, public;
revoke execute on function public.refund_ai_check(uuid)                from anon, authenticated, public;

notify pgrst, 'reload schema';
