/* Olympus Exchange · immutable customer swap-review intent.
 * Creates a canonical, digest-bound review record before any transaction build.
 * Audit-only: this record is not a transaction, wallet approval, or execution permit.
 */
'use strict';
const crypto = require('node:crypto');

const FIELDS = Object.freeze([
  'schemaVersion', 'intentId', 'quoteId', 'cluster', 'walletAddress',
  'inputMint', 'outputMint', 'inputAmountBaseUnits', 'minimumOutputBaseUnits',
  'maximumSlippageBps', 'maximumPlatformFeeBps', 'exactIn', 'createdAt', 'expiresAt'
]);

function fail(reason) {
  return Object.freeze({
    ok: false,
    mode: 'olympus_immutable_swap_review_intent_audit_only',
    reviewIntentVerified: false,
    walletApprovalRecorded: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    executionAuthorized: false,
    reason
  });
}

function canonicalize(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('non_finite_number');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return '[' + value.map(canonicalize).join(',') + ']';
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const keys = Object.keys(value).sort();
    return '{' + keys.map(key => JSON.stringify(key) + ':' + canonicalize(value[key])).join(',') + '}';
  }
  throw new TypeError('unsupported_canonical_value');
}

function payloadOf(intent) {
  if (!intent || typeof intent !== 'object' || Array.isArray(intent)) return null;
  const payload = {};
  for (const field of FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(intent, field)) return null;
    payload[field] = intent[field];
  }
  return payload;
}

function digest(payload) {
  return crypto.createHash('sha256').update(canonicalize(payload), 'utf8').digest('hex');
}

function validAddressText(value) {
  return typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

function createSwapReviewIntent(input, { now = Date.now() } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('review_intent_input_required');
  const payload = {
    schemaVersion: 1,
    intentId: input.intentId,
    quoteId: input.quoteId,
    cluster: input.cluster,
    walletAddress: input.walletAddress,
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    inputAmountBaseUnits: input.inputAmountBaseUnits,
    minimumOutputBaseUnits: input.minimumOutputBaseUnits,
    maximumSlippageBps: input.maximumSlippageBps,
    maximumPlatformFeeBps: input.maximumPlatformFeeBps,
    exactIn: input.exactIn,
    createdAt: input.createdAt,
    expiresAt: input.expiresAt
  };
  if (typeof payload.intentId !== 'string' || !/^[A-Za-z0-9._-]{8,100}$/.test(payload.intentId) ||
      typeof payload.quoteId !== 'string' || !payload.quoteId.trim() || payload.quoteId.length > 200) return fail('intent_or_quote_identity_invalid');
  if (!['mainnet-beta', 'devnet'].includes(payload.cluster)) return fail('unsupported_cluster');
  if (!validAddressText(payload.walletAddress) || !validAddressText(payload.inputMint) ||
      !validAddressText(payload.outputMint) || payload.inputMint === payload.outputMint) return fail('wallet_or_mint_address_malformed');
  if (typeof payload.inputAmountBaseUnits !== 'string' || !/^\\d{1,20}$/.test(payload.inputAmountBaseUnits) ||
      BigInt(payload.inputAmountBaseUnits) <= 0n ||
      typeof payload.minimumOutputBaseUnits !== 'string' || !/^\\d{1,20}$/.test(payload.minimumOutputBaseUnits) ||
      BigInt(payload.minimumOutputBaseUnits) <= 0n) return fail('base_unit_amount_invalid');
  if (!Number.isInteger(payload.maximumSlippageBps) || payload.maximumSlippageBps < 1 || payload.maximumSlippageBps > 300 ||
      !Number.isInteger(payload.maximumPlatformFeeBps) || payload.maximumPlatformFeeBps < 0 || payload.maximumPlatformFeeBps > 100 ||
      typeof payload.exactIn !== 'boolean') return fail('review_constraints_invalid');
  const created = Date.parse(payload.createdAt), expires = Date.parse(payload.expiresAt);
  if (!Number.isFinite(now) || !Number.isFinite(created) || !Number.isFinite(expires) ||
      created > now + 60_000 || expires <= now || expires <= created || expires - created > 5 * 60_000) {
    return fail('review_intent_time_window_invalid');
  }
  const intent = { ...payload, digestSha256: digest(payload) };
  Object.freeze(intent);
  return Object.freeze({
    ok: true,
    mode: 'olympus_immutable_swap_review_intent_audit_only',
    status: 'review_intent_created_and_digest_bound',
    reviewIntent: intent,
    reviewIntentVerified: true,
    walletApprovalRecorded: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    executionAuthorized: false,
    warning: 'The digest detects payload changes but does not prove customer approval, quote authenticity, transaction safety, or authorize signing or submission.'
  });
}

function verifySwapReviewIntent(intent, { now = Date.now(), expectedWalletAddress, expectedCluster } = {}) {
  const payload = payloadOf(intent);
  if (!payload || typeof intent.digestSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(intent.digestSha256)) {
    return fail('complete_digest_bound_review_intent_required');
  }
  let computed;
  try { computed = digest(payload); } catch { return fail('review_intent_canonicalization_failed'); }
  const left = Buffer.from(computed, 'hex'), right = Buffer.from(intent.digestSha256, 'hex');
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return fail('review_intent_digest_mismatch');
  if (!Number.isFinite(now) || Date.parse(payload.expiresAt) <= now) return fail('review_intent_expired');
  if (expectedWalletAddress && payload.walletAddress !== expectedWalletAddress) return fail('connected_wallet_does_not_match_review_intent');
  if (expectedCluster && payload.cluster !== expectedCluster) return fail('active_cluster_does_not_match_review_intent');
  return Object.freeze({
    ok: true,
    mode: 'olympus_immutable_swap_review_intent_audit_only',
    status: 'review_intent_digest_and_context_valid',
    reviewIntentVerified: true,
    digestSha256: computed,
    walletAddress: payload.walletAddress,
    cluster: payload.cluster,
    quoteId: payload.quoteId,
    expiresAt: payload.expiresAt,
    walletApprovalRecorded: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    executionAuthorized: false
  });
}

module.exports = { FIELDS, canonicalize, createSwapReviewIntent, verifySwapReviewIntent };
