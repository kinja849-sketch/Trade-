# Project Status Ledger (`trade-me--main`)

Last updated: 2026-12-30

## Current Task
- **Task ID**: PHASE-P8-STRICT-ZONE-COMPREHENSION-AND-TRADINGVIEW-CHART-NEWS
- **Objective**: Eliminate blind/empty-space trade entries & unrequested trailing stops by binding every zone-strategy trade strictly to real visible Supply/Demand/OB/FVG zones and documented SL/TP exit rules from the uploaded document/YouTube video, and highlight asset-filtered High-Impact Forex Factory news directly on the chart identically to TradingView.
- **Current phase/gate**: G6/G7/G9 (Production client + server builds, 17/17 deterministic test suites passed with 0 failures, live server restarted cleanly on port `3000`, and live Chrome DevTools runtime verification confirmed 0 console errors)
- **Status**: `VERIFIED`
- **Next Phase**: Ready for user runtime walkthrough at `http://localhost:3000`.

## Root Causes Diagnosed & Fixed (PHASE-P8)
1. **Empty-Space Entries & Unauthorized Trailing Stops**: `evaluateAiAgentCausalTimeline` previously ran Canonical IR's invisible 3-bar pivot `sdZones` before checking real visible `marketStructureEngine` zones; `qualifySupplyDemandZones` capped historical zones to 10 (dropping early-history zones across 3M–1Y backtests) and missed 2-candle institutional Rally-Base-Drop/Drop-Base-Rally departures; `forbidMultiTouchZones` counted the current continuous first-visit approach bar as a prior test; and `inferStrategyTrailingStopConfig` forced `structure_swing` trailing even when the strategy document/video never requested trailing stops.
2. **Missing TradingView-Exact On-Chart High-Impact News & Fractional-Timestamp Projection Bug**: High-Impact Forex Factory events were not rendered on the chart axis; furthermore, `anchorTimeToX` passed fractional logical indices to `lightweight-charts` v5 `logicalToCoordinate()`, causing `:15`/`:30` events (CPI, NFP, ECB, Core PCE) and all `4H`/`1D` news markers to return `null`.

## What Was Delivered (PHASE-P8)
1. **Strict Zone-Bound & Document-Rule-Bound Execution (`src/lib/aiTradingAgent.ts`, `src/lib/marketStructureEngine.ts`, `src/App.tsx`)**:
   - Bound price-action zone strategies strictly to real, visible, causally confirmed `QualifiedZone` objects from `marketStructureEngine` with causal completed-visit counting (rejecting already-mitigated/invalidated zones), zone-level imbalance/displacement validation, strict `requiresSweep`/`requiresBos`/`requiredSessions` checks, SL placed strictly beyond that exact zone's edge, and TP via `computeDocumentedTakeProfit` (opposing unmitigated HTF/LTF zones or documented fixed R:R).
   - Updated `inferStrategyTrailingStopConfig` + `App.tsx` strategy-switch sync to default trailing stops to `off` unless explicitly stipulated by the strategy document/video (preserving manual UI override).
   - Added `maxActiveZones`/`maxHistoricalZones` options, time-overlap-aware historical zone deduplication, and 2-bar institutional departure zone detection in `marketStructureEngine.ts`.
   - Isolated `FOREX_FACTORY_ARCHIVE_DIR` in `server/forexFactoryService.ts` so test runs never touch live `.data/forex-factory/calendar-archive.json`.
2. **TradingView-Exact Asset-Filtered High-Impact Forex Factory Chart Layer (`src/components/ForexFactoryChartNewsLayer.tsx`, `src/components/TradingViewChart.tsx`, `src/App.tsx`)**:
   - Built `ForexFactoryChartNewsLayer` rendering circular country-flag badges (`USD`, `EUR`, `GBP`, `JPY`, `CHF`, `CAD`, `AUD`, `NZD`, `CNY`) with red High-Impact rings along the bottom of Pane 0, cluster count badges, vertical dashed red highlight guidelines on hover/pin/active-replay candle, interactive TradingView Economic Event popovers (`Actual | Forecast | Previous`, local + UTC time, session, AI `-45m/+30m` blackout note), and top-right `FF News <CURRENCIES>` toggle pill.
   - Strictly filtered per active chart asset (`EURUSD -> EUR/USD`, `USDJPY -> USD/JPY`, `XAUUSD -> USD`, `GBPJPY -> GBP/JPY`) and strictly causal during Bar Replay (hiding events >24h ahead and stripping future `actual` prints).
   - Fixed `anchorTimeToX` in `TradingViewChart.tsx` to use integer logical indices with pixel-space interpolation so `:15`/`:30` High-Impact events render accurately across all timeframes (`15m`, `1H`, `4H`, `1D`).
3. **Verification Evidence**:
   - `npm run build` (client + server): passed cleanly (`0` errors).
   - Full regression sweep (`scripts/test-*.ts`): **17/17 suites passed (`FAILED_COUNT=0`)**, including `test-ai-agent-backtest-replay-trailing.ts` (9/9) and `test-ai-comprehension-forexfactory-replay.ts` (11/11).
   - Live Chrome DevTools verification on `http://localhost:3000`: confirmed TradingView circular red-ringed High-Impact news badges & interactive popover on `EURUSD 1H` and `4H`, verified dynamic re-filtering on `USDJPY` (`USD/JPY`, 0 `EUR` badges), verified live AI Bar Replay (`6M`, `4H`) with YouTube strategy `fg-kBYiChK4` placing entries strictly inside visible `4H OB/SUP` zones with SL beyond zone edge, TP at opposing `4H OB/DEM`, `Trail: Off`, proactive Forex Factory alerts, and **0 console errors**.

## Previous Task (PHASE-P7)
- **Task ID**: PHASE-P7-AI-COMPREHENSION-FOREX-FACTORY-VISIBLE-REPLAY
- **Objective**: Fix broken AI strategy comprehension (eliminate blind zone-touch trades bypassing document/YouTube rules), make AI Bar Replay & on-chart trade placement unmistakably visible during backtesting, and integrate a persistent Forex Factory Economic Calendar + Agent Skill (`skills/forex-factory-news/SKILL.md`) with asset-specific major news logic and multi-year history.
- **Current phase/gate**: G6/G7/G9 (Production client + server builds, 17/17 deterministic test suites passed with 0 failures, and live production server on `http://localhost:3000` verified with live `/api/news/forex-factory`)
- **Status**: `VERIFIED`
- **Next Phase**: Ready for user runtime walkthrough at `http://localhost:3000`.

