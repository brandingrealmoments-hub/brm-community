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
