'use strict';
const assert = require('node:assert/strict');
const { PublicKey, Keypair } = require('@solana/web3.js');
const { observeFinalizedTransaction } = require('../olympus-trusted-rpc-transaction-observation');
const {
  observeRaydiumTransferTokenAccounts,
  SPL_TOKEN_PROGRAM_ID
} = require('../olympus-raydium-trusted-token-snapshot-evidence');
const { auditRaydiumCpmmCpiEffects } = require('../olympus-raydium-cpi-effect-correlation');

const signature='1'.repeat(88);
const providerId='unit-test-finalized-rpc';
const slot=777;
const keys={
  userIn:Keypair.generate().publicKey,
  vaultIn:Keypair.generate().publicKey,
  vaultOut:Keypair.generate().publicKey,
  userOut:Keypair.generate().publicKey,
  mintIn:Keypair.generate().publicKey,
  mintOut:Keypair.generate().publicKey
};
function tokenAccount(mint,authority) {
  const data=Buffer.alloc(165);
  new PublicKey(mint).toBuffer().copy(data,0);
  new PublicKey(authority).toBuffer().copy(data,32);
  data.writeBigUInt64LE(1000n,64);
  data[108]=1;
  data.writeUInt32LE(0,72);
  data.writeUInt32LE(0,129);
  return {owner:new PublicKey(SPL_TOKEN_PROGRAM_ID),data,lamports:2039280};
}
function mintInfo() {
  const data=Buffer.alloc(82);
  data[45]=1;
  return {owner:new PublicKey(SPL_TOKEN_PROGRAM_ID),data,lamports:1461600};
}
const accountInfos=new Map([
  [keys.userIn.toBase58(),tokenAccount(keys.mintIn,Keypair.generate().publicKey.toBase58())],
  [keys.vaultIn.toBase58(),tokenAccount(keys.mintIn,Keypair.generate().publicKey.toBase58())],
  [keys.vaultOut.toBase58(),tokenAccount(keys.mintOut,Keypair.generate().publicKey.toBase58())],
  [keys.userOut.toBase58(),tokenAccount(keys.mintOut,Keypair.generate().publicKey.toBase58())]
]);
const mintInfos=new Map([
  [keys.mintIn.toBase58(),mintInfo()],
  [keys.mintOut.toBase58(),mintInfo()]
]);
const connection={
  async getTransaction(sig,opts) {
    assert.equal(sig,signature);
    assert.equal(opts.commitment,'finalized');
    return {
      slot,blockTime:1,version:0,
      transaction:{signatures:[signature],message:{accountKeys:[],instructions:[]}},
      meta:{
        err:null,fee:0,innerInstructions:[],loadedAddresses:{writable:[],readonly:[]},
        preBalances:[],postBalances:[],preTokenBalances:[],postTokenBalances:[],logMessages:[]
      }
    };
  },
  async getMultipleAccountsInfoAndContext(pubkeys,opts) {
    assert.equal(opts.commitment,'finalized');
    assert.equal(opts.minContextSlot,slot);
    const map=pubkeys.length===4?accountInfos:mintInfos;
    return {context:{slot},value:pubkeys.map(k=>map.get(k.toBase58())||null)};
  }
};
(async()=>{
  const observation=await observeFinalizedTransaction(connection,signature,{providerId,commitment:'finalized'});
  assert.equal(observation.ok,true);
  const snapshot=await observeRaydiumTransferTokenAccounts({
    connection,transactionObservation:observation,providerId,
    transferAccounts:[keys.userIn.toBase58(),keys.vaultIn.toBase58(),keys.vaultOut.toBase58(),keys.userOut.toBase58()]
  });
  assert.equal(snapshot.ok,true);
  assert.equal(snapshot.slot,slot);
  const evidence=new Map(snapshot.evidence.map(e=>[e.tokenAccount,e]));
  const transfer=(source,destination,amountBaseUnits)=>({
    decoded:true,kind:'transfer',outerIndex:0,stackHeight:3,source,destination,amountBaseUnits,
    sourceEvidence:evidence.get(source),destinationEvidence:evidence.get(destination)
  });
  const swap={
    ok:true,mode:'raydium_cpmm_swap_instruction_structural_audit',
    kind:'swapBaseInput',outerIndex:0,stackHeight:2,
    roles:{
      inputTokenAccount:keys.userIn.toBase58(),outputTokenAccount:keys.userOut.toBase58(),
      inputVault:keys.vaultIn.toBase58(),outputVault:keys.vaultOut.toBase58(),
      inputTokenMint:keys.mintIn.toBase58(),outputTokenMint:keys.mintOut.toBase58()
    },
    amounts:{amountIn:'1000',minimumAmountOut:'900'}
  };
  const transfers=[
    transfer(keys.userIn.toBase58(),keys.vaultIn.toBase58(),'1000'),
    transfer(keys.vaultOut.toBase58(),keys.userOut.toBase58(),'925')
  ];
  const correlated=auditRaydiumCpmmCpiEffects({swapInstruction:swap,tokenTransfers:transfers,transactionSignature:signature});
  assert.equal(correlated.ok,true);
  assert.equal(correlated.tokenSnapshotSlot,slot);
  assert.equal(correlated.input.mint,keys.mintIn.toBase58());
  assert.equal(correlated.output.mint,keys.mintOut.toBase58());
  assert.equal(correlated.completeWalletEffectsReconciled,false);
  assert.equal(correlated.executionAuthorized,false);

  const closeAuthorityAccountInfos=new Map(accountInfos);
  const closeAuthorityInfo=tokenAccount(keys.mintIn,Keypair.generate().publicKey.toBase58());
  closeAuthorityInfo.data.writeUInt32LE(1,129);
  closeAuthorityAccountInfos.set(keys.userIn.toBase58(),closeAuthorityInfo);
  const closeAuthorityConnection={...connection,async getMultipleAccountsInfoAndContext(pubkeys,opts) {
    assert.equal(opts.commitment,'finalized');
    assert.equal(opts.minContextSlot,slot);
    const map=pubkeys.length===4?closeAuthorityAccountInfos:mintInfos;
    return {context:{slot},value:pubkeys.map(k=>map.get(k.toBase58())||null)};
  }};
  const closeAuthority=await observeRaydiumTransferTokenAccounts({
    connection:closeAuthorityConnection,transactionObservation:observation,providerId,
    transferAccounts:[keys.userIn.toBase58(),keys.vaultIn.toBase58(),keys.vaultOut.toBase58(),keys.userOut.toBase58()]
  });
  assert.equal(closeAuthority.reason,'token_account_delegate_or_authority_option_unsupported');
  const malformedMintInfos=new Map(mintInfos);
  const malformedMint=mintInfo();
  malformedMint.data.writeUInt32LE(2,46);
  malformedMintInfos.set(keys.mintIn.toBase58(),malformedMint);
  const malformedMintConnection={...connection,async getMultipleAccountsInfoAndContext(pubkeys,opts) {
    assert.equal(opts.commitment,'finalized');
    assert.equal(opts.minContextSlot,slot);
    const map=pubkeys.length===4?accountInfos:malformedMintInfos;
    return {context:{slot},value:pubkeys.map(k=>map.get(k.toBase58())||null)};
  }};
  const malformedMintResult=await observeRaydiumTransferTokenAccounts({
    connection:malformedMintConnection,transactionObservation:observation,providerId,
    transferAccounts:[keys.userIn.toBase58(),keys.vaultIn.toBase58(),keys.vaultOut.toBase58(),keys.userOut.toBase58()]
  });
  assert.equal(malformedMintResult.reason,'unsupported_or_uninitialized_legacy_mint');

  const checkedMismatch=auditRaydiumCpmmCpiEffects({
    swapInstruction:swap,transactionSignature:signature,
    tokenTransfers:[
      {...transfer(keys.userIn.toBase58(),keys.vaultIn.toBase58(),'1000'),kind:'transferChecked',decimals:9},
      {...transfer(keys.vaultOut.toBase58(),keys.userOut.toBase58(),'925'),kind:'transferChecked',decimals:0}
    ]
  });
  assert.equal(checkedMismatch.reason,'transfer_checked_decimals_do_not_match_issued_mint_evidence');

  const staleConnection={...connection,async getMultipleAccountsInfoAndContext(pubkeys,opts) {
    const result=await connection.getMultipleAccountsInfoAndContext(pubkeys,opts);
    return {...result,context:{slot:slot+1}};
  }};
  const stale=await observeRaydiumTransferTokenAccounts({
    connection:staleConnection,transactionObservation:observation,providerId,
    transferAccounts:[keys.userIn.toBase58(),keys.vaultIn.toBase58(),keys.vaultOut.toBase58(),keys.userOut.toBase58()]
  });
  assert.equal(stale.reason,'token_account_snapshot_not_at_exact_transaction_slot');

  const forged=await observeRaydiumTransferTokenAccounts({
    connection,transactionObservation:{...observation},providerId,
    transferAccounts:[keys.userIn.toBase58(),keys.vaultIn.toBase58()]
  });
  assert.equal(forged.reason,'issued_finalized_transaction_observation_required');
  console.log('Trusted Raydium token evidence tests passed; exact-slot binding verified; execution remains disabled.');
})().catch(error=>{console.error(error);process.exitCode=1;});
