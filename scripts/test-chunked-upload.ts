import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { sanitizeExtractedOutput } from '../server/geminiService';
import {
  MAX_SINGLE_CHUNK_BYTES,
  SAFE_SERVERLESS_CHUNK_BYTES,
  UploadStoreError,
  cleanupUploadSession,
  detectUploadStorageMode,
  initUploadSession,
  materializeUploadToTempFile,
  saveUploadChunk,
} from '../server/uploadStore';

function sha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function testDiskStoreEndToEnd(): Promise<void> {
  assert.equal(detectUploadStorageMode(), 'disk', 'Local runtime should use disk storage mode');

  // 5.2 MB payload split into 3 chunks of 2 MB (exact scenario from user screenshot: 3 chunks)
  const totalSize = 5 * 1024 * 1024 + 217_345;
  const original = crypto.randomBytes(totalSize);
  const expectedHash = sha256(original);
  const chunkSize = SAFE_SERVERLESS_CHUNK_BYTES;
  const totalChunks = Math.ceil(totalSize / chunkSize);
  assert.equal(totalChunks, 3);

  const session = await initUploadSession({
    ownerId: 'user_owner_1',
    fileName: 'Supply and Demand Trading Manual.pdf',
    mimeType: 'application/pdf',
    totalSize,
    totalChunks,
    chunkSizeBytes: chunkSize,
  });
  assert.equal(session.storageMode, 'disk');
  assert.equal(session.maxChunkSizeBytes, SAFE_SERVERLESS_CHUNK_BYTES);

  // Upload chunk 0, upload chunk 0 AGAIN (idempotent retry), upload chunk 2, then chunk 1
  const chunk0 = original.subarray(0, chunkSize);
  const chunk1 = original.subarray(chunkSize, chunkSize * 2);
  const chunk2 = original.subarray(chunkSize * 2);

  const r0 = await saveUploadChunk({ uploadId: session.uploadId, index: 0, ownerId: 'user_owner_1', data: chunk0 });
  assert.equal(r0.chunkBytes, chunk0.length);
  // Idempotent retry of chunk 0 must succeed without duplicating bytes or 409 Conflict
  const r0Retry = await saveUploadChunk({ uploadId: session.uploadId, index: 0, ownerId: 'user_owner_1', data: chunk0 });
  assert.equal(r0Retry.chunkBytes, chunk0.length);

  // Cross-owner write must fail with 403
  await assert.rejects(
    () => saveUploadChunk({ uploadId: session.uploadId, index: 1, ownerId: 'user_attacker', data: chunk1 }),
    (err: unknown) => err instanceof UploadStoreError && err.status === 403,
  );

  // Oversized chunk (> 4 MB) must fail with 413
  await assert.rejects(
    () =>
      saveUploadChunk({
        uploadId: session.uploadId,
        index: 1,
        ownerId: 'user_owner_1',
        data: Buffer.alloc(MAX_SINGLE_CHUNK_BYTES + 1),
      }),
    (err: unknown) => err instanceof UploadStoreError && err.status === 413,
  );

  await saveUploadChunk({ uploadId: session.uploadId, index: 2, ownerId: 'user_owner_1', data: chunk2 });

  // Materializing while chunk 1 is still missing must fail cleanly with 400
  await assert.rejects(
    () => materializeUploadToTempFile({ uploadId: session.uploadId, ownerId: 'user_owner_1' }),
    (err: unknown) => err instanceof UploadStoreError && err.status === 400 && /missing chunk 2 of 3/i.test(err.message),
  );

  await saveUploadChunk({ uploadId: session.uploadId, index: 1, ownerId: 'user_owner_1', data: chunk1 });

  // Cross-owner materialize must fail with 403
  await assert.rejects(
    () => materializeUploadToTempFile({ uploadId: session.uploadId, ownerId: 'user_attacker' }),
    (err: unknown) => err instanceof UploadStoreError && err.status === 403,
  );

  const materialized = await materializeUploadToTempFile({
    uploadId: session.uploadId,
    ownerId: 'user_owner_1',
  });
  assert.equal(materialized.receivedBytes, totalSize);
  assert.equal(materialized.fileName, 'Supply and Demand Trading Manual.pdf');
  assert.equal(materialized.mimeType, 'application/pdf');
  const assembled = fs.readFileSync(materialized.filePath);
  assert.equal(assembled.length, totalSize);
  assert.equal(sha256(assembled), expectedHash, 'Assembled file SHA-256 must match original byte-for-byte');

  await materialized.cleanup();
  assert.equal(fs.existsSync(materialized.filePath), false, 'Temp file must be deleted after cleanup');
  await assert.rejects(
    () => materializeUploadToTempFile({ uploadId: session.uploadId, ownerId: 'user_owner_1' }),
    (err: unknown) => err instanceof UploadStoreError && err.status === 404,
  );

  console.log('PASS: disk-backed chunked upload (idempotent retries, ownership isolation, SHA-256 integrity, cleanup)');
}

