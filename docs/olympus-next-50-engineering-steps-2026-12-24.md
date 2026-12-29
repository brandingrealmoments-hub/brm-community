# Olympus Exchange · Next 50 Engineering Steps
Updated: 2026-12-27

## Release boundary

The approved first-release direction is a non-custodial Solana swap interface: users connect their own wallets and approve each transaction in their wallet. Olympus does not custody user assets. This tracker does not authorize production deployment, Mainnet signing/submission, fees, token minting, liquidity commitments, or spending. Those require separate technical, legal, security, and Founder release gates.

## Current milestone

| # | Work item | Status |
|---:|---|---|
| 1 | Confirm Devnet memo-signing harness CI | PASS — PR #98 merged; run 203 |
| 2 | Require exact SOL input mint and USDC output mint in quote response | PASS — PR #100 merged; run 52048156574 |
| 3 | Require exact requested input amount in quote response | PASS — PR #100 merged; run 52048156574 |
| 4 | Require a positive minimum-output threshold not greater than quoted output | PASS — PR #100 merged; run 52048156574 |
| 5 | Add browser regressions for wrong mint pair and inconsistent minimum output | PASS — PR #100 merged; run 52048156574 |
| 6 | Confirm all checks pass on this milestone branch | PASS — run 52048156574 |
| 7 | Review quote Edge Function response contract and server-side validation | PASS — PR #100 merged; run 52048156574 |
| 8 | Add quote response schema/version validation and reject unknown shapes | PASS — PR #100 merged; run 52048156574 |
| 9 | Bind each review snapshot to exact quote fields and quote age | PARTIAL — frozen quote-only snapshot includes exact mints, amounts, selected slippage, wallet/destination/fee payer and 30-second expiry; execution-intent binding still pending. |
| 10 | Add wallet account-change, disconnect, and quote invalidation race tests | PARTIAL — PR #103 merged; compatibility and stale-review invalidation tests pass, but a complete transaction-bound race test remains pending. |
| 11 | Add request cancellation and out-of-order response tests | PASS — PR #100 merged; CI run 52048156574 |
| 12 | Add explicit quote expiry countdown and refresh behavior | PASS — PR #101 merged; CI run 52050617938 |
| 13 | Validate price-impact bounds and malformed numeric fields | PASS — PR #101 merged; CI run 52050617938 |
| 14 | Validate route-plan structure without rendering untrusted HTML | PASS — PR #101 merged; CI run 52050617938 |
| 15 | Validate fee basis points, amount strings, and fee-mint address shape | PASS — PR #101 merged; CI run 52050617938; authoritative mint-decimal lookup remains pending |
| 16 | Add supported-token allowlist and mint metadata provenance | PARTIAL — exact SOL/USDC pair is allowlisted; broader verified-token metadata registry pending |
| 17 | Add user-configurable slippage ceiling with safe default and hard maximum | PARTIAL — PR #102 merged; 1% default and selectable 0.25–3% quote-review ceiling; transaction-level enforcement remains pending. |
| 18 | Add SOL balance and estimated network-fee preview without signing | PARTIAL IN PR — read-only confirmed SOL balance preview added; exact network fee intentionally unavailable until a real transaction message exists |
| 19 | Add destination wallet and fee-payer identity checks | PARTIAL IN PR — review binds intended destination and fee payer to connected wallet; actual transaction identity validation remains pending until transaction construction is reviewed |
| 20 | Define immutable swap-review snapshot schema | PARTIAL — frozen quote-only review snapshot includes wallet, destination, fee payer, slippage ceiling, mints, amounts, and expiry; executable intent schema blocked on transaction design |
| 21 | Design Jupiter Swap API adapter against current documented API version | DESIGN COMPLETE IN PR — Build-style audit boundary documented; no transaction request or execution code added. |
| 22 | Verify whether the selected provider supports a safe test-cluster route | BLOCKED — provider capability confirmation |
| 23 | Keep Devnet memo signing isolated from any swap transaction code | PASS — static and browser regression checks assert the quote-only swap module contains no signing/submission methods; Devnet memo harness remains separately scoped. |
| 24 | Add transaction deserialization and instruction allowlist design | PARTIAL — SDK-backed unsigned v0 structural deserialization, account expansion, exact supplied ALT-set checks, digest, and offline fixtures; program-specific semantic decoders, trusted chain lookups, and live wiring remain blocked. |
| 25 | Reject unexpected programs, accounts, fee transfers, and token approvals | PARTIAL IN PR — reference gate rejects unknown programs/kinds/accounts, role spoofing, writable-flag escalation, transfers, approvals, authority changes, tips, and extra fee recipients; account/program policy remains test-only and no production registry exists yet. |
| 26 | Verify transaction fee payer equals the connected customer wallet | PARTIAL IN PR — reference gate checks fee payer and required signer against customer wallet; not yet applied to a deserialized chain transaction. |
| 27 | Verify transaction input/output mints and amounts against approved review | PARTIAL IN PR — reference gate checks exact approved mint pair and input amount; actual token-account/instruction reconciliation remains pending. |
| 28 | Verify minimum output, slippage, and quote expiry immediately before signing | PARTIAL IN PR — reference gate checks minimum output, slippage floor, and quote expiry; no signing path exists. |
| 29 | Add blockhash expiry and stale-transaction rejection tests | PARTIAL IN PR — reference gate rejects an unverified/stale-blockhash flag; real blockhash lookup and expiry tests remain pending. |
| 30 | Add wallet adapter compatibility tests for Phantom and Solflare | PASS — PR #103 merged; namespaced/legacy Phantom, Solflare, no-wallet fallback, and no-signing/submission assertions pass. |
| 31 | Add explicit customer-only sign action with no automatic signing | NOT STARTED |
| 32 | Add independent signature verification for a swap transaction | NOT STARTED |
| 33 | Add a separately approved submission adapter with no retry ambiguity | NOT STARTED |
| 34 | Add transaction status polling and finalized settlement handling | NOT STARTED |
| 35 | Add idempotent order intent and duplicate-submit prevention | NOT STARTED |
| 36 | Add failed, expired, dropped, and partially observed transaction recovery | NOT STARTED |
| 37 | Add reconciliation between wallet signature, chain result, and UI state | NOT STARTED |
| 38 | Add two-account and adversarial authorization tests | PASS — PR #104 merged; CI replay verifies owner isolation across accounts, orders, positions, and ledger plus stranger denial. |
| 39 | Independently review SECURITY DEFINER functions and RLS policies | BLOCKED — independent qualified reviewer; automated regression guard is being added in PR #105 but does not replace independent review. |
| 40 | Verify Founder-only authorization server-side, not by UI visibility | PASS — PR #104 merged; reconstructed replay verifies exact Founder subject, non-Founder 42501 denial, and anon execute denial. Independent review remains pending. |
| 41 | Create separate production Supabase project and least-privilege roles | BLOCKED — explicit production approval |
| 42 | Configure production secrets, origins, rate limits, and key rotation | BLOCKED — production environment |
| 43 | Add monitoring, alerting, audit logs, and incident response runbook | NOT STARTED |
| 44 | Test backup, restore, rollback, and disaster recovery | NOT STARTED |
| 45 | Complete independent Solana transaction/security audit | BLOCKED — qualified auditor |
| 46 | Complete jurisdiction-specific legal/compliance review for exchange activity | BLOCKED — qualified counsel |
| 47 | Define customer disclosures, support, complaints, and risk warnings | NOT STARTED |
| 48 | Complete Chromebook, desktop browser, Android, and real-wallet QA | BLOCKED — device QA |
| 49 | Complete release-candidate acceptance tests and Founder sign-off | BLOCKED — all prior gates |
| 50 | Production launch only after all gates pass and separate explicit approval | BLOCKED — not authorized |

