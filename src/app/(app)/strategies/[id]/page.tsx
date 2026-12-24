'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckSquare,
  Edit3,
  GitBranch,
  ListChecks,
  Pencil,
  Plus,
  Square,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  getStrategySummary,
  parseStrategyRules,
  toChecklistRules,
} from '@/lib/strategyAdapter';
import {
  applyRuleAuditChange,
  computeAdherenceScore,
  computeUnifiedTradeSummary,
  formatSignedCurrency,
  sortTradesByDateDesc,
} from '@/lib/trading';
import { useAppContext } from '@/components/AppProvider';
import FlowChecklistTree from '@/components/FlowChecklistTree';
import {
  Button,
  EmptyState,
  MetricCard,
  PageHeader,
  StatusBadge,
} from '@/components/ui';

export default function StrategyDetailPage() {
  const params = useParams<{ id: string }>();
  const {
    strategies,
    trades,
    profile,
    openNewTradeModal,
    openEditTradeModal,
  } = useAppContext();
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [viewTab, setViewTab] = useState<'checklist' | 'flowchart'>('checklist');

  const currency = profile?.default_currency ?? 'USD';
  const strategy = strategies.find((s) => s.id === params.id);

  const parsed = useMemo(
    () =>
      strategy
        ? parseStrategyRules(strategy.rules, strategy.is_active)
        : null,
    [strategy]
  );

  const summary = useMemo(
    () => (strategy ? getStrategySummary(strategy) : null),
    [strategy]
  );

  const checklist = useMemo(
    () => (strategy ? toChecklistRules(strategy) : []),
    [strategy]
  );

  const associatedTrades = useMemo(
    () =>
      strategy
        ? sortTradesByDateDesc(
            trades.filter((t) => t.strategy_id === strategy.id)
          )
        : [],
    [strategy, trades]
  );

  const tradeSummary = useMemo(
    () => computeUnifiedTradeSummary(associatedTrades),
    [associatedTrades]
  );

  const auditItems = useMemo(
    () =>
      checklist.map((r) => ({
        id: r.id,
        label: r.label,
        followed: Boolean(checkedIds[r.id]),
        status: (checkedIds[r.id] ? 'followed' : 'violated') as
          | 'followed'
          | 'violated',
        required: r.required,
        parentId: r.parentId ?? null,
        subOperator: r.subOperator,
      })),
    [checklist, checkedIds]
  );

  const requiredChecklist = useMemo(
    () => checklist.filter((r) => r.required !== false),
    [checklist]
  );

  const followedCount = useMemo(
    () => requiredChecklist.filter((r) => Boolean(checkedIds[r.id])).length,
    [requiredChecklist, checkedIds]
  );

  const adherenceScore = useMemo(() => {
    if (checklist.length === 0) return 100;
    return computeAdherenceScore(auditItems);
  }, [checklist.length, auditItems]);

  function handleToggleRule(ruleId: string) {
    const nextStatus = checkedIds[ruleId] ? 'violated' : 'followed';
    const updated = applyRuleAuditChange(auditItems, ruleId, nextStatus);
    const nextMap: Record<string, boolean> = {};
    for (const item of updated) {
      if (item.followed) nextMap[item.id] = true;
    }
    setCheckedIds(nextMap);
  }

  if (!strategy || !parsed || !summary) {
    return (
      <EmptyState
        title="Strategy not found"
        description="This playbook may have been deleted or not saved yet."
        action={
          <Link href="/strategies">
            <Button
              variant="secondary"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Back to Strategy Library
            </Button>
          </Link>
        }
      />
    );
  }

  const hasFlowchart = parsed.legacyFlowNodes.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        backHref="/strategies"
        backLabel="Strategy Library"
        title={strategy.name}
        subtitle={strategy.description ?? undefined}
        badge={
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
        }
        actions={
          <>
            <Link href={`/strategies?edit=${strategy.id}`}>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={
                  <Pencil
                    className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                }
              >
                Edit Strategy
              </Button>
            </Link>
            <Button
              variant="primary"
              size="sm"
              onClick={() => openNewTradeModal(strategy.id)}
              leftIcon={<Plus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />}
            >
              Log Trade
            </Button>
          </>
        }
      />

      {/* Strategy Metadata Pills */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono text-[var(--text-secondary)]">
        <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1">
          {summary.instrument}
        </span>
        <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1">
          {summary.session}
        </span>
        <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1">
          HTF {summary.higherTimeframe} · Entry {summary.entryTimeframe}
        </span>
        <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[var(--accent-primary)]">
          {summary.ruleCount} {summary.ruleCount === 1 ? 'rule' : 'rules'}
        </span>
      </div>

      {/* Associated Performance Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Logged Trades"
          value={tradeSummary.totalTrades}
          subtext={
            <span className="font-mono tabular-nums">
              {tradeSummary.winCount}W · {tradeSummary.lossCount}L ·{' '}
              {tradeSummary.breakevenCount}BE
            </span>
          }
        />
        <MetricCard
          label={`Strategy Net P&L (${currency})`}
          value={formatSignedCurrency(tradeSummary.netPnl, currency)}
          tone={
            tradeSummary.netPnl > 0
              ? 'profit'
              : tradeSummary.netPnl < 0
              ? 'loss'
              : 'default'
          }
          icon={
            tradeSummary.netPnl >= 0 ? (
              <TrendingUp className="h-4 w-4 text-[var(--status-profit)]" />
            ) : (
              <TrendingDown className="h-4 w-4 text-[var(--status-loss)]" />
            )
          }
          subtext={
            tradeSummary.totalTrades > 0
              ? `Win rate: ${tradeSummary.winRate.toFixed(1)}%`
              : 'No trades logged yet'
          }
        />
        <MetricCard
          label="Avg Rule Adherence"
          value={
            tradeSummary.totalTrades > 0
              ? `${tradeSummary.avgAdherence.toFixed(1)}%`
              : '—'
          }
          tone={
            tradeSummary.totalTrades === 0
              ? 'default'
              : tradeSummary.avgAdherence >= 85
              ? 'profit'
              : 'accent'
          }
          subtext={`${tradeSummary.disciplinedTradesCount} fully disciplined trades`}
        />
      </div>

      {/* View Switcher if legacy flowchart exists */}
      {hasFlowchart && (
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          <button
            type="button"
            aria-pressed={viewTab === 'checklist'}
            onClick={() => setViewTab('checklist')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              viewTab === 'checklist'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
            Pre-Trade Checklist
          </button>
          <button
            type="button"
            aria-pressed={viewTab === 'flowchart'}
            onClick={() => setViewTab('flowchart')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              viewTab === 'flowchart'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            Legacy Flowchart View
          </button>
        </div>
      )}

      {/* Checklist View */}
      {viewTab === 'checklist' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Pre-Trade Execution Checklist
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Verify each condition manually before entering a position. Linked sub-rules auto-propagate to parent rules.
              </p>
            </div>

            {checklist.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    for (const r of checklist) next[r.id] = true;
                    setCheckedIds(next);
                  }}
                  className="text-xs font-medium text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] cursor-pointer"
                >
                  Check All
                </button>
                <span className="text-[var(--border-strong)]">|</span>
                <button
                  type="button"
                  onClick={() => setCheckedIds({})}
                  className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Reset
                </button>
                <StatusBadge
                  tone={adherenceScore === 100 ? 'profit' : 'accent'}
                  className="ml-1 font-mono tabular-nums"
                >
                  {followedCount}/{requiredChecklist.length} ({adherenceScore}%)
                </StatusBadge>
              </div>
            )}
          </div>

          {checklist.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--text-secondary)]">
              This strategy has no rules yet. Click &ldquo;Edit Strategy&rdquo; to add conditions.
            </div>
          ) : (
            <div className="p-5 space-y-2.5">
              {checklist.map((rule) => {
                const isChecked = Boolean(checkedIds[rule.id]);
                const isSubRule = Boolean(rule.parentId);
                return (
                  <button
                    key={rule.id}
                    type="button"
                    aria-pressed={isChecked}
                    onClick={() => handleToggleRule(rule.id)}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                      isSubRule
                        ? 'w-[calc(100%-1.25rem)] sm:w-[calc(100%-1.75rem)] ml-5 sm:ml-7 border-l-2 border-l-[var(--accent-primary)]/50'
                        : 'w-full'
                    } ${
                      isChecked
                        ? 'border-[var(--status-profit)]/45 bg-[var(--status-profit-bg)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      {isChecked ? (
                        <CheckSquare
                          className="h-4 w-4 shrink-0 text-[var(--status-profit)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Square
                          className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                      )}
                      {isSubRule && (
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-mono uppercase text-[var(--text-secondary)] shrink-0">
                          SUB
                        </span>
                      )}
                      <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-mono uppercase text-[var(--accent-primary)] shrink-0">
                        {rule.category?.replace('_', ' ') ?? rule.kind ?? 'rule'}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase shrink-0 ${
                          rule.required === false
                            ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                            : 'border-[var(--accent-primary)]/35 bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        }`}
                      >
                        {rule.required === false ? 'Optional' : 'Required'}
                      </span>
                      <span className="text-sm text-[var(--text-primary)] break-words">
                        {rule.label}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-mono uppercase ${
                        isChecked
                          ? 'text-[var(--status-profit)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {isChecked ? 'Checked' : 'Pending'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Legacy Flowchart View */}
      {viewTab === 'flowchart' && hasFlowchart && (
        <FlowChecklistTree
          strategy={{
            ...strategy,
            rules: parsed.legacyFlowNodes,
          }}
          onLogTrade={() => openNewTradeModal(strategy.id)}
        />
      )}

      {/* Associated Trades List */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Associated Trades
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Executions recorded under {strategy.name}
            </p>
          </div>
          <Link
            href="/trades"
            className="text-xs font-medium text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] transition-colors"
          >
            View All in Trade Journal
          </Link>
        </div>

        {associatedTrades.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              No trades logged with this strategy yet.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openNewTradeModal(strategy.id)}
              leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Log First Trade for This Strategy
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {associatedTrades.slice(0, 10).map((trade) => {
              const pnl = Number(trade.pnl_amount);
              return (
                <div
                  key={trade.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--bg-elevated)]/50 transition-colors"
                >
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="font-mono font-semibold text-sm text-[var(--text-primary)]">
                      {trade.symbol}
                    </span>
                    <StatusBadge
                      tone={trade.direction === 'Long' ? 'profit' : 'loss'}
                    >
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
                    <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                      {new Date(trade.traded_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <StatusBadge
                      tone={Number(trade.adherence_score) === 100 ? 'profit' : 'loss'}
                      className="font-mono tabular-nums"
                    >
                      {Number(trade.adherence_score).toFixed(0)}%
                    </StatusBadge>
                    <span
                      className={`font-mono tabular-nums text-sm font-semibold ${
                        pnl > 0
                          ? 'text-[var(--status-profit)]'
                          : pnl < 0
                          ? 'text-[var(--status-loss)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {formatSignedCurrency(pnl, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditTradeModal(trade)}
                      aria-label={`Edit ${trade.symbol}`}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
