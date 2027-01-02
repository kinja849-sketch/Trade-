import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();
import { randomUUID } from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { analyzeTraderBehavior } from './server/behaviorEngine';
import { computeIndicatorOverlays, runStrategyBacktest } from './server/backtestEngine';
import {
  getForexFactoryEventsForQuery,
  getForexFactorySkillMarkdown,
  importForexFactoryCalendarData,
  syncLiveForexFactoryFeeds,
} from './server/forexFactoryService';
import {
  detectPendingLimitSetupsOnBars,
  evaluateAiAgentSignalOnBars,
  inferStrategyTrailingStopConfig,
  operationalizeStrategyForAiAgent,
  runComprehensiveDeepDive,
} from './src/lib/aiTradingAgent';
import { resolveTraderTimeframeHierarchy } from './src/lib/marketStructureEngine';
import {
  getGeminiKeyPoolStatus,
  hasConfiguredGeminiKey,
} from './server/geminiKeyPool';
import {
  analyzeKnowledgeSource,
  comprehendPineScriptWithGemini,
  developDocumentFromKnowledgeWithGemini,
  generateOrRectifyPineWithGemini,
  generateStrategyFromMarketAnalysis,
  getGeminiVideoCapabilities,
  synthesizeSpeechWithGemini,
  transcribeAudioWithGemini,
  type ExtractedKnowledgeOutput,
} from './server/geminiService';
import { optionalClerkAuth, requireClerkAuth, verifyOptionalAnalyzeRequestAuth } from './server/authMiddleware';
import {
  initUploadSession,
  materializeUploadToTempFile,
  pruneStaleDiskUploads,
  saveUploadChunk,
  UploadStoreError,
  type MaterializedUpload,
} from './server/uploadStore';
import {
  cancelIngestionJob,
  createJobRecord,
  findOrCreateIdempotentJob,
  getEvidenceCacheStats,
  getIngestionJob,
  hydrateJobFromCloudCheckpoints,
  isAbortError,
  isJobExecutionLocked,
  listIngestionJobs,
  markIngestionJobCompleted,
  markIngestionJobFailed,
  prepareJobForExecution,
  startAsyncIngestionJob,
  updateIngestionJobProgress,
  type CloudCheckpointsHydrationInput,
} from './server/videoIngestion';
import {
  claimBackgroundAnalysisRequest,
  deleteBackgroundAnalysisRequest,
  getAnalysisJobResult,
  getAnalysisJobStatus,
  isLocalAnalysisRunnerActive,
  isNetlifyServerlessRuntime,
  loadAnalysisSegmentCheckpoints,
  markLocalAnalysisRunnerActive,
  markLocalAnalysisRunnerIdle,
  saveAnalysisJobResult,
  saveAnalysisJobStatus,
  saveAnalysisSegmentCheckpoint,
  saveBackgroundAnalysisRequest,
} from './server/analysisJobStore';
import {
  TRADINGVIEW_SYMBOLS,
  analyzeTwoMonthMarket,
  computeCustomIndicators,
  computeMultiMarketScreener,
  fetchTwelveDataBars,
  fetchTwelveDataQuote,
  findSymbolMeta,
  getLiveQuotesBatch,
  getTwelveDataSymbol,
  getTwoMonthBars,
  isTwelveDataConfigured,
  normalizeResolutionToTimeframe,
  runDatafeedComplianceCheck,
  searchSymbolsLive,
} from './server/marketData';
import { liveMarketTickHub } from './server/liveTickStream';
import {
  connectBrokerForOwner,
  disconnectBrokerForOwner,
  listBrokerProfilesForOwner,
  listBrokersForSymbol,
} from './server/brokerRegistry';
import { resolveUserRegion } from './src/lib/brokerCatalog';
import { runOrchestratedChatTurn, sanitizeAiPlainText } from './server/multiAgentOrchestrator';
import { assembleCognitiveMemory } from './server/cognitiveMemory';
import { routeCognitiveIntent } from './server/intentRouter';
import {
  compareStrategyAgainstLibrary,
  computeStrategyOperationalFingerprint,
} from './server/strategyFingerprinter';
import {
  listWorkspaceAuditEntries,
  planWorkspaceToolCommands,
  validateWorkspaceToolCommand,
  verifyWorkspaceCommandExecution,
} from './server/workspaceController';
import { verifyRenderedChartObservation } from './server/visualObservationBrain';
import {
  closePaperOrderManually,
  evaluatePaperSessionOnBars,
  getPaperTradingSession,
  listPaperOrders,
  listPaperTradingSessions,
  startPaperTradingScheduler,
  startPaperTradingSession,
  updatePaperSessionStatus,
} from './server/paperTradingRuntime';
import {
  applyControlledCorrection,
  classifyOperationalFailure,
  diagnoseAndProposeCorrection,
  getRollbackSnapshot,
  listControlledCorrections,
  listSharedTechnicalLessons,
} from './server/controlledLearning';
import { classifyRequestIntent, createGeminiAgentAdapter } from './server/phase2cAgents';
import { auditPineScriptAgainstIR } from './server/pineAuditor';
import {
  buildVisualSpecForStrategy,
  compilePineScriptToStrategy,
  generateCanonicalPineV6,
  generatePineScriptFromStrategy,
} from './server/pineInterpreter';
import { runDeterministicParityTest } from './server/pineParityEvaluator';
import { MAX_TV_CSV_CHARS, verifyAgainstTradingViewCsv } from './server/tradingViewVerifier';
import {
  cancelWorkflowRun,
  executeSequentialWorkflowPipeline,
  getWorkflowRunById,
  listWorkflowRunsForOwner,
  resumeWorkflowRun,
} from './server/workflowManager';
import { REGION_PRESETS, getSessionStatusSnapshot } from './server/sessions';
import {
  buildCanonicalStrategyIR,
  normalizeMintick,
} from './src/lib/canonicalStrategyIR';
import {
  evaluateStrategyOnVisibleBars,
  validateStrategyCausalityAndSequence,
} from './src/lib/strategyExecutor';
import {
  interpretNaturalLanguageBacktestRequest,
  matchSymbolInNaturalLanguage,
  resolveUnifiedBacktestConfig,
} from './src/lib/backtestConfig';
import { DEFAULT_TRADING_SETTINGS } from './src/lib/firestoreStore';
import type {
  AgentStageNumber,
  BacktestResult,
  ChartControlAction,
  ChartIndicatorInstance,
  ControlledCorrectionProposal,
  CorrectionRootCause,
  ExecutionAssumptions,
  KnowledgeDocument,
  OHLCVBar,
  PaperTradingRiskConfig,
  Timeframe,
  TradeRecord,
  TraderBehaviorProfile,
  TraderBehaviorReport,
  TraderMethodologyProfile,
  TraderProfile,
  TradingSettings,
  TradingStrategy,
  VisualChartObservationInput,
  WorkflowRun,
  WorkspaceChartStateSnapshot,
  WorkspaceToolCommand,
} from './src/types/trading';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
const PORT = Number(process.env.PORT) || 3000;

// Lightweight platform healthcheck (Render / Railway / Fly) — no external API calls
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    status: 'healthy',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

setInterval(pruneStaleDiskUploads, 15 * 60 * 1000).unref();

const uploadChunkRawParser = express.raw({
  type: () => true,
  limit: '16mb',
});

// Receive binary file chunks into serverless-safe storage (Netlify Blobs on Netlify, disk store locally)
app.post(
  '/api/knowledge/upload/chunk',
  requireClerkAuth,
  (req, res, next) => {
    uploadChunkRawParser(req, res, (err) => {
      if (err) {
        const status =
          typeof (err as { status?: unknown }).status === 'number'
            ? (err as { status: number }).status
            : 400;
        res.status(status).json({
          error:
            status === 413
              ? 'Upload chunk exceeds the server per-chunk size limit. Please hard-refresh the page (Ctrl+Shift+R) and try again.'
              : err instanceof Error
                ? err.message
                : 'Failed to read upload chunk body.',
        });
        return;
      }
      next();
    });
  },
  async (req, res) => {
    const uploadId = String(req.query.uploadId || '').trim();
    const indexRaw = Number(req.query.index);
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    try {
      const result = await saveUploadChunk({
        uploadId,
        index: indexRaw,
        ownerId: req.verifiedAuth!.uid,
        data,
      });
      res.json(result);
    } catch (err) {
      if (err instanceof UploadStoreError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to store upload chunk.',
      });
    }
  },
);

app.use(express.json({ limit: '50mb' }));

// Authorized Multi-Broker & Exchange Connectivity Endpoints (zero fabricated connections)
app.get('/api/brokers/catalog', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || 'guest';
  const rawRegion = typeof req.query.region === 'string' ? req.query.region.toUpperCase() : '';
  const countryCode = typeof req.query.countryCode === 'string' ? req.query.countryCode : undefined;
  const timezone = typeof req.query.timezone === 'string' ? req.query.timezone : undefined;
  const resolved = (['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'] as const).includes(rawRegion as any)
    ? { region: rawRegion as import('./src/types/trading').BrokerRegion, label: rawRegion }
    : resolveUserRegion({ countryCode, timezone });
  res.json({
    region: resolved.region,
    regionLabel: resolved.label,
    brokers: listBrokerProfilesForOwner(ownerId, resolved.region),
  });
});

app.get('/api/brokers/for-symbol', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || 'guest';
  const symbolParam = String(req.query.symbol || 'FX_IDC:EURUSD').trim();
  const rawRegion = typeof req.query.region === 'string' ? req.query.region.toUpperCase() : '';
  const countryCode = typeof req.query.countryCode === 'string' ? req.query.countryCode : undefined;
  const timezone = typeof req.query.timezone === 'string' ? req.query.timezone : undefined;
  const includeOtherRegions = String(req.query.includeOtherRegions ?? 'true') !== 'false';
  const resolved = (['US', 'UK', 'EU', 'APAC', 'CA', 'GLOBAL'] as const).includes(rawRegion as any)
    ? { region: rawRegion as import('./src/types/trading').BrokerRegion, label: rawRegion }
    : resolveUserRegion({ countryCode, timezone });
  const meta = findSymbolMeta(symbolParam);
  const matches = listBrokersForSymbol(ownerId, meta, resolved.region, includeOtherRegions);
  res.json({
    symbol: meta.symbol,
    ticker: meta.name,
    instrumentType: matches[0]?.instrumentType ?? meta.type,
    region: resolved.region,
    regionLabel: resolved.label,
    brokers: matches,
  });
});

app.post('/api/brokers/connect', optionalClerkAuth, async (req, res) => {
  const ownerId = req.verifiedAuth?.uid || 'guest';
  const { brokerId, credentials } = (req.body || {}) as {
    brokerId?: import('./src/types/trading').BrokerProviderId;
    credentials?: Record<string, string>;
  };
  if (!brokerId) {
    res.status(400).json({ error: 'brokerId is required.' });
    return;
  }
  try {
    const broker = await connectBrokerForOwner(ownerId, brokerId, credentials || {});
    res.json({ ok: true, broker, brokers: listBrokerProfilesForOwner(ownerId) });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Broker authorization failed.',
    });
  }
});

app.post('/api/brokers/disconnect', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || 'guest';
  const { brokerId } = (req.body || {}) as {
    brokerId?: import('./src/types/trading').BrokerProviderId;
  };
  if (!brokerId) {
    res.status(400).json({ error: 'brokerId is required.' });
    return;
  }
  const brokers = disconnectBrokerForOwner(ownerId, brokerId);
  res.json({ ok: true, brokers });
});

// Initialize a serverless-safe chunked upload session for files of any size
app.post('/api/knowledge/upload/init', requireClerkAuth, async (req, res) => {
  pruneStaleDiskUploads();
  const { fileName, mimeType, totalSize, totalChunks, chunkSizeBytes } = req.body as {
    fileName?: string;
    mimeType?: string;
    totalSize?: number;
    totalChunks?: number;
    chunkSizeBytes?: number;
  };
  try {
    const session = await initUploadSession({
      ownerId: req.verifiedAuth!.uid,
      fileName,
      mimeType,
      totalSize,
      totalChunks,
      chunkSizeBytes,
    });
    res.json(session);
  } catch (err) {
    if (err instanceof UploadStoreError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to initialize upload session.',
    });
  }
});

// Phase 3A.1.2 / 3A.2: Gemini Video Capabilities & Non-PII Cache Counters
app.get('/api/knowledge/capabilities', (_req, res) => {
  const capabilities = getGeminiVideoCapabilities();
  const rawCache = getEvidenceCacheStats();
  // Do not expose raw source cache keys to unauthenticated callers
  res.json({
    capabilities,
    cache: {
      entries: rawCache.entries,
      totalHits: rawCache.totalHits,
    },
  });
});

function serializeJobSummary(job: ReturnType<typeof getIngestionJob>) {
  if (!job) return null;
  return {
    id: job.id,
    ownerId: job.ownerId,
    idempotencyKey: job.idempotencyKey,
    sourceType: job.sourceType,
    sourceRef: job.sourceRef,
    title: job.title,
    status: job.status,
    progressPct: job.progressPct,
    currentStep: job.currentStep,
    error: job.error,
    metrics: job.metrics,
    checkpoints: {
      hasOverview: Boolean(job.checkpoints.overview),
      durationSeconds: job.checkpoints.overview?.duration_seconds,
      plannedSegmentCount: job.checkpoints.plannedWindows.length,
      completedSegmentIndices: Object.keys(job.checkpoints.completedSegments).map(Number).sort((a, b) => a - b),
      failedSegments: job.checkpoints.failedSegments,
      conflictCount: job.checkpoints.consolidated?.conflicts.length ?? 0,
      segmentCoveragePct: job.checkpoints.consolidated?.segmentCoveragePct ?? 0,
      fallbackAttempts: job.checkpoints.fallbackAttempts,
    },
    hasResult: Boolean(job.result),
    result: job.result,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    completedAt: job.completedAt,
  };
}

function serializeCloudJobCheckpoint(job: NonNullable<ReturnType<typeof getIngestionJob>>) {
  return {
    id: job.id,
    idempotencyKey: job.idempotencyKey,
    sourceType: job.sourceType,
    sourceRef: job.sourceRef,
    title: job.title,
    status: job.status,
    progressPct: job.progressPct,
    currentStep: job.currentStep,
    error: job.error,
    checkpoints: {
      overview: job.checkpoints.overview,
      plannedWindows: job.checkpoints.plannedWindows,
      durationSeconds: job.checkpoints.overview?.duration_seconds ?? 0,
      plannedSegmentCount: job.checkpoints.plannedWindows.length,
      completedSegmentIndices: Object.keys(job.checkpoints.completedSegments).map(Number).sort((a, b) => a - b),
      segmentCoveragePct: job.checkpoints.consolidated?.segmentCoveragePct ?? 0,
      conflictCount: job.checkpoints.consolidated?.conflicts.length ?? 0,
    },
    metrics: job.metrics,
  };
}

// Phase 3A.2: Start an async checkpointed ingestion job (strictly authenticated via verified Clerk JWT)
app.post('/api/knowledge/jobs', requireClerkAuth, async (req, res) => {
  const ownerId = req.verifiedAuth!.uid;
  const body = (req.body || {}) as {
    sourceType?: 'pdf' | 'book' | 'youtube' | 'notes';
    sourceRef?: string;
    title?: string;
    textContent?: string;
    uploadId?: string;
    idempotencyKey?: string;
    bypassCache?: boolean;
    maxSegmentSec?: number;
    overlapSec?: number;
  };
  const idempotencyKey = String(req.headers['idempotency-key'] || body.idempotencyKey || '')
    .trim()
    .slice(0, 160);
  const sourceType = body.sourceType;
  const sourceRef = String(body.sourceRef || '').trim();
  if (!sourceType || !['pdf', 'book', 'youtube', 'notes'].includes(sourceType) || !sourceRef) {
    res.status(400).json({ error: 'Valid sourceType and sourceRef are required.' });
    return;
  }

  let materializedUpload: MaterializedUpload | null = null;
  let resolvedFilePath: string | undefined;
  let resolvedSize: number | undefined;
  let resolvedMime: string | undefined;
  let resolvedName: string | undefined;
  if (body.uploadId) {
    try {
      materializedUpload = await materializeUploadToTempFile({
        uploadId: String(body.uploadId),
        ownerId,
      });
      resolvedFilePath = materializedUpload.filePath;
      resolvedSize = materializedUpload.receivedBytes;
      resolvedMime = materializedUpload.mimeType;
      resolvedName = materializedUpload.fileName;
    } catch (err) {
      if (err instanceof UploadStoreError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to retrieve uploaded file.',
      });
      return;
    }
  }

  const { job, deduplicated } = findOrCreateIdempotentJob<ExtractedKnowledgeOutput>({
    ownerId,
    idempotencyKey: idempotencyKey || undefined,
    sourceType,
    sourceRef,
    title: body.title ? String(body.title).slice(0, 180) : undefined,
    textContent: body.textContent ? String(body.textContent) : undefined,
  });

  if (deduplicated) {
    if (materializedUpload) {
      void materializedUpload.cleanup();
    }
    res.status(200).json({
      jobId: job.id,
      status: job.status,
      deduplicated: true,
      job: serializeJobSummary(job),
    });
    return;
  }

  startAsyncIngestionJob(job, async (activeJob) => {
    try {
      const extracted = await analyzeKnowledgeSource({
        sourceType,
        title: activeJob.title,
        sourceRef,
        textContent: activeJob.textContent,
        filePath: resolvedFilePath,
        fileSizeBytes: resolvedSize,
        fileMimeType: resolvedMime,
        fileName: resolvedName,
        ownerId,
        bypassCache: Boolean(body.bypassCache),
        jobRecord: activeJob,
        maxSegmentSec: typeof body.maxSegmentSec === 'number' ? body.maxSegmentSec : undefined,
        overlapSec: typeof body.overlapSec === 'number' ? body.overlapSec : undefined,
        onProgress: (step) => {
          activeJob.currentStep = step;
          activeJob.updatedAt = new Date().toISOString();
        },
      });
      activeJob.result = extracted;
      if (activeJob.status !== 'partial' && activeJob.status !== 'cancelled') {
        activeJob.status = 'completed';
        activeJob.progressPct = 100;
        activeJob.completedAt = new Date().toISOString();
      }
      return activeJob;
    } catch (err) {
      if (isAbortError(err)) {
        activeJob.status = 'cancelled';
        return activeJob;
      }
      activeJob.status =
        Object.keys(activeJob.checkpoints.completedSegments).length > 0 ? 'partial' : 'failed';
      activeJob.error = err instanceof Error ? err.message : String(err);
      return activeJob;
    } finally {
      if (materializedUpload) {
        await materializedUpload.cleanup();
      }
    }
  });

  res.status(202).json({
    jobId: job.id,
    status: job.status,
    deduplicated: false,
    job: serializeJobSummary(job),
  });
});

