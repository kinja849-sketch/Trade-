import { getStore, type Store } from '@netlify/blobs';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const SAFE_SERVERLESS_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB raw binary (~2.67 MB base64, safely below Netlify's 6 MB limit)
export const MAX_BLOBS_CHUNK_BYTES = 4.5 * 1024 * 1024; // 4.5 MB ceiling for Netlify Blobs per-key writes
export const MAX_DISK_CHUNK_BYTES = 16 * 1024 * 1024; // 16 MB ceiling for local/dedicated Node disk store (backward-compatible with cached 8 MB tabs)
export const MAX_SINGLE_CHUNK_BYTES = MAX_DISK_CHUNK_BYTES;
export const MAX_TOTAL_CHUNKS = 100_000; // Up to 200 GB at 2 MB/chunk (effectively unlimited document size)
export const UPLOAD_TTL_MS = 3 * 60 * 60 * 1000; // 3 hours so very large uploads never expire mid-transfer

const UPLOAD_DIR = path.join(os.tmpdir(), 'stratview-uploads');
const BLOBS_STORE_NAME = 'stratview-uploads';
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type UploadStorageMode = 'netlify-blobs' | 'disk';

export interface UploadSessionMeta {
  uploadId: string;
  ownerId: string;
  fileName: string;
  ext: string;
  mimeType: string;
  totalSize: number;
  totalChunks: number;
  chunkSizeBytes: number;
  createdAt: number;
  storageMode: UploadStorageMode;
}

export interface MaterializedUpload {
  uploadId: string;
  filePath: string;
  fileName: string;
  mimeType: string;
  receivedBytes: number;
  cleanup: () => Promise<void>;
  cleanupTempFileOnly: () => Promise<void>;
}

export class UploadStoreError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'UploadStoreError';
    this.status = status;
  }
}

export function isValidUploadId(uploadId: string): boolean {
  return UUID_REGEX.test(uploadId);
}

function ensureUploadDir(): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function readRawBlobsContext(): {
  present: boolean;
  supportsStrongConsistency: boolean;
} {
  const g = globalThis as { netlifyBlobsContext?: unknown };
  const raw =
    typeof g.netlifyBlobsContext === 'string' && g.netlifyBlobsContext.trim().length > 0
      ? g.netlifyBlobsContext.trim()
      : typeof process.env.NETLIFY_BLOBS_CONTEXT === 'string' &&
          process.env.NETLIFY_BLOBS_CONTEXT.trim().length > 0
        ? process.env.NETLIFY_BLOBS_CONTEXT.trim()
        : '';
  if (!raw) {
    return { present: false, supportsStrongConsistency: false };
  }
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')) as {
      edgeURL?: string;
      uncachedEdgeURL?: string;
      apiURL?: string;
    };
    const supportsStrongConsistency = Boolean(parsed.uncachedEdgeURL || !parsed.edgeURL);
    return { present: true, supportsStrongConsistency };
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
      store: getStore({
        name: BLOBS_STORE_NAME,
        consistency,
      }),
      consistency,
    };
  } catch {
    return null;
  }
}

export function detectUploadStorageMode(): UploadStorageMode {
  return tryGetBlobsStore() ? 'netlify-blobs' : 'disk';
}

function blobMetaKey(uploadId: string): string {
  return `uploads/${uploadId}/meta.json`;
}

function blobChunkKey(uploadId: string, index: number): string {
  return `uploads/${uploadId}/chunk-${index}`;
}

function diskSessionDir(uploadId: string): string {
  return path.join(UPLOAD_DIR, uploadId);
}

function diskMetaPath(uploadId: string): string {
  return path.join(diskSessionDir(uploadId), 'meta.json');
}

function diskChunkPath(uploadId: string, index: number): string {
  return path.join(diskSessionDir(uploadId), `chunk-${index}.bin`);
}

function bufferToExactArrayBuffer(buf: Buffer): ArrayBuffer {
  const out = new ArrayBuffer(buf.byteLength);
  new Uint8Array(out).set(buf);
  return out;
}

