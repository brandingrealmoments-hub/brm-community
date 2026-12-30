/* Olympus Exchange · finalized balance-delta observation
 * Derives raw lamport and token-account deltas only from an immutable
 * observation issued by the trusted finalized-RPC adapter. It does not infer
 * missing token accounts as zero, decode CPI semantics, or authorize execution.
 */
'use strict';
const { PublicKey } = require('@solana/web3.js');
const { isIssuedFinalizedObservation } = require('./olympus-trusted-rpc-transaction-observation');

function fail(reason) {
  return { ok:false, mode:'finalized_balance_delta_observation_audit', reason,
    executionAuthorized:false, signingAuthorized:false, submissionAuthorized:false };
}
function canonicalKey(value) {
  if (typeof value !== 'string') return false;
  try { return new PublicKey(value).toBase58() === value; } catch { return false; }
}
function rawAmount(value) {
  if (typeof value !== 'string' || !/^(?:0|[1-9][0-9]*)$/.test(value)) return null;
  try { return BigInt(value); } catch { return null; }
}
function normalizeTokenRows(rows) {
  if (!Array.isArray(rows)) return null;
  const map = new Map();
  for (const row of rows) {
    if (!row || !Number.isSafeInteger(row.accountIndex) || row.accountIndex < 0 ||
        !canonicalKey(row.mint) || !canonicalKey(row.owner) || !canonicalKey(row.programId) ||
        !row.uiTokenAmount || !Number.isInteger(row.uiTokenAmount.decimals) ||
        row.uiTokenAmount.decimals < 0 || row.uiTokenAmount.decimals > 255) return null;
    const amount = rawAmount(row.uiTokenAmount.amount);
    if (amount === null) return null;
    const key = [row.accountIndex,row.mint,row.owner,row.programId].join(':');
    if (map.has(key)) return null;
    map.set(key,{accountIndex:row.accountIndex,mint:row.mint,owner:row.owner,
      programId:row.programId,decimals:row.uiTokenAmount.decimals,amount});
  }
  return map;
}
function deriveFinalizedBalanceDeltas(observation) {
  if (!isIssuedFinalizedObservation(observation)) return fail('issued_immutable_finalized_observation_required');
  if (observation.ok !== true || observation.provider?.commitment !== 'finalized') return fail('finalized_observation_required');
  if (!Array.isArray(observation.preBalances) || !Array.isArray(observation.postBalances) ||
      observation.preBalances.length !== observation.accountKeyCount ||
      observation.postBalances.length !== observation.accountKeyCount) return fail('lamport_snapshot_coverage_incomplete');
  const lamportDeltas = [];
  for (let i=0;i<observation.accountKeyCount;i++) {
    const before=observation.preBalances[i], after=observation.postBalances[i];
    if (!Number.isSafeInteger(before) || before<0 || !Number.isSafeInteger(after) || after<0) {
      return fail('lamport_snapshot_malformed');
    }
    lamportDeltas.push({accountIndex:i,deltaLamports:(BigInt(after)-BigInt(before)).toString()});
  }
  const pre=normalizeTokenRows(observation.preTokenBalances);
  const post=normalizeTokenRows(observation.postTokenBalances);
  if (!pre || !post) return fail('token_snapshot_malformed_or_duplicate');
  if (pre.size!==post.size || [...pre.keys()].some(key=>!post.has(key))) {
    return fail('token_account_set_changed_or_snapshot_incomplete');
  }
  const tokenDeltas=[];
  for (const [key,before] of pre) {
    const after=post.get(key);
    if (before.accountIndex>=observation.accountKeyCount || after.accountIndex>=observation.accountKeyCount) {
      return fail('token_account_index_out_of_range');
    }
    if (before.decimals!==after.decimals) return fail('token_decimals_changed_between_snapshots');
    tokenDeltas.push({accountIndex:before.accountIndex,mint:before.mint,owner:before.owner,
      programId:before.programId,decimals:before.decimals,
      deltaRawAmount:(after.amount-before.amount).toString()});
  }
  return Object.freeze({
    ok:true,mode:'finalized_balance_delta_observation_audit',
    signature:observation.signature,slot:observation.slot,accountKeyCount:observation.accountKeyCount,
    lamportDeltas:Object.freeze(lamportDeltas.map(Object.freeze)),
    tokenDeltas:Object.freeze(tokenDeltas.map(Object.freeze)),
    executionAuthorized:false,signingAuthorized:false,submissionAuthorized:false,
    warning:'Observed raw balance deltas only. This does not establish CPI semantics, token-account ownership correctness, expected effects, or permission to sign or submit.'
  });
}
module.exports={deriveFinalizedBalanceDeltas};
