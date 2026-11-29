'use client';

import { useMemo, useRef, useState } from 'react';
import { BarChart3, Plus } from 'lucide-react';
import {
  buildPnlChartBuckets,
  computeTradeKpis,
  filterTrades,
  formatSignedCurrency,
  type ChartTimeframe,
} from '@/lib/trading';
import type { TradeDirection, TradeResult } from '@/types/database';
import { useAppContext } from '@/components/AppProvider';
import BrandLogo from '@/components/BrandLogo';
import PnlChart from '@/components/PnlChart';

const TIMEFRAMES: { value: ChartTimeframe; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

export default function DashboardView() {
  const { profile, strategies, trades, openNewTradeModal } = useAppContext();
  const logoAnimRef = useRef<HTMLVideoElement>(null);

  const [timeframe, setTimeframe] = useState<ChartTimeframe>('month');
  const [strategyId, setStrategyId] = useState<string>('ALL');
  const [direction, setDirection] = useState<'ALL' | TradeDirection>('ALL');
  const [result, setResult] = useState<'ALL' | TradeResult>('ALL');
  const [discipline, setDiscipline] = useState<'ALL' | 'FOLLOWED' | 'BROKEN'>(
    'ALL'
  );

  const currency = profile?.default_currency ?? 'USD';

  const filteredTrades = useMemo(
    () =>
      filterTrades(trades, {
        strategyId,
        direction,
        result,
        discipline,
      }),
    [trades, strategyId, direction, result, discipline]
  );

  const chartPoints = useMemo(
    () => buildPnlChartBuckets(filteredTrades, timeframe),
    [filteredTrades, timeframe]
  );

  const periodStats = useMemo(() => {
    const periodNet = chartPoints.reduce((sum, p) => sum + p.netPnl, 0);
    const periodCount = chartPoints.reduce((sum, p) => sum + p.tradeCount, 0);
    const kpis = computeTradeKpis(filteredTrades);
    return {
      periodNet,
      periodCount,
      winRate: kpis.winRate,
    };
  }, [chartPoints, filteredTrades]);

  function handleLogoAnimMetadata() {
    const video = logoAnimRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    const startAt = Math.max(0, video.duration - 5);
    video.currentTime = startAt;
  }

  function handleLogoAnimTimeUpdate() {
    const video = logoAnimRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    const startAt = Math.max(0, video.duration - 5);
    if (video.currentTime >= video.duration - 0.08 || video.currentTime < startAt - 0.5) {
      video.currentTime = startAt;
    }
  }

  return (
    <div className="space-y-8">
      {/* Brand Logo + Last 5s Animated Clip */}
      <div className="flex flex-col items-center justify-center gap-4 pt-1">
        <div className="flex flex-wrap items-center justify-center gap-5 rounded-2xl border border-slate-800 bg-slate-900 px-5 py-3.5 shadow-lg">
          <BrandLogo size="lg" subtitle="DISCIPLINE & P&L TERMINAL" />
          <div className="relative h-16 w-28 overflow-hidden rounded-xl border border-[#E89B2D]/40 bg-[#143635] shadow-inner">
            <video
              ref={logoAnimRef}
              src="/hero-video.mp4"
              autoPlay
              muted
              playsInline
              onLoadedMetadata={handleLogoAnimMetadata}
              onTimeUpdate={handleLogoAnimTimeUpdate}
              aria-label="Track The Trade animated logo"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        {/* Centered Long Log Trade Button */}
        <button
          type="button"
          onClick={openNewTradeModal}
          className="w-full max-w-3xl flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-6 py-4 text-base font-bold tracking-tight text-slate-950 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
        >
          <Plus className="h-5 w-5 stroke-[2.75]" />
          <span>Log Trade</span>
        </button>
      </div>

      {/* Interactive P&L Visualization Card */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-100">
                Profit &amp; Loss Visualization
              </h1>
              <p className="text-xs text-slate-400">
                Interactive P&amp;L across{' '}
                {timeframe === 'day'
                  ? 'today (hourly)'
                  : timeframe === 'week'
                  ? 'the last 7 days'
                  : 'the last 30 days'}
              </p>
            </div>
          </div>

          {/* Day / Week / Month Selector */}
          <div
            role="group"
            aria-label="Chart timeframe"
            className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1 self-start lg:self-auto"
          >
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.value}
                type="button"
                onClick={() => setTimeframe(tf.value)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  timeframe === tf.value
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dropdown Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <select
            aria-label="Filter by strategy"
            value={strategyId}
            onChange={(e) => setStrategyId(e.target.value)}
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Strategies</option>
            {strategies.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by direction"
            value={direction}
            onChange={(e) =>
              setDirection(e.target.value as 'ALL' | TradeDirection)
            }
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Directions</option>
            <option value="Long">Long Only</option>
            <option value="Short">Short Only</option>
          </select>

          <select
            aria-label="Filter by result"
            value={result}
            onChange={(e) => setResult(e.target.value as 'ALL' | TradeResult)}
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Results</option>
            <option value="Win">Win</option>
            <option value="Loss">Loss</option>
            <option value="Breakeven">Breakeven</option>
          </select>

          <select
            aria-label="Filter by discipline"
            value={discipline}
            onChange={(e) =>
              setDiscipline(
                e.target.value as 'ALL' | 'FOLLOWED' | 'BROKEN'
              )
            }
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">All Discipline</option>
            <option value="FOLLOWED">100% Followed</option>
            <option value="BROKEN">Rules Broken</option>
          </select>
        </div>

        {/* Period Summary Strip */}
        <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-800/80 bg-slate-950/70 p-3.5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Period Net P&amp;L
            </p>
            <p
              className={`mt-0.5 font-mono text-base font-bold ${
                periodStats.periodNet > 0
                  ? 'text-emerald-400'
                  : periodStats.periodNet < 0
                  ? 'text-rose-400'
                  : 'text-slate-100'
              }`}
            >
              {formatSignedCurrency(periodStats.periodNet, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Executions
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-slate-100">
              {periodStats.periodCount}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Filtered Win Rate
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-slate-100">
              {periodStats.winRate.toFixed(1)}%
            </p>
          </div>
        </div>

        {/* Interactive Chart */}
        <PnlChart
          points={chartPoints}
          currency={currency}
          emptyMessage="No trades match the selected timeframe and filters."
        />
      </section>
    </div>
  );
}
