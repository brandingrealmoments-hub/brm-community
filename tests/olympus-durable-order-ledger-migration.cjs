'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sql=fs.readFileSync(require('node:path').join(__dirname,'../supabase/migrations/20261230210000_olympus_durable_order_ledger.sql'),'utf8');
for(const fragment of [
 'create table if not exists public.olympus_orders',
 'create table if not exists public.olympus_order_events',
 'unique (user_id, idempotency_key)',
 'unique (user_id,event_id)',
 'alter table public.olympus_orders enable row level security',
 'alter table public.olympus_order_events enable row level security',
 'revoke all on public.olympus_orders, public.olympus_order_events from public, anon, authenticated',
 'for update',
 'order version conflict',
 'immutable order context changed',
 'illegal order state transition',
 'finalized chain observation reference required',
 'grant execute on function public.olympus_create_order(uuid,text,text) to authenticated',
 'grant execute on function public.olympus_append_order_event(uuid,uuid,bigint,text,text,text,text,timestamptz) to authenticated',
 'evidence_cryptographically_verified',
 'submission_authorized'
]) assert.ok(sql.toLowerCase().includes(fragment.toLowerCase()),'missing SQL guard: '+fragment);
assert.ok(!/grant\s+(select|insert|update|delete|all)\s+on\s+public\.olympus_(orders|order_events)\s+to\s+authenticated/i.test(sql));
console.log('Olympus durable order ledger migration contract tests passed');
