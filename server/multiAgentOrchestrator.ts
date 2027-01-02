import type {
  AgentStageNumber,
  AgentTraceStep,
  BacktestResult,
  ChartControlAction,
  CognitiveMemoryContext,
  CognitiveRoutingPlan,
  ControlledCorrectionProposal,
  ExecutionAssumptions,
  KnowledgeDocument,
  MarketAnalysisReport,
  OHLCVBar,
  SessionStatusSnapshot,
  Timeframe,
  TradeRationale,
  TradeRecord,
  TraderBehaviorReport,
  TraderMethodologyProfile,
  TraderProfile,
  TradingSettings,
  TradingStrategy,
  WorkflowIntentTier,
  WorkflowRun,
} from '../src/types/trading';
import { assembleCognitiveMemory } from './cognitiveMemory';
import { diagnoseAndProposeCorrection } from './controlledLearning';
import { routeCognitiveIntent } from './intentRouter';
import { TRADINGVIEW_SYMBOLS, findSymbolMeta } from './marketData';
import { operationalizeStrategyForAiAgent } from '../src/lib/aiTradingAgent';
import {
  classifyRequestIntent,
  invocationsToAgentTrace,
  sanitizePlainText,
  type AgentModelAdapter,
} from './phase2cAgents';
import {
  executeSequentialWorkflowPipeline,
  runSimpleConversationalTurn,
  runTraderMethodologyQaTurn,
  type AiContextIsolationBundle,
} from './workflowManager';

export function sanitizeAiPlainText(input: string): string {
  return sanitizePlainText(input);
}

export interface OrchestratedChatInput {
  ownerId?: string;
  idempotencyKey?: string;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string; strategyId?: string; strategyName?: string }>;
  symbol: string;
  timeframe: Timeframe;
  marketAnalysis: MarketAnalysisReport;
  bars?: OHLCVBar[];
  activeStrategy: TradingStrategy | null;
  strategies?: TradingStrategy[];
  traders?: TraderMethodologyProfile[];
  knowledgeDocs?: KnowledgeDocument[];
  settings: TradingSettings;
  sessionStatus: SessionStatusSnapshot;
  tradesTodayCount: number;
  openTradesCount: number;
  behaviorReport: TraderBehaviorReport;
  latestBacktest: BacktestResult | null;
  backtestHistory?: BacktestResult[];
  activePaperSessions?: Array<{
    sessionId: string;
    strategyId: string;
    strategyName: string;
    symbol: string;
    timeframe: string;
    status: string;
    realizedPnl?: number;
    tradesExecuted?: number;
  }>;
  executedBacktest?: BacktestResult | null;
  traderProfile?: Partial<TraderProfile> | null;
  autonomousRequested?: boolean;
  autonomousSignal?: {
    side: 'LONG' | 'SHORT';
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    reason: string;
    riskReward: number;
  } | null;
  revisionFromStage?: AgentStageNumber;
  previousWorkflowRun?: WorkflowRun;
  forceFullPipeline?: boolean;
  assumptions?: Partial<ExecutionAssumptions>;
  onProgress?: (step: string, workflowRun?: WorkflowRun) => void;
  adapter?: AgentModelAdapter;
}

export interface OrchestratedChatOutput {
  reply: string;
  intentTier: WorkflowIntentTier;
  cognitivePlan?: CognitiveRoutingPlan;
  memoryContext?: CognitiveMemoryContext;
  correctionProposal?: ControlledCorrectionProposal;
  workflowRun: WorkflowRun;
  agentTrace: AgentTraceStep[];
  chartAction?: ChartControlAction;
  backtestResult?: BacktestResult;
  pineCode?: string;
  tradeTicket?: {
    executed: boolean;
    blockedReason?: string;
    proposedTrade?: Omit<TradeRecord, 'id' | 'ownerId' | 'executedAt' | 'closedAt'>;
  };
}

