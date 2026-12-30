# StratView Engineering Roadmap — Trader-Independent Agentic AI Architecture

Last updated: 2026-12-29

## Overview
Ordered, dependency-verified vertical slices closing the architectural gaps between the audited baseline (`trade-me--main`) and the 35-section **Trader-Independent Agentic AI Trading Intelligence Architecture**.

## Phase Plan

### Phase P1 — Source Intelligence, Long-Form Video & Streaming Resilience (Sections 5, 6, 7, 31)
- **Deliverables**:
  - Eliminate `"No strategy result returned."` on YouTube/document streaming ingestion (`server.ts`, `src/App.tsx`, `netlify/functions/api.ts`):
    - Emit `job_started` and 10s periodic `heartbeat` NDJSON events; set `X-Accel-Buffering: no` and disable Node's 5-minute `httpServer.requestTimeout`.
    - Flush trailing NDJSON chunks on EOF (`decoder.decode()` + final `buf` parse).
    - Expose owner-scoped `GET /api/knowledge/analyze/stream-status/:jobId` and automatic client reconnection polling on mid-stream drops.
  - Adaptive long-form video segmentation without a default fixed `maxSegments` detail cap (`server/videoIngestion.ts`, `server/geminiService.ts`) so 4h–6h courses retain full window granularity.
  - Hierarchical chapter-level consolidation (`chapterSummaries`) tracking defined concepts and cross-chapter concept applications/modifications hours later.
  - Restore 9/9 passing baseline test suites (`scripts/test-phase3a3-backtesting.ts` + new Phase P1 tests in `scripts/test-phase3a12-video-ingestion.ts`).
- **Verification**:
  - `npm run build:client` & `npm run build:server` exit 0.
  - All 9 `scripts/test-*.ts` suites pass with 0 failures.
  - Live `/api/knowledge/analyze/stream` probe against `https://youtu.be/fg-kBYiChK4?si=edCuNi1Jw2q6yKJn` and stream-status recovery check.

### Phase P2 — Intent Routing, Strategy Fingerprinting & Cognitive Memory (Sections 4, 9, 10)
- **Deliverables**:
  - **Intent Recognition & Cognitive Routing Agent** (`server/intentRouter.ts` integrated into `server/multiAgentOrchestrator.ts`): routes new trader onboarding, adding source to existing trader, methodological correction, workspace control, market analysis, backtest, paper trading activation, and clarification-only when info is genuinely absent from trader memory.
  - **Strategy Fingerprinting Brain** (`server/strategyFingerprinter.ts`): fingerprints operational characteristics (structure, bias, entry sequence, confirmation, invalidation, TF, exit) independent of title/visuals; classifies incoming sources as `NEW_TRADER`, `DUPLICATE`, `VISUAL_ONLY_CHANGE`, `EXTENSION`, `METHODOLOGICAL_REVISION`, `SEPARATE_MODEL`, or `CONTRADICTION`.
  - **Cognitive Memory Brain** (`server/cognitiveMemory.ts`): structured Semantic, Procedural, Episodic, and Working memory namespaces with exact rule lookup + semantic retrieval + contradiction flagging without letting retrieved passages override approved rules.
- **Verification**: Dedicated deterministic test suite (`scripts/test-phase-p2-cognitive-routing.ts`) + build + live chat routing check.

### Phase P3 — Autonomous Workspace Control & Visual Observation Verification (Sections 3, 18, 26, 27)
- **Deliverables**:
  - **Autonomous Workspace Control Brain**: structured callable tool protocol (`change_symbol`, `change_timeframe`, `apply_indicator`, `create_drawing`, `modify_drawing`, `navigate_range`, `inspect_chart_state`, `run_backtest`, `capture_screenshot`) with post-action confirmation, returned drawing IDs, and append-only `workspace_command_audit` persistence.
  - **Visual Observation & Screenshot Verification Brain**: chart screenshot capture (`TradingViewChart.tsx` canvas + SVG overlay composite) sent with coordinate/event metadata for deterministic + multimodal verification against approved `StrategyVisualSpec`, triggering targeted visual correction on mismatch.
- **Verification**: Deterministic tool-protocol & visual audit tests + live chart screenshot verification.

### Phase P4 — Server-Side Autonomous Live-Market Paper-Trading Brain (Sections 15, 21, 22, 23, 25)
- **Deliverables**:
  - Server-side persistent paper-trading engine (`server/paperTradingRuntime.ts` + `/api/paper-trading/sessions*` & `/api/paper-trading/orders*`) backed by Supabase RLS tables `paper_trading_tasks` and `paper_orders`.
  - Uses identical Canonical Strategy IR v2b.2 evaluation as backtesting, idempotent order keys, deterministic risk sizing & account limits, stale/missing market-data suspension, and independent server execution that survives closing tabs/charts.
- **Verification**: Idempotency, stale-data suspension, risk-block, and parity tests against historical backtester.

### Phase P5 — Controlled Learning & Backward Correction Loop (Sections 3, 30, 31)
- **Deliverables**:
  - End-to-end backward correction engine (`server/controlledLearning.ts` + `/api/strategies/:id/corrections`): maps user/auditor discrepancy -> rule ID -> source evidence -> root-cause classification (`source_interpretation | mathematical | visual | execution`) -> evidence-backed proposal -> versioned `strategy_corrections` -> selective invalidation & re-verification of only affected downstream artifacts while keeping trader corrections strictly isolated.
- **Verification**: End-to-end correction & selective-invalidation regression suite + full build & runtime verification.
