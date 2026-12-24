'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { createTrade, updateTrade } from '@/lib/db/journal';
import { getStrategySummary, toChecklistRules } from '@/lib/strategyAdapter';
import {
  applyRuleAuditChange,
  checkResultPnlMismatch,
  computeAdherenceScore,
  computePositionPnl,
  computeRiskRewardRatio,
  formatSignedCurrency,
  sortTradesByDateDesc,
} from '@/lib/trading';
import type {
  RuleAuditItem,
  RuleAuditStatus,
  SaveTradeInput,
  Strategy,
  Trade,
  TradeDirection,
  TradeResult,
} from '@/types/journal';
import { useAppContext } from '@/components/AppProvider';
import {
  Button,
  Input,
  Modal,
  Select,
  StatusBadge,
  useToast,
} from '@/components/ui';

interface TradeModalProps {
  isOpen: boolean;
  editingTrade: Trade | null;
  preselectedStrategyId?: string;
  onClose: () => void;
}

function toLocalDateTimeInput(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) {
    return toLocalDateTimeInput();
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function buildInitialAuditFromStrategy(strategy: Strategy | null): RuleAuditItem[] {
  if (!strategy) return [];
  return toChecklistRules(strategy, { tradeLoggingOnly: true }).map((r) => ({
    id: r.id,
    label: r.label,
    followed: false,
    status: 'violated' as RuleAuditStatus,
    kind: r.kind,
    category: r.category,
    required: r.required,
    parentId: r.parentId ?? null,
    subOperator: r.subOperator,
  }));
}

function getRuleStatus(item: RuleAuditItem): RuleAuditStatus {
  if (item.status === 'na') return 'na';
  return item.followed ? 'followed' : 'violated';
}

export default function TradeModal({
  isOpen,
  editingTrade,
  preselectedStrategyId,
  onClose,
}: TradeModalProps) {
  const { userId, strategies, profile, setTrades } = useAppContext();
  const toast = useToast();

  const selectableStrategies = useMemo(
    () =>
      strategies.filter((s) => {
        const status = getStrategySummary(s).status;
        if (editingTrade && editingTrade.strategy_id === s.id) return true;
        return status !== 'archived';
      }),
    [strategies, editingTrade]
  );

  const activeStrategies = useMemo(
    () => selectableStrategies.filter((s) => s.is_active),
    [selectableStrategies]
  );

  const availableStrategies = useMemo(
    () => (activeStrategies.length > 0 ? activeStrategies : selectableStrategies),
    [activeStrategies, selectableStrategies]
  );

  const defaultStrategy = useMemo(() => {
    if (preselectedStrategyId) {
      const pre = strategies.find((s) => s.id === preselectedStrategyId);
      if (pre) return pre;
    }
    return availableStrategies[0] ?? null;
  }, [preselectedStrategyId, strategies, availableStrategies]);

  const [strategyId, setStrategyId] = useState<string>(
    editingTrade
      ? editingTrade.strategy_id || ''
      : defaultStrategy
      ? defaultStrategy.id
      : ''
  );
  const [symbol, setSymbol] = useState(editingTrade ? editingTrade.symbol : '');
  const [direction, setDirection] = useState<TradeDirection>(
    editingTrade ? editingTrade.direction : 'Long'
  );
  const [entryPrice, setEntryPrice] = useState(
    editingTrade ? String(editingTrade.entry_price) : ''
  );
  const [exitPrice, setExitPrice] = useState(
    editingTrade ? String(editingTrade.exit_price) : ''
  );
  const [positionSize, setPositionSize] = useState(
    editingTrade ? String(editingTrade.position_size) : ''
  );
  const [pnlAmount, setPnlAmount] = useState(
    editingTrade ? String(editingTrade.pnl_amount) : ''
  );
  const [result, setResult] = useState<TradeResult>(
    editingTrade ? editingTrade.result : 'Win'
  );
  const [tradedAt, setTradedAt] = useState(
    editingTrade
      ? toLocalDateTimeInput(editingTrade.traded_at)
      : toLocalDateTimeInput()
  );
  const [notes, setNotes] = useState(editingTrade?.notes || '');

  // Local-only helper inputs (not persisted as separate DB columns)
  const [feeInput, setFeeInput] = useState('');
  const [plannedStopLoss, setPlannedStopLoss] = useState('');
  const [plannedTakeProfit, setPlannedTakeProfit] = useState('');

  const [ruleAudit, setRuleAudit] = useState<RuleAuditItem[]>(() => {
    if (editingTrade) {
      return Array.isArray(editingTrade.rule_audit)
        ? editingTrade.rule_audit.map((r) => ({
            ...r,
            status: getRuleStatus(r),
          }))
        : [];
    }
    return buildInitialAuditFromStrategy(defaultStrategy);
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function handleStrategyChange(nextId: string) {
    setStrategyId(nextId);
    const found: Strategy | undefined = strategies.find((s) => s.id === nextId);
    setRuleAudit(buildInitialAuditFromStrategy(found ?? null));
  }

  function setRuleStatus(ruleId: string, nextStatus: RuleAuditStatus) {
    setRuleAudit((prev) => applyRuleAuditChange(prev, ruleId, nextStatus));
  }

  function setAllRules(status: 'followed' | 'violated') {
    setRuleAudit((prev) =>
      prev.map((item) => ({
        ...item,
        status,
        followed: status === 'followed',
      }))
    );
  }

  const adherenceScore = useMemo(
    () => computeAdherenceScore(ruleAudit),
    [ruleAudit]
  );

  const applicableCount = useMemo(
    () =>
      ruleAudit.filter(
        (r) => getRuleStatus(r) !== 'na' && r.required !== false
      ).length,
    [ruleAudit]
  );

  const followedCount = useMemo(
    () =>
      ruleAudit.filter(
        (r) => getRuleStatus(r) === 'followed' && r.required !== false
      ).length,
    [ruleAudit]
  );

  const currencyCode = profile?.default_currency ?? 'USD';

  const canComputePnl = useMemo(() => {
    const e = Number(entryPrice);
    const x = Number(exitPrice);
    const s = Number(positionSize);
    return (
      entryPrice.trim() !== '' &&
      exitPrice.trim() !== '' &&
      positionSize.trim() !== '' &&
      Number.isFinite(e) &&
      Number.isFinite(x) &&
      Number.isFinite(s) &&
      s > 0
    );
  }, [entryPrice, exitPrice, positionSize]);

  const pnlPreview = useMemo(() => {
    if (!canComputePnl) return null;
    const parsedFees = feeInput.trim() === '' ? 0 : Number(feeInput);
    return computePositionPnl({
      direction,
      entryPrice: Number(entryPrice),
      exitPrice: Number(exitPrice),
      positionSize: Number(positionSize),
      fees: Number.isFinite(parsedFees) ? parsedFees : 0,
    });
  }, [canComputePnl, direction, entryPrice, exitPrice, positionSize, feeInput]);

  const riskRewardPreview = useMemo(() => {
    const e = Number(entryPrice);
    const x = Number(exitPrice);
    const sl = plannedStopLoss.trim() === '' ? null : Number(plannedStopLoss);
    const tp = plannedTakeProfit.trim() === '' ? null : Number(plannedTakeProfit);
    if (!Number.isFinite(e) || entryPrice.trim() === '' || sl === null) {
      return { plannedRR: null, realizedRR: null };
    }
    return computeRiskRewardRatio({
      direction,
      entryPrice: e,
      exitPrice: exitPrice.trim() !== '' && Number.isFinite(x) ? x : Number.NaN,
      stopLoss: sl,
      takeProfit: tp,
    });
  }, [direction, entryPrice, exitPrice, plannedStopLoss, plannedTakeProfit]);

  const resultMismatchWarning = useMemo(() => {
    if (pnlAmount.trim() === '') return null;
    const parsedPnl = Number(pnlAmount);
    if (!Number.isFinite(parsedPnl)) return null;
    return checkResultPnlMismatch(result, parsedPnl);
  }, [result, pnlAmount]);

  function handleAutoCalculatePnl() {
    setError(null);
    if (!canComputePnl) {
      setError(
        'Enter valid Entry Price, Exit Price, and Position Size (> 0) to auto-calculate P&L.'
      );
      return;
    }
    const parsedFees = feeInput.trim() === '' ? 0 : Number(feeInput);
    if (!Number.isFinite(parsedFees) || parsedFees < 0) {
      setError('Fee / Commission must be 0 or a positive number.');
      return;
    }
    const computed = computePositionPnl({
      direction,
      entryPrice: Number(entryPrice),
      exitPrice: Number(exitPrice),
      positionSize: Number(positionSize),
      fees: parsedFees,
    });
    setPnlAmount(String(computed.netPnl));
    setResult(computed.inferredResult);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedSymbol = symbol.trim().toUpperCase();
    if (!trimmedSymbol) {
      setError('Symbol is required (e.g., XAUUSD, NIFTY).');
      return;
    }

    const parsedEntry = Number(entryPrice);
    const parsedExit = Number(exitPrice);
    const parsedSize = Number(positionSize);
    const parsedPnl = Number(pnlAmount);

    if (
      !Number.isFinite(parsedEntry) ||
      !Number.isFinite(parsedExit) ||
      !Number.isFinite(parsedSize) ||
      !Number.isFinite(parsedPnl)
    ) {
      setError(
        'Entry price, exit price, position size, and P&L must be valid numbers.'
      );
      return;
    }

    if (parsedEntry < 0 || parsedExit < 0) {
      setError('Entry price and exit price cannot be negative.');
      return;
    }

    if (parsedSize <= 0) {
      setError('Position size must be greater than 0.');
      return;
    }

    const parsedDate = tradedAt ? new Date(tradedAt) : new Date();
    if (Number.isNaN(parsedDate.getTime())) {
      setError('Please enter a valid execution date and time.');
      return;
    }

    const selectedStrategy =
      strategies.find((s) => s.id === strategyId) ?? null;
    const preserveDeletedStrategyName =
      editingTrade &&
      editingTrade.strategy_id === null &&
      strategyId === '';
    const strategyNameSnapshot = selectedStrategy
      ? selectedStrategy.name
      : preserveDeletedStrategyName
      ? editingTrade.strategy_name_snapshot
      : 'Discretionary';

    setSaving(true);

    try {
      const supabase = createClient();
      const payload: SaveTradeInput = {
        strategy_id: selectedStrategy ? selectedStrategy.id : null,
        strategy_name_snapshot: strategyNameSnapshot,
        symbol: trimmedSymbol,
        direction,
        entry_price: parsedEntry,
        exit_price: parsedExit,
        position_size: parsedSize,
        pnl_amount: parsedPnl,
        result,
        rule_audit: ruleAudit,
        notes: notes.trim() || null,
        traded_at: parsedDate.toISOString(),
      };

      if (editingTrade) {
        const updated = await updateTrade(
          supabase,
          userId,
          editingTrade.id,
          payload
        );
        setTrades((prev) =>
          sortTradesByDateDesc(
            prev.map((t) => (t.id === editingTrade.id ? updated : t))
          )
        );
        toast.success(
          'Trade updated',
          `${updated.symbol} (${updated.direction}) saved with ${updated.adherence_score}% adherence.`
        );
      } else {
        const created = await createTrade(supabase, userId, payload);
        setTrades((prev) => sortTradesByDateDesc([created, ...prev]));
        toast.success(
          'Trade logged',
          `${created.symbol} (${created.direction}) recorded with ${created.adherence_score}% adherence.`
        );
      }

      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save trade.';
      setError(msg);
      toast.error('Failed to save trade', msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={editingTrade ? 'Edit Trade Execution' : 'Log New Trade'}
      subtitle="Audit your strategy rules and record execution P&L."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="trade-modal-form"
            loading={saving}
            variant="primary"
          >
            {editingTrade ? 'Update Trade' : 'Save Trade'}
          </Button>
        </>
      }
    >
      <form id="trade-modal-form" onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[var(--status-loss)]/35 bg-[var(--status-loss-bg)] px-3.5 py-3 text-sm text-[var(--status-loss)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Strategy Selection */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="trade-strategy"
              className="block text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]"
            >
              Strategy Playbook
            </label>
            <Link
              href="/strategies"
              onClick={onClose}
              className="text-xs font-medium text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] transition-colors"
            >
              Manage Strategies
            </Link>
          </div>
          <Select
            id="trade-strategy"
            value={strategyId}
            onChange={(e) => handleStrategyChange(e.target.value)}
          >
            {selectableStrategies.length === 0 ? (
              <option value="">No strategies created yet (Discretionary)</option>
            ) : (
              <>
                <option value="">Discretionary (No Strategy)</option>
                {selectableStrategies.map((strategy) => {
                  const status = getStrategySummary(strategy).status;
                  const suffix =
                    status === 'archived'
                      ? ' (Archived)'
                      : !strategy.is_active
                      ? ' (Draft)'
                      : '';
                  return (
                    <option key={strategy.id} value={strategy.id}>
                      {strategy.name}
                      {suffix}
                    </option>
                  );
                })}
              </>
            )}
          </Select>
        </div>

        {/* Dynamic Rule Audit Checklist */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Strategy Rule Audit
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Mark each rule as Followed, Violated, or Not Applicable.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {ruleAudit.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setAllRules('followed')}
                    className="text-xs font-medium text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] cursor-pointer"
                  >
                    All Followed
                  </button>
                  <span className="text-[var(--border-strong)]">|</span>
                  <button
                    type="button"
                    onClick={() => setAllRules('violated')}
                    className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Reset
                  </button>
                </>
              )}
              <StatusBadge
                tone={
                  adherenceScore === 100
                    ? 'profit'
                    : adherenceScore >= 50
                    ? 'warn'
                    : 'loss'
                }
                className="font-mono tabular-nums"
              >
                {applicableCount > 0
                  ? `${followedCount}/${applicableCount} (${adherenceScore}%)`
                  : '100% (No Applicable Rules)'}
              </StatusBadge>
            </div>
          </div>

          {ruleAudit.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] italic">
              No checklist rules attached to this selection.
            </p>
          ) : (
            <div className="space-y-2">
              {ruleAudit.map((rule) => {
                const status = getRuleStatus(rule);
                const isSubRule = Boolean(rule.parentId);
                return (
                  <div
                    key={rule.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-colors ${
                      isSubRule
                        ? 'ml-4 sm:ml-6 border-l-2 border-l-[var(--accent-primary)]/60'
                        : ''
                    } ${
                      status === 'followed'
                        ? 'border-[var(--status-profit)]/40 bg-[var(--status-profit-bg)]'
                        : status === 'na'
                        ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 opacity-80'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isSubRule && (
                          <span className="inline-flex rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase text-[var(--text-secondary)]">
                            SUB-RULE
                          </span>
                        )}
                        {(rule.category || rule.kind) && (
                          <span className="inline-flex rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase text-[var(--accent-primary)]">
                            {rule.category?.replace('_', ' ') ?? rule.kind}
                          </span>
                        )}
                        <span
                          className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase ${
                            rule.required === false
                              ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                              : 'border-[var(--accent-primary)]/35 bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          }`}
                        >
                          {rule.required === false ? 'Optional' : 'Required'}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap text-xs sm:text-sm text-[var(--text-primary)] leading-snug">
                        {rule.label}
                      </p>
                    </div>

                    <div
                      role="group"
                      aria-label={`Audit status for ${rule.label}`}
                      className="flex items-center gap-1 shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => setRuleStatus(rule.id, 'followed')}
                        aria-pressed={status === 'followed'}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                          status === 'followed'
                            ? 'border-[var(--status-profit)]/60 bg-[var(--status-profit-bg)] text-[var(--status-profit)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Followed
                      </button>
                      <button
                        type="button"
                        onClick={() => setRuleStatus(rule.id, 'violated')}
                        aria-pressed={status === 'violated'}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                          status === 'violated'
                            ? 'border-[var(--status-loss)]/60 bg-[var(--status-loss-bg)] text-[var(--status-loss)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                        Violated
                      </button>
                      <button
                        type="button"
                        onClick={() => setRuleStatus(rule.id, 'na')}
                        aria-pressed={status === 'na'}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-mono font-semibold border transition-colors cursor-pointer ${
                          status === 'na'
                            ? 'border-[var(--accent-primary)]/50 bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <MinusCircle className="h-3 w-3" aria-hidden="true" />
                        N/A
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Core Execution Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Input
            id="trade-symbol"
            label="Symbol"
            type="text"
            required
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="XAUUSD / NIFTY"
            className="font-mono uppercase"
          />

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Direction
            </span>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Trade direction">
              {(['Long', 'Short'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  aria-pressed={direction === dir}
                  onClick={() => setDirection(dir)}
                  className={`h-10 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                    direction === dir
                      ? dir === 'Long'
                        ? 'border-[var(--status-profit)]/55 bg-[var(--status-profit-bg)] text-[var(--status-profit)]'
                        : 'border-[var(--status-loss)]/55 bg-[var(--status-loss-bg)] text-[var(--status-loss)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>

          <Select
            id="trade-result"
            label="Result"
            value={result}
            onChange={(e) => setResult(e.target.value as TradeResult)}
            options={[
              { value: 'Win', label: 'Win' },
              { value: 'Loss', label: 'Loss' },
              { value: 'Breakeven', label: 'Breakeven' },
            ]}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Input
            id="entry-price"
            label="Entry Price"
            type="number"
            step="any"
            required
            tabularNums
            value={entryPrice}
            onChange={(e) => setEntryPrice(e.target.value)}
            placeholder="0.00"
          />

          <Input
            id="exit-price"
            label="Exit Price"
            type="number"
            step="any"
            required
            tabularNums
            value={exitPrice}
            onChange={(e) => setExitPrice(e.target.value)}
            placeholder="0.00"
          />

          <Input
            id="position-size"
            label="Position Size"
            type="number"
            step="any"
            required
            tabularNums
            value={positionSize}
            onChange={(e) => setPositionSize(e.target.value)}
            placeholder="1.0"
          />

          <Input
            id="pnl-amount"
            label={`P&L (${currencyCode})`}
            type="number"
            step="any"
            required
            tabularNums
            value={pnlAmount}
            onChange={(e) => setPnlAmount(e.target.value)}
            placeholder="-150.00"
          />
        </div>

        {/* Result / P&L Consistency Warning */}
        {resultMismatchWarning && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[var(--status-warn)]/40 bg-[var(--status-warn-bg)] px-3.5 py-2.5 text-xs text-[var(--status-warn)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{resultMismatchWarning}</span>
          </div>
        )}

        {/* P&L & R:R Calculator Helper */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator
                className="h-4 w-4 text-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  P&amp;L &amp; R:R Calculator Helper
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Optional local helper to compute Net P&amp;L after fees and preview planned/realized R:R.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAutoCalculatePnl}
              leftIcon={<Calculator className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Auto-calculate P&amp;L
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              id="trade-fees-helper"
              label="Fee / Commission (deducted when computing Net P&L)"
              type="number"
              step="any"
              min="0"
              tabularNums
              value={feeInput}
              onChange={(e) => setFeeInput(e.target.value)}
              placeholder="0.00"
            />
            <Input
              id="trade-sl-helper"
              label="Planned Stop-Loss (Optional)"
              type="number"
              step="any"
              tabularNums
              value={plannedStopLoss}
              onChange={(e) => setPlannedStopLoss(e.target.value)}
              placeholder="SL price"
            />
            <Input
              id="trade-tp-helper"
              label="Planned Target (Optional)"
              type="number"
              step="any"
              tabularNums
              value={plannedTakeProfit}
              onChange={(e) => setPlannedTakeProfit(e.target.value)}
              placeholder="TP price"
            />
          </div>

          {(pnlPreview ||
            riskRewardPreview.plannedRR !== null ||
            riskRewardPreview.realizedRR !== null) && (
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-mono tabular-nums text-[var(--text-secondary)]">
              {pnlPreview && (
                <>
                  <span>
                    Gross:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatSignedCurrency(pnlPreview.grossPnl, currencyCode)}
                    </strong>
                  </span>
                  <span>
                    Net:{' '}
                    <strong
                      className={
                        pnlPreview.netPnl > 0
                          ? 'text-[var(--status-profit)]'
                          : pnlPreview.netPnl < 0
                          ? 'text-[var(--status-loss)]'
                          : 'text-[var(--text-primary)]'
                      }
                    >
                      {formatSignedCurrency(pnlPreview.netPnl, currencyCode)}
                    </strong>
                  </span>
                </>
              )}
              {riskRewardPreview.plannedRR !== null && (
                <span>
                  Planned R:R:{' '}
                  <strong className="text-[var(--accent-primary)]">
                    1:{riskRewardPreview.plannedRR.toFixed(2)}
                  </strong>
                </span>
              )}
              {riskRewardPreview.realizedRR !== null && (
                <span>
                  Realized R:R:{' '}
                  <strong
                    className={
                      riskRewardPreview.realizedRR >= 0
                        ? 'text-[var(--status-profit)]'
                        : 'text-[var(--status-loss)]'
                    }
                  >
                    {riskRewardPreview.realizedRR >= 0 ? '+' : ''}
                    {riskRewardPreview.realizedRR.toFixed(2)}R
                  </strong>
                </span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            id="traded-at"
            label="Execution Date & Time"
            type="datetime-local"
            required
            tabularNums
            value={tradedAt}
            onChange={(e) => setTradedAt(e.target.value)}
          />

          <Input
            id="trade-notes"
            label="Execution Notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Mindset, market context, mistakes..."
          />
        </div>
      </form>
    </Modal>
  );
}
