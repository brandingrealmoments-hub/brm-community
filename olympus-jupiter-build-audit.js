/* Olympus Exchange · Jupiter Swap API V2 Build envelope audit
 * Structural, offline, audit-only. Every instruction is routed through the
 * versioned program/decoder registry. The default registry is empty, so no
 * program receives semantic approval by default. No signing or submission.
 */
'use strict';
const { PublicKey } = require('@solana/web3.js');
const { decodeRegisteredInstruction } = require('./olympus-versioned-instruction-decoder');

function fail(reason, details={}) {
  return { ok:false, mode:'jupiter_build_audit_only', executionAuthorized:false, reason, ...details };
}
function validAddress(value) {
  if (typeof value !== 'string') return false;
  try { return new PublicKey(value).toBase58() === value; } catch { return false; }
}
function normalizeInstruction(raw, group, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
      !validAddress(raw.programId) || typeof raw.data !== 'string' ||
      !Array.isArray(raw.accounts) || raw.accounts.length > 256) return null;
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(raw.data)) return null;
  const bytes=Buffer.from(raw.data,'base64');
  if (bytes.toString('base64')!==raw.data || bytes.length>4096) return null;
  const accounts=[];
  for (const a of raw.accounts) {
    if (!a || !validAddress(a.pubkey) || typeof a.isSigner!=='boolean' || typeof a.isWritable!=='boolean') return null;
    accounts.push({address:a.pubkey,isSigner:a.isSigner,isWritable:a.isWritable});
  }
  return {group,index,programId:raw.programId,dataBase64:raw.data,accounts};
}
function auditJupiterBuildResponse(build, options={}) {
  if (!build || typeof build!=='object' || Array.isArray(build)) return fail('build_response_missing');
  const version=build.transactionVersion;
  if (version!=='0' && version!=='1') return fail('unsupported_or_missing_transaction_version');
  if (!build.swapInstruction || !Array.isArray(build.setupInstructions) ||
      !Array.isArray(build.computeBudgetInstructions) || !Array.isArray(build.otherInstructions) ||
      !(build.cleanupInstruction===null || (build.cleanupInstruction && typeof build.cleanupInstruction==='object')) ||
      !(build.tipInstruction===undefined || build.tipInstruction===null || typeof build.tipInstruction==='object')) {
    return fail('build_instruction_groups_incomplete');
  }
  if (!build.addressesByLookupTableAddress || typeof build.addressesByLookupTableAddress!=='object' ||
      Array.isArray(build.addressesByLookupTableAddress)) return fail('lookup_table_map_missing');
  for (const [key,addresses] of Object.entries(build.addressesByLookupTableAddress)) {
    if (!validAddress(key) || !Array.isArray(addresses) || addresses.some(a=>!validAddress(a))) {
      return fail('lookup_table_map_malformed');
    }
  }
  let computeUnitPrice=null;
  if (version==='0') {
    if (typeof build.computeUnitPrice!=='undefined') return fail('v0_compute_unit_price_shape_unexpected');
  } else {
    if (build.computeBudgetInstructions.length!==0) return fail('v1_compute_budget_instructions_must_be_empty');
    if (Object.keys(build.addressesByLookupTableAddress).length!==0) return fail('v1_lookup_table_map_must_be_empty');
    if (typeof build.computeUnitPrice!=='string' || !/^\d{1,20}$/.test(build.computeUnitPrice)) {
      return fail('v1_compute_unit_price_malformed');
    }
    computeUnitPrice=build.computeUnitPrice;
  }
  if (!build.blockhashWithMetadata || !Array.isArray(build.blockhashWithMetadata.blockhash) ||
      build.blockhashWithMetadata.blockhash.length!==32 ||
      build.blockhashWithMetadata.blockhash.some(n=>!Number.isInteger(n)||n<0||n>255) ||
      !Number.isSafeInteger(build.blockhashWithMetadata.lastValidBlockHeight) ||
      build.blockhashWithMetadata.lastValidBlockHeight<=0) return fail('blockhash_metadata_malformed');

  const groups=[
    ['computeBudgetInstructions',build.computeBudgetInstructions],
    ['setupInstructions',build.setupInstructions],
    ['swapInstruction',[build.swapInstruction]],
    ['cleanupInstruction',build.cleanupInstruction?[build.cleanupInstruction]:[]],
    ['otherInstructions',build.otherInstructions],
    ['tipInstruction',build.tipInstruction?[build.tipInstruction]:[]]
  ];
  const normalized=[];
  for (const [name,items] of groups) {
    if (!Array.isArray(items)) return fail('instruction_group_malformed',{group:name});
    for (let i=0;i<items.length;i++) {
      const item=normalizeInstruction(items[i],name,i);
      if (!item) return fail('instruction_payload_malformed',{group:name,index:i});
      normalized.push(item);
    }
  }
  if (!normalized.length) return fail('no_instructions');
  const decoderOptions={cluster:options.cluster,messageVersion:version==='0'?'0':'legacy',registry:options.registry};
  const audited=normalized.map(ix=>{
    const decoded=decodeRegisteredInstruction(ix,decoderOptions);
    return {group:ix.group,index:ix.index,programId:ix.programId,
      decoded:decoded.ok,kind:decoded.kind||null,reason:decoded.reason||null,
      decoderId:decoded.decoderId||null,decoderVersion:decoded.decoderVersion||null,
      amountBaseUnits:decoded.amountBaseUnits||decoded.amountLamports||null};
  });
  const unknown=audited.filter(x=>!x.decoded);
  return {
    structureValid:true,
    allTopLevelInstructionsDecoded:unknown.length===0,
    mode:'jupiter_build_audit_only',
    executionAuthorized:false,
    transactionVersion:version,
    computeUnitPrice,
    instructionCount:normalized.length,
    instructionAudit:audited,
    unresolvedInstructionCount:unknown.length,
    unresolvedInstructions:unknown.map(x=>({group:x.group,index:x.index,programId:x.programId,reason:x.reason})),
    lookupTableAddresses:Object.keys(build.addressesByLookupTableAddress).sort(),
    blockhashLastValidBlockHeight:build.blockhashWithMetadata.lastValidBlockHeight,
    registryEntryCount:Array.isArray(options.registry?.entries)?options.registry.entries.length:0,
    completeSemanticCoverage:false,
    innerCpiEffectsVerified:false,
    tokenAccountMintOwnershipVerified:false,
    totalWalletEffectsReconciled:false,
    warning:'Registry-gated partial classification only. An empty registry blocks every program by default. The built-in decoders cover native SOL and legacy SPL transfers, not Jupiter/DEX swaps, CPI effects, Token-2022 extensions, trusted chain state, or full wallet effects. Never sign or submit from this report.'
  };
}
module.exports={auditJupiterBuildResponse};
