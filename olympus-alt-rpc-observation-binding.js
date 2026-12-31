'use strict';
/* Bind caller-supplied ALT account data to a consistent finalized RPC observation.
 * This validates the evidence envelope only; it cannot authenticate an RPC provider.
 */
const LOOKUP_TABLE_PROGRAM_ID='AddressLookupTab1e1111111111111111111111111';
function fail(reason){return Object.freeze({ok:false,reason,providerAuthenticityVerified:false,signingAuthorized:false,submissionAuthorized:false,executionAuthorized:false});}
function bindFinalizedLookupTableObservation({message,cluster,expectedGenesisHash,expectedRpcIdentity,minimumContextSlot,observation}={}){
 if(!message||!Array.isArray(message.addressTableLookups))return fail('versioned_message_lookup_metadata_required');
 if(!['mainnet-beta','devnet'].includes(cluster))return fail('supported_cluster_required');
 if(typeof expectedGenesisHash!=='string'||!expectedGenesisHash.trim())return fail('expected_cluster_genesis_hash_required');
 if(typeof expectedRpcIdentity!=='string'||!expectedRpcIdentity.trim())return fail('expected_rpc_identity_required');
 if(!Number.isSafeInteger(minimumContextSlot)||minimumContextSlot<0)return fail('minimum_finalized_context_slot_required');
 if(!observation||observation.method!=='getMultipleAccounts'||observation.commitment!=='finalized')return fail('finalized_get_multiple_accounts_observation_required');
 if(observation.cluster!==cluster||observation.genesisHash!==expectedGenesisHash)return fail('rpc_cluster_genesis_mismatch');
 if(observation.rpcIdentity!==expectedRpcIdentity)return fail('rpc_identity_mismatch');
 if(!Number.isSafeInteger(observation.contextSlot)||observation.contextSlot<minimumContextSlot||
    observation.responseContextSlot!==observation.contextSlot)return fail('rpc_context_slot_missing_stale_or_inconsistent');
 const expectedKeys=message.addressTableLookups.map(x=>x.accountKey?.toBase58?.());
 if(expectedKeys.some(x=>typeof x!=='string')||new Set(expectedKeys).size!==expectedKeys.length)return fail('message_lookup_table_keys_invalid');
 if(!Array.isArray(observation.requestedPubkeys)||!Array.isArray(observation.accounts)||
    observation.requestedPubkeys.length!==expectedKeys.length||observation.accounts.length!==expectedKeys.length)return fail('rpc_account_response_cardinality_mismatch');
 const requested=new Set(observation.requestedPubkeys);
 if(requested.size!==expectedKeys.length||expectedKeys.some(x=>!requested.has(x)))return fail('rpc_requested_lookup_table_set_mismatch');
 const byKey=new Map();
 for(const account of observation.accounts){
  if(!account||typeof account.pubkey!=='string'||byKey.has(account.pubkey)||!requested.has(account.pubkey))return fail('rpc_account_identity_invalid');
  if(account.owner!==LOOKUP_TABLE_PROGRAM_ID||account.executable!==false||typeof account.dataBase64!=='string')return fail('rpc_lookup_table_account_metadata_invalid');
  let bytes;try{bytes=Buffer.from(account.dataBase64,'base64');}catch{return fail('rpc_lookup_table_data_invalid');}
  if(!bytes.length||bytes.toString('base64')!==account.dataBase64)return fail('rpc_lookup_table_data_encoding_invalid');
  byKey.set(account.pubkey,account.dataBase64);
 }
 const snapshots=expectedKeys.map(pubkey=>Object.freeze({pubkey,owner:LOOKUP_TABLE_PROGRAM_ID,executable:false,
  commitment:'finalized',contextSlot:observation.contextSlot,dataBase64:byKey.get(pubkey)}));
 if(snapshots.some(x=>typeof x.dataBase64!=='string'))return fail('rpc_lookup_table_account_missing');
 return Object.freeze({ok:true,cluster,genesisHash:expectedGenesisHash,rpcIdentity:expectedRpcIdentity,
  contextSlot:observation.contextSlot,snapshots:Object.freeze(snapshots),
  observationEnvelopeConsistent:true,providerAuthenticityVerified:false,
  warning:'RPC identity, genesis hash, commitment and context are caller-supplied metadata; use an independently trusted RPC path or provider attestation before treating the observation as authentic.',
  signingAuthorized:false,submissionAuthorized:false,executionAuthorized:false});
}
module.exports={bindFinalizedLookupTableObservation};
