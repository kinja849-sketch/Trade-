import { randomUUID } from 'node:crypto';
import type {
  AgentStageNumber,
  CognitiveChannelId,
  ControlledCorrectionProposal,
  ControlledCorrectionRecord,
  CorrectionRootCause,
  DependentArtifactKind,
  OperationalFailureCategory,
  OperationalFailureDiagnosis,
  RecoveryActionKind,
  SharedTechnicalLesson,
  SpecialistAgentId,
  TradingStrategy,
} from '../src/types/trading';
import { buildCanonicalStrategyIR } from '../src/lib/canonicalStrategyIR';
import { auditPineScriptAgainstIR } from './pineAuditor';
import { generateCanonicalPineV6 } from './pineInterpreter';
import { computeStrategyOperationalFingerprint } from './strategyFingerprinter';

const ALL_ARTIFACTS: DependentArtifactKind[] = [
  'canonical_ir',
  'pine_script',
  'visual_indicator',
  'historical_events',
  'execution_tests',
];

// Strictly owner+trader+strategy isolated correction ledger + preserved rollback snapshots
const correctionHistoryStore: ControlledCorrectionRecord[] = [];
const validatedSnapshotsStore = new Map<string, TradingStrategy>(); // `${ownerId}:${strategyId}:v${version}`
const sharedTechnicalLessonsStore: SharedTechnicalLesson[] = [
  {
    id: 'lesson-causality-1',
    category: 'causality',
    lesson: 'Never use future candle bars or barmerge.lookahead_on when confirming structural points.',
    preventiveRule: 'Confirm structural pivots strictly after right-bar completion timestamp.',
    createdAt: '2026-12-29T00:00:00Z',
  },
  {
    id: 'lesson-visual-1',
    category: 'visual_rendering',
    lesson: 'Avoid duplicate structure annotations and pivot-spam rectangles on chart.',
    preventiveRule: 'Deduplicate labels by (timeframe, kind, direction, breakBarTime) and show only qualified zones.',
    createdAt: '2026-12-29T00:00:00Z',
  },
];

export function resetControlledLearningForTests(): void {
  correctionHistoryStore.length = 0;
  validatedSnapshotsStore.clear();
}

export function listControlledCorrections(params: {
  ownerId: string;
  traderId?: string;
  strategyId?: string;
}): ControlledCorrectionRecord[] {
  return correctionHistoryStore.filter(
    (c) =>
      c.ownerId === params.ownerId &&
      (!params.traderId || c.traderId === params.traderId) &&
      (!params.strategyId || c.strategyId === params.strategyId),
  );
}

export function recordSharedTechnicalLesson(lesson: Omit<SharedTechnicalLesson, 'id' | 'createdAt'>): SharedTechnicalLesson {
  const entry: SharedTechnicalLesson = {
    id: `lesson-${randomUUID().slice(0, 8)}`,
    ...lesson,
    createdAt: new Date().toISOString(),
  };
  sharedTechnicalLessonsStore.push(entry);
  return entry;
}

export function listSharedTechnicalLessons(): SharedTechnicalLesson[] {
  return sharedTechnicalLessonsStore.slice();
}

export function getRollbackSnapshot(
  ownerId: string,
  strategyId: string,
  version: number,
): TradingStrategy | null {
  const snap = validatedSnapshotsStore.get(`${ownerId}:${strategyId}:v${version}`);
  return snap ? (JSON.parse(JSON.stringify(snap)) as TradingStrategy) : null;
}

function isProfitDrivenDriftRequest(text: string): boolean {
  const lower = text.toLowerCase();
  const asksOptimization =
    /\b(improve|increase|boost|maximize|optimize)\s+(?:the\s+)?(?:profit(?:ability)?|win\s*rate|returns?|pnl|profit\s+factor)\b|\b(backtest\s+(?:lost|is\s+losing|produced\s+losses)|make\s+it\s+more\s+profitable|change\s+(?:the\s+)?rules?\s+to\s+(?:make\s+money|win\s+more))\b/i.test(
      lower,
    );
  const citesTraderSource =
    /\b(trader\s+(?:actually|teaches|defines|uses|said)|video|pdf|course|timestamp|page\s+\d+|source|methodology)\b/i.test(
      lower,
    );
  return asksOptimization && !citesTraderSource;
}

