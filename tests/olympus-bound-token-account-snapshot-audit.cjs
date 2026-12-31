'use strict';
const assert = require('node:assert/strict');
const { PublicKey } = require('@solana/web3.js');
const { deriveAssociatedTokenAddress, SPL_TOKEN_PROGRAM_ID } = require('../olympus-solana-ata-identity-audit');
const { auditBoundReadOnlyAssociatedTokenAccount } = require('../olympus-bound-token-account-snapshot-audit');

const wallet = new PublicKey('11111111111111111111111111111111');
const mintKey = new PublicKey('So11111111111111111111111111111111111111112');
const ata = deriveAssociatedTokenAddress({walletAddress:wallet.toBase58(),mintAddress:mintKey.toBase58()}).associatedTokenAccount;
const account = Buffer.alloc(165);
mintKey.toBuffer().copy(account,0);
wallet.toBuffer().copy(account,32);
account.writeBigUInt64LE(5000n,64);
account.writeUInt32LE(0,72);
account[108]=1;
account.writeUInt32LE(0,109);
account.writeBigUInt64LE(0n,113);
account.writeBigUInt64LE(0n,121);
account.writeUInt32LE(0,129);
const mint = Buffer.alloc(82);
mint.writeUInt32LE(0,0);
mint.writeBigUInt64LE(100000n,36);
mint[44]=9;
mint[45]=1;
mint.writeUInt32LE(0,46);

function connection({slot=900, tokenOwner=SPL_TOKEN_PROGRAM_ID, mintOwner=SPL_TOKEN_PROGRAM_ID, tokenData=account, mintData=mint}={}) {
  return { getMultipleAccountsInfoAndContext: async (keys, config) => ({
    context:{slot},
    value:[
      {owner:new PublicKey(tokenOwner),data:tokenData,lamports:0},
      {owner:new PublicKey(mintOwner),data:mintData}
    ]
  })};
}

(async()=>{
  const valid=await auditBoundReadOnlyAssociatedTokenAccount({
    connection:connection(),tokenAccountAddress:ata,walletAddress:wallet.toBase58(),mintAddress:mintKey.toBase58()
  });
  assert.equal(valid.ok,true);
  assert.equal(valid.observedSlot,900);
  assert.equal(valid.canonicalAta,true);
  assert.equal(valid.amountBaseUnits,'5000');
  assert.equal(valid.policyAllowed,false);
  assert.equal(valid.executionAuthorized,false);

  const nonAta=await auditBoundReadOnlyAssociatedTokenAccount({
    connection:connection(),tokenAccountAddress:new PublicKey('Vote111111111111111111111111111111111111111').toBase58(),
    walletAddress:wallet.toBase58(),mintAddress:mintKey.toBase58()
  });
  assert.equal(nonAta.reason,'canonical_ata_identity_rejected');
  assert.equal(nonAta.executionAuthorized,false);

  const wrongOwner=await auditBoundReadOnlyAssociatedTokenAccount({
    connection:connection({tokenOwner:'11111111111111111111111111111111'}),
    tokenAccountAddress:ata,walletAddress:wallet.toBase58(),mintAddress:mintKey.toBase58()
  });
  assert.equal(wrongOwner.reason,'token_state_snapshot_rejected');
  assert.equal(wrongOwner.upstreamReason,'unsupported_token_program');


  const token2022AccountExtension=await auditBoundReadOnlyAssociatedTokenAccount({
    connection:connection({
      tokenOwner:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
      mintOwner:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
      tokenData:Buffer.concat([account,Buffer.alloc(16)])
    }),
    tokenAccountAddress:ata,walletAddress:wallet.toBase58(),mintAddress:mintKey.toBase58()
  });
  assert.equal(token2022AccountExtension.reason,'token_state_snapshot_rejected');
  assert.equal(token2022AccountExtension.upstreamReason,'unsupported_token_2022_account_extension_or_layout');
  assert.equal(token2022AccountExtension.executionAuthorized,false);

  const token2022MintExtension=await auditBoundReadOnlyAssociatedTokenAccount({
    connection:connection({
      tokenOwner:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
      mintOwner:'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
      mintData:Buffer.concat([mint,Buffer.alloc(16)])
    }),
    tokenAccountAddress:ata,walletAddress:wallet.toBase58(),mintAddress:mintKey.toBase58()
  });
  assert.equal(token2022MintExtension.reason,'token_state_snapshot_rejected');
  assert.equal(token2022MintExtension.upstreamReason,'unsupported_token_2022_mint_extension_or_layout');
  assert.equal(token2022MintExtension.executionAuthorized,false);

  const missingWallet=await auditBoundReadOnlyAssociatedTokenAccount({
    connection:connection(),tokenAccountAddress:ata,mintAddress:mintKey.toBase58()
  });
  assert.equal(missingWallet.reason,'wallet_address_required');
  console.log('Olympus bound ATA snapshot adversarial fixtures passed; read-only only.');
})().catch(error=>{console.error(error);process.exitCode=1;});
