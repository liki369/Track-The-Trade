import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { MacroEvent, MacroFeedResponse, MacroSnapshot } from '@/lib/macro/types';

const BENCHMARKS: Array<{
  symbol: string;
  name: string;
  category: MacroSnapshot['category'];
}> = [
  { symbol: 'DX-Y.NYB', name: 'US Dollar Index (DXY)', category: 'fx' },
  { symbol: '^TNX', name: 'US 10Y Treasury Yield', category: 'rates' },
  { symbol: '^VIX', name: 'CBOE Volatility Index (VIX)', category: 'volatility' },
  { symbol: 'GC=F', name: 'Gold Futures (COMEX)', category: 'commodities' },
  { symbol: 'SI=F', name: 'Silver Futures (COMEX)', category: 'commodities' },
  { symbol: '^GSPC', name: 'S&P 500 Index', category: 'indices' },
  { symbol: 'CL=F', name: 'WTI Crude Oil Futures', category: 'commodities' },
  { symbol: 'EURUSD=X', name: 'EUR / USD Spot', category: 'fx' },
];

const ALERT_MOVE_THRESHOLD_PCT = 1.5;
const FALLBACK_CACHE_TTL_MS = 5 * 60 * 1000;
let fallbackCache: { fetchedAt: number; payload: MacroFeedResponse } | null = null;

async function fetchLiveYahooFallback(): Promise<MacroFeedResponse> {
  if (fallbackCache && Date.now() - fallbackCache.fetchedAt < FALLBACK_CACHE_TTL_MS) {
    return fallbackCache.payload;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  const settled = await Promise.allSettled(
    BENCHMARKS.map(async (meta) => {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(meta.symbol)}?range=5d&interval=1d`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as {
        chart?: {
          result?: Array<{
            meta?: { currency?: string; regularMarketPrice?: number; chartPreviousClose?: number };
            indicators?: { quote?: Array<{ close?: Array<number | null> }> };
          }>;
        };
      };
      const result = json.chart?.result?.[0];
      if (!result) throw new Error('Empty chart result');
      const closes = (result.indicators?.quote?.[0]?.close ?? []).filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v)
      );
      const price =
        closes.length > 0
          ? closes[closes.length - 1]
          : result.meta?.regularMarketPrice ?? 0;
      const prevClose =
        closes.length >= 2
          ? closes[closes.length - 2]
          : result.meta?.chartPreviousClose ?? price;
      const changePct = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;

      const snapshot: MacroSnapshot = {
        symbol: meta.symbol,
        name: meta.name,
        category: meta.category,
        price: Number(price.toFixed(4)),
        previous_close: Number(prevClose.toFixed(4)),
        change_pct: Number(changePct.toFixed(2)),
        currency: result.meta?.currency || 'USD',
        source: 'Yahoo Finance (Live Feed)',
        updated_at: now.toISOString(),
        expires_at: expiresAt,
      };
      return snapshot;
    })
  );

  const snapshots: MacroSnapshot[] = [];
  const events: MacroEvent[] = [];

  for (const item of settled) {
    if (item.status !== 'fulfilled') continue;
    const snap = item.value;
    if (snap.price <= 0) continue;
    snapshots.push(snap);

    if (snap.change_pct !== null && Math.abs(snap.change_pct) >= ALERT_MOVE_THRESHOLD_PCT) {
      const direction = snap.change_pct > 0 ? 'surged' : 'dropped';
      const impact: MacroEvent['impact'] =
        Math.abs(snap.change_pct) >= 3 ? 'high' : 'medium';
      events.push({
        id: `live_alert_${snap.symbol}_${now.toISOString().slice(0, 10)}`,
        symbol: snap.symbol,
        title: `${snap.name} ${direction} ${Math.abs(snap.change_pct).toFixed(2)}%`,
        category: snap.category,
        impact,
        summary: `Latest close ${snap.price} vs previous close ${snap.previous_close ?? '—'} (${snap.change_pct > 0 ? '+' : ''}${snap.change_pct.toFixed(2)}%).`,
        source: 'Yahoo Finance (Live Alert)',
        source_url: `https://finance.yahoo.com/quote/${encodeURIComponent(snap.symbol)}`,
        actual_value: `${snap.change_pct > 0 ? '+' : ''}${snap.change_pct.toFixed(2)}%`,
        previous_value: snap.previous_close != null ? String(snap.previous_close) : null,
        forecast_value: null,
        is_alert: true,
        event_at: now.toISOString(),
        expires_at: expiresAt,
      });
    }
  }

  events.sort((a, b) => {
    const rank = { high: 0, medium: 1, low: 2 };
    return rank[a.impact] - rank[b.impact];
  });

  const payload: MacroFeedResponse = {
    source: 'live_yahoo_fallback',
    purged: null,
    snapshots,
    events,
    updated_at: now.toISOString(),
  };

  fallbackCache = { fetchedAt: Date.now(), payload };
  return payload;
}

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && (serviceKey || anonKey)) {
    try {
      const client = createClient(supabaseUrl, serviceKey || anonKey!);
      let purged: MacroFeedResponse['purged'] = null;

      // Auto-purge outdated feed & alert rows when service role is configured
      if (serviceKey) {
        const { data: purgeData } = await client.rpc('purge_expired_macro_data');
        if (purgeData && typeof purgeData === 'object') {
          const p = purgeData as Record<string, unknown>;
          purged = {
            deleted_events: Number(p.deleted_events ?? 0),
            deleted_snapshots: Number(p.deleted_snapshots ?? 0),
          };
        }
      }

      const nowIso = new Date().toISOString();
      const [snapRes, eventRes] = await Promise.all([
        client
          .from('macro_snapshots')
          .select('*')
          .gte('expires_at', nowIso)
          .order('symbol', { ascending: true }),
        client
          .from('macro_events')
          .select('*')
          .gte('expires_at', nowIso)
          .order('event_at', { ascending: false })
          .limit(60),
      ]);

      const snapshots = (!snapRes.error ? (snapRes.data as MacroSnapshot[]) : []) ?? [];
      const events = (!eventRes.error ? (eventRes.data as MacroEvent[]) : []) ?? [];

      if (snapshots.length > 0 || events.length > 0) {
        const payload: MacroFeedResponse = {
          source: 'supabase',
          purged,
          snapshots,
          events,
          updated_at: nowIso,
        };
        return NextResponse.json(payload, {
          headers: {
            'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
          },
        });
      }
    } catch (err) {
      console.error('[macro-feed] supabase unavailable, using live fallback:', err);
    }
  }

  const fallback = await fetchLiveYahooFallback();
  return NextResponse.json(fallback, {
    headers: {
      'Cache-Control': 'public, s-maxage=180, stale-while-revalidate=600',
    },
  });
}
