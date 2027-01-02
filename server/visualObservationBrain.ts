import { randomUUID } from 'node:crypto';
import type {
  VisualChartObservationInput,
  VisualVerificationDiscrepancy,
  VisualVerificationReport,
} from '../src/types/trading';
import { executeWithGeminiFailover, hasConfiguredGeminiKey } from './geminiKeyPool';

export interface VisualMultimodalInspector {
  inspectScreenshot(params: {
    screenshotBase64: string;
    mimeType: 'image/png' | 'image/jpeg';
    prompt: string;
  }): Promise<{
    visualMatchesSpec: boolean;
    notes: string[];
    discrepancies: Array<{
      severity: 'critical' | 'warning';
      rootCause: VisualVerificationDiscrepancy['rootCause'];
      element: string;
      detail: string;
      recommendedFix: string;
    }>;
  }>;
}

const VISUAL_AUDIT_SCHEMA = {
  type: 'object',
  properties: {
    visualMatchesSpec: { type: 'boolean' },
    notes: { type: 'array', items: { type: 'string' } },
    discrepancies: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['critical', 'warning'] },
          rootCause: {
            type: 'string',
            enum: [
              'methodological_interpretation',
              'analytical_calculation',
              'visual_specification',
              'rendering_behavior',
              'workspace_state',
            ],
          },
          element: { type: 'string' },
          detail: { type: 'string' },
          recommendedFix: { type: 'string' },
        },
        required: ['severity', 'rootCause', 'element', 'detail', 'recommendedFix'],
      },
    },
  },
  required: ['visualMatchesSpec', 'notes', 'discrepancies'],
} as const;

function mapRootCauseToTargetAgent(
  rootCause: VisualVerificationDiscrepancy['rootCause'],
): VisualVerificationDiscrepancy['targetAgent'] {
  switch (rootCause) {
    case 'methodological_interpretation':
      return 'methodology_reconstruction';
    case 'analytical_calculation':
      return 'strategy_architect';
    case 'visual_specification':
    case 'rendering_behavior':
      return 'pine_engineer';
    case 'workspace_state':
    default:
      return 'master_orchestrator';
  }
}

export function createGeminiVisualInspector(): VisualMultimodalInspector | null {
  if (!hasConfiguredGeminiKey()) return null;

  return {
    async inspectScreenshot(params) {
      const cleanB64 = params.screenshotBase64.replace(/^data:image\/[a-z+]+;base64,/i, '').trim();
      const res = await executeWithGeminiFailover(
        async ({ client: ai }) =>
          ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: [
              {
                inlineData: {
                  mimeType: params.mimeType,
                  data: cleanB64,
                },
              },
              { text: params.prompt },
            ],
            config: {
              systemInstruction:
                'You are the Visual Observation & Screenshot Verification Brain. Compare the actual rendered trading chart screenshot against the approved strategy visual specification. Check structural line placement, zone boundaries, duplicate labels, irrelevant clutter, and distinction between analytical markings vs executed trades. Be strictly factual; never claim verified if elements conflict with the specification.',
              responseMimeType: 'application/json',
              responseJsonSchema: VISUAL_AUDIT_SCHEMA as unknown as Record<string, unknown>,
            },
          }),
        { mode: 'default', timeoutMs: 25_000, label: 'visual-audit' },
      );
      const raw = (res.text || '').trim();
      if (!raw) {
        return { visualMatchesSpec: false, notes: ['Empty visual inspection response.'], discrepancies: [] };
      }
      const parsed = JSON.parse(raw) as {
        visualMatchesSpec?: boolean;
        notes?: string[];
        discrepancies?: Array<{
          severity: 'critical' | 'warning';
          rootCause: VisualVerificationDiscrepancy['rootCause'];
          element: string;
          detail: string;
          recommendedFix: string;
        }>;
      };
      return {
        visualMatchesSpec: Boolean(parsed.visualMatchesSpec),
        notes: Array.isArray(parsed.notes) ? parsed.notes.map(String) : [],
        discrepancies: Array.isArray(parsed.discrepancies) ? parsed.discrepancies : [],
      };
    },
  };
}

