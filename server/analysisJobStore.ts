import { getStore, type Store } from '@netlify/blobs';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BLOBS_STORE_NAME = 'stratview-analysis-jobs';
const ANALYSIS_STATUS_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const STALE_RUNNING_HEARTBEAT_MS = 120_000; // 2 minutes without heartbeat while unlocked => interrupted
const MAX_MEM_STATUS_ENTRIES = 128;
const MAX_MEM_RESULT_ENTRIES = 24;

export type SharedAnalysisStatus = 'running' | 'completed' | 'failed' | 'interrupted';

export interface SharedAnalysisStatusEntry {
  jobId: string;
  ownerId: string;
  status: SharedAnalysisStatus;
  step: string;
  error?: string;
  recoverable?: boolean;
  interruptedByRestart?: boolean;
  mode?: 'stream' | 'background';
  updatedAt: number;
  heartbeatAt: number;
  hasResult?: boolean;
  jobCheckpoint?: Record<string, unknown>;
  completedSegmentIndices?: number[];
  plannedSegmentCount?: number;
}

export interface StoredBackgroundAnalysisRequest {
  jobId: string;
  ownerId: string;
  executionToken: string;
  createdAt: number;
  claimedAt?: number;
  payload: Record<string, unknown>;
}

const memStatuses = new Map<string, SharedAnalysisStatusEntry>();
const memResults = new Map<string, { ownerId: string; data: Record<string, unknown>; updatedAt: number }>();
const memBgRequests = new Map<string, StoredBackgroundAnalysisRequest>();
const localActiveRunners = new Set<string>();

function resolveStatusStoreDir(): string {
  if (process.env.ANALYSIS_STATUS_STORE_DIR && process.env.ANALYSIS_STATUS_STORE_DIR.trim()) {
    const custom = path.resolve(process.env.ANALYSIS_STATUS_STORE_DIR.trim());
    try {
      fs.mkdirSync(custom, { recursive: true });
      return custom;
    } catch {
      // fall through
    }
  }
  const workspaceDir = path.resolve(process.cwd(), '.data', 'analysis-status');
  try {
    fs.mkdirSync(workspaceDir, { recursive: true });
    return workspaceDir;
  } catch {
    const fallback = path.join(os.tmpdir(), 'stratview-analysis-status');
    try {
      fs.mkdirSync(fallback, { recursive: true });
    } catch {
      // ignore
    }
    return fallback;
  }
}

let STATUS_DIR = resolveStatusStoreDir();

function readRawBlobsContext(): { present: boolean; supportsStrongConsistency: boolean } {
  const g = globalThis as { netlifyBlobsContext?: unknown };
  const raw =
    typeof g.netlifyBlobsContext === 'string' && g.netlifyBlobsContext.trim().length > 0
      ? g.netlifyBlobsContext.trim()
      : typeof process.env.NETLIFY_BLOBS_CONTEXT === 'string' &&
          process.env.NETLIFY_BLOBS_CONTEXT.trim().length > 0
        ? process.env.NETLIFY_BLOBS_CONTEXT.trim()
        : '';
  if (!raw) return { present: false, supportsStrongConsistency: false };
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')) as {
      edgeURL?: string;
      uncachedEdgeURL?: string;
    };
    return {
      present: true,
      supportsStrongConsistency: Boolean(parsed.uncachedEdgeURL || !parsed.edgeURL),
    };
  } catch {
    return { present: true, supportsStrongConsistency: false };
  }
}

function tryGetBlobsStore(): { store: Store; consistency: 'strong' | 'eventual' } | null {
  const ctx = readRawBlobsContext();
  if (!ctx.present) return null;
  const consistency: 'strong' | 'eventual' = ctx.supportsStrongConsistency ? 'strong' : 'eventual';
  try {
    return {
      store: getStore({ name: BLOBS_STORE_NAME, consistency }),
      consistency,
    };
  } catch {
    return null;
  }
}

export function isNetlifyServerlessRuntime(): boolean {
  if (process.env.STRATVIEW_DISABLE_NETLIFY_BACKGROUND === '1') return false;
  return Boolean(
    process.env.NETLIFY ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      readRawBlobsContext().present,
  );
}

export function markLocalAnalysisRunnerActive(jobId: string): void {
  localActiveRunners.add(jobId);
}

export function markLocalAnalysisRunnerIdle(jobId: string): void {
  localActiveRunners.delete(jobId);
}

export function isLocalAnalysisRunnerActive(jobId: string): boolean {
  return localActiveRunners.has(jobId);
}

