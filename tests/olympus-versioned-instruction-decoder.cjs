'use strict';
const assert=require('node:assert/strict');
const {SystemProgram,PublicKey}=require('@solana/web3.js');
const {decodeRegisteredInstruction}=require('../olympus-versioned-instruction-decoder');
const {auditJupiterBuildResponse}=require('../olympus-jupiter-build-audit');
const {OLYMPUS_PROGRAM_REGISTRY}=require('../olympus-solana-program-registry');

const SYSTEM=SystemProgram.programId.toBase58();
const TOKEN='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const key=()=>PublicKey.unique().toBase58();
const acct=(address=key(),opts={})=>({address,isSigner:!!opts.isSigner,isWritable:opts.isWritable!==false});
const b64=b=>Buffer.from(b).toString('base64');
const transfer=Buffer.alloc(12);transfer.writeUInt32LE(2,0);transfer.writeBigUInt64LE(50n,4);
const systemInstruction={programId:SYSTEM,dataBase64:b64(transfer),accounts:[acct(key(),{isSigner:true}),acct()]};
const fixtureEntry={
 programId:SYSTEM,label:'synthetic System Program fixture',cluster:'devnet',
 deploymentVersion:'fixture-v1',binarySha256:'a'.repeat(64),
 sourceUrl:'https://example.invalid/system-fixture',verifiedAt:'2026-12-28T00:00:00Z',
 reviewer:'offline test fixture',decoderId:'olympus.system-program.transfer',decoderVersion:'1.0.0',
 accountRoleSchemaVersion:1,supportedInstructionKinds:['systemTransfer'],
 supportedMessageVersions:['0'],executable:true,upgradeAuthority:null,
 status:'independently-reviewed-approved'
};
const registry={schemaVersion:1,entries:[fixtureEntry]};
let r=decodeRegisteredInstruction(systemInstruction,{cluster:'devnet',messageVersion:'0',registry});
assert.equal(r.ok,true);assert.equal(r.decoderId,'olympus.system-program.transfer');
assert.equal(r.decoderVersion,'1.0.0');assert.equal(r.policyAllowed,false);
assert.equal(r.signingAuthorized,false);assert.equal(r.submissionAuthorized,false);
assert.equal(decodeRegisteredInstruction(systemInstruction,{cluster:'devnet',messageVersion:'0'}).reason,'program_not_approved');
assert.equal(decodeRegisteredInstruction(systemInstruction,{cluster:'mainnet-beta',messageVersion:'0',registry}).reason,'program_not_approved');
assert.equal(decodeRegisteredInstruction(systemInstruction,{cluster:'devnet',messageVersion:'1',registry}).reason,'unsupported_message_version');
assert.equal(decodeRegisteredInstruction(systemInstruction,{cluster:'devnet',messageVersion:'legacy',registry:{schemaVersion:1,entries:[{...fixtureEntry,decoderVersion:'2.0.0',supportedMessageVersions:['1']}]}}).reason,'decoder_version_mismatch');
assert.equal(decodeRegisteredInstruction(systemInstruction,{cluster:'devnet',messageVersion:'0',registry:{schemaVersion:1,entries:[{...fixtureEntry,supportedInstructionKinds:['swap']}]}}).reason,'decoded_instruction_kind_not_approved');

const ix=(programId=SYSTEM,data=Buffer.alloc(12),accounts=[acct(key(),{isSigner:true}),acct()])=>({programId,accounts:accounts.map(a=>({pubkey:a.address,isSigner:a.isSigner,isWritable:a.isWritable})),data:b64(data)});
const base={
 transactionVersion:'0',computeBudgetInstructions:[],setupInstructions:[],
 swapInstruction:ix(SYSTEM,transfer,systemInstruction.accounts.map(a=>({address:a.address,isSigner:a.isSigner,isWritable:a.isWritable}))),
 cleanupInstruction:null,otherInstructions:[],tipInstruction:null,
 addressesByLookupTableAddress:{},blockhashWithMetadata:{blockhash:Array(32).fill(7),lastValidBlockHeight:12345}
};
r=auditJupiterBuildResponse(base,{cluster:'devnet',registry});
assert.equal(r.structureValid,true);assert.equal(r.instructionAudit[0].decoded,true);
assert.equal(r.instructionAudit[0].decoderVersion,'1.0.0');assert.equal(r.executionAuthorized,false);
r=auditJupiterBuildResponse(base,{cluster:'devnet'});
assert.equal(r.allTopLevelInstructionsDecoded,false);
assert.equal(r.unresolvedInstructions[0].reason,'program_not_approved');
r=auditJupiterBuildResponse({...base,setupInstructions:[ix('ComputeBudget111111111111111111111111111111')]},{cluster:'devnet',registry});
assert.equal(r.unresolvedInstructionCount,1);assert.equal(r.unresolvedInstructions[0].group,'setupInstructions');
r=auditJupiterBuildResponse({...base,transactionVersion:'1',computeUnitPrice:'12500'},{cluster:'devnet',registry});
assert.equal(r.reason,undefined);assert.equal(r.instructionAudit[0].reason,'message_version_not_approved');
r=auditJupiterBuildResponse({...base,transactionVersion:'2'},{cluster:'devnet',registry});
assert.equal(r.reason,'unsupported_or_missing_transaction_version');
r=auditJupiterBuildResponse({...base,swapInstruction:{...ix(),data:'***'}},{cluster:'devnet',registry});
assert.equal(r.reason,'instruction_payload_malformed');
r=auditJupiterBuildResponse({...base,addressesByLookupTableAddress:{bad:[key()]}},{cluster:'devnet',registry});
assert.equal(r.reason,'lookup_table_map_malformed');
r=auditJupiterBuildResponse({...base,blockhashWithMetadata:{blockhash:[1],lastValidBlockHeight:1}},{cluster:'devnet',registry});
assert.equal(r.reason,'blockhash_metadata_malformed');
console.log('Versioned decoder dispatch and registry-gated Build audit tests passed; production registry remains empty.');
