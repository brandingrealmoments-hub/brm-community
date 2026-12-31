'use strict';
const assert=require('node:assert/strict');
const {createOrderLifecycle,applyOrderLifecycleEvent}=require('../olympus-order-lifecycle-state-machine');
const digest='a'.repeat(64),context='b'.repeat(64),time='2026-12-31T03:00:00.000Z';
const created=createOrderLifecycle({orderId:'order-1',idempotencyKey:'idempotency-key-0001',createdAt:time,contextDigestSha256:context});
assert.equal(created.ok,true);
const bad=createOrderLifecycle({orderId:'order-2',idempotencyKey:'short',createdAt:time,contextDigestSha256:context});
assert.equal(bad.reason,'idempotency_key_invalid');
function step(record,nextState,evidenceKind='review_record'){
 return applyOrderLifecycleEvent(record,{eventId:'event-'+String(record.version+1).padStart(16,'0'),
  expectedVersion:record.version,occurredAt:time,nextState,evidenceKind,
  evidenceDigestSha256:digest,contextDigestSha256:context});
}
let record=created.record;
let r=step(record,'reviewed');assert.equal(r.ok,true);record=r.record;
const duplicate=applyOrderLifecycleEvent(record,{eventId:record.events[0].eventId,expectedVersion:record.version,
 occurredAt:time,nextState:'approval_pending',evidenceKind:'review_record',evidenceDigestSha256:digest,contextDigestSha256:context});
assert.equal(duplicate.duplicate,true);assert.equal(duplicate.record.version,1);
assert.equal(step(record,'submitted','rpc_submission_receipt').reason,'illegal_order_state_transition');
r=step(record,'approval_pending');record=r.record;
r=step(record,'signed_verified','verified_wallet_signature');record=r.record;
r=step(record,'submission_pending');record=r.record;
r=step(record,'submitted','rpc_submission_receipt');record=r.record;
assert.equal(step(record,'confirmed','review_record').reason,'finalized_chain_observation_reference_required');
r=step(record,'confirmed','finalized_chain_observation');assert.equal(r.ok,true);
assert.equal(r.record.state,'confirmed');
assert.equal(step(r.record,'failed').reason,'illegal_order_state_transition');
assert.equal(applyOrderLifecycleEvent(record,{eventId:'event-0000000000000009',expectedVersion:0,
 occurredAt:time,nextState:'outcome_unknown',evidenceKind:'ambiguous_submission_result',
 evidenceDigestSha256:digest,contextDigestSha256:context}).reason,'optimistic_version_conflict');
assert.equal(step(record,'outcome_unknown','ambiguous_submission_result').ok,true);
assert.equal(applyOrderLifecycleEvent(record,{eventId:'event-0000000000000009',expectedVersion:record.version,
 occurredAt:time,nextState:'outcome_unknown',evidenceKind:'ambiguous_submission_result',
 evidenceDigestSha256:digest,contextDigestSha256:'c'.repeat(64)}).reason,'immutable_order_context_changed');
assert.equal(record.persistent,undefined);
console.log('Olympus order lifecycle state machine tests passed');
