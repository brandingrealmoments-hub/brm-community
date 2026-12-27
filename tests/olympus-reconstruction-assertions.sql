-- Disposable PostgreSQL replay assertions. Runs only in the GitHub Actions postgres:17 service.
-- All fixture and paper-trade data is rolled back at the end.
begin;

insert into public.olympus_paper_accounts(user_id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002');

insert into public.olympus_paper_orders
  (id,user_id,market_symbol,side,quantity,execution_price,notional_cents,order_status,execution_mode,idempotency_key)
values
  ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','ALPHA','buy',1,1,100,'simulated','paper','isolation-user-one'),
  ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','BRAVO','buy',2,2,400,'simulated','paper','isolation-user-two');

insert into public.olympus_paper_positions(user_id,market_symbol,quantity) values
  ('00000000-0000-4000-8000-000000000001','ALPHA',1),
  ('00000000-0000-4000-8000-000000000002','BRAVO',2);

insert into public.olympus_paper_ledger(user_id,order_id,entry_type,amount_cents,note) values
  ('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','paper_buy',-100,'isolation fixture'),
  ('00000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','paper_buy',-400,'isolation fixture');

-- Owner sees only their own records.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $assert$
begin
  if (select count(*) from public.olympus_paper_accounts) <> 1
     or (select count(*) from public.olympus_paper_orders) <> 1
     or (select count(*) from public.olympus_paper_positions) <> 1
     or (select count(*) from public.olympus_paper_ledger) <> 1
     or exists (select 1 from public.olympus_paper_orders where market_symbol <> 'ALPHA') then
    raise exception 'RLS owner isolation failed for first user across account, order, position, and ledger';
  end if;
end;
$assert$;
reset role;

-- Second owner sees only their own account.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $assert$
begin
  if (select count(*) from public.olympus_paper_accounts) <> 1
     or (select count(*) from public.olympus_paper_orders) <> 1
     or (select count(*) from public.olympus_paper_positions) <> 1
     or (select count(*) from public.olympus_paper_ledger) <> 1
     or exists (select 1 from public.olympus_paper_orders where market_symbol <> 'BRAVO') then
    raise exception 'RLS owner isolation failed for second user across account, order, position, and ledger';
  end if;
end;
$assert$;
reset role;

-- A stranger sees no paper rows.
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
set local role authenticated;
do $assert$
begin
  if (select count(*) from public.olympus_paper_accounts) <> 0
     or (select count(*) from public.olympus_paper_orders) <> 0
     or (select count(*) from public.olympus_paper_positions) <> 0
     or (select count(*) from public.olympus_paper_ledger) <> 0 then
    raise exception 'RLS stranger isolation failed';
  end if;
end;
$assert$;
reset role;

-- Privilege boundaries.
do $assert$
begin
  if has_table_privilege('anon','public.olympus_paper_accounts','SELECT')
     or has_table_privilege('anon','public.olympus_paper_orders','SELECT')
     or has_function_privilege('anon','public.olympus_execute_paper_order(text,text,numeric,numeric,text)','EXECUTE')
     or has_function_privilege('anon','public.olympus_consume_quote_rate_limit()','EXECUTE')
     or has_function_privilege('anon','public.olympus_founder_dashboard_snapshot()','EXECUTE')
     or has_table_privilege('anon','public.olympus_quote_rate_limits','SELECT')
     or has_table_privilege('authenticated','public.olympus_quote_rate_limits','SELECT')
     or has_table_privilege('authenticated','public.olympus_quote_rate_limits','INSERT')
     or has_table_privilege('authenticated','public.olympus_quote_rate_limits','UPDATE') then
    raise exception 'Anonymous access unexpectedly granted';
  end if;
  if has_table_privilege('authenticated','public.olympus_paper_accounts','INSERT')
     or has_table_privilege('authenticated','public.olympus_paper_accounts','UPDATE')
     or has_table_privilege('authenticated','public.olympus_paper_orders','INSERT')
     or has_table_privilege('authenticated','public.olympus_paper_positions','UPDATE')
     or has_table_privilege('authenticated','public.olympus_paper_ledger','INSERT') then
    raise exception 'Direct authenticated table write unexpectedly granted';
  end if;
  if not has_function_privilege('authenticated','public.olympus_execute_paper_order(text,text,numeric,numeric,text)','EXECUTE')
     or not has_function_privilege('authenticated','public.olympus_consume_quote_rate_limit()','EXECUTE')
     or not has_function_privilege('authenticated','public.olympus_founder_dashboard_snapshot()','EXECUTE') then
    raise exception 'Expected authenticated RPC grant missing';
  end if;
  if not exists (select 1 from pg_roles where rolname='service_role' and rolbypassrls) then
    raise exception 'service_role must retain BYPASSRLS in the disposable Supabase fixture';
  end if;
  if not has_table_privilege('service_role','public.olympus_paper_accounts','SELECT')
     or not has_table_privilege('service_role','public.olympus_paper_accounts','INSERT')
     or not has_table_privilege('service_role','public.olympus_paper_accounts','UPDATE')
     or not has_table_privilege('service_role','public.olympus_paper_accounts','DELETE')
     or not has_table_privilege('service_role','public.olympus_paper_orders','SELECT')
     or not has_table_privilege('service_role','public.olympus_paper_orders','INSERT')
     or not has_table_privilege('service_role','public.olympus_paper_orders','UPDATE')
     or not has_table_privilege('service_role','public.olympus_paper_orders','DELETE')
     or not has_table_privilege('service_role','public.olympus_paper_positions','SELECT')
     or not has_table_privilege('service_role','public.olympus_paper_positions','INSERT')
     or not has_table_privilege('service_role','public.olympus_paper_positions','UPDATE')
     or not has_table_privilege('service_role','public.olympus_paper_positions','DELETE')
     or not has_table_privilege('service_role','public.olympus_paper_ledger','SELECT')
     or not has_table_privilege('service_role','public.olympus_paper_ledger','INSERT')
     or not has_table_privilege('service_role','public.olympus_paper_ledger','UPDATE')
     or not has_table_privilege('service_role','public.olympus_paper_ledger','DELETE')
     or not has_table_privilege('service_role','public.olympus_quote_rate_limits','SELECT')
     or not has_table_privilege('service_role','public.olympus_quote_rate_limits','INSERT')
     or not has_table_privilege('service_role','public.olympus_quote_rate_limits','UPDATE')
     or not has_table_privilege('service_role','public.olympus_quote_rate_limits','DELETE') then
    raise exception 'service_role table privileges differ from the Development catalog';
  end if;
end;
$assert$;

-- Catalog invariants.
do $assert$
begin
  if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind='r' and c.relname like 'olympus_%' and c.relrowsecurity) <> 5 then
    raise exception 'Expected RLS on all five Olympus tables';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and tablename like 'olympus_%') <> 4 then
    raise exception 'Expected exactly four owner-scoped paper-table policies';
  end if;
  if (select count(*) from pg_constraint con join pg_class c on c.oid=con.conrelid
      join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname like 'olympus_%' and not con.convalidated) <> 0 then
    raise exception 'Unvalidated Olympus constraint found';
  end if;
  if (select count(*) from pg_index i join pg_class t on t.oid=i.indrelid
      join pg_namespace n on n.oid=t.relnamespace
      where n.nspname='public' and t.relname like 'olympus_%' and (not i.indisvalid or not i.indisready)) <> 0 then
    raise exception 'Invalid Olympus index found';
  end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname in ('olympus_consume_quote_rate_limit','olympus_execute_paper_order')
      and p.prosecdef and p.proconfig @> array['search_path=""']) <> 2 then
    raise exception 'Expected fixed empty search_path on both SECURITY DEFINER functions';
  end if;
