export type MacroCategory =
  | 'rates'
  | 'inflation'
  | 'employment'
  | 'commodities'
  | 'volatility'
  | 'fx'
  | 'indices'
  | 'news';

export type MacroImpact = 'high' | 'medium' | 'low';

export interface MacroSnapshot {
  symbol: string;
  name: string;
  category: Exclude<MacroCategory, 'inflation' | 'employment' | 'news'>;
  price: number;
  previous_close: number | null;
  change_pct: number | null;
  currency: string;
  source: string;
  updated_at: string;
  expires_at: string;
}

export interface MacroEvent {
  id: string;
  symbol: string | null;
  title: string;
  category: MacroCategory;
  impact: MacroImpact;
  summary: string | null;
  source: string;
  source_url: string | null;
  actual_value: string | null;
  previous_value: string | null;
  forecast_value: string | null;
  is_alert: boolean;
  event_at: string;
  expires_at: string;
}

export interface MacroFeedResponse {
  source: 'supabase' | 'live_yahoo_fallback';
  purged: {
    deleted_events: number;
    deleted_snapshots: number;
  } | null;
  snapshots: MacroSnapshot[];
  events: MacroEvent[];
  updated_at: string;
}
