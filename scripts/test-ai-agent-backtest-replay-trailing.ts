/**
 * Comprehensive Verification Suite:
 * AI Backtesting Operationalizer, Video/Chart Avoid Regulations,
 * Causal Trailing Stop Engine, Deep Dive Analysis, and Autonomous Paper Auto-Trading.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_AI_TRAILING_STOP,
  evaluateAiAgentSignalOnBars,
  evaluateTrailingStopStep,
  extractAiAgentRegulations,
  operationalizeStrategyForAiAgent,
  runComprehensiveDeepDive,
} from '../src/lib/aiTradingAgent';
import {
  buildCanonicalStrategyIR,
  executeCanonicalBacktest,
} from '../src/lib/canonicalStrategyIR';
import { runStrategyBacktest } from '../server/backtestEngine';
import { routeCognitiveIntent } from '../server/intentRouter';
import {
  evaluatePaperSessionOnBars,
  listPaperOrders,
  resetPaperTradingStoreForTests,
  startPaperTradingSession,
} from '../server/paperTradingRuntime';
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
    console.error('        ', err instanceof Error ? err.stack || err.message : err);
  }
}

/**
 * Exact reproduction of the user's real YouTube video strategy from the screenshot:
 * "Understanding Price - Supply & Demand Structure Strategy" (4H)
 * that previously failed with:
 *   Backtest blocked: Exact numerical pip buffers for stop loss placement.
 */
function makeScreenshotSupplyDemandVideoStrategy(): TradingStrategy {
  return {
    id: 'strat-understanding-price-sd',
    ownerId: 'user-demo',
    docId: 'doc-yt-fg-kBYiChK4',
    traderId: 'trd-understanding-price',
    traderName: 'Understanding Price',
    name: 'Understanding Price - Supply & Demand Structure Strategy',
    sourceLabel: 'YouTube: Understanding Price Masterclass',
    methodology: 'Supply & Demand Market Structure, Order Flow & Liquidity Sweeps',
    timeframe: '4h',
    preferredSymbols: ['FX_IDC:EURUSD'],
    preferredSessions: ['london', 'new_york'],
    engineType: 'price_action',
    params: {
      fastPeriod: 12,
      slowPeriod: 26,
      rsiPeriod: 14,
      rsiOverbought: 70,
      rsiOversold: 30,
      stopLossAtrMult: 1.5,
      takeProfitRr: 2.0,
      riskPerTradePct: 0.6,
    },
    entryRules: [
      'Identify market context and seller or buyer control through impulse and corrective phase comparisons (Video 04:45)',
      'Look for retests of fresh supply or demand zones supported by underlying order flow context (Video 02:06)',
    ],
    exitRules: [
      'Place stop-loss just above supply zone or below demand zone (Video 02:56)',
      'Target prior structural swing lows or highs based on market structure (Video 02:56)',
    ],
    description:
      'Pure price action Supply & Demand structure strategy trading fresh zones aligned with HTF trend after liquidity sweeps.',
    isActive: true,
    strategyVersion: 1,
    executionRestricted: true,
    compilerSpec: {
      learning_stage: '02_SPEC_PENDING',
      explicit_entry_rules: [
        {
          id: 'E1',
          description: 'Enter on retest of fresh Supply or Demand zone in direction of HTF trend.',
          source_citation: 'Video 02:06',
          status: 'EXPLICIT',
        },
      ],
      explicit_exit_rules: [
        {
          id: 'X1',
          description: 'Extend take-profit to prior structural lows or highs.',
          source_citation: 'Video 02:56',
          status: 'EXPLICIT',
        },
      ],
      risk_management_rules: [
        {
          id: 'R1',
          description: 'Place stop-loss just above supply zone or below demand zone.',
          source_citation: 'Video 02:56',
          status: 'EXPLICIT',
        },
      ],
      avoid_conditions: [
        {
          id: 'AV1',
          description: 'Never trade supply and demand zones against the established market trend.',
          source_citation: 'Video 14:20',
          status: 'EXPLICIT',
        },
        {
          id: 'AV2',
          description:
            'Do not trade a supply or demand zone that has already been hit multiple times (zone failure concept).',
          source_citation: 'Video 18:10',
          status: 'EXPLICIT',
        },
        {
          id: 'AV3',
          description:
            'Never sell beneath equal highs or buy above equal lows; wait for these levels to be swept.',
          source_citation: 'Video 22:05',
          status: 'EXPLICIT',
        },
      ],
      pre_entry_checklist: [
        'Verify HTF trend alignment',
        'Confirm zone is fresh (not mitigated multiple times)',
        'Check for unswept equal highs/lows before placing order',
      ],
      risk_reward_ratio: 'UNSPECIFIED_EXPLICIT_RULE',
      unspecified_rules: ['Exact numerical pip buffers for stop loss placement.'],
      golden_examples: [],
      visual_style: [],
      evidence_profile: {
        access_level: 'full_video_multimodal',
        is_complete: true,
        has_transcript: true,
        transcript_chars: 14000,
        has_storyboard: false,
        frame_count: 36,
        keyframe_count: 0,
        has_chapters: true,
        has_user_notes: false,
        citation_coverage_pct: 100,
        timestamp_citations_found: 12,
        limitations: [],
        verification_note: 'Verified native Gemini multimodal video analysis (100% coverage).',
      },
      parameter_origins: {
        risk_reward_ratio: 'unresolved',
        stop_loss_rule: 'source_derived',
        take_profit_rule: 'source_derived',
        session_filter: 'source_derived',
        timeframe: 'source_derived',
      },
      executable_logic: {
        direction: 'both',
        execution_mode: 'ordered_sequence',
        session_filter: [],
        indicators: [],
        long_conditions: [],
        short_conditions: [],
        stop_loss_rule: {
          mode: 'zone_edge',
          value: 0,
          description: 'Place stop-loss inside or just above the highlighted supply zone.',
          source_citation: 'Video 02:56',
        },
        take_profit_rule: {
          mode: 'opposing_swing',
          value: 0,
          description: 'Extend take-profit to prior structural lows.',
          source_citation: 'Video 02:56',
        },
        fidelity_status: 'PARTIAL_RULES_NEED_CLARIFICATION',
        missing_details: [
          'Exact numerical pip buffers for stop loss placement.',
          'Stop-loss mode "zone_edge" is missing required parameters: zone_source, zone_buffer_atr.',
          'Invalid take_profit_rule.value (0): must be a positive finite number.',
        ],
      },
    },
    createdAt: '2026-12-30T00:00:00Z',
    updatedAt: '2026-12-30T00:00:00Z',
  };
}

