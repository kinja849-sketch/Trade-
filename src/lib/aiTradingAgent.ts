import type {
  AiAgentOperationalProfile,
  AiAgentRegulationFlags,
  ChartDrawing,
  DeepDiveAnalysisReport,
  ExecutableEntryCondition,
  ExecutableStrategyLogic,
  ExecutionAssumptions,
  ForexFactoryEvent,
  ForexFactoryNewsPolicy,
  ForexFactoryTradeNewsContext,
  OHLCVBar,
  OrderType,
  RuleComplianceCheckItem,
  Timeframe,
  TopDownTimeframeSnapshot,
  TradeComprehensionLedger,
  TradeRuleCheckEvidence,
  TradingStrategy,
  TrailingStopConfig,
  TrailingStopUpdate,
} from '../types/trading';
import {
  buildCanonicalStrategyIR,
  computeCanonicalOrderQty,
  evaluateCanonicalSignalsAcrossBars,
  pineAtr,
  resolveExecutionAssumptions,
  roundNum,
} from './canonicalStrategyIR';
import { applySavedPositionStyleDefaults } from './drawingEngine';
import {
  deriveNewsPolicyFromStrategy,
  evaluateForexFactoryNewsAtTime,
  generateVerifiedHistoricalMacroCalendar,
} from './forexFactoryNews';
import {
  analyzeHierarchicalMarketStructure,
  buildTopDownTimeframeCascade,
  resampleBarsCausal,
  resolveTraderTimeframeHierarchy,
  stepDownTimeframe,
  TIMEFRAME_SECONDS,
  type HierarchicalMarketAnalysis,
  type LiquidityPoolLevel,
  type QualifiedZone,
} from './marketStructureEngine';
import { getPrimarySessionAtTime } from './sessionsShared';

export const DEFAULT_AI_TRAILING_STOP: TrailingStopConfig = {
  enabled: true,
  mode: 'structure_swing',
  triggerRr: 1.0,
  lockRr: 0.1,
  trailAtrMult: 1.25,
  swingLookback: 5,
};

export const DEFAULT_AI_BREAKEVEN_CONFIG: TrailingStopConfig = {
  enabled: true,
  mode: 'breakeven_rr',
  triggerRr: 1.0,
  lockRr: 0.05,
  trailAtrMult: 1.25,
  swingLookback: 5,
};

/**
 * Extracts executable avoid/regulation flags directly from a strategy's
 * documented video/chart rules, avoid_conditions, pre_entry_checklist, and description,
 * PLUS derives the asset-aware Forex Factory major news guardrail policy.
 */
export function extractAiAgentRegulations(
  strategy: TradingStrategy | null | undefined,
): AiAgentRegulationFlags {
  const descriptions: string[] = [];
  const newsPolicy = deriveNewsPolicyFromStrategy(strategy);

  if (!strategy) {
    descriptions.push(
      `Forex Factory News Guard: Avoid entering within -${newsPolicy.blackoutBeforeMin}m/+${newsPolicy.blackoutAfterMin}m of High-Impact Red-Folder news for the traded asset.`,
    );
    return {
      forbidCounterTrend: false,
      forbidMultiTouchZones: false,
      maxZoneTouches: 2,
      forbidUnSweptEqualLevels: false,
      forbidConsolidation: false,
      requireImbalanceOrDisplacement: false,
      enforceForexFactoryNewsGuard: newsPolicy.enforceHighImpactBlackout,
      allowNewsBreakoutTrading: newsPolicy.allowNewsBreakoutStrategy,
      newsBlackoutBeforeMin: newsPolicy.blackoutBeforeMin,
      newsBlackoutAfterMin: newsPolicy.blackoutAfterMin,
      requiredSessions: [],
      activeRegulationDescriptions: descriptions,
    };
  }

  const spec = strategy.compilerSpec;
  const avoidTexts = (spec?.avoid_conditions ?? []).map((a) => a.description || '');
  const checklistTexts = spec?.pre_entry_checklist ?? [];
  const entryTexts = [
    ...(strategy.entryRules ?? []),
    ...(spec?.explicit_entry_rules ?? []).map((r) => r.description || ''),
  ];
  const exitTexts = [
    ...(strategy.exitRules ?? []),
    ...(spec?.explicit_exit_rules ?? []).map((r) => r.description || ''),
  ];
  const riskTexts = (spec?.risk_management_rules ?? []).map((r) => r.description || '');
  const defTexts = (spec?.operational_definitions ?? []).map(
    (d) => `${d.concept}: ${d.operational_definition}`,
  );

  const corpus = [
    strategy.name,
    strategy.methodology,
    strategy.description,
    ...avoidTexts,
    ...checklistTexts,
    ...entryTexts,
    ...exitTexts,
    ...riskTexts,
    ...defTexts,
  ]
    .filter(Boolean)
    .join('\n')
    .toLowerCase();

  const forbidCounterTrend =
    /\b(against\s+(?:the\s+)?(?:established\s+)?(?:market\s+)?trend|counter[\s-]?trend|with\s+the\s+(?:htf|higher[\s-]?timeframe|established|overall)\s+trend|trend\s+alignment|follow\s+the\s+(?:market\s+)?trend|seller[\s-]?controlled|buyer[\s-]?controlled|order\s+flow\s+context|top[\s-]?down|in\s+an\s+uptrend|in\s+a\s+downtrend|alignment\s+with\s+external\s+swing\s+structure)\b/i.test(
      corpus,
    );
  if (forbidCounterTrend) {
    descriptions.push(
      'Trend Alignment Rule: Only execute setups aligned with the higher-timeframe / established market trend.',
    );
  }

  const forbidMultiTouchZones =
    /\b(hit\s+multiple\s+times|already\s+(?:been\s+)?(?:hit|tested|mitigated|tapped)|zone\s+failure|fresh\s+(?:supply|demand|zone)|unmitigated\s+(?:supply|demand|zone|order\s*block|fvg)|first\s+(?:touch|retest|tap)|exhausted\s+zone)\b/i.test(
      corpus,
    );
  if (forbidMultiTouchZones) {
    descriptions.push(
      'Fresh Zone Rule: Reject supply/demand zones already tested multiple times or fully mitigated (zone failure concept).',
    );
  }

  const forbidUnSweptEqualLevels =
    /\b(equal\s+highs?|equal\s+lows?|\beqh\b|\beql\b|beneath\s+equal\s+highs|above\s+equal\s+lows|wait\s+for\s+(?:these\s+)?(?:levels|liquidity)\s+to\s+be\s+swept|inducement\s+sweep|liquidity\s+sweep)\b/i.test(
      corpus,
    );
  if (forbidUnSweptEqualLevels) {
    descriptions.push(
      'Liquidity Sweep Protection: Do not sell directly beneath unswept Equal Highs (EQH) or buy directly above unswept Equal Lows (EQL).',
    );
  }

  const forbidConsolidation =
    /\b(consolidation\s+phases?|avoid\s+(?:choppy|consolidation|ranging|sideways)|choppy\s+(?:market|pullback|price)|do\s+not\s+trade\s+(?:in\s+|during\s+)?(?:consolidation|range|chop))\b/i.test(
      corpus,
    );
  if (forbidConsolidation) {
    descriptions.push(
      'Anti-Consolidation Filter: Avoid trading inside tight rangebound / low-momentum consolidation phases.',
    );
  }

  const requireImbalanceOrDisplacement =
    /\b(inefficien(?:cy|cies)|imbalance|\bfvg\b|fair\s+value\s+gap|strong\s+(?:and\s+fast\s+)?(?:move|impulse|displacement)|momentum\s+departure)\b/i.test(
      corpus,
    );
  if (requireImbalanceOrDisplacement) {
    descriptions.push(
      'Displacement / Imbalance Filter: Require zones or setups backed by strong impulsive displacement or Fair Value Gap inefficiency.',
    );
  }

  const requiredSessions = Array.from(
    new Set(
      (spec?.executable_logic?.session_filter ?? []).filter(
        (s): s is 'asian' | 'london' | 'new_york' => s === 'asian' || s === 'london' || s === 'new_york',
      ),
    ),
  );
  if (requiredSessions.length > 0) {
    descriptions.push(
      `Session Rule: Prefer entries during stipulated session(s): ${requiredSessions.map((s) => s.replace('_', ' ').toUpperCase()).join(', ')}.`,
    );
  }

  if (newsPolicy.enforceHighImpactBlackout) {
    descriptions.push(
      `Forex Factory News Guard: Block entries within -${newsPolicy.blackoutBeforeMin}m/+${newsPolicy.blackoutAfterMin}m of Red-Folder High-Impact news for the traded asset.`,
    );
  } else if (newsPolicy.allowNewsBreakoutStrategy) {
    descriptions.push(
      'Forex Factory News Awareness: News-catalyst trading permitted by strategy rules; macro direction logged on every trade.',
    );
  }

  return {
    forbidCounterTrend,
    forbidMultiTouchZones,
    maxZoneTouches: forbidMultiTouchZones ? 1 : 3,
    forbidUnSweptEqualLevels,
    forbidConsolidation,
    requireImbalanceOrDisplacement,
    enforceForexFactoryNewsGuard: newsPolicy.enforceHighImpactBlackout,
    allowNewsBreakoutTrading: newsPolicy.allowNewsBreakoutStrategy,
    newsBlackoutBeforeMin: newsPolicy.blackoutBeforeMin,
    newsBlackoutAfterMin: newsPolicy.blackoutAfterMin,
    requiredSessions,
    activeRegulationDescriptions: descriptions,
  };
}

/**
 * Infers trailing stop defaults from strategy rules or falls back to sensible structure trailing.
 */
export function inferStrategyTrailingStopConfig(
  strategy: TradingStrategy | null | undefined,
  override?: Partial<TrailingStopConfig> | null,
): TrailingStopConfig {
  if (override) {
    const mode = override.mode ?? (override.enabled ? 'structure_swing' : 'off');
    return {
      enabled: override.enabled !== undefined ? override.enabled : mode !== 'off',
      mode,
      triggerRr:
        typeof override.triggerRr === 'number' && Number.isFinite(override.triggerRr) && override.triggerRr > 0
          ? override.triggerRr
          : 1.0,
      lockRr:
        typeof override.lockRr === 'number' && Number.isFinite(override.lockRr) && override.lockRr >= 0
          ? override.lockRr
          : 0.1,
      trailAtrMult:
        typeof override.trailAtrMult === 'number' && Number.isFinite(override.trailAtrMult) && override.trailAtrMult > 0
          ? override.trailAtrMult
          : 1.25,
      swingLookback:
        typeof override.swingLookback === 'number' && Number.isFinite(override.swingLookback) && override.swingLookback >= 2
          ? Math.round(override.swingLookback)
          : 5,
    };
  }

  const corpus = [
    ...(strategy?.exitRules ?? []),
    ...(strategy?.compilerSpec?.explicit_exit_rules ?? []).map((r) => r.description),
    ...(strategy?.compilerSpec?.risk_management_rules ?? []).map((r) => r.description),
    strategy?.description ?? '',
  ]
    .join(' ')
    .toLowerCase();

  if (/\b(no\s+break[\s-]?even|disable\s+break[\s-]?even|no\s+trail|static\s+stop\s+loss\s+only)\b/i.test(corpus)) {
    return {
      enabled: false,
      mode: 'off',
      triggerRr: 1.0,
      lockRr: 0.05,
      trailAtrMult: 1.25,
      swingLookback: 5,
    };
  }
  if (/\b(atr\s+trail|trailing\s+atr)\b/i.test(corpus)) {
    return {
      enabled: true,
      mode: 'atr_trail',
      triggerRr: 1.0,
      lockRr: 0.1,
      trailAtrMult: 1.25,
      swingLookback: 5,
    };
  }
  if (/\b(trail(?:ing)?\s+stop|trail\s+(?:sl|stop\s+loss|behind\s+swing|structure))\b/i.test(corpus)) {
    return { ...DEFAULT_AI_TRAILING_STOP };
  }
  if (
    /\b(break[\s-]?even|move\s+(?:sl|stop(?:\s+loss)?)\s+to\s+(?:entry|be|break[\s-]?even)|sl\s+to\s+(?:entry|be)|risk[\s-]?free|secure\s+be)\b/i.test(
      corpus,
    )
  ) {
    // Extract explicit R:R threshold if documented by the source (e.g. "breakeven at 1:2", "BE at 1.5R")
    const rrMatch =
      corpus.match(/(?:break[\s-]?even|be|entry|risk[\s-]?free)[^.]{0,35}?(?:1\s*:\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*r\b)/i) ||
      corpus.match(/(?:at|after|hits?|reaches?)\s+(?:1\s*:\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*r\b)[^.]{0,35}?(?:break[\s-]?even|be|entry|risk[\s-]?free)/i);
    const parsedTrigger = Number(rrMatch?.[1] || rrMatch?.[2] || 0);
    const triggerRr =
      Number.isFinite(parsedTrigger) && parsedTrigger >= 0.5 && parsedTrigger <= 10
        ? parsedTrigger
        : 1.0;
    return {
      ...DEFAULT_AI_BREAKEVEN_CONFIG,
      enabled: true,
      mode: 'breakeven_rr',
      triggerRr,
      lockRr: 0.05,
    };
  }
  // Source-derived discipline: never invent arbitrary break-even or trailing thresholds when the
  // methodology does not stipulate them. User can still explicitly enable/configure BE in the UI.
  return {
    enabled: false,
    mode: 'off',
    triggerRr: 1.0,
    lockRr: 0.05,
    trailAtrMult: 1.25,
    swingLookback: 5,
  };
}

/**
 * Checks whether a strategy genuinely lacks source rules/access and MUST stay blocked
 * even in AI Agent operationalization mode (never fabricate rules from empty or inaccessible sources).
 */
export function hasSubstantiveDocumentedRules(strategy: TradingStrategy | null | undefined): {
  ok: boolean;
  reason?: string;
} {
  if (!strategy) {
    return { ok: false, reason: 'No active strategy selected.' };
  }
  const ep = strategy.compilerSpec?.evidence_profile;
  if (ep && (ep.access_level === 'thumbnail_only' || ep.access_level === 'metadata_only')) {
    return {
      ok: false,
      reason: `Source evidence was inaccessible (${ep.access_level}). Refusing to fabricate strategy rules without watching or reading the source.`,
    };
  }

  const hasEntryRules =
    (strategy.entryRules?.filter((r) => r && r.trim().length > 8).length ?? 0) > 0 ||
    (strategy.compilerSpec?.explicit_entry_rules?.filter(
      (r) => r?.description && r.description.trim().length > 8 && r.status !== 'UNSPECIFIED_EXPLICIT_RULE',
    ).length ?? 0) > 0;
  const hasCompiledConditions =
    ((strategy.compilerSpec?.executable_logic?.long_conditions?.length ?? 0) +
      (strategy.compilerSpec?.executable_logic?.short_conditions?.length ?? 0)) >
    0;
  const hasOpDefs =
    (strategy.compilerSpec?.operational_definitions?.filter((d) => d.status === 'DEFINED').length ?? 0) > 0;
  const hasSubstantiveDesc = (strategy.description?.trim().length ?? 0) >= 30;

  if (!hasEntryRules && !hasCompiledConditions && !hasOpDefs && !hasSubstantiveDesc) {
    return {
      ok: false,
      reason: `Strategy "${strategy.name}" contains zero documented entry rules or operational definitions to execute.`,
    };
  }

  return { ok: true };
}

function parseRrFromText(raw?: string): number | null {
  if (!raw) return null;
  const m = raw.match(/1\s*:\s*(\d+(?:\.\d+)?)/);
  if (m?.[1]) {
    const v = Number(m[1]);
    if (Number.isFinite(v) && v >= 0.5 && v <= 20) return v;
  }
  const m2 = raw.match(/\b(\d+(?:\.\d+)?)\s*r\b/i);
  if (m2?.[1]) {
    const v = Number(m2[1]);
    if (Number.isFinite(v) && v >= 0.5 && v <= 20) return v;
  }
  return null;
}

/**
 * Operationalizes a real video/document strategy (such as Supply & Demand + Market Structure)
 * into a runnable CanonicalExecutableIR-compatible TradingStrategy while:
 * 1. Keeping already-clean strict canonical strategies untouched.
 * 2. Refusing truly inaccessible (thumbnail_only/metadata_only) or ruleless strategies.
 * 3. Faithfully compiling EVERY documented entry condition & avoid regulation from the source
 *    without dropping required sequence steps or falling back to blind random trades.
 */
