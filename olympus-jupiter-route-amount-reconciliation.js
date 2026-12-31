/* Olympus Exchange · Jupiter single-leg realized transfer amount audit.
 * Uses review-bound route scalars and per-leg attributed transfers. Multi-leg
 * routes remain blocked until independently reviewed route graph semantics exist.
 */
'use strict';
function fail(reason,details={}){return {ok:false,mode:'jupiter_route_amount_reconciliation_audit_only',reason,
 realizedAmountsVerified:false,walletEffectsVerified:false,executionAuthorized:false,
 signingAuthorized:false,submissionAuthorized:false,...details};}
function decimal(v){return typeof v==='string'&&/^(?:0|[1-9][0-9]*)$/.test(v);}
function auditJupiterRouteAmounts({routeCpiBinding,transferAttribution,mintIdentityAudit,
 intentBinding,reviewIntent}={}) {
 if(!routeCpiBinding||routeCpiBinding.ok!==true||!Array.isArray(routeCpiBinding.routeLegs))
  return fail('jupiter_route_cpi_binding_required');
 if(routeCpiBinding.routeLegs.length!==1)
  return fail('multi_leg_route_amount_graph_not_reviewed',{routeLegCount:routeCpiBinding.routeLegs.length});
 if(!transferAttribution||transferAttribution.ok!==true||transferAttribution.transferAttributionVerified!==true)
  return fail('reviewed_transfer_attribution_required');
 if(!mintIdentityAudit||mintIdentityAudit.ok!==true||mintIdentityAudit.mintPairVerified!==true)
  return fail('exact_slot_mint_identity_audit_required');
 if(!intentBinding||intentBinding.ok!==true||intentBinding.scalarIntentMatched!==true)
  return fail('immutable_review_intent_binding_required');
 if(!reviewIntent||typeof reviewIntent.exactIn!=='boolean')return fail('review_intent_required');
 const leg=transferAttribution.routeLegs.find(x=>x.routeLegIndex===0);
 const mints=mintIdentityAudit.routeLegs?.find(x=>x.routeLegIndex===0);
 if(!leg||!Array.isArray(leg.transferEffects)||!mints)return fail('single_leg_transfer_or_mint_evidence_missing');
 const input=leg.transferEffects.find(x=>x.effect==='input');
 const output=leg.transferEffects.find(x=>x.effect==='output');
 if(!input||!output||!decimal(input.amountBaseUnits)||!decimal(output.amountBaseUnits))
  return fail('realized_input_output_transfer_amounts_missing');
 if(reviewIntent.exactIn) {
  if(!decimal(reviewIntent.inputAmountBaseUnits)||!decimal(reviewIntent.minimumOutputBaseUnits))
   return fail('exact_in_review_amount_constraints_malformed');
  if(input.amountBaseUnits!==reviewIntent.inputAmountBaseUnits)
   return fail('realized_input_amount_differs_from_reviewed_exact_in');
  if(BigInt(output.amountBaseUnits)<BigInt(reviewIntent.minimumOutputBaseUnits))
   return fail('realized_output_below_reviewed_minimum');
 } else {
  if(!decimal(reviewIntent.maximumInputBaseUnits)||!decimal(reviewIntent.minimumOutputBaseUnits))
   return fail('exact_out_review_amount_constraints_malformed');
  if(BigInt(input.amountBaseUnits)>BigInt(reviewIntent.maximumInputBaseUnits))
   return fail('realized_input_exceeds_reviewed_exact_out_maximum');
  if(output.amountBaseUnits!==reviewIntent.minimumOutputBaseUnits)
   return fail('realized_output_differs_from_reviewed_exact_out');
 }
 return Object.freeze({ok:true,mode:'jupiter_route_amount_reconciliation_audit_only',
  status:'single_leg_realized_transfer_amounts_within_review_constraints',
  routeLegCount:1,inputAmountBaseUnits:input.amountBaseUnits,
  outputAmountBaseUnits:output.amountBaseUnits,
  inputMint:mints.inputMint,outputMint:mints.outputMint,
  realizedAmountsVerified:true,walletEffectsVerified:false,
  executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,
  limitations:{multiLegRoutesSupported:false,platformAndDexFeesReconciled:false,
   rentAndAtaLifecycleReconciled:false,lamportDeltasReconciled:false,
   totalWalletEffectsReconciled:false},
  warning:'Single-leg token transfer amounts satisfy the supplied immutable review constraints. DEX fees, platform fees, tips, rent, SOL deltas, all other instructions, and total wallet effects are not reconciled.'});
}
module.exports={auditJupiterRouteAmounts};