async function readSessionMeta(
  uploadId: string,
): Promise<{ meta: UploadSessionMeta; blobs: { store: Store; consistency: 'strong' | 'eventual' } | null } | null> {
  const blobs = tryGetBlobsStore();
  if (blobs) {
    try {
      const remoteMeta = (await blobs.store.get(blobMetaKey(uploadId), {
        type: 'json',
        consistency: blobs.consistency,
      })) as UploadSessionMeta | null;
      if (remoteMeta && remoteMeta.uploadId === uploadId) {
        return { meta: remoteMeta, blobs };
      }
    } catch {
      // Fall through to disk check in case blobs transiently failed or session was created on disk
    }
  }

  const localPath = diskMetaPath(uploadId);
  if (fs.existsSync(localPath)) {
    try {
      const raw = await fs.promises.readFile(localPath, 'utf8');
      const localMeta = JSON.parse(raw) as UploadSessionMeta;
      if (localMeta && localMeta.uploadId === uploadId) {
        return { meta: localMeta, blobs: null };
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function initUploadSession(params: {
  ownerId: string;
  fileName?: string;
  mimeType?: string;
  totalSize?: number;
  totalChunks?: number;
  chunkSizeBytes?: number;
}): Promise<{
  uploadId: string;
  fileName: string;
  maxChunkSizeBytes: number;
  storageMode: UploadStorageMode;
}> {
  ensureUploadDir();
  const safeName = path.basename(String(params.fileName || 'upload.bin')).slice(0, 180) || 'upload.bin';
  const rawExt = path.extname(safeName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
  const ext = rawExt || '.bin';
  const uploadId = randomUUID();
  const totalSize = Math.max(0, Math.floor(Number(params.totalSize || 0)));
  const requestedChunkSize = Number(params.chunkSizeBytes || SAFE_SERVERLESS_CHUNK_BYTES);
  const chunkSizeBytes = Math.max(
    64 * 1024,
    Math.min(MAX_DISK_CHUNK_BYTES, Number.isFinite(requestedChunkSize) ? Math.floor(requestedChunkSize) : SAFE_SERVERLESS_CHUNK_BYTES),
  );
  // If a newer client explicitly provides totalChunks, validate strictly against it.
  // If an older/cached client omits totalChunks, store 0 so materialize discovers contiguous chunks 0..N-1.
  const hasExplicitTotalChunks =
    params.totalChunks !== undefined &&
    params.totalChunks !== null &&
    Number.isInteger(Number(params.totalChunks)) &&
    Number(params.totalChunks) > 0;
  const totalChunks = hasExplicitTotalChunks
    ? Math.max(1, Math.min(MAX_TOTAL_CHUNKS, Number(params.totalChunks)))
    : 0;

  const blobs = tryGetBlobsStore();
  const storageMode: UploadStorageMode = blobs ? 'netlify-blobs' : 'disk';

  const meta: UploadSessionMeta = {
    uploadId,
    ownerId: params.ownerId,
    fileName: safeName,
    ext,
    mimeType: String(params.mimeType || 'application/octet-stream').slice(0, 120),
    totalSize,
    totalChunks,
    chunkSizeBytes,
    createdAt: Date.now(),
    storageMode,
  };

  if (blobs) {
    try {
      await blobs.store.setJSON(blobMetaKey(uploadId), meta);
      return {
        uploadId,
        fileName: safeName,
        maxChunkSizeBytes: SAFE_SERVERLESS_CHUNK_BYTES,
        storageMode: 'netlify-blobs',
      };
    } catch (err) {
      // Fallback to local disk if Blobs write fails unexpectedly
      console.warn('[uploadStore] Netlify Blobs init failed; falling back to disk store:', err instanceof Error ? err.message : err);
    }
  }

  meta.storageMode = 'disk';
  const dir = diskSessionDir(uploadId);
  await fs.promises.mkdir(dir, { recursive: true });
  await fs.promises.writeFile(diskMetaPath(uploadId), JSON.stringify(meta), 'utf8');

  return {
    uploadId,
    fileName: safeName,
    maxChunkSizeBytes: SAFE_SERVERLESS_CHUNK_BYTES,
    storageMode: 'disk',
  };
}

export async function saveUploadChunk(params: {
  uploadId: string;
  index: number;
  ownerId: string;
  data: Buffer;
}): Promise<{ ok: true; index: number; chunkBytes: number; storageMode: UploadStorageMode }> {
  const { uploadId, index, ownerId, data } = params;
  if (!isValidUploadId(uploadId)) {
    throw new UploadStoreError(400, 'Invalid uploadId.');
  }
  if (!Number.isInteger(index) || index < 0 || index >= MAX_TOTAL_CHUNKS) {
    throw new UploadStoreError(400, 'Invalid chunk index.');
  }
  if (data.length > MAX_DISK_CHUNK_BYTES) {
    throw new UploadStoreError(
      413,
      `Chunk size (${Math.round(data.length / 1024)} KB) exceeds the ${Math.round(MAX_DISK_CHUNK_BYTES / (1024 * 1024))} MB per-chunk limit.`,
    );
  }

  const found = await readSessionMeta(uploadId);
  if (!found) {
    throw new UploadStoreError(404, 'Upload session not found or expired. Please upload again.');
  }
  const { meta, blobs } = found;
  if (meta.ownerId !== ownerId) {
    throw new UploadStoreError(403, 'Forbidden: upload session belongs to another user.');
  }
  if (meta.totalChunks > 0 && index >= meta.totalChunks) {
    throw new UploadStoreError(400, `Chunk index ${index} exceeds expected chunk count (${meta.totalChunks}).`);
  }

  if (meta.storageMode === 'netlify-blobs' && blobs) {
    if (data.length > MAX_BLOBS_CHUNK_BYTES) {
      throw new UploadStoreError(
        413,
        `Chunk size (${(data.length / (1024 * 1024)).toFixed(1)} MB) exceeds Netlify's per-chunk limit. Please hard-refresh the page (Ctrl+Shift+R) and try again.`,
      );
    }
    await blobs.store.set(blobChunkKey(uploadId, index), bufferToExactArrayBuffer(data));
    return {
      ok: true,
      index,
      chunkBytes: data.length,
      storageMode: 'netlify-blobs',
    };
  }

  const dir = diskSessionDir(uploadId);
  await fs.promises.mkdir(dir, { recursive: true });
  await fs.promises.writeFile(diskChunkPath(uploadId, index), data);

  return {
    ok: true,
    index,
    chunkBytes: data.length,
    storageMode: 'disk',
  };
}

export async function materializeUploadToTempFile(params: {
  uploadId: string;
  ownerId: string;
}): Promise<MaterializedUpload> {
  const { uploadId, ownerId } = params;
  if (!isValidUploadId(uploadId)) {
    throw new UploadStoreError(400, 'Invalid uploadId.');
  }

  const found = await readSessionMeta(uploadId);
  if (!found) {
    throw new UploadStoreError(404, 'Uploaded file session not found or expired. Please upload again.');
  }
  const { meta, blobs } = found;
  if (meta.ownerId !== ownerId) {
    throw new UploadStoreError(403, 'Forbidden: uploaded file belongs to another user.');
  }

  ensureUploadDir();
  const assembledPath = path.join(UPLOAD_DIR, `assembled-${uploadId}-${randomUUID().slice(0, 8)}${meta.ext || '.bin'}`);
  let receivedBytes = 0;
  let handle: fs.promises.FileHandle | null = null;

  let discoveredChunkCount = 0;

  try {
    handle = await fs.promises.open(assembledPath, 'w');

    const readChunk = async (i: number): Promise<Buffer | null> => {
      if (meta.storageMode === 'netlify-blobs' && blobs) {
        const ab = (await blobs.store.get(blobChunkKey(uploadId, i), {
          type: 'arrayBuffer',
          consistency: blobs.consistency,
        })) as ArrayBuffer | null;
        return ab ? Buffer.from(ab) : null;
      }
      const p = diskChunkPath(uploadId, i);
      if (!fs.existsSync(p)) return null;
      return fs.promises.readFile(p);
    };

    if (meta.totalChunks > 0) {
      const expectedChunks = meta.totalChunks;
      for (let i = 0; i < expectedChunks; i++) {
        const chunkBuf = await readChunk(i);
        if (!chunkBuf) {
          throw new UploadStoreError(
            400,
            `Upload is incomplete (missing chunk ${i + 1} of ${expectedChunks}). Please try uploading again.`,
          );
        }
        if (chunkBuf.length > 0) {
          await handle.write(chunkBuf, 0, chunkBuf.length);
          receivedBytes += chunkBuf.length;
        }
        discoveredChunkCount = i + 1;
      }
    } else {
      // Legacy client path (did not specify totalChunks): assemble contiguous chunks 0..N-1
      for (let i = 0; i < MAX_TOTAL_CHUNKS; i++) {
        const chunkBuf = await readChunk(i);
        if (!chunkBuf) break;
        if (chunkBuf.length > 0) {
          await handle.write(chunkBuf, 0, chunkBuf.length);
          receivedBytes += chunkBuf.length;
        }
        discoveredChunkCount = i + 1;
        if (meta.totalSize > 0 && receivedBytes >= meta.totalSize) {
          break;
        }
      }
      if (discoveredChunkCount === 0) {
        throw new UploadStoreError(400, 'Upload contains no file chunks. Please try uploading again.');
      }
      if (meta.totalSize > 0 && receivedBytes < meta.totalSize) {
        throw new UploadStoreError(
          400,
          `Upload is incomplete (received ${receivedBytes} of ${meta.totalSize} bytes). Please try uploading again.`,
        );
      }
    }

    await handle.close();
    handle = null;

    const cleanupChunkCount = meta.totalChunks > 0 ? meta.totalChunks : discoveredChunkCount;

    return {
      uploadId,
      filePath: assembledPath,
      fileName: meta.fileName,
      mimeType: meta.mimeType,
      receivedBytes,
      cleanup: () => cleanupUploadSession(uploadId, assembledPath, cleanupChunkCount, meta.storageMode),
      cleanupTempFileOnly: async () => {
        await fs.promises.unlink(assembledPath).catch(() => {});
      },
    };
  } catch (err) {
    if (handle) {
      await handle.close().catch(() => {});
    }
    await fs.promises.unlink(assembledPath).catch(() => {});
    throw err;
  }
}

export async function cleanupUploadSession(
  uploadId: string,
  assembledFilePath?: string,
  knownTotalChunks?: number,
  knownMode?: UploadStorageMode,
): Promise<void> {
  if (assembledFilePath) {
    await fs.promises.unlink(assembledFilePath).catch(() => {});
  }

  if (!isValidUploadId(uploadId)) return;

  // Clean up local disk session directory if present
  const dir = diskSessionDir(uploadId);
  await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});

  // Clean up Netlify Blobs entries if running in Netlify Blobs mode
  const blobs = knownMode === 'disk' ? null : tryGetBlobsStore();
  if (blobs) {
    try {
      let chunkCount = knownTotalChunks ?? 0;
      if (chunkCount <= 0) {
        const meta = (await blobs.store.get(blobMetaKey(uploadId), {
          type: 'json',
          consistency: blobs.consistency,
        })) as UploadSessionMeta | null;
        chunkCount = meta?.totalChunks ?? 0;
      }
      const keysToDelete: string[] = [blobMetaKey(uploadId)];
      for (let i = 0; i < Math.min(chunkCount, MAX_TOTAL_CHUNKS); i++) {
        keysToDelete.push(blobChunkKey(uploadId, i));
      }
      await Promise.allSettled(keysToDelete.map((k) => blobs.store.delete(k)));
    } catch {
      // Best-effort cleanup
    }
  }
}

export function pruneStaleDiskUploads(): void {
  try {
    if (!fs.existsSync(UPLOAD_DIR)) return;
    const cutoff = Date.now() - UPLOAD_TTL_MS;
    const entries = fs.readdirSync(UPLOAD_DIR, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(UPLOAD_DIR, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.mtimeMs < cutoff) {
          fs.rmSync(fullPath, { recursive: true, force: true });
        }
      } catch {
        // ignore individual cleanup errors
      }
    }
  } catch {
    // ignore cleanup errors
  }
}