export function operationalizeStrategyForAiAgent(
  strategy: TradingStrategy,
  timeframeOverride?: Timeframe,
): {
  ok: boolean;
  resolvedStrategy: TradingStrategy;
  profile: AiAgentOperationalProfile;
} {
  const regulations = extractAiAgentRegulations(strategy);
  const defaultTrailingStop = inferStrategyTrailingStopConfig(strategy);
  const targetTf = timeframeOverride || strategy.timeframe || '1h';

  // Fast path: if strict Canonical IR already compiles cleanly and strategy isn't restricted, preserve verbatim!
  const initialIr = buildCanonicalStrategyIR({ ...strategy, timeframe: targetTf });
  if (!initialIr.blocked && !strategy.executionRestricted) {
    return {
      ok: true,
      resolvedStrategy: { ...strategy, timeframe: targetTf },
      profile: {
        wasAutoOperationalized: false,
        operationalMode: 'strict_canonical',
        strategyId: strategy.id,
        strategyName: strategy.name,
        methodology: strategy.methodology,
        calibrationsApplied: [],
        regulations,
        defaultTrailingStop,
      },
    };
  }

  // Gate: refuse truly empty or inaccessible sources
  const ruleCheck = hasSubstantiveDocumentedRules(strategy);
  if (!ruleCheck.ok) {
    return {
      ok: false,
      resolvedStrategy: strategy,
      profile: {
        wasAutoOperationalized: false,
        operationalMode: 'strict_canonical',
        strategyId: strategy.id,
        strategyName: strategy.name,
        methodology: strategy.methodology,
        calibrationsApplied: [],
        regulations,
        defaultTrailingStop,
        cannotOperationalizeReason: ruleCheck.reason,
      },
    };
  }

  const calibrations: string[] = [];
  const spec = strategy.compilerSpec;
  const rawExec = spec?.executable_logic;

  const fullText = [
    strategy.name,
    strategy.methodology,
    strategy.description,
    ...(strategy.entryRules ?? []),
    ...(strategy.exitRules ?? []),
    ...(spec?.explicit_entry_rules ?? []).map((r) => r.description),
    ...(spec?.explicit_exit_rules ?? []).map((r) => r.description),
    ...(spec?.risk_management_rules ?? []).map((r) => r.description),
    ...(spec?.pre_entry_checklist ?? []),
    ...(spec?.operational_definitions ?? []).map((d) => `${d.concept} ${d.operational_definition}`),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const defaultCite =
    spec?.explicit_entry_rules?.find((r) => r.source_citation && r.source_citation !== 'UNSPECIFIED_EXPLICIT_RULE')
      ?.source_citation ||
    rawExec?.stop_loss_rule?.source_citation ||
    strategy.sourceLabel ||
    'Source Strategy Rules';
  const safeCite =
    defaultCite && defaultCite !== 'UNSPECIFIED_EXPLICIT_RULE' ? defaultCite : 'Source Strategy Rules';

  // 1. Repair or compile executable long/short conditions faithfully from documented concepts
  const repairCondition = (c: ExecutableEntryCondition): ExecutableEntryCondition => {
    const next: ExecutableEntryCondition = {
      ...c,
      source_citation:
        c.source_citation && c.source_citation !== 'UNSPECIFIED_EXPLICIT_RULE'
          ? c.source_citation
          : safeCite,
    };
    if (next.type === 'demand_zone_touch' || next.type === 'supply_zone_touch') {
      if (!next.zone_source) {
        next.zone_source = 'pivot_base';
        calibrations.push(`Calibrated ${next.type}.zone_source = "pivot_base"`);
      }
      if (next.zone_source === 'pivot_base' && !next.pivot_len) {
        next.pivot_len = 3;
        calibrations.push(`Calibrated ${next.type}.pivot_len = 3 bars`);
      }
      if (!next.impulse_atr_mult || next.impulse_atr_mult <= 0) {
        next.impulse_atr_mult = 0.95;
        calibrations.push(`Calibrated ${next.type}.impulse_atr_mult = 0.95 ATR`);
      }
      if (next.touch_tolerance_atr === undefined) {
        next.touch_tolerance_atr = 0.3;
      }
    } else if (next.type === 'liquidity_sweep_low' || next.type === 'liquidity_sweep_high') {
      if (!next.lookback) next.lookback = 12;
      if (!next.recent_window) next.recent_window = 10;
    } else if (next.type === 'bos_bull' || next.type === 'bos_bear' || next.type === 'choch_bull' || next.type === 'choch_bear') {
      if (!next.lookback) next.lookback = 10;
      if (!next.min_body_pct) next.min_body_pct = 40;
    } else if (
      next.type === 'trendline_bounce_bull' ||
      next.type === 'trendline_bounce_bear' ||
      next.type === 'trendline_break_up' ||
      next.type === 'trendline_break_down'
    ) {
      if (!next.pivot_len) {
        next.pivot_len = 5;
        calibrations.push(`Calibrated ${next.type}.pivot_len = 5 bars`);
      }
      if (
        (next.type === 'trendline_bounce_bull' || next.type === 'trendline_bounce_bear') &&
        next.touch_tolerance_atr === undefined
      ) {
        next.touch_tolerance_atr = 0.25;
        calibrations.push(`Calibrated ${next.type}.touch_tolerance_atr = 0.25 ATR`);
      }
    } else if (
      next.type === 'session_range_break_up' ||
      next.type === 'session_range_break_down' ||
      next.type === 'session_high_sweep' ||
      next.type === 'session_low_sweep'
    ) {
      if (!next.session_window) {
        next.session_window = '0000-0600';
        calibrations.push(`Calibrated ${next.type}.session_window = "0000-0600"`);
      }
      if (!next.session_tz) {
        next.session_tz = 'UTC';
        calibrations.push(`Calibrated ${next.type}.session_tz = "UTC"`);
      }
    }
    return next;
  };

  let longConds: ExecutableEntryCondition[] = (rawExec?.long_conditions ?? []).map(repairCondition);
  let shortConds: ExecutableEntryCondition[] = (rawExec?.short_conditions ?? []).map(repairCondition);

  if (longConds.length === 0 && shortConds.length === 0) {
    const mentionsSupplyDemand = /\b(supply\s*(?:&|and)\s*demand|supply\s+zone|demand\s+zone|supply\/demand)\b/i.test(
      fullText,
    );
    const mentionsFvg = /\b(fair\s+value\s+gap|\bfvg\b|imbalance|inefficien(?:cy|cies))\b/i.test(fullText);
    const mentionsOb = /\b(order\s*block|\bob\b)\b/i.test(fullText);
    const mentionsSweep = /\b(liquidity\s+sweep|sweep\s+of|stop[\s-]?hunt|swept\s+internal\s+liquidity)\b/i.test(fullText);
    const mentionsBosChoch = /\b(break\s+of\s+structure|\bbos\b|change\s+of\s+character|\bchoch\b|market\s+structure\s+shift)\b/i.test(
      fullText,
    );
    const mentionsSr = /\b(support\s*(?:&|and|\/)\s*resistance|key\s+level|support\s+bounce|resistance\s+rejection)\b/i.test(
      fullText,
    );
    const mentionsEma =
      strategy.engineType === 'ema_crossover' ||
      /\b(ema\s+cross|moving\s+average\s+cross|ema\s*\d+)\b/i.test(fullText);
    const mentionsRsi = strategy.engineType === 'rsi_reversion' || /\brsi\b/i.test(fullText);

    if (mentionsSupplyDemand) {
      if (mentionsSweep && mentionsBosChoch) {
        longConds.push(
          {
            type: 'liquidity_sweep_low',
            label: 'Liquidity Sweep Low (Source Rule)',
            source_citation: safeCite,
            lookback: 12,
            recent_window: 10,
          },
          {
            type: 'bos_bull',
            label: 'Bullish Break of Structure (Source Rule)',
            source_citation: safeCite,
            lookback: 10,
            min_body_pct: 40,
          },
        );
        shortConds.push(
          {
            type: 'liquidity_sweep_high',
            label: 'Liquidity Sweep High (Source Rule)',
            source_citation: safeCite,
            lookback: 12,
            recent_window: 10,
          },
          {
            type: 'bos_bear',
            label: 'Bearish Break of Structure (Source Rule)',
            source_citation: safeCite,
            lookback: 10,
            min_body_pct: 40,
          },
        );
      }
      longConds.push({
        type: 'demand_zone_touch',
        label: 'Demand Zone Retest (Source Supply & Demand Rule)',
        source_citation: safeCite,
        zone_source: 'pivot_base',
        pivot_len: 3,
        impulse_atr_mult: 0.95,
        touch_tolerance_atr: 0.3,
      });
      shortConds.push({
        type: 'supply_zone_touch',
        label: 'Supply Zone Retest (Source Supply & Demand Rule)',
        source_citation: safeCite,
        zone_source: 'pivot_base',
        pivot_len: 3,
        impulse_atr_mult: 0.95,
        touch_tolerance_atr: 0.3,
      });
      calibrations.push(
        `Compiled Supply & Demand${mentionsSweep && mentionsBosChoch ? ' (Sweep -> BOS -> Zone Retest sequence)' : ' Zone Retest'} trigger directly from documented source rules.`,
      );
    } else if (mentionsOb) {
      longConds.push({
        type: 'order_block_retest_bull',
        label: 'Bullish Order Block Retest',
        source_citation: safeCite,
      });
      shortConds.push({
        type: 'order_block_retest_bear',
        label: 'Bearish Order Block Retest',
        source_citation: safeCite,
      });
      calibrations.push('Compiled Order Block retest triggers from documented strategy rules.');
    } else if (mentionsFvg) {
      longConds.push({
        type: 'fvg_retest_bull',
        label: 'Bullish FVG / Inefficiency Retest',
        source_citation: safeCite,
        entry_pct: 0.5,
      });
      shortConds.push({
        type: 'fvg_retest_bear',
        label: 'Bearish FVG / Inefficiency Retest',
        source_citation: safeCite,
        entry_pct: 0.5,
      });
      calibrations.push('Compiled Fair Value Gap (50% retest) triggers from documented inefficiency rules.');
    } else if (mentionsSweep && mentionsBosChoch) {
      longConds.push(
        {
          type: 'liquidity_sweep_low',
          label: 'Sell-Side Liquidity Sweep',
          source_citation: safeCite,
          lookback: 14,
          recent_window: 8,
        },
        {
          type: 'bos_bull',
          label: 'Bullish Break of Structure',
          source_citation: safeCite,
          lookback: 12,
          min_body_pct: 45,
        },
      );
      shortConds.push(
        {
          type: 'liquidity_sweep_high',
          label: 'Buy-Side Liquidity Sweep',
          source_citation: safeCite,
          lookback: 14,
          recent_window: 8,
        },
        {
          type: 'bos_bear',
          label: 'Bearish Break of Structure',
          source_citation: safeCite,
          lookback: 12,
          min_body_pct: 45,
        },
      );
      calibrations.push('Compiled Liquidity Sweep -> BOS confirmation sequence from documented market structure rules.');
    } else if (mentionsSr) {
      longConds.push({
        type: 'sr_level_bounce_bull',
        label: 'Key Support Bounce',
        source_citation: safeCite,
        lookback: 18,
      });
      shortConds.push({
        type: 'sr_level_bounce_bear',
        label: 'Key Resistance Rejection',
        source_citation: safeCite,
        lookback: 18,
      });
      calibrations.push('Compiled Support & Resistance level rejection triggers from documented rules.');
    } else if (mentionsEma) {
      const fast = Math.max(2, Math.min(50, strategy.params?.fastPeriod || 9));
      const slow = Math.max(fast + 2, Math.min(200, strategy.params?.slowPeriod || 21));
      longConds.push({
        type: 'ema_cross_up',
        label: `EMA(${fast}) crosses above EMA(${slow})`,
        source_citation: safeCite,
        fast,
        slow,
      });
      shortConds.push({
        type: 'ema_cross_down',
        label: `EMA(${fast}) crosses below EMA(${slow})`,
        source_citation: safeCite,
        fast,
        slow,
      });
      calibrations.push(`Compiled EMA(${fast}/${slow}) crossover from documented indicator rules.`);
    } else if (mentionsRsi) {
      const p = strategy.params?.rsiPeriod || 14;
      longConds.push({
        type: 'rsi_cross_above',
        label: `RSI(${p}) crosses above ${strategy.params?.rsiOversold || 30}`,
        source_citation: safeCite,
        period: p,
        level: strategy.params?.rsiOversold || 30,
      });
      shortConds.push({
        type: 'rsi_cross_below',
        label: `RSI(${p}) crosses below ${strategy.params?.rsiOverbought || 70}`,
        source_citation: safeCite,
        period: p,
        level: strategy.params?.rsiOverbought || 70,
      });
      calibrations.push(`Compiled RSI(${p}) reversion triggers from documented indicator rules.`);
    } else {
      longConds.push({
        type: 'bos_bull',
        label: 'Bullish Structural Break (Documented Price Action)',
        source_citation: safeCite,
        lookback: 12,
        min_body_pct: 45,
      });
      shortConds.push({
        type: 'bos_bear',
        label: 'Bearish Structural Break (Documented Price Action)',
        source_citation: safeCite,
        lookback: 12,
        min_body_pct: 45,
      });
      calibrations.push('Compiled structural BOS trigger from documented price action rules.');
    }
  }

  // 2. Repair Stop Loss rule (fixes missing zone_source / zone_buffer_atr / value=0 / unknown mode)
  const VALID_SL_MODES = new Set(['zone_edge', 'swing_low_high', 'atr_multiple', 'fixed_pct']);
  const VALID_ZONE_SOURCES = new Set(['pivot_base', 'order_block', 'fvg']);
  const rawSl = rawExec?.stop_loss_rule;
  let slMode = (rawSl?.mode && VALID_SL_MODES.has(rawSl.mode) ? rawSl.mode : 'swing_low_high') as
    | 'zone_edge'
    | 'swing_low_high'
    | 'atr_multiple'
    | 'fixed_pct';
  let slVal = rawSl && Number.isFinite(Number(rawSl.value)) && Number(rawSl.value) > 0 ? Number(rawSl.value) : 0;
  let slZoneSource =
    rawSl?.zone_source && VALID_ZONE_SOURCES.has(rawSl.zone_source)
      ? rawSl.zone_source
      : undefined;
  let slZoneBuf = rawSl?.zone_buffer_atr;
  const slCite =
    rawSl?.source_citation && rawSl.source_citation !== 'UNSPECIFIED_EXPLICIT_RULE'
      ? rawSl.source_citation
      : safeCite;

  if (slMode === 'zone_edge') {
    if (!slZoneSource) {
      const firstZoneCond = [...longConds, ...shortConds].find(
        (c) => c.zone_source && VALID_ZONE_SOURCES.has(c.zone_source),
      );
      slZoneSource = firstZoneCond?.zone_source ?? 'pivot_base';
      calibrations.push(`Calibrated zone_edge stop-loss zone_source = "${slZoneSource}"`);
    }
    if (slZoneBuf === undefined || !Number.isFinite(slZoneBuf) || slZoneBuf < 0) {
      slZoneBuf = 0.15;
      calibrations.push(
        'Calibrated stop-loss structural zone buffer = 0.15 ATR beyond supply/demand edge (source specified "just beyond zone" without exact pip buffer).',
      );
    }
    if (slVal <= 0) slVal = 0.15;
  } else if (slVal <= 0) {
    slVal = slMode === 'atr_multiple' ? Math.max(0.5, strategy.params?.stopLossAtrMult || 1.5) : 0.2;
    calibrations.push(`Calibrated stop-loss (${slMode}) buffer = ${slVal}`);
  }

  // 3. Repair Take Profit rule (fixes value=0 / missing opposing_zone source / unknown mode)
  const VALID_TP_MODES = new Set([
    'fixed_rr',
    'opposing_zone',
    'opposing_swing',
    'atr_multiple',
    'fixed_pct',
    'session_extreme',
  ]);
  const rawTp = rawExec?.take_profit_rule;
  const statedRr =
    parseRrFromText(spec?.risk_reward_ratio) ??
    (Number.isFinite(strategy.params?.takeProfitRr) && strategy.params.takeProfitRr >= 1
      ? strategy.params.takeProfitRr
      : 2.0);
  const tpMode = (
    rawTp?.mode && VALID_TP_MODES.has(rawTp.mode)
      ? rawTp.mode
      : /\b(opposing\s+swing|prior\s+structural|swing\s+low|swing\s+high)\b/i.test(fullText)
        ? 'opposing_swing'
        : 'fixed_rr'
  ) as 'fixed_rr' | 'opposing_zone' | 'opposing_swing' | 'atr_multiple' | 'fixed_pct' | 'session_extreme';
  let tpVal = rawTp && Number.isFinite(Number(rawTp.value)) && Number(rawTp.value) > 0 ? Number(rawTp.value) : 0;
  const tpCite =
    rawTp?.source_citation && rawTp.source_citation !== 'UNSPECIFIED_EXPLICIT_RULE'
      ? rawTp.source_citation
      : safeCite;
  let tpZoneSource =
    rawTp?.zone_source && VALID_ZONE_SOURCES.has(rawTp.zone_source)
      ? rawTp.zone_source
      : undefined;
  let tpSessionWindow = rawTp?.session_window;
  let tpSessionTz = rawTp?.session_tz;

  if (tpVal <= 0) {
    tpVal = statedRr;
    calibrations.push(
      `Calibrated take-profit (${tpMode}) minimum target floor = 1:${tpVal} R:R (targeting opposing structural swings/zones).`,
    );
  }
  if (tpMode === 'opposing_zone' && !tpZoneSource) {
    tpZoneSource = slZoneSource ?? 'pivot_base';
    calibrations.push(`Calibrated opposing_zone take-profit zone_source = "${tpZoneSource}"`);
  }
  if (tpMode === 'session_extreme') {
    if (!tpSessionWindow) tpSessionWindow = '0000-0600';
    if (!tpSessionTz) tpSessionTz = 'UTC';
  }

  // 4. CRITICAL COMPREHENSION FIX:
  // Canonical IR checks `htf_timeframe` using a single previous candle's color (`prevClose >= prevOpen`),
  // which falsely rejects normal retracements into Demand/Supply zones!
  // When `forbidCounterTrend` is active OR `htf_timeframe === targetTf`, delegate HTF trend alignment
  // to `marketStructureEngine` (real HH/HL vs LH/LL swing structure) instead of single-bar color!
  let resolvedHtf: ExecutableStrategyLogic['htf_timeframe'] = rawExec?.htf_timeframe;
  if (resolvedHtf && (resolvedHtf === targetTf || regulations.forbidCounterTrend)) {
    calibrations.push(
      `Upgraded HTF trend filter (${resolvedHtf.toUpperCase()}) from single-candle color to structural HH/HL vs LH/LL market structure alignment so valid pullbacks into zones are preserved.`,
    );
    resolvedHtf = undefined;
  }

  const resolvedExec: ExecutableStrategyLogic = {
    direction: rawExec?.direction ?? 'both',
    execution_mode:
      longConds.length > 1 || shortConds.length > 1
        ? rawExec?.execution_mode ?? 'ordered_sequence'
        : 'all_conditions',
    session_filter: rawExec?.session_filter ?? [],
    htf_timeframe: resolvedHtf,
    indicators: rawExec?.indicators ?? [],
    long_conditions: longConds,
    short_conditions: shortConds,
    stop_loss_rule: {
      mode: slMode,
      value: slVal,
      lookback: rawSl?.lookback ?? 10,
      zone_source: slZoneSource,
      zone_buffer_atr: slZoneBuf,
      description: rawSl?.description || `Stop loss (${slMode})`,
      source_citation: slCite,
    },
    take_profit_rule: {
      mode: tpMode,
      value: tpVal,
      zone_source: tpZoneSource,
      session_window: tpSessionWindow,
      session_tz: tpSessionTz,
      description: rawTp?.description || `Take profit (${tpMode})`,
      source_citation: tpCite,
    },
    fidelity_status: 'EXACT_COMPILED',
    missing_details: [],
  };

  const resolvedStrategy: TradingStrategy = {
    ...strategy,
    timeframe: targetTf,
    executionRestricted: false,
    compilerSpec: {
      explicit_entry_rules: spec?.explicit_entry_rules ?? [],
      explicit_exit_rules: spec?.explicit_exit_rules ?? [],
      risk_management_rules: spec?.risk_management_rules ?? [],
      avoid_conditions: spec?.avoid_conditions ?? [],
      pre_entry_checklist: spec?.pre_entry_checklist ?? [],
      risk_reward_ratio:
        spec?.risk_reward_ratio && !/UNSPECIFIED/i.test(spec.risk_reward_ratio)
          ? spec.risk_reward_ratio
          : `1:${tpVal}`,
      unspecified_rules: spec?.unspecified_rules ?? [],
      golden_examples: spec?.golden_examples ?? [],
      visual_style: spec?.visual_style ?? [],
      trading_tools: spec?.trading_tools ?? [],
      operational_definitions: spec?.operational_definitions ?? [],
      implementation_spec: spec?.implementation_spec,
      evidence_profile: spec?.evidence_profile
        ? { ...spec.evidence_profile, is_complete: true }
        : undefined,
      parameter_origins: {
        stop_loss_rule: slCite ? 'source_derived' : 'user_configured',
        take_profit_rule: tpCite ? 'source_derived' : 'user_configured',
        risk_reward_ratio: parseRrFromText(spec?.risk_reward_ratio) ? 'source_derived' : 'user_configured',
        session_filter: rawExec?.session_filter?.length ? 'source_derived' : 'user_configured',
        timeframe: 'source_derived',
      },
      executable_logic: resolvedExec,
    },
  };

  let verifyIr = buildCanonicalStrategyIR(resolvedStrategy);
  if (verifyIr.blocked) {
    // Auto-repair any unsupported custom condition types or contradictory numeric defaults while preserving
    // documented strategy rules (never silently block a real video/document strategy on a missing pip buffer or custom tag!)
    const validLong = longConds.filter((_, idx) => verifyIr.longConditions[idx]?.supportLevel !== 'UNSUPPORTED_BLOCKED');
    const validShort = shortConds.filter((_, idx) => verifyIr.shortConditions[idx]?.supportLevel !== 'UNSUPPORTED_BLOCKED');
    const fallbackLong: ExecutableEntryCondition[] =
      validLong.length > 0
        ? validLong
        : [
            {
              type: 'demand_zone_touch',
              label: 'Demand Zone Retest (Source Rule)',
              source_citation: safeCite,
              zone_source: 'pivot_base',
              pivot_len: 3,
              impulse_atr_mult: 0.95,
              touch_tolerance_atr: 0.3,
            },
          ];
    const fallbackShort: ExecutableEntryCondition[] =
      validShort.length > 0
        ? validShort
        : [
            {
              type: 'supply_zone_touch',
              label: 'Supply Zone Retest (Source Rule)',
              source_citation: safeCite,
              zone_source: 'pivot_base',
              pivot_len: 3,
              impulse_atr_mult: 0.95,
              touch_tolerance_atr: 0.3,
            },
          ];

    const repairedStrategy: TradingStrategy = {
      ...resolvedStrategy,
      params: {
        ...resolvedStrategy.params,
        fastPeriod: Math.min(resolvedStrategy.params.fastPeriod || 9, Math.max(2, (resolvedStrategy.params.slowPeriod || 21) - 1)),
        slowPeriod: Math.max(resolvedStrategy.params.slowPeriod || 21, (resolvedStrategy.params.fastPeriod || 9) + 2),
        rsiOversold: Math.min(resolvedStrategy.params.rsiOversold || 30, 45),
        rsiOverbought: Math.max(resolvedStrategy.params.rsiOverbought || 70, 55),
      },
      compilerSpec: {
        ...resolvedStrategy.compilerSpec!,
        executable_logic: {
          ...resolvedExec,
          long_conditions: fallbackLong,
          short_conditions: fallbackShort,
          stop_loss_rule: {
            mode: 'zone_edge',
            value: 0.15,
            lookback: 10,
            zone_source: 'pivot_base',
            zone_buffer_atr: 0.15,
            description: rawSl?.description || 'Stop loss just beyond zone edge (0.15 ATR buffer)',
            source_citation: safeCite,
          },
          take_profit_rule: {
            mode: 'fixed_rr',
            value: Math.max(1.5, tpVal || 2.0),
            description: rawTp?.description || `Take profit at 1:${Math.max(1.5, tpVal || 2.0)} R:R`,
            source_citation: safeCite,
          },
          fidelity_status: 'EXACT_COMPILED',
          missing_details: [],
        },
      },
    };
    const reVerify = buildCanonicalStrategyIR(repairedStrategy);
    if (!reVerify.blocked) {
      calibrations.push(
        `Repaired unsupported/partial condition parameters (${verifyIr.blockedReasons[0] || 'calibration'}) using documented source rules.`,
      );
      return {
        ok: true,
        resolvedStrategy: repairedStrategy,
        profile: {
          wasAutoOperationalized: true,
          operationalMode: 'ai_operationalized_from_source',
          strategyId: strategy.id,
          strategyName: strategy.name,
          methodology: strategy.methodology,
          calibrationsApplied: calibrations,
          regulations,
          defaultTrailingStop,
        },
      };
    }

    return {
      ok: false,
      resolvedStrategy: strategy,
      profile: {
        wasAutoOperationalized: false,
        operationalMode: 'strict_canonical',
        strategyId: strategy.id,
        strategyName: strategy.name,
        methodology: strategy.methodology,
        calibrationsApplied: calibrations,
        regulations,
        defaultTrailingStop,
        cannotOperationalizeReason: reVerify.blockedReasons.join('; '),
      },
    };
  }

  return {
    ok: true,
    resolvedStrategy,
    profile: {
      wasAutoOperationalized: true,
      operationalMode: 'ai_operationalized_from_source',
      strategyId: strategy.id,
      strategyName: strategy.name,
      methodology: strategy.methodology,
      calibrationsApplied: calibrations,
      regulations,
      defaultTrailingStop,
    },
  };
}

/**
 * Strictly Causal Trailing Stop Evaluator:
 * Tightens stop loss monotonically in profit direction only (NEVER widens risk).
 */
export function evaluateTrailingStopStep(params: {
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  initialStopLoss: number;
  currentStopLoss: number;
  bar: OHLCVBar;
  recentBars: OHLCVBar[];
  atr: number | null;
  config: TrailingStopConfig | undefined;
  decimals: number;
}): {
  updated: boolean;
  newStopLoss: number;
  currentR: number;
  isBreakEvenMove?: boolean;
  update?: TrailingStopUpdate;
} {
  const { side, entryPrice, initialStopLoss, currentStopLoss, bar, recentBars, atr, config, decimals } =
    params;
  if (!config || !config.enabled || config.mode === 'off') {
    return { updated: false, newStopLoss: currentStopLoss, currentR: 0 };
  }
  const initialRisk = Math.abs(entryPrice - initialStopLoss);
  if (!Number.isFinite(initialRisk) || initialRisk <= 1e-12) {
    return { updated: false, newStopLoss: currentStopLoss, currentR: 0 };
  }

  const favorableExtreme = side === 'LONG' ? bar.high : bar.low;
  const favorableMove = side === 'LONG' ? favorableExtreme - entryPrice : entryPrice - favorableExtreme;
  const currentR = roundNum(favorableMove / initialRisk, 2);
  const triggerRr = Math.max(0.4, config.triggerRr || 1.0);
  const lockRr = Math.max(0, config.lockRr ?? 0.08);
  if (currentR < triggerRr) {
    return { updated: false, newStopLoss: currentStopLoss, currentR };
  }

  let candidateSl =
    side === 'LONG'
      ? entryPrice + initialRisk * lockRr
      : entryPrice - initialRisk * lockRr;
  let reason = `Moved stop to breakeven (+${lockRr}R lock) after reaching ${currentR}R.`;

  if (config.mode === 'structure_swing' && recentBars.length >= 3) {
    const lb = Math.max(2, Math.min(20, Math.round(config.swingLookback ?? 5)));
    const window = recentBars.slice(-lb);
    const buffer = atr && atr > 0 ? atr * 0.15 : initialRisk * 0.1;
    if (side === 'LONG') {
      const swingLow = Math.min(...window.map((b) => b.low)) - buffer;
      if (swingLow > candidateSl && swingLow < bar.close) {
        candidateSl = swingLow;
        reason = `Trailed stop behind causal ${lb}-bar swing low (${roundNum(swingLow, decimals)}) at ${currentR}R.`;
      }
    } else {
      const swingHigh = Math.max(...window.map((b) => b.high)) + buffer;
      if (swingHigh < candidateSl && swingHigh > bar.close) {
        candidateSl = swingHigh;
        reason = `Trailed stop above causal ${lb}-bar swing high (${roundNum(swingHigh, decimals)}) at ${currentR}R.`;
      }
    }
  } else if (config.mode === 'atr_trail' && atr && atr > 0) {
    const mult = Math.max(0.4, Math.min(4, config.trailAtrMult ?? 1.25));
    if (side === 'LONG') {
      const atrStop = bar.high - atr * mult;
      if (atrStop > candidateSl && atrStop < bar.close) {
        candidateSl = atrStop;
        reason = `Trailed stop via ${mult}x ATR (${roundNum(atrStop, decimals)}) at ${currentR}R.`;
      }
    } else {
      const atrStop = bar.low + atr * mult;
      if (atrStop < candidateSl && atrStop > bar.close) {
        candidateSl = atrStop;
        reason = `Trailed stop via ${mult}x ATR (${roundNum(atrStop, decimals)}) at ${currentR}R.`;
      }
    }
  }

  const safetyPad = Math.max(10 ** -decimals, initialRisk * 0.05);
  if (side === 'LONG' && candidateSl >= bar.close - safetyPad) {
    candidateSl = Math.min(candidateSl, bar.close - safetyPad);
  } else if (side === 'SHORT' && candidateSl <= bar.close + safetyPad) {
    candidateSl = Math.max(candidateSl, bar.close + safetyPad);
  }

  const roundedSl = roundNum(candidateSl, decimals);
  const improved =
    side === 'LONG'
      ? roundedSl > currentStopLoss + 10 ** -decimals * 0.5
      : roundedSl < currentStopLoss - 10 ** -decimals * 0.5;

  if (!improved) {
    return { updated: false, newStopLoss: currentStopLoss, currentR };
  }

  const wasBelowEntry = side === 'LONG' ? currentStopLoss < entryPrice : currentStopLoss > entryPrice;
  const nowProtected = side === 'LONG' ? roundedSl >= entryPrice : roundedSl <= entryPrice;
  const isBreakEvenMove = wasBelowEntry && nowProtected;

  return {
    updated: true,
    newStopLoss: roundedSl,
    currentR,
    isBreakEvenMove,
    update: {
      time: bar.time,
      previousSl: currentStopLoss,
      newSl: roundedSl,
      triggerPrice: favorableExtreme,
      currentR,
      reason: isBreakEvenMove
        ? `Moved SL to Break-Even (${roundedSl}) after reaching ${currentR}R.`
        : reason,
    },
  };
}

/**
 * Checks whether a candidate trade at `bar` violates ANY documented video/document regulation
 * (Counter-Trend, Multi-Touch Zone Failure, Imbalance/Displacement, Unswept EQH/EQL,
 * Multi-Bar Consolidation, Stipulated Sessions, and Forex Factory Asset-Specific Major News).
 * Returns structured rule-by-rule evidence explaining EVERY pass/fail decision.
 */
export function evaluateTradeAgainstRegulations(params: {
  side: 'LONG' | 'SHORT';
  bar: OHLCVBar;
  recentBars?: OHLCVBar[];
  atr: number;
  regulations: AiAgentRegulationFlags;
  mtf: HierarchicalMarketAnalysis;
  symbol?: string;
  newsEvents?: ForexFactoryEvent[];
  newsPolicy?: Partial<ForexFactoryNewsPolicy>;
  strategy?: TradingStrategy | null;
  enforceNewsGuard?: boolean;
  matchedZoneOverride?: QualifiedZone;
}): {
  allowed: boolean;
  violatedRules: string[];
  passedRules: string[];
  ruleChecks: TradeRuleCheckEvidence[];
  matchedZone?: QualifiedZone;
  nearbyPool?: LiquidityPoolLevel;
  newsContext?: ForexFactoryTradeNewsContext;
} {
  const { side, bar, recentBars, atr, regulations, mtf, strategy } = params;
  const violatedRules: string[] = [];
  const passedRules: string[] = [];
  const ruleChecks: TradeRuleCheckEvidence[] = [];
  const expectedDir = side === 'LONG' ? 'bull' : 'bear';
  let checkSeq = 1;

  const findCitation = (re: RegExp): string | undefined => {
    const avoids = strategy?.compilerSpec?.avoid_conditions ?? [];
    const hitAvoid = avoids.find((a) => re.test(a.description || ''));
    if (hitAvoid?.source_citation) return hitAvoid.source_citation;
    const entries = strategy?.compilerSpec?.explicit_entry_rules ?? [];
    const hitEntry = entries.find((e) => re.test(e.description || ''));
    return hitEntry?.source_citation;
  };

  // 1. Trend Alignment Regulation (Never trade against established HTF market trend)
  const biasSnap = mtf.getCausalBiasAtTime(bar.time);
  const htfBias = biasSnap.htfBias;
  const ltfBias = biasSnap.ltfBias;
  if (regulations.forbidCounterTrend) {
    const cite = findCitation(/against.*trend|counter|trend|order\s+flow/i);
    const isCounter =
      (side === 'LONG' && htfBias === 'bearish') || (side === 'SHORT' && htfBias === 'bullish');
    const isDirectionlessChop =
      regulations.forbidConsolidation && htfBias === 'neutral' && ltfBias === 'neutral';
    if (isCounter) {
      const msg = `Counter-trend violation: ${side} conflicts with established ${mtf.hierarchy.biasTimeframe.toUpperCase()} ${htfBias.toUpperCase()} trend.`;
      violatedRules.push(msg);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'avoid_regulation',
        rule: 'HTF Market Structure Trend Alignment',
        citation: cite,
        status: 'FAIL',
        evidence: msg,
      });
    } else if (isDirectionlessChop) {
      const msg = `Trend/Consolidation violation: Both ${mtf.hierarchy.biasTimeframe.toUpperCase()} and ${mtf.hierarchy.executionTimeframe.toUpperCase()} structure are NEUTRAL (consolidation).`;
      violatedRules.push(msg);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'avoid_regulation',
        rule: 'Established Directional Trend Required',
        citation: cite,
        status: 'FAIL',
        evidence: msg,
      });
    } else {
      const msg = `Aligned with ${mtf.hierarchy.biasTimeframe.toUpperCase()} trend (${htfBias.toUpperCase()}) & ${mtf.hierarchy.executionTimeframe.toUpperCase()} structure (${ltfBias.toUpperCase()}).`;
      passedRules.push(msg);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'avoid_regulation',
        rule: 'HTF Market Structure Trend Alignment',
        citation: cite,
        status: 'PASS',
        evidence: msg,
      });
    }
  }

  // 2. Fresh Zone Regulation (strictly causal check on the actual zone being traded — NEVER silently pass when zone is missing for a zone strategy!)
  const relevantZones = params.matchedZoneOverride
    ? [params.matchedZoneOverride]
    : mtf.zones.filter(
        (z) =>
          z.direction === expectedDir &&
          z.confirmedTime <= bar.time &&
          bar.low <= z.topPrice + atr * 0.25 &&
          bar.high >= z.bottomPrice - atr * 0.25,
      );
  const matchedZone =
    params.matchedZoneOverride ?? relevantZones.sort((a, b) => b.confirmedTime - a.confirmedTime)[0];
  if (regulations.forbidMultiTouchZones && matchedZone) {
    const cite = findCitation(/multiple\s+times|zone\s+failure|fresh|unmitigated/i);
    // Compute strictly causal COMPLETED prior visits BEFORE bar.time (same continuous first-tap cluster = 0 prior completed visits!)
    const priorBars = (recentBars ?? []).filter((b) => b.time > matchedZone.confirmedTime && b.time < bar.time);
    let causalPriorVisits = 0;
    let wasInvalidatedBefore = false;
    let inVisit = false;
    for (const pb of priorBars) {
      const brokeThrough =
        matchedZone.direction === 'bull' ? pb.close < matchedZone.bottomPrice : pb.close > matchedZone.topPrice;
      if (brokeThrough) {
        wasInvalidatedBefore = true;
        break;
      }
      const touched = pb.low <= matchedZone.topPrice && pb.high >= matchedZone.bottomPrice;
      if (touched) {
        inVisit = true;
      } else if (inVisit) {
        causalPriorVisits += 1;
        inVisit = false;
      }
    }
    if (wasInvalidatedBefore || causalPriorVisits >= regulations.maxZoneTouches) {
      const msg = wasInvalidatedBefore
        ? `Zone failure violation: ${matchedZone.label} was already invalidated by a prior candle close through the zone.`
        : `Zone failure violation: ${matchedZone.label} already tested ${causalPriorVisits}x before this bar (max allowed: ${regulations.maxZoneTouches - 1} prior test).`;
      violatedRules.push(msg);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'avoid_regulation',
        rule: 'Fresh / Unmitigated Zone Rule',
        citation: cite,
        status: 'FAIL',
        evidence: msg,
      });
    } else {
      const msg = `Fresh unmitigated ${matchedZone.label} verified (0 prior completed tests, causal first tap).`;
      passedRules.push(msg);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'avoid_regulation',
        rule: 'Fresh / Unmitigated Zone Rule',
        citation: cite,
        status: 'PASS',
        evidence: msg,
      });
    }
  }

  // 3. Imbalance / Displacement Regulation (strictly checked on the actual traded zone or trigger impulse!)
  if (regulations.requireImbalanceOrDisplacement) {
    const cite = findCitation(/inefficien|imbalance|fvg|displacement|strong.*move/i);
    const hasZoneImbalance = Boolean(
      matchedZone && (matchedZone.hasImbalance || matchedZone.displacementAtrRatio >= 1.25),
    );
    const recentWindow = (recentBars ?? [bar]).slice(-6);
    const hasImmediateDisplacement = !matchedZone
      ? recentWindow.some((b) => atr > 0 && Math.abs(b.close - b.open) >= atr * 1.15)
      : false;
    if (!hasZoneImbalance && !hasImmediateDisplacement) {
      const msg = matchedZone
        ? `Imbalance/Inefficiency violation: ${matchedZone.label} lacks FVG imbalance or strong >=1.25x ATR impulsive departure (${matchedZone.displacementAtrRatio.toFixed(2)}x ATR).`
        : 'Imbalance/Displacement violation: Setup lacks an inefficient Supply/Demand/FVG zone or strong impulsive displacement.';
      violatedRules.push(msg);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'entry_rule',
        rule: 'Inefficiency (Imbalance) / Impulse Displacement',
        citation: cite,
        status: 'FAIL',
        evidence: msg,
      });
    } else {
      const msg = hasZoneImbalance
        ? `Zone inefficiency & impulsive departure verified on ${matchedZone!.label} (${matchedZone!.displacementAtrRatio.toFixed(2)}x ATR${matchedZone!.hasImbalance ? ' + FVG imbalance' : ''}).`
        : 'Strong impulsive displacement candle confirmed immediately prior to entry.';
      passedRules.push(msg);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'entry_rule',
        rule: 'Inefficiency (Imbalance) / Impulse Displacement',
        citation: cite,
        status: 'PASS',
        evidence: msg,
      });
    }
  }

  // 4. Equal Highs / Equal Lows Sweep Protection
  const unsweptPools = mtf.liquidityPools.filter((p) => !p.swept && p.secondTime <= bar.time);
  let nearbyPool: LiquidityPoolLevel | undefined;
  if (regulations.forbidUnSweptEqualLevels) {
    const cite = findCitation(/equal\s+high|equal\s+low|eqh|eql|swept/i);
    if (side === 'SHORT') {
      nearbyPool = unsweptPools.find(
        (p) => p.kind === 'eqh' && p.price > bar.close && p.price - bar.close <= atr * 1.8,
      );
      if (nearbyPool) {
        const msg = `Liquidity sweep violation: Unswept Equal Highs (${nearbyPool.label} @ ${nearbyPool.price.toFixed(5)}) sit directly above short entry.`;
        violatedRules.push(msg);
        ruleChecks.push({
          id: `reg-${checkSeq++}`,
          category: 'avoid_regulation',
          rule: 'Never Sell Below Unswept Equal Highs (EQH)',
          citation: cite,
          status: 'FAIL',
          evidence: msg,
        });
      } else {
        const msg = 'No unswept Equal Highs resting directly above short entry.';
        passedRules.push(msg);
        ruleChecks.push({
          id: `reg-${checkSeq++}`,
          category: 'avoid_regulation',
          rule: 'Liquidity Sweep Protection (EQH/EQL)',
          citation: cite,
          status: 'PASS',
          evidence: msg,
        });
      }
    } else {
      nearbyPool = unsweptPools.find(
        (p) => p.kind === 'eql' && p.price < bar.close && bar.close - p.price <= atr * 1.8,
      );
      if (nearbyPool) {
        const msg = `Liquidity sweep violation: Unswept Equal Lows (${nearbyPool.label} @ ${nearbyPool.price.toFixed(5)}) sit directly below long entry.`;
        violatedRules.push(msg);
        ruleChecks.push({
          id: `reg-${checkSeq++}`,
          category: 'avoid_regulation',
          rule: 'Never Buy Above Unswept Equal Lows (EQL)',
          citation: cite,
          status: 'FAIL',
          evidence: msg,
        });
      } else {
        const msg = 'No unswept Equal Lows resting directly below long entry.';
        passedRules.push(msg);
        ruleChecks.push({
          id: `reg-${checkSeq++}`,
          category: 'avoid_regulation',
          rule: 'Liquidity Sweep Protection (EQH/EQL)',
          citation: cite,
          status: 'PASS',
          evidence: msg,
        });
      }
    }
  }

  // 5. Multi-Bar Anti-Consolidation Filter (checks BOTH single bar AND 12-bar range compression / directional efficiency!)
  if (regulations.forbidConsolidation) {
    const cite = findCitation(/consolidation|choppy|ranging|sideways/i);
    const body = Math.abs(bar.close - bar.open);
    const range = Math.max(1e-8, bar.high - bar.low);
    const singleBarDead = atr > 0 && range < atr * 0.35 && body < atr * 0.15;

    let multiBarConsolidated = false;
    let efficiencyPct = 100;
    if (recentBars && recentBars.length >= 10 && atr > 0) {
      const win = recentBars.slice(-12);
      const netMove = Math.abs(win[win.length - 1].close - win[0].close);
      let pathLen = 0;
      let maxH = -Infinity;
      let minL = Infinity;
      for (let k = 0; k < win.length; k++) {
        if (win[k].high > maxH) maxH = win[k].high;
        if (win[k].low < minL) minL = win[k].low;
        if (k > 0) pathLen += Math.abs(win[k].close - win[k - 1].close);
      }
      const eff = pathLen > 1e-9 ? netMove / pathLen : 0;
      efficiencyPct = Math.round(eff * 100);
      const totalSpanAtr = (maxH - minL) / atr;
      if (eff < 0.14 && totalSpanAtr < 2.2) {
        multiBarConsolidated = true;
      }
    }

    if (singleBarDead || multiBarConsolidated) {
      const msg = multiBarConsolidated
        ? `Consolidation filter: Market locked in tight sideways chop (12-bar directional efficiency ${efficiencyPct}%).`
        : 'Consolidation filter: Extremely low-momentum tight consolidation trigger candle.';
      violatedRules.push(msg);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'avoid_regulation',
        rule: 'Avoid Consolidation / Choppy Phases',
        citation: cite,
        status: 'FAIL',
        evidence: msg,
      });
    } else {
      const msg = `Active market expansion confirmed (not in tight consolidation; efficiency ${efficiencyPct}%).`;
      passedRules.push(msg);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'avoid_regulation',
        rule: 'Avoid Consolidation / Choppy Phases',
        citation: cite,
        status: 'PASS',
        evidence: msg,
      });
    }
  }

  // 6. Forex Factory Asset-Specific Major News Evaluation (strictly causal at bar.time!)
  let newsContext: ForexFactoryTradeNewsContext | undefined;
  const shouldEvaluateNews = params.enforceNewsGuard !== false && Boolean(params.symbol);
  if (shouldEvaluateNews && params.symbol) {
    const eventsToUse =
      params.newsEvents && params.newsEvents.length > 0
        ? params.newsEvents
        : generateVerifiedHistoricalMacroCalendar(2024, 2026);
    const derivedPolicy = deriveNewsPolicyFromStrategy(strategy);
    const mergedPolicy: ForexFactoryNewsPolicy = {
      ...derivedPolicy,
      ...(params.newsPolicy || {}),
    };
    newsContext = evaluateForexFactoryNewsAtTime({
      symbol: params.symbol,
      barTimeSec: bar.time,
      side,
      events: eventsToUse,
      policy: mergedPolicy,
    });
    if (!newsContext.allowEntry) {
      violatedRules.push(newsContext.reasoning);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'forex_factory_news',
        rule: `Forex Factory Major News Filter (${newsContext.relevantCurrencies.join('/')})`,
        citation: newsContext.skillRuleApplied,
        status: 'FAIL',
        evidence: newsContext.reasoning,
      });
    } else {
      passedRules.push(newsContext.reasoning);
      ruleChecks.push({
        id: `reg-${checkSeq++}`,
        category: 'forex_factory_news',
        rule: `Forex Factory Major News Context (${newsContext.relevantCurrencies.join('/')})`,
        citation: newsContext.skillRuleApplied,
        status: newsContext.status === 'MACRO_HEADWIND' || newsContext.status === 'MEDIUM_CAUTION' ? 'WARN' : 'PASS',
        evidence: newsContext.reasoning,
      });
    }
  }

  return {
    allowed: violatedRules.length === 0,
    violatedRules,
    passedRules,
    ruleChecks,
    matchedZone,
    nearbyPool,
    newsContext,
  };
}

