import { randomUUID } from 'node:crypto';
import type {
  AgentRoleId,
  ChartIndicatorType,
  DrawingAnchor,
  DrawingToolType,
  Timeframe,
  TradingStrategy,
  TradingViewSymbolMeta,
  WorkspaceChartStateSnapshot,
  WorkspaceCommandAuditEntry,
  WorkspaceToolCommand,
  WorkspaceToolName,
  WorkspaceToolVerification,
} from '../src/types/trading';
import { matchSymbolInNaturalLanguage } from '../src/lib/backtestConfig';
import { stepDownTimeframe, stepUpTimeframe } from '../src/lib/marketStructureEngine';

const VALID_TIMEFRAMES = new Set<Timeframe>([
  '1m', '2m', '3m', '5m', '15m', '30m', '45m', '1h', '2h', '3h', '4h', '1d', '1w', '1M', '3M', '6M', '12M',
]);

const VALID_TOOLS = new Set<WorkspaceToolName>([
  'change_symbol',
  'change_timeframe',
  'apply_indicator',
  'remove_indicator',
  'create_drawing',
  'modify_drawing',
  'delete_drawing',
  'navigate_range',
  'inspect_chart_state',
  'run_backtest',
  'capture_screenshot',
]);

const TWO_POINT_DRAWING_TOOLS = new Set<string>([
  'trendline',
  'ray',
  'extended_line',
  'trend_angle',
  'info_line',
  'rectangle',
  'fib_retracement',
  'price_range',
  'date_range',
  'arrow',
  'long_position',
  'short_position',
]);

const INDICATOR_ALIASES: Array<[RegExp, ChartIndicatorType, string]> = [
  [/\b(asian\s+session\s+range|fxn\s+asian|fxn)\b/i, 'fxn_asian_session', 'FXN - Asian Session Range'],
  [/\b(luxalgo\s+sessions?|trading\s+sessions?\s+boxes?)\b/i, 'sessions_luxalgo', 'Sessions [LuxAlgo]'],
  [/\b(ict\s+killzones?|killzones?)\b/i, 'ict_killzones', 'ICT Killzones & Pivots'],
  [/\b(opening\s+range\s+breakout|\borb\b)\b/i, 'orb', 'Opening Range Breakout'],
  [/\b(squeeze\s+momentum)\b/i, 'squeeze_momentum', 'Squeeze Momentum [LazyBear]'],
  [/\b(supertrend)\b/i, 'supertrend', 'Supertrend'],
  [/\b(ichimoku)\b/i, 'ichimoku', 'Ichimoku Cloud'],
  [/\b(bollinger\s+bands?|\bbb\b)\b/i, 'bb', 'Bollinger Bands'],
  [/\b(vwap)\b/i, 'vwap', 'VWAP'],
  [/\b(macd)\b/i, 'macd', 'MACD'],
  [/\b(stochastic\s+rsi|stoch\s+rsi)\b/i, 'stoch_rsi', 'Stochastic RSI'],
  [/\b(stochastic)\b/i, 'stoch', 'Stochastic'],
  [/\b(rsi)\b/i, 'rsi', 'RSI'],
  [/\b(atr)\b/i, 'atr', 'ATR'],
  [/\b(ema)\b/i, 'ema', 'EMA'],
  [/\b(sma)\b/i, 'sma', 'SMA'],
  [/\b(adx)\b/i, 'adx', 'ADX / DMI'],
  [/\b(previous\s+day\s+high|pdh|pdl)\b/i, 'pdh_pdl', 'Previous Day High/Low'],
];

const auditLedger: WorkspaceCommandAuditEntry[] = [];
const MAX_AUDIT_ENTRIES = 500;

export function recordWorkspaceAuditEntry(entry: WorkspaceCommandAuditEntry): WorkspaceCommandAuditEntry {
  auditLedger.unshift(entry);
  if (auditLedger.length > MAX_AUDIT_ENTRIES) {
    auditLedger.length = MAX_AUDIT_ENTRIES;
  }
  return entry;
}

export function listWorkspaceAuditEntries(ownerId: string, limit = 50): WorkspaceCommandAuditEntry[] {
  return auditLedger
    .filter((e) => !ownerId || e.ownerId === ownerId)
    .slice(0, Math.max(1, Math.min(200, limit)));
}

export function clearWorkspaceAuditForTests(): void {
  auditLedger.length = 0;
}

