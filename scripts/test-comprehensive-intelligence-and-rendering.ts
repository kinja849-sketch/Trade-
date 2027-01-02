import assert from 'node:assert/strict';
import {
  applySavedPositionStyleDefaults,
  extractStyleDefaultsFromDrawing,
  getEffectiveToolDefaults,
  resetToolDefaults,
  saveToolDefaults,
} from '../src/lib/drawingEngine';
import {
  evaluateTrailingStopStep,
  inferStrategyTrailingStopConfig,
} from '../src/lib/aiTradingAgent';
import { analyzeHierarchicalMarketStructure } from '../src/lib/marketStructureEngine';
import type { ChartDrawing, OHLCVBar, TradingStrategy } from '../src/types/trading';

// Minimal localStorage shim for Node test execution
const memStorage = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => memStorage.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memStorage.set(k, v);
  },
  removeItem: (k: string) => {
    memStorage.delete(k);
  },
  clear: () => {
    memStorage.clear();
  },
  key: (i: number) => Array.from(memStorage.keys())[i] ?? null,
  get length() {
    return memStorage.size;
  },
};

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

test('1. Position customization settings persist completely and survive AI position generation', () => {
  resetToolDefaults('long_pos');
  resetToolDefaults('short_pos');

  const customDrawing: ChartDrawing = {
    id: 'user-pos-1',
    symbol: 'FX:EURUSD',
    tool: 'long_pos',
    p1: { time: 1700000000, price: 1.085 },
    p2: { time: 1700036000, price: 1.095 },
    p3: { time: 1700000000, price: 1.08 },
    color: '#00BCD4',
    profitColor: '#00BCD4',
    stopColor: '#FF9800',
    profitOpacity: 14,
    stopOpacity: 18,
    fillOpacity: 14,
    showBorders: false,
    entryLineColor: '#9C27B0',
    entryLineWidth: 2,
    entryLineStyle: 'dashed',
    labelTextColor: '#FFF176',
    labelFontSize: 11,
    showPriceLabel: true,
    alwaysShowStats: false,
    compactStats: true,
    visibility: { minutes: true, hours: true, days: true, weeks: false, months: false },
  };

  const extracted = extractStyleDefaultsFromDrawing(customDrawing);
  saveToolDefaults('long_pos', extracted);
  saveToolDefaults('short_pos', extracted);

  const effective = getEffectiveToolDefaults('short_pos', false);
  assert.equal(effective.profitColor, '#00BCD4');
  assert.equal(effective.stopColor, '#FF9800');
  assert.equal(effective.profitOpacity, 14);
  assert.equal(effective.stopOpacity, 18);
  assert.equal(effective.showBorders, false);
  assert.equal(effective.entryLineColor, '#9C27B0');
  assert.equal(effective.entryLineWidth, 2);
  assert.equal(effective.entryLineStyle, 'dashed');
  assert.equal(effective.labelTextColor, '#FFF176');
  assert.equal(effective.labelFontSize, 11);
  assert.equal(effective.alwaysShowStats, false);
  assert.equal(effective.compactStats, true);
  assert.equal(effective.visibility?.weeks, false);

  // Newly generated AI Short Position drawing MUST inherit user's saved customization without overriding coordinates
  const aiPos = applySavedPositionStyleDefaults(
    {
      symbol: 'FX:EURUSD',
      tool: 'short_pos',
      p1: { time: 1700100000, price: 1.09123 },
      p2: { time: 1700150000, price: 1.08495 },
      p3: { time: 1700100000, price: 1.09339 },
      targetPrice: 1.08495,
      stopPrice: 1.09339,
      accountSize: 50,
      riskPct: 1,
      color: '#F23645',
      note: 'AI justified short',
    },
    false,
  );

  assert.equal(aiPos.profitColor, '#00BCD4');
  assert.equal(aiPos.stopColor, '#FF9800');
  assert.equal(aiPos.profitOpacity, 14);
  assert.equal(aiPos.stopOpacity, 18);
  assert.equal(aiPos.showBorders, false);
  assert.equal(aiPos.compactStats, true);
  assert.equal(aiPos.p1.price, 1.09123);
  assert.equal(aiPos.targetPrice, 1.08495);
  assert.equal(aiPos.stopPrice, 1.09339);
});

