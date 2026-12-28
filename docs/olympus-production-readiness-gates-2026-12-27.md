# Olympus Exchange — production readiness gates

Updated: 2026-12-27

## Purpose and release rule

This document is the evidence ledger for the eight launch-readiness workstreams. It distinguishes repository engineering from live operational verification and independent professional sign-off. A checklist item is not PASS merely because code or a document exists.

**Current release posture: NO-GO for Mainnet swaps, customer funds, custody, fee collection, token minting, or public production launch.** The current application remains a paper-trading sandbox with read-only market/quote capabilities. No release gate in this document grants execution authority.

## Gate 1 — Jupiter and supported DEX instruction semantics

**Status: BLOCKED / PARTIAL.**

Evidence already in repository:
- Audit-only Solana v0 transaction structure decoder.
- Read-only chain context and address lookup table observation.
- Partial native System Program and SPL Token / Token-2022 instruction variant decoder.
- Jupiter Swap API V2 Build envelope validators for v0 and v1.
- Unknown top-level instruction semantics remain unresolved and fail closed.

Required before PASS:
- Establish a versioned, reviewed allowlist of exact Jupiter and DEX program IDs and deployed program versions.
- Decode every supported route instruction and all account roles, amounts, mints, destinations, authorities, fee accounts, and optional extensions.
- Bind each decoder to an audited deployed program version and maintain regression fixtures from real, independently verified transactions.
- Reject unknown programs, unknown variants, unrecognized account layouts, and stale decoder versions.
- Independent Solana security reviewer signs the semantic coverage report.

Do not interpret structural validation or “all top-level instructions decoded” as transaction safety.

## Gate 2 — token account, mint, decimals, and Token-2022 state

**Status: NOT COMPLETE.**

Required:
- Fetch mint and token-account state from a trusted RPC at a pinned commitment and record slot/context.
- Verify account owner program, mint, token authority, initialized/frozen state, and token-account address derivation.
- Verify mint decimals and supply against a controlled registry; do not trust token metadata or symbol strings.
- Parse Token-2022 extension state, including transfer-fee, transfer-hook, permanent-delegate, default-account-state, confidential-transfer, non-transferable, and interest-bearing extensions where present.
- Explicitly reject unsupported extensions and transfer hooks until their downstream program effects are audited.
- Verify source and destination token accounts and every relevant authority; handle native SOL/WSOL separately.
- Add adversarial tests for wrong mint, wrong owner, frozen account, delegated authority, transfer fee, transfer hook, decimals mismatch, missing account, and RPC context inconsistency.

No swap path can be enabled until supported token classes are explicit and unsupported cases fail closed.

## Gate 3 — CPI effects and total wallet-effect reconciliation

**Status: NOT COMPLETE.**

Required:
- Obtain simulation output and, after any future authorized test transaction, transaction metadata from trusted RPC.
- Decode top-level and inner instructions, including nested CPI, token balance changes, lamport balance changes, rent, ATA setup/close, tips, platform fees, and network fees.
- Reconcile pre/post token balances and lamports for the connected wallet and all relevant accounts.
- Prove every debit has a corresponding reviewed purpose and every output/fee destination is expected.
- Reject transactions with missing/truncated metadata, unknown inner instructions, inconsistent token balance deltas, or unexplained account creation/closure.
- Test route splits, multi-hop swaps, WSOL wrapping/unwrapping, transfer fees, failed instructions, and account rent effects.

Logs alone are not authoritative proof of all wallet effects.

## Gate 4 — transaction construction, user approval, and independent signature verification

**Status: NOT STARTED FOR CUSTOMER SWAPS.**

Required:
- Build the unsigned transaction from a fresh quote and reviewed instruction set, with explicit fee payer, network, destination, amount, slippage/minimum output, priority fee, and expiry.
- Simulate the exact final message, not a similar or earlier message; reject simulation errors and stale blockhashes.
- Display a complete human-readable transaction review and require a separate user action for each transaction.
- Confirm wallet support for the transaction version; v1 requires a v1-capable SDK/wallet path.
- Request signatures only through the end-user wallet. Olympus must never request or store seed phrases/private keys.
- Independently verify returned signatures against the exact serialized message and expected signer set before any submission.
- Test rejection, cancellation, wallet switch, network switch, replay, stale quote, stale blockhash, and malicious wallet response.
- Do not use a server-held customer signing key.

## Gate 5 — submission, settlement, idempotency, and recovery

**Status: NOT STARTED.**

Required:
- Define an explicit transaction submission adapter with a documented RPC provider, network, commitment policy, rate limits, and retry behavior.
- Never blindly retry a signed transaction with a new signature after uncertain submission; reconcile the original signature first.
- Implement durable idempotent order intents keyed to a unique client request and transaction signature.
- Model lifecycle states: draft, reviewed, signed, submitted, processed, confirmed, finalized, failed, expired, dropped, and reconciliation-required.
- Track blockhash expiry and distinguish retryable transport errors from on-chain failure.
- Reconcile order state against trusted chain status and token/lamport balance deltas; provide a manual recovery queue for ambiguous outcomes.
- Test duplicate requests, provider timeouts, dropped transactions, RPC disagreement, confirmation timeout, expired blockhash, and app restart.
- Do not mark a trade complete from a wallet signature alone.

## Gate 6 — independent security and legal/compliance reviews

**Status: EXTERNAL BLOCKER.**

