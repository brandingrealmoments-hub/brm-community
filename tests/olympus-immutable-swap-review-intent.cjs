'use strict';
const assert = require('node:assert/strict');
const { createSwapReviewIntent, verifySwapReviewIntent } =
  require('../olympus-immutable-swap-review-intent');

const now = Date.parse('2026-12-31T02:00:00.000Z');
const input = {
  intentId: 'intent-fixture-0001',
  quoteId: 'quote-fixture-0001',
  cluster: 'devnet',
  walletAddress: '11111111111111111111111111111111',
  inputMint: 'So11111111111111111111111111111111111111112',
  outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  inputAmountBaseUnits: '10000000',
  minimumOutputBaseUnits: '900000',
  maximumSlippageBps: 100,
  maximumPlatformFeeBps: 0,
  exactIn: true,
  createdAt: '2026-12-31T01:59:00.000Z',
  expiresAt: '2026-12-31T02:04:00.000Z'
};
const created = createSwapReviewIntent(input, { now });
assert.equal(created.ok, true);
assert.equal(Object.isFrozen(created.reviewIntent), true);
const valid = verifySwapReviewIntent(created.reviewIntent, {
  now, expectedWalletAddress: input.walletAddress, expectedCluster: 'devnet'
});
assert.equal(valid.ok, true);
assert.equal(valid.walletApprovalRecorded, false);
assert.equal(valid.signingAuthorized, false);
assert.equal(valid.submissionAuthorized, false);
assert.equal(valid.executionAuthorized, false);

assert.equal(verifySwapReviewIntent({
  ...created.reviewIntent, inputAmountBaseUnits: '99999999'
}, { now }).reason, 'review_intent_digest_mismatch');
assert.equal(verifySwapReviewIntent(created.reviewIntent, {
  now, expectedWalletAddress: 'Vote111111111111111111111111111111111111111'
}).reason, 'connected_wallet_does_not_match_review_intent');
assert.equal(verifySwapReviewIntent(created.reviewIntent, {
  now, expectedCluster: 'mainnet-beta'
}).reason, 'active_cluster_does_not_match_review_intent');
assert.equal(verifySwapReviewIntent(created.reviewIntent, {
  now: Date.parse('2026-12-31T02:05:00.000Z')
}).reason, 'review_intent_expired');
assert.equal(createSwapReviewIntent({ ...input, maximumSlippageBps: 301 }, { now }).reason,
  'review_constraints_invalid');
assert.equal(createSwapReviewIntent({ ...input, inputAmountBaseUnits: '1.2' }, { now }).reason,
  'base_unit_amount_invalid');
console.log('Immutable swap review intent tests passed; no wallet approval or execution is granted.');
