-- Append-only submission attempt and RPC observation ledger; never broadcasts transactions.
create table if not exists public.olympus_submission_attempts (
  id bigint generated always as identity primary key,
  order_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempt_id uuid not null,
  transaction_signature text not null unique check (transaction_signature ~ '^[1-9A-HJ-NP-Za-km-z]{86,90}$'),
  message_digest_sha256 text not null check (message_digest_sha256 ~ '^[a-f0-9]{64}$'),
  signed_transaction_digest_sha256 text not null check (signed_transaction_digest_sha256 ~ '^[a-f0-9]{64}$'),
  recent_blockhash text not null check (recent_blockhash ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'),
  last_valid_block_height bigint not null check (last_valid_block_height >= 0),
  context_digest_sha256 text not null check (context_digest_sha256 ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (order_id,user_id) references public.olympus_orders(id,user_id) on delete cascade,
  unique (user_id,attempt_id),
  unique (id,order_id,user_id)
);

create table if not exists public.olympus_submission_observations (
  id bigint generated always as identity primary key,
  attempt_id bigint not null,
  order_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  observation_id uuid not null,
  observed_status text not null check (observed_status in ('processed','confirmed','finalized','not_found','rpc_error','chain_error')),
  commitment text not null check (commitment in ('processed','confirmed','finalized')),
  rpc_provider_id text not null check (length(rpc_provider_id) between 1 and 128
    and rpc_provider_id=btrim(rpc_provider_id) and rpc_provider_id !~ '[[:cntrl:]]'),
  observed_slot bigint check (observed_slot is null or observed_slot >= 0),
  error_digest_sha256 text check (error_digest_sha256 is null or error_digest_sha256 ~ '^[a-f0-9]{64}$'),
  observation_digest_sha256 text not null check (observation_digest_sha256 ~ '^[a-f0-9]{64}$'),
  observed_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (attempt_id,order_id,user_id)
    references public.olympus_submission_attempts(id,order_id,user_id) on delete cascade,
  unique (user_id,observation_id),
  check ((observed_status='finalized' and commitment='finalized' and observed_slot is not null)
      or (observed_status='confirmed' and commitment in ('confirmed','finalized') and observed_slot is not null)
      or (observed_status='processed' and commitment='processed' and observed_slot is not null)
      or observed_status not in ('processed','confirmed','finalized')),
  check ((observed_status in ('processed','confirmed') and observed_slot is not null)
      or observed_status not in ('processed','confirmed'))
);

create index if not exists olympus_submission_attempts_order_idx
  on public.olympus_submission_attempts(order_id,created_at);
create index if not exists olympus_submission_observations_attempt_idx
  on public.olympus_submission_observations(attempt_id,created_at desc);

alter table public.olympus_submission_attempts enable row level security;
alter table public.olympus_submission_observations enable row level security;
revoke all on public.olympus_submission_attempts, public.olympus_submission_observations from public, anon, authenticated;

create or replace function public.olympus_begin_submission_attempt(
  p_order_id uuid,p_attempt_id uuid,p_transaction_signature text,
  p_message_digest_sha256 text,p_signed_transaction_digest_sha256 text,
  p_recent_blockhash text,p_last_valid_block_height bigint,p_context_digest_sha256 text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid; v_order public.olympus_orders%rowtype; v_attempt public.olympus_submission_attempts%rowtype; v_inserted integer;
begin
 v_user:=auth.uid();
 if v_user is null then raise exception 'authenticated user required' using errcode='28000'; end if;
 if p_order_id is null or p_attempt_id is null
    or p_transaction_signature is null or p_transaction_signature !~ '^[1-9A-HJ-NP-Za-km-z]{86,90}$'
    or p_message_digest_sha256 is null or p_message_digest_sha256 !~ '^[a-f0-9]{64}$'
    or p_signed_transaction_digest_sha256 is null or p_signed_transaction_digest_sha256 !~ '^[a-f0-9]{64}$'
    or p_recent_blockhash is null or p_recent_blockhash !~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'
    or p_last_valid_block_height is null or p_last_valid_block_height<0
    or p_context_digest_sha256 is null or p_context_digest_sha256 !~ '^[a-f0-9]{64}$' then
   raise exception 'invalid submission attempt input' using errcode='22023';
 end if;
 select * into v_order from public.olympus_orders where id=p_order_id and user_id=v_user for update;
 if not found then raise exception 'order not found' using errcode='P0002'; end if;
 if v_order.state<>'submission_pending' then raise exception 'order is not submission_pending' using errcode='22023'; end if;
 if v_order.context_digest_sha256<>p_context_digest_sha256 then raise exception 'order context mismatch' using errcode='22023'; end if;
 insert into public.olympus_submission_attempts(order_id,user_id,attempt_id,transaction_signature,
  message_digest_sha256,signed_transaction_digest_sha256,recent_blockhash,last_valid_block_height,context_digest_sha256)
 values(p_order_id,v_user,p_attempt_id,p_transaction_signature,p_message_digest_sha256,
  p_signed_transaction_digest_sha256,p_recent_blockhash,p_last_valid_block_height,p_context_digest_sha256)
 on conflict(user_id,attempt_id) do nothing;
 get diagnostics v_inserted = row_count;
 select * into v_attempt from public.olympus_submission_attempts
  where user_id=v_user and attempt_id=p_attempt_id for update;
 if v_attempt.order_id<>p_order_id or v_attempt.transaction_signature<>p_transaction_signature
    or v_attempt.message_digest_sha256<>p_message_digest_sha256
    or v_attempt.signed_transaction_digest_sha256<>p_signed_transaction_digest_sha256
    or v_attempt.recent_blockhash<>p_recent_blockhash
    or v_attempt.last_valid_block_height<>p_last_valid_block_height
    or v_attempt.context_digest_sha256<>p_context_digest_sha256 then
   raise exception 'attempt id reused with different immutable payload' using errcode='23505';
 end if;
 return jsonb_build_object('ok',true,'duplicate',(v_inserted=0),
  'attempt_id',v_attempt.id,'order_id',p_order_id,'status','prepared',
  'broadcast_authorized',false,'rpc_submission_verified',false);
end;
$$;

create or replace function public.olympus_record_submission_observation(
 p_order_id uuid,p_attempt_id bigint,p_observation_id uuid,p_observed_status text,
 p_commitment text,p_rpc_provider_id text,p_observed_slot bigint,
 p_error_digest_sha256 text,p_observation_digest_sha256 text,p_observed_at timestamptz
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid; v_attempt public.olympus_submission_attempts%rowtype;
 v_existing public.olympus_submission_observations%rowtype; v_inserted integer;
begin
 v_user:=auth.uid();
 if v_user is null then raise exception 'authenticated user required' using errcode='28000'; end if;
 if p_order_id is null or p_attempt_id is null or p_observation_id is null
    or p_observed_status is null or p_observed_status not in ('processed','confirmed','finalized','not_found','rpc_error','chain_error')
    or p_commitment is null or p_commitment not in ('processed','confirmed','finalized')
    or p_rpc_provider_id is null or length(p_rpc_provider_id) not between 1 and 128
    or p_rpc_provider_id<>btrim(p_rpc_provider_id) or p_rpc_provider_id ~ '[[:cntrl:]]'
    or (p_observed_slot is not null and p_observed_slot<0)
    or (p_error_digest_sha256 is not null and p_error_digest_sha256 !~ '^[a-f0-9]{64}$')
    or p_observation_digest_sha256 is null or p_observation_digest_sha256 !~ '^[a-f0-9]{64}$'
    or p_observed_at is null then
   raise exception 'invalid submission observation input' using errcode='22023';
 end if;
 select * into v_attempt from public.olympus_submission_attempts
  where id=p_attempt_id and order_id=p_order_id and user_id=v_user;
 if not found then raise exception 'submission attempt not found' using errcode='P0002'; end if;
 if (p_observed_status='finalized' and (p_commitment<>'finalized' or p_observed_slot is null))
    or (p_observed_status='confirmed' and (p_commitment not in ('confirmed','finalized') or p_observed_slot is null))
    or (p_observed_status='processed' and (p_commitment<>'processed' or p_observed_slot is null)) then
   raise exception 'chain observation status and commitment are inconsistent' using errcode='22023'; end if;
 if p_observed_status in ('processed','confirmed') and p_observed_slot is null then
   raise exception 'observed transaction status requires slot' using errcode='22023'; end if;
 insert into public.olympus_submission_observations(attempt_id,order_id,user_id,observation_id,
  observed_status,commitment,rpc_provider_id,observed_slot,error_digest_sha256,
  observation_digest_sha256,observed_at)
 values(p_attempt_id,p_order_id,v_user,p_observation_id,p_observed_status,p_commitment,
  p_rpc_provider_id,p_observed_slot,p_error_digest_sha256,p_observation_digest_sha256,p_observed_at)
 on conflict(user_id,observation_id) do nothing;
 get diagnostics v_inserted = row_count;
 select * into v_existing from public.olympus_submission_observations
  where user_id=v_user and observation_id=p_observation_id;
 if v_existing.attempt_id<>p_attempt_id or v_existing.observed_status<>p_observed_status
    or v_existing.commitment<>p_commitment or v_existing.rpc_provider_id<>p_rpc_provider_id
    or v_existing.observed_slot is distinct from p_observed_slot
    or v_existing.error_digest_sha256 is distinct from p_error_digest_sha256
    or v_existing.observation_digest_sha256<>p_observation_digest_sha256
    or v_existing.observed_at<>p_observed_at then
   raise exception 'observation id reused with different payload' using errcode='23505';
 end if;
 return jsonb_build_object('ok',true,'duplicate',(v_inserted=0),'attempt_id',p_attempt_id,
  'observed_status',p_observed_status,'observation_persisted',true,
  'provider_authenticity_verified',false,'settlement_verified',false);
end;
$$;

revoke all on function public.olympus_begin_submission_attempt(uuid,uuid,text,text,text,text,bigint,text) from public, anon;
revoke all on function public.olympus_record_submission_observation(uuid,bigint,uuid,text,text,text,bigint,text,text,timestamptz) from public, anon;
grant execute on function public.olympus_begin_submission_attempt(uuid,uuid,text,text,text,text,bigint,text) to authenticated;
grant execute on function public.olympus_record_submission_observation(uuid,bigint,uuid,text,text,text,bigint,text,text,timestamptz) to authenticated;
