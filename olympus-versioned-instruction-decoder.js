/* Olympus Exchange · versioned semantic decoder dispatch gate
 * Only explicitly registered, pinned decoder implementations may interpret
 * a program. Program approval and decoder approval are separate requirements.
 * The built-in decoders below classify only native SOL and legacy SPL transfers.
 * No Jupiter/DEX swap decoder is present; unknown or unapproved programs fail closed.
 */
'use strict';

const { decodeKnownProgramInstruction, SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID } = require('./olympus-known-program-audit');
const { OLYMPUS_PROGRAM_REGISTRY, lookupApprovedProgram } = require('./olympus-solana-program-registry');

const DECODER_IMPLEMENTATIONS = Object.freeze({
  'olympus.system-program.transfer': Object.freeze({
    version: '1.0.0',
    programId: SYSTEM_PROGRAM_ID,
    accountRoleSchemaVersion: 1,
    supportedInstructionKinds: Object.freeze(['systemTransfer']),
    decode: decodeKnownProgramInstruction
  }),
  'olympus.spl-token.transfer': Object.freeze({
    version: '1.0.0',
    programId: TOKEN_PROGRAM_ID,
    accountRoleSchemaVersion: 1,
    supportedInstructionKinds: Object.freeze(['transfer', 'transferChecked']),
    decode: decodeKnownProgramInstruction
  })
});

function fail(reason, details = {}) {
  return { ok: false, reason, signingAuthorized: false, submissionAuthorized: false, ...details };
}

function decodeRegisteredInstruction(instruction, options = {}) {
  const cluster = options.cluster;
  const messageVersion = options.messageVersion;
  const registry = options.registry || OLYMPUS_PROGRAM_REGISTRY;
  if (!instruction || typeof instruction !== 'object' || Array.isArray(instruction)) return fail('malformed_instruction');
  if (!['legacy', '0'].includes(messageVersion)) return fail('unsupported_message_version');
  const approved = lookupApprovedProgram(registry, instruction.programId, cluster);
  if (!approved.ok) return fail(approved.reason);
  const entry = approved.entry;
  if (!entry.supportedMessageVersions.includes(messageVersion)) return fail('message_version_not_approved');
  const implementation = DECODER_IMPLEMENTATIONS[entry.decoderId];
  if (!implementation) return fail('decoder_implementation_not_registered', { decoderId: entry.decoderId });
  if (implementation.version !== entry.decoderVersion) return fail('decoder_version_mismatch', {
    decoderId: entry.decoderId, expectedVersion: implementation.version, registeredVersion: entry.decoderVersion
  });
  if (implementation.programId !== entry.programId || implementation.accountRoleSchemaVersion !== entry.accountRoleSchemaVersion) {
    return fail('decoder_program_or_role_schema_mismatch');
  }
  const decoded = implementation.decode(instruction);
  if (!decoded.ok) return fail(decoded.reason, { decoderId: entry.decoderId, decoderVersion: implementation.version });
  if (!implementation.supportedInstructionKinds.includes(decoded.kind) ||
      !entry.supportedInstructionKinds.includes(decoded.kind)) {
    return fail('decoded_instruction_kind_not_approved', { decoderId: entry.decoderId, decodedKind: decoded.kind || null });
  }
  return {
    ...decoded,
    ok: true,
    registered: true,
    decoderId: entry.decoderId,
    decoderVersion: implementation.version,
    accountRoleSchemaVersion: implementation.accountRoleSchemaVersion,
    programId: entry.programId,
    cluster,
    messageVersion,
    policyAllowed: false,
    signingAuthorized: false,
    submissionAuthorized: false
  };
}

module.exports = { DECODER_IMPLEMENTATIONS, decodeRegisteredInstruction };
