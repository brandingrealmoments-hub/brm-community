'use strict';
// Keep this test in the required CI path for every loader-evidence change.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { PublicKey } = require('@solana/web3.js');
const {
  UPGRADEABLE_LOADER,
  extractSolanaBpfElf,
  verifyProgramAccountEvidence
} = require('../olympus-solana-loader-evidence');

function b64(buffer) { return [buffer.toString('base64'), 'base64']; }
function snapshot(pubkey, owner, executable, bytes, contextSlot = 100) {
  return {
    commitment: 'finalized',
    contextSlot,
    account: { pubkey, owner, executable, data: b64(bytes), space: bytes.length }
  };
}

const programId = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const programDataAddress = PublicKey.findProgramAddressSync([new PublicKey(programId).toBuffer()], new PublicKey(UPGRADEABLE_LOADER))[0].toBase58();
const zeroKey = '11111111111111111111111111111111';
const programState = Buffer.alloc(36);
programState.writeUInt32LE(2, 0);
new PublicKey(programDataAddress).toBuffer().copy(programState, 4);
const programSnapshot = snapshot(programId, UPGRADEABLE_LOADER, true, programState);
function makeElf() {
  const elf=Buffer.alloc(188);
  elf.set([0x7f,0x45,0x4c,0x46,2,1,1],0);
  elf.writeUInt16LE(3,16); // ET_DYN
  elf.writeUInt16LE(247,18); // EM_BPF
  elf.writeUInt32LE(1,20);
  elf.writeUInt16LE(64,52);
  elf.writeBigUInt64LE(64n,32);
  elf.writeBigUInt64LE(120n,40);
  elf.writeUInt16LE(56,54);
  elf.writeUInt16LE(1,56);
  elf.writeUInt16LE(64,58);
  elf.writeUInt16LE(1,60);
  elf.writeUInt16LE(0,62);
  elf.writeUInt32LE(1,64); // PT_LOAD
  elf.writeBigUInt64LE(184n,72);
  elf.writeBigUInt64LE(4n,96);
  elf.writeBigUInt64LE(4n,104);
  elf.fill(0x42,184,188);
  return elf;
}
const elf=makeElf();
const elfEvidence=extractSolanaBpfElf(elf);
assert.equal(elfEvidence.ok,true);
assert.equal(elfEvidence.fileSize,188);
assert.equal(elfEvidence.sha256,crypto.createHash('sha256').update(elf).digest('hex'));
const programDataState = Buffer.alloc(45+elf.length);
programDataState.writeUInt32LE(3, 0);
programDataState.writeBigUInt64LE(90n, 4);
programDataState[12] = 0;
elf.copy(programDataState,45);
const programDataSnapshot = snapshot(programDataAddress, UPGRADEABLE_LOADER, false, programDataState, 101);
const result = verifyProgramAccountEvidence(programSnapshot, programDataSnapshot);
assert.equal(result.ok, true);
assert.equal(result.programDataAddress, programDataAddress);
assert.equal(result.deploymentSlot, 90);
assert.equal(result.immutable, true);
assert.equal(result.executableRegionOffset, 45);
assert.equal(result.registryApproval, 'not_approved');
assert.equal(result.binaryHashStatus,'computed_from_validated_elf64_bpf_payload');
assert.equal(result.binarySha256,elfEvidence.sha256);
assert.equal(result.executableBinaryBytes,188);

assert.equal(verifyProgramAccountEvidence(programSnapshot).reason, 'programdata_snapshot_required');
assert.equal(verifyProgramAccountEvidence({ ...programSnapshot, commitment: 'confirmed' }, programDataSnapshot).reason, 'program_snapshot_not_finalized');
assert.equal(verifyProgramAccountEvidence(programSnapshot, { ...programDataSnapshot, contextSlot: 99 }).reason, 'programdata_snapshot_older_than_program_snapshot');
const futureDeployment = Buffer.from(programDataState);
futureDeployment.writeBigUInt64LE(102n, 4);
assert.equal(verifyProgramAccountEvidence(programSnapshot, snapshot(programDataAddress, UPGRADEABLE_LOADER, false, futureDeployment, 101)).reason, 'deployment_slot_after_snapshot');
const unsafeSlot = Buffer.from(programDataState);
unsafeSlot.writeBigUInt64LE(BigInt(Number.MAX_SAFE_INTEGER) + 1n, 4);
assert.equal(verifyProgramAccountEvidence(programSnapshot, snapshot(programDataAddress, UPGRADEABLE_LOADER, false, unsafeSlot, Number.MAX_SAFE_INTEGER)).reason, 'deployment_slot_out_of_safe_range');
assert.equal(verifyProgramAccountEvidence(programSnapshot, { ...programDataSnapshot, account: { ...programDataSnapshot.account, pubkey: zeroKey } }).reason, 'programdata_address_mismatch');
assert.equal(verifyProgramAccountEvidence(programSnapshot, { ...programDataSnapshot, account: { ...programDataSnapshot.account, owner: '11111111111111111111111111111111' } }).reason, 'programdata_wrong_loader_owner');
assert.equal(verifyProgramAccountEvidence({ ...programSnapshot, account: { ...programSnapshot.account, executable: false } }, programDataSnapshot).reason, 'program_not_executable');

const authorityState = Buffer.alloc(80);
authorityState.writeUInt32LE(3, 0);
authorityState.writeBigUInt64LE(91n, 4);
authorityState[12] = 1;
authorityState.fill(2, 13, 45);
authorityState.fill(3, 45);
const withAuthority = verifyProgramAccountEvidence(programSnapshot, snapshot(programDataAddress, UPGRADEABLE_LOADER, false, authorityState, 102));
assert.equal(withAuthority.ok, true);
assert.equal(withAuthority.immutable, false);
assert.equal(withAuthority.executableRegionOffset, 45);
assert.equal(typeof withAuthority.upgradeAuthority, 'string');

const invalidOption = Buffer.from(programDataState);
invalidOption[12] = 2;
assert.equal(verifyProgramAccountEvidence(programSnapshot, snapshot(programDataAddress, UPGRADEABLE_LOADER, false, invalidOption)).reason, 'invalid_programdata_authority_option');

assert.equal(verifyProgramAccountEvidence(snapshot(zeroKey, '11111111111111111111111111111111', true, Buffer.from([1]))).reason, 'unsupported_or_unrecognized_program_loader');
assert.equal(verifyProgramAccountEvidence({ commitment: 'finalized', contextSlot: 1, account: { pubkey: zeroKey, owner: UPGRADEABLE_LOADER, executable: true, data: ['@@@', 'base64'] } }).reason, 'programdata_snapshot_required');


const paddedElf=Buffer.concat([elf,Buffer.alloc(16)]);
assert.equal(extractSolanaBpfElf(paddedElf).sha256,elfEvidence.sha256);
const badPadding=Buffer.concat([elf,Buffer.from([1])]);
assert.equal(extractSolanaBpfElf(badPadding).reason,'elf_nonzero_trailing_loader_padding');
const legacyLoader='BPFLoader1111111111111111111111111111111111';
const legacy=verifyProgramAccountEvidence(snapshot(zeroKey,legacyLoader,true,elf));
assert.equal(legacy.ok,true);
assert.equal(legacy.binarySha256,elfEvidence.sha256);
assert.equal(legacy.binaryHashStatus,'computed_from_validated_elf64_bpf_payload');
console.log('Olympus loader evidence audit tests passed; binary hash is computed but source and registry approval remain unverified.');