## Step 5–7 implementation boundary (PR branch)

- Step 5: the Jupiter Build-style adapter architecture and audit stages are documented. Provider-supported test-cluster routing is not established, and no provider transaction endpoint is called.
- Step 6: a reference-only, fail-closed validator checks decoded audit records for wallet identity, mint/amount/slippage/expiry, required signers, program and instruction allowlists, explicit account-role/writable/signer policy, lookup-table resolution flags, and unexplained debits/fees/approvals. It is not a transaction deserializer and is not wired into the application.
- Step 7: adversarial unit tests cover altered wallet, mint, amount, output threshold, slippage, unknown program, approval/transfer instruction, unapproved account, extra signer, unresolved lookup table, unexplained debit, extra fee recipient, stale blockhash flag, and expired quote.
- These are design and reference-validation deliverables only. They do not certify any transaction as safe or enable signing/submission. Real program decoders, curated allowlist provenance, on-chain lookup-table resolution, chain-derived blockhash checks, and independent audit remain release blockers.


## Founder authorization and customer isolation milestone (PR branch)

- Step 38: the disposable PostgreSQL replay seeds two customer subjects with distinct paper accounts, orders, positions, and ledger entries. Each authenticated subject must see only its own row in each table; an unrelated subject must see zero rows. All fixtures are inside a transaction and rolled back.
- Step 40: the reconstructed Development baseline now includes the live Founder snapshot RPC contract. CI asserts that an ordinary authenticated customer is denied with SQLSTATE 42501, the exact Founder subject can read aggregate counts, the anonymous role cannot execute the function, and the snapshot contains no member email or user ID fields.
- The Founder browser page continues to call the server-side RPC; its email comparison is a user-interface gate only and is not treated as the authorization boundary.
- No live Supabase project schema, grants, policies, user records, secrets, or production data were modified. These are disposable replay tests and do not constitute an independent security audit.

