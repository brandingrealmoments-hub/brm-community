'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = (path) => fs.readFileSync(path, 'utf8');
const html = read('olympus-exchange.html');
const founder = read('olympus-founder.html');
const crypt = read('olympus-founder-crypt.html');
const founderSnapshotSql = read('olympus-recovery/olympus-founder-dashboard-snapshot.sql');
const swap = read('olympus-solana-swap.js');
const live = read('olympus-live-tokens.js');
const edge = read('supabase/functions/olympus-jupiter-quote/index.ts');
const limiterMigration = read('supabase/migrations/20261220180000_olympus_durable_quote_rate_limit.sql');
const workflow = read('.github/workflows/olympus-sandbox-check.yml');
const profile = JSON.parse(read('sagi-token-profile.json'));
const metadata = JSON.parse(read('sagi-metadata-draft.json'));

const checks = [
  ['CI runs when Founder consoles change', workflow.includes('olympus-founder.html') && workflow.includes('olympus-founder-crypt.html')],
  ['Founder landing page links to the Crypt console', founder.includes('./olympus-founder-crypt.html')],
  ['Founder Crypt targets Development Supabase only', crypt.includes('https://hcozvaoriwnepkymkhkx.supabase.co') && !crypt.includes('xsmmjtbzplxswzaxufqx')],
  ['Founder Crypt uses only a publishable key', crypt.includes('sb_publishable_') && !/service_role|sb_secret_[A-Za-z0-9_-]+/i.test(crypt)],
  ['Founder Crypt calls the protected snapshot RPC', crypt.includes("rpc('olympus_founder_dashboard_snapshot')")],
  ['Founder Crypt contains no wallet signing or transaction submission', !/signTransaction|signAllTransactions|sendTransaction|sendRawTransaction|VersionedTransaction|swap\\/v2\\/execute/.test(crypt)],
  ['Founder snapshot SQL verifies the exact Founder UID', founderSnapshotSql.includes('auth.uid() is distinct from') && founderSnapshotSql.includes('6f984fc5-2d83-47e1-a739-7ae93adb5e44')],
  ['Founder snapshot SQL uses a fixed search path', /security definer\\s+set search_path = pg_catalog, public/i.test(founderSnapshotSql)],
  ['Founder snapshot SQL exposes no member email or account IDs', !/jsonb_build_object\\([\\s\\S]*?email|jsonb_build_object\\([\\s\\S]*?user_id/i.test(founderSnapshotSql)],
  ['CI has read-only repository permissions', /permissions:\s+contents:\s+read/.test(workflow)],
  ['CI cancels superseded runs', /cancel-in-progress:\s*true/.test(workflow)],
  ['CI runs for Edge Function changes', workflow.includes('supabase/functions/olympus-jupiter-quote/**')],
  ['CI runs for database migration changes', workflow.includes('supabase/migrations/**')],
  ['CI invokes this security regression suite', workflow.includes('node tests/olympus-security-boundaries.cjs')],
  ['browser app targets the isolated development project', html.includes('https://hcozvaoriwnepkymkhkx.supabase.co')],
  ['browser app does not reference the production Supabase project', !html.includes('xsmmjtbzplxswzaxufqx')],
  ['browser app has no service-role key marker', !/service_role/i.test(html)],
  ['browser app has no Supabase secret-key prefix', !/sb_secret_[A-Za-z0-9_-]+/.test(html)],
  ['browser app has no common private-key PEM header', !/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(html)],
  ['browser app uses a publishable Supabase key', /sb_publishable_/.test(html)],
  ['browser app remains paper-trading only', html.includes('SANDBOX · PAPER TRADING')],
  ['browser app uses the paper-order RPC, not a wallet signer', html.includes("rpc('olympus_execute_paper_order'") && !/signTransaction|sendTransaction|VersionedTransaction/.test(html)],
  ['wallet UI requests public-address access only', swap.includes('public address only')],
  ['wallet is never automatically connected', /provider\.connect\(\)/.test(swap) && !/connect\(\s*\{\s*onlyIfTrusted:\s*false/.test(swap)],
  ['Solana module has no transaction signing or submission', !/signTransaction|signAllTransactions|sendTransaction|sendRawTransaction|VersionedTransaction/.test(swap)],
  ['Solana module has no Jupiter execution endpoint', !/api\.jup\.ag\/swap\/v2\/execute/.test(swap)],
  ['Solana module has no referral fee collection wiring', !/referralAccount|feeAccount/.test(swap)],
  ['live discovery uses HTTPS DexScreener endpoint', live.includes('https://api.dexscreener.com/')],
  ['live discovery escapes provider-supplied content', live.includes('escapeHTML')],
  ['live discovery protects external links', live.includes('rel="noopener noreferrer"')],
  ['Edge Function validates signed-in non-anonymous user', edge.includes('userIdFromGatewayValidatedJwt') && edge.includes('claims.is_anonymous === true')],
  ['Edge Function enforces HTTPS origin allowlist', edge.includes('url.protocol !== "https:"') && edge.includes('allowedOrigin(origin)')],
  ['Edge Function rejects non-POST methods', edge.includes('req.method !== "POST"')],
  ['Edge Function uses fixed SOL and USDC mints', edge.includes('const SOL_MINT = "So11111111111111111111111111111111111111112"') && edge.includes('const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"')],
  ['Edge Function bounds quote amount', edge.includes('MIN_SOL_LAMPORTS') && edge.includes('MAX_SOL_LAMPORTS') && edge.includes('lamports < MIN_SOL_LAMPORTS || lamports > MAX_SOL_LAMPORTS')],
  ['Edge Function applies atomic database rate limit', edge.includes('/rest/v1/rpc/olympus_consume_quote_rate_limit')],
  ['Edge Function fails closed if rate limiting fails', edge.includes('Quote protection is temporarily unavailable.') && edge.includes('if (!limitResponse.ok)')],
  ['Edge Function applies upstream timeout', edge.includes('setTimeout(() => controller.abort(), 9_000)')],
  ['Edge Function rejects transaction payloads', edge.includes('quote.transaction != null')],
  ['Edge Function returns transaction null only', edge.includes('transaction: null') && !/swap\/v2\/execute/.test(edge)],
  ['Edge Function has no wallet signing or submission code', !/signTransaction|sendTransaction|sendRawTransaction|VersionedTransaction/.test(edge)],
  ['Edge Function does not accept caller-supplied mint addresses', !/body as \{[^}]*inputMint|body as \{[^}]*outputMint/.test(edge)],
  ['quote limiter table has RLS enabled', limiterMigration.includes('enable row level security')],
  ['quote limiter table denies direct API access', /revoke all on table public\.olympus_quote_rate_limits from public, anon, authenticated/i.test(limiterMigration)],
  ['quote limiter RPC checks auth.uid()', limiterMigration.includes('v_user_id := auth.uid()') && limiterMigration.includes("if v_user_id is null")],
  ['quote limiter RPC uses empty search_path', /security definer\s+set search_path = ''/i.test(limiterMigration)],
  ['quote limiter RPC revokes public and anonymous execution', /revoke all on function public\.olympus_consume_quote_rate_limit\(\) from public, anon/i.test(limiterMigration)],
  ['quote limiter RPC grants only authenticated execution', /grant execute on function public\.olympus_consume_quote_rate_limit\(\) to authenticated/i.test(limiterMigration)],
  ['quote limiter enforces 2.2-second cooldown', limiterMigration.includes("interval '2200 milliseconds'")],
  ['Sagi remains unminted and metadata unpublished', profile.launch_status === 'draft_not_minted' && profile.mint_address === null && metadata._status === 'draft_only_not_for_on_chain_publication' && metadata.image === null]
];

for (const [name, ok] of checks) assert.ok(ok, 'FAILED: ' + name);
console.log('PASS: ' + checks.length + ' Olympus security-boundary regression assertions.');
