'use strict';

/**
 * Conservative mint-authority risk gate for a previously audited token mint.
 * This is one input to a broader token allowlist, never swap authorization.
 */
function auditMintAuthorityRisk({ tokenState, requireNoMintAuthority = true, requireNoFreezeAuthority = true } = {}) {
  if (!tokenState || tokenState.ok !== true || tokenState.mode !== 'readonly_token_state_audit') {
    return { ok: false, reason: 'missing_successful_token_state_audit', mode: 'mint_authority_risk_audit', executionAuthorized: false };
  }
  if (typeof requireNoMintAuthority !== 'boolean' || typeof requireNoFreezeAuthority !== 'boolean') {
    return { ok: false, reason: 'invalid_mint_authority_policy', mode: 'mint_authority_risk_audit', executionAuthorized: false };
  }
  const mintAuthorityPresent = tokenState.mintAuthority !== null;
  const freezeAuthorityPresent = tokenState.freezeAuthority !== null;
  if (requireNoMintAuthority && mintAuthorityPresent) {
    return { ok: false, reason: 'mint_authority_still_present', mode: 'mint_authority_risk_audit', mintAuthorityPresent, freezeAuthorityPresent, executionAuthorized: false };
  }
  if (requireNoFreezeAuthority && freezeAuthorityPresent) {
    return { ok: false, reason: 'freeze_authority_still_present', mode: 'mint_authority_risk_audit', mintAuthorityPresent, freezeAuthorityPresent, executionAuthorized: false };
  }
  return {
    ok: true,
    mode: 'mint_authority_risk_audit',
    mintAuthorityPresent,
    freezeAuthorityPresent,
    policy: { requireNoMintAuthority, requireNoFreezeAuthority },
    executionAuthorized: false,
    warning: 'This is only a mint-authority risk gate over a prior read-only snapshot; it does not establish token safety, RPC authenticity, liquidity, or transaction authorization.'
  };
}

module.exports = { auditMintAuthorityRisk };
