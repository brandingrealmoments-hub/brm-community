'use strict';
const assert=require('node:assert/strict');
const {SystemProgram,PublicKey}=require('@solana/web3.js');
const {decodeKnownProgramInstruction,SYSTEM_PROGRAM_ID,TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID}=require('../olympus-known-program-audit');
const keys=[1,2,3,4,5].map(n=>new PublicKey(Buffer.alloc(32,n)).toBase58());
const account=(address,overrides={})=>({address,isSigner:false,isWritable:false,...overrides});
const b64=b=>Buffer.from(b).toString('base64');
const transfer=Buffer.alloc(12);transfer.writeUInt32LE(2,0);transfer.writeBigUInt64LE(123456n,4);
let r=decodeKnownProgramInstruction({programId:SYSTEM_PROGRAM_ID,dataBase64:b64(transfer),accounts:[account(keys[0],{isSigner:true,isWritable:true}),account(keys[1],{isWritable:true})]});
assert.equal(r.ok,true);assert.equal(r.kind,'systemTransfer');assert.equal(r.amountLamports,'123456');

const checked=Buffer.alloc(10);checked[0]=12;checked.writeBigUInt64LE(99n,1);checked[9]=6;
const validTransferChecked={
 programId:TOKEN_PROGRAM_ID,dataBase64:b64(checked),
 accounts:[
  account(keys[0],{isWritable:true}),
  account(keys[1]),
  account(keys[2],{isWritable:true}),
  account(keys[3],{isSigner:true})
 ]
};
r=decodeKnownProgramInstruction(validTransferChecked);
assert.equal(r.ok,true);assert.equal(r.kind,'transferChecked');assert.equal(r.amountBaseUnits,'99');assert.equal(r.decimals,6);
assert.deepEqual(r.accounts.map(a=>a.role),['sourceTokenAccount','mint','destinationTokenAccount','sourceAuthority']);
assert.ok(Array.isArray(r.chainStateRequired));

const plainTransfer=Buffer.alloc(9);plainTransfer[0]=3;plainTransfer.writeBigUInt64LE(500n,1);
assert.equal(decodeKnownProgramInstruction({programId:TOKEN_PROGRAM_ID,dataBase64:b64(plainTransfer),accounts:[account(keys[0],{isWritable:true}),account(keys[2],{isWritable:true}),account(keys[3],{isSigner:true})]}).reason,'token_instruction_not_supported_for_swap_audit');
const approve=Buffer.alloc(9);approve[0]=4;
assert.equal(decodeKnownProgramInstruction({programId:TOKEN_PROGRAM_ID,dataBase64:b64(approve),accounts:[account(keys[0]),account(keys[1]),account(keys[2],{isSigner:true})]}).reason,'token_instruction_not_supported_for_swap_audit');
assert.equal(decodeKnownProgramInstruction({...validTransferChecked,programId:TOKEN_2022_PROGRAM_ID}).reason,'token_2022_extension_semantics_unverified');
assert.equal(decodeKnownProgramInstruction({...validTransferChecked,accounts:[...validTransferChecked.accounts,account(keys[4],{isSigner:true})]}).reason,'unsupported_token_multisig_or_account_layout');
assert.equal(decodeKnownProgramInstruction({...validTransferChecked,accounts:[...validTransferChecked.accounts.slice(0,3),account(keys[3])]}).reason,'unsupported_transfer_account_privileges');
assert.equal(decodeKnownProgramInstruction({...validTransferChecked,accounts:[account(keys[0],{isWritable:true}),account(keys[1]),account(keys[0],{isWritable:true}),account(keys[3],{isSigner:true})]}).reason,'aliased_transfer_accounts');
const writableMint={...validTransferChecked,accounts:[validTransferChecked.accounts[0],account(keys[1],{isWritable:true}),validTransferChecked.accounts[2],validTransferChecked.accounts[3]]};
assert.equal(decodeKnownProgramInstruction(writableMint).reason,'unsupported_transfer_account_privileges');
const zero=Buffer.alloc(10);zero[0]=12;
assert.equal(decodeKnownProgramInstruction({...validTransferChecked,dataBase64:b64(zero)}).reason,'zero_amount_transfer_not_supported');
assert.equal(decodeKnownProgramInstruction({programId:SYSTEM_PROGRAM_ID,dataBase64:b64(Buffer.from([2,0,0])),accounts:[]}).reason,'truncated_system_instruction');
assert.equal(decodeKnownProgramInstruction({programId:TOKEN_PROGRAM_ID,dataBase64:b64(Buffer.from([12,0])),accounts:[]}).reason,'malformed_token_instruction_data');
assert.equal(decodeKnownProgramInstruction({programId:'BPFLoaderUpgradeab1e11111111111111111111111',dataBase64:'',accounts:[]}).reason,'program_semantics_not_registered');
assert.equal(decodeKnownProgramInstruction({programId:TOKEN_PROGRAM_ID,dataBase64:b64(Buffer.from([255])),accounts:[]}).reason,'unknown_or_unhandled_token_instruction_variant');
assert.equal(decodeKnownProgramInstruction({programId:TOKEN_PROGRAM_ID,dataBase64:b64(checked),accounts:[account('not-a-pubkey'),...validTransferChecked.accounts.slice(1)]}).reason,'malformed_instruction_accounts');
console.log('Known-program audit fixtures passed; only classic SPL TransferChecked layout is decoded.');
