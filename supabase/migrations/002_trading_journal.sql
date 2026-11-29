-- 002_trading_journal.sql
-- Internal Application Database: Strategies & Trades with Row-Level Security

grant usage on schema public to anon, authenticated;

-- 1. Strategies table
create table if not exists public.strategies (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  name text not null,
  description text,
  rules jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

grant select, insert, update, delete on public.strategies to authenticated;

create index if not exists idx_strategies_user_id on public.strategies(user_id);

alter table public.strategies enable row level security;

drop policy if exists "Users can view own strategies" on public.strategies;
create policy "Users can view own strategies"
  on public.strategies for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own strategies" on public.strategies;
create policy "Users can insert own strategies"
  on public.strategies for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own strategies" on public.strategies;
create policy "Users can update own strategies"
  on public.strategies for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own strategies" on public.strategies;
create policy "Users can delete own strategies"
  on public.strategies for delete
  using (auth.uid() = user_id);

-- 2. Trades table
create table if not exists public.trades (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  strategy_id uuid references public.strategies(id) on delete set null,
  strategy_name_snapshot text not null,
  symbol text not null,
  direction text not null check (direction in ('Long', 'Short')),
  entry_price numeric not null,
  exit_price numeric not null,
  position_size numeric not null,
  pnl_amount numeric not null,
  result text not null check (result in ('Win', 'Loss', 'Breakeven')),
  rule_audit jsonb not null default '[]'::jsonb,
  adherence_score numeric(5,2) not null default 100,
  notes text,
  traded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_trades_user_traded_at on public.trades(user_id, traded_at desc);
create index if not exists idx_trades_strategy_id on public.trades(strategy_id);

grant select, insert, update, delete on public.trades to authenticated;

alter table public.trades enable row level security;

drop policy if exists "Users can view own trades" on public.trades;
create policy "Users can view own trades"
  on public.trades for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own trades" on public.trades;
create policy "Users can insert own trades"
  on public.trades for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own trades" on public.trades;
create policy "Users can update own trades"
  on public.trades for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own trades" on public.trades;
create policy "Users can delete own trades"
  on public.trades for delete
  using (auth.uid() = user_id);
