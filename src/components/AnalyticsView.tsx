'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildTradedDaysData,
  computeAdvancedAnalytics,
  computeTradeKpis,
  filterTrades,
  formatCurrency,
  formatSignedCurrency,
} from '@/lib/trading';
import { useAppContext } from '@/components/AppProvider';
import PnlChart from '@/components/PnlChart';

export default function AnalyticsView() {
  const { profile, strategies, trades } = useAppContext();
  const [strategyFilter, setStrategyFilter] = useState<string>('ALL');

  const currency = profile?.default_currency ?? 'USD';

  const scopedTrades = useMemo(
    () =>
      filterTrades(trades, {
        result: 'ALL',
        strategyId: strategyFilter,
        discipline: 'ALL',
      }),
    [trades, strategyFilter]
  );

  const kpis = useMemo(() => computeTradeKpis(scopedTrades), [scopedTrades]);
  const analytics = useMemo(
    () => computeAdvancedAnalytics(scopedTrades),
    [scopedTrades]
  );
  const last100Days = useMemo(
    () => buildTradedDaysData(scopedTrades, 100),
    [scopedTrades]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F3F5F4]">
            P&amp;L &amp; Strategy Analytics
          </h1>
          <p className="text-sm text-[#A3ADAC] mt-1">
            Evaluate edge, drawdown, instrument breakdown, and how rule adherence impacts profitability.
          </p>
        </div>

        <select
          aria-label="Filter analytics by strategy"
          value={strategyFilter}
          onChange={(e) => setStrategyFilter(e.target.value)}
          className="rounded-xl border border-[#1A4040] bg-[#111A1A] px-3.5 py-2 text-xs font-medium text-[#F3F5F4] focus:border-[#EDCB5C] focus:outline-none self-start sm:self-auto"
        >
          <option value="ALL">All Strategies ({strategies.length})</option>
          {strategies.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#A3ADAC]">
              Total P&amp;L
            </span>
            {kpis.netPnl >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            ) : (
              <TrendingDown className="h-4 w-4 text-rose-400" />
            )}
          </div>
          <p
            className={`mt-2 text-2xl font-bold font-mono tracking-tight ${
              kpis.netPnl > 0
                ? 'text-emerald-400'
                : kpis.netPnl < 0
                ? 'text-rose-400'
                : 'text-[#F3F5F4]'
            }`}
          >
            {formatSignedCurrency(kpis.netPnl, currency)}
          </p>
          <p className="mt-1 text-xs text-[#697776]">
            {kpis.totalTrades} {kpis.totalTrades === 1 ? 'trade' : 'trades'}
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
            {kpis.winRate.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs font-mono text-[#697776]">
            <span className="text-emerald-400">{kpis.winCount}W</span> ·{' '}
            <span className="text-rose-400">{kpis.lossCount}L</span> ·{' '}
            <span>{kpis.breakevenCount}BE</span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#A3ADAC]">
              Profit Factor
            </span>
            <BarChart3 className="h-4 w-4 text-[#EDCB5C]" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tracking-tight text-[#EDCB5C]">
            {analytics.profitFactor !== null
              ? analytics.profitFactor.toFixed(2)
              : '—'}
          </p>
          <p className="mt-1 text-xs text-[#697776]">
            Gross +{formatCurrency(analytics.grossProfit, currency)} / -
            {formatCurrency(analytics.grossLoss, currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-[#A3ADAC]">
              Max Drawdown
            </span>
            <Activity className="h-4 w-4 text-rose-400" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tracking-tight text-rose-400">
            {analytics.maxDrawdown > 0
              ? `-${formatCurrency(analytics.maxDrawdown, currency)}`
              : formatCurrency(0, currency)}
          </p>
          <p className="mt-1 text-xs text-[#697776]">
            Peak-to-trough equity decline
          </p>
        </div>
      </div>

      {/* Secondary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 rounded-2xl border border-[#1A4040]/75 bg-[#0E1415] p-4">
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[#697776] block">
            Expectancy / Trade
          </span>
          <span className="font-mono text-base font-semibold text-[#F3F5F4]">
            {analytics.expectancy !== null
              ? formatSignedCurrency(analytics.expectancy, currency)
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[#697776] block">
            Average Win
          </span>
          <span className="font-mono text-base font-semibold text-emerald-400">
            {analytics.avgWin !== null
              ? formatCurrency(analytics.avgWin, currency)
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[#697776] block">
            Average Loss
          </span>
          <span className="font-mono text-base font-semibold text-rose-400">
            {analytics.avgLoss !== null
              ? `-${formatCurrency(analytics.avgLoss, currency)}`
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[11px] uppercase tracking-wider text-[#697776] block">
            Mean Rule Adherence
          </span>
          <span className="font-mono text-base font-semibold text-[#EDCB5C]">
            {kpis.avgAdherence.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Equity Curve */}
      <section className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#F3F5F4]">
            100-Day Equity Curve &amp; Daily P&amp;L
          </h2>
          <p className="text-xs text-[#A3ADAC]">
            Cumulative net P&amp;L trajectory and daily execution results.
          </p>
        </div>
        <PnlChart
          points={last100Days}
          currency={currency}
          emptyMessage="Log trades to populate your equity curve."
        />
      </section>

      {/* Adherent vs Non-Adherent Comparison & Most Violated Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#EDCB5C]" />
            <h2 className="text-base font-semibold text-[#F3F5F4]">
              Adherent vs Non-Adherent Trades
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
              <span className="text-xs font-mono uppercase text-emerald-400 font-semibold">
                100% Adherent ({analytics.adherenceComparison.adherentCount})
              </span>
              <p className="text-xl font-bold font-mono text-[#F3F5F4]">
                {formatSignedCurrency(
                  analytics.adherenceComparison.adherentNetPnl,
                  currency
                )}
              </p>
              <div className="text-xs text-[#A3ADAC] space-y-0.5 font-mono">
                <p>
                  Win Rate:{' '}
                  {analytics.adherenceComparison.adherentWinRate !== null
                    ? `${analytics.adherenceComparison.adherentWinRate.toFixed(1)}%`
                    : '—'}
                </p>
                <p>
                  Avg P&amp;L:{' '}
                  {analytics.adherenceComparison.adherentAvgPnl !== null
                    ? formatSignedCurrency(
                        analytics.adherenceComparison.adherentAvgPnl,
                        currency
                      )
                    : '—'}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-2">
              <span className="text-xs font-mono uppercase text-rose-400 font-semibold">
                Rules Broken ({analytics.adherenceComparison.nonAdherentCount})
              </span>
              <p className="text-xl font-bold font-mono text-[#F3F5F4]">
                {formatSignedCurrency(
                  analytics.adherenceComparison.nonAdherentNetPnl,
                  currency
                )}
              </p>
              <div className="text-xs text-[#A3ADAC] space-y-0.5 font-mono">
                <p>
                  Win Rate:{' '}
                  {analytics.adherenceComparison.nonAdherentWinRate !== null
                    ? `${analytics.adherenceComparison.nonAdherentWinRate.toFixed(1)}%`
                    : '—'}
                </p>
                <p>
                  Avg P&amp;L:{' '}
                  {analytics.adherenceComparison.nonAdherentAvgPnl !== null
                    ? formatSignedCurrency(
                        analytics.adherenceComparison.nonAdherentAvgPnl,
                        currency
                      )
                    : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-rose-400" />
            <h2 className="text-base font-semibold text-[#F3F5F4]">
              Most Frequently Violated Rules
            </h2>
          </div>

          {analytics.mostViolatedRules.length === 0 ? (
            <p className="text-xs text-[#697776] py-6 text-center">
              No rule violations recorded in this scope.
            </p>
          ) : (
            <div className="space-y-2">
              {analytics.mostViolatedRules.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/5 px-3.5 py-2.5 text-xs"
                >
                  <span className="text-[#F3F5F4] truncate">{item.label}</span>
                  <span className="shrink-0 rounded-md bg-rose-500/15 px-2 py-0.5 font-mono font-semibold text-rose-300">
                    {item.count}x
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Strategy & Instrument Performance Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] overflow-hidden">
          <div className="border-b border-[#1A4040]/70 px-5 py-4">
            <h2 className="text-base font-semibold text-[#F3F5F4]">
              Strategy Performance
            </h2>
          </div>
          {analytics.strategyPerformance.length === 0 ? (
            <p className="p-6 text-xs text-[#697776] text-center">
              No strategy data yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1A4040]/60 bg-[#0E1415] uppercase tracking-wider text-[#697776]">
                    <th className="py-2.5 px-4">Strategy</th>
                    <th className="py-2.5 px-3 text-right">Trades</th>
                    <th className="py-2.5 px-3 text-right">Win %</th>
                    <th className="py-2.5 px-3 text-right">Adh.</th>
                    <th className="py-2.5 px-4 text-right">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A4040]/50">
                  {analytics.strategyPerformance.map((row) => (
                    <tr key={row.key} className="hover:bg-[#172222]/50">
                      <td className="py-2.5 px-4 font-medium text-[#F3F5F4] max-w-[180px] truncate">
                        {row.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#A3ADAC]">
                        {row.trades}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#F3F5F4]">
                        {row.winRate.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#EDCB5C]">
                        {row.avgAdherence.toFixed(0)}%
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-semibold ${
                          row.netPnl > 0
                            ? 'text-emerald-400'
                            : row.netPnl < 0
                            ? 'text-rose-400'
                            : 'text-[#A3ADAC]'
                        }`}
                      >
                        {formatSignedCurrency(row.netPnl, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] overflow-hidden">
          <div className="border-b border-[#1A4040]/70 px-5 py-4">
            <h2 className="text-base font-semibold text-[#F3F5F4]">
              Instrument Performance
            </h2>
          </div>
          {analytics.instrumentPerformance.length === 0 ? (
            <p className="p-6 text-xs text-[#697776] text-center">
              No instrument data yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1A4040]/60 bg-[#0E1415] uppercase tracking-wider text-[#697776]">
                    <th className="py-2.5 px-4">Symbol</th>
                    <th className="py-2.5 px-3 text-right">Trades</th>
                    <th className="py-2.5 px-3 text-right">Win %</th>
                    <th className="py-2.5 px-3 text-right">Adh.</th>
                    <th className="py-2.5 px-4 text-right">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A4040]/50">
                  {analytics.instrumentPerformance.map((row) => (
                    <tr key={row.key} className="hover:bg-[#172222]/50">
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#F3F5F4]">
                        {row.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#A3ADAC]">
                        {row.trades}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#F3F5F4]">
                        {row.winRate.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#EDCB5C]">
                        {row.avgAdherence.toFixed(0)}%
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono font-semibold ${
                          row.netPnl > 0
                            ? 'text-emerald-400'
                            : row.netPnl < 0
                            ? 'text-rose-400'
                            : 'text-[#A3ADAC]'
                        }`}
                      >
                        {formatSignedCurrency(row.netPnl, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
