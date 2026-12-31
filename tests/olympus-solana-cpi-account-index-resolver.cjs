'use strict';
const assert = require('node:assert/strict');
const { resolveTransactionInstructionAccounts } = require('../olympus-solana-cpi-account-index-resolver');
const tx = { message: {
  accountKeys: ['wallet', 'system', 'token'],
  header: {numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},
  instructions: [{ programIdIndex: 1, accounts: [0], data: 'abc' }]
}};
const meta = {
  loadedAddresses: { writable: ['loaded-w'], readonly: ['loaded-r'] },
  innerInstructions: [{ index: 0, instructions: [
    { programIdIndex: 2, accounts: [0, 3], data: 'cpi', stackHeight: 2 },
    { programId: 'custom-program', accounts: ['wallet', 4], data: 'more' }
  ] }]
};
const good = resolveTransactionInstructionAccounts(tx, meta);
assert.equal(good.ok, true);
assert.equal(good.totalAccountCount, 5);
assert.equal(good.outerInstructions[0].programId, 'system');
assert.deepEqual(good.outerInstructions[0].accounts, ['wallet']);
assert.equal(good.innerInstructionGroups[0].instructions[0].programId, 'token');
assert.deepEqual(good.innerInstructionGroups[0].instructions[0].accounts, ['wallet', 'loaded-w']);
assert.deepEqual(good.innerInstructionGroups[0].instructions[1].accounts, ['wallet', 'loaded-r']);
assert.equal(good.innerInstructionsPresent, true);
assert.equal(good.innerInstructionGroups[0].instructions[0].stackHeight, 2);
assert.equal(good.innerInstructionGroups[0].instructions[1].stackHeight, null);
assert.equal(good.accountPrivilegesComplete, true);
assert.deepEqual(good.outerInstructions[0].accountDetails,[{address:'wallet',isSigner:true,isWritable:true}]);
assert.deepEqual(good.innerInstructionGroups[0].instructions[0].accountDetails,[
 {address:'wallet',isSigner:true,isWritable:true},{address:'loaded-w',isSigner:false,isWritable:true}
]);
assert.equal(good.semanticProgramDecoding, 'not_performed');
assert.equal(resolveTransactionInstructionAccounts(tx, { loadedAddresses: { writable: 'bad', readonly: [] } }).reason, 'loaded_addresses_malformed');
assert.equal(resolveTransactionInstructionAccounts(tx, { loadedAddresses: { writable: ['wallet'], readonly: [] } }).reason, 'duplicate_resolved_message_account_key');
assert.equal(resolveTransactionInstructionAccounts(tx, { loadedAddresses: { writable: [''], readonly: [] } }).reason, 'malformed_loaded_address');
assert.equal(resolveTransactionInstructionAccounts(tx, { innerInstructions: [{ index: 0, instructions: [{ programIdIndex: 99, accounts: [], data: 'x' }] }] }).reason, 'inner_instruction_0_0_program_id_unresolved');
assert.equal(resolveTransactionInstructionAccounts(tx, { innerInstructions: [{ index: 0, instructions: [{ programId: 'p', accounts: [99], data: 'x' }] }] }).reason, 'inner_instruction_0_0_account_index_unresolved');
assert.equal(resolveTransactionInstructionAccounts(tx, { innerInstructions: [{ index: 0, instructions: [{ programId: 'p', accounts: ['not-in-message'], data: 'x' }] }] }).reason, 'inner_instruction_0_0_account_address_not_in_message_keys');
assert.equal(resolveTransactionInstructionAccounts(tx, { innerInstructions: [{ index: 3, instructions: [] }] }).reason, 'inner_instruction_group_malformed');
assert.equal(resolveTransactionInstructionAccounts(tx, { innerInstructions: [{ index: 0, instructions: [{ programId: 'p', accounts: [], data: 'x', stackHeight: 1 }] }] }).reason, 'inner_instruction_0_0_stack_height_malformed');
assert.equal(resolveTransactionInstructionAccounts({ message: { accountKeys: ['wallet'], instructions: [{ programIdIndex: 1, accounts: [] }] } }, {}).reason, 'outer_instruction_0_program_id_unresolved');
assert.equal(resolveTransactionInstructionAccounts({message:{accountKeys:['wallet'],header:{numRequiredSignatures:2,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:0},instructions:[]}},{}).reason,'message_header_privileges_malformed');
console.log('Solana CPI account-index and account-privilege resolver adversarial tests passed.');
