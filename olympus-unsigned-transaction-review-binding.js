/* Olympus Exchange · bind an unsigned v0 transaction to a reviewed Jupiter intent.
 * Structural audit only. Lookup-table contents and RPC state are caller supplied;
 * this does not verify their chain provenance or authorize signing/submission.
 */
'use strict';
const { decodeUnsignedV0Transaction } = require('./olympus-solana-transaction-decoder');
const { decodeJupiterV6RouteArguments, PROGRAM_ID } = require('./olympus-jupiter-v6-route-args');
const { bindJupiterV6RouteToReviewIntent } = require('./olympus-jupiter-review-intent-binding');

function fail(reason, details = {}) {
  return Object.freeze({
    ok: false, mode: 'olympus_unsigned_transaction_review_binding_audit_only',
    reason, transactionDecoded: false, reviewIntentBound: false,
    messageDigestBound: false, signingAuthorized: false,
    submissionAuthorized: false, executionAuthorized: false, ...details
  });
}

function auditUnsignedTransactionAgainstReviewIntent({
  serializedTransactionBase64, lookupTableAccounts = [], reviewIntent,
  expectedWalletAddress, expectedCluster, now = Date.now()
} = {}) {
  if (!['mainnet-beta', 'devnet'].includes(expectedCluster)) return fail('supported_cluster_required');
  if (typeof expectedWalletAddress !== 'string' || !expectedWalletAddress) return fail('expected_wallet_required');
  const decoded = decodeUnsignedV0Transaction(serializedTransactionBase64, lookupTableAccounts);
  if (!decoded.ok) return fail('unsigned_transaction_decode_failed:' + decoded.reason);
  if (decoded.requiredSignerCount !== 1) return fail('single_wallet_signer_required');
  if (decoded.staticAccountKeys[0] !== expectedWalletAddress) return fail('fee_payer_does_not_match_connected_wallet');
  const jupiterInstructions = decoded.instructions.filter(ix => ix.programId === PROGRAM_ID);
  if (jupiterInstructions.length !== 1) return fail('exactly_one_jupiter_instruction_required');
  if (decoded.instructions.length !== 1) return fail('unsupported_additional_outer_instruction');
  const route = decodeJupiterV6RouteArguments(jupiterInstructions[0]);
  if (!route.ok) return fail('jupiter_route_decode_failed:' + route.reason);
  const binding = bindJupiterV6RouteToReviewIntent(reviewIntent, route, {
    now, expectedWalletAddress, expectedCluster
  });
  if (!binding.ok) return fail('review_intent_route_binding_failed:' + binding.reason);
  return Object.freeze({
    ok: true, mode: 'olympus_unsigned_transaction_review_binding_audit_only',
    status: 'unsigned_transaction_structure_matches_reviewed_jupiter_route_limits',
    transactionDecoded: true, reviewIntentBound: true, messageDigestBound: true,
    messageDigestSha256: decoded.messageDigestSha256,
    messageVersion: decoded.messageVersion, feePayer: decoded.staticAccountKeys[0],
    requiredSignerCount: decoded.requiredSignerCount, outerInstructionCount: decoded.instructions.length,
    jupiterInstruction: binding.jupiterInstruction,
    inputAmountBaseUnits: binding.inputAmountBaseUnits,
    quotedOutputBaseUnits: binding.quotedOutputBaseUnits,
    minimumOutputBaseUnits: binding.minimumOutputBaseUnits,
    slippageBps: binding.slippageBps, platformFeeBps: binding.platformFeeBps,
    transactionSemanticsVerified: false, lookupTableChainStateVerified: false,
    tokenAccountOwnershipVerified: false, walletEffectsVerified: false,
    walletApprovalRecorded: false, signingAuthorized: false,
    submissionAuthorized: false, executionAuthorized: false,
    unresolved: Object.freeze([
      'lookup_table_account_state_and_slot_provenance', 'mint_and_token_account_roles',
      'deployed_program_and_nested_cpi_semantics', 'compute_budget_and_network_fee_policy',
      'complete_wallet_effect_reconciliation', 'wallet_signature_and_submission'
    ])
  });
}
module.exports = { auditUnsignedTransactionAgainstReviewIntent };