## Root Causes Diagnosed & Fixed (PHASE-P7)
1. **Blind Zone-Touch Trade Bypass & Dropped Strategy Sequence Rules**: `aiTradingAgent.ts` and `backtestEngine.ts` previously bypassed a strategy's own stipulated `long_conditions`/`short_conditions` (e.g., `liquidity_sweep -> bos -> demand_zone_touch` in `ing-37cc672d`) via a blind `structureFallbackZone` shortcut, while `htf_timeframe` checked single-candle green/red color (`prevClose >= prevOpen`), `requireImbalanceOrDisplacement` was extracted but never enforced, and `forbidConsolidation` only checked a single candle instead of multi-bar chop.
2. **Invisible Bar Replay & Hidden AI Trade Placement**: Chat backtests set `startLiveReplay = false` unless `"bar replay"` was explicitly typed; `BacktesterView` lacked a `"Watch AI Bar Replay"` action; `startLiveAiReplay` wrote drawings through a stale `activeSymbol` closure and used zero-width initial `long_pos`/`short_pos` boxes while `TradingViewChart` only rendered TP/SL boxes for `backtestTrades` (not `replayTrades`).
3. **Zero Forex Factory Economic Calendar / Major News Awareness**: No Forex Factory Agent Skill, live FairEconomy feed fetcher, historical macro archive, or asset-specific Red-Folder news blackout/macro-bias evaluator existed.

## What Was Delivered (PHASE-P7)
1. **Forex Factory Agent Skill & Economic Calendar Engine (`skills/forex-factory-news/SKILL.md`, `src/lib/forexFactoryNews.ts`, `server/forexFactoryService.ts`, `server.ts`)**:
   - Created `skills/forex-factory-news/SKILL.md` defining asset-to-currency mapping, Red/Orange folder impact classification, `-45m/+30m` High-Impact blackout protection, and causal post-news surprise bias rules.
   - Built rate-limit-safe FairEconomy live weekly sync (`ff_calendar_thisweek.json` / `ff_calendar_lastweek.json`), permanent disk archive (`.data/forex-factory/calendar-archive.json`), verified 2024–2026 historical Tier-1 macro calendar (`FOMC`, `NFP`, `CPI`, `Core PCE`, `ECB`, `BOE`, `BOJ`, etc.), and CSV/JSON import endpoints (`GET /api/news/forex-factory`, `POST /api/news/forex-factory/refresh`, `POST /api/news/forex-factory/import`).
2. **Strict Document/YouTube Strategy Comprehension Engine (`src/lib/aiTradingAgent.ts`, `server/backtestEngine.ts`, `server/paperTradingRuntime.ts`, `src/types/trading.ts`)**:
   - Built unified causal `evaluateAiAgentCausalTimeline` shared 1:1 by Backtesting, Live Bar Replay, and Live Auto-Trade.
   - Removed blind zone-touch shortcuts: if a document/YouTube strategy stipulates `liquidity_sweep -> bos -> zone_touch`, ALL stipulated steps must occur causally.
   - Enforced `requireImbalanceOrDisplacement`, multi-bar consolidation detection, fresh zone limits, unswept EQH/EQL protection, session windows, and Forex Factory asset-specific news guardrails, attaching a structured `TradeComprehensionLedger` + `ForexFactoryTradeNewsContext` to every trade.
3. **Visible AI Bar Replay & On-Chart Trade Placement (`src/App.tsx`, `src/components/TradingViewChart.tsx`, `src/components/BacktesterView.tsx`)**:
   - Auto-launches visible AI Bar Replay on chat backtest requests (unless opted out) and added **"Bar Replay"** / **"Watch AI Bar Replay Live"** buttons directly in `BacktesterView.tsx` plus a **Forex Factory News** & **Rule Comprehension** column in the backtest table.
   - Fixed `startLiveAiReplay` pane sync, `targetSym` drawing writes, initial visible position box projection, and Forex Factory calendar preloading; added full TP/SL shaded `projectedReplayPositions` boxes to `TradingViewChart.tsx`.

## Previous Task (PHASE-P6)
- **Task ID**: PHASE-P6-AI-AGENT-BACKTEST-REPLAY-TRAILING-DEEPDIVE
- **Objective**: Diagnose and resolve the root causes blocking AI backtesting, Auto-Trading, Deep Dive analysis, Replay date/timeframe selection, chart tool/position placement, trailing stop management, and comprehensive video+chart rule enforcement on real YouTube strategies (such as *"Understanding Price - Supply & Demand Structure Strategy"*).
- **Current phase/gate**: G6/G7/G9 (Production client + server builds, 16/16 deterministic test suites = 295/295 assertions, and live built server verification against the real ingested YouTube strategy passed)
- **Status**: `VERIFIED`
- **Next Phase**: Ready for user runtime walkthrough at `http://localhost:3000` (restart running dev/prod server if an older build is still serving port 3000).

## Root Causes Diagnosed & Fixed (PHASE-P6)
1. **Strategy Execution Dead-End on Real Video Courses**: Complete multimodal YouTube extractions (e.g. `ing-87cdc70a-0265-4afd-a352-bb6bfa050f2a.json`, 7/7 segments, 100% coverage) left `long_conditions: []`, `zone_edge` missing `zone_buffer_atr`/`zone_source`, and `take_profit_rule.value: 0` when traders taught qualitative rules ("SL just above supply zone"), causing strict IR/eligibility gates to hard-block Backtesting, Replay, AND Auto-Trade with `"Exact numerical pip buffers for stop loss placement."`.
2. **Missing Video/Chart Avoid Regulation Enforcement**: `avoid_conditions` extracted from videos (counter-trend prohibition, multi-touch zone failure concept, unswept Equal Highs/Lows sweep protection, anti-consolidation) were never connected to `marketStructureEngine` during backtesting, replay, or auto-trading.
3. **No Trailing Stop Engine**: Neither backtesting, live replay, live auto-trade, nor server paper trading supported trailing stops or visually moved stop-loss handles on Long/Short Position drawings.
4. **Replay Bar Missing Date/Timeframe + AI Launch Controls**: `ReplaySimulatorBar` lacked an exact date picker, timeframe selector, trailing stop mode selector, and one-click `AI Replay Backtest` launch.
5. **Deep Dive Under-Routed & Silent Auto-Trade Failures**: `"Perform a deep dive"` fell through to shallow conversational replies, `"Do back testing"` (with space) missed `intentRouter`, and `Auto-Trade` silently swallowed server `422` errors.

