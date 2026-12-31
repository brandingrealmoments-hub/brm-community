-- Durable, per-user Olympus order ledger. Audit/persistence only; no wallet or RPC execution.
create table if not exists public.olympus_orders (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  context_digest_sha256 text not null check (context_digest_sha256 ~ '^[a-f0-9]{64}$'),
  state text not null default 'draft' check (state in
    ('draft','reviewed','approval_pending','signed_verified','submission_pending',
     'submitted','outcome_unknown','confirmed','failed','cancelled','expired')),
  version bigint not null default 0 check (version >= 0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  unique (user_id, idempotency_key),
  unique (id, user_id),
  check (length(idempotency_key) between 16 and 128)
);

create table if not exists public.olympus_order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null,
  expected_version bigint not null check (expected_version >= 0),
  resulting_version bigint not null check (resulting_version > 0),
  prior_state text not null,
  next_state text not null check (next_state in
    ('reviewed','approval_pending','signed_verified','submission_pending',
     'submitted','outcome_unknown','confirmed','failed','cancelled','expired')),
  evidence_kind text not null check (evidence_kind in
    ('review_record','verified_wallet_signature','rpc_submission_receipt',
     'ambiguous_submission_result','finalized_chain_observation','failure_observation',
     'cancellation_record','expiry_record')),
  evidence_digest_sha256 text not null check (evidence_digest_sha256 ~ '^[a-f0-9]{64}$'),
  context_digest_sha256 text not null check (context_digest_sha256 ~ '^[a-f0-9]{64}$'),
  occurred_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (order_id,user_id) references public.olympus_orders(id,user_id) on delete cascade,
  unique (user_id,event_id),
  unique (order_id,resulting_version)
);

create index if not exists olympus_orders_user_updated_idx
  on public.olympus_orders(user_id,updated_at desc);
create index if not exists olympus_order_events_order_idx
  on public.olympus_order_events(order_id,resulting_version);

alter table public.olympus_orders enable row level security;
alter table public.olympus_order_events enable row level security;
revoke all on public.olympus_orders, public.olympus_order_events from public, anon, authenticated;

