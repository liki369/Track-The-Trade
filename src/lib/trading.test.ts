import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  MAX_AVATAR_BYTES,
  applyRuleAuditChange,
  buildLast100DaysData,
  buildPnlChartBuckets,
  buildTradedDaysData,
  buildTradeExportRows,
  buildWeeklyAndMonthlyBuckets,
  checkResultPnlMismatch,
  computeAdherenceScore,
  computeAdvancedAnalytics,
  computePositionPnl,
  computeRiskRewardRatio,
  computeTradeKpis,
  computeUnifiedTradeSummary,
  filterTrades,
  filterTradesByTimeframe,
  formatCurrency,
  formatSignedCurrency,
  getInitials,
  getSafeRedirectPath,
  getTradeExportFilename,
  moveStrategyRule,
  sortTrades,
  sortTradesByDateDesc,
  summarizeDailyPoints,
  toDateKey,
  validateAvatarFile,
} from './trading.ts';
import type { Trade } from '../types/database.ts';

function makeTrade(overrides: Partial<Trade> = {}): Trade {
  return {
    id: 't1',
    user_id: 'u1',
    strategy_id: 's1',
    strategy_name_snapshot: 'London Sweep',
    symbol: 'XAUUSD',
    direction: 'Long',
    entry_price: 2300,
    exit_price: 2320,
    position_size: 1,
    pnl_amount: 200,
    result: 'Win',
    rule_audit: [
      { id: 'r1', label: 'Wait for sweep', followed: true },
      { id: 'r2', label: '1% max risk', followed: true },
    ],
    adherence_score: 100,
    notes: null,
    traded_at: '2026-11-27T10:00:00.000Z',
    ...overrides,
  };
}

describe('computeAdherenceScore', () => {
  it('returns 100 when all rules are followed', () => {
    assert.equal(
      computeAdherenceScore([
        { id: '1', label: 'A', followed: true },
        { id: '2', label: 'B', followed: true },
      ]),
      100
    );
  });

  it('returns 0 when no rules are followed', () => {
    assert.equal(
      computeAdherenceScore([
        { id: '1', label: 'A', followed: false },
        { id: '2', label: 'B', followed: false },
      ]),
      0
    );
  });

  it('computes fractional percentage rounded to 2 decimals', () => {
    assert.equal(
      computeAdherenceScore([
        { id: '1', label: 'A', followed: true },
        { id: '2', label: 'B', followed: true },
        { id: '3', label: 'C', followed: false },
      ]),
      66.67
    );
  });

  it('returns 100 when ruleAudit is empty', () => {
    assert.equal(computeAdherenceScore([]), 100);
  });
});

describe('computeTradeKpis', () => {
  it('handles empty trades array', () => {
    const kpis = computeTradeKpis([]);
    assert.deepEqual(kpis, {
      netPnl: 0,
      totalTrades: 0,
      winCount: 0,
      lossCount: 0,
      breakevenCount: 0,
      winRate: 0,
      avgAdherence: 0,
      disciplinedTradesCount: 0,
      disciplinedWinRate: null,
    });
  });

  it('computes netPnl, winRate, avgAdherence, and disciplinedWinRate accurately', () => {
    const trades: Trade[] = [
      makeTrade({ id: '1', pnl_amount: 500, result: 'Win', adherence_score: 100 }),
      makeTrade({ id: '2', pnl_amount: -200, result: 'Loss', adherence_score: 100 }),
      makeTrade({ id: '3', pnl_amount: -100, result: 'Loss', adherence_score: 50 }),
      makeTrade({ id: '4', pnl_amount: 0, result: 'Breakeven', adherence_score: 50 }),
    ];

    const kpis = computeTradeKpis(trades);
    assert.equal(kpis.netPnl, 200);
    assert.equal(kpis.totalTrades, 4);
    assert.equal(kpis.winCount, 1);
    assert.equal(kpis.lossCount, 2);
    assert.equal(kpis.breakevenCount, 1);
    assert.equal(kpis.winRate, 25);
    assert.equal(kpis.avgAdherence, 75);
    assert.equal(kpis.disciplinedTradesCount, 2);
    assert.equal(kpis.disciplinedWinRate, 50);
  });
});

describe('formatCurrency & formatSignedCurrency', () => {
  it('formats USD and INR', () => {
    assert.equal(formatCurrency(1234.5, 'USD'), '$1,234.50');
    assert.equal(formatCurrency(123450, 'INR'), '₹1,23,450.00');
  });

  it('formats signed positive, negative, and zero', () => {
    assert.equal(formatSignedCurrency(250, 'USD'), '+$250.00');
    assert.equal(formatSignedCurrency(-75.5, 'USD'), '-$75.50');
    assert.equal(formatSignedCurrency(0, 'USD'), '$0.00');
    assert.equal(formatSignedCurrency(-0.001, 'USD'), '$0.00');
    assert.equal(formatSignedCurrency(0.001, 'USD'), '$0.00');
  });
});