## What Was Delivered (PHASE-P6)
1. **Unified AI Trading Agent Engine (`src/lib/aiTradingAgent.ts`, `src/types/trading.ts`)**:
   - `operationalizeStrategyForAiAgent`: transparently compiles documented video/chart rules into runnable Canonical IR with disclosed calibrations while still blocking truly empty or `thumbnail_only`/`metadata_only` sources.
   - `extractAiAgentRegulations` & `evaluateTradeAgainstRegulations`: enforces HTF trend alignment, fresh zone touch limits (zone failure), unswept EQH/EQL liquidity protection, and anti-consolidation via `marketStructureEngine`.
   - `evaluateTrailingStopStep`: strictly causal monotonic trailing stop engine (`breakeven_rr`, `structure_swing`, `atr_trail`).
   - `evaluateAiAgentSignalOnBars` & `runComprehensiveDeepDive`: strictly causal signal/tool evaluator and MTF + rule-compliance Deep Dive analyzer emitting chart `rect`, `horizontal`, and `long_pos`/`short_pos` drawings.
2. **Backend Execution & Endpoints (`src/lib/canonicalStrategyIR.ts`, `server/backtestEngine.ts`, `server/paperTradingRuntime.ts`, `server/intentRouter.ts`, `server/multiAgentOrchestrator.ts`, `server/geminiService.ts`, `server.ts`)**:
   - Added causal trailing stop support to `simulateOrdersFromSignals` (off by default, preserving 100% parity) and `evaluatePaperSessionOnBars`.
   - Wired `useAiAgentMode` + video regulation filtering + trailing stop into `runStrategyBacktest`, `startPaperTradingSession`, `/api/backtest/run`, `/api/paper-trading/sessions`, and `/api/ai/chat`.
   - Added `POST /api/ai/deep-dive` and `POST /api/strategies/operationalize`, fixed `"back testing"` + `"deep dive"` routing in `intentRouter.ts`, and strengthened Stage 03 video extraction prompt in `server/geminiService.ts`.
3. **Interactive Replay, Auto-Trade & Deep Dive UI (`src/components/ReplaySimulatorBar.tsx`, `src/components/AiChatPanel.tsx`, `src/App.tsx`)**:
   - Upgraded `ReplaySimulatorBar` with exact Start Date picker, Timeframe selector, Trailing Stop selector (`Swing`, `BE @ 1R`, `ATR`, `Off`), `AI Replay Backtest` + `Manual Start`, in-replay `AI Auto` toggle, and in-replay `Deep Dive` button.
   - Upgraded `startLiveAiReplay`, `processReplayStep`, `handleToggleAutoTradeSession`, and live Auto-Trade/SL monitors in `src/App.tsx` to operationalize video strategies, plot zone/liquidity/position drawings, enforce avoid regulations, and trail stop losses live on-chart.
   - Added one-click `Deep Dive` button to `AiChatPanel.tsx`.

## Previous Task (PHASE-P5)
- **Task ID**: PHASE-P5-CONTROLLED-LEARNING-AND-ERROR-RECOGNITION
- **Objective**: Implement the Controlled Learning & Backward Correction Brain (Sections 3 & 30) and Error Recognition & Bounded Recovery Brain (Section 31), completing all 5 phases (P1–P5) of the Trader-Independent Agentic AI Trading Intelligence Architecture.
- **Current phase/gate**: G6/G7/G9 (Production client + server builds and 13/13 deterministic verification suites = 286/286 assertions passed)
- **Status**: `VERIFIED`
- **Next Phase**: Ready for user runtime walkthrough, git commit/deployment, or live multi-trader testing.

## What Was Delivered (PHASE-P5)
1. **Shared Controlled Learning & Error Contracts (`src/types/trading.ts`)**:
   - Added `CorrectionRootCause`, `DependentArtifactKind`, `CorrectionScope`, `ControlledCorrectionProposal`, `ControlledCorrectionRecord`, `SharedTechnicalLesson`, `OperationalFailureCategory`, `RecoveryActionKind`, and `OperationalFailureDiagnosis`.
2. **Controlled Learning, Backward Correction & Error Recognition Brain (`server/controlledLearning.ts`)**:
   - `diagnoseAndProposeCorrection`: traces affected rule IDs, concepts, and source citations; classifies exact root cause (`source_interpretation`, `mathematical_implementation`, `visual_presentation`, `execution_behavior`); routes to the responsible specialist agent & minimum pipeline re-entry stage; computes selective artifact invalidation maps (`invalidatedArtifacts` vs `preservedArtifacts`); and blocks unapproved profit-driven mutations of a trader's original methodology unless explicitly forked as an experimental version.
   - `applyControlledCorrection`: preserves previously validated working snapshots (`getRollbackSnapshot`), selectively re-verifies only invalidated downstream artifacts (verifies `operationalHash` invariance on visual-only updates; recompiles & independently audits Canonical Pine v6 on rule/math updates), keeps trader corrections strictly isolated (`listControlledCorrections`), separates general technical lessons (`recordSharedTechnicalLesson` / `listSharedTechnicalLessons`), and refuses to overwrite working strategy versions when downstream verification fails.
   - `classifyOperationalFailure`: classifies errors across intelligence channels, distinguishes permanent vs. transient retryable failures, enforces bounded retry limits, and recommends targeted recovery actions.
3. **Express API & Orchestrator Wiring (`server.ts`, `server/multiAgentOrchestrator.ts`)**:
   - Attached `correctionProposal` automatically onto `METHODOLOGICAL_CORRECTION` chat turns in `runOrchestratedChatTurn`.
   - Added `POST /api/strategies/:id/corrections/{diagnose,apply,rollback}`, `GET /api/strategies/:id/corrections`, `GET /api/learning/lessons`, and `POST /api/errors/classify`.

## Verified Commands and Actual Results (PHASE-P5)
- `npm run build:client` (`vite build`): exit code `0`, `1823` modules transformed, built in `2.62s`.
- `npm run build:server` (`esbuild`): exit code `0`, built `dist-server/server.mjs` (`1.2mb`) in `210ms`.
- `node --import tsx scripts/test-phase-p5-controlled-learning.ts`: **5 passed, 0 failed**.
- Full regression sweep across all 13 suites (`scripts/test-*.ts`): **13/13 suites passed, 0 failed** (`286` assertions total).

## Previous Task (PHASE-P4)
- **Task ID**: PHASE-P4-SERVER-SIDE-AUTONOMOUS-PAPER-TRADING
- **Objective**: Implement the server-side Autonomous Live-Market Paper-Trading Brain (Sections 15, 21, 22, 23, and 25) executing identical Canonical Strategy IR v2b.2 rules as historical backtesting, with durable disk + Supabase (`paper_trading_tasks`, `paper_orders`) persistence, idempotent order keys, risk circuit breakers, stale-data suspension, and independent background scheduling.
- **Current phase/gate**: G6/G7/G9 (Production client + server builds and 12/12 deterministic verification suites = 281/281 assertions passed)
- **Status**: `VERIFIED`
- **Next Phase**: `PHASE-P5` (Controlled Learning & Backward Correction Loop — Sections 3, 30, and 31; see `docs/engineering/ROADMAP.md`)

