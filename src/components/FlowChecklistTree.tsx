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
import { Button, StatusBadge } from '@/components/ui';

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
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Decision Tree Checklist
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Click any rule node in the flow to mark whether it was followed or skipped.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Horizontal / Vertical Switch */}
          <div
            role="group"
            aria-label="Flowchart orientation"
            className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1"
          >
            <button
              type="button"
              aria-pressed={orientation === 'horizontal'}
              onClick={() => setOrientation('horizontal')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                orientation === 'horizontal'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              Horizontal
            </button>
            <button
              type="button"
              aria-pressed={orientation === 'vertical'}
              onClick={() => setOrientation('vertical')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                orientation === 'vertical'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
              Vertical
            </button>
          </div>

          {trackableNodes.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5">
              <button
                type="button"
                onClick={checkAll}
                className="text-xs font-medium text-[var(--accent-primary)] hover:text-[var(--accent-primary-hover)] cursor-pointer"
              >
                All
              </button>
              <span className="text-[var(--border-strong)]">|</span>
              <button
                type="button"
                onClick={resetAll}
                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Reset
              </button>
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
                {followedCount}/{trackableNodes.length} ({adherenceScore}%)
              </StatusBadge>
            </div>
          )}

          <Button
            variant="primary"
            size="sm"
            onClick={onLogTrade}
            leftIcon={<Plus className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />}
          >
            Log Trade
          </Button>
        </div>
      </div>

      {/* Flowchart Tree Plane */}
      {layout.nodes.length === 0 ? (
        <div className="p-10 text-center text-sm text-[var(--text-secondary)]">
          This strategy has no flowchart nodes yet. Edit it to add rules.
        </div>
      ) : (
        <div
          className="relative w-full overflow-auto bg-[var(--bg-canvas)] p-4"
          style={{
            backgroundImage: `
              linear-gradient(to right, rgba(148, 163, 184, 0.08) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(148, 163, 184, 0.08) 1px, transparent 1px)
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
                    strokeWidth="5"
                    strokeOpacity="0.7"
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
                    className={`absolute rounded-xl border bg-[var(--bg-surface)] p-3.5 shadow-md flex flex-col justify-between ${meta.border}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase ${meta.badge}`}
                      >
                        <Icon className="h-3 w-3" aria-hidden="true" />
                        {meta.label}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[var(--text-secondary)] whitespace-pre-wrap break-words line-clamp-4 leading-relaxed">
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
                  aria-pressed={isChecked}
                  style={{
                    left: x,
                    top: y,
                    width: TREE_CARD_WIDTH,
                    height: TREE_CARD_HEIGHT,
                  }}
                  className={`absolute rounded-xl border p-3.5 text-left shadow-md transition-colors cursor-pointer flex flex-col justify-between ${
                    isChecked
                      ? 'border-[var(--status-profit)] bg-[var(--status-profit-bg)] ring-2 ring-[var(--status-profit)]/30'
                      : `${meta.border} bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]`
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase ${meta.badge}`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {meta.label}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          isChecked
                            ? 'text-[var(--status-profit)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {isChecked ? 'Followed' : 'Skipped'}
                      </span>
                      {isChecked ? (
                        <CheckSquare
                          className="h-4 w-4 text-[var(--status-profit)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Square
                          className="h-4 w-4 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </div>

                  <p className="mt-2 text-xs font-medium text-[var(--text-primary)] whitespace-pre-wrap break-words line-clamp-4 leading-relaxed">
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
