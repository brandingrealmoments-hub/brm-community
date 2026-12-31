/* Olympus Exchange · known-program instruction audit decoder
 * Strict partial semantics for native SOL and legacy SPL Token transfers only.
 * All unsupported token operations, Token-2022, and swap/aggregator programs
 * fail closed. Decoding is not policy approval and never authorizes signing.
 */
'use strict';
const { SystemProgram, PublicKey } = require('@solana/web3.js');
const { auditSplTokenTransferAccounts, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } = require('./olympus-spl-token-transfer-account-audit');
const SYSTEM_PROGRAM_ID = SystemProgram.programId.toBase58();
const ASSOCIATED_TOKEN_PROGRAM_ID = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
function fail(reason, details={}) { return { ok:false, reason, ...details }; }
function decodeKnownProgramInstruction(instruction) {
  if (!instruction || typeof instruction.programId !== 'string' ||
      typeof instruction.dataBase64 !== 'string' || !Array.isArray(instruction.accounts)) return fail('malformed_instruction');
  let programId;
  try { programId = new PublicKey(instruction.programId).toBase58(); } catch { return fail('invalid_program_id'); }
  if (instruction.accounts.some(a => !a || typeof a.address !== 'string' ||
      typeof a.isSigner !== 'boolean' || typeof a.isWritable !== 'boolean')) return fail('malformed_instruction_accounts');
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(instruction.dataBase64)) return fail('invalid_instruction_data');
  const data=Buffer.from(instruction.dataBase64,'base64');
  if (data.toString('base64')!==instruction.dataBase64) return fail('invalid_instruction_data');

  if (programId === SYSTEM_PROGRAM_ID) {
    if (data.length < 4) return fail('truncated_system_instruction');
    const variant=data.readUInt32LE(0);
    if (variant !== 2) {
      const kind=({0:'createAccount',1:'assign',3:'createAccountWithSeed',4:'advanceNonce',5:'withdrawNonce',6:'initializeNonce',7:'authorizeNonce',8:'allocate',9:'allocateWithSeed',10:'assignWithSeed',11:'transferWithSeed',12:'upgradeNonce'})[variant]||'unknown';
      if ([0,3,8,9].includes(variant)) return fail('system_account_lifecycle_effect_not_reconciled',{kind,lifecycleEffectSupported:false,rentEffectSupported:false,executionAuthorized:false});
      return fail('system_instruction_not_supported_by_swap_audit',{kind});
    }
    if (data.length!==12 || instruction.accounts.length!==2) return fail('malformed_system_transfer');
    const [source,destination]=instruction.accounts;
    for (const account of [source,destination]) {
      try { if (new PublicKey(account.address).toBase58()!==account.address) return fail('invalid_system_transfer_account'); }
      catch { return fail('invalid_system_transfer_account'); }
    }
    if (!source.isSigner) return fail('system_transfer_source_must_sign');
    if (!source.isWritable || !destination.isWritable) return fail('system_transfer_accounts_must_be_writable');
    const amount=data.readBigUInt64LE(4);
    if (amount===0n) return fail('zero_amount_system_transfer');
    return {ok:true,program:'system',kind:'systemTransfer',amountLamports:amount.toString(),
      accounts:[{...source,role:'source'},{...destination,role:'destination'}],
      policyAllowed:false,signingAuthorized:false,submissionAuthorized:false,
      warning:'Transfer decoded exactly but remains disallowed by the current Olympus audit policy.'};
  }
  if (programId===TOKEN_2022_PROGRAM_ID) return fail('token_2022_extension_semantics_not_supported');
  if (programId===ASSOCIATED_TOKEN_PROGRAM_ID) return fail('associated_token_account_lifecycle_not_reconciled',{lifecycleEffectSupported:false,rentEffectSupported:false,executionAuthorized:false});
  if (programId==='JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4') {
    return fail('jupiter_v6_semantics_not_reviewed',{recognizedProgram:'jupiter_v6',semanticDecoded:false,
      walletEffectsVerified:false,registryEligible:false,executionAuthorized:false,
      reasonDetail:'Route recognition and Anchor event parsing are not reviewed semantic decoding; nested AMM effects, token roles, realized amounts, fees, and deployed program attestation remain unresolved.'});
  }
  if (programId===TOKEN_PROGRAM_ID) {
    if (data.length>=1 && data[0]===9) return fail('token_account_close_lifecycle_not_reconciled',{lifecycleEffectSupported:false,rentRefundSupported:false,executionAuthorized:false});
    const decoded=auditSplTokenTransferAccounts(instruction);
    if (!decoded.ok) return decoded;
    return {...decoded,policyAllowed:false,warning:'Legacy SPL transfer decoded exactly; token-account state, CPI context, and swap intent are not verified. Transfers remain disallowed by current audit policy.'};
  }
  return fail('program_semantics_not_registered');
}
module.exports={decodeKnownProgramInstruction,SYSTEM_PROGRAM_ID,TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID};
