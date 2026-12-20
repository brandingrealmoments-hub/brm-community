# Olympus Exchange — phases 2–6 execution and readiness record

**Review date:** 2026-12-20  
**Scope:** Olympus Exchange only. TASKOLYMPUS and BRMMONEY Community are separate projects and are not included.  
**Environment inspected:** Olympus Development, project `hcozvaoriwnepkymkhkx` (PostgreSQL 17.12).  
**Decision:** Keep the exchange in sandbox / paper-only mode. This record is not a production certification or legal opinion.

## Executive result

The current Development project is `ACTIVE_HEALTHY`. Supabase Health and Performance issue checks returned no findings. The five Olympus tables have RLS enabled. The current Jupiter integration is an authenticated, server-side, quote-only proxy; it does not return a transaction to the browser and does not execute swaps.

The Founder confirmed in this conversation that the separate authenticated-account isolation and concurrency verification had already been completed. This review did not repeat those live app tests; the confirmation is recorded as prior evidence, not represented as a newly executed test.

**No-go remains in force for public live trading, wallet transaction signing/execution, Sagi minting, authority changes, liquidity, real fee collection, customer-fund handling, or production release.**

## Phase 2 — database and release engineering

### Verified in this review
- Olympus Development is `ACTIVE_HEALTHY`, PostgreSQL 17.12.
- Five public Olympus tables exist and have RLS enabled: paper accounts, orders, positions, ledger, and quote rate limits.
- The four paper tables have authenticated SELECT policies scoped to the caller's `auth.uid()`; direct authenticated table writes are not granted.
- The quote rate-limit table has no client table grants or RLS policies; the authenticated RPC mediates its access.
- Supabase Health and Performance checks completed with no findings.
- Supabase issue scan still reports: leaked-password protection disabled; two authenticated-callable SECURITY DEFINER functions in the exposed `public` schema. These are not dismissed or suppressed.
- The Founder confirmed prior authenticated A/B isolation and concurrency checks were already completed. No new concurrency load test was run in this review.

### Migration reconciliation finding — unresolved, do not repair history yet
The remote Development migration history contains four applied versions:
- `20261220035339 create_olympus_paper_trading_sandbox`
- `20261220035359 index_olympus_paper_ledger`
- `20261220054139 harden_paper_order_overflow_and_idempotency`
- `20261220103101 olympus_durable_quote_rate_limit`

The GitHub `main` tree currently contains only one file under `supabase/migrations/`: `20261220180000_olympus_durable_quote_rate_limit.sql`. Its SQL content matches the live quote cooldown function/table design, but its filename version differs from the applied remote version. The three earlier migration files are absent from the current repository tree.

Therefore, a simple rename is not sufficient: it would leave three remote versions without local migration files. Rewriting the remote history, marking versions reverted/applied, applying duplicate DDL, or resetting the remote database would be unsafe. The required safe repair is to reconstruct and review the complete four-file migration chain from the live catalog and historical source, then prove it replays cleanly in an isolated disposable database before changing any remote history. No migration history or live schema was changed in this review.

### Backups and recovery
- The Supabase organization is on the Free plan.
- Current Supabase documentation states automatic daily downloadable backups are for Pro, Team, and Enterprise; Free projects should regularly export using `supabase db dump` and keep off-site backups.
- No export or restore exercise was executed in this review. The Development database therefore does not yet have verified, independently stored backup/recovery evidence.
- No paid upgrade, PITR add-on, or other spend was initiated.

### Remaining Phase 2 actions
1. Reconstruct the complete migration chain and verify clean replay in an isolated database.
2. Export a logical backup of Development and store it securely off-site; document retention and access controls.
3. Perform a restore rehearsal into a disposable project and verify tables, policies, functions, and test data.
4. Re-run concurrency and rollback tests against actual authenticated sessions with sanitized evidence attached.
5. Resolve or formally risk-accept the two SECURITY DEFINER findings after independent review; do not suppress warnings.
6. Decide whether leaked-password protection can be enabled on the current plan or requires a separately approved plan change.