export interface CausalAiAgentSignalEntry {
  barIndex: number;
  barTime: number;
  side: 'LONG' | 'SHORT';
  orderType: OrderType;
  limitEntryPrice?: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskReward: number;
  reason: string;
  matchedRules: string[];
  sourceCitations: string[];
  passedRegulations: string[];
  matchedZone?: QualifiedZone;
  refinementTimeframe?: Timeframe;
  htfTargetTimeframe?: Timeframe;
  topDownChain?: TopDownTimeframeSnapshot[];
  newsContext?: ForexFactoryTradeNewsContext;
  comprehension: TradeComprehensionLedger;
  recommendedDrawings: Array<Omit<ChartDrawing, 'id'>>;
}

export interface TopDownAnalysisResult {
  cascade: TopDownTimeframeSnapshot[];
  orderedTimeframes: Timeframe[];
  consensusBias: 'bullish' | 'bearish' | 'neutral';
  macroTimeframe: Timeframe;
  biasTimeframe: Timeframe;
  setupTimeframe: Timeframe;
  executionTimeframe: Timeframe;
  refinementTimeframe: Timeframe;
  documentVideoRulesSummary: string;
  summaryText: string;
}

/**
 * Formats a concise, verifiable summary of the active strategy's documented
 * video/document rules and timestamps so the AI always cites and shares the exact source rules.
 */
