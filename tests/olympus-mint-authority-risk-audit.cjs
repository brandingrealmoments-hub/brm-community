'use strict';
const assert = require('node:assert/strict');
const { auditMintAuthorityRisk } = require('../olympus-mint-authority-risk-audit');

const base = { ok: true, mode: 'readonly_token_state_audit', mintAuthority: null, freezeAuthority: null };
const clean = auditMintAuthorityRisk({ tokenState: base });
assert.equal(clean.ok, true);
assert.equal(clean.executionAuthorized, false);
const mintable = auditMintAuthorityRisk({ tokenState: { ...base, mintAuthority: 'MintAuthority111111111111111111111111111' } });
assert.equal(mintable.reason, 'mint_authority_still_present');
const freezeable = auditMintAuthorityRisk({ tokenState: { ...base, freezeAuthority: 'FreezeAuthority1111111111111111111111111' } });
assert.equal(freezeable.reason, 'freeze_authority_still_present');
const disclosedOnly = auditMintAuthorityRisk({ tokenState: { ...base, mintAuthority: 'MintAuthority111111111111111111111111111' }, requireNoMintAuthority: false });
assert.equal(disclosedOnly.ok, true);
assert.equal(disclosedOnly.mintAuthorityPresent, true);
assert.equal(disclosedOnly.executionAuthorized, false);
assert.equal(auditMintAuthorityRisk({ tokenState: { ...base, ok: false } }).reason, 'missing_successful_token_state_audit');
assert.equal(auditMintAuthorityRisk({ tokenState: base, requireNoFreezeAuthority: 'false' }).reason, 'invalid_mint_authority_policy');
console.log('Olympus mint-authority risk policy fixtures passed; no RPC write, signing, or broadcast performed.');
