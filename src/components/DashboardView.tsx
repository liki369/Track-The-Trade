'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Layers,
  Plus,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildPnlChartBuckets,
  buildTradedDaysData,
  computeAdvancedAnalytics,
  computeUnifiedTradeSummary,
  filterTrades,
  formatCurrency,
  formatSignedCurrency,
  sortTrades,
  toDateKey,
} from '@/lib/trading';
import { getStrategySummary } from '@/lib/strategyAdapter';
import type {
  ChartTimeframe,
  Trade,
  TradeDirection,
  TradeResult,
} from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';
import PnlChart from '@/components/PnlChart';
import {
  Button,
  ChartContainer,
  EmptyState,
  FilterBar,
  MetricCard,
  PageHeader,
  Select,
  StatusBadge,
  type DatePreset,
} from '@/components/ui';

type DashboardChartMode = ChartTimeframe | 'all';

const CHART_MODES: { value: DashboardChartMode; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All Traded Days' },
];

function computePresetDates(preset: DatePreset): {
  startDate: string;
  endDate: string;
} {
  if (preset === 'ALL') {
    return { startDate: '', endDate: '' };
  }
  const now = new Date();
  const endDate = toDateKey(now, 'local');

  if (preset === 'YTD') {
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    return { startDate: toDateKey(startOfYear, 'local'), endDate };
  }

  const offsetDays = preset === '7D' ? 6 : preset === '30D' ? 29 : 89;
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - offsetDays
  );
  return { startDate: toDateKey(start, 'local'), endDate };
}

