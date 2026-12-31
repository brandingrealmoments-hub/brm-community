'use strict';
const assert=require('node:assert/strict');
const {auditJupiterTotalWalletEffects}=require('../olympus-jupiter-total-wallet-effect-gate');
let r=auditJupiterTotalWalletEffects({});
assert.equal(r.reason,'issued_finalized_transaction_observation_required');
assert.equal(r.totalWalletEffectsReconciled,false);
assert.equal(r.executionAuthorized,false);
console.log('Jupiter total wallet-effect gate rejects missing finalized provenance and never authorizes execution.');
