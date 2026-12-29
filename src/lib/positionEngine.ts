import { resolvePositionMetrics, type ResolvedPositionMetrics } from './drawingEngine';
import type {
  ChartDrawing,
  OHLCVBar,
  OrderType,
  PendingOrder,
  ReplayTrade,
  TradeRecord,
} from '../types/trading';

export type PositionDrawingTriggerState =
  | 'WAITING'
  | 'OPEN'
  | 'CLOSED_PROFIT'
  | 'CLOSED_LOSS';

export interface PositionDrawingSimulation {
  metrics: ResolvedPositionMetrics;
  state: PositionDrawingTriggerState;
  triggered: boolean;
  triggerTime: number | null;
  triggerPrice: number;
  activeEndTime: number;
  currentPrice: number;
  exitTime: number | null;
  exitPrice: number | null;
  pnl: number;
  pnlPct: number;
  rMultiple: number;
  endingBalance: number;
  targetEndingBalance: number;
  stopEndingBalance: number;
  isProfit: boolean;
}

/**
 * Simulates a TradingView Long/Short Position drawing tool against actual OHLCV bars.
 *
 * Rules matching TradingView's Position Tool behavior:
 * 1. Scans bars inside [p1.time, endTime] (inclusive of the entry bar).
 * 2. Entry triggers on the first bar in the window that touches/crosses entryPrice
 *    (or on p1.time itself if entryPrice lies within that bar's [low, high] or within 1 tick of close).
 * 3. Once triggered, scans forward up to endTime:
 *    - Checks stop-loss first (conservative fill) then take-profit on bars after trigger
 *      (and on the trigger bar if price moves past SL/TP away from open->entry).
 *    - If SL or TP hits, state becomes CLOSED_LOSS or CLOSED_PROFIT at that exact bar's time & price.
 *    - Otherwise remains OPEN with live P&L computed against livePrice (if box covers latest bar)
 *      or the closing price of the last bar inside the box.
 */
