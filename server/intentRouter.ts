import type {
  AgentStageNumber,
  CognitiveChannelId,
  CognitiveRoutingPlan,
  CognitiveTaskKind,
  Timeframe,
  TraderMethodologyProfile,
  TradingStrategy,
  TradingViewSymbolMeta,
  WorkflowIntentTier,
} from '../src/types/trading';
import { matchSymbolInNaturalLanguage } from '../src/lib/backtestConfig';

export interface RouteCognitiveIntentInput {
  message: string;
  activeStrategy?: TradingStrategy | null;
  strategies?: TradingStrategy[];
  traders?: TraderMethodologyProfile[];
  currentSymbol?: string;
  currentTimeframe?: Timeframe;
  hasSourcePayload?: boolean;
  sourceUrlOrTitle?: string;
  revisionFromStage?: AgentStageNumber;
  forceFullPipeline?: boolean;
  catalogSymbols?: TradingViewSymbolMeta[];
}

function detectExplicitTimeframe(message: string): Timeframe | undefined {
  const m = message.match(
    /\b(?:on\s+(?:the\s+)?|switch\s+to\s+|change\s+(?:the\s+)?(?:chart\s+)?(?:timeframe|tf)\s+to\s+|use\s+)?(\d{1,2})\s*(min(?:ute)?s?|hr?s?|hours?|days?|weeks?|m|h|d|w)\b/i,
  );
  if (!m) {
    if (/\b(daily|1d|d1)\s+(?:chart|timeframe|tf)\b/i.test(message)) return '1d';
    if (/\b(weekly|1w|w1)\s+(?:chart|timeframe|tf)\b/i.test(message)) return '1w';
    if (/\b(hourly|1h|h1)\s+(?:chart|timeframe|tf)\b/i.test(message)) return '1h';
    return undefined;
  }
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  // Guard against "past 6 months" / "last 3 months" being misread as 6m/3m chart timeframe
  if (/\b(?:past|last|over)\s+\d+\s+months?\b/i.test(message) && unit === 'm') return undefined;
  if (unit.startsWith('min') || unit === 'm') {
    const allowed: Record<number, Timeframe> = { 1: '1m', 2: '2m', 3: '3m', 5: '5m', 15: '15m', 30: '30m', 45: '45m' };
    return allowed[n];
  }
  if (unit.startsWith('h')) {
    const allowed: Record<number, Timeframe> = { 1: '1h', 2: '2h', 3: '3h', 4: '4h' };
    return allowed[n];
  }
  if (unit.startsWith('d') && n === 1) return '1d';
  if (unit.startsWith('w') && n === 1) return '1w';
  return undefined;
}