// Phase 3A.2: List owner-scoped ingestion jobs (strictly verified uid)
app.get('/api/knowledge/jobs', requireClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth!.uid;
  const jobs = listIngestionJobs(ownerId).map((j) => serializeJobSummary(j));
  res.json({ jobs });
});

// Phase 3A.2: Poll ingestion job status, checkpoints, metrics & result (strictly verified uid)
app.get('/api/knowledge/jobs/:id', requireClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth!.uid;
  const job = getIngestionJob<ExtractedKnowledgeOutput>(String(req.params.id), ownerId);
  if (!job) {
    res.status(404).json({ error: 'Ingestion job not found for this authenticated user.' });
    return;
  }
  res.json({ job: serializeJobSummary(job) });
});

// Phase 3A.2: Retrieve owner-scoped checkpointed segment evidence artifacts
app.get('/api/knowledge/jobs/:id/artifacts', requireClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth!.uid;
  const job = getIngestionJob<ExtractedKnowledgeOutput>(String(req.params.id), ownerId);
  if (!job) {
    res.status(404).json({ error: 'Ingestion job not found for this authenticated user.' });
    return;
  }
  res.json({
    jobId: job.id,
    ownerId: job.ownerId,
    plannedWindows: job.checkpoints.plannedWindows,
    completedSegments: job.checkpoints.completedSegments,
    conflicts: job.checkpoints.consolidated?.conflicts ?? [],
  });
});

// Phase 3A.2: Cancel active ingestion job (strictly verified uid)
app.post('/api/knowledge/jobs/:id/cancel', requireClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth!.uid;
  const job = cancelIngestionJob(String(req.params.id), ownerId);
  if (!job) {
    res.status(404).json({ error: 'Ingestion job not found for this authenticated user.' });
    return;
  }
  res.json({ job: serializeJobSummary(job) });
});

// Phase 3A.2: Resume a partial, failed, or cancelled job from local or cloud checkpoint (strictly verified uid + execution lock)
app.post('/api/knowledge/jobs/:id/resume', requireClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth!.uid;
  const reqId = String(req.params.id);
  const body = (req.body || {}) as {
    cloudJob?: {
      sourceType?: 'pdf' | 'book' | 'youtube' | 'notes';
      sourceRef?: string;
      title?: string;
      textContent?: string;
      idempotencyKey?: string;
    };
    cloudCheckpoints?: CloudCheckpointsHydrationInput;
  };
  let job = getIngestionJob<ExtractedKnowledgeOutput>(reqId, ownerId);
  if (!job && body.cloudJob?.sourceType && body.cloudJob?.sourceRef) {
    job = createJobRecord<ExtractedKnowledgeOutput>({
      id: reqId,
      ownerId,
      idempotencyKey: body.cloudJob.idempotencyKey,
      sourceType: body.cloudJob.sourceType,
      sourceRef: body.cloudJob.sourceRef,
      title: body.cloudJob.title,
      textContent: body.cloudJob.textContent,
    });
  }
  if (!job) {
    res.status(404).json({ error: 'Ingestion job not found for this authenticated user.' });
    return;
  }
  if (body.cloudCheckpoints) {
    hydrateJobFromCloudCheckpoints(job, body.cloudCheckpoints);
  }
  if (job.status === 'completed') {
    res.json({ job: serializeJobSummary(job), resumed: false });
    return;
  }
  if (isJobExecutionLocked(job.id)) {
    res.status(409).json({
      error: 'Ingestion job is already actively processing.',
      resumed: false,
      inProgress: true,
      job: serializeJobSummary(job),
    });
    return;
  }
  job.status = 'queued';
  job.error = undefined;
  job.currentStep = `Resuming from checkpoint (${Object.keys(job.checkpoints.completedSegments).length}/${job.checkpoints.plannedWindows.length} segment(s) retained)...`;
  job.updatedAt = new Date().toISOString();

  startAsyncIngestionJob(job, async (activeJob) => {
    try {
      const extracted = await analyzeKnowledgeSource({
        sourceType: activeJob.sourceType,
        title: activeJob.title,
        sourceRef: activeJob.sourceRef,
        textContent: activeJob.textContent,
        ownerId,
        bypassCache: true,
        jobRecord: activeJob,
      });
      activeJob.result = extracted;
      if (activeJob.status !== 'partial' && activeJob.status !== 'cancelled') {
        activeJob.status = 'completed';
        activeJob.progressPct = 100;
        activeJob.completedAt = new Date().toISOString();
      }
      return activeJob;
    } catch (err) {
      if (isAbortError(err)) {
        activeJob.status = 'cancelled';
        return activeJob;
      }
      activeJob.status =
        Object.keys(activeJob.checkpoints.completedSegments).length > 0 ? 'partial' : 'failed';
      activeJob.error = err instanceof Error ? err.message : String(err);
      return activeJob;
    }
  });

  res.status(202).json({ resumed: true, job: serializeJobSummary(job) });
});

// 1. TradingView UDF-Compliant Datafeed Endpoints
app.get('/api/datafeed/config', (_req, res) => {
  res.json({
    supports_search: true,
    supports_group_request: false,
    supports_marks: true,
    supports_timescale_marks: true,
    supports_time: true,
    supported_resolutions: ['1', '2', '3', '5', '15', '30', '45', '60', '120', '180', '240', '1D', '1W', '1M', '3M', '6M', '12M'],
    exchanges: [
      { value: '', name: 'All Exchanges', desc: '' },
      { value: 'NASDAQ', name: 'NASDAQ', desc: 'US Equities' },
      { value: 'SP', name: 'S&P Indices', desc: 'US Benchmarks' },
      { value: 'CRYPTO', name: 'Crypto Spot', desc: '24/7 Digital Assets' },
      { value: 'FX_IDC', name: 'Forex IDC', desc: 'Major FX Pairs' },
      { value: 'METALS', name: 'Spot Metals', desc: 'Gold, Silver, Platinum, Copper' },
      { value: 'COMEX', name: 'COMEX', desc: 'Metals Futures' },
      { value: 'NYMEX', name: 'NYMEX', desc: 'Energy Futures' },
      { value: 'CME_MINI', name: 'CME Mini', desc: 'Index Futures' },
    ],
    symbols_types: [
      { name: 'All types', value: '' },
      { name: 'Stocks', value: 'stock' },
      { name: 'Crypto', value: 'crypto' },
      { name: 'Forex', value: 'forex' },
      { name: 'Metals', value: 'metals' },
      { name: 'Futures', value: 'futures' },
      { name: 'Indices', value: 'index' },
    ],
  });
});

app.get('/api/datafeed/time', (_req, res) => {
  res.type('text/plain').send(String(Math.floor(Date.now() / 1000)));
});

app.get('/api/datafeed/symbols', (req, res) => {
  const symbolParam = String(req.query.symbol || 'NASDAQ:NVDA');
  const meta = findSymbolMeta(symbolParam);
  res.json({
    name: meta.symbol,
    ticker: meta.ticker,
    description: meta.description,
    type: meta.type,
    session: meta.session,
    timezone: meta.timezone,
    exchange: meta.exchange,
    listed_exchange: meta.exchange,
    minmov: meta.minmov,
    pricescale: meta.pricescale,
    has_intraday: meta.has_intraday,
    supported_resolutions: meta.supported_resolutions,
    volume_precision: meta.market === 'forex' ? 0 : 2,
    data_status: meta.data_status,
    market: meta.market,
  });
});

app.get('/api/datafeed/search', async (req, res) => {
  try {
    const query = String(req.query.query || '').trim();
    const type = String(req.query.type || '').trim().toLowerCase();
    const exchange = String(req.query.exchange || '').trim().toUpperCase();
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 30)));

    const matched = await searchSymbolsLive(query, type, exchange, limit);

    res.json(
      matched.map((s) => ({
        symbol: s.symbol,
        full_name: s.symbol,
        description: s.description,
        exchange: s.exchange,
        ticker: s.ticker,
        type: s.type,
        market: s.market,
        pricescale: s.pricescale,
        minmov: s.minmov,
      })),
    );
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Symbol search failed' });
  }
});

app.get('/api/market/quotes', async (req, res) => {
  try {
    const raw = String(req.query.symbols || '');
    const list = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.length === 0) {
      res.json({ quotes: {} });
      return;
    }
    const quotes = await getLiveQuotesBatch(list);
    res.json({ quotes });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Quotes fetch failed' });
  }
});

// Real-time Server-Sent Events (SSE) market tick stream backed by live Yahoo WS & Binance WS
app.get('/api/market/stream', (req, res) => {
  const raw = String(req.query.symbols || '');
  const list = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  let closed = false;
  const writeEvent = (payload: Record<string, unknown>) => {
    if (closed || res.writableEnded) return;
    try {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    } catch {
      closed = true;
    }
  };

  writeEvent({ type: 'connected', symbols: list, ts: Math.floor(Date.now() / 1000) });

  const unsubscribe =
    list.length > 0
      ? liveMarketTickHub.subscribe(list, (tick) => {
          writeEvent({
            type: 'tick',
            symbol: tick.symbol,
            price: tick.price,
            bid: tick.bid,
            ask: tick.ask,
            change: tick.change,
            changePct: tick.changePct,
            ts: tick.tsSec,
            provider: tick.provider,
          });
        })
      : () => {};

  const heartbeat = setInterval(() => {
    if (closed || res.writableEnded) return;
    try {
      res.write(': ping\n\n');
    } catch {
      closed = true;
    }
  }, 15_000);
  if (typeof heartbeat.unref === 'function') heartbeat.unref();

  req.on('close', () => {
    closed = true;
    clearInterval(heartbeat);
    unsubscribe();
  });
});

// TwelveData Provider Direct Proxy Endpoints
app.get('/api/market/twelvedata/status', (_req, res) => {
  res.json({
    active: true,
    provider: 'TwelveData',
    configured: isTwelveDataConfigured(),
  });
});

app.get('/api/market/twelvedata/time_series', async (req, res) => {
  try {
    const symbol = String(req.query.symbol || 'EUR/USD');
    const tf = normalizeResolutionToTimeframe(String(req.query.interval || req.query.timeframe || '1h'));
    const meta = findSymbolMeta(symbol);
    const twSymbol = getTwelveDataSymbol(meta) || symbol;
    const bars = await fetchTwelveDataBars(twSymbol, tf, meta.pricescale);
    if (!bars || bars.length === 0) {
      res.status(404).json({ error: `No data returned from TwelveData for ${twSymbol}.` });
      return;
    }
    res.json({ status: 'ok', symbol: twSymbol, timeframe: tf, values: bars });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'TwelveData time series query failed.' });
  }
});

app.get('/api/market/twelvedata/quote', async (req, res) => {
  try {
    const symbol = String(req.query.symbol || 'EUR/USD');
    const meta = findSymbolMeta(symbol);
    const twSymbol = getTwelveDataSymbol(meta) || symbol;
    const quote = await fetchTwelveDataQuote(twSymbol, meta.pricescale);
    if (!quote) {
      res.status(404).json({ error: `No quote returned from TwelveData for ${twSymbol}.` });
      return;
    }
    res.json({ status: 'ok', symbol: twSymbol, ...quote });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'TwelveData quote query failed.' });
  }
});

app.get('/api/datafeed/history', async (req, res) => {
  try {
    const symbol = String(req.query.symbol || 'NASDAQ:NVDA');
    const resolution = String(req.query.resolution || '60');
    const tf = normalizeResolutionToTimeframe(resolution);
    const from = req.query.from ? Number(req.query.from) : 0;
    const to = req.query.to ? Number(req.query.to) : Math.floor(Date.now() / 1000) + 86400;
    const before = req.query.before ? Number(req.query.before) : undefined;
    const startDate = typeof req.query.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.startDate)
      ? req.query.startDate
      : undefined;
    const endDate = typeof req.query.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.endDate)
      ? req.query.endDate
      : undefined;

    const { meta, bars, dataSource, provider, fetchedAt, earliestTime, latestTime, hasMoreHistory } =
      await getTwoMonthBars(symbol, tf, {
        beforeTime: before && Number.isFinite(before) ? before : undefined,
        startDate,
        endDate,
      });
    const filtered = before
      ? bars
      : bars.filter((b) => (!from || b.time >= from) && (!to || b.time <= to));

    if (filtered.length === 0) {
      res.json({
        s: 'no_data',
        nextTime: bars[0]?.time ?? undefined,
        hasMoreHistory: false,
      });
      return;
    }

    res.json({
      s: 'ok',
      symbol: meta.symbol,
      timeframe: tf,
      dataSource,
      provider,
      fetchedAt,
      earliestTime: earliestTime ?? filtered[0]?.time,
      latestTime: latestTime ?? filtered[filtered.length - 1]?.time,
      hasMoreHistory: Boolean(hasMoreHistory),
      t: filtered.map((b) => b.time),
      o: filtered.map((b) => b.open),
      h: filtered.map((b) => b.high),
      l: filtered.map((b) => b.low),
      c: filtered.map((b) => b.close),
      v: filtered.map((b) => b.volume),
      bars: filtered,
    });
  } catch (error) {
    res.status(500).json({
      s: 'error',
      errmsg: error instanceof Error ? error.message : 'Failed to fetch historical bars.',
    });
  }
});

app.get('/api/datafeed/compliance', async (req, res) => {
  try {
    const symbol = String(req.query.symbol || 'NASDAQ:NVDA');
    const report = await runDatafeedComplianceCheck(symbol);
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Compliance check failed' });
  }
});

// 2. Market Analysis & Indicator Overlays
app.get('/api/market/analysis', async (req, res) => {
  try {
    const symbol = String(req.query.symbol || 'NASDAQ:NVDA');
    const tf = normalizeResolutionToTimeframe(String(req.query.timeframe || '1h'));
    const analysis = await analyzeTwoMonthMarket(symbol, tf);
    res.json(analysis);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Market analysis failed' });
  }
});

app.post('/api/market/overlays', async (req, res) => {
  try {
    const { symbol, timeframe, strategy } = req.body as {
      symbol: string;
      timeframe: Timeframe;
      strategy: TradingStrategy;
    };
    const { bars } = await getTwoMonthBars(symbol || 'NASDAQ:NVDA', timeframe || '1h');
    const overlays = computeIndicatorOverlays(bars, strategy);
    res.json({ overlays });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to compute overlays' });
  }
});

app.post('/api/market/indicators', async (req, res) => {
  try {
    const { symbol, timeframe, indicators } = req.body as {
      symbol: string;
      timeframe: Timeframe;
      indicators: ChartIndicatorInstance[];
    };
    const { bars } = await getTwoMonthBars(symbol || 'NASDAQ:NVDA', timeframe || '1h');
    const studies = computeCustomIndicators(bars, Array.isArray(indicators) ? indicators : []);
    res.json({ studies });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to compute indicators' });
  }
});

app.get('/api/screener', async (req, res) => {
  try {
    const tf = normalizeResolutionToTimeframe(String(req.query.timeframe || '1h'));
    const rows = await computeMultiMarketScreener(tf);
    res.json({ timeframe: tf, rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Screener failed' });
  }
});

// 3. Session & Timezone Status
app.post('/api/sessions/status', (req, res) => {
  const { timezone, region, activeSessions } = req.body as {
    timezone?: string;
    region?: string;
    activeSessions?: ('asian' | 'london' | 'new_york')[];
  };
  const snapshot = getSessionStatusSnapshot(
    timezone || 'America/New_York',
    region || 'North America — East (New York)',
    activeSessions?.length ? activeSessions : ['london', 'new_york'],
  );
  res.json({ snapshot, presets: REGION_PRESETS });
});

// 3b. Real-Time IP Address Geolocation (uses ipwho.is; skips private/loopback IPs)
app.get('/api/location/detect', async (req, res) => {
  const isPrivateIp = (ip: string): boolean => {
    const clean = ip.replace(/^::ffff:/, '').trim();
    if (!clean || clean === '::1' || clean === '127.0.0.1' || clean === 'localhost') return true;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|169\.254\.)/.test(clean)) return true;
    return false;
  };

  try {
    const forwarded = String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      .trim();
    const cfIp = String(req.headers['cf-connecting-ip'] || '').trim();
    const realIp = String(req.headers['x-real-ip'] || '').trim();
    const remoteIp = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '').trim();
    const candidateIp = [cfIp, forwarded, realIp, remoteIp].find((ip) => ip && !isPrivateIp(ip)) || '';

    const endpoint = candidateIp
      ? `https://ipwho.is/${encodeURIComponent(candidateIp)}`
      : 'https://ipwho.is/';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const geoRes = await fetch(endpoint, { signal: controller.signal });
      const data = (await geoRes.json()) as {
        success?: boolean;
        ip?: string;
        city?: string;
        region?: string;
        country?: string;
        country_code?: string;
        timezone?: { id?: string } | string;
        latitude?: number;
        longitude?: number;
        connection?: { isp?: string; org?: string };
      };
      if (data && data.success !== false && data.ip) {
        const tz =
          typeof data.timezone === 'string'
            ? data.timezone
            : data.timezone?.id || 'UTC';
        res.json({
          location: {
            ip: data.ip,
            city: data.city || '',
            region: data.region || '',
            country: data.country || '',
            countryCode: data.country_code || '',
            timezone: tz,
            latitude: typeof data.latitude === 'number' ? data.latitude : undefined,
            longitude: typeof data.longitude === 'number' ? data.longitude : undefined,
            isp: data.connection?.isp || data.connection?.org || undefined,
            source: candidateIp ? 'server_ip' : 'server_ip',
            detectedAt: new Date().toISOString(),
          },
          usedFallback: !candidateIp,
        });
        return;
      }
    } finally {
      clearTimeout(timer);
    }

    res.status(502).json({ error: 'Unable to resolve IP location.' });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Location lookup failed.' });
  }
});

