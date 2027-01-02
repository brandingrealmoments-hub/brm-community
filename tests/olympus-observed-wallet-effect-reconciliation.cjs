'use strict';
const assert=require('node:assert/strict');
const {SystemProgram}=require('@solana/web3.js');
const {observeFinalizedTransaction}=require('../olympus-trusted-rpc-transaction-observation');
const {reconcileObservedWalletEffects,matchesRaydiumTransferEffect,hasUniqueRaydiumTransferMatches}=require('../olympus-observed-wallet-effect-reconciliation');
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
function fixture({payerPost=899,amount=100,fee=1,variant=2,programId=SystemProgram.programId.toBase58(),instructionData=null,accountIndexes=[0,1],accountKeys=null}={}) {
 const data=instructionData||(()=>{const bytes=Buffer.alloc(variant===2?12:4);bytes.writeUInt32LE(variant,0);if(variant===2)bytes.writeBigUInt64LE(BigInt(amount),4);return bytes;})();
 const keys=accountKeys||[payer,destination,programId];
 const programIndex=keys.indexOf(programId);
 return {slot:77,blockTime:1798500000,version:0,
  transaction:{signatures:[signature],message:{
   accountKeys:keys,
   header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},
   instructions:[{programIdIndex:programIndex,accounts:accountIndexes,data:base58(data)}]}},
  meta:{err:null,fee,loadedAddresses:{writable:[],readonly:[]},innerInstructions:[],
   preBalances:[1000,500,1],postBalances:[payerPost,600,1],preTokenBalances:[],postTokenBalances:[]}};
}
async function observe(value){return observeFinalizedTransaction({getTransaction:async()=>value},signature,{providerId:'fixture-rpc'});}
const raydiumItem={innerIndex:4,kind:'transferChecked',outerIndex:2,stackHeight:5,
 accountIndexes:[7,8,9,10],amountBaseUnits:'250'};
const raydiumEffect={innerIndex:4,kind:'transferChecked',outerIndex:2,stackHeight:5,
 sourceAccountIndex:7,destinationAccountIndex:9,amountBaseUnits:'250'};
assert.equal(matchesRaydiumTransferEffect(raydiumItem,raydiumEffect),true);
assert.equal(matchesRaydiumTransferEffect(raydiumItem,{...raydiumEffect,innerIndex:3}),false);
assert.equal(matchesRaydiumTransferEffect({...raydiumItem,innerIndex:3},raydiumEffect),false);
assert.equal(matchesRaydiumTransferEffect(raydiumItem,{...raydiumEffect,sourceAccountIndex:6}),false);
assert.equal(matchesRaydiumTransferEffect(raydiumItem,{...raydiumEffect,amountBaseUnits:'251'}),false);
assert.equal(matchesRaydiumTransferEffect(raydiumItem,{...raydiumEffect,innerIndex:-1}),false);
const secondRaydiumItem={...raydiumItem,innerIndex:5,accountIndexes:[11,8,12,10]};
const secondRaydiumEffect={...raydiumEffect,innerIndex:5,sourceAccountIndex:11,destinationAccountIndex:12};
assert.equal(hasUniqueRaydiumTransferMatches([raydiumItem,secondRaydiumItem],[raydiumEffect,secondRaydiumEffect],20),true);
assert.equal(hasUniqueRaydiumTransferMatches([raydiumItem,secondRaydiumItem],[raydiumEffect,raydiumEffect],20),false);
assert.equal(hasUniqueRaydiumTransferMatches([raydiumItem,secondRaydiumItem],[raydiumEffect,{...secondRaydiumEffect,innerIndex:4}],20),false);
assert.equal(hasUniqueRaydiumTransferMatches([raydiumItem,secondRaydiumItem],[raydiumEffect,secondRaydiumEffect],12),false);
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
 const createAccount=await observe(fixture({variant:0,instructionData:Buffer.alloc(52),accountIndexes:[0,1]}));
 assert.equal(reconcileObservedWalletEffects(createAccount).reason,'observed_instruction_semantics_incomplete');
 const closeData=Buffer.from([9]);
 const closeAccount=await observe(fixture({programId:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',instructionData:closeData,accountIndexes:[0,1,0],accountKeys:[payer,destination,'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA']}));
 assert.equal(reconcileObservedWalletEffects(closeAccount).reason,'observed_instruction_semantics_incomplete');
 const ata=await observe(fixture({programId:'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',instructionData:Buffer.from([1]),accountIndexes:[0,1],accountKeys:[payer,destination,'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL']}));
 assert.equal(reconcileObservedWalletEffects(ata).reason,'observed_instruction_semantics_incomplete');
 const jupiterProgram='JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
 const jupiter=await observe(fixture({
  programId:jupiterProgram,instructionData:Buffer.from('e517cb977ae3ad2a','hex'),
  accountIndexes:[0,1],accountKeys:[payer,destination,jupiterProgram]
 }));
 assert.equal(jupiter.ok,true);
 assert.equal(reconcileObservedWalletEffects(jupiter).reason,'jupiter_v6_semantics_not_reviewed');
 assert.equal(reconcileObservedWalletEffects(jupiter).executionAuthorized,false);
 const badFee=await observe(fixture({fee:-1}));
 assert.equal(badFee.reason,'rpc_transaction_fee_missing_or_malformed');
 console.log('Provenance-bound wallet effect reconciliation tests passed; System transfer plus network fee matched finalized deltas; no signing or broadcast performed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
