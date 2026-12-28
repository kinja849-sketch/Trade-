-- =====================================================================
-- StratView: Firebase/Firestore -> Supabase Postgres migration
-- Auth: Clerk (Supabase third-party auth). The Clerk user id is read from
--       the verified session JWT via auth.jwt()->>'sub'.
--
-- Layout: every former Firestore collection is a table. Each row has
--   parent_id  text   -- id of the parent document for former sub-collections
--                        (e.g. strategy id for strategy_versions), '' for top-level
--   id         text   -- document id (kept identical to the old Firestore ids)
--   owner_id   text   -- Clerk user id; enforced by RLS
--   data       jsonb  -- full document payload (camelCase fields, as the app uses)
--   created_at / updated_at timestamptz
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helper: current Clerk user id
-- ---------------------------------------------------------------------
create or replace function public.requesting_user_id()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() ->> 'sub', '')
$$;

-- ---------------------------------------------------------------------
-- Generic table factory (used only by this migration)
-- ---------------------------------------------------------------------
create or replace function public._create_owned_doc_table(p_table text, p_comment text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute format($f$
    create table if not exists public.%1$I (
      parent_id  text        not null default '',
      id         text        not null check (char_length(id) between 1 and 160),
      owner_id   text        not null default public.requesting_user_id(),
      data       jsonb       not null default '{}'::jsonb,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      primary key (parent_id, id)
    )$f$, p_table);

  execute format('comment on table public.%I is %L', p_table, p_comment);
  execute format('create index if not exists %I on public.%I (owner_id)', p_table || '_owner_idx', p_table);
  execute format('create index if not exists %I on public.%I (owner_id, parent_id)', p_table || '_owner_parent_idx', p_table);
  execute format($f$create index if not exists %I on public.%I (owner_id, (data->>'createdAt'))$f$, p_table || '_created_idx', p_table);
  execute format($f$create index if not exists %I on public.%I (owner_id, (data->>'updatedAt'))$f$, p_table || '_updated_idx', p_table);

  -- Row Level Security: a user can only see and modify their own rows.
  execute format('alter table public.%I enable row level security', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_select_own', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_insert_own', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_update_own', p_table);
  execute format('drop policy if exists %I on public.%I', p_table || '_delete_own', p_table);
  execute format('create policy %I on public.%I for select to authenticated using (owner_id = (select public.requesting_user_id()))', p_table || '_select_own', p_table);
  execute format('create policy %I on public.%I for insert to authenticated with check (owner_id = (select public.requesting_user_id()))', p_table || '_insert_own', p_table);
  execute format('create policy %I on public.%I for update to authenticated using (owner_id = (select public.requesting_user_id())) with check (owner_id = (select public.requesting_user_id()))', p_table || '_update_own', p_table);
  execute format('create policy %I on public.%I for delete to authenticated using (owner_id = (select public.requesting_user_id()))', p_table || '_delete_own', p_table);

  execute format('revoke all on public.%I from anon', p_table);
  execute format('grant select, insert, update, delete on public.%I to authenticated', p_table);

  -- keep updated_at fresh
  execute format('drop trigger if exists %I on public.%I', p_table || '_touch', p_table);
  execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', p_table || '_touch', p_table);
end;
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.owner_id := old.owner_id; -- ownership can never be transferred
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Tables (Firestore path -> table)
-- ---------------------------------------------------------------------
select public._create_owned_doc_table('users',                    'users/{uid}: trader profile (id = Clerk user id)');
select public._create_owned_doc_table('user_settings',            'users/{uid}/settings/{id}: trading settings (parent_id = user id)');
select public._create_owned_doc_table('user_behavior',            'users/{uid}/behavior/{id}: adaptive behavior profile (parent_id = user id)');
select public._create_owned_doc_table('knowledge_docs',           'knowledgeDocs/{id}: analyzed PDFs, books, YouTube sources');
select public._create_owned_doc_table('traders',                  'traders/{id}: trader methodology profiles and glossaries');
select public._create_owned_doc_table('strategies',               'strategies/{id}: trading strategies');
select public._create_owned_doc_table('strategy_versions',        'strategies/{sid}/versions/{id}: immutable version snapshots');
select public._create_owned_doc_table('strategy_corrections',     'strategies/{sid}/corrections/{id}: revision audit trail');
select public._create_owned_doc_table('strategy_validations',     'strategies/{sid}/validations/{id}: validation gate history');
select public._create_owned_doc_table('strategy_audits',          'strategies/{sid}/audits/{id}: Pine code-to-spec audits');
select public._create_owned_doc_table('strategy_parity_reports',  'strategies/{sid}/parityReports/{id}: parity reports');
select public._create_owned_doc_table('strategy_tv_verifications','strategies/{sid}/tvVerifications/{id}: TradingView CSV verifications');
select public._create_owned_doc_table('strategy_artifacts',       'strategies/{sid}/artifacts/{id}: overflow artifact chunks');
select public._create_owned_doc_table('trades',                   'trades/{id}: paper trades');
select public._create_owned_doc_table('backtests',                'backtests/{id}: backtest runs');
select public._create_owned_doc_table('chat_messages',            'chatMessages/{id}: AI strategist chat history');
select public._create_owned_doc_table('watchlists',               'watchlists/{id}: custom watchlists');
select public._create_owned_doc_table('alerts',                   'alerts/{id}: price / indicator alerts');
select public._create_owned_doc_table('behavior_proposals',       'behaviorProposals/{id}: agent proposals awaiting approval');
select public._create_owned_doc_table('workflow_runs',            'workflowRuns/{id}: multi-agent orchestration runs');
select public._create_owned_doc_table('knowledge_artifacts',      'knowledgeArtifacts/{id}: chunked knowledge/evidence artifacts');
select public._create_owned_doc_table('ingestion_jobs',           'ingestionJobs/{id}: ingestion job mirror');
select public._create_owned_doc_table('ingestion_job_segments',   'ingestionJobs/{jid}/segments/{id}: segment checkpoints');
select public._create_owned_doc_table('evidence_cache',           'evidenceCache/{id}: source evidence cache index');

-- The users row id must be the caller's own Clerk id.
alter table public.users drop constraint if exists users_top_level;
alter table public.users add constraint users_top_level check (parent_id = '');
drop policy if exists users_insert_own on public.users;
create policy users_insert_own on public.users for insert to authenticated
  with check (owner_id = (select public.requesting_user_id()) and id = (select public.requesting_user_id()));

-- Handy typed views for the Supabase dashboard / SQL work
create or replace view public.v_strategies with (security_invoker = true) as
select id, owner_id,
       data->>'name'            as name,
       data->>'timeframe'       as timeframe,
       data->>'engineType'      as engine_type,
       data->>'approvalStatus'  as approval_status,
       (data->>'strategyVersion')::int as strategy_version,
       (data->>'isActive')::boolean   as is_active,
       created_at, updated_at
from public.strategies;

create or replace view public.v_trades with (security_invoker = true) as
select id, owner_id,
       data->>'symbol' as symbol, data->>'side' as side, data->>'status' as status,
       (data->>'entryPrice')::numeric as entry_price,
       (data->>'exitPrice')::numeric  as exit_price,
       (data->>'pnl')::numeric        as pnl,
       data->>'strategyName' as strategy_name,
       data->>'executedAt'   as executed_at
from public.trades;

-- ---------------------------------------------------------------------
-- Atomic multi-document commit (replaces Firestore writeBatch/runTransaction)
-- ops: [{ "kind": "set"|"merge"|"update"|"delete", "table": text,
--         "parentId": text, "id": text, "data": jsonb }]
-- SECURITY INVOKER -> all RLS policies still apply.
-- ---------------------------------------------------------------------
create or replace function public.fs_commit(ops jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  op jsonb;
  t text;
  pid text;
  did text;
  uid text := public.requesting_user_id();
  affected int;
  allowed text[] := array[
    'users','user_settings','user_behavior','knowledge_docs','traders','strategies',
    'strategy_versions','strategy_corrections','strategy_validations','strategy_audits',
    'strategy_parity_reports','strategy_tv_verifications','strategy_artifacts','trades',
    'backtests','chat_messages','watchlists','alerts','behavior_proposals','workflow_runs',
    'knowledge_artifacts','ingestion_jobs','ingestion_job_segments','evidence_cache'];
begin
  if uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if jsonb_typeof(ops) <> 'array' then
    raise exception 'ops must be a JSON array' using errcode = '22023';
  end if;

  for op in select value from jsonb_array_elements(ops) loop
    t   := op->>'table';
    pid := coalesce(op->>'parentId', '');
    did := op->>'id';
    if t is null or not (t = any(allowed)) then
      raise exception 'Unknown table: %', t using errcode = '42P01';
    end if;
    if did is null or did = '' then
      raise exception 'Document id is required' using errcode = '22023';
    end if;

    case op->>'kind'
      when 'set' then
        execute format(
          'insert into public.%I as x (parent_id, id, owner_id, data) values ($1, $2, $3, $4)
           on conflict (parent_id, id) do update set data = excluded.data', t)
        using pid, did, uid, coalesce(op->'data', '{}'::jsonb);
      when 'merge' then
        execute format(
          'insert into public.%I as x (parent_id, id, owner_id, data) values ($1, $2, $3, $4)
           on conflict (parent_id, id) do update set data = x.data || excluded.data', t)
        using pid, did, uid, coalesce(op->'data', '{}'::jsonb);
      when 'update' then
        execute format('update public.%I set data = data || $1 where parent_id = $2 and id = $3', t)
        using coalesce(op->'data', '{}'::jsonb), pid, did;
        get diagnostics affected = row_count;
        if affected = 0 then
          raise exception 'No document to update: %/%/%', t, pid, did using errcode = 'P0002';
        end if;
      when 'delete' then
        execute format('delete from public.%I where parent_id = $1 and id = $2', t) using pid, did;
      else
        raise exception 'Unknown op kind: %', op->>'kind' using errcode = '22023';
    end case;
  end loop;
end;
$$;

revoke all on function public.fs_commit(jsonb) from public, anon;
grant execute on function public.fs_commit(jsonb) to authenticated;

-- Cascade-delete child rows when a strategy / ingestion job is deleted
create or replace function public.cascade_delete_children()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_table_name = 'strategies' then
    delete from public.strategy_versions         where parent_id = old.id and owner_id = old.owner_id;
    delete from public.strategy_corrections      where parent_id = old.id and owner_id = old.owner_id;
    delete from public.strategy_validations      where parent_id = old.id and owner_id = old.owner_id;
    delete from public.strategy_audits           where parent_id = old.id and owner_id = old.owner_id;
    delete from public.strategy_parity_reports   where parent_id = old.id and owner_id = old.owner_id;
    delete from public.strategy_tv_verifications where parent_id = old.id and owner_id = old.owner_id;
    delete from public.strategy_artifacts        where parent_id = old.id and owner_id = old.owner_id;
  elsif tg_table_name = 'ingestion_jobs' then
    delete from public.ingestion_job_segments    where parent_id = old.id and owner_id = old.owner_id;
  end if;
  return old;
end;
$$;

drop trigger if exists strategies_cascade on public.strategies;
create trigger strategies_cascade after delete on public.strategies
  for each row execute function public.cascade_delete_children();
drop trigger if exists ingestion_jobs_cascade on public.ingestion_jobs;
create trigger ingestion_jobs_cascade after delete on public.ingestion_jobs
  for each row execute function public.cascade_delete_children();

-- ---------------------------------------------------------------------
-- Realtime (replaces Firestore onSnapshot)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array[
    'user_settings','user_behavior','knowledge_docs','traders','strategies','trades',
    'chat_messages','watchlists','alerts','behavior_proposals','workflow_runs','backtests','ingestion_jobs']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

drop function public._create_owned_doc_table(text, text);
