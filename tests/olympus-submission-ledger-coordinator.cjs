'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {PublicKey,TransactionMessage,VersionedTransaction,SystemProgram}=require('@solana/web3.js');
const {verifySignedTransactionAgainstReviewedMessage}=require('../olympus-signed-transaction-verification');
const {buildSubmissionAttemptRpcArgs,buildSubmissionObservationRpcArgs}=require('../olympus-submission-ledger-coordinator');
function uuid(){return crypto.randomUUID();}
function fixture(){
 const pair=crypto.generateKeyPairSync('ed25519');
 const wallet=new PublicKey(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32));
 const recipient=new PublicKey(crypto.randomBytes(32));
 const message=new TransactionMessage({payerKey:wallet,recentBlockhash:PublicKey.default.toBase58(),instructions:[SystemProgram.transfer({fromPubkey:wallet,toPubkey:recipient,lamports:42})]}).compileToV0Message();
 const unsigned=new VersionedTransaction(message),signed=new VersionedTransaction(message);
 signed.signatures[0]=crypto.sign(null,Buffer.from(message.serialize()),pair.privateKey);
 return {wallet:wallet.toBase58(),unsigned:Buffer.from(unsigned.serialize()).toString('base64'),signed:Buffer.from(signed.serialize()).toString('base64')};
}
const f=fixture(),verified=verifySignedTransactionAgainstReviewedMessage({signedTransactionBase64:f.signed,reviewedUnsignedTransactionBase64:f.unsigned,expectedWalletAddress:f.wallet});
assert.equal(verified.ok,true);assert.match(verified.signatureBase58,/^[1-9A-HJ-NP-Za-km-z]{86,90}$/);
const orderId=uuid(),attemptId=uuid(),context='a'.repeat(64);
const attempt=buildSubmissionAttemptRpcArgs({verifiedTransaction:verified,signedTransactionBase64:f.signed,orderId,attemptId,orderContextDigestSha256:context,lastValidBlockHeight:123});
assert.equal(attempt.ok,true);assert.equal(attempt.args.p_transaction_signature,verified.signatureBase58);
assert.equal(attempt.args.p_message_digest_sha256,verified.messageDigestSha256);
assert.equal(attempt.args.p_signed_transaction_digest_sha256,crypto.createHash('sha256').update(Buffer.from(f.signed,'base64')).digest('hex'));
assert.equal(attempt.broadcastAuthorized,false);
const altered=Buffer.from(f.signed,'base64');altered[altered.length-1]^=1;
assert.equal(buildSubmissionAttemptRpcArgs({verifiedTransaction:verified,signedTransactionBase64:altered.toString('base64'),orderId,attemptId,orderContextDigestSha256:context,lastValidBlockHeight:123}).reason,'signed_transaction_bytes_do_not_match_verified_transaction');
assert.equal(buildSubmissionAttemptRpcArgs({verifiedTransaction:{...verified},signedTransactionBase64:f.signed,orderId,attemptId,orderContextDigestSha256:context,lastValidBlockHeight:123}).reason,'issued_cryptographic_verification_result_required');
assert.equal(buildSubmissionAttemptRpcArgs({verifiedTransaction:verified,signedTransactionBase64:f.signed,orderId,attemptId,orderContextDigestSha256:context,lastValidBlockHeight:1.5}).reason,'last_valid_block_height_required');
const observation=buildSubmissionObservationRpcArgs({attemptId:7,orderId,observationId:uuid(),transactionSignature:verified.signatureBase58,priorAttempt:{id:7,orderId,transactionSignature:verified.signatureBase58},status:'finalized',commitment:'finalized',rpcProviderId:'primary-rpc',slot:999,observedAt:'2026-12-30T12:00:00Z'});
assert.equal(observation.ok,true);assert.equal(observation.args.p_observed_status,'finalized');assert.equal(observation.args.p_observed_slot,999);
assert.equal(observation.providerAuthenticityVerified,false);
assert.equal(buildSubmissionObservationRpcArgs({attemptId:7,orderId,observationId:uuid(),transactionSignature:verified.signatureBase58,priorAttempt:{id:7,orderId,transactionSignature:'1'.repeat(88)},status:'finalized',commitment:'finalized',rpcProviderId:'rpc',slot:9,observedAt:'2026-12-30T12:00:00Z'}).reason,'observation_must_match_persisted_attempt_signature_and_order');assert.equal(observation.settlementAuthorized,false);
assert.equal(buildSubmissionObservationRpcArgs({attemptId:7,orderId,observationId:uuid(),transactionSignature:'bad',priorAttempt:{id:7,orderId,transactionSignature:'bad'},status:'finalized',commitment:'finalized',rpcProviderId:'rpc',slot:9,observedAt:'2026-12-30T12:00:00Z'}).reason,'base58_transaction_signature_required');
assert.equal(buildSubmissionObservationRpcArgs({attemptId:7,orderId,observationId:uuid(),transactionSignature:verified.signatureBase58,priorAttempt:{id:7,orderId,transactionSignature:verified.signatureBase58},status:'finalized',commitment:'confirmed',rpcProviderId:'rpc',slot:9,observedAt:'2026-12-30T12:00:00Z'}).reason,'finalized_status_requires_finalized_commitment');

assert.equal(buildSubmissionObservationRpcArgs({attemptId:7,orderId,observationId:uuid(),transactionSignature:verified.signatureBase58,priorAttempt:{id:7,orderId,transactionSignature:verified.signatureBase58},status:'processed',commitment:'finalized',rpcProviderId:'rpc',slot:9,observedAt:'2026-12-30T12:00:00Z'}).reason,'processed_status_requires_processed_commitment');
assert.equal(buildSubmissionObservationRpcArgs({attemptId:7,orderId,observationId:uuid(),transactionSignature:verified.signatureBase58,priorAttempt:{id:7,orderId,transactionSignature:verified.signatureBase58},status:'confirmed',commitment:'processed',rpcProviderId:'rpc',slot:9,observedAt:'2026-12-30T12:00:00Z'}).reason,'confirmed_status_requires_confirmed_or_finalized_commitment');
assert.equal(buildSubmissionObservationRpcArgs({attemptId:7,orderId,observationId:uuid(),transactionSignature:verified.signatureBase58,priorAttempt:{id:7,orderId,transactionSignature:verified.signatureBase58},status:'confirmed',commitment:'finalized',rpcProviderId:'rpc',slot:9,observedAt:'2026-12-30T12:00:00Z'}).ok,true);
assert.equal(buildSubmissionObservationRpcArgs({attemptId:7,orderId,observationId:uuid(),transactionSignature:verified.signatureBase58,priorAttempt:{id:7,orderId,transactionSignature:verified.signatureBase58},status:'not_found',commitment:'finalized',rpcProviderId:' rpc ',slot:null,observedAt:'2026-12-30T12:00:00Z'}).reason,'rpc_provider_identity_required');
console.log('Olympus submission ledger coordinator tests passed');
