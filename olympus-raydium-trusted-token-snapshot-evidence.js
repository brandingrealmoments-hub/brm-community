/* Olympus Exchange · trusted same-slot token-account evidence for Raydium CPI audit.
 * Requires an unmodified observation issued by the finalized RPC adapter, then
 * fetches every transfer account and its mint together at that exact finalized
 * slot. Provider responses remain provider-attested, not cryptographic proof.
 * Legacy SPL Token only; Token-2022 and execution remain unsupported.
 */
'use strict';
const { PublicKey } = require('@solana/web3.js');
const { isIssuedFinalizedObservation } = require('./olympus-trusted-rpc-transaction-observation');
const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const issuedEvidence = new WeakSet();

function fail(reason, details = {}) {
  return { ok:false, mode:'raydium_trusted_same_slot_token_evidence_audit_only',
    executionAuthorized:false, signingAuthorized:false, submissionAuthorized:false, reason, ...details };
}
function key(value) {
  try { return new PublicKey(value); } catch { return null; }
}
function isIssuedRaydiumTokenAccountEvidence(value) {
  return !!value && typeof value === 'object' && issuedEvidence.has(value) && Object.isFrozen(value);
}
async function observeRaydiumTransferTokenAccounts({ connection, transactionObservation, transferAccounts, providerId } = {}) {
  if (!isIssuedFinalizedObservation(transactionObservation)) return fail('issued_finalized_transaction_observation_required');
  if (typeof providerId !== 'string' || !providerId.trim() ||
      transactionObservation.provider?.id !== providerId ||
      transactionObservation.provider?.commitment !== 'finalized') return fail('matching_finalized_rpc_provider_required');
  if (!connection || typeof connection.getMultipleAccountsInfoAndContext !== 'function') return fail('readonly_rpc_connection_required');
  if (!Array.isArray(transferAccounts) || transferAccounts.length < 2 || transferAccounts.length > 8) {
    return fail('two_to_eight_transfer_accounts_required');
  }
  const addresses = [...new Set(transferAccounts)];
  if (addresses.length !== transferAccounts.length || addresses.some(a => typeof a !== 'string' || !key(a))) {
    return fail('transfer_account_addresses_malformed_or_duplicated');
  }
  const accountKeys = addresses.map(key);
  let response;
  try {
    response = await connection.getMultipleAccountsInfoAndContext(accountKeys, {
      commitment:'finalized', minContextSlot:transactionObservation.slot
    });
  } catch {
    return fail('finalized_token_account_snapshot_fetch_failed');
  }
  const slot = response?.context?.slot;
  const values = response?.value;
  if (!Number.isSafeInteger(slot) || slot !== transactionObservation.slot ||
      !Array.isArray(values) || values.length !== addresses.length) {
    return fail('token_account_snapshot_not_at_exact_transaction_slot', {
      transactionSlot:transactionObservation.slot,
      observedSnapshotSlot:Number.isSafeInteger(slot) ? slot : null
    });
  }
  const parsed = [];
  const mintKeys = [];
  for (let i=0;i<values.length;i++) {
    const info = values[i];
    if (!info || !info.owner || !Buffer.isBuffer(info.data) ||
        info.owner.toBase58() !== SPL_TOKEN_PROGRAM_ID || info.data.length !== 165) {
      return fail('unsupported_or_malformed_legacy_token_account', { tokenAccount:addresses[i] });
    }
    const data = info.data;
    const state = data[108];
    if (state !== 1) return fail('token_account_not_initialized_and_unfrozen', { tokenAccount:addresses[i] });
    const delegateTag = data.readUInt32LE(72);
    const closeAuthorityTag = data.readUInt32LE(129);
    if (delegateTag !== 0 || closeAuthorityTag !== 0) {
      return fail('token_account_delegate_or_authority_option_unsupported', { tokenAccount:addresses[i] });
    }
    let mint;
    let authority;
    try {
      mint = new PublicKey(data.subarray(0,32)).toBase58();
      authority = new PublicKey(data.subarray(32,64)).toBase58();
    } catch {
      return fail('token_account_mint_or_authority_malformed', { tokenAccount:addresses[i] });
    }
    const mintKey = key(mint);
    if (!mintKey) return fail('token_account_mint_invalid', { tokenAccount:addresses[i] });
    mintKeys.push(mintKey);
    parsed.push({ tokenAccount:addresses[i], mint, authority, amountBaseUnits:data.readBigUInt64LE(64).toString() });
  }
  const uniqueMints = [...new Set(parsed.map(p=>p.mint))];
  let mintResponse;
  try {
    mintResponse = await connection.getMultipleAccountsInfoAndContext(uniqueMints.map(key), {
      commitment:'finalized', minContextSlot:transactionObservation.slot
    });
  } catch {
    return fail('finalized_mint_snapshot_fetch_failed');
  }
  if (mintResponse?.context?.slot !== transactionObservation.slot ||
      !Array.isArray(mintResponse.value) || mintResponse.value.length !== uniqueMints.length) {
    return fail('mint_snapshot_not_at_exact_transaction_slot', {
      transactionSlot:transactionObservation.slot,
      observedSnapshotSlot:Number.isSafeInteger(mintResponse?.context?.slot) ? mintResponse.context.slot : null
    });
  }
  for (let i=0;i<uniqueMints.length;i++) {
    const info = mintResponse.value[i];
    if (!info || !info.owner || info.owner.toBase58() !== SPL_TOKEN_PROGRAM_ID ||
        !Buffer.isBuffer(info.data) || info.data.length !== 82 || info.data[45] !== 1 ||
        info.data.readUInt32LE(0) > 1 || info.data.readUInt32LE(46) > 1) {
      return fail('unsupported_or_uninitialized_legacy_mint', { mint:uniqueMints[i] });
    }
  }
  const evidence = parsed.map(item => {
    const record = Object.freeze({
      mode:'raydium_trusted_same_slot_token_account_evidence',
      tokenAccount:item.tokenAccount,
      mint:item.mint,
      authority:item.authority,
      tokenProgram:SPL_TOKEN_PROGRAM_ID,
      amountBaseUnits:item.amountBaseUnits,
      slot,
      providerId,
      transactionSignature:transactionObservation.signature,
      commitment:'finalized',
      tokenAccountState:'initialized_unfrozen',
      mintState:'initialized_legacy_spl',
      mintDecimals:mintResponse.value[uniqueMints.indexOf(item.mint)].data[44],
      token2022Supported:false,
      rpcProvenanceAuthenticated:false,
      executionAuthorized:false,
      signingAuthorized:false,
      submissionAuthorized:false
    });
    issuedEvidence.add(record);
    return record;
  });
  return Object.freeze({
    ok:true,
    mode:'raydium_trusted_same_slot_token_evidence_audit_only',
    slot,
    providerId,
    evidence:Object.freeze(evidence),
    rpcProviderAttested:true,
    cryptographicProviderAuthentication:false,
    executionAuthorized:false,
    signingAuthorized:false,
    submissionAuthorized:false,
    warning:'Account and mint identities are fetched at the exact finalized transaction slot from the configured RPC provider. Provider completeness/authenticity is not cryptographically proven; Token-2022, full wallet-effect reconciliation, and execution remain unsupported.'
  });
}
module.exports={observeRaydiumTransferTokenAccounts,isIssuedRaydiumTokenAccountEvidence,SPL_TOKEN_PROGRAM_ID};
