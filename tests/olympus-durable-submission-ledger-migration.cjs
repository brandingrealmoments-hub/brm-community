'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261230220000_olympus_submission_attempt_ledger.sql'),'utf8').toLowerCase();
for(const fragment of [
 'create table if not exists public.olympus_submission_attempts',
 'create table if not exists public.olympus_submission_observations',
 'transaction_signature text not null unique',
 'unique (user_id,attempt_id)',
 'unique (user_id,observation_id)',
 'foreign key (attempt_id,order_id,user_id)',
 'alter table public.olympus_submission_attempts enable row level security',
 'alter table public.olympus_submission_observations enable row level security',
 'revoke all on public.olympus_submission_attempts, public.olympus_submission_observations from public, anon, authenticated',
 "v_order.state<>'submission_pending'",
 'order context mismatch',
 'attempt id reused with different immutable payload',
 'observation id reused with different payload',
 'get diagnostics v_inserted = row_count',
 'provider_authenticity_verified',
 'rpc_provider_id=btrim(p_rpc_provider_id)',
 "rpc_provider_id !~ '[[:cntrl:]]'",
 "p_observed_status='confirmed' and commitment in ('confirmed','finalized')",
 "p_observed_status='processed' and commitment='processed'",
 'settlement_verified',
 'broadcast_authorized',
 'grant execute on function public.olympus_begin_submission_attempt',
 'grant execute on function public.olympus_record_submission_observation'
]) assert.ok(sql.includes(fragment),'missing submission ledger guard: '+fragment);
assert.ok(!/grant\s+(select|insert|update|delete|all)\s+on\s+public\.olympus_submission_(attempts|observations)\s+to\s+authenticated/i.test(sql));
console.log('Olympus durable submission ledger migration contract tests passed');
