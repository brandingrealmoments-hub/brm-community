/* Olympus Exchange · provider-reported finalized transaction observation
 * Read-only adapter. It validates the RPC response shape and feeds observed
 * outer/CPI instructions through the existing fail-closed semantic auditor.
 * RPC metadata is provider-attested, not cryptographic proof of completeness.
 * This module never signs, submits, or authorizes a transaction.
 */
'use strict';
const {PublicKey}=require('@solana/web3.js');
const { resolveTransactionInstructionAccounts } = require('./olympus-solana-cpi-account-index-resolver');
const { auditResolvedTransactionSemantics } = require('./olympus-solana-cpi-semantic-audit');
const { decodeJupiterV6Events } = require('./olympus-jupiter-v6-events');
const issuedObservations = new WeakSet();
function deepFreeze(value, seen=new WeakSet()) {
  if (!value || typeof value!=='object' || seen.has(value)) return value;
  seen.add(value);
  for (const key of Reflect.ownKeys(value)) deepFreeze(value[key],seen);
  return Object.freeze(value);
}
function isIssuedFinalizedObservation(value) {
  return !!value && typeof value==='object' && issuedObservations.has(value) && Object.isFrozen(value);
}

function fail(reason, details={}) {
  return { ok:false, mode:'trusted_rpc_transaction_observation_audit_only',
    executionAuthorized:false, signingAuthorized:false, submissionAuthorized:false, reason, ...details };
}
function validSignature(value) {
  return typeof value==='string' && value.length>=80 && value.length<=100 &&
    /^[1-9A-HJ-NP-Za-km-z]+$/.test(value);
}
function validBalanceArray(value) {
  return Array.isArray(value) && value.every(n=>Number.isSafeInteger(n) && n>=0);
}
function validPublicKey(value) {
  if (typeof value!=='string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  try { return new PublicKey(value).toBase58()===value; } catch { return false; }
}
function validTokenBalanceSnapshot(rows,accountKeyCount) {
  if (!Array.isArray(rows)) return false;
  const seen=new Set();
  for (const row of rows) {
    if (!row || !Number.isSafeInteger(row.accountIndex) || row.accountIndex<0 ||
        row.accountIndex>=accountKeyCount || seen.has(row.accountIndex) ||
        !validPublicKey(row.mint) || !validPublicKey(row.owner) ||
        !validPublicKey(row.programId) ||
        !row.uiTokenAmount || typeof row.uiTokenAmount.amount!=='string' ||
        !/^(?:0|[1-9][0-9]*)$/.test(row.uiTokenAmount.amount) ||
        !Number.isSafeInteger(row.uiTokenAmount.decimals) || row.uiTokenAmount.decimals<0 ||
        row.uiTokenAmount.decimals>255) return false;
    seen.add(row.accountIndex);
  }
  return true;
}
async function observeFinalizedTransaction(connection, signature, options={}) {
  if (!connection || typeof connection.getTransaction!=='function') return fail('rpc_connection_required');
  if (!validSignature(signature)) return fail('transaction_signature_malformed');
  if (typeof options.providerId!=='string' || !options.providerId.trim()) return fail('rpc_provider_identity_required');
  const commitment=options.commitment || 'finalized';
  if (commitment!=='finalized') return fail('finalized_commitment_required');
  let response;
  try {
    response=await connection.getTransaction(signature,{
      commitment:'finalized',
      maxSupportedTransactionVersion:0
    });
  } catch (error) {
    return fail('rpc_transaction_fetch_failed',{providerId:options.providerId,
      errorName:typeof error?.name==='string'?error.name:'Error'});
  }
  if (!response || typeof response!=='object') return fail('rpc_transaction_not_found');
  if (!Number.isSafeInteger(response.slot) || response.slot<0) return fail('rpc_transaction_slot_invalid');
  if (!response.transaction || !Array.isArray(response.transaction.signatures) ||
      response.transaction.signatures[0]!==signature) return fail('rpc_transaction_signature_mismatch');
  if (!response.meta || typeof response.meta!=='object') return fail('rpc_transaction_metadata_missing');
  if (response.meta.err!==null) return fail('rpc_transaction_failed_or_error_status_missing');
  const meta=response.meta;
  if (!Array.isArray(meta.innerInstructions)) return fail('rpc_inner_instruction_metadata_missing_or_truncated');
  if (!meta.loadedAddresses || !Array.isArray(meta.loadedAddresses.writable) ||
      !Array.isArray(meta.loadedAddresses.readonly)) return fail('rpc_loaded_addresses_missing');
  if (!Number.isSafeInteger(meta.fee) || meta.fee < 0) return fail('rpc_transaction_fee_missing_or_malformed');
  if (!validBalanceArray(meta.preBalances) || !validBalanceArray(meta.postBalances)) {
    return fail('rpc_lamport_balance_snapshot_malformed');
  }
  if (!Array.isArray(meta.preTokenBalances) || !Array.isArray(meta.postTokenBalances)) {
    return fail('rpc_token_balance_snapshot_missing');
  }
  const message=response.transaction.message;
  if (!message || !Array.isArray(message.accountKeys) || !Array.isArray(message.instructions)) {
    return fail('rpc_transaction_message_malformed');
  }
  const resolved=resolveTransactionInstructionAccounts(response.transaction,meta);
  if (!resolved.ok) return fail('rpc_instruction_index_resolution_failed',{resolverReason:resolved.reason});
  if (meta.preBalances.length!==resolved.totalAccountCount ||
      meta.postBalances.length!==resolved.totalAccountCount) return fail('rpc_lamport_account_coverage_mismatch');
  if (!validTokenBalanceSnapshot(meta.preTokenBalances,resolved.totalAccountCount) ||
      !validTokenBalanceSnapshot(meta.postTokenBalances,resolved.totalAccountCount)) {
    return fail('rpc_token_balance_snapshot_malformed_or_ambiguous');
  }
  const semanticAudit=auditResolvedTransactionSemantics(resolved,{cpiMetadataComplete:true});
  const eventObservation=decodeJupiterV6Events(Array.isArray(meta.logMessages)?meta.logMessages:null);
  const observation = {
    ok:true,
    mode:'trusted_rpc_transaction_observation_audit_only',
    executionAuthorized:false,
    signingAuthorized:false,
    submissionAuthorized:false,
    provider:{id:options.providerId,commitment:'finalized',transportTrust:'configured RPC connection; TLS/provider identity assumed by caller'},
    signature,
    slot:response.slot,
    blockTime:Number.isSafeInteger(response.blockTime)?response.blockTime:null,
    transactionVersion:response.version??'legacy',
    accountKeyCount:resolved.totalAccountCount,
    feeLamports:meta.fee,
    innerInstructionGroupCount:meta.innerInstructions.length,
    logMessageCount:Array.isArray(meta.logMessages)?meta.logMessages.length:0,
    jupiterEventObservation:eventObservation,
    observedInnerInstructionCount:meta.innerInstructions.reduce((n,g)=>n+(Array.isArray(g?.instructions)?g.instructions.length:0),0),
    preBalances:meta.preBalances,
    postBalances:meta.postBalances,
    preTokenBalances:meta.preTokenBalances,
    postTokenBalances:meta.postTokenBalances,
    resolvedInstructions:resolved,
    semanticAudit,
    evidenceLimitations:{
      rpcResponseProviderAttested:true,
      cryptographicProviderAuthentication:false,
      completenessCryptographicallyProven:false,
      providerMayOmitOrTruncateMetadata:true,
      innerInstructionsReportedPresent:true
    },
    warning:'Finalized RPC observation only. Provider-reported metadata can be incomplete or dishonest; this is not cryptographic proof, total wallet-effect reconciliation, or authorization to sign or submit.'
  };
  deepFreeze(observation);
  issuedObservations.add(observation);
  return observation;
}
module.exports={observeFinalizedTransaction,isIssuedFinalizedObservation};