export interface CommandValidationResult {
  valid: boolean;
  errors: string[];
}

function isValidAnchor(a: unknown): a is DrawingAnchor {
  if (!a || typeof a !== 'object') return false;
  const p = a as Record<string, unknown>;
  return (
    typeof p.time === 'number' &&
    Number.isFinite(p.time) &&
    p.time > 0 &&
    typeof p.price === 'number' &&
    Number.isFinite(p.price) &&
    p.price > 0
  );
}

/**
 * Deterministic schema & safety validator for every callable workspace tool command.
 * Rejects malformed coordinates, unknown tools, or invalid timeframes BEFORE execution.
 */
export function validateWorkspaceToolCommand(cmd: WorkspaceToolCommand): CommandValidationResult {
  const errors: string[] = [];
  if (!cmd || !VALID_TOOLS.has(cmd.tool)) {
    errors.push(`Unsupported workspace tool "${String(cmd?.tool)}".`);
    return { valid: false, errors };
  }
  const args = cmd.args || {};

  switch (cmd.tool) {
    case 'change_symbol': {
      const sym = String(args.symbol || '').trim();
      if (!sym || sym.length > 40) errors.push('change_symbol requires a valid non-empty symbol.');
      break;
    }
    case 'change_timeframe': {
      const tf = String(args.timeframe || '') as Timeframe;
      if (!VALID_TIMEFRAMES.has(tf)) {
        errors.push(`change_timeframe received unsupported timeframe "${tf}".`);
      }
      break;
    }
    case 'apply_indicator': {
      const indicatorType = String(args.indicatorType || '').trim();
      if (!indicatorType) errors.push('apply_indicator requires indicatorType.');
      break;
    }
    case 'remove_indicator': {
      if (!args.indicatorId && !args.indicatorType) {
        errors.push('remove_indicator requires indicatorId or indicatorType.');
      }
      break;
    }
    case 'create_drawing': {
      const drawTool = String(args.tool || '').trim();
      const points = Array.isArray(args.points) ? args.points : [];
      if (!drawTool) errors.push('create_drawing requires a drawing tool type.');
      if (points.length === 0) {
        errors.push('create_drawing requires at least 1 valid price/time anchor point.');
      } else if (!points.every(isValidAnchor)) {
        errors.push('create_drawing points must have finite positive time (epoch sec) and price.');
      } else if (TWO_POINT_DRAWING_TOOLS.has(drawTool) && points.length < 2) {
        errors.push(`create_drawing tool "${drawTool}" requires at least 2 anchor points.`);
      }
      break;
    }
    case 'modify_drawing': {
      const id = String(args.drawingId || '').trim();
      if (!id) errors.push('modify_drawing requires drawingId.');
      if (args.points !== undefined) {
        if (!Array.isArray(args.points) || args.points.length === 0 || !args.points.every(isValidAnchor)) {
          errors.push('modify_drawing points must be a non-empty array of valid anchors.');
        }
      }
      break;
    }
    case 'delete_drawing': {
      if (!String(args.drawingId || '').trim()) {
        errors.push('delete_drawing requires drawingId.');
      }
      break;
    }
    case 'navigate_range': {
      const hasFocus = typeof args.focusTimestamp === 'number' && Number.isFinite(args.focusTimestamp) && args.focusTimestamp > 0;
      const hasDates = typeof args.startDate === 'string' && args.startDate.trim().length >= 8;
      const hasDays = typeof args.daysBack === 'number' && Number.isFinite(args.daysBack) && args.daysBack > 0;
      if (!hasFocus && !hasDates && !hasDays && args.daysBack !== 'all') {
        errors.push('navigate_range requires focusTimestamp, startDate, or daysBack.');
      }
      break;
    }
    case 'inspect_chart_state':
    case 'run_backtest':
    case 'capture_screenshot':
      break;
  }

  return { valid: errors.length === 0, errors };
}

function makeCommand(
  tool: WorkspaceToolName,
  args: Record<string, unknown>,
  rationale: string,
  opts?: { requestedByAgent?: AgentRoleId; strategyId?: string; strategyVersion?: number },
): WorkspaceToolCommand {
  return {
    commandId: `wcmd-${randomUUID().slice(0, 10)}`,
    tool,
    args,
    requestedByAgent: opts?.requestedByAgent || 'master_orchestrator',
    strategyId: opts?.strategyId,
    strategyVersion: opts?.strategyVersion,
    rationale,
    createdAt: new Date().toISOString(),
  };
}

