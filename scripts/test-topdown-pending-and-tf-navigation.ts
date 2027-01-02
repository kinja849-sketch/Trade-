import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { OHLCVBar, PendingOrder, TradingStrategy } from '../src/types/trading';
import {
  buildTopDownTimeframeCascade,
  stepDownTimeframe,
  stepUpTimeframe,
} from '../src/lib/marketStructureEngine';
import {
  detectPendingLimitSetupsOnBars,
  evaluateTopDownAnalysisSnapshot,
  evaluateTrailingStopStep,
  inferStrategyTrailingStopConfig,
  runComprehensiveDeepDive,
} from '../src/lib/aiTradingAgent';
import { analyzeHierarchicalMarketStructure } from '../src/lib/marketStructureEngine';
import { interpretNaturalLanguageBacktestRequest } from '../src/lib/backtestConfig';
import { evaluatePendingOrderTrigger } from '../src/lib/positionEngine';
import { planWorkspaceToolCommands } from '../server/workspaceController';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  FAIL: ${name}`);
    console.error('   ', err instanceof Error ? err.message : err);
    failed++;
  }
}

function loadRealYouTubeStrategy(): TradingStrategy {
  const p = path.resolve(
    process.cwd(),
    '.data/ingestion-jobs/ing-37cc672d-8126-4118-a89d-a1193387da7c.json',
  );
  if (fs.existsSync(p)) {
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (j?.result?.strategy) return j.result.strategy as TradingStrategy;
  }
  return {
    id: 'strat-sd-topdown',
    name: 'Understanding Price - Supply & Demand Structure Strategy',
    sourceLabel: 'YouTube Video fg-kBYiChK4',
    methodology: 'Top-Down Supply & Demand / Market Structure Trading',
    description:
      'Perform top-down analysis from 1D -> 4H -> 1H -> 15m, locate fresh unmitigated supply/demand zones with imbalance, and place pending limit orders at the zone edge.',
    engineType: 'price_action',
    timeframe: '1h',
    entryRules: [
      'Identify higher timeframe market structure (uptrend or downtrend).',
      'Locate unmitigated supply or demand zones that contain inefficiency (imbalance).',
      'Wait for price to retrace into the valid supply or demand zone.',
    ],
    exitRules: ['Exit trades at opposing higher timeframe supply or demand zones.'],
    params: {
      fastPeriod: 9,
      slowPeriod: 21,
      rsiPeriod: 14,
      rsiOverbought: 70,
      rsiOversold: 30,
      stopLossAtrMult: 1.5,
      takeProfitRr: 3,
      riskPerTradePct: 1,
    },
    status: 'approved',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as TradingStrategy;
}

/**
 * Generates a realistic bullish uptrend OHLCV series with a crisp fresh Demand zone
 * (opposing base candle + strong impulsive displacement + FVG imbalance) while current
 * price rests ABOVE the Demand zone (ideal for a BUY LIMIT pending order).
 */
function buildBullishUptrendWithFreshDemandZone(count = 360, stepSec = 3600): OHLCVBar[] {
  const start = 1750000000;
  const bars: OHLCVBar[] = [];
  let px = 1.0800;

  for (let i = 0; i < count; i++) {
    const t = start + i * stepSec;
    // Steady structural uptrend (real HH/HL swing waves)
    const wave = Math.sin(i / 14) * 0.0045;
    const trend = i * 0.00018;
    let open = px;
    let close = 1.0800 + trend + wave;
    let high = Math.max(open, close) + 0.0007;
    let low = Math.min(open, close) - 0.0007;

    // Create a crisp institutional Demand Zone at i = count - 25 (opposing red base -> huge green impulse -> FVG gap)
    if (i === count - 26) {
      close = open - 0.0012;
      high = open + 0.0004;
      low = close - 0.0005;
    } else if (i === count - 25) {
      open = bars[i - 1].close;
      close = open + 0.0068; // > 3x ATR strong bullish displacement
      high = close + 0.0004;
      low = open - 0.0002;
    } else if (i === count - 24) {
      open = bars[i - 1].close;
      close = open + 0.0024;
      high = close + 0.0004;
      low = bars[i - 2].high + 0.0018; // explicit FVG imbalance above base high
    } else if (i > count - 24) {
      // Price stays ABOVE the demand zone, slowly pulling back toward it (pending BUY LIMIT zone!)
      const offset = i - (count - 24);
      open = bars[i - 1].close;
      close = open + (offset < 12 ? 0.0003 : -0.00018);
      high = Math.max(open, close) + 0.0005;
      low = Math.min(open, close) - 0.0005;
    }

    bars.push({
      time: t,
      open: Number(open.toFixed(5)),
      high: Number(high.toFixed(5)),
      low: Number(low.toFixed(5)),
      close: Number(close.toFixed(5)),
      volume: 1200 + (i % 5) * 100,
    });
    px = close;
  }
  return bars;
}

/**
 * Generates a realistic bearish downtrend OHLCV series with a crisp fresh Supply zone
 * while current price rests BELOW the Supply zone (ideal for a SELL LIMIT pending order).
 */
function buildBearishDowntrendWithFreshSupplyZone(count = 360, stepSec = 3600): OHLCVBar[] {
  const start = 1750000000;
  const bars: OHLCVBar[] = [];
  let px = 1.1800;

  for (let i = 0; i < count; i++) {
    const t = start + i * stepSec;
    const wave = Math.sin(i / 14) * 0.0045;
    const trend = -i * 0.00018;
    let open = px;
    let close = 1.1800 + trend + wave;
    let high = Math.max(open, close) + 0.0007;
    let low = Math.min(open, close) - 0.0007;

    if (i === count - 26) {
      close = open + 0.0012;
      high = close + 0.0005;
      low = open - 0.0004;
    } else if (i === count - 25) {
      open = bars[i - 1].close;
      close = open - 0.0068;
      high = open + 0.0002;
      low = close - 0.0004;
    } else if (i === count - 24) {
      open = bars[i - 1].close;
      close = open - 0.0024;
      high = bars[i - 2].low - 0.0018; // explicit bearish FVG imbalance
      low = close - 0.0004;
    } else if (i > count - 24) {
      const offset = i - (count - 24);
      open = bars[i - 1].close;
      close = open + (offset < 12 ? -0.0003 : 0.00018);
      high = Math.max(open, close) + 0.0005;
      low = Math.min(open, close) - 0.0005;
    }

    bars.push({
      time: t,
      open: Number(open.toFixed(5)),
      high: Number(high.toFixed(5)),
      low: Number(low.toFixed(5)),
      close: Number(close.toFixed(5)),
      volume: 1200 + (i % 5) * 100,
    });
    px = close;
  }
  return bars;
}

console.log('\n=== Top-Down Analysis, Pending Limit Orders & Bidirectional TF Navigation Suite ===');

const strategy = loadRealYouTubeStrategy();

test('1. Bidirectional timeframe stepping works cleanly up and down (1H <-> 15m <-> 4H <-> 1D)', () => {
  assert.equal(stepDownTimeframe('1h', 1), '15m');
  assert.equal(stepDownTimeframe('4h', 1), '1h');
  assert.equal(stepDownTimeframe('1d', 1), '4h');
  assert.equal(stepUpTimeframe('15m', 1), '1h');
  assert.equal(stepUpTimeframe('1h', 1), '4h');
  assert.equal(stepUpTimeframe('4h', 1), '1d');

  const cascade = buildTopDownTimeframeCascade(strategy, '1h');
  assert.equal(cascade.executionTimeframe, '1h');
  assert.equal(cascade.refinementTimeframe, '15m');
  assert.ok(cascade.orderedHighToLow.includes('1d'));
  assert.ok(cascade.orderedHighToLow.includes('4h'));
  assert.ok(cascade.orderedHighToLow.includes('1h'));
  assert.ok(cascade.orderedHighToLow.includes('15m'));
});

test('2. Workspace controller plans relative UP/DOWN and spelled-out timeframe navigation commands', () => {
  const downFrom1h = planWorkspaceToolCommands({
    message: 'Navigate down to lower timeframe to refine entry',
    currentSymbol: 'FX_IDC:EURUSD',
    currentTimeframe: '1h',
  });
  assert.equal(downFrom1h.commands[0]?.tool, 'change_timeframe');
  assert.equal(downFrom1h.commands[0]?.args.timeframe, '15m');

  const upFrom15m = planWorkspaceToolCommands({
    message: 'Step up to higher timeframe to check structure',
    currentSymbol: 'FX_IDC:EURUSD',
    currentTimeframe: '15m',
  });
  assert.equal(upFrom15m.commands[0]?.tool, 'change_timeframe');
  assert.equal(upFrom15m.commands[0]?.args.timeframe, '1h');

  const spelled15 = planWorkspaceToolCommands({
    message: 'Switch chart to the 15-minute timeframe',
    currentSymbol: 'FX_IDC:EURUSD',
    currentTimeframe: '1h',
  });
  assert.equal(spelled15.commands[0]?.args.timeframe, '15m');
});

test('3. Bullish Top-Down Uptrend produces LONG BUY LIMIT Pending Order (NEVER Short!) + triggers on retrace', () => {
  const bars1h = buildBullishUptrendWithFreshDemandZone(360, 3600);
  const topDown = evaluateTopDownAnalysisSnapshot({
    bars: bars1h,
    strategy,
    executionTimeframe: '1h',
  });
  assert.equal(topDown.consensusBias, 'bullish', `Expected bullish consensus, got ${topDown.consensusBias}`);
  assert.ok(topDown.documentVideoRulesSummary.includes(strategy.name));

  const proposal = detectPendingLimitSetupsOnBars({
    bars: bars1h,
    strategy,
    symbol: 'FX_IDC:EURUSD',
    timeframe: '1h',
    accountCapital: 50,
    riskPct: 1,
    decimals: 5,
    enforceNewsGuard: false,
  });
  assert.ok(proposal, 'Expected a Pending Limit Order proposal on fresh Demand zone');
  assert.equal(proposal.side, 'LONG', 'Bullish Top-Down Demand zone MUST choose LONG, never SHORT');
  assert.equal(proposal.orderType, 'LIMIT', 'Zone retest setup MUST be a Pending LIMIT order');
  assert.ok(
    proposal.entryPrice < bars1h[bars1h.length - 1].close,
    'BUY LIMIT entryPrice must be below current market price',
  );
  assert.ok(proposal.stopLoss < proposal.entryPrice, 'LONG stopLoss must be below entryPrice');
  assert.ok(proposal.takeProfit > proposal.entryPrice, 'LONG takeProfit must be above entryPrice');
  assert.equal(proposal.comprehension.orderType, 'LIMIT');
  assert.ok((proposal.comprehension.topDownChain?.length ?? 0) >= 3);

  // Verify pending BUY LIMIT triggers when a future bar retraces into entryPrice
  const pendingOrder: PendingOrder = {
    id: 'po-test-1',
    symbol: 'FX_IDC:EURUSD',
    market: 'forex',
    side: proposal.side,
    orderType: 'LIMIT',
    entryPrice: proposal.entryPrice,
    stopLoss: proposal.stopLoss,
    takeProfit: proposal.takeProfit,
    quantity: 1000,
    riskPct: 1,
    mode: 'replay',
    createdTime: bars1h[bars1h.length - 1].time,
  };
  assert.equal(
    evaluatePendingOrderTrigger(pendingOrder, proposal.entryPrice + 0.001, proposal.entryPrice + 0.003),
    false,
    'BUY LIMIT must NOT trigger while price stays above entry',
  );
  assert.equal(
    evaluatePendingOrderTrigger(pendingOrder, proposal.entryPrice - 0.0002, proposal.entryPrice + 0.002),
    true,
    'BUY LIMIT MUST trigger when candle low touches entryPrice',
  );
});

test('4. Bearish Top-Down Downtrend produces SHORT SELL LIMIT Pending Order at Supply zone', () => {
  const bars1h = buildBearishDowntrendWithFreshSupplyZone(360, 3600);
  const proposal = detectPendingLimitSetupsOnBars({
    bars: bars1h,
    strategy,
    symbol: 'FX_IDC:EURUSD',
    timeframe: '1h',
    accountCapital: 50,
    riskPct: 1,
    decimals: 5,
    enforceNewsGuard: false,
  });
  assert.ok(proposal, 'Expected a Pending Limit Order proposal on fresh Supply zone');
  assert.equal(proposal.side, 'SHORT');
  assert.equal(proposal.orderType, 'LIMIT');
  assert.ok(
    proposal.entryPrice > bars1h[bars1h.length - 1].close,
    'SELL LIMIT entryPrice must be above current market price',
  );
  assert.ok(proposal.stopLoss > proposal.entryPrice, 'SHORT stopLoss must be above entryPrice');
  assert.ok(proposal.takeProfit < proposal.entryPrice, 'SHORT takeProfit must be below entryPrice');
});

test('5. Deep Dive sees the FULL chart (360+ bars), includes Top-Down chain + Video/Doc rules, and proposes Pending LIMIT', () => {
  const bars1h = buildBullishUptrendWithFreshDemandZone(360, 3600);
  const report = runComprehensiveDeepDive({
    bars: bars1h,
    strategy,
    symbol: 'FX_IDC:EURUSD',
    timeframe: '1h',
    accountCapital: 50,
    riskPct: 1,
    pricescale: 100000,
  });
  assert.ok(report.plainTextSummary.includes('360 bars analyzed'), 'Deep Dive must analyze full chart bars');
  assert.ok((report.topDownChain?.length ?? 0) >= 3, 'Deep Dive must include Top-Down timeframe chain');
  assert.ok(report.documentVideoRulesSummary?.includes(strategy.name), 'Deep Dive must share strategy document/video rules');
  assert.ok(report.proposedSetup, 'Deep Dive should surface Pending Limit setup on fresh Demand zone');
  assert.equal(report.proposedSetup?.side, 'LONG');
  assert.equal(report.proposedSetup?.orderType, 'LIMIT');
});

test('6. Source-derived Break-Even defaults OFF when unspecified, activates when stipulated, and moves SL to entry + buffer', () => {
  const unspecifiedCfg = inferStrategyTrailingStopConfig(strategy);
  assert.equal(unspecifiedCfg.enabled, false, 'Break-Even must stay OFF when methodology does not stipulate it');
  assert.equal(unspecifiedCfg.mode, 'off');

  const stipulatedCfg = inferStrategyTrailingStopConfig({
    ...strategy,
    exitRules: ['Move stop loss to breakeven at 1.0R profit.', 'Target opposing HTF zone.'],
  });
  assert.equal(stipulatedCfg.enabled, true, 'Source-stipulated Break-Even must be enabled');
  assert.equal(stipulatedCfg.mode, 'breakeven_rr');
  assert.equal(stipulatedCfg.triggerRr, 1.0);

  const disabledCfg = inferStrategyTrailingStopConfig({
    ...strategy,
    exitRules: ['Static stop loss only, no break even.'],
  });
  assert.equal(disabledCfg.enabled, false);
  assert.equal(disabledCfg.mode, 'off');

  // LONG entry 1.1000, initial SL 1.0980 (risk = 0.0020). Bar hits 1.1024 (+1.2R) -> SL moves to Break-Even (>= 1.1000)
  const beRes = evaluateTrailingStopStep({
    side: 'LONG',
    entryPrice: 1.1000,
    initialStopLoss: 1.0980,
    currentStopLoss: 1.0980,
    bar: { time: 1750003600, open: 1.1005, high: 1.1024, low: 1.1002, close: 1.1020, volume: 1000 },
    recentBars: [],
    atr: 0.0012,
    config: stipulatedCfg,
    decimals: 5,
  });
  assert.equal(beRes.updated, true, 'SL should update at >= 1.0R');
  assert.equal(beRes.isBreakEvenMove, true, 'Should classify transition across entry as Break-Even move');
  assert.ok(beRes.newStopLoss >= 1.1000, `Expected BE SL >= 1.1000, got ${beRes.newStopLoss}`);
  assert.ok(beRes.update?.reason.includes('Break-Even'));
});

test('7. User-dictated backtest parameters: bare "run backtest" asks once; ANY follow-up answer immediately starts backtest', () => {
  const bare = interpretNaturalLanguageBacktestRequest('run backtest', {
    activeStrategy: strategy,
    fallbackSymbol: 'FX_IDC:EURUSD',
    fallbackTimeframe: '1h',
  });
  assert.equal(bare.shouldRun, true);
  assert.equal(bare.needsClarification, true, 'Bare "run backtest" must ask user once for lookback/amount');

  // Exact message from user screenshot 1
  const shot1 = interpretNaturalLanguageBacktestRequest(
    'The start capital should be $50. And I want to do backtesting of one month. Yeah, one month.',
    {
      activeStrategy: strategy,
      fallbackSymbol: 'FX_IDC:EURUSD',
      fallbackTimeframe: '4h',
    },
  );
  assert.equal(shot1.shouldRun, true);
  assert.equal(shot1.needsClarification, false, 'Must immediately launch on "$50 ... backtesting of one month"');
  assert.equal(shot1.capitalOverride, 50);
  assert.ok(Boolean(shot1.startDate), 'Must parse "of one month" into startDate');

  // Exact message from user screenshot 1b ("15 minutes")
  const shot1b = interpretNaturalLanguageBacktestRequest(
    'The start capital should be $50. And I want to do backtesting of one month. For market execution, I want it to be in the 15 minutes.',
    {
      activeStrategy: strategy,
      fallbackSymbol: 'FX_IDC:EURUSD',
      fallbackTimeframe: '4h',
    },
  );
  assert.equal(shot1b.shouldRun, true);
  assert.equal(shot1b.needsClarification, false);
  assert.equal(shot1b.capitalOverride, 50);
  assert.equal(shot1b.timeframe, '15m');
  assert.ok(Boolean(shot1b.startDate));

  // Exact follow-up from user screenshot 2 ("november 1st 2026" after AI asked)
  const shot2 = interpretNaturalLanguageBacktestRequest('november 1st 2026', {
    activeStrategy: strategy,
    fallbackSymbol: 'FX_IDC:EURUSD',
    fallbackTimeframe: '4h',
    history: [
      { role: 'user', content: 'The start capital should be $50. For market execution, I want it to be in the 15 minutes.' },
      { role: 'assistant', content: 'Before I press Replay and run the backtest for "Understanding Price Smart Money Strategy" on FX_IDC:EURUSD, please dictate how far back to start.' },
    ],
  });
  assert.equal(shot2.shouldRun, true, 'Follow-up date answer must trigger backtest immediately');
  assert.equal(shot2.needsClarification, false, 'Must NEVER ask another question after user answers');
  assert.equal(shot2.startDate, '2026-11-01');
  assert.equal(shot2.capitalOverride, 50);
  assert.equal(shot2.timeframe, '15m');
});

test('8. Full-history strategy indicator covers BOTH past historical zones and current market data', () => {
  const bars1h = buildBullishUptrendWithFreshDemandZone(420, 3600);
  const ha = analyzeHierarchicalMarketStructure(bars1h, {
    executionTimeframe: '1h',
    strategy,
    maxActiveZones: 45,
    maxHistoricalZones: 220,
    zoneMaxAgeBars: 600,
  });
  assert.ok(ha.zones.length >= 1, 'Expected zones detected across full chart');
  assert.ok(ha.allEvents.length >= 4, 'Expected BOS/CHoCH structure events across past and current bars');
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
