'use strict';
const assert=require('node:assert/strict');
const {auditJupiterCpiTransferAttribution}=require('../olympus-jupiter-cpi-transfer-attribution');
const leg={routeLegIndex:0,routeVariant:'Raydium',stackHeight:2,accountIndexes:[10,11,12,13]};
const binding={ok:true,transactionOuterIndex:0,cluster:'mainnet-beta',routeLegs:[leg]};
const roles={ok:true,accountRolesVerified:true,routeLegs:[{routeLegIndex:0,accountRoles:[
 {role:'userInput',index:0},{role:'poolInput',index:1},{role:'poolOutput',index:2},{role:'userOutput',index:3}]}]};
const registry={schemaVersion:1,entries:[{routeVariant:'Raydium',cluster:'mainnet-beta',
 reviewStatus:'independently-reviewed-approved',transferPatterns:[
 {effect:'input',kind:'transferChecked',relativeStackHeight:1,sourceRole:'userInput',destinationRole:'poolInput'},
 {effect:'output',kind:'transferChecked',relativeStackHeight:1,sourceRole:'poolOutput',destinationRole:'userOutput'}]}]};
const semantic={ok:true,instructionAudit:[
 {scope:'inner',outerIndex:0,stackHeight:3,kind:'transferChecked',decoded:true,
  accountIndexes:[10,99,11,98],amountBaseUnits:'100'},
 {scope:'inner',outerIndex:0,stackHeight:3,kind:'transferChecked',decoded:true,
  accountIndexes:[12,97,13,96],amountBaseUnits:'90'}]};
let r=auditJupiterCpiTransferAttribution({semanticAudit:semantic,routeCpiBinding:binding,accountRoleAudit:roles,routeLegRegistry:registry});
assert.equal(r.ok,true);assert.equal(r.transferAttributionVerified,true);assert.equal(r.walletEffectsVerified,false);
const missing={...semantic,instructionAudit:semantic.instructionAudit.slice(0,1)};
assert.equal(auditJupiterCpiTransferAttribution({semanticAudit:missing,routeCpiBinding:binding,accountRoleAudit:roles,routeLegRegistry:registry}).reason,'route_leg_transfer_missing_or_ambiguous');
console.log('Jupiter per-leg transfer attribution tests passed; effects remain audit-only.');
