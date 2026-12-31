/* Olympus Exchange · reviewed per-leg token transfer attribution.
 * Only mappings with explicit transfer stack offsets and CPI account roles
 * can attribute legacy SPL transfer observations to a Jupiter route leg.
 */
'use strict';
function fail(reason,details={}){return {ok:false,mode:'jupiter_cpi_transfer_attribution_audit_only',reason,
 transferAttributionVerified:false,mintPairVerified:false,walletEffectsVerified:false,
 executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,...details};}
function amount(v){return typeof v==='string'&&/^(?:0|[1-9][0-9]*)$/.test(v);}
function auditJupiterCpiTransferAttribution({semanticAudit,routeCpiBinding,accountRoleAudit,routeLegRegistry}={}) {
 if(!semanticAudit||semanticAudit.ok!==true||!Array.isArray(semanticAudit.instructionAudit))
  return fail('complete_observed_semantic_instruction_audit_required');
 if(!routeCpiBinding||routeCpiBinding.ok!==true||!Array.isArray(routeCpiBinding.routeLegs))
  return fail('jupiter_route_cpi_binding_required');
 if(!accountRoleAudit||accountRoleAudit.ok!==true||accountRoleAudit.accountRolesVerified!==true||
    !Array.isArray(accountRoleAudit.routeLegs))return fail('reviewed_cpi_account_role_audit_required');
 if(!routeLegRegistry||routeLegRegistry.schemaVersion!==1||!Array.isArray(routeLegRegistry.entries))
  return fail('reviewed_route_leg_registry_required');
 const results=[];
 for(const leg of routeCpiBinding.routeLegs) {
  const mapping=routeLegRegistry.entries.filter(x=>x?.routeVariant===leg.routeVariant&&x?.cluster===routeCpiBinding.cluster);
  if(mapping.length!==1)return fail('route_leg_mapping_missing_or_ambiguous',{routeLegIndex:leg.routeLegIndex});
  const patterns=mapping[0].transferPatterns;
  if(mapping[0].reviewStatus!=='independently-reviewed-approved'||!Array.isArray(patterns)||patterns.length!==2)
   return fail('two_reviewed_input_output_transfer_patterns_required',{routeLegIndex:leg.routeLegIndex});
  const roleAudit=accountRoleAudit.routeLegs.find(x=>x.routeLegIndex===leg.routeLegIndex);
  if(!roleAudit||!Array.isArray(roleAudit.accountRoles))return fail('route_leg_account_roles_missing');
  const roleMap=new Map(roleAudit.accountRoles.map(x=>[x.role,x]));
  const attributed=[];
  for(const pattern of patterns) {
   if(!pattern||!['input','output'].includes(pattern.effect)||!['transfer','transferChecked'].includes(pattern.kind)||
      !Number.isSafeInteger(pattern.relativeStackHeight)||pattern.relativeStackHeight<1||
      !roleMap.has(pattern.sourceRole)||!roleMap.has(pattern.destinationRole))
    return fail('transfer_pattern_schema_malformed',{routeLegIndex:leg.routeLegIndex});
   const sourceRole=roleMap.get(pattern.sourceRole),destinationRole=roleMap.get(pattern.destinationRole);
   const sourceGlobal=leg.accountIndexes[sourceRole.index],destinationGlobal=leg.accountIndexes[destinationRole.index];
   if(!Number.isSafeInteger(sourceGlobal)||!Number.isSafeInteger(destinationGlobal)||sourceGlobal===destinationGlobal)
    return fail('transfer_pattern_account_role_indexes_invalid',{routeLegIndex:leg.routeLegIndex});
   const expectedHeight=leg.stackHeight+pattern.relativeStackHeight;
   const hits=semanticAudit.instructionAudit.filter(ix=>ix.scope==='inner'&&ix.outerIndex===routeCpiBinding.transactionOuterIndex&&
    ix.stackHeight===expectedHeight&&ix.kind===pattern.kind&&ix.decoded===true&&
    Array.isArray(ix.accountIndexes)&&amount(ix.amountBaseUnits)&&
    ix.accountIndexes[0]===sourceGlobal&&ix.accountIndexes[ix.kind==='transferChecked'?2:1]===destinationGlobal);
   if(hits.length!==1)return fail('route_leg_transfer_missing_or_ambiguous',{
    routeLegIndex:leg.routeLegIndex,effect:pattern.effect,matchingTransferCount:hits.length});
   const transfer=hits[0];
   attributed.push(Object.freeze({effect:pattern.effect,kind:pattern.kind,
    outerIndex:transfer.outerIndex,stackHeight:transfer.stackHeight,
    sourceAccountIndex:sourceGlobal,destinationAccountIndex:destinationGlobal,
    amountBaseUnits:transfer.amountBaseUnits}));
  }
  if(new Set(attributed.map(x=>x.effect)).size!==2)return fail('input_output_transfer_effects_not_distinct');
  results.push(Object.freeze({routeLegIndex:leg.routeLegIndex,routeVariant:leg.routeVariant,
   transferEffects:Object.freeze(attributed)}));
 }
 return Object.freeze({ok:true,mode:'jupiter_cpi_transfer_attribution_audit_only',
  status:'reviewed_input_output_transfer_patterns_matched',
  routeLegCount:results.length,routeLegs:Object.freeze(results),
  transferAttributionVerified:true,mintPairVerified:false,walletEffectsVerified:false,
  executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,
  warning:'Transfer instruction indexes and amounts are attributed to reviewed per-leg patterns only. Mint identity, token-account ownership, complete CPI effects, fees, and total wallet deltas remain unverified.'});
}
module.exports={auditJupiterCpiTransferAttribution};
