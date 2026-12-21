-- Olympus Development only: Founder-only read access to aggregate paper-trading activity.
-- The function returns no member email addresses or user IDs.
create or replace function public.olympus_founder_dashboard_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if auth.uid() is distinct from '6f984fc5-2d83-47e1-a739-7ae93adb5e44'::uuid then
    raise exception 'Founder access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'generated_at', now(),
    'paper_accounts', (select count(*) from public.olympus_paper_accounts),
    'paper_orders', (select count(*) from public.olympus_paper_orders),
    'open_orders', (select count(*) from public.olympus_paper_orders where order_status = 'open'),
    'paper_positions', (select count(*) from public.olympus_paper_positions),
    'ledger_entries', (select count(*) from public.olympus_paper_ledger),
    'paper_cash_cents', (select coalesce(sum(cash_balance_cents), 0) from public.olympus_paper_accounts),
    'recent_orders', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'market_symbol', market_symbol, 'side', side, 'quantity', quantity,
        'execution_price', execution_price, 'notional_cents', notional_cents,
        'order_status', order_status, 'execution_mode', execution_mode, 'created_at', created_at
      ) order by created_at desc), '[]'::jsonb)
      from (select market_symbol, side, quantity, execution_price, notional_cents,
                   order_status, execution_mode, created_at
            from public.olympus_paper_orders order by created_at desc limit 12) recent
    )
  );
end;
$function$;
revoke all on function public.olympus_founder_dashboard_snapshot() from public;
revoke all on function public.olympus_founder_dashboard_snapshot() from anon;
grant execute on function public.olympus_founder_dashboard_snapshot() to authenticated;
