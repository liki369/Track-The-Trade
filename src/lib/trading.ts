import type {
  Currency,
  RuleAuditItem,
  RuleAuditStatus,
  StrategyRule,
  Trade,
  TradeResult,
} from '../types/database';

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2MB

const ALLOWED_AVATAR_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const ALLOWED_AVATAR_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

export function computeAdherenceScore(ruleAudit: RuleAuditItem[]): number {
  if (!ruleAudit || ruleAudit.length === 0) {
    return 100;
  }
  const applicable = ruleAudit.filter(
    (item) => item.status !== 'na' && item.required !== false
  );
  if (applicable.length === 0) {
    return 100;
  }
  const followedCount = applicable.filter((item) => item.followed).length;
  return Math.round((followedCount / applicable.length) * 10000) / 100;
}

/**
 * Updates a rule's audit status and propagates sub-rule completion to its linked parent rule:
 * - Checking one optional sub-rule (required === false) or any sub-rule in an OR parent
 *   automatically marks the linked parent main rule as followed.
 * - Checking all required sub-rules in an AND parent also marks the parent as followed.
 */
export function applyRuleAuditChange(
  ruleAudit: RuleAuditItem[],
  ruleId: string,
  nextStatus: RuleAuditStatus
): RuleAuditItem[] {
  const next = ruleAudit.map((item) =>
    item.id === ruleId
      ? {
          ...item,
          status: nextStatus,
          followed: nextStatus === 'followed',
        }
      : item
  );

  const target = next.find((item) => item.id === ruleId);
  if (!target?.parentId) {
    return next;
  }

  const parentId = target.parentId;
  const parent = next.find((item) => item.id === parentId);
  if (!parent) {
    return next;
  }

  const siblings = next.filter((item) => item.parentId === parentId);
  const anyOptionalFollowed = siblings.some(
    (s) => s.required === false && s.followed
  );
  const requiredSiblings = siblings.filter((s) => s.required !== false);
  const allRequiredFollowed =
    requiredSiblings.length > 0 && requiredSiblings.every((s) => s.followed);
  const anySiblingFollowed = siblings.some((s) => s.followed);

  let nextParentFollowed: boolean | null = null;
  if (nextStatus === 'followed') {
    if (
      target.required === false ||
      parent.subOperator === 'OR' ||
      allRequiredFollowed
    ) {
      nextParentFollowed = true;
    }
  } else {
    if (parent.subOperator === 'OR') {
      if (!anySiblingFollowed) {
        nextParentFollowed = false;
      }
    } else {
      if (target.required !== false && !anyOptionalFollowed) {
        nextParentFollowed = false;
      } else if (
        target.required === false &&
        !anyOptionalFollowed &&
        !allRequiredFollowed &&
        requiredSiblings.length === 0
      ) {
        nextParentFollowed = false;
      }
    }
  }

  if (nextParentFollowed === null) {
    return next;
  }

  return next.map((item) =>
    item.id === parentId
      ? {
          ...item,
          status: nextParentFollowed ? 'followed' : 'violated',
          followed: nextParentFollowed,
        }
      : item
  );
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

export function computeTradeKpis(trades: Trade[]): TradeKpis {
  const totalTrades = trades.length;
  if (totalTrades === 0) {
    return {
      netPnl: 0,
      totalTrades: 0,
      winCount: 0,
      lossCount: 0,
      breakevenCount: 0,
      winRate: 0,
      avgAdherence: 0,
      disciplinedTradesCount: 0,
      disciplinedWinRate: null,
    };
  }

  let netPnl = 0;
  let winCount = 0;
  let lossCount = 0;
  let breakevenCount = 0;
  let adherenceSum = 0;
  let disciplinedTradesCount = 0;
  let disciplinedWins = 0;

  for (const trade of trades) {
    netPnl += Number(trade.pnl_amount) || 0;
    if (trade.result === 'Win') winCount += 1;
    else if (trade.result === 'Loss') lossCount += 1;
    else if (trade.result === 'Breakeven') breakevenCount += 1;

    const score = Number(trade.adherence_score) || 0;
    adherenceSum += score;

    if (score === 100) {
      disciplinedTradesCount += 1;
      if (trade.result === 'Win') {
        disciplinedWins += 1;
      }
    }
  }

  const winRate = Math.round((winCount / totalTrades) * 1000) / 10;
  const avgAdherence = Math.round((adherenceSum / totalTrades) * 10) / 10;
  const disciplinedWinRate =
    disciplinedTradesCount > 0
      ? Math.round((disciplinedWins / disciplinedTradesCount) * 1000) / 10
      : null;

  return {
    netPnl: Math.round(netPnl * 100) / 100,
    totalTrades,
    winCount,
    lossCount,
    breakevenCount,
    winRate,
    avgAdherence,
    disciplinedTradesCount,
    disciplinedWinRate,
  };
}

export function formatCurrency(amount: number, currency: Currency): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeAmount);
}