async function testNetlifyBlobsStatelessStore(): Promise<void> {
  // In-process mock of the Netlify Blobs edge HTTP API via globalThis.fetch
  const backingMap = new Map<string, Buffer>();
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const parsed = new URL(rawUrl);
    if (parsed.hostname !== 'mock-blobs.internal') {
      return origFetch(input, init);
    }
    const key = parsed.pathname;
    const method = (init?.method || 'GET').toUpperCase();
    if (method === 'PUT') {
      const body = init?.body;
      let buf: Buffer;
      if (typeof body === 'string') {
        buf = Buffer.from(body, 'utf8');
      } else if (body instanceof ArrayBuffer) {
        buf = Buffer.from(body);
      } else if (ArrayBuffer.isView(body)) {
        buf = Buffer.from(body.buffer, body.byteOffset, body.byteLength);
      } else if (body instanceof Blob) {
        buf = Buffer.from(await body.arrayBuffer());
      } else {
        buf = Buffer.alloc(0);
      }
      backingMap.set(key, buf);
      return new Response(null, { status: 200, headers: { etag: '"mock-etag"' } });
    }
    if (method === 'GET') {
      const val = backingMap.get(key);
      if (!val) {
        return new Response(null, { status: 404 });
      }
      const exactAb = new ArrayBuffer(val.byteLength);
      new Uint8Array(exactAb).set(val);
      return new Response(exactAb, {
        status: 200,
        headers: { 'content-length': String(val.length), etag: '"mock-etag"' },
      });
    }
    if (method === 'DELETE') {
      backingMap.delete(key);
      return new Response(null, { status: 200 });
    }
    return new Response(null, { status: 405 });
  }) as typeof globalThis.fetch;

  const fakeContext = Buffer.from(
    JSON.stringify({
      edgeURL: 'https://mock-blobs.internal',
      uncachedEdgeURL: 'https://mock-blobs.internal',
      siteID: 'site-test-123',
      token: 'token-test-abc',
    }),
    'utf8',
  ).toString('base64');

  const prevEnv = process.env.NETLIFY_BLOBS_CONTEXT;
  process.env.NETLIFY_BLOBS_CONTEXT = fakeContext;

  try {
    assert.equal(detectUploadStorageMode(), 'netlify-blobs', 'Should auto-detect Netlify Blobs context');

    const totalSize = 4 * 1024 * 1024 + 500_000;
    const original = crypto.randomBytes(totalSize);
    const expectedHash = sha256(original);
    const chunkSize = SAFE_SERVERLESS_CHUNK_BYTES;
    const totalChunks = Math.ceil(totalSize / chunkSize);

    const session = await initUploadSession({
      ownerId: 'user_netlify_1',
      fileName: 'Institutional Orderflow Book.pdf',
      mimeType: 'application/pdf',
      totalSize,
      totalChunks,
      chunkSizeBytes: chunkSize,
    });
    assert.equal(session.storageMode, 'netlify-blobs');

    for (let i = 0; i < totalChunks; i++) {
      const slice = original.subarray(i * chunkSize, Math.min(totalSize, (i + 1) * chunkSize));
      const res = await saveUploadChunk({
        uploadId: session.uploadId,
        index: i,
        ownerId: 'user_netlify_1',
        data: slice,
      });
      assert.equal(res.storageMode, 'netlify-blobs');
    }

    assert.ok(backingMap.size >= totalChunks + 1, 'Meta + all chunks should live in Netlify Blobs');

    const materialized = await materializeUploadToTempFile({
      uploadId: session.uploadId,
      ownerId: 'user_netlify_1',
    });
    assert.equal(materialized.receivedBytes, totalSize);
    const assembled = fs.readFileSync(materialized.filePath);
    assert.equal(sha256(assembled), expectedHash, 'Netlify Blobs reassembled SHA-256 must match original');

    await materialized.cleanup();
    assert.equal(backingMap.size, 0, 'All Netlify Blobs keys for session must be deleted on cleanup');
    await cleanupUploadSession(session.uploadId);

    console.log('PASS: Netlify Blobs stateless multi-chunk upload, reassembly, SHA-256 integrity, and cleanup');
  } finally {
    globalThis.fetch = origFetch;
    if (prevEnv === undefined) {
      delete process.env.NETLIFY_BLOBS_CONTEXT;
    } else {
      process.env.NETLIFY_BLOBS_CONTEXT = prevEnv;
    }
  }
}