function sanitizeJobId(jobId: string): string {
  return String(jobId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 140);
}

function safeFilePath(fileName: string): string | null {
  const base = path.resolve(STATUS_DIR);
  const candidate = path.resolve(base, fileName);
  if (!candidate.startsWith(base + path.sep)) return null;
  return candidate;
}

function writeAtomically(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, filePath);
}

function statusBlobKey(safeId: string): string {
  return `jobs/${safeId}/status.json`;
}

function resultBlobKey(safeId: string): string {
  return `jobs/${safeId}/result.json`;
}

function requestBlobKey(safeId: string): string {
  return `jobs/${safeId}/request.json`;
}

function segmentBlobKey(safeId: string, segIdx: number): string {
  return `jobs/${safeId}/segment-${segIdx}.json`;
}

function pruneMemCaches(): void {
  const cutoff = Date.now() - ANALYSIS_STATUS_TTL_MS;
  for (const [k, v] of memStatuses.entries()) {
    if (v.updatedAt < cutoff) memStatuses.delete(k);
  }
  while (memStatuses.size > MAX_MEM_STATUS_ENTRIES) {
    const oldest = memStatuses.keys().next().value;
    if (!oldest) break;
    memStatuses.delete(oldest);
  }
  for (const [k, v] of memResults.entries()) {
    if (v.updatedAt < cutoff) memResults.delete(k);
  }
  while (memResults.size > MAX_MEM_RESULT_ENTRIES) {
    const oldest = memResults.keys().next().value;
    if (!oldest) break;
    memResults.delete(oldest);
  }
}

export function setAnalysisStatusStoreDirForTests(dir?: string): string {
  if (dir) {
    STATUS_DIR = path.resolve(dir);
    fs.mkdirSync(STATUS_DIR, { recursive: true });
  }
  memStatuses.clear();
  memResults.clear();
  memBgRequests.clear();
  localActiveRunners.clear();
  return STATUS_DIR;
}

export function getAnalysisStatusStoreDir(): string {
  return STATUS_DIR;
}

export async function saveAnalysisJobStatus(entry: SharedAnalysisStatusEntry): Promise<void> {
  pruneMemCaches();
  const safeId = sanitizeJobId(entry.jobId);
  if (!safeId) return;
  const normalized: SharedAnalysisStatusEntry = {
    ...entry,
    jobId: safeId,
    updatedAt: entry.updatedAt || Date.now(),
    heartbeatAt: entry.heartbeatAt || Date.now(),
  };
  memStatuses.set(safeId, normalized);

  const blobs = tryGetBlobsStore();
  if (blobs) {
    try {
      await blobs.store.setJSON(statusBlobKey(safeId), normalized);
      return;
    } catch {
      // Fall through to local disk
    }
  }

  const diskPath = safeFilePath(`${safeId}.status.json`);
  if (diskPath) {
    try {
      writeAtomically(diskPath, JSON.stringify(normalized));
    } catch {
      // Non-fatal in read-only environments
    }
  }
}

export async function getAnalysisJobStatus(
  jobId: string,
  ownerId: string,
  opts?: { staleHeartbeatMs?: number },
): Promise<SharedAnalysisStatusEntry | null> {
  pruneMemCaches();
  const safeId = sanitizeJobId(jobId);
  if (!safeId || !ownerId) return null;

  let entry: SharedAnalysisStatusEntry | null = null;
  const blobs = tryGetBlobsStore();
  if (blobs) {
    try {
      const remote = (await blobs.store.get(statusBlobKey(safeId), {
        type: 'json',
        consistency: blobs.consistency,
      })) as SharedAnalysisStatusEntry | null;
      if (remote && remote.jobId === safeId) {
        entry = remote;
        memStatuses.set(safeId, remote);
      }
    } catch {
      // Fall through to memory/disk
    }
  }

  if (!entry) {
    entry = memStatuses.get(safeId) ?? null;
  }

  if (!entry) {
    const diskPath = safeFilePath(`${safeId}.status.json`);
    if (diskPath && fs.existsSync(diskPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(diskPath, 'utf8')) as SharedAnalysisStatusEntry;
        if (parsed && parsed.jobId === safeId) {
          entry = parsed;
          memStatuses.set(safeId, parsed);
        }
      } catch {
        // ignore corrupt file
      }
    }
  }

  if (!entry || entry.ownerId !== ownerId) return null;
  if (Date.now() - entry.updatedAt > ANALYSIS_STATUS_TTL_MS && entry.status !== 'running') {
    return null;
  }

  // If marked running in shared storage, verify heartbeat freshness when no local runner holds it
  const staleLimit = opts?.staleHeartbeatMs ?? STALE_RUNNING_HEARTBEAT_MS;
  if (
    entry.status === 'running' &&
    !localActiveRunners.has(safeId) &&
    Date.now() - (entry.heartbeatAt || entry.updatedAt) > staleLimit
  ) {
    return {
      ...entry,
      status: 'interrupted',
      recoverable: true,
      interruptedByRestart: true,
      step: 'Analysis worker paused — ready to resume seamlessly from saved progress.',
    };
  }

  return entry;
}

