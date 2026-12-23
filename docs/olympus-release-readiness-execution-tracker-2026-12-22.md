# OLYMPUS EXCHANGE — release-readiness execution tracker

**Updated:** 2026-12-22  
**Status:** engineering preparation only — NOT production-ready, NOT a live exchange.  
**Scope:** OLYMPUS EXCHANGE · MAYHEM only. This tracker does not authorize money movement, mainnet transactions, deposits, withdrawals, token issuance, fee collection, or production deployment.

## Current verified baseline

The following checks were performed read-only against the Olympus Development Supabase project and the GitHub source on 2026-12-22:

- Development project reported healthy; PostgreSQL 17.
- Five Olympus public tables exist: paper accounts, paper orders, paper ledger, paper positions, and quote rate limits.
- RLS is enabled on all five tables. Owner-scoped SELECT policies were found on the four user-owned paper tables; the quote-rate-limit table has no direct client policy.
- Three reviewed SECURITY DEFINER functions are callable by authenticated users; anonymous execution is denied. These functions still require independent review.
- The designated Founder identity exists in the Development project's auth user table.
- The five-table schema has 25 constraints and eight indexes; no Olympus table triggers were found.
- The sampled paper data passed the checked invariants: no negative cash/positions, duplicate order idempotency groups, or orphaned order/ledger references. Current sample contained six paper orders, six ledger entries, two positions, one paper account, and zero quote-rate-limit rows.
- The Solana browser module is quote-only. Static source inspection found no wallet transaction signing, transaction submission, or transaction instruction construction.
- The Jupiter quote Edge Function requires JWT authentication and uses rate limiting and origin checks. It is not a swap-execution service.
- Existing Mayhem agents remain simulations. Sagi remains unminted. No liquidity or real fee collection is configured.
- The current codebase has existing draft work: PR #67 (sandbox/live-discovery staging), PR #75 (live Solana upgrade plan), and PR #76 (quote transparency). These are not production approvals.

These are point-in-time checks, not a penetration test, independent audit, production certification, or guarantee against undiscovered defects.

## Twenty implementation priorities and honest status

| # | Priority | Status | Exit evidence required |
|---|---|---|---|
| 1 | Establish a separate production environment | BLOCKED / NOT VERIFIED | Explicitly provisioned production resources, isolated credentials, access controls, and documented rollback. Do not repoint the sandbox. |
| 2 | Define production database permissions | NOT DONE | Reviewed grants, RLS, policies, RPC permissions, secret boundaries, and least-privilege matrix. |
| 3 | Independently review privileged database functions | BLOCKED | Independent reviewer examines all SECURITY DEFINER definitions, ownership checks, search_path, grants, dynamic SQL, and data access. |
| 4 | Strengthen Founder authorization | NOT VERIFIED | Server-enforced Founder role, session lifecycle, recovery controls, audit trail, and negative tests; UI hiding alone is insufficient. |
| 5 | Complete two-account isolation tests | PARTIAL | Two independent disposable authenticated sessions; REST/RPC cross-account, guessed-ID, direct-write, concurrency, idempotency, and rollback tests. |
| 6 | Finalize supported Solana wallet adapters | NOT DONE | Supported wallet/provider matrix, network validation, account-change handling, disconnect/reconnect tests, and compatibility review. |
| 7 | Build server-side order-intent validation | NOT DONE | Strict schemas, authenticated ownership, replay resistance, expiry, amount bounds, and deterministic rejection tests. |
| 8 | Implement supported-mint validation | NOT DONE | Maintained mint/program allowlists, token metadata verification, decimal checks, and malicious-token rejection. |
| 9 | Add slippage and spending limits | NOT DONE | Enforced server-side limits, minimum-output checks, quote expiry, user-visible disclosures, and boundary tests. |
| 10 | Implement explicit wallet confirmation | NOT DONE | Human-readable transaction preview, exact account/network/amount/fee disclosure, explicit user signature, and cancellation paths. |
| 11 | Build transaction submission handling | NOT DONE | Reviewed, idempotent submission service; no private keys in server storage; devnet-only validation first. |
| 12 | Build independent signature verification | NOT DONE | Verify returned signature, signer, message, expected instructions, recent blockhash/expiry, and chain result independently. |
| 13 | Implement settlement reconciliation | NOT DONE | Confirmed on-chain state reconciled against immutable internal order/ledger records, including timeout and partial-failure handling. |
| 14 | Build idempotent live order records | NOT DONE | Durable unique request identity, retry safety, duplicate/concurrent tests, and atomic state transitions. |
| 15 | Implement verified fee accounting | NOT DONE | Legally reviewed fee model, verified fee account and mint decimals, exact calculation, reconciliation, disclosures, and refund/error policy. |
| 16 | Add a Founder emergency kill switch | NOT DONE | Server-side pause that blocks new execution, tested under failure and with documented recovery authority. |
| 17 | Add monitoring and incident alerts | NOT DONE | Logs, metrics, alert routing, privacy-safe retention, operational owner, and tested incident runbooks. |
| 18 | Complete security and compliance reviews | BLOCKED | Independent Solana/application security review plus jurisdiction-specific legal/compliance sign-off. |
| 19 | Run test-network acceptance tests | NOT DONE | Isolated devnet wallets and test tokens; no mainnet funds; repeatable end-to-end evidence and rollback. |
| 20 | Production release gate | BLOCKED | All prior gates passed, documented approvals for exact release, tested emergency pause, backup/restore evidence, and post-release monitoring plan. |

