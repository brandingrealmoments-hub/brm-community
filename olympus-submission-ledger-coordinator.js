'use strict';
/* Adapter between cryptographic verification, recovery decisions, and the durable
 * Supabase RPC ledger. It prepares RPC arguments only; it never calls RPC or broadcasts.
 */
const crypto=require('node:crypto');
const {isIssuedVerifiedSignedTransaction}=require('./olympus-signed-transaction-verification');
const STATUSES=new Set(['processed','confirmed','finalized','not_found','rpc_error','chain_error']);
const COMMITMENTS=new Set(['processed','confirmed','finalized']);
function fail(reason){return Object.freeze({ok:false,reason,broadcastAuthorized:false,settlementAuthorized:false});}
function isUuid(x){return typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);}
function isDigest(x){return typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);}
function decodeCanonicalBase64(value){
 if(typeof value!=='string'||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))return null;
 const bytes=Buffer.from(value,'base64');return bytes.length&&bytes.length<=1232&&bytes.toString('base64')===value?bytes:null;
}
function buildSubmissionAttemptRpcArgs({verifiedTransaction,signedTransactionBase64,orderId,attemptId,
 orderContextDigestSha256,lastValidBlockHeight}={}){
 if(!isIssuedVerifiedSignedTransaction(verifiedTransaction))return fail('issued_cryptographic_verification_result_required');
 if(!isUuid(orderId)||!isUuid(attemptId))return fail('valid_order_and_attempt_uuids_required');
 if(!isDigest(orderContextDigestSha256))return fail('immutable_order_context_digest_required');
 if(!Number.isSafeInteger(lastValidBlockHeight)||lastValidBlockHeight<0)return fail('last_valid_block_height_required');
 const bytes=decodeCanonicalBase64(signedTransactionBase64);if(!bytes)return fail('canonical_signed_transaction_base64_required');
 const signedDigest=crypto.createHash('sha256').update(bytes).digest('hex');
 if(verifiedTransaction.signedTransactionDigestSha256!==signedDigest)return fail('signed_transaction_bytes_do_not_match_verified_transaction');
 return Object.freeze({ok:true,rpc:'olympus_begin_submission_attempt',
  args:Object.freeze({p_order_id:orderId,p_attempt_id:attemptId,
   p_transaction_signature:verifiedTransaction.signatureBase58,
   p_message_digest_sha256:verifiedTransaction.messageDigestSha256,
   p_signed_transaction_digest_sha256:signedDigest,
   p_recent_blockhash:verifiedTransaction.recentBlockhash,
   p_last_valid_block_height:lastValidBlockHeight,
   p_context_digest_sha256:orderContextDigestSha256}),
  signatureEncoding:'base58',signedTransactionDigestSha256:signedDigest,
  broadcastAuthorized:false,settlementAuthorized:false,
  warning:'Prepared arguments for the authenticated durable-ledger RPC only. Persisting an attempt is not permission to broadcast.'});
}
function buildSubmissionObservationRpcArgs({attemptId,orderId,observationId,transactionSignature,priorAttempt,
 status,commitment,rpcProviderId,slot=null,error=null,observedAt}={}){
 if(!isUuid(orderId)||!isUuid(observationId)||!Number.isSafeInteger(attemptId)||attemptId<=0)return fail('valid_persisted_attempt_and_observation_ids_required');
 if(typeof transactionSignature!=='string'||!/^[1-9A-HJ-NP-Za-km-z]{86,90}$/.test(transactionSignature))return fail('base58_transaction_signature_required');
 if(!priorAttempt||priorAttempt.transactionSignature!==transactionSignature||priorAttempt.id!==attemptId||priorAttempt.orderId!==orderId)return fail('observation_must_match_persisted_attempt_signature_and_order');
 if(!STATUSES.has(status)||!COMMITMENTS.has(commitment))return fail('supported_rpc_status_and_commitment_required');
 if(typeof rpcProviderId!=='string'||rpcProviderId.trim().length<1||rpcProviderId.length>128)return fail('rpc_provider_identity_required');
 if(slot!==null&&(!Number.isSafeInteger(slot)||slot<0))return fail('valid_observed_slot_required');
 if(['processed','confirmed','finalized'].includes(status)&&slot===null)return fail('chain_status_requires_observed_slot');
 if(status==='finalized'&&commitment!=='finalized')return fail('finalized_status_requires_finalized_commitment');
 if(status==='confirmed'&&!['confirmed','finalized'].includes(commitment))return fail('confirmed_status_requires_confirmed_or_finalized_commitment');
 if(status==='processed'&&commitment!=='processed')return fail('processed_status_requires_processed_commitment');
 if(!['processed','confirmed','finalized'].includes(status)&&error==null&&status!=='not_found')return fail('rpc_or_chain_error_details_required');
 const timestamp=Date.parse(observedAt);if(!Number.isFinite(timestamp))return fail('observation_timestamp_required');
 const errorDigest=error==null?null:crypto.createHash('sha256').update(JSON.stringify(error)).digest('hex');
 const canonical={attemptId,orderId,observationId,transactionSignature,status,commitment,
  rpcProviderId,slot,errorDigest,observedAt:new Date(timestamp).toISOString()};
 const observationDigest=crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
 return Object.freeze({ok:true,rpc:'olympus_record_submission_observation',
  args:Object.freeze({p_order_id:orderId,p_attempt_id:attemptId,p_observation_id:observationId,
   p_observed_status:status,p_commitment:commitment,p_rpc_provider_id:rpcProviderId,
   p_observed_slot:slot,p_error_digest_sha256:errorDigest,
   p_observation_digest_sha256:observationDigest,p_observed_at:canonical.observedAt}),
  observationDigestSha256:observationDigest,providerAuthenticityVerified:false,
  finalizedChainEvidenceVerified:false,broadcastAuthorized:false,settlementAuthorized:false,
  warning:'This records caller-supplied provider observations and a deterministic digest. It does not authenticate the provider or prove finalized chain state.'});
}
module.exports={buildSubmissionAttemptRpcArgs,buildSubmissionObservationRpcArgs};
