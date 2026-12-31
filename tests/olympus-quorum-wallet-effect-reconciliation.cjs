'use strict';
const assert=require('node:assert/strict');
const {SystemProgram}=require('@solana/web3.js');
const {observeFinalizedTransaction}=require('../olympus-trusted-rpc-transaction-observation');
const {verifyFinalizedObservationQuorum}=require('../olympus-finalized-rpc-observation-quorum');
const {reconcileQuorumWalletEffects}=require('../olympus-quorum-wallet-effect-reconciliation');
const signature='1'.repeat(88),payer='11111111111111111111111111111112',destination='11111111111111111111111111111113';
function base58(bytes){const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=BigInt('0x'+Buffer.from(bytes).toString('hex')),out='';while(n>0n){const rem=Number(n%58n);out=alphabet[rem]+out;n/=58n;}for(let i=0;i<bytes.length&&bytes[i]===0;i++)out='1'+out;return out||'1';}
function fixture(payerPost=899){const data=Buffer.alloc(12);data.writeUInt32LE(2,0);data.writeBigUInt64LE(100n,4);const program=SystemProgram.programId.toBase58();return {slot:77,blockTime:1798500000,version:0,transaction:{signatures:[signature],message:{accountKeys:[payer,destination,program],header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},instructions:[{programIdIndex:2,accounts:[0,1],data:base58(data)}]}},meta:{err:null,fee:1,loadedAddresses:{writable:[],readonly:[]},innerInstructions:[],preBalances:[1000,500,1],postBalances:[payerPost,600,1],preTokenBalances:[],postTokenBalances:[]}};}
async function observation(id,raw=fixture()){return observeFinalizedTransaction({getTransaction:async()=>raw},signature,{providerId:id});}
(async()=>{
 const a=await observation('provider-a'),b=await observation('provider-b');
 const quorum=verifyFinalizedObservationQuorum([a,b]);
 const result=reconcileQuorumWalletEffects(quorum);
 assert.equal(result.ok,true);assert.equal(result.reconciledLamportAccounts,3);
 assert.equal(result.derivedExpectedEffectCount,3);assert.equal(result.providerCount,2);
 assert.equal(result.settlementAuthorized,false);assert.equal(result.customerApprovalVerified,false);
 assert.equal(reconcileQuorumWalletEffects(a).reason,'issued_finalized_rpc_quorum_required');
 const mismatch=await observation('provider-c',fixture(898));
 const badQuorum=verifyFinalizedObservationQuorum([a,mismatch]);
 assert.equal(reconcileQuorumWalletEffects(badQuorum).reason,'issued_finalized_rpc_quorum_required');
 const wrongEffect=await observation('provider-d',fixture(898));
 const matchingBad=verifyFinalizedObservationQuorum([wrongEffect,await observation('provider-e',fixture(898))]);
 assert.equal(reconcileQuorumWalletEffects(matchingBad).reason,'wallet_effect_reconciliation_blocked');
 assert.equal(reconcileQuorumWalletEffects({...quorum}).reason,'issued_finalized_rpc_quorum_required');
 console.log('Quorum-gated wallet-effect reconciliation regression tests passed; no settlement or broadcast authorized.');
})().catch(error=>{console.error(error);process.exitCode=1;});
