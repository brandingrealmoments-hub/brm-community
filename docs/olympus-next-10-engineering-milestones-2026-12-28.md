# Olympus Exchange — next ten engineering and release milestones

Updated: 2026-12-28

This is an execution ledger, not a claim that the milestones are complete. The repository is still an audit-only / quote-only sandbox. A milestone is complete only when its acceptance evidence exists, required automated checks pass, and any required independent review is recorded.

| # | Milestone | Current status | Acceptance evidence / exit criteria |
|---:|---|---|---|
| 1 | Freeze the supported Solana program and version registry | NOT STARTED | Exact program IDs, deployed versions, upgrade authorities, supported clusters, provenance, and explicit unsupported list; independent reviewer approves registry. |
| 2 | Implement Jupiter instruction semantic decoder | BLOCKED ON 1 | Version-bound decoder for every supported Jupiter instruction, account role, mint, amount, destination, signer, writable account, and fee field; fixtures from independently verified transactions; unknown variants fail closed. |
| 3 | Implement supported DEX route decoders | BLOCKED ON 1 | Explicit DEX allowlist and version-specific decoders for every supported route leg; no symbol/label inference; split routes and multi-hop fixtures; unknown programs/layouts fail closed. |
| 4 | Establish complete CPI/inner-instruction audit | BLOCKED ON 1–3 | Validate trusted transaction metadata and nested CPI instructions; prove metadata completeness from the RPC response contract; decode every invoked program; reject missing/truncated/unknown inner instructions. A caller-provided boolean is not proof. |
| 5 | Complete token-account and Token-2022 policy | PARTIAL — PR #112 | Derive and verify token-account addresses; add controlled mint/decimals registry; decode supported extensions or explicitly reject them; test transfer fee, hook, permanent delegate, default frozen, confidential, and non-transferable cases. |
| 6 | Bind decoded semantics to total wallet-effect reconciliation | PARTIAL — PR #113 | Only decoder-produced effects may be reconciled; account creation/closure, rent, WSOL, ATA, tips, network fees, and all relevant token/lamport deltas are explained; adversarial route-split and failure fixtures pass. |
| 7 | Build and simulate an immutable customer-approved swap message | NOT STARTED | Exact message built from fresh immutable review; final-message simulation; fee/priority-fee bounds; blockhash expiry; wallet/version compatibility; complete readable review; no server-held keys. |
| 8 | Add customer-wallet signing and independent signature verification | NOT STARTED | Explicit per-swap user action; wallet-only signing; verify exact message bytes and signer set; test wallet rejection/switch/network switch/replay; remain disabled until external security review and separate release approval. |
| 9 | Add safe submission, settlement, idempotency, and recovery | NOT STARTED | Durable order state machine, signature-first recovery after uncertain sends, trusted confirmation/finality, reconciliation queue, duplicate/time-out/drop/expiry tests; no success state based on signature alone. |
| 10 | Production operations, independent reviews, and Founder release decision | BLOCKED / EXTERNAL | Separate production Supabase/Vercel, secrets/origins, monitoring, backup/restore/rollback, device QA, qualified security audit, jurisdiction-specific legal opinion, customer terms/support, exact release artifact, and separate Founder GO decision. |

## Non-negotiable safety boundaries

- Keep the current public app in paper-trading / read-only quote mode until all applicable milestones pass.
- Never use Mainnet customer funds as a test environment or assume Jupiter supports a safe Devnet route without provider verification.
- Never request or store seed phrases or customer private keys; customer signatures must be produced in the customer's wallet.
- No custody, Olympus fee collection, token minting, liquidity commitments, or automated trading bots are included in these milestones.
- Engineering PR approval does not substitute for independent security review, legal clearance, or the separate Founder release decision.
- If any instruction, CPI, token extension, account role, fee, debit, or settlement outcome is unknown, fail closed.

## Verified merged evidence as of this update

- PR #110: Jupiter Build v1 envelope structure support.
- PR #111: eight-gate production readiness plan.
- PR #112: read-only token-state audit foundation (not full Token-2022 support).
- PR #113: wallet-effect reconciliation primitive (not a CPI decoder).

The latest main commit recorded for PR #113 is `f56aab8adf8bb04e890c8bebccfaab425088e9eb`. No live swap execution capability is represented by these commits.