end;
$assert$;


-- SECURITY DEFINER and RLS regression guard for the reconstructed Development contract.
do $security$
declare
  v_fn record;
  v_function_count integer := 0;
  v_policy_count integer;
  v_rls_count integer;
begin
  for v_fn in
    select p.oid, p.proname, p.proconfig, p.proacl, p.proowner,
           p.prosecdef, pg_get_userbyid(p.proowner) as owner_name
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in (
         'olympus_consume_quote_rate_limit',
         'olympus_execute_paper_order',
         'olympus_founder_dashboard_snapshot'
       )
  loop
    v_function_count := v_function_count + 1;
    if not v_fn.prosecdef then
      raise exception 'Expected SECURITY DEFINER on %', v_fn.proname;
    end if;
    if v_fn.owner_name <> 'postgres' then
      raise exception 'Unexpected SECURITY DEFINER owner for %: %', v_fn.proname, v_fn.owner_name;
    end if;
    if v_fn.proconfig is null
       or not exists (select 1 from unnest(v_fn.proconfig) setting where setting like 'search_path=%') then
      raise exception 'SECURITY DEFINER function % lacks a fixed search_path', v_fn.proname;
    end if;
    if v_fn.proname = 'olympus_founder_dashboard_snapshot' then
      if not (v_fn.proconfig @> array['search_path=pg_catalog, public']) then
        raise exception 'Founder snapshot search_path differs from reviewed baseline';
      end if;
    elsif not (v_fn.proconfig @> array['search_path=""']) then
      raise exception 'Paper/rate-limit function % must use an empty search_path', v_fn.proname;
    end if;
    if exists (
      select 1
        from aclexplode(coalesce(v_fn.proacl, acldefault('f', v_fn.proowner))) privilege
       where privilege.grantee = 0
         and privilege.privilege_type = 'EXECUTE'
    ) then
      raise exception 'PUBLIC can execute SECURITY DEFINER function %', v_fn.proname;
    end if;
  end loop;

  if v_function_count <> 3 then
    raise exception 'Expected exactly three reviewed Olympus SECURITY DEFINER functions; found %', v_function_count;
  end if;

  select count(*) into v_rls_count
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname in (
       'olympus_paper_accounts',
       'olympus_paper_orders',
       'olympus_paper_positions',
       'olympus_paper_ledger',
       'olympus_quote_rate_limits'
     )
     and c.relrowsecurity;
  if v_rls_count <> 5 then
    raise exception 'RLS must be enabled on all five Olympus paper/rate-limit tables';
  end if;

  select count(*) into v_policy_count
    from pg_policies
   where schemaname = 'public'
     and tablename in (
       'olympus_paper_accounts',
       'olympus_paper_orders',
       'olympus_paper_positions',
       'olympus_paper_ledger'
     )
     and cmd = 'SELECT'
     and 'authenticated' = any(roles)
     and position('auth.uid' in coalesce(qual, '')) > 0
     and position('user_id' in coalesce(qual, '')) > 0;
  if v_policy_count <> 4 then
    raise exception 'Expected four owner-scoped authenticated SELECT policies; found %', v_policy_count;
  end if;

  if exists (
    select 1 from pg_policies
     where schemaname = 'public'
       and tablename in (
         'olympus_paper_accounts',
         'olympus_paper_orders',
         'olympus_paper_positions',
         'olympus_paper_ledger'
       )
       and (cmd <> 'SELECT' or not ('authenticated' = any(roles)))
  ) then
    raise exception 'Unexpected write or non-authenticated policy on customer paper tables';
  end if;

  if exists (
    select 1 from pg_policies
     where schemaname = 'public'
       and tablename = 'olympus_quote_rate_limits'
  ) then
    raise exception 'Quote rate-limit table must remain without direct API policies';
  end if;
