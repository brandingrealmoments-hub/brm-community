'use strict';
const assert=require('node:assert/strict');
const {PublicKey}=require('@solana/web3.js');
const {observeFinalizedTransaction}=require('../olympus-trusted-rpc-transaction-observation');
const {deriveFinalizedBalanceDeltas}=require('../olympus-finalized-balance-delta-observation');
const signature='1'.repeat(88);
const key=n=>new PublicKey(Buffer.alloc(32,n)).toBase58();
function fixture(meta={}) {
 return {slot:77,blockTime:1798500000,version:0,
  transaction:{signatures:[signature],message:{accountKeys:[key(1),'11111111111111111111111111111111'],
   header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},
   instructions:[{programId:'11111111111111111111111111111111',accounts:[0,1],data:''}]}},
  meta:{err:null,fee:0,loadedAddresses:{writable:[],readonly:[]},innerInstructions:[],
   preBalances:[1000,500],postBalances:[900,600],
   preTokenBalances:[{accountIndex:1,mint:key(2),owner:key(1),programId:key(3),uiTokenAmount:{amount:'1000',decimals:6}}],
   postTokenBalances:[{accountIndex:1,mint:key(2),owner:key(1),programId:key(3),uiTokenAmount:{amount:'875',decimals:6}}],...meta}};
}
(async()=>{
 const connection={getTransaction:async()=>fixture()};
 const observation=await observeFinalizedTransaction(connection,signature,{providerId:'fixture-rpc'});
 assert.equal(observation.ok,true);
 const result=deriveFinalizedBalanceDeltas(observation);
 assert.equal(result.ok,true);
 assert.deepEqual(result.lamportDeltas.map(x=>x.deltaLamports),['-100','100']);
 assert.equal(result.tokenDeltas[0].deltaRawAmount,'-125');
 assert.equal(result.tokenDeltas[0].decimals,6);
 assert.equal(result.executionAuthorized,false);
 assert.equal(deriveFinalizedBalanceDeltas({...observation}).reason,'issued_immutable_finalized_observation_required');
 const missing=await observeFinalizedTransaction({getTransaction:async()=>fixture({postTokenBalances:[]})},signature,{providerId:'fixture-rpc'});
 assert.equal(deriveFinalizedBalanceDeltas(missing).reason,'token_account_set_changed_or_snapshot_incomplete');
 const malformed=await observeFinalizedTransaction({getTransaction:async()=>fixture({preTokenBalances:[{accountIndex:1,mint:key(2),owner:key(1),programId:key(3),uiTokenAmount:{amount:'01',decimals:6}}]})},signature,{providerId:'fixture-rpc'});
 assert.equal(deriveFinalizedBalanceDeltas(malformed).reason,'token_snapshot_malformed_or_duplicate');
 const dup=await observeFinalizedTransaction({getTransaction:async()=>fixture({preTokenBalances:[...fixture().meta.preTokenBalances,...fixture().meta.preTokenBalances]})},signature,{providerId:'fixture-rpc'});
 assert.equal(deriveFinalizedBalanceDeltas(dup).reason,'token_snapshot_malformed_or_duplicate');
 console.log('Finalized balance-delta observation adversarial tests passed; no transaction execution authorized.');
})().catch(error=>{console.error(error);process.exitCode=1;});