export function evaluatePositionDrawingTrigger(
  d: ChartDrawing,
  bars: OHLCVBar[],
  barStepSec: number,
  minMove: number,
  livePrice?: number,
): PositionDrawingSimulation {
  const metrics = resolvePositionMetrics(d, barStepSec, minMove);
  const {
    isLong,
    entryPrice,
    targetPrice,
    stopPrice,
    endTime,
    riskDist,
    accountSize,
    riskAmount,
    rewardAmount,
    quantity,
  } = metrics;

  const targetEndingBalance = accountSize + rewardAmount;
  const stopEndingBalance = accountSize - riskAmount;

  const waitingResult: PositionDrawingSimulation = {
    metrics,
    state: 'WAITING',
    triggered: false,
    triggerTime: null,
    triggerPrice: entryPrice,
    activeEndTime: d.p1.time,
    currentPrice: livePrice && livePrice > 0 ? livePrice : entryPrice,
    exitTime: null,
    exitPrice: null,
    pnl: 0,
    pnlPct: 0,
    rMultiple: 0,
    endingBalance: accountSize,
    targetEndingBalance,
    stopEndingBalance,
    isProfit: false,
  };

  if (bars.length === 0) return waitingResult;

  const startTime = d.p1.time;
  const latestBar = bars[bars.length - 1];
  const tickTol = Math.max(minMove * 1.5, entryPrice * 1e-6);

  // Binary search for first bar with time >= startTime - barStepSec * 0.5
  const searchStart = startTime - Math.max(1, Math.floor(barStepSec * 0.5));
  let lo = 0;
  let hi = bars.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid].time < searchStart) lo = mid + 1;
    else hi = mid - 1;
  }
  const firstIdx = Math.max(0, lo);

  let triggerIdx = -1;
  let triggerTime: number | null = null;
  let prevClose: number | null = firstIdx > 0 ? bars[firstIdx - 1].close : null;

  for (let i = firstIdx; i < bars.length; i++) {
    const b = bars[i];
    if (b.time > endTime) break;

    const touchesRange = b.low - tickTol <= entryPrice && b.high + tickTol >= entryPrice;
    const gappedAcross =
      prevClose !== null &&
      ((prevClose < entryPrice && b.open >= entryPrice) ||
        (prevClose > entryPrice && b.open <= entryPrice));

    if (touchesRange || gappedAcross) {
      triggerIdx = i;
      triggerTime = b.time;
      break;
    }
    prevClose = b.close;
  }

  if (triggerIdx === -1 || triggerTime === null) {
    return waitingResult;
  }

  let exitTime: number | null = null;
  let exitPrice: number | null = null;
  let state: PositionDrawingTriggerState = 'OPEN';
  let lastInWindowBar = bars[triggerIdx];

  for (let i = triggerIdx; i < bars.length; i++) {
    const b = bars[i];
    if (b.time > endTime) break;
    lastInWindowBar = b;

    // On the exact entry bar, only evaluate SL/TP if it wasn't simply placed at the current forming candle's close
    const isLatestTriggerBar = i === triggerIdx && i === bars.length - 1;
    if (isLatestTriggerBar) {
      const checkPrice = livePrice && livePrice > 0 ? livePrice : b.close;
      const hitSl = isLong ? checkPrice <= stopPrice : checkPrice >= stopPrice;
      const hitTp = isLong ? checkPrice >= targetPrice : checkPrice <= targetPrice;
      if (hitSl) {
        state = 'CLOSED_LOSS';
        exitTime = b.time;
        exitPrice = stopPrice;
        break;
      }
      if (hitTp) {
        state = 'CLOSED_PROFIT';
        exitTime = b.time;
        exitPrice = targetPrice;
        break;
      }
      continue;
    }

    // For historical bars strictly after trigger (or completed trigger bar where entry was hit intraday)
    if (i > triggerIdx) {
      const hitSl = isLong ? b.low <= stopPrice : b.high >= stopPrice;
      const hitTp = isLong ? b.high >= targetPrice : b.low <= targetPrice;
      if (hitSl) {
        state = 'CLOSED_LOSS';
        exitTime = b.time;
        exitPrice = stopPrice;
        break;
      }
      if (hitTp) {
        state = 'CLOSED_PROFIT';
        exitTime = b.time;
        exitPrice = targetPrice;
        break;
      }
    }
  }

  const boxCoversLatest = endTime >= latestBar.time;
  const markPrice =
    exitPrice !== null
      ? exitPrice
      : boxCoversLatest && typeof livePrice === 'number' && livePrice > 0
        ? livePrice
        : lastInWindowBar.close;

  const priceDelta = isLong ? markPrice - entryPrice : entryPrice - markPrice;
  const pnl = Number((priceDelta * quantity).toFixed(2));
  const pnlPct = accountSize > 0 ? (pnl / accountSize) * 100 : 0;
  const rMultiple = riskDist > 0 ? priceDelta / riskDist : 0;
  const endingBalance = Number((accountSize + pnl).toFixed(2));
  const activeEndTime = exitTime ?? lastInWindowBar.time;

  return {
    metrics,
    state,
    triggered: true,
    triggerTime,
    triggerPrice: entryPrice,
    activeEndTime: Math.max(triggerTime, activeEndTime),
    currentPrice: markPrice,
    exitTime,
    exitPrice,
    pnl,
    pnlPct,
    rMultiple,
    endingBalance,
    targetEndingBalance,
    stopEndingBalance,
    isProfit: pnl >= 0,
  };
}

/**
 * Infers TradingView Limit vs Stop vs Market order type from side, desired entry price, and live price.
 * - LONG below market => LIMIT; LONG above market => STOP
 * - SHORT above market => LIMIT; SHORT below market => STOP
 */
export function inferOrderTypeFromPrice(
  side: 'LONG' | 'SHORT',
  entryPrice: number,
  currentPrice: number,
  minMove = 1e-6,
): OrderType {
  if (!Number.isFinite(entryPrice) || !Number.isFinite(currentPrice) || currentPrice <= 0) {
    return 'MARKET';
  }
  const tol = Math.max(minMove * 1.5, currentPrice * 1e-5);
  if (Math.abs(entryPrice - currentPrice) <= tol) return 'MARKET';
  if (side === 'LONG') {
    return entryPrice < currentPrice ? 'LIMIT' : 'STOP';
  }
  return entryPrice > currentPrice ? 'LIMIT' : 'STOP';
}

/**
 * Evaluates whether a Pending Limit or Stop order is triggered by a candle's [low, high] or live price.
 * Exact TradingView semantics:
 * - BUY LIMIT:  low <= entryPrice
 * - SELL LIMIT: high >= entryPrice
 * - BUY STOP:   high >= entryPrice
 * - SELL STOP:  low <= entryPrice
 */
