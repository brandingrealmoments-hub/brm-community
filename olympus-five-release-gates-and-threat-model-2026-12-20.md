# Olympus Exchange — five release gates and transaction threat model
Date: 2026-12-20
Status: internal engineering plan only; no production approval.

## Verified baseline
- Draft PR #67 remains open and in draft state.
- GitHub Actions run 46 completed successfully. The job installed Playwright/Chromium, passed static sandbox and staged Solana boundary assertions, and completed the headless browser smoke test.
- The smoke test uses a mocked Phantom provider and mocked Jupiter quote response. It is not a test against a deployed page, a real wallet, or a real transaction.
- The app's Solana module is quote-only: explicit wallet connect/disconnect, public address display, manual SOL/USDC quote request, amount bounds, and request throttling. It does not construct, sign, submit, or execute a transaction.
- The 1,000 Mayhem agents remain synthetic simulation only. Sagi remains unminted; metadata has no image URI; liquidity and fee collection remain disabled.
- Supabase paper-trading tables/RPC have received read-only source inspection. Two-account adversarial and concurrency tests have not been run.

## Gate 1 — complete-page browser and device validation
Test the actual exchange page in a non-production preview before public deployment.
- Desktop Chromium, Firefox, and WebKit; Android Chrome; narrow viewport and keyboard-only navigation.
- Wallet absent, wallet locked, user rejects connection, connection times out, disconnect, account changes, chain/network mismatch, provider disappears, and malformed provider response.
- Jupiter success, no route, HTTP errors, malformed JSON, slow response, offline mode, rate limiting, repeated clicks, and stale quote display.
- Confirm no wallet permission is requested on page load and no transaction/signature prompt appears anywhere.
- Confirm all quote output is labelled indicative and no route response can inject HTML or links.
Acceptance: documented pass/fail matrix, reproducible test evidence, no critical/high defects, and a fresh CI run.

## Gate 2 — Supabase two-account isolation and concurrency testing
Use two disposable authenticated test accounts and isolated test data; never use customer accounts.
- Account A cannot read, mutate, or infer Account B's account, orders, ledger, or positions through direct REST, RPC, guessed IDs, or altered inputs.
- Unauthenticated and anon calls are rejected.
- Cross-account IDs, invalid symbols/sides, zero/negative/oversized quantities, malformed prices, and oversized idempotency keys are rejected.
- Repeated identical idempotency keys do not create duplicate ledger/order effects.
- Concurrent same-account orders serialize correctly; concurrent cross-account orders remain isolated.
- Failed orders roll back all partial writes and preserve ledger/account invariants.
Acceptance: SQL/API test scripts, logs with secrets and personal data removed, and independent reviewer sign-off. No production data.

## Gate 3 — transaction and wallet threat model (before any real swap code)
No transaction-building code may be enabled until a separate design review covers:
- Exact input/output mint allowlists and token-program compatibility; reject unknown or malicious token programs.
- Expected taker wallet, source/destination token accounts, destination owner, platform fee account, and fee basis points; verify every account and instruction in the final message.
- Slippage bounds, price impact ceiling, minimum output, quote expiry, route freshness, and transaction simulation.
- Block unexpected System Program/SPL Token/Token-2022 instructions, authority changes, approvals, delegates, account closes, transfers, or unrelated instructions.
- Require a human-readable transaction summary and a fresh user wallet signature for each action; never request/store seed phrases or private keys.
- Fail closed on API errors, changed quote, mismatched wallet, unsupported cluster, unexpected instruction, or simulation failure.
- Idempotent backend order tracking, abuse/rate limits, replay protection, monitoring, incident response, and safe pause/kill switch.
Acceptance: documented threat model, reviewed implementation, independent security audit, wallet-provider tests, and explicit Founder approval before signing/execution is reintroduced.

## Gate 4 — token, market, and brand risk screening
Before listing or promoting a token or creating Sagi:
- Screen mint/freeze authorities, token program, holder concentration, liquidity depth/lock status, pool age, taxes, transfer restrictions, honeypot indicators, suspicious deployer history, and market manipulation signals.
- Label third-party market data as unverified; do not imply a token is safe, endorsed, or guaranteed.
- Complete Sagi name/mark clearance and obtain written commercial rights for final artwork; do not claim trademark availability before counsel review.
- Validate the 2.3B supply and 9 decimals against the final signed mint transaction and on-chain evidence; current JSON is draft intent only.
Acceptance: dated screening record, clear risk labels, final approved brand assets and rights trail, and verified on-chain facts after Founder-authorized creation.

## Gate 5 — independent, legal, operational, and release approval
- Independent security review of app, backend, wallet integration, dependencies, and operational controls.
- Jurisdiction-specific legal/compliance advice on exchange operation, custody/non-custodial routing, fees/referrals, token distribution, consumer disclosures, sanctions/AML obligations, tax, and privacy.
- Monitoring, alerting, abuse response, incident contacts, backup/recovery, vulnerability disclosure, and pause procedures.
- Public launch review of fees, terms, privacy policy, risk disclosures, accessibility, and customer support.
- Founder approves each distinct irreversible or money-moving action: merge/deploy, mint, authority changes, liquidity, fee configuration, and enabling real swaps.
Acceptance: written independent review and legal sign-off, all critical/high issues closed, operational readiness proven, and explicit approval for the exact release action.

## Non-negotiable boundaries
- No seed phrase or private key collection.
- No fake on-chain volume, wash trading, price manipulation, or bots trading against customers.
- No real swap execution, fee collection, token mint, authority revocation, liquidity deployment, merge, or production launch is authorized by this document.
- Passing CI or mocked browser tests is not a security certification.
