'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { SIGNED_FIELDS, canonicalize, verifyProgramReviewerAttestation } =
  require('../olympus-solana-program-review-signature');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const entry = {
  programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  label: 'fixture legacy SPL Token program',
  cluster: 'devnet',
  deploymentVersion: 'fixture-build-1',
  binarySha256: 'a'.repeat(64),
  sourceUrl: 'https://example.invalid/source',
  verifiedAt: '2026-12-30T00:00:00.000Z',
  reviewer: 'fixture-reviewer',
  decoderId: 'fixture.spl-transfer',
  decoderVersion: '1.0.0',
  accountRoleSchemaVersion: 1,
  supportedInstructionKinds: ['transfer', 'transferChecked'],
  supportedMessageVersions: ['legacy', '0'],
  executable: true,
  upgradeAuthority: null,
  status: 'independently-reviewed-approved'
};
const keyRegistry = {
  schemaVersion: 1,
  keys: [{
    keyId: 'fixture-key-1',
    reviewer: 'fixture-reviewer',
    algorithm: 'Ed25519',
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }),
    status: 'active'
  }]
};
function sign(value) {
  const payload = Object.fromEntries(SIGNED_FIELDS.map(field => [field, value[field]]));
  return {
    reviewerKeyId: 'fixture-key-1',
    signatureBase64: crypto.sign(null, Buffer.from(canonicalize(payload)), privateKey).toString('base64')
  };
}
const signature = sign(entry);
const valid = verifyProgramReviewerAttestation({ entry, reviewerSignature: signature, reviewerKeyRegistry: keyRegistry });
assert.equal(valid.ok, true);
assert.equal(valid.reviewerAttestationVerified, true);
assert.equal(valid.sourceToBinaryReproducibilityVerified, false);
assert.equal(valid.reviewerKeyRegistryTrustRootIndependentlyVerified, false);
assert.equal(valid.executionAuthorized, false);
assert.equal(valid.signingAuthorized, false);
assert.equal(valid.submissionAuthorized, false);

assert.equal(verifyProgramReviewerAttestation({ entry, reviewerKeyRegistry: keyRegistry }).reason,
  'detached_reviewer_signature_required');
assert.equal(verifyProgramReviewerAttestation({ entry: { ...entry, binarySha256: 'b'.repeat(64) }, reviewerSignature: signature, reviewerKeyRegistry: keyRegistry }).reason,
  'reviewer_signature_invalid');
assert.equal(verifyProgramReviewerAttestation({ entry, reviewerSignature: signature, reviewerKeyRegistry: { schemaVersion: 1, keys: [] } }).reason,
  'reviewer_key_not_found_or_ambiguous');
assert.equal(verifyProgramReviewerAttestation({ entry: { ...entry, status: 'pending-review' }, reviewerSignature: signature, reviewerKeyRegistry: keyRegistry }).reason,
  'program_entry_not_approved');
assert.equal(verifyProgramReviewerAttestation({ entry, reviewerSignature: { ...signature, signatureBase64: '%%%=' }, reviewerKeyRegistry: keyRegistry }).reason,
  'reviewer_signature_encoding_invalid');
assert.equal(verifyProgramReviewerAttestation({ entry, reviewerSignature: signature, reviewerKeyRegistry: { schemaVersion: 1, keys: [{ ...keyRegistry.keys[0], status: 'revoked' }] } }).reason,
  'reviewer_key_not_active_or_unsupported');
assert.equal(verifyProgramReviewerAttestation({ entry, reviewerSignature: signature, reviewerKeyRegistry: { schemaVersion: 1, keys: [{ ...keyRegistry.keys[0], reviewer: 'different-reviewer' }] } }).reason,
  'reviewer_signature_invalid');
assert.equal(SIGNED_FIELDS.includes('binarySha256'), true);
console.log('Program reviewer Ed25519 attestation tests passed; key trust and execution remain explicitly unapproved.');
