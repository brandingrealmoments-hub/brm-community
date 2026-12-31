'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const g=require('../olympus-five-release-gates');
const {createSwapReviewIntent}=require('../olympus-immutable-swap-review-intent');
const kp=crypto.generateKeyPairSync('ed25519'),pem=kp.publicKey.export({type:'spki',format:'pem'});
const fp=crypto.createHash('sha256').update(kp.publicKey.export({type:'spki',format:'der'})).digest('hex');
assert.equal(g.loadPinnedReviewerRoot({publicKeyPem:pem,expectedSha256:fp}).ok,true);
assert.equal(g.loadPinnedReviewerRoot({publicKeyPem:pem,expectedSha256:'0'.repeat(64)}).reason,'reviewer_root_pin_fingerprint_mismatch');
assert.equal(g.verifyJupiterProgramGate({cluster:'devnet'}).ok,false);
assert.equal(g.validateLookupTableSnapshots({}).reason,'versioned_message_lookup_metadata_required');
const now=Date.parse('2026-12-31T04:00:00.000Z'), walletAddress='11111111111111111111111111111111';
const msg=Buffer.from('reviewed message');
const review=createSwapReviewIntent({intentId:'intent-five-gates-001',quoteId:'quote-five-gates-001',cluster:'devnet',walletAddress,
 inputMint:'So11111111111111111111111111111111111111112',outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
 inputAmountBaseUnits:'1000000',minimumOutputBaseUnits:'990000',maximumSlippageBps:100,maximumPlatformFeeBps:0,exactIn:true,
 createdAt:'2026-12-31T03:59:00.000Z',expiresAt:'2026-12-31T04:04:00.000Z'},{now});
assert.equal(review.ok,true);
const reviewIntent=review.reviewIntent,digest=review.reviewIntent.digestSha256;
const made=g.createApprovalEnvelope({reviewIntent,reviewIntentDigestSha256:digest,messageBytesBase64:msg.toString('base64'),
 walletAddress,cluster:'devnet',feeCapLamports:5000,createdAt:'2026-12-31T03:59:00.000Z',expiresAt:'2026-12-31T04:00:30.000Z',now});
assert.equal(made.ok,true);
assert.equal(g.verifyApprovalEnvelope(made.envelope,{messageBytesBase64:msg.toString('base64'),reviewIntentDigestSha256:digest,walletAddress,cluster:'devnet',now}).ok,true);
assert.equal(g.verifyApprovalEnvelope(made.envelope,{messageBytesBase64:Buffer.from('tampered').toString('base64'),reviewIntentDigestSha256:digest,walletAddress,cluster:'devnet',now}).reason,'transaction_message_digest_mismatch');
assert.equal(g.verifySignedTransaction({}).reason,'signed_transaction_base64_required');
console.log('Five fail-closed Solana release gate tests passed.');
