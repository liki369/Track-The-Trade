'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  PieChart,
  Plus,
  RotateCcw,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildTradedDaysData,
  buildWeeklyAndMonthlyBuckets,
  computeAdvancedAnalytics,
  computeUnifiedTradeSummary,
  filterTrades,
  formatCurrency,
  formatSignedCurrency,
  toDateKey,
} from '@/lib/trading';
import type { BreakdownPerformanceRow, SortDirection } from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';
import PnlChart from '@/components/PnlChart';
import {
  Button,
  ChartContainer,
  DataTable,
  EmptyState,
  FilterBar,
  MetricCard,
  PageHeader,
  Select,
  StatusBadge,
  type DataTableColumn,
  type DatePreset,
} from '@/components/ui';

type AnalyticsChartMode = 'daily' | 'weekly' | 'monthly' | 'cumulative';
type BreakdownSortField =
  | 'label'
  | 'trades'
  | 'winRate'
  | 'avgAdherence'
  | 'netPnl';

const ANALYTICS_CHART_MODES: { value: AnalyticsChartMode; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'cumulative', label: 'Cumulative' },
];

function computeAnalyticsPresetDates(preset: DatePreset): {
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

function sortBreakdownRows(
  rows: BreakdownPerformanceRow[],
  field: BreakdownSortField,
  direction: SortDirection
): BreakdownPerformanceRow[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const cmp =
      field === 'label'
        ? a.label.localeCompare(b.label)
        : a[field] - b[field];
    if (cmp !== 0) return cmp * factor;
    return b.netPnl - a.netPnl;
  });
}

