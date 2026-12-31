'use strict';
const assert = require('node:assert/strict');
const { auditUnsignedTransactionAgainstReviewIntent } = require('../olympus-unsigned-transaction-review-binding');
assert.equal(auditUnsignedTransactionAgainstReviewIntent({}).reason, 'supported_cluster_required');
assert.equal(auditUnsignedTransactionAgainstReviewIntent({expectedCluster:'devnet'}).reason, 'expected_wallet_required');
assert.equal(auditUnsignedTransactionAgainstReviewIntent({
 expectedCluster:'devnet', expectedWalletAddress:'11111111111111111111111111111111',
 serializedTransactionBase64:'not-base64'
}).reason, 'unsigned_transaction_decode_failed:invalid_base64_transaction');
console.log('Unsigned transaction review binding fail-closed input tests passed.');
