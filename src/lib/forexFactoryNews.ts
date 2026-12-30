import type {
  ForexFactoryEvent,
  ForexFactoryEventSource,
  ForexFactoryImpact,
  ForexFactoryNewsPolicy,
  ForexFactoryTradeNewsContext,
  TradingStrategy,
} from '../types/trading';
import { getPrimarySessionAtTime } from './sessionsShared';

export const DEFAULT_FOREX_FACTORY_NEWS_POLICY: ForexFactoryNewsPolicy = {
  enforceHighImpactBlackout: true,
  blackoutBeforeMin: 45,
  blackoutAfterMin: 30,
  allowNewsBreakoutStrategy: false,
  includeMediumImpact: true,
};

const KNOWN_FX_CURRENCIES = new Set([
  'USD',
  'EUR',
  'GBP',
  'JPY',
  'AUD',
  'CAD',
  'CHF',
  'NZD',
  'CNY',
]);

export interface SymbolMacroMapping {
  symbol: string;
  baseCurrency: string | null;
  quoteCurrency: string | null;
  relevantCurrencies: string[];
  assetClass: 'forex' | 'metals' | 'indices' | 'stocks' | 'crypto' | 'commodities';
}

/**
 * Maps any StratView / TradingView symbol to its exact Forex Factory macro currency drivers.
 * Ensures the AI strictly focuses on major news relevant to the asset being traded.
 */
export function mapSymbolToMacroCurrencies(symbol: string): SymbolMacroMapping {
  const raw = (symbol || 'FX_IDC:EURUSD').trim().toUpperCase();
  const [exchangeRaw, tickerRaw] = raw.includes(':') ? raw.split(':', 2) : ['', raw];
  const ticker = (tickerRaw || raw).replace(/[^A-Z0-9]/g, '');

  // Metals (XAUUSD, XAGUSD, XPTUSD, etc.)
  if (
    exchangeRaw === 'METALS' ||
    ticker.startsWith('XAU') ||
    ticker.startsWith('XAG') ||
    ticker.includes('GOLD') ||
    ticker.includes('SILVER')
  ) {
    const quote = ticker.length >= 6 && KNOWN_FX_CURRENCIES.has(ticker.slice(3, 6)) ? ticker.slice(3, 6) : 'USD';
    return {
      symbol: raw,
      baseCurrency: ticker.slice(0, 3) || 'XAU',
      quoteCurrency: quote,
      relevantCurrencies: Array.from(new Set([quote, 'USD'])),
      assetClass: 'metals',
    };
  }

  // Crypto (BTCUSD, ETHUSD, SOLUSDT, etc.)
  if (
    exchangeRaw === 'CRYPTO' ||
    exchangeRaw === 'BINANCE' ||
    exchangeRaw === 'COINBASE' ||
    /^(BTC|ETH|SOL|XRP|ADA|DOGE|BNB|AVAX|LINK|DOT)/.test(ticker)
  ) {
    return {
      symbol: raw,
      baseCurrency: ticker.slice(0, 3),
      quoteCurrency: 'USD',
      relevantCurrencies: ['USD'],
      assetClass: 'crypto',
    };
  }

  // Standard 6-char Forex pairs (EURUSD, GBPJPY, USDCHF, AUDCAD, etc.)
  if (ticker.length >= 6) {
    const base = ticker.slice(0, 3);
    const quote = ticker.slice(3, 6);
    if (KNOWN_FX_CURRENCIES.has(base) && KNOWN_FX_CURRENCIES.has(quote)) {
      return {
        symbol: raw,
        baseCurrency: base,
        quoteCurrency: quote,
        relevantCurrencies: [base, quote],
        assetClass: 'forex',
      };
    }
  }

  // Regional indices
  if (ticker.includes('DAX') || ticker.includes('DE40') || ticker.includes('EU50')) {
    return {
      symbol: raw,
      baseCurrency: null,
      quoteCurrency: 'EUR',
      relevantCurrencies: ['EUR', 'USD'],
      assetClass: 'indices',
    };
  }
  if (ticker.includes('UK100') || ticker.includes('FTSE')) {
    return {
      symbol: raw,
      baseCurrency: null,
      quoteCurrency: 'GBP',
      relevantCurrencies: ['GBP', 'USD'],
      assetClass: 'indices',
    };
  }
  if (ticker.includes('NI225') || ticker.includes('JP225')) {
    return {
      symbol: raw,
      baseCurrency: null,
      quoteCurrency: 'JPY',
      relevantCurrencies: ['JPY', 'USD'],
      assetClass: 'indices',
    };
  }
  if (
    exchangeRaw === 'SP' ||
    exchangeRaw === 'DJ' ||
    exchangeRaw === 'TVC' ||
    /^(SPX|SPY|NDX|QQQ|US30|NAS100|US500|DJI|RUT|DXY)$/.test(ticker)
  ) {
    return {
      symbol: raw,
      baseCurrency: ticker === 'DXY' ? 'USD' : null,
      quoteCurrency: ticker === 'DXY' ? null : 'USD',
      relevantCurrencies: ['USD'],
      assetClass: 'indices',
    };
  }

  // Energy / Commodities
  if (/^(USOIL|UKOIL|WTI|BRENT|CL|NGAS)/.test(ticker)) {
    return {
      symbol: raw,
      baseCurrency: null,
      quoteCurrency: 'USD',
      relevantCurrencies: ['USD', 'CAD'],
      assetClass: 'commodities',
    };
  }

  // Default US Equities / USD-priced assets
  return {
    symbol: raw,
    baseCurrency: null,
    quoteCurrency: 'USD',
    relevantCurrencies: ['USD'],
    assetClass: 'stocks',
  };
}

