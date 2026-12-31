'use strict';
/* Olympus order lifecycle reducer. Pure audit logic only: no database writes,
 * wallet approval, signing, RPC submission, settlement, or execution authority.
 */
const crypto=require('node:crypto');
const TERMINAL=new Set(['confirmed','failed','cancelled','expired']);
const TRANSITIONS=Object.freeze({
 draft:new Set(['reviewed','cancelled','expired']),
 reviewed:new Set(['approval_pending','cancelled','expired']),
 approval_pending:new Set(['signed_verified','cancelled','expired']),
 signed_verified:new Set(['submission_pending','cancelled','expired']),
 submission_pending:new Set(['submitted','outcome_unknown','failed']),
 submitted:new Set(['confirmed','outcome_unknown','failed']),
 outcome_unknown:new Set(['submitted','confirmed','failed']),
 confirmed:new Set(),failed:new Set(),cancelled:new Set(),expired:new Set()
});
function fail(reason){return Object.freeze({ok:false,reason,auditOnly:true,persistent:false,signingAuthorized:false,submissionAuthorized:false,settlementAuthorized:false});}
function hash(value){return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');}
function validDigest(x){return typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);}
function createOrderLifecycle({orderId,idempotencyKey,createdAt,contextDigestSha256}={}){
 if(typeof orderId!=='string'||!orderId.trim()||orderId.length>128)return fail('order_id_required');
 if(typeof idempotencyKey!=='string'||idempotencyKey.length<16||idempotencyKey.length>128)return fail('idempotency_key_invalid');
 if(!Number.isFinite(Date.parse(createdAt)))return fail('created_at_invalid');
 if(!validDigest(contextDigestSha256))return fail('immutable_order_context_digest_required');
 const record={schemaVersion:1,orderId,idempotencyKey,createdAt,state:'draft',version:0,
  contextDigestSha256,events:[],eventIds:[]};
 return Object.freeze({ok:true,record:Object.freeze(record),auditOnly:true,persistent:false,
  signingAuthorized:false,submissionAuthorized:false,settlementAuthorized:false});
}
function applyOrderLifecycleEvent(record,event={}){
 if(!record||record.schemaVersion!==1||!Array.isArray(record.events)||!Array.isArray(record.eventIds))return fail('valid_order_lifecycle_record_required');
 if(typeof event.eventId!=='string'||event.eventId.length<16||event.eventId.length>128)return fail('event_id_invalid');
 if(record.eventIds.includes(event.eventId))return Object.freeze({ok:true,duplicate:true,record,auditOnly:true,persistent:false,
  signingAuthorized:false,submissionAuthorized:false,settlementAuthorized:false});
 if(event.expectedVersion!==record.version)return fail('optimistic_version_conflict');
 if(!Number.isFinite(Date.parse(event.occurredAt))||Date.parse(event.occurredAt)<Date.parse(record.createdAt))return fail('event_timestamp_invalid');
 if(!TRANSITIONS[record.state]?.has(event.nextState))return fail('illegal_order_state_transition');
 if(TERMINAL.has(record.state))return fail('terminal_order_state');
 if(event.contextDigestSha256!==record.contextDigestSha256)return fail('immutable_order_context_changed');
 if(!validDigest(event.evidenceDigestSha256))return fail('event_evidence_digest_required');
 if(event.nextState==='confirmed'&&event.evidenceKind!=='finalized_chain_observation')return fail('finalized_chain_observation_reference_required');
 if(event.nextState==='submitted'&&event.evidenceKind!=='rpc_submission_receipt')return fail('rpc_submission_receipt_reference_required');
 if(event.nextState==='signed_verified'&&event.evidenceKind!=='verified_wallet_signature')return fail('verified_wallet_signature_reference_required');
 if(event.nextState==='outcome_unknown'&&event.evidenceKind!=='ambiguous_submission_result')return fail('ambiguous_submission_evidence_required');
 const safeEvent=Object.freeze({eventId:event.eventId,expectedVersion:event.expectedVersion,
  occurredAt:event.occurredAt,nextState:event.nextState,evidenceKind:event.evidenceKind,
  evidenceDigestSha256:event.evidenceDigestSha256,contextDigestSha256:event.contextDigestSha256});
 const next=Object.freeze({...record,state:event.nextState,version:record.version+1,
  events:Object.freeze([...record.events,safeEvent]),eventIds:Object.freeze([...record.eventIds,event.eventId])});
 return Object.freeze({ok:true,record:next,auditOnly:true,persistent:false,evidenceCryptographicallyVerified:false,
  signingAuthorized:false,submissionAuthorized:false,settlementAuthorized:false,
  warning:'This reducer validates transition shape and idempotent event IDs only. It does not verify evidence, persist records, submit transactions, or establish settlement.'});
}
module.exports={createOrderLifecycle,applyOrderLifecycleEvent};
