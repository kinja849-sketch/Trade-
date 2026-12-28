-- =====================================================================
-- StratView Phase 4.2/4.3+ Hardening & Autonomous Tables Migration
--
-- Fixes identified in Supabase audit:
--   1. Scope PRIMARY KEY to (owner_id, parent_id, id) across all owned
--      tables so deterministic IDs (e.g. traders, evidence_cache) never
--      collide across different Clerk users.
--   2. Enforce immutability on `strategy_versions` (no UPDATE) and
--      terminal-state lock on closed `trades` (no UPDATE once CLOSED).
--   3. Add RLS-protected tables for server-side autonomous paper trading,
--      idempotent order lifecycle, TradingView-class chart layouts &
--      drawings, and AI workspace command auditing.
--   4. Update `public.fs_commit` to support the composite PK and new tables.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Migrate existing 24 tables to multi-tenant PK (owner_id, parent_id, id)
-- ---------------------------------------------------------------------
do $$
declare
  t text;
  pk_name text;
begin
  foreach t in array array[
    'users','user_settings','user_behavior','knowledge_docs','traders','strategies',
    'strategy_versions','strategy_corrections','strategy_validations','strategy_audits',
    'strategy_parity_reports','strategy_tv_verifications','strategy_artifacts','trades',
    'backtests','chat_messages','watchlists','alerts','behavior_proposals','workflow_runs',
    'knowledge_artifacts','ingestion_jobs','ingestion_job_segments','evidence_cache'
  ]
  loop
    select c.conname into pk_name
    from pg_constraint c
    join pg_class r on r.oid = c.conrelid
    join pg_namespace n on n.oid = r.relnamespace
    where n.nspname = 'public' and r.relname = t and c.contype = 'p';

    if pk_name is not null then
      execute format('alter table public.%I drop constraint %I', t, pk_name);
    end if;

    execute format('alter table public.%I add primary key (owner_id, parent_id, id)', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Immutability & Terminal Trade Lock Triggers
-- ---------------------------------------------------------------------
create or replace function public.prevent_strategy_version_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'strategy_versions records are immutable and cannot be updated'
    using errcode = '42501';
end;
$$;

drop trigger if exists strategy_versions_immutable on public.strategy_versions;
create trigger strategy_versions_immutable
  before update on public.strategy_versions
  for each row execute function public.prevent_strategy_version_mutation();

create or replace function public.prevent_closed_trade_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if upper(coalesce(old.data->>'status', '')) = 'CLOSED' then
    raise exception 'Closed trades are terminal and cannot be modified'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trades_terminal_lock on public.trades;
create trigger trades_terminal_lock
  before update on public.trades
  for each row execute function public.prevent_closed_trade_mutation();

-- ---------------------------------------------------------------------
-- 3. New Tables for Autonomous Paper Trading, Chart Persistence & AI Audit
-- ---------------------------------------------------------------------
create or replace function public._create_owned_doc_table_v2(p_table text, p_comment text)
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
      primary key (owner_id, parent_id, id)
    )$f$, p_table);

  execute format('comment on table public.%I is %L', p_table, p_comment);
  execute format('create index if not exists %I on public.%I (owner_id, parent_id)', p_table || '_owner_parent_idx', p_table);
  execute format($f$create index if not exists %I on public.%I (owner_id, (data->>'createdAt'))$f$, p_table || '_created_idx', p_table);
  execute format($f$create index if not exists %I on public.%I (owner_id, (data->>'updatedAt'))$f$, p_table || '_updated_idx', p_table);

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

  execute format('drop trigger if exists %I on public.%I', p_table || '_touch', p_table);
  execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_at()', p_table || '_touch', p_table);
end;
$$;

select public._create_owned_doc_table_v2('paper_trading_tasks',     'paperTradingTasks/{id}: server-side autonomous paper trading tasks');
select public._create_owned_doc_table_v2('paper_orders',            'paperOrders/{id}: idempotent simulated order/fill/position lifecycle');
select public._create_owned_doc_table_v2('chart_layouts',           'chartLayouts/{id}: TradingView-class multi-pane chart layouts & indicator presets');
select public._create_owned_doc_table_v2('chart_drawings',          'chartDrawings/{id}: owner-scoped persistent chart drawings & annotations');
select public._create_owned_doc_table_v2('workspace_command_audit', 'workspaceCommandAudit/{id}: immutable audit trail for AI workspace commands');

-- Audit trail records are append-only (no UPDATE)
drop trigger if exists workspace_command_audit_immutable on public.workspace_command_audit;
create trigger workspace_command_audit_immutable
  before update on public.workspace_command_audit
  for each row execute function public.prevent_strategy_version_mutation();

-- Helpful index for idempotent order deduplication per owner
create unique index if not exists paper_orders_owner_idempotency_uidx
  on public.paper_orders (owner_id, (data->>'idempotencyKey'))
  where (data->>'idempotencyKey') is not null;

-- Add new live tables to supabase_realtime
do $$
declare t text;
begin
  foreach t in array array['paper_trading_tasks','paper_orders','chart_layouts','chart_drawings']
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

drop function public._create_owned_doc_table_v2(text, text);

-- ---------------------------------------------------------------------
-- 4. Update public.fs_commit for composite PK (owner_id, parent_id, id)
--    and expanded allowlist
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
    'knowledge_artifacts','ingestion_jobs','ingestion_job_segments','evidence_cache',
    'paper_trading_tasks','paper_orders','chart_layouts','chart_drawings','workspace_command_audit'];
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
           on conflict (owner_id, parent_id, id) do update set data = excluded.data', t)
        using pid, did, uid, coalesce(op->'data', '{}'::jsonb);
      when 'merge' then
        execute format(
          'insert into public.%I as x (parent_id, id, owner_id, data) values ($1, $2, $3, $4)
           on conflict (owner_id, parent_id, id) do update set data = x.data || excluded.data', t)
        using pid, did, uid, coalesce(op->'data', '{}'::jsonb);
      when 'update' then
        execute format('update public.%I set data = data || $1 where owner_id = $2 and parent_id = $3 and id = $4', t)
        using coalesce(op->'data', '{}'::jsonb), uid, pid, did;
        get diagnostics affected = row_count;
        if affected = 0 then
          raise exception 'No document to update: %/%/%', t, pid, did using errcode = 'P0002';
        end if;
      when 'delete' then
        execute format('delete from public.%I where owner_id = $1 and parent_id = $2 and id = $3', t) using uid, pid, did;
      else
        raise exception 'Unknown op kind: %', op->>'kind' using errcode = '22023';
    end case;
  end loop;
end;
$$;

revoke all on function public.fs_commit(jsonb) from public, anon;
grant execute on function public.fs_commit(jsonb) to authenticated;
