'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckSquare,
  Square,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { createTrade, updateTrade } from '@/lib/db/journal';
import { getNodeMeta, orderStrategyRulesByFlow } from '@/lib/strategyNodes';
import { computeAdherenceScore, sortTradesByDateDesc } from '@/lib/trading';
import type {
  RuleAuditItem,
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

export default function TradeModal({
  isOpen,
  editingTrade,
  onClose,
}: TradeModalProps) {
  const { userId, strategies, profile, setTrades } = useAppContext();

  const activeStrategies = useMemo(
    () => strategies.filter((s) => s.is_active),
    [strategies]
  );

  const availableStrategies = useMemo(
    () => (activeStrategies.length > 0 ? activeStrategies : strategies),
    [activeStrategies, strategies]
  );

  const defaultStrategy = availableStrategies[0] ?? null;

  const [strategyId, setStrategyId] = useState<string>(
    editingTrade ? editingTrade.strategy_id || '' : defaultStrategy ? defaultStrategy.id : ''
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
    editingTrade ? toLocalDateTimeInput(editingTrade.traded_at) : toLocalDateTimeInput()
  );
  const [notes, setNotes] = useState(editingTrade?.notes || '');
  const [ruleAudit, setRuleAudit] = useState<RuleAuditItem[]>(() => {
    if (editingTrade) {
      return Array.isArray(editingTrade.rule_audit) ? editingTrade.rule_audit : [];
    }
    return defaultStrategy
      ? orderStrategyRulesByFlow(defaultStrategy.rules)
          .filter((r) => r.kind !== 'note')
          .map((r) => ({
            id: r.id,
            label: r.label,
            followed: false,
            kind: r.kind,
          }))
      : [];
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function handleStrategyChange(nextId: string) {
    setStrategyId(nextId);
    const found: Strategy | undefined = strategies.find((s) => s.id === nextId);
    if (!found) {
      setRuleAudit([]);
      return;
    }
    setRuleAudit(
      orderStrategyRulesByFlow(found.rules)
        .filter((rule) => rule.kind !== 'note')
        .map((rule) => ({
          id: rule.id,
          label: rule.label,
          followed: false,
          kind: rule.kind,
        }))
    );
  }

  function toggleRule(ruleId: string) {
    setRuleAudit((prev) =>
      prev.map((item) =>
        item.id === ruleId ? { ...item, followed: !item.followed } : item
      )
    );
  }

  function setAllRules(followed: boolean) {
    setRuleAudit((prev) => prev.map((item) => ({ ...item, followed })));
  }

  const adherenceScore = useMemo(
    () => computeAdherenceScore(ruleAudit),
    [ruleAudit]
  );

  const followedCount = useMemo(
    () => ruleAudit.filter((r) => r.followed).length,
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
      setError('Entry price, exit price, position size, and P&L must be valid numbers.');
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

    const selectedStrategy = strategies.find((s) => s.id === strategyId) ?? null;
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
      setError(
        err instanceof Error ? err.message : 'Failed to save trade.'
      );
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trade-modal-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/70 my-8 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2
              id="trade-modal-title"
              className="text-lg font-semibold text-slate-100"
            >
              {editingTrade ? 'Edit Trade Execution' : 'Log New Trade'}
            </h2>
            <p className="text-xs text-slate-400">
              Audit your strategy rules and record execution P&amp;L.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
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
                className="block text-xs font-medium uppercase tracking-wider text-slate-400"
              >
                Strategy Playbook
              </label>
              <Link
                href="/strategies"
                onClick={onClose}
                className="text-xs text-emerald-400 hover:text-emerald-300 transition"
              >
                Manage Strategies
              </Link>
            </div>
            <select
              id="trade-strategy"
              value={strategyId}
              onChange={(e) => handleStrategyChange(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
            >
              {strategies.length === 0 ? (
                <option value="">No strategies created yet (Discretionary)</option>
              ) : (
                <>
                  <option value="">Discretionary (No Strategy)</option>
                  {strategies.map((strategy) => (
                    <option key={strategy.id} value={strategy.id}>
                      {strategy.name}
                      {!strategy.is_active ? ' (Inactive)' : ''}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          {/* Dynamic Rule Audit Checklist */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Strategy Rule Audit
                </h3>
                <p className="text-xs text-slate-500">
                  Check every rule you strictly followed on this setup.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {ruleAudit.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAllRules(true)}
                      className="text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      All
                    </button>
                    <span className="text-slate-700">|</span>
                    <button
                      type="button"
                      onClick={() => setAllRules(false)}
                      className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      None
                    </button>
                  </>
                )}
                <span
                  className={`ml-2 rounded-lg px-2.5 py-1 text-xs font-mono font-semibold ${
                    adherenceScore === 100
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : adherenceScore >= 50
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {ruleAudit.length > 0
                    ? `${followedCount}/${ruleAudit.length} (${adherenceScore}%)`
                    : '100% (No Rules)'}
                </span>
              </div>
            </div>

            {ruleAudit.length === 0 ? (
              <p className="text-xs text-slate-500 italic">
                No checklist rules attached to this selection.
              </p>
            ) : (
              <div className="space-y-2">
                {ruleAudit.map((rule) => {
                  const meta = rule.kind ? getNodeMeta(rule.kind) : null;
                  const NodeIcon = meta?.icon;
                  return (
                    <button
                      key={rule.id}
                      type="button"
                      onClick={() => toggleRule(rule.id)}
                      className={`w-full flex items-start gap-3 rounded-lg border px-3 py-2 text-left text-sm transition cursor-pointer ${
                        rule.followed
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                          : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {rule.followed ? (
                        <CheckSquare className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 mt-0.5 text-slate-500" />
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        {meta && NodeIcon && (
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase ${meta.badge}`}
                          >
                            <NodeIcon className="h-2.5 w-2.5" />
                            {meta.label}
                          </span>
                        )}
                        <p className="whitespace-pre-wrap text-sm leading-snug">
                          {rule.label}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 mt-0.5 text-[11px] font-mono uppercase ${
                          rule.followed ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {rule.followed ? 'Followed' : 'Violated'}
                      </span>
                    </button>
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
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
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
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm font-mono uppercase text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5">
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
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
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
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Result
              </label>
              <select
                id="trade-result"
                value={result}
                onChange={(e) => setResult(e.target.value as TradeResult)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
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
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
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
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="exit-price"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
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
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="position-size"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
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
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="pnl-amount"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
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
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="traded-at"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Execution Date &amp; Time
              </label>
              <input
                id="traded-at"
                type="datetime-local"
                required
                value={tradedAt}
                onChange={(e) => setTradedAt(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="trade-notes"
                className="block text-xs font-medium uppercase tracking-wider text-slate-400 mb-1.5"
              >
                Execution Notes
              </label>
              <input
                id="trade-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Mindset, market context, mistakes..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800/60 hover:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-300 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 px-5 py-2 text-sm font-semibold text-slate-950 transition cursor-pointer"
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
