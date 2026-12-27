/* Olympus Exchange · read-only Solana chain-context resolver
 * Advisory-only: reads blockhash validity and address lookup table state.
 * Never constructs, signs, authorizes, or submits a transaction.
 */
'use strict';
const { PublicKey } = require('@solana/web3.js');

async function resolveReadOnlyChainContext({ message, connection, commitment = 'confirmed' }) {
  if (!message || message.version !== 0 || !Array.isArray(message.addressTableLookups)) {
    return { ok: false, reason: 'unsupported_or_invalid_message' };
  }
  if (!connection || typeof connection.getSlot !== 'function' ||
      typeof connection.isBlockhashValid !== 'function' ||
      typeof connection.getAddressLookupTable !== 'function') {
    return { ok: false, reason: 'invalid_readonly_connection' };
  }
  try {
    const slot = await connection.getSlot(commitment);
    const blockhashResult = await connection.isBlockhashValid(message.recentBlockhash, { commitment });
    if (!Number.isSafeInteger(slot) || slot < 0 ||
        typeof blockhashResult?.value !== 'boolean') {
      return { ok: false, reason: 'invalid_rpc_context_response' };
    }
    const lookupTables = [];
    for (const lookup of message.addressTableLookups) {
      if (!lookup?.accountKey) return { ok: false, reason: 'invalid_lookup_table_reference' };
      const address = lookup.accountKey.toBase58();
      const response = await connection.getAddressLookupTable(new PublicKey(address), { commitment });
      if (!response?.value || !response.value.key ||
          response.value.key.toBase58() !== address ||
          !Array.isArray(response.value.state?.addresses)) {
        return { ok: false, reason: 'lookup_table_unavailable_or_mismatched' };
      }
      const state = response.value.state;
      lookupTables.push({
        address,
        addressCount: state.addresses.length,
        lastExtendedSlot: String(state.lastExtendedSlot),
        lastExtendedSlotStartIndex: state.lastExtendedSlotStartIndex,
        deactivationSlot: String(state.deactivationSlot)
      });
    }
    return {
      ok: true,
      mode: 'readonly_chain_context_only',
      commitment,
      observedSlot: slot,
      recentBlockhash: message.recentBlockhash,
      blockhashValidAtObservation: blockhashResult.value,
      lookupTables,
      warning: 'RPC observations are time-sensitive and are not a transaction safety verdict or authorization to sign or submit.'
    };
  } catch {
    return { ok: false, reason: 'readonly_rpc_lookup_failed' };
  }
}
module.exports = { resolveReadOnlyChainContext };
