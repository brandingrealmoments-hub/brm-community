# Olympus Exchange — internal security review (2026-12-19)

## Scope and limits
Reviewed the current draft-branch files: `olympus-exchange.html`, `olympus-live-tokens.js`, `olympus-solana-swap.js`, and `.github/workflows/olympus-sandbox-check.yml`. This is an internal source review, not an independent penetration test, audit, legal opinion, or production certification. No browser/device test, live transaction test, Supabase policy inspection, or external penetration test was performed.

## Changes made during this review
1. Disabled the live Solana swap module. The page now states that wallet connection, signing, and mainnet submission are unavailable pending independent security and compliance review.
2. Strengthened static CI checks to require sandbox disclosures, keep the Sagi token unminted, keep metadata unpublished, and reject live wallet-signing/execution code in the disabled swap module.
3. Expanded push workflow path filters so edits to the market-data module, swap module, and Sagi prelaunch files trigger checks on the development branch.
4. Kept read-only token discovery separate from sandbox price simulation and paper orders.

## Findings and remaining risks
### High — live transaction capability was present in the reviewed draft
The previous `olympus-solana-swap.js` connected browser wallets, requested Jupiter orders, asked the wallet to sign, and submitted signed transactions to mainnet. This is real-money functionality, not a paper-trading feature. It has now been replaced with a disabled informational panel. Do not re-enable without independent review and explicit release approval.

### High — Supabase backend controls are not verified
The page uses a browser publishable key and calls the `olympus_execute_paper_order` RPC. A publishable key is not a secret; safety depends on database grants, row-level security, function security mode, ownership checks, input validation, and idempotency enforcement. The RPC implementation, database policies, and grants were not available in the reviewed source files, so these protections remain unverified. Do not assume paper-account data is secure until those are inspected and tested.

### Medium — sandbox values are synthetic
The 1,000 bots, their P&L, chart prices, volume, and outlook are generated locally for entertainment/testing. They must remain labelled as simulated and must never be represented as real trading activity, real prices, real volume, or reliable predictions.

### Medium — market discovery data is untrusted external input
The DexScreener module renders provider data into the page. It currently escapes text/attribute values and restricts outbound links to HTTPS with `rel="noopener noreferrer"`. This reduces injection risk but does not validate token legitimacy, liquidity quality, honeypots, freeze/mint authorities, taxes, or rug-pull risk. A listed token is not endorsed or safe.

### Medium — no rate limiting or backend proxy verified
Browser calls to public market APIs can fail, be throttled, or expose users to provider availability changes. No server-side proxy, rate limiting, monitoring, or abuse controls were verified.

### Medium — workflow checks are static only
The GitHub Actions workflow checks syntax and safety invariants. It is not a full unit, integration, browser, wallet, database, or penetration test. A successful run does not certify security.

### Release blockers
- Inspect and test Supabase RPC code, RLS policies, grants, account isolation, and idempotency.
- Run automated tests and real browser/device accessibility and error-path testing in a safe environment.
- Threat-model wallet integration and independently review transaction construction, destination accounts, token program compatibility, slippage, approvals, and transaction simulation before any live swap feature returns.
- Add token risk screening, clear user disclosures, abuse controls, monitoring, and incident response.
- Obtain jurisdiction-specific crypto regulatory advice before operating a public exchange or collecting fees.
- Complete trademark clearance separately for Sagi; it is not a software security issue.
- Keep live swaps, token minting, authority revocation, liquidity, fee collection, and production deployment disabled until the applicable gates are satisfied and Founder explicitly approves each action.

## Current result
The reviewed draft is safer than the previous draft because its live wallet-signing module has been disabled. It is still a sandbox prototype, not a finished or production-ready exchange. No merge, public deployment, token mint, wallet signature, fee collection, or spending occurred during this review.


## Follow-up implementation — staged read-only Solana integration

After the review above, the draft branch was updated with a limited Stage 1 integration:
- Added explicit, user-initiated connection/disconnection for detected Phantom or Solflare browser wallets. The page displays only the public wallet address.
- Added a manual Jupiter Swap API v2 `GET /order` quote request for SOL → USDC without a `taker` parameter. Per Jupiter's current API documentation, omitting `taker` returns a quote without an assembled transaction.
- Added client-side amount validation and a conservative request interval for keyless API rate limits.
- No transaction is assembled, signed, submitted, or executed. No platform/referral fee is configured or collected. The Sagi mint remains uncreated.
- Updated static CI assertions to require this read-only stage and reject transaction submission/signing code.