// 4. Knowledge Extraction (Any Document, Image, Book, YouTube -> Strategy)
app.post('/api/knowledge/analyze', async (req, res) => {
  let materializedUpload: MaterializedUpload | null = null;
  let activeJob: ReturnType<typeof createJobRecord<ExtractedKnowledgeOutput>> | undefined;
  let completedCleanly = false;
  try {
    const authResult = await verifyOptionalAnalyzeRequestAuth(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    const verifiedOwnerId = authResult.ownerId;
    const {
      sourceType,
      title,
      sourceRef,
      textContent,
      pdfBase64,
      fileBase64,
      fileMimeType,
      fileName,
      uploadId,
      fileSizeBytes,
      symbol: reqSymbol,
      traders: reqTraders,
      strategies: reqStrategies,
      settings: reqSettings,
      idempotencyKey,
      jobId: reqJobId,
      cloudCheckpoints,
    } = req.body as {
      sourceType: 'pdf' | 'book' | 'youtube' | 'notes';
      title?: string;
      sourceRef: string;
      textContent?: string;
      pdfBase64?: string;
      fileBase64?: string;
      fileMimeType?: string;
      fileName?: string;
      uploadId?: string;
      fileSizeBytes?: number;
      ownerId?: string;
      symbol?: string;
      traders?: TraderMethodologyProfile[];
      strategies?: TradingStrategy[];
      settings?: TradingSettings;
      idempotencyKey?: string;
      jobId?: string;
      cloudCheckpoints?: CloudCheckpointsHydrationInput;
    };
    if (!sourceType || !sourceRef) {
      res.status(400).json({ error: 'sourceType and sourceRef are required.' });
      return;
    }

    let resolvedFilePath: string | undefined;
    let resolvedSize = typeof fileSizeBytes === 'number' ? fileSizeBytes : undefined;
    let resolvedMime = fileMimeType;
    let resolvedName = fileName;

    if (uploadId) {
      try {
        materializedUpload = await materializeUploadToTempFile({
          uploadId: String(uploadId),
          ownerId: verifiedOwnerId,
        });
      } catch (err) {
        if (err instanceof UploadStoreError) {
          res.status(err.status).json({ error: err.message });
          return;
        }
        throw err;
      }
      resolvedFilePath = materializedUpload.filePath;
      resolvedSize = materializedUpload.receivedBytes;
      resolvedMime = resolvedMime || materializedUpload.mimeType;
      resolvedName = resolvedName || materializedUpload.fileName;
    }

    if (verifiedOwnerId !== 'guest') {
      activeJob = findOrCreateIdempotentJob<ExtractedKnowledgeOutput>({
        id: reqJobId,
        ownerId: verifiedOwnerId,
        idempotencyKey,
        sourceType,
        sourceRef,
        title,
        textContent,
      }).job;
      prepareJobForExecution(activeJob, `Reading ${resolvedName || title || sourceRef}…`);
    }
    if (activeJob && cloudCheckpoints) {
      hydrateJobFromCloudCheckpoints(activeJob, cloudCheckpoints);
    }

    const extracted = await analyzeKnowledgeSource({
      sourceType,
      title,
      sourceRef,
      textContent,
      pdfBase64,
      fileBase64,
      fileMimeType: resolvedMime,
      fileName: resolvedName,
      filePath: resolvedFilePath,
      fileSizeBytes: resolvedSize,
      ownerId: verifiedOwnerId,
      jobRecord: activeJob,
    });
    const previewStrat: TradingStrategy = {
      id: 'preview',
      ownerId: verifiedOwnerId,
      docId: '',
      sourceLabel: extracted.document.title,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...extracted.strategy,
    };
    const pineScript = generatePineScriptFromStrategy(previewStrat);

    const wfSymbol = reqSymbol || extracted.strategy.preferredSymbols?.[0] || 'FX_IDC:EURUSD';
    const wfTf = extracted.strategy.timeframe || '1h';
    let workflowRun: WorkflowRun | undefined;
    try {
      const { bars } = await getTwoMonthBars(wfSymbol, wfTf);
      const wfRes = await executeSequentialWorkflowPipeline({
        ownerId: verifiedOwnerId,
        idempotencyKey,
        message: `Analyze and compile ${extracted.document.title}`,
        symbol: wfSymbol,
        timeframe: wfTf,
        strategy: { ...previewStrat, pineScript },
        traders: Array.isArray(reqTraders) ? reqTraders : undefined,
        bars,
        settings: reqSettings || {
          maxTradesPerDay: 3,
          tradingFrequency: 'intraday',
          allowedMarkets: ['stocks', 'crypto', 'forex', 'futures'],
          allowedSymbols: [],
          region: 'America/New_York',
          timezone: 'America/New_York',
          activeSessions: ['london', 'new_york'],
          enforceSessionSchedule: true,
          riskPerTradePct: 1,
        },
        sourceType,
        sourceLabel: extracted.document.title,
        rawNotes: textContent,
        forceFullPipeline: true,
      });
      workflowRun = wfRes.workflowRun;
    } catch {
      // Do not fail document extraction if verification telemetry lookup errors
    }

    const fingerprintReport = compareStrategyAgainstLibrary({
      incomingStrategy: { ...previewStrat, pineScript },
      incomingTraderName: extracted.document.title,
      existingTraders: Array.isArray(reqTraders) ? reqTraders : [],
      existingStrategies: Array.isArray(reqStrategies) ? reqStrategies : [],
    });

    const finalPayload = {
      ...extracted,
      strategy: {
        ...extracted.strategy,
        pineScript,
      },
      fingerprintReport,
      workflowRun,
    };

    if (activeJob) {
      markIngestionJobCompleted(activeJob, finalPayload as unknown as ExtractedKnowledgeOutput);
    }
    completedCleanly = true;

    res.json(finalPayload);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Knowledge extraction failed.';
    if (activeJob) {
      markIngestionJobFailed(activeJob, message);
    }
    res.status(500).json({ error: message });
  } finally {
    if (materializedUpload) {
      if (completedCleanly) {
        await materializedUpload.cleanup();
      } else {
        await materializedUpload.cleanupTempFileOnly();
      }
    }
  }
});

// On-demand Document Developer: derives points, reasons, connections & writes a full structured document
app.post('/api/knowledge/develop-document', optionalClerkAuth, async (req, res) => {
  try {
    const body = (req.body || {}) as {
      sourceTitle?: string;
      sourceSummary?: string;
      concepts?: string[];
      rulesSummary?: string;
      existingAnalysis?: KnowledgeDocument['documentAnalysis'];
      strategy?: Partial<TradingStrategy>;
      instruction?: string;
    };
    const sourceTitle = String(body.sourceTitle || body.strategy?.name || 'Uploaded Document').trim();
    const documentAnalysis = await developDocumentFromKnowledgeWithGemini({
      sourceTitle,
      sourceSummary: body.sourceSummary ? String(body.sourceSummary) : undefined,
      concepts: Array.isArray(body.concepts) ? body.concepts.map(String) : undefined,
      rulesSummary: body.rulesSummary ? String(body.rulesSummary) : undefined,
      existingAnalysis: body.existingAnalysis,
      strategy: body.strategy,
      instruction: body.instruction ? String(body.instruction) : undefined,
    });
    res.json({ ok: true, documentAnalysis });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to develop document.',
    });
  }
});