function matchesWholePhrase(message: string, phrase: string): boolean {
  const clean = phrase.trim();
  if (clean.length < 4) return false;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}\\b`, 'i').test(message);
}

function resolveMentionedTrader(
  message: string,
  traders: TraderMethodologyProfile[],
  activeStrategy?: TradingStrategy | null,
): { trader?: TraderMethodologyProfile; strategy?: TradingStrategy } {
  for (const t of traders) {
    if (matchesWholePhrase(message, t.displayName)) {
      return { trader: t };
    }
  }
  if (activeStrategy?.traderId) {
    const activeTrader = traders.find((t) => t.id === activeStrategy.traderId);
    if (activeTrader) return { trader: activeTrader, strategy: activeStrategy };
  }
  return { strategy: activeStrategy || undefined };
}

function resolveMentionedStrategy(
  message: string,
  strategies: TradingStrategy[],
  activeStrategy?: TradingStrategy | null,
  matchedTrader?: TraderMethodologyProfile,
): TradingStrategy | undefined {
  const pool = matchedTrader
    ? strategies.filter((s) => s.traderId === matchedTrader.id)
    : strategies;

  for (const s of pool) {
    if (matchesWholePhrase(message, s.name)) return s;
  }
  if (matchedTrader && activeStrategy && activeStrategy.traderId === matchedTrader.id) {
    return activeStrategy;
  }
  if (matchedTrader && pool.length > 0) {
    return pool.find((s) => s.isActive) || pool[0];
  }
  return activeStrategy || undefined;
}

function extractCorrectionConcept(message: string): string | undefined {
  const patterns = [
    /\b(?:identifies?|defines?|draws?|marks?|handles?|treats?|uses?|confirms?|validates?)\s+([a-z0-9\s/_-]{2,45}?)(?:[.,;!?]|$)/i,
    /\b(?:fix|correct|update|change)\s+(?:the\s+)?(?:definition\s+of\s+|rule\s+for\s+)?([a-z0-9\s/_-]{2,45}?)(?:[.,;!?]|$)/i,
    /\b(market structure|break of structure|bos|choch|change of character|liquidity sweep|liquidity|demand zone|supply zone|order block|fvg|fair value gap|stop loss|take profit|entry trigger|directional bias|inducement|ce)\b/i,
  ];
  for (const re of patterns) {
    const m = message.match(re);
    if (m?.[1]?.trim()) return m[1].trim();
  }
  return undefined;
}

/**
 * Intent Recognition & Cognitive Routing Agent (Section 4):
 * Understands informal, incomplete, or conversational user instructions and constructs a
 * task-specific routing plan invoking ONLY the cognitive channels needed for the objective.
 * Asks focused clarifications ONLY when essential information is genuinely absent from the
 * active trader profile, persistent memory, or workspace context.
 */
export function routeCognitiveIntent(input: RouteCognitiveIntentInput): CognitiveRoutingPlan {
  const msg = (input.message || '').trim();
  const lower = msg.toLowerCase();
  const traders = input.traders || [];
  const strategies = input.strategies || [];
  const activeStrategy = input.activeStrategy || null;

  const { trader: matchedTrader } = resolveMentionedTrader(msg, traders, activeStrategy);
  const resolvedStrategy = resolveMentionedStrategy(msg, strategies, activeStrategy, matchedTrader);
  const matchedSymbol = matchSymbolInNaturalLanguage(msg, input.catalogSymbols) || undefined;
  const matchedTimeframe = detectExplicitTimeframe(msg);

  const baseTarget = {
    targetTraderId: matchedTrader?.id || resolvedStrategy?.traderId,
    targetTraderName: matchedTrader?.displayName || resolvedStrategy?.traderName,
    targetStrategyId: resolvedStrategy?.id,
    targetStrategyName: resolvedStrategy?.name,
    targetSymbol: matchedSymbol || input.currentSymbol,
    targetTimeframe: matchedTimeframe || resolvedStrategy?.timeframe || input.currentTimeframe,
  };

  // 1. Explicit stage revision override
  if (input.revisionFromStage) {
    return {
      ...baseTarget,
      taskKind: 'METHODOLOGICAL_CORRECTION',
      intentTier: 'TARGETED_REVISION',
      requiredChannels: [
        'persistent_memory',
        'methodology',
        'strategy_engineering',
        'independent_verification',
        'controlled_learning',
      ],
      targetStartStage: input.revisionFromStage,
      correctionTargetConcept: extractCorrectionConcept(msg),
      missingInformation: [],
      reason: `Targeted workflow revision requested starting at Stage ${input.revisionFromStage}.`,
      confidence: 'high',
    };
  }

  // 2. Methodological correction (Section 4: "This is not how the trader identifies market structure")
  const isMethodologicalCorrection =
    /\b(not\s+how\s+(?:the\s+|this\s+)?trader|that(?:'s|\s+is)\s+(?:wrong|incorrect|not\s+right)|incorrect(?:ly)?\s+(?:marks?|draws?|identifies?|defines?|represents?)|(?:the\s+|this\s+)?trader\s+(?:actually|never|always|does\s+not|doesn't)\s+(?:use|define|mark|require|enter|exit|identify)|fix\s+(?:the\s+)?(?:bos|choch|liquidity|supply|demand|market\s+structure|entry|exit|stop\s+loss|rule))\b/i.test(
      lower,
    ) ||
    (/\b(revise|modify|update|change|fix|refine|adjust|correct)\b[\s\S]{0,40}\b(strategy|spec|rule|entry|exit|stop loss|take profit|pine|audit|stage|market structure|liquidity|zone|bos|choch|definition)\b/i.test(
      lower,
    ) &&
      Boolean(resolvedStrategy));

  if (isMethodologicalCorrection) {
    const concept = extractCorrectionConcept(msg);
    const startStage: AgentStageNumber = /\b(pine|code|script|indicator)\b/i.test(lower)
      ? '05'
      : /\b(audit|parity|repaint)\b/i.test(lower)
        ? '06'
        : /\b(glossary|term|definition|methodology|market structure|bos|choch|liquidity|zone)\b/i.test(lower)
          ? '02'
          : '03';
    const missingInformation = resolvedStrategy ? [] : ['target_strategy'];
    return {
      ...baseTarget,
      taskKind: 'METHODOLOGICAL_CORRECTION',
      intentTier: 'TARGETED_REVISION',
      requiredChannels: [
        'persistent_memory',
        'source_intelligence',
        'methodology',
        'controlled_learning',
        'independent_verification',
      ],
      targetStartStage: startStage,
      correctionTargetConcept: concept,
      missingInformation,
      clarificationPrompt:
        missingInformation.length > 0
          ? 'Which saved trader strategy should this methodological correction be applied to?'
          : undefined,
      reason: `Methodological correction detected${concept ? ` targeting "${concept}"` : ''}; initiating targeted revision from Stage ${startStage}.`,
      confidence: 'high',
    };
  }

  // 3. New source payload or explicit new trader / knowledge extension / course study
  const mentionsSourceMedia =
    Boolean(input.hasSourcePayload) ||
    /\b(youtube|youtu\.be|pdf|course|video|manual|ebook|book|document|transcript|screenshot)\b/i.test(lower);
  const mentionsNewTrader =
    /\b(new\s+trader|introduce\s+(?:a\s+)?trader|add\s+(?:a\s+)?new\s+trader|study\s+(?:this\s+)?(?:new\s+)?trader)\b/i.test(
      lower,
    );
  const mentionsAddKnowledge =
    /\b(add\s+(?:this|more|additional)\s+(?:knowledge|video|pdf|notes?|course|rules?)\s+(?:to|for)|update\s+(?:the\s+)?trader(?:'s)?\s+(?:profile|knowledge)|more\s+material\s+from)\b/i.test(
      lower,
    );

  if (input.hasSourcePayload || (mentionsSourceMedia && /\b(study|learn|ingest|extract|analyze|read|watch|build|create)\b/i.test(lower))) {
    const taskKind: CognitiveTaskKind = mentionsNewTrader
      ? 'INTRODUCE_NEW_TRADER'
      : mentionsAddKnowledge || Boolean(matchedTrader)
        ? 'EXTEND_TRADER_KNOWLEDGE'
        : 'CREATE_STRATEGY';
    return {
      ...baseTarget,
      taskKind,
      intentTier: 'FULL_STRATEGY_PIPELINE',
      requiredChannels: [
        'source_intelligence',
        'strategy_fingerprinting',
        'methodology',
        'persistent_memory',
        'strategy_engineering',
        'visual_intelligence',
        'independent_verification',
      ],
      targetStartStage: '01',
      missingInformation: [],
      reason: `Source ingestion and methodology reconstruction workflow (${taskKind}).`,
      confidence: 'high',
    };
  }

  // 4. Autonomous live-market paper trading activation
  const wantsPaperTrading =
    /\b(start|activate|enable|turn\s+on|run|launch|stop|pause)\b[\s\S]{0,30}\b(paper\s*trad(?:ing|e)|auto[- ]?trad(?:ing|e)|autonomous\s+(?:paper\s+)?(?:trad(?:ing|e)|execution)|live\s+simulat(?:ion|ed))\b/i.test(
      lower,
    );
  if (wantsPaperTrading) {
    const missingInformation: string[] = [];
    if (!resolvedStrategy) missingInformation.push('approved_strategy');
    return {
      ...baseTarget,
      taskKind: 'LIVE_PAPER_TRADING',
      intentTier: resolvedStrategy ? 'FULL_STRATEGY_PIPELINE' : 'SIMPLE_CONVERSATIONAL',
      requiredChannels: [
        'persistent_memory',
        'analytical_market',
        'execution_risk',
        'independent_verification',
      ],
      targetStartStage: '07',
      missingInformation,
      clarificationPrompt:
        missingInformation.length > 0
          ? 'Please select or approve a strategy from your Knowledge Library before activating autonomous paper trading.'
          : undefined,
      reason: 'Autonomous paper-trading lifecycle control requested.',
      confidence: 'high',
    };
  }

  // 5. Backtesting execution ("Backtest this strategy", "Do back testing.", "test on EUR/USD")
  const wantsBacktest =
    /\b(run\s+(?:a\s+|the\s+)?back\s?test(?:ing)?|do\s+(?:a\s+)?back\s?test(?:ing)?|back\s?test(?:ing)?\s+(?:this|the|my|it|on|for)|back\s?test(?:ing)?\b|test\s+(?:this|the|my)\s+strategy|simulate\s+(?:this|the)\s+strategy|replay\s+(?:this|the)\s+strategy)\b/i.test(
      lower,
    );
  if (wantsBacktest) {
    const missingInformation: string[] = [];
    if (!resolvedStrategy) missingInformation.push('target_strategy');
    return {
      ...baseTarget,
      taskKind: 'BACKTEST_EXECUTION',
      intentTier: 'FULL_STRATEGY_PIPELINE',
      requiredChannels: [
        'persistent_memory',
        'analytical_market',
        'execution_risk',
        'independent_verification',
        'performance_intelligence',
      ],
      targetStartStage: '01',
      missingInformation,
      clarificationPrompt:
        missingInformation.length > 0
          ? `No active strategy is selected to backtest on ${baseTarget.targetSymbol || 'the current chart'}. Please pick a saved strategy from your Knowledge Library.`
          : undefined,
      reason: 'Autonomous historical backtesting requested using approved strategy & unified config.',
      confidence: 'high',
    };
  }

  // 6. Indicator / Pine Script generation
  const wantsIndicatorOrPine =
    /\b(generate|build|write|compile|create|export|reproduce)\b[\s\S]{0,30}\b(pine\s*script|indicator|overlay|chart\s+mapping|tradingview\s+script)\b/i.test(
      lower,
    );
  if (wantsIndicatorOrPine) {
    const missingInformation = resolvedStrategy ? [] : ['target_strategy'];
    return {
      ...baseTarget,
      taskKind: 'GENERATE_INDICATOR',
      intentTier: 'FULL_STRATEGY_PIPELINE',
      requiredChannels: [
        'persistent_memory',
        'visual_intelligence',
        'strategy_engineering',
        'independent_verification',
        'workspace_control',
      ],
      targetStartStage: resolvedStrategy?.compilerSpec ? '04' : '01',
      missingInformation,
      clarificationPrompt:
        missingInformation.length > 0
          ? 'Which trader strategy should I compile into a Pine Script indicator?'
          : undefined,
      reason: 'Indicator / Pine Script engineering requested from approved canonical strategy.',
      confidence: 'high',
    };
  }

  // 7. Workspace control (fast chart navigation / timeframe / symbol switch — NO strategy reconstruction!)
  const isPureWorkspaceControl =
    /\b(switch|change|set|go|open|show|move|jump|zoom|scroll)\b[\s\S]{0,35}\b(timeframe|tf|chart|symbol|pair|1m|5m|15m|30m|1h|4h|1d|1w|daily|weekly|hourly)\b/i.test(
      lower,
    ) &&
    !wantsBacktest &&
    !wantsIndicatorOrPine &&
    !/\b(apply\s+(?:the\s+|this\s+)?strategy|analyze|structure|setup|trade|signal|bias)\b/i.test(lower);
  if (isPureWorkspaceControl && (matchedSymbol || matchedTimeframe)) {
    return {
      ...baseTarget,
      taskKind: 'WORKSPACE_CONTROL',
      intentTier: 'SIMPLE_CONVERSATIONAL',
      requiredChannels: ['workspace_control'],
      targetStartStage: '00',
      missingInformation: [],
      reason: 'Lightweight workspace control action (chart symbol/timeframe navigation); skipping full strategy reconstruction.',
      confidence: 'high',
    };
  }

  // 8. Apply strategy / live market analysis / Deep Dive ("perform a deep dive", "study trader's strategy and apply it to EUR/USD")
  const wantsDeepDive =
    /\b(deep[\s-]?dive|deep\s+analysis|full\s+(?:chart\s+|market\s+)?breakdown|comprehensive\s+(?:chart\s+|market\s+|strategy\s+)?analysis|analyze\s+deeply)\b/i.test(
      lower,
    );
  const wantsMarketAnalysis =
    wantsDeepDive ||
    /\b(apply\s+(?:it|this|the\s+strategy|.+strategy)\s+(?:to|on)|analy[sz]e\s+(?:the\s+)?(?:market|chart|structure|setup|bias|eur|gbp|usd|btc|gold|xau)|where\s+(?:are|is)\s+(?:the\s+)?(?:liquidity|supply|demand|support|resistance|order\s*block|fvg|bos|choch)|evaluate\s+(?:a\s+)?(?:long|short)\s+setup|current\s+(?:directional\s+)?bias)\b/i.test(
      lower,
    );
  if (wantsMarketAnalysis) {
    return {
      ...baseTarget,
      taskKind: 'MARKET_ANALYSIS',
      intentTier: input.forceFullPipeline ? 'FULL_STRATEGY_PIPELINE' : 'SIMPLE_CONVERSATIONAL',
      requiredChannels: [
        'persistent_memory',
        'analytical_market',
        'visual_intelligence',
        'workspace_control',
      ],
      targetStartStage: '00',
      missingInformation: [],
      reason: wantsDeepDive
        ? 'Comprehensive multi-timeframe & strategy-rule Deep Dive requested.'
        : 'Market analysis & strategy application requested on target instrument/timeframe.',
      confidence: 'high',
    };
  }

  // 9. Trader-specific methodology Q&A (isolated to active/named trader glossary & rules)
  const traderMethodMatch =
    msg.match(
      /\b(?:how\s+does|what\s+does|according\s+to|in)\s+(?:this\s+trader|the\s+trader|this\s+strategy|my\s+strategy|trader\s+[A-Za-z0-9_-]+|[A-Z][a-zA-Z0-9_-]*(?:\s+[A-Z][a-zA-Z0-9_-]*){0,2}(?:'s)?)\s+(?:define|mean|use|treat|classify|call|teach|enter|exit|manage)\s+["']?([A-Za-z0-9\s/_-]{2,40})["']?/i,
    ) ||
    msg.match(
      /\b(?:this\s+trader(?:'s)?|active\s+strategy(?:'s)?|trader(?:\s+[A-Za-z0-9_-]+)?(?:'s)?)\s+(?:definition|meaning|rule|glossary)\s+(?:of|for)\s+["']?([A-Za-z0-9\s/_-]{2,40})["']?/i,
    ) ||
    msg.match(
      /\bdefine\s+["']?([A-Z0-9]{2,12}|[a-z\s]{3,30})["']?\s+(?:for|in)\s+(?:this\s+trader|this\s+strategy|trader\s+[A-Za-z0-9_-]+)/i,
    );

  if (
    traderMethodMatch ||
    (Boolean(resolvedStrategy) &&
      /\b(this trader|the trader|trader\s+[a-z0-9_-]+|active strategy|in this strategy|their methodology|their glossary|their definition|their rules?|pre-entry checklist|avoid conditions?)\b/i.test(
        lower,
      ))
  ) {
    return {
      ...baseTarget,
      taskKind: 'METHODOLOGY_QA',
      intentTier: 'TRADER_METHODOLOGY_QA',
      requiredChannels: ['persistent_memory', 'methodology'],
      targetStartStage: '02',
      requestedTerm: traderMethodMatch?.[1]?.trim(),
      missingInformation: [],
      reason: 'Trader-specific methodology or glossary question isolated to active trader scope.',
      confidence: 'high',
    };
  }

  // 10. Explicit full pipeline / strategy creation command
  const wantsFullPipeline =
    Boolean(input.forceFullPipeline) ||
    /\b(full pipeline|multi[- ]?agent|audit.*strategy|run.*parity|extract.*strategy|build.*strategy|create\s+(?:a\s+)?(?:new\s+)?strategy)\b/i.test(
      lower,
    );
  if (wantsFullPipeline) {
    const intentTier: WorkflowIntentTier = 'FULL_STRATEGY_PIPELINE';
    return {
      ...baseTarget,
      taskKind: 'CREATE_STRATEGY',
      intentTier,
      requiredChannels: [
        'source_intelligence',
        'methodology',
        'strategy_engineering',
        'independent_verification',
      ],
      targetStartStage: '01',
      missingInformation: [],
      reason: 'Full strategy compilation or independent audit pipeline requested.',
      confidence: 'high',
    };
  }

  // 11. Default lightweight conversational Q&A
  return {
    ...baseTarget,
    taskKind: 'CONVERSATIONAL_QA',
    intentTier: 'SIMPLE_CONVERSATIONAL',
    requiredChannels: resolvedStrategy ? ['persistent_memory'] : [],
    targetStartStage: '00',
    missingInformation: [],
    reason: 'General conversational or conceptual query; fast lightweight route.',
    confidence: 'medium',
  };
}
