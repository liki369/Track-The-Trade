'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  createRuleId,
  moveItemInList,
  toChecklistRules,
} from '@/lib/strategyAdapter';
import type {
  ConditionGroup,
  ConditionItem,
  StrategyDocumentV2,
  StrategyMetadata,
} from '@/types/journal';
import ConditionGroupEditor from '@/components/strategies/ConditionGroupEditor';
import { Button } from '@/components/ui';

interface SimpleChecklistBuilderProps {
  name: string;
  description: string;
  doc: StrategyDocumentV2;
  busy: boolean;
  onChangeName: (name: string) => void;
  onChangeDescription: (description: string) => void;
  onChangeDoc: (next: StrategyDocumentV2) => void;
  onSaveDraft: () => void;
  onSaveActivate: () => void;
}

const STEPS = [
  { id: 1, label: 'Overview', short: '1. Overview' },
  { id: 2, label: 'Market Conditions', short: '2. Market' },
  { id: 3, label: 'Entry Conditions', short: '3. Entry' },
  { id: 4, label: 'Risk & Exit', short: '4. Risk & Exit' },
  { id: 5, label: 'Final Checklist', short: '5. Checklist' },
] as const;

const MARKET_PRESETS = [
  { label: 'Higher timeframe trend aligned with trade direction', conditionType: 'preset' as const },
  { label: 'Price is at a key HTF support/resistance or liquidity zone', conditionType: 'price' as const },
  { label: 'No high-impact news event within 30 minutes', conditionType: 'preset' as const },
  { label: 'Trading within primary session volatility window', conditionType: 'preset' as const },
  { label: 'Market structure shows clean HH/HL or LH/LL sequence', conditionType: 'price' as const },
  { label: 'Daily bias confirmed before London/NY open', conditionType: 'preset' as const },
];

const ENTRY_PRESETS = [
  { label: 'Entry timeframe candle closes with momentum confirmation', conditionType: 'confirmation' as const },
  { label: 'Break of structure (BOS) or change of character confirmed', conditionType: 'price' as const },
  { label: 'Pullback retest holds key level or EMA zone', conditionType: 'indicator' as const, indicator: 'EMA' },
  { label: 'Volume expansion supports breakout or rejection', conditionType: 'indicator' as const, indicator: 'Volume' },
  { label: 'Minimum 1:2 Risk-to-Reward available to next liquidity target', conditionType: 'confirmation' as const },
  { label: 'No opposing HTF supply/demand zone immediately ahead', conditionType: 'price' as const },
];

const FIELD_CLASS =
  'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none transition-colors';

const LABEL_CLASS =
  'block text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] mb-1.5';

