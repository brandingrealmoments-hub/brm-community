/* Olympus Exchange · root-attested program reviewer verification.
 * Composes the pinned-root keyset verifier with detached program attestations.
 * The reviewer key registry is derived only from a successfully root-verified
 * keyset; callers cannot substitute an untrusted reviewer registry.
 * Audit-only: this does not provision the root pin or authorize execution.
 */
'use strict';

const { verifyReviewerKeysetRootAttestation } = require('./olympus-solana-reviewer-keyset-root');
const { verifyProgramReviewerAttestation } = require('./olympus-solana-program-review-signature');

function fail(reason, details = {}) {
  return Object.freeze({
    ok: false,
    mode: 'solana_program_root_attested_reviewer_verification_audit_only',
    reviewerKeysetVerified: false,
    reviewerAttestationVerified: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    executionAuthorized: false,
    reason,
    ...details
  });
}

function verifyRootAttestedProgramReviewer({ entry, reviewerSignature, keyset, rootSignature,
  pinnedRootPublicKeyPem, now = Date.now() } = {}) {
  const keysetResult = verifyReviewerKeysetRootAttestation({
    keyset, rootSignature, pinnedRootPublicKeyPem, now
  });
  if (!keysetResult.ok) {
    return fail('root_attested_reviewer_keyset_verification_failed', {
      keysetReason: keysetResult.reason || 'unknown'
    });
  }

  const attestation = verifyProgramReviewerAttestation({
    entry,
    reviewerSignature,
    reviewerKeyRegistry: keysetResult.reviewerKeyRegistry
  });
  if (!attestation.ok) {
    return fail('program_reviewer_attestation_verification_failed', {
      reviewerReason: attestation.reason || 'unknown',
      keysetId: keysetResult.keysetId
    });
  }

  return Object.freeze({
    ok: true,
    mode: 'solana_program_root_attested_reviewer_verification_audit_only',
    status: 'root_attested_reviewer_key_and_program_signature_valid',
    reviewerKeysetVerified: true,
    reviewerAttestationVerified: true,
    keysetId: keysetResult.keysetId,
    keysetExpiresAt: keysetResult.expiresAt,
    reviewerKeyId: attestation.reviewerKeyId,
    reviewer: attestation.reviewer,
    programId: attestation.programId,
    cluster: attestation.cluster,
    binarySha256: attestation.binarySha256,
    rootKeyProvisioningIndependentlyVerified: false,
    reviewerIdentityIndependentlyVerified: false,
    sourceToBinaryReproducibilityVerified: false,
    rpcAuthenticityVerified: false,
    decoderSemanticsVerified: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    executionAuthorized: false,
    warning: 'Both signatures are cryptographically valid under the supplied pinned root and its reviewer keyset. Secure provisioning of the root pin, reviewer identity, source-to-binary reproducibility, RPC authenticity, decoder semantics, wallet-effect completeness, and execution authorization remain unverified.'
  });
}

module.exports = { verifyRootAttestedProgramReviewer };
