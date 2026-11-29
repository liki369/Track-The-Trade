import {
  CheckCircle2,
  Clock,
  CornerDownRight,
  GitBranch,
  GitMerge,
  ShieldAlert,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import type { StrategyNodeKind } from '@/types/journal';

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
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
    border: 'border-cyan-500/40',
    glow: 'shadow-cyan-500/10',
    stroke: '#22d3ee',
    placeholder: 'Condition (e.g. 1H critical zone retest)',
    icon: GitBranch,
  },
  then: {
    kind: 'then',
    label: 'THEN',
    shortLabel: 'THEN',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    border: 'border-emerald-500/40',
    glow: 'shadow-emerald-500/10',
    stroke: '#10b981',
    placeholder: 'Action (e.g. Enter Long at retest)',
    icon: CheckCircle2,
  },
  else: {
    kind: 'else',
    label: 'ELSE',
    shortLabel: 'ELSE',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    border: 'border-rose-500/40',
    glow: 'shadow-rose-500/10',
    stroke: '#f43f5e',
    placeholder: 'Fallback (e.g. Skip trade & wait)',
    icon: CornerDownRight,
  },
  and_or: {
    kind: 'and_or',
    label: 'AND / OR',
    shortLabel: 'AND/OR',
    badge: 'bg-violet-500/15 text-violet-300 border-violet-500/40',
    border: 'border-violet-500/40',
    glow: 'shadow-violet-500/10',
    stroke: '#a78bfa',
    placeholder: 'Group conditions (e.g. HTF bias bullish AND volume spike)',
    icon: GitMerge,
  },
  wait: {
    kind: 'wait',
    label: 'WAIT / UNTIL',
    shortLabel: 'WAIT',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    border: 'border-amber-500/40',
    glow: 'shadow-amber-500/10',
    stroke: '#f59e0b',
    placeholder: 'Wait trigger (e.g. Wait until 15m candle closes above level)',
    icon: Clock,
  },
  invalidate: {
    kind: 'invalidate',
    label: 'INVALIDATE',
    shortLabel: 'INV',
    badge: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    border: 'border-orange-500/40',
    glow: 'shadow-orange-500/10',
    stroke: '#fb923c',
    placeholder: 'Void rule (e.g. Invalidate if 1H swing low breaks)',
    icon: ShieldAlert,
  },
  risk: {
    kind: 'risk',
    label: 'RISK / EXIT',
    shortLabel: 'RISK',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    border: 'border-sky-500/40',
    glow: 'shadow-sky-500/10',
    stroke: '#38bdf8',
    placeholder: 'Risk & exit (e.g. Max 1% risk, hard SL, TP at 2R)',
    icon: ShieldCheck,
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
];

export function getNodeMeta(kind?: StrategyNodeKind | null): StrategyNodeMeta {
  if (kind && STRATEGY_NODE_META[kind]) {
    return STRATEGY_NODE_META[kind];
  }
  return STRATEGY_NODE_META.if;
}
