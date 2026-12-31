/* Olympus Exchange · exact-slot Jupiter route-leg mint identity audit.
 * Uses issued finalized transaction and issued legacy SPL account/mint evidence.
 * Token-2022 and unissued/caller-forged evidence fail closed.
 */
'use strict';
const {isIssuedFinalizedObservation}=require('./olympus-trusted-rpc-transaction-observation');
const {isIssuedRaydiumTokenAccountEvidence,SPL_TOKEN_PROGRAM_ID}=require('./olympus-raydium-trusted-token-snapshot-evidence');
function fail(reason,details={}){return {ok:false,mode:'jupiter_leg_mint_identity_audit_only',reason,
 mintPairVerified:false,token2022Supported:false,walletEffectsVerified:false,
 executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,...details};}
function auditJupiterLegMintIdentity({transactionObservation,resolvedTransaction,routeCpiBinding,
 accountRoleAudit,transferAttribution,tokenAccountEvidence}={}) {
 if(!isIssuedFinalizedObservation(transactionObservation))return fail('issued_finalized_transaction_observation_required');
 if(!resolvedTransaction||resolvedTransaction.ok!==true||!Array.isArray(resolvedTransaction.innerInstructionGroups))
  return fail('resolved_transaction_instruction_tree_required');
 if(!routeCpiBinding||routeCpiBinding.ok!==true||!Array.isArray(routeCpiBinding.routeLegs))
  return fail('jupiter_route_cpi_binding_required');
 if(!accountRoleAudit||accountRoleAudit.ok!==true||accountRoleAudit.accountRolesVerified!==true)
  return fail('reviewed_account_role_audit_required');
 if(!transferAttribution||transferAttribution.ok!==true||transferAttribution.transferAttributionVerified!==true)
  return fail('reviewed_transfer_attribution_required');
 if(!tokenAccountEvidence||tokenAccountEvidence.ok!==true||
    tokenAccountEvidence.mode!=='raydium_trusted_same_slot_token_evidence_audit_only'||
    tokenAccountEvidence.slot!==transactionObservation.slot||
    tokenAccountEvidence.providerId!==transactionObservation.provider?.id||
    !Array.isArray(tokenAccountEvidence.evidence))return fail('exact_slot_token_account_evidence_required');
 const evidence=new Map();
 for(const item of tokenAccountEvidence.evidence) {
  if(!isIssuedRaydiumTokenAccountEvidence(item)||item.transactionSignature!==transactionObservation.signature||
     item.slot!==transactionObservation.slot||item.providerId!==transactionObservation.provider?.id||
     item.commitment!=='finalized'||item.tokenProgram!==SPL_TOKEN_PROGRAM_ID||evidence.has(item.tokenAccount))
   return fail('token_account_evidence_provenance_invalid');
  evidence.set(item.tokenAccount,item);
 }
 const group=resolvedTransaction.innerInstructionGroups.find(g=>g.index===routeCpiBinding.transactionOuterIndex);
 if(!group)return fail('jupiter_inner_instruction_group_missing');
 const results=[];
 for(const leg of routeCpiBinding.routeLegs) {
  const roleAudit=accountRoleAudit.routeLegs?.find(x=>x.routeLegIndex===leg.routeLegIndex);
  const transfer=transferAttribution.routeLegs?.find(x=>x.routeLegIndex===leg.routeLegIndex);
  const ix=group.instructions[leg.innerIndex];
  if(!roleAudit||!transfer||!ix||!Array.isArray(ix.accounts))return fail('route_leg_evidence_join_missing');
  const roles=new Map(roleAudit.accountRoles.map(x=>[x.role,x]));
  const inputRole=roles.get('inputTokenAccount'),outputRole=roles.get('outputTokenAccount');
  if(!inputRole||!outputRole||inputRole.index===outputRole.index)return fail('reviewed_input_output_token_account_roles_missing');
  const inputAddress=ix.accounts[inputRole.index],outputAddress=ix.accounts[outputRole.index];
  const input=evidence.get(inputAddress),output=evidence.get(outputAddress);
  if(!input||!output)return fail('route_leg_token_account_snapshot_missing',{routeLegIndex:leg.routeLegIndex});
  if(input.mint===output.mint)return fail('route_leg_input_output_mints_must_differ',{routeLegIndex:leg.routeLegIndex});
  const inputEffect=transfer.transferEffects.find(x=>x.effect==='input');
  const outputEffect=transfer.transferEffects.find(x=>x.effect==='output');
  if(!inputEffect||!outputEffect)return fail('route_leg_transfer_effects_missing');
  const globalInput=leg.accountIndexes[inputRole.index],globalOutput=leg.accountIndexes[outputRole.index];
  const inputBound=(inputEffect.sourceAccountIndex===globalInput||inputEffect.destinationAccountIndex===globalInput);
  const outputBound=(outputEffect.sourceAccountIndex===globalOutput||outputEffect.destinationAccountIndex===globalOutput);
  if(!inputBound||!outputBound)return fail('token_account_evidence_not_bound_to_attributed_transfers');
  results.push(Object.freeze({routeLegIndex:leg.routeLegIndex,routeVariant:leg.routeVariant,
   inputTokenAccount:inputAddress,inputMint:input.mint,inputAuthority:input.authority,
   outputTokenAccount:outputAddress,outputMint:output.mint,outputAuthority:output.authority,
   tokenProgram:SPL_TOKEN_PROGRAM_ID,transactionSlot:transactionObservation.slot}));
 }
 return Object.freeze({ok:true,mode:'jupiter_leg_mint_identity_audit_only',
  status:'route_leg_input_output_mints_bound_to_issued_exact_slot_snapshots',
  routeLegCount:results.length,routeLegs:Object.freeze(results),
  mintPairVerified:true,token2022Supported:false,walletEffectsVerified:false,
  executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,
  warning:'Mint identities and token-account authorities are bound to issued legacy SPL snapshots at the exact finalized transaction slot. This does not prove RPC authenticity/completeness, DEX semantics, realized wallet deltas, or execution safety.'});
}
module.exports={auditJupiterLegMintIdentity};
