'use strict';
const assert=require('node:assert/strict');
const {SystemProgram,PublicKey,Keypair}=require('@solana/web3.js');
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
const token=Buffer.alloc(9);token[0]=3;token.writeBigUInt64LE(500n,1);
const tx={message:{
 accountKeys:[wallet,dest],
 header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:0},
 instructions:[{programId:SystemProgram.programId.toBase58(),accounts:[0,1],data:toBase58(native)}]
}};
const meta={loadedAddresses:{writable:[],readonly:[]},innerInstructions:[{index:0,instructions:[
 {programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',accounts:[0,1,0],data:toBase58(token),stackHeight:2}
]}]};
const resolved=resolveTransactionInstructionAccounts(tx,meta);
assert.equal(resolved.ok,true);
let r=auditResolvedTransactionSemantics(resolved,{cpiMetadataComplete:true});
if(!r.ok) console.error('CPI AUDIT DEBUG',JSON.stringify(r,null,2));
assert.equal(r.ok,true);
assert.equal(r.observedInstructionCount,2);
assert.equal(r.instructionAudit[0].kind,'systemTransfer');
assert.equal(r.instructionAudit[1].kind,'transfer');
assert.equal(r.instructionAudit[1].stackHeight,2);
assert.equal(r.allTransfersPolicyAllowed,false);
assert.equal(r.executionAuthorized,false);
assert.equal(r.signingAuthorized,false);

assert.equal(auditResolvedTransactionSemantics(resolved,{}).reason,'complete_inner_instruction_metadata_required');
const unknownMeta={...meta,innerInstructions:[{index:0,instructions:[{programId:'BPFLoaderUpgradeab1e11111111111111111111111',accounts:[0],data:toBase58(Buffer.from([1]))}]}]};
const unknown=resolveTransactionInstructionAccounts(tx,unknownMeta);
r=auditResolvedTransactionSemantics(unknown,{cpiMetadataComplete:true});
assert.equal(r.ok,false);assert.equal(r.unresolvedInstructionCount,1);
assert.equal(r.unresolvedInstructions[0].scope,'inner');
assert.equal(r.executionAuthorized,false);
const token2022Meta={...meta,innerInstructions:[{index:0,instructions:[
 {programId:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',accounts:[0,1,0],data:toBase58(token)}
]}]};
const token2022=resolveTransactionInstructionAccounts(tx,token2022Meta);
r=auditResolvedTransactionSemantics(token2022,{cpiMetadataComplete:true});
assert.equal(r.ok,false);assert.equal(r.unresolvedInstructions[0].reason,'token_2022_extension_semantics_not_supported');
const incomplete=resolveTransactionInstructionAccounts({message:{accountKeys:[wallet],instructions:[{programId:SystemProgram.programId.toBase58(),accounts:[0],data:toBase58(native)}]}},{innerInstructions:[]});
assert.equal(incomplete.accountPrivilegesComplete,false);
assert.equal(auditResolvedTransactionSemantics(incomplete,{cpiMetadataComplete:true}).reason,'complete_account_privileges_required');
console.log('Resolved outer/CPI semantic audit tests passed; unknown and unsupported instructions fail closed.');
