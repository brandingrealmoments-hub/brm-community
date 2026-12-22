-- Disposable PostgreSQL replay test for the Founder-only dashboard RPC.
-- Uses synthetic JWT subjects and rolls back all data changes.
begin;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $assert$
declare
  v_denied boolean := false;
begin
  begin
    perform public.olympus_founder_dashboard_snapshot();
  exception when sqlstate '42501' then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'Non-Founder unexpectedly accessed Founder dashboard snapshot';
  end if;
end;
$assert$;
reset role;

select set_config('request.jwt.claim.sub','6f984fc5-2d83-47e1-a739-7ae93adb5e44',true);
set local role authenticated;
do $assert$
declare
  v_snapshot jsonb;
begin
  v_snapshot := public.olympus_founder_dashboard_snapshot();
  if jsonb_typeof(v_snapshot) <> 'object'
     or not (v_snapshot ? 'paper_accounts')
     or not (v_snapshot ? 'paper_orders')
     or not (v_snapshot ? 'paper_cash_cents')
     or not (v_snapshot ? 'recent_orders') then
    raise exception 'Founder snapshot missing expected aggregate fields';
  end if;
  if v_snapshot ? 'user_id' or v_snapshot ? 'email' or v_snapshot ? 'account_ids' then
    raise exception 'Founder snapshot unexpectedly exposes member identifiers';
  end if;
end;
$assert$;
reset role;

rollback;
