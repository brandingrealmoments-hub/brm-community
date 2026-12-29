/* Olympus Exchange · audit-only SPL token transfer account-role validator.
 * Validates exact single-authority Transfer / TransferChecked account layouts.
 * Multisig, Token-2022 extension hooks, mint/account state, and swap semantics
 * remain unsupported. This module never authorizes signing or submission.
 */
'use strict';

const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKXFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

function fail(reason) { return { ok: false, reason, mode: 'audit_only_transfer_account_roles' }; }

function auditSplTokenTransferAccounts(instruction) {
  if (!instruction || typeof instruction.programId !== 'string' ||
      typeof instruction.dataBase64 !== 'string' || !Array.isArray(instruction.accounts)) {
    return fail('malformed_instruction');
  }
  if (![TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].includes(instruction.programId)) {
    return fail('unsupported_token_program');
  }
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(instruction.dataBase64)) {
    return fail('invalid_instruction_data');
  }
  const data = Buffer.from(instruction.dataBase64, 'base64');
  if (data.toString('base64') !== instruction.dataBase64) return fail('invalid_instruction_data');
  const tag = data[0];
  const checked = tag === 12;
  if (tag !== 3 && !checked) return fail('unsupported_token_instruction_variant');
  if (data.length !== (checked ? 10 : 9)) return fail('malformed_transfer_instruction_data');
  if (instruction.accounts.length !== (checked ? 4 : 3)) return fail('unsupported_account_count_or_multisig');
  const [source, mintOrDestination, destinationOrAuthority, authority] = instruction.accounts;
  const roles = checked
    ? [source, mintOrDestination, destinationOrAuthority, authority]
    : [source, mintOrDestination, destinationOrAuthority];
  if (roles.some(a => !a || typeof a.address !== 'string' ||
      !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a.address) ||
      typeof a.isSigner !== 'boolean' || typeof a.isWritable !== 'boolean')) {
    return fail('malformed_instruction_accounts');
  }
  const src = source;
  const dst = checked ? destinationOrAuthority : mintOrDestination;
  const auth = checked ? authority : destinationOrAuthority;
  if (!src.isWritable || !dst.isWritable) return fail('transfer_source_and_destination_must_be_writable');
  if (!auth.isSigner) return fail('single_authority_must_sign');
  if (checked && mintOrDestination.isWritable) return fail('checked_transfer_mint_must_not_be_writable');
  const amount = data.readBigUInt64LE(1);
  if (amount === 0n) return fail('zero_amount_transfer');
  return {
    ok: true,
    mode: 'audit_only_transfer_account_roles',
    program: instruction.programId === TOKEN_PROGRAM_ID ? 'spl-token' : 'token-2022',
    kind: checked ? 'transferChecked' : 'transfer',
    amountBaseUnits: amount.toString(),
    decimals: checked ? data[9] : null,
    accounts: checked
      ? [{...src, role:'source'},{...mintOrDestination,role:'mint'},{...dst,role:'destination'},{...auth,role:'authority'}]
      : [{...src,role:'source'},{...dst,role:'destination'},{...auth,role:'authority'}],
    semanticLimit: instruction.programId === TOKEN_2022_PROGRAM_ID
      ? 'Token-2022 transfer hooks and extensions are not decoded'
      : 'Mint identity, token-account state, and swap intent are not verified',
    signingAuthorized: false,
    submissionAuthorized: false
  };
}

module.exports = { auditSplTokenTransferAccounts, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID };
