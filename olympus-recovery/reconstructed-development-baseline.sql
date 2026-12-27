-- RECONSTRUCTION BASELINE — NOT THE ORIGINAL HISTORICAL MIGRATION CHAIN.
-- Reconstructed on 2026-12-20 from the live Olympus Development PostgreSQL catalog.
-- Reference project: hcozvaoriwnepkymkhkx (Olympus Development).
-- This file is for disposable clean-database replay and independent review ONLY.
-- DO NOT apply to the existing Development or Production project.
-- Do not use this file to mark historical migration versions applied/reverted.
-- Original applied versions remain recorded separately in the recovery inventory.

begin;

create table public.olympus_paper_accounts (
  user_id uuid not null references auth.users(id) on delete cascade,
  starting_cash_cents bigint not null default 1000000
    constraint olympus_paper_accounts_starting_cash_cents_check check (starting_cash_cents >= 0),
  cash_balance_cents bigint not null default 1000000
    constraint olympus_paper_accounts_cash_balance_cents_check check (cash_balance_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint olympus_paper_accounts_pkey primary key (user_id)
);

create table public.olympus_paper_orders (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  market_symbol text not null
    constraint olympus_paper_orders_market_symbol_check check (market_symbol ~ '^[A-Z0-9]{2,12}$'),
  side text not null
    constraint olympus_paper_orders_side_check check (side in ('buy', 'sell')),
  quantity numeric not null
    constraint olympus_paper_orders_quantity_check check (quantity > 0),
  execution_price numeric not null
    constraint olympus_paper_orders_execution_price_check check (execution_price > 0),
  notional_cents bigint not null
    constraint olympus_paper_orders_notional_cents_check check (notional_cents > 0),
  order_status text not null default 'simulated'
    constraint olympus_paper_orders_order_status_check check (order_status in ('simulated', 'cancelled')),
  execution_mode text not null default 'paper'
    constraint olympus_paper_orders_execution_mode_check check (execution_mode = 'paper'),
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  constraint olympus_paper_orders_pkey primary key (id),
  constraint olympus_paper_orders_user_id_idempotency_key_key unique (user_id, idempotency_key)
);

create table public.olympus_paper_positions (
  user_id uuid not null references auth.users(id) on delete cascade,
  market_symbol text not null
    constraint olympus_paper_positions_market_symbol_check check (market_symbol ~ '^[A-Z0-9]{2,12}$'),
  quantity numeric not null default 0
    constraint olympus_paper_positions_quantity_check check (quantity >= 0),
  updated_at timestamptz not null default now(),
  constraint olympus_paper_positions_pkey primary key (user_id, market_symbol)
);

create table public.olympus_paper_ledger (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid null references public.olympus_paper_orders(id) on delete set null,
  entry_type text not null
    constraint olympus_paper_ledger_entry_type_check check (entry_type in ('paper_buy', 'paper_sell', 'paper_adjustment')),
  amount_cents bigint not null
    constraint olympus_paper_ledger_amount_cents_check check (amount_cents <> 0),
  note text null,
  created_at timestamptz not null default now(),
  constraint olympus_paper_ledger_pkey primary key (id)
);

create table public.olympus_quote_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  last_request_at timestamptz not null,
  constraint olympus_quote_rate_limits_pkey primary key (user_id)
);

create index olympus_paper_ledger_order_id_idx
  on public.olympus_paper_ledger using btree (order_id);
create index olympus_paper_ledger_user_id_idx
  on public.olympus_paper_ledger using btree (user_id);

alter table public.olympus_paper_accounts enable row level security;
alter table public.olympus_paper_orders enable row level security;
alter table public.olympus_paper_positions enable row level security;
alter table public.olympus_paper_ledger enable row level security;
alter table public.olympus_quote_rate_limits enable row level security;

create policy "Users can read own Olympus paper account"
  on public.olympus_paper_accounts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read own Olympus paper orders"
  on public.olympus_paper_orders for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read own Olympus paper positions"
  on public.olympus_paper_positions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can read own Olympus paper ledger"
  on public.olympus_paper_ledger for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.olympus_paper_accounts from public, anon, authenticated;
