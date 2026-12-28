/* Olympus Exchange · audit-only Solana loader/account evidence verifier
 * Validates normalized finalized RPC snapshots. It does not fetch RPC data,
 * verify an ELF build, approve a program, or enable transaction execution.
 */
'use strict';
const { PublicKey } = require('@solana/web3.js');

const UPGRADEABLE_LOADER = 'BPFLoaderUpgradeab1e11111111111111111111111';
const LEGACY_LOADERS = new Set([
  'BPFLoader1111111111111111111111111111111111',
  'BPFLoader2111111111111111111111111111111111'
]);
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function fail(reason, details = {}) {
  return { ok: false, reason, ...details };
}

function base58Encode(bytes) {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros += 1;
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) + BigInt(byte);
  let encoded = '';
  while (value > 0n) {
    const remainder = Number(value % 58n);
    value /= 58n;
    encoded = BASE58_ALPHABET[remainder] + encoded;
  }
  return '1'.repeat(zeros) + encoded;
}

function readSnapshot(snapshot, label) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return fail('malformed_' + label + '_snapshot');
  if (snapshot.commitment !== 'finalized') return fail(label + '_snapshot_not_finalized');
  if (!Number.isSafeInteger(snapshot.contextSlot) || snapshot.contextSlot < 0) return fail('invalid_' + label + '_context_slot');
  const account = snapshot.account;
  if (!account || typeof account !== 'object' || Array.isArray(account)) return fail(label + '_account_missing');
  if (typeof account.pubkey !== 'string' || account.pubkey.length < 32 || account.pubkey.length > 44) return fail('invalid_' + label + '_pubkey');
  if (typeof account.owner !== 'string' || account.owner.length < 32 || account.owner.length > 44) return fail('invalid_' + label + '_owner');
  if (typeof account.executable !== 'boolean') return fail('invalid_' + label + '_executable_flag');
  if (!Array.isArray(account.data) || account.data.length !== 2 || typeof account.data[0] !== 'string' || account.data[1] !== 'base64') {
    return fail(label + '_data_must_be_base64_tuple');
  }
  let bytes;
  try {
    if (account.data[0].length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(account.data[0])) {
      return fail('invalid_' + label + '_base64');
    }
    bytes = Buffer.from(account.data[0], 'base64');
  } catch {
    return fail('invalid_' + label + '_base64');
  }
  if (account.space !== undefined && account.space !== bytes.length) return fail(label + '_space_mismatch');
  return { ok: true, snapshot, account, bytes };
}

function verifyUpgradeableProgram(programSnapshot, programDataSnapshot) {
  const program = readSnapshot(programSnapshot, 'program');
  if (!program.ok) return program;
  if (program.account.owner !== UPGRADEABLE_LOADER) return fail('unsupported_or_unrecognized_program_loader');
  if (program.account.executable !== true) return fail('program_not_executable');
  if (program.bytes.length !== 36 || program.bytes.readUInt32LE(0) !== 2) return fail('invalid_upgradeable_program_state');
  const pointerProgramData = base58Encode(program.bytes.subarray(4, 36));
  let expectedProgramData;
  try {
    expectedProgramData = PublicKey.findProgramAddressSync(
      [new PublicKey(program.account.pubkey).toBuffer()],
      new PublicKey(UPGRADEABLE_LOADER)
    )[0].toBase58();
  } catch { return fail('invalid_program_or_loader_public_key'); }
  if (pointerProgramData !== expectedProgramData) return fail('programdata_pointer_not_expected_pda');

  const data = readSnapshot(programDataSnapshot, 'programdata');
  if (!data.ok) return data;
  if (data.snapshot.contextSlot < program.snapshot.contextSlot) return fail('programdata_snapshot_older_than_program_snapshot');
  if (data.account.pubkey !== expectedProgramData) return fail('programdata_address_mismatch');
  if (data.account.owner !== UPGRADEABLE_LOADER) return fail('programdata_wrong_loader_owner');
  if (data.account.executable !== false) return fail('programdata_must_not_be_executable');
  if (data.bytes.length < 46 || data.bytes.readUInt32LE(0) !== 3) return fail('invalid_programdata_state');

  const deploymentSlotRaw = data.bytes.readBigUInt64LE(4);
  if (deploymentSlotRaw > BigInt(Number.MAX_SAFE_INTEGER)) return fail('deployment_slot_out_of_safe_range');
  const deploymentSlot = Number(deploymentSlotRaw);
  if (deploymentSlot > data.snapshot.contextSlot) return fail('deployment_slot_after_snapshot');
  const authorityOption = data.bytes[12];
  let upgradeAuthority = null;
  let executableDataOffset = 45;
  if (authorityOption === 1) {
    if (data.bytes.length < 45) return fail('truncated_programdata_authority');
    upgradeAuthority = base58Encode(data.bytes.subarray(13, 45));
  } else if (authorityOption !== 0) {
    return fail('invalid_programdata_authority_option');
  }
  if (executableDataOffset >= data.bytes.length) return fail('programdata_executable_region_empty');

  return {
    ok: true,
    loader: 'bpf-upgradeable-loader-v3',
    programId: program.account.pubkey,
    programDataAddress: expectedProgramData,
    programContextSlot: program.snapshot.contextSlot,
    programDataContextSlot: data.snapshot.contextSlot,
    deploymentSlot,
    upgradeAuthority,
    immutable: upgradeAuthority === null,
    executableRegionOffset: executableDataOffset,
    executableRegionAllocatedBytes: data.bytes.length - executableDataOffset,
    binaryHashStatus: 'not_computed_elf_extent_requires_independent_loader_aware_extraction',
    sourceVerificationStatus: 'not_checked',
    registryApproval: 'not_approved'
  };
}

function verifyLegacyProgram(programSnapshot) {
  const program = readSnapshot(programSnapshot, 'program');
  if (!program.ok) return program;
  if (!LEGACY_LOADERS.has(program.account.owner)) return fail('unsupported_or_unrecognized_program_loader');
  if (program.account.executable !== true) return fail('program_not_executable');
  if (program.bytes.length === 0) return fail('empty_legacy_program_data');
  return {
    ok: true,
    loader: program.account.owner === 'BPFLoader11111111111111111111111111111111' ? 'bpf-loader-v1' : 'bpf-loader-v2',
    programId: program.account.pubkey,
    programContextSlot: program.snapshot.contextSlot,
    executableRegionAllocatedBytes: program.bytes.length,
    binaryHashStatus: 'not_computed_elf_extent_requires_independent_loader_aware_extraction',
    sourceVerificationStatus: 'not_checked',
    registryApproval: 'not_approved'
  };
}

function verifyProgramAccountEvidence(programSnapshot, programDataSnapshot = null) {
  if (!programSnapshot || !programSnapshot.account) return fail('malformed_program_snapshot');
  const owner = programSnapshot.account.owner;
  if (owner === UPGRADEABLE_LOADER) {
    if (!programDataSnapshot) return fail('programdata_snapshot_required');
    return verifyUpgradeableProgram(programSnapshot, programDataSnapshot);
  }
  if (LEGACY_LOADERS.has(owner)) return verifyLegacyProgram(programSnapshot);
  return fail('unsupported_or_unrecognized_program_loader');
}

module.exports = {
  UPGRADEABLE_LOADER,
  verifyProgramAccountEvidence,
  verifyUpgradeableProgram,
  verifyLegacyProgram
};