// 5. Generate Strategy from Independent 2-Month Market Research
// AI Connectivity & Workflow Health Endpoint (60s success cache)
let cachedAiHealth: { expiresAt: number; payload: Record<string, unknown> } | null = null;
app.get('/api/ai/health', async (_req, res) => {
  const configured = hasConfiguredGeminiKey();
  if (!configured) {
    res.json({
      ok: false,
      configured: false,
      model: 'gemini-helium',
      fallbackModel: 'gemini-3.5-flash-lite',
      keyPool: getGeminiKeyPoolStatus(),
      error: 'GEMINI_API_KEY is not configured.',
    });
    return;
  }
  if (cachedAiHealth && Date.now() < cachedAiHealth.expiresAt) {
    res.json(cachedAiHealth.payload);
    return;
  }
  const t0 = Date.now();
  try {
    const adapter = createGeminiAgentAdapter();
    const probe = await adapter.invokeStructured({
      agentId: 'master_orchestrator',
      stage: '00',
      model: 'gemini-3.5-flash-lite',
      systemInstruction: 'Return JSON {"ok":true}',
      input: 'ping',
      schema: {
        type: 'object',
        properties: { ok: { type: 'boolean' } },
        required: ['ok'],
      },
      thinkingLevel: 'minimal',
    });
    const payload = {
      ok: true,
      configured: true,
      model: probe.model,
      latencyMs: Date.now() - t0,
      keyPool: getGeminiKeyPoolStatus(),
    };
    cachedAiHealth = { expiresAt: Date.now() + 60_000, payload };
    res.json(payload);
  } catch (err) {
    res.status(503).json({
      ok: false,
      configured: true,
      model: 'gemini-3.5-flash-lite',
      latencyMs: Date.now() - t0,
      keyPool: getGeminiKeyPoolStatus(),
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.post('/api/strategy/from-market', optionalClerkAuth, async (req, res) => {
  try {
    const { symbol, timeframe, settings } = req.body as {
      symbol: string;
      timeframe: Timeframe;
      settings: TradingSettings;
    };
    const analysis = await analyzeTwoMonthMarket(symbol || 'NASDAQ:NVDA', timeframe || '1h');
    const strategy = await generateStrategyFromMarketAnalysis({ analysis, settings });
    res.json({ strategy, analysis });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Strategy synthesis failed.';
    res.status(500).json({ error: message });
  }
});

function detectChartControlAction(
  message: string,
  fallbackSymbol: string,
  fallbackTf: Timeframe,
): ChartControlAction {
  const action: ChartControlAction = {};

  // Detect explicit chart switch or backtest/analysis requests to known symbols (including EUR/USD, Gold, BTC/USD)
  const wantsSwitch =
    /\b(switch|change|open|load|go to|show|move to|navigate|inspect|check|analyze|back\s?test|test)\b/i.test(
      message,
    );
  if (wantsSwitch) {
    const matched = matchSymbolInNaturalLanguage(message, TRADINGVIEW_SYMBOLS);
    if (matched && matched !== fallbackSymbol) {
      action.symbol = matched;
    }
  }

  // Detect timeframe shift (avoid confusing "6 months" with "6m")
  let detectedTf: Timeframe | undefined;
  if (/\b1\s*m(?:in(?:ute)?s?)?\b/i.test(message) && !/\b1\s*mo/i.test(message)) detectedTf = '1m';
  else if (/\b5\s*m(?:in(?:ute)?s?)?\b/i.test(message) && !/\b5\s*mo/i.test(message)) detectedTf = '5m';
  else if (/\b15\s*m(?:in(?:ute)?s?)?\b/i.test(message)) detectedTf = '15m';
  else if (/\b30\s*m(?:in(?:ute)?s?)?\b/i.test(message)) detectedTf = '30m';
  else if (/\b4\s*h(?:our|r)?s?\b/i.test(message) || /\bh4\b/i.test(message)) detectedTf = '4h';
  else if (/\b1\s*h(?:our|r)?s?\b/i.test(message) || /\bh1\b/i.test(message)) detectedTf = '1h';
  else if (/\b(?:daily|1\s*d(?:ay)?|d1)\b/i.test(message)) detectedTf = '1d';
  else if (/\b(?:weekly|1\s*w(?:eek)?|w1)\b/i.test(message)) detectedTf = '1w';
  else if (/\b1\s*M\b/.test(message) || /\bmonthly\s+(?:timeframe|chart|tf)\b/i.test(message)) detectedTf = '1M';

  if (detectedTf && detectedTf !== fallbackTf && wantsSwitch) {
    action.timeframe = detectedTf;
  }

  // Detect date/year jump
  const fullDates = message.match(/\b(199\d|20\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g);
  if (fullDates && fullDates.length >= 1) {
    action.startDate = fullDates[0];
    if (fullDates.length >= 2) action.endDate = fullDates[1];
    const ts = Math.floor(Date.parse(`${fullDates[0]}T00:00:00Z`) / 1000);
    if (Number.isFinite(ts) && ts > 0) action.focusTimestamp = ts;
  } else {
    const yearMatch = message.match(/\b(?:from|since|starting|go to|jump to|in)\s+(199\d|20[0-2]\d)\b/i);
    if (yearMatch) {
      action.startDate = `${yearMatch[1]}-01-01`;
      const ts = Math.floor(Date.parse(`${yearMatch[1]}-01-01T00:00:00Z`) / 1000);
      if (Number.isFinite(ts) && ts > 0) action.focusTimestamp = ts;
    }
  }

  // Detect session visibility toggle
  if (/\b(hide|remove|turn off|disable)\b[\s\S]{0,20}\bsessions?\b/i.test(message)) {
    action.showSessionMarkers = false;
  } else if (/\b(show|display|enable|turn on|mark)\b[\s\S]{0,20}\bsessions?\b/i.test(message)) {
    action.showSessionMarkers = true;
    action.highlightMode = 'sessions';
  }

  // Detect explicit replay requests
  if (/\b(replay|step through|watch.*backtest|live.*backtest)\b/i.test(message)) {
    action.startLiveReplay = true;
    action.highlightMode = 'backtest';
  }

  // Detect explicit auto-trade toggle commands
  if (/\b(stop|disable|pause|turn off)\b[\s\S]{0,20}\b(auto[\s-]?trade|autonomous|auto trading)\b/i.test(message)) {
    action.enableAutoTrade = false;
  } else if (
    /\b(auto[\s-]?trade|autonomous(?:ly)?|trade automatically|take trades? automatically|take control and trade|run auto)\b/i.test(
      message,
    )
  ) {
    action.enableAutoTrade = true;
  }

  return action;
}

function detectAutonomousTradeRequest(message: string): boolean {
  const lower = message.toLowerCase();
  if (/\b(don't|do not|never|stop|cancel|disable|turn off)\b[\s\S]{0,20}\b(trade|auto[\s-]?trade|buy|sell|execute)\b/i.test(lower)) {
    return false;
  }
  return /\b(take\s+(?:the\s+)?trades?|execute\s+(?:the\s+)?(?:trade|setup|strategy)|auto[\s-]?trade|trade\s+automatically|place\s+(?:a\s+|the\s+)?trade|open\s+(?:a\s+)?(?:long|short|buy|sell|position)|buy\s+now|sell\s+now|enter\s+(?:long|short|trade))\b/i.test(
    lower,
  );
}

function buildBaselinePriceActionStrategy(tf: Timeframe): TradingStrategy {
  return {
    id: 'baseline-price-action',
    docId: '',
    name: 'Pure Price Action Baseline (BoS & Liquidity Sweep)',
    sourceLabel: 'Built-in Price Action',
    methodology: 'Pure Price Action & Market Structure',
    timeframe: tf,
    preferredSymbols: [],
    preferredSessions: ['london', 'new_york'],
    engineType: 'price_action',
    params: {
      fastPeriod: 12,
      slowPeriod: 24,
      rsiPeriod: 14,
      rsiOverbought: 70,
      rsiOversold: 30,
      stopLossAtrMult: 1.5,
      takeProfitRr: 2.0,
      riskPerTradePct: 1.0,
    },
    entryRules: [
      'Identify swing liquidity sweep + rejection wick or displacement Break of Structure (BoS).',
    ],
    exitRules: ['Structural ATR stop-loss and 1:2 R:R take-profit target.'],
    description: 'Clean pure price action baseline used when no custom strategy document is loaded yet.',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

interface StreamAnalysisStatusEntry {
  jobId: string;
  ownerId: string;
  status: 'running' | 'completed' | 'failed' | 'interrupted';
  step: string;
  data?: Record<string, unknown>;
  error?: string;
  recoverable?: boolean;
  updatedAt: number;
}

interface KnowledgeAnalyzePayloadBody {
  sourceType: 'pdf' | 'book' | 'youtube' | 'notes';
  title?: string;
  sourceRef: string;
  textContent?: string;
  pdfBase64?: string;
  fileBase64?: string;
  fileMimeType?: string;
  fileName?: string;
  uploadId?: string;
  fileSizeBytes?: number;
  ownerId?: string;
  symbol?: string;
  traders?: TraderMethodologyProfile[];
  strategies?: TradingStrategy[];
  settings?: TradingSettings;
  idempotencyKey?: string;
  jobId?: string;
  cloudCheckpoints?: CloudCheckpointsHydrationInput;
  disableBackgroundHandoff?: boolean;
}

const STREAM_STATUS_TTL_MS = 30 * 60_000;
const streamAnalysisStatuses = new Map<string, StreamAnalysisStatusEntry>();

function pruneStreamStatuses(): void {
  const cutoff = Date.now() - STREAM_STATUS_TTL_MS;
  for (const [k, v] of streamAnalysisStatuses.entries()) {
    if (v.updatedAt < cutoff) streamAnalysisStatuses.delete(k);
  }
  while (streamAnalysisStatuses.size > 128) {
    const oldest = streamAnalysisStatuses.keys().next().value;
    if (!oldest) break;
    streamAnalysisStatuses.delete(oldest);
  }
}

function isRestartInterruptionMessage(msg?: string): boolean {
  return Boolean(msg && /interrupted by server restart/i.test(msg));
}

function resolvePublicOriginForRequest(req: express.Request): string | null {
  const candidates = [
    String(req.headers['x-stratview-public-origin'] || '').trim(),
    String(process.env.DEPLOY_PRIME_URL || '').trim(),
    String(process.env.URL || '').trim(),
  ];
  for (const candidate of candidates) {
    if (/^https?:\/\/[^/\s]+$/i.test(candidate)) {
      return candidate.replace(/\/+$/, '');
    }
    try {
      if (candidate) {
        const u = new URL(candidate);
        if (u.protocol === 'https:' || u.protocol === 'http:') {
          return u.origin;
        }
      }
    } catch {
      // ignore invalid URL
    }
  }
  return null;
}

async function executeKnowledgeAnalysisPipeline(params: {
  verifiedOwnerId: string;
  body: KnowledgeAnalyzePayloadBody;
  activeJob: ReturnType<typeof createJobRecord<ExtractedKnowledgeOutput>>;
  mode: 'stream' | 'background';
  onEvent?: (payload: Record<string, unknown>) => void;
}): Promise<Record<string, unknown>> {
  const { verifiedOwnerId, body, activeJob, mode, onEvent } = params;
  const {
    sourceType,
    title,
    sourceRef,
    textContent,
    pdfBase64,
    fileBase64,
    fileMimeType,
    fileName,
    uploadId,
    fileSizeBytes,
    symbol: reqSymbol,
    traders: reqTraders,
    strategies: reqStrategies,
    settings: reqSettings,
    idempotencyKey,
  } = body;

  const streamJobId = activeJob.id;
  let lastProgressStep =
    sourceType === 'youtube'
      ? 'Opening YouTube video link & reading metadata…'
      : `Reading ${fileName || title || 'document'}…`;
  let latestJobCheckpoint: Record<string, unknown> | undefined;
  let completedSegmentIndices: number[] = Object.keys(activeJob.checkpoints.completedSegments)
    .map(Number)
    .sort((a, b) => a - b);
  let plannedSegmentCount = activeJob.checkpoints.plannedWindows.length;
  let materializedUpload: MaterializedUpload | null = null;
  let completedCleanly = false;

  const syncStatus = async (
    patch: Partial<Pick<StreamAnalysisStatusEntry, 'status' | 'step' | 'data' | 'error' | 'recoverable'>>,
  ) => {
    if (patch.step) lastProgressStep = patch.step;
    const prev = streamAnalysisStatuses.get(streamJobId);
    const nextStatus = patch.status ?? prev?.status ?? 'running';
    const now = Date.now();
    streamAnalysisStatuses.set(streamJobId, {
      jobId: streamJobId,
      ownerId: verifiedOwnerId,
      status: nextStatus,
      step: patch.step ?? prev?.step ?? lastProgressStep,
      data: patch.data ?? prev?.data,
      error: patch.error ?? prev?.error,
      recoverable: patch.recoverable ?? prev?.recoverable,
      updatedAt: now,
    });
    await saveAnalysisJobStatus({
      jobId: streamJobId,
      ownerId: verifiedOwnerId,
      status: nextStatus,
      step: patch.step ?? prev?.step ?? lastProgressStep,
      error: patch.error ?? (nextStatus === 'completed' ? undefined : prev?.error),
      recoverable: patch.recoverable ?? false,
      interruptedByRestart: false,
      mode,
      updatedAt: now,
      heartbeatAt: now,
      hasResult: nextStatus === 'completed',
      jobCheckpoint: latestJobCheckpoint,
      completedSegmentIndices,
      plannedSegmentCount,
    });
  };

  markLocalAnalysisRunnerActive(streamJobId);
  prepareJobForExecution(activeJob, lastProgressStep);

  const heartbeatTimer = setInterval(() => {
    void syncStatus({});
    onEvent?.({
      type: 'heartbeat',
      ts: Date.now(),
      jobId: streamJobId,
      step: lastProgressStep,
    });
  }, 10_000);
  heartbeatTimer.unref?.();

  try {
    let resolvedFilePath: string | undefined;
    let resolvedSize = typeof fileSizeBytes === 'number' ? fileSizeBytes : undefined;
    let resolvedMime = fileMimeType;
    let resolvedName = fileName;

    if (uploadId) {
      const prepStep = `Preparing ${resolvedName || title || 'uploaded document'} for analysis…`;
      await syncStatus({ status: 'running', step: prepStep });
      updateIngestionJobProgress(activeJob, prepStep, 5);
      onEvent?.({ type: 'progress', step: prepStep });
      materializedUpload = await materializeUploadToTempFile({
        uploadId: String(uploadId),
        ownerId: verifiedOwnerId,
      });
      resolvedFilePath = materializedUpload.filePath;
      resolvedSize = materializedUpload.receivedBytes;
      resolvedMime = resolvedMime || materializedUpload.mimeType;
      resolvedName = resolvedName || materializedUpload.fileName;
    }

    const startStep =
      sourceType === 'youtube'
        ? 'Opening YouTube video link & reading metadata…'
        : `Reading ${resolvedName || title || 'document'}…`;
    await syncStatus({ status: 'running', step: startStep });
    updateIngestionJobProgress(activeJob, startStep, 10);
    onEvent?.({ type: 'job_started', jobId: streamJobId, mode });
    onEvent?.({ type: 'progress', step: startStep });

    if (mode === 'stream') {
      await new Promise((r) => setTimeout(r, 40));
    }

    const parseStep =
      sourceType === 'youtube'
        ? 'Watching video frames, reading chart annotations, and compiling exact rules…'
        : 'Parsing strategy rules, citations, and golden examples…';
    await syncStatus({ step: parseStep });
    updateIngestionJobProgress(activeJob, parseStep, 15);
    onEvent?.({ type: 'progress', step: parseStep });

    const extracted = await analyzeKnowledgeSource({
      sourceType,
      title,
      sourceRef,
      textContent,
      pdfBase64,
      fileBase64,
      fileMimeType: resolvedMime,
      fileName: resolvedName,
      filePath: resolvedFilePath,
      fileSizeBytes: resolvedSize,
      ownerId: verifiedOwnerId,
      jobRecord: activeJob,
      onProgress: (step) => {
        void syncStatus({ step });
        onEvent?.({ type: 'progress', step });
      },
      onJobCheckpoint: (j, seg) => {
        const serialized = serializeCloudJobCheckpoint(j) as Record<string, unknown>;
        latestJobCheckpoint = serialized;
        completedSegmentIndices = Object.keys(j.checkpoints.completedSegments)
          .map(Number)
          .sort((a, b) => a - b);
        plannedSegmentCount = j.checkpoints.plannedWindows.length;
        void syncStatus({ step: j.currentStep });
        if (seg) {
          void saveAnalysisSegmentCheckpoint(j.id, verifiedOwnerId, seg as unknown as { window: { index: number }; [key: string]: unknown });
        }
        if (verifiedOwnerId !== 'guest') {
          onEvent?.({ type: 'job_checkpoint', job: serialized });
          if (seg) {
            onEvent?.({ type: 'segment_checkpoint', jobId: j.id, segment: seg });
          }
        }
      },
    });

    const compileStep = 'Compiling Pine Script v6 indicator & chart overlays…';
    await syncStatus({ step: compileStep });
    updateIngestionJobProgress(activeJob, compileStep, 88);
    onEvent?.({ type: 'progress', step: compileStep });

    const previewStrat: TradingStrategy = {
      id: 'preview',
      ownerId: verifiedOwnerId,
      docId: '',
      sourceLabel: extracted.document.title,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...extracted.strategy,
    };
    const pineScript = generatePineScriptFromStrategy(previewStrat);

    const wfSymbol = reqSymbol || extracted.strategy.preferredSymbols?.[0] || 'FX_IDC:EURUSD';
    const wfTf = extracted.strategy.timeframe || '1h';
    let workflowRun: WorkflowRun | undefined;
    try {
      const { bars } = await getTwoMonthBars(wfSymbol, wfTf);
      const wfRes = await executeSequentialWorkflowPipeline({
        ownerId: verifiedOwnerId,
        idempotencyKey,
        message: `Verify & compile ${extracted.document.title}`,
        symbol: wfSymbol,
        timeframe: wfTf,
        strategy: { ...previewStrat, pineScript },
        traders: Array.isArray(reqTraders) ? reqTraders : undefined,
        bars,
        settings: reqSettings || {
          maxTradesPerDay: 3,
          tradingFrequency: 'intraday',
          allowedMarkets: ['stocks', 'crypto', 'forex', 'futures'],
          allowedSymbols: [],
          region: 'America/New_York',
          timezone: 'America/New_York',
          activeSessions: ['london', 'new_york'],
          enforceSessionSchedule: true,
          riskPerTradePct: 1,
        },
        sourceType,
        sourceLabel: extracted.document.title,
        rawNotes: textContent,
        forceFullPipeline: true,
        onProgress: (step) => {
          void syncStatus({ step });
          onEvent?.({ type: 'progress', step });
        },
      });
      workflowRun = wfRes.workflowRun;
    } catch {
      // Keep extracted result available even if downstream workflow step encounters transient data error
    }

    const fingerprintReport = compareStrategyAgainstLibrary({
      incomingStrategy: { ...previewStrat, pineScript },
      incomingTraderName: extracted.document.title,
      existingTraders: Array.isArray(reqTraders) ? reqTraders : [],
      existingStrategies: Array.isArray(reqStrategies) ? reqStrategies : [],
    });

    const finalPayload = {
      ...extracted,
      strategy: {
        ...extracted.strategy,
        pineScript,
      },
      fingerprintReport,
      workflowRun,
    };

    markIngestionJobCompleted(
      activeJob,
      finalPayload as unknown as ExtractedKnowledgeOutput,
      'Applying strategy directly onto chart…',
    );
    latestJobCheckpoint = serializeCloudJobCheckpoint(activeJob) as Record<string, unknown>;

    if (verifiedOwnerId !== 'guest') {
      const ep = extracted.strategy.compilerSpec?.evidence_profile;
      const isEvidenceComplete = ep ? Boolean(ep.is_complete) : true;
      if (isEvidenceComplete) {
        onEvent?.({
          type: 'evidence_cache',
          cache: {
            sourceType,
            sourceRef,
            durationSeconds: ep?.duration_seconds ?? 0,
            segmentCount: ep?.segment_count ?? 0,
            payload: finalPayload,
          },
        });
      }
    }

    await saveAnalysisJobResult(
      streamJobId,
      verifiedOwnerId,
      finalPayload as unknown as Record<string, unknown>,
      'Applying strategy directly onto chart…',
      latestJobCheckpoint,
    );
    streamAnalysisStatuses.set(streamJobId, {
      jobId: streamJobId,
      ownerId: verifiedOwnerId,
      status: 'completed',
      step: 'Applying strategy directly onto chart…',
      data: finalPayload as unknown as Record<string, unknown>,
      error: undefined,
      recoverable: false,
      updatedAt: Date.now(),
    });
    completedCleanly = true;

    onEvent?.({ type: 'progress', step: 'Applying strategy directly onto chart…' });
    onEvent?.({ type: 'result', data: finalPayload });

    return finalPayload as unknown as Record<string, unknown>;
  } catch (error) {
    const errMessage = error instanceof Error ? error.message : 'Knowledge extraction failed.';
    const recoverable = isRestartInterruptionMessage(errMessage);
    markIngestionJobFailed(activeJob, errMessage, { interruptedByRestart: recoverable });
    await syncStatus({
      status: recoverable ? 'interrupted' : 'failed',
      error: errMessage,
      recoverable,
    });
    onEvent?.({ type: 'error', error: errMessage });
    throw error;
  } finally {
    clearInterval(heartbeatTimer);
    markLocalAnalysisRunnerIdle(streamJobId);
    if (materializedUpload) {
      if (completedCleanly) {
        await materializedUpload.cleanup();
      } else {
        // Keep remote upload chunks intact (auto-expiring via TTL) so automatic resumption can reuse uploadId
        await materializedUpload.cleanupTempFileOnly();
      }
    }
  }
}

/**
 * Executed by netlify/functions/analyze-background.ts (15-minute execution ceiling).
 * Verifies the one-time execution token stored in Netlify Blobs, claims the job idempotently,
 * and runs the full extraction + compilation pipeline while writing progress & final result to shared storage.
 */
export async function runBackgroundKnowledgeAnalysisJob(
  jobId: string,
  executionToken: string,
): Promise<{ ok: boolean; status: string; error?: string }> {
  const claimed = await claimBackgroundAnalysisRequest(jobId, executionToken);
  if (!claimed) {
    return { ok: false, status: 'rejected_or_already_claimed' };
  }
  const existingStatus = await getAnalysisJobStatus(claimed.jobId, claimed.ownerId);
  if (existingStatus?.status === 'completed') {
    await deleteBackgroundAnalysisRequest(claimed.jobId);
    return { ok: true, status: 'already_completed' };
  }

  const body = claimed.payload as unknown as KnowledgeAnalyzePayloadBody;
  const activeJob = findOrCreateIdempotentJob<ExtractedKnowledgeOutput>({
    id: claimed.jobId,
    ownerId: claimed.ownerId,
    idempotencyKey: body.idempotencyKey,
    sourceType: body.sourceType,
    sourceRef: body.sourceRef,
    title: body.title,
    textContent: body.textContent,
  }).job;
  if (body.cloudCheckpoints) {
    hydrateJobFromCloudCheckpoints(activeJob, body.cloudCheckpoints);
  }

  try {
    await executeKnowledgeAnalysisPipeline({
      verifiedOwnerId: claimed.ownerId,
      body,
      activeJob,
      mode: 'background',
    });
    await deleteBackgroundAnalysisRequest(claimed.jobId);
    return { ok: true, status: 'completed' };
  } catch (err) {
    // Do not rethrow to Netlify background runtime (prevents blind 3x retries on user/content errors)
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 'failed', error: msg };
  }
}

// 4a. Poll status/result of an in-flight, background, or recently finished /api/knowledge/analyze/stream job
// Works seamlessly across serverless containers (Netlify Blobs), server restarts, and dropped proxy connections.
app.get('/api/knowledge/analyze/stream-status/:jobId', async (req, res) => {
  pruneStreamStatuses();
  const authResult = await verifyOptionalAnalyzeRequestAuth(req);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.error });
    return;
  }
  const jobId = String(req.params.jobId || '').trim();
  const wantSegmentsRaw = String(req.query.knownSegments || '').trim();
  const knownSegSet = new Set(
    wantSegmentsRaw
      ? wantSegmentsRaw
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n))
      : [],
  );
  const includeSegments = req.query.includeSegments === '1' || req.query.includeSegments === 'true';

  const shared = await getAnalysisJobStatus(jobId, authResult.ownerId);
  if (shared) {
    if (shared.status === 'completed') {
      const memData = streamAnalysisStatuses.get(jobId)?.data;
      const storedData = memData ?? (await getAnalysisJobResult(jobId, authResult.ownerId));
      const diskJob = storedData ? null : getIngestionJob<ExtractedKnowledgeOutput>(jobId, authResult.ownerId);
      const finalData = storedData ?? (diskJob?.result as Record<string, unknown> | undefined);
      res.json({
        jobId: shared.jobId,
        status: 'completed',
        step: shared.step,
        data: finalData,
        jobCheckpoint: shared.jobCheckpoint,
      });
      return;
    }

    if (shared.status === 'interrupted' || isRestartInterruptionMessage(shared.error)) {
      res.json({
        jobId: shared.jobId,
        status: 'interrupted',
        recoverable: true,
        step: shared.step || 'Analysis paused during server restart — ready to resume automatically.',
        error: shared.error,
        jobCheckpoint: shared.jobCheckpoint,
        completedSegmentIndices: shared.completedSegmentIndices,
        plannedSegmentCount: shared.plannedSegmentCount,
      });
      return;
    }

    let newSegments: Array<{ window: { index: number }; [key: string]: unknown }> | undefined;
    if (includeSegments && Array.isArray(shared.completedSegmentIndices) && shared.completedSegmentIndices.length > 0) {
      const missingIndices = shared.completedSegmentIndices.filter((idx) => !knownSegSet.has(idx));
      if (missingIndices.length > 0) {
        newSegments = await loadAnalysisSegmentCheckpoints(jobId, authResult.ownerId, missingIndices.slice(0, 6));
      }
    }

    res.json({
      jobId: shared.jobId,
      status: shared.status,
      step: shared.step,
      mode: shared.mode,
      error: shared.status === 'failed' ? shared.error : undefined,
      recoverable: shared.recoverable,
      jobCheckpoint: shared.jobCheckpoint,
      completedSegmentIndices: shared.completedSegmentIndices,
      plannedSegmentCount: shared.plannedSegmentCount,
      newSegments,
    });
    return;
  }

  // Fallback to disk-persisted ingestion job store for owner-scoped recovery
  const job = getIngestionJob<ExtractedKnowledgeOutput>(jobId, authResult.ownerId);
  if (!job) {
    res.status(404).json({ error: 'Analysis job not found or expired.' });
    return;
  }

  const activelyRunning = isJobExecutionLocked(job.id) || isLocalAnalysisRunnerActive(job.id);
  const wasInterrupted =
    Boolean(job.interruptedByRestart) ||
    isRestartInterruptionMessage(job.error) ||
    (job.status === 'partial' && !activelyRunning) ||
    (!activelyRunning &&
      ['queued', 'probing', 'segmenting', 'analyzing_segments', 'consolidating', 'sanitizing'].includes(job.status));

  if (job.status === 'completed') {
    const storedData =
      (job.result as Record<string, unknown> | undefined) ??
      (await getAnalysisJobResult(job.id, authResult.ownerId)) ??
      undefined;
    res.json({
      jobId: job.id,
      status: 'completed',
      step: job.currentStep,
      data: storedData,
      jobCheckpoint: serializeCloudJobCheckpoint(job),
      job: serializeJobSummary(job),
    });
    return;
  }

  if (wasInterrupted) {
    res.json({
      jobId: job.id,
      status: 'interrupted',
      recoverable: true,
      step: job.currentStep || 'Analysis paused during server restart — ready to resume automatically.',
      error: job.error,
      jobCheckpoint: serializeCloudJobCheckpoint(job),
      job: serializeJobSummary(job),
    });
    return;
  }

  res.json({
    jobId: job.id,
    status: job.status === 'failed' || job.status === 'cancelled' ? 'failed' : 'running',
    step: job.currentStep,
    error: job.error,
    jobCheckpoint: serializeCloudJobCheckpoint(job),
    job: serializeJobSummary(job),
  });
});

// 4b. Streaming Knowledge Extraction (hands off to 15-minute Netlify Background Function on serverless,
// or streams NDJSON progress + heartbeats + durable checkpoints directly on dedicated Node servers)
app.post('/api/knowledge/analyze/stream', async (req, res) => {
  pruneStreamStatuses();
  const authResult = await verifyOptionalAnalyzeRequestAuth(req);
  if (!authResult.ok) {
    res.status(authResult.status).json({ error: authResult.error });
    return;
  }
  const verifiedOwnerId = authResult.ownerId;

  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let streamClosed = false;
  req.on('close', () => {
    streamClosed = true;
  });

  const sendEvent = (payload: Record<string, unknown>) => {
    if (!streamClosed && !res.writableEnded && !res.destroyed) {
      try {
        res.write(`${JSON.stringify(payload)}\n`);
      } catch {
        streamClosed = true;
      }
    }
  };

  try {
    const body = (req.body || {}) as KnowledgeAnalyzePayloadBody;
    const {
      sourceType,
      title,
      sourceRef,
      textContent,
      idempotencyKey,
      jobId: reqJobId,
      cloudCheckpoints,
      disableBackgroundHandoff,
    } = body;

    if (!sourceType || !sourceRef) {
      sendEvent({ type: 'error', error: 'sourceType and sourceRef are required.' });
      res.end();
      return;
    }

    const activeJob = findOrCreateIdempotentJob<ExtractedKnowledgeOutput>({
      id: reqJobId,
      ownerId: verifiedOwnerId,
      idempotencyKey,
      sourceType,
      sourceRef,
      title,
      textContent,
    }).job;
    prepareJobForExecution(activeJob);
    if (cloudCheckpoints) {
      hydrateJobFromCloudCheckpoints(activeJob, cloudCheckpoints);
    }

    // On Netlify serverless functions, hand off immediately to the 15-minute Background Function
    // so long documents, PDFs, DOCX files, and videos NEVER hit standard 30s-60s function timeouts.
    if (isNetlifyServerlessRuntime() && !disableBackgroundHandoff) {
      const publicOrigin = resolvePublicOriginForRequest(req);
      if (publicOrigin) {
        try {
          const initialStep =
            sourceType === 'youtube'
              ? 'Starting durable background video analysis…'
              : `Starting durable background analysis for ${body.fileName || title || 'document'}…`;
          const { executionToken } = await saveBackgroundAnalysisRequest(
            activeJob.id,
            verifiedOwnerId,
            body as unknown as Record<string, unknown>,
          );
          await saveAnalysisJobStatus({
            jobId: activeJob.id,
            ownerId: verifiedOwnerId,
            status: 'running',
            step: initialStep,
            mode: 'background',
            updatedAt: Date.now(),
            heartbeatAt: Date.now(),
          });

          const bgUrl = `${publicOrigin}/.netlify/functions/analyze-background`;
          const bgRes = await fetch(bgUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jobId: activeJob.id, executionToken }),
            signal: AbortSignal.timeout(8_000),
          });
          if (bgRes.status === 202 || bgRes.ok) {
            sendEvent({ type: 'job_started', jobId: activeJob.id, mode: 'background' });
            sendEvent({ type: 'progress', step: initialStep });
            sendEvent({ type: 'handoff_poll', jobId: activeJob.id });
            res.end();
            return;
          }
          console.warn(
            `[analyze/stream] Background function returned HTTP ${bgRes.status}; falling back to inline stream.`,
          );
          await deleteBackgroundAnalysisRequest(activeJob.id);
        } catch (bgErr) {
          console.warn(
            '[analyze/stream] Background function handoff unavailable; falling back to inline stream:',
            bgErr instanceof Error ? bgErr.message : bgErr,
          );
          await deleteBackgroundAnalysisRequest(activeJob.id);
        }
      }
    }

    await executeKnowledgeAnalysisPipeline({
      verifiedOwnerId,
      body,
      activeJob,
      mode: 'stream',
      onEvent: sendEvent,
    });
  } catch (error) {
    // Error event was already emitted by executeKnowledgeAnalysisPipeline if it failed inside;
    // emit fallback error only if something failed before pipeline invocation.
    if (!streamClosed && !res.writableEnded && !res.destroyed) {
      const errMessage = error instanceof Error ? error.message : 'Knowledge extraction failed.';
      sendEvent({ type: 'error', error: errMessage });
    }
  } finally {
    if (!res.writableEnded && !res.destroyed) {
      res.end();
    }
  }
});

