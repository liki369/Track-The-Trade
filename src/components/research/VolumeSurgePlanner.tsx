'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Data, Layout } from 'plotly.js-dist-min';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  ImageDown,
  Info,
  Loader2,
  MinusCircle,
} from 'lucide-react';
import type { VolumeDailyRow, VolumeDatasetPayload } from '@/lib/volumeAnalytics';
import { computeMoments, quantileSorted } from '@/lib/statistics';
import { AssetSearchBar } from './AssetSearchBar';
import { PlotlyChart, type PlotlyChartHandle } from './PlotlyChart';

type MatchMode = 'exact' | 'nearest';
type BiasMode = 'auto' | 'long' | 'short';
type StopProfile = 'balanced' | 'conservative' | 'tight';
type HistMetric = 'surge' | 'move' | 'range';
type LowerTab = 'log' | 'regimes' | 'methodology';

interface YearMatch {
  year: number;
  targetDate: string;
  row: VolumeDailyRow | null;
  offsetDays: number | null;
  reason: string | null;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function utcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day);
}

function parseIsoUtcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function weekdayNameUtc(year: number, month: number, day: number): string {
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return names[new Date(utcMs(year, month, day)).getUTCDay()];
}

function formatPrice(val: number, decimals: number, currency: string): string {
  const num = val.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return currency === 'USD' ? `$${num}` : num;
}

function formatSignedPrice(val: number, decimals: number, currency: string): string {
  const sign = val > 0 ? '+' : val < 0 ? '−' : '';
  const abs = Math.abs(val).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return currency === 'USD' ? `${sign}$${abs}` : `${sign}${abs}`;
}

function fmtSignedPct(val: number, digits = 1): string {
  const sign = val > 0 ? '+' : val < 0 ? '−' : '';
  return `${sign}${Math.abs(val).toFixed(digits)}%`;
}