function makeThumbnailOnlyBlockedStrategy(): TradingStrategy {
  return {
    id: 'strat-thumbnail-blocked',
    ownerId: 'user-demo',
    docId: 'doc-thumb',
    name: 'Unreadable Thumbnail Strategy',
    sourceLabel: 'YouTube thumbnail',
    methodology: 'Unknown',
    timeframe: '1h',
    preferredSymbols: ['FX_IDC:EURUSD'],
    preferredSessions: ['london'],
    engineType: 'price_action',
    params: {
      fastPeriod: 12,
      slowPeriod: 26,
      rsiPeriod: 14,
      rsiOverbought: 70,
      rsiOversold: 30,
      stopLossAtrMult: 1.5,
      takeProfitRr: 2,
      riskPerTradePct: 1,
    },
    entryRules: [],
    exitRules: [],
    description: '',
    isActive: true,
    executionRestricted: true,
    compilerSpec: {
      explicit_entry_rules: [],
      explicit_exit_rules: [],
      risk_management_rules: [],
      unspecified_rules: ['Video was inaccessible'],
      golden_examples: [],
      visual_style: [],
      evidence_profile: {
        access_level: 'thumbnail_only',
        is_complete: false,
        has_transcript: false,
        transcript_chars: 0,
        has_storyboard: false,
        frame_count: 1,
        keyframe_count: 0,
        has_chapters: false,
        has_user_notes: false,
        citation_coverage_pct: 0,
        timestamp_citations_found: 0,
        limitations: ['Thumbnail only'],
        verification_note: 'Only thumbnail accessible.',
      },
    },
    createdAt: '2026-12-30T00:00:00Z',
    updatedAt: '2026-12-30T00:00:00Z',
  };
}