revoke all on table public.olympus_paper_orders from public, anon, authenticated;
revoke all on table public.olympus_paper_positions from public, anon, authenticated;
revoke all on table public.olympus_paper_ledger from public, anon, authenticated;
grant select on table public.olympus_paper_accounts to authenticated;
grant select on table public.olympus_paper_orders to authenticated;
grant select on table public.olympus_paper_positions to authenticated;
grant select on table public.olympus_paper_ledger to authenticated;

-- Match the live Supabase service_role table ACLs observed in Development.
grant all on table public.olympus_paper_accounts to service_role;
grant all on table public.olympus_paper_orders to service_role;
grant all on table public.olympus_paper_positions to service_role;
grant all on table public.olympus_paper_ledger to service_role;

revoke all on table public.olympus_quote_rate_limits from public, anon, authenticated;
grant all on table public.olympus_quote_rate_limits to service_role;

create or replace function public.olympus_consume_quote_rate_limit()
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_rows integer;
  v_user_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'authenticated user required' using errcode = '28000';
  end if;

  insert into public.olympus_quote_rate_limits (user_id, last_request_at)
  values (v_user_id, clock_timestamp())
  on conflict (user_id) do update
    set last_request_at = excluded.last_request_at
    where public.olympus_quote_rate_limits.last_request_at
      <= clock_timestamp() - interval '2200 milliseconds';

  get diagnostics v_rows = row_count;
  return v_rows = 1;
end;
$function$;