test('2. Break-even follows source-derived rules only (never arbitrary defaults)', () => {
  const noBeStrategy = {
    id: 'strat-no-be',
    name: 'Pure S&D',
    description: 'Enter at fresh supply and demand zones with 1:3 target.',
    exitRules: ['Take profit at opposing zone', 'Stop loss above supply zone'],
  } as unknown as TradingStrategy;

  const noBeCfg = inferStrategyTrailingStopConfig(noBeStrategy);
  assert.equal(noBeCfg.enabled, false);
  assert.equal(noBeCfg.mode, 'off');

  const explicitBeStrategy = {
    id: 'strat-be-15',
    name: 'SMC with 1.5R Break-Even',
    description: 'Move stop loss to break-even at 1.5R profit to protect capital.',
    exitRules: ['Move SL to breakeven at 1.5R', 'Final TP at 3R'],
  } as unknown as TradingStrategy;

  const beCfg = inferStrategyTrailingStopConfig(explicitBeStrategy);
  assert.equal(beCfg.enabled, true);
  assert.equal(beCfg.mode, 'breakeven_rr');
  assert.equal(beCfg.triggerRr, 1.5);

  // Verify actual simulated SL moves to break-even once 1.5R is reached
  const step = evaluateTrailingStopStep({
    side: 'LONG',
    entryPrice: 1.08,
    initialStopLoss: 1.078, // 0.0020 risk -> 1.5R = 1.0830
    currentStopLoss: 1.078,
    bar: { time: 1700003600, open: 1.081, high: 1.0835, low: 1.0808, close: 1.0832, volume: 100 },
    recentBars: [],
    atr: 0.001,
    config: beCfg,
    decimals: 5,
  });
  assert.equal(step.updated, true);
  assert.equal(step.isBreakEvenMove, true);
  assert.ok(step.newStopLoss >= 1.08, `Expected BE stop >= 1.08, got ${step.newStopLoss}`);
});

test('3. Market structure sweep deduplication prevents consecutive noisy SWEEP clusters', () => {
  const bars: OHLCVBar[] = [];
  let price = 1.08;
  const start = 1700000000;
  for (let i = 0; i < 120; i++) {
    const wave = Math.sin(i / 6) * 0.004;
    const open = price;
    const close = 1.08 + wave + (i % 3 === 0 ? 0.0004 : -0.0002);
    const high = Math.max(open, close) + 0.0006;
    const low = Math.min(open, close) - 0.0006;
    bars.push({ time: start + i * 3600, open, high, low, close, volume: 1000 });
    price = close;
  }

  const analysis = analyzeHierarchicalMarketStructure(bars, {
    executionTimeframe: '1h',
    maxActiveZones: 8,
    maxHistoricalZones: 20,
  });

  // Verify no two same-tier same-direction SWEEP events occur on consecutive bars
  const sweeps = analysis.allEvents.filter((e) => e.kind === 'SWEEP');
  for (let i = 1; i < sweeps.length; i++) {
    const prev = sweeps[i - 1];
    const curr = sweeps[i];
    if (prev.tier === curr.tier && prev.direction === curr.direction && prev.timeframe === curr.timeframe) {
      assert.ok(
        curr.breakBarTime - prev.breakBarTime >= 3600 * 4,
        `Consecutive SWEEP cluster detected: ${prev.breakBarTime} -> ${curr.breakBarTime}`,
      );
    }
  }
});

console.log(`\nALL ${passed}/${passed} comprehensive intelligence & rendering tests passed.`);