async function testLegacyUnrefreshed8MbClientOnDisk(): Promise<void> {
  // Simulates a browser tab that has not refreshed yet and still sends 8 MB chunks without totalChunks
  const legacyChunkSize = 8 * 1024 * 1024;
  const totalSize = 17 * 1024 * 1024 + 12_345; // 3 chunks: 8 MB + 8 MB + 1 MB
  const original = crypto.randomBytes(totalSize);
  const expectedHash = sha256(original);

  const session = await initUploadSession({
    ownerId: 'user_legacy_tab',
    fileName: 'Large Strategy Course.pdf',
    mimeType: 'application/pdf',
    totalSize,
  });
  assert.equal(session.storageMode, 'disk');

  for (let i = 0; i < 3; i++) {
    const slice = original.subarray(i * legacyChunkSize, Math.min(totalSize, (i + 1) * legacyChunkSize));
    const res = await saveUploadChunk({
      uploadId: session.uploadId,
      index: i,
      ownerId: 'user_legacy_tab',
      data: slice,
    });
    assert.equal(res.chunkBytes, slice.length);
  }

  const materialized = await materializeUploadToTempFile({
    uploadId: session.uploadId,
    ownerId: 'user_legacy_tab',
  });
  assert.equal(materialized.receivedBytes, totalSize);
  const assembled = fs.readFileSync(materialized.filePath);
  assert.equal(sha256(assembled), expectedHash, 'Legacy 8 MB client reassembled SHA-256 must match original');
  await materialized.cleanup();

  console.log('PASS: legacy unrefreshed 8 MB client backward-compatibility on disk store');
}

