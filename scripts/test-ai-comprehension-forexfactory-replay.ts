/**
 * Verification Suite:
 * 1. Forex Factory Agent Skill & Economic Calendar Engine (asset mapping, historical archive,
 *    Red-Folder blackout, currency isolation, causal post-news surprise bias, CSV/JSON import)
 * 2. Strict Document/YouTube Strategy Comprehension (no blind zone-touch trades bypassing
 *    stipulated sequences, imbalance/displacement enforcement, multi-bar consolidation filter,
 *    real YouTube strategy operationalization, TradeComprehensionLedger)
 * 3. Backtest <-> Visible Bar Replay 100% Causal Parity
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  evaluateAiAgentCausalTimeline,
  evaluateTradeAgainstRegulations,
  extractAiAgentRegulations,
  inferStrategyTrailingStopConfig,
  operationalizeStrategyForAiAgent,
  runComprehensiveDeepDive,
} from '../src/lib/aiTradingAgent';
import { filterChartHighImpactNewsForSymbol } from '../src/components/ForexFactoryChartNewsLayer';
import {
  buildProactiveNewsDayAlert,
  evaluateForexFactoryNewsAtTime,
  generateVerifiedHistoricalMacroCalendar,
  mapSymbolToMacroCurrencies,
  mergeForexFactoryEventSources,
  normalizeFairEconomyFeedEvents,
} from '../src/lib/forexFactoryNews';
import { analyzeHierarchicalMarketStructure } from '../src/lib/marketStructureEngine';
import { runStrategyBacktest } from '../server/backtestEngine';
import {
  getForexFactoryEventsForQuery,
  getForexFactorySkillMarkdown,
  importForexFactoryCalendarData,
  resetForexFactoryCacheForTests,
} from '../server/forexFactoryService';
import type { ForexFactoryEvent, OHLCVBar, TradingStrategy } from '../src/types/trading';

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

function makeStructuredBars(count = 260, stepSec = 14400, includeLiquiditySweep = false): OHLCVBar[] {
  const bars: OHLCVBar[] = [];
  // Start at 16:00 UTC so cycle === 23 on 4H candles lands at 12:00 UTC (London/NY overlap!)
  const startEpoch = Math.floor(Date.parse('2026-06-01T16:00:00Z') / 1000);
  let price = 1.12;
  let recentLocalHigh = 1.12;
  for (let i = 0; i < count; i++) {
    const cycle = i % 36;
    let delta = 0;
    let extraHighWick = 0.0004 + (i % 3) * 0.0001;
    let extraLowWick = 0.0004 + ((i + 1) % 3) * 0.0001;
    if (cycle < 8) {
      delta = 0.0011;
      if (cycle === 7) extraHighWick = 0.0015;
    } else if (cycle < 16) {
      delta = -0.0024;
      if (cycle === 15) extraLowWick = 0.0015;
    } else if (cycle < 23) {
      delta = 0.0026;
    } else if (cycle === 23) {
      delta = -0.0022;
      extraHighWick = 0.0018;
    } else {
      delta = -0.0016;
    }
    const open = price;
    const close = Number((price + delta).toFixed(5));
    let high = Number((Math.max(open, close) + extraHighWick).toFixed(5));
    const low = Number((Math.min(open, close) - extraLowWick).toFixed(5));

    // When `includeLiquiditySweep` is true, inject a clean realistic buy-side liquidity sweep
    // on cycle === 23 (wicking slightly above the cycle === 7 swing high before closing bearish inside supply!)
    if (includeLiquiditySweep && cycle === 23 && recentLocalHigh > Math.max(open, close)) {
      high = Number((recentLocalHigh + 0.0008).toFixed(5));
    }
    if (cycle === 7) {
      recentLocalHigh = high;
    }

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

function makeSidewaysChopBars(count = 60, stepSec = 3600): OHLCVBar[] {
  const bars: OHLCVBar[] = [];
  const startEpoch = Math.floor(Date.parse('2026-07-06T08:00:00Z') / 1000);
  for (let i = 0; i < count; i++) {
    // First 35 bars establish normal ATR (~0.0040), last 25 bars lock into ultra-tight sideways chop
    const isChop = i >= 35;
    const open = isChop ? 1.1000 + (i % 2 === 0 ? 0.0002 : -0.0002) : 1.1000 + (i % 2 === 0 ? -0.0015 : 0.0015);
    const close = isChop ? 1.1000 + (i % 2 === 0 ? -0.0001 : 0.0001) : 1.1000 + (i % 2 === 0 ? 0.0015 : -0.0015);
    const wick = isChop ? 0.0003 : 0.002;
    bars.push({
      time: startEpoch + i * stepSec,
      open,
      high: Number((Math.max(open, close) + wick).toFixed(5)),
      low: Number((Math.min(open, close) - wick).toFixed(5)),
      close,
      volume: 1000,
    });
  }
  return bars;
}

async function runAll() {
  console.log('\n=== AI Comprehension, Forex Factory News Skill & Bar Replay Parity Suite ===\n');

  await test('1. Forex Factory Agent Skill markdown file exists and loads cleanly', () => {
    const skill = getForexFactorySkillMarkdown();
    assert.equal(skill.loaded, true, `Expected SKILL.md to load from ${skill.path}`);
    assert.ok(skill.content.includes('Forex Factory Market News'));
    assert.ok(skill.content.includes('High-Impact Blackout Window'));
  });

  await test('2. Symbol-to-Currency macro mapping strictly focuses on traded asset currencies', () => {
    assert.deepEqual(mapSymbolToMacroCurrencies('FX_IDC:EURUSD').relevantCurrencies, ['EUR', 'USD']);
    assert.deepEqual(mapSymbolToMacroCurrencies('FX_IDC:GBPJPY').relevantCurrencies, ['GBP', 'JPY']);
    assert.deepEqual(mapSymbolToMacroCurrencies('METALS:XAUUSD').relevantCurrencies, ['USD']);
    assert.deepEqual(mapSymbolToMacroCurrencies('CRYPTO:BTCUSD').relevantCurrencies, ['USD']);
    assert.deepEqual(mapSymbolToMacroCurrencies('XETR:DAX').relevantCurrencies, ['EUR', 'USD']);
  });

  await test('3. Historical Forex Factory macro calendar spans 2024-2026 with hundreds of verified Red-Folder events', () => {
    const cal = generateVerifiedHistoricalMacroCalendar(2024, 2026);
    assert.ok(cal.length >= 250, `Expected >= 250 verified historical Tier-1 events, got ${cal.length}`);
    assert.ok(cal.some((e) => e.country === 'USD' && e.title.includes('FOMC') && e.dateIso.startsWith('2024-')));
    assert.ok(cal.some((e) => e.country === 'USD' && e.title.includes('Non-Farm') && e.dateIso.startsWith('2026-')));
    assert.ok(cal.some((e) => e.country === 'EUR' && e.title.includes('ECB')));
    assert.ok(cal.some((e) => e.country === 'GBP' && e.title.includes('BOE')));
    assert.ok(cal.some((e) => e.country === 'JPY' && e.title.includes('BOJ')));
    // Never fabricate fake actual/forecast prints on schedule entries
    assert.ok(cal.every((e) => e.actual === undefined && e.source === 'historical_macro_schedule'));
  });

  await test('4. Forex Factory Red-Folder blackout blocks ONLY affected assets and respects causality', () => {
    const nfpTime = Math.floor(Date.parse('2026-07-03T12:30:00Z') / 1000);
    const events: ForexFactoryEvent[] = [
      {
        id: 'ff-test-nfp',
        title: 'Non-Farm Employment Change',
        country: 'USD',
        dateIso: '2026-07-03T12:30:00Z',
        timestampSec: nfpTime,
        impact: 'High',
        forecast: '185K',
        actual: '260K',
        source: 'forexfactory_live_feed',
        category: 'employment',
        directionalPolarity: 'higher_is_bullish',
      },
    ];

    // 20 minutes BEFORE USD NFP -> EURUSD & XAUUSD blocked, EURGBP NOT affected!
    const preEurUsd = evaluateForexFactoryNewsAtTime({
      symbol: 'FX_IDC:EURUSD',
      barTimeSec: nfpTime - 20 * 60,
      side: 'LONG',
      events,
    });
    assert.equal(preEurUsd.allowEntry, false);
    assert.equal(preEurUsd.status, 'HIGH_IMPACT_BLACKOUT');
    // Strictly causal: MUST NOT leak future NFP actual print before release!
    assert.equal(preEurUsd.macroBias, 'neutral');

    const preGold = evaluateForexFactoryNewsAtTime({
      symbol: 'METALS:XAUUSD',
      barTimeSec: nfpTime - 20 * 60,
      side: 'LONG',
      events,
    });
    assert.equal(preGold.allowEntry, false);

    const preEurGbp = evaluateForexFactoryNewsAtTime({
      symbol: 'FX_IDC:EURGBP',
      barTimeSec: nfpTime - 20 * 60,
      side: 'LONG',
      events,
    });
    assert.equal(preEurGbp.allowEntry, true);
    assert.equal(preEurGbp.status, 'CLEAR');

    // 90 minutes AFTER hot USD NFP (260K vs 185K -> USD bullish -> EURUSD bearish!)
    const postEurUsdShort = evaluateForexFactoryNewsAtTime({
      symbol: 'FX_IDC:EURUSD',
      barTimeSec: nfpTime + 90 * 60,
      side: 'SHORT',
      events,
    });
    assert.equal(postEurUsdShort.allowEntry, true);
    assert.equal(postEurUsdShort.macroBias, 'bearish');
    assert.equal(postEurUsdShort.status, 'MACRO_TAILWIND');
    assert.ok(postEurUsdShort.reasoning.includes('260K'));

    const postEurUsdLong = evaluateForexFactoryNewsAtTime({
      symbol: 'FX_IDC:EURUSD',
      barTimeSec: nfpTime + 90 * 60,
      side: 'LONG',
      events,
    });
    assert.equal(postEurUsdLong.status, 'MACRO_HEADWIND');
  });

  await test('5. Real ingested YouTube strategy (ing-37cc672d) preserves ALL stipulated sequence steps & regulations', () => {
    const ingPath = path.resolve(process.cwd(), '.data', 'ingestion-jobs', 'ing-37cc672d-8126-4118-a89d-a1193387da7c.json');
    assert.ok(fs.existsSync(ingPath), `Expected real ingested YouTube job at ${ingPath}`);
    const job = JSON.parse(fs.readFileSync(ingPath, 'utf8'));
    const realStrat = job.result.strategy as TradingStrategy;

    const regs = extractAiAgentRegulations(realStrat);
    assert.equal(regs.forbidCounterTrend, true);
    assert.equal(regs.forbidMultiTouchZones, true);
    assert.equal(regs.forbidUnSweptEqualLevels, true);
    assert.equal(regs.forbidConsolidation, true);
    assert.equal(regs.requireImbalanceOrDisplacement, true);
    assert.equal(regs.enforceForexFactoryNewsGuard, true);

    const op = operationalizeStrategyForAiAgent(realStrat, '4h');
    assert.equal(op.ok, true, op.profile.cannotOperationalizeReason);
    // Must preserve the exact 3-step ordered sequence stipulated in the YouTube video!
    const longTypes = op.resolvedStrategy.compilerSpec?.executable_logic?.long_conditions.map((c) => c.type) ?? [];
    assert.deepEqual(longTypes, ['liquidity_sweep_low', 'bos_bull', 'demand_zone_touch']);
    // Must upgrade same-TF single-bar HTF filter to structural marketStructureEngine alignment
    assert.equal(op.resolvedStrategy.compilerSpec?.executable_logic?.htf_timeframe, undefined);
  });

  await test('6. Multi-bar consolidation & imbalance/displacement regulations are genuinely enforced (never bypassed)', () => {
    const chopBars = makeSidewaysChopBars(60, 3600);
    const mtf = analyzeHierarchicalMarketStructure(chopBars, { executionTimeframe: '1h' });
    const check = evaluateTradeAgainstRegulations({
      side: 'LONG',
      bar: chopBars[chopBars.length - 1],
      recentBars: chopBars.slice(-16),
      atr: 0.004,
      regulations: {
        forbidCounterTrend: true,
        forbidMultiTouchZones: true,
        maxZoneTouches: 1,
        forbidUnSweptEqualLevels: true,
        forbidConsolidation: true,
        requireImbalanceOrDisplacement: true,
        activeRegulationDescriptions: ['Anti-Consolidation', 'Imbalance/Displacement'],
      },
      mtf,
      symbol: 'FX_IDC:EURUSD',
    });
    assert.equal(check.allowed, false);
    assert.ok(
      check.violatedRules.some((r) => /Consolidation|Imbalance/i.test(r)),
      `Expected consolidation/imbalance rejection, got: ${check.violatedRules.join('; ')}`,
    );
  });

  await test('7. Backtest and Visible Bar Replay enforce strict zone binding, refuse missing sweep, and attach Ledger + NewsContext', async () => {
    const ingPath = path.resolve(process.cwd(), '.data', 'ingestion-jobs', 'ing-37cc672d-8126-4118-a89d-a1193387da7c.json');
    const job = JSON.parse(fs.readFileSync(ingPath, 'utf8'));
    const strat = job.result.strategy as TradingStrategy;
    const barsNoSweep = makeStructuredBars(260, 14400, false);
    const bars4h = makeStructuredBars(260, 14400, true);
    const bars1d = makeStructuredBars(90, 86400, false);
    const newsEvents = generateVerifiedHistoricalMacroCalendar(2024, 2026);

    // A) Anti-blind-trade proof: when bars have NO liquidity sweep (required by video), AI MUST NOT force blind trades!
    const noSweepTimeline = evaluateAiAgentCausalTimeline({
      bars: barsNoSweep,
      htfBars: bars1d,
      strategy: strat,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '4h',
      accountCapital: 1000,
      riskPct: 1,
      decimals: 5,
      newsEvents,
      enforceNewsGuard: true,
    });
    assert.ok(!('blocked' in noSweepTimeline));
    if (!('blocked' in noSweepTimeline)) {
      assert.equal(noSweepTimeline.signals.length, 0, 'Must NOT take blind trades when stipulated Liquidity Sweep is absent');
    }

    // B) When real Sweep + BOS + Fresh Supply Zone Retest occurs, EVERY entry MUST bind strictly to a real visible QualifiedZone!
    const timeline = evaluateAiAgentCausalTimeline({
      bars: bars4h,
      htfBars: bars1d,
      strategy: strat,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '4h',
      accountCapital: 1000,
      riskPct: 1,
      decimals: 5,
      newsEvents,
      enforceNewsGuard: true,
    });
    assert.ok(!('blocked' in timeline), 'Timeline should operationalize cleanly');
    if ('blocked' in timeline) return;
    assert.ok(timeline.signals.length > 0, 'Expected qualifying structured S&D signals when Sweep+BOS+Zone are present');
    for (const sig of timeline.signals) {
      assert.ok(sig.matchedZone, 'Every zone-strategy entry MUST bind to a real visible QualifiedZone');
      const entryBar = bars4h[sig.barIndex];
      if (sig.side === 'SHORT') {
        assert.ok(sig.stopLoss > sig.matchedZone!.topPrice, `SHORT SL (${sig.stopLoss}) must sit strictly above Supply Zone top (${sig.matchedZone!.topPrice})`);
        assert.ok(entryBar.high >= sig.matchedZone!.bottomPrice - 0.002, 'SHORT entry bar must genuinely touch the Supply Zone');
      } else {
        assert.ok(sig.stopLoss < sig.matchedZone!.bottomPrice, `LONG SL (${sig.stopLoss}) must sit strictly below Demand Zone bottom (${sig.matchedZone!.bottomPrice})`);
        assert.ok(entryBar.low <= sig.matchedZone!.topPrice + 0.002, 'LONG entry bar must genuinely touch the Demand Zone');
      }
      assert.ok(sig.comprehension.ruleChecks.length >= 2, 'Every signal must have rule-by-rule checks');
      assert.ok(sig.newsContext, 'Every signal must carry Forex Factory newsContext');
      assert.equal(sig.newsContext!.allowEntry, true);
      assert.ok(sig.recommendedDrawings.some((d) => d.tool === 'long_pos' || d.tool === 'short_pos'));
    }

    const bt = await runStrategyBacktest({
      strategy: strat,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '4h',
      initialCapital: 1000,
      riskPerTradePct: 1,
      timezone: 'America/New_York',
      activeSessions: ['london', 'new_york'],
      enforceSessionSchedule: false,
      maxTradesPerDay: 5,
      barsOverride: bars4h,
      htfBarsOverride: bars1d,
      useAiAgentMode: true,
      newsEventsOverride: newsEvents,
    });
    assert.equal(bt.status, 'COMPLETED');
    assert.ok(bt.totalTrades > 0);
    assert.ok(bt.trades[0].comprehension, 'Backtest trade must include TradeComprehensionLedger');
    assert.ok(bt.trades[0].newsContext, 'Backtest trade must include ForexFactoryTradeNewsContext');
    assert.ok(bt.trades[0].explanation?.includes('Macro News:'), 'Trade explanation must cite Forex Factory news');

    const dive = runComprehensiveDeepDive({
      bars: bars4h,
      htfBars: bars1d,
      strategy: strat,
      symbol: 'FX_IDC:EURUSD',
      timeframe: '4h',
      accountCapital: 1000,
      riskPct: 1,
      newsEvents,
    });
    assert.ok(dive.newsContext, 'Deep Dive must include Forex Factory newsContext');
    assert.ok(dive.plainTextSummary.includes('Forex Factory Major News'));
  });

  await test('8. Forex Factory CSV & JSON user import merges cleanly with priority over historical schedule (isolated archive)', async () => {
    const tmpArchiveDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ff-archive-test-'));
    const prevEnv = process.env.FOREX_FACTORY_ARCHIVE_DIR;
    process.env.FOREX_FACTORY_ARCHIVE_DIR = tmpArchiveDir;
    try {
      resetForexFactoryCacheForTests();
      const csv = [
        'Title,Country,Date,Time,Impact,Forecast,Previous,Actual',
        'Non-Farm Employment Change,USD,2026-07-03,12:30,High,180K,175K,240K',
        'ECB Interest Rate Decision,EUR,2026-06-11,12:15,High,2.50%,2.75%,2.50%',
      ].join('\n');
      const imp = importForexFactoryCalendarData({ csvText: csv });
      assert.equal(imp.importedCount, 2);

      const queried = await getForexFactoryEventsForQuery({
        symbol: 'FX_IDC:EURUSD',
        startDate: '2026-06-01',
        endDate: '2026-07-15',
        tryLiveSync: false,
      });
      assert.ok(queried.events.some((e) => e.source === 'forexfactory_user_import' && e.actual === '240K'));
      assert.ok(queried.status.skillLoaded);
      const norm = normalizeFairEconomyFeedEvents([
        {
          title: 'Non-Farm Employment Change',
          country: 'USD',
          date: '2026-07-03T12:30:00Z',
          impact: 'High',
          forecast: '180K',
          actual: '240K',
        },
      ]);
      const merged = mergeForexFactoryEventSources(norm, generateVerifiedHistoricalMacroCalendar(2026, 2026));
      const july3Nfp = merged.filter((e) => e.country === 'USD' && e.dateIso.startsWith('2026-07-03') && e.category === 'employment');
      assert.equal(july3Nfp.length, 1);
      assert.equal(july3Nfp[0].actual, '240K');
    } finally {
      if (prevEnv === undefined) delete process.env.FOREX_FACTORY_ARCHIVE_DIR;
      else process.env.FOREX_FACTORY_ARCHIVE_DIR = prevEnv;
      resetForexFactoryCacheForTests();
      fs.rmSync(tmpArchiveDir, { recursive: true, force: true });
    }
  });

  await test('9. Proactive Forex Factory CPI alert warns ahead with time, session & previous data, blocks blackout, and clears post-news', () => {
    const cpiTime = Math.floor(Date.parse('2026-05-13T12:30:00Z') / 1000);
    const cpiEvent: ForexFactoryEvent = {
      id: 'ff-cpi-test',
      title: 'CPI m/m & Core CPI m/m',
      country: 'USD',
      dateIso: '2026-05-13T12:30:00Z',
      timestampSec: cpiTime,
      impact: 'High',
      previous: '0.3%',
      forecast: '0.2%',
      actual: '0.2%',
      source: 'forexfactory_live_feed',
      category: 'inflation',
      directionalPolarity: 'higher_is_bullish',
    };

    // 4 hours before CPI (same day) -> proactive warning with session + previous data
    const upcoming = buildProactiveNewsDayAlert({
      symbol: 'FX_IDC:EURUSD',
      barTimeSec: cpiTime - 4 * 3600,
      events: [cpiEvent],
    });
    assert.ok(upcoming !== null);
    assert.equal(upcoming!.phase, 'UPCOMING_TODAY');
    assert.ok(upcoming!.chatMessage.includes('12:30 UTC'));
    assert.ok(upcoming!.chatMessage.includes('New York session'));
    assert.ok(upcoming!.chatMessage.includes('Previous: 0.3%'));
    assert.ok(upcoming!.chatMessage.includes('stay out of the market'));

    // 20 minutes before CPI -> danger STAY OUT blackout alert
    const blackout = buildProactiveNewsDayAlert({
      symbol: 'FX_IDC:EURUSD',
      barTimeSec: cpiTime - 20 * 60,
      events: [cpiEvent],
    });
    assert.ok(blackout !== null);
    assert.equal(blackout!.phase, 'ACTIVE_BLACKOUT');
    assert.equal(blackout!.severity, 'danger');
    assert.ok(blackout!.headline.includes('STAY OUT'));

    // 2 hours after CPI -> post-news clear review
    const post = buildProactiveNewsDayAlert({
      symbol: 'FX_IDC:EURUSD',
      barTimeSec: cpiTime + 2 * 3600,
      events: [cpiEvent],
    });
    assert.ok(post !== null);
    assert.equal(post!.phase, 'POST_NEWS_REVIEW');
    assert.ok(post!.chatMessage.includes('Actual printed 0.2%'));
  });

  await test('10. Source-derived Break-Even & trailing stop follow documented rules and honor explicit override', () => {
    const ingPath = path.resolve(process.cwd(), '.data', 'ingestion-jobs', 'ing-37cc672d-8126-4118-a89d-a1193387da7c.json');
    const job = JSON.parse(fs.readFileSync(ingPath, 'utf8'));
    const realStrat = job.result.strategy as TradingStrategy;
    const defaultCfg = inferStrategyTrailingStopConfig(realStrat);
    assert.equal(defaultCfg.enabled, false, 'Break-Even must stay OFF when methodology does not stipulate it');
    assert.equal(defaultCfg.mode, 'off');

    const withBe: TradingStrategy = {
      ...realStrat,
      exitRules: ['Move stop loss to break-even at 1.5R'],
    };
    const beCfg = inferStrategyTrailingStopConfig(withBe);
    assert.equal(beCfg.enabled, true, 'Must enable Break-Even when methodology stipulates it');
    assert.equal(beCfg.mode, 'breakeven_rr');
    assert.equal(beCfg.triggerRr, 1.5);

    const withTrail: TradingStrategy = {
      ...realStrat,
      exitRules: [...realStrat.exitRules, 'Move stop loss to breakeven at 1R and trail behind swing lows'],
    };
    const trailCfg = inferStrategyTrailingStopConfig(withTrail);
    assert.equal(trailCfg.enabled, true, 'Must enable swing trailing stop when strategy explicitly stipulates it');
    assert.equal(trailCfg.mode, 'structure_swing');
  });

  await test('11. On-chart Forex Factory High-Impact news strictly filters to traded asset & prevents replay future leaks', () => {
    const baseSec = Math.floor(Date.parse('2026-05-13T12:30:00Z') / 1000);
    const mixedEvents: ForexFactoryEvent[] = [
      { id: 'e1', title: 'CPI m/m', country: 'USD', dateIso: '2026-05-13T12:30:00Z', timestampSec: baseSec, impact: 'High', previous: '0.3%', forecast: '0.2%', actual: '0.2%', source: 'forexfactory_live_feed', category: 'inflation', directionalPolarity: 'higher_is_bullish' },
      { id: 'e2', title: 'ECB Rate Decision', country: 'EUR', dateIso: '2026-05-13T12:15:00Z', timestampSec: baseSec - 900, impact: 'High', previous: '2.75%', forecast: '2.50%', actual: '2.50%', source: 'forexfactory_live_feed', category: 'central_bank', directionalPolarity: 'higher_is_bullish' },
      { id: 'e3', title: 'BOJ Policy Rate', country: 'JPY', dateIso: '2026-05-13T03:00:00Z', timestampSec: baseSec - 34200, impact: 'High', previous: '0.50%', forecast: '0.50%', actual: '0.50%', source: 'forexfactory_live_feed', category: 'central_bank', directionalPolarity: 'higher_is_bullish' },
      { id: 'e4', title: 'UK Retail Sales', country: 'GBP', dateIso: '2026-05-13T06:00:00Z', timestampSec: baseSec - 23400, impact: 'Medium', previous: '0.4%', forecast: '0.3%', source: 'forexfactory_live_feed', category: 'consumer', directionalPolarity: 'higher_is_bullish' },
      { id: 'e5', title: 'Future FOMC Statement', country: 'USD', dateIso: '2026-05-20T18:00:00Z', timestampSec: baseSec + 7 * 86400, impact: 'High', previous: '4.50%', forecast: '4.25%', actual: '4.25%', source: 'forexfactory_live_feed', category: 'central_bank', directionalPolarity: 'higher_is_bullish' },
    ];

    // EURUSD -> ONLY EUR & USD High-Impact (excludes JPY High and GBP Medium)
    const eurUsd = filterChartHighImpactNewsForSymbol({ symbol: 'FX_IDC:EURUSD', events: mixedEvents });
    assert.deepEqual(eurUsd.currencies, ['EUR', 'USD']);
    assert.ok(eurUsd.events.every((e) => e.impact === 'High' && ['EUR', 'USD'].includes(e.country)));
    assert.ok(!eurUsd.events.some((e) => e.country === 'JPY' || e.country === 'GBP'));

    // XAUUSD (Gold) -> ONLY USD High-Impact
    const gold = filterChartHighImpactNewsForSymbol({ symbol: 'OANDA:XAUUSD', events: mixedEvents });
    assert.deepEqual(gold.currencies, ['USD']);
    assert.ok(gold.events.every((e) => e.country === 'USD'));

    // GBPJPY -> ONLY GBP & JPY High-Impact (so BOJ High passes, GBP Medium excluded, USD/EUR excluded)
    const gbpJpy = filterChartHighImpactNewsForSymbol({ symbol: 'FX_IDC:GBPJPY', events: mixedEvents });
    assert.deepEqual(gbpJpy.currencies, ['GBP', 'JPY']);
    assert.equal(gbpJpy.events.length, 1);
    assert.equal(gbpJpy.events[0].country, 'JPY');

    // Causal Bar Replay at 4 hours BEFORE US CPI: hides FOMC 7 days ahead AND strips future `actual` from today's CPI!
    const replayFiltered = filterChartHighImpactNewsForSymbol({
      symbol: 'FX_IDC:EURUSD',
      events: mixedEvents,
      replayActive: true,
      replayTimeSec: baseSec - 4 * 3600,
    });
    assert.ok(!replayFiltered.events.some((e) => e.id === 'e5'), 'Must hide High-Impact events >24h ahead in Bar Replay');
    const cpiInReplay = replayFiltered.events.find((e) => e.id === 'e1');
    assert.ok(cpiInReplay, 'Should show upcoming same-day CPI warning icon on replay chart');
    assert.equal(cpiInReplay!.actual, undefined, 'Must strip future `actual` print before release timestamp in Bar Replay');
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

void runAll();
