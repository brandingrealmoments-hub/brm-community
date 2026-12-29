/* Olympus Exchange · provenance-bound wallet-effect reconciliation boundary
 * This module intentionally does not promote RPC observations into complete
 * wallet-effect proofs. It accepts only in-process, immutable observations
 * issued by the finalized RPC adapter, then fails closed until expected effects
 * are supplied by independently reviewed, version-pinned instruction decoders.
 */
'use strict';
const { isIssuedFinalizedObservation } = require('./olympus-trusted-rpc-transaction-observation');
const { reconcileWalletEffects } = require('./olympus-wallet-effect-reconciliation');
function fail(reason) {
  return {ok:false,mode:'provenance_bound_wallet_effect_reconciliation_audit_only',
    executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,reason};
}
function reconcileObservedWalletEffects(observation, expectedEffects, decoderEvidence) {
  if (!isIssuedFinalizedObservation(observation)) return fail('finalized_rpc_observation_provenance_invalid');
  if (observation.ok!==true || observation.mode!=='trusted_rpc_transaction_observation_audit_only') return fail('finalized_rpc_observation_invalid');
  if (observation.semanticAudit?.ok!==true || observation.semanticAudit?.unresolvedInstructionCount!==0) return fail('observed_instruction_semantics_incomplete');
  // A caller-provided boolean, label, or list is not reviewer provenance.
  // No independently reviewed Jupiter/DEX decoder is approved in this build.
  if (!decoderEvidence || decoderEvidence.independentlyReviewed!==true ||
      typeof decoderEvidence.registryEntryId!=='string' || !decoderEvidence.registryEntryId ||
      typeof decoderEvidence.decoderVersion!=='string' || !decoderEvidence.decoderVersion ||
      typeof decoderEvidence.reviewRecord!=='string' || !decoderEvidence.reviewRecord) return fail('independently_reviewed_expected_effects_required');
  if (!Array.isArray(expectedEffects)) return fail('expected_effects_required');
  const result=reconcileWalletEffects({
    snapshotComplete:true,innerInstructionsComplete:true,semanticCoverageComplete:true,unknownCpiCount:0,
    accountKeyCount:observation.accountKeyCount,contextSlot:observation.slot,
    preBalances:observation.preBalances.map((lamports,accountIndex)=>({accountIndex,lamports:String(lamports)})),
    postBalances:observation.postBalances.map((lamports,accountIndex)=>({accountIndex,lamports:String(lamports)})),
    preTokenBalances:observation.preTokenBalances.map(row=>({accountIndex:row.accountIndex,mint:row.mint,owner:row.owner,amount:String(row.uiTokenAmount?.amount)})),
    postTokenBalances:observation.postTokenBalances.map(row=>({accountIndex:row.accountIndex,mint:row.mint,owner:row.owner,amount:String(row.uiTokenAmount?.amount)})),
    expectedEffects
  });
  if (!result.ok) return {...result,mode:'provenance_bound_wallet_effect_reconciliation_audit_only',executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false};
  return {...result,mode:'provenance_bound_wallet_effect_reconciliation_audit_only',
    providerId:observation.provider.id,signature:observation.signature,contextSlot:observation.slot,
    decoderRegistryEntryId:decoderEvidence.registryEntryId,decoderVersion:decoderEvidence.decoderVersion,
    warning:'Provider-attested observation compared with externally reviewed expected effects. RPC completeness/authenticity remains unproven; this result never authorizes signing or submission.'};
}
module.exports={reconcileObservedWalletEffects};