This follow-up is source-level implementation only. Wallet connection and live quote behavior have not yet been browser-tested on desktop/mobile, and the GitHub Actions run for the new commits has not yet been confirmed. Do not describe Stage 1 as production-ready. Stage 2 remains transaction threat modelling, browser/device testing, Supabase review, and independent security review before any real swap capability is considered.


## Follow-up backend inspection — Olympus paper trading (2026-12-20)

Read-only inspection was performed against Supabase project `xsmmjtbzplxswzaxufqx`; no database changes were made.

### Observed controls
- The four Olympus paper tables (`olympus_paper_accounts`, `olympus_paper_orders`, `olympus_paper_ledger`, `olympus_paper_positions`) have row-level security enabled.
- Each table has an authenticated SELECT policy restricting rows to `auth.uid() = user_id`.
- The `authenticated` role has SELECT grants on these tables; no direct INSERT, UPDATE, or DELETE grants were observed for `authenticated`. The `service_role` and database owner have broader privileges as expected for privileged backend roles.
- `olympus_execute_paper_order(text,text,numeric,numeric,text)` is `SECURITY DEFINER`, owned by postgres, and has an empty fixed search_path (`SET search_path TO ''`). Its ACL includes `authenticated` and `service_role`, but not `anon`.
- The function derives the user from `auth.uid()` rather than accepting a user ID argument; rejects unauthenticated calls; validates symbol, side, quantity, price, and idempotency-key length; locks the user's paper-account row; checks cash/position sufficiency; and writes only rows for that authenticated user.
- The account-row lock serializes a user's paper-order execution path before the duplicate idempotency-key lookup. This is a useful concurrency safeguard in the inspected function.

### Interpretation and remaining backend risks
- Supabase's security advisor flags this function because authenticated users can execute a `SECURITY DEFINER` routine. That warning is meaningful and requires continued scrutiny; it is not proof of an exploit by itself. The inspected implementation uses a fixed empty search_path and derives ownership from `auth.uid()`, which are important safeguards.
- This source-level inspection is not a two-user adversarial test. Account isolation, duplicate-order races, error rollback, and policy behavior still need controlled tests using separate authenticated test accounts.
- The broader Supabase project also reports unrelated security warnings: an anonymous-accessible SECURITY DEFINER leaderboard function, multiple other authenticated SECURITY DEFINER functions, and leaked-password protection disabled. These are project-wide findings, not all caused by Olympus. Do not modify unrelated BRMMONEY/TASKOLYMPUS functions as part of this exchange task without separate review and approval.
- No DDL, grants, policies, function definitions, credentials, or account data were changed or exposed in this review.

## Follow-up UI/API verification — 2026-12-20

- The first updated CI run failed because the static assertion expected `provider.disconnect()` while the implementation correctly calls `walletProvider.disconnect()`. The assertion was corrected.
- The next static CI run completed successfully after that correction.
- A browser smoke test was added to CI to exercise opt-in wallet connect, public-address display, mocked quote rendering, disconnect, input bounds, and safe rendering of provider text. This is not yet confirmed passing; it must complete in GitHub Actions.
- A separate live browser check opened Jupiter's public quote-only `/swap/v2/order` endpoint for 0.1 SOL to USDC and received a JSON response with no transaction object. The endpoint check does not prove that the full page integration works on all browsers, and the returned quote is volatile.
- The app itself is not yet browser-tested as a deployed page because the draft branch is not deployed. No production page, wallet signing, swap execution, or fee collection was tested.


## Superseding verification addendum — 2026-12-20

This addendum supersedes earlier status sentences in this evolving review that said the smoke test was not yet confirmed or that the Supabase paper-trading backend had not been inspected.

- GitHub Actions run 46 (head commit `4f3a90a72bf4e335e84229411c5b38abbc897e64`) completed successfully. Its single job installed Playwright/Chromium, passed static sandbox and staged Solana assertions, and ran the headless browser smoke test successfully.
- The browser smoke test uses a mocked Phantom provider and mocked Jupiter response. It verifies opt-in connect, public address display, quote request/rendering, disconnect, amount bounds, and a basic remote-HTML injection assertion. It does not test a deployed full page, real wallet extensions, real signatures, or transaction execution.
- A separate browser request to Jupiter's quote-only endpoint returned quote JSON for 0.1 SOL to USDC without a transaction object. The quote is volatile and is not a transaction or proof of executable swap functionality.
- Supabase read-only inspection is now documented in the follow-up backend section above. Two-account adversarial, concurrency, rollback, and independent review remain outstanding.
- A five-gate transaction threat model and release plan is maintained in `olympus-five-release-gates-and-threat-model-2026-12-20.md`.
- CI remains a prototype validation check, not an independent security audit or production certification. PR #67 remains open and draft; no merge, deployment, real swap, mint, authority change, liquidity, or fee collection occurred.

