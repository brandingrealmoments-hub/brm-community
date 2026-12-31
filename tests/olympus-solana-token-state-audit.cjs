'use strict';
const assert = require('node:assert/strict');
const { PublicKey } = require('@solana/web3.js');
const {
  auditReadOnlyTokenState,
  SPL_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  NATIVE_MINT
} = require('../olympus-solana-token-state-audit');

const mintKey = new PublicKey('So11111111111111111111111111111111111111112');
const authorityKey = new PublicKey('11111111111111111111111111111111');
const tokenAccountKey = new PublicKey('Vote111111111111111111111111111111111111111');
const otherKey = new PublicKey('SysvarRent111111111111111111111111111111111');

function makeTokenAccount({ mint=mintKey, authority=authorityKey, state=1, length=165, delegate=null, closeAuthority=null, delegatedAmount=0n, nativeReserve=null }={}) {
  const data = Buffer.alloc(length);
  mint.toBuffer().copy(data, 0);
  authority.toBuffer().copy(data, 32);
  data.writeBigUInt64LE(123456789n, 64);
  if (delegate) { data.writeUInt32LE(1, 72); delegate.toBuffer().copy(data, 76); }
  else data.writeUInt32LE(0, 72);
  data[108] = state;
  if (nativeReserve !== null) { data.writeUInt32LE(1, 109); data.writeBigUInt64LE(nativeReserve, 113); }
  else { data.writeUInt32LE(0, 109); data.writeBigUInt64LE(0n, 113); }
  data.writeBigUInt64LE(delegatedAmount, 121);
  if (closeAuthority) { data.writeUInt32LE(1, 129); closeAuthority.toBuffer().copy(data, 133); }
  else data.writeUInt32LE(0, 129);
  return data;
}
function makeMint({ initialized=1, decimals=9, length=82, mintAuthority=null, freezeAuthority=null }={}) {
  const data = Buffer.alloc(length);
  if (mintAuthority) { data.writeUInt32LE(1, 0); mintAuthority.toBuffer().copy(data, 4); }
  else data.writeUInt32LE(0, 0);
  data.writeBigUInt64LE(987654321n, 36);
  data[44] = decimals;
  data[45] = initialized;
  if (freezeAuthority) { data.writeUInt32LE(1, 46); freezeAuthority.toBuffer().copy(data, 50); }
  else data.writeUInt32LE(0, 46);
  return data;
}
function makeConnection({ account, mint, slot=500, owner=SPL_TOKEN_PROGRAM_ID, mintOwner=owner, lamports, error=false }={}) {
  const accountData = account || makeTokenAccount();
  const nativeTag = accountData.readUInt32LE(109);
  const derivedLamports = nativeTag === 1
    ? Number(accountData.readBigUInt64LE(109 + 4) + accountData.readBigUInt64LE(64))
    : 0;
  return {
    getMultipleAccountsInfoAndContext: async (keys, config) => {
      assert.equal(keys.length, 2);
      assert.equal(config.commitment, 'confirmed');
      return error ? Promise.reject(new Error('offline')) : ({
        context: { slot },
        value: [
          { owner: new PublicKey(owner), data: accountData, lamports: lamports === undefined ? derivedLamports : lamports },
          { owner: new PublicKey(mintOwner), data: mint || makeMint() }
        ]
      });
    }
  };
}
const args = {
  tokenAccountAddress: tokenAccountKey.toBase58(),
  mintAddress: mintKey.toBase58(),
  expectedAuthority: authorityKey.toBase58()
};

