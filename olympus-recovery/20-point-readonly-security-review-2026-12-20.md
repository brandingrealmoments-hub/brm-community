# Olympus Exchange — 20-point read-only Development security review

**Date:** 2026-12-20  
**Scope:** Olympus Development only (`hcozvaoriwnepkymkhkx`)  
**Method:** Read-only Supabase project inspection, SELECT-only SQL, GitHub source inspection, and source-to-deployment comparison.  
**Production:** Not accessed or modified.  
**Backup work as of this review date:** No password reset, export, or restore had been attempted. Founder subsequently authorized safe Development recovery work on 2026-12-22; no backup is claimed until independently evidenced.

## Twenty checks

| # | Check | Result | Evidence / qualification |
|---:|---|---|---|
| 1 | Correct project identity | PASS | Project name is Olympus Development; ref is `hcozvaoriwnepkymkhkx`. |
| 2 | Project health | PASS | Supabase reports `ACTIVE_HEALTHY`. |
| 3 | PostgreSQL compatibility | PASS | PostgreSQL 17.12.0.010; major version 17. |
| 4 | Migration inventory | PASS | Four recorded versions: `20261220035339`, `20261220035359`, `20261220054139`, `20261220103101`. No migration history was changed. |
| 5 | Quote Edge Function state | PASS | `olympus-jupiter-quote` is ACTIVE, version 2. |
| 6 | Edge Function JWT gateway | PASS | `verify_jwt=true`; no auth-mode change was made. |
| 7 | Deployed/source review | PASS WITH LIMIT | Live function source and repository source were inspected and their logic matched in this review; this is not a cryptographic source-build attestation. |
| 8 | CORS origin controls | PASS STATIC REVIEW | HTTPS required; explicit GitHub Pages and Vercel preview host allowlist. |
| 9 | HTTP method controls | PASS STATIC REVIEW | OPTIONS preflight and POST only; other methods return 405. |
| 10 | User identity gate | PASS STATIC REVIEW | Requires a gateway-validated JWT with a non-empty subject and rejects anonymous claims. |
| 11 | Quote asset pair | PASS STATIC REVIEW | Input/output mints are fixed to SOL and USDC; caller cannot supply arbitrary mint addresses. |
| 12 | Amount validation | PASS STATIC REVIEW | Integer-string lamports only; bounded from 0.001 to 100 SOL. |
| 13 | Quote cooldown | PASS | Database-backed atomic per-user RPC; 2.2-second cooldown is enforced. |
| 14 | Rate-limit failure behavior | PASS STATIC REVIEW | Missing configuration, database error, or non-true limiter result fails closed. |
| 15 | Upstream timeout | PASS STATIC REVIEW | Jupiter request has a 9-second abort timeout. |
| 16 | Transaction payload rejection | PASS STATIC REVIEW | Unexpected transaction payload is rejected; safe response sets `transaction: null`. |
| 17 | Table RLS and owner policies | PASS | RLS enabled on all five Olympus tables; four owner-scoped paper-table policies. Rate-limit table intentionally has no client policy. |
| 18 | Direct client table privileges | PASS | Authenticated has SELECT only on the four paper tables; anon/authenticated have no direct grants on the rate-limit table. |
| 19 | Privileged RPC boundary | PASS WITH REVIEW REQUIRED | Both RPCs are SECURITY DEFINER with fixed empty search_path; anon cannot execute; authenticated can execute. Their authorization and behavior still require independent review. |
| 20 | Current data integrity | PASS | Counts: 1 paper account, 6 paper orders, 2 paper positions, 6 ledger rows, 0 rate-limit rows. Negative cash, negative positions, non-paper orders, duplicate idempotency groups, and ledger/order mismatches: all zero. |

## Additional source-boundary observations

- Browser application remains pointed at Development; the Production project reference is prohibited by the repository isolation test.
- Browser code has no service-role or Supabase secret key marker.
- Solana wallet connection is opt-in and exposes a public address only.
- Quote path remains read-only; no transaction signing, submission, or execute endpoint is enabled.
- Platform fee collection wiring remains absent.
- Sagi remains `draft_not_minted`; metadata remains draft-only and unpublished.
- The 1,000 Mayhem competitors remain simulation-only; they are not real market volume or on-chain orders.

## Open findings — not represented as fixed

1. Supabase leaked-password protection remains disabled. No plan upgrade or Auth configuration change was made.
2. Supabase flags two authenticated-callable SECURITY DEFINER functions. They are intended paper/quote RPCs, but need independent security review; do not blindly revoke their grants or change their security mode.
3. The rate-limit table has RLS enabled and no policy by design; client grants remain absent and the RPC mediates access.

## Work deliberately not performed

- No password reset, credential rotation, database export, checksum generation, encrypted off-site copy, or restore rehearsal.
- No database writes, DDL, migration repair, migration replay, project reset, or project creation.
- No Production access or changes.
- No live trading, transaction signing/submission, customer-fund custody, fee collection, token minting, authority changes, or liquidity.
- No paid upgrade, purchase, or external commitment.
- No PR merge or production deployment.

## Remaining release blockers

- Independent security review of the SECURITY DEFINER RPCs and overall application.
- Two independent authenticated browser sessions and adversarial cross-account tests, including true concurrency and rollback.
- Access-controlled non-production preview and physical Android/desktop browser/device matrix.
- Verified manual backup and isolated restore rehearsal (currently paused).
- Independent Solana transaction/wallet review before any future execution implementation.
- Token/brand rights clearance, qualified jurisdiction-specific legal/compliance review, monitoring, incident response, customer support, and release sign-offs.

**Conclusion:** This review records 20 read-only Development checks. It is not a penetration test, audit certification, backup, restore proof, or production-launch approval.


## Approval-state update — 2026-12-22

The Founder authorized the previously deferred safe Development recovery work. This authorization does not establish that an export, encrypted off-site copy, or isolated restore has been completed. Those remain evidence-gated tasks. No Production access, paid resource, remote schema mutation, or real-money capability is authorized by this update.
