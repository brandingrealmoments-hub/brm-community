'use strict';
const assert=require('node:assert/strict');
const {bindFinalizedLookupTableObservation}=require('../olympus-alt-rpc-observation-binding');
const key='LookupTable111111111111111111111111111111';
const message={addressTableLookups:[{accountKey:{toBase58:()=>key}}]};
const base={method:'getMultipleAccounts',commitment:'finalized',cluster:'mainnet-beta',
 genesisHash:'mainnet-genesis',rpcIdentity:'primary-rpc',contextSlot:900,responseContextSlot:900,
 requestedPubkeys:[key],accounts:[{pubkey:key,owner:'AddressLookupTab1e1111111111111111111111111',executable:false,dataBase64:'AQID'}]};
const args={message,cluster:'mainnet-beta',expectedGenesisHash:'mainnet-genesis',
 expectedRpcIdentity:'primary-rpc',minimumContextSlot:850,observation:base};
const valid=bindFinalizedLookupTableObservation(args);
assert.equal(valid.ok,true);
assert.equal(valid.snapshots.length,1);
assert.equal(valid.snapshots[0].contextSlot,900);
assert.equal(valid.providerAuthenticityVerified,false);
assert.equal(valid.signingAuthorized,false);
assert.equal(bindFinalizedLookupTableObservation({...args,observation:{...base,contextSlot:800,responseContextSlot:800}}).reason,'rpc_context_slot_missing_stale_or_inconsistent');
assert.equal(bindFinalizedLookupTableObservation({...args,observation:{...base,genesisHash:'wrong'}}).reason,'rpc_cluster_genesis_mismatch');
assert.equal(bindFinalizedLookupTableObservation({...args,observation:{...base,rpcIdentity:'untrusted'}}).reason,'rpc_identity_mismatch');
assert.equal(bindFinalizedLookupTableObservation({...args,observation:{...base,requestedPubkeys:[]}}).reason,'rpc_requested_lookup_table_set_mismatch');
assert.equal(bindFinalizedLookupTableObservation({...args,observation:{...base,accounts:[{...base.accounts[0],owner:'SystemProgram1111111111111111111111111111'}]}}).reason,'rpc_lookup_table_account_metadata_invalid');
assert.equal(bindFinalizedLookupTableObservation({...args,observation:{...base,commitment:'confirmed'}}).reason,'finalized_get_multiple_accounts_observation_required');
assert.equal(bindFinalizedLookupTableObservation({...args,observation:{...base,accounts:[{...base.accounts[0],dataBase64:'not base64!'}]}}).reason,'rpc_lookup_table_data_encoding_invalid');
console.log('Olympus ALT RPC observation binding tests passed');