export default function AnalyticsView() {
  const { profile, strategies, trades, openNewTradeModal } = useAppContext();

  const [strategyFilter, setStrategyFilter] = useState<string>('ALL');
  const [activePreset, setActivePreset] = useState<DatePreset | null>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [chartMode, setChartMode] = useState<AnalyticsChartMode>('daily');

  const [stratSortField, setStratSortField] =
    useState<BreakdownSortField>('netPnl');
  const [stratSortDir, setStratSortDir] = useState<SortDirection>('desc');

  const [instSortField, setInstSortField] =
    useState<BreakdownSortField>('netPnl');
  const [instSortDir, setInstSortDir] = useState<SortDirection>('desc');

  const currency = profile?.default_currency ?? 'USD';

  const hasActiveFilters =
    strategyFilter !== 'ALL' || Boolean(startDate) || Boolean(endDate);

  function handlePresetSelect(preset: DatePreset) {
    const nextRange = computeAnalyticsPresetDates(preset);
    setActivePreset(preset);
    setStartDate(nextRange.startDate);
    setEndDate(nextRange.endDate);
  }

  function handleResetFilters() {
    setStrategyFilter('ALL');
    setActivePreset('ALL');
    setStartDate('');
    setEndDate('');
  }

  const filteredTrades = useMemo(
    () =>
      filterTrades(trades, {
        result: 'ALL',
        strategyId: strategyFilter,
        discipline: 'ALL',
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        timezone: 'local',
      }),
    [trades, strategyFilter, startDate, endDate]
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
    if (chartMode === 'daily' || chartMode === 'cumulative') {
      return buildTradedDaysData(filteredTrades, 100, 'local');
    }
    return buildWeeklyAndMonthlyBuckets(filteredTrades, chartMode, 'local');
  }, [filteredTrades, chartMode]);

  const sortedStrategies = useMemo(
    () =>
      sortBreakdownRows(
        analytics.strategyPerformance,
        stratSortField,
        stratSortDir
      ),
    [analytics.strategyPerformance, stratSortField, stratSortDir]
  );

  const sortedInstruments = useMemo(
    () =>
      sortBreakdownRows(
        analytics.instrumentPerformance,
        instSortField,
        instSortDir
      ),
    [analytics.instrumentPerformance, instSortField, instSortDir]
  );

  function toggleStratSort(field: string) {
    const typed = field as BreakdownSortField;
    if (stratSortField === typed) {
      setStratSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setStratSortField(typed);
      setStratSortDir(typed === 'label' ? 'asc' : 'desc');
    }
  }

  function toggleInstSort(field: string) {
    const typed = field as BreakdownSortField;
    if (instSortField === typed) {
      setInstSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setInstSortField(typed);
      setInstSortDir(typed === 'label' ? 'asc' : 'desc');
    }
  }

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

  const totalCount = summary.totalTrades;
  const winPct = totalCount > 0 ? (summary.winCount / totalCount) * 100 : 0;
  const lossPct = totalCount > 0 ? (summary.lossCount / totalCount) * 100 : 0;
  const bePct =
    totalCount > 0 ? (summary.breakevenCount / totalCount) * 100 : 0;

  const makeBreakdownColumns = (
    nameHeader: string,
    isMonoName: boolean
  ): DataTableColumn<BreakdownPerformanceRow>[] => [
    {
      key: 'label',
      header: nameHeader,
      sortable: true,
      render: (row) => (
        <span
          className={`font-semibold text-[var(--text-primary)] block max-w-[190px] truncate ${
            isMonoName ? 'font-mono' : ''
          }`}
          title={row.label}
        >
          {row.label}
        </span>
      ),
    },
    {
      key: 'trades',
      header: 'Trades',
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="font-mono tabular-nums text-[var(--text-secondary)]">
          {row.trades}
        </span>
      ),
    },
    {
      key: 'winRate',
      header: 'Win %',
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="font-mono tabular-nums text-[var(--text-primary)]">
          {row.winRate.toFixed(1)}%
        </span>
      ),
    },
    {
      key: 'avgAdherence',
      header: 'Adh.',
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="font-mono tabular-nums text-[var(--accent-primary)]">
          {row.avgAdherence.toFixed(0)}%
        </span>
      ),
    },
    {
      key: 'netPnl',
      header: 'Net P&L',
      align: 'right',
      sortable: true,
      render: (row) => (
        <span
          className={`font-mono tabular-nums font-semibold ${
            row.netPnl > 0
              ? 'text-[var(--status-profit)]'
              : row.netPnl < 0
              ? 'text-[var(--status-loss)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {formatSignedCurrency(row.netPnl, currency)}
        </span>
      ),
    },
  ];

  const renderBreakdownMobileCard = (
    row: BreakdownPerformanceRow,
    isMonoName: boolean
  ) => (
    <div className="space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-semibold text-sm text-[var(--text-primary)] truncate ${
            isMonoName ? 'font-mono' : ''
          }`}
        >
          {row.label}
        </span>
        <span
          className={`font-mono tabular-nums font-bold ${
            row.netPnl > 0
              ? 'text-[var(--status-profit)]'
              : row.netPnl < 0
              ? 'text-[var(--status-loss)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {formatSignedCurrency(row.netPnl, currency)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[var(--text-secondary)]">
        <span>{row.trades} trades</span>
        <span>Win: {row.winRate.toFixed(1)}%</span>
        <span className="text-[var(--accent-primary)]">
          Adh: {row.avgAdherence.toFixed(0)}%
        </span>
      </div>
    </div>
  );

  const chartSubtitle =
    chartMode === 'daily'
      ? 'Daily net P&L bars with cumulative equity trajectory (up to 100 traded days).'
      : chartMode === 'weekly'
      ? 'Monday-start weekly net P&L buckets and cumulative equity.'
      : chartMode === 'monthly'
      ? 'Monthly net P&L buckets and cumulative equity.'
      : 'Cumulative equity curve across traded days in the selected scope.';

  return (
    <div className="space-y-6">
      <PageHeader
        title="P&L & Strategy Analytics"
        subtitle="Evaluate edge, drawdown, directional balance, instrument breakdown, and rule adherence impact."
        badge={
          hasActiveFilters ? (
            <StatusBadge tone="accent">
              {filteredTrades.length} of {trades.length} trades
            </StatusBadge>
          ) : undefined
        }
      />

      {/* Filters */}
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
          presets: ['30D', '90D', 'YTD', 'ALL'],
        }}
        hasActiveFilters={hasActiveFilters}
        clearLabel="Reset Filters"
        onClear={handleResetFilters}
      >
        <Select
          label="Strategy"
          aria-label="Filter analytics by strategy"
          value={strategyFilter}
          onChange={(e) => setStrategyFilter(e.target.value)}
          containerClassName="min-w-[180px]"
          options={[
            { value: 'ALL', label: `All Strategies (${strategies.length})` },
            ...strategies.map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
      </FilterBar>

      {/* Primary KPIs */}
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
          tooltip="Total realized net P&L across all trades matching the active date range and strategy filter."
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
          label="Win Rate"
          value={summary.totalTrades > 0 ? `${summary.winRate.toFixed(1)}%` : '—'}
          tone={
            summary.totalTrades === 0
              ? 'default'
              : summary.winRate >= 50
              ? 'profit'
              : 'default'
          }
          tooltip="Percentage of trades marked as Win out of total trades in scope."
          icon={<Target className="h-4 w-4 text-[var(--accent-primary)]" />}
          subtext={
            <span className="font-mono tabular-nums">
              Disc. Win:{' '}
              {summary.disciplinedWinRate !== null
                ? `${summary.disciplinedWinRate.toFixed(1)}%`
                : '—'}{' '}
              ({summary.disciplinedTradesCount} adherent)
            </span>
          }
        />

        <MetricCard
          label="Profit Factor"
          value={profitFactorDisplay}
          tone={profitFactorTone}
          tooltip="Gross Profit divided by Gross Loss. Displays ∞ when profitable with zero losing trades."
          icon={<BarChart3 className="h-4 w-4 text-[var(--accent-primary)]" />}
          subtext={
            <span className="font-mono tabular-nums">
              +{formatCurrency(summary.grossProfit, currency)} / -
              {formatCurrency(summary.grossLoss, currency)}
            </span>
          }
        />

        <MetricCard
          label="Max Drawdown"
          value={
            summary.maxDrawdown > 0
              ? `-${formatCurrency(summary.maxDrawdown, currency)}`
              : formatCurrency(0, currency)
          }
          tone={summary.maxDrawdown > 0 ? 'loss' : 'default'}
          tooltip="Largest peak-to-trough equity decline over chronologically ordered trades."
          icon={
            <Activity
              className={`h-4 w-4 ${
                summary.maxDrawdown > 0
                  ? 'text-[var(--status-loss)]'
                  : 'text-[var(--text-muted)]'
              }`}
            />
          }
          subtext="Chronological peak-to-trough decline"
        />
      </div>

      {/* Secondary Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div>
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] block">
            Expectancy / Trade
          </span>
          <span className="mt-0.5 block font-mono tabular-nums text-base font-semibold text-[var(--text-primary)]">
            {summary.expectancy !== null
              ? formatSignedCurrency(summary.expectancy, currency)
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] block">
            Average Win
          </span>
          <span className="mt-0.5 block font-mono tabular-nums text-base font-semibold text-[var(--status-profit)]">
            {summary.avgWin !== null
              ? formatCurrency(summary.avgWin, currency)
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] block">
            Average Loss
          </span>
          <span className="mt-0.5 block font-mono tabular-nums text-base font-semibold text-[var(--status-loss)]">
            {summary.avgLoss !== null
              ? `-${formatCurrency(summary.avgLoss, currency)}`
              : '—'}
          </span>
        </div>
        <div>
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] block">
            Realized Avg R:R
          </span>
          <span className="mt-0.5 block font-mono tabular-nums text-base font-semibold text-[var(--text-primary)]">
            {summary.avgRiskReward !== null
              ? `1 : ${summary.avgRiskReward.toFixed(2)}`
              : '—'}
          </span>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] block">
            Mean Rule Adherence
          </span>
          <span className="mt-0.5 block font-mono tabular-nums text-base font-semibold text-[var(--accent-primary)]">
            {summary.totalTrades > 0
              ? `${summary.avgAdherence.toFixed(1)}%`
              : '—'}
          </span>
        </div>
      </div>

      {/* Empty States or Full Analytics Body */}
      {trades.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No trades recorded yet"
          description="Log trades in your journal to unlock equity curves, win/loss ratios, directional breakdowns, and rule-adherence analytics."
          action={
            <Button
              variant="primary"
              size="md"
              onClick={() => openNewTradeModal()}
              leftIcon={<Plus className="h-4 w-4 stroke-[2.5]" />}
            >
              Log First Trade
            </Button>
          }
        />
      ) : filteredTrades.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No analytics data in this filter range"
          description="Adjust your date range or strategy filter to inspect performance metrics."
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
          {/* Equity Curve & Period Breakdown */}
          <ChartContainer
            title="Equity Curve & Period P&L"
            subtitle={chartSubtitle}
            controls={
              <div
                role="group"
                aria-label="Analytics chart view mode"
                className="inline-flex flex-wrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1"
              >
                {ANALYTICS_CHART_MODES.map((mode) => {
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
            <PnlChart
              points={chartPoints}
              currency={currency}
              variant={
                chartMode === 'cumulative' ? 'cumulative-only' : 'bar-cumulative'
              }
              emptyMessage="Log trades in this scope to populate your equity curve."
            />
          </ChartContainer>

          {/* Win / Loss / Breakeven Distribution + Long vs Short Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PieChart
                    className="h-4 w-4 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    Outcome Distribution
                  </h2>
                </div>
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                  {totalCount} total
                </span>
              </div>

              {/* Stacked Ratio Bar */}
              <div
                className="flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                role="img"
                aria-label={`Win ${winPct.toFixed(1)}%, Breakeven ${bePct.toFixed(
                  1
                )}%, Loss ${lossPct.toFixed(1)}%`}
              >
                {winPct > 0 && (
                  <div
                    style={{ width: `${winPct}%` }}
                    className="bg-[var(--status-profit)] transition-all"
                  />
                )}
                {bePct > 0 && (
                  <div
                    style={{ width: `${bePct}%` }}
                    className="bg-[var(--text-muted)] transition-all"
                  />
                )}
                {lossPct > 0 && (
                  <div
                    style={{ width: `${lossPct}%` }}
                    className="bg-[var(--status-loss)] transition-all"
                  />
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <div className="rounded-xl border border-[var(--status-profit)]/25 bg-[var(--status-profit-bg)] p-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--status-profit)] block">
                    Wins
                  </span>
                  <span className="mt-1 block font-mono tabular-nums text-lg font-bold text-[var(--text-primary)]">
                    {summary.winCount}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                    {winPct.toFixed(1)}%
                  </span>
                </div>

                <div className="rounded-xl border border-[var(--status-loss)]/25 bg-[var(--status-loss-bg)] p-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--status-loss)] block">
                    Losses
                  </span>
                  <span className="mt-1 block font-mono tabular-nums text-lg font-bold text-[var(--text-primary)]">
                    {summary.lossCount}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                    {lossPct.toFixed(1)}%
                  </span>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
                    Breakeven
                  </span>
                  <span className="mt-1 block font-mono tabular-nums text-lg font-bold text-[var(--text-primary)]">
                    {summary.breakevenCount}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {bePct.toFixed(1)}%
                  </span>
                </div>
              </div>
            </section>

            {/* Long vs Short Performance */}
            <section className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Long vs Short Performance
                </h2>
                <Link
                  href="/trades"
                  className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  Inspect Trades
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    side: summary.directionPerformance.long,
                    tone: 'profit' as const,
                  },
                  {
                    side: summary.directionPerformance.short,
                    tone: 'loss' as const,
                  },
                ].map(({ side, tone }) => (
                  <div
                    key={side.key}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge tone={tone}>{side.label}</StatusBadge>
                      <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                        {side.trades} {side.trades === 1 ? 'trade' : 'trades'}
                      </span>
                    </div>

                    <p
                      className={`text-xl font-bold font-mono tabular-nums ${
                        side.netPnl > 0
                          ? 'text-[var(--status-profit)]'
                          : side.netPnl < 0
                          ? 'text-[var(--status-loss)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatSignedCurrency(side.netPnl, currency)}
                    </p>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--border-subtle)]/70 text-xs font-mono tabular-nums">
                      <div>
                        <span className="text-[var(--text-muted)] block text-[10px] uppercase">
                          Win Rate
                        </span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {side.trades > 0 ? `${side.winRate.toFixed(1)}%` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)] block text-[10px] uppercase">
                          Avg Adherence
                        </span>
                        <span className="font-semibold text-[var(--accent-primary)]">
                          {side.trades > 0
                            ? `${side.avgAdherence.toFixed(1)}%`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Adherent vs Non-Adherent Comparison & Most Violated Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className="h-4 w-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Adherent vs Non-Adherent Trades
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[var(--status-profit)]/25 bg-[var(--status-profit-bg)] p-4 space-y-2">
                  <span className="text-xs font-mono uppercase text-[var(--status-profit)] font-semibold">
                    100% Adherent ({analytics.adherenceComparison.adherentCount})
                  </span>
                  <p className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                    {formatSignedCurrency(
                      analytics.adherenceComparison.adherentNetPnl,
                      currency
                    )}
                  </p>
                  <div className="text-xs text-[var(--text-secondary)] space-y-0.5 font-mono tabular-nums">
                    <p>
                      Win Rate:{' '}
                      {analytics.adherenceComparison.adherentWinRate !== null
                        ? `${analytics.adherenceComparison.adherentWinRate.toFixed(
                            1
                          )}%`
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

                <div className="rounded-xl border border-[var(--status-loss)]/25 bg-[var(--status-loss-bg)] p-4 space-y-2">
                  <span className="text-xs font-mono uppercase text-[var(--status-loss)] font-semibold">
                    Rules Broken (
                    {analytics.adherenceComparison.nonAdherentCount})
                  </span>
                  <p className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                    {formatSignedCurrency(
                      analytics.adherenceComparison.nonAdherentNetPnl,
                      currency
                    )}
                  </p>
                  <div className="text-xs text-[var(--text-secondary)] space-y-0.5 font-mono tabular-nums">
                    <p>
                      Win Rate:{' '}
                      {analytics.adherenceComparison.nonAdherentWinRate !== null
                        ? `${analytics.adherenceComparison.nonAdherentWinRate.toFixed(
                            1
                          )}%`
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
            </section>

            <section className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="h-4 w-4 text-[var(--status-loss)]"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Most Frequently Violated Rules
                </h2>
              </div>

              {analytics.mostViolatedRules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
                  No rule violations recorded in this scope.
                </div>
              ) : (
                <div className="space-y-2">
                  {analytics.mostViolatedRules.map((item) => (
                    <div
                      key={`${item.kind ?? 'rule'}-${item.label}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--status-loss)]/20 bg-[var(--status-loss-bg)] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {item.kind && (
                          <StatusBadge tone="neutral" className="uppercase">
                            {item.kind}
                          </StatusBadge>
                        )}
                        <span className="text-[var(--text-primary)] truncate">
                          {item.label}
                        </span>
                      </div>
                      <StatusBadge tone="loss" className="font-mono tabular-nums">
                        {item.count}x
                      </StatusBadge>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Strategy-Wise & Instrument-Wise Performance Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Strategy Performance
                </h2>
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                  {sortedStrategies.length}{' '}
                  {sortedStrategies.length === 1 ? 'strategy' : 'strategies'}
                </span>
              </div>
              <DataTable
                data={sortedStrategies}
                columns={makeBreakdownColumns('Strategy', false)}
                getRowKey={(row) => row.key}
                sortField={stratSortField}
                sortDirection={stratSortDir}
                onSort={toggleStratSort}
                renderMobileCard={(row) => renderBreakdownMobileCard(row, false)}
                emptyState={
                  <EmptyState
                    title="No strategy performance data"
                    description="Associate trades with a strategy to compare edge per playbook."
                  />
                }
              />
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Instrument Performance
                </h2>
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                  {sortedInstruments.length}{' '}
                  {sortedInstruments.length === 1 ? 'symbol' : 'symbols'}
                </span>
              </div>
              <DataTable
                data={sortedInstruments}
                columns={makeBreakdownColumns('Symbol', true)}
                getRowKey={(row) => row.key}
                sortField={instSortField}
                sortDirection={instSortDir}
                onSort={toggleInstSort}
                renderMobileCard={(row) => renderBreakdownMobileCard(row, true)}
                emptyState={
                  <EmptyState
                    title="No instrument performance data"
                    description="Log trades to see performance broken down by traded symbol."
                  />
                }
              />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