async function testDocumentSynthesisSanitizer(): Promise<void> {
  // Verify rich keyPoints, reasons, connections, and developedMarkdown generation
  const sanitized = sanitizeExtractedOutput(
    {
      document: {
        title: 'Institutional Supply & Demand Manual',
        summary: 'Explains how unmitigated supply and demand zones form after liquidity sweeps and impulsive displacement.',
        concepts: ['Liquidity Sweep', 'Displacement', 'Supply Zone', 'Demand Zone'],
        indicators: [],
        rulesSummary: 'Wait for HTF trend alignment, sweep of liquidity, displacement, and retest of origin zone.',
        keyPoints: [
          {
            point: 'Only trade fresh, unmitigated supply/demand zones',
            reason: 'Once price mitigates a zone, resting institutional orders are absorbed and subsequent retests have lower probability.',
            sourceCitation: 'Chapter 3, Page 42',
          },
          {
            point: 'Require impulsive departure (displacement) from the base',
            reason: 'Strong displacement confirms real orderflow imbalance rather than random consolidation.',
            sourceCitation: 'Chapter 4, Page 58',
          },
        ],
        connections: [
          {
            fromConcept: 'Liquidity Sweep',
            relationship: 'fuels',
            toConcept: 'Impulsive Displacement',
            explanation: 'Stop-hunt liquidity provides the counterparty volume institutions need to initiate an impulsive move away from the zone.',
            sourceCitation: 'Chapter 4, Page 61',
          },
        ],
        developedDocument: {
          title: 'Institutional Supply & Demand Field Guide',
          subtitle: 'Derived Points, Reasoning & Execution Connections',
          executiveSummary: 'A structured synthesis of institutional orderflow zones, sweep mechanics, and execution rules.',
          sections: [
            {
              heading: '1. Core Orderflow Mechanics',
              body: 'Supply and demand zones represent footprints where institutional order imbalances exceeded available resting liquidity.',
            },
          ],
        },
      },
      strategy: {
        name: 'Institutional S&D Pullback',
        methodology: 'Supply & Demand Price Action',
        timeframe: '15m',
        preferredSymbols: ['FX_IDC:EURUSD'],
        preferredSessions: ['london', 'new_york'],
        engineType: 'price_action',
        params: {
          fastPeriod: 12,
          slowPeriod: 26,
          rsiPeriod: 14,
          rsiOverbought: 70,
          rsiOversold: 30,
          stopLossAtrMult: 1.5,
          takeProfitRr: 2.5,
          riskPerTradePct: 1,
        },
        entryRules: ['Wait for sweep + displacement + retest of fresh demand/supply zone'],
        exitRules: ['Stop loss beyond zone edge; take profit at opposing structural swing'],
        description: 'Pure price-action supply and demand strategy.',
      },
    },
    'Fallback Title',
  );

  const report = sanitized.document.documentAnalysis;
  assert.ok(report, 'documentAnalysis must be populated');
  assert.equal(report.keyPoints.length, 2);
  assert.match(report.keyPoints[0].reason, /resting institutional orders/i);
  assert.equal(report.connections.length, 1);
  assert.equal(report.connections[0].fromConcept, 'Liquidity Sweep');
  assert.equal(report.connections[0].toConcept, 'Impulsive Displacement');
  assert.match(report.developedMarkdown, /# Institutional Supply & Demand Field Guide/);
  assert.match(report.developedMarkdown, /## Key Derived Points & Reasoning/);
  assert.match(report.developedMarkdown, /## Connections & Concept Relationships/);

  // Also test deterministic fallback when model omits keyPoints/connections/developedDocument
  const fallbackSanitized = sanitizeExtractedOutput(
    {
      document: {
        title: 'Market Structure Notes',
        summary: 'Summary of BOS and CHoCH mechanics.',
        concepts: ['Higher Highs', 'Break of Structure', 'Change of Character'],
        indicators: [],
        rulesSummary: 'Enter after CHoCH and pullback.',
      },
      strategy: {
        name: 'Structure Shift Strategy',
        methodology: 'Market Structure',
        timeframe: '1h',
        preferredSymbols: ['FX_IDC:GBPUSD'],
        preferredSessions: ['london'],
        engineType: 'price_action',
        params: {
          fastPeriod: 12,
          slowPeriod: 26,
          rsiPeriod: 14,
          rsiOverbought: 70,
          rsiOversold: 30,
          stopLossAtrMult: 1.5,
          takeProfitRr: 2,
          riskPerTradePct: 1,
        },
        entryRules: ['Wait for CHoCH then retest'],
        exitRules: ['SL below swing low'],
        description: 'Market structure shift model.',
      },
    },
    'Market Structure Notes',
  );
  assert.ok(fallbackSanitized.document.documentAnalysis, 'Fallback documentAnalysis must always be generated');
  assert.ok(fallbackSanitized.document.documentAnalysis.keyPoints.length >= 3, 'Fallback must synthesize keyPoints');
  assert.ok(fallbackSanitized.document.documentAnalysis.connections.length >= 2, 'Fallback must synthesize connections');
  assert.ok(fallbackSanitized.document.documentAnalysis.developedMarkdown.length > 150, 'Fallback must assemble developed Markdown');

  console.log('PASS: document synthesis (derived points, reasons, concept connections, and developed Markdown + fallback)');
}

async function main(): Promise<void> {
  await testDiskStoreEndToEnd();
  await testLegacyUnrefreshed8MbClientOnDisk();
  await testNetlifyBlobsStatelessStore();
  await testDocumentSynthesisSanitizer();
  console.log('ALL CHUNKED UPLOAD & DOCUMENT SYNTHESIS TESTS PASSED.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