function classifyRootCause(discrepancyText: string, explicitRootCause?: CorrectionRootCause): {
  rootCause: CorrectionRootCause;
  responsibleAgent: SpecialistAgentId;
  reentryStage: AgentStageNumber;
  invalidatedArtifacts: DependentArtifactKind[];
} {
  const lower = discrepancyText.toLowerCase();
  let rootCause: CorrectionRootCause = explicitRootCause || 'source_interpretation';

  if (!explicitRootCause) {
    if (
      /\b(color|hex|opacity|thickness|line\s+style|dashed|dotted|label\s+text|duplicate\s+label|rectangle\s+color|visual\s+style|font)\b/i.test(
        lower,
      ) &&
      !/\b(bos|choch|entry|exit|stop\s*loss|take\s*profit|liquidity\s+sweep|body\s+close|wick|condition|rule)\b/i.test(
        lower,
      )
    ) {
      rootCause = 'visual_presentation';
    } else if (
      /\b(fill\s+price|slippage|commission|position\s+size|qty|quantity|order\s+execution|intrabar|stop_first|paper\s+order)\b/i.test(
        lower,
      )
    ) {
      rootCause = 'execution_behavior';
    } else if (
      /\b(pine\s*script|formula|calculation|lookahead|repaint|pivot\s+length|atr\s+calc|code\s+bug|off[- ]by[- ]one)\b/i.test(
        lower,
      )
    ) {
      rootCause = 'mathematical_implementation';
    } else {
      rootCause = 'source_interpretation';
    }
  }

  switch (rootCause) {
    case 'visual_presentation':
      return {
        rootCause,
        responsibleAgent: 'pine_engineer',
        reentryStage: '05',
        invalidatedArtifacts: ['visual_indicator'],
      };
    case 'execution_behavior':
      return {
        rootCause,
        responsibleAgent: 'backtest_parity',
        reentryStage: '07',
        invalidatedArtifacts: ['execution_tests'],
      };
    case 'mathematical_implementation':
      return {
        rootCause,
        responsibleAgent: 'pine_engineer',
        reentryStage: '05',
        invalidatedArtifacts: ['pine_script', 'visual_indicator', 'historical_events', 'execution_tests'],
      };
    case 'source_interpretation':
    default:
      return {
        rootCause: 'source_interpretation',
        responsibleAgent: 'methodology_reconstruction',
        reentryStage: '02',
        invalidatedArtifacts: ['canonical_ir', 'pine_script', 'visual_indicator', 'historical_events', 'execution_tests'],
      };
  }
}

function traceAffectedRulesAndCitations(
  strategy: TradingStrategy,
  discrepancyText: string,
): {
  affectedRuleIds: string[];
  affectedConcepts: string[];
  sourceCitations: string[];
  previousInterpretation: string;
} {
  const lower = discrepancyText.toLowerCase();
  const keywords = [
    'bos', 'break of structure', 'choch', 'change of character', 'liquidity', 'sweep',
    'demand', 'supply', 'order block', 'fvg', 'fair value gap', 'stop loss', 'take profit',
    'market structure', 'bias', 'ema', 'rsi', 'session', 'color', 'zone', 'label',
  ].filter((kw) => lower.includes(kw));

  const spec = strategy.compilerSpec;
  const affectedRuleIds: string[] = [];
  const affectedConcepts: string[] = [];
  const sourceCitations = new Set<string>();
  const previousParts: string[] = [];

  const matchesText = (txt: string): boolean => {
    const t = txt.toLowerCase();
    return keywords.length === 0 ? false : keywords.some((kw) => t.includes(kw));
  };

  for (const r of [
    ...(spec?.explicit_entry_rules || []),
    ...(spec?.explicit_exit_rules || []),
    ...(spec?.risk_management_rules || []),
    ...(spec?.avoid_conditions || []),
  ]) {
    if (matchesText(r.description)) {
      affectedRuleIds.push(r.id);
      if (r.source_citation) sourceCitations.add(r.source_citation);
      previousParts.push(`[${r.id}] ${r.description}`);
    }
  }

  for (const def of spec?.operational_definitions || []) {
    if (matchesText(`${def.concept} ${def.operational_definition}`)) {
      affectedConcepts.push(def.concept);
      if (def.source_citation) sourceCitations.add(def.source_citation);
      previousParts.push(`[Def:${def.concept}] ${def.operational_definition}`);
    }
  }

  for (const vs of spec?.visual_style || []) {
    if (matchesText(`${vs.element} ${vs.label}`)) {
      affectedConcepts.push(`visual:${vs.element}`);
      if (vs.source_citation) sourceCitations.add(vs.source_citation);
      previousParts.push(`[Visual:${vs.element}] ${vs.color_hex} ${vs.line_style}`);
    }
  }

  if (affectedRuleIds.length === 0 && affectedConcepts.length === 0) {
    affectedRuleIds.push('E1');
    previousParts.push(strategy.entryRules[0] || strategy.methodology);
  }

  return {
    affectedRuleIds: Array.from(new Set(affectedRuleIds)),
    affectedConcepts: Array.from(new Set(affectedConcepts)),
    sourceCitations: Array.from(sourceCitations),
    previousInterpretation: previousParts.join(' | ').slice(0, 600),
  };
}