end;
$security$;

-- Founder dashboard RPC is callable only by the exact Founder subject, not by email/UI claims.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $founder_denied$
declare
  v_denied boolean := false;
begin
  begin
    perform public.olympus_founder_dashboard_snapshot();
  exception when sqlstate '42501' then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'Non-Founder authenticated user accessed Founder dashboard snapshot';
  end if;
end;
$founder_denied$;
reset role;

-- The Founder subject receives the aggregate snapshot, with no member email or account identifiers.
select set_config('request.jwt.claim.sub','6f984fc5-2d83-47e1-a739-7ae93adb5e44',true);
set local role authenticated;
do $founder_allowed$
declare
  v_snapshot jsonb;
begin
  v_snapshot := public.olympus_founder_dashboard_snapshot();
  if v_snapshot->>'paper_accounts' <> '2'
     or v_snapshot->>'paper_orders' <> '2'
     or v_snapshot->>'paper_positions' <> '2'
     or v_snapshot->>'ledger_entries' <> '2'
     or jsonb_array_length(v_snapshot->'recent_orders') <> 2
     or v_snapshot ? 'member_emails'
     or v_snapshot ? 'user_ids' then
    raise exception 'Founder snapshot aggregate or privacy contract failed';
  end if;
end;
$founder_allowed$;
reset role;

-- Authenticated RPCs must reject a signed-in role with no authenticated subject.
select set_config('request.jwt.claim.sub','',true);
set local role authenticated;
do $assert$
declare
  v_paper_rejected boolean := false;
  v_quote_rejected boolean := false;
begin
  begin
    perform public.olympus_execute_paper_order('NOAUTH','buy',1,0.01,'no-auth-paper-test');
  exception when sqlstate '28000' then v_paper_rejected := true;
  end;
  begin
    perform public.olympus_consume_quote_rate_limit();
  exception when sqlstate '28000' then v_quote_rejected := true;
  end;
  if not v_paper_rejected or not v_quote_rejected then
    raise exception 'An RPC accepted a missing authenticated identity';
  end if;
end;
$assert$;
reset role;

-- Authenticated paper RPC behavior. All mutations are rolled back below.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $paper$
declare
  v_symbol text := upper(substr(md5(clock_timestamp()::text),1,8));
  v_buy_key text;
  v_sell_key text;
  v_buy jsonb;
  v_buy_replay jsonb;
  v_sell jsonb;
  v_sell_replay jsonb;
  v_cash bigint;
  v_starting_cash bigint;
  v_position numeric;
  v_visible_orders integer;
  v_visible_ledger integer;
  v_reuse_rejected boolean := false;
  v_oversell_rejected boolean := false;
  v_insufficient_cash_rejected boolean := false;
  v_overflow_rejected boolean := false;
  v_subcent_rejected boolean := false;
  v_invalid_side_rejected boolean := false;
  v_first_limit boolean;
  v_second_limit boolean;
