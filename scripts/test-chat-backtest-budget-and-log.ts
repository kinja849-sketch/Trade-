/**
 * Verification Suite:
 * Chat Backtesting Fast-Path (Zero Serverless Timeout), Exact Small Budget ($50) Propagation,
 * Natural-Language One-Month / History Inheritance, and Trade Execution Log Generation.
 */
import assert from 'node:assert/strict';
import {
  MIN_BACKTEST_CAPITAL,
  interpretNaturalLanguageBacktestRequest,
  resolveAccountCapital,
  resolveUnifiedBacktestConfig,
} from '../src/lib/backtestConfig';
import { buildCanonicalStrategyIR } from '../src/lib/canonicalStrategyIR';
import { formatBacktestExecutionLog } from '../src/lib/backtestLogFormatter';
import { runStrategyBacktest } from '../server/backtestEngine';
import { runOrchestratedChatTurn } from '../server/multiAgentOrchestrator';
import type { OHLCVBar, TradingSettings, TradingStrategy } from '../src/types/trading';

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

function makeBars(count = 720, stepSec = 3600): OHLCVBar[] {
  const bars: OHLCVBar[] = [];
  const endEpoch = Math.floor(Date.parse('2026-12-31T12:00:00Z') / 1000);
  const startEpoch = endEpoch - count * stepSec;
  let price = 1.1;
  for (let i = 0; i < count; i++) {
    const cycle = i % 36;
    let delta = 0;
    let extraH = 0.0004;
    let extraL = 0.0004;
    if (cycle < 8) {
      delta = 0.0009;
      if (cycle === 7) extraH = 0.0014;
    } else if (cycle < 16) {
      delta = -0.002;
      if (cycle === 15) extraL = 0.0014;
    } else if (cycle < 23) {
      delta = 0.0021;
    } else if (cycle === 23) {
      delta = -0.0018;
      extraH = 0.0015;
    } else {
      delta = -0.0012;
    }
    const open = price;
    const close = Number((price + delta).toFixed(5));
    const high = Number((Math.max(open, close) + extraH).toFixed(5));
    const low = Number((Math.min(open, close) - extraL).toFixed(5));
    bars.push({
      time: startEpoch + i * stepSec,
      open,
      high,
      low,
      close,
      volume: 1000,
    });
    price = close;
  }
  return bars;
}

const SAMPLE_SD_STRATEGY: TradingStrategy = {
  id: 'strat-sd-50',
  ownerId: 'user-kin',
  docId: 'doc-sd',
  traderId: 'trd-up',
  traderName: 'Understanding Price',
  name: 'Understanding Price - Supply & Demand Structure Strategy',
  sourceLabel: 'YouTube Masterclass',
  methodology: 'Supply & Demand Structure',
  timeframe: '1h',
  preferredSymbols: ['OANDA:EURUSD'],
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
    'Enter on retest of fresh unmitigated supply or demand zone aligned with HTF trend (Video 02:06)',
  ],
  exitRules: [
    'Place stop-loss just beyond zone edge and target opposing structural swing or 1:2 RR (Video 02:56)',
  ],
  description: 'Supply & Demand structure strategy.',
  isActive: true,
  strategyVersion: 1,
  executionRestricted: true,
  compilerSpec: {
    learning_stage: '02_SPEC_PENDING',
    explicit_entry_rules: [
      { id: 'E1', description: 'Enter on retest of fresh Supply or Demand zone', source_citation: 'Video 02:06', status: 'EXPLICIT' },
    ],
    explicit_exit_rules: [
      { id: 'X1', description: 'Target prior structural swing lows or highs', source_citation: 'Video 02:56', status: 'EXPLICIT' },
    ],
    risk_management_rules: [
      { id: 'R1', description: 'Place stop-loss just beyond zone edge', source_citation: 'Video 02:56', status: 'EXPLICIT' },
    ],
    avoid_conditions: [
      { id: 'AV1', description: 'Never trade against the established market trend.', source_citation: 'Video 14:20', status: 'EXPLICIT' },
      { id: 'AV2', description: 'Do not trade a zone already hit multiple times.', source_citation: 'Video 18:10', status: 'EXPLICIT' },
    ],
    pre_entry_checklist: ['Check trend alignment', 'Check fresh zone'],
    risk_reward_ratio: '1:2',
    unspecified_rules: [],
    golden_examples: [],
    visual_style: [],
    evidence_profile: {
      access_level: 'full_video_multimodal',
      is_complete: true,
      has_transcript: true,
      transcript_chars: 12000,
      has_storyboard: false,
      frame_count: 24,
      keyframe_count: 0,
      has_chapters: true,
      has_user_notes: false,
      citation_coverage_pct: 100,
      timestamp_citations_found: 10,
      limitations: [],
      verification_note: 'Complete multimodal video analysis.',
    },
    executable_logic: {
      direction: 'both',
      execution_mode: 'all_conditions',
      session_filter: [],
      indicators: [],
      long_conditions: [],
      short_conditions: [],
      stop_loss_rule: { mode: 'zone_edge', value: 0, description: 'SL beyond zone', source_citation: 'Video 02:56' },
      take_profit_rule: { mode: 'opposing_swing', value: 0, description: 'Opposing swing TP', source_citation: 'Video 02:56' },
      fidelity_status: 'PARTIAL_RULES_NEED_CLARIFICATION',
      missing_details: [],
    },
  },
  createdAt: '2026-12-30T00:00:00Z',
  updatedAt: '2026-12-30T00:00:00Z',
};