describe('validateAvatarFile', () => {
  it('accepts valid jpg, png, webp under 2MB', () => {
    assert.deepEqual(
      validateAvatarFile({ name: 'pic.jpg', type: 'image/jpeg', size: 1024 }),
      { valid: true, ext: 'jpg' }
    );
    assert.deepEqual(
      validateAvatarFile({ name: 'pic.png', type: 'image/png', size: 50000 }),
      { valid: true, ext: 'png' }
    );
    assert.deepEqual(
      validateAvatarFile({ name: 'pic.webp', type: 'image/webp', size: MAX_AVATAR_BYTES }),
      { valid: true, ext: 'webp' }
    );
  });

  it('rejects oversized files', () => {
    const res = validateAvatarFile({
      name: 'huge.png',
      type: 'image/png',
      size: MAX_AVATAR_BYTES + 1,
    });
    assert.equal(res.valid, false);
    assert.match(res.error ?? '', /2MB/);
  });

  it('rejects unsupported file types and empty files', () => {
    assert.equal(
      validateAvatarFile({ name: 'doc.pdf', type: 'application/pdf', size: 100 }).valid,
      false
    );
    assert.equal(
      validateAvatarFile({ name: 'empty.png', type: 'image/png', size: 0 }).valid,
      false
    );
    assert.equal(
      validateAvatarFile({ name: 'png', type: '', size: 100 }).valid,
      false
    );
  });
});

describe('filterTrades', () => {
  const trades: Trade[] = [
    makeTrade({ id: '1', result: 'Win', strategy_id: 's1', adherence_score: 100 }),
    makeTrade({ id: '2', result: 'Loss', strategy_id: 's1', adherence_score: 50 }),
    makeTrade({ id: '3', result: 'Breakeven', strategy_id: 's2', adherence_score: 100 }),
  ];

  it('filters by result, strategy, and discipline status', () => {
    assert.equal(
      filterTrades(trades, { result: 'ALL', strategyId: 'ALL', discipline: 'ALL' }).length,
      3
    );
    assert.equal(
      filterTrades(trades, { result: 'Win', strategyId: 'ALL', discipline: 'ALL' }).length,
      1
    );
    assert.equal(
      filterTrades(trades, { result: 'ALL', strategyId: 's1', discipline: 'BROKEN' }).length,
      1
    );
    assert.equal(
      filterTrades(trades, { result: 'ALL', strategyId: 'ALL', discipline: 'FOLLOWED' }).length,
      2
    );
  });
});

describe('moveStrategyRule & getInitials', () => {
  it('reorders rules safely within bounds', () => {
    const rules = [
      { id: '1', label: 'First' },
      { id: '2', label: 'Second' },
      { id: '3', label: 'Third' },
    ];
    assert.deepEqual(
      moveStrategyRule(rules, 0, 'down').map((r) => r.id),
      ['2', '1', '3']
    );
    assert.deepEqual(
      moveStrategyRule(rules, 0, 'up').map((r) => r.id),
      ['1', '2', '3']
    );
    assert.deepEqual(
      moveStrategyRule(rules, 2, 'up').map((r) => r.id),
      ['1', '3', '2']
    );
  });

  it('computes initials from displayName or email', () => {
    assert.equal(getInitials('Alex Mercer', null), 'AM');
    assert.equal(getInitials('Alex', null), 'AL');
    assert.equal(getInitials(null, 'trader@example.com'), 'TR');
  });
});

describe('sortTradesByDateDesc & getSafeRedirectPath', () => {
  it('sorts trades newest first without mutating input', () => {
    const t1 = makeTrade({ id: 'old', traded_at: '2026-11-20T10:00:00.000Z' });
    const t2 = makeTrade({ id: 'new', traded_at: '2026-11-27T10:00:00.000Z' });
    const input = [t1, t2];
    const sorted = sortTradesByDateDesc(input);
    assert.deepEqual(
      sorted.map((t) => t.id),
      ['new', 'old']
    );
    assert.deepEqual(
      input.map((t) => t.id),
      ['old', 'new']
    );
  });

  it('validates safe relative redirect paths', () => {
    assert.equal(getSafeRedirectPath('/strategies'), '/strategies');
    assert.equal(getSafeRedirectPath('/trades?filter=Win'), '/trades?filter=Win');
    assert.equal(getSafeRedirectPath('https://evil.com'), '/dashboard');
    assert.equal(getSafeRedirectPath('//evil.com'), '/dashboard');
    assert.equal(getSafeRedirectPath(null), '/dashboard');
  });
});

