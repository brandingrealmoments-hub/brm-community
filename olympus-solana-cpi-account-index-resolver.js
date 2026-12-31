'use strict';

// Resolves Solana compiled instruction indexes and preserves account privileges
// where they can be derived from the message header or parsed account metadata.
// Structural resolution only; CPI semantics and RPC authenticity are separate.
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
  const rawStatic = message.accountKeys;
  const staticKeys = rawStatic.map(keyString);
  if (staticKeys.some(key => !key)) return fail('malformed_static_account_key');

  const loaded = meta && meta.loadedAddresses;
  const writable = loaded && loaded.writable !== undefined ? loaded.writable : [];
  const readonly = loaded && loaded.readonly !== undefined ? loaded.readonly : [];
  if (!Array.isArray(writable) || !Array.isArray(readonly)) return fail('loaded_addresses_malformed');
  const writableKeys = writable.map(keyString);
  const readonlyKeys = readonly.map(keyString);
  if (writableKeys.some(key => !key) || readonlyKeys.some(key => !key)) return fail('malformed_loaded_address');
  const keys = [...staticKeys, ...writableKeys, ...readonlyKeys];
  if (new Set(keys).size!==keys.length) return fail('duplicate_resolved_message_account_key');
  if (keys.length !== staticKeys.length && !loaded) return fail('loaded_address_provenance_missing');

  const header = message.header;
  let staticPrivileges = rawStatic.map(item => ({
    isSigner: item && typeof item === 'object' && typeof item.signer === 'boolean' ? item.signer : null,
    isWritable: item && typeof item === 'object' && typeof item.writable === 'boolean' ? item.writable : null
  }));
  if (header !== undefined) {
    if (!header || !Number.isSafeInteger(header.numRequiredSignatures) ||
        !Number.isSafeInteger(header.numReadonlySignedAccounts) ||
        !Number.isSafeInteger(header.numReadonlyUnsignedAccounts) ||
        header.numRequiredSignatures < 0 || header.numReadonlySignedAccounts < 0 ||
        header.numReadonlyUnsignedAccounts < 0 ||
        header.numRequiredSignatures > staticKeys.length ||
        header.numReadonlySignedAccounts > header.numRequiredSignatures ||
        header.numReadonlyUnsignedAccounts > staticKeys.length - header.numRequiredSignatures) {
      return fail('message_header_privileges_malformed');
    }
    staticPrivileges = rawStatic.map((_, index) => {
      const signer = index < header.numRequiredSignatures;
      const writableAccount = signer
        ? index < header.numRequiredSignatures - header.numReadonlySignedAccounts
        : index < staticKeys.length - header.numReadonlyUnsignedAccounts;
      return { isSigner: signer, isWritable: writableAccount };
    });
  }
  const privileges = [
    ...staticPrivileges,
    ...writableKeys.map(() => ({ isSigner: false, isWritable: true })),
    ...readonlyKeys.map(() => ({ isSigner: false, isWritable: false }))
  ];
  function detail(address, index) {
    const p = Number.isSafeInteger(index) && index >= 0 && index < privileges.length
      ? privileges[index] : { isSigner: null, isWritable: null };
    return { address, isSigner: p.isSigner, isWritable: p.isWritable };
  }
  function resolveInstruction(ix, label, isInner=false) {
    if (!ix || typeof ix !== 'object') return { error: label + '_malformed_instruction' };
    if (isInner && ix.stackHeight !== undefined && ix.stackHeight !== null &&
        (!Number.isSafeInteger(ix.stackHeight) || ix.stackHeight < 2)) {
      return { error: label + '_stack_height_malformed' };
    }
    const program = typeof ix.programId === 'string' && ix.programId.length ? ix.programId :
      Number.isSafeInteger(ix.programIdIndex) && ix.programIdIndex >= 0 ? keys[ix.programIdIndex] : null;
    if (!program) return { error: label + '_program_id_unresolved' };
    if (!Array.isArray(ix.accounts)) return { error: label + '_accounts_missing' };
    const accounts = [], accountDetails = [], accountIndexes = [];
    for (const account of ix.accounts) {
      if (Number.isSafeInteger(account) && account >= 0 && account < keys.length) {
        accounts.push(keys[account]); accountIndexes.push(account);
        accountDetails.push(detail(keys[account], account)); continue;
      }
      if (typeof account === 'string' && account.length) {
        const index = keys.indexOf(account);
        if (index<0) return { error: label + '_account_address_not_in_message_keys' };
        accounts.push(account); accountIndexes.push(index);
        accountDetails.push(detail(account, index)); continue;
      }
      return { error: label + '_account_index_unresolved' };
    }
    return { value: { programId: program, accounts, accountIndexes, accountDetails,
      data: typeof ix.data === 'string' ? ix.data : null,
      stackHeight: isInner && Number.isSafeInteger(ix.stackHeight) ? ix.stackHeight : null } };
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
      if (!group || !Number.isSafeInteger(group.index) || group.index < 0 ||
          group.index >= outer.length || !Array.isArray(group.instructions)) return fail('inner_instruction_group_malformed');
      const instructions = [];
      for (let i = 0; i < group.instructions.length; i++) {
        const resolved = resolveInstruction(group.instructions[i], 'inner_instruction_' + group.index + '_' + i, true);
        if (resolved.error) return fail(resolved.error);
        instructions.push(resolved.value);
      }
      groups.push({ index: group.index, instructions });
    }
  }
  return {
    ok: true,
    status: 'addresses_and_available_privileges_resolved_semantics_not_decoded',
    staticAccountCount: staticKeys.length,
    loadedWritableAccountCount: writableKeys.length,
    loadedReadonlyAccountCount: readonlyKeys.length,
    totalAccountCount: keys.length,
    outerInstructions: outer,
    innerInstructionGroups: groups,
    innerInstructionsPresent: !!meta && Array.isArray(meta.innerInstructions),
    accountPrivilegesComplete: privileges.every(p => typeof p.isSigner === 'boolean' && typeof p.isWritable === 'boolean'),
    semanticProgramDecoding: 'not_performed',
    lookupTableAuthenticity: 'not_verified'
  };
}
module.exports = { resolveTransactionInstructionAccounts };
