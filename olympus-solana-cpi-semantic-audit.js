/* Olympus Exchange · resolved outer/CPI semantic audit
 * Decodes only the narrow, audit-only System and legacy SPL transfer subset.
 * Unknown programs/variants, missing CPI metadata, or missing account privileges
 * block the audit. A successful classification never authorizes a swap.
 */
'use strict';
const { decodeKnownProgramInstruction } = require('./olympus-known-program-audit');
const { decodeRaydiumCpmmSwapInstruction, RAYDIUM_CPMM_PROGRAM_ID } = require('./olympus-raydium-cpmm-audit');
const ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function fail(reason,details={}) {
  return {ok:false,mode:'resolved_cpi_semantic_audit_only',executionAuthorized:false,signingAuthorized:false,reason,...details};
}
function base58ToBase64(value) {
  if (typeof value!=='string' || value.length>8192) return null;
  if (value==='') return '';
  let n=0n;
  for (const char of value) {
    const digit=ALPHABET.indexOf(char);
    if (digit<0) return null;
    n=n*58n+BigInt(digit);
  }
  let hex=n===0n?'':n.toString(16);
  if (hex.length%2) hex='0'+hex;
  let body=hex?Buffer.from(hex,'hex'):Buffer.alloc(0);
  let leading=0;
  while (leading<value.length && value[leading]==='1') leading++;
  const bytes=Buffer.concat([Buffer.alloc(leading),body]);
  return bytes.toString('base64');
}
function auditResolvedTransactionSemantics(resolved, options={}) {
  if (!resolved || resolved.ok!==true) return fail('resolved_instruction_structure_required');
  if (options.cpiMetadataComplete!==true || resolved.innerInstructionsPresent!==true) {
    return fail('complete_inner_instruction_metadata_required');
  }
  if (resolved.accountPrivilegesComplete!==true) return fail('complete_account_privileges_required');
  if (!Array.isArray(resolved.outerInstructions) || !Array.isArray(resolved.innerInstructionGroups)) {
    return fail('resolved_instruction_groups_malformed');
  }
  // Validate the provider-reported CPI call tree before classifying any instruction.
  // Solana outer instructions are depth 1; inner instructions must begin at depth 2.
  // Within one outer instruction, a CPI may stay at its current depth, return to an
  // ancestor, or descend exactly one level. A depth jump or missing height is ambiguous.
  const seenOuterIndexes=new Set();
  let previousOuterIndex=-1;
  for (const group of resolved.innerInstructionGroups) {
    if (!group || !Number.isSafeInteger(group.index) || group.index<0 ||
        group.index>=resolved.outerInstructions.length || !Array.isArray(group.instructions)) {
      return fail('resolved_inner_group_malformed');
    }
    if (seenOuterIndexes.has(group.index)) return fail('duplicate_inner_instruction_group');
    if (group.index<=previousOuterIndex) return fail('inner_instruction_groups_out_of_order');
    seenOuterIndexes.add(group.index);
    previousOuterIndex=group.index;
    let previousHeight=1;
    for (let innerIndex=0;innerIndex<group.instructions.length;innerIndex++) {
      const height=group.instructions[innerIndex]?.stackHeight;
      if (!Number.isSafeInteger(height) || height<2) {
        return fail('cpi_stack_height_missing_or_invalid',{outerIndex:group.index,innerIndex});
      }
      if (height>previousHeight+1) {
        return fail('cpi_stack_height_impossible_jump',{outerIndex:group.index,innerIndex,previousHeight,stackHeight:height});
      }
      previousHeight=height;
    }
  }
  const all=[];
  for (let i=0;i<resolved.outerInstructions.length;i++) all.push({scope:'outer',outerIndex:i,instruction:resolved.outerInstructions[i]});
  for (const group of resolved.innerInstructionGroups) {
    if (!group || !Number.isSafeInteger(group.index) || !Array.isArray(group.instructions)) return fail('resolved_inner_group_malformed');
    for (let i=0;i<group.instructions.length;i++) all.push({scope:'inner',outerIndex:group.index,innerIndex:i,instruction:group.instructions[i]});
  }
  if (!all.length) return fail('no_resolved_instructions');
  const audit=[];
  for (const item of all) {
    const ix=item.instruction;
    if (!ix || typeof ix.programId!=='string' || !Array.isArray(ix.accountDetails) ||
        ix.accountDetails.some(a=>!a || typeof a.address!=='string' ||
          typeof a.isSigner!=='boolean' || typeof a.isWritable!=='boolean')) {
      return fail('instruction_account_privileges_unresolved',{scope:item.scope,outerIndex:item.outerIndex,innerIndex:item.innerIndex});
    }
    const dataBase64=base58ToBase64(ix.data);
    if (dataBase64===null) return fail('instruction_data_base58_malformed',{scope:item.scope,outerIndex:item.outerIndex,innerIndex:item.innerIndex});
    const decoded=ix.programId===RAYDIUM_CPMM_PROGRAM_ID
      ? decodeRaydiumCpmmSwapInstruction({programId:ix.programId,dataBase64,accountDetails:ix.accountDetails})
      : decodeKnownProgramInstruction({programId:ix.programId,dataBase64,accounts:ix.accountDetails});
    audit.push({
      scope:item.scope,outerIndex:item.outerIndex,innerIndex:item.innerIndex??null,
      stackHeight:ix.stackHeight??null,
      programId:ix.programId,accountIndexes:ix.accountIndexes,decodedAccounts:decoded.accounts||null,
      decoded:decoded.ok,kind:decoded.kind||null,
      classification:ix.programId===RAYDIUM_CPMM_PROGRAM_ID?'structural_only':'narrow_transfer_semantics',
      reason:decoded.reason||null,policyAllowed:decoded.policyAllowed===true,
      amount:decoded.amountLamports||decoded.amountBaseUnits||null,
      amountLamports:decoded.amountLamports||null,amountBaseUnits:decoded.amountBaseUnits||null,
      decimals:decoded.decimals??null,
      swapAmounts:decoded.amounts||null,swapRoles:decoded.roles||null
    });
  }
  const unresolved=audit.filter(item=>!item.decoded);
  return {
    ok:unresolved.length===0,
    mode:'resolved_cpi_semantic_audit_only',
    status:unresolved.length===0?'observed_instructions_classified_but_not_authorized':'blocked_unknown_or_unsupported_semantics',
    executionAuthorized:false,
    signingAuthorized:false,
    submissionAuthorized:false,
    observedInstructionCount:audit.length,
    decodedInstructionCount:audit.length-unresolved.length,
    unresolvedInstructionCount:unresolved.length,
    allObservedInstructionsDecoded:unresolved.length===0,
    allTransfersPolicyAllowed:audit.every(item=>item.policyAllowed),
    raydiumStructuralOnlyCount:audit.filter(item=>item.classification==='structural_only').length,
    completeSwapSemanticsVerified:false,
    instructionAudit:audit,
    unresolvedInstructions:unresolved,
    cpiMetadataCompletenessSource:'caller_assertion_not_provider_authentication',
    warning:'This classifies only observed outer and inner instructions in the narrow supported subset. It does not prove RPC completeness/authenticity, swap intent, token-account ownership, full wallet effects, or transaction safety. Never use this report to sign or submit.'
  };
}
module.exports={auditResolvedTransactionSemantics};
