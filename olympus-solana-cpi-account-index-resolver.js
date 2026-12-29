'use strict';

// Resolves Solana compiled-instruction account indexes against the ordered
// transaction account-key list, including runtime-loaded addresses.
// This is structural address resolution only: it does not decode program
// semantics, prove lookup-table provenance, or authorize a transaction.

function fail(reason, details = {}) {
  return { ok: false, status: 'blocked_unresolved_account_indexes', reason, ...details };
}

function keyString(value) {
  if (typeof value === 'string' && value.length) return value;
  if (value && typeof value === 'object' && typeof value.pubkey === 'string' && value.pubkey.length) return value.pubkey;
  return null;
}

function resolveTransactionInstructionAccounts(transaction, meta) {
  if (!transaction || !transaction.message || typeof transaction.message !== 'object') return fail('transaction_message_required');
  const message = transaction.message;
  if (!Array.isArray(message.accountKeys) || !Array.isArray(message.instructions)) return fail('message_account_keys_and_instructions_required');

  const staticKeys = message.accountKeys.map(keyString);
  if (staticKeys.some(key => !key)) return fail('malformed_static_account_key');

  const loaded = meta && meta.loadedAddresses;
  const writable = loaded && loaded.writable !== undefined ? loaded.writable : [];
  const readonly = loaded && loaded.readonly !== undefined ? loaded.readonly : [];
  if (!Array.isArray(writable) || !Array.isArray(readonly)) return fail('loaded_addresses_malformed');
  const writableKeys = writable.map(keyString);
  const readonlyKeys = readonly.map(keyString);
  if (writableKeys.some(key => !key) || readonlyKeys.some(key => !key)) return fail('malformed_loaded_address');

  const keys = [...staticKeys, ...writableKeys, ...readonlyKeys];
  if (keys.length !== staticKeys.length && !loaded) return fail('loaded_address_provenance_missing');

  function resolveInstruction(ix, label) {
    if (!ix || typeof ix !== 'object') return { error: label + '_malformed_instruction' };
    const program = typeof ix.programId === 'string' && ix.programId.length ? ix.programId :
      Number.isSafeInteger(ix.programIdIndex) && ix.programIdIndex >= 0 ? keys[ix.programIdIndex] : null;
    if (!program) return { error: label + '_program_id_unresolved' };
    if (!Array.isArray(ix.accounts)) return { error: label + '_accounts_missing' };
    const accounts = [];
    for (const index of ix.accounts) {
      if (typeof index === 'string' && index.length) { accounts.push(index); continue; }
      if (!Number.isSafeInteger(index) || index < 0 || index >= keys.length) return { error: label + '_account_index_unresolved' };
      accounts.push(keys[index]);
    }
    return { value: { programId: program, accounts, data: typeof ix.data === 'string' ? ix.data : null } };
  }

  const outer = [];
  for (let i = 0; i < message.instructions.length; i++) {
    const resolved = resolveInstruction(message.instructions[i], 'outer_instruction_' + i);
    if (resolved.error) return fail(resolved.error);
    outer.push(resolved.value);
  }

  const groups = [];
  if (meta && meta.innerInstructions !== undefined) {
    if (!Array.isArray(meta.innerInstructions)) return fail('inner_instructions_not_array');
    for (const group of meta.innerInstructions) {
      if (!group || !Number.isSafeInteger(group.index) || group.index < 0 || group.index >= outer.length || !Array.isArray(group.instructions)) {
        return fail('inner_instruction_group_malformed');
      }
      const instructions = [];
      for (let i = 0; i < group.instructions.length; i++) {
        const resolved = resolveInstruction(group.instructions[i], 'inner_instruction_' + group.index + '_' + i);
        if (resolved.error) return fail(resolved.error);
        instructions.push(resolved.value);
      }
      groups.push({ index: group.index, instructions });
    }
  }

  return {
    ok: true,
    status: 'addresses_resolved_semantics_not_decoded',
    staticAccountCount: staticKeys.length,
    loadedWritableAccountCount: writableKeys.length,
    loadedReadonlyAccountCount: readonlyKeys.length,
    totalAccountCount: keys.length,
    outerInstructions: outer,
    innerInstructionGroups: groups,
    semanticProgramDecoding: 'not_performed',
    lookupTableAuthenticity: 'not_verified'
  };
}

module.exports = { resolveTransactionInstructionAccounts };