## Current safety invariants

- No Mainnet swap transaction is built, signed, or submitted by the current implementation.
- Live quote review snapshots are immutable and expire locally after 30 seconds; they are not executable order intents.
- The browser enforces a 1% default slippage ceiling and a 3% hard UI maximum against the quote's minimum-output threshold; this is a quote-review guard, not transaction enforcement.
- The Devnet test harness signs only a Memo-program test transaction after a separate user click; it never broadcasts it.
- No private keys, seed phrases, or wallet custody are requested.
- No Olympus platform fee collection, token mint, liquidity commitment, or paid service is enabled.
- A passing CI run is evidence for automated checks only, not a security audit or production approval.

## Evidence links

- PR #96 Devnet signature harness: https://github.com/brandingrealmoments-hub/brm-community/pull/96
- Prior passing run 203: https://github.com/brandingrealmoments-hub/brm-community/actions/runs/51681972968
- Quote integrity milestone branch: feat/olympus-quote-integrity-and-launch-50-steps-2026-12-24


## SECURITY DEFINER and RLS regression guard (PR #105)

- Adds disposable PostgreSQL catalog assertions for all three Olympus SECURITY DEFINER functions: expected function count, postgres ownership, fixed function-level search_path, and no PUBLIC EXECUTE grant.
- Verifies RLS remains enabled on all five paper/rate-limit tables; the four customer tables retain only authenticated owner-scoped SELECT policies; the quote rate-limit table has no direct API policy.
- These checks protect the reconstructed CI baseline from accidental privilege drift. They do not inspect or modify the live Supabase project and do not constitute an independent security review.


## Unsigned Solana v0 structural decoder milestone (PR branch)

- Adds a pinned @solana/web3.js-backed decoder for unsigned v0 transaction bytes. It expands static/lookup-table account keys, compiled instruction program IDs/data, signer/writable flags, blockhash, and message digest.
- Requires the exact lookup-table account set referenced by the message; rejects malformed payloads, unsupported versions, signed transactions, and unresolved/mismatched lookup tables.
- Offline synthetic Memo fixtures verify structural parsing and rejection paths. No Jupiter API, RPC, wallet, Mainnet, signing, or broadcast is used.
- Instruction semantics intentionally remain undecoded; this output is not a safety verdict and is not connected to the app.\n

## Read-only chain context milestone (PR branch)

- Added `olympus-solana-chain-context.js`, an injected-connection, read-only resolver for current slot, recent-blockhash validity, and exact address lookup table retrieval.
- Added offline mocked-RPC tests for valid/invalid blockhash observations, unavailable lookup tables, malformed message versions, and RPC failures.
- Added the test to the Olympus sandbox CI workflow.
- This is an observation layer only. It does not declare a transaction safe, verify semantic instruction behavior, or authorize signing/submission. RPC results are time-sensitive and require independent review.


## Known-program instruction audit milestone (PR branch)

- Added partial strict decoders for System Program native transfers and selected SPL Token / Token-2022 transfer, approval, authority, mint, burn, close, freeze, and thaw variants.
- Recognized high-risk operations are surfaced by explicit semantic kind; malformed lengths, unknown variants, and unregistered programs fail closed.
- Added offline fixtures for native transfer, token transfer, checked transfer, malformed payloads, and unregistered programs; included in CI.
- This is intentionally not a Jupiter/DEX swap decoder. Program-specific swap semantics, account ownership/mint checks, token extensions, CPI behavior, complete instruction schemas, and full transaction effect reconciliation remain blocked. The partial decoder cannot authorize signing or submission.

 
## Jupiter Swap API V2 Build envelope audit milestone (PR branch)
 
- Added an offline normalizer for every documented V2 Build instruction group: compute budget, setup, swap, cleanup, other, and optional tip.
- Validates v0 and v1 transaction-version envelopes, version-specific compute-budget/lookup-table fields, instruction program/account/data shape, and blockhash metadata before any semantic inspection.
- Runs the existing partial known-program decoder over every top-level instruction. Any unregistered Jupiter/DEX, compute-budget, ATA, or other instruction remains unresolved and makes the audit return a blocked result rather than a pass.
- Tests cover all instruction groups, malformed payloads, malformed lookup-table/blockhash metadata, unsupported transaction version, and unknown-program fail-closed behavior.
- This is structural intake plus partial top-level decoding only. It does not decode Jupiter swap semantics, DEX CPI/inner instructions, Token-2022 extensions, trusted chain state, or total wallet effects. It is not wired into the app and cannot authorize signing/submission.


## Jupiter Swap API V2 transaction-version envelope coverage (PR branch)

- Extends the offline audit-only Build response validator to explicitly support documented v0 and v1 envelope shapes.
- v0 requires the instruction-based compute-budget group and a lookup-table address map; v1 requires an empty compute-budget instruction group, an empty lookup-table map, and a decimal-string `computeUnitPrice` field.
- Rejects mismatched version-specific fields and malformed compute-unit price values. Both versions still require the validated blockhash metadata and normalized instruction groups.
- Adds offline fixtures for valid v1 intake and malformed v1 compute-budget, lookup-table, and compute-unit price fields; existing v0 fail-closed fixtures remain.
- This adds structural compatibility only. It does not verify price reasonableness, compile a v1 message, resolve trusted chain state, decode Jupiter/DEX/CPI semantics, reconcile wallet effects, or authorize signing/submission.


## Strict transfer and CPI semantic audit milestones (December 29, 2026)

- PR #123 narrows known-program semantic decoding to exact System Program native SOL transfers and legacy SPL Token Transfer / TransferChecked. Native transfers require a signing source and writable source/destination; legacy SPL transfer roles are validated by the dedicated account-role audit.
- Token-2022, approvals, authority changes, mint/burn/close/freeze/thaw operations, unsupported System instructions, and unknown programs fail closed in this swap-audit decoder.
- A successfully decoded transfer is explicitly marked `policyAllowed: false`; decoding is classification only and cannot authorize signing or submission.
- The CPI semantic audit milestone adds account signer/writable derivation from the message header (or parsed account metadata), converts observed base58 instruction data, and applies the same strict decoder to outer and inner instructions.
- Missing inner-instruction metadata, incomplete account privileges, malformed data, Token-2022, or any unknown/unsupported CPI blocks the semantic audit.
- The `cpiMetadataComplete` option is a caller assertion, not proof of RPC-provider authenticity or metadata completeness. The module remains offline/audit-only and is not wired into the app's swap path.
- These milestones do not decode Jupiter/DEX swap instructions, validate token-account mint/ownership/extension state, reconcile complete wallet effects, construct transactions, sign, submit, settle, or authorize a launch. Steps 24–29 remain partial until those broader capabilities are independently implemented and reviewed.


## Canonical Associated Token Account identity milestone (December 29, 2026)

