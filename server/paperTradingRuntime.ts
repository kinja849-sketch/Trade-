import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  ExecutionAssumptions,
  OHLCVBar,
  PaperOrderRecord,
  PaperTradingRiskConfig,
  PaperTradingSessionTask,
  Timeframe,
  TradingStrategy,
  TrailingStopConfig,
} from '../src/types/trading';
import {
  evaluateTrailingStopStep,
  evaluateTradeAgainstRegulations,
  extractAiAgentRegulations,
  inferStrategyTrailingStopConfig,
  operationalizeStrategyForAiAgent,
} from '../src/lib/aiTradingAgent';
import {
  buildCanonicalStrategyIR,
  computeCanonicalOrderQty,
  evaluateCanonicalSignalsAcrossBars,
  getLocalDateKey,
  isBarInSessionFilter,
  normalizeMintick,
  pineAtr,
  roundNum,
} from '../src/lib/canonicalStrategyIR';
import {
  TIMEFRAME_SECONDS,
  analyzeHierarchicalMarketStructure,
} from '../src/lib/marketStructureEngine';
import { computeExecutionRestricted } from '../src/lib/strategyPersistence';
import { findSymbolMeta, getTwoMonthBars } from './marketData';

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function resolvePaperStoreDir(): string {
  if (process.env.PAPER_TRADING_STORE_DIR?.trim()) {
    const custom = path.resolve(process.env.PAPER_TRADING_STORE_DIR.trim());
    try {
      fs.mkdirSync(custom, { recursive: true });
      return custom;
    } catch {
      // fall through
    }
  }
  const durable = path.resolve(process.cwd(), '.data', 'paper-trading');
  try {
    fs.mkdirSync(durable, { recursive: true });
    return durable;
  } catch {
    const fallback = path.join(os.tmpdir(), 'stratview-paper-trading');
    try {
      fs.mkdirSync(fallback, { recursive: true });
    } catch {
      // ignore
    }
    return fallback;
  }
}

let STORE_DIR = resolvePaperStoreDir();
const sessionsMap = new Map<string, PaperTradingSessionTask>();
const ordersMap = new Map<string, PaperOrderRecord>();
const orderIdempotencyMap = new Map<string, string>(); // `${ownerId}:${idempotencyKey}` -> orderId
let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let schedulerRunning = false;

function writeAtomically(filePath: string, payload: unknown): void {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.${randomUUID().slice(0, 6)}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {
    // Non-fatal in read-only environments
  }
}

function persistStateToDisk(): void {
  writeAtomically(path.join(STORE_DIR, 'sessions.json'), {
    version: 1,
    sessions: Array.from(sessionsMap.values()),
  });
  writeAtomically(path.join(STORE_DIR, 'orders.json'), {
    version: 1,
    orders: Array.from(ordersMap.values()),
  });
}

export function hydratePaperTradingFromDisk(customDir?: string): {
  sessionsLoaded: number;
  ordersLoaded: number;
} {
  if (customDir) {
    STORE_DIR = path.resolve(customDir);
  }
  sessionsMap.clear();
  ordersMap.clear();
  orderIdempotencyMap.clear();

  try {
    const sFile = path.join(STORE_DIR, 'sessions.json');
    if (fs.existsSync(sFile)) {
      const parsed = JSON.parse(fs.readFileSync(sFile, 'utf8')) as {
        sessions?: PaperTradingSessionTask[];
      };
      for (const s of parsed.sessions || []) {
        if (s?.id && s?.ownerId) sessionsMap.set(s.id, s);
      }
    }
  } catch {
    // ignore corrupt disk snapshot
  }

  try {
    const oFile = path.join(STORE_DIR, 'orders.json');
    if (fs.existsSync(oFile)) {
      const parsed = JSON.parse(fs.readFileSync(oFile, 'utf8')) as {
        orders?: PaperOrderRecord[];
      };
      for (const o of parsed.orders || []) {
        if (o?.id && o?.ownerId) {
          ordersMap.set(o.id, o);
          if (o.idempotencyKey) {
            orderIdempotencyMap.set(`${o.ownerId}:${o.idempotencyKey}`, o.id);
          }
        }
      }
    }
  } catch {
    // ignore corrupt disk snapshot
  }

  return { sessionsLoaded: sessionsMap.size, ordersLoaded: ordersMap.size };
}

