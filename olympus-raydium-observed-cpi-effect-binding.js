/* Olympus Exchange · bind Raydium CPI transfer effects to one issued finalized observation.
 * This adapter joins the existing structural CPMM decoder, resolved instruction
 * indexes, issued same-slot token-account evidence, and the direct-child CPI
 * correlator. It is audit-only and never authorizes signing or submission.
 */
'use strict';
const { isIssuedFinalizedObservation } = require('./olympus-trusted-rpc-transaction-observation');
const { isIssuedRaydiumTokenAccountEvidence } = require('./olympus-raydium-trusted-token-snapshot-evidence');
const { auditRaydiumCpmmCpiEffects } = require('./olympus-raydium-cpi-effect-correlation');

function fail(reason, details={}) {
  return {ok:false,mode:'raydium_observed_cpi_effect_binding_audit_only',
    executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,reason,...details};
}
function validAccountIndex(value,count) {
  return Number.isSafeInteger(value) && value>=0 && value<count;
}

function validateResolvedTransferEvidence({auditInstruction,resolvedInstruction,sourceEvidence,destinationEvidence}={}) {
  if (!auditInstruction || !resolvedInstruction ||
      !Number.isSafeInteger(auditInstruction.innerIndex) || auditInstruction.innerIndex<0 ||
      auditInstruction.programId!=='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' ||
      resolvedInstruction.programId!==auditInstruction.programId ||
      resolvedInstruction.stackHeight!==auditInstruction.stackHeight ||
      !Array.isArray(auditInstruction.accountIndexes) ||
      !Array.isArray(resolvedInstruction.accountIndexes) ||
      !Array.isArray(resolvedInstruction.accounts) ||
      auditInstruction.accountIndexes.length!==resolvedInstruction.accountIndexes.length ||
      auditInstruction.accountIndexes.some((index,i)=>index!==resolvedInstruction.accountIndexes[i]) ||
      !Array.isArray(auditInstruction.decodedAccounts)) return {ok:false,reason:'resolved_transfer_instruction_binding_invalid'};
  const source=auditInstruction.decodedAccounts.find(a=>a.role==='source');
  const destination=auditInstruction.decodedAccounts.find(a=>a.role==='destination');
  const sourcePosition=0;
  const destinationPosition=auditInstruction.kind==='transferChecked'?2:1;
  if (!source || !destination ||
      resolvedInstruction.accounts[sourcePosition]!==source.address ||
      resolvedInstruction.accounts[destinationPosition]!==destination.address ||
      !sourceEvidence || !destinationEvidence ||
      sourceEvidence.tokenAccount!==source.address ||
      destinationEvidence.tokenAccount!==destination.address ||
      sourceEvidence.mint!==destinationEvidence.mint) return {ok:false,reason:'resolved_transfer_token_account_evidence_mismatch'};
  const authorityPosition=auditInstruction.kind==='transferChecked'?3:2;
  const authorityRole=auditInstruction.decodedAccounts.find(a=>a.role==='authority');
  if (!authorityRole || resolvedInstruction.accounts[authorityPosition]!==authorityRole.address ||
      authorityRole.address!==sourceEvidence.authority) {
    return {ok:false,reason:'transfer_authority_does_not_match_source_token_account_authority'};
  }
  if (auditInstruction.kind==='transferChecked') {
    const mint=auditInstruction.decodedAccounts.find(a=>a.role==='mint');
    if (!mint || resolvedInstruction.accounts[1]!==mint.address ||
        resolvedInstruction.accountIndexes[1]!==auditInstruction.accountIndexes[1] ||
        mint.address!==sourceEvidence.mint || mint.address!==destinationEvidence.mint) {
      return {ok:false,reason:'transfer_checked_mint_account_does_not_match_issued_token_account_mints'};
    }
  }
  return {ok:true,sourceAccountIndex:resolvedInstruction.accountIndexes[sourcePosition],
    destinationAccountIndex:resolvedInstruction.accountIndexes[destinationPosition]};
}