function makeStructuredTrendingBars(count = 260, stepSec = 14400): OHLCVBar[] {
  const bars: OHLCVBar[] = [];
  const startEpoch = Math.floor(Date.parse('2026-06-01T00:00:00Z') / 1000);
  let price = 1.12;
  for (let i = 0; i < count; i++) {
    // Realistic 36-bar Supply & Demand downtrend cycle:
    // 8 bars steady climb to form a clean swing high pivot,
    // 8 bars strong impulsive drop creating a fresh Supply Zone + BOS,
    // 8 bars corrective rally right back into the Supply Zone origin with upper wick rejection,
    // 12 bars continuation selloff
    const cycle = i % 36;
    let delta = 0;
    let extraHighWick = 0.0004 + (i % 3) * 0.0001;
    let extraLowWick = 0.0004 + ((i + 1) % 3) * 0.0001;
    if (cycle < 8) {
      delta = 0.0011;
      if (cycle === 7) extraHighWick = 0.0015; // crisp unique swing high apex
    } else if (cycle < 16) {
      delta = -0.0024; // strong impulsive drop away from swing high pivot (-0.0192)
      if (cycle === 15) extraLowWick = 0.0015; // crisp unique swing low trough
    } else if (cycle < 23) {
      delta = 0.0026; // retracement right back into the Supply Zone origin (+0.0182)
    } else if (cycle === 23) {
      delta = -0.0022; // bearish rejection candle inside the supply zone!
      extraHighWick = 0.0018;
    } else {
      delta = -0.0016; // continuation lower
    }

    const open = price;
    const close = Number((price + delta).toFixed(5));
    const high = Number((Math.max(open, close) + extraHighWick).toFixed(5));
    const low = Number((Math.min(open, close) - extraLowWick).toFixed(5));
    bars.push({
      time: startEpoch + i * stepSec,
      open,
      high,
      low,
      close,
      volume: 1500 + (i % 6) * 200,
    });
    price = close;
  }
  return bars;
}

function makeEmaStrategyWithTrail(): TradingStrategy {
  return {
    id: 'strat-ema-trail',
    ownerId: 'user-demo',
    docId: 'doc-ema',
    name: 'EMA Momentum with Trailing Stop',
    sourceLabel: 'Internal Spec',
    methodology: 'EMA Crossover',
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
      stopLossAtrMult: 1.2,
      takeProfitRr: 4.0,
      riskPerTradePct: 1.0,
    },
    entryRules: ['Fast EMA(5) crosses Slow EMA(12)'],
    exitRules: ['1.2x ATR SL, 4R TP, trail stop to BE at 1R'],
    description: 'EMA crossover strategy used to verify causal trailing stop tightening.',
    isActive: true,
    executionRestricted: false,
    compilerSpec: {
      explicit_entry_rules: [{ id: 'E1', description: 'EMA 5/12 cross', source_citation: 'Spec 1', status: 'EXPLICIT' }],
      explicit_exit_rules: [{ id: 'X1', description: 'TP 4R + BE trail', source_citation: 'Spec 2', status: 'EXPLICIT' }],
      risk_management_rules: [{ id: 'R1', description: '1.2x ATR SL', source_citation: 'Spec 2', status: 'EXPLICIT' }],
      unspecified_rules: [],
      golden_examples: [],
      visual_style: [],
      evidence_profile: {
        access_level: 'document_full',
        is_complete: true,
        has_transcript: true,
        transcript_chars: 500,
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
        session_filter: [],
        indicators: [
          { type: 'ema', period: 5, source_citation: 'Spec 1' },
          { type: 'ema', period: 12, source_citation: 'Spec 1' },
        ],
        long_conditions: [
          { type: 'ema_cross_up', label: 'EMA 5/12 Cross Up', fast: 5, slow: 12, source_citation: 'Spec 1' },
        ],
        short_conditions: [
          { type: 'ema_cross_down', label: 'EMA 5/12 Cross Down', fast: 5, slow: 12, source_citation: 'Spec 1' },
        ],
        stop_loss_rule: { mode: 'atr_multiple', value: 1.2, description: '1.2x ATR SL', source_citation: 'Spec 2' },
        take_profit_rule: { mode: 'fixed_rr', value: 4.0, description: '4R target', source_citation: 'Spec 2' },
        fidelity_status: 'EXACT_COMPILED',
        missing_details: [],
      },
    },
    createdAt: '2026-12-30T00:00:00Z',
    updatedAt: '2026-12-30T00:00:00Z',
  };
}