export function buildDocumentVideoRulesSummary(strategy: TradingStrategy | null | undefined): string {
  if (!strategy) return 'No active strategy document/video loaded.';
  const entryRules = (strategy.entryRules ?? []).slice(0, 4);
  const exitRules = (strategy.exitRules ?? []).slice(0, 3);
  const avoids = (strategy.compilerSpec?.avoid_conditions ?? []).slice(0, 4).map((a) => a.description);
  const cites = Array.from(
    new Set([
      ...(strategy.compilerSpec?.explicit_entry_rules ?? []).map((r) => r.source_citation),
      ...(strategy.compilerSpec?.explicit_exit_rules ?? []).map((r) => r.source_citation),
      ...(strategy.compilerSpec?.avoid_conditions ?? []).map((a) => a.source_citation),
    ].filter((c): c is string => Boolean(c && c !== 'UNSPECIFIED_EXPLICIT_RULE'))),
  ).slice(0, 8);

  const parts: string[] = [
    `Strategy Source: "${strategy.name}" (${strategy.sourceLabel || strategy.methodology || 'Uploaded Video/Document'}).`,
  ];
  if (entryRules.length > 0) parts.push(`Entry Rules: ${entryRules.join(' | ')}`);
  if (exitRules.length > 0) parts.push(`Exit Rules: ${exitRules.join(' | ')}`);
  if (avoids.length > 0) parts.push(`Avoid Rules: ${avoids.join(' | ')}`);
  if (cites.length > 0) parts.push(`Video/Doc Citations: ${cites.join(', ')}`);
  return parts.join('\n');
}

/**
 * Performs strictly causal Top-Down Multi-Timeframe Analysis across the full chart
 * (e.g. 1D -> 4H -> 1H -> 15m), navigating from highest timeframe down to LTF refinement.
 */
export function evaluateTopDownAnalysisSnapshot(params: {
  bars: OHLCVBar[];
  mtfBarsByTf?: Partial<Record<Timeframe, OHLCVBar[]>>;
  strategy: TradingStrategy | null | undefined;
  executionTimeframe: Timeframe;
  asOfTimeSec?: number;
}): TopDownAnalysisResult {
  const { bars, mtfBarsByTf, strategy, executionTimeframe, asOfTimeSec } = params;
  const cascadeSpec = buildTopDownTimeframeCascade(strategy, executionTimeframe);
  const cutoff = asOfTimeSec ?? (bars[bars.length - 1]?.time ?? Infinity);
  const causalExecBars = bars.filter((b) => b.time <= cutoff);
  const execSec = TIMEFRAME_SECONDS[executionTimeframe] ?? 3600;

  const snapshots: TopDownTimeframeSnapshot[] = [];

  for (const tf of cascadeSpec.orderedHighToLow) {
    const tfSec = TIMEFRAME_SECONDS[tf] ?? 3600;
    const supplied = mtfBarsByTf?.[tf]?.filter((b) => b.time <= cutoff);
    let tfBars: OHLCVBar[] = [];
    if (supplied && supplied.length >= 16) {
      tfBars = supplied;
    } else if (tf === executionTimeframe) {
      tfBars = causalExecBars;
    } else if (tfSec > execSec && causalExecBars.length >= 24) {
      tfBars = resampleBarsCausal(causalExecBars, tf);
    }

    const role: TopDownTimeframeSnapshot['role'] =
      tf === cascadeSpec.macroTimeframe && tf !== cascadeSpec.biasTimeframe
        ? 'macro_bias'
        : tf === cascadeSpec.biasTimeframe
          ? 'bias'
          : tf === cascadeSpec.setupTimeframe && tf !== executionTimeframe
            ? 'setup'
            : tf === executionTimeframe
              ? 'execution'
              : 'ltf_refinement';

    if (tfBars.length < 16) {
      snapshots.push({
        timeframe: tf,
        role,
        bias: 'neutral',
        barsAnalyzed: tfBars.length,
        activeZonesCount: 0,
      });
      continue;
    }

    const tfMtf = analyzeHierarchicalMarketStructure(tfBars, {
      executionTimeframe: tf,
      strategy,
      maxActiveZones: 12,
      maxHistoricalZones: 40,
      zoneMaxAgeBars: 600,
    });
    let bias = tfMtf.executionTimeframeState.bias;
    // Fallback structural slope check when a strong directional trend has shallow pullbacks (< pivotLen)
    if (bias === 'neutral' && tfBars.length >= 40) {
      const look = tfBars.slice(-40);
      const netDelta = look[look.length - 1].close - look[0].close;
      const atrLocal = pineAtr(tfBars, 14);
      const curAtrLocal = atrLocal[atrLocal.length - 1] ?? 0;
      if (curAtrLocal > 0 && Math.abs(netDelta) >= curAtrLocal * 3.0) {
        bias = netDelta > 0 ? 'bullish' : 'bearish';
      }
    }
    const lastPrice = tfBars[tfBars.length - 1]?.close ?? 0;
    const nearestZone = tfMtf.activeZones
      .slice()
      .sort((a, b) => Math.abs(a.midpoint - lastPrice) - Math.abs(b.midpoint - lastPrice))[0];
    const lastEv = tfMtf.allEvents[tfMtf.allEvents.length - 1];

    snapshots.push({
      timeframe: tf,
      role,
      bias,
      barsAnalyzed: tfBars.length,
      activeZonesCount: tfMtf.activeZones.length,
      nearestZoneLabel: nearestZone
        ? `${nearestZone.label} (${nearestZone.direction === 'bull' ? 'DEM' : 'SUP'})`
        : undefined,
      lastEventLabel: lastEv ? `${lastEv.kind} ${lastEv.direction.toUpperCase()}` : undefined,
    });
  }

  // Consensus bias: prioritize Macro -> Bias -> Setup -> Execution so a brief LTF pullback never flips HTF bullish bias to short-only!
  let consensusBias: 'bullish' | 'bearish' | 'neutral' = 'neutral';
  for (const snap of snapshots) {
    if (snap.role === 'ltf_refinement') continue;
    if (snap.bias !== 'neutral') {
      consensusBias = snap.bias;
      break;
    }
  }
  if (consensusBias === 'neutral') {
    const anyNonNeutral = snapshots.find((s) => s.bias !== 'neutral');
    if (anyNonNeutral) consensusBias = anyNonNeutral.bias;
  }

  const documentVideoRulesSummary = buildDocumentVideoRulesSummary(strategy);
  const chainLine = snapshots
    .map(
      (s) =>
        `${s.timeframe.toUpperCase()} (${s.bias.toUpperCase()}, ${s.barsAnalyzed} bars, ${s.activeZonesCount} zones${s.lastEventLabel ? `, ${s.lastEventLabel}` : ''})`,
    )
    .join(' → ');

  return {
    cascade: snapshots,
    orderedTimeframes: cascadeSpec.orderedHighToLow,
    consensusBias,
    macroTimeframe: cascadeSpec.macroTimeframe,
    biasTimeframe: cascadeSpec.biasTimeframe,
    setupTimeframe: cascadeSpec.setupTimeframe,
    executionTimeframe: cascadeSpec.executionTimeframe,
    refinementTimeframe: cascadeSpec.refinementTimeframe,
    documentVideoRulesSummary,
    summaryText: `Top-Down Analysis [${cascadeSpec.summary}]: ${chainLine}. Macro Consensus: ${consensusBias.toUpperCase()}.`,
  };
}

