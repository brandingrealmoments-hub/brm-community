'use strict';
const assert = require('node:assert/strict');
const { PROGRAM_ID, decodeJupiterV6RouteArguments } = require('../olympus-jupiter-v6-route-args');

function u64(value) { const b=Buffer.alloc(8); b.writeBigUInt64LE(BigInt(value)); return b; }
function build(steps, amounts=[123n,456n], slippage=50, fee=2) {
  const parts=[Buffer.from('e517cb977ae3ad2a','hex')];
  const count=Buffer.alloc(4); count.writeUInt32LE(steps.length); parts.push(count);
  for (const s of steps) {
    const payload = s.extra || (s.payload===undefined?[]:[s.payload]);
    parts.push(Buffer.from([s.variant,...payload,s.percent??100,s.input??0,s.output??1]));
  }
  const slip=Buffer.alloc(2); slip.writeUInt16LE(slippage);
  parts.push(u64(amounts[0]),u64(amounts[1]),slip,Buffer.from([fee]));
  return Buffer.concat(parts).toString('base64');
}
function instr(dataBase64) { return {programId:PROGRAM_ID,dataBase64}; }

function buildLayout(discriminator, steps, {id=null,amountA=31n,amountB=47n,slippage=75,fee=3,tokenLedger=false}={}) {
  const parts=[Buffer.from(discriminator,'hex')];
  if(id!==null) parts.push(Buffer.from([id]));
  const count=Buffer.alloc(4); count.writeUInt32LE(steps.length); parts.push(count);
  for(const s of steps) parts.push(Buffer.from([s.variant,...(s.payload===undefined?[]:[s.payload]),s.percent??100,s.input??0,s.output??1]));
  if(!tokenLedger || discriminator!=='96564774a75d0e68' && discriminator!=='e6798f50779f6aaa') parts.push(u64(amountA));
  parts.push(u64(amountB));
  const slip=Buffer.alloc(2); slip.writeUInt16LE(slippage);
  parts.push(slip,Buffer.from([fee]));
  return Buffer.concat(parts).toString('base64');
}

let r=decodeJupiterV6RouteArguments(instr(build([{variant:7}])));
assert.equal(r.ok,true);
assert.equal(r.structuralDecoded,true);
assert.equal(r.routePlan[0].swapVariant,'Raydium');
assert.equal(r.routePlan[0].percent,100);
assert.equal(r.inAmount,123n);
assert.equal(r.quotedOutAmount,456n);
assert.equal(r.slippageBps,50);
assert.equal(r.platformFeeBps,2);
assert.equal(r.semanticDecoded,false);
assert.equal(r.walletEffectsVerified,false);
assert.equal(r.registryEligible,false);
assert.equal(r.executionAuthorized,false);

r=decodeJupiterV6RouteArguments(instr(build([{variant:8,payload:1},{variant:12,payload:0,percent:25}])));
assert.equal(r.ok,true);
assert.deepEqual(r.routePlan.map(x=>x.swapPayload),[true,'Bid']);
r=decodeJupiterV6RouteArguments(instr(build([{variant:24,payload:1}])));
assert.equal(r.ok,true);
assert.equal(r.routePlan[0].swapPayload,'Ask');
r=decodeJupiterV6RouteArguments(instr(build([{variant:62}])));
assert.equal(r.reason,'unsupported_route_swap_enum_variant');
r=decodeJupiterV6RouteArguments(instr(build([{variant:8,payload:2}])));
assert.equal(r.reason,'invalid_route_swap_boolean_payload');
r=decodeJupiterV6RouteArguments(instr(build([{variant:12,payload:2}])));
assert.equal(r.reason,'invalid_route_swap_side_payload');
r=decodeJupiterV6RouteArguments(instr(build([{variant:0,percent:101}])));
assert.equal(r.reason,'route_step_percent_out_of_bounds');
r=decodeJupiterV6RouteArguments(instr(build([{variant:7}], [0n,456n])));
assert.equal(r.reason,'route_amount_must_be_positive');
r=decodeJupiterV6RouteArguments(instr(build([{variant:7}], [123n,456n], 10001)));
assert.equal(r.reason,'route_slippage_bps_out_of_bounds');
r=decodeJupiterV6RouteArguments(instr(build([])));
assert.equal(r.reason,'route_step_count_out_of_bounds');
r=decodeJupiterV6RouteArguments(instr(build([{variant:7}]).slice(0,-4)));
assert.equal(r.reason,'truncated_route_arguments');
r=decodeJupiterV6RouteArguments(instr(build([{variant:7}])+'AAAA'));
assert.equal(r.reason,'malformed_instruction_data');
r=decodeJupiterV6RouteArguments({...instr(build([{variant:7}])),programId:'11111111111111111111111111111111'});
assert.equal(r.reason,'not_jupiter_v6_program');

r=decodeJupiterV6RouteArguments(instr(build([{variant:61,payload:1}])));
assert.equal(r.ok,true);
assert.equal(r.routePlan[0].swapVariant,'SolFi');
assert.equal(r.routePlan[0].swapPayload,true);
r=decodeJupiterV6RouteArguments(instr(build([{variant:62}])));
assert.equal(r.reason,'unsupported_route_swap_enum_variant');
r=decodeJupiterV6RouteArguments(instr(build([{variant:47,payload:1,extra:[1,1,1,0,0,0,1,3]}])));
assert.equal(r.ok,true);
assert.deepEqual(r.routePlan[0].swapPayload,[true,{slices:[{accountsType:'TransferHookB',length:3}]}]);

const variants=[
  ['96564774a75d0e68','routeWithTokenLedger',{tokenLedger:true}],
  ['d033ef977b2bed5c','exactOutRoute',{}],
  ['c1209b3341d69c81','sharedAccountsRoute',{id:7}],
  ['e6798f50779f6aaa','sharedAccountsRouteWithTokenLedger',{id:8,tokenLedger:true}],
  ['b0d169a89a7d453e','sharedAccountsExactOutRoute',{id:9}]
];
for(const [disc,name,options] of variants) {
  const parsed=decodeJupiterV6RouteArguments(instr(buildLayout(disc,[{variant:7}],options)));
  assert.equal(parsed.ok,true,name);
  assert.equal(parsed.instruction,name);
  assert.equal(parsed.routePlan[0].swapVariant,'Raydium');
  assert.equal(parsed.semanticDecoded,false);
  assert.equal(parsed.executionAuthorized,false);
}
console.log('Jupiter v6 route argument structural decoder tests passed; semantic authorization remains disabled.');
