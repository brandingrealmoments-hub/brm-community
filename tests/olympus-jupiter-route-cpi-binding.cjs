'use strict';
const assert=require('node:assert/strict');
const {bindJupiterRoutePlanToObservedCpis}=require('../olympus-jupiter-route-cpi-binding');
const {PROGRAM_ID}=require('../olympus-jupiter-v6-route-args');
const route='e517cb977ae3ad2a';
const ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(bytes){let n=BigInt('0x'+Buffer.from(bytes).toString('hex'));let s='';while(n>0n){s=ALPHABET[Number(n%58n)]+s;n/=58n;}for(let i=0;i<bytes.length&&bytes[i]===0;i++)s='1'+s;return s||'1';}
function u64(n){const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b;}
const routeBytes=Buffer.concat([Buffer.from(route,'hex'),Buffer.from([1,0,0,0,7,100,0,1]),u64(100),u64(90),Buffer.from([50,0,2])]);
const dex='11111111111111111111111111111112', disc='0102030405060708';
const resolved={ok:true,outerInstructions:[{programId:PROGRAM_ID,data:b58(routeBytes)}],
 innerInstructionGroups:[{index:0,instructions:[{programId:dex,data:b58(Buffer.from(disc,'hex')),stackHeight:2,accountIndexes:[1,2]}]}]};
const empty={schemaVersion:1,entries:[]};
assert.equal(bindJupiterRoutePlanToObservedCpis({resolvedTransaction:resolved,outerIndex:0,programRegistry:empty,routeLegRegistry:empty,cluster:'mainnet-beta'}).reason,'route_variant_mapping_missing_or_ambiguous');
const mapping={schemaVersion:1,entries:[{mappingSchemaVersion:1,routeVariant:'Raydium',programId:dex,
 instructionDiscriminatorHex:disc,decoderId:'raydium-cpmm',decoderVersion:'1.0.0',
 cluster:'mainnet-beta',reviewStatus:'independently-reviewed-approved'}]};
const badProgram={schemaVersion:1,entries:[{programId:dex,label:'DEX',cluster:'mainnet-beta',
 deploymentVersion:'v1',binarySha256:'a'.repeat(64),sourceUrl:'https://example.invalid/source',
 verifiedAt:'2026-12-30T00:00:00Z',reviewer:'independent-reviewer',decoderId:'raydium-cpmm',
 decoderVersion:'1.0.0',executable:true,upgradeAuthority:null,accountRoleSchemaVersion:1,
 supportedInstructionKinds:['swap'],supportedMessageVersions:['legacy'],status:'independently-reviewed-approved'}]};
let r=bindJupiterRoutePlanToObservedCpis({resolvedTransaction:resolved,outerIndex:0,programRegistry:badProgram,routeLegRegistry:mapping,cluster:'mainnet-beta'});
assert.equal(r.ok,true);assert.equal(r.routeLegCount,1);assert.equal(r.matchedCpiCount,1);
assert.equal(r.cpiSemanticsVerified,false);assert.equal(r.executionAuthorized,false);
const noCpi={...resolved,innerInstructionGroups:[{index:0,instructions:[]}]};
assert.equal(bindJupiterRoutePlanToObservedCpis({resolvedTransaction:noCpi,outerIndex:0,programRegistry:badProgram,routeLegRegistry:mapping,cluster:'mainnet-beta'}).reason,'route_leg_cpi_match_missing_or_ambiguous');
const extra={...resolved,innerInstructionGroups:[{index:0,instructions:[...resolved.innerInstructionGroups[0].instructions,{...resolved.innerInstructionGroups[0].instructions[0]}]}]};
assert.equal(bindJupiterRoutePlanToObservedCpis({resolvedTransaction:extra,outerIndex:0,programRegistry:badProgram,routeLegRegistry:mapping,cluster:'mainnet-beta'}).reason,'route_leg_cpi_match_missing_or_ambiguous');
assert.equal(bindJupiterRoutePlanToObservedCpis({resolvedTransaction:resolved,outerIndex:9,programRegistry:badProgram,routeLegRegistry:mapping,cluster:'mainnet-beta'}).reason,'jupiter_outer_instruction_index_invalid');
console.log('Jupiter route-to-CPI structural binding tests passed; semantics and execution remain disabled.');
