import assert from 'node:assert/strict';
import {
  aggregateHourlyToDailyBars,
  inspectSeriesOhlcQuality,
  repairCorruptedDailyForexBars,
  repairDegenerateTickSnapshotBars,
} from '../server/marketData';
import { runStrategyBacktest } from '../server/backtestEngine';
import { interpretNaturalLanguageBacktestRequest } from '../src/lib/backtestConfig';
import { computeBacktestPresetDates } from '../src/components/BacktesterView';
import type { OHLCVBar, TradingStrategy } from '../src/types/trading';

function makeTestStrategy(): TradingStrategy {
  return {
    id: 'strat-multiyear-test',
    docId: 'doc-my',
    name: 'EMA Trend Multi-Year Strategy',
    sourceLabel: 'Test Spec',
    methodology: 'EMA Crossover',
    timeframe: '1d',
    preferredSymbols: ['FX_IDC:EURUSD'],
    preferredSessions: ['london', 'new_york'],
    engineType: 'ema_crossover',
    params: {
      fastPeriod: 5,
      slowPeriod: 15,
      rsiPeriod: 14,
      rsiOverbought: 75,
      rsiOversold: 25,
      stopLossAtrMult: 1.5,
      takeProfitRr: 2.0,
      riskPerTradePct: 1.0,
    },
    entryRules: ['Fast EMA(5) crosses above Slow EMA(15)'],
    exitRules: ['1.5x ATR stop loss and 2.0R take profit'],
    description: 'Deterministic strategy for multi-year backtest verification',
    isActive: true,
    strategyVersion: 1,
    executionRestricted: false,
    compilerSpec: {
      learning_stage: '04_VALIDATED',
      explicit_entry_rules: [
        { id: 'e-1', description: 'EMA 5 crosses above EMA 15', source_citation: 'sec 1', status: 'EXPLICIT' },
      ],
      explicit_exit_rules: [
        { id: 'x-1', description: '1.5x ATR SL and 2.0R TP', source_citation: 'sec 2', status: 'EXPLICIT' },
      ],
      risk_management_rules: [],
      unspecified_rules: [],
      visual_style: [],
      golden_examples: [],
      evidence_profile: {
        access_level: 'document_full',
        is_complete: true,
        has_transcript: true,
        transcript_chars: 1000,
        has_storyboard: false,
        frame_count: 0,
        keyframe_count: 0,
        has_chapters: false,
        has_user_notes: false,
        citation_coverage_pct: 100,
        timestamp_citations_found: 0,
        limitations: [],
        verification_note: 'Verified spec',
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
        session_filter: [],
        indicators: [
          { type: 'ema', period: 5, source_citation: 'sec 1' },
          { type: 'ema', period: 15, source_citation: 'sec 1' },
        ],
        long_conditions: [
          { type: 'ema_cross_up', fast: 5, slow: 15, label: 'EMA 5 crosses above EMA 15', source_citation: 'sec 1' },
        ],
        short_conditions: [
          { type: 'ema_cross_down', fast: 5, slow: 15, label: 'EMA 5 crosses below EMA 15', source_citation: 'sec 1' },
        ],
        stop_loss_rule: { mode: 'atr_multiple', value: 1.5, description: '1.5x ATR SL', source_citation: 'sec 2' },
        take_profit_rule: { mode: 'fixed_rr', value: 2.0, description: '2.0R TP', source_citation: 'sec 2' },
        fidelity_status: 'EXACT_COMPILED',
        missing_details: [],
      },
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

async function main() {
  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${name}:`, err instanceof Error ? err.stack || err.message : err);
    }
  }

  console.log('\n=== Daily Forex Candlestick Repair & Multi-Year (1Y/2Y/3Y) Backtesting Suite ===');

  await test('(1) repairCorruptedDailyForexBars reconstructs real bodies from Yahoo O≈C daily FX corruption', () => {
    const baseSec = Math.floor(Date.UTC(2026, 9, 5) / 1000);
    // Simulate Yahoo Finance EURUSD=X daily defect: O === C on historical bars, next bar's Open is true prior Close
    const opens = [1.12545, 1.12174, 1.12525, 1.12013, 1.12132, 1.1165, 1.1198, 1.1142, 1.1181, 1.1125, 1.109, 1.1045, 1.1072, 1.1021];
    const corrupted: OHLCVBar[] = opens.map((o, idx) => {
      const nextO = opens[idx + 1] ?? o - 0.0048;
      const hi = Number((Math.max(o, nextO) + 0.0018).toFixed(5));
      const lo = Number((Math.min(o, nextO) - 0.0016).toFixed(5));
      const isLast = idx === opens.length - 1;
      return {
        time: baseSec + idx * 86400,
        open: o,
        high: hi,
        low: lo,
        // Live bar keeps its real close; all historical bars have corrupted close === open
        close: isLast ? Number((o - 0.0048).toFixed(5)) : o,
        volume: 0,
      };
    });

    const repaired = repairCorruptedDailyForexBars(corrupted, 100000);
    assert.equal(repaired.length, corrupted.length);

    let fullBodies = 0;
    for (let i = 0; i < repaired.length - 1; i++) {
      const b = repaired[i];
      const next = corrupted[i + 1];
      assert.equal(b.open, corrupted[i].open, 'Open price must be preserved');
      assert.equal(b.close, next.open, `Bar ${i} close must reconstruct to next session open`);
      assert.ok(b.high >= Math.max(b.open, b.close), 'High invariant');
      assert.ok(b.low <= Math.min(b.open, b.close), 'Low invariant');
      if (Math.abs(b.close - b.open) / (b.high - b.low) >= 0.2) fullBodies++;
    }
    assert.ok(fullBodies >= 11, `Expected real bodies across repaired bars, got ${fullBodies}`);
    // Final live bar remains unchanged
    assert.equal(repaired[repaired.length - 1].close, corrupted[corrupted.length - 1].close);
  });

  await test('(2) repairCorruptedDailyForexBars leaves healthy series (stocks/crypto/metals) untouched', () => {
    const baseSec = Math.floor(Date.UTC(2026, 0, 1) / 1000);
    const healthy: OHLCVBar[] = Array.from({ length: 20 }, (_, i) => {
      const open = 100 + i;
      const close = open + (i % 2 === 0 ? 1.8 : -1.4);
      return {
        time: baseSec + i * 86400,
        open,
        high: Math.max(open, close) + 0.5,
        low: Math.min(open, close) - 0.5,
        close,
        volume: 10000,
      };
    });
    const out = repairCorruptedDailyForexBars(healthy, 100);
    assert.deepEqual(out, healthy);
  });

  await test('(3) aggregateHourlyToDailyBars matches 4H intraday OHLC and rolls Sunday 22:00 UTC into Monday', () => {
    const hourly: OHLCVBar[] = [];
    // Sunday 2026-10-04 22:00 & 23:00 UTC -> should roll into Monday 2026-10-05 UTC
    const sun22 = Math.floor(Date.UTC(2026, 9, 4, 22, 0, 0) / 1000);
    hourly.push({ time: sun22, open: 1.125, high: 1.126, low: 1.1245, close: 1.1255, volume: 100 });
    hourly.push({ time: sun22 + 3600, open: 1.1255, high: 1.1262, low: 1.125, close: 1.1258, volume: 100 });
    // Monday 2026-10-05 00:00..23:00 UTC (24 hourly bars, bearish day closing at 1.1190)
    const mon00 = Math.floor(Date.UTC(2026, 9, 5, 0, 0, 0) / 1000);
    for (let h = 0; h < 24; h++) {
      const o = Number((1.1258 - h * 0.00028).toFixed(5));
      const c = Number((1.1258 - (h + 1) * 0.00028).toFixed(5));
      hourly.push({
        time: mon00 + h * 3600,
        open: o,
        high: Number((o + 0.0004).toFixed(5)),
        low: Number((c - 0.0004).toFixed(5)),
        close: c,
        volume: 50,
      });
    }

    const daily = aggregateHourlyToDailyBars(hourly, 100000, 'forex');
    assert.equal(daily.length, 1, 'Sunday 22:00+ UTC must roll into Monday rather than creating a Sunday bar');
    assert.equal(new Date(daily[0].time * 1000).toISOString().slice(0, 10), '2026-10-05');
    assert.equal(daily[0].open, 1.125);
    assert.equal(daily[0].close, hourly[hourly.length - 1].close);
    assert.ok(daily[0].open > daily[0].close, 'Daily bar must reflect bearish body matching hourly/4H bars');
  });

  await test('(4) computeBacktestPresetDates accurately computes 1Y, 2Y, 3Y, 5Y, and All windows', () => {
    const ref = new Date('2026-12-30T03:00:00Z');
    assert.deepEqual(computeBacktestPresetDates('1Y', ref), { startDate: '2025-12-30', endDate: '2026-12-30' });
    assert.deepEqual(computeBacktestPresetDates('2Y', ref), { startDate: '2024-12-30', endDate: '2026-12-30' });
    assert.deepEqual(computeBacktestPresetDates('3Y', ref), { startDate: '2023-12-30', endDate: '2026-12-30' });
    assert.deepEqual(computeBacktestPresetDates('5Y', ref), { startDate: '2021-12-30', endDate: '2026-12-30' });
    assert.deepEqual(computeBacktestPresetDates('ALL', ref), { startDate: '', endDate: '' });
  });

  await test('(5) Natural-language backtest parser handles 1 year, 2 years, and 3 years with or without "past/last"', () => {
    const now = new Date('2026-12-30T12:00:00Z');
    const strat = makeTestStrategy();
    const p3 = interpretNaturalLanguageBacktestRequest('Backtest this strategy on EURUSD for 3 years', {
      activeStrategy: strat,
      strategies: [strat],
      fallbackSymbol: 'FX_IDC:EURUSD',
      fallbackTimeframe: '4h',
      nowDate: now,
    });
    assert.equal(p3.shouldRun, true);
    assert.equal(p3.startDate, '2023-12-30');
    assert.equal(p3.endDate, '2026-12-30');

    const p2 = interpretNaturalLanguageBacktestRequest('Run a two years backtest on EUR/USD 4h', {
      activeStrategy: strat,
      strategies: [strat],
      fallbackSymbol: 'FX_IDC:EURUSD',
      fallbackTimeframe: '1h',
      nowDate: now,
    });
    assert.equal(p2.shouldRun, true);
    assert.equal(p2.timeframe, '4h');
    assert.equal(p2.startDate, '2024-12-30');
  });

  await test('(6) runStrategyBacktest evaluates full 1Y, 2Y, and 3Y daily datasets without truncating to 2 months', async () => {
    const strat = makeTestStrategy();
    const startEpoch = Math.floor(Date.UTC(2023, 0, 2) / 1000);
    // 4 years of daily bars (~1460 days)
    const bars: OHLCVBar[] = [];
    let price = 1.08;
    for (let i = 0; i < 1460; i++) {
      const delta = Math.sin(i / 14) * 0.0042 + Math.cos(i / 37) * 0.0021;
      const open = Number(price.toFixed(5));
      const close = Number((price + delta).toFixed(5));
      const high = Number((Math.max(open, close) + 0.0025).toFixed(5));
      const low = Number((Math.min(open, close) - 0.0025).toFixed(5));
      bars.push({ time: startEpoch + i * 86400, open, high, low, close, volume: 1000 });
      price = close;
    }

    const res3Y = await runStrategyBacktest({
      strategy: strat,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '1d',
      initialCapital: 10000,
      timezone: 'America/New_York',
      activeSessions: ['london', 'new_york'],
      enforceSessionSchedule: false,
      maxTradesPerDay: 5,
      startDate: '2023-12-30',
      endDate: '2026-12-30',
      barsOverride: bars,
    });

    const res1Y = await runStrategyBacktest({
      strategy: strat,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '1d',
      initialCapital: 10000,
      timezone: 'America/New_York',
      activeSessions: ['london', 'new_york'],
      enforceSessionSchedule: false,
      maxTradesPerDay: 5,
      startDate: '2025-12-30',
      endDate: '2026-12-30',
      barsOverride: bars,
    });

    assert.equal(res3Y.status, 'COMPLETED');
    assert.equal(res1Y.status, 'COMPLETED');
    assert.ok((res3Y.barsEvaluated ?? 0) >= 1000, `Expected >= 1000 daily bars for 3Y, got ${res3Y.barsEvaluated}`);
    assert.ok((res1Y.barsEvaluated ?? 0) >= 350 && (res1Y.barsEvaluated ?? 0) <= 370, `Expected ~366 daily bars for 1Y, got ${res1Y.barsEvaluated}`);
    assert.ok(res3Y.totalTrades > res1Y.totalTrades, `Expected 3Y (${res3Y.totalTrades}) to collect more trades than 1Y (${res1Y.totalTrades})`);
  });

  await test('(7) repairDegenerateTickSnapshotBars repairs Yahoo 1m O=H=L=C flat FX bars without bridging weekend gaps', () => {
    const startSec = Math.floor(Date.UTC(2026, 11, 29, 8, 0, 0) / 1000);
    const prices = [
      1.27325, 1.27322, 1.27317, 1.27311, 1.2732, 1.27328, 1.27335, 1.27329,
      1.27318, 1.2731, 1.27321, 1.2733, 1.27342, 1.27338, 1.2735,
    ];
    const flat1m: OHLCVBar[] = prices.map((p, i) => ({
      time: startSec + i * 60,
      open: p,
      high: p,
      low: p,
      close: p,
      volume: 0,
    }));
    // Add a bar after a 48h weekend gap — must NOT bridge open across weekend
    flat1m.push({
      time: startSec + 48 * 3600,
      open: 1.279,
      high: 1.279,
      low: 1.279,
      close: 1.279,
      volume: 0,
    });

    const beforeQ = inspectSeriesOhlcQuality(flat1m);
    assert.equal(beforeQ.isTickSnapshotDegenerate, true);
    assert.equal(beforeQ.flatRangeRatio, 1);

    const repaired = repairDegenerateTickSnapshotBars(flat1m, 100000, '1m');
    assert.equal(repaired.length, flat1m.length);
    for (let i = 1; i < prices.length; i++) {
      assert.equal(repaired[i].open, prices[i - 1], `Bar ${i} open must match prior close`);
      assert.equal(repaired[i].close, prices[i], `Bar ${i} close must preserve real observed tick`);
      assert.ok(repaired[i].high > repaired[i].low, `Bar ${i} must have real candlestick body`);
    }
    // Bar after 48h weekend gap stays untouched (never bridges weekend)
    assert.equal(repaired[repaired.length - 1].open, 1.279);
    assert.equal(repaired[repaired.length - 1].close, 1.279);
  });

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
