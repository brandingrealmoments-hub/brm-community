'use strict';
const assert=require('node:assert/strict');
const {observeFinalizedTransaction}=require('../olympus-trusted-rpc-transaction-observation');
const {bindRaydiumObservedCpiEffects}=require('../olympus-raydium-observed-cpi-effect-binding');
const ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes){
 let n=BigInt('0x'+Buffer.from(bytes).toString('hex'));
 let out='';
 while(n>0n){const r=Number(n%58n);out=ALPHABET[r]+out;n/=58n;}
 for(let i=0;i<bytes.length&&bytes[i]===0;i++)out='1'+out;
 return out||'1';
}
(async()=>{
 const signature='1'.repeat(88);
 const data=Buffer.alloc(12);data.writeUInt32LE(2,0);data.writeBigUInt64LE(1n,4);
 const response={
  slot:123,blockTime:1,version:'legacy',
  transaction:{
   signatures:[signature],
   message:{
    accountKeys:['11111111111111111111111111111112','11111111111111111111111111111113','11111111111111111111111111111111'],
    header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},
    instructions:[{programIdIndex:2,accounts:[0,1],data:base58(data)}]
   }
  },
  meta:{
   err:null,fee:1,innerInstructions:[],loadedAddresses:{writable:[],readonly:[]},
   preBalances:[100,0,1],postBalances:[98,1,1],
   preTokenBalances:[],postTokenBalances:[],logMessages:[]
  }
 };
 const observation=await observeFinalizedTransaction({getTransaction:async()=>response},signature,{providerId:'fixture-rpc',commitment:'finalized'});
 assert.equal(observation.ok,true);
 assert.equal(bindRaydiumObservedCpiEffects({transactionObservation:JSON.parse(JSON.stringify(observation))}).reason,
  'issued_finalized_transaction_observation_required');
 assert.equal(bindRaydiumObservedCpiEffects({transactionObservation:observation,
  tokenAccountEvidence:{ok:true,mode:'raydium_trusted_same_slot_token_evidence_audit_only',
   slot:123,providerId:'fixture-rpc',evidence:[{}]}}).reason,
  'token_account_evidence_provenance_invalid');

 const {validateResolvedTransferEvidence}=require('../olympus-raydium-observed-cpi-effect-binding');
 const src='11111111111111111111111111111112';
 const dst='11111111111111111111111111111113';
 const mint='11111111111111111111111111111114';
 const wrongMint='11111111111111111111111111111115';
 const transferAudit={innerIndex:0,programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  stackHeight:3,kind:'transferChecked',accountIndexes:[4,6,5,7],
  decodedAccounts:[{role:'source',address:src},{role:'mint',address:mint},{role:'destination',address:dst}]};
 const resolvedTransfer={programId:transferAudit.programId,stackHeight:3,accountIndexes:[4,6,5,7],
  accounts:[src,mint,dst,'11111111111111111111111111111116']};
 const authority='11111111111111111111111111111117';
 transferAudit.decodedAccounts.push({role:'authority',address:authority});
 resolvedTransfer.accounts[3]=authority;
 const sourceEvidence={tokenAccount:src,mint,authority};
 const destinationEvidence={tokenAccount:dst,mint,authority:'11111111111111111111111111111118'};
 assert.equal(validateResolvedTransferEvidence({auditInstruction:transferAudit,resolvedInstruction:resolvedTransfer,
  sourceEvidence,destinationEvidence}).ok,true);
 const wrongMintTransfer={...resolvedTransfer,accounts:[src,wrongMint,dst,authority]};
 assert.equal(validateResolvedTransferEvidence({auditInstruction:transferAudit,resolvedInstruction:wrongMintTransfer,
  sourceEvidence,destinationEvidence}).reason,
  'transfer_checked_mint_account_does_not_match_issued_token_account_mints');
 const wrongMintAudit={...transferAudit,decodedAccounts:[{role:'source',address:src},
  {role:'mint',address:wrongMint},{role:'destination',address:dst},{role:'authority',address:authority}]};
 assert.equal(validateResolvedTransferEvidence({auditInstruction:wrongMintAudit,resolvedInstruction:wrongMintTransfer,
  sourceEvidence,destinationEvidence}).reason,
  'transfer_checked_mint_account_does_not_match_issued_token_account_mints');
 const wrongAuthority={...resolvedTransfer,accounts:[src,mint,dst,'11111111111111111111111111111119']};
 assert.equal(validateResolvedTransferEvidence({auditInstruction:transferAudit,resolvedInstruction:wrongAuthority,
  sourceEvidence,destinationEvidence}).reason,
  'transfer_authority_does_not_match_source_token_account_authority');
 const wrongIndex={...resolvedTransfer,accountIndexes:[4,8,5,7]};
 assert.equal(validateResolvedTransferEvidence({auditInstruction:transferAudit,resolvedInstruction:wrongIndex,
  sourceEvidence,destinationEvidence}).reason,'resolved_transfer_instruction_binding_invalid');
 const wrongStack={...resolvedTransfer,stackHeight:4};
 assert.equal(validateResolvedTransferEvidence({auditInstruction:transferAudit,resolvedInstruction:wrongStack,
  sourceEvidence,destinationEvidence}).reason,'resolved_transfer_instruction_binding_invalid');
 const wrongSource={...resolvedTransfer,accounts:['11111111111111111111111111111120',mint,dst,authority]};
 assert.equal(validateResolvedTransferEvidence({auditInstruction:transferAudit,resolvedInstruction:wrongSource,
  sourceEvidence,destinationEvidence}).reason,'resolved_transfer_token_account_evidence_mismatch');
 console.log('Raydium observed-CPI binding rejects serialized observations and caller-forged token evidence.');
})().catch(error=>{console.error(error);process.exitCode=1;});
