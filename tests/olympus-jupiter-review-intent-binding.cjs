'use strict';
const assert = require('node:assert/strict');
const { createSwapReviewIntent } = require('../olympus-immutable-swap-review-intent');
const { bindJupiterV6RouteToReviewIntent } = require('../olympus-jupiter-review-intent-binding');

const now = Date.parse('2026-12-31T03:00:00.000Z');
const input = {
  intentId: 'intent-jupiter-0001',
  quoteId: 'quote-jupiter-0001',
  cluster: 'devnet',
  walletAddress: '11111111111111111111111111111111',
  inputMint: 'So11111111111111111111111111111111111111112',
  outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  inputAmountBaseUnits: '10000000',
  minimumOutputBaseUnits: '990000',
  maximumSlippageBps: 100,
  maximumPlatformFeeBps: 20,
  exactIn: true,
  createdAt: '2026-12-31T02:59:00.000Z',
  expiresAt: '2026-12-31T03:04:00.000Z'
};
const created = createSwapReviewIntent(input, { now });
assert.equal(created.ok, true);
const route = {
  ok: true,
  structuralDecoded: true,
  programId: 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4',
  instruction: 'route',
  inAmount: 10000000n,
  quotedOutAmount: 1000000n,
  slippageBps: 100,
  platformFeeBps: 20,
  routePlan: [{ swapVariant: 'Raydium', percent: 100, inputIndex: 0, outputIndex: 1 }]
};
const context = { now, expectedWalletAddress: input.walletAddress, expectedCluster: 'devnet' };
let result = bindJupiterV6RouteToReviewIntent(created.reviewIntent, route, context);
assert.equal(result.ok, true);
assert.equal(result.reviewIntentBound, true);
assert.equal(result.transactionSemanticsVerified, false);
assert.equal(result.signingAuthorized, false);
assert.equal(result.executionAuthorized, false);

assert.equal(bindJupiterV6RouteToReviewIntent(created.reviewIntent,
  { ...route, inAmount: 999n }, context).reason,
  'jupiter_input_amount_does_not_match_review_intent');
assert.equal(bindJupiterV6RouteToReviewIntent(created.reviewIntent,
  { ...route, slippageBps: 101 }, context).reason,
  'jupiter_slippage_exceeds_reviewed_ceiling');
assert.equal(bindJupiterV6RouteToReviewIntent(created.reviewIntent,
  { ...route, platformFeeBps: 21 }, context).reason,
  'jupiter_platform_fee_exceeds_reviewed_ceiling');
assert.equal(bindJupiterV6RouteToReviewIntent(created.reviewIntent,
  { ...route, routePlan: [{ percent: 99 }] }, context).reason,
  'jupiter_route_plan_percent_total_invalid');
assert.equal(bindJupiterV6RouteToReviewIntent(created.reviewIntent,
  { ...route, instruction: 'routeWithTokenLedger' }, context).reason,
  'unsupported_jupiter_route_shape_for_exact_in_review');
assert.equal(bindJupiterV6RouteToReviewIntent(created.reviewIntent, route,
  { ...context, expectedCluster: 'mainnet-beta' }).reason,
  'review_intent_invalid:active_cluster_does_not_match_review_intent');
assert.equal(bindJupiterV6RouteToReviewIntent(created.reviewIntent,
  { ...route, ok: false }, context).reason,
  'structurally_decoded_jupiter_route_required');
console.log('Jupiter review-intent binding tests passed; no transaction or wallet authorization is granted.');
