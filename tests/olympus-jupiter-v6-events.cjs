'use strict';
const assert=require('node:assert/strict');
const {PROGRAM_ID,decodeJupiterV6Events}=require('../olympus-jupiter-v6-events');
const DEX='675kPX9MHTjS2zt1qfr1NYHuzevZ2F8Y6gV9F6F9';
function key(fill){return Buffer.alloc(32,fill);}
function logData(discriminator,fields){return 'Program data: '+Buffer.concat([Buffer.from(discriminator,'hex'),...fields]).toString('base64');}
const swap=logData('40c6cde8260871e2',[key(1),key(2),Buffer.from([5,0,0,0,0,0,0,0]),key(3),Buffer.from([9,0,0,0,0,0,0,0])]);
const fee=logData('494f4e7fb8d50ddc',[key(4),key(5),Buffer.from([2,0,0,0,0,0,0,0])]);
let r=decodeJupiterV6Events([
 'Program '+PROGRAM_ID+' invoke [1]','Program '+DEX+' invoke [2]',
 'Program data: '+Buffer.from('not-jupiter').toString('base64'),
 'Program '+DEX+' success',swap,fee,'Program '+PROGRAM_ID+' success'
]);
assert.equal(r.ok,true);assert.equal(r.events.length,2);
assert.equal(r.events[0].type,'SwapEvent');assert.equal(r.events[0].inputAmount,5n);
assert.equal(r.events[0].outputAmount,9n);assert.equal(r.jupiterInvocationCount,1);
assert.equal(r.jupiterCompletedInvocationCount,1);assert.equal(r.jupiterFailedInvocationCount,0);
assert.equal(r.events[1].type,'FeeEvent');assert.equal(r.events[1].amount,2n);
assert.equal(r.eventCollectionComplete,false);assert.equal(r.walletEffectsVerified,false);
assert.equal(r.executionAuthorized,false);
r=decodeJupiterV6Events(['Program '+DEX+' invoke [1]',swap,'Program '+DEX+' success']);
assert.equal(r.events.length,0);
r=decodeJupiterV6Events(['Program '+PROGRAM_ID+' invoke [1]',swap]);
assert.equal(r.reason,'unbalanced_program_log_stack');assert.equal(r.events.length,0);
r=decodeJupiterV6Events(['Program '+PROGRAM_ID+' invoke [1]','Program '+DEX+' invoke [3]']);
assert.equal(r.reason,'unbalanced_program_log_stack');
r=decodeJupiterV6Events(['Program '+PROGRAM_ID+' invoke [1]','Program data: !!!','Program '+PROGRAM_ID+' success']);
assert.equal(r.reason,'malformed_jupiter_event_data');assert.equal(r.events.length,0);
r=decodeJupiterV6Events(['Program '+PROGRAM_ID+' invoke [1]',logData('40c6cde8260871e2',[key(1)]),'Program '+PROGRAM_ID+' success']);
assert.equal(r.reason,'malformed_jupiter_swap_event_payload');assert.equal(r.events.length,0);
r=decodeJupiterV6Events(['Program '+PROGRAM_ID+' invoke [1]','Program '+PROGRAM_ID+' failed: custom program error: 0x1']);
assert.equal(r.ok,true);assert.equal(r.jupiterFailedInvocationCount,1);
r=decodeJupiterV6Events(null);assert.equal(r.reason,'transaction_logs_required');
console.log('Jupiter v6 event parser strict payload and invocation tests passed; logs remain untrusted.');