hydratePaperTradingFromDisk();

export function resetPaperTradingStoreForTests(customDir?: string): void {
  if (customDir) STORE_DIR = path.resolve(customDir);
  sessionsMap.clear();
  ordersMap.clear();
  orderIdempotencyMap.clear();
}

function defaultMaxStalenessSec(timeframe: Timeframe, market: string): number {
  const tfSec = TIMEFRAME_SECONDS[timeframe] ?? 3600;
  // Allow weekend gaps for non-crypto markets, otherwise 3x bar duration (minimum 15 minutes)
  if (market !== 'crypto' && tfSec >= 3600) {
    return Math.max(tfSec * 4, 72 * 3600);
  }
  return Math.max(900, tfSec * 3);
}

function buildAssumptionsForSession(
  session: PaperTradingSessionTask,
): Partial<ExecutionAssumptions> {
  const meta = findSymbolMeta(session.symbol);
  return {
    initialCapital: session.riskConfig.initialCapital,
    riskPerTradePct: session.riskConfig.riskPerTradePct,
    pricescale: meta.pricescale,
    mintick: normalizeMintick(meta.pricescale),
    timezone: session.riskConfig.timezone,
    activeSessions: session.riskConfig.activeSessions,
    enforceSessionSchedule: session.riskConfig.enforceSessionSchedule,
    maxTradesPerDay: session.riskConfig.maxTradesPerDay,
    allowPyramiding: session.riskConfig.allowPyramiding,
    intrabarAmbiguity: 'stop_first',
    fillMode: 'signal_close',
  };
}

export interface StartPaperSessionInput {
  ownerId: string;
  strategy: TradingStrategy;
  symbol: string;
  timeframe?: Timeframe;
  riskConfig?: Partial<PaperTradingRiskConfig>;
  useAiAgentMode?: boolean;
  trailingStop?: Partial<TrailingStopConfig>;
}

/**
 * Starts a persistent server-side autonomous paper-trading session (Sections 22, 23, 25).
 * Enforces strict execution eligibility — NEVER activates truly empty/inaccessible strategies;
 * when useAiAgentMode is true, transparently operationalizes real documented video/chart strategies.
 */