/**
 * Controlled Learning Brain — Step 1: Diagnose Discrepancy & Propose Evidence-Backed Correction
 * (Sections 3 & 30):
 * Traces rule IDs, original source citations, root cause, responsible specialist agent,
 * and exact selective artifact invalidation map. Refuses profit-driven distortion of a
 * trader's original methodology unless explicitly forked as an experimental version.
 */
export function diagnoseAndProposeCorrection(params: {
  ownerId: string;
  strategy: TradingStrategy;
  discrepancyDescription: string;
  proposedCorrectionText: string;
  explicitRootCause?: CorrectionRootCause;
  allowExperimentalFork?: boolean;
}): ControlledCorrectionProposal {
  const { ownerId, strategy, discrepancyDescription, proposedCorrectionText } = params;
  const fromVersion = Math.max(1, strategy.strategyVersion ?? 1);
  const traderId = strategy.traderId || 'unassigned-trader';

  const profitDrift = isProfitDrivenDriftRequest(`${discrepancyDescription} ${proposedCorrectionText}`);
  const traced = traceAffectedRulesAndCitations(strategy, `${discrepancyDescription} ${proposedCorrectionText}`);
  const routing = classifyRootCause(
    `${discrepancyDescription} ${proposedCorrectionText}`,
    params.explicitRootCause,
  );
  const preservedArtifacts = ALL_ARTIFACTS.filter((a) => !routing.invalidatedArtifacts.includes(a));

  return {
    proposalId: `cprop-${randomUUID().slice(0, 10)}`,
    ownerId,
    traderId,
    strategyId: strategy.id,
    fromVersion,
    scope: 'trader_isolated',
    rootCause: routing.rootCause,
    responsibleAgent: routing.responsibleAgent,
    reentryStage: routing.reentryStage,
    affectedRuleIds: traced.affectedRuleIds,
    affectedConcepts: traced.affectedConcepts,
    sourceCitations: traced.sourceCitations,
    previousInterpretation: traced.previousInterpretation,
    proposedInterpretation: proposedCorrectionText.trim(),
    invalidatedArtifacts: routing.invalidatedArtifacts,
    preservedArtifacts,
    requiresExperimentalFork: profitDrift,
    blockedReason:
      profitDrift && !params.allowExperimentalFork
        ? 'Refused automatic mutation of original trader methodology solely to improve historical profitability. Create an explicitly labeled experimental strategy version instead.'
        : undefined,
    createdAt: new Date().toISOString(),
  };
}

export interface ApplyControlledCorrectionInput {
  ownerId: string;
  strategy: TradingStrategy;
  proposal: ControlledCorrectionProposal;
  patch: {
    updatedOperationalDefinitions?: Array<{ concept: string; operational_definition: string; source_citation: string }>;
    updatedVisualStyle?: Array<{
      element: string;
      label: string;
      color_hex: string;
      line_style: 'solid' | 'dashed' | 'dotted';
      marker_shape: string;
      source_citation: string;
    }>;
    updatedEntryRules?: string[];
    updatedExitRules?: string[];
    updatedCompilerSpec?: TradingStrategy['compilerSpec'];
  };
  verifyDownstream?: boolean;
}