## Phase 3 — exchange functionality and transaction safety

### Verified current implementation
- `olympus-jupiter-quote` is active in Development and has JWT verification enabled.
- The Edge Function validates signed-in callers, checks allowed HTTPS origins, rate-limits per user through the database RPC, and accepts bounded integer SOL-lamport amounts.
- It requests a fixed SOL-to-USDC quote from Jupiter and rejects a response containing a transaction object.
- The response is reduced to an allowlisted quote summary; the returned transaction field is null.
- The browser module is explicitly quote-only. No transaction construction, signing, submission, or settlement is present in the reviewed quote module.
- Token discovery is read-only market-data discovery; it is not an asset-safety certification.

### Remaining Phase 3 actions
1. Complete a written transaction threat model and independent review before implementing any transaction builder.
2. Specify supported wallet providers, network/cluster, token-program/mint allowlists, slippage/price-impact limits, quote expiry, simulation, instruction allowlists, replay prevention, and kill-switch behavior.
3. Build and test wallet lifecycle and transaction-preview UX in an isolated test environment only after the design is reviewed.
4. Implement settlement, monitoring, failure handling, and fee accounting only after regulatory counsel confirms the operating model and the Founder approves a separate release.
5. Keep the current quote-only path until every gate passes.

No real swap or fee functionality was enabled.

## Phase 4 — Sagi token preparation

### Verified
- `sagi-token-profile.json` and `sagi-metadata-draft.json` are valid JSON.
- Draft supply arithmetic is correct: 2,300,000,000 whole tokens at 9 decimals equals 2,300,000,000,000,000,000 base units.
- Mint address, metadata URI, logo URI, and image remain null.
- Status remains `draft_not_minted` / `draft_only_not_for_on_chain_publication`.
- Trademark status remains not cleared; comprehensive clearance and attorney review remain outstanding.
- The saved Sagi brand brief is retained. The existing image remains a temporary placeholder; no replacement artwork was generated or approved, consistent with the prior instruction to defer artwork.

### Remaining Phase 4 actions
1. When requested, create and Founder-approve the final Sagi artwork; obtain documented commercial rights/assignment.
2. Complete comprehensive trademark clearance and attorney review for the intended goods/services.
3. Select durable metadata hosting, test availability and byte limits, and validate rendered metadata.
4. Independently verify mint parameters, supply, recipient allocations, and authority policy before any wallet signature.
5. Keep minting, authority revocation, metadata publication, liquidity, and fee configuration disabled pending separate explicit approval.

## Phase 5 — legal and business readiness

### Prepared scope for qualified counsel
Counsel must assess the actual operator/entity, custody and control, order routing, transaction execution, fee/referral model, fiat flows, token issuance/distribution, marketing, customer locations, and supported jurisdictions. The assessment should address applicable FinCEN/MSB/BSA/AML, state money-transmission/licensing, sanctions/OFAC, securities, commodities/derivatives, consumer-protection, tax, privacy, recordkeeping, and complaints/support obligations.

### Remaining Phase 5 actions
1. Retain qualified U.S. financial-regulatory counsel and obtain a written jurisdiction-specific opinion for the actual business model.
2. Determine whether registrations, licenses, policies, controls, or geographic restrictions are required before any public activity.
3. Finalize the operating entity, Terms of Service, Privacy Policy, risk disclosures, fee disclosures, customer-support process, complaints handling, and records-retention schedule.
4. Define sanctions screening, suspicious-activity escalation, incident contacts, and vendor oversight if counsel determines they apply.

This record is issue-spotting only and is not legal advice or a legal opinion. No legal sign-off is represented as complete.

## Phase 6 — independent security, operations, and launch approval

### Verified in this review
- Supabase Health and Performance checks completed with no findings.
- Current Supabase security findings are recorded above.
- The current quote-only architecture and transaction boundary were reviewed at source level.
- Existing repository test documentation describes mocked browser coverage; it does not prove physical-device testing, real wallet signing safety, or independent penetration testing.

