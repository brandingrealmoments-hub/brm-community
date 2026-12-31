/* Olympus Exchange · Jupiter v6 legacy route argument parser
 * Bounded Borsh structural parsing only. Schema pinned to
 * jup-ag/instruction-parser@e6f77951377847c579112e6a16d8c17c5c092485
 * src/idl/jupiter.ts. This is not a deployed-binary attestation.
 * DEX enum tags are decoded as declared IDL values, not verified CPI semantics.
 * No wallet effects, settlement, registry eligibility, or execution authorization.
 */
'use strict';

const PROGRAM_ID = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';
const IDL_SOURCE = 'jup-ag/instruction-parser/src/idl/jupiter.ts';
const IDL_COMMIT = 'e6f77951377847c579112e6a16d8c17c5c092485';
const ROUTE_DISCRIMINATOR = 'e517cb977ae3ad2a';
const ROUTE_INSTRUCTIONS = {
  e517cb977ae3ad2a: { name:'route', fields:['routePlan','inAmount','quotedOutAmount','slippageBps','platformFeeBps'] },
  '96564774a75d0e68': { name:'routeWithTokenLedger', fields:['routePlan','quotedOutAmount','slippageBps','platformFeeBps'] },
  d033ef977b2bed5c: { name:'exactOutRoute', fields:['routePlan','outAmount','quotedInAmount','slippageBps','platformFeeBps'] },
  c1209b3341d69c81: { name:'sharedAccountsRoute', fields:['id','routePlan','inAmount','quotedOutAmount','slippageBps','platformFeeBps'] },
  e6798f50779f6aaa: { name:'sharedAccountsRouteWithTokenLedger', fields:['id','routePlan','quotedOutAmount','slippageBps','platformFeeBps'] },
  b0d169a89a7d453e: { name:'sharedAccountsExactOutRoute', fields:['id','routePlan','outAmount','quotedInAmount','slippageBps','platformFeeBps'] }
};
const MAX_DATA_BYTES = 4096;
const MAX_ROUTE_STEPS = 64;
const MAX_REMAINING_SLICES = 32;

const SWAP_VARIANTS = [
  { name: 'Saber' }, { name: 'SaberAddDecimalsDeposit' },
  { name: 'SaberAddDecimalsWithdraw' }, { name: 'TokenSwap' },
  { name: 'Sencha' }, { name: 'Step' }, { name: 'Cropper' },
  { name: 'Raydium' }, { name: 'Crema', payload: ['bool'] },
  { name: 'Lifinity' }, { name: 'Mercurial' }, { name: 'Cykura' },
  { name: 'Serum', payload: ['side'] }, { name: 'MarinadeDeposit' },
  { name: 'MarinadeUnstake' }, { name: 'Aldrin', payload: ['side'] },
  { name: 'AldrinV2', payload: ['side'] }, { name: 'Whirlpool', payload: ['bool'] },
  { name: 'Invariant', payload: ['bool'] }, { name: 'Meteora' },
  { name: 'GooseFX' }, { name: 'DeltaFi', payload: ['bool'] },
  { name: 'Balansol' }, { name: 'MarcoPolo', payload: ['bool'] },
  { name: 'Dradex', payload: ['side'] }, { name: 'LifinityV2' },
  { name: 'RaydiumClmm' }, { name: 'Openbook', payload: ['side'] },
  { name: 'Phoenix', payload: ['side'] }, { name: 'Symmetry', payload: ['u64','u64'] },
  { name: 'TokenSwapV2' }, { name: 'HeliumTreasuryManagementRedeemV0' },
  { name: 'StakeDexStakeWrappedSol' }, { name: 'StakeDexSwapViaStake', payload: ['u32'] },
  { name: 'GooseFXV2' }, { name: 'Perps' }, { name: 'PerpsAddLiquidity' },
  { name: 'PerpsRemoveLiquidity' }, { name: 'MeteoraDlmm' },
  { name: 'OpenBookV2', payload: ['side'] }, { name: 'RaydiumClmmV2' },
  { name: 'StakeDexPrefundWithdrawStakeAndDepositStake', payload: ['u32'] },
  { name: 'Clone', payload: ['u8','bool','bool'] },
  { name: 'SanctumS', payload: ['u8','u8','u32','u32'] },
  { name: 'SanctumSAddLiquidity', payload: ['u8','u32'] },
  { name: 'SanctumSRemoveLiquidity', payload: ['u8','u32'] },
  { name: 'RaydiumCP' },
  { name: 'WhirlpoolSwapV2', payload: ['bool','remainingAccountsInfo'] },
  { name: 'OneIntro' }, { name: 'PumpdotfunWrappedBuy' },
  { name: 'PumpdotfunWrappedSell' }, { name: 'PerpsV2' },
  { name: 'PerpsV2AddLiquidity' }, { name: 'PerpsV2RemoveLiquidity' },
  { name: 'MoonshotWrappedBuy' }, { name: 'MoonshotWrappedSell' },
  { name: 'StabbleStableSwap' }, { name: 'StabbleWeightedSwap' },
  { name: 'Obric', payload: ['bool'] }, { name: 'FoxBuyFromEstimatedCost' },
  { name: 'FoxClaimPartial', payload: ['bool'] },
  { name: 'SolFi', payload: ['bool'] }
];

function failure(reason) {
  return { ok:false, reason, structuralDecoded:false, semanticDecoded:false,
    independentlyReviewed:false, walletEffectsVerified:false,
    registryEligible:false, executionAuthorized:false };
}

