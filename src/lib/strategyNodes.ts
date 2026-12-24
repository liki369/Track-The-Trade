import {
  CheckCircle2,
  Clock,
  CornerDownRight,
  FileText,
  GitBranch,
  GitMerge,
  ShieldAlert,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import type { StrategyNodeKind, StrategyRule } from '@/types/journal';

export interface StrategyNodeMeta {
  kind: StrategyNodeKind;
  label: string;
  shortLabel: string;
  badge: string;
  border: string;
  glow: string;
  stroke: string;
  placeholder: string;
  icon: LucideIcon;
}

export const STRATEGY_NODE_META: Record<StrategyNodeKind, StrategyNodeMeta> = {
  if: {
    kind: 'if',
    label: 'IF',
    shortLabel: 'IF',
    badge:
      'bg-cyan-500/15 text-cyan-300 border-cyan-500/40 [.light_&]:bg-cyan-50 [.light_&]:text-cyan-800 [.light_&]:border-cyan-300',
    border: 'border-cyan-500/40 [.light_&]:border-cyan-300',
    glow: 'shadow-cyan-500/10',
    stroke: '#06b6d4',
    placeholder: 'Condition (e.g. 1H critical zone retest)',
    icon: GitBranch,
  },
  then: {
    kind: 'then',
    label: 'THEN',
    shortLabel: 'THEN',
    badge:
      'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 [.light_&]:bg-emerald-50 [.light_&]:text-emerald-800 [.light_&]:border-emerald-300',
    border: 'border-emerald-500/40 [.light_&]:border-emerald-300',
    glow: 'shadow-emerald-500/10',
    stroke: '#10b981',
    placeholder: 'Action (e.g. Enter Long at retest)',
    icon: CheckCircle2,
  },
  else: {
    kind: 'else',
    label: 'ELSE',
    shortLabel: 'ELSE',
    badge:
      'bg-rose-500/15 text-rose-300 border-rose-500/40 [.light_&]:bg-rose-50 [.light_&]:text-rose-800 [.light_&]:border-rose-300',
    border: 'border-rose-500/40 [.light_&]:border-rose-300',
    glow: 'shadow-rose-500/10',
    stroke: '#f43f5e',
    placeholder: 'Fallback (e.g. Skip trade & wait)',
    icon: CornerDownRight,
  },
  and_or: {
    kind: 'and_or',
    label: 'AND / OR',
    shortLabel: 'AND/OR',
    badge:
      'bg-violet-500/15 text-violet-300 border-violet-500/40 [.light_&]:bg-violet-50 [.light_&]:text-violet-800 [.light_&]:border-violet-300',
    border: 'border-violet-500/40 [.light_&]:border-violet-300',
    glow: 'shadow-violet-500/10',
    stroke: '#8b5cf6',
    placeholder: 'Group conditions (e.g. HTF bias bullish AND volume spike)',
    icon: GitMerge,
  },
  wait: {
    kind: 'wait',
    label: 'WAIT / UNTIL',
    shortLabel: 'WAIT',
    badge:
      'bg-amber-500/15 text-amber-300 border-amber-500/40 [.light_&]:bg-amber-50 [.light_&]:text-amber-800 [.light_&]:border-amber-300',
    border: 'border-amber-500/40 [.light_&]:border-amber-300',
    glow: 'shadow-amber-500/10',
    stroke: '#d97706',
    placeholder: 'Wait trigger (e.g. Wait until 15m candle closes above level)',
    icon: Clock,
  },
  invalidate: {
    kind: 'invalidate',
    label: 'INVALIDATE',
    shortLabel: 'INV',
    badge:
      'bg-orange-500/15 text-orange-300 border-orange-500/40 [.light_&]:bg-orange-50 [.light_&]:text-orange-800 [.light_&]:border-orange-300',
    border: 'border-orange-500/40 [.light_&]:border-orange-300',
    glow: 'shadow-orange-500/10',
    stroke: '#ea580c',
    placeholder: 'Void rule (e.g. Invalidate if 1H swing low breaks)',
    icon: ShieldAlert,
  },
  risk: {
    kind: 'risk',
    label: 'RISK / EXIT',
    shortLabel: 'RISK',
    badge:
      'bg-sky-500/15 text-sky-300 border-sky-500/40 [.light_&]:bg-sky-50 [.light_&]:text-sky-800 [.light_&]:border-sky-300',
    border: 'border-sky-500/40 [.light_&]:border-sky-300',
    glow: 'shadow-sky-500/10',
    stroke: '#0284c7',
    placeholder: 'Risk & exit (e.g. Max 1% risk, hard SL, TP at 2R)',
    icon: ShieldCheck,
  },
  note: {
    kind: 'note',
    label: 'DESCRIPTION',
    shortLabel: 'DESC',
    badge:
      'bg-slate-500/15 text-slate-300 border-slate-500/40 [.light_&]:bg-slate-100 [.light_&]:text-slate-700 [.light_&]:border-slate-300',
    border: 'border-slate-500/40 [.light_&]:border-slate-300',
    glow: 'shadow-slate-500/10',
    stroke: '#64748b',
    placeholder: 'Strategy description or context note...',
    icon: FileText,
  },
};

export const STRATEGY_NODE_KINDS: StrategyNodeKind[] = [
  'if',
  'then',
  'else',
  'and_or',
  'wait',
  'invalidate',
  'risk',
  'note',
];

export function getNodeMeta(kind?: StrategyNodeKind | null): StrategyNodeMeta {
  if (kind && STRATEGY_NODE_META[kind]) {
    return STRATEGY_NODE_META[kind];
  }
  return STRATEGY_NODE_META.if;
}

/**
 * Orders flowchart rules in topological parent -> child traversal order
 * so checklists follow the user's decision flow.
 */
export function orderStrategyRulesByFlow(
  rules: StrategyRule[] | null | undefined
): StrategyRule[] {
  if (!rules || rules.length === 0) return [];
  const byId = new Map(rules.map((r) => [r.id, r]));
  const children = new Map<string, StrategyRule[]>();

  for (const rule of rules) {
    if (rule.parentId && byId.has(rule.parentId)) {
      const list = children.get(rule.parentId) ?? [];
      list.push(rule);
      children.set(rule.parentId, list);
    }
  }

  const visited = new Set<string>();
  const ordered: StrategyRule[] = [];

  function visit(node: StrategyRule) {
    if (visited.has(node.id)) return;
    visited.add(node.id);
    ordered.push(node);
    const kids = children.get(node.id) ?? [];
    for (const child of kids) {
      visit(child);
    }
  }

  const roots = rules.filter((r) => !r.parentId || !byId.has(r.parentId));
  for (const root of roots) {
    visit(root);
  }
  for (const rule of rules) {
    visit(rule);
  }

  return ordered;
}

export type TreeOrientation = 'horizontal' | 'vertical';

export interface PositionedTreeNode {
  rule: StrategyRule;
  x: number;
  y: number;
  depth: number;
}

export interface TreeEdge {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  kind: StrategyNodeKind;
}

export const TREE_CARD_WIDTH = 250;
export const TREE_CARD_HEIGHT = 128;

/**
 * Computes clean non-overlapping positions and curved edge coordinates
 * for a horizontal (left-to-right) or vertical (top-to-bottom) decision tree.
 */
export function buildDecisionTreeLayout(
  rules: StrategyRule[] | null | undefined,
  orientation: TreeOrientation
): {
  nodes: PositionedTreeNode[];
  edges: TreeEdge[];
  width: number;
  height: number;
} {
  if (!rules || rules.length === 0) {
    return { nodes: [], edges: [], width: 640, height: 320 };
  }

  const byId = new Map(rules.map((r) => [r.id, r]));
  const childrenMap = new Map<string, StrategyRule[]>();

  for (const r of rules) {
    if (r.parentId && byId.has(r.parentId) && r.parentId !== r.id) {
      const list = childrenMap.get(r.parentId) ?? [];
      list.push(r);
      childrenMap.set(r.parentId, list);
    }
  }

  const roots = rules.filter(
    (r) => !r.parentId || !byId.has(r.parentId) || r.parentId === r.id
  );
  if (roots.length === 0) {
    roots.push(rules[0]);
  }

  const visited = new Set<string>();
  const leafCountMemo = new Map<string, number>();

  function countLeaves(id: string, stack: Set<string>): number {
    if (leafCountMemo.has(id)) return leafCountMemo.get(id)!;
    if (stack.has(id)) return 1;
    stack.add(id);
    const kids = (childrenMap.get(id) ?? []).filter((c) => !stack.has(c.id));
    const count =
      kids.length === 0
        ? 1
        : kids.reduce((sum, c) => sum + countLeaves(c.id, stack), 0);
    stack.delete(id);
    leafCountMemo.set(id, count);
    return count;
  }

  const colGap = 110;
  const rowGap = 72;
  const slotPitchH = TREE_CARD_HEIGHT + 28;
  const slotPitchV = TREE_CARD_WIDTH + 32;
  const pad = 32;

  const positioned: PositionedTreeNode[] = [];

  function assignPositions(
    rule: StrategyRule,
    depth: number,
    slotStart: number
  ) {
    if (visited.has(rule.id)) return;
    visited.add(rule.id);

    const leaves = countLeaves(rule.id, new Set());
    const centerSlot = slotStart + (leaves - 1) / 2;

    const x =
      orientation === 'horizontal'
        ? pad + depth * (TREE_CARD_WIDTH + colGap)
        : pad + centerSlot * slotPitchV;
    const y =
      orientation === 'horizontal'
        ? pad + centerSlot * slotPitchH
        : pad + depth * (TREE_CARD_HEIGHT + rowGap);

    positioned.push({ rule, x, y, depth });

    const kids = childrenMap.get(rule.id) ?? [];
    let cursor = slotStart;
    for (const child of kids) {
      if (visited.has(child.id)) continue;
      const childLeaves = countLeaves(child.id, new Set());
      assignPositions(child, depth + 1, cursor);
      cursor += childLeaves;
    }
  }

  let rootCursor = 0;
  for (const root of roots) {
    if (visited.has(root.id)) continue;
    const rootLeaves = countLeaves(root.id, new Set());
    assignPositions(root, 0, rootCursor);
    rootCursor += rootLeaves;
  }

  // Fallback for any disconnected cycle nodes
  for (const r of rules) {
    if (!visited.has(r.id)) {
      assignPositions(r, 0, rootCursor);
      rootCursor += 1;
    }
  }

  const posMap = new Map(positioned.map((p) => [p.rule.id, p]));
  const edges: TreeEdge[] = [];

  for (const item of positioned) {
    const parentId = item.rule.parentId;
    if (!parentId) continue;
    const parentPos = posMap.get(parentId);
    if (!parentPos || parentPos === item) continue;

    const fromX =
      orientation === 'horizontal'
        ? parentPos.x + TREE_CARD_WIDTH
        : parentPos.x + TREE_CARD_WIDTH / 2;
    const fromY =
      orientation === 'horizontal'
        ? parentPos.y + TREE_CARD_HEIGHT / 2
        : parentPos.y + TREE_CARD_HEIGHT;

    const toX =
      orientation === 'horizontal'
        ? item.x
        : item.x + TREE_CARD_WIDTH / 2;
    const toY =
      orientation === 'horizontal'
        ? item.y + TREE_CARD_HEIGHT / 2
        : item.y;

    edges.push({
      id: `${parentId}->${item.rule.id}`,
      fromX,
      fromY,
      toX,
      toY,
      kind: item.rule.branch ?? item.rule.kind ?? 'if',
    });
  }

  const width =
    positioned.reduce((m, p) => Math.max(m, p.x + TREE_CARD_WIDTH + pad), 0) ||
    640;
  const height =
    positioned.reduce((m, p) => Math.max(m, p.y + TREE_CARD_HEIGHT + pad), 0) ||
    320;

  return { nodes: positioned, edges, width, height };
}