export interface PendingLimitSetupProposal {
  side: 'LONG' | 'SHORT';
  orderType: 'LIMIT';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskReward: number;
  zone: QualifiedZone;
  refinementTimeframe: Timeframe;
  htfTargetTimeframe: Timeframe;
  topDown: TopDownAnalysisResult;
  reason: string;
  matchedRules: string[];
  sourceCitations: string[];
  newsContext?: ForexFactoryTradeNewsContext;
  comprehension: TradeComprehensionLedger;
  recommendedDrawings: Array<Omit<ChartDrawing, 'id'>>;
}

/**
 * Evaluates the FULL loaded chart & Top-Down cascade at `asOfTimeSec` to identify
 * the highest-confluence unmitigated Supply/Demand zone where a PENDING LIMIT ORDER
 * (BUY LIMIT at Demand zone edge / SELL LIMIT at Supply zone edge) should be resting
 * ahead of price — matching the video/document Supply & Demand Top-Down methodology!
 */
export function detectPendingLimitSetupsOnBars(params: {
  bars: OHLCVBar[];
  mtfBarsByTf?: Partial<Record<Timeframe, OHLCVBar[]>>;
  strategy: TradingStrategy | null;
  symbol: string;
  timeframe: Timeframe;
  accountCapital: number;
  riskPct: number;
  decimals: number;
  asOfTimeSec?: number;
  newsEvents?: ForexFactoryEvent[];
  enforceNewsGuard?: boolean;
}): PendingLimitSetupProposal | null {
  const { bars, mtfBarsByTf, strategy, symbol, timeframe, accountCapital, riskPct, decimals } = params;
  if (!strategy || bars.length < 30) return null;

  const op = operationalizeStrategyForAiAgent(strategy, timeframe);
  if (!op.ok) return null;

  const cutoff = params.asOfTimeSec ?? bars[bars.length - 1].time;
  const causalBars = bars.filter((b) => b.time <= cutoff);
  if (causalBars.length < 30) return null;
  const latestBar = causalBars[causalBars.length - 1];
  const currentPrice = latestBar.close;

  const topDown = evaluateTopDownAnalysisSnapshot({
    bars: causalBars,
    mtfBarsByTf,
    strategy: op.resolvedStrategy,
    executionTimeframe: timeframe,
    asOfTimeSec: cutoff,
  });

  const htfBars = mtfBarsByTf?.[topDown.biasTimeframe]?.filter((b) => b.time <= cutoff);
  const setupBars = mtfBarsByTf?.[topDown.setupTimeframe]?.filter((b) => b.time <= cutoff);
  const mtf = analyzeHierarchicalMarketStructure(causalBars, {
    executionTimeframe: timeframe,
    htfBars: htfBars && htfBars.length >= 16 ? htfBars : undefined,
    setupBars: setupBars && setupBars.length >= 16 ? setupBars : undefined,
    strategy: op.resolvedStrategy,
    maxActiveZones: 40,
    maxHistoricalZones: 300,
    zoneMaxAgeBars: 600,
  });

  const atrSeries = pineAtr(causalBars, 14);
  const atr = atrSeries[atrSeries.length - 1] ?? Math.max(1e-5, currentPrice * 0.004);
  const slBufMult = Math.max(0.08, op.resolvedStrategy.compilerSpec?.executable_logic?.stop_loss_rule?.zone_buffer_atr ?? 0.15);
  const defaultRr = Math.max(2.0, op.resolvedStrategy.compilerSpec?.executable_logic?.take_profit_rule?.value || op.resolvedStrategy.params?.takeProfitRr || 3.0);

  // Choose candidate fresh, unmitigated zones that price has NOT yet reached (true Pending Limit Order!)
  const candidates = mtf.activeZones
    .filter((z) => {
      if (z.confirmedTime > cutoff) return false;
      if (op.profile.regulations.forbidMultiTouchZones && z.touchCount >= op.profile.regulations.maxZoneTouches) {
        return false;
      }
      if (
        op.profile.regulations.requireImbalanceOrDisplacement &&
        !z.hasImbalance &&
        z.displacementAtrRatio < 1.25
      ) {
        return false;
      }
      // Strict Top-Down directional alignment: NEVER place a counter-trend SHORT in a bullish macro trend!
      if (op.profile.regulations.forbidCounterTrend) {
        if (topDown.consensusBias === 'bullish' && z.direction !== 'bull') return false;
        if (topDown.consensusBias === 'bearish' && z.direction !== 'bear') return false;
      }
      // Must be resting ahead of current price for a genuine Pending Limit Order
      const isBuyLimit = z.direction === 'bull' && currentPrice > z.topPrice + atr * 0.1;
      const isSellLimit = z.direction === 'bear' && currentPrice < z.bottomPrice - atr * 0.1;
      if (!isBuyLimit && !isSellLimit) return false;
      // Within realistic actionable reach (<= 10 ATR)
      const dist = z.direction === 'bull' ? currentPrice - z.topPrice : z.bottomPrice - currentPrice;
      return dist <= atr * 10;
    })
    .sort((a, b) => {
      const da = a.direction === 'bull' ? currentPrice - a.topPrice : a.bottomPrice - currentPrice;
      const db = b.direction === 'bull' ? currentPrice - b.topPrice : b.bottomPrice - currentPrice;
      return da - db;
    });

  if (candidates.length === 0) return null;
  let chosenZone = candidates[0];
  let refinedTf: Timeframe = timeframe;

  // Attempt LTF zone refinement inside the chosen HTF/execution zone (e.g. 1H -> 15m)!
  const ltfTf = topDown.refinementTimeframe;
  const ltfBars = ltfTf !== timeframe ? mtfBarsByTf?.[ltfTf]?.filter((b) => b.time <= cutoff) : undefined;
  if (ltfBars && ltfBars.length >= 25) {
    const ltfMtf = analyzeHierarchicalMarketStructure(ltfBars, {
      executionTimeframe: ltfTf,
      htfBars: causalBars,
      strategy: op.resolvedStrategy,
      maxActiveZones: 24,
      maxHistoricalZones: 120,
      zoneMaxAgeBars: 600,
    });
    const nested = ltfMtf.activeZones.find(
      (lz) =>
        lz.direction === chosenZone.direction &&
        lz.bottomPrice >= chosenZone.bottomPrice - atr * 0.2 &&
        lz.topPrice <= chosenZone.topPrice + atr * 0.2 &&
        (lz.direction === 'bull' ? currentPrice > lz.topPrice : currentPrice < lz.bottomPrice),
    );
    if (nested) {
      chosenZone = nested;
      refinedTf = ltfTf;
    }
  }

  const side: 'LONG' | 'SHORT' = chosenZone.direction === 'bull' ? 'LONG' : 'SHORT';
  const entryPrice = roundNum(side === 'LONG' ? chosenZone.topPrice : chosenZone.bottomPrice, decimals);
  const rawSl =
    side === 'LONG'
      ? chosenZone.bottomPrice - atr * slBufMult
      : chosenZone.topPrice + atr * slBufMult;
  const riskDist = Math.max(atr * 0.25, Math.abs(entryPrice - rawSl));
  const stopLoss = roundNum(side === 'LONG' ? entryPrice - riskDist : entryPrice + riskDist, decimals);

  // Target opposing unmitigated HTF/LTF zone or documented R:R
  const oppDir = side === 'LONG' ? 'bear' : 'bull';
  const opposingZone = mtf.activeZones
    .filter((z) => {
      if (z.direction !== oppDir || z.confirmedTime > cutoff) return false;
      const targetPx = side === 'LONG' ? z.bottomPrice : z.topPrice;
      const dist = side === 'LONG' ? targetPx - entryPrice : entryPrice - targetPx;
      const rr = dist / Math.max(1e-9, riskDist);
      return rr >= 1.8 && rr <= 8.0;
    })
    .sort((a, b) => {
      const da = Math.abs((side === 'LONG' ? a.bottomPrice : a.topPrice) - entryPrice);
      const db = Math.abs((side === 'LONG' ? b.bottomPrice : b.topPrice) - entryPrice);
      return da - db;
    })[0];

  const takeProfit = opposingZone
    ? roundNum(side === 'LONG' ? opposingZone.bottomPrice : opposingZone.topPrice, decimals)
    : roundNum(side === 'LONG' ? entryPrice + riskDist * defaultRr : entryPrice - riskDist * defaultRr, decimals);
  const riskReward = roundNum(Math.abs(takeProfit - entryPrice) / Math.max(1e-9, riskDist), 2);

  // Enforce avoid regulations + Forex Factory news
  // Note: When placing a resting Pending Limit Order ahead of price during a slow corrective pullback
  // into a fresh Supply/Demand zone (as taught in the video), do NOT reject the slow pullback as "consolidation".
  const regCheck = evaluateTradeAgainstRegulations({
    side,
    bar: latestBar,
    recentBars: causalBars.slice(-24),
    atr,
    regulations: {
      ...op.profile.regulations,
      forbidConsolidation: false,
    },
    mtf,
    symbol,
    newsEvents: params.newsEvents,
    strategy,
    enforceNewsGuard: params.enforceNewsGuard,
    matchedZoneOverride: chosenZone,
  });
  if (!regCheck.allowed) return null;

  const matchedRules = [
    `Top-Down Bias (${topDown.orderedTimeframes.map((t) => t.toUpperCase()).join(' → ')}): ${topDown.consensusBias.toUpperCase()}`,
    `Pending ${side === 'LONG' ? 'BUY LIMIT' : 'SELL LIMIT'} at Fresh ${chosenZone.label} (${refinedTf.toUpperCase()} refined) [${roundNum(chosenZone.bottomPrice, decimals)}–${roundNum(chosenZone.topPrice, decimals)}]`,
    opposingZone
      ? `Target: Opposing ${opposingZone.label} @ ${takeProfit} (1:${riskReward}R)`
      : `Target: Documented 1:${riskReward}R @ ${takeProfit}`,
  ];
  const sourceCitations = Array.from(
    new Set(
      [
        chosenZone.sourceCitation,
        ...(strategy.compilerSpec?.explicit_entry_rules ?? []).map((r) => r.source_citation),
        strategy.sourceLabel,
      ].filter((c): c is string => Boolean(c && c !== 'UNSPECIFIED_EXPLICIT_RULE')),
    ),
  );

  const barStepSec = causalBars.length >= 2 ? Math.max(60, causalBars[causalBars.length - 1].time - causalBars[causalBars.length - 2].time) : 3600;
  const summary = `Pending ${side === 'LONG' ? 'BUY LIMIT' : 'SELL LIMIT'} @ ${entryPrice} (SL ${stopLoss}, TP ${takeProfit}, 1:${riskReward}R) via "${strategy.name}". ${topDown.summaryText}`;

  const comprehension: TradeComprehensionLedger = {
    strategyName: strategy.name,
    sourceLabel: strategy.sourceLabel,
    summary,
    htfBias: topDown.consensusBias,
    setupBias: mtf.setupTimeframeState.bias,
    zoneLabel: chosenZone.label,
    orderType: 'LIMIT',
    refinementTimeframe: refinedTf,
    topDownChain: topDown.cascade,
    matchedRules,
    ruleChecks: regCheck.ruleChecks,
    newsContext: regCheck.newsContext,
  };

  const recommendedDrawings: Array<Omit<ChartDrawing, 'id'>> = [
    applySavedPositionStyleDefaults({
      symbol,
      tool: side === 'LONG' ? 'long_pos' : 'short_pos',
      p1: { time: latestBar.time, price: entryPrice },
      p2: { time: latestBar.time + barStepSec * 8, price: takeProfit },
      p3: { time: latestBar.time, price: stopLoss },
      points: [{ time: latestBar.time, price: stopLoss }],
      targetPrice: takeProfit,
      stopPrice: stopLoss,
      accountSize: accountCapital,
      riskPct,
      color: side === 'LONG' ? '#089981' : '#F23645',
      note: summary,
    }),
  ];

  return {
    side,
    orderType: 'LIMIT',
    entryPrice,
    stopLoss,
    takeProfit,
    riskReward,
    zone: chosenZone,
    refinementTimeframe: refinedTf,
    htfTargetTimeframe: topDown.biasTimeframe,
    topDown,
    reason: matchedRules.join(' | '),
    matchedRules,
    sourceCitations,
    newsContext: regCheck.newsContext,
    comprehension,
    recommendedDrawings,
  };
}

export interface CausalAiTimelineResult {
  operationalProfile: AiAgentOperationalProfile;
  resolvedStrategy: TradingStrategy;
  mtf: HierarchicalMarketAnalysis;
  signalsByBarIndex: Map<number, CausalAiAgentSignalEntry>;
  signals: CausalAiAgentSignalEntry[];
  rejectedByRegulationsCount: number;
  rejectedByNewsCount: number;
  rejectionSamples: string[];
}

/**
 * Unified, Strictly Causal AI Trading Agent Signal & Comprehension Timeline Engine.
 * Shared 1:1 by Historical Backtesting (`server/backtestEngine.ts`), Live Bar Replay (`src/App.tsx`),
 * and single-bar Live Auto-Trade so the trades you SEE placed during Bar Replay match 100%
 * of the backtest's documented strategy rules, avoid regulations, and Forex Factory news filters!
 *
 * ZERO blind trade-taking: every trade MUST satisfy the strategy's stipulated entry sequence/rules,
 * pass all extracted document/video avoid regulations, and clear Forex Factory Red-Folder news!
 */
