'use strict';
const assert=require('node:assert/strict');
const {observeFinalizedTransaction}=require('../olympus-trusted-rpc-transaction-observation');
const signature='1'.repeat(88);
function fixture(overrides={}) {
  const response={
    slot:123456,
    blockTime:1798500000,
    version:0,
    transaction:{
      signatures:[signature],
      message:{
        accountKeys:['wallet','system-program'],
        header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:1},
        instructions:[{programId:'system-program',accounts:[0,1],data:''}]
      }
    },
    meta:{
      err:null,
      fee:1,
      loadedAddresses:{writable:[],readonly:[]},
      innerInstructions:[],
      preBalances:[1000,500],
      postBalances:[900,600],
      preTokenBalances:[],
      postTokenBalances:[]
    }
  };
  return {...response,...overrides,transaction:overrides.transaction||response.transaction,
    meta:overrides.meta||response.meta};
}
function connection(response) { return {getTransaction:async(sig,config)=>{
  assert.equal(sig,signature);assert.equal(config.commitment,'finalized');
  assert.equal(config.maxSupportedTransactionVersion,0);return response;
}};}
(async()=>{
  let r=await observeFinalizedTransaction(connection(fixture()),signature,{providerId:'test-rpc'});
  assert.equal(r.ok,true);assert.equal(r.slot,123456);
  assert.equal(r.provider.commitment,'finalized');
  assert.equal(r.evidenceLimitations.cryptographicProviderAuthentication,false);
  assert.equal(r.evidenceLimitations.completenessCryptographicallyProven,false);
  assert.equal(r.executionAuthorized,false);assert.equal(r.submissionAuthorized,false);
  assert.equal(r.resolvedInstructions.innerInstructionsPresent,true);

  const jupiterProgram='JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
  const eventBytes=Buffer.concat([
    Buffer.from('40c6cde8260871e2','hex'),
    Buffer.alloc(32,1),Buffer.alloc(32,2),
    Buffer.from([7,0,0,0,0,0,0,0]),
    Buffer.alloc(32,3),Buffer.from([11,0,0,0,0,0,0,0])
  ]);
  const withEventLogs=fixture({meta:{...fixture().meta,logMessages:[
    'Program '+jupiterProgram+' invoke [1]',
    'Program data: '+eventBytes.toString('base64'),
    'Program '+jupiterProgram+' success'
  ]}});
  r=await observeFinalizedTransaction(connection(withEventLogs),signature,{providerId:'test-rpc'});
  assert.equal(r.ok,true);
  assert.equal(r.jupiterEventObservation.events.length,1);
  assert.equal(r.jupiterEventObservation.events[0].type,'SwapEvent');
  assert.equal(r.jupiterEventObservation.events[0].inputAmount,7n);
  assert.equal(r.jupiterEventObservation.events[0].outputAmount,11n);
  assert.equal(r.jupiterEventObservation.eventCollectionComplete,false);
  assert.equal(r.executionAuthorized,false);

  r=await observeFinalizedTransaction(connection(fixture({transaction:{signatures:['2'.repeat(88)],message:fixture().transaction.message}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_transaction_signature_mismatch');
  r=await observeFinalizedTransaction(connection(null),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_transaction_not_found');
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,innerInstructions:null}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_inner_instruction_metadata_missing_or_truncated');
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,preBalances:[1000]}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_lamport_account_coverage_mismatch');
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,preTokenBalances:null}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_token_balance_snapshot_missing');
  const tokenProgram='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
  const validTokenRow={accountIndex:0,mint:'11111111111111111111111111111112',
    owner:'11111111111111111111111111111113',programId:tokenProgram,
    uiTokenAmount:{amount:'1000',decimals:6}};
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,
    preTokenBalances:[validTokenRow],postTokenBalances:[{...validTokenRow,uiTokenAmount:{amount:'900',decimals:6}}]}})),signature,{providerId:'test-rpc'});
  assert.equal(r.ok,true);
  const invalidTokenProgram={...validTokenRow,programId:'not-a-program'};
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,preTokenBalances:[invalidTokenProgram]}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_token_balance_snapshot_malformed_or_ambiguous');
  const invalidMint={...validTokenRow,mint:'not-a-mint'};
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,preTokenBalances:[invalidMint]}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_token_balance_snapshot_malformed_or_ambiguous');
  const malformedTokenRow={accountIndex:0,mint:'mint',owner:'owner',uiTokenAmount:{amount:'01',decimals:6}};
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,preTokenBalances:[malformedTokenRow]}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_token_balance_snapshot_malformed_or_ambiguous');
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,preTokenBalances:[{...malformedTokenRow,uiTokenAmount:{amount:'1',decimals:6}},{...malformedTokenRow,uiTokenAmount:{amount:'2',decimals:6}}]}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_token_balance_snapshot_malformed_or_ambiguous');
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,loadedAddresses:{writable:'bad',readonly:[]}}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_loaded_addresses_missing');
  r=await observeFinalizedTransaction(connection(fixture({meta:{...fixture().meta,err:{InstructionError:[0,'Custom']}}})),signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_transaction_failed_or_error_status_missing');
  r=await observeFinalizedTransaction(connection(fixture()),signature,{providerId:'test-rpc',commitment:'confirmed'});
  assert.equal(r.reason,'finalized_commitment_required');
  r=await observeFinalizedTransaction({getTransaction:async()=>{throw new Error('offline');}},signature,{providerId:'test-rpc'});
  assert.equal(r.reason,'rpc_transaction_fetch_failed');
  r=await observeFinalizedTransaction(connection(fixture()),signature,{});
  assert.equal(r.reason,'rpc_provider_identity_required');
  const cpi=fixture({meta:{...fixture().meta,innerInstructions:[{index:0,instructions:[{programId:'unknown-cpi',accounts:[0],data:'',stackHeight:2}]}]}});
  r=await observeFinalizedTransaction(connection(cpi),signature,{providerId:'test-rpc'});
  assert.equal(r.ok,true);assert.equal(r.semanticAudit.ok,false);
  assert.equal(r.semanticAudit.unresolvedInstructionCount,2);
  assert.ok(r.semanticAudit.unresolvedInstructions.some(ix=>ix.programId==='unknown-cpi'));
  assert.equal(r.executionAuthorized,false);
  console.log('Trusted RPC transaction observation adversarial tests passed; provider metadata remains explicitly untrusted.');
})().catch(error=>{console.error(error);process.exitCode=1;});
