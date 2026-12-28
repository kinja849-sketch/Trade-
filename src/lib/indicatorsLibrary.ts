import type {
  ChartIndicatorInstance,
  ChartIndicatorSource,
  ChartIndicatorType,
  ComputedCustomStudy,
  ComputedStudyBox,
  ComputedStudyPlot,
  ComputedStudyPoint,
  ComputedStudyRefLine,
  IndicatorStyleEntry,
  IndicatorVisibilityConfig,
  OHLCVBar,
  Timeframe,
} from '../types/trading';
import {
  MARKET_SESSION_RULES,
  getZonedClockParts,
  isTimestampInSession,
} from './sessionsShared';

export type IndicatorSourceGroup = 'builtin' | 'community';

export type IndicatorCatalogCategory =
  | 'moving_averages'
  | 'trend'
  | 'momentum'
  | 'volatility'
  | 'volume'
  | 'support_resistance'
  | 'sessions';

export interface IndicatorParamDef {
  key: string;
  label: string;
  defaultValue: number;
  min: number;
  max: number;
  step?: number;
}

export interface IndicatorStyleDef {
  key: string;
  label: string;
  defaultEnabled: boolean;
  defaultColor: string;
  defaultOpacity: number; // 0-100
}

export interface TradingViewIndicatorDefinition {
  type: ChartIndicatorType;
  shortCode: string;
  name: string;
  description: string;
  sourceGroup: IndicatorSourceGroup;
  author: string;
  boosts?: string;
  category: IndicatorCatalogCategory;
  overlay: boolean;
  isOpenSource: boolean;
  defaultPeriod: number;
  defaultColor: string;
  supportsSource?: boolean;
  defaultSource?: ChartIndicatorSource;
  defaultStdDev?: number;
  defaultMultiplier?: number;
  defaultFast?: number;
  defaultSlow?: number;
  defaultSignal?: number;
  defaultParams?: Record<string, number>;
  paramDefs: IndicatorParamDef[];
  styleDefs?: IndicatorStyleDef[];
  pineSource: string;
}

