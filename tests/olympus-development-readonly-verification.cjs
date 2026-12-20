'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const sql = fs.readFileSync('olympus-development-readonly-verification-2026-12-20.sql', 'utf8');
const executable = sql.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n');

for (const forbidden of [
  /^\s*(?:insert|update|delete|truncate|alter|create|drop|grant|revoke|comment|refresh|vacuum|analyze)\b/im,
  /^\s*(?:call|do)\b/im,
  /\b(?:pg_read_file|pg_ls_dir|copy\s+.*\s+program)\b/i
]) {
  assert.equal(forbidden.test(executable), false, 'Read-only verification SQL contains a forbidden statement');
}

const begins = (executable.match(/^\s*begin\s*;/gim) || []).length;
const rollbacks = (executable.match(/^\s*rollback\s*;/gim) || []).length;
assert.equal(begins, 4, 'Expected four transaction-local role/claim simulations');
assert.equal(rollbacks, begins, 'Every transaction must roll back');

for (const label of [
  'owner_visibility',
  'stranger_isolation',
  'anonymous_privileges',
  'authenticated_privileges',
  'cash_ledger_reconciliation',
  'position_order_reconciliation',
  'duplicate_idempotency_keys',
  'non_paper_or_invalid_orders',
  'unvalidated_constraints',
  'function_security_configuration',
  'rls_table_coverage',
  'rls_policy_coverage',
  'client_table_privileges',
  'index_health',
  'rpc_execute_acl'
]) {
  assert.ok(sql.includes(label), 'Missing verification: ' + label);
}

assert.ok(sql.includes("set local role authenticated"));
assert.ok(sql.includes("set local role anon"));
assert.ok(sql.includes("set_config('request.jwt.claim.sub'"));
assert.ok(sql.includes("has_function_privilege"));
console.log('PASS: Olympus Development verification SQL is read-only, transaction-safe, and covers all required checks.');
