import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineType,
  PriceScaleMode,
  TickMarkType,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Logical,
  type SeriesMarker,
  type SeriesType,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Settings,
  Sun,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { SymbolBadge, splitPricePipette } from './SymbolBadge';
import { AssetBrokersPopover } from './AssetBrokersPopover';
import { renderDrawingToolIcon } from './DrawingToolbar';
import { DrawingSvgLayer, type EditHandleMode } from './DrawingSvgLayer';
import { DrawingContextMenu, DrawingFloatingToolbar } from './DrawingFloatingToolbar';
import { DrawingSettingsModal } from './DrawingSettingsModal';
import { PositionOverlayLayer } from './PositionOverlayLayer';
import { ForexFactoryChartNewsLayer } from './ForexFactoryChartNewsLayer';
import {
  buildActivePositionItem,
  inferOrderTypeFromPrice,
  type ActivePositionOverlayItem,
} from '../lib/positionEngine';
import {
  DRAWING_TOOL_META,
  DrawingAxisSyncPrimitive,
  applyShiftAngleSnap,
  getEffectiveToolDefaults,
  isDrawingVisibleOnTimeframe,
  resolveMagnetSnap,
  resolvePositionMetrics,
  type ActiveDrawingTool,
  type AxisBadgeItem,
} from '../lib/drawingEngine';
import {
  MARKET_SESSION_RULES,
  getPrimarySessionAtTime,
  getSessionLocalWindowLabel,
  getShortTimezoneLabel,
  getZonedClockParts,
  isTimestampInSession,
} from '../lib/sessionsShared';
import {
  TIMEFRAME_SECONDS,
  analyzeHierarchicalMarketStructure,
  formatTimeframeBadge,
  type HierarchicalStructureEvent,
  type QualifiedZone,
} from '../lib/marketStructureEngine';
import {
  computeAllCustomStudies,
  getIndicatorDefinition,
} from '../lib/indicatorsLibrary';
import {
  TIMEFRAME_SHORT_LABELS,
  TIMEFRAME_TO_UDF_RESOLUTION,
  type BacktestLifecycleState,
  type BacktestResult,
  type BacktestTrade,
  type ChartAppearanceConfig,
  type ChartDrawing,
  type ChartIndicatorInstance,
  type ChartStyle,
  type ComputedCustomStudy,
  type DrawingToolType,
  type ForexFactoryEvent,
  type IndicatorOverlayData,
  type MagnetMode,
  type MarketDataProvenance,
  type MarketHourStatus,
  type OHLCVBar,
  type PendingOrder,
  type ReplayTrade,
  type Timeframe,
  type TradeRecord,
  type TradingSessionId,
  type ExtractedVisualStyle,
  type TradingStrategy,
} from '../types/trading';

