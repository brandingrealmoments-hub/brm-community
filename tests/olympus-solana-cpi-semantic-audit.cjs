'use strict';
const assert=require('node:assert/strict');
const {SystemProgram,Keypair}=require('@solana/web3.js');
const {resolveTransactionInstructionAccounts}=require('../olympus-solana-cpi-account-index-resolver');
const {auditResolvedTransactionSemantics}=require('../olympus-solana-cpi-semantic-audit');
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function toBase58(buffer){
 let n=BigInt('0x'+(buffer.length?buffer.toString('hex'):'0'));
 let out='';
 while(n>0n){const r=Number(n%58n);out=alphabet[r]+out;n/=58n;}
 for(let i=0;i<buffer.length&&buffer[i]===0;i++)out='1'+out;
 return out||'1';
}
const wallet=Keypair.generate().publicKey.toBase58();
const dest=Keypair.generate().publicKey.toBase58();
const native=Buffer.alloc(12);native.writeUInt32LE(2,0);native.writeBigUInt64LE(9000n,4);
const token=Buffer.alloc(10);token[0]=12;token.writeBigUInt64LE(500n,1);token[9]=6;
const tx={message:{
 accountKeys:[wallet,dest,Keypair.generate().publicKey.toBase58(),Keypair.generate().publicKey.toBase58()],
 header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},
 instructions:[{programId:SystemProgram.programId.toBase58(),accounts:[0,1],data:toBase58(native)}]
}};
const meta={loadedAddresses:{writable:[],readonly:[]},innerInstructions:[{index:0,instructions:[
 {programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',accounts:[2,3,1,0],data:toBase58(token),stackHeight:2}
]}]};
const resolved=resolveTransactionInstructionAccounts(tx,meta);
assert.equal(resolved.ok,true);
let r=auditResolvedTransactionSemantics(resolved,{cpiMetadataComplete:true});
assert.equal(r.ok,false, 'inner TransferChecked must fail closed when the fee-payer authority privilege cannot be represented by the narrow role policy');
assert.equal(r.observedInstructionCount,2);
assert.equal(r.instructionAudit[0].kind,'systemTransfer');
assert.equal(r.instructionAudit[1].reason,'unsupported_transfer_account_privileges');
assert.equal(r.instructionAudit[1].stackHeight,2);
assert.equal(r.executionAuthorized,false);
assert.equal(r.signingAuthorized,false);
assert.equal(r.submissionAuthorized,false);

assert.equal(auditResolvedTransactionSemantics(resolved,{}).reason,'complete_inner_instruction_metadata_required');
const unknownMeta={...meta,innerInstructions:[{index:0,instructions:[{programId:'BPFLoaderUpgradeab1e11111111111111111111111',accounts:[0],data:toBase58(Buffer.from([1])),stackHeight:2}]}]};
const unknown=resolveTransactionInstructionAccounts(tx,unknownMeta);
r=auditResolvedTransactionSemantics(unknown,{cpiMetadataComplete:true});
assert.equal(r.ok,false);assert.equal(r.unresolvedInstructionCount,1);
assert.equal(r.unresolvedInstructions[0].scope,'inner');
assert.equal(r.executionAuthorized,false);
const incomplete=resolveTransactionInstructionAccounts({message:{accountKeys:[wallet],instructions:[{programId:SystemProgram.programId.toBase58(),accounts:[0],data:toBase58(native)}]}},{innerInstructions:[]});
assert.equal(incomplete.accountPrivilegesComplete,false);
assert.equal(auditResolvedTransactionSemantics(incomplete,{cpiMetadataComplete:true}).reason,'complete_account_privileges_required');

const raydiumProgram='CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C';
const tokenProgram='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const impossibleMeta={...meta,innerInstructions:[{index:0,instructions:[
 {programId:tokenProgram,accounts:[2,3,1,0],data:toBase58(token),stackHeight:4}
]}]};
const impossible=resolveTransactionInstructionAccounts(tx,impossibleMeta);
assert.equal(auditResolvedTransactionSemantics(impossible,{cpiMetadataComplete:true}).reason,'cpi_stack_height_impossible_jump');
const duplicateGroups=resolveTransactionInstructionAccounts(tx,{...meta,innerInstructions:[
 {index:0,instructions:[{programId:tokenProgram,accounts:[0,1,0],data:toBase58(token),stackHeight:2}]},
 {index:0,instructions:[{programId:tokenProgram,accounts:[0,1,0],data:toBase58(token),stackHeight:2}]}
]});
assert.equal(auditResolvedTransactionSemantics(duplicateGroups,{cpiMetadataComplete:true}).reason,'duplicate_inner_instruction_group');
const missingHeight=resolveTransactionInstructionAccounts(tx,{...meta,innerInstructions:[{index:0,instructions:[
 {programId:tokenProgram,accounts:[0,1,0],data:toBase58(token)}
]}]});
assert.equal(auditResolvedTransactionSemantics(missingHeight,{cpiMetadataComplete:true}).reason,'cpi_stack_height_missing_or_invalid');
const twoOuterTx={message:{...tx.message,instructions:[...tx.message.instructions,...tx.message.instructions]}};
const outOfOrder=resolveTransactionInstructionAccounts(twoOuterTx,{...meta,innerInstructions:[{index:1,instructions:[]},{index:0,instructions:[]}]});
assert.equal(auditResolvedTransactionSemantics(outOfOrder,{cpiMetadataComplete:true}).reason,'inner_instruction_groups_out_of_order');
const token2022Meta={...meta,innerInstructions:[{index:0,instructions:[
 {programId:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',accounts:[0,1,0],data:toBase58(token),stackHeight:2}
]}]};
const token2022=resolveTransactionInstructionAccounts(tx,token2022Meta);
r=auditResolvedTransactionSemantics(token2022,{cpiMetadataComplete:true});
assert.equal(r.ok,false);assert.equal(r.unresolvedInstructions[0].reason,'token_2022_extension_semantics_not_supported');

const raydiumAddresses=Array.from({length:13},()=>Keypair.generate().publicKey.toBase58());
raydiumAddresses[8]=tokenProgram;raydiumAddresses[9]=tokenProgram;
const raydiumData=Buffer.alloc(24);
Buffer.from([143,190,90,218,196,30,51,222]).copy(raydiumData,0);
raydiumData.writeBigUInt64LE(1000n,8);raydiumData.writeBigUInt64LE(900n,16);
const raydiumMeta={loadedAddresses:{writable:[],readonly:[]},innerInstructions:[{index:0,instructions:[
 {programId:raydiumProgram,accounts:raydiumAddresses,data:toBase58(raydiumData),stackHeight:2}
]}]};
const raydiumPayer=raydiumAddresses[0];
const raydiumKeys=[wallet,raydiumPayer,
 ...[3,4,5,6,7,12,1,2,8,10,11].map(i=>raydiumAddresses[i]),dest];
const raydiumTx={message:{...tx.message,instructions:[{...tx.message.instructions[0],accounts:[0,2]}],accountKeys:raydiumKeys,header:{
 numRequiredSignatures:2,numReadonlySignedAccounts:1,numReadonlyUnsignedAccounts:6
}}};
const raydiumResolved=resolveTransactionInstructionAccounts(raydiumTx,raydiumMeta);
assert.equal(raydiumResolved.ok,true);
const raydiumAudit=auditResolvedTransactionSemantics(raydiumResolved,{cpiMetadataComplete:true});
if(!raydiumAudit.ok) console.error('RAYDIUM CPI AUDIT DEBUG',JSON.stringify(raydiumAudit,null,2));
assert.equal(raydiumAudit.ok,true);
assert.equal(raydiumAudit.raydiumStructuralOnlyCount,1);
assert.equal(raydiumAudit.completeSwapSemanticsVerified,false);
assert.equal(raydiumAudit.instructionAudit[1].kind,'swapBaseInput');
assert.equal(raydiumAudit.instructionAudit[1].classification,'structural_only');
assert.equal(raydiumAudit.instructionAudit[1].swapAmounts.amountIn,'1000');
assert.equal(raydiumAudit.instructionAudit[1].swapAmounts.minimumAmountOut,'900');
assert.equal(raydiumAudit.executionAuthorized,false);

console.log('Resolved outer/CPI semantic audit tests passed; pinned Raydium swaps are structural-only and execution remains disabled.');
