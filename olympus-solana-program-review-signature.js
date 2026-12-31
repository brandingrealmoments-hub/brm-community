/* Olympus Exchange · detached Ed25519 reviewer attestation for program registry entries.
 * Verifies a signature over a canonical allowlisted registry payload against an
 * externally provisioned reviewer-key registry. The key registry itself is a
 * trust input and must be pinned/provisioned independently by deployment owners.
 * This does not prove reviewer identity, source-to-binary reproducibility,
 * RPC authenticity, decoder correctness, or authorize execution.
 */
'use strict';
const crypto = require('node:crypto');

const SIGNED_FIELDS = Object.freeze([
  'programId', 'label', 'cluster', 'deploymentVersion', 'binarySha256',
  'sourceUrl', 'verifiedAt', 'reviewer', 'decoderId', 'decoderVersion',
  'accountRoleSchemaVersion', 'supportedInstructionKinds',
  'supportedMessageVersions', 'executable', 'upgradeAuthority', 'status'
]);

function fail(reason, details = {}) {
  return {
    ok: false,
    mode: 'solana_program_reviewer_signature_audit_only',
    reviewerAttestationVerified: false,
    executionAuthorized: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    reason,
    ...details
  };
}

function canonicalize(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('non_finite_number');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return '[' + value.map(canonicalize).join(',') + ']';
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return '{' + keys.map(key => JSON.stringify(key) + ':' + canonicalize(value[key])).join(',') + '}';
  }
  throw new TypeError('unsupported_canonical_value');
}

function signedProgramPayload(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const payload = {};
  for (const field of SIGNED_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(entry, field)) return null;
    payload[field] = entry[field];
  }
  return payload;
}

function verifyProgramReviewerAttestation({ entry, reviewerSignature, reviewerKeyRegistry } = {}) {
  const payload = signedProgramPayload(entry);
  if (!payload) return fail('complete_signed_program_registry_entry_required');
  if (payload.status !== 'independently-reviewed-approved') return fail('program_entry_not_approved');
  if (!reviewerSignature || typeof reviewerSignature !== 'object' ||
      typeof reviewerSignature.reviewerKeyId !== 'string' ||
      typeof reviewerSignature.signatureBase64 !== 'string') {
    return fail('detached_reviewer_signature_required');
  }
  if (!reviewerKeyRegistry || reviewerKeyRegistry.schemaVersion !== 1 ||
      !Array.isArray(reviewerKeyRegistry.keys)) return fail('reviewer_key_registry_malformed');
  const matches = reviewerKeyRegistry.keys.filter(key => key && key.keyId === reviewerSignature.reviewerKeyId);
  if (matches.length !== 1) return fail('reviewer_key_not_found_or_ambiguous');
  const keyEntry = matches[0];
  if (keyEntry.status !== 'active' || keyEntry.algorithm !== 'Ed25519' ||
      typeof keyEntry.publicKeyPem !== 'string' || !keyEntry.publicKeyPem.trim()) {
    return fail('reviewer_key_not_active_or_unsupported');
  }
  let publicKey, signature, message;
  try {
    publicKey = crypto.createPublicKey(keyEntry.publicKeyPem);
    if (publicKey.asymmetricKeyType !== 'ed25519') return fail('reviewer_public_key_not_ed25519');
    signature = Buffer.from(reviewerSignature.signatureBase64, 'base64');
    if (signature.length !== 64 || signature.toString('base64') !== reviewerSignature.signatureBase64) {
      return fail('reviewer_signature_encoding_invalid');
    }
    message = Buffer.from(canonicalize(payload), 'utf8');
  } catch {
    return fail('reviewer_signature_material_malformed');
  }
  let valid = false;
  try { valid = crypto.verify(null, message, publicKey, signature); } catch { valid = false; }
  if (!valid) return fail('reviewer_signature_invalid');
  if (keyEntry.reviewer !== payload.reviewer) return fail('reviewer_identity_label_mismatch');
  return Object.freeze({
    ok: true,
    mode: 'solana_program_reviewer_signature_audit_only',
    status: 'detached_ed25519_signature_valid_for_registry_payload',
    reviewerAttestationVerified: true,
    reviewerKeyId: keyEntry.keyId,
    reviewer: payload.reviewer,
    programId: payload.programId,
    cluster: payload.cluster,
    binarySha256: payload.binarySha256,
    signedFields: SIGNED_FIELDS,
    signatureAlgorithm: 'Ed25519',
    reviewerKeyRegistryTrustRootIndependentlyVerified: false,
    sourceToBinaryReproducibilityVerified: false,
    rpcAuthenticityVerified: false,
    decoderSemanticsVerified: false,
    executionAuthorized: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    warning: 'The signature cryptographically binds the allowlisted registry fields to the supplied reviewer public key. The key registry is an external trust input; this function does not establish reviewer identity or key-provisioning integrity, prove source-to-binary reproducibility, validate RPC evidence, or authorize swaps.'
  });
}

module.exports = { SIGNED_FIELDS, canonicalize, verifyProgramReviewerAttestation };
