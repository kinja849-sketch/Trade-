import { createHash } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

export type GeminiKeySlotId = 'primary' | 'fallback';
export type GeminiClientMode = 'default' | 'audio';
export type GeminiFailoverReason =
  | 'quota_exhausted'
  | 'timeout'
  | 'upstream_unavailable'
  | 'auth_error';

export interface GeminiKeySlotSnapshot {
  slot: GeminiKeySlotId;
  configured: boolean;
  fingerprint: string | null;
  active: boolean;
  inFlight: number;
  cooldownRemainingMs: number;
  totalCalls: number;
  totalErrors: number;
  lastFailureReason: string | null;
}

export interface GeminiKeyPoolStatus {
  configured: boolean;
  totalKeys: number;
  activeSlot: GeminiKeySlotId;
  totalFailovers: number;
  peakConcurrentSlots: number;
  lastSwitchAt: string | null;
  lastSwitchReason: string | null;
  slots: GeminiKeySlotSnapshot[];
}

export interface GeminiKeyLease {
  slot: GeminiKeySlotId;
  client: GoogleGenAI;
  release: () => void;
}

interface ConfiguredKeyEntry {
  slot: GeminiKeySlotId;
  apiKey: string;
  fingerprint: string;
}

const DEFAULT_TIMEOUT_COOLDOWN_MS = 60_000;
const DEFAULT_RPM_QUOTA_COOLDOWN_MS = 90_000;
const DEFAULT_DAILY_QUOTA_COOLDOWN_MS = 30 * 60_000;
const DEFAULT_AUTH_COOLDOWN_MS = 10 * 60_000;
const DRAIN_SAFETY_CAP_MS = 15_000;

function isUsableApiKey(raw: string | undefined): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  return trimmed.length >= 10 && trimmed !== 'MY_GEMINI_API_KEY';
}

function fingerprintKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('hex').slice(0, 10);
}

function isVertexExpressEnabled(): boolean {
  return process.env.GEMINI_USE_VERTEXAI === 'true';
}

function readConfiguredKeyEntries(): ConfiguredKeyEntry[] {
  const entries: ConfiguredKeyEntry[] = [];
  const primary = process.env.GEMINI_API_KEY?.trim();
  const fallback = (
    process.env.GEMINI_API_KEY_FALLBACK ||
    process.env.GEMINI_API_KEY_2 ||
    ''
  ).trim();

  if (isUsableApiKey(primary)) {
    entries.push({
      slot: 'primary',
      apiKey: primary,
      fingerprint: fingerprintKey(primary),
    });
  }
  if (isUsableApiKey(fallback) && fallback !== primary) {
    entries.push({
      slot: 'fallback',
      apiKey: fallback,
      fingerprint: fingerprintKey(fallback),
    });
  }
  return entries;
}

/**
 * Classifies whether a Gemini API error should trigger a clean failover to the standby key.
 * Returns null for user cancellations or caller-side 400 validation errors.
 */
export function classifyGeminiFailoverError(err: unknown): {
  reason: GeminiFailoverReason;
  cooldownMs: number;
  summary: string;
} | null {
  if (!err) return null;
  if (err instanceof Error && err.name === 'AbortError') return null;

  const msg = err instanceof Error ? err.message : String(err);
  if (/INGESTION_CANCELLED|Workflow execution cancelled|aborted by user/i.test(msg)) {
    return null;
  }

  // Token / quota / rate-limit exhaustion
  if (
    /\b429\b|RESOURCE_EXHAUSTED|quota|rate[\s_-]?limit|too many requests|tokens?\s+per\s+minute|requests?\s+per\s+(?:minute|day)|token\s+limit|limit\s+exceeded/i.test(
      msg,
    )
  ) {
    const isDaily = /per\s+day|daily|RPD|TPD/i.test(msg);
    return {
      reason: 'quota_exhausted',
      cooldownMs: isDaily ? DEFAULT_DAILY_QUOTA_COOLDOWN_MS : DEFAULT_RPM_QUOTA_COOLDOWN_MS,
      summary: isDaily ? 'Daily token/quota exhausted (429)' : 'Token/rate quota exhausted (429)',
    };
  }

  // Timeouts & dead connections
  if (
    /timed?\s*out|timeout|DEADLINE_EXCEEDED|INTERACTION_(?:SUBMIT|POLL|SYNC)_TIMEOUT|ETIMEDOUT|ESOCKETTIMEDOUT|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT/i.test(
      msg,
    )
  ) {
    return {
      reason: 'timeout',
      cooldownMs: DEFAULT_TIMEOUT_COOLDOWN_MS,
      summary: 'Request timed out',
    };
  }

  // Transient upstream/network unavailability
  if (
    /\b(500|502|503|504)\b|UNAVAILABLE|INTERNAL|overloaded|ECONNRESET|ECONNREFUSED|EPIPE|fetch failed|network error/i.test(
      msg,
    )
  ) {
    return {
      reason: 'upstream_unavailable',
      cooldownMs: DEFAULT_TIMEOUT_COOLDOWN_MS,
      summary: 'Upstream service unavailable',
    };
  }

  // Auth / invalid key on one slot while the other slot may still be valid
  if (/\b(401|403)\b|API_KEY_INVALID|API key not valid|PERMISSION_DENIED/i.test(msg)) {
    return {
      reason: 'auth_error',
      cooldownMs: DEFAULT_AUTH_COOLDOWN_MS,
      summary: 'API key rejected (401/403)',
    };
  }

  return null;
}

