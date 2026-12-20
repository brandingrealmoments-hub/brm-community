-- Olympus Development read-only verification
-- Target: Supabase project hcozvaoriwnepkymkhkx (Olympus Development) ONLY.
-- Run in the Supabase SQL Editor with an administrative connection.
-- This script performs SELECTs and transaction-local role/claim simulation only.
-- It does not insert, update, delete, alter, reset, or call state-changing RPCs.
-- Every transaction is explicitly rolled back.

-- 1. Owner visibility: the authenticated role should see only the current owner's rows.
begin;
select set_config(
  'request.jwt.claim.sub',
  (select user_id::text from public.olympus_paper_accounts order by user_id limit 1),
  true
);
set local role authenticated;
select
  'owner_visibility' as check_name,
  (select count(*) from public.olympus_paper_accounts) as visible_accounts,
  (select count(*) from public.olympus_paper_orders) as visible_orders,
  (select count(*) from public.olympus_paper_positions) as visible_positions,
  (select count(*) from public.olympus_paper_ledger) as visible_ledger;
rollback;

-- 2. Stranger isolation: a random UUID that is not an existing account should see zero rows.
begin;
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
set local role authenticated;
select
  'stranger_isolation' as check_name,
  (select count(*) from public.olympus_paper_accounts) as visible_accounts,
  (select count(*) from public.olympus_paper_orders) as visible_orders,
  (select count(*) from public.olympus_paper_positions) as visible_positions,
  (select count(*) from public.olympus_paper_ledger) as visible_ledger;
rollback;

-- 3. Anonymous access: table reads and both SECURITY DEFINER RPCs must be unavailable.
begin;
set local role anon;
select
  'anonymous_privileges' as check_name,
  has_table_privilege(current_user, 'public.olympus_paper_accounts', 'SELECT') as can_read_accounts,
  has_table_privilege(current_user, 'public.olympus_paper_orders', 'SELECT') as can_read_orders,
  has_function_privilege(current_user, 'public.olympus_execute_paper_order(text,text,numeric,numeric,text)', 'EXECUTE') as can_execute_paper_rpc,
  has_function_privilege(current_user, 'public.olympus_consume_quote_rate_limit()', 'EXECUTE') as can_execute_quote_rpc;
rollback;

-- 4. Authenticated privileges: no direct writes; approved RPCs remain executable.
begin;
set local role authenticated;
select
  'authenticated_privileges' as check_name,
  has_table_privilege(current_user, 'public.olympus_paper_accounts', 'INSERT') as direct_account_insert,
  has_table_privilege(current_user, 'public.olympus_paper_accounts', 'UPDATE') as direct_account_update,
  has_table_privilege(current_user, 'public.olympus_paper_orders', 'INSERT') as direct_order_insert,
  has_table_privilege(current_user, 'public.olympus_paper_orders', 'DELETE') as direct_order_delete,
  has_table_privilege(current_user, 'public.olympus_paper_positions', 'UPDATE') as direct_position_update,
  has_table_privilege(current_user, 'public.olympus_paper_ledger', 'INSERT') as direct_ledger_insert,
  has_function_privilege(current_user, 'public.olympus_execute_paper_order(text,text,numeric,numeric,text)', 'EXECUTE') as paper_rpc_execute,
  has_function_privilege(current_user, 'public.olympus_consume_quote_rate_limit()', 'EXECUTE') as quote_rpc_execute;
rollback;

-- 5. Paper-account reconciliation. Expected mismatch counts are zero.
with ledger_totals as (
  select user_id, sum(amount_cents)::numeric as ledger_net_cents
  from public.olympus_paper_ledger
  group by user_id
),
order_positions as (
  select user_id, market_symbol,
         sum(case when side = 'buy' then quantity else -quantity end) as net_order_quantity
  from public.olympus_paper_orders
  where order_status = 'simulated' and execution_mode = 'paper'
  group by user_id, market_symbol
)
select
  'cash_ledger_reconciliation' as check_name,
  count(*) filter (
    where a.cash_balance_cents::numeric <>
          a.starting_cash_cents::numeric + coalesce(l.ledger_net_cents, 0)
  ) as mismatch_count
from public.olympus_paper_accounts a
left join ledger_totals l on l.user_id = a.user_id;

with order_positions as (
  select user_id, market_symbol,
         sum(case when side = 'buy' then quantity else -quantity end) as net_order_quantity
  from public.olympus_paper_orders
  where order_status = 'simulated' and execution_mode = 'paper'
  group by user_id, market_symbol
)
select
  'position_order_reconciliation' as check_name,
  count(*) as mismatch_count
from public.olympus_paper_positions p
left join order_positions o
  on o.user_id = p.user_id and o.market_symbol = p.market_symbol
where p.quantity is distinct from coalesce(o.net_order_quantity, 0);

select
  'duplicate_idempotency_keys' as check_name,
  count(*) as duplicate_key_groups
from (
  select user_id, idempotency_key
  from public.olympus_paper_orders
  group by user_id, idempotency_key
  having count(*) > 1
) duplicates;

select
  'non_paper_or_invalid_orders' as check_name,
  count(*) as invalid_order_count
from public.olympus_paper_orders
where execution_mode <> 'paper'
   or order_status not in ('simulated', 'cancelled')
   or quantity <= 0
   or execution_price <= 0
   or notional_cents <= 0;

-- 6. Catalog integrity: all Olympus check/foreign-key/unique constraints must be validated.
select
  'unvalidated_constraints' as check_name,
  count(*) as unvalidated_count
from pg_constraint con
join pg_class c on c.oid = con.conrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname like 'olympus_%'
  and not con.convalidated;

-- 7. Function hardening: inspect fixed search_path and SECURITY DEFINER status.
select
  'function_security_configuration' as check_name,
  p.oid::regprocedure::text as function_signature,
  p.prosecdef as security_definer,
  p.proconfig as function_settings
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('olympus_consume_quote_rate_limit', 'olympus_execute_paper_order')
order by p.oid::regprocedure::text;

-- Interpretation:
-- Owner visibility should match owned rows; stranger visibility should be zero.
-- Anonymous privileges should all be false.
-- Authenticated direct-write privileges should all be false; the two RPC EXECUTE
-- privileges should be true by design.
-- Every reconciliation mismatch count and unvalidated constraint count should be zero.
-- This is an operational smoke check, not an independent security audit or launch approval.
