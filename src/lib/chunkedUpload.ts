import { authFetch } from './authFetch';

/**
 * 2 MB per chunk stays safely below Netlify Functions' 6 MB buffered request limit
 * (~4.5 MB raw binary ceiling after AWS Lambda Base64 envelope overhead) and below
 * Netlify Blobs' 5 MB per-key write ceiling — allowing documents of ANY size
 * (tens of MB, hundreds of MB, or multi-GB) to upload smoothly.
 */
export const CHUNK_SIZE_BYTES = 2 * 1024 * 1024;
export const INLINE_FAST_PATH_MAX_BYTES = 1 * 1024 * 1024; // 1 MB raw (~1.33 MB base64 JSON)

const MAX_CHUNK_ATTEMPTS = 4;
const MAX_CONCURRENT_CHUNKS = 3; // 3 x 2 MB = 6 MB max browser memory in flight, ~3x faster for huge files
const RETRYABLE_HTTP_STATUSES = new Set([401, 408, 429, 500, 502, 503, 504]);
const MEDIA_EXT_REGEX = /\.(mp4|mov|webm|mkv|avi|m4v|flv|wmv|3gp|mpeg|mpg|mp3|wav|m4a|ogg|aac|flac|opus|wma)$/i;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export interface UploadedFileRef {
  uploadId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/**
 * Small non-audio/video documents (<= 1 MB) can be sent inline as base64 in the single
 * /api/knowledge/analyze/stream call, avoiding extra chunk upload round-trips and working
 * even in guest preview mode.
 */
export function canInlineDocumentFile(file: File): boolean {
  if (!file || file.size <= 0 || file.size > INLINE_FAST_PATH_MAX_BYTES) return false;
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('video/') || mime.startsWith('audio/')) return false;
  if (MEDIA_EXT_REGEX.test(file.name || '')) return false;
  return true;
}

export function readFileAsBase64(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.readAsDataURL(file);
  });
}

async function readErrorResponseMessage(res: Response, fallback: string): Promise<string> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const errJson = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    if (errJson.error) return String(errJson.error);
    if (errJson.message) return String(errJson.message);
  } else {
    const text = (await res.text().catch(() => '')).trim();
    if (text && !/^<!doctype html|^<html/i.test(text)) {
      return `${fallback} (HTTP ${res.status}: ${text.slice(0, 180)})`;
    }
  }
  if (res.status === 413) {
    return `${fallback} (HTTP 413: chunk payload rejected by gateway).`;
  }
  return `${fallback} (HTTP ${res.status}).`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Streams any browser File of arbitrary size to the backend in 2 MB binary chunks with
 * bounded concurrency (3 chunks in flight) and per-chunk idempotent retries.
 * Uses File.slice so multi-hundred-MB or multi-GB files never spike browser memory.
 */
export async function uploadFileInChunks(
  file: File,
  onProgress?: (label: string) => void,
): Promise<UploadedFileRef> {
  if (!file || file.size <= 0) {
    throw new Error(`"${file?.name || 'Selected file'}" is empty (0 bytes).`);
  }

  const mimeType = file.type || 'application/octet-stream';
  const chunkSizeBytes = CHUNK_SIZE_BYTES;
  const totalBytes = file.size;
  const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkSizeBytes));

  onProgress?.(`Preparing upload for ${file.name} (${formatFileSize(totalBytes)})…`);

  const initRes = await authFetch('/api/knowledge/upload/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      mimeType,
      totalSize: totalBytes,
      totalChunks,
      chunkSizeBytes,
    }),
  });
  if (!initRes.ok) {
    if (initRes.status === 401) {
      throw new Error('Please sign in to upload documents larger than 1 MB.');
    }
    throw new Error(await readErrorResponseMessage(initRes, 'Could not start file upload'));
  }

  const initJson = (await initRes.json().catch(() => ({}))) as {
    uploadId?: string;
    error?: string;
  };
  if (!initJson.uploadId) {
    throw new Error(initJson.error || 'Could not start file upload.');
  }

  const uploadId = initJson.uploadId;
  let completedChunks = 0;
  let completedBytes = 0;
  let nextIndex = 0;
  let fatalError: Error | null = null;

  const reportProgress = (suffix = '') => {
    const pct = Math.min(100, Math.round((completedBytes / totalBytes) * 100));
    onProgress?.(
      `Uploading ${file.name} (${pct}% · ${completedChunks}/${totalChunks} chunks · ${formatFileSize(completedBytes)} / ${formatFileSize(totalBytes)}${suffix})`,
    );
  };

  reportProgress();

  const uploadOneChunk = async (index: number): Promise<void> => {
    const start = index * chunkSizeBytes;
    const end = Math.min(totalBytes, start + chunkSizeBytes);
    const slice = file.slice(start, end);
    const sliceBytes = end - start;

    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= MAX_CHUNK_ATTEMPTS; attempt++) {
      if (fatalError) return;
      if (attempt > 1) {
        reportProgress(` · retrying chunk ${index + 1} (${attempt}/${MAX_CHUNK_ATTEMPTS})`);
      }

      try {
        const chunkRes = await authFetch(
          `/api/knowledge/upload/chunk?uploadId=${encodeURIComponent(uploadId)}&index=${index}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: slice,
          },
        );

        if (chunkRes.ok) {
          completedChunks += 1;
          completedBytes = Math.min(totalBytes, completedBytes + sliceBytes);
          reportProgress();
          return;
        }

        const msg = await readErrorResponseMessage(
          chunkRes,
          `Failed uploading chunk ${index + 1} of ${totalChunks}`,
        );
        lastError = new Error(msg);

        if (!RETRYABLE_HTTP_STATUSES.has(chunkRes.status) || attempt === MAX_CHUNK_ATTEMPTS) {
          throw lastError;
        }
      } catch (err) {
        lastError =
          err instanceof Error
            ? err
            : new Error(`Failed uploading chunk ${index + 1} of ${totalChunks}.`);
        const isRetryableNetworkErr =
          /failed to fetch|networkerror|load failed|network request failed|timed out|aborted/i.test(
            lastError.message,
          );
        const isRetryableHttpErr = /\(HTTP (401|408|429|500|502|503|504)\b/.test(
          lastError.message,
        );
        if (attempt === MAX_CHUNK_ATTEMPTS || (!isRetryableNetworkErr && !isRetryableHttpErr)) {
          throw lastError;
        }
      }

      await sleep(attempt === 1 ? 700 : attempt === 2 ? 1800 : 3200);
    }

    if (lastError) {
      throw lastError;
    }
  };

  const workerCount = Math.min(MAX_CONCURRENT_CHUNKS, totalChunks);
  const workers = Array.from({ length: workerCount }, async () => {
    while (!fatalError) {
      const idx = nextIndex;
      if (idx >= totalChunks) break;
      nextIndex += 1;
      try {
        await uploadOneChunk(idx);
      } catch (err) {
        fatalError = err instanceof Error ? err : new Error(String(err));
        break;
      }
    }
  });

  await Promise.all(workers);

  if (fatalError) {
    throw fatalError;
  }

  return {
    uploadId,
    fileName: file.name,
    mimeType,
    sizeBytes: totalBytes,
  };
}
