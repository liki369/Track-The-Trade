import { orderStrategyRulesByFlow } from './strategyNodes.ts';
import type {
  ConditionalBlock,
  ConditionalBlockKind,
  ConditionGroup,
  ConditionItem,
  ConditionOperator,
  RiskExitConfig,
  RuleCategory,
  Strategy,
  StrategyBuilderMode,
  StrategyDocumentV2,
  StrategyMetadata,
  StrategyNodeKind,
  StrategyRule,
  StrategyStatus,
} from '../types/journal';

export function createRuleId(prefix = 'rule'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyMetadata(): StrategyMetadata {
  return {
    instrument: '',
    marketCategory: 'Forex',
    session: 'New York',
    higherTimeframe: '1H',
    entryTimeframe: '15m',
    strategyCategory: 'Breakout',
  };
}

export function createEmptyConditionGroup(
  operator: ConditionOperator = 'AND',
  label?: string
): ConditionGroup {
  return {
    id: createRuleId('grp'),
    operator,
    label,
    items: [],
    groups: [],
  };
}

export function createEmptyRiskExitConfig(): RiskExitConfig {
  return {
    stopLossRule: '',
    positionSizingRule: '',
    maxRiskPerTrade: '1%',
    maxDailyLoss: '',
    takeProfitRule: '',
    partialExitsRule: '',
    trailingStopRule: '',
    invalidationRules: [],
    customRules: [],
  };
}

export function createEmptyStrategyV2(
  mode: StrategyBuilderMode = 'simple',
  status: StrategyStatus = 'draft'
): StrategyDocumentV2 {
  return {
    version: 2,
    mode,
    status,
    meta: createEmptyMetadata(),
    marketConditions: createEmptyConditionGroup('AND', 'Market Conditions'),
    entryConditions: createEmptyConditionGroup('AND', 'Entry Conditions'),
    riskAndExit: createEmptyRiskExitConfig(),
    conditionalBlocks: [],
  };
}

export function isStrategyDocumentV2(raw: unknown): raw is StrategyDocumentV2 {
  return (
    typeof raw === 'object' &&
    raw !== null &&
    !Array.isArray(raw) &&
    (raw as { version?: unknown }).version === 2
  );
}

function isValidLegacyRule(item: unknown): item is StrategyRule {
  return (
    typeof item === 'object' &&
    item !== null &&
    typeof (item as StrategyRule).id === 'string' &&
    typeof (item as StrategyRule).label === 'string' &&
    (item as StrategyRule).label.trim().length > 0
  );
}

export interface ParsedStrategy {
  isLegacy: boolean;
  doc: StrategyDocumentV2;
  legacyFlowNodes: StrategyRule[];
  legacyUnparsedRules: unknown[];
  hasUnparsedLegacy: boolean;
}

export function parseStrategyRules(
  rawRules: unknown,
  isActive = true
): ParsedStrategy {
  if (isStrategyDocumentV2(rawRules)) {
    const legacyFlowNodes = Array.isArray(rawRules.legacyFlowNodes)
      ? rawRules.legacyFlowNodes
      : [];
    const legacyUnparsedRules = Array.isArray(rawRules.legacyUnparsedRules)
      ? rawRules.legacyUnparsedRules
      : [];

    const normalizedDoc: StrategyDocumentV2 = {
      version: 2,
      mode: rawRules.mode ?? 'simple',
      status: rawRules.status ?? (isActive ? 'active' : 'draft'),
      meta: {
        ...createEmptyMetadata(),
        ...(rawRules.meta ?? {}),
      },
      marketConditions:
        rawRules.marketConditions ?? createEmptyConditionGroup('AND', 'Market Conditions'),
      entryConditions:
        rawRules.entryConditions ?? createEmptyConditionGroup('AND', 'Entry Conditions'),
      riskAndExit: {
        ...createEmptyRiskExitConfig(),
        ...(rawRules.riskAndExit ?? {}),
        invalidationRules: Array.isArray(rawRules.riskAndExit?.invalidationRules)
          ? rawRules.riskAndExit.invalidationRules
          : [],
        customRules: Array.isArray(rawRules.riskAndExit?.customRules)
          ? rawRules.riskAndExit.customRules
          : [],
      },
      conditionalBlocks: Array.isArray(rawRules.conditionalBlocks)
        ? rawRules.conditionalBlocks
        : [],
      legacyFlowNodes: legacyFlowNodes.length > 0 ? legacyFlowNodes : undefined,
      legacyUnparsedRules:
        legacyUnparsedRules.length > 0 ? legacyUnparsedRules : undefined,
    };

    return {
      isLegacy: normalizedDoc.mode === 'flowchart',
      doc: normalizedDoc,
      legacyFlowNodes,
      legacyUnparsedRules,
      hasUnparsedLegacy: legacyUnparsedRules.length > 0,
    };
  }

  if (Array.isArray(rawRules)) {
    const validNodes: StrategyRule[] = [];
    const unparsed: unknown[] = [];

    for (const item of rawRules) {
      if (isValidLegacyRule(item)) {
        validNodes.push(item);
      } else {
        unparsed.push(item);
      }
    }

    const doc = convertLegacyToV2(validNodes, isActive, unparsed);
    doc.mode = 'flowchart';

    return {
      isLegacy: true,
      doc,
      legacyFlowNodes: validNodes,
      legacyUnparsedRules: unparsed,
      hasUnparsedLegacy: unparsed.length > 0,
    };
  }

  // Unknown non-array, non-V2 JSONB — preserve raw JSON safely
  const fallbackDoc = createEmptyStrategyV2('simple', isActive ? 'active' : 'draft');
  const unparsed =
    rawRules !== null && rawRules !== undefined ? [rawRules] : [];
  if (unparsed.length > 0) {
    fallbackDoc.legacyUnparsedRules = unparsed;
  }

  return {
    isLegacy: unparsed.length > 0,
    doc: fallbackDoc,
    legacyFlowNodes: [],
    legacyUnparsedRules: unparsed,
    hasUnparsedLegacy: unparsed.length > 0,
  };
}

function mapLegacyKindToCategory(kind?: StrategyNodeKind): RuleCategory {
  switch (kind) {
    case 'risk':
      return 'risk_exit';
    case 'invalidate':
      return 'invalidation';
    case 'then':
    case 'wait':
      return 'entry_condition';
    case 'if':
    case 'and_or':
    case 'else':
      return 'market_condition';
    default:
      return 'legacy';
  }
}

export function convertLegacyToV2(
  legacyRules: StrategyRule[],
  isActive = true,
  unparsed: unknown[] = []
): StrategyDocumentV2 {
  const ordered = orderStrategyRulesByFlow(legacyRules);
  const doc = createEmptyStrategyV2('simple', isActive ? 'active' : 'draft');
  doc.legacyFlowNodes = legacyRules;
  if (unparsed.length > 0) {
    doc.legacyUnparsedRules = unparsed;
  }

  let marketOrder = 0;
  let entryOrder = 0;
  let riskOrder = 0;
  let invOrder = 0;

  for (const rule of ordered) {
    if (rule.kind === 'note') continue;
    const category = mapLegacyKindToCategory(rule.kind);

    if (category === 'market_condition') {
      doc.marketConditions.items.push({
        id: rule.id,
        label: rule.label,
        category: 'market_condition',
        conditionType: 'custom',
        required: true,
        order: marketOrder++,
      });
    } else if (category === 'entry_condition') {
      doc.entryConditions.items.push({
        id: rule.id,
        label: rule.label,
        category: 'entry_condition',
        conditionType: 'confirmation',
        required: true,
        order: entryOrder++,
      });
    } else if (category === 'invalidation') {
      doc.riskAndExit.invalidationRules.push({
        id: rule.id,
        label: rule.label,
        category: 'invalidation',
        conditionType: 'invalidation',
        required: true,
        order: invOrder++,
      });
    } else {
      doc.riskAndExit.customRules.push({
        id: rule.id,
        label: rule.label,
        category: 'risk_exit',
        conditionType: 'risk',
        required: true,
        order: riskOrder++,
      });
    }
  }

  // Also populate conditionalBlocks so Advanced Mode mirrors the legacy tree cleanly
  doc.conditionalBlocks = ordered
    .filter((r) => r.kind !== 'note')
    .map((r, idx) => ({
      id: r.id,
      kind: mapLegacyKindToConditionalKind(r.kind),
      title: (r.kind ?? 'if').toUpperCase(),
      condition: r.label,
      required: true,
      order: idx,
      children: [],
    }));

  return doc;
}

function mapLegacyKindToConditionalKind(
  kind?: StrategyNodeKind
): ConditionalBlockKind {
  switch (kind) {
    case 'then':
      return 'then';
    case 'else':
      return 'else';
    case 'and_or':
      return 'and';
    case 'wait':
      return 'wait';
    case 'invalidate':
      return 'invalidate';
    case 'risk':
      return 'risk';
    default:
      return 'if';
  }
}

function mapConditionalKindToNodeKind(
  kind: ConditionalBlockKind
): StrategyNodeKind {
  switch (kind) {
    case 'if':
      return 'if';
    case 'then':
      return 'then';
    case 'else':
      return 'else';
    case 'and':
    case 'or':
      return 'and_or';
    case 'wait':
      return 'wait';
    case 'invalidate':
      return 'invalidate';
    case 'risk':
    case 'exit':
      return 'risk';
  }
}

function pushConditionItem(
  item: ConditionItem,
  nodeKind: StrategyNodeKind,
  prefix: string,
  parentId: string | null,
  out: StrategyRule[]
): void {
  if (!item.label.trim()) return;
  const subRules = item.subRules ?? [];
  out.push({
    id: item.id,
    label: parentId ? item.label.trim() : `${prefix}${item.label.trim()}`,
    kind: nodeKind,
    parentId,
    subOperator: subRules.length > 0 ? (item.subOperator ?? 'AND') : undefined,
    category: item.category,
    required: item.required,
    order: out.length,
  });

  if (subRules.length > 0) {
    const sortedSubs = [...subRules].sort((a, b) => a.order - b.order);
    for (const sub of sortedSubs) {
      pushConditionItem(sub, nodeKind, '', item.id, out);
    }
  }
}

function flattenConditionGroup(
  group: ConditionGroup,
  nodeKind: StrategyNodeKind,
  out: StrategyRule[]
): void {
  const sortedItems = [...group.items].sort((a, b) => a.order - b.order);
  const hasCustomLabel =
    Boolean(group.label?.trim()) &&
    group.label !== 'Market Conditions' &&
    group.label !== 'Entry Conditions';
  const prefix = hasCustomLabel
    ? `[${group.operator}: ${group.label!.trim()}] `
    : group.operator === 'OR'
    ? '[OR] '
    : '';
  for (const item of sortedItems) {
    pushConditionItem(item, nodeKind, prefix, null, out);
  }
  for (const sub of group.groups) {
    flattenConditionGroup(sub, nodeKind, out);
  }
}

function flattenConditionalBlocks(
  blocks: ConditionalBlock[],
  out: StrategyRule[],
  parentId: string | null = null
): void {
  const sorted = [...blocks].sort((a, b) => a.order - b.order);
  for (const block of sorted) {
    const hasLabel = block.condition.trim().length > 0;
    if (hasLabel) {
      out.push({
        id: block.id,
        label: block.value
          ? `${block.condition.trim()} (${block.value.trim()})`
          : block.condition.trim(),
        kind: mapConditionalKindToNodeKind(block.kind),
        parentId,
        subOperator: block.children.length > 0 ? 'AND' : undefined,
        category: 'conditional',
        required: block.required,
        order: out.length,
      });
    }
    if (block.children.length > 0) {
      flattenConditionalBlocks(block.children, out, hasLabel ? block.id : parentId);
    }
  }
}

function isTradeLoggingRule(rule: StrategyRule): boolean {
  if (rule.category === 'risk_exit' || rule.category === 'invalidation') {
    return false;
  }
  if (rule.kind === 'risk' || rule.kind === 'invalidate') {
    return false;
  }
  return true;
}

/**
 * Extracts ordered, trackable checklist rules for TradeModal and Strategy Detail
 * from either a legacy StrategyRule[] or a StrategyDocumentV2.
 */
export function toChecklistRules(
  strategyOrRules: Pick<Strategy, 'rules' | 'is_active'> | StrategyRule[] | StrategyDocumentV2 | null | undefined,
  options?: { tradeLoggingOnly?: boolean }
): StrategyRule[] {
  if (!strategyOrRules) return [];
  const tradeLoggingOnly = Boolean(options?.tradeLoggingOnly);

  const rawRules =
    Array.isArray(strategyOrRules) || isStrategyDocumentV2(strategyOrRules)
      ? strategyOrRules
      : strategyOrRules.rules;

  if (Array.isArray(rawRules)) {
    const filtered = orderStrategyRulesByFlow(rawRules).filter(
      (r) => r.kind !== 'note' && r.label.trim().length > 0
    );
    return tradeLoggingOnly ? filtered.filter(isTradeLoggingRule) : filtered;
  }

  if (!isStrategyDocumentV2(rawRules)) {
    return [];
  }

  const parsed = parseStrategyRules(rawRules);
  const { doc } = parsed;

  if (doc.mode === 'flowchart' && doc.legacyFlowNodes && doc.legacyFlowNodes.length > 0) {
    const filtered = orderStrategyRulesByFlow(doc.legacyFlowNodes).filter(
      (r) => r.kind !== 'note' && r.label.trim().length > 0
    );
    return tradeLoggingOnly ? filtered.filter(isTradeLoggingRule) : filtered;
  }

  if (doc.mode === 'advanced') {
    const out: StrategyRule[] = [];
    flattenConditionalBlocks(doc.conditionalBlocks, out);
    return tradeLoggingOnly ? out.filter(isTradeLoggingRule) : out;
  }

  // Simple 5-step builder checklist
  const checklist: StrategyRule[] = [];
  flattenConditionGroup(doc.marketConditions, 'if', checklist);
  flattenConditionGroup(doc.entryConditions, 'then', checklist);

  if (tradeLoggingOnly) {
    return checklist;
  }

  const r = doc.riskAndExit;
  const structuredRiskFields: Array<{ id: string; label: string; kind: StrategyNodeKind; category: RuleCategory }> = [
    ...(r.stopLossRule.trim()
      ? [{ id: 'risk-sl', label: `Stop-Loss: ${r.stopLossRule.trim()}`, kind: 'risk' as const, category: 'risk_exit' as const }]
      : []),
    ...(r.positionSizingRule.trim()
      ? [{ id: 'risk-size', label: `Position Sizing: ${r.positionSizingRule.trim()}`, kind: 'risk' as const, category: 'risk_exit' as const }]
      : []),
    ...(r.maxRiskPerTrade.trim()
      ? [{ id: 'risk-max-trade', label: `Max Risk / Trade: ${r.maxRiskPerTrade.trim()}`, kind: 'risk' as const, category: 'risk_exit' as const }]
      : []),
    ...(r.maxDailyLoss.trim()
      ? [{ id: 'risk-max-daily', label: `Max Daily Loss: ${r.maxDailyLoss.trim()}`, kind: 'risk' as const, category: 'risk_exit' as const }]
      : []),
    ...(r.takeProfitRule.trim()
      ? [{ id: 'risk-tp', label: `Take-Profit: ${r.takeProfitRule.trim()}`, kind: 'risk' as const, category: 'risk_exit' as const }]
      : []),
    ...(r.partialExitsRule.trim()
      ? [{ id: 'risk-partial', label: `Partial Exits: ${r.partialExitsRule.trim()}`, kind: 'risk' as const, category: 'risk_exit' as const }]
      : []),
    ...(r.trailingStopRule.trim()
      ? [{ id: 'risk-trailing', label: `Trailing Stop: ${r.trailingStopRule.trim()}`, kind: 'risk' as const, category: 'risk_exit' as const }]
      : []),
  ];

  for (const field of structuredRiskFields) {
    checklist.push({
      id: field.id,
      label: field.label,
      kind: field.kind,
      category: field.category,
      required: true,
      order: checklist.length,
    });
  }

  for (const item of [...r.customRules].sort((a, b) => a.order - b.order)) {
    if (!item.label.trim()) continue;
    checklist.push({
      id: item.id,
      label: item.label.trim(),
      kind: 'risk',
      category: 'risk_exit',
      required: item.required,
      order: checklist.length,
    });
  }

  for (const item of [...r.invalidationRules].sort((a, b) => a.order - b.order)) {
    if (!item.label.trim()) continue;
    checklist.push({
      id: item.id,
      label: item.label.trim(),
      kind: 'invalidate',
      category: 'invalidation',
      required: item.required,
      order: checklist.length,
    });
  }

  return checklist;
}

export interface StrategySummary {
  instrument: string;
  marketCategory: string;
  session: string;
  higherTimeframe: string;
  entryTimeframe: string;
  strategyCategory: string;
  ruleCount: number;
  status: StrategyStatus;
  mode: StrategyBuilderMode;
  isLegacy: boolean;
}

export function getStrategySummary(strategy: Strategy): StrategySummary {
  const parsed = parseStrategyRules(strategy.rules, strategy.is_active);
  const checklist = toChecklistRules(strategy);
  const status: StrategyStatus = parsed.doc.status
    ? parsed.doc.status
    : strategy.is_active
    ? 'active'
    : 'draft';

  return {
    instrument: parsed.doc.meta.instrument || 'Multi-Asset',
    marketCategory: parsed.doc.meta.marketCategory || 'General',
    session: parsed.doc.meta.session || 'Any Session',
    higherTimeframe: parsed.doc.meta.higherTimeframe || '—',
    entryTimeframe: parsed.doc.meta.entryTimeframe || '—',
    strategyCategory: parsed.doc.meta.strategyCategory || 'Playbook',
    ruleCount: checklist.length,
    status,
    mode: parsed.doc.mode,
    isLegacy: parsed.isLegacy,
  };
}

export function moveItemInList<T>(
  list: T[],
  index: number,
  direction: 'up' | 'down'
): T[] {
  if (index < 0 || index >= list.length) return list;
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export function serializeStrategyV2(doc: StrategyDocumentV2): StrategyDocumentV2 {
  const reindexItems = (items: ConditionItem[]): ConditionItem[] =>
    items.map((item, idx) => ({ ...item, order: idx }));

  const reindexGroup = (group: ConditionGroup): ConditionGroup => ({
    ...group,
    items: reindexItems(group.items),
    groups: group.groups.map(reindexGroup),
  });

  const reindexBlocks = (blocks: ConditionalBlock[]): ConditionalBlock[] =>
    blocks.map((block, idx) => ({
      ...block,
      order: idx,
      children: reindexBlocks(block.children),
    }));

  return {
    ...doc,
    version: 2,
    marketConditions: reindexGroup(doc.marketConditions),
    entryConditions: reindexGroup(doc.entryConditions),
    riskAndExit: {
      ...doc.riskAndExit,
      invalidationRules: reindexItems(doc.riskAndExit.invalidationRules),
      customRules: reindexItems(doc.riskAndExit.customRules),
    },
    conditionalBlocks: reindexBlocks(doc.conditionalBlocks),
  };
}