// 6. Multi-Agent AI Copilot Chat & Direct Backtest / Trade Execution
async function processChatRequest(
  body: {
    ownerId?: string;
    idempotencyKey?: string;
    message: string;
    history: Array<{ role: 'user' | 'assistant'; content: string; strategyId?: string; strategyName?: string }>;
    symbol: string;
    timeframe: Timeframe;
    activeStrategy: TradingStrategy | null;
    strategies?: TradingStrategy[];
    traders?: TraderMethodologyProfile[];
    knowledgeDocs?: KnowledgeDocument[];
    settings: TradingSettings;
    tradesTodayCount: number;
    openTradesCount: number;
    behaviorReport?: TraderBehaviorReport;
    latestBacktest?: BacktestResult | null;
    backtestHistory?: BacktestResult[];
    traderProfile?: Partial<TraderProfile> | null;
    revisionFromStage?: AgentStageNumber;
    previousWorkflowRun?: WorkflowRun;
    forceFullPipeline?: boolean;
  },
  onProgress?: (step: string) => void,
) {
  const {
    ownerId,
    idempotencyKey,
    message,
    history,
    symbol,
    timeframe,
    activeStrategy,
    strategies,
    traders,
    knowledgeDocs,
    settings,
    tradesTodayCount,
    openTradesCount,
    behaviorReport,
    latestBacktest,
    backtestHistory,
    traderProfile,
    revisionFromStage,
    previousWorkflowRun,
    forceFullPipeline,
  } = body;

  const resolvedSettings: TradingSettings = {
    ...DEFAULT_TRADING_SETTINGS,
    ...(settings || {}),
  };

  const requestedAction = detectChartControlAction(message, symbol || 'FX_IDC:EURUSD', timeframe || '1h');
  const btPlan = interpretNaturalLanguageBacktestRequest(message, {
    activeStrategy: activeStrategy || null,
    strategies: Array.isArray(strategies) ? strategies : undefined,
    fallbackSymbol: requestedAction.symbol || symbol || 'FX_IDC:EURUSD',
    fallbackTimeframe: requestedAction.timeframe || timeframe || '1h',
    catalogSymbols: TRADINGVIEW_SYMBOLS,
    history: Array.isArray(history) ? history : undefined,
  });

  if (btPlan.symbolExplicit && btPlan.symbol !== symbol) {
    requestedAction.symbol = btPlan.symbol;
  }
  if (btPlan.timeframeExplicit && btPlan.timeframe !== timeframe) {
    requestedAction.timeframe = btPlan.timeframe;
  }
  if (btPlan.startDate && !requestedAction.startDate) {
    requestedAction.startDate = btPlan.startDate;
  }
  if (btPlan.endDate && !requestedAction.endDate) {
    requestedAction.endDate = btPlan.endDate;
  }

  const tf = (btPlan.shouldRun ? btPlan.timeframe : requestedAction.timeframe) || timeframe || '1h';
  const targetSymbol = (btPlan.shouldRun ? btPlan.symbol : requestedAction.symbol) || symbol || 'FX_IDC:EURUSD';

  const sessionStatus = getSessionStatusSnapshot(
    resolvedSettings.timezone,
    resolvedSettings.region,
    resolvedSettings.activeSessions,
  );

  // When a user requests an autonomous backtest without an active/unambiguous strategy,
  // ask for clarification cleanly instead of silently swapping in a synthetic baseline.
  if (btPlan.shouldRun && btPlan.needsClarification) {
    const clarificationText = sanitizeAiPlainText(
      btPlan.clarificationPrompt ||
        `No active strategy is selected to backtest on ${targetSymbol}. Please activate a strategy from your Knowledge Library or specify which saved strategy you want me to test.`,
    );
    return {
      reply: clarificationText,
      intentTier: 'SIMPLE_CONVERSATIONAL' as const,
      agentTrace: [
        {
          agent: 'orchestrator' as const,
          agentLabel: 'Autonomous Backtest Orchestrator',
          status: 'blocked' as const,
          finding: clarificationText,
        },
      ],
      chartAction: requestedAction.symbol || requestedAction.timeframe ? requestedAction : undefined,
      marketAnalysis: undefined,
      sessionStatus,
      backtestResult: null,
      needsClarification: true,
    };
  }

  const resolvedStrategyForTurn = btPlan.targetStrategy || activeStrategy || null;

  const intent = classifyRequestIntent({
    message,
    hasActiveStrategy: Boolean(resolvedStrategyForTurn),
    revisionFromStage,
    forceFullPipeline,
  });

  const autoTradeReq = detectAutonomousTradeRequest(message);
  const deepDiveReq =
    !btPlan.shouldRun &&
    /\b(deep[\s-]?dive|deep\s+analysis|full\s+(?:chart\s+|market\s+)?breakdown|comprehensive\s+(?:chart\s+|market\s+|strategy\s+)?analysis|analyze\s+deeply)\b/i.test(
      message,
    );

  // Detect optional trailing stop preference from chat prompt
  const trailingStopForRun = /\b(no\s+trail|without\s+trail|disable\s+trail)\b/i.test(message)
    ? { enabled: false, mode: 'off' as const, triggerRr: 1.0 }
    : /\b(atr\s+trail|trailing\s+atr)\b/i.test(message)
      ? { enabled: true, mode: 'atr_trail' as const, triggerRr: 1.0, lockRr: 0.1, trailAtrMult: 1.25 }
      : /\b(break[\s-]?even|be\s+trail|move\s+to\s+be)\b/i.test(message)
        ? { enabled: true, mode: 'breakeven_rr' as const, triggerRr: 1.0, lockRr: 0.08 }
        : inferStrategyTrailingStopConfig(resolvedStrategyForTurn);

  if (deepDiveReq) {
    onProgress?.(`Running multi-timeframe & strategy-rule Deep Dive on ${targetSymbol} (${tf.toUpperCase()})...`);
    const fetchedLtf = await getTwoMonthBars(targetSymbol, tf);
    const hierarchy = resolveTraderTimeframeHierarchy(resolvedStrategyForTurn, tf);
    let htfBars: OHLCVBar[] | undefined;
    if (hierarchy.isMultiTimeframe && hierarchy.biasTimeframe !== tf) {
      try {
        const fetchedHtf = await getTwoMonthBars(targetSymbol, hierarchy.biasTimeframe);
        if (fetchedHtf.bars.length >= 16) htfBars = fetchedHtf.bars;
      } catch {
        // causal resampling fallback handled inside engine
      }
    }
    const symMeta = findSymbolMeta(targetSymbol);
    const ffData = await getForexFactoryEventsForQuery({
      symbol: targetSymbol,
      tryLiveSync: true,
    });
    const deepDiveReport = runComprehensiveDeepDive({
      bars: fetchedLtf.bars,
      htfBars,
      strategy: resolvedStrategyForTurn,
      symbol: targetSymbol,
      timeframe: tf,
      accountCapital: Math.max(10, Number(traderProfile?.fictionalCapital || 10000)),
      riskPct: Number(resolvedSettings.riskPerTradePct || 1.0),
      pricescale: symMeta.pricescale,
      trailingStop: trailingStopForRun,
      newsEvents: ffData.events,
    });
    requestedAction.symbol = targetSymbol;
    if (tf !== timeframe) requestedAction.timeframe = tf;
    requestedAction.highlightMode = 'structure';
    requestedAction.deepDiveReport = deepDiveReport;
    requestedAction.trailingStop = trailingStopForRun;

    const marketAnalysisSnapshot = await analyzeTwoMonthMarket(targetSymbol, tf);
    return {
      reply: sanitizeAiPlainText(deepDiveReport.plainTextSummary),
      intentTier: 'SIMPLE_CONVERSATIONAL' as const,
      agentTrace: [
        {
          agent: 'analytical_market' as const,
          agentLabel: 'AI Deep Dive Analyst',
          status: 'completed' as const,
          finding: `HTF ${deepDiveReport.htfTimeframe.toUpperCase()}=${deepDiveReport.htfBias.toUpperCase()}, LTF ${tf.toUpperCase()}=${deepDiveReport.executionBias.toUpperCase()}, Confluence ${deepDiveReport.confluenceScore}/100, ${deepDiveReport.activeZones.length} active zone(s), ${deepDiveReport.liquidityPools.length} liquidity pool(s).`,
          confidence: 'high' as const,
          deterministicVerified: true,
        },
      ],
      chartAction: requestedAction,
      marketAnalysis: marketAnalysisSnapshot,
      sessionStatus,
      backtestResult: null,
      deepDiveReport,
    };
  }

  onProgress?.(
    intent.tier === 'SIMPLE_CONVERSATIONAL' && !btPlan.shouldRun && !autoTradeReq
      ? `Checking ${targetSymbol} context...`
      : `Analyzing ${targetSymbol} (${tf.toUpperCase()}) market structure and session status...`,
  );
  const marketAnalysis = await analyzeTwoMonthMarket(targetSymbol, tf);

  let executedBacktest: BacktestResult | null = null;
  let pipelineBars: OHLCVBar[] = [];
  let autonomousSignal:
    | {
        side: 'LONG' | 'SHORT';
        entryPrice: number;
        stopLoss: number;
        takeProfit: number;
        reason: string;
        riskReward: number;
      }
    | null = null;

  if (btPlan.shouldRun && btPlan.targetStrategy) {
    const stratToRun = btPlan.targetStrategy;
    const btStart = btPlan.startDate || requestedAction.startDate;
    const btEnd = btPlan.endDate || requestedAction.endDate;
    const unifiedCfg = resolveUnifiedBacktestConfig({
      strategy: stratToRun,
      traderProfile: traderProfile ?? null,
      settings: resolvedSettings,
      overrides: {
        initialCapital: btPlan.capitalOverride,
        riskPerTradePct: btPlan.riskOverridePct,
        enforceSessionSchedule: btPlan.enforceSessionOverride,
        startDate: btStart,
        endDate: btEnd,
        sourceKind: btPlan.capitalOverride
          ? 'manual_override'
          : traderProfile?.fictionalCapital
            ? 'user_profile'
            : 'default',
      },
    });
    onProgress?.(
      `Validating ${stratToRun.name} and loading ${targetSymbol} (${btPlan.timeframe.toUpperCase()}${unifiedCfg.startDate ? ` from ${unifiedCfg.startDate}` : ''}) history...`,
    );
    const fetchedBars = await getTwoMonthBars(targetSymbol, btPlan.timeframe, {
      startDate: unifiedCfg.startDate,
      endDate: unifiedCfg.endDate,
    });
    const btResult = await runStrategyBacktest({
      strategy: stratToRun,
      symbol: targetSymbol,
      timeframe: btPlan.timeframe,
      initialCapital: unifiedCfg.initialCapital,
      riskPerTradePct: unifiedCfg.riskPerTradePct,
      timezone: unifiedCfg.timezone,
      activeSessions: unifiedCfg.activeSessions,
      enforceSessionSchedule: unifiedCfg.enforceSessionSchedule,
      maxTradesPerDay: unifiedCfg.maxTradesPerDay,
      startDate: unifiedCfg.startDate,
      endDate: unifiedCfg.endDate,
      executionAssumptions: unifiedCfg.assumptions,
      configSourceOfTruth: unifiedCfg.snapshot.sourceOfTruth,
      barsOverride: fetchedBars.bars,
      useAiAgentMode: true,
      trailingStop: trailingStopForRun,
    });
    pipelineBars = fetchedBars.bars;
    executedBacktest = btResult;
    if (btResult.status === 'COMPLETED') {
      requestedAction.symbol = targetSymbol;
      if (btPlan.timeframe !== timeframe) {
        requestedAction.timeframe = btPlan.timeframe;
      }
      requestedAction.highlightMode = 'backtest';
      const optedOutReplay =
        /\b(no\s+replay|without\s+replay|skip\s+replay|instant\s+only|stats\s+only|summary\s+only|no\s+bar\s+replay)\b/i.test(
          message,
        );
      requestedAction.startLiveReplay = !optedOutReplay;
      requestedAction.trailingStop = trailingStopForRun;
      requestedAction.initialCapital = unifiedCfg.initialCapital;
      if (unifiedCfg.startDate) requestedAction.startDate = unifiedCfg.startDate;
      if (unifiedCfg.endDate) requestedAction.endDate = unifiedCfg.endDate;
      if (btResult.trades.length > 0 && !requestedAction.focusTimestamp) {
        requestedAction.focusTimestamp = btResult.trades[btResult.trades.length - 1].entryTime;
      }
    } else {
      requestedAction.startLiveReplay = false;
    }
    onProgress?.(
      btResult.status === 'BLOCKED'
        ? `Backtest blocked: ${btResult.verdictReason}`
        : btResult.status === 'INSUFFICIENT_DATA'
          ? `Insufficient historical bars on ${targetSymbol} (${btPlan.timeframe.toUpperCase()}) for this backtest window.`
          : executedBacktest.trades.length > 0
            ? `Backtest complete (${executedBacktest.totalTrades} trades, ${executedBacktest.winRate}% win rate, $${unifiedCfg.initialCapital.toLocaleString()} capital). Preparing analysis...`
            : `Backtest evaluated ${executedBacktest.barsEvaluated} bars (0 setups triggered). Generating diagnostic summary...`,
    );
  } else if (
    autoTradeReq ||
    intent.tier === 'FULL_STRATEGY_PIPELINE' ||
    intent.tier === 'TARGETED_REVISION'
  ) {
    try {
      const { bars } = await getTwoMonthBars(targetSymbol, tf);
      pipelineBars = bars;
      if (autoTradeReq) {
        onProgress?.(`Evaluating live ${activeStrategy?.name || 'Price Action'} setup on ${targetSymbol}...`);
        const evalStrat = activeStrategy || buildBaselinePriceActionStrategy(tf);
        const symMetaForAuto = findSymbolMeta(targetSymbol);
        const dec = Math.max(0, Math.min(6, Math.round(Math.log10(Math.max(1, symMetaForAuto.pricescale)))));
        const hierarchyAuto = resolveTraderTimeframeHierarchy(evalStrat, tf);
        let htfBarsAuto: OHLCVBar[] | undefined;
        if (hierarchyAuto.isMultiTimeframe && hierarchyAuto.biasTimeframe !== tf) {
          try {
            const hRes = await getTwoMonthBars(targetSymbol, hierarchyAuto.biasTimeframe);
            if (hRes.bars.length >= 16) htfBarsAuto = hRes.bars;
          } catch {
            // fallback to causal resampling
          }
        }
        const ffAutoData = await getForexFactoryEventsForQuery({
          symbol: targetSymbol,
          tryLiveSync: true,
        });
        for (let offset = 0; offset < 3 && bars.length - offset >= 35; offset++) {
          const sliceEnd = bars.length - offset;
          const aiEval = evaluateAiAgentSignalOnBars({
            visibleBars: bars.slice(0, sliceEnd),
            htfBars: htfBarsAuto,
            strategy: evalStrat,
            symbol: targetSymbol,
            timeframe: tf,
            accountCapital: Math.max(10, Number(traderProfile?.fictionalCapital || 10000)),
            riskPct: Number(resolvedSettings.riskPerTradePct || 1.0),
            decimals: dec,
            newsEvents: ffAutoData.events,
          });
          if (aiEval.signal) {
            autonomousSignal = {
              side: aiEval.signal.side,
              entryPrice: marketAnalysis.currentPrice || aiEval.signal.entryPrice,
              stopLoss: aiEval.signal.stopLoss,
              takeProfit: aiEval.signal.takeProfit,
              reason: aiEval.signal.reason,
              riskReward: aiEval.signal.riskReward,
            };
            break;
          }
        }
        // On a normal live market, if price hasn't touched the fresh Supply/Demand zone on the exact latest bar yet,
        // place a Top-Down Pending Limit Order at the nearest fresh unmitigated zone edge!
        if (!autonomousSignal && bars.length >= 35) {
          const pendingLive = detectPendingLimitSetupsOnBars({
            bars,
            mtfBarsByTf: htfBarsAuto ? { [hierarchyAuto.biasTimeframe]: htfBarsAuto } : undefined,
            strategy: evalStrat,
            symbol: targetSymbol,
            timeframe: tf,
            accountCapital: Math.max(10, Number(traderProfile?.fictionalCapital || 10000)),
            riskPct: Number(resolvedSettings.riskPerTradePct || 1.0),
            decimals: dec,
            newsEvents: ffAutoData.events,
          });
          if (pendingLive) {
            autonomousSignal = {
              side: pendingLive.side,
              entryPrice: pendingLive.entryPrice,
              stopLoss: pendingLive.stopLoss,
              takeProfit: pendingLive.takeProfit,
              reason: `[PENDING ${pendingLive.side === 'LONG' ? 'BUY LIMIT' : 'SELL LIMIT'}] ${pendingLive.reason}`,
              riskReward: pendingLive.riskReward,
            };
          }
        }
      }
    } catch {
      // fallback cleanly to orchestrator evaluation
    }
  }

  const safeBehaviorReport: TraderBehaviorReport = behaviorReport || {
    retentionEnabled: true,
    totalAnalyzedTrades: 0,
    detectedStyle: `${traderProfile?.traderType || resolvedSettings.tradingFrequency} Trader`,
    trendAlignmentRatePct: 100,
    avgPlannedRr: traderProfile?.targetRr || 2.0,
    prematureExitRatePct: 0,
    overtradingDaysCount: 0,
    sessionWinRates: {
      asian: { trades: 0, winRate: 0, pnl: 0 },
      london: { trades: 0, winRate: 0, pnl: 0 },
      new_york: { trades: 0, winRate: 0, pnl: 0 },
      off_hours: { trades: 0, winRate: 0, pnl: 0 },
    },
    observations: [],
    recommendedAdjustments: [],
  };

  const ownerPaperSessions = listPaperTradingSessions(ownerId || 'guest').map((s) => ({
    sessionId: s.id,
    strategyId: s.strategyId,
    strategyName: s.strategyName,
    symbol: s.symbol,
    timeframe: s.timeframe,
    status: s.status,
    realizedPnl: s.realizedPnl,
    tradesExecuted: s.tradesExecuted,
  }));

  const result = await runOrchestratedChatTurn({
    ownerId,
    idempotencyKey,
    message: message.trim(),
    history: history || [],
    symbol: targetSymbol,
    timeframe: tf,
    marketAnalysis,
    bars: pipelineBars,
    activeStrategy: resolvedStrategyForTurn,
    strategies: Array.isArray(strategies) ? strategies : undefined,
    traders: Array.isArray(traders) ? traders : undefined,
    knowledgeDocs: Array.isArray(knowledgeDocs) ? knowledgeDocs : undefined,
    settings: resolvedSettings,
    sessionStatus,
    tradesTodayCount: Number(tradesTodayCount || 0),
    openTradesCount: Number(openTradesCount || 0),
    behaviorReport: safeBehaviorReport,
    latestBacktest: latestBacktest ?? null,
    backtestHistory: Array.isArray(backtestHistory) ? backtestHistory : undefined,
    activePaperSessions: ownerPaperSessions,
    executedBacktest,
    traderProfile: traderProfile ?? null,
    autonomousRequested: autoTradeReq && !btPlan.shouldRun,
    autonomousSignal,
    revisionFromStage,
    previousWorkflowRun,
    forceFullPipeline,
    onProgress: (step) => onProgress?.(step),
  });

  const workspacePlan = planWorkspaceToolCommands({
    message: message.trim(),
    currentSymbol: symbol || 'FX_IDC:EURUSD',
    currentTimeframe: timeframe || '1h',
    latestBarTime: pipelineBars.length > 0 ? pipelineBars[pipelineBars.length - 1].time : undefined,
    activeStrategy: resolvedStrategyForTurn,
    catalogSymbols: TRADINGVIEW_SYMBOLS,
  });

  const mergedChartAction: ChartControlAction | undefined = (() => {
    const merged: ChartControlAction = {
      ...(result.chartAction || {}),
      ...requestedAction,
    };
    if (!merged.symbol && result.chartAction?.symbol) merged.symbol = result.chartAction.symbol;
    if (!merged.timeframe && result.chartAction?.timeframe) merged.timeframe = result.chartAction.timeframe;
    if (!merged.focusTimestamp && result.chartAction?.focusTimestamp) {
      merged.focusTimestamp = result.chartAction.focusTimestamp;
    }
    if (workspacePlan.commands.length > 0) {
      merged.workspaceCommands = workspacePlan.commands;
    }
    if (workspacePlan.requestVisualVerification) {
      merged.requestVisualVerification = true;
    }
    return Object.keys(merged).length > 0 ? merged : undefined;
  })();

  return {
    ...result,
    reply: sanitizeAiPlainText(result.reply),
    chartAction: mergedChartAction,
    marketAnalysis,
    sessionStatus,
    backtestResult: executedBacktest || result.backtestResult || null,
  };
}

