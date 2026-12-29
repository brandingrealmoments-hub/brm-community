'use strict';
const assert = require('node:assert/strict');
const { PublicKey } = require('@solana/web3.js');
const {
  SPL_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID,
  deriveAssociatedTokenAddress, auditAssociatedTokenAccountIdentity
} = require('../olympus-solana-ata-identity-audit');

const wallet = new PublicKey('11111111111111111111111111111111').toBase58();
const mint = new PublicKey('So11111111111111111111111111111111111111112').toBase58();
const otherMint = new PublicKey('Vote111111111111111111111111111111111111111').toBase58();

for (const tokenProgramId of [SPL_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
  const derived = deriveAssociatedTokenAddress({ walletAddress: wallet, mintAddress: mint, tokenProgramId });
  assert.equal(derived.ok, true);
  assert.equal(derived.executionAuthorized, false);
  const audit = auditAssociatedTokenAccountIdentity({
    tokenAccountAddress: derived.associatedTokenAccount,
    walletAddress: wallet, mintAddress: mint, tokenProgramId
  });
  assert.equal(audit.ok, true);
  assert.equal(audit.identityMatches, true);
  assert.equal(audit.policyAllowed, false);
  assert.match(audit.warning, /does not validate on-chain account data/);
  const wrongMint = auditAssociatedTokenAccountIdentity({
    tokenAccountAddress: derived.associatedTokenAccount,
    walletAddress: wallet, mintAddress: otherMint, tokenProgramId
  });
  assert.equal(wrongMint.reason, 'associated_token_account_address_mismatch');
}

const wrongWallet = auditAssociatedTokenAccountIdentity({
  tokenAccountAddress: deriveAssociatedTokenAddress({walletAddress:wallet,mintAddress:mint}).associatedTokenAccount,
  walletAddress: new PublicKey('SysvarRent111111111111111111111111111111111').toBase58(),
  mintAddress: mint
});
assert.equal(wrongWallet.reason, 'associated_token_account_address_mismatch');
assert.equal(deriveAssociatedTokenAddress({walletAddress:'not-a-key',mintAddress:mint}).reason,'invalid_public_key');
assert.equal(deriveAssociatedTokenAddress({walletAddress:wallet,mintAddress:mint,tokenProgramId:wallet}).reason,'unsupported_token_program');
assert.equal(auditAssociatedTokenAccountIdentity({tokenAccountAddress:'bad',walletAddress:wallet,mintAddress:mint}).reason,'invalid_token_account_address');
console.log('Olympus canonical ATA identity adversarial fixtures passed; identity only, no signing or submission.');
