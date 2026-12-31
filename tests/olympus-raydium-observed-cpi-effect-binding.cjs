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
 console.log('Raydium observed-CPI binding rejects serialized observations and caller-forged token evidence.');
})().catch(error=>{console.error(error);process.exitCode=1;});
