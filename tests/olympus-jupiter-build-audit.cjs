'use strict';
const assert=require('node:assert/strict');
const {PublicKey,SystemProgram}=require('@solana/web3.js');
const {auditJupiterBuildResponse}=require('../olympus-jupiter-build-audit');
const key=()=>PublicKey.unique().toBase58();
const acct=()=>({pubkey:key(),isSigner:false,isWritable:true});
const ix=(programId=SystemProgram.programId.toBase58(),data=Buffer.alloc(12))=>({programId,accounts:[acct(),acct()],data:data.toString('base64')});
const transfer=Buffer.alloc(12);transfer.writeUInt32LE(2,0);transfer.writeBigUInt64LE(50n,4);
const nativeSwap=ix(SystemProgram.programId.toBase58(),transfer); nativeSwap.accounts[0].isSigner=true;
const base={
 transactionVersion:'0',
 computeBudgetInstructions:[],
 setupInstructions:[],
 swapInstruction:nativeSwap,
 cleanupInstruction:null,
 otherInstructions:[],
 tipInstruction:null,
 addressesByLookupTableAddress:{},
 blockhashWithMetadata:{blockhash:Array(32).fill(7),lastValidBlockHeight:12345}
};
let r=auditJupiterBuildResponse(base);
assert.equal(r.structureValid,true);
assert.equal(r.executionAuthorized,false);
assert.equal(r.completeSemanticCoverage,false);
assert.equal(r.instructionAudit[0].kind,'systemTransfer');

r=auditJupiterBuildResponse({...base,setupInstructions:[ix('ComputeBudget111111111111111111111111111111')]});
assert.equal(r.allTopLevelInstructionsDecoded,false);
assert.equal(r.reason,undefined);
assert.equal(r.unresolvedInstructionCount,1);
assert.equal(r.unresolvedInstructions[0].group,'setupInstructions');

r=auditJupiterBuildResponse({...base,tipInstruction:ix()});
assert.equal(r.instructionCount,2);
assert.equal(r.instructionAudit[1].group,'tipInstruction');

// Current Jupiter V2 v1 envelope: no instruction-based CU price or ALTs;
// the compute-unit price is a decimal string on the message configuration.
const v1={...base,transactionVersion:'1',computeUnitPrice:'12500'};
r=auditJupiterBuildResponse(v1);
assert.equal(r.structureValid,true);
assert.equal(r.transactionVersion,'1');
assert.equal(r.computeUnitPrice,'12500');
assert.deepEqual(r.lookupTableAddresses,[]);
assert.equal(r.executionAuthorized,false);
assert.equal(r.completeSemanticCoverage,false);

r=auditJupiterBuildResponse({...v1,computeBudgetInstructions:[ix()]});
assert.equal(r.reason,'v1_compute_budget_instructions_must_be_empty');
r=auditJupiterBuildResponse({...v1,addressesByLookupTableAddress:{[key()]:[key()]}});
assert.equal(r.reason,'v1_lookup_table_map_must_be_empty');
r=auditJupiterBuildResponse({...v1,computeUnitPrice:12500});
assert.equal(r.reason,'v1_compute_unit_price_malformed');
r=auditJupiterBuildResponse({...v1,computeUnitPrice:'12.5'});
assert.equal(r.reason,'v1_compute_unit_price_malformed');

r=auditJupiterBuildResponse({...base,transactionVersion:'2'});
assert.equal(r.reason,'unsupported_or_missing_transaction_version');
r=auditJupiterBuildResponse({...base,swapInstruction:{...ix(),data:'***'}});
assert.equal(r.reason,'instruction_payload_malformed');
r=auditJupiterBuildResponse({...base,addressesByLookupTableAddress:{bad:[key()]}});
assert.equal(r.reason,'lookup_table_map_malformed');
r=auditJupiterBuildResponse({...base,blockhashWithMetadata:{blockhash:[1],lastValidBlockHeight:1}});
assert.equal(r.reason,'blockhash_metadata_malformed');
r=auditJupiterBuildResponse({...base,otherInstructions:[ix('BPFLoaderUpgradeab1e11111111111111111111111')]});
assert.equal(r.allTopLevelInstructionsDecoded,false);
assert.equal(r.unresolvedInstructionCount,1);
console.log('Jupiter Build v0/v1 envelope fixtures passed; unresolved semantics fail closed.');
