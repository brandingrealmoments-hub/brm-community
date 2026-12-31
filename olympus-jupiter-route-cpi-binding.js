/* Olympus Exchange · Jupiter route-plan to observed DEX CPI binding.
 * Audit-only structural association. A route leg is matched only when an
 * independently approved, cluster-specific mapping pins the DEX program,
 * deployed binary hash, decoder version, and exact instruction discriminator.
 * This does not decode swap semantics or authorize wallet effects.
 */
'use strict';
const {PROGRAM_ID,decodeJupiterV6RouteArguments}=require('./olympus-jupiter-v6-route-args');
const {lookupApprovedProgram}=require('./olympus-solana-program-registry');
const ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const HEX8=/^[a-f0-9]{16}$/;
function fail(reason,details={}) {
 return {ok:false,mode:'jupiter_route_cpi_binding_audit_only',reason,
  routePlanBound:false,cpiSemanticsVerified:false,walletEffectsVerified:false,
  executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,...details};
}
function decodeBase58(value) {
 if(typeof value!=='string'||value.length>8192)return null;
 let n=0n;
 for(const c of value){const d=ALPHABET.indexOf(c);if(d<0)return null;n=n*58n+BigInt(d);}
 let hex=n===0n?'':n.toString(16);if(hex.length%2)hex='0'+hex;
 const body=hex?Buffer.from(hex,'hex'):Buffer.alloc(0);
 let zeros=0;while(zeros<value.length&&value[zeros]==='1')zeros++;
 return Buffer.concat([Buffer.alloc(zeros),body]);
}
function validateMapping(mapping,programRegistry,cluster) {
 if(!mapping||typeof mapping!=='object'||Array.isArray(mapping))return {ok:false,reason:'route_leg_mapping_malformed'};
 if(typeof mapping.routeVariant!=='string'||!mapping.routeVariant||
    typeof mapping.programId!=='string'||!HEX8.test(mapping.instructionDiscriminatorHex)||
    typeof mapping.decoderId!=='string'||typeof mapping.decoderVersion!=='string'||
    mapping.cluster!==cluster||mapping.reviewStatus!=='independently-reviewed-approved'||
    !Number.isInteger(mapping.mappingSchemaVersion)||mapping.mappingSchemaVersion!==1) {
  return {ok:false,reason:'route_leg_mapping_not_independently_approved'};
 }
 const approved=lookupApprovedProgram(programRegistry,mapping.programId,cluster);
 if(!approved.ok)return {ok:false,reason:'route_leg_program_not_approved',upstreamReason:approved.reason};
 const p=approved.entry;
 if(p.decoderId!==mapping.decoderId||p.decoderVersion!==mapping.decoderVersion||
    !p.supportedInstructionKinds.includes('swap')||
    !Number.isInteger(p.accountRoleSchemaVersion)) {
  return {ok:false,reason:'route_leg_decoder_not_bound_to_approved_program'};
 }
 return {ok:true,program:p};
}
function bindJupiterRoutePlanToObservedCpis({resolvedTransaction,outerIndex,programRegistry,routeLegRegistry,cluster}={}) {
 if(!resolvedTransaction||resolvedTransaction.ok!==true||
    !Array.isArray(resolvedTransaction.outerInstructions)||
    !Array.isArray(resolvedTransaction.innerInstructionGroups))return fail('resolved_transaction_instruction_tree_required');
 if(!Number.isSafeInteger(outerIndex)||outerIndex<0||outerIndex>=resolvedTransaction.outerInstructions.length)
  return fail('jupiter_outer_instruction_index_invalid');
 if(!['mainnet-beta','devnet','testnet','localnet'].includes(cluster))return fail('solana_cluster_required');
 const outer=resolvedTransaction.outerInstructions[outerIndex];
 if(outer.programId!==PROGRAM_ID)return fail('outer_instruction_is_not_jupiter_v6');
 const outerBytes=decodeBase58(outer.data);
 if(!outerBytes)return fail('jupiter_outer_instruction_data_malformed');
 const parsed=decodeJupiterV6RouteArguments({programId:PROGRAM_ID,dataBase64:outerBytes.toString('base64')});
 if(!parsed.ok)return fail('jupiter_route_arguments_not_decoded',{upstreamReason:parsed.reason});
 if(!routeLegRegistry||routeLegRegistry.schemaVersion!==1||!Array.isArray(routeLegRegistry.entries))
  return fail('reviewed_route_leg_registry_required');
 if(!programRegistry||!Array.isArray(programRegistry.entries))return fail('approved_program_registry_required');
 const mappings=[];
 for(const step of parsed.routePlan) {
  const candidates=routeLegRegistry.entries.filter(x=>x?.routeVariant===step.swapVariant&&x?.cluster===cluster);
  if(candidates.length!==1)return fail('route_variant_mapping_missing_or_ambiguous',{routeVariant:step.swapVariant,mappingCount:candidates.length});
  const checked=validateMapping(candidates[0],programRegistry,cluster);
  if(!checked.ok)return fail(checked.reason,{routeVariant:step.swapVariant,upstreamReason:checked.upstreamReason||null});
  mappings.push({routeVariant:step.swapVariant,programId:candidates[0].programId,
   instructionDiscriminatorHex:candidates[0].instructionDiscriminatorHex,
   decoderId:candidates[0].decoderId,decoderVersion:candidates[0].decoderVersion,
   accountRoleSchemaVersion:checked.program.accountRoleSchemaVersion});
 }
 const group=resolvedTransaction.innerInstructionGroups.find(x=>x.index===outerIndex);
 if(!group||!Array.isArray(group.instructions))return fail('jupiter_inner_cpi_group_missing');
 const observed=[];
 for(let i=0;i<group.instructions.length;i++) {
  const ix=group.instructions[i], bytes=decodeBase58(ix?.data);
  if(!ix||typeof ix.programId!=='string'||!bytes||bytes.length<8||
     !Array.isArray(ix.accountIndexes)||ix.accountIndexes.length===0||
     !Number.isSafeInteger(ix.stackHeight)||ix.stackHeight<2)
   return fail('inner_cpi_structure_or_stack_height_incomplete',{innerIndex:i});
  observed.push({innerIndex:i,programId:ix.programId,
   discriminatorHex:bytes.subarray(0,8).toString('hex'),
   stackHeight:ix.stackHeight,accountIndexes:ix.accountIndexes});
 }
 const matched=[];
 let cursor=0;
 for(let legIndex=0;legIndex<mappings.length;legIndex++) {
  const mapping=mappings[legIndex];
  const hits=[];
  for(let i=cursor;i<observed.length;i++) {
   if(observed[i].programId===mapping.programId&&
      observed[i].discriminatorHex===mapping.instructionDiscriminatorHex)hits.push(i);
  }
  if(hits.length!==1)return fail('route_leg_cpi_match_missing_or_ambiguous',{
   routeLegIndex:legIndex,routeVariant:mapping.routeVariant,
   matchingCpiCount:hits.length,programId:mapping.programId});
  const hit=hits[0];
  if(matched.some(x=>x.innerIndex===observed[hit].innerIndex))
   return fail('one_cpi_instruction_matched_multiple_route_legs');
  matched.push({...mapping,routeLegIndex:legIndex,innerIndex:observed[hit].innerIndex,
   stackHeight:observed[hit].stackHeight,accountIndexes:[...observed[hit].accountIndexes]});
  cursor=hit+1;
 }
 const mappedSet=new Set(mappings.map(x=>x.programId+':'+x.instructionDiscriminatorHex));
 const unmatchedKnown=observed.filter(ix=>mappedSet.has(ix.programId+':'+ix.discriminatorHex)&&
  !matched.some(m=>m.innerIndex===ix.innerIndex));
 if(unmatchedKnown.length)return fail('additional_mapped_dex_cpi_not_attributed',{unmatchedCpiIndexes:unmatchedKnown.map(x=>x.innerIndex)});
 return Object.freeze({
  ok:true,mode:'jupiter_route_cpi_binding_audit_only',
  status:'every_route_leg_structurally_bound_to_one_reviewed_dex_cpi',
  transactionOuterIndex:outerIndex,routeInstruction:parsed.instruction,
  routeLegCount:parsed.routePlan.length,matchedCpiCount:matched.length,
  routeLegs:Object.freeze(matched.map(x=>Object.freeze(x))),
  routePlanBound:true,routePlanSource:'reparsed_jupiter_v6_instruction_bytes',
  mappingRegistrySchemaVersion:routeLegRegistry.schemaVersion,cluster,
  cpiSemanticsVerified:false,accountRolesVerified:false,mintPairVerified:false,
  realizedAmountsVerified:false,walletEffectsVerified:false,
  executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,
  unresolvedFields:['DEX instruction semantic decoding and account-role validation',
   'route split/percent and multi-hop economic interpretation',
   'token mint and token-account ownership at finalized slot',
   'all CPI transfer/fee/rent/lamport effects',
   'deployed binary and RPC authenticity independent attestation'],
  warning:'Structural route-leg-to-CPI association only. The approved registry must be populated from independently verified deployment evidence and reviewed mappings. A match is not proof of DEX swap semantics or wallet effects.'
 });
}
module.exports={bindJupiterRoutePlanToObservedCpis};
