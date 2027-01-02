/* Olympus Exchange · provenance-bound wallet-effect reconciliation.
 * Expected deltas are derived internally from decoded observed System Program
 * and legacy SPL Token transfers, plus the finalized transaction fee. Caller
 * supplied completeness flags and expected effects are never accepted.
 * Unknown instructions, Raydium structural-only swaps, account creation/close,
 * Token-2022, or token-account set changes fail closed.
 */
'use strict';
const { isIssuedFinalizedObservation } = require('./olympus-trusted-rpc-transaction-observation');
const { reconcileWalletEffects } = require('./olympus-wallet-effect-reconciliation');
const { isIssuedRaydiumObservedCpiBinding } = require('./olympus-raydium-observed-cpi-effect-binding');

function fail(reason, details={}) {
  return {ok:false,mode:'provenance_bound_wallet_effect_reconciliation_audit_only',
    executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,reason,...details};
}
function matchesRaydiumTransferEffect(item,effect) {
  if (!item || !effect || !Number.isSafeInteger(effect.innerIndex) || effect.innerIndex<0) return false;
  const destinationPosition=item.kind==='transferChecked'?2:1;
  return item.innerIndex===effect.innerIndex &&
    item.kind===effect.kind &&
    item.outerIndex===effect.outerIndex &&
    item.stackHeight===effect.stackHeight &&
    item.accountIndexes?.[0]===effect.sourceAccountIndex &&
    item.accountIndexes?.[destinationPosition]===effect.destinationAccountIndex &&
    item.amountBaseUnits===effect.amountBaseUnits;
}
function hasUniqueRaydiumTransferMatches(direct,effects,accountKeyCount) {
  if (!Array.isArray(direct) || !Array.isArray(effects) || effects.length!==direct.length ||
      !Number.isSafeInteger(accountKeyCount) || accountKeyCount<1) return false;
  const matchedInnerIndexes=new Set();
  for (const effect of effects) {
    const match=direct.find(item=>matchesRaydiumTransferEffect(item,effect));
    if (!match || matchedInnerIndexes.has(match.innerIndex) ||
        !Number.isSafeInteger(effect.sourceAccountIndex) || !Number.isSafeInteger(effect.destinationAccountIndex) ||
        effect.sourceAccountIndex<0 || effect.destinationAccountIndex<0 ||
        effect.sourceAccountIndex>=accountKeyCount || effect.destinationAccountIndex>=accountKeyCount) return false;
    matchedInnerIndexes.add(match.innerIndex);
  }
  return matchedInnerIndexes.size===direct.length;
}
function canonicalAmount(value) {
  if (typeof value!=='string' || !/^(?:0|[1-9][0-9]*)$/.test(value)) return null;
  try { return BigInt(value); } catch { return null; }
}
function tokenRowsByIndex(rows, accountIndex) {
  if (!Array.isArray(rows)) return [];
  return rows.filter(row=>row && row.accountIndex===accountIndex);
}
function findTokenIdentity(observation, accountIndex) {
  const before=tokenRowsByIndex(observation.preTokenBalances,accountIndex);
  const after=tokenRowsByIndex(observation.postTokenBalances,accountIndex);
  if (before.length!==1 || after.length!==1) return null;
  const a=before[0], b=after[0];
  if (a.mint!==b.mint || a.owner!==b.owner || a.programId!==b.programId ||
      a.uiTokenAmount?.decimals!==b.uiTokenAmount?.decimals) return null;
  if (canonicalAmount(a.uiTokenAmount?.amount)===null ||
      canonicalAmount(b.uiTokenAmount?.amount)===null) return null;
  return {mint:a.mint,owner:a.owner,programId:a.programId};
}
function reconcileObservedWalletEffects(observation,{raydiumCpiBinding}={}) {
  if (!isIssuedFinalizedObservation(observation)) return fail('finalized_rpc_observation_provenance_invalid');
  if (observation.ok!==true || observation.mode!=='trusted_rpc_transaction_observation_audit_only') return fail('finalized_rpc_observation_invalid');
  const semantic=observation.semanticAudit;
  // Jupiter v6 route structure and event logs are not reviewed swap semantics.
  // Make this launch blocker explicit before the generic unresolved-instruction gate.
  if (Array.isArray(semantic?.instructionAudit) &&
      semantic.instructionAudit.some(item=>item?.programId==='JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4')) {
    return fail('jupiter_v6_semantics_not_reviewed',{
      semanticDecoded:false,routeCpiEffectsVerified:false,
      walletEffectsVerified:false,executionAuthorized:false,
      reasonDetail:'Jupiter route argument structure and Anchor event observations do not prove nested AMM CPI semantics, account roles, realized token deltas, or fee effects.'
    });
  }
  if (semantic?.ok!==true || semantic?.unresolvedInstructionCount!==0 ||
      !Array.isArray(semantic.instructionAudit) ||
      semantic.instructionAudit.length!==semantic.observedInstructionCount) {
    return fail('observed_instruction_semantics_incomplete');
  }
  if (observation.evidenceLimitations?.providerMayOmitOrTruncateMetadata!==true ||
      observation.evidenceLimitations?.completenessCryptographicallyProven!==false) {
    return fail('rpc_completeness_boundary_unrecognized');
  }
  if (!Number.isSafeInteger(observation.feeLamports) || observation.feeLamports<0 ||
      !Number.isSafeInteger(observation.accountKeyCount) || observation.accountKeyCount<1) {
    return fail('finalized_fee_or_account_coverage_invalid');
  }
  const raydiumSwaps=semantic.instructionAudit.filter(item=>item.kind==='swapBaseInput'||item.kind==='swapBaseOutput');
  if (raydiumSwaps.length>1) return fail('multiple_raydium_swaps_not_supported');
  if (raydiumSwaps.length===1) {
    if (!isIssuedRaydiumObservedCpiBinding(raydiumCpiBinding) ||
        raydiumCpiBinding.transactionSignature!==observation.signature ||
        raydiumCpiBinding.transactionSlot!==observation.slot ||
        raydiumCpiBinding.providerId!==observation.provider?.id ||
        !Array.isArray(raydiumCpiBinding.transferEffects) || raydiumCpiBinding.transferEffects.length!==2) {
      return fail('issued_matching_raydium_cpi_binding_required');
    }
    const swap=raydiumSwaps[0];
    if (raydiumCpiBinding.outerIndex!==swap.outerIndex || raydiumCpiBinding.swapStackHeight!==swap.stackHeight ||
        raydiumCpiBinding.swapKind!==swap.kind) return fail('raydium_cpi_binding_does_not_match_observed_swap');
    const direct=semantic.instructionAudit.filter(item=>item.scope==='inner'&&item.outerIndex===swap.outerIndex&&
      item.stackHeight===swap.stackHeight+1&&(item.kind==='transfer'||item.kind==='transferChecked'));
    if (direct.length!==2) return fail('raydium_direct_child_transfer_set_changed');
    if (!hasUniqueRaydiumTransferMatches(direct,raydiumCpiBinding.transferEffects,observation.accountKeyCount)) {
      return fail('raydium_bound_transfer_account_or_amount_mismatch');
    }
  } else if (raydiumCpiBinding!==undefined) {
    return fail('unexpected_raydium_cpi_binding_without_observed_swap');
  }
  const expectedEffects=[];
  for (const item of semantic.instructionAudit) {
    if (item.decoded!==true || !Array.isArray(item.accountIndexes) ||
        !Array.isArray(item.decodedAccounts)) return fail('decoded_instruction_account_provenance_missing');
    if (item.kind==='systemTransfer') {
      const source=item.decodedAccounts.find(a=>a.role==='source');
      const destination=item.decodedAccounts.find(a=>a.role==='destination');
      const amount=canonicalAmount(item.amountLamports);
      if (!source || !destination || amount===null || item.accountIndexes.length!==2) {
        return fail('system_transfer_effect_malformed');
      }
      const sourceIndex=item.accountIndexes[0], destinationIndex=item.accountIndexes[1];
      if (source.address===destination.address || sourceIndex===destinationIndex ||
          sourceIndex<0 || destinationIndex<0 || sourceIndex>=observation.accountKeyCount ||
          destinationIndex>=observation.accountKeyCount) return fail('system_transfer_account_index_invalid');
      expectedEffects.push({assetType:'lamport',accountIndex:sourceIndex,delta:(-amount).toString()});
      expectedEffects.push({assetType:'lamport',accountIndex:destinationIndex,delta:amount.toString()});
      continue;
    }
    if (item.kind==='transfer' || item.kind==='transferChecked') {
      const source=item.decodedAccounts.find(a=>a.role==='source');
      const destination=item.decodedAccounts.find(a=>a.role==='destination');
      const amount=canonicalAmount(item.amountBaseUnits);
      if (!source || !destination || amount===null || item.accountIndexes.length!==(item.kind==='transferChecked'?4:3)) {
        return fail('spl_transfer_effect_malformed');
      }
      const sourceIndex=item.accountIndexes[item.kind==='transferChecked'?0:0];
      const destinationIndex=item.accountIndexes[item.kind==='transferChecked'?2:1];
      if (source.address===destination.address || sourceIndex===destinationIndex ||
          sourceIndex<0 || destinationIndex<0 || sourceIndex>=observation.accountKeyCount ||
          destinationIndex>=observation.accountKeyCount) return fail('spl_transfer_account_index_invalid');
      const sourceIdentity=findTokenIdentity(observation,sourceIndex);
      const destinationIdentity=findTokenIdentity(observation,destinationIndex);
      if (!sourceIdentity || !destinationIdentity || sourceIdentity.mint!==destinationIdentity.mint ||
          sourceIdentity.programId!==destinationIdentity.programId ||
          sourceIdentity.programId!=='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') {
        return fail('spl_transfer_token_balance_identity_unavailable_or_unsupported');
      }
      if (item.kind==='transferChecked' && item.decimals!==tokenRowsByIndex(observation.preTokenBalances,sourceIndex)[0].uiTokenAmount.decimals) {
        return fail('spl_transfer_checked_decimals_mismatch');
      }
      expectedEffects.push({assetType:'token',accountIndex:sourceIndex,mint:sourceIdentity.mint,owner:sourceIdentity.owner,delta:(-amount).toString()});
      expectedEffects.push({assetType:'token',accountIndex:destinationIndex,mint:destinationIdentity.mint,owner:destinationIdentity.owner,delta:amount.toString()});
      continue;
    }
    if (item.kind==='swapBaseInput' || item.kind==='swapBaseOutput') continue;
    return fail('instruction_effect_decoder_not_supported',{kind:item.kind||null,programId:item.programId});
  }
  if (observation.feeLamports>0) {
    // Solana's fee payer is the first message account key.
    expectedEffects.push({assetType:'lamport',accountIndex:0,delta:(-BigInt(observation.feeLamports)).toString()});
  }
  const result=reconcileWalletEffects({
    snapshotComplete:true,
    innerInstructionsComplete:observation.resolvedInstructions?.innerInstructionsPresent===true,
    semanticCoverageComplete:semantic.allObservedInstructionsDecoded===true,
    unknownCpiCount:semantic.unresolvedInstructionCount,
    accountKeyCount:observation.accountKeyCount,
    contextSlot:observation.slot,
    preBalances:observation.preBalances.map((lamports,accountIndex)=>({accountIndex,lamports:String(lamports)})),
    postBalances:observation.postBalances.map((lamports,accountIndex)=>({accountIndex,lamports:String(lamports)})),
    preTokenBalances:observation.preTokenBalances.map(row=>({accountIndex:row.accountIndex,mint:row.mint,owner:row.owner,amount:row.uiTokenAmount?.amount})),
    postTokenBalances:observation.postTokenBalances.map(row=>({accountIndex:row.accountIndex,mint:row.mint,owner:row.owner,amount:row.uiTokenAmount?.amount})),
    expectedEffects
  });
  if (!result.ok) return fail(result.reason,{signature:observation.signature,slot:observation.slot});
  return Object.freeze({
    ok:true,mode:'provenance_bound_wallet_effect_reconciliation_audit_only',
    status:'observed_supported_transfer_effects_and_network_fee_reconciled',
    signature:observation.signature,slot:observation.slot,
    providerId:observation.provider?.id,
    feeLamports:String(observation.feeLamports),
    reconciledLamportAccounts:result.reconciledLamportAccounts,
    reconciledTokenAccounts:result.reconciledTokenAccounts,
    derivedExpectedEffectCount:expectedEffects.length,
    expectedEffectsDerivedFrom:'issued finalized RPC observation and decoded System/SPL transfers; Raydium requires an issued matching CPI correlation record',
    raydiumCpiEffectsBound:raydiumSwaps.length===1,
    callerSuppliedExpectedEffectsAccepted:false,
    callerSuppliedCompletenessFlagsAccepted:false,
    executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,
    limitations:{
      rpcProviderCompletenessCryptographicallyProven:false,
      raydiumSwapTotalEffectsSupported:raydiumSwaps.length===1,
      jupiterSemanticsSupported:false,
      token2022Supported:false,
      tokenAccountCreationOrCloseSupported:false,
      rentAndAtaLifecycleSupported:false,
      unknownInstructionSemanticsSupported:false
    },
    warning:'This reconciles only supported observed System Program transfers, legacy SPL Token transfers, and the network fee against finalized balance deltas. RPC metadata remains provider-attested, not cryptographic proof. Unsupported swaps, CPI variants, rent/ATA lifecycle, Token-2022, and any unknown instruction fail closed. No signing or submission is authorized.'
  });
}
module.exports={reconcileObservedWalletEffects,matchesRaydiumTransferEffect,hasUniqueRaydiumTransferMatches};
