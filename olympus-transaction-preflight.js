/* Olympus Exchange · transaction preflight reference gate
 * Audit-only reference implementation for decoded transaction data.
 * NOT wired to the app, NOT a Solana transaction deserializer, and NOT
 * sufficient to authorize a real transaction. Unknown semantics fail closed.
 */
'use strict';

const FORBIDDEN_KINDS = new Set([
  'approve', 'approveChecked', 'setAuthority', 'delegate', 'revoke',
  'transfer', 'transferChecked', 'closeAccount', 'unknown',
  'platformFee', 'referralFee', 'tip', 'systemTransfer'
]);

function fail(reason) {
  return { ok: false, reason };
}

function validateDecodedSwapCandidate(candidate, policy) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return fail('candidate_missing');
  if (!policy || typeof policy !== 'object' || Array.isArray(policy)) return fail('policy_missing');
  if (candidate.schemaVersion !== 1 || candidate.mode !== 'audit_only') return fail('unsupported_audit_schema');
  if ((candidate.cluster !== 'mainnet-beta' && candidate.cluster !== 'devnet') || candidate.cluster !== policy.cluster) return fail('unsupported_cluster');
  if (candidate.signatureStatus !== 'unsigned') return fail('candidate_must_be_unsigned');
  if (typeof candidate.walletAddress !== 'string' || !candidate.walletAddress) return fail('wallet_missing');
  if (candidate.walletAddress !== policy.walletAddress) return fail('wallet_review_mismatch');
  if (candidate.feePayer !== candidate.walletAddress) return fail('fee_payer_mismatch');
  if (!Array.isArray(candidate.requiredSigners) ||
      candidate.requiredSigners.length !== 1 ||
      candidate.requiredSigners[0] !== candidate.walletAddress) return fail('unexpected_required_signers');
  if (candidate.destinationAddress !== candidate.walletAddress || candidate.destinationAddress !== policy.destinationAddress) return fail('destination_mismatch');
  if (candidate.inputMint !== policy.inputMint || candidate.outputMint !== policy.outputMint) return fail('mint_pair_mismatch');
  if (typeof candidate.inputAmount !== 'string' || !/^\d+$/.test(candidate.inputAmount) ||
      candidate.inputAmount !== policy.inputAmount) return fail('input_amount_mismatch');
  if (typeof candidate.outputAmount !== 'string' || !/^\d+$/.test(candidate.outputAmount) ||
      BigInt(candidate.outputAmount) <= 0n) return fail('invalid_output_amount');
  if (candidate.outputAmount !== policy.outputAmount) return fail('output_amount_review_mismatch');
  if (typeof candidate.minimumOutput !== 'string' || !/^\d+$/.test(candidate.minimumOutput) ||
      BigInt(candidate.minimumOutput) <= 0n || BigInt(candidate.minimumOutput) > BigInt(candidate.outputAmount)) return fail('invalid_minimum_output');
  if (candidate.minimumOutput !== policy.minimumOutput) return fail('minimum_output_review_mismatch');
  if (!Number.isInteger(candidate.maximumSlippageBps) ||
      candidate.maximumSlippageBps < 25 || candidate.maximumSlippageBps > 300 ||
      candidate.maximumSlippageBps !== policy.maximumSlippageBps) return fail('invalid_slippage_ceiling');
  if (BigInt(candidate.minimumOutput) * 10000n <
      BigInt(candidate.outputAmount) * BigInt(10000 - candidate.maximumSlippageBps)) return fail('slippage_ceiling_exceeded');
  if (!Array.isArray(candidate.instructions) || candidate.instructions.length === 0) return fail('instructions_missing');
  if (!Number.isFinite(candidate.auditTimestamp) || !Number.isFinite(candidate.quoteExpiresAt) ||
      candidate.quoteExpiresAt <= candidate.auditTimestamp || candidate.quoteExpiresAt !== policy.quoteExpiresAt) return fail('quote_expired');
  if (typeof candidate.messageDigest !== 'string' || !candidate.messageDigest) return fail('message_digest_missing');
  if (!Array.isArray(candidate.lookupTables) || candidate.lookupTables.some(x => !x || x.resolved !== true)) return fail('unresolved_lookup_table');
  if (!Array.isArray(policy.programs) || !Array.isArray(policy.accounts) || !policy.cluster) return fail('allowlist_incomplete');

  const allowedPrograms = new Map();
  for (const item of policy.programs) {
    if (!item || typeof item.programId !== 'string' || !item.programId || allowedPrograms.has(item.programId) ||
        !Array.isArray(item.allowedKinds) || item.allowedKinds.length === 0) return fail('allowlist_incomplete');
    allowedPrograms.set(item.programId, new Set(item.allowedKinds));
  }
  const allowedAccounts = new Map();
  for (const item of policy.accounts) {
    if (!item || typeof item.address !== 'string' || !item.address || allowedAccounts.has(item.address) ||
        !Array.isArray(item.allowedRoles) || item.allowedRoles.length === 0 ||
        typeof item.isSigner !== 'boolean' || typeof item.isWritable !== 'boolean') return fail('allowlist_incomplete');
    allowedAccounts.set(item.address, item);
  }
  const seenKinds = [];
  for (const instruction of candidate.instructions) {
    if (!instruction || typeof instruction !== 'object' || Array.isArray(instruction)) return fail('malformed_instruction');
    const allowedKinds = allowedPrograms.get(instruction.programId);
    if (!allowedKinds) return fail('unapproved_program');
    if (typeof instruction.kind !== 'string' || FORBIDDEN_KINDS.has(instruction.kind) || !allowedKinds.has(instruction.kind)) {
      return fail('unapproved_instruction_kind');
    }
    if (!Array.isArray(instruction.accounts) || instruction.accounts.length === 0) return fail('instruction_accounts_missing');
    let feePayerAccountCount = 0;
    for (const account of instruction.accounts) {
      if (!account || typeof account.address !== 'string' || !allowedAccounts.has(account.address)) return fail('unapproved_account');
      const approvedAccount = allowedAccounts.get(account.address);
      if (typeof account.isSigner !== 'boolean' || typeof account.isWritable !== 'boolean' ||
          typeof account.role !== 'string' || !account.role || account.role === 'unknown') return fail('unknown_account_role_or_flags');
      if (account.isSigner && account.address !== candidate.walletAddress) return fail('unexpected_instruction_signer');
      if (!approvedAccount.allowedRoles.includes(account.role) || account.isSigner !== approvedAccount.isSigner ||
          account.isWritable !== approvedAccount.isWritable) return fail('unapproved_account_role_or_flags');
      if (account.role === 'fee_payer') {
        feePayerAccountCount++;
        if (account.address !== candidate.walletAddress || !account.isSigner || !account.isWritable) return fail('fee_payer_instruction_mismatch');
      }
    }
    if (feePayerAccountCount !== 1) return fail('fee_payer_account_count_mismatch');
    if (instruction.kind.toLowerCase().includes('fee') || instruction.kind.toLowerCase().includes('tip')) {
      return fail('fee_or_tip_instruction_forbidden');
    }
    seenKinds.push(instruction.kind);
  }

  if (candidate.unexplainedLamportDebit !== false || candidate.unexplainedTokenDebit !== false) return fail('unexplained_debit');
  if (candidate.hasTokenApproval !== false || candidate.hasAuthorityChange !== false) return fail('approval_or_authority_change');
  if (candidate.hasAdditionalFeeRecipient !== false) return fail('additional_fee_recipient');
  if (candidate.blockhashValid !== true) return fail('stale_or_unverified_blockhash');
  return {
    ok: true,
    mode: 'audit_only',
    instructionKinds: seenKinds,
    messageDigest: typeof candidate.messageDigest === 'string' ? candidate.messageDigest : null,
    warning: 'Reference gate only. Requires trusted transaction deserialization, program-specific decoding, lookup-table verification, and independent security review.'
  };
}

module.exports = { validateDecodedSwapCandidate };