export function formatSignedCurrency(amount: number, currency: Currency): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safeAmount * 100) / 100;
  const formatted = formatCurrency(Math.abs(rounded), currency);
  if (rounded > 0) return `+${formatted}`;
  if (rounded < 0) return `-${formatted}`;
  return formatted;
}

export interface AvatarValidationResult {
  valid: boolean;
  error?: string;
  ext?: string;
}

export function validateAvatarFile(file: {
  type: string;
  size: number;
  name: string;
}): AvatarValidationResult {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }

  const mime = (file.type || '').toLowerCase();
  const hasDot = file.name.includes('.');
  const extFromName = hasDot
    ? (file.name.split('.').pop() || '').toLowerCase()
    : '';

  const resolvedExt =
    ALLOWED_AVATAR_MIME_TO_EXT[mime] ||
    (ALLOWED_AVATAR_EXTENSIONS.has(extFromName)
      ? extFromName === 'jpeg'
        ? 'jpg'
        : extFromName
      : undefined);

  if (!resolvedExt || (mime && !ALLOWED_AVATAR_MIME_TO_EXT[mime])) {
    return {
      valid: false,
      error: 'Invalid image type. Please upload a JPG, PNG, or WebP image.',
    };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'Selected file is empty.' };
  }

  if (file.size > MAX_AVATAR_BYTES) {
    return {
      valid: false,
      error: 'Image exceeds the 2MB maximum file size limit.',
    };
  }

  return { valid: true, ext: resolvedExt };
}

export interface TradeFilterOptions {
  result: 'ALL' | TradeResult;
  strategyId: string; // 'ALL' or strategy UUID
  discipline: 'ALL' | 'FOLLOWED' | 'BROKEN';
  direction?: 'ALL' | 'Long' | 'Short';
  search?: string;
}

export function filterTrades(
  trades: Trade[],
  filters: TradeFilterOptions
): Trade[] {
  const query = (filters.search ?? '').trim().toLowerCase();

  return trades.filter((trade) => {
    if (filters.result !== 'ALL' && trade.result !== filters.result) {
      return false;
    }

    if (filters.direction && filters.direction !== 'ALL' && trade.direction !== filters.direction) {
      return false;
    }

    if (filters.strategyId !== 'ALL') {
      if (trade.strategy_id !== filters.strategyId) {
        return false;
      }
    }

    if (filters.discipline === 'FOLLOWED' && Number(trade.adherence_score) !== 100) {
      return false;
    }

    if (filters.discipline === 'BROKEN' && Number(trade.adherence_score) >= 100) {
      return false;
    }

    if (query) {
      const hay = `${trade.symbol} ${trade.strategy_name_snapshot} ${trade.notes ?? ''}`.toLowerCase();
      if (!hay.includes(query)) {
        return false;
      }
    }

    return true;
  });
}

export type ChartTimeframe = 'day' | 'week' | 'month';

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

function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatShortDateLabel(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function buildLast100DaysData(
  trades: Trade[],
  referenceDate: Date = new Date()
): DailyPnlPoint[] {
  const byDay = new Map<string, { netPnl: number; tradeCount: number }>();

  for (const trade of trades) {
    const parsed = new Date(trade.traded_at);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = toUtcDateKey(parsed);
    const existing = byDay.get(key) ?? { netPnl: 0, tradeCount: 0 };
    existing.netPnl += Number(trade.pnl_amount) || 0;
    existing.tradeCount += 1;
    byDay.set(key, existing);
  }

  const endUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );

  const points: DailyPnlPoint[] = [];
  let running = 0;

  for (let offset = 99; offset >= 0; offset -= 1) {
    const dayDate = new Date(endUtc - offset * 86_400_000);
    const key = toUtcDateKey(dayDate);
    const bucket = byDay.get(key);
    const netPnl = bucket ? Number(bucket.netPnl.toFixed(2)) : 0;
    const tradeCount = bucket ? bucket.tradeCount : 0;
    running = Number((running + netPnl).toFixed(2));

    let status: DailyPnlPoint['status'] = 'none';
    if (tradeCount > 0) {
      if (netPnl > 0) status = 'profit';
      else if (netPnl < 0) status = 'loss';
      else status = 'breakeven';
    }

    points.push({
      key,
      label: formatShortDateLabel(dayDate),
      netPnl,
      cumulativePnl: running,
      tradeCount,
      status,
    });
  }

  return points;
}

