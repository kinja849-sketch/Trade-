import type {
  BacktestConfigSnapshot,
  BacktestResult,
  ExecutionAssumptions,
  OHLCVBar,
  Timeframe,
  TraderProfile,
  TradingSessionId,
  TradingSettings,
  TradingStrategy,
  TradingViewSymbolMeta,
} from '../types/trading';
import {
  DEFAULT_EXECUTION_ASSUMPTIONS,
  buildCanonicalStrategyIR,
} from './canonicalStrategyIR';
import { resolveTraderTimeframeHierarchy } from './marketStructureEngine';

export const DEFAULT_UNIFIED_BACKTEST_CAPITAL = 10000;
export const MIN_BACKTEST_CAPITAL = 10;

export function resolveAccountCapital(
  traderProfile?: Partial<TraderProfile> | null,
  explicitOverride?: number | null,
): { initialCapital: number; source: 'override' | 'user_profile' | 'default' } {
  if (
    typeof explicitOverride === 'number' &&
    Number.isFinite(explicitOverride) &&
    explicitOverride >= MIN_BACKTEST_CAPITAL
  ) {
    return { initialCapital: Number(explicitOverride), source: 'override' };
  }
  const profCap = traderProfile?.fictionalCapital;
  if (typeof profCap === 'number' && Number.isFinite(profCap) && profCap >= MIN_BACKTEST_CAPITAL) {
    return { initialCapital: Number(profCap), source: 'user_profile' };
  }
  return { initialCapital: DEFAULT_UNIFIED_BACKTEST_CAPITAL, source: 'default' };
}

export interface UnifiedBacktestConfigInput {
  strategy?: TradingStrategy | null;
  traderProfile?: Partial<TraderProfile> | null;
  settings?: Partial<TradingSettings> | null;
  overrides?: {
    initialCapital?: number;
    riskPerTradePct?: number;
    enforceSessionSchedule?: boolean;
    timezone?: string;
    activeSessions?: TradingSessionId[];
    maxTradesPerDay?: number;
    startDate?: string;
    endDate?: string;
    assumptions?: Partial<ExecutionAssumptions>;
    sourceKind?: BacktestConfigSnapshot['sourceOfTruth'];
  };
}

export interface ResolvedUnifiedBacktestConfig {
  initialCapital: number;
  riskPerTradePct: number;
  enforceSessionSchedule: boolean;
  timezone: string;
  activeSessions: TradingSessionId[];
  maxTradesPerDay: number;
  startDate?: string;
  endDate?: string;
  assumptions: Partial<ExecutionAssumptions>;
  snapshot: BacktestConfigSnapshot;
}

