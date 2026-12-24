'use client';

import { useRef, useState } from 'react';
import {
  GitBranch,
  GripHorizontal,
  Link2,
  Plus,
  Trash2,
  Unlink,
} from 'lucide-react';
import {
  STRATEGY_NODE_KINDS,
  STRATEGY_NODE_META,
  getNodeMeta,
} from '@/lib/strategyNodes';
import type { StrategyNodeKind, StrategyRule } from '@/types/journal';
import { StatusBadge } from '@/components/ui';

export interface FlowNode extends StrategyRule {
  kind: StrategyNodeKind;
  x: number;
  y: number;
  parentId: string | null;
  branch: StrategyNodeKind | null;
}

interface StrategyFlowCanvasProps {
  strategyName: string;
  isActive: boolean;
  isDirty: boolean;
  nodes: FlowNode[];
  onChangeNodes: (updater: (prev: FlowNode[]) => FlowNode[]) => void;
  onAddNode: (
    kind: StrategyNodeKind,
    parentId?: string | null,
    branch?: StrategyNodeKind | null
  ) => void;
}

const NODE_WIDTH = 256;
const NODE_HEIGHT = 166;
const MIN_CANVAS_WIDTH = 1400;
const MIN_CANVAS_HEIGHT = 680;

export default function StrategyFlowCanvas({
  strategyName,
  isActive,
  isDirty,
  nodes,
  onChangeNodes,
  onAddNode,
}: StrategyFlowCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [linkingFrom, setLinkingFrom] = useState<{
    sourceId: string;
    branch: StrategyNodeKind;
  } | null>(null);

  const canvasWidth = nodes.reduce(
    (max, n) => Math.max(max, n.x + NODE_WIDTH + 260),
    MIN_CANVAS_WIDTH
  );
  const canvasHeight = nodes.reduce(
    (max, n) => Math.max(max, n.y + NODE_HEIGHT + 260),
    MIN_CANVAS_HEIGHT
  );

  function handlePointerDown(
    e: React.PointerEvent<HTMLDivElement>,
    node: FlowNode
  ) {
    if (!canvasRef.current) return;
    e.stopPropagation();
    const rect = canvasRef.current.getBoundingClientRect();
    const pointerX = e.clientX - rect.left + canvasRef.current.scrollLeft;
    const pointerY = e.clientY - rect.top + canvasRef.current.scrollTop;
    dragOffsetRef.current = {
      dx: pointerX - node.x,
      dy: pointerY - node.y,
    };
    setDraggingId(node.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingId || !canvasRef.current) return;
    e.stopPropagation();
    const rect = canvasRef.current.getBoundingClientRect();
    const pointerX = e.clientX - rect.left + canvasRef.current.scrollLeft;
    const pointerY = e.clientY - rect.top + canvasRef.current.scrollTop;

    const nextX = Math.max(16, pointerX - dragOffsetRef.current.dx);
    const nextY = Math.max(16, pointerY - dragOffsetRef.current.dy);

    onChangeNodes((prev) =>
      prev.map((n) => (n.id === draggingId ? { ...n, x: nextX, y: nextY } : n))
    );
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingId) return;
    setDraggingId(null);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
  }

  function handleCompleteLink(targetId: string) {
    if (!linkingFrom || linkingFrom.sourceId === targetId) {
      setLinkingFrom(null);
      return;
    }
    onChangeNodes((prev) =>
      prev.map((n) =>
        n.id === targetId
          ? {
              ...n,
              parentId: linkingFrom.sourceId,
              branch: linkingFrom.branch,
            }
          : n
      )
    );
    setLinkingFrom(null);
  }

  function handleLabelChange(id: string, label: string) {
    onChangeNodes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, label } : n))
    );
  }

  function handleUnlinkNode(id: string) {
    onChangeNodes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, parentId: null, branch: null } : n
      )
    );
  }

  function handleDeleteNode(id: string) {
    onChangeNodes((prev) =>
      prev
        .filter((n) => n.id !== id)
        .map((n) =>
          n.parentId === id ? { ...n, parentId: null, branch: null } : n
        )
    );
    if (linkingFrom?.sourceId === id) {
      setLinkingFrom(null);
    }
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      {/* Top 2D Plane Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--status-profit)]/30 bg-[var(--status-profit-bg)] text-[var(--status-profit)]">
            <GitBranch className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-sm font-bold text-[var(--text-primary)]">
                {strategyName || 'Untitled Strategy'}
              </h2>
              <StatusBadge
                tone={isActive ? 'active' : 'neutral'}
                className="text-[10px] uppercase"
              >
                {isActive ? 'Active' : 'Paused'}
              </StatusBadge>
              {isDirty && (
                <StatusBadge tone="warn" className="text-[10px] font-mono">
                  unsaved
                </StatusBadge>
              )}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Drag boxes on the 2D plane and connect IF / THEN / ELSE / AND-OR / WAIT / INVALIDATE / RISK nodes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STRATEGY_NODE_KINDS.map((kind) => {
            const meta = STRATEGY_NODE_META[kind];
            const Icon = meta.icon;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => onAddNode(kind)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition hover:brightness-110 cursor-pointer ${meta.badge}`}
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <Icon className="h-3 w-3" aria-hidden="true" />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Linking Banner */}
      {linkingFrom && (
        <div className="flex items-center justify-between gap-3 border-b border-[var(--status-info)]/35 bg-[var(--status-info-bg)] px-4 py-2 text-xs text-[var(--status-info)]">
          <span>
            Linking{' '}
            <strong className="uppercase">
              {getNodeMeta(linkingFrom.branch).label}
            </strong>{' '}
            branch from{' '}
            <span className="font-mono">
              {nodeMap.get(linkingFrom.sourceId)?.label || 'selected node'}
            </span>
            — click any target node&apos;s <strong>Connect Here</strong> button.
          </span>
          <button
            type="button"
            onClick={() => setLinkingFrom(null)}
            className="rounded-md border border-[var(--status-info)]/40 px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--status-info-bg)] cursor-pointer"
          >
            Cancel Link
          </button>
        </div>
      )}

      {/* 2D Graph Background Plane */}
      <div
        ref={canvasRef}
        className="relative h-[62vh] min-h-[540px] w-full overflow-auto resize-y bg-[var(--bg-canvas)] select-none"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(148, 163, 184, 0.10) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(148, 163, 184, 0.10) 1px, transparent 1px),
            linear-gradient(to right, rgba(148, 163, 184, 0.04) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(148, 163, 184, 0.04) 1px, transparent 1px)
          `,
          backgroundSize: '100px 100px, 100px 100px, 20px 20px, 20px 20px',
        }}
      >
        <div
          className="relative"
          style={{ width: canvasWidth, height: canvasHeight }}
        >
          {/* Dynamic SVG Flowchart Connector Lines */}
          <svg
            width={canvasWidth}
            height={canvasHeight}
            className="pointer-events-none absolute inset-0"
          >
            <defs>
              {STRATEGY_NODE_KINDS.map((kind) => {
                const meta = STRATEGY_NODE_META[kind];
                return (
                  <marker
                    key={`marker-${kind}`}
                    id={`arrow-${kind}`}
                    markerWidth="8"
                    markerHeight="8"
                    refX="7"
                    refY="4"
                    orient="auto"
                  >
                    <path d="M0,0 L8,4 L0,8 Z" fill={meta.stroke} />
                  </marker>
                );
              })}
            </defs>

            {nodes.map((node) => {
              if (!node.parentId) return null;
              const parent = nodeMap.get(node.parentId);
              if (!parent) return null;

              const branchMeta = getNodeMeta(node.branch ?? node.kind);
              const startX = parent.x + NODE_WIDTH / 2;
              const startY = parent.y + NODE_HEIGHT;
              const endX = node.x + NODE_WIDTH / 2;
              const endY = node.y;
              const midY = (startY + endY) / 2;

              const pathD = `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`;
              const labelX = (startX + endX) / 2;
              const labelY = midY;
              const pillText = branchMeta.shortLabel;
              const pillWidth = Math.max(40, pillText.length * 7 + 14);

              return (
                <g key={`edge-${parent.id}-${node.id}`}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={branchMeta.stroke}
                    strokeWidth="2"
                    strokeOpacity="0.85"
                    markerEnd={`url(#arrow-${branchMeta.kind})`}
                  />
                  <g transform={`translate(${labelX}, ${labelY})`}>
                    <rect
                      x={-pillWidth / 2}
                      y="-9"
                      width={pillWidth}
                      height="18"
                      rx="5"
                      fill="var(--bg-surface)"
                      stroke={branchMeta.stroke}
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="3.5"
                      textAnchor="middle"
                      fill={branchMeta.stroke}
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      {pillText}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* Empty Canvas Hint */}
          {nodes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-6 py-4 text-center">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  2D Flowchart Plane is empty
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Click <strong>+ IF</strong> in the toolbar above to add your first node.
                </p>
              </div>
            </div>
          )}

          {/* Draggable Rule Nodes */}
          {nodes.map((node) => {
            const style = getNodeMeta(node.kind);
            const Icon = style.icon;
            const isTargetable =
              linkingFrom !== null && linkingFrom.sourceId !== node.id;

            return (
              <div
                key={node.id}
                style={{
                  left: node.x,
                  top: node.y,
                  width: NODE_WIDTH,
                }}
                className={`absolute rounded-xl border bg-[var(--bg-surface)]/95 shadow-lg backdrop-blur-sm transition-shadow ${
                  style.border
                } ${style.glow} ${
                  draggingId === node.id
                    ? 'z-30 ring-2 ring-[var(--accent-primary)]/50'
                    : 'z-10'
                }`}
              >
                {/* Drag Header */}
                <div
                  onPointerDown={(e) => handlePointerDown(e, node)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-2.5 touch-none cursor-grab active:cursor-grabbing"
                >
                  <div className="flex items-center gap-1.5">
                    <GripHorizontal
                      className="h-3.5 w-3.5 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold font-mono uppercase ${style.badge}`}
                    >
                      <Icon className="h-2.5 w-2.5" aria-hidden="true" />
                      {style.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    {node.parentId && (
                      <button
                        type="button"
                        title="Unlink from parent"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => handleUnlinkNode(node.id)}
                        aria-label="Unlink node from parent"
                        className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--status-warn)] cursor-pointer"
                      >
                        <Unlink className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Delete node"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => handleDeleteNode(node.id)}
                      aria-label="Delete node"
                      className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--status-loss-bg)] hover:text-[var(--status-loss)] cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Multi-line Editable Text Box */}
                <div className="p-2.5">
                  <textarea
                    rows={2}
                    value={node.label}
                    onChange={(e) => handleLabelChange(node.id, e.target.value)}
                    placeholder={style.placeholder}
                    className="w-full resize-y rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] leading-relaxed"
                  />
                </div>

                {/* Branching / Linking Footer */}
                <div className="border-t border-[var(--border-subtle)] px-2.5 py-1.5 space-y-1.5">
                  {isTargetable ? (
                    <button
                      type="button"
                      onClick={() => handleCompleteLink(node.id)}
                      className="w-full rounded-md bg-[var(--status-info-bg)] border border-[var(--status-info)]/50 py-1 text-[10px] font-bold text-[var(--status-info)] hover:brightness-110 cursor-pointer"
                    >
                      Connect Here
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          'then',
                          'else',
                          'and_or',
                          'wait',
                          'invalidate',
                          'risk',
                        ] as StrategyNodeKind[]
                      ).map((childKind) => {
                        const childMeta = STRATEGY_NODE_META[childKind];
                        return (
                          <button
                            key={childKind}
                            type="button"
                            title={`Add linked ${childMeta.label} node`}
                            onClick={() =>
                              onAddNode(childKind, node.id, childKind)
                            }
                            className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold transition hover:brightness-110 cursor-pointer ${childMeta.badge}`}
                          >
                            +{childMeta.shortLabel}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        title="Link to an existing node"
                        onClick={() =>
                          setLinkingFrom({
                            sourceId: node.id,
                            branch: node.kind === 'else' ? 'else' : 'then',
                          })
                        }
                        className="ml-auto inline-flex items-center gap-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)] cursor-pointer"
                      >
                        <Link2 className="h-2.5 w-2.5" aria-hidden="true" />
                        Link
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
