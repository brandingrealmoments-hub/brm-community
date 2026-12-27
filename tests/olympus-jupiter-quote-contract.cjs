const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('supabase/functions/olympus-jupiter-quote/index.ts', 'utf8');
assert.match(source, /quote\.inputMint !== SOL_MINT \|\| quote\.outputMint !== USDC_MINT/, 'server must reject any provider mint pair other than the approved SOL/USDC pair');
assert.match(source, /typeof quote\.inAmount !== "string" \|\| quote\.inAmount !== amount/, 'server must require an exact provider input amount');
assert.match(source, /typeof quote\.outAmount !== "string" \|\| !\/\^\\d\+\$\/.test\(quote\.outAmount\)/, 'server must require a positive integer output amount');
assert.match(source, /typeof quote\.otherAmountThreshold !== "string"/, 'server must require a minimum-output threshold');
assert.match(source, /BigInt\(quote\.otherAmountThreshold\) > BigInt\(quote\.outAmount\)/, 'server must reject a minimum output above the quoted output');
assert.match(source, /inputMint: quote\.inputMint,\s+outputMint: quote\.outputMint,\s+inAmount: quote\.inAmount,/, 'server must return validated provider fields, not overwrite them with expected values');
assert.match(source, /schemaVersion: 1, quote: safeQuote, mode: "quote_only"/, 'server must emit a versioned quote-only response');
console.log('PASS: server-side Jupiter quote mint, exact input, output amount, and minimum-output contract guards.');
