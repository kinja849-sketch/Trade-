/**
 * Phase P2 — Intent & Cognitive Routing (Section 4), Persistent Cognitive Memory
 * (Section 9), and Strategy Fingerprinting & Methodology Recognition (Section 10)
 * Deterministic Acceptance Tests.
 */
import assert from 'node:assert/strict';
import { routeCognitiveIntent } from '../server/intentRouter';
import {
  compareStrategyAgainstLibrary,
  computeStrategyOperationalFingerprint,
} from '../server/strategyFingerprinter';
import { assembleCognitiveMemory } from '../server/cognitiveMemory';
import { runOrchestratedChatTurn } from '../server/multiAgentOrchestrator';
import { TRADINGVIEW_SYMBOLS } from '../server/marketData';
import type { AgentModelAdapter } from '../server/phase2cAgents';
import type {
  BacktestResult,
  KnowledgeDocument,
  MarketAnalysisReport,
  OHLCVBar,
  SessionStatusSnapshot,
  TraderBehaviorReport,
  TraderMethodologyProfile,
  TradingSettings,
  TradingStrategy,
} from '../src/types/trading';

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

const TRADER_A: TraderMethodologyProfile = {
  id: 'trd-smart-risk-aaa',
  ownerId: 'user-1',
  displayName: 'Smart Risk',
  slug: 'smart-risk',
  summary: 'Supply & demand top-down methodology using body-close BOS.',
  terminologyGlossary: [
    {
      term: 'BOS',
      definition: 'Break of Structure requires a confirmed candle body close beyond the protected swing.',
      sourceId: 'doc-a1',
      sourceCitation: 'Video 04:15',
      status: 'DEFINED',
    },
    {
      term: 'CE',
      definition: 'Consequent Encroachment (50% midpoint of an unmitigated imbalance).',
      sourceId: 'doc-a1',
      sourceCitation: 'Video 08:30',
      status: 'DEFINED',
    },
  ],
  sourceDocIds: ['doc-a1', 'doc-a2'],
  strategyIds: ['strat-a-conservative'],
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

const TRADER_B: TraderMethodologyProfile = {
  id: 'trd-other-mentor-bbb',
  ownerId: 'user-1',
  displayName: 'Wick Scalper',
  slug: 'wick-scalper',
  summary: 'Fast wick-break momentum methodology.',
  terminologyGlossary: [
    {
      term: 'BOS',
      definition: 'Wick penetration beyond any recent pivot high or low.',
      sourceId: 'doc-b1',
      sourceCitation: 'PDF p.3',
      status: 'DEFINED',
    },
  ],
  sourceDocIds: ['doc-b1'],
  strategyIds: ['strat-b-wick'],
  createdAt: '2026-12-02T00:00:00Z',
  updatedAt: '2026-12-02T00:00:00Z',
};

function makeStrategyA(overrides: Partial<TradingStrategy> = {}): TradingStrategy {
  return {
    id: 'strat-a-conservative',
    ownerId: 'user-1',
    docId: 'doc-a1',
    traderId: TRADER_A.id,
    traderName: TRADER_A.displayName,
    name: 'Smart Risk Conservative Model',
    sourceLabel: 'Smart Risk Masterclass',
    methodology: 'Supply & Demand Conservative Confirmation Model',
    timeframe: '15m',
    preferredSymbols: ['FX_IDC:EURUSD'],
    preferredSessions: ['london', 'new_york'],
    engineType: 'price_action',
    params: {
      fastPeriod: 12,
      slowPeriod: 24,
      rsiPeriod: 14,
      rsiOverbought: 70,
      rsiOversold: 30,
      stopLossAtrMult: 1.5,
      takeProfitRr: 2,
      riskPerTradePct: 1,
    },
    entryRules: [
      'Confirm 4H bullish BOS with candle body closure above protected high.',
      'Wait for pullback into unmitigated demand zone and 15m CHoCH.',
    ],
    exitRules: ['Place stop loss below the demand zone edge.', 'Target 1:2 risk reward.'],
    description: 'Conservative confirmation model using 4H bias and 15m CHoCH.',
    isActive: true,
    strategyVersion: 2,
    approvalStatus: 'APPROVED',
    executionRestricted: false,
    visualSpec: {
      styleCategory: 'smc_ict',
      showLiquidityZones: true,
      showFairValueGaps: false,
      showOrderBlocks: false,
      showStructureLabels: true,
      showBreakOfStructure: true,
      showSessionBoxes: false,
      overlayIndicators: [],
    },
    compilerSpec: {
      explicit_entry_rules: [
        {
          id: 'E1',
          description: 'Confirm 4H BOS with candle body closure.',
          source_citation: 'Video 04:15',
          status: 'EXPLICIT',
        },
        {
          id: 'E2',
          description: 'Retest unmitigated demand zone followed by 15m CHoCH.',
          source_citation: 'Video 09:20',
          status: 'EXPLICIT',
        },
      ],
      explicit_exit_rules: [
        {
          id: 'X1',
          description: 'Take profit at 1:2 risk reward.',
          source_citation: 'Video 11:05',
          status: 'EXPLICIT',
        },
      ],
      risk_management_rules: [
        {
          id: 'R1',
          description: 'Stop loss below the demand zone.',
          source_citation: 'Video 10:40',
          status: 'EXPLICIT',
        },
      ],
      avoid_conditions: [
        {
          id: 'A1',
          description: 'Avoid entries during high-impact news releases.',
          source_citation: 'Video 11:40',
          status: 'EXPLICIT',
        },
      ],
      pre_entry_checklist: ['4H bias confirmed', 'Zone unmitigated', '15m CHoCH closed'],
      risk_reward_ratio: '1:2',
      unspecified_rules: [],
      golden_examples: [
        {
          pair: 'EUR/USD',
          timeframe: '15m',
          date: '2026-06-15',
          entry_price: '1.0820',
          stop_loss: '1.0805',
          take_profit: '1.0850',
          notes: 'Clean London session demand retest',
          source_citation: 'Video 10:15',
        },
      ],
      visual_style: [
        {
          element: 'Demand Zone',
          label: 'Demand',
          color_hex: '#089981',
          line_style: 'solid',
          marker_shape: 'rectangle',
          source_citation: 'Video 06:00',
        },
      ],
      operational_definitions: [
        {
          concept: 'BOS',
          operational_definition: 'Break of Structure requires candle body close beyond the swing.',
          source_citation: 'Video 04:15',
          status: 'EXPLICIT',
        },
      ],
      executable_logic: {
        direction: 'both',
        execution_mode: 'ordered_sequence',
        htf_timeframe: '4h',
        session_filter: ['london', 'new_york'],
        indicators: [],
        long_conditions: [
          { type: 'bos_bull', label: '4H BOS', source_citation: 'Video 04:15', tf: '4h' },
          { type: 'demand_zone_touch', label: 'Demand Touch', source_citation: 'Video 09:20', tf: 'current' },
          { type: 'choch_bull', label: '15m CHoCH', source_citation: 'Video 09:45', tf: 'current' },
        ],
        short_conditions: [
          { type: 'bos_bear', label: '4H BOS Bear', source_citation: 'Video 04:15', tf: '4h' },
          { type: 'supply_zone_touch', label: 'Supply Touch', source_citation: 'Video 09:20', tf: 'current' },
          { type: 'choch_bear', label: '15m CHoCH Bear', source_citation: 'Video 09:45', tf: 'current' },
        ],
        stop_loss_rule: { mode: 'swing', swing_lookback: 8, source_citation: 'Video 10:40' },
        take_profit_rule: { mode: 'fixed_rr', rr_ratio: 2, source_citation: 'Video 11:05' },
        fidelity_status: 'FAITHFUL_EXECUTABLE',
        missing_details: [],
      },
    },
    correctionHistory: [
      {
        id: 'corr-1',
        ownerId: 'user-1',
        strategyId: 'strat-a-conservative',
        traderId: TRADER_A.id,
        fromVersion: 1,
        toVersion: 2,
        note: 'Clarified BOS requires candle body close, not wick.',
        category: 'user_revision',
        createdAt: '2026-12-10T00:00:00Z',
      },
    ],
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-10T00:00:00Z',
    ...overrides,
  };
}

const DOCS: KnowledgeDocument[] = [
  {
    id: 'doc-a1',
    title: 'Smart Risk Masterclass',
    sourceType: 'youtube',
    sourceRef: 'https://youtu.be/f5P3jnPzFZg',
    summary: 'Teaches 4H bias, candle body close BOS, and unmitigated supply and demand zones.',
    concepts: ['BOS', 'CHoCH', 'Demand Zone', 'Supply Zone'],
    indicators: [],
    rulesSummary: 'Wait for 4H BOS with candle body closure, then 15m CHoCH inside demand.',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'doc-a2',
    title: 'Smart Risk Conflicting Draft Note',
    sourceType: 'notes',
    sourceRef: 'user-draft',
    summary: 'Draft note claiming BOS accepts wick only penetration with no body close.',
    concepts: ['BOS'],
    indicators: [],
    rulesSummary: 'Wick through swing counts as BOS without body close.',
    createdAt: '2026-12-12T00:00:00Z',
  },
  {
    id: 'doc-b1',
    title: 'Wick Scalper Secret Manual',
    sourceType: 'pdf',
    sourceRef: 'wick-scalper.pdf',
    summary: 'Proprietary Wick Scalper secret XYZ-999 indicator rule.',
    concepts: ['XYZ-999', 'BOS'],
    indicators: ['XYZ-999'],
    rulesSummary: 'Enter on wick break with XYZ-999 secret trigger.',
    createdAt: '2026-12-02T00:00:00Z',
  },
];

function makeSampleBars(count = 120): OHLCVBar[] {
  const out: OHLCVBar[] = [];
  let p = 1.08;
  const start = 1730000000;
  for (let i = 0; i < count; i++) {
    const delta = Math.sin(i / 5) * 0.0012;
    const open = p;
    const close = Number((p + delta).toFixed(5));
    out.push({
      time: start + i * 900,
      open,
      high: Number((Math.max(open, close) + 0.0006).toFixed(5)),
      low: Number((Math.min(open, close) - 0.0006).toFixed(5)),
      close,
      volume: 1000,
    });
    p = close;
  }
  return out;
}

const SAMPLE_ANALYSIS: MarketAnalysisReport = {
  symbol: 'FX_IDC:EURUSD',
  timeframe: '15m',
  currentPrice: 1.0832,
  periodStart: '2026-10-29',
  periodEnd: '2026-12-29',
  periodHigh: 1.095,
  periodLow: 1.062,
  periodChangePct: 0.85,
  trend: 'Uptrend',
  trendStrength: 'Moderate',
  rsi14: 54,
  atr14: 0.0014,
  atrPct: 0.13,
  ema20: 1.082,
  ema50: 1.08,
  supportLevels: [1.078, 1.074],
  resistanceLevels: [1.088, 1.092],
  volatilityRegime: 'Normal',
  summary: 'EUR/USD trading in moderate uptrend.',
};

const SAMPLE_SESSION: SessionStatusSnapshot = {
  timezone: 'America/New_York',
  region: 'America/New_York',
  localTimeFormatted: '2026-12-29 09:30 EST',
  tradeDateLocal: '2026-12-29',
  currentPrimarySession: 'new_york',
  activeSessionsNow: ['london', 'new_york'],
  isWithinUserSchedule: true,
  sessions: [],
};

const SAMPLE_SETTINGS: TradingSettings = {
  maxTradesPerDay: 3,
  tradingFrequency: 'intraday',
  allowedMarkets: ['forex', 'stocks', 'crypto', 'futures'],
  allowedSymbols: [],
  region: 'America/New_York',
  timezone: 'America/New_York',
  activeSessions: ['london', 'new_york'],
  enforceSessionSchedule: false,
  riskPerTradePct: 1,
};

const SAMPLE_BEHAVIOR: TraderBehaviorReport = {
  retentionEnabled: true,
  totalAnalyzedTrades: 12,
  detectedStyle: 'Intraday Trader',
  trendAlignmentRatePct: 75,
  avgPlannedRr: 2,
  prematureExitRatePct: 10,
  overtradingDaysCount: 0,
  sessionWinRates: {
    asian: { trades: 0, winRate: 0, pnl: 0 },
    london: { trades: 6, winRate: 66, pnl: 420 },
    new_york: { trades: 6, winRate: 50, pnl: 180 },
    off_hours: { trades: 0, winRate: 0, pnl: 0 },
  },
  observations: [],
  recommendedAdjustments: [],
};

async function main() {
  console.log('\n=== Phase P2: Intent Routing, Strategy Fingerprinting & Cognitive Memory Tests ===\n');

  const stratA = makeStrategyA();

  // --- SECTION 4: INTENT RECOGNITION & COGNITIVE ROUTING ---
  await test('(4.1) Workspace control routes lightly without invoking full strategy reconstruction', () => {
    const plan = routeCognitiveIntent({
      message: 'Switch the chart to EUR/USD 15m',
      activeStrategy: stratA,
      strategies: [stratA],
      traders: [TRADER_A, TRADER_B],
      currentSymbol: 'FX_IDC:GBPUSD',
      currentTimeframe: '1h',
      catalogSymbols: TRADINGVIEW_SYMBOLS,
    });
    assert.equal(plan.taskKind, 'WORKSPACE_CONTROL');
    assert.equal(plan.intentTier, 'SIMPLE_CONVERSATIONAL');
    assert.equal(plan.targetSymbol, 'FX_IDC:EURUSD');
    assert.equal(plan.targetTimeframe, '15m');
    assert.deepEqual(plan.requiredChannels, ['workspace_control']);
    assert.equal(plan.missingInformation.length, 0);
  });

  await test('(4.2) Methodological correction is recognized and routed to targeted Stage 02 revision', () => {
    const plan = routeCognitiveIntent({
      message: 'This is not how the trader identifies market structure',
      activeStrategy: stratA,
      strategies: [stratA],
      traders: [TRADER_A],
      currentSymbol: 'FX_IDC:EURUSD',
      currentTimeframe: '15m',
    });
    assert.equal(plan.taskKind, 'METHODOLOGICAL_CORRECTION');
    assert.equal(plan.intentTier, 'TARGETED_REVISION');
    assert.equal(plan.targetStartStage, '02');
    assert.ok(plan.requiredChannels.includes('controlled_learning'));
    assert.ok(plan.correctionTargetConcept?.toLowerCase().includes('market structure'));
    assert.equal(plan.missingInformation.length, 0);
  });

  await test('(4.3) Backtest request resolves active strategy cleanly; asks clarification ONLY when missing', () => {
    const withStrat = routeCognitiveIntent({
      message: 'Backtest this strategy',
      activeStrategy: stratA,
      strategies: [stratA],
      traders: [TRADER_A],
      currentSymbol: 'FX_IDC:EURUSD',
      currentTimeframe: '15m',
    });
    assert.equal(withStrat.taskKind, 'BACKTEST_EXECUTION');
    assert.equal(withStrat.targetStrategyId, stratA.id);
    assert.equal(withStrat.missingInformation.length, 0);
    assert.equal(withStrat.clarificationPrompt, undefined);

    const withoutStrat = routeCognitiveIntent({
      message: 'Backtest this strategy',
      activeStrategy: null,
      strategies: [],
      traders: [],
      currentSymbol: 'FX_IDC:EURUSD',
      currentTimeframe: '15m',
    });
    assert.equal(withoutStrat.taskKind, 'BACKTEST_EXECUTION');
    assert.ok(withoutStrat.missingInformation.includes('target_strategy'));
    assert.ok(withoutStrat.clarificationPrompt && withoutStrat.clarificationPrompt.length > 10);
  });

  await test('(4.4) Paper trading activation, indicator generation, market analysis & knowledge extension route accurately', () => {
    const paper = routeCognitiveIntent({
      message: 'Start autonomous paper trading on EUR/USD',
      activeStrategy: stratA,
      strategies: [stratA],
      traders: [TRADER_A],
      catalogSymbols: TRADINGVIEW_SYMBOLS,
    });
    assert.equal(paper.taskKind, 'LIVE_PAPER_TRADING');
    assert.equal(paper.targetSymbol, 'FX_IDC:EURUSD');
    assert.equal(paper.missingInformation.length, 0);

    const ind = routeCognitiveIntent({
      message: 'Generate Pine Script indicator for this strategy',
      activeStrategy: stratA,
      strategies: [stratA],
      traders: [TRADER_A],
    });
    assert.equal(ind.taskKind, 'GENERATE_INDICATOR');
    assert.equal(ind.targetStartStage, '04');

    const apply = routeCognitiveIntent({
      message: "Apply Smart Risk's strategy to EUR/USD",
      activeStrategy: null,
      strategies: [stratA],
      traders: [TRADER_A, TRADER_B],
      catalogSymbols: TRADINGVIEW_SYMBOLS,
    });
    assert.equal(apply.taskKind, 'MARKET_ANALYSIS');
    assert.equal(apply.targetTraderId, TRADER_A.id);
    assert.equal(apply.targetStrategyId, stratA.id);
    assert.equal(apply.targetSymbol, 'FX_IDC:EURUSD');

    const extend = routeCognitiveIntent({
      message: "Study this YouTube video and add more knowledge to Smart Risk's profile",
      activeStrategy: stratA,
      strategies: [stratA],
      traders: [TRADER_A],
    });
    assert.equal(extend.taskKind, 'EXTEND_TRADER_KNOWLEDGE');
    assert.ok(extend.requiredChannels.includes('strategy_fingerprinting'));
  });

  // --- SECTION 10: STRATEGY FINGERPRINTING & METHODOLOGY RECOGNITION ---
  await test('(10.1) Fingerprinting distinguishes EXACT_DUPLICATE vs VISUAL_ONLY_CHANGE cleanly', () => {
    const exactReport = compareStrategyAgainstLibrary({
      incomingStrategy: makeStrategyA({ id: 'incoming-1', name: 'Renamed Copy of Smart Risk' }),
      incomingTraderName: 'Smart Risk',
      existingTraders: [TRADER_A],
      existingStrategies: [stratA],
    });
    assert.equal(exactReport.relationship, 'EXACT_DUPLICATE');
    assert.equal(exactReport.operationalOverlapPct, 100);
    assert.equal(exactReport.visualChanged, false);
    assert.equal(exactReport.shouldPreventDuplicateCreation, true);

    const recolored = makeStrategyA({
      id: 'incoming-2',
      compilerSpec: {
        ...stratA.compilerSpec!,
        visual_style: [
          {
            element: 'Demand Zone',
            label: 'Demand',
            color_hex: '#FF00FF',
            line_style: 'dashed',
            marker_shape: 'rectangle',
            source_citation: 'Video 06:00',
          },
        ],
      },
    });
    const fpA = computeStrategyOperationalFingerprint(stratA);
    const fpRecolor = computeStrategyOperationalFingerprint(recolored);
    assert.equal(fpA.operationalHash, fpRecolor.operationalHash, 'Color change must NOT alter operationalHash');
    assert.notEqual(fpA.visualHash, fpRecolor.visualHash, 'Color change MUST alter visualHash');

    const visualReport = compareStrategyAgainstLibrary({
      incomingStrategy: recolored,
      incomingTraderName: 'Smart Risk',
      existingTraders: [TRADER_A],
      existingStrategies: [stratA],
    });
    assert.equal(visualReport.relationship, 'VISUAL_ONLY_CHANGE');
    assert.equal(visualReport.visualChanged, true);
    assert.equal(visualReport.shouldPreventDuplicateCreation, true);
  });

  await test('(10.2) Fingerprinting preserves SEPARATE_MODEL (Aggressive vs Conservative) under same trader', () => {
    const aggressive = makeStrategyA({
      id: 'incoming-agg',
      name: 'Smart Risk Aggressive Model',
      methodology: 'Supply & Demand Aggressive Limit Entry Model',
      compilerSpec: {
        ...stratA.compilerSpec!,
        executable_logic: {
          ...stratA.compilerSpec!.executable_logic!,
          long_conditions: [
            { type: 'bos_bull', label: '4H BOS', source_citation: 'Video 04:15', tf: '4h' },
            { type: 'demand_zone_touch', label: 'Direct Demand Limit', source_citation: 'Video 07:30', tf: 'current' },
          ],
        },
      },
    });
    const report = compareStrategyAgainstLibrary({
      incomingStrategy: aggressive,
      incomingTraderName: 'Smart Risk',
      existingTraders: [TRADER_A],
      existingStrategies: [stratA],
    });
    assert.equal(report.relationship, 'SEPARATE_MODEL');
    assert.equal(report.shouldPreventDuplicateCreation, false);
    assert.equal(report.preservedInterpretations.length, 2);
  });

  await test('(10.3) Fingerprinting flags CONTRADICTION and retains both sourced interpretations', () => {
    const conflicting = makeStrategyA({
      id: 'incoming-conflict',
      name: 'Smart Risk Updated Video',
      sourceLabel: 'Smart Risk Live Q&A #2',
      entryRules: ['Wick penetration confirms BOS immediately without candle body closure.'],
      exitRules: ['Place stop loss at 1.5x ATR.', 'Target 1:4 risk reward.'],
      compilerSpec: {
        ...stratA.compilerSpec!,
        risk_reward_ratio: '1:4',
        operational_definitions: [
          {
            concept: 'BOS',
            operational_definition: 'Wick-based penetration beyond swing confirms BOS.',
            source_citation: 'Q&A 14:20',
            status: 'EXPLICIT',
          },
        ],
        executable_logic: {
          ...stratA.compilerSpec!.executable_logic!,
          stop_loss_rule: { mode: 'atr_multiple', atr_mult: 1.5, source_citation: 'Q&A 15:00' },
          take_profit_rule: { mode: 'fixed_rr', rr_ratio: 4, source_citation: 'Q&A 15:10' },
        },
      },
    });
    const report = compareStrategyAgainstLibrary({
      incomingStrategy: conflicting,
      incomingTraderName: 'Smart Risk',
      existingTraders: [TRADER_A],
      existingStrategies: [stratA],
    });
    assert.equal(report.relationship, 'CONTRADICTION');
    assert.equal(report.requiresContradictionResolution, true);
    assert.ok(report.conflicts.length >= 2, `Expected >=2 conflicts, got ${report.conflicts.length}`);
    assert.equal(report.preservedInterpretations.length, 2);
  });

  await test('(10.4) Fingerprinting detects METHODOLOGY_EXTENSION and isolates NEW_TRADER', () => {
    const extended = makeStrategyA({
      id: 'incoming-ext',
      compilerSpec: {
        ...stratA.compilerSpec!,
        executable_logic: {
          ...stratA.compilerSpec!.executable_logic!,
          long_conditions: [
            ...stratA.compilerSpec!.executable_logic!.long_conditions,
            { type: 'liquidity_sweep_low', label: 'Inducement Sweep', source_citation: 'Video 12:10', tf: 'current' },
          ],
        },
      },
    });
    const extReport = compareStrategyAgainstLibrary({
      incomingStrategy: extended,
      incomingTraderName: 'Smart Risk',
      existingTraders: [TRADER_A],
      existingStrategies: [stratA],
    });
    assert.equal(extReport.relationship, 'METHODOLOGY_EXTENSION');

    const newTraderReport = compareStrategyAgainstLibrary({
      incomingStrategy: makeStrategyA({ traderId: undefined, traderName: 'Brand New Mentor' }),
      incomingTraderName: 'Brand New Mentor',
      existingTraders: [TRADER_A],
      existingStrategies: [stratA],
    });
    assert.equal(newTraderReport.relationship, 'NEW_TRADER');
  });

  // --- SECTION 9: PERSISTENT MULTI-CATEGORY COGNITIVE MEMORY ---
  await test('(9.1) Cognitive Memory populates Semantic, Procedural, Episodic & Working memory with strict trader isolation', () => {
    const fakeBt: BacktestResult = {
      strategyId: stratA.id,
      strategyName: stratA.name,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
      windowStart: '2026-10-29',
      windowEnd: '2026-12-29',
      initialCapital: 10000,
      endingCapital: 11200,
      totalReturnPct: 12,
      totalTrades: 18,
      winningTrades: 11,
      losingTrades: 7,
      winRate: 61.1,
      profitFactor: 2.1,
      maxDrawdownPct: 3.4,
      avgWinDollar: 200,
      avgLossDollar: -100,
      expectancyDollar: 66.7,
      sharpeRatio: 1.8,
      verdict: 'RELIABLE',
      verdictReason: 'Consistent positive expectancy.',
      sessionRespect: true,
      trades: [],
      equityCurve: [],
      sessionBreakdown: {
        asian: { trades: 0, winRate: 0, pnl: 0 },
        london: { trades: 10, winRate: 60, pnl: 700 },
        new_york: { trades: 8, winRate: 62.5, pnl: 500 },
        off_hours: { trades: 0, winRate: 0, pnl: 0 },
      },
    };

    const mem = assembleCognitiveMemory({
      query: 'How does BOS work in this strategy? Also check XYZ-999.',
      activeStrategy: stratA,
      traders: [TRADER_A, TRADER_B],
      strategies: [stratA],
      knowledgeDocs: DOCS,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
      marketAnalysis: SAMPLE_ANALYSIS,
      latestBacktest: fakeBt,
    });

    assert.equal(mem.isolatedScopeVerified, true);
    assert.equal(mem.traderId, TRADER_A.id);
    assert.ok(mem.semanticMemory.glossaryTerms.length === 2);
    assert.ok(mem.proceduralMemory.entrySteps.length >= 2);
    assert.ok(mem.episodicMemory.goldenExamples.length === 1);
    assert.ok(mem.episodicMemory.recentCorrections.length === 1);
    assert.equal(mem.episodicMemory.latestBacktestOutcome?.totalTrades, 18);
    assert.equal(mem.workingMemory.activeSymbol, 'FX_IDC:EURUSD');

    // Zero cross-trader leak: Trader B's doc-b1 ("XYZ-999") MUST NOT appear in Trader A's passages!
    assert.ok(
      mem.retrievedPassages.every((p) => p.sourceId !== 'doc-b1' && !p.snippet.includes('XYZ-999')),
      'Cross-trader document leaked into Trader A cognitive memory!',
    );
    assert.ok(
      mem.retrievedPassages.every((p) => p.authority === 'supporting_evidence_only'),
      'Retrieved passages must be explicitly marked non-authoritative',
    );
  });

  await test('(9.2) Cognitive Memory flags contradiction when retrieved passage conflicts with approved BOS definition', () => {
    const mem = assembleCognitiveMemory({
      query: 'Explain BOS wick vs body close',
      activeStrategy: stratA,
      traders: [TRADER_A, TRADER_B],
      strategies: [stratA],
      knowledgeDocs: DOCS,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
      marketAnalysis: SAMPLE_ANALYSIS,
    });
    assert.ok(
      mem.contradictions.some((c) => c.concept === 'BOS' && c.resolutionRequired),
      'Must flag BOS contradiction between approved body-close definition and draft wick-only note',
    );
    // Approved definition must remain untouched in semanticMemory!
    const bosDef = mem.semanticMemory.glossaryTerms.find((t) => t.term === 'BOS');
    assert.ok(bosDef?.definition.includes('candle body close'), 'Approved definition must never be overwritten');
  });

  // --- END-TO-END ORCHESTRATOR INTEGRATION ---
  await test('(E2E) Orchestrator routes methodological correction, clarification gate, and contradiction alert cleanly', async () => {
    let adapterCalls = 0;
    const stubAdapter: AgentModelAdapter = {
      async invokeStructured(req) {
        adapterCalls += 1;
        const responses: Record<string, unknown> = {
          methodology_reconstruction: {
            reply: 'Smart Risk defines BOS as a confirmed candle body close beyond the protected swing.',
            citedTermsUsed: ['BOS'],
            flaggedUnspecified: false,
            methodologySummary: 'Updated BOS structural definition.',
            definedTerms: [],
            unresolvedTerms: [],
          },
          strategy_architect: {
            strategyName: stratA.name,
            executionMode: 'ordered_sequence',
            entrySequence: stratA.entryRules,
            confirmationRules: [],
            invalidationRules: stratA.exitRules,
            stopLossSummary: 'Below demand zone',
            takeProfitSummary: '1:2 RR',
            avoidConditions: [],
            preEntryChecklist: [],
            missingDetails: [],
          },
          rules_validator: {
            approved: true,
            contradictions: [],
            missingRequirements: [],
            reviewNotes: [],
            decisionReason: 'Approved',
          },
          code_auditor: {
            causalityConcerns: [],
            scrutinyNotes: [],
            recommendsApproval: true,
          },
          performance_risk_analyst: {
            riskPosture: 'MODERATE',
            drawdownAssessment: 'Controlled drawdown.',
            robustnessAssessment: 'Verified.',
            traderProfileAlignment: 'Aligned.',
            recommendations: [],
          },
        };
        return {
          text: JSON.stringify(responses[req.agentId] ?? { reply: 'OK' }),
          model: 'p2-test-adapter',
          tokenUsage: { promptTokens: 10, outputTokens: 10, thoughtTokens: 0, totalTokens: 20, estimated: false },
        };
      },
    };

    // 1. Clarification gate with zero LLM calls when activating paper trading without a strategy
    const clarifyOut = await runOrchestratedChatTurn({
      message: 'Start autonomous paper trading on EUR/USD',
      history: [],
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
      marketAnalysis: SAMPLE_ANALYSIS,
      activeStrategy: null,
      strategies: [],
      traders: [],
      knowledgeDocs: [],
      settings: SAMPLE_SETTINGS,
      sessionStatus: SAMPLE_SESSION,
      tradesTodayCount: 0,
      openTradesCount: 0,
      behaviorReport: SAMPLE_BEHAVIOR,
      latestBacktest: null,
      adapter: stubAdapter,
    });
    assert.equal(adapterCalls, 0, 'Clarification gate must make 0 LLM calls');
    assert.equal(clarifyOut.cognitivePlan?.taskKind, 'LIVE_PAPER_TRADING');
    assert.equal(clarifyOut.workflowRun.status, 'BLOCKED');

    // 2. Tier B methodology Q&A surfaces detected memory contradiction while preserving approved BOS definition
    const qaOut = await runOrchestratedChatTurn({
      message: 'How does this trader define BOS?',
      history: [],
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
      marketAnalysis: SAMPLE_ANALYSIS,
      activeStrategy: stratA,
      strategies: [stratA],
      traders: [TRADER_A, TRADER_B],
      knowledgeDocs: DOCS,
      settings: SAMPLE_SETTINGS,
      sessionStatus: SAMPLE_SESSION,
      tradesTodayCount: 0,
      openTradesCount: 0,
      behaviorReport: SAMPLE_BEHAVIOR,
      latestBacktest: null,
      adapter: stubAdapter,
    });
    assert.equal(qaOut.cognitivePlan?.taskKind, 'METHODOLOGY_QA');
    assert.ok(qaOut.memoryContext && qaOut.memoryContext.contradictions.length >= 1);
    assert.ok(qaOut.reply.includes('Memory contradiction flagged for "BOS"'), 'Reply must surface contradiction alert');

    // 3. Methodological correction routes into TARGETED_REVISION with Stage 02+
    const corrOut = await runOrchestratedChatTurn({
      message: 'This is not how the trader identifies market structure',
      history: [],
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
      marketAnalysis: SAMPLE_ANALYSIS,
      bars: makeSampleBars(),
      activeStrategy: stratA,
      strategies: [stratA],
      traders: [TRADER_A],
      knowledgeDocs: DOCS,
      settings: SAMPLE_SETTINGS,
      sessionStatus: SAMPLE_SESSION,
      tradesTodayCount: 0,
      openTradesCount: 0,
      behaviorReport: SAMPLE_BEHAVIOR,
      latestBacktest: null,
      adapter: stubAdapter,
    });
    assert.equal(corrOut.cognitivePlan?.taskKind, 'METHODOLOGICAL_CORRECTION');
    assert.equal(corrOut.intentTier, 'TARGETED_REVISION');
    assert.equal(corrOut.workflowRun.revisionFromStage, '02');
  });

  console.log(`\n=== Phase P2 Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
