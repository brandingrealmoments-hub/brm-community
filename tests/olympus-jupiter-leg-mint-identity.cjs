'use strict';
const assert=require('node:assert/strict');
const {auditJupiterLegMintIdentity}=require('../olympus-jupiter-leg-mint-identity');
const r=auditJupiterLegMintIdentity({});
assert.equal(r.reason,'issued_finalized_transaction_observation_required');
assert.equal(r.executionAuthorized,false);
console.log('Jupiter leg mint identity gate rejects missing finalized provenance and remains non-authorizing.');
