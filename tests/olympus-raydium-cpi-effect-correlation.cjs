'use strict';
const assert = require('node:assert/strict');
const { auditRaydiumCpmmCpiEffects } = require('../olympus-raydium-cpi-effect-correlation');

const swap = {
  ok: true,
  mode: 'raydium_cpmm_swap_instruction_structural_audit',
  kind: 'swapBaseInput',
  outerIndex: 0,
  stackHeight: 2,
  roles: {
    inputTokenAccount: 'user-in',
    outputTokenAccount: 'user-out',
    inputVault: 'vault-in',
    outputVault: 'vault-out',
    inputTokenMint: 'mint-in',
    outputTokenMint: 'mint-out'
  },
  amounts: { amountIn: '1000', minimumAmountOut: '900' }
};
const transfer = (source, destination, mint, amountBaseUnits, overrides = {}) => ({
  decoded: true,
  kind: 'transfer',
  outerIndex: 0,
  stackHeight: 3,
  source,
  destination,
  sourceMint: mint,
  destinationMint: mint,
  amountBaseUnits,
  sameSlotTokenAccountSnapshotEvidenceProvided: true,
  ...overrides
});
const valid = [
  transfer('user-in', 'vault-in', 'mint-in', '1000'),
  transfer('vault-out', 'user-out', 'mint-out', '925')
];
let result = auditRaydiumCpmmCpiEffects({ swapInstruction: swap, tokenTransfers: valid });
assert.equal(result.ok, true);
assert.equal(result.input.amountBaseUnits, '1000');
assert.equal(result.output.amountBaseUnits, '925');
assert.equal(result.completeWalletEffectsReconciled, false);
assert.equal(result.executionAuthorized, false);

assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: swap, tokenTransfers: valid.slice(0, 1) }).reason,
  'exactly_two_direct_token_transfer_effects_required');
assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: { ...swap, stackHeight: null }, tokenTransfers: valid }).reason,
  'raydium_cpi_position_evidence_required');
assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: swap, tokenTransfers: [
  transfer('user-in', 'vault-in', 'mint-in', '999'), valid[1]
] }).reason, 'input_transfer_amount_violates_swap_bound');
assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: swap, tokenTransfers: [
  valid[0], transfer('vault-out', 'user-out', 'mint-out', '899')
] }).reason, 'output_transfer_amount_violates_swap_bound');
assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: swap, tokenTransfers: [
  valid[0], transfer('vault-out', 'user-out', 'wrong-mint', '925')
] }).reason, 'transfer_mints_do_not_match_raydium_swap_roles');
assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: swap, tokenTransfers: [
  valid[0], transfer('vault-out', 'user-out', 'mint-out', '925', { stackHeight: 4 })
] }).reason, 'direct_child_transfer_or_same_slot_mint_evidence_invalid');

const outputSwap = {
  ...swap,
  kind: 'swapBaseOutput',
  amounts: { maximumAmountIn: '1100', amountOut: '900' }
};
assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: outputSwap, tokenTransfers: [
  transfer('user-in', 'vault-in', 'mint-in', '1050'),
  transfer('vault-out', 'user-out', 'mint-out', '900')
] }).ok, true);
assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: outputSwap, tokenTransfers: [
  transfer('user-in', 'vault-in', 'mint-in', '1101'),
  transfer('vault-out', 'user-out', 'mint-out', '900')
] }).reason, 'input_transfer_amount_violates_swap_bound');
assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: outputSwap, tokenTransfers: [
  transfer('user-in', 'vault-in', 'mint-in', '1050'),
  transfer('vault-out', 'user-out', 'mint-out', '901')
] }).reason, 'output_transfer_amount_violates_swap_bound');
assert.equal(auditRaydiumCpmmCpiEffects({ swapInstruction: swap, tokenTransfers: [
  valid[0], transfer('vault-out', 'user-out', 'mint-out', '925', { sameSlotTokenAccountSnapshotEvidenceProvided: false })
] }).reason, 'direct_child_transfer_or_same_slot_mint_evidence_invalid');

console.log('Raydium CPI effect-correlation adversarial tests passed; execution remains disabled.');