function decodeJupiterV6RouteArguments(instruction) {
  if (!instruction || typeof instruction !== 'object' || Array.isArray(instruction)) return failure('malformed_instruction');
  if (instruction.programId !== PROGRAM_ID) return failure('not_jupiter_v6_program');
  if (typeof instruction.dataBase64 !== 'string' ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(instruction.dataBase64)) return failure('malformed_instruction_data');
  const data = Buffer.from(instruction.dataBase64,'base64');
  if (data.toString('base64') !== instruction.dataBase64 || data.length < 8 || data.length > MAX_DATA_BYTES) return failure('malformed_instruction_data');
  const discriminator=data.subarray(0,8).toString('hex');
  const instructionSchema=ROUTE_INSTRUCTIONS[discriminator];
  if (!instructionSchema) return failure('unsupported_jupiter_v6_instruction');

  let offset=8;
  function take(n) {
    if (!Number.isSafeInteger(n) || n<0 || offset+n>data.length) throw new Error('truncated_route_arguments');
    const b=data.subarray(offset,offset+n); offset+=n; return b;
  }
  const u8=()=>take(1)[0];
  const u16=()=>take(2).readUInt16LE(0);
  const u32=()=>take(4).readUInt32LE(0);
  const u64=()=>take(8).readBigUInt64LE(0);
  function readPayload(type) {
    if (type==='bool') { const v=u8(); if(v>1) throw new Error('invalid_route_swap_boolean_payload'); return v===1; }
    if (type==='side') { const v=u8(); if(v>1) throw new Error('invalid_route_swap_side_payload'); return v===0?'Bid':'Ask'; }
    if (type==='u8') return u8();
    if (type==='u32') return u32();
    if (type==='u64') return u64();
    if (type==='remainingAccountsInfo') {
      const option=u8();
      if(option===0) return null;
      if(option!==1) throw new Error('invalid_remaining_accounts_option');
      const count=u32();
      if(count>MAX_REMAINING_SLICES) throw new Error('remaining_accounts_slice_count_out_of_bounds');
      const slices=[];
      for(let i=0;i<count;i++) {
        const accountsType=u8();
        if(accountsType>1) throw new Error('unsupported_remaining_accounts_type');
        slices.push({accountsType:accountsType===0?'TransferHookA':'TransferHookB',length:u8()});
      }
      return {slices};
    }
    throw new Error('unsupported_route_payload_type');
  }

  try {
    const decoded={};
    if(instructionSchema.name.startsWith('sharedAccounts')) decoded.id=u8();
    const count=u32();
    if(count===0 || count>MAX_ROUTE_STEPS) return failure('route_step_count_out_of_bounds');
    const routePlan=[];
    for(let i=0;i<count;i++) {
      const variantIndex=u8(), variant=SWAP_VARIANTS[variantIndex];
      if(!variant) return failure('unsupported_route_swap_enum_variant');
      const values=(variant.payload||[]).map(readPayload);
      const percent=u8(), inputIndex=u8(), outputIndex=u8();
      if(percent>100) return failure('route_step_percent_out_of_bounds');
      const swapPayload=values.length===0?null:(values.length===1?values[0]:values);
      routePlan.push({swapVariant:variant.name,swapPayload,percent,inputIndex,outputIndex});
    }
    decoded.routePlan=routePlan;
    for(const field of instructionSchema.fields) {
      if(field==='routePlan') continue;
      if(field==='inAmount'||field==='quotedOutAmount'||field==='outAmount'||field==='quotedInAmount') decoded[field]=u64();
      else if(field==='slippageBps') decoded[field]=u16();
      else if(field==='platformFeeBps') decoded[field]=u8();
    }
    if(offset!==data.length) return failure('trailing_route_argument_bytes');
    if(decoded.slippageBps>10000) return failure('route_slippage_bps_out_of_bounds');
    for(const field of ['inAmount','quotedOutAmount','outAmount','quotedInAmount']) {
      if(decoded[field]!==undefined && decoded[field]===0n) return failure('route_amount_must_be_positive');
    }
    return {
      ok:true, structuralDecoded:true, instruction:'route', programId:PROGRAM_ID,
      discriminatorHex:discriminator, idlSource:IDL_SOURCE, idlCommit:IDL_COMMIT,
      instruction:instructionSchema.name,...decoded,
      semanticDecoded:false, independentlyReviewed:false, walletEffectsVerified:false,
      registryEligible:false, executionAuthorized:false,
      unresolvedFields:['deployed_program_binary_hash_and_upgrade_state',
        'nested_amm_cpi_semantics_and_account_roles','source_and_destination_mint_ownership',
        'realized_wallet_input_output_and_fee_deltas','independent_security_review']
    };
  } catch(error) {
    const reason=error && error.message;
    const allowed=['truncated_route_arguments','invalid_route_swap_boolean_payload',
      'invalid_route_swap_side_payload','invalid_remaining_accounts_option',
      'remaining_accounts_slice_count_out_of_bounds','unsupported_remaining_accounts_type'];
    return failure(allowed.includes(reason)?reason:'malformed_route_arguments');
  }
}

module.exports={PROGRAM_ID,IDL_SOURCE,IDL_COMMIT,ROUTE_DISCRIMINATOR,ROUTE_INSTRUCTIONS,SWAP_VARIANTS,decodeJupiterV6RouteArguments};
