'use strict';
const assert=require('node:assert/strict');
const {auditJupiterCpiAccountRoles}=require('../olympus-jupiter-cpi-account-role-gate');
const pid='11111111111111111111111111111112';
const role={role:'pool',index:0,isSigner:false,isWritable:true};
const mapping={schemaVersion:1,entries:[{routeVariant:'Raydium',programId:pid,cluster:'mainnet-beta',
 reviewStatus:'independently-reviewed-approved',decoderId:'raydium-cpmm',decoderVersion:'1.0.0',
 accountCount:1,accountRoles:[role]}]};
const program={schemaVersion:1,entries:[{programId:pid,label:'DEX',cluster:'mainnet-beta',
 deploymentVersion:'v1',binarySha256:'a'.repeat(64),sourceUrl:'https://example.invalid/source',
 verifiedAt:'2026-12-30T00:00:00Z',reviewer:'independent-reviewer',decoderId:'raydium-cpmm',
 decoderVersion:'1.0.0',executable:true,upgradeAuthority:null,accountRoleSchemaVersion:1,
 supportedInstructionKinds:['swap'],supportedMessageVersions:['legacy'],status:'independently-reviewed-approved'}]};
const binding={ok:true,mode:'jupiter_route_cpi_binding_audit_only',transactionOuterIndex:0,
 routeLegs:[{routeLegIndex:0,routeVariant:'Raydium',innerIndex:0}]};
const resolved={ok:true,innerInstructionGroups:[{index:0,instructions:[{programId:pid,accounts:['pool'],
 accountDetails:[{address:'pool',isSigner:false,isWritable:true}]}]}]};
let r=auditJupiterCpiAccountRoles({resolvedTransaction:resolved,routeCpiBinding:binding,
 routeLegRegistry:mapping,programRegistry:program,cluster:'mainnet-beta'});
assert.equal(r.ok,true);assert.equal(r.accountRolesVerified,true);assert.equal(r.executionAuthorized,false);
const tampered={...resolved,innerInstructionGroups:[{index:0,instructions:[{programId:pid,accounts:['pool'],
 accountDetails:[{address:'pool',isSigner:false,isWritable:false}]}]}]};
assert.equal(auditJupiterCpiAccountRoles({resolvedTransaction:tampered,routeCpiBinding:binding,
 routeLegRegistry:mapping,programRegistry:program,cluster:'mainnet-beta'}).reason,'observed_cpi_privileges_do_not_match_reviewed_role');
assert.equal(auditJupiterCpiAccountRoles({resolvedTransaction:resolved,routeCpiBinding:binding,
 routeLegRegistry:{schemaVersion:1,entries:[]},programRegistry:program,cluster:'mainnet-beta'}).reason,'route_leg_mapping_missing_or_ambiguous');
console.log('Jupiter CPI account-role gate tests passed; no role schema is trusted by default.');