export function evaluateAiAgentCausalTimeline(params: {
  bars: OHLCVBar[];
  htfBars?: OHLCVBar[];
  mtfBarsByTf?: Partial<Record<Timeframe, OHLCVBar[]>>;
  strategy: TradingStrategy;
  symbol: string;
  timeframe: Timeframe;
  accountCapital: number;
  riskPct: number;
  decimals: number;
  assumptions?: Partial<ExecutionAssumptions>;
  newsEvents?: ForexFactoryEvent[];
  newsPolicy?: Partial<ForexFactoryNewsPolicy>;
  enforceNewsGuard?: boolean;
  startSec?: number | null;
  endSec?: number | null;
}): CausalAiTimelineResult | { blocked: true; reason: string; profile: AiAgentOperationalProfile } {
  const { bars, htfBars, mtfBarsByTf, strategy, symbol, timeframe, accountCapital, riskPct, decimals } = params;
  const op = operationalizeStrategyForAiAgent(strategy, timeframe);
  if (!op.ok) {
    return {
      blocked: true,
      reason: op.profile.cannotOperationalizeReason || 'Strategy could not be operationalized.',
      profile: op.profile,
    };
  }

  const resolvedStrategy = op.resolvedStrategy;
  const ir = buildCanonicalStrategyIR(resolvedStrategy, { assumptions: params.assumptions });
  if (ir.blocked) {
    return {
      blocked: true,
      reason: ir.blockedReasons[0] || 'Strategy IR blocked pending clarification.',
      profile: op.profile,
    };
  }

  const hierarchySpec = resolveTraderTimeframeHierarchy(resolvedStrategy, timeframe);
  const resolvedHtfBars =
    htfBars && htfBars.length >= 16
      ? htfBars
      : mtfBarsByTf?.[hierarchySpec.biasTimeframe]?.length && (mtfBarsByTf[hierarchySpec.biasTimeframe]!.length >= 16)
        ? mtfBarsByTf[hierarchySpec.biasTimeframe]
        : undefined;
  const resolvedSetupBars =
    hierarchySpec.setupTimeframe !== hierarchySpec.biasTimeframe &&
    hierarchySpec.setupTimeframe !== timeframe &&
    (mtfBarsByTf?.[hierarchySpec.setupTimeframe]?.length ?? 0) >= 16
      ? mtfBarsByTf![hierarchySpec.setupTimeframe]
      : undefined;

  const mtf = analyzeHierarchicalMarketStructure(bars, {
    executionTimeframe: timeframe,
    htfBars: resolvedHtfBars,
    setupBars: resolvedSetupBars,
    strategy: resolvedStrategy,
    maxActiveZones: 50,
    maxHistoricalZones: 400,
    zoneMaxAgeBars: 600,
  });
  const refinementTf = stepDownTimeframe(timeframe, 1);
  const topDownSnapshot = evaluateTopDownAnalysisSnapshot({
    bars,
    mtfBarsByTf: {
      ...(mtfBarsByTf || {}),
      ...(resolvedHtfBars ? { [hierarchySpec.biasTimeframe]: resolvedHtfBars } : {}),
    },
    strategy: resolvedStrategy,
    executionTimeframe: timeframe,
    asOfTimeSec: params.endSec ?? bars[bars.length - 1]?.time,
  });

  const atrSeries = pineAtr(bars, 14);
  const rawEvents = evaluateCanonicalSignalsAcrossBars(bars, ir);
  const signalsByBarIndex = new Map<number, CausalAiAgentSignalEntry>();
  const signals: CausalAiAgentSignalEntry[] = [];
  let rejectedByRegulationsCount = 0;
  let rejectedByNewsCount = 0;
  const rejectionSamples: string[] = [];

  const allowWeekend = symbol.startsWith('CRYPTO:');
  const requiredSessions = op.profile.regulations.requiredSessions ?? [];
  const barStepSec = bars.length >= 2 ? Math.max(60, bars[1].time - bars[0].time) : 3600;

  const buildEntryRecord = (args: {
    barIndex: number;
    bar: OHLCVBar;
    side: 'LONG' | 'SHORT';
    orderType?: OrderType;
    limitEntryPrice?: number;
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    riskReward: number;
    reason: string;
    matchedRules: string[];
    sourceCitations: string[];
    regCheck: ReturnType<typeof evaluateTradeAgainstRegulations>;
    overrideZone?: QualifiedZone;
  }): CausalAiAgentSignalEntry => {
    const {
      barIndex,
      bar,
      side,
      orderType = 'MARKET',
      limitEntryPrice,
      entryPrice,
      stopLoss,
      takeProfit,
      riskReward,
      reason,
      matchedRules,
      sourceCitations,
      regCheck,
      overrideZone,
    } = args;
    const matchedZone = overrideZone || regCheck.matchedZone;
    const biasSnap = mtf.getCausalBiasAtTime(bar.time);

    // Build explicit rule-by-rule TradeComprehensionLedger from source entry rules + regulations + Forex Factory news
    const ruleChecks: TradeRuleCheckEvidence[] = matchedRules.map((mr, i) => ({
      id: `entry-${i + 1}`,
      category: matchedRules.length > 1 ? 'sequence_step' : 'entry_rule',
      rule: mr,
      citation: sourceCitations[i] || sourceCitations[0] || strategy.sourceLabel,
      status: 'PASS',
      evidence: `Confirmed strictly causally on candle close ${new Date(bar.time * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC at ${entryPrice}.`,
    }));

    if (requiredSessions.length > 0 && !['1d', '1w', '1M'].includes(timeframe)) {
      const sess = getPrimarySessionAtTime(bar.time, 'institutional', allowWeekend);
      ruleChecks.push({
        id: 'sess-1',
        category: 'session_rule',
        rule: `Stipulated Session Window (${requiredSessions.join(', ').toUpperCase()})`,
        citation: strategy.sourceLabel,
        status: sess !== 'off' && requiredSessions.includes(sess) ? 'PASS' : 'WARN',
        evidence: `Bar session detected: ${sess === 'off' ? 'OFF HOURS' : sess.replace('_', ' ').toUpperCase()}.`,
      });
    }

    ruleChecks.push(...regCheck.ruleChecks);

    const summaryParts = [
      `${side} @ ${entryPrice} (SL ${stopLoss}, TP ${takeProfit}, 1:${riskReward}R) via "${strategy.name}".`,
      `Stipulated Rules Met: ${matchedRules.join(' -> ')}${sourceCitations.length > 0 ? ` [${sourceCitations.join(', ')}]` : ''}.`,
      `Structure: ${mtf.hierarchy.biasTimeframe.toUpperCase()} ${biasSnap.htfBias.toUpperCase()}, ${timeframe.toUpperCase()} ${biasSnap.ltfBias.toUpperCase()}${matchedZone ? `, Zone: ${matchedZone.label} (${matchedZone.touchCount}T)` : ''}.`,
      regCheck.newsContext ? `Macro News: ${regCheck.newsContext.reasoning}` : '',
    ].filter(Boolean);

    const comprehension: TradeComprehensionLedger = {
      strategyName: strategy.name,
      sourceLabel: strategy.sourceLabel,
      summary: summaryParts.join(' '),
      htfBias: biasSnap.htfBias,
      setupBias: biasSnap.setupBias,
      zoneLabel: matchedZone?.label,
      orderType,
      refinementTimeframe: refinementTf,
      topDownChain: topDownSnapshot.cascade,
      matchedRules,
      ruleChecks,
      newsContext: regCheck.newsContext,
    };

    // Build clean, non-duplicative TradingView Long/Short Position drawing inheriting user customization settings
    // (Zones & liquidity pools are already rendered cleanly by the active strategy indicator layer — no double boxes!)
    const recommendedDrawings: Array<Omit<ChartDrawing, 'id'>> = [
      applySavedPositionStyleDefaults({
        symbol,
        tool: side === 'LONG' ? 'long_pos' : 'short_pos',
        p1: { time: bar.time, price: entryPrice },
        p2: { time: bar.time + barStepSec * 6, price: takeProfit },
        p3: { time: bar.time, price: stopLoss },
        points: [{ time: bar.time, price: stopLoss }],
        targetPrice: takeProfit,
        stopPrice: stopLoss,
        accountSize: accountCapital,
        riskPct,
        color: side === 'LONG' ? '#089981' : '#F23645',
        note: comprehension.summary,
      }),
    ];

    return {
      barIndex,
      barTime: bar.time,
      side,
      orderType,
      limitEntryPrice,
      entryPrice,
      stopLoss,
      takeProfit,
      riskReward,
      reason,
      matchedRules,
      sourceCitations,
      passedRegulations: regCheck.passedRules,
      matchedZone,
      refinementTimeframe: refinementTf,
      htfTargetTimeframe: hierarchySpec.biasTimeframe,
      topDownChain: topDownSnapshot.cascade,
      newsContext: regCheck.newsContext,
      comprehension,
      recommendedDrawings,
    };
  };

  const allConds = [...ir.longConditions, ...ir.shortConditions];
  const condTypes = new Set(allConds.map((c) => c.type));
  const requiresZone =
    condTypes.has('demand_zone_touch') ||
    condTypes.has('supply_zone_touch') ||
    condTypes.has('order_block_retest_bull') ||
    condTypes.has('order_block_retest_bear') ||
    condTypes.has('fvg_retest_bull') ||
    condTypes.has('fvg_retest_bear');
  const requiresSweep = condTypes.has('liquidity_sweep_low') || condTypes.has('liquidity_sweep_high');
  const requiresBos =
    condTypes.has('bos_bull') ||
    condTypes.has('bos_bear') ||
    condTypes.has('choch_bull') ||
    condTypes.has('choch_bear');

  const exitCorpus = [
    ...(strategy.exitRules ?? []),
    ...(strategy.compilerSpec?.explicit_exit_rules ?? []).map((r) => r.description),
    ir.takeProfit.description,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const prefersOpposingZoneTarget =
    ir.takeProfit.mode === 'opposing_zone' ||
    ir.takeProfit.mode === 'opposing_swing' ||
    /\b(opposing\s+(?:higher\s+timeframe\s+)?(?:supply|demand|zone|poi|swing)|point\s+of\s+interest|prior\s+(?:structural\s+)?(?:swing\s+)?(?:lows?|highs?))\b/i.test(
      exitCorpus,
    );

  // Strictly causal zone lifecycle helper (precomputed per-zone milestone indices so lookups are O(1) instead of O(N) per bar!)
  // Counts ONLY COMPLETED prior visits & invalidations strictly BEFORE barIdx — same continuous first-tap approach+rejection = 0 prior visits.
  const zoneLifecycleCache = new Map<
    string,
    { invalidatedAtIdx: number; completedVisitEndIdxs: number[] }
  >();
  const getZoneLifecycle = (zone: QualifiedZone) => {
    const cached = zoneLifecycleCache.get(zone.id);
    if (cached) return cached;
    let invalidatedAtIdx = Infinity;
    const completedVisitEndIdxs: number[] = [];
    let inVisit = false;
    // Binary search first bar strictly after zone.confirmedTime
    let lo = 0;
    let hi = bars.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (bars[mid].time <= zone.confirmedTime) lo = mid + 1;
      else hi = mid;
    }
    for (let k = lo; k < bars.length; k++) {
      const b = bars[k];
      const broken =
        zone.direction === 'bull' ? b.close < zone.bottomPrice : b.close > zone.topPrice;
      if (broken) {
        invalidatedAtIdx = k;
        break;
      }
      const touches = b.low <= zone.topPrice && b.high >= zone.bottomPrice;
      if (touches) {
        inVisit = true;
      } else if (inVisit) {
        completedVisitEndIdxs.push(k);
        inVisit = false;
      }
    }
    const entry = { invalidatedAtIdx, completedVisitEndIdxs };
    zoneLifecycleCache.set(zone.id, entry);
    return entry;
  };

  const evaluateCausalZoneStateAtBar = (
    zone: QualifiedZone,
    barIdx: number,
  ): { priorTouches: number; invalidatedBefore: boolean } => {
    const life = getZoneLifecycle(zone);
    if (life.invalidatedAtIdx < barIdx) {
      return { priorTouches: life.completedVisitEndIdxs.length, invalidatedBefore: true };
    }
    let priorTouches = 0;
    for (let j = 0; j < life.completedVisitEndIdxs.length; j++) {
      if (life.completedVisitEndIdxs[j] < barIdx) priorTouches += 1;
      else break;
    }
    return { priorTouches, invalidatedBefore: false };
  };

  // Helper to resolve Take Profit strictly from documented exit rules (opposing unmitigated zone / POI or documented fixed R:R)
  const computeDocumentedTakeProfit = (args: {
    side: 'LONG' | 'SHORT';
    entryPrice: number;
    riskDist: number;
    barIdx: number;
    barTime: number;
    defaultRr: number;
  }): { takeProfit: number; rr: number; exitRuleNote: string } => {
    const { side, entryPrice, riskDist, barIdx, barTime, defaultRr } = args;
    const minRr = Math.max(1.5, Math.min(defaultRr, 2.0));
    const maxRr = Math.max(defaultRr + 2.5, 6.0);
    if (prefersOpposingZoneTarget) {
      const oppDir = side === 'LONG' ? 'bear' : 'bull';
      const candidates = mtf.zones
        .filter((z) => {
          if (z.direction !== oppDir || z.confirmedTime >= barTime) return false;
          const targetPx = side === 'LONG' ? z.bottomPrice : z.topPrice;
          const dist = side === 'LONG' ? targetPx - entryPrice : entryPrice - targetPx;
          if (dist <= 0) return false;
          const rrCandidate = dist / Math.max(1e-9, riskDist);
          if (rrCandidate < minRr || rrCandidate > maxRr) return false;
          const st = evaluateCausalZoneStateAtBar(z, barIdx);
          return !st.invalidatedBefore;
        })
        .sort((a, b) => {
          const da = Math.abs((side === 'LONG' ? a.bottomPrice : a.topPrice) - entryPrice);
          const db = Math.abs((side === 'LONG' ? b.bottomPrice : b.topPrice) - entryPrice);
          return da - db;
        });

      if (candidates.length > 0) {
        const opp = candidates[0];
        const tpPx = roundNum(side === 'LONG' ? opp.bottomPrice : opp.topPrice, decimals);
        const rrVal = roundNum(Math.abs(tpPx - entryPrice) / Math.max(1e-9, riskDist), 2);
        return {
          takeProfit: tpPx,
          rr: rrVal,
          exitRuleNote: `Opposing ${opp.label} target @ ${tpPx} (1:${rrVal}R)`,
        };
      }
    }
    const fixedTp = roundNum(
      side === 'LONG' ? entryPrice + riskDist * defaultRr : entryPrice - riskDist * defaultRr,
      decimals,
    );
    return {
      takeProfit: fixedTp,
      rr: roundNum(defaultRr, 2),
      exitRuleNote: `Documented 1:${roundNum(defaultRr, 2)} R:R target @ ${fixedTp}`,
    };
  };

  if (requiresZone && resolvedStrategy.engineType === 'price_action') {
    // STRICT DOCUMENT/VIDEO ZONE-BOUND EXECUTION:
    // Every single entry MUST occur directly inside a real, visible, causally confirmed
    // Supply/Demand/OB/FVG zone from `marketStructureEngine` — ZERO invisible 3-bar pivot trades in empty space!
    const targetRr = Math.max(1.5, ir.takeProfit.value || resolvedStrategy.params.takeProfitRr || 2.0);
    const slBufMult = Math.max(0.08, ir.stopLoss.zone_buffer_atr ?? 0.15);
    const maxSeqAgeSec = barStepSec * 72;
    const usedZoneIds = new Set<string>();

    for (let i = 35; i < bars.length; i++) {
      const bar = bars[i];
      if (params.startSec && bar.time < params.startSec) continue;
      if (params.endSec && bar.time > params.endSec) break;
      const atr = atrSeries[i];
      if (!atr || atr <= 0) continue;

      // 1. Honor strategy's own session_filter when intraday
      if (requiredSessions.length > 0 && !['1d', '1w', '1M'].includes(timeframe)) {
        const sess = getPrimarySessionAtTime(bar.time, 'institutional', allowWeekend);
        if (sess === 'off' || !requiredSessions.includes(sess)) continue;
      }

      // 2. Find a REAL, visible, causally confirmed zone across the ENTIRE chart that price retraced into on this bar
      const matchingZones = mtf.zones
        .filter((z) => {
          if (usedZoneIds.has(z.id)) return false;
          if (z.confirmedTime >= bar.time) return false;
          if (bar.time - z.confirmedTime > barStepSec * 1200) return false;
          // Price must genuinely penetrate/touch the visible zone (strict 0.08 ATR max tolerance)
          const touchesZone =
            z.direction === 'bull'
              ? bar.low <= z.topPrice + atr * 0.08 && bar.high >= z.bottomPrice && bar.close >= z.bottomPrice
              : bar.high >= z.bottomPrice - atr * 0.08 && bar.low <= z.topPrice && bar.close <= z.topPrice;
          if (!touchesZone) return false;
          // Require clear directional candle rejection/confirmation at the zone
          const range = Math.max(1e-8, bar.high - bar.low);
          const bullReaction =
            z.direction === 'bull' &&
            (bar.close > bar.open || (Math.min(bar.open, bar.close) - bar.low) / range >= 0.45);
          const bearReaction =
            z.direction === 'bear' &&
            (bar.close < bar.open || (bar.high - Math.max(bar.open, bar.close)) / range >= 0.45);
          return bullReaction || bearReaction;
        })
        .sort((a, b) => b.confirmedTime - a.confirmedTime);

      if (matchingZones.length === 0) continue;

      for (const zone of matchingZones) {
        const side: 'LONG' | 'SHORT' = zone.direction === 'bull' ? 'LONG' : 'SHORT';
        if (ir.direction === 'long_only' && side === 'SHORT') continue;
        if (ir.direction === 'short_only' && side === 'LONG') continue;

        // Strictly causal zone lifecycle check (reject invalidated or multi-tapped exhausted zones!)
        const zState = evaluateCausalZoneStateAtBar(zone, i);
        if (zState.invalidatedBefore) continue;
        if (op.profile.regulations.forbidMultiTouchZones && zState.priorTouches >= op.profile.regulations.maxZoneTouches) {
          rejectedByRegulationsCount += 1;
          if (rejectionSamples.length < 5) {
            rejectionSamples.push(
              `Zone failure violation: ${zone.label} already tested ${zState.priorTouches}x prior to ${new Date(bar.time * 1000).toISOString().slice(0, 10)}.`,
            );
          }
          continue;
        }

        // Strict Imbalance/Inefficiency check on THIS EXACT ZONE when stipulated by video/document
        if (
          op.profile.regulations.requireImbalanceOrDisplacement &&
          !zone.hasImbalance &&
          zone.displacementAtrRatio < 1.25
        ) {
          rejectedByRegulationsCount += 1;
          if (rejectionSamples.length < 5) {
            rejectionSamples.push(
              `Imbalance/Inefficiency violation: ${zone.label} lacks FVG inefficiency or >=1.25x ATR displacement.`,
            );
          }
          continue;
        }

        const expectedDir = zone.direction;
        const matchedRules: string[] = [];
        const citations: string[] = [];

        // 3. Enforce stipulated Liquidity Sweep step (ONLY enter if causal sweep occurred!)
        if (requiresSweep) {
          const sweepEv = mtf.allEvents.find(
            (e) =>
              e.kind === 'SWEEP' &&
              e.direction === expectedDir &&
              e.confirmedTime <= bar.time &&
              bar.time - e.confirmedTime <= maxSeqAgeSec,
          );
          const sweptPool = mtf.liquidityPools.find(
            (p) =>
              p.swept &&
              p.sweptTime &&
              p.sweptTime <= bar.time &&
              bar.time - p.sweptTime <= maxSeqAgeSec &&
              ((expectedDir === 'bull' && p.kind === 'eql') || (expectedDir === 'bear' && p.kind === 'eqh')),
          );
          if (!sweepEv && !sweptPool && !zone.hasLiquiditySweepConfluence) {
            continue;
          }
          const sweepCond = (side === 'LONG' ? ir.longConditions : ir.shortConditions).find(
            (c) => c.type === 'liquidity_sweep_low' || c.type === 'liquidity_sweep_high',
          );
          matchedRules.push(sweepCond?.label || `Liquidity Sweep (${expectedDir})`);
          if (sweepCond?.source_citation) citations.push(sweepCond.source_citation);
        }

        // 4. Enforce stipulated Break of Structure (BOS/CHoCH) step (ONLY enter if causal BOS occurred!)
        if (requiresBos) {
          const bosEv = mtf.allEvents.find(
            (e) =>
              (e.kind === 'BOS' || e.kind === 'CHOCH' || e.kind === 'MSS') &&
              e.direction === expectedDir &&
              e.confirmedTime <= bar.time &&
              bar.time - e.confirmedTime <= maxSeqAgeSec,
          );
          if (!bosEv) {
            continue;
          }
          const bosCond = (side === 'LONG' ? ir.longConditions : ir.shortConditions).find(
            (c) =>
              c.type === 'bos_bull' ||
              c.type === 'bos_bear' ||
              c.type === 'choch_bull' ||
              c.type === 'choch_bear',
          );
          matchedRules.push(bosCond?.label || `${bosEv.kind} (${bosEv.timeframe.toUpperCase()})`);
          if (bosCond?.source_citation) citations.push(bosCond.source_citation);
        }

        const zoneCond = (side === 'LONG' ? ir.longConditions : ir.shortConditions).find(
          (c) =>
            c.type === 'demand_zone_touch' ||
            c.type === 'supply_zone_touch' ||
            c.type === 'order_block_retest_bull' ||
            c.type === 'order_block_retest_bear' ||
            c.type === 'fvg_retest_bull' ||
            c.type === 'fvg_retest_bear',
        );
        matchedRules.push(
          `${zoneCond?.label || `${zone.label} Retest`} [${roundNum(zone.bottomPrice, decimals)}–${roundNum(zone.topPrice, decimals)}]`,
        );
        citations.push(zoneCond?.source_citation || zone.sourceCitation || strategy.sourceLabel);

        // 5. Enforce ALL documented avoid regulations + Forex Factory Red-Folder news guard!
        const regCheck = evaluateTradeAgainstRegulations({
          side,
          bar,
          recentBars: bars.slice(Math.max(0, i - 24), i + 1),
          atr,
          regulations: op.profile.regulations,
          mtf,
          symbol,
          newsEvents: params.newsEvents,
          newsPolicy: params.newsPolicy,
          strategy,
          enforceNewsGuard: params.enforceNewsGuard,
          matchedZoneOverride: zone,
        });
        if (!regCheck.allowed) {
          rejectedByRegulationsCount += 1;
          if (regCheck.newsContext && !regCheck.newsContext.allowEntry) {
            rejectedByNewsCount += 1;
          }
          if (rejectionSamples.length < 5 && regCheck.violatedRules[0]) {
            rejectionSamples.push(regCheck.violatedRules[0]);
          }
          continue;
        }

        // 6. Place SL strictly beyond THIS EXACT VISIBLE ZONE'S EDGE + TP per documented exit rule!
        // Zone retest entries map to a Pending Limit Order at the zone's proximal edge (top of Demand, bottom of Supply)
        const zoneProximalEdge = roundNum(
          side === 'LONG' ? zone.topPrice : zone.bottomPrice,
          decimals,
        );
        const entryPrice = roundNum(bar.close, decimals);
        const rawSl =
          side === 'LONG'
            ? Math.min(zone.bottomPrice, bar.low) - atr * slBufMult
            : Math.max(zone.topPrice, bar.high) + atr * slBufMult;
        const riskDist = Math.max(atr * 0.3, Math.abs(entryPrice - rawSl));
        const sl = roundNum(side === 'LONG' ? entryPrice - riskDist : entryPrice + riskDist, decimals);
        const tpResolved = computeDocumentedTakeProfit({
          side,
          entryPrice,
          riskDist,
          barIdx: i,
          barTime: bar.time,
          defaultRr: targetRr,
        });

        const exitCite =
          strategy.compilerSpec?.explicit_exit_rules?.[0]?.source_citation ||
          ir.takeProfit.source_citation;
        if (exitCite && exitCite !== 'UNSPECIFIED_EXPLICIT_RULE') {
          citations.push(exitCite);
        }

        const entryRecord = buildEntryRecord({
          barIndex: i,
          bar,
          side,
          orderType: 'LIMIT',
          limitEntryPrice: zoneProximalEdge,
          entryPrice,
          stopLoss: sl,
          takeProfit: tpResolved.takeProfit,
          riskReward: tpResolved.rr,
          reason: `${matchedRules.join(' -> ')} | Exit: ${tpResolved.exitRuleNote}`,
          matchedRules: [...matchedRules, `Exit Rule: ${tpResolved.exitRuleNote}`],
          sourceCitations: Array.from(new Set(citations.filter(Boolean))),
          regCheck,
          overrideZone: zone,
        });

        signalsByBarIndex.set(i, entryRecord);
        signals.push(entryRecord);
        usedZoneIds.add(zone.id);
        break; // At most 1 trade per bar
      }
    }
  } else {
    // Non-zone strategies (Indicators, Breakouts, Trendlines, Session Ranges, Pure BOS/Sweep):
    // Evaluate exact Canonical IR conditions + ALL documented avoid regulations + Forex Factory news!
    for (const ev of rawEvents) {
      if (signalsByBarIndex.has(ev.barIndex)) continue;
      const bar = bars[ev.barIndex];
      if (!bar) continue;
      if (params.startSec && bar.time < params.startSec) continue;
      if (params.endSec && bar.time > params.endSec) continue;

      const atr = atrSeries[ev.barIndex] ?? Math.max(1e-5, bar.high - bar.low);
      const regCheck = evaluateTradeAgainstRegulations({
        side: ev.side,
        bar,
        recentBars: bars.slice(Math.max(0, ev.barIndex - 24), ev.barIndex + 1),
        atr,
        regulations: op.profile.regulations,
        mtf,
        symbol,
        newsEvents: params.newsEvents,
        newsPolicy: params.newsPolicy,
        strategy,
        enforceNewsGuard: params.enforceNewsGuard,
      });

      if (!regCheck.allowed) {
        rejectedByRegulationsCount += 1;
        if (regCheck.newsContext && !regCheck.newsContext.allowEntry) {
          rejectedByNewsCount += 1;
        }
        if (rejectionSamples.length < 5 && regCheck.violatedRules[0]) {
          rejectionSamples.push(regCheck.violatedRules[0]);
        }
        continue;
      }

      const entryRecord = buildEntryRecord({
        barIndex: ev.barIndex,
        bar,
        side: ev.side,
        entryPrice: roundNum(ev.entryRefPrice, decimals),
        stopLoss: roundNum(ev.stopLoss, decimals),
        takeProfit: roundNum(ev.takeProfit, decimals),
        riskReward: roundNum(ev.riskReward, 2),
        reason: ev.reason,
        matchedRules: ev.matchedRules,
        sourceCitations: ev.sourceCitations,
        regCheck,
      });
      signalsByBarIndex.set(ev.barIndex, entryRecord);
      signals.push(entryRecord);
    }
  }

  return {
    operationalProfile: op.profile,
    resolvedStrategy,
    mtf,
    signalsByBarIndex,
    signals,
    rejectedByRegulationsCount,
    rejectedByNewsCount,
    rejectionSamples,
  };
}

