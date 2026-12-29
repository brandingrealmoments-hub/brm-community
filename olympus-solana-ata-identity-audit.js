/* Olympus Exchange · canonical Associated Token Account identity audit.
 * Derives the expected ATA from wallet, mint, and token program, then compares
 * it with the observed token-account address. This binds identity only: it does
 * not prove account data, mint ownership, extension safety, or swap intent.
 * No RPC writes, signing, submission, or authorization are performed.
 */
'use strict';
const { PublicKey } = require('@solana/web3.js');

const ASSOCIATED_TOKEN_PROGRAM_ID = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

function fail(reason) {
  return {
    ok: false, reason, mode: 'canonical_ata_identity_audit',
    executionAuthorized: false, signingAuthorized: false
  };
}
function parseKey(value) {
  if (typeof value !== 'string') return null;
  try {
    const key = new PublicKey(value);
    return key.toBase58() === value ? key : null;
  } catch { return null; }
}
function deriveAssociatedTokenAddress({ walletAddress, mintAddress, tokenProgramId = SPL_TOKEN_PROGRAM_ID }) {
  const wallet = parseKey(walletAddress);
  const mint = parseKey(mintAddress);
  const tokenProgram = parseKey(tokenProgramId);
  const associatedProgram = parseKey(ASSOCIATED_TOKEN_PROGRAM_ID);
  if (!wallet || !mint || !tokenProgram || !associatedProgram) return fail('invalid_public_key');
  if (tokenProgramId !== SPL_TOKEN_PROGRAM_ID && tokenProgramId !== TOKEN_2022_PROGRAM_ID) {
    return fail('unsupported_token_program');
  }
  const [address, bump] = PublicKey.findProgramAddressSync(
    [wallet.toBuffer(), tokenProgram.toBuffer(), mint.toBuffer()],
    associatedProgram
  );
  return {
    ok: true, mode: 'canonical_ata_identity_audit',
    associatedTokenAccount: address.toBase58(), bump,
    wallet: wallet.toBase58(), mint: mint.toBase58(),
    tokenProgram: tokenProgram.toBase58(),
    associatedTokenProgram: associatedProgram.toBase58(),
    executionAuthorized: false, signingAuthorized: false,
    warning: 'Deterministic address derivation only; fetch and verify account owner, mint, authority, state, extensions, and trusted RPC context separately.'
  };
}
function auditAssociatedTokenAccountIdentity({
  tokenAccountAddress, walletAddress, mintAddress, tokenProgramId = SPL_TOKEN_PROGRAM_ID
}) {
  const observed = parseKey(tokenAccountAddress);
  if (!observed) return fail('invalid_token_account_address');
  const expected = deriveAssociatedTokenAddress({ walletAddress, mintAddress, tokenProgramId });
  if (!expected.ok) return expected;
  if (observed.toBase58() !== expected.associatedTokenAccount) {
    return {
      ...fail('associated_token_account_address_mismatch'),
      expectedAddress: expected.associatedTokenAccount,
      observedAddress: observed.toBase58(),
      wallet: expected.wallet, mint: expected.mint, tokenProgram: expected.tokenProgram
    };
  }
  return {
    ...expected, ok: true, verifiedAddress: observed.toBase58(),
    identityMatches: true,
    policyAllowed: false,
    warning: 'Canonical ATA identity matches; this does not validate on-chain account data or authorize a swap.'
  };
}
module.exports = {
  ASSOCIATED_TOKEN_PROGRAM_ID, SPL_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID,
  deriveAssociatedTokenAddress, auditAssociatedTokenAccountIdentity
};
