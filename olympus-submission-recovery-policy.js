'use strict';
/* Fail-closed submission/recovery decision policy. No RPC calls and no broadcasts.
 * A timeout is an unknown outcome, never proof that a transaction was not submitted.
 */
const {isIssuedVerifiedSignedTransaction}=require('./olympus-signed-transaction-verification');
function fail(reason){return Object.freeze({ok:false,decision:'blocked',reason,broadcastAuthorized:false,settlementAuthorized:false});}
function planSubmissionRecovery({verifiedTransaction,customerApprovalVerified=false,priorAttempt=null,statusObservation=null,currentBlockHeight=null,lastValidBlockHeight=null}={}){
 if(!isIssuedVerifiedSignedTransaction(verifiedTransaction))return fail('cryptographically_verified_signed_transaction_required');
 if(customerApprovalVerified!==true)return fail('independent_customer_approval_integration_required');
 if(!priorAttempt){
  return Object.freeze({ok:true,decision:'ready_for_single_explicit_broadcast_integration',
   signature:verifiedTransaction.signatureBase58,messageDigestSha256:verifiedTransaction.messageDigestSha256,
   broadcastAuthorized:false,settlementAuthorized:false,
   warning:'This planner does not broadcast. A separate audited wallet/RPC integration and explicit customer approval must still authorize the one-time send.'});
 }
 if(typeof priorAttempt.signature!=='string'||priorAttempt.signature!==verifiedTransaction.signatureBase58)
  return fail('prior_attempt_signature_does_not_match_signed_transaction');
 if(!statusObservation||statusObservation.signature!==priorAttempt.signature||
    !['processed','confirmed','finalized','not_found'].includes(statusObservation.status))
  return fail('signature_status_reconciliation_required');
 if(statusObservation.status==='finalized'&&statusObservation.err==null){
  return Object.freeze({ok:true,decision:'finalized_success_observed',signature:priorAttempt.signature,
   finalizedSlot:Number.isSafeInteger(statusObservation.slot)?statusObservation.slot:null,
   broadcastAuthorized:false,settlementAuthorized:false,
   warning:'Provider-reported finalized status must still be tied to a separately verified finalized transaction observation.'});
 }
 if(statusObservation.status==='confirmed'&&statusObservation.err==null){
  return Object.freeze({ok:true,decision:'wait_for_finalization',signature:priorAttempt.signature,
   broadcastAuthorized:false,settlementAuthorized:false});
 }
 if(statusObservation.status==='processed'&&statusObservation.err==null){
  return Object.freeze({ok:true,decision:'wait_for_confirmation',signature:priorAttempt.signature,
   broadcastAuthorized:false,settlementAuthorized:false});
 }
 if(statusObservation.status!=='not_found') {
  if(statusObservation.err!=null)return Object.freeze({ok:true,decision:'transaction_failed_on_chain',
   signature:priorAttempt.signature,chainErrorObserved:true,broadcastAuthorized:false,settlementAuthorized:false});
  return fail('unrecognized_signature_status');
 }
 if(!Number.isSafeInteger(currentBlockHeight)||!Number.isSafeInteger(lastValidBlockHeight)||
    currentBlockHeight<0||lastValidBlockHeight<0)return fail('block_height_reconciliation_required');
 if(currentBlockHeight<=lastValidBlockHeight){
  return Object.freeze({ok:true,decision:'retry_status_poll_only',signature:priorAttempt.signature,
   currentBlockHeight,lastValidBlockHeight,broadcastAuthorized:false,settlementAuthorized:false,
   warning:'Not found before blockhash expiry is not proof of non-submission. Poll again; do not create a new transaction.'});
 }
 return Object.freeze({ok:true,decision:'manual_reconciliation_after_blockhash_expiry',
  signature:priorAttempt.signature,currentBlockHeight,lastValidBlockHeight,
  broadcastAuthorized:false,settlementAuthorized:false,
  warning:'The blockhash has expired but RPC status may lag or omit data. Do not automatically create or broadcast a replacement; reconcile with transaction history and finalized chain observations first.'});
}
module.exports={planSubmissionRecovery};
