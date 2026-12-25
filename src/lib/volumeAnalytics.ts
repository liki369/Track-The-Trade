export interface RawAssetBar {
  date: string; // YYYY-MM-DD (UTC)
  year: number;
  month: number;
  day: number;
  weekday: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface VolumeDailyRow extends RawAssetBar {
  baselineVol20: number | null;
  surgeRatio: number | null;
  surgePct: number | null;
  dailyRange: number;
  dailyRangePct: number;
  dailyChange: number;
  dailyChangePct: number;
  absChange: number;
  upExcursion: number;
  downExcursion: number;
  direction: 'Bullish' | 'Bearish' | 'Neutral';
}

export interface RegimeBucket {
  id: string;
  label: string;
  rule: string;
  n: number;
  sharePct: number;
  meanSurgePct: number;
  meanRangeUsd: number;
  meanRangePct: number;
  meanAbsChangeUsd: number;
  meanAbsChangePct: number;
  bullishRatePct: number;
  meanUpExcPct: number;
  meanDownExcPct: number;
}

export interface VolumeDatasetPayload {
  symbol: string;
  displayName: string;
  instrumentType: string;
  currency: string;
  exchange: string;
  source: string;
  sourceUrl: string;
  timezone: string;
  activityMetric: 'volume' | 'range_proxy';
  activityMetricLabel: string;
  activityNote: string | null;
  priceDecimals: number;
  baselineWindowDays: number;
  windowStart: string;
  windowEnd: string;
  years: number[];
  latestClose: number;
  latestDate: string;
  totalRows: number;
  eligibleSurgeRows: number;
  nonZeroVolumeRows: number;
  rangeVolumeCorrelation: number;
  overallMeanRangePct: number;
  overallMeanAbsPct: number;
  overallBullishRatePct: number;
  regimes: RegimeBucket[];
  rows: VolumeDailyRow[];
}

export const WEEKDAY_NAMES_UTC = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function round(v: number, digits: number): number {
  const f = Math.pow(10, digits);
  return Math.round(v * f) / f;
}

function mean(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

export function inferPriceDecimals(price: number, instrumentType: string): number {
  if (instrumentType === 'CURRENCY') {
    return price >= 20 ? 3 : 5;
  }
  if (price < 1) return 5;
  if (price < 10) return 4;
  return 2;
}

export function buildVolumeAnalyticsPayload(params: {
  symbol: string;
  displayName: string;
  instrumentType: string;
  currency: string;
  exchange: string;
  source: string;
  sourceUrl: string;
  timezone: string;
  rawBars: RawAssetBar[];
}): VolumeDatasetPayload {
  const sorted = [...params.rawBars].sort((a, b) => a.date.localeCompare(b.date));
  const seen = new Set<string>();
  const bars: RawAssetBar[] = [];

  for (const b of sorted) {
    if (seen.has(b.date)) continue;
    if (![b.open, b.high, b.low, b.close].every(Number.isFinite)) continue;
    if (b.open <= 0 || b.high <= 0 || b.low <= 0 || b.close <= 0) continue;
    if (b.high < Math.max(b.open, b.close, b.low) || b.low > Math.min(b.open, b.close, b.high)) continue;
    seen.add(b.date);
    bars.push({
      ...b,
      volume: Number.isFinite(b.volume) && b.volume >= 0 ? b.volume : 0,
    });
  }

  if (bars.length === 0) {
    throw new Error(`No valid OHLC daily bars found for ${params.symbol}.`);
  }

  const nonZeroVolumeRows = bars.filter((b) => b.volume > 0).length;
  const hasRealVolume = nonZeroVolumeRows / bars.length >= 0.2;
  const activityMetric: 'volume' | 'range_proxy' = hasRealVolume ? 'volume' : 'range_proxy';

  const latest = bars[bars.length - 1];
  const priceDecimals = inferPriceDecimals(latest.close, params.instrumentType);
  const priceRoundDigits = Math.max(priceDecimals + 1, 3);

  const WINDOW = 20;
  const seriesForBaseline = bars.map((b) =>
    hasRealVolume ? b.volume : ((b.high - b.low) / b.open) * 100
  );

  const rows: VolumeDailyRow[] = bars.map((r, i) => {
    let baselineVol20: number | null = null;
    let surgeRatio: number | null = null;
    let surgePct: number | null = null;

    if (i >= WINDOW) {
      let sum = 0;
      let validCount = 0;
      for (let j = i - WINDOW; j < i; j++) {
        const val = seriesForBaseline[j];
        if (val > 0 || !hasRealVolume) {
          sum += val;
          validCount++;
        }
      }
      const b = validCount > 0 ? sum / validCount : 0;
      if (b > 0) {
        baselineVol20 = round(b, hasRealVolume ? 4 : 4);
        const cur = seriesForBaseline[i];
        surgeRatio = round(cur / b, 4);
        surgePct = round((cur / b - 1) * 100, 2);
      }
    }

    const dailyRange = round(r.high - r.low, priceRoundDigits);
    const dailyRangePct = round(((r.high - r.low) / r.open) * 100, 4);
    const dailyChange = round(r.close - r.open, priceRoundDigits);
    const dailyChangePct = round(((r.close - r.open) / r.open) * 100, 4);
    const absChange = round(Math.abs(r.close - r.open), priceRoundDigits);
    const upExcursion = round(Math.max(0, r.high - r.open), priceRoundDigits);
    const downExcursion = round(Math.max(0, r.open - r.low), priceRoundDigits);
    const direction: VolumeDailyRow['direction'] =
      dailyChange > 0 ? 'Bullish' : dailyChange < 0 ? 'Bearish' : 'Neutral';

    return {
      ...r,
      open: round(r.open, priceRoundDigits),
      high: round(r.high, priceRoundDigits),
      low: round(r.low, priceRoundDigits),
      close: round(r.close, priceRoundDigits),
      volume: round(r.volume, 4),
      baselineVol20,
      surgeRatio,
      surgePct,
      dailyRange,
      dailyRangePct,
      dailyChange,
      dailyChangePct,
      absChange,
      upExcursion,
      downExcursion,
      direction,
    };
  });

  const eligible = rows.filter((r) => r.surgePct !== null);
  const bucketDefs: Array<{ id: string; label: string; rule: string; match: (s: number) => boolean }> = [
    { id: 'contraction', label: 'Low / Contraction', rule: '< −15% vs 20D', match: (s) => s < -15 },
    { id: 'normal', label: 'Normal Baseline', rule: '−15% to +15%', match: (s) => s >= -15 && s <= 15 },
    { id: 'elevated', label: 'Elevated Surge', rule: '+15% to +40%', match: (s) => s > 15 && s <= 40 },
    { id: 'high', label: 'High Activity Surge', rule: '> +40% vs 20D', match: (s) => s > 40 },
  ];

  const regimes: RegimeBucket[] = bucketDefs.map((b) => {
    const sub = eligible.filter((r) => b.match(r.surgePct!));
    const n = sub.length;
    const bull = sub.filter((r) => r.direction === 'Bullish').length;
    return {
      id: b.id,
      label: b.label,
      rule: b.rule,
      n,
      sharePct: eligible.length ? round((n / eligible.length) * 100, 1) : 0,
      meanSurgePct: round(mean(sub.map((r) => r.surgePct!)), 2),
      meanRangeUsd: round(mean(sub.map((r) => r.dailyRange)), priceDecimals),
      meanRangePct: round(mean(sub.map((r) => r.dailyRangePct)), 3),
      meanAbsChangeUsd: round(mean(sub.map((r) => r.absChange)), priceDecimals),
      meanAbsChangePct: round(mean(sub.map((r) => Math.abs(r.dailyChangePct))), 3),
      bullishRatePct: n ? round((bull / n) * 100, 1) : 0,
      meanUpExcPct: round(mean(sub.map((r) => (r.upExcursion / r.open) * 100)), 3),
      meanDownExcPct: round(mean(sub.map((r) => (r.downExcursion / r.open) * 100)), 3),
    };
  });

  const sx = eligible.map((r) => r.surgePct!);
  const sy = eligible.map((r) => r.dailyRangePct);
  const mx = mean(sx);
  const my = mean(sy);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < sx.length; i++) {
    const a = sx[i] - mx;
    const b = sy[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  const rangeVolCorr = dx > 0 && dy > 0 ? round(num / Math.sqrt(dx * dy), 4) : 0;

  const yearSet = new Set<number>();
  for (const r of rows) yearSet.add(r.year);
  const years = [...yearSet].sort((a, b) => a - b);

  return {
    symbol: params.symbol,
    displayName: params.displayName,
    instrumentType: params.instrumentType,
    currency: params.currency,
    exchange: params.exchange,
    source: params.source,
    sourceUrl: params.sourceUrl,
    timezone: params.timezone,
    activityMetric,
    activityMetricLabel: hasRealVolume ? 'Volume Surge' : 'Range Surge (Proxy)',
    activityNote: hasRealVolume
      ? null
      : `${params.source} reports zero volume for ${params.symbol}. Using intraday High−Low range (%) vs. its trailing 20-day baseline as a transparent liquidity/activity proxy.`,
    priceDecimals,
    baselineWindowDays: WINDOW,
    windowStart: rows[0].date,
    windowEnd: latest.date,
    years,
    latestClose: round(latest.close, priceDecimals),
    latestDate: latest.date,
    totalRows: rows.length,
    eligibleSurgeRows: eligible.length,
    nonZeroVolumeRows,
    rangeVolumeCorrelation: rangeVolCorr,
    overallMeanRangePct: round(mean(rows.map((r) => r.dailyRangePct)), 3),
    overallMeanAbsPct: round(mean(rows.map((r) => Math.abs(r.dailyChangePct))), 3),
    overallBullishRatePct: round(
      (rows.filter((r) => r.direction === 'Bullish').length / rows.length) * 100,
      2
    ),
    regimes,
    rows,
  };
}