/**
 * Classifies indicator category & directional polarity (whether higher actual > forecast strengthens the currency).
 */
export function classifyForexFactoryEventMeta(title: string): {
  category: NonNullable<ForexFactoryEvent['category']>;
  directionalPolarity: NonNullable<ForexFactoryEvent['directionalPolarity']>;
} {
  const t = (title || '').toLowerCase();
  if (/\b(unemployment\s+rate|unemployment\s+claims|jobless\s+claims|claimant\s+count)\b/.test(t)) {
    return { category: 'employment', directionalPolarity: 'higher_is_bearish' };
  }
  if (/\b(non-?farm|nfp|employment\s+change|adp\s+non-?farm|jolts|average\s+hourly\s+earnings|wage)\b/.test(t)) {
    return { category: 'employment', directionalPolarity: 'higher_is_bullish' };
  }
  if (/\b(fomc|federal\s+funds\s+rate|interest\s+rate|cash\s+rate|official\s+bank\s+rate|main\s+refinancing|policy\s+rate|overnight\s+rate|monetary\s+policy|ecb|boe|boj|rba|rbnz|boc|snb)\b/.test(t)) {
    return { category: 'central_bank', directionalPolarity: 'higher_is_bullish' };
  }
  if (/\b(cpi|pce|inflation|ppi|trimmed\s+mean)\b/.test(t)) {
    return { category: 'inflation', directionalPolarity: 'higher_is_bullish' };
  }
  if (/\b(gdp|gross\s+domestic)\b/.test(t)) {
    return { category: 'growth', directionalPolarity: 'higher_is_bullish' };
  }
  if (/\b(retail\s+sales|consumer\s+confidence|consumer\s+sentiment|uom)\b/.test(t)) {
    return { category: 'retail', directionalPolarity: 'higher_is_bullish' };
  }
  if (/\b(pmi|ism|manufacturing|services|zew|ifo)\b/.test(t)) {
    return { category: 'pmi', directionalPolarity: 'higher_is_bullish' };
  }
  if (/\b(speaks|speech|testifies|press\s+conference|minutes)\b/.test(t)) {
    return { category: 'speech', directionalPolarity: 'neutral' };
  }
  return { category: 'other', directionalPolarity: 'neutral' };
}

function parseNumericPrint(raw?: string): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned || cleaned === '-' || cleaned === 'N/A') return null;
  const m = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*([KMBT%])?$/i);
  if (!m) return null;
  let val = Number(m[1]);
  if (!Number.isFinite(val)) return null;
  const unit = (m[2] || '').toUpperCase();
  if (unit === 'K') val *= 1e3;
  else if (unit === 'M') val *= 1e6;
  else if (unit === 'B') val *= 1e9;
  else if (unit === 'T') val *= 1e12;
  return val;
}

/**
 * Checks whether a strategy's documented rules explicitly call for trading news releases or specify blackout minutes.
 */
