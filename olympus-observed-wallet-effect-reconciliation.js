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
  // There is currently no independently reviewed Jupiter/DEX decoder registry
  // entry in this build. Never trust caller-supplied flags or reviewer labels.
  // Keep the legacy pure comparator isolated until decoder output is produced
  // by a trusted, version-pinned registry integration.
  return fail('independently_reviewed_expected_effects_required');
}
module.exports={reconcileObservedWalletEffects};
