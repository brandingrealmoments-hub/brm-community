'use strict';
/* Quorum-gated wallet-effect reconciliation. This adapter ensures supported
 * wallet effects are reconciled only after independent finalized observations
 * agree. It does not upgrade RPC trust or authorize settlement.
 */
const {isIssuedFinalizedObservationQuorum}=require('./olympus-finalized-rpc-observation-quorum');
const {reconcileObservedWalletEffects}=require('./olympus-observed-wallet-effect-reconciliation');
function fail(reason,details={}){return Object.freeze({ok:false,mode:'quorum_gated_wallet_effect_reconciliation_audit_only',reason,executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,settlementAuthorized:false,...details});}
function reconcileQuorumWalletEffects(quorum,{raydiumCpiBinding}={}){
 if(!isIssuedFinalizedObservationQuorum(quorum))return fail('issued_finalized_rpc_quorum_required');
 if(quorum.ok!==true||quorum.independentProvidersAgreed!==true||quorum.providerCount<2)return fail('finalized_rpc_quorum_not_satisfied');
 const result=reconcileObservedWalletEffects(quorum.primaryObservation,{raydiumCpiBinding});
 if(!result.ok)return fail('wallet_effect_reconciliation_blocked',{reconciliationReason:result.reason,signature:quorum.signature,slot:quorum.slot,providerIds:quorum.providerIds});
 return Object.freeze({
  ok:true,mode:'quorum_gated_wallet_effect_reconciliation_audit_only',
  status:'quorum_agreed_supported_effects_reconciled',
  signature:quorum.signature,slot:quorum.slot,
  providerIds:quorum.providerIds,providerCount:quorum.providerCount,
  agreedEvidenceDigestSha256:quorum.agreedEvidenceDigestSha256,
  reconciledLamportAccounts:result.reconciledLamportAccounts,
  reconciledTokenAccounts:result.reconciledTokenAccounts,
  derivedExpectedEffectCount:result.derivedExpectedEffectCount,
  raydiumCpiEffectsBound:result.raydiumCpiEffectsBound,
  providerAuthenticityVerified:false,
  providerIndependenceCryptographicallyVerified:false,
  unsupportedEffectClassesRemainBlocked:true,
  customerApprovalVerified:false,
  executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,settlementAuthorized:false,
  warning:'Two or more configured RPC provider IDs agreed and the supported observed transfer/fee effects reconciled. Provider honesty, true infrastructure independence, complete CPI metadata, unsupported swap/token lifecycle effects, and customer approval remain unverified. This is not settlement authorization.'
 });
}
module.exports={reconcileQuorumWalletEffects};