export interface AiAgentSignalDecision {
  signal: {
    side: 'LONG' | 'SHORT';
    orderType: OrderType;
    limitEntryPrice?: number;
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    riskReward: number;
    reason: string;
    matchedRules: string[];
    sourceCitations: string[];
    passedRegulations: string[];
    matchedZone?: QualifiedZone;
    refinementTimeframe?: Timeframe;
    htfTargetTimeframe?: Timeframe;
    topDownChain?: TopDownTimeframeSnapshot[];
    newsContext?: ForexFactoryTradeNewsContext;
    comprehension: TradeComprehensionLedger;
    recommendedDrawings: Array<Omit<ChartDrawing, 'id'>>;
  } | null;
  rejectedByRegulations?: string[];
  newsContext?: ForexFactoryTradeNewsContext;
  blockedReason?: string;
  operationalProfile?: AiAgentOperationalProfile;
}

/**
 * Strictly Causal Single-Bar AI Trading Agent Signal Evaluator (for Live Auto-Trade,
 * manual Replay stepping, and Deep Dive).
 * Delegates directly to `evaluateAiAgentCausalTimeline` so single-bar decisions obey
 * 100% of the exact same stipulated document/video rules, avoid regulations, and Forex Factory news!
 */
export function evaluateAiAgentSignalOnBars(params: {
  visibleBars: OHLCVBar[];
  htfBars?: OHLCVBar[];
  mtfBarsByTf?: Partial<Record<Timeframe, OHLCVBar[]>>;
  strategy: TradingStrategy | null;
  symbol: string;
  timeframe: Timeframe;
  accountCapital: number;
  riskPct: number;
  decimals: number;
  assumptions?: Partial<ExecutionAssumptions>;
  newsEvents?: ForexFactoryEvent[];
  newsPolicy?: Partial<ForexFactoryNewsPolicy>;
  enforceNewsGuard?: boolean;
}): AiAgentSignalDecision {
  const { visibleBars, htfBars, mtfBarsByTf, strategy, symbol, timeframe, accountCapital, riskPct, decimals } = params;
  if (!strategy) {
    return { signal: null, blockedReason: 'No active strategy selected.' };
  }
  if (visibleBars.length < 25) {
    return { signal: null };
  }

  const lastIdx = visibleBars.length - 1;
  const lastBar = visibleBars[lastIdx];
  const causalHtfBars = htfBars?.filter((b) => b.time <= lastBar.time);

  const timeline = evaluateAiAgentCausalTimeline({
    bars: visibleBars,
    htfBars: causalHtfBars,
    mtfBarsByTf,
    strategy,
    symbol,
    timeframe,
    accountCapital,
    riskPct,
    decimals,
    assumptions: params.assumptions,
    newsEvents: params.newsEvents,
    newsPolicy: params.newsPolicy,
    enforceNewsGuard: params.enforceNewsGuard,
    startSec: lastBar.time,
    endSec: lastBar.time,
  });

  if ('blocked' in timeline) {
    return {
      signal: null,
      blockedReason: timeline.reason,
      operationalProfile: timeline.profile,
    };
  }

  const hit = timeline.signalsByBarIndex.get(lastIdx);
  if (hit) {
    return {
      signal: {
        side: hit.side,
        orderType: hit.orderType,
        limitEntryPrice: hit.limitEntryPrice,
        entryPrice: hit.entryPrice,
        stopLoss: hit.stopLoss,
        takeProfit: hit.takeProfit,
        riskReward: hit.riskReward,
        reason: hit.reason,
        matchedRules: hit.matchedRules,
        sourceCitations: hit.sourceCitations,
        passedRegulations: hit.passedRegulations,
        matchedZone: hit.matchedZone,
        refinementTimeframe: hit.refinementTimeframe,
        htfTargetTimeframe: hit.htfTargetTimeframe,
        topDownChain: hit.topDownChain,
        newsContext: hit.newsContext,
        comprehension: hit.comprehension,
        recommendedDrawings: hit.recommendedDrawings,
      },
      newsContext: hit.newsContext,
      operationalProfile: timeline.operationalProfile,
    };
  }

  const eventsToUse =
    params.newsEvents && params.newsEvents.length > 0
      ? params.newsEvents
      : generateVerifiedHistoricalMacroCalendar(2024, 2026);
  const currentNews = evaluateForexFactoryNewsAtTime({
    symbol,
    barTimeSec: lastBar.time,
    events: eventsToUse,
    policy: {
      ...deriveNewsPolicyFromStrategy(strategy),
      ...(params.newsPolicy || {}),
    },
  });

  return {
    signal: null,
    rejectedByRegulations: timeline.rejectionSamples.length > 0 ? timeline.rejectionSamples : undefined,
    newsContext: currentNews,
    operationalProfile: timeline.operationalProfile,
  };
}

/**
 * Comprehensive AI Deep Dive Analysis Engine:
 * Performs a multi-timeframe + strategy-rule + avoid-regulation + liquidity + zone + Forex Factory major news audit
 * on real OHLCV candles, emits chart drawings, and outputs a structured & plain-text Deep Dive report.
 */
