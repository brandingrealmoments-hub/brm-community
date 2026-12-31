/* Olympus Exchange · bind a reviewed intent to structural Jupiter v6 route args.
 * This is an audit comparison, NOT transaction deserialization or semantic decoding.
 * It does not bind account metas, CPI effects, a signed message, or wallet approval.
 */
'use strict';

const { verifySwapReviewIntent } = require('./olympus-immutable-swap-review-intent');

function fail(reason) {
  return Object.freeze({
    ok: false,
    mode: 'olympus_jupiter_review_intent_binding_audit_only',
    reason,
    reviewIntentBound: false,
    transactionSemanticsVerified: false,
    walletApprovalRecorded: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    executionAuthorized: false
  });
}

function bindJupiterV6RouteToReviewIntent(reviewIntent, decodedRoute, context = {}) {
  const verified = verifySwapReviewIntent(reviewIntent, {
    now: context.now === undefined ? Date.now() : context.now,
    expectedWalletAddress: context.expectedWalletAddress,
    expectedCluster: context.expectedCluster
  });
  if (!verified.ok) return fail('review_intent_invalid:' + verified.reason);
  if (!decodedRoute || decodedRoute.ok !== true || decodedRoute.structuralDecoded !== true) {
    return fail('structurally_decoded_jupiter_route_required');
  }
  if (decodedRoute.programId !== 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4') {
    return fail('unexpected_jupiter_program');
  }
  // Token-ledger and exact-out forms do not expose the reviewed exact-in input amount.
  if (!['route', 'sharedAccountsRoute'].includes(decodedRoute.instruction)) {
    return fail('unsupported_jupiter_route_shape_for_exact_in_review');
  }
  const intent = reviewIntent;
  if (intent.exactIn !== true) return fail('exact_in_review_intent_required');
  if (typeof decodedRoute.inAmount !== 'bigint' ||
      decodedRoute.inAmount.toString() !== intent.inputAmountBaseUnits) {
    return fail('jupiter_input_amount_does_not_match_review_intent');
  }
  if (typeof decodedRoute.quotedOutAmount !== 'bigint' || decodedRoute.quotedOutAmount <= 0n) {
    return fail('jupiter_quoted_output_amount_invalid');
  }
  if (typeof decodedRoute.slippageBps !== 'number' ||
      !Number.isInteger(decodedRoute.slippageBps) ||
      decodedRoute.slippageBps < 0 ||
      decodedRoute.slippageBps > intent.maximumSlippageBps) {
    return fail('jupiter_slippage_exceeds_reviewed_ceiling');
  }
  if (typeof decodedRoute.platformFeeBps !== 'number' ||
      !Number.isInteger(decodedRoute.platformFeeBps) ||
      decodedRoute.platformFeeBps < 0 ||
      decodedRoute.platformFeeBps > intent.maximumPlatformFeeBps) {
    return fail('jupiter_platform_fee_exceeds_reviewed_ceiling');
  }
  const minimum = BigInt(intent.minimumOutputBaseUnits);
  const quoted = decodedRoute.quotedOutAmount;
  if (minimum > quoted ||
      minimum * 10000n < quoted * BigInt(10000 - intent.maximumSlippageBps)) {
    return fail('reviewed_minimum_output_inconsistent_with_slippage_ceiling');
  }
  if (!Array.isArray(decodedRoute.routePlan) || decodedRoute.routePlan.length === 0 ||
      decodedRoute.routePlan.some(step => !step || !Number.isInteger(step.percent) ||
        step.percent < 0 || step.percent > 100)) {
    return fail('jupiter_route_plan_malformed');
  }
  const percentTotal = decodedRoute.routePlan.reduce((sum, step) => sum + step.percent, 0);
  if (percentTotal !== 100) return fail('jupiter_route_plan_percent_total_invalid');

  return Object.freeze({
    ok: true,
    mode: 'olympus_jupiter_review_intent_binding_audit_only',
    status: 'reviewed_intent_matches_supported_jupiter_route_arguments',
    reviewIntentBound: true,
    reviewIntentDigestSha256: verified.digestSha256,
    jupiterInstruction: decodedRoute.instruction,
    inputAmountBaseUnits: decodedRoute.inAmount.toString(),
    quotedOutputBaseUnits: quoted.toString(),
    minimumOutputBaseUnits: minimum.toString(),
    slippageBps: decodedRoute.slippageBps,
    platformFeeBps: decodedRoute.platformFeeBps,
    routeStepCount: decodedRoute.routePlan.length,
    transactionSemanticsVerified: false,
    walletApprovalRecorded: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    executionAuthorized: false,
    unresolved: Object.freeze([
      'transaction_message_and_account_meta_binding',
      'deployed_jupiter_binary_and_nested_amm_semantics',
      'source_and_destination_token_account_ownership',
      'complete_cpi_and_wallet_effect_reconciliation',
      'quote_origin_and_quote_id_authenticity',
      'customer_wallet_signature_and_submission'
    ])
  });
}

module.exports = { bindJupiterV6RouteToReviewIntent };