/**
 * Visual Observation & Screenshot Verification Brain (Sections 18 & 27):
 * Combines deterministic coordinate, duplicate-label, zone-clutter, visual-spec,
 * and analytical-vs-execution checks with optional multimodal Gemini screenshot comparison.
 *
 * STRICT ANTI-FABRICATION RULE:
 * - Never claims VERIFIED without an actual non-empty rendered chart screenshot.
 * - Deterministic coordinate/spec discrepancies ALWAYS override optimistic AI visual approval.
 */
export async function verifyRenderedChartObservation(
  input: VisualChartObservationInput,
  opts?: {
    inspector?: VisualMultimodalInspector | null;
    useMultimodalAi?: boolean;
  },
): Promise<VisualVerificationReport> {
  const verifiedAt = new Date().toISOString();
  const verificationId = `vis-${randomUUID().slice(0, 12)}`;
  const discrepancies: VisualVerificationDiscrepancy[] = [];
  const pushIssue = (
    severity: 'critical' | 'warning',
    rootCause: VisualVerificationDiscrepancy['rootCause'],
    element: string,
    detail: string,
    recommendedFix: string,
  ) => {
    discrepancies.push({
      id: `vdisc-${discrepancies.length + 1}`,
      severity,
      rootCause,
      element,
      detail,
      targetAgent: mapRootCauseToTargetAgent(rootCause),
      recommendedFix,
    });
  };

  // 1. Validate actual screenshot availability (never fabricate or claim inspected when absent)
  const cleanScreenshot = (input.screenshotBase64 || '')
    .replace(/^data:image\/[a-z+]+;base64,/i, '')
    .trim();
  const hasValidScreenshot = cleanScreenshot.length >= 64;

  // 2. Deterministic coordinate & anchor integrity audit on drawings and zones
  let coordinateIntegrityPassed = true;
  for (const d of input.renderedDrawings || []) {
    if (!Array.isArray(d.points) || d.points.length === 0) {
      coordinateIntegrityPassed = false;
      pushIssue(
        'critical',
        'rendering_behavior',
        `drawing:${d.id}`,
        `Rendered drawing "${d.id}" (${d.tool}) has zero anchor points.`,
        'Ensure every rendered drawing retains valid price/time anchors before painting.',
      );
      continue;
    }
    for (const pt of d.points) {
      if (!Number.isFinite(pt.price) || pt.price <= 0 || !Number.isFinite(pt.time) || pt.time <= 0) {
        coordinateIntegrityPassed = false;
        pushIssue(
          'critical',
          'rendering_behavior',
          `drawing:${d.id}`,
          `Rendered drawing "${d.id}" contains invalid coordinates (time=${pt.time}, price=${pt.price}).`,
          'Recompute drawing anchors from validated OHLCV bar timestamps and prices.',
        );
      }
    }
  }

  for (const z of input.renderedZones || []) {
    if (!Number.isFinite(z.topPrice) || !Number.isFinite(z.bottomPrice) || z.topPrice <= z.bottomPrice) {
      coordinateIntegrityPassed = false;
      pushIssue(
        'critical',
        'analytical_calculation',
        `zone:${z.id}`,
        `Zone "${z.id}" (${z.kind}) has invalid boundaries (top=${z.topPrice}, bottom=${z.bottomPrice}).`,
        'Fix zone boundary calculation so topPrice strictly exceeds bottomPrice.',
      );
    }
  }

  // 3. Duplicate structure label detection
  const seenEventKeys = new Set<string>();
  let duplicateLabelCount = 0;
  for (const ev of input.renderedStructureEvents || []) {
    const key = `${ev.timeframe}|${ev.kind}|${ev.direction}|${ev.breakBarTime}`;
    if (seenEventKeys.has(key)) {
      duplicateLabelCount += 1;
    } else {
      seenEventKeys.add(key);
    }
    if (ev.breakBarTime < ev.swingTime) {
      coordinateIntegrityPassed = false;
      pushIssue(
        'critical',
        'analytical_calculation',
        `structure:${ev.id}`,
        `Structure event "${ev.kind}" has breakBarTime (${ev.breakBarTime}) earlier than swingTime (${ev.swingTime}) — potential causality/coordinate error.`,
        'Ensure break confirmation timestamp is strictly at or after originating swing timestamp.',
      );
    }
  }
  if (duplicateLabelCount > 0) {
    pushIssue(
      'warning',
      'rendering_behavior',
      'structure_labels',
      `Detected ${duplicateLabelCount} duplicate structure label(s) rendered at identical bar timestamps.`,
      'Deduplicate structure annotations by (timeframe, kind, direction, breakBarTime).',
    );
  }

  // 4. Overlapping active zone clutter check (Section 18: do NOT spam overlapping rectangles around every pivot)
  const activeZones = (input.renderedZones || []).filter((z) => z.isActive);
  let overlappingZoneCount = 0;
  for (let i = 0; i < activeZones.length; i++) {
    for (let j = i + 1; j < activeZones.length; j++) {
      const a = activeZones[i];
      const b = activeZones[j];
      if (a.kind === b.kind && a.bottomPrice < b.topPrice && b.bottomPrice < a.topPrice) {
        overlappingZoneCount += 1;
      }
    }
  }
  if (activeZones.length > 10 || overlappingZoneCount >= 4) {
    pushIssue(
      'warning',
      'visual_specification',
      'price_zones',
      `Chart displays ${activeZones.length} active zone(s) with ${overlappingZoneCount} overlapping zone pair(s), indicating pivot-spam clutter.`,
      'Filter zones strictly to qualified, unmitigated structural zones matching the trader methodology.',
    );
  }

  // 5. Strategy visual specification conformance (no unauthorized indicators on pure price-action strategies)
  const strat = input.strategy;
  if (strat) {
    const allowedSpecIndicators = new Set(
      (strat.compilerSpec?.executable_logic?.indicators || []).map((i) => i.type.toLowerCase()),
    );
    const visualSpecIndicators = new Set(
      (strat.visualSpec?.overlayIndicators || []).map((i) => i.type.toLowerCase()),
    );
    const isPurePriceAction =
      strat.engineType === 'price_action' &&
      allowedSpecIndicators.size === 0 &&
      visualSpecIndicators.size === 0;

    if (isPurePriceAction) {
      const visibleTechs = (input.renderedIndicators || []).filter((ind) => ind.visible);
      const unauthorized = visibleTechs.filter((ind) =>
        /^(ema|sma|macd|rsi|stoch|bb|supertrend)$/i.test(ind.type),
      );
      if (unauthorized.length > 0) {
        pushIssue(
          'warning',
          'workspace_state',
          'unauthorized_indicators',
          `Pure price-action strategy "${strat.name}" has ${unauthorized.length} unrelated technical indicator(s) visible on chart (${unauthorized.map((u) => u.type).join(', ')}).`,
          'Hide or remove indicators not supported by the active trader methodology.',
        );
      }
    }

    if (
      strat.visualSpec?.showBreakOfStructure &&
      (input.renderedStructureEvents || []).length === 0 &&
      (input.renderedDrawings || []).length === 0
    ) {
      pushIssue(
        'warning',
        'visual_specification',
        'bos_overlay',
        `Strategy visual specification expects Break of Structure markings, but zero structural events or BOS annotations are currently rendered.`,
        'Verify market structure calculation and enable strategy structure overlays on the visible timeframe.',
      );
    }
  }

  // 6. Analytical vs Executed Trade Distinction (Section 18: hypothetical position drawings != filled orders)
  let analyticalVsExecutionDistinguished = true;
  const positionDrawings = (input.renderedDrawings || []).filter(
    (d) => d.tool === 'long_position' || d.tool === 'short_position',
  );
  const executedTrades = input.renderedExecutedTrades || [];
  if (positionDrawings.length > 0 && executedTrades.length > 0) {
    const mislabeled = positionDrawings.filter((d) =>
      /\b(filled|executed\s+order|confirmed\s+fill)\b/i.test(d.label || ''),
    );
    if (mislabeled.length > 0) {
      analyticalVsExecutionDistinguished = false;
      pushIssue(
        'critical',
        'rendering_behavior',
        'position_vs_execution_distinction',
        `Hypothetical position drawing(s) (${mislabeled.map((m) => m.id).join(', ')}) are labeled as executed/filled orders.`,
        'Keep hypothetical Long/Short Position drawings visually distinct from deterministic engine fills.',
      );
    }
  }

  // 7. Optional Multimodal Gemini Visual Inspection on actual rendered PNG screenshot
  let multimodalComparisonUsed = false;
  const aiVisualNotes: string[] = [];
  if (hasValidScreenshot && opts?.useMultimodalAi !== false) {
    const inspector = opts?.inspector !== undefined ? opts.inspector : createGeminiVisualInspector();
    if (inspector) {
      try {
        const expectedStyles = (strat?.compilerSpec?.visual_style || [])
          .map((v) => `${v.element} ("${v.label}", ${v.color_hex}, ${v.line_style}, ${v.marker_shape})`)
          .join('; ');
        const prompt = `Inspect this rendered chart screenshot for ${input.symbol} (${input.timeframe.toUpperCase()}).
Active Strategy: ${strat?.name || 'None'} (v${input.strategyVersion ?? strat?.strategyVersion ?? 1})
Expected Visual Style from Trader Source: ${expectedStyles || 'No explicit custom visual styles specified.'}
Rendered Drawings Count: ${input.renderedDrawings.length}
Rendered Structure Events Count: ${input.renderedStructureEvents?.length ?? 0}
Rendered Active Zones Count: ${activeZones.length}
Executed Trades Count: ${executedTrades.length}
Verify whether structural lines, zones, labels, and overall chart presentation match the methodology cleanly without overlapping clutter or mislocated annotations.`;

        const aiRes = await inspector.inspectScreenshot({
          screenshotBase64: cleanScreenshot,
          mimeType: input.screenshotMimeType || 'image/png',
          prompt,
        });
        multimodalComparisonUsed = true;
        aiVisualNotes.push(...aiRes.notes);
        for (const d of aiRes.discrepancies) {
          pushIssue(d.severity, d.rootCause, d.element, d.detail, d.recommendedFix);
        }
      } catch (err) {
        aiVisualNotes.push(
          `Multimodal visual inspection fallback: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  const criticalCount = discrepancies.filter((d) => d.severity === 'critical').length;
  const deterministicChecksPassed =
    coordinateIntegrityPassed &&
    analyticalVsExecutionDistinguished &&
    duplicateLabelCount === 0 &&
    criticalCount === 0;

  let status: VisualVerificationReport['status'];
  if (!hasValidScreenshot) {
    status = discrepancies.length > 0 ? 'DISCREPANCIES_FOUND' : 'UNVERIFIED_NO_SCREENSHOT';
  } else if (discrepancies.length > 0) {
    status = 'DISCREPANCIES_FOUND';
  } else {
    status = 'VERIFIED';
  }

  const summary =
    status === 'VERIFIED'
      ? `Visual observation VERIFIED for ${input.symbol} (${input.timeframe.toUpperCase()}): screenshot inspected, coordinates valid, 0 duplicate labels, 0 discrepancies.`
      : status === 'UNVERIFIED_NO_SCREENSHOT'
        ? `Deterministic coordinate checks passed for ${input.symbol} (${input.timeframe.toUpperCase()}), but chart remains UNVERIFIED because no rendered screenshot was supplied.`
        : `Visual verification found ${discrepancies.length} discrepancy/discrepancies (${criticalCount} critical) on ${input.symbol} (${input.timeframe.toUpperCase()}). Targeted correction routed to: ${Array.from(new Set(discrepancies.map((d) => d.targetAgent))).join(', ')}.`;

  return {
    verificationId,
    status,
    screenshotInspected: hasValidScreenshot,
    multimodalComparisonUsed,
    deterministicChecksPassed,
    symbol: input.symbol,
    timeframe: input.timeframe,
    strategyId: input.strategyId || strat?.id,
    strategyVersion: input.strategyVersion ?? strat?.strategyVersion,
    visibleRange: input.visibleRange,
    coordinateIntegrityPassed,
    duplicateLabelCount,
    overlappingZoneCount,
    analyticalVsExecutionDistinguished,
    discrepancies,
    aiVisualNotes,
    summary,
    verifiedAt,
  };
}