describe('buildPnlChartBuckets & buildLast100DaysData', () => {
  const refDate = new Date('2026-11-28T16:00:00.000Z');
  const trades: Trade[] = [
    makeTrade({
      id: 'd1',
      direction: 'Long',
      pnl_amount: 210,
      traded_at: '2026-11-28T09:30:00.000Z',
    }),
    makeTrade({
      id: 'd2',
      direction: 'Short',
      pnl_amount: -70,
      traded_at: '2026-11-28T14:15:00.000Z',
    }),
    makeTrade({
      id: 'w1',
      direction: 'Long',
      pnl_amount: 400,
      traded_at: '2026-11-26T10:00:00.000Z',
    }),
    makeTrade({
      id: 'm1',
      direction: 'Short',
      pnl_amount: -120,
      traded_at: '2026-11-05T10:00:00.000Z',
    }),
  ];

  it('builds 24 hourly buckets for day, 7 for week, and 30 for month', () => {
    const dayPoints = buildPnlChartBuckets(trades, 'day', refDate);
    assert.equal(dayPoints.length, 24);
    assert.equal(dayPoints[9].netPnl, 210);
    assert.equal(dayPoints[14].netPnl, -70);
    assert.equal(dayPoints[23].cumulativePnl, 140);

    const weekPoints = buildPnlChartBuckets(trades, 'week', refDate);
    assert.equal(weekPoints.length, 7);
    assert.equal(weekPoints[6].netPnl, 140);
    assert.equal(weekPoints[6].cumulativePnl, 540);

    const monthPoints = buildPnlChartBuckets(trades, 'month', refDate);
    assert.equal(monthPoints.length, 30);
    assert.equal(monthPoints[29].cumulativePnl, 420);
  });

  it('builds 100 daily buckets with profit/loss/none status', () => {
    const days = buildLast100DaysData(trades, refDate);
    assert.equal(days.length, 100);
    const today = days[99];
    assert.equal(today.key, '2026-11-28');
    assert.equal(today.netPnl, 140);
    assert.equal(today.status, 'profit');

    const nov05 = days.find((d) => d.key === '2026-11-05');
    assert.ok(nov05);
    assert.equal(nov05.netPnl, -120);
    assert.equal(nov05.status, 'loss');

    const emptyDay = days[0];
    assert.equal(emptyDay.tradeCount, 0);
    assert.equal(emptyDay.status, 'none');
  });

  it('skips non-traded days in buildTradedDaysData and preserves cumulative P&L', () => {
    const tradedDays = buildTradedDaysData(trades, 100);
    // 2026-11-05 (-120), 2026-11-26 (+400), 2026-11-28 (+140) -> 3 traded days only
    assert.equal(tradedDays.length, 3);
    assert.deepEqual(
      tradedDays.map((d) => d.key),
      ['2026-11-05', '2026-11-26', '2026-11-28']
    );
    assert.deepEqual(
      tradedDays.map((d) => d.cumulativePnl),
      [-120, 280, 420]
    );
    assert.ok(tradedDays.every((d) => d.status !== 'none'));
  });

  it('filters by trade direction when provided', () => {
    assert.equal(
      filterTrades(trades, {
        result: 'ALL',
        strategyId: 'ALL',
        discipline: 'ALL',
        direction: 'Long',
      }).length,
      2
    );
    assert.equal(
      filterTrades(trades, {
        result: 'ALL',
        strategyId: 'ALL',
        discipline: 'ALL',
        direction: 'Short',
      }).length,
      2
    );
  });
});

describe('buildTradeExportRows & getTradeExportFilename', () => {
  it('formats filename as TrackTheTrade_History_YYYY-MM-DD.xlsx', () => {
    const filename = getTradeExportFilename(new Date(2026, 11, 3));
    assert.equal(filename, 'TrackTheTrade_History_2026-12-03.xlsx');
  });

  it('handles empty trades array', () => {
    assert.deepEqual(buildTradeExportRows([], 'USD'), []);
  });

  it('maps trade fields, checklist details, and notes into clean Excel rows and writes valid xlsx', () => {
    const trades: Trade[] = [
      makeTrade({
        id: 'exp-1',
        traded_at: '2026-12-01T14:30:00.000Z',
        symbol: 'EURUSD',
        strategy_name_snapshot: 'NY Open Sweep',
        direction: 'Short',
        result: 'Win',
        entry_price: 1.085,
        exit_price: 1.08,
        position_size: 2,
        pnl_amount: 100,
        adherence_score: 50,
        rule_audit: [
          { id: 'r1', label: 'Wait for sweep', followed: true },
          { id: 'r2', label: 'Hard stop placed', followed: false },
        ],
        notes: 'Clean execution on NY open.',
      }),
      makeTrade({
        id: 'exp-2',
        notes: null,
        rule_audit: [],
      }),
    ];

    const rows = buildTradeExportRows(trades, 'USD');
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], {
      Date: '2026-12-01',
      Symbol: 'EURUSD',
      Strategy: 'NY Open Sweep',
      Side: 'Short',
      Result: 'Win',
      'Entry Price': 1.085,
      'Exit Price': 1.08,
      'Position Size': 2,
      'P&L (USD)': 100,
      'Adherence (%)': 50,
      'Checklist Details': '[PASS] Wait for sweep; [VIOLATED] Hard stop placed',
      Notes: 'Clean execution on NY open.',
    });
    assert.equal(rows[1].Notes, '');
    assert.equal(rows[1]['Checklist Details'], '');

    // Verify SheetJS generates a readable .xlsx workbook buffer
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Trade History');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    assert.ok(buf.length > 0);
    const parsedWb = XLSX.read(buf, { type: 'buffer' });
    assert.deepEqual(parsedWb.SheetNames, ['Trade History']);
    const parsedRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      parsedWb.Sheets['Trade History']
    );
    assert.equal(parsedRows.length, 2);
    assert.equal(parsedRows[0].Symbol, 'EURUSD');
    assert.equal(parsedRows[0]['P&L (USD)'], 100);
  });

  it('coerces non-finite numeric fields to 0 and supports INR currency column', () => {
    const trade = makeTrade({
      id: 'exp-nan',
      entry_price: Number.NaN,
      exit_price: undefined as unknown as number,
      position_size: Number.POSITIVE_INFINITY,
      pnl_amount: -250,
      adherence_score: 75,
    });
    const rows = buildTradeExportRows([trade], 'INR');
    assert.equal(rows[0]['Entry Price'], 0);
    assert.equal(rows[0]['Exit Price'], 0);
    assert.equal(rows[0]['Position Size'], 0);
    assert.equal(rows[0]['P&L (INR)'], -250);
    assert.equal(rows[0]['Adherence (%)'], 75);
  });
});

