/* Olympus Exchange · audit-only SPL token transfer account-role validator.
 * Only classic SPL Token TransferChecked with the exact four-account,
 * single-signer layout is recognized. Plain Transfer, multisig, Token-2022,
 * aliases, and unsupported variants fail closed. Never authorizes signing.
 */
'use strict';

const { PublicKey } = require('@solana/web3.js');
const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

function fail(reason) { return { ok: false, reason, mode: 'audit_only_transferchecked_roles' }; }
function canonicalAddress(value) {
  if (typeof value !== 'string') return false;
  try { return new PublicKey(value).toBase58() === value; } catch { return false; }
}

function auditSplTokenTransferAccounts(instruction) {
  if (!instruction || typeof instruction.programId !== 'string' ||
      typeof instruction.dataBase64 !== 'string' || !Array.isArray(instruction.accounts)) {
    return fail('malformed_instruction');
  }
  if (instruction.programId === TOKEN_2022_PROGRAM_ID) {
    return fail('token_2022_extension_semantics_not_supported');
  }
  if (instruction.programId !== TOKEN_PROGRAM_ID) return fail('unsupported_token_program');
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(instruction.dataBase64)) {
    return fail('invalid_instruction_data');
  }
  const data = Buffer.from(instruction.dataBase64, 'base64');
  if (data.toString('base64') !== instruction.dataBase64) return fail('invalid_instruction_data');
  if (data.length < 1) return fail('malformed_transfer_instruction_data');
  if (data[0] === 3) return fail('plain_transfer_not_supported_for_swap_audit');
  if (data[0] !== 12) return fail('unsupported_token_instruction_variant');
  if (data.length !== 10) return fail('malformed_transfer_instruction_data');
  if (instruction.accounts.length !== 4) return fail('unsupported_account_count_or_multisig');

  const [source, mint, destination, authority] = instruction.accounts;
  const accounts = [source, mint, destination, authority];
  if (accounts.some(a => !a || !canonicalAddress(a.address) ||
      typeof a.isSigner !== 'boolean' || typeof a.isWritable !== 'boolean')) {
    return fail('malformed_instruction_accounts');
  }
  if (new Set(accounts.map(a => a.address)).size !== 4) return fail('aliased_transfer_accounts');
  if (!source.isWritable || !destination.isWritable || mint.isWritable || authority.isWritable) {
    return fail('unsupported_transfer_account_privileges');
  }
  if (source.isSigner || mint.isSigner || destination.isSigner || !authority.isSigner) {
    return fail('unsupported_transfer_signer_layout');
  }
  const amount = data.readBigUInt64LE(1);
  if (amount === 0n) return fail('zero_amount_transfer');
  return {
    ok: true,
    mode: 'audit_only_transferchecked_roles',
    program: 'spl-token',
    kind: 'transferChecked',
    amountBaseUnits: amount.toString(),
    decimals: data[9],
    accounts: [
      {...source, role:'sourceTokenAccount'},
      {...mint, role:'mint'},
      {...destination, role:'destinationTokenAccount'},
      {...authority, role:'sourceAuthority'}
    ],
    semanticLimit: 'Instruction roles only; mint/account state, CPI signer seeds, and transaction-wide wallet effects are not verified',
    signingAuthorized: false,
    submissionAuthorized: false
  };
}

module.exports = { auditSplTokenTransferAccounts, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID };
