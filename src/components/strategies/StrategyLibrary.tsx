'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArchiveRestore,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Layers,
  Plus,
  Power,
  Search,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  createStrategy,
  deleteStrategy,
  updateStrategy,
} from '@/lib/db/journal';
import {
  getStrategySummary,
  parseStrategyRules,
  serializeStrategyV2,
} from '@/lib/strategyAdapter';
import {
  computeAdvancedAnalytics,
  formatSignedCurrency,
  type BreakdownPerformanceRow,
} from '@/lib/trading';
import type { Strategy, StrategyStatus } from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  PageHeader,
  StatusBadge,
  useToast,
} from '@/components/ui';

interface StrategyLibraryProps {
  onCreateNew: () => void;
  onEditStrategy: (strategy: Strategy) => void;
}

type StatusFilter = 'non_archived' | 'all' | 'active' | 'draft' | 'archived';

export default function StrategyLibrary({
  onCreateNew,
  onEditStrategy,
}: StrategyLibraryProps) {
  const { userId, profile, strategies, setStrategies, trades, setTrades } =
    useAppContext();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>('non_archived');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [strategyToDelete, setStrategyToDelete] = useState<Strategy | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currency = profile?.default_currency ?? 'USD';

  const strategyPerformanceMap = useMemo(() => {
    const analytics = computeAdvancedAnalytics(trades);
    const map = new Map<string, BreakdownPerformanceRow>();
    for (const row of analytics.strategyPerformance) {
      map.set(row.key, row);
    }
    return map;
  }, [trades]);

  const enriched = useMemo(
    () =>
      strategies.map((s) => ({
        strategy: s,
        summary: getStrategySummary(s),
        perf: strategyPerformanceMap.get(s.id) ?? null,
      })),
    [strategies, strategyPerformanceMap]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ strategy, summary }) => {
      if (statusFilter === 'non_archived' && summary.status === 'archived') {
        return false;
      }
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'non_archived' &&
        summary.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = `${strategy.name} ${strategy.description ?? ''} ${summary.instrument} ${summary.session} ${summary.strategyCategory}`.toLowerCase();
      return hay.includes(q);
    });
  }, [enriched, search, statusFilter]);

  async function handleDuplicate(strategy: Strategy) {
    setBusyId(strategy.id);
    setError(null);
    try {
      const supabase = createClient();
      const parsed = parseStrategyRules(strategy.rules, strategy.is_active);
      const copyDoc = serializeStrategyV2({
        ...parsed.doc,
        status: 'draft',
      });
      const created = await createStrategy(supabase, userId, {
        name: `${strategy.name} (Copy)`,
        description: strategy.description,
        is_active: false,
        rules: copyDoc,
      });
      setStrategies((prev) => [created, ...prev]);
      toast.success(
        'Strategy duplicated',
        `Created draft copy "${created.name}".`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to duplicate strategy.';
      setError(msg);
      toast.error('Duplicate failed', msg);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSetStatus(
    strategy: Strategy,
    nextStatus: StrategyStatus
  ) {
    setBusyId(strategy.id);
    setError(null);
    try {
      const supabase = createClient();
      const parsed = parseStrategyRules(strategy.rules, strategy.is_active);
      const nextDoc = serializeStrategyV2({
        ...parsed.doc,
        status: nextStatus,
      });
      const updated = await updateStrategy(supabase, userId, strategy.id, {
        name: strategy.name,
        description: strategy.description,
        is_active: nextStatus === 'active',
        rules: nextDoc,
      });
      setStrategies((prev) =>
        prev.map((s) => (s.id === strategy.id ? updated : s))
      );
      const actionLabel =
        nextStatus === 'active'
          ? 'activated'
          : nextStatus === 'archived'
          ? 'archived'
          : 'moved to draft';
      toast.success('Strategy updated', `"${strategy.name}" ${actionLabel}.`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to update strategy status.';
      setError(msg);
      toast.error('Update failed', msg);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDeleteStrategy() {
    if (!strategyToDelete) return;
    const target = strategyToDelete;
    setDeleting(true);
    setError(null);
    try {
      const supabase = createClient();
      await deleteStrategy(supabase, userId, target.id);
      setStrategies((prev) => prev.filter((s) => s.id !== target.id));
      setTrades((prev) =>
        prev.map((t) =>
          t.strategy_id === target.id ? { ...t, strategy_id: null } : t
        )
      );
      toast.success(
        'Strategy deleted',
        `"${target.name}" deleted. Existing trades keep their strategy name snapshot.`
      );
      setStrategyToDelete(null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to delete strategy.';
      setError(msg);
      toast.error('Delete failed', msg);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Strategy Library"
        subtitle="Build, organize, and activate rule-based trading playbooks."
        actions={
          <Button
            variant="primary"
            size="md"
            onClick={onCreateNew}
            leftIcon={<Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />}
          >
            Create Strategy
          </Button>
        }
      />

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--status-loss)]/35 bg-[var(--status-loss-bg)] px-4 py-3 text-sm text-[var(--status-loss)]"
        >
          {error}
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex-1">
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by strategy name, instrument, session, or category..."
            aria-label="Search strategies"
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        <div
          role="group"
          aria-label="Filter strategies by status"
          className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1"
        >
          {(
            [
              { id: 'non_archived', label: 'Library' },
              { id: 'active', label: 'Active' },
              { id: 'draft', label: 'Drafts' },
              { id: 'archived', label: 'Archived' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={statusFilter === tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Strategy Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-6 w-6" />}
          title={
            strategies.length === 0
              ? 'No strategies created yet'
              : 'No strategies match your filter'
          }
          description={
            strategies.length === 0
              ? 'Create your first rule-based strategy using the 5-step checklist builder or conditional logic editor.'
              : 'Try clearing your search query or switching status tabs.'
          }
          action={
            strategies.length === 0 ? (
              <Button
                variant="primary"
                onClick={onCreateNew}
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              >
                Create First Strategy
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('non_archived');
                }}
              >
                Reset Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(({ strategy, summary, perf }) => {
            const isBusy = busyId === strategy.id;
            const updatedLabel = strategy.updated_at
              ? new Date(strategy.updated_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : '—';
            const tradeCount = perf?.trades ?? 0;
            const netPnl = perf?.netPnl ?? 0;

            return (
              <article
                key={strategy.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 hover:border-[var(--accent-primary)]/50 transition-colors"
              >
                <div className="space-y-3">
                  {/* Title + Status */}
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/strategies/${strategy.id}`}
                      prefetch={true}
                      className="text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors line-clamp-1"
                    >
                      {strategy.name}
                    </Link>

                    <StatusBadge
                      tone={
                        summary.status === 'active'
                          ? 'active'
                          : summary.status === 'archived'
                          ? 'archived'
                          : 'draft'
                      }
                      className="uppercase font-mono text-[10px]"
                    >
                      {summary.status}
                    </StatusBadge>
                  </div>

                  {/* Description */}
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 min-h-[2rem]">
                    {strategy.description || 'No description provided.'}
                  </p>

                  {/* Trade Count & Net P&L Badge */}
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="neutral" className="font-mono tabular-nums">
                      {tradeCount} {tradeCount === 1 ? 'trade' : 'trades'}
                    </StatusBadge>
                    {tradeCount > 0 && (
                      <StatusBadge
                        tone={
                          netPnl > 0 ? 'profit' : netPnl < 0 ? 'loss' : 'neutral'
                        }
                        className="font-mono tabular-nums"
                      >
                        {formatSignedCurrency(netPnl, currency)}
                      </StatusBadge>
                    )}
                  </div>

                  {/* Metadata Grid */}
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        Instrument
                      </span>
                      <span className="font-mono font-medium text-[var(--text-primary)] truncate block">
                        {summary.instrument}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        Session
                      </span>
                      <span className="font-medium text-[var(--text-primary)] truncate block">
                        {summary.session}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        Timeframes
                      </span>
                      <span className="font-mono text-[var(--text-secondary)] truncate block">
                        {summary.higherTimeframe} / {summary.entryTimeframe}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] block">
                        Rules
                      </span>
                      <span className="font-mono font-semibold text-[var(--accent-primary)]">
                        {summary.ruleCount}{' '}
                        {summary.ruleCount === 1 ? 'rule' : 'rules'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer & Actions */}
                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] space-y-3">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Updated {updatedLabel}
                    </span>
                    <span className="font-mono uppercase text-[10px] text-[var(--text-secondary)]">
                      {summary.mode}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/strategies/${strategy.id}`}
                        prefetch={true}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/50 px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors"
                      >
                        <ExternalLink
                          className="h-3 w-3 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                        Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => onEditStrategy(strategy)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/50 px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDuplicate(strategy)}
                        title="Duplicate strategy"
                        aria-label={`Duplicate ${strategy.name}`}
                        className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      {summary.status !== 'archived' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleSetStatus(
                              strategy,
                              summary.status === 'active' ? 'draft' : 'active'
                            )
                          }
                          title={
                            summary.status === 'active'
                              ? 'Deactivate (move to draft)'
                              : 'Activate strategy'
                          }
                          aria-label={
                            summary.status === 'active'
                              ? `Deactivate ${strategy.name}`
                              : `Activate ${strategy.name}`
                          }
                          className={`rounded-lg p-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
                            summary.status === 'active'
                              ? 'text-[var(--status-profit)] hover:bg-[var(--status-profit-bg)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-primary)]'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleSetStatus(
                            strategy,
                            summary.status === 'archived' ? 'draft' : 'archived'
                          )
                        }
                        title={
                          summary.status === 'archived'
                            ? 'Restore from archive'
                            : 'Archive strategy'
                        }
                        aria-label={
                          summary.status === 'archived'
                            ? `Restore ${strategy.name}`
                            : `Archive ${strategy.name}`
                        }
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--status-warn)] disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        {summary.status === 'archived' ? (
                          <ArchiveRestore
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setStrategyToDelete(strategy)}
                        title="Delete strategy"
                        aria-label={`Delete ${strategy.name}`}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--status-loss-bg)] hover:text-[var(--status-loss)] disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(strategyToDelete)}
        onClose={() => {
          if (!deleting) setStrategyToDelete(null);
        }}
        onConfirm={handleConfirmDeleteStrategy}
        title="Delete Strategy"
        description={
          strategyToDelete
            ? `Permanently delete "${strategyToDelete.name}"? Existing trades linked to this strategy will retain their strategy name snapshot with strategy_id cleared (set to null).`
            : ''
        }
        confirmLabel="Delete Strategy"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