create or replace function public.olympus_create_order(
  p_order_id uuid, p_idempotency_key text, p_context_digest_sha256 text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid; v_row public.olympus_orders%rowtype;
begin
  v_user := auth.uid();
  if v_user is null then raise exception 'authenticated user required' using errcode='28000'; end if;
  if p_order_id is null or p_idempotency_key is null or length(p_idempotency_key) not between 16 and 128
     or p_context_digest_sha256 is null or p_context_digest_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid order creation input' using errcode='22023';
  end if;
  insert into public.olympus_orders(id,user_id,idempotency_key,context_digest_sha256)
  values(p_order_id,v_user,p_idempotency_key,p_context_digest_sha256)
  on conflict(user_id,idempotency_key) do nothing;
  select * into v_row from public.olympus_orders
   where user_id=v_user and idempotency_key=p_idempotency_key for update;
  if v_row.context_digest_sha256 <> p_context_digest_sha256 then
    raise exception 'idempotency key reused with different immutable context' using errcode='23505';
  end if;
  return jsonb_build_object('ok',true,'duplicate',(v_row.id<>p_order_id),
    'order_id',v_row.id,'state',v_row.state,'version',v_row.version,
    'audit_only',true,'evidence_verified',false,'submission_authorized',false);
end;
$$;

create or replace function public.olympus_append_order_event(
  p_order_id uuid, p_event_id uuid, p_expected_version bigint,
  p_next_state text, p_evidence_kind text, p_evidence_digest_sha256 text,
  p_context_digest_sha256 text, p_occurred_at timestamptz
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid; v_order public.olympus_orders%rowtype;
  v_existing public.olympus_order_events%rowtype;
  v_allowed boolean := false;
begin
  v_user := auth.uid();
  if v_user is null then raise exception 'authenticated user required' using errcode='28000'; end if;
  if p_event_id is null or p_order_id is null or p_expected_version is null or p_expected_version < 0
     or p_occurred_at is null or p_evidence_digest_sha256 is null
     or p_evidence_digest_sha256 !~ '^[a-f0-9]{64}$'
     or p_context_digest_sha256 is null or p_context_digest_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid order event input' using errcode='22023';
  end if;
  select * into v_order from public.olympus_orders
   where id=p_order_id and user_id=v_user for update;
  if not found then raise exception 'order not found' using errcode='P0002'; end if;

  select * into v_existing from public.olympus_order_events
   where user_id=v_user and event_id=p_event_id;
  if found then
    if v_existing.order_id<>p_order_id or v_existing.next_state<>p_next_state
       or v_existing.evidence_digest_sha256<>p_evidence_digest_sha256 then
      raise exception 'event id reused with different payload' using errcode='23505';
    end if;
    return jsonb_build_object('ok',true,'duplicate',true,'order_id',p_order_id,
      'state',v_order.state,'version',v_order.version,'audit_only',true);
  end if;

  if v_order.version<>p_expected_version then
    raise exception 'order version conflict' using errcode='40001';
  end if;
  if v_order.context_digest_sha256<>p_context_digest_sha256 then
    raise exception 'immutable order context changed' using errcode='22023';
  end if;
  if p_occurred_at < v_order.created_at then
    raise exception 'event timestamp predates order' using errcode='22007';
  end if;

  v_allowed := case v_order.state
    when 'draft' then p_next_state in ('reviewed','cancelled','expired')
    when 'reviewed' then p_next_state in ('approval_pending','cancelled','expired')
    when 'approval_pending' then p_next_state in ('signed_verified','cancelled','expired')
    when 'signed_verified' then p_next_state in ('submission_pending','cancelled','expired')
    when 'submission_pending' then p_next_state in ('submitted','outcome_unknown','failed')
    when 'submitted' then p_next_state in ('confirmed','outcome_unknown','failed')
    when 'outcome_unknown' then p_next_state in ('submitted','confirmed','failed')
    else false end;
  if not v_allowed then raise exception 'illegal order state transition' using errcode='22023'; end if;

  if p_next_state='signed_verified' and p_evidence_kind<>'verified_wallet_signature' then
    raise exception 'verified signature evidence reference required' using errcode='22023'; end if;
  if p_next_state='submitted' and p_evidence_kind<>'rpc_submission_receipt' then
    raise exception 'submission receipt reference required' using errcode='22023'; end if;
  if p_next_state='outcome_unknown' and p_evidence_kind<>'ambiguous_submission_result' then
    raise exception 'ambiguous submission evidence reference required' using errcode='22023'; end if;
  if p_next_state='confirmed' and p_evidence_kind<>'finalized_chain_observation' then
    raise exception 'finalized chain observation reference required' using errcode='22023'; end if;
  if p_next_state='failed' and p_evidence_kind<>'failure_observation' then
    raise exception 'failure evidence reference required' using errcode='22023'; end if;
  if p_next_state='cancelled' and p_evidence_kind<>'cancellation_record' then
    raise exception 'cancellation evidence reference required' using errcode='22023'; end if;
  if p_next_state='expired' and p_evidence_kind<>'expiry_record' then
    raise exception 'expiry evidence reference required' using errcode='22023'; end if;

  insert into public.olympus_order_events(order_id,user_id,event_id,expected_version,
    resulting_version,prior_state,next_state,evidence_kind,evidence_digest_sha256,
    context_digest_sha256,occurred_at)
  values(p_order_id,v_user,p_event_id,p_expected_version,p_expected_version+1,
    v_order.state,p_next_state,p_evidence_kind,p_evidence_digest_sha256,
    p_context_digest_sha256,p_occurred_at);
  update public.olympus_orders set state=p_next_state,version=version+1,updated_at=clock_timestamp()
   where id=p_order_id and user_id=v_user;
  return jsonb_build_object('ok',true,'duplicate',false,'order_id',p_order_id,
    'state',p_next_state,'version',p_expected_version+1,'audit_only',true,
    'evidence_cryptographically_verified',false,'submission_authorized',false,
    'settlement_authorized',false);
end;
$$;

revoke all on function public.olympus_create_order(uuid,text,text) from public, anon;
revoke all on function public.olympus_append_order_event(uuid,uuid,bigint,text,text,text,text,timestamptz) from public, anon;
grant execute on function public.olympus_create_order(uuid,text,text) to authenticated;
grant execute on function public.olympus_append_order_event(uuid,uuid,bigint,text,text,text,text,timestamptz) to authenticated;
