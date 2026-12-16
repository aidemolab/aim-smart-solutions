-- Prospect Finder: live search through Firecrawl Alexandria, and the business-type choice
-- (Alaa, 16 Dec 2026).
--
-- * pf_runs: the business type chosen on the brief and the optional town.
-- * pf_businesses: "unregistered" (not found on Companies House) as a business type, the
--   Companies House result and the size; the sole-trader label now follows the type chosen on the
--   brief, so it no longer has to match the entity type.
-- * pf_facts: two more fact kinds from Maps: the business address and the Maps rating.
-- * pf_run_log: credits split by source (Maps, Companies House, websites) and the number of calls
--   to each, through a new pf_live_run_finish that takes them. No personal data.

alter table public.pf_runs add column if not exists business_type text not null default 'any';
alter table public.pf_runs drop constraint if exists pf_runs_business_type_check;
alter table public.pf_runs add constraint pf_runs_business_type_check check (business_type in ('solo', 'micro', 'small', 'any'));
alter table public.pf_runs add column if not exists town text not null default '';
alter table public.pf_runs drop constraint if exists pf_runs_town_check;
alter table public.pf_runs add constraint pf_runs_town_check check (length(town) <= 60);

-- Drop the old unnamed checks on entity_type / sole_trader and on fact kinds, whatever their names.
do $$
declare c record;
begin
  for c in
    select conname, conrelid::regclass::text as tbl
      from pg_constraint
     where contype = 'c'
       and ((conrelid = 'public.pf_businesses'::regclass and pg_get_constraintdef(oid) ~ '(entity_type|sole_trader)')
         or (conrelid = 'public.pf_facts'::regclass and pg_get_constraintdef(oid) ~ 'kind'))
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
  end loop;
end $$;

alter table public.pf_businesses add constraint pf_businesses_entity_type_check
  check (entity_type in ('company', 'partnership', 'sole-trader', 'unregistered')); -- businesses only
alter table public.pf_businesses add column if not exists register text not null default 'not-checked';
alter table public.pf_businesses drop constraint if exists pf_businesses_register_check;
alter table public.pf_businesses add constraint pf_businesses_register_check check (register in ('registered', 'not-found', 'not-checked'));
alter table public.pf_businesses add column if not exists size text;
alter table public.pf_businesses drop constraint if exists pf_businesses_size_check;
alter table public.pf_businesses add constraint pf_businesses_size_check check (size is null or size in ('micro', 'small', 'not-known'));

alter table public.pf_facts add constraint pf_facts_kind_check
  check (kind in ('name', 'sector', 'services', 'town', 'website', 'business-phone', 'business-email', 'description',
                  'opening-hours', 'registered-office', 'company-status', 'business-address', 'rating'));

alter table public.pf_run_log add column if not exists credits_by_source jsonb;

create or replace function public.pf_live_run_finish(p_id bigint, p_result_count integer, p_businesses_scored integer, p_credits_used integer, p_credits_by_source jsonb)
returns void
language sql
security definer
set search_path to 'public'
as $function$
  update public.pf_run_log
     set result_count = greatest(p_result_count, 0),
         businesses_scored = greatest(p_businesses_scored, 0),
         credits_used = case when p_credits_used is null then null else greatest(p_credits_used, 0) end,
         credits_by_source = case when jsonb_typeof(p_credits_by_source) = 'object' then p_credits_by_source else null end,
         finished_at = now()
   where id = p_id and kind = 'live' and finished_at is null;
$function$;

revoke execute on function public.pf_live_run_finish(bigint, integer, integer, integer, jsonb) from public, anon, authenticated;
grant execute on function public.pf_live_run_finish(bigint, integer, integer, integer, jsonb) to service_role;