describe('computeAdherenceScore & applyRuleAuditChange (optional & linked sub-rules)', () => {
  it('excludes optional rules (required === false) from adherence score while keeping required and legacy rules', () => {
    const score = computeAdherenceScore([
      { id: 'r1', label: 'Main Trend Check', followed: true, status: 'followed', required: true },
      { id: 'r2', label: 'Zone Check', followed: false, status: 'violated', required: true },
      { id: 'opt1', label: 'Optional Bonus Confirmation', followed: false, status: 'violated', required: false },
      { id: 'leg1', label: 'Legacy Rule', followed: true },
    ]);
    // 2 of 3 non-optional rules followed => 66.67%
    assert.equal(score, 66.67);
  });

  it('auto-checks linked parent main rule when one optional sub-rule is checked', () => {
    const initial = [
      {
        id: 'main-1',
        label: 'Alignment check of trends',
        followed: false,
        status: 'violated' as const,
        required: true,
        parentId: null,
        subOperator: 'OR' as const,
      },
      {
        id: 'sub-1',
        label: 'UP trend in All time frame',
        followed: false,
        status: 'violated' as const,
        required: false,
        parentId: 'main-1',
      },
      {
        id: 'sub-2',
        label: 'Down trend in All time frame',
        followed: false,
        status: 'violated' as const,
        required: false,
        parentId: 'main-1',
      },
    ];

    const updated = applyRuleAuditChange(initial, 'sub-1', 'followed');
    const parent = updated.find((r) => r.id === 'main-1');
    const sub1 = updated.find((r) => r.id === 'sub-1');
    assert.equal(sub1?.followed, true);
    assert.equal(parent?.followed, true);
    assert.equal(parent?.status, 'followed');
    assert.equal(computeAdherenceScore(updated), 100);
  });

  it('auto-checks parent main rule in AND mode once all required sub-rules are followed', () => {
    const initial = [
      {
        id: 'main-2',
        label: 'Trend Check',
        followed: false,
        status: 'violated' as const,
        required: true,
        parentId: null,
        subOperator: 'AND' as const,
      },
      {
        id: 'sub-a',
        label: 'Check trend in 1hr',
        followed: false,
        status: 'violated' as const,
        required: true,
        parentId: 'main-2',
      },
      {
        id: 'sub-b',
        label: 'Check trend in 15min',
        followed: false,
        status: 'violated' as const,
        required: true,
        parentId: 'main-2',
      },
    ];

    const afterOne = applyRuleAuditChange(initial, 'sub-a', 'followed');
    assert.equal(afterOne.find((r) => r.id === 'main-2')?.followed, false);

    const afterTwo = applyRuleAuditChange(afterOne, 'sub-b', 'followed');
    assert.equal(afterTwo.find((r) => r.id === 'main-2')?.followed, true);
    assert.equal(computeAdherenceScore(afterTwo), 100);
  });
});

describe('computePositionPnl & checkResultPnlMismatch', () => {
  it('computes Long and Short gross P&L, fees, net P&L, and inferred result', () => {
    const longWin = computePositionPnl({
      direction: 'Long',
      entryPrice: 100,
      exitPrice: 112.5,
      positionSize: 4,
      fees: 5,
    });
    assert.deepEqual(longWin, {
      grossPnl: 50,
      fees: 5,
      netPnl: 45,
      inferredResult: 'Win',
    });

    const shortWin = computePositionPnl({
      direction: 'Short',
      entryPrice: 200,
      exitPrice: 185,
      positionSize: 2,
      fees: 4,
    });
    assert.deepEqual(shortWin, {
      grossPnl: 30,
      fees: 4,
      netPnl: 26,
      inferredResult: 'Win',
    });

    const longLoss = computePositionPnl({
      direction: 'Long',
      entryPrice: 100,
      exitPrice: 95,
      positionSize: 3,
      fees: 2.5,
    });
    assert.deepEqual(longLoss, {
      grossPnl: -15,
      fees: 2.5,
      netPnl: -17.5,
      inferredResult: 'Loss',
    });

    const shortLoss = computePositionPnl({
      direction: 'Short',
      entryPrice: 100,
      exitPrice: 108,
      positionSize: 2,
      fees: 0,
    });
    assert.deepEqual(shortLoss, {
      grossPnl: -16,
      fees: 0,
      netPnl: -16,
      inferredResult: 'Loss',
    });

    const feeBreakeven = computePositionPnl({
      direction: 'Long',
      entryPrice: 100,
      exitPrice: 101,
      positionSize: 5,
      fees: 5,
    });
    assert.deepEqual(feeBreakeven, {
      grossPnl: 5,
      fees: 5,
      netPnl: 0,
      inferredResult: 'Breakeven',
    });
  });

  it('safely handles negative/non-finite fees and invalid position sizes', () => {
    const negFee = computePositionPnl({
      direction: 'Long',
      entryPrice: 50,
      exitPrice: 60,
      positionSize: 2,
      fees: -10,
    });
    assert.equal(negFee.fees, 0);
    assert.equal(negFee.netPnl, 20);

    const badSize = computePositionPnl({
      direction: 'Long',
      entryPrice: 50,
      exitPrice: 60,
      positionSize: 0,
      fees: 5,
    });
    assert.deepEqual(badSize, {
      grossPnl: 0,
      fees: 0,
      netPnl: 0,
      inferredResult: 'Breakeven',
    });

    const nanPrice = computePositionPnl({
      direction: 'Short',
      entryPrice: Number.NaN,
      exitPrice: 60,
      positionSize: 2,
    });
    assert.deepEqual(nanPrice, {
      grossPnl: 0,
      fees: 0,
      netPnl: 0,
      inferredResult: 'Breakeven',
    });
  });

  it('detects result vs P&L mismatches', () => {
    assert.equal(checkResultPnlMismatch('Win', 100), null);
    assert.equal(checkResultPnlMismatch('Loss', -50), null);
    assert.equal(checkResultPnlMismatch('Breakeven', 0), null);
    assert.ok(checkResultPnlMismatch('Win', 0));
    assert.ok(checkResultPnlMismatch('Win', -10));
    assert.ok(checkResultPnlMismatch('Loss', 0));
    assert.ok(checkResultPnlMismatch('Loss', 25));
    assert.ok(checkResultPnlMismatch('Breakeven', 1));
    assert.ok(checkResultPnlMismatch('Win', Number.NaN));
  });
});

