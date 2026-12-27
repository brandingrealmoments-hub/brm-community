/* Olympus Exchange · known-program instruction audit decoder
 * Strictly partial semantic decoding for high-risk native/token instructions.
 * Unknown variants and all swap/aggregator programs remain undecoded and fail closed.
 * Audit-only: never authorizes signing or submission.
 */
'use strict';
const { SystemProgram, PublicKey } = require('@solana/web3.js');
const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const SYSTEM_PROGRAM_ID = SystemProgram.programId.toBase58();
function fail(reason) { return { ok: false, reason }; }
function u32le(data, offset=0) { return data.readUInt32LE(offset); }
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
  if (accounts.some(a => !a || typeof a.address !== 'string' || typeof a.isSigner !== 'boolean' || typeof a.isWritable !== 'boolean')) return fail('malformed_instruction_accounts');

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
    return { ok:false, reason:names[variant]?'system_instruction_not_approved_for_swap':'unknown_system_instruction_variant', kind:names[variant]||'unknown' };
  }
  if (programId === TOKEN_PROGRAM_ID || programId === TOKEN_2022_PROGRAM_ID) {
    if (data.length < 1) return fail('truncated_token_instruction');
    const tag = data[0];
    const names = {3:'transfer',4:'approve',5:'revoke',6:'setAuthority',7:'mintTo',8:'burn',9:'closeAccount',10:'freezeAccount',11:'thawAccount',12:'transferChecked',13:'approveChecked',14:'mintToChecked',15:'burnChecked'};
    const kind = names[tag];
    if (!kind) return fail('unknown_or_unhandled_token_instruction_variant');
    const lengths = {3:9,4:9,5:1,6:2,7:9,8:9,9:1,10:1,11:1,12:10,13:10,14:10,15:10};
    if (data.length !== lengths[tag]) return fail('malformed_token_instruction_data');
    if (accounts.length < 2) return fail('malformed_token_instruction_accounts');
    const amount = [3,4,7,8].includes(tag)?data.readBigUInt64LE(1).toString():[12,13,14,15].includes(tag)?data.readBigUInt64LE(1).toString():null;
    return { ok:true, program:programId===TOKEN_PROGRAM_ID?'spl-token':'token-2022', kind,
      amountBaseUnits:amount, decimals:[12,13,14,15].includes(tag)?data[9]:null,
      accounts:accounts.map((a,i)=>({...a,role:i===0?'primary':'related'})),
      warning:'Token instruction decoded by variant only; account/mint semantics require full program-specific validation.' };
  }
  return { ok:false, reason:'program_semantics_not_registered' };
}
module.exports = { decodeKnownProgramInstruction, SYSTEM_PROGRAM_ID, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID };
