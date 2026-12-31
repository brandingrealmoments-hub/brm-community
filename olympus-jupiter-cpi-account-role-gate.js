/* Olympus Exchange · reviewed Jupiter DEX CPI account-role gate.
 * Rechecks observed CPI account indexes and privileges against a versioned,
 * independently approved role schema. No role schema is approved by default.
 */
'use strict';
const {lookupApprovedProgram}=require('./olympus-solana-program-registry');
function fail(reason,details={}){return {ok:false,mode:'jupiter_cpi_account_role_gate_audit_only',reason,
 accountRolesVerified:false,mintPairVerified:false,walletEffectsVerified:false,
 executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,...details};}
function auditJupiterCpiAccountRoles({resolvedTransaction,routeCpiBinding,routeLegRegistry,programRegistry,cluster}={}) {
 if(!resolvedTransaction||resolvedTransaction.ok!==true||!Array.isArray(resolvedTransaction.innerInstructionGroups))
  return fail('resolved_cpi_instruction_tree_required');
 if(!routeCpiBinding||routeCpiBinding.ok!==true||routeCpiBinding.mode!=='jupiter_route_cpi_binding_audit_only'||
    !Array.isArray(routeCpiBinding.routeLegs)||routeCpiBinding.routeLegs.length===0)
  return fail('jupiter_route_cpi_binding_required');
 if(!routeLegRegistry||routeLegRegistry.schemaVersion!==1||!Array.isArray(routeLegRegistry.entries))
  return fail('reviewed_route_leg_registry_required');
 const group=resolvedTransaction.innerInstructionGroups.find(g=>g.index===routeCpiBinding.transactionOuterIndex);
 if(!group||!Array.isArray(group.instructions))return fail('matching_inner_instruction_group_missing');
 const results=[];
 for(const leg of routeCpiBinding.routeLegs) {
  const mapping=routeLegRegistry.entries.filter(x=>x?.routeVariant===leg.routeVariant&&x?.cluster===cluster);
  if(mapping.length!==1)return fail('route_leg_mapping_missing_or_ambiguous',{routeLegIndex:leg.routeLegIndex});
  const m=mapping[0], approved=lookupApprovedProgram(programRegistry,m.programId,cluster);
  if(!approved.ok)return fail('route_leg_program_not_approved',{upstreamReason:approved.reason});
  if(m.reviewStatus!=='independently-reviewed-approved'||m.decoderId!==approved.entry.decoderId||
     m.decoderVersion!==approved.entry.decoderVersion||!Array.isArray(m.accountRoles)||
     m.accountRoles.length===0||m.accountRoles.length>128)
   return fail('reviewed_account_role_schema_missing',{routeLegIndex:leg.routeLegIndex});
  const ix=group.instructions[leg.innerIndex];
  if(!ix||ix.programId!==m.programId||!Array.isArray(ix.accountDetails)||!Array.isArray(ix.accounts))
   return fail('observed_cpi_account_details_missing',{routeLegIndex:leg.routeLegIndex});
  const roles=new Set();
  for(const role of m.accountRoles) {
   if(!role||typeof role.role!=='string'||! /^[a-z][a-zA-Z0-9]{1,63}$/.test(role.role)||
      roles.has(role.role)||!Number.isSafeInteger(role.index)||role.index<0||
      role.index>=ix.accountDetails.length||typeof role.isSigner!=='boolean'||typeof role.isWritable!=='boolean')
    return fail('account_role_schema_malformed',{routeLegIndex:leg.routeLegIndex});
   roles.add(role.role);
   const actual=ix.accountDetails[role.index];
   if(!actual||actual.isSigner!==role.isSigner||actual.isWritable!==role.isWritable||
      actual.address!==ix.accounts[role.index])
    return fail('observed_cpi_privileges_do_not_match_reviewed_role',{routeLegIndex:leg.routeLegIndex,role:role.role});
  }
  if(m.accountCount!==ix.accountDetails.length)
   return fail('observed_cpi_account_count_mismatch',{routeLegIndex:leg.routeLegIndex});
  results.push(Object.freeze({routeLegIndex:leg.routeLegIndex,routeVariant:leg.routeVariant,
   programId:m.programId,decoderId:m.decoderId,decoderVersion:m.decoderVersion,
   accountRoleSchemaVersion:approved.entry.accountRoleSchemaVersion,
   accountRoles:Object.freeze(m.accountRoles.map(x=>Object.freeze({...x}))),
   accountCount:ix.accountDetails.length,allDeclaredRolesMatched:true}));
 }
 return Object.freeze({ok:true,mode:'jupiter_cpi_account_role_gate_audit_only',
  status:'reviewed_role_schema_matches_observed_cpi_privileges',
  routeLegCount:results.length,routeLegs:Object.freeze(results),
  accountRolesVerified:true,mintPairVerified:false,realizedAmountsVerified:false,
  walletEffectsVerified:false,executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,
  warning:'Declared account roles and signer/writable privileges match the observed instruction shape. This does not establish token-account ownership, mint identity, DEX semantics, or wallet effects.'});
}
module.exports={auditJupiterCpiAccountRoles};
