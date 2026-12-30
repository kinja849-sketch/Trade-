/**
 * Phase P5 — Controlled Learning, Backward Correction Routing & Error
 * Recognition Brain (Sections 3, 30, and 31) Deterministic Acceptance Tests.
 */
import assert from 'node:assert/strict';
import {
  applyControlledCorrection,
  classifyOperationalFailure,
  diagnoseAndProposeCorrection,
  getRollbackSnapshot,
  listControlledCorrections,
  listSharedTechnicalLessons,
  recordSharedTechnicalLesson,
  resetControlledLearningForTests,
} from '../server/controlledLearning';
import { computeStrategyOperationalFingerprint } from '../server/strategyFingerprinter';
import type { TradingStrategy } from '../src/types/trading';

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}`);
    console.error('        ', err instanceof Error ? err.message : err);
  }
}

function makeValidatedStrategy(): TradingStrategy {
  return {
    id: 'strat-p5-bos',
    ownerId: 'user-p5',
    docId: 'doc-p5',
    traderId: 'trd-p5-smart',
    traderName: 'Smart Risk',
    name: 'Smart Risk BOS & EMA Strategy',
    sourceLabel: 'Smart Risk Course',
    methodology: 'EMA Crossover with BOS Confirmation',
    timeframe: '1h',
    preferredSymbols: ['FX_IDC:EURUSD'],
    preferredSessions: ['london', 'new_york'],
    engineType: 'ema_crossover',
    params: {
      fastPeriod: 5,
      slowPeriod: 12,
      rsiPeriod: 14,
      rsiOverbought: 70,
      rsiOversold: 30,
      stopLossAtrMult: 1.5,
      takeProfitRr: 2,
      riskPerTradePct: 1,
    },
    entryRules: ['Confirm EMA(5) crosses above EMA(12) with bullish BOS.'],
    exitRules: ['1.5x ATR stop loss, 1:2 R:R take profit.'],
    description: 'Validated baseline strategy for controlled learning tests.',
    isActive: true,
    strategyVersion: 1,
    approvalStatus: 'APPROVED',
    executionRestricted: false,
    compilerSpec: {
      explicit_entry_rules: [
        { id: 'E1', description: 'Confirm EMA(5) crosses EMA(12) with BOS.', source_citation: 'Video 04:15', status: 'EXPLICIT' },
      ],
      explicit_exit_rules: [
        { id: 'X1', description: 'Take profit at 1:2 R:R.', source_citation: 'Video 09:00', status: 'EXPLICIT' },
      ],
      risk_management_rules: [
        { id: 'R1', description: 'Stop loss at 1.5x ATR.', source_citation: 'Video 08:30', status: 'EXPLICIT' },
      ],
      avoid_conditions: [],
      pre_entry_checklist: [],
      risk_reward_ratio: '1:2',
      unspecified_rules: [],
      golden_examples: [],
      visual_style: [
        {
          element: 'Supply Zone',
          label: 'Supply',
          color_hex: '#FF0000',
          line_style: 'solid',
          marker_shape: 'rectangle',
          source_citation: 'Video 06:00',
        },
      ],
      operational_definitions: [
        {
          concept: 'BOS',
          operational_definition: 'Wick break above swing high',
          source_citation: 'Video 04:15',
          status: 'EXPLICIT',
        },
      ],
      evidence_profile: {
        access_level: 'document_full',
        is_complete: true,
        has_transcript: true,
        transcript_chars: 1500,
        has_storyboard: false,
        frame_count: 0,
        keyframe_count: 0,
        has_chapters: false,
        has_user_notes: false,
        citation_coverage_pct: 100,
        timestamp_citations_found: 4,
        limitations: [],
        verification_note: 'Complete spec.',
      },
      parameter_origins: {
        stop_loss_rule: 'source_derived',
        take_profit_rule: 'source_derived',
        risk_reward_ratio: 'source_derived',
        session_filter: 'user_configured',
        timeframe: 'source_derived',
      },
      executable_logic: {
        direction: 'both',
        execution_mode: 'all_conditions',
        session_filter: ['london', 'new_york'],
        indicators: [
          { type: 'ema', period: 5, source_citation: 'Video 04:15' },
          { type: 'ema', period: 12, source_citation: 'Video 04:15' },
        ],
        long_conditions: [
          { type: 'ema_cross_up', label: 'EMA 5/12 Up', fast: 5, slow: 12, source_citation: 'Video 04:15' },
        ],
        short_conditions: [
          { type: 'ema_cross_down', label: 'EMA 5/12 Down', fast: 5, slow: 12, source_citation: 'Video 04:15' },
        ],
        stop_loss_rule: { mode: 'atr_multiple', value: 1.5, description: '1.5x ATR', source_citation: 'Video 08:30' },
        take_profit_rule: { mode: 'fixed_rr', value: 2.0, description: '1:2 R:R', source_citation: 'Video 09:00' },
        fidelity_status: 'EXACT_COMPILED',
        missing_details: [],
      },
    },
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

async function main() {
  console.log('\n=== Phase P5: Controlled Learning, Backward Correction & Error Recognition Tests ===\n');
  resetControlledLearningForTests();

  const strat = makeValidatedStrategy();

  // 1. Governance: refuses unapproved profit-driven distortion of trader methodology
  await test('(30.1) Blocks automatic rule mutation motivated solely by backtest losses / profitability', () => {
    const proposal = diagnoseAndProposeCorrection({
      ownerId: 'user-p5',
      strategy: strat,
      discrepancyDescription: 'The backtest produced losses and low win rate.',
      proposedCorrectionText: 'Change the rules to boost profitability and maximize win rate.',
    });
    assert.equal(proposal.requiresExperimentalFork, true);
    assert.ok(proposal.blockedReason && proposal.blockedReason.includes('experimental'));

    const res = applyControlledCorrection({
      ownerId: 'user-p5',
      strategy: strat,
      proposal,
      patch: { updatedEntryRules: ['Invented high-win-rate filter'] },
    });
    assert.equal(res.applied, false);
    assert.equal(res.record.verificationStatus, 'BLOCKED_PROFIT_DRIFT');
    assert.equal(res.updatedStrategy.strategyVersion, 1, 'Original strategy version must remain untouched');
  });

  // 2. Visual-only correction selectively invalidates ONLY visual_indicator and preserves operationalHash
  await test('(30.2) Visual-only correction invalidates only visual_indicator and preserves operationalHash', () => {
    const prevFp = computeStrategyOperationalFingerprint(strat);
    const proposal = diagnoseAndProposeCorrection({
      ownerId: 'user-p5',
      strategy: strat,
      discrepancyDescription: 'The Supply Zone rectangle color hex is wrong on the chart.',
      proposedCorrectionText: 'Update Supply Zone rectangle color to #F8D7DA dashed.',
    });
    assert.equal(proposal.rootCause, 'visual_presentation');
    assert.deepEqual(proposal.invalidatedArtifacts, ['visual_indicator']);
    assert.ok(proposal.preservedArtifacts.includes('canonical_ir'));
    assert.ok(proposal.preservedArtifacts.includes('execution_tests'));

    const res = applyControlledCorrection({
      ownerId: 'user-p5',
      strategy: strat,
      proposal,
      patch: {
        updatedVisualStyle: [
          {
            element: 'Supply Zone',
            label: 'Supply',
            color_hex: '#F8D7DA',
            line_style: 'dashed',
            marker_shape: 'rectangle',
            source_citation: 'Video 06:00',
          },
        ],
      },
    });
    assert.equal(res.applied, true);
    assert.equal(res.record.verificationStatus, 'VERIFIED');
    assert.equal(res.updatedStrategy.strategyVersion, 2);
    const nextFp = computeStrategyOperationalFingerprint(res.updatedStrategy);
    assert.equal(nextFp.operationalHash, prevFp.operationalHash, 'Executable operationalHash must remain identical');
    assert.notEqual(nextFp.visualHash, prevFp.visualHash, 'Visual hash must reflect updated color');
  });

  // 3. Structural BOS source-interpretation correction re-verifies Pine v6 & preserves rollback snapshot
  await test('(30.3) Source-interpretation BOS correction regenerates & audits Pine v6 and isolates to trader', () => {
    const proposal = diagnoseAndProposeCorrection({
      ownerId: 'user-p5',
      strategy: strat,
      discrepancyDescription: 'BOS is incorrectly marking wick breaks instead of candle body close.',
      proposedCorrectionText: 'According to Video 04:15, BOS requires a confirmed candle body close beyond the protected high.',
    });
    assert.equal(proposal.rootCause, 'source_interpretation');
    assert.equal(proposal.responsibleAgent, 'methodology_reconstruction');
    assert.equal(proposal.reentryStage, '02');
    assert.ok(proposal.affectedRuleIds.includes('E1'));
    assert.ok(proposal.sourceCitations.includes('Video 04:15'));
    assert.ok(proposal.invalidatedArtifacts.includes('pine_script'));

    const res = applyControlledCorrection({
      ownerId: 'user-p5',
      strategy: strat,
      proposal,
      patch: {
        updatedOperationalDefinitions: [
          {
            concept: 'BOS',
            operational_definition: 'Confirmed candle body close beyond protected swing high/low.',
            source_citation: 'Video 04:15',
          },
        ],
      },
    });
    assert.equal(res.applied, true);
    assert.equal(res.record.verificationStatus, 'VERIFIED');
    assert.ok(res.updatedStrategy.pineScript && res.updatedStrategy.pineScript.includes('//@version=6'));

    // Trader isolation on correction history
    const traderACorrs = listControlledCorrections({ ownerId: 'user-p5', traderId: 'trd-p5-smart' });
    const traderBCorrs = listControlledCorrections({ ownerId: 'user-p5', traderId: 'trd-unrelated' });
    assert.ok(traderACorrs.length >= 2);
    assert.equal(traderBCorrs.length, 0, 'Trader A corrections must NEVER leak into Trader B');

    // Rollback snapshot of v1 preserved intact
    const v1Snap = getRollbackSnapshot('user-p5', strat.id, 1);
    assert.ok(v1Snap && v1Snap.strategyVersion === 1);
  });

  // 4. Failed revision verification preserves working validated strategy cleanly (Section 31)
  await test('(31.1) Failed downstream verification blocks corrupted revision and preserves working v1 strategy', () => {
    const proposal = diagnoseAndProposeCorrection({
      ownerId: 'user-p5',
      strategy: strat,
      discrepancyDescription: 'Update stop loss calculation formula.',
      proposedCorrectionText: 'Use unsupported stop_loss_rule mode.',
      explicitRootCause: 'mathematical_implementation',
    });
    const brokenSpec = JSON.parse(JSON.stringify(strat.compilerSpec));
    brokenSpec.executable_logic.stop_loss_rule = {
      mode: 'UNSPECIFIED',
      value: 0,
      description: 'Broken stop',
      source_citation: 'UNSPECIFIED',
    };

    const res = applyControlledCorrection({
      ownerId: 'user-p5',
      strategy: strat,
      proposal,
      patch: { updatedCompilerSpec: brokenSpec },
    });
    assert.equal(res.applied, false);
    assert.equal(res.record.verificationStatus, 'VERIFICATION_FAILED');
    assert.equal(res.record.rollbackAvailable, true);
    assert.equal(res.updatedStrategy.strategyVersion, 1, 'Working validated strategy must NOT be destroyed on failed revision');
  });

  // 5. Error Recognition Brain classifies permanent vs transient failures with bounded retries
  await test('(31.2) Error Recognition Brain separates permanent vs transient errors and bounds retries', () => {
    const transient1 = classifyOperationalFailure({ error: '429 RESOURCE_EXHAUSTED rate limit', attemptCount: 1 });
    assert.equal(transient1.isPermanent, false);
    assert.equal(transient1.retryRecommended, true);
    assert.equal(transient1.recoveryAction, 'controlled_retry');

    const transientExhausted = classifyOperationalFailure({ error: '429 RESOURCE_EXHAUSTED rate limit', attemptCount: 4 });
    assert.equal(transientExhausted.retryRecommended, false, 'Retries must stay strictly bounded');
    assert.equal(transientExhausted.recoveryAction, 'preserve_unresolved');

    const permanentEvidence = classifyOperationalFailure({ error: 'thumbnail_only video access — no transcript', attemptCount: 1 });
    assert.equal(permanentEvidence.category, 'incomplete_evidence');
    assert.equal(permanentEvidence.isPermanent, true);
    assert.equal(permanentEvidence.retryRecommended, false, 'Must NEVER retry permanent evidence failure');
    assert.equal(permanentEvidence.recoveryAction, 'retrieve_evidence');

    const auditErr = classifyOperationalFailure({ error: 'Pine code audit failed: barmerge.lookahead_on repaint detected' });
    assert.equal(auditErr.category, 'compilation_audit');
    assert.equal(auditErr.recoveryAction, 'code_correction');

    // Shared technical lessons stay separate from trader-specific corrections
    const lesson = recordSharedTechnicalLesson({
      category: 'execution_parity',
      lesson: 'Ensure intrabar ambiguity uses conservative stop_first across all engines.',
      preventiveRule: 'Lock intrabarAmbiguity to stop_first unless explicitly overridden.',
    });
    assert.ok(listSharedTechnicalLessons().some((l) => l.id === lesson.id));
  });

  console.log(`\n=== Phase P5 Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
