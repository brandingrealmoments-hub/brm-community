'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { KEYSET_FIELDS, canonicalize, verifyReviewerKeysetRootAttestation } =
  require('../olympus-solana-reviewer-keyset-root');

const root = crypto.generateKeyPairSync('ed25519');
const reviewer = crypto.generateKeyPairSync('ed25519');
const keyset = {
  schemaVersion: 1,
  keysetId: 'fixture-keyset-v1',
  issuedAt: '2026-12-30T00:00:00.000Z',
  expiresAt: '2027-01-30T00:00:00.000Z',
  keys: [{
    keyId: 'reviewer-key-1',
    reviewer: 'fixture-reviewer',
    algorithm: 'Ed25519',
    publicKeyPem: reviewer.publicKey.export({ type: 'spki', format: 'pem' }),
    status: 'active'
  }]
};
const payload = Object.fromEntries(KEYSET_FIELDS.map(field => [field, keyset[field]]));
const rootSignature = {
  signatureBase64: crypto.sign(null, Buffer.from(canonicalize(payload)), root.privateKey).toString('base64')
};
const pinnedRootPublicKeyPem = root.publicKey.export({ type: 'spki', format: 'pem' });
const now = Date.parse('2026-12-31T00:00:00.000Z');

const valid = verifyReviewerKeysetRootAttestation({ keyset, rootSignature, pinnedRootPublicKeyPem, now });
assert.equal(valid.ok, true);
assert.equal(valid.reviewerKeysetVerified, true);
assert.equal(valid.reviewerKeyRegistry.keys[0].keyId, 'reviewer-key-1');
assert.equal(valid.rootKeyProvisioningIndependentlyVerified, false);
assert.equal(valid.signingAuthorized, false);
assert.equal(valid.submissionAuthorized, false);
assert.equal(valid.executionAuthorized, false);

assert.equal(verifyReviewerKeysetRootAttestation({ keyset, rootSignature, pinnedRootPublicKeyPem, now: Date.parse('2027-02-01T00:00:00.000Z') }).reason,
  'keyset_expired');
assert.equal(verifyReviewerKeysetRootAttestation({ keyset, rootSignature: { signatureBase64: '%%%=' }, pinnedRootPublicKeyPem, now }).reason,
  'keyset_root_signature_encoding_invalid');
assert.equal(verifyReviewerKeysetRootAttestation({ keyset: { ...keyset, keysetId: 'tampered-keyset-v1' }, rootSignature, pinnedRootPublicKeyPem, now }).reason,
  'keyset_root_signature_invalid');
assert.equal(verifyReviewerKeysetRootAttestation({ keyset, rootSignature, pinnedRootPublicKeyPem: reviewer.publicKey.export({ type: 'spki', format: 'pem' }), now }).reason,
  'keyset_root_signature_invalid');
assert.equal(verifyReviewerKeysetRootAttestation({ keyset: { ...keyset, keys: [keyset.keys[0], keyset.keys[0]] }, rootSignature: { signatureBase64: crypto.sign(null, Buffer.from(canonicalize({ ...payload, keys: [keyset.keys[0], keyset.keys[0]] })), root.privateKey).toString('base64') }, pinnedRootPublicKeyPem, now }).reason,
  'reviewer_key_entry_invalid_or_duplicate');
assert.equal(verifyReviewerKeysetRootAttestation({ keyset, rootSignature, pinnedRootPublicKeyPem, now: Date.parse('2025-01-01T00:00:00.000Z') }).reason,
  'keyset_not_yet_valid');

console.log('Reviewer keyset root-attestation tests passed; root pin and execution remain explicitly unapproved.');