export function evaluatePendingOrderTrigger(
  order: PendingOrder,
  barLow: number,
  barHigh: number,
  livePrice?: number,
): boolean {
  const effectiveLow =
    typeof livePrice === 'number' && livePrice > 0 ? Math.min(barLow, livePrice) : barLow;
  const effectiveHigh =
    typeof livePrice === 'number' && livePrice > 0 ? Math.max(barHigh, livePrice) : barHigh;

  if (order.side === 'LONG' && order.orderType === 'LIMIT') {
    return effectiveLow <= order.entryPrice;
  }
  if (order.side === 'SHORT' && order.orderType === 'LIMIT') {
    return effectiveHigh >= order.entryPrice;
  }
  if (order.side === 'LONG' && order.orderType === 'STOP') {
    return effectiveHigh >= order.entryPrice;
  }
  // SHORT + STOP
  return effectiveLow <= order.entryPrice;
}

export interface ActivePositionOverlayItem {
  id: string;
  source: 'live' | 'replay';
  symbol: string;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  entryTime: number;
  stopLoss: number;
  takeProfit: number;
  quantity: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  projectedTpPnl: number | null;
  projectedSlPnl: number | null;
  rr: number | null;
  currentPrice: number;
  linkedDrawingId?: string;
  rawLiveTrade?: TradeRecord;
  rawReplayTrade?: ReplayTrade;
}

export function buildActivePositionItem(
  trade:
    | { source: 'live'; data: TradeRecord }
    | { source: 'replay'; data: ReplayTrade },
  currentPrice: number,
  accountCapital: number,
): ActivePositionOverlayItem {
  const t = trade.data;
  const mark = Number.isFinite(currentPrice) && currentPrice > 0 ? currentPrice : t.entryPrice;
  const priceDiff = t.side === 'LONG' ? mark - t.entryPrice : t.entryPrice - mark;
  const unrealizedPnl = Number((priceDiff * t.quantity).toFixed(2));
  const denom = Math.max(1, accountCapital || t.entryPrice * t.quantity || 1);
  const unrealizedPnlPct = Number(((unrealizedPnl / denom) * 100).toFixed(2));

  const hasSl = Number.isFinite(t.stopLoss) && t.stopLoss > 0;
  const hasTp = Number.isFinite(t.takeProfit) && t.takeProfit > 0;

  const projectedTpPnl = hasTp
    ? Number(
        (
          (t.side === 'LONG' ? t.takeProfit - t.entryPrice : t.entryPrice - t.takeProfit) *
          t.quantity
        ).toFixed(2),
      )
    : null;

  const projectedSlPnl = hasSl
    ? Number(
        (
          (t.side === 'LONG' ? t.stopLoss - t.entryPrice : t.entryPrice - t.stopLoss) *
          t.quantity
        ).toFixed(2),
      )
    : null;

  const riskDist = hasSl ? Math.abs(t.entryPrice - t.stopLoss) : 0;
  const rewardDist = hasTp ? Math.abs(t.takeProfit - t.entryPrice) : 0;
  const rr = riskDist > 0 && rewardDist > 0 ? Number((rewardDist / riskDist).toFixed(2)) : null;

  const entryTime =
    trade.source === 'replay'
      ? trade.data.entryTime
      : trade.data.entryTime ??
        Math.floor(
          (Date.parse(trade.data.executedAt) || Date.now()) / 1000,
        );

  return {
    id: t.id,
    source: trade.source,
    symbol: t.symbol,
    side: t.side,
    entryPrice: t.entryPrice,
    entryTime,
    stopLoss: hasSl ? t.stopLoss : 0,
    takeProfit: hasTp ? t.takeProfit : 0,
    quantity: t.quantity,
    unrealizedPnl,
    unrealizedPnlPct,
    projectedTpPnl,
    projectedSlPnl,
    rr,
    currentPrice: mark,
    linkedDrawingId: t.linkedDrawingId,
    rawLiveTrade: trade.source === 'live' ? trade.data : undefined,
    rawReplayTrade: trade.source === 'replay' ? trade.data : undefined,
  };
}

export function formatSignedCurrency(value: number): string {
  if (!Number.isFinite(value)) return '$0.00';
  const sign = value >= 0 ? '+' : '-';
  const abs = Math.abs(value);
  return `${sign}$${abs >= 1000 ? abs.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : abs.toFixed(2)}`;
}

export function formatCompactQty(qty: number): string {
  if (!Number.isFinite(qty) || qty <= 0) return '0';
  if (qty >= 1_000_000) return `${(qty / 1_000_000).toFixed(2)}M`;
  if (qty >= 10_000) return `${(qty / 1_000).toFixed(1)}K`;
  if (qty >= 100) return Math.round(qty).toLocaleString();
  if (qty >= 1) return Number(qty.toFixed(2)).toString();
  return Number(qty.toFixed(4)).toString();
}
