-- Separate macro economic data feed & upcoming alerts schema.
-- Isolated from user trading journal tables (profiles, strategies, trades).
-- Outdated rows (expires_at < now()) are automatically removable via purge_expired_macro_data().

create table if not exists public.macro_snapshots (
  symbol text primary key,
  name text not null,
  category text not null check (category in ('rates', 'volatility', 'fx', 'commodities', 'indices')),
  price numeric not null,
  previous_close numeric,
  change_pct numeric,
  currency text not null default 'USD',
  source text not null default 'yfinance (Yahoo Finance)',
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create index if not exists macro_snapshots_expires_at_idx
  on public.macro_snapshots (expires_at);

create table if not exists public.macro_events (
  id text primary key,
  symbol text,
  title text not null,
  category text not null check (category in ('rates', 'inflation', 'employment', 'commodities', 'volatility', 'fx', 'indices', 'news')),
  impact text not null default 'medium' check (impact in ('high', 'medium', 'low')),
  summary text,
  source text not null default 'yfinance (Yahoo Finance)',
  source_url text,
  actual_value text,
  previous_value text,
  forecast_value text,
  is_alert boolean not null default false,
  event_at timestamptz not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists macro_events_event_at_idx
  on public.macro_events (event_at desc);

create index if not exists macro_events_expires_at_idx
  on public.macro_events (expires_at);

create index if not exists macro_events_category_impact_idx
  on public.macro_events (category, impact);

alter table public.macro_snapshots enable row level security;
alter table public.macro_events enable row level security;

drop policy if exists "Authenticated users can read active macro snapshots" on public.macro_snapshots;
create policy "Authenticated users can read active macro snapshots"
  on public.macro_snapshots
  for select
  to authenticated
  using (expires_at >= now());

drop policy if exists "Authenticated users can read active macro events" on public.macro_events;
create policy "Authenticated users can read active macro events"
  on public.macro_events
  for select
  to authenticated
  using (expires_at >= now());

-- Cleanup function to delete outdated macro feed items and expired alerts.
create or replace function public.purge_expired_macro_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_events integer := 0;
  deleted_snapshots integer := 0;
begin
  delete from public.macro_events where expires_at < now();
  get diagnostics deleted_events = row_count;

  delete from public.macro_snapshots where expires_at < now();
  get diagnostics deleted_snapshots = row_count;

  return jsonb_build_object(
    'deleted_events', deleted_events,
    'deleted_snapshots', deleted_snapshots,
    'purged_at', now()
  );
end;
$$;

grant select on public.macro_snapshots to authenticated;
grant select on public.macro_events to authenticated;
grant execute on function public.purge_expired_macro_data() to service_role;
