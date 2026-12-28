'use strict';
const assert = require('node:assert/strict');
const { verifyTransactionMetadataCompleteness } = require('../olympus-rpc-cpi-metadata-completeness');

const transaction = {
  message: {
    accountKeys: ['wallet111', 'program111', 'token111'],
    instructions: [{ programId: 'program111', accounts: [0, 2], data: 'abc' }]
  }
};
const meta = {
  err: null,
  innerInstructions: [{ index: 0, instructions: [{ programId: 'token111', accounts: [0, 2], data: 'xyz', stackHeight: 2 }] }],
  preBalances: [1000, 1, 1],
  postBalances: [900, 1, 1],
  preTokenBalances: [{ accountIndex: 2, mint: 'mint111', uiTokenAmount: { amount: '10', decimals: 6 } }],
  postTokenBalances: [{ accountIndex: 2, mint: 'mint111', uiTokenAmount: { amount: '11', decimals: 6 } }]
};
const good = verifyTransactionMetadataCompleteness(transaction, meta);
assert.equal(good.ok, true);
assert.equal(good.innerInstructionCount, 1);
assert.equal(good.providerAuthenticity, 'not_verified');
assert.equal(good.truncationDetection, 'not_proven');
assert.equal(good.semanticProgramDecoding, 'not_performed');

assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, innerInstructions: null }).reason, 'inner_instructions_missing_or_null');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, innerInstructions: undefined }).reason, 'inner_instructions_missing_or_null');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, innerInstructions: [{ index: 0, instructions: [] }] }).reason, 'inner_instruction_group_empty_or_malformed');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, innerInstructions: [{ index: 1, instructions: meta.innerInstructions[0].instructions }] }).reason, 'inner_instruction_group_index_invalid');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, innerInstructions: [meta.innerInstructions[0], meta.innerInstructions[0]] }).reason, 'duplicate_inner_instruction_group');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, preBalances: undefined }).reason, 'lamport_balance_snapshots_required');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, postBalances: [1] }).reason, 'lamport_balance_account_count_mismatch');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, preTokenBalances: null }).reason, 'preTokenBalances_missing_or_not_array');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, postTokenBalances: [{ accountIndex: 9, mint: 'mint111', uiTokenAmount: { amount: '1', decimals: 6 } }] }).reason, 'postTokenBalances_invalid_account_index');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, postTokenBalances: [{ accountIndex: 2, mint: 'mint111', uiTokenAmount: { amount: '1.5', decimals: 6 } }] }).reason, 'postTokenBalances_malformed_token_amount');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, innerInstructions: [{ index: 0, instructions: [{ programId: 'token111' }] }] }).reason, 'inner_instruction_0_0_opaque_or_truncated_instruction');
assert.equal(verifyTransactionMetadataCompleteness(transaction, { ...meta, innerInstructions: [{ index: 0, instructions: [{ programIdIndex: 99, accounts: [], data: 'abc' }] }] }).reason, 'inner_instruction_0_0_unknown_program');
assert.equal(verifyTransactionMetadataCompleteness({ message: { ...transaction.message, accountKeys: [] } }, meta).reason, 'account_keys_required');

console.log('Solana RPC CPI metadata completeness adversarial tests passed.');
