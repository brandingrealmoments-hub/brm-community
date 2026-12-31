'use strict';
const assert=require('node:assert/strict');
const {PROGRAM_ID}=require('../olympus-jupiter-v6-route-args');
const {auditJupiterBuildIntentBinding}=require('../olympus-jupiter-build-intent-binding');
function u64(n){const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;}
function route({input=1000n,output=900n,slippage=50,fee=2,disc='e517cb977ae3ad2a'}={}){
 const count=Buffer.alloc(4);count.writeUInt32LE(1);
 const step=Buffer.from([7,100,0,1]);
 const slip=Buffer.alloc(2);slip.writeUInt16LE(slippage);
 return {programId:PROGRAM_ID,dataBase64:Buffer.concat([Buffer.from(disc,'hex'),count,step,u64(input),u64(output),slip,Buffer.from([fee])]).toString('base64')};
}
const intent={inputAmountBaseUnits:'1000',minimumOutputBaseUnits:'850',maximumSlippageBps:100,maximumPlatformFeeBps:5,exactIn:true};
let r=auditJupiterBuildIntentBinding({instruction:route(),reviewIntent:intent});
assert.equal(r.ok,true);assert.equal(r.scalarIntentMatched,true);
assert.equal(r.semanticDecoded,false);assert.equal(r.executionAuthorized,false);
assert.equal(r.accountRolesVerified,false);
r=auditJupiterBuildIntentBinding({instruction:route({input:1001n}),reviewIntent:intent});
assert.equal(r.reason,'route_input_amount_mismatch');
r=auditJupiterBuildIntentBinding({instruction:route({output:800n}),reviewIntent:intent});
assert.equal(r.reason,'quoted_output_below_review_minimum');
r=auditJupiterBuildIntentBinding({instruction:route({slippage:101}),reviewIntent:intent});
assert.equal(r.reason,'route_slippage_exceeds_review_ceiling');
r=auditJupiterBuildIntentBinding({instruction:route({fee:6}),reviewIntent:intent});
assert.equal(r.reason,'route_platform_fee_exceeds_review_ceiling');
r=auditJupiterBuildIntentBinding({instruction:route({disc:'d033ef977b2bed5c'}),reviewIntent:intent});
assert.equal(r.reason,'route_exact_in_mode_mismatch');
r=auditJupiterBuildIntentBinding({instruction:route({input:1000n,output:900n,disc:'d033ef977b2bed5c'}),reviewIntent:{...intent,exactIn:false,minimumOutputBaseUnits:'900'}});
assert.equal(r.ok,true);assert.equal(r.instruction,'exactOutRoute');assert.equal(r.executionAuthorized,false);
r=auditJupiterBuildIntentBinding({instruction:{programId:'11111111111111111111111111111111'},reviewIntent:intent});
assert.equal(r.reason,'jupiter_v6_instruction_required');
r=auditJupiterBuildIntentBinding({instruction:route(),reviewIntent:{...intent,maximumSlippageBps:999}});
assert.equal(r.reason,'review_intent_fields_malformed');
console.log('Jupiter scalar intent-binding audit tests passed; no semantic or execution authorization.');