begin
  v_buy_key := 'replay-' || v_symbol || '-buy';
  v_sell_key := 'replay-' || v_symbol || '-sell';

  v_buy := public.olympus_execute_paper_order(v_symbol,'buy',1,0.01,v_buy_key);
  if coalesce((v_buy->>'duplicate')::boolean,true) then
    raise exception 'Initial buy incorrectly marked duplicate';
  end if;
  v_buy_replay := public.olympus_execute_paper_order(v_symbol,'buy',1,0.01,v_buy_key);
  if (v_buy_replay->>'duplicate')::boolean is distinct from true then
    raise exception 'Identical buy replay was not idempotent';
  end if;

  begin
    perform public.olympus_execute_paper_order(v_symbol,'buy',2,0.01,v_buy_key);
  exception when sqlstate '22023' then v_reuse_rejected := true;
  end;
  if not v_reuse_rejected then raise exception 'Mismatched idempotency-key reuse accepted'; end if;

  v_sell := public.olympus_execute_paper_order(v_symbol,'sell',1,0.01,v_sell_key);
  if coalesce((v_sell->>'duplicate')::boolean,true) then
    raise exception 'Initial sell incorrectly marked duplicate';
  end if;
  v_sell_replay := public.olympus_execute_paper_order(v_symbol,'sell',1,0.01,v_sell_key);
  if (v_sell_replay->>'duplicate')::boolean is distinct from true then
    raise exception 'Identical sell replay was not idempotent';
  end if;

  begin
    perform public.olympus_execute_paper_order(v_symbol,'sell',1,0.01,'replay-'||v_symbol||'-oversell');
  exception when sqlstate '22003' then v_oversell_rejected := true;
  end;
  if not v_oversell_rejected then raise exception 'Oversell accepted'; end if;

  begin
    perform public.olympus_execute_paper_order(v_symbol,'buy',1000000,1,'replay-'||v_symbol||'-nocash');
  exception when sqlstate '22003' then v_insufficient_cash_rejected := true;
  end;
  if not v_insufficient_cash_rejected then raise exception 'Insufficient-cash order accepted'; end if;

  begin
    perform public.olympus_execute_paper_order(v_symbol,'buy',1000000000000,1000000000000,'replay-'||v_symbol||'-overflow');
  exception when sqlstate '22003' then v_overflow_rejected := true;
  end;
  if not v_overflow_rejected then raise exception 'Overflowing notional accepted'; end if;

  begin
    perform public.olympus_execute_paper_order(v_symbol,'buy',0.00001,0.01,'replay-'||v_symbol||'-subcent');
  exception when sqlstate '22023' then v_subcent_rejected := true;
  end;
  if not v_subcent_rejected then raise exception 'Sub-cent notional accepted'; end if;

  begin
    perform public.olympus_execute_paper_order(v_symbol,'hold',1,1,'replay-'||v_symbol||'-side');
  exception when sqlstate '22023' then v_invalid_side_rejected := true;
  end;
  if not v_invalid_side_rejected then raise exception 'Invalid side accepted'; end if;

  select cash_balance_cents,starting_cash_cents
    into v_cash,v_starting_cash
    from public.olympus_paper_accounts where user_id=auth.uid();
  select quantity into v_position
    from public.olympus_paper_positions
   where user_id=auth.uid() and market_symbol=v_symbol;
  select count(*) into v_visible_orders
    from public.olympus_paper_orders
   where user_id=auth.uid() and market_symbol=v_symbol;
  select count(*) into v_visible_ledger
    from public.olympus_paper_ledger l
    join public.olympus_paper_orders o on o.id=l.order_id
   where l.user_id=auth.uid() and o.market_symbol=v_symbol;
  if v_cash is distinct from v_starting_cash or coalesce(v_position,0) <> 0 then
    raise exception 'Buy/sell round trip failed to restore cash and position';
  end if;
  if v_visible_orders <> 2 or v_visible_ledger <> 2 then
    raise exception 'Authenticated owner could not read their own orders and ledger rows';
  end if;

  v_first_limit := public.olympus_consume_quote_rate_limit();
  v_second_limit := public.olympus_consume_quote_rate_limit();
  if v_first_limit is distinct from true or v_second_limit is distinct from false then
    raise exception 'Quote rate limiter did not admit first call and reject immediate repeat';
  end if;
end;
$paper$;

rollback;