const BASE_SETTINGS: TradingSettings = {
  maxTradesPerDay: 5,
  tradingFrequency: 'intraday',
  allowedMarkets: ['forex', 'metals', 'crypto', 'stocks', 'futures'],
  allowedSymbols: [],
  region: 'America/New_York',
  timezone: 'America/New_York',
  activeSessions: ['london', 'new_york'],
  enforceSessionSchedule: false,
  riskPerTradePct: 0.6,
};

async function main() {
  console.log('\n=== Chat Backtest Budget ($50), Fast-Path Orchestrator & Execution Log Tests ===');

  await test('1. Small $50 budget is honored everywhere (not clamped to $100 or reset to $10,000)', () => {
    assert.ok(MIN_BACKTEST_CAPITAL <= 10, `MIN_BACKTEST_CAPITAL should be <= 10, got ${MIN_BACKTEST_CAPITAL}`);
    const fromProfile = resolveAccountCapital({ fictionalCapital: 50 });
    assert.equal(fromProfile.initialCapital, 50);
    assert.equal(fromProfile.source, 'user_profile');

    const unified = resolveUnifiedBacktestConfig({
      strategy: SAMPLE_SD_STRATEGY,
      traderProfile: { fictionalCapital: 50, riskPerTradePct: 0.6 },
      settings: BASE_SETTINGS,
    });
    assert.equal(unified.initialCapital, 50);
    assert.equal(unified.riskPerTradePct, 0.6);

    const ir = buildCanonicalStrategyIR(SAMPLE_SD_STRATEGY, { assumptions: { initialCapital: 50 } });
    assert.equal(ir.assumptions.initialCapital, 50);
  });

  await test('2. NL parser understands "starting one month ago", "$50 budget", "practice session", and inherits context on "Back test."', () => {
    const now = new Date('2026-12-31T12:00:00Z');
    const p1 = interpretNaturalLanguageBacktestRequest(
      'Start a practice session starting exactly one month ago with a $50 starting budget and 0.6% risk',
      {
        activeStrategy: SAMPLE_SD_STRATEGY,
        strategies: [SAMPLE_SD_STRATEGY],
        fallbackSymbol: 'OANDA:EURUSD',
        fallbackTimeframe: '1h',
        nowDate: now,
      },
    );
    assert.equal(p1.shouldRun, true);
    assert.equal(p1.startDate, '2026-12-01');
    assert.equal(p1.endDate, '2026-12-31');
    assert.equal(p1.capitalOverride, 50);
    assert.equal(p1.riskOverridePct, 0.6);
    assert.equal(p1.wantsReplay, true);

    const pFollowUp = interpretNaturalLanguageBacktestRequest('Back test.', {
      activeStrategy: SAMPLE_SD_STRATEGY,
      strategies: [SAMPLE_SD_STRATEGY],
      fallbackSymbol: 'OANDA:EURUSD',
      fallbackTimeframe: '1h',
      nowDate: now,
      history: [
        {
          role: 'assistant',
          content:
            'Initializing practice session starting exactly one month ago on OANDA:EURUSD with a $50 starting budget, managing risk at 0.6 percent per trade.',
        },
      ],
    });
    assert.equal(pFollowUp.shouldRun, true);
    assert.equal(pFollowUp.startDate, '2026-12-01');
    assert.equal(pFollowUp.endDate, '2026-12-31');
    assert.equal(pFollowUp.capitalOverride, 50);
    assert.equal(pFollowUp.riskOverridePct, 0.6);
  });

  await test('3. 1-month $50 backtest runs cleanly and fast-path chat orchestrator returns immediately without calling 8-agent LLM pipeline', async () => {
    const bars = makeBars(720, 3600);
    const bt = await runStrategyBacktest({
      strategy: SAMPLE_SD_STRATEGY,
      symbol: 'OANDA:EURUSD',
      timeframe: '1h',
      initialCapital: 50,
      riskPerTradePct: 0.6,
      timezone: 'America/New_York',
      activeSessions: ['london', 'new_york'],
      enforceSessionSchedule: false,
      maxTradesPerDay: 5,
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      barsOverride: bars,
      useAiAgentMode: true,
    });

    assert.equal(bt.status, 'COMPLETED');
    assert.equal(bt.initialCapital, 50);
    assert.equal(bt.configUsed?.initialCapital, 50);
    assert.equal(bt.configUsed?.riskPerTradePct, 0.6);
    assert.ok(bt.totalTrades > 0, `Expected trades on 1-month structured EURUSD bars, got ${bt.totalTrades}`);

    let llmCalls = 0;
    const t0 = Date.now();
    const orchRes = await runOrchestratedChatTurn({
      message: 'Back test.',
      history: [],
      symbol: 'OANDA:EURUSD',
      timeframe: '1h',
      bars,
      activeStrategy: SAMPLE_SD_STRATEGY,
      strategies: [SAMPLE_SD_STRATEGY],
      settings: BASE_SETTINGS,
      traderProfile: { fictionalCapital: 50, riskPerTradePct: 0.6 },
      tradesTodayCount: 0,
      openTradesCount: 0,
      latestBacktest: null,
      executedBacktest: bt,
      marketAnalysis: {
        symbol: 'OANDA:EURUSD',
        timeframe: '1h',
        windowStart: '2026-12-01',
        windowEnd: '2026-12-31',
        barsCount: bars.length,
        currentPrice: bars[bars.length - 1].close,
        periodChangePct: -1.5,
        periodHigh: 1.12,
        periodLow: 1.05,
        rangePositionPct: 30,
        trend: 'Downtrend',
        trendStrength: 'Strong',
        ema20: 1.07,
        ema50: 1.08,
        rsi14: 44,
        atr14: 0.002,
        atrPct: 0.2,
        macdHistogram: -0.0001,
        supportLevels: [1.05],
        resistanceLevels: [1.09],
        detectedPatterns: [],
        sessionVolatility: { asianAvgRangePct: 0.2, londonAvgRangePct: 0.4, newYorkAvgRangePct: 0.4 },
        opportunitySummary: 'Downtrend',
        dataSource: 'historical_model',
      },
      sessionStatus: {
        region: 'America/New_York',
        timezone: 'America/New_York',
        localTimeFormatted: '10:00 AM',
        tradeDateLocal: '2026-12-31',
        activeSessionIds: ['london', 'new_york'],
        currentPrimarySession: 'new_york',
        isWithinUserSchedule: true,
        windows: [],
        marketHours: {
          forex: { market: 'forex', isOpen: true, state: 'OPEN', label: 'Open', reason: '24/5', regularHoursLocal: '24h', nextChangeLabel: 'Fri' },
          crypto: { market: 'crypto', isOpen: true, state: 'OPEN', label: 'Open', reason: '24/7', regularHoursLocal: '24h', nextChangeLabel: 'Always' },
          stocks: { market: 'stocks', isOpen: true, state: 'OPEN', label: 'Open', reason: 'RTH', regularHoursLocal: '09:30-16:00', nextChangeLabel: '16:00' },
          metals: { market: 'metals', isOpen: true, state: 'OPEN', label: 'Open', reason: '23/5', regularHoursLocal: '23h', nextChangeLabel: '17:00' },
          futures: { market: 'futures', isOpen: true, state: 'OPEN', label: 'Open', reason: '23/5', regularHoursLocal: '23h', nextChangeLabel: '17:00' },
        },
      },
      behaviorReport: {
        retentionEnabled: true,
        totalAnalyzedTrades: 0,
        detectedStyle: 'intraday',
        trendAlignmentRatePct: 100,
        avgPlannedRr: 2,
        prematureExitRatePct: 0,
        overtradingDaysCount: 0,
        sessionWinRates: {
          asian: { trades: 0, winRate: 0, pnl: 0 },
          london: { trades: 0, winRate: 0, pnl: 0 },
          new_york: { trades: 0, winRate: 0, pnl: 0 },
          off_hours: { trades: 0, winRate: 0, pnl: 0 },
        },
        observations: [],
        recommendedAdjustments: [],
      },
      adapter: {
        async invokeStructured() {
          llmCalls += 1;
          throw new Error('Should NOT invoke slow 8-agent LLM pipeline for completed backtest!');
        },
      },
    });
    const elapsedMs = Date.now() - t0;
    assert.equal(llmCalls, 0, 'Fast-path completed backtest must make 0 redundant LLM calls');
    assert.ok(elapsedMs < 1000, `Fast-path should finish in <1000ms, took ${elapsedMs}ms`);
    assert.equal(orchRes.backtestResult?.initialCapital, 50);
    assert.ok(orchRes.reply.includes('$50'), `Expected $50 budget in reply, got: ${orchRes.reply}`);
    assert.ok(orchRes.reply.includes('Execution Log'), 'Reply should point to Execution Log');

    const logText = formatBacktestExecutionLog(bt);
    assert.ok(logText.includes('STRATVIEW TRADE EXECUTION LOG'));
    assert.ok(logText.includes('Starting Budget     : $50.00'));
    assert.ok(logText.includes('[TRADE #1]'));
    assert.ok(logText.includes('Rule Audit'));
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main();
