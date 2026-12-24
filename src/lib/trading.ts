import type {
  AdherenceComparison,
  AdvancedAnalytics,
  BreakdownPerformanceRow,
  ChartTimeframe,
  Currency,
  DailyPnlPoint,
  DateTimezone,
  DirectionPerformance,
  PnlChartPoint,
  PositionPnlInput,
  PositionPnlResult,
  RiskRewardInput,
  RiskRewardResult,
  RuleAuditItem,
  RuleAuditStatus,
  SortDirection,
  StrategyRule,
  Trade,
  TradeFilterOptions,
  TradeKpis,
  TradeResult,
  TradeSortField,
  UnifiedTradeSummary,
  ViolatedRuleStat,
} from '../types/database';

export type {
  AdherenceComparison,
  AdvancedAnalytics,
  BreakdownPerformanceRow,
  ChartTimeframe,
  DailyPnlPoint,
  DateTimezone,
  DirectionPerformance,
  PnlChartPoint,
  PositionPnlInput,
  PositionPnlResult,
  RiskRewardInput,
  RiskRewardResult,
  SortDirection,
  TradeFilterOptions,
  TradeKpis,
  TradeSortField,
  UnifiedTradeSummary,
  ViolatedRuleStat,
};

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2MB

const ALLOWED_AVATAR_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const ALLOWED_AVATAR_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

