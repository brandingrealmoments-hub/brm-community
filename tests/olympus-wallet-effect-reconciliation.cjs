'use strict';
const assert=require('node:assert/strict');
const {reconcileWalletEffects}=require('../olympus-wallet-effect-reconciliation');
const base={snapshotComplete:true,innerInstructionsComplete:true,semanticCoverageComplete:true,
 unknownCpiCount:0,accountKeyCount:3,contextSlot:900,
 preBalances:[{accountIndex:0,lamports:'1000'},{accountIndex:1,lamports:'500'},{accountIndex:2,lamports:'0'}],
 postBalances:[{accountIndex:0,lamports:'900'},{accountIndex:1,lamports:'600'},{accountIndex:2,lamports:'0'}],
 preTokenBalances:[{accountIndex:2,mint:'MINT_A',owner:'WALLET_A',amount:'1000'}],
 postTokenBalances:[{accountIndex:2,mint:'MINT_A',owner:'WALLET_A',amount:'875'}],
 expectedEffects:[{assetType:'lamport',accountIndex:0,delta:'-100'},
 {assetType:'lamport',accountIndex:1,delta:'100'},
 {assetType:'token',accountIndex:2,mint:'MINT_A',owner:'WALLET_A',delta:'-125'}]};
let r=reconcileWalletEffects(base);
assert.equal(r.ok,true);assert.equal(r.reconciledLamportAccounts,3);
assert.equal(r.reconciledTokenAccounts,1);assert.match(r.warning,/not authorization/);
assert.equal(reconcileWalletEffects({...base,snapshotComplete:false}).reason,'transaction_snapshot_incomplete');
assert.equal(reconcileWalletEffects({...base,innerInstructionsComplete:false}).reason,'inner_instruction_coverage_incomplete');
assert.equal(reconcileWalletEffects({...base,semanticCoverageComplete:false}).reason,'instruction_semantic_coverage_incomplete');
assert.equal(reconcileWalletEffects({...base,unknownCpiCount:1}).reason,'unknown_cpi_effects_present');
assert.equal(reconcileWalletEffects({...base,postBalances:base.postBalances.map((x,i)=>i===1?{...x,lamports:'601'}:x)}).reason,'wallet_effect_delta_mismatch');
assert.equal(reconcileWalletEffects({...base,postTokenBalances:[{...base.postTokenBalances[0],amount:'876'}]}).reason,'wallet_effect_delta_mismatch');
assert.equal(reconcileWalletEffects({...base,preBalances:base.preBalances.slice(0,2),postBalances:base.postBalances.slice(0,2)}).reason,'lamport_snapshot_account_coverage_incomplete');
assert.equal(reconcileWalletEffects({...base,preBalances:[base.preBalances[0],base.preBalances[2],{accountIndex:3,lamports:'0'}],postBalances:[base.postBalances[0],base.postBalances[2],{accountIndex:3,lamports:'0'}]}).reason,'lamport_account_index_out_of_range');
assert.equal(reconcileWalletEffects({...base,preTokenBalances:[]}).reason,'token_account_lifecycle_effect_not_reconciled');
// Token-account creation and closure change the observed token-account set. They
// remain blocked until initialization/close authority, rent, and lamport effects
// have dedicated provenance-bound decoders.
assert.equal(reconcileWalletEffects({...base,preTokenBalances:[],postTokenBalances:base.postTokenBalances}).reason,'token_account_lifecycle_effect_not_reconciled');
assert.equal(reconcileWalletEffects({...base,preTokenBalances:base.preTokenBalances,postTokenBalances:[]}).reason,'token_account_lifecycle_effect_not_reconciled');
assert.equal(reconcileWalletEffects({...base,postTokenBalances:[{...base.postTokenBalances[0],mint:'MINT_B'}]}).reason,'token_account_lifecycle_effect_not_reconciled');
assert.equal(reconcileWalletEffects({...base,postTokenBalances:[{...base.postTokenBalances[0],owner:'WALLET_B'}]}).reason,'token_account_lifecycle_effect_not_reconciled');
assert.equal(reconcileWalletEffects({...base,postBalances:[...base.postBalances,{accountIndex:3,lamports:'0'}]}).reason,'lamport_account_index_out_of_range');
assert.equal(reconcileWalletEffects({...base,preBalances:[...base.preBalances,{accountIndex:0,lamports:'1000'}]}).reason,'malformed_or_duplicate_balance_snapshot');
assert.equal(reconcileWalletEffects({...base,expectedEffects:[{assetType:'token',accountIndex:2,mint:'MINT_A',owner:'WALLET_A',delta:'1.2'}]}).reason,'malformed_expected_effects');
assert.equal(reconcileWalletEffects({...base,expectedEffects:[{assetType:'other',accountIndex:2,delta:'1'}]}).reason,'malformed_expected_effects');
assert.equal(reconcileWalletEffects({...base,contextSlot:-1}).reason,'invalid_transaction_context_slot');
assert.equal(reconcileWalletEffects({...base,accountKeyCount:0}).reason,'invalid_account_key_count');
assert.equal(reconcileWalletEffects({...base,preBalances:null}).reason,'malformed_or_duplicate_balance_snapshot');
console.log('Olympus wallet-effect reconciliation adversarial fixtures passed; no signing or broadcast performed.');
