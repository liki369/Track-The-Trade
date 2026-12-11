import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  convertLegacyToV2,
  createEmptyStrategyV2,
  getStrategySummary,
  moveItemInList,
  parseStrategyRules,
  serializeStrategyV2,
  toChecklistRules,
} from './strategyAdapter.ts';
import {
  computeAdherenceScore,
  computeAdvancedAnalytics,
  filterTrades,
} from './trading.ts';
import type { Strategy, StrategyRule, Trade } from '../types/journal.ts';

describe('strategyAdapter — legacy compatibility & V2 serialization', () => {
  it('parses legacy StrategyRule[] without losing IDs or flow nodes', () => {
    const legacyRules: StrategyRule[] = [
      { id: 'n1', label: 'Wait for 1H zone', kind: 'if', x: 100, y: 40, parentId: null, branch: null },
      { id: 'n2', label: 'Enter on 15m close', kind: 'then', x: 100, y: 200, parentId: 'n1', branch: 'then' },
      { id: 'n3', label: 'Context note', kind: 'note', x: 300, y: 40, parentId: null, branch: null },
    ];

    const parsed = parseStrategyRules(legacyRules, true);
    assert.equal(parsed.isLegacy, true);
    assert.equal(parsed.hasUnparsedLegacy, false);
    assert.equal(parsed.legacyFlowNodes.length, 3);

    const checklist = toChecklistRules(legacyRules);
    assert.equal(checklist.length, 2);
    assert.equal(checklist[0].id, 'n1');
    assert.equal(checklist[1].id, 'n2');
  });

  it('preserves unparseable legacy JSON in legacyUnparsedRules without fabricating rules', () => {
    const weirdRules = [
      { id: 'ok-1', label: 'Valid rule', kind: 'if' },
      { unexpected: 'raw-object', count: 42 },
    ];

    const parsed = parseStrategyRules(weirdRules, true);
    assert.equal(parsed.isLegacy, true);
    assert.equal(parsed.hasUnparsedLegacy, true);
    assert.equal(parsed.legacyUnparsedRules.length, 1);
    assert.deepEqual(parsed.legacyUnparsedRules[0], { unexpected: 'raw-object', count: 42 });
  });

  it('handles StrategyDocumentV2 with nested AND/OR condition groups and risk fields', () => {
    const doc = createEmptyStrategyV2('simple', 'active');
    doc.meta.instrument = 'XAUUSD';
    doc.meta.session = 'New York';
    doc.meta.higherTimeframe = '1H';
    doc.meta.entryTimeframe = '15m';

    doc.marketConditions.items.push({
      id: 'm1',
      label: 'HTF trend bullish',
      category: 'market_condition',
      conditionType: 'preset',
      required: true,
      order: 0,
    });
    doc.marketConditions.groups.push({
      id: 'g1',
      operator: 'OR',
      label: 'Confirmation',
      items: [
        {
          id: 'm2',
          label: 'Liquidity sweep',
          category: 'market_condition',
          conditionType: 'custom',
          required: true,
          order: 0,
        },
      ],
      groups: [],
    });
    doc.entryConditions.items.push({
      id: 'e1',
      label: '15m engulfing close',
      category: 'entry_condition',
      conditionType: 'confirmation',
      required: true,
      order: 0,
    });
    doc.riskAndExit.stopLossRule = 'Below 15m swing low';
    doc.riskAndExit.invalidationRules.push({
      id: 'inv1',
      label: '1H low broken',
      category: 'invalidation',
      conditionType: 'invalidation',
      required: true,
      order: 0,
    });

    const serialized = serializeStrategyV2(doc);
    const strategy: Strategy = {
      id: 'strat-1',
      user_id: 'user-1',
      name: 'NY Gold',
      description: 'Test',
      is_active: true,
      rules: serialized,
    };

    const summary = getStrategySummary(strategy);
    assert.equal(summary.instrument, 'XAUUSD');
    assert.equal(summary.session, 'New York');
    assert.equal(summary.status, 'active');
    assert.equal(summary.mode, 'simple');

    const checklist = toChecklistRules(strategy);
    assert.equal(checklist.length, 6);
    assert.ok(checklist.some((r) => r.label.includes('[OR: Confirmation] Liquidity sweep')));
    assert.ok(checklist.some((r) => r.label.includes('Stop-Loss: Below 15m swing low')));
    assert.ok(checklist.some((r) => r.label === '1H low broken'));

    const tradeLoggingChecklist = toChecklistRules(strategy, { tradeLoggingOnly: true });
    assert.equal(tradeLoggingChecklist.length, 3);
    assert.ok(tradeLoggingChecklist.every((r) => r.category === 'market_condition' || r.category === 'entry_condition'));
    assert.ok(!tradeLoggingChecklist.some((r) => r.category === 'risk_exit' || r.category === 'invalidation'));
  });

  it('extracts checklist rules from Advanced Conditional blocks', () => {
    const doc = createEmptyStrategyV2('advanced', 'active');
    doc.conditionalBlocks = [
      {
        id: 'b1',
        kind: 'if',
        title: 'IF',
        condition: 'Price sweeps Asian high',
        required: true,
        order: 0,
        children: [
          {
            id: 'b2',
            kind: 'then',
            title: 'THEN',
            condition: 'Enter Short on 5m MSS',
            required: true,
            order: 0,
            children: [],
          },
        ],
      },
    ];

    const checklist = toChecklistRules(doc);
    assert.equal(checklist.length, 2);
    assert.equal(checklist[0].id, 'b1');
    assert.equal(checklist[1].id, 'b2');
  });

  it('converts legacy rules explicitly while preserving legacyFlowNodes', () => {
    const legacy: StrategyRule[] = [
      { id: 'r1', label: 'Rule 1', kind: 'if' },
      { id: 'r2', label: 'Rule 2', kind: 'risk' },
    ];
    const v2 = convertLegacyToV2(legacy, true);
    assert.equal(v2.version, 2);
    assert.equal(v2.legacyFlowNodes?.length, 2);
    assert.equal(v2.marketConditions.items[0].id, 'r1');
    assert.equal(v2.riskAndExit.customRules[0].id, 'r2');
  });

  it('reorders items safely with moveItemInList', () => {
    const list = ['a', 'b', 'c'];
    assert.deepEqual(moveItemInList(list, 1, 'up'), ['b', 'a', 'c']);
    assert.deepEqual(moveItemInList(list, 1, 'down'), ['a', 'c', 'b']);
    assert.deepEqual(moveItemInList(list, 0, 'up'), ['a', 'b', 'c']);
    assert.deepEqual(moveItemInList(list, 2, 'down'), ['a', 'b', 'c']);
  });
});

