'use strict';
const assert = require('node:assert/strict');
const {
  JUPITER_V6_PROGRAM_ID,
  recognizeJupiterV6Route
} = require('../olympus-jupiter-v6-route-decoder');

const accounts = Array.from({length:9},(_,i)=>({
  address:'candidate-account-'+i,
  isSigner:i===1,
  isWritable:i===2 || i===3
}));
const data = Buffer.concat([
  Buffer.from('e517cb977ae3ad2a','hex'),
  Buffer.from([0,0,0,0,0,0,0,0])
]);
const instruction = {
  programId:JUPITER_V6_PROGRAM_ID,
  dataBase64:data.toString('base64'),
  accounts
};

let result = recognizeJupiterV6Route(instruction);
assert.equal(result.ok,true);
assert.equal(result.recognized,true);
assert.equal(result.instruction,'route');
assert.equal(result.semanticDecoded,false);
assert.equal(result.independentlyReviewed,false);
assert.equal(result.walletEffectsVerified,false);
assert.equal(result.registryEligible,false);
assert.equal(result.executionAuthorized,false);
assert.ok(result.unresolvedFields.includes('route_plan_and_nested_amm_cpi_semantics'));

result = recognizeJupiterV6Route({...instruction,programId:'11111111111111111111111111111111'});
assert.equal(result.reason,'not_jupiter_v6_program');
result = recognizeJupiterV6Route({...instruction,dataBase64:Buffer.alloc(8).toString('base64')});
assert.equal(result.reason,'unsupported_jupiter_v6_instruction');
result = recognizeJupiterV6Route({...instruction,dataBase64:'***'});
assert.equal(result.reason,'malformed_instruction_data');
result = recognizeJupiterV6Route({...instruction,accounts:accounts.slice(0,8)});
assert.equal(result.reason,'jupiter_v6_route_account_list_malformed');
result = recognizeJupiterV6Route({...instruction,accounts:[...accounts,{...accounts[0],isWritable:'yes'}]});
assert.equal(result.reason,'jupiter_v6_route_account_list_malformed');
result = recognizeJupiterV6Route(null);
assert.equal(result.reason,'malformed_instruction');
console.log('Jupiter v6 route candidate recognition boundary tests passed; semantic decoding remains blocked.');
