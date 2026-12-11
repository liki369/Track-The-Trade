'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeftRight,
  CheckSquare,
  Plus,
  Square,
} from 'lucide-react';
import {
  TREE_CARD_HEIGHT,
  TREE_CARD_WIDTH,
  buildDecisionTreeLayout,
  getNodeMeta,
  type TreeOrientation,
} from '@/lib/strategyNodes';
import { computeAdherenceScore } from '@/lib/trading';
import { parseStrategyRules } from '@/lib/strategyAdapter';
import type { Strategy } from '@/types/journal';

interface FlowChecklistTreeProps {
  strategy: Strategy;
  onLogTrade: () => void;
}

export default function FlowChecklistTree({
  strategy,
  onLogTrade,
}: FlowChecklistTreeProps) {
  const [orientation, setOrientation] =
    useState<TreeOrientation>('horizontal');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  const layout = useMemo(() => {
    const flowRules = Array.isArray(strategy.rules)
      ? strategy.rules
      : parseStrategyRules(strategy.rules, strategy.is_active).legacyFlowNodes;
    return buildDecisionTreeLayout(flowRules, orientation);
  }, [strategy.rules, strategy.is_active, orientation]);

  const trackableNodes = useMemo(
    () => layout.nodes.filter((n) => n.rule.kind !== 'note'),
    [layout.nodes]
  );

  const followedCount = useMemo(
    () => trackableNodes.filter((n) => Boolean(checkedIds[n.rule.id])).length,
    [trackableNodes, checkedIds]
  );

  const adherenceScore = useMemo(() => {
    if (trackableNodes.length === 0) return 100;
    return computeAdherenceScore(
      trackableNodes.map((n) => ({
        id: n.rule.id,
        label: n.rule.label,
        followed: Boolean(checkedIds[n.rule.id]),
      }))
    );
  }, [trackableNodes, checkedIds]);

  function toggleNode(id: string) {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function checkAll() {
    const next: Record<string, boolean> = {};
    for (const n of trackableNodes) next[n.rule.id] = true;
    setCheckedIds(next);
  }

  function resetAll() {
    setCheckedIds({});
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 overflow-hidden">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Decision Tree Checklist
          </h2>
          <p className="text-xs text-slate-400">
            Click any rule node in the flow to mark whether it was followed or skipped due to market formation and trends.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Horizontal / Vertical Switch */}
          <div
            role="group"
            aria-label="Flowchart orientation"
            className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1"
          >
            <button
              type="button"
              onClick={() => setOrientation('horizontal')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                orientation === 'horizontal'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Horizontal
            </button>
            <button
              type="button"
              onClick={() => setOrientation('vertical')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                orientation === 'vertical'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <ArrowDownUp className="h-3.5 w-3.5" />
              Vertical
            </button>
          </div>

          {trackableNodes.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5">
              <button
                type="button"
                onClick={checkAll}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                All
              </button>
              <span className="text-slate-700">|</span>
              <button
                type="button"
                onClick={resetAll}
                className="text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Reset
              </button>
              <span
                className={`ml-1 rounded-md px-2 py-0.5 text-xs font-mono font-semibold ${
                  adherenceScore === 100
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : adherenceScore >= 50
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {followedCount}/{trackableNodes.length} ({adherenceScore}%)
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onLogTrade}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-semibold text-slate-950 transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Log Trade
          </button>
        </div>
      </div>

      {/* Flowchart Tree Plane */}
      {layout.nodes.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-400">
          This strategy has no flowchart nodes yet. Open it in the Studio to add rules.
        </div>
      ) : (
        <div
          className="relative w-full overflow-auto bg-slate-950 p-4"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(148, 163, 184, 0.05) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(148, 163, 184, 0.05) 1px, transparent 1px)
            `,
            backgroundSize: '32px 32px',
          }}
        >
          <div
            className="relative mx-auto"
            style={{ width: layout.width, height: layout.height }}
          >
            {/* Thick Curved Ribbon Connectors */}
            <svg
              width={layout.width}
              height={layout.height}
              className="pointer-events-none absolute inset-0"
            >
              {layout.edges.map((edge) => {
                const meta = getNodeMeta(edge.kind);
                const d =
                  orientation === 'horizontal'
                    ? (() => {
                        const midX = (edge.fromX + edge.toX) / 2;
                        return `M ${edge.fromX} ${edge.fromY} C ${midX} ${edge.fromY}, ${midX} ${edge.toY}, ${edge.toX} ${edge.toY}`;
                      })()
                    : (() => {
                        const midY = (edge.fromY + edge.toY) / 2;
                        return `M ${edge.fromX} ${edge.fromY} C ${edge.fromX} ${midY}, ${edge.toX} ${midY}, ${edge.toX} ${edge.toY}`;
                      })();

                return (
                  <path
                    key={edge.id}
                    d={d}
                    fill="none"
                    stroke={meta.stroke}
                    strokeWidth="6"
                    strokeOpacity="0.75"
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>

            {/* Decision Tree Checklist Cards */}
            {layout.nodes.map(({ rule, x, y }) => {
              const meta = getNodeMeta(rule.kind);
              const Icon = meta.icon;
              const isNote = rule.kind === 'note';
              const isChecked = Boolean(checkedIds[rule.id]);

              if (isNote) {
                return (
                  <div
                    key={rule.id}
                    style={{
                      left: x,
                      top: y,
                      width: TREE_CARD_WIDTH,
                      height: TREE_CARD_HEIGHT,
                    }}
                    className={`absolute rounded-xl border bg-slate-900/95 p-3.5 shadow-lg flex flex-col justify-between ${meta.border}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase ${meta.badge}`}
                      >
                        <Icon className="h-3 w-3" />
                        {meta.label}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-300 whitespace-pre-wrap break-words line-clamp-4 leading-relaxed">
                      {rule.label}
                    </p>
                  </div>
                );
              }

              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => toggleNode(rule.id)}
                  style={{
                    left: x,
                    top: y,
                    width: TREE_CARD_WIDTH,
                    height: TREE_CARD_HEIGHT,
                  }}
                  className={`absolute rounded-xl border p-3.5 text-left shadow-xl transition cursor-pointer flex flex-col justify-between ${
                    isChecked
                      ? 'border-emerald-400 bg-emerald-950/50 ring-2 ring-emerald-500/30'
                      : `${meta.border} bg-slate-900/95 hover:bg-slate-900`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase ${meta.badge}`}
                    >
                      <Icon className="h-3 w-3" />
                      {meta.label}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          isChecked ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {isChecked ? 'Followed' : 'Skipped'}
                      </span>
                      {isChecked ? (
                        <CheckSquare className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-500" />
                      )}
                    </div>
                  </div>

                  <p className="mt-2 text-xs font-medium text-slate-100 whitespace-pre-wrap break-words line-clamp-4 leading-relaxed">
                    {rule.label}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