## Evidence refresh — 2027-01-02

This refresh supersedes earlier milestone statuses where newer merged evidence exists. It does not change the NO-GO release posture.

| # | Current status | Verified position as of 2027-01-02 |
|---:|---|---|
| 1 | BLOCKED / NOT APPROVED | The program registry remains empty for independently reviewed execution allowlisting. No Jupiter/DEX program version is approved for customer swaps. |
| 2 | BLOCKED / PARTIAL | Jupiter v6 route recognition is structural candidate detection only; semantic decoding and reviewed deployed-version binding are absent. |
| 3 | PARTIAL / BLOCKED | Constrained Raydium CPMM structural/effect checks exist, but no complete, independently reviewed DEX route decoder set exists. |
| 4 | PARTIAL / FAIL-CLOSED | Nested CPI and observed-effect checks are increasingly constrained. PR #202 enforces one-to-one Raydium transfer matching; unknown or incomplete semantics remain rejected. RPC metadata completeness and provider trust are not independently proven. |
| 5 | PARTIAL / FAIL-CLOSED | PR #203 explicitly rejects unsupported token-account lifecycle changes. PR #204 narrows the SPL transfer audit to the supported legacy TransferChecked layout. Token-2022 extensions and lifecycle effects remain unsupported. |
| 6 | PARTIAL / FAIL-CLOSED | Wallet snapshot/effect reconciliation primitives and constrained observed CPI binding exist. They do not establish complete effects for all routes, fees, rent, WSOL, ATA lifecycle, or unknown CPI. |
| 7 | NOT STARTED FOR CUSTOMER SWAPS | The UI can review a quote-only intent; immutable transaction construction, final-message simulation, and full decoded-message review are not implemented. |
| 8 | FOUNDATION ONLY | Signed-byte cryptographic verification exists, but the customer wallet signing/approval integration is not implemented. PR #206 hardens provider-bound account-change/disconnect lifecycle and was merged after both required CI checks passed. |
| 9 | PARTIAL / NOT DEPLOYED | Pure submission recovery and durable-ledger argument preparation exist. The durable-ledger migration is not deployed; no production RPC send, settlement, or reconciliation service is active. PR #207 adds recovery/coordinator tests to required CI and is pending validation. |
| 10 | BLOCKED / EXTERNAL | Production operations, restore/rollback evidence, device QA, independent security review, legal/compliance review, support and Founder release decision remain outstanding. |

### Newly verified engineering evidence

- PR #197–#204 add increasingly strict token-account, instruction, CPI-effect and transfer-validation controls; these are constrained audit foundations, not full swap semantics.
- PR #206 merged as 86fa5e9b44fd5a76862d64d53de649804344ca6c after both required CI checks passed. It hardens wallet provider lifecycle handling; it adds no signing or transaction submission.
- PR #207 adds CI execution of the signed-transaction recovery policy and submission-ledger coordinator tests. It must remain unmerged until both required checks pass.

### Recommended execution order from this refresh

1. Keep the execution program registry empty until exact program deployments, versions, upgrade authorities, provenance and independent approval are evidenced.
2. Select one Jupiter instruction/version and produce a byte-level semantic decoder plus independently verified fixtures; reject all other variants.
3. Select one DEX route leg at a time and implement exact version-bound decoders, beginning only after the registry gate.
4. Prove RPC inner-instruction metadata completeness from provider contracts and adversarial fixtures; never accept caller booleans as proof.
5. Finish associated-token-address derivation and explicit Token-2022 extension rejection/coverage before expanding token support.
6. Make wallet effects exclusively decoder-produced and cover rent, ATA, WSOL, network fees, platform fees, splits and multi-hop cases.
7. Implement immutable Build-message construction and exact-message simulation only after the semantic allowlists are independently reviewed.
8. Integrate wallet-only signing and cryptographic signature verification behind an off-by-default release gate.
9. Deploy the durable ledger only after migration review and backup/restore rehearsal; then build a single-send RPC adapter and signature-first recovery with idempotency tests.
10. Complete production infrastructure, independent security and legal reviews, device QA, customer disclosures and a separate Founder GO decision.

**Release decision remains NO-GO:** Mainnet swaps, customer-fund movement, custody, Olympus fee collection, automated trading and Sagi minting remain disabled. The public experience remains a paper-trading / read-only sandbox.
