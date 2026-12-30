/* Olympus Exchange · Jupiter v6 route candidate recognizer
 * This is deliberately NOT a semantic swap decoder. The discriminator and
 * program address are pinned to a dated third-party IDL snapshot for offline
 * recognition only. No deployed binary hash, upgrade-state attestation, or
 * independent review is available, so this module cannot enter the approved
 * program registry and cannot authorize wallet-effect reconciliation.
 */
'use strict';

const JUPITER_V6_PROGRAM_ID = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
const JUPITER_V6_IDL_SNAPSHOT = 'solana-idls@1.2.1 / snapshot 2026-11-17';
const ROUTE_DISCRIMINATOR_HEX = 'e517cb977ae3ad2a';

function fail(reason) {
  return {
    ok: false,
    reason,
    recognized: false,
    semanticDecoded: false,
    independentlyReviewed: false,
    walletEffectsVerified: false,
    executionAuthorized: false
  };
}

function recognizeJupiterV6Route(instruction) {
  if (!instruction || typeof instruction !== 'object' || Array.isArray(instruction)) {
    return fail('malformed_instruction');
  }
  if (instruction.programId !== JUPITER_V6_PROGRAM_ID) {
    return fail('not_jupiter_v6_program');
  }
  if (typeof instruction.dataBase64 !== 'string' ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(instruction.dataBase64)) {
    return fail('malformed_instruction_data');
  }
  const data = Buffer.from(instruction.dataBase64, 'base64');
  if (data.toString('base64') !== instruction.dataBase64 || data.length < 8 || data.length > 4096) {
    return fail('malformed_instruction_data');
  }
  if (data.subarray(0, 8).toString('hex') !== ROUTE_DISCRIMINATOR_HEX) {
    return fail('unsupported_jupiter_v6_instruction');
  }
  if (!Array.isArray(instruction.accounts) || instruction.accounts.length < 9 ||
      instruction.accounts.length > 256 ||
      instruction.accounts.some(account => !account || typeof account.address !== 'string' ||
        typeof account.isSigner !== 'boolean' || typeof account.isWritable !== 'boolean')) {
    return fail('jupiter_v6_route_account_list_malformed');
  }
  return {
    ok: true,
    recognized: true,
    instruction: 'route',
    programId: JUPITER_V6_PROGRAM_ID,
    idlSnapshot: JUPITER_V6_IDL_SNAPSHOT,
    discriminatorHex: ROUTE_DISCRIMINATOR_HEX,
    accountCount: instruction.accounts.length,
    semanticDecoded: false,
    independentlyReviewed: false,
    walletEffectsVerified: false,
    registryEligible: false,
    executionAuthorized: false,
    reason: 'candidate_recognized_but_semantics_unapproved',
    unresolvedFields: [
      'route_plan_and_nested_amm_cpi_semantics',
      'input_and_output_mint_ownership',
      'realized_input_and_output_amounts',
      'platform_fee_destination_and_amount',
      'deployed_program_binary_hash_and_upgrade_state',
      'independent_security_review'
    ]
  };
}

module.exports = {
  JUPITER_V6_PROGRAM_ID,
  JUPITER_V6_IDL_SNAPSHOT,
  ROUTE_DISCRIMINATOR_HEX,
  recognizeJupiterV6Route
};
