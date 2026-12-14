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
  computeAdherenceScore,
  computeTradeKpis,
  filterTrades,
  formatCurrency,
  formatSignedCurrency,
  getInitials,
  getSafeRedirectPath,
  getTradeExportFilename,
  moveStrategyRule,
  sortTradesByDateDesc,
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