(async () => {
  const valid = await auditReadOnlyTokenState({ ...args, connection: makeConnection() });
  assert.equal(valid.ok, true);
  assert.equal(valid.amountBaseUnits, '123456789');
  assert.equal(valid.mintSupplyBaseUnits, '987654321');
  assert.equal(valid.decimals, 9);
  assert.equal(valid.observedSlot, 500);
  assert.equal(valid.closeAuthority, null);
  assert.equal(valid.isNative, false);
  assert.equal(valid.nativeReserveLamports, null);
  assert.equal(valid.mintAuthority, null);
  assert.equal(valid.hasFreezeAuthority, false);
  assert.equal(valid.mode, 'readonly_token_state_audit');
  assert.match(valid.warning, /not a swap safety verdict/);

  const delegated = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({delegate:otherKey})}) });
  assert.equal(delegated.reason, 'token_account_has_active_delegate');
  const orphanDelegatedAmount = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({delegatedAmount:1n})}) });
  assert.equal(orphanDelegatedAmount.reason, 'delegated_amount_without_delegate');
  const foreignCloseAuthority = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({closeAuthority:otherKey})}) });
  assert.equal(foreignCloseAuthority.reason, 'token_account_close_authority_mismatch');
  const ownerCloseAuthority = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({closeAuthority:authorityKey})}) });
  assert.equal(ownerCloseAuthority.ok, true);
  const authorityMetadata = await auditReadOnlyTokenState({ ...args, connection: makeConnection({mint:makeMint({mintAuthority:otherKey,freezeAuthority:otherKey})}) });
  assert.equal(authorityMetadata.ok, true);
  assert.equal(authorityMetadata.mintAuthority, otherKey.toBase58());
  assert.equal(authorityMetadata.freezeAuthority, otherKey.toBase58());
  assert.equal(authorityMetadata.hasFreezeAuthority, true);

  const nativeWrappedSol = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({nativeReserve:2039280n})}) });
  assert.equal(nativeWrappedSol.ok, true);
  assert.equal(nativeWrappedSol.isNative, true);
  assert.equal(nativeWrappedSol.nativeReserveLamports, '2039280');
  assert.equal(nativeWrappedSol.nativeAccountLamports, 125496069);
  const mismatchedNativeLamports = await auditReadOnlyTokenState({ ...args, connection:makeConnection({account:makeTokenAccount({nativeReserve:2039280n}),lamports:125496068}) });
  assert.equal(mismatchedNativeLamports.reason, 'native_account_lamport_balance_mismatch');
  const unsafeNativeLamports = await auditReadOnlyTokenState({ ...args, connection:makeConnection({account:makeTokenAccount({nativeReserve:2039280n}),lamports:Number.MAX_SAFE_INTEGER+1}) });
  assert.equal(unsafeNativeLamports.reason, 'invalid_native_account_lamports');
  const nonNativeReserve = await auditReadOnlyTokenState({ ...args, mintAddress:otherKey.toBase58(), connection:makeConnection({account:makeTokenAccount({mint:otherKey,nativeReserve:2039280n})}) });
  assert.equal(nonNativeReserve.reason, 'native_reserve_mint_or_program_mismatch');
  const token2022NativeReserve = await auditReadOnlyTokenState({ ...args, connection:makeConnection({owner:TOKEN_2022_PROGRAM_ID,account:makeTokenAccount({nativeReserve:2039280n})}) });
  assert.equal(token2022NativeReserve.reason, 'native_reserve_mint_or_program_mismatch');
  assert.equal(NATIVE_MINT, mintKey.toBase58());
  const malformedNoneNativeReserve = makeTokenAccount();
  malformedNoneNativeReserve.writeBigUInt64LE(1n, 113);
  const nonCanonicalNativeReserve = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:malformedNoneNativeReserve}) });
  assert.equal(nonCanonicalNativeReserve.reason, 'malformed_token_authority_option');
  const malformedNoneDelegate = makeTokenAccount();
  malformedNoneDelegate[76] = 1;
  const nonCanonicalDelegate = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:malformedNoneDelegate}) });
  assert.equal(nonCanonicalDelegate.reason, 'malformed_token_authority_option');

  const wrongMint = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({mint:otherKey})}) });
  assert.equal(wrongMint.reason, 'token_account_mint_mismatch');
  const wrongAuthority = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({authority:otherKey})}) });
  assert.equal(wrongAuthority.reason, 'token_account_authority_mismatch');
  const frozen = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({state:2})}) });
  assert.equal(frozen.reason, 'token_account_frozen');
  const uninitialized = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({state:0})}) });
  assert.equal(uninitialized.reason, 'token_account_uninitialized');
  const unknownState = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({state:9})}) });
  assert.equal(unknownState.reason, 'unknown_token_account_state');
  const malformedAccount = await auditReadOnlyTokenState({ ...args, connection: makeConnection({account:makeTokenAccount({length:164})}) });
  assert.equal(malformedAccount.reason, 'malformed_spl_token_account_length');
  const malformedMint = await auditReadOnlyTokenState({ ...args, connection: makeConnection({mint:makeMint({length:81})}) });
  assert.equal(malformedMint.reason, 'malformed_spl_mint_length');
  const mintNotInitialized = await auditReadOnlyTokenState({ ...args, connection: makeConnection({mint:makeMint({initialized:0})}) });
  assert.equal(mintNotInitialized.reason, 'mint_uninitialized');
  const wrongProgram = await auditReadOnlyTokenState({ ...args, connection: makeConnection({owner:otherKey.toBase58()}) });
  assert.equal(wrongProgram.reason, 'unsupported_token_program');
  const programMismatch = await auditReadOnlyTokenState({ ...args, connection: makeConnection({mintOwner:otherKey.toBase58()}) });
  assert.equal(programMismatch.reason, 'token_program_owner_mismatch');
  const token2022Extended = await auditReadOnlyTokenState({ ...args, connection: makeConnection({owner:TOKEN_2022_PROGRAM_ID, mint:makeMint({length:90})}) });
  assert.equal(token2022Extended.reason, 'unsupported_token_2022_mint_extension_or_layout');
  const token2022AccountExtended = await auditReadOnlyTokenState({ ...args, connection: makeConnection({owner:TOKEN_2022_PROGRAM_ID, account:makeTokenAccount({length:200})}) });
  assert.equal(token2022AccountExtended.reason, 'unsupported_token_2022_account_extension_or_layout');
  const missing = await auditReadOnlyTokenState({ ...args, connection: {getMultipleAccountsInfoAndContext: async () => ({context:{slot:500},value:[null,{}]})} });
  assert.equal(missing.reason, 'token_account_or_mint_not_found');
  const badContext = await auditReadOnlyTokenState({ ...args, connection: makeConnection({slot:499}) , minContextSlot:500});
  assert.equal(badContext.reason, 'invalid_or_stale_rpc_context');
  const rpcFailure = await auditReadOnlyTokenState({ ...args, connection: makeConnection({error:true}) });
  assert.equal(rpcFailure.reason, 'readonly_rpc_lookup_failed');
  const badKey = await auditReadOnlyTokenState({ ...args, mintAddress:'not-a-key', connection:makeConnection() });
  assert.equal(badKey.reason, 'invalid_public_key');
  const badOption = makeMint();
  badOption.writeUInt32LE(2, 0);
  const badMintOption = await auditReadOnlyTokenState({ ...args, connection:makeConnection({mint:badOption}) });
  assert.equal(badMintOption.reason, 'malformed_mint_authority_option_tag');


  // Token-2022 extension-bearing layouts remain categorically unsupported.
  // These fixtures cover the extension families most likely to alter transfer,
  // authority, account-state, or balance semantics; they are rejection tests,
  // not a claim that extension payloads are decoded.
  const token2022MintExtensionFamilies = [
    'transfer-fee-config', 'transfer-hook', 'permanent-delegate',
    'default-account-state', 'confidential-transfer', 'non-transferable',
    'interest-bearing'
  ];
  for (const extensionFamily of token2022MintExtensionFamilies) {
    const rejected = await auditReadOnlyTokenState({
      ...args,
      connection: makeConnection({
        owner: TOKEN_2022_PROGRAM_ID,
        mint: makeMint({ length: 82 + 4 + 8 })
      })
    });
    assert.equal(rejected.reason, 'unsupported_token_2022_mint_extension_or_layout', extensionFamily);
  }
  const token2022AccountExtensionFamilies = [
    'transfer-fee-amount', 'transfer-hook-account', 'immutable-owner',
    'memo-transfer', 'cpi-guard', 'confidential-transfer-account'
  ];
  for (const extensionFamily of token2022AccountExtensionFamilies) {
    const rejected = await auditReadOnlyTokenState({
      ...args,
      connection: makeConnection({
        owner: TOKEN_2022_PROGRAM_ID,
        account: makeTokenAccount({ length: 165 + 4 + 8 })
      })
    });
    assert.equal(rejected.reason, 'unsupported_token_2022_account_extension_or_layout', extensionFamily);
  }

  console.log('Olympus read-only token-state adversarial fixtures passed; no RPC write, signing, or broadcast performed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