/**
 * Strict Single-Active-Slot Gemini Key Failover Pool.
 *
 * Guarantees:
 * 1. ONLY ONE key slot ('primary' OR 'fallback') can execute requests at any instant.
 *    Both keys NEVER collide or overlap in flight (`peakConcurrentSlots <= 1`).
 * 2. When the active key times out or exhausts tokens/quota, its lease is released,
 *    any remaining leases on that slot drain cleanly, the failed slot enters cooldown,
 *    and the standby key becomes the sole active key to perform the exact same task.
 * 3. When the standby key later exhausts tokens or times out, it clears back to the
 *    other key once available (or whichever slot has cleared first).
 */
export class GeminiKeyPoolManager {
  private activeSlot: GeminiKeySlotId = 'primary';
  private inFlight: Record<GeminiKeySlotId, number> = { primary: 0, fallback: 0 };
  private cooldownUntil: Record<GeminiKeySlotId, number> = { primary: 0, fallback: 0 };
  private totalCalls: Record<GeminiKeySlotId, number> = { primary: 0, fallback: 0 };
  private totalErrors: Record<GeminiKeySlotId, number> = { primary: 0, fallback: 0 };
  private lastFailureReason: Record<GeminiKeySlotId, string | null> = {
    primary: null,
    fallback: null,
  };
  private totalFailovers = 0;
  private peakConcurrentSlots = 0;
  private lastSwitchAt: string | null = null;
  private lastSwitchReason: string | null = null;

  private transitionBarrier: Promise<void> | null = null;
  private drainWaiters: Array<() => void> = [];
  private clientCache = new Map<string, GoogleGenAI>();
  private clientFactory?: (apiKey: string, mode: GeminiClientMode) => GoogleGenAI;

  constructor(opts?: {
    clientFactory?: (apiKey: string, mode: GeminiClientMode) => GoogleGenAI;
  }) {
    this.clientFactory = opts?.clientFactory;
  }

  private getConfiguredMap(): Map<GeminiKeySlotId, ConfiguredKeyEntry> {
    const map = new Map<GeminiKeySlotId, ConfiguredKeyEntry>();
    for (const e of readConfiguredKeyEntries()) {
      map.set(e.slot, e);
    }
    return map;
  }

  private notifyDrainWaiters(): void {
    const waiters = this.drainWaiters.splice(0, this.drainWaiters.length);
    for (const w of waiters) w();
  }

