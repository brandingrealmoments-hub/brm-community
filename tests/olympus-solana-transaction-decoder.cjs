'use strict';
const assert = require('node:assert/strict');
const { Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } = require('@solana/web3.js');
const { decodeUnsignedV0Transaction } = require('../olympus-solana-transaction-decoder');
const wallet = Keypair.generate();
const memoProgram = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const memo = new TransactionInstruction({
  programId: memoProgram,
  keys: [{ pubkey: wallet.publicKey, isSigner: true, isWritable: false }],
  data: Buffer.from('olympus offline decoder fixture')
});
const message = new TransactionMessage({
  payerKey: wallet.publicKey,
  recentBlockhash: PublicKey.default.toBase58(),
  instructions: [memo]
}).compileToV0Message([]);
const transaction = new VersionedTransaction(message);
const serialized = Buffer.from(transaction.serialize()).toString('base64');
const decoded = decodeUnsignedV0Transaction(serialized);
assert.equal(decoded.ok, true);
assert.equal(decoded.mode, 'unsigned_v0_decode_only');
assert.equal(decoded.messageVersion, 0);
assert.equal(decoded.requiredSignerCount, 1);
assert.equal(decoded.instructions.length, 1);
assert.equal(decoded.instructions[0].programId, memoProgram.toBase58());
assert.equal(decoded.instructions[0].semanticKind, 'undecoded');
assert.equal(decoded.instructions[0].accounts[0].address, wallet.publicKey.toBase58());
assert.equal(decoded.instructions[0].accounts[0].isSigner, true);
assert.equal(decoded.instructions[0].accounts[0].semanticRole, 'undecoded');
assert.match(decoded.messageDigestSha256, /^[a-f0-9]{64}$/);
assert.equal(decodeUnsignedV0Transaction('not base64').reason, 'invalid_base64_transaction');
assert.equal(decodeUnsignedV0Transaction(serialized, {}).reason, 'invalid_lookup_table_accounts');
const signed = new VersionedTransaction(message);
signed.sign([wallet]);
const signedBase64 = Buffer.from(signed.serialize()).toString('base64');
assert.equal(decodeUnsignedV0Transaction(signedBase64).reason, 'signed_transaction_not_accepted_by_audit_decoder');
console.log('Olympus unsigned Solana v0 decoder fixture tests passed; no signing or broadcast performed.');