export const TRADINGVIEW_INDICATOR_CATALOG: TradingViewIndicatorDefinition[] = [
  // =========================================================================
  // 1. BUILT-IN TECHNICALS — MOVING AVERAGES (14)
  // =========================================================================
  {
    type: 'sma',
    shortCode: 'SMA',
    name: 'Moving Average Simple',
    description: 'Equal-weighted arithmetic average over N bars',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#2962FF',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 500 }],
    pineSource: `//@version=6
indicator("Moving Average Simple", shorttitle="SMA", overlay=true)
len = input.int(20, "Length", minval=1)
src = input.source(close, "Source")
plot(ta.sma(src, len), "SMA", color=#2962FF, linewidth=2)`,
  },
  {
    type: 'ema',
    shortCode: 'EMA',
    name: 'Moving Average Exponential',
    description: 'Exponentially weighted moving average giving greater weight to recent bars',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#38BDF8',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 500 }],
    pineSource: `//@version=6
indicator("Moving Average Exponential", shorttitle="EMA", overlay=true)
len = input.int(20, "Length", minval=1)
src = input.source(close, "Source")
plot(ta.ema(src, len), "EMA", color=#38BDF8, linewidth=2)`,
  },
  {
    type: 'wma',
    shortCode: 'WMA',
    name: 'Moving Average Weighted',
    description: 'Linearly weighted moving average emphasizing recent closes',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#F59E0B',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 500 }],
    pineSource: `//@version=6
indicator("Moving Average Weighted", shorttitle="WMA", overlay=true)
len = input.int(20, "Length", minval=1)
src = input.source(close, "Source")
plot(ta.wma(src, len), "WMA", color=#F59E0B, linewidth=2)`,
  },
  {
    type: 'rma',
    shortCode: 'SMMA',
    name: 'Smoothed Moving Average (SMMA / RMA)',
    description: "Wilder's smoothed moving average used inside RSI and ATR",
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#8B5CF6',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 14, min: 2, max: 500 }],
    pineSource: `//@version=6
indicator("Smoothed Moving Average", shorttitle="SMMA", overlay=true)
len = input.int(14, "Length", minval=1)
src = input.source(close, "Source")
plot(ta.rma(src, len), "SMMA", color=#8B5CF6, linewidth=2)`,
  },
  {
    type: 'hma',
    shortCode: 'HMA',
    name: 'Hull Moving Average',
    description: 'Ultra-low-lag smooth moving average by Alan Hull',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultColor: '#06B6D4',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 9, min: 2, max: 500 }],
    pineSource: `//@version=6
indicator("Hull Moving Average", shorttitle="HMA", overlay=true)
len = input.int(9, "Length", minval=2)
src = input.source(close, "Source")
plot(ta.hma(src, len), "HMA", color=#06B6D4, linewidth=2)`,
  },
  {
    type: 'dema',
    shortCode: 'DEMA',
    name: 'Double EMA',
    description: '2*EMA - EMA(EMA) for faster trend reaction with reduced lag',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultColor: '#43A047',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 9, min: 2, max: 500 }],
    pineSource: `//@version=6
indicator("Double EMA", shorttitle="DEMA", overlay=true)
len = input.int(9, "Length", minval=1)
src = input.source(close, "Source")
e1 = ta.ema(src, len)
e2 = ta.ema(e1, len)
plot(2 * e1 - e2, "DEMA", color=#43A047, linewidth=2)`,
  },
  {
    type: 'tema',
    shortCode: 'TEMA',
    name: 'Triple EMA',
    description: '3*EMA - 3*EMA2 + EMA3 minimizing moving average lag',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultColor: '#EC4899',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 9, min: 2, max: 500 }],
    pineSource: `//@version=6
indicator("Triple EMA", shorttitle="TEMA", overlay=true)
len = input.int(9, "Length", minval=1)
src = input.source(close, "Source")
e1 = ta.ema(src, len)
e2 = ta.ema(e1, len)
e3 = ta.ema(e2, len)
plot(3 * (e1 - e2) + e3, "TEMA", color=#EC4899, linewidth=2)`,
  },
  {
    type: 'vwma',
    shortCode: 'VWMA',
    name: 'Volume Weighted Moving Average',
    description: 'Moving average weighted by bar trading volume',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#10B981',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 500 }],
    pineSource: `//@version=6
indicator("VWMA", overlay=true)
len = input.int(20, "Length", minval=1)
src = input.source(close, "Source")
plot(ta.vwma(src, len), "VWMA", color=#10B981, linewidth=2)`,
  },
  {
    type: 'alma',
    shortCode: 'ALMA',
    name: 'Arnaud Legoux Moving Average',
    description: 'Gaussian-weighted moving average balancing smoothness and responsiveness',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultColor: '#6366F1',
    supportsSource: true,
    defaultSource: 'close',
    defaultParams: { offset: 0.85, sigma: 6 },
    paramDefs: [
      { key: 'period', label: 'Window', defaultValue: 9, min: 2, max: 300 },
      { key: 'offset', label: 'Offset', defaultValue: 0.85, min: 0.05, max: 0.99, step: 0.05 },
      { key: 'sigma', label: 'Sigma', defaultValue: 6, min: 1, max: 20, step: 0.5 },
    ],
    pineSource: `//@version=6
indicator("Arnaud Legoux Moving Average", shorttitle="ALMA", overlay=true)
len = input.int(9, "Window Size", minval=1)
offset = input.float(0.85, "Offset", step=0.05)
sigma = input.float(6.0, "Sigma")
plot(ta.alma(close, len, offset, sigma), "ALMA", color=#6366F1, linewidth=2)`,
  },
  {
    type: 'kama',
    shortCode: 'KAMA',
    name: 'Kaufman Adaptive Moving Average',
    description: 'Adapts smoothing speed automatically to market noise and efficiency ratio',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultFast: 2,
    defaultSlow: 30,
    defaultColor: '#14B8A6',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [
      { key: 'period', label: 'ER Length', defaultValue: 10, min: 2, max: 200 },
      { key: 'fastPeriod', label: 'Fast', defaultValue: 2, min: 1, max: 50 },
      { key: 'slowPeriod', label: 'Slow', defaultValue: 30, min: 5, max: 200 },
    ],
    pineSource: `//@version=6
indicator("Kaufman Adaptive Moving Average", shorttitle="KAMA", overlay=true)
len = input.int(10, "Length", minval=1)
fastLen = input.int(2, "Fast Length", minval=1)
slowLen = input.int(30, "Slow Length", minval=2)
change = math.abs(close - close[len])
vol = math.sum(math.abs(close - close[1]), len)
er = vol != 0 ? change / vol : 0.0
sc = math.pow(er * (2.0 / (fastLen + 1) - 2.0 / (slowLen + 1)) + 2.0 / (slowLen + 1), 2)
var float kama = na
kama := na(kama[1]) ? close : kama[1] + sc * (close - kama[1])
plot(kama, "KAMA", color=#14B8A6, linewidth=2)`,
  },
  {
    type: 'lsma',
    shortCode: 'LSMA',
    name: 'Least Squares Moving Average',
    description: 'Linear regression endpoint line fitting recent price action',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 25,
    defaultColor: '#E11D48',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 25, min: 3, max: 300 }],
    pineSource: `//@version=6
indicator("Least Squares Moving Average", shorttitle="LSMA", overlay=true)
len = input.int(25, "Length", minval=2)
plot(ta.linreg(close, len, 0), "LSMA", color=#E11D48, linewidth=2)`,
  },
  {
    type: 'mcginley',
    shortCode: 'MD',
    name: 'McGinley Dynamic',
    description: 'Self-adjusting moving average tracking price speed without whipsaws',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#F97316',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 14, min: 2, max: 300 }],
    pineSource: `//@version=6
indicator("McGinley Dynamic", shorttitle="MD", overlay=true)
len = input.int(14, "Length", minval=1)
var float mg = na
mg := na(mg[1]) ? ta.ema(close, len) : mg[1] + (close - mg[1]) / (len * math.pow(close / mg[1], 4))
plot(mg, "McGinley Dynamic", color=#F97316, linewidth=2)`,
  },
  {
    type: 'ma_cross',
    shortCode: 'MACross',
    name: 'MA Cross',
    description: 'Dual Simple Moving Average crossover (Short 9 / Long 21)',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultFast: 9,
    defaultSlow: 21,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'fastPeriod', label: 'Short', defaultValue: 9, min: 2, max: 200 },
      { key: 'slowPeriod', label: 'Long', defaultValue: 21, min: 3, max: 500 },
    ],
    pineSource: `//@version=6
indicator("MA Cross", overlay=true)
shortLen = input.int(9, "Short")
longLen = input.int(21, "Long")
plot(ta.sma(close, shortLen), "Short", color=#2962FF, linewidth=2)
plot(ta.sma(close, longLen), "Long", color=#FF6D00, linewidth=2)`,
  },
  {
    type: 'ema_ribbon',
    shortCode: 'Ribbon',
    name: 'Moving Average Ribbon',
    description: '5-layer EMA trend fan (20 / 30 / 40 / 50 / 55) revealing trend expansion',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Base Length', defaultValue: 20, min: 5, max: 100 }],
    pineSource: `//@version=6
indicator("Moving Average Ribbon", overlay=true)
base = input.int(20, "Base Length")
plot(ta.ema(close, base), "EMA 1", color=#2962FF)
plot(ta.ema(close, base + 10), "EMA 2", color=#00BCD4)
plot(ta.ema(close, base + 20), "EMA 3", color=#26A69A)
plot(ta.ema(close, base + 30), "EMA 4", color=#FF9800)
plot(ta.ema(close, base + 35), "EMA 5", color=#F23645)`,
  },

  // =========================================================================
  // 2. BUILT-IN TECHNICALS — TREND & SUPPORT/RESISTANCE (11)
  // =========================================================================
  {
    type: 'supertrend',
    shortCode: 'ST',
    name: 'Supertrend',
    description: 'ATR-based trailing trend overlay flipping bullish green and bearish red',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'trend',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultMultiplier: 3,
    defaultColor: '#089981',
    paramDefs: [
      { key: 'period', label: 'ATR Length', defaultValue: 10, min: 2, max: 200 },
      { key: 'multiplier', label: 'Factor', defaultValue: 3, min: 0.5, max: 12, step: 0.5 },
    ],
    pineSource: `//@version=6
indicator("Supertrend", overlay=true)
atrPeriod = input.int(10, "ATR Length", minval=1)
factor = input.float(3.0, "Factor", step=0.5)
[supertrend, direction] = ta.supertrend(factor, atrPeriod)
plot(direction < 0 ? supertrend : na, "Up Trend", color=#089981, style=plot.style_linebr, linewidth=2)
plot(direction > 0 ? supertrend : na, "Down Trend", color=#F23645, style=plot.style_linebr, linewidth=2)`,
  },
  {
    type: 'ichimoku',
    shortCode: 'Ichimoku',
    name: 'Ichimoku Cloud',
    description: 'Tenkan-sen, Kijun-sen, Senkou Span A/B cloud boundaries and Chikou Span',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'trend',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultFast: 9,
    defaultSlow: 26,
    defaultSignal: 52,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'fastPeriod', label: 'Conversion', defaultValue: 9, min: 2, max: 100 },
      { key: 'slowPeriod', label: 'Base', defaultValue: 26, min: 5, max: 200 },
      { key: 'signalPeriod', label: 'Span B', defaultValue: 52, min: 10, max: 300 },
    ],
    pineSource: `//@version=6
indicator("Ichimoku Cloud", overlay=true)
convLen = input.int(9, "Conversion Line Length")
baseLen = input.int(26, "Base Line Length")
spanBLen = input.int(52, "Leading Span B Length")
donchian(len) => math.avg(ta.lowest(len), ta.highest(len))
conversion = donchian(convLen)
base = donchian(baseLen)
lead1 = math.avg(conversion, base)
lead2 = donchian(spanBLen)
plot(conversion, "Conversion", color=#2962FF)
plot(base, "Base", color=#B71C1C)
p1 = plot(lead1, "Lead 1", offset=baseLen - 1, color=#43A047)
p2 = plot(lead2, "Lead 2", offset=baseLen - 1, color=#F44336)
fill(p1, p2, color=lead1 > lead2 ? color.new(#43A047, 88) : color.new(#F44336, 88))`,
  },
  {
    type: 'psar',
    shortCode: 'SAR',
    name: 'Parabolic SAR',
    description: 'Stop-and-reverse parabolic acceleration dots tracking trailing reversals',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'trend',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 2,
    defaultColor: '#2962FF',
    defaultParams: { start: 0.02, increment: 0.02, maximum: 0.2 },
    paramDefs: [
      { key: 'start', label: 'Start', defaultValue: 0.02, min: 0.005, max: 0.2, step: 0.005 },
      { key: 'increment', label: 'Inc', defaultValue: 0.02, min: 0.005, max: 0.2, step: 0.005 },
      { key: 'maximum', label: 'Max', defaultValue: 0.2, min: 0.05, max: 1.0, step: 0.05 },
    ],
    pineSource: `//@version=6
indicator("Parabolic SAR", shorttitle="SAR", overlay=true)
start = input.float(0.02, "Start", step=0.01)
inc = input.float(0.02, "Increment", step=0.01)
maxVal = input.float(0.2, "Max Value", step=0.05)
plot(ta.sar(start, inc, maxVal), "SAR", style=plot.style_cross, color=#2962FF)`,
  },
  {
    type: 'alligator',
    shortCode: 'Alligator',
    name: 'Williams Alligator',
    description: 'Bill Williams Jaw (13), Teeth (8), and Lips (5) smoothed balance lines',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'trend',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 13,
    defaultFast: 5,
    defaultSlow: 13,
    defaultSignal: 8,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'slowPeriod', label: 'Jaw', defaultValue: 13, min: 3, max: 100 },
      { key: 'signalPeriod', label: 'Teeth', defaultValue: 8, min: 3, max: 100 },
      { key: 'fastPeriod', label: 'Lips', defaultValue: 5, min: 2, max: 100 },
    ],
    pineSource: `//@version=6
indicator("Williams Alligator", overlay=true)
jaw = ta.rma(hl2, input.int(13, "Jaw"))
teeth = ta.rma(hl2, input.int(8, "Teeth"))
lips = ta.rma(hl2, input.int(5, "Lips"))
plot(jaw, "Jaw", color=#2962FF)
plot(teeth, "Teeth", color=#E91E63)
plot(lips, "Lips", color=#66BB6A)`,
  },
  {
    type: 'linreg',
    shortCode: 'LinReg',
    name: 'Linear Regression Channel',
    description: 'Rolling linear regression midline with upper and lower ±2σ deviation bands',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'trend',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 100,
    defaultStdDev: 2,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'period', label: 'Length', defaultValue: 100, min: 10, max: 300 },
      { key: 'stdDev', label: 'Dev', defaultValue: 2, min: 0.5, max: 5, step: 0.5 },
    ],
    pineSource: `//@version=6
indicator("Linear Regression Channel", overlay=true)
len = input.int(100, "Length")
mult = input.float(2.0, "Deviation")
mid = ta.linreg(close, len, 0)
dev = ta.stdev(close - mid, len) * mult
plot(mid, "Mid", color=#F23645)
plot(mid + dev, "Upper", color=#2962FF)
plot(mid - dev, "Lower", color=#2962FF)`,
  },
  {
    type: 'pivots',
    shortCode: 'Pivots',
    name: 'Pivot Points Standard',
    description: 'Classic floor pivot levels (P, R1, R2, S1, S2) computed from prior session H/L/C',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'support_resistance',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#F59E0B',
    paramDefs: [{ key: 'period', label: 'Lookback Bars', defaultValue: 20, min: 5, max: 200 }],
    pineSource: `//@version=6
indicator("Pivot Points Standard", overlay=true)
// Daily classic floor pivots: P = (H + L + C) / 3, R1 = 2P - L, S1 = 2P - H
[ph, pl, pc] = request.security(syminfo.tickerid, "D", [high[1], low[1], close[1]])
p = (ph + pl + pc) / 3
plot(p, "P", color=#F59E0B, style=plot.style_stepline)
plot(2 * p - pl, "R1", color=#F23645, style=plot.style_stepline)
plot(2 * p - ph, "S1", color=#089981, style=plot.style_stepline)`,
  },
  {
    type: 'zigzag',
    shortCode: 'ZigZag',
    name: 'Zig Zag',
    description: 'Connects significant swing highs and lows filtering out noise below threshold %',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'support_resistance',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultMultiplier: 2,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'period', label: 'Depth', defaultValue: 10, min: 3, max: 50 },
      { key: 'multiplier', label: 'Deviation %', defaultValue: 2, min: 0.2, max: 20, step: 0.2 },
    ],
    pineSource: `//@version=6
indicator("Zig Zag", overlay=true)
depth = input.int(10, "Depth", minval=2)
devPct = input.float(2.0, "Deviation (%)", step=0.2)
// Connects confirmed swing highs & lows exceeding deviation threshold`,
  },
  {
    type: 'adx',
    shortCode: 'ADX',
    name: 'Average Directional Index (ADX / DMI)',
    description: 'Measures trend strength (ADX) alongside directional lines (+DI / -DI)',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'trend',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultSignal: 14,
    defaultColor: '#F23645',
    paramDefs: [
      { key: 'period', label: 'DI Length', defaultValue: 14, min: 2, max: 100 },
      { key: 'signalPeriod', label: 'ADX Smooth', defaultValue: 14, min: 2, max: 100 },
    ],
    pineSource: `//@version=6
indicator("Directional Movement Index", shorttitle="DMI / ADX", overlay=false)
diLen = input.int(14, "DI Length")
adxLen = input.int(14, "ADX Smoothing")
[diplus, diminus, adx] = ta.dmi(diLen, adxLen)
plot(adx, "ADX", color=#F23645, linewidth=2)
plot(diplus, "+DI", color=#2962FF)
plot(diminus, "-DI", color=#FF6D00)
hline(25, "Trend Threshold", color=color.gray)`,
  },
  {
    type: 'aroon',
    shortCode: 'Aroon',
    name: 'Aroon',
    description: 'Measures time since highest high (Aroon Up) and lowest low (Aroon Down)',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'trend',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#FF6D00',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 14, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Aroon", overlay=false)
len = input.int(14, "Length", minval=1)
upper = 100 * (ta.highestbars(high, len + 1) + len) / len
lower = 100 * (ta.lowestbars(low, len + 1) + len) / len
plot(upper, "Aroon Up", color=#FF6D00)
plot(lower, "Aroon Down", color=#2962FF)`,
  },
  {
    type: 'vortex',
    shortCode: 'VI',
    name: 'Vortex Indicator',
    description: 'Captures positive (VI+) and negative (VI-) trend vortex crossovers',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'trend',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 14, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Vortex Indicator", shorttitle="VI", overlay=false)
len = input.int(14, "Period", minval=2)
vmp = math.sum(math.abs(high - low[1]), len)
vmm = math.sum(math.abs(low - high[1]), len)
str = math.sum(ta.atr(1), len)
plot(vmp / str, "VI +", color=#2962FF)
plot(vmm / str, "VI -", color=#E91E63)`,
  },
  {
    type: 'coppock',
    shortCode: 'Coppock',
    name: 'Coppock Curve',
    description: 'Long-term momentum indicator using WMA of combined 14 and 11 ROCs',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'trend',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultFast: 11,
    defaultSlow: 14,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'period', label: 'WMA Len', defaultValue: 10, min: 2, max: 100 },
      { key: 'slowPeriod', label: 'Long ROC', defaultValue: 14, min: 2, max: 100 },
      { key: 'fastPeriod', label: 'Short ROC', defaultValue: 11, min: 2, max: 100 },
    ],
    pineSource: `//@version=6
indicator("Coppock Curve", overlay=false)
wmaLen = input.int(10, "WMA Length")
longRoC = input.int(14, "Long RoC")
shortRoC = input.int(11, "Short RoC")
curve = ta.wma(ta.roc(close, longRoC) + ta.roc(close, shortRoC), wmaLen)
plot(curve, "Coppock", color=#2962FF)
hline(0, "Zero", color=color.gray)`,
  },

  // =========================================================================
  // 3. BUILT-IN TECHNICALS — MOMENTUM & OSCILLATORS (18)
  // =========================================================================
  {
    type: 'rsi',
    shortCode: 'RSI',
    name: 'Relative Strength Index',
    description: 'Wilder RSI oscillator (0–100) with RSI-based MA signal and 70/30 bands',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultSignal: 14,
    defaultColor: '#7E57C2',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [
      { key: 'period', label: 'RSI Length', defaultValue: 14, min: 2, max: 200 },
      { key: 'signalPeriod', label: 'MA Length', defaultValue: 14, min: 2, max: 200 },
    ],
    pineSource: `//@version=6
indicator("Relative Strength Index", shorttitle="RSI", overlay=false)
len = input.int(14, "RSI Length", minval=1)
maLen = input.int(14, "MA Length", minval=1)
rsi = ta.rsi(close, len)
plot(rsi, "RSI", color=#7E57C2, linewidth=2)
plot(ta.sma(rsi, maLen), "RSI-based MA", color=#F59E0B)
hline(70, "Upper Band", color=#787B86)
hline(50, "Middle Band", color=#787B86)
hline(30, "Lower Band", color=#787B86)`,
  },
  {
    type: 'macd',
    shortCode: 'MACD',
    name: 'Moving Average Convergence Divergence',
    description: 'MACD line, Signal EMA, and 4-color momentum histogram',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 12,
    defaultFast: 12,
    defaultSlow: 26,
    defaultSignal: 9,
    defaultColor: '#2962FF',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [
      { key: 'fastPeriod', label: 'Fast', defaultValue: 12, min: 2, max: 100 },
      { key: 'slowPeriod', label: 'Slow', defaultValue: 26, min: 5, max: 200 },
      { key: 'signalPeriod', label: 'Signal', defaultValue: 9, min: 2, max: 100 },
    ],
    pineSource: `//@version=6
indicator("MACD", overlay=false)
fast = input.int(12, "Fast Length")
slow = input.int(26, "Slow Length")
sig = input.int(9, "Signal Smoothing")
[macdLine, signalLine, histLine] = ta.macd(close, fast, slow, sig)
plot(histLine, "Histogram", style=plot.style_columns, color=histLine >= 0 ? (histLine[1] < histLine ? #26A69A : #B2DFDB) : (histLine[1] < histLine ? #FFCDD2 : #FF5252))
plot(macdLine, "MACD", color=#2962FF)
plot(signalLine, "Signal", color=#FF6D00)`,
  },
  {
    type: 'stoch',
    shortCode: 'Stoch',
    name: 'Stochastic',
    description: 'Fast %K and %D momentum oscillator with 80/20 overbought/oversold zones',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultFast: 1,
    defaultSignal: 3,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'period', label: '%K Length', defaultValue: 14, min: 2, max: 200 },
      { key: 'fastPeriod', label: '%K Smooth', defaultValue: 1, min: 1, max: 50 },
      { key: 'signalPeriod', label: '%D Smooth', defaultValue: 3, min: 1, max: 50 },
    ],
    pineSource: `//@version=6
indicator("Stochastic", shorttitle="Stoch", overlay=false)
periodK = input.int(14, "%K Length", minval=1)
smoothK = input.int(1, "%K Smoothing", minval=1)
periodD = input.int(3, "%D Smoothing", minval=1)
k = ta.sma(ta.stoch(close, high, low, periodK), smoothK)
d = ta.sma(k, periodD)
plot(k, "%K", color=#2962FF)
plot(d, "%D", color=#FF6D00)
hline(80, "Upper", color=#787B86)
hline(20, "Lower", color=#787B86)`,
  },
  {
    type: 'stoch_rsi',
    shortCode: 'Stoch RSI',
    name: 'Stochastic RSI',
    description: 'Applies Stochastic formula to RSI values for sensitive momentum turns',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultFast: 3,
    defaultSlow: 14,
    defaultSignal: 3,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'period', label: 'RSI Len', defaultValue: 14, min: 2, max: 100 },
      { key: 'slowPeriod', label: 'Stoch Len', defaultValue: 14, min: 2, max: 100 },
      { key: 'fastPeriod', label: 'K', defaultValue: 3, min: 1, max: 50 },
      { key: 'signalPeriod', label: 'D', defaultValue: 3, min: 1, max: 50 },
    ],
    pineSource: `//@version=6
indicator("Stochastic RSI", shorttitle="Stoch RSI", overlay=false)
rsiLen = input.int(14, "RSI Length")
stochLen = input.int(14, "Stochastic Length")
smoothK = input.int(3, "K")
smoothD = input.int(3, "D")
rsi1 = ta.rsi(close, rsiLen)
k = ta.sma(ta.stoch(rsi1, rsi1, rsi1, stochLen), smoothK)
d = ta.sma(k, smoothD)
plot(k, "K", color=#2962FF)
plot(d, "D", color=#FF6D00)
hline(80, "Upper")
hline(20, "Lower")`,
  },
  {
    type: 'cci',
    shortCode: 'CCI',
    name: 'Commodity Channel Index',
    description: 'Measures cyclical price deviation from its statistical mean (+100 / -100)',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Commodity Channel Index", shorttitle="CCI", overlay=false)
len = input.int(20, "Length", minval=1)
plot(ta.cci(hlc3, len), "CCI", color=#2962FF)
hline(100, "Upper", color=#787B86)
hline(0, "Middle", color=#787B86)
hline(-100, "Lower", color=#787B86)`,
  },
  {
    type: 'willr',
    shortCode: '%R',
    name: 'Williams %R',
    description: 'Momentum oscillator from 0 to -100 identifying overbought (-20) and oversold (-80)',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#7E57C2',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 14, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Williams %R", shorttitle="%R", overlay=false)
len = input.int(14, "Length", minval=1)
plot(ta.wpr(len), "%R", color=#7E57C2)
hline(-20, "Upper", color=#787B86)
hline(-80, "Lower", color=#787B86)`,
  },
  {
    type: 'mom',
    shortCode: 'Mom',
    name: 'Momentum',
    description: 'Measures net price change over the last N periods (close - close[N])',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultColor: '#2962FF',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 10, min: 1, max: 200 }],
    pineSource: `//@version=6
indicator("Momentum", shorttitle="Mom", overlay=false)
len = input.int(10, "Length", minval=1)
plot(ta.mom(close, len), "Mom", color=#2962FF)
hline(0, "Zero", color=#787B86)`,
  },
  {
    type: 'roc',
    shortCode: 'ROC',
    name: 'Rate Of Change',
    description: 'Percentage velocity of price change over N bars',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultColor: '#2962FF',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 9, min: 1, max: 200 }],
    pineSource: `//@version=6
indicator("Rate Of Change", shorttitle="ROC", overlay=false)
len = input.int(9, "Length", minval=1)
plot(ta.roc(close, len), "ROC", color=#2962FF)
hline(0, "Zero", color=#787B86)`,
  },
  {
    type: 'ao',
    shortCode: 'AO',
    name: 'Awesome Oscillator',
    description: 'Bill Williams 5/34 median price SMA difference histogram',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 5,
    defaultFast: 5,
    defaultSlow: 34,
    defaultColor: '#089981',
    paramDefs: [
      { key: 'fastPeriod', label: 'Fast', defaultValue: 5, min: 2, max: 100 },
      { key: 'slowPeriod', label: 'Slow', defaultValue: 34, min: 5, max: 200 },
    ],
    pineSource: `//@version=6
indicator("Awesome Oscillator", shorttitle="AO", overlay=false)
ao = ta.sma(hl2, 5) - ta.sma(hl2, 34)
diff = ao - ao[1]
plot(ao, "AO", color=diff >= 0 ? #089981 : #F23645, style=plot.style_columns)`,
  },
  {
    type: 'uo',
    shortCode: 'UO',
    name: 'Ultimate Oscillator',
    description: 'Multi-timeframe (7/14/28) buying-pressure oscillator reducing false divergences',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 7,
    defaultFast: 7,
    defaultSignal: 14,
    defaultSlow: 28,
    defaultColor: '#F23645',
    paramDefs: [
      { key: 'fastPeriod', label: 'Fast', defaultValue: 7, min: 2, max: 50 },
      { key: 'signalPeriod', label: 'Mid', defaultValue: 14, min: 3, max: 100 },
      { key: 'slowPeriod', label: 'Slow', defaultValue: 28, min: 5, max: 200 },
    ],
    pineSource: `//@version=6
indicator("Ultimate Oscillator", shorttitle="UO", overlay=false)
bp = close - math.min(low, close[1])
tr_ = math.max(high, close[1]) - math.min(low, close[1])
avg7 = math.sum(bp, 7) / math.sum(tr_, 7)
avg14 = math.sum(bp, 14) / math.sum(tr_, 14)
avg28 = math.sum(bp, 28) / math.sum(tr_, 28)
uo = 100 * (4 * avg7 + 2 * avg14 + avg28) / 7
plot(uo, "UO", color=#F23645)
hline(70)
hline(30)`,
  },
  {
    type: 'trix',
    shortCode: 'TRIX',
    name: 'TRIX',
    description: '1-bar rate-of-change of triple-smoothed log EMA filtering minor noise',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 18,
    defaultColor: '#F23645',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 18, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("TRIX", overlay=false)
len = input.int(18, "Length", minval=1)
out = 10000 * ta.change(ta.ema(ta.ema(ta.ema(math.log(close), len), len), len))
plot(out, "TRIX", color=#F23645)
hline(0, "Zero", color=#787B86)`,
  },
  {
    type: 'tsi',
    shortCode: 'TSI',
    name: 'True Strength Index',
    description: 'Double-smoothed momentum oscillator (25, 13, 13) with signal line',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 25,
    defaultSlow: 25,
    defaultFast: 13,
    defaultSignal: 13,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'slowPeriod', label: 'Long', defaultValue: 25, min: 2, max: 200 },
      { key: 'fastPeriod', label: 'Short', defaultValue: 13, min: 2, max: 100 },
      { key: 'signalPeriod', label: 'Signal', defaultValue: 13, min: 2, max: 100 },
    ],
    pineSource: `//@version=6
indicator("True Strength Index", shorttitle="TSI", overlay=false)
longLen = input.int(25, "Long Length")
shortLen = input.int(13, "Short Length")
sigLen = input.int(13, "Signal Length")
tsiVal = 100 * ta.tsi(close, shortLen, longLen)
plot(tsiVal, "TSI", color=#2962FF)
plot(ta.ema(tsiVal, sigLen), "Signal", color=#E91E63)
hline(0, "Zero", color=#787B86)`,
  },
  {
    type: 'cmo',
    shortCode: 'CMO',
    name: 'Chande Momentum Oscillator',
    description: 'Unscaled momentum index oscillating between -100 and +100',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 9, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Chande Momentum Oscillator", shorttitle="CMO", overlay=false)
len = input.int(9, "Length", minval=1)
plot(ta.cmo(close, len), "CMO", color=#2962FF)
hline(50)
hline(0)
hline(-50)`,
  },
  {
    type: 'fisher',
    shortCode: 'Fisher',
    name: 'Fisher Transform',
    description: 'Gaussian normalization of prices highlighting sharp turning points',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 9, min: 2, max: 100 }],
    pineSource: `//@version=6
indicator("Fisher Transform", shorttitle="Fisher", overlay=false)
len = input.int(9, "Length", minval=1)
high_ = ta.highest(hl2, len)
low_ = ta.lowest(hl2, len)
var float val = 0.0
val := 0.66 * ((hl2 - low_) / math.max(high_ - low_, 1e-10) - 0.5) + 0.67 * nz(val[1])
val := math.max(-0.999, math.min(0.999, val))
var float fish = 0.0
fish := 0.5 * math.log((1 + val) / (1 - val)) + 0.5 * nz(fish[1])
plot(fish, "Fisher", color=#2962FF)
plot(fish[1], "Trigger", color=#FF6D00)`,
  },
  {
    type: 'kst',
    shortCode: 'KST',
    name: 'Know Sure Thing',
    description: 'Martin Pring weighted sum of four smoothed ROC timeframes + signal line',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 9,
    defaultSignal: 9,
    defaultColor: '#089981',
    paramDefs: [{ key: 'signalPeriod', label: 'Signal', defaultValue: 9, min: 2, max: 50 }],
    pineSource: `//@version=6
indicator("Know Sure Thing", shorttitle="KST", overlay=false)
smaroc(roclen, smalen) => ta.sma(ta.roc(close, roclen), smalen)
kst = smaroc(10, 10) + 2 * smaroc(15, 10) + 3 * smaroc(20, 10) + 4 * smaroc(30, 15)
sig = ta.sma(kst, input.int(9, "Signal"))
plot(kst, "KST", color=#089981)
plot(sig, "Signal", color=#F23645)
hline(0, "Zero")`,
  },
  {
    type: 'dpo',
    shortCode: 'DPO',
    name: 'Detrended Price Oscillator',
    description: 'Strips out long-term trend to isolate short-term price cycles',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 21,
    defaultColor: '#43A047',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 21, min: 4, max: 200 }],
    pineSource: `//@version=6
indicator("Detrended Price Oscillator", shorttitle="DPO", overlay=false)
len = input.int(21, "Period", minval=2)
barsback = len / 2 + 1
ma = ta.sma(close, len)
plot(close - ma[barsback], "DPO", color=#43A047)
hline(0, "Zero")`,
  },
  {
    type: 'bop',
    shortCode: 'BOP',
    name: 'Balance of Power',
    description: 'Evaluates buyer vs seller strength: (Close - Open) / (High - Low)',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 1,
    defaultColor: '#F23645',
    paramDefs: [{ key: 'period', label: 'Smooth', defaultValue: 1, min: 1, max: 50 }],
    pineSource: `//@version=6
indicator("Balance of Power", shorttitle="BOP", overlay=false)
bop = (close - open) / math.max(high - low, 1e-10)
plot(bop, "BOP", color=#F23645)
hline(0, "Zero")`,
  },
  {
    type: 'elder_ray',
    shortCode: 'BBP',
    name: 'Bull Bear Power (Elder Ray)',
    description: 'Measures Bull Power (High - EMA13) and Bear Power (Low - EMA13)',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 13,
    defaultColor: '#089981',
    paramDefs: [{ key: 'period', label: 'EMA Length', defaultValue: 13, min: 2, max: 100 }],
    pineSource: `//@version=6
indicator("Bull Bear Power", shorttitle="BBP", overlay=false)
len = input.int(13, "Length")
ema13 = ta.ema(close, len)
bbp = (high - ema13) + (low - ema13)
plot(bbp, "BBP", color=bbp >= 0 ? #089981 : #F23645, style=plot.style_columns)
hline(0, "Zero")`,
  },

  // =========================================================================
  // 4. BUILT-IN TECHNICALS — VOLATILITY (10)
  // =========================================================================
  {
    type: 'bb',
    shortCode: 'BB',
    name: 'Bollinger Bands',
    description: 'Volatility envelope (±StdDev around SMA basis) on the price chart',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultStdDev: 2,
    defaultColor: '#2962FF',
    supportsSource: true,
    defaultSource: 'close',
    paramDefs: [
      { key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 300 },
      { key: 'stdDev', label: 'StdDev', defaultValue: 2, min: 0.5, max: 5, step: 0.5 },
    ],
    pineSource: `//@version=6
indicator("Bollinger Bands", shorttitle="BB", overlay=true)
len = input.int(20, "Length", minval=1)
mult = input.float(2.0, "StdDev", step=0.5)
basis = ta.sma(close, len)
dev = mult * ta.stdev(close, len)
plot(basis, "Basis", color=#FF6D00)
plot(basis + dev, "Upper", color=#2962FF)
plot(basis - dev, "Lower", color=#2962FF)`,
  },
  {
    type: 'bb_pctb',
    shortCode: 'BB %B',
    name: 'Bollinger Bands %B',
    description: 'Quantifies price position relative to upper (1.0) and lower (0.0) Bollinger Bands',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultStdDev: 2,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 300 },
      { key: 'stdDev', label: 'StdDev', defaultValue: 2, min: 0.5, max: 5, step: 0.5 },
    ],
    pineSource: `//@version=6
indicator("Bollinger Bands %B", shorttitle="BB %B", overlay=false)
len = input.int(20, "Length")
mult = input.float(2.0, "StdDev")
basis = ta.sma(close, len)
dev = mult * ta.stdev(close, len)
upper = basis + dev
lower = basis - dev
plot((close - lower) / (upper - lower), "%B", color=#2962FF)
hline(1, "Overbought")
hline(0, "Oversold")`,
  },
  {
    type: 'bbw',
    shortCode: 'BBW',
    name: 'Bollinger BandWidth',
    description: 'Measures percentage width between Bollinger Bands to detect squeezes',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultStdDev: 2,
    defaultColor: '#138484',
    paramDefs: [
      { key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 300 },
      { key: 'stdDev', label: 'StdDev', defaultValue: 2, min: 0.5, max: 5, step: 0.5 },
    ],
    pineSource: `//@version=6
indicator("Bollinger BandWidth", shorttitle="BBW", overlay=false)
len = input.int(20, "Length")
mult = input.float(2.0, "StdDev")
basis = ta.sma(close, len)
dev = mult * ta.stdev(close, len)
plot(((basis + dev) - (basis - dev)) / basis, "BBW", color=#138484)`,
  },
  {
    type: 'kc',
    shortCode: 'KC',
    name: 'Keltner Channels',
    description: 'ATR-based volatility channel around an EMA centerline',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultMultiplier: 2,
    defaultSignal: 10,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'period', label: 'EMA Len', defaultValue: 20, min: 2, max: 200 },
      { key: 'multiplier', label: 'Multiplier', defaultValue: 2, min: 0.5, max: 6, step: 0.5 },
      { key: 'signalPeriod', label: 'ATR Len', defaultValue: 10, min: 2, max: 100 },
    ],
    pineSource: `//@version=6
indicator("Keltner Channels", shorttitle="KC", overlay=true)
len = input.int(20, "Length")
mult = input.float(2.0, "Multiplier", step=0.5)
atrLen = input.int(10, "ATR Length")
ma = ta.ema(close, len)
rng = ta.atr(atrLen) * mult
plot(ma, "Basis", color=#2962FF)
plot(ma + rng, "Upper", color=#2962FF)
plot(ma - rng, "Lower", color=#2962FF)`,
  },
  {
    type: 'dc',
    shortCode: 'DC',
    name: 'Donchian Channels',
    description: 'N-period highest high, lowest low, and midpoint breakout channel',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 300 }],
    pineSource: `//@version=6
indicator("Donchian Channels", shorttitle="DC", overlay=true)
len = input.int(20, "Length", minval=1)
upper = ta.highest(high, len)
lower = ta.lowest(low, len)
plot(math.avg(upper, lower), "Basis", color=#FF6D00)
plot(upper, "Upper", color=#2962FF)
plot(lower, "Lower", color=#2962FF)`,
  },
  {
    type: 'envelopes',
    shortCode: 'Env',
    name: 'Moving Average Envelopes',
    description: 'Fixed percentage upper and lower bands plotted around an SMA',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultMultiplier: 2.5,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 300 },
      { key: 'multiplier', label: 'Percent %', defaultValue: 2.5, min: 0.1, max: 25, step: 0.5 },
    ],
    pineSource: `//@version=6
indicator("Envelope", shorttitle="Env", overlay=true)
len = input.int(20, "Length")
pct = input.float(2.5, "Percent", step=0.5) / 100.0
basis = ta.sma(close, len)
plot(basis, "Basis", color=#FF6D00)
plot(basis * (1 + pct), "Upper", color=#2962FF)
plot(basis * (1 - pct), "Lower", color=#2962FF)`,
  },
  {
    type: 'atr',
    shortCode: 'ATR',
    name: 'Average True Range',
    description: "Wilder's smoothed True Range measuring absolute price volatility",
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#B71C1C',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 14, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Average True Range", shorttitle="ATR", overlay=false)
len = input.int(14, "Length", minval=1)
plot(ta.atr(len), "ATR", color=#B71C1C, linewidth=2)`,
  },
  {
    type: 'stddev',
    shortCode: 'StdDev',
    name: 'Standard Deviation',
    description: 'Rolling population standard deviation of closing prices',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 300 }],
    pineSource: `//@version=6
indicator("Standard Deviation", shorttitle="StdDev", overlay=false)
len = input.int(20, "Length", minval=2)
plot(ta.stdev(close, len), "StdDev", color=#2962FF)`,
  },
  {
    type: 'hv',
    shortCode: 'HV',
    name: 'Historical Volatility',
    description: 'Annualized standard deviation of logarithmic bar returns (%)',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 10, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Historical Volatility", shorttitle="HV", overlay=false)
len = input.int(10, "Length", minval=2)
hv = 100 * ta.stdev(math.log(close / close[1]), len) * math.sqrt(252)
plot(hv, "HV", color=#2962FF)`,
  },
  {
    type: 'chop',
    shortCode: 'CHOP',
    name: 'Choppiness Index',
    description: 'Distinguishes sideways choppy ranges (>61.8) from directional trends (<38.2)',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volatility',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 14, min: 2, max: 100 }],
    pineSource: `//@version=6
indicator("Choppiness Index", shorttitle="CHOP", overlay=false)
len = input.int(14, "Length", minval=2)
ci = 100 * math.log10(math.sum(ta.atr(1), len) / (ta.highest(len) - ta.lowest(len))) / math.log10(len)
plot(ci, "CHOP", color=#2962FF)
hline(61.8, "Choppy")
hline(38.2, "Trending")`,
  },

  // =========================================================================
  // 5. BUILT-IN TECHNICALS — VOLUME (10)
  // =========================================================================
  {
    type: 'vwap',
    shortCode: 'VWAP',
    name: 'Volume Weighted Average Price (VWAP)',
    description: 'Session-anchored fair-value price weighted by bar volume + ±1σ bands',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 1,
    defaultMultiplier: 1,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'multiplier', label: 'Band σ', defaultValue: 1, min: 0, max: 4, step: 0.5 }],
    pineSource: `//@version=6
indicator("VWAP", overlay=true)
[vwapVal, upper, lower] = ta.vwap(hlc3, timeframe.change("D"), 1.0)
plot(vwapVal, "VWAP", color=#2962FF, linewidth=2)
plot(upper, "Upper Band", color=#089981)
plot(lower, "Lower Band", color=#089981)`,
  },
  {
    type: 'obv',
    shortCode: 'OBV',
    name: 'On Balance Volume',
    description: 'Cumulative volume flow adding volume on up-bars and subtracting on down-bars',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'MA Smooth', defaultValue: 20, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("On Balance Volume", shorttitle="OBV", overlay=false)
plot(ta.obv, "OBV", color=#2962FF, linewidth=2)`,
  },
  {
    type: 'adl',
    shortCode: 'Accum/Dist',
    name: 'Accumulation / Distribution',
    description: 'Tracks money flow location within each bar high-low range weighted by volume',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#999915',
    paramDefs: [],
    pineSource: `//@version=6
indicator("Accumulation/Distribution", shorttitle="Accum/Dist", overlay=false)
plot(ta.accdist, "Accum/Dist", color=#999915, linewidth=2)`,
  },
  {
    type: 'cmf',
    shortCode: 'CMF',
    name: 'Chaikin Money Flow',
    description: 'Measures institutional buying/selling pressure over N bars around zero',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#43A047',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 20, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Chaikin Money Flow", shorttitle="CMF", overlay=false)
len = input.int(20, "Length", minval=1)
ad = close == high and close == low or high == low ? 0 : ((2 * close - low - high) / (high - low)) * volume
mf = math.sum(ad, len) / math.sum(volume, len)
plot(mf, "CMF", color=#43A047, linewidth=2)
hline(0, "Zero")`,
  },
  {
    type: 'mfi',
    shortCode: 'MFI',
    name: 'Money Flow Index',
    description: 'Volume-weighted RSI oscillating 0–100 with 80/20 overbought/oversold bands',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#7E57C2',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 14, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Money Flow Index", shorttitle="MFI", overlay=false)
len = input.int(14, "Length", minval=1)
plot(ta.mfi(hlc3, len), "MFI", color=#7E57C2, linewidth=2)
hline(80, "Overbought")
hline(20, "Oversold")`,
  },
  {
    type: 'pvt',
    shortCode: 'PVT',
    name: 'Price Volume Trend',
    description: 'Cumulative volume scaled by percentage price change',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#2962FF',
    paramDefs: [],
    pineSource: `//@version=6
indicator("Price Volume Trend", shorttitle="PVT", overlay=false)
plot(ta.pvt, "PVT", color=#2962FF, linewidth=2)`,
  },
  {
    type: 'eom',
    shortCode: 'EOM',
    name: 'Ease of Movement',
    description: 'Relates price range movement to volume to spot low-resistance trends',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 14,
    defaultColor: '#43A047',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 14, min: 2, max: 200 }],
    pineSource: `//@version=6
indicator("Ease of Movement", shorttitle="EOM", overlay=false)
len = input.int(14, "Length")
div = input.int(10000, "Divisor")
eom = ta.sma(div * ta.change(hl2) * (high - low) / math.max(volume, 1), len)
plot(eom, "EOM", color=#43A047)
hline(0, "Zero")`,
  },
  {
    type: 'efi',
    shortCode: 'EFI',
    name: "Elder's Force Index",
    description: 'EMA of price change multiplied by volume measuring impulse power',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 13,
    defaultColor: '#F23645',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 13, min: 1, max: 200 }],
    pineSource: `//@version=6
indicator("Elder's Force Index", shorttitle="EFI", overlay=false)
len = input.int(13, "Length", minval=1)
plot(ta.ema(ta.change(close) * volume, len), "EFI", color=#F23645)
hline(0, "Zero")`,
  },
  {
    type: 'vol_osc',
    shortCode: 'Vol Osc',
    name: 'Volume Oscillator',
    description: 'Percentage spread between fast (5) and slow (10) volume EMAs',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 5,
    defaultFast: 5,
    defaultSlow: 10,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'fastPeriod', label: 'Short', defaultValue: 5, min: 1, max: 100 },
      { key: 'slowPeriod', label: 'Long', defaultValue: 10, min: 2, max: 200 },
    ],
    pineSource: `//@version=6
indicator("Volume Oscillator", shorttitle="Vol Osc", overlay=false)
shortLen = input.int(5, "Short Length")
longLen = input.int(10, "Long Length")
s = ta.ema(volume, shortLen)
l = ta.ema(volume, longLen)
plot(100 * (s - l) / math.max(l, 1), "Osc", color=#2962FF)
hline(0, "Zero")`,
  },
  {
    type: 'chaikin_osc',
    shortCode: 'Chaikin Osc',
    name: 'Chaikin Oscillator',
    description: 'EMA(3) minus EMA(10) of the Accumulation/Distribution line',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'volume',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 3,
    defaultFast: 3,
    defaultSlow: 10,
    defaultColor: '#EC407A',
    paramDefs: [
      { key: 'fastPeriod', label: 'Fast', defaultValue: 3, min: 2, max: 50 },
      { key: 'slowPeriod', label: 'Slow', defaultValue: 10, min: 3, max: 100 },
    ],
    pineSource: `//@version=6
indicator("Chaikin Oscillator", overlay=false)
fast = input.int(3, "Fast")
slow = input.int(10, "Slow")
osc = ta.ema(ta.accdist, fast) - ta.ema(ta.accdist, slow)
plot(osc, "Chaikin Osc", color=#EC407A)
hline(0, "Zero")`,
  },

  // =========================================================================
  // 6. FREE OPEN-SOURCE TRADINGVIEW COMMUNITY SCRIPTS (12 ICONIC SCRIPTS)
  // =========================================================================
  {
    type: 'sqzmom',
    shortCode: 'SQZMOM',
    name: 'Squeeze Momentum Indicator [LazyBear]',
    description: 'BB-inside-KC volatility squeeze detector with 4-color linear regression momentum histogram',
    sourceGroup: 'community',
    author: 'LazyBear',
    boosts: '95.2 K',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultStdDev: 2,
    defaultMultiplier: 1.5,
    defaultColor: '#089981',
    paramDefs: [
      { key: 'period', label: 'BB/KC Len', defaultValue: 20, min: 5, max: 100 },
      { key: 'stdDev', label: 'BB Mult', defaultValue: 2, min: 0.5, max: 4, step: 0.5 },
      { key: 'multiplier', label: 'KC Mult', defaultValue: 1.5, min: 0.5, max: 4, step: 0.25 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: Squeeze Momentum Indicator [LazyBear]
indicator("Squeeze Momentum Indicator [LazyBear]", shorttitle="SQZMOM_LB", overlay=false)
length = input.int(20, "BB Length")
mult = input.float(2.0, "BB MultFactor")
lengthKC = input.int(20, "KC Length")
multKC = input.float(1.5, "KC MultFactor")
basis = ta.sma(close, length)
dev = mult * ta.stdev(close, length)
upperBB = basis + dev, lowerBB = basis - dev
ma = ta.sma(close, lengthKC)
rangema = ta.sma(ta.tr(true), lengthKC)
upperKC = ma + rangema * multKC, lowerKC = ma - rangema * multKC
sqzOn = lowerBB > lowerKC and upperBB < upperKC
val = ta.linreg(close - math.avg(math.avg(ta.highest(high, lengthKC), ta.lowest(low, lengthKC)), ta.sma(close, lengthKC)), lengthKC, 0)
bcolor = val > 0 ? (val > nz(val[1]) ? #00E676 : #1B5E20) : (val < nz(val[1]) ? #FF1744 : #880E4F)
plot(val, color=bcolor, style=plot.style_histogram, linewidth=4)
plot(0, color=sqzOn ? color.black : color.gray, style=plot.style_cross, linewidth=2)`,
  },
  {
    type: 'wavetrend',
    shortCode: 'WT',
    name: 'WaveTrend Oscillator [LazyBear]',
    description: 'Smoothed channel momentum wave (WT1 / WT2) with ±60 overbought/oversold extremes',
    sourceGroup: 'community',
    author: 'LazyBear',
    boosts: '95.2 K',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultFast: 10,
    defaultSlow: 21,
    defaultColor: '#089981',
    paramDefs: [
      { key: 'fastPeriod', label: 'Channel n1', defaultValue: 10, min: 2, max: 100 },
      { key: 'slowPeriod', label: 'Avg n2', defaultValue: 21, min: 3, max: 100 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: WaveTrend Oscillator [LazyBear]
indicator("WaveTrend [LazyBear]", shorttitle="WT_LB", overlay=false)
n1 = input.int(10, "Channel Length")
n2 = input.int(21, "Average Length")
ap = hlc3
esa = ta.ema(ap, n1)
d = ta.ema(math.abs(ap - esa), n1)
ci = (ap - esa) / (0.015 * d)
wt1 = ta.ema(ci, n2)
wt2 = ta.sma(wt1, 4)
plot(wt1, "WT1", color=#089981)
plot(wt2, "WT2", color=#F23645)
plot(wt1 - wt2, "Diff", color=color.new(#2962FF, 60), style=plot.style_columns)
hline(60), hline(53), hline(0), hline(-53), hline(-60)`,
  },
  {
    type: 'vix_fix',
    shortCode: 'VixFix',
    name: 'CM_Williams_Vix_Fix [ChrisMoody]',
    description: 'Synthetic VIX panic-bottom detector highlighting fear capitulation spikes in green',
    sourceGroup: 'community',
    author: 'ChrisMoody',
    boosts: '34.1 K',
    category: 'volatility',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 22,
    defaultStdDev: 2,
    defaultSlow: 50,
    defaultColor: '#00E676',
    paramDefs: [
      { key: 'period', label: 'Lookback', defaultValue: 22, min: 5, max: 100 },
      { key: 'stdDev', label: 'BB StdDev', defaultValue: 2, min: 0.5, max: 4, step: 0.5 },
      { key: 'slowPeriod', label: 'Percentile LB', defaultValue: 50, min: 10, max: 200 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: CM_Williams_Vix_Fix [ChrisMoody]
indicator("CM_Williams_Vix_Fix", overlay=false)
pd = input.int(22, "LookBack Period")
bbl = input.int(20, "BB Length")
mult = input.float(2.0, "BB StdDev")
lb = input.int(50, "Lookback Percentile")
wvf = ((ta.highest(close, pd) - low) / ta.highest(close, pd)) * 100
sDev = mult * ta.stdev(wvf, bbl)
upperBand = ta.sma(wvf, bbl) + sDev
rangeHigh = ta.highest(wvf, lb) * 0.85
col = wvf >= upperBand or wvf >= rangeHigh ? #00E676 : #787B86
plot(wvf, "Williams Vix Fix", style=plot.style_histogram, linewidth=4, color=col)`,
  },
  {
    type: 'ssl_channel',
    shortCode: 'SSL',
    name: 'SSL Channel [ErwinBeckers]',
    description: 'High/Low SMA crossover trend channel flipping green up-channel and red down-channel',
    sourceGroup: 'community',
    author: 'ErwinBeckers',
    boosts: '14.8 K',
    category: 'trend',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultColor: '#089981',
    paramDefs: [{ key: 'period', label: 'Period', defaultValue: 10, min: 2, max: 200 }],
    pineSource: `//@version=6
// Open-Source Community Script: SSL Channel
indicator("SSL Channel", overlay=true)
len = input.int(10, "Period")
smaHigh = ta.sma(high, len)
smaLow = ta.sma(low, len)
var int hlv = 0
hlv := close > smaHigh ? 1 : close < smaLow ? -1 : hlv[1]
sslDown = hlv < 0 ? smaHigh : smaLow
sslUp = hlv < 0 ? smaLow : smaHigh
plot(sslUp, "SSL Up", color=#089981, linewidth=2)
plot(sslDown, "SSL Down", color=#F23645, linewidth=2)`,
  },
  {
    type: 'halftrend',
    shortCode: 'HalfTrend',
    name: 'HalfTrend [Everget]',
    description: 'Adaptive high/low trailing trend step line with ATR channel envelopes',
    sourceGroup: 'community',
    author: 'Everget',
    boosts: '19.4 K',
    category: 'trend',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 2,
    defaultMultiplier: 2,
    defaultColor: '#00BCD4',
    paramDefs: [
      { key: 'period', label: 'Amplitude', defaultValue: 2, min: 1, max: 30 },
      { key: 'multiplier', label: 'Channel Dev', defaultValue: 2, min: 0.5, max: 6, step: 0.5 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: HalfTrend [Everget]
indicator("HalfTrend", overlay=true)
amplitude = input.int(2, "Amplitude")
channelDeviation = input.float(2.0, "Channel Deviation")
// Adaptive high/low SMA trend switching with ATR/2 * dev channel`,
  },
  {
    type: 'ut_bot',
    shortCode: 'UT Bot',
    name: 'UT Bot Alerts [QuantNomad]',
    description: 'ATR trailing stop trend line generating clean buy/sell regime flips',
    sourceGroup: 'community',
    author: 'QuantNomad',
    boosts: '31.8 K',
    category: 'trend',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultMultiplier: 1,
    defaultColor: '#089981',
    paramDefs: [
      { key: 'multiplier', label: 'Key Value', defaultValue: 1, min: 0.5, max: 10, step: 0.5 },
      { key: 'period', label: 'ATR Period', defaultValue: 10, min: 2, max: 100 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: UT Bot Alerts [QuantNomad]
indicator("UT Bot Alerts", overlay=true)
a = input.float(1.0, "Key Value")
c = input.int(10, "ATR Period")
nLoss = a * ta.atr(c)
var float xATRTrailingStop = 0.0
xATRTrailingStop := close > nz(xATRTrailingStop[1]) and close[1] > nz(xATRTrailingStop[1]) ? math.max(nz(xATRTrailingStop[1]), close - nLoss) : close < nz(xATRTrailingStop[1]) and close[1] < nz(xATRTrailingStop[1]) ? math.min(nz(xATRTrailingStop[1]), close + nLoss) : close > nz(xATRTrailingStop[1]) ? close - nLoss : close + nLoss
plot(xATRTrailingStop, "Trailing Stop", color=close > xATRTrailingStop ? #089981 : #F23645, linewidth=2)`,
  },
  {
    type: 'chandelier',
    shortCode: 'CE',
    name: 'Chandelier Exit [Everget]',
    description: 'ATR trailing stop-loss levels anchored to highest high / lowest low',
    sourceGroup: 'community',
    author: 'Everget',
    boosts: '19.4 K',
    category: 'volatility',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 22,
    defaultMultiplier: 3,
    defaultColor: '#089981',
    paramDefs: [
      { key: 'period', label: 'ATR Period', defaultValue: 22, min: 2, max: 100 },
      { key: 'multiplier', label: 'ATR Mult', defaultValue: 3, min: 0.5, max: 8, step: 0.5 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: Chandelier Exit [Everget]
indicator("Chandelier Exit", shorttitle="CE", overlay=true)
length = input.int(22, "ATR Period")
mult = input.float(3.0, "ATR Multiplier")
atr = mult * ta.atr(length)
longStop = ta.highest(length) - atr
shortStop = ta.lowest(length) + atr
plot(longStop, "Long Stop", color=#089981)
plot(shortStop, "Short Stop", color=#F23645)`,
  },
  {
    type: 'hull_suite',
    shortCode: 'Hull Suite',
    name: 'Hull Suite [InSilico]',
    description: 'Dual Hull Moving Average (MHULL / SHULL) band shifting green bullish / red bearish',
    sourceGroup: 'community',
    author: 'InSilico',
    boosts: '22.7 K',
    category: 'moving_averages',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 55,
    defaultColor: '#00E676',
    paramDefs: [{ key: 'period', label: 'Length', defaultValue: 55, min: 5, max: 300 }],
    pineSource: `//@version=6
// Open-Source Community Script: Hull Suite [InSilico]
indicator("Hull Suite", overlay=true)
len = input.int(55, "Length")
mhull = ta.hma(close, len)
shull = mhull[2]
col = mhull > shull ? #00E676 : #FF1744
plot(mhull, "MHULL", color=col, linewidth=2)
plot(shull, "SHULL", color=col, linewidth=1)`,
  },
  {
    type: 'coral_trend',
    shortCode: 'Coral',
    name: 'Coral Trend Indicator [LazyBear]',
    description: 'Tillson T3-smoothed trend curve switching green on positive slope and red on negative slope',
    sourceGroup: 'community',
    author: 'LazyBear',
    boosts: '95.2 K',
    category: 'trend',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 21,
    defaultMultiplier: 0.4,
    defaultColor: '#089981',
    paramDefs: [
      { key: 'period', label: 'Smoothing', defaultValue: 21, min: 3, max: 200 },
      { key: 'multiplier', label: 'Constant D', defaultValue: 0.4, min: 0.1, max: 1.0, step: 0.1 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: Coral Trend Indicator [LazyBear]
indicator("Coral Trend Indicator [LazyBear]", overlay=true)
sm = input.int(21, "Smoothing Period")
cd = input.float(0.4, "Constant D", step=0.1)
// 6-pole IIR smoothed curve colored by bar-over-bar slope`,
  },
  {
    type: 'wae',
    shortCode: 'WAE',
    name: 'Waddah Attar Explosion [LazyBear]',
    description: 'MACD momentum explosion histogram vs Bollinger Band explosion line',
    sourceGroup: 'community',
    author: 'LazyBear',
    boosts: '95.2 K',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultFast: 20,
    defaultSlow: 40,
    defaultStdDev: 2,
    defaultMultiplier: 150,
    defaultColor: '#089981',
    paramDefs: [
      { key: 'multiplier', label: 'Sensitivity', defaultValue: 150, min: 20, max: 500, step: 10 },
      { key: 'fastPeriod', label: 'Fast EMA', defaultValue: 20, min: 5, max: 100 },
      { key: 'slowPeriod', label: 'Slow EMA', defaultValue: 40, min: 10, max: 200 },
      { key: 'period', label: 'BB Len', defaultValue: 20, min: 5, max: 100 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: Waddah Attar Explosion
indicator("Waddah Attar Explosion [LazyBear]", shorttitle="WAE", overlay=false)
sensitivity = input.int(150, "Sensitivity")
fastLength = input.int(20, "FastEMA Length")
slowLength = input.int(40, "SlowEMA Length")
channelLength = input.int(20, "BB Channel Length")
mult = input.float(2.0, "BB Stdev Multiplier")
calc_macd(src, f, s) => ta.ema(src, f) - ta.ema(src, s)
t1 = (calc_macd(close, fastLength, slowLength) - calc_macd(close[1], fastLength, slowLength)) * sensitivity
e1 = 2 * mult * ta.stdev(close, channelLength)
plot(t1 >= 0 ? t1 : 0, "Up", style=plot.style_columns, color=#089981)
plot(t1 < 0 ? -t1 : 0, "Down", style=plot.style_columns, color=#F23645)
plot(e1, "ExplosionLine", color=#A0522D, linewidth=2)`,
  },
  {
    type: 'qqe_mod',
    shortCode: 'QQE Mod',
    name: 'QQE Mod [Mihkel00]',
    description: 'Smoothed Qualitative Quantitative Estimation RSI oscillator centered on zero',
    sourceGroup: 'community',
    author: 'Mihkel00',
    boosts: '21.6 K',
    category: 'momentum',
    overlay: false,
    isOpenSource: true,
    defaultPeriod: 6,
    defaultFast: 5,
    defaultMultiplier: 3,
    defaultColor: '#00C3FF',
    paramDefs: [
      { key: 'period', label: 'RSI Len', defaultValue: 6, min: 2, max: 50 },
      { key: 'fastPeriod', label: 'Smoothing', defaultValue: 5, min: 2, max: 50 },
      { key: 'multiplier', label: 'QQE Factor', defaultValue: 3, min: 1, max: 10, step: 0.2 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: QQE Mod
indicator("QQE Mod", overlay=false)
rsiLen = input.int(6, "RSI Length")
sf = input.int(5, "RSI Smoothing")
qqeFactor = input.float(3.0, "Fast QQE Factor")
rsiMa = ta.ema(ta.rsi(close, rsiLen), sf)
plot(rsiMa - 50, "QQE Hist", style=plot.style_columns, color=rsiMa >= 50 ? #00C3FF : #FF0062)
hline(0, "Zero")`,
  },
  {
    type: 'pivot_hl',
    shortCode: 'Pivot HL',
    name: 'Pivot Points High Low',
    description: 'Confirmed structural swing High & Low step-levels (Open-Source Pivot HL)',
    sourceGroup: 'community',
    author: 'TradingView Open Source',
    category: 'support_resistance',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 10,
    defaultSignal: 10,
    defaultColor: '#2962FF',
    paramDefs: [
      { key: 'period', label: 'Left Bars', defaultValue: 10, min: 2, max: 60 },
      { key: 'signalPeriod', label: 'Right Bars', defaultValue: 10, min: 2, max: 60 },
    ],
    pineSource: `//@version=6
indicator("Pivot Points High Low", shorttitle="Pivots HL", overlay=true)
leftLen = input.int(10, "Pivot High Left")
rightLen = input.int(10, "Pivot High Right")
ph = ta.pivothigh(high, leftLen, rightLen)
pl = ta.pivotlow(low, leftLen, rightLen)
plot(ta.valuewhen(not na(ph), ph, 0), "Pivot High", color=#F23645, style=plot.style_stepline)
plot(ta.valuewhen(not na(pl), pl, 0), "Pivot Low", color=#089981, style=plot.style_stepline)`,
  },

  // =========================================================================
  // 7. MARKET SESSIONS, ASIAN SESSION RANGE, KILLZONES & DAILY RANGES (5)
  // =========================================================================
  {
    type: 'asian_session_range',
    shortCode: 'Asian Session Range',
    name: 'FXN - Asian Session Range',
    description: 'Highlights Asian, London, and New York session ranges and optional full-height session backgrounds with extended High/Low levels',
    sourceGroup: 'community',
    author: 'RobMinty',
    boosts: '17.9 K',
    category: 'sessions',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 6,
    defaultColor: '#6482AD',
    defaultParams: {
      startHourUtc: 0,
      endHourUtc: 6,
      londonStartUtc: 7,
      londonEndUtc: 11,
      nyStartUtc: 12,
      nyEndUtc: 16,
      extendHours: 14,
    },
    paramDefs: [
      { key: 'startHourUtc', label: 'Asian Start (UTC)', defaultValue: 0, min: 0, max: 23 },
      { key: 'endHourUtc', label: 'Asian End (UTC)', defaultValue: 6, min: 1, max: 24 },
      { key: 'londonStartUtc', label: 'London Start (UTC)', defaultValue: 7, min: 0, max: 23 },
      { key: 'londonEndUtc', label: 'London End (UTC)', defaultValue: 11, min: 1, max: 24 },
      { key: 'nyStartUtc', label: 'New York Start (UTC)', defaultValue: 12, min: 0, max: 23 },
      { key: 'nyEndUtc', label: 'New York End (UTC)', defaultValue: 16, min: 1, max: 24 },
      { key: 'extendHours', label: 'Extend Asian H/L (h)', defaultValue: 14, min: 0, max: 24 },
    ],
    styleDefs: [
      { key: 'asianBg', label: 'Asian Session Background Color', defaultEnabled: false, defaultColor: '#6482AD', defaultOpacity: 14 },
      { key: 'londonBg', label: 'London Session Background Color', defaultEnabled: false, defaultColor: '#4B9B8E', defaultOpacity: 14 },
      { key: 'nyBg', label: 'New York Session Background Color', defaultEnabled: false, defaultColor: '#8B95A5', defaultOpacity: 14 },
      { key: 'asianRange', label: 'Fill Asian Range Color', defaultEnabled: true, defaultColor: '#6482AD', defaultOpacity: 24 },
      { key: 'londonRange', label: 'Fill London Range Color', defaultEnabled: true, defaultColor: '#4B9B8E', defaultOpacity: 22 },
      { key: 'nyRange', label: 'Fill New York Range Color', defaultEnabled: true, defaultColor: '#8B95A5', defaultOpacity: 22 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: FXN - Asian Session Range by RobMinty
indicator("FXN - Asian Session Range", shorttitle="Asian Session Range", overlay=true, max_boxes_count=200, max_lines_count=200)
asianSess  = input.session("0000-0600", "Asian Session (UTC)")
londonSess = input.session("0700-1100", "London Session (UTC)")
nySess     = input.session("1200-1600", "New York Session (UTC)")
inAsia     = not na(time(timeframe.period, asianSess, "UTC"))
inLondon   = not na(time(timeframe.period, londonSess, "UTC"))
inNY       = not na(time(timeframe.period, nySess, "UTC"))
var float aHigh = na
var float aLow  = na
if inAsia and not inAsia[1]
    aHigh := high
    aLow  := low
else if inAsia
    aHigh := math.max(aHigh, high)
    aLow  := math.min(aLow, low)
plot(aHigh, "Asian High", color=#6482AD, style=plot.style_stepline)
plot(aLow, "Asian Low", color=#6482AD, style=plot.style_stepline)`,
  },
  {
    type: 'market_sessions',
    shortCode: 'Sessions',
    name: 'Sessions (Asian / London / New York)',
    description: 'DST-aware Asian (Tokyo), London, and New York session range boxes with 50% midlines and session High/Low levels',
    sourceGroup: 'community',
    author: 'LuxAlgo',
    boosts: '28.5 K',
    category: 'sessions',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 30,
    defaultColor: '#2962FF',
    paramDefs: [{ key: 'period', label: 'Max Days', defaultValue: 30, min: 3, max: 90 }],
    pineSource: `//@version=6
// Open-Source Community Script: Market Sessions (Tokyo / London / New York)
indicator("Sessions (Asian / London / New York)", shorttitle="Sessions", overlay=true, max_boxes_count=150)
inAsia   = not na(time(timeframe.period, "0900-1500", "Asia/Tokyo"))
inLondon = not na(time(timeframe.period, "0800-1130", "Europe/London"))
inNY     = not na(time(timeframe.period, "0800-1600", "America/New_York"))
bgcolor(inAsia ? color.new(#7E57C2, 90) : inLondon ? color.new(#2962FF, 90) : inNY ? color.new(#F59E0B, 90) : na)`,
  },
  {
    type: 'ict_killzones',
    shortCode: 'Killzones',
    name: 'ICT Killzones & Pivots',
    description: 'New York EST/EDT institutional Killzone boxes (Asia 20-00, London 02-05, NY AM 08:30-11:00, London Close 10-12)',
    sourceGroup: 'community',
    author: 'TFO',
    boosts: '15.1 K',
    category: 'sessions',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 20,
    defaultColor: '#089981',
    paramDefs: [{ key: 'period', label: 'Max Days', defaultValue: 20, min: 3, max: 60 }],
    pineSource: `//@version=6
// Open-Source Community Script: ICT Killzones (America/New_York)
indicator("ICT Killzones & Pivots", shorttitle="Killzones", overlay=true, max_boxes_count=200)
asiaKZ   = not na(time(timeframe.period, "2000-0000", "America/New_York"))
londonKZ = not na(time(timeframe.period, "0200-0500", "America/New_York"))
nyAmKZ   = not na(time(timeframe.period, "0830-1100", "America/New_York"))
lcKZ     = not na(time(timeframe.period, "1000-1200", "America/New_York"))
bgcolor(asiaKZ ? color.new(#7E57C2, 88) : londonKZ ? color.new(#2962FF, 88) : nyAmKZ ? color.new(#089981, 88) : lcKZ ? color.new(#F59E0B, 88) : na)`,
  },
  {
    type: 'prev_day_hl',
    shortCode: 'PDH/PDL',
    name: 'Previous Day High / Low / Open (PDH / PDL / PDO)',
    description: 'Plots prior trading day High (PDH), Low (PDL), 50% Midpoint, and current Day Open liquidity levels',
    sourceGroup: 'builtin',
    author: 'TradingView Built-in',
    category: 'sessions',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 1,
    defaultColor: '#F59E0B',
    paramDefs: [],
    pineSource: `//@version=6
indicator("Previous Day High / Low / Open", shorttitle="PDH/PDL", overlay=true)
[pdh, pdl, pdo] = request.security(syminfo.tickerid, "D", [high[1], low[1], open])
plot(pdh, "PDH", color=#F23645, style=plot.style_stepline, linewidth=2)
plot(pdl, "PDL", color=#089981, style=plot.style_stepline, linewidth=2)
plot(pdo, "Day Open", color=#F59E0B, style=plot.style_stepline)
plot((pdh + pdl) / 2, "PD 50%", color=#787B86, style=plot.style_stepline)`,
  },
  {
    type: 'orb_range',
    shortCode: 'ORB',
    name: 'Opening Range Breakout (ORB)',
    description: 'Captures the NY Opening Range (default 09:30 NY, first 60m) box and extends ORB High / Mid / Low across the session',
    sourceGroup: 'community',
    author: 'TradingView',
    boosts: '13.4 K',
    category: 'sessions',
    overlay: true,
    isOpenSource: true,
    defaultPeriod: 60,
    defaultColor: '#06B6D4',
    defaultParams: { openHourNy: 9, openMinNy: 30, extendHours: 6 },
    paramDefs: [
      { key: 'period', label: 'ORB Mins', defaultValue: 60, min: 15, max: 180, step: 15 },
      { key: 'openHourNy', label: 'NY Hour', defaultValue: 9, min: 0, max: 23 },
      { key: 'openMinNy', label: 'NY Min', defaultValue: 30, min: 0, max: 45, step: 15 },
    ],
    pineSource: `//@version=6
// Open-Source Community Script: Opening Range Breakout (ORB)
indicator("Opening Range Breakout (ORB)", shorttitle="ORB", overlay=true)
orbMins = input.int(60, "Opening Range Minutes", minval=15, maxval=180)
inOrb = not na(time(timeframe.period, "0930-1030", "America/New_York"))
var float orbH = na
var float orbL = na
if inOrb and not inOrb[1]
    orbH := high
    orbL := low
else if inOrb
    orbH := math.max(orbH, high)
    orbL := math.min(orbL, low)
plot(orbH, "ORB High", color=#06B6D4, style=plot.style_stepline, linewidth=2)
plot((orbH + orbL) / 2, "ORB Mid", color=#67E8F9, style=plot.style_stepline)
plot(orbL, "ORB Low", color=#06B6D4, style=plot.style_stepline, linewidth=2)`,
  },
];

export const INDICATOR_DEF_MAP: Record<ChartIndicatorType, TradingViewIndicatorDefinition> =
  Object.fromEntries(TRADINGVIEW_INDICATOR_CATALOG.map((d) => [d.type, d])) as Record<
    ChartIndicatorType,
    TradingViewIndicatorDefinition
  >;

export function getIndicatorDefinition(type: ChartIndicatorType): TradingViewIndicatorDefinition {
  return INDICATOR_DEF_MAP[type] ?? TRADINGVIEW_INDICATOR_CATALOG[0];
}

export function buildIndicatorLabel(ind: Partial<ChartIndicatorInstance> & { type: ChartIndicatorType }): string {
  const def = getIndicatorDefinition(ind.type);
  const p = ind.period ?? def.defaultPeriod;
  const f = ind.fastPeriod ?? def.defaultFast;
  const s = ind.slowPeriod ?? def.defaultSlow;
  const sig = ind.signalPeriod ?? def.defaultSignal;
  const sd = ind.stdDev ?? def.defaultStdDev;
  const mult = ind.multiplier ?? def.defaultMultiplier;

  switch (ind.type) {
    case 'vwap':
      return mult && mult > 0 ? `VWAP (±${mult}σ)` : 'VWAP';
    case 'bb':
      return `BB(${p}, ${sd ?? 2})`;
    case 'bb_pctb':
      return `BB %B(${p}, ${sd ?? 2})`;
    case 'bbw':
      return `BBW(${p}, ${sd ?? 2})`;
    case 'kc':
      return `KC(${p}, ${mult ?? 2}, ${sig ?? 10})`;
    case 'envelopes':
      return `Env(${p}, ${mult ?? 2.5}%)`;
    case 'supertrend':
      return `Supertrend(${p}, ${mult ?? 3})`;
    case 'macd':
      return `MACD(${f ?? 12}, ${s ?? 26}, ${sig ?? 9})`;
    case 'stoch':
      return `Stoch(${p}, ${f ?? 1}, ${sig ?? 3})`;
    case 'stoch_rsi':
      return `Stoch RSI(${p}, ${s ?? 14}, ${f ?? 3}, ${sig ?? 3})`;
    case 'ma_cross':
      return `MA Cross(${f ?? 9}, ${s ?? 21})`;
    case 'ichimoku':
      return `Ichimoku(${f ?? 9}, ${s ?? 26}, ${sig ?? 52})`;
    case 'alligator':
      return `Alligator(${s ?? 13}, ${sig ?? 8}, ${f ?? 5})`;
    case 'adx':
      return `ADX(${p}, ${sig ?? 14})`;
    case 'ao':
      return `AO(${f ?? 5}, ${s ?? 34})`;
    case 'uo':
      return `UO(${f ?? 7}, ${sig ?? 14}, ${s ?? 28})`;
    case 'tsi':
      return `TSI(${s ?? 25}, ${f ?? 13}, ${sig ?? 13})`;
    case 'coppock':
      return `Coppock(${p}, ${s ?? 14}, ${f ?? 11})`;
    case 'vol_osc':
      return `Vol Osc(${f ?? 5}, ${s ?? 10})`;
    case 'chaikin_osc':
      return `Chaikin Osc(${f ?? 3}, ${s ?? 10})`;
    case 'adl':
      return 'Accum/Dist';
    case 'pvt':
      return 'PVT';
    case 'kst':
      return `KST(${sig ?? 9})`;
    case 'psar':
      return `SAR(${ind.params?.start ?? 0.02}, ${ind.params?.increment ?? 0.02}, ${ind.params?.maximum ?? 0.2})`;
    case 'sqzmom':
      return `SQZMOM(${p}, ${sd ?? 2}, ${mult ?? 1.5})`;
    case 'wavetrend':
      return `WT(${f ?? 10}, ${s ?? 21})`;
    case 'vix_fix':
      return `VixFix(${p}, ${sd ?? 2})`;
    case 'ut_bot':
      return `UT Bot(${mult ?? 1}, ${p})`;
    case 'chandelier':
      return `Chandelier(${p}, ${mult ?? 3})`;
    case 'halftrend':
      return `HalfTrend(${p}, ${mult ?? 2})`;
    case 'wae':
      return `WAE(${mult ?? 150}, ${f ?? 20}, ${s ?? 40})`;
    case 'qqe_mod':
      return `QQE Mod(${p}, ${f ?? 5}, ${mult ?? 3})`;
    case 'pivot_hl':
      return `Pivots HL(${p}, ${sig ?? 10})`;
    case 'asian_session_range':
      return 'Asian Session Range';
    case 'market_sessions':
      return 'Sessions (Asia/LDN/NY)';
    case 'ict_killzones':
      return 'ICT Killzones';
    case 'prev_day_hl':
      return 'PDH / PDL / PDO';
    case 'orb_range': {
      const oh = String(ind.params?.openHourNy ?? 9).padStart(2, '0');
      const om = String(ind.params?.openMinNy ?? 30).padStart(2, '0');
      return `ORB ${p}m (${oh}:${om} NY)`;
    }
    default:
      return `${def.shortCode}(${p})`;
  }
}

export const DEFAULT_VISIBILITY_CONFIG: IndicatorVisibilityConfig = {
  minutes: true,
  hours: true,
  days: true,
  weeks: true,
  months: true,
};

export function getDefaultStyleConfig(
  type: ChartIndicatorType,
): Record<string, IndicatorStyleEntry> | undefined {
  const def = getIndicatorDefinition(type);
  if (!def.styleDefs || def.styleDefs.length === 0) return undefined;
  const out: Record<string, IndicatorStyleEntry> = {};
  for (const sd of def.styleDefs) {
    out[sd.key] = {
      enabled: sd.defaultEnabled,
      color: sd.defaultColor,
      opacity: sd.defaultOpacity,
    };
  }
  return out;
}

export function isIndicatorVisibleOnTimeframe(
  ind: ChartIndicatorInstance,
  tf?: Timeframe,
): boolean {
  if (!ind.visible) return false;
  if (!tf || !ind.visibility) return true;
  if (tf.endsWith('m')) return ind.visibility.minutes !== false;
  if (tf.endsWith('h')) return ind.visibility.hours !== false;
  if (tf === '1d') return ind.visibility.days !== false;
  if (tf === '1w') return ind.visibility.weeks !== false;
  return ind.visibility.months !== false;
}

function colorWithOpacity(hex: string, opacityPct: number): string {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  const a = Math.max(0, Math.min(1, opacityPct / 100));
  if (!Number.isFinite(num)) return `rgba(100, 130, 173, ${a.toFixed(2)})`;
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${a.toFixed(2)})`;
}

export function createIndicatorInstance(type: ChartIndicatorType): ChartIndicatorInstance {
  const def = getIndicatorDefinition(type);
  const ind: ChartIndicatorInstance = {
    id: `ind-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    period: def.defaultPeriod,
    color: def.defaultColor,
    visible: true,
    source: def.defaultSource,
    stdDev: def.defaultStdDev,
    multiplier: def.defaultMultiplier,
    fastPeriod: def.defaultFast,
    slowPeriod: def.defaultSlow,
    signalPeriod: def.defaultSignal,
    params: def.defaultParams ? { ...def.defaultParams } : undefined,
    styleConfig: getDefaultStyleConfig(type),
    visibility: { ...DEFAULT_VISIBILITY_CONFIG },
    label: '',
  };
  ind.label = buildIndicatorLabel(ind);
  return ind;
}

// =========================================================================
// CORE MATHEMATICAL HELPERS (Faithful to TradingView ta.* implementations)
// =========================================================================

function getSource(bars: OHLCVBar[], source: ChartIndicatorSource = 'close'): number[] {
  const n = bars.length;
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const b = bars[i];
    switch (source) {
      case 'open':
        out[i] = b.open;
        break;
      case 'high':
        out[i] = b.high;
        break;
      case 'low':
        out[i] = b.low;
        break;
      case 'hl2':
        out[i] = (b.high + b.low) / 2;
        break;
      case 'hlc3':
        out[i] = (b.high + b.low + b.close) / 3;
        break;
      case 'ohlc4':
        out[i] = (b.open + b.high + b.low + b.close) / 4;
        break;
      default:
        out[i] = b.close;
        break;
    }
  }
  return out;
}

function toPoints(bars: OHLCVBar[], vals: Array<number | null>, colors?: Array<string | undefined>): ComputedStudyPoint[] {
  const out: ComputedStudyPoint[] = [];
  for (let i = 0; i < bars.length; i++) {
    const v = vals[i];
    if (v !== null && Number.isFinite(v)) {
      const pt: ComputedStudyPoint = { time: bars[i].time, value: v };
      if (colors && colors[i]) pt.color = colors[i];
      out.push(pt);
    }
  }
  return out;
}

function smaArr(src: Array<number | null>, period: number): Array<number | null> {
  const p = Math.max(1, Math.round(period));
  const n = src.length;
  const out = new Array<number | null>(n).fill(null);
  let sum = 0;
  let valid = 0;
  for (let i = 0; i < n; i++) {
    const v = src[i];
    if (v !== null && Number.isFinite(v)) {
      sum += v;
      valid++;
    }
    if (i >= p) {
      const old = src[i - p];
      if (old !== null && Number.isFinite(old)) {
        sum -= old;
        valid--;
      }
    }
    if (i >= p - 1 && valid === p) {
      out[i] = sum / p;
    }
  }
  return out;
}

function emaArr(src: Array<number | null>, period: number): Array<number | null> {
  const p = Math.max(1, Math.round(period));
  const n = src.length;
  const out = new Array<number | null>(n).fill(null);
  const k = 2 / (p + 1);
  let ema: number | null = null;
  let seedSum = 0;
  let seedCount = 0;
  for (let i = 0; i < n; i++) {
    const v = src[i];
    if (v === null || !Number.isFinite(v)) continue;
    if (ema === null) {
      seedSum += v;
      seedCount++;
      if (seedCount === p) {
        ema = seedSum / p;
        out[i] = ema;
      }
    } else {
      ema = v * k + ema * (1 - k);
      out[i] = ema;
    }
  }
  return out;
}

function rmaArr(src: Array<number | null>, period: number): Array<number | null> {
  const p = Math.max(1, Math.round(period));
  const n = src.length;
  const out = new Array<number | null>(n).fill(null);
  const alpha = 1 / p;
  let rma: number | null = null;
  let seedSum = 0;
  let seedCount = 0;
  for (let i = 0; i < n; i++) {
    const v = src[i];
    if (v === null || !Number.isFinite(v)) continue;
    if (rma === null) {
      seedSum += v;
      seedCount++;
      if (seedCount === p) {
        rma = seedSum / p;
        out[i] = rma;
      }
    } else {
      rma = alpha * v + (1 - alpha) * rma;
      out[i] = rma;
    }
  }
  return out;
}

function wmaArr(src: Array<number | null>, period: number): Array<number | null> {
  const p = Math.max(1, Math.round(period));
  const n = src.length;
  const out = new Array<number | null>(n).fill(null);
  const denom = (p * (p + 1)) / 2;
  for (let i = p - 1; i < n; i++) {
    let sum = 0;
    let ok = true;
    for (let j = 0; j < p; j++) {
      const v = src[i - j];
      if (v === null || !Number.isFinite(v)) {
        ok = false;
        break;
      }
      sum += v * (p - j);
    }
    if (ok) out[i] = sum / denom;
  }
  return out;
}

function hmaArr(src: Array<number | null>, period: number): Array<number | null> {
  const p = Math.max(2, Math.round(period));
  const half = Math.max(1, Math.floor(p / 2));
  const sqrtP = Math.max(1, Math.round(Math.sqrt(p)));
  const wmaHalf = wmaArr(src, half);
  const wmaFull = wmaArr(src, p);
  const diff = src.map((_, i) =>
    wmaHalf[i] !== null && wmaFull[i] !== null ? 2 * wmaHalf[i]! - wmaFull[i]! : null,
  );
  return wmaArr(diff, sqrtP);
}

function stdevArr(src: Array<number | null>, period: number): Array<number | null> {
  const p = Math.max(2, Math.round(period));
  const n = src.length;
  const out = new Array<number | null>(n).fill(null);
  const means = smaArr(src, p);
  for (let i = p - 1; i < n; i++) {
    const m = means[i];
    if (m === null) continue;
    let sq = 0;
    let ok = true;
    for (let j = i - p + 1; j <= i; j++) {
      const v = src[j];
      if (v === null) {
        ok = false;
        break;
      }
      const d = v - m;
      sq += d * d;
    }
    if (ok) out[i] = Math.sqrt(sq / p);
  }
  return out;
}

function linregArr(src: Array<number | null>, period: number): Array<number | null> {
  const p = Math.max(2, Math.round(period));
  const n = src.length;
  const out = new Array<number | null>(n).fill(null);
  const sumX = (p * (p - 1)) / 2;
  const sumX2 = ((p - 1) * p * (2 * p - 1)) / 6;
  const denom = p * sumX2 - sumX * sumX;
  if (denom === 0) return out;
  for (let i = p - 1; i < n; i++) {
    let sumY = 0;
    let sumXY = 0;
    let ok = true;
    for (let j = 0; j < p; j++) {
      const v = src[i - p + 1 + j];
      if (v === null || !Number.isFinite(v)) {
        ok = false;
        break;
      }
      sumY += v;
      sumXY += j * v;
    }
    if (ok) {
      const slope = (p * sumXY - sumX * sumY) / denom;
      const intercept = (sumY - slope * sumX) / p;
      out[i] = intercept + slope * (p - 1);
    }
  }
  return out;
}

function trueRangeArr(bars: OHLCVBar[]): number[] {
  const n = bars.length;
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    if (i === 0) {
      out[i] = bars[i].high - bars[i].low;
    } else {
      const pc = bars[i - 1].close;
      out[i] = Math.max(
        bars[i].high - bars[i].low,
        Math.abs(bars[i].high - pc),
        Math.abs(bars[i].low - pc),
      );
    }
  }
  return out;
}

function atrArr(bars: OHLCVBar[], period: number): Array<number | null> {
  return rmaArr(trueRangeArr(bars), period);
}

function highestArr(src: Array<number | null>, period: number): Array<number | null> {
  const p = Math.max(1, Math.round(period));
  const n = src.length;
  const out = new Array<number | null>(n).fill(null);
  for (let i = p - 1; i < n; i++) {
    let hi = -Infinity;
    for (let j = i - p + 1; j <= i; j++) {
      const v = src[j];
      if (v !== null && v > hi) hi = v;
    }
    if (Number.isFinite(hi)) out[i] = hi;
  }
  return out;
}

function lowestArr(src: Array<number | null>, period: number): Array<number | null> {
  const p = Math.max(1, Math.round(period));
  const n = src.length;
  const out = new Array<number | null>(n).fill(null);
  for (let i = p - 1; i < n; i++) {
    let lo = Infinity;
    for (let j = i - p + 1; j <= i; j++) {
      const v = src[j];
      if (v !== null && v < lo) lo = v;
    }
    if (Number.isFinite(lo)) out[i] = lo;
  }
  return out;
}

function rsiArr(src: number[], period: number): Array<number | null> {
  const p = Math.max(2, Math.round(period));
  const n = src.length;
  const gains = new Array<number | null>(n).fill(null);
  const losses = new Array<number | null>(n).fill(null);
  for (let i = 1; i < n; i++) {
    const diff = src[i] - src[i - 1];
    gains[i] = diff > 0 ? diff : 0;
    losses[i] = diff < 0 ? -diff : 0;
  }
  const avgGain = rmaArr(gains, p);
  const avgLoss = rmaArr(losses, p);
  return src.map((_, i) => {
    const g = avgGain[i];
    const l = avgLoss[i];
    if (g === null || l === null) return null;
    if (l === 0) return 100;
    return 100 - 100 / (1 + g / l);
  });
}

function rocArr(src: number[], period: number): Array<number | null> {
  const p = Math.max(1, Math.round(period));
  const out = new Array<number | null>(src.length).fill(null);
  for (let i = p; i < src.length; i++) {
    const prev = src[i - p];
    if (prev !== 0) out[i] = ((src[i] - prev) / prev) * 100;
  }
  return out;
}

function adlArr(bars: OHLCVBar[]): number[] {
  const out = new Array<number>(bars.length);
  let cum = 0;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const span = b.high - b.low;
    const mfm = span > 0 ? (2 * b.close - b.low - b.high) / span : 0;
    cum += mfm * (b.volume || 1);
    out[i] = cum;
  }
  return out;
}

function shiftArr(src: Array<number | null>, offset: number): Array<number | null> {
  const n = src.length;
  const out = new Array<number | null>(n).fill(null);
  for (let i = 0; i < n; i++) {
    const idx = i - offset;
    if (idx >= 0 && idx < n) out[i] = src[idx];
  }
  return out;
}

// =========================================================================
// MAIN COMPUTATION ENGINE (ALL 75 FREE TRADINGVIEW INDICATORS)
// =========================================================================

export function computeSingleStudy(bars: OHLCVBar[], ind: ChartIndicatorInstance): ComputedCustomStudy {
  const def = getIndicatorDefinition(ind.type);
  const n = bars.length;
  const color = ind.color || def.defaultColor;
  const label = ind.label || buildIndicatorLabel(ind);
  const period = Math.max(1, Math.round(ind.period || def.defaultPeriod));
  const fast = Math.max(1, Math.round(ind.fastPeriod || def.defaultFast || period));
  const slow = Math.max(2, Math.round(ind.slowPeriod || def.defaultSlow || 26));
  const signal = Math.max(1, Math.round(ind.signalPeriod || def.defaultSignal || 9));
  const stdDev = Math.max(0.1, Number(ind.stdDev ?? def.defaultStdDev ?? 2));
  const mult = Number(ind.multiplier ?? def.defaultMultiplier ?? 2);
  const src = getSource(bars, ind.source ?? def.defaultSource ?? 'close');
  const highs = bars.map((b) => b.high);
  const lows = bars.map((b) => b.low);
  const closes = bars.map((b) => b.close);
  const vols = bars.map((b) => b.volume || 0);

  const plots: ComputedStudyPlot[] = [];
  let refLines: ComputedStudyRefLine[] | undefined;
  let boxes: ComputedStudyBox[] | undefined;
  let upperSeries: Array<{ time: number; value: number }> | undefined;
  let lowerSeries: Array<{ time: number; value: number }> | undefined;

  if (n < 2) {
    return { id: ind.id, type: ind.type, label, color, overlay: def.overlay, plots: [], series: [] };
  }

  switch (ind.type) {
    // --- MOVING AVERAGES ---
    case 'sma': {
      const data = toPoints(bars, smaArr(src, period));
      plots.push({ id: 'sma', name: 'SMA', kind: 'line', color, lineWidth: 2, data });
      break;
    }
    case 'ema': {
      const data = toPoints(bars, emaArr(src, period));
      plots.push({ id: 'ema', name: 'EMA', kind: 'line', color, lineWidth: 2, data });
      break;
    }
    case 'wma': {
      const data = toPoints(bars, wmaArr(src, period));
      plots.push({ id: 'wma', name: 'WMA', kind: 'line', color, lineWidth: 2, data });
      break;
    }
    case 'rma': {
      const data = toPoints(bars, rmaArr(src, period));
      plots.push({ id: 'rma', name: 'SMMA', kind: 'line', color, lineWidth: 2, data });
      break;
    }
    case 'hma': {
      const data = toPoints(bars, hmaArr(src, period));
      plots.push({ id: 'hma', name: 'HMA', kind: 'line', color, lineWidth: 2, data });
      break;
    }
    case 'dema': {
      const e1 = emaArr(src, period);
      const e2 = emaArr(e1, period);
      const vals = e1.map((v, i) => (v !== null && e2[i] !== null ? 2 * v - e2[i]! : null));
      plots.push({ id: 'dema', name: 'DEMA', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      break;
    }
    case 'tema': {
      const e1 = emaArr(src, period);
      const e2 = emaArr(e1, period);
      const e3 = emaArr(e2, period);
      const vals = e1.map((v, i) =>
        v !== null && e2[i] !== null && e3[i] !== null ? 3 * (v - e2[i]!) + e3[i]! : null,
      );
      plots.push({ id: 'tema', name: 'TEMA', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      break;
    }
    case 'vwma': {
      const pv = src.map((v, i) => v * Math.max(1, vols[i]));
      const vv = vols.map((v) => Math.max(1, v));
      const spv = smaArr(pv, period);
      const sv = smaArr(vv, period);
      const vals = spv.map((v, i) => (v !== null && sv[i] !== null && sv[i]! > 0 ? v / sv[i]! : null));
      plots.push({ id: 'vwma', name: 'VWMA', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      break;
    }
    case 'alma': {
      const offset = Math.min(0.99, Math.max(0.01, ind.params?.offset ?? 0.85));
      const sigma = Math.max(0.5, ind.params?.sigma ?? 6);
      const m = offset * (period - 1);
      const s = period / sigma;
      const weights = new Array<number>(period);
      let norm = 0;
      for (let j = 0; j < period; j++) {
        const w = Math.exp(-((j - m) * (j - m)) / (2 * s * s));
        weights[j] = w;
        norm += w;
      }
      const vals = new Array<number | null>(n).fill(null);
      for (let i = period - 1; i < n; i++) {
        let sum = 0;
        for (let j = 0; j < period; j++) sum += src[i - period + 1 + j] * weights[j];
        vals[i] = sum / norm;
      }
      plots.push({ id: 'alma', name: 'ALMA', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      break;
    }
    case 'kama': {
      const fastSC = 2 / (fast + 1);
      const slowSC = 2 / (slow + 1);
      const vals = new Array<number | null>(n).fill(null);
      let prev = src[Math.min(period, n - 1)];
      for (let i = period; i < n; i++) {
        const change = Math.abs(src[i] - src[i - period]);
        let volatility = 0;
        for (let j = i - period + 1; j <= i; j++) volatility += Math.abs(src[j] - src[j - 1]);
        const er = volatility > 0 ? change / volatility : 0;
        const sc = Math.pow(er * (fastSC - slowSC) + slowSC, 2);
        prev = i === period ? src[i] : prev + sc * (src[i] - prev);
        vals[i] = prev;
      }
      plots.push({ id: 'kama', name: 'KAMA', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      break;
    }
    case 'lsma': {
      plots.push({ id: 'lsma', name: 'LSMA', kind: 'line', color, lineWidth: 2, data: toPoints(bars, linregArr(src, period)) });
      break;
    }
    case 'mcginley': {
      const vals = new Array<number | null>(n).fill(null);
      let mg = src[0];
      vals[0] = mg;
      for (let i = 1; i < n; i++) {
        const ratio = mg > 0 ? src[i] / mg : 1;
        const denom = Math.max(0.1, period * Math.pow(ratio, 4));
        mg = mg + (src[i] - mg) / denom;
        vals[i] = mg;
      }
      plots.push({ id: 'mcginley', name: 'MD', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      break;
    }
    case 'ma_cross': {
      plots.push(
        { id: 'short', name: `SMA ${fast}`, kind: 'line', color, lineWidth: 2, data: toPoints(bars, smaArr(src, fast)) },
        { id: 'long', name: `SMA ${slow}`, kind: 'line', color: '#FF6D00', lineWidth: 2, data: toPoints(bars, smaArr(src, slow)) },
      );
      break;
    }
    case 'ema_ribbon': {
      const palette = ['#2962FF', '#00BCD4', '#26A69A', '#FF9800', '#F23645'];
      const offsets = [0, 10, 20, 30, 35];
      offsets.forEach((off, idx) => {
        const len = period + off;
        plots.push({
          id: `ema_${len}`,
          name: `EMA ${len}`,
          kind: 'line',
          color: palette[idx],
          lineWidth: 1,
          data: toPoints(bars, emaArr(src, len)),
        });
      });
      break;
    }

    // --- TREND & SUPPORT / RESISTANCE ---
    case 'supertrend': {
      const atr = atrArr(bars, Math.max(2, period));
      const vals = new Array<number | null>(n).fill(null);
      const ptColors = new Array<string | undefined>(n);
      let upperBand = 0;
      let lowerBand = 0;
      let dir: 'bull' | 'bear' = 'bull';
      for (let i = 0; i < n; i++) {
        const a = atr[i];
        if (a === null) continue;
        const hl2 = (bars[i].high + bars[i].low) / 2;
        const rawUpper = hl2 + mult * a;
        const rawLower = hl2 - mult * a;
        if (i === 0 || atr[i - 1] === null) {
          upperBand = rawUpper;
          lowerBand = rawLower;
          dir = bars[i].close >= hl2 ? 'bull' : 'bear';
        } else {
          const prevClose = bars[i - 1].close;
          upperBand = rawUpper < upperBand || prevClose > upperBand ? rawUpper : upperBand;
          lowerBand = rawLower > lowerBand || prevClose < lowerBand ? rawLower : lowerBand;
          if (dir === 'bull' && bars[i].close < lowerBand) dir = 'bear';
          else if (dir === 'bear' && bars[i].close > upperBand) dir = 'bull';
        }
        vals[i] = dir === 'bull' ? lowerBand : upperBand;
        ptColors[i] = dir === 'bull' ? '#089981' : '#F23645';
      }
      plots.push({
        id: 'st',
        name: 'Supertrend',
        kind: 'line',
        color: '#089981',
        lineWidth: 2,
        data: toPoints(bars, vals, ptColors),
      });
      break;
    }
    case 'ichimoku': {
      const donchian = (len: number) => {
        const hh = highestArr(highs, len);
        const ll = lowestArr(lows, len);
        return hh.map((h, i) => (h !== null && ll[i] !== null ? (h + ll[i]!) / 2 : null));
      };
      const conv = donchian(fast);
      const base = donchian(slow);
      const spanA = conv.map((c, i) => (c !== null && base[i] !== null ? (c + base[i]!) / 2 : null));
      const spanB = donchian(signal);
      const disp = Math.max(1, slow - 1);
      const leadA = shiftArr(spanA, disp);
      const leadB = shiftArr(spanB, disp);
      const chikou = shiftArr(closes, -disp);
      plots.push(
        { id: 'tenkan', name: 'Conversion', kind: 'line', color: '#2962FF', lineWidth: 1, data: toPoints(bars, conv) },
        { id: 'kijun', name: 'Base', kind: 'line', color: '#B71C1C', lineWidth: 1, data: toPoints(bars, base) },
        { id: 'spanA', name: 'Lead A', kind: 'line', color: '#089981', lineWidth: 1, lineStyle: 2, data: toPoints(bars, leadA) },
        { id: 'spanB', name: 'Lead B', kind: 'line', color: '#F23645', lineWidth: 1, lineStyle: 2, data: toPoints(bars, leadB) },
        { id: 'chikou', name: 'Lagging', kind: 'line', color: '#43A047', lineWidth: 1, data: toPoints(bars, chikou) },
      );
      break;
    }
    case 'psar': {
      const startAf = Math.max(0.002, ind.params?.start ?? 0.02);
      const incAf = Math.max(0.002, ind.params?.increment ?? 0.02);
      const maxAf = Math.max(startAf, ind.params?.maximum ?? 0.2);
      const vals = new Array<number | null>(n).fill(null);
      const ptColors = new Array<string | undefined>(n);
      let isUp = bars[1].close >= bars[0].close;
      let af = startAf;
      let ep = isUp ? bars[0].high : bars[0].low;
      let sar = isUp ? bars[0].low : bars[0].high;
      for (let i = 1; i < n; i++) {
        sar = sar + af * (ep - sar);
        if (isUp) {
          sar = Math.min(sar, bars[i - 1].low, i >= 2 ? bars[i - 2].low : bars[i - 1].low);
          if (bars[i].low < sar) {
            isUp = false;
            sar = ep;
            ep = bars[i].low;
            af = startAf;
          } else if (bars[i].high > ep) {
            ep = bars[i].high;
            af = Math.min(maxAf, af + incAf);
          }
        } else {
          sar = Math.max(sar, bars[i - 1].high, i >= 2 ? bars[i - 2].high : bars[i - 1].high);
          if (bars[i].high > sar) {
            isUp = true;
            sar = ep;
            ep = bars[i].high;
            af = startAf;
          } else if (bars[i].low < ep) {
            ep = bars[i].low;
            af = Math.min(maxAf, af + incAf);
          }
        }
        vals[i] = sar;
        ptColors[i] = isUp ? '#089981' : '#F23645';
      }
      plots.push({
        id: 'sar',
        name: 'SAR',
        kind: 'dots',
        color,
        pointRadius: 2.5,
        data: toPoints(bars, vals, ptColors),
      });
      break;
    }
    case 'alligator': {
      const hl2 = getSource(bars, 'hl2');
      const jaw = shiftArr(rmaArr(hl2, slow), 8);
      const teeth = shiftArr(rmaArr(hl2, signal), 5);
      const lips = shiftArr(rmaArr(hl2, fast), 3);
      plots.push(
        { id: 'jaw', name: 'Jaw', kind: 'line', color: '#2962FF', lineWidth: 2, data: toPoints(bars, jaw) },
        { id: 'teeth', name: 'Teeth', kind: 'line', color: '#E91E63', lineWidth: 2, data: toPoints(bars, teeth) },
        { id: 'lips', name: 'Lips', kind: 'line', color: '#66BB6A', lineWidth: 2, data: toPoints(bars, lips) },
      );
      break;
    }
    case 'linreg': {
      const mid = linregArr(closes, period);
      const resid = closes.map((c, i) => (mid[i] !== null ? c - mid[i]! : null));
      const sd = stdevArr(resid, period);
      const up = mid.map((m, i) => (m !== null && sd[i] !== null ? m + stdDev * sd[i]! : null));
      const lo = mid.map((m, i) => (m !== null && sd[i] !== null ? m - stdDev * sd[i]! : null));
      plots.push(
        { id: 'mid', name: 'Mid', kind: 'line', color: '#F23645', lineWidth: 1, lineStyle: 2, data: toPoints(bars, mid) },
        { id: 'upper', name: 'Upper', kind: 'line', color, lineWidth: 1, data: toPoints(bars, up) },
        { id: 'lower', name: 'Lower', kind: 'line', color, lineWidth: 1, data: toPoints(bars, lo) },
      );
      break;
    }
    case 'pivots': {
      const win = Math.max(5, period);
      const pArr = new Array<number | null>(n).fill(null);
      const r1Arr = new Array<number | null>(n).fill(null);
      const s1Arr = new Array<number | null>(n).fill(null);
      const r2Arr = new Array<number | null>(n).fill(null);
      const s2Arr = new Array<number | null>(n).fill(null);
      // Group into rolling blocks of `win` bars (or daily blocks if intraday)
      const isIntraday = n >= 2 && bars[1].time - bars[0].time < 43200;
      let prevH = bars[0].high;
      let prevL = bars[0].low;
      let prevC = bars[0].close;
      let curH = bars[0].high;
      let curL = bars[0].low;
      let curKey = isIntraday ? Math.floor(bars[0].time / 86400) : 0;
      let hasPrev = false;
      for (let i = 0; i < n; i++) {
        const key = isIntraday ? Math.floor(bars[i].time / 86400) : Math.floor(i / win);
        if (key !== curKey) {
          prevH = curH;
          prevL = curL;
          prevC = bars[i - 1].close;
          hasPrev = true;
          curH = bars[i].high;
          curL = bars[i].low;
          curKey = key;
        } else {
          if (bars[i].high > curH) curH = bars[i].high;
          if (bars[i].low < curL) curL = bars[i].low;
        }
        if (hasPrev) {
          const p = (prevH + prevL + prevC) / 3;
          pArr[i] = p;
          r1Arr[i] = 2 * p - prevL;
          s1Arr[i] = 2 * p - prevH;
          r2Arr[i] = p + (prevH - prevL);
          s2Arr[i] = p - (prevH - prevL);
        }
      }
      plots.push(
        { id: 'p', name: 'P', kind: 'step', color: '#F59E0B', lineWidth: 2, data: toPoints(bars, pArr) },
        { id: 'r1', name: 'R1', kind: 'step', color: '#F23645', lineWidth: 1, lineStyle: 2, data: toPoints(bars, r1Arr) },
        { id: 's1', name: 'S1', kind: 'step', color: '#089981', lineWidth: 1, lineStyle: 2, data: toPoints(bars, s1Arr) },
        { id: 'r2', name: 'R2', kind: 'step', color: '#EF5350', lineWidth: 1, lineStyle: 1, data: toPoints(bars, r2Arr) },
        { id: 's2', name: 'S2', kind: 'step', color: '#26A69A', lineWidth: 1, lineStyle: 1, data: toPoints(bars, s2Arr) },
      );
      break;
    }
    case 'zigzag': {
      const devPct = Math.max(0.1, mult) / 100;
      const pts: ComputedStudyPoint[] = [];
      let dir = 0; // 1 up, -1 down
      let lastIdx = 0;
      let lastPrice = bars[0].close;
      pts.push({ time: bars[0].time, value: lastPrice });
      for (let i = 1; i < n; i++) {
        const hi = bars[i].high;
        const lo = bars[i].low;
        if (dir >= 0) {
          if (hi >= lastPrice) {
            lastPrice = hi;
            lastIdx = i;
            pts[pts.length - 1] = { time: bars[i].time, value: lastPrice };
          } else if ((lastPrice - lo) / lastPrice >= devPct) {
            dir = -1;
            lastPrice = lo;
            lastIdx = i;
            pts.push({ time: bars[i].time, value: lastPrice });
          }
        } else {
          if (lo <= lastPrice) {
            lastPrice = lo;
            lastIdx = i;
            pts[pts.length - 1] = { time: bars[i].time, value: lastPrice };
          } else if ((hi - lastPrice) / lastPrice >= devPct) {
            dir = 1;
            lastPrice = hi;
            lastIdx = i;
            pts.push({ time: bars[i].time, value: lastPrice });
          }
        }
      }
      void lastIdx;
      plots.push({ id: 'zz', name: 'ZigZag', kind: 'line', color, lineWidth: 2, data: pts });
      break;
    }
    case 'adx': {
      const plusDM = new Array<number | null>(n).fill(null);
      const minusDM = new Array<number | null>(n).fill(null);
      const tr = trueRangeArr(bars);
      for (let i = 1; i < n; i++) {
        const up = bars[i].high - bars[i - 1].high;
        const dn = bars[i - 1].low - bars[i].low;
        plusDM[i] = up > dn && up > 0 ? up : 0;
        minusDM[i] = dn > up && dn > 0 ? dn : 0;
      }
      const smTR = rmaArr(tr, period);
      const smPlus = rmaArr(plusDM, period);
      const smMinus = rmaArr(minusDM, period);
      const diPlus = smTR.map((t, i) => (t && smPlus[i] !== null ? (100 * smPlus[i]!) / t : null));
      const diMinus = smTR.map((t, i) => (t && smMinus[i] !== null ? (100 * smMinus[i]!) / t : null));
      const dx = diPlus.map((p, i) => {
        const m = diMinus[i];
        if (p === null || m === null) return null;
        const s = p + m;
        return s > 0 ? (100 * Math.abs(p - m)) / s : 0;
      });
      const adx = rmaArr(dx, signal);
      plots.push(
        { id: 'adx', name: 'ADX', kind: 'line', color, lineWidth: 2, data: toPoints(bars, adx) },
        { id: 'di_p', name: '+DI', kind: 'line', color: '#2962FF', lineWidth: 1, data: toPoints(bars, diPlus) },
        { id: 'di_m', name: '-DI', kind: 'line', color: '#FF6D00', lineWidth: 1, data: toPoints(bars, diMinus) },
      );
      refLines = [{ value: 25, color: '#787B86', label: '25', lineStyle: 2 }];
      break;
    }
    case 'aroon': {
      const up = new Array<number | null>(n).fill(null);
      const dn = new Array<number | null>(n).fill(null);
      for (let i = period; i < n; i++) {
        let hiIdx = i;
        let loIdx = i;
        for (let j = i - period; j <= i; j++) {
          if (bars[j].high >= bars[hiIdx].high) hiIdx = j;
          if (bars[j].low <= bars[loIdx].low) loIdx = j;
        }
        up[i] = ((period - (i - hiIdx)) / period) * 100;
        dn[i] = ((period - (i - loIdx)) / period) * 100;
      }
      plots.push(
        { id: 'up', name: 'Aroon Up', kind: 'line', color: '#FF6D00', lineWidth: 2, data: toPoints(bars, up) },
        { id: 'dn', name: 'Aroon Down', kind: 'line', color: '#2962FF', lineWidth: 2, data: toPoints(bars, dn) },
      );
      refLines = [
        { value: 70, color: '#787B86', lineStyle: 2 },
        { value: 30, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }
    case 'vortex': {
      const vp = new Array<number | null>(n).fill(null);
      const vm = new Array<number | null>(n).fill(null);
      const tr = trueRangeArr(bars);
      for (let i = period; i < n; i++) {
        let sumP = 0;
        let sumM = 0;
        let sumTr = 0;
        for (let j = i - period + 1; j <= i; j++) {
          sumP += Math.abs(bars[j].high - bars[j - 1].low);
          sumM += Math.abs(bars[j].low - bars[j - 1].high);
          sumTr += tr[j];
        }
        if (sumTr > 0) {
          vp[i] = sumP / sumTr;
          vm[i] = sumM / sumTr;
        }
      }
      plots.push(
        { id: 'vip', name: 'VI +', kind: 'line', color: '#2962FF', lineWidth: 2, data: toPoints(bars, vp) },
        { id: 'vim', name: 'VI -', kind: 'line', color: '#E91E63', lineWidth: 2, data: toPoints(bars, vm) },
      );
      refLines = [{ value: 1, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'coppock': {
      const rLong = rocArr(closes, slow);
      const rShort = rocArr(closes, fast);
      const sum = closes.map((_, i) => (rLong[i] !== null && rShort[i] !== null ? rLong[i]! + rShort[i]! : null));
      plots.push({ id: 'coppock', name: 'Coppock', kind: 'line', color, lineWidth: 2, data: toPoints(bars, wmaArr(sum, period)) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }

    // --- MOMENTUM & OSCILLATORS ---
    case 'rsi': {
      const rsi = rsiArr(src, period);
      const rsiMa = smaArr(rsi, signal);
      plots.push(
        { id: 'rsi', name: 'RSI', kind: 'line', color, lineWidth: 2, data: toPoints(bars, rsi) },
        { id: 'rsi_ma', name: 'RSI MA', kind: 'line', color: '#F59E0B', lineWidth: 1, data: toPoints(bars, rsiMa) },
      );
      refLines = [
        { value: 70, color: '#787B86', label: '70', lineStyle: 2 },
        { value: 50, color: 'rgba(120,123,134,0.45)', lineStyle: 1 },
        { value: 30, color: '#787B86', label: '30', lineStyle: 2 },
      ];
      break;
    }
    case 'macd': {
      const emaFast = emaArr(src, fast);
      const emaSlow = emaArr(src, slow);
      const macdLine = src.map((_, i) =>
        emaFast[i] !== null && emaSlow[i] !== null ? emaFast[i]! - emaSlow[i]! : null,
      );
      const sigLine = emaArr(macdLine, signal);
      const histVals = macdLine.map((m, i) => (m !== null && sigLine[i] !== null ? m - sigLine[i]! : null));
      const histCols = histVals.map((h, i) => {
        if (h === null) return undefined;
        const prev = i > 0 ? histVals[i - 1] ?? 0 : 0;
        if (h >= 0) return h >= prev ? '#26A69A' : '#B2DFDB';
        return h <= prev ? '#FF5252' : '#FFCDD2';
      });
      plots.push(
        { id: 'hist', name: 'Hist', kind: 'histogram', color: '#26A69A', data: toPoints(bars, histVals, histCols) },
        { id: 'macd', name: 'MACD', kind: 'line', color, lineWidth: 2, data: toPoints(bars, macdLine) },
        { id: 'signal', name: 'Signal', kind: 'line', color: '#FF6D00', lineWidth: 1, data: toPoints(bars, sigLine) },
      );
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'stoch': {
      const hh = highestArr(highs, period);
      const ll = lowestArr(lows, period);
      const rawK = closes.map((c, i) => {
        const h = hh[i];
        const l = ll[i];
        if (h === null || l === null) return null;
        return h > l ? ((c - l) / (h - l)) * 100 : 50;
      });
      const k = smaArr(rawK, fast);
      const d = smaArr(k, signal);
      plots.push(
        { id: 'k', name: '%K', kind: 'line', color, lineWidth: 2, data: toPoints(bars, k) },
        { id: 'd', name: '%D', kind: 'line', color: '#FF6D00', lineWidth: 1, data: toPoints(bars, d) },
      );
      refLines = [
        { value: 80, color: '#787B86', lineStyle: 2 },
        { value: 20, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }
    case 'stoch_rsi': {
      const rsi = rsiArr(closes, period);
      const hh = highestArr(rsi, slow);
      const ll = lowestArr(rsi, slow);
      const raw = rsi.map((r, i) => {
        if (r === null || hh[i] === null || ll[i] === null) return null;
        const span = hh[i]! - ll[i]!;
        return span > 0 ? ((r - ll[i]!) / span) * 100 : 50;
      });
      const k = smaArr(raw, fast);
      const d = smaArr(k, signal);
      plots.push(
        { id: 'k', name: 'K', kind: 'line', color, lineWidth: 2, data: toPoints(bars, k) },
        { id: 'd', name: 'D', kind: 'line', color: '#FF6D00', lineWidth: 1, data: toPoints(bars, d) },
      );
      refLines = [
        { value: 80, color: '#787B86', lineStyle: 2 },
        { value: 20, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }
    case 'cci': {
      const tp = getSource(bars, 'hlc3');
      const tpSma = smaArr(tp, period);
      const vals = new Array<number | null>(n).fill(null);
      for (let i = period - 1; i < n; i++) {
        const m = tpSma[i];
        if (m === null) continue;
        let md = 0;
        for (let j = i - period + 1; j <= i; j++) md += Math.abs(tp[j] - m);
        md /= period;
        vals[i] = md > 0 ? (tp[i] - m) / (0.015 * md) : 0;
      }
      plots.push({ id: 'cci', name: 'CCI', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [
        { value: 100, color: '#787B86', lineStyle: 2 },
        { value: 0, color: 'rgba(120,123,134,0.45)', lineStyle: 1 },
        { value: -100, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }
    case 'willr': {
      const hh = highestArr(highs, period);
      const ll = lowestArr(lows, period);
      const vals = closes.map((c, i) => {
        if (hh[i] === null || ll[i] === null) return null;
        const span = hh[i]! - ll[i]!;
        return span > 0 ? ((hh[i]! - c) / span) * -100 : -50;
      });
      plots.push({ id: 'willr', name: '%R', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [
        { value: -20, color: '#787B86', lineStyle: 2 },
        { value: -80, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }
    case 'mom': {
      const vals = src.map((v, i) => (i >= period ? v - src[i - period] : null));
      plots.push({ id: 'mom', name: 'Mom', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'roc': {
      plots.push({ id: 'roc', name: 'ROC', kind: 'line', color, lineWidth: 2, data: toPoints(bars, rocArr(src, period)) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'ao': {
      const hl2 = getSource(bars, 'hl2');
      const fSma = smaArr(hl2, fast);
      const sSma = smaArr(hl2, slow);
      const vals = hl2.map((_, i) => (fSma[i] !== null && sSma[i] !== null ? fSma[i]! - sSma[i]! : null));
      const cols = vals.map((v, i) =>
        v === null ? undefined : i > 0 && vals[i - 1] !== null && v >= vals[i - 1]! ? '#089981' : '#F23645',
      );
      plots.push({ id: 'ao', name: 'AO', kind: 'histogram', color, data: toPoints(bars, vals, cols) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'uo': {
      const bp = new Array<number>(n).fill(0);
      const tr = new Array<number>(n).fill(0);
      for (let i = 1; i < n; i++) {
        const minL = Math.min(bars[i].low, bars[i - 1].close);
        const maxH = Math.max(bars[i].high, bars[i - 1].close);
        bp[i] = bars[i].close - minL;
        tr[i] = Math.max(1e-10, maxH - minL);
      }
      const avg = (len: number, idx: number) => {
        let sBp = 0;
        let sTr = 0;
        for (let j = idx - len + 1; j <= idx; j++) {
          sBp += bp[j];
          sTr += tr[j];
        }
        return sTr > 0 ? sBp / sTr : 0;
      };
      const maxLen = Math.max(fast, signal, slow);
      const vals = new Array<number | null>(n).fill(null);
      for (let i = maxLen; i < n; i++) {
        vals[i] = (100 * (4 * avg(fast, i) + 2 * avg(signal, i) + avg(slow, i))) / 7;
      }
      plots.push({ id: 'uo', name: 'UO', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [
        { value: 70, color: '#787B86', lineStyle: 2 },
        { value: 30, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }
    case 'trix': {
      const logs = closes.map((c) => Math.log(Math.max(1e-10, c)));
      const e3 = emaArr(emaArr(emaArr(logs, period), period), period);
      const vals = e3.map((v, i) => (i > 0 && v !== null && e3[i - 1] !== null ? 10000 * (v - e3[i - 1]!) : null));
      plots.push({ id: 'trix', name: 'TRIX', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'tsi': {
      const pc = closes.map((c, i) => (i > 0 ? c - closes[i - 1] : null));
      const apc = pc.map((v) => (v !== null ? Math.abs(v) : null));
      const dsPc = emaArr(emaArr(pc, slow), fast);
      const dsApc = emaArr(emaArr(apc, slow), fast);
      const tsi = dsPc.map((v, i) => (v !== null && dsApc[i] !== null && dsApc[i]! > 0 ? (100 * v) / dsApc[i]! : null));
      const sig = emaArr(tsi, signal);
      plots.push(
        { id: 'tsi', name: 'TSI', kind: 'line', color, lineWidth: 2, data: toPoints(bars, tsi) },
        { id: 'sig', name: 'Signal', kind: 'line', color: '#E91E63', lineWidth: 1, data: toPoints(bars, sig) },
      );
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'cmo': {
      const vals = new Array<number | null>(n).fill(null);
      for (let i = period; i < n; i++) {
        let up = 0;
        let dn = 0;
        for (let j = i - period + 1; j <= i; j++) {
          const d = closes[j] - closes[j - 1];
          if (d > 0) up += d;
          else dn -= d;
        }
        vals[i] = up + dn > 0 ? (100 * (up - dn)) / (up + dn) : 0;
      }
      plots.push({ id: 'cmo', name: 'CMO', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [
        { value: 50, color: '#787B86', lineStyle: 2 },
        { value: 0, color: 'rgba(120,123,134,0.45)', lineStyle: 1 },
        { value: -50, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }
    case 'fisher': {
      const hl2 = getSource(bars, 'hl2');
      const hh = highestArr(hl2, period);
      const ll = lowestArr(hl2, period);
      const fish = new Array<number | null>(n).fill(null);
      const trig = new Array<number | null>(n).fill(null);
      let val = 0;
      let prevFish = 0;
      for (let i = period - 1; i < n; i++) {
        const span = Math.max(1e-10, (hh[i] ?? hl2[i]) - (ll[i] ?? hl2[i]));
        val = 0.66 * ((hl2[i] - (ll[i] ?? hl2[i])) / span - 0.5) + 0.67 * val;
        val = Math.max(-0.999, Math.min(0.999, val));
        const f = 0.5 * Math.log((1 + val) / (1 - val)) + 0.5 * prevFish;
        trig[i] = prevFish;
        fish[i] = f;
        prevFish = f;
      }
      plots.push(
        { id: 'fisher', name: 'Fisher', kind: 'line', color, lineWidth: 2, data: toPoints(bars, fish) },
        { id: 'trigger', name: 'Trigger', kind: 'line', color: '#FF6D00', lineWidth: 1, data: toPoints(bars, trig) },
      );
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'kst': {
      const r1 = smaArr(rocArr(closes, 10), 10);
      const r2 = smaArr(rocArr(closes, 15), 10);
      const r3 = smaArr(rocArr(closes, 20), 10);
      const r4 = smaArr(rocArr(closes, 30), 15);
      const kst = closes.map((_, i) =>
        r1[i] !== null && r2[i] !== null && r3[i] !== null && r4[i] !== null
          ? r1[i]! + 2 * r2[i]! + 3 * r3[i]! + 4 * r4[i]!
          : null,
      );
      const sig = smaArr(kst, signal);
      plots.push(
        { id: 'kst', name: 'KST', kind: 'line', color, lineWidth: 2, data: toPoints(bars, kst) },
        { id: 'sig', name: 'Signal', kind: 'line', color: '#F23645', lineWidth: 1, data: toPoints(bars, sig) },
      );
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'dpo': {
      const shift = Math.floor(period / 2) + 1;
      const ma = smaArr(closes, period);
      const vals = closes.map((c, i) => (i >= shift && ma[i - shift] !== null ? c - ma[i - shift]! : null));
      plots.push({ id: 'dpo', name: 'DPO', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'bop': {
      const raw = bars.map((b) => (b.high > b.low ? (b.close - b.open) / (b.high - b.low) : 0));
      const vals = period > 1 ? smaArr(raw, period) : raw;
      plots.push({ id: 'bop', name: 'BOP', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'elder_ray': {
      const ema = emaArr(closes, period);
      const vals = bars.map((b, i) => (ema[i] !== null ? b.high - ema[i]! + (b.low - ema[i]!) : null));
      const cols = vals.map((v) => (v === null ? undefined : v >= 0 ? '#089981' : '#F23645'));
      plots.push({ id: 'bbp', name: 'BBP', kind: 'histogram', color, data: toPoints(bars, vals, cols) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }

    // --- VOLATILITY ---
    case 'bb': {
      const basis = smaArr(src, period);
      const sd = stdevArr(src, period);
      const up = basis.map((m, i) => (m !== null && sd[i] !== null ? m + stdDev * sd[i]! : null));
      const lo = basis.map((m, i) => (m !== null && sd[i] !== null ? m - stdDev * sd[i]! : null));
      const midPts = toPoints(bars, basis);
      const upPts = toPoints(bars, up);
      const loPts = toPoints(bars, lo);
      upperSeries = upPts;
      lowerSeries = loPts;
      plots.push(
        { id: 'basis', name: 'Basis', kind: 'line', color: '#FF6D00', lineWidth: 1, data: midPts },
        { id: 'upper', name: 'Upper', kind: 'line', color, lineWidth: 1, data: upPts },
        { id: 'lower', name: 'Lower', kind: 'line', color, lineWidth: 1, data: loPts },
      );
      break;
    }
    case 'bb_pctb': {
      const basis = smaArr(closes, period);
      const sd = stdevArr(closes, period);
      const vals = closes.map((c, i) => {
        if (basis[i] === null || sd[i] === null) return null;
        const span = 2 * stdDev * sd[i]!;
        return span > 0 ? (c - (basis[i]! - stdDev * sd[i]!)) / span : 0.5;
      });
      plots.push({ id: 'pctb', name: '%B', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [
        { value: 1, color: '#787B86', lineStyle: 2 },
        { value: 0.5, color: 'rgba(120,123,134,0.4)', lineStyle: 1 },
        { value: 0, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }
    case 'bbw': {
      const basis = smaArr(closes, period);
      const sd = stdevArr(closes, period);
      const vals = basis.map((m, i) => (m && sd[i] !== null ? (2 * stdDev * sd[i]!) / m : null));
      plots.push({ id: 'bbw', name: 'BBW', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      break;
    }
    case 'kc': {
      const basis = emaArr(closes, period);
      const atr = atrArr(bars, signal);
      const up = basis.map((m, i) => (m !== null && atr[i] !== null ? m + mult * atr[i]! : null));
      const lo = basis.map((m, i) => (m !== null && atr[i] !== null ? m - mult * atr[i]! : null));
      plots.push(
        { id: 'basis', name: 'Basis', kind: 'line', color, lineWidth: 1, lineStyle: 2, data: toPoints(bars, basis) },
        { id: 'upper', name: 'Upper', kind: 'line', color, lineWidth: 1, data: toPoints(bars, up) },
        { id: 'lower', name: 'Lower', kind: 'line', color, lineWidth: 1, data: toPoints(bars, lo) },
      );
      break;
    }
    case 'dc': {
      const up = highestArr(highs, period);
      const lo = lowestArr(lows, period);
      const mid = up.map((u, i) => (u !== null && lo[i] !== null ? (u + lo[i]!) / 2 : null));
      plots.push(
        { id: 'basis', name: 'Basis', kind: 'line', color: '#FF6D00', lineWidth: 1, lineStyle: 2, data: toPoints(bars, mid) },
        { id: 'upper', name: 'Upper', kind: 'line', color, lineWidth: 1, data: toPoints(bars, up) },
        { id: 'lower', name: 'Lower', kind: 'line', color, lineWidth: 1, data: toPoints(bars, lo) },
      );
      break;
    }
    case 'envelopes': {
      const basis = smaArr(closes, period);
      const pct = mult / 100;
      const up = basis.map((m) => (m !== null ? m * (1 + pct) : null));
      const lo = basis.map((m) => (m !== null ? m * (1 - pct) : null));
      plots.push(
        { id: 'basis', name: 'Basis', kind: 'line', color: '#FF6D00', lineWidth: 1, data: toPoints(bars, basis) },
        { id: 'upper', name: 'Upper', kind: 'line', color, lineWidth: 1, data: toPoints(bars, up) },
        { id: 'lower', name: 'Lower', kind: 'line', color, lineWidth: 1, data: toPoints(bars, lo) },
      );
      break;
    }
    case 'atr': {
      plots.push({ id: 'atr', name: 'ATR', kind: 'line', color, lineWidth: 2, data: toPoints(bars, atrArr(bars, period)) });
      break;
    }
    case 'stddev': {
      plots.push({ id: 'stddev', name: 'StdDev', kind: 'line', color, lineWidth: 2, data: toPoints(bars, stdevArr(closes, period)) });
      break;
    }
    case 'hv': {
      const logRet = closes.map((c, i) => (i > 0 && closes[i - 1] > 0 ? Math.log(c / closes[i - 1]) : null));
      const sd = stdevArr(logRet, period);
      const ann = sd.map((v) => (v !== null ? v * Math.sqrt(252) * 100 : null));
      plots.push({ id: 'hv', name: 'HV', kind: 'line', color, lineWidth: 2, data: toPoints(bars, ann) });
      break;
    }
    case 'chop': {
      const tr = trueRangeArr(bars);
      const hh = highestArr(highs, period);
      const ll = lowestArr(lows, period);
      const vals = new Array<number | null>(n).fill(null);
      const logLen = Math.log10(Math.max(2, period));
      for (let i = period - 1; i < n; i++) {
        let sumTr = 0;
        for (let j = i - period + 1; j <= i; j++) sumTr += tr[j];
        const span = (hh[i] ?? 0) - (ll[i] ?? 0);
        if (span > 0 && sumTr > 0) {
          vals[i] = (100 * Math.log10(sumTr / span)) / logLen;
        }
      }
      plots.push({ id: 'chop', name: 'CHOP', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [
        { value: 61.8, color: '#787B86', lineStyle: 2 },
        { value: 38.2, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }

    // --- VOLUME ---
    case 'vwap': {
      const vwapVals = new Array<number | null>(n).fill(null);
      const upVals = new Array<number | null>(n).fill(null);
      const loVals = new Array<number | null>(n).fill(null);
      let cumPv = 0;
      let cumVol = 0;
      let cumP2v = 0;
      let lastDay = -1;
      for (let i = 0; i < n; i++) {
        const b = bars[i];
        const day = Math.floor(b.time / 86400);
        if (day !== lastDay) {
          cumPv = 0;
          cumVol = 0;
          cumP2v = 0;
          lastDay = day;
        }
        const typ = (b.high + b.low + b.close) / 3;
        const v = Math.max(1, b.volume || 1);
        cumPv += typ * v;
        cumP2v += typ * typ * v;
        cumVol += v;
        const vw = cumPv / cumVol;
        const variance = Math.max(0, cumP2v / cumVol - vw * vw);
        const sd = Math.sqrt(variance);
        vwapVals[i] = vw;
        if (mult > 0) {
          upVals[i] = vw + mult * sd;
          loVals[i] = vw - mult * sd;
        }
      }
      plots.push({ id: 'vwap', name: 'VWAP', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vwapVals) });
      if (mult > 0) {
        plots.push(
          { id: 'vwap_u', name: '+σ', kind: 'line', color: '#089981', lineWidth: 1, lineStyle: 2, data: toPoints(bars, upVals) },
          { id: 'vwap_l', name: '-σ', kind: 'line', color: '#089981', lineWidth: 1, lineStyle: 2, data: toPoints(bars, loVals) },
        );
      }
      break;
    }
    case 'obv': {
      const obv = new Array<number>(n).fill(0);
      for (let i = 1; i < n; i++) {
        const v = bars[i].volume || 1;
        obv[i] =
          bars[i].close > bars[i - 1].close
            ? obv[i - 1] + v
            : bars[i].close < bars[i - 1].close
              ? obv[i - 1] - v
              : obv[i - 1];
      }
      plots.push({ id: 'obv', name: 'OBV', kind: 'line', color, lineWidth: 2, data: toPoints(bars, obv) });
      break;
    }
    case 'adl': {
      plots.push({ id: 'adl', name: 'A/D', kind: 'line', color, lineWidth: 2, data: toPoints(bars, adlArr(bars)) });
      break;
    }
    case 'cmf': {
      const mfv = bars.map((b) => {
        const span = b.high - b.low;
        const mfm = span > 0 ? (2 * b.close - b.low - b.high) / span : 0;
        return mfm * Math.max(1, b.volume || 1);
      });
      const vv = bars.map((b) => Math.max(1, b.volume || 1));
      const vals = new Array<number | null>(n).fill(null);
      for (let i = period - 1; i < n; i++) {
        let sMfv = 0;
        let sV = 0;
        for (let j = i - period + 1; j <= i; j++) {
          sMfv += mfv[j];
          sV += vv[j];
        }
        vals[i] = sV > 0 ? sMfv / sV : 0;
      }
      plots.push({ id: 'cmf', name: 'CMF', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'mfi': {
      const tp = getSource(bars, 'hlc3');
      const posFlow = new Array<number>(n).fill(0);
      const negFlow = new Array<number>(n).fill(0);
      for (let i = 1; i < n; i++) {
        const raw = tp[i] * Math.max(1, vols[i] || 1);
        if (tp[i] > tp[i - 1]) posFlow[i] = raw;
        else if (tp[i] < tp[i - 1]) negFlow[i] = raw;
      }
      const vals = new Array<number | null>(n).fill(null);
      for (let i = period; i < n; i++) {
        let pos = 0;
        let neg = 0;
        for (let j = i - period + 1; j <= i; j++) {
          pos += posFlow[j];
          neg += negFlow[j];
        }
        vals[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
      }
      plots.push({ id: 'mfi', name: 'MFI', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [
        { value: 80, color: '#787B86', lineStyle: 2 },
        { value: 20, color: '#787B86', lineStyle: 2 },
      ];
      break;
    }
    case 'pvt': {
      const pvt = new Array<number>(n).fill(0);
      for (let i = 1; i < n; i++) {
        const prevC = bars[i - 1].close;
        const pct = prevC > 0 ? (bars[i].close - prevC) / prevC : 0;
        pvt[i] = pvt[i - 1] + pct * Math.max(1, bars[i].volume || 1);
      }
      plots.push({ id: 'pvt', name: 'PVT', kind: 'line', color, lineWidth: 2, data: toPoints(bars, pvt) });
      break;
    }
    case 'eom': {
      const raw = new Array<number | null>(n).fill(null);
      for (let i = 1; i < n; i++) {
        const dm = (bars[i].high + bars[i].low) / 2 - (bars[i - 1].high + bars[i - 1].low) / 2;
        const v = Math.max(1, bars[i].volume || 1);
        raw[i] = (10000 * dm * (bars[i].high - bars[i].low)) / v;
      }
      plots.push({ id: 'eom', name: 'EOM', kind: 'line', color, lineWidth: 2, data: toPoints(bars, smaArr(raw, period)) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'efi': {
      const raw = closes.map((c, i) => (i > 0 ? (c - closes[i - 1]) * Math.max(1, vols[i] || 1) : null));
      plots.push({ id: 'efi', name: 'EFI', kind: 'line', color, lineWidth: 2, data: toPoints(bars, emaArr(raw, period)) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'vol_osc': {
      const vv = vols.map((v) => Math.max(1, v));
      const fE = emaArr(vv, fast);
      const sE = emaArr(vv, slow);
      const vals = vv.map((_, i) => (fE[i] !== null && sE[i] !== null && sE[i]! > 0 ? (100 * (fE[i]! - sE[i]!)) / sE[i]! : null));
      plots.push({ id: 'vo', name: 'Vol Osc', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }
    case 'chaikin_osc': {
      const adl = adlArr(bars);
      const fE = emaArr(adl, fast);
      const sE = emaArr(adl, slow);
      const vals = adl.map((_, i) => (fE[i] !== null && sE[i] !== null ? fE[i]! - sE[i]! : null));
      plots.push({ id: 'co', name: 'Chaikin Osc', kind: 'line', color, lineWidth: 2, data: toPoints(bars, vals) });
      refLines = [{ value: 0, color: '#787B86', lineStyle: 2 }];
      break;
    }

    // --- FREE OPEN-SOURCE COMMUNITY SCRIPTS ---
    case 'sqzmom': {
      const basis = smaArr(closes, period);
      const sd = stdevArr(closes, period);
      const tr = trueRangeArr(bars);
      const rangeMa = smaArr(tr, period);
      const hh = highestArr(highs, period);
      const ll = lowestArr(lows, period);
      const delta = closes.map((c, i) => {
        if (hh[i] === null || ll[i] === null || basis[i] === null) return null;
        const midHL = (hh[i]! + ll[i]!) / 2;
        return c - (midHL + basis[i]!) / 2;
      });
      const val = linregArr(delta, period);
      const histCols = val.map((v, i) => {
        if (v === null) return undefined;
        const prev = i > 0 ? val[i - 1] ?? 0 : 0;
        if (v > 0) return v > prev ? '#00E676' : '#1B5E20';
        return v < prev ? '#FF1744' : '#880E4F';
      });
      const sqzDots = new Array<number | null>(n).fill(null);
      const sqzCols = new Array<string | undefined>(n);
      for (let i = 0; i < n; i++) {
        if (basis[i] === null || sd[i] === null || rangeMa[i] === null || val[i] === null) continue;
        const upperBB = basis[i]! + stdDev * sd[i]!;
        const lowerBB = basis[i]! - stdDev * sd[i]!;
        const upperKC = basis[i]! + mult * rangeMa[i]!;
        const lowerKC = basis[i]! - mult * rangeMa[i]!;
        const sqzOn = lowerBB > lowerKC && upperBB < upperKC;
        sqzDots[i] = 0;
        sqzCols[i] = sqzOn ? '#F23645' : '#089981';
      }
      plots.push(
        { id: 'sqz_mom', name: 'Momentum', kind: 'histogram', color: '#00E676', data: toPoints(bars, val, histCols) },
        { id: 'sqz_state', name: 'Squeeze', kind: 'dots', color: '#F23645', pointRadius: 2.5, data: toPoints(bars, sqzDots, sqzCols) },
      );
      break;
    }
    case 'wavetrend': {
      const ap = getSource(bars, 'hlc3');
      const esa = emaArr(ap, fast);
      const absDiff = ap.map((v, i) => (esa[i] !== null ? Math.abs(v - esa[i]!) : null));
      const d = emaArr(absDiff, fast);
      const ci = ap.map((v, i) => (esa[i] !== null && d[i] !== null && d[i]! > 0 ? (v - esa[i]!) / (0.015 * d[i]!) : null));
      const wt1 = emaArr(ci, slow);
      const wt2 = smaArr(wt1, 4);
      const diff = wt1.map((v, i) => (v !== null && wt2[i] !== null ? v - wt2[i]! : null));
      const diffCols = diff.map((v) => (v === null ? undefined : v >= 0 ? 'rgba(41,98,255,0.45)' : 'rgba(242,54,69,0.45)'));
      plots.push(
        { id: 'wt_diff', name: 'Diff', kind: 'histogram', color: '#2962FF', data: toPoints(bars, diff, diffCols) },
        { id: 'wt1', name: 'WT1', kind: 'line', color: '#089981', lineWidth: 2, data: toPoints(bars, wt1) },
        { id: 'wt2', name: 'WT2', kind: 'line', color: '#F23645', lineWidth: 1, data: toPoints(bars, wt2) },
      );
      refLines = [
        { value: 60, color: '#F23645', lineStyle: 2 },
        { value: 53, color: 'rgba(242,54,69,0.45)', lineStyle: 1 },
        { value: 0, color: '#787B86', lineStyle: 2 },
        { value: -53, color: 'rgba(8,153,129,0.45)', lineStyle: 1 },
        { value: -60, color: '#089981', lineStyle: 2 },
      ];
      break;
    }
    case 'vix_fix': {
      const hhC = highestArr(closes, period);
      const wvf = closes.map((_, i) => (hhC[i] && hhC[i]! > 0 ? ((hhC[i]! - lows[i]) / hhC[i]!) * 100 : null));
      const bbl = smaArr(wvf, 20);
      const sd = stdevArr(wvf, 20);
      const rangeHi = highestArr(wvf, slow);
      const cols = wvf.map((v, i) => {
        if (v === null) return undefined;
        const upBand = bbl[i] !== null && sd[i] !== null ? bbl[i]! + stdDev * sd[i]! : Infinity;
        const pctHi = rangeHi[i] !== null ? rangeHi[i]! * 0.85 : Infinity;
        return v >= upBand || v >= pctHi ? '#00E676' : '#787B86';
      });
      plots.push({ id: 'wvf', name: 'VixFix', kind: 'histogram', color: '#00E676', data: toPoints(bars, wvf, cols) });
      break;
    }
    case 'ssl_channel': {
      const smaH = smaArr(highs, period);
      const smaL = smaArr(lows, period);
      const sslUp = new Array<number | null>(n).fill(null);
      const sslDn = new Array<number | null>(n).fill(null);
      let hlv = 1;
      for (let i = 0; i < n; i++) {
        if (smaH[i] === null || smaL[i] === null) continue;
        if (closes[i] > smaH[i]!) hlv = 1;
        else if (closes[i] < smaL[i]!) hlv = -1;
        sslUp[i] = hlv < 0 ? smaL[i]! : smaH[i]!;
        sslDn[i] = hlv < 0 ? smaH[i]! : smaL[i]!;
      }
      plots.push(
        { id: 'ssl_up', name: 'SSL Up', kind: 'line', color: '#089981', lineWidth: 2, data: toPoints(bars, sslUp) },
        { id: 'ssl_dn', name: 'SSL Down', kind: 'line', color: '#F23645', lineWidth: 2, data: toPoints(bars, sslDn) },
      );
      break;
    }
    case 'halftrend': {
      const amp = Math.max(1, period);
      const atr = atrArr(bars, 100);
      const highMa = smaArr(highs, amp);
      const lowMa = smaArr(lows, amp);
      const hiP = highestArr(highs, amp);
      const loP = lowestArr(lows, amp);
      const ht = new Array<number | null>(n).fill(null);
      const htCols = new Array<string | undefined>(n);
      const atrHi = new Array<number | null>(n).fill(null);
      const atrLo = new Array<number | null>(n).fill(null);
      let trend = 0; // 0 up, 1 down
      let maxLowPrice = bars[0].low;
      let minHighPrice = bars[0].high;
      let upVal = bars[0].low;
      let dnVal = bars[0].high;
      for (let i = amp; i < n; i++) {
        const hm = highMa[i] ?? bars[i].high;
        const lm = lowMa[i] ?? bars[i].low;
        const hp = hiP[i] ?? bars[i].high;
        const lp = loP[i] ?? bars[i].low;
        const dev = ((atr[i] ?? (bars[i].high - bars[i].low)) / 2) * mult;
        if (trend === 0) {
          maxLowPrice = Math.max(lp, maxLowPrice);
          if (hm < maxLowPrice && closes[i] < bars[i - 1].low) {
            trend = 1;
            minHighPrice = hp;
          }
        } else {
          minHighPrice = Math.min(hp, minHighPrice);
          if (lm > minHighPrice && closes[i] > bars[i - 1].high) {
            trend = 0;
            maxLowPrice = lp;
          }
        }
        if (trend === 0) {
          upVal = Math.max(maxLowPrice, upVal);
          ht[i] = upVal;
          htCols[i] = '#00BCD4';
          atrHi[i] = upVal + dev;
          atrLo[i] = upVal - dev;
        } else {
          dnVal = Math.min(minHighPrice, dnVal);
          ht[i] = dnVal;
          htCols[i] = '#F23645';
          atrHi[i] = dnVal + dev;
          atrLo[i] = dnVal - dev;
        }
      }
      plots.push(
        { id: 'ht', name: 'HalfTrend', kind: 'line', color: '#00BCD4', lineWidth: 2, data: toPoints(bars, ht, htCols) },
        { id: 'ht_hi', name: 'ATR High', kind: 'line', color: 'rgba(0,188,212,0.45)', lineWidth: 1, lineStyle: 2, data: toPoints(bars, atrHi) },
        { id: 'ht_lo', name: 'ATR Low', kind: 'line', color: 'rgba(242,54,69,0.45)', lineWidth: 1, lineStyle: 2, data: toPoints(bars, atrLo) },
      );
      break;
    }
    case 'ut_bot': {
      const atr = atrArr(bars, period);
      const stop = new Array<number | null>(n).fill(null);
      const cols = new Array<string | undefined>(n);
      let prevStop = closes[0];
      for (let i = 0; i < n; i++) {
        const a = atr[i];
        if (a === null) continue;
        const nLoss = mult * a;
        const c = closes[i];
        const pc = i > 0 ? closes[i - 1] : c;
        let cur: number;
        if (c > prevStop && pc > prevStop) cur = Math.max(prevStop, c - nLoss);
        else if (c < prevStop && pc < prevStop) cur = Math.min(prevStop, c + nLoss);
        else cur = c > prevStop ? c - nLoss : c + nLoss;
        prevStop = cur;
        stop[i] = cur;
        cols[i] = c > cur ? '#089981' : '#F23645';
      }
      plots.push({ id: 'ut', name: 'UT Bot', kind: 'line', color: '#089981', lineWidth: 2, data: toPoints(bars, stop, cols) });
      break;
    }
    case 'chandelier': {
      const atr = atrArr(bars, period);
      const hh = highestArr(highs, period);
      const ll = lowestArr(lows, period);
      const longS = new Array<number | null>(n).fill(null);
      const shortS = new Array<number | null>(n).fill(null);
      let dir = 1;
      let prevL = 0;
      let prevS = 0;
      for (let i = 0; i < n; i++) {
        if (atr[i] === null || hh[i] === null || ll[i] === null) continue;
        const rawL = hh[i]! - mult * atr[i]!;
        const rawS = ll[i]! + mult * atr[i]!;
        const ls = i > 0 && closes[i - 1] > prevL ? Math.max(rawL, prevL) : rawL;
        const ss = i > 0 && closes[i - 1] < prevS ? Math.min(rawS, prevS) : rawS;
        if (closes[i] > prevS && prevS > 0) dir = 1;
        else if (closes[i] < prevL && prevL > 0) dir = -1;
        prevL = ls;
        prevS = ss;
        if (dir === 1) longS[i] = ls;
        else shortS[i] = ss;
      }
      plots.push(
        { id: 'ce_long', name: 'Long Stop', kind: 'line', color: '#089981', lineWidth: 2, data: toPoints(bars, longS) },
        { id: 'ce_short', name: 'Short Stop', kind: 'line', color: '#F23645', lineWidth: 2, data: toPoints(bars, shortS) },
      );
      break;
    }
    case 'hull_suite': {
      const mhull = hmaArr(closes, period);
      const shull = shiftArr(mhull, 2);
      const cols = mhull.map((m, i) =>
        m !== null && shull[i] !== null ? (m > shull[i]! ? '#00E676' : '#FF1744') : undefined,
      );
      plots.push(
        { id: 'mhull', name: 'MHULL', kind: 'line', color: '#00E676', lineWidth: 2, data: toPoints(bars, mhull, cols) },
        { id: 'shull', name: 'SHULL', kind: 'line', color: '#FF1744', lineWidth: 1, data: toPoints(bars, shull, cols) },
      );
      break;
    }
    case 'coral_trend': {
      const di = (period - 1) / 2 + 1;
      const c1 = 2 / (di + 1);
      const c2 = 1 - c1;
      const cd = Math.min(1, Math.max(0.1, mult));
      const c3 = 3 * (cd * cd + cd * cd * cd);
      const c4 = -3 * (2 * cd * cd + cd + cd * cd * cd);
      const c5 = 3 * cd + 1 + cd * cd * cd + 3 * cd * cd;
      let i1 = closes[0], i2 = closes[0], i3 = closes[0], i4 = closes[0], i5 = closes[0], i6 = closes[0];
      const vals = new Array<number | null>(n).fill(null);
      const cols = new Array<string | undefined>(n);
      for (let i = 0; i < n; i++) {
        i1 = c1 * closes[i] + c2 * i1;
        i2 = c1 * i1 + c2 * i2;
        i3 = c1 * i2 + c2 * i3;
        i4 = c1 * i3 + c2 * i4;
        i5 = c1 * i4 + c2 * i5;
        i6 = c1 * i5 + c2 * i6;
        const bfr = -cd * cd * cd * i6 + c3 * i5 + c4 * i4 + c5 * i3;
        vals[i] = bfr;
        cols[i] = i > 0 && vals[i - 1] !== null && bfr >= vals[i - 1]! ? '#089981' : '#F23645';
      }
      plots.push({ id: 'coral', name: 'Coral', kind: 'line', color: '#089981', lineWidth: 2, data: toPoints(bars, vals, cols) });
      break;
    }
    case 'wae': {
      const fE = emaArr(closes, fast);
      const sE = emaArr(closes, slow);
      const macd = closes.map((_, i) => (fE[i] !== null && sE[i] !== null ? fE[i]! - sE[i]! : null));
      const t1 = macd.map((m, i) => (i > 0 && m !== null && macd[i - 1] !== null ? (m - macd[i - 1]!) * mult : null));
      const sd = stdevArr(closes, period);
      const e1 = sd.map((s) => (s !== null ? 2 * stdDev * s : null));
      const histVals = t1.map((v) => (v !== null ? Math.abs(v) : null));
      const histCols = t1.map((v, i) => {
        if (v === null) return undefined;
        const prev = i > 0 ? t1[i - 1] ?? 0 : 0;
        if (v >= 0) return v >= prev ? '#00E676' : '#2E7D32';
        return v <= prev ? '#FF1744' : '#B71C1C';
      });
      plots.push(
        { id: 'wae_hist', name: 'Trend', kind: 'histogram', color: '#089981', data: toPoints(bars, histVals, histCols) },
        { id: 'wae_exp', name: 'Explosion', kind: 'line', color: '#F59E0B', lineWidth: 2, data: toPoints(bars, e1) },
      );
      break;
    }
    case 'qqe_mod': {
      const rsi = rsiArr(closes, period);
      const rsiMa = emaArr(rsi, fast);
      const hist = rsiMa.map((v) => (v !== null ? v - 50 : null));
      const cols = hist.map((v) => (v === null ? undefined : v >= 0 ? '#00C3FF' : '#FF0062'));
      plots.push({ id: 'qqe', name: 'QQE', kind: 'histogram', color: '#00C3FF', data: toPoints(bars, hist, cols) });
      refLines = [
        { value: 10, color: 'rgba(120,123,134,0.45)', lineStyle: 2 },
        { value: 0, color: '#787B86', lineStyle: 2 },
        { value: -10, color: 'rgba(120,123,134,0.45)', lineStyle: 2 },
      ];
      break;
    }
    case 'pivot_hl': {
      const left = Math.max(2, period);
      const right = Math.max(2, signal);
      const phArr = new Array<number | null>(n).fill(null);
      const plArr = new Array<number | null>(n).fill(null);
      let lastPh: number | null = null;
      let lastPl: number | null = null;
      for (let i = left + right; i < n; i++) {
        const pivotIdx = i - right;
        const pH = bars[pivotIdx].high;
        const pL = bars[pivotIdx].low;
        let isH = true;
        let isL = true;
        for (let j = pivotIdx - left; j <= pivotIdx + right; j++) {
          if (j === pivotIdx) continue;
          if (j < pivotIdx) {
            if (bars[j].high > pH) isH = false;
            if (bars[j].low < pL) isL = false;
          } else {
            if (bars[j].high >= pH) isH = false;
            if (bars[j].low <= pL) isL = false;
          }
        }
        if (isH) lastPh = pH;
        if (isL) lastPl = pL;
        phArr[i] = lastPh;
        plArr[i] = lastPl;
      }
      plots.push(
        { id: 'ph', name: 'Pivot High', kind: 'step', color: '#F23645', lineWidth: 1, lineStyle: 2, data: toPoints(bars, phArr) },
        { id: 'pl', name: 'Pivot Low', kind: 'step', color: '#089981', lineWidth: 1, lineStyle: 2, data: toPoints(bars, plArr) },
      );
      break;
    }

    // --- FXN - ASIAN SESSION RANGE (RobMinty: Asian / London / NY Background + Range Fills) ---
    case 'asian_session_range': {
      const defaults = getDefaultStyleConfig('asian_session_range')!;
      const stCfg = { ...defaults, ...(ind.styleConfig ?? {}) };
      const extendH = Math.max(0, Math.min(24, Math.round(ind.params?.extendHours ?? 14)));
      const stepSec = n >= 2 ? Math.max(60, bars[1].time - bars[0].time) : 3600;
      const isIntraday = stepSec < 43200;

      const ahArr = new Array<number | null>(n).fill(null);
      const amArr = new Array<number | null>(n).fill(null);
      const alArr = new Array<number | null>(n).fill(null);
      const outBoxes: ComputedStudyBox[] = [];

      if (isIntraday) {
        const sessionConfigs = [
          {
            id: 'asian',
            label: 'Asian',
            startH: Math.max(0, Math.min(23, Math.round(ind.params?.startHourUtc ?? 0))),
            endH: Math.max(1, Math.min(24, Math.round(ind.params?.endHourUtc ?? 6))),
            bgStyle: stCfg.asianBg,
            rangeStyle: stCfg.asianRange,
            extend: extendH,
            highTag: 'AH',
            lowTag: 'AL',
            recordPlots: true,
          },
          {
            id: 'london',
            label: 'London',
            startH: Math.max(0, Math.min(23, Math.round(ind.params?.londonStartUtc ?? 7))),
            endH: Math.max(1, Math.min(24, Math.round(ind.params?.londonEndUtc ?? 11))),
            bgStyle: stCfg.londonBg,
            rangeStyle: stCfg.londonRange,
            extend: 0,
            highTag: undefined,
            lowTag: undefined,
            recordPlots: false,
          },
          {
            id: 'ny',
            label: 'New York',
            startH: Math.max(0, Math.min(23, Math.round(ind.params?.nyStartUtc ?? 12))),
            endH: Math.max(1, Math.min(24, Math.round(ind.params?.nyEndUtc ?? 16))),
            bgStyle: stCfg.nyBg,
            rangeStyle: stCfg.nyRange,
            extend: 0,
            highTag: undefined,
            lowTag: undefined,
            recordPlots: false,
          },
        ];

        const startIdx = Math.max(0, n - 2500);
        for (const sc of sessionConfigs) {
          const isInWin = (t: number) => {
            const d = new Date(t * 1000);
            const h = d.getUTCHours() + d.getUTCMinutes() / 60;
            return sc.startH < sc.endH ? h >= sc.startH && h < sc.endH : h >= sc.startH || h < sc.endH;
          };

          let inSession = false;
          let sessStart = 0;
          let sessEnd = 0;
          let sessHi = -Infinity;
          let sessLo = Infinity;
          let activeHi: number | null = null;
          let activeLo: number | null = null;
          let activeExtendUntil = 0;

          const flushSession = () => {
            if (!Number.isFinite(sessHi) || !Number.isFinite(sessLo) || sessEnd < sessStart) return;
            const extendTo = sc.extend > 0 ? sessEnd + sc.extend * 3600 : undefined;
            const span = sessHi - sessLo;
            const spanLabel =
              sessHi < 20
                ? `${(span * 10000).toFixed(1)}p`
                : sessHi < 500
                  ? `${(span * 100).toFixed(1)}p`
                  : `${span.toFixed(1)}`;

            if (sc.bgStyle?.enabled) {
              outBoxes.push({
                id: `fxn-bg-${sc.id}-${sessStart}`,
                startTime: sessStart,
                endTime: sessEnd,
                high: sessHi,
                low: sessLo,
                label: sc.label,
                fillColor: colorWithOpacity(sc.bgStyle.color, sc.bgStyle.opacity),
                borderColor: 'transparent',
                labelColor: sc.bgStyle.color,
                fullHeightBg: true,
              });
            }

            if (sc.rangeStyle?.enabled) {
              outBoxes.push({
                id: `fxn-rng-${sc.id}-${sessStart}`,
                startTime: sessStart,
                endTime: sessEnd,
                extendToTime: extendTo,
                high: sessHi,
                low: sessLo,
                mid: (sessHi + sessLo) / 2,
                label: `${sc.label} · ${spanLabel}`,
                highTag: sc.highTag,
                lowTag: sc.lowTag,
                fillColor: colorWithOpacity(sc.rangeStyle.color, sc.rangeStyle.opacity),
                borderColor: sc.rangeStyle.color,
                labelColor: sc.rangeStyle.color,
                showMidline: true,
              });
            }

            if (sc.recordPlots) {
              activeHi = sessHi;
              activeLo = sessLo;
              activeExtendUntil = extendTo ?? sessEnd;
            }
          };

          for (let i = startIdx; i < n; i++) {
            const b = bars[i];
            const inNow = isInWin(b.time);
            const gapBreak = i > startIdx && b.time - bars[i - 1].time > 8 * 3600;
            if (inNow && (!inSession || gapBreak)) {
              if (inSession) flushSession();
              inSession = true;
              sessStart = b.time;
              sessEnd = b.time;
              sessHi = b.high;
              sessLo = b.low;
            } else if (inNow && inSession) {
              sessEnd = b.time;
              if (b.high > sessHi) sessHi = b.high;
              if (b.low < sessLo) sessLo = b.low;
            } else if (!inNow && inSession) {
              flushSession();
              inSession = false;
            }

            if (sc.recordPlots) {
              if (inSession) {
                ahArr[i] = sessHi;
                alArr[i] = sessLo;
                amArr[i] = (sessHi + sessLo) / 2;
              } else if (activeHi !== null && activeLo !== null && b.time <= activeExtendUntil) {
                ahArr[i] = activeHi;
                alArr[i] = activeLo;
                amArr[i] = (activeHi + activeLo) / 2;
              }
            }
          }
          if (inSession) flushSession();
        }
        outBoxes.sort((a, b) => a.startTime - b.startTime);
      } else {
        for (let i = 1; i < n; i++) {
          ahArr[i] = bars[i - 1].high;
          alArr[i] = bars[i - 1].low;
          amArr[i] = (bars[i - 1].high + bars[i - 1].low) / 2;
        }
      }

      boxes = outBoxes.slice(-180);
      const asianCol = stCfg.asianRange?.color || color || '#6482AD';
      plots.push(
        { id: 'ah', name: 'Asian High', kind: 'step', color: asianCol, lineWidth: 1, lineStyle: 2, data: toPoints(bars, ahArr) },
        { id: 'am', name: 'Asian 50%', kind: 'step', color: colorWithOpacity(asianCol, 65), lineWidth: 1, lineStyle: 1, data: toPoints(bars, amArr) },
        { id: 'al', name: 'Asian Low', kind: 'step', color: asianCol, lineWidth: 1, lineStyle: 2, data: toPoints(bars, alArr) },
      );
      break;
    }

    case 'market_sessions': {
      const maxSessions = Math.max(9, Math.min(180, period * 3));
      const stepSec = n >= 2 ? Math.max(60, bars[1].time - bars[0].time) : 3600;
      const isIntraday = stepSec < 43200;
      const sessHighArr = new Array<number | null>(n).fill(null);
      const sessLowArr = new Array<number | null>(n).fill(null);
      const outBoxes: ComputedStudyBox[] = [];

      if (isIntraday) {
        const defs: Array<{
          id: 'asian' | 'london' | 'new_york';
          label: string;
          tz: string;
          fill: string;
          border: string;
        }> = [
          {
            id: 'asian',
            label: 'Asian',
            tz: MARKET_SESSION_RULES.asian.exchangeTimeZone,
            fill: 'rgba(126, 87, 194, 0.13)',
            border: '#7E57C2',
          },
          {
            id: 'london',
            label: 'London',
            tz: MARKET_SESSION_RULES.london.exchangeTimeZone,
            fill: 'rgba(41, 98, 255, 0.13)',
            border: '#2962FF',
          },
          {
            id: 'new_york',
            label: 'New York',
            tz: MARKET_SESSION_RULES.new_york.exchangeTimeZone,
            fill: 'rgba(245, 158, 11, 0.13)',
            border: '#F59E0B',
          },
        ];

        const startIdx = Math.max(0, n - 2500);
        for (const sdef of defs) {
          let grpStart = 0;
          let grpEnd = 0;
          let grpHi = -Infinity;
          let grpLo = Infinity;
          let grpDay = '';
          let count = 0;

          const flush = () => {
            if (count >= 1 && Number.isFinite(grpHi) && Number.isFinite(grpLo)) {
              const span = grpHi - grpLo;
              const spanTxt =
                grpHi < 20
                  ? `${(span * 10000).toFixed(0)}p`
                  : grpHi < 500
                    ? `${(span * 100).toFixed(0)}p`
                    : `${span.toFixed(1)}`;
              outBoxes.push({
                id: `msess-${sdef.id}-${grpStart}`,
                startTime: grpStart,
                endTime: grpEnd,
                high: grpHi,
                low: grpLo,
                mid: (grpHi + grpLo) / 2,
                label: `${sdef.label} · ${spanTxt}`,
                fillColor: sdef.fill,
                borderColor: sdef.border,
                labelColor: sdef.border,
                showMidline: true,
              });
            }
            count = 0;
            grpHi = -Infinity;
            grpLo = Infinity;
            grpDay = '';
          };

          for (let i = startIdx; i < n; i++) {
            const b = bars[i];
            if (isTimestampInSession(b.time, sdef.id, 'chart_box', true)) {
              const dayKey = getZonedClockParts(b.time, sdef.tz).dateKey;
              if (grpDay && dayKey !== grpDay) flush();
              if (count === 0) grpStart = b.time;
              grpEnd = b.time;
              grpDay = dayKey;
              if (b.high > grpHi) grpHi = b.high;
              if (b.low < grpLo) grpLo = b.low;
              count++;
              sessHighArr[i] = grpHi;
              sessLowArr[i] = grpLo;
            } else if (count > 0) {
              flush();
            }
          }
          if (count > 0) flush();
        }
        outBoxes.sort((a, b) => a.startTime - b.startTime);
      } else {
        for (let i = 1; i < n; i++) {
          sessHighArr[i] = bars[i].high;
          sessLowArr[i] = bars[i].low;
        }
      }

      boxes = outBoxes.slice(-maxSessions);
      plots.push(
        { id: 'sh', name: 'Session High', kind: 'step', color: '#2962FF', lineWidth: 1, lineStyle: 1, data: toPoints(bars, sessHighArr) },
        { id: 'sl', name: 'Session Low', kind: 'step', color: '#F59E0B', lineWidth: 1, lineStyle: 1, data: toPoints(bars, sessLowArr) },
      );
      break;
    }

    case 'ict_killzones': {
      const maxKz = Math.max(12, Math.min(200, period * 4));
      const stepSec = n >= 2 ? Math.max(60, bars[1].time - bars[0].time) : 3600;
      const isIntraday = stepSec < 43200;
      const kzHighArr = new Array<number | null>(n).fill(null);
      const kzLowArr = new Array<number | null>(n).fill(null);
      const outBoxes: ComputedStudyBox[] = [];

      if (isIntraday) {
        const kzDefs = [
          { id: 'asia_kz', label: 'Asia KZ', startMin: 20 * 60, endMin: 24 * 60, extendH: 10, fill: 'rgba(126, 87, 194, 0.14)', border: '#7E57C2', hTag: 'AKZ H', lTag: 'AKZ L' },
          { id: 'ldn_kz', label: 'London KZ', startMin: 2 * 60, endMin: 5 * 60, extendH: 6, fill: 'rgba(41, 98, 255, 0.14)', border: '#2962FF', hTag: 'LKZ H', lTag: 'LKZ L' },
          { id: 'nyam_kz', label: 'NY AM KZ', startMin: 8 * 60 + 30, endMin: 11 * 60, extendH: 4, fill: 'rgba(8, 153, 129, 0.14)', border: '#089981' },
          { id: 'lc_kz', label: 'LDN Close', startMin: 10 * 60, endMin: 12 * 60, extendH: 0, fill: 'rgba(245, 158, 11, 0.12)', border: '#F59E0B' },
        ];
        const startIdx = Math.max(0, n - 2500);
        for (const kz of kzDefs) {
          let grpStart = 0;
          let grpEnd = 0;
          let grpHi = -Infinity;
          let grpLo = Infinity;
          let grpDay = '';
          let count = 0;
          const flush = () => {
            if (count >= 1 && Number.isFinite(grpHi) && Number.isFinite(grpLo)) {
              outBoxes.push({
                id: `kz-${kz.id}-${grpStart}`,
                startTime: grpStart,
                endTime: grpEnd,
                extendToTime: kz.extendH > 0 ? grpEnd + kz.extendH * 3600 : undefined,
                high: grpHi,
                low: grpLo,
                mid: (grpHi + grpLo) / 2,
                label: kz.label,
                highTag: kz.hTag,
                lowTag: kz.lTag,
                fillColor: kz.fill,
                borderColor: kz.border,
                labelColor: kz.border,
                showMidline: true,
              });
            }
            count = 0;
            grpHi = -Infinity;
            grpLo = Infinity;
            grpDay = '';
          };
          for (let i = startIdx; i < n; i++) {
            const b = bars[i];
            const ny = getZonedClockParts(b.time, 'America/New_York');
            const inKz = ny.minuteOfDay >= kz.startMin && ny.minuteOfDay < kz.endMin;
            if (inKz) {
              if (grpDay && ny.dateKey !== grpDay) flush();
              if (count === 0) grpStart = b.time;
              grpEnd = b.time;
              grpDay = ny.dateKey;
              if (b.high > grpHi) grpHi = b.high;
              if (b.low < grpLo) grpLo = b.low;
              count++;
              kzHighArr[i] = grpHi;
              kzLowArr[i] = grpLo;
            } else if (count > 0) {
              flush();
            }
          }
          if (count > 0) flush();
        }
        outBoxes.sort((a, b) => a.startTime - b.startTime);
      } else {
        for (let i = 1; i < n; i++) {
          kzHighArr[i] = bars[i].high;
          kzLowArr[i] = bars[i].low;
        }
      }

      boxes = outBoxes.slice(-maxKz);
      plots.push(
        { id: 'kzh', name: 'KZ High', kind: 'step', color: '#089981', lineWidth: 1, lineStyle: 1, data: toPoints(bars, kzHighArr) },
        { id: 'kzl', name: 'KZ Low', kind: 'step', color: '#7E57C2', lineWidth: 1, lineStyle: 1, data: toPoints(bars, kzLowArr) },
      );
      break;
    }

    case 'prev_day_hl': {
      const pdhArr = new Array<number | null>(n).fill(null);
      const pdlArr = new Array<number | null>(n).fill(null);
      const pdmArr = new Array<number | null>(n).fill(null);
      const pdoArr = new Array<number | null>(n).fill(null);

      let curDay = '';
      let curOpen = bars[0].open;
      let curHi = bars[0].high;
      let curLo = bars[0].low;
      let prevHi: number | null = null;
      let prevLo: number | null = null;

      for (let i = 0; i < n; i++) {
        const b = bars[i];
        const dayKey = new Date(b.time * 1000).toISOString().slice(0, 10);
        if (curDay && dayKey !== curDay) {
          prevHi = curHi;
          prevLo = curLo;
          curOpen = b.open;
          curHi = b.high;
          curLo = b.low;
          curDay = dayKey;
        } else {
          if (!curDay) {
            curDay = dayKey;
            curOpen = b.open;
          }
          if (b.high > curHi) curHi = b.high;
          if (b.low < curLo) curLo = b.low;
        }
        if (prevHi !== null && prevLo !== null) {
          pdhArr[i] = prevHi;
          pdlArr[i] = prevLo;
          pdmArr[i] = (prevHi + prevLo) / 2;
          pdoArr[i] = curOpen;
        }
      }

      plots.push(
        { id: 'pdh', name: 'PDH', kind: 'step', color: '#F23645', lineWidth: 2, data: toPoints(bars, pdhArr) },
        { id: 'pdl', name: 'PDL', kind: 'step', color: '#089981', lineWidth: 2, data: toPoints(bars, pdlArr) },
        { id: 'pdo', name: 'Day Open', kind: 'step', color: color || '#F59E0B', lineWidth: 1, lineStyle: 2, data: toPoints(bars, pdoArr) },
        { id: 'pdm', name: 'PD 50%', kind: 'step', color: '#787B86', lineWidth: 1, lineStyle: 1, data: toPoints(bars, pdmArr) },
      );
      break;
    }

    case 'orb_range': {
      const openHour = Math.max(0, Math.min(23, Math.round(ind.params?.openHourNy ?? 9)));
      const openMin = Math.max(0, Math.min(59, Math.round(ind.params?.openMinNy ?? 30)));
      const orbDur = Math.max(15, Math.min(180, period));
      const startMin = openHour * 60 + openMin;
      const endMin = startMin + orbDur;
      const extendH = Math.max(1, Math.min(16, Math.round(ind.params?.extendHours ?? 6)));
      const stepSec = n >= 2 ? Math.max(60, bars[1].time - bars[0].time) : 3600;
      const isIntraday = stepSec < 43200;

      const orbH = new Array<number | null>(n).fill(null);
      const orbM = new Array<number | null>(n).fill(null);
      const orbL = new Array<number | null>(n).fill(null);
      const outBoxes: ComputedStudyBox[] = [];

      if (isIntraday) {
        let inOrb = false;
        let grpStart = 0;
        let grpEnd = 0;
        let grpHi = -Infinity;
        let grpLo = Infinity;
        let grpDay = '';
        let activeHi: number | null = null;
        let activeLo: number | null = null;
        let activeExtendUntil = 0;

        const flush = () => {
          if (Number.isFinite(grpHi) && Number.isFinite(grpLo) && grpEnd >= grpStart) {
            const extendTo = grpEnd + extendH * 3600;
            outBoxes.push({
              id: `orb-${grpStart}`,
              startTime: grpStart,
              endTime: grpEnd,
              extendToTime: extendTo,
              high: grpHi,
              low: grpLo,
              mid: (grpHi + grpLo) / 2,
              label: `ORB ${orbDur}m`,
              highTag: 'ORB H',
              lowTag: 'ORB L',
              fillColor: 'rgba(6, 182, 212, 0.14)',
              borderColor: color || '#06B6D4',
              labelColor: color || '#06B6D4',
              showMidline: true,
            });
            activeHi = grpHi;
            activeLo = grpLo;
            activeExtendUntil = extendTo;
          }
        };

        for (let i = 0; i < n; i++) {
          const b = bars[i];
          const ny = getZonedClockParts(b.time, 'America/New_York');
          // Match exact ORB window (or the bar containing startMin when timeframe >= orbDur, e.g. 1h)
          const barMins = Math.round(stepSec / 60);
          const effectiveEnd = Math.max(endMin, startMin + barMins);
          const nowIn = ny.minuteOfDay >= startMin && ny.minuteOfDay < effectiveEnd;
          if (nowIn && (!inOrb || (grpDay && ny.dateKey !== grpDay))) {
            if (inOrb) flush();
            inOrb = true;
            grpStart = b.time;
            grpEnd = b.time;
            grpDay = ny.dateKey;
            grpHi = b.high;
            grpLo = b.low;
          } else if (nowIn && inOrb) {
            grpEnd = b.time;
            if (b.high > grpHi) grpHi = b.high;
            if (b.low < grpLo) grpLo = b.low;
          } else if (!nowIn && inOrb) {
            flush();
            inOrb = false;
          }

          if (inOrb) {
            orbH[i] = grpHi;
            orbL[i] = grpLo;
            orbM[i] = (grpHi + grpLo) / 2;
          } else if (activeHi !== null && activeLo !== null && b.time <= activeExtendUntil) {
            orbH[i] = activeHi;
            orbL[i] = activeLo;
            orbM[i] = (activeHi + activeLo) / 2;
          }
        }
        if (inOrb) flush();
      } else {
        for (let i = 1; i < n; i++) {
          orbH[i] = bars[i - 1].high;
          orbL[i] = bars[i - 1].low;
          orbM[i] = (bars[i - 1].high + bars[i - 1].low) / 2;
        }
      }

      boxes = outBoxes.slice(-60);
      plots.push(
        { id: 'orbh', name: 'ORB High', kind: 'step', color: color || '#06B6D4', lineWidth: 2, data: toPoints(bars, orbH) },
        { id: 'orbm', name: 'ORB Mid', kind: 'step', color: 'rgba(6,182,212,0.65)', lineWidth: 1, lineStyle: 2, data: toPoints(bars, orbM) },
        { id: 'orbl', name: 'ORB Low', kind: 'step', color: color || '#06B6D4', lineWidth: 2, data: toPoints(bars, orbL) },
      );
      break;
    }
  }

  const primarySeries = plots[0]?.data.map((pt) => ({ time: pt.time, value: pt.value })) ?? [];
  return {
    id: ind.id,
    type: ind.type,
    label,
    color,
    overlay: def.overlay,
    plots,
    refLines,
    boxes,
    series: primarySeries,
    upperSeries,
    lowerSeries,
  };
}

export function computeAllCustomStudies(
  bars: OHLCVBar[],
  indicators: ChartIndicatorInstance[],
  timeframe?: Timeframe,
): ComputedCustomStudy[] {
  const results: ComputedCustomStudy[] = [];
  for (const ind of indicators) {
    if (!isIndicatorVisibleOnTimeframe(ind, timeframe)) continue;
    results.push(computeSingleStudy(bars, ind));
  }
  return results;
}
