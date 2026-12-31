/* Olympus Exchange · Jupiter v6 Anchor event observation parser
 * Parses Anchor SwapEvent/FeeEvent bytes only while Jupiter v6 is the active
 * invocation in supplied transaction logs. Logs are observations, not proof
 * of wallet effects or authenticity; callers must independently bind them to
 * a finalized transaction. This module never authorizes execution.
 */
'use strict';
const PROGRAM_ID='JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
const SWAP_EVENT='40c6cde8260871e2';
const FEE_EVENT='494f4e7fb8d50ddc';
const ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function base58(bytes) {
  let zeros=0; while(zeros<bytes.length && bytes[zeros]===0) zeros++;
  let value=0n; for(const byte of bytes) value=(value<<8n)+BigInt(byte);
  let out=''; while(value>0n){const r=Number(value%58n);value/=58n;out=ALPHABET[r]+out;}
  return '1'.repeat(zeros)+out;
}
function fail(reason,details={}) {
  return {ok:false,reason,events:[],eventCollectionComplete:false,
    walletEffectsVerified:false,executionAuthorized:false,...details};
}
function decodeJupiterV6Events(logMessages) {
  if(!Array.isArray(logMessages)) return fail('transaction_logs_required');
  if(logMessages.length>100000 || logMessages.some(x=>typeof x!=='string' || x.length>1000000)) return fail('malformed_transaction_logs');
  const stack=[],events=[];
  let unrecognizedJupiterData=0,jupiterInvocationCount=0,jupiterCompletedInvocationCount=0;
  let jupiterFailedInvocationCount=0;
  for(let logIndex=0;logIndex<logMessages.length;logIndex++) {
    const line=logMessages[logIndex];
    let m=line.match(/^Program ([1-9A-HJ-NP-Za-km-z]{32,44}) invoke \[(\d+)\]$/);
    if(m) {
      const depth=Number(m[2]);
      if(!Number.isSafeInteger(depth)||depth<1||depth>64||depth!==stack.length+1) {
        return fail('unbalanced_program_log_stack',{logIndex});
      }
      stack.push(m[1]);
      if(m[1]===PROGRAM_ID) jupiterInvocationCount++;
      continue;
    }
    m=line.match(/^Program ([1-9A-HJ-NP-Za-km-z]{32,44}) (success|failed:.*)$/);
    if(m) {
      if(stack.length===0||stack[stack.length-1]!==m[1]) return fail('unbalanced_program_log_stack',{logIndex});
      stack.pop();
      if(m[1]===PROGRAM_ID) {
        if(m[2]==='success') jupiterCompletedInvocationCount++;
        else jupiterFailedInvocationCount++;
      }
      continue;
    }
    if(!line.startsWith('Program data: ') || stack[stack.length-1]!==PROGRAM_ID) continue;
    const encoded=line.slice('Program data: '.length);
    if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
      return fail('malformed_jupiter_event_data',{logIndex});
    }
    const data=Buffer.from(encoded,'base64');
    if(data.toString('base64')!==encoded) return fail('malformed_jupiter_event_data',{logIndex});
    if(data.length<8){unrecognizedJupiterData++;continue;}
    const discriminator=data.subarray(0,8).toString('hex');
    if(discriminator===SWAP_EVENT) {
      if(data.length!==120) return fail('malformed_jupiter_swap_event_payload',{logIndex});
      events.push({type:'SwapEvent',amm:base58(data.subarray(8,40)),inputMint:base58(data.subarray(40,72)),inputAmount:data.readBigUInt64LE(72),outputMint:base58(data.subarray(80,112)),outputAmount:data.readBigUInt64LE(112)});
    } else if(discriminator===FEE_EVENT) {
      if(data.length!==80) return fail('malformed_jupiter_fee_event_payload',{logIndex});
      events.push({type:'FeeEvent',account:base58(data.subarray(8,40)),mint:base58(data.subarray(40,72)),amount:data.readBigUInt64LE(72)});
    } else unrecognizedJupiterData++;
  }
  if(stack.length!==0) return fail('unbalanced_program_log_stack',{remainingDepth:stack.length});
  return {ok:true,programId:PROGRAM_ID,jupiterInvocationSeen:jupiterInvocationCount>0,
    jupiterInvocationCount,jupiterCompletedInvocationCount,jupiterFailedInvocationCount,
    events,unrecognizedJupiterData,eventCollectionComplete:false,semanticDecoded:false,
    walletEffectsVerified:false,registryEligible:false,executionAuthorized:false,
    reason:'events_are_untrusted_log_observations_not_wallet_effect_proof',
    unresolvedFields:['finalized_transaction_binding_and_log_truncation_status',
      'token_account_ownership_and_pre_post_balances','nested_amm_cpi_account_roles',
      'independent_deployed_program_attestation','independent_security_review']};
}
module.exports={PROGRAM_ID,SWAP_EVENT,FEE_EVENT,decodeJupiterV6Events};
