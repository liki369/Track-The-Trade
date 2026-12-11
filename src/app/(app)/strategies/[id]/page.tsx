'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckSquare,
  GitBranch,
  ListChecks,
  Pencil,
  Plus,
  Square,
} from 'lucide-react';
import {
  getStrategySummary,
  parseStrategyRules,
  toChecklistRules,
} from '@/lib/strategyAdapter';
import { applyRuleAuditChange, computeAdherenceScore } from '@/lib/trading';
import { useAppContext } from '@/components/AppProvider';
import FlowChecklistTree from '@/components/FlowChecklistTree';

export default function StrategyDetailPage() {
  const params = useParams<{ id: string }>();
  const { strategies, openNewTradeModal } = useAppContext();
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [viewTab, setViewTab] = useState<'checklist' | 'flowchart'>('checklist');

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
      <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] p-8 text-center space-y-4">
        <p className="text-base font-semibold text-[#F3F5F4]">
          Strategy not found
        </p>
        <p className="text-xs text-[#A3ADAC]">
          It may have been archived or not saved yet.
        </p>
        <Link
          href="/strategies"
          className="inline-flex items-center gap-2 rounded-xl border border-[#1A4040] bg-[#172222] px-4 py-2 text-xs font-semibold text-[#F3F5F4] hover:border-[#EDCB5C]/50 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Strategy Library
        </Link>
      </div>
    );
  }

  const hasFlowchart = parsed.legacyFlowNodes.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            href="/strategies"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3ADAC] hover:text-[#EDCB5C] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Strategy Library
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#F3F5F4]">
              {strategy.name}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase border ${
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

          {strategy.description && (
            <p className="text-sm text-[#A3ADAC] max-w-2xl">
              {strategy.description}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#A3ADAC]">
            <span className="rounded-lg border border-[#1A4040]/70 bg-[#111A1A] px-2.5 py-1">
              {summary.instrument}
            </span>
            <span className="rounded-lg border border-[#1A4040]/70 bg-[#111A1A] px-2.5 py-1">
              {summary.session}
            </span>
            <span className="rounded-lg border border-[#1A4040]/70 bg-[#111A1A] px-2.5 py-1">
              HTF {summary.higherTimeframe} · Entry {summary.entryTimeframe}
            </span>
            <span className="rounded-lg border border-[#1A4040]/70 bg-[#111A1A] px-2.5 py-1 text-[#EDCB5C]">
              {summary.ruleCount} rules
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`/strategies?edit=${strategy.id}`}
            className="inline-flex items-center gap-2 rounded-xl border border-[#1A4040] bg-[#172222] hover:border-[#EDCB5C]/50 px-4 py-2 text-xs font-semibold text-[#F3F5F4] transition"
          >
            <Pencil className="h-3.5 w-3.5 text-[#EDCB5C]" />
            Edit Strategy
          </Link>
          <button
            type="button"
            onClick={() => openNewTradeModal(strategy.id)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#EDCB5C] hover:bg-[#F29F05] px-4 py-2 text-xs font-semibold text-[#090D0E] transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Log Trade
          </button>
        </div>
      </div>

      {/* View Switcher if legacy flowchart exists */}
      {hasFlowchart && (
        <div className="inline-flex rounded-xl border border-[#1A4040] bg-[#111A1A] p-1">
          <button
            type="button"
            onClick={() => setViewTab('checklist')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              viewTab === 'checklist'
                ? 'bg-[#EDCB5C] text-[#090D0E]'
                : 'text-[#A3ADAC] hover:text-[#F3F5F4]'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            Pre-Trade Checklist
          </button>
          <button
            type="button"
            onClick={() => setViewTab('flowchart')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              viewTab === 'flowchart'
                ? 'bg-[#EDCB5C] text-[#090D0E]'
                : 'text-[#A3ADAC] hover:text-[#F3F5F4]'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            Legacy Flowchart View
          </button>
        </div>
      )}

      {/* Checklist View */}
      {viewTab === 'checklist' && (
        <div className="rounded-2xl border border-[#1A4040]/75 bg-[#111A1A] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1A4040]/70 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#F3F5F4]">
                Pre-Trade Execution Checklist
              </h2>
              <p className="text-xs text-[#A3ADAC]">
                Verify each condition manually before entering a position.
              </p>
            </div>

            {checklist.length > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-[#1A4040] bg-[#090D0E] px-3 py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    for (const r of checklist) next[r.id] = true;
                    setCheckedIds(next);
                  }}
                  className="text-xs font-medium text-[#EDCB5C] hover:text-[#F29F05] cursor-pointer"
                >
                  Check All
                </button>
                <span className="text-[#1A4040]">|</span>
                <button
                  type="button"
                  onClick={() => setCheckedIds({})}
                  className="text-xs font-medium text-[#A3ADAC] hover:text-[#F3F5F4] cursor-pointer"
                >
                  Reset
                </button>
                <span className="ml-1 rounded-md bg-[#172222] px-2 py-0.5 text-xs font-mono font-semibold text-[#EDCB5C]">
                  {followedCount}/{requiredChecklist.length} ({adherenceScore}%)
                </span>
              </div>
            )}
          </div>

          {checklist.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#A3ADAC]">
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
                    onClick={() => handleToggleRule(rule.id)}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
                      isSubRule
                        ? 'w-[calc(100%-1.25rem)] sm:w-[calc(100%-1.75rem)] ml-5 sm:ml-7 border-l-2 border-l-[#EDCB5C]/50'
                        : 'w-full'
                    } ${
                      isChecked
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-[#F3F5F4]'
                        : 'border-[#1A4040]/70 bg-[#0E1415] text-[#A3ADAC] hover:border-[#1A4040]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isChecked ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-[#697776]" />
                      )}
                      {isSubRule && (
                        <span className="rounded border border-[#1A4040] bg-[#090D0E] px-1.5 py-0.5 text-[10px] font-mono uppercase text-[#A3ADAC] shrink-0">
                          SUB
                        </span>
                      )}
                      <span className="rounded border border-[#1A4040] bg-[#172222] px-2 py-0.5 text-[10px] font-mono uppercase text-[#EDCB5C] shrink-0">
                        {rule.category?.replace('_', ' ') ?? rule.kind ?? 'rule'}
                      </span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase shrink-0 ${
                          rule.required === false
                            ? 'border-[#1A4040] bg-[#090D0E] text-[#697776]'
                            : 'border-[#EDCB5C]/30 bg-[#EDCB5C]/10 text-[#EDCB5C]'
                        }`}
                      >
                        {rule.required === false ? 'Optional' : 'Required'}
                      </span>
                      <span className="text-sm text-[#F3F5F4] break-words">
                        {rule.label}
                      </span>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-mono uppercase ${
                        isChecked ? 'text-emerald-400' : 'text-[#697776]'
                      }`}
                    >
                      {isChecked ? 'Checked' : 'Pending'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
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
    </div>
  );
}