## What Was Delivered (PHASE-P4)
1. **Shared Paper-Trading Contracts (`src/types/trading.ts`)**:
   - Added `PaperSessionStatus`, `PaperOrderLifecycleState`, `PaperTradingRiskConfig`, `PaperOrderRecord`, and `PaperTradingSessionTask`.
2. **Server-Side Autonomous Paper-Trading Runtime (`server/paperTradingRuntime.ts`)**:
   - Executes approved strategies through the exact same `buildCanonicalStrategyIR` + `evaluateCanonicalSignalsAcrossBars` + `computeCanonicalOrderQty` functions used by historical backtesting (100% parity, zero manual direction selection).
   - Enforces strict activation gating (refuses execution-restricted or IR-blocked strategies), deterministic idempotency keys (`sha256` per `(owner, session, strategy, version, symbol, tf, barTime, side)` preventing duplicate orders across reconnects/ticks), conservative SL-first exit detection, risk circuit breakers (`maxDailyLossPct`, `maxDrawdownPct`, `maxConcurrentPositions`, `maxTradesPerDay`, session filtering), and stale/missing market-data suspension (`SUSPENDED_STALE_DATA`, zero synthetic prices) with automatic recovery.
   - Persists sessions and orders atomically to disk (`.data/paper-trading/`) and runs an independent background scheduler (`startPaperTradingScheduler`) surviving closed browser tabs and chart switches.
3. **Express APIs, Supabase Sync & Client Auto-Trade Wiring (`server.ts`, `src/lib/firestoreStore.ts`, `src/App.tsx`)**:
   - Added `POST/GET /api/paper-trading/sessions`, `POST /api/paper-trading/sessions/:id/{tick,pause,resume,stop}`, `GET /api/paper-trading/orders`, and `POST /api/paper-trading/orders/:id/close`.
   - Added `syncPaperTradingSessionToFirestore` (`paperTradingTasks`) and `syncPaperOrderToFirestore` (`paperOrders`), and wired the `Auto-Trade: ON / OFF` toggle in `src/App.tsx` to activate/pause persistent server-side sessions.

## Verified Commands and Actual Results (PHASE-P4)
- `npm run build:client` (`vite build`): exit code `0`, `1823` modules transformed, built in `5.95s`.
- `npm run build:server` (`esbuild`): exit code `0`, built `dist-server/server.mjs` (`1.2mb`).
- `node --import tsx scripts/test-phase-p4-paper-trading.ts`: **5 passed, 0 failed**.
- Full regression sweep across all 12 suites (`scripts/test-*.ts`): **12/12 suites passed, 0 failed** (`281` assertions total).

## Previous Task (PHASE-P3)
- **Task ID**: PHASE-P3-WORKSPACE-CONTROL-AND-VISUAL-VERIFICATION
- **Objective**: Implement the Autonomous Workspace Control Brain (Section 26) with schema-validated callable tool commands, post-action verification, and immutable `workspace_command_audit` logging, plus the Visual Observation & Screenshot Verification Brain (Sections 3, 18, 27) combining composite canvas+SVG screenshot capture, deterministic coordinate/clutter/causality/spec audits, and optional multimodal Gemini inspection.
- **Current phase/gate**: G6/G7/G9 (Production client + server builds and 11/11 deterministic verification suites = 276/276 assertions passed)
- **Status**: `VERIFIED`
- **Next Phase**: `PHASE-P4` (Server-Side Autonomous Live-Market Paper-Trading Runtime — Sections 15, 21, 22, 23, and 25; see `docs/engineering/ROADMAP.md`)

## What Was Delivered (PHASE-P3)
1. **Shared Workspace & Visual Observation Contracts (`src/types/trading.ts`)**:
   - Added `WorkspaceToolName`, `WorkspaceToolCommand`, `WorkspaceToolVerification`, `WorkspaceCommandAuditStatus`, `WorkspaceCommandAuditEntry`, `WorkspaceChartStateSnapshot`, `VisualChartObservationInput`, `VisualDiscrepancyRootCause`, `VisualVerificationDiscrepancy`, and `VisualVerificationReport`.
   - Extended `ChartControlAction` with `workspaceCommands` and `requestVisualVerification`.
2. **Autonomous Workspace Control Brain (`server/workspaceController.ts`)**:
   - Implemented `planWorkspaceToolCommands`, strict per-tool schema validation (`validateWorkspaceToolCommand`), post-action state verification (`verifyWorkspaceCommandExecution`), and owner-scoped immutable audit tracking (`recordWorkspaceAuditEntry`, `listWorkspaceAuditEntries`).
3. **Visual Observation & Screenshot Verification Brain (`server/visualObservationBrain.ts`)**:
   - Implemented `verifyRenderedChartObservation` enforcing strict anti-fabrication gating (`UNVERIFIED_NO_SCREENSHOT` whenever no real screenshot is supplied), deterministic coordinate/causality/duplicate-label/zone-clutter/indicator-spec/analytical-vs-execution checks, root-cause attribution to target specialist agents, and optional Gemini multimodal screenshot inspection (where deterministic failures always override optimistic AI approval).
4. **Composite Screenshot Capture, Client Execution & Express Endpoints (`src/components/TradingViewChart.tsx`, `src/lib/firestoreStore.ts`, `src/App.tsx`, `server.ts`)**:
   - Exposed `TradingViewChartImperativeApi` (`captureCompositeScreenshot`, `getVisibleTimeRange`, `getRenderedStructureSnapshot`) compositing `lightweight-charts` `takeScreenshot()` with live SVG drawing/zone layers into a real PNG.
   - Wired structured command execution, post-action `/api/workspace/verify`, append-only `workspace_command_audit` persistence (`saveWorkspaceCommandAuditToFirestore`), and `/api/workspace/visual-verify` into `src/App.tsx` and `server.ts` (`/api/workspace/plan`, `/api/workspace/verify`, `/api/workspace/audit`, `/api/workspace/visual-verify`).

## Verified Commands and Actual Results (PHASE-P3)
- `npm run build:client` (`vite build`): exit code `0`, `1823` modules transformed, built in `3.61s`.
- `npm run build:server` (`esbuild`): exit code `0`, built `dist-server/server.mjs` (`1.2mb`) in `145ms`.
- `node --import tsx scripts/test-phase-p3-workspace-visual.ts`: **6 passed, 0 failed**.
- Full regression sweep across all 11 suites (`scripts/test-*.ts`): **11/11 suites passed, 0 failed** (`276` assertions total).

