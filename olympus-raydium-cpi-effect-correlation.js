/* Olympus Exchange · audit-only Raydium CPMM CPI effect correlation.
 * Correlates exactly two direct-child legacy SPL transfers with a structurally
 * decoded Raydium CPMM swap. Mint identity must come from separately verified
 * same-slot token-account snapshots. This is not a complete wallet-effect
 * reconciliation and never authorizes signing or submission.
 */
'use strict';

function fail(reason, details = {}) {
  return {
    ok: false,
    mode: 'raydium_cpmm_cpi_effect_correlation_audit_only',
    executionAuthorized: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    reason,
    ...details
  };
}

function amount(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]*)$/.test(value)) return null;
  try { return BigInt(value); } catch { return null; }
}

function auditRaydiumCpmmCpiEffects({ swapInstruction, tokenTransfers } = {}) {
  if (!swapInstruction || swapInstruction.ok !== true ||
      swapInstruction.mode !== 'raydium_cpmm_swap_instruction_structural_audit') {
    return fail('decoded_raydium_cpmm_swap_required');
  }
  if (!Number.isSafeInteger(swapInstruction.stackHeight) || swapInstruction.stackHeight < 2 ||
      !Number.isSafeInteger(swapInstruction.outerIndex) || swapInstruction.outerIndex < 0) {
    return fail('raydium_cpi_position_evidence_required');
  }
  if (!Array.isArray(tokenTransfers) || tokenTransfers.length !== 2) {
    return fail('exactly_two_direct_token_transfer_effects_required');
  }
  if (!['swapBaseInput', 'swapBaseOutput'].includes(swapInstruction.kind)) {
    return fail('raydium_swap_variant_unsupported');
  }
  const roles = swapInstruction.roles;
  const inputAmount = amount(swapInstruction.amounts?.amountIn ?? swapInstruction.amounts?.maximumAmountIn);
  const outputAmount = amount(swapInstruction.amounts?.minimumAmountOut ?? swapInstruction.amounts?.amountOut);
  if (!roles || inputAmount === null || outputAmount === null ||
      !roles.inputTokenAccount || !roles.outputTokenAccount ||
      !roles.inputVault || !roles.outputVault ||
      !roles.inputTokenMint || !roles.outputTokenMint) {
    return fail('raydium_swap_roles_or_amount_bounds_malformed');
  }

  const normalized = [];
  for (const transfer of tokenTransfers) {
    if (!transfer || transfer.outerIndex !== swapInstruction.outerIndex ||
        transfer.stackHeight !== swapInstruction.stackHeight + 1 ||
        transfer.decoded !== true ||
        !['transfer', 'transferChecked'].includes(transfer.kind) ||
        typeof transfer.source !== 'string' || typeof transfer.destination !== 'string' ||
        amount(transfer.amountBaseUnits) === null ||
        transfer.sameSlotTokenAccountSnapshotEvidenceProvided !== true ||
        transfer.sourceMint !== transfer.destinationMint) {
      return fail('direct_child_transfer_or_same_slot_mint_evidence_invalid');
    }
    normalized.push(transfer);
  }

  const input = normalized.find(t =>
    t.source === roles.inputTokenAccount && t.destination === roles.inputVault);
  const output = normalized.find(t =>
    t.source === roles.outputVault && t.destination === roles.outputTokenAccount);
  if (!input || !output || input === output) {
    return fail('swap_input_output_transfer_roles_not_matched');
  }
  if (input.sourceMint !== roles.inputTokenMint || input.destinationMint !== roles.inputTokenMint ||
      output.sourceMint !== roles.outputTokenMint || output.destinationMint !== roles.outputTokenMint) {
    return fail('transfer_mints_do_not_match_raydium_swap_roles');
  }

  const inputObserved = amount(input.amountBaseUnits);
  const outputObserved = amount(output.amountBaseUnits);
  const inputExact = swapInstruction.kind === 'swapBaseInput'
    ? inputObserved === inputAmount
    : inputObserved <= inputAmount;
  const outputExact = swapInstruction.kind === 'swapBaseInput'
    ? outputObserved >= outputAmount
    : outputObserved === outputAmount;
  if (!inputExact) return fail('input_transfer_amount_violates_swap_bound');
  if (!outputExact) return fail('output_transfer_amount_violates_swap_bound');

  return {
    ok: true,
    mode: 'raydium_cpmm_cpi_effect_correlation_audit_only',
    status: 'two_direct_child_transfers_correlated_not_fully_reconciled',
    swapKind: swapInstruction.kind,
    outerIndex: swapInstruction.outerIndex,
    swapStackHeight: swapInstruction.stackHeight,
    directChildStackHeight: swapInstruction.stackHeight + 1,
    input: {
      source: input.source,
      destination: input.destination,
      mint: input.sourceMint,
      amountBaseUnits: input.amountBaseUnits,
      bound: swapInstruction.kind === 'swapBaseInput' ? 'exact_amount_in' : 'at_most_maximum_amount_in'
    },
    output: {
      source: output.source,
      destination: output.destination,
      mint: output.sourceMint,
      amountBaseUnits: output.amountBaseUnits,
      bound: swapInstruction.kind === 'swapBaseInput' ? 'at_least_minimum_amount_out' : 'exact_amount_out'
    },
    mintEvidenceSource: 'caller_supplied_same_slot_snapshot_assertion_not_independently_authenticated',
    completeWalletEffectsReconciled: false,
    poolStateVerified: false,
    executionAuthorized: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    warning: 'Correlates only two supplied direct-child legacy SPL transfer observations. It does not authenticate RPC completeness, prove CPI parentage beyond stack height, verify pool/vault state, account for fees/rent/lamports/other wallet effects, or authorize execution.'
  };
}

module.exports = { auditRaydiumCpmmCpiEffects };