Security review:
- Engage an independent qualified Solana/security firm with no implementation conflict.
- Provide architecture, threat model, source commit, program/decoder inventory, RLS/auth evidence, RPC and wallet trust boundaries, test fixtures, dependency inventory, and incident plan.
- Require a written report covering application, Supabase policies/RPCs, wallet signing, transaction construction, instruction semantics, CPI, token extensions, secrets, and deployment.
- Track findings by severity; resolve critical/high findings and obtain written retest/acceptance before release.

Legal/compliance review:
- Engage qualified counsel for every jurisdiction in which the product will be offered.
- Obtain written analysis of product model, non-custodial status, exchange/broker/dealer/money-transmission implications, sanctions/AML obligations, consumer disclosures, privacy, tax reporting, marketing, token listings, fee collection, and complaint handling.
- Counsel must define geographic restrictions, onboarding controls, record retention, and required registrations/approvals.
- No legal conclusion is inferred from this engineering checklist.

## Gate 7 — production infrastructure and operational readiness

**Status: NOT COMPLETE.**

Environment and security:
- Provision a separate production Supabase project and separate production Vercel deployment; do not repurpose unrelated BRMMONEY resources.
- Configure exact production origins, redirect allowlists, authentication policies, least-privilege roles, RLS, rate limits, abuse protection, and secure headers.
- Store provider secrets only in server-side secret storage; rotate credentials and document owners/expiry. Never ship service-role or provider secrets to browser code.
- Establish tested schema migrations, staged rollout, rollback, and release artifact provenance.

Operations:
- Add structured logs, request/transaction correlation IDs, error budgets, alert routing, uptime checks, RPC health and lag monitoring, and quote-provider failure monitoring.
- Define incident severity, on-call ownership, escalation, customer communication, evidence preservation, and security incident response.
- Configure encrypted backups and prove restore to an isolated environment; record RPO/RTO and restoration evidence.
- Create rollback and disaster-recovery exercises. A backup is not proven until restore succeeds.

Quality assurance:
- Run end-to-end tests on Chromebook/ChromeOS, desktop Chrome, Android Chrome, and supported wallet extensions.
- Test narrow screens, keyboard navigation, accessibility, slow/offline networks, auth expiry, wallet disconnect, and RPC outages.
- Test Devnet-only transactions with disposable test funds; do not use Mainnet customer funds for QA.
- Record browser, OS, wallet version, build SHA, network, results, and defects for every test run.

## Gate 8 — release candidate and Founder sign-off

**Status: BLOCKED.**

Release candidate evidence bundle must include:
- Exact immutable source commit and deployed artifact digest.
- Green required CI and reproducible build.
- Completed Gates 1–7 with evidence links.
- Independent security report and retest closure.
- Written legal/compliance opinion and jurisdiction/launch scope.
- Production environment, secrets, monitoring, backups, restore and rollback evidence.
- Full wallet/device QA results and known-issues list.
- Customer terms, risk disclosures, privacy notice, fee schedule (if any), support/complaints process, and incident contacts.
- Explicit Founder approval of the release candidate and separately scoped approval for any fee collection, Mainnet swap enablement, token minting, or other money-moving feature.

A release manager must verify every item and record a GO/NO-GO decision. Missing, stale, or ambiguous evidence means NO-GO.

## Evidence already verified in repository

- PR #106: audit-only Solana v0 transaction structural decoder — merged.
- PR #107: read-only chain context verification — merged.
- PR #108: partial known-program instruction audit — merged.
- PR #109: audit-only Jupiter Build response envelope validator — merged.
- PR #110: audit-only Jupiter Build v1 envelope support — merged after both required CI jobs passed.
- Existing PR #100–#105 add quote, preflight, auth, RLS, and regression protections; consult the Git history and engineering tracker for exact scope.

These changes are engineering evidence only. They do not complete Gates 1–8 and do not enable transaction execution.

## Required decision

**Current decision: NO-GO.** Keep Mainnet transaction signing/submission, customer-fund movement, custody, Olympus fee collection, and Sagi minting disabled until all applicable gates have evidence and the Founder separately approves the exact release scope.


## Evidence update — 2026-12-28 (PRs #112–#113)

The following merged changes are verified on `main` and are engineering foundations only:

- **PR #112** — read-only SPL Token / Token-2022 base-layout state audit. It reads the mint and token account at one RPC context and checks program owner, mint, authority, initialized/frozen state, decimals, and raw balances. It deliberately rejects extended/padded Token-2022 layouts. It does not derive/verify the associated token account address, decode Token-2022 extensions, or establish a controlled mint registry. Merge commit: `024204600e7cfb6baa814f0ba14c887d7c3c595d`.
- **PR #113** — pure wallet-effect reconciliation primitive. It compares pre/post lamport and token balance snapshots to expected effects, using integer-safe arithmetic and fail-closed validation. Its `snapshotComplete`, `innerInstructionsComplete`, `semanticCoverageComplete`, and `unknownCpiCount` inputs are caller-supplied assertions; the helper does not fetch or independently prove transaction metadata completeness and does not decode CPI. Merge commit: `f56aab8adf8bb04e890c8bebccfaab425088e9eb`.

Gate 2 remains **NOT COMPLETE**: Token-2022 extension support, associated-token-account derivation, trusted mint registry, and the remaining adversarial cases are outstanding. Gate 3 remains **NOT COMPLETE**: actual inner-instruction/CPI decoders and independently established metadata completeness are outstanding. PR #113 must not be treated as proof that all wallet effects are known.

The current decision remains **NO-GO**. No customer swap signing, broadcast, settlement, Mainnet fund movement, custody, platform-fee collection, or Sagi minting is enabled by these changes.