export async function saveAnalysisJobResult(
  jobId: string,
  ownerId: string,
  data: Record<string, unknown>,
  step = 'Applying strategy directly onto chart…',
  jobCheckpoint?: Record<string, unknown>,
): Promise<void> {
  pruneMemCaches();
  const safeId = sanitizeJobId(jobId);
  if (!safeId) return;
  const now = Date.now();
  memResults.set(safeId, { ownerId, data, updatedAt: now });

  const envelope = { jobId: safeId, ownerId, updatedAt: now, data };
  const blobs = tryGetBlobsStore();
  let wroteBlob = false;
  if (blobs) {
    try {
      await blobs.store.setJSON(resultBlobKey(safeId), envelope);
      wroteBlob = true;
    } catch {
      // Fall through to disk
    }
  }
  if (!wroteBlob) {
    const diskPath = safeFilePath(`${safeId}.result.json`);
    if (diskPath) {
      try {
        writeAtomically(diskPath, JSON.stringify(envelope));
      } catch {
        // Non-fatal
      }
    }
  }

  await saveAnalysisJobStatus({
    jobId: safeId,
    ownerId,
    status: 'completed',
    step,
    error: undefined,
    recoverable: false,
    interruptedByRestart: false,
    updatedAt: now,
    heartbeatAt: now,
    hasResult: true,
    jobCheckpoint,
  });
}

export async function getAnalysisJobResult(
  jobId: string,
  ownerId: string,
): Promise<Record<string, unknown> | null> {
  const safeId = sanitizeJobId(jobId);
  if (!safeId || !ownerId) return null;

  const mem = memResults.get(safeId);
  if (mem && mem.ownerId === ownerId) {
    return mem.data;
  }

  const blobs = tryGetBlobsStore();
  if (blobs) {
    try {
      const remote = (await blobs.store.get(resultBlobKey(safeId), {
        type: 'json',
        consistency: blobs.consistency,
      })) as { ownerId?: string; data?: Record<string, unknown> } | null;
      if (remote && remote.ownerId === ownerId && remote.data) {
        memResults.set(safeId, { ownerId, data: remote.data, updatedAt: Date.now() });
        return remote.data;
      }
    } catch {
      // Fall through to disk
    }
  }

  const diskPath = safeFilePath(`${safeId}.result.json`);
  if (diskPath && fs.existsSync(diskPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(diskPath, 'utf8')) as {
        ownerId?: string;
        data?: Record<string, unknown>;
      };
      if (parsed && parsed.ownerId === ownerId && parsed.data) {
        memResults.set(safeId, { ownerId, data: parsed.data, updatedAt: Date.now() });
        return parsed.data;
      }
    } catch {
      // ignore
    }
  }

  return null;
}

export async function saveAnalysisSegmentCheckpoint(
  jobId: string,
  ownerId: string,
  segment: { window: { index: number }; [key: string]: unknown },
): Promise<void> {
  const safeId = sanitizeJobId(jobId);
  const segIdx = Math.max(0, Math.round(Number(segment?.window?.index ?? 0)));
  if (!safeId) return;
  const envelope = { ownerId, segment };

  const blobs = tryGetBlobsStore();
  if (blobs) {
    try {
      await blobs.store.setJSON(segmentBlobKey(safeId, segIdx), envelope);
      return;
    } catch {
      // Fall through to disk
    }
  }

  const diskPath = safeFilePath(`${safeId}.seg-${segIdx}.json`);
  if (diskPath) {
    try {
      writeAtomically(diskPath, JSON.stringify(envelope));
    } catch {
      // Non-fatal
    }
  }
}