export function resolveUnifiedBacktestConfig(
  input: UnifiedBacktestConfigInput,
): ResolvedUnifiedBacktestConfig {
  const { strategy, traderProfile, settings, overrides } = input;

  const capResolved = resolveAccountCapital(traderProfile, overrides?.initialCapital);

  const strategyRisk = strategy?.params?.riskPerTradePct;
  const settingsRisk = settings?.riskPerTradePct ?? traderProfile?.riskPerTradePct;
  const rawRisk =
    typeof overrides?.riskPerTradePct === 'number' && Number.isFinite(overrides.riskPerTradePct)
      ? overrides.riskPerTradePct
      : typeof overrides?.assumptions?.riskPerTradePct === 'number' &&
          Number.isFinite(overrides.assumptions.riskPerTradePct)
        ? overrides.assumptions.riskPerTradePct
        : typeof settingsRisk === 'number' && Number.isFinite(settingsRisk) && settingsRisk > 0
          ? settingsRisk
          : typeof strategyRisk === 'number' && Number.isFinite(strategyRisk) && strategyRisk > 0
            ? strategyRisk
            : DEFAULT_EXECUTION_ASSUMPTIONS.riskPerTradePct;
  const riskPerTradePct = Math.max(0.1, Math.min(10, Number(rawRisk)));

  const enforceSessionSchedule =
    overrides?.enforceSessionSchedule !== undefined
      ? Boolean(overrides.enforceSessionSchedule)
      : settings?.enforceSessionSchedule !== undefined
        ? Boolean(settings.enforceSessionSchedule)
        : false;

  const timezone =
    (overrides?.timezone || settings?.timezone || traderProfile?.detectedLocation?.timezone || DEFAULT_EXECUTION_ASSUMPTIONS.timezone).trim() ||
    'America/New_York';

  const activeSessionsRaw = overrides?.activeSessions?.length
    ? overrides.activeSessions
    : settings?.activeSessions?.length
      ? settings.activeSessions
      : traderProfile?.activeSessions?.length
        ? traderProfile.activeSessions
        : (['london', 'new_york'] as TradingSessionId[]);
  const activeSessions = Array.from(new Set(activeSessionsRaw));

  const maxTradesPerDay = Math.max(
    1,
    Math.min(
      50,
      Math.round(
        overrides?.maxTradesPerDay ??
          settings?.maxTradesPerDay ??
          traderProfile?.tradesPerDay ??
          5,
      ),
    ),
  );

  const mergedAssumptions: Partial<ExecutionAssumptions> = {
    fillMode: overrides?.assumptions?.fillMode ?? DEFAULT_EXECUTION_ASSUMPTIONS.fillMode,
    commissionPct:
      overrides?.assumptions?.commissionPct !== undefined &&
      Number.isFinite(overrides.assumptions.commissionPct)
        ? Math.max(0, Math.min(2, Number(overrides.assumptions.commissionPct)))
        : DEFAULT_EXECUTION_ASSUMPTIONS.commissionPct,
    slippageBps:
      overrides?.assumptions?.slippageBps !== undefined &&
      Number.isFinite(overrides.assumptions.slippageBps)
        ? Math.max(0, Math.min(100, Number(overrides.assumptions.slippageBps)))
        : DEFAULT_EXECUTION_ASSUMPTIONS.slippageBps,
    intrabarAmbiguity:
      overrides?.assumptions?.intrabarAmbiguity ?? DEFAULT_EXECUTION_ASSUMPTIONS.intrabarAmbiguity,
    positionSizingMode:
      overrides?.assumptions?.positionSizingMode ?? DEFAULT_EXECUTION_ASSUMPTIONS.positionSizingMode,
    riskPerTradePct,
    initialCapital: capResolved.initialCapital,
    maxLeverage:
      overrides?.assumptions?.maxLeverage ?? DEFAULT_EXECUTION_ASSUMPTIONS.maxLeverage ?? 100,
    pointValue: overrides?.assumptions?.pointValue ?? DEFAULT_EXECUTION_ASSUMPTIONS.pointValue ?? 1,
    qtyStep: overrides?.assumptions?.qtyStep ?? DEFAULT_EXECUTION_ASSUMPTIONS.qtyStep ?? 0.0001,
    minQty: overrides?.assumptions?.minQty ?? DEFAULT_EXECUTION_ASSUMPTIONS.minQty ?? 0.0001,
    includeCostsInRisk:
      overrides?.assumptions?.includeCostsInRisk ??
      DEFAULT_EXECUTION_ASSUMPTIONS.includeCostsInRisk ??
      false,
    timezone,
    enforceSessionSchedule,
    activeSessions,
    maxTradesPerDay,
    ...(overrides?.assumptions?.pricescale ? { pricescale: overrides.assumptions.pricescale } : {}),
    ...(overrides?.assumptions?.mintick ? { mintick: overrides.assumptions.mintick } : {}),
  };

  const sourceOfTruth: BacktestConfigSnapshot['sourceOfTruth'] =
    overrides?.sourceKind
      ? overrides.sourceKind
      : capResolved.source === 'override'
        ? 'manual_override'
        : capResolved.source === 'user_profile'
          ? 'user_profile'
          : 'default';

  const snapshot: BacktestConfigSnapshot = {
    initialCapital: capResolved.initialCapital,
    riskPerTradePct,
    positionSizingMode: mergedAssumptions.positionSizingMode || 'fixed_risk_pct',
    commissionPct: mergedAssumptions.commissionPct ?? DEFAULT_EXECUTION_ASSUMPTIONS.commissionPct,
    slippageBps: mergedAssumptions.slippageBps ?? DEFAULT_EXECUTION_ASSUMPTIONS.slippageBps,
    fillMode: mergedAssumptions.fillMode || DEFAULT_EXECUTION_ASSUMPTIONS.fillMode,
    intrabarAmbiguity:
      mergedAssumptions.intrabarAmbiguity || DEFAULT_EXECUTION_ASSUMPTIONS.intrabarAmbiguity,
    maxLeverage: mergedAssumptions.maxLeverage ?? 100,
    pointValue: mergedAssumptions.pointValue ?? 1,
    qtyStep: mergedAssumptions.qtyStep ?? 0.0001,
    minQty: mergedAssumptions.minQty ?? 0.0001,
    enforceSessionSchedule,
    timezone,
    activeSessions,
    maxTradesPerDay,
    startDate: overrides?.startDate || undefined,
    endDate: overrides?.endDate || undefined,
    sourceOfTruth,
  };

  return {
    initialCapital: capResolved.initialCapital,
    riskPerTradePct,
    enforceSessionSchedule,
    timezone,
    activeSessions,
    maxTradesPerDay,
    startDate: snapshot.startDate,
    endDate: snapshot.endDate,
    assumptions: mergedAssumptions,
    snapshot,
  };
}

