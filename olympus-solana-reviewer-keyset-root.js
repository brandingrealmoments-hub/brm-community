/* Olympus Exchange · root-attested reviewer keyset audit.
 * Verifies a detached Ed25519 signature over the reviewer-key registry using a
 * separately pinned Ed25519 root public key. The pin is supplied by deployment
 * configuration; this module does not establish how that pin was provisioned.
 * Audit-only: successful keyset verification does not authorize swaps.
 */
'use strict';
const crypto = require('node:crypto');

const KEYSET_FIELDS = Object.freeze(['schemaVersion', 'keysetId', 'issuedAt', 'expiresAt', 'keys']);

function fail(reason, details = {}) {
  return {
    ok: false,
    mode: 'olympus_reviewer_keyset_root_attestation_audit_only',
    reviewerKeysetVerified: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    executionAuthorized: false,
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
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const keys = Object.keys(value).sort();
    return '{' + keys.map(key => JSON.stringify(key) + ':' + canonicalize(value[key])).join(',') + '}';
  }
  throw new TypeError('unsupported_canonical_value');
}

function signedKeysetPayload(keyset) {
  if (!keyset || typeof keyset !== 'object' || Array.isArray(keyset)) return null;
  const payload = {};
  for (const field of KEYSET_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(keyset, field)) return null;
    payload[field] = keyset[field];
  }
  return payload;
}

function verifyReviewerKeysetRootAttestation({
  keyset, rootSignature, pinnedRootPublicKeyPem, now = Date.now()
} = {}) {
  const payload = signedKeysetPayload(keyset);
  if (!payload) return fail('complete_reviewer_keyset_required');
  if (payload.schemaVersion !== 1 || typeof payload.keysetId !== 'string' ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,79}$/.test(payload.keysetId)) {
    return fail('unsupported_or_malformed_keyset_identity');
  }
  if (!Number.isFinite(now)) return fail('invalid_verification_clock');
  const issued = Date.parse(payload.issuedAt);
  const expires = Date.parse(payload.expiresAt);
  if (!Number.isFinite(issued) || !Number.isFinite(expires) || expires <= issued) {
    return fail('invalid_keyset_validity_window');
  }
  if (issued > now + 5 * 60 * 1000) return fail('keyset_not_yet_valid');
  if (expires <= now) return fail('keyset_expired');
  if (!Array.isArray(payload.keys) || payload.keys.length === 0 || payload.keys.length > 256) {
    return fail('reviewer_keyset_size_invalid');
  }
  if (!rootSignature || typeof rootSignature.signatureBase64 !== 'string' ||
      typeof pinnedRootPublicKeyPem !== 'string' || !pinnedRootPublicKeyPem.trim()) {
    return fail('pinned_root_key_and_signature_required');
  }

  let rootKey, signature, message;
  try {
    rootKey = crypto.createPublicKey(pinnedRootPublicKeyPem);
    if (rootKey.asymmetricKeyType !== 'ed25519') return fail('pinned_root_key_not_ed25519');
    signature = Buffer.from(rootSignature.signatureBase64, 'base64');
    if (signature.length !== 64 || signature.toString('base64') !== rootSignature.signatureBase64) {
      return fail('keyset_root_signature_encoding_invalid');
    }
    message = Buffer.from(canonicalize(payload), 'utf8');
  } catch {
    return fail('keyset_root_signature_material_malformed');
  }
  let valid = false;
  try { valid = crypto.verify(null, message, rootKey, signature); } catch { valid = false; }
  if (!valid) return fail('keyset_root_signature_invalid');

  const seen = new Set();
  for (let i = 0; i < payload.keys.length; i += 1) {
    const key = payload.keys[i];
    if (!key || typeof key !== 'object' || Array.isArray(key) ||
        typeof key.keyId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,79}$/.test(key.keyId) ||
        seen.has(key.keyId)) return fail('reviewer_key_entry_invalid_or_duplicate', { index: i });
    seen.add(key.keyId);
    if (typeof key.reviewer !== 'string' || !key.reviewer.trim() ||
        key.algorithm !== 'Ed25519' || !['active', 'revoked'].includes(key.status) ||
        typeof key.publicKeyPem !== 'string' || !key.publicKeyPem.trim()) {
      return fail('reviewer_key_entry_invalid', { index: i });
    }
    try {
      const reviewerKey = crypto.createPublicKey(key.publicKeyPem);
      if (reviewerKey.asymmetricKeyType !== 'ed25519') return fail('reviewer_key_not_ed25519', { index: i });
    } catch {
      return fail('reviewer_public_key_malformed', { index: i });
    }
  }

  return Object.freeze({
    ok: true,
    mode: 'olympus_reviewer_keyset_root_attestation_audit_only',
    status: 'root_signature_valid_and_keyset_within_validity_window',
    reviewerKeysetVerified: true,
    keysetId: payload.keysetId,
    issuedAt: payload.issuedAt,
    expiresAt: payload.expiresAt,
    reviewerKeyCount: payload.keys.length,
    reviewerKeyRegistry: Object.freeze({
      schemaVersion: 1,
      keys: Object.freeze(payload.keys.map(key => Object.freeze({ ...key })))
    }),
    pinnedRootKeyUsed: true,
    rootKeyProvisioningIndependentlyVerified: false,
    reviewerIdentityIndependentlyVerified: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    executionAuthorized: false,
    warning: 'The keyset signature is verified against the caller-supplied pinned root public key. This module does not establish the provenance or secure provisioning of that pin, independently identify reviewers, or authorize transaction signing, submission, or execution.'
  });
}

module.exports = { KEYSET_FIELDS, canonicalize, verifyReviewerKeysetRootAttestation };
