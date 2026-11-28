import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  fetchProfile,
  fetchStrategies,
  fetchTrades,
} from '@/lib/db/journal';
import AppProvider from '@/components/AppProvider';
import type { Profile, Strategy, Trade } from '@/types/journal';

export const dynamic = 'force-dynamic';

const DEMO_PROFILE: Profile = {
  id: 'demo-user',
  display_name: 'Demo Trader',
  default_currency: 'USD',
  avatar_url: null,
};

const DEMO_STRATEGIES: Strategy[] = [
  {
    id: 'demo-strat-1',
    user_id: 'demo-user',
    name: 'London Pullback Setup',
    description: '1H liquidity sweep followed by M15 structure shift and zone retest.',
    is_active: true,
    rules: [
      { id: 'r1', label: 'Wait for 1H critical zone retest' },
      { id: 'r2', label: 'Hard stop-loss placed before entry' },
      { id: 'r3', label: 'No FOMO entry — wait for candle close' },
    ],
  },
  {
    id: 'demo-strat-2',
    user_id: 'demo-user',
    name: 'NY Open Breakout',
    description: 'Opening range breakout with volume confirmation.',
    is_active: true,
    rules: [
      { id: 'r4', label: 'Mark pre-market high and low' },
      { id: 'r5', label: 'Risk <= 1% of account equity' },
    ],
  },
];