describe('computeRiskRewardRatio', () => {
  it('computes planned and realized R:R for Long and Short trades', () => {
    const longRR = computeRiskRewardRatio({
      direction: 'Long',
      entryPrice: 100,
      exitPrice: 110,
      stopLoss: 95,
      takeProfit: 115,
    });
    assert.deepEqual(longRR, { plannedRR: 3, realizedRR: 2 });

    const shortRR = computeRiskRewardRatio({
      direction: 'Short',
      entryPrice: 200,
      exitPrice: 185,
      stopLoss: 210,
      takeProfit: 180,
    });
    assert.deepEqual(shortRR, { plannedRR: 2, realizedRR: 1.5 });

    const stoppedShort = computeRiskRewardRatio({
      direction: 'Short',
      entryPrice: 200,
      exitPrice: 210,
      stopLoss: 210,
    });
    assert.deepEqual(stoppedShort, { plannedRR: null, realizedRR: -1 });
  });

  it('returns null safely when stop-loss is missing, zero distance, or wrong side', () => {
    assert.deepEqual(
      computeRiskRewardRatio({
        direction: 'Long',
        entryPrice: 100,
        exitPrice: 110,
        stopLoss: null,
        takeProfit: 120,
      }),
      { plannedRR: null, realizedRR: null }
    );
    assert.deepEqual(
      computeRiskRewardRatio({
        direction: 'Long',
        entryPrice: 100,
        exitPrice: 110,
        stopLoss: 100,
      }),
      { plannedRR: null, realizedRR: null }
    );
    assert.deepEqual(
      computeRiskRewardRatio({
        direction: 'Short',
        entryPrice: 100,
        exitPrice: 90,
        stopLoss: 95,
      }),
      { plannedRR: null, realizedRR: null }
    );
  });
});

