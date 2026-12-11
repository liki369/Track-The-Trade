'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Layers,
  Plus,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildPnlChartBuckets,
  computeTradeKpis,
  filterTrades,
  formatSignedCurrency,
  type ChartTimeframe,
} from '@/lib/trading';
import { getStrategySummary } from '@/lib/strategyAdapter';
import type { TradeDirection, TradeResult } from '@/types/database';
import { useAppContext } from '@/components/AppProvider';
import PnlChart from '@/components/PnlChart';

const TIMEFRAMES: { value: ChartTimeframe; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

export default function DashboardView() {
  const { profile, strategies, trades, openNewTradeModal } = useAppContext();

  const [timeframe, setTimeframe] = useState<ChartTimeframe>('month');
  const [strategyId, setStrategyId] = useState<string>('ALL');
  const [direction, setDirection] = useState<'ALL' | TradeDirection>('ALL');
  const [result, setResult] = useState<'ALL' | TradeResult>('ALL');
  const [discipline, setDiscipline] = useState<'ALL' | 'FOLLOWED' | 'BROKEN'>(
    'ALL'
  );

  const currency = profile?.default_currency ?? 'USD';

  const overallKpis = useMemo(() => computeTradeKpis(trades), [trades]);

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

  const recentTrades = useMemo(() => trades.slice(0, 5), [trades]);

  const activeStrategies = useMemo(
    () =>
      strategies
        .filter((s) => s.is_active)
        .slice(0, 4)
        .map((s) => ({ strategy: s, summary: getStrategySummary(s) })),
    [strategies]
  );

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F3F5F4]">
            Trading Desk
          </h1>
          <p className="text-sm text-[#A3ADAC] mt-0.5">
            Performance overview, strategy discipline, and execution flow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/strategies?new=1"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1A4040] bg-[#111A1A] hover:border-[#EDCB5C]/50 px-3.5 py-2 text-xs font-semibold text-[#F3F5F4] transition"
          >
            <Layers className="h-3.5 w-3.5 text-[#EDCB5C]" />
            New Strategy
          </Link>
          <button
            type="button"
            onClick={openNewTradeModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] px-4 py-2 text-xs font-semibold text-[#090D0E] transition cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Log Trade
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#A3ADAC]">
              Net P&amp;L ({currency})
            </span>
            {overallKpis.netPnl >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            ) : (
              <TrendingDown className="h-4 w-4 text-rose-400" />
            )}
          </div>
          <p
            className={`mt-2 text-2xl font-bold font-mono tracking-tight ${
              overallKpis.netPnl > 0
                ? 'text-emerald-400'
                : overallKpis.netPnl < 0
                ? 'text-rose-400'
                : 'text-[#F3F5F4]'
            }`}
          >
            {formatSignedCurrency(overallKpis.netPnl, currency)}
          </p>
          <p className="mt-1 text-xs text-[#697776]">
            {overallKpis.totalTrades}{' '}
            {overallKpis.totalTrades === 1 ? 'execution' : 'executions'} logged
          </p>
        </div>

        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#A3ADAC]">
              Win Rate
            </span>
            <Target className="h-4 w-4 text-[#EDCB5C]" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tracking-tight text-[#F3F5F4]">
            {overallKpis.winRate.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs font-mono text-[#697776]">
            <span className="text-emerald-400">{overallKpis.winCount}W</span> ·{' '}
            <span className="text-rose-400">{overallKpis.lossCount}L</span> ·{' '}
            <span>{overallKpis.breakevenCount}BE</span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#A3ADAC]">
              Avg Adherence
            </span>
            <ShieldCheck className="h-4 w-4 text-[#EDCB5C]" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tracking-tight text-[#EDCB5C]">
            {overallKpis.avgAdherence.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-[#697776]">
            Checklist rule compliance
          </p>
        </div>

        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#A3ADAC]">
              Disciplined Win Rate
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tracking-tight text-emerald-400">
            {overallKpis.disciplinedWinRate !== null
              ? `${overallKpis.disciplinedWinRate.toFixed(1)}%`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-[#697776]">
            On {overallKpis.disciplinedTradesCount} 100%-adherent trades
          </p>
        </div>
      </div>

      {/* Interactive P&L Visualization Card */}
      <section className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1A4040] bg-[#172222] text-[#EDCB5C]">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight text-[#F3F5F4]">
                Profit &amp; Loss Visualization
              </h2>
              <p className="text-xs text-[#A3ADAC]">
                Interactive P&amp;L across{' '}
                {timeframe === 'day'
                  ? 'today (hourly)'
                  : timeframe === 'week'
                  ? 'the last 7 days'
                  : 'the last 30 days'}
              </p>
            </div>
          </div>

          <div
            role="group"
            aria-label="Chart timeframe"
            className="inline-flex rounded-xl border border-[#1A4040] bg-[#090D0E] p-1 self-start lg:self-auto"
          >
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.value}
                type="button"
                onClick={() => setTimeframe(tf.value)}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  timeframe === tf.value
                    ? 'bg-[#EDCB5C] text-[#090D0E]'
                    : 'text-[#A3ADAC] hover:text-[#F3F5F4]'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dropdown Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filter by strategy"
            value={strategyId}
            onChange={(e) => setStrategyId(e.target.value)}
            className="rounded-xl bg-[#090D0E] border border-[#1A4040] px-3 py-2 text-xs font-medium text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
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
            className="rounded-xl bg-[#090D0E] border border-[#1A4040] px-3 py-2 text-xs font-medium text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
          >
            <option value="ALL">All Directions</option>
            <option value="Long">Long Only</option>
            <option value="Short">Short Only</option>
          </select>

          <select
            aria-label="Filter by result"
            value={result}
            onChange={(e) => setResult(e.target.value as 'ALL' | TradeResult)}
            className="rounded-xl bg-[#090D0E] border border-[#1A4040] px-3 py-2 text-xs font-medium text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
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
              setDiscipline(e.target.value as 'ALL' | 'FOLLOWED' | 'BROKEN')
            }
            className="rounded-xl bg-[#090D0E] border border-[#1A4040] px-3 py-2 text-xs font-medium text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
          >
            <option value="ALL">All Discipline</option>
            <option value="FOLLOWED">100% Followed</option>
            <option value="BROKEN">Rules Broken</option>
          </select>
        </div>

        {/* Period Summary Strip */}
        <div className="grid grid-cols-3 gap-3 rounded-xl border border-[#1A4040]/60 bg-[#0E1415] p-3.5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#697776]">
              Period Net P&amp;L
            </p>
            <p
              className={`mt-0.5 font-mono text-base font-bold ${
                periodStats.periodNet > 0
                  ? 'text-emerald-400'
                  : periodStats.periodNet < 0
                  ? 'text-rose-400'
                  : 'text-[#F3F5F4]'
              }`}
            >
              {formatSignedCurrency(periodStats.periodNet, currency)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#697776]">
              Executions
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-[#F3F5F4]">
              {periodStats.periodCount}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#697776]">
              Filtered Win Rate
            </p>
            <p className="mt-0.5 font-mono text-base font-bold text-[#F3F5F4]">
              {periodStats.winRate.toFixed(1)}%
            </p>
          </div>
        </div>

        <PnlChart
          points={chartPoints}
          currency={currency}
          emptyMessage="No trades match the selected timeframe and filters."
        />
      </section>

      {/* Bottom Grid: Recent Trades & Active Strategies */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F3F5F4]">
              Recent Executions
            </h2>
            <Link
              href="/trades"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#EDCB5C] hover:text-[#F29F05]"
            >
              View Journal
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentTrades.length === 0 ? (
            <p className="text-xs text-[#697776] py-6 text-center">
              No trades logged yet. Click &ldquo;Log Trade&rdquo; to record your first execution.
            </p>
          ) : (
            <div className="space-y-2">
              {recentTrades.map((t) => {
                const pnl = Number(t.pnl_amount);
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#1A4040]/60 bg-[#0E1415] px-4 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono font-bold text-[#F3F5F4]">
                        {t.symbol}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                          t.direction === 'Long'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-rose-500/10 text-rose-400'
                        }`}
                      >
                        {t.direction}
                      </span>
                      <span className="text-[#A3ADAC] truncate">
                        {t.strategy_name_snapshot}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono">
                      <span className="text-[#EDCB5C]">
                        {Number(t.adherence_score).toFixed(0)}%
                      </span>
                      <span
                        className={`font-semibold ${
                          pnl > 0
                            ? 'text-emerald-400'
                            : pnl < 0
                            ? 'text-rose-400'
                            : 'text-[#A3ADAC]'
                        }`}
                      >
                        {formatSignedCurrency(pnl, currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#F3F5F4]">
              Active Strategies
            </h2>
            <Link
              href="/strategies"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#EDCB5C] hover:text-[#F29F05]"
            >
              Library
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {activeStrategies.length === 0 ? (
            <p className="text-xs text-[#697776] py-6 text-center">
              No active strategies. Create or activate a strategy in the Strategy Library.
            </p>
          ) : (
            <div className="space-y-2">
              {activeStrategies.map(({ strategy, summary }) => (
                <Link
                  key={strategy.id}
                  href={`/strategies/${strategy.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#1A4040]/60 bg-[#0E1415] hover:border-[#EDCB5C]/50 px-4 py-2.5 text-xs transition"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#F3F5F4] truncate">
                      {strategy.name}
                    </p>
                    <p className="text-[11px] font-mono text-[#697776]">
                      {summary.instrument} · {summary.session}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[#EDCB5C]">
                    {summary.ruleCount} rules
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