export function startPaperTradingSession(
  input: StartPaperSessionInput,
): { ok: true; session: PaperTradingSessionTask; deduplicated: boolean } | { ok: false; error: string } {
  const ownerId = (input.ownerId || '').trim();
  if (!ownerId) return { ok: false, error: 'ownerId is required.' };
  const rawStrategy = input.strategy;
  if (!rawStrategy || !rawStrategy.id) return { ok: false, error: 'Valid strategy is required.' };

  const symbol = (input.symbol || rawStrategy.preferredSymbols?.[0] || 'FX_IDC:EURUSD').trim();
  const timeframe: Timeframe = input.timeframe || rawStrategy.timeframe || '1h';
  const meta = findSymbolMeta(symbol);

  const useAiMode = Boolean(input.useAiAgentMode ?? input.riskConfig?.useAiAgentMode);
  let strategy = rawStrategy;
  let aiStatusPrefix = '';
  if (useAiMode) {
    const op = operationalizeStrategyForAiAgent(rawStrategy, timeframe);
    if (!op.ok) {
      return {
        ok: false,
        error:
          op.profile.cannotOperationalizeReason ||
          `Strategy "${rawStrategy.name}" lacks documented trading rules required for autonomous execution.`,
      };
    }
    strategy = op.resolvedStrategy;
    if (op.profile.wasAutoOperationalized) {
      aiStatusPrefix = `AI-operationalized (${op.profile.calibrationsApplied.length} structural calibration(s), ${op.profile.regulations.activeRegulationDescriptions.length} video regulation(s) enforced). `;
    }
  } else if (strategy.executionRestricted || computeExecutionRestricted(strategy)) {
    return {
      ok: false,
      error: `Strategy "${strategy.name}" is execution-restricted due to incomplete source evidence or unresolved rules. Resolve strategy gaps before activating autonomous paper trading.`,
    };
  }

  const trailingStopCfg =
    input.trailingStop || input.riskConfig?.trailingStop
      ? inferStrategyTrailingStopConfig(strategy, input.trailingStop ?? input.riskConfig?.trailingStop)
      : useAiMode
        ? inferStrategyTrailingStopConfig(strategy)
        : undefined;

  const riskConfig: PaperTradingRiskConfig = {
    initialCapital: Math.max(100, Number(input.riskConfig?.initialCapital ?? 10000)),
    riskPerTradePct: Math.max(0.1, Math.min(10, Number(input.riskConfig?.riskPerTradePct ?? strategy.params?.riskPerTradePct ?? 1.0))),
    maxDailyLossPct: Math.max(0.5, Math.min(25, Number(input.riskConfig?.maxDailyLossPct ?? 3.0))),
    maxDrawdownPct: Math.max(1, Math.min(50, Number(input.riskConfig?.maxDrawdownPct ?? 10.0))),
    maxConcurrentPositions: Math.max(1, Math.min(10, Math.round(Number(input.riskConfig?.maxConcurrentPositions ?? 1)))),
    maxTradesPerDay: Math.max(1, Math.min(50, Math.round(Number(input.riskConfig?.maxTradesPerDay ?? 3)))),
    enforceSessionSchedule: Boolean(input.riskConfig?.enforceSessionSchedule ?? false),
    activeSessions:
      input.riskConfig?.activeSessions?.length
        ? input.riskConfig.activeSessions
        : strategy.preferredSessions?.length
          ? strategy.preferredSessions
          : ['london', 'new_york'],
    timezone: (input.riskConfig?.timezone || 'America/New_York').trim() || 'America/New_York',
    maxDataStalenessSec: Math.max(
      60,
      Number(input.riskConfig?.maxDataStalenessSec ?? defaultMaxStalenessSec(timeframe, meta.market)),
    ),
    allowPyramiding: Boolean(input.riskConfig?.allowPyramiding ?? false),
    useAiAgentMode: useAiMode,
    ...(trailingStopCfg ? { trailingStop: trailingStopCfg } : {}),
  };

  // Validate canonical IR compilation BEFORE activation (zero fake paper sessions)
  const ir = buildCanonicalStrategyIR(
    { ...strategy, timeframe },
    {
      assumptions: {
        initialCapital: riskConfig.initialCapital,
        riskPerTradePct: riskConfig.riskPerTradePct,
        pricescale: meta.pricescale,
        mintick: normalizeMintick(meta.pricescale),
        timezone: riskConfig.timezone,
        activeSessions: riskConfig.activeSessions,
        enforceSessionSchedule: riskConfig.enforceSessionSchedule,
        maxTradesPerDay: riskConfig.maxTradesPerDay,
      },
    },
  );
  if (ir.blocked) {
    return {
      ok: false,
      error: `Canonical strategy engine blocked autonomous activation: ${ir.blockedReasons.join('; ')}`,
    };
  }

  // Deduplicate active session for identical (owner, strategy, symbol, timeframe)
  for (const existing of sessionsMap.values()) {
    if (
      existing.ownerId === ownerId &&
      existing.strategyId === strategy.id &&
      existing.symbol === symbol &&
      existing.timeframe === timeframe &&
      (existing.status === 'ACTIVE' || existing.status === 'SUSPENDED_STALE_DATA')
    ) {
      return { ok: true, session: existing, deduplicated: true };
    }
  }

  const nowIso = new Date().toISOString();
  const tradeDate = getLocalDateKey(Math.floor(Date.now() / 1000), riskConfig.timezone);
  const session: PaperTradingSessionTask = {
    id: `pts-${randomUUID().slice(0, 12)}`,
    ownerId,
    traderId: strategy.traderId,
    strategyId: strategy.id,
    strategyName: strategy.name,
    strategyVersion: strategy.strategyVersion ?? 1,
    specFingerprint: ir.specFingerprint,
    symbol,
    timeframe,
    status: 'ACTIVE',
    statusReason: `${aiStatusPrefix}Autonomous canonical paper-trading session active.`,
    riskConfig,
    currentEquity: riskConfig.initialCapital,
    peakEquity: riskConfig.initialCapital,
    dailyRealizedPnl: 0,
    tradesToday: 0,
    currentTradeDate: tradeDate,
    lastEvaluatedBarTime: 0,
    openPositionIds: [],
    totalOrdersCount: 0,
    closedTradesCount: 0,
    winCount: 0,
    activeDirectionalBias: 'neutral',
    strategySnapshot: { ...strategy, timeframe },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  sessionsMap.set(session.id, session);
  persistStateToDisk();
  return { ok: true, session, deduplicated: false };
}

export function getPaperTradingSession(
  sessionId: string,
  ownerId: string,
): PaperTradingSessionTask | null {
  const s = sessionsMap.get(sessionId);
  if (!s || (ownerId && s.ownerId !== ownerId)) return null;
  return s;
}

export function listPaperTradingSessions(ownerId: string): PaperTradingSessionTask[] {
  return Array.from(sessionsMap.values())
    .filter((s) => !ownerId || s.ownerId === ownerId)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export function listPaperOrders(ownerId: string, sessionId?: string): PaperOrderRecord[] {
  return Array.from(ordersMap.values())
    .filter((o) => (!ownerId || o.ownerId === ownerId) && (!sessionId || o.sessionId === sessionId))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function updatePaperSessionStatus(
  sessionId: string,
  ownerId: string,
  action: 'pause' | 'resume' | 'stop',
): PaperTradingSessionTask | null {
  const s = getPaperTradingSession(sessionId, ownerId);
  if (!s) return null;
  if (action === 'pause') {
    s.status = 'PAUSED';
    s.statusReason = 'Paused by user request.';
  } else if (action === 'resume') {
    if (s.status === 'STOPPED') return s;
    s.status = 'ACTIVE';
    s.statusReason = 'Resumed autonomous monitoring.';
  } else if (action === 'stop') {
    s.status = 'STOPPED';
    s.statusReason = 'Stopped by user request.';
  }
  s.updatedAt = new Date().toISOString();
  persistStateToDisk();
  return s;
}

export function closePaperOrderManually(
  orderId: string,
  ownerId: string,
  exitPrice: number,
): PaperOrderRecord | null {
  const order = ordersMap.get(orderId);
  if (!order || (ownerId && order.ownerId !== ownerId)) return null;
  if (order.state === 'CLOSED' || order.state === 'CANCELLED' || order.state === 'REJECTED') {
    return order;
  }
  const session = sessionsMap.get(order.sessionId);
  const fill = order.fillPrice ?? order.entryPrice;
  const priceDiff = order.side === 'LONG' ? exitPrice - fill : fill - exitPrice;
  const grossPnl = priceDiff * order.quantity;
  const exitComm = exitPrice * order.quantity * 0.0004;
  const realizedPnl = roundNum(grossPnl - order.commissionPaid - exitComm, 2);

  order.state = 'CLOSED';
  order.exitPrice = exitPrice;
  order.exitReason = 'manual_close';
  order.commissionPaid = roundNum(order.commissionPaid + exitComm, 4);
  order.realizedPnl = realizedPnl;
  order.unrealizedPnl = 0;
  order.closedAt = new Date().toISOString();
  order.updatedAt = order.closedAt;

  if (session) {
    session.openPositionIds = session.openPositionIds.filter((id) => id !== order.id);
    session.currentEquity = roundNum(session.currentEquity + realizedPnl, 2);
    session.peakEquity = Math.max(session.peakEquity, session.currentEquity);
    session.dailyRealizedPnl = roundNum(session.dailyRealizedPnl + realizedPnl, 2);
    session.closedTradesCount += 1;
    if (realizedPnl > 0) session.winCount += 1;
    session.updatedAt = order.closedAt;
  }
  persistStateToDisk();
  return order;
}

export interface PaperTickResult {
  session: PaperTradingSessionTask;
  newOrders: PaperOrderRecord[];
  closedOrders: PaperOrderRecord[];
  skippedReason?: string;
}

/**
 * Deterministic Canonical Tick Evaluator (Sections 15, 21, 22, 23, 25):
 * Evaluates incoming validated OHLCV bars for an active paper-trading session using
 * the EXACT Canonical Strategy IR engine as historical backtesting:
 * 1. Suspends cleanly on stale or missing market data (zero synthetic prices).
 * 2. Updates open positions & checks conservative SL-first exit triggers.
 * 3. Enforces account-protection limits (max drawdown, max daily loss, daily trade cap, concurrency).
 * 4. Places idempotent simulated orders (duplicate ticks NEVER create duplicate orders).
 */
export function evaluatePaperSessionOnBars(
  sessionId: string,
  ownerId: string,
  bars: OHLCVBar[],
  opts?: { nowEpochSec?: number; dataUnavailable?: boolean },
): PaperTickResult | null {
  const session = getPaperTradingSession(sessionId, ownerId);
  if (!session) return null;

  const nowSec = opts?.nowEpochSec ?? Math.floor(Date.now() / 1000);
  const nowIso = new Date(nowSec * 1000).toISOString();
  session.lastTickAt = nowIso;

  if (session.status === 'PAUSED' || session.status === 'STOPPED' || session.status === 'SUSPENDED_RISK_LIMIT') {
    session.updatedAt = nowIso;
    persistStateToDisk();
    return {
      session,
      newOrders: [],
      closedOrders: [],
      skippedReason: `Session is ${session.status}: ${session.statusReason}`,
    };
  }

  // 1. Data availability & freshness guard (Section 25: never substitute synthetic prices)
  if (opts?.dataUnavailable || !Array.isArray(bars) || bars.length < 35) {
    session.status = 'SUSPENDED_STALE_DATA';
    session.statusReason = 'Market data unavailable or insufficient bars (<35). Execution suspended without synthetic prices.';
    session.updatedAt = nowIso;
    persistStateToDisk();
    return {
      session,
      newOrders: [],
      closedOrders: [],
      skippedReason: session.statusReason,
    };
  }

  const latestBar = bars[bars.length - 1];
  const prevBar = bars[bars.length - 2];
  const dataAgeSec = nowSec - latestBar.time;
  if (!Number.isFinite(latestBar.close) || latestBar.close <= 0 || dataAgeSec > session.riskConfig.maxDataStalenessSec) {
    session.status = 'SUSPENDED_STALE_DATA';
    session.statusReason = `Market data stale (${Math.round(dataAgeSec)}s old > ${session.riskConfig.maxDataStalenessSec}s limit). Execution suspended until fresh candles arrive.`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return {
      session,
      newOrders: [],
      closedOrders: [],
      skippedReason: session.statusReason,
    };
  }

  // Fresh validated data confirmed -> recover from SUSPENDED_STALE_DATA if needed
  if (session.status === 'SUSPENDED_STALE_DATA') {
    session.status = 'ACTIVE';
    session.statusReason = 'Fresh market data restored; autonomous monitoring resumed.';
  }
  session.lastMarketDataAt = new Date(latestBar.time * 1000).toISOString();

  // Reset daily counters when local trading day rolls over
  const barTradeDate = getLocalDateKey(latestBar.time, session.riskConfig.timezone);
  if (barTradeDate !== session.currentTradeDate) {
    session.currentTradeDate = barTradeDate;
    session.dailyRealizedPnl = 0;
    session.tradesToday = 0;
  }

  // Update simple directional context snapshot from recent validated closes
  const lookbackClose = bars[Math.max(0, bars.length - 20)].close;
  session.activeDirectionalBias =
    latestBar.close > lookbackClose * 1.001
      ? 'bullish'
      : latestBar.close < lookbackClose * 0.999
        ? 'bearish'
        : 'neutral';

  // 2. Manage open positions (mark-to-market + conservative SL-first exit detection + causal trailing stop)
  const closedOrders: PaperOrderRecord[] = [];
  const metaForPaper = findSymbolMeta(session.symbol);
  const paperDecimals = Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, metaForPaper.pricescale)))));
  const atrSeriesForTrail = session.riskConfig.trailingStop?.enabled ? pineAtr(bars, 14) : null;
  const latestAtr = atrSeriesForTrail ? atrSeriesForTrail[atrSeriesForTrail.length - 1] : null;

  for (const orderId of [...session.openPositionIds]) {
    const order = ordersMap.get(orderId);
    if (!order || order.state !== 'OPEN_POSITION') continue;
    const fill = order.fillPrice ?? order.entryPrice;

    // Only check exit on bars strictly AFTER the entry signal bar
    if (latestBar.time > order.signalBarTime) {
      let exitPrice: number | null = null;
      let exitReason: PaperOrderRecord['exitReason'];
      if (order.side === 'LONG') {
        if (latestBar.low <= order.stopLoss) {
          exitPrice = order.stopLoss;
          exitReason = order.trailingActive ? 'trailing_stop' : 'stop_loss';
        } else if (latestBar.high >= order.takeProfit) {
          exitPrice = order.takeProfit;
          exitReason = 'take_profit';
        }
      } else {
        if (latestBar.high >= order.stopLoss) {
          exitPrice = order.stopLoss;
          exitReason = order.trailingActive ? 'trailing_stop' : 'stop_loss';
        } else if (latestBar.low <= order.takeProfit) {
          exitPrice = order.takeProfit;
          exitReason = 'take_profit';
        }
      }

      if (exitPrice !== null && exitReason) {
        const diff = order.side === 'LONG' ? exitPrice - fill : fill - exitPrice;
        const exitComm = exitPrice * order.quantity * 0.0004;
        const realizedPnl = roundNum(diff * order.quantity - order.commissionPaid - exitComm, 2);

        order.state = 'CLOSED';
        order.exitPrice = exitPrice;
        order.exitReason = exitReason;
        order.commissionPaid = roundNum(order.commissionPaid + exitComm, 4);
        order.realizedPnl = realizedPnl;
        order.unrealizedPnl = 0;
        order.closedAt = nowIso;
        order.updatedAt = nowIso;

        session.openPositionIds = session.openPositionIds.filter((id) => id !== order.id);
        session.currentEquity = roundNum(session.currentEquity + realizedPnl, 2);
        session.peakEquity = Math.max(session.peakEquity, session.currentEquity);
        session.dailyRealizedPnl = roundNum(session.dailyRealizedPnl + realizedPnl, 2);
        session.closedTradesCount += 1;
        if (realizedPnl > 0) session.winCount += 1;
        closedOrders.push(order);
        continue;
      }

      // Causal trailing stop update after confirming bar did not trigger existing SL/TP
      if (session.riskConfig.trailingStop?.enabled) {
        const trail = evaluateTrailingStopStep({
          side: order.side,
          entryPrice: fill,
          initialStopLoss: order.initialStopLoss ?? order.stopLoss,
          currentStopLoss: order.stopLoss,
          bar: latestBar,
          recentBars: bars.slice(-20),
          atr: latestAtr,
          config: session.riskConfig.trailingStop,
          decimals: paperDecimals,
        });
        if (trail.updated && trail.update) {
          if (order.initialStopLoss === undefined) order.initialStopLoss = order.stopLoss;
          order.stopLoss = trail.newStopLoss;
          order.trailingActive = true;
          order.trailingUpdates = [...(order.trailingUpdates ?? []), trail.update];
          session.developingSetupNote = `Trailing stop updated on ${order.side} ${order.symbol}: ${trail.update.reason}`;
        }
      }
    }

    // Update live unrealized P&L
    const markDiff = order.side === 'LONG' ? latestBar.close - fill : fill - latestBar.close;
    order.unrealizedPnl = roundNum(markDiff * order.quantity, 2);
    order.updatedAt = nowIso;
  }

  // 3. Account-protection risk limits (Section 23)
  const ddPct =
    session.peakEquity > 0
      ? ((session.peakEquity - session.currentEquity) / session.peakEquity) * 100
      : 0;
  if (ddPct >= session.riskConfig.maxDrawdownPct) {
    session.status = 'SUSPENDED_RISK_LIMIT';
    session.statusReason = `Max drawdown limit breached (${ddPct.toFixed(2)}% >= ${session.riskConfig.maxDrawdownPct}%). Execution suspended.`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return { session, newOrders: [], closedOrders, skippedReason: session.statusReason };
  }
  const maxDailyLossDollar = session.riskConfig.initialCapital * (session.riskConfig.maxDailyLossPct / 100);
  if (session.dailyRealizedPnl <= -maxDailyLossDollar) {
    session.status = 'SUSPENDED_RISK_LIMIT';
    session.statusReason = `Daily loss limit reached ($${Math.abs(session.dailyRealizedPnl).toFixed(2)} >= $${maxDailyLossDollar.toFixed(2)}). Execution suspended.`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return { session, newOrders: [], closedOrders, skippedReason: session.statusReason };
  }

  // 4. Evaluate approved Canonical Strategy IR (identical to historical backtester!)
  const assumptions = buildAssumptionsForSession(session);
  const ir = buildCanonicalStrategyIR(session.strategySnapshot, { assumptions });
  if (ir.blocked) {
    session.status = 'PAUSED';
    session.statusReason = `Canonical strategy blocked: ${ir.blockedReasons.join('; ')}`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return { session, newOrders: [], closedOrders, skippedReason: session.statusReason };
  }

  const allSignals = evaluateCanonicalSignalsAcrossBars(bars, ir);
  // Only consider a signal on the latest confirmed bar (or immediately preceding bar if just closed)
  const latestSignal = [...allSignals]
    .reverse()
    .find((ev) => ev.barTime === latestBar.time || (prevBar && ev.barTime === prevBar.time && ev.barTime > session.lastEvaluatedBarTime));

  session.lastEvaluatedBarTime = Math.max(session.lastEvaluatedBarTime, latestBar.time);

  if (!latestSignal) {
    session.developingSetupNote = `Evaluated bar ${latestBar.time}; no complete canonical setup confirmed yet.`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return { session, newOrders: [], closedOrders };
  }

  // 5. Execution & concurrency guardrails
  if (session.openPositionIds.length >= session.riskConfig.maxConcurrentPositions) {
    session.developingSetupNote = `Qualified ${latestSignal.side} setup skipped: max concurrent positions (${session.riskConfig.maxConcurrentPositions}) already open.`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return { session, newOrders: [], closedOrders, skippedReason: session.developingSetupNote };
  }
  if (!session.riskConfig.allowPyramiding && session.openPositionIds.length > 0) {
    session.developingSetupNote = `Qualified ${latestSignal.side} setup skipped: pyramiding disabled with open position.`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return { session, newOrders: [], closedOrders, skippedReason: session.developingSetupNote };
  }
  if (session.tradesToday >= session.riskConfig.maxTradesPerDay) {
    session.developingSetupNote = `Qualified ${latestSignal.side} setup skipped: daily trade cap (${session.tradesToday}/${session.riskConfig.maxTradesPerDay}) reached.`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return { session, newOrders: [], closedOrders, skippedReason: session.developingSetupNote };
  }
  if (
    session.riskConfig.enforceSessionSchedule &&
    !isBarInSessionFilter(latestSignal.barTime, session.riskConfig.activeSessions)
  ) {
    session.developingSetupNote = `Qualified ${latestSignal.side} setup skipped: outside configured sessions (${session.riskConfig.activeSessions.join(', ')}).`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return { session, newOrders: [], closedOrders, skippedReason: session.developingSetupNote };
  }

  // 5b. Enforce documented video/chart avoid regulations + Forex Factory major news guard when AI Agent mode is active
  if (session.riskConfig.useAiAgentMode) {
    const regs = extractAiAgentRegulations(session.strategySnapshot);
    if (regs.activeRegulationDescriptions.length > 0) {
      const mtf = analyzeHierarchicalMarketStructure(bars, {
        executionTimeframe: session.timeframe,
        strategy: session.strategySnapshot,
      });
      const regAtr = latestAtr ?? Math.max(1e-5, latestBar.high - latestBar.low);
      const regCheck = evaluateTradeAgainstRegulations({
        side: latestSignal.side,
        bar: latestBar,
        recentBars: bars.slice(-16),
        atr: regAtr,
        regulations: regs,
        mtf,
        symbol: session.symbol,
        strategy: session.strategySnapshot,
      });
      if (!regCheck.allowed) {
        session.developingSetupNote = `Qualified ${latestSignal.side} setup filtered by strategy/news rule: ${regCheck.violatedRules[0]}`;
        session.updatedAt = nowIso;
        persistStateToDisk();
        return { session, newOrders: [], closedOrders, skippedReason: session.developingSetupNote };
      }
    }
  }

  // 6. Strict idempotent order placement (duplicate ticks / reconnects NEVER double-fill!)
  const idempotencyKey = sha256Hex(
    `${session.ownerId}|${session.id}|${session.strategyId}|v${session.strategyVersion}|${session.symbol}|${session.timeframe}|${latestSignal.barTime}|${latestSignal.side}`,
  ).slice(0, 32);
  const existingOrderId = orderIdempotencyMap.get(`${session.ownerId}:${idempotencyKey}`);
  if (existingOrderId) {
    session.updatedAt = nowIso;
    persistStateToDisk();
    return {
      session,
      newOrders: [],
      closedOrders,
      skippedReason: `Idempotent deduplication: order ${existingOrderId} already placed for bar ${latestSignal.barTime}.`,
    };
  }

  // 7. Deterministic position sizing via shared Canonical IR formula
  const sizing = computeCanonicalOrderQty(
    session.currentEquity,
    latestSignal.entryRefPrice,
    latestSignal.stopLoss,
    ir.assumptions,
  );
  if (sizing.quantity <= 0) {
    session.developingSetupNote = `Qualified ${latestSignal.side} setup skipped: computed quantity is 0 under account risk rules.`;
    session.updatedAt = nowIso;
    persistStateToDisk();
    return { session, newOrders: [], closedOrders, skippedReason: session.developingSetupNote };
  }

  const entryComm = roundNum(latestSignal.entryRefPrice * sizing.quantity * (ir.assumptions.commissionPct / 100), 4);
  const order: PaperOrderRecord = {
    id: `pord-${randomUUID().slice(0, 12)}`,
    sessionId: session.id,
    ownerId: session.ownerId,
    idempotencyKey,
    symbol: session.symbol,
    timeframe: session.timeframe,
    strategyId: session.strategyId,
    strategyVersion: session.strategyVersion,
    specFingerprint: session.specFingerprint,
    side: latestSignal.side,
    orderType: 'MARKET',
    state: 'OPEN_POSITION',
    signalBarTime: latestSignal.barTime,
    entryPrice: latestSignal.entryRefPrice,
    fillPrice: latestSignal.entryRefPrice,
    stopLoss: latestSignal.stopLoss,
    initialStopLoss: latestSignal.stopLoss,
    takeProfit: latestSignal.takeProfit,
    quantity: sizing.quantity,
    realizedPnl: 0,
    unrealizedPnl: 0,
    commissionPaid: entryComm,
    matchedRules: latestSignal.matchedRules,
    sourceCitations: latestSignal.sourceCitations,
    reason: latestSignal.reason,
    createdAt: nowIso,
    filledAt: nowIso,
    updatedAt: nowIso,
  };

  ordersMap.set(order.id, order);
  orderIdempotencyMap.set(`${session.ownerId}:${idempotencyKey}`, order.id);
  session.openPositionIds.push(order.id);
  session.totalOrdersCount += 1;
  session.tradesToday += 1;
  session.developingSetupNote = `Filled ${order.side} ${order.symbol} @ ${order.fillPrice} (SL ${order.stopLoss}, TP ${order.takeProfit}, Qty ${order.quantity}).`;
  session.updatedAt = nowIso;
  persistStateToDisk();

  return {
    session,
    newOrders: [order],
    closedOrders,
  };
}

