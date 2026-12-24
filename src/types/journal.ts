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

export type DateTimezone = 'utc' | 'local';

export type ChartTimeframe = 'day' | 'week' | 'month';

export interface TraderPreferences {
  theme?: 'dark' | 'light';
  defaultRiskPct?: number;
  preferredSession?: string;
  defaultTimeframe?: ChartTimeframe;
}

export interface TradeFilterOptions {
  result: 'ALL' | TradeResult;
  strategyId: string; // 'ALL' or strategy UUID
  discipline: 'ALL' | 'FOLLOWED' | 'BROKEN';
  direction?: 'ALL' | TradeDirection;
  symbol?: string; // 'ALL' or exact symbol (case-insensitive)
  search?: string; // matches symbol, strategy_name_snapshot, notes
  startDate?: string; // 'YYYY-MM-DD' inclusive
  endDate?: string; // 'YYYY-MM-DD' inclusive
  timezone?: DateTimezone;
}

export type TradeSortField =
  | 'traded_at'
  | 'symbol'
  | 'strategy'
  | 'direction'
  | 'result'
  | 'pnl_amount'
  | 'adherence_score';

export type SortDirection = 'asc' | 'desc';

export interface PositionPnlInput {
  direction: TradeDirection;
  entryPrice: number;
  exitPrice: number;
  positionSize: number;
  fees?: number;
}

export interface PositionPnlResult {
  grossPnl: number;
  fees: number;
  netPnl: number;
  inferredResult: TradeResult;
}

export interface RiskRewardInput {
  direction: TradeDirection;
  entryPrice: number;
  exitPrice: number;
  stopLoss?: number | null;
  takeProfit?: number | null;
}

export interface RiskRewardResult {
  plannedRR: number | null;
  realizedRR: number | null;
}

export interface TradeKpis {
  netPnl: number;
  totalTrades: number;
  winCount: number;
  lossCount: number;
  breakevenCount: number;
  winRate: number;
  avgAdherence: number;
  disciplinedTradesCount: number;
  disciplinedWinRate: number | null;
}

export interface BreakdownPerformanceRow {
  key: string;
  label: string;
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPnl: number;
  avgAdherence: number;
}

export interface DirectionPerformance {
  long: BreakdownPerformanceRow;
  short: BreakdownPerformanceRow;
}

export interface UnifiedTradeSummary extends TradeKpis {
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | null;
  isZeroLossProfit: boolean;
  maxDrawdown: number;
  avgWin: number | null;
  avgLoss: number | null;
  avgRiskReward: number | null;
  expectancy: number | null;
  directionPerformance: DirectionPerformance;
}

export interface AdherenceComparison {
  adherentCount: number;
  adherentNetPnl: number;
  adherentWinRate: number | null;
  adherentAvgPnl: number | null;
  nonAdherentCount: number;
  nonAdherentNetPnl: number;
  nonAdherentWinRate: number | null;
  nonAdherentAvgPnl: number | null;
}

export interface ViolatedRuleStat {
  label: string;
  kind?: StrategyNodeKind;
  count: number;
}

export interface AdvancedAnalytics {
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | null;
  isZeroLossProfit: boolean;
  maxDrawdown: number;
  avgWin: number | null;
  avgLoss: number | null;
  avgRiskReward: number | null;
  expectancy: number | null;
  directionPerformance: DirectionPerformance;
  strategyPerformance: BreakdownPerformanceRow[];
  instrumentPerformance: BreakdownPerformanceRow[];
  adherenceComparison: AdherenceComparison;
  mostViolatedRules: ViolatedRuleStat[];
}

export interface PnlChartPoint {
  key: string;
  label: string;
  netPnl: number;
  cumulativePnl: number;
  tradeCount: number;
}

export interface DailyPnlPoint extends PnlChartPoint {
  status: 'profit' | 'loss' | 'breakeven' | 'none';
}

export interface PnlChartProps {
  points: PnlChartPoint[];
  currency: Currency;
  variant?: 'bar-cumulative' | 'cumulative-only';
  height?: number;
  emptyMessage?: string;
}

