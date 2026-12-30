/**
 * Phase P4 — Server-Side Autonomous Live-Market Paper-Trading Brain
 * (Sections 15, 21, 22, 23, and 25) Deterministic Acceptance Tests.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  closePaperOrderManually,
  evaluatePaperSessionOnBars,
  hydratePaperTradingFromDisk,
  listPaperOrders,
  listPaperTradingSessions,
  resetPaperTradingStoreForTests,
  startPaperTradingSession,
  updatePaperSessionStatus,
} from '../server/paperTradingRuntime';
import {
  buildCanonicalStrategyIR,
  computeCanonicalOrderQty,
  evaluateCanonicalSignalsAcrossBars,
} from '../src/lib/canonicalStrategyIR';
import type { OHLCVBar, TradingStrategy } from '../src/types/trading';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}`);
    console.error('        ', err instanceof Error ? err.message : err);
  }
}

function makeApprovedStrategy(): TradingStrategy {
  return {
    id: 'strat-p4-ema',
    ownerId: 'user-p4-a',
    docId: 'doc-p4',
    traderId: 'trd-p4',
    traderName: 'Quant Mentor',
    name: 'EMA 5/12 Crossover Approved',
    sourceLabel: 'Quant Spec',
    methodology: 'EMA Crossover with ATR SL and 1:2 TP',
    timeframe: '1h',
    preferredSymbols: ['FX_IDC:EURUSD'],
    preferredSessions: ['asian', 'london', 'new_york'],
    engineType: 'ema_crossover',
    params: {
      fastPeriod: 5,
      slowPeriod: 12,
      rsiPeriod: 14,
      rsiOverbought: 70,
      rsiOversold: 30,
      stopLossAtrMult: 1.5,
      takeProfitRr: 2,
      riskPerTradePct: 1,
    },
    entryRules: ['Fast EMA(5) crosses above Slow EMA(12) for long; crosses below for short.'],
    exitRules: ['1.5x ATR stop loss, 1:2 R:R take profit.'],
    description: 'Canonical deterministic EMA crossover strategy.',
    isActive: true,
    strategyVersion: 1,
    approvalStatus: 'APPROVED',
    executionRestricted: false,
    compilerSpec: {
      explicit_entry_rules: [
        { id: 'E1', description: 'EMA 5 crosses EMA 12', source_citation: 'Spec §1', status: 'EXPLICIT' },
      ],
      explicit_exit_rules: [
        { id: 'X1', description: 'TP 1:2 R:R', source_citation: 'Spec §2', status: 'EXPLICIT' },
      ],
      risk_management_rules: [
        { id: 'R1', description: 'SL 1.5x ATR', source_citation: 'Spec §3', status: 'EXPLICIT' },
      ],
      avoid_conditions: [],
      pre_entry_checklist: [],
      risk_reward_ratio: '1:2',
      unspecified_rules: [],
      golden_examples: [],
      visual_style: [],
      evidence_profile: {
        access_level: 'document_full',
        is_complete: true,
        has_transcript: true,
        transcript_chars: 1200,
        has_storyboard: false,
        frame_count: 0,
        keyframe_count: 0,
        has_chapters: false,
        has_user_notes: false,
        citation_coverage_pct: 100,
        timestamp_citations_found: 0,
        limitations: [],
        verification_note: 'Complete spec.',
      },
      parameter_origins: {
        stop_loss_rule: 'source_derived',
        take_profit_rule: 'source_derived',
        risk_reward_ratio: 'source_derived',
        session_filter: 'user_configured',
        timeframe: 'source_derived',
      },
      executable_logic: {
        direction: 'both',
        execution_mode: 'all_conditions',
        session_filter: ['asian', 'london', 'new_york'],
        indicators: [
          { type: 'ema', period: 5, source_citation: 'Spec §1' },
          { type: 'ema', period: 12, source_citation: 'Spec §1' },
        ],
        long_conditions: [
          { type: 'ema_cross_up', label: 'EMA 5/12 Cross Up', fast: 5, slow: 12, source_citation: 'Spec §1' },
        ],
        short_conditions: [
          { type: 'ema_cross_down', label: 'EMA 5/12 Cross Down', fast: 5, slow: 12, source_citation: 'Spec §1' },
        ],
        stop_loss_rule: { mode: 'atr_multiple', value: 1.5, description: '1.5x ATR(14) SL', source_citation: 'Spec §3' },
        take_profit_rule: { mode: 'fixed_rr', value: 2.0, description: '2.0R fixed target', source_citation: 'Spec §2' },
        fidelity_status: 'EXACT_COMPILED',
        missing_details: [],
      },
    },
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

function makeOscillatingBars(count = 140, startEpoch = 1766000000): OHLCVBar[] {
  const bars: OHLCVBar[] = [];
  let price = 1.08;
  for (let i = 0; i < count; i++) {
    const step = Math.sin(i / 6) * 0.0025 + Math.cos(i / 14) * 0.0012;
    const open = price;
    const close = Number((price + step).toFixed(5));
    const high = Number((Math.max(open, close) + 0.0008).toFixed(5));
    const low = Number((Math.min(open, close) - 0.0008).toFixed(5));
    bars.push({
      time: startEpoch + i * 3600,
      open,
      high,
      low,
      close,
      volume: 1200,
    });
    price = close;
  }
  return bars;
}

async function main() {
  console.log('\n=== Phase P4: Server-Side Autonomous Paper-Trading Runtime Tests ===\n');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stratview-p4-test-'));
  resetPaperTradingStoreForTests(tmpDir);

  try {
    const strategy = makeApprovedStrategy();
    const fullBars = makeOscillatingBars(140);

    // 1. Refuse execution-restricted strategy activation
    await test('(22.1) Refuses to activate execution-restricted strategy', () => {
      const restricted = { ...strategy, id: 'strat-restricted', executionRestricted: true };
      const res = startPaperTradingSession({
        ownerId: 'user-p4-a',
        strategy: restricted,
        symbol: 'FX_IDC:EURUSD',
        timeframe: '1h',
      });
      assert.equal(res.ok, false);
      assert.equal(listPaperTradingSessions('user-p4-a').length, 0);
    });

    // 2. Canonical IR parity + idempotent order placement on live bar
    await test('(25.1) Executes identical canonical signal & sizing as historical backtester with strict idempotency', () => {
      const ir = buildCanonicalStrategyIR(strategy, {
        assumptions: {
          initialCapital: 10000,
          riskPerTradePct: 1,
          pricescale: 100000,
          mintick: 0.00001,
          timezone: 'America/New_York',
          activeSessions: ['asian', 'london', 'new_york'],
          enforceSessionSchedule: false,
        },
      });
      const canonicalSignals = evaluateCanonicalSignalsAcrossBars(fullBars, ir);
      assert.ok(canonicalSignals.length >= 1, 'Oscillating fixture must produce at least 1 canonical signal');
      const firstSig = canonicalSignals[0];
      const prefixBars = fullBars.slice(0, firstSig.barIndex + 1);

      const started = startPaperTradingSession({
        ownerId: 'user-p4-a',
        strategy,
        symbol: 'FX_IDC:EURUSD',
        timeframe: '1h',
        riskConfig: {
          initialCapital: 10000,
          riskPerTradePct: 1,
          maxDailyLossPct: 5,
          maxDrawdownPct: 10,
          maxConcurrentPositions: 1,
          maxTradesPerDay: 5,
          enforceSessionSchedule: false,
          maxDataStalenessSec: 7200,
        },
      });
      assert.equal(started.ok, true);
      if (!started.ok) return;
      const sessionId = started.session.id;

      // Deduplicating duplicate session start request
      const dupStart = startPaperTradingSession({
        ownerId: 'user-p4-a',
        strategy,
        symbol: 'FX_IDC:EURUSD',
        timeframe: '1h',
      });
      assert.equal(dupStart.ok, true);
      if (dupStart.ok) assert.equal(dupStart.deduplicated, true);

      // Tick #1 on exact signal bar
      const tick1 = evaluatePaperSessionOnBars(sessionId, 'user-p4-a', prefixBars, {
        nowEpochSec: firstSig.barTime + 60,
      });
      assert.ok(tick1);
      assert.equal(tick1.newOrders.length, 1, 'Must place 1 autonomous order on qualifying canonical bar');
      const ord = tick1.newOrders[0];
      assert.equal(ord.side, firstSig.side);
      assert.equal(ord.fillPrice, firstSig.entryRefPrice);
      assert.equal(ord.stopLoss, firstSig.stopLoss);
      assert.equal(ord.takeProfit, firstSig.takeProfit);
      const expectedQty = computeCanonicalOrderQty(10000, firstSig.entryRefPrice, firstSig.stopLoss, ir.assumptions).quantity;
      assert.equal(ord.quantity, expectedQty, 'Order quantity must match Canonical IR formula exactly');

      // Tick #2 repeated on the exact same bar (reconnect/duplicate tick) -> ZERO duplicate orders
      const tickDup = evaluatePaperSessionOnBars(sessionId, 'user-p4-a', prefixBars, {
        nowEpochSec: firstSig.barTime + 120,
      });
      assert.ok(tickDup);
      assert.equal(tickDup.newOrders.length, 0, 'Duplicate tick on same bar must NEVER create duplicate order');
      assert.equal(listPaperOrders('user-p4-a', sessionId).length, 1);

      // Tick #3: subsequent bar hits Take Profit -> closes OPEN_POSITION cleanly
      const tpBar: OHLCVBar = {
        time: firstSig.barTime + 3600,
        open: firstSig.entryRefPrice,
        high: ord.side === 'LONG' ? ord.takeProfit + 0.001 : ord.entryPrice + 0.0002,
        low: ord.side === 'SHORT' ? ord.takeProfit - 0.001 : ord.entryPrice - 0.0002,
        close: ord.takeProfit,
        volume: 1000,
      };
      const tickClose = evaluatePaperSessionOnBars(sessionId, 'user-p4-a', [...prefixBars, tpBar], {
        nowEpochSec: tpBar.time + 60,
      });
      assert.ok(tickClose);
      assert.equal(tickClose.closedOrders.length, 1);
      assert.equal(tickClose.closedOrders[0].state, 'CLOSED');
      assert.equal(tickClose.closedOrders[0].exitReason, 'take_profit');
      assert.ok(tickClose.closedOrders[0].realizedPnl > 0);
      assert.equal(tickClose.session.openPositionIds.length, 0);
      assert.equal(tickClose.session.closedTradesCount, 1);
      assert.equal(tickClose.session.winCount, 1);
    });

    // 3. Stale & unavailable market data suspension + recovery (zero synthetic prices)
    await test('(25.2) Suspends on stale/missing data without synthetic prices and recovers on fresh candles', () => {
      const sessions = listPaperTradingSessions('user-p4-a');
      const sid = sessions[0].id;
      const lastTime = fullBars[fullBars.length - 1].time;

      const staleTick = evaluatePaperSessionOnBars(sid, 'user-p4-a', fullBars, {
        nowEpochSec: lastTime + 50_000, // well beyond 7200s limit
      });
      assert.ok(staleTick);
      assert.equal(staleTick.session.status, 'SUSPENDED_STALE_DATA');
      assert.equal(staleTick.newOrders.length, 0);

      const unavailTick = evaluatePaperSessionOnBars(sid, 'user-p4-a', [], {
        dataUnavailable: true,
      });
      assert.ok(unavailTick);
      assert.equal(unavailTick.session.status, 'SUSPENDED_STALE_DATA');

      // Fresh data arrives -> recovers to ACTIVE cleanly
      const recovered = evaluatePaperSessionOnBars(sid, 'user-p4-a', fullBars, {
        nowEpochSec: lastTime + 30,
      });
      assert.ok(recovered);
      assert.equal(recovered.session.status, 'ACTIVE');
    });

    // 4. Risk circuit breaker (maxDailyLossPct / maxDrawdownPct) suspends execution
    await test('(23.1) Risk circuit breaker suspends session when daily loss or drawdown limit is breached', () => {
      const started = startPaperTradingSession({
        ownerId: 'user-p4-risk',
        strategy,
        symbol: 'FX_IDC:GBPUSD',
        timeframe: '1h',
        riskConfig: {
          initialCapital: 10000,
          riskPerTradePct: 5,
          maxDailyLossPct: 2,
          maxDrawdownPct: 5,
          maxDataStalenessSec: 7200,
        },
      });
      assert.equal(started.ok, true);
      if (!started.ok) return;
      const sid = started.session.id;

      const ir = buildCanonicalStrategyIR(strategy, {
        assumptions: { initialCapital: 10000, riskPerTradePct: 5, pricescale: 100000, mintick: 0.00001 },
      });
      const sig = evaluateCanonicalSignalsAcrossBars(fullBars, ir)[0];
      const prefix = fullBars.slice(0, sig.barIndex + 1);
      const tOpen = evaluatePaperSessionOnBars(sid, 'user-p4-risk', prefix, { nowEpochSec: sig.barTime + 60 });
      assert.equal(tOpen?.newOrders.length, 1);
      const ord = tOpen!.newOrders[0];

      // Force a manual close at a steep loss > 2% daily loss ($200)
      const lossExit = ord.side === 'LONG' ? ord.stopLoss : ord.stopLoss;
      const closed = closePaperOrderManually(ord.id, 'user-p4-risk', lossExit);
      assert.ok(closed && closed.realizedPnl < -200);

      // Next tick must immediately suspend due to risk breach
      const nextBar: OHLCVBar = {
        time: sig.barTime + 3600,
        open: sig.entryRefPrice,
        high: sig.entryRefPrice + 0.0005,
        low: sig.entryRefPrice - 0.0005,
        close: sig.entryRefPrice,
        volume: 1000,
      };
      const riskTick = evaluatePaperSessionOnBars(sid, 'user-p4-risk', [...prefix, nextBar], {
        nowEpochSec: nextBar.time + 60,
      });
      assert.equal(riskTick?.session.status, 'SUSPENDED_RISK_LIMIT');
      assert.equal(riskTick?.newOrders.length, 0);
    });

    // 5. Server restart durability & strict owner isolation
    await test('(25.3) Persists active sessions & idempotent orders across server restarts with owner isolation', () => {
      const beforeSessions = listPaperTradingSessions('user-p4-a').length;
      const beforeOrders = listPaperOrders('user-p4-a').length;
      assert.ok(beforeSessions >= 1 && beforeOrders >= 1);

      const hydrated = hydratePaperTradingFromDisk(tmpDir);
      assert.ok(hydrated.sessionsLoaded >= 2);
      assert.ok(hydrated.ordersLoaded >= 2);

      // Owner A cannot see Owner Risk's sessions or pause them
      assert.equal(listPaperTradingSessions('user-p4-a').length, beforeSessions);
      const riskSession = listPaperTradingSessions('user-p4-risk')[0];
      assert.equal(updatePaperSessionStatus(riskSession.id, 'user-p4-a', 'pause'), null);

      // Owner Risk can pause & resume own session
      const paused = updatePaperSessionStatus(riskSession.id, 'user-p4-risk', 'pause');
      assert.equal(paused?.status, 'PAUSED');
      const stopped = updatePaperSessionStatus(riskSession.id, 'user-p4-risk', 'stop');
      assert.equal(stopped?.status, 'STOPPED');
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(`\n=== Phase P4 Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
