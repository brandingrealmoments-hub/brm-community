'use strict';
const assert=require('node:assert/strict');
const {SystemProgram}=require('@solana/web3.js');
const {observeFinalizedTransaction}=require('../olympus-trusted-rpc-transaction-observation');
const {verifyFinalizedObservationQuorum}=require('../olympus-finalized-rpc-observation-quorum');
const signature='1'.repeat(88),payer='11111111111111111111111111111112',destination='11111111111111111111111111111113';
function base58(bytes){const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';let n=BigInt('0x'+Buffer.from(bytes).toString('hex')),out='';while(n>0n){const rem=Number(n%58n);out=alphabet[rem]+out;n/=58n;}for(let i=0;i<bytes.length&&bytes[i]===0;i++)out='1'+out;return out||'1';}
function fixture({slot=77,payerPost=899}={}){const data=Buffer.alloc(12);data.writeUInt32LE(2,0);data.writeBigUInt64LE(100n,4);const programId=SystemProgram.programId.toBase58();return {slot,blockTime:1798500000,version:0,transaction:{signatures:[signature],message:{accountKeys:[payer,destination,programId],header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},instructions:[{programIdIndex:2,accounts:[0,1],data:base58(data)}]}},meta:{err:null,fee:1,loadedAddresses:{writable:[],readonly:[]},innerInstructions:[],preBalances:[1000,500,1],postBalances:[payerPost,600,1],preTokenBalances:[],postTokenBalances:[]}};}
async function observe(providerId,value=fixture()){return observeFinalizedTransaction({getTransaction:async()=>value},signature,{providerId});}
(async()=>{
 const a=await observe('rpc-a'),b=await observe('rpc-b');
 const good=verifyFinalizedObservationQuorum([a,b]);
 assert.equal(good.ok,true);assert.equal(good.providerCount,2);assert.equal(good.independentProvidersAgreed,true);
 assert.equal(good.providerAuthenticityVerified,false);assert.equal(good.settlementAuthorized,false);
 assert.equal(verifyFinalizedObservationQuorum([a,a]).reason,'distinct_rpc_provider_ids_required');
 const padded=await observe('rpc-a ');
 assert.equal(verifyFinalizedObservationQuorum([a,padded]).reason,'canonical_rpc_provider_ids_required');
 const controlCharacter=await observe('rpc-\\n');
 assert.equal(verifyFinalizedObservationQuorum([a,controlCharacter]).reason,'canonical_rpc_provider_ids_required');
 assert.equal(verifyFinalizedObservationQuorum([{...a},b]).reason,'issued_finalized_observations_required');
 const changed=await observe('rpc-c',fixture({payerPost:898}));
 assert.equal(verifyFinalizedObservationQuorum([a,changed]).reason,'independent_rpc_observations_disagree');
 const changedSlot=await observe('rpc-d',fixture({slot:78}));
 assert.equal(verifyFinalizedObservationQuorum([a,changedSlot]).reason,'independent_rpc_observations_disagree');
 const changedBlockTime=await observe('rpc-e',{...fixture(),blockTime:1798500001});
 assert.equal(verifyFinalizedObservationQuorum([a,changedBlockTime]).reason,'independent_rpc_observations_disagree');
 const changedLogCount=await observe('rpc-f',{...fixture(),meta:{...fixture().meta,logMessages:['Program log: different']}});
 assert.equal(verifyFinalizedObservationQuorum([a,changedLogCount]).reason,'independent_rpc_observations_disagree');
 assert.equal(verifyFinalizedObservationQuorum([a]).reason,'insufficient_or_excessive_provider_observations');
 assert.equal(verifyFinalizedObservationQuorum([a,b],{minimumProviders:1}).reason,'minimum_provider_count_out_of_range');
 console.log('Finalized RPC quorum regression tests passed; provider agreement is corroboration only.');
})().catch(error=>{console.error(error);process.exitCode=1;});