/**
 * Builds up to `maxDays` consecutive traded-day points, skipping any calendar days
 * (such as weekends or non-trading days) that have zero trades.
 */
export function buildTradedDaysData(
  trades: Trade[],
  maxDays = 100
): DailyPnlPoint[] {
  const byDay = new Map<string, { netPnl: number; tradeCount: number }>();

  for (const trade of trades) {
    const parsed = new Date(trade.traded_at);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = toUtcDateKey(parsed);
    const existing = byDay.get(key) ?? { netPnl: 0, tradeCount: 0 };
    existing.netPnl += Number(trade.pnl_amount) || 0;
    existing.tradeCount += 1;
    byDay.set(key, existing);
  }

  const sortedKeys = Array.from(byDay.keys())
    .sort((a, b) => a.localeCompare(b))
    .slice(-maxDays);

  const points: DailyPnlPoint[] = [];
  let running = 0;

  for (const key of sortedKeys) {
    const bucket = byDay.get(key)!;
    const netPnl = Number(bucket.netPnl.toFixed(2));
    const tradeCount = bucket.tradeCount;
    running = Number((running + netPnl).toFixed(2));

    let status: DailyPnlPoint['status'] = 'breakeven';
    if (netPnl > 0) status = 'profit';
    else if (netPnl < 0) status = 'loss';

    const dayDate = new Date(`${key}T00:00:00.000Z`);

    points.push({
      key,
      label: formatShortDateLabel(dayDate),
      netPnl,
      cumulativePnl: running,
      tradeCount,
      status,
    });
  }

  return points;
}

export function buildPnlChartBuckets(
  trades: Trade[],
  timeframe: ChartTimeframe,
  referenceDate: Date = new Date()
): PnlChartPoint[] {
  if (timeframe === 'day') {
    const targetDayKey = toUtcDateKey(referenceDate);
    const hourly = Array.from({ length: 24 }, (_, hour) => ({
      netPnl: 0,
      tradeCount: 0,
      hour,
    }));

    for (const trade of trades) {
      const parsed = new Date(trade.traded_at);
      if (Number.isNaN(parsed.getTime())) continue;
      if (toUtcDateKey(parsed) !== targetDayKey) continue;
      const hr = parsed.getUTCHours();
      hourly[hr].netPnl += Number(trade.pnl_amount) || 0;
      hourly[hr].tradeCount += 1;
    }

    let running = 0;
    return hourly.map((slot) => {
      const netPnl = Number(slot.netPnl.toFixed(2));
      running = Number((running + netPnl).toFixed(2));
      const hourStr = String(slot.hour).padStart(2, '0');
      return {
        key: `${targetDayKey}T${hourStr}`,
        label: `${hourStr}:00`,
        netPnl,
        cumulativePnl: running,
        tradeCount: slot.tradeCount,
      };
    });
  }

  const daysCount = timeframe === 'week' ? 7 : 30;
  const byDay = new Map<string, { netPnl: number; tradeCount: number }>();

  for (const trade of trades) {
    const parsed = new Date(trade.traded_at);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = toUtcDateKey(parsed);
    const existing = byDay.get(key) ?? { netPnl: 0, tradeCount: 0 };
    existing.netPnl += Number(trade.pnl_amount) || 0;
    existing.tradeCount += 1;
    byDay.set(key, existing);
  }

  const endUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );

  const points: PnlChartPoint[] = [];
  let running = 0;

  for (let offset = daysCount - 1; offset >= 0; offset -= 1) {
    const dayDate = new Date(endUtc - offset * 86_400_000);
    const key = toUtcDateKey(dayDate);
    const bucket = byDay.get(key);
    const netPnl = bucket ? Number(bucket.netPnl.toFixed(2)) : 0;
    const tradeCount = bucket ? bucket.tradeCount : 0;
    running = Number((running + netPnl).toFixed(2));

    points.push({
      key,
      label: formatShortDateLabel(dayDate),
      netPnl,
      cumulativePnl: running,
      tradeCount,
    });
  }

  return points;
}