## Additional blockers confirmed or requiring verification

1. Real transaction construction, signing, submission, confirmation, and settlement are absent from the inspected browser integration.
2. The quote function is not an execution backend and must not be treated as one.
3. The Development project's SECURITY DEFINER functions require independent review even though anonymous EXECUTE was denied.
4. Separate real authenticated browser sessions and true concurrent API tests remain outstanding.
5. A private full-page preview and real desktop browser validation remain outstanding; mocked CI is not a substitute.
6. Android/device validation, wallet-provider lifecycle tests, and accessibility checks remain outstanding.
7. Leaked-password protection was previously reported disabled on the Free plan; current account-level remediation/availability must be checked with Supabase. Do not weaken authentication to avoid this warning.
8. The production environment's configuration, secrets, database permissions, monitoring, and rollback have not been certified in this pass.
9. Independent security review, legal/compliance review, token screening, brand clearance, and customer support/incident processes are not complete.
10. Sagi remains unminted; token authority, metadata, liquidity, and fee recipient are intentionally not configured.

## Safe work completed in this pass

- Rechecked repository metadata and existing open Olympus PRs to avoid duplicating or merging draft work.
- Rechecked the Development project's tables, RLS/policy posture, function execution grants, schema counts, and paper-data invariants.
- Rechecked the quote-only wallet integration and quote Edge Function boundary.
- Preserved the existing paper sandbox and left both Development and production databases unchanged.
- No secrets, wallet keys, production settings, token authorities, liquidity, fees, or transaction execution paths were changed.

## Release rules

- Keep the sandbox and its simulated Mayhem agents separate from real markets and customer order flow.
- Never describe quote retrieval as trade execution.
- Never store user private keys or request seed phrases.
- Do not enable deposits, withdrawals, custody, token minting, liquidity, fee collection, or mainnet trading until all required reviews and acceptance tests pass.
- CI, static review, and a draft PR do not constitute an independent security audit or launch approval.
- Any future money-moving or irreversible action requires a separate, exact Founder approval after the implementation and its risks are presented.

## Current decision

**NO-GO for a real-money launch.** Continue with isolated, test-only engineering and independent review. Do not merge this tracker as a production change or treat this document as implementation of the listed systems.
