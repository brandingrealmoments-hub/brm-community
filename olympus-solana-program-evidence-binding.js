/* Olympus Exchange · bind finalized loader evidence to an approved registry entry.
 * Audit-only identity binding. This proves that a caller-provided registry entry
 * names the same observed program ID and executable hash; it does not prove the
 * registry review, source-to-binary reproducibility, RPC authenticity, or semantics.
 * No registry entries are added and no execution capability is granted.
 */
'use strict';
const { lookupApprovedProgram } = require('./olympus-solana-program-registry');

function fail(reason, details = {}) {
  return {
    ok: false,
    mode: 'solana_program_evidence_registry_binding_audit_only',
    programIdentityBound: false,
    sourceBinaryRelationshipVerified: false,
    semanticCoverageVerified: false,
    executionAuthorized: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    reason,
    ...details
  };
}

function bindProgramEvidenceToRegistry({ programEvidence, programRegistry, programId, cluster } = {}) {
  if (!programEvidence || programEvidence.ok !== true) {
    return fail('successful_loader_program_evidence_required');
  }
  if (programEvidence.binaryHashStatus !== 'computed_from_validated_elf64_bpf_payload' ||
      typeof programEvidence.binarySha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(programEvidence.binarySha256)) {
    return fail('validated_executable_binary_hash_required');
  }
  if (typeof programEvidence.programId !== 'string' || programEvidence.programId !== programId) {
    return fail('observed_program_id_mismatch');
  }
  if (programEvidence.programContextSlot === undefined ||
      !Number.isSafeInteger(programEvidence.programContextSlot) ||
      programEvidence.programContextSlot < 0) {
    return fail('finalized_program_context_slot_required');
  }
  if (programEvidence.programDataContextSlot !== undefined &&
      (!Number.isSafeInteger(programEvidence.programDataContextSlot) ||
       programEvidence.programDataContextSlot < programEvidence.programContextSlot)) {
    return fail('programdata_context_slot_invalid');
  }
  if (programEvidence.registryApproval !== 'not_approved' ||
      programEvidence.sourceVerificationStatus !== 'not_checked') {
    return fail('loader_evidence_status_unexpected');
  }

  const lookup = lookupApprovedProgram(programRegistry, programId, cluster);
  if (!lookup.ok) return fail('approved_program_registry_lookup_failed', { registryReason: lookup.reason });
  const entry = lookup.entry;
  if (entry.binarySha256 !== programEvidence.binarySha256) {
    return fail('registry_binary_hash_does_not_match_finalized_program_evidence');
  }
  if (entry.executable !== true) return fail('registry_program_not_executable');
  if (entry.upgradeAuthority !== programEvidence.upgradeAuthority) {
    return fail('registry_upgrade_authority_does_not_match_loader_evidence');
  }
  if (entry.cluster !== cluster || entry.programId !== programId) {
    return fail('registry_program_identity_scope_mismatch');
  }
  if (typeof entry.deploymentVersion !== 'string' || !entry.deploymentVersion.trim() ||
      typeof entry.decoderId !== 'string' || !entry.decoderId.trim() ||
      typeof entry.decoderVersion !== 'string' || !entry.decoderVersion.trim()) {
    return fail('registry_decoder_and_deployment_identity_required');
  }

  return Object.freeze({
    ok: true,
    mode: 'solana_program_evidence_registry_binding_audit_only',
    status: 'observed_program_binary_hash_matches_approved_registry_entry',
    programIdentityBound: true,
    programId,
    cluster,
    binarySha256: programEvidence.binarySha256,
    loader: programEvidence.loader || null,
    upgradeAuthority: programEvidence.upgradeAuthority,
    immutable: programEvidence.immutable === true,
    programContextSlot: programEvidence.programContextSlot,
    programDataContextSlot: programEvidence.programDataContextSlot ?? null,
    deploymentVersion: entry.deploymentVersion,
    decoderId: entry.decoderId,
    decoderVersion: entry.decoderVersion,
    accountRoleSchemaVersion: entry.accountRoleSchemaVersion,
    sourceUrl: entry.sourceUrl,
    reviewer: entry.reviewer,
    verifiedAt: entry.verifiedAt,
    sourceBinaryRelationshipVerified: false,
    semanticCoverageVerified: false,
    independentReviewerSignatureVerified: false,
    executionAuthorized: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    warning: 'This binds the loader-derived finalized executable hash to a registry entry. Registry review fields are configuration assertions; source-to-binary reproducibility, reviewer authenticity, RPC completeness/authenticity, instruction semantics, and wallet effects remain unverified.'
  });
}

module.exports = { bindProgramEvidenceToRegistry };
