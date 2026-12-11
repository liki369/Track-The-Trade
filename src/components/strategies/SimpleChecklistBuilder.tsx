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
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                isCurrent
                  ? 'border-[#EDCB5C] bg-[#172222] text-[#EDCB5C]'
                  : isDone
                  ? 'border-[#1A4040] bg-[#111A1A] text-[#F3F5F4]'
                  : 'border-[#1A4040]/50 bg-[#0E1415] text-[#697776] hover:text-[#A3ADAC]'
              }`}
            >
              {isDone && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
              <span className="truncate">{s.short}</span>
            </button>
          );
        })}
      </nav>

      {/* Step Content Card */}
      <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-5 sm:p-6 space-y-6">
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#F3F5F4]">
                Step 1: Strategy Overview
              </h2>
              <p className="text-xs text-[#A3ADAC] mt-0.5">
                Define the core identity, market focus, and timeframes for this playbook.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label
                  htmlFor="strat-name"
                  className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
                >
                  Strategy Name *
                </label>
                <input
                  id="strat-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => onChangeName(e.target.value)}
                  placeholder="e.g. NY Open Liquidity Sweep"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="strat-desc"
                  className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
                >
                  Description
                </label>
                <textarea
                  id="strat-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => onChangeDescription(e.target.value)}
                  placeholder="Concise summary of the edge and market conditions..."
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="strat-instrument"
                  className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
                >
                  Instrument
                </label>
                <input
                  id="strat-instrument"
                  type="text"
                  value={doc.meta.instrument}
                  onChange={(e) => updateMeta({ instrument: e.target.value })}
                  placeholder="e.g. XAUUSD, NIFTY, NQ, EURUSD"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm font-mono text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="strat-market-cat"
                  className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
                >
                  Market Category
                </label>
                <select
                  id="strat-market-cat"
                  value={doc.meta.marketCategory}
                  onChange={(e) => updateMeta({ marketCategory: e.target.value })}
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] focus:border-[#EDCB5C] focus:outline-none"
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
                <label
                  htmlFor="strat-session"
                  className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
                >
                  Trading Session
                </label>
                <select
                  id="strat-session"
                  value={doc.meta.session}
                  onChange={(e) => updateMeta({ session: e.target.value })}
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] focus:border-[#EDCB5C] focus:outline-none"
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
                <label
                  htmlFor="strat-cat"
                  className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
                >
                  Strategy Category
                </label>
                <select
                  id="strat-cat"
                  value={doc.meta.strategyCategory}
                  onChange={(e) => updateMeta({ strategyCategory: e.target.value })}
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] focus:border-[#EDCB5C] focus:outline-none"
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
                <label
                  htmlFor="strat-htf"
                  className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
                >
                  Higher Timeframe
                </label>
                <input
                  id="strat-htf"
                  type="text"
                  value={doc.meta.higherTimeframe}
                  onChange={(e) => updateMeta({ higherTimeframe: e.target.value })}
                  placeholder="e.g. Daily / 4H / 1H"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm font-mono text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="strat-etf"
                  className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5"
                >
                  Entry Timeframe
                </label>
                <input
                  id="strat-etf"
                  type="text"
                  value={doc.meta.entryTimeframe}
                  onChange={(e) => updateMeta({ entryTimeframe: e.target.value })}
                  placeholder="e.g. 15m / 5m / 1m"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm font-mono text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#F3F5F4]">
                Step 2: Market Conditions
              </h2>
              <p className="text-xs text-[#A3ADAC] mt-0.5">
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
              <h2 className="text-base font-semibold text-[#F3F5F4]">
                Step 3: Entry Conditions
              </h2>
              <p className="text-xs text-[#A3ADAC] mt-0.5">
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
              <h2 className="text-base font-semibold text-[#F3F5F4]">
                Step 4: Risk &amp; Exit Rules
              </h2>
              <p className="text-xs text-[#A3ADAC] mt-0.5">
                Define hard stop-loss, position sizing, profit targets, and invalidation rules.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                  Stop-Loss Rule
                </label>
                <input
                  type="text"
                  value={doc.riskAndExit.stopLossRule}
                  onChange={(e) => updateRisk({ stopLossRule: e.target.value })}
                  placeholder="e.g. Below 15m swing low + 2 ticks buffer"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                  Position Sizing
                </label>
                <input
                  type="text"
                  value={doc.riskAndExit.positionSizingRule}
                  onChange={(e) =>
                    updateRisk({ positionSizingRule: e.target.value })
                  }
                  placeholder="e.g. Risk-based lot size from SL distance"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                  Max Risk Per Trade
                </label>
                <input
                  type="text"
                  value={doc.riskAndExit.maxRiskPerTrade}
                  onChange={(e) =>
                    updateRisk({ maxRiskPerTrade: e.target.value })
                  }
                  placeholder="e.g. 1% of account"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm font-mono text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                  Max Daily Loss
                </label>
                <input
                  type="text"
                  value={doc.riskAndExit.maxDailyLoss}
                  onChange={(e) => updateRisk({ maxDailyLoss: e.target.value })}
                  placeholder="e.g. 2R or 2% daily cap"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm font-mono text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                  Take-Profit Target
                </label>
                <input
                  type="text"
                  value={doc.riskAndExit.takeProfitRule}
                  onChange={(e) => updateRisk({ takeProfitRule: e.target.value })}
                  placeholder="e.g. 2.5R or opposing HTF liquidity high"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                  Partial Exits
                </label>
                <input
                  type="text"
                  value={doc.riskAndExit.partialExitsRule}
                  onChange={(e) =>
                    updateRisk({ partialExitsRule: e.target.value })
                  }
                  placeholder="e.g. Close 50% at 1.5R, move SL to BE"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium uppercase tracking-wider text-[#A3ADAC] mb-1.5">
                  Trailing Stop
                </label>
                <input
                  type="text"
                  value={doc.riskAndExit.trailingStopRule}
                  onChange={(e) =>
                    updateRisk({ trailingStopRule: e.target.value })
                  }
                  placeholder="e.g. Trail behind 15m higher lows after 1.5R"
                  className="w-full rounded-xl border border-[#1A4040] bg-[#090D0E] px-3.5 py-2.5 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
              </div>
            </div>

            {/* Invalidation Conditions */}
            <div className="rounded-xl border border-[#1A4040]/75 bg-[#0E1415] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-400" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F3F5F4]">
                  Invalidation Conditions
                </h3>
              </div>

              {doc.riskAndExit.invalidationRules.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 rounded-lg border border-[#1A4040]/70 bg-[#111A1A] px-3 py-2"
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
                    className="flex-1 bg-transparent text-sm text-[#F3F5F4] focus:outline-none"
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
                    className="p-1 text-[#A3ADAC] hover:text-[#F3F5F4] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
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
                    className="p-1 text-[#A3ADAC] hover:text-[#F3F5F4] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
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
                    className="p-1 text-[#697776] hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
                  className="flex-1 rounded-lg border border-[#1A4040] bg-[#090D0E] px-3 py-2 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addInvalidationRule}
                  disabled={!newInvalidation.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1A4040] bg-[#172222] px-3 py-2 text-xs font-semibold text-[#F3F5F4] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#EDCB5C]" />
                  Add
                </button>
              </div>
            </div>

            {/* Additional Custom Risk Rules */}
            <div className="rounded-xl border border-[#1A4040]/75 bg-[#0E1415] p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F3F5F4]">
                Additional Risk / Exit Rules
              </h3>

              {doc.riskAndExit.customRules.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 rounded-lg border border-[#1A4040]/70 bg-[#111A1A] px-3 py-2"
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
                    className="flex-1 bg-transparent text-sm text-[#F3F5F4] focus:outline-none"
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
                    className="p-1 text-[#A3ADAC] hover:text-[#F3F5F4] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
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
                    className="p-1 text-[#A3ADAC] hover:text-[#F3F5F4] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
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
                    className="p-1 text-[#697776] hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
                  className="flex-1 rounded-lg border border-[#1A4040] bg-[#090D0E] px-3 py-2 text-sm text-[#F3F5F4] placeholder:text-[#697776] focus:border-[#EDCB5C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomRiskRule}
                  disabled={!newCustomRisk.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#1A4040] bg-[#172222] px-3 py-2 text-xs font-semibold text-[#F3F5F4] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#EDCB5C]" />
                  Add
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F3F5F4]">
                  Step 5: Final Trade Checklist
                </h2>
                <p className="text-xs text-[#A3ADAC] mt-0.5">
                  Review your consolidated pre-trade checklist ({consolidatedChecklist.length}{' '}
                  {consolidatedChecklist.length === 1 ? 'rule' : 'rules'}). This exact checklist will appear when logging trades.
                </p>
              </div>
              <span className="rounded-lg border border-[#1A4040] bg-[#0E1415] px-3 py-1.5 text-xs font-mono text-[#EDCB5C]">
                {doc.meta.instrument || 'Multi-Asset'} · {doc.meta.higherTimeframe || 'HTF'} → {doc.meta.entryTimeframe || 'Entry'}
              </span>
            </div>

            {consolidatedChecklist.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#1A4040] bg-[#0E1415] p-8 text-center">
                <p className="text-sm text-[#A3ADAC]">
                  No rules configured yet. Go back to Steps 2–4 to add market, entry, or risk rules.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {consolidatedChecklist.map((rule, idx) => {
                  const isStructuredRisk = rule.id.startsWith('risk-') && !doc.riskAndExit.customRules.some((r) => r.id === rule.id);
                  return (
                    <div
                      key={`${rule.id}-${idx}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-[#1A4040]/70 bg-[#0E1415] px-4 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="font-mono text-xs text-[#697776] w-6 shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="rounded border border-[#1A4040] bg-[#172222] px-2 py-0.5 text-[10px] font-mono uppercase text-[#EDCB5C] shrink-0">
                          {rule.category?.replace('_', ' ') ?? rule.kind ?? 'rule'}
                        </span>
                        <input
                          type="text"
                          value={rule.label}
                          onChange={(e) => handleStep5EditRule(rule.id, e.target.value)}
                          aria-label={`Checklist rule ${idx + 1}`}
                          className="flex-1 min-w-0 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm text-[#F3F5F4] focus:border-[#1A4040] focus:bg-[#090D0E] focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                        <span
                          className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded ${
                            rule.required !== false
                              ? 'bg-[#EDCB5C]/10 text-[#EDCB5C]'
                              : 'bg-[#172222] text-[#697776]'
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
                              className="rounded p-1 text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] cursor-pointer"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStep5MoveRule(rule.id, 'down')}
                              aria-label="Move rule down"
                              className="rounded p-1 text-[#A3ADAC] hover:bg-[#172222] hover:text-[#F3F5F4] cursor-pointer"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleStep5RemoveRule(rule.id)}
                          aria-label="Remove rule"
                          className="rounded p-1 text-[#697776] hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[#1A4040]/60">
              <button
                type="button"
                disabled={busy}
                onClick={onSaveDraft}
                className="rounded-xl border border-[#1A4040] bg-[#172222] hover:border-[#EDCB5C]/50 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-[#F3F5F4] transition cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save as Draft'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onSaveActivate}
                className="rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-[#090D0E] transition cursor-pointer"
              >
                {busy ? 'Saving...' : 'Activate Strategy'}
              </button>
            </div>
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-[#1A4040]/60">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1A4040] bg-[#0E1415] hover:bg-[#172222] disabled:opacity-40 px-4 py-2 text-xs font-semibold text-[#A3ADAC] hover:text-[#F3F5F4] transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Previous
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] px-4 py-2 text-xs font-semibold text-[#090D0E] transition cursor-pointer"
            >
              Next Step
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <span className="text-xs text-[#697776]">
              Ready to save or activate
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
