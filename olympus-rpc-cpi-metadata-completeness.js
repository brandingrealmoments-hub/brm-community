'use strict';

// Structural completeness gate for Solana getTransaction metadata.
// This validates shape only; it does not authenticate an RPC provider,
// prove that a provider did not truncate data, or semantically decode programs.

function fail(reason, details = {}) {
  return { ok: false, status: 'incomplete_or_untrusted_metadata', reason, ...details };
}

function validInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function keyValue(key) {
  if (typeof key === 'string' && key.length > 0) return key;
  if (key && typeof key === 'object' && typeof key.pubkey === 'string' && key.pubkey.length > 0) return key.pubkey;
  return null;
}

function validateBalanceRows(rows, accountCount, label) {
  if (!Array.isArray(rows)) return label + '_missing_or_not_array';
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || !validInteger(row.accountIndex) || row.accountIndex >= accountCount) {
      return label + '_invalid_account_index';
    }
    if (typeof row.mint !== 'string' || !row.mint || typeof row.uiTokenAmount !== 'object' || !row.uiTokenAmount) {
      return label + '_malformed_token_balance';
    }
    if (typeof row.uiTokenAmount.amount !== 'string' || !/^\\d+$/.test(row.uiTokenAmount.amount) ||
        !validInteger(row.uiTokenAmount.decimals)) {
      return label + '_malformed_token_amount';
    }
    const key = row.accountIndex + ':' + row.mint + ':' + (row.programId || '');
    if (seen.has(key)) return label + '_duplicate_token_balance';
    seen.add(key);
  }
  return null;
}

function validateInstruction(ix, accountKeys, label) {
  if (!ix || typeof ix !== 'object') return label + '_malformed_instruction';
  let programId = typeof ix.programId === 'string' && ix.programId.length > 0;
  if (!programId && validInteger(ix.programIdIndex) && ix.programIdIndex < accountKeys.length) programId = true;
  if (!programId) return label + '_unknown_program';
  if (ix.parsed !== undefined) {
    if (!ix.parsed || typeof ix.parsed !== 'object' || Array.isArray(ix.parsed)) return label + '_malformed_parsed_instruction';
    return null;
  }
  if (typeof ix.data !== 'string' || ix.data.length === 0 || !Array.isArray(ix.accounts)) {
    return label + '_opaque_or_truncated_instruction';
  }
  for (const account of ix.accounts) {
    if (typeof account === 'string' && account.length > 0) continue;
    if (validInteger(account) && account < accountKeys.length) continue;
    return label + '_invalid_instruction_account_reference';
  }
  return null;
}

function verifyTransactionMetadataCompleteness(transaction, meta) {
  if (!transaction || typeof transaction !== 'object' || !transaction.message || typeof transaction.message !== 'object') {
    return fail('transaction_message_required');
  }
  if (!meta || typeof meta !== 'object') return fail('transaction_metadata_required');

  const message = transaction.message;
  if (!Array.isArray(message.accountKeys) || message.accountKeys.length === 0) return fail('account_keys_required');
  const accountKeys = message.accountKeys.map(keyValue);
  if (accountKeys.some(key => !key)) return fail('malformed_account_key');
  if (!Array.isArray(message.instructions)) return fail('outer_instructions_required');

  if (!Array.isArray(meta.innerInstructions)) return fail('inner_instructions_missing_or_null');
  if (!Array.isArray(meta.preBalances) || !Array.isArray(meta.postBalances)) return fail('lamport_balance_snapshots_required');
  if (meta.preBalances.length !== accountKeys.length || meta.postBalances.length !== accountKeys.length) {
    return fail('lamport_balance_account_count_mismatch');
  }
  for (const value of [...meta.preBalances, ...meta.postBalances]) {
    if (!(typeof value === 'number' && validInteger(value)) && !(typeof value === 'string' && /^\\d+$/.test(value))) {
      return fail('malformed_lamport_balance');
    }
  }

  for (const label of ['preTokenBalances', 'postTokenBalances']) {
    const error = validateBalanceRows(meta[label], accountKeys.length, label);
    if (error) return fail(error);
  }

  for (let i = 0; i < message.instructions.length; i++) {
    const error = validateInstruction(message.instructions[i], accountKeys, 'outer_instruction_' + i);
    if (error) return fail(error);
  }

  const seenGroups = new Set();
  let innerInstructionCount = 0;
  for (const group of meta.innerInstructions) {
    if (!group || typeof group !== 'object' || !validInteger(group.index) || group.index >= message.instructions.length) {
      return fail('inner_instruction_group_index_invalid');
    }
    if (seenGroups.has(group.index)) return fail('duplicate_inner_instruction_group');
    seenGroups.add(group.index);
    if (!Array.isArray(group.instructions) || group.instructions.length === 0) {
      return fail('inner_instruction_group_empty_or_malformed');
    }
    for (let i = 0; i < group.instructions.length; i++) {
      const error = validateInstruction(group.instructions[i], accountKeys, 'inner_instruction_' + group.index + '_' + i);
      if (error) return fail(error);
      innerInstructionCount++;
    }
  }

  return {
    ok: true,
    status: 'structurally_complete_not_semantically_verified',
    accountCount: accountKeys.length,
    outerInstructionCount: message.instructions.length,
    innerInstructionGroupCount: meta.innerInstructions.length,
    innerInstructionCount,
    tokenBalanceSnapshotsPresent: true,
    lamportBalanceSnapshotsPresent: true,
    providerAuthenticity: 'not_verified',
    truncationDetection: 'not_proven',
    semanticProgramDecoding: 'not_performed',
    transactionSuccess: meta.err === null
  };
}

module.exports = { verifyTransactionMetadataCompleteness };