/**
 * Controlled Learning Brain — Step 2: Apply Approved Correction with Selective Re-Verification
 * & Safe Rollback Preservation (Sections 30 & 31):
 * - Preserves the previously validated working strategy snapshot BEFORE applying changes.
 * - Rejects unapproved profit-driven mutations.
 * - Re-verifies ONLY affected downstream artifacts (e.g., visual-only changes verify operationalHash
 *   remained untouched without regenerating Pine execution logic; rule changes recompile + audit Pine).
 * - Never declares a failed fix verified; preserves rollback availability cleanly.
 */
export function applyControlledCorrection(input: ApplyControlledCorrectionInput): {
  applied: boolean;
  updatedStrategy: TradingStrategy;
  record: ControlledCorrectionRecord;
} {
  const { ownerId, strategy, proposal, patch } = input;
  const fromVersion = Math.max(1, strategy.strategyVersion ?? 1);
  const toVersion = fromVersion + 1;
  const nowIso = new Date().toISOString();

  // Preserve previously validated working strategy snapshot for safe rollback (Section 31)
  const snapshotKey = `${ownerId}:${strategy.id}:v${fromVersion}`;
  if (!validatedSnapshotsStore.has(snapshotKey)) {
    validatedSnapshotsStore.set(snapshotKey, JSON.parse(JSON.stringify(strategy)) as TradingStrategy);
  }

  // Hard governance block: never distort original methodology purely for backtest profitability
  if (proposal.blockedReason) {
    const blockedRecord: ControlledCorrectionRecord = {
      id: `ccorr-${randomUUID().slice(0, 10)}`,
      proposalId: proposal.proposalId,
      ownerId,
      traderId: proposal.traderId,
      strategyId: strategy.id,
      fromVersion,
      toVersion: fromVersion,
      scope: proposal.scope,
      rootCause: proposal.rootCause,
      responsibleAgent: proposal.responsibleAgent,
      reentryStage: proposal.reentryStage,
      affectedRuleIds: proposal.affectedRuleIds,
      sourceCitations: proposal.sourceCitations,
      previousInterpretation: proposal.previousInterpretation,
      correctedInterpretation: proposal.proposedInterpretation,
      invalidatedArtifacts: [],
      preservedArtifacts: ALL_ARTIFACTS.slice(),
      verificationStatus: 'BLOCKED_PROFIT_DRIFT',
      verificationSummary: proposal.blockedReason,
      rollbackAvailable: true,
      createdAt: nowIso,
    };
    correctionHistoryStore.unshift(blockedRecord);
    return { applied: false, updatedStrategy: strategy, record: blockedRecord };
  }

  const prevFp = computeStrategyOperationalFingerprint(strategy);
  const nextSpec = patch.updatedCompilerSpec
    ? JSON.parse(JSON.stringify(patch.updatedCompilerSpec))
    : strategy.compilerSpec
      ? JSON.parse(JSON.stringify(strategy.compilerSpec))
      : undefined;

  if (nextSpec && patch.updatedOperationalDefinitions?.length) {
    const existingDefs = Array.isArray(nextSpec.operational_definitions)
      ? [...nextSpec.operational_definitions]
      : [];
    for (const upd of patch.updatedOperationalDefinitions) {
      const idx = existingDefs.findIndex(
        (d: { concept: string }) => d.concept.toLowerCase() === upd.concept.toLowerCase(),
      );
      const nextItem = {
        concept: upd.concept,
        operational_definition: upd.operational_definition,
        source_citation: upd.source_citation,
        status: 'EXPLICIT' as const,
      };
      if (idx >= 0) existingDefs[idx] = nextItem;
      else existingDefs.push(nextItem);
    }
    nextSpec.operational_definitions = existingDefs;
  }

  if (nextSpec && patch.updatedVisualStyle?.length) {
    nextSpec.visual_style = patch.updatedVisualStyle.slice();
  }

  const candidate: TradingStrategy = {
    ...strategy,
    strategyVersion: toVersion,
    correctionCount: (strategy.correctionCount ?? 0) + 1,
    entryRules: patch.updatedEntryRules ?? strategy.entryRules,
    exitRules: patch.updatedExitRules ?? strategy.exitRules,
    compilerSpec: nextSpec,
    updatedAt: nowIso,
  };

  let verified = true;
  let verificationSummary = '';
  let newSpecFingerprint: string | undefined;

  // Selective verification based strictly on invalidatedArtifacts
  if (proposal.rootCause === 'visual_presentation') {
    const nextFp = computeStrategyOperationalFingerprint(candidate);
    if (nextFp.operationalHash !== prevFp.operationalHash) {
      verified = false;
      verificationSummary =
        'Visual-only correction unexpectedly mutated executable operationalHash; rejected to protect trading rules.';
    } else {
      verificationSummary =
        'Verified visual-only correction: visual presentation updated while operationalHash & executable rules remained 100% preserved.';
    }
    newSpecFingerprint = prevFp.operationalHash;
  } else if (
    input.verifyDownstream !== false &&
    (proposal.invalidatedArtifacts.includes('pine_script') ||
      proposal.invalidatedArtifacts.includes('canonical_ir'))
  ) {
    const ir = buildCanonicalStrategyIR(candidate);
    newSpecFingerprint = ir.specFingerprint;
    if (ir.blocked) {
      verified = false;
      verificationSummary = `Corrected strategy failed Canonical IR validation: ${ir.blockedReasons.join('; ')}`;
    } else {
      const pineRes = generateCanonicalPineV6(candidate);
      const audit = auditPineScriptAgainstIR(pineRes.pineCode, pineRes.ir);
      if (!audit.passed || pineRes.blocked) {
        verified = false;
        verificationSummary = `Corrected Pine Script failed independent code audit (${audit.status}): ${audit.findings[0]?.message || pineRes.blockedReasons.join('; ')}`;
      } else {
        candidate.pineScript = pineRes.pineCode;
        verificationSummary = `Selective re-verification PASSED (${proposal.invalidatedArtifacts.join(', ')} regenerated; Pine v6 audit ${audit.status}; spec ${ir.specFingerprint.slice(0, 12)}).`;
      }
    }
  } else {
    verificationSummary = `Correction applied targeting ${proposal.invalidatedArtifacts.join(', ')}.`;
  }

  const record: ControlledCorrectionRecord = {
    id: `ccorr-${randomUUID().slice(0, 10)}`,
    proposalId: proposal.proposalId,
    ownerId,
    traderId: proposal.traderId,
    strategyId: strategy.id,
    fromVersion,
    toVersion: verified ? toVersion : fromVersion,
    scope: proposal.scope,
    rootCause: proposal.rootCause,
    responsibleAgent: proposal.responsibleAgent,
    reentryStage: proposal.reentryStage,
    affectedRuleIds: proposal.affectedRuleIds,
    sourceCitations: proposal.sourceCitations,
    previousInterpretation: proposal.previousInterpretation,
    correctedInterpretation: proposal.proposedInterpretation,
    invalidatedArtifacts: proposal.invalidatedArtifacts,
    preservedArtifacts: proposal.preservedArtifacts,
    verificationStatus: verified ? 'VERIFIED' : 'VERIFICATION_FAILED',
    verificationSummary,
    rollbackAvailable: true,
    previousSpecFingerprint: prevFp.operationalHash,
    newSpecFingerprint,
    createdAt: nowIso,
  };

  if (verified) {
    candidate.correctionHistory = [
      ...(candidate.correctionHistory || []),
      {
        id: record.id,
        ownerId,
        strategyId: strategy.id,
        traderId: proposal.traderId,
        fromVersion,
        toVersion,
        note: `${proposal.proposedInterpretation} [${proposal.rootCause}]`,
        category: 'user_revision',
        createdAt: nowIso,
      },
    ];
    validatedSnapshotsStore.set(`${ownerId}:${strategy.id}:v${toVersion}`, JSON.parse(JSON.stringify(candidate)) as TradingStrategy);
  }

  correctionHistoryStore.unshift(record);
  // On verification failure, do NOT destroy working validated strategy — return original strategy cleanly!
  return {
    applied: verified,
    updatedStrategy: verified ? candidate : strategy,
    record,
  };
}