function detectExplicitTimeframe(message: string, currentTimeframe?: Timeframe): Timeframe | undefined {
  if (/\b(?:past|last|over)\s+\d+\s+months?\b/i.test(message)) {
    const cleaned = message.replace(/\b(?:past|last|over)\s+\d+\s+months?\b/gi, '');
    return detectExplicitTimeframe(cleaned, currentTimeframe);
  }
  const m = message.match(/\b(\d{1,2})\s*-?\s*(min(?:ute)?s?|hr?s?|hours?|days?|weeks?|m|h|d|w)\b/i);
  if (m) {
    const n = Number(m[1]);
    const unit = m[2].toLowerCase();
    if (unit.startsWith('min') || unit === 'm') {
      const map: Record<number, Timeframe> = { 1: '1m', 2: '2m', 3: '3m', 5: '5m', 15: '15m', 30: '30m', 45: '45m' };
      if (map[n]) return map[n];
    } else if (unit.startsWith('h')) {
      const map: Record<number, Timeframe> = { 1: '1h', 2: '2h', 3: '3h', 4: '4h' };
      if (map[n]) return map[n];
    } else if (unit.startsWith('d') && n === 1) {
      return '1d';
    } else if (unit.startsWith('w') && n === 1) {
      return '1w';
    }
  }
  if (/\b(fifteen[\s-]?min(?:ute)?s?)\b/i.test(message)) return '15m';
  if (/\b(five[\s-]?min(?:ute)?s?)\b/i.test(message)) return '5m';
  if (/\b(thirty[\s-]?min(?:ute)?s?)\b/i.test(message)) return '30m';
  if (/\b(one[\s-]?hour|hourly|h1)\b/i.test(message)) return '1h';
  if (/\b(four[\s-]?hour|h4)\b/i.test(message)) return '4h';
  if (/\b(daily|d1)\b/i.test(message)) return '1d';
  if (/\b(weekly|w1)\b/i.test(message)) return '1w';

  // Relative bidirectional timeframe navigation (step down / step up)
  if (currentTimeframe) {
    if (/\b(step\s+down|drop\s+down|go\s+down|lower\s+time\s?frame|ltf|zoom\s+in\s+time\s?frame|refine\s+entry)\b/i.test(message)) {
      return stepDownTimeframe(currentTimeframe, 1);
    }
    if (/\b(step\s+up|go\s+up|higher\s+time\s?frame|htf|zoom\s+out\s+time\s?frame)\b/i.test(message)) {
      return stepUpTimeframe(currentTimeframe, 1);
    }
  }
  return undefined;
}

/**
 * Autonomous Workspace Control Planner (Section 26):
 * Translates natural-language workspace instructions into an ordered sequence of
 * schema-validated callable tool commands (symbol, timeframe, indicators, drawings,
 * historical navigation, visual screenshot verification).
 */
