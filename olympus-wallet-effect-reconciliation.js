/* Olympus Exchange · wallet effect reconciliation
 * Pure audit helper. Compares complete transaction pre/post snapshots with
 * expected effects emitted by independently reviewed instruction decoders.
 * It does not decode CPI itself and never authorizes signing or submission.
 */
'use strict';
function fail(reason) { return { ok:false, reason, mode:'wallet_effect_reconciliation_audit' }; }
function asBigInt(value) {
  if (typeof value !== 'string' || !/^-?(?:0|[1-9][0-9]*)$/.test(value)) return null;
  try { return BigInt(value); } catch { return null; }
}
function normalizeBalances(rows, kind) {
  if (!Array.isArray(rows)) return null;
  const map = new Map();
  for (const row of rows) {
    if (!row || !Number.isSafeInteger(row.accountIndex) || row.accountIndex < 0) return null;
    const key = kind === 'lamport' ? String(row.accountIndex) :
      (typeof row.mint === 'string' && row.mint && typeof row.owner === 'string' && row.owner
        ? row.accountIndex + ':' + row.mint + ':' + row.owner : null);
    const amount = asBigInt(kind === 'lamport' ? row.lamports : row.amount);
    if (!key || amount === null || map.has(key)) return null;
    map.set(key, amount);
  }
  return map;
}
function aggregateExpected(effects, maxAccountIndex) {
  if (!Array.isArray(effects)) return null;
  const map = new Map();
  for (const effect of effects) {
    if (!effect || !['lamport','token'].includes(effect.assetType) ||
        !Number.isSafeInteger(effect.accountIndex) || effect.accountIndex < 0 ||
        effect.accountIndex > maxAccountIndex) return null;
    const delta = asBigInt(effect.delta);
    if (delta === null) return null;
    let key;
    if (effect.assetType === 'lamport') key = 'lamport:' + effect.accountIndex;
    else {
      if (typeof effect.mint !== 'string' || !effect.mint ||
          typeof effect.owner !== 'string' || !effect.owner) return null;
      key = 'token:' + effect.accountIndex + ':' + effect.mint + ':' + effect.owner;
    }
    map.set(key, (map.get(key) || 0n) + delta);
  }
  return map;
}
function reconcileWalletEffects(input) {
  if (!input || input.snapshotComplete !== true) return fail('transaction_snapshot_incomplete');
  if (input.innerInstructionsComplete !== true) return fail('inner_instruction_coverage_incomplete');
  if (input.semanticCoverageComplete !== true) return fail('instruction_semantic_coverage_incomplete');
  if (input.unknownCpiCount !== 0) return fail('unknown_cpi_effects_present');
  if (!Number.isSafeInteger(input.accountKeyCount) || input.accountKeyCount < 1) return fail('invalid_account_key_count');
  if (!Number.isSafeInteger(input.contextSlot) || input.contextSlot < 0) return fail('invalid_transaction_context_slot');
  const preLamports=normalizeBalances(input.preBalances,'lamport');
  const postLamports=normalizeBalances(input.postBalances,'lamport');
  const preTokens=normalizeBalances(input.preTokenBalances,'token');
  const postTokens=normalizeBalances(input.postTokenBalances,'token');
  if (!preLamports || !postLamports || !preTokens || !postTokens) return fail('malformed_or_duplicate_balance_snapshot');
  for (const index of [...preLamports.keys(),...postLamports.keys()]) {
    if (Number(index)>=input.accountKeyCount) return fail('lamport_account_index_out_of_range');
  }
  for (const map of [preTokens,postTokens]) {
    for (const key of map.keys()) if (Number(key.split(':',1)[0])>=input.accountKeyCount) return fail('token_account_index_out_of_range');
  }
  if (preLamports.size!==postLamports.size || [...preLamports.keys()].some(k=>!postLamports.has(k))) return fail('lamport_snapshot_account_set_mismatch');
  if (preLamports.size!==input.accountKeyCount || postLamports.size!==input.accountKeyCount) return fail('lamport_snapshot_account_coverage_incomplete');
  for (let index=0;index<input.accountKeyCount;index++) {
    if (!preLamports.has(String(index)) || !postLamports.has(String(index))) return fail('lamport_snapshot_account_coverage_incomplete');
  }
  if (preTokens.size!==postTokens.size || [...preTokens.keys()].some(k=>!postTokens.has(k))) {
    return fail('token_account_lifecycle_effect_not_reconciled');
  }
  const expected=aggregateExpected(input.expectedEffects,input.accountKeyCount-1);
  if (!expected) return fail('malformed_expected_effects');
  const observed=new Map();
  for (const [index,before] of preLamports) observed.set('lamport:'+index,postLamports.get(index)-before);
  for (const [key,before] of preTokens) observed.set('token:'+key,postTokens.get(key)-before);
  for (const key of new Set([...observed.keys(),...expected.keys()])) {
    if ((observed.get(key)||0n)!==(expected.get(key)||0n)) return fail('wallet_effect_delta_mismatch');
  }
  return {ok:true,mode:'wallet_effect_reconciliation_audit',contextSlot:input.contextSlot,
    accountKeyCount:input.accountKeyCount,reconciledLamportAccounts:preLamports.size,
    reconciledTokenAccounts:preTokens.size,expectedEffectCount:input.expectedEffects.length,
    unknownCpiCount:0,warning:'Snapshot reconciliation only. CPI completeness and semantic correctness are caller-supplied evidence; this result is not authorization to sign or submit.'};
}
module.exports={reconcileWalletEffects};