- Added a deterministic ATA derivation audit using the wallet owner, mint, token-program ID, and Associated Token Program seeds for both legacy SPL Token and Token-2022.
- Added an identity comparison that blocks a supplied token-account address unless it exactly matches the derived canonical ATA for the requested wallet/mint/program tuple.
- Added adversarial fixtures for wallet mismatch, mint mismatch, invalid keys, unsupported token programs, and both supported token-program derivation domains.
- This is address identity only. It does not fetch or verify on-chain account data, token-account owner/mint/state, Token-2022 TLV extensions, RPC authenticity, transaction semantics, or total wallet effects. Successful identity matching is explicitly policy-disallowed and never authorizes signing or submission.
- The new module is not connected to the application swap path. Jupiter/DEX decoders, trusted chain-state integration, effect reconciliation, customer transaction signing, submission, settlement, independent security review, and legal/operational clearance remain outstanding.


## Token-account authority-state hardening milestone (December 29, 2026)

- The read-only token-state audit now decodes the optional delegate, close-authority, mint-authority, and freeze-authority public keys from the exact legacy/base token layouts.
- Any active token-account delegate is rejected, as is a nonzero delegated amount without a delegate. A close authority is accepted only when it matches the expected wallet authority.
- Mint and freeze authorities are surfaced explicitly in the audit result so downstream review cannot mistake their presence for an authority-free mint.
- Added adversarial fixtures for delegated balances, foreign close authority, owner close authority, and present mint/freeze authorities.
- Token-2022 extension-bearing layouts remain rejected. This is still a read-only parser over caller-supplied RPC connection output; it does not authenticate the RPC provider, decode Jupiter/DEX semantics, reconcile total swap effects, authorize a transaction, or enable signing/submission.


## Canonical SPL option-payload and native-account audit milestone (December 29, 2026)

- Enforce canonical zero-filled payload bytes when SPL COption tags encode None for delegate, native reserve, close authority, mint authority, and freeze authority.
- Decode the native-reserve COption and expose wrapped-native-account status and reserve lamports in the read-only audit output.
- Add adversarial cases for noncanonical None payloads and a valid wrapped-native token-account fixture.
- This remains an audit parser only. It does not decode Token-2022 TLV extensions, authenticate RPC provenance, interpret Jupiter/DEX swap instructions, or authorize signing/submission.


## Native-reserve mint/program consistency milestone (December 29, 2026)

- The read-only token-state audit now accepts a populated native-reserve COption only when the token account's mint is the canonical wrapped-SOL mint and the owning program is the legacy SPL Token program.
- Added adversarial fixtures for a non-native mint carrying a native reserve and a Token-2022 account carrying native-reserve metadata; both fail closed.
- This consistency check does not establish RPC provenance, parse Token-2022 extensions, decode swap instructions, reconcile complete transaction effects, or authorize signing/submission.


## Wrapped-SOL lamport reconciliation milestone (December 29, 2026)

- For a canonical legacy SPL wrapped-SOL account, compare the RPC account's lamport balance with the token amount plus the encoded native rent reserve.
- Reject missing/unsafe numeric lamport values and any mismatch; expose the observed lamport balance in the read-only result.
- Add fixtures for exact balance, one-lamport discrepancy, and unsafe numeric input.
- This is a single-account consistency check over one RPC response, not RPC-provider authentication or complete transaction-effect reconciliation. It does not enable swap signing/submission.


## Mint-authority risk policy milestone (December 29, 2026)

- Added a separate conservative policy audit that consumes only a successful read-only token-state snapshot and, by default, blocks mints with an active mint authority or freeze authority.
- The policy can explicitly relax either requirement for future reviewed asset classes, but the result always states that execution is not authorized.
- Added tests for clean immutable mint state, active mint authority, active freeze authority, explicit disclosure-only override, failed upstream audit, and malformed policy flags.
- This is a risk classification gate only. It does not authenticate RPC provenance, prove liquidity or token legitimacy, inspect Token-2022 extensions, decode swap semantics, reconcile total wallet effects, or enable signing/submission.


## Bound canonical ATA and token-state snapshot milestone (December 29, 2026)

