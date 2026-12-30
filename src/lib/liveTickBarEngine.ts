import type { MarketCategory, OHLCVBar, Timeframe } from '../types/trading';

export function timeframeToStepSeconds(tf: Timeframe): number {
  switch (tf) {
    case '1m':
      return 60;
    case '2m':
      return 120;
    case '3m':
      return 180;
    case '5m':
      return 300;
    case '15m':
      return 900;
    case '30m':
      return 1800;
    case '45m':
      return 2700;
    case '1h':
      return 3600;
    case '2h':
      return 7200;
    case '3h':
      return 10800;
    case '4h':
      return 14400;
    case '1d':
      return 86400;
    case '1w':
      return 604800;
    case '1M':
      return 2592000;
    case '3M':
      return 7776000;
    case '6M':
      return 15552000;
    case '12M':
      return 31536000;
  }
}

export function isDailyOrHigherTimeframe(tf: Timeframe): boolean {
  return (
    tf === '1d' ||
    tf === '1w' ||
    tf === '1M' ||
    tf === '3M' ||
    tf === '6M' ||
    tf === '12M'
  );
}

export function roundPriceToScale(val: number, pricescale: number): number {
  const scale = Number.isFinite(pricescale) && pricescale > 0 ? pricescale : 100;
  return Math.round(val * scale) / scale;
}

/**
 * Aligns any Unix timestamp (seconds) to the exact canonical candle bucket start time
 * for all 17 supported timeframes (1m through 12M).
 * For non-crypto daily bars, Sunday >= 21:00 UTC rolls forward into Monday 00:00 UTC
 * to match Forex/Metals/Futures weekly session conventions.
 */
export function alignTimeToTimeframeBucket(
  unixSec: number,
  tf: Timeframe,
  market?: MarketCategory,
): number {
  const step = timeframeToStepSeconds(tf);
  if (tf === '1d') {
    const d0 = new Date(unixSec * 1000);
    const shouldRollSundayToMonday =
      market !== undefined &&
      market !== 'crypto' &&
      d0.getUTCDay() === 0 &&
      d0.getUTCHours() >= 21;
    const shiftedSec = shouldRollSundayToMonday ? unixSec + 3 * 3600 : unixSec;
    const d = new Date(shiftedSec * 1000);
    return Math.floor(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0) / 1000,
    );
  }
  if (tf === '1w') {
    const d = new Date(unixSec * 1000);
    const diff = (d.getUTCDay() + 6) % 7; // Monday UTC
    return Math.floor(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diff, 0, 0, 0) / 1000,
    );
  }
  if (tf === '1M') {
    const d = new Date(unixSec * 1000);
    return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 0, 0) / 1000);
  }
  if (tf === '3M') {
    const d = new Date(unixSec * 1000);
    const qMonth = Math.floor(d.getUTCMonth() / 3) * 3;
    return Math.floor(Date.UTC(d.getUTCFullYear(), qMonth, 1, 0, 0, 0) / 1000);
  }
  if (tf === '6M') {
    const d = new Date(unixSec * 1000);
    const hMonth = Math.floor(d.getUTCMonth() / 6) * 6;
    return Math.floor(Date.UTC(d.getUTCFullYear(), hMonth, 1, 0, 0, 0) / 1000);
  }
  if (tf === '12M') {
    const d = new Date(unixSec * 1000);
    return Math.floor(Date.UTC(d.getUTCFullYear(), 0, 1, 0, 0, 0) / 1000);
  }
  return Math.floor(unixSec / step) * step;
}

/**
 * Merges bars sharing the same canonical timestamp bucket instead of destructively
 * overwriting the bucket with a trailing live snapshot stub (e.g. Yahoo Finance appending
 * an unaligned O=H=L=C live tick inside the active 5m/15m/1h candle).
 */
