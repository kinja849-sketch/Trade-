export interface LiveStreamTick {
  symbol: string;
  price: number;
  bid?: number;
  ask?: number;
  change?: number;
  changePct?: number;
  tsSec: number;
  receivedAtMs: number;
  provider: 'Yahoo WS' | 'Binance WS' | 'Yahoo REST' | 'Binance REST' | 'TwelveData';
}

const latestTicks = new Map<string, LiveStreamTick>();

export function setLatestStreamTick(tick: LiveStreamTick): void {
  latestTicks.set(tick.symbol.toUpperCase(), tick);
}

export function getLatestStreamTick(symbol: string, maxAgeMs = 45_000): LiveStreamTick | null {
  const rec = latestTicks.get(symbol.toUpperCase());
  if (!rec) return null;
  if (Date.now() - rec.receivedAtMs > maxAgeMs) return null;
  return rec;
}

export function getAllFreshStreamTicks(maxAgeMs = 45_000): LiveStreamTick[] {
  const now = Date.now();
  const out: LiveStreamTick[] = [];
  for (const rec of latestTicks.values()) {
    if (now - rec.receivedAtMs <= maxAgeMs) out.push(rec);
  }
  return out;
}