- Added a composite read-only audit that first validates token-account and mint data in one RPC context, then derives the canonical ATA from the expected wallet, mint, and observed token program and requires the supplied account address to match.
- The composite result binds the account address, wallet authority, mint, token program, token amount, decimals, mint/freeze authority state, and observed context slot into one report.
- Added fixtures for a valid canonical ATA snapshot, a non-ATA address, unsupported account owner program, and missing wallet identity.
- The composite audit remains non-authorizing. It does not authenticate the RPC provider or prove account data completeness, parse Token-2022 extensions, decode Jupiter/DEX instructions, reconcile all transaction effects, or enable signing/submission. Token-2022 extended layouts continue to fail closed in the underlying state parser.


## Complete lamport account-index coverage gate (December 29, 2026)

- Hardened wallet-effect reconciliation to require pre- and post-transaction lamport snapshots to contain exactly one entry for every account index in the message account-key range.
- Rejects snapshots that omit an account index even when the caller sets the snapshot-complete flag, and retains duplicate, out-of-range, set-mismatch, and unexplained-delta checks.
- Added an adversarial fixture for incomplete pre/post lamport coverage.
- This is a structural consistency check. It cannot independently prove that an RPC provider returned authentic or complete metadata, and caller-supplied CPI/semantic coverage flags remain untrusted. It does not authorize signing or submission.


## Versioned Solana program decoder registry contract (December 29, 2026)

- Hardened each independently approved program registration to identify an exact decoder ID and semantic version, account-role schema version, supported instruction-kind list, and supported transaction message versions.
- Registry validation rejects missing or malformed decoder metadata, empty/duplicate instruction-kind lists, unsupported message versions, and invalid schema versions. The default registry remains empty; no Jupiter or DEX program is approved by this change.
- Added adversarial registry fixtures for malformed decoder IDs/versions, empty instruction-kind declarations, invalid account-role schema versions, and unsupported message versions.
- This is governance/schema validation only. It does not implement a Jupiter/DEX decoder, verify deployment binaries or on-chain program state, or authorize signing/submission.


## Versioned registry-gated semantic dispatch milestone (December 29, 2026)

- Added a runtime dispatch gate that resolves each instruction's exact program ID and cluster against the approved program registry before invoking a decoder implementation.
- Decoder dispatch requires an exact decoder ID, semantic version, account-role schema version, supported message version, and supported instruction kind. Program/decoder mismatches and unknown implementations fail closed.
- Jupiter Build audit now uses this gate for every top-level instruction. The default production registry is empty, so all instructions remain unresolved until independent program deployment evidence and review are recorded.
- The only built-in decoder implementations classify native SOL transfers and legacy SPL Token Transfer/TransferChecked. They remain policy-disallowed. No Jupiter/DEX swap decoder has been added.
- Added offline fixtures proving successful test-only dispatch and rejection of unapproved program/cluster, unsupported message version, decoder version mismatch, and unsupported decoded kind. The fixtures do not add a real program to the production registry.
- This milestone connects the versioned registry contract to the audit path; it does not establish deployment facts, decode Jupiter/DEX swaps or CPI effects, verify token state, reconcile all wallet effects, construct/sign/submit transactions, or authorize launch.


## Finalized RPC transaction observation adapter milestone (December 29, 2026)

- Added an injected-connection, read-only adapter that requests transactions at finalized commitment with an explicit supported transaction-version ceiling.
- The adapter checks the requested signature against the returned transaction, requires successful transaction metadata, loaded-address arrays, inner-instruction metadata, pre/post lamport and token balance arrays, and exact lamport account-index coverage before resolving outer/CPI account indexes.
- Observed outer and inner instructions are passed to the existing strict semantic audit. Unknown and unsupported programs remain unresolved; a structurally valid observation does not imply semantic approval.
- Added mocked-RPC adversarial tests for missing transaction/metadata, signature mismatch, transaction error, missing/truncated inner metadata, malformed loaded addresses, balance coverage mismatch, missing token snapshots, provider failure, non-finalized commitment, and unknown CPI.
- RPC evidence is explicitly provider-attested, not cryptographically authenticated. A provider can omit or truncate metadata; the adapter cannot prove completeness. It does not yet feed a provenance-bound evidence type into wallet-effect reconciliation, authenticate independent providers, or authorize signing/submission.
- No RPC endpoint, credentials, wallet, live transaction, or customer funds are used by the tests.