function getVisualStyleOverride(
  visualStyle: ExtractedVisualStyle[] | undefined,
  keywords: string[],
  defaultColor: string,
  defaultLabel: string,
): { color: string; label: string } {
  if (!visualStyle || visualStyle.length === 0) {
    return { color: defaultColor, label: defaultLabel };
  }
  const match = visualStyle.find((vs) => {
    const haystack = `${vs.element} ${vs.label}`.toLowerCase();
    return keywords.some((kw) => haystack.includes(kw));
  });
  if (!match) return { color: defaultColor, label: defaultLabel };
  const validHex =
    match.color_hex && /^#[0-9a-f]{3,8}$/i.test(match.color_hex.trim())
      ? match.color_hex.trim()
      : defaultColor;
  const rawLabel = match.label?.trim() || '';
  const isPlaceholderLabel =
    !rawLabel || /^(none|n\/a|na|null|undefined|unlabeled|no\s*label|empty|-|—)$/i.test(rawLabel);
  const label = isPlaceholderLabel ? defaultLabel : rawLabel.slice(0, 20);
  return { color: validHex, label };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return `rgba(41, 98, 255, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function computeHeikinAshi(bars: OHLCVBar[]): OHLCVBar[] {
  if (bars.length === 0) return [];
  const out: OHLCVBar[] = new Array(bars.length);
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const haClose = (b.open + b.high + b.low + b.close) / 4;
    const haOpen =
      i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    const haHigh = Math.max(b.high, haOpen, haClose);
    const haLow = Math.min(b.low, haOpen, haClose);
    out[i] = {
      time: b.time,
      open: haOpen,
      high: haHigh,
      low: haLow,
      close: haClose,
      volume: b.volume,
    };
  }
  return out;
}

function calcClientEma(bars: OHLCVBar[], period: number): Array<{ time: number; value: number }> {
  if (bars.length < period || period < 2) return [];
  const k = 2 / (period + 1);
  let ema = 0;
  for (let i = 0; i < period; i++) ema += bars[i].close;
  ema /= period;
  const out: Array<{ time: number; value: number }> = [{ time: bars[period - 1].time, value: ema }];
  for (let i = period; i < bars.length; i++) {
    ema = bars[i].close * k + ema * (1 - k);
    out.push({ time: bars[i].time, value: ema });
  }
  return out;
}

function calcClientSma(bars: OHLCVBar[], period: number): Array<{ time: number; value: number }> {
  if (bars.length < period || period < 2) return [];
  const out: Array<{ time: number; value: number }> = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) sum -= bars[i - period].close;
    if (i >= period - 1) out.push({ time: bars[i].time, value: sum / period });
  }
  return out;
}

function calcClientVwap(bars: OHLCVBar[]): Array<{ time: number; value: number }> {
  const out: Array<{ time: number; value: number }> = [];
  let cumPv = 0;
  let cumVol = 0;
  let lastDay = -1;
  for (const b of bars) {
    const day = Math.floor(b.time / 86400);
    if (day !== lastDay) {
      cumPv = 0;
      cumVol = 0;
      lastDay = day;
    }
    const typ = (b.high + b.low + b.close) / 3;
    const vol = Math.max(1, b.volume || 1);
    cumPv += typ * vol;
    cumVol += vol;
    out.push({ time: b.time, value: cumPv / cumVol });
  }
  return out;
}

function calcClientBb(
  bars: OHLCVBar[],
  period: number,
  stdMult = 2,
): {
  mid: Array<{ time: number; value: number }>;
  upper: Array<{ time: number; value: number }>;
  lower: Array<{ time: number; value: number }>;
} {
  const mid: Array<{ time: number; value: number }> = [];
  const upper: Array<{ time: number; value: number }> = [];
  const lower: Array<{ time: number; value: number }> = [];
  if (bars.length < period || period < 2) return { mid, upper, lower };
  for (let i = period - 1; i < bars.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += bars[j].close;
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = bars[j].close - mean;
      sq += diff * diff;
    }
    const sd = Math.sqrt(sq / period);
    const t = bars[i].time;
    mid.push({ time: t, value: mean });
    upper.push({ time: t, value: mean + stdMult * sd });
    lower.push({ time: t, value: mean - stdMult * sd });
  }
  return { mid, upper, lower };
}

function calcClientRsi(bars: OHLCVBar[], period = 14): number | null {
  const p = Math.max(2, Math.round(period));
  if (bars.length < p + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = bars.length - p; i < bars.length; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    if (diff > 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function calcClientMacdValues(
  bars: OHLCVBar[],
  fast = 12,
  slow = 26,
  signal = 9,
): { macd: number; signal: number; hist: number } | null {
  if (bars.length < Math.max(slow, 12) + signal) return null;
  const emaFast = calcClientEma(bars, fast);
  const emaSlow = calcClientEma(bars, slow);
  const slowMap = new Map(emaSlow.map((p) => [p.time, p.value]));
  const macdBars: OHLCVBar[] = [];
  for (const f of emaFast) {
    const sv = slowMap.get(f.time);
    if (sv === undefined) continue;
    macdBars.push({ time: f.time, open: 0, high: 0, low: 0, close: f.value - sv, volume: 0 });
  }
  if (macdBars.length < signal) return null;
  const sigSeries = calcClientEma(macdBars, signal);
  const m = macdBars[macdBars.length - 1].close;
  const s = sigSeries[sigSeries.length - 1]?.value ?? 0;
  return { macd: m, signal: s, hist: m - s };
}

function calcClientStoch(
  bars: OHLCVBar[],
  kPeriod = 14,
  dPeriod = 3,
): { k: number; d: number } | null {
  const p = Math.max(2, Math.round(kPeriod));
  if (bars.length < p + dPeriod) return null;
  const kVals: number[] = [];
  for (let i = bars.length - dPeriod; i < bars.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - p + 1; j <= i; j++) {
      if (bars[j].high > hi) hi = bars[j].high;
      if (bars[j].low < lo) lo = bars[j].low;
    }
    const span = hi - lo;
    kVals.push(span > 0 ? ((bars[i].close - lo) / span) * 100 : 50);
  }
  const k = kVals[kVals.length - 1];
  const d = kVals.reduce((s, v) => s + v, 0) / kVals.length;
  return { k, d };
}

function calcClientSupertrend(
  bars: OHLCVBar[],
  period = 10,
  mult = 3,
): {
  bull: Array<{ time: number; value: number }>;
  bear: Array<{ time: number; value: number }>;
  latestDir: 'bull' | 'bear' | null;
  latestVal: number | null;
} {
  const p = Math.max(2, Math.round(period));
  if (bars.length < p + 2) return { bull: [], bear: [], latestDir: null, latestVal: null };
  const atr: number[] = new Array(bars.length).fill(0);
  for (let i = 1; i < bars.length; i++) {
    const tr = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - bars[i - 1].close),
      Math.abs(bars[i].low - bars[i - 1].close),
    );
    if (i < p) {
      atr[i] = tr;
    } else if (i === p) {
      let sum = tr;
      for (let j = 1; j < p; j++) sum += atr[j];
      atr[i] = sum / p;
    } else {
      atr[i] = (atr[i - 1] * (p - 1) + tr) / p;
    }
  }
  const bull: Array<{ time: number; value: number }> = [];
  const bear: Array<{ time: number; value: number }> = [];
  let upperBand = 0;
  let lowerBand = 0;
  let dir: 'bull' | 'bear' = 'bull';
  let latestVal: number | null = null;

  for (let i = p; i < bars.length; i++) {
    const b = bars[i];
    const prev = bars[i - 1];
    const hl2 = (b.high + b.low) / 2;
    const rawUpper = hl2 + mult * atr[i];
    const rawLower = hl2 - mult * atr[i];
    if (i === p) {
      upperBand = rawUpper;
      lowerBand = rawLower;
      dir = b.close >= hl2 ? 'bull' : 'bear';
    } else {
      upperBand = rawUpper < upperBand || prev.close > upperBand ? rawUpper : upperBand;
      lowerBand = rawLower > lowerBand || prev.close < lowerBand ? rawLower : lowerBand;
      if (dir === 'bull' && b.close < lowerBand) dir = 'bear';
      else if (dir === 'bear' && b.close > upperBand) dir = 'bull';
    }
    const val = dir === 'bull' ? lowerBand : upperBand;
    latestVal = val;
    if (dir === 'bull') bull.push({ time: b.time, value: val });
    else bear.push({ time: b.time, value: val });
  }
  return { bull, bear, latestDir: dir, latestVal };
}

export type ComputedCustomStudyClient = ComputedCustomStudy;

export interface TradingViewChartImperativeApi {
  captureCompositeScreenshot: () => Promise<{
    dataUrl: string;
    base64: string;
    mimeType: 'image/png';
    width: number;
    height: number;
  } | null>;
  getVisibleTimeRange: () => { fromTime: number; toTime: number } | null;
  getRenderedStructureSnapshot: () => {
    events: Array<{
      id: string;
      kind: string;
      direction: string;
      levelPrice: number;
      swingTime: number;
      breakBarTime: number;
      timeframe: string;
    }>;
    zones: Array<{
      id: string;
      kind: string;
      topPrice: number;
      bottomPrice: number;
      formedTime: number;
      state: string;
      isActive: boolean;
    }>;
  };
}

interface TradingViewChartProps {
  symbol: string;
  symbolDescription?: string;
  exchange?: string;
  symbolMarket?: MarketCategory;
  symbolInstrumentType?: string;
  pricescale?: number;
  brokers?: import('../types/trading').BrokerProfile[];
  selectedBrokerId?: import('../types/trading').BrokerProviderId;
  userRegion?: import('../types/trading').BrokerRegion;
  userRegionLabel?: string;
  onSelectBrokerFeed?: (brokerSymbol: string, brokerId: import('../types/trading').BrokerProviderId) => void;
  onConnectBroker?: (brokerSymbol: string, brokerId: import('../types/trading').BrokerProviderId) => void;
  onOpenTradingPanel?: () => void;
  timeframe: Timeframe;
  bars: OHLCVBar[];
  htfBars?: OHLCVBar[];
  marketStatus?: MarketHourStatus;
  dataProvenance?: MarketDataProvenance | null;
  onToggleLogScale?: () => void;
  onUpdateAppearance?: (patch: Partial<ChartAppearanceConfig>) => void;
  onChangeTimezone?: (tz: string) => void;
  onToggleTheme?: () => void;
  onCreateAlertAtPrice?: (price: number) => void;
  onLoadMoreHistory?: (beforeTime: number) => void;
  loadingMoreHistory?: boolean;
  hasMoreHistory?: boolean;
  onRequestRangeTimeframe?: (tf: Timeframe, targetDaysBack?: number | 'all', targetDateSec?: number) => void;
  pendingRangeZoom?: { nonce: number; daysBack?: number | 'all'; targetDateSec?: number } | null;
  onClearPendingRangeZoom?: () => void;
  activeIndicators?: ChartIndicatorInstance[];
  onToggleIndicator?: (id: string) => void;
  onRemoveIndicator?: (id: string) => void;
  onOpenIndicatorsModal?: () => void;
  onOpenIndicatorSettings?: (id: string) => void;
  favoriteTools?: DrawingToolType[];
  showFavoritesToolbar?: boolean;
  overlays: IndicatorOverlayData | null;
  customStudies?: ComputedCustomStudyClient[];
  activeStrategy: TradingStrategy | null;
  trades: TradeRecord[];
  backtestTrades?: BacktestTrade[];
  backtestResult?: BacktestResult | null;
  backtestLifecycle?: BacktestLifecycleState;
  backtestStatusMessage?: string | null;
  backtestError?: string | null;
  onRetryBacktest?: () => void;
  onDismissBacktestOverlay?: () => void;
  replayTrades?: ReplayTrade[];
  replaySelecting?: boolean;
  replayActive?: boolean;
  onSelectReplayStartTime?: (barTime: number) => void;
  forexFactoryEvents?: ForexFactoryEvent[];
  showEconomicNews?: boolean;
  onToggleEconomicNews?: () => void;
  timezone: string;
  activeSessions: TradingSessionId[];
  appearance: ChartAppearanceConfig;
  chartStyle: ChartStyle;
  darkMode: boolean;
  chartMode: 'strategy' | 'tradingview_widget';
  focusTimestamp?: number | null;
  onClearFocusTimestamp?: () => void;
  activeTool?: DrawingToolType;
  onSelectTool?: (tool: DrawingToolType) => void;
  drawings?: ChartDrawing[];
  onAddDrawing?: (drawing: ChartDrawing) => void;
  onUpdateDrawing?: (drawing: ChartDrawing) => void;
  onDeleteDrawing?: (id: string) => void;
  onClearDrawings?: () => void;
  onOpenSettingsModal?: () => void;
  onQuickOrder?: (side: 'LONG' | 'SHORT', price?: number) => void;
  pendingOrders?: PendingOrder[];
  accountBalance?: number;
  livePrice?: number;
  onClosePosition?: (pos: ActivePositionOverlayItem) => void;
  onReversePosition?: (pos: ActivePositionOverlayItem) => void;
  onModifyPositionBracket?: (
    pos: ActivePositionOverlayItem,
    patch: { stopLoss?: number; takeProfit?: number },
  ) => void;
  onModifyPendingOrder?: (
    orderId: string,
    patch: {
      entryPrice?: number;
      stopLoss?: number;
      takeProfit?: number;
      orderType?: 'LIMIT' | 'STOP';
    },
  ) => void;
  onCancelPendingOrder?: (orderId: string) => void;
  onCreateOrderFromPosition?: (drawing: ChartDrawing) => void;
  magnetEnabled?: boolean;
  magnetMode?: MagnetMode;
  stayInDrawingMode?: boolean;
  drawingsLocked?: boolean;
  onToggleLockDrawings?: () => void;
  drawingsHidden?: boolean;
  externalSelectedDrawingId?: string | null;
  onSelectedDrawingChange?: (id: string | null) => void;
  openSettingsDrawingId?: string | null;
  onClearOpenSettingsDrawingId?: () => void;
  onRegisterChartApi?: (api: TradingViewChartImperativeApi | null) => void;
  compact?: boolean;
}

interface PriceActionZone {
  id: string;
  kind: 'supply' | 'demand' | 'fvg_bull' | 'fvg_bear';
  startTime: number;
  endTime?: number;
  topPrice: number;
  bottomPrice: number;
  label: string;
  isHtf?: boolean;
  isActive: boolean;
  isHistorical: boolean;
  state: QualifiedZone['state'];
  timeframe: Timeframe;
  tier: QualifiedZone['tier'];
  originRule: string;
  sourceCitation: string;
  mitigationPct: number;
  invalidationReason?: string;
}

interface LiquidityPoolLine {
  id: string;
  kind: 'eqh' | 'eql';
  startTime: number;
  endTime?: number;
  swept: boolean;
  price: number;
  label: string;
  timeframe: Timeframe;
}

interface StructureEvent {
  time: number;
  side: 'bull' | 'bear';
  label: 'BOS' | 'CHOCH' | 'MSS' | 'SWEEP' | 'SETUP L' | 'SETUP S' | 'INT';
  event?: HierarchicalStructureEvent;
}

interface AnchorPoint {
  time: number;
  price: number;
}

function detectSessionAtTime(unixSec: number, allowWeekend = false): TradingSessionId | 'off_hours' {
  const s = getPrimarySessionAtTime(unixSec, 'institutional', allowWeekend);
  return s === 'off' ? 'off_hours' : s;
}

function formatBarTime(unixSec: number, timezone: string, tf?: Timeframe): string {
  const isDailyOrHigher = tf ? ['1d', '1w', '1M', '3M', '6M', '12M'].includes(tf) : false;
  const isMonthlyOrHigher = tf ? ['1M', '3M', '6M', '12M'].includes(tf) : false;
  try {
    if (isMonthlyOrHigher) {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        month: 'short',
        year: 'numeric',
      }).format(new Date(unixSec * 1000));
    }
    if (isDailyOrHigher) {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(unixSec * 1000));
    }
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(unixSec * 1000));
  } catch {
    return new Date(unixSec * 1000).toISOString().slice(0, isDailyOrHigher ? 10 : 16).replace('T', ' ');
  }
}

function formatAxisTick(
  unixSec: number,
  tickMarkType: TickMarkType,
  timezone: string,
  tf: Timeframe,
): string {
  const isDailyOrHigher = ['1d', '1w', '1M', '3M', '6M', '12M'].includes(tf);
  const date = new Date(unixSec * 1000);
  try {
    if (tickMarkType === TickMarkType.Year) {
      return new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric' }).format(date);
    }
    if (tickMarkType === TickMarkType.Month) {
      return new Intl.DateTimeFormat('en-US', { timeZone: timezone, month: 'short' }).format(date);
    }
    if (tickMarkType === TickMarkType.DayOfMonth) {
      if (isDailyOrHigher) {
        return new Intl.DateTimeFormat('en-US', {
          timeZone: timezone,
          month: 'short',
          day: 'numeric',
        }).format(date);
      }
      return new Intl.DateTimeFormat('en-US', { timeZone: timezone, day: 'numeric' }).format(date);
    }
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return date.toISOString().slice(11, 16);
  }
}

function getPricePrecision(pricescale: number): number {
  if (!pricescale || pricescale <= 1) return 2;
  return Math.max(0, Math.min(6, Math.round(Math.log10(pricescale))));
}

function fmtPrice(value: number, precision: number): string {
  if (!Number.isFinite(value)) return '—';
  return value.toFixed(precision);
}

const TV_TIMEZONES: Array<{ id: string; label: string; offset: string }> = [
  { id: 'Etc/UTC', label: 'UTC', offset: 'UTC' },
  { id: 'America/New_York', label: 'New York', offset: 'UTC-5' },
  { id: 'America/Chicago', label: 'Chicago', offset: 'UTC-6' },
  { id: 'America/Los_Angeles', label: 'Los Angeles', offset: 'UTC-8' },
  { id: 'Europe/London', label: 'London', offset: 'UTC+0' },
  { id: 'Europe/Berlin', label: 'Berlin / Frankfurt', offset: 'UTC+1' },
  { id: 'Asia/Dubai', label: 'Dubai', offset: 'UTC+4' },
  { id: 'Asia/Bangkok', label: 'Bangkok', offset: 'UTC+7' },
  { id: 'Asia/Singapore', label: 'Singapore', offset: 'UTC+8' },
  { id: 'Asia/Tokyo', label: 'Tokyo', offset: 'UTC+9' },
  { id: 'Australia/Sydney', label: 'Sydney', offset: 'UTC+11' },
];

export function TradingViewChart({
  symbol,
  symbolDescription,
  exchange,
  symbolMarket,
  symbolInstrumentType,
  pricescale = 100,
  brokers,
  selectedBrokerId = 'paper',
  userRegion = 'GLOBAL',
  userRegionLabel = 'Global',
  onSelectBrokerFeed,
  onConnectBroker,
  onOpenTradingPanel,
  timeframe,
  bars,
  htfBars = [],
  marketStatus,
  overlays,
  customStudies = [],
  activeStrategy,
  trades,
  backtestTrades = [],
  backtestResult = null,
  backtestLifecycle = 'idle',
  backtestStatusMessage = null,
  backtestError = null,
  onRetryBacktest,
  onDismissBacktestOverlay,
  replayTrades = [],
  replaySelecting = false,
  replayActive = false,
  onSelectReplayStartTime,
  forexFactoryEvents = [],
  showEconomicNews = true,
  onToggleEconomicNews,
  timezone,
  activeSessions,
  appearance,
  chartStyle,
  darkMode,
  chartMode,
  focusTimestamp,
  onClearFocusTimestamp,
  activeTool = 'cursor',
  onSelectTool,
  drawings = [],
  onAddDrawing,
  onUpdateDrawing,
  onDeleteDrawing,
  onClearDrawings,
  onOpenSettingsModal,
  dataProvenance = null,
  onToggleLogScale,
  onUpdateAppearance,
  onChangeTimezone,
  onToggleTheme,
  onCreateAlertAtPrice,
  onLoadMoreHistory,
  loadingMoreHistory = false,
  hasMoreHistory = false,
  onRequestRangeTimeframe,
  pendingRangeZoom = null,
  onClearPendingRangeZoom,
  activeIndicators = [],
  onToggleIndicator,
  onRemoveIndicator,
  onOpenIndicatorsModal,
  onOpenIndicatorSettings,
  favoriteTools = [],
  showFavoritesToolbar = false,
  onQuickOrder,
  pendingOrders = [],
  accountBalance = 200,
  livePrice: livePriceProp,
  onClosePosition,
  onReversePosition,
  onModifyPositionBracket,
  onModifyPendingOrder,
  onCancelPendingOrder,
  onCreateOrderFromPosition,
  magnetEnabled = false,
  magnetMode: magnetModeProp,
  stayInDrawingMode = false,
  drawingsLocked: lockedProp,
  onToggleLockDrawings,
  drawingsHidden = false,
  externalSelectedDrawingId,
  onSelectedDrawingChange,
  openSettingsDrawingId,
  onClearOpenSettingsDrawingId,
  onRegisterChartApi,
  compact = false,
}: TradingViewChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<SeriesType> | null>(null);
  const hasRealVolumeRef = useRef<boolean>(false);
  const overlaySeriesRef = useRef<Array<ISeriesApi<SeriesType>>>([]);
  const overlaySeriesMapRef = useRef<Map<string, ISeriesApi<SeriesType>>>(new Map());
  const overlayStructureKeyRef = useRef<string>('');
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const barsRef = useRef<OHLCVBar[]>(bars);
  const replaySelectingRef = useRef<boolean>(replaySelecting);
  replaySelectingRef.current = replaySelecting;
  const lastHoveredBarTimeRef = useRef<number | null>(null);
  const prevBarCountRef = useRef<number>(0);
  const prevLastTimeRef = useRef<number>(0);
  const prevBarsRef = useRef<OHLCVBar[]>([]);
  const hasInitialFitRef = useRef<boolean>(false);
  const wasReplayActiveRef = useRef<boolean>(false);
  const pinnedToLiveRef = useRef<boolean>(true);
  const programmaticRangeRef = useRef<boolean>(false);
  const userFocusedTimestampRef = useRef<number | null>(null);
  const widgetRef = useRef<HTMLDivElement | null>(null);

  const dragSessionRef = useRef<{
    startClientX: number;
    startClientY: number;
    startAnchor: AnchorPoint;
    isDragging: boolean;
    lastScreenX: number;
    lastScreenY: number;
  } | null>(null);

  const editDragRef = useRef<{
    drawing: ChartDrawing;
    mode: EditHandleMode;
    grabAnchor: AnchorPoint;
    moved: boolean;
  } | null>(null);

  const axisPrimitiveRef = useRef<DrawingAxisSyncPrimitive | null>(null);
  const axisBadgesGetterRef = useRef<{
    price: () => AxisBadgeItem[];
    time: () => AxisBadgeItem[];
  }>({ price: () => [], time: () => [] });

  const [hoveredBar, setHoveredBar] = useState<OHLCVBar | null>(null);
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number } | null>(null);
  const [cursorAnchor, setCursorAnchor] = useState<AnchorPoint | null>(null);
  const [magnetSnapPoint, setMagnetSnapPoint] = useState<{ x: number; y: number } | null>(null);
  const [pendingPoints, setPendingPoints] = useState<AnchorPoint[]>([]);
  const [dragPreview, setDragPreview] = useState<{ p1: AnchorPoint; p2: AnchorPoint } | null>(null);
  const [tempMeasureDrawing, setTempMeasureDrawing] = useState<ChartDrawing | null>(null);
  const [editPreview, setEditPreview] = useState<ChartDrawing | null>(null);
  const [brushDraftPoints, setBrushDraftPoints] = useState<AnchorPoint[]>([]);
  const [internalSelectedDrawingId, setInternalSelectedDrawingId] = useState<string | null>(null);
  const selectedDrawingId =
    externalSelectedDrawingId !== undefined ? externalSelectedDrawingId : internalSelectedDrawingId;
  const setSelectedDrawingId = useCallback(
    (id: string | null) => {
      setInternalSelectedDrawingId(id);
      onSelectedDrawingChange?.(id);
    },
    [onSelectedDrawingChange],
  );
  const [hoveredDrawingId, setHoveredDrawingId] = useState<string | null>(null);
  const [settingsDrawingId, setSettingsDrawingId] = useState<string | null>(null);
  const [drawingContextMenu, setDrawingContextMenu] = useState<{
    x: number;
    y: number;
    drawing: ChartDrawing;
  } | null>(null);
  const [selectedBacktestTradeId, setSelectedBacktestTradeId] = useState<string | null>(null);
  const [mtfLayers, setMtfLayers] = useState({
    activeZones: true,
    historicalZones: false,
    externalStructure: true,
    internalStructure: false,
    liquidityEvents: true,
    executedTrades: true,
  });
  const [localLocked, setLocalLocked] = useState(false);
  const [renderTick, setRenderTick] = useState(0);
  const [chartInstanceVersion, setChartInstanceVersion] = useState(0);
  const bumpRafRef = useRef<number | null>(null);
  const timezoneRef = useRef(timezone);
  timezoneRef.current = timezone;
  const plotClipId = useId().replace(/:/g, '');
  const scheduleOverlaySync = useCallback(() => {
    if (bumpRafRef.current !== null) return;
    bumpRafRef.current = window.requestAnimationFrame(() => {
      bumpRafRef.current = null;
      setRenderTick((t) => t + 1);
    });
  }, []);
  const [liveClock, setLiveClock] = useState('');
  const [barCountdown, setBarCountdown] = useState('');
  const [percentScale, setPercentScale] = useState(false);
  const [jumpDateOpen, setJumpDateOpen] = useState(false);
  const [jumpDateValue, setJumpDateValue] = useState('');
  const [textDraft, setTextDraft] = useState<{
    editDrawingId?: string;
    p1: AnchorPoint;
    p2?: AnchorPoint;
    x: number;
    y: number;
    value: string;
    tool: 'text' | 'callout';
  } | null>(null);
  const [legendCollapsed, setLegendCollapsed] = useState(false);
  const [scaleMenuOpen, setScaleMenuOpen] = useState(false);
  const [tzMenuOpen, setTzMenuOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    price: number;
    time: number;
  } | null>(null);
  const loadMoreThrottleRef = useRef<{ earliest: number; at: number }>({ earliest: 0, at: 0 });
  const hasMoreHistoryRef = useRef(hasMoreHistory);
  hasMoreHistoryRef.current = hasMoreHistory;
  const loadingMoreRef = useRef(loadingMoreHistory);
  loadingMoreRef.current = loadingMoreHistory;
  const onLoadMoreHistoryRef = useRef(onLoadMoreHistory);
  onLoadMoreHistoryRef.current = onLoadMoreHistory;

  const effectiveMagnetMode: MagnetMode = magnetModeProp ?? (magnetEnabled ? 'weak' : 'off');
  const drawingsLocked = lockedProp ?? localLocked;

  const precision = useMemo(() => getPricePrecision(pricescale), [pricescale]);
  const minMove = useMemo(() => Math.pow(10, -precision), [precision]);

  const latestBar = bars[bars.length - 1] ?? null;
  const displayBar = hoveredBar ?? latestBar;
  const effectiveLivePrice =
    replayActive
      ? latestBar?.close ?? 0
      : typeof livePriceProp === 'number' && livePriceProp > 0
        ? livePriceProp
        : latestBar?.close ?? 0;

  // Unified TradingView active open positions & pending orders for this pane
  const activeOverlayPositions = useMemo(() => {
    if (replayActive) {
      return replayTrades
        .filter((rt) => rt.status === 'OPEN' && rt.symbol === symbol)
        .map((rt) => buildActivePositionItem({ source: 'replay', data: rt }, effectiveLivePrice, accountBalance));
    }
    return trades
      .filter((t) => t.status === 'OPEN' && t.symbol === symbol)
      .map((t) => buildActivePositionItem({ source: 'live', data: t }, effectiveLivePrice, accountBalance));
  }, [replayActive, replayTrades, trades, symbol, effectiveLivePrice, accountBalance]);

  const symbolPendingOrders = useMemo(() => {
    const mode = replayActive ? 'replay' : 'live';
    return pendingOrders.filter((o) => o.symbol === symbol && o.mode === mode);
  }, [pendingOrders, symbol, replayActive]);
  const symbolDrawings = useMemo(
    () =>
      drawingsHidden
        ? []
        : drawings.filter((d) => d.symbol === symbol && isDrawingVisibleOnTimeframe(d, timeframe)),
    [drawings, symbol, drawingsHidden, timeframe],
  );

  // Sync external "open settings" trigger from Object Tree
  useEffect(() => {
    if (openSettingsDrawingId) {
      setSelectedDrawingId(openSettingsDrawingId);
      setSettingsDrawingId(openSettingsDrawingId);
      onClearOpenSettingsDrawingId?.();
    }
  }, [openSettingsDrawingId, onClearOpenSettingsDrawingId, setSelectedDrawingId]);

  // Median bar duration in seconds for accurate whitespace / cross-timeframe projection
  const barStepSec = useMemo(() => {
    if (bars.length >= 2) {
      const diffs: number[] = [];
      for (let i = Math.max(1, bars.length - 20); i < bars.length; i++) {
        const d = bars[i].time - bars[i - 1].time;
        if (d > 0) diffs.push(d);
      }
      if (diffs.length > 0) {
        diffs.sort((a, b) => a - b);
        return diffs[Math.floor(diffs.length / 2)];
      }
    }
    const fallbackByTf: Record<Timeframe, number> = {
      '1m': 60,
      '2m': 120,
      '3m': 180,
      '5m': 300,
      '15m': 900,
      '30m': 1800,
      '45m': 2700,
      '1h': 3600,
      '2h': 7200,
      '3h': 10800,
      '4h': 14400,
      '1d': 86400,
      '1w': 604800,
      '1M': 2592000,
      '3M': 7776000,
      '6M': 15552000,
      '12M': 31536000,
    };
    return fallbackByTf[timeframe] ?? 3600;
  }, [bars, timeframe]);

  useEffect(() => {
    barsRef.current = bars;
  }, [bars]);

  useEffect(() => {
    const updateClock = () => {
      try {
        const now = new Date();
        const timeStr = new Intl.DateTimeFormat('en-GB', {
          timeZone: timezone,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }).format(now);
        const shortTz =
          timezone === 'Etc/UTC' || timezone === 'UTC'
            ? 'UTC'
            : getShortTimezoneLabel(timezone) || timezone.split('/')[1]?.replace('_', ' ') || timezone;
        setLiveClock(`${timeStr} ${shortTz}`);
        const step = Math.max(60, barStepSec);
        const nowSec = Math.floor(now.getTime() / 1000);
        const rem = step - (nowSec % step);
        const hrs = Math.floor(rem / 3600);
        const mins = Math.floor((rem % 3600) / 60);
        const secs = rem % 60;
        const pad = (n: number) => String(n).padStart(2, '0');
        setBarCountdown(hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`);
      } catch {
        setLiveClock(new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC');
      }
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, [timezone, barStepSec]);

  const studyReadouts = useMemo(() => {
    const out: Array<{ label: string; color: string; value: string }> = [];
    const execInds = activeStrategy?.compilerSpec?.executable_logic?.indicators ?? [];
    for (const ind of execInds) {
      if (ind.type === 'rsi') {
        const val = calcClientRsi(bars, ind.period || 14);
        if (val !== null) {
          out.push({
            label: `RSI(${ind.period || 14})`,
            color: ind.color_hex || '#8B5CF6',
            value: val.toFixed(1),
          });
        }
      } else if (ind.type === 'macd') {
        const mv = calcClientMacdValues(bars, ind.period || 12, 26, 9);
        if (mv !== null) {
          out.push({
            label: 'MACD',
            color: ind.color_hex || '#2962FF',
            value: mv.hist >= 0 ? `+${mv.hist.toFixed(4)}` : mv.hist.toFixed(4),
          });
        }
      } else if (ind.type === 'stoch') {
        const sv = calcClientStoch(bars, ind.period || 14, 3);
        if (sv !== null) {
          out.push({
            label: `STOCH(${ind.period || 14})`,
            color: ind.color_hex || '#F97316',
            value: `${sv.k.toFixed(1)}/${sv.d.toFixed(1)}`,
          });
        }
      } else if (ind.type === 'supertrend') {
        const st = calcClientSupertrend(bars, ind.period || 10, 3);
        if (st.latestDir && st.latestVal !== null) {
          out.push({
            label: `ST(${ind.period || 10})`,
            color: st.latestDir === 'bull' ? '#089981' : '#F23645',
            value: `${st.latestDir === 'bull' ? 'BULL' : 'BEAR'} ${st.latestVal.toFixed(precision)}`,
          });
        }
      }
    }
    if (execInds.length === 0 && activeStrategy?.engineType === 'rsi_reversion') {
      const val = calcClientRsi(bars, activeStrategy.params.rsiPeriod || 14);
      if (val !== null) {
        out.push({ label: `RSI(${activeStrategy.params.rsiPeriod || 14})`, color: '#8B5CF6', value: val.toFixed(1) });
      }
    } else if (execInds.length === 0 && activeStrategy?.engineType === 'macd_trend') {
      const mv = calcClientMacdValues(bars, 12, 26, 9);
      if (mv !== null) {
        out.push({ label: 'MACD', color: '#2962FF', value: mv.hist >= 0 ? `+${mv.hist.toFixed(4)}` : mv.hist.toFixed(4) });
      }
    }
    for (const s of customStudies) {
      if (s.type === 'rsi' || s.type === 'macd') {
        const last = s.series[s.series.length - 1];
        if (last) out.push({ label: s.label, color: s.color, value: last.value.toFixed(2) });
      } else if (s.type === 'stoch') {
        const sv = calcClientStoch(bars, 14, 3);
        if (sv) out.push({ label: s.label, color: s.color, value: `${sv.k.toFixed(1)}/${sv.d.toFixed(1)}` });
      }
    }
    return out;
  }, [customStudies, activeStrategy, bars, precision]);

  const strategyUsesEma = useMemo(() => {
    if (!activeStrategy) return false;
    const execInds = activeStrategy.compilerSpec?.executable_logic?.indicators;
    if (activeStrategy.compilerSpec?.executable_logic) {
      return Boolean(execInds && execInds.some((ind) => ind.type === 'ema' || ind.type === 'sma'));
    }
    if (activeStrategy.visualSpec) {
      return activeStrategy.visualSpec.showEmaLines;
    }
    if (activeStrategy.engineType === 'price_action' || activeStrategy.engineType === 'session_breakout') {
      return false;
    }
    if (
      activeStrategy.engineType === 'macd_trend' ||
      activeStrategy.engineType === 'vwap_pullback'
    ) {
      return true;
    }
    if (activeStrategy.engineType !== 'ema_crossover') return false;
    const text = [
      activeStrategy.name,
      activeStrategy.methodology,
      activeStrategy.description,
      ...activeStrategy.entryRules,
    ]
      .join(' ')
      .toLowerCase();

    const explicitlyForbidsMa =
      /\b(no|without|avoid|zero|pure|naked)\s+(?:\w+\s+){0,2}(ema|sma|moving average|ma|indicator)/i.test(
        text,
      ) || /\bpure price action\b|\bnaked chart\b/.test(text);
    if (explicitlyForbidsMa) return false;

    const isPriceActionStrategy =
      /\b(price action|top[- ]?down|htf|ltf|smc|smart money|ict|order block|fair value gap|fvg|break of structure|bos|choch|change of character|liquidity sweep|supply and demand|support and resistance|support\/resistance|key level|key zone|breaker|candlestick|pin bar|engulfing|market structure)\b/i.test(
        text,
      );
    const hasExplicitMaRule = /\b(\d+\s*[- ]?(?:ema|sma|wma)|ema\s*\(\d+\)|sma\s*\(\d+\)|ema crossover|moving average crossover)\b/i.test(
      text,
    );

    if (isPriceActionStrategy && !hasExplicitMaRule) return false;
    return hasExplicitMaRule;
  }, [activeStrategy]);

  const isPriceActionMode = useMemo(() => {
    if (!activeStrategy) return false;
    const execLogic = activeStrategy.compilerSpec?.executable_logic;
    if (execLogic) {
      const conds = [...(execLogic.long_conditions ?? []), ...(execLogic.short_conditions ?? [])];
      const hasPaCond = conds.some((c) =>
        /^(liquidity_sweep_|bos_|choch_|fvg_|order_block_|supply_|demand_|sr_level_|trend_structure_)/.test(
          c.type,
        ),
      );
      if (hasPaCond) return true;
    }
    if (activeStrategy.visualSpec) {
      return (
        activeStrategy.visualSpec.style === 'clean_price_action' ||
        activeStrategy.visualSpec.style === 'session_box' ||
        activeStrategy.visualSpec.showZones ||
        activeStrategy.visualSpec.showBosMarkers ||
        activeStrategy.visualSpec.showLiquiditySweeps
      );
    }
    if (activeStrategy.engineType === 'price_action' || activeStrategy.engineType === 'session_breakout') {
      return true;
    }
    const text = [
      activeStrategy.name,
      activeStrategy.methodology,
      activeStrategy.description,
      ...activeStrategy.entryRules,
    ]
      .join(' ')
      .toLowerCase();
    return /\b(price action|top[- ]?down|htf|ltf|smc|smart money|ict|order block|fair value gap|fvg|break of structure|bos|choch|change of character|liquidity sweep|supply and demand|support and resistance|support\/resistance|key level|key zone|breaker|market structure)\b/i.test(
      text,
    );
  }, [activeStrategy]);

  // Unified Hierarchical Multi-Timeframe Market Structure & Zone Lifecycle Engine (single source of truth)
  // Renders across BOTH past historical market data AND current prices cleanly without artificial 10-zone starvation!
  const hierarchicalAnalysis = useMemo(() => {
    if (!isPriceActionMode || bars.length < 24) return null;
    const latestTs = bars[bars.length - 1]?.time ?? Infinity;
    const scopedBars = replayActive && bars.length > 600 ? bars.slice(-600) : bars;
    const scopedHtf =
      replayActive && htfBars && htfBars.length > 0
        ? htfBars.filter((b) => b.time <= latestTs)
        : htfBars;
    return analyzeHierarchicalMarketStructure(scopedBars, {
      executionTimeframe: timeframe,
      htfBars: scopedHtf,
      strategy: activeStrategy,
      maxActiveZones: 8,
      maxHistoricalZones: 20,
      zoneMaxAgeBars: 400,
    });
  }, [isPriceActionMode, bars, htfBars, timeframe, activeStrategy, replayActive]);

  const priceActionAnalysis = useMemo(() => {
    if (!hierarchicalAnalysis) {
      return {
        zones: [] as PriceActionZone[],
        liquidityLines: [] as LiquidityPoolLine[],
        keyHigh: null as number | null,
        keyLow: null as number | null,
        events: [] as StructureEvent[],
        structureLines: [] as HierarchicalStructureEvent[],
      };
    }

    const showZones = activeStrategy?.visualSpec?.showZones ?? true;
    const zones: PriceActionZone[] = [];
    if (showZones) {
      for (const z of hierarchicalAnalysis.zones) {
        if (z.isActive && !mtfLayers.activeZones) continue;
        if (z.isHistorical && !mtfLayers.historicalZones) continue;
        const mappedKind: PriceActionZone['kind'] =
          z.kind === 'fvg_bull'
            ? 'fvg_bull'
            : z.kind === 'fvg_bear'
              ? 'fvg_bear'
              : z.direction === 'bear'
                ? 'supply'
                : 'demand';
        zones.push({
          id: z.id,
          kind: mappedKind,
          startTime: z.formedTime,
          endTime: z.endTime,
          topPrice: z.topPrice,
          bottomPrice: z.bottomPrice,
          label: z.label,
          isHtf: z.tier === 'external' && z.timeframe !== timeframe,
          isActive: z.isActive,
          isHistorical: z.isHistorical,
          state: z.state,
          timeframe: z.timeframe,
          tier: z.tier,
          originRule: z.originRule,
          sourceCitation: z.sourceCitation,
          mitigationPct: z.mitigationPct,
          invalidationReason: z.invalidationReason,
        });
      }
    }

    const liquidityLines: LiquidityPoolLine[] = mtfLayers.liquidityEvents
      ? hierarchicalAnalysis.liquidityPools.map((p) => ({
          id: p.id,
          kind: p.kind,
          startTime: p.firstTime,
          endTime: p.sweptTime,
          swept: p.swept,
          price: p.price,
          label: p.swept ? `${p.label} (Swept)` : p.label,
          timeframe: p.timeframe,
        }))
      : [];

    const filteredStructure = hierarchicalAnalysis.allEvents.filter((ev) => {
      if (ev.kind === 'SWEEP') {
        if (!mtfLayers.liquidityEvents) return false;
        // Show external liquidity sweeps by default; internal sweeps only when Internal layer is enabled
        return ev.tier === 'external' || mtfLayers.internalStructure;
      }
      if (ev.tier === 'external' && !ev.isInternalShift) return mtfLayers.externalStructure;
      return mtfLayers.internalStructure;
    });

    // Deduplicate consecutive SWEEP markers within a tight time window so labels never stack on adjacent candles
    const dedupedStructure: HierarchicalStructureEvent[] = [];
    const lastSweepTimeByDir: Record<'bull' | 'bear', number> = { bull: -Infinity, bear: -Infinity };
    const minSweepGapSec = Math.max(300, (TIMEFRAME_SECONDS[timeframe] ?? 3600) * 5);
    for (const ev of filteredStructure) {
      if (ev.kind === 'SWEEP') {
        if (ev.breakBarTime - lastSweepTimeByDir[ev.direction] < minSweepGapSec) continue;
        lastSweepTimeByDir[ev.direction] = ev.breakBarTime;
      }
      dedupedStructure.push(ev);
    }

    // Keep only structurally significant recent events so the primary chart remains clean and readable
    const maxEvents = Math.max(12, Math.min(28, (activeStrategy?.visualSpec?.maxStructureLabels ?? 4) * 5));
    const keptEvents = dedupedStructure.slice(-maxEvents);

    const events: StructureEvent[] = keptEvents.map((ev) => ({
      time: ev.breakBarTime,
      side: ev.direction,
      label:
        ev.kind === 'BOS'
          ? 'BOS'
          : ev.kind === 'CHOCH'
            ? 'CHOCH'
            : ev.kind === 'MSS'
              ? 'MSS'
              : ev.kind === 'SWEEP'
                ? 'SWEEP'
                : 'INT',
      event: ev,
    }));

    const keyHigh = hierarchicalAnalysis.executionTimeframeState.protectedHigh;
    const keyLow = hierarchicalAnalysis.executionTimeframeState.protectedLow;

    return {
      zones,
      liquidityLines,
      keyHigh,
      keyLow,
      events,
      structureLines: keptEvents.filter((e) => e.kind !== 'SWEEP' && e.kind !== 'UNCONFIRMED_BREAK'),
    };
  }, [hierarchicalAnalysis, activeStrategy, timeframe, mtfLayers]);

  // Phase P3: Expose imperative screenshot capture & rendered analytical state snapshot for Visual Observation Brain
  const hierarchicalAnalysisRef = useRef(hierarchicalAnalysis);
  hierarchicalAnalysisRef.current = hierarchicalAnalysis;
  useEffect(() => {
    if (!onRegisterChartApi) return;
    const api: TradingViewChartImperativeApi = {
      async captureCompositeScreenshot() {
        const chart = chartRef.current;
        if (!chart) return null;
        try {
          const baseCanvas = chart.takeScreenshot(true, true);
          const width = baseCanvas.width || 1;
          const height = baseCanvas.height || 1;
          const outCanvas = document.createElement('canvas');
          outCanvas.width = width;
          outCanvas.height = height;
          const ctx = outCanvas.getContext('2d');
          if (!ctx) return null;
          ctx.drawImage(baseCanvas, 0, 0);

          // Composite SVG drawings & zone overlays rendered above the chart canvas
          const wrapper = canvasWrapperRef.current;
          if (wrapper) {
            const svgs = Array.from(wrapper.querySelectorAll('svg'));
            const serializer = new XMLSerializer();
            for (const svg of svgs) {
              const rect = svg.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) continue;
              try {
                const xml = serializer.serializeToString(svg);
                const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
                await new Promise<void>((resolve) => {
                  const img = new Image();
                  img.onload = () => {
                    try {
                      ctx.drawImage(img, 0, 0, width, height);
                    } catch {
                      // ignore cross-origin/tainted SVG draw
                    }
                    resolve();
                  };
                  img.onerror = () => resolve();
                  img.src = svgUrl;
                });
              } catch {
                // skip unserializable overlay
              }
            }
          }
          const dataUrl = outCanvas.toDataURL('image/png');
          const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
          return { dataUrl, base64, mimeType: 'image/png', width, height };
        } catch {
          return null;
        }
      },
      getVisibleTimeRange() {
        const chart = chartRef.current;
        if (!chart) return null;
        try {
          const vr = chart.timeScale().getVisibleRange();
          if (!vr) return null;
          const fromTime = typeof vr.from === 'number' ? vr.from : Number(vr.from);
          const toTime = typeof vr.to === 'number' ? vr.to : Number(vr.to);
          if (!Number.isFinite(fromTime) || !Number.isFinite(toTime)) return null;
          return { fromTime, toTime };
        } catch {
          return null;
        }
      },
      getRenderedStructureSnapshot() {
        const ha = hierarchicalAnalysisRef.current;
        if (!ha) return { events: [], zones: [] };
        return {
          events: ha.allEvents.map((ev) => ({
            id: ev.id,
            kind: ev.kind,
            direction: ev.direction,
            levelPrice: ev.levelPrice,
            swingTime: ev.swingTime,
            breakBarTime: ev.breakBarTime,
            timeframe: ev.timeframe,
          })),
          zones: ha.zones.map((z) => ({
            id: z.id,
            kind: z.kind,
            topPrice: z.topPrice,
            bottomPrice: z.bottomPrice,
            formedTime: z.formedTime,
            state: z.state,
            isActive: z.isActive,
          })),
        };
      },
    };
    onRegisterChartApi(api);
    return () => onRegisterChartApi(null);
  }, [onRegisterChartApi]);

  // Strategy-Driven Trading Tools Analysis (Fibonacci Retracement & Trendlines/Channels from activeStrategy)
  const strategyToolsAnalysis = useMemo(() => {
    if (!activeStrategy || bars.length < 24) {
      return {
        fib: null as null | {
          startTime: number;
          endTime: number;
          highPrice: number;
          lowPrice: number;
          isBullishRetrace: boolean;
          color: string;
        },
        trendlines: [] as Array<{
          id: string;
          t1: number;
          p1: number;
          t2: number;
          p2: number;
          color: string;
          label: string;
        }>,
      };
    }

    const spec = activeStrategy.compilerSpec;
    const tools = spec?.trading_tools ?? [];
    const conds = [
      ...(spec?.executable_logic?.long_conditions ?? []),
      ...(spec?.executable_logic?.short_conditions ?? []),
    ];
    const stratText = [
      activeStrategy.name,
      activeStrategy.methodology,
      activeStrategy.description,
      ...(activeStrategy.entryRules || []),
      ...(activeStrategy.exitRules || []),
    ]
      .join(' ')
      .toLowerCase();

    const usesFib =
      tools.some((t) => t.tool === 'fibonacci') ||
      conds.some((c) => c.type.startsWith('fib_')) ||
      /\b(fibonacci|fib\b|golden pocket|0\.618|0\.5\s*retracement|0\.786)\b/i.test(stratText);

    const usesTrendline =
      tools.some((t) => t.tool === 'trendline' || t.tool === 'channel') ||
      conds.some((c) => c.type.startsWith('trendline_')) ||
      /\b(trendline|trend line|parallel channel|price channel|descending resistance|ascending support)\b/i.test(
        stratText,
      );

    const lookback = bars.slice(-110);
    const pivotHalf = 4;
    const swingHighs: Array<{ idx: number; bar: OHLCVBar }> = [];
    const swingLows: Array<{ idx: number; bar: OHLCVBar }> = [];

    for (let i = pivotHalf; i < lookback.length - pivotHalf; i++) {
      const cur = lookback[i];
      let isH = true;
      let isL = true;
      for (let k = 1; k <= pivotHalf; k++) {
        if (cur.high <= lookback[i - k].high || cur.high < lookback[i + k].high) isH = false;
        if (cur.low >= lookback[i - k].low || cur.low > lookback[i + k].low) isL = false;
      }
      if (isH) swingHighs.push({ idx: i, bar: cur });
      if (isL) swingLows.push({ idx: i, bar: cur });
    }

    let fib: null | {
      startTime: number;
      endTime: number;
      highPrice: number;
      lowPrice: number;
      isBullishRetrace: boolean;
      color: string;
    } = null;

    if (usesFib && lookback.length >= 20) {
      let hiBar = lookback[0];
      let loBar = lookback[0];
      let hiIdx = 0;
      let loIdx = 0;
      for (let i = 1; i < lookback.length; i++) {
        if (lookback[i].high > hiBar.high) {
          hiBar = lookback[i];
          hiIdx = i;
        }
        if (lookback[i].low < loBar.low) {
          loBar = lookback[i];
          loIdx = i;
        }
      }
      if (hiBar.high > loBar.low) {
        const fibTool = tools.find((t) => t.tool === 'fibonacci');
        const fibColor =
          fibTool?.color_hex && /^#[0-9a-f]{3,8}$/i.test(fibTool.color_hex)
            ? fibTool.color_hex
            : '#F59E0B';
        const isBullishRetrace = loIdx < hiIdx;
        fib = {
          startTime: isBullishRetrace ? loBar.time : hiBar.time,
          endTime: lookback[lookback.length - 1].time,
          highPrice: hiBar.high,
          lowPrice: loBar.low,
          isBullishRetrace,
          color: fibColor,
        };
      }
    }

    const trendlines: Array<{
      id: string;
      t1: number;
      p1: number;
      t2: number;
      p2: number;
      color: string;
      label: string;
    }> = [];

    if (usesTrendline) {
      const tlTool = tools.find((t) => t.tool === 'trendline' || t.tool === 'channel');
      const tlColor =
        tlTool?.color_hex && /^#[0-9a-f]{3,8}$/i.test(tlTool.color_hex)
          ? tlTool.color_hex
          : '#2962FF';

      if (swingLows.length >= 2) {
        const l2 = swingLows[swingLows.length - 1];
        const l1 = swingLows[swingLows.length - 2];
        const lastIdx = lookback.length - 1;
        const slope = (l2.bar.low - l1.bar.low) / Math.max(1, l2.idx - l1.idx);
        const projectedP2 = l1.bar.low + slope * (lastIdx - l1.idx);
        trendlines.push({
          id: `strat-tl-sup-${l1.bar.time}`,
          t1: l1.bar.time,
          p1: l1.bar.low,
          t2: lookback[lastIdx].time,
          p2: projectedP2,
          color: '#089981',
          label: 'Support TL',
        });
      }
      if (swingHighs.length >= 2) {
        const h2 = swingHighs[swingHighs.length - 1];
        const h1 = swingHighs[swingHighs.length - 2];
        const lastIdx = lookback.length - 1;
        const slope = (h2.bar.high - h1.bar.high) / Math.max(1, h2.idx - h1.idx);
        const projectedP2 = h1.bar.high + slope * (lastIdx - h1.idx);
        trendlines.push({
          id: `strat-tl-res-${h1.bar.time}`,
          t1: h1.bar.time,
          p1: h1.bar.high,
          t2: lookback[lastIdx].time,
          p2: projectedP2,
          color: tlColor === '#089981' ? '#F23645' : tlColor,
          label: 'Resistance TL',
        });
      }
    }

    return { fib, trendlines };
  }, [activeStrategy, bars]);

  // Reset pending drawing drafts on tool or symbol change
  useEffect(() => {
    setPendingPoints([]);
    setDragPreview(null);
    setBrushDraftPoints([]);
    setTextDraft(null);
    setMagnetSnapPoint(null);
    setDrawingContextMenu(null);
    if (activeTool !== 'ruler') {
      setTempMeasureDrawing(null);
    }
    dragSessionRef.current = null;
  }, [activeTool, symbol]);

  // Helper to commit a multi-point Path drawing (on double-click or Enter)
  const commitMultiPointPath = useCallback(() => {
    if (activeTool !== 'path' || pendingPoints.length < 2 || !onAddDrawing) return;
    const defaults = getEffectiveToolDefaults('path', darkMode);
    const created: ChartDrawing = {
      ...defaults,
      id: `drw-${Date.now()}`,
      symbol,
      tool: 'path',
      p1: pendingPoints[0],
      p2: pendingPoints[pendingPoints.length - 1],
      points: pendingPoints,
      color: defaults.color ?? '#2962FF',
    };
    onAddDrawing(created);
    setSelectedDrawingId(created.id);
    setPendingPoints([]);
    if (!stayInDrawingMode && onSelectTool) onSelectTool('cursor');
  }, [activeTool, pendingPoints, onAddDrawing, darkMode, symbol, setSelectedDrawingId, stayInDrawingMode, onSelectTool]);

  const handleCloneDrawing = useCallback(
    (source: ChartDrawing) => {
      if (!onAddDrawing) return;
      const offsetP = Math.max(minMove * 10, source.p1.price * 0.002);
      const shiftPt = (pt: AnchorPoint): AnchorPoint => ({
        time: pt.time + barStepSec * 2,
        price: Number((pt.price + offsetP).toFixed(precision)),
      });
      const cloned: ChartDrawing = {
        ...source,
        id: `drw-${Date.now()}`,
        locked: false,
        hidden: false,
        p1: shiftPt(source.p1),
        p2: source.p2 ? shiftPt(source.p2) : undefined,
        p3: source.p3 ? shiftPt(source.p3) : undefined,
        points: source.points ? source.points.map(shiftPt) : undefined,
        targetPrice:
          typeof source.targetPrice === 'number'
            ? Number((source.targetPrice + offsetP).toFixed(precision))
            : undefined,
        stopPrice:
          typeof source.stopPrice === 'number'
            ? Number((source.stopPrice + offsetP).toFixed(precision))
            : undefined,
      };
      onAddDrawing(cloned);
      setSelectedDrawingId(cloned.id);
    },
    [onAddDrawing, minMove, barStepSec, precision, setSelectedDrawingId],
  );

  // Keyboard shortcuts: Escape cancels in-progress drawing/deselects; Enter finishes Path; Delete removes selected; Ctrl+D clones
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;

      if (e.key === 'Escape') {
        if (pendingPoints.length > 0 || brushDraftPoints.length > 0 || textDraft || tempMeasureDrawing) {
          setPendingPoints([]);
          setDragPreview(null);
          setBrushDraftPoints([]);
          setTextDraft(null);
          setTempMeasureDrawing(null);
          setMagnetSnapPoint(null);
          dragSessionRef.current = null;
        } else if (activeTool !== 'cursor') {
          onSelectTool?.('cursor');
        } else {
          setSelectedDrawingId(null);
          setDrawingContextMenu(null);
        }
      } else if (e.key === 'Enter' && activeTool === 'path' && pendingPoints.length >= 2) {
        e.preventDefault();
        commitMultiPointPath();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId && onDeleteDrawing) {
        const targetDrawing = symbolDrawings.find((d) => d.id === selectedDrawingId);
        if (targetDrawing?.locked || drawingsLocked) return;
        e.preventDefault();
        onDeleteDrawing(selectedDrawingId);
        setSelectedDrawingId(null);
        setSettingsDrawingId((curr) => (curr === selectedDrawingId ? null : curr));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedDrawingId) {
        const targetDrawing = symbolDrawings.find((d) => d.id === selectedDrawingId);
        if (targetDrawing) {
          e.preventDefault();
          handleCloneDrawing(targetDrawing);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    pendingPoints,
    brushDraftPoints,
    textDraft,
    tempMeasureDrawing,
    activeTool,
    onSelectTool,
    commitMultiPointPath,
    selectedDrawingId,
    onDeleteDrawing,
    setSelectedDrawingId,
    symbolDrawings,
    drawingsLocked,
    handleCloneDrawing,
  ]);

  // Lock chart drag-panning whenever a drawing tool OR active drawing-edit drag is active
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const isDrawingActive =
      (!drawingsLocked && activeTool !== 'cursor' && activeTool !== 'zoom' && !replaySelecting) ||
      Boolean(editPreview);
    chart.applyOptions({
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: !isDrawingActive,
        horzTouchDrag: !isDrawingActive,
        vertTouchDrag: !isDrawingActive,
      },
    });
  }, [activeTool, drawingsLocked, replaySelecting, editPreview]);

  // 1. CHART CREATION LIFECYCLE
  useEffect(() => {
    if (chartMode !== 'strategy' || !containerRef.current) return;

    const el = containerRef.current;
    const defaultBg = darkMode ? '#131722' : '#FFFFFF';
    const text = appearance.scaleTextColor || (darkMode ? '#B2B5BE' : '#131722');
    const defaultGridColor = darkMode ? 'rgba(42, 46, 57, 0.48)' : 'rgba(42, 46, 57, 0.08)';
    const showVert = appearance.showVertGrid ?? appearance.showGrid;
    const showHorz = appearance.showHorzGrid ?? appearance.showGrid;
    const gridStyleNum = appearance.gridStyle === 'dashed' ? 2 : appearance.gridStyle === 'dotted' ? 1 : 0;
    const crosshairStyleNum =
      appearance.crosshairStyle === 'solid' ? 0 : appearance.crosshairStyle === 'dotted' ? 1 : 2;
    const crosshairCol = appearance.crosshairColor || (darkMode ? '#758696' : '#9598A1');
    const border = appearance.scaleBorderColor || (darkMode ? '#2A2E39' : '#EBEBEB');
    const bgConfig =
      appearance.backgroundType === 'gradient'
        ? {
            type: ColorType.VerticalGradient as const,
            topColor: appearance.backgroundTopColor || defaultBg,
            bottomColor: appearance.backgroundBottomColor || (darkMode ? '#1E222D' : '#F3F4F6'),
          }
        : {
            type: ColorType.Solid as const,
            color: appearance.backgroundColor || defaultBg,
          };

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: bgConfig,
        textColor: text,
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, sans-serif",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: {
          visible: showVert,
          color: showVert ? (appearance.vertGridColor || defaultGridColor) : 'transparent',
          style: gridStyleNum,
        },
        horzLines: {
          visible: showHorz,
          color: showHorz ? (appearance.horzGridColor || defaultGridColor) : 'transparent',
          style: gridStyleNum,
        },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: crosshairCol,
          width: 1,
          style: crosshairStyleNum,
          labelBackgroundColor: darkMode ? '#363A45' : '#131722',
        },
        horzLine: {
          color: crosshairCol,
          width: 1,
          style: crosshairStyleNum,
          labelBackgroundColor: darkMode ? '#363A45' : '#131722',
        },
      },
      rightPriceScale: {
        borderColor: border,
        autoScale: true,
        invertScale: Boolean(appearance.invertScale),
        mode: appearance.logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        minimumWidth: 72,
        scaleMargins: { top: 0.12, bottom: appearance.showVolume ? 0.16 : 0.1 },
      },
      timeScale: {
        borderColor: border,
        timeVisible: !['1d', '1w', '1M', '3M', '6M', '12M'].includes(timeframe),
        secondsVisible: false,
        rightOffset: 8,
        barSpacing: 9,
        minBarSpacing: 0.05,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) => {
          if (typeof time === 'number') return formatAxisTick(time, tickMarkType, timezoneRef.current, timeframe);
          return String(time);
        },
      },
      localization: {
        timeFormatter: (t: Time) => {
          if (typeof t === 'number') return formatBarTime(t, timezoneRef.current, timeframe);
          return String(t);
        },
      },
    });

    chartRef.current = chart;
    hasInitialFitRef.current = false;
    prevBarCountRef.current = 0;
    prevLastTimeRef.current = 0;
    prevBarsRef.current = [];
    pinnedToLiveRef.current = true;

    const priceFormat = {
      type: 'price' as const,
      precision,
      minMove,
    };

    let mainSeries: ISeriesApi<SeriesType>;
    if (chartStyle === 'line') {
      mainSeries = chart.addSeries(LineSeries, {
        color: '#2962FF',
        lineWidth: 2,
        priceFormat,
      });
    } else if (chartStyle === 'area') {
      mainSeries = chart.addSeries(AreaSeries, {
        lineColor: '#2962FF',
        topColor: 'rgba(41, 98, 255, 0.25)',
        bottomColor: 'rgba(41, 98, 255, 0.02)',
        lineWidth: 2,
        priceFormat,
      });
    } else if (chartStyle === 'baseline') {
      const refVal = barsRef.current[Math.max(0, barsRef.current.length - 60)]?.close ?? barsRef.current[0]?.close ?? 1;
      mainSeries = chart.addSeries(BaselineSeries, {
        baseValue: { type: 'price', price: refVal },
        topLineColor: appearance.upColor,
        topFillColor1: 'rgba(8, 153, 129, 0.28)',
        topFillColor2: 'rgba(8, 153, 129, 0.02)',
        bottomLineColor: appearance.downColor,
        bottomFillColor1: 'rgba(242, 54, 69, 0.02)',
        bottomFillColor2: 'rgba(242, 54, 69, 0.28)',
        lineWidth: 2,
        priceFormat,
      });
    } else if (chartStyle === 'bars') {
      mainSeries = chart.addSeries(BarSeries, {
        upColor: appearance.upColor,
        downColor: appearance.downColor,
        openVisible: true,
        thinBars: false,
        priceFormat,
      });
    } else {
      const isHollow = chartStyle === 'hollow_candles';
      mainSeries = chart.addSeries(CandlestickSeries, {
        upColor: isHollow ? 'transparent' : appearance.upColor,
        downColor: appearance.downColor,
        borderVisible: appearance.borderVisible !== false,
        borderUpColor: appearance.borderUpColor || appearance.upColor,
        borderDownColor: appearance.borderDownColor || appearance.downColor,
        wickVisible: appearance.wickVisible !== false,
        wickUpColor: appearance.wickUpColor || appearance.upColor,
        wickDownColor: appearance.wickDownColor || appearance.downColor,
        priceFormat,
      });
    }
    mainSeriesRef.current = mainSeries;

    if (appearance.showVolume) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: '',
        priceLineVisible: false,
        lastValueVisible: false,
      });
      volSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.84, bottom: 0 },
      });
      volumeSeriesRef.current = volSeries;
    } else {
      volumeSeriesRef.current = null;
    }

    markersPluginRef.current = createSeriesMarkers(mainSeries, []);

    // Attach Lightweight Charts v5 ISeriesPrimitive for zero-drift X/Y sync (including vertical price-scale drag!) + native axis badges
    const axisPrimitive = new DrawingAxisSyncPrimitive({
      getPriceAxisBadges: () => axisBadgesGetterRef.current.price(),
      getTimeAxisBadges: () => axisBadgesGetterRef.current.time(),
      onViewportChanged: scheduleOverlaySync,
    });
    mainSeries.attachPrimitive(axisPrimitive);
    axisPrimitiveRef.current = axisPrimitive;

    setChartInstanceVersion((v) => v + 1);

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        if (lastHoveredBarTimeRef.current !== null) {
          lastHoveredBarTimeRef.current = null;
          setHoveredBar(null);
        }
        return;
      }
      const t = Number(param.time);
      if (t !== lastHoveredBarTimeRef.current) {
        lastHoveredBarTimeRef.current = t;
        const arr = barsRef.current;
        let lo = 0;
        let hi = arr.length - 1;
        let found: OHLCVBar | null = null;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const mt = arr[mid].time;
          if (mt === t) {
            found = arr[mid];
            break;
          }
          if (mt < t) lo = mid + 1;
          else hi = mid - 1;
        }
        setHoveredBar(found);
      }
      if (replaySelectingRef.current && param.point) {
        setHoverPoint({ x: param.point.x, y: param.point.y });
      }
    });

    const bumpDrawings = (range?: { from: number; to: number } | null) => {
      if (!programmaticRangeRef.current && range && Number.isFinite(range.to)) {
        const len = barsRef.current.length;
        if (len > 0) {
          pinnedToLiveRef.current = range.to >= len - 10;
          // TradingView-style infinite scroll left: auto-backfill earlier history near left edge
          if (
            range.from < 35 &&
            hasMoreHistoryRef.current &&
            !loadingMoreRef.current &&
            onLoadMoreHistoryRef.current
          ) {
            const earliest = barsRef.current[0].time;
            const now = Date.now();
            if (
              loadMoreThrottleRef.current.earliest !== earliest ||
              now - loadMoreThrottleRef.current.at > 4000
            ) {
              loadMoreThrottleRef.current = { earliest, at: now };
              onLoadMoreHistoryRef.current(earliest);
            }
          }
        }
      }
      scheduleOverlaySync();
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(bumpDrawings);

    const ro = new ResizeObserver(() => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
        bumpDrawings();
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      if (bumpRafRef.current !== null) {
        window.cancelAnimationFrame(bumpRafRef.current);
        bumpRafRef.current = null;
      }
      if (axisPrimitiveRef.current && mainSeriesRef.current) {
        try {
          mainSeriesRef.current.detachPrimitive(axisPrimitiveRef.current);
        } catch {
          // ignore if already detached
        }
        axisPrimitiveRef.current = null;
      }
      overlaySeriesRef.current = [];
      overlaySeriesMapRef.current.clear();
      overlayStructureKeyRef.current = '';
      priceLinesRef.current = [];
      markersPluginRef.current = null;
      volumeSeriesRef.current = null;
      hasRealVolumeRef.current = false;
      mainSeriesRef.current = null;
      chart.remove();
      chartRef.current = null;
    };
  }, [
    symbol,
    timeframe,
    chartStyle,
    darkMode,
    chartMode,
    appearance.showVolume,
    precision,
    minMove,
    scheduleOverlaySync,
  ]);

  // 1a. LIVE TIMEZONE FORMATTER UPDATES (never recreates chart or shifts scroll when IP detection finishes)
  useEffect(() => {
    const chart = chartRef.current;
    if (chartMode !== 'strategy' || !chart) return;
    chart.applyOptions({
      timeScale: {
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) => {
          if (typeof time === 'number') return formatAxisTick(time, tickMarkType, timezone, timeframe);
          return String(time);
        },
      },
      localization: {
        timeFormatter: (t: Time) => {
          if (typeof t === 'number') return formatBarTime(t, timezone, timeframe);
          return String(t);
        },
      },
    });
    scheduleOverlaySync();
  }, [chartMode, timezone, timeframe, scheduleOverlaySync]);

  // 1b. LIVE CANVAS, BACKGROUND GRADIENT, GRID, CROSSHAIR, SCALES & CANDLESTICK UPDATES (never tears down chart or resets zoom)
  useEffect(() => {
    const chart = chartRef.current;
    const mainSeries = mainSeriesRef.current;
    if (chartMode !== 'strategy' || !chart) return;
    const defaultBg = darkMode ? '#131722' : '#FFFFFF';
    const showVert = appearance.showVertGrid ?? appearance.showGrid;
    const showHorz = appearance.showHorzGrid ?? appearance.showGrid;
    const defaultGridColor = darkMode ? 'rgba(42, 46, 57, 0.48)' : 'rgba(42, 46, 57, 0.08)';
    const gridStyleNum = appearance.gridStyle === 'dashed' ? 2 : appearance.gridStyle === 'dotted' ? 1 : 0;
    const crosshairStyleNum =
      appearance.crosshairStyle === 'solid' ? 0 : appearance.crosshairStyle === 'dotted' ? 1 : 2;
    const crosshairCol = appearance.crosshairColor || (darkMode ? '#758696' : '#9598A1');
    const border = appearance.scaleBorderColor || (darkMode ? '#2A2E39' : '#EBEBEB');
    const textCol = appearance.scaleTextColor || (darkMode ? '#B2B5BE' : '#131722');

    chart.applyOptions({
      layout: {
        background:
          appearance.backgroundType === 'gradient'
            ? {
                type: ColorType.VerticalGradient,
                topColor: appearance.backgroundTopColor || defaultBg,
                bottomColor: appearance.backgroundBottomColor || (darkMode ? '#1E222D' : '#F3F4F6'),
              }
            : {
                type: ColorType.Solid,
                color: appearance.backgroundColor || defaultBg,
              },
        textColor: textCol,
      },
      grid: {
        vertLines: {
          visible: showVert,
          color: showVert ? (appearance.vertGridColor || defaultGridColor) : 'transparent',
          style: gridStyleNum,
        },
        horzLines: {
          visible: showHorz,
          color: showHorz ? (appearance.horzGridColor || defaultGridColor) : 'transparent',
          style: gridStyleNum,
        },
      },
      crosshair: {
        vertLine: {
          color: crosshairCol,
          style: crosshairStyleNum,
        },
        horzLine: {
          color: crosshairCol,
          style: crosshairStyleNum,
        },
      },
      rightPriceScale: { borderColor: border },
      timeScale: { borderColor: border },
    });

    if (mainSeries) {
      if (chartStyle === 'candles' || chartStyle === 'hollow_candles' || chartStyle === 'heikin_ashi') {
        const isHollow = chartStyle === 'hollow_candles';
        mainSeries.applyOptions({
          upColor: isHollow ? 'transparent' : appearance.upColor,
          downColor: appearance.downColor,
          borderVisible: appearance.borderVisible !== false,
          borderUpColor: appearance.borderUpColor || appearance.upColor,
          borderDownColor: appearance.borderDownColor || appearance.downColor,
          wickVisible: appearance.wickVisible !== false,
          wickUpColor: appearance.wickUpColor || appearance.upColor,
          wickDownColor: appearance.wickDownColor || appearance.downColor,
        });
      } else if (chartStyle === 'bars') {
        mainSeries.applyOptions({
          upColor: appearance.upColor,
          downColor: appearance.downColor,
        });
      } else if (chartStyle === 'baseline') {
        mainSeries.applyOptions({
          topLineColor: appearance.upColor,
          bottomLineColor: appearance.downColor,
        });
      }
    }
  }, [
    chartMode,
    chartStyle,
    darkMode,
    appearance.upColor,
    appearance.downColor,
    appearance.borderUpColor,
    appearance.borderDownColor,
    appearance.borderVisible,
    appearance.wickUpColor,
    appearance.wickDownColor,
    appearance.wickVisible,
    appearance.backgroundType,
    appearance.backgroundColor,
    appearance.backgroundTopColor,
    appearance.backgroundBottomColor,
    appearance.showGrid,
    appearance.showVertGrid,
    appearance.showHorzGrid,
    appearance.vertGridColor,
    appearance.horzGridColor,
    appearance.gridStyle,
    appearance.crosshairColor,
    appearance.crosshairStyle,
    appearance.scaleTextColor,
    appearance.scaleBorderColor,
  ]);

  // 2. DATA UPDATE LIFECYCLE
  useEffect(() => {
    const mainSeries = mainSeriesRef.current;
    const chart = chartRef.current;
    if (chartMode !== 'strategy' || !mainSeries || !chart) return;

    if (bars.length === 0) {
      mainSeries.setData([]);
      volumeSeriesRef.current?.setData([]);
      hasRealVolumeRef.current = false;
      prevBarCountRef.current = 0;
      prevLastTimeRef.current = 0;
      prevBarsRef.current = [];
      return;
    }

    barsRef.current = bars;

    const toPoint = (b: OHLCVBar) =>
      chartStyle === 'line' || chartStyle === 'area' || chartStyle === 'baseline'
        ? { time: b.time as UTCTimestamp, value: b.close }
        : {
            time: b.time as UTCTimestamp,
            open: b.open,
            high: b.high,
            low: b.low,
            close: b.close,
          };

    const volUpBase = appearance.volumeUpColor || appearance.upColor || '#089981';
    const volDownBase = appearance.volumeDownColor || appearance.downColor || '#F23645';
    const hexToVolRgba = (hex: string, fallback: string) => {
      const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
      if (!m) return fallback;
      const n = parseInt(m[1], 16);
      return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.28)`;
    };
    const volUpRgba = hexToVolRgba(volUpBase, 'rgba(8, 153, 129, 0.24)');
    const volDownRgba = hexToVolRgba(volDownBase, 'rgba(242, 54, 69, 0.24)');
    const toVol = (b: OHLCVBar) => ({
      time: b.time as UTCTimestamp,
      value: b.volume,
      color: b.close >= b.open ? volUpRgba : volDownRgba,
    });

    const setLogicalRangeSafe = (from: number, to: number, pinToLive?: boolean) => {
      programmaticRangeRef.current = true;
      try {
        chart.timeScale().setVisibleLogicalRange({ from, to });
        if (pinToLive !== undefined) pinnedToLiveRef.current = pinToLive;
      } catch {
        // ignore transient timeScale state
      } finally {
        programmaticRangeRef.current = false;
      }
    };

    const seriesBars = chartStyle === 'heikin_ashi' ? computeHeikinAshi(bars) : bars;
    const last = seriesBars[seriesBars.length - 1];
    const prevCount = prevBarCountRef.current;
    const prevLastTime = prevLastTimeRef.current;
    const prevBars = prevBarsRef.current;
    const replayJustStarted = replayActive && !wasReplayActiveRef.current;
    const replayJustEnded = !replayActive && wasReplayActiveRef.current;
    const isRewind = prevCount > 0 && bars.length < prevCount;
    wasReplayActiveRef.current = replayActive;

    if (prevCount > 0 && bars.length === prevCount && last.time === prevLastTime) {
      const rawLast = bars[bars.length - 1];
      mainSeries.update(toPoint(last));
      if (rawLast.volume > 0) hasRealVolumeRef.current = true;
      if (hasRealVolumeRef.current) {
        volumeSeriesRef.current?.update(toVol(rawLast));
      }
      if (replayJustStarted) {
        setLogicalRangeSafe(Math.max(0, bars.length - 68), bars.length + 14, false);
      } else if (replayJustEnded) {
        setLogicalRangeSafe(Math.max(0, bars.length - 85), bars.length + 6, true);
      }
    } else if (
      prevCount > 0 &&
      bars.length === prevCount + 1 &&
      bars[bars.length - 2]?.time === prevLastTime
    ) {
      const rawLast = bars[bars.length - 1];
      mainSeries.update(toPoint(last));
      if (rawLast.volume > 0) hasRealVolumeRef.current = true;
      if (hasRealVolumeRef.current) {
        volumeSeriesRef.current?.update(toVol(rawLast));
      }
      if (replayActive) {
        try {
          const vr = chart.timeScale().getVisibleLogicalRange();
          if (vr) {
            const span = Math.max(36, vr.to - vr.from);
            if (bars.length + 4 > vr.to || bars.length - 1 < vr.from) {
              setLogicalRangeSafe(
                Math.max(0, bars.length - Math.max(42, span - 14)),
                bars.length + 14,
                false,
              );
            }
          }
        } catch {
          // ignore transient timeScale state
        }
      }
    } else {
      // Detect seamless earlier-history prepend (infinite scroll left!) so viewport stays rock-steady
      const isHistoricalPrepend =
        prevCount > 0 &&
        bars.length > prevCount &&
        prevBars.length > 0 &&
        bars[0].time < prevBars[0].time &&
        bars[bars.length - 1].time >= prevLastTime;
      const prependedCount = isHistoricalPrepend ? bars.length - prevCount : 0;
      let prePrependLogicalRange: { from: number; to: number } | null = null;
      if (isHistoricalPrepend) {
        try {
          const vr = chart.timeScale().getVisibleLogicalRange();
          if (vr && Number.isFinite(vr.from) && Number.isFinite(vr.to)) {
            prePrependLogicalRange = { from: vr.from, to: vr.to };
          }
        } catch {
          prePrependLogicalRange = null;
        }
      }

      // Save viewport by TIMESTAMP + span (never stale logical index from bar 0!)
      let savedSpan = 85;
      let savedTimeRange: { from: number; to: number } | null = null;
      const barCountSwitchedDrastically =
        prevCount > 0 && !isHistoricalPrepend && Math.abs(bars.length - prevCount) > Math.max(25, prevCount * 0.15);

      if (hasInitialFitRef.current && !isHistoricalPrepend && !replayJustStarted && !replayJustEnded && !replayActive) {
        try {
          const vr = chart.timeScale().getVisibleLogicalRange();
          if (vr && Number.isFinite(vr.from) && Number.isFinite(vr.to)) {
            savedSpan = Math.max(20, Math.min(400, Math.round(vr.to - vr.from)));
            if (!pinnedToLiveRef.current && prevBars.length > 0) {
              const fromIdx = Math.max(0, Math.min(prevBars.length - 1, Math.floor(vr.from)));
              const toIdx = Math.max(fromIdx, Math.min(prevBars.length - 1, Math.ceil(vr.to)));
              const fromTime = prevBars[fromIdx]?.time;
              const toTime = prevBars[toIdx]?.time;
              if (Number.isFinite(fromTime) && Number.isFinite(toTime) && toTime > fromTime) {
                savedTimeRange = { from: fromTime, to: toTime };
              }
            }
          }
        } catch {
          savedTimeRange = null;
        }
      }

      programmaticRangeRef.current = true;
      const hasRealVolume = bars.some((b) => b.volume > 0);
      hasRealVolumeRef.current = hasRealVolume;
      try {
        mainSeries.setData(seriesBars.map(toPoint));
        volumeSeriesRef.current?.setData(hasRealVolume ? bars.map(toVol) : []);
      } finally {
        programmaticRangeRef.current = false;
      }

      if (isHistoricalPrepend && prePrependLogicalRange) {
        setLogicalRangeSafe(
          prePrependLogicalRange.from + prependedCount,
          prePrependLogicalRange.to + prependedCount,
          false,
        );
      } else if (
        !hasInitialFitRef.current ||
        replayJustStarted ||
        replayJustEnded ||
        (replayActive && isRewind)
      ) {
        hasInitialFitRef.current = true;
        if (bars.length > 90 || replayActive) {
          setLogicalRangeSafe(
            Math.max(0, bars.length - (replayActive ? 68 : 85)),
            bars.length + (replayActive ? 14 : 6),
            !replayActive,
          );
        } else {
          programmaticRangeRef.current = true;
          try {
            chart.timeScale().fitContent();
            pinnedToLiveRef.current = true;
          } finally {
            programmaticRangeRef.current = false;
          }
        }
      } else if (replayActive) {
        try {
          const vr = chart.timeScale().getVisibleLogicalRange();
          if (vr && (bars.length + 4 > vr.to || bars.length - 1 < vr.from)) {
            const span = Math.max(36, vr.to - vr.from);
            setLogicalRangeSafe(
              Math.max(0, bars.length - Math.max(42, span - 14)),
              bars.length + 14,
              false,
            );
          }
        } catch {
          // ignore transient timeScale state
        }
      } else if (pinnedToLiveRef.current || barCountSwitchedDrastically && !savedTimeRange) {
        // Always stay anchored to the current live market price right edge
        setLogicalRangeSafe(
          Math.max(0, bars.length - Math.max(30, savedSpan - 6)),
          bars.length + 6,
          true,
        );
      } else if (savedTimeRange && savedTimeRange.to >= bars[0].time && savedTimeRange.from <= last.time) {
        // User intentionally scrolled back in history: preserve exact timestamps across feed refreshes
        programmaticRangeRef.current = true;
        try {
          const clampedFrom = Math.max(bars[0].time, savedTimeRange.from);
          const clampedTo = Math.min(last.time, Math.max(clampedFrom + 1, savedTimeRange.to));
          if (clampedTo > clampedFrom) {
            chart.timeScale().setVisibleRange({
              from: clampedFrom as UTCTimestamp,
              to: clampedTo as UTCTimestamp,
            });
          }
        } catch {
          setLogicalRangeSafe(
            Math.max(0, bars.length - Math.max(30, savedSpan - 6)),
            bars.length + 6,
            true,
          );
        } finally {
          programmaticRangeRef.current = false;
        }
      } else {
        setLogicalRangeSafe(
          Math.max(0, bars.length - Math.max(30, savedSpan - 6)),
          bars.length + 6,
          true,
        );
      }
    }

    prevBarCountRef.current = bars.length;
    prevLastTimeRef.current = last.time;
    prevBarsRef.current = bars;
    setRenderTick((t) => t + 1);
    scheduleOverlaySync();
  }, [bars, chartStyle, chartMode, replayActive, chartInstanceVersion, scheduleOverlaySync]);

  // Reactively toggle Percentage / Logarithmic / Linear / Inverted price scale without recreating the chart
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      chart.priceScale('right').applyOptions({
        invertScale: Boolean(appearance.invertScale),
        mode: percentScale
          ? PriceScaleMode.Percentage
          : appearance.logScale
            ? PriceScaleMode.Logarithmic
            : PriceScaleMode.Normal,
      });
    } catch {
      // ignore transient priceScale state
    }
  }, [appearance.logScale, appearance.invertScale, percentScale, chartStyle, chartMode]);

  // Compute all 80 free TradingView indicators locally on exact visible bars (0-latency, supports replay & deep history)
  const liveCustomStudies = useMemo(() => {
    if (activeIndicators.length > 0 && bars.length > 0) {
      return computeAllCustomStudies(bars, activeIndicators, timeframe);
    }
    return customStudies;
  }, [bars, activeIndicators, customStudies, timeframe]);

  const subPaneStudies = useMemo(
    () => liveCustomStudies.filter((s) => !s.overlay),
    [liveCustomStudies],
  );

  // 3. OVERLAYS & CUSTOM STUDIES (Native Multi-Pane Support for All 75 TradingView Indicators)
  useEffect(() => {
    const chart = chartRef.current;
    if (chartMode !== 'strategy' || !chart) return;

    const execInds = activeStrategy?.compilerSpec?.executable_logic?.indicators;
    const plottableStudies = liveCustomStudies.filter(
      (study) => !(study.overlay && study.boxes && study.boxes.length > 0) && Boolean(study.plots?.length),
    );

    // Fast no-op when there are no strategy overlays or custom indicators mounted
    if (!activeStrategy && plottableStudies.length === 0 && overlaySeriesRef.current.length === 0) {
      return;
    }

    // Build deterministic structure signature so live price ticks update series IN-PLACE
    // without tearing down & recreating oscillator sub-panes every second.
    const stratSig = activeStrategy?.compilerSpec?.executable_logic
      ? `exec:${activeStrategy.id}:${(execInds || []).map((ind, idx) => `${idx}:${ind.type}:${ind.period}:${ind.color_hex || ''}`).join(',')}`
      : overlays && activeStrategy
        ? `ov:${activeStrategy.id}:${strategyUsesEma ? 'ema' : 'noema'}:${overlays.bbUpper && overlays.bbLower ? 'bb' : 'nobb'}`
        : 'nostrat';
    const studiesSig = plottableStudies
      .map(
        (s) =>
          `${s.id}:${s.overlay ? 'ov' : 'sub'}:${s.plots.map((p) => `${p.id}:${p.kind}:${p.color}:${p.lineWidth ?? ''}:${p.lineStyle ?? ''}`).join(',')}`,
      )
      .join('|');
    const nextStructureKey = `${chartInstanceVersion}|${symbol}|${timeframe}|${darkMode}|${stratSig}|${studiesSig}`;

    const formatPlotData = (data: Array<{ time: number; value: number; color?: string }>) =>
      data.map((p) =>
        p.color
          ? { time: p.time as UTCTimestamp, value: p.value, color: p.color }
          : { time: p.time as UTCTimestamp, value: p.value },
      );

    // Fast in-place data update when structure hasn't changed (e.g. live tick updates)
    if (
      nextStructureKey === overlayStructureKeyRef.current &&
      overlaySeriesMapRef.current.size > 0
    ) {
      const seriesMap = overlaySeriesMapRef.current;
      let allMatched = true;
      const updateKeyed = (
        key: string,
        data: Array<{ time: number; value: number; color?: string }>,
      ) => {
        const s = seriesMap.get(key);
        if (!s) {
          if (data.length > 0) allMatched = false;
          return;
        }
        try {
          s.setData(formatPlotData(data));
        } catch {
          allMatched = false;
        }
      };

      if (activeStrategy?.compilerSpec?.executable_logic) {
        (execInds || []).forEach((ind, idx) => {
          if (ind.type === 'ema') updateKeyed(`exec:${idx}:ema`, calcClientEma(bars, ind.period));
          else if (ind.type === 'sma') updateKeyed(`exec:${idx}:sma`, calcClientSma(bars, ind.period));
          else if (ind.type === 'vwap') updateKeyed(`exec:${idx}:vwap`, calcClientVwap(bars));
          else if (ind.type === 'bb') {
            const bb = calcClientBb(bars, ind.period, 2);
            updateKeyed(`exec:${idx}:bb:mid`, bb.mid);
            updateKeyed(`exec:${idx}:bb:up`, bb.upper);
            updateKeyed(`exec:${idx}:bb:lo`, bb.lower);
          } else if (ind.type === 'supertrend') {
            const st = calcClientSupertrend(bars, ind.period || 10, 3);
            updateKeyed(`exec:${idx}:st:bull`, st.bull);
            updateKeyed(`exec:${idx}:st:bear`, st.bear);
          }
        });
      } else if (overlays && activeStrategy) {
        if (strategyUsesEma && overlays.fastEma.length > 0) updateKeyed('ov:fastEma', overlays.fastEma);
        if (strategyUsesEma && overlays.slowEma.length > 0) updateKeyed('ov:slowEma', overlays.slowEma);
        if (overlays.bbUpper && overlays.bbLower) {
          updateKeyed('ov:bbUpper', overlays.bbUpper);
          updateKeyed('ov:bbLower', overlays.bbLower);
        }
      }

      for (const study of plottableStudies) {
        study.plots.forEach((plot, plotIdx) => {
          if (!plot.data || plot.data.length === 0) return;
          updateKeyed(`study:${study.id}:${plot.id}:${plotIdx}`, plot.data);
        });
      }

      if (allMatched) {
        scheduleOverlaySync();
        return;
      }
    }

    for (const s of overlaySeriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {
        // already disposed
      }
    }
    overlaySeriesRef.current = [];
    overlaySeriesMapRef.current.clear();

    // Cleanly remove any previously created oscillator sub-panes (keep pane 0 intact)
    try {
      while (chart.panes().length > 1) {
        chart.removePane(chart.panes().length - 1);
      }
    } catch {
      // ignore if chart already tearing down
    }

    const addLine = (
      key: string,
      data: Array<{ time: number; value: number; color?: string }>,
      color: string,
      lineWidth: 1 | 2 | 3,
      lineStyle = 0,
      paneIndex = 0,
      extra?: {
        lastValueVisible?: boolean;
        lineType?: LineType;
        lineVisible?: boolean;
        pointMarkersVisible?: boolean;
        pointMarkersRadius?: number;
      },
    ) => {
      if (data.length === 0) return null;
      const line = chart.addSeries(
        LineSeries,
        {
          color,
          lineWidth,
          lineStyle,
          lineType: extra?.lineType ?? LineType.Simple,
          lineVisible: extra?.lineVisible ?? true,
          pointMarkersVisible: extra?.pointMarkersVisible ?? false,
          pointMarkersRadius: extra?.pointMarkersRadius,
          priceLineVisible: false,
          lastValueVisible: extra?.lastValueVisible ?? false,
        },
        paneIndex,
      );
      line.setData(formatPlotData(data));
      overlaySeriesRef.current.push(line);
      overlaySeriesMapRef.current.set(key, line);
      return line;
    };

    if (activeStrategy?.compilerSpec?.executable_logic) {
      // Deduplicate against managed `strat-ind-*` studies so hiding/recoloring in legend/settings controls the real plot
      const managedStratKeys = new Set(
        activeIndicators
          .filter((i) => i.id.startsWith('strat-ind-'))
          .map((i) => `${i.type}:${i.period ?? 0}`),
      );
      (execInds || []).forEach((ind, idx) => {
        if (managedStratKeys.has(`${ind.type}:${ind.period || 0}`)) return;
        const col =
          ind.color_hex && /^#[0-9a-f]{3,8}$/i.test(ind.color_hex.trim())
            ? ind.color_hex.trim()
            : ind.type === 'sma'
              ? '#F59E0B'
              : ind.type === 'vwap'
                ? '#7C3AED'
                : ind.type === 'supertrend'
                  ? '#089981'
                  : '#2962FF';
        if (ind.type === 'ema') {
          addLine(`exec:${idx}:ema`, calcClientEma(bars, ind.period), col, 2);
        } else if (ind.type === 'sma') {
          addLine(`exec:${idx}:sma`, calcClientSma(bars, ind.period), col, 2);
        } else if (ind.type === 'vwap') {
          addLine(`exec:${idx}:vwap`, calcClientVwap(bars), col, 2);
        } else if (ind.type === 'bb') {
          const bb = calcClientBb(bars, ind.period, 2);
          addLine(`exec:${idx}:bb:mid`, bb.mid, '#787B86', 1, 2);
          addLine(`exec:${idx}:bb:up`, bb.upper, col, 1, 2);
          addLine(`exec:${idx}:bb:lo`, bb.lower, col, 1, 2);
        } else if (ind.type === 'supertrend') {
          const st = calcClientSupertrend(bars, ind.period || 10, 3);
          addLine(`exec:${idx}:st:bull`, st.bull, '#089981', 2);
          addLine(`exec:${idx}:st:bear`, st.bear, '#F23645', 2);
        }
      });
    } else if (overlays && activeStrategy) {
      if (strategyUsesEma && overlays.fastEma.length > 0) {
        addLine('ov:fastEma', overlays.fastEma, '#2962FF', 2);
      }
      if (strategyUsesEma && overlays.slowEma.length > 0) {
        addLine('ov:slowEma', overlays.slowEma, '#F59E0B', 2);
      }
      if (overlays.bbUpper && overlays.bbLower) {
        addLine('ov:bbUpper', overlays.bbUpper, 'rgba(120, 123, 134, 0.55)', 1, 2);
        addLine('ov:bbLower', overlays.bbLower, 'rgba(120, 123, 134, 0.55)', 1, 2);
      }
    }

    // Render all user-added free TradingView indicators (Price Overlays on Pane 0 + Oscillators in dedicated Sub-Panes)
    let subPaneCount = 0;
    for (const study of plottableStudies) {
      let targetPaneIndex = 0;
      if (!study.overlay) {
        try {
          const newPane = chart.addPane();
          targetPaneIndex = newPane.paneIndex();
          newPane.setStretchFactor(1);
          subPaneCount++;
        } catch {
          continue;
        }
      }

      let primarySeriesForRefLines: ISeriesApi<SeriesType> | null = null;

      study.plots.forEach((plot, plotIdx) => {
        if (!plot.data || plot.data.length === 0) return;
        const isLastValVisible = !study.overlay && plotIdx === 0;
        const plotKey = `study:${study.id}:${plot.id}:${plotIdx}`;
        let created: ISeriesApi<SeriesType> | null = null;

        if (plot.kind === 'histogram') {
          const hist = chart.addSeries(
            HistogramSeries,
            {
              color: plot.color,
              priceLineVisible: false,
              lastValueVisible: isLastValVisible,
            },
            targetPaneIndex,
          );
          hist.setData(formatPlotData(plot.data));
          overlaySeriesRef.current.push(hist);
          overlaySeriesMapRef.current.set(plotKey, hist);
          created = hist;
        } else if (plot.kind === 'dots') {
          created = addLine(plotKey, plot.data, plot.color, 1, 0, targetPaneIndex, {
            lastValueVisible: false,
            lineVisible: false,
            pointMarkersVisible: true,
            pointMarkersRadius: plot.pointRadius ?? 2.5,
          });
        } else if (plot.kind === 'step') {
          created = addLine(
            plotKey,
            plot.data,
            plot.color,
            plot.lineWidth ?? 1,
            plot.lineStyle ?? 0,
            targetPaneIndex,
            {
              lastValueVisible: isLastValVisible,
              lineType: LineType.WithSteps,
            },
          );
        } else {
          created = addLine(
            plotKey,
            plot.data,
            plot.color,
            plot.lineWidth ?? 2,
            plot.lineStyle ?? 0,
            targetPaneIndex,
            {
              lastValueVisible: isLastValVisible,
            },
          );
        }

        if (!primarySeriesForRefLines && created) {
          primarySeriesForRefLines = created;
        }
      });

      if (!study.overlay && primarySeriesForRefLines && study.refLines) {
        for (const rl of study.refLines) {
          try {
            primarySeriesForRefLines.createPriceLine({
              price: rl.value,
              color: rl.color,
              lineWidth: 1,
              lineStyle: rl.lineStyle ?? 2,
              axisLabelVisible: Boolean(rl.label),
              title: '',
            });
          } catch {
            // ignore transient priceLine error
          }
        }
      }
    }

    overlayStructureKeyRef.current = nextStructureKey;

    // Keep Pane 0 spacious when oscillator sub-panes are active
    try {
      const panes = chart.panes();
      if (panes[0]) {
        panes[0].setStretchFactor(subPaneCount > 0 ? Math.max(2.4, 3.6 - subPaneCount * 0.25) : 1);
      }
    } catch {
      // ignore
    }
    scheduleOverlaySync();
  }, [
    chartMode,
    bars,
    overlays,
    activeStrategy,
    strategyUsesEma,
    liveCustomStudies,
    symbol,
    timeframe,
    chartStyle,
    darkMode,
    chartInstanceVersion,
    scheduleOverlaySync,
  ]);

  // 4. CLEAN MARKERS & TRADE PRICE LINES
  useEffect(() => {
    const mainSeries = mainSeriesRef.current;
    if (chartMode !== 'strategy' || !mainSeries) return;

    for (const pl of priceLinesRef.current) {
      try {
        mainSeries.removePriceLine(pl);
      } catch {
        // already removed
      }
    }
    priceLinesRef.current = [];

    const markers: SeriesMarker<Time>[] = [];
    // Session openings/closings are rendered cleanly as crisp vertical lines & thin bottom timeline rails (never dot markers colliding with candles).

    // Distinct, strategy-driven Price Action levels & structural shifts
    if (isPriceActionMode) {
      const vs = activeStrategy?.compilerSpec?.visual_style;
      const showLevels = activeStrategy?.visualSpec?.showKeyLevels ?? true;
      const resStyle = getVisualStyleOverride(vs, ['key res', 'resistance'], '#DC2626', 'KEY RES');
      const supStyle = getVisualStyleOverride(vs, ['key sup', 'support'], '#059669', 'KEY SUP');
      const supplyStyle = getVisualStyleOverride(vs, ['supply', 'bearish ob', 'order block'], '#DC2626', 'SUPPLY');
      const demandStyle = getVisualStyleOverride(vs, ['demand', 'bullish ob', 'order block'], '#059669', 'DEMAND');
      const eqhStyle = getVisualStyleOverride(vs, ['eqh', 'equal high', 'bsl'], '#DB2777', 'EQH LIQ');
      const eqlStyle = getVisualStyleOverride(vs, ['eql', 'equal low', 'ssl'], '#DB2777', 'EQL LIQ');

      if (showLevels && priceActionAnalysis.keyHigh !== null) {
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: priceActionAnalysis.keyHigh,
            color: resStyle.color,
            lineWidth: 1,
            lineStyle: 0,
            axisLabelVisible: true,
            title: resStyle.label,
          }),
        );
      }
      if (showLevels && priceActionAnalysis.keyLow !== null) {
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: priceActionAnalysis.keyLow,
            color: supStyle.color,
            lineWidth: 1,
            lineStyle: 0,
            axisLabelVisible: true,
            title: supStyle.label,
          }),
        );
      }
      // Show capped, non-overlapping price-axis tags for active Supply/Demand and unswept EQH/EQL pools only
      const usedAxisPrices: number[] = [];
      if (priceActionAnalysis.keyHigh !== null) usedAxisPrices.push(priceActionAnalysis.keyHigh);
      if (priceActionAnalysis.keyLow !== null) usedAxisPrices.push(priceActionAnalysis.keyLow);
      const canAddAxisPrice = (p: number) =>
        usedAxisPrices.every((existing) => Math.abs(existing - p) / Math.max(1e-6, Math.abs(p)) > 0.0012);

      let supplyLineCount = 0;
      let demandLineCount = 0;
      for (const z of priceActionAnalysis.zones) {
        if (z.isHistorical) continue;
        if (z.kind === 'supply' && supplyLineCount < 1 && canAddAxisPrice(z.topPrice)) {
          supplyLineCount++;
          usedAxisPrices.push(z.topPrice);
          priceLinesRef.current.push(
            mainSeries.createPriceLine({
              price: z.topPrice,
              color: z.isHtf ? '#9F1239' : supplyStyle.color,
              lineWidth: 1,
              lineStyle: 0,
              axisLabelVisible: true,
              title: z.isHtf ? 'D1 SUP' : supplyStyle.label,
            }),
          );
        } else if (z.kind === 'demand' && demandLineCount < 1 && canAddAxisPrice(z.bottomPrice)) {
          demandLineCount++;
          usedAxisPrices.push(z.bottomPrice);
          priceLinesRef.current.push(
            mainSeries.createPriceLine({
              price: z.bottomPrice,
              color: z.isHtf ? '#065F46' : demandStyle.color,
              lineWidth: 1,
              lineStyle: 0,
              axisLabelVisible: true,
              title: z.isHtf ? 'D1 DEM' : demandStyle.label,
            }),
          );
        }
      }

      for (const liq of priceActionAnalysis.liquidityLines.filter((l) => !l.swept).slice(0, 2)) {
        if (!canAddAxisPrice(liq.price)) continue;
        usedAxisPrices.push(liq.price);
        const liqStyle = liq.kind === 'eqh' ? eqhStyle : eqlStyle;
        priceLinesRef.current.push(
          mainSeries.createPriceLine({
            price: liq.price,
            color: liqStyle.color,
            lineWidth: 1,
            lineStyle: 0,
            axisLabelVisible: true,
            title: liqStyle.label,
          }),
        );
      }

      const bosBullStyle = getVisualStyleOverride(vs, ['bos'], '#059669', 'BOS');
      const bosBearStyle = getVisualStyleOverride(vs, ['bos'], '#DC2626', 'BOS');
      const chochStyle = getVisualStyleOverride(vs, ['choch', 'change of character'], '#7C3AED', 'CHOCH');
      const mssStyle = getVisualStyleOverride(vs, ['mss', 'market structure shift'], '#0D9488', 'MSS');
      const sweepStyle = getVisualStyleOverride(vs, ['sweep', 'liquidity sweep'], '#D97706', 'SWEEP');

      for (const ev of priceActionAnalysis.events) {
        let color = ev.side === 'bull' ? bosBullStyle.color : bosBearStyle.color;
        let text: string = ev.label;
        let shape: SeriesMarker<Time>['shape'] = ev.side === 'bull' ? 'arrowUp' : 'arrowDown';
        if (ev.label === 'BOS') {
          text = ev.side === 'bull' ? bosBullStyle.label : bosBearStyle.label;
        } else if (ev.label === 'CHOCH') {
          color = chochStyle.color;
          text = chochStyle.label;
          shape = ev.side === 'bull' ? 'arrowUp' : 'arrowDown';
        } else if (ev.label === 'MSS') {
          color = mssStyle.color;
          text = mssStyle.label;
          shape = ev.side === 'bull' ? 'arrowUp' : 'arrowDown';
        } else if (ev.label === 'SWEEP') {
          color = sweepStyle.color;
          text = sweepStyle.label;
          shape = 'circle';
        } else if (ev.label === 'SETUP L') {
          color = '#0284C7';
          shape = 'arrowUp';
        } else if (ev.label === 'SETUP S') {
          color = '#E11D48';
          shape = 'arrowDown';
        } else if (ev.label === 'INT') {
          color = '#94A3B8';
          shape = 'circle';
        }
        markers.push({
          time: ev.time as UTCTimestamp,
          position: ev.side === 'bull' ? 'belowBar' : 'aboveBar',
          color,
          shape,
          text:
            ev.event && ev.event.isInternalShift && ev.label === 'CHOCH'
              ? 'CHoCH(i)'
              : ev.event && ev.event.timeframe !== timeframe && (ev.label === 'BOS' || ev.label === 'CHOCH')
                ? `${formatTimeframeBadge(ev.event.timeframe)} ${ev.label}`
                : text,
        });
      }
    }

    if (mtfLayers.executedTrades) {
      for (const bt of backtestTrades) {
        markers.push({
          time: bt.entryTime as UTCTimestamp,
          position: bt.side === 'LONG' ? 'belowBar' : 'aboveBar',
          color: bt.side === 'LONG' ? '#089981' : '#F23645',
          shape: bt.side === 'LONG' ? 'arrowUp' : 'arrowDown',
          text: bt.side === 'LONG' ? 'LONG' : 'SHORT',
        });
        markers.push({
          time: bt.exitTime as UTCTimestamp,
          position: bt.side === 'LONG' ? 'aboveBar' : 'belowBar',
          color: bt.pnl >= 0 ? '#089981' : '#F23645',
          shape: 'square',
          text: bt.pnl >= 0 ? `+${bt.rMultiple}R` : `${bt.rMultiple}R`,
        });
      }
    }

    for (const rt of replayTrades) {
      markers.push({
        time: rt.entryTime as UTCTimestamp,
        position: rt.side === 'LONG' ? 'belowBar' : 'aboveBar',
        color: rt.side === 'LONG' ? '#2962FF' : '#F23645',
        shape: rt.side === 'LONG' ? 'arrowUp' : 'arrowDown',
        text: rt.side === 'LONG' ? 'BUY' : 'SELL',
      });
      if (rt.status === 'CLOSED' && rt.exitTime) {
        markers.push({
          time: rt.exitTime as UTCTimestamp,
          position: rt.side === 'LONG' ? 'aboveBar' : 'belowBar',
          color: rt.pnl >= 0 ? '#089981' : '#F23645',
          shape: 'square',
          text: `${rt.pnl >= 0 ? '+' : ''}$${rt.pnl.toFixed(2)}`,
        });
      }
    }

    // Execution arrows & exit badges for live/paper trades on this symbol (TradingView parity)
    if (!replayActive && bars.length > 0) {
      const snapToBarTime = (tsSec: number): number | null => {
        if (!Number.isFinite(tsSec) || tsSec <= 0) return null;
        if (tsSec < bars[0].time - 86400 * 7) return null;
        let lo = 0;
        let hi = bars.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (bars[mid].time < tsSec) lo = mid + 1;
          else hi = mid - 1;
        }
        const idxR = Math.min(bars.length - 1, Math.max(0, lo));
        const idxL = Math.max(0, idxR - 1);
        return Math.abs(bars[idxL].time - tsSec) <= Math.abs(bars[idxR].time - tsSec)
          ? bars[idxL].time
          : bars[idxR].time;
      };

      const symbolAllTrades = trades.filter((t) => t.symbol === symbol);
      for (const t of symbolAllTrades) {
        const rawEntryTs =
          t.entryTime ?? Math.floor((Date.parse(t.executedAt) || 0) / 1000);
        const entryBarTime = snapToBarTime(rawEntryTs);
        if (entryBarTime != null) {
          markers.push({
            time: entryBarTime as UTCTimestamp,
            position: t.side === 'LONG' ? 'belowBar' : 'aboveBar',
            color: t.side === 'LONG' ? '#2962FF' : '#F23645',
            shape: t.side === 'LONG' ? 'arrowUp' : 'arrowDown',
            text: t.side === 'LONG' ? 'BUY' : 'SELL',
          });
        }
        if (t.status === 'CLOSED') {
          const rawExitTs =
            t.exitTime ?? Math.floor((Date.parse(t.closedAt) || 0) / 1000);
          const exitBarTime = snapToBarTime(rawExitTs);
          if (exitBarTime != null) {
            markers.push({
              time: exitBarTime as UTCTimestamp,
              position: t.side === 'LONG' ? 'aboveBar' : 'belowBar',
              color: t.pnl >= 0 ? '#089981' : '#F23645',
              shape: 'square',
              text: `${t.pnl >= 0 ? '+' : ''}$${t.pnl.toFixed(2)}`,
            });
          }
        }
      }
    }

    markers.sort((a, b) => Number(a.time) - Number(b.time));
    markersPluginRef.current?.setMarkers(markers.slice(-180));
  }, [
    chartMode,
    bars,
    backtestTrades,
    replayTrades,
    replayActive,
    trades,
    symbol,
    timeframe,
    activeSessions,
    appearance.showSessionMarkers,
    chartStyle,
    darkMode,
    isPriceActionMode,
    activeStrategy,
    priceActionAnalysis,
    mtfLayers.executedTrades,
  ]);

  const lastAppliedRangeNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!pendingRangeZoom || !chartRef.current || bars.length < 2) return;
    if (lastAppliedRangeNonceRef.current === pendingRangeZoom.nonce) return;
    lastAppliedRangeNonceRef.current = pendingRangeZoom.nonce;
    programmaticRangeRef.current = true;
    try {
      chartRef.current.priceScale('right').applyOptions({ autoScale: true });
      const earliest = bars[0].time;
      const last = bars[bars.length - 1].time;
      if (pendingRangeZoom.daysBack === 'all') {
        chartRef.current.timeScale().fitContent();
        pinnedToLiveRef.current = true;
      } else if (typeof pendingRangeZoom.daysBack === 'number') {
        const from = Math.max(earliest, last - pendingRangeZoom.daysBack * 86400);
        if (last > from) {
          chartRef.current.timeScale().setVisibleRange({
            from: from as UTCTimestamp,
            to: last as UTCTimestamp,
          });
          pinnedToLiveRef.current = true;
        }
      } else if (typeof pendingRangeZoom.targetDateSec === 'number') {
        const halfSpan = Math.max(barStepSec * 35, 86400 * 30);
        const from = Math.max(earliest, pendingRangeZoom.targetDateSec - halfSpan);
        const to = Math.min(last, pendingRangeZoom.targetDateSec + halfSpan);
        if (to > from) {
          chartRef.current.timeScale().setVisibleRange({
            from: from as UTCTimestamp,
            to: to as UTCTimestamp,
          });
          pinnedToLiveRef.current = to >= last - halfSpan * 0.2;
        }
      }
    } catch {
      // ignore transient empty series state
    } finally {
      programmaticRangeRef.current = false;
    }
    onClearPendingRangeZoom?.();
    scheduleOverlaySync();
  }, [pendingRangeZoom, bars, barStepSec, onClearPendingRangeZoom, scheduleOverlaySync]);

  const lastAppliedFocusRef = useRef<string>('');
  useEffect(() => {
    if (chartMode !== 'strategy' || !focusTimestamp || !chartRef.current || replayActive || bars.length < 2) return;
    // Only jump when a genuinely new focusTimestamp is requested, never re-hijacking on routine symbol/tf switches
    if (userFocusedTimestampRef.current === focusTimestamp) return;
    const focusKey = `${symbol}:${timeframe}:${focusTimestamp}`;
    if (lastAppliedFocusRef.current === focusKey) return;
    const spanByTf: Record<Timeframe, number> = {
      '1m': 60 * 60,
      '2m': 60 * 120,
      '3m': 60 * 180,
      '5m': 60 * 300,
      '15m': 3600 * 16,
      '30m': 3600 * 32,
      '45m': 3600 * 48,
      '1h': 86400 * 3,
      '2h': 86400 * 5,
      '3h': 86400 * 7,
      '4h': 86400 * 10,
      '1d': 86400 * 30,
      '1w': 86400 * 180,
      '1M': 86400 * 540,
      '3M': 86400 * 1400,
      '6M': 86400 * 2400,
      '12M': 86400 * 4000,
    };
    const span = spanByTf[timeframe] ?? 86400 * 3;
    const minTime = bars[0].time;
    const maxTime = bars[bars.length - 1].time;
    const from = Math.max(minTime, Math.min(maxTime - 1, focusTimestamp - span));
    const to = Math.min(maxTime, Math.max(from + 1, focusTimestamp + span));
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return;
    programmaticRangeRef.current = true;
    try {
      chartRef.current.timeScale().setVisibleRange({
        from: from as UTCTimestamp,
        to: to as UTCTimestamp,
      });
      pinnedToLiveRef.current = to >= maxTime - span * 0.15;
      lastAppliedFocusRef.current = focusKey;
      userFocusedTimestampRef.current = focusTimestamp;
    } catch {
      // Chart series may still be settling during rapid symbol/timeframe switch
    } finally {
      programmaticRangeRef.current = false;
    }
  }, [focusTimestamp, chartMode, timeframe, symbol, replayActive, bars]);

  useEffect(() => {
    if (chartMode !== 'tradingview_widget' || !widgetRef.current) return;
    const container = widgetRef.current;
    container.innerHTML = '';

    const udfRes = TIMEFRAME_TO_UDF_RESOLUTION[timeframe] || '60';
    const tvInterval =
      udfRes === '1D' ? 'D' : udfRes === '1W' ? 'W' : udfRes === '1M' ? 'M' : udfRes;
    const tvSymbol = symbol
      .replace('CRYPTO:', 'BITSTAMP:')
      .replace('FX_IDC:', 'FX:')
      .replace('METALS:', 'OANDA:');

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
    script.type = 'text/javascript';
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: tvSymbol,
      interval: tvInterval,
      timezone,
      theme: darkMode ? 'dark' : 'light',
      style: '1',
      locale: 'en',
      allow_symbol_change: false,
      calendar: false,
      support_host: 'https://www.tradingview.com',
    });

    const wrapper = document.createElement('div');
    wrapper.className = 'tradingview-widget-container__widget';
    wrapper.style.height = '100%';
    wrapper.style.width = '100%';
    container.appendChild(wrapper);
    container.appendChild(script);

    return () => {
      container.innerHTML = '';
    };
  }, [chartMode, symbol, timeframe, timezone, darkMode]);

  const applyNavLogicalRange = useCallback(
    (from: number, to: number, pinToLive: boolean) => {
      const chart = chartRef.current;
      if (!chart) return;
      programmaticRangeRef.current = true;
      try {
        chart.timeScale().setVisibleLogicalRange({ from, to });
        pinnedToLiveRef.current = pinToLive;
      } catch {
        // ignore transient timeScale state
      } finally {
        programmaticRangeRef.current = false;
      }
      scheduleOverlaySync();
    },
    [scheduleOverlaySync],
  );

  const handleZoomOut = useCallback(() => {
    const chart = chartRef.current;
    if (!chart || bars.length === 0) return;
    const vr = chart.timeScale().getVisibleLogicalRange();
    if (!vr || !Number.isFinite(vr.from) || !Number.isFinite(vr.to)) return;
    const span = Math.max(12, vr.to - vr.from);
    const maxSpan = Math.max(60, bars.length + 18);
    const nextSpan = Math.min(maxSpan, span + Math.max(8, span * 0.35));
    if (pinnedToLiveRef.current) {
      const nextTo = Math.max(vr.to, bars.length + 6);
      applyNavLogicalRange(Math.max(-6, nextTo - nextSpan), nextTo, true);
    } else {
      const center = (vr.from + vr.to) / 2;
      const nextFrom = Math.max(-6, center - nextSpan / 2);
      const nextTo = Math.min(bars.length + 12, nextFrom + nextSpan);
      applyNavLogicalRange(nextFrom, nextTo, nextTo >= bars.length - 6);
    }
  }, [bars.length, applyNavLogicalRange]);

  const handleZoomIn = useCallback(() => {
    const chart = chartRef.current;
    if (!chart || bars.length === 0) return;
    const vr = chart.timeScale().getVisibleLogicalRange();
    if (!vr || !Number.isFinite(vr.from) || !Number.isFinite(vr.to)) return;
    const span = Math.max(12, vr.to - vr.from);
    const nextSpan = Math.max(12, span * 0.72);
    if (pinnedToLiveRef.current) {
      const nextTo = Math.max(vr.to, bars.length + 6);
      applyNavLogicalRange(Math.max(0, nextTo - nextSpan), nextTo, true);
    } else {
      const center = (vr.from + vr.to) / 2;
      applyNavLogicalRange(center - nextSpan / 2, center + nextSpan / 2, false);
    }
  }, [bars.length, applyNavLogicalRange]);

  const handleScrollBackward = useCallback(() => {
    const chart = chartRef.current;
    if (!chart || bars.length === 0) return;
    const vr = chart.timeScale().getVisibleLogicalRange();
    if (!vr || !Number.isFinite(vr.from) || !Number.isFinite(vr.to)) return;
    const span = Math.max(12, vr.to - vr.from);
    const shift = Math.max(5, Math.round(span * 0.28));
    const nextFrom = Math.max(-4, vr.from - shift);
    applyNavLogicalRange(nextFrom, nextFrom + span, false);
  }, [bars.length, applyNavLogicalRange]);

  const handleScrollForward = useCallback(() => {
    const chart = chartRef.current;
    if (!chart || bars.length === 0) return;
    const vr = chart.timeScale().getVisibleLogicalRange();
    if (!vr || !Number.isFinite(vr.from) || !Number.isFinite(vr.to)) return;
    const span = Math.max(12, vr.to - vr.from);
    const shift = Math.max(5, Math.round(span * 0.28));
    const maxTo = bars.length + 6;
    const nextTo = Math.min(maxTo, vr.to + shift);
    const nextFrom = Math.max(-4, nextTo - span);
    applyNavLogicalRange(nextFrom, nextTo, nextTo >= bars.length - 4);
  }, [bars.length, applyNavLogicalRange]);

  const handleResetToLive = useCallback(() => {
    const chart = chartRef.current;
    if (!chart || bars.length === 0) return;
    lastAppliedFocusRef.current = '';
    userFocusedTimestampRef.current = null;
    onClearFocusTimestamp?.();
    programmaticRangeRef.current = true;
    try {
      chart.priceScale('right').applyOptions({ autoScale: true });
      const span = replayActive ? 68 : 85;
      const rightPad = replayActive ? 14 : 6;
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, bars.length - span),
        to: bars.length + rightPad,
      });
      chart.timeScale().scrollToRealTime();
      pinnedToLiveRef.current = true;
    } catch {
      // ignore transient empty series state
    } finally {
      programmaticRangeRef.current = false;
    }
    scheduleOverlaySync();
  }, [bars.length, replayActive, onClearFocusTimestamp, scheduleOverlaySync]);

  const handleRangeZoom = useCallback(
    (daysBack: number | 'all') => {
      if (!chartRef.current || bars.length === 0) return;
      onClearFocusTimestamp?.();
      const last = bars[bars.length - 1].time;
      const earliest = bars[0].time;
      const isIntraday = !['1d', '1w', '1M', '3M', '6M', '12M'].includes(timeframe);

      // TradingView smart range behavior: if requested range predates loaded intraday history, auto-switch resolution
      if (onRequestRangeTimeframe) {
        if (daysBack === 'all' && isIntraday) {
          onRequestRangeTimeframe('1d', 'all');
          return;
        }
        if (typeof daysBack === 'number') {
          const desiredFrom = last - daysBack * 86400;
          if (desiredFrom < earliest - 7 * 86400 && isIntraday) {
            const bestTf: Timeframe = daysBack >= 180 ? '1d' : daysBack >= 45 ? '1h' : '15m';
            if (bestTf !== timeframe) {
              onRequestRangeTimeframe(bestTf, daysBack);
              return;
            }
          }
          if (daysBack <= 1 && !isIntraday) {
            onRequestRangeTimeframe('5m', daysBack);
            return;
          }
          if (daysBack <= 5 && !isIntraday) {
            onRequestRangeTimeframe('15m', daysBack);
            return;
          }
        }
      }

      programmaticRangeRef.current = true;
      try {
        chartRef.current.priceScale('right').applyOptions({ autoScale: true });
        if (daysBack === 'all' || bars.length < 2) {
          chartRef.current.timeScale().fitContent();
          pinnedToLiveRef.current = true;
          return;
        }
        const from = Math.max(earliest, last - daysBack * 86400);
        if (last <= from) return;
        chartRef.current.timeScale().setVisibleRange({
          from: from as UTCTimestamp,
          to: last as UTCTimestamp,
        });
        pinnedToLiveRef.current = true;
      } catch {
        // ignore transient empty series state
      } finally {
        programmaticRangeRef.current = false;
      }
      scheduleOverlaySync();
    },
    [bars, timeframe, onRequestRangeTimeframe, onClearFocusTimestamp, scheduleOverlaySync],
  );

  // Exact screen <-> chart anchor helpers (sticks accurately across bars, rightOffset whitespace, zoom, and Y-scale!)
  // Uses integer logical indices + pixel-space interpolation because lightweight-charts v5's logicalToCoordinate expects integer indices!
  const anchorTimeToX = useCallback(
    (time: number): number | null => {
      const chart = chartRef.current;
      if (!chart) return null;
      const ts = chart.timeScale();
      const direct = ts.timeToCoordinate(time as UTCTimestamp);
      if (direct !== null) return Number(direct);

      if (bars.length === 0) return null;
      const firstTime = bars[0].time;
      const lastIdx = bars.length - 1;
      const lastTime = bars[lastIdx].time;

      const idxToPx = (idx: number): number | null => {
        const clamped = Math.max(0, Math.min(lastIdx, Math.round(idx)));
        const byTime = ts.timeToCoordinate(bars[clamped].time as UTCTimestamp);
        if (byTime !== null) return Number(byTime);
        const byLog = ts.logicalToCoordinate(clamped as Logical);
        return byLog !== null ? Number(byLog) : null;
      };

      if (time >= lastTime) {
        const xLast = idxToPx(lastIdx);
        if (xLast === null) return null;
        if (time === lastTime || lastIdx === 0) return xLast;
        const xPrev = idxToPx(lastIdx - 1);
        const pxPerBar = xPrev !== null && xLast > xPrev ? xLast - xPrev : 10;
        return xLast + ((time - lastTime) / Math.max(1, barStepSec)) * pxPerBar;
      }

      if (time <= firstTime) {
        const xFirst = idxToPx(0);
        if (xFirst === null) return null;
        if (time === firstTime || lastIdx === 0) return xFirst;
        const xNext = idxToPx(1);
        const pxPerBar = xNext !== null && xNext > xFirst ? xNext - xFirst : 10;
        return xFirst - ((firstTime - time) / Math.max(1, barStepSec)) * pxPerBar;
      }

      let lo = 0;
      let hi = lastIdx;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (bars[mid].time <= time) lo = mid + 1;
        else hi = mid - 1;
      }
      const leftIdx = Math.max(0, hi);
      const rightIdx = Math.min(lastIdx, leftIdx + 1);
      const x0 = idxToPx(leftIdx);
      if (x0 === null) return null;
      if (rightIdx === leftIdx) return x0;
      const x1 = idxToPx(rightIdx);
      if (x1 === null) return x0;
      const t0 = bars[leftIdx].time;
      const t1 = bars[rightIdx].time;
      const frac = t1 > t0 ? Math.max(0, Math.min(1, (time - t0) / (t1 - t0))) : 0;
      return x0 + (x1 - x0) * frac;
    },
    [bars, barStepSec],
  );

  const anchorPriceToY = useCallback((price: number): number | null => {
    const ms = mainSeriesRef.current;
    if (!ms) return null;
    const coord = ms.priceToCoordinate(price);
    return coord !== null && Number.isFinite(Number(coord)) ? Number(coord) : null;
  }, []);

  const coordYToPrice = useCallback((y: number): number | null => {
    const ms = mainSeriesRef.current;
    if (!ms) return null;
    const p = ms.coordinateToPrice(y);
    return typeof p === 'number' && Number.isFinite(p) ? p : null;
  }, []);

  const resolveAnchorFromClient = useCallback(
    (
      clientX: number,
      clientY: number,
      opts?: {
        ctrlOrMeta?: boolean;
        shiftOrigin?: AnchorPoint | null;
        disableMagnet?: boolean;
      },
    ): {
      x: number;
      y: number;
      anchor: AnchorPoint;
      snappedPoint: { x: number; y: number } | null;
    } | null => {
      if (!chartRef.current || !mainSeriesRef.current || !containerRef.current) return null;
      const rect = containerRef.current.getBoundingClientRect();
      let x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      let y = Math.max(0, Math.min(rect.height, clientY - rect.top));

      // Shift-key 45° angle constraint (identical to TradingView)
      if (opts?.shiftOrigin) {
        const ox = anchorTimeToX(opts.shiftOrigin.time);
        const oy = anchorPriceToY(opts.shiftOrigin.price);
        if (ox != null && oy != null) {
          const snapped = applyShiftAngleSnap(ox, oy, x, y);
          x = snapped.x;
          y = snapped.y;
        }
      }

      const ts = chartRef.current.timeScale();
      const ms = mainSeriesRef.current;

      let t: number;
      const logical = ts.coordinateToLogical(x);
      if (logical !== null && bars.length > 0) {
        const roundedIdx = Math.round(logical);
        if (roundedIdx >= 0 && roundedIdx < bars.length) {
          t = bars[roundedIdx].time;
        } else if (roundedIdx >= bars.length) {
          t = bars[bars.length - 1].time + (roundedIdx - (bars.length - 1)) * barStepSec;
        } else {
          t = bars[0].time + roundedIdx * barStepSec;
        }
      } else {
        const coordTime = ts.coordinateToTime(x);
        t =
          typeof coordTime === 'number'
            ? coordTime
            : bars[bars.length - 1]?.time ?? Math.floor(Date.now() / 1000);
      }

      const priceRaw = ms.coordinateToPrice(y);
      let p = typeof priceRaw === 'number' ? Number(priceRaw.toFixed(precision)) : latestBar?.close ?? 0;
      let snappedPoint: { x: number; y: number } | null = null;

      // Weak / Strong Magnet + Ctrl/Cmd temporary magnet toggle (TradingView behavior)
      if (!opts?.disableMagnet && !opts?.shiftOrigin && bars.length > 0) {
        let activeMagnet: MagnetMode = effectiveMagnetMode;
        if (opts?.ctrlOrMeta) {
          activeMagnet = effectiveMagnetMode === 'off' ? 'weak' : 'off';
        }
        if (activeMagnet !== 'off') {
          const snap = resolveMagnetSnap(
            t,
            p,
            y,
            bars,
            activeMagnet,
            anchorPriceToY,
            anchorTimeToX,
            28,
          );
          if (snap.snapped) {
            t = snap.time;
            p = snap.price;
            if (snap.snappedX !== undefined && snap.snappedY !== undefined) {
              snappedPoint = { x: snap.snappedX, y: snap.snappedY };
              x = snap.snappedX;
              y = snap.snappedY;
            }
          }
        }
      }

      return { x, y, anchor: { time: t, price: Number(p.toFixed(precision)) }, snappedPoint };
    },
    [bars, barStepSec, precision, latestBar, effectiveMagnetMode, anchorTimeToX, anchorPriceToY],
  );

  const finalizeTool = useCallback(() => {
    setMagnetSnapPoint(null);
    if (!stayInDrawingMode && onSelectTool) {
      onSelectTool('cursor');
    }
  }, [stayInDrawingMode, onSelectTool]);

  // Smart TradingView Position creation: scales TP/SL cleanly to ~10% / ~5% of visible vertical price range!
  const buildPositionDrawing = useCallback(
    (tool: 'long_pos' | 'short_pos', entry: AnchorPoint): ChartDrawing => {
      const defaults = getEffectiveToolDefaults(tool, darkMode);
      const isLong = tool === 'long_pos';
      let riskSpan = Math.max(entry.price * 0.004, minMove * 20);
      if (mainSeriesRef.current && containerRef.current) {
        const h = containerRef.current.clientHeight || 400;
        const pTop = mainSeriesRef.current.coordinateToPrice(h * 0.25);
        const pBot = mainSeriesRef.current.coordinateToPrice(h * 0.75);
        if (typeof pTop === 'number' && typeof pBot === 'number' && Math.abs(pTop - pBot) > minMove * 6) {
          riskSpan = Math.abs(pTop - pBot) * 0.14;
        }
      }
      const rewardSpan = riskSpan * 2;
      const targetPrice = Number((isLong ? entry.price + rewardSpan : entry.price - rewardSpan).toFixed(precision));
      const stopPrice = Number((isLong ? entry.price - riskSpan : entry.price + riskSpan).toFixed(precision));
      const endTime = entry.time + barStepSec * 16;
      return {
        ...defaults,
        id: `drw-${Date.now()}`,
        symbol,
        tool,
        p1: entry,
        p2: { time: endTime, price: targetPrice },
        p3: { time: entry.time, price: stopPrice },
        targetPrice,
        stopPrice,
        accountSize: accountBalance > 0 ? accountBalance : defaults.accountSize ?? 10000,
        color: defaults.color ?? (isLong ? '#089981' : '#F23645'),
      };
    },
    [darkMode, minMove, precision, barStepSec, symbol, accountBalance],
  );

  const createConfiguredDrawing = useCallback(
    (
      tool: ActiveDrawingTool,
      payload: Partial<ChartDrawing> & { p1: AnchorPoint },
    ): ChartDrawing => {
      const defaults = getEffectiveToolDefaults(tool, darkMode);
      const maxZ = symbolDrawings.reduce((acc, item) => Math.max(acc, item.zIndex ?? 0), 0);
      return {
        ...defaults,
        ...payload,
        id: `drw-${Date.now()}`,
        symbol,
        tool,
        color: payload.color ?? defaults.color ?? '#2962FF',
        zIndex: maxZ + 1,
      };
    },
    [darkMode, symbol, symbolDrawings],
  );

  const commitTextDraft = useCallback(() => {
    if (!textDraft) return;
    const clean = textDraft.value.trim();
    if (textDraft.editDrawingId && onUpdateDrawing) {
      const existing = drawings.find((item) => item.id === textDraft.editDrawingId);
      if (existing && clean) {
        onUpdateDrawing({ ...existing, text: clean });
      }
    } else if (clean && onAddDrawing) {
      const created = createConfiguredDrawing(textDraft.tool, {
        p1: textDraft.p1,
        p2: textDraft.p2,
        text: clean,
      });
      onAddDrawing(created);
      setSelectedDrawingId(created.id);
      finalizeTool();
    }
    setTextDraft(null);
  }, [textDraft, onUpdateDrawing, drawings, onAddDrawing, createConfiguredDrawing, setSelectedDrawingId, finalizeTool]);

  const handleBringToFront = useCallback(
    (target: ChartDrawing) => {
      if (!onUpdateDrawing) return;
      const maxZ = symbolDrawings.reduce((acc, item) => Math.max(acc, item.zIndex ?? 0), 0);
      onUpdateDrawing({ ...target, zIndex: maxZ + 1 });
    },
    [onUpdateDrawing, symbolDrawings],
  );

  const handleSendToBack = useCallback(
    (target: ChartDrawing) => {
      if (!onUpdateDrawing) return;
      const minZ = symbolDrawings.reduce((acc, item) => Math.min(acc, item.zIndex ?? 0), 0);
      onUpdateDrawing({ ...target, zIndex: minZ - 1 });
    },
    [onUpdateDrawing, symbolDrawings],
  );

  const handleContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (chartMode !== 'strategy') return;
      e.preventDefault();
      // Right-click while placing a multi-point Path finishes it cleanly (just like TradingView)
      if (activeTool === 'path' && pendingPoints.length >= 2) {
        commitMultiPointPath();
        return;
      }
      if (pendingPoints.length > 0) {
        setPendingPoints([]);
        setDragPreview(null);
        return;
      }
      const resolved = resolveAnchorFromClient(e.clientX, e.clientY, { disableMagnet: true });
      const rect = canvasWrapperRef.current?.getBoundingClientRect();
      if (!resolved || !rect) return;
      const menuW = 228;
      const menuH = 310;
      const localX = Math.min(Math.max(8, e.clientX - rect.left), Math.max(8, rect.width - menuW - 8));
      const localY = Math.min(Math.max(8, e.clientY - rect.top), Math.max(8, rect.height - menuH - 8));
      setDrawingContextMenu(null);
      setContextMenu({
        x: localX,
        y: localY,
        price: resolved.anchor.price,
        time: resolved.anchor.time,
      });
      setScaleMenuOpen(false);
      setTzMenuOpen(false);
    },
    [chartMode, activeTool, pendingPoints.length, commitMultiPointPath, resolveAnchorFromClient],
  );

  const handleDrawingContextMenu = useCallback(
    (e: React.MouseEvent<SVGElement>, d: ChartDrawing) => {
      e.preventDefault();
      e.stopPropagation();
      setSelectedDrawingId(d.id);
      setContextMenu(null);
      setScaleMenuOpen(false);
      setTzMenuOpen(false);
      const rect = canvasWrapperRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuW = 212;
      const menuH = 260;
      const localX = Math.min(Math.max(8, e.clientX - rect.left), Math.max(8, rect.width - menuW - 8));
      const localY = Math.min(Math.max(8, e.clientY - rect.top), Math.max(8, rect.height - menuH - 8));
      setDrawingContextMenu({ x: localX, y: localY, drawing: d });
    },
    [setSelectedDrawingId],
  );

  const handleDoubleClickDrawing = useCallback(
    (_e: React.MouseEvent<SVGElement>, d: ChartDrawing) => {
      setSelectedDrawingId(d.id);
      setDrawingContextMenu(null);
      // Double-click Text or Callout opens fast inline editor with existing text
      if ((d.tool === 'text' || d.tool === 'callout') && !drawingsLocked && !d.locked) {
        const anchor = d.tool === 'callout' && d.p2 ? d.p2 : d.p1;
        const x = anchorTimeToX(anchor.time) ?? 120;
        const y = anchorPriceToY(anchor.price) ?? 120;
        setTextDraft({
          editDrawingId: d.id,
          p1: d.p1,
          p2: d.p2,
          x,
          y,
          value: d.text ?? '',
          tool: d.tool,
        });
        return;
      }
      setSettingsDrawingId(d.id);
    },
    [setSelectedDrawingId, drawingsLocked, anchorTimeToX, anchorPriceToY],
  );

  const startEditDrawingDrag = useCallback(
    (e: React.PointerEvent<SVGElement>, d: ChartDrawing, mode: EditHandleMode) => {
      if (e.button !== 0 || replaySelecting) return;
      e.stopPropagation();
      setContextMenu(null);
      setDrawingContextMenu(null);
      setSelectedDrawingId(d.id);

      if (drawingsLocked || d.locked) return;

      const resolved = resolveAnchorFromClient(e.clientX, e.clientY, {
        ctrlOrMeta: e.ctrlKey || e.metaKey,
        disableMagnet: mode === 'move',
      });
      if (!resolved) return;

      // SYNCHRONOUSLY disable Lightweight Charts drag-pan BEFORE it can begin panning!
      chartRef.current?.applyOptions({
        handleScroll: {
          mouseWheel: true,
          pressedMouseMove: false,
          horzTouchDrag: false,
          vertTouchDrag: false,
        },
      });

      editDragRef.current = {
        drawing: d,
        mode,
        grabAnchor: resolved.anchor,
        moved: false,
      };
      setEditPreview(d);
      try {
        canvasWrapperRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    },
    [drawingsLocked, replaySelecting, resolveAnchorFromClient, setSelectedDrawingId],
  );

  const handleCanvasDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (activeTool === 'path' && pendingPoints.length >= 2) {
        e.preventDefault();
        e.stopPropagation();
        commitMultiPointPath();
      }
    },
    [activeTool, pendingPoints.length, commitMultiPointPath],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || chartMode !== 'strategy') return;
      setDrawingContextMenu(null);
      setContextMenu(null);
      setScaleMenuOpen(false);
      setTzMenuOpen(false);

      // Dismiss temporary Measure tool on next click
      if (tempMeasureDrawing && activeTool === 'ruler' && pendingPoints.length === 0) {
        setTempMeasureDrawing(null);
      }

      const resolved = resolveAnchorFromClient(e.clientX, e.clientY, {
        ctrlOrMeta: e.ctrlKey || e.metaKey,
      });
      if (!resolved) return;

      setHoverPoint({ x: resolved.x, y: resolved.y });
      setCursorAnchor(resolved.anchor);
      setMagnetSnapPoint(activeTool !== 'cursor' && activeTool !== 'zoom' ? resolved.snappedPoint : null);

      if (replaySelecting || activeTool === 'cursor' || activeTool === 'zoom' || drawingsLocked) {
        dragSessionRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          startAnchor: resolved.anchor,
          isDragging: false,
          lastScreenX: resolved.x,
          lastScreenY: resolved.y,
        };
        return;
      }

      const toolMeta = DRAWING_TOOL_META[activeTool as ActiveDrawingTool];

      if (toolMeta.interaction === 'freehand') {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragSessionRef.current = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          startAnchor: resolved.anchor,
          isDragging: true,
          lastScreenX: resolved.x,
          lastScreenY: resolved.y,
        };
        setBrushDraftPoints([resolved.anchor]);
        return;
      }

      dragSessionRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        startAnchor: resolved.anchor,
        isDragging: false,
        lastScreenX: resolved.x,
        lastScreenY: resolved.y,
      };
      if (toolMeta.interaction === 'two_point' && pendingPoints.length === 0) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    },
    [chartMode, tempMeasureDrawing, activeTool, pendingPoints.length, resolveAnchorFromClient, replaySelecting, drawingsLocked],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (chartMode !== 'strategy') return;
      if (e.buttons > 0) {
        scheduleOverlaySync();
      }

      const isActiveDrawTool = !drawingsLocked && activeTool !== 'cursor' && activeTool !== 'zoom' && !replaySelecting;
      const needsLiveCursor =
        replaySelecting ||
        Boolean(editDragRef.current) ||
        Boolean(dragSessionRef.current && isActiveDrawTool) ||
        isActiveDrawTool;
      if (!needsLiveCursor) {
        if (magnetSnapPoint) setMagnetSnapPoint(null);
        return;
      }

      const edit = editDragRef.current;
      const isLineShiftEligible =
        (activeTool === 'trendline' ||
          activeTool === 'ray' ||
          activeTool === 'extended' ||
          activeTool === 'info_line' ||
          activeTool === 'arrow') ||
        (edit &&
          (edit.mode === 'p1' || edit.mode === 'p2') &&
          (edit.drawing.tool === 'trendline' ||
            edit.drawing.tool === 'ray' ||
            edit.drawing.tool === 'extended' ||
            edit.drawing.tool === 'info_line' ||
            edit.drawing.tool === 'arrow'));

      let shiftOrigin: AnchorPoint | null = null;
      if (e.shiftKey && isLineShiftEligible) {
        if (edit) {
          shiftOrigin = edit.mode === 'p1' ? (edit.drawing.p2 ?? null) : edit.drawing.p1;
        } else if (pendingPoints.length > 0) {
          shiftOrigin = pendingPoints[pendingPoints.length - 1];
        } else if (dragSessionRef.current) {
          shiftOrigin = dragSessionRef.current.startAnchor;
        }
      }

      const resolved = resolveAnchorFromClient(e.clientX, e.clientY, {
        ctrlOrMeta: e.ctrlKey || e.metaKey,
        shiftOrigin,
        disableMagnet: edit?.mode === 'move' || activeTool === 'brush' || activeTool === 'highlighter',
      });
      if (!resolved) return;

      if (replaySelecting) {
        setHoverPoint({ x: resolved.x, y: resolved.y });
      }
      if (isActiveDrawTool || edit) {
        setCursorAnchor(resolved.anchor);
        setMagnetSnapPoint(resolved.snappedPoint);
      }

      // Priority 1: Active handle or body drag to modify an existing drawing
      if (edit && !drawingsLocked) {
        edit.moved = true;
        const { drawing, mode, grabAnchor } = edit;
        const dt = Math.round(resolved.anchor.time - grabAnchor.time);
        const dp = resolved.anchor.price - grabAnchor.price;

        if (mode === 'move') {
          const shiftAnchor = (pt: AnchorPoint): AnchorPoint => ({
            time: pt.time + dt,
            price: Number((pt.price + dp).toFixed(precision)),
          });
          setEditPreview({
            ...drawing,
            p1: shiftAnchor(drawing.p1),
            p2: drawing.p2 ? shiftAnchor(drawing.p2) : undefined,
            p3: drawing.p3 ? shiftAnchor(drawing.p3) : undefined,
            points: drawing.points ? drawing.points.map(shiftAnchor) : undefined,
            targetPrice:
              typeof drawing.targetPrice === 'number'
                ? Number((drawing.targetPrice + dp).toFixed(precision))
                : undefined,
            stopPrice:
              typeof drawing.stopPrice === 'number'
                ? Number((drawing.stopPrice + dp).toFixed(precision))
                : undefined,
          });
          return;
        }

        if (mode === 'p1') {
          if (drawing.tool === 'long_pos' || drawing.tool === 'short_pos') {
            // Dragging Position Entry shifts the entire position cleanly
            const shiftAnchor = (pt: AnchorPoint): AnchorPoint => ({
              time: pt.time + dt,
              price: Number((pt.price + dp).toFixed(precision)),
            });
            const m = resolvePositionMetrics(drawing, barStepSec, minMove);
            setEditPreview({
              ...drawing,
              p1: shiftAnchor(drawing.p1),
              p2: { time: m.endTime + dt, price: Number((m.targetPrice + dp).toFixed(precision)) },
              p3: { time: drawing.p1.time + dt, price: Number((m.stopPrice + dp).toFixed(precision)) },
              targetPrice: Number((m.targetPrice + dp).toFixed(precision)),
              stopPrice: Number((m.stopPrice + dp).toFixed(precision)),
            });
          } else {
            setEditPreview({ ...drawing, p1: resolved.anchor });
          }
          return;
        }

        if (mode === 'p2') {
          setEditPreview({ ...drawing, p2: resolved.anchor });
          return;
        }

        if (mode === 'p3') {
          setEditPreview({ ...drawing, p3: resolved.anchor });
          return;
        }

        // Long / Short Position independent TP, SL, and Right-Width handles
        if (mode === 'pos_tp' || mode === 'pos_sl' || mode === 'pos_width') {
          const m = resolvePositionMetrics(drawing, barStepSec, minMove);
          if (mode === 'pos_tp') {
            const clampedTp = m.isLong
              ? Math.max(drawing.p1.price + minMove * 2, resolved.anchor.price)
              : Math.min(drawing.p1.price - minMove * 2, resolved.anchor.price);
            const nextTp = Number(clampedTp.toFixed(precision));
            setEditPreview({
              ...drawing,
              targetPrice: nextTp,
              stopPrice: m.stopPrice,
              p2: { time: m.endTime, price: nextTp },
            });
          } else if (mode === 'pos_sl') {
            const clampedSl = m.isLong
              ? Math.min(drawing.p1.price - minMove * 2, resolved.anchor.price)
              : Math.max(drawing.p1.price + minMove * 2, resolved.anchor.price);
            const nextSl = Number(clampedSl.toFixed(precision));
            setEditPreview({
              ...drawing,
              targetPrice: m.targetPrice,
              stopPrice: nextSl,
              p3: { time: drawing.p1.time, price: nextSl },
              points: [{ time: drawing.p1.time, price: nextSl }],
            });
          } else {
            const nextEndTime = Math.max(drawing.p1.time + barStepSec * 2, resolved.anchor.time);
            setEditPreview({
              ...drawing,
              targetPrice: m.targetPrice,
              stopPrice: m.stopPrice,
              p2: { time: nextEndTime, price: m.targetPrice },
            });
          }
          return;
        }

        // Rectangle 4-corner resize handles
        if (
          (mode === 'rect_tl' || mode === 'rect_tr' || mode === 'rect_bl' || mode === 'rect_br') &&
          drawing.p2
        ) {
          const tMin = Math.min(drawing.p1.time, drawing.p2.time);
          const tMax = Math.max(drawing.p1.time, drawing.p2.time);
          const pMax = Math.max(drawing.p1.price, drawing.p2.price);
          const pMin = Math.min(drawing.p1.price, drawing.p2.price);
          let nextP1: AnchorPoint;
          let nextP2: AnchorPoint;
          if (mode === 'rect_tl') {
            nextP1 = resolved.anchor;
            nextP2 = { time: tMax, price: pMin };
          } else if (mode === 'rect_tr') {
            nextP1 = { time: tMin, price: resolved.anchor.price };
            nextP2 = { time: resolved.anchor.time, price: pMin };
          } else if (mode === 'rect_bl') {
            nextP1 = { time: resolved.anchor.time, price: pMax };
            nextP2 = { time: tMax, price: resolved.anchor.price };
          } else {
            nextP1 = { time: tMin, price: pMax };
            nextP2 = resolved.anchor;
          }
          setEditPreview({ ...drawing, p1: nextP1, p2: nextP2 });
          return;
        }

        // Multi-point vertex drag (XABCD Pattern / Path)
        if (mode.startsWith('pt_')) {
          const idx = Number.parseInt(mode.slice(3), 10);
          const pts = [...(drawing.points ?? [drawing.p1])];
          if (idx >= 0 && idx < pts.length) {
            pts[idx] = resolved.anchor;
            setEditPreview({
              ...drawing,
              p1: pts[0],
              p2: pts[pts.length - 1],
              points: pts,
            });
          }
          return;
        }
        return;
      }

      const session = dragSessionRef.current;
      if (!session || drawingsLocked || replaySelecting) return;
      if (activeTool === 'cursor' || activeTool === 'zoom') return;

      const toolMeta = DRAWING_TOOL_META[activeTool as ActiveDrawingTool];
      if (toolMeta.interaction === 'freehand' && session.isDragging) {
        const dist = Math.hypot(resolved.x - session.lastScreenX, resolved.y - session.lastScreenY);
        if (dist >= 4) {
          session.lastScreenX = resolved.x;
          session.lastScreenY = resolved.y;
          setBrushDraftPoints((prev) => [...prev, resolved.anchor]);
        }
        return;
      }

      // Intentional drag (>18px prevents accidental tiny micro-lines on a normal click!)
      if (toolMeta.interaction === 'two_point' && pendingPoints.length === 0) {
        const movedPx = Math.hypot(e.clientX - session.startClientX, e.clientY - session.startClientY);
        if (movedPx > 18) {
          session.isDragging = true;
          setDragPreview({ p1: session.startAnchor, p2: resolved.anchor });
        }
      }
    },
    [
      chartMode,
      scheduleOverlaySync,
      drawingsLocked,
      activeTool,
      replaySelecting,
      magnetSnapPoint,
      pendingPoints,
      resolveAnchorFromClient,
      precision,
      barStepSec,
      minMove,
    ],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || chartMode !== 'strategy') return;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      // Commit modified drawing after handle/body drag & restore chart scroll immediately
      const edit = editDragRef.current;
      if (edit) {
        editDragRef.current = null;
        if (edit.moved && editPreview && onUpdateDrawing) {
          onUpdateDrawing(editPreview);
        }
        setEditPreview(null);
        setMagnetSnapPoint(null);
        const keepLocked = !drawingsLocked && activeTool !== 'cursor' && activeTool !== 'zoom' && !replaySelecting;
        chartRef.current?.applyOptions({
          handleScroll: {
            mouseWheel: true,
            pressedMouseMove: !keepLocked,
            horzTouchDrag: !keepLocked,
            vertTouchDrag: !keepLocked,
          },
        });
        return;
      }

      const session = dragSessionRef.current;
      dragSessionRef.current = null;
      setDragPreview(null);

      const isLineShiftEligible =
        activeTool === 'trendline' ||
        activeTool === 'ray' ||
        activeTool === 'extended' ||
        activeTool === 'info_line' ||
        activeTool === 'arrow';
      const shiftOrigin =
        e.shiftKey && isLineShiftEligible
          ? pendingPoints.length > 0
            ? pendingPoints[pendingPoints.length - 1]
            : session?.isDragging
              ? session.startAnchor
              : null
          : null;

      const resolved = resolveAnchorFromClient(e.clientX, e.clientY, {
        ctrlOrMeta: e.ctrlKey || e.metaKey,
        shiftOrigin,
      });
      if (!resolved) return;

      // Priority 1: Replay start bar selection
      if (replaySelecting && onSelectReplayStartTime) {
        onSelectReplayStartTime(resolved.anchor.time);
        return;
      }

      // Priority 2: Zoom tool
      if (activeTool === 'zoom' && chartRef.current) {
        const moved = session ? Math.hypot(e.clientX - session.startClientX, e.clientY - session.startClientY) : 0;
        if (moved < 8) {
          const range = chartRef.current.timeScale().getVisibleLogicalRange();
          if (range) {
            const span = Math.max(15, range.to - range.from);
            const center =
              chartRef.current.timeScale().coordinateToLogical(resolved.x) ?? (range.from + range.to) / 2;
            const nextSpan = e.shiftKey ? span * 1.6 : span * 0.55;
            chartRef.current.timeScale().setVisibleLogicalRange({
              from: center - nextSpan / 2,
              to: center + nextSpan / 2,
            });
          }
        }
        return;
      }

      // Cursor click on empty chart deselects drawing & dismisses temp measure (only when pointerdown actually started on empty chart)
      if (activeTool === 'cursor') {
        if (session) {
          const moved = Math.hypot(e.clientX - session.startClientX, e.clientY - session.startClientY);
          if (moved < 6) {
            setSelectedDrawingId(null);
            setTempMeasureDrawing(null);
          }
        }
        return;
      }

      if (drawingsLocked || !onAddDrawing) return;
      const toolKey = activeTool as ActiveDrawingTool;
      const toolMeta = DRAWING_TOOL_META[toolKey];

      // 1. Freehand Brush / Highlighter
      if (toolMeta.interaction === 'freehand') {
        const stroke = brushDraftPoints.length > 1 ? brushDraftPoints : [resolved.anchor];
        if (stroke.length >= 2) {
          const created = createConfiguredDrawing(toolKey, {
            p1: stroke[0],
            p2: stroke[stroke.length - 1],
            points: stroke,
          });
          onAddDrawing(created);
          setSelectedDrawingId(created.id);
          finalizeTool();
        }
        setBrushDraftPoints([]);
        return;
      }

      // 2. Single-Click Tools (H-Line, H-Ray, V-Line, Cross, Price Label, Marker, Text, Long/Short Pos)
      if (toolMeta.interaction === 'single') {
        if (toolKey === 'text') {
          setTextDraft({
            p1: resolved.anchor,
            x: resolved.x,
            y: resolved.y,
            value: '',
            tool: 'text',
          });
          return;
        }
        if (toolKey === 'long_pos' || toolKey === 'short_pos') {
          const created = buildPositionDrawing(toolKey, resolved.anchor);
          onAddDrawing(created);
          setSelectedDrawingId(created.id);
          finalizeTool();
          return;
        }
        const created = createConfiguredDrawing(toolKey, { p1: resolved.anchor });
        onAddDrawing(created);
        setSelectedDrawingId(created.id);
        finalizeTool();
        return;
      }

      // 3. Two-Point Tools (Intentional Press-Drag-Release OR Click-Move-Click)
      if (toolMeta.interaction === 'two_point') {
        const commitTwoPoint = (p1: AnchorPoint, p2: AnchorPoint) => {
          if (toolKey === 'ruler') {
            // Measure tool is temporary (like TradingView) — never pollutes saved drawings!
            setTempMeasureDrawing(
              createConfiguredDrawing('ruler', { p1, p2 }),
            );
            setPendingPoints([]);
            finalizeTool();
            return;
          }
          if (toolKey === 'callout') {
            const boxX = anchorTimeToX(p2.time) ?? resolved.x;
            const boxY = anchorPriceToY(p2.price) ?? resolved.y;
            setPendingPoints([]);
            setTextDraft({
              p1,
              p2,
              x: boxX,
              y: boxY,
              value: '',
              tool: 'callout',
            });
            return;
          }
          const created = createConfiguredDrawing(toolKey, { p1, p2 });
          onAddDrawing(created);
          setSelectedDrawingId(created.id);
          setPendingPoints([]);
          finalizeTool();
        };

        if (session?.isDragging) {
          commitTwoPoint(session.startAnchor, resolved.anchor);
          return;
        }
        if (pendingPoints.length === 0) {
          setPendingPoints([resolved.anchor]);
        } else {
          commitTwoPoint(pendingPoints[0], resolved.anchor);
        }
        return;
      }

      // 4. Three-Point Tools (Parallel Channel & Trend-Based Fib Extension)
      if (toolMeta.interaction === 'three_point') {
        if (pendingPoints.length < 2) {
          setPendingPoints([...pendingPoints, resolved.anchor]);
        } else {
          const [p1, p2] = pendingPoints;
          const created = createConfiguredDrawing(toolKey, { p1, p2, p3: resolved.anchor });
          onAddDrawing(created);
          setSelectedDrawingId(created.id);
          setPendingPoints([]);
          finalizeTool();
        }
        return;
      }

      // 5. Five-Point Tool (XABCD Harmonic Pattern)
      if (toolMeta.interaction === 'five_point') {
        const nextPts = [...pendingPoints, resolved.anchor];
        if (nextPts.length < 5) {
          setPendingPoints(nextPts);
        } else {
          const created = createConfiguredDrawing('pattern', {
            p1: nextPts[0],
            p2: nextPts[4],
            points: nextPts,
          });
          onAddDrawing(created);
          setSelectedDrawingId(created.id);
          setPendingPoints([]);
          finalizeTool();
        }
        return;
      }

      // 6. Variable Multi-Point Tool (Path — finishes on Double-Click, Enter, or Right-Click)
      if (toolMeta.interaction === 'multi_point') {
        setPendingPoints((prev) => {
          const last = prev[prev.length - 1];
          // Avoid duplicate vertex from the 2nd click of a double-click
          if (last && last.time === resolved.anchor.time && Math.abs(last.price - resolved.anchor.price) < minMove * 2) {
            return prev;
          }
          return [...prev, resolved.anchor];
        });
      }
    },
    [
      chartMode,
      editPreview,
      onUpdateDrawing,
      drawingsLocked,
      activeTool,
      replaySelecting,
      pendingPoints,
      resolveAnchorFromClient,
      onSelectReplayStartTime,
      setSelectedDrawingId,
      onAddDrawing,
      brushDraftPoints,
      createConfiguredDrawing,
      finalizeTool,
      buildPositionDrawing,
      anchorTimeToX,
      anchorPriceToY,
      minMove,
    ],
  );

  // Merge active edit preview cleanly into rendered drawings list + include temporary measure tool if active
  const renderedDrawings = useMemo(() => {
    if (chartMode !== 'strategy') return [];
    const list = symbolDrawings.map((d) => (editPreview && editPreview.id === d.id ? editPreview : d));
    if (tempMeasureDrawing) list.push(tempMeasureDrawing);
    return list;
  }, [chartMode, symbolDrawings, editPreview, tempMeasureDrawing]);

  // Live rubber-band draft drawing for 2-point, 3-point, 5-point, multi-point & freehand tools
  const draftDrawing = useMemo<ChartDrawing | null>(() => {
    if (chartMode !== 'strategy' || activeTool === 'cursor' || activeTool === 'zoom') return null;
    const toolKey = activeTool as ActiveDrawingTool;
    const defaults = getEffectiveToolDefaults(toolKey, darkMode);

    if ((toolKey === 'brush' || toolKey === 'highlighter') && brushDraftPoints.length >= 2) {
      return {
        ...defaults,
        id: 'draft-preview',
        symbol,
        tool: toolKey,
        p1: brushDraftPoints[0],
        p2: brushDraftPoints[brushDraftPoints.length - 1],
        points: brushDraftPoints,
        color: defaults.color ?? '#2962FF',
      };
    }

    if (dragPreview) {
      return {
        ...defaults,
        id: 'draft-preview',
        symbol,
        tool: toolKey,
        p1: dragPreview.p1,
        p2: dragPreview.p2,
        color: defaults.color ?? '#2962FF',
      };
    }

    if (pendingPoints.length > 0 && cursorAnchor) {
      const toolMeta = DRAWING_TOOL_META[toolKey];
      if (toolMeta.interaction === 'three_point') {
        if (pendingPoints.length === 1) {
          return {
            ...defaults,
            id: 'draft-preview',
            symbol,
            tool: toolKey === 'channel' ? 'trendline' : toolKey,
            p1: pendingPoints[0],
            p2: cursorAnchor,
            color: defaults.color ?? '#2962FF',
          };
        }
        return {
          ...defaults,
          id: 'draft-preview',
          symbol,
          tool: toolKey,
          p1: pendingPoints[0],
          p2: pendingPoints[1],
          p3: cursorAnchor,
          color: defaults.color ?? '#2962FF',
        };
      }
      if (toolMeta.interaction === 'five_point' || toolMeta.interaction === 'multi_point') {
        const pts = [...pendingPoints, cursorAnchor];
        return {
          ...defaults,
          id: 'draft-preview',
          symbol,
          tool: toolKey,
          p1: pts[0],
          p2: pts[pts.length - 1],
          points: pts,
          color: defaults.color ?? '#2962FF',
        };
      }
      return {
        ...defaults,
        id: 'draft-preview',
        symbol,
        tool: toolKey,
        p1: pendingPoints[0],
        p2: cursorAnchor,
        color: defaults.color ?? '#2962FF',
      };
    }

    return null;
  }, [chartMode, activeTool, darkMode, brushDraftPoints, symbol, dragPreview, pendingPoints, cursorAnchor]);

  // Synchronize native TradingView Price Axis & Time Axis highlight pills via LWC ISeriesPrimitive
  useEffect(() => {
    axisBadgesGetterRef.current = {
      price: () => {
        const badges: AxisBadgeItem[] = [];
        const addPrice = (price: number, backColor: string, textColor = '#FFFFFF') => {
          const coord = anchorPriceToY(price);
          if (coord !== null) {
            badges.push({ coordinate: coord, text: fmtPrice(price, precision), backColor, textColor });
          }
        };
        for (const d of renderedDrawings) {
          const isSelected = d.id === selectedDrawingId;
          if (
            (d.tool === 'horizontal' || d.tool === 'horizontal_ray' || d.tool === 'cross_line') &&
            d.showPriceLabel !== false
          ) {
            addPrice(d.p1.price, d.color);
          } else if (isSelected) {
            if (d.tool === 'long_pos' || d.tool === 'short_pos') {
              const m = resolvePositionMetrics(d, barStepSec, minMove);
              addPrice(m.entryPrice, '#434651');
              addPrice(m.targetPrice, d.profitColor ?? '#089981');
              addPrice(m.stopPrice, d.stopColor ?? '#F23645');
            } else if (d.tool !== 'vertical') {
              addPrice(d.p1.price, '#2962FF');
              if (d.p2) addPrice(d.p2.price, '#2962FF');
              if (d.p3) addPrice(d.p3.price, '#2962FF');
            }
          }
        }
        // Active Position & Bracket Right-Axis Price Tags (TradingView style)
        for (const pos of activeOverlayPositions) {
          addPrice(pos.entryPrice, pos.side === 'LONG' ? '#2962FF' : '#F23645');
          if (pos.takeProfit > 0) addPrice(pos.takeProfit, '#089981');
          if (pos.stopLoss > 0) addPrice(pos.stopLoss, '#F23645');
        }
        for (const ord of symbolPendingOrders) {
          addPrice(ord.entryPrice, ord.side === 'LONG' ? '#2962FF' : '#F23645');
          if (ord.takeProfit > 0) addPrice(ord.takeProfit, '#089981');
          if (ord.stopLoss > 0) addPrice(ord.stopLoss, '#F23645');
        }
        return badges;
      },
      time: () => {
        const badges: AxisBadgeItem[] = [];
        const addTime = (t: number, backColor: string) => {
          const coord = anchorTimeToX(t);
          if (coord !== null) {
            badges.push({
              coordinate: coord,
              text: formatBarTime(t, timezoneRef.current, timeframe),
              backColor,
              textColor: '#FFFFFF',
            });
          }
        };
        for (const d of renderedDrawings) {
          const isSelected = d.id === selectedDrawingId;
          if ((d.tool === 'vertical' || d.tool === 'cross_line') && d.showPriceLabel !== false) {
            addTime(d.p1.time, d.color);
          } else if (isSelected && d.tool !== 'horizontal') {
            addTime(d.p1.time, '#2962FF');
            if (d.p2) addTime(d.p2.time, '#2962FF');
          }
        }
        return badges;
      },
    };
    axisPrimitiveRef.current?.requestRedraw();
  }, [
    renderedDrawings,
    selectedDrawingId,
    activeOverlayPositions,
    symbolPendingOrders,
    precision,
    barStepSec,
    minMove,
    timeframe,
    anchorPriceToY,
    anchorTimeToX,
  ]);

  const projectedZones = useMemo(() => {
    void renderTick;
    if (chartMode !== 'strategy' || !mainSeriesRef.current || priceActionAnalysis.zones.length === 0) {
      return [];
    }
    const ms = mainSeriesRef.current;
    const totalWidth = containerRef.current?.clientWidth ?? 800;
    const totalHeight = containerRef.current?.clientHeight ?? 420;
    const rightScaleWidth = Math.max(84, chartRef.current?.priceScale('right').width() || 84);
    const plotRight = Math.max(80, totalWidth - rightScaleWidth);
    let pane0Height = Math.max(100, totalHeight - 28);
    try {
      const p0 = chartRef.current?.paneSize(0);
      if (p0 && p0.height > 40) pane0Height = p0.height;
    } catch {
      // ignore
    }
    const plotBottom = pane0Height;
    const lastBarX = latestBar ? anchorTimeToX(latestBar.time) : null;
    const targetEndX = lastBarX !== null ? Math.max(lastBarX + 46, 120) : plotRight - 4;

    return priceActionAnalysis.zones
      .map((z) => {
        const rawX1 = anchorTimeToX(z.startTime);
        const yTop = ms.priceToCoordinate(z.topPrice);
        const yBot = ms.priceToCoordinate(z.bottomPrice);
        if (yTop == null || yBot == null) return null;
        const topRaw = Math.min(yTop, yBot);
        const botRaw = Math.max(yTop, yBot);
        if (botRaw < 0 || topRaw > plotBottom) return null;
        // Historical / invalidated / mitigated zones terminate cleanly at their exact endTime
        const rawEndX = z.endTime ? anchorTimeToX(z.endTime) : null;
        const x1 = rawX1 == null ? 0 : rawX1;
        const x2 = z.endTime && rawEndX !== null ? Math.max(x1 + 14, rawEndX) : Math.max(x1 + 16, targetEndX);
        if (rawX1 == null && z.endTime && rawEndX == null) return null;
        if (x2 < -100 || x1 > plotRight + 100) return null;
        const clippedX1 = Math.max(-40, x1);
        const clippedX2 = Math.min(plotRight + 40, x2);
        const zWidth = Math.max(4, clippedX2 - clippedX1);
        const height = Math.max(4, botRaw - topRaw);
        return {
          ...z,
          x: clippedX1,
          width: zWidth,
          y: topRaw,
          height,
          inWhitespace: lastBarX !== null && x2 - lastBarX >= 36,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
  }, [chartMode, renderTick, priceActionAnalysis.zones, anchorTimeToX, latestBar]);

  // Precise horizontal structure lines connecting originating swing point to confirmed break
  const projectedStructureLines = useMemo(() => {
    void renderTick;
    if (chartMode !== 'strategy' || !mainSeriesRef.current || priceActionAnalysis.structureLines.length === 0) {
      return [];
    }
    const ms = mainSeriesRef.current;
    const totalWidth = containerRef.current?.clientWidth ?? 800;
    const rightScaleWidth = Math.max(84, chartRef.current?.priceScale('right').width() || 84);
    const plotRight = Math.max(80, totalWidth - rightScaleWidth);

    return priceActionAnalysis.structureLines
      .map((ev) => {
        const x1 = anchorTimeToX(ev.swingTime);
        const x2 = anchorTimeToX(ev.breakBarTime);
        const y = ms.priceToCoordinate(ev.levelPrice);
        if (y == null || x2 == null) return null;
        const startX = x1 == null ? Math.max(0, x2 - 90) : x1;
        if (Math.max(startX, x2) < -60 || Math.min(startX, x2) > plotRight + 60) return null;
        if (Math.abs(x2 - startX) < 6) return null;
        const isBull = ev.direction === 'bull';
        const isExternal = ev.tier === 'external' && !ev.isInternalShift;
        const tfTag = ev.timeframe !== timeframe ? `${formatTimeframeBadge(ev.timeframe)} ` : '';
        const text =
          ev.kind === 'CHOCH' && ev.isInternalShift
            ? `${tfTag}CHoCH (Int)`
            : ev.kind === 'INTERNAL_SHIFT'
              ? `${tfTag}Shift`
              : `${tfTag}${ev.kind}`;
        return {
          id: ev.id,
          x1: startX,
          x2,
          y,
          text,
          isBull,
          isExternal,
          isInternalShift: ev.isInternalShift,
          explanation: ev.explanation,
          color:
            ev.kind === 'CHOCH' || ev.kind === 'INTERNAL_SHIFT'
              ? isExternal
                ? '#7C3AED'
                : '#94A3B8'
              : ev.kind === 'MSS'
                ? '#0D9488'
                : isBull
                  ? '#059669'
                  : '#DC2626',
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
  }, [chartMode, renderTick, priceActionAnalysis.structureLines, anchorTimeToX, timeframe]);

  // Automatic TradingView Long/Short Position Tool boxes bound 1:1 to canonical backtestTrades
  const projectedTradePositions = useMemo(() => {
    void renderTick;
    if (
      chartMode !== 'strategy' ||
      !mtfLayers.executedTrades ||
      !mainSeriesRef.current ||
      backtestTrades.length === 0
    ) {
      return [];
    }
    const ms = mainSeriesRef.current;
    const totalWidth = containerRef.current?.clientWidth ?? 800;
    const rightScaleWidth = Math.max(84, chartRef.current?.priceScale('right').width() || 84);
    const plotRight = Math.max(80, totalWidth - rightScaleWidth);

    return backtestTrades
      .map((t) => {
        const x1 = anchorTimeToX(t.entryTime);
        const x2Raw = anchorTimeToX(t.exitTime);
        const yEntry = ms.priceToCoordinate(t.entryPrice);
        const ySl = ms.priceToCoordinate(t.stopLoss);
        const yTp = ms.priceToCoordinate(t.takeProfit);
        if (x1 == null || yEntry == null || ySl == null || yTp == null) return null;
        const x2 = x2Raw == null ? Math.min(plotRight - 8, x1 + 48) : Math.max(x1 + 14, x2Raw);
        if (x2 < -100 || x1 > plotRight + 100) return null;
        return {
          trade: t,
          x: x1,
          width: Math.max(18, x2 - x1),
          yEntry,
          tpTop: Math.min(yEntry, yTp),
          tpHeight: Math.max(2, Math.abs(yTp - yEntry)),
          slTop: Math.min(yEntry, ySl),
          slHeight: Math.max(2, Math.abs(ySl - yEntry)),
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
  }, [chartMode, renderTick, mtfLayers.executedTrades, backtestTrades, anchorTimeToX]);

  // Automatic TradingView Long/Short Position Tool boxes bound 1:1 to live ReplayTrades
  // (skips trades that already have an interactive Long/Short Position drawing rendered in DrawingSvgLayer to prevent overlapping labels!)
  const projectedReplayPositions = useMemo(() => {
    void renderTick;
    if (!replayActive || !mainSeriesRef.current || replayTrades.length === 0) {
      return [];
    }
    const drawnIds = new Set(
      drawings
        .filter((d) => d.symbol === symbol && (d.tool === 'long_pos' || d.tool === 'short_pos'))
        .map((d) => d.id),
    );
    const ms = mainSeriesRef.current;
    const totalWidth = containerRef.current?.clientWidth ?? 800;
    const rightScaleWidth = Math.max(84, chartRef.current?.priceScale('right').width() || 84);
    const plotRight = Math.max(80, totalWidth - rightScaleWidth);
    const lastVisibleTime = bars.length > 0 ? bars[bars.length - 1].time : null;

    return replayTrades
      .map((rt) => {
        if (rt.linkedDrawingId && drawnIds.has(rt.linkedDrawingId)) return null;
        if (!rt.stopLoss || !rt.takeProfit) return null;
        const x1 = anchorTimeToX(rt.entryTime);
        const endTime = rt.status === 'CLOSED' && rt.exitTime ? rt.exitTime : lastVisibleTime;
        const x2Raw = endTime ? anchorTimeToX(endTime) : null;
        const yEntry = ms.priceToCoordinate(rt.entryPrice);
        const ySl = ms.priceToCoordinate(rt.stopLoss);
        const yTp = ms.priceToCoordinate(rt.takeProfit);
        if (x1 == null || yEntry == null || ySl == null || yTp == null) return null;
        const x2 = x2Raw == null ? Math.min(plotRight - 8, x1 + 48) : Math.max(x1 + 26, x2Raw);
        if (x2 < -100 || x1 > plotRight + 100) return null;
        return {
          trade: rt,
          x: x1,
          width: Math.max(26, x2 - x1),
          yEntry,
          tpTop: Math.min(yEntry, yTp),
          tpHeight: Math.max(3, Math.abs(yTp - yEntry)),
          slTop: Math.min(yEntry, ySl),
          slHeight: Math.max(3, Math.abs(ySl - yEntry)),
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
  }, [replayActive, renderTick, replayTrades, bars, anchorTimeToX, drawings, symbol]);

  // Precompute session bar groups ONCE per bars/symbol/timeframe change (never per pan/zoom frame!)
  const sessionGroups = useMemo(() => {
    const isIntraday = !['1d', '1w', '1M', '3M', '6M', '12M'].includes(timeframe);
    if (
      chartMode !== 'strategy' ||
      !appearance.showSessionMarkers ||
      !isIntraday ||
      bars.length < 2
    ) {
      return [] as Array<{
        key: string;
        defId: TradingSessionId;
        label: string;
        labelColorDark: string;
        labelColorLight: string;
        fillDark: string;
        fillLight: string;
        firstIdx: number;
        lastIdx: number;
        firstTime: number;
        bars: OHLCVBar[];
      }>;
    }

    const allowWeekend = symbol.startsWith('CRYPTO:');
    // Scan up to the latest 4500 intraday bars so history stays rich while keeping initial compute under a few ms
    const startOffset = Math.max(0, bars.length - 4500);
    const sessionDefs: Array<{
      id: TradingSessionId;
      label: string;
      exchangeTimeZone: string;
      labelColorDark: string;
      labelColorLight: string;
      fillDark: string;
      fillLight: string;
    }> = [
      {
        id: 'asian',
        label: MARKET_SESSION_RULES.asian.label,
        exchangeTimeZone: MARKET_SESSION_RULES.asian.exchangeTimeZone,
        labelColorDark: '#60A5FA',
        labelColorLight: '#2563EB',
        fillDark: 'rgba(59, 130, 246, 0.24)',
        fillLight: 'rgba(59, 130, 246, 0.22)',
      },
      {
        id: 'london',
        label: MARKET_SESSION_RULES.london.label,
        exchangeTimeZone: MARKET_SESSION_RULES.london.exchangeTimeZone,
        labelColorDark: '#2DD4BF',
        labelColorLight: '#0F766E',
        fillDark: 'rgba(20, 184, 166, 0.26)',
        fillLight: 'rgba(13, 148, 136, 0.26)',
      },
      {
        id: 'new_york',
        label: MARKET_SESSION_RULES.new_york.label,
        exchangeTimeZone: MARKET_SESSION_RULES.new_york.exchangeTimeZone,
        labelColorDark: '#CBD5E1',
        labelColorLight: '#64748B',
        fillDark: 'rgba(148, 163, 184, 0.22)',
        fillLight: 'rgba(148, 163, 184, 0.20)',
      },
    ];

    const out: Array<{
      key: string;
      defId: TradingSessionId;
      label: string;
      labelColorDark: string;
      labelColorLight: string;
      fillDark: string;
      fillLight: string;
      firstIdx: number;
      lastIdx: number;
      firstTime: number;
      bars: OHLCVBar[];
    }> = [];

    for (const def of sessionDefs) {
      let group: OHLCVBar[] = [];
      let firstIdx = -1;
      let lastIdx = -1;
      let currentDay = '';

      const flush = () => {
        if (group.length >= 2) {
          out.push({
            key: `srange-${def.id}-${group[0].time}`,
            defId: def.id,
            label: def.label,
            labelColorDark: def.labelColorDark,
            labelColorLight: def.labelColorLight,
            fillDark: def.fillDark,
            fillLight: def.fillLight,
            firstIdx,
            lastIdx,
            firstTime: group[0].time,
            bars: group,
          });
        }
        group = [];
        firstIdx = -1;
        lastIdx = -1;
      };

      for (let i = startOffset; i < bars.length; i++) {
        const b = bars[i];
        if (isTimestampInSession(b.time, def.id, 'chart_box', allowWeekend)) {
          const dayKey = getZonedClockParts(b.time, def.exchangeTimeZone).dateKey;
          if (currentDay && dayKey !== currentDay) {
            flush();
          }
          currentDay = dayKey;
          if (firstIdx === -1) firstIdx = i;
          lastIdx = i;
          group.push(b);
        } else if (group.length > 0) {
          flush();
          currentDay = '';
        }
      }
      if (group.length > 0) flush();
    }

    return out;
  }, [chartMode, appearance.showSessionMarkers, timeframe, bars, symbol]);

  const sessionOverlays = useMemo(() => {
    void renderTick;
    const totalWidth = containerRef.current?.clientWidth ?? 800;
    const totalHeight = containerRef.current?.clientHeight ?? 420;
    const rightScaleWidth = Math.max(84, chartRef.current?.priceScale('right').width() || 84);
    const plotRight = Math.max(80, totalWidth - rightScaleWidth);
    let pane0Height = Math.max(100, totalHeight - 28);
    try {
      const p0 = chartRef.current?.paneSize(0);
      if (p0 && p0.height > 40) pane0Height = p0.height;
    } catch {
      // ignore
    }
    const plotBottom = pane0Height;

    if (chartMode !== 'strategy' || !mainSeriesRef.current || !chartRef.current || sessionGroups.length === 0) {
      return {
        shapes: [] as Array<{
          key: string;
          d: string;
          centerX: number;
          labelY: number;
          width: number;
          labelColor: string;
          fill: string;
          label: string;
          tooltip: string;
        }>,
        plotRight,
        plotBottom,
      };
    }

    const ms = mainSeriesRef.current;
    let visFrom = 0;
    let visTo = bars.length;
    try {
      const vr = chartRef.current.timeScale().getVisibleLogicalRange();
      if (vr && Number.isFinite(vr.from) && Number.isFinite(vr.to)) {
        visFrom = vr.from - 4;
        visTo = vr.to + 4;
      }
    } catch {
      // fallback to full bounds check via anchorTimeToX
    }

    const shortTz = getShortTimezoneLabel(timezone);
    const shapes: Array<{
      key: string;
      d: string;
      centerX: number;
      labelY: number;
      width: number;
      labelColor: string;
      fill: string;
      label: string;
      tooltip: string;
    }> = [];

    for (const sg of sessionGroups) {
      // Instant O(1) viewport culling — skips hundreds of off-screen historical sessions!
      if (sg.lastIdx < visFrom || sg.firstIdx > visTo) continue;

      const group = sg.bars;
      const upperPts: Array<{ x: number; y: number }> = [];
      const lowerPts: Array<{ x: number; y: number }> = [];
      let runHi = -Infinity;
      let runLo = Infinity;
      let minTopY = Infinity;
      let maxBotY = -Infinity;

      for (let i = 0; i < group.length; i++) {
        const b = group[i];
        const x = anchorTimeToX(b.time);
        if (x == null) continue;
        if (b.high > runHi) runHi = b.high;
        if (b.low < runLo) runLo = b.low;
        const yHi = ms.priceToCoordinate(runHi);
        const yLo = ms.priceToCoordinate(runLo);
        if (yHi == null || yLo == null) continue;
        if (yHi < minTopY) minTopY = yHi;
        if (yLo > maxBotY) maxBotY = yLo;

        if (upperPts.length > 0) {
          const prevTop = upperPts[upperPts.length - 1].y;
          const prevBot = lowerPts[lowerPts.length - 1].y;
          if (Math.abs(yHi - prevTop) > 0.5) upperPts.push({ x, y: prevTop });
          if (Math.abs(yLo - prevBot) > 0.5) lowerPts.push({ x, y: prevBot });
        }
        upperPts.push({ x, y: yHi });
        lowerPts.push({ x, y: yLo });
      }

      if (upperPts.length >= 2 && lowerPts.length >= 2) {
        const rawLeft = upperPts[0].x;
        const rawRight = upperPts[upperPts.length - 1].x;
        const width = rawRight - rawLeft;
        const visibleLeft = Math.max(0, rawLeft);
        const visibleRight = Math.min(plotRight, rawRight);
        const visibleWidth = visibleRight - visibleLeft;

        if (width >= 10 && visibleWidth > 0 && minTopY < plotBottom && maxBotY > 0) {
          const topSegment = upperPts
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' ');
          const botSegment = [...lowerPts]
            .reverse()
            .map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' ');
          const localWin = getSessionLocalWindowLabel(sg.defId, timezone, 'chart_box', sg.firstTime);
          shapes.push({
            key: sg.key,
            d: `${topSegment} ${botSegment} Z`,
            centerX: Math.max(28, Math.min(plotRight - 28, visibleLeft + visibleWidth / 2)),
            labelY: Math.max(38, Math.min(plotBottom - 8, minTopY - 6)),
            width: visibleWidth,
            labelColor: darkMode ? sg.labelColorDark : sg.labelColorLight,
            fill: darkMode ? sg.fillDark : sg.fillLight,
            label: sg.label,
            tooltip: `${sg.label} (${localWin} ${shortTz})`,
          });
        }
      }
    }

    return {
      shapes,
      plotRight,
      plotBottom,
    };
  }, [chartMode, sessionGroups, bars.length, darkMode, timezone, anchorTimeToX, renderTick]);

  // Project TradingView-style Session / Asian Range / Killzone / ORB indicator boxes & extended H/L rays into Pane 0
  const projectedStudyBoxes = useMemo(() => {
    void renderTick;
    if (chartMode !== 'strategy' || !mainSeriesRef.current || !chartRef.current) return [];
    const ms = mainSeriesRef.current;
    const plotRight = sessionOverlays.plotRight;
    const plotBottom = sessionOverlays.plotBottom;
    const out: Array<{
      id: string;
      x1: number;
      x2: number;
      extX: number | null;
      yTop: number;
      yBot: number;
      yMid: number | null;
      label: string;
      highTag?: string;
      lowTag?: string;
      fillColor: string;
      borderColor: string;
      labelColor: string;
      showMidline?: boolean;
      fullHeightBg?: boolean;
    }> = [];

    for (const study of liveCustomStudies) {
      if (!study.boxes || study.boxes.length === 0) continue;
      for (const bx of study.boxes) {
        const x1Raw = anchorTimeToX(bx.startTime);
        const x2Raw = anchorTimeToX(bx.endTime);
        if (x1Raw == null && x2Raw == null) continue;
        const x1 = x1Raw ?? Math.max(-20, (x2Raw ?? 0) - 40);
        const x2 = Math.max(x1 + 6, (x2Raw ?? x1) + 6);
        const extRaw = bx.extendToTime ? anchorTimeToX(bx.extendToTime) : null;
        const extX = extRaw != null && extRaw > x2 ? extRaw : null;
        const maxRight = extX ?? x2;
        if (maxRight < -20 || x1 > plotRight + 20) continue;

        if (bx.fullHeightBg) {
          out.push({
            id: `${study.id}-${bx.id}`,
            x1,
            x2,
            extX: null,
            yTop: 0,
            yBot: plotBottom,
            yMid: null,
            label: bx.label,
            fillColor: bx.fillColor,
            borderColor: 'transparent',
            labelColor: bx.labelColor,
            fullHeightBg: true,
          });
          continue;
        }

        const yTop = ms.priceToCoordinate(bx.high);
        const yBot = ms.priceToCoordinate(bx.low);
        if (yTop == null || yBot == null) continue;
        const top = Math.min(yTop, yBot);
        const bot = Math.max(yTop, yBot);
        if (bot < 0 || top > plotBottom) continue;
        const yMid =
          bx.showMidline && typeof bx.mid === 'number'
            ? ms.priceToCoordinate(bx.mid)
            : null;
        out.push({
          id: `${study.id}-${bx.id}`,
          x1,
          x2,
          extX,
          yTop: top,
          yBot: bot,
          yMid: yMid != null && Number.isFinite(yMid) ? yMid : null,
          label: bx.label,
          highTag: bx.highTag,
          lowTag: bx.lowTag,
          fillColor: bx.fillColor,
          borderColor: bx.borderColor,
          labelColor: bx.labelColor,
          showMidline: bx.showMidline,
          fullHeightBg: false,
        });
      }
    }
    return out;
  }, [chartMode, renderTick, liveCustomStudies, anchorTimeToX, sessionOverlays.plotRight, sessionOverlays.plotBottom]);

  const projectedBacktestLines = useMemo(() => {
    void renderTick;
    if (chartMode !== 'strategy' || !mainSeriesRef.current || backtestTrades.length === 0) {
      return [];
    }
    const ms = mainSeriesRef.current;
    const totalWidth = containerRef.current?.clientWidth ?? 800;
    const rightScaleWidth = Math.min(88, Math.max(66, chartRef.current?.priceScale('right').width() || 74));
    const plotRight = Math.max(80, totalWidth - rightScaleWidth);

    return backtestTrades
      .slice(-80)
      .map((bt) => {
        const x1 = anchorTimeToX(bt.entryTime);
        const y1 = ms.priceToCoordinate(bt.entryPrice);
        const x2 = anchorTimeToX(bt.exitTime);
        const y2 = ms.priceToCoordinate(bt.exitPrice);
        if (x1 == null || y1 == null || x2 == null || y2 == null) return null;
        if ((x1 < -20 && x2 < -20) || (x1 > plotRight + 20 && x2 > plotRight + 20)) return null;
        return {
          id: bt.id,
          x1,
          y1,
          x2,
          y2,
          isWin: bt.pnl >= 0,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);
  }, [chartMode, renderTick, backtestTrades, anchorTimeToX]);

  const activeSessionLabel = displayBar
    ? detectSessionAtTime(displayBar.time, symbol.startsWith('CRYPTO:'))
    : 'off_hours';
  const shortTicker = symbol.split(':')[1] || symbol;
  const isForexOrMetal = symbol.startsWith('FX_IDC:') || symbol.startsWith('METALS:');

  const selectedDrawing = useMemo(
    () => (selectedDrawingId ? symbolDrawings.find((d) => d.id === selectedDrawingId) ?? null : null),
    [selectedDrawingId, symbolDrawings],
  );

  const settingsDrawing = useMemo(
    () => (settingsDrawingId ? drawings.find((d) => d.id === settingsDrawingId) ?? null : null),
    [settingsDrawingId, drawings],
  );

  // Live two-line Current Price + Countdown Pill Y-coordinate on right price scale (clamped to Pane 0)
  const latestPriceBadgeY = useMemo(() => {
    void renderTick;
    if (!latestBar || !mainSeriesRef.current || chartMode !== 'strategy') return null;
    const coord = mainSeriesRef.current.priceToCoordinate(latestBar.close);
    if (coord == null || !Number.isFinite(coord)) return null;
    let pane0H = (containerRef.current?.clientHeight ?? 400) - 28;
    try {
      const p0 = chartRef.current?.paneSize(0);
      if (p0 && p0.height > 40) pane0H = p0.height;
    } catch {
      // ignore
    }
    const maxH = pane0H - 20;
    if (coord < 16 || coord > maxH) return null;
    return Number(coord);
  }, [latestBar, renderTick, chartMode]);

  // Compute pixel top offset for each native oscillator sub-pane legend
  const subPaneLegendLayouts = useMemo(() => {
    void renderTick;
    if (chartMode !== 'strategy' || !chartRef.current || subPaneStudies.length === 0) return [];
    const layouts: Array<{ study: ComputedCustomStudy; top: number }> = [];
    try {
      let yOffset = chartRef.current.paneSize(0).height || 0;
      for (let i = 0; i < subPaneStudies.length; i++) {
        const paneIdx = i + 1;
        const size = chartRef.current.paneSize(paneIdx);
        if (size && size.height > 24) {
          layouts.push({ study: subPaneStudies[i], top: yOffset + 6 });
          yOffset += size.height;
        }
      }
    } catch {
      // ignore transient pane queries
    }
    return layouts;
  }, [chartMode, renderTick, subPaneStudies]);

  const formatStudyReadoutVal = useCallback(
    (study: ComputedCustomStudy, val: number): string => {
      if (!Number.isFinite(val)) return '—';
      if (study.overlay) return fmtPrice(val, precision);
      const abs = Math.abs(val);
      if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(2)}M`;
      if (abs >= 10_000) return `${(val / 1_000).toFixed(1)}K`;
      if (abs < 0.1 && abs > 0) return val.toFixed(5);
      return val.toFixed(2);
    },
    [precision],
  );

  const getStudyPlotValueAtDisplayBar = useCallback(
    (data: Array<{ time: number; value: number }>, targetTime?: number): number | null => {
      if (data.length === 0) return null;
      if (!targetTime) return data[data.length - 1].value;
      // Binary search for exact or nearest preceding timestamp
      let lo = 0;
      let hi = data.length - 1;
      let best = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (data[mid].time === targetTime) return data[mid].value;
        if (data[mid].time < targetTime) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      return best >= 0 ? data[best].value : null;
    },
    [],
  );

  const historySpanLabel = useMemo(() => {
    if (bars.length < 2) return '';
    const y0 = new Date(bars[0].time * 1000).getUTCFullYear();
    const y1 = new Date(bars[bars.length - 1].time * 1000).getUTCFullYear();
    return y0 === y1 ? `${y0} (${bars.length.toLocaleString()} bars)` : `${y0}–${y1} (${bars.length.toLocaleString()} bars)`;
  }, [bars]);

  return (
    <div className="relative w-full h-full flex flex-col bg-white dark:bg-[#131722] select-none overflow-hidden">
      {chartMode === 'strategy' ? (
        <>
          <div
            ref={canvasWrapperRef}
            className={`group/chart relative flex-1 min-h-[180px] w-full overflow-hidden touch-none ${
              replaySelecting || (activeTool !== 'cursor' && activeTool !== 'zoom')
                ? 'cursor-crosshair'
                : activeTool === 'zoom'
                  ? 'cursor-zoom-in'
                  : ''
            }`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onDoubleClick={handleCanvasDoubleClick}
            onContextMenu={handleContextMenu}
            onWheel={scheduleOverlaySync}
          >
            {/* Optional Subtle Symbol Watermark (Customizable color & opacity) */}
            {appearance.showWatermark && (
              <div
                className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center select-none pr-16 pb-6"
                style={{
                  opacity: appearance.watermarkOpacity ?? (darkMode ? 0.06 : 0.05),
                  color: appearance.watermarkColor || (darkMode ? '#FFFFFF' : '#131722'),
                }}
              >
                <div className="text-5xl sm:text-7xl font-bold tracking-tight">
                  {shortTicker} {TIMEFRAME_SHORT_LABELS[timeframe] || timeframe.toUpperCase()}
                </div>
                {symbolDescription && (
                  <div className="text-lg sm:text-2xl font-medium mt-1">
                    {symbolDescription}
                  </div>
                )}
              </div>
            )}

            {/* Loading earlier history indicator while scrolling left */}
            {loadingMoreHistory && (
              <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-30 px-2.5 py-1 rounded-full bg-white/95 dark:bg-[#1E222D]/95 border border-[#E0E3EB] dark:border-[#2A2E39] shadow-sm text-[11px] font-medium text-[#2962FF] flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#2962FF] animate-pulse" />
                Loading earlier history…
              </div>
            )}

            {/* TradingView Supercharts Top-Left Legend (Exact Layout — No Emblem) */}
            {displayBar && (
              <div className="pointer-events-none absolute top-2 left-2.5 z-20 max-w-[calc(100%-86px)] flex flex-col gap-1">
                {/* Row 1: Circular Symbol Icon · Name · Timeframe · Exchange · Status Dot · OHLC */}
                <div className="flex flex-wrap items-center gap-1.5 leading-none">
                  <div className="inline-flex items-center gap-1.5 text-[15px] font-normal text-[#131722] dark:text-[#D1D4DC]">
                    <SymbolBadge symbol={symbol} size="sm" />
                    <span className="font-medium truncate max-w-[165px] sm:max-w-none">
                      <span className="sm:hidden">{shortTicker}</span>
                      <span className="hidden sm:inline">{symbolDescription || symbol}</span>
                    </span>
                    <span className="text-[#787B86]">·</span>
                    <span className="font-normal">
                      {timeframe === '1d'
                        ? '1D'
                        : timeframe === '1w'
                          ? '1W'
                          : TIMEFRAME_SHORT_LABELS[timeframe] || timeframe.toUpperCase()}
                    </span>
                    <span className="hidden sm:inline text-[#787B86]">·</span>
                    <span className="hidden sm:inline text-[#131722] dark:text-[#D1D4DC]">
                      {exchange || activeSessionLabel.replace('_', ' ')}
                    </span>
                  </div>

                  {!compact && (
                    <AssetBrokersPopover
                      symbol={symbol}
                      symbolDescription={symbolDescription}
                      market={symbolMarket}
                      instrumentType={symbolInstrumentType}
                      brokers={brokers}
                      selectedBrokerId={selectedBrokerId}
                      userRegion={userRegion}
                      userRegionLabel={userRegionLabel}
                      onSelectBrokerFeed={onSelectBrokerFeed}
                      onConnectBroker={onConnectBroker}
                      onOpenTradingPanel={onOpenTradingPanel}
                    />
                  )}

                  {chartStyle === 'heikin_ashi' && (
                    <span className="px-1 py-0.5 rounded bg-[#2962FF]/12 text-[#2962FF] text-[10px] font-semibold">
                      HA
                    </span>
                  )}
                  {chartStyle === 'baseline' && (
                    <span className="px-1 py-0.5 rounded bg-[#2962FF]/12 text-[#2962FF] text-[10px] font-semibold">
                      Baseline
                    </span>
                  )}

                  {replayActive ? (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2962FF]/15 text-[#2962FF] font-semibold text-[10px] tracking-wide shrink-0"
                      title="Bar Replay active"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#2962FF]" />
                      REPLAY
                    </span>
                  ) : marketStatus?.state === 'CLOSED' ? (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#B45309] dark:text-[#FBBF24] font-medium text-[10px] shrink-0"
                      title={`${marketStatus.reason}${marketStatus.nextChangeLabel ? ` · ${marketStatus.nextChangeLabel}` : ''}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
                      Closed
                    </span>
                  ) : marketStatus?.state === 'PRE_MARKET' || marketStatus?.state === 'AFTER_HOURS' ? (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#B45309] dark:text-[#FBBF24] font-medium text-[10px] shrink-0"
                      title={`${marketStatus.reason}${marketStatus.nextChangeLabel ? ` · ${marketStatus.nextChangeLabel}` : ''}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
                      {marketStatus.state === 'PRE_MARKET' ? 'Pre' : 'Post'}
                    </span>
                  ) : (
                    <span
                      className="w-4 h-4 rounded-full bg-[#089981]/15 inline-flex items-center justify-center shrink-0"
                      title={
                        dataProvenance
                          ? `${marketStatus?.label || 'Market'} Open · Feed: ${dataProvenance.provider} · History: ${historySpanLabel}`
                          : 'Market Open'
                      }
                    >
                      <span className="w-[7px] h-[7px] rounded-full bg-[#089981]" />
                    </span>
                  )}

                  {/* TradingView OHLC Readout (tabular-nums, real minus sign −) */}
                  {(() => {
                    const isUp = displayBar.close >= displayBar.open;
                    const chg = displayBar.close - displayBar.open;
                    const chgPct = displayBar.open ? (chg / displayBar.open) * 100 : 0;
                    const valCls = isUp ? 'text-[#089981]' : 'text-[#F23645]';
                    const sign = chg >= 0 ? '+' : '−';
                    return (
                      <span className="hidden lg:inline-flex items-center gap-1.5 ml-1 text-[12px] tabular-nums text-[#131722] dark:text-[#D1D4DC]">
                        <span>
                          O<span className={`ml-0.5 ${valCls}`}>{fmtPrice(displayBar.open, precision)}</span>
                        </span>
                        <span>
                          H<span className={`ml-0.5 ${valCls}`}>{fmtPrice(displayBar.high, precision)}</span>
                        </span>
                        <span>
                          L<span className={`ml-0.5 ${valCls}`}>{fmtPrice(displayBar.low, precision)}</span>
                        </span>
                        <span>
                          C<span className={`ml-0.5 ${valCls}`}>{fmtPrice(displayBar.close, precision)}</span>
                        </span>
                        <span className={valCls}>
                          {sign}
                          {fmtPrice(Math.abs(chg), precision)} ({sign}
                          {Math.abs(chgPct).toFixed(2)}%)
                        </span>
                      </span>
                    );
                  })()}
                </div>

                {/* Row 2: TradingView Exact Stacked SELL / Spread / BUY Quick Order Boxes (works in Live AND Bar Replay!) */}
                {!compact && latestBar && onQuickOrder && appearance.showBuySellButtons !== false && (() => {
                  const isFx = symbol.startsWith('FX_IDC:');
                  const spread = isFx
                    ? Math.max(minMove * 3, latestBar.close * 0.00007)
                    : Math.max(minMove, latestBar.close * 0.0001);
                  const bid = latestBar.close - spread / 2;
                  const ask = latestBar.close + spread / 2;
                  const bidParts = splitPricePipette(bid, precision, isFx);
                  const askParts = splitPricePipette(ask, precision, isFx);
                  const spreadDisplay = isFx
                    ? (spread * (precision === 3 ? 100 : 10000)).toFixed(1)
                    : spread.toFixed(precision);

                  return (
                    <div className="pointer-events-auto inline-flex items-center gap-2 mt-0.5">
                      <button
                        type="button"
                        onClick={() => onQuickOrder('SHORT')}
                        title="Sell / Short order"
                        className="group/sell min-w-[68px] h-[34px] px-2 rounded-[6px] border border-[#F23645] bg-white/95 dark:bg-[#131722]/95 hover:bg-[#F23645] text-[#F23645] hover:text-white transition-colors flex flex-col items-center justify-center leading-tight tabular-nums cursor-pointer"
                      >
                        <span className="text-[12.5px] font-semibold tracking-tight">
                          {bidParts.main}
                          {bidParts.pipette && (
                            <sup className="text-[9px] font-semibold ml-[0.5px]">{bidParts.pipette}</sup>
                          )}
                        </span>
                        <span className="text-[9px] font-medium tracking-wider uppercase opacity-90">
                          SELL
                        </span>
                      </button>

                      <span className="text-[10.5px] tabular-nums text-[#787B86] dark:text-[#9598A1] min-w-[20px] text-center">
                        {spreadDisplay}
                      </span>

                      <button
                        type="button"
                        onClick={() => onQuickOrder('LONG')}
                        title="Buy / Long order"
                        className="group/buy min-w-[68px] h-[34px] px-2 rounded-[6px] border border-[#2962FF] bg-white/95 dark:bg-[#131722]/95 hover:bg-[#2962FF] text-[#2962FF] hover:text-white transition-colors flex flex-col items-center justify-center leading-tight tabular-nums cursor-pointer"
                      >
                        <span className="text-[12.5px] font-semibold tracking-tight">
                          {askParts.main}
                          {askParts.pipette && (
                            <sup className="text-[9px] font-semibold ml-[0.5px]">{askParts.pipette}</sup>
                          )}
                        </span>
                        <span className="text-[9px] font-medium tracking-wider uppercase opacity-90">
                          BUY
                        </span>
                      </button>
                    </div>
                  );
                })()}

                {/* Row 3+: Volume & Interactive Per-Indicator Legend Rows (Eye / Settings / Delete on hover) */}
                {!compact && !legendCollapsed && (
                  <div className="flex flex-col items-start gap-0.5 mt-0.5">
                    {appearance.showVolume && (
                      <div className="pointer-events-auto group/vol inline-flex items-center gap-1.5 text-[12px] tabular-nums text-[#131722] dark:text-[#D1D4DC] px-1 py-0.5 -ml-1 rounded hover:bg-[#F0F3FA]/85 dark:hover:bg-[#2A2E39]/80 transition-colors">
                        <span>Vol</span>
                        <span className={displayBar.close >= displayBar.open ? 'text-[#089981]' : 'text-[#F23645]'}>
                          {displayBar.volume >= 1_000_000
                            ? `${(displayBar.volume / 1_000_000).toFixed(2)}M`
                            : displayBar.volume >= 1_000
                              ? `${(displayBar.volume / 1_000).toFixed(2)}K`
                              : Math.round(displayBar.volume).toLocaleString()}
                        </span>
                        {onUpdateAppearance && (
                          <button
                            type="button"
                            onClick={() => onUpdateAppearance({ showVolume: false })}
                            title="Hide Volume"
                            className="opacity-0 group-hover/vol:opacity-100 p-0.5 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white transition-opacity"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}

                    {activeIndicators
                      .filter((ind) => getIndicatorDefinition(ind.type).overlay || !ind.visible)
                      .map((ind) => {
                        const study = liveCustomStudies.find((s) => s.id === ind.id);
                        return (
                          <div
                            key={ind.id}
                            className="pointer-events-auto group/ind inline-flex items-center gap-1.5 text-[12px] tabular-nums px-1 py-0.5 -ml-1 rounded hover:bg-[#F0F3FA]/85 dark:hover:bg-[#2A2E39]/80 transition-colors"
                          >
                            <span
                              className={`text-[#131722] dark:text-[#D1D4DC] ${!ind.visible ? 'opacity-45 line-through' : ''}`}
                            >
                              {ind.label}
                            </span>
                            {ind.visible && study && (
                              <span className="inline-flex items-center gap-1.5">
                                {study.plots.slice(0, 4).map((pl) => {
                                  const val = getStudyPlotValueAtDisplayBar(pl.data, displayBar?.time);
                                  if (val === null) return null;
                                  return (
                                    <span key={pl.id} style={{ color: pl.color }}>
                                      {formatStudyReadoutVal(study, val)}
                                    </span>
                                  );
                                })}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-0.5 opacity-0 group-hover/ind:opacity-100 transition-opacity ml-1">
                              {onToggleIndicator && (
                                <button
                                  type="button"
                                  onClick={() => onToggleIndicator(ind.id)}
                                  title={ind.visible ? 'Hide indicator' : 'Show indicator'}
                                  className="p-0.5 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                                >
                                  {ind.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                                </button>
                              )}
                              {(onOpenIndicatorSettings || onOpenIndicatorsModal) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenIndicatorSettings
                                      ? onOpenIndicatorSettings(ind.id)
                                      : onOpenIndicatorsModal?.()
                                  }
                                  title="Indicator settings"
                                  className="p-0.5 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                                >
                                  <Settings className="w-3 h-3" />
                                </button>
                              )}
                              {onRemoveIndicator && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveIndicator(ind.id)}
                                  title="Remove indicator"
                                  className="p-0.5 rounded text-[#787B86] hover:text-[#F23645]"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          </div>
                        );
                      })}

                    {activeStrategy && (
                      <div
                        className="pointer-events-auto inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[11px] bg-white/85 dark:bg-[#131722]/85 border border-[#2962FF]/35 text-[#131722] dark:text-[#D1D4DC] w-fit max-w-[calc(100%-120px)]"
                        title={`Active Strategy Indicator: ${activeStrategy.name} (${activeStrategy.sourceLabel || activeStrategy.methodology})`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2962FF] shrink-0" />
                        <span className="font-semibold truncate max-w-[220px]">
                          {activeStrategy.name}
                        </span>
                        {hierarchicalAnalysis && (
                          <span className="font-mono text-[10px] text-[#787B86] whitespace-nowrap">
                            {hierarchicalAnalysis.hierarchy.summary} · {priceActionAnalysis.zones.length} Zones · {priceActionAnalysis.events.length} BOS/CHoCH
                          </span>
                        )}
                      </div>
                    )}

                    {studyReadouts.length > 0 && activeIndicators.length === 0 && (
                      <div className="hidden md:inline-flex items-center gap-2 text-[11.5px] tabular-nums text-[#787B86] dark:text-[#9598A1]">
                        {studyReadouts.slice(0, 4).map((sr) => (
                          <span key={sr.label} style={{ color: sr.color }}>
                            {sr.label} {sr.value}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Legend Collapse/Expand Chevron Button (matches TradingView's compact ^ pill) */}
                {!compact && (appearance.showVolume || activeIndicators.length > 0 || studyReadouts.length > 0) && (
                  <button
                    type="button"
                    onClick={() => setLegendCollapsed((v) => !v)}
                    title={legendCollapsed ? 'Show indicator legend' : 'Collapse indicator legend'}
                    className="pointer-events-auto mt-0.5 w-[26px] h-[18px] rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white/90 dark:bg-[#1E222D]/90 hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] text-[#787B86] hover:text-[#131722] dark:hover:text-white flex items-center justify-center transition-colors"
                  >
                    {legendCollapsed ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronUp className="w-3 h-3" />
                    )}
                  </button>
                )}
              </div>
            )}

            {/* Iconic TradingView Two-Line Current Price + Countdown Pill directly on the Right Price Scale */}
            {latestBar &&
              latestPriceBadgeY !== null &&
              barCountdown &&
              !replayActive &&
              appearance.showCountdown !== false && (
                <div
                  style={{ top: Math.max(8, latestPriceBadgeY - 17) }}
                  className={`pointer-events-none absolute right-0 z-30 min-w-[66px] px-1.5 py-[2px] rounded-l-[2px] text-white text-right leading-[1.15] tabular-nums shadow-sm ${
                    latestBar.close >= latestBar.open ? 'bg-[#089981]' : 'bg-[#F23645]'
                  }`}
                >
                  <div className="text-[11px] font-semibold">
                    {fmtPrice(latestBar.close, precision)}
                  </div>
                  <div className="text-[10px] opacity-95 font-normal">{barCountdown}</div>
                </div>
              )}

            {/* TradingView Native Sub-Pane Legends (RSI, MACD, Stochastic, Squeeze Momentum, WaveTrend, ATR, OBV, etc.) */}
            {!compact &&
              subPaneLegendLayouts.map(({ study, top }) => (
                <div
                  key={`subpane-legend-${study.id}`}
                  style={{ top }}
                  className="pointer-events-auto group/subind absolute left-2.5 z-20 inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded text-[11.5px] tabular-nums bg-white/80 dark:bg-[#131722]/80 backdrop-blur-[2px] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors max-w-[calc(100%-96px)]"
                >
                  <span className="font-medium text-[#131722] dark:text-[#D1D4DC] truncate">
                    {study.label}
                  </span>
                  <span className="inline-flex items-center gap-1.5 overflow-hidden">
                    {study.plots.slice(0, 4).map((pl) => {
                      const val = getStudyPlotValueAtDisplayBar(pl.data, displayBar?.time);
                      if (val === null) return null;
                      return (
                        <span key={pl.id} style={{ color: pl.color }} className="whitespace-nowrap">
                          {formatStudyReadoutVal(study, val)}
                        </span>
                      );
                    })}
                  </span>
                  <span className="inline-flex items-center gap-0.5 opacity-0 group-hover/subind:opacity-100 transition-opacity ml-0.5 shrink-0">
                    {onToggleIndicator && (
                      <button
                        type="button"
                        onClick={() => onToggleIndicator(study.id)}
                        title="Hide indicator"
                        className="p-0.5 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                    )}
                    {(onOpenIndicatorSettings || onOpenIndicatorsModal) && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenIndicatorSettings
                            ? onOpenIndicatorSettings(study.id)
                            : onOpenIndicatorsModal?.()
                        }
                        title="Indicator settings"
                        className="p-0.5 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                      >
                        <Settings className="w-3 h-3" />
                      </button>
                    )}
                    {onRemoveIndicator && (
                      <button
                        type="button"
                        onClick={() => onRemoveIndicator(study.id)}
                        title="Remove indicator"
                        className="p-0.5 rounded text-[#787B86] hover:text-[#F23645]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                </div>
              ))}

            {/* TradingView Bottom-Right Price Scale Hexagon Gear Icon (exact corner alignment) */}
            {!compact && (
              <div className="absolute right-0 bottom-0 z-30 w-[68px] h-[28px] bg-white dark:bg-[#131722] border-t border-l border-[#EBEBEB] dark:border-[#2A2E39] flex items-center justify-center">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setScaleMenuOpen((v) => !v);
                    setContextMenu(null);
                    setTzMenuOpen(false);
                  }}
                  title="Price scale settings"
                  aria-label="Price scale settings"
                  className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
                    scaleMenuOpen
                      ? 'bg-[#F0F3FA] dark:bg-[#2A2E39] text-[#2962FF]'
                      : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5 stroke-[1.7]" />
                </button>
              </div>
            )}

            {/* Price Scale Quick Menu Popup */}
            {scaleMenuOpen && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute right-2 bottom-9 z-50 w-56 rounded-md border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] shadow-xl py-1.5 text-xs text-[#131722] dark:text-[#D1D4DC]"
              >
                <button
                  type="button"
                  onClick={() => {
                    chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
                    setScaleMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between"
                >
                  <span>Auto (fits data to screen)</span>
                  <Check className="w-3.5 h-3.5 text-[#2962FF]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPercentScale(false);
                    onToggleLogScale?.();
                    setScaleMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between"
                >
                  <span>Logarithmic</span>
                  {appearance.logScale && !percentScale && <Check className="w-3.5 h-3.5 text-[#2962FF]" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPercentScale((v) => !v);
                    setScaleMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between"
                >
                  <span>Percentage</span>
                  {percentScale && <Check className="w-3.5 h-3.5 text-[#2962FF]" />}
                </button>
                {onUpdateAppearance && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateAppearance({ invertScale: !appearance.invertScale });
                        setScaleMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between"
                    >
                      <span>Invert scale</span>
                      {appearance.invertScale && <Check className="w-3.5 h-3.5 text-[#2962FF]" />}
                    </button>
                    <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateAppearance({ showCountdown: appearance.showCountdown === false });
                        setScaleMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between"
                    >
                      <span>Countdown to bar close</span>
                      {appearance.showCountdown !== false && <Check className="w-3.5 h-3.5 text-[#2962FF]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateAppearance({ showBuySellButtons: appearance.showBuySellButtons === false });
                        setScaleMenuOpen(false);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between"
                    >
                      <span>Buy / Sell buttons</span>
                      {appearance.showBuySellButtons !== false && <Check className="w-3.5 h-3.5 text-[#2962FF]" />}
                    </button>
                  </>
                )}
                {onOpenSettingsModal && (
                  <>
                    <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
                    <button
                      type="button"
                      onClick={() => {
                        setScaleMenuOpen(false);
                        onOpenSettingsModal();
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#787B86]" />
                      <span>More settings...</span>
                    </button>
                  </>
                )}
              </div>
            )}

            {/* TradingView Right-Click Context Menu */}
            {contextMenu && (
              <div
                style={{ left: contextMenu.x, top: contextMenu.y }}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-50 w-56 rounded-md border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] shadow-2xl py-1.5 text-xs text-[#131722] dark:text-[#D1D4DC]"
              >
                <button
                  type="button"
                  onClick={() => {
                    handleResetToLive();
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between"
                >
                  <span className="flex items-center gap-2">
                    <RotateCcw className="w-3.5 h-3.5 text-[#787B86]" />
                    Reset chart view
                  </span>
                  <span className="text-[10px] text-[#787B86]">Alt+R</span>
                </button>
                {onCreateAlertAtPrice && (
                  <button
                    type="button"
                    onClick={() => {
                      onCreateAlertAtPrice(contextMenu.price);
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#787B86]" />
                    <span className="truncate">
                      Add alert on {shortTicker} at {fmtPrice(contextMenu.price, precision)}
                    </span>
                  </button>
                )}
                {onQuickOrder && (() => {
                  const buyType = inferOrderTypeFromPrice('LONG', contextMenu.price, effectiveLivePrice, minMove);
                  const sellType = inferOrderTypeFromPrice('SHORT', contextMenu.price, effectiveLivePrice, minMove);
                  const buyLbl = buyType === 'MARKET' ? 'Buy' : buyType === 'LIMIT' ? 'Buy Limit' : 'Buy Stop';
                  const sellLbl = sellType === 'MARKET' ? 'Sell' : sellType === 'LIMIT' ? 'Sell Limit' : 'Sell Stop';
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onQuickOrder('LONG', contextMenu.price);
                          setContextMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 text-[#2962FF]"
                      >
                        <span>{buyLbl} {shortTicker} @ {fmtPrice(contextMenu.price, precision)}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onQuickOrder('SHORT', contextMenu.price);
                          setContextMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2 text-[#F23645]"
                      >
                        <span>{sellLbl} {shortTicker} @ {fmtPrice(contextMenu.price, precision)}</span>
                      </button>
                    </>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(fmtPrice(contextMenu.price, precision)).catch(() => {});
                    setContextMenu(null);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
                >
                  <Copy className="w-3.5 h-3.5 text-[#787B86]" />
                  <span>Copy price {fmtPrice(contextMenu.price, precision)}</span>
                </button>
                <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
                {onUpdateAppearance && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateAppearance({ showVolume: !appearance.showVolume });
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between"
                    >
                      <span>Volume histogram</span>
                      {appearance.showVolume && <Check className="w-3.5 h-3.5 text-[#2962FF]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !(appearance.showVertGrid ?? appearance.showGrid);
                        onUpdateAppearance({ showGrid: next, showVertGrid: next, showHorzGrid: next });
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center justify-between"
                    >
                      <span>Gridlines</span>
                      {(appearance.showVertGrid ?? appearance.showGrid) && (
                        <Check className="w-3.5 h-3.5 text-[#2962FF]" />
                      )}
                    </button>
                  </>
                )}
                {onToggleTheme && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleTheme();
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
                  >
                    {darkMode ? <Sun className="w-3.5 h-3.5 text-[#787B86]" /> : <Moon className="w-3.5 h-3.5 text-[#787B86]" />}
                    <span>Color theme: {darkMode ? 'Light' : 'Dark'}</span>
                  </button>
                )}
                <div className="my-1 border-t border-[#E0E3EB] dark:border-[#2A2E39]" />
                {onClearDrawings && symbolDrawings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearDrawings();
                      setSelectedDrawingId(null);
                      setContextMenu(null);
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] text-[#F23645] flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove all drawings ({symbolDrawings.length})</span>
                  </button>
                )}
                {onOpenSettingsModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setContextMenu(null);
                      onOpenSettingsModal();
                    }}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] flex items-center gap-2"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#787B86]" />
                    <span>Settings...</span>
                  </button>
                )}
              </div>
            )}

            {/* TradingView Floating Favorite Drawings Toolbar (crisp SVG tool icons) */}
            {showFavoritesToolbar && favoriteTools.length > 0 && !compact && !replayActive && onSelectTool && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute top-2.5 right-[80px] z-30 flex items-center gap-0.5 px-1 py-1 rounded-[7px] border border-[#E0E3EB] dark:border-[#2A2E39] bg-white/98 dark:bg-[#1E222D]/98 shadow-[0_4px_14px_rgba(19,23,34,0.16)]"
              >
                {favoriteTools.map((toolId) => {
                  const meta = toolId !== 'cursor' && toolId !== 'zoom' ? DRAWING_TOOL_META[toolId] : null;
                  return (
                    <button
                      key={toolId}
                      type="button"
                      onClick={() => onSelectTool(toolId)}
                      title={meta?.label ?? toolId.replace(/_/g, ' ')}
                      aria-label={meta?.label ?? toolId}
                      className={`h-7 w-7 rounded-[5px] flex items-center justify-center transition-colors cursor-pointer ${
                        activeTool === toolId
                          ? 'bg-[#2962FF]/15 text-[#2962FF]'
                          : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                      }`}
                    >
                      {renderDrawingToolIcon(toolId)}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Price-axis currency label neatly anchored top-right (opaque backdrop so it never overlaps top price tick) */}
            <div className="pointer-events-none absolute top-0 right-0 z-20 w-[70px] py-0.5 text-center text-[10px] font-medium bg-white dark:bg-[#131722] text-[#787B86] dark:text-[#9598A1] border-l border-[#EBEBEB] dark:border-[#2A2E39]">
              {isForexOrMetal ? symbol.slice(-3) : 'USD'}
            </div>

            <div ref={containerRef} className="w-full h-full relative z-10" />

            {/* Synchronized SVG Layer: TradingView-Style Session Range Boxes, High-Contrast Zones, Backtest Lines, Sticky Drawings */}
            <svg className="pointer-events-none absolute inset-0 w-full h-full z-20 overflow-hidden">
              <defs>
                <clipPath id={plotClipId}>
                  <rect x={0} y={0} width={sessionOverlays.plotRight} height={sessionOverlays.plotBottom} />
                </clipPath>
              </defs>
              <g clipPath={`url(#${plotClipId})`}>
                {/* Separate Non-Overlapping Expanding Session Ranges (Asian / London / New York) */}
                {sessionOverlays.shapes.map((s) => (
                  <g key={s.key}>
                    <title>{s.tooltip}</title>
                    <path d={s.d} fill={s.fill} stroke="none" />
                    {s.width >= 34 && (
                      <text
                        x={s.centerX}
                        y={s.labelY}
                        textAnchor="middle"
                        fill={s.labelColor}
                        fontSize="10.5"
                        fontWeight="600"
                        fontFamily="Inter, sans-serif"
                      >
                        {s.label}
                      </text>
                    )}
                  </g>
                ))}

                {/* Free TradingView Session / Asian Session Range / Killzone / ORB Indicator Boxes & Extended High/Low Rays */}
                {projectedStudyBoxes.map((bx) => {
                  const boxW = Math.max(4, bx.x2 - bx.x1);
                  const boxH = Math.max(3, bx.yBot - bx.yTop);
                  if (bx.fullHeightBg) {
                    return (
                      <rect
                        key={bx.id}
                        x={bx.x1}
                        y={0}
                        width={boxW}
                        height={sessionOverlays.plotBottom}
                        fill={bx.fillColor}
                        stroke="none"
                      />
                    );
                  }
                  const labelX = Math.max(bx.x1 + 4, Math.min(sessionOverlays.plotRight - 40, bx.x1 + boxW / 2));
                  const labelY = Math.max(38, Math.min(sessionOverlays.plotBottom - 8, bx.yTop - 4));
                  return (
                    <g key={bx.id}>
                      <rect
                        x={bx.x1}
                        y={bx.yTop}
                        width={boxW}
                        height={boxH}
                        fill={bx.fillColor}
                        stroke={bx.borderColor}
                        strokeWidth={1}
                        strokeOpacity={0.75}
                      />
                      {bx.yMid !== null && (
                        <line
                          x1={bx.x1}
                          y1={bx.yMid}
                          x2={bx.extX ?? bx.x2}
                          y2={bx.yMid}
                          stroke={bx.borderColor}
                          strokeWidth={0.9}
                          strokeDasharray="3 3"
                          strokeOpacity={0.55}
                        />
                      )}
                      {bx.extX !== null && (
                        <>
                          <line
                            x1={bx.x2}
                            y1={bx.yTop}
                            x2={bx.extX}
                            y2={bx.yTop}
                            stroke={bx.borderColor}
                            strokeWidth={1.1}
                            strokeDasharray="4 3"
                            strokeOpacity={0.85}
                          />
                          <line
                            x1={bx.x2}
                            y1={bx.yBot}
                            x2={bx.extX}
                            y2={bx.yBot}
                            stroke={bx.borderColor}
                            strokeWidth={1.1}
                            strokeDasharray="4 3"
                            strokeOpacity={0.85}
                          />
                          {bx.highTag && bx.extX < sessionOverlays.plotRight - 14 && (
                            <text
                              x={bx.extX - 2}
                              y={bx.yTop - 3}
                              textAnchor="end"
                              fill={bx.labelColor}
                              fontSize="9"
                              fontWeight="600"
                              fontFamily="monospace"
                            >
                              {bx.highTag}
                            </text>
                          )}
                          {bx.lowTag && bx.extX < sessionOverlays.plotRight - 14 && (
                            <text
                              x={bx.extX - 2}
                              y={bx.yBot + 10}
                              textAnchor="end"
                              fill={bx.labelColor}
                              fontSize="9"
                              fontWeight="600"
                              fontFamily="monospace"
                            >
                              {bx.lowTag}
                            </text>
                          )}
                        </>
                      )}
                      {boxW >= 24 && (
                        <text
                          x={labelX}
                          y={labelY}
                          textAnchor="middle"
                          fill={bx.labelColor}
                          fontSize="9.5"
                          fontWeight="600"
                          fontFamily="Inter, sans-serif"
                        >
                          {bx.label}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* High-Contrast Supply / Demand / HTF D1 / FVG Zones clipped strictly left of the price scale & above the time axis */}
                {projectedZones.map((z) => {
                  const vs = activeStrategy?.compilerSpec?.visual_style;
                  const isBear = z.kind === 'supply' || z.kind === 'fvg_bear';
                  const isFvg = z.kind === 'fvg_bull' || z.kind === 'fvg_bear';
                  const defaultStroke = isFvg
                    ? isBear
                      ? '#D97706'
                      : '#2563EB'
                    : isBear
                      ? z.isHtf
                        ? '#9F1239'
                        : '#DC2626'
                      : z.isHtf
                        ? '#065F46'
                        : '#059669';
                  const override = getVisualStyleOverride(
                    vs,
                    isFvg
                      ? ['fvg', 'fair value gap', 'imbalance']
                      : isBear
                        ? ['supply', 'bearish ob', 'order block']
                        : ['demand', 'bullish ob', 'order block'],
                    defaultStroke,
                    z.label,
                  );
                  const strokeColor = z.isHtf ? defaultStroke : override.color;
                  const fillColor = hexToRgba(
                    strokeColor,
                    z.isHistorical ? 0.05 : z.isHtf ? 0.14 : 0.12,
                  );
                  const displayLabel = z.isHistorical
                    ? `${z.label} · ${z.state === 'fully_mitigated' ? 'MIT' : z.state === 'invalidated' ? 'INV' : 'EXP'}`
                    : z.isHtf
                      ? z.label
                      : override.label;
                  const textColor = strokeColor;
                  const labelY = Math.max(40, Math.min(sessionOverlays.plotBottom - 6, z.y + Math.min(11, Math.max(8, z.height - 2))));
                  const labelX = Math.max(z.x + 8, Math.min(sessionOverlays.plotRight - 10, z.x + z.width - 6));

                  return (
                    <g key={z.id} opacity={z.isHistorical ? 0.62 : 1}>
                      <title>
                        {`${z.label} [${z.state.toUpperCase()}] · ${z.originRule} · Mitigation: ${z.mitigationPct}% · Citation: ${z.sourceCitation}${z.invalidationReason ? ` · ${z.invalidationReason}` : ''}`}
                      </title>
                      <rect
                        x={z.x}
                        y={z.y}
                        width={z.width}
                        height={z.height}
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={z.isHtf ? 1.5 : z.isHistorical ? 0.8 : 1.1}
                        strokeDasharray={z.isHistorical ? '4 3' : undefined}
                      />
                      {z.width >= 38 && (
                        <text
                          x={labelX}
                          y={labelY}
                          textAnchor="end"
                          fill={textColor}
                          fontSize="8.5"
                          fontWeight={z.isHistorical ? '500' : '700'}
                          fontFamily="monospace"
                        >
                          {displayLabel}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Precise Horizontal Market Structure Break Lines (External vs Internal hierarchy) */}
                {projectedStructureLines.map((sl) => (
                  <g key={sl.id} opacity={sl.isExternal ? 0.92 : 0.65}>
                    <title>{sl.explanation}</title>
                    <line
                      x1={sl.x1}
                      y1={sl.y}
                      x2={sl.x2}
                      y2={sl.y}
                      stroke={sl.color}
                      strokeWidth={sl.isExternal ? 1.5 : 0.95}
                      strokeDasharray={sl.isExternal ? '5 3' : '2 3'}
                    />
                    <text
                      x={(sl.x1 + sl.x2) / 2}
                      y={sl.y + (sl.isBull ? -4 : 10)}
                      textAnchor="middle"
                      fill={sl.color}
                      fontSize={sl.isExternal ? '9' : '8'}
                      fontWeight={sl.isExternal ? '700' : '600'}
                      fontFamily="monospace"
                    >
                      {sl.text}
                    </text>
                  </g>
                ))}

                {/* Automatic TradingView Long/Short Position Tool Boxes (1:1 bound to executed BacktestTrades) */}
                {projectedTradePositions.map((pos) => {
                  const t = pos.trade;
                  const isSelected = selectedBacktestTradeId === t.id;
                  const posPrefs = getEffectiveToolDefaults(t.side === 'LONG' ? 'long_pos' : 'short_pos', darkMode);
                  const profCol = posPrefs.profitColor ?? '#089981';
                  const stopCol = posPrefs.stopColor ?? '#F23645';
                  const profOp = (posPrefs.profitOpacity ?? posPrefs.fillOpacity ?? 18) / 100;
                  const stopOp = (posPrefs.stopOpacity ?? posPrefs.fillOpacity ?? 18) / 100;
                  const showB = posPrefs.showBorders !== false;
                  return (
                    <g
                      key={`pos-${t.id}`}
                      style={{ cursor: 'pointer', pointerEvents: 'all' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedBacktestTradeId(isSelected ? null : t.id);
                      }}
                    >
                      <title>
                        {`${t.side} @ ${t.entryPrice} | SL: ${t.stopLoss} | TP: ${t.takeProfit} | Qty: ${t.quantity} | PnL: ${t.pnl >= 0 ? '+' : ''}$${t.pnl.toFixed(2)} (${t.rMultiple}R) | ${t.explanation || t.signalRule}`}
                      </title>
                      <rect
                        x={pos.x}
                        y={pos.tpTop}
                        width={pos.width}
                        height={pos.tpHeight}
                        fill={hexToRgba(profCol, profOp)}
                        stroke={showB ? profCol : 'none'}
                        strokeWidth={showB ? (isSelected ? 1.6 : 0.8) : 0}
                      />
                      <rect
                        x={pos.x}
                        y={pos.slTop}
                        width={pos.width}
                        height={pos.slHeight}
                        fill={hexToRgba(stopCol, stopOp)}
                        stroke={showB ? stopCol : 'none'}
                        strokeWidth={showB ? (isSelected ? 1.6 : 0.8) : 0}
                      />
                      <line
                        x1={pos.x}
                        y1={pos.yEntry}
                        x2={pos.x + pos.width}
                        y2={pos.yEntry}
                        stroke={posPrefs.entryLineColor || (t.side === 'LONG' ? profCol : stopCol)}
                        strokeWidth={isSelected ? 1.8 : 1.1}
                      />
                    </g>
                  );
                })}

                {/* Live Bar Replay Long/Short Position Boxes (always visible while AI replays bars) */}
                {projectedReplayPositions.map((pos) => {
                  const rt = pos.trade;
                  const isOpen = rt.status === 'OPEN';
                  const posPrefs = getEffectiveToolDefaults(rt.side === 'LONG' ? 'long_pos' : 'short_pos', darkMode);
                  const profCol = posPrefs.profitColor ?? '#089981';
                  const stopCol = posPrefs.stopColor ?? '#F23645';
                  const profOp = (posPrefs.profitOpacity ?? posPrefs.fillOpacity ?? 20) / 100;
                  const stopOp = (posPrefs.stopOpacity ?? posPrefs.fillOpacity ?? 20) / 100;
                  const showB = posPrefs.showBorders !== false;
                  return (
                    <g key={`rp-pos-${rt.id}`} style={{ pointerEvents: 'all' }}>
                      <title>
                        {`${rt.side} @ ${rt.entryPrice} | SL: ${rt.stopLoss} | TP: ${rt.takeProfit}${rt.rationale ? ` | ${rt.rationale}` : ''}`}
                      </title>
                      <rect
                        x={pos.x}
                        y={pos.tpTop}
                        width={pos.width}
                        height={pos.tpHeight}
                        fill={hexToRgba(profCol, profOp)}
                        stroke={showB ? profCol : 'none'}
                        strokeWidth={showB ? (isOpen ? 1.4 : 0.9) : 0}
                      />
                      <rect
                        x={pos.x}
                        y={pos.slTop}
                        width={pos.width}
                        height={pos.slHeight}
                        fill={hexToRgba(stopCol, stopOp)}
                        stroke={showB ? stopCol : 'none'}
                        strokeWidth={showB ? (isOpen ? 1.4 : 0.9) : 0}
                      />
                      <line
                        x1={pos.x}
                        y1={pos.yEntry}
                        x2={pos.x + pos.width}
                        y2={pos.yEntry}
                        stroke={posPrefs.entryLineColor || (rt.side === 'LONG' ? '#2962FF' : stopCol)}
                        strokeWidth={1.4}
                      />
                    </g>
                  );
                })}
              </g>

              {/* Strategy-Driven Fibonacci Retracement Levels */}
              {strategyToolsAnalysis.fib && mainSeriesRef.current && (() => {
                const fib = strategyToolsAnalysis.fib;
                const ms = mainSeriesRef.current!;
                const xStart = anchorTimeToX(fib.startTime);
                const xEnd = anchorTimeToX(fib.endTime);
                if (xStart == null || xEnd == null) return null;
                const left = Math.max(0, Math.min(xStart, xEnd));
                const right = Math.max(left + 80, xEnd);
                const ratios = [0, 0.382, 0.5, 0.618, 0.786, 1];
                const y05 = ms.priceToCoordinate(
                  fib.isBullishRetrace
                    ? fib.highPrice - (fib.highPrice - fib.lowPrice) * 0.5
                    : fib.lowPrice + (fib.highPrice - fib.lowPrice) * 0.5,
                );
                const y0618 = ms.priceToCoordinate(
                  fib.isBullishRetrace
                    ? fib.highPrice - (fib.highPrice - fib.lowPrice) * 0.618
                    : fib.lowPrice + (fib.highPrice - fib.lowPrice) * 0.618,
                );
                return (
                  <g opacity={0.9}>
                    {y05 != null && y0618 != null && (
                      <rect
                        x={left}
                        y={Math.min(y05, y0618)}
                        width={right - left}
                        height={Math.max(4, Math.abs(y0618 - y05))}
                        fill={hexToRgba(fib.color, 0.14)}
                      />
                    )}
                    {ratios.map((r) => {
                      const price = fib.isBullishRetrace
                        ? fib.highPrice - (fib.highPrice - fib.lowPrice) * r
                        : fib.lowPrice + (fib.highPrice - fib.lowPrice) * r;
                      const ly = ms.priceToCoordinate(price);
                      if (ly == null || ly < 30) return null;
                      return (
                        <g key={`strat-fib-${r}`}>
                          <line
                            x1={left}
                            y1={ly}
                            x2={right}
                            y2={ly}
                            stroke={fib.color}
                            strokeWidth={r === 0.5 || r === 0.618 ? 1.35 : 0.9}
                            strokeOpacity={r === 0.5 || r === 0.618 ? 0.95 : 0.6}
                          />
                          <text
                            x={left + 4}
                            y={ly - 3}
                            fill={fib.color}
                            fontSize="9"
                            fontFamily="monospace"
                          >
                            Fib {r.toFixed(3)} ({fmtPrice(price, precision)})
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })()}

              {/* Strategy-Driven Structural Trendlines */}
              {strategyToolsAnalysis.trendlines.map((tl) => {
                if (!mainSeriesRef.current) return null;
                const x1 = anchorTimeToX(tl.t1);
                const y1 = mainSeriesRef.current.priceToCoordinate(tl.p1);
                const x2 = anchorTimeToX(tl.t2);
                const y2 = mainSeriesRef.current.priceToCoordinate(tl.p2);
                if (x1 == null || y1 == null || x2 == null || y2 == null) return null;
                return (
                  <g key={tl.id} opacity={0.9}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={tl.color} strokeWidth={1.6} />
                    <text
                      x={x2 - 4}
                      y={y2 - 5}
                      textAnchor="end"
                      fill={tl.color}
                      fontSize="9"
                      fontWeight="600"
                      fontFamily="monospace"
                    >
                      {tl.label}
                    </text>
                  </g>
                );
              })}

              {/* Backtest entry -> exit trade connector lines */}
              {projectedBacktestLines.map((ln) => (
                <g key={ln.id} opacity={0.82}>
                  <line
                    x1={ln.x1}
                    y1={ln.y1}
                    x2={ln.x2}
                    y2={ln.y2}
                    stroke={ln.isWin ? '#089981' : '#F23645'}
                    strokeWidth={1.35}
                  />
                  <circle cx={ln.x1} cy={ln.y1} r={2.5} fill={ln.isWin ? '#089981' : '#F23645'} />
                  <circle cx={ln.x2} cy={ln.y2} r={2.5} fill={ln.isWin ? '#089981' : '#F23645'} />
                </g>
              ))}

              {replaySelecting && hoverPoint && (
                <g>
                  <rect x={hoverPoint.x} y={0} width="100%" height="100%" fill={darkMode ? 'rgba(19,23,34,0.45)' : 'rgba(240,243,250,0.6)'} />
                  <line x1={hoverPoint.x} y1={0} x2={hoverPoint.x} y2="100%" stroke="#2962FF" strokeWidth={2} />
                </g>
              )}

              {/* Clipped TradingView Drawing Engine Layer (strictly inside Pane 0 plot area — never bleeds onto axes or sub-panes!) */}
              <g clipPath={`url(#${plotClipId})`}>
                <DrawingSvgLayer
                  drawings={renderedDrawings}
                  draftDrawing={draftDrawing}
                  pendingPoints={pendingPoints}
                  selectedDrawingId={selectedDrawingId}
                  hoveredDrawingId={hoveredDrawingId}
                  activeTool={activeTool}
                  drawingsLocked={drawingsLocked}
                  darkMode={darkMode}
                  precision={precision}
                  minMove={minMove}
                  barStepSec={barStepSec}
                  bars={bars}
                  livePrice={effectiveLivePrice}
                  plotRight={sessionOverlays.plotRight}
                  plotBottom={sessionOverlays.plotBottom}
                  magnetSnapPoint={magnetSnapPoint}
                  timeToX={anchorTimeToX}
                  priceToY={anchorPriceToY}
                  onStartEdit={startEditDrawingDrag}
                  onHoverDrawing={setHoveredDrawingId}
                  onDoubleClickDrawing={handleDoubleClickDrawing}
                  onContextMenuDrawing={handleDrawingContextMenu}
                />
              </g>
            </svg>

            {/* Interactive TradingView Active Positions, Draggable TP/SL Brackets & Pending Limit/Stop Orders */}
            <PositionOverlayLayer
              positions={activeOverlayPositions}
              pendingOrders={symbolPendingOrders}
              currentPrice={effectiveLivePrice}
              precision={precision}
              minMove={minMove}
              darkMode={darkMode}
              plotRight={sessionOverlays.plotRight}
              plotBottom={sessionOverlays.plotBottom}
              priceToY={anchorPriceToY}
              yToPrice={coordYToPrice}
              timeToX={anchorTimeToX}
              onClosePosition={onClosePosition}
              onReversePosition={onReversePosition}
              onModifyPositionBracket={onModifyPositionBracket}
              onModifyPendingOrder={onModifyPendingOrder}
              onCancelPendingOrder={onCancelPendingOrder}
            />

            {/* TradingView-Exact High-Impact Forex Factory Economic Calendar Markers (Filtered per Asset) */}
            <ForexFactoryChartNewsLayer
              symbol={symbol}
              events={forexFactoryEvents}
              visible={showEconomicNews}
              onToggleVisible={onToggleEconomicNews}
              plotRight={sessionOverlays.plotRight}
              plotBottom={sessionOverlays.plotBottom}
              barStepSec={barStepSec}
              latestBarTime={latestBar?.time ?? null}
              replayActive={replayActive}
              timezone={timezone}
              darkMode={darkMode}
              compact={compact}
              timeToX={anchorTimeToX}
              renderTick={renderTick}
            />

            {/* Inline Text Annotation Composer */}
            {textDraft && (
              <input
                type="text"
                autoFocus
                placeholder="Type label, press Enter"
                value={textDraft.value}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
                onBlur={commitTextDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTextDraft();
                  if (e.key === 'Escape') setTextDraft(null);
                }}
                style={{
                  left: Math.max(8, Math.min((containerRef.current?.clientWidth ?? 400) - 200, textDraft.x)),
                  top: Math.max(8, Math.min((containerRef.current?.clientHeight ?? 300) - 40, textDraft.y - 14)),
                }}
                className="absolute z-40 rounded border border-[#2962FF] bg-white dark:bg-[#1E222D] px-2 py-1 text-xs text-[#131722] dark:text-white shadow-md outline-none"
              />
            )}

            {/* Hierarchical MTF Bias & Layer Visibility Strip */}
            {isPriceActionMode && hierarchicalAnalysis && !compact && !replayActive && (
              <div className="absolute top-11 left-3 z-30 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                <div className="bg-white/95 dark:bg-[#1E222D]/95 border border-[#E0E3EB] dark:border-[#2A2E39] shadow-sm rounded px-2 py-1 flex items-center gap-1.5">
                  <span className="text-[#787B86] uppercase">
                    {formatTimeframeBadge(hierarchicalAnalysis.hierarchy.biasTimeframe)}
                  </span>
                  <span
                    className={`font-bold uppercase ${
                      hierarchicalAnalysis.biasTimeframeState.bias === 'bullish'
                        ? 'text-[#089981]'
                        : hierarchicalAnalysis.biasTimeframeState.bias === 'bearish'
                          ? 'text-[#F23645]'
                          : 'text-[#787B86]'
                    }`}
                  >
                    {hierarchicalAnalysis.biasTimeframeState.bias}
                  </span>
                  {hierarchicalAnalysis.hierarchy.isMultiTimeframe && (
                    <>
                      <span className="text-[#787B86]">·</span>
                      <span className="text-[#787B86] uppercase">
                        {formatTimeframeBadge(timeframe)}
                      </span>
                      <span
                        className={`font-semibold uppercase ${
                          hierarchicalAnalysis.alignmentStatus === 'internal_pullback'
                            ? 'text-[#F59E0B]'
                            : hierarchicalAnalysis.executionTimeframeState.bias === 'bullish'
                              ? 'text-[#089981]'
                              : hierarchicalAnalysis.executionTimeframeState.bias === 'bearish'
                                ? 'text-[#F23645]'
                                : 'text-[#787B86]'
                        }`}
                      >
                        {hierarchicalAnalysis.alignmentStatus === 'internal_pullback'
                          ? `${hierarchicalAnalysis.executionTimeframeState.bias} (Pullback)`
                          : hierarchicalAnalysis.executionTimeframeState.bias}
                      </span>
                    </>
                  )}
                </div>
                <div className="bg-white/90 dark:bg-[#1E222D]/90 border border-[#E0E3EB] dark:border-[#2A2E39] shadow-sm rounded px-1.5 py-0.5 flex items-center gap-1">
                  {(
                    [
                      ['activeZones', 'Zones'],
                      ['historicalZones', 'Hist'],
                      ['externalStructure', 'Ext'],
                      ['internalStructure', 'Int'],
                      ['liquidityEvents', 'Liq'],
                      ['executedTrades', 'Trades'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMtfLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
                      className={`px-1.5 py-0.5 rounded transition-colors ${
                        mtfLayers[key]
                          ? 'bg-[#2962FF]/15 text-[#2962FF] font-semibold'
                          : 'text-[#787B86] hover:text-[#131722] dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Selected Executed Trade Position Inspector Card */}
            {selectedBacktestTradeId && (() => {
              const t = backtestTrades.find((bt) => bt.id === selectedBacktestTradeId);
              if (!t) return null;
              return (
                <div className="absolute bottom-14 left-3 z-40 w-[300px] bg-white/98 dark:bg-[#1E222D]/98 border border-[#E0E3EB] dark:border-[#2A2E39] shadow-lg rounded-md p-2.5 text-[11px] font-mono">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={`font-bold ${t.side === 'LONG' ? 'text-[#089981]' : 'text-[#F23645]'}`}>
                      {t.side} · {t.exitReason.replace('_', ' ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedBacktestTradeId(null)}
                      className="text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] text-[#131722] dark:text-[#D1D4DC]">
                    <span>Entry: {fmtPrice(t.entryPrice, precision)}</span>
                    <span>Exit: {fmtPrice(t.exitPrice, precision)}</span>
                    <span>SL: {fmtPrice(t.stopLoss, precision)}</span>
                    <span>TP: {fmtPrice(t.takeProfit, precision)}</span>
                    <span>Qty: {t.quantity}</span>
                    <span>Risk: ${t.riskAmount ?? 0}</span>
                    <span>R:R: {t.plannedRr ? `1:${t.plannedRr}` : '—'}</span>
                    <span className={t.pnl >= 0 ? 'text-[#089981] font-semibold' : 'text-[#F23645] font-semibold'}>
                      PnL: {t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)} ({t.rMultiple}R)
                    </span>
                  </div>
                  {t.explanation && (
                    <p className="mt-1.5 pt-1.5 border-t border-[#E0E3EB] dark:border-[#2A2E39] text-[10px] leading-snug text-[#787B86] font-sans">
                      {t.explanation}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* On-Chart Backtest Summary / Lifecycle Chip */}
            {backtestResult && !compact && !replayActive ? (
              <div className="absolute bottom-3 left-3 z-30 max-w-[calc(100%-160px)] bg-white/95 dark:bg-[#1E222D]/95 border border-[#E0E3EB] dark:border-[#2A2E39] shadow-sm rounded-md px-2.5 py-1.5 flex items-center gap-2 text-[11px] font-mono tabular-nums">
                <span
                  className={`font-semibold ${
                    backtestResult.verdict === 'RELIABLE'
                      ? 'text-[#089981]'
                      : backtestResult.verdict === 'MODERATE'
                        ? 'text-[#F59E0B]'
                        : 'text-[#F23645]'
                  }`}
                >
                  Backtest ({backtestResult.timeframe.toUpperCase()} · $
                  {(backtestResult.configUsed?.initialCapital ?? backtestResult.initialCapital).toLocaleString()}):{' '}
                  {backtestResult.winRate}% Win
                </span>
                <span className="text-[#787B86]">·</span>
                <span className={backtestResult.totalReturnPct >= 0 ? 'text-[#089981]' : 'text-[#F23645]'}>
                  {backtestResult.totalReturnPct >= 0 ? '+' : ''}
                  {backtestResult.totalReturnPct}%
                </span>
                <span className="text-[#787B86] hidden sm:inline">·</span>
                <span className="text-[#131722] dark:text-[#D1D4DC] hidden sm:inline">
                  PF {backtestResult.profitFactor}
                </span>
                <span className="text-[#787B86]">·</span>
                <span className="text-[#131722] dark:text-[#D1D4DC]">
                  {backtestResult.totalTrades} trades
                </span>
                {backtestResult.totalTrades === 0 && backtestResult.diagnostics?.summary && (
                  <span
                    className="text-[#F59E0B] hidden lg:inline truncate max-w-[220px]"
                    title={backtestResult.diagnostics.summary}
                  >
                    · {backtestResult.diagnostics.qualifiedZonesDetected} zones evaluated
                  </span>
                )}
                <span className="text-[#787B86] hidden md:inline">·</span>
                <span className="text-[#787B86] hidden md:inline uppercase">
                  {backtestResult.verdict.replace('_', ' ')}
                </span>
                {onDismissBacktestOverlay && (
                  <button
                    type="button"
                    onClick={onDismissBacktestOverlay}
                    title="Hide backtest overlay"
                    className="ml-0.5 p-0.5 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            ) : (
              !compact &&
              !replayActive &&
              (backtestLifecycle === 'running' ||
                backtestLifecycle === 'loading_data' ||
                backtestLifecycle === 'blocked' ||
                backtestLifecycle === 'failed') && (
                <div className="absolute bottom-3 left-3 z-30 max-w-[calc(100%-160px)] bg-white/95 dark:bg-[#1E222D]/95 border border-[#E0E3EB] dark:border-[#2A2E39] shadow-sm rounded-md px-2.5 py-1.5 flex items-center gap-2 text-[11px] font-mono">
                  <span
                    className={
                      backtestLifecycle === 'blocked' || backtestLifecycle === 'failed'
                        ? 'text-[#F23645] font-semibold'
                        : 'text-[#2962FF] font-semibold'
                    }
                  >
                    {backtestLifecycle === 'blocked'
                      ? 'Backtest Blocked:'
                      : backtestLifecycle === 'failed'
                        ? 'Backtest Failed:'
                        : 'Auto Backtest:'}
                  </span>
                  <span className="text-[#131722] dark:text-[#D1D4DC] truncate max-w-[340px]">
                    {backtestError || backtestStatusMessage || 'Updating…'}
                  </span>
                  {backtestLifecycle === 'failed' && onRetryBacktest && (
                    <button
                      type="button"
                      onClick={onRetryBacktest}
                      className="px-1.5 py-0.5 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white text-[10px] font-sans font-medium shrink-0"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )
            )}

            {/* TradingView Draggable Floating Drawing Properties Toolbar (appears when a drawing is selected) */}
            {selectedDrawing && onUpdateDrawing && onDeleteDrawing && !compact && (
              <DrawingFloatingToolbar
                drawing={selectedDrawing}
                darkMode={darkMode}
                onUpdate={onUpdateDrawing}
                onClone={handleCloneDrawing}
                onDelete={(id) => {
                  onDeleteDrawing(id);
                  setSelectedDrawingId(null);
                  setSettingsDrawingId((curr) => (curr === id ? null : curr));
                }}
                onOpenSettings={(d) => setSettingsDrawingId(d.id)}
                onCreateOrderFromPosition={onCreateOrderFromPosition}
              />
            )}

            {/* TradingView Drawing Right-Click Context Menu */}
            {drawingContextMenu && onUpdateDrawing && onDeleteDrawing && (
              <DrawingContextMenu
                x={drawingContextMenu.x}
                y={drawingContextMenu.y}
                drawing={drawingContextMenu.drawing}
                onOpenSettings={(d) => setSettingsDrawingId(d.id)}
                onCreateOrderFromPosition={onCreateOrderFromPosition}
                onClone={handleCloneDrawing}
                onToggleLock={(d) => onUpdateDrawing({ ...d, locked: !d.locked })}
                onHide={(d) => {
                  onUpdateDrawing({ ...d, hidden: true });
                  setSelectedDrawingId(null);
                }}
                onBringToFront={handleBringToFront}
                onSendToBack={handleSendToBack}
                onDelete={(id) => {
                  onDeleteDrawing(id);
                  setSelectedDrawingId(null);
                  setSettingsDrawingId((curr) => (curr === id ? null : curr));
                }}
                onClose={() => setDrawingContextMenu(null)}
              />
            )}

            {/* TradingView Full Drawing Settings Modal (Style / Text / Coordinates / Visibility) */}
            {settingsDrawing && onUpdateDrawing && (
              <DrawingSettingsModal
                drawing={settingsDrawing}
                precision={precision}
                minMove={minMove}
                barStepSec={barStepSec}
                darkMode={darkMode}
                onClose={() => setSettingsDrawingId(null)}
                onSave={onUpdateDrawing}
              />
            )}

            {/* Hover Floating Chart Navigation Bar (Zoom Out, Zoom In, Back, Forward, Reset to Live) */}
            {bars.length > 0 && !replaySelecting && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                onWheel={(e) => e.stopPropagation()}
                aria-label="Chart navigation controls"
                className="absolute bottom-10 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 opacity-0 pointer-events-none translate-y-1 group-hover/chart:opacity-100 group-hover/chart:pointer-events-auto group-hover/chart:translate-y-0 focus-within:opacity-100 focus-within:pointer-events-auto focus-within:translate-y-0 transition-all duration-150"
              >
                <div className="flex items-center rounded-lg bg-white/95 dark:bg-[#1E222D]/95 border border-[#E0E3EB] dark:border-[#2A2E39] shadow-[0_2px_8px_rgba(19,23,34,0.12)] overflow-hidden">
                  <button
                    type="button"
                    onClick={handleZoomOut}
                    title="Zoom out"
                    aria-label="Zoom out"
                    className="w-8 h-8 flex items-center justify-center text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors cursor-pointer"
                  >
                    <Minus className="w-4 h-4" strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    title="Zoom in"
                    aria-label="Zoom in"
                    className="w-8 h-8 flex items-center justify-center text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] border-l border-[#E0E3EB] dark:border-[#2A2E39] transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2} />
                  </button>
                </div>

                <div className="flex items-center rounded-lg bg-white/95 dark:bg-[#1E222D]/95 border border-[#E0E3EB] dark:border-[#2A2E39] shadow-[0_2px_8px_rgba(19,23,34,0.12)] overflow-hidden">
                  <button
                    type="button"
                    onClick={handleScrollBackward}
                    title="Scroll backward"
                    aria-label="Scroll backward"
                    className="w-8 h-8 flex items-center justify-center text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={handleScrollForward}
                    title="Scroll forward"
                    aria-label="Scroll forward"
                    className="w-8 h-8 flex items-center justify-center text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] border-l border-[#E0E3EB] dark:border-[#2A2E39] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" strokeWidth={2} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleResetToLive}
                  title="Jump to current live market price & reset chart"
                  aria-label="Jump to current live market price"
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/95 dark:bg-[#1E222D]/95 border border-[#E0E3EB] dark:border-[#2A2E39] shadow-[0_2px_8px_rgba(19,23,34,0.12)] text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              </div>
            )}

            {activeTool !== 'cursor' && !replaySelecting && (
              <div className="pointer-events-none absolute bottom-[76px] left-1/2 -translate-x-1/2 z-30 px-2.5 py-1 rounded bg-[#2962FF] text-white text-[11px] font-medium shadow-sm whitespace-nowrap">
                {activeTool === 'zoom'
                  ? 'Zoom — Click chart to zoom in · Shift+Click to zoom out'
                  : (() => {
                      const meta = DRAWING_TOOL_META[activeTool as ActiveDrawingTool];
                      const progress =
                        meta.requiredPoints > 2 && pendingPoints.length > 0
                          ? ` (${pendingPoints.length + 1}/${meta.requiredPoints})`
                          : meta.interaction === 'multi_point' && pendingPoints.length > 0
                            ? ` (${pendingPoints.length} pts)`
                            : '';
                      const base =
                        pendingPoints.length > 0 && meta.hintNext ? meta.hintNext : meta.hintFirst;
                      return `${base}${progress}${stayInDrawingMode ? ' · Continuous' : ''}`;
                    })()}
              </div>
            )}
          </div>

          {/* TradingView Bottom Date Range & Timezone Bar (38px exact height) */}
          {!compact && (
            <div className="relative h-[38px] px-2.5 border-t border-[#EBEBEB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] flex items-center justify-between gap-2 text-[13px] shrink-0">
              <div className="min-w-0 flex-1 flex items-center gap-0.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    ['1D', 1],
                    ['5D', 5],
                    ['1M', 30],
                    ['3M', 90],
                    ['6M', 180],
                    ['YTD', Math.max(1, Math.floor((Date.now() - Date.UTC(new Date().getUTCFullYear(), 0, 1)) / 86400000))],
                    ['1Y', 365],
                    ['2Y', 730],
                    ['3Y', 1095],
                    ['5Y', 1825],
                    ['All', 'all'],
                  ] as const
                ).map(([label, span]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => handleRangeZoom(span)}
                    className="h-[28px] px-2 rounded-[4px] text-[13px] font-normal text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
                <span className="h-4 border-l border-[#E0E3EB] dark:border-[#2A2E39] mx-1.5 shrink-0" />
                <button
                  type="button"
                  onClick={() => setJumpDateOpen((v) => !v)}
                  title="Go to Date..."
                  aria-label="Go to Date"
                  className={`h-[28px] w-[28px] rounded-[4px] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    jumpDateOpen
                      ? 'text-[#2962FF] bg-[#2962FF]/10'
                      : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                  }`}
                >
                  <Calendar className="w-[15px] h-[15px] stroke-[1.6]" />
                </button>
                {historySpanLabel && (
                  <span
                    className="hidden xl:inline-flex items-center ml-2 text-[11px] tabular-nums text-[#787B86] whitespace-nowrap"
                    title={dataProvenance ? `Source: ${dataProvenance.provider}` : undefined}
                  >
                    {historySpanLabel}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 tabular-nums text-[12.5px] text-[#131722] dark:text-[#D1D4DC] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setTzMenuOpen((v) => !v);
                    setScaleMenuOpen(false);
                    setContextMenu(null);
                  }}
                  title="Click to change chart timezone"
                  className="h-[28px] px-2 rounded-[4px] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span>{liveClock}</span>
                </button>
                <span className="h-4 border-l border-[#E0E3EB] dark:border-[#2A2E39] mx-0.5 shrink-0" />
                <button
                  type="button"
                  onClick={() => setPercentScale((v) => !v)}
                  title={percentScale ? 'Disable Percentage scale' : 'Switch to Percentage price scale'}
                  aria-pressed={percentScale}
                  className={`h-[26px] px-1.5 rounded-[4px] text-[12px] font-medium transition-colors shrink-0 cursor-pointer ${
                    percentScale
                      ? 'bg-[#2962FF]/15 text-[#2962FF]'
                      : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                  }`}
                >
                  %
                </button>
                {onToggleLogScale && (
                  <button
                    type="button"
                    onClick={() => {
                      setPercentScale(false);
                      onToggleLogScale();
                    }}
                    title={appearance.logScale ? 'Switch to Linear price scale (Alt+L)' : 'Switch to Logarithmic price scale (Alt+L)'}
                    aria-pressed={Boolean(appearance.logScale) && !percentScale}
                    className={`h-[26px] px-1.5 rounded-[4px] text-[12px] font-medium transition-colors shrink-0 cursor-pointer ${
                      appearance.logScale && !percentScale
                        ? 'bg-[#2962FF]/15 text-[#2962FF]'
                        : 'text-[#131722] dark:text-[#D1D4DC] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39]'
                    }`}
                  >
                    log
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    chartRef.current?.priceScale('right').applyOptions({ autoScale: true });
                  }}
                  title="Auto-fit price scale to visible bars"
                  className="h-[26px] px-1.5 rounded-[4px] text-[12px] font-medium text-[#2962FF] hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] transition-colors shrink-0 cursor-pointer"
                >
                  auto
                </button>
              </div>

              {/* TradingView Timezone Picker Popover */}
              {tzMenuOpen && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute right-16 bottom-10 z-50 w-56 max-h-72 overflow-y-auto rounded-md border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#1E222D] shadow-xl py-1 text-xs"
                >
                  <div className="px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#787B86] border-b border-[#E0E3EB] dark:border-[#2A2E39] flex items-center gap-1.5">
                    <Clock className="w-3 h-3" />
                    Timezone
                  </div>
                  {TV_TIMEZONES.map((tz) => {
                    const active = timezone === tz.id || (tz.id === 'Etc/UTC' && timezone === 'UTC');
                    return (
                      <button
                        key={tz.id}
                        type="button"
                        onClick={() => {
                          onChangeTimezone?.(tz.id);
                          setTzMenuOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-[#F0F3FA] dark:hover:bg-[#2A2E39] ${
                          active ? 'text-[#2962FF] font-semibold' : 'text-[#131722] dark:text-[#D1D4DC]'
                        }`}
                      >
                        <span>
                          ({tz.offset}) {tz.label}
                        </span>
                        {active && <Check className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {!compact && jumpDateOpen && (
            <div
              onKeyDown={(e) => {
                if (e.key === 'Escape') setJumpDateOpen(false);
              }}
              className="absolute bottom-11 left-3 z-50 bg-white dark:bg-[#1E222D] border border-[#E0E3EB] dark:border-[#2A2E39] rounded-md shadow-xl p-2.5 flex items-center gap-2"
            >
              <span className="text-[11px] font-medium text-[#787B86]">Go to</span>
              <input
                type="date"
                autoFocus
                min="1950-01-01"
                max={new Date().toISOString().slice(0, 10)}
                value={jumpDateValue}
                onChange={(e) => setJumpDateValue(e.target.value)}
                className="text-xs px-2 py-1 rounded border border-[#E0E3EB] dark:border-[#2A2E39] bg-white dark:bg-[#131722] text-[#131722] dark:text-white outline-none focus:border-[#2962FF]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!jumpDateValue || !chartRef.current || bars.length === 0) return;
                  const targetSec = Math.floor(Date.parse(`${jumpDateValue}T00:00:00Z`) / 1000);
                  if (!Number.isFinite(targetSec)) return;
                  // If target date predates loaded intraday bars, switch to Daily automatically!
                  if (targetSec < bars[0].time && onRequestRangeTimeframe && !['1d', '1w', '1M', '3M', '6M', '12M'].includes(timeframe)) {
                    onRequestRangeTimeframe('1d', undefined, targetSec);
                    setJumpDateOpen(false);
                    return;
                  }
                  const halfSpan = Math.max(barStepSec * 35, 86400 * 5);
                  const from = Math.max(bars[0].time, targetSec - halfSpan);
                  const to = Math.min(bars[bars.length - 1].time, targetSec + halfSpan);
                  if (bars.length >= 2 && to > from) {
                    try {
                      chartRef.current.timeScale().setVisibleRange({
                        from: from as UTCTimestamp,
                        to: to as UTCTimestamp,
                      });
                    } catch {
                      // ignore transient empty series state
                    }
                  }
                  setJumpDateOpen(false);
                }}
                className="px-2.5 py-1 rounded bg-[#2962FF] hover:bg-[#1E53E5] text-white text-xs font-medium whitespace-nowrap"
              >
                Go to
              </button>
              <button
                type="button"
                onClick={() => setJumpDateOpen(false)}
                aria-label="Close calendar"
                className="p-1 rounded text-[#787B86] hover:text-[#131722] dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </>
      ) : (
        <div
          ref={widgetRef}
          className={`tradingview-widget-container flex-1 w-full ${
            compact ? 'min-h-[180px]' : 'min-h-[300px]'
          }`}
        />
      )}
    </div>
  );
}