describe('computeUnifiedTradeSummary & computeAdvancedAnalytics', () => {
  it('handles zero-loss profitable trades (isZeroLossProfit: true, profitFactor: null)', () => {
    const trades = [
      makeTrade({ id: 'w1', pnl_amount: 300, result: 'Win', direction: 'Long' }),
      makeTrade({ id: 'be', pnl_amount: 0, result: 'Breakeven', direction: 'Short' }),
    ];
    const summary = computeUnifiedTradeSummary(trades);
    assert.equal(summary.grossProfit, 300);
    assert.equal(summary.grossLoss, 0);
    assert.equal(summary.profitFactor, null);
    assert.equal(summary.isZeroLossProfit, true);
    assert.equal(summary.avgWin, 300);
    assert.equal(summary.avgLoss, null);
    assert.equal(summary.avgRiskReward, null);
    assert.equal(summary.expectancy, 150);
  });

  it('handles all-loss trades (profitFactor: 0, isZeroLossProfit: false)', () => {
    const trades = [
      makeTrade({ id: 'l1', pnl_amount: -120, result: 'Loss', direction: 'Long' }),
      makeTrade({ id: 'l2', pnl_amount: -80, result: 'Loss', direction: 'Short' }),
    ];
    const summary = computeUnifiedTradeSummary(trades);
    assert.equal(summary.grossProfit, 0);
    assert.equal(summary.grossLoss, 200);
    assert.equal(summary.profitFactor, 0);
    assert.equal(summary.isZeroLossProfit, false);
    assert.equal(summary.maxDrawdown, 200);
    assert.equal(summary.avgWin, null);
    assert.equal(summary.avgLoss, 100);
  });

  it('sorts out-of-order timestamps chronologically before computing maxDrawdown', () => {
    // Chronological sequence: +500 (peak 500), -300 (eq 200, dd 300), -100 (eq 100, dd 400), +600 (eq 700, peak 700)
    const unsortedTrades = [
      makeTrade({ id: 't4', pnl_amount: 600, result: 'Win', traded_at: '2026-10-04T10:00:00.000Z' }),
      makeTrade({ id: 't2', pnl_amount: -300, result: 'Loss', traded_at: '2026-10-02T10:00:00.000Z' }),
      makeTrade({ id: 't1', pnl_amount: 500, result: 'Win', traded_at: '2026-10-01T10:00:00.000Z' }),
      makeTrade({ id: 't3', pnl_amount: -100, result: 'Loss', traded_at: '2026-10-03T10:00:00.000Z' }),
    ];
    const summary = computeUnifiedTradeSummary(unsortedTrades);
    assert.equal(summary.maxDrawdown, 400);
    assert.equal(summary.grossProfit, 1100);
    assert.equal(summary.grossLoss, 400);
    assert.equal(summary.profitFactor, 2.75);
    assert.equal(summary.avgWin, 550);
    assert.equal(summary.avgLoss, 200);
    assert.equal(summary.avgRiskReward, 2.75);
  });

  it('coerces missing, NaN, and Infinity values safely', () => {
    const dirtyTrades = [
      makeTrade({
        id: 'bad1',
        pnl_amount: Number.NaN,
        adherence_score: Number.POSITIVE_INFINITY,
        result: 'Breakeven',
      }),
      makeTrade({
        id: 'good1',
        pnl_amount: 200,
        adherence_score: 100,
        result: 'Win',
      }),
    ];
    const summary = computeUnifiedTradeSummary(dirtyTrades);
    assert.equal(summary.netPnl, 200);
    assert.equal(summary.avgAdherence, 50);
    assert.equal(summary.grossProfit, 200);
    assert.equal(summary.grossLoss, 0);
  });

  it('computes directionPerformance and maintains parity across Dashboard, Journal, and Analytics consumers', () => {
    const trades = [
      makeTrade({
        id: 'p1',
        symbol: 'XAUUSD',
        direction: 'Long',
        pnl_amount: 400,
        result: 'Win',
        adherence_score: 100,
        rule_audit: [{ id: 'r1', label: 'Wait', followed: true, status: 'followed', kind: 'if' }],
        traded_at: '2026-11-01T10:00:00.000Z',
      }),
      makeTrade({
        id: 'p2',
        symbol: 'EURUSD',
        direction: 'Short',
        pnl_amount: -150,
        result: 'Loss',
        adherence_score: 0,
        rule_audit: [{ id: 'r2', label: 'Stop placed', followed: false, status: 'violated', kind: 'risk' }],
        traded_at: '2026-11-02T10:00:00.000Z',
      }),
      makeTrade({
        id: 'p3',
        symbol: 'XAUUSD',
        direction: 'Short',
        pnl_amount: 100,
        result: 'Win',
        adherence_score: 100,
        rule_audit: [{ id: 'r3', label: 'Optional note', followed: false, status: 'na', kind: 'note' }],
        traded_at: '2026-11-03T10:00:00.000Z',
      }),
    ];

    const dashboardSummary = computeUnifiedTradeSummary(trades);
    const journalSummary = computeUnifiedTradeSummary(trades);
    const analytics = computeAdvancedAnalytics(trades);

    // Cross-page parity
    assert.deepEqual(dashboardSummary, journalSummary);
    assert.equal(analytics.grossProfit, dashboardSummary.grossProfit);
    assert.equal(analytics.grossLoss, dashboardSummary.grossLoss);
    assert.equal(analytics.profitFactor, dashboardSummary.profitFactor);
    assert.equal(analytics.isZeroLossProfit, dashboardSummary.isZeroLossProfit);
    assert.equal(analytics.maxDrawdown, dashboardSummary.maxDrawdown);
    assert.equal(analytics.avgWin, dashboardSummary.avgWin);
    assert.equal(analytics.avgLoss, dashboardSummary.avgLoss);
    assert.equal(analytics.avgRiskReward, dashboardSummary.avgRiskReward);
    assert.equal(analytics.expectancy, dashboardSummary.expectancy);
    assert.deepEqual(analytics.directionPerformance, dashboardSummary.directionPerformance);

    // Direction breakdown check
    assert.equal(dashboardSummary.directionPerformance.long.trades, 1);
    assert.equal(dashboardSummary.directionPerformance.long.netPnl, 400);
    assert.equal(dashboardSummary.directionPerformance.long.winRate, 100);
    assert.equal(dashboardSummary.directionPerformance.short.trades, 2);
    assert.equal(dashboardSummary.directionPerformance.short.netPnl, -50);
    assert.equal(dashboardSummary.directionPerformance.short.winRate, 50);

    // Violated rule carries kind
    assert.equal(analytics.mostViolatedRules.length, 1);
    assert.equal(analytics.mostViolatedRules[0].kind, 'risk');
  });
});

