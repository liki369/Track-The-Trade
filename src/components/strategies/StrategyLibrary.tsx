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
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { createStrategy, updateStrategy } from '@/lib/db/journal';
import {
  getStrategySummary,
  parseStrategyRules,
  serializeStrategyV2,
} from '@/lib/strategyAdapter';
import type { Strategy, StrategyStatus } from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';

interface StrategyLibraryProps {
  onCreateNew: () => void;
  onEditStrategy: (strategy: Strategy) => void;
}

type StatusFilter = 'non_archived' | 'all' | 'active' | 'draft' | 'archived';

export default function StrategyLibrary({
  onCreateNew,
  onEditStrategy,
}: StrategyLibraryProps) {
  const { userId, strategies, setStrategies } = useAppContext();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>('non_archived');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const enriched = useMemo(
    () =>
      strategies.map((s) => ({
        strategy: s,
        summary: getStrategySummary(s),
      })),
    [strategies]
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
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to duplicate strategy.'
      );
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
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to update strategy status.'
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F3F5F4]">
            Strategy Library
          </h1>
          <p className="text-sm text-[#A3ADAC] mt-1">
            Build, organize, and activate rule-based trading playbooks.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-2 rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] px-4 py-2.5 text-sm font-semibold text-[#090D0E] transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Create Strategy
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-3.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#697776] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by strategy name, instrument, session, or category..."
            aria-label="Search strategies"
            className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] pl-10 pr-4 py-2 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
          />
        </div>

        <div
          role="group"
          aria-label="Filter strategies by status"
          className="flex flex-wrap gap-1 rounded-xl border border-[#1A4040] bg-[#090D0E] p-1"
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
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#EDCB5C] text-[#090D0E]'
                  : 'text-[#A3ADAC] hover:text-[#F3F5F4]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Strategy Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1A4040] bg-[#111A1A] p-12 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#1A4040] bg-[#172222] text-[#EDCB5C]">
            <Layers className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-semibold text-[#F3F5F4]">
              {strategies.length === 0
                ? 'No strategies created yet'
                : 'No strategies match your filter'}
            </p>
            <p className="text-xs text-[#A3ADAC] max-w-md mx-auto">
              {strategies.length === 0
                ? 'Create your first rule-based strategy using the 5-step checklist builder or conditional logic editor.'
                : 'Try clearing your search query or switching status tabs.'}
            </p>
          </div>
          {strategies.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-2 rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] px-4 py-2 text-sm font-semibold text-[#090D0E] transition cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create First Strategy
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(({ strategy, summary }) => {
            const isBusy = busyId === strategy.id;
            const updatedLabel = strategy.updated_at
              ? new Date(strategy.updated_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : '—';

            return (
              <article
                key={strategy.id}
                className="flex flex-col justify-between rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 hover:border-[#EDCB5C]/50 transition"
              >
                <div className="space-y-3">
                  {/* Title + Status */}
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/strategies/${strategy.id}`}
                      prefetch={true}
                      className="text-base font-semibold text-[#F3F5F4] hover:text-[#EDCB5C] transition line-clamp-1"
                    >
                      {strategy.name}
                    </Link>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase border ${
                        summary.status === 'active'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                          : summary.status === 'archived'
                          ? 'border-[#1A4040] bg-[#0E1415] text-[#697776]'
                          : 'border-[#EDCB5C]/40 bg-[#EDCB5C]/10 text-[#EDCB5C]'
                      }`}
                    >
                      {summary.status}
                    </span>
                  </div>

                  {/* Description */}
                  <p className="text-xs text-[#A3ADAC] line-clamp-2 min-h-[2rem]">
                    {strategy.description || 'No description provided.'}
                  </p>

                  {/* Metadata Grid */}
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#1A4040]/60 bg-[#0E1415] p-3 text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#697776] block">
                        Instrument
                      </span>
                      <span className="font-mono font-medium text-[#F3F5F4] truncate block">
                        {summary.instrument}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#697776] block">
                        Session
                      </span>
                      <span className="font-medium text-[#F3F5F4] truncate block">
                        {summary.session}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#697776] block">
                        Timeframes
                      </span>
                      <span className="font-mono text-[#A3ADAC] truncate block">
                        {summary.higherTimeframe} / {summary.entryTimeframe}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#697776] block">
                        Rules
                      </span>
                      <span className="font-mono font-semibold text-[#EDCB5C]">
                        {summary.ruleCount}{' '}
                        {summary.ruleCount === 1 ? 'rule' : 'rules'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer & Actions */}
                <div className="mt-4 pt-3 border-t border-[#1A4040]/60 space-y-3">
                  <div className="flex items-center justify-between text-[11px] text-[#697776]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Updated {updatedLabel}
                    </span>
                    <span className="font-mono uppercase text-[10px] text-[#A3ADAC]">
                      {summary.mode}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/strategies/${strategy.id}`}
                        prefetch={true}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#1A4040] bg-[#172222] hover:border-[#EDCB5C]/50 px-2.5 py-1.5 text-xs font-medium text-[#F3F5F4] transition"
                      >
                        <ExternalLink className="h-3 w-3 text-[#EDCB5C]" />
                        Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => onEditStrategy(strategy)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#1A4040] bg-[#0E1415] hover:border-[#EDCB5C]/50 px-2.5 py-1.5 text-xs font-medium text-[#A3ADAC] hover:text-[#F3F5F4] transition cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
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
                        className="rounded-lg p-1.5 text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] disabled:opacity-40 transition cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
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
                          className={`rounded-lg p-1.5 transition cursor-pointer disabled:opacity-40 ${
                            summary.status === 'active'
                              ? 'text-emerald-400 hover:bg-emerald-500/10'
                              : 'text-[#A3ADAC] hover:bg-[#172222] hover:text-[#EDCB5C]'
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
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
                        className="rounded-lg p-1.5 text-[#697776] hover:bg-[#172222] hover:text-amber-300 disabled:opacity-40 transition cursor-pointer"
                      >
                        {summary.status === 'archived' ? (
                          <ArchiveRestore className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