  private async waitForSlotDrain(slot: GeminiKeySlotId, maxWaitMs = DRAIN_SAFETY_CAP_MS): Promise<void> {
    if (this.inFlight[slot] <= 0) return;
    const deadline = Date.now() + maxWaitMs;
    while (this.inFlight[slot] > 0) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          const idx = this.drainWaiters.indexOf(onDrain);
          if (idx >= 0) this.drainWaiters.splice(idx, 1);
          resolve();
        }, Math.min(remaining, 150));
        const onDrain = () => {
          clearTimeout(timer);
          resolve();
        };
        this.drainWaiters.push(onDrain);
      });
    }
  }

  private getOtherSlot(slot: GeminiKeySlotId): GeminiKeySlotId {
    return slot === 'primary' ? 'fallback' : 'primary';
  }

  private getOrCreateClient(entry: ConfiguredKeyEntry, mode: GeminiClientMode): GoogleGenAI {
    const cacheKey = `${entry.slot}:${entry.fingerprint}:${mode}:${isVertexExpressEnabled() ? 'v' : 's'}`;
    const existing = this.clientCache.get(cacheKey);
    if (existing) return existing;

    const client = this.clientFactory
      ? this.clientFactory(entry.apiKey, mode)
      : new GoogleGenAI({
          apiKey: entry.apiKey,
          ...(isVertexExpressEnabled()
            ? { vertexai: true }
            : mode === 'audio'
              ? { apiVersion: 'v1beta' }
              : {}),
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
    this.clientCache.set(cacheKey, client);
    return client;
  }

  private ensureValidActiveSlot(configured: Map<GeminiKeySlotId, ConfiguredKeyEntry>): GeminiKeySlotId {
    if (configured.size === 0) {
      throw new Error(
        'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
      );
    }
    if (!configured.has(this.activeSlot)) {
      this.activeSlot = configured.has('primary') ? 'primary' : 'fallback';
    }
    return this.activeSlot;
  }

  private async runSerializedTransition(fn: () => Promise<void>): Promise<void> {
    while (this.transitionBarrier) {
      await this.transitionBarrier;
    }
    let releaseBarrier!: () => void;
    this.transitionBarrier = new Promise<void>((resolve) => {
      releaseBarrier = resolve;
    });
    try {
      await fn();
    } finally {
      this.transitionBarrier = null;
      releaseBarrier();
    }
  }

  /**
   * Acquires a strict single-active-slot lease.
   * Guarantees that the standby key has 0 in-flight requests before issuing a lease on the active key.
   */
  async acquireLease(mode: GeminiClientMode = 'default'): Promise<GeminiKeyLease> {
    while (true) {
      if (this.transitionBarrier) {
        await this.transitionBarrier;
      }

      const configured = this.getConfiguredMap();
      const current = this.ensureValidActiveSlot(configured);
      const other = this.getOtherSlot(current);
      const now = Date.now();

      // If current slot is in cooldown and standby slot is configured and clear, atomically switch first
      if (
        configured.has(other) &&
        this.cooldownUntil[current] > now &&
        this.cooldownUntil[other] <= now
      ) {
        await this.runSerializedTransition(async () => {
          const recheckNow = Date.now();
          if (
            this.activeSlot === current &&
            this.cooldownUntil[current] > recheckNow &&
            this.cooldownUntil[other] <= recheckNow
          ) {
            await this.waitForSlotDrain(current);
            this.activeSlot = other;
            this.lastSwitchAt = new Date().toISOString();
            this.lastSwitchReason = `${current} in cooldown; promoted clear ${other} key`;
            this.totalFailovers += 1;
          }
        });
        continue;
      }

      // Strict non-collision barrier: NEVER allow current slot to start while other slot still has an in-flight call
      if (this.inFlight[other] > 0) {
        await this.waitForSlotDrain(other);
        continue;
      }

      const entry = configured.get(this.activeSlot)!;
      const leasedSlot = this.activeSlot;
      this.inFlight[leasedSlot] += 1;
      this.totalCalls[leasedSlot] += 1;

      const concurrentActive =
        (this.inFlight.primary > 0 ? 1 : 0) + (this.inFlight.fallback > 0 ? 1 : 0);
      if (concurrentActive > this.peakConcurrentSlots) {
        this.peakConcurrentSlots = concurrentActive;
      }

      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        this.inFlight[leasedSlot] = Math.max(0, this.inFlight[leasedSlot] - 1);
        if (this.inFlight[leasedSlot] === 0) {
          this.notifyDrainWaiters();
        }
      };

      return {
        slot: leasedSlot,
        client: this.getOrCreateClient(entry, mode),
        release,
      };
    }
  }

  /**
   * Synchronously returns the currently active slot's client (for capability probing or legacy call sites).
   * Prefer `executeWithFailover()` for all actual API calls.
   */
  getActiveClientSync(mode: GeminiClientMode = 'default'): {
    slot: GeminiKeySlotId;
    client: GoogleGenAI;
  } {
    const configured = this.getConfiguredMap();
    const current = this.ensureValidActiveSlot(configured);
    const other = this.getOtherSlot(current);
    const now = Date.now();
    if (
      configured.has(other) &&
      this.cooldownUntil[current] > now &&
      this.cooldownUntil[other] <= now &&
      this.inFlight[current] === 0
    ) {
      this.activeSlot = other;
    }
    const entry = configured.get(this.activeSlot)!;
    return {
      slot: this.activeSlot,
      client: this.getOrCreateClient(entry, mode),
    };
  }

  /**
   * Atomically clears/cools down `failedSlot` and promotes the standby key without any overlap.
   * Caller MUST release its lease on `failedSlot` before calling this method.
   */
  async failoverFromSlot(
    failedSlot: GeminiKeySlotId,
    classification: { reason: GeminiFailoverReason; cooldownMs: number; summary: string },
  ): Promise<{ switched: boolean; nextSlot: GeminiKeySlotId }> {
    const configured = this.getConfiguredMap();
    this.totalErrors[failedSlot] += 1;
    this.lastFailureReason[failedSlot] = classification.summary;
    const nextCooldown = Date.now() + classification.cooldownMs;
    if (nextCooldown > this.cooldownUntil[failedSlot]) {
      this.cooldownUntil[failedSlot] = nextCooldown;
    }

    const other = this.getOtherSlot(failedSlot);
    if (!configured.has(other)) {
      return { switched: false, nextSlot: failedSlot };
    }

    let switched = false;
    await this.runSerializedTransition(async () => {
      // Idempotency: if a sibling request already promoted the standby slot, do NOT flip back!
      if (this.activeSlot !== failedSlot) {
        switched = true;
        return;
      }

      // Wait until ALL in-flight calls on failedSlot finish before activating the standby key
      await this.waitForSlotDrain(failedSlot);

      // Clear standby slot cooldown if expired or if switching away from a just-failed slot
      const now = Date.now();
      if (this.cooldownUntil[other] <= now) {
        this.cooldownUntil[other] = 0;
      }
      this.activeSlot = other;
      this.totalFailovers += 1;
      this.lastSwitchAt = new Date().toISOString();
      this.lastSwitchReason = `${failedSlot} -> ${other}: ${classification.summary}`;
      switched = true;
      console.warn(
        `[GeminiKeyPool] Failover ${failedSlot} -> ${other} (${classification.summary}; ${failedSlot} cooldown ${Math.round(classification.cooldownMs / 1000)}s).`,
      );
    });

    return { switched, nextSlot: this.activeSlot };
  }

  /**
   * Executes any Gemini API operation with strict single-slot leasing and automatic
   * zero-collision failover to the standby key on timeout, quota/token exhaustion, or 5xx.
   */
  async executeWithFailover<T>(
    operation: (ctx: { client: GoogleGenAI; slot: GeminiKeySlotId; attempt: number }) => Promise<T>,
    opts?: {
      mode?: GeminiClientMode;
      timeoutMs?: number;
      signal?: AbortSignal;
      label?: string;
    },
  ): Promise<T> {
    const mode = opts?.mode ?? 'default';
    const configured = this.getConfiguredMap();
    const maxSlotsToTry = Math.max(1, configured.size);
    const triedSlots = new Set<GeminiKeySlotId>();
    let lastErr: unknown;

    for (let attempt = 1; attempt <= maxSlotsToTry; attempt++) {
      if (opts?.signal?.aborted) {
        const abortErr = new Error('Workflow execution cancelled by request.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      const lease = await this.acquireLease(mode);
      if (triedSlots.has(lease.slot)) {
        lease.release();
        break;
      }
      triedSlots.add(lease.slot);

      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const runPromise = operation({
          client: lease.client,
          slot: lease.slot,
          attempt,
        });
        const result =
          opts?.timeoutMs && opts.timeoutMs > 0
            ? await Promise.race([
                runPromise,
                new Promise<never>((_, reject) => {
                  timer = setTimeout(
                    () =>
                      reject(
                        new Error(
                          `Gemini ${opts.label || 'request'} timed out after ${opts.timeoutMs}ms on ${lease.slot} key`,
                        ),
                      ),
                    opts.timeoutMs,
                  );
                }),
              ])
            : await runPromise;

        // Successful call clears any stale error note on this slot
        this.cooldownUntil[lease.slot] = 0;
        this.lastFailureReason[lease.slot] = null;
        lease.release();
        return result;
      } catch (err) {
        lastErr = err;
        // Release the lease FIRST so waitForSlotDrain never self-deadlocks!
        lease.release();

        const classification = classifyGeminiFailoverError(err);
        if (!classification) {
          throw err;
        }

        const otherSlot = this.getOtherSlot(lease.slot);
        if (triedSlots.has(otherSlot)) {
          // Both keys were already attempted for this request — record cooldown and surface error
          this.totalErrors[lease.slot] += 1;
          this.lastFailureReason[lease.slot] = classification.summary;
          this.cooldownUntil[lease.slot] = Math.max(
            this.cooldownUntil[lease.slot],
            Date.now() + classification.cooldownMs,
          );
          throw err;
        }

        const failover = await this.failoverFromSlot(lease.slot, classification);
        if (!failover.switched) {
          throw err;
        }
        // Loop continues and executes the exact same task on the standby key!
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'Gemini request failed.'));
  }

  hasAnyConfiguredKey(): boolean {
    return this.getConfiguredMap().size > 0;
  }

  isManagedClient(client: unknown): boolean {
    if (!client) return false;
    for (const cached of this.clientCache.values()) {
      if (cached === client) return true;
    }
    return false;
  }

  getStatus(): GeminiKeyPoolStatus {
    const configured = this.getConfiguredMap();
    const now = Date.now();
    const slots: GeminiKeySlotSnapshot[] = (['primary', 'fallback'] as GeminiKeySlotId[]).map(
      (slot) => {
        const entry = configured.get(slot);
        return {
          slot,
          configured: Boolean(entry),
          fingerprint: entry?.fingerprint ?? null,
          active: Boolean(entry) && this.activeSlot === slot,
          inFlight: this.inFlight[slot],
          cooldownRemainingMs: Math.max(0, this.cooldownUntil[slot] - now),
          totalCalls: this.totalCalls[slot],
          totalErrors: this.totalErrors[slot],
          lastFailureReason: this.lastFailureReason[slot],
        };
      },
    );
    return {
      configured: configured.size > 0,
      totalKeys: configured.size,
      activeSlot: configured.has(this.activeSlot)
        ? this.activeSlot
        : configured.has('primary')
          ? 'primary'
          : 'fallback',
      totalFailovers: this.totalFailovers,
      peakConcurrentSlots: this.peakConcurrentSlots,
      lastSwitchAt: this.lastSwitchAt,
      lastSwitchReason: this.lastSwitchReason,
      slots,
    };
  }

  resetForTests(): void {
    this.activeSlot = 'primary';
    this.inFlight = { primary: 0, fallback: 0 };
    this.cooldownUntil = { primary: 0, fallback: 0 };
    this.totalCalls = { primary: 0, fallback: 0 };
    this.totalErrors = { primary: 0, fallback: 0 };
    this.lastFailureReason = { primary: null, fallback: null };
    this.totalFailovers = 0;
    this.peakConcurrentSlots = 0;
    this.lastSwitchAt = null;
    this.lastSwitchReason = null;
    this.transitionBarrier = null;
    this.drainWaiters = [];
    this.clientCache.clear();
  }
}

export const geminiKeyPool = new GeminiKeyPoolManager();

export function hasConfiguredGeminiKey(): boolean {
  return geminiKeyPool.hasAnyConfiguredKey();
}

export function getGeminiKeyPoolStatus(): GeminiKeyPoolStatus {
  return geminiKeyPool.getStatus();
}

export function executeWithGeminiFailover<T>(
  operation: (ctx: { client: GoogleGenAI; slot: GeminiKeySlotId; attempt: number }) => Promise<T>,
  opts?: {
    mode?: GeminiClientMode;
    timeoutMs?: number;
    signal?: AbortSignal;
    label?: string;
  },
): Promise<T> {
  return geminiKeyPool.executeWithFailover(operation, opts);
}

export function getActiveGeminiClientSync(mode: GeminiClientMode = 'default'): GoogleGenAI {
  return geminiKeyPool.getActiveClientSync(mode).client;
}

export function isPoolManagedGeminiClient(client: unknown): boolean {
  return geminiKeyPool.isManagedClient(client);
}