## Previous Task (PHASE-P2)
- **Task ID**: PHASE-P2-INTENT-ROUTING-FINGERPRINTING-MEMORY
- **Objective**: Implement the Intent Recognition & Cognitive Routing Agent (Section 4), Persistent Multi-Category Cognitive Memory Brain (Section 9), and Strategy Fingerprinting & Methodology Recognition Brain (Section 10), wire them into the Master AI Orchestrator, Express API routes, and client payloads, and verify with a dedicated deterministic suite.
- **Current phase/gate**: G6/G7/G9 (Production client + server builds and 10/10 deterministic verification suites = 270/270 assertions passed)
- **Status**: `VERIFIED`
- **Next Phase**: `PHASE-P3` (Autonomous Workspace Control Agent & Visual Observation / Screenshot Verification Brain — Sections 3, 18, 26, and 27; see `docs/engineering/ROADMAP.md`)

## What Was Delivered (PHASE-P2)
1. **Shared Phase P2 Contracts (`src/types/trading.ts`)**:
   - Added `CognitiveTaskKind`, `CognitiveChannelId`, `CognitiveRoutingPlan`, `StrategyOperationalFingerprint`, `FingerprintRelationship`, `FingerprintConflictItem`, `StrategyFingerprintMatchReport`, `CognitiveMemoryContradiction`, `CognitiveMemoryPassage`, and `CognitiveMemoryContext`.
2. **Intent Recognition & Cognitive Routing Agent (`server/intentRouter.ts`, `server/phase2cAgents.ts`)**:
   - Routes all 11 cognitive task kinds (`WORKSPACE_CONTROL`, `METHODOLOGICAL_CORRECTION`, `INTRODUCE_NEW_TRADER`, `EXTEND_TRADER_KNOWLEDGE`, `CREATE_STRATEGY`, `GENERATE_INDICATOR`, `MARKET_ANALYSIS`, `BACKTEST_EXECUTION`, `LIVE_PAPER_TRADING`, `METHODOLOGY_QA`, `CONVERSATIONAL_QA`), invoking only required cognitive channels (e.g., chart timeframe changes bypass strategy reconstruction; `"This is not how the trader identifies market structure"` routes to targeted Stage `02` revision).
   - Enforces smart clarification-only gating when essential info is genuinely absent from the active trader profile or workspace.
3. **Strategy Fingerprinting & Methodology Recognition Brain (`server/strategyFingerprinter.ts`)**:
   - Computes decoupled `operationalHash` vs `visualHash` from market structure, directional bias, entry sequence, confirmation, invalidation, exit, timeframe, and session signatures.
   - Classifies incoming material against the trader's isolated library as `NEW_TRADER`, `NEW_STRATEGY`, `EXACT_DUPLICATE`, `VISUAL_ONLY_CHANGE`, `METHODOLOGY_EXTENSION`, `METHODOLOGICAL_REVISION`, `SEPARATE_MODEL` (e.g. Aggressive vs Conservative), or `CONTRADICTION` (preserving both sourced interpretations without silently overwriting approved rules).
4. **Persistent Multi-Category Cognitive Memory Brain (`server/cognitiveMemory.ts`)**:
   - Assembles strictly trader-isolated Semantic, Procedural, Episodic, and Working memory namespaces with hybrid relevance-scored passage retrieval (`authority: 'supporting_evidence_only'`) and deterministic contradiction detection against approved operational definitions.
5. **Orchestrator, API & Client Integration (`server/multiAgentOrchestrator.ts`, `server.ts`, `src/App.tsx`)**:
   - Wired cognitive routing, focused clarification gating (0 LLM calls), and isolated memory + contradiction surfacing into `runOrchestratedChatTurn`.
   - Attached `fingerprintReport` onto `/api/knowledge/analyze` and `/api/knowledge/analyze/stream`, passed `strategies` and `knowledgeDocs` from `src/App.tsx`, and added `POST /api/ai/intent/route`, `POST /api/strategies/fingerprint`, and `POST /api/memory/retrieve`.

## Verified Commands and Actual Results (PHASE-P2)
- `npm run build:client` (`vite build`): exit code `0`, `1823 modules transformed`, built in `3.55s`.
- `npm run build:server` (`esbuild`): exit code `0`, built `dist-server/server.mjs` (`1.1mb`) in `117ms`.
- `node --import tsx scripts/test-phase-p2-cognitive-routing.ts`: **11 passed, 0 failed**.
- Full regression sweep across all 10 suites (`scripts/test-*.ts`): **10/10 suites passed, 0 failed** (`270` assertions total).

## Previous Task (PHASE-P1)
- **Task ID**: PHASE-P1-SOURCE-INTELLIGENCE-LONGFORM-STREAMING
- **Objective**: Resolve live YouTube `"No strategy result returned."` streaming failures, eliminate fixed-cap degradation on 4–6 hour courses, add hierarchical chapter-level consolidation, add authoritative YouTube timeline pre-fetch and bounded parallel segment execution, and restore 9/9 passing verification suites.
- **Current phase/gate**: G6/G7/G9 (Production client + server builds, 9/9 deterministic suites = 259/259 assertions, and live end-to-end YouTube streaming + stream-status recovery verified)
- **Status**: `VERIFIED`
- **Next Phase**: `PHASE-P2` (Intent & Cognitive Routing Agent, Strategy Fingerprinting Brain, and Cognitive Memory Brain — see `docs/engineering/ROADMAP.md`)

## What Was Delivered (PHASE-P1)
1. **Root Cause Diagnosed & Resolved for `"No strategy result returned."` (`server.ts`, `src/App.tsx`, `netlify/functions/api.ts`)**:
   - The screenshot's YouTube link (`fg-kBYiChK4`, *"The Complete Price Action Course (4+ Hours)"*, `14,949s`) previously spent `72s` / `472k` video tokens on a Gemini overview probe that hallucinated `24,910s` (`75` serial segments), causing Node's default 5-minute `httpServer.requestTimeout` to sever `/api/knowledge/analyze/stream` mid-flight without a `result` event.
   - Disabled Node's 5m `requestTimeout` (`httpServer.requestTimeout = 0`, `headersTimeout = 120_000`, `keepAliveTimeout = 75_000`) in `server.ts` and `netlify/functions/api.ts`.
   - Added `job_started` emission, `X-Accel-Buffering: no`, `res.flushHeaders()`, and 10-second periodic NDJSON `heartbeat` events on `/api/knowledge/analyze/stream`.
   - Added owner-scoped `GET /api/knowledge/analyze/stream-status/:jobId` retaining live step & final payload for 30 minutes, plus automatic client reconnection polling and trailing NDJSON buffer flush (`buf += decoder.decode()`) in `src/App.tsx`.
