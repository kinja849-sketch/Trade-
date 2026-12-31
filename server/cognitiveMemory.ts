import type {
  BacktestResult,
  CognitiveMemoryContext,
  CognitiveMemoryContradiction,
  CognitiveMemoryPassage,
  KnowledgeDocument,
  MarketAnalysisReport,
  Timeframe,
  TraderGlossaryTerm,
  TraderMethodologyProfile,
  TradingStrategy,
} from '../src/types/trading';
import { computeExecutionRestricted, normalizeTraderSlug } from '../src/lib/strategyPersistence';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'when', 'where', 'what', 'how',
  'does', 'have', 'will', 'your', 'their', 'about', 'only', 'than', 'then', 'they', 'them',
  'chart', 'price', 'trade', 'trading', 'market', 'strategy', 'trader', 'should', 'would', 'could',
]);

function tokenize(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function scorePassageRelevance(queryTokens: string[], passageText: string): number {
  if (queryTokens.length === 0 || !passageText.trim()) return 0;
  const targetTokens = new Set(tokenize(passageText));
  if (targetTokens.size === 0) return 0;
  let hits = 0;
  for (const qt of queryTokens) {
    if (targetTokens.has(qt)) {
      hits += 1;
    } else {
      for (const tt of targetTokens) {
        if (tt.length >= 4 && (tt.includes(qt) || qt.includes(tt))) {
          hits += 0.5;
          break;
        }
      }
    }
  }
  return Number((hits / Math.max(1, queryTokens.length)).toFixed(3));
}

function detectPassageContradictsDefinition(
  concept: string,
  approvedDefinition: string,
  passageText: string,
): boolean {
  const normConcept = concept.toLowerCase().trim();
  const normApproved = approvedDefinition.toLowerCase();
  const normPassage = passageText.toLowerCase();
  if (!normConcept || !normPassage.includes(normConcept)) return false;

  // Check explicit opposing operational polarity around the same concept
  const pairs: Array<[RegExp, RegExp]> = [
    [
      /\b(body\s+clos(?:e|ure)|candle\s+body|requires?\s+body|close\s+beyond)\b/,
      /\b(wick\s+(?:break|only|sufficient|counts|based)|no\s+body\s+close|wick\s+through)\b/,
    ],
    [
      /\b(mandatory|always\s+require|must\s+occur|strictly\s+required)\b/,
      /\b(optional|not\s+required|ignore|skip|never\s+needed)\b/,
    ],
    [
      /\b(higher\s+timeframe\s+only|htf\s+bias\s+required|4h\s+or\s+daily)\b/,
      /\b(ignore\s+htf|single\s+timeframe\s+only|no\s+higher\s+timeframe)\b/,
    ],
  ];

  for (const [reA, reB] of pairs) {
    if ((reA.test(normApproved) && reB.test(normPassage)) || (reB.test(normApproved) && reA.test(normPassage))) {
      return true;
    }
  }

  // Check conflicting explicit R:R numbers if concept relates to target / risk-reward
  if (/\b(rr|r:r|risk.?reward|target|take.?profit)\b/i.test(normConcept)) {
    const appRr = normApproved.match(/\b1\s*:\s*(\d+(?:\.\d+)?)\b/);
    const pasRr = normPassage.match(/\b1\s*:\s*(\d+(?:\.\d+)?)\b/);
    if (appRr && pasRr && Number(appRr[1]) !== Number(pasRr[1])) {
      return true;
    }
  }

  return false;
}

export interface AssembleCognitiveMemoryInput {
  query: string;
  targetTraderId?: string;
  targetTraderName?: string;
  activeStrategy?: TradingStrategy | null;
  traders?: TraderMethodologyProfile[];
  strategies?: TradingStrategy[];
  knowledgeDocs?: KnowledgeDocument[];
  symbol: string;
  timeframe: Timeframe;
  marketAnalysis?: MarketAnalysisReport | null;
  latestBacktest?: BacktestResult | null;
  maxPassages?: number;
}

/**
 * Persistent Cognitive Memory Brain (Section 9):
 * Retrieves strictly trader-isolated Semantic, Procedural, Episodic, and Working memory.
 * Combines exact structured lookups (authoritative) with relevance-scored supporting passages
 * (non-authoritative) and flags contradictions without EVER allowing a retrieved passage to
 * overwrite an approved operational definition.
 */
export function assembleCognitiveMemory(
  input: AssembleCognitiveMemoryInput,
): CognitiveMemoryContext {
  const allTraders = input.traders || [];
  const allStrategies = input.strategies || [];
  const allDocs = input.knowledgeDocs || [];

  // 1. Resolve strict trader namespace (ZERO cross-trader leakage!)
  const resolvedTrader =
    (input.targetTraderId ? allTraders.find((t) => t.id === input.targetTraderId) : undefined) ||
    (input.activeStrategy?.traderId
      ? allTraders.find((t) => t.id === input.activeStrategy!.traderId)
      : undefined) ||
    (input.targetTraderName
      ? allTraders.find(
          (t) =>
            t.slug === normalizeTraderSlug(input.targetTraderName!) ||
            normalizeTraderSlug(t.displayName) === normalizeTraderSlug(input.targetTraderName!),
        )
      : undefined) ||
    null;

  const traderId =
    resolvedTrader?.id ||
    input.targetTraderId ||
    input.activeStrategy?.traderId ||
    'unassigned-trader';
  const traderName =
    resolvedTrader?.displayName ||
    input.targetTraderName ||
    input.activeStrategy?.traderName ||
    'Active Trader';

  // Ensure active strategy actually belongs to this isolated trader namespace
  const scopedStrategy =
    input.activeStrategy &&
    (!input.activeStrategy.traderId || input.activeStrategy.traderId === traderId)
      ? input.activeStrategy
      : allStrategies.find((s) => s.traderId === traderId && s.isActive) ||
        allStrategies.find((s) => s.traderId === traderId) ||
        null;

  // 2. Semantic Memory (authoritative structured terminology & operational definitions)
  const glossaryTerms: TraderGlossaryTerm[] = (resolvedTrader?.terminologyGlossary || []).slice();
  const operationalDefinitions = (scopedStrategy?.compilerSpec?.operational_definitions || []).map((d) => ({
    concept: d.concept,
    operational_definition: d.operational_definition,
    source_citation: d.source_citation,
    status: d.status,
  }));

  // 3. Procedural Memory (authoritative ordered steps & execution constraints)
  const spec = scopedStrategy?.compilerSpec;
  const exec = spec?.executable_logic;
  const entrySteps = spec?.explicit_entry_rules?.length
    ? spec.explicit_entry_rules.map((r) => `[${r.id} | ${r.status}] ${r.description} (${r.source_citation})`)
    : (scopedStrategy?.entryRules || []).slice();
  const exitSteps = spec?.explicit_exit_rules?.length
    ? spec.explicit_exit_rules.map((r) => `[${r.id} | ${r.status}] ${r.description} (${r.source_citation})`)
    : (scopedStrategy?.exitRules || []).slice();
  const avoidConditions = (spec?.avoid_conditions || []).map(
    (a) => `${a.description} (${a.source_citation})`,
  );
  const preEntryChecklist = (spec?.pre_entry_checklist || []).slice();

  // 4. Episodic Memory (golden examples, corrections, validations, latest matching backtest)
  const goldenExamples = (spec?.golden_examples || []).slice(0, 10);
  const recentCorrections = (scopedStrategy?.correctionHistory || []).slice(-8).map((c) => ({
    fromVersion: c.fromVersion,
    toVersion: c.toVersion,
    category: c.category,
    note: c.note,
    createdAt: c.createdAt,
  }));
  const recentValidations = (scopedStrategy?.validationHistory || []).slice(-6).map((v) => ({
    strategyVersion: v.strategyVersion,
    overallStatus: v.overallStatus,
    symbol: v.symbol,
    timeframe: v.timeframe,
    signalsTriggered: v.signalsTriggered,
    createdAt: v.createdAt,
  }));

  const matchingBacktest =
    scopedStrategy &&
    input.latestBacktest &&
    input.latestBacktest.strategyId === scopedStrategy.id
      ? {
          symbol: input.latestBacktest.symbol,
          timeframe: input.latestBacktest.timeframe,
          totalTrades: input.latestBacktest.totalTrades,
          winRate: input.latestBacktest.winRate,
          profitFactor: input.latestBacktest.profitFactor,
          totalReturnPct: input.latestBacktest.totalReturnPct,
          verdict: input.latestBacktest.verdict,
        }
      : undefined;

  // 5. Working Memory (immediate task objective, symbol/TF, market state, unresolved gaps)
  const unresolvedGaps = Array.from(
    new Set([
      ...(spec?.unspecified_rules || []),
      ...(spec?.implementation_spec?.unresolved_gaps || []),
      ...(spec?.semantic_completeness?.gaps
        ?.filter((g) => g.blocksExecution)
        .map((g) => `[${g.domain}] ${g.description}`) || []),
    ]),
  ).slice(0, 15);

  const marketSummary = input.marketAnalysis
    ? `${input.marketAnalysis.symbol} ${input.marketAnalysis.timeframe.toUpperCase()} price=${input.marketAnalysis.currentPrice}, trend=${input.marketAnalysis.trend} (${input.marketAnalysis.trendStrength}), RSI(14)=${input.marketAnalysis.rsi14}, ATR(14)=${input.marketAnalysis.atr14}`
    : undefined;

  // 6. Hybrid Semantic/Keyword Passage Retrieval — strictly scoped to THIS trader's source docs!
  const allowedDocIds = new Set<string>([
    ...(resolvedTrader?.sourceDocIds || []),
    ...(scopedStrategy?.docId ? [scopedStrategy.docId] : []),
    ...(scopedStrategy?.sourceId ? [scopedStrategy.sourceId] : []),
    ...allStrategies
      .filter((s) => s.traderId === traderId)
      .flatMap((s) => [s.docId, s.sourceId].filter((x): x is string => Boolean(x))),
  ]);

  const queryTokens = tokenize(input.query);
  const candidatePassages: CognitiveMemoryPassage[] = [];

  for (const doc of allDocs) {
    if (!allowedDocIds.has(doc.id)) continue; // STRICT TRADER ISOLATION
    const snippets = [
      doc.summary ? `Summary: ${doc.summary}` : '',
      doc.rulesSummary ? `Rules: ${doc.rulesSummary}` : '',
      doc.concepts?.length ? `Concepts: ${doc.concepts.join(', ')}` : '',
    ].filter(Boolean);

    for (const snippet of snippets) {
      const score = queryTokens.length > 0 ? scorePassageRelevance(queryTokens, `${doc.title} ${snippet}`) : 0.25;
      if (score > 0) {
        candidatePassages.push({
          sourceId: doc.id,
          sourceTitle: doc.title,
          snippet: snippet.slice(0, 480),
          score,
          authority: 'supporting_evidence_only',
        });
      }
    }
  }

  // Also include timestamped audiovisual observations from the scoped strategy's own evidence profile
  for (const obs of spec?.evidence_profile?.audiovisual_observations || []) {
    const snippet = `[${obs.timestamp}] Spoken: "${obs.spoken}" | Visual: ${obs.visual}`;
    const score = queryTokens.length > 0 ? scorePassageRelevance(queryTokens, snippet) : 0.2;
    if (score > 0) {
      candidatePassages.push({
        sourceId: scopedStrategy?.docId || 'video-evidence',
        sourceTitle: scopedStrategy?.sourceLabel || 'Video Evidence',
        snippet: snippet.slice(0, 480),
        score,
        authority: 'supporting_evidence_only',
      });
    }
  }

  candidatePassages.sort((a, b) => b.score - a.score);
  const retrievedPassages = candidatePassages.slice(0, Math.max(1, input.maxPassages ?? 6));

  // 7. Contradiction Detection Guard: retrieved passages NEVER override approved definitions
  const contradictions: CognitiveMemoryContradiction[] = [];
  const seenConflictKeys = new Set<string>();

  const authoritativeDefs: Array<{ concept: string; definition: string; citation: string }> = [
    ...glossaryTerms
      .filter((t) => t.status === 'DEFINED')
      .map((t) => ({ concept: t.term, definition: t.definition, citation: t.sourceCitation })),
    ...operationalDefinitions
      .filter((d) => d.status !== 'GAP_UNSPECIFIED')
      .map((d) => ({ concept: d.concept, definition: d.operational_definition, citation: d.source_citation })),
  ];

  for (const def of authoritativeDefs) {
    for (const passage of retrievedPassages) {
      if (detectPassageContradictsDefinition(def.concept, def.definition, passage.snippet)) {
        const key = `${def.concept.toLowerCase()}|${passage.sourceId}`;
        if (seenConflictKeys.has(key)) continue;
        seenConflictKeys.add(key);
        contradictions.push({
          concept: def.concept,
          approvedDefinition: def.definition,
          approvedCitation: def.citation,
          conflictingPassage: passage.snippet,
          conflictingSource: passage.sourceTitle,
          resolutionRequired: true,
        });
      }
    }
  }

  const executionRestricted = scopedStrategy
    ? Boolean(scopedStrategy.executionRestricted ?? computeExecutionRestricted(scopedStrategy))
    : true;

  const summaryParts = [
    `Isolated memory for "${traderName}" (${traderId})`,
    scopedStrategy ? `strategy "${scopedStrategy.name}" v${scopedStrategy.strategyVersion ?? 1}` : 'no active strategy',
    `${glossaryTerms.length} glossary / ${operationalDefinitions.length} opDefs`,
    `${entrySteps.length} entry / ${exitSteps.length} exit step(s)`,
    `${recentCorrections.length} correction(s)`,
    `${retrievedPassages.length} supporting passage(s)`,
  ];
  if (contradictions.length > 0) {
    summaryParts.push(`${contradictions.length} CONTRADICTION(S) flagged for resolution`);
  }

  return {
    traderId,
    traderName,
    strategyId: scopedStrategy?.id,
    strategyName: scopedStrategy?.name,
    strategyVersion: scopedStrategy?.strategyVersion ?? 1,
    isolatedScopeVerified: true,
    semanticMemory: {
      glossaryTerms,
      operationalDefinitions,
    },
    proceduralMemory: {
      executionMode: exec?.execution_mode || 'all_conditions',
      timeframe: scopedStrategy?.timeframe || null,
      htfTimeframe: exec?.htf_timeframe,
      entrySteps,
      exitSteps,
      avoidConditions,
      preEntryChecklist,
      executionRestricted,
    },
    episodicMemory: {
      goldenExamples,
      recentCorrections,
      recentValidations,
      latestBacktestOutcome: matchingBacktest,
    },
    workingMemory: {
      taskObjective: input.query.slice(0, 300),
      activeSymbol: input.symbol,
      activeTimeframe: input.timeframe,
      marketSummary,
      unresolvedGaps,
    },
    retrievedPassages,
    contradictions,
    summary: summaryParts.join(' · '),
  };
}
