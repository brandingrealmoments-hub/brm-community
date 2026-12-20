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
