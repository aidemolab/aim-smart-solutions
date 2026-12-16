-- Prospect Finder: live search (Firecrawl) run log and site-wide daily limit. WRITTEN, NOT APPLIED.
-- Alaa applies it after reviewing the pull request, before switching live search on.
--
-- * pf_runs.mode may now be 'live' as well as 'sample'.
-- * pf_run_log keeps two kinds of row:
--     'visitor': the existing one-run-per-visitor-per-day claim (hashed IP), unchanged;
--     'live':    one row per live run: time, region, number of search results, number of
--                businesses scored and the Firecrawl credits used (when the API reports them).
--                No visitor hash, no brief text and no personal data is stored on these rows.
-- * pf_live_run_claim(): claims one of the site-wide live runs for the last 24 hours, locked so
--   two requests cannot both pass. Returns the new log row id, 0 when the limit is reached, or
--   null on bad input. The edge function calls Firecrawl only after it gets an id.
-- * pf_live_run_finish(): writes the counts onto that row when the run ends.

alter table public.pf_runs drop constraint if exists pf_runs_mode_check;
alter table public.pf_runs add constraint pf_runs_mode_check check (mode in ('sample', 'live'));

alter table public.pf_run_log alter column visitor_hash drop not null;
alter table public.pf_run_log add column if not exists kind text not null default 'visitor';
alter table public.pf_run_log add column if not exists region text;
alter table public.pf_run_log add column if not exists result_count integer;
alter table public.pf_run_log add column if not exists businesses_scored integer;
alter table public.pf_run_log add column if not exists credits_used integer;
alter table public.pf_run_log add column if not exists finished_at timestamptz;
alter table public.pf_run_log drop constraint if exists pf_run_log_kind_check;
alter table public.pf_run_log add constraint pf_run_log_kind_check check (
  (kind = 'visitor' and visitor_hash is not null)
  or (kind = 'live' and visitor_hash is null and region in ('greater-manchester', 'uk'))
);
create index if not exists pf_run_log_kind_idx on public.pf_run_log (kind, created_at);

-- Same rule as before; it now only looks at, and only clears, the visitor rows, so the live-run
-- log is kept.
create or replace function public.pf_run_claim(p_visitor_hash text)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_visitor_hash is null or length(p_visitor_hash) <> 64 then
    return 'invalid';
  end if;
  perform pg_advisory_xact_lock(hashtext('pf_run_claim'));
  delete from public.pf_run_log where kind = 'visitor' and created_at < now() - interval '7 days';
  if exists (select 1 from public.pf_run_log
             where kind = 'visitor' and visitor_hash = p_visitor_hash and created_at > now() - interval '24 hours') then
    return 'visitor';
  end if;
  insert into public.pf_run_log (kind, visitor_hash) values ('visitor', p_visitor_hash);
  return 'ok';
end
$function$;

create or replace function public.pf_live_run_claim(p_max_runs integer, p_region text)
returns bigint
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  new_id bigint;
begin
  if p_max_runs is null or p_max_runs < 0 or p_region is null or p_region not in ('greater-manchester', 'uk') then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtext('pf_live_run_claim'));
  if (select count(*) from public.pf_run_log
      where kind = 'live' and created_at > now() - interval '24 hours') >= p_max_runs then
    return 0;
  end if;
  insert into public.pf_run_log (kind, region) values ('live', p_region) returning id into new_id;
  return new_id;
end
$function$;

create or replace function public.pf_live_run_finish(p_id bigint, p_result_count integer, p_businesses_scored integer, p_credits_used integer)
returns void
language sql
security definer
set search_path to 'public'
as $function$
  update public.pf_run_log
     set result_count = greatest(p_result_count, 0),
         businesses_scored = greatest(p_businesses_scored, 0),
         credits_used = case when p_credits_used is null then null else greatest(p_credits_used, 0) end,
         finished_at = now()
   where id = p_id and kind = 'live' and finished_at is null;
$function$;

revoke execute on function public.pf_run_claim(text) from public, anon, authenticated;
grant execute on function public.pf_run_claim(text) to service_role;
revoke execute on function public.pf_live_run_claim(integer, text) from public, anon, authenticated;
grant execute on function public.pf_live_run_claim(integer, text) to service_role;
revoke execute on function public.pf_live_run_finish(bigint, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.pf_live_run_finish(bigint, integer, integer, integer) to service_role;