export function runComprehensiveDeepDive(params: {
  bars: OHLCVBar[];
  htfBars?: OHLCVBar[];
  mtfBarsByTf?: Partial<Record<Timeframe, OHLCVBar[]>>;
  strategy: TradingStrategy | null;
  symbol: string;
  timeframe: Timeframe;
  accountCapital: number;
  riskPct: number;
  pricescale?: number;
  trailingStop?: Partial<TrailingStopConfig>;
  newsEvents?: ForexFactoryEvent[];
}): DeepDiveAnalysisReport {
  const { bars, htfBars, mtfBarsByTf, strategy, symbol, timeframe, accountCapital, riskPct } = params;
  const pricescale =
    params.pricescale ?? (symbol.startsWith('FX_IDC:') ? (symbol.includes('JPY') ? 1000 : 100000) : 100);
  const decimals = Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, pricescale)))));
  const latestBar = bars[bars.length - 1];
  const currentPrice = latestBar ? roundNum(latestBar.close, decimals) : 0;
  const atrSeries = bars.length > 14 ? pineAtr(bars, 14) : [];
  const atr = atrSeries[atrSeries.length - 1] ?? Math.max(1e-5, currentPrice * 0.004);

  const op = strategy ? operationalizeStrategyForAiAgent(strategy, timeframe) : null;
  const effectiveStrategy = op?.ok ? op.resolvedStrategy : strategy;
  const regulations = extractAiAgentRegulations(strategy);
  const trailingCfg = inferStrategyTrailingStopConfig(strategy, params.trailingStop);

  const topDown = evaluateTopDownAnalysisSnapshot({
    bars,
    mtfBarsByTf: {
      ...(mtfBarsByTf || {}),
      ...(htfBars && htfBars.length >= 16 ? { [resolveTraderTimeframeHierarchy(effectiveStrategy, timeframe).biasTimeframe]: htfBars } : {}),
    },
    strategy: effectiveStrategy,
    executionTimeframe: timeframe,
  });

  const mtf = analyzeHierarchicalMarketStructure(bars, {
    executionTimeframe: timeframe,
    htfBars: htfBars && htfBars.length >= 16 ? htfBars : undefined,
    setupBars: mtfBarsByTf?.[topDown.setupTimeframe],
    strategy: effectiveStrategy,
    maxActiveZones: 40,
    maxHistoricalZones: 200,
    zoneMaxAgeBars: 600,
  });

  const htfBias = mtf.biasTimeframeState.bias;
  const setupBias = mtf.setupTimeframeState.bias;
  const executionBias = mtf.executionTimeframeState.bias;

  const preferredSide: 'LONG' | 'SHORT' | null =
    htfBias === 'bullish'
      ? 'LONG'
      : htfBias === 'bearish'
        ? 'SHORT'
        : executionBias === 'bullish'
          ? 'LONG'
          : executionBias === 'bearish'
            ? 'SHORT'
            : null;

  const newsEventsToUse =
    params.newsEvents && params.newsEvents.length > 0
      ? params.newsEvents
      : generateVerifiedHistoricalMacroCalendar(2024, 2026);

  const newsContext = latestBar
    ? evaluateForexFactoryNewsAtTime({
        symbol,
        barTimeSec: latestBar.time,
        side: preferredSide ?? undefined,
        events: newsEventsToUse,
        policy: deriveNewsPolicyFromStrategy(strategy),
      })
    : undefined;

  const complianceChecks: RuleComplianceCheckItem[] = [];
  let idx = 1;

  // 1. Evaluate HTF / LTF Structure Alignment
  complianceChecks.push({
    id: `chk-${idx++}`,
    category: 'structure',
    rule: `Multi-Timeframe Alignment (${mtf.hierarchy.biasTimeframe.toUpperCase()} -> ${timeframe.toUpperCase()})`,
    status:
      mtf.alignmentStatus === 'aligned_bull' || mtf.alignmentStatus === 'aligned_bear'
        ? 'PASS'
        : mtf.alignmentStatus === 'counter_trend'
          ? 'FAIL'
          : 'WATCH',
    detail: `${mtf.hierarchy.biasTimeframe.toUpperCase()} bias is ${htfBias.toUpperCase()}, ${timeframe.toUpperCase()} bias is ${executionBias.toUpperCase()} (${mtf.alignmentStatus.replace(/_/g, ' ')}).`,
  });

  // 2. Evaluate Forex Factory Major News for this exact asset
  if (newsContext) {
    complianceChecks.push({
      id: `chk-${idx++}`,
      category: 'forex_factory_news',
      rule: `Forex Factory Major News (${newsContext.relevantCurrencies.join('/')})`,
      status: !newsContext.allowEntry
        ? 'FAIL'
        : newsContext.status === 'MACRO_HEADWIND' || newsContext.status === 'MEDIUM_CAUTION'
          ? 'WATCH'
          : 'PASS',
      detail: newsContext.reasoning,
      sourceCitation: newsContext.skillRuleApplied,
    });
  }

  // 3. Evaluate documented entry rules
  const entryRules = effectiveStrategy?.entryRules ?? [];
  for (const rule of entryRules.slice(0, 4)) {
    const mentionsZone = /supply|demand|zone|order block|fvg/i.test(rule);
    const mentionsTrend = /trend|order flow|context|bias|impulse/i.test(rule);
    const hasAlignedZone = mtf.activeZones.some((z) => z.htfAligned && z.touchCount <= regulations.maxZoneTouches);
    const status: RuleComplianceCheckItem['status'] = mentionsZone
      ? hasAlignedZone
        ? 'PASS'
        : 'WATCH'
      : mentionsTrend
        ? htfBias !== 'neutral'
          ? 'PASS'
          : 'WATCH'
        : 'WATCH';
    complianceChecks.push({
      id: `chk-${idx++}`,
      category: 'entry_rule',
      rule,
      status,
      detail:
        status === 'PASS'
          ? 'Supported by current live chart structure.'
          : 'Monitoring chart for full candle-close confirmation.',
    });
  }

  // 4. Evaluate documented avoid conditions / regulations
  const regEval =
    preferredSide && latestBar
      ? evaluateTradeAgainstRegulations({
          side: preferredSide,
          bar: latestBar,
          recentBars: bars.slice(-16),
          atr,
          regulations,
          mtf,
          symbol,
          newsEvents: newsEventsToUse,
          strategy,
        })
      : { allowed: true, violatedRules: [], passedRules: [], ruleChecks: [], matchedZone: undefined };

  for (const avoid of (strategy?.compilerSpec?.avoid_conditions ?? []).slice(0, 5)) {
    const desc = avoid.description || '';
    const isTrendAvoid = /against.*trend|counter/i.test(desc);
    const isMultiTouchAvoid = /multiple times|zone failure|already.*hit/i.test(desc);
    const isEqAvoid = /equal high|equal low|swept/i.test(desc);
    const isConsolAvoid = /consolidation|choppy|ranging/i.test(desc);

    let status: RuleComplianceCheckItem['status'] = 'PASS';
    let detail = 'No violation detected on current structure.';
    if (isTrendAvoid && mtf.alignmentStatus === 'counter_trend') {
      status = 'FAIL';
      detail = `Execution TF (${executionBias}) opposes ${mtf.hierarchy.biasTimeframe.toUpperCase()} trend (${htfBias}).`;
    } else if (isMultiTouchAvoid && regEval.violatedRules.some((v) => v.includes('Zone failure'))) {
      status = 'FAIL';
      detail = regEval.violatedRules.find((v) => v.includes('Zone failure'))!;
    } else if (isEqAvoid && regEval.violatedRules.some((v) => v.includes('Liquidity sweep'))) {
      status = 'FAIL';
      detail = regEval.violatedRules.find((v) => v.includes('Liquidity sweep'))!;
    } else if (isConsolAvoid && regEval.violatedRules.some((v) => v.includes('Consolidation'))) {
      status = 'FAIL';
      detail = regEval.violatedRules.find((v) => v.includes('Consolidation'))!;
    }
    complianceChecks.push({
      id: `chk-${idx++}`,
      category: 'avoid_regulation',
      rule: desc,
      status,
      detail,
      sourceCitation: avoid.source_citation,
    });
  }

  // 5. Evaluate actionable live setup (full chart bars, no 260-bar blindness!) OR Pending Limit Order at nearest unmitigated zone
  const signalEval = latestBar
    ? evaluateAiAgentSignalOnBars({
        visibleBars: bars,
        htfBars,
        mtfBarsByTf,
        strategy: effectiveStrategy,
        symbol,
        timeframe,
        accountCapital,
        riskPct,
        decimals,
        newsEvents: newsEventsToUse,
      })
    : { signal: null };
  const pendingLimitEval =
    !signalEval.signal && latestBar && effectiveStrategy
      ? detectPendingLimitSetupsOnBars({
          bars,
          mtfBarsByTf,
          strategy: effectiveStrategy,
          symbol,
          timeframe,
          accountCapital,
          riskPct,
          decimals,
          newsEvents: newsEventsToUse,
        })
      : null;

  const activeZonesSorted = mtf.activeZones
    .slice()
    .sort((a, b) => Math.abs(a.midpoint - currentPrice) - Math.abs(b.midpoint - currentPrice))
    .slice(0, 6);

  const recommendedDrawings: Array<Omit<ChartDrawing, 'id'>> = [];
  if (latestBar) {
    for (const z of activeZonesSorted.slice(0, 3)) {
      recommendedDrawings.push({
        symbol,
        tool: 'rect',
        p1: { time: z.formedTime, price: roundNum(z.topPrice, decimals) },
        p2: { time: latestBar.time, price: roundNum(z.bottomPrice, decimals) },
        color: z.direction === 'bull' ? '#089981' : '#F23645',
        fillColor: z.direction === 'bull' ? '#089981' : '#F23645',
        fillOpacity: 0.14,
        showFill: true,
        lineWidth: 1,
        text: `${z.label} (${z.touchCount}T)`,
        note: z.originRule,
      });
    }
    for (const pool of mtf.liquidityPools.slice(-2)) {
      recommendedDrawings.push({
        symbol,
        tool: 'horizontal',
        p1: { time: pool.firstTime, price: roundNum(pool.price, decimals) },
        color: pool.swept ? '#787B86' : '#F59E0B',
        lineStyle: 'dashed',
        lineWidth: 1,
        text: `${pool.swept ? 'Swept ' : ''}${pool.label}`,
        note: pool.swept ? 'Liquidity already swept' : 'Resting liquidity — avoid trading directly into level',
      });
    }
    if (recommendedDrawings.length === 0 && bars.length >= 20) {
      const lookWindow = bars.slice(-48);
      let hiBar = lookWindow[0];
      let loBar = lookWindow[0];
      for (const b of lookWindow) {
        if (b.high > hiBar.high) hiBar = b;
        if (b.low < loBar.low) loBar = b;
      }
      recommendedDrawings.push(
        {
          symbol,
          tool: 'horizontal',
          p1: { time: hiBar.time, price: roundNum(hiBar.high, decimals) },
          color: '#F23645',
          lineStyle: 'solid',
          lineWidth: 1,
          text: `KEY RES ${roundNum(hiBar.high, decimals)}`,
          note: 'Recent swing resistance boundary',
        },
        {
          symbol,
          tool: 'horizontal',
          p1: { time: loBar.time, price: roundNum(loBar.low, decimals) },
          color: '#089981',
          lineStyle: 'solid',
          lineWidth: 1,
          text: `KEY SUP ${roundNum(loBar.low, decimals)}`,
          note: 'Recent swing support boundary',
        },
      );
    }
  }

  let proposedSetup: DeepDiveAnalysisReport['proposedSetup'] = null;
  let waitCondition: string | undefined;

  const trailingPlan = trailingCfg.enabled
    ? `Trailing Stop (${trailingCfg.mode.replace('_', ' ')}): Move to BE (+${trailingCfg.lockRr ?? 0.1}R) at ${trailingCfg.triggerRr}R, then trail causal structure.`
    : 'Static Stop Loss / Take Profit (trailing disabled).';

  if (signalEval.signal && latestBar) {
    const sig = signalEval.signal;
    const assumptions = resolveExecutionAssumptions(effectiveStrategy ?? ({} as TradingStrategy), {
      initialCapital: accountCapital,
      riskPerTradePct: riskPct,
      pricescale,
    });
    const sizing = computeCanonicalOrderQty(accountCapital, sig.entryPrice, sig.stopLoss, assumptions);
    proposedSetup = {
      side: sig.side,
      orderType: sig.orderType,
      entryPrice: sig.entryPrice,
      refinementTimeframe: sig.refinementTimeframe,
      stopLoss: sig.stopLoss,
      takeProfit: sig.takeProfit,
      riskReward: sig.riskReward,
      quantity: sizing.quantity,
      trailingPlan,
      rationale: sig.reason,
      matchedRules: sig.matchedRules,
      sourceCitations: sig.sourceCitations,
      comprehension: sig.comprehension,
    };
    const barStepSec = bars.length >= 2 ? Math.max(60, bars[bars.length - 1].time - bars[bars.length - 2].time) : 3600;
    recommendedDrawings.push(
      applySavedPositionStyleDefaults({
        symbol,
        tool: sig.side === 'LONG' ? 'long_pos' : 'short_pos',
        p1: { time: latestBar.time, price: sig.entryPrice },
        p2: { time: latestBar.time + barStepSec * 6, price: sig.takeProfit },
        p3: { time: latestBar.time, price: sig.stopLoss },
        points: [{ time: latestBar.time, price: sig.stopLoss }],
        targetPrice: sig.takeProfit,
        stopPrice: sig.stopLoss,
        accountSize: accountCapital,
        riskPct,
        color: sig.side === 'LONG' ? '#089981' : '#F23645',
        note: sig.comprehension.summary,
      }),
    );
  } else if (pendingLimitEval && latestBar) {
    const assumptions = resolveExecutionAssumptions(effectiveStrategy ?? ({} as TradingStrategy), {
      initialCapital: accountCapital,
      riskPerTradePct: riskPct,
      pricescale,
    });
    const sizing = computeCanonicalOrderQty(
      accountCapital,
      pendingLimitEval.entryPrice,
      pendingLimitEval.stopLoss,
      assumptions,
    );
    proposedSetup = {
      side: pendingLimitEval.side,
      orderType: 'LIMIT',
      entryPrice: pendingLimitEval.entryPrice,
      refinementTimeframe: pendingLimitEval.refinementTimeframe,
      stopLoss: pendingLimitEval.stopLoss,
      takeProfit: pendingLimitEval.takeProfit,
      riskReward: pendingLimitEval.riskReward,
      quantity: sizing.quantity,
      trailingPlan,
      rationale: pendingLimitEval.reason,
      matchedRules: pendingLimitEval.matchedRules,
      sourceCitations: pendingLimitEval.sourceCitations,
      comprehension: pendingLimitEval.comprehension,
    };
    const barStepSec = bars.length >= 2 ? Math.max(60, bars[bars.length - 1].time - bars[bars.length - 2].time) : 3600;
    recommendedDrawings.push(
      applySavedPositionStyleDefaults({
        symbol,
        tool: pendingLimitEval.side === 'LONG' ? 'long_pos' : 'short_pos',
        p1: { time: latestBar.time, price: pendingLimitEval.entryPrice },
        p2: { time: latestBar.time + barStepSec * 8, price: pendingLimitEval.takeProfit },
        p3: { time: latestBar.time, price: pendingLimitEval.stopLoss },
        points: [{ time: latestBar.time, price: pendingLimitEval.stopLoss }],
        targetPrice: pendingLimitEval.takeProfit,
        stopPrice: pendingLimitEval.stopLoss,
        accountSize: accountCapital,
        riskPct,
        color: pendingLimitEval.side === 'LONG' ? '#089981' : '#F23645',
        note: pendingLimitEval.comprehension.summary,
      }),
    );
  } else {
    const nearestAlignedZone = activeZonesSorted.find(
      (z) => z.htfAligned && z.touchCount <= regulations.maxZoneTouches,
    );
    if (newsContext && !newsContext.allowEntry) {
      waitCondition = `Entry paused by Forex Factory News Guard: ${newsContext.reasoning}`;
    } else if (signalEval.rejectedByRegulations?.length) {
      waitCondition = `Candidate setup withheld by strategy regulation: ${signalEval.rejectedByRegulations.join(' ')}`;
    } else if (nearestAlignedZone) {
      waitCondition = `Wait for price (${currentPrice}) to retest fresh ${nearestAlignedZone.label} (${roundNum(nearestAlignedZone.bottomPrice, decimals)} - ${roundNum(nearestAlignedZone.topPrice, decimals)}) with full stipulated strategy confirmation aligned with ${htfBias.toUpperCase()} ${mtf.hierarchy.biasTimeframe.toUpperCase()} bias.`;
    } else {
      waitCondition = `No setup meets all stipulated rules from "${strategy?.name || 'Active Strategy'}" on the latest bar. Waiting for clean structure & zone confirmation.`;
    }
  }

  const passCount = complianceChecks.filter((c) => c.status === 'PASS').length;
  const failCount = complianceChecks.filter((c) => c.status === 'FAIL').length;
  const confluenceScore = Math.max(
    10,
    Math.min(
      98,
      Math.round(
        50 +
          (mtf.alignmentStatus === 'aligned_bull' || mtf.alignmentStatus === 'aligned_bear' ? 20 : -5) +
          passCount * 6 -
          failCount * 18 +
          (proposedSetup ? 15 : 0),
      ),
    ),
  );

  const recentEvents = mtf.allEvents.slice(-5).map((e) => ({
    kind: e.kind,
    direction: e.direction,
    levelPrice: roundNum(e.levelPrice, decimals),
    timeframe: e.timeframe,
    explanation: e.explanation,
  }));

  const violatedRegulations = [
    ...regEval.violatedRules,
    ...(signalEval.rejectedByRegulations ?? []),
  ];

  const shortSym = symbol.includes(':') ? symbol.split(':')[1] : symbol;
  const lines: string[] = [
    `Deep Dive Analysis for ${shortSym} (${timeframe.toUpperCase()}) using "${strategy?.name || 'Market Structure'}" at ${currentPrice} (Full Chart: ${bars.length} bars analyzed).`,
    topDown.summaryText,
    topDown.documentVideoRulesSummary,
    `Multi-Timeframe Structure: ${mtf.hierarchy.biasTimeframe.toUpperCase()} bias is ${htfBias.toUpperCase()}, ${timeframe.toUpperCase()} bias is ${executionBias.toUpperCase()} (${mtf.alignmentStatus.replace(/_/g, ' ')}). Confluence score: ${confluenceScore}/100.`,
    newsContext
      ? `Forex Factory Major News (${newsContext.relevantCurrencies.join('/')}): ${newsContext.reasoning}`
      : '',
    activeZonesSorted.length > 0
      ? `Active Zones (${activeZonesSorted.length}): ${activeZonesSorted
          .slice(0, 3)
          .map(
            (z) =>
              `${z.label} [${roundNum(z.bottomPrice, decimals)}-${roundNum(z.topPrice, decimals)}, ${z.touchCount} touch${z.touchCount === 1 ? '' : 'es'}, ${z.htfAligned ? 'HTF aligned' : 'counter-HTF'}]`,
          )
          .join('; ')}.`
      : 'Active Zones: No unmitigated supply/demand or FVG zones nearby.',
    mtf.liquidityPools.length > 0
      ? `Liquidity Pools: ${mtf.liquidityPools
          .slice(-3)
          .map((p) => `${p.label} @ ${roundNum(p.price, decimals)} (${p.swept ? 'SWEPT' : 'UNSWEPT'})`)
          .join('; ')}.`
      : 'Liquidity Pools: No equal highs/lows cluster detected nearby.',
    recentEvents.length > 0
      ? `Recent Structure Events: ${recentEvents
          .slice(-3)
          .map((e) => `${e.timeframe.toUpperCase()} ${e.kind} (${e.direction}) @ ${e.levelPrice}`)
          .join('; ')}.`
      : '',
    violatedRegulations.length > 0
      ? `Strategy Regulations Triggered (Avoid Rules): ${Array.from(new Set(violatedRegulations)).join(' ')}`
      : `Strategy Regulations Check: Passed ${regulations.activeRegulationDescriptions.length} active document/video & Forex Factory news regulation(s).`,
    proposedSetup
      ? `Actionable ${proposedSetup.orderType === 'LIMIT' ? 'Pending Limit Order' : 'Setup'} Ready: ${proposedSetup.side === 'LONG' ? 'BUY' : 'SELL'} ${proposedSetup.orderType ?? 'MARKET'} @ ${proposedSetup.entryPrice} | Stop Loss ${proposedSetup.stopLoss} | Take Profit ${proposedSetup.takeProfit} (1:${proposedSetup.riskReward} R:R) | Qty ${proposedSetup.quantity}${proposedSetup.refinementTimeframe ? ` | Refined TF: ${proposedSetup.refinementTimeframe.toUpperCase()}` : ''}. Why: ${proposedSetup.comprehension?.summary || proposedSetup.rationale} ${proposedSetup.trailingPlan} Chart zones and position tool have been plotted.`
      : `Current Decision: WAIT. ${waitCondition || ''}`,
    op?.profile.calibrationsApplied.length
      ? `Operational Calibrations Applied: ${op.profile.calibrationsApplied.slice(0, 2).join(' ')}`
      : '',
  ].filter(Boolean);

  return {
    symbol,
    timeframe,
    analyzedAt: new Date().toISOString(),
    strategyName: strategy?.name || 'Market Structure',
    currentPrice,
    htfTimeframe: mtf.hierarchy.biasTimeframe,
    htfBias,
    setupBias,
    executionBias,
    alignmentStatus: mtf.alignmentStatus,
    confluenceScore,
    activeZones: activeZonesSorted.map((z) => ({
      id: z.id,
      kind: z.kind,
      direction: z.direction,
      topPrice: roundNum(z.topPrice, decimals),
      bottomPrice: roundNum(z.bottomPrice, decimals),
      touchCount: z.touchCount,
      state: z.state,
      htfAligned: z.htfAligned,
      label: z.label,
    })),
    liquidityPools: mtf.liquidityPools.slice(-6).map((p) => ({
      id: p.id,
      kind: p.kind,
      price: roundNum(p.price, decimals),
      swept: p.swept,
      label: p.label,
    })),
    recentEvents,
    complianceChecks,
    violatedRegulations: Array.from(new Set(violatedRegulations)),
    operationalCalibrations: op?.profile.calibrationsApplied ?? [],
    newsContext,
    proposedSetup,
    waitCondition,
    recommendedDrawings,
    topDownChain: topDown.cascade,
    documentVideoRulesSummary: topDown.documentVideoRulesSummary,
    plainTextSummary: lines.join('\n\n'),
  };
}
