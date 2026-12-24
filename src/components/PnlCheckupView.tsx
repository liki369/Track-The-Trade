'use client';

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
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
  computeAdvancedAnalytics,
  computePositionPnl,
  computeUnifiedTradeSummary,
  filterTrades,
  formatSignedCurrency,
  sortTrades,
  summarizeDailyPoints,
  toDateKey,
  type DailyPnlPoint,
  type SortDirection,
  type TradeFilterOptions,
  type TradeSortField,
} from '@/lib/trading';
import type {
  RuleAuditItem,
  Trade,
  TradeDirection,
  TradeResult,
} from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';
import PnlChart from '@/components/PnlChart';
import {
  Button,
  ChartContainer,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FilterBar,
  MetricCard,
  PageHeader,
  Select,
  StatusBadge,
  useToast,
  type DataTableColumn,
  type DatePreset,
} from '@/components/ui';

interface PnlCheckupViewProps {
  title: string;
  subtitle: string;
}

const PAGE_SIZE = 20;

const INITIAL_FILTERS: TradeFilterOptions = {
  result: 'ALL',
  strategyId: 'ALL',
  discipline: 'ALL',
  direction: 'ALL',
  symbol: 'ALL',
  search: '',
  startDate: '',
  endDate: '',
  timezone: 'local',
};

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
    return { startDate: `${now.getFullYear()}-01-01`, endDate };
  }

  const daysBack = preset === '7D' ? 6 : preset === '30D' ? 29 : 89;
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysBack
  );
  return { startDate: toDateKey(start, 'local'), endDate };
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
  const toast = useToast();

  const [filters, setFilters] = useState<TradeFilterOptions>(INITIAL_FILTERS);
  const [activePreset, setActivePreset] = useState<DatePreset | null>('ALL');
  const [sortField, setSortField] = useState<TradeSortField>('traded_at');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);

  const [expandedTradeIds, setExpandedTradeIds] = useState<
    Record<string, boolean>
  >({});
  const [tradeToDelete, setTradeToDelete] = useState<Trade | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspectedDay, setInspectedDay] = useState<DailyPnlPoint | null>(null);

  const currency = profile?.default_currency ?? 'USD';

  const uniqueSymbols = useMemo(() => {
    const set = new Set<string>();
    for (const t of trades) {
      const sym = (t.symbol || '').trim().toUpperCase();
      if (sym) set.add(sym);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [trades]);

  const filteredTrades = useMemo(
    () =>
      filterTrades(trades, {
        ...filters,
        timezone: 'local',
      }),
    [trades, filters]
  );

  const sortedTrades = useMemo(
    () => sortTrades(filteredTrades, sortField, sortDirection),
    [filteredTrades, sortField, sortDirection]
  );

  const totalPages = Math.max(1, Math.ceil(sortedTrades.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedTrades = useMemo(() => {
    const startIdx = (safePage - 1) * PAGE_SIZE;
    return sortedTrades.slice(startIdx, startIdx + PAGE_SIZE);
  }, [sortedTrades, safePage]);

  const summary = useMemo(
    () => computeUnifiedTradeSummary(filteredTrades),
    [filteredTrades]
  );

  const analytics = useMemo(
    () => computeAdvancedAnalytics(filteredTrades),
    [filteredTrades]
  );

  const last100Days = useMemo(
    () => buildTradedDaysData(filteredTrades, 100, 'local'),
    [filteredTrades]
  );

  const dayBoxSummary = useMemo(
    () => summarizeDailyPoints(last100Days),
    [last100Days]
  );

  const hasActiveFilters = Boolean(
    filters.result !== 'ALL' ||
      filters.strategyId !== 'ALL' ||
      filters.discipline !== 'ALL' ||
      (filters.direction && filters.direction !== 'ALL') ||
      (filters.symbol && filters.symbol !== 'ALL') ||
      (filters.search && filters.search.trim() !== '') ||
      (filters.startDate && filters.startDate.trim() !== '') ||
      (filters.endDate && filters.endDate.trim() !== '')
  );

  function updateFilters(patch: Partial<TradeFilterOptions>) {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }

  function handlePresetSelect(preset: DatePreset) {
    const { startDate, endDate } = computePresetDates(preset);
    setActivePreset(preset);
    updateFilters({ startDate, endDate });
  }

  function handleResetFilters() {
    setFilters(INITIAL_FILTERS);
    setActivePreset('ALL');
    setPage(1);
  }

  function handleSort(fieldKey: string) {
    const nextField = fieldKey as TradeSortField;
    if (sortField === nextField) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(nextField);
      setSortDirection(nextField === 'traded_at' || nextField === 'pnl_amount' ? 'desc' : 'asc');
    }
    setPage(1);
  }

  function toggleExpand(tradeId: string) {
    setExpandedTradeIds((prev) => ({
      ...prev,
      [tradeId]: !prev[tradeId],
    }));
  }

  function handleExportExcel() {
    if (sortedTrades.length === 0) return;
    try {
      exportTradesToExcel(sortedTrades, currency);
      toast.success(
        'Export complete',
        `Downloaded ${sortedTrades.length} ${sortedTrades.length === 1 ? 'trade' : 'trades'} to Excel.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to export trades.';
      toast.error('Export failed', msg);
    }
  }

  async function handleConfirmDeleteTrade() {
    if (!tradeToDelete) return;
    setDeleting(true);
    setError(null);
    try {
      const supabase = createClient();
      await deleteTrade(supabase, userId, tradeToDelete.id);
      setTrades((prev) => prev.filter((t) => t.id !== tradeToDelete.id));
      toast.success(
        'Trade deleted',
        `${tradeToDelete.symbol} (${tradeToDelete.direction}) removed from your journal.`
      );
      setTradeToDelete(null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to delete trade.';
      setError(msg);
      toast.error('Delete failed', msg);
    } finally {
      setDeleting(false);
    }
  }

  const columns: DataTableColumn<Trade>[] = [
    {
      key: 'expand',
      header: '',
      headerClassName: 'w-10 px-3',
      cellClassName: 'w-10 px-3',
      render: (trade) => {
        const isExpanded = Boolean(expandedTradeIds[trade.id]);
        return (
          <button
            type="button"
            onClick={() => toggleExpand(trade.id)}
            aria-expanded={isExpanded}
            aria-label={
              isExpanded
                ? `Collapse details for ${trade.symbol}`
                : `Expand details for ${trade.symbol}`
            }
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        );
      },
    },
    {
      key: 'traded_at',
      header: 'Date',
      sortable: true,
      sortKey: 'traded_at',
      cellClassName: 'whitespace-nowrap text-xs font-mono tabular-nums text-[var(--text-secondary)]',
      render: (trade) => (
        <button
          type="button"
          onClick={() => toggleExpand(trade.id)}
          className="text-left hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          {new Date(trade.traded_at).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </button>
      ),
    },
    {
      key: 'symbol',
      header: 'Symbol',
      sortable: true,
      sortKey: 'symbol',
      cellClassName: 'font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap',
      render: (trade) => trade.symbol,
    },
    {
      key: 'strategy',
      header: 'Strategy',
      sortable: true,
      sortKey: 'strategy',
      cellClassName: 'text-[var(--text-secondary)] max-w-[180px] truncate',
      render: (trade) => trade.strategy_name_snapshot,
    },
    {
      key: 'direction',
      header: 'Side',
      sortable: true,
      sortKey: 'direction',
      render: (trade) => (
        <StatusBadge tone={trade.direction === 'Long' ? 'profit' : 'loss'}>
          {trade.direction}
        </StatusBadge>
      ),
    },
    {
      key: 'result',
      header: 'Result',
      sortable: true,
      sortKey: 'result',
      render: (trade) => (
        <StatusBadge
          tone={
            trade.result === 'Win'
              ? 'profit'
              : trade.result === 'Loss'
              ? 'loss'
              : 'neutral'
          }
        >
          {trade.result}
        </StatusBadge>
      ),
    },
    {
      key: 'pnl_amount',
      header: 'P&L',
      align: 'right',
      sortable: true,
      sortKey: 'pnl_amount',
      cellClassName: 'text-right font-mono tabular-nums font-semibold whitespace-nowrap',
      render: (trade) => {
        const pnl = Number(trade.pnl_amount);
        return (
          <span
            className={
              pnl > 0
                ? 'text-[var(--status-profit)]'
                : pnl < 0
                ? 'text-[var(--status-loss)]'
                : 'text-[var(--text-secondary)]'
            }
          >
            {formatSignedCurrency(pnl, currency)}
          </span>
        );
      },
    },
    {
      key: 'adherence_score',
      header: 'Adherence',
      align: 'right',
      sortable: true,
      sortKey: 'adherence_score',
      cellClassName: 'text-right whitespace-nowrap',
      render: (trade) => {
        const score = Number(trade.adherence_score);
        const isDisciplined = score === 100;
        const safeAudit = (Array.isArray(trade.rule_audit) ? trade.rule_audit : []).filter(
          (item): item is RuleAuditItem => Boolean(item) && typeof item === 'object'
        );
        const violatedCount = safeAudit.filter(
          (r) => !r.followed && r.status !== 'na'
        ).length;

        return (
          <div className="inline-flex flex-col items-end gap-0.5">
            <StatusBadge
              tone={isDisciplined ? 'profit' : 'loss'}
              className="font-mono tabular-nums"
            >
              {score.toFixed(0)}%
            </StatusBadge>
            {!isDisciplined && violatedCount > 0 && (
              <span className="text-[10px] font-mono text-[var(--status-loss)]">
                {violatedCount} violated
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (trade) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => openEditTradeModal(trade)}
            aria-label={`Edit ${trade.symbol}`}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={deleting && tradeToDelete?.id === trade.id}
            onClick={() => setTradeToDelete(trade)}
            aria-label={`Delete ${trade.symbol}`}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--status-loss-bg)] hover:text-[var(--status-loss)] transition-colors cursor-pointer"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ),
    },
  ];

  function renderExpandedTrade(trade: Trade) {
    const safeAudit = (Array.isArray(trade.rule_audit) ? trade.rule_audit : []).filter(
      (item): item is RuleAuditItem => Boolean(item) && typeof item === 'object'
    );
    const violated = safeAudit.filter((r) => !r.followed && r.status !== 'na');
    const impliedGross = computePositionPnl({
      direction: trade.direction,
      entryPrice: Number(trade.entry_price),
      exitPrice: Number(trade.exit_price),
      positionSize: Number(trade.position_size),
    }).grossPnl;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Execution Metrics
          </h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
            <div>
              <span className="text-[var(--text-muted)] block">Entry</span>
              <span className="font-mono tabular-nums text-[var(--text-primary)] font-medium">
                {trade.entry_price}
              </span>
            </div>
            <div>
              <span className="text-[var(--text-muted)] block">Exit</span>
              <span className="font-mono tabular-nums text-[var(--text-primary)] font-medium">
                {trade.exit_price}
              </span>
            </div>
            <div>
              <span className="text-[var(--text-muted)] block">Size</span>
              <span className="font-mono tabular-nums text-[var(--text-primary)] font-medium">
                {trade.position_size}
              </span>
            </div>
            <div>
              <span className="text-[var(--text-muted)] block">Price × Size</span>
              <span className="font-mono tabular-nums text-[var(--text-secondary)] font-medium">
                {Number.isFinite(impliedGross)
                  ? formatSignedCurrency(impliedGross, currency)
                  : '—'}
              </span>
            </div>
          </div>

          {trade.notes && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                Notes
              </span>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                {trade.notes}
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Rule Audit Breakdown
            </h4>
            {violated.length > 0 && (
              <span className="text-[11px] font-mono text-[var(--status-loss)]">
                Violated: {violated.map((r) => r.label).join(' · ')}
              </span>
            )}
          </div>

          {safeAudit.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {safeAudit.map((rule, idx) => {
                const meta = rule.kind ? getNodeMeta(rule.kind) : null;
                const NodeIcon = meta?.icon;
                const isNa = rule.status === 'na';
                return (
                  <div
                    key={rule.id || `rule-${idx}`}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs ${
                      isNa
                        ? 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                        : rule.followed
                        ? 'border-[var(--status-profit)]/30 bg-[var(--status-profit-bg)] text-[var(--text-primary)]'
                        : 'border-[var(--status-loss)]/30 bg-[var(--status-loss-bg)] text-[var(--text-primary)]'
                    }`}
                  >
                    {isNa ? (
                      <span className="shrink-0 mt-0.5 font-mono text-[10px] font-bold text-[var(--accent-primary)]">
                        N/A
                      </span>
                    ) : rule.followed ? (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 mt-0.5 text-[var(--status-profit)]"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="h-4 w-4 shrink-0 mt-0.5 text-[var(--status-loss)]"
                        aria-hidden="true"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      {meta && NodeIcon && (
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-bold font-mono uppercase ${meta.badge}`}
                        >
                          <NodeIcon className="h-2.5 w-2.5" aria-hidden="true" />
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
            <p className="text-xs text-[var(--text-muted)] italic">
              No checklist rules recorded for this trade.
            </p>
          )}
        </div>
      </div>
    );
  }

  function renderMobileTradeCard(trade: Trade) {
    const isExpanded = Boolean(expandedTradeIds[trade.id]);
    const pnl = Number(trade.pnl_amount);
    const score = Number(trade.adherence_score);

    return (
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold text-sm text-[var(--text-primary)]">
                {trade.symbol}
              </span>
              <StatusBadge tone={trade.direction === 'Long' ? 'profit' : 'loss'}>
                {trade.direction}
              </StatusBadge>
              <StatusBadge
                tone={
                  trade.result === 'Win'
                    ? 'profit'
                    : trade.result === 'Loss'
                    ? 'loss'
                    : 'neutral'
                }
              >
                {trade.result}
              </StatusBadge>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)] truncate">
              {trade.strategy_name_snapshot} ·{' '}
              <span className="font-mono tabular-nums">
                {new Date(trade.traded_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </p>
          </div>

          <div className="text-right shrink-0">
            <p
              className={`font-mono tabular-nums text-sm font-bold ${
                pnl > 0
                  ? 'text-[var(--status-profit)]'
                  : pnl < 0
                  ? 'text-[var(--status-loss)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {formatSignedCurrency(pnl, currency)}
            </p>
            <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
              Adherence: {score.toFixed(0)}%
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => toggleExpand(trade.id)}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] cursor-pointer"
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isExpanded ? 'Hide Details' : 'View Audit & Details'}
          </button>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditTradeModal(trade)}
              aria-label={`Edit ${trade.symbol}`}
            >
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTradeToDelete(trade)}
              aria-label={`Delete ${trade.symbol}`}
              className="text-[var(--status-loss)] hover:bg-[var(--status-loss-bg)]"
            >
              Delete
            </Button>
          </div>
        </div>

        {isExpanded && (
          <div className="pt-2 border-t border-[var(--border-subtle)]/70">
            {renderExpandedTrade(trade)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        subtitle={subtitle}
        badge={
          <StatusBadge tone="neutral" className="font-mono tabular-nums">
            Showing {filteredTrades.length} of {trades.length}{' '}
            {trades.length === 1 ? 'trade' : 'trades'}
          </StatusBadge>
        }
        actions={
          <>
            <Button
              variant="outline"
              size="md"
              disabled={sortedTrades.length === 0}
              onClick={handleExportExcel}
              leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
              title={
                sortedTrades.length === 0
                  ? 'No trades to export'
                  : 'Download filtered trade history as .xlsx'
              }
            >
              Export Excel
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => openNewTradeModal()}
              leftIcon={<Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />}
            >
              Log Trade
            </Button>
          </>
        }
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--status-loss)]/35 bg-[var(--status-loss-bg)] px-4 py-3 text-sm text-[var(--status-loss)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPI Strip (computed over filteredTrades) */}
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
          tooltip="Total realized profit and loss across the currently filtered trades."
          icon={
            summary.netPnl >= 0 ? (
              <TrendingUp className="h-4 w-4 text-[var(--status-profit)]" />
            ) : (
              <TrendingDown className="h-4 w-4 text-[var(--status-loss)]" />
            )
          }
          subtext={
            <span className="font-mono tabular-nums">
              Across {summary.totalTrades}{' '}
              {summary.totalTrades === 1 ? 'execution' : 'executions'} · PF:{' '}
              {summary.isZeroLossProfit
                ? '∞'
                : summary.profitFactor !== null
                ? summary.profitFactor.toFixed(2)
                : '—'}
            </span>
          }
        />

        <MetricCard
          label="Overall Win Rate"
          value={
            summary.totalTrades > 0 ? `${summary.winRate.toFixed(1)}%` : '—'
          }
          tooltip="Percentage of filtered trades closed with a Win result."
          icon={<Target className="h-4 w-4" />}
          subtext={
            <span className="font-mono tabular-nums">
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
          label="Avg Rule Adherence"
          value={
            summary.totalTrades > 0
              ? `${summary.avgAdherence.toFixed(1)}%`
              : '—'
          }
          tone={
            summary.totalTrades === 0
              ? 'default'
              : summary.avgAdherence >= 85
              ? 'profit'
              : summary.avgAdherence >= 60
              ? 'accent'
              : 'loss'
          }
          tooltip="Mean strategy checklist compliance percentage across filtered trades."
          icon={<ShieldCheck className="h-4 w-4 text-[var(--status-profit)]" />}
          subtext="Mean checklist compliance"
        />

        <MetricCard
          label="Disciplined Win Rate"
          value={
            summary.disciplinedWinRate !== null
              ? `${summary.disciplinedWinRate.toFixed(1)}%`
              : '—'
          }
          tone={summary.disciplinedWinRate !== null ? 'profit' : 'default'}
          tooltip="Win rate specifically on filtered trades that achieved 100% rule adherence."
          icon={<CheckCircle2 className="h-4 w-4 text-[var(--status-profit)]" />}
          subtext={
            <span>
              On {summary.disciplinedTradesCount}{' '}
              {summary.disciplinedTradesCount === 1 ? 'trade' : 'trades'} at 100%
              adherence
            </span>
          }
        />
      </div>

      {/* Filter Bar */}
      <FilterBar
        search={{
          value: filters.search ?? '',
          onChange: (value) => updateFilters({ search: value }),
          label: 'Search',
          placeholder: 'Search symbol, strategy, notes...',
        }}
        dateRange={{
          startDate: filters.startDate ?? '',
          endDate: filters.endDate ?? '',
          onStartDateChange: (val) => {
            setActivePreset(null);
            updateFilters({ startDate: val });
          },
          onEndDateChange: (val) => {
            setActivePreset(null);
            updateFilters({ endDate: val });
          },
          activePreset,
          onPresetSelect: handlePresetSelect,
        }}
        hasActiveFilters={hasActiveFilters}
        onClear={handleResetFilters}
        clearLabel="Reset Filters"
      >
        <Select
          label="Symbol"
          aria-label="Filter by symbol"
          value={filters.symbol ?? 'ALL'}
          onChange={(e) => updateFilters({ symbol: e.target.value })}
          containerClassName="min-w-[130px]"
        >
          <option value="ALL">All Symbols</option>
          {uniqueSymbols.map((sym) => (
            <option key={sym} value={sym}>
              {sym}
            </option>
          ))}
        </Select>

        <Select
          label="Strategy"
          aria-label="Filter by strategy"
          value={filters.strategyId}
          onChange={(e) => updateFilters({ strategyId: e.target.value })}
          containerClassName="min-w-[160px]"
        >
          <option value="ALL">All Strategies</option>
          {strategies.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>

        <Select
          label="Side"
          aria-label="Filter by direction"
          value={filters.direction ?? 'ALL'}
          onChange={(e) =>
            updateFilters({
              direction: e.target.value as 'ALL' | TradeDirection,
            })
          }
          containerClassName="min-w-[120px]"
        >
          <option value="ALL">All Sides</option>
          <option value="Long">Long</option>
          <option value="Short">Short</option>
        </Select>

        <Select
          label="Result"
          aria-label="Filter by result"
          value={filters.result}
          onChange={(e) =>
            updateFilters({ result: e.target.value as 'ALL' | TradeResult })
          }
          containerClassName="min-w-[130px]"
        >
          <option value="ALL">All Results</option>
          <option value="Win">Win</option>
          <option value="Loss">Loss</option>
          <option value="Breakeven">Breakeven</option>
        </Select>

        <Select
          label="Discipline"
          aria-label="Filter by discipline status"
          value={filters.discipline}
          onChange={(e) =>
            updateFilters({
              discipline: e.target.value as 'ALL' | 'FOLLOWED' | 'BROKEN',
            })
          }
          containerClassName="min-w-[150px]"
        >
          <option value="ALL">All Discipline</option>
          <option value="FOLLOWED">100% Followed</option>
          <option value="BROKEN">Rules Broken</option>
        </Select>
      </FilterBar>

      {/* Most Violated Rule Nodes (from authoritative computeAdvancedAnalytics) */}
      {analytics.mostViolatedRules.length > 0 && (
        <section className="rounded-2xl border border-[var(--status-loss)]/25 bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <XCircle
                className="h-4 w-4 text-[var(--status-loss)]"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Most Violated Rule Nodes
              </h2>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              Across {filteredTrades.length} filtered{' '}
              {filteredTrades.length === 1 ? 'trade' : 'trades'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {analytics.mostViolatedRules.slice(0, 6).map((item, idx) => {
              const meta = item.kind ? getNodeMeta(item.kind) : null;
              return (
                <div
                  key={`${item.label}-${idx}`}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[var(--status-loss)]/20 bg-[var(--status-loss-bg)] px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    {meta && (
                      <span
                        className={`inline-flex rounded border px-1.5 py-0.5 text-[9px] font-bold font-mono uppercase ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                    )}
                    <p className="text-[var(--text-primary)] whitespace-pre-wrap break-words">
                      {item.label}
                    </p>
                  </div>
                  <StatusBadge tone="loss" className="font-mono tabular-nums shrink-0">
                    {item.count}x
                  </StatusBadge>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Last 100 Days Visualization Chart & Profit/Loss Day Boxes Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <ChartContainer
          className="xl:col-span-7"
          title="Last 100 Traded Days P&L Curve"
          subtitle="Daily net P&L bars and cumulative curve across traded days (local time, no-trade days skipped)"
        >
          <PnlChart
            points={last100Days}
            currency={currency}
            emptyMessage="No traded days match the current filters."
          />
        </ChartContainer>

        <ChartContainer
          className="xl:col-span-5 flex flex-col justify-between"
          title="100-Day Profit & Loss Grid"
          subtitle="Each box represents 1 traded day (focus or tap a cell to inspect)"
          controls={
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className="text-[var(--status-profit)]">
                {dayBoxSummary.profitDays} Profit
              </span>
              <span className="text-[var(--status-loss)]">
                {dayBoxSummary.lossDays} Loss
              </span>
            </div>
          }
          isEmpty={last100Days.length === 0}
          emptyState={
            <div className="flex items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] py-12 text-xs text-[var(--text-muted)]">
              No traded days to display yet.
            </div>
          }
        >
          <div className="space-y-4">
            <div
              className="grid grid-cols-10 gap-1.5"
              role="grid"
              aria-label="Traded days profit and loss box grid"
            >
              {last100Days.map((day) => {
                const boxClass =
                  day.status === 'profit'
                    ? 'bg-[var(--status-profit)] border-[var(--status-profit)]/70 hover:brightness-110'
                    : day.status === 'loss'
                    ? 'bg-[var(--status-loss)] border-[var(--status-loss)]/70 hover:brightness-110'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-strong)] hover:border-[var(--accent-primary)]';

                const isSelected = inspectedDay?.key === day.key;
                const tooltip = `${day.key}: ${formatSignedCurrency(
                  day.netPnl,
                  currency
                )} (${day.tradeCount} ${day.tradeCount === 1 ? 'trade' : 'trades'})`;

                return (
                  <button
                    key={day.key}
                    type="button"
                    title={tooltip}
                    aria-label={tooltip}
                    onMouseEnter={() => setInspectedDay(day)}
                    onFocus={() => setInspectedDay(day)}
                    onClick={() => setInspectedDay(day)}
                    className={`aspect-square rounded-[4px] border transition cursor-pointer ${boxClass} ${
                      isSelected
                        ? 'ring-2 ring-[var(--accent-primary)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                        : ''
                    }`}
                  />
                );
              })}
            </div>

            <div
              aria-live="polite"
              className="min-h-[28px] flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-mono tabular-nums"
            >
              {inspectedDay ? (
                <>
                  <span className="text-[var(--text-secondary)]">
                    {inspectedDay.key}
                  </span>
                  <span
                    className={
                      inspectedDay.netPnl > 0
                        ? 'font-semibold text-[var(--status-profit)]'
                        : inspectedDay.netPnl < 0
                        ? 'font-semibold text-[var(--status-loss)]'
                        : 'font-semibold text-[var(--text-primary)]'
                    }
                  >
                    {formatSignedCurrency(inspectedDay.netPnl, currency)}
                  </span>
                  <span className="text-[var(--text-muted)]">
                    {inspectedDay.tradeCount}{' '}
                    {inspectedDay.tradeCount === 1 ? 'trade' : 'trades'}
                  </span>
                </>
              ) : (
                <span className="text-[var(--text-muted)] font-sans">
                  Select or focus any day cell to inspect P&amp;L.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-[3px] bg-[var(--status-profit)]" />
                  Profit Day
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-[3px] bg-[var(--status-loss)]" />
                  Loss Day
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-[3px] bg-[var(--bg-elevated)] border border-[var(--border-strong)]" />
                  Breakeven
                </span>
              </div>
              <span className="font-mono tabular-nums text-[var(--text-muted)]">
                {last100Days.length} traded{' '}
                {last100Days.length === 1 ? 'day' : 'days'}
              </span>
            </div>
          </div>
        </ChartContainer>
      </div>

      {/* Trade History DataTable (with sorting, pagination, expandable details, and mobile cards) */}
      <DataTable
        data={paginatedTrades}
        columns={columns}
        getRowKey={(trade) => trade.id}
        sortField={sortField}
        sortDirection={sortDirection}
        onSort={handleSort}
        expandedRowIds={expandedTradeIds}
        renderExpandedRow={renderExpandedTrade}
        renderMobileCard={renderMobileTradeCard}
        page={safePage}
        pageSize={PAGE_SIZE}
        totalItems={sortedTrades.length}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            title={
              trades.length === 0
                ? 'No trades logged yet'
                : 'No trades match your current filters'
            }
            description={
              trades.length === 0
                ? 'Click "Log Trade" to record your first execution and strategy rule audit.'
                : 'Try adjusting your search, date range, symbol, or discipline filters.'
            }
            action={
              trades.length === 0 ? (
                <Button
                  variant="primary"
                  onClick={() => openNewTradeModal()}
                  leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                >
                  Log First Trade
                </Button>
              ) : (
                <Button variant="secondary" onClick={handleResetFilters}>
                  Reset Filters
                </Button>
              )
            }
          />
        }
      />

      <ConfirmDialog
        open={Boolean(tradeToDelete)}
        onClose={() => {
          if (!deleting) setTradeToDelete(null);
        }}
        onConfirm={handleConfirmDeleteTrade}
        title="Delete Trade Execution"
        description={
          tradeToDelete
            ? `Permanently delete ${tradeToDelete.symbol} (${tradeToDelete.direction}) from ${new Date(
                tradeToDelete.traded_at
              ).toLocaleDateString()}? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Trade"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