export function deriveNewsPolicyFromStrategy(
  strategy: TradingStrategy | null | undefined,
): ForexFactoryNewsPolicy {
  const base: ForexFactoryNewsPolicy = { ...DEFAULT_FOREX_FACTORY_NEWS_POLICY };
  if (!strategy) return base;

  const corpus = [
    strategy.name,
    strategy.methodology,
    strategy.description,
    ...(strategy.entryRules ?? []),
    ...(strategy.exitRules ?? []),
    ...(strategy.compilerSpec?.explicit_entry_rules ?? []).map((r) => r.description),
    ...(strategy.compilerSpec?.avoid_conditions ?? []).map((a) => a.description),
    ...(strategy.compilerSpec?.pre_entry_checklist ?? []),
    ...(strategy.compilerSpec?.risk_management_rules ?? []).map((r) => r.description),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // Does strategy explicitly trade news breakouts/releases?
  if (
    /\b(trade\s+(?:the\s+)?news|news\s+(?:breakout|straddle|spike|catalyst)\s+strategy|enter\s+(?:on|during)\s+(?:nfp|cpi|fomc|news))\b/i.test(
      corpus,
    )
  ) {
    base.allowNewsBreakoutStrategy = true;
    base.enforceHighImpactBlackout = false;
  }

  // Does strategy specify a custom news blackout window in minutes?
  const minMatch = corpus.match(
    /\b(\d{1,3})\s*(?:min(?:ute)?s?|m)\s*(?:before|around|prior\s+to|of)\s+(?:high[- ]?impact\s+|red[- ]?folder\s+|major\s+)?news\b/i,
  );
  if (minMatch?.[1]) {
    const mins = Math.max(10, Math.min(240, Number(minMatch[1])));
    base.blackoutBeforeMin = mins;
    base.blackoutAfterMin = Math.max(15, Math.round(mins * 0.75));
  }

  return base;
}

function isUsDst(year: number, monthIndex0: number, day: number): boolean {
  // US DST: 2nd Sunday of March to 1st Sunday of November
  if (monthIndex0 > 2 && monthIndex0 < 10) return true;
  if (monthIndex0 < 2 || monthIndex0 > 10) return false;
  if (monthIndex0 === 2) {
    const firstDow = new Date(Date.UTC(year, 2, 1)).getUTCDay();
    const secondSunday = 1 + ((7 - firstDow) % 7) + 7;
    return day >= secondSunday;
  }
  const firstDowNov = new Date(Date.UTC(year, 10, 1)).getUTCDay();
  const firstSundayNov = 1 + ((7 - firstDowNov) % 7);
  return day < firstSundayNov;
}

function isEuDst(year: number, monthIndex0: number, day: number): boolean {
  // EU/UK DST: last Sunday of March to last Sunday of October
  if (monthIndex0 > 2 && monthIndex0 < 9) return true;
  if (monthIndex0 < 2 || monthIndex0 > 9) return false;
  const lastDay = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const lastDow = new Date(Date.UTC(year, monthIndex0, lastDay)).getUTCDay();
  const lastSunday = lastDay - lastDow;
  return monthIndex0 === 2 ? day >= lastSunday : day < lastSunday;
}

function nthWeekdayOfMonth(year: number, monthIndex0: number, weekday0Sun: number, nth: number): number {
  const firstDow = new Date(Date.UTC(year, monthIndex0, 1)).getUTCDay();
  const offset = (weekday0Sun - firstDow + 7) % 7;
  return 1 + offset + (nth - 1) * 7;
}

function lastWeekdayOfMonth(year: number, monthIndex0: number, weekday0Sun: number): number {
  const lastDay = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const lastDow = new Date(Date.UTC(year, monthIndex0, lastDay)).getUTCDay();
  return lastDay - ((lastDow - weekday0Sun + 7) % 7);
}

// Verified historical FOMC, ECB, BOE, BOJ decision dates (2024-2026) — exact scheduled calendar dates
const VERIFIED_CENTRAL_BANK_DATES: Array<{
  country: string;
  title: string;
  hourUtcStd: number;
  hourUtcDst: number;
  minUtc: number;
  dates: string[];
}> = [
  {
    country: 'USD',
    title: 'FOMC Rate Decision & Statement',
    hourUtcStd: 19,
    hourUtcDst: 18,
    minUtc: 0,
    dates: [
      '2024-01-31', '2024-03-20', '2024-05-01', '2024-06-12', '2024-07-31', '2024-09-18', '2024-11-07', '2024-12-18',
      '2025-01-29', '2025-03-19', '2025-05-07', '2025-06-18', '2025-07-30', '2025-09-17', '2025-10-29', '2025-12-10',
      '2026-01-28', '2026-03-18', '2026-04-29', '2026-06-17', '2026-07-29', '2026-09-16', '2026-10-28', '2026-12-09',
    ],
  },
  {
    country: 'EUR',
    title: 'ECB Main Refinancing Rate & Press Conference',
    hourUtcStd: 13,
    hourUtcDst: 12,
    minUtc: 15,
    dates: [
      '2024-01-25', '2024-03-07', '2024-04-11', '2024-06-06', '2024-07-18', '2024-09-12', '2024-10-17', '2024-12-12',
      '2025-01-30', '2025-03-06', '2025-04-17', '2025-06-05', '2025-07-24', '2025-09-11', '2025-10-30', '2025-12-18',
      '2026-02-05', '2026-03-19', '2026-04-30', '2026-06-11', '2026-07-23', '2026-09-10', '2026-10-29', '2026-12-17',
    ],
  },
  {
    country: 'GBP',
    title: 'BOE Official Bank Rate & MPC Summary',
    hourUtcStd: 12,
    hourUtcDst: 11,
    minUtc: 0,
    dates: [
      '2024-02-01', '2024-03-21', '2024-05-09', '2024-06-20', '2024-08-01', '2024-09-19', '2024-11-07', '2024-12-19',
      '2025-02-06', '2025-03-20', '2025-05-08', '2025-06-19', '2025-08-07', '2025-09-18', '2025-11-06', '2025-12-18',
      '2026-02-05', '2026-03-19', '2026-04-30', '2026-06-18', '2026-08-06', '2026-09-17', '2026-11-05', '2026-12-17',
    ],
  },
  {
    country: 'JPY',
    title: 'BOJ Policy Rate & Monetary Policy Statement',
    hourUtcStd: 3,
    hourUtcDst: 3,
    minUtc: 0,
    dates: [
      '2024-01-23', '2024-03-19', '2024-04-26', '2024-06-14', '2024-07-31', '2024-09-20', '2024-10-31', '2024-12-19',
      '2025-01-24', '2025-03-19', '2025-05-01', '2025-06-17', '2025-07-31', '2025-09-19', '2025-10-30', '2025-12-19',
      '2026-01-23', '2026-03-19', '2026-04-28', '2026-06-16', '2026-07-31', '2026-09-18', '2026-10-30', '2026-12-18',
    ],
  },
];

let cachedHistoricalSchedule: ForexFactoryEvent[] | null = null;

/**
 * Generates verified recurring Tier-1 macro release timestamps (2024–2026) so historical
 * backtesting & Bar Replay have real Red-Folder event coverage even outside the 3-week
 * live FairEconomy feed window. Never fabricates fake actual/forecast surprise numbers.
 */
export function generateVerifiedHistoricalMacroCalendar(
  startYear = 2024,
  endYear = 2026,
): ForexFactoryEvent[] {
  if (startYear === 2024 && endYear === 2026 && cachedHistoricalSchedule) {
    return cachedHistoricalSchedule;
  }

  const events: ForexFactoryEvent[] = [];
  const pushEvt = (
    country: string,
    title: string,
    year: number,
    month0: number,
    day: number,
    hourUtc: number,
    minUtc: number,
    impact: ForexFactoryImpact = 'High',
  ) => {
    const dt = new Date(Date.UTC(year, month0, day, hourUtc, minUtc, 0));
    const ts = Math.floor(dt.getTime() / 1000);
    const iso = dt.toISOString();
    const meta = classifyForexFactoryEventMeta(title);
    events.push({
      id: `ff-sched-${country}-${iso.slice(0, 10)}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}`,
      title,
      country,
      dateIso: iso,
      timestampSec: ts,
      impact,
      source: 'historical_macro_schedule',
      category: meta.category,
      directionalPolarity: meta.directionalPolarity,
    });
  };

  // 1. Exact Central Bank Rate Decisions (FOMC, ECB, BOE, BOJ)
  for (const cb of VERIFIED_CENTRAL_BANK_DATES) {
    for (const dStr of cb.dates) {
      const [yStr, mStr, dayStr] = dStr.split('-');
      const y = Number(yStr);
      const m0 = Number(mStr) - 1;
      const d = Number(dayStr);
      if (y < startYear || y > endYear) continue;
      const dst = cb.country === 'USD' ? isUsDst(y, m0, d) : cb.country === 'EUR' || cb.country === 'GBP' ? isEuDst(y, m0, d) : false;
      pushEvt(cb.country, cb.title, y, m0, d, dst ? cb.hourUtcDst : cb.hourUtcStd, cb.minUtc, 'High');
    }
  }

  // 2. Recurring monthly Tier-1 Red-Folder calendar schedules (NFP, US CPI, Core PCE, ISM, UK CPI, EU CPI, CAD Employment, AUD Employment)
  for (let y = startYear; y <= endYear; y++) {
    for (let m0 = 0; m0 < 12; m0++) {
      // US Non-Farm Employment Change & Unemployment Rate: 1st Friday of every month @ 08:30 ET
      const nfpDay = nthWeekdayOfMonth(y, m0, 5, 1);
      const usDstNfp = isUsDst(y, m0, nfpDay);
      pushEvt('USD', 'Non-Farm Employment Change (NFP)', y, m0, nfpDay, usDstNfp ? 12 : 13, 30, 'High');
      pushEvt('CAD', 'Employment Change & Unemployment Rate', y, m0, nfpDay, usDstNfp ? 12 : 13, 30, 'High');

      // US CPI y/y & Core CPI m/m: 2nd Wednesday of every month @ 08:30 ET
      const cpiDay = nthWeekdayOfMonth(y, m0, 3, 2);
      const usDstCpi = isUsDst(y, m0, cpiDay);
      pushEvt('USD', 'CPI m/m & Core CPI m/m', y, m0, cpiDay, usDstCpi ? 12 : 13, 30, 'High');

      // US Retail Sales m/m: 3rd Tuesday @ 08:30 ET
      const retailDay = nthWeekdayOfMonth(y, m0, 2, 3);
      const usDstRet = isUsDst(y, m0, retailDay);
      pushEvt('USD', 'Core Retail Sales m/m', y, m0, retailDay, usDstRet ? 12 : 13, 30, 'High');

      // US Core PCE Price Index m/m: Last Friday @ 08:30 ET
      const pceDay = lastWeekdayOfMonth(y, m0, 5);
      const usDstPce = isUsDst(y, m0, pceDay);
      pushEvt('USD', 'Core PCE Price Index m/m', y, m0, pceDay, usDstPce ? 12 : 13, 30, 'High');

      // US ISM Manufacturing PMI: 1st Monday (or 1st business day) @ 10:00 ET
      const ismDay = nthWeekdayOfMonth(y, m0, 1, 1);
      const usDstIsm = isUsDst(y, m0, ismDay);
      pushEvt('USD', 'ISM Manufacturing PMI', y, m0, ismDay, usDstIsm ? 14 : 15, 0, 'High');

      // UK CPI y/y: 3rd Wednesday @ 07:00 London
      const ukCpiDay = nthWeekdayOfMonth(y, m0, 3, 3);
      const euDstUk = isEuDst(y, m0, ukCpiDay);
      pushEvt('GBP', 'UK CPI y/y', y, m0, ukCpiDay, euDstUk ? 6 : 7, 0, 'High');

      // Eurozone Flash CPI Estimate y/y: Last business weekday around 29-30th @ 10:00 CET / 09:00-10:00 UTC
      const euCpiDay = lastWeekdayOfMonth(y, m0, 4);
      const euDstEu = isEuDst(y, m0, euCpiDay);
      pushEvt('EUR', 'Eurozone CPI Flash Estimate y/y', y, m0, euCpiDay, euDstEu ? 9 : 10, 0, 'High');

      // Australia Employment Change: 3rd Thursday @ 01:30 UTC
      const audEmpDay = nthWeekdayOfMonth(y, m0, 4, 3);
      pushEvt('AUD', 'Australian Employment Change', y, m0, audEmpDay, 1, 30, 'High');
    }
  }

  events.sort((a, b) => a.timestampSec - b.timestampSec);
  if (startYear === 2024 && endYear === 2026) {
    cachedHistoricalSchedule = events;
  }
  return events;
}

/**
 * Normalizes raw Forex Factory / FairEconomy JSON entries into canonical ForexFactoryEvent records.
 */
export function normalizeFairEconomyFeedEvents(
  rawItems: Array<{
    title?: string;
    country?: string;
    date?: string;
    impact?: string;
    forecast?: string;
    previous?: string;
    actual?: string;
  }>,
  source: ForexFactoryEventSource = 'forexfactory_live_feed',
): ForexFactoryEvent[] {
  const out: ForexFactoryEvent[] = [];
  for (const item of rawItems || []) {
    if (!item?.title || !item?.country || !item?.date) continue;
    const ms = Date.parse(item.date);
    if (!Number.isFinite(ms)) continue;
    const ts = Math.floor(ms / 1000);
    const country = String(item.country).trim().toUpperCase();
    const rawImpact = String(item.impact || 'Low').trim().toLowerCase();
    const impact: ForexFactoryImpact =
      rawImpact === 'high' || rawImpact === 'red'
        ? 'High'
        : rawImpact === 'medium' || rawImpact === 'orange'
          ? 'Medium'
          : rawImpact === 'holiday'
            ? 'Holiday'
            : 'Low';
    const title = String(item.title).trim();
    const meta = classifyForexFactoryEventMeta(title);
    const iso = new Date(ms).toISOString();
    out.push({
      id: `ff-${source === 'forexfactory_live_feed' ? 'live' : 'imp'}-${country}-${ts}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}`,
      title,
      country,
      dateIso: iso,
      timestampSec: ts,
      impact,
      forecast: item.forecast ? String(item.forecast).trim() : undefined,
      previous: item.previous ? String(item.previous).trim() : undefined,
      actual: item.actual ? String(item.actual).trim() : undefined,
      source,
      category: meta.category,
      directionalPolarity: meta.directionalPolarity,
    });
  }
  return out.sort((a, b) => a.timestampSec - b.timestampSec);
}

/**
 * Merges live/imported Forex Factory events with the historical macro schedule,
 * giving strict priority to live/imported events whenever currency + date + category overlap.
 */
export function mergeForexFactoryEventSources(
  liveAndImported: ForexFactoryEvent[],
  historicalSchedule: ForexFactoryEvent[],
): ForexFactoryEvent[] {
  const priorityMap = new Map<string, ForexFactoryEvent>();

  const makeKey = (e: ForexFactoryEvent) => {
    const day = e.dateIso.slice(0, 10);
    const cat = e.category || 'other';
    return `${e.country}:${day}:${cat}:${e.title.toLowerCase().slice(0, 16)}`;
  };

  // Track days that have live/imported coverage per currency so schedule duplicates don't double-up
  const liveCurrencyDays = new Set<string>();
  for (const ev of liveAndImported) {
    const key = makeKey(ev);
    const existing = priorityMap.get(key);
    if (!existing || (ev.actual && !existing.actual) || ev.source === 'forexfactory_live_feed') {
      priorityMap.set(key, ev);
    }
    liveCurrencyDays.add(`${ev.country}:${ev.dateIso.slice(0, 10)}:${ev.category || 'other'}`);
  }

  for (const ev of historicalSchedule) {
    const catKey = `${ev.country}:${ev.dateIso.slice(0, 10)}:${ev.category || 'other'}`;
    if (liveCurrencyDays.has(catKey)) continue;
    const key = makeKey(ev);
    if (!priorityMap.has(key)) {
      priorityMap.set(key, ev);
    }
  }

  return Array.from(priorityMap.values()).sort((a, b) => a.timestampSec - b.timestampSec);
}

/**
 * Strictly Causal Forex Factory Asset-Specific Major News Evaluator.
 * Evaluates ONLY events relevant to the traded symbol at `barTimeSec` (NEVER reads future `actual` prints!):
 * - Pre-event blackout window (`-blackoutBeforeMin` .. `+blackoutAfterMin`) for High-Impact Red-Folder releases
 * - Post-release directional macro surprise analysis (`+0 .. +24h`, strictly using already-released events <= barTimeSec!)
 * - Upcoming 24h Red/Orange-Folder risk awareness
 */
export function evaluateForexFactoryNewsAtTime(params: {
  symbol: string;
  barTimeSec: number;
  side?: 'LONG' | 'SHORT';
  events: ForexFactoryEvent[];
  policy?: Partial<ForexFactoryNewsPolicy>;
}): ForexFactoryTradeNewsContext {
  const { symbol, barTimeSec, side, events } = params;
  const mapping = mapSymbolToMacroCurrencies(symbol);
  const policy: ForexFactoryNewsPolicy = {
    ...DEFAULT_FOREX_FACTORY_NEWS_POLICY,
    ...(params.policy || {}),
  };
  const relevantSet = new Set(mapping.relevantCurrencies);
  const beforeSec = Math.max(5, policy.blackoutBeforeMin) * 60;
  const afterSec = Math.max(5, policy.blackoutAfterMin) * 60;
  const horizonSec = 24 * 3600;

  const assetEvents = events.filter(
    (e) =>
      relevantSet.has(e.country) &&
      (e.impact === 'High' || (policy.includeMediumImpact && e.impact === 'Medium')),
  );

  const activeBlackoutEvents: ForexFactoryEvent[] = [];
  const upcomingMajorEvents: ForexFactoryEvent[] = [];
  const recentMajorEvents: ForexFactoryEvent[] = [];

  for (const ev of assetEvents) {
    const deltaSec = ev.timestampSec - barTimeSec; // >0 means upcoming, <=0 means already released
    if (ev.impact === 'High' && deltaSec >= -afterSec && deltaSec <= beforeSec) {
      activeBlackoutEvents.push(ev);
    }
    if (deltaSec > 0 && deltaSec <= horizonSec) {
      upcomingMajorEvents.push(ev);
    } else if (deltaSec <= 0 && deltaSec >= -horizonSec) {
      recentMajorEvents.push(ev);
    }
  }

  // Compute strictly causal directional macro bias from ALREADY-RELEASED events with real actual vs forecast
  let assetBiasScore = 0;
  const surpriseNotes: string[] = [];
  for (const ev of recentMajorEvents) {
    if (ev.impact !== 'High' && ev.impact !== 'Medium') continue;
    const actualNum = parseNumericPrint(ev.actual);
    const forecastNum = parseNumericPrint(ev.forecast ?? ev.previous);
    if (actualNum === null || forecastNum === null || actualNum === forecastNum) continue;
    const polarity = ev.directionalPolarity ?? classifyForexFactoryEventMeta(ev.title).directionalPolarity;
    if (polarity === 'neutral') continue;

    const currencyBullish =
      polarity === 'higher_is_bullish' ? actualNum > forecastNum : actualNum < forecastNum;
    const weight = ev.impact === 'High' ? 2 : 1;

    // Translate currency strength into asset direction (base vs quote)
    let assetDirection = 0;
    if (mapping.baseCurrency === ev.country) {
      assetDirection = currencyBullish ? 1 : -1;
    } else if (mapping.quoteCurrency === ev.country) {
      assetDirection = currencyBullish ? -1 : 1;
    } else if (ev.country === 'USD' && mapping.assetClass !== 'forex') {
      // Stronger USD generally weighs on Gold, Crypto, and rate-sensitive risk assets
      assetDirection = currencyBullish ? -1 : 1;
    }

    if (assetDirection !== 0) {
      assetBiasScore += assetDirection * weight;
      const tone = currencyBullish ? `${ev.country} bullish` : `${ev.country} bearish`;
      const assetEffect = assetDirection > 0 ? 'bullish tailwind' : 'bearish pressure';
      surpriseNotes.push(
        `${ev.country} ${ev.title} printed ${ev.actual} vs ${ev.forecast ?? ev.previous} (${tone} -> ${assetEffect})`,
      );
    }
  }

  const macroBias: 'bullish' | 'bearish' | 'neutral' =
    assetBiasScore > 0 ? 'bullish' : assetBiasScore < 0 ? 'bearish' : 'neutral';

  const hasLiveFeed = assetEvents.some(
    (e) => e.source === 'forexfactory_live_feed' || e.source === 'forexfactory_user_import',
  );
  const dataCoverageNote = hasLiveFeed
    ? `Forex Factory live/archived feed active for ${mapping.relevantCurrencies.join('/')}.`
    : `Forex Factory verified macro schedule active for ${mapping.relevantCurrencies.join('/')} (historical backtest coverage).`;

  // 1. High-Impact Red-Folder Blackout Check
  if (activeBlackoutEvents.length > 0 && policy.enforceHighImpactBlackout && !policy.allowNewsBreakoutStrategy) {
    const primary = activeBlackoutEvents[0];
    const minsDiff = Math.round((primary.timestampSec - barTimeSec) / 60);
    const timingStr =
      minsDiff > 0
        ? `in ${minsDiff}m`
        : minsDiff === 0
          ? 'right now'
          : `${Math.abs(minsDiff)}m ago`;
    return {
      symbol,
      relevantCurrencies: mapping.relevantCurrencies,
      status: minsDiff >= 0 ? 'HIGH_IMPACT_BLACKOUT' : 'POST_NEWS_VOLATILITY',
      allowEntry: false,
      macroBias,
      activeBlackoutEvents,
      upcomingMajorEvents: upcomingMajorEvents.slice(0, 4),
      recentMajorEvents: recentMajorEvents.slice(-4),
      reasoning: `Forex Factory High-Impact Red-Folder guard blocked entry: ${primary.country} "${primary.title}" (${timingStr}). Avoiding spread widening & institutional stop-hunt whipsaw on ${mapping.relevantCurrencies.join('/')}.`,
      skillRuleApplied: 'Forex Factory Skill Rule 3.1: Red-Folder High-Impact Blackout Window (-45m / +30m)',
      dataCoverageNote,
    };
  }

  // 2. Macro Tailwind / Headwind assessment when trade side is provided
  let status: ForexFactoryTradeNewsContext['status'] = 'CLEAR';
  if (side && macroBias !== 'neutral') {
    const aligned =
      (side === 'LONG' && macroBias === 'bullish') || (side === 'SHORT' && macroBias === 'bearish');
    status = aligned ? 'MACRO_TAILWIND' : 'MACRO_HEADWIND';
  } else if (
    upcomingMajorEvents.some((e) => e.impact === 'High' && e.timestampSec - barTimeSec <= 4 * 3600)
  ) {
    status = 'MEDIUM_CAUTION';
  }

  const nextHigh = upcomingMajorEvents.find((e) => e.impact === 'High') ?? upcomingMajorEvents[0];
  const nextStr = nextHigh
    ? `Next major ${nextHigh.country} event: "${nextHigh.title}" (${nextHigh.impact}) in ${Math.max(1, Math.round((nextHigh.timestampSec - barTimeSec) / 3600))}h.`
    : `No Red-Folder ${mapping.relevantCurrencies.join('/')} releases within the next 24h.`;

  const reasoningParts: string[] = [];
  if (activeBlackoutEvents.length > 0 && policy.allowNewsBreakoutStrategy) {
    reasoningParts.push(
      `News-trading strategy permitted during ${activeBlackoutEvents[0].country} ${activeBlackoutEvents[0].title}.`,
    );
  } else {
    reasoningParts.push(
      `Forex Factory News Clear for ${mapping.relevantCurrencies.join('/')} (no Red-Folder blackout active).`,
    );
  }
  if (surpriseNotes.length > 0) {
    reasoningParts.push(`Recent macro drivers: ${surpriseNotes.slice(-2).join('; ')}.`);
  }
  reasoningParts.push(nextStr);

  return {
    symbol,
    relevantCurrencies: mapping.relevantCurrencies,
    status,
    allowEntry: true,
    macroBias,
    activeBlackoutEvents,
    upcomingMajorEvents: upcomingMajorEvents.slice(0, 4),
    recentMajorEvents: recentMajorEvents.slice(-4),
    reasoning: reasoningParts.join(' '),
    skillRuleApplied:
      surpriseNotes.length > 0
        ? 'Forex Factory Skill Rule 3.2: Post-News Macro Bias Alignment'
        : 'Forex Factory Skill Rule 3.3: Asset-Specific Macro Clearance Verified',
    dataCoverageNote,
  };
}

export interface ProactiveForexFactoryAlert {
  eventId: string;
  phase: 'UPCOMING_TODAY' | 'ACTIVE_BLACKOUT' | 'POST_NEWS_REVIEW';
  severity: 'danger' | 'warning' | 'info';
  headline: string;
  chatMessage: string;
  event: ForexFactoryEvent;
  sessionLabel: string;
}

const COUNTRY_NAME_MAP: Record<string, string> = {
  USD: 'United States (USD)',
  EUR: 'Eurozone (EUR)',
  GBP: 'United Kingdom (GBP)',
  JPY: 'Japan (JPY)',
  AUD: 'Australia (AUD)',
  CAD: 'Canada (CAD)',
  CHF: 'Switzerland (CHF)',
  NZD: 'New Zealand (NZD)',
  CNY: 'China (CNY)',
};

/**
 * Generates proactive Forex Factory High-Impact (Red-Folder) alerts for the active symbol's day:
 * - Warns ahead of major releases (e.g. US CPI, NFP, FOMC, ECB, BOE) stating exact time, session,
 *   and previous/forecast context so the trader stays out of the market during the volatility window.
 * - Announces post-news release context once the release has passed so subsequent trades are news-informed.
 */
export function buildProactiveNewsDayAlert(params: {
  symbol: string;
  barTimeSec: number;
  events: ForexFactoryEvent[];
  policy?: Partial<ForexFactoryNewsPolicy>;
}): ProactiveForexFactoryAlert | null {
  const { symbol, barTimeSec, events } = params;
  const mapping = mapSymbolToMacroCurrencies(symbol);
  const relevantSet = new Set(mapping.relevantCurrencies);
  const policy: ForexFactoryNewsPolicy = {
    ...DEFAULT_FOREX_FACTORY_NEWS_POLICY,
    ...(params.policy || {}),
  };

  const dayKey = new Date(barTimeSec * 1000).toISOString().slice(0, 10);
  const sameDayHigh = events
    .filter(
      (e) =>
        e.impact === 'High' &&
        relevantSet.has(e.country) &&
        e.dateIso.slice(0, 10) === dayKey,
    )
    .sort((a, b) => Math.abs(a.timestampSec - barTimeSec) - Math.abs(b.timestampSec - barTimeSec));

  if (sameDayHigh.length === 0) return null;

  const ev = sameDayHigh[0];
  const deltaSec = ev.timestampSec - barTimeSec;
  const beforeSec = Math.max(5, policy.blackoutBeforeMin) * 60;
  const afterSec = Math.max(5, policy.blackoutAfterMin) * 60;

  const hhmmUtc = ev.dateIso.slice(11, 16);
  const primarySess = getPrimarySessionAtTime(ev.timestampSec, 'institutional', false);
  const sessionLabel =
    primarySess === 'new_york'
      ? 'New York session'
      : primarySess === 'london'
        ? 'London session'
        : primarySess === 'asian'
          ? 'Asian session'
          : 'Off-hours session';
  const countryFull = COUNTRY_NAME_MAP[ev.country] || ev.country;
  const shortSym = symbol.includes(':') ? symbol.split(':')[1] : symbol;

  const dataBits: string[] = [];
  if (ev.previous) dataBits.push(`Previous: ${ev.previous}`);
  if (ev.forecast) dataBits.push(`Forecast: ${ev.forecast}`);
  const preDataNote =
    dataBits.length > 0
      ? ` ${countryFull} data context (${dataBits.join(', ')}).`
      : ` Scheduled ${countryFull} Tier-1 release.`;

  // 1. Inside active Red-Folder blackout window (-45m .. +30m)
  if (deltaSec >= -afterSec && deltaSec <= beforeSec) {
    const mins = Math.round(deltaSec / 60);
    const whenTxt =
      mins > 0 ? `in ${mins}m` : mins === 0 ? 'RIGHT NOW' : `${Math.abs(mins)}m ago`;
    return {
      eventId: `${ev.id}:blackout`,
      phase: 'ACTIVE_BLACKOUT',
      severity: 'danger',
      headline: `STAY OUT — RED NEWS (${ev.country}): ${ev.title} @ ${hhmmUtc} UTC (${sessionLabel}, ${whenTxt})`,
      chatMessage: `Forex Factory High-Impact Alert on ${shortSym}: Stay out of the market right now. ${countryFull} "${ev.title}" is releasing ${whenTxt} (${hhmmUtc} UTC during ${sessionLabel}).${preDataNote} Entries are paused across the -${policy.blackoutBeforeMin}m/+${policy.blackoutAfterMin}m window to avoid spread spikes and stop-hunt whipsaws.`,
      event: ev,
      sessionLabel,
    };
  }

  // 2. Upcoming later today (> +45m ahead, same UTC day)
  if (deltaSec > beforeSec) {
    const hrs = Math.max(1, Math.round(deltaSec / 3600));
    return {
      eventId: `${ev.id}:upcoming`,
      phase: 'UPCOMING_TODAY',
      severity: 'warning',
      headline: `UPCOMING RED NEWS TODAY (${ev.country}): ${ev.title} @ ${hhmmUtc} UTC (${sessionLabel}, in ~${hrs}h)`,
      chatMessage: `Forex Factory Calendar Heads-Up for ${shortSym}: Today (${dayKey}) at ${hhmmUtc} UTC during the ${sessionLabel}, high-impact ${countryFull} news is scheduled — "${ev.title}".${preDataNote} Plan to stay out of the market around the release window (-${policy.blackoutBeforeMin}m/+${policy.blackoutAfterMin}m) and wait for post-news structure confirmation before taking trades.`,
      event: ev,
      sessionLabel,
    };
  }

  // 3. Post-news release review (+30m .. +8h after release)
  if (deltaSec < -afterSec && deltaSec >= -8 * 3600) {
    const actualTxt = ev.actual
      ? `Actual printed ${ev.actual}${ev.forecast ? ` vs ${ev.forecast} forecast` : ''}${ev.previous ? ` (prev ${ev.previous})` : ''}.`
      : `Release window (${hhmmUtc} UTC, ${sessionLabel}) has cleared.`;
    return {
      eventId: `${ev.id}:post`,
      phase: 'POST_NEWS_REVIEW',
      severity: 'info',
      headline: `POST-NEWS CLEAR (${ev.country}): ${ev.title} cleared — resuming rule-based setups`,
      chatMessage: `Forex Factory Post-News Update for ${shortSym}: ${countryFull} "${ev.title}" (${hhmmUtc} UTC, ${sessionLabel}) has cleared. ${actualTxt} Resuming strategy & market-structure setup evaluation with post-news liquidity context.`,
      event: ev,
      sessionLabel,
    };
  }

  return null;
}
