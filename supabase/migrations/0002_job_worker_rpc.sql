-- 0002_job_worker_rpc.sql
-- Atomic batch job claiming RPC for /api/jobs/run (P1-5).

create or replace function public.claim_jobs(
  p_worker_id text,
  p_limit integer default 10
)
returns setof public.jobs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 50));
begin
  return query
  with due as (
    select j.id
    from public.jobs j
    where j.attempts < j.max_attempts
      and (
        (j.status = 'queued' and j.run_at <= now())
        or (j.status = 'running' and j.locked_at < now() - interval '5 minutes')
      )
    order by j.run_at asc, j.created_at asc
    limit v_limit
    for update skip locked
  )
  update public.jobs j
  set
    status = 'running',
    locked_at = now(),
    locked_by = p_worker_id,
    attempts = j.attempts + 1,
    updated_at = now()
  from due
  where j.id = due.id
  returning j.*;
end;
$$;

revoke all on function public.claim_jobs(text, integer) from public;
grant execute on function public.claim_jobs(text, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Optional pg_cron + pg_net schedule (run once in Supabase SQL Editor after
-- enabling pg_cron and pg_net under Database -> Extensions):
--
-- select cron.schedule(
--   'amphibya-jobs-runner',
--   '* * * * *',
--   $$
--   select net.http_post(
--     url := 'https://YOUR_VERCEL_DOMAIN/api/jobs/run',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer YOUR_CRON_SECRET'
--     ),
--     body := '{"limit": 10}'::jsonb
--   );
--   $$
-- );
-- ---------------------------------------------------------------------------
