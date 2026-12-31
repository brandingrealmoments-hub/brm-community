/* Olympus Exchange · Jupiter Build-to-review intent binding
 * Compares only bounded Jupiter v6 route scalar arguments with an immutable
 * quote/review intent. It does not resolve account roles, mints, CPI legs,
 * deployed binaries, realized balances, or wallet effects. Audit-only.
 */
'use strict';
const { PROGRAM_ID, decodeJupiterV6RouteArguments } = require('./olympus-jupiter-v6-route-args');

function fail(reason, details={}) {
  return {ok:false,mode:'jupiter_build_intent_binding_audit_only',reason,
    semanticDecoded:false,accountRolesVerified:false,walletEffectsVerified:false,
    executionAuthorized:false,...details};
}
function decimal(value) { return typeof value==='string' && /^\d{1,20}$/.test(value); }
function auditJupiterBuildIntentBinding({instruction, reviewIntent}) {
  if (!instruction || instruction.programId!==PROGRAM_ID) return fail('jupiter_v6_instruction_required');
  if (!reviewIntent || typeof reviewIntent!=='object' || Array.isArray(reviewIntent)) return fail('immutable_review_intent_required');
  const parsed=decodeJupiterV6RouteArguments(instruction);
  if (!parsed.ok) return fail('jupiter_route_arguments_not_decoded',{upstreamReason:parsed.reason});
  const {instruction:kind,routePlan,slippageBps,platformFeeBps}=parsed;
  if (!decimal(reviewIntent.inputAmountBaseUnits) || !decimal(reviewIntent.minimumOutputBaseUnits) ||
      !Number.isInteger(reviewIntent.maximumSlippageBps) || reviewIntent.maximumSlippageBps<1 ||
      reviewIntent.maximumSlippageBps>300 || !Number.isInteger(reviewIntent.maximumPlatformFeeBps) ||
      reviewIntent.maximumPlatformFeeBps<0 || reviewIntent.maximumPlatformFeeBps>100 ||
      typeof reviewIntent.exactIn!=='boolean') return fail('review_intent_fields_malformed');
  if (kind==='routeWithTokenLedger' || kind==='sharedAccountsRouteWithTokenLedger' ||
      !decimal(parsed.inAmount) && !decimal(parsed.outAmount) ||
      !decimal(parsed.quotedOutAmount) && !decimal(parsed.quotedInAmount)) {
    return fail('token_ledger_or_unsupported_amount_shape');
  }
  if (slippageBps>reviewIntent.maximumSlippageBps) return fail('route_slippage_exceeds_review_ceiling',{observedSlippageBps:slippageBps});
  if (platformFeeBps>reviewIntent.maximumPlatformFeeBps) return fail('route_platform_fee_exceeds_review_ceiling',{observedPlatformFeeBps:platformFeeBps});
  if (reviewIntent.exactIn) {
    if (!['route','sharedAccountsRoute'].includes(kind)) return fail('route_exact_in_mode_mismatch');
    if (parsed.inAmount.toString()!==reviewIntent.inputAmountBaseUnits) return fail('route_input_amount_mismatch');
    if (parsed.quotedOutAmount.toString()!==reviewIntent.minimumOutputBaseUnits &&
        BigInt(parsed.quotedOutAmount)<BigInt(reviewIntent.minimumOutputBaseUnits)) {
      return fail('quoted_output_below_review_minimum');
    }
  } else {
    if (!['exactOutRoute','sharedAccountsExactOutRoute'].includes(kind)) return fail('route_exact_out_mode_mismatch');
    if (parsed.outAmount.toString()!==reviewIntent.minimumOutputBaseUnits) return fail('route_exact_output_amount_mismatch');
    if (parsed.quotedInAmount.toString()!==reviewIntent.inputAmountBaseUnits) return fail('route_quoted_input_amount_mismatch');
  }
  if (!Array.isArray(routePlan) || routePlan.length===0) return fail('route_plan_missing');
  return {
    ok:true,mode:'jupiter_build_intent_binding_audit_only',instruction:kind,
    routeStepCount:routePlan.length,slippageBps,platformFeeBps,
    inputAmountBaseUnits:reviewIntent.inputAmountBaseUnits,
    outputConstraintBaseUnits:reviewIntent.minimumOutputBaseUnits,
    scalarIntentMatched:true,semanticDecoded:false,accountRolesVerified:false,
    mintPairVerified:false,cpiSemanticsVerified:false,walletEffectsVerified:false,
    executionAuthorized:false,
    unresolvedFields:['source_and_destination_mint_account_roles',
      'route_plan_to_nested_amm_cpi_binding','realized_wallet_token_and_lamport_deltas',
      'jupiter_deployed_binary_and_upgrade_authority_attestation',
      'independent_security_review'],
    warning:'Scalar review-intent match only. This is not a semantic swap verdict and must never authorize signing or submission.'
  };
}
module.exports={auditJupiterBuildIntentBinding};