export function planWorkspaceToolCommands(params: {
  message: string;
  currentSymbol: string;
  currentTimeframe: Timeframe;
  latestBarTime?: number;
  activeStrategy?: TradingStrategy | null;
  catalogSymbols?: TradingViewSymbolMeta[];
}): {
  commands: WorkspaceToolCommand[];
  requestVisualVerification: boolean;
} {
  const msg = (params.message || '').trim();
  const lower = msg.toLowerCase();
  const commands: WorkspaceToolCommand[] = [];
  const meta = {
    strategyId: params.activeStrategy?.id,
    strategyVersion: params.activeStrategy?.strategyVersion,
  };

  // 1. Symbol change
  const matchedSymbol = matchSymbolInNaturalLanguage(msg, params.catalogSymbols);
  if (matchedSymbol && matchedSymbol !== params.currentSymbol) {
    commands.push(
      makeCommand(
        'change_symbol',
        { symbol: matchedSymbol },
        `Switch workspace chart instrument to ${matchedSymbol}.`,
        meta,
      ),
    );
  }

  // 2. Timeframe change (supports explicit TFs, spelled-out TFs, and relative Up/Down stepping)
  const matchedTf = detectExplicitTimeframe(msg, params.currentTimeframe);
  if (matchedTf && matchedTf !== params.currentTimeframe) {
    commands.push(
      makeCommand(
        'change_timeframe',
        { timeframe: matchedTf },
        `Switch chart timeframe to ${matchedTf.toUpperCase()}.`,
        meta,
      ),
    );
  }

  // 3. Apply or remove indicators
  const wantsAddInd = /\b(add|apply|plot|enable|show|put|attach)\b/i.test(lower);
  const wantsRemoveInd = /\b(remove|hide|delete|clear|turn\s+off|disable)\b/i.test(lower);
  for (const [re, indicatorType, label] of INDICATOR_ALIASES) {
    if (!re.test(msg)) continue;
    if (wantsRemoveInd && !wantsAddInd) {
      commands.push(
        makeCommand(
          'remove_indicator',
          { indicatorType, label },
          `Remove ${label} indicator from chart.`,
          meta,
        ),
      );
    } else if (wantsAddInd) {
      const periodMatch = msg.match(new RegExp(`(?:${indicatorType}|${label.split(' ')[0]})\\s*\\(?(\\d{1,3})\\)?`, 'i'));
      const period = periodMatch ? Number(periodMatch[1]) : undefined;
      commands.push(
        makeCommand(
          'apply_indicator',
          {
            indicatorType,
            label,
            ...(period && period >= 2 && period <= 500 ? { params: { period } } : {}),
          },
          `Apply ${label}${period ? ` (${period})` : ''} indicator onto chart.`,
          meta,
        ),
      );
    }
  }

  // 4. Create horizontal level / zone drawing from explicit price coordinates
  const hLineMatch = msg.match(
    /\b(?:draw|mark|plot|place|add)\s+(?:a\s+)?(?:horizontal\s+line|hline|level|support|resistance|liquidity\s+line)\s+(?:at|@)\s*\$?(\d+(?:\.\d+)?)/i,
  );
  if (hLineMatch?.[1]) {
    const price = Number(hLineMatch[1]);
    if (Number.isFinite(price) && price > 0) {
      const anchorTime = params.latestBarTime || Math.floor(Date.now() / 1000);
      const labelMatch = msg.match(/\blabeled?\s+["']([^"']{1,40})["']/i);
      commands.push(
        makeCommand(
          'create_drawing',
          {
            tool: 'horizontal_line' as DrawingToolType,
            points: [{ time: anchorTime, price }],
            text: labelMatch?.[1] || `Level ${price}`,
            color: /\bsupport|demand|bull/i.test(lower)
              ? '#089981'
              : /\bresistance|supply|bear/i.test(lower)
                ? '#F23645'
                : '#2962FF',
          },
          `Draw horizontal analytical level at ${price}.`,
          meta,
        ),
      );
    }
  }

  // 5. Create rectangular price zone when both low & high prices are explicitly stated
  const zoneMatch = msg.match(
    /\b(?:draw|mark|plot)\s+(?:a\s+)?(demand|supply|fvg|order\s*block)?\s*zone\s+(?:from|between)\s*\$?(\d+(?:\.\d+)?)\s*(?:to|and|-)\s*\$?(\d+(?:\.\d+)?)/i,
  );
  if (zoneMatch?.[2] && zoneMatch?.[3]) {
    const p1 = Number(zoneMatch[2]);
    const p2 = Number(zoneMatch[3]);
    if (Number.isFinite(p1) && Number.isFinite(p2) && p1 > 0 && p2 > 0 && p1 !== p2) {
      const endSec = params.latestBarTime || Math.floor(Date.now() / 1000);
      const startSec = endSec - 3600 * 12;
      const zoneKind = (zoneMatch[1] || 'zone').toLowerCase();
      commands.push(
        makeCommand(
          'create_drawing',
          {
            tool: 'rectangle' as DrawingToolType,
            points: [
              { time: startSec, price: Math.max(p1, p2) },
              { time: endSec, price: Math.min(p1, p2) },
            ],
            text: `${zoneKind.toUpperCase()} (${Math.min(p1, p2)}-${Math.max(p1, p2)})`,
            color: /supply|bear/.test(zoneKind) ? '#F23645' : '#089981',
          },
          `Draw ${zoneKind} zone rectangle between ${Math.min(p1, p2)} and ${Math.max(p1, p2)}.`,
          meta,
        ),
      );
    }
  }

  // 6. Visual observation / screenshot verification request
  const requestVisualVerification =
    /\b(verify\s+(?:the\s+)?(?:chart|indicator|overlay|drawings?|visuals?)|inspect\s+(?:the\s+)?(?:rendered\s+)?chart|take\s+(?:a\s+)?screenshot|check\s+(?:the\s+)?chart\s+visually|visual\s+verification)\b/i.test(
      lower,
    );
  if (requestVisualVerification) {
    commands.push(
      makeCommand(
        'capture_screenshot',
        { verifyAgainstStrategy: Boolean(params.activeStrategy) },
        'Capture actual rendered chart screenshot and inspect analytical overlays.',
        meta,
      ),
    );
  }

  return { commands, requestVisualVerification };
}