app.post('/api/ai/chat', optionalClerkAuth, async (req, res) => {
  try {
    if (!req.body?.message || !String(req.body.message).trim()) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }
    const payload = await processChatRequest(req.body);
    res.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI strategist chat failed.';
    res.status(500).json({ error: message });
  }
});

// Phase P2: Intent & Cognitive Routing Inspector (Section 4)
app.post('/api/ai/intent/route', optionalClerkAuth, (req, res) => {
  try {
    const body = (req.body || {}) as {
      message?: string;
      activeStrategy?: TradingStrategy | null;
      strategies?: TradingStrategy[];
      traders?: TraderMethodologyProfile[];
      symbol?: string;
      timeframe?: Timeframe;
      hasSourcePayload?: boolean;
      revisionFromStage?: AgentStageNumber;
      forceFullPipeline?: boolean;
    };
    if (!body.message || !String(body.message).trim()) {
      res.status(400).json({ error: 'message is required.' });
      return;
    }
    const plan = routeCognitiveIntent({
      message: String(body.message),
      activeStrategy: body.activeStrategy || null,
      strategies: Array.isArray(body.strategies) ? body.strategies : [],
      traders: Array.isArray(body.traders) ? body.traders : [],
      currentSymbol: body.symbol,
      currentTimeframe: body.timeframe,
      hasSourcePayload: Boolean(body.hasSourcePayload),
      revisionFromStage: body.revisionFromStage,
      forceFullPipeline: Boolean(body.forceFullPipeline),
      catalogSymbols: TRADINGVIEW_SYMBOLS,
    });
    res.json({ plan });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Intent routing failed.' });
  }
});

// Phase P2: Strategy Fingerprinting & Methodology Recognition (Section 10)
app.post('/api/strategies/fingerprint', optionalClerkAuth, (req, res) => {
  try {
    const body = (req.body || {}) as {
      incomingStrategy?: Partial<TradingStrategy>;
      incomingTraderName?: string;
      incomingTraderId?: string;
      existingTraders?: TraderMethodologyProfile[];
      existingStrategies?: TradingStrategy[];
    };
    if (!body.incomingStrategy) {
      res.status(400).json({ error: 'incomingStrategy is required.' });
      return;
    }
    const fingerprint = computeStrategyOperationalFingerprint(body.incomingStrategy);
    const report = compareStrategyAgainstLibrary({
      incomingStrategy: body.incomingStrategy,
      incomingTraderName: body.incomingTraderName,
      incomingTraderId: body.incomingTraderId,
      existingTraders: Array.isArray(body.existingTraders) ? body.existingTraders : [],
      existingStrategies: Array.isArray(body.existingStrategies) ? body.existingStrategies : [],
    });
    res.json({ fingerprint, report });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Strategy fingerprinting failed.' });
  }
});

// Phase P2: Isolated Multi-Category Cognitive Memory Retrieval (Section 9)
app.post('/api/memory/retrieve', optionalClerkAuth, (req, res) => {
  try {
    const body = (req.body || {}) as {
      query?: string;
      targetTraderId?: string;
      targetTraderName?: string;
      activeStrategy?: TradingStrategy | null;
      traders?: TraderMethodologyProfile[];
      strategies?: TradingStrategy[];
      knowledgeDocs?: KnowledgeDocument[];
      symbol?: string;
      timeframe?: Timeframe;
      latestBacktest?: BacktestResult | null;
      maxPassages?: number;
    };
    const memory = assembleCognitiveMemory({
      query: String(body.query || ''),
      targetTraderId: body.targetTraderId,
      targetTraderName: body.targetTraderName,
      activeStrategy: body.activeStrategy || null,
      traders: Array.isArray(body.traders) ? body.traders : [],
      strategies: Array.isArray(body.strategies) ? body.strategies : [],
      knowledgeDocs: Array.isArray(body.knowledgeDocs) ? body.knowledgeDocs : [],
      symbol: body.symbol || 'FX_IDC:EURUSD',
      timeframe: body.timeframe || '1h',
      latestBacktest: body.latestBacktest ?? null,
      maxPassages: typeof body.maxPassages === 'number' ? body.maxPassages : undefined,
    });
    res.json({ memory });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Cognitive memory retrieval failed.' });
  }
});

// Phase P3: Autonomous Workspace Control Planner (Section 26)
app.post('/api/workspace/plan', optionalClerkAuth, (req, res) => {
  try {
    const body = (req.body || {}) as {
      message?: string;
      symbol?: string;
      timeframe?: Timeframe;
      latestBarTime?: number;
      activeStrategy?: TradingStrategy | null;
    };
    if (!body.message || !String(body.message).trim()) {
      res.status(400).json({ error: 'message is required.' });
      return;
    }
    const plan = planWorkspaceToolCommands({
      message: String(body.message),
      currentSymbol: body.symbol || 'FX_IDC:EURUSD',
      currentTimeframe: body.timeframe || '1h',
      latestBarTime: typeof body.latestBarTime === 'number' ? body.latestBarTime : undefined,
      activeStrategy: body.activeStrategy || null,
      catalogSymbols: TRADINGVIEW_SYMBOLS,
    });
    const validations = plan.commands.map((c) => ({
      commandId: c.commandId,
      tool: c.tool,
      ...validateWorkspaceToolCommand(c),
    }));
    res.json({ ...plan, validations });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Workspace planning failed.' });
  }
});

// Phase P3: Post-Action Workspace Verification & Audit Trail (Section 26)
app.post('/api/workspace/verify', optionalClerkAuth, (req, res) => {
  try {
    const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
    const body = (req.body || {}) as {
      command?: WorkspaceToolCommand;
      observedState?: WorkspaceChartStateSnapshot;
      returnedObjectId?: string;
      executionError?: string;
    };
    if (!body.command || !body.observedState) {
      res.status(400).json({ error: 'command and observedState are required.' });
      return;
    }
    const auditEntry = verifyWorkspaceCommandExecution({
      ownerId,
      command: body.command,
      observedState: body.observedState,
      returnedObjectId: body.returnedObjectId,
      executionError: body.executionError,
    });
    res.json({ auditEntry });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Workspace verification failed.' });
  }
});

// Phase P3: List Owner-Scoped Workspace Command Audit Entries
app.get('/api/workspace/audit', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || String(req.query.ownerId || 'guest');
  const limit = Number(req.query.limit) || 50;
  res.json({ entries: listWorkspaceAuditEntries(ownerId, limit) });
});

// Phase P3: Visual Observation & Screenshot Verification Brain (Sections 18 & 27)
app.post('/api/workspace/visual-verify', optionalClerkAuth, async (req, res) => {
  try {
    const body = (req.body || {}) as VisualChartObservationInput & { useMultimodalAi?: boolean };
    if (!body.symbol || !body.timeframe) {
      res.status(400).json({ error: 'symbol and timeframe are required.' });
      return;
    }
    const report = await verifyRenderedChartObservation(
      {
        symbol: body.symbol,
        timeframe: body.timeframe,
        strategy: body.strategy || null,
        strategyId: body.strategyId,
        strategyVersion: body.strategyVersion,
        visibleRange: body.visibleRange,
        screenshotBase64: body.screenshotBase64,
        screenshotMimeType: body.screenshotMimeType,
        renderedDrawings: Array.isArray(body.renderedDrawings) ? body.renderedDrawings : [],
        renderedIndicators: Array.isArray(body.renderedIndicators) ? body.renderedIndicators : [],
        renderedStructureEvents: Array.isArray(body.renderedStructureEvents)
          ? body.renderedStructureEvents
          : undefined,
        renderedZones: Array.isArray(body.renderedZones) ? body.renderedZones : undefined,
        renderedExecutedTrades: Array.isArray(body.renderedExecutedTrades)
          ? body.renderedExecutedTrades
          : undefined,
      },
      { useMultimodalAi: body.useMultimodalAi !== false },
    );
    res.json({ report });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Visual verification failed.' });
  }
});

// AI Agent Deep Dive & Strategy Operationalizer Endpoints
app.post('/api/ai/deep-dive', optionalClerkAuth, async (req, res) => {
  try {
    const body = (req.body || {}) as {
      symbol?: string;
      timeframe?: Timeframe;
      strategy?: TradingStrategy | null;
      bars?: OHLCVBar[];
      accountCapital?: number;
      riskPct?: number;
      trailingStop?: Partial<import('./src/types/trading').TrailingStopConfig>;
    };
    const symbol = (body.symbol || 'FX_IDC:EURUSD').trim();
    const timeframe: Timeframe = body.timeframe || body.strategy?.timeframe || '4h';
    const bars =
      Array.isArray(body.bars) && body.bars.length >= 25
        ? body.bars
        : (await getTwoMonthBars(symbol, timeframe)).bars;
    const hierarchy = resolveTraderTimeframeHierarchy(body.strategy ?? null, timeframe);
    let htfBars: OHLCVBar[] | undefined;
    if (hierarchy.isMultiTimeframe && hierarchy.biasTimeframe !== timeframe) {
      try {
        const fetchedHtf = await getTwoMonthBars(symbol, hierarchy.biasTimeframe);
        if (fetchedHtf.bars.length >= 16) htfBars = fetchedHtf.bars;
      } catch {
        // causal resampling inside engine
      }
    }
    const meta = findSymbolMeta(symbol);
    const ffDiveData = await getForexFactoryEventsForQuery({
      symbol,
      tryLiveSync: true,
    });
    const report = runComprehensiveDeepDive({
      bars,
      htfBars,
      strategy: body.strategy ?? null,
      symbol,
      timeframe,
      accountCapital: Math.max(10, Number(body.accountCapital || 10000)),
      riskPct: Math.max(0.1, Math.min(10, Number(body.riskPct || 1.0))),
      pricescale: meta.pricescale,
      trailingStop: body.trailingStop,
      newsEvents: ffDiveData.events,
    });
    res.json({ report });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Deep dive analysis failed.',
    });
  }
});

