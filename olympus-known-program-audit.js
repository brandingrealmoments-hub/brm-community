/* Olympus Exchange · known-program instruction audit decoder
 * Strictly partial semantic decoding for high-risk native/token instructions.
 * Only classic SPL Token TransferChecked is semantically decoded here.
 * Token-2022, approvals, authority changes, mint/burn/close/freeze and all
 * unrecognized variants remain undecoded and fail closed.
 * Audit-only: never authorizes signing or submission.
 */
'use strict';
const { SystemProgram, PublicKey } = require('@solana/web3.js');
const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const SYSTEM_PROGRAM_ID = SystemProgram.programId.toBase58();
function fail(reason, details={}) { return { ok: false, reason, ...details }; }
function u32le(data, offset=0) { return data.readUInt32LE(offset); }
function canonicalAddress(value) {
  if (typeof value !== 'string') return false;
  try { return new PublicKey(value).toBase58() === value; } catch { return false; }
}
function decodeKnownProgramInstruction(instruction) {
  if (!instruction || typeof instruction.programId !== 'string' ||
      typeof instruction.dataBase64 !== 'string' || !Array.isArray(instruction.accounts)) return fail('malformed_instruction');
  let programId;
  try { programId = new PublicKey(instruction.programId).toBase58(); } catch { return fail('invalid_program_id'); }
  let data;
  try {
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(instruction.dataBase64)) return fail('invalid_instruction_data');
    data = Buffer.from(instruction.dataBase64, 'base64');
    if (data.toString('base64') !== instruction.dataBase64) return fail('invalid_instruction_data');
  } catch { return fail('invalid_instruction_data'); }
  const accounts = instruction.accounts;
  if (accounts.some(a => !a || !canonicalAddress(a.address) || typeof a.isSigner !== 'boolean' || typeof a.isWritable !== 'boolean')) return fail('malformed_instruction_accounts');

  if (programId === SYSTEM_PROGRAM_ID) {
    if (data.length < 4) return fail('truncated_system_instruction');
    const variant = u32le(data);
    if (variant === 2) {
      if (data.length !== 12 || accounts.length !== 2) return fail('malformed_system_transfer');
      return { ok:true, program:'system', kind:'systemTransfer', amountLamports:data.readBigUInt64LE(4).toString(),
        accounts:accounts.map((a,i)=>({...a,role:i===0?'source':'destination'})),
        warning:'Native transfer decoded; transfers are forbidden by current Olympus audit policy.' };
    }
    const names = {0:'createAccount',1:'assign',3:'createAccountWithSeed',4:'advanceNonce',5:'withdrawNonce',6:'initializeNonce',7:'authorizeNonce',8:'allocate',9:'allocateWithSeed',10:'assignWithSeed',11:'transferWithSeed',12:'upgradeNonce'};
    return fail(names[variant]?'system_instruction_not_approved_for_swap':'unknown_system_instruction_variant',{kind:names[variant]||'unknown'});
  }

  if (programId === TOKEN_2022_PROGRAM_ID) {
    return fail('token_2022_extension_semantics_unverified');
  }
  if (programId === TOKEN_PROGRAM_ID) {
    if (data.length < 1) return fail('truncated_token_instruction');
    const tag = data[0];
    const names = {3:'transfer',4:'approve',5:'revoke',6:'setAuthority',7:'mintTo',8:'burn',9:'closeAccount',10:'freezeAccount',11:'thawAccount',12:'transferChecked',13:'approveChecked',14:'mintToChecked',15:'burnChecked'};
    const kind = names[tag];
    if (tag !== 12) {
      return fail(kind?'token_instruction_not_supported_for_swap_audit':'unknown_or_unhandled_token_instruction_variant',{kind:kind||'unknown'});
    }
    if (data.length !== 10) return fail('malformed_token_instruction_data',{kind});
    if (accounts.length !== 4) return fail('unsupported_token_multisig_or_account_layout',{kind});
    const [source,mint,destination,authority] = accounts;
    if (source.address === destination.address || source.address === mint.address ||
        destination.address === mint.address) return fail('aliased_transfer_accounts',{kind});
    if (!source.isWritable || !destination.isWritable || mint.isWritable ||
        !authority.isSigner || authority.isWritable) return fail('unsupported_transfer_account_privileges',{kind});
    const amount = data.readBigUInt64LE(1);
    if (amount === 0n) return fail('zero_amount_transfer_not_supported',{kind});
    return {
      ok:true, program:'spl-token', kind,
      amountBaseUnits:amount.toString(), decimals:data[9],
      accounts:[
        {...source,role:'sourceTokenAccount'},
        {...mint,role:'mint'},
        {...destination,role:'destinationTokenAccount'},
        {...authority,role:'sourceAuthority'}
      ],
      chainStateRequired:[
        'Verify source and destination are initialized token accounts for this exact mint.',
        'Verify source owner/delegate authority and available balance at a trusted RPC context.',
        'Verify mint decimals match the instruction and that no unsupported token behavior applies.'
      ],
      warning:'Instruction layout only. Chain-state ownership, balance, mint and transaction-wide wallet effects remain unverified; this result never authorizes signing or submission.'
    };
  }
  return fail('program_semantics_not_registered');
}
module.exports = { decodeKnownProgramInstruction, SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID };
