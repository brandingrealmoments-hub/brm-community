'use strict';
const assert=require('node:assert/strict');
const {PROGRAM_ID,decodeJupiterV6RouteArguments}=require('../olympus-jupiter-v6-route-args');
const {decodeJupiterV6Events}=require('../olympus-jupiter-v6-events');
const {observeFinalizedTransaction}=require('../olympus-trusted-rpc-transaction-observation');
const {reconcileObservedWalletEffects}=require('../olympus-observed-wallet-effect-reconciliation');
const ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes){let n=BigInt('0x'+Buffer.from(bytes).toString('hex'));let out='';while(n>0n){const r=Number(n%58n);out=ALPHABET[r]+out;n/=58n;}for(let i=0;i<bytes.length&&bytes[i]===0;i++)out='1'+out;return out||'1';}
function u64(n){const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;}
const routeData=Buffer.concat([
 Buffer.from('e517cb977ae3ad2a','hex'),
 Buffer.from([1,0,0,0,7,100,0,1]),
 u64(1000),u64(900),Buffer.from([50,0,2])
]);
const route=decodeJupiterV6RouteArguments({programId:PROGRAM_ID,dataBase64:routeData.toString('base64')});
assert.equal(route.ok,true);
assert.equal(route.structuralDecoded,true);
assert.equal(route.semanticDecoded,false);
assert.equal(route.executionAuthorized,false);
const dex='675kPX9MHTjS2zt1qfr1NYHuzevZ2F8Y6gV9F6F9';
function event(discriminator,fields){return 'Program data: '+Buffer.concat([Buffer.from(discriminator,'hex'),...fields]).toString('base64');}
const key=n=>Buffer.alloc(32,n);
const logs=['Program '+PROGRAM_ID+' invoke [1]','Program '+dex+' invoke [2]',
 event('40c6cde8260871e2',[key(1),key(2),u64(1000),key(3),u64(900)]),
 event('494f4e7fb8d50ddc',[key(4),key(5),u64(2)]),
 'Program '+dex+' success','Program '+PROGRAM_ID+' success'];
const events=decodeJupiterV6Events(logs);
assert.equal(events.ok,true);
assert.equal(events.events.length,2);
assert.equal(events.eventCollectionComplete,false);
assert.equal(events.walletEffectsVerified,false);
assert.equal(events.executionAuthorized,false);
const signature='1'.repeat(88), payer='11111111111111111111111111111112', destination='11111111111111111111111111111113';
const keys=[payer,destination,PROGRAM_ID];
const observation=await observeFinalizedTransaction({getTransaction:async()=>({
 slot:222,blockTime:1798500000,version:0,
 transaction:{signatures:[signature],message:{accountKeys:keys,
  header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},
  instructions:[{programIdIndex:2,accounts:[0,1],data:base58(routeData)}]}},
 meta:{err:null,fee:5000,loadedAddresses:{writable:[],readonly:[]},innerInstructions:[],
  preBalances:[100000,0,1],postBalances:[95000,0,1],preTokenBalances:[],postTokenBalances:[],logMessages:logs}
})},signature,{providerId:'fixture-rpc'});
assert.equal(observation.ok,true);
assert.equal(reconcileObservedWalletEffects(observation).reason,'jupiter_v6_semantics_not_reviewed');
assert.equal(reconcileObservedWalletEffects(observation).executionAuthorized,false);
console.log('Jupiter route arguments + Anchor event observations remain non-authorizing; finalized wallet reconciliation explicitly blocks the route.');
