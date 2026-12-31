'use strict';
const assert = require('node:assert/strict');
const { auditRaydiumCpmmCpiEffects } = require('../olympus-raydium-cpi-effect-correlation');

const swap = {
  ok:true, mode:'raydium_cpmm_swap_instruction_structural_audit',
  kind:'swapBaseInput', outerIndex:0, stackHeight:2,
  roles:{
    inputTokenAccount:'user-in', outputTokenAccount:'user-out',
    inputVault:'vault-in', outputVault:'vault-out',
    inputTokenMint:'mint-in', outputTokenMint:'mint-out'
  },
  amounts:{amountIn:'1000',minimumAmountOut:'900'}
};
const transfer = (source,destination,amountBaseUnits,overrides={}) => ({
  decoded:true, kind:'transfer', outerIndex:0, stackHeight:3,
  source,destination,amountBaseUnits,...overrides
});
const bare = [
  transfer('user-in','vault-in','1000'),
  transfer('vault-out','user-out','925')
];
assert.equal(auditRaydiumCpmmCpiEffects({swapInstruction:swap,tokenTransfers:bare,transactionSignature:'1'.repeat(88)}).reason,
  'direct_child_transfer_or_same_slot_mint_evidence_invalid');
assert.equal(auditRaydiumCpmmCpiEffects({swapInstruction:swap,tokenTransfers:bare}).reason,
  'finalized_transaction_signature_required');
assert.equal(auditRaydiumCpmmCpiEffects({swapInstruction:swap,tokenTransfers:bare.slice(0,1),transactionSignature:'1'.repeat(88)}).reason,
  'exactly_two_direct_token_transfer_effects_required');
assert.equal(auditRaydiumCpmmCpiEffects({swapInstruction:{...swap,stackHeight:null},tokenTransfers:bare,transactionSignature:'1'.repeat(88)}).reason,
  'raydium_cpi_position_evidence_required');
assert.equal(auditRaydiumCpmmCpiEffects({swapInstruction:swap,tokenTransfers:[
  transfer('user-in','vault-in','1000'),transfer('vault-out','user-out','925',{sameSlotTokenAccountSnapshotEvidenceProvided:true})
],transactionSignature:'1'.repeat(88)}).reason,'direct_child_transfer_or_same_slot_mint_evidence_invalid');
console.log('Raydium CPI correlation rejects caller-asserted or missing token evidence; execution remains disabled.');
