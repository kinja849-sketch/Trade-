/**
 * Firestore-compatible data layer backed by Supabase Postgres.
 *
 * Exposes the subset of the `firebase/firestore` modular API this app uses
 * (doc, collection, query, where, orderBy, limit, getDoc(s), setDoc, updateDoc,
 * deleteDoc, writeBatch, runTransaction, onSnapshot, serverTimestamp) so the
 * existing persistence logic in firestoreStore.ts keeps working unchanged.
 *
 * Storage layout (see supabase/migrations): each former collection is a table
 * with columns (parent_id, id, owner_id, data jsonb, created_at, updated_at).
 * All writes go through the `fs_commit` RPC, which applies a list of operations
 * atomically inside one Postgres transaction with RLS enforced.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabaseAccessToken, supabase } from './supabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DocumentData = Record<string, any>;

const TOP_LEVEL_TABLES: Record<string, string> = {
  users: 'users',
  knowledgeDocs: 'knowledge_docs',
  traders: 'traders',
  strategies: 'strategies',
  trades: 'trades',
  backtests: 'backtests',
  chatMessages: 'chat_messages',
  watchlists: 'watchlists',
  alerts: 'alerts',
  behaviorProposals: 'behavior_proposals',
  workflowRuns: 'workflow_runs',
  knowledgeArtifacts: 'knowledge_artifacts',
  ingestionJobs: 'ingestion_jobs',
  evidenceCache: 'evidence_cache',
  paperTradingTasks: 'paper_trading_tasks',
  paperOrders: 'paper_orders',
  chartLayouts: 'chart_layouts',
  chartDrawings: 'chart_drawings',
  workspaceCommandAudit: 'workspace_command_audit',
};

const SUB_COLLECTION_TABLES: Record<string, string> = {
  'users/settings': 'user_settings',
  'users/behavior': 'user_behavior',
  'strategies/versions': 'strategy_versions',
  'strategies/corrections': 'strategy_corrections',
  'strategies/validations': 'strategy_validations',
  'strategies/audits': 'strategy_audits',
  'strategies/parityReports': 'strategy_parity_reports',
  'strategies/tvVerifications': 'strategy_tv_verifications',
  'strategies/artifacts': 'strategy_artifacts',
  'ingestionJobs/segments': 'ingestion_job_segments',
};

export interface Database {
  readonly kind: 'supabase';
}

export const db: Database = { kind: 'supabase' };

export class CollectionReference {
  readonly type = 'collection' as const;
  constructor(
    readonly table: string,
    readonly parentId: string,
    readonly path: string,
  ) {}
}

export class DocumentReference {
  readonly type = 'document' as const;
  constructor(
    readonly table: string,
    readonly parentId: string,
    readonly id: string,
    readonly path: string,
  ) {}
}

type Constraint =
  | { type: 'where'; field: string; op: WhereOp; value: unknown }
  | { type: 'orderBy'; field: string; direction: 'asc' | 'desc' }
  | { type: 'limit'; count: number };

type WhereOp = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in';

export class Query {
  readonly type = 'query' as const;
  constructor(
    readonly ref: CollectionReference,
    readonly constraints: Constraint[],
  ) {}
}

class ServerTimestampSentinel {
  readonly __serverTimestamp = true;
}

export class FirestoreCompatError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = 'FirestoreCompatError';
  }
}

function resolveCollection(segments: string[]): { table: string; parentId: string; path: string } {
  const clean = segments.map((s) => String(s));
  if (clean.some((s) => !s)) {
    throw new FirestoreCompatError(`Invalid path segment in "${clean.join('/')}"`, 'invalid-argument');
  }
  if (clean.length === 1) {
    const table = TOP_LEVEL_TABLES[clean[0]];
    if (!table) throw new FirestoreCompatError(`Unknown collection "${clean[0]}"`, 'invalid-argument');
    return { table, parentId: '', path: clean[0] };
  }
  if (clean.length === 3) {
    const table = SUB_COLLECTION_TABLES[`${clean[0]}/${clean[2]}`];
    if (!table) {
      throw new FirestoreCompatError(`Unknown sub-collection "${clean[0]}/*/${clean[2]}"`, 'invalid-argument');
    }
    return { table, parentId: clean[1], path: clean.join('/') };
  }
  throw new FirestoreCompatError(`Unsupported collection path "${clean.join('/')}"`, 'invalid-argument');
}

