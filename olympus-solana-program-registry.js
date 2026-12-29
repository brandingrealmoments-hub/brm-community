/* Olympus Exchange · versioned Solana program registry gate
 * Audit-only registry validation. Empty by default: no swap program is trusted.
 * Structural validation does not prove on-chain deployment facts; entries require
 * independently collected evidence and reviewer approval before being committed.
 */
'use strict';

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const CLUSTERS = new Set(['mainnet-beta', 'devnet', 'testnet', 'localnet']);

function fail(reason, details = {}) {
  return { ok: false, reason, ...details };
}

function validateProgramEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return fail('malformed_registry_entry');
  const requiredStrings = ['programId', 'label', 'cluster', 'deploymentVersion', 'binarySha256', 'sourceUrl', 'verifiedAt', 'reviewer', 'decoderId', 'decoderVersion'];
  for (const key of requiredStrings) {
    if (typeof entry[key] !== 'string' || entry[key].trim() === '') return fail('missing_registry_evidence', { field: key });
  }
  if (!BASE58.test(entry.programId)) return fail('invalid_program_id');
  if (!CLUSTERS.has(entry.cluster)) return fail('unsupported_cluster');
  if (!SHA256.test(entry.binarySha256)) return fail('invalid_binary_hash');
  if (typeof entry.sourceUrl !== 'string' || !/^https:\/\//.test(entry.sourceUrl)) return fail('invalid_evidence_url');
  if (!Number.isFinite(Date.parse(entry.verifiedAt))) return fail('invalid_verification_timestamp');
  if (typeof entry.executable !== 'boolean' || entry.executable !== true) return fail('program_not_verified_executable');
  if (!(entry.upgradeAuthority === null || (typeof entry.upgradeAuthority === 'string' && BASE58.test(entry.upgradeAuthority)))) {
    return fail('invalid_upgrade_authority');
  }
  if (!/^[a-z0-9][a-z0-9._-]{2,79}$/.test(entry.decoderId)) return fail('invalid_decoder_id');
  if (!/^[0-9]+\\.[0-9]+\\.[0-9]+$/.test(entry.decoderVersion)) return fail('invalid_decoder_version');
  if (!Number.isInteger(entry.accountRoleSchemaVersion) || entry.accountRoleSchemaVersion < 1) return fail('invalid_account_role_schema_version');
  if (!Array.isArray(entry.supportedInstructionKinds) || entry.supportedInstructionKinds.length === 0 ||
      entry.supportedInstructionKinds.some(kind => typeof kind !== 'string' || !/^[A-Za-z][A-Za-z0-9]{1,63}$/.test(kind)) ||
      new Set(entry.supportedInstructionKinds).size !== entry.supportedInstructionKinds.length) return fail('invalid_supported_instruction_kinds');
  if (!Array.isArray(entry.supportedMessageVersions) || entry.supportedMessageVersions.length === 0 ||
      entry.supportedMessageVersions.some(version => !['legacy', '0'].includes(version)) ||
      new Set(entry.supportedMessageVersions).size !== entry.supportedMessageVersions.length) return fail('invalid_supported_message_versions');
  if (entry.status !== 'independently-reviewed-approved') return fail('program_not_independently_approved');
  return { ok: true };
}

function validateProgramRegistry(registry) {
  if (!registry || typeof registry !== 'object' || Array.isArray(registry) || !Array.isArray(registry.entries)) {
    return fail('malformed_program_registry');
  }
  if (registry.schemaVersion !== 1) return fail('unsupported_registry_schema');
  const seen = new Set();
  for (let i = 0; i < registry.entries.length; i += 1) {
    const entry = registry.entries[i];
    const checked = validateProgramEntry(entry);
    if (!checked.ok) return fail(checked.reason, { index: i, field: checked.field });
    const key = entry.cluster + ':' + entry.programId;
    if (seen.has(key)) return fail('duplicate_program_registration', { index: i });
    seen.add(key);
  }
  return { ok: true, entryCount: registry.entries.length };
}

function lookupApprovedProgram(registry, programId, cluster) {
  const checked = validateProgramRegistry(registry);
  if (!checked.ok) return checked;
  if (typeof programId !== 'string' || !BASE58.test(programId)) return fail('invalid_program_id');
  if (!CLUSTERS.has(cluster)) return fail('unsupported_cluster');
  const entry = registry.entries.find(item => item.programId === programId && item.cluster === cluster);
  if (!entry) return fail('program_not_approved');
  return { ok: true, entry: { ...entry } };
}

// No program IDs are approved until deployment evidence and independent review exist.
const OLYMPUS_PROGRAM_REGISTRY = Object.freeze({
  schemaVersion: 1,
  entries: Object.freeze([])
});

module.exports = {
  OLYMPUS_PROGRAM_REGISTRY,
  validateProgramEntry,
  validateProgramRegistry,
  lookupApprovedProgram
};