create or replace function public.olympus_execute_paper_order(
  p_market_symbol text,
  p_side text,
  p_quantity numeric,
  p_execution_price numeric,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid;
  v_cash bigint;
  v_notional_numeric numeric;
  v_notional bigint;
  v_order_id uuid;
  v_existing public.olympus_paper_orders%rowtype;
  v_position numeric;
  v_symbol text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  v_symbol := upper(trim(p_market_symbol));
  if v_symbol is null or v_symbol !~ '^[A-Z0-9]{2,12}$' then
    raise exception 'Invalid market symbol' using errcode = '22023';
  end if;
  if p_side is null or p_side not in ('buy','sell') then
    raise exception 'Side must be buy or sell' using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity::text in ('NaN','Infinity','-Infinity')
     or p_quantity <= 0 or p_quantity > 1000000000000 then
    raise exception 'Invalid quantity' using errcode = '22023';
  end if;
  if p_execution_price is null or p_execution_price::text in ('NaN','Infinity','-Infinity')
     or p_execution_price <= 0 or p_execution_price > 1000000000000 then
    raise exception 'Invalid execution price' using errcode = '22023';
  end if;
  if p_idempotency_key is null or length(p_idempotency_key) < 8 or length(p_idempotency_key) > 128 then
    raise exception 'Idempotency key must be 8 to 128 characters' using errcode = '22023';
  end if;

  v_notional_numeric := round(p_quantity * p_execution_price * 100);
  if v_notional_numeric <= 0 then
    raise exception 'Order notional is below one cent' using errcode = '22023';
  end if;
  if v_notional_numeric > 9223372036854775807::numeric then
    raise exception 'Order notional exceeds supported paper-ledger limit' using errcode = '22003';
  end if;
  v_notional := v_notional_numeric::bigint;

  insert into public.olympus_paper_accounts(user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select cash_balance_cents
    into v_cash
    from public.olympus_paper_accounts
   where user_id = v_user_id
   for update;

  select *
    into v_existing
    from public.olympus_paper_orders
   where user_id = v_user_id
     and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.market_symbol is distinct from v_symbol
       or v_existing.side is distinct from p_side
       or v_existing.quantity is distinct from p_quantity
       or v_existing.execution_price is distinct from p_execution_price then
      raise exception 'Idempotency key was already used for a different order'
        using errcode = '22023';
    end if;
    return jsonb_build_object(
      'order_id', v_existing.id,
      'status', v_existing.order_status,
      'execution_mode', v_existing.execution_mode,
      'duplicate', true,
      'cash_balance_cents', v_cash
    );
  end if;

  if p_side = 'buy' and v_notional > v_cash then
    raise exception 'Insufficient paper cash' using errcode = '22003';
  end if;

  if p_side = 'sell' then
    select quantity
      into v_position
      from public.olympus_paper_positions
     where user_id = v_user_id
       and market_symbol = v_symbol
     for update;
    if coalesce(v_position,0) < p_quantity then
      raise exception 'Insufficient paper position' using errcode = '22003';
    end if;
    if v_cash::numeric + v_notional_numeric > 9223372036854775807::numeric then
      raise exception 'Paper cash balance would exceed supported ledger limit'
        using errcode = '22003';
    end if;
  end if;

  insert into public.olympus_paper_orders(
    user_id, market_symbol, side, quantity, execution_price,
    notional_cents, order_status, execution_mode, idempotency_key
  )
  values (
    v_user_id, v_symbol, p_side, p_quantity, p_execution_price,
    v_notional, 'simulated', 'paper', p_idempotency_key
  )
  returning id into v_order_id;

  if p_side = 'buy' then
    update public.olympus_paper_accounts
       set cash_balance_cents = cash_balance_cents - v_notional,
           updated_at = now()
     where user_id = v_user_id
     returning cash_balance_cents into v_cash;

    insert into public.olympus_paper_positions(user_id, market_symbol, quantity, updated_at)
    values (v_user_id, v_symbol, p_quantity, now())
    on conflict (user_id, market_symbol)
    do update set quantity = public.olympus_paper_positions.quantity + excluded.quantity,
                  updated_at = now();

    insert into public.olympus_paper_ledger(user_id, order_id, entry_type, amount_cents, note)
    values (v_user_id, v_order_id, 'paper_buy', -v_notional, 'Sandbox paper buy');
  else
    update public.olympus_paper_accounts
       set cash_balance_cents = cash_balance_cents + v_notional,
           updated_at = now()
     where user_id = v_user_id
     returning cash_balance_cents into v_cash;

    update public.olympus_paper_positions
       set quantity = quantity - p_quantity,
           updated_at = now()
     where user_id = v_user_id
       and market_symbol = v_symbol;

    insert into public.olympus_paper_ledger(user_id, order_id, entry_type, amount_cents, note)
    values (v_user_id, v_order_id, 'paper_sell', v_notional, 'Sandbox paper sell');
  end if;

  return jsonb_build_object(
    'order_id', v_order_id,
    'status', 'simulated',
    'execution_mode', 'paper',
    'duplicate', false,
    'cash_balance_cents', v_cash,
    'notional_cents', v_notional,
    'market_symbol', v_symbol,
    'side', p_side,
    'quantity', p_quantity,
    'execution_price', p_execution_price
  );
end;
$function$;


create or replace function public.olympus_founder_dashboard_snapshot()
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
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
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'market_symbol', market_symbol,
            'side', side,
            'quantity', quantity,
            'execution_price', execution_price,
            'notional_cents', notional_cents,
            'order_status', order_status,
            'execution_mode', execution_mode,
            'created_at', created_at
          ) order by created_at desc
        ),
        '[]'::jsonb
      )
      from (
        select market_symbol, side, quantity, execution_price, notional_cents,
               order_status, execution_mode, created_at
        from public.olympus_paper_orders
        order by created_at desc
        limit 12
      ) recent
    )
  );
end;
$function$;

revoke all on function public.olympus_founder_dashboard_snapshot() from public, anon;
grant execute on function public.olympus_founder_dashboard_snapshot() to authenticated, service_role;

revoke all on function public.olympus_consume_quote_rate_limit() from public, anon;
grant execute on function public.olympus_consume_quote_rate_limit() to authenticated, service_role;
revoke all on function public.olympus_execute_paper_order(text,text,numeric,numeric,text) from public, anon;
grant execute on function public.olympus_execute_paper_order(text,text,numeric,numeric,text) to authenticated, service_role;

commit;

-- CI replay artifact rebased onto verified main after preserving the read-only SQL guard.
-- This file remains a reconstructed catalog baseline, not the recovered historical chain.