function toFiniteNumber(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function isRuleAuditObject(item: unknown): item is RuleAuditItem {
  return Boolean(item) && typeof item === 'object' && !Array.isArray(item);
}

/**
 * Computes rule adherence percentage over applicable rules.
 *
 * Formula:
 *   applicable = rules where status !== 'na' && required !== false
 *   adherenceScore = applicable.length === 0 ? 100 : round2((followedCount / applicable.length) * 100)
 */
export function computeAdherenceScore(ruleAudit: RuleAuditItem[]): number {
  if (!Array.isArray(ruleAudit) || ruleAudit.length === 0) {
    return 100;
  }
  const safeItems = ruleAudit.filter(isRuleAuditObject);
  if (safeItems.length === 0) {
    return 100;
  }
  const applicable = safeItems.filter(
    (item) => item.status !== 'na' && item.required !== false
  );
  if (applicable.length === 0) {
    return 100;
  }
  const followedCount = applicable.filter((item) => item.followed === true).length;
  return round2((followedCount / applicable.length) * 100);
}

/**
 * Updates a rule's audit status and propagates sub-rule completion to its linked parent rule:
 * - In `OR` mode, parent is followed when any sibling sub-rule is followed.
 * - In `AND` mode (default), when required siblings exist, parent is followed only when all
 *   required siblings are followed; when only optional siblings exist, parent is followed
 *   when at least one optional sibling is followed.
 */
export function applyRuleAuditChange(
  ruleAudit: RuleAuditItem[],
  ruleId: string,
  nextStatus: RuleAuditStatus
): RuleAuditItem[] {
  if (!Array.isArray(ruleAudit)) {
    return [];
  }

  const safeAudit = ruleAudit.filter(isRuleAuditObject);
  const next = safeAudit.map((item) =>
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
    (s) => s.required === false && s.followed === true
  );
  const requiredSiblings = siblings.filter((s) => s.required !== false);
  const allRequiredFollowed =
    requiredSiblings.length > 0 &&
    requiredSiblings.every((s) => s.followed === true);
  const anySiblingFollowed = siblings.some((s) => s.followed === true);

  const shouldParentFollow =
    parent.subOperator === 'OR'
      ? anySiblingFollowed
      : requiredSiblings.length > 0
      ? allRequiredFollowed
      : anyOptionalFollowed;

  const expectedStatus: RuleAuditStatus = shouldParentFollow
    ? 'followed'
    : 'violated';

  if (
    parent.followed === shouldParentFollow &&
    parent.status === expectedStatus
  ) {
    return next;
  }

  return next.map((item) =>
    item.id === parentId
      ? {
          ...item,
          status: expectedStatus,
          followed: shouldParentFollow,
        }
      : item
  );
}

/**
 * Computes gross P&L, non-negative fees, net P&L, and inferred TradeResult.
 *
 * Formulas:
 *   Long grossPnl  = (exitPrice - entryPrice) * positionSize
 *   Short grossPnl = (entryPrice - exitPrice) * positionSize
 *   fees           = max(0, finite(input.fees))
 *   netPnl         = round2(grossPnl - fees)
 *   inferredResult = netPnl > 0 ? 'Win' : netPnl < 0 ? 'Loss' : 'Breakeven'
 *
 * Non-finite inputs or `positionSize <= 0` safely return zeros and `'Breakeven'`.
 */
export function computePositionPnl(input: PositionPnlInput): PositionPnlResult {
  const { direction, entryPrice, exitPrice, positionSize } = input;
  if (
    !Number.isFinite(entryPrice) ||
    !Number.isFinite(exitPrice) ||
    !Number.isFinite(positionSize) ||
    positionSize <= 0
  ) {
    return {
      grossPnl: 0,
      fees: 0,
      netPnl: 0,
      inferredResult: 'Breakeven',
    };
  }

  const rawGross =
    direction === 'Short'
      ? (entryPrice - exitPrice) * positionSize
      : (exitPrice - entryPrice) * positionSize;

  const rawFees =
    typeof input.fees === 'number' && Number.isFinite(input.fees) && input.fees > 0
      ? input.fees
      : 0;

  const grossPnl = round2(rawGross);
  const fees = round2(rawFees);
  const netPnl = round2(rawGross - rawFees);
  const inferredResult: TradeResult =
    netPnl > 0 ? 'Win' : netPnl < 0 ? 'Loss' : 'Breakeven';

  return {
    grossPnl,
    fees,
    netPnl,
    inferredResult,
  };
}

/**
 * Computes planned and realized Risk-to-Reward (R:R) ratios for a trade.
 *
 * Formulas:
 *   risk (Long)  = entryPrice - stopLoss
 *   risk (Short) = stopLoss - entryPrice
 *   If stopLoss is missing, non-finite, or directional risk <= 0 -> returns `{ plannedRR: null, realizedRR: null }`.
 *   plannedRR    = |takeProfit - entryPrice| / risk (when valid takeProfit in trade direction is provided)
 *   realizedRR   = Long: (exitPrice - entryPrice) / risk; Short: (entryPrice - exitPrice) / risk
 */
export function computeRiskRewardRatio(input: RiskRewardInput): RiskRewardResult {
  const { direction, entryPrice, exitPrice, stopLoss, takeProfit } = input;

  if (
    !Number.isFinite(entryPrice) ||
    stopLoss === null ||
    stopLoss === undefined ||
    !Number.isFinite(stopLoss)
  ) {
    return { plannedRR: null, realizedRR: null };
  }

  const risk =
    direction === 'Short' ? stopLoss - entryPrice : entryPrice - stopLoss;

  if (!Number.isFinite(risk) || risk <= 0) {
    return { plannedRR: null, realizedRR: null };
  }

  let plannedRR: number | null = null;
  if (
    takeProfit !== null &&
    takeProfit !== undefined &&
    Number.isFinite(takeProfit)
  ) {
    const plannedReward =
      direction === 'Short' ? entryPrice - takeProfit : takeProfit - entryPrice;
    if (plannedReward >= 0) {
      plannedRR = round2(plannedReward / risk);
    }
  }

  let realizedRR: number | null = null;
  if (Number.isFinite(exitPrice)) {
    const realizedReward =
      direction === 'Short' ? entryPrice - exitPrice : exitPrice - entryPrice;
    realizedRR = round2(realizedReward / risk);
  }

  return { plannedRR, realizedRR };
}

/**
 * Checks whether a selected TradeResult contradicts the signed P&L amount.
 * Returns a human-readable warning message or `null` when consistent.
 */
export function checkResultPnlMismatch(
  result: TradeResult,
  pnlAmount: number
): string | null {
  if (!Number.isFinite(pnlAmount)) {
    return 'P&L amount must be a valid finite number.';
  }
  if (result === 'Win' && pnlAmount <= 0) {
    return 'Trade result is marked as Win, but P&L is not positive.';
  }
  if (result === 'Loss' && pnlAmount >= 0) {
    return 'Trade result is marked as Loss, but P&L is not negative.';
  }
  if (result === 'Breakeven' && pnlAmount !== 0) {
    return 'Trade result is marked as Breakeven, but P&L is not zero.';
  }
  return null;
}

/**
 * Computes the core 9 KPIs for a list of trades.
 *
 * Formulas:
 *   netPnl               = sum(finite(trade.pnl_amount))
 *   winRate              = (winCount / totalTrades) * 100 (1 decimal)
 *   avgAdherence         = mean(finite(trade.adherence_score)) (1 decimal)
 *   disciplinedTrades    = trades with adherence_score === 100
 *   disciplinedWinRate   = (disciplinedWins / disciplinedTradesCount) * 100 (or null when 0)
 */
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
    netPnl += toFiniteNumber(trade.pnl_amount);
    if (trade.result === 'Win') winCount += 1;
    else if (trade.result === 'Loss') lossCount += 1;
    else if (trade.result === 'Breakeven') breakevenCount += 1;

    const score = toFiniteNumber(trade.adherence_score);
    adherenceSum += score;

    if (score === 100) {
      disciplinedTradesCount += 1;
      if (trade.result === 'Win') {
        disciplinedWins += 1;
      }
    }
  }

  const winRate = round1((winCount / totalTrades) * 100);
  const avgAdherence = round1(adherenceSum / totalTrades);
  const disciplinedWinRate =
    disciplinedTradesCount > 0
      ? round1((disciplinedWins / disciplinedTradesCount) * 100)
      : null;

  return {
    netPnl: round2(netPnl),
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

/**
 * Authoritative unified financial summary consumed by Dashboard, Trade Journal,
 * Analytics, and `computeAdvancedAnalytics`.
 *
 * Formulas:
 *   grossProfit       = sum(pnl for trades where pnl > 0)
 *   grossLoss         = sum(|pnl| for trades where pnl < 0)
 *   profitFactor      = grossLoss > 0 ? round2(grossProfit / grossLoss) : null
 *   isZeroLossProfit  = grossProfit > 0 && grossLoss === 0
 *   maxDrawdown       = max(peakEquity - equity) over chronologically sorted trades
 *   avgWin            = profitTradeCount > 0 ? round2(grossProfit / profitTradeCount) : null
 *   avgLoss           = lossTradeCount > 0 ? round2(grossLoss / lossTradeCount) : null
 *   avgRiskReward     = avgWin !== null && avgLoss !== null && avgLoss > 0 ? round2(avgWin / avgLoss) : null
 *   expectancy        = totalTrades > 0 ? round2(netPnl / totalTrades) : null
 *   directionPerformance = { long, short } breakdown rows
 */
export function computeUnifiedTradeSummary(trades: Trade[]): UnifiedTradeSummary {
  const base = computeTradeKpis(trades);

  let grossProfit = 0;
  let grossLoss = 0;
  let profitTradeCount = 0;
  let lossTradeCount = 0;

  const longAcc = {
    trades: 0,
    wins: 0,
    losses: 0,
    netPnl: 0,
    adherenceSum: 0,
  };
  const shortAcc = {
    trades: 0,
    wins: 0,
    losses: 0,
    netPnl: 0,
    adherenceSum: 0,
  };

  // Sort chronologically by traded_at (tie-broken by created_at then id) for accurate peak-to-trough max drawdown
  const chronological = [...trades].sort((a, b) => {
    const ta = new Date(a.traded_at).getTime();
    const tb = new Date(b.traded_at).getTime();
    const diff = (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
    if (diff !== 0) return diff;

    const ca = a.created_at ? new Date(a.created_at).getTime() : 0;
    const cb = b.created_at ? new Date(b.created_at).getTime() : 0;
    const createdDiff =
      (Number.isFinite(ca) ? ca : 0) - (Number.isFinite(cb) ? cb : 0);
    if (createdDiff !== 0) return createdDiff;

    return (a.id || '').localeCompare(b.id || '');
  });

  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;

  for (const trade of chronological) {
    const pnl = toFiniteNumber(trade.pnl_amount);
    const score = toFiniteNumber(trade.adherence_score);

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
      profitTradeCount += 1;
    } else if (pnl < 0) {
      grossLoss += Math.abs(pnl);
      lossTradeCount += 1;
    }

    const dirAcc = trade.direction === 'Short' ? shortAcc : longAcc;
    dirAcc.trades += 1;
    if (trade.result === 'Win') dirAcc.wins += 1;
    else if (trade.result === 'Loss') dirAcc.losses += 1;
    dirAcc.netPnl += pnl;
    dirAcc.adherenceSum += score;
  }

  const roundedGrossProfit = round2(grossProfit);
  const roundedGrossLoss = round2(grossLoss);
  const profitFactor =
    roundedGrossLoss > 0 ? round2(roundedGrossProfit / roundedGrossLoss) : null;
  const isZeroLossProfit = roundedGrossProfit > 0 && roundedGrossLoss === 0;

  const avgWin =
    profitTradeCount > 0 ? round2(grossProfit / profitTradeCount) : null;
  const avgLoss =
    lossTradeCount > 0 ? round2(grossLoss / lossTradeCount) : null;
  const avgRiskReward =
    avgWin !== null && avgLoss !== null && avgLoss > 0
      ? round2(avgWin / avgLoss)
      : null;
  const expectancy =
    base.totalTrades > 0 ? round2(base.netPnl / base.totalTrades) : null;

  const toDirectionRow = (
    key: 'Long' | 'Short',
    acc: typeof longAcc
  ): BreakdownPerformanceRow => ({
    key,
    label: key,
    trades: acc.trades,
    wins: acc.wins,
    losses: acc.losses,
    winRate: acc.trades > 0 ? round1((acc.wins / acc.trades) * 100) : 0,
    netPnl: round2(acc.netPnl),
    avgAdherence: acc.trades > 0 ? round1(acc.adherenceSum / acc.trades) : 0,
  });

  return {
    ...base,
    grossProfit: roundedGrossProfit,
    grossLoss: roundedGrossLoss,
    profitFactor,
    isZeroLossProfit,
    maxDrawdown: round2(maxDrawdown),
    avgWin,
    avgLoss,
    avgRiskReward,
    expectancy,
    directionPerformance: {
      long: toDirectionRow('Long', longAcc),
      short: toDirectionRow('Short', shortAcc),
    },
  };
}

export function formatCurrency(amount: number, currency: Currency): string {
  const safeAmount = !Number.isFinite(amount) || amount === 0 ? 0 : amount;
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
  const rounded = round2(safeAmount);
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

/**
 * Formats a `Date` into `YYYY-MM-DD` in either `'utc'` (default) or `'local'` timezone.
 */
export function toDateKey(
  date: Date,
  timezone: DateTimezone = 'utc'
): string {
  if (timezone === 'local') {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return date.toISOString().slice(0, 10);
}

function parseDateKey(key: string, timezone: DateTimezone): Date {
  if (timezone === 'local') {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  }
  return new Date(`${key}T00:00:00.000Z`);
}

function formatShortDateLabel(
  date: Date,
  timezone: DateTimezone = 'utc'
): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: timezone === 'utc' ? 'UTC' : undefined,
  });
}

