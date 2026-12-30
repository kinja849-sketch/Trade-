import { roundPriceToScale } from '../src/lib/liveTickBarEngine';
import {
  getLatestStreamTick,
  setLatestStreamTick,
  type LiveStreamTick,
} from './liveTickCache';
import {
  findSymbolMeta,
  getBinancePairForSymbol,
  getLiveQuotesBatch,
  getYahooTickerForSymbol,
} from './marketData';

export interface DecodedYahooPricingData {
  id?: string;
  price?: number;
  timeMs?: number;
  changePercent?: number;
  change?: number;
  bid?: number;
  ask?: number;
  marketHours?: number;
}

/**
 * Decodes Yahoo Finance WebSocket (`wss://streamer.finance.yahoo.com`)
 * base64-encoded protobuf PricingData payloads with zero external dependencies.
 */
export function decodeYahooPricingProtobuf(base64Payload: string): DecodedYahooPricingData | null {
  try {
    const buf = Buffer.from(base64Payload, 'base64');
    if (buf.length < 4) return null;
    let i = 0;
    const out: DecodedYahooPricingData = {};

    const readVarint = (): bigint | null => {
      let res = 0n;
      let shift = 0n;
      while (i < buf.length && shift < 70n) {
        const b = buf[i++];
        res |= BigInt(b & 0x7f) << shift;
        if ((b & 0x80) === 0) return res;
        shift += 7n;
      }
      return null;
    };

    const decodeSint64 = (v: bigint): number => Number((v >> 1n) ^ -(v & 1n));

    while (i < buf.length) {
      const tagBig = readVarint();
      if (tagBig === null) break;
      const tag = Number(tagBig);
      const field = tag >> 3;
      const wireType = tag & 7;

      if (wireType === 0) {
        const v = readVarint();
        if (v === null) break;
        if (field === 3) {
          const t = decodeSint64(v);
          out.timeMs = t > 0 && t < 1e11 ? t * 1000 : t;
        } else if (field === 6) {
          out.marketHours = Number(v);
        }
      } else if (wireType === 1) {
        if (i + 8 > buf.length) break;
        i += 8;
      } else if (wireType === 2) {
        const lenBig = readVarint();
        if (lenBig === null) break;
        const len = Number(lenBig);
        if (len < 0 || i + len > buf.length) break;
        if (field === 1) {
          out.id = buf.subarray(i, i + len).toString('utf8');
        }
        i += len;
      } else if (wireType === 5) {
        if (i + 4 > buf.length) break;
        const f = buf.readFloatLE(i);
        i += 4;
        if (Number.isFinite(f)) {
          if (field === 2) out.price = f;
          else if (field === 8) out.changePercent = f;
          else if (field === 12) out.change = f;
          else if (field === 23) out.bid = f;
          else if (field === 25) out.ask = f;
        }
      } else {
        break;
      }
    }

    if (!out.id || typeof out.price !== 'number' || !Number.isFinite(out.price) || out.price <= 0) {
      return null;
    }
    return out;
  } catch {
    return null;
  }
}

type TickListener = (tick: LiveStreamTick) => void;

interface ClientSubscription {
  id: number;
  symbols: Set<string>;
  onTick: TickListener;
}

class LiveMarketTickHub {
  private nextSubId = 1;
  private subscribers = new Map<number, ClientSubscription>();
  private symbolRefCounts = new Map<string, number>();

  // Reverse lookups from upstream ticker -> canonical StratView symbols
  private yahooToSymbols = new Map<string, Set<string>>();
  private binanceToSymbols = new Map<string, Set<string>>();

  // Upstream WebSockets
  private yahooWs: WebSocket | null = null;
  private yahooSubscribed = new Set<string>();
  private yahooReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private yahooBackoffMs = 1000;

  private binanceWs: WebSocket | null = null;
  private binanceStreamsKey = '';
  private binanceReconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private binanceBackoffMs = 1000;
  private binanceHostIdx = 0;

