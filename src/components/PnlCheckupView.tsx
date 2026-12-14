'use client';

import { Fragment, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  Filter,
  Plus,
  ShieldCheck,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { deleteTrade } from '@/lib/db/journal';
import { exportTradesToExcel } from '@/lib/exportTrades';
import { getNodeMeta } from '@/lib/strategyNodes';
import {
  buildTradedDaysData,
  computeTradeKpis,
  filterTrades,
  formatSignedCurrency,
  type TradeFilterOptions,
} from '@/lib/trading';
import type { StrategyNodeKind, Trade, TradeResult } from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';
import PnlChart from '@/components/PnlChart';

interface PnlCheckupViewProps {
  title: string;
  subtitle: string;
}

export default function PnlCheckupView({
  title,
  subtitle,
}: PnlCheckupViewProps) {
  const {
    userId,
    profile,
    strategies,
    trades,
    setTrades,
    openNewTradeModal,
    openEditTradeModal,
  } = useAppContext();

  const [filters, setFilters] = useState<TradeFilterOptions>({
    result: 'ALL',
    strategyId: 'ALL',
    discipline: 'ALL',
    search: '',
  });
  const [expandedTradeIds, setExpandedTradeIds] = useState<Record<string, boolean>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currency = profile?.default_currency ?? 'USD';

  const kpis = useMemo(() => computeTradeKpis(trades), [trades]);

  const filteredTrades = useMemo(
    () => filterTrades(trades, filters),
    [trades, filters]
  );

  const last100Days = useMemo(
    () => buildTradedDaysData(filteredTrades, 100),
    [filteredTrades]
  );

  const dayBoxSummary = useMemo(() => {
    let profitDays = 0;
    let lossDays = 0;
    for (const day of last100Days) {
      if (day.status === 'profit') profitDays += 1;
      else if (day.status === 'loss') lossDays += 1;
    }
    return { profitDays, lossDays };
  }, [last100Days]);

  const violatedRuleStats = useMemo(() => {
    const counts = new Map<
      string,
      { label: string; kind?: StrategyNodeKind; count: number }
    >();
    for (const trade of filteredTrades) {
      for (const rule of trade.rule_audit ?? []) {
        if (!rule.followed && rule.status !== 'na') {
          const key = `${rule.kind ?? 'rule'}::${rule.label}`;
          const existing = counts.get(key) ?? {
            label: rule.label,
            kind: rule.kind,
            count: 0,
          };
          existing.count += 1;
          counts.set(key, existing);
        }
      }
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [filteredTrades]);

  function toggleExpand(tradeId: string) {
    setExpandedTradeIds((prev) => ({
      ...prev,
      [tradeId]: !prev[tradeId],
    }));
  }

  async function handleDeleteTrade(trade: Trade) {
    if (
      !window.confirm(
        `Delete ${trade.symbol} (${trade.direction}) trade from ${new Date(
          trade.traded_at
        ).toLocaleDateString()}?`
      )
    ) {
      return;
    }

    setDeletingId(trade.id);
    setError(null);
    try {
      const supabase = createClient();
      await deleteTrade(supabase, userId, trade.id);

      setTrades((prev) => prev.filter((t) => t.id !== trade.id));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete trade.'
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">
            {title}
          </h1>
          <p className="text-sm text-slate-400 mt-1">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={openNewTradeModal}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Log Trade
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Net P&L */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Net P&amp;L ({currency})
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
                : 'text-slate-100'
            }`}
          >
            {formatSignedCurrency(kpis.netPnl, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {kpis.totalTrades}{' '}
            {kpis.totalTrades === 1 ? 'execution' : 'executions'}
          </p>
        </div>

        {/* Overall Win Rate */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Overall Win Rate
            </span>
            <Target className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tracking-tight text-slate-100">
            {kpis.winRate.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono">
            <span className="text-emerald-400">{kpis.winCount}W</span> ·{' '}
            <span className="text-rose-400">{kpis.lossCount}L</span> ·{' '}
            <span className="text-slate-400">{kpis.breakevenCount}BE</span>
          </p>
        </div>

        {/* Average Rule Adherence */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Avg Rule Adherence
            </span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <p
            className={`mt-2 text-2xl font-bold font-mono tracking-tight ${
              kpis.avgAdherence >= 85
                ? 'text-emerald-400'
                : kpis.avgAdherence >= 60
                ? 'text-amber-300'
                : 'text-rose-400'
            }`}
          >
            {kpis.avgAdherence.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Mean checklist compliance
          </p>
        </div>

        {/* Disciplined Win Rate */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Disciplined Win Rate
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tracking-tight text-emerald-400">
            {kpis.disciplinedWinRate !== null
              ? `${kpis.disciplinedWinRate.toFixed(1)}%`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            On {kpis.disciplinedTradesCount}{' '}
            {kpis.disciplinedTradesCount === 1 ? 'trade' : 'trades'} with 100%
            adherence
          </p>
        </div>
      </div>

      {/* Violated Rule Nodes Analytics Summary */}
      {violatedRuleStats.length > 0 && (
        <div className="rounded-2xl border border-rose-500/25 bg-slate-900 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <XCircle className="h-4 w-4 text-rose-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Most Violated Rule Nodes
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Across {filteredTrades.length} filtered{' '}
              {filteredTrades.length === 1 ? 'trade' : 'trades'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {violatedRuleStats.map((item, idx) => {
              const meta = item.kind ? getNodeMeta(item.kind) : null;
              return (
                <div
                  key={`${item.label}-${idx}`}
                  className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/20 bg-rose-500/5 px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    {meta && (
                      <span
                        className={`inline-flex rounded border px-1.5 py-0.5 text-[9px] font-bold font-mono uppercase ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                    )}
                    <p className="text-slate-200 whitespace-pre-wrap break-words">
                      {item.label}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-300">
                    {item.count}x
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Last 100 Days Visualization Chart & Profit/Loss Day Boxes Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Last 100 Days P&amp;L Curve
              </h2>
              <p className="text-xs text-slate-400">
                Daily net P&amp;L bars and cumulative curve across traded days (no-trade days skipped)
              </p>
            </div>
          </div>

          <PnlChart
            points={last100Days}
            currency={currency}
            emptyMessage="No traded days match the current filters."
          />
        </div>

        <div className="xl:col-span-5 rounded-2xl border border-slate-800 bg-slate-900 p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                100-Day Profit &amp; Loss Grid
              </h2>
              <p className="text-xs text-slate-400">
                Each box represents 1 traded day (no-trade days skipped)
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="text-emerald-400">
                {dayBoxSummary.profitDays} Profit
              </span>
              <span className="text-rose-400">
                {dayBoxSummary.lossDays} Loss
              </span>
            </div>
          </div>

          {last100Days.length === 0 ? (
            <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-800 py-12 text-xs text-slate-500">
              No traded days to display yet.
            </div>
          ) : (
            <div
              className="grid grid-cols-10 gap-1.5"
              role="grid"
              aria-label="Traded days profit and loss box grid"
            >
              {last100Days.map((day) => {
                const boxClass =
                  day.status === 'profit'
                    ? 'bg-emerald-500 border-emerald-400/60 hover:bg-emerald-400'
                    : day.status === 'loss'
                    ? 'bg-rose-500 border-rose-400/60 hover:bg-rose-400'
                    : 'bg-slate-600 border-slate-500/60';

                const tooltip = `${day.key}: ${formatSignedCurrency(day.netPnl, currency)} (${day.tradeCount} ${day.tradeCount === 1 ? 'trade' : 'trades'})`;

                return (
                  <div
                    key={day.key}
                    title={tooltip}
                    aria-label={tooltip}
                    className={`aspect-square rounded-[4px] border transition ${boxClass}`}
                  />
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px] text-slate-400">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-[3px] bg-emerald-500" />
                Profit Day
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-[3px] bg-rose-500" />
                Loss Day
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-[3px] bg-slate-600 border border-slate-500" />
                Breakeven
              </span>
            </div>
            <span className="font-mono text-slate-500">
              {last100Days.length} traded {last100Days.length === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>
      </div>

      {/* Filters & Trade History Table */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-800 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-slate-100">
              Trade History
            </h2>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-mono text-slate-400">
              {filteredTrades.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              type="search"
              aria-label="Search trades"
              value={filters.search ?? ''}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  search: e.target.value,
                }))
              }
              placeholder="Search symbol, strategy, notes..."
              className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-[#EDCB5C] w-52"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Result filter */}
              <select
                aria-label="Filter by result"
                value={filters.result}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    result: e.target.value as 'ALL' | TradeResult,
                  }))
                }
                className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">All Results</option>
                <option value="Win">Win</option>
                <option value="Loss">Loss</option>
                <option value="Breakeven">Breakeven</option>
              </select>

              {/* Strategy filter */}
              <select
                aria-label="Filter by strategy"
                value={filters.strategyId}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    strategyId: e.target.value,
                  }))
                }
                className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">All Strategies</option>
                {strategies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              {/* Discipline Status filter */}
              <select
                aria-label="Filter by discipline status"
                value={filters.discipline}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    discipline: e.target.value as 'ALL' | 'FOLLOWED' | 'BROKEN',
                  }))
                }
                className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-medium text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="ALL">All Discipline</option>
                <option value="FOLLOWED">100% Followed</option>
                <option value="BROKEN">Rules Broken</option>
              </select>
            </div>

            <button
              type="button"
              disabled={filteredTrades.length === 0}
              onClick={() => exportTradesToExcel(filteredTrades, currency)}
              title={
                filteredTrades.length === 0
                  ? 'No trades to export'
                  : 'Download filtered trade history as .xlsx'
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed px-3.5 py-2 text-xs font-semibold text-emerald-300 transition cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export Excel
            </button>
          </div>
        </div>

        {filteredTrades.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-300">
              {trades.length === 0
                ? 'No trades logged yet.'
                : 'No trades match your current filters.'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {trades.length === 0
                ? 'Click "+ Log Trade" to record your first execution and rule audit.'
                : 'Try clearing or adjusting your result, strategy, or discipline filters.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 bg-slate-950/50 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <th className="py-3 pl-4 pr-2 w-8" />
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-3">Symbol</th>
                  <th className="py-3 px-3">Strategy</th>
                  <th className="py-3 px-3">Side</th>
                  <th className="py-3 px-3">Result</th>
                  <th className="py-3 px-3 text-right">P&amp;L</th>
                  <th className="py-3 px-3 text-right">Adherence</th>
                  <th className="py-3 pl-3 pr-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {filteredTrades.map((trade) => {
                  const isExpanded = !!expandedTradeIds[trade.id];
                  const isDisciplined = Number(trade.adherence_score) === 100;
                  const pnl = Number(trade.pnl_amount);

                  return (
                    <Fragment key={trade.id}>
                      <tr
                        onClick={() => toggleExpand(trade.id)}
                        className="hover:bg-slate-800/40 transition cursor-pointer"
                      >
                        <td className="py-3.5 pl-4 pr-2 text-slate-500">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-xs font-mono text-slate-400">
                          {new Date(trade.traded_at).toLocaleDateString(
                            undefined,
                            {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            }
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-mono font-semibold text-slate-100">
                          {trade.symbol}
                        </td>
                        <td className="py-3.5 px-3 text-slate-300 max-w-[180px] truncate">
                          {trade.strategy_name_snapshot}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-xs font-mono font-medium ${
                              trade.direction === 'Long'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'bg-rose-500/10 text-rose-400'
                            }`}
                          >
                            {trade.direction}
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${
                              trade.result === 'Win'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : trade.result === 'Loss'
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {trade.result}
                          </span>
                        </td>
                        <td
                          className={`py-3.5 px-3 text-right font-mono font-semibold whitespace-nowrap ${
                            pnl > 0
                              ? 'text-emerald-400'
                              : pnl < 0
                              ? 'text-rose-400'
                              : 'text-slate-300'
                          }`}
                        >
                          {formatSignedCurrency(pnl, currency)}
                        </td>
                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex flex-col items-end gap-0.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-mono font-semibold ${
                                isDisciplined
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                              }`}
                            >
                              {Number(trade.adherence_score).toFixed(0)}%
                            </span>
                            {!isDisciplined &&
                              Array.isArray(trade.rule_audit) && (
                                <span className="text-[10px] font-mono text-rose-400">
                                  {
                                    trade.rule_audit.filter(
                                      (r) => !r.followed && r.status !== 'na'
                                    ).length
                                  }{' '}
                                  violated
                                </span>
                              )}
                          </div>
                        </td>
                        <td
                          className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTradeModal(trade)}
                              aria-label={`Edit ${trade.symbol}`}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition cursor-pointer"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === trade.id}
                              onClick={() => handleDeleteTrade(trade)}
                              aria-label={`Delete ${trade.symbol}`}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-950/70">
                          <td colSpan={9} className="px-6 py-4">
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                              {/* Execution Details */}
                              <div className="lg:col-span-5 space-y-3">
                                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                  Execution Metrics
                                </h4>
                                <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
                                  <div>
                                    <span className="text-slate-500 block">
                                      Entry
                                    </span>
                                    <span className="font-mono text-slate-200 font-medium">
                                      {trade.entry_price}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-slate-500 block">
                                      Exit
                                    </span>
                                    <span className="font-mono text-slate-200 font-medium">
                                      {trade.exit_price}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-slate-500 block">
                                      Size
                                    </span>
                                    <span className="font-mono text-slate-200 font-medium">
                                      {trade.position_size}
                                    </span>
                                  </div>
                                </div>

                                {trade.notes && (
                                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block mb-1">
                                      Notes
                                    </span>
                                    <p className="text-xs text-slate-300 leading-relaxed">
                                      {trade.notes}
                                    </p>
                                  </div>
                                )}
                              </div>

                              {/* Rule Audit Breakdown */}
                              <div className="lg:col-span-7 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                    Rule Audit Breakdown
                                  </h4>
                                  {Array.isArray(trade.rule_audit) &&
                                    trade.rule_audit.some(
                                      (r) => !r.followed && r.status !== 'na'
                                    ) && (
                                      <span className="text-[11px] font-mono text-rose-400">
                                        Violated:{' '}
                                        {trade.rule_audit
                                          .filter(
                                            (r) =>
                                              !r.followed && r.status !== 'na'
                                          )
                                          .map((r) => r.label)
                                          .join(' · ')}
                                      </span>
                                    )}
                                </div>
                                {trade.rule_audit &&
                                trade.rule_audit.length > 0 ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {trade.rule_audit.map((rule) => {
                                      const meta = rule.kind
                                        ? getNodeMeta(rule.kind)
                                        : null;
                                      const NodeIcon = meta?.icon;
                                      const isNa = rule.status === 'na';
                                      return (
                                        <div
                                          key={rule.id}
                                          className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs ${
                                            isNa
                                              ? 'border-[#1A4040] bg-[#172222]/70 text-[#A3ADAC]'
                                              : rule.followed
                                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                                              : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                                          }`}
                                        >
                                          {isNa ? (
                                            <span className="shrink-0 mt-0.5 font-mono text-[10px] font-bold text-[#EDCB5C]">
                                              N/A
                                            </span>
                                          ) : rule.followed ? (
                                            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                                          ) : (
                                            <XCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                                          )}
                                          <div className="flex-1 min-w-0 space-y-1">
                                            {meta && NodeIcon && (
                                              <span
                                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-bold font-mono uppercase ${meta.badge}`}
                                              >
                                                <NodeIcon className="h-2.5 w-2.5" />
                                                {meta.label}
                                              </span>
                                            )}
                                            <p className="whitespace-pre-wrap break-words">
                                              {rule.label}
                                            </p>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <p className="text-xs text-slate-500 italic">
                                    No checklist rules recorded for this trade.
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