function autoId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  for (const b of bytes) out += chars[b % chars.length];
  return out;
}

export function collection(_db: Database, ...segments: string[]): CollectionReference {
  const { table, parentId, path } = resolveCollection(segments);
  return new CollectionReference(table, parentId, path);
}

export function doc(base: Database | CollectionReference, ...segments: string[]): DocumentReference {
  if (base instanceof CollectionReference) {
    const id = segments[0] ? String(segments[0]) : autoId();
    return new DocumentReference(base.table, base.parentId, id, `${base.path}/${id}`);
  }
  if (segments.length % 2 !== 0) {
    throw new FirestoreCompatError(`Invalid document path "${segments.join('/')}"`, 'invalid-argument');
  }
  const id = String(segments[segments.length - 1] || '');
  if (!id) throw new FirestoreCompatError('Document id is required', 'invalid-argument');
  const { table, parentId } = resolveCollection(segments.slice(0, -1));
  return new DocumentReference(table, parentId, id, segments.join('/'));
}

export function where(field: string, op: WhereOp, value: unknown): Constraint {
  return { type: 'where', field, op, value };
}

export function orderBy(field: string, direction: 'asc' | 'desc' = 'asc'): Constraint {
  return { type: 'orderBy', field, direction };
}

export function limit(count: number): Constraint {
  return { type: 'limit', count };
}

export function query(ref: CollectionReference | Query, ...constraints: Constraint[]): Query {
  if (ref instanceof Query) return new Query(ref.ref, [...ref.constraints, ...constraints]);
  return new Query(ref, constraints);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function serverTimestamp(): any {
  return new ServerTimestampSentinel();
}

// ---------------------------------------------------------------------------
// Snapshots
// ---------------------------------------------------------------------------

export class DocumentSnapshot<T extends DocumentData = DocumentData> {
  constructor(
    readonly ref: DocumentReference,
    private readonly payload: T | undefined,
  ) {}
  get id(): string {
    return this.ref.id;
  }
  exists(): boolean {
    return this.payload !== undefined;
  }
  data(): T {
    return (this.payload ? structuredClone(this.payload) : undefined) as T;
  }
  get(field: string): unknown {
    return this.payload?.[field];
  }
}

export class QueryDocumentSnapshot<T extends DocumentData = DocumentData> extends DocumentSnapshot<T> {
  override data(): T {
    return super.data();
  }
}

export class QuerySnapshot<T extends DocumentData = DocumentData> {
  constructor(readonly docs: QueryDocumentSnapshot<T>[]) {}
  get empty(): boolean {
    return this.docs.length === 0;
  }
  get size(): number {
    return this.docs.length;
  }
  forEach(cb: (d: QueryDocumentSnapshot<T>) => void): void {
    this.docs.forEach(cb);
  }
}

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

function serialize(value: unknown, nowIso: string): unknown {
  if (value instanceof ServerTimestampSentinel) return nowIso;
  if (value instanceof Date) return value.toISOString();
  if (value === undefined) return undefined;
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) return null;
    return value;
  }
  if (typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (Array.isArray(value)) return value.map((v) => serialize(v, nowIso) ?? null);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const s = serialize(v, nowIso);
    if (s !== undefined) out[k] = s;
  }
  return out;
}

function toPayload(data: DocumentData): DocumentData {
  return serialize(data, new Date().toISOString()) as DocumentData;
}