async function runAll() {
  console.log('\n=== AI Trading Agent: Backtest Unblocker, Regulations, Trailing Stop, Deep Dive & Auto-Trade ===\n');

  const sdStrategy = makeScreenshotSupplyDemandVideoStrategy();
  const thumbStrategy = makeThumbnailOnlyBlockedStrategy();
  const bars4h = makeStructuredTrendingBars(260, 14400);
  const bars1d = makeStructuredTrendingBars(90, 86400);

  await test('1. Extracts all 3 video avoid regulations (Trend Alignment, Fresh Zones, EQH/EQL Sweep)', () => {
    const regs = extractAiAgentRegulations(sdStrategy);
    assert.equal(regs.forbidCounterTrend, true);
    assert.equal(regs.forbidMultiTouchZones, true);
    assert.equal(regs.forbidUnSweptEqualLevels, true);
    assert.ok(regs.activeRegulationDescriptions.length >= 3);
  });

  await test('2. Operationalizes real YouTube S&D strategy cleanly (unblocks "Exact numerical pip buffers")', () => {
    const op = operationalizeStrategyForAiAgent(sdStrategy, '4h');
    assert.equal(op.ok, true, op.profile.cannotOperationalizeReason);
    assert.equal(op.profile.wasAutoOperationalized, true);
    assert.ok(op.profile.calibrationsApplied.length > 0);
    const ir = buildCanonicalStrategyIR(op.resolvedStrategy);
    assert.equal(ir.blocked, false, `IR unexpectedly blocked: ${ir.blockedReasons.join('; ')}`);
    assert.ok(ir.longConditions.length > 0 && ir.shortConditions.length > 0);
    assert.equal(ir.stopLoss.mode, 'zone_edge');
    assert.ok(ir.stopLoss.zone_buffer_atr !== undefined && ir.stopLoss.zone_buffer_atr >= 0);
    assert.ok(ir.takeProfit.value > 0);
  });

  await test('3. Refuses to operationalize thumbnail_only / ruleless strategies (anti-fabrication intact)', () => {
    const op = operationalizeStrategyForAiAgent(thumbStrategy, '1h');
    assert.equal(op.ok, false);
    assert.ok(op.profile.cannotOperationalizeReason?.includes('thumbnail_only'));
  });

  await test('4. Backtest executes user Supply & Demand video strategy cleanly with AI Agent mode + trailing stop', async () => {
    const bt = await runStrategyBacktest({
      strategy: sdStrategy,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '4h',
      initialCapital: 200,
      riskPerTradePct: 0.6,
      timezone: 'America/New_York',
      activeSessions: ['london', 'new_york'],
      enforceSessionSchedule: false,
      maxTradesPerDay: 5,
      barsOverride: bars4h,
      htfBarsOverride: bars1d,
      useAiAgentMode: true,
      trailingStop: DEFAULT_AI_TRAILING_STOP,
    });
    assert.equal(bt.status, 'COMPLETED', `Expected COMPLETED, got ${bt.status}: ${bt.verdictReason}`);
    assert.ok(bt.totalTrades > 0, `Expected trades > 0 on structured trending bars, got ${bt.totalTrades}`);
    assert.equal(bt.initialCapital, 200);
  });

  await test('5. Causal Trailing Stop monotonically tightens SL and triggers TRAILING_STOP exit', () => {
    const bar1: OHLCVBar = { time: 1000, open: 1.1, high: 1.112, low: 1.099, close: 1.111, volume: 100 };
    const recent: OHLCVBar[] = [
      { time: 700, open: 1.098, high: 1.101, low: 1.097, close: 1.1, volume: 100 },
      { time: 800, open: 1.1, high: 1.105, low: 1.099, close: 1.104, volume: 100 },
      { time: 900, open: 1.104, high: 1.109, low: 1.103, close: 1.108, volume: 100 },
      bar1,
    ];
    const step = evaluateTrailingStopStep({
      side: 'LONG',
      entryPrice: 1.1,
      initialStopLoss: 1.09,
      currentStopLoss: 1.09,
      bar: bar1,
      recentBars: recent,
      atr: 0.004,
      config: { enabled: true, mode: 'breakeven_rr', triggerRr: 1.0, lockRr: 0.1 },
      decimals: 5,
    });
    assert.equal(step.updated, true);
    assert.ok(step.newStopLoss > 1.1, `Expected SL above entry (BE+lock), got ${step.newStopLoss}`);

    // Verify canonical backtester honors trailingStop and emits TRAILING_STOP exits
    const emaStrat = makeEmaStrategyWithTrail();
    const waveBars: OHLCVBar[] = [];
    let p = 1.1;
    const t0 = 1766000000;
    for (let i = 0; i < 160; i++) {
      // Strong rallies followed by sharp pullbacks so price hits >1.5R then pulls back into trailed SL
      const phase = i % 32;
      const move = phase < 12 ? 0.0018 : phase < 20 ? -0.0016 : phase < 26 ? -0.0012 : 0.0014;
      const o = p;
      const c = Number((p + move).toFixed(5));
      waveBars.push({
        time: t0 + i * 3600,
        open: o,
        high: Number((Math.max(o, c) + 0.001).toFixed(5)),
        low: Number((Math.min(o, c) - 0.001).toFixed(5)),
        close: c,
        volume: 1200,
      });
      p = c;
    }
    const irWithTrail = buildCanonicalStrategyIR(emaStrat, {
      assumptions: {
        trailingStop: { enabled: true, mode: 'breakeven_rr', triggerRr: 1.0, lockRr: 0.15 },
      },
    });
    const btTrail = executeCanonicalBacktest(waveBars, irWithTrail, 'FX_IDC:EURUSD');
    assert.equal(btTrail.status, 'COMPLETED');
    assert.ok(btTrail.totalTrades > 0);
    const trailedExits = btTrail.trades.filter((t) => t.exitReason === 'TRAILING_STOP' || t.trailingStopTriggered);
    assert.ok(trailedExits.length > 0, 'Expected at least one trade to tighten its stop via trailing stop');
  });

  await test('6. Comprehensive Deep Dive produces MTF structure, zones, regulations, confluence, and chart drawings', () => {
    const report = runComprehensiveDeepDive({
      bars: bars4h,
      htfBars: bars1d,
      strategy: sdStrategy,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '4h',
      accountCapital: 200,
      riskPct: 0.6,
      pricescale: 100000,
    });
    assert.equal(report.symbol, 'FX_IDC:EURUSD');
    assert.equal(report.timeframe, '4h');
    assert.ok(report.confluenceScore >= 10 && report.confluenceScore <= 98);
    assert.ok(report.complianceChecks.length >= 4);
    assert.ok(report.plainTextSummary.includes('Deep Dive Analysis'));
    assert.ok(report.plainTextSummary.includes('Multi-Timeframe Structure'));
    assert.ok(report.recommendedDrawings.length > 0, 'Expected Deep Dive to plot analytical chart drawings');
  });

  await test('7. Autonomous Server Paper-Trading activates on YouTube S&D strategy with useAiAgentMode & trailing stop', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stratview-ai-agent-p4-'));
    resetPaperTradingStoreForTests(tmpDir);
    const started = startPaperTradingSession({
      ownerId: 'user-demo',
      strategy: sdStrategy,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '4h',
      useAiAgentMode: true,
      trailingStop: DEFAULT_AI_TRAILING_STOP,
      riskConfig: { initialCapital: 200, riskPerTradePct: 0.6 },
    });
    assert.equal(started.ok, true, !started.ok ? started.error : '');
    if (started.ok) {
      assert.equal(started.session.status, 'ACTIVE');
      assert.equal(started.session.riskConfig.trailingStop?.enabled, true);
      const tick = evaluatePaperSessionOnBars(started.session.id, 'user-demo', bars4h, {
        nowEpochSec: bars4h[bars4h.length - 1].time + 60,
      });
      assert.ok(tick !== null);
      assert.equal(tick!.session.status, 'ACTIVE');
      assert.ok(Array.isArray(listPaperOrders('user-demo', started.session.id)));
    }
    // Thumbnail-only strategy still refused even with useAiAgentMode=true
    const blockedStart = startPaperTradingSession({
      ownerId: 'user-demo',
      strategy: thumbStrategy,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '1h',
      useAiAgentMode: true,
    });
    assert.equal(blockedStart.ok, false);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  await test('8. AI Signal Evaluator returns position & zone drawings and respects strict causality', () => {
    let foundSignal = false;
    for (let i = 60; i < bars4h.length; i++) {
      const res = evaluateAiAgentSignalOnBars({
        visibleBars: bars4h.slice(0, i + 1),
        htfBars: bars1d,
        strategy: sdStrategy,
        symbol: 'FX_IDC:EURUSD',
        timeframe: '4h',
        accountCapital: 200,
        riskPct: 0.6,
        decimals: 5,
      });
      if (res.signal) {
        foundSignal = true;
        assert.ok(
          res.signal.recommendedDrawings.some((d) => d.tool === 'long_pos' || d.tool === 'short_pos'),
          'Expected Long/Short Position drawing tool in signal recommendations',
        );
        break;
      }
    }
    assert.equal(foundSignal, true, 'Expected at least one qualifying causal setup on trending S&D bars');
  });

  await test('9. Intent Router routes Deep Dive & Backtest requests accurately', () => {
    const divePlan = routeCognitiveIntent({
      message: 'Perform a deep dive on EURUSD 4h',
      activeStrategy: sdStrategy,
      strategies: [sdStrategy],
      currentSymbol: 'FX_IDC:EURUSD',
      currentTimeframe: '4h',
    });
    assert.equal(divePlan.taskKind, 'MARKET_ANALYSIS');
    assert.ok(divePlan.reason.includes('Deep Dive'));

    const btPlan = routeCognitiveIntent({
      message: 'Do back testing.',
      activeStrategy: sdStrategy,
      strategies: [sdStrategy],
      currentSymbol: 'FX_IDC:EURUSD',
      currentTimeframe: '4h',
    });
    assert.equal(btPlan.taskKind, 'BACKTEST_EXECUTION');
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

void runAll();