function fmtVolume(val: number): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2)}B`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 10_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toFixed(2);
}

function classifyRegime(surgePct: number): { id: string; label: string } {
  if (surgePct < -15) return { id: 'contraction', label: 'Low / Contraction' };
  if (surgePct <= 15) return { id: 'normal', label: 'Normal Baseline' };
  if (surgePct <= 40) return { id: 'elevated', label: 'Elevated Surge' };
  return { id: 'high', label: 'High Activity Surge' };
}

const clientAssetCache = new Map<string, VolumeDatasetPayload>();

interface VolumeSurgePlannerProps {
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}

export function VolumeSurgePlanner({
  selectedSymbol,
  onSelectSymbol,
}: VolumeSurgePlannerProps) {
  const [fetchState, setFetchState] = useState<{
    symbol: string;
    payload: VolumeDatasetPayload | null;
    error: string | null;
  }>({ symbol: '', payload: null, error: null });

  const loading = fetchState.symbol !== selectedSymbol;
  const payload = fetchState.payload;
  const error = fetchState.symbol === selectedSymbol ? fetchState.error : null;

  // Auto-detect today's date from system clock
  const detectedToday = useMemo(() => {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      label: now.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    };
  }, []);

  const [month, setMonth] = useState<number>(detectedToday.month);
  const [day, setDay] = useState<number>(detectedToday.day);
  const [matchMode, setMatchMode] = useState<MatchMode>('nearest');

  // R:R Calculator inputs
  const [entryInput, setEntryInput] = useState<string>('');
  const [accountRiskInput, setAccountRiskInput] = useState<string>('500');
  const [biasMode, setBiasMode] = useState<BiasMode>('auto');
  const [stopProfile, setStopProfile] = useState<StopProfile>('balanced');

  // Chart / Tab state
  const [histMetric, setHistMetric] = useState<HistMetric>('surge');
  const [lowerTab, setLowerTab] = useState<LowerTab>('log');

  const surgeChartRef = useRef<PlotlyChartHandle | null>(null);
  const histChartRef = useRef<PlotlyChartHandle | null>(null);

  useEffect(() => {
    const key = selectedSymbol.trim().toUpperCase();
    const cached = clientAssetCache.get(key);
    if (cached) {
      const id = window.setTimeout(() => {
        setFetchState({ symbol: selectedSymbol, payload: cached, error: null });
        setEntryInput(cached.latestClose.toFixed(cached.priceDecimals));
      }, 0);
      return () => window.clearTimeout(id);
    }

    const controller = new AbortController();
    let cancelled = false;

    fetch(`/api/assets/daily?symbol=${encodeURIComponent(selectedSymbol)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = (await res.json()) as VolumeDatasetPayload & { error?: string };
        if (!res.ok) throw new Error(data.error || `Unable to load free data for ${selectedSymbol}.`);
        return data;
      })
      .then((data) => {
        if (!cancelled) {
          clientAssetCache.set(key, data);
          clientAssetCache.set(data.symbol.toUpperCase(), data);
          setFetchState({ symbol: selectedSymbol, payload: data, error: null });
          setEntryInput(data.latestClose.toFixed(data.priceDecimals));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled && !(err instanceof DOMException && err.name === 'AbortError')) {
          setFetchState((prev) => ({
            symbol: selectedSymbol,
            payload: prev.payload,
            error: err instanceof Error ? err.message : 'Unable to load asset dataset.',
          }));
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedSymbol]);

  const maxDay = DAYS_IN_MONTH[month - 1];
  const effectiveDay = Math.min(day, maxDay);

  const isTodaySelected = month === detectedToday.month && effectiveDay === detectedToday.day;

  const isProxy = payload?.activityMetric === 'range_proxy';
  const metricShort = isProxy ? 'Range Surge (Proxy)' : 'Volume Surge';
  const decimals = payload?.priceDecimals ?? 2;
  const currency = payload?.currency ?? 'USD';

  // Avoid matching the current incomplete calendar year in "past-year history" if selected date is today in 2026
  const historicalYears = useMemo(() => {
    const yrs = payload?.years ?? [];
    if (!yrs.length) return [];
    // Include up to 10 most recent years that exist in dataset
    return yrs.slice(-11);
  }, [payload]);

  const byDate = useMemo(() => {
    const map = new Map<string, VolumeDailyRow>();
    if (!payload) return map;
    for (const r of payload.rows) map.set(r.date, r);
    return map;
  }, [payload]);

  const rowsWithMs = useMemo(() => {
    if (!payload) return [];
    return payload.rows.map((r) => ({ row: r, ms: parseIsoUtcMs(r.date) }));
  }, [payload]);

  const yearMatches: YearMatch[] = useMemo(() => {
    if (!payload || payload.rows.length === 0) return [];
    const ONE_DAY = 86_400_000;

    return historicalYears.map((yr) => {
      if (month === 2 && effectiveDay === 29 && !isLeapYear(yr)) {
        return {
          year: yr,
          targetDate: `${yr}-02-29`,
          row: null,
          offsetDays: null,
          reason: 'Non-leap year',
        };
      }

      const targetDate = `${yr}-${pad2(month)}-${pad2(effectiveDay)}`;
      const exact = byDate.get(targetDate);
      if (exact) {
        return {
          year: yr,
          targetDate,
          row: exact,
          offsetDays: 0,
          reason: null,
        };
      }

      if (matchMode === 'nearest') {
        const targetMs = utcMs(yr, month, effectiveDay);
        let best: { row: VolumeDailyRow; diffDays: number; absDays: number } | null = null;
        for (const item of rowsWithMs) {
          const diffDays = Math.round((item.ms - targetMs) / ONE_DAY);
          const absDays = Math.abs(diffDays);
          if (absDays > 5) continue;
          if (!best || absDays < best.absDays || (absDays === best.absDays && diffDays > best.diffDays)) {
            best = { row: item.row, diffDays, absDays };
          }
        }
        if (best) {
          return {
            year: yr,
            targetDate,
            row: best.row,
            offsetDays: best.diffDays,
            reason: null,
          };
        }
      }

      const wd = weekdayNameUtc(yr, month, effectiveDay);
      const isWeekend = wd === 'Saturday' || wd === 'Sunday';
      return {
        year: yr,
        targetDate,
        row: null,
        offsetDays: null,
        reason: isWeekend ? `Closed (${wd})` : 'Holiday / no bar',
      };
    });
  }, [payload, historicalYears, byDate, rowsWithMs, month, effectiveDay, matchMode]);

  const matched = useMemo(
    () => yearMatches.filter((m): m is YearMatch & { row: VolumeDailyRow } => m.row !== null),
    [yearMatches]
  );

  const entryPrice = useMemo(() => {
    const parsed = Number(entryInput);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    return payload?.latestClose ?? 100;
  }, [entryInput, payload]);

  const accountRisk = useMemo(() => {
    const parsed = Number(accountRiskInput);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
    return 500;
  }, [accountRiskInput]);

  const totalYearsCount = yearMatches.length;

  const plan = useMemo(() => {
    if (matched.length === 0 || !payload) return null;

    const surgeRows = matched.filter((m) => m.row.surgePct !== null);
    const surgeVals = surgeRows.map((m) => m.row.surgePct!);
    const surgeMoments = computeMoments(surgeVals);
    const surgeCountPos = surgeVals.filter((v) => v > 0).length;

    const rawVolVals = matched.map((m) => m.row.volume);
    const rawVolMean = rawVolVals.reduce((a, b) => a + b, 0) / rawVolVals.length;
    const baseVolVals = surgeRows.map((m) => m.row.baselineVol20!);
    const baseVolMean = baseVolVals.length
      ? baseVolVals.reduce((a, b) => a + b, 0) / baseVolVals.length
      : null;

    const rangePctVals = matched.map((m) => m.row.dailyRangePct);
    const meanRangePct = rangePctVals.reduce((a, b) => a + b, 0) / rangePctVals.length;
    const meanRangeAtEntry = entryPrice * (meanRangePct / 100);

    const bullCount = matched.filter((m) => m.row.direction === 'Bullish').length;
    const bearCount = matched.filter((m) => m.row.direction === 'Bearish').length;
    const bullRatePct = (bullCount / matched.length) * 100;

    const effectiveDirection: 'Long' | 'Short' =
      biasMode === 'auto' ? (bullRatePct >= 50 ? 'Long' : 'Short') : biasMode === 'long' ? 'Long' : 'Short';

    const favPctVals = matched.map((m) =>
      effectiveDirection === 'Long'
        ? (m.row.upExcursion / m.row.open) * 100
        : (m.row.downExcursion / m.row.open) * 100
    );
    const advPctVals = matched.map((m) =>
      effectiveDirection === 'Long'
        ? (m.row.downExcursion / m.row.open) * 100
        : (m.row.upExcursion / m.row.open) * 100
    );

    const favSorted = [...favPctVals].sort((a, b) => a - b);
    const advSorted = [...advPctVals].sort((a, b) => a - b);

    const meanFavPct = favPctVals.reduce((a, b) => a + b, 0) / favPctVals.length;
    const p75FavPct = quantileSorted(favSorted, 0.75);
    const meanAdvPct = advPctVals.reduce((a, b) => a + b, 0) / advPctVals.length;
    const medianAdvPct = quantileSorted(advSorted, 0.5);

    let riskPct = medianAdvPct;
    let rewardPct = meanFavPct;
    let riskBasis = 'Median adverse excursion';
    let rewardBasis = 'Mean favorable excursion';

    if (stopProfile === 'conservative') {
      riskPct = meanAdvPct;
      rewardPct = p75FavPct;
      riskBasis = 'Mean adverse excursion';
      rewardBasis = '75th pct. favorable excursion';
    } else if (stopProfile === 'tight') {
      riskPct = meanRangePct * 0.35;
      rewardPct = meanFavPct;
      riskBasis = '0.35 × mean intraday range';
      rewardBasis = 'Mean favorable excursion';
    }

    riskPct = Math.max(riskPct, 0.03);
    rewardPct = Math.max(rewardPct, 0.03);

    const riskPriceDist = entryPrice * (riskPct / 100);
    const rewardPriceDist = entryPrice * (rewardPct / 100);
    const rrRatio = rewardPriceDist / riskPriceDist;

    const stopPrice = effectiveDirection === 'Long' ? entryPrice - riskPriceDist : entryPrice + riskPriceDist;
    const targetPrice = effectiveDirection === 'Long' ? entryPrice + rewardPriceDist : entryPrice - rewardPriceDist;

    const dirWinCount = effectiveDirection === 'Long' ? bullCount : bearCount;
    const dirWinRate = dirWinCount / matched.length;
    const breakEvenWinRate = 1 / (1 + rrRatio);
    const expectancyDist = dirWinRate * rewardPriceDist - (1 - dirWinRate) * riskPriceDist;
    const expectancyR = expectancyDist / riskPriceDist;

    const positionUnits = accountRisk / riskPriceDist;
    const projectedRewardUsd = positionUnits * rewardPriceDist;

    const targetHitCount = favPctVals.filter((f) => f >= rewardPct).length;
    const targetHitPct = (targetHitCount / matched.length) * 100;

    const regime = classifyRegime(surgeMoments.mean);

    let verdict: { label: string; tone: 'positive' | 'caution' | 'neutral'; summary: string };
    if (matched.length < 5) {
      verdict = {
        label: 'Thin Sample — Confirm Manually',
        tone: 'caution',
        summary: `Only ${matched.length} matching past-year sessions found on ${MONTHS[month - 1]} ${effectiveDay} for ${payload.symbol}. Switch to Nearest Day or reduce sizing before executing.`,
      };
    } else if (surgeMoments.mean < -15) {
      verdict = {
        label: 'Low Activity · Defensive Sizing',
        tone: 'caution',
        summary: `Historically, ${payload.symbol} ${isProxy ? 'intraday range' : 'volume'} contracts ${fmtSignedPct(surgeMoments.mean)} below its 20-day baseline on ${MONTHS[month - 1]} ${effectiveDay}. Expect thinner participation and consider defensive sizing.`,
      };
    } else if (rrRatio >= 1.5 && expectancyDist > 0) {
      verdict = {
        label: 'Favorable Historical R:R',
        tone: 'positive',
        summary: `Estimated R:R of 1 : ${rrRatio.toFixed(2)} exceeds the ${(breakEvenWinRate * 100).toFixed(1)}% break-even rate against a ${(dirWinRate * 100).toFixed(1)}% historical ${effectiveDirection.toLowerCase()} close rate.`,
      };
    } else if (rrRatio >= 1.0 && expectancyDist >= 0) {
      verdict = {
        label: 'Selective / Moderate Setup',
        tone: 'neutral',
        summary: `Moderate historical reward-to-risk (${rrRatio.toFixed(2)}R) on ${payload.symbol}. Confirm intraday structure and live volatility before taking risk.`,
      };
    } else {
      verdict = {
        label: 'Unfavorable Historical Edge',
        tone: 'caution',
        summary: `Historical ${effectiveDirection.toLowerCase()} expectancy (${formatSignedPrice(expectancyDist, decimals, currency)}/unit) is negative at this R:R geometry. Consider testing the opposite bias or waiting.`,
      };
    }

    return {
      n: matched.length,
      surgeN: surgeRows.length,
      meanSurgePct: surgeMoments.mean,
      medianSurgePct: surgeMoments.median,
      stdSurgePct: surgeMoments.stdDev,
      minSurgePct: surgeMoments.min,
      maxSurgePct: surgeMoments.max,
      surgeRatioMean: 1 + surgeMoments.mean / 100,
      surgePositiveYears: surgeCountPos,
      rawVolMean,
      baseVolMean,
      meanRangePct,
      meanRangeAtEntry,
      bullCount,
      bearCount,
      bullRatePct,
      effectiveDirection,
      riskPct,
      rewardPct,
      riskBasis,
      rewardBasis,
      riskPriceDist,
      rewardPriceDist,
      rrRatio,
      stopPrice,
      targetPrice,
      dirWinRatePct: dirWinRate * 100,
      breakEvenPct: breakEvenWinRate * 100,
      expectancyDist,
      expectancyR,
      positionUnits,
      projectedRewardUsd,
      targetHitPct,
      targetHitCount,
      regime,
      verdict,
      meanMovePct: matched.reduce((a, m) => a + m.row.dailyChangePct, 0) / matched.length,
    };
  }, [matched, payload, entryPrice, accountRisk, biasMode, stopProfile, month, effectiveDay, isProxy, decimals, currency]);

  const dateTitle = `${MONTHS[month - 1]} ${effectiveDay}`;
  const slug = `${(payload?.symbol ?? selectedSymbol).replace(/[^A-Za-z0-9_-]/g, '_').toLowerCase()}_${MONTHS[month - 1].toLowerCase().slice(0, 3)}_${pad2(effectiveDay)}_${matchMode}`;

  // Plotly Chart 1: Past-Year Surge %
  const surgeChart = useMemo(() => {
    const data: Data[] = [
      {
        type: 'bar',
        x: yearMatches.map((m) => String(m.year)),
        y: yearMatches.map((m) => (m.row && m.row.surgePct !== null ? m.row.surgePct : 0)),
        marker: {
          color: yearMatches.map((m) => {
            if (!m.row || m.row.surgePct === null) return 'rgba(148,163,184,0.22)';
            if (m.row.surgePct > 15) return '#9A6300';
            if (m.row.surgePct >= 0) return '#15803D';
            return '#64748B';
          }),
        },
        text: yearMatches.map((m) => {
          if (!m.row) return 'Closed';
          if (m.row.surgePct === null) return 'N/A';
          return fmtSignedPct(m.row.surgePct, 0);
        }),
        textposition: 'outside',
        textfont: { family: 'IBM Plex Mono, monospace', size: 9.5, color: '#334155' },
        cliponaxis: false,
        customdata: yearMatches.map((m) => {
          if (!m.row) return [m.targetDate, m.reason ?? 'Closed', '—', '—', '—'];
          return [
            m.row.date + (m.offsetDays ? ` (${m.offsetDays > 0 ? '+' : ''}${m.offsetDays}d)` : ''),
            m.row.weekday,
            isProxy ? `${m.row.dailyRangePct.toFixed(2)}%` : fmtVolume(m.row.volume),
            m.row.baselineVol20 !== null
              ? isProxy
                ? `${m.row.baselineVol20.toFixed(2)}%`
                : fmtVolume(m.row.baselineVol20)
              : '—',
            `${m.row.dailyRangePct.toFixed(2)}% (${formatPrice(m.row.dailyRange, decimals, currency)})`,
          ];
        }),
        hovertemplate:
          '<b>%{x}</b> · %{customdata[0]} (%{customdata[1]})<br>' +
          `${metricShort}: %{y:+.1f}% vs 20D base<br>` +
          `${isProxy ? 'Day Range' : 'Volume'}: %{customdata[2]} · 20D Base: %{customdata[3]}<br>` +
          'Intraday Range: %{customdata[4]}<extra></extra>',
      },
    ];

    const vals = matched.filter((m) => m.row.surgePct !== null).map((m) => m.row.surgePct!);
    const minV = vals.length ? Math.min(0, ...vals) : -40;
    const maxV = vals.length ? Math.max(0, ...vals) : 40;
    const span = Math.max(Math.abs(minV), Math.abs(maxV), 20);
    const pad = span * 0.28;
    const meanLine = plan?.meanSurgePct ?? 0;
    const maxIdx = Math.max(0, yearMatches.length - 1);

    const layout: Partial<Layout> = {
      showlegend: false,
      bargap: 0.28,
      margin: { l: 58, r: 18, t: 36, b: 46 },
      xaxis: {
        type: 'category',
        title: { text: 'Historical Year', font: { size: 11, color: '#64748B' } },
        tickfont: { family: 'IBM Plex Mono, monospace', size: 10, color: '#334155' },
      },
      yaxis: {
        title: { text: `${metricShort} vs 20D (%)`, font: { size: 11, color: '#64748B' } },
        ticksuffix: '%',
        tickformat: '+.0f',
        tickfont: { family: 'IBM Plex Mono, monospace', size: 10, color: '#64748B' },
        gridcolor: '#EEF2F6',
        zeroline: true,
        zerolinecolor: '#0F172A',
        zerolinewidth: 1.5,
        range: [minV - pad, maxV + pad],
      },
      shapes: plan
        ? [
            {
              type: 'line',
              x0: -0.5,
              x1: maxIdx + 0.5,
              y0: meanLine,
              y1: meanLine,
              line: { color: '#9A6300', width: 2, dash: 'dash' },
            },
          ]
        : [],
      annotations: plan
        ? [
            {
              x: maxIdx + 0.45,
              y: meanLine,
              xanchor: 'right',
              yanchor: meanLine >= 0 ? 'bottom' : 'top',
              text: `Est. Mean ${fmtSignedPct(meanLine, 1)}`,
              showarrow: false,
              bgcolor: 'rgba(255,255,255,0.88)',
              font: { family: 'IBM Plex Mono, monospace', size: 9.5, color: '#9A6300' },
            },
          ]
        : [],
    };

    return { data, layout };
  }, [yearMatches, matched, plan, isProxy, metricShort, decimals, currency]);

  // Plotly Chart 2: Histogram
  const histChart = useMemo(() => {
    const valid =
      histMetric === 'surge'
        ? matched.filter((m) => m.row.surgePct !== null)
        : matched;
    if (valid.length === 0) return null;

    const getVal = (r: VolumeDailyRow) =>
      histMetric === 'surge' ? r.surgePct! : histMetric === 'move' ? r.dailyChangePct : r.dailyRangePct;

    const fmtVal = (v: number) =>
      histMetric === 'surge'
        ? fmtSignedPct(v, 1)
        : histMetric === 'move'
        ? fmtSignedPct(v, 2)
        : `${v.toFixed(2)}%`;

    const vals = valid.map((m) => getVal(m.row));
    const meanVal = vals.reduce((a, b) => a + b, 0) / vals.length;
    const minVal = histMetric === 'range' ? Math.min(...vals) : Math.min(...vals, 0);
    const maxVal = Math.max(...vals, histMetric === 'range' ? 0.5 : 0);
    const span = maxVal - minVal || (histMetric === 'surge' ? 20 : 1);
    const pad = span * 0.1;
    const xStart = minVal - (histMetric === 'range' ? Math.min(minVal * 0.2, pad) : pad);
    const xEnd = maxVal + pad;
    const binCount = valid.length >= 8 ? 5 : Math.max(3, valid.length);
    const binWidth = (xEnd - xStart) / binCount;

    const bins = Array.from({ length: binCount }, (_, i) => {
      const x0 = xStart + i * binWidth;
      const x1 = x0 + binWidth;
      const center = (x0 + x1) / 2;
      const members: string[] = [];
      for (const m of valid) {
        const v = getVal(m.row);
        const isLast = i === binCount - 1;
        if ((v >= x0 && v < x1) || (isLast && v >= x0 && v <= x1)) {
          members.push(`${m.year}: ${fmtVal(v)}`);
        }
      }
      return { x0, x1, center, count: members.length, members };
    });

    const data: Data[] = [
      {
        type: 'bar',
        x: bins.map((b) => b.center),
        y: bins.map((b) => b.count),
        width: binWidth * 0.9,
        marker: {
          color: bins.map((b) =>
            histMetric === 'range' ? '#334155' : b.center >= 0 ? '#15803D' : '#BE123C'
          ),
          opacity: 0.84,
        },
        customdata: bins.map((b) => [
          fmtVal(b.x0),
          fmtVal(b.x1),
          b.members.length ? b.members.join('<br>') : 'None',
        ]),
        hovertemplate:
          'Bin: [%{customdata[0]}, %{customdata[1]}]<br>' +
          'Years: %{y}<br>%{customdata[2]}<extra></extra>',
      },
    ];

    const layout: Partial<Layout> = {
      showlegend: false,
      margin: { l: 52, r: 18, t: 36, b: 46 },
      xaxis: {
        title: {
          text:
            histMetric === 'surge'
              ? `${metricShort} vs 20D Baseline (%)`
              : histMetric === 'move'
              ? 'Daily Return (%)'
              : 'Intraday High−Low Range (%)',
          font: { size: 11, color: '#64748B' },
        },
        ticksuffix: '%',
        tickformat: histMetric === 'range' ? '.2f' : histMetric === 'move' ? '+.2f' : '+.0f',
        tickfont: { family: 'IBM Plex Mono, monospace', size: 10, color: '#64748B' },
        gridcolor: '#EEF2F6',
        zeroline: histMetric !== 'range',
        zerolinecolor: '#0F172A',
        zerolinewidth: 1.4,
      },
      yaxis: {
        title: { text: 'Frequency (Years)', font: { size: 11, color: '#64748B' } },
        dtick: 1,
        tickfont: { family: 'IBM Plex Mono, monospace', size: 10, color: '#64748B' },
        gridcolor: '#EEF2F6',
        rangemode: 'tozero',
      },
      shapes: [
        {
          type: 'line',
          x0: meanVal,
          x1: meanVal,
          y0: 0,
          y1: 1,
          yref: 'paper',
          line: { color: '#9A6300', width: 2, dash: 'dash' },
        },
      ],
      annotations: [
        {
          x: meanVal,
          y: 1.03,
          yref: 'paper',
          text: `μ=${fmtVal(meanVal)}`,
          showarrow: false,
          font: { family: 'IBM Plex Mono, monospace', size: 10, color: '#9A6300' },
          yanchor: 'bottom',
        },
      ],
    };

    return { data, layout };
  }, [matched, histMetric, metricShort]);

  const handleDownloadDateCsv = () => {
    const sym = payload?.symbol ?? selectedSymbol;
    const headers = [
      'Symbol', 'Year', 'Target Date', 'Matched Date (UTC)', 'Offset Days', 'Weekday',
      'Volume', 'Baseline 20D', 'Surge Ratio', 'Surge Pct (%)',
      'Open', 'High', 'Low', 'Close', 'Range', 'Range Pct (%)',
      'Daily Change', 'Daily Change Pct (%)', 'Up Excursion', 'Down Excursion', 'Direction / Status',
    ];
    const lines = yearMatches.map((m) => {
      if (!m.row) {
        return [sym, m.year, m.targetDate, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', m.reason ?? 'Closed'].join(',');
      }
      const r = m.row;
      return [
        sym, m.year, m.targetDate, r.date, m.offsetDays ?? 0, r.weekday,
        r.volume, r.baselineVol20 ?? '', r.surgeRatio ?? '', r.surgePct ?? '',
        r.open, r.high, r.low, r.close, r.dailyRange, r.dailyRangePct,
        r.dailyChange, r.dailyChangePct, r.upExcursion, r.downExcursion, r.direction,
      ].join(',');
    });
    const blob = new Blob([[headers.join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}_volume_surge_rr.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const totalLadderSpan = plan ? plan.riskPriceDist + plan.rewardPriceDist : 1;
  const riskShare = plan ? (plan.riskPriceDist / totalLadderSpan) * 100 : 50;
  const rewardShare = plan ? (plan.rewardPriceDist / totalLadderSpan) * 100 : 50;

  return (
    <div className="space-y-6">
      {/* Universal Asset Search Bar */}
      <AssetSearchBar
        selectedSymbol={selectedSymbol}
        onSelectSymbol={onSelectSymbol}
        isLoadingAsset={loading}
      />

      {error && (
        <div className="bg-[var(--status-loss-bg)] border border-[var(--status-loss)]/30 rounded-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--status-loss)]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => onSelectSymbol('XAUUSD')}
            className="px-3 py-1 font-medium text-rose-900 bg-white border border-rose-300 rounded hover:bg-rose-100 whitespace-nowrap"
          >
            Back to XAUUSD
          </button>
        </div>
      )}

      {loading && !payload ? (
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg px-6 py-20 flex items-center justify-center gap-2.5 text-sm text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          Pulling historical daily data for {selectedSymbol}…
        </div>
      ) : payload ? (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-65' : 'opacity-100'}`}>
          {/* Top Hero / Auto-Detected Date & Control Strip */}
          <section id="estimator" className="scroll-mt-24 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
              <div className="max-w-3xl">
                <p className="text-xs font-medium text-[var(--accent-primary)] mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <CalendarClock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Auto-Detected: {detectedToday.label}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {payload.symbol} ({payload.exchange})
                  </span>
                  <span aria-hidden="true">·</span>
                  <a
                    href={payload.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    {payload.source}
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </p>
                <h1 className="text-[clamp(1.85rem,3vw,2.45rem)] font-bold tracking-tight text-[var(--text-primary)] leading-[1.12] text-balance">
                  {payload.symbol} on {dateTitle}: {isProxy ? 'activity surge' : 'volume surge'} &amp; R:R guide
                </h1>
                <p className="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed max-w-2xl">
                  {payload.displayName} ({payload.windowStart} to {payload.windowEnd}, {payload.totalRows.toLocaleString()} sessions). Compares <strong>{dateTitle}</strong> across {totalYearsCount} historical years against a strictly prior 20-day baseline to estimate activity and recommend a Risk-to-Reward bracket.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="Select month"
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="h-9 px-3 text-xs font-medium text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  {MONTHS.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Select day of month"
                  value={effectiveDay}
                  onChange={(e) => setDay(Number(e.target.value))}
                  className="h-9 px-3 text-xs font-medium font-mono text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center p-1 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-md">
                  <button
                    type="button"
                    onClick={() => setMatchMode('exact')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      matchMode === 'exact' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Exact Date
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatchMode('nearest')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      matchMode === 'nearest' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Nearest Day
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMonth(detectedToday.month);
                    setDay(detectedToday.day);
                  }}
                  className={`h-9 px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    isTodaySelected
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-amber-300'
                      : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  Today
                </button>
              </div>
            </div>

            {payload.activityNote && (
              <div className="bg-[var(--status-warn-bg)]/70 border border-[var(--status-warn)]/30 rounded-lg px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-950">
                <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{payload.activityNote}</span>
              </div>
            )}

            {/* Verdict Notification Banner */}
            {plan && (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg px-5 py-4 flex items-start gap-3.5">
                {plan.verdict.tone === 'positive' ? (
                  <CheckCircle2 className="w-5 h-5 text-[var(--status-profit)] shrink-0 mt-0.5" aria-hidden="true" />
                ) : plan.verdict.tone === 'caution' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <Info className="w-5 h-5 text-[var(--text-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">{plan.verdict.label}</h2>
                    <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                      Regime: {plan.regime.label} · {plan.n}/{totalYearsCount} yrs matched ({matchMode === 'exact' ? 'exact date' : '±5d nearest'})
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                    {plan.verdict.summary}
                  </p>
                </div>
              </div>
            )}

            {/* 4 Core Headline KPIs */}
            {plan ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] overflow-hidden">
                <div className="p-5">
                  <div className="text-xs text-[var(--text-muted)]">Est. Mean {metricShort}</div>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                      plan.meanSurgePct > 15
                        ? 'text-[var(--accent-primary)]'
                        : plan.meanSurgePct >= 0
                        ? 'text-[var(--status-profit)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {fmtSignedPct(plan.meanSurgePct, 1)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-1">
                    {plan.surgeRatioMean.toFixed(2)}× 20D base · {plan.surgePositiveYears}/{plan.surgeN} yrs surged
                  </div>
                </div>

                <div className="p-5 border-l lg:border-l-0 border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--text-muted)]">Recommended R:R Ratio</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1">
                    1 : {plan.rrRatio.toFixed(2)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-1">
                    Bias: {plan.effectiveDirection} · Exp. {formatSignedPrice(plan.expectancyDist, decimals, currency)}
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-xs text-[var(--text-muted)]">Est. Intraday Range</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1">
                    {formatPrice(plan.meanRangeAtEntry, decimals, currency)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-1">
                    {plan.meanRangePct.toFixed(2)}% of entry · avg Δ {fmtSignedPct(plan.meanMovePct, 2)}
                  </div>
                </div>

                <div className="p-5 border-l lg:border-l-0 border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--text-muted)]">{plan.effectiveDirection} Win Rate vs. Break-Even</div>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                      plan.dirWinRatePct >= plan.breakEvenPct ? 'text-[var(--status-profit)]' : 'text-[var(--status-loss)]'
                    }`}
                  >
                    {plan.dirWinRatePct.toFixed(1)}%
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-1">
                    BE needed: {plan.breakEvenPct.toFixed(1)}% · target hit {plan.targetHitPct.toFixed(0)}%
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg px-6 py-10 text-center">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  No exact sessions matched {dateTitle} for {payload.symbol}
                </p>
                <button
                  type="button"
                  onClick={() => setMatchMode('nearest')}
                  className="mt-3 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-[var(--accent-primary-hover)] transition-colors"
                >
                  Switch to Nearest Trading Day
                </button>
              </div>
            )}
          </section>

          {/* Trade Execution & R:R Calculator */}
          {plan && (
            <section className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Execution Blueprint &amp; R:R Sizing Calculator ({payload.symbol})
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Stop and Target scaled as % of entry from {dateTitle} excursions (pre-filled with {payload.latestDate} close {formatPrice(payload.latestClose, decimals, currency)}).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="inline-flex items-center p-0.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-md">
                    {([
                      ['auto', 'Auto Bias'],
                      ['long', 'Long'],
                      ['short', 'Short'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setBiasMode(key)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                          biasMode === key ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center p-0.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-md">
                    {([
                      ['tight', 'Tight'],
                      ['balanced', 'Balanced'],
                      ['conservative', 'Conservative'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStopProfile(key)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                          stopProfile === key ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-5 grid lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-4 grid sm:grid-cols-2 lg:grid-cols-1 gap-3.5">
                  <div>
                    <label htmlFor="entry-price" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                      Reference Entry Price ({currency})
                    </label>
                    <input
                      id="entry-price"
                      type="number"
                      step={decimals >= 4 ? '0.0001' : '0.01'}
                      min="0.00001"
                      value={entryInput}
                      onChange={(e) => setEntryInput(e.target.value)}
                      className="w-full h-9 px-3 text-sm font-mono tabular-nums text-[var(--text-primary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-md focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div>
                    <label htmlFor="account-risk" className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                      Max Risk per Trade ({currency})
                    </label>
                    <input
                      id="account-risk"
                      type="number"
                      step="50"
                      min="1"
                      value={accountRiskInput}
                      onChange={(e) => setAccountRiskInput(e.target.value)}
                      className="w-full h-9 px-3 text-sm font-mono tabular-nums text-[var(--text-primary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-md focus:outline-none focus:ring-2 focus:ring-accent"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-1 pt-1 flex items-center justify-between text-xs border-t border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)]">Est. position size</span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                      {plan.positionUnits >= 100
                        ? plan.positionUnits.toLocaleString(undefined, { maximumFractionDigits: 0 })
                        : plan.positionUnits.toFixed(2)}{' '}
                      units
                      <span className="text-[var(--text-muted)] font-normal">
                        {' '}→ +{formatPrice(plan.projectedRewardUsd, 0, currency)}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-8 space-y-4">
                  <div className="grid grid-cols-3 gap-4 text-xs">
                    <div className="pb-3 border-b border-[var(--border-subtle)]">
                      <div className="text-[11px] text-[var(--status-loss)] font-medium">Stop-Loss (Risk)</div>
                      <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
                        {formatPrice(plan.stopPrice, decimals, currency)}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[var(--status-loss)] mt-0.5">
                        −{formatPrice(plan.riskPriceDist, decimals, currency)} (−{plan.riskPct.toFixed(2)}%)
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{plan.riskBasis}</div>
                    </div>

                    <div className="pb-3 border-b border-[var(--border-subtle)]">
                      <div className="text-[11px] text-[var(--text-muted)] font-medium">Entry ({plan.effectiveDirection})</div>
                      <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
                        {formatPrice(entryPrice, decimals, currency)}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] mt-0.5">
                        R:R 1 : {plan.rrRatio.toFixed(2)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                        Expectancy {plan.expectancyR >= 0 ? '+' : ''}
                        {plan.expectancyR.toFixed(2)}R
                      </div>
                    </div>

                    <div className="pb-3 border-b border-[var(--border-subtle)]">
                      <div className="text-[11px] text-[var(--status-profit)] font-medium">Take-Profit (Reward)</div>
                      <div className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
                        {formatPrice(plan.targetPrice, decimals, currency)}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[var(--status-profit)] mt-0.5">
                        +{formatPrice(plan.rewardPriceDist, decimals, currency)} (+{plan.rewardPct.toFixed(2)}%)
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{plan.rewardBasis}</div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-3 w-full rounded overflow-hidden flex bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                      <div
                        className="bg-rose-700/85 h-full"
                        style={{ width: `${Math.max(6, riskShare)}%` }}
                        title={`Risk: ${formatPrice(plan.riskPriceDist, decimals, currency)}`}
                      />
                      <div className="w-[2px] bg-slate-900 h-full shrink-0" aria-hidden="true" />
                      <div
                        className="bg-emerald-700/85 h-full"
                        style={{ width: `${Math.max(6, rewardShare)}%` }}
                        title={`Reward: ${formatPrice(plan.rewardPriceDist, decimals, currency)}`}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                      <span>1.00R risk ({riskShare.toFixed(0)}% of bracket)</span>
                      <span>{plan.rrRatio.toFixed(2)}R reward ({rewardShare.toFixed(0)}% of bracket)</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Two Synchronized Plotly Charts */}
          {plan && (
            <section className="grid lg:grid-cols-2 gap-6 items-stretch">
              <article className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg overflow-hidden flex flex-col">
                <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {metricShort} by Year on {dateTitle} ({payload.symbol})
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      % change vs. strictly prior 20-trading-day baseline
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void surgeChartRef.current?.downloadImage('png', `${slug}_surge`)}
                    className="h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] whitespace-nowrap shrink-0"
                  >
                    <ImageDown className="w-3 h-3" aria-hidden="true" />
                    PNG
                  </button>
                </div>
                <div className="px-2 pt-2 pb-1 flex-1">
                  <PlotlyChart
                    ref={surgeChartRef}
                    data={surgeChart.data}
                    layout={surgeChart.layout}
                    height={315}
                    ariaLabel={`Bar chart of historical ${metricShort} on ${dateTitle} for ${payload.symbol}`}
                  />
                </div>
                <div className="px-5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[11px] font-mono tabular-nums text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Mean {fmtSignedPct(plan.meanSurgePct, 1)} · Median {fmtSignedPct(plan.medianSurgePct, 1)}
                  </span>
                  <span>
                    {isProxy
                      ? `Mean range ${plan.meanRangePct.toFixed(2)}%`
                      : `Raw vol mean ${fmtVolume(plan.rawVolMean)} vs base ${plan.baseVolMean !== null ? fmtVolume(plan.baseVolMean) : '—'}`}
                  </span>
                </div>
              </article>

              <article className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg overflow-hidden flex flex-col">
                <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Distribution Histogram ({dateTitle})
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Hover any bin to inspect exact matching years
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="inline-flex items-center p-0.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-md">
                      {([
                        ['surge', 'Surge %'],
                        ['move', 'Return %'],
                        ['range', 'Range %'],
                      ] as const).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setHistMetric(key)}
                          className={`px-2 py-0.5 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap ${
                            histMetric === key ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => void histChartRef.current?.downloadImage('png', `${slug}_hist_${histMetric}`)}
                      className="h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] whitespace-nowrap"
                    >
                      <ImageDown className="w-3 h-3" aria-hidden="true" />
                      PNG
                    </button>
                  </div>
                </div>
                <div className="px-2 pt-2 pb-1 flex-1">
                  {histChart ? (
                    <PlotlyChart
                      ref={histChartRef}
                      data={histChart.data}
                      layout={histChart.layout}
                      height={315}
                      ariaLabel={`Histogram of historical ${histMetric} on ${dateTitle} for ${payload.symbol}`}
                    />
                  ) : (
                    <div className="h-[315px] flex items-center justify-center text-xs text-[var(--text-muted)]">
                      No baseline observations available for this metric.
                    </div>
                  )}
                </div>
                <div className="px-5 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-[11px] font-mono tabular-nums text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Surge range: {fmtSignedPct(plan.minSurgePct, 1)} to {fmtSignedPct(plan.maxSurgePct, 1)}
                  </span>
                  <span>
                    σ={plan.stdSurgePct !== null ? `${plan.stdSurgePct.toFixed(1)}%` : '—'}
                  </span>
                </div>
              </article>
            </section>
          )}

          {/* Unified Lower Panel */}
          <section id="history" className="scroll-mt-24 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-md w-fit">
                {([
                  ['log', `Year-by-Year Log (${matched.length}/${totalYearsCount})`],
                  ['regimes', 'Activity Regimes'],
                  ['methodology', 'Free Sources & Methodology'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setLowerTab(key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      lowerTab === key ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleDownloadDateCsv}
                className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-md hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export {dateTitle} CSV
              </button>
            </div>

            {lowerTab === 'log' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 text-[11px] font-semibold text-[var(--text-muted)]">
                      <th className="py-2.5 px-4">Year</th>
                      <th className="py-2.5 px-3">Date (UTC)</th>
                      <th className="py-2.5 px-3">Weekday</th>
                      <th className="py-2.5 px-3 text-right">{isProxy ? 'Range %' : 'Volume'}</th>
                      <th className="py-2.5 px-3 text-right">20D Base</th>
                      <th className="py-2.5 px-3 text-right">Surge %</th>
                      <th className="py-2.5 px-3 text-right">Open</th>
                      <th className="py-2.5 px-3 text-right">Close</th>
                      <th className="py-2.5 px-3 text-right">Range</th>
                      <th className="py-2.5 px-3 text-right">Return</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
                    {yearMatches.map((m) => {
                      const r = m.row;
                      return (
                        <tr key={m.year} className={r ? 'hover:bg-[var(--bg-elevated)]/70' : 'bg-[var(--bg-elevated)]/40 text-[var(--text-muted)]'}>
                          <td className="py-2.5 px-4 font-semibold text-[var(--text-primary)]">{m.year}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {r ? (
                              <>
                                {r.date}
                                {m.offsetDays !== 0 && m.offsetDays !== null && (
                                  <span className="ml-1.5 text-[10px] text-[var(--status-warn)]">
                                    ({m.offsetDays > 0 ? '+' : ''}
                                    {m.offsetDays}d)
                                  </span>
                                )}
                              </>
                            ) : (
                              m.targetDate
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-sans">{r ? r.weekday : '—'}</td>
                          <td className="py-2.5 px-3 text-right">
                            {r ? (isProxy ? `${r.dailyRangePct.toFixed(2)}%` : fmtVolume(r.volume)) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[var(--text-secondary)]">
                            {r && r.baselineVol20 !== null
                              ? isProxy
                                ? `${r.baselineVol20.toFixed(2)}%`
                                : fmtVolume(r.baselineVol20)
                              : '—'}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-semibold ${
                              r && r.surgePct !== null
                                ? r.surgePct > 15
                                  ? 'text-[var(--accent-primary)]'
                                  : r.surgePct >= 0
                                  ? 'text-[var(--status-profit)]'
                                  : 'text-[var(--text-secondary)]'
                                : ''
                            }`}
                          >
                            {r && r.surgePct !== null ? fmtSignedPct(r.surgePct, 1) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[var(--text-secondary)]">
                            {r ? formatPrice(r.open, decimals, currency) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[var(--text-primary)]">
                            {r ? formatPrice(r.close, decimals, currency) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[var(--text-secondary)]">
                            {r ? formatPrice(r.dailyRange, decimals, currency) : '—'}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-medium ${
                              r
                                ? r.dailyChangePct > 0
                                  ? 'text-[var(--status-profit)]'
                                  : r.dailyChangePct < 0
                                  ? 'text-[var(--status-loss)]'
                                  : 'text-[var(--text-muted)]'
                                : ''
                            }`}
                          >
                            {r ? fmtSignedPct(r.dailyChangePct, 2) : '—'}
                          </td>
                          <td className="py-2.5 px-4 font-sans text-[11px] whitespace-nowrap">
                            {r ? r.direction : m.reason}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {lowerTab === 'regimes' && (
              <div>
                <div className="px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs text-[var(--text-secondary)] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Relationship across all <strong>{payload.eligibleSurgeRows.toLocaleString()}</strong> baseline-eligible sessions for <strong>{payload.symbol}</strong> ({payload.windowStart} to {payload.windowEnd}).
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    Pearson r = {payload.rangeVolumeCorrelation >= 0 ? '+' : ''}
                    {payload.rangeVolumeCorrelation.toFixed(3)}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 text-[11px] font-semibold text-[var(--text-muted)]">
                        <th className="py-2.5 px-5">{metricShort} Regime</th>
                        <th className="py-2.5 px-3">Threshold</th>
                        <th className="py-2.5 px-3 text-right">Days (Share)</th>
                        <th className="py-2.5 px-3 text-right">Avg Surge</th>
                        <th className="py-2.5 px-3 text-right">Avg Range (%)</th>
                        <th className="py-2.5 px-3 text-right">Avg |Δ| (%)</th>
                        <th className="py-2.5 px-3 text-right">Avg Up / Down Exc.</th>
                        <th className="py-2.5 px-5 text-right">Bullish %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
                      {payload.regimes.map((reg) => {
                        const isCurrent = plan?.regime.id === reg.id;
                        return (
                          <tr
                            key={reg.id}
                            className={isCurrent ? 'bg-[var(--accent-soft)]/75' : 'hover:bg-[var(--bg-elevated)]/60'}
                          >
                            <td className="py-3 px-5 font-sans font-semibold text-[var(--text-primary)] whitespace-nowrap">
                              {reg.label}
                              {isCurrent && (
                                <span className="ml-2 text-[11px] font-medium text-[var(--accent-primary)]">
                                  (Current est. for {dateTitle})
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-[var(--text-secondary)] whitespace-nowrap">{reg.rule}</td>
                            <td className="py-3 px-3 text-right text-[var(--text-secondary)] whitespace-nowrap">
                              {reg.n.toLocaleString()} ({reg.sharePct.toFixed(1)}%)
                            </td>
                            <td className="py-3 px-3 text-right text-[var(--text-primary)]">{fmtSignedPct(reg.meanSurgePct, 1)}</td>
                            <td className="py-3 px-3 text-right font-semibold text-[var(--text-primary)]">{reg.meanRangePct.toFixed(3)}%</td>
                            <td className="py-3 px-3 text-right text-[var(--text-secondary)]">{reg.meanAbsChangePct.toFixed(3)}%</td>
                            <td className="py-3 px-3 text-right text-[var(--text-secondary)] whitespace-nowrap">
                              +{reg.meanUpExcPct.toFixed(2)}% / −{reg.meanDownExcPct.toFixed(2)}%
                            </td>
                            <td className="py-3 px-5 text-right text-[var(--text-primary)]">{reg.bullishRatePct.toFixed(1)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {lowerTab === 'methodology' && (
              <div className="p-5 space-y-5 text-xs text-[var(--text-secondary)] leading-relaxed">
                <div className="grid md:grid-cols-3 gap-6">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">Free No-Key Data Sources</h3>
                    <ul className="space-y-1.5">
                      <li>
                        <strong className="text-[var(--text-primary)]">Dukascopy Bank SA (Local)</strong> — Audited XAUUSD Spot Bid D1 UTC with real OTC tick volume (2016–2025, no key).
                      </li>
                      <li>
                        <strong className="text-[var(--text-primary)]">Yahoo Finance Chart &amp; Search</strong> — Live free 10-year daily OHLCV for stocks, ETFs, indices, crypto, futures, and FX (no key; OTC FX uses range-surge proxy because volume is reported as 0).
                      </li>
                      <li>
                        <strong className="text-[var(--text-primary)]">Binance Public Klines</strong> — Free exchange spot volume for crypto pairs (no key required).
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">Surge &amp; R:R Formulas</h3>
                    <p>
                      Each session is normalized against its <strong>strictly prior 20 trading days</strong> (no lookahead bias):
                    </p>
                    <p className="font-mono text-[11px] text-[var(--text-primary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded px-2.5 py-1.5">
                      Surge % = (Day / Trailing20Mean − 1) × 100
                    </p>
                    <p className="font-mono text-[11px] text-[var(--text-primary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded px-2.5 py-1.5">
                      R:R = Reward / Risk · BE% = 1 / (1 + R:R)
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">Data Integrity &amp; Risk Notice</h3>
                    <p>
                      All OHLCV bars come directly from real feeds with zero synthetic prices. Weekends and holidays are explicitly marked closed in Exact Date mode.
                    </p>
                    <p className="inline-flex items-start gap-1.5 text-[var(--text-muted)]">
                      <MinusCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      Historical estimates and R:R ratios are descriptive decision-support tools, not financial advice or guaranteed future outcomes.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </div>
  );
}