/**
 * Runs a single background sweep across all active/stale-suspended server-side sessions
 * independently of any browser tab or open chat panel (Section 25).
 */
export async function runAutonomousPaperTradingSweep(): Promise<{
  evaluatedSessions: number;
  ordersCreated: number;
  ordersClosed: number;
}> {
  let evaluatedSessions = 0;
  let ordersCreated = 0;
  let ordersClosed = 0;
  const targets = Array.from(sessionsMap.values()).filter(
    (s) => s.status === 'ACTIVE' || s.status === 'SUSPENDED_STALE_DATA',
  );
  for (const s of targets) {
    evaluatedSessions += 1;
    try {
      const { bars } = await getTwoMonthBars(s.symbol, s.timeframe);
      const tick = evaluatePaperSessionOnBars(s.id, s.ownerId, bars);
      if (tick) {
        ordersCreated += tick.newOrders.length;
        ordersClosed += tick.closedOrders.length;
      }
    } catch {
      evaluatePaperSessionOnBars(s.id, s.ownerId, [], { dataUnavailable: true });
    }
  }
  return { evaluatedSessions, ordersCreated, ordersClosed };
}

export function startPaperTradingScheduler(intervalMs = 60_000): void {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    if (schedulerRunning) return;
    schedulerRunning = true;
    void runAutonomousPaperTradingSweep().finally(() => {
      schedulerRunning = false;
    });
  }, Math.max(15_000, intervalMs));
  schedulerTimer.unref?.();
}

export function stopPaperTradingScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
