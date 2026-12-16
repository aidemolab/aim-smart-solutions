-- Prospect Finder (Stage 3). WRITTEN, NOT APPLIED: Alaa applies it when he says go.
-- Tables for founding-client runs, the businesses suggested, their sourced facts, the owner's
-- review and the owner's own follow-up pipeline, plus a one-run-per-visitor-per-day claim.
--
-- Rules built into the schema:
--   * Row-level security on every table, and no policies: anon and signed-in users can neither
--     read nor write. Only the edge functions (service role) touch these tables. How founding
--     clients sign in is not decided; policies are added then.
--   * Businesses only: entity_type has no "person" value.
--   * A source link on every fact: source_url is required, https only, and never LinkedIn.
--   * No personal details: facts.kind is limited to business details.
--   * The app never sends messages: there is no outbox, message or call table. pf_pipeline only
--     records what the owner did themselves.
--   * Visitors are stored only as a salted SHA-256 hash.

create table if not exists public.pf_clients (
  id          uuid primary key default gen_random_uuid(),
  label       text not null check (length(label) between 1 and 120), -- business name of the founding client
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.pf_runs (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid references public.pf_clients (id) on delete cascade,
  mode          text not null default 'sample' check (mode in ('sample')), -- live modes wait for Alaa's decisions
  region        text not null check (region in ('greater-manchester', 'uk')),
  sector        text not null check (length(sector) between 3 and 80),
  ideal_customer text not null default '' check (length(ideal_customer) <= 300),
  max_results   integer not null check (max_results between 1 and 10),
  include_sole_traders boolean not null default true,
  stage_counts  jsonb not null default '{}'::jsonb,
  dropped       jsonb not null default '[]'::jsonb, -- what the guardrails removed, and why (no personal values)
  created_at    timestamptz not null default now()
);
create index if not exists pf_runs_client_idx on public.pf_runs (client_id, created_at);

create table if not exists public.pf_businesses (
  id           uuid primary key default gen_random_uuid(),
  run_id       uuid not null references public.pf_runs (id) on delete cascade,
  business_key text not null,
  name         text not null check (length(name) between 1 and 200),
  town         text not null default '',
  entity_type  text not null check (entity_type in ('company', 'partnership', 'sole-trader')), -- businesses only
  sole_trader  boolean not null default false,
  score        integer not null check (score between 0 and 100),
  reasons      jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  unique (run_id, business_key),
  check (sole_trader = (entity_type = 'sole-trader'))
);

create table if not exists public.pf_facts (
  id           bigint generated always as identity primary key,
  business_id  uuid not null references public.pf_businesses (id) on delete cascade,
  kind         text not null check (kind in ('name', 'sector', 'services', 'town', 'website', 'business-phone',
                 'business-email', 'description', 'opening-hours', 'registered-office', 'company-status')),
  label        text not null check (length(label) between 1 and 120),
  value        text not null check (length(value) between 1 and 1000),
  source_url   text not null check (source_url ~ '^https://'),
  source_name  text not null default '',
  check (source_url !~* '^https://([a-z0-9-]+\.)*(linkedin\.com|lnkd\.in)(/|$)')
);
create index if not exists pf_facts_business_idx on public.pf_facts (business_id);

create table if not exists public.pf_reviews (
  business_id  uuid primary key references public.pf_businesses (id) on delete cascade,
  decision     text not null check (decision in ('approved', 'rejected')),
  note         text not null default '' check (length(note) <= 500),
  decided_at   timestamptz not null default now()
);

-- The owner's own follow-up. Recorded by the owner; the app never contacts anyone.
create table if not exists public.pf_pipeline (
  business_id  uuid primary key references public.pf_businesses (id) on delete cascade,
  stage        text not null default 'to-contact' check (stage in ('to-contact', 'contacted', 'in-conversation', 'won', 'not-now')),
  note         text not null default '' check (length(note) <= 500),
  updated_at   timestamptz not null default now()
);

create table if not exists public.pf_run_log (
  id           bigint generated always as identity primary key,
  visitor_hash text not null,
  created_at   timestamptz not null default now()
);
create index if not exists pf_run_log_visitor_idx on public.pf_run_log (visitor_hash, created_at);

alter table public.pf_clients enable row level security;
alter table public.pf_runs enable row level security;
alter table public.pf_businesses enable row level security;
alter table public.pf_facts enable row level security;
alter table public.pf_reviews enable row level security;
alter table public.pf_pipeline enable row level security;
alter table public.pf_run_log enable row level security;

revoke all on public.pf_clients from anon, authenticated;
revoke all on public.pf_runs from anon, authenticated;
revoke all on public.pf_businesses from anon, authenticated;
revoke all on public.pf_facts from anon, authenticated;
revoke all on public.pf_reviews from anon, authenticated;
revoke all on public.pf_pipeline from anon, authenticated;
revoke all on public.pf_run_log from anon, authenticated;

-- One run per visitor per day. Returns 'ok' (and records the run), 'visitor' (this visitor
-- already ran in the last 24 hours) or 'invalid'. Locked so two requests cannot both pass.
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
  delete from public.pf_run_log where created_at < now() - interval '7 days';
  if exists (select 1 from public.pf_run_log
             where visitor_hash = p_visitor_hash and created_at > now() - interval '24 hours') then
    return 'visitor';
  end if;
  insert into public.pf_run_log (visitor_hash) values (p_visitor_hash);
  return 'ok';
end
$function$;

revoke execute on function public.pf_run_claim(text) from public, anon, authenticated;
grant execute on function public.pf_run_claim(text) to service_role;