describe('computeAdherenceScore with N/A support & computeAdvancedAnalytics', () => {
  it('excludes N/A rules from adherence denominator while keeping legacy compatibility', () => {
    assert.equal(
      computeAdherenceScore([
        { id: '1', label: 'R1', followed: true, status: 'followed' },
        { id: '2', label: 'R2', followed: false, status: 'na' },
      ]),
      100
    );

    assert.equal(
      computeAdherenceScore([
        { id: '1', label: 'R1', followed: true, status: 'followed' },
        { id: '2', label: 'R2', followed: false, status: 'violated' },
        { id: '3', label: 'R3', followed: false, status: 'na' },
      ]),
      50
    );
  });

  it('computes profit factor, max drawdown, strategy/instrument breakdown, and adherence comparison', () => {
    const trades: Trade[] = [
      {
        id: 't1',
        user_id: 'u1',
        strategy_id: 's1',
        strategy_name_snapshot: 'NY Open',
        symbol: 'XAUUSD',
        direction: 'Long',
        entry_price: 2000,
        exit_price: 2020,
        position_size: 1,
        pnl_amount: 400,
        result: 'Win',
        rule_audit: [{ id: 'r1', label: 'Wait for close', followed: true }],
        adherence_score: 100,
        notes: 'Clean setup',
        traded_at: '2026-03-01T10:00:00.000Z',
      },
      {
        id: 't2',
        user_id: 'u1',
        strategy_id: 's1',
        strategy_name_snapshot: 'NY Open',
        symbol: 'XAUUSD',
        direction: 'Short',
        entry_price: 2020,
        exit_price: 2030,
        position_size: 1,
        pnl_amount: -200,
        result: 'Loss',
        rule_audit: [{ id: 'r1', label: 'Wait for close', followed: false, status: 'violated' }],
        adherence_score: 0,
        notes: 'FOMO entry',
        traded_at: '2026-03-02T10:00:00.000Z',
      },
      {
        id: 't3',
        user_id: 'u1',
        strategy_id: 's2',
        strategy_name_snapshot: 'London',
        symbol: 'EURUSD',
        direction: 'Long',
        entry_price: 1.08,
        exit_price: 1.09,
        position_size: 1,
        pnl_amount: 100,
        result: 'Win',
        rule_audit: [{ id: 'r2', label: 'Session check', followed: false, status: 'na' }],
        adherence_score: 100,
        notes: null,
        traded_at: '2026-03-03T10:00:00.000Z',
      },
    ];

    const analytics = computeAdvancedAnalytics(trades);
    assert.equal(analytics.grossProfit, 500);
    assert.equal(analytics.grossLoss, 200);
    assert.equal(analytics.profitFactor, 2.5);
    assert.equal(analytics.maxDrawdown, 200);
    assert.equal(analytics.adherenceComparison.adherentCount, 2);
    assert.equal(analytics.adherenceComparison.adherentNetPnl, 500);
    assert.equal(analytics.adherenceComparison.nonAdherentCount, 1);
    assert.equal(analytics.adherenceComparison.nonAdherentNetPnl, -200);
    assert.equal(analytics.strategyPerformance.length, 2);
    assert.equal(analytics.instrumentPerformance.length, 2);
    assert.equal(analytics.mostViolatedRules.length, 1);
    assert.equal(analytics.mostViolatedRules[0].label, 'Wait for close');

    const searched = filterTrades(trades, {
      result: 'ALL',
      strategyId: 'ALL',
      discipline: 'ALL',
      search: 'fomo',
    });
    assert.equal(searched.length, 1);
    assert.equal(searched[0].id, 't2');
  });

  it('preserves [OR] operator prefix for unlabeled OR condition groups', () => {
    const doc = createEmptyStrategyV2('simple', 'active');
    doc.riskAndExit.maxRiskPerTrade = '';
    doc.marketConditions.operator = 'OR';
    doc.marketConditions.items = [
      {
        id: 'or-1',
        label: 'London Sweep',
        category: 'market_condition',
        conditionType: 'preset',
        required: true,
        order: 0,
      },
    ];
    const checklist = toChecklistRules({ rules: doc, is_active: true });
    assert.equal(checklist.length, 1);
    assert.ok(checklist[0].label.startsWith('[OR] '));
  });

  it('emits linked subRules with parentId and subOperator in toChecklistRules', () => {
    const doc = createEmptyStrategyV2('simple', 'active');
    doc.riskAndExit.maxRiskPerTrade = '';
    doc.marketConditions.items = [
      {
        id: 'main-trend',
        label: 'Alignment check of trends',
        category: 'market_condition',
        conditionType: 'custom',
        required: true,
        order: 0,
        subOperator: 'OR',
        subRules: [
          {
            id: 'sub-up',
            label: 'UP trend in All time frame',
            category: 'market_condition',
            conditionType: 'custom',
            required: false,
            order: 0,
          },
          {
            id: 'sub-down',
            label: 'Down trend in All time frame',
            category: 'market_condition',
            conditionType: 'custom',
            required: false,
            order: 1,
          },
        ],
      },
    ];

    const checklist = toChecklistRules({ rules: doc, is_active: true });
    assert.equal(checklist.length, 3);
    assert.equal(checklist[0].id, 'main-trend');
    assert.equal(checklist[0].parentId, null);
    assert.equal(checklist[0].subOperator, 'OR');
    assert.equal(checklist[1].id, 'sub-up');
    assert.equal(checklist[1].parentId, 'main-trend');
    assert.equal(checklist[1].required, false);
    assert.equal(checklist[2].id, 'sub-down');
    assert.equal(checklist[2].parentId, 'main-trend');
    assert.equal(checklist[2].required, false);
  });
});
