export type Currency = 'USD' | 'INR';

export type TradeDirection = 'Long' | 'Short';

export type TradeResult = 'Win' | 'Loss' | 'Breakeven';

export interface Profile {
  id: string;
  display_name: string | null;
  default_currency: Currency;
  avatar_url: string | null;
  created_at?: string;
  updated_at?: string;
}

export type StrategyNodeKind =
  | 'if'
  | 'then'
  | 'else'
  | 'and_or'
  | 'wait'
  | 'invalidate'
  | 'risk'
  | 'note';

export interface StrategyRule {
  id: string;
  label: string;
  kind?: StrategyNodeKind;
  x?: number;
  y?: number;
  parentId?: string | null;
  branch?: StrategyNodeKind | null;
  subOperator?: ConditionOperator;
  category?: RuleCategory;
  required?: boolean;
  order?: number;
}

export type StrategyBuilderMode = 'simple' | 'advanced' | 'flowchart';

export type StrategyStatus = 'active' | 'draft' | 'archived';

export type RuleCategory =
  | 'market_condition'
  | 'entry_condition'
  | 'risk_exit'
  | 'invalidation'
  | 'conditional'
  | 'legacy';

export type ConditionOperator = 'AND' | 'OR';

export interface ConditionItem {
  id: string;
  label: string;
  category: RuleCategory;
  conditionType: 'preset' | 'custom' | 'indicator' | 'price' | 'confirmation' | 'risk' | 'exit' | 'invalidation';
  required: boolean;
  order: number;
  timeframe?: string;
  indicator?: string;
  value?: string;
  subOperator?: ConditionOperator;
  subRules?: ConditionItem[];
}

export interface ConditionGroup {
  id: string;
  operator: ConditionOperator;
  label?: string;
  items: ConditionItem[];
  groups: ConditionGroup[];
}

export interface RiskExitConfig {
  stopLossRule: string;
  positionSizingRule: string;
  maxRiskPerTrade: string;
  maxDailyLoss: string;
  takeProfitRule: string;
  partialExitsRule: string;
  trailingStopRule: string;
  invalidationRules: ConditionItem[];
  customRules: ConditionItem[];
}

export type ConditionalBlockKind =
  | 'if'
  | 'then'
  | 'else'
  | 'and'
  | 'or'
  | 'wait'
  | 'invalidate'
  | 'risk'
  | 'exit';

export interface ConditionalBlock {
  id: string;
  kind: ConditionalBlockKind;
  title: string;
  condition: string;
  required: boolean;
  order: number;
  value?: string;
  children: ConditionalBlock[];
}

export interface StrategyMetadata {
  instrument: string;
  marketCategory: string;
  session: string;
  higherTimeframe: string;
  entryTimeframe: string;
  strategyCategory: string;
}

export interface StrategyDocumentV2 {
  version: 2;
  mode: StrategyBuilderMode;
  status: StrategyStatus;
  meta: StrategyMetadata;
  marketConditions: ConditionGroup;
  entryConditions: ConditionGroup;
  riskAndExit: RiskExitConfig;
  conditionalBlocks: ConditionalBlock[];
  legacyFlowNodes?: StrategyRule[];
  legacyUnparsedRules?: unknown[];
}

export type StrategyRulesPayload = StrategyRule[] | StrategyDocumentV2;

export interface Strategy {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  rules: StrategyRulesPayload;
  created_at?: string;
  updated_at?: string;
}

export type RuleAuditStatus = 'followed' | 'violated' | 'na';

export interface RuleAuditItem {
  id: string;
  label: string;
  followed: boolean;
  status?: RuleAuditStatus;
  kind?: StrategyNodeKind;
  category?: RuleCategory;
  required?: boolean;
  parentId?: string | null;
  subOperator?: ConditionOperator;
}

export interface Trade {
  id: string;
  user_id: string;
  strategy_id: string | null;
  strategy_name_snapshot: string;
  symbol: string;
  direction: TradeDirection;
  entry_price: number;
  exit_price: number;
  position_size: number;
  pnl_amount: number;
  result: TradeResult;
  rule_audit: RuleAuditItem[];
  adherence_score: number;
  notes: string | null;
  traded_at: string;
  created_at?: string;
  updated_at?: string;
}

export interface UpdateProfileInput {
  display_name: string;
  default_currency: Currency;
  avatar_url?: string | null;
}

export interface UpsertStrategyInput {
  name: string;
  description: string | null;
  is_active: boolean;
  rules: StrategyRulesPayload;
}

export interface SaveTradeInput {
  strategy_id: string | null;
  strategy_name_snapshot: string;
  symbol: string;
  direction: TradeDirection;
  entry_price: number;
  exit_price: number;
  position_size: number;
  pnl_amount: number;
  result: TradeResult;
  rule_audit: RuleAuditItem[];
  notes: string | null;
  traded_at: string;
}
