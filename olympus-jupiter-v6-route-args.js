/* Olympus Exchange · Jupiter v6 legacy route argument parser
 * Structural Borsh parsing only. The schema is pinned to jup-ag/instruction-parser
 * IDL (main snapshot inspected 2026-12-30); it is not a deployed-binary attestation.
 * DEX enum names are labels, not verified CPI semantics. No wallet effects,
 * fee settlement, registry eligibility, or execution authorization are granted.
 */
'use strict';

const PROGRAM_ID = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
const IDL_SOURCE = 'jup-ag/instruction-parser/src/idl/jupiter.ts';
const IDL_REVIEWED_ON = '2026-12-30';
const ROUTE_DISCRIMINATOR = 'e517cb977ae3ad2a';
const MAX_DATA_BYTES = 4096;
const MAX_ROUTE_STEPS = 64;

const SWAP_VARIANTS = [
  { name: 'Saber' },
  { name: 'SaberAddDecimalsDeposit' },
  { name: 'SaberAddDecimalsWithdraw' },
  { name: 'TokenSwap' },
  { name: 'Sencha' },
  { name: 'Step' },
  { name: 'Cropper' },
  { name: 'Raydium' },
  { name: 'Crema', payload: 'bool' },
  { name: 'Lifinity' },
  { name: 'Mercurial' },
  { name: 'Cykura' },
  { name: 'Serum', payload: 'side' },
  { name: 'MarinadeDeposit' },
  { name: 'MarinadeUnstake' },
  { name: 'Aldrin', payload: 'side' },
  { name: 'AldrinV2', payload: 'side' },
  { name: 'Whirlpool', payload: 'bool' },
  { name: 'Invariant', payload: 'bool' },
  { name: 'Meteora' },
  { name: 'GooseFX' },
  { name: 'DeltaFi', payload: 'bool' },
  { name: 'Balansol' },
  { name: 'MarcoPolo', payload: 'bool' },
  { name: 'Dradex', payload: 'side' },
  { name: 'LifinityV2' }
];

function failure(reason) {
  return {
    ok: false, reason, structuralDecoded: false, semanticDecoded: false,
    independentlyReviewed: false, walletEffectsVerified: false,
    registryEligible: false, executionAuthorized: false
  };
}

function decodeJupiterV6RouteArguments(instruction) {
  if (!instruction || typeof instruction !== 'object' || Array.isArray(instruction)) {
    return failure('malformed_instruction');
  }
  if (instruction.programId !== PROGRAM_ID) return failure('not_jupiter_v6_program');
  if (typeof instruction.dataBase64 !== 'string' ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(instruction.dataBase64)) {
    return failure('malformed_instruction_data');
  }
  const data = Buffer.from(instruction.dataBase64, 'base64');
  if (data.toString('base64') !== instruction.dataBase64 ||
      data.length < 8 || data.length > MAX_DATA_BYTES) return failure('malformed_instruction_data');
  if (data.subarray(0, 8).toString('hex') !== ROUTE_DISCRIMINATOR) {
    return failure('unsupported_jupiter_v6_instruction');
  }

  let offset = 8;
  function take(length) {
    if (!Number.isSafeInteger(length) || length < 0 || offset + length > data.length) {
      throw new Error('truncated_route_arguments');
    }
    const value = data.subarray(offset, offset + length);
    offset += length;
    return value;
  }
  function u8() { return take(1)[0]; }
  function u16() { return take(2).readUInt16LE(0); }
  function u32() { return take(4).readUInt32LE(0); }
  function u64() { return take(8).readBigUInt64LE(0); }

  try {
    const count = u32();
    if (count === 0 || count > MAX_ROUTE_STEPS) return failure('route_step_count_out_of_bounds');
    const routePlan = [];
    for (let i = 0; i < count; i += 1) {
      const variantIndex = u8();
      const variant = SWAP_VARIANTS[variantIndex];
      if (!variant) return failure('unsupported_route_swap_enum_variant');
      let payload = null;
      if (variant.payload === 'bool') {
        const value = u8();
        if (value > 1) return failure('invalid_route_swap_boolean_payload');
        payload = value === 1;
      } else if (variant.payload === 'side') {
        const value = u8();
        if (value > 1) return failure('invalid_route_swap_side_payload');
        payload = value === 0 ? 'Bid' : 'Ask';
      }
      const percent = u8();
      const inputIndex = u8();
      const outputIndex = u8();
      if (percent > 100) return failure('route_step_percent_out_of_bounds');
      routePlan.push({ swapVariant: variant.name, swapPayload: payload, percent, inputIndex, outputIndex });
    }
    const inAmount = u64();
    const quotedOutAmount = u64();
    const slippageBps = u16();
    const platformFeeBps = u8();
    if (offset !== data.length) return failure('trailing_route_argument_bytes');
    return {
      ok: true,
      structuralDecoded: true,
      instruction: 'route',
      programId: PROGRAM_ID,
      discriminatorHex: ROUTE_DISCRIMINATOR,
      idlSource: IDL_SOURCE,
      idlReviewedOn: IDL_REVIEWED_ON,
      routePlan,
      inAmount,
      quotedOutAmount,
      slippageBps,
      platformFeeBps,
      semanticDecoded: false,
      independentlyReviewed: false,
      walletEffectsVerified: false,
      registryEligible: false,
      executionAuthorized: false,
      unresolvedFields: [
        'deployed_program_binary_hash_and_upgrade_state',
        'nested_amm_cpi_semantics_and_account_roles',
        'source_and_destination_mint_ownership',
        'realized_wallet_input_output_and_fee_deltas',
        'independent_security_review'
      ]
    };
  } catch (error) {
    return failure(error && error.message === 'truncated_route_arguments'
      ? 'truncated_route_arguments' : 'malformed_route_arguments');
  }
}

module.exports = {
  PROGRAM_ID, IDL_SOURCE, IDL_REVIEWED_ON, ROUTE_DISCRIMINATOR,
  SWAP_VARIANTS, decodeJupiterV6RouteArguments
};