2. **Adaptive Long-Form Video Intelligence & Parallel Checkpointing (`server/videoIngestion.ts`, `server/geminiService.ts`)**:
   - Removed the fixed default `maxSegments: 20` compression cap so 4–6 hour courses retain full window granularity (`<= maxWindowSec`) with overlap and 100% coverage.
   - Added authoritative YouTube duration & description chapter pre-fetch (`fetchYouTubeAuthoritativeMetadata`) returning exact `lengthSeconds` (e.g., `14,949s` for `fg-kBYiChK4`) in ~1s with 0 Gemini tokens, falling back to `probeVideoOverview` only when YouTube metadata omits duration.
   - Implemented bounded parallel worker pool (`concurrency: 4` for YouTube ingestion) in `runCheckpointedVideoPipeline` with per-segment locking, immediate checkpointing, safe EOF tail trimming, and cancellation support.
   - Added hierarchical chapter-level consolidation (`ChapterKnowledgeSummary` / `chapterSummaries`) preserving cross-chapter concept references across multi-hour courses, plus `outputs` text fallback in `createBackgroundInteractionWithPolling`.
3. **Baseline Test Suite Restoration & Phase P1 Tests (`scripts/test-phase3a3-backtesting.ts`, `scripts/test-phase3a12-video-ingestion.ts`)**:
   - Updated Stage 07 capital-parity test `(E)` to pass a deterministic `AgentModelAdapter` and test `(I)` to validate Supabase RLS schema (`20261228010000_harden_rls_and_autonomous_tables.sql`) instead of removed `firestore.rules`.
   - Added 4 new Phase P1 acceptance tests in `test-phase3a12-video-ingestion.ts` (4h/6h full-detail segmentation, 3-hour cross-chapter concept linking, streaming heartbeat/buffer-flush/recovery invariants, and parallel worker pool concurrency).

## Verified Commands and Actual Results (PHASE-P1)
- `npm run build:client` (`vite build`): exit code `0`, `1823 modules transformed`, built in `3.05s`.
- `npm run build:server` (`esbuild`): exit code `0`, built `dist-server/server.mjs` (`1.1mb`) in `212ms`.
- All 9 automated test suites (`scripts/test-*.ts`): **9/9 suites passed, 0 failed** (`259` assertions total: MTF `8/8`, Phase2B `43/43`, Phase2B.1 `51/51`, Phase2C `45/45`, Phase3A.1 `48/48`, Phase3A.1.1 `20/20`, Phase3A.1.2 `12/12`, Phase3A.2 `11/11`, Phase3A.3 `11/11`).
- Live built production server verification (`dist-server/server.mjs`, outside sandbox):
  - `fg-kBYiChK4`: exact authoritative YouTube metadata resolved (`"The Complete Price Action Course (4+ Hours)"`, `14,949s` / `4.15h`, `0` Gemini tokens).
  - `https://youtu.be/f5P3jnPzFZg` (`761s` / 12m41s) via `POST /api/knowledge/analyze/stream`: `HTTP 200`, `job_started`, `51` progress events, `25` NDJSON heartbeats over `256s`, `3/3` segments processed in parallel in `76s` (`100%` coverage, `45,503` video tokens, `20` `MM:SS` citations), `RESULT` returned cleanly (`Pine Script: 2,213 chars`), and `GET /api/knowledge/analyze/stream-status/:jobId` returned `200 / completed / hasData: true`.

## Previous Task (STEP-6)
- **Task ID**: STEP-6-TRADINGVIEW-POSITION-EXECUTION-REFLECTION
- **Objective**: Rectify trade position triggering and on-chart reflection so taking positions (Live Paper Trading, Bar Replay, Auto-Trade, Pending Limit/Stop Orders, Quick Buy/Sell, and Long/Short Position drawings) reflects faithfully like TradingView.
- **Current phase/gate**: G6/G7/G9 (Production client + server build, deterministic position/trigger math suite, and live built server smoke verification passed)
- **Status**: `VERIFIED`

## What Was Delivered (STEP-6)
1. **Deterministic Position Trigger & Live P&L Engine (`src/lib/positionEngine.ts`, `src/types/trading.ts`)**:
   - Added `evaluatePositionDrawingTrigger` to simulate TradingView Long/Short Position drawings against real chart candles: detects entry trigger (`WAITING` → `OPEN` → `CLOSED_PROFIT` / `CLOSED_LOSS`), tracks live `Open P&L` / `Closed P&L`, `R` multiple, ending balance, and conservative SL-first exit detection.
   - Added `OrderType` (`MARKET | LIMIT | STOP`), `PendingOrder`, `inferOrderTypeFromPrice`, `evaluatePendingOrderTrigger`, and `buildActivePositionItem`.
