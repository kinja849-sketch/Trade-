/**
 * Phase P3 — Autonomous Workspace Control Brain (Section 26) &
 * Visual Observation / Screenshot Verification Brain (Sections 3, 18, 27)
 * Deterministic Acceptance Tests.
 */
import assert from 'node:assert/strict';
import {
  clearWorkspaceAuditForTests,
  listWorkspaceAuditEntries,
  planWorkspaceToolCommands,
  validateWorkspaceToolCommand,
  verifyWorkspaceCommandExecution,
} from '../server/workspaceController';
import {
  verifyRenderedChartObservation,
  type VisualMultimodalInspector,
} from '../server/visualObservationBrain';
import { TRADINGVIEW_SYMBOLS } from '../server/marketData';
import type {
  TradingStrategy,
  WorkspaceChartStateSnapshot,
  WorkspaceToolCommand,
} from '../src/types/trading';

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

const FAKE_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' +
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

const PURE_PA_STRATEGY: TradingStrategy = {
  id: 'strat-pa-p3',
  ownerId: 'user-1',
  docId: 'doc-pa-1',
  traderId: 'trd-pa-1',
  traderName: 'Smart Risk',
  name: 'Pure Price Action Supply & Demand',
  sourceLabel: 'Smart Risk Masterclass',
  methodology: 'Pure Price Action & Market Structure',
  timeframe: '15m',
  preferredSymbols: ['FX_IDC:EURUSD'],
  preferredSessions: ['london', 'new_york'],
  engineType: 'price_action',
  params: {
    fastPeriod: 12,
    slowPeriod: 24,
    rsiPeriod: 14,
    rsiOverbought: 70,
    rsiOversold: 30,
    stopLossAtrMult: 1.5,
    takeProfitRr: 2,
    riskPerTradePct: 1,
  },
  entryRules: ['4H BOS body close then 15m demand retest'],
  exitRules: ['SL below demand zone, TP 1:2'],
  description: 'Pure price action strategy without technical oscillators.',
  isActive: true,
  strategyVersion: 1,
  visualSpec: {
    styleCategory: 'smc_ict',
    showLiquidityZones: true,
    showFairValueGaps: false,
    showOrderBlocks: false,
    showStructureLabels: true,
    showBreakOfStructure: true,
    showSessionBoxes: false,
    overlayIndicators: [],
  },
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

async function main() {
  console.log('\n=== Phase P3: Autonomous Workspace Control & Visual Observation Tests ===\n');
  clearWorkspaceAuditForTests();

  // --- SECTION 26: AUTONOMOUS WORKSPACE CONTROL ---
  await test('(26.1) Plans multi-step workspace commands (symbol, TF, indicators, drawing, screenshot)', () => {
    const plan = planWorkspaceToolCommands({
      message:
        'Switch to EUR/USD 15m, add RSI(14) and Asian Session Range, draw a horizontal line at 1.0850 labeled "Key Level", and verify the chart visually',
      currentSymbol: 'FX_IDC:GBPUSD',
      currentTimeframe: '1h',
      latestBarTime: 1735000000,
      activeStrategy: PURE_PA_STRATEGY,
      catalogSymbols: TRADINGVIEW_SYMBOLS,
    });
    const tools = plan.commands.map((c) => c.tool);
    assert.ok(tools.includes('change_symbol'));
    assert.ok(tools.includes('change_timeframe'));
    assert.ok(tools.filter((t) => t === 'apply_indicator').length >= 2);
    assert.ok(tools.includes('create_drawing'));
    assert.ok(tools.includes('capture_screenshot'));
    assert.equal(plan.requestVisualVerification, true);

    for (const cmd of plan.commands) {
      const v = validateWorkspaceToolCommand(cmd);
      assert.equal(v.valid, true, `Command ${cmd.tool} should validate cleanly: ${v.errors.join(', ')}`);
    }
  });

  await test('(26.2) Schema validator rejects malformed coordinates, invalid timeframe, and missing 2nd rectangle point', () => {
    const badTf: WorkspaceToolCommand = {
      commandId: 'c1',
      tool: 'change_timeframe',
      args: { timeframe: '99m' },
      requestedByAgent: 'master_orchestrator',
      rationale: 'test',
      createdAt: new Date().toISOString(),
    };
    assert.equal(validateWorkspaceToolCommand(badTf).valid, false);

    const badRect: WorkspaceToolCommand = {
      commandId: 'c2',
      tool: 'create_drawing',
      args: { tool: 'rectangle', points: [{ time: 1735000000, price: 1.085 }] },
      requestedByAgent: 'master_orchestrator',
      rationale: 'test',
      createdAt: new Date().toISOString(),
    };
    assert.equal(validateWorkspaceToolCommand(badRect).valid, false);

    const badPrice: WorkspaceToolCommand = {
      commandId: 'c3',
      tool: 'create_drawing',
      args: { tool: 'horizontal_line', points: [{ time: 1735000000, price: -5 }] },
      requestedByAgent: 'master_orchestrator',
      rationale: 'test',
      createdAt: new Date().toISOString(),
    };
    assert.equal(validateWorkspaceToolCommand(badPrice).valid, false);
  });

  await test('(26.3) Post-action verification confirms applied state and catches unverified/drifted drawings & owner isolation', () => {
    const drawCmd: WorkspaceToolCommand = {
      commandId: 'cmd-draw-1',
      tool: 'create_drawing',
      args: {
        tool: 'horizontal_line',
        points: [{ time: 1735000000, price: 1.085 }],
        text: 'Liquidity',
      },
      requestedByAgent: 'master_orchestrator',
      rationale: 'Mark liquidity level',
      createdAt: new Date().toISOString(),
    };

    const goodSnapshot: WorkspaceChartStateSnapshot = {
      symbol: 'FX_IDC:EURUSD',
      timeframe: '15m',
      barCount: 500,
      activeIndicatorIds: ['ind-1'],
      activeIndicatorTypes: ['rsi'],
      drawings: [
        {
          id: 'draw-abc',
          tool: 'horizontal_line',
          points: [{ time: 1735000000, price: 1.085 }],
          text: 'Liquidity',
        },
      ],
      capturedAt: new Date().toISOString(),
    };

    const okAudit = verifyWorkspaceCommandExecution({
      ownerId: 'user-1',
      command: drawCmd,
      observedState: goodSnapshot,
      returnedObjectId: 'draw-abc',
    });
    assert.equal(okAudit.status, 'EXECUTED_VERIFIED');
    assert.equal(okAudit.verification.verified, true);
    assert.equal(okAudit.returnedObjectId, 'draw-abc');

    // Coordinate drift or missing drawing MUST be flagged EXECUTED_UNVERIFIED
    const driftedAudit = verifyWorkspaceCommandExecution({
      ownerId: 'user-2',
      command: drawCmd,
      observedState: {
        ...goodSnapshot,
        drawings: [
          {
            id: 'draw-abc',
            tool: 'horizontal_line',
            points: [{ time: 1735000000, price: 1.25 }],
          },
        ],
      },
      returnedObjectId: 'draw-abc',
    });
    assert.equal(driftedAudit.status, 'EXECUTED_UNVERIFIED');
    assert.equal(driftedAudit.verification.verified, false);

    // Owner isolation on audit trail
    const u1Entries = listWorkspaceAuditEntries('user-1');
    assert.ok(u1Entries.every((e) => e.ownerId === 'user-1'));
    assert.equal(u1Entries.length, 1);
  });

  // --- SECTIONS 18 & 27: VISUAL OBSERVATION & SCREENSHOT VERIFICATION ---
  await test('(27.1) Refuses VERIFIED when no rendered screenshot is supplied (never fabricates visual verification)', async () => {
    const report = await verifyRenderedChartObservation(
      {
        symbol: 'FX_IDC:EURUSD',
        timeframe: '15m',
        strategy: PURE_PA_STRATEGY,
        renderedDrawings: [
          { id: 'd1', tool: 'horizontal_line', points: [{ time: 1735000000, price: 1.085 }] },
        ],
        renderedIndicators: [],
        renderedStructureEvents: [
          {
            id: 'ev1',
            kind: 'BOS',
            direction: 'bull',
            levelPrice: 1.085,
            swingTime: 1734990000,
            breakBarTime: 1735000000,
            timeframe: '15m',
          },
        ],
      },
      { useMultimodalAi: false },
    );
    assert.equal(report.screenshotInspected, false);
    assert.equal(report.status, 'UNVERIFIED_NO_SCREENSHOT');
    assert.equal(report.deterministicChecksPassed, true);
  });

  await test('(27.2) Returns VERIFIED with genuine screenshot, clean coordinates, and zero clutter', async () => {
    const stubInspector: VisualMultimodalInspector = {
      async inspectScreenshot() {
        return {
          visualMatchesSpec: true,
          notes: ['BOS line and demand zone align cleanly with candle structure.'],
          discrepancies: [],
        };
      },
    };
    const report = await verifyRenderedChartObservation(
      {
        symbol: 'FX_IDC:EURUSD',
        timeframe: '15m',
        strategy: PURE_PA_STRATEGY,
        screenshotBase64: FAKE_PNG_B64,
        screenshotMimeType: 'image/png',
        renderedDrawings: [],
        renderedIndicators: [],
        renderedStructureEvents: [
          {
            id: 'ev1',
            kind: 'BOS',
            direction: 'bull',
            levelPrice: 1.085,
            swingTime: 1734990000,
            breakBarTime: 1735000000,
            timeframe: '15m',
          },
        ],
        renderedZones: [
          {
            id: 'z1',
            kind: 'demand',
            topPrice: 1.082,
            bottomPrice: 1.08,
            formedTime: 1734980000,
            state: 'active',
            isActive: true,
          },
        ],
      },
      { inspector: stubInspector, useMultimodalAi: true },
    );
    assert.equal(report.status, 'VERIFIED');
    assert.equal(report.screenshotInspected, true);
    assert.equal(report.multimodalComparisonUsed, true);
    assert.equal(report.discrepancies.length, 0);
  });

  await test('(27.3) Deterministic coordinate/causality/clutter/spec failures ALWAYS override optimistic AI approval', async () => {
    const optimisticInspector: VisualMultimodalInspector = {
      async inspectScreenshot() {
        return { visualMatchesSpec: true, notes: ['Looks fine visually!'], discrepancies: [] };
      },
    };
    const report = await verifyRenderedChartObservation(
      {
        symbol: 'FX_IDC:EURUSD',
        timeframe: '15m',
        strategy: PURE_PA_STRATEGY,
        screenshotBase64: FAKE_PNG_B64,
        screenshotMimeType: 'image/png',
        renderedDrawings: [
          {
            id: 'pos-draw-1',
            tool: 'long_position',
            points: [{ time: 1735000000, price: 1.082 }],
            label: 'Confirmed Fill Order',
          },
        ],
        renderedIndicators: [{ id: 'ema-1', type: 'ema', label: 'EMA 50', visible: true }],
        renderedStructureEvents: [
          {
            id: 'ev-bad-causal',
            kind: 'BOS',
            direction: 'bull',
            levelPrice: 1.085,
            swingTime: 1735005000,
            breakBarTime: 1735000000, // break BEFORE swing!
            timeframe: '15m',
          },
          {
            id: 'ev-dup-1',
            kind: 'BOS',
            direction: 'bull',
            levelPrice: 1.085,
            swingTime: 1735005000,
            breakBarTime: 1735000000,
            timeframe: '15m',
          },
        ],
        renderedZones: [
          { id: 'z-inv', kind: 'demand', topPrice: 1.08, bottomPrice: 1.085, formedTime: 1734990000, state: 'active', isActive: true },
          { id: 'z1', kind: 'demand', topPrice: 1.083, bottomPrice: 1.08, formedTime: 1734991000, state: 'active', isActive: true },
          { id: 'z2', kind: 'demand', topPrice: 1.0835, bottomPrice: 1.0805, formedTime: 1734992000, state: 'active', isActive: true },
          { id: 'z3', kind: 'demand', topPrice: 1.084, bottomPrice: 1.081, formedTime: 1734993000, state: 'active', isActive: true },
          { id: 'z4', kind: 'demand', topPrice: 1.0845, bottomPrice: 1.0815, formedTime: 1734994000, state: 'active', isActive: true },
        ],
        renderedExecutedTrades: [
          { id: 't1', side: 'LONG', entryTime: 1735000000, entryPrice: 1.082, status: 'OPEN' },
        ],
      },
      { inspector: optimisticInspector, useMultimodalAi: true },
    );
    assert.equal(report.status, 'DISCREPANCIES_FOUND');
    assert.equal(report.deterministicChecksPassed, false);
    assert.equal(report.coordinateIntegrityPassed, false);
    assert.equal(report.duplicateLabelCount, 1);
    assert.ok(report.overlappingZoneCount >= 4);
    assert.equal(report.analyticalVsExecutionDistinguished, false);
    assert.ok(report.discrepancies.some((d) => d.element === 'unauthorized_indicators' && d.rootCause === 'workspace_state'));
    assert.ok(report.discrepancies.some((d) => d.element === 'position_vs_execution_distinction'));
    assert.ok(report.discrepancies.some((d) => d.targetAgent === 'strategy_architect'));
  });

  console.log(`\n=== Phase P3 Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