export function moveStrategyRule(
  rules: StrategyRule[],
  index: number,
  direction: 'up' | 'down'
): StrategyRule[] {
  if (index < 0 || index >= rules.length) return rules;
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= rules.length) return rules;

  const next = [...rules];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export function getInitials(displayName: string | null | undefined, email?: string | null): string {
  const source = (displayName || email || 'TJ').trim();
  if (!source) return 'TJ';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function sortTradesByDateDesc(trades: Trade[]): Trade[] {
  return [...trades].sort(
    (a, b) => new Date(b.traded_at).getTime() - new Date(a.traded_at).getTime()
  );
}

export function getSafeRedirectPath(
  redirectedFrom: string | null | undefined,
  fallback = '/dashboard'
): string {
  if (!redirectedFrom) return fallback;
  if (!redirectedFrom.startsWith('/') || redirectedFrom.startsWith('//')) {
    return fallback;
  }
  return redirectedFrom;
}

export interface TradeExportRow {
  Date: string;
  Symbol: string;
  Strategy: string;
  Side: string;
  Result: string;
  'Entry Price': number;
  'Exit Price': number;
  'Position Size': number;
  [pnlKey: `P&L (${string})`]: number;
  'Adherence (%)': number;
  'Checklist Details': string;
  Notes: string;
}

export function getTradeExportFilename(referenceDate: Date = new Date()): string {
  const yyyy = referenceDate.getFullYear();
  const mm = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const dd = String(referenceDate.getDate()).padStart(2, '0');
  return `TrackTheTrade_History_${yyyy}-${mm}-${dd}.xlsx`;
}

function toFiniteNumber(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

export function buildTradeExportRows(
  trades: Trade[],
  currency: Currency = 'USD'
): TradeExportRow[] {
  const pnlKey = `P&L (${currency})` as const;

  return trades.map((trade) => {
    const parsedDate = new Date(trade.traded_at);
    const formattedDate = Number.isNaN(parsedDate.getTime())
      ? trade.traded_at
      : toUtcDateKey(parsedDate);

    const checklistDetails = Array.isArray(trade.rule_audit)
      ? trade.rule_audit
          .map((rule) => {
            const tag =
              rule.status === 'na'
                ? 'N/A'
                : rule.followed
                ? 'PASS'
                : 'VIOLATED';
            return `[${tag}] ${rule.label}`;
          })
          .join('; ')
      : '';

    return {
      Date: formattedDate,
      Symbol: trade.symbol,
      Strategy: trade.strategy_name_snapshot,
      Side: trade.direction,
      Result: trade.result,
      'Entry Price': toFiniteNumber(trade.entry_price),
      'Exit Price': toFiniteNumber(trade.exit_price),
      'Position Size': toFiniteNumber(trade.position_size),
      [pnlKey]: toFiniteNumber(trade.pnl_amount),
      'Adherence (%)': toFiniteNumber(trade.adherence_score),
      'Checklist Details': checklistDetails,
      Notes: trade.notes ?? '',
    } as TradeExportRow;
  });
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
  count: number;
}

export interface AdvancedAnalytics {
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | null;
  maxDrawdown: number;
  avgWin: number | null;
  avgLoss: number | null;
  expectancy: number | null;
  strategyPerformance: BreakdownPerformanceRow[];
  instrumentPerformance: BreakdownPerformanceRow[];
  adherenceComparison: AdherenceComparison;
  mostViolatedRules: ViolatedRuleStat[];
}

export function computeAdvancedAnalytics(trades: Trade[]): AdvancedAnalytics {
  let grossProfit = 0;
  let grossLoss = 0;
  let winCount = 0;
  let lossCount = 0;

  let adherentCount = 0;
  let adherentNetPnl = 0;
  let adherentWins = 0;
  let nonAdherentCount = 0;
  let nonAdherentNetPnl = 0;
  let nonAdherentWins = 0;

  const byStrategy = new Map<
    string,
    { label: string; trades: number; wins: number; losses: number; netPnl: number; adherenceSum: number }
  >();
  const byInstrument = new Map<
    string,
    { label: string; trades: number; wins: number; losses: number; netPnl: number; adherenceSum: number }
  >();
  const violatedCounts = new Map<string, { label: string; count: number }>();

  // Chronological order for accurate peak-to-trough max drawdown
  const chronological = [...trades].sort(
    (a, b) => new Date(a.traded_at).getTime() - new Date(b.traded_at).getTime()
  );

  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;

  for (const trade of chronological) {
    const pnl = Number(trade.pnl_amount) || 0;
    const score = Number(trade.adherence_score) || 0;

    equity += pnl;
    if (equity > peak) {
      peak = equity;
    }
    const drawdown = peak - equity;
    if (drawdown > maxDrawdown) {
      maxDrawdown = drawdown;
    }

    if (pnl > 0) {
      grossProfit += pnl;
    } else if (pnl < 0) {
      grossLoss += Math.abs(pnl);
    }

    if (trade.result === 'Win') winCount += 1;
    else if (trade.result === 'Loss') lossCount += 1;

    if (score === 100) {
      adherentCount += 1;
      adherentNetPnl += pnl;
      if (trade.result === 'Win') adherentWins += 1;
    } else {
      nonAdherentCount += 1;
      nonAdherentNetPnl += pnl;
      if (trade.result === 'Win') nonAdherentWins += 1;
    }

    const stratKey = trade.strategy_id ?? `name::${trade.strategy_name_snapshot}`;
    const stratRow = byStrategy.get(stratKey) ?? {
      label: trade.strategy_name_snapshot || 'Discretionary',
      trades: 0,
      wins: 0,
      losses: 0,
      netPnl: 0,
      adherenceSum: 0,
    };
    stratRow.trades += 1;
    if (trade.result === 'Win') stratRow.wins += 1;
    else if (trade.result === 'Loss') stratRow.losses += 1;
    stratRow.netPnl += pnl;
    stratRow.adherenceSum += score;
    byStrategy.set(stratKey, stratRow);

    const symKey = (trade.symbol || 'UNKNOWN').toUpperCase();
    const symRow = byInstrument.get(symKey) ?? {
      label: symKey,
      trades: 0,
      wins: 0,
      losses: 0,
      netPnl: 0,
      adherenceSum: 0,
    };
    symRow.trades += 1;
    if (trade.result === 'Win') symRow.wins += 1;
    else if (trade.result === 'Loss') symRow.losses += 1;
    symRow.netPnl += pnl;
    symRow.adherenceSum += score;
    byInstrument.set(symKey, symRow);

    if (Array.isArray(trade.rule_audit)) {
      for (const rule of trade.rule_audit) {
        if (!rule.followed && rule.status !== 'na') {
          const cleanLabel = rule.label.trim();
          if (!cleanLabel) continue;
          const existing = violatedCounts.get(cleanLabel) ?? {
            label: cleanLabel,
            count: 0,
          };
          existing.count += 1;
          violatedCounts.set(cleanLabel, existing);
        }
      }
    }
  }

  const profitFactor =
    grossLoss > 0
      ? Math.round((grossProfit / grossLoss) * 100) / 100
      : null;

  const avgWin =
    winCount > 0 ? Math.round((grossProfit / winCount) * 100) / 100 : null;
  const avgLoss =
    lossCount > 0 ? Math.round((grossLoss / lossCount) * 100) / 100 : null;
  const expectancy =
    trades.length > 0
      ? Math.round(((grossProfit - grossLoss) / trades.length) * 100) / 100
      : null;

  const toBreakdownRows = (
    map: Map<
      string,
      { label: string; trades: number; wins: number; losses: number; netPnl: number; adherenceSum: number }
    >
  ): BreakdownPerformanceRow[] =>
    Array.from(map.entries())
      .map(([key, r]) => ({
        key,
        label: r.label,
        trades: r.trades,
        wins: r.wins,
        losses: r.losses,
        winRate: Math.round((r.wins / r.trades) * 1000) / 10,
        netPnl: Math.round(r.netPnl * 100) / 100,
        avgAdherence: Math.round((r.adherenceSum / r.trades) * 10) / 10,
      }))
      .sort((a, b) => b.netPnl - a.netPnl);

  return {
    grossProfit: Math.round(grossProfit * 100) / 100,
    grossLoss: Math.round(grossLoss * 100) / 100,
    profitFactor,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
    avgWin,
    avgLoss,
    expectancy,
    strategyPerformance: toBreakdownRows(byStrategy),
    instrumentPerformance: toBreakdownRows(byInstrument),
    adherenceComparison: {
      adherentCount,
      adherentNetPnl: Math.round(adherentNetPnl * 100) / 100,
      adherentWinRate:
        adherentCount > 0
          ? Math.round((adherentWins / adherentCount) * 1000) / 10
          : null,
      adherentAvgPnl:
        adherentCount > 0
          ? Math.round((adherentNetPnl / adherentCount) * 100) / 100
          : null,
      nonAdherentCount,
      nonAdherentNetPnl: Math.round(nonAdherentNetPnl * 100) / 100,
      nonAdherentWinRate:
        nonAdherentCount > 0
          ? Math.round((nonAdherentWins / nonAdherentCount) * 1000) / 10
          : null,
      nonAdherentAvgPnl:
        nonAdherentCount > 0
          ? Math.round((nonAdherentNetPnl / nonAdherentCount) * 100) / 100
          : null,
    },
    mostViolatedRules: Array.from(violatedCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}