// Forex Factory Economic Calendar & Agent Skill Endpoints
app.get('/api/news/forex-factory', optionalClerkAuth, async (req, res) => {
  try {
    const symbol = typeof req.query.symbol === 'string' ? req.query.symbol.trim() : undefined;
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : undefined;
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : undefined;
    const minImpactRaw = typeof req.query.minImpact === 'string' ? req.query.minImpact.trim() : undefined;
    const minImpact =
      minImpactRaw === 'High' || minImpactRaw === 'Medium' || minImpactRaw === 'Low' || minImpactRaw === 'Holiday'
        ? minImpactRaw
        : undefined;
    const result = await getForexFactoryEventsForQuery({
      symbol,
      startDate,
      endDate,
      minImpact,
      tryLiveSync: true,
    });
    const skill = getForexFactorySkillMarkdown();
    res.json({
      ...result,
      skillLoaded: skill.loaded,
      skillExcerpt: skill.content.slice(0, 600),
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to load Forex Factory calendar.',
    });
  }
});

app.post('/api/news/forex-factory/refresh', optionalClerkAuth, async (_req, res) => {
  try {
    const syncRes = await syncLiveForexFactoryFeeds(true);
    const data = await getForexFactoryEventsForQuery({ tryLiveSync: false });
    res.json({ ...syncRes, status: data.status });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to refresh Forex Factory feed.',
    });
  }
});

app.post('/api/news/forex-factory/import', optionalClerkAuth, (req, res) => {
  try {
    const body = (req.body || {}) as {
      jsonEvents?: Array<{
        title?: string;
        country?: string;
        date?: string;
        impact?: string;
        forecast?: string;
        previous?: string;
        actual?: string;
      }>;
      csvText?: string;
    };
    const imported = importForexFactoryCalendarData(body);
    res.json({ ok: true, ...imported });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to import Forex Factory data.',
    });
  }
});

app.post('/api/strategies/operationalize', optionalClerkAuth, (req, res) => {
  try {
    const body = (req.body || {}) as {
      strategy?: TradingStrategy;
      timeframe?: Timeframe;
    };
    if (!body.strategy) {
      res.status(400).json({ error: 'strategy is required.' });
      return;
    }
    const result = operationalizeStrategyForAiAgent(body.strategy, body.timeframe);
    if (!result.ok) {
      res.status(422).json({
        error: result.profile.cannotOperationalizeReason || 'Strategy could not be operationalized.',
        profile: result.profile,
      });
      return;
    }
    res.json({
      strategy: result.resolvedStrategy,
      profile: result.profile,
    });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to operationalize strategy.',
    });
  }
});

// Phase P4: Server-Side Autonomous Live-Market Paper-Trading Runtime (Sections 15, 21, 22, 23, 25)
app.post('/api/paper-trading/sessions', optionalClerkAuth, (req, res) => {
  try {
    const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
    const body = (req.body || {}) as {
      strategy?: TradingStrategy;
      symbol?: string;
      timeframe?: Timeframe;
      riskConfig?: Partial<PaperTradingRiskConfig>;
      useAiAgentMode?: boolean;
      trailingStop?: Partial<import('./src/types/trading').TrailingStopConfig>;
    };
    if (!body.strategy) {
      res.status(400).json({ error: 'strategy is required to start autonomous paper trading.' });
      return;
    }
    const started = startPaperTradingSession({
      ownerId,
      strategy: body.strategy,
      symbol: body.symbol || body.strategy.preferredSymbols?.[0] || 'FX_IDC:EURUSD',
      timeframe: body.timeframe || body.strategy.timeframe || '1h',
      riskConfig: body.riskConfig,
      useAiAgentMode: body.useAiAgentMode ?? body.riskConfig?.useAiAgentMode ?? true,
      trailingStop: body.trailingStop ?? body.riskConfig?.trailingStop,
    });
    if (!started.ok) {
      res.status(422).json({ error: started.error });
      return;
    }
    res.status(started.deduplicated ? 200 : 201).json({
      session: started.session,
      deduplicated: started.deduplicated,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to start paper trading session.' });
  }
});

app.get('/api/paper-trading/sessions', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || String(req.query.ownerId || 'guest');
  res.json({ sessions: listPaperTradingSessions(ownerId) });
});

app.post('/api/paper-trading/sessions/:id/tick', optionalClerkAuth, async (req, res) => {
  try {
    const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
    const sessionId = String(req.params.id || '');
    const session = getPaperTradingSession(sessionId, ownerId);
    if (!session) {
      res.status(404).json({ error: 'Paper trading session not found.' });
      return;
    }
    let bars: OHLCVBar[] = Array.isArray(req.body?.bars) ? req.body.bars : [];
    let dataUnavailable = Boolean(req.body?.dataUnavailable);
    if (bars.length === 0 && !dataUnavailable) {
      try {
        const fetched = await getTwoMonthBars(session.symbol, session.timeframe);
        bars = fetched.bars;
      } catch {
        dataUnavailable = true;
      }
    }
    const tick = evaluatePaperSessionOnBars(sessionId, ownerId, bars, {
      nowEpochSec: typeof req.body?.nowEpochSec === 'number' ? req.body.nowEpochSec : undefined,
      dataUnavailable,
    });
    if (!tick) {
      res.status(404).json({ error: 'Paper trading session not found.' });
      return;
    }
    res.json(tick);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Paper trading tick failed.' });
  }
});

app.post('/api/paper-trading/sessions/:id/pause', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
  const updated = updatePaperSessionStatus(String(req.params.id || ''), ownerId, 'pause');
  if (!updated) {
    res.status(404).json({ error: 'Paper trading session not found.' });
    return;
  }
  res.json({ session: updated });
});

app.post('/api/paper-trading/sessions/:id/resume', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
  const updated = updatePaperSessionStatus(String(req.params.id || ''), ownerId, 'resume');
  if (!updated) {
    res.status(404).json({ error: 'Paper trading session not found.' });
    return;
  }
  res.json({ session: updated });
});

app.post('/api/paper-trading/sessions/:id/stop', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
  const updated = updatePaperSessionStatus(String(req.params.id || ''), ownerId, 'stop');
  if (!updated) {
    res.status(404).json({ error: 'Paper trading session not found.' });
    return;
  }
  res.json({ session: updated });
});

app.get('/api/paper-trading/orders', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || String(req.query.ownerId || 'guest');
  const sessionId = req.query.sessionId ? String(req.query.sessionId) : undefined;
  res.json({ orders: listPaperOrders(ownerId, sessionId) });
});

app.post('/api/paper-trading/orders/:id/close', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
  const exitPrice = Number(req.body?.exitPrice);
  if (!Number.isFinite(exitPrice) || exitPrice <= 0) {
    res.status(400).json({ error: 'Valid positive exitPrice is required.' });
    return;
  }
  const closed = closePaperOrderManually(String(req.params.id || ''), ownerId, exitPrice);
  if (!closed) {
    res.status(404).json({ error: 'Paper order not found.' });
    return;
  }
  res.json({ order: closed });
});

// Phase P5: Controlled Learning, Backward Correction Routing & Error Recognition (Sections 3, 30, 31)
app.post('/api/strategies/:id/corrections/diagnose', optionalClerkAuth, (req, res) => {
  try {
    const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
    const body = (req.body || {}) as {
      strategy?: TradingStrategy;
      discrepancyDescription?: string;
      proposedCorrectionText?: string;
      explicitRootCause?: CorrectionRootCause;
      allowExperimentalFork?: boolean;
    };
    if (!body.strategy || !body.discrepancyDescription || !body.proposedCorrectionText) {
      res.status(400).json({
        error: 'strategy, discrepancyDescription, and proposedCorrectionText are required.',
      });
      return;
    }
    const proposal = diagnoseAndProposeCorrection({
      ownerId,
      strategy: { ...body.strategy, id: String(req.params.id || body.strategy.id) },
      discrepancyDescription: String(body.discrepancyDescription),
      proposedCorrectionText: String(body.proposedCorrectionText),
      explicitRootCause: body.explicitRootCause,
      allowExperimentalFork: Boolean(body.allowExperimentalFork),
    });
    res.json({ proposal });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Correction diagnosis failed.' });
  }
});

app.post('/api/strategies/:id/corrections/apply', optionalClerkAuth, (req, res) => {
  try {
    const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
    const body = (req.body || {}) as {
      strategy?: TradingStrategy;
      proposal?: ControlledCorrectionProposal;
      patch?: {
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
    };
    if (!body.strategy || !body.proposal) {
      res.status(400).json({ error: 'strategy and proposal are required.' });
      return;
    }
    const result = applyControlledCorrection({
      ownerId,
      strategy: { ...body.strategy, id: String(req.params.id || body.strategy.id) },
      proposal: body.proposal,
      patch: body.patch || {},
      verifyDownstream: body.verifyDownstream !== false,
    });
    res.status(result.applied ? 200 : 422).json(result);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Applying correction failed.' });
  }
});

app.get('/api/strategies/:id/corrections', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || String(req.query.ownerId || 'guest');
  const traderId = req.query.traderId ? String(req.query.traderId) : undefined;
  const strategyId = String(req.params.id || '');
  res.json({
    corrections: listControlledCorrections({ ownerId, traderId, strategyId }),
  });
});

app.post('/api/strategies/:id/corrections/rollback', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth?.uid || String(req.body?.ownerId || 'guest');
  const version = Number(req.body?.version);
  if (!Number.isFinite(version) || version < 1) {
    res.status(400).json({ error: 'Valid positive version number is required for rollback.' });
    return;
  }
  const snapshot = getRollbackSnapshot(ownerId, String(req.params.id || ''), Math.round(version));
  if (!snapshot) {
    res.status(404).json({ error: `No preserved validated snapshot found for version v${version}.` });
    return;
  }
  res.json({ restoredStrategy: snapshot });
});

app.get('/api/learning/lessons', optionalClerkAuth, (_req, res) => {
  res.json({ lessons: listSharedTechnicalLessons() });
});

app.post('/api/errors/classify', optionalClerkAuth, (req, res) => {
  const body = (req.body || {}) as { error?: string; attemptCount?: number; stage?: string };
  if (!body.error) {
    res.status(400).json({ error: 'error string is required.' });
    return;
  }
  const diagnosis = classifyOperationalFailure({
    error: String(body.error),
    attemptCount: typeof body.attemptCount === 'number' ? body.attemptCount : 1,
    stage: body.stage,
  });
  res.json({ diagnosis });
});

app.post('/api/ai/chat/stream', optionalClerkAuth, async (req, res) => {
  req.setTimeout(0);
  res.setTimeout(0);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let streamClosed = false;
  res.on('close', () => {
    streamClosed = true;
  });

  const sendEvent = (payload: Record<string, unknown>) => {
    if (streamClosed || res.writableEnded) return;
    res.write(`${JSON.stringify(payload)}\n`);
  };

  // Periodic keepalive ping prevents proxies/browsers from closing idle streams during multi-agent runs
  const heartbeat = setInterval(() => {
    sendEvent({ type: 'ping', ts: Date.now() });
  }, 5000);

  try {
    if (!req.body?.message || !String(req.body.message).trim()) {
      sendEvent({ type: 'error', error: 'Message is required.' });
      return;
    }
    const payload = await processChatRequest(req.body, (step) => {
      sendEvent({ type: 'progress', step });
    });
    sendEvent({ type: 'result', data: payload });
  } catch (error) {
    sendEvent({
      type: 'error',
      error: error instanceof Error ? error.message : 'AI strategist chat failed.',
    });
  } finally {
    clearInterval(heartbeat);
    if (!res.writableEnded) res.end();
  }
});

// High-Accuracy Voice-to-Text Transcription (gemini-3.5-transcribe on v1beta)
app.post('/api/ai/transcribe', optionalClerkAuth, async (req, res) => {
  try {
    const { audioBase64, mimeType, hint } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      hint?: string;
    };
    if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 16) {
      res.status(400).json({ error: 'Valid audioBase64 recording is required.' });
      return;
    }
    const result = await transcribeAudioWithGemini({
      audioBase64,
      mimeType: mimeType || 'audio/webm',
      hint,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Audio transcription failed.',
    });
  }
});

// AI Read-Aloud Text-to-Speech (gemini-3.8-flash-lite-tts on v1beta -> audio/wav)
app.post('/api/ai/tts', optionalClerkAuth, async (req, res) => {
  try {
    const { text, voice } = req.body as {
      text?: string;
      voice?: 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';
    };
    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }
    const result = await synthesizeSpeechWithGemini({ text, voice });
    res.json(result);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Speech synthesis failed.',
    });
  }
});

// 6b. Phase 2C Sequential Multi-Agent Workflow Control Endpoints
app.post('/api/workflows/run', optionalClerkAuth, async (req, res) => {
  try {
    const {
      ownerId,
      idempotencyKey,
      message,
      symbol,
      timeframe,
      strategy,
      traders,
      settings,
      traderProfile,
      behaviorReport,
      executionAssumptions,
      revisionFromStage,
      previousWorkflowRun,
      revisionNote,
      forceFullPipeline,
    } = req.body as {
      ownerId?: string;
      idempotencyKey?: string;
      message?: string;
      symbol?: string;
      timeframe?: Timeframe;
      strategy?: TradingStrategy;
      traders?: TraderMethodologyProfile[];
      settings?: TradingSettings;
      traderProfile?: Partial<TraderProfile> | null;
      behaviorReport?: TraderBehaviorReport | null;
      executionAssumptions?: Partial<ExecutionAssumptions>;
      revisionFromStage?: AgentStageNumber;
      previousWorkflowRun?: WorkflowRun;
      revisionNote?: string;
      forceFullPipeline?: boolean;
    };

    if (!strategy || typeof strategy !== 'object' || !symbol || typeof symbol !== 'string') {
      res.status(400).json({ error: 'strategy and symbol are required.' });
      return;
    }
    if (revisionFromStage && !['01', '02', '03', '04', '05', '06', '07', '08'].includes(revisionFromStage)) {
      res.status(400).json({ error: 'Invalid revisionFromStage.' });
      return;
    }

    const targetTf: Timeframe = timeframe || strategy.timeframe || '1h';
    const { meta, bars } = await getTwoMonthBars(symbol, targetTf);
    const pricescale = meta.pricescale || 100000;
    const mergedAssumptions: Partial<ExecutionAssumptions> = {
      pricescale,
      mintick: normalizeMintick(pricescale),
      ...(executionAssumptions && typeof executionAssumptions === 'object' ? executionAssumptions : {}),
    };

    const wfRes = await executeSequentialWorkflowPipeline({
      ownerId: req.verifiedAuth!.uid,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
      message: typeof message === 'string' && message.trim() ? message.trim() : `Run verification workflow for ${strategy.name}`,
      symbol: meta.symbol,
      timeframe: targetTf,
      strategy: { ...strategy, timeframe: targetTf },
      traders: Array.isArray(traders) ? traders : undefined,
      bars,
      settings: settings || {
        maxTradesPerDay: 3,
        tradingFrequency: 'intraday',
        allowedMarkets: ['stocks', 'crypto', 'forex', 'futures'],
        allowedSymbols: [],
        region: 'America/New_York',
        timezone: 'America/New_York',
        activeSessions: ['london', 'new_york'],
        enforceSessionSchedule: true,
        riskPerTradePct: 1,
      },
      traderProfile,
      behaviorReport,
      assumptions: mergedAssumptions,
      revisionFromStage,
      previousWorkflowRun,
      revisionNote: typeof revisionNote === 'string' ? revisionNote.slice(0, 1000) : undefined,
      forceFullPipeline: forceFullPipeline ?? true,
    });

    res.json(wfRes);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Workflow execution failed.',
    });
  }
});

app.post('/api/workflows/resume', optionalClerkAuth, async (req, res) => {
  try {
    const { runId, fromStage, updatedStrategy, revisionNote } = req.body as {
      runId?: string;
      fromStage?: AgentStageNumber;
      updatedStrategy?: TradingStrategy;
      revisionNote?: string;
    };
    if (!runId || typeof runId !== 'string' || runId.length > 128) {
      res.status(400).json({ error: 'Valid runId is required.' });
      return;
    }
    if (fromStage && !['01', '02', '03', '04', '05', '06', '07', '08'].includes(fromStage)) {
      res.status(400).json({ error: 'Invalid fromStage.' });
      return;
    }
    const existingRun = getWorkflowRunById(runId);
    if (!existingRun) {
      res.status(404).json({ error: `Workflow run "${runId}" not found.` });
      return;
    }
    if (existingRun.ownerId !== req.verifiedAuth!.uid) {
      res.status(403).json({ error: 'Forbidden: workflow run belongs to another user.' });
      return;
    }
    const result = await resumeWorkflowRun(runId, {
      fromStage,
      updatedStrategy,
      revisionNote: typeof revisionNote === 'string' ? revisionNote.slice(0, 1000) : undefined,
    });
    res.json(result);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to resume workflow.',
    });
  }
});

