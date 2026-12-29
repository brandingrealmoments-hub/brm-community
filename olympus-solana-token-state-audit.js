/* Olympus Exchange · read-only SPL token state audit
 * Reads one token account and its mint at a single RPC context slot.
 * Audit-only: no transaction construction, signing, authorization, or submission.
 *
 * Token-2022 is deliberately limited to its exact base layouts. Any extended
 * account/mint layout (including every unrecognized TLV extension) is rejected
 * until a separately reviewed extension decoder and policy exists.
 */
'use strict';
const { PublicKey } = require('@solana/web3.js');

const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const NATIVE_MINT = 'So11111111111111111111111111111111111111112';
const TOKEN_ACCOUNT_BASE_LENGTH = 165;
const MINT_BASE_LENGTH = 82;

function fail(reason) { return { ok: false, reason, mode: 'readonly_token_state_audit' }; }
function parseKey(value) {
  try { return new PublicKey(value); } catch { return null; }
}
function validCOption(data, offset) {
  if (offset < 0 || offset + 4 > data.length) return false;
  const tag = data.readUInt32LE(offset);
  return tag === 0 || tag === 1;
}
function readCOptionPublicKey(data, offset) {
  const tag = data.readUInt32LE(offset);
  if (tag === 0) {
    for (let i = offset + 4; i < offset + 36; i++) if (data[i] !== 0) return undefined;
    return null;
  }
  if (tag !== 1 || offset + 36 > data.length) return undefined;
  try { return new PublicKey(data.subarray(offset + 4, offset + 36)).toBase58(); }
  catch { return undefined; }
}
function readCOptionU64(data, offset) {
  const tag = data.readUInt32LE(offset);
  if (tag === 0) {
    for (let i = offset + 4; i < offset + 12; i++) if (data[i] !== 0) return undefined;
    return null;
  }
  if (tag !== 1) return undefined;
  return data.readBigUInt64LE(offset + 4);
}
function isAccountInfo(value) {
  return value && value.owner && Buffer.isBuffer(value.data);
}

/**
 * connection must implement getMultipleAccountsInfoAndContext.
 * Both accounts are fetched together to prevent cross-slot state mixing.
 */
