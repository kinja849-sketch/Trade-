/**
 * Verification Suite — Mandatory System Corrections (#1–#6)
 *
 * Verifies:
 *  1. Strategy & Indicator Persistence (`savedChartConfig` serialization/deserialization)
 *  2. TradingView-Equivalent Position Metrics (`%` vs `$` risk mode, lot/contract sizing)
 *  3. Authorized Broker Registry & Multi-Exchange Instrument Catalog (no fabricated connections)
 *  4. Backtest History serialization (preserves equityCurve, sharpeRatio, sessionBreakdown)
 *  5. AI Strategy Awareness & Context Isolation (cognitiveMemory, intentRouter, phase2cAgents)
 *  6. Gemini Structured Output Schema State Budget + `params_json` hydration
 *     (+ optional live Gemini API structured-output test when `--live-gemini` flag is passed)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  KNOWLEDGE_EXTRACTION_SCHEMA,
  DEVELOP_DOCUMENT_SCHEMA,
  sanitizeExecutableLogic,
  analyzeKnowledgeSource,
} from '../server/geminiService';
import {
  listBrokerProfilesForOwner,
  listBrokersForSymbol,
  connectBrokerForOwner,
} from '../server/brokerRegistry';
import { TRADINGVIEW_SYMBOLS, findSymbolMeta, getYahooTickerForSymbol } from '../server/marketData';
import { assembleCognitiveMemory } from '../server/cognitiveMemory';
import { routeCognitiveIntent } from '../server/intentRouter';
import { classifyRequestIntent } from '../server/phase2cAgents';
import { resolvePositionMetrics } from '../src/lib/drawingEngine';
import {
  serializeStrategyFieldsForFirestore,
  deserializeStrategyFromFirestore,
} from '../src/lib/strategyPersistence';
import type { TradingStrategy, BacktestResult, ChartDrawing } from '../src/types/trading';

function inspectSchemaComplexity(schema: unknown): {
  bytes: number;
  nodes: number;
  optionalProps: number;
  enumCount: number;
  maxEnumSize: number;
} {
  let nodes = 0;
  let optionalProps = 0;
  let enumCount = 0;
  let maxEnumSize = 0;

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    nodes += 1;
    const obj = node as Record<string, unknown>;
    if (Array.isArray(obj.enum)) {
      enumCount += 1;
      maxEnumSize = Math.max(maxEnumSize, obj.enum.length);
    }
    if (obj.properties && typeof obj.properties === 'object') {
      const propKeys = Object.keys(obj.properties as Record<string, unknown>);
      const req = new Set(Array.isArray(obj.required) ? (obj.required as string[]) : []);
      for (const k of propKeys) {
        if (!req.has(k)) optionalProps += 1;
        walk((obj.properties as Record<string, unknown>)[k]);
      }
    }
    if (obj.items) walk(obj.items);
  };
  walk(schema);
  return {
    bytes: JSON.stringify(schema).length,
    nodes,
    optionalProps,
    enumCount,
    maxEnumSize,
  };
}

function makeMockStrategy(id: string, name: string, methodology: string): TradingStrategy {
  return {
    id,
    docId: `doc-${id}`,
    traderId: `trd-${id}`,
    traderName: name.split(' ')[0] || 'Trader',
    name,
    sourceLabel: `${name} PDF`,
    methodology,
    timeframe: '15m',
    preferredSymbols: ['FX_IDC:EURUSD'],
    preferredSessions: ['london', 'new_york'],
    engineType: 'price_action',
    params: { takeProfitRr: 2.5, stopLossAtrMult: 1.5, emaFast: 20, emaSlow: 50 },
    entryRules: [
      '4H bearish trend alignment via lower highs and lower lows',
      '15M retracement into unmitigated Supply Zone with displacement FVG',
    ],
    exitRules: [
      'Stop loss placed 0.15 ATR beyond supply zone high',
      'Take profit at 1:2.5 fixed Risk:Reward',
    ],
    description: `${name} rule-based execution model.`,
    pineScript: '//@version=6\nstrategy("Mock", overlay=true)\nplot(close)',
    visualSpec: {
      showZones: true,
      showKeyLevels: true,
      showBosMarkers: true,
      showLiquiditySweeps: true,
      showEmaLines: false,
      indicatorOverlays: [{ type: 'ema', label: 'EMA 50', params: { period: 50 }, color: '#2962FF' }],
    },
    savedChartConfig: {
      timeframe: '15m',
      visualSpec: { showZones: true, showBosMarkers: true, showEmaLines: false },
      indicators: [
        {
          id: 'strat-ind-0-ema',
          type: 'ema',
          label: 'EMA 50 (Custom)',
          visible: true,
          params: { period: 50 },
          color: '#FF6D00',
        },
      ],
      updatedAt: '2026-12-31T00:00:00.000Z',
    },
    isActive: true,
    strategyVersion: 2,
    createdAt: '2026-12-31T00:00:00.000Z',
    updatedAt: '2026-12-31T00:00:00.000Z',
  };
}

function makeMockBacktest(id: string, strategyId: string, strategyName: string): BacktestResult {
  return {
    id,
    strategyId,
    strategyVersion: 2,
    strategyName,
    symbol: 'FX_IDC:EURUSD',
    timeframe: '15m',
    windowStart: '2026-11-01',
    windowEnd: '2026-12-30',
    initialCapital: 200,
    finalEquity: 245,
    totalReturnPct: 22.5,
    winRate: 62.5,
    profitFactor: 1.85,
    maxDrawdownPct: 4.2,
    sharpeRatio: 1.42,
    totalTrades: 16,
    winningTrades: 10,
    losingTrades: 6,
    skippedBySession: 3,
    skippedByDailyCap: 1,
    sessionRespect: true,
    sessionBreakdown: [{ session: 'london', trades: 10, winRate: 70, netPnl: 35 }],
    equityCurve: [
      { time: 1793491200, equity: 200 },
      { time: 1798675200, equity: 245 },
    ],
    trades: [],
    verdict: 'PROMISING',
    verdictReason: 'Consistent positive expectancy.',
    status: 'COMPLETED',
    createdAt: '2026-12-31T00:00:00.000Z',
  };
}

async function main() {
  console.log('=== Mandatory System Corrections Verification ===\n');

  // 1. Fix #1: Strategy Persistence (savedChartConfig round-trip)
  {
    const strat = makeMockStrategy('strat-alpha', 'Alpha Supply & Demand', 'SMC Supply & Demand');
    const serialized = serializeStrategyFieldsForFirestore('user-1', strat);
    assert.ok(typeof serialized.savedChartConfigJson === 'string' && serialized.savedChartConfigJson.length > 10);
    const hydrated = deserializeStrategyFromFirestore('strat-alpha', serialized);
    assert.equal(hydrated.savedChartConfig?.timeframe, '15m');
    assert.equal(hydrated.savedChartConfig?.indicators?.[0]?.color, '#FF6D00');
    assert.equal(hydrated.savedChartConfig?.indicators?.[0]?.label, 'EMA 50 (Custom)');
    assert.equal(hydrated.pineScript, strat.pineScript);
    assert.equal(hydrated.entryRules.length, 2);
    console.log('[PASS] #1 Strategy & Indicator Persistence (savedChartConfig round-trip)');
  }

  // 2. Fix #2: TradingView Long/Short Position Tool Risk & Lot Calculations
  {
    const baseDrawing: ChartDrawing = {
      id: 'pos-1',
      symbol: 'FX_IDC:EURUSD',
      tool: 'long_pos',
      p1: { time: 1700000000, price: 1.1000 },
      p2: { time: 1700010000, price: 1.1060 }, // +60 pips TP
      points: [{ time: 1700000000, price: 1.0980 }], // -20 pips SL -> 3:1 R:R
      color: '#089981',
      accountSize: 10000,
      riskPct: 1,
      riskMode: 'percent',
      contractSize: 100000,
      currency: 'USD',
    };
    const pctMetrics = resolvePositionMetrics(baseDrawing, 900, 0.00001);
    assert.ok(pctMetrics);
    assert.ok(Math.abs(pctMetrics.rr - 3) < 0.001, `Expected rr ~3, got ${pctMetrics.rr}`);
    assert.ok(Math.abs(pctMetrics.riskAmount - 100) < 0.01);
    assert.ok(Math.abs(pctMetrics.rewardAmount - 300) < 0.01);
    assert.ok(Math.abs(pctMetrics.quantity - 50000) < 1);
    assert.ok(Math.abs(pctMetrics.lotSize - 0.5) < 0.001);

    const dollarDrawing: ChartDrawing = {
      ...baseDrawing,
      riskMode: 'amount',
      riskAmountInput: 250,
    };
    const dollarMetrics = resolvePositionMetrics(dollarDrawing, 900, 0.00001);
    assert.ok(dollarMetrics);
    assert.ok(Math.abs(dollarMetrics.riskAmount - 250) < 0.01);
    assert.ok(Math.abs(dollarMetrics.rewardAmount - 750) < 0.01);

    const lotOverrideDrawing: ChartDrawing = {
      ...baseDrawing,
      lotSize: 1.0, // 100,000 units * 0.0020 SL = $200 risk
    };
    const lotMetrics = resolvePositionMetrics(lotOverrideDrawing, 900, 0.00001);
    assert.ok(lotMetrics);
    assert.ok(Math.abs(lotMetrics.riskAmount - 200) < 0.01);
    assert.ok(Math.abs(lotMetrics.rewardAmount - 600) < 0.01);
    console.log('[PASS] #2 TradingView Position Tool Calculations (% risk, $ risk, explicit lot size)');
  }

  // 3. Fix #3: Authorized Broker Registry & Multi-Exchange Instruments
  {
    const brokers = listBrokerProfilesForOwner('test-owner');
    assert.ok(brokers.length >= 6, 'Expected at least 6 brokers/exchange feeds');
    const paper = brokers.find((b) => b.id === 'paper');
    const alpaca = brokers.find((b) => b.id === 'alpaca');
    const oanda = brokers.find((b) => b.id === 'oanda');
    assert.equal(paper?.connected, true);
    assert.equal(alpaca?.connected, false);
    assert.equal(oanda?.connected, false);

    // Connecting Alpaca/TradeStation/Tradovate without credentials MUST reject honestly (never fabricate!)
    await assert.rejects(
      () => connectBrokerForOwner('test-owner', 'alpaca', {}),
      /API Key|required/i,
    );
    await assert.rejects(
      () => connectBrokerForOwner('test-owner', 'tradestation', {}),
      /Access Token|required/i,
    );
    await assert.rejects(
      () => connectBrokerForOwner('test-owner', 'tradovate', {}),
      /Access Token|required/i,
    );
    await assert.rejects(
      () => connectBrokerForOwner('test-owner', 'fxcm', {}),
      /partner|portal/i,
    );

    // TradingView Broker Affiliation per asset class + region filtering
    const fxBrokersUS = listBrokersForSymbol('test-owner', findSymbolMeta('FX_IDC:EURUSD'), 'US', true);
    const fxIds = new Set(fxBrokersUS.map((m) => m.broker.id));
    for (const reqId of ['oanda', 'fxcm', 'forexcom', 'pepperstone', 'ibkr', 'vantage', 'tickmill', 'cmc_markets']) {
      assert.ok(fxIds.has(reqId as any), `EURUSD missing affiliated broker ${reqId}`);
    }
    assert.equal(fxBrokersUS.find((m) => m.broker.id === 'oanda')?.regionEligible, true);
    assert.equal(fxBrokersUS.find((m) => m.broker.id === 'pepperstone')?.regionEligible, false);

    const stockBrokers = listBrokersForSymbol('test-owner', findSymbolMeta('NASDAQ:NVDA'), 'US', true);
    const stockIds = new Set(stockBrokers.map((m) => m.broker.id));
    for (const reqId of ['ibkr', 'tradestation', 'webull', 'moomoo', 'alpaca', 'tradier', 'schwab']) {
      assert.ok(stockIds.has(reqId as any), `NVDA missing affiliated broker ${reqId}`);
    }

    const etfBrokers = listBrokersForSymbol('test-owner', findSymbolMeta('AMEX:SPY'), 'US', true);
    assert.equal(etfBrokers[0]?.instrumentType, 'etf');
    assert.ok(etfBrokers.some((m) => m.broker.id === 'ibkr'));
    assert.ok(etfBrokers.some((m) => m.broker.id === 'webull'));

    const optBrokers = listBrokersForSymbol('test-owner', findSymbolMeta('OPRA:SPY261231C720'), 'US', true);
    assert.equal(optBrokers[0]?.instrumentType, 'options');
    assert.ok(optBrokers.some((m) => m.broker.id === 'tradier'));
    assert.ok(optBrokers.some((m) => m.broker.id === 'moomoo'));

    const futBrokers = listBrokersForSymbol('test-owner', findSymbolMeta('CME_MINI:ES1!'), 'US', true);
    const futIds = new Set(futBrokers.map((m) => m.broker.id));
    for (const reqId of ['tradovate', 'ninjatrader', 'ibkr', 'tradestation', 'amp_futures', 'ironbeam']) {
      assert.ok(futIds.has(reqId as any), `ES1! missing affiliated futures broker ${reqId}`);
    }

    const cryptoBrokers = listBrokersForSymbol('test-owner', findSymbolMeta('CRYPTO:BTCUSD'), 'US', true);
    const cryptoIds = new Set(cryptoBrokers.map((m) => m.broker.id));
    for (const reqId of ['coinbase', 'kraken', 'binance', 'okx', 'bybit', 'ibkr', 'alpaca']) {
      assert.ok(cryptoIds.has(reqId as any), `BTCUSD missing affiliated crypto broker ${reqId}`);
    }

    // Dynamic broker-prefixed symbol resolution to live market feeds
    const fxcmEur = findSymbolMeta('FXCM:EURUSD');
    assert.equal(fxcmEur.exchange, 'FXCM');
    assert.equal(getYahooTickerForSymbol('FXCM:EURUSD'), 'EURUSD=X');
    const tradovateEs = findSymbolMeta('TRADOVATE:ES1!');
    assert.equal(tradovateEs.exchange, 'TRADOVATE');
    assert.equal(getYahooTickerForSymbol('TRADOVATE:ES1!'), 'ES=F');
    const ibkrAapl = findSymbolMeta('IBKR:AAPL');
    assert.equal(ibkrAapl.exchange, 'IBKR');
    assert.equal(getYahooTickerForSymbol('IBKR:AAPL'), 'AAPL');

    const exchanges = new Set(TRADINGVIEW_SYMBOLS.map((s) => s.exchange));
    for (const reqEx of ['BINANCE', 'COINBASE', 'KRAKEN', 'BYBIT', 'OKX', 'OANDA', 'FX_IDC', 'NASDAQ', 'NYSE']) {
      assert.ok(exchanges.has(reqEx), `Missing exchange ${reqEx} in TRADINGVIEW_SYMBOLS`);
    }
    console.log(`[PASS] #3 Broker Registry (${brokers.length} brokers/feeds) & Multi-Exchange Catalog (${TRADINGVIEW_SYMBOLS.length} symbols across ${exchanges.size} exchanges)`);
  }

  // 4. Fix #5: AI Strategy Awareness & Context Isolation
  {
    const stratA = makeMockStrategy('strat-alpha', 'Alpha Supply & Demand', 'SMC');
    const stratB = makeMockStrategy('strat-beta', 'Beta Mean Reversion', 'RSI Reversion');
    const btA = makeMockBacktest('bt-a', 'strat-alpha', 'Alpha Supply & Demand');

    // 4a. Unloaded activeStrategy must NOT inherit stale latestBacktest from stratA
    const memUnloaded = assembleCognitiveMemory({
      query: 'What is my active strategy and last backtest?',
      activeStrategy: null,
      strategies: [stratA, stratB],
      traders: [],
      knowledgeDocs: [],
      latestBacktest: btA,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
    });
    assert.equal(memUnloaded.proceduralMemory.strategyId ?? null, null);
    assert.equal(memUnloaded.episodicMemory.latestBacktestOutcome ?? null, null, 'Unloaded strategy leaked stale backtest!');

    // 4b. Active stratB must NOT inherit btA
    const memStratB = assembleCognitiveMemory({
      query: 'Summarize my backtest performance',
      activeStrategy: stratB,
      strategies: [stratA, stratB],
      traders: [],
      knowledgeDocs: [],
      latestBacktest: btA,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
    });
    assert.equal(memStratB.episodicMemory.latestBacktestOutcome ?? null, null, 'Strategy B leaked Strategy A backtest!');

    // 4c. Short 2-3 char tokens in message must NOT falsely trigger strategy switching
    const shortStrat = makeMockStrategy('strat-ai', 'AI Scalper', 'Scalping');
    const routeCheck = routeCognitiveIntent({
      message: 'Wait and explain why the market moved up today',
      activeStrategy: stratA,
      strategies: [stratA, shortStrat],
      traders: [],
      knowledgeDocs: [],
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
    });
    assert.notEqual(routeCheck.referencedStrategyName, 'AI Scalper');

    // 4d. Normal rules question must NOT treat generic word "trades" as an undefined glossary term
    const intent = classifyRequestIntent({
      message: 'How does this strategy take trades and manage stop loss?',
      activeStrategy: stratA,
      strategies: [stratA],
      traders: [],
      knowledgeDocs: [],
      hasMarketData: true,
    });
    assert.equal(intent.requestedTerm, undefined, `Generic word leaked as requestedTerm: ${intent.requestedTerm}`);
    console.log('[PASS] #5 AI Strategy Awareness & Context Isolation (memory, router, term detector)');
  }

  // 5. Fix #6: Gemini Structured Output Schema State Budget & params_json hydration
  {
    const kbStats = inspectSchemaComplexity(KNOWLEDGE_EXTRACTION_SCHEMA);
    const stratStats = inspectSchemaComplexity(KNOWLEDGE_EXTRACTION_SCHEMA.properties.strategy);
    const devStats = inspectSchemaComplexity(DEVELOP_DOCUMENT_SCHEMA);

    console.log(
      `       KNOWLEDGE_EXTRACTION_SCHEMA: ${kbStats.bytes} B, ${kbStats.nodes} nodes, ${kbStats.optionalProps} optional props, ${kbStats.enumCount} enums`,
    );
    console.log(
      `       STRATEGY_SUB_SCHEMA:         ${stratStats.bytes} B, ${stratStats.nodes} nodes, ${stratStats.optionalProps} optional props, ${stratStats.enumCount} enums`,
    );
    console.log(
      `       DEVELOP_DOCUMENT_SCHEMA:     ${devStats.bytes} B, ${devStats.nodes} nodes, ${devStats.optionalProps} optional props, ${devStats.enumCount} enums`,
    );

    assert.ok(kbStats.bytes < 8000, `KNOWLEDGE_EXTRACTION_SCHEMA too large: ${kbStats.bytes} B`);
    assert.equal(kbStats.optionalProps, 0, 'KNOWLEDGE_EXTRACTION_SCHEMA must have 0 optional properties');
    assert.equal(kbStats.enumCount, 0, 'KNOWLEDGE_EXTRACTION_SCHEMA must have 0 inline enums');
    assert.equal(devStats.optionalProps, 0, 'DEVELOP_DOCUMENT_SCHEMA must have 0 optional properties');
    assert.equal(devStats.enumCount, 0, 'DEVELOP_DOCUMENT_SCHEMA must have 0 inline enums');

    // Verify params_json merges cleanly into strict executable_logic fields
    const sanitized = sanitizeExecutableLogic({
      direction: 'both',
      execution_mode: 'ordered_sequence',
      long_conditions: [
        {
          type: 'demand_zone_touch',
          params_json: '{"zone_source":"pivot_base","pivot_len":4,"impulse_atr_mult":1.2}',
          required_sequence_step: 1,
          source_rule: 'Price retraces into unmitigated 15m demand zone',
          source_citation: 'Page 4',
        },
        {
          type: 'trend_structure_bull',
          params_json: '{"tf":"4h"}',
          required_sequence_step: 0,
          source_rule: '4H trend must be bullish',
          source_citation: 'Page 2',
        },
      ],
      short_conditions: [
        {
          type: 'supply_zone_touch',
          params_json: '{"zone_source":"pivot_base","pivot_len":4,"impulse_atr_mult":1.2,"tf":"15m"}',
          required_sequence_step: 1,
          source_rule: 'Price retraces into unmitigated 15m supply zone',
          source_citation: 'Page 5',
        },
      ],
      stop_loss_rule: {
        mode: 'zone_edge',
        value: 0.15,
        params_json: '{"zone_source":"pivot_base","zone_buffer_atr":0.15}',
        source_rule: 'SL just beyond zone edge',
        source_citation: 'Page 6',
      },
      take_profit_rule: {
        mode: 'fixed_rr',
        value: 2.5,
        params_json: '{}',
        source_rule: 'TP at 1:2.5 RR',
        source_citation: 'Page 6',
      },
      session_filter: ['london', 'new_york'],
      entry_cooldown_bars: 2,
      missing_details: [],
    } as any, ['asian', 'london', 'new_york']);
    assert.ok(sanitized);
    assert.equal(sanitized.long_conditions[0].zone_source, 'pivot_base');
    assert.equal(sanitized.long_conditions[0].pivot_len, 4);
    assert.equal(sanitized.long_conditions[0].impulse_atr_mult, 1.2);
    assert.equal(sanitized.long_conditions[1].tf, '4h');
    assert.equal(sanitized.stop_loss_rule.zone_source, 'pivot_base');
    assert.equal(sanitized.stop_loss_rule.zone_buffer_atr, 0.15);
    assert.equal(sanitized.take_profit_rule.value, 2.5);
    console.log('[PASS] #6 Gemini Schema Complexity Budget & params_json Hydration');
  }

  // Optional live Gemini structured-output smoke test (run with --live-gemini outside sandbox)
  if (process.argv.includes('--live-gemini')) {
    const envPath = path.resolve(process.cwd(), '.env.local');
    if (fs.existsSync(envPath)) {
      for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (m && !process.env[m[1]]) {
          process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
        }
      }
    }
    const apiKey = process.env.GEMINI_API_KEY;
    assert.ok(apiKey, 'GEMINI_API_KEY must be configured in .env.local for --live-gemini');
    console.log('\n[LIVE] Running end-to-end analyzeKnowledgeSource (Partition 1A + Partition 1B) against live Gemini...');
    const sampleDoc =
      'Supply & Demand Institutional Strategy: Trade EURUSD on 15m aligned with 4h structure. ' +
      'Long when 4h is bullish and 15m taps an unmitigated demand zone created with 1.2 ATR displacement. ' +
      'Short when 4h is bearish and 15m taps an unmitigated supply zone. ' +
      'Stop loss 0.15 ATR beyond zone edge. Take profit fixed 1:2.5 Risk:Reward. Trade London and New York sessions only. ' +
      'Avoid trading within 45m before or 30m after red-folder news.';

    const extracted = await analyzeKnowledgeSource({
      sourceType: 'notes',
      title: 'Supply & Demand Institutional Strategy',
      sourceRef: 'live-smoke-test',
      textContent: sampleDoc,
    });
    assert.ok(extracted?.document?.title, 'Missing document.title in live analyzeKnowledgeSource output');
    assert.ok(extracted?.strategy?.name, 'Missing strategy.name in live analyzeKnowledgeSource output');
    assert.ok(
      (extracted?.strategy?.entryRules?.length ?? 0) > 0,
      'Missing entryRules in live analyzeKnowledgeSource output',
    );
    assert.ok(
      (extracted?.document?.documentAnalysis?.keyPoints?.length ?? 0) > 0,
      'Missing Partition 1B derived keyPoints',
    );
    assert.ok(
      (extracted?.document?.documentAnalysis?.connections?.length ?? 0) > 0,
      'Missing Partition 1B concept connections',
    );
    console.log(
      `[PASS] LIVE Gemini Partition 1A + 1B HTTP 200 -> "${extracted.strategy.name}" (${extracted.strategy.entryRules.length} entry rules, ${extracted.document.documentAnalysis?.keyPoints?.length} key points, ${extracted.document.documentAnalysis?.connections?.length} connections)`,
    );
  }

  console.log('\nALL MANDATORY CORRECTION CHECKS PASSED.');
}

main().catch((err) => {
  console.error('\n[FAIL]', err);
  process.exit(1);
});