export function mergeAndSortBars(bars: OHLCVBar[]): OHLCVBar[] {
  const byTime = new Map<number, OHLCVBar>();
  for (const b of bars) {
    const existing = byTime.get(b.time);
    if (!existing) {
      byTime.set(b.time, { ...b });
    } else {
      const mergedHigh = Math.max(existing.high, b.high, existing.open, b.close);
      const mergedLow = Math.min(existing.low, b.low, existing.open, b.close);
      byTime.set(b.time, {
        time: existing.time,
        open: existing.open,
        high: mergedHigh,
        low: mergedLow,
        close: b.close,
        volume: Math.max(existing.volume, b.volume),
      });
    }
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

export function isNonCryptoWeekendIntraday(unixSec: number, tf: Timeframe, market?: MarketCategory): boolean {
  if (!market || market === 'crypto' || isDailyOrHigherTimeframe(tf)) return false;
  const d = new Date(unixSec * 1000);
  const utcDay = d.getUTCDay();
  const utcHour = d.getUTCHours();
  if (utcDay === 6) return true;
  if (market === 'stocks' && utcDay === 0) return true;
  if (market === 'forex' || market === 'metals' || market === 'futures') {
    if (utcDay === 5 && utcHour >= 22) return true;
    if (utcDay === 0 && utcHour < 21) return true;
  }
  return false;
}

export interface LiveTickApplyOptions {
  price: number;
  timeSec: number;
  tf: Timeframe;
  pricescale: number;
  market?: MarketCategory;
  symbol?: string;
}

export interface LiveTickApplyResult {
  bars: OHLCVBar[];
  changed: boolean;
  rolledOver: boolean;
  needsHistoryRefetch: boolean;
}

/**
 * Applies a single real-time live market tick onto an OHLCV series for ANY timeframe (1m..12M):
 * - Updates the active candle in-place (close/high/low) when tick falls in the current bucket.
 * - Rolls over into a new live candle cleanly when tick crosses the timeframe boundary.
 * - Preserves continuity (open = prior close when contiguous, or tick price across session gaps).
 * - Guards against stale out-of-order ticks, weekend ghost bars, and cross-provider spike jumps.
 */
export function applyLiveTickToBarSeries(
  bars: OHLCVBar[],
  opts: LiveTickApplyOptions,
): LiveTickApplyResult {
  if (!Array.isArray(bars) || bars.length === 0) {
    return { bars, changed: false, rolledOver: false, needsHistoryRefetch: false };
  }
  if (!Number.isFinite(opts.price) || opts.price <= 0 || !Number.isFinite(opts.timeSec) || opts.timeSec <= 0) {
    return { bars, changed: false, rolledOver: false, needsHistoryRefetch: false };
  }

  const last = bars[bars.length - 1];
  if (!last || last.close <= 0) {
    return { bars, changed: false, rolledOver: false, needsHistoryRefetch: false };
  }

  const price = roundPriceToScale(opts.price, opts.pricescale);
  const jumpPct = Math.abs(price - last.close) / last.close;
  const isFxOrMetals =
    opts.market === 'forex' ||
    opts.market === 'metals' ||
    Boolean(opts.symbol?.startsWith('FX_IDC:') || opts.symbol?.startsWith('METALS:'));
  const isCrypto = opts.market === 'crypto' || Boolean(opts.symbol?.startsWith('CRYPTO:'));
  const maxAllowedJump = isFxOrMetals ? 0.015 : isCrypto ? 0.08 : 0.05;
  if (jumpPct > maxAllowedJump) {
    return { bars, changed: false, rolledOver: false, needsHistoryRefetch: true };
  }

  // Never create phantom weekend intraday bars on closed non-crypto markets
  if (isNonCryptoWeekendIntraday(opts.timeSec, opts.tf, opts.market)) {
    return { bars, changed: false, rolledOver: false, needsHistoryRefetch: false };
  }

  const bucketTime = alignTimeToTimeframeBucket(opts.timeSec, opts.tf, opts.market);

  // Ignore ticks older than the active bar's bucket
  if (bucketTime < last.time) {
    return { bars, changed: false, rolledOver: false, needsHistoryRefetch: false };
  }

  // Same candle bucket -> update close/high/low in place
  if (bucketTime === last.time) {
    const nextHigh = Math.max(last.high, price);
    const nextLow = Math.min(last.low, price);
    if (last.close === price && last.high === nextHigh && last.low === nextLow) {
      return { bars, changed: false, rolledOver: false, needsHistoryRefetch: false };
    }
    const updated: OHLCVBar = {
      ...last,
      close: price,
      high: nextHigh,
      low: nextLow,
    };
    return {
      bars: [...bars.slice(0, -1), updated],
      changed: true,
      rolledOver: false,
      needsHistoryRefetch: false,
    };
  }

  // Newer candle bucket -> roll over cleanly into a new live candle!
  const stepSec = timeframeToStepSeconds(opts.tf);
  const gapSec = bucketTime - last.time;
  const isContiguous = gapSec <= stepSec * 3;
  const openPrice = isContiguous ? last.close : price;
  const newBar: OHLCVBar = {
    time: bucketTime,
    open: openPrice,
    high: Math.max(openPrice, price),
    low: Math.min(openPrice, price),
    close: price,
    volume: 0,
  };
  return {
    bars: [...bars, newBar],
    changed: true,
    rolledOver: true,
    needsHistoryRefetch: false,
  };
}

/**
 * Reconciles a periodic REST history refresh against the client's existing series without:
 * 1. Dropping earlier infinite-scrolled historical bars; or
 * 2. Reverting live streaming ticks / rolled-over candles when the REST cache or upstream
 *    provider lags behind the real-time WebSocket tick feed.
 */
export function mergeRefreshedHistoryWithLiveBars(
  existing: OHLCVBar[],
  incoming: OHLCVBar[],
  tf: Timeframe,
): OHLCVBar[] {
  if (!incoming || incoming.length === 0) return existing;
  if (!existing || existing.length === 0) return incoming;

  const incomingFirstTime = incoming[0].time;
  const incomingLast = incoming[incoming.length - 1];
  const existingLast = existing[existing.length - 1];

  // 1. Preserve any earlier infinite-scrolled history before incoming[0]
  const earlierPrefix =
    existing[0].time < incomingFirstTime
      ? existing.filter((b) => b.time < incomingFirstTime)
      : [];

  // 2. Preserve live right-edge ticks/candles that are newer than incoming's last bar
  const merged = [...earlierPrefix, ...incoming];
  if (existingLast.time === incomingLast.time) {
    // Same active candle bucket: keep incoming's authoritative open/volume while preserving
    // live tick extremes (high/low) and the fresher live close if existing was actively ticked
    const lastIdx = merged.length - 1;
    const base = merged[lastIdx];
    const stepSec = timeframeToStepSeconds(tf);
    const nowSec = Math.floor(Date.now() / 1000);
    const isActiveBucket = nowSec - base.time < stepSec * 2;
    if (isActiveBucket) {
      merged[lastIdx] = {
        ...base,
        high: Math.max(base.high, existingLast.high),
        low: Math.min(base.low, existingLast.low),
        close: existingLast.close,
        volume: Math.max(base.volume, existingLast.volume),
      };
    }
  } else if (existingLast.time > incomingLast.time) {
    // Client has already rolled over into newer live candle(s) via real-time ticks while REST history lags
    const newerTail = existing.filter((b) => b.time > incomingLast.time);
    merged.push(...newerTail);
  }

  return merged;
}