function formatTradeDateShort(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export default function DashboardView() {
  const {
    profile,
    strategies,
    trades,
    preferences,
    openNewTradeModal,
    openEditTradeModal,
  } = useAppContext();

  const initialChartMode: DashboardChartMode =
    preferences.defaultTimeframe === 'day' ||
    preferences.defaultTimeframe === 'week' ||
    preferences.defaultTimeframe === 'month'
      ? preferences.defaultTimeframe
      : 'all';

  const [chartMode, setChartMode] =
    useState<DashboardChartMode>(initialChartMode);
  const [activePreset, setActivePreset] = useState<DatePreset | null>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [strategyId, setStrategyId] = useState<string>('ALL');
  const [direction, setDirection] = useState<'ALL' | TradeDirection>('ALL');
  const [result, setResult] = useState<'ALL' | TradeResult>('ALL');
  const [discipline, setDiscipline] = useState<'ALL' | 'FOLLOWED' | 'BROKEN'>(
    'ALL'
  );

  const currency = profile?.default_currency ?? 'USD';

  const hasActiveFilters =
    Boolean(startDate) ||
    Boolean(endDate) ||
    strategyId !== 'ALL' ||
    direction !== 'ALL' ||
    result !== 'ALL' ||
    discipline !== 'ALL';

  function handlePresetSelect(preset: DatePreset) {
    const nextRange = computePresetDates(preset);
    setActivePreset(preset);
    setStartDate(nextRange.startDate);
    setEndDate(nextRange.endDate);

    if (preset === '7D') setChartMode('week');
    else if (preset === '30D') setChartMode('month');
    else if (preset === '90D' || preset === 'ALL') setChartMode('all');
  }

  function handleResetFilters() {
    setActivePreset('ALL');
    setStartDate('');
    setEndDate('');
    setStrategyId('ALL');
    setDirection('ALL');
    setResult('ALL');
    setDiscipline('ALL');
  }

  const filteredTrades = useMemo(
    () =>
      filterTrades(trades, {
        strategyId,
        direction,
        result,
        discipline,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        timezone: 'local',
      }),
    [trades, strategyId, direction, result, discipline, startDate, endDate]
  );

  const summary = useMemo(
    () => computeUnifiedTradeSummary(filteredTrades),
    [filteredTrades]
  );

  const analytics = useMemo(
    () => computeAdvancedAnalytics(filteredTrades),
    [filteredTrades]
  );

  const chartPoints = useMemo(() => {
    if (chartMode === 'all') {
      return buildTradedDaysData(filteredTrades, 100, 'local');
    }
    return buildPnlChartBuckets(filteredTrades, chartMode, new Date(), 'local');
  }, [filteredTrades, chartMode]);

  const periodStats = useMemo(() => {
    const periodNet = chartPoints.reduce((sum, p) => sum + p.netPnl, 0);
    const periodCount = chartPoints.reduce((sum, p) => sum + p.tradeCount, 0);
    const activeBuckets = chartPoints.filter((p) => p.tradeCount > 0).length;
    return {
      periodNet,
      periodCount,
      activeBuckets,
    };
  }, [chartPoints]);

  const recentTrades = useMemo(
    () => sortTrades(filteredTrades, 'traded_at', 'desc').slice(0, 5),
    [filteredTrades]
  );

  const activeStrategies = useMemo(
    () =>
      strategies
        .filter((s) => getStrategySummary(s).status === 'active')
        .slice(0, 4)
        .map((s) => ({ strategy: s, summary: getStrategySummary(s) })),
    [strategies]
  );

  const profitFactorDisplay = summary.isZeroLossProfit
    ? '∞'
    : summary.profitFactor !== null
    ? summary.profitFactor.toFixed(2)
    : '—';

  const profitFactorTone = summary.isZeroLossProfit
    ? 'profit'
    : summary.profitFactor !== null
    ? summary.profitFactor >= 1
      ? 'accent'
      : 'loss'
    : 'default';

  const chartSubtitle =
    chartMode === 'day'
      ? 'Hourly P&L buckets for today (filtered scope)'
      : chartMode === 'week'
      ? 'Trailing 7-day execution performance (filtered scope)'
      : chartMode === 'month'
      ? 'Trailing 30-day execution performance (filtered scope)'
      : 'Up to 100 most recent traded days in filtered scope';

  const adherenceDeltaText = useMemo(() => {
    const { adherentCount, adherentWinRate, nonAdherentCount, nonAdherentWinRate } =
      analytics.adherenceComparison;
    if (adherentCount === 0 && nonAdherentCount === 0) return null;
    if (adherentCount > 0 && nonAdherentCount === 0) {
      return 'All trades in this filtered scope followed 100% of required strategy rules.';
    }
    if (
      adherentWinRate !== null &&
      nonAdherentWinRate !== null
    ) {
      const diff = (adherentWinRate - nonAdherentWinRate).toFixed(1);
      const sign = adherentWinRate >= nonAdherentWinRate ? '+' : '';
      return `100%-adherent trades show a ${sign}${diff}% win rate delta compared to rule-broken trades.`;
    }
    return null;
  }, [analytics.adherenceComparison]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trading Desk"
        subtitle="Unified performance overview, rule adherence, and equity curve across your filtered trading scope."
        badge={
          hasActiveFilters ? (
            <StatusBadge tone="accent">
              {filteredTrades.length} of {trades.length} trades
            </StatusBadge>
          ) : undefined
        }
        actions={
          <>
            <Link
              href="/strategies?new=1"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] px-3.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition-colors whitespace-nowrap"
            >
              <Layers
                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              New Strategy
            </Link>
            <Button
              variant="primary"
              size="md"
              onClick={() => openNewTradeModal()}
              leftIcon={<Plus className="h-4 w-4 stroke-[2.5]" />}
            >
              Log Trade
            </Button>
          </>
        }
      />

      {/* Global FilterBar */}
      <FilterBar
        dateRange={{
          startDate,
          endDate,
          onStartDateChange: (val) => {
            setActivePreset(null);
            setStartDate(val);
          },
          onEndDateChange: (val) => {
            setActivePreset(null);
            setEndDate(val);
          },
          onPresetSelect: handlePresetSelect,
          activePreset,
          presets: ['7D', '30D', '90D', 'ALL'],
        }}
        hasActiveFilters={hasActiveFilters}
        clearLabel="Reset Filters"
        onClear={handleResetFilters}
      >
        <Select
          label="Strategy"
          aria-label="Filter by strategy"
          value={strategyId}
          onChange={(e) => setStrategyId(e.target.value)}
          containerClassName="min-w-[155px]"
          options={[
            { value: 'ALL', label: 'All Strategies' },
            ...strategies.map((s) => ({ value: s.id, label: s.name })),
          ]}
        />

        <Select
          label="Direction"
          aria-label="Filter by direction"
          value={direction}
          onChange={(e) =>
            setDirection(e.target.value as 'ALL' | TradeDirection)
          }
          containerClassName="min-w-[130px]"
          options={[
            { value: 'ALL', label: 'All Sides' },
            { value: 'Long', label: 'Long Only' },
            { value: 'Short', label: 'Short Only' },
          ]}
        />

        <Select
          label="Result"
          aria-label="Filter by result"
          value={result}
          onChange={(e) => setResult(e.target.value as 'ALL' | TradeResult)}
          containerClassName="min-w-[130px]"
          options={[
            { value: 'ALL', label: 'All Results' },
            { value: 'Win', label: 'Win' },
            { value: 'Loss', label: 'Loss' },
            { value: 'Breakeven', label: 'Breakeven' },
          ]}
        />

        <Select
          label="Discipline"
          aria-label="Filter by discipline"
          value={discipline}
          onChange={(e) =>
            setDiscipline(e.target.value as 'ALL' | 'FOLLOWED' | 'BROKEN')
          }
          containerClassName="min-w-[145px]"
          options={[
            { value: 'ALL', label: 'All Discipline' },
            { value: 'FOLLOWED', label: '100% Followed' },
            { value: 'BROKEN', label: 'Rules Broken' },
          ]}
        />
      </FilterBar>

      {/* Primary KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label={`Net P&L (${currency})`}
          value={formatSignedCurrency(summary.netPnl, currency)}
          tone={
            summary.netPnl > 0
              ? 'profit'
              : summary.netPnl < 0
              ? 'loss'
              : 'default'
          }
          tooltip="Total realized net P&L across all trades matching the active dashboard filters."
          icon={
            summary.netPnl >= 0 ? (
              <TrendingUp className="h-4 w-4 text-[var(--status-profit)]" />
            ) : (
              <TrendingDown className="h-4 w-4 text-[var(--status-loss)]" />
            )
          }
          subtext={
            <span className="font-mono tabular-nums">
              {summary.totalTrades}{' '}
              {summary.totalTrades === 1 ? 'trade' : 'trades'} ·{' '}
              <span className="text-[var(--status-profit)]">
                {summary.winCount}W
              </span>{' '}
              ·{' '}
              <span className="text-[var(--status-loss)]">
                {summary.lossCount}L
              </span>{' '}
              · <span>{summary.breakevenCount}BE</span>
            </span>
          }
        />

        <MetricCard
          label="Win Rate & Expectancy"
          value={summary.totalTrades > 0 ? `${summary.winRate.toFixed(1)}%` : '—'}
          tone={
            summary.totalTrades === 0
              ? 'default'
              : summary.winRate >= 50
              ? 'profit'
              : 'default'
          }
          tooltip="Win Rate = Wins / Total Trades. Expectancy = Net P&L / Total Trades."
          icon={<Target className="h-4 w-4 text-[var(--accent-primary)]" />}
          subtext={
            <span className="font-mono tabular-nums">
              Expectancy:{' '}
              {summary.expectancy !== null
                ? `${formatSignedCurrency(summary.expectancy, currency)}/trade`
                : '—'}
            </span>
          }
        />

        <MetricCard
          label="Profit Factor & Drawdown"
          value={profitFactorDisplay}
          tone={profitFactorTone}
          tooltip="Profit Factor = Gross Profit / Gross Loss (∞ when profitable with zero losses). Max Drawdown = largest chronological peak-to-trough equity drop."
          icon={<Scale className="h-4 w-4 text-[var(--accent-primary)]" />}
          subtext={
            <span className="font-mono tabular-nums">
              Max DD:{' '}
              <span
                className={
                  summary.maxDrawdown > 0
                    ? 'text-[var(--status-loss)] font-semibold'
                    : 'text-[var(--text-secondary)]'
                }
              >
                {summary.maxDrawdown > 0
                  ? `-${formatCurrency(summary.maxDrawdown, currency)}`
                  : formatCurrency(0, currency)}
              </span>
            </span>
          }
        />

        <MetricCard
          label="Adherence & Avg R:R"
          value={
            summary.totalTrades > 0
              ? `${summary.avgAdherence.toFixed(1)}%`
              : '—'
          }
          tone={summary.totalTrades > 0 ? 'accent' : 'default'}
          tooltip="Mean strategy checklist adherence, realized Avg R:R (Avg Win / Avg Loss), and win rate on 100%-adherent trades."
          icon={
            <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
          }
          subtext={
            <span className="font-mono tabular-nums">
              Avg R:R{' '}
              {summary.avgRiskReward !== null
                ? `1 : ${summary.avgRiskReward.toFixed(2)}`
                : '—'}{' '}
              · Disc. Win{' '}
              {summary.disciplinedWinRate !== null
                ? `${summary.disciplinedWinRate.toFixed(1)}%`
                : '—'}
            </span>
          }
        />
      </div>

      {/* Actionable Empty States OR Main Dashboard Content */}
      {trades.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title={
            strategies.length === 0
              ? 'Build your first strategy & log a trade'
              : 'No executions logged yet'
          }
          description={
            strategies.length === 0
              ? 'Start by defining a pre-trade rule checklist in the Strategy Library, or log your first execution directly to track Net P&L and rule adherence.'
              : 'Your strategies are ready. Log your first trade execution to populate your equity curve, discipline insights, and performance KPIs.'
          }
          action={
            <>
              <Button
                variant="primary"
                size="md"
                onClick={() => openNewTradeModal()}
                leftIcon={<Plus className="h-4 w-4 stroke-[2.5]" />}
              >
                Log First Trade
              </Button>
              {strategies.length === 0 && (
                <Link
                  href="/strategies?new=1"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] px-4 text-xs sm:text-sm font-semibold text-[var(--text-primary)] transition-colors"
                >
                  <Layers className="h-4 w-4 text-[var(--accent-primary)]" />
                  Create Strategy
                </Link>
              )}
            </>
          }
        />
      ) : filteredTrades.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No trades match the active filters"
          description="Try widening your date range or resetting strategy, direction, result, and discipline filters."
          action={
            <Button
              variant="secondary"
              size="md"
              onClick={handleResetFilters}
              leftIcon={<RotateCcw className="h-4 w-4" />}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <>
          {/* Equity Curve & P&L Chart */}
          <ChartContainer
            title="Equity Curve & Period P&L"
            subtitle={chartSubtitle}
            controls={
              <div
                role="group"
                aria-label="Chart timeframe"
                className="inline-flex flex-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1"
              >
                {CHART_MODES.map((mode) => {
                  const isActive = chartMode === mode.value;
                  return (
                    <button
                      key={mode.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setChartMode(mode.value)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            }
          >
            {/* Consistent Period Summary Strip */}
            <div className="mb-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Chart Window P&amp;L
                </p>
                <p
                  className={`mt-0.5 font-mono tabular-nums text-sm sm:text-base font-bold ${
                    periodStats.periodNet > 0
                      ? 'text-[var(--status-profit)]'
                      : periodStats.periodNet < 0
                      ? 'text-[var(--status-loss)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {formatSignedCurrency(periodStats.periodNet, currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Window Trades
                </p>
                <p className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  {periodStats.periodCount}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Active Buckets
                </p>
                <p className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  {periodStats.activeBuckets}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Scope Win Rate
                </p>
                <p className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  {summary.totalTrades > 0
                    ? `${summary.winRate.toFixed(1)}%`
                    : '—'}
                </p>
              </div>
            </div>

            <PnlChart
              points={chartPoints}
              currency={currency}
              emptyMessage="No executions inside this chart timeframe window."
            />
          </ChartContainer>

          {/* Discipline Insights & Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className="h-4 w-4 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    Discipline Edge Breakdown
                  </h2>
                </div>
                <Link
                  href="/analytics"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  Full Analytics
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[var(--status-profit)]/25 bg-[var(--status-profit-bg)] p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono uppercase font-semibold text-[var(--status-profit)]">
                      100% Adherent
                    </span>
                    <StatusBadge tone="profit">
                      {analytics.adherenceComparison.adherentCount} trades
                    </StatusBadge>
                  </div>
                  <p className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                    {formatSignedCurrency(
                      analytics.adherenceComparison.adherentNetPnl,
                      currency
                    )}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                    Win Rate:{' '}
                    {analytics.adherenceComparison.adherentWinRate !== null
                      ? `${analytics.adherenceComparison.adherentWinRate.toFixed(
                          1
                        )}%`
                      : '—'}{' '}
                    · Avg:{' '}
                    {analytics.adherenceComparison.adherentAvgPnl !== null
                      ? formatSignedCurrency(
                          analytics.adherenceComparison.adherentAvgPnl,
                          currency
                        )
                      : '—'}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--status-loss)]/25 bg-[var(--status-loss-bg)] p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono uppercase font-semibold text-[var(--status-loss)]">
                      Rules Broken
                    </span>
                    <StatusBadge tone="loss">
                      {analytics.adherenceComparison.nonAdherentCount} trades
                    </StatusBadge>
                  </div>
                  <p className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                    {formatSignedCurrency(
                      analytics.adherenceComparison.nonAdherentNetPnl,
                      currency
                    )}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                    Win Rate:{' '}
                    {analytics.adherenceComparison.nonAdherentWinRate !== null
                      ? `${analytics.adherenceComparison.nonAdherentWinRate.toFixed(
                          1
                        )}%`
                      : '—'}{' '}
                    · Avg:{' '}
                    {analytics.adherenceComparison.nonAdherentAvgPnl !== null
                      ? formatSignedCurrency(
                          analytics.adherenceComparison.nonAdherentAvgPnl,
                          currency
                        )
                      : '—'}
                  </p>
                </div>
              </div>

              {adherenceDeltaText && (
                <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                  {adherenceDeltaText}
                </p>
              )}
            </section>

            <section className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="h-4 w-4 text-[var(--status-loss)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Top Violated Rules
                </h2>
              </div>

              {analytics.mostViolatedRules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                  Zero rule violations recorded in this filtered scope.
                </div>
              ) : (
                <div className="space-y-2">
                  {analytics.mostViolatedRules.slice(0, 5).map((item) => (
                    <div
                      key={`${item.kind ?? 'rule'}-${item.label}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--status-loss)]/20 bg-[var(--status-loss-bg)] px-3.5 py-2 text-xs"
                    >
                      <span className="text-[var(--text-primary)] truncate">
                        {item.label}
                      </span>
                      <StatusBadge tone="loss" className="font-mono tabular-nums">
                        {item.count}x
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Bottom Grid: Recent Executions (clickable to edit) & Active Strategies */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Recent Executions
                </h2>
                <Link
                  href="/trades"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  View Journal
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="space-y-2">
                {recentTrades.map((trade: Trade) => {
                  const pnl = Number(trade.pnl_amount);
                  return (
                    <button
                      key={trade.id}
                      type="button"
                      onClick={() => openEditTradeModal(trade)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] px-4 py-2.5 text-left text-xs transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono font-bold text-[var(--text-primary)] shrink-0">
                          {trade.symbol}
                        </span>
                        <StatusBadge
                          tone={trade.direction === 'Long' ? 'profit' : 'loss'}
                        >
                          {trade.direction}
                        </StatusBadge>
                        <span className="text-[var(--text-secondary)] truncate">
                          {trade.strategy_name_snapshot}
                        </span>
                        <span className="hidden sm:inline text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                          {formatTradeDateShort(trade.traded_at)}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                        <span className="text-[var(--accent-primary)]">
                          {Number(trade.adherence_score).toFixed(0)}%
                        </span>
                        <span
                          className={`font-semibold ${
                            pnl > 0
                              ? 'text-[var(--status-profit)]'
                              : pnl < 0
                              ? 'text-[var(--status-loss)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {formatSignedCurrency(pnl, currency)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Active Strategies
                </h2>
                <Link
                  href="/strategies"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  Library
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {activeStrategies.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-4 py-6 text-center space-y-3">
                  <p className="text-xs text-[var(--text-secondary)]">
                    No active strategies yet. Create or activate a playbook to run pre-trade checklists.
                  </p>
                  <Link
                    href="/strategies?new=1"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    New Strategy
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {activeStrategies.map(({ strategy, summary: sSummary }) => (
                    <Link
                      key={strategy.id}
                      href={`/strategies/${strategy.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] px-4 py-2.5 text-xs transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--text-primary)] truncate">
                          {strategy.name}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                          {sSummary.instrument} · {sSummary.session}
                        </p>
                      </div>
                      <StatusBadge tone="accent" className="font-mono tabular-nums">
                        {sSummary.ruleCount} rules
                      </StatusBadge>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
