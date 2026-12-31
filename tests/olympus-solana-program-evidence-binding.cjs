'use strict';
const assert = require('node:assert/strict');
const { bindProgramEvidenceToRegistry } = require('../olympus-solana-program-evidence-binding');

const programId = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const binarySha256 = 'a'.repeat(64);
const evidence = {
  ok: true,
  loader: 'bpf-upgradeable-loader-v3',
  programId,
  programContextSlot: 100,
  programDataContextSlot: 101,
  binaryHashStatus: 'computed_from_validated_elf64_bpf_payload',
  binarySha256,
  upgradeAuthority: null,
  immutable: true,
  sourceVerificationStatus: 'not_checked',
  registryApproval: 'not_approved'
};
const entry = {
  programId, label: 'fixture only', cluster: 'devnet',
  deploymentVersion: 'fixture-build-1', binarySha256,
  sourceUrl: 'https://example.invalid/source',
  verifiedAt: '2026-12-30T00:00:00Z', reviewer: 'fixture reviewer',
  decoderId: 'fixture.swap-decoder', decoderVersion: '1.0.0',
  accountRoleSchemaVersion: 1, supportedInstructionKinds: ['swap'],
  supportedMessageVersions: ['legacy'], executable: true,
  upgradeAuthority: null, status: 'independently-reviewed-approved'
};
const registry = { schemaVersion: 1, entries: [entry] };
const result = bindProgramEvidenceToRegistry({ programEvidence: evidence, programRegistry: registry, programId, cluster: 'devnet' });
assert.equal(result.ok, true);
assert.equal(result.programIdentityBound, true);
assert.equal(result.binarySha256, binarySha256);
assert.equal(result.sourceBinaryRelationshipVerified, false);
assert.equal(result.semanticCoverageVerified, false);
assert.equal(result.executionAuthorized, false);
assert.equal(result.signingAuthorized, false);
assert.equal(result.submissionAuthorized, false);

assert.equal(bindProgramEvidenceToRegistry({ programEvidence: null, programRegistry: registry, programId, cluster: 'devnet' }).reason,
  'successful_loader_program_evidence_required');
assert.equal(bindProgramEvidenceToRegistry({ programEvidence: { ...evidence, binaryHashStatus: 'not_computed_elf_magic_invalid' }, programRegistry: registry, programId, cluster: 'devnet' }).reason,
  'validated_executable_binary_hash_required');
assert.equal(bindProgramEvidenceToRegistry({ programEvidence: { ...evidence, programId: '11111111111111111111111111111111' }, programRegistry: registry, programId, cluster: 'devnet' }).reason,
  'observed_program_id_mismatch');
assert.equal(bindProgramEvidenceToRegistry({ programEvidence: { ...evidence, programContextSlot: -1 }, programRegistry: registry, programId, cluster: 'devnet' }).reason,
  'finalized_program_context_slot_required');
assert.equal(bindProgramEvidenceToRegistry({ programEvidence: evidence, programRegistry: { schemaVersion: 1, entries: [] }, programId, cluster: 'devnet' }).reason,
  'approved_program_registry_lookup_failed');
assert.equal(bindProgramEvidenceToRegistry({ programEvidence: evidence, programRegistry: { schemaVersion: 1, entries: [{ ...entry, binarySha256: 'b'.repeat(64) }] }, programId, cluster: 'devnet' }).reason,
  'registry_binary_hash_does_not_match_finalized_program_evidence');
assert.equal(bindProgramEvidenceToRegistry({ programEvidence: evidence, programRegistry: { schemaVersion: 1, entries: [{ ...entry, upgradeAuthority: programId }] }, programId, cluster: 'devnet' }).reason,
  'registry_upgrade_authority_does_not_match_loader_evidence');
assert.equal(bindProgramEvidenceToRegistry({ programEvidence: evidence, programRegistry: registry, programId, cluster: 'mainnet-beta' }).reason,
  'approved_program_registry_lookup_failed');
console.log('Program evidence registry binding tests passed; no source, semantics, or execution approval is implied.');
