'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('olympus-exchange.html', 'utf8');
const live = fs.readFileSync('olympus-live-tokens.js', 'utf8');
const swap = fs.readFileSync('olympus-solana-swap.js', 'utf8');
const quoteFunction = fs.readFileSync('supabase/functions/olympus-jupiter-quote/index.ts', 'utf8');
const quoteRateLimitMigration = fs.readFileSync('supabase/migrations/20261220180000_olympus_durable_quote_rate_limit.sql', 'utf8');
const profile = JSON.parse(fs.readFileSync('sagi-token-profile.json', 'utf8'));
const metadata = JSON.parse(fs.readFileSync('sagi-metadata-draft.json', 'utf8'));

const checks = [
  ['page title identifies Olympus Exchange', html.includes('<title>OLYMPUS EXCHANGE')],
  ['mobile viewport is declared', html.includes('name="viewport"')],
  ['page labels paper-trading sandbox', html.includes('SANDBOX · PAPER TRADING')],
  ['simulation disclaimer is present', html.includes('Simulation disclosure:')],
  ['simulated bots do not connect to wallets', html.includes('do not connect to wallets')],
  ['simulated bots do not submit blockchain transactions', html.includes('submit blockchain transactions')],
  ['simulated bots do not create real volume', html.includes('create real volume')],
  ['sandbox chart is not an exchange quote', html.includes('SANDBOX PRICE · NOT AN EXCHANGE QUOTE')],
  ['paper cash is visibly labeled', html.includes('Paper cash balance')],
  ['paper order input has a lower bound', html.includes('min="1" max="10000"')],
  ['paper order input has a maximum bound', html.includes('max="10000"')],
  ['paper buy control is labeled paper', html.includes('Paper buy')],
  ['paper sell control is labeled paper', html.includes('Paper sell')],
  ['trade panel says it cannot use a wallet', html.includes('never a wallet')],
  ['fee simulator is described as hypothetical', html.includes('Hypothetical fees on sandbox volume')],
  ['fee simulator says no fees are collected', html.includes('No fees are charged or collected')],
  ['development Supabase URL is isolated', html.includes('https://hcozvaoriwnepkymkhkx.supabase.co')],
  ['browser key is publishable not privileged', html.includes("startsWith('sb_publishable_") || html.includes('sb_publishable_')],
  ['production Supabase project reference is absent', !html.includes('xsmmjtbzplxswzaxufqx')],
  ['service-role key text is absent from page', !html.includes('service_role')],
  ['secret key prefix is absent from page', !html.includes('sb_secret_')],
  ['Supabase session initialization exists', html.includes('auth.getSession()')],
  ['Supabase auth-state listener exists', html.includes('auth.onAuthStateChange(')],
  ['auth UI work is deferred from callback', html.includes('setTimeout(() => window.dispatchEvent')],
  ['paper order uses dedicated RPC', html.includes("rpc('olympus_execute_paper_order'")],
  ['paper order has an idempotency UUID', html.includes('crypto.randomUUID()')],
  ['paper order amount is capped in client validation', html.includes('amount>10000')],
  ['account query is scoped to signed-in UID', html.includes(".eq('user_id',uid)")],
  ['paper positions query is scoped to signed-in UID', html.includes(".from('olympus_paper_positions').select('market_symbol,quantity').eq('user_id',uid)")],
  ['stale account responses are discarded', html.includes('loadVersion!==paperLoadVersion')],
  ['active user identity is rechecked after loading', html.includes('window.olympusSession?.user?.id!==uid')],
  ['account switch clears previous paper state', html.includes('paperLoadVersion++;cash=10000;holdings={}')],
  ['paper orders are serialized while pending', html.includes('if(backendBusy)return')],
  ['buy and sell controls disable during pending order', html.includes("$('buy').disabled=$('sell').disabled=true")],
  ['paper order errors are caught and shown', html.includes('Paper order failed:')],
  ['live discovery uses HTTPS provider endpoint', live.includes('https://api.dexscreener.com/')],
  ['live discovery escapes untrusted provider text', live.includes('const escapeHTML =')],
  ['external links require HTTPS protocol', live.includes("url.protocol === 'https:'")],
  ['external links use noopener and noreferrer', live.includes('rel="noopener noreferrer"')],
  ['live market requests have a timeout', live.includes('controller.abort(), 12000')],
  ['live discovery has a shared request lock', live.includes('let discoveryBusy = false')],
  ['live discovery applies a request cooldown', live.includes('DISCOVERY_MIN_INTERVAL_MS = 1100')],
  ['live pair results are capped', live.includes('pairs.slice(0,20)')],
  ['live token feeds are filtered by selected chain', live.includes('row.chainId === chain')],
  ['Jupiter quote uses fixed SOL mint', swap.includes("const SOL_MINT = 'So11111111111111111111111111111111111111112'")],
  ['Jupiter quote uses fixed USDC mint', swap.includes("const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'")],
  ['Jupiter quote request uses fixed SOL and USDC mints without a taker wallet', quoteFunction.includes('const params = new URLSearchParams({') && quoteFunction.includes('inputMint: SOL_MINT') && quoteFunction.includes('outputMint: USDC_MINT') && quoteFunction.includes('amount,') && !/\btaker\s*:/.test(quoteFunction)],
  ['quote cooldown is database-backed and atomic', quoteFunction.includes('/rest/v1/rpc/olympus_consume_quote_rate_limit') && quoteFunction.includes('allowed !== true')],
  ['quote limiter fails closed when database protection is unavailable', quoteFunction.includes('Quote protection is temporarily unavailable.')],
  ['quote limiter migration uses authenticated identity', quoteRateLimitMigration.includes('auth.uid()')],
  ['quote limiter migration enforces a 2200ms cooldown', quoteRateLimitMigration.includes('interval \'2200 milliseconds\'')],
  ['quote limiter table denies direct client access', quoteRateLimitMigration.includes('enable row level security') && quoteRateLimitMigration.includes('revoke all on table public.olympus_quote_rate_limits')],
  ['quote limiter RPC is not executable by anonymous users', quoteRateLimitMigration.includes('from public, anon') && quoteRateLimitMigration.includes('to authenticated')],
  ['Jupiter quote path does not execute transactions', !swap.includes('/swap/v2/execute')],
  ['Jupiter quote module does not sign transactions', !swap.includes('signTransaction')],
  ['unexpected transaction payloads are rejected', swap.includes('data.transaction != null')],
  ['quote input amount is checked against request', swap.includes("typeof data.inAmount !== 'string'") && swap.includes('data.inAmount !== amount')],
  ['quote output must be a positive integer string', swap.includes("!/^\\d+$/.test(data.outAmount)")],
  ['quote output is parsed with BigInt precision', swap.includes('BigInt(data.outAmount)')],
  ['quote expiry timer invalidates stale quotes', swap.includes('startQuoteExpiryTimer') && swap.includes('expireQuoteIfNeeded')],
  ['price impact is range-checked', swap.includes('impactRaw < 0 || impactRaw > 100')],
  ['route plan is bounded and validated', swap.includes('data.routePlan.length > 12')],
  ['fee basis points and fee mint are validated', swap.includes('validBps(data.feeBps)') && swap.includes('data.feeMint != null') && swap.includes('fee mint metadata is malformed')],
  ['review snapshot is immutable and time-bounded', swap.includes('Object.freeze({') && swap.includes('quoteExpiresAt: latestQuote.receivedAt + 30000')],
  ['Sagi remains unminted draft', profile.launch_status === 'draft_not_minted' && profile.mint_address === null],
  ['Sagi metadata remains unpublished draft', metadata._status === 'draft_only_not_for_on_chain_publication' && metadata.image === null]
];

for (const [name, ok] of checks) {
  assert.ok(ok, 'FAILED: ' + name);
}
console.log('PASS: ' + checks.length + ' Olympus release-hardening assertions.');
