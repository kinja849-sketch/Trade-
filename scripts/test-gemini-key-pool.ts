/**
 * Deterministic Verification Suite:
 * Collision-Free Dual-Key Gemini Failover Pool
 * - Timeout failover (primary -> fallback) performing the exact same task
 * - Token/quota exhaustion failover (fallback -> primary once cleared)
 * - Strict mutual exclusion under concurrent load (peakConcurrentSlots === 1, zero overlap)
 * - Zero secret leakage in pool status snapshots
 */
import assert from 'node:assert/strict';
import type { GoogleGenAI } from '@google/genai';
import {
  GeminiKeyPoolManager,
  classifyGeminiFailoverError,
} from '../server/geminiKeyPool';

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

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function main() {
  console.log('\n=== Collision-Free Dual-Key Gemini Failover Pool Tests ===');

  const prevPrimary = process.env.GEMINI_API_KEY;
  const prevFallback = process.env.GEMINI_API_KEY_FALLBACK;

  process.env.GEMINI_API_KEY = 'TEST_PRIMARY_KEY_1234567890';
  process.env.GEMINI_API_KEY_FALLBACK = 'TEST_FALLBACK_KEY_0987654321';

  try {
    await test('1. Timeout on primary key cleanly fails over to fallback key for the exact same task', async () => {
      const pool = new GeminiKeyPoolManager({
        clientFactory: (apiKey) => ({ __key: apiKey } as unknown as GoogleGenAI),
      });

      const executedOn: string[] = [];
      const result = await pool.executeWithFailover(
        async ({ slot }) => {
          executedOn.push(slot);
          if (slot === 'primary') {
            await sleep(80); // exceeds timeoutMs below
            return 'never';
          }
          return 'completed-same-task-on-fallback';
        },
        { timeoutMs: 25, label: 'chat-test' },
      );

      assert.equal(result, 'completed-same-task-on-fallback');
      assert.deepEqual(executedOn, ['primary', 'fallback']);
      const st = pool.getStatus();
      assert.equal(st.activeSlot, 'fallback');
      assert.equal(st.totalFailovers, 1);
      assert.equal(st.peakConcurrentSlots, 1);
      assert.ok(st.slots[0].cooldownRemainingMs > 0, 'Primary slot must be in cooldown after timeout');
      assert.equal(st.slots[1].cooldownRemainingMs, 0, 'Fallback slot must be healthy');
    });

    await test('2. Token/quota exhaustion (429) on active key clears and switches cleanly to standby key and back', async () => {
      const pool = new GeminiKeyPoolManager({
        clientFactory: (apiKey) => ({ __key: apiKey } as unknown as GoogleGenAI),
      });

      // Primary runs out of tokens -> switches to fallback
      const r1 = await pool.executeWithFailover(async ({ slot }) => {
        if (slot === 'primary') {
          throw new Error('429 RESOURCE_EXHAUSTED: tokens per minute quota exceeded');
        }
        return `ok:${slot}`;
      });
      assert.equal(r1, 'ok:fallback');
      assert.equal(pool.getStatus().activeSlot, 'fallback');

      // Subsequent task runs directly on fallback (primary still in cooldown, never touched)
      let touchedPrimary = false;
      const r2 = await pool.executeWithFailover(async ({ slot }) => {
        if (slot === 'primary') touchedPrimary = true;
        return `ok2:${slot}`;
      });
      assert.equal(r2, 'ok2:fallback');
      assert.equal(touchedPrimary, false);

      // Now fallback runs out of tokens -> switches cleanly back to primary!
      const r3 = await pool.executeWithFailover(async ({ slot }) => {
        if (slot === 'fallback') {
          throw new Error('429 RESOURCE_EXHAUSTED: quota limit reached');
        }
        return `ok3:${slot}`;
      });
      assert.equal(r3, 'ok3:primary');
      assert.equal(pool.getStatus().activeSlot, 'primary');
      assert.equal(pool.getStatus().peakConcurrentSlots, 1);
    });

    await test('3. Strict non-collision under concurrent storm (8 parallel tasks hitting 429 simultaneously never overlap keys)', async () => {
      const pool = new GeminiKeyPoolManager({
        clientFactory: (apiKey) => ({ __key: apiKey } as unknown as GoogleGenAI),
      });

      let activePrimary = 0;
      let activeFallback = 0;
      let collisionDetected = false;
      let primaryQuotaTripped = false;

      const tasks = Array.from({ length: 8 }, (_, idx) =>
        pool.executeWithFailover(async ({ slot }) => {
          if (slot === 'primary') activePrimary += 1;
          else activeFallback += 1;
          if (activePrimary > 0 && activeFallback > 0) {
            collisionDetected = true;
          }
          try {
            await sleep(15 + (idx % 3) * 10);
            if (slot === 'primary' && idx >= 2) {
              primaryQuotaTripped = true;
              throw new Error('429 RESOURCE_EXHAUSTED: rate limit exceeded');
            }
            if (slot === 'primary' && primaryQuotaTripped) {
              throw new Error('429 RESOURCE_EXHAUSTED: rate limit exceeded');
            }
            return `task-${idx}:${slot}`;
          } finally {
            if (slot === 'primary') activePrimary -= 1;
            else activeFallback -= 1;
          }
        }),
      );

      const results = await Promise.all(tasks);
      assert.equal(results.length, 8);
      assert.equal(collisionDetected, false, 'Primary and fallback keys MUST NEVER collide in flight');
      assert.equal(pool.getStatus().peakConcurrentSlots, 1, 'peakConcurrentSlots must strictly equal 1');
      assert.equal(pool.getStatus().activeSlot, 'fallback');
      assert.equal(pool.getStatus().totalFailovers, 1, 'Concurrent 429s must deduplicate into 1 atomic failover (no flip-flopping)');
    });

    await test('4. Non-failover errors (AbortError / 400 validation) do not switch keys and status never leaks raw keys', async () => {
      const pool = new GeminiKeyPoolManager({
        clientFactory: (apiKey) => ({ __key: apiKey } as unknown as GoogleGenAI),
      });

      const abortErr = new Error('INGESTION_CANCELLED');
      abortErr.name = 'AbortError';
      assert.equal(classifyGeminiFailoverError(abortErr), null);
      assert.equal(classifyGeminiFailoverError(new Error('400 INVALID_ARGUMENT: bad schema')), null);
      assert.equal(classifyGeminiFailoverError(new Error('429 RESOURCE_EXHAUSTED'))?.reason, 'quota_exhausted');
      assert.equal(classifyGeminiFailoverError(new Error('Request timed out after 22000ms'))?.reason, 'timeout');

      await assert.rejects(
        () =>
          pool.executeWithFailover(async () => {
            throw new Error('400 INVALID_ARGUMENT: bad prompt');
          }),
        /400 INVALID_ARGUMENT/,
      );
      const st = pool.getStatus();
      assert.equal(st.activeSlot, 'primary');
      assert.equal(st.totalFailovers, 0);

      const serialized = JSON.stringify(st);
      assert.ok(!serialized.includes('TEST_PRIMARY_KEY'), 'Status must never expose raw primary key');
      assert.ok(!serialized.includes('TEST_FALLBACK_KEY'), 'Status must never expose raw fallback key');
      assert.equal(st.totalKeys, 2);
    });
  } finally {
    if (prevPrimary === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevPrimary;
    if (prevFallback === undefined) delete process.env.GEMINI_API_KEY_FALLBACK;
    else process.env.GEMINI_API_KEY_FALLBACK = prevFallback;
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

main();