export default function SimpleChecklistBuilder({
  name,
  description,
  doc,
  busy,
  onChangeName,
  onChangeDescription,
  onChangeDoc,
  onSaveDraft,
  onSaveActivate,
}: SimpleChecklistBuilderProps) {
  const [step, setStep] = useState<number>(1);
  const [newInvalidation, setNewInvalidation] = useState('');
  const [newCustomRisk, setNewCustomRisk] = useState('');

  function updateMeta(patch: Partial<StrategyMetadata>) {
    onChangeDoc({
      ...doc,
      meta: { ...doc.meta, ...patch },
    });
  }

  function updateRisk(patch: Partial<StrategyDocumentV2['riskAndExit']>) {
    onChangeDoc({
      ...doc,
      riskAndExit: { ...doc.riskAndExit, ...patch },
    });
  }

  function updateItemLabelInGroup(
    group: ConditionGroup,
    id: string,
    label: string
  ): ConditionGroup {
    return {
      ...group,
      items: group.items.map((item) => ({
        ...(item.id === id ? { ...item, label } : item),
        subRules: item.subRules?.map((sub) =>
          sub.id === id ? { ...sub, label } : sub
        ),
      })),
      groups: group.groups.map((sub) =>
        updateItemLabelInGroup(sub, id, label)
      ),
    };
  }

  function removeItemInGroup(group: ConditionGroup, id: string): ConditionGroup {
    return {
      ...group,
      items: group.items
        .filter((item) => item.id !== id)
        .map((item) =>
          item.subRules
            ? { ...item, subRules: item.subRules.filter((sub) => sub.id !== id) }
            : item
        ),
      groups: group.groups.map((sub) => removeItemInGroup(sub, id)),
    };
  }

  function moveItemInGroup(
    group: ConditionGroup,
    id: string,
    dir: 'up' | 'down'
  ): ConditionGroup {
    const idx = group.items.findIndex((item) => item.id === id);
    if (idx !== -1) {
      return {
        ...group,
        items: moveItemInList(group.items, idx, dir).map((item, i) => ({
          ...item,
          order: i,
        })),
      };
    }
    const parentIdx = group.items.findIndex((item) =>
      item.subRules?.some((sub) => sub.id === id)
    );
    if (parentIdx !== -1) {
      return {
        ...group,
        items: group.items.map((item, i) => {
          if (i !== parentIdx || !item.subRules) return item;
          const subIdx = item.subRules.findIndex((sub) => sub.id === id);
          return {
            ...item,
            subRules: moveItemInList(item.subRules, subIdx, dir).map((sub, j) => ({
              ...sub,
              order: j,
            })),
          };
        }),
      };
    }
    return {
      ...group,
      groups: group.groups.map((sub) => moveItemInGroup(sub, id, dir)),
    };
  }

  function handleStep5EditRule(ruleId: string, nextValue: string) {
    const riskFieldMap: Record<string, keyof StrategyDocumentV2['riskAndExit']> = {
      'risk-sl': 'stopLossRule',
      'risk-size': 'positionSizingRule',
      'risk-max-trade': 'maxRiskPerTrade',
      'risk-max-daily': 'maxDailyLoss',
      'risk-tp': 'takeProfitRule',
      'risk-partial': 'partialExitsRule',
      'risk-trailing': 'trailingStopRule',
    };
    const riskKey = riskFieldMap[ruleId];
    if (riskKey) {
      const stripped = nextValue.replace(/^[^:]+:\s*/, '');
      updateRisk({ [riskKey]: stripped });
      return;
    }

    onChangeDoc({
      ...doc,
      marketConditions: updateItemLabelInGroup(doc.marketConditions, ruleId, nextValue),
      entryConditions: updateItemLabelInGroup(doc.entryConditions, ruleId, nextValue),
      riskAndExit: {
        ...doc.riskAndExit,
        customRules: doc.riskAndExit.customRules.map((r) =>
          r.id === ruleId ? { ...r, label: nextValue } : r
        ),
        invalidationRules: doc.riskAndExit.invalidationRules.map((r) =>
          r.id === ruleId ? { ...r, label: nextValue } : r
        ),
      },
    });
  }

  function handleStep5MoveRule(ruleId: string, dir: 'up' | 'down') {
    const customIdx = doc.riskAndExit.customRules.findIndex((r) => r.id === ruleId);
    if (customIdx !== -1) {
      updateRisk({
        customRules: moveItemInList(doc.riskAndExit.customRules, customIdx, dir).map(
          (item, i) => ({ ...item, order: i })
        ),
      });
      return;
    }
    const invIdx = doc.riskAndExit.invalidationRules.findIndex((r) => r.id === ruleId);
    if (invIdx !== -1) {
      updateRisk({
        invalidationRules: moveItemInList(
          doc.riskAndExit.invalidationRules,
          invIdx,
          dir
        ).map((item, i) => ({ ...item, order: i })),
      });
      return;
    }
    onChangeDoc({
      ...doc,
      marketConditions: moveItemInGroup(doc.marketConditions, ruleId, dir),
      entryConditions: moveItemInGroup(doc.entryConditions, ruleId, dir),
    });
  }

  function handleStep5RemoveRule(ruleId: string) {
    const riskFieldMap: Record<string, keyof StrategyDocumentV2['riskAndExit']> = {
      'risk-sl': 'stopLossRule',
      'risk-size': 'positionSizingRule',
      'risk-max-trade': 'maxRiskPerTrade',
      'risk-max-daily': 'maxDailyLoss',
      'risk-tp': 'takeProfitRule',
      'risk-partial': 'partialExitsRule',
      'risk-trailing': 'trailingStopRule',
    };
    const riskKey = riskFieldMap[ruleId];
    if (riskKey) {
      updateRisk({ [riskKey]: '' });
      return;
    }
    onChangeDoc({
      ...doc,
      marketConditions: removeItemInGroup(doc.marketConditions, ruleId),
      entryConditions: removeItemInGroup(doc.entryConditions, ruleId),
      riskAndExit: {
        ...doc.riskAndExit,
        customRules: doc.riskAndExit.customRules.filter((r) => r.id !== ruleId),
        invalidationRules: doc.riskAndExit.invalidationRules.filter(
          (r) => r.id !== ruleId
        ),
      },
    });
  }

  function addInvalidationRule() {
    const trimmed = newInvalidation.trim();
    if (!trimmed) return;
    const item: ConditionItem = {
      id: createRuleId('inv'),
      label: trimmed,
      category: 'invalidation',
      conditionType: 'invalidation',
      required: true,
      order: doc.riskAndExit.invalidationRules.length,
    };
    updateRisk({
      invalidationRules: [...doc.riskAndExit.invalidationRules, item],
    });
    setNewInvalidation('');
  }

  function addCustomRiskRule() {
    const trimmed = newCustomRisk.trim();
    if (!trimmed) return;
    const item: ConditionItem = {
      id: createRuleId('risk'),
      label: trimmed,
      category: 'risk_exit',
      conditionType: 'risk',
      required: true,
      order: doc.riskAndExit.customRules.length,
    };
    updateRisk({
      customRules: [...doc.riskAndExit.customRules, item],
    });
    setNewCustomRisk('');
  }

  const consolidatedChecklist = toChecklistRules({
    rules: doc,
    is_active: doc.status === 'active',
  });

  return (
    <div className="space-y-6">
      {/* 5-Step Progress Stepper */}
      <nav
        aria-label="Strategy builder steps"
        className="grid grid-cols-2 sm:grid-cols-5 gap-2"
      >
        {STEPS.map((s) => {
          const isCurrent = step === s.id;
          const isDone = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                isCurrent
                  ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]'
                  : isDone
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              {isDone && (
                <CheckCircle2
                  className="h-3.5 w-3.5 text-[var(--status-profit)] shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{s.short}</span>
            </button>
          );
        })}
      </nav>

      {/* Step Content Card */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-6">
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Step 1: Strategy Overview
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Define the core identity, market focus, and timeframes for this playbook.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label htmlFor="strat-name" className={LABEL_CLASS}>
                  Strategy Name *
                </label>
                <input
                  id="strat-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => onChangeName(e.target.value)}
                  placeholder="e.g. NY Open Liquidity Sweep"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="strat-desc" className={LABEL_CLASS}>
                  Description
                </label>
                <textarea
                  id="strat-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => onChangeDescription(e.target.value)}
                  placeholder="Concise summary of the edge and market conditions..."
                  className={FIELD_CLASS}
                />
              </div>

              <div>
                <label htmlFor="strat-instrument" className={LABEL_CLASS}>
                  Instrument
                </label>
                <input
                  id="strat-instrument"
                  type="text"
                  value={doc.meta.instrument}
                  onChange={(e) => updateMeta({ instrument: e.target.value })}
                  placeholder="e.g. XAUUSD, NIFTY, NQ, EURUSD"
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>

              <div>
                <label htmlFor="strat-market-cat" className={LABEL_CLASS}>
                  Market Category
                </label>
                <select
                  id="strat-market-cat"
                  value={doc.meta.marketCategory}
                  onChange={(e) => updateMeta({ marketCategory: e.target.value })}
                  className={FIELD_CLASS}
                >
                  <option value="Forex">Forex</option>
                  <option value="Indices">Indices / Futures</option>
                  <option value="Equities">Equities / Stocks</option>
                  <option value="Commodities">Commodities / Metals</option>
                  <option value="Crypto">Crypto</option>
                  <option value="Options">Options</option>
                </select>
              </div>

              <div>
                <label htmlFor="strat-session" className={LABEL_CLASS}>
                  Trading Session
                </label>
                <select
                  id="strat-session"
                  value={doc.meta.session}
                  onChange={(e) => updateMeta({ session: e.target.value })}
                  className={FIELD_CLASS}
                >
                  <option value="New York">New York</option>
                  <option value="London">London</option>
                  <option value="Asia / Tokyo">Asia / Tokyo</option>
                  <option value="London-NY Overlap">London–NY Overlap</option>
                  <option value="Indian Market (NSE)">Indian Market (NSE)</option>
                  <option value="All Sessions">All Sessions</option>
                </select>
              </div>

              <div>
                <label htmlFor="strat-cat" className={LABEL_CLASS}>
                  Strategy Category
                </label>
                <select
                  id="strat-cat"
                  value={doc.meta.strategyCategory}
                  onChange={(e) => updateMeta({ strategyCategory: e.target.value })}
                  className={FIELD_CLASS}
                >
                  <option value="Breakout">Breakout</option>
                  <option value="Pullback / Trend">Pullback / Trend</option>
                  <option value="Liquidity / SMC">Liquidity / SMC</option>
                  <option value="Mean Reversion">Mean Reversion</option>
                  <option value="Scalping">Scalping</option>
                  <option value="Swing">Swing</option>
                </select>
              </div>

              <div>
                <label htmlFor="strat-htf" className={LABEL_CLASS}>
                  Higher Timeframe
                </label>
                <input
                  id="strat-htf"
                  type="text"
                  value={doc.meta.higherTimeframe}
                  onChange={(e) => updateMeta({ higherTimeframe: e.target.value })}
                  placeholder="e.g. Daily / 4H / 1H"
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>

              <div>
                <label htmlFor="strat-etf" className={LABEL_CLASS}>
                  Entry Timeframe
                </label>
                <input
                  id="strat-etf"
                  type="text"
                  value={doc.meta.entryTimeframe}
                  onChange={(e) => updateMeta({ entryTimeframe: e.target.value })}
                  placeholder="e.g. 15m / 5m / 1m"
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Step 2: Market Conditions
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Select preset market filters or add custom AND/OR conditions that must exist before looking for an entry.
              </p>
            </div>

            <ConditionGroupEditor
              group={doc.marketConditions}
              onChange={(marketConditions) =>
                onChangeDoc({ ...doc, marketConditions })
              }
              category="market_condition"
              presets={MARKET_PRESETS}
              placeholder="Add custom market condition (e.g. DXY below key resistance)..."
            />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Step 3: Entry Conditions
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Specify entry confirmations, price triggers, and indicator or timeframe requirements.
              </p>
            </div>

            <ConditionGroupEditor
              group={doc.entryConditions}
              onChange={(entryConditions) =>
                onChangeDoc({ ...doc, entryConditions })
              }
              category="entry_condition"
              presets={ENTRY_PRESETS}
              showIndicatorFields
              placeholder="Add entry confirmation rule (e.g. 5m engulfing close above VWAP)..."
            />
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Step 4: Risk &amp; Exit Rules
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Define hard stop-loss, position sizing, profit targets, and invalidation rules.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={LABEL_CLASS}>Stop-Loss Rule</label>
                <input
                  type="text"
                  value={doc.riskAndExit.stopLossRule}
                  onChange={(e) => updateRisk({ stopLossRule: e.target.value })}
                  placeholder="e.g. Below 15m swing low + 2 ticks buffer"
                  className={FIELD_CLASS}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Position Sizing</label>
                <input
                  type="text"
                  value={doc.riskAndExit.positionSizingRule}
                  onChange={(e) =>
                    updateRisk({ positionSizingRule: e.target.value })
                  }
                  placeholder="e.g. Risk-based lot size from SL distance"
                  className={FIELD_CLASS}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Max Risk Per Trade</label>
                <input
                  type="text"
                  value={doc.riskAndExit.maxRiskPerTrade}
                  onChange={(e) =>
                    updateRisk({ maxRiskPerTrade: e.target.value })
                  }
                  placeholder="e.g. 1% of account"
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Max Daily Loss</label>
                <input
                  type="text"
                  value={doc.riskAndExit.maxDailyLoss}
                  onChange={(e) => updateRisk({ maxDailyLoss: e.target.value })}
                  placeholder="e.g. 2R or 2% daily cap"
                  className={`${FIELD_CLASS} font-mono`}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Take-Profit Target</label>
                <input
                  type="text"
                  value={doc.riskAndExit.takeProfitRule}
                  onChange={(e) => updateRisk({ takeProfitRule: e.target.value })}
                  placeholder="e.g. 2.5R or opposing HTF liquidity high"
                  className={FIELD_CLASS}
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>Partial Exits</label>
                <input
                  type="text"
                  value={doc.riskAndExit.partialExitsRule}
                  onChange={(e) =>
                    updateRisk({ partialExitsRule: e.target.value })
                  }
                  placeholder="e.g. Close 50% at 1.5R, move SL to BE"
                  className={FIELD_CLASS}
                />
              </div>

              <div className="md:col-span-2">
                <label className={LABEL_CLASS}>Trailing Stop</label>
                <input
                  type="text"
                  value={doc.riskAndExit.trailingStopRule}
                  onChange={(e) =>
                    updateRisk({ trailingStopRule: e.target.value })
                  }
                  placeholder="e.g. Trail behind 15m higher lows after 1.5R"
                  className={FIELD_CLASS}
                />
              </div>
            </div>

            {/* Invalidation Conditions */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="h-4 w-4 text-[var(--status-warn)]"
                  aria-hidden="true"
                />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                  Invalidation Conditions
                </h3>
              </div>

              {doc.riskAndExit.invalidationRules.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                >
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) =>
                      updateRisk({
                        invalidationRules: doc.riskAndExit.invalidationRules.map(
                          (r) => (r.id === item.id ? { ...r, label: e.target.value } : r)
                        ),
                      })
                    }
                    className="flex-1 bg-transparent text-sm text-[var(--text-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() =>
                      updateRisk({
                        invalidationRules: moveItemInList(
                          doc.riskAndExit.invalidationRules,
                          idx,
                          'up'
                        ),
                      })
                    }
                    aria-label="Move invalidation rule up"
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === doc.riskAndExit.invalidationRules.length - 1}
                    onClick={() =>
                      updateRisk({
                        invalidationRules: moveItemInList(
                          doc.riskAndExit.invalidationRules,
                          idx,
                          'down'
                        ),
                      })
                    }
                    aria-label="Move invalidation rule down"
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateRisk({
                        invalidationRules: doc.riskAndExit.invalidationRules.filter(
                          (r) => r.id !== item.id
                        ),
                      })
                    }
                    aria-label="Delete invalidation rule"
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--status-loss)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newInvalidation}
                  onChange={(e) => setNewInvalidation(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addInvalidationRule();
                    }
                  }}
                  placeholder="e.g. Setup void if 1H swing low breaks before entry"
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addInvalidationRule}
                  disabled={!newInvalidation.trim()}
                  leftIcon={<Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />}
                >
                  Add
                </Button>
              </div>
            </div>

            {/* Additional Custom Risk Rules */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Additional Risk / Exit Rules
              </h3>

              {doc.riskAndExit.customRules.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                >
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) =>
                      updateRisk({
                        customRules: doc.riskAndExit.customRules.map((r) =>
                          r.id === item.id ? { ...r, label: e.target.value } : r
                        ),
                      })
                    }
                    className="flex-1 bg-transparent text-sm text-[var(--text-primary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() =>
                      updateRisk({
                        customRules: moveItemInList(
                          doc.riskAndExit.customRules,
                          idx,
                          'up'
                        ),
                      })
                    }
                    aria-label="Move risk rule up"
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === doc.riskAndExit.customRules.length - 1}
                    onClick={() =>
                      updateRisk({
                        customRules: moveItemInList(
                          doc.riskAndExit.customRules,
                          idx,
                          'down'
                        ),
                      })
                    }
                    aria-label="Move risk rule down"
                    className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateRisk({
                        customRules: doc.riskAndExit.customRules.filter(
                          (r) => r.id !== item.id
                        ),
                      })
                    }
                    aria-label="Delete risk rule"
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--status-loss)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCustomRisk}
                  onChange={(e) => setNewCustomRisk(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomRiskRule();
                    }
                  }}
                  placeholder="Add custom risk or exit rule..."
                  className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addCustomRiskRule}
                  disabled={!newCustomRisk.trim()}
                  leftIcon={<Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />}
                >
                  Add
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Step 5: Final Trade Checklist
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Review your consolidated pre-trade checklist ({consolidatedChecklist.length}{' '}
                  {consolidatedChecklist.length === 1 ? 'rule' : 'rules'}). This exact checklist will appear when logging trades.
                </p>
              </div>
              <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-mono text-[var(--accent-primary)]">
                {doc.meta.instrument || 'Multi-Asset'} · {doc.meta.higherTimeframe || 'HTF'} → {doc.meta.entryTimeframe || 'Entry'}
              </span>
            </div>

            {consolidatedChecklist.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-8 text-center">
                <p className="text-sm text-[var(--text-secondary)]">
                  No rules configured yet. Go back to Steps 2–4 to add market, entry, or risk rules.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {consolidatedChecklist.map((rule, idx) => {
                  const isStructuredRisk =
                    rule.id.startsWith('risk-') &&
                    !doc.riskAndExit.customRules.some((r) => r.id === rule.id);
                  return (
                    <div
                      key={`${rule.id}-${idx}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="font-mono tabular-nums text-xs text-[var(--text-muted)] w-6 shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-mono uppercase text-[var(--accent-primary)] shrink-0">
                          {rule.category?.replace('_', ' ') ?? rule.kind ?? 'rule'}
                        </span>
                        <input
                          type="text"
                          value={rule.label}
                          onChange={(e) => handleStep5EditRule(rule.id, e.target.value)}
                          aria-label={`Checklist rule ${idx + 1}`}
                          className="flex-1 min-w-0 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm text-[var(--text-primary)] focus:border-[var(--border-subtle)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                        <span
                          className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded ${
                            rule.required !== false
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                              : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                          }`}
                        >
                          {rule.required !== false ? 'Required' : 'Optional'}
                        </span>
                        {!isStructuredRisk && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStep5MoveRule(rule.id, 'up')}
                              aria-label="Move rule up"
                              className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStep5MoveRule(rule.id, 'down')}
                              aria-label="Move rule down"
                              className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStep5RemoveRule(rule.id)}
                          aria-label="Remove rule"
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--status-loss-bg)] hover:text-[var(--status-loss)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={onSaveDraft}
              >
                {busy ? 'Saving...' : 'Save as Draft'}
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={busy}
                onClick={onSaveActivate}
              >
                {busy ? 'Saving...' : 'Activate Strategy'}
              </Button>
            </div>
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Previous
          </Button>

          {step < 5 ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Next Step
            </Button>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">
              Ready to save or activate
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