describe('extended filterTrades, sortTrades, timeframe & analytics buckets', () => {
  const sampleTrades: Trade[] = [
    makeTrade({
      id: 'a',
      symbol: 'XAUUSD',
      strategy_name_snapshot: 'Alpha',
      direction: 'Long',
      result: 'Win',
      pnl_amount: 300,
      adherence_score: 100,
      traded_at: '2026-11-01T12:00:00.000Z',
    }),
    makeTrade({
      id: 'b',
      symbol: 'EURUSD',
      strategy_name_snapshot: 'Beta',
      direction: 'Short',
      result: 'Loss',
      pnl_amount: -120,
      adherence_score: 50,
      traded_at: '2026-11-10T12:00:00.000Z',
    }),
    makeTrade({
      id: 'c',
      symbol: 'BTCUSD',
      strategy_name_snapshot: 'Gamma',
      direction: 'Long',
      result: 'Breakeven',
      pnl_amount: 0,
      adherence_score: 100,
      traded_at: '2026-11-15T12:00:00.000Z',
    }),
  ];

  it('filters by symbol and inclusive startDate/endDate range', () => {
    const bySymbol = filterTrades(sampleTrades, {
      result: 'ALL',
      strategyId: 'ALL',
      discipline: 'ALL',
      symbol: 'eurusd',
    });
    assert.deepEqual(bySymbol.map((t) => t.id), ['b']);

    const byDateRange = filterTrades(sampleTrades, {
      result: 'ALL',
      strategyId: 'ALL',
      discipline: 'ALL',
      startDate: '2026-11-05',
      endDate: '2026-11-15',
      timezone: 'utc',
    });
    assert.deepEqual(byDateRange.map((t) => t.id), ['b', 'c']);
  });

  it('filters by timeframe window and sorts trades without mutating input', () => {
    const ref = new Date('2026-11-16T12:00:00.000Z');
    const weekTrades = filterTradesByTimeframe(sampleTrades, 'week', ref, 'utc');
    assert.deepEqual(weekTrades.map((t) => t.id), ['b', 'c']);

    const byPnlDesc = sortTrades(sampleTrades, 'pnl_amount', 'desc');
    assert.deepEqual(byPnlDesc.map((t) => t.id), ['a', 'c', 'b']);

    const bySymbolAsc = sortTrades(sampleTrades, 'symbol', 'asc');
    assert.deepEqual(bySymbolAsc.map((t) => t.id), ['c', 'b', 'a']);
    // Original array unmutated
    assert.deepEqual(sampleTrades.map((t) => t.id), ['a', 'b', 'c']);
  });

  it('builds weekly and monthly buckets and summarizes daily points', () => {
    const weekly = buildWeeklyAndMonthlyBuckets(sampleTrades, 'weekly', 'utc');
    // 2026-11-01 (Sun -> wk 2026-10-26), 2026-11-10 (Tue) & 2026-11-15 (Sun) -> wk 2026-11-09
    assert.equal(weekly.length, 2);
    assert.equal(weekly[0].netPnl, 300);
    assert.equal(weekly[1].netPnl, -120);
    assert.equal(weekly[1].cumulativePnl, 180);

    const monthly = buildWeeklyAndMonthlyBuckets(sampleTrades, 'monthly', 'utc');
    assert.equal(monthly.length, 1);
    assert.equal(monthly[0].netPnl, 180);

    const daily = buildTradedDaysData(sampleTrades, 100, 'utc');
    assert.deepEqual(summarizeDailyPoints(daily), {
      profitDays: 1,
      lossDays: 1,
      breakevenDays: 1,
    });
    assert.equal(toDateKey(new Date('2026-11-15T23:59:00.000Z'), 'utc'), '2026-11-15');
  });
});