export async function loadAnalysisSegmentCheckpoints(
  jobId: string,
  ownerId: string,
  indices: number[],
): Promise<Array<{ window: { index: number }; [key: string]: unknown }>> {
  const safeId = sanitizeJobId(jobId);
  if (!safeId || !ownerId || indices.length === 0) return [];
  const blobs = tryGetBlobsStore();
  const out: Array<{ window: { index: number }; [key: string]: unknown }> = [];

  for (const rawIdx of indices) {
    const segIdx = Math.max(0, Math.round(Number(rawIdx)));
    let loaded: { ownerId?: string; segment?: { window: { index: number }; [key: string]: unknown } } | null = null;
    if (blobs) {
      try {
        loaded = (await blobs.store.get(segmentBlobKey(safeId, segIdx), {
          type: 'json',
          consistency: blobs.consistency,
        })) as typeof loaded;
      } catch {
        // Fall through to disk
      }
    }
    if (!loaded) {
      const diskPath = safeFilePath(`${safeId}.seg-${segIdx}.json`);
      if (diskPath && fs.existsSync(diskPath)) {
        try {
          loaded = JSON.parse(fs.readFileSync(diskPath, 'utf8')) as typeof loaded;
        } catch {
          loaded = null;
        }
      }
    }
    if (loaded && loaded.ownerId === ownerId && loaded.segment) {
      out.push(loaded.segment);
    }
  }

  return out;
}

export async function saveBackgroundAnalysisRequest(
  jobId: string,
  ownerId: string,
  payload: Record<string, unknown>,
): Promise<{ executionToken: string }> {
  const safeId = sanitizeJobId(jobId);
  const executionToken = `${randomUUID()}${randomUUID()}`;
  const record: StoredBackgroundAnalysisRequest = {
    jobId: safeId,
    ownerId,
    executionToken,
    createdAt: Date.now(),
    payload,
  };
  memBgRequests.set(safeId, record);

  const blobs = tryGetBlobsStore();
  if (blobs) {
    await blobs.store.setJSON(requestBlobKey(safeId), record);
    return { executionToken };
  }

  const diskPath = safeFilePath(`${safeId}.request.json`);
  if (diskPath) {
    writeAtomically(diskPath, JSON.stringify(record));
  }
  return { executionToken };
}

function tokensEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function claimBackgroundAnalysisRequest(
  jobId: string,
  executionToken: string,
): Promise<StoredBackgroundAnalysisRequest | null> {
  const safeId = sanitizeJobId(jobId);
  if (!safeId || !executionToken) return null;

  const blobs = tryGetBlobsStore();
  let record: StoredBackgroundAnalysisRequest | null = null;
  if (blobs) {
    try {
      record = (await blobs.store.get(requestBlobKey(safeId), {
        type: 'json',
        consistency: blobs.consistency,
      })) as StoredBackgroundAnalysisRequest | null;
    } catch {
      record = null;
    }
  }
  if (!record) {
    record = memBgRequests.get(safeId) ?? null;
  }
  if (!record) {
    const diskPath = safeFilePath(`${safeId}.request.json`);
    if (diskPath && fs.existsSync(diskPath)) {
      try {
        record = JSON.parse(fs.readFileSync(diskPath, 'utf8')) as StoredBackgroundAnalysisRequest;
      } catch {
        record = null;
      }
    }
  }

  if (!record || !tokensEqual(record.executionToken, executionToken)) {
    return null;
  }

  // Prevent duplicate concurrent claim while still allowing Netlify automatic retry if a previous worker crashed >90s ago
  if (record.claimedAt && Date.now() - record.claimedAt < 90_000) {
    return null;
  }

  const claimed: StoredBackgroundAnalysisRequest = {
    ...record,
    claimedAt: Date.now(),
  };
  memBgRequests.set(safeId, claimed);
  if (blobs) {
    try {
      await blobs.store.setJSON(requestBlobKey(safeId), claimed);
    } catch {
      // non-fatal
    }
  } else {
    const diskPath = safeFilePath(`${safeId}.request.json`);
    if (diskPath) {
      try {
        writeAtomically(diskPath, JSON.stringify(claimed));
      } catch {
        // non-fatal
      }
    }
  }
  return claimed;
}

export async function deleteBackgroundAnalysisRequest(jobId: string): Promise<void> {
  const safeId = sanitizeJobId(jobId);
  if (!safeId) return;
  memBgRequests.delete(safeId);
  const blobs = tryGetBlobsStore();
  if (blobs) {
    await blobs.store.delete(requestBlobKey(safeId)).catch(() => {});
  }
  const diskPath = safeFilePath(`${safeId}.request.json`);
  if (diskPath && fs.existsSync(diskPath)) {
    fs.promises.unlink(diskPath).catch(() => {});
  }
}
