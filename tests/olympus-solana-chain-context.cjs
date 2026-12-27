'use strict';
const assert = require('node:assert/strict');
const { PublicKey } = require('@solana/web3.js');
const { resolveReadOnlyChainContext } = require('../olympus-solana-chain-context');
const key = new PublicKey('AddressLookupTab1e1111111111111111111111111');
const message = { version: 0, recentBlockhash: PublicKey.default.toBase58(), addressTableLookups: [{accountKey:key}] };
const table = { key, state: { addresses: [PublicKey.default], lastExtendedSlot: 10n, lastExtendedSlotStartIndex: 0, deactivationSlot: 18446744073709551615n } };
(async () => {
  const connection = {
    getSlot: async () => 123,
    isBlockhashValid: async () => ({ value: true }),
    getAddressLookupTable: async requested => ({ value: requested.equals(key) ? table : null })
  };
  const result = await resolveReadOnlyChainContext({message, connection});
  assert.equal(result.ok, true);
  assert.equal(result.mode, 'readonly_chain_context_only');
  assert.equal(result.blockhashValidAtObservation, true);
  assert.equal(result.observedSlot, 123);
  assert.equal(result.lookupTables[0].address, key.toBase58());
  assert.match(result.warning, /not a transaction safety verdict/);
  const expired = await resolveReadOnlyChainContext({message, connection: {...connection, isBlockhashValid: async () => ({value:false})}});
  assert.equal(expired.ok, true);
  assert.equal(expired.blockhashValidAtObservation, false);
  const missing = await resolveReadOnlyChainContext({message, connection: {...connection, getAddressLookupTable: async () => ({value:null})}});
  assert.equal(missing.reason, 'lookup_table_unavailable_or_mismatched');
  const failed = await resolveReadOnlyChainContext({message, connection: {...connection, getSlot: async () => { throw new Error('offline'); }}});
  assert.equal(failed.reason, 'readonly_rpc_lookup_failed');
  const bad = await resolveReadOnlyChainContext({message:{version:1,addressTableLookups:[]},connection});
  assert.equal(bad.reason, 'unsupported_or_invalid_message');
  console.log('Olympus read-only chain-context fixture tests passed; no signing or broadcast performed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