function shiftCalendarDate(
  referenceDate: Date,
  offsetDays: number,
  timezone: DateTimezone
): Date {
  if (timezone === 'local') {
    return new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() - offsetDays
    );
  }
  const endUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );
  return new Date(endUtc - offsetDays * 86_400_000);
}

/**
 * Filters trades by result, direction, strategy, discipline, symbol, search query,
 * and inclusive date range (`startDate` / `endDate` in `YYYY-MM-DD`).
 */
export function filterTrades(
  trades: Trade[],
  filters: TradeFilterOptions
): Trade[] {
  const query = (filters.search ?? '').trim().toLowerCase();
  const symbolFilter = (filters.symbol ?? '').trim().toUpperCase();
  const startDate = (filters.startDate ?? '').trim();
  const endDate = (filters.endDate ?? '').trim();
  const timezone: DateTimezone = filters.timezone ?? 'utc';

  return trades.filter((trade) => {
    if (filters.result !== 'ALL' && trade.result !== filters.result) {
      return false;
    }

    if (
      filters.direction &&
      filters.direction !== 'ALL' &&
      trade.direction !== filters.direction
    ) {
      return false;
    }

    if (filters.strategyId !== 'ALL') {
      if (trade.strategy_id !== filters.strategyId) {
        return false;
      }
    }

    if (symbolFilter && symbolFilter !== 'ALL') {
      if ((trade.symbol || '').trim().toUpperCase() !== symbolFilter) {
        return false;
      }
    }

    if (
      filters.discipline === 'FOLLOWED' &&
      toFiniteNumber(trade.adherence_score) !== 100
    ) {
      return false;
    }

    if (
      filters.discipline === 'BROKEN' &&
      toFiniteNumber(trade.adherence_score) >= 100
    ) {
      return false;
    }

    if (startDate || endDate) {
      const parsed = new Date(trade.traded_at);
      if (Number.isNaN(parsed.getTime())) {
        return false;
      }
      const tradeKey = toDateKey(parsed, timezone);
      if (startDate && tradeKey < startDate) {
        return false;
      }
      if (endDate && tradeKey > endDate) {
        return false;
      }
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

const RESULT_RANK: Record<TradeResult, number> = {
  Loss: 0,
  Breakeven: 1,
  Win: 2,
};

/**
 * Returns a new sorted copy of `trades` without mutating the input array.
 */
export function sortTrades(
  trades: Trade[],
  field: TradeSortField,
  direction: SortDirection
): Trade[] {
  const factor = direction === 'asc' ? 1 : -1;

  return [...trades].sort((a, b) => {
    let cmp = 0;
    switch (field) {
      case 'traded_at': {
        const ta = new Date(a.traded_at).getTime();
        const tb = new Date(b.traded_at).getTime();
        cmp = (Number.isFinite(ta) ? ta : 0) - (Number.isFinite(tb) ? tb : 0);
        break;
      }
      case 'symbol':
        cmp = (a.symbol || '').localeCompare(b.symbol || '');
        break;
      case 'strategy':
        cmp = (a.strategy_name_snapshot || '').localeCompare(
          b.strategy_name_snapshot || ''
        );
        break;
      case 'direction':
        cmp = (a.direction || '').localeCompare(b.direction || '');
        break;
      case 'result':
        cmp = (RESULT_RANK[a.result] ?? 0) - (RESULT_RANK[b.result] ?? 0);
        break;
      case 'pnl_amount':
        cmp = toFiniteNumber(a.pnl_amount) - toFiniteNumber(b.pnl_amount);
        break;
      case 'adherence_score':
        cmp =
          toFiniteNumber(a.adherence_score) - toFiniteNumber(b.adherence_score);
        break;
    }

    if (cmp !== 0) return cmp * factor;

    // Deterministic tie-breaker: newest trade first
    const ta = new Date(a.traded_at).getTime();
    const tb = new Date(b.traded_at).getTime();
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });
}

/**
 * Filters trades to the exact calendar window used by `buildPnlChartBuckets`:
 * - `'day'`: single calendar day of `referenceDate`
 * - `'week'`: trailing 7 calendar days ending on `referenceDate`
 * - `'month'`: trailing 30 calendar days ending on `referenceDate`
 */
export function filterTradesByTimeframe(
  trades: Trade[],
  timeframe: ChartTimeframe,
  referenceDate: Date = new Date(),
  timezone: DateTimezone = 'utc'
): Trade[] {
  const daysOffset = timeframe === 'day' ? 0 : timeframe === 'week' ? 6 : 29;
  const endKey = toDateKey(referenceDate, timezone);
  const startKey = toDateKey(
    shiftCalendarDate(referenceDate, daysOffset, timezone),
    timezone
  );

  return trades.filter((trade) => {
    const parsed = new Date(trade.traded_at);
    if (Number.isNaN(parsed.getTime())) return false;
    const key = toDateKey(parsed, timezone);
    return key >= startKey && key <= endKey;
  });
}

export function buildLast100DaysData(
  trades: Trade[],
  referenceDate: Date = new Date(),
  timezone: DateTimezone = 'utc'
): DailyPnlPoint[] {
  const byDay = new Map<string, { netPnl: number; tradeCount: number }>();

  for (const trade of trades) {
    const parsed = new Date(trade.traded_at);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = toDateKey(parsed, timezone);
    const existing = byDay.get(key) ?? { netPnl: 0, tradeCount: 0 };
    existing.netPnl += toFiniteNumber(trade.pnl_amount);
    existing.tradeCount += 1;
    byDay.set(key, existing);
  }

  const points: DailyPnlPoint[] = [];
  let running = 0;

  for (let offset = 99; offset >= 0; offset -= 1) {
    const dayDate = shiftCalendarDate(referenceDate, offset, timezone);
    const key = toDateKey(dayDate, timezone);
    const bucket = byDay.get(key);
    const netPnl = bucket ? round2(bucket.netPnl) : 0;
    const tradeCount = bucket ? bucket.tradeCount : 0;
    running = round2(running + netPnl);

    let status: DailyPnlPoint['status'] = 'none';
    if (tradeCount > 0) {
      if (netPnl > 0) status = 'profit';
      else if (netPnl < 0) status = 'loss';
      else status = 'breakeven';
    }

    points.push({
      key,
      label: formatShortDateLabel(dayDate, timezone),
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
  maxDays = 100,
  timezone: DateTimezone = 'utc'
): DailyPnlPoint[] {
  const byDay = new Map<string, { netPnl: number; tradeCount: number }>();

  for (const trade of trades) {
    const parsed = new Date(trade.traded_at);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = toDateKey(parsed, timezone);
    const existing = byDay.get(key) ?? { netPnl: 0, tradeCount: 0 };
    existing.netPnl += toFiniteNumber(trade.pnl_amount);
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
    const netPnl = round2(bucket.netPnl);
    const tradeCount = bucket.tradeCount;
    running = round2(running + netPnl);

    let status: DailyPnlPoint['status'] = 'breakeven';
    if (netPnl > 0) status = 'profit';
    else if (netPnl < 0) status = 'loss';

    const dayDate = parseDateKey(key, timezone);

    points.push({
      key,
      label: formatShortDateLabel(dayDate, timezone),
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
  referenceDate: Date = new Date(),
  timezone: DateTimezone = 'utc'
): PnlChartPoint[] {
  if (timeframe === 'day') {
    const targetDayKey = toDateKey(referenceDate, timezone);
    const hourly = Array.from({ length: 24 }, (_, hour) => ({
      netPnl: 0,
      tradeCount: 0,
      hour,
    }));

    for (const trade of trades) {
      const parsed = new Date(trade.traded_at);
      if (Number.isNaN(parsed.getTime())) continue;
      if (toDateKey(parsed, timezone) !== targetDayKey) continue;
      const hr = timezone === 'local' ? parsed.getHours() : parsed.getUTCHours();
      hourly[hr].netPnl += toFiniteNumber(trade.pnl_amount);
      hourly[hr].tradeCount += 1;
    }

    let running = 0;
    return hourly.map((slot) => {
      const netPnl = round2(slot.netPnl);
      running = round2(running + netPnl);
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
    const key = toDateKey(parsed, timezone);
    const existing = byDay.get(key) ?? { netPnl: 0, tradeCount: 0 };
    existing.netPnl += toFiniteNumber(trade.pnl_amount);
    existing.tradeCount += 1;
    byDay.set(key, existing);
  }

  const points: PnlChartPoint[] = [];
  let running = 0;

  for (let offset = daysCount - 1; offset >= 0; offset -= 1) {
    const dayDate = shiftCalendarDate(referenceDate, offset, timezone);
    const key = toDateKey(dayDate, timezone);
    const bucket = byDay.get(key);
    const netPnl = bucket ? round2(bucket.netPnl) : 0;
    const tradeCount = bucket ? bucket.tradeCount : 0;
    running = round2(running + netPnl);

    points.push({
      key,
      label: formatShortDateLabel(dayDate, timezone),
      netPnl,
      cumulativePnl: running,
      tradeCount,
    });
  }

  return points;
}

/**
 * Counts profit, loss, and breakeven traded days across `DailyPnlPoint[]`.
 */
export function summarizeDailyPoints(points: DailyPnlPoint[]): {
  profitDays: number;
  lossDays: number;
  breakevenDays: number;
} {
  let profitDays = 0;
  let lossDays = 0;
  let breakevenDays = 0;

  for (const point of points) {
    if (point.status === 'profit') profitDays += 1;
    else if (point.status === 'loss') lossDays += 1;
    else if (point.status === 'breakeven') breakevenDays += 1;
  }

  return { profitDays, lossDays, breakevenDays };
}

function getMondayStartKey(date: Date, timezone: DateTimezone): string {
  const dayOfWeek =
    timezone === 'local' ? date.getDay() : date.getUTCDay();
  // Shift Sunday (0) -> 6, Monday (1) -> 0, ..., Saturday (6) -> 5
  const diffToMonday = (dayOfWeek + 6) % 7;
  const mondayDate = shiftCalendarDate(date, diffToMonday, timezone);
  return toDateKey(mondayDate, timezone);
}

/**
 * Builds chronological daily, weekly (Monday-start), or monthly P&L chart buckets
 * across all provided trades.
 */
export function buildWeeklyAndMonthlyBuckets(
  trades: Trade[],
  mode: 'daily' | 'weekly' | 'monthly',
  timezone: DateTimezone = 'utc'
): PnlChartPoint[] {
  if (mode === 'daily') {
    return buildTradedDaysData(trades, 100, timezone);
  }

  const buckets = new Map<string, { netPnl: number; tradeCount: number }>();

  for (const trade of trades) {
    const parsed = new Date(trade.traded_at);
    if (Number.isNaN(parsed.getTime())) continue;

    const key =
      mode === 'weekly'
        ? getMondayStartKey(parsed, timezone)
        : toDateKey(parsed, timezone).slice(0, 7);

    const existing = buckets.get(key) ?? { netPnl: 0, tradeCount: 0 };
    existing.netPnl += toFiniteNumber(trade.pnl_amount);
    existing.tradeCount += 1;
    buckets.set(key, existing);
  }

  const sortedKeys = Array.from(buckets.keys()).sort((a, b) =>
    a.localeCompare(b)
  );

  let running = 0;
  return sortedKeys.map((key) => {
    const bucket = buckets.get(key)!;
    const netPnl = round2(bucket.netPnl);
    running = round2(running + netPnl);

    let label = key;
    if (mode === 'weekly') {
      const d = parseDateKey(key, timezone);
      label = `Wk ${formatShortDateLabel(d, timezone)}`;
    } else {
      const [y, m] = key.split('-').map(Number);
      const d =
        timezone === 'local'
          ? new Date(y, (m || 1) - 1, 1)
          : new Date(Date.UTC(y, (m || 1) - 1, 1));
      label = d.toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
        timeZone: timezone === 'utc' ? 'UTC' : undefined,
      });
    }

    return {
      key,
      label,
      netPnl,
      cumulativePnl: running,
      tradeCount: bucket.tradeCount,
    };
  });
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

export function getInitials(
  displayName: string | null | undefined,
  email?: string | null
): string {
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
  if (
    redirectedFrom.includes('\\') ||
    /[\x00-\x1f\x7f]/.test(redirectedFrom) ||
    !redirectedFrom.startsWith('/') ||
    redirectedFrom.startsWith('//') ||
    /^\/(%2f|%5c)/i.test(redirectedFrom)
  ) {
    return fallback;
  }

  try {
    const decoded = decodeURIComponent(redirectedFrom);
    if (
      decoded.includes('\\') ||
      /[\x00-\x1f\x7f]/.test(decoded) ||
      decoded.startsWith('//')
    ) {
      return fallback;
    }
  } catch {
    return fallback;
  }

  try {
    const parsed = new URL(redirectedFrom, 'https://example.invalid');
    if (
      parsed.origin !== 'https://example.invalid' ||
      !parsed.pathname.startsWith('/') ||
      parsed.pathname.startsWith('//')
    ) {
      return fallback;
    }
    return redirectedFrom;
  } catch {
    return fallback;
  }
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

export function getTradeExportFilename(
  referenceDate: Date = new Date()
): string {
  const yyyy = referenceDate.getFullYear();
  const mm = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const dd = String(referenceDate.getDate()).padStart(2, '0');
  return `TrackTheTrade_History_${yyyy}-${mm}-${dd}.xlsx`;
}

function sanitizeSpreadsheetCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function buildTradeExportRows(
  trades: Trade[],
  currency: Currency = 'USD',
  timezone: DateTimezone = 'utc'
): TradeExportRow[] {
  const pnlKey = `P&L (${currency})` as const;

  return trades.map((trade) => {
    const parsedDate = new Date(trade.traded_at);
    const formattedDate = Number.isNaN(parsedDate.getTime())
      ? trade.traded_at
      : toDateKey(parsedDate, timezone);

    const checklistDetails = Array.isArray(trade.rule_audit)
      ? trade.rule_audit
          .filter(isRuleAuditObject)
          .map((rule) => {
            const tag =
              rule.status === 'na'
                ? 'N/A'
                : rule.followed
                ? 'PASS'
                : 'VIOLATED';
            const label = typeof rule.label === 'string' ? rule.label : '';
            return `[${tag}] ${label}`;
          })
          .join('; ')
      : '';

    return {
      Date: formattedDate,
      Symbol: sanitizeSpreadsheetCell(trade.symbol ?? ''),
      Strategy: sanitizeSpreadsheetCell(trade.strategy_name_snapshot ?? ''),
      Side: trade.direction,
      Result: trade.result,
      'Entry Price': toFiniteNumber(trade.entry_price),
      'Exit Price': toFiniteNumber(trade.exit_price),
      'Position Size': toFiniteNumber(trade.position_size),
      [pnlKey]: toFiniteNumber(trade.pnl_amount),
      'Adherence (%)': toFiniteNumber(trade.adherence_score),
      'Checklist Details': sanitizeSpreadsheetCell(checklistDetails),
      Notes: sanitizeSpreadsheetCell(trade.notes ?? ''),
    } as TradeExportRow;
  });
}

/**
 * Computes full analytics including breakdowns by strategy, instrument, direction,
 * rule adherence comparison, and most violated rules.
 * Delegates all core summary metrics to `computeUnifiedTradeSummary(trades)`.
 */
export function computeAdvancedAnalytics(trades: Trade[]): AdvancedAnalytics {
  const summary = computeUnifiedTradeSummary(trades);

  let adherentCount = 0;
  let adherentNetPnl = 0;
  let adherentWins = 0;
  let nonAdherentCount = 0;
  let nonAdherentNetPnl = 0;
  let nonAdherentWins = 0;

  const byStrategy = new Map<
    string,
    {
      label: string;
      trades: number;
      wins: number;
      losses: number;
      netPnl: number;
      adherenceSum: number;
    }
  >();
  const byInstrument = new Map<
    string,
    {
      label: string;
      trades: number;
      wins: number;
      losses: number;
      netPnl: number;
      adherenceSum: number;
    }
  >();
  const violatedCounts = new Map<string, ViolatedRuleStat>();

  for (const trade of trades) {
    const pnl = toFiniteNumber(trade.pnl_amount);
    const score = toFiniteNumber(trade.adherence_score);

    if (score === 100) {
      adherentCount += 1;
      adherentNetPnl += pnl;
      if (trade.result === 'Win') adherentWins += 1;
    } else {
      nonAdherentCount += 1;
      nonAdherentNetPnl += pnl;
      if (trade.result === 'Win') nonAdherentWins += 1;
    }

    const stratKey =
      trade.strategy_id ?? `name::${trade.strategy_name_snapshot}`;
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
        if (!isRuleAuditObject(rule)) continue;
        if (!rule.followed && rule.status !== 'na') {
          const cleanLabel =
            typeof rule.label === 'string' ? rule.label.trim() : '';
          if (!cleanLabel) continue;
          const key = `${rule.kind ?? 'rule'}::${cleanLabel}`;
          const existing = violatedCounts.get(key) ?? {
            label: cleanLabel,
            kind: rule.kind,
            count: 0,
          };
          existing.count += 1;
          violatedCounts.set(key, existing);
        }
      }
    }
  }

  const toBreakdownRows = (
    map: Map<
      string,
      {
        label: string;
        trades: number;
        wins: number;
        losses: number;
        netPnl: number;
        adherenceSum: number;
      }
    >
  ): BreakdownPerformanceRow[] =>
    Array.from(map.entries())
      .map(([key, r]) => ({
        key,
        label: r.label,
        trades: r.trades,
        wins: r.wins,
        losses: r.losses,
        winRate: round1((r.wins / r.trades) * 100),
        netPnl: round2(r.netPnl),
        avgAdherence: round1(r.adherenceSum / r.trades),
      }))
      .sort((a, b) => b.netPnl - a.netPnl);

  const adherenceComparison: AdherenceComparison = {
    adherentCount,
    adherentNetPnl: round2(adherentNetPnl),
    adherentWinRate:
      adherentCount > 0 ? round1((adherentWins / adherentCount) * 100) : null,
    adherentAvgPnl:
      adherentCount > 0 ? round2(adherentNetPnl / adherentCount) : null,
    nonAdherentCount,
    nonAdherentNetPnl: round2(nonAdherentNetPnl),
    nonAdherentWinRate:
      nonAdherentCount > 0
        ? round1((nonAdherentWins / nonAdherentCount) * 100)
        : null,
    nonAdherentAvgPnl:
      nonAdherentCount > 0
        ? round2(nonAdherentNetPnl / nonAdherentCount)
        : null,
  };

  return {
    grossProfit: summary.grossProfit,
    grossLoss: summary.grossLoss,
    profitFactor: summary.profitFactor,
    isZeroLossProfit: summary.isZeroLossProfit,
    maxDrawdown: summary.maxDrawdown,
    avgWin: summary.avgWin,
    avgLoss: summary.avgLoss,
    avgRiskReward: summary.avgRiskReward,
    expectancy: summary.expectancy,
    directionPerformance: summary.directionPerformance,
    strategyPerformance: toBreakdownRows(byStrategy),
    instrumentPerformance: toBreakdownRows(byInstrument),
    adherenceComparison,
    mostViolatedRules: Array.from(violatedCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };
}