  // Throttle high-frequency crypto ticks per symbol so SSE & UI stay 60fps smooth
  private lastEmitAtBySymbol = new Map<string, number>();
  private lastEmittedPriceBySymbol = new Map<string, number>();

  // Fallback REST refresher ONLY for symbols whose WS hasn't delivered a tick recently
  private fallbackTimer: ReturnType<typeof setInterval> | null = null;
  private fallbackInFlight = false;

  subscribe(rawSymbols: string[], onTick: TickListener): () => void {
    const canonicalSymbols = Array.from(
      new Set(
        rawSymbols
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 40)
          .map((s) => findSymbolMeta(s).symbol),
      ),
    );

    const subId = this.nextSubId++;
    const symbolSet = new Set(canonicalSymbols);
    this.subscribers.set(subId, { id: subId, symbols: symbolSet, onTick });

    let upstreamChanged = false;
    for (const sym of canonicalSymbols) {
      const prev = this.symbolRefCounts.get(sym) ?? 0;
      this.symbolRefCounts.set(sym, prev + 1);
      if (prev === 0) {
        this.registerSymbolUpstream(sym);
        upstreamChanged = true;
      }

      // Immediately deliver fresh cached stream tick to newly connected client
      const cached = getLatestStreamTick(sym, 60_000);
      if (cached) {
        try {
          onTick(cached);
        } catch {
          // ignore closed listener
        }
      }
    }

    if (upstreamChanged) {
      this.syncYahooConnection();
      this.syncBinanceConnection();
    }
    this.ensureFallbackTimer();

    // Give live WebSocket streams ~2.5s to deliver pure real-time ticks first;
    // only seed via REST for symbols that didn't emit on WS (avoids cold-start REST/WS basis wicks).
    const seedTimer = setTimeout(() => {
      if (this.subscribers.size === 0) return;
      const stillUnseeded = canonicalSymbols.filter(
        (s) => (this.symbolRefCounts.get(s) ?? 0) > 0 && !getLatestStreamTick(s, 15_000),
      );
      if (stillUnseeded.length > 0) {
        void this.seedSymbolsViaRest(stillUnseeded);
      }
    }, 2500);
    if (typeof seedTimer.unref === 'function') seedTimer.unref();

