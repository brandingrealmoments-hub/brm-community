/* Olympus Exchange · Jupiter total wallet-effect completeness gate.
 * Joins the staged route audits but deliberately delegates final accounting
 * to the provenance-bound reconciler. Until Jupiter instruction semantics and
 * every transaction effect are supported there is no success path.
 */
'use strict';
const {isIssuedFinalizedObservation}=require('./olympus-trusted-rpc-transaction-observation');
const {reconcileObservedWalletEffects}=require('./olympus-observed-wallet-effect-reconciliation');
function fail(reason,details={}){return {ok:false,mode:'jupiter_total_wallet_effect_gate_audit_only',reason,
 totalWalletEffectsReconciled:false,executionAuthorized:false,signingAuthorized:false,
 submissionAuthorized:false,limitations:{dexFeesReconciled:false,platformFeesReconciled:false,
 priorityFeesAndTipsReconciled:false,ataAndRentLifecycleReconciled:false,
 wsolLifecycleReconciled:false,allLamportDeltasReconciled:false,
 allTokenDeltasReconciled:false,token2022Supported:false,rpcCompletenessCryptographicallyProven:false},...details};}
function auditJupiterTotalWalletEffects({transactionObservation,routeCpiBinding,accountRoleAudit,
 transferAttribution,mintIdentityAudit,amountAudit}={}) {
 if(!isIssuedFinalizedObservation(transactionObservation))return fail('issued_finalized_transaction_observation_required');
 const required=[
  ['route_cpi_binding',routeCpiBinding?.ok===true],
  ['account_role_audit',accountRoleAudit?.ok===true&&accountRoleAudit.accountRolesVerified===true],
  ['transfer_attribution',transferAttribution?.ok===true&&transferAttribution.transferAttributionVerified===true],
  ['mint_identity_audit',mintIdentityAudit?.ok===true&&mintIdentityAudit.mintPairVerified===true],
  ['amount_audit',amountAudit?.ok===true&&amountAudit.realizedAmountsVerified===true]
 ];
 const missing=required.filter(x=>!x[1]).map(x=>x[0]);
 if(missing.length)return fail('upstream_route_evidence_incomplete',{missingEvidence:missing});
 if(routeCpiBinding.transactionOuterIndex===undefined||
    routeCpiBinding.routeLegCount!==routeCpiBinding.routeLegs?.length)
  return fail('route_cpi_binding_context_malformed');
 const accounting=reconcileObservedWalletEffects(transactionObservation);
 if(!accounting.ok)return fail('provenance_bound_wallet_reconciler_rejected_jupiter_transaction',{
  upstreamReason:accounting.reason,
  unresolvedInstructionCount:transactionObservation.semanticAudit?.unresolvedInstructionCount??null,
  unsupportedEffects:['Jupiter nested DEX swap semantics','DEX and platform fee transfers',
   'priority fee and tip attribution','ATA creation and rent debit/refund',
   'WSOL wrap/unwrap and close lifecycle','all token and lamport wallet deltas']
 });
 return fail('jupiter_effect_manifest_not_independently_issued');
}
module.exports={auditJupiterTotalWalletEffects};