function buildBaselineStrategy(symbol: string, tf: Timeframe): TradingStrategy {
  return {
    id: `baseline-price-action-${symbol.replace(/[^A-Za-z0-9]/g, '')}`,
    ownerId: 'system',
    docId: 'doc-baseline-pa',
    traderId: 'trd-baseline-pa',
    traderName: 'Price Action Baseline',
    name: 'Pure Price Action Baseline (BoS & Liquidity Sweep)',
    sourceLabel: 'Built-in Price Action',
    methodology: 'Pure Price Action & Market Structure',
    timeframe: tf,
    preferredSymbols: [symbol],
    preferredSessions: ['london', 'new_york'],
    engineType: 'price_action',
    params: {
      fastPeriod: 12,
      slowPeriod: 24,
      rsiPeriod: 14,
      rsiOverbought: 70,
      rsiOversold: 30,
      stopLossAtrMult: 1.5,
      takeProfitRr: 2.0,
      riskPerTradePct: 1.0,
    },
    entryRules: [
      'Identify swing liquidity sweep + rejection wick or displacement Break of Structure (BoS).',
    ],
    exitRules: ['Structural ATR stop-loss and 1:2 R:R take-profit target.'],
    description: 'Clean pure price action baseline used when no custom strategy document is loaded yet.',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function evaluateAutonomousTradeTicket(input: OrchestratedChatInput): {
  tradeTicket: OrchestratedChatOutput['tradeTicket'];
  traceStep: AgentTraceStep;
  statusNote: string;
} {
  const autoSignal = input.autonomousSignal || null;
  const targetMeta = findSymbolMeta(input.symbol);
  const side: 'LONG' | 'SHORT' = autoSignal?.side === 'SHORT' ? 'SHORT' : 'LONG';
  const entryPrice = autoSignal?.entryPrice || input.marketAnalysis.currentPrice;
  const atr = Math.max(input.marketAnalysis.atr14, entryPrice * 0.004);
  const slMult = input.activeStrategy?.params.stopLossAtrMult ?? 1.5;
  const rr =
    input.activeStrategy?.params.takeProfitRr ??
    input.traderProfile?.targetRr ??
    2.0;
  const decimals = Math.max(
    0,
    Math.min(6, Math.round(Math.log10(Math.max(1, targetMeta.pricescale)))),
  );

  let stopLoss = Number(autoSignal?.stopLoss ?? 0);
  let takeProfit = Number(autoSignal?.takeProfit ?? 0);
  if (side === 'LONG') {
    if (!(stopLoss > 0 && stopLoss < entryPrice)) {
      stopLoss = Number((entryPrice - atr * slMult).toFixed(decimals));
    }
    if (!(takeProfit > entryPrice)) {
      takeProfit = Number((entryPrice + (entryPrice - stopLoss) * rr).toFixed(decimals));
    }
  } else {
    if (!(stopLoss > entryPrice)) {
      stopLoss = Number((entryPrice + atr * slMult).toFixed(decimals));
    }
    if (!(takeProfit > 0 && takeProfit < entryPrice)) {
      takeProfit = Number((entryPrice - (stopLoss - entryPrice) * rr).toFixed(decimals));
    }
  }

  const accountCapital = Math.max(10, Number(input.traderProfile?.fictionalCapital || 10000));
  const riskDollars = accountCapital * (input.settings.riskPerTradePct / 100);
  const stopDist = Math.max(1e-6, Math.abs(entryPrice - stopLoss));
  const quantity = Number((riskDollars / stopDist).toFixed(targetMeta.market === 'forex' ? 0 : 4));

  const blocks: string[] = [];
  if (input.activeStrategy?.executionRestricted) {
    const op = operationalizeStrategyForAiAgent(input.activeStrategy, input.timeframe);
    if (!op.ok) {
      blocks.push(
        op.profile.cannotOperationalizeReason ||
          `Active strategy "${input.activeStrategy.name}" is execution-restricted due to incomplete source evidence or unresolved rules.`,
      );
    }
  }
  if (!input.settings.allowedMarkets.includes(targetMeta.market)) {
    blocks.push(`Market "${targetMeta.market}" is disabled in Trading Settings.`);
  }
  if (
    input.settings.allowedSymbols.length > 0 &&
    !input.settings.allowedSymbols.includes(targetMeta.symbol)
  ) {
    blocks.push(`${targetMeta.symbol} is not in your permitted instruments list.`);
  }
  if (input.tradesTodayCount >= input.settings.maxTradesPerDay) {
    blocks.push(
      `Daily limit reached (${input.tradesTodayCount}/${input.settings.maxTradesPerDay} trades in ${input.sessionStatus.timezone}).`,
    );
  }
  if (input.settings.enforceSessionSchedule && !input.sessionStatus.isWithinUserSchedule) {
    blocks.push(
      `Current time (${input.sessionStatus.localTimeFormatted}) is outside your selected sessions (${input.settings.activeSessions.join(', ')}).`,
    );
  }
  if (!autoSignal) {
    blocks.push(
      `No qualifying live ${input.activeStrategy?.name ?? 'Price Action'} setup detected on the latest bar yet.`,
    );
  }

  if (blocks.length > 0) {
    const blockedReason = blocks.join(' ');
    return {
      tradeTicket: { executed: false, blockedReason },
      traceStep: {
        agent: 'execution_agent',
        agentLabel: 'Risk & Execution Guardrail',
        status: 'blocked',
        finding: sanitizePlainText(`Withheld execution: ${blockedReason}`),
        confidence: 'high',
        deterministicVerified: true,
      },
      statusNote: `Execution blocked by Risk Manager guardrails: ${blockedReason}`,
    };
  }

  const rationale: TradeRationale = {
    whyConsidered: (
      autoSignal?.reason ||
      `${side} setup aligned with ${input.activeStrategy?.name ?? '2-month market structure'}.`
    ).slice(0, 1100),
    marketConditions: `RSI(14)=${input.marketAnalysis.rsi14}, ATR=${input.marketAnalysis.atr14} (${input.marketAnalysis.atrPct}%), active session=${input.sessionStatus.currentPrimarySession}.`.slice(
      0,
      1100,
    ),
    prevailingTrend: `${input.marketAnalysis.trend} (${input.marketAnalysis.trendStrength}, 2M change ${input.marketAnalysis.periodChangePct}%).`.slice(
      0,
      580,
    ),
    entryReasoning: `Autonomous entry at ${entryPrice} targeting ${takeProfit} with stop loss at ${stopLoss}.`.slice(
      0,
      1100,
    ),
  };

  return {
    tradeTicket: {
      executed: true,
      proposedTrade: {
        symbol: targetMeta.symbol,
        market: targetMeta.market,
        side,
        entryPrice,
        exitPrice: 0,
        quantity,
        stopLoss,
        takeProfit,
        status: 'OPEN',
        pnl: 0,
        pnlPct: 0,
        session: input.sessionStatus.currentPrimarySession,
        strategyId: input.activeStrategy?.id ?? '',
        strategyName: input.activeStrategy?.name ?? 'Price Action Strategy',
        rationale,
        tradeDate: input.sessionStatus.tradeDateLocal,
      },
    },
    traceStep: {
      agent: 'execution_agent',
      agentLabel: 'Risk & Execution Guardrail',
      status: 'completed',
      finding: `Executed ${side} ${targetMeta.symbol} at ${entryPrice} (SL ${stopLoss}, TP ${takeProfit}, Qty ${quantity}).`,
      confidence: 'high',
      deterministicVerified: true,
    },
    statusNote: `Executed ${side} ${targetMeta.symbol} at ${entryPrice} with SL ${stopLoss} and TP ${takeProfit} (Qty ${quantity}).`,
  };
}

/**
 * Genuine Phase 2C Master Orchestrator Router:
 * - Tier A (SIMPLE_CONVERSATIONAL): single lightweight Gemini call (zero 8-agent / backtest overhead)
 * - Tier B (TRADER_METHODOLOGY_QA): isolated per-trader methodology/glossary Q&A (zero cross-trader leaks)
 * - Tier C (FULL_STRATEGY_PIPELINE / TARGETED_REVISION): true sequential 8-agent verification workflow
 */
export async function runOrchestratedChatTurn(
  input: OrchestratedChatInput,
): Promise<OrchestratedChatOutput> {
  const cognitivePlan = routeCognitiveIntent({
    message: input.message,
    activeStrategy: input.activeStrategy,
    strategies: input.strategies,
    traders: input.traders,
    currentSymbol: input.symbol,
    currentTimeframe: input.timeframe,
    revisionFromStage: input.revisionFromStage,
    forceFullPipeline: input.forceFullPipeline,
    catalogSymbols: TRADINGVIEW_SYMBOLS,
  });

  const resolvedStrategyForTurn =
    (cognitivePlan.targetStrategyId && input.strategies?.find((s) => s.id === cognitivePlan.targetStrategyId)) ||
    input.activeStrategy;

  // Build strict, isolated context bundle separating active strategy, other library strategies,
  // strategy-scoped historical backtests, other historical backtests, and live paper sessions.
  const allHistoryRuns: BacktestResult[] = [];
  const seenBtIds = new Set<string>();
  for (const run of [
    ...(input.executedBacktest ? [input.executedBacktest] : []),
    ...(Array.isArray(input.backtestHistory) ? input.backtestHistory : []),
    ...(input.latestBacktest ? [input.latestBacktest] : []),
  ]) {
    if (run && run.id && !seenBtIds.has(run.id)) {
      seenBtIds.add(run.id);
      allHistoryRuns.push(run);
    }
  }
  const activeStratId = resolvedStrategyForTurn?.id || '';
  const activeSpec = resolvedStrategyForTurn?.compilerSpec;
  const aiContextBundle: AiContextIsolationBundle = {
    activeStrategyContext: resolvedStrategyForTurn
      ? {
          id: resolvedStrategyForTurn.id,
          name: resolvedStrategyForTurn.name,
          version: resolvedStrategyForTurn.strategyVersion ?? 1,
          approvalStatus: resolvedStrategyForTurn.approvalStatus || 'DRAFT_PENDING_APPROVAL',
          methodology: resolvedStrategyForTurn.methodology,
          timeframe: resolvedStrategyForTurn.savedChartConfig?.timeframe || resolvedStrategyForTurn.timeframe,
          preferredSymbols: resolvedStrategyForTurn.preferredSymbols || [],
          preferredSessions: resolvedStrategyForTurn.preferredSessions || [],
          engineType: resolvedStrategyForTurn.engineType,
          riskRewardRatio: activeSpec?.risk_reward_ratio,
          entryRules: resolvedStrategyForTurn.entryRules || [],
          exitRules: resolvedStrategyForTurn.exitRules || [],
          explicitEntryRules: (activeSpec?.explicit_entry_rules || []).slice(0, 10).map((r) => ({
            description: r.description,
            source_citation: r.source_citation,
          })),
          explicitExitRules: (activeSpec?.explicit_exit_rules || []).slice(0, 8).map((r) => ({
            description: r.description,
            source_citation: r.source_citation,
          })),
          riskManagementRules: (activeSpec?.risk_management_rules || []).slice(0, 8).map((r) => ({
            description: r.description,
            source_citation: r.source_citation,
          })),
          avoidConditions: (activeSpec?.avoid_conditions || []).slice(0, 8).map((r) => ({
            description: r.description,
            source_citation: r.source_citation,
          })),
          preEntryChecklist: (activeSpec?.pre_entry_checklist || []).slice(0, 10),
          operationalDefinitions: (activeSpec?.operational_definitions || []).slice(0, 10).map((d) => ({
            concept: d.concept || d.term,
            operational_definition: d.operational_definition,
            required_sequence_step: d.required_sequence_step,
          })),
          unresolvedGaps: (
            activeSpec?.implementation_spec?.unresolved_gaps ||
            activeSpec?.unspecified_rules ||
            []
          ).slice(0, 8),
        }
      : null,
    otherLibraryStrategies: (input.strategies || [])
      .filter((s) => s.id !== activeStratId)
      .slice(0, 12)
      .map((s) => ({
        id: s.id,
        name: s.name,
        methodology: s.methodology,
        timeframe: s.savedChartConfig?.timeframe || s.timeframe,
        approvalStatus: s.approvalStatus || 'DRAFT_PENDING_APPROVAL',
      })),
    activeStrategyBacktests: activeStratId
      ? allHistoryRuns
          .filter((bt) => bt.strategyId === activeStratId)
          .slice(0, 5)
          .map((bt) => ({
            id: bt.id,
            strategyVersion: bt.strategyVersion,
            symbol: bt.symbol,
            timeframe: bt.timeframe,
            totalTrades: bt.totalTrades,
            winRate: bt.winRate,
            profitFactor: bt.profitFactor,
            totalReturnPct: bt.totalReturnPct,
            verdict: bt.verdict,
            createdAt: bt.createdAt,
          }))
      : [],
    otherHistoricalBacktests: allHistoryRuns
      .filter((bt) => !activeStratId || bt.strategyId !== activeStratId)
      .slice(0, 5)
      .map((bt) => ({
        id: bt.id,
        strategyName: bt.strategyName,
        strategyVersion: bt.strategyVersion,
        symbol: bt.symbol,
        timeframe: bt.timeframe,
        totalTrades: bt.totalTrades,
        winRate: bt.winRate,
        totalReturnPct: bt.totalReturnPct,
        verdict: bt.verdict,
      })),
    activePaperTradingSessions: (input.activePaperSessions || []).slice(0, 8),
  };

  const memoryContext = assembleCognitiveMemory({
    query: input.message,
    targetTraderId: cognitivePlan.targetTraderId,
    targetTraderName: cognitivePlan.targetTraderName,
    activeStrategy: resolvedStrategyForTurn,
    traders: input.traders,
    strategies: input.strategies,
    knowledgeDocs: input.knowledgeDocs,
    symbol: input.symbol,
    timeframe: input.timeframe,
    marketAnalysis: input.marketAnalysis,
    latestBacktest:
      (input.executedBacktest && (!activeStratId || input.executedBacktest.strategyId === activeStratId)
        ? input.executedBacktest
        : null) ||
      (activeStratId && input.latestBacktest?.strategyId === activeStratId ? input.latestBacktest : null),
  });

  const intent = classifyRequestIntent({
    message: input.message,
    hasActiveStrategy: Boolean(resolvedStrategyForTurn),
    revisionFromStage:
      input.revisionFromStage ||
      (cognitivePlan.taskKind === 'METHODOLOGICAL_CORRECTION' ? cognitivePlan.targetStartStage : undefined),
    forceFullPipeline: input.forceFullPipeline,
  });

  // Focused clarification gate (Section 4): ask ONLY when essential information is genuinely missing
  if (
    cognitivePlan.missingInformation.length > 0 &&
    cognitivePlan.clarificationPrompt &&
    !input.executedBacktest &&
    !input.autonomousRequested
  ) {
    const clarifyReply = sanitizePlainText(cognitivePlan.clarificationPrompt);
    const nowIso = new Date().toISOString();
    const clarifyRun: WorkflowRun = {
      id: input.idempotencyKey || `wf-clarify-${Date.now()}`,
      ownerId: input.ownerId || 'guest',
      idempotencyKey: input.idempotencyKey || `wf-clarify-${Date.now()}`,
      intentTier: 'SIMPLE_CONVERSATIONAL',
      intentReason: cognitivePlan.reason,
      status: 'BLOCKED',
      currentStage: '00',
      targetStartStage: '00',
      completedStages: [],
      symbol: input.symbol,
      timeframe: input.timeframe,
      cancelRequested: false,
      artifactFingerprints: {},
      totalDurationMs: 0,
      totalTokens: { promptTokens: 0, outputTokens: 0, thoughtTokens: 0, totalTokens: 0, estimated: false },
      agentInvocations: [],
      finalReply: clarifyReply,
      failureReason: `Missing required information: ${cognitivePlan.missingInformation.join(', ')}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    return {
      reply: clarifyReply,
      intentTier: 'SIMPLE_CONVERSATIONAL',
      cognitivePlan,
      memoryContext,
      workflowRun: clarifyRun,
      agentTrace: [
        {
          agent: 'master_orchestrator',
          agentLabel: 'Intent & Cognitive Routing Agent',
          status: 'blocked',
          finding: clarifyReply,
          confidence: 'high',
          deterministicVerified: true,
        },
      ],
    };
  }

  const activeMeta = findSymbolMeta(input.symbol);
  const activeMarketStatus = input.sessionStatus.marketHours?.[activeMeta.market];
  const detectedLoc = input.traderProfile?.detectedLocation;
  const locationSummary = detectedLoc
    ? `${[detectedLoc.city, detectedLoc.region, detectedLoc.country].filter(Boolean).join(', ') || detectedLoc.timezone}`
    : `${input.settings?.region || 'America/New_York'} (${input.sessionStatus.timezone})`;

  // Tier A: Simple Conversational / Workspace Control / Lightweight Market Analysis Route
  if (
    intent.tier === 'SIMPLE_CONVERSATIONAL' &&
    cognitivePlan.taskKind !== 'METHODOLOGICAL_CORRECTION' &&
    !input.autonomousRequested &&
    !input.executedBacktest
  ) {
    input.onProgress?.(
      cognitivePlan.taskKind === 'WORKSPACE_CONTROL'
        ? 'Applying requested chart navigation...'
        : 'Routing to fast conversational assistant...',
    );
    const run = await runSimpleConversationalTurn({
      ownerId: input.ownerId,
      idempotencyKey: input.idempotencyKey,
      message: input.message,
      history: input.history,
      symbol: input.symbol,
      timeframe: input.timeframe,
      marketSummary: `${input.marketAnalysis.symbol} ${input.marketAnalysis.timeframe.toUpperCase()} price=${input.marketAnalysis.currentPrice}, trend=${input.marketAnalysis.trend} (${input.marketAnalysis.trendStrength}), 2M_change=${input.marketAnalysis.periodChangePct}%, RSI(14)=${input.marketAnalysis.rsi14}, ATR(14)=${input.marketAnalysis.atr14} (${input.marketAnalysis.atrPct}%), range=${input.marketAnalysis.periodLow}-${input.marketAnalysis.periodHigh}, support=${input.marketAnalysis.supportLevels.slice(0, 2).join('/')}, resistance=${input.marketAnalysis.resistanceLevels.slice(0, 2).join('/')} | Memory: ${memoryContext.summary}`,
      activeStrategy: resolvedStrategyForTurn,
      contextBundle: aiContextBundle,
      traderProfile: input.traderProfile,
      sessionSummary: `Location: ${locationSummary}, Local time: ${input.sessionStatus.localTimeFormatted}, ${activeMeta.market.toUpperCase()} market state: ${activeMarketStatus?.state || 'Unknown'} (${activeMarketStatus?.reason || ''})`,
      adapter: input.adapter,
    });

    return {
      reply: sanitizePlainText(run.finalReply),
      intentTier: run.intentTier,
      cognitivePlan,
      memoryContext,
      workflowRun: run,
      agentTrace: invocationsToAgentTrace(run.agentInvocations),
    };
  }

  // Tier B: Trader-Specific Methodology Q&A (strictly isolated to activeStrategy.traderId)
  if (
    intent.tier === 'TRADER_METHODOLOGY_QA' &&
    cognitivePlan.taskKind !== 'METHODOLOGICAL_CORRECTION' &&
    !input.autonomousRequested &&
    !input.executedBacktest
  ) {
    const traderLabel = resolvedStrategyForTurn?.traderName || cognitivePlan.targetTraderName || 'active trader';
    input.onProgress?.(`Consulting isolated cognitive memory for ${traderLabel}...`);
    const { workflowRun } = await runTraderMethodologyQaTurn({
      ownerId: input.ownerId,
      idempotencyKey: input.idempotencyKey,
      message: input.message,
      requestedTerm: intent.requestedTerm || cognitivePlan.requestedTerm,
      symbol: input.symbol,
      timeframe: input.timeframe,
      activeStrategy: resolvedStrategyForTurn,
      traders: input.traders,
      contextBundle: aiContextBundle,
      adapter: input.adapter,
    });

    let finalReply = sanitizePlainText(workflowRun.finalReply);
    if (memoryContext.contradictions.length > 0) {
      const cNote = memoryContext.contradictions
        .map(
          (c) =>
            `Memory contradiction flagged for "${c.concept}": approved definition ("${c.approvedDefinition}", ${c.approvedCitation}) was preserved over conflicting supporting passage from "${c.conflictingSource}".`,
        )
        .join(' ');
      finalReply = sanitizePlainText(`${finalReply}\n\n${cNote}`);
    }

    return {
      reply: finalReply,
      intentTier: workflowRun.intentTier,
      cognitivePlan,
      memoryContext,
      workflowRun,
      agentTrace: invocationsToAgentTrace(workflowRun.agentInvocations),
    };
  }

  // If an explicit backtest request was already blocked or lacked sufficient data, refuse fabrication immediately
  if (
    input.executedBacktest &&
    (input.executedBacktest.status === 'BLOCKED' ||
      input.executedBacktest.status === 'INSUFFICIENT_DATA' ||
      input.executedBacktest.status === 'FAILED')
  ) {
    const bt = input.executedBacktest;
    const isBlocked = bt.status === 'BLOCKED';
    const reasonText =
      bt.blockedReasons?.[0] ||
      bt.verdictReason ||
      bt.diagnostics?.summary ||
      'Strategy execution could not proceed.';
    const cfgLine = bt.configUsed
      ? `Config evaluated: $${bt.configUsed.initialCapital.toLocaleString()} capital, ${bt.configUsed.riskPerTradePct}% risk/trade, sessions ${bt.configUsed.enforceSessionSchedule ? 'enforced' : 'unrestricted'}.`
      : '';
    const htfLine = bt.htfDataStatus ? `HTF status: ${bt.htfDataStatus.detail}` : '';
    const reply = sanitizePlainText(
      [
        isBlocked
          ? `Backtest blocked for "${bt.strategyName}" on ${bt.symbol} (${bt.timeframe.toUpperCase()}): ${reasonText}`
          : `Unable to complete backtest for "${bt.strategyName}" on ${bt.symbol} (${bt.timeframe.toUpperCase()}): ${reasonText}`,
        cfgLine,
        htfLine,
        isBlocked
          ? 'No trades or performance metrics were fabricated. Resolve the incomplete rules or missing source evidence in your Strategy Spec before re-running.'
          : 'No synthetic candles were fabricated. Adjust the date window or switch to a timeframe with sufficient historical market data.',
      ]
        .filter(Boolean)
        .join('\n\n'),
    );
    const haltedRun: WorkflowRun = {
      id: input.idempotencyKey || `wf-bt-${Date.now()}`,
      ownerId: input.ownerId || 'guest',
      idempotencyKey: input.idempotencyKey || `wf-bt-${Date.now()}`,
      intentTier: 'FULL_STRATEGY_PIPELINE',
      intentReason: isBlocked
        ? 'Blocked backtest due to unresolved/restricted strategy rules.'
        : 'Insufficient historical market or HTF data for requested backtest.',
      status: isBlocked ? 'BLOCKED' : 'FAILED',
      currentStage: isBlocked ? '04' : '07',
      targetStartStage: '01',
      completedStages: [],
      strategyId: bt.strategyId,
      strategyVersion: bt.strategyVersion,
      symbol: bt.symbol,
      timeframe: bt.timeframe,
      cancelRequested: false,
      artifactFingerprints: {
        specFingerprint: bt.specFingerprint,
        datasetHash: bt.datasetHash,
      },
      totalDurationMs: 0,
      totalTokens: { promptTokens: 0, outputTokens: 0, thoughtTokens: 0, totalTokens: 0, estimated: false },
      agentInvocations: [],
      finalReply: reply,
      failureReason: reasonText,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return {
      reply,
      intentTier: haltedRun.intentTier,
      workflowRun: haltedRun,
      agentTrace: [
        {
          agent: 'backtest_parity',
          agentLabel: isBlocked ? 'Execution Eligibility Gate' : 'Market Data Coverage Gate',
          status: 'blocked',
          finding: reasonText,
          confidence: 'high',
          deterministicVerified: true,
        },
      ],
      backtestResult: bt,
    };
  }

  // Fast-path for already-completed deterministic AI backtests:
  // Avoids launching the slow 8-agent sequential LLM compilation pipeline (which triggers 6 serial
  // Gemini calls + a duplicate Stage-07 backtest and times out on serverless hosts like Netlify).
  if (
    input.executedBacktest &&
    input.executedBacktest.status === 'COMPLETED' &&
    !input.forceFullPipeline &&
    !input.revisionFromStage &&
    cognitivePlan.taskKind !== 'METHODOLOGICAL_CORRECTION'
  ) {
    const bt = input.executedBacktest;
    const cfg = bt.configUsed;
    const startCap = cfg?.initialCapital ?? bt.initialCapital;
    const riskPct = cfg?.riskPerTradePct ?? input.settings.riskPerTradePct ?? 1;
    const cfgText = cfg
      ? `Budget: $${startCap.toLocaleString()} -> $${bt.finalEquity.toLocaleString()} (${riskPct}% risk/trade, sessions ${cfg.enforceSessionSchedule ? `enforced: ${cfg.activeSessions.join(', ')}` : 'unrestricted'}).`
      : `Budget: $${startCap.toLocaleString()} -> $${bt.finalEquity.toLocaleString()}.`;
    const htfText = bt.htfDataStatus ? `HTF data: ${bt.htfDataStatus.detail}` : '';
    const coverageText = bt.requestedWindow?.coverageNote ? `Coverage: ${bt.requestedWindow.coverageNote}` : '';
    const filterNotes = (bt.diagnostics?.rejectedEntryConditions ?? [])
      .filter((n) => /AI Rule Guard|AI Operational/i.test(n))
      .slice(0, 2);

    const sampleTradesText =
      bt.trades.length > 0
        ? [
            `Execution Log highlights (${bt.trades.length} total trade${bt.trades.length === 1 ? '' : 's'} — open Strategy Tester > Execution Log or click View Execution Log below to inspect/download the full .log file):`,
            ...bt.trades.slice(0, 5).map((t, i) => {
              const dt = new Date(t.entryTime * 1000).toISOString().slice(0, 16).replace('T', ' ');
              const pnlStr = t.pnl >= 0 ? `+$${t.pnl.toFixed(2)}` : `-$${Math.abs(t.pnl).toFixed(2)}`;
              const rrStr = t.rMultiple >= 0 ? `+${t.rMultiple}R` : `${t.rMultiple}R`;
              return `Trade #${i + 1}: ${t.side} @ ${t.entryPrice} (${dt} UTC) -> Exit ${t.exitPrice} via ${t.exitReason} (${rrStr}, ${pnlStr})${t.zoneLabel ? ` | Zone: ${t.zoneLabel}` : ''}.`;
            }),
            bt.trades.length > 5 ? `...plus ${bt.trades.length - 5} more trade(s) in the Execution Log.` : '',
          ]
            .filter(Boolean)
            .join('\n')
        : '';

    const headline =
      bt.totalTrades > 0
        ? `Backtest completed (${bt.windowStart} to ${bt.windowEnd}) for "${bt.strategyName}" on ${bt.symbol} (${bt.timeframe.toUpperCase()}) across ${bt.barsEvaluated ?? 0} bars: ${bt.totalTrades} trade(s) (${bt.winningTrades}W/${bt.losingTrades}L), ${bt.winRate}% win rate, ${bt.totalReturnPct >= 0 ? '+' : ''}${bt.totalReturnPct}% return, profit factor ${bt.profitFactor}, max drawdown ${bt.maxDrawdownPct}%.`
        : `Backtest evaluated ${bt.barsEvaluated ?? 0} bars (${bt.windowStart} to ${bt.windowEnd}) for "${bt.strategyName}" on ${bt.symbol} (${bt.timeframe.toUpperCase()}) with 0 valid trades. ${bt.diagnostics?.summary || bt.verdictReason}`;

    const replyParts = [
      headline,
      [cfgText, htfText, coverageText].filter(Boolean).join(' '),
      filterNotes.length > 0 ? filterNotes.join(' ') : '',
      sampleTradesText,
    ].filter(Boolean);

    const nowIso = new Date().toISOString();
    const reply = sanitizePlainText(replyParts.join('\n\n'));
    const fastBtRun: WorkflowRun = {
      id: input.idempotencyKey || `wf-bt-fast-${Date.now()}`,
      ownerId: input.ownerId || 'guest',
      idempotencyKey: input.idempotencyKey || `wf-bt-fast-${Date.now()}`,
      intentTier: 'FULL_STRATEGY_PIPELINE',
      intentReason: 'Deterministic AI strategy backtest completed directly without redundant 8-stage LLM recompilation.',
      status: 'COMPLETED',
      currentStage: '08',
      targetStartStage: '07',
      completedStages: ['07', '08'],
      strategyId: bt.strategyId,
      strategyVersion: bt.strategyVersion,
      symbol: bt.symbol,
      timeframe: bt.timeframe,
      cancelRequested: false,
      artifactFingerprints: {
        specFingerprint: bt.specFingerprint,
        codeFingerprint: bt.codeFingerprint,
        datasetHash: bt.datasetHash,
      },
      totalDurationMs: 0,
      totalTokens: { promptTokens: 0, outputTokens: 0, thoughtTokens: 0, totalTokens: 0, estimated: false },
      agentInvocations: [],
      finalReply: reply,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const agentTrace: AgentTraceStep[] = [
      {
        agent: 'backtest_parity',
        agentLabel: 'Autonomous Backtest Engine',
        status: 'completed',
        finding: sanitizePlainText(
          `Evaluated ${bt.barsEvaluated ?? 0} bars (${bt.windowStart} to ${bt.windowEnd}) with $${startCap.toLocaleString()} budget and ${riskPct}% risk/trade -> ${bt.totalTrades} trade(s), ${bt.winRate}% win rate, ${bt.totalReturnPct >= 0 ? '+' : ''}${bt.totalReturnPct}% return.`,
        ),
        confidence: 'high',
        deterministicVerified: true,
      },
      {
        agent: 'analytical_market',
        agentLabel: 'Strategy Rule & Forex Factory Guard',
        status: 'completed',
        finding: sanitizePlainText(
          filterNotes[0] ||
            bt.diagnostics?.summary ||
            `Verified causal market structure, zone validity, and Forex Factory macro news guardrails.`,
        ),
        confidence: 'high',
        deterministicVerified: true,
      },
    ];

    return {
      reply,
      intentTier: fastBtRun.intentTier,
      cognitivePlan,
      memoryContext,
      workflowRun: fastBtRun,
      agentTrace,
      backtestResult: bt,
    };
  }

  // Tier C: Full Sequential 8-Agent Verification Workflow or Targeted Revision / Methodological Correction
  const strategy = resolvedStrategyForTurn || buildBaselineStrategy(input.symbol, input.timeframe);
  const correctionProposal =
    cognitivePlan.taskKind === 'METHODOLOGICAL_CORRECTION' && resolvedStrategyForTurn
      ? diagnoseAndProposeCorrection({
          ownerId: input.ownerId || 'guest',
          strategy: resolvedStrategyForTurn,
          discrepancyDescription: input.message,
          proposedCorrectionText: input.message,
        })
      : undefined;
  const effectiveAssumptions = input.executedBacktest?.assumptions || input.assumptions;
  const effectiveRevisionStage =
    input.revisionFromStage ||
    (correctionProposal
      ? correctionProposal.reentryStage
      : cognitivePlan.taskKind === 'METHODOLOGICAL_CORRECTION'
        ? cognitivePlan.targetStartStage
        : intent.tier === 'TARGETED_REVISION'
          ? intent.targetStartStage
          : undefined);
  const wfRes = await executeSequentialWorkflowPipeline({
    ownerId: input.ownerId,
    idempotencyKey: input.idempotencyKey,
    message: input.message,
    symbol: input.symbol,
    timeframe: input.timeframe,
    strategy,
    traders: input.traders,
    bars: input.bars || [],
    marketAnalysis: input.marketAnalysis,
    settings: input.settings,
    traderProfile: input.traderProfile,
    behaviorReport: input.behaviorReport,
    assumptions: effectiveAssumptions,
    revisionFromStage: effectiveRevisionStage,
    revisionNote:
      cognitivePlan.taskKind === 'METHODOLOGICAL_CORRECTION' ? input.message : undefined,
    previousWorkflowRun: input.previousWorkflowRun,
    forceFullPipeline: true,
    onProgress: (step, wfRun) => input.onProgress?.(step, wfRun),
    adapter: input.adapter,
  });

  const agentTrace = invocationsToAgentTrace(wfRes.workflowRun.agentInvocations);
  let reply = wfRes.workflowRun.finalReply;
  let tradeTicket: OrchestratedChatOutput['tradeTicket'] | undefined;

  if (memoryContext.contradictions.length > 0) {
    const conflictSummary = memoryContext.contradictions
      .map(
        (c) =>
          `Contradiction detected on "${c.concept}": approved definition preserved over "${c.conflictingSource}".`,
      )
      .join(' ');
    reply = `${reply}\n\n${conflictSummary}`.trim();
  }

  if (input.executedBacktest) {
    const bt = input.executedBacktest;
    const cfg = bt.configUsed;
    const cfgText = cfg
      ? `Config: $${cfg.initialCapital.toLocaleString()} capital, ${cfg.riskPerTradePct}% risk/trade, sessions ${cfg.enforceSessionSchedule ? `enforced (${cfg.activeSessions.join(', ')})` : 'unrestricted'}.`
      : `Config: $${bt.initialCapital.toLocaleString()} capital.`;
    const htfText = bt.htfDataStatus ? `HTF: ${bt.htfDataStatus.detail}` : '';
    const coverageText = bt.requestedWindow?.coverageNote ? `Coverage note: ${bt.requestedWindow.coverageNote}` : '';
    const windowSummary =
      bt.totalTrades > 0
        ? `Backtest complete (${bt.windowStart} to ${bt.windowEnd}) for "${bt.strategyName}" on ${bt.symbol} (${bt.timeframe.toUpperCase()}) across ${bt.barsEvaluated ?? 0} bars: ${bt.totalTrades} trade(s), ${bt.winRate}% win rate, ${bt.totalReturnPct >= 0 ? '+' : ''}${bt.totalReturnPct}% return, profit factor ${bt.profitFactor}, max drawdown ${bt.maxDrawdownPct}%. ${cfgText} ${htfText} ${coverageText} Trades are plotted on the chart.`
        : `Backtest evaluated ${bt.barsEvaluated ?? 0} bars (${bt.windowStart} to ${bt.windowEnd}) for "${bt.strategyName}" on ${bt.symbol} (${bt.timeframe.toUpperCase()}) with 0 valid trades (${bt.diagnostics?.summary || bt.verdictReason}). ${cfgText} ${htfText} ${coverageText}`;
    reply = `${windowSummary}\n\n${reply}`.trim();
  }

  if (input.autonomousRequested) {
    const ticketRes = evaluateAutonomousTradeTicket(input);
    tradeTicket = ticketRes.tradeTicket;
    agentTrace.push(ticketRes.traceStep);
    reply = sanitizePlainText(`${reply}\n\n${ticketRes.statusNote}`);
  }

  return {
    reply: sanitizePlainText(reply),
    intentTier: wfRes.workflowRun.intentTier,
    cognitivePlan,
    memoryContext,
    correctionProposal,
    workflowRun: wfRes.workflowRun,
    agentTrace,
    backtestResult: input.executedBacktest || wfRes.backtestResult,
    pineCode: wfRes.pineCode,
    tradeTicket,
  };
}