const issuedRaydiumBindings=new WeakSet();
function isIssuedRaydiumObservedCpiBinding(value) {
  return !!value && typeof value==='object' && issuedRaydiumBindings.has(value) && Object.isFrozen(value);
}
function bindRaydiumObservedCpiEffects({transactionObservation,tokenAccountEvidence}={}) {
  if (!isIssuedFinalizedObservation(transactionObservation)) return fail('issued_finalized_transaction_observation_required');
  if (transactionObservation.ok!==true || transactionObservation.semanticAudit?.ok!==true) {
    return fail('complete_finalized_semantic_observation_required');
  }
  if (!tokenAccountEvidence || tokenAccountEvidence.ok!==true ||
      tokenAccountEvidence.mode!=='raydium_trusted_same_slot_token_evidence_audit_only' ||
      !Array.isArray(tokenAccountEvidence.evidence)) return fail('issued_same_slot_token_account_evidence_required');
  if (tokenAccountEvidence.slot!==transactionObservation.slot ||
      tokenAccountEvidence.providerId!==transactionObservation.provider?.id) {
    return fail('token_evidence_context_does_not_match_finalized_transaction');
  }
  const evidenceByAddress=new Map();
  for (const evidence of tokenAccountEvidence.evidence) {
    if (!isIssuedRaydiumTokenAccountEvidence(evidence) ||
        evidence.transactionSignature!==transactionObservation.signature ||
        evidence.slot!==transactionObservation.slot ||
        evidence.providerId!==transactionObservation.provider?.id ||
        evidence.commitment!=='finalized' || evidence.tokenProgram!=='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' ||
        evidenceByAddress.has(evidence.tokenAccount)) return fail('token_account_evidence_provenance_invalid');
    evidenceByAddress.set(evidence.tokenAccount,evidence);
  }
  const audit=transactionObservation.semanticAudit.instructionAudit;
  if (!Array.isArray(audit)) return fail('finalized_instruction_audit_missing');
  const swaps=audit.filter(ix=>ix?.kind==='swapBaseInput'||ix?.kind==='swapBaseOutput');
  if (swaps.length!==1) return fail('exactly_one_supported_raydium_swap_required',{observedSwapCount:swaps.length});
  const swap=swaps[0];
  if (swap.scope!=='inner' || !Number.isSafeInteger(swap.stackHeight) || swap.stackHeight<2 ||
      !Number.isSafeInteger(swap.outerIndex) || swap.outerIndex<0 ||
      !swap.swapRoles || !swap.swapAmounts || swap.decoded!==true) return fail('raydium_cpi_structural_observation_incomplete');
  const directChildren=audit.filter(ix=>ix?.scope==='inner' && ix.outerIndex===swap.outerIndex &&
    ix.stackHeight===swap.stackHeight+1 && (ix.kind==='transfer'||ix.kind==='transferChecked'));
  if (directChildren.length!==2) return fail('exactly_two_direct_child_legacy_token_transfers_required',
    {observedDirectChildTransferCount:directChildren.length});
  const transfers=[];
  for (const ix of directChildren) {
    if (ix.decoded!==true || !Array.isArray(ix.accountIndexes) || !Array.isArray(ix.decodedAccounts)) {
      return fail('direct_child_transfer_account_index_evidence_missing');
    }
    const source=ix.decodedAccounts.find(a=>a.role==='source');
    const destination=ix.decodedAccounts.find(a=>a.role==='destination');
    const sourcePosition=0;
    const destinationPosition=ix.kind==='transferChecked'?2:1;
    const sourceIndex=ix.accountIndexes[sourcePosition];
    const destinationIndex=ix.accountIndexes[destinationPosition];
    if (!source || !destination || !validAccountIndex(sourceIndex,transactionObservation.accountKeyCount) ||
        !validAccountIndex(destinationIndex,transactionObservation.accountKeyCount) ||
        sourceIndex===destinationIndex) return fail('direct_child_transfer_account_indexes_invalid');
    const sourceEvidence=evidenceByAddress.get(source.address);
    const destinationEvidence=evidenceByAddress.get(destination.address);
    if (!sourceEvidence || !destinationEvidence) return fail('direct_child_transfer_token_account_evidence_missing');
    transfers.push({decoded:true,kind:ix.kind,outerIndex:ix.outerIndex,stackHeight:ix.stackHeight,
      source:source.address,destination:destination.address,amountBaseUnits:ix.amountBaseUnits,decimals:ix.decimals,
      sourceEvidence,destinationEvidence});
  }
  const result=auditRaydiumCpmmCpiEffects({
    swapInstruction:{ok:true,mode:'raydium_cpmm_swap_instruction_structural_audit',
      kind:swap.kind,outerIndex:swap.outerIndex,stackHeight:swap.stackHeight,
      roles:swap.swapRoles,amounts:swap.swapAmounts},
    tokenTransfers:transfers,transactionSignature:transactionObservation.signature
  });
  if (!result.ok) return fail('raydium_cpi_effect_correlation_rejected',{upstreamReason:result.reason});
  const issued=Object.freeze({...result,
    mode:'raydium_observed_cpi_effect_binding_audit_only',
    status:'raydium_direct_child_transfer_effects_bound_to_issued_finalized_observation',
    transactionSignature:transactionObservation.signature,
    transactionSlot:transactionObservation.slot,
    providerId:transactionObservation.provider?.id,
    transferEffects:Object.freeze(transfers.map(t=>Object.freeze({
      kind:t.kind,outerIndex:t.outerIndex,stackHeight:t.stackHeight,
      source:t.source,destination:t.destination,amountBaseUnits:t.amountBaseUnits,
      sourceAccountIndex:audit.find(ix=>ix.scope==='inner'&&ix.outerIndex===t.outerIndex&&ix.stackHeight===t.stackHeight&&ix.decodedAccounts?.some(a=>a.role==='source'&&a.address===t.source))?.accountIndexes?.[0],
      destinationAccountIndex:audit.find(ix=>ix.scope==='inner'&&ix.outerIndex===t.outerIndex&&ix.stackHeight===t.stackHeight&&ix.decodedAccounts?.some(a=>a.role==='source'&&a.address===t.source))?.accountIndexes?.[t.kind==='transferChecked'?2:1],
      mint:t.sourceEvidence.mint,tokenProgram:t.sourceEvidence.tokenProgram
    }))),
    accountIndexesBoundToResolvedMessageKeys:true,
    tokenEvidenceBoundToExactFinalizedSlot:true,
    completeWalletEffectsReconciled:false,
    executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,
    warning:'Raydium CPMM direct-child transfers are correlated to one issued finalized RPC observation and issued exact-slot legacy SPL token-account/mint snapshots. Full wallet reconciliation is separate; no signing/submission is authorized.'
  });
  issuedRaydiumBindings.add(issued);
  return issued;
}
module.exports={bindRaydiumObservedCpiEffects,isIssuedRaydiumObservedCpiBinding,validateResolvedTransferEvidence};