const DEMO_TRADES: Trade[] = [
  {
    id: 'demo-trade-0',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-1',
    strategy_name_snapshot: 'London Pullback Setup',
    symbol: 'XAUUSD',
    direction: 'Long',
    entry_price: 2340.0,
    exit_price: 2354.0,
    position_size: 15,
    pnl_amount: 210,
    result: 'Win',
    rule_audit: [
      { id: 'r1', label: 'Wait for 1H critical zone retest', followed: true },
      { id: 'r2', label: 'Hard stop-loss placed before entry', followed: true },
      { id: 'r3', label: 'No FOMO entry — wait for candle close', followed: true },
    ],
    adherence_score: 100,
    notes: 'Morning London pullback hit 1.8R target.',
    traded_at: '2026-11-28T09:30:00.000Z',
  },
  {
    id: 'demo-trade-0b',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-2',
    strategy_name_snapshot: 'NY Open Breakout',
    symbol: 'NAS100',
    direction: 'Short',
    entry_price: 20510,
    exit_price: 20545,
    position_size: 2,
    pnl_amount: -70,
    result: 'Loss',
    rule_audit: [
      { id: 'r4', label: 'Mark pre-market high and low', followed: true },
      { id: 'r5', label: 'Risk <= 1% of account equity', followed: false },
    ],
    adherence_score: 50,
    notes: 'Oversized on NY open reversal.',
    traded_at: '2026-11-28T14:45:00.000Z',
  },
  {
    id: 'demo-trade-1',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-1',
    strategy_name_snapshot: 'London Pullback Setup',
    symbol: 'XAUUSD',
    direction: 'Long',
    entry_price: 2330.5,
    exit_price: 2351.5,
    position_size: 20,
    pnl_amount: 420,
    result: 'Win',
    rule_audit: [
      { id: 'r1', label: 'Wait for 1H critical zone retest', followed: true },
      { id: 'r2', label: 'Hard stop-loss placed before entry', followed: true },
      { id: 'r3', label: 'No FOMO entry — wait for candle close', followed: true },
    ],
    adherence_score: 100,
    notes: 'Clean retest on London open; held to 2R target.',
    traded_at: '2026-11-27T10:42:00.000Z',
  },
  {
    id: 'demo-trade-2',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-1',
    strategy_name_snapshot: 'London Pullback Setup',
    symbol: 'NIFTY',
    direction: 'Short',
    entry_price: 24180,
    exit_price: 24235,
    position_size: 2,
    pnl_amount: -110,
    result: 'Loss',
    rule_audit: [
      { id: 'r1', label: 'Wait for 1H critical zone retest', followed: false },
      { id: 'r2', label: 'Hard stop-loss placed before entry', followed: true },
      { id: 'r3', label: 'No FOMO entry — wait for candle close', followed: false },
    ],
    adherence_score: 33.33,
    notes: 'Entered early before candle close and got stopped out.',
    traded_at: '2026-11-26T09:15:00.000Z',
  },
  {
    id: 'demo-trade-3',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-2',
    strategy_name_snapshot: 'NY Open Breakout',
    symbol: 'NAS100',
    direction: 'Long',
    entry_price: 20410,
    exit_price: 20545,
    position_size: 2,
    pnl_amount: 270,
    result: 'Win',
    rule_audit: [
      { id: 'r4', label: 'Mark pre-market high and low', followed: true },
      { id: 'r5', label: 'Risk <= 1% of account equity', followed: true },
    ],
    adherence_score: 100,
    notes: 'Followed opening range plan cleanly.',
    traded_at: '2026-11-25T14:35:00.000Z',
  },
  {
    id: 'demo-trade-4',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-1',
    strategy_name_snapshot: 'London Pullback Setup',
    symbol: 'EURUSD',
    direction: 'Long',
    entry_price: 1.084,
    exit_price: 1.089,
    position_size: 30000,
    pnl_amount: 150,
    result: 'Win',
    rule_audit: [
      { id: 'r1', label: 'Wait for 1H critical zone retest', followed: true },
      { id: 'r2', label: 'Hard stop-loss placed before entry', followed: true },
      { id: 'r3', label: 'No FOMO entry — wait for candle close', followed: true },
    ],
    adherence_score: 100,
    notes: 'Disciplined London continuation.',
    traded_at: '2026-11-20T08:40:00.000Z',
  },
  {
    id: 'demo-trade-5',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-2',
    strategy_name_snapshot: 'NY Open Breakout',
    symbol: 'XAUUSD',
    direction: 'Short',
    entry_price: 2365,
    exit_price: 2378,
    position_size: 10,
    pnl_amount: -130,
    result: 'Loss',
    rule_audit: [
      { id: 'r4', label: 'Mark pre-market high and low', followed: false },
      { id: 'r5', label: 'Risk <= 1% of account equity', followed: true },
    ],
    adherence_score: 50,
    notes: 'Faded strong trend without level confirmation.',
    traded_at: '2026-11-14T15:10:00.000Z',
  },
  {
    id: 'demo-trade-6',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-1',
    strategy_name_snapshot: 'London Pullback Setup',
    symbol: 'XAUUSD',
    direction: 'Long',
    entry_price: 2310,
    exit_price: 2342,
    position_size: 10,
    pnl_amount: 320,
    result: 'Win',
    rule_audit: [
      { id: 'r1', label: 'Wait for 1H critical zone retest', followed: true },
      { id: 'r2', label: 'Hard stop-loss placed before entry', followed: true },
      { id: 'r3', label: 'No FOMO entry — wait for candle close', followed: true },
    ],
    adherence_score: 100,
    notes: 'Textbook 1H zone bounce.',
    traded_at: '2026-11-05T10:15:00.000Z',
  },
  {
    id: 'demo-trade-7',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-2',
    strategy_name_snapshot: 'NY Open Breakout',
    symbol: 'NAS100',
    direction: 'Long',
    entry_price: 20100,
    exit_price: 20290,
    position_size: 2,
    pnl_amount: 380,
    result: 'Win',
    rule_audit: [
      { id: 'r4', label: 'Mark pre-market high and low', followed: true },
      { id: 'r5', label: 'Risk <= 1% of account equity', followed: true },
    ],
    adherence_score: 100,
    notes: 'Strong momentum breakout.',
    traded_at: '2026-10-22T14:50:00.000Z',
  },
  {
    id: 'demo-trade-8',
    user_id: 'demo-user',
    strategy_id: 'demo-strat-1',
    strategy_name_snapshot: 'London Pullback Setup',
    symbol: 'NIFTY',
    direction: 'Long',
    entry_price: 24050,
    exit_price: 23980,
    position_size: 2,
    pnl_amount: -140,
    result: 'Loss',
    rule_audit: [
      { id: 'r1', label: 'Wait for 1H critical zone retest', followed: false },
      { id: 'r2', label: 'Hard stop-loss placed before entry', followed: true },
      { id: 'r3', label: 'No FOMO entry — wait for candle close', followed: false },
    ],
    adherence_score: 33.33,
    notes: 'Chased opening spike.',
    traded_at: '2026-10-08T09:25:00.000Z',
  },
];

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const hasSupabaseEnv = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  if (!hasSupabaseEnv) {
    return (
      <AppProvider
        userId={DEMO_PROFILE.id}
        userEmail="demo@ruleedge.local"
        initialProfile={DEMO_PROFILE}
        initialStrategies={DEMO_STRATEGIES}
        initialTrades={DEMO_TRADES}
      >
        {children}
      </AppProvider>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [fetchedProfile, initialStrategies, initialTrades] = await Promise.all([
    fetchProfile(supabase, user.id).catch(() => null),
    fetchStrategies(supabase, user.id).catch(() => [] as Strategy[]),
    fetchTrades(supabase, user.id).catch(() => [] as Trade[]),
  ]);

  const fallbackProfile: Profile = {
    id: user.id,
    display_name:
      (user.user_metadata?.display_name as string | undefined) ??
      user.email?.split('@')[0] ??
      'Trader',
    default_currency: 'USD',
    avatar_url: null,
  };

  const initialProfile = fetchedProfile ?? fallbackProfile;

  return (
    <AppProvider
      userId={user.id}
      userEmail={user.email ?? null}
      initialProfile={initialProfile}
      initialStrategies={initialStrategies}
      initialTrades={initialTrades}
    >
      {children}
    </AppProvider>
  );
}