    return () => {
      const existing = this.subscribers.get(subId);
      if (!existing) return;
      this.subscribers.delete(subId);

      let removedAny = false;
      for (const sym of existing.symbols) {
        const nextCount = (this.symbolRefCounts.get(sym) ?? 1) - 1;
        if (nextCount <= 0) {
          this.symbolRefCounts.delete(sym);
          this.unregisterSymbolUpstream(sym);
          removedAny = true;
        } else {
          this.symbolRefCounts.set(sym, nextCount);
        }
      }

      if (removedAny) {
        this.syncYahooConnection();
        this.syncBinanceConnection();
      }
      if (this.subscribers.size === 0) {
        this.stopAllConnections();
      }
    };
  }

  private registerSymbolUpstream(symbol: string): void {
    const binancePair = getBinancePairForSymbol(symbol);
    if (binancePair) {
      const key = binancePair.toUpperCase();
      let set = this.binanceToSymbols.get(key);
      if (!set) {
        set = new Set();
        this.binanceToSymbols.set(key, set);
      }
      set.add(symbol);
      return;
    }

    const yahooTicker = getYahooTickerForSymbol(symbol);
    if (yahooTicker) {
      let set = this.yahooToSymbols.get(yahooTicker);
      if (!set) {
        set = new Set();
        this.yahooToSymbols.set(yahooTicker, set);
      }
      set.add(symbol);
    }
  }

  private unregisterSymbolUpstream(symbol: string): void {
    for (const [k, set] of this.binanceToSymbols.entries()) {
      set.delete(symbol);
      if (set.size === 0) this.binanceToSymbols.delete(k);
    }
    for (const [k, set] of this.yahooToSymbols.entries()) {
      set.delete(symbol);
      if (set.size === 0) this.yahooToSymbols.delete(k);
    }
  }

  private broadcastTick(tick: LiveStreamTick, minIntervalMs = 150): void {
    setLatestStreamTick(tick);

    const now = Date.now();
    const lastAt = this.lastEmitAtBySymbol.get(tick.symbol) ?? 0;
    const lastPx = this.lastEmittedPriceBySymbol.get(tick.symbol);
    if (lastPx === tick.price && now - lastAt < 2500) {
      return;
    }
    if (now - lastAt < minIntervalMs) {
      return;
    }
    this.lastEmitAtBySymbol.set(tick.symbol, now);
    this.lastEmittedPriceBySymbol.set(tick.symbol, tick.price);

    for (const sub of this.subscribers.values()) {
      if (sub.symbols.has(tick.symbol)) {
        try {
          sub.onTick(tick);
        } catch {
          // ignore dead subscriber
        }
      }
    }
  }

  private syncYahooConnection(): void {
    const desired = Array.from(this.yahooToSymbols.keys());
    if (desired.length === 0) {
      if (this.yahooReconnectTimer) {
        clearTimeout(this.yahooReconnectTimer);
        this.yahooReconnectTimer = null;
      }
      if (this.yahooWs) {
        try {
          this.yahooWs.close();
        } catch {
          // ignore
        }
        this.yahooWs = null;
        this.yahooSubscribed.clear();
      }
      return;
    }

    if (this.yahooWs && this.yahooWs.readyState === WebSocket.OPEN) {
      const toAdd = desired.filter((t) => !this.yahooSubscribed.has(t));
      const toRemove = Array.from(this.yahooSubscribed).filter((t) => !this.yahooToSymbols.has(t));
      try {
        if (toAdd.length > 0) {
          this.yahooWs.send(JSON.stringify({ subscribe: toAdd }));
          for (const t of toAdd) this.yahooSubscribed.add(t);
        }
        if (toRemove.length > 0) {
          this.yahooWs.send(JSON.stringify({ unsubscribe: toRemove }));
          for (const t of toRemove) this.yahooSubscribed.delete(t);
        }
      } catch {
        // will reconnect on close/error
      }
      return;
    }

    if (this.yahooWs && this.yahooWs.readyState === WebSocket.CONNECTING) {
      return;
    }

    this.openYahooWebSocket();
  }

  private openYahooWebSocket(): void {
    if (this.yahooToSymbols.size === 0) return;
    if (typeof WebSocket === 'undefined') return;

    try {
      const ws = new WebSocket('wss://streamer.finance.yahoo.com');
      this.yahooWs = ws;
      this.yahooSubscribed.clear();

      ws.onopen = () => {
        this.yahooBackoffMs = 1000;
        const tickers = Array.from(this.yahooToSymbols.keys());
        if (tickers.length > 0) {
          try {
            ws.send(JSON.stringify({ subscribe: tickers }));
            for (const t of tickers) this.yahooSubscribed.add(t);
          } catch {
            // ignore
          }
        }
      };

      ws.onmessage = (ev) => {
        const decoded = decodeYahooPricingProtobuf(String(ev.data ?? ''));
        if (!decoded?.id || !decoded.price) return;
        const symbols = this.yahooToSymbols.get(decoded.id);
        if (!symbols || symbols.size === 0) return;

        const nowMs = Date.now();
        const tsSec =
          decoded.timeMs && Number.isFinite(decoded.timeMs) && decoded.timeMs > 1_000_000_000_000
            ? Math.floor(decoded.timeMs / 1000)
            : Math.floor(nowMs / 1000);

        for (const sym of symbols) {
          const meta = findSymbolMeta(sym);
          const price = roundPriceToScale(decoded.price, meta.pricescale);
          const bid =
            typeof decoded.bid === 'number' && decoded.bid > 0
              ? roundPriceToScale(decoded.bid, meta.pricescale)
              : undefined;
          const ask =
            typeof decoded.ask === 'number' && decoded.ask > 0
              ? roundPriceToScale(decoded.ask, meta.pricescale)
              : undefined;
          const change =
            typeof decoded.change === 'number' && Number.isFinite(decoded.change)
              ? roundPriceToScale(decoded.change, meta.pricescale)
              : undefined;
          const changePct =
            typeof decoded.changePercent === 'number' && Number.isFinite(decoded.changePercent)
              ? Number(decoded.changePercent.toFixed(2))
              : undefined;

          this.broadcastTick(
            {
              symbol: sym,
              price,
              bid,
              ask,
              change,
              changePct,
              tsSec,
              receivedAtMs: nowMs,
              provider: 'Yahoo WS',
            },
            150,
          );
        }
      };

      const scheduleReconnect = () => {
        if (this.yahooWs === ws) {
          this.yahooWs = null;
          this.yahooSubscribed.clear();
        }
        if (this.yahooToSymbols.size === 0 || this.yahooReconnectTimer) return;
        const delay = this.yahooBackoffMs;
        this.yahooBackoffMs = Math.min(20_000, this.yahooBackoffMs * 2);
        this.yahooReconnectTimer = setTimeout(() => {
          this.yahooReconnectTimer = null;
          if (this.yahooToSymbols.size > 0) this.openYahooWebSocket();
        }, delay);
        if (typeof this.yahooReconnectTimer.unref === 'function') {
          this.yahooReconnectTimer.unref();
        }
      };

      ws.onclose = scheduleReconnect;
      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore environment without WS
    }
  }

  private syncBinanceConnection(): void {
    const pairs = Array.from(this.binanceToSymbols.keys()).sort();
    const streamsKey = pairs.map((p) => `${p.toLowerCase()}@miniTicker`).join('/');

    if (pairs.length === 0) {
      if (this.binanceReconnectTimer) {
        clearTimeout(this.binanceReconnectTimer);
        this.binanceReconnectTimer = null;
      }
      if (this.binanceWs) {
        try {
          this.binanceWs.close();
        } catch {
          // ignore
        }
        this.binanceWs = null;
        this.binanceStreamsKey = '';
      }
      return;
    }

    if (
      this.binanceWs &&
      this.binanceStreamsKey === streamsKey &&
      (this.binanceWs.readyState === WebSocket.OPEN ||
        this.binanceWs.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    if (this.binanceWs) {
      const old = this.binanceWs;
      this.binanceWs = null;
      try {
        old.close();
      } catch {
        // ignore
      }
    }

    this.openBinanceWebSocket(streamsKey);
  }

  private openBinanceWebSocket(streamsKey: string): void {
    if (!streamsKey || this.binanceToSymbols.size === 0) return;
    if (typeof WebSocket === 'undefined') return;

    const hosts = [
      'wss://data-stream.binance.vision/stream?streams=',
      'wss://stream.binance.com:9443/stream?streams=',
    ];
    const url = `${hosts[this.binanceHostIdx % hosts.length]}${streamsKey}`;
    this.binanceStreamsKey = streamsKey;

    try {
      const ws = new WebSocket(url);
      this.binanceWs = ws;

      ws.onopen = () => {
        this.binanceBackoffMs = 1000;
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data ?? '')) as {
            data?: {
              s?: string; // symbol e.g. BTCUSDT
              c?: string; // close/last price
              o?: string; // 24h open
              E?: number; // event time ms
            };
          };
          const d = parsed?.data;
          if (!d?.s || !d.c) return;
          const pairKey = d.s.toUpperCase();
          const symbols = this.binanceToSymbols.get(pairKey);
          if (!symbols || symbols.size === 0) return;

          const rawPrice = Number(d.c);
          const rawOpen24 = Number(d.o);
          if (!Number.isFinite(rawPrice) || rawPrice <= 0) return;

          const nowMs = Date.now();
          const tsSec =
            typeof d.E === 'number' && Number.isFinite(d.E)
              ? Math.floor(d.E / 1000)
              : Math.floor(nowMs / 1000);

          for (const sym of symbols) {
            const meta = findSymbolMeta(sym);
            const price = roundPriceToScale(rawPrice, meta.pricescale);
            const hasOpen = Number.isFinite(rawOpen24) && rawOpen24 > 0;
            const change = hasOpen ? roundPriceToScale(rawPrice - rawOpen24, meta.pricescale) : undefined;
            const changePct = hasOpen
              ? Number((((rawPrice - rawOpen24) / rawOpen24) * 100).toFixed(2))
              : undefined;

            this.broadcastTick(
              {
                symbol: sym,
                price,
                change,
                changePct,
                tsSec,
                receivedAtMs: nowMs,
                provider: 'Binance WS',
              },
              250,
            );
          }
        } catch {
          // ignore malformed frame
        }
      };

      const scheduleReconnect = () => {
        if (this.binanceWs !== ws) return;
        this.binanceWs = null;
        this.binanceHostIdx++;
        if (this.binanceToSymbols.size === 0 || this.binanceReconnectTimer) return;
        const delay = this.binanceBackoffMs;
        this.binanceBackoffMs = Math.min(20_000, this.binanceBackoffMs * 2);
        this.binanceReconnectTimer = setTimeout(() => {
          this.binanceReconnectTimer = null;
          this.syncBinanceConnection();
        }, delay);
        if (typeof this.binanceReconnectTimer.unref === 'function') {
          this.binanceReconnectTimer.unref();
        }
      };

      ws.onclose = scheduleReconnect;
      ws.onerror = () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore
    }
  }

  private ensureFallbackTimer(): void {
    if (this.fallbackTimer) return;
    this.fallbackTimer = setInterval(() => {
      if (this.subscribers.size === 0 || this.fallbackInFlight) return;
      const staleSymbols: string[] = [];
      for (const sym of this.symbolRefCounts.keys()) {
        if (!getLatestStreamTick(sym, 8_000)) {
          staleSymbols.push(sym);
        }
      }
      if (staleSymbols.length > 0) {
        void this.seedSymbolsViaRest(staleSymbols.slice(0, 12));
      }
    }, 6_000);
    if (typeof this.fallbackTimer.unref === 'function') {
      this.fallbackTimer.unref();
    }
  }

  private async seedSymbolsViaRest(symbols: string[]): Promise<void> {
    if (this.fallbackInFlight || symbols.length === 0) return;
    this.fallbackInFlight = true;
    try {
      const quotes = await getLiveQuotesBatch(symbols);
      const nowMs = Date.now();
      const tsSec = Math.floor(nowMs / 1000);
      for (const [sym, q] of Object.entries(quotes)) {
        if (!q || !Number.isFinite(q.price) || q.price <= 0) continue;
        // Do not overwrite a fresher WebSocket tick that arrived while REST was in flight
        if (getLatestStreamTick(sym, 4_000)) continue;
        this.broadcastTick(
          {
            symbol: sym,
            price: q.price,
            change: q.change,
            changePct: q.changePct,
            tsSec,
            receivedAtMs: nowMs,
            provider: sym.startsWith('CRYPTO:') ? 'Binance REST' : 'Yahoo REST',
          },
          500,
        );
      }
    } catch {
      // ignore transient fallback errors
    } finally {
      this.fallbackInFlight = false;
    }
  }

  private stopAllConnections(): void {
    if (this.fallbackTimer) {
      clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.yahooReconnectTimer) {
      clearTimeout(this.yahooReconnectTimer);
      this.yahooReconnectTimer = null;
    }
    if (this.binanceReconnectTimer) {
      clearTimeout(this.binanceReconnectTimer);
      this.binanceReconnectTimer = null;
    }
    if (this.yahooWs) {
      try {
        this.yahooWs.close();
      } catch {
        // ignore
      }
      this.yahooWs = null;
      this.yahooSubscribed.clear();
    }
    if (this.binanceWs) {
      try {
        this.binanceWs.close();
      } catch {
        // ignore
      }
      this.binanceWs = null;
      this.binanceStreamsKey = '';
    }
  }
}

export const liveMarketTickHub = new LiveMarketTickHub();
export { getLatestStreamTick };
export type { LiveStreamTick };