function mapError(error: { message?: string; code?: string; details?: string } | null, fallback: string): Error {
  if (!error) return new FirestoreCompatError(fallback, 'unknown');
  const code = String(error.code || '');
  let fsCode = 'unknown';
  if (code === '42501' || code === 'PGRST301' || /permission|row-level security|JWT/i.test(error.message || '')) {
    fsCode = 'permission-denied';
  } else if (code === 'P0002' || code === 'PGRST116') {
    fsCode = 'not-found';
  } else if (/fetch|network/i.test(error.message || '')) {
    fsCode = 'unavailable';
  }
  return new FirestoreCompatError(`${error.message || fallback}${error.details ? ` (${error.details})` : ''}`, fsCode);
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

function columnFor(field: string): string {
  if (field === 'ownerId') return 'owner_id';
  if (field === '__name__' || field === 'id') return 'id';
  return `data->>${field}`;
}

export async function getDoc(ref: DocumentReference): Promise<DocumentSnapshot> {
  const { data, error } = await supabase
    .from(ref.table)
    .select('data')
    .eq('parent_id', ref.parentId)
    .eq('id', ref.id)
    .maybeSingle();
  if (error) throw mapError(error, `Failed to read ${ref.path}`);
  return new DocumentSnapshot(ref, data ? ((data as { data: DocumentData }).data ?? {}) : undefined);
}

/** Supabase has no offline cache; this simply reads from the server. */
export const getDocFromCache = getDoc;
export const getDocFromServer = getDoc;

export async function getDocs(target: Query | CollectionReference): Promise<QuerySnapshot> {
  const q = target instanceof Query ? target : new Query(target, []);
  const ref = q.ref;
  let builder = supabase.from(ref.table).select('id, data').eq('parent_id', ref.parentId);

  for (const c of q.constraints) {
    if (c.type === 'where') {
      const col = columnFor(c.field);
      const isJson = col.startsWith('data->>');
      const val = (v: unknown) => (isJson && typeof v !== 'string' ? String(v) : v);
      switch (c.op) {
        case '==':
          builder = builder.eq(col, val(c.value) as string);
          break;
        case '!=':
          builder = builder.neq(col, val(c.value) as string);
          break;
        case '<':
          builder = builder.lt(col, val(c.value) as string);
          break;
        case '<=':
          builder = builder.lte(col, val(c.value) as string);
          break;
        case '>':
          builder = builder.gt(col, val(c.value) as string);
          break;
        case '>=':
          builder = builder.gte(col, val(c.value) as string);
          break;
        case 'in':
          builder = builder.in(col, (Array.isArray(c.value) ? c.value : [c.value]).map(val) as string[]);
          break;
      }
    }
  }
  for (const c of q.constraints) {
    if (c.type === 'orderBy') {
      builder = builder.order(columnFor(c.field), { ascending: c.direction === 'asc', nullsFirst: false });
    }
  }
  const lim = q.constraints.find((c) => c.type === 'limit') as { count: number } | undefined;
  if (lim) builder = builder.limit(lim.count);

  const { data, error } = await builder;
  if (error) throw mapError(error, `Failed to list ${ref.path}`);
  const rows = (data || []) as Array<{ id: string; data: DocumentData }>;
  return new QuerySnapshot(
    rows.map(
      (r) =>
        new QueryDocumentSnapshot(
          new DocumentReference(ref.table, ref.parentId, r.id, `${ref.path}/${r.id}`),
          r.data ?? {},
        ),
    ),
  );
}

// ---------------------------------------------------------------------------
// Writes (always atomic via fs_commit RPC)
// ---------------------------------------------------------------------------

type WriteOp = {
  kind: 'set' | 'merge' | 'update' | 'delete';
  table: string;
  parentId: string;
  id: string;
  data?: DocumentData;
};

function makeOp(kind: WriteOp['kind'], ref: DocumentReference, data?: DocumentData): WriteOp {
  return {
    kind,
    table: ref.table,
    parentId: ref.parentId,
    id: ref.id,
    ...(data ? { data: toPayload(data) } : {}),
  };
}

async function commitOps(ops: WriteOp[]): Promise<void> {
  if (ops.length === 0) return;
  const { error } = await supabase.rpc('fs_commit', { ops });
  if (error) throw mapError(error, 'Write failed');
}

export interface SetOptions {
  merge?: boolean;
}

export async function setDoc(ref: DocumentReference, data: DocumentData, options?: SetOptions): Promise<void> {
  await commitOps([makeOp(options?.merge ? 'merge' : 'set', ref, data)]);
}

export async function updateDoc(ref: DocumentReference, data: DocumentData): Promise<void> {
  await commitOps([makeOp('update', ref, data)]);
}

export async function deleteDoc(ref: DocumentReference): Promise<void> {
  await commitOps([makeOp('delete', ref)]);
}

export async function addDoc(ref: CollectionReference, data: DocumentData): Promise<DocumentReference> {
  const d = doc(ref);
  await setDoc(d, data);
  return d;
}

export interface WriteBatch {
  set(ref: DocumentReference, data: DocumentData, options?: SetOptions): WriteBatch;
  update(ref: DocumentReference, data: DocumentData): WriteBatch;
  delete(ref: DocumentReference): WriteBatch;
  commit(): Promise<void>;
}

export function writeBatch(_db: Database): WriteBatch {
  const ops: WriteOp[] = [];
  const batch: WriteBatch = {
    set(ref, data, options) {
      ops.push(makeOp(options?.merge ? 'merge' : 'set', ref, data));
      return batch;
    },
    update(ref, data) {
      ops.push(makeOp('update', ref, data));
      return batch;
    },
    delete(ref) {
      ops.push(makeOp('delete', ref));
      return batch;
    },
    commit() {
      return commitOps(ops.splice(0));
    },
  };
  return batch;
}

export interface Transaction {
  get(ref: DocumentReference): Promise<DocumentSnapshot>;
  set(ref: DocumentReference, data: DocumentData, options?: SetOptions): Transaction;
  update(ref: DocumentReference, data: DocumentData): Transaction;
  delete(ref: DocumentReference): Transaction;
}

/**
 * Reads execute immediately; all writes are buffered and committed atomically
 * in a single Postgres transaction when `fn` resolves.
 */
export async function runTransaction<T>(_db: Database, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const ops: WriteOp[] = [];
  const tx: Transaction = {
    get: (ref) => getDoc(ref),
    set(ref, data, options) {
      ops.push(makeOp(options?.merge ? 'merge' : 'set', ref, data));
      return tx;
    },
    update(ref, data) {
      ops.push(makeOp('update', ref, data));
      return tx;
    },
    delete(ref) {
      ops.push(makeOp('delete', ref));
      return tx;
    },
  };
  const result = await fn(tx);
  await commitOps(ops);
  return result;
}

// ---------------------------------------------------------------------------
// Live listeners (Supabase Realtime + refetch)
// ---------------------------------------------------------------------------

let channelCounter = 0;

export function onSnapshot(
  target: DocumentReference,
  next: (snap: DocumentSnapshot) => void,
  onError?: (err: Error) => void,
): () => void;
export function onSnapshot(
  target: Query | CollectionReference,
  next: (snap: QuerySnapshot) => void,
  onError?: (err: Error) => void,
): () => void;
export function onSnapshot(
  target: DocumentReference | Query | CollectionReference,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  next: (snap: any) => void,
  onError?: (err: Error) => void,
): () => void {
  let active = true;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let poll: ReturnType<typeof setInterval> | undefined;
  let channel: RealtimeChannel | null = null;

  const run = async () => {
    try {
      const snap = target instanceof DocumentReference ? await getDoc(target) : await getDocs(target);
      if (active) next(snap);
    } catch (err) {
      if (!active) return;
      if (onError) {
        try {
          onError(err instanceof Error ? err : new Error(String(err)));
        } catch (handlerErr) {
          console.error('[supabase] snapshot error handler threw:', handlerErr);
        }
      } else {
        console.error('[supabase] snapshot error:', err);
      }
    }
  };
  const schedule = () => {
    if (!active) return;
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(run, 120);
  };
  const startPolling = () => {
    if (!poll && active) poll = setInterval(run, 15_000);
  };

  void run();

  const table = target instanceof DocumentReference ? target.table : target instanceof Query ? target.ref.table : target.table;
  let filter: string | undefined;
  if (target instanceof DocumentReference) {
    filter = `id=eq.${target.id}`;
  } else {
    const q = target instanceof Query ? target : new Query(target, []);
    const owner = q.constraints.find((c) => c.type === 'where' && c.field === 'ownerId' && c.op === '==') as
      | { value: unknown }
      | undefined;
    if (owner) filter = `owner_id=eq.${String(owner.value)}`;
    else if (q.ref.parentId) filter = `parent_id=eq.${q.ref.parentId}`;
  }

  void (async () => {
    try {
      const token = await getSupabaseAccessToken();
      if (token) await supabase.realtime.setAuth(token);
      if (!active) return;
      channel = supabase
        .channel(`fs-${table}-${++channelCounter}`)
        .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, schedule)
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') startPolling();
        });
    } catch {
      startPolling();
    }
  })();

  const onFocus = () => schedule();
  if (typeof window !== 'undefined') window.addEventListener('focus', onFocus);

  return () => {
    active = false;
    if (debounce) clearTimeout(debounce);
    if (poll) clearInterval(poll);
    if (typeof window !== 'undefined') window.removeEventListener('focus', onFocus);
    if (channel) void supabase.removeChannel(channel);
  };
}
