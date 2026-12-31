'use strict';
const assert=require('node:assert/strict');
const {SystemProgram}=require('@solana/web3.js');
const {observeFinalizedTransaction}=require('../olympus-trusted-rpc-transaction-observation');
const {reconcileObservedWalletEffects}=require('../olympus-observed-wallet-effect-reconciliation');
const signature='1'.repeat(88);
const payer='11111111111111111111111111111112';
const destination='11111111111111111111111111111113';
function base58(bytes) {
 const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
 let n=BigInt('0x'+Buffer.from(bytes).toString('hex'));
 let out='';
 while(n>0n){const rem=Number(n%58n);out=alphabet[rem]+out;n/=58n;}
 for(let i=0;i<bytes.length&&bytes[i]===0;i++)out='1'+out;
 return out||'1';
}
function fixture({payerPost=899,amount=100,fee=1,variant=2}={}) {
 const data=Buffer.alloc(variant===2?12:4);data.writeUInt32LE(variant,0);
 if(variant===2)data.writeBigUInt64LE(BigInt(amount),4);
 return {slot:77,blockTime:1798500000,version:0,
  transaction:{signatures:[signature],message:{
   accountKeys:[payer,destination,SystemProgram.programId.toBase58()],
   header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},
   instructions:[{programIdIndex:2,accounts:[0,1],data:base58(data)}]}},
  meta:{err:null,fee,loadedAddresses:{writable:[],readonly:[]},innerInstructions:[],
   preBalances:[1000,500,1],postBalances:[payerPost,600,1],preTokenBalances:[],postTokenBalances:[]}};
}
async function observe(value){return observeFinalizedTransaction({getTransaction:async()=>value},signature,{providerId:'fixture-rpc'});}
(async()=>{
 const observation=await observe(fixture());
 assert.equal(observation.ok,true);assert.equal(observation.semanticAudit.ok,true);
 const result=reconcileObservedWalletEffects(observation);
 assert.equal(result.ok,true);assert.equal(result.feeLamports,'1');
 assert.equal(result.reconciledLamportAccounts,3);assert.equal(result.derivedExpectedEffectCount,3);
 assert.equal(result.callerSuppliedExpectedEffectsAccepted,false);
 assert.equal(result.executionAuthorized,false);assert.equal(result.signingAuthorized,false);assert.equal(result.submissionAuthorized,false);
 const mismatch=await observe(fixture({payerPost:898}));
 assert.equal(reconcileObservedWalletEffects(mismatch).reason,'wallet_effect_delta_mismatch');
 const unsupported=await observe(fixture({variant:8}));
 assert.equal(reconcileObservedWalletEffects(unsupported).reason,'observed_instruction_semantics_incomplete');
 assert.equal(reconcileObservedWalletEffects({...observation}).reason,'finalized_rpc_observation_provenance_invalid');
 assert.equal(reconcileObservedWalletEffects(JSON.parse(JSON.stringify(observation))).reason,'finalized_rpc_observation_provenance_invalid');
 assert.equal(reconcileObservedWalletEffects(observation,[],{snapshotComplete:true,semanticCoverageComplete:true}).ok,true);
 assert.equal(reconcileObservedWalletEffects(observation,{raydiumCpiBinding:{ok:true,transactionSignature:signature}}).reason,'unexpected_raydium_cpi_binding_without_observed_swap');
 const badFee=await observe(fixture({fee:-1}));
 assert.equal(badFee.reason,'rpc_transaction_fee_missing_or_malformed');
 console.log('Provenance-bound wallet effect reconciliation tests passed; System transfer plus network fee matched finalized deltas; no signing or broadcast performed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