app.post('/api/workflows/cancel', optionalClerkAuth, (req, res) => {
  const { runId } = req.body as { runId?: string };
  if (!runId || typeof runId !== 'string' || runId.length > 128) {
    res.status(400).json({ error: 'Valid runId is required.' });
    return;
  }
  const existingRun = getWorkflowRunById(runId);
  if (!existingRun) {
    res.status(404).json({ error: `Workflow run "${runId}" not found.` });
    return;
  }
  if (existingRun.ownerId !== req.verifiedAuth!.uid) {
    res.status(403).json({ error: 'Forbidden: workflow run belongs to another user.' });
    return;
  }
  const result = cancelWorkflowRun(runId);
  if (!result.cancelled) {
    res.status(404).json({ error: `Workflow run "${runId}" not found.` });
    return;
  }
  res.json(result);
});

app.get('/api/workflows', optionalClerkAuth, (req, res) => {
  const ownerId = req.verifiedAuth!.uid;
  const limitRaw = Number(req.query.limit || 25);
  const safeLimit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, Math.round(limitRaw))) : 25;
  res.json({ runs: listWorkflowRunsForOwner(ownerId, safeLimit) });
});

app.get('/api/workflows/:runId', optionalClerkAuth, (req, res) => {
  const runId = String(req.params.runId || '');
  if (!runId || runId.length > 128) {
    res.status(400).json({ error: 'Invalid runId.' });
    return;
  }
  const run = getWorkflowRunById(runId);
  if (!run) {
    res.status(404).json({ error: `Workflow run "${runId}" not found.` });
    return;
  }
  if (run.ownerId !== req.verifiedAuth!.uid) {
    res.status(403).json({ error: 'Forbidden: workflow run belongs to another user.' });
    return;
  }
  res.json({ run });
});

// 7. Historical Strategy Backtesting
app.post('/api/backtest/run', optionalClerkAuth, async (req, res) => {
  try {
    const {
      strategy,
      symbol,
      timeframe,
      initialCapital,
      riskPerTradePct,
      timezone,
      activeSessions,
      enforceSessionSchedule,
      maxTradesPerDay,
      startDate,
      endDate,
      executionAssumptions,
      traderProfile,
      settings,
      configSourceOfTruth,
      useAiAgentMode,
      strictMode,
      trailingStop,
    } = req.body as {
      strategy: TradingStrategy;
      symbol: string;
      timeframe: Timeframe;
      initialCapital?: number;
      riskPerTradePct?: number;
      timezone?: string;
      activeSessions?: ('asian' | 'london' | 'new_york')[];
      enforceSessionSchedule?: boolean;
      maxTradesPerDay?: number;
      startDate?: string;
      endDate?: string;
      executionAssumptions?: Partial<ExecutionAssumptions>;
      traderProfile?: Partial<TraderProfile> | null;
      settings?: Partial<TradingSettings> | null;
      configSourceOfTruth?: 'user_profile' | 'manual_override' | 'chat_override' | 'default';
      useAiAgentMode?: boolean;
      strictMode?: boolean;
      trailingStop?: import('./src/types/trading').TrailingStopConfig;
    };

    if (!strategy || !symbol) {
      res.status(400).json({ error: 'strategy and symbol are required.' });
      return;
    }

    const unified = resolveUnifiedBacktestConfig({
      strategy,
      traderProfile: traderProfile ?? null,
      settings: settings ?? null,
      overrides: {
        initialCapital:
          typeof initialCapital === 'number' && Number.isFinite(initialCapital)
            ? initialCapital
            : undefined,
        riskPerTradePct:
          typeof riskPerTradePct === 'number' && Number.isFinite(riskPerTradePct)
            ? riskPerTradePct
            : undefined,
        enforceSessionSchedule:
          typeof enforceSessionSchedule === 'boolean' ? enforceSessionSchedule : undefined,
        timezone,
        activeSessions,
        maxTradesPerDay,
        startDate,
        endDate,
        assumptions: executionAssumptions,
        sourceKind: configSourceOfTruth,
      },
    });

    const result = await runStrategyBacktest({
      strategy,
      symbol,
      timeframe: timeframe || strategy.timeframe || '1h',
      initialCapital: unified.initialCapital,
      riskPerTradePct: unified.riskPerTradePct,
      timezone: unified.timezone,
      activeSessions: unified.activeSessions,
      enforceSessionSchedule: unified.enforceSessionSchedule,
      maxTradesPerDay: unified.maxTradesPerDay,
      startDate: unified.startDate,
      endDate: unified.endDate,
      executionAssumptions: unified.assumptions,
      configSourceOfTruth: unified.snapshot.sourceOfTruth,
      useAiAgentMode: strictMode === true ? false : (useAiAgentMode ?? true),
      trailingStop,
    });

    res.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Backtest execution failed.';
    res.status(500).json({ error: message });
  }
});

// 7b. Automated Strategy Validation, Repaint/Lookahead Check & 3-Comparison Audit
app.post('/api/strategies/validate', optionalClerkAuth, async (req, res) => {
  try {
    const { strategy, symbol, timeframe } = req.body as {
      strategy?: TradingStrategy;
      symbol?: string;
      timeframe?: Timeframe;
    };
    if (!strategy || !symbol) {
      res.status(400).json({ error: 'strategy and symbol are required.' });
      return;
    }
    const targetTf = timeframe || strategy.timeframe || '15m';
    const { bars } = await getTwoMonthBars(symbol, targetTf);
    if (bars.length < 30) {
      res.status(400).json({ error: 'Not enough historical bars available to validate this strategy.' });
      return;
    }
    const report = validateStrategyCausalityAndSequence(bars, strategy, symbol, targetTf);
    res.json({ report });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Strategy validation failed.';
    res.status(500).json({ error: message });
  }
});

// 7c. Independent Pine Script v6 Code-to-Spec Audit
app.post('/api/strategies/audit', optionalClerkAuth, (req, res) => {
  try {
    const { strategy, pineCode, executionAssumptions } = req.body as {
      strategy?: TradingStrategy;
      pineCode?: string;
      executionAssumptions?: Partial<ExecutionAssumptions>;
    };
    if (!strategy) {
      res.status(400).json({ error: 'strategy is required.' });
      return;
    }
    const generated = generateCanonicalPineV6(strategy, executionAssumptions);
    const codeToAudit = typeof pineCode === 'string' && pineCode.trim().length > 0
      ? pineCode
      : generated.pineCode;
    const ir = buildCanonicalStrategyIR(strategy, { assumptions: executionAssumptions });
    const audit = auditPineScriptAgainstIR(codeToAudit, ir);
    res.json({
      ir,
      audit,
      pineCode: codeToAudit,
      blocked: ir.blocked,
      blockedReasons: ir.blockedReasons,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Strategy audit failed.' });
  }
});

// 7d. 3-Way Deterministic Execution Parity Test (Canonical IR vs Parsed Pine v6 vs Live Replay)
app.post('/api/strategies/parity', optionalClerkAuth, async (req, res) => {
  try {
    const { strategy, pineCode, symbol, timeframe, executionAssumptions } = req.body as {
      strategy?: TradingStrategy;
      pineCode?: string;
      symbol?: string;
      timeframe?: Timeframe;
      executionAssumptions?: Partial<ExecutionAssumptions>;
    };
    if (!strategy || !symbol) {
      res.status(400).json({ error: 'strategy and symbol are required.' });
      return;
    }
    const targetTf = timeframe || strategy.timeframe || '1h';
    const { meta, bars } = await getTwoMonthBars(symbol, targetTf);
    if (bars.length < 35) {
      res.status(400).json({ error: 'At least 35 historical bars are required for parity verification.' });
      return;
    }
    const pricescale = meta.pricescale || 100000;
    const mergedAssumptions: Partial<ExecutionAssumptions> = {
      pricescale,
      mintick: normalizeMintick(pricescale),
      ...executionAssumptions,
    };
    const scopedStrategy: TradingStrategy = { ...strategy, timeframe: targetTf };
    const generated = generateCanonicalPineV6(scopedStrategy, mergedAssumptions);
    const codeToVerify =
      typeof pineCode === 'string' && pineCode.trim().length > 0
        ? pineCode
        : generated.pineCode;
    const ir = buildCanonicalStrategyIR(scopedStrategy, { assumptions: mergedAssumptions });
    const audit = auditPineScriptAgainstIR(codeToVerify, ir);
    const parity = runDeterministicParityTest(
      scopedStrategy,
      codeToVerify,
      bars,
      meta.symbol,
      targetTf,
      { assumptions: mergedAssumptions },
    );
    res.json({
      ir,
      audit,
      parity,
      pineCode: codeToVerify,
      blocked: ir.blocked,
      blockedReasons: ir.blockedReasons,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Parity test failed.' });
  }
});

// 7e. External TradingView Strategy Tester CSV Verification
app.post('/api/strategies/verify-tradingview', optionalClerkAuth, async (req, res) => {
  try {
    const { strategy, pineCode, symbol, timeframe, csvText, executionAssumptions } = req.body as {
      strategy?: TradingStrategy;
      pineCode?: string;
      symbol?: string;
      timeframe?: Timeframe;
      csvText?: unknown;
      executionAssumptions?: Partial<ExecutionAssumptions>;
    };
    if (!strategy || typeof strategy !== 'object' || !symbol || typeof symbol !== 'string') {
      res.status(400).json({ error: 'strategy and symbol are required.' });
      return;
    }
    if (csvText !== undefined && typeof csvText !== 'string') {
      res.status(400).json({ error: 'csvText must be a string.' });
      return;
    }
    const safeCsvText = typeof csvText === 'string' ? csvText : '';
    if (safeCsvText.length > MAX_TV_CSV_CHARS) {
      res.status(413).json({
        error: `TradingView CSV exceeds maximum allowed size (${MAX_TV_CSV_CHARS} characters).`,
      });
      return;
    }
    const targetTf = timeframe || strategy.timeframe || '1h';
    const { meta, bars } = await getTwoMonthBars(symbol, targetTf);
    if (bars.length < 35) {
      res.status(400).json({ error: 'At least 35 historical bars are required for TradingView CSV verification.' });
      return;
    }
    const pricescale = meta.pricescale || 100000;
    const mergedAssumptions: Partial<ExecutionAssumptions> = {
      pricescale,
      mintick: normalizeMintick(pricescale),
      ...(executionAssumptions && typeof executionAssumptions === 'object' ? executionAssumptions : {}),
    };
    const scopedStrategy: TradingStrategy = { ...strategy, timeframe: targetTf };
    const generated = generateCanonicalPineV6(scopedStrategy, mergedAssumptions);
    const codeToVerify =
      typeof pineCode === 'string' && pineCode.trim().length > 0
        ? pineCode
        : generated.pineCode;
    const report = verifyAgainstTradingViewCsv(
      scopedStrategy,
      codeToVerify,
      bars,
      meta.symbol,
      targetTf,
      safeCsvText,
      { assumptions: mergedAssumptions },
    );
    res.json({ report });
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'TradingView CSV verification failed.',
    });
  }
});

// 8. Adaptive Trader Behavior & Performance Analysis
app.post('/api/behavior/analyze', optionalClerkAuth, (req, res) => {
  try {
    const { trades, backtests, settings, activeStrategy, profile } = req.body as {
      trades: TradeRecord[];
      backtests: BacktestResult[];
      settings: TradingSettings;
      activeStrategy: TradingStrategy | null;
      profile: TraderBehaviorProfile;
    };
    const report = analyzeTraderBehavior({
      trades: Array.isArray(trades) ? trades : [],
      backtests: Array.isArray(backtests) ? backtests : [],
      settings,
      activeStrategy: activeStrategy || null,
      profile,
    });
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Behavior analysis failed.' });
  }
});

// 9. Canonical IR-Driven Pine Script v6 Generator & Independent Auditor
app.post('/api/pine/generate', optionalClerkAuth, async (req, res) => {
  try {
    const { strategy, rectificationNotes, symbol, timeframe, useAi, executionAssumptions } = req.body as {
      strategy: TradingStrategy;
      rectificationNotes?: string;
      symbol?: string;
      timeframe?: string;
      useAi?: boolean;
      executionAssumptions?: Partial<ExecutionAssumptions>;
    };
    if (!strategy) {
      res.status(400).json({ error: 'strategy is required.' });
      return;
    }

    const generated = generateCanonicalPineV6(strategy, executionAssumptions);
    const canonicalAudit = auditPineScriptAgainstIR(generated.pineCode, generated.ir);

    // If the canonical IR is blocked, NEVER call Gemini to improvise executable Pine code.
    if (generated.blocked) {
      res.json({
        code: generated.pineCode,
        ir: generated.ir,
        audit: canonicalAudit,
        blocked: true,
        blockedReasons: generated.blockedReasons,
        codeFingerprint: generated.codeFingerprint,
        specFingerprint: generated.specFingerprint,
        comprehensionSummary: `Blocked by Phase 2B Canonical IR gate: ${generated.blockedReasons[0] || 'Unresolved or unsupported rules.'}`,
        detectedEngineType: strategy.engineType,
        visualSpec: strategy.visualSpec,
        aiPowered: false,
      });
      return;
    }

    // Only invoke Gemini when the user explicitly supplied rectificationNotes; even then, audit output strictly against Canonical IR.
    const shouldUseAi =
      Boolean(rectificationNotes?.trim()) &&
      useAi !== false &&
      hasConfiguredGeminiKey();
    if (shouldUseAi) {
      const aiResult = await generateOrRectifyPineWithGemini({
        strategy,
        rectificationNotes,
        symbol,
        timeframe,
      });
      const aiAudit = auditPineScriptAgainstIR(aiResult.pineCode, generated.ir);
      if (aiAudit.passed) {
        res.json({
          code: aiResult.pineCode,
          ir: generated.ir,
          audit: aiAudit,
          blocked: false,
          blockedReasons: [],
          codeFingerprint: aiAudit.codeFingerprint,
          specFingerprint: generated.specFingerprint,
          comprehensionSummary: aiResult.comprehensionSummary,
          detectedEngineType: aiResult.detectedEngineType,
          visualSpec: aiResult.visualSpec,
          aiPowered: true,
        });
        return;
      }
      // Reject unverified AI Pine code instead of silently serving diverging logic
      res.status(422).json({
        error: `AI-generated Pine Script failed independent code-to-spec audit (${aiAudit.findings.length} finding(s)). Refusing unverified execution code.`,
        audit: aiAudit,
        ir: generated.ir,
        canonicalFallbackCode: generated.pineCode,
        blocked: true,
      });
      return;
    }

    const visualSpec = buildVisualSpecForStrategy(
      strategy.engineType,
      strategy.methodology,
      strategy.entryRules,
      strategy.description,
      strategy.params.fastPeriod,
      undefined,
      strategy.compilerSpec?.executable_logic?.indicators,
      strategy.compilerSpec?.trading_tools,
    );
    res.json({
      code: generated.pineCode,
      ir: generated.ir,
      audit: canonicalAudit,
      blocked: false,
      blockedReasons: [],
      codeFingerprint: generated.codeFingerprint,
      specFingerprint: generated.specFingerprint,
      comprehensionSummary: `Derived deterministically from Canonical IR v${generated.ir.irVersion} (spec ${generated.specFingerprint.slice(0, 12)}). Audit: ${canonicalAudit.status}.`,
      detectedEngineType: strategy.engineType,
      visualSpec,
      aiPowered: false,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Pine generation failed.' });
  }
});

app.post('/api/pine/compile', optionalClerkAuth, async (req, res) => {
  try {
    const { code, timeframe, symbol } = req.body as {
      code: string;
      timeframe?: Timeframe;
      symbol?: string;
    };
    if (!code || !code.trim()) {
      res.status(400).json({ error: 'Pine Script source code is required.' });
      return;
    }

    const tf = timeframe || '1h';
    const sym = symbol || 'NASDAQ:NVDA';

    if (hasConfiguredGeminiKey()) {
      try {
        const aiCompiled = await comprehendPineScriptWithGemini({
          code,
          timeframe: tf,
          symbol: sym,
        });
        const deterministic = compilePineScriptToStrategy(code, tf, sym);
        res.json({
          strategy: {
            ...aiCompiled.strategy,
            compilerSpec: aiCompiled.strategy.compilerSpec ?? deterministic.compilerSpec,
          },
          comprehensionSummary: aiCompiled.comprehensionSummary,
          aiPowered: true,
        });
        return;
      } catch {
        // Fall through to deterministic parser when rate-limited so editor remains responsive
      }
    }

    const strategy = compilePineScriptToStrategy(code, tf, sym);
    res.json({
      strategy,
      comprehensionSummary: strategy.visualSpec?.comprehensionNote || strategy.methodology,
      aiPowered: false,
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Pine compile failed.' });
  }
});

async function startServer() {
  const isCompiledServer = Boolean(process.argv[1] && process.argv[1].endsWith('server.mjs'));
  const isProd = process.env.NODE_ENV === 'production' || (process.env.NODE_ENV !== 'development' && isCompiledServer);
  const httpServer = http.createServer(app);
  // Long-form course video ingestion & multi-agent verification streams can span several minutes
  httpServer.requestTimeout = 0;
  httpServer.headersTimeout = 120_000;
  httpServer.keepAliveTimeout = 75_000;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : true,
        ws: { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'API route not found.' });
    });
    app.use(
      express.static(distDir, {
        setHeaders: (res, servedPath) => {
          if (servedPath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    const hasDist = fs.existsSync(path.resolve(process.cwd(), 'dist'));
    console.log(`StratView server running on http://0.0.0.0:${PORT} (mode=${isProd ? 'prod' : 'dev'}, dist=${hasDist})`);
    startPaperTradingScheduler(60_000);
  });
}

const isServerlessRuntime = Boolean(
  process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT ||
    process.env.VERCEL,
);

if (!isServerlessRuntime) {
  startServer();
}