describe('Gate 2 security & edge-case regressions', () => {
  it('getSafeRedirectPath blocks backslash, control-char, protocol-relative, and encoded slash tricks while allowing safe paths', () => {
    assert.equal(getSafeRedirectPath('/dashboard?tab=1'), '/dashboard?tab=1');
    assert.equal(getSafeRedirectPath('/trades?symbol=XAUUSD&page=2'), '/trades?symbol=XAUUSD&page=2');
    assert.equal(getSafeRedirectPath('/\\evil.com'), '/dashboard');
    assert.equal(getSafeRedirectPath('/\tevil.com'), '/dashboard');
    assert.equal(getSafeRedirectPath('//evil.com'), '/dashboard');
    assert.equal(getSafeRedirectPath('/%2f/evil.com'), '/dashboard');
    assert.equal(getSafeRedirectPath('/%5cevil.com'), '/dashboard');
  });

  it('guards computeAdherenceScore, applyRuleAuditChange, computeAdvancedAnalytics, and buildTradeExportRows against null/malformed rule_audit items', () => {
    const dirtyAudit = [
      null,
      undefined,
      'corrupt-string',
      { id: 'r1', label: 'Wait for setup', followed: true, status: 'followed' },
      { id: 'r2', label: 'Respect stop', followed: false, status: 'violated' },
    ] as unknown as Trade['rule_audit'];

    assert.equal(computeAdherenceScore(dirtyAudit), 50);

    const updatedAudit = applyRuleAuditChange(dirtyAudit, 'r2', 'followed');
    assert.equal(updatedAudit.length, 2);
    assert.equal(computeAdherenceScore(updatedAudit), 100);

    const dirtyTrade = makeTrade({
      id: 'dirty-audit-trade',
      rule_audit: dirtyAudit,
      adherence_score: 50,
    });

    const analytics = computeAdvancedAnalytics([dirtyTrade]);
    assert.equal(analytics.mostViolatedRules.length, 1);
    assert.equal(analytics.mostViolatedRules[0].label, 'Respect stop');

    const exportRows = buildTradeExportRows([dirtyTrade], 'USD');
    assert.equal(
      exportRows[0]['Checklist Details'],
      '[PASS] Wait for setup; [VIOLATED] Respect stop'
    );
  });

  it('normalizes -0 to $0.00 in formatCurrency', () => {
    assert.equal(formatCurrency(-0, 'USD'), '$0.00');
    assert.equal(formatCurrency(-0, 'INR'), '₹0.00');
  });

  it('computes deterministic maxDrawdown when trades share identical traded_at timestamps', () => {
    const sameTime = '2026-11-20T10:00:00.000Z';
    const orderA = [
      makeTrade({
        id: 't-b',
        pnl_amount: -300,
        result: 'Loss',
        traded_at: sameTime,
        created_at: '2026-11-20T10:02:00.000Z',
      }),
      makeTrade({
        id: 't-a',
        pnl_amount: 500,
        result: 'Win',
        traded_at: sameTime,
        created_at: '2026-11-20T10:01:00.000Z',
      }),
    ];
    const orderB = [orderA[1], orderA[0]];

    const summaryA = computeUnifiedTradeSummary(orderA);
    const summaryB = computeUnifiedTradeSummary(orderB);
    // t-a (+500, peak 500) then t-b (-300, eq 200, dd 300) regardless of input order
    assert.equal(summaryA.maxDrawdown, 300);
    assert.equal(summaryB.maxDrawdown, 300);

    // Identical created_at ties fall back deterministically to id.localeCompare
    const sameCreated = [
      makeTrade({ id: 'z', pnl_amount: 400, result: 'Win', traded_at: sameTime, created_at: sameTime }),
      makeTrade({ id: 'a', pnl_amount: -200, result: 'Loss', traded_at: sameTime, created_at: sameTime }),
    ];
    assert.equal(
      computeUnifiedTradeSummary(sameCreated).maxDrawdown,
      computeUnifiedTradeSummary([sameCreated[1], sameCreated[0]]).maxDrawdown
    );
    assert.equal(computeUnifiedTradeSummary(sameCreated).maxDrawdown, 200);
  });

  it('handles mixed required and optional siblings cleanly in AND mode', () => {
    const mixedAudit = [
      {
        id: 'parent',
        label: 'Entry Confirmation',
        followed: false,
        status: 'violated' as const,
        required: true,
        parentId: null,
        subOperator: 'AND' as const,
      },
      {
        id: 'req-1',
        label: 'Required Candle Close',
        followed: false,
        status: 'violated' as const,
        required: true,
        parentId: 'parent',
      },
      {
        id: 'opt-1',
        label: 'Optional Volume Spike',
        followed: false,
        status: 'violated' as const,
        required: false,
        parentId: 'parent',
      },
    ];

    // Checking only the optional sibling must NOT auto-check parent while req-1 is violated
    const afterOpt = applyRuleAuditChange(mixedAudit, 'opt-1', 'followed');
    assert.equal(afterOpt.find((r) => r.id === 'parent')?.followed, false);
    assert.equal(afterOpt.find((r) => r.id === 'parent')?.status, 'violated');

    // Checking req-1 now satisfies all required siblings -> parent becomes followed
    const afterReq = applyRuleAuditChange(afterOpt, 'req-1', 'followed');
    assert.equal(afterReq.find((r) => r.id === 'parent')?.followed, true);
    assert.equal(afterReq.find((r) => r.id === 'parent')?.status, 'followed');

    // Reverting req-1 even while opt-1 is followed must revert parent to violated
    const afterRevertReq = applyRuleAuditChange(afterReq, 'req-1', 'violated');
    assert.equal(afterRevertReq.find((r) => r.id === 'parent')?.followed, false);
    assert.equal(afterRevertReq.find((r) => r.id === 'parent')?.status, 'violated');
  });

  it('sanitizes formula-injection prefixes in buildTradeExportRows text cells', () => {
    const formulaTrade = makeTrade({
      id: 'formula-1',
      symbol: '=CMD("calc")',
      strategy_name_snapshot: '+SUM(A1:A2)',
      notes: '@HYPERLINK("http://evil")',
      rule_audit: [
        { id: 'r1', label: 'Wait', followed: true, status: 'followed' },
      ],
    });
    const rows = buildTradeExportRows([formulaTrade], 'USD');
    assert.equal(rows[0].Symbol, '\'=CMD("calc")');
    assert.equal(rows[0].Strategy, '\'+SUM(A1:A2)');
    assert.equal(rows[0].Notes, '\'@HYPERLINK("http://evil")');
    assert.equal(rows[0]['Checklist Details'], '[PASS] Wait');

    const tabTrade = makeTrade({
      id: 'formula-2',
      symbol: '-1+1',
      strategy_name_snapshot: '\tEVIL',
      notes: '\rCR',
    });
    const rows2 = buildTradeExportRows([tabTrade], 'USD');
    assert.equal(rows2[0].Symbol, '\'-1+1');
    assert.equal(rows2[0].Strategy, '\'\tEVIL');
    assert.equal(rows2[0].Notes, '\'\rCR');
  });
});