/**
 * Post-Action Verification Engine (Section 26):
 * Distinguishes requesting a workspace operation from confirming it actually succeeded
 * against the observed chart state snapshot, and logs an immutable audit entry.
 */
export function verifyWorkspaceCommandExecution(params: {
  ownerId: string;
  command: WorkspaceToolCommand;
  observedState: WorkspaceChartStateSnapshot;
  returnedObjectId?: string;
  executionError?: string;
}): WorkspaceCommandAuditEntry {
  const checkedAt = new Date().toISOString();
  const validation = validateWorkspaceToolCommand(params.command);

  if (!validation.valid) {
    const entry: WorkspaceCommandAuditEntry = {
      id: `waud-${randomUUID().slice(0, 12)}`,
      ownerId: params.ownerId,
      commandId: params.command.commandId,
      tool: params.command.tool,
      args: params.command.args,
      status: 'REJECTED',
      verification: {
        verified: false,
        checkedAt,
        observedState: { symbol: params.observedState.symbol, timeframe: params.observedState.timeframe },
        discrepancy: validation.errors.join(' '),
      },
      error: validation.errors.join(' '),
      strategyId: params.command.strategyId,
      strategyVersion: params.command.strategyVersion,
      createdAt: checkedAt,
    };
    return recordWorkspaceAuditEntry(entry);
  }

  if (params.executionError) {
    const entry: WorkspaceCommandAuditEntry = {
      id: `waud-${randomUUID().slice(0, 12)}`,
      ownerId: params.ownerId,
      commandId: params.command.commandId,
      tool: params.command.tool,
      args: params.command.args,
      status: 'FAILED',
      returnedObjectId: params.returnedObjectId,
      verification: {
        verified: false,
        checkedAt,
        observedState: { symbol: params.observedState.symbol, timeframe: params.observedState.timeframe },
        discrepancy: params.executionError,
      },
      error: params.executionError,
      strategyId: params.command.strategyId,
      strategyVersion: params.command.strategyVersion,
      createdAt: checkedAt,
    };
    return recordWorkspaceAuditEntry(entry);
  }

  const args = params.command.args;
  const obs = params.observedState;
  let verification: WorkspaceToolVerification = {
    verified: true,
    checkedAt,
    observedState: {
      symbol: obs.symbol,
      timeframe: obs.timeframe,
      barCount: obs.barCount,
    },
  };

  switch (params.command.tool) {
    case 'change_symbol': {
      const expected = String(args.symbol || '').trim();
      const matched = obs.symbol.toUpperCase() === expected.toUpperCase() && obs.barCount > 0;
      verification = {
        verified: matched,
        checkedAt,
        observedState: { symbol: obs.symbol, barCount: obs.barCount },
        discrepancy: matched
          ? undefined
          : `Expected symbol "${expected}" with loaded bars, observed "${obs.symbol}" (${obs.barCount} bars).`,
      };
      break;
    }
    case 'change_timeframe': {
      const expected = String(args.timeframe || '');
      const matched = obs.timeframe === expected && obs.barCount > 0;
      verification = {
        verified: matched,
        checkedAt,
        observedState: { timeframe: obs.timeframe, barCount: obs.barCount },
        discrepancy: matched
          ? undefined
          : `Expected timeframe "${expected}" with loaded bars, observed "${obs.timeframe}" (${obs.barCount} bars).`,
      };
      break;
    }
    case 'apply_indicator': {
      const expectedType = String(args.indicatorType || '');
      const present =
        obs.activeIndicatorTypes.includes(expectedType) ||
        Boolean(params.returnedObjectId && obs.activeIndicatorIds.includes(params.returnedObjectId));
      verification = {
        verified: present,
        checkedAt,
        observedState: {
          activeIndicatorTypes: obs.activeIndicatorTypes,
          returnedObjectId: params.returnedObjectId,
        },
        discrepancy: present ? undefined : `Indicator "${expectedType}" was not found in active chart indicators.`,
      };
      break;
    }
    case 'remove_indicator': {
      const targetId = String(args.indicatorId || '');
      const targetType = String(args.indicatorType || '');
      const removed = targetId
        ? !obs.activeIndicatorIds.includes(targetId)
        : !obs.activeIndicatorTypes.includes(targetType);
      verification = {
        verified: removed,
        checkedAt,
        observedState: { activeIndicatorIds: obs.activeIndicatorIds, activeIndicatorTypes: obs.activeIndicatorTypes },
        discrepancy: removed ? undefined : `Indicator "${targetId || targetType}" still present on chart.`,
      };
      break;
    }
    case 'create_drawing': {
      const expectedPoints = Array.isArray(args.points) ? (args.points as DrawingAnchor[]) : [];
      const found = params.returnedObjectId
        ? obs.drawings.find((d) => d.id === params.returnedObjectId)
        : undefined;
      const coordsMatch =
        Boolean(found) &&
        found!.points.length >= expectedPoints.length &&
        expectedPoints.every((ep, idx) => {
          const ap = found!.points[idx];
          if (!ap) return false;
          const priceTol = Math.max(1e-6, Math.abs(ep.price) * 0.0005);
          return Math.abs(ap.price - ep.price) <= priceTol && Math.abs(ap.time - ep.time) <= 86400 * 2;
        });
      verification = {
        verified: Boolean(found && coordsMatch),
        checkedAt,
        observedState: {
          drawingId: params.returnedObjectId || null,
          foundOnChart: Boolean(found),
          observedPoints: found?.points || [],
        },
        discrepancy: !found
          ? `Created drawing ID "${params.returnedObjectId || 'missing'}" was not found on the chart.`
          : !coordsMatch
            ? `Drawing "${found.id}" exists but its price/time coordinates do not match requested anchors.`
            : undefined,
      };
      break;
    }
    case 'modify_drawing': {
      const id = String(args.drawingId || '');
      const found = obs.drawings.find((d) => d.id === id);
      const textOk = args.text === undefined || found?.text === String(args.text);
      const colorOk = args.color === undefined || found?.color === String(args.color);
      const ok = Boolean(found && textOk && colorOk);
      verification = {
        verified: ok,
        checkedAt,
        observedState: { drawingId: id, found: Boolean(found), text: found?.text, color: found?.color },
        discrepancy: ok ? undefined : `Drawing "${id}" modification could not be verified on chart.`,
      };
      break;
    }
    case 'delete_drawing': {
      const id = String(args.drawingId || '');
      const gone = !obs.drawings.some((d) => d.id === id);
      verification = {
        verified: gone,
        checkedAt,
        observedState: { drawingId: id, stillPresent: !gone },
        discrepancy: gone ? undefined : `Drawing "${id}" still exists on chart after deletion.`,
      };
      break;
    }
    case 'navigate_range': {
      const hasRange = Boolean(obs.visibleRange && obs.visibleRange.toTime > obs.visibleRange.fromTime);
      verification = {
        verified: hasRange || obs.barCount > 0,
        checkedAt,
        observedState: { visibleRange: obs.visibleRange || null, barCount: obs.barCount },
        discrepancy: hasRange || obs.barCount > 0 ? undefined : 'Chart visible range unavailable after navigation.',
      };
      break;
    }
    case 'inspect_chart_state':
    case 'run_backtest':
    case 'capture_screenshot': {
      verification = {
        verified: obs.barCount > 0,
        checkedAt,
        observedState: { symbol: obs.symbol, timeframe: obs.timeframe, barCount: obs.barCount },
        discrepancy: obs.barCount > 0 ? undefined : 'Chart has no loaded market bars to inspect.',
      };
      break;
    }
  }

  const entry: WorkspaceCommandAuditEntry = {
    id: `waud-${randomUUID().slice(0, 12)}`,
    ownerId: params.ownerId,
    commandId: params.command.commandId,
    tool: params.command.tool,
    args: params.command.args,
    status: verification.verified ? 'EXECUTED_VERIFIED' : 'EXECUTED_UNVERIFIED',
    returnedObjectId: params.returnedObjectId,
    verification,
    strategyId: params.command.strategyId,
    strategyVersion: params.command.strategyVersion,
    createdAt: checkedAt,
  };
  return recordWorkspaceAuditEntry(entry);
}
