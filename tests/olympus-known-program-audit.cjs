'use strict';
const assert=require('node:assert/strict');
const {SystemProgram,Keypair,PublicKey}=require('@solana/web3.js');
const {decodeKnownProgramInstruction,SYSTEM_PROGRAM_ID,TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID}=require('../olympus-known-program-audit');
const key=()=>Keypair.generate().publicKey.toBase58();
const acct=(address,opts={})=>({address,isSigner:!!opts.isSigner,isWritable:opts.isWritable!==false});
const b64=b=>Buffer.from(b).toString('base64');

const system=Buffer.alloc(12);system.writeUInt32LE(2,0);system.writeBigUInt64LE(123456n,4);
let r=decodeKnownProgramInstruction({programId:SYSTEM_PROGRAM_ID,dataBase64:b64(system),accounts:[acct(key(),{isSigner:true}),acct(key())]});
assert.equal(r.ok,true);assert.equal(r.kind,'systemTransfer');assert.equal(r.amountLamports,'123456');
assert.equal(r.policyAllowed,false);assert.equal(r.signingAuthorized,false);
assert.equal(decodeKnownProgramInstruction({programId:SYSTEM_PROGRAM_ID,dataBase64:b64(system),accounts:[acct(key()),acct(key())]}).reason,'system_transfer_source_must_sign');
assert.equal(decodeKnownProgramInstruction({programId:SYSTEM_PROGRAM_ID,dataBase64:b64(system),accounts:[acct(key(),{isSigner:true,isWritable:false}),acct(key())]}).reason,'system_transfer_accounts_must_be_writable');
const zero=Buffer.alloc(12);zero.writeUInt32LE(2,0);
assert.equal(decodeKnownProgramInstruction({programId:SYSTEM_PROGRAM_ID,dataBase64:b64(zero),accounts:[acct(key(),{isSigner:true}),acct(key())]}).reason,'zero_amount_system_transfer');

const transfer=Buffer.alloc(9);transfer[0]=3;transfer.writeBigUInt64LE(500n,1);
r=decodeKnownProgramInstruction({programId:TOKEN_PROGRAM_ID,dataBase64:b64(transfer),accounts:[acct(key()),acct(key()),acct(key(),{isSigner:true})]});
assert.equal(r.ok,true);assert.equal(r.kind,'transfer');assert.equal(r.amountBaseUnits,'500');assert.equal(r.policyAllowed,false);
const checked=Buffer.alloc(10);checked[0]=12;checked.writeBigUInt64LE(99n,1);checked[9]=6;
r=decodeKnownProgramInstruction({programId:TOKEN_PROGRAM_ID,dataBase64:b64(checked),accounts:[acct(key()),acct(key(),{isWritable:false}),acct(key()),acct(key(),{isSigner:true})]});
assert.equal(r.ok,true);assert.equal(r.kind,'transferChecked');assert.equal(r.decimals,6);
assert.equal(decodeKnownProgramInstruction({programId:TOKEN_2022_PROGRAM_ID,dataBase64:b64(transfer),accounts:[acct(key()),acct(key()),acct(key(),{isSigner:true})]}).reason,'token_2022_extension_semantics_not_supported');
const approval=Buffer.alloc(9);approval[0]=4;
assert.equal(decodeKnownProgramInstruction({programId:TOKEN_PROGRAM_ID,dataBase64:b64(approval),accounts:[acct(key()),acct(key()),acct(key(),{isSigner:true})]}).reason,'unsupported_token_instruction_variant');
assert.equal(decodeKnownProgramInstruction({programId:TOKEN_PROGRAM_ID,dataBase64:b64(Buffer.from([3,0])),accounts:[]}).reason,'malformed_transfer_instruction_data');
assert.equal(decodeKnownProgramInstruction({programId:'BPFLoaderUpgradeab1e11111111111111111111111',dataBase64:'',accounts:[]}).reason,'program_semantics_not_registered');
console.log('Strict native SOL and legacy SPL transfer semantic tests passed; unsupported operations fail closed.');
