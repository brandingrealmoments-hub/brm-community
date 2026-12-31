'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { SIGNED_FIELDS, canonicalize: canonicalizeProgram } =
  require('../olympus-solana-program-review-signature');
const { KEYSET_FIELDS, canonicalize: canonicalizeKeyset } =
  require('../olympus-solana-reviewer-keyset-root');
const { verifyRootAttestedProgramReviewer } =
  require('../olympus-solana-root-attested-program-review');

const root = crypto.generateKeyPairSync('ed25519');
const reviewer = crypto.generateKeyPairSync('ed25519');
const reviewerPem = reviewer.publicKey.export({ type: 'spki', format: 'pem' });
const rootPem = root.publicKey.export({ type: 'spki', format: 'pem' });
const keyset = {
  schemaVersion: 1,
  keysetId: 'integration-keyset-v1',
  issuedAt: '2026-12-30T00:00:00.000Z',
  expiresAt: '2027-01-30T00:00:00.000Z',
  keys: [{
    keyId: 'reviewer-key-1',
    reviewer: 'fixture-reviewer',
    algorithm: 'Ed25519',
    publicKeyPem: reviewerPem,
    status: 'active'
  }]
};
const keysetPayload = Object.fromEntries(KEYSET_FIELDS.map(field => [field, keyset[field]]));
const rootSignature = {
  signatureBase64: crypto.sign(null, Buffer.from(canonicalizeKeyset(keysetPayload)), root.privateKey).toString('base64')
};
const entry = {
  programId: '11111111111111111111111111111111',
  label: 'Fixture Program',
  cluster: 'devnet',
  deploymentVersion: 'fixture-v1',
  binarySha256: 'a'.repeat(64),
  sourceUrl: 'https://example.invalid/source',
  verifiedAt: '2026-12-30T00:00:00.000Z',
  reviewer: 'fixture-reviewer',
  decoderId: 'fixture-decoder',
  decoderVersion: '1',
  accountRoleSchemaVersion: 1,
  supportedInstructionKinds: ['fixture'],
  supportedMessageVersions: ['legacy'],
  executable: true,
  upgradeAuthority: null,
  status: 'independently-reviewed-approved'
};
const payload = Object.fromEntries(SIGNED_FIELDS.map(field => [field, entry[field]]));
const reviewerSignature = {
  reviewerKeyId: 'reviewer-key-1',
  signatureBase64: crypto.sign(null, Buffer.from(canonicalizeProgram(payload)), reviewer.privateKey).toString('base64')
};
const now = Date.parse('2026-12-31T00:00:00.000Z');

const valid = verifyRootAttestedProgramReviewer({
  entry, reviewerSignature, keyset, rootSignature, pinnedRootPublicKeyPem: rootPem, now
});
assert.equal(valid.ok, true);
assert.equal(valid.reviewerKeysetVerified, true);
assert.equal(valid.reviewerAttestationVerified, true);
assert.equal(valid.keysetId, 'integration-keyset-v1');
assert.equal(valid.executionAuthorized, false);
assert.equal(valid.signingAuthorized, false);
assert.equal(valid.submissionAuthorized, false);

const tamperedKeyset = { ...keyset, keysetId: 'attacker-keyset-v1' };
assert.equal(verifyRootAttestedProgramReviewer({
  entry, reviewerSignature, keyset: tamperedKeyset, rootSignature,
  pinnedRootPublicKeyPem: rootPem, now
}).reason, 'root_attested_reviewer_keyset_verification_failed');

const expired = verifyRootAttestedProgramReviewer({
  entry, reviewerSignature, keyset, rootSignature, pinnedRootPublicKeyPem: rootPem,
  now: Date.parse('2027-02-01T00:00:00.000Z')
});
assert.equal(expired.keysetReason, 'keyset_expired');

const wrongReviewer = { ...reviewerSignature, reviewerKeyId: 'unknown-key-1' };
assert.equal(verifyRootAttestedProgramReviewer({
  entry, reviewerSignature: wrongReviewer, keyset, rootSignature,
  pinnedRootPublicKeyPem: rootPem, now
}).reviewerReason, 'reviewer_key_not_found_or_ambiguous');

console.log('Root-attested program reviewer integration tests passed; execution remains disabled.');