function stableFnvHash64(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface DatasetIdentity {
  barCount: number;
  firstTime: number | null;
  lastTime: number | null;
  datasetHash: string;
}

export function computeIsomorphicDatasetIdentity(bars: OHLCVBar[] | undefined): DatasetIdentity {
  if (!bars || bars.length === 0) {
    return { barCount: 0, firstTime: null, lastTime: null, datasetHash: 'empty' };
  }
  const first = bars[0];
  const last = bars[bars.length - 1];
  const mid = bars[Math.floor(bars.length / 2)];
  const samplePayload = `${bars.length}:${first.time}:${first.open}:${first.close}:${mid.time}:${mid.close}:${last.time}:${last.open}:${last.close}:${last.volume}`;
  return {
    barCount: bars.length,
    firstTime: first.time,
    lastTime: last.time,
    datasetHash: `ds_${stableFnvHash64(samplePayload)}`,
  };
}

export function computeBacktestExecutionFingerprint(params: {
  strategy: TradingStrategy;
  symbol: string;
  timeframe: Timeframe;
  bars?: OHLCVBar[];
  datasetIdentity?: DatasetIdentity;
  config: Pick<
    BacktestConfigSnapshot,
    | 'initialCapital'
    | 'riskPerTradePct'
    | 'positionSizingMode'
    | 'commissionPct'
    | 'slippageBps'
    | 'fillMode'
    | 'intrabarAmbiguity'
    | 'maxLeverage'
    | 'pointValue'
    | 'qtyStep'
    | 'minQty'
    | 'enforceSessionSchedule'
    | 'timezone'
    | 'activeSessions'
    | 'maxTradesPerDay'
    | 'startDate'
    | 'endDate'
  >;
}): string {
  const { strategy, symbol, timeframe, config } = params;
  const hierarchy = resolveTraderTimeframeHierarchy(strategy, timeframe);
  const ds = params.datasetIdentity ?? computeIsomorphicDatasetIdentity(params.bars);
  const specSig =
    strategy.compilerSpec?.executable_logic
      ? stableFnvHash64(
          JSON.stringify({
            exec: strategy.compilerSpec.executable_logic,
            params: strategy.params,
            entryRules: strategy.entryRules,
            exitRules: strategy.exitRules,
            restricted: Boolean(strategy.executionRestricted),
          }),
        )
      : stableFnvHash64(
          JSON.stringify({
            engineType: strategy.engineType,
            params: strategy.params,
            entryRules: strategy.entryRules,
            exitRules: strategy.exitRules,
            restricted: Boolean(strategy.executionRestricted),
          }),
        );

  const canonicalKey = JSON.stringify({
    strategyId: strategy.id,
    strategyVersion: strategy.strategyVersion ?? 1,
    specSig,
    symbol,
    timeframe,
    hierarchy: {
      bias: hierarchy.biasTimeframe,
      setup: hierarchy.setupTimeframe,
      exec: hierarchy.executionTimeframe,
    },
    dataset: {
      barCount: ds.barCount,
      firstTime: ds.firstTime,
      lastTime: ds.lastTime,
      datasetHash: ds.datasetHash,
    },
    config: {
      initialCapital: config.initialCapital,
      riskPerTradePct: config.riskPerTradePct,
      positionSizingMode: config.positionSizingMode,
      commissionPct: config.commissionPct,
      slippageBps: config.slippageBps,
      fillMode: config.fillMode,
      intrabarAmbiguity: config.intrabarAmbiguity,
      maxLeverage: config.maxLeverage,
      pointValue: config.pointValue,
      qtyStep: config.qtyStep,
      minQty: config.minQty,
      enforceSessionSchedule: config.enforceSessionSchedule,
      timezone: config.timezone,
      activeSessions: [...config.activeSessions].sort(),
      maxTradesPerDay: config.maxTradesPerDay,
      startDate: config.startDate || null,
      endDate: config.endDate || null,
    },
  });

  return `btfp_${stableFnvHash64(canonicalKey)}`;
}

export interface StrategyEligibilityResult {
  eligible: boolean;
  reasons: string[];
  requiredTimeframes: Timeframe[];
}

export function validateBacktestEligibility(
  strategy: TradingStrategy | null | undefined,
  executionTimeframe: Timeframe,
): StrategyEligibilityResult {
  if (!strategy) {
    return {
      eligible: false,
      reasons: ['No active or named strategy is available to backtest.'],
      requiredTimeframes: [executionTimeframe],
    };
  }

  const reasons: string[] = [];
  if (strategy.executionRestricted) {
    const missing = strategy.compilerSpec?.executable_logic?.missing_details ?? [];
    const unresolved = strategy.compilerSpec?.implementation_spec?.unresolved_gaps ?? [];
    reasons.push(
      missing[0] ||
        unresolved[0] ||
        strategy.compilerSpec?.evidence_profile?.verification_note ||
        `Strategy "${strategy.name}" is execution-restricted due to incomplete or unresolved trading rules.`,
    );
  }

  const ir = buildCanonicalStrategyIR({ ...strategy, timeframe: executionTimeframe });
  if (ir.blocked) {
    for (const r of ir.blockedReasons) {
      if (!reasons.includes(r)) reasons.push(r);
    }
  }

  const hierarchy = resolveTraderTimeframeHierarchy(strategy, executionTimeframe);
  const requiredSet = new Set<Timeframe>([
    executionTimeframe,
    hierarchy.setupTimeframe,
    hierarchy.biasTimeframe,
  ]);
  for (const c of [...ir.longConditions, ...ir.shortConditions]) {
    if (c.tf && c.tf !== 'current') {
      requiredSet.add(c.tf);
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    requiredTimeframes: Array.from(requiredSet),
  };
}

export function doesBacktestOverlayMatchPane(
  backtest: BacktestResult | null | undefined,
  pane: { symbol: string; timeframe: Timeframe },
  activeStrategy?: TradingStrategy | null,
  paneBars?: OHLCVBar[],
): boolean {
  if (!backtest) return false;
  if (backtest.symbol !== pane.symbol) return false;
  if (backtest.timeframe !== pane.timeframe) return false;
  if (activeStrategy) {
    if (backtest.strategyId && backtest.strategyId !== activeStrategy.id) {
      return false;
    }
    if (
      typeof backtest.strategyVersion === 'number' &&
      typeof activeStrategy.strategyVersion === 'number' &&
      backtest.strategyVersion !== activeStrategy.strategyVersion
    ) {
      return false;
    }
  }
  if (backtest.status === 'BLOCKED' || backtest.status === 'FAILED' || backtest.status === 'INSUFFICIENT_DATA') {
    return false;
  }
  // If we have both bar timestamps and trade timestamps, ensure trades actually belong to loaded range
  if (paneBars && paneBars.length > 0 && backtest.trades.length > 0) {
    const firstT = paneBars[0].time;
    const lastT = paneBars[paneBars.length - 1].time;
    const anyInPaneRange = backtest.trades.some(
      (t) => t.entryTime >= firstT && t.entryTime <= lastT,
    );
    if (!anyInPaneRange && backtest.windowStart && backtest.windowEnd) {
      const paneFirstDate = new Date(firstT * 1000).toISOString().slice(0, 10);
      const paneLastDate = new Date(lastT * 1000).toISOString().slice(0, 10);
      if (backtest.windowEnd < paneFirstDate || backtest.windowStart > paneLastDate) {
        return false;
      }
    }
  }
  return true;
}

const WORD_NUMBER_MAP: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  eighteen: 18,
  twenty: 20,
  thirty: 30,
  sixty: 60,
  ninety: 90,
};

function parseCountToken(raw: string): number | null {
  const clean = raw.trim().toLowerCase();
  if (/^\d+$/.test(clean)) return Number(clean);
  return WORD_NUMBER_MAP[clean] ?? null;
}

const SYMBOL_COMMON_ALIASES: Array<{ pattern: RegExp; symbol: string }> = [
  { pattern: /\beur\s*[\/_-]?\s*usd\b/i, symbol: 'FX_IDC:EURUSD' },
  { pattern: /\bgbp\s*[\/_-]?\s*usd\b/i, symbol: 'FX_IDC:GBPUSD' },
  { pattern: /\busd\s*[\/_-]?\s*jpy\b/i, symbol: 'FX_IDC:USDJPY' },
  { pattern: /\baud\s*[\/_-]?\s*usd\b/i, symbol: 'FX_IDC:AUDUSD' },
  { pattern: /\busd\s*[\/_-]?\s*cad\b/i, symbol: 'FX_IDC:USDCAD' },
  { pattern: /\busd\s*[\/_-]?\s*chf\b/i, symbol: 'FX_IDC:USDCHF' },
  { pattern: /\bnzd\s*[\/_-]?\s*usd\b/i, symbol: 'FX_IDC:NZDUSD' },
  { pattern: /\beur\s*[\/_-]?\s*gbp\b/i, symbol: 'FX_IDC:EURGBP' },
  { pattern: /\bgbp\s*[\/_-]?\s*jpy\b/i, symbol: 'FX_IDC:GBPJPY' },
  { pattern: /\b(?:xau\s*[\/_-]?\s*usd|spot\s+gold|gold)\b/i, symbol: 'METALS:XAUUSD' },
  { pattern: /\b(?:xag\s*[\/_-]?\s*usd|silver)\b/i, symbol: 'METALS:XAGUSD' },
  { pattern: /\b(?:btc\s*[\/_-]?\s*usd|bitcoin)\b/i, symbol: 'CRYPTO:BTCUSD' },
  { pattern: /\b(?:eth\s*[\/_-]?\s*usd|ethereum)\b/i, symbol: 'CRYPTO:ETHUSD' },
  { pattern: /\b(?:sol\s*[\/_-]?\s*usd|solana)\b/i, symbol: 'CRYPTO:SOLUSD' },
  { pattern: /\b(?:nasdaq\s*100|ndx|us100)\b/i, symbol: 'NASDAQ:NDX' },
  { pattern: /\b(?:s&p\s*500|spx|sp500|us500)\b/i, symbol: 'SP:SPX' },
  { pattern: /\b(?:es1!|e-?mini\s*s&p)\b/i, symbol: 'CME_MINI:ES1!' },
  { pattern: /\b(?:nq1!|e-?mini\s*nasdaq)\b/i, symbol: 'CME_MINI:NQ1!' },
];

export function matchSymbolInNaturalLanguage(
  message: string,
  catalogSymbols?: TradingViewSymbolMeta[],
): string | undefined {
  for (const alias of SYMBOL_COMMON_ALIASES) {
    if (alias.pattern.test(message)) {
      return alias.symbol;
    }
  }
  const upper = message.toUpperCase();
  if (catalogSymbols && catalogSymbols.length > 0) {
    for (const meta of catalogSymbols) {
      const bare = meta.symbol.split(':')[1] || meta.symbol;
      const escaped = bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      if (re.test(upper)) return meta.symbol;
    }
  }
  return undefined;
}

export interface InterpretedChatBacktestPlan {
  shouldRun: boolean;
  needsClarification: boolean;
  clarificationPrompt?: string;
  targetStrategy: TradingStrategy | null;
  requestedStrategyName?: string;
  symbol: string;
  symbolExplicit: boolean;
  timeframe: Timeframe;
  timeframeExplicit: boolean;
  startDate?: string;
  endDate?: string;
  periodLabel?: string;
  capitalOverride?: number;
  riskOverridePct?: number;
  enforceSessionOverride?: boolean;
  wantsReplay: boolean;
}

export function interpretNaturalLanguageBacktestRequest(
  message: string,
  ctx: {
    activeStrategy?: TradingStrategy | null;
    strategies?: TradingStrategy[];
    fallbackSymbol: string;
    fallbackTimeframe: Timeframe;
    catalogSymbols?: TradingViewSymbolMeta[];
    nowDate?: Date;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  },
): InterpretedChatBacktestPlan {
  const raw = (message || '').trim();
  const lower = raw.toLowerCase();
  const now = ctx.nowDate ? new Date(ctx.nowDate.getTime()) : new Date();

  const negated =
    /\b(don't|do not|never|stop|cancel|exit|without)\s+(?:\w+\s+){0,2}(back\s?test|backtesting|replay)\b/i.test(
      lower,
    );

  const lastAssistantMsg = Array.isArray(ctx.history)
    ? [...ctx.history].reverse().find((h) => h.role === 'assistant')?.content || ''
    : '';
  const prevAssistantAskedForBacktest =
    /\b(before\s+i\s+press\s+replay|run\s+the\s+backtest|initiate\s+the\s+backtest|dictate\s+how\s+far\s+back|specify\s+the\s+exact\s+start\s+date|which\s+strategy\s+would\s+you\s+like\s+me\s+to\s+backtest|starting\s+amount\/balance)\b/i.test(
      lastAssistantMsg,
    );

  const shouldRun =
    !negated &&
    (/\b(do|run|execute|perform|start|trigger|begin|launch|show|give me|test|check|evaluate|validate|simulate|apply|replay|watch|init(?:ialize)?)\b[\s\S]{0,70}\b(back\s?test(?:ing)?|strategy|trades?|on the charts?|how well|win\s?rate|profitability|play\s?out|live replay|practice\s+session|trading\s+session)\b/i.test(
      raw,
    ) ||
      /\b(back\s?test(?:ing)?|bar replay|practice\s+session)\b/i.test(raw) ||
      /\bdoes (?:this|the) (?:strategy|trade idea|setup) work\b/i.test(lower) ||
      (prevAssistantAskedForBacktest && raw.length > 0 && raw.length <= 240));

  const wantsReplay = /\b(bar replay|live replay|step through|watch.*backtest|live.*backtest|practice\s+session)\b/i.test(
    lower,
  );

  const extractPeriodFromText = (text: string): { startDate?: string; endDate?: string; periodLabel?: string } => {
    const tLower = text.toLowerCase();
    const fullDates = text.match(/\b(199\d|20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g);
    if (fullDates && fullDates.length >= 1) {
      const s = fullDates[0];
      const e = fullDates.length >= 2 ? fullDates[1] : undefined;
      return { startDate: s, endDate: e, periodLabel: e ? `${s} to ${e}` : `since ${s}` };
    }

    const toIsoDate = (d: Date) => d.toISOString().slice(0, 10);

    // Parse natural month-name dates like "November 1st 2026", "Nov 1, 2026", "1st Nov 2026", or "November 2026"
    const MONTH_MAP: Record<string, number> = {
      jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
      may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
      sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
    };
    const monthNames = Object.keys(MONTH_MAP).join('|');
    const mdyMatch = tLower.match(
      new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(199\\d|20\\d\\d))?\\b`, 'i'),
    );
    if (mdyMatch) {
      const month = MONTH_MAP[mdyMatch[1].toLowerCase()];
      const day = Math.max(1, Math.min(31, Number(mdyMatch[2])));
      const year = mdyMatch[3] ? Number(mdyMatch[3]) : now.getUTCFullYear();
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return { startDate: iso, endDate: toIsoDate(now), periodLabel: `since ${iso}` };
    }
    const dmyMatch = tLower.match(
      new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${monthNames})(?:,?\\s*(199\\d|20\\d\\d))?\\b`, 'i'),
    );
    if (dmyMatch) {
      const day = Math.max(1, Math.min(31, Number(dmyMatch[1])));
      const month = MONTH_MAP[dmyMatch[2].toLowerCase()];
      const year = dmyMatch[3] ? Number(dmyMatch[3]) : now.getUTCFullYear();
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return { startDate: iso, endDate: toIsoDate(now), periodLabel: `since ${iso}` };
    }

    const applyLookback = (count: number, unit: string) => {
      const start = new Date(now.getTime());
      if (unit.startsWith('day')) {
        start.setUTCDate(start.getUTCDate() - count);
      } else if (unit.startsWith('week')) {
        start.setUTCDate(start.getUTCDate() - count * 7);
      } else if (unit.startsWith('month')) {
        start.setUTCMonth(start.getUTCMonth() - count);
      } else if (unit.startsWith('year')) {
        start.setUTCFullYear(start.getUTCFullYear() - count);
      }
      return {
        startDate: toIsoDate(start),
        endDate: toIsoDate(now),
        periodLabel: `past ${count} ${unit}`,
      };
    };

    const countTokenPattern =
      '(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|eighteen|twenty|thirty|sixty|ninety|\\d+)';
    const relMatch =
      tLower.match(
        new RegExp(
          `\\b(?:(?:for\\s+the\\s+|over\\s+the\\s+|in\\s+the\\s+|for\\s+|over\\s+|with\\s+|using\\s+|of\\s+)?(?:past|last)\\s+|(?:for|over|with|using|across|spanning|of|starting(?:\\s+exactly)?|from)\\s+)${countTokenPattern}\\s+(day|days|week|weeks|month|months|year|years)(?:\\s+ago)?\\b`,
          'i',
        ),
      ) ||
      tLower.match(
        new RegExp(`\\b${countTokenPattern}\\s+(day|days|week|weeks|month|months|year|years)(?:\\s+ago)?\\b`, 'i'),
      );
    if (relMatch) {
      const rawTok = relMatch[1].toLowerCase();
      const count = rawTok === 'a' || rawTok === 'an' ? 1 : (parseCountToken(rawTok) ?? 1);
      return applyLookback(count, relMatch[2].toLowerCase());
    }

    const bareMultiYearMatch = tLower.match(/\b(one|two|three|four|five|\d+)\s+(year|years)\b/i);
    if (bareMultiYearMatch) {
      const count = parseCountToken(bareMultiYearMatch[1]) ?? 1;
      return applyLookback(count, count === 1 ? 'year' : 'years');
    }

    const singleUnitMatch = tLower.match(
      /\b(?:for\s+the\s+|over\s+the\s+|in\s+the\s+|for\s+|over\s+)?(?:past|last)\s+(year|month|week)\b/i,
    );
    if (singleUnitMatch) {
      return applyLookback(1, singleUnitMatch[1].toLowerCase());
    }

    if (/\b(ytd|year[- ]to[- ]date)\b/i.test(tLower)) {
      return {
        startDate: `${now.getUTCFullYear()}-01-01`,
        endDate: toIsoDate(now),
        periodLabel: 'year-to-date',
      };
    }

    const yearMatch = text.match(/\b(?:from|since|starting)\s+(199\d|20[0-2]\d)\b/i);
    if (yearMatch) {
      return {
        startDate: `${yearMatch[1]}-01-01`,
        endDate: toIsoDate(now),
        periodLabel: `since ${yearMatch[1]}`,
      };
    }
    return {};
  };

  const extractCapitalFromText = (text: string): number | undefined => {
    const capMatch = text.match(
      /(?:\$\s*([\d,]+(?:\.\d+)?)\s*(k)?\b|\b([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:usd|dollars?)\s*(?:account|capital|balance|budget)?|\b(?:capital|balance|account|budget|starting\s+budget)\s*(?:of|=|:|is|at)?\s*\$?\s*([\d,]+(?:\.\d+)?)\s*(k)?\b)/i,
    );
    if (!capMatch) return undefined;
    const numStr = capMatch[1] || capMatch[3] || capMatch[5];
    const hasK = Boolean(capMatch[2] || capMatch[4] || capMatch[6]);
    const parsedCap = Number(String(numStr).replace(/,/g, '')) * (hasK ? 1000 : 1);
    if (Number.isFinite(parsedCap) && parsedCap >= MIN_BACKTEST_CAPITAL) {
      return parsedCap;
    }
    return undefined;
  };

  const extractRiskFromText = (text: string): number | undefined => {
    const riskMatch = text.match(/\b(\d+(?:\.\d+)?)\s*(?:%|percent)\s*(?:risk|per\s+trade)?\b/i);
    if (!riskMatch) return undefined;
    // Only treat bare percent as risk if "risk" or "per trade" appears nearby
    if (!/\b(risk|per\s+trade)\b/i.test(text)) return undefined;
    const r = Number(riskMatch[1]);
    if (Number.isFinite(r) && r >= 0.1 && r <= 10) return r;
    return undefined;
  };

  // Symbol extraction (handles EUR/USD, EURUSD, Gold, BTC/USD, NVDA, etc.)
  const matchedSymbol = matchSymbolInNaturalLanguage(raw, ctx.catalogSymbols);
  const symbol = matchedSymbol || ctx.fallbackSymbol || 'FX_IDC:EURUSD';

  const extractTimeframeFromText = (text: string): Timeframe | undefined => {
    if (/\b1\s*m(?:in(?:ute)?s?)?\b/i.test(text) && !/\b1\s*mo/i.test(text)) return '1m';
    if (/\b3\s*m(?:in(?:ute)?s?)?\b/i.test(text) && !/\b3\s*mo/i.test(text)) return '3m';
    if (/\b5\s*m(?:in(?:ute)?s?)?\b/i.test(text) && !/\b5\s*mo/i.test(text)) return '5m';
    if (/\b15\s*-?\s*m(?:in(?:ute)?s?)?\b/i.test(text) || /\bfifteen\s*-?\s*min(?:ute)?s?\b/i.test(text)) return '15m';
    if (/\b30\s*-?\s*m(?:in(?:ute)?s?)?\b/i.test(text)) return '30m';
    if (/\b45\s*-?\s*m(?:in(?:ute)?s?)?\b/i.test(text)) return '45m';
    if (/\b4\s*-?\s*h(?:our|r)?s?\b/i.test(text) || /\bh4\b/i.test(text)) return '4h';
    if (/\b2\s*-?\s*h(?:our|r)?s?\b/i.test(text) || /\bh2\b/i.test(text)) return '2h';
    if (/\b1\s*-?\s*h(?:our|r)?s?\b/i.test(text) || /\bh1\b/i.test(text) || /\bhourly\b/i.test(text)) return '1h';
    if (/\b(?:daily|1\s*d(?:ay)?|d1)\b/i.test(text)) return '1d';
    if (/\b(?:weekly|1\s*w(?:eek)?|w1)\b/i.test(text)) return '1w';
    if (/\b1\s*M\b/.test(text) || /\bmonthly\s+(?:timeframe|chart|tf)\b/i.test(text)) return '1M';
    return undefined;
  };

  // Timeframe extraction (careful not to confuse "6 months" with "6m" minutes)
  let timeframe: Timeframe = ctx.fallbackTimeframe;
  const detectedTf = extractTimeframeFromText(raw);
  let timeframeExplicit = Boolean(detectedTf);
  if (detectedTf) timeframe = detectedTf;

  // Date / period / capital / timeframe extraction: check current message FIRST, then inherit any
  // already-answered values from recent user messages so the user NEVER gets asked twice!
  let { startDate, endDate, periodLabel } = extractPeriodFromText(raw);
  let capitalOverride = extractCapitalFromText(raw);
  let riskOverridePct = extractRiskFromText(raw);

  if (shouldRun && Array.isArray(ctx.history) && ctx.history.length > 0) {
    const isClarificationText = (txt: string) =>
      /\b(before\s+i\s+press\s+replay|please\s+(?:tell\s+me|dictate)\s+how\s+far\s+back)\b/i.test(txt);
    const recentTurns = [
      ...ctx.history.filter((h) => h.role === 'user').slice(-6).reverse(),
      ...ctx.history.filter((h) => h.role === 'assistant' && !isClarificationText(h.content)).slice(-4).reverse(),
    ];
    for (const h of recentTurns) {
      if (!startDate) {
        const histPeriod = extractPeriodFromText(h.content);
        if (histPeriod.startDate) {
          startDate = histPeriod.startDate;
          endDate = histPeriod.endDate;
          periodLabel = histPeriod.periodLabel;
        }
      }
      if (capitalOverride === undefined) {
        const histCap = extractCapitalFromText(h.content);
        if (histCap !== undefined) capitalOverride = histCap;
      }
      if (riskOverridePct === undefined) {
        const histRisk = extractRiskFromText(h.content);
        if (histRisk !== undefined) riskOverridePct = histRisk;
      }
      if (!timeframeExplicit) {
        const histTf = extractTimeframeFromText(h.content);
        if (histTf) {
          timeframe = histTf;
          timeframeExplicit = true;
        }
      }
      if (startDate && capitalOverride !== undefined && timeframeExplicit) break;
    }
  }

  let enforceSessionOverride: boolean | undefined;
  if (/\b(?:ignore|ignoring|without|disable|all)\s+sessions?\b/i.test(lower)) {
    enforceSessionOverride = false;
  } else if (/\b(?:enforce|only in|within|strict)\s+sessions?\b/i.test(lower)) {
    enforceSessionOverride = true;
  }

  // Resolve target strategy across activeStrategy & user's strategy library
  const allStrats = ctx.strategies || [];
  let targetStrategy: TradingStrategy | null = ctx.activeStrategy ?? null;
  let requestedStrategyName: string | undefined;

  if (allStrats.length > 0) {
    // Prefer exact or longest name/trader match explicitly mentioned in message
    const scored = allStrats
      .map((s) => {
        const nameLower = (s.name || '').toLowerCase();
        const traderLower = (s.traderName || '').toLowerCase();
        let score = 0;
        if (nameLower.length >= 4 && lower.includes(nameLower)) score = nameLower.length + 20;
        else if (traderLower.length >= 3 && lower.includes(traderLower)) score = traderLower.length + 5;
        return { s, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    if (scored.length > 0) {
      targetStrategy = scored[0].s;
      requestedStrategyName = scored[0].s.name;
    }
  }

  if (!targetStrategy && allStrats.length === 1) {
    targetStrategy = allStrats[0];
  }

  // Detect ambiguity/missing essential info when user asks to backtest without an active strategy
  // OR without dictating how far back & starting amount (unless they explicitly ask for defaults).
  let needsClarification = false;
  let clarificationPrompt: string | undefined;
  const explicitlyAcceptsDefaults =
    /\b(use\s+defaults?|default\s+(?:settings?|config|balance|capital)|quick\s+backtest|auto\s+backtest)\b/i.test(
      lower,
    );

  if (shouldRun && !targetStrategy) {
    needsClarification = true;
    clarificationPrompt =
      allStrats.length > 1
        ? `You have ${allStrats.length} saved strategies (${allStrats
            .slice(0, 4)
            .map((s) => `"${s.name}"`)
            .join(', ')}), and none is selected as active. Which strategy would you like me to backtest on ${symbol}?`
        : `No validated trading strategy is loaded yet. Please upload or activate a strategy from your Knowledge Library, or tell me the exact entry, stop-loss, and take-profit rules you want to test on ${symbol}.`;
  } else if (
    shouldRun &&
    targetStrategy &&
    !explicitlyAcceptsDefaults &&
    !prevAssistantAskedForBacktest &&
    !startDate &&
    capitalOverride === undefined
  ) {
    needsClarification = true;
    clarificationPrompt = `Before I press Replay and run the backtest for "${targetStrategy.name}" on ${symbol}, please tell me how far back to start (e.g. "1 month", "3 months", or a date like "November 1st 2026"), your starting amount (e.g. "$50"), and execution timeframe (e.g. "15m" or "1H").`;
  }

  if (shouldRun && targetStrategy && !timeframeExplicit) {
    timeframe = targetStrategy.timeframe || ctx.fallbackTimeframe;
  }

  return {
    shouldRun,
    needsClarification,
    clarificationPrompt,
    targetStrategy,
    requestedStrategyName,
    symbol,
    symbolExplicit: Boolean(matchedSymbol),
    timeframe,
    timeframeExplicit,
    startDate,
    endDate,
    periodLabel,
    capitalOverride,
    riskOverridePct,
    enforceSessionOverride,
    wantsReplay,
  };
}
