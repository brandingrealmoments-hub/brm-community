'use strict';
const assert = require('node:assert/strict');
const {
  OLYMPUS_PROGRAM_REGISTRY,
  validateProgramRegistry,
  lookupApprovedProgram
} = require('../olympus-solana-program-registry');

assert.deepEqual(validateProgramRegistry(OLYMPUS_PROGRAM_REGISTRY), { ok: true, entryCount: 0 });
assert.equal(
  lookupApprovedProgram(OLYMPUS_PROGRAM_REGISTRY, 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'mainnet-beta').reason,
  'program_not_approved'
);
assert.equal(validateProgramRegistry(null).reason, 'malformed_program_registry');
assert.equal(validateProgramRegistry({ schemaVersion: 2, entries: [] }).reason, 'unsupported_registry_schema');

const structurallyCompleteButUnreviewed = {
  schemaVersion: 1,
  entries: [{
    programId: '11111111111111111111111111111111',
    label: 'test fixture only',
    cluster: 'devnet',
    deploymentVersion: 'fixture-v1',
    binarySha256: 'a'.repeat(64),
    sourceUrl: 'https://example.invalid/fixture',
    verifiedAt: '2026-12-28T00:00:00Z',
    reviewer: 'test fixture only',
    decoderId: 'fixture.swap-decoder',
    decoderVersion: '1.0.0',
    accountRoleSchemaVersion: 1,
    supportedInstructionKinds: ['swap'],
    supportedMessageVersions: ['legacy', '0'],
    executable: true,
    upgradeAuthority: null,
    status: 'pending-review'
  }]
};
assert.equal(validateProgramRegistry(structurallyCompleteButUnreviewed).reason, 'program_not_independently_approved');
assert.equal(
  validateProgramRegistry({ schemaVersion: 1, entries: [structurallyCompleteButUnreviewed.entries[0], structurallyCompleteButUnreviewed.entries[0]] }).reason,
  'program_not_independently_approved'
);

const approvedFixture = {
  ...structurallyCompleteButUnreviewed.entries[0],
  status: 'independently-reviewed-approved'
};

const malformedApproved = {
  schemaVersion: 1,
  entries: [{ ...structurallyCompleteButUnreviewed.entries[0], status: 'independently-reviewed-approved', binarySha256: 'not-a-hash' }]
};
assert.equal(validateProgramRegistry(malformedApproved).reason, 'invalid_binary_hash');
assert.equal(validateProgramRegistry({ schemaVersion: 1, entries: [{ ...approvedFixture, decoderId: 'Bad ID' }] }).reason, 'invalid_decoder_id');
assert.equal(validateProgramRegistry({ schemaVersion: 1, entries: [{ ...approvedFixture, decoderVersion: 'latest' }] }).reason, 'invalid_decoder_version');
assert.equal(validateProgramRegistry({ schemaVersion: 1, entries: [{ ...approvedFixture, accountRoleSchemaVersion: 0 }] }).reason, 'invalid_account_role_schema_version');
assert.equal(validateProgramRegistry({ schemaVersion: 1, entries: [{ ...approvedFixture, supportedInstructionKinds: [] }] }).reason, 'invalid_supported_instruction_kinds');
assert.equal(validateProgramRegistry({ schemaVersion: 1, entries: [{ ...approvedFixture, supportedMessageVersions: ['1'] }] }).reason, 'invalid_supported_message_versions');


const duplicate = { schemaVersion: 1, entries: [approvedFixture, { ...approvedFixture }] };
assert.equal(validateProgramRegistry(duplicate).reason, 'duplicate_program_registration');

console.log('Olympus program registry gate tests passed; no Solana programs are approved.');
