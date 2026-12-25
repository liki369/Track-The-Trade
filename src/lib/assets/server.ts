import fs from 'fs';
import path from 'path';
import {
  buildVolumeAnalyticsPayload,
  WEEKDAY_NAMES_UTC,
  type RawAssetBar,
  type VolumeDatasetPayload,
} from '@/lib/volumeAnalytics';

export const SYMBOL_REGEX = /^[A-Za-z0-9.^=\-_]{1,20}$/;

const FX_CODES = new Set([
  'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF', 'NZDUSD',
  'EURGBP', 'EURJPY', 'GBPJPY', 'AUDJPY', 'EURCHF', 'USDMXN', 'USDINR',
  'USDCNH', 'USDBRL', 'USDZAR', 'USDSGD', 'USDHKD', 'USDKRW',
]);

const ASSET_CACHE_TTL_MS = 30 * 60 * 1000;
const assetCache = new Map<string, { fetchedAt: number; payload: VolumeDatasetPayload }>();
let localXauusdCache: VolumeDatasetPayload | null = null;

export class AssetApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function loadLocalXauusdPayload(): VolumeDatasetPayload {
  if (localXauusdCache) return localXauusdCache;
  const jsonPath = path.resolve(process.cwd(), 'data', 'xauusd_2016_2025_volume_daily.json');
  if (!fs.existsSync(jsonPath)) {
    throw new AssetApiError(404, 'Local verified XAUUSD dataset not found.');
  }
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf-8')) as {
    rows: RawAssetBar[];
  };
  const payload = buildVolumeAnalyticsPayload({
    symbol: 'XAUUSD',
    displayName: 'Gold / US Dollar (Spot Bid)',
    instrumentType: 'COMMODITY_SPOT',
    currency: 'USD',
    exchange: 'OTC Interbank',
    source: 'Dukascopy Bank SA (Spot Bid, D1 UTC)',
    sourceUrl: 'https://www.dukascopy.com/swiss/english/marketwatch/historical/',
    timezone: 'UTC (00:00–23:59Z)',
    rawBars: raw.rows,
  });
  localXauusdCache = payload;
  return payload;
}

export async function fetchYahooAssetPayload(rawSymbol: string): Promise<VolumeDatasetPayload> {
  const normalized = rawSymbol.trim().toUpperCase();
  if (!SYMBOL_REGEX.test(normalized)) {
    throw new AssetApiError(400, 'Invalid ticker symbol format.');
  }

  const candidateSymbols = FX_CODES.has(normalized)
    ? [`${normalized}=X`, normalized]
    : [normalized];

  let lastErr: unknown = null;
  for (const sym of candidateSymbols) {
    const cached = assetCache.get(sym);
    if (cached && Date.now() - cached.fetchedAt < ASSET_CACHE_TTL_MS) {
      return cached.payload;
    }

    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=10y&interval=1d`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(12000),
      });
      if (!resp.ok) {
        lastErr = new AssetApiError(
          resp.status === 404 ? 404 : 502,
          `No free chart data returned for "${sym}" (HTTP ${resp.status}).`
        );
        continue;
      }

      const json = (await resp.json()) as {
        chart?: {
          result?: Array<{
            meta?: {
              symbol?: string;
              shortName?: string;
              longName?: string;
              instrumentType?: string;
              currency?: string;
              fullExchangeName?: string;
              exchangeName?: string;
            };
            timestamp?: number[];
            indicators?: {
              quote?: Array<{
                open?: Array<number | null>;
                high?: Array<number | null>;
                low?: Array<number | null>;
                close?: Array<number | null>;
                volume?: Array<number | null>;
              }>;
            };
          }>;
          error?: { description?: string };
        };
      };

      const result = json.chart?.result?.[0];
      if (!result || !result.timestamp || !result.indicators?.quote?.[0]) {
        lastErr = new AssetApiError(
          404,
          json.chart?.error?.description || `Symbol "${sym}" was not found.`
        );
        continue;
      }

      const meta = result.meta ?? {};
      const quote = result.indicators.quote[0];
      const tsArr = result.timestamp;
      const opens = quote.open ?? [];
      const highs = quote.high ?? [];
      const lows = quote.low ?? [];
      const closes = quote.close ?? [];
      const volumes = quote.volume ?? [];

      const rawBars: RawAssetBar[] = [];
      for (let i = 0; i < tsArr.length; i++) {
        const o = opens[i];
        const h = highs[i];
        const l = lows[i];
        const c = closes[i];
        if (o == null || h == null || l == null || c == null) continue;
        const dt = new Date(tsArr[i] * 1000);
        if (Number.isNaN(dt.getTime())) continue;
        const dow = dt.getUTCDay();
        if (meta.instrumentType !== 'CRYPTOCURRENCY' && (dow === 0 || dow === 6)) {
          continue;
        }

        rawBars.push({
          date: dt.toISOString().slice(0, 10),
          year: dt.getUTCFullYear(),
          month: dt.getUTCMonth() + 1,
          day: dt.getUTCDate(),
          weekday: WEEKDAY_NAMES_UTC[dow],
          open: Number(o),
          high: Number(h),
          low: Number(l),
          close: Number(c),
          volume: volumes[i] != null ? Number(volumes[i]) : 0,
        });
      }

      const resolvedSymbol = (meta.symbol || sym).toUpperCase();
      const payload = buildVolumeAnalyticsPayload({
        symbol: resolvedSymbol,
        displayName: meta.longName || meta.shortName || resolvedSymbol,
        instrumentType: meta.instrumentType || 'ASSET',
        currency: meta.currency || 'USD',
        exchange: meta.fullExchangeName || meta.exchangeName || 'Market Feed',
        source: 'Yahoo Finance Daily Chart API (Free, No Key)',
        sourceUrl: `https://finance.yahoo.com/quote/${encodeURIComponent(resolvedSymbol)}`,
        timezone: 'UTC normalized',
        rawBars,
      });

      assetCache.set(sym, { fetchedAt: Date.now(), payload });
      assetCache.set(resolvedSymbol, { fetchedAt: Date.now(), payload });
      return payload;
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof AssetApiError
    ? lastErr
    : new AssetApiError(
        502,
        `Unable to fetch historical data for "${normalized}". Try selecting a symbol from the search suggestions.`
      );
}