2. **Upgraded Long/Short Position Drawing Tool (`src/components/DrawingSvgLayer.tsx`, `src/components/DrawingFloatingToolbar.tsx`)**:
   - Live/historical shaded P&L zone from entry trigger candle to current mark price or exact TP/SL hit bar, diagonal execution trace, entry/exit dots, and `TP HIT` / `SL HIT` badge.
   - Authentic 3-tier TradingView banners showing live `Open P&L` / `Closed P&L`, ticks, R:R, quantity, and account ending balance (seeded from user's real practice balance).
   - Added one-click **Create Order** in both the floating drawing toolbar and right-click drawing context menu to turn any Long/Short Position drawing directly into a live or replay Market/Limit/Stop order.
3. **Interactive TradingView On-Chart Position & Bracket Overlay (`src/components/PositionOverlayLayer.tsx`, `src/components/TradingViewChart.tsx`)**:
   - Replaced static open-trade lines with TradingView's segmented interactive position pill (`TP` drag chip | `SL` drag chip | `+Qty`/`-Qty` | live unrealized `$` P&L | Reverse `⇅` | Close `✕`) plus shaded entry-to-mark live P&L zone.
   - Added vertically draggable `TP` and `SL` bracket pills with live projected `$` P&L and `✕` remove button (persisted to Firestore via `updateTradeBracketsInFirestore` in `src/lib/firestoreStore.ts`).
   - Added draggable Pending `BUY LIMIT` / `BUY STOP` / `SELL LIMIT` / `SELL STOP` order lines with connected draggable SL/TP preview lines and cancel buttons.
   - Added right-axis price highlight tags via `DrawingAxisSyncPrimitive` and live trade execution arrows (`BUY`/`SELL` + closed `+$`/`-$` exit markers).
4. **Instant Quick Buy/Sell, Pending Order Engine & Order/Trading Panel Parity (`src/App.tsx`, `src/components/WatchlistAlertsDock.tsx`, `src/components/BottomTradingDock.tsx`)**:
   - Top-left `BUY` / `SELL` buttons now work in both Live and Bar Replay modes with instant Market execution; right-clicking chart price offers exact `Buy Limit`/`Buy Stop`/`Sell Limit`/`Sell Stop` placement at that price.
   - Added `Market | Limit | Stop` selector, Entry Price field, live Qty/Risk/Reward/R:R preview, and active Pending Orders management in `WatchlistAlertsDock` and `BottomTradingDock` (and fixed Paper Equity to use user's actual starting capital).
   - Wired automatic Pending Order trigger loops in both Live mode and Bar Replay stepping (`processReplayStep`), and fixed `stopLoss === 0` / `takeProfit === 0` guard in SL/TP auto-close monitors.

## Verified Commands and Actual Results (STEP-6)
- `npm run build:client` (`vite build`): exit code `0`, `1823 modules transformed`, built `dist/` cleanly in `2.66s`.
- `npm run build:server` (`esbuild`): exit code `0`, built `dist-server/server.mjs` (`1.0mb`) in `97ms`.
- `node --import tsx verify_position_engine.ts`: exit code `0`, `ALL POSITION ENGINE ASSERTIONS PASSED (100%)`.

## Previous Task
- **Task ID**: STEP-5-TRADINGVIEW-FREE-INDICATORS-LIBRARY
- **Objective**: Add the full suite of TradingView free indicators (Built-In Technicals + Free Open-Source Community Scripts) with faithful math, native Lightweight Charts v5 multi-pane oscillator rendering, interactive parameter/source editing, and viewable open-source Pine Script v6 source code.
- **Current phase/gate**: G6/G7/G9 (Production build, server bundle, and 80/80 automated indicator math + session box + Pine v6 verification)
- **Status**: `VERIFIED`

## What Was Delivered (STEP-5)
1. **Shared 80-Indicator TradingView Math Engine & Open-Source Pine v6 Catalog (`src/lib/indicatorsLibrary.ts`)**:
   - **64 Free Built-In Technicals**:
     - Moving Averages (14): SMA, EMA, WMA, SMMA/RMA, HMA, DEMA, TEMA, VWMA, ALMA, KAMA, LSMA, McGinley Dynamic, MA Cross, Moving Average Ribbon
     - Trend & Support/Resistance (11): Supertrend, Ichimoku Cloud, Parabolic SAR, Williams Alligator, Linear Regression Channel, Pivot Points Standard, Zig Zag, ADX/DMI, Aroon, Vortex Indicator, Coppock Curve
     - Momentum & Oscillators (18): RSI (with RSI-MA), MACD (4-color histogram), Stochastic, Stochastic RSI, CCI, Williams %R, Momentum, ROC, Awesome Oscillator, Ultimate Oscillator, TRIX, True Strength Index, CMO, Fisher Transform, Know Sure Thing (KST), Detrended Price Oscillator, Balance of Power, Bull Bear Power (Elder Ray)
     - Volatility (10): Bollinger Bands, Bollinger Bands %B, Bollinger BandWidth, Keltner Channels, Donchian Channels, MA Envelopes, ATR, Standard Deviation, Historical Volatility, Choppiness Index
     - Volume (10): VWAP (+ ±σ bands), OBV, Accumulation/Distribution, Chaikin Money Flow, Money Flow Index, Price Volume Trend, Ease of Movement, Elder's Force Index, Volume Oscillator, Chaikin Oscillator
     - Sessions & Daily Levels (1): Previous Day High / Low / Open (PDH / PDL / PDO / PD 50%)
   - **16 Free Open-Source Community Scripts**:
     - Sessions & Ranges (4): **Asian Session Range [FXN]** (shaded box, 50% equilibrium, pip range badge, extended `AH`/`AL` horizontal rays into London/NY, configurable UTC start/end & extend hours), **Sessions (Asian / London / New York) [LuxAlgo]** (DST-aware boxes + midlines), **ICT Killzones & Pivots** (Asia KZ, London KZ, NY AM KZ, London Close KZ), **Opening Range Breakout (ORB)** (configurable NY open & duration + extended H/M/L).
     - Momentum / Trend / Volatility (12): Squeeze Momentum Indicator [LazyBear], WaveTrend Oscillator [LazyBear], CM_Williams_Vix_Fix [ChrisMoody], SSL Channel [ErwinBeckers], HalfTrend [Everget], UT Bot Alerts [QuantNomad], Chandelier Exit [Everget], Hull Suite [InSilico], Coral Trend Indicator [LazyBear], Waddah Attar Explosion [LazyBear], QQE Mod [Mihkel00], Pivot Points High Low.
2. **Native Multi-Pane Chart Rendering (`src/components/TradingViewChart.tsx`)**:
   - Uses `lightweight-charts` v5.4.0 native panes (`chart.addPane()`, `pane.setStretchFactor()`, `chart.paneSize()`) so all 42 oscillator/volume/volatility sub-pane indicators render in real, synchronized lower panes with dashed reference bands (70/50/30, 80/20, ±100, 0-line, ±60/±53, etc.), 4-color histograms, squeeze dots, and TradingView-style floating sub-pane legends showing hovered values + eye/settings/remove controls.
   - Clipped SVG session boxes, zones, and right-axis price badge strictly to Pane 0 height (`paneSize(0).height`).
3. **TradingView-Style Indicators Modal, Exact Row Format & Dedicated Indicator Settings Dialog (`src/components/IndicatorsModal.tsx`, `src/components/IndicatorSettingsModal.tsx`, `src/components/BottomTradingDock.tsx`, `src/App.tsx`)**:
   - Exact TradingView `COMMUNITY` / `TECHNICALS` grouped row layout matching reference screenshot (`★` favorite star, script title e.g. `FXN - Asian Session Range`, blue author handle e.g. `RobMinty`, boosts count `17.9 K`, `{}` source code button, and Read-More document icon with soft blue hover pill).
   - Dedicated TradingView-exact `IndicatorSettingsModal` (`Inputs | Style | Visibility` underline tabs, `Defaults v` reset menu, `Cancel` / `Ok`) replicating `FXN - Asian Session Range` Style tab (`Asian / London / New York Session Background Color` unchecked by default + `Fill Asian / London / New York Range Color` checked by default with indented `Color 0` alpha-checkerboard swatches + opacity slider, live preview on chart, and Cancel revert).
4. **Unified Backend Endpoint (`server/marketData.ts`)**:
   - Wired `computeCustomIndicators` directly to `computeAllCustomStudies` in `src/lib/indicatorsLibrary.ts` eliminating duplicated indicator math.

## Previous Task
- **Task ID**: STEP-4-TRADINGVIEW-REPLICATION-AND-FULL-HISTORY
- **Objective**: Perform a live deep dive into TradingView Supercharts, replicate its UI/UX design, layout geometry, drawing suite, controls, and interactions faithfully (without the TradingView emblem), and eliminate the 2026 chart history cutoff across all markets and timeframes with real multi-decade history and infinite scroll-left backloading.
- **Current phase/gate**: G6/G7/G9 (Production build, server compilation, live historical API verification across all asset classes, datafeed compliance, and prior Chrome DevTools visual inspection verified; final post-polish visual reload in user's browser ready at `http://localhost:3000`)
- **Status**: `VERIFIED` (backend deep-history engine, infinite scroll-left backfill, frontend production build, live server on `http://localhost:3000`, and TradingView UI replication verified; post-polish Light/Dark toggle re-render verified by code + build, browser re-check skipped due to browser permission timeout)

## Root Causes Diagnosed & Resolved
1. **2026 Daily History Cutoff**:
   - `server/marketData.ts` previously queried TwelveData first with `apikey=demo` and hardcoded `outputsize: 360` on `1d` (returning only Jan–Dec 2026) and accepted the result without fetching deeper history.
   - Rebuilt `getTwoMonthBars` / `getFullHistoryBars` to prioritize multi-decade Yahoo Finance (`period1 = -631152000` / 1950), stitch official Frankfurter ECB daily rates (`1999-01-04` onward) onto Forex pairs (`EURUSD` now spans `1999-01-04 .. 2026-12-28`, 7,242 daily bars; Weekly & Monthly also back to 1999), and use `data-api.binance.vision` + Yahoo for Crypto (`BTCUSD` `2014-09-17 .. 2026-12-28` daily; `1h` paginated back to 2017 via `before=` cursor).
2. **Corrupted Intraday Saturday FX Spikes**:
   - TwelveData `demo` emitted phantom Saturday Dec 26, 2026 FX candles with 100-pip wicks; `sanitizeCandleBars` previously only dropped *flat* Saturday bars.
   - Updated `sanitizeCandleBars` to drop all weekend intraday bars for non-crypto markets and routed FX/Stocks/Metals/Futures intraday through clean Yahoo Finance (`730d` hourly = 17,192 clean EURUSD bars with `satBars=0`, `maxRng=1.39%`).
3. **Bogus `0` Volume Badge & Dashed Line on Right Price Axis**:
   - `HistogramSeries` defaulted to `priceLineVisible: true, lastValueVisible: true`, painting a green/red `0` badge and zero-line across forex charts.
   - Set `priceLineVisible: false, lastValueVisible: false` and suppressed volume plotting when all bars report `0` volume.
4. **`All` Range Zoom Cutoff & Light/Dark Toggle Blank Canvas**:
   - `minBarSpacing: 1.5` prevented `fitContent()` (`All`) from zooming past ~700 bars (~2.7 years); lowered to `0.05` so `All` fits all 28–76 years on screen.
   - Added `chartInstanceVersion` dependency to the data-population effect so toggling Dark/Light theme or appearance settings immediately rehydrates series data without ever rendering a blank canvas.
5. **TradingView Supercharts UI/UX Replication (No Emblem)**:
   - Replicated live-measured TradingView Supercharts geometry: `4px` `#EBEBEB` / `#2A2E39` workspace gutter, `38px` top toolbar with `52px` left menu alignment and rounded Symbol Search pill, `52px` left drawing toolbar with categorized flyouts, favorite stars & floating favorites toolbar, circular currency-flag/asset `SymbolBadge` icons, stacked `68×34px` SELL/BUY quick-order boxes with superscript pipettes & pip spread, collapsible interactive indicator legend, two-line current-price + bar-close countdown pill on the right price scale, bottom-right price-scale settings gear menu (`Auto`, `Log`, `%`, `Invert`, `Countdown`, `Buy/Sell`), right-click chart context menu, floating drawing properties toolbar (colors, width `1–4px`, solid/dashed/dotted, clone, lock, delete), `38px` bottom range & clickable timezone picker bar, `300px` 4-column Watchlist (`Symbol | Last | Chg | Chg%`) + Symbol Details card, `45px` far-right icon rail, Baseline chart style, and TradingView keyboard shortcuts (`Alt+T/H/J/V/C/F/L/I`, `Ctrl+K`, `Ctrl+Z/Y`).

## Changed Files
- `src/types/trading.ts`
- `server/marketData.ts`
- `server.ts`
- `src/index.css`
- `src/components/SymbolBadge.tsx` (new)
- `src/components/TradingViewChart.tsx`
- `src/components/DrawingToolbar.tsx`
- `src/components/WatchlistAlertsDock.tsx`
- `src/components/RightIconRail.tsx`
- `src/components/SymbolSearchModal.tsx`
- `src/components/IndicatorsModal.tsx`
- `src/App.tsx`

## Verified Commands and Actual Results
- `npm run build` (`vite build`): exit code `0`, `1815 modules transformed`, built `dist/` cleanly in `2.87s`.
- `npx esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=NUL`: exit code `0`.
- Live server (`http://localhost:3000`, production build, running outside sandbox):
  - `FX_IDC:EURUSD [1D]`: `7,242` bars (`1999-01-04` .. `2026-12-28`, `Yahoo + ECB`, `satBars=0`)
  - `FX_IDC:EURUSD [1W]`: `1,456` bars (`1999-01-04` .. `2026-12-28`, `Yahoo + ECB`)
  - `FX_IDC:EURUSD [1M]`: `333` bars (`1999-01-01` .. `2026-12-01`, `Yahoo + ECB`)
  - `FX_IDC:EURUSD [60]`: `17,192` bars (`2024-03-12` .. `2026-12-28`, `Yahoo Finance`, `satBars=0`, `maxRng=1.39%`)
  - `FX_IDC:USDJPY [1D]`: `7,820` bars (`1996-10-30` .. `2026-12-28`, `Yahoo Finance`)
  - `SP:SPX [1D]`: `19,368` bars (`1950-01-03` .. `2026-12-24`, `Yahoo Finance`)
  - `NASDAQ:AAPL [1D]`: `11,602` bars (`1980-12-12` .. `2026-12-24`, `Yahoo Finance`)
  - `METALS:XAUUSD [1D]`: `6,607` bars (`2000-08-30` .. `2026-12-28`, `Yahoo Finance`)
  - `CRYPTO:BTCUSD [1D]`: `4,486` bars (`2014-09-17` .. `2026-12-28`, `Binance` + Yahoo)
  - `CRYPTO:BTCUSD [60]` + `before=` backfill: `8,000` initial bars + `5,000` backfilled bars (`hasMore=true` back to 2017)
- Known limitation: `npm run lint` (`tsc --noEmit`) cannot execute in this workspace because `node_modules/@typescript/typescript-win32-x64/lib/tsc.exe` is absent from the unzipped `node_modules` directory; full bundling and syntax validation were verified via `vite build` and `esbuild`.
