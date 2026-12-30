/* Olympus Exchange · audit-only Solana loader/account evidence verifier
 * Validates normalized finalized RPC snapshots. It does not fetch RPC data,
 * verify an ELF build, approve a program, or enable transaction execution.
 */
'use strict';
const crypto = require('node:crypto');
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

function extractSolanaBpfElf(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 64) return {ok:false,reason:'elf_header_truncated'};
  if (bytes[0]!==0x7f || bytes[1]!==0x45 || bytes[2]!==0x4c || bytes[3]!==0x46) return {ok:false,reason:'elf_magic_invalid'};
  if (bytes[4]!==2 || bytes[5]!==1 || bytes[6]!==1) return {ok:false,reason:'elf_class_endianness_or_version_unsupported'};
  const type=bytes.readUInt16LE(16), machine=bytes.readUInt16LE(18), version=bytes.readUInt32LE(20);
  if (type!==3 || machine!==247 || version!==1) return {ok:false,reason:'elf_not_expected_solana_bpf_shared_object'};
  if (bytes.readUInt16LE(52)!==64) return {ok:false,reason:'elf_header_size_invalid'};
  const phoffRaw=bytes.readBigUInt64LE(32), shoffRaw=bytes.readBigUInt64LE(40);
  const phentsize=bytes.readUInt16LE(54), phnum=bytes.readUInt16LE(56);
  const shentsize=bytes.readUInt16LE(58), shnum=bytes.readUInt16LE(60);
  const shstrndx=bytes.readUInt16LE(62);
  const safe=n=>n<=BigInt(Number.MAX_SAFE_INTEGER)?Number(n):null;
  const phoff=safe(phoffRaw), shoff=safe(shoffRaw);
  if(phoff===null || shoff===null || phnum===0xffff || shstrndx===0xffff ||
     phnum>4096 || shnum>4096) return {ok:false,reason:'elf_extended_or_oversized_tables_unsupported'};
  let fileEnd=64;
  if(phnum>0) {
    if(phoff===0 || phentsize<56) return {ok:false,reason:'elf_program_header_table_invalid'};
    const tableEnd=phoff+phentsize*phnum;
    if(!Number.isSafeInteger(tableEnd) || tableEnd>bytes.length) return {ok:false,reason:'elf_program_header_table_out_of_bounds'};
    fileEnd=Math.max(fileEnd,tableEnd);
    for(let i=0;i<phnum;i++) {
      const at=phoff+i*phentsize;
      const offset=safe(bytes.readBigUInt64LE(at+8));
      const size=safe(bytes.readBigUInt64LE(at+32));
      if(offset===null || size===null || !Number.isSafeInteger(offset+size) || offset+size>bytes.length) {
        return {ok:false,reason:'elf_program_segment_out_of_bounds'};
      }
      if(size>0) fileEnd=Math.max(fileEnd,offset+size);
    }
  } else if(phoff!==0) return {ok:false,reason:'elf_program_header_table_invalid'};
  if(shnum>0) {
    if(shoff===0 || shentsize<64 || shstrndx>=shnum && shstrndx!==0) return {ok:false,reason:'elf_section_header_table_invalid'};
    const tableEnd=shoff+shentsize*shnum;
    if(!Number.isSafeInteger(tableEnd) || tableEnd>bytes.length) return {ok:false,reason:'elf_section_header_table_out_of_bounds'};
    fileEnd=Math.max(fileEnd,tableEnd);
    for(let i=0;i<shnum;i++) {
      const at=shoff+i*shentsize;
      const sectionType=bytes.readUInt32LE(at+4);
      if(sectionType===8) continue;
      const offset=safe(bytes.readBigUInt64LE(at+24));
      const size=safe(bytes.readBigUInt64LE(at+32));
      if(offset===null || size===null || !Number.isSafeInteger(offset+size) || offset+size>bytes.length) {
        return {ok:false,reason:'elf_section_data_out_of_bounds'};
      }
      if(size>0) fileEnd=Math.max(fileEnd,offset+size);
    }
  } else if(shoff!==0 || shstrndx!==0) return {ok:false,reason:'elf_section_header_table_invalid'};
  if(fileEnd>bytes.length || fileEnd<64) return {ok:false,reason:'elf_file_extent_invalid'};
  for(let i=fileEnd;i<bytes.length;i++) if(bytes[i]!==0) return {ok:false,reason:'elf_nonzero_trailing_loader_padding'};
  const payload=bytes.subarray(0,fileEnd);
  return {ok:true,fileSize:fileEnd,sha256:crypto.createHash('sha256').update(payload).digest('hex')};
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

  const elf=extractSolanaBpfElf(data.bytes.subarray(executableDataOffset));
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
    executableBinaryBytes: elf.ok ? elf.fileSize : null,
    binarySha256: elf.ok ? elf.sha256 : null,
    binaryHashStatus: elf.ok ? 'computed_from_validated_elf64_bpf_payload' : 'not_computed_' + elf.reason,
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
  const elf=extractSolanaBpfElf(program.bytes);
  return {
    ok: true,
    loader: program.account.owner === 'BPFLoader11111111111111111111111111111111' ? 'bpf-loader-v1' : 'bpf-loader-v2',
    programId: program.account.pubkey,
    programContextSlot: program.snapshot.contextSlot,
    executableRegionAllocatedBytes: program.bytes.length,
    executableBinaryBytes: elf.ok ? elf.fileSize : null,
    binarySha256: elf.ok ? elf.sha256 : null,
    binaryHashStatus: elf.ok ? 'computed_from_validated_elf64_bpf_payload' : 'not_computed_' + elf.reason,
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
  extractSolanaBpfElf,
  verifyProgramAccountEvidence,
  verifyUpgradeableProgram,
  verifyLegacyProgram
};