### Remaining Phase 6 actions
1. Commission an independent security assessment and penetration test covering frontend, backend, database/RPC, auth/session, dependencies, wallet integration, and deployment configuration.
2. Complete physical Android and desktop Chromium/Firefox/WebKit validation on a non-production preview, with dated evidence.
3. Complete backup restoration rehearsal, monitoring/alerting, incident response, abuse response, vulnerability disclosure, support, and pause/kill-switch exercises.
4. Close all critical/high findings and document residual risk acceptance by the appropriate owner.
5. Obtain written independent security and legal sign-offs.
6. Conduct a final release review against the exact tested commit. Any merge/deploy, mint, authority change, liquidity, fee configuration, or live-trading activation requires separate Founder approval for that specific action.

## Explicit non-actions and boundaries

- No Production Supabase schema or data was changed.
- No Development migration history was rewritten; no migration or DDL was applied during this review.
- No paid Supabase plan, PITR, audit, contractor, or legal service was purchased.
- No wallet signature, real swap, customer-fund custody, mint, authority revocation, metadata publication, liquidity, or fee collection occurred.
- The 1,000 Mayhem agents remain simulated only. No fabricated volume, wash trading, market manipulation, or bot activity against customers is permitted.

## Final phase status

| Phase | Internal work completed | External / gated work still required |
|---|---|---|
| 2. Database and release engineering | Fresh project/table/policy/health scan; migration discrepancy fully identified; Founder-confirmed prior isolation/concurrency testing recorded | Restore missing migration chain; backup export and restore rehearsal; repeat authenticated concurrency evidence; security-warning disposition |
| 3. Exchange functionality | Current authenticated quote-only boundary and Edge Function inspected | Transaction threat model, independent review, wallet/signing/execution/settlement/fees and their testing |
| 4. Sagi token | JSON validity, supply arithmetic, draft status and brand constraints verified | Final artwork/rights, trademark clearance, hosting, mint and authority actions |
| 5. Legal/business | Counsel issue list and applicable subject areas prepared | Qualified counsel's written advice; compliance program and customer-facing legal materials |
| 6. Security/operations/release | Platform health/performance and current findings reviewed; test matrix and release gates documented | Independent penetration test, device matrix, restore rehearsal, operational exercises, written sign-offs and separate release approval |

**Overall status: not production-ready. Sandbox/paper-only mode remains mandatory.**

## Verification addendum — 2026-12-20 (supersedes earlier replay status)

- A disposable PostgreSQL 17 service was subsequently provisioned inside GitHub Actions run #172 for PR #85. The reconstructed baseline replay and schema/RLS/privilege/order/rate-limit assertions passed. This corrects the earlier statement that no disposable replay environment had been provisioned. The replay was CI-isolated; it was not a Supabase branch and did not modify Olympus Development or Production.
- The reconstructed function definitions were compared with the live Development definitions and matched after normalization. The baseline remains explicitly a reconstruction, not the recovered original historical migration chain.
- PR #84 now expands the read-only verification SQL to cover RLS table/policy coverage, client table privileges, index validity/readiness, and the exact authenticated/anon/PUBLIC RPC EXECUTE ACL boundary. Its CI run is pending at the time of this addendum; do not treat the expanded checks as passed until the run completes.
- A fresh Development Security Advisor scan still reports: (1) the intentionally policy-free quote-rate-limit table with RLS enabled, (2) two authenticated-callable SECURITY DEFINER RPCs, and (3) leaked-password protection disabled. The first is deliberate because all client table grants are revoked; the two RPCs use an empty fixed search_path and enforce auth.uid(), but still require independent security review. No warning was suppressed and no security setting was weakened.
- Fresh Development Health and Performance advisor scans returned no findings.
- Backup/restore remains incomplete: no independently stored export or restore rehearsal is evidenced. No pg_dump, pg_restore, psql, Supabase CLI, or Docker executable was available in the working environment, and no paid branch/plan was created.
- No production release, migration-history repair, real swap, mint, authority change, liquidity, fee collection, customer-fund handling, or paid service was initiated.
