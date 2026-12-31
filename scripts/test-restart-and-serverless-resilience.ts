/**
 * Regression test suite for:
 * "Interrupted by server restart — completed checkpoints retained for resumption."
 *
 * Verifies:
 * 1. Non-video (DOCX/PDF/notes) jobs mark status='completed' on disk so server restarts
 *    NEVER misclassify completed documents as interrupted.
 * 2. Interrupted jobs after server restart report status='interrupted', recoverable=true
 *    from /api/knowledge/analyze/stream-status/:jobId (never hanging as 'running' or
 *    forcing a fatal restart error).
 * 3. Pre-existing legacy failed disk jobs with "Interrupted by server restart..." error
 *    strings are also classified as status='interrupted', recoverable=true.
 * 4. Completed jobs return their full `data` payload from stream-status even across
 *    process restarts (persisted in analysisJobStore).
 * 5. Retrying a previously interrupted job clears stale error/interruptedByRestart
 *    flags while preserving completed video checkpoints.
 * 6. Background execution requests enforce timing-safe executionToken verification,
 *    prevent duplicate concurrent claims, and reject invalid tokens.
 * 7. Stale running heartbeats (>staleHeartbeatMs with no active local runner) transition
 *    cleanly to status='interrupted', recoverable=true instead of hanging indefinitely.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';

// Ensure server.ts does not auto-listen during import
process.env.NETLIFY = 'true';

import {
  claimBackgroundAnalysisRequest,
  deleteBackgroundAnalysisRequest,
  getAnalysisJobResult,
  getAnalysisJobStatus,
  getAnalysisStatusStoreDir,
  markLocalAnalysisRunnerActive,
  markLocalAnalysisRunnerIdle,
  saveAnalysisJobResult,
  saveAnalysisJobStatus,
  saveBackgroundAnalysisRequest,
  setAnalysisStatusStoreDirForTests,
} from '../server/analysisJobStore';
import {
  createJobRecord,
  findOrCreateIdempotentJob,
  getIngestionJob,
  getIngestionStoreDir,
  markIngestionJobCompleted,
  markIngestionJobFailed,
  prepareJobForExecution,
  simulateServerRestartForTests,
} from '../server/videoIngestion';

// Ensure server.ts does not auto-listen when dynamically imported
process.env.NETLIFY = 'true';
const { app, runBackgroundKnowledgeAnalysisJob } = await import('../server');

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
    console.error('        ', err instanceof Error ? err.stack || err.message : err);
  }
}

async function invokeExpressGet(urlPath: string): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const req = Object.assign(new EventEmitter(), {
      method: 'GET',
      url: urlPath,
      originalUrl: urlPath,
      headers: { host: 'localhost' },
      socket: { remoteAddress: '127.0.0.1' },
      connection: { remoteAddress: '127.0.0.1' },
    });
    const headers: Record<string, string | string[]> = {};
    let statusCode = 200;
    const chunks: Buffer[] = [];
    const res = Object.assign(new EventEmitter(), {
      statusCode: 200,
      writableEnded: false,
      headersSent: false,
      setHeader(name: string, val: string | string[]) {
        headers[name.toLowerCase()] = val;
      },
      getHeader(name: string) {
        return headers[name.toLowerCase()];
      },
      removeHeader(name: string) {
        delete headers[name.toLowerCase()];
      },
      writeHead(code: number, hdrs?: Record<string, string>) {
        statusCode = code;
        this.statusCode = code;
        if (hdrs) {
          for (const [k, v] of Object.entries(hdrs)) headers[k.toLowerCase()] = v;
        }
        return this;
      },
      status(code: number) {
        statusCode = code;
        this.statusCode = code;
        return this;
      },
      write(chunk: string | Buffer) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8'));
        return true;
      },
      end(chunk?: string | Buffer) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8'));
        this.writableEnded = true;
        this.headersSent = true;
        this.emit('finish');
        const raw = Buffer.concat(chunks).toString('utf8');
        try {
          resolve({ status: statusCode, body: raw ? (JSON.parse(raw) as Record<string, unknown>) : {} });
        } catch (err) {
          reject(err);
        }
        return this;
      },
      json(payload: Record<string, unknown>) {
        this.setHeader('content-type', 'application/json');
        return this.end(JSON.stringify(payload));
      },
      send(payload: string | Buffer | Record<string, unknown>) {
        if (typeof payload === 'object' && !Buffer.isBuffer(payload)) {
          return this.json(payload);
        }
        return this.end(payload);
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (app as any)(req, res, (err: unknown) => {
      if (err) reject(err);
    });
  });
}

async function main() {
  console.log('\n=== Restart & Serverless Resilience Regression Tests ===\n');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'stratview-resilience-'));
  const jobsDir = path.join(tmpRoot, 'jobs');
  const statusDir = path.join(tmpRoot, 'status');
  fs.mkdirSync(jobsDir, { recursive: true });
  fs.mkdirSync(statusDir, { recursive: true });

  const prevJobsDir = getIngestionStoreDir();
  const prevStatusDir = getAnalysisStatusStoreDir();

  try {
    // 1. Non-video DOCX job completed -> server restart does NOT mark it interrupted
    await test('Non-video DOCX/PDF job stays completed across server restart (no false restart error)', () => {
      simulateServerRestartForTests(jobsDir);
      setAnalysisStatusStoreDirForTests(statusDir);

      const job = createJobRecord({
        ownerId: 'guest',
        sourceType: 'pdf',
        sourceRef: 'Trading Hub 3.0_repaired word.docx',
        title: 'Trading Hub 3.0_repaired word',
      });
      prepareJobForExecution(job, 'Reading Trading Hub 3.0_repaired word.docx…');
      markIngestionJobCompleted(job, { ok: true, doc: 'Trading Hub 3.0' });

      const hydrated = simulateServerRestartForTests(jobsDir);
      assert.equal(hydrated.loaded, 1);
      assert.equal(hydrated.recoveredInterrupted, 0, 'Completed DOCX job must NOT be flagged as interrupted');

      const reloaded = getIngestionJob(job.id, 'guest');
      assert.ok(reloaded);
      assert.equal(reloaded.status, 'completed');
      assert.equal(reloaded.error, undefined);
      assert.equal(reloaded.interruptedByRestart, false);
    });

    // 2. Restart-interrupted job returns status='interrupted', recoverable=true on stream-status
    await test('stream-status reports status="interrupted" + recoverable=true after server restart', async () => {
      simulateServerRestartForTests(jobsDir);
      setAnalysisStatusStoreDirForTests(statusDir);

      const job = createJobRecord({
        ownerId: 'guest',
        sourceType: 'pdf',
        sourceRef: 'LargeStrategyBook.pdf',
        title: 'LargeStrategyBook',
      });
      // Leave in-flight ('queued') and simulate sudden process crash + restart
      const hydrated = simulateServerRestartForTests(jobsDir);
      assert.equal(hydrated.recoveredInterrupted, 1);

      const res = await invokeExpressGet(`/api/knowledge/analyze/stream-status/${encodeURIComponent(job.id)}`);
      assert.equal(res.status, 200);
      const body = res.body as { status: string; recoverable?: boolean; error?: string };
      assert.equal(body.status, 'interrupted', 'Interrupted job must return status="interrupted" for auto-resume');
      assert.equal(body.recoverable, true, 'Interrupted job must be flagged recoverable=true');
    });

    // 3. Legacy failed disk record from before fix (no interruptedByRestart flag) is still auto-recoverable
    await test('Legacy disk job with "Interrupted by server restart..." error is classified as recoverable', async () => {
      const legacyDir = path.join(tmpRoot, 'legacy-jobs');
      fs.mkdirSync(legacyDir, { recursive: true });
      const legacyJobId = 'ing-legacy-restart-test';
      fs.writeFileSync(
        path.join(legacyDir, `${legacyJobId}.json`),
        JSON.stringify({
          id: legacyJobId,
          ownerId: 'guest',
          sourceType: 'pdf',
          sourceRef: 'Legacy.docx',
          status: 'failed',
          progressPct: 0,
          currentStep: 'Interrupted by server restart before completing any segment. Ready to retry.',
          error: 'Interrupted by server restart — completed checkpoints retained for resumption.',
          checkpoints: { plannedWindows: [], completedSegments: {}, failedSegments: {}, fallbackAttempts: [] },
          metrics: { durationMs: 0, apiCalls: 0, retries: 0, cacheHits: 0, tokens: { promptTokens: 0, outputTokens: 0, thoughtTokens: 0, videoTokens: 0, textTokens: 0, totalTokens: 0 }, mechanismUsed: 'pending', segmentDurationsMs: {} },
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
        'utf8',
      );
      simulateServerRestartForTests(legacyDir);
      setAnalysisStatusStoreDirForTests(statusDir);

      const res = await invokeExpressGet(`/api/knowledge/analyze/stream-status/${encodeURIComponent(legacyJobId)}`);
      assert.equal(res.status, 200);
      const body = res.body as { status: string; recoverable?: boolean };
      assert.equal(body.status, 'interrupted');
      assert.equal(body.recoverable, true);
    });

    // 4. Completed result survives restart and is returned by stream-status
    await test('Completed result stored in analysisJobStore survives restart and returns data on poll', async () => {
      simulateServerRestartForTests(jobsDir);
      setAnalysisStatusStoreDirForTests(statusDir);

      const jobId = 'ing-completed-poll-test';
      const fakePayload = {
        document: { title: 'Test Strategy' },
        strategy: { name: 'Supply Demand Core', pineScript: '//@version=6' },
      };
      await saveAnalysisJobResult(jobId, 'guest', fakePayload, 'Applying strategy directly onto chart…');

      // Wipe in-memory caches to simulate a different serverless container / fresh restart
      setAnalysisStatusStoreDirForTests(statusDir);

      const res = await invokeExpressGet(`/api/knowledge/analyze/stream-status/${encodeURIComponent(jobId)}`);
      assert.equal(res.status, 200);
      const body = res.body as { status: string; data?: { strategy?: { name?: string } } };
      assert.equal(body.status, 'completed');
      assert.equal(body.data?.strategy?.name, 'Supply Demand Core');

      const direct = await getAnalysisJobResult(jobId, 'guest');
      assert.equal((direct as { document?: { title?: string } })?.document?.title, 'Test Strategy');
    });

    // 5. Retrying an interrupted job clears stale error while retaining completed checkpoints
    await test('prepareJobForExecution clears stale restart error while preserving checkpoints', () => {
      simulateServerRestartForTests(jobsDir);
      const job = createJobRecord({
        ownerId: 'user-retry-1',
        sourceType: 'youtube',
        sourceRef: 'https://youtu.be/testRetry01',
      });
      job.checkpoints.plannedWindows = [
        { index: 0, startSec: 0, endSec: 360, overlapFromPrevSec: 0, label: 'Segment 1 (00:00-06:00)', chapterTopics: [] },
      ];
      job.checkpoints.completedSegments[0] = {
        window: job.checkpoints.plannedWindows[0],
        segment_summary: 'Retained segment 0',
        audiovisual_observations: [],
        rules: [],
        golden_examples: [],
        visual_style: [],
        unspecified_gaps: [],
        detected_model_variants: [],
        durationMs: 100,
        attempts: 1,
        modelUsed: 'gemini-helium',
        usage: { promptTokens: 1, outputTokens: 1, thoughtTokens: 0, videoTokens: 1, textTokens: 0, totalTokens: 2 },
      };
      markIngestionJobFailed(job, 'Interrupted by server restart — completed checkpoints retained for resumption.', {
        interruptedByRestart: true,
      });

      const found = findOrCreateIdempotentJob({
        id: job.id,
        ownerId: 'user-retry-1',
        sourceType: 'youtube',
        sourceRef: 'https://youtu.be/testRetry01',
      });
      assert.equal(found.job.id, job.id);
      prepareJobForExecution(found.job, 'Resuming…');
      assert.equal(found.job.status, 'queued');
      assert.equal(found.job.error, undefined);
      assert.equal(found.job.interruptedByRestart, false);
      assert.ok(found.job.checkpoints.completedSegments[0], 'Segment 0 checkpoint must be preserved');
    });

    // 6. Background execution token verification & single-claim idempotency
    await test('Background request store enforces executionToken and prevents concurrent duplicate claims', async () => {
      setAnalysisStatusStoreDirForTests(statusDir);
      const jobId = 'ing-bg-token-test';
      const { executionToken } = await saveBackgroundAnalysisRequest(jobId, 'user-bg-1', {
        sourceType: 'notes',
        sourceRef: 'inline',
      });

      // Wrong token rejected
      const bad = await claimBackgroundAnalysisRequest(jobId, 'wrong-token');
      assert.equal(bad, null, 'Invalid executionToken must be rejected');

      const badRunner = await runBackgroundKnowledgeAnalysisJob(jobId, 'wrong-token');
      assert.equal(badRunner.ok, false);
      assert.equal(badRunner.status, 'rejected_or_already_claimed');

      // Valid token succeeds once
      const good = await claimBackgroundAnalysisRequest(jobId, executionToken);
      assert.ok(good);
      assert.equal(good.jobId, jobId);

      // Immediate duplicate claim rejected while claim is fresh
      const dup = await claimBackgroundAnalysisRequest(jobId, executionToken);
      assert.equal(dup, null, 'Duplicate concurrent claim must be blocked');

      await deleteBackgroundAnalysisRequest(jobId);
    });

    // 7. Stale running heartbeat transitions to 'interrupted' when no local runner is active
    await test('Stale running heartbeat transitions cleanly to interrupted unless locally active', async () => {
      setAnalysisStatusStoreDirForTests(statusDir);
      const jobId = 'ing-stale-hb-test';
      const oldTs = Date.now() - 180_000;
      await saveAnalysisJobStatus({
        jobId,
        ownerId: 'guest',
        status: 'running',
        step: 'Deep-reading PDF…',
        updatedAt: oldTs,
        heartbeatAt: oldTs,
      });

      // While locally active, must remain 'running'
      markLocalAnalysisRunnerActive(jobId);
      const activeSnap = await getAnalysisJobStatus(jobId, 'guest', { staleHeartbeatMs: 60_000 });
      assert.equal(activeSnap?.status, 'running');
      markLocalAnalysisRunnerIdle(jobId);

      // Once local runner is gone (e.g. serverless container died), must report 'interrupted'
      const staleSnap = await getAnalysisJobStatus(jobId, 'guest', { staleHeartbeatMs: 60_000 });
      assert.equal(staleSnap?.status, 'interrupted');
      assert.equal(staleSnap?.recoverable, true);
    });

    // 8. Static wiring assertions for Netlify background function + api.ts origin forwarding + App.tsx auto-resume
    await test('Netlify background function, origin forwarding, and client auto-resume wiring are in place', () => {
      const apiSrc = fs.readFileSync(path.resolve('netlify/functions/api.ts'), 'utf8');
      const bgSrc = fs.readFileSync(path.resolve('netlify/functions/analyze-background.ts'), 'utf8');
      const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
      assert.ok(apiSrc.includes('x-stratview-public-origin'), 'api.ts must forward public origin header');
      assert.ok(bgSrc.includes('background: true'), 'analyze-background.ts must configure background: true');
      assert.ok(bgSrc.includes('runBackgroundKnowledgeAnalysisJob'), 'analyze-background.ts must execute background runner');
      assert.ok(appSrc.includes("evt.type === 'handoff_poll'"), 'App.tsx must handle background handoff_poll event');
      assert.ok(appSrc.includes("statusJson.status === 'interrupted'"), 'App.tsx must auto-resume on interrupted status');
    });
  } finally {
    simulateServerRestartForTests(prevJobsDir);
    setAnalysisStatusStoreDirForTests(prevStatusDir);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
