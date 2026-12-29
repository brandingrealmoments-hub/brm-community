'use strict';

/**
 * Binds the canonical ATA derivation to the same-slot read-only token/mint
 * snapshot. This narrows identity/data substitution risk; it is not RPC
 * provenance authentication and never authorizes a transaction.
 */
const { auditReadOnlyTokenState } = require('./olympus-solana-token-state-audit');
const { auditAssociatedTokenAccountIdentity } = require('./olympus-solana-ata-identity-audit');

function fail(reason, details = {}) {
  return {
    ok: false,
    mode: 'bound_readonly_ata_snapshot_audit',
    executionAuthorized: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    policyAllowed: false,
    reason,
    ...details
  };
}

async function auditBoundReadOnlyAssociatedTokenAccount({
  connection,
  tokenAccountAddress,
  walletAddress,
  mintAddress,
  commitment = 'confirmed',
  minContextSlot
} = {}) {
  if (typeof walletAddress !== 'string' || !walletAddress) return fail('wallet_address_required');
  const state = await auditReadOnlyTokenState({
    connection,
    tokenAccountAddress,
    mintAddress,
    expectedAuthority: walletAddress,
    commitment,
    ...(minContextSlot === undefined ? {} : { minContextSlot })
  });
  if (!state.ok) return fail('token_state_snapshot_rejected', { upstreamReason: state.reason });
  const identity = auditAssociatedTokenAccountIdentity({
    tokenAccountAddress,
    walletAddress,
    mintAddress,
    tokenProgramId: state.tokenProgram
  });
  if (!identity.ok || identity.identityMatches !== true) {
    return fail('canonical_ata_identity_rejected', { upstreamReason: identity.reason || 'identity_not_confirmed', observedSlot: state.observedSlot });
  }
  if (state.tokenAccount !== identity.verifiedAddress ||
      state.authority !== identity.wallet ||
      state.mint !== identity.mint ||
      state.tokenProgram !== identity.tokenProgram) {
    return fail('snapshot_identity_binding_mismatch', { observedSlot: state.observedSlot });
  }
  return {
    ok: true,
    mode: 'bound_readonly_ata_snapshot_audit',
    observedSlot: state.observedSlot,
    commitment: state.commitment,
    tokenAccount: state.tokenAccount,
    wallet: state.authority,
    mint: state.mint,
    tokenProgram: state.tokenProgram,
    amountBaseUnits: state.amountBaseUnits,
    mintSupplyBaseUnits: state.mintSupplyBaseUnits,
    decimals: state.decimals,
    accountState: state.accountState,
    mintAuthority: state.mintAuthority,
    freezeAuthority: state.freezeAuthority,
    isNative: state.isNative,
    nativeReserveLamports: state.nativeReserveLamports,
    nativeAccountLamports: state.nativeAccountLamports,
    canonicalAta: true,
    tokenStateSnapshotValidated: true,
    rpcProvenanceAuthenticated: false,
    policyAllowed: false,
    executionAuthorized: false,
    signingAuthorized: false,
    submissionAuthorized: false,
    warning: 'Canonical ATA identity is bound to a read-only token/mint snapshot from one RPC context. RPC provenance, Token-2022 extensions, swap semantics, total transaction effects, and execution safety are not established.'
  };
}

module.exports = { auditBoundReadOnlyAssociatedTokenAccount };
