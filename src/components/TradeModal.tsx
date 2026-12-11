'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, MinusCircle, X, XCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { createTrade, updateTrade } from '@/lib/db/journal';
import { getStrategySummary, toChecklistRules } from '@/lib/strategyAdapter';
import {
  applyRuleAuditChange,
  computeAdherenceScore,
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

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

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
      } else {
        const created = await createTrade(supabase, userId, payload);
        setTrades((prev) => sortTradesByDateDesc([created, ...prev]));
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save trade.');
    } finally {
      setSaving(false);
    }
  }

  const currencyCode = profile?.default_currency ?? 'USD';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trade-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#1A4040] bg-[#111A1A] shadow-2xl shadow-black/80 my-8 overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1A4040]/75 px-6 py-4">
          <div>
            <h2
              id="trade-modal-title"
              className="text-lg font-semibold text-[#F3F5F4]"
            >
              {editingTrade ? 'Edit Trade Execution' : 'Log New Trade'}
            </h2>
            <p className="text-xs text-[#A3ADAC]">
              Audit your strategy rules and record execution P&amp;L.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-6 space-y-5 max-h-[80vh] overflow-y-auto"
        >
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-sm text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Strategy Selection */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="trade-strategy"
                className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC]"
              >
                Strategy Playbook
              </label>
              <Link
                href="/strategies"
                onClick={onClose}
                className="text-xs text-[#EDCB5C] hover:text-[#F29F05] transition"
              >
                Manage Strategies
              </Link>
            </div>
            <select
              id="trade-strategy"
              value={strategyId}
              onChange={(e) => handleStrategyChange(e.target.value)}
              className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] px-3.5 py-2.5 text-sm text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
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
            </select>
          </div>

          {/* Dynamic Rule Audit Checklist */}
          <div className="rounded-xl border border-[#1A4040]/75 bg-[#0E1415] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F3F5F4]">
                  Strategy Rule Audit
                </h3>
                <p className="text-xs text-[#697776]">
                  Mark each rule as Followed, Violated, or Not Applicable.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {ruleAudit.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAllRules('followed')}
                      className="text-xs text-[#EDCB5C] hover:text-[#F29F05] cursor-pointer"
                    >
                      All Followed
                    </button>
                    <span className="text-[#1A4040]">|</span>
                    <button
                      type="button"
                      onClick={() => setAllRules('violated')}
                      className="text-xs text-[#A3ADAC] hover:text-[#F3F5F4] cursor-pointer"
                    >
                      Reset
                    </button>
                  </>
                )}
                <span
                  className={`ml-2 rounded-lg px-2.5 py-1 text-xs font-mono font-semibold border ${
                    adherenceScore === 100
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : adherenceScore >= 50
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  }`}
                >
                  {applicableCount > 0
                    ? `${followedCount}/${applicableCount} (${adherenceScore}%)`
                    : '100% (No Applicable Rules)'}
                </span>
              </div>
            </div>

            {ruleAudit.length === 0 ? (
              <p className="text-xs text-[#697776] italic">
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
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition ${
                        isSubRule ? 'ml-4 sm:ml-6 border-l-2 border-l-[#EDCB5C]/50' : ''
                      } ${
                        status === 'followed'
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : status === 'na'
                          ? 'border-[#1A4040]/50 bg-[#111A1A]/60 opacity-75'
                          : 'border-[#1A4040] bg-[#111A1A]'
                      }`}
                    >
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isSubRule && (
                            <span className="inline-flex rounded border border-[#1A4040] bg-[#090D0E] px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase text-[#A3ADAC]">
                              SUB-RULE
                            </span>
                          )}
                          {(rule.category || rule.kind) && (
                            <span className="inline-flex rounded border border-[#1A4040] bg-[#172222] px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase text-[#EDCB5C]">
                              {rule.category?.replace('_', ' ') ?? rule.kind}
                            </span>
                          )}
                          <span
                            className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase ${
                              rule.required === false
                                ? 'border-[#1A4040] bg-[#090D0E] text-[#697776]'
                                : 'border-[#EDCB5C]/30 bg-[#EDCB5C]/10 text-[#EDCB5C]'
                            }`}
                          >
                            {rule.required === false ? 'Optional' : 'Required'}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-xs sm:text-sm text-[#F3F5F4] leading-snug">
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
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-mono font-semibold border transition cursor-pointer ${
                            status === 'followed'
                              ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                              : 'border-[#1A4040] bg-[#090D0E] text-[#697776] hover:text-[#A3ADAC]'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Followed
                        </button>
                        <button
                          type="button"
                          onClick={() => setRuleStatus(rule.id, 'violated')}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-mono font-semibold border transition cursor-pointer ${
                            status === 'violated'
                              ? 'border-rose-500/60 bg-rose-500/20 text-rose-300'
                              : 'border-[#1A4040] bg-[#090D0E] text-[#697776] hover:text-[#A3ADAC]'
                          }`}
                        >
                          <XCircle className="h-3 w-3" />
                          Violated
                        </button>
                        <button
                          type="button"
                          onClick={() => setRuleStatus(rule.id, 'na')}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-mono font-semibold border transition cursor-pointer ${
                            status === 'na'
                              ? 'border-[#EDCB5C]/50 bg-[#EDCB5C]/15 text-[#EDCB5C]'
                              : 'border-[#1A4040] bg-[#090D0E] text-[#697776] hover:text-[#A3ADAC]'
                          }`}
                        >
                          <MinusCircle className="h-3 w-3" />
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
            <div>
              <label
                htmlFor="trade-symbol"
                className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
              >
                Symbol
              </label>
              <input
                id="trade-symbol"
                type="text"
                required
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="XAUUSD / NIFTY"
                className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] px-3.5 py-2 text-sm font-mono uppercase text-[#F3F5F4] placeholder:text-[#697776] focus:outline-none focus:border-[#EDCB5C]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                Direction
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['Long', 'Short'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => setDirection(dir)}
                    className={`rounded-xl border py-2 text-sm font-semibold transition cursor-pointer ${
                      direction === dir
                        ? dir === 'Long'
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                        : 'border-[#1A4040] bg-[#090D0E] text-[#A3ADAC] hover:text-[#F3F5F4]'
                    }`}
                  >
                    {dir}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="trade-result"
                className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
              >
                Result
              </label>
              <select
                id="trade-result"
                value={result}
                onChange={(e) => setResult(e.target.value as TradeResult)}
                className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] px-3.5 py-2 text-sm text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
              >
                <option value="Win">Win</option>
                <option value="Loss">Loss</option>
                <option value="Breakeven">Breakeven</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="entry-price"
                className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
              >
                Entry Price
              </label>
              <input
                id="entry-price"
                type="number"
                step="any"
                required
                value={entryPrice}
                onChange={(e) => setEntryPrice(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] px-3 py-2 text-sm font-mono text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
              />
            </div>

            <div>
              <label
                htmlFor="exit-price"
                className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
              >
                Exit Price
              </label>
              <input
                id="exit-price"
                type="number"
                step="any"
                required
                value={exitPrice}
                onChange={(e) => setExitPrice(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] px-3 py-2 text-sm font-mono text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
              />
            </div>

            <div>
              <label
                htmlFor="position-size"
                className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
              >
                Position Size
              </label>
              <input
                id="position-size"
                type="number"
                step="any"
                required
                value={positionSize}
                onChange={(e) => setPositionSize(e.target.value)}
                placeholder="1.0"
                className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] px-3 py-2 text-sm font-mono text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
              />
            </div>

            <div>
              <label
                htmlFor="pnl-amount"
                className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
              >
                P&amp;L ({currencyCode})
              </label>
              <input
                id="pnl-amount"
                type="number"
                step="any"
                required
                value={pnlAmount}
                onChange={(e) => setPnlAmount(e.target.value)}
                placeholder="-150.00"
                className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] px-3 py-2 text-sm font-mono text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="traded-at"
                className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
              >
                Execution Date &amp; Time
              </label>
              <input
                id="traded-at"
                type="datetime-local"
                required
                value={tradedAt}
                onChange={(e) => setTradedAt(e.target.value)}
                className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] px-3.5 py-2 text-sm font-mono text-[#F3F5F4] focus:outline-none focus:border-[#EDCB5C]"
              />
            </div>

            <div>
              <label
                htmlFor="trade-notes"
                className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
              >
                Execution Notes
              </label>
              <input
                id="trade-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mindset, market context, mistakes..."
                className="w-full rounded-xl bg-[#090D0E] border border-[#1A4040] px-3.5 py-2 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:outline-none focus:border-[#EDCB5C]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#1A4040]/70">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#1A4040] bg-[#172222] hover:bg-[#1A4040]/60 px-4 py-2 text-sm font-medium text-[#A3ADAC] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] disabled:opacity-60 px-5 py-2 text-sm font-semibold text-[#090D0E] transition cursor-pointer"
            >
              {saving
                ? 'Saving...'
                : editingTrade
                ? 'Update Trade'
                : 'Save Trade'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
