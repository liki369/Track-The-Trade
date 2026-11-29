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
}

export interface Strategy {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  rules: StrategyRule[];
  created_at?: string;
  updated_at?: string;
}

export interface RuleAuditItem {
  id: string;
  label: string;
  followed: boolean;
  kind?: StrategyNodeKind;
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
  rules: StrategyRule[];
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