/**
 * Error Recognition & Autonomous Recovery Classifier (Section 31):
 * Classifies operational failures by originating intelligence channel, separates permanent
 * failures from transient retryable failures, enforces bounded retries, and prescribes the
 * exact recovery action without fabricating success.
 */
export function classifyOperationalFailure(params: {
  error: unknown;
  attemptCount?: number;
  stage?: string;
}): OperationalFailureDiagnosis {
  const msg = params.error instanceof Error ? params.error.message : String(params.error || '');
  const lower = msg.toLowerCase();
  const attempts = Math.max(1, params.attemptCount ?? 1);

  const decide = (
    category: OperationalFailureCategory,
    originatingChannel: CognitiveChannelId,
    isPermanent: boolean,
    maxRetriesAllowed: number,
    recoveryAction: RecoveryActionKind,
    explanation: string,
  ): OperationalFailureDiagnosis => ({
    category,
    originatingChannel,
    isPermanent,
    retryRecommended: !isPermanent && attempts <= maxRetriesAllowed,
    maxRetriesAllowed,
    recoveryAction: !isPermanent && attempts <= maxRetriesAllowed ? 'controlled_retry' : recoveryAction,
    explanation,
  });

  if (/429|resource_exhausted|rate limit|timeout|etimedout|econnreset|503|502|504|temporarily unavailable/i.test(lower)) {
    return decide(
      'interrupted_processing',
      'source_intelligence',
      false,
      2,
      'preserve_unresolved',
      'Transient API/network interruption detected; bounded backoff retry allowed before preserving checkpointed state.',
    );
  }
  if (/thumbnail_only|metadata_only|0s duration|private video|inaccessible|no transcript/i.test(lower)) {
    return decide(
      'incomplete_evidence',
      'source_intelligence',
      true,
      0,
      'retrieve_evidence',
      'Source evidence is incomplete or inaccessible; retrying the same request will not fix missing evidence — supply full source or supplemental transcript.',
    );
  }
  if (/json|unexpected token|malformed|empty response|schema/i.test(lower)) {
    return decide(
      'malformed_output',
      'methodology',
      false,
      1,
      'targeted_reconstruction',
      'Structured artifact output was malformed; retry once with strict JSON schema, then route to targeted reconstruction.',
    );
  }
  if (/unsupported|moon_phase|cannot be implemented|unknown condition/i.test(lower)) {
    return decide(
      'unsupported_condition',
      'strategy_engineering',
      true,
      0,
      'user_clarification',
      'Strategy requires an analytical primitive not supported deterministically; block silent substitution and disclose limitation.',
    );
  }
  if (/repaint|lookahead|varip|audit failed|causality/i.test(lower)) {
    return decide(
      'compilation_audit',
      'independent_verification',
      true,
      0,
      'code_correction',
      'Independent code audit detected causality/repaint violation; route back to Pine Engineering Agent for targeted code correction.',
    );
  }
  if (/stale|insufficient bars|market data unavailable|no candles/i.test(lower)) {
    return decide(
      'missing_market_data',
      'analytical_market',
      false,
      1,
      'execution_reconfiguration',
      'Validated market data is stale or missing; suspend execution without synthetic prices until fresh candles arrive.',
    );
  }
  if (/parity|discrepancy|mismatch|drift/i.test(lower)) {
    return decide(
      'execution_inconsistency',
      'independent_verification',
      true,
      0,
      'execution_reconfiguration',
      'Behavioral parity discrepancy detected between canonical engine and Pine evaluation; block verified status until reconciled.',
    );
  }
  if (/drawing|screenshot|coordinate|visual/i.test(lower)) {
    return decide(
      'chart_mapping',
      'visual_intelligence',
      true,
      0,
      'targeted_reconstruction',
      'Visual rendering or coordinate anchor discrepancy detected; route back to Visual Intelligence Brain.',
    );
  }

  return decide(
    'code_generation',
    'strategy_engineering',
    true,
    0,
    'preserve_unresolved',
    `Unclassified operational failure (${msg.slice(0, 160)}); preserve unresolved state rather than continuing as verified.`,
  );
}