async function auditReadOnlyTokenState({
  connection,
  tokenAccountAddress,
  mintAddress,
  expectedAuthority,
  commitment = 'confirmed',
  minContextSlot
}) {
  if (!connection || typeof connection.getMultipleAccountsInfoAndContext !== 'function') {
    return fail('invalid_readonly_rpc_connection');
  }
  const tokenAccountKey = parseKey(tokenAccountAddress);
  const mintKey = parseKey(mintAddress);
  const authorityKey = parseKey(expectedAuthority);
  if (!tokenAccountKey || !mintKey || !authorityKey) return fail('invalid_public_key');
  if (!['processed', 'confirmed', 'finalized'].includes(commitment)) return fail('invalid_commitment');
  if (minContextSlot !== undefined &&
      (!Number.isSafeInteger(minContextSlot) || minContextSlot < 0)) {
    return fail('invalid_min_context_slot');
  }

  let response;
  try {
    response = await connection.getMultipleAccountsInfoAndContext(
      [tokenAccountKey, mintKey],
      { commitment, ...(minContextSlot === undefined ? {} : { minContextSlot }) }
    );
  } catch {
    return fail('readonly_rpc_lookup_failed');
  }
  const slot = response?.context?.slot;
  const values = response?.value;
  if (!Number.isSafeInteger(slot) || slot < 0 ||
      (minContextSlot !== undefined && slot < minContextSlot) ||
      !Array.isArray(values) || values.length !== 2) {
    return fail('invalid_or_stale_rpc_context');
  }
  const [tokenAccount, mint] = values;
  if (!tokenAccount || !mint) return fail('token_account_or_mint_not_found');
  if (!isAccountInfo(tokenAccount) || !isAccountInfo(mint)) return fail('malformed_rpc_account_data');

  let tokenProgram;
  try {
    tokenProgram = tokenAccount.owner.toBase58();
    if (mint.owner.toBase58() !== tokenProgram) return fail('token_program_owner_mismatch');
  } catch { return fail('malformed_rpc_account_owner'); }
  if (tokenProgram !== SPL_TOKEN_PROGRAM_ID && tokenProgram !== TOKEN_2022_PROGRAM_ID) {
    return fail('unsupported_token_program');
  }

  // Exact base lengths intentionally reject Token-2022 TLV extensions and padding.
  if (tokenAccount.data.length !== TOKEN_ACCOUNT_BASE_LENGTH) {
    return fail(tokenProgram === TOKEN_2022_PROGRAM_ID
      ? 'unsupported_token_2022_account_extension_or_layout'
      : 'malformed_spl_token_account_length');
  }
  if (mint.data.length !== MINT_BASE_LENGTH) {
    return fail(tokenProgram === TOKEN_2022_PROGRAM_ID
      ? 'unsupported_token_2022_mint_extension_or_layout'
      : 'malformed_spl_mint_length');
  }

  const accountData = tokenAccount.data;
  const mintData = mint.data;
  if (!validCOption(accountData, 72) ||
      !validCOption(accountData, 109) ||
      !validCOption(accountData, 129)) {
    return fail('malformed_token_account_option_tag');
  }
  if (!validCOption(mintData, 0) || !validCOption(mintData, 46)) {
    return fail('malformed_mint_authority_option_tag');
  }

  const delegate = readCOptionPublicKey(accountData, 72);
  const nativeReserve = readCOptionU64(accountData, 109);
  const closeAuthority = readCOptionPublicKey(accountData, 129);
  const mintAuthority = readCOptionPublicKey(mintData, 0);
  const freezeAuthority = readCOptionPublicKey(mintData, 46);
  if ([delegate, nativeReserve, closeAuthority, mintAuthority, freezeAuthority].includes(undefined)) {
    return fail('malformed_token_authority_option');
  }
  if (delegate !== null) return fail('token_account_has_active_delegate');
  if (accountData.readBigUInt64LE(121) !== 0n) {
    return fail('delegated_amount_without_delegate');
  }

  let parsedMint;
  let parsedAuthority;
  try {
    parsedMint = new PublicKey(accountData.subarray(0, 32)).toBase58();
    parsedAuthority = new PublicKey(accountData.subarray(32, 64)).toBase58();
  } catch { return fail('malformed_token_account_public_key'); }
  if (parsedMint !== mintKey.toBase58()) return fail('token_account_mint_mismatch');
  if (nativeReserve !== null &&
      (tokenProgram !== SPL_TOKEN_PROGRAM_ID || parsedMint !== NATIVE_MINT)) {
    return fail('native_reserve_mint_or_program_mismatch');
  }
  let nativeAccountLamports = null;
  if (nativeReserve !== null) {
    if (!Number.isSafeInteger(tokenAccount.lamports) || tokenAccount.lamports < 0) {
      return fail('invalid_native_account_lamports');
    }
    const tokenAmount = accountData.readBigUInt64LE(64);
    const expectedLamports = nativeReserve + tokenAmount;
    if (BigInt(tokenAccount.lamports) !== expectedLamports) {
      return fail('native_account_lamport_balance_mismatch');
    }
    nativeAccountLamports = tokenAccount.lamports;
  }
  if (parsedAuthority !== authorityKey.toBase58()) return fail('token_account_authority_mismatch');
  if (closeAuthority !== null && closeAuthority !== authorityKey.toBase58()) {
    return fail('token_account_close_authority_mismatch');
  }

  const state = accountData[108];
  if (state === 0) return fail('token_account_uninitialized');
  if (state === 2) return fail('token_account_frozen');
  if (state !== 1) return fail('unknown_token_account_state');
  if (mintData[45] !== 1) return fail('mint_uninitialized');
  const decimals = mintData[44];
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255) {
    return fail('invalid_mint_decimals');
  }

  return {
    ok: true,
    mode: 'readonly_token_state_audit',
    commitment,
    observedSlot: slot,
    tokenProgram,
    tokenAccount: tokenAccountKey.toBase58(),
    mint: mintKey.toBase58(),
    authority: parsedAuthority,
    closeAuthority,
    isNative: nativeReserve !== null,
    nativeReserveLamports: nativeReserve === null ? null : nativeReserve.toString(),
    nativeAccountLamports,
    mintAuthority,
    freezeAuthority,
    hasFreezeAuthority: freezeAuthority !== null,
    amountBaseUnits: accountData.readBigUInt64LE(64).toString(),
    mintSupplyBaseUnits: mintData.readBigUInt64LE(36).toString(),
    decimals,
    accountState: 'initialized',
    token2022Extensions: tokenProgram === TOKEN_2022_PROGRAM_ID
      ? 'none_detected_base_layout_only'
      : 'not_applicable',
    warning: 'Read-only RPC snapshot only. No extension-bearing Token-2022 assets are accepted; this result is not a swap safety verdict or authorization to sign or submit.'
  };
}

module.exports = {
  auditReadOnlyTokenState,
  SPL_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  NATIVE_MINT,
  TOKEN_ACCOUNT_BASE_LENGTH,
  MINT_BASE_LENGTH
};
