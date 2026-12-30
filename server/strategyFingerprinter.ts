import { createHash } from 'node:crypto';
import type {
  FingerprintConflictItem,
  FingerprintRelationship,
  StrategyFingerprintMatchReport,
  StrategyOperationalFingerprint,
  TraderMethodologyProfile,
  TradingStrategy,
} from '../src/types/trading';
import { normalizeTraderSlug } from '../src/lib/strategyPersistence';

function sha256(value: unknown): string {
  const payload = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  return createHash('sha256').update(payload).digest('hex');
}

function normToken(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9:._\s/-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function uniqueSorted(items: string[]): string[] {
  return Array.from(new Set(items.map(normToken).filter(Boolean))).sort();
}

function extractModelVariantTag(strategy: Partial<TradingStrategy>): string | undefined {
  if (strategy.modelVariantName?.trim()) return normToken(strategy.modelVariantName);
  const hay = `${strategy.name || ''} ${strategy.methodology || ''}`.toLowerCase();
  const hasAggressive = /\baggressive\b/.test(hay);
  const hasConservative = /\bconservative\b/.test(hay);
  // If a single strategy title explicitly bundles both opposing variants, do not pick one arbitrarily
  if (hasAggressive && hasConservative) return undefined;
  const hasContinuation = /\bcontinuation\b/.test(hay);
  const hasReversal = /\breversal\b/.test(hay);
  if (hasContinuation && hasReversal) return undefined;

  const priorityVariants: Array<[RegExp, string]> = [
    [/\baggressive\b/, 'aggressive_model'],
    [/\bconservative\b/, 'conservative_model'],
    [/\bcontinuation\b/, 'continuation_model'],
    [/\breversal\b/, 'reversal_model'],
    [/\bscalp(?:ing)?\b/, 'scalping_model'],
    [/\bswing\b/, 'swing_model'],
    [/\bbreakout\b/, 'breakout_model'],
    [/\bmean\s+reversion\b/, 'mean_reversion_model'],
    [/\bconfirmation\s+model\b/, 'confirmation_model'],
  ];
  for (const [re, tag] of priorityVariants) {
    if (re.test(hay)) return tag;
  }
  return undefined;
}

function detectBosConfirmationMode(text: string): 'body_close' | 'wick_break' | null {
  const lower = text.toLowerCase();
  const hasBody =
    /\b(candle\s*body|body\s+clos(?:e|ure)|clos(?:e|ing)\s+beyond|full\s+candle\s+close|body\s+break)\b/.test(
      lower,
    );
  const hasWick =
    /\b(wick\s+(?:break|only|through|sweep\s+counts\s+as\s+bos)|accepts?\s+(?:a\s+)?wick[- ]based|wick\s+penetration\s+(?:confirms?|counts))\b/.test(
      lower,
    );
  if (hasBody && !hasWick) return 'body_close';
  if (hasWick && !hasBody) return 'wick_break';
  return null;
}

function extractStopLossClass(strategy: Partial<TradingStrategy>): string | null {
  const slMode = strategy.compilerSpec?.executable_logic?.stop_loss_rule?.mode;
  if (slMode && slMode !== 'UNSPECIFIED') return `mode:${slMode}`;
  const text = [
    ...(strategy.exitRules || []),
    ...(strategy.compilerSpec?.risk_management_rules || []).map((r) => r.description),
    strategy.compilerSpec?.implementation_spec?.stop_loss_rule || '',
  ]
    .join(' ')
    .toLowerCase();
  if (/\b(above|below|beyond)\s+(?:the\s+)?(?:supply|demand|order\s*block|zone|fvg)\b/.test(text)) {
    return 'zone_edge';
  }
  if (/\b(swing\s+high|swing\s+low|protected\s+(?:high|low)|structural\s+swing)\b/.test(text)) {
    return 'swing_structure';
  }
  if (/\b(\d+(?:\.\d+)?\s*x?\s*atr|atr\s*mult)\b/.test(text)) {
    return 'atr_multiple';
  }
  if (/\b(\d+(?:\.\d+)?\s*pips?)\b/.test(text)) {
    return 'fixed_pips';
  }
  return null;
}

function extractRrRatios(strategy: Partial<TradingStrategy>): string[] {
  const rrText = [
    strategy.compilerSpec?.risk_reward_ratio || '',
    strategy.compilerSpec?.implementation_spec?.take_profit_rule || '',
    ...(strategy.exitRules || []),
    ...(strategy.compilerSpec?.explicit_exit_rules || []).map((r) => r.description),
  ].join(' ');
  const found = new Set<string>();
  for (const m of rrText.matchAll(/\b1\s*:\s*(\d+(?:\.\d+)?)\b/g)) {
    found.add(`1:${Number(m[1])}`);
  }
  const tpRule = strategy.compilerSpec?.executable_logic?.take_profit_rule;
  const tpVal = tpRule?.value ?? (tpRule as { rr_ratio?: number } | undefined)?.rr_ratio;
  if (tpRule?.mode === 'fixed_rr' && typeof tpVal === 'number' && tpVal > 0) {
    found.add(`1:${tpVal}`);
  }
  return Array.from(found).sort();
}

function collectStrategyCorpus(strategy: Partial<TradingStrategy>): string {
  const spec = strategy.compilerSpec;
  return [
    strategy.methodology || '',
    strategy.description || '',
    ...(strategy.entryRules || []),
    ...(strategy.exitRules || []),
    ...(spec?.explicit_entry_rules || []).map((r) => r.description),
    ...(spec?.explicit_exit_rules || []).map((r) => r.description),
    ...(spec?.risk_management_rules || []).map((r) => r.description),
    ...(spec?.avoid_conditions || []).map((r) => r.description),
    ...(spec?.operational_definitions || []).map((d) => `${d.concept}: ${d.operational_definition}`),
  ].join(' \n ');
}

/**
 * Computes a deterministic operational + visual fingerprint for any trading strategy.
 * Separates executable trading behavior (operationalHash) from visual styling (visualHash)
 * so chart color/label preference changes never masquerade as a new strategy.
 */
export function computeStrategyOperationalFingerprint(
  strategy: Partial<TradingStrategy>,
): StrategyOperationalFingerprint {
  const spec = strategy.compilerSpec;
  const exec = spec?.executable_logic;
  const corpus = collectStrategyCorpus(strategy);

  // 1. Market structure signature
  const structureTokens: string[] = [];
  const bosMode = detectBosConfirmationMode(corpus);
  if (bosMode) structureTokens.push(`bos_confirmation:${bosMode}`);
  for (const def of spec?.operational_definitions || []) {
    if (/\b(bos|choch|mss|structure|swing|protected|external|internal|inducement)\b/i.test(def.concept)) {
      structureTokens.push(`def:${normToken(def.concept)}=${normToken(def.operational_definition).slice(0, 80)}`);
    }
  }
  for (const c of [...(exec?.long_conditions || []), ...(exec?.short_conditions || [])]) {
    if (/^(bos|choch|trend_structure|liquidity_sweep|order_block|fvg|supply_zone|demand_zone)/.test(c.type)) {
      structureTokens.push(`cond:${c.type}:${c.tf || 'current'}:${c.zone_source || ''}`);
    }
  }

  // 2. Directional bias signature
  const biasTokens: string[] = [];
  if (exec?.direction) biasTokens.push(`direction:${exec.direction}`);
  if (exec?.htf_timeframe) biasTokens.push(`htf:${exec.htf_timeframe}`);
  for (const c of [...(exec?.long_conditions || []), ...(exec?.short_conditions || [])]) {
    if (c.tf && c.tf !== 'current') {
      biasTokens.push(`htf_cond:${c.tf}:${c.type}`);
    }
  }
  if (spec?.implementation_spec?.market_conditions) {
    biasTokens.push(`context:${normToken(spec.implementation_spec.market_conditions).slice(0, 90)}`);
  }

  // 3. Entry sequence signature (order-sensitive when execution_mode === 'ordered_sequence')
  const execMode = exec?.execution_mode || 'all_conditions';
  const entryTokens: string[] = [`mode:${execMode}`];
  if (exec?.long_conditions?.length || exec?.short_conditions?.length) {
    (exec.long_conditions || []).forEach((c, idx) => {
      const prefix = execMode === 'ordered_sequence' ? `L${idx + 1}` : 'L';
      entryTokens.push(
        `${prefix}:${c.type}:tf=${c.tf || 'current'}:p=${c.period ?? ''}:lb=${c.lookback ?? ''}:lv=${c.level ?? ''}`,
      );
    });
    (exec.short_conditions || []).forEach((c, idx) => {
      const prefix = execMode === 'ordered_sequence' ? `S${idx + 1}` : 'S';
      entryTokens.push(
        `${prefix}:${c.type}:tf=${c.tf || 'current'}:p=${c.period ?? ''}:lb=${c.lookback ?? ''}:lv=${c.level ?? ''}`,
      );
    });
  } else {
    for (const r of strategy.entryRules || []) {
      entryTokens.push(`rule:${normToken(r).slice(0, 100)}`);
    }
  }

  // 4. Confirmation signature
  const confirmTokens: string[] = [];
  for (const c of [...(exec?.long_conditions || []), ...(exec?.short_conditions || [])]) {
    if (
      /^(choch|engulfing|pin_bar|inside_bar|displacement|volume_spike|rsi_|macd_|stoch_)/.test(c.type)
    ) {
      confirmTokens.push(`confirm:${c.type}:${c.min_body_pct ?? ''}:${c.wick_ratio ?? ''}`);
    }
  }
  if (spec?.pre_entry_checklist?.length) {
    for (const item of spec.pre_entry_checklist) {
      confirmTokens.push(`check:${normToken(item).slice(0, 70)}`);
    }
  }

  // 5. Invalidation / Stop-Loss signature
  const invalidationTokens: string[] = [];
  const slClass = extractStopLossClass(strategy);
  if (slClass) invalidationTokens.push(`sl:${slClass}`);
  if (exec?.stop_loss_rule) {
    const slAny = exec.stop_loss_rule as Record<string, unknown>;
    invalidationTokens.push(
      `sl_spec:${exec.stop_loss_rule.mode}:${slAny.value ?? slAny.atr_mult ?? ''}:${slAny.lookback ?? slAny.swing_lookback ?? ''}:${slAny.buffer_atr ?? ''}`,
    );
  }
  for (const a of spec?.avoid_conditions || []) {
    invalidationTokens.push(`avoid:${normToken(a.description).slice(0, 80)}`);
  }

  // 6. Exit / Take-Profit signature
  const exitTokens: string[] = [];
  if (exec?.take_profit_rule) {
    const tpAny = exec.take_profit_rule as Record<string, unknown>;
    exitTokens.push(
      `tp_spec:${exec.take_profit_rule.mode}:${tpAny.value ?? tpAny.rr_ratio ?? ''}:${tpAny.lookback ?? ''}`,
    );
  }
  for (const rr of extractRrRatios(strategy)) {
    exitTokens.push(`rr:${rr}`);
  }
  if (exitTokens.length === 0) {
    for (const r of strategy.exitRules || []) {
      exitTokens.push(`exit:${normToken(r).slice(0, 100)}`);
    }
  }

  const timeframeSignature = `${strategy.timeframe || 'unspecified'}|htf:${exec?.htf_timeframe || 'none'}`;
  const sessionSignature = uniqueSorted(
    (exec?.session_filter?.length ? exec.session_filter : strategy.preferredSessions) || [],
  );
  const modelVariantName = extractModelVariantTag(strategy);

  const operationalPayload = {
    engineType: strategy.engineType || 'price_action',
    marketStructureSignature: uniqueSorted(structureTokens),
    biasSignature: uniqueSorted(biasTokens),
    entrySequenceSignature: execMode === 'ordered_sequence' ? entryTokens.map(normToken) : uniqueSorted(entryTokens),
    confirmationSignature: uniqueSorted(confirmTokens),
    invalidationSignature: uniqueSorted(invalidationTokens),
    exitSignature: uniqueSorted(exitTokens),
    timeframeSignature,
    sessionSignature,
  };

  // Visual presentation signature — completely decoupled from operationalHash
  const visualPayload = {
    visualStyle: (spec?.visual_style || [])
      .map((v) => ({
        element: normToken(v.element),
        label: normToken(v.label),
        color: normToken(v.color_hex),
        lineStyle: v.line_style,
        markerShape: normToken(v.marker_shape),
      }))
      .sort((a, b) => `${a.element}:${a.label}`.localeCompare(`${b.element}:${b.label}`)),
    visualSpec: strategy.visualSpec
      ? {
          styleCategory: strategy.visualSpec.styleCategory,
          showLiquidityZones: Boolean(strategy.visualSpec.showLiquidityZones),
          showFairValueGaps: Boolean(strategy.visualSpec.showFairValueGaps),
          showOrderBlocks: Boolean(strategy.visualSpec.showOrderBlocks),
          showStructureLabels: Boolean(strategy.visualSpec.showStructureLabels),
          showBreakOfStructure: Boolean(strategy.visualSpec.showBreakOfStructure),
          showSessionBoxes: Boolean(strategy.visualSpec.showSessionBoxes),
          overlayIndicators: (strategy.visualSpec.overlayIndicators || [])
            .map((ind) => `${ind.type}:${ind.period}:${normToken(ind.color || '')}`)
            .sort(),
        }
      : null,
  };

  const operationalHash = sha256(operationalPayload);
  const visualHash = sha256(visualPayload);
  const fullHash = sha256({ operationalHash, visualHash });

  return {
    operationalHash,
    visualHash,
    fullHash,
    marketStructureSignature: operationalPayload.marketStructureSignature,
    biasSignature: operationalPayload.biasSignature,
    entrySequenceSignature: operationalPayload.entrySequenceSignature,
    confirmationSignature: operationalPayload.confirmationSignature,
    invalidationSignature: operationalPayload.invalidationSignature,
    exitSignature: operationalPayload.exitSignature,
    timeframeSignature,
    sessionSignature,
    modelVariantName,
  };
}

function jaccardOverlapPct(a: string[], b: string[]): number {
  const setA = new Set(a.filter(Boolean));
  const setB = new Set(b.filter(Boolean));
  if (setA.size === 0 && setB.size === 0) return 100;
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const item of setA) {
    if (setB.has(item)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? Math.round((inter / union) * 100) : 0;
}

function flattenOperationalTokens(fp: StrategyOperationalFingerprint): string[] {
  return [
    ...fp.marketStructureSignature,
    ...fp.biasSignature,
    ...fp.entrySequenceSignature,
    ...fp.confirmationSignature,
    ...fp.invalidationSignature,
    ...fp.exitSignature,
    `tf:${fp.timeframeSignature}`,
    ...fp.sessionSignature.map((s) => `sess:${s}`),
  ];
}

function detectOperationalConflicts(
  existing: TradingStrategy,
  incoming: Partial<TradingStrategy>,
): FingerprintConflictItem[] {
  const conflicts: FingerprintConflictItem[] = [];
  const existingCorpus = collectStrategyCorpus(existing);
  const incomingCorpus = collectStrategyCorpus(incoming);

  // 1. BOS confirmation rule conflict (body close vs wick break)
  const exBos = detectBosConfirmationMode(existingCorpus);
  const inBos = detectBosConfirmationMode(incomingCorpus);
  if (exBos && inBos && exBos !== inBos) {
    conflicts.push({
      domain: 'market_structure',
      existingSummary: `BOS requires ${exBos.replace('_', ' ')}`,
      incomingSummary: `BOS uses ${inBos.replace('_', ' ')}`,
      existingSource: existing.sourceLabel,
      incomingSource: incoming.sourceLabel,
      severity: 'high',
    });
  }

  // 2. Conflicting operational definitions for the exact same concept
  const existingDefs = existing.compilerSpec?.operational_definitions || [];
  const incomingDefs = incoming.compilerSpec?.operational_definitions || [];
  for (const inDef of incomingDefs) {
    if (inDef.status === 'GAP_UNSPECIFIED') continue;
    const normConcept = normToken(inDef.concept);
    if (!normConcept) continue;
    const match = existingDefs.find(
      (d) => d.status !== 'GAP_UNSPECIFIED' && normToken(d.concept) === normConcept,
    );
    if (!match) continue;
    const a = normToken(match.operational_definition);
    const b = normToken(inDef.operational_definition);
    if (a && b && a !== b) {
      const wordOverlap = jaccardOverlapPct(a.split(' '), b.split(' '));
      const oppositePolar =
        (/\b(body|close|above|bullish|mandatory|require)\b/.test(a) &&
          /\b(wick|never|below|bearish|optional|ignore)\b/.test(b)) ||
        (/\b(wick|never|below|bearish|optional|ignore)\b/.test(a) &&
          /\b(body|close|above|bullish|mandatory|require)\b/.test(b));
      if (oppositePolar || wordOverlap < 35) {
        conflicts.push({
          domain: 'definition',
          existingSummary: `${match.concept}: ${match.operational_definition}`,
          incomingSummary: `${inDef.concept}: ${inDef.operational_definition}`,
          existingSource: match.source_citation || existing.sourceLabel,
          incomingSource: inDef.source_citation || incoming.sourceLabel,
          severity: 'high',
        });
      }
    }
  }

  // 3. Directional restriction conflict (long_only vs short_only)
  const exDir = existing.compilerSpec?.executable_logic?.direction;
  const inDir = incoming.compilerSpec?.executable_logic?.direction;
  if (exDir && inDir && exDir !== 'both' && inDir !== 'both' && exDir !== inDir) {
    conflicts.push({
      domain: 'directional_bias',
      existingSummary: `Direction restricted to ${exDir}`,
      incomingSummary: `Direction restricted to ${inDir}`,
      existingSource: existing.sourceLabel,
      incomingSource: incoming.sourceLabel,
      severity: 'high',
    });
  }

  // 4. Stop-loss placement methodology conflict
  const exSl = extractStopLossClass(existing);
  const inSl = extractStopLossClass(incoming);
  if (exSl && inSl && exSl !== inSl) {
    conflicts.push({
      domain: 'invalidation',
      existingSummary: `Stop-loss uses ${exSl}`,
      incomingSummary: `Stop-loss uses ${inSl}`,
      existingSource: existing.sourceLabel,
      incomingSource: incoming.sourceLabel,
      severity: 'high',
    });
  }

  // 5. Fixed Risk:Reward ratio conflict
  const exRr = extractRrRatios(existing);
  const inRr = extractRrRatios(incoming);
  if (exRr.length === 1 && inRr.length === 1 && exRr[0] !== inRr[0]) {
    conflicts.push({
      domain: 'risk_reward',
      existingSummary: `Target Risk:Reward is ${exRr[0]}`,
      incomingSummary: `Target Risk:Reward is ${inRr[0]}`,
      existingSource: existing.sourceLabel,
      incomingSource: incoming.sourceLabel,
      severity: 'medium',
    });
  }

  return conflicts;
}

/**
 * Strategy Fingerprinting Brain (Section 10):
 * Evaluates incoming strategy evidence against existing trader profiles and strategies
 * using operational characteristics (NOT merely title or visual styling) to prevent
 * duplicate creation, preserve separate models, distinguish visual-only changes, and
 * retain both sides of genuine contradictions until explicitly resolved.
 */
export function compareStrategyAgainstLibrary(params: {
  incomingStrategy: Partial<TradingStrategy>;
  incomingTraderName?: string;
  incomingTraderId?: string;
  existingTraders: TraderMethodologyProfile[];
  existingStrategies: TradingStrategy[];
}): StrategyFingerprintMatchReport {
  const { incomingStrategy, existingTraders, existingStrategies } = params;
  const incomingFp = computeStrategyOperationalFingerprint(incomingStrategy);
  const incomingTokens = flattenOperationalTokens(incomingFp);

  const targetTraderName = (params.incomingTraderName || incomingStrategy.traderName || '').trim();
  const targetSlug = targetTraderName ? normalizeTraderSlug(targetTraderName) : '';

  // Match trader strictly by explicit traderId or normalized slug (never merge unrelated traders!)
  const matchedTrader =
    (params.incomingTraderId
      ? existingTraders.find((t) => t.id === params.incomingTraderId)
      : undefined) ||
    (targetSlug
      ? existingTraders.find(
          (t) => t.slug === targetSlug || normalizeTraderSlug(t.displayName) === targetSlug,
        )
      : undefined);

  const traderStrategies = matchedTrader
    ? existingStrategies.filter(
        (s) =>
          s.traderId === matchedTrader.id ||
          (s.traderName && normalizeTraderSlug(s.traderName) === matchedTrader.slug),
      )
    : targetSlug
      ? existingStrategies.filter(
          (s) => s.traderName && normalizeTraderSlug(s.traderName) === targetSlug,
        )
      : [];

  if (!matchedTrader && traderStrategies.length === 0) {
    return {
      relationship: 'NEW_TRADER',
      matchedTraderName: targetTraderName || undefined,
      operationalOverlapPct: 0,
      visualChanged: false,
      shouldPreventDuplicateCreation: false,
      requiresContradictionResolution: false,
      conflicts: [],
      preservedInterpretations: [],
      incomingFingerprint: incomingFp,
      explanation: targetTraderName
        ? `No existing trader profile matches "${targetTraderName}". Material introduces a new isolated trader identity.`
        : 'No matching trader profile found in library; creating a new isolated trader methodology profile.',
    };
  }

  const matchedTraderId = matchedTrader?.id || traderStrategies[0]?.traderId;
  const matchedTraderName = matchedTrader?.displayName || traderStrategies[0]?.traderName || targetTraderName;

  if (traderStrategies.length === 0) {
    return {
      relationship: 'NEW_STRATEGY',
      matchedTraderId,
      matchedTraderName,
      operationalOverlapPct: 0,
      visualChanged: false,
      shouldPreventDuplicateCreation: false,
      requiresContradictionResolution: false,
      conflicts: [],
      preservedInterpretations: [],
      incomingFingerprint: incomingFp,
      explanation: `Matched existing trader "${matchedTraderName}", who has no saved strategies yet. Material introduces their first strategy model.`,
    };
  }

  // Evaluate operational similarity against every strategy belonging ONLY to this trader
  let bestMatch: {
    strategy: TradingStrategy;
    fp: StrategyOperationalFingerprint;
    overlapPct: number;
    conflicts: FingerprintConflictItem[];
    isSuperset: boolean;
  } | null = null;

  for (const existing of traderStrategies) {
    const existingFp = computeStrategyOperationalFingerprint(existing);
    const existingTokens = flattenOperationalTokens(existingFp);
    const overlapPct =
      existingFp.operationalHash === incomingFp.operationalHash
        ? 100
        : jaccardOverlapPct(existingTokens, incomingTokens);
    const conflicts = detectOperationalConflicts(existing, incomingStrategy);

    const existingSet = new Set(existingTokens);
    const incomingSet = new Set(incomingTokens);
    const containedCount = existingTokens.filter((t) => incomingSet.has(t)).length;
    const isSuperset =
      existingSet.size > 0 &&
      containedCount / existingSet.size >= 0.8 &&
      incomingSet.size > existingSet.size;

    if (
      !bestMatch ||
      overlapPct > bestMatch.overlapPct ||
      (overlapPct === bestMatch.overlapPct && conflicts.length > bestMatch.conflicts.length)
    ) {
      bestMatch = { strategy: existing, fp: existingFp, overlapPct, conflicts, isSuperset };
    }
  }

  const best = bestMatch!;
  const visualChanged = best.fp.visualHash !== incomingFp.visualHash;

  // 1. Exact duplicate (identical operational AND visual fingerprints)
  if (best.fp.operationalHash === incomingFp.operationalHash && !visualChanged) {
    return {
      relationship: 'EXACT_DUPLICATE',
      matchedTraderId,
      matchedTraderName,
      matchedStrategyId: best.strategy.id,
      matchedStrategyName: best.strategy.name,
      operationalOverlapPct: 100,
      visualChanged: false,
      shouldPreventDuplicateCreation: true,
      requiresContradictionResolution: false,
      conflicts: [],
      preservedInterpretations: [],
      incomingFingerprint: incomingFp,
      explanation: `Incoming material operationally and visually matches existing strategy "${best.strategy.name}" (100% overlap). Prevented duplicate strategy creation.`,
    };
  }

  // 2. Visual-only change (identical executable rules, only styling/colors/labels differ)
  if (best.fp.operationalHash === incomingFp.operationalHash && visualChanged) {
    return {
      relationship: 'VISUAL_ONLY_CHANGE',
      matchedTraderId,
      matchedTraderName,
      matchedStrategyId: best.strategy.id,
      matchedStrategyName: best.strategy.name,
      operationalOverlapPct: 100,
      visualChanged: true,
      shouldPreventDuplicateCreation: true,
      requiresContradictionResolution: false,
      conflicts: [],
      preservedInterpretations: [],
      incomingFingerprint: incomingFp,
      explanation: `Executable trading rules are identical to "${best.strategy.name}" (100% operational match); only visual presentation changed. Preserve existing executable strategy without creating a duplicate.`,
    };
  }

  // 3. Separate model taught by the same trader (e.g., Aggressive vs Conservative, Continuation vs Reversal)
  const existingVariant = best.fp.modelVariantName;
  const incomingVariant = incomingFp.modelVariantName;
  if (existingVariant && incomingVariant && existingVariant !== incomingVariant) {
    return {
      relationship: 'SEPARATE_MODEL',
      matchedTraderId,
      matchedTraderName,
      matchedStrategyId: best.strategy.id,
      matchedStrategyName: best.strategy.name,
      operationalOverlapPct: best.overlapPct,
      visualChanged,
      shouldPreventDuplicateCreation: false,
      requiresContradictionResolution: false,
      conflicts: best.conflicts,
      preservedInterpretations: [
        {
          sourceLabel: best.strategy.sourceLabel,
          strategyName: best.strategy.name,
          summary: `Existing model variant (${existingVariant.replace(/_/g, ' ')})`,
        },
        {
          sourceLabel: incomingStrategy.sourceLabel || 'Incoming Source',
          strategyName: incomingStrategy.name || 'Incoming Model',
          summary: `Separate model variant (${incomingVariant.replace(/_/g, ' ')})`,
        },
      ],
      incomingFingerprint: incomingFp,
      explanation: `Detected separate trading model (${incomingVariant.replace(/_/g, ' ')}) under trader "${matchedTraderName}", distinct from "${best.strategy.name}" (${existingVariant.replace(/_/g, ' ')}). Keep independently identifiable.`,
    };
  }

  // 4. Genuine methodological contradiction — retain BOTH interpretations until explicitly resolved
  const hasHighSeverityConflict = best.conflicts.some((c) => c.severity === 'high');
  if (hasHighSeverityConflict || (best.conflicts.length > 0 && best.overlapPct >= 25)) {
    return {
      relationship: 'CONTRADICTION',
      matchedTraderId,
      matchedTraderName,
      matchedStrategyId: best.strategy.id,
      matchedStrategyName: best.strategy.name,
      operationalOverlapPct: best.overlapPct,
      visualChanged,
      shouldPreventDuplicateCreation: false,
      requiresContradictionResolution: true,
      conflicts: best.conflicts,
      preservedInterpretations: [
        {
          sourceLabel: best.strategy.sourceLabel,
          strategyName: best.strategy.name,
          summary: best.conflicts.map((c) => c.existingSummary).join('; '),
        },
        {
          sourceLabel: incomingStrategy.sourceLabel || 'Incoming Source',
          strategyName: incomingStrategy.name || 'Incoming Strategy',
          summary: best.conflicts.map((c) => c.incomingSummary).join('; '),
        },
      ],
      incomingFingerprint: incomingFp,
      explanation: `Detected ${best.conflicts.length} operational contradiction(s) against "${best.strategy.name}" (${best.conflicts.map((c) => c.domain).join(', ')}). Preserving both sourced interpretations without overwriting approved rules.`,
    };
  }

  // 5. Methodology extension (adds additional rules/confirmations without contradicting existing rules)
  if (best.isSuperset && best.conflicts.length === 0) {
    return {
      relationship: 'METHODOLOGY_EXTENSION',
      matchedTraderId,
      matchedTraderName,
      matchedStrategyId: best.strategy.id,
      matchedStrategyName: best.strategy.name,
      operationalOverlapPct: best.overlapPct,
      visualChanged,
      shouldPreventDuplicateCreation: false,
      requiresContradictionResolution: false,
      conflicts: [],
      preservedInterpretations: [],
      incomingFingerprint: incomingFp,
      explanation: `Incoming source expands "${best.strategy.name}" (${best.overlapPct}% operational overlap) with additional non-conflicting rules/confirmations.`,
    };
  }

  // 6. Methodological revision (substantial operational overlap with modified rules)
  if (best.overlapPct >= 45) {
    return {
      relationship: 'METHODOLOGICAL_REVISION',
      matchedTraderId,
      matchedTraderName,
      matchedStrategyId: best.strategy.id,
      matchedStrategyName: best.strategy.name,
      operationalOverlapPct: best.overlapPct,
      visualChanged,
      shouldPreventDuplicateCreation: false,
      requiresContradictionResolution: false,
      conflicts: best.conflicts,
      preservedInterpretations: [],
      incomingFingerprint: incomingFp,
      explanation: `Incoming source revises operational behavior of "${best.strategy.name}" (${best.overlapPct}% overlap). Track as a versioned revision without overwriting approved history.`,
    };
  }

  // 7. Distinct new strategy belonging to the same trader
  const relationship: FingerprintRelationship = 'NEW_STRATEGY';
  return {
    relationship,
    matchedTraderId,
    matchedTraderName,
    matchedStrategyId: best.strategy.id,
    matchedStrategyName: best.strategy.name,
    operationalOverlapPct: best.overlapPct,
    visualChanged,
    shouldPreventDuplicateCreation: false,
    requiresContradictionResolution: false,
    conflicts: [],
    preservedInterpretations: [],
    incomingFingerprint: incomingFp,
    explanation: `Low operational overlap (${best.overlapPct}%) with "${best.strategy.name}". Register as a distinct strategy under trader "${matchedTraderName}".`,
  };
}
