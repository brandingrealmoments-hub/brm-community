# Olympus paper-trading backend — isolation test plan and review
Date: 2026-12-20
Project: Supabase `xsmmjtbzplxswzaxufqx`
Scope: read-only source review and preparation of isolated tests. No database writes or policy changes were made.

## Step 1 — CI verification
GitHub Actions runs #48, #49, #50, #51, and #52 completed with conclusion `success`. Run #52 tested commit `84517d15d9f9b769bfa83fa598673fc3e859db54`; its `static-sandbox-check` job completed all steps, including headless-browser dependency setup and staged Solana safety-boundary validation. These checks cover the repo's staged static safety assertions and mocked browser smoke test; they are not a full-page, real-wallet, or real-transaction audit.

## Step 2 — database interface review (read-only)
Tables inspected:
- `olympus_paper_accounts`
- `olympus_paper_orders`
- `olympus_paper_ledger`
- `olympus_paper_positions`

Observed controls:
- RLS is enabled on all four tables.
- Each table has an authenticated SELECT policy whose predicate is `auth.uid() = user_id`.
- Authenticated has SELECT grants only on these tables; no direct authenticated INSERT, UPDATE, or DELETE grants were observed.
- `olympus_execute_paper_order(text,text,numeric,numeric,text)` is SECURITY DEFINER, owned by postgres, and has an empty fixed search_path.
- Function EXECUTE is granted to authenticated, service_role, and postgres; no PUBLIC or anon EXECUTE grant was observed.
- The function obtains its user identity from `auth.uid()`, rejects null identity, validates symbol/side/quantity/price/idempotency-key inputs, creates/locks the caller's account row, and serializes the caller's orders on that account-row lock.
- The function checks buy cash and sell position sufficiency; updates account/position state and inserts order/ledger rows in the same database function call.
- Orders have a unique index on `(user_id, idempotency_key)`; positions have a unique key on `(user_id, market_symbol)`.
- Paper table row counts were zero at the time of inspection.

Important nuance:
- Supabase flags this RPC because authenticated users can execute a SECURITY DEFINER function. That warning is not proof of an exploit. The function is intentionally exposed to signed-in users for paper trading, so the security boundary is its strict `auth.uid()` identity derivation, fixed search_path, validation, RLS, grants, and transaction behavior. It still needs adversarial verification.
- A separate anonymous-executable SECURITY DEFINER leaderboard warning and leaked-password-protection warning also exist at project level. They are outside this Olympus-only review and have not been changed.

## Step 3 — two-account adversarial test plan (not yet executed)
Do not run against customer accounts or production balances. Provision two disposable authenticated test users through the approved test environment, then use separate real authenticated sessions/tokens for A and B. Never paste service-role keys or user passwords into this repository.

### A. Isolation checks
1. As A, select all four tables; verify only rows where `user_id = A` are visible.
2. As B, repeat; verify only rows where `user_id = B` are visible.
3. As A, query B's known account/order/ledger/position IDs; expect no rows.
4. As A, attempt direct INSERT/UPDATE/DELETE against all four tables; expect permission denial.
5. Without an access token, attempt table reads and RPC execution; expect denial/empty results according to endpoint semantics.
6. Call the paper-order RPC from A while supplying B's IDs in symbol/key or other fields; confirm the API offers no user-id parameter and all writes remain under A.

### B. Validation and idempotency
For each authenticated account, test:
- invalid/blank symbol; invalid side; null, zero, negative, and over-limit quantity/price; notional below one cent; missing, short, and oversized idempotency key.
- valid buy with sufficient paper cash; valid buy with insufficient cash.
- valid sell with sufficient position; sell with no position and sell above held quantity.
- repeat the same key sequentially; expect the original order response with `duplicate=true` and no second ledger/order effect.
- same key used by A and B; verify account-scoped idempotency allows independent users without cross-account leakage.

### C. Concurrency and rollback
- Fire two same-account buys concurrently with distinct keys; verify the account lock serializes cash updates and balances equal the sum of committed ledger entries.
- Fire two same-account requests concurrently with the same key; exactly one order/ledger effect should exist and the other should return duplicate or a safely handled uniqueness conflict.
- Fire concurrent sells against the same position; never allow a negative position.
- Force a controlled constraint failure in a disposable test environment; verify order, account, position, and ledger all roll back together.
- Run cross-account concurrent orders; ensure no shared account lock or cross-account writes.

### D. Evidence to capture
Record request IDs, sanitized response status/error codes, before/after account totals, order counts, ledger counts, position quantities, and timestamps. Remove email addresses, JWTs, keys, and personal data. A reviewer independent of the implementation should sign off.

## Findings and release blockers
- No direct authenticated table-write grants and no anon function execute grant were observed for the Olympus paper-trading objects.
- No test-user credentials or disposable test-account IDs were available during this pass. Therefore, no authenticated two-account, concurrency, or rollback tests were executed.
- The SECURITY DEFINER RPC remains a review target until those tests and independent review are complete.
- Do not modify global Supabase warnings or unrelated BRM functions as part of this narrow Olympus task.
- No schema changes, grants, RLS policies, database records, production balances, or credentials were changed.
- This review does not authorize real swaps, wallet signing, token minting, authority changes, liquidity, fee collection, PR merge, or production deployment.


## Correction — dedicated development project and SQL assertion results (2026-12-20)
The original project reference and blocker notes above describe the state before the separate development project was provisioned. Current test target is Supabase project Olympus Development, ID hcozvaoriwnepkymkhkx. Production project xsmmjtbzplxswzaxufqx was not used or changed.

A rollback-only SQL assertion suite was subsequently executed in the development project using synthetic test identities and transaction-local auth context. Assertions passed for: owner-scoped account visibility; paper-order RPC execution; duplicate idempotency retry without a second order; invalid symbol/side/quantity/price rejection; insufficient-cash rejection; sell-without-position rejection; authenticated direct-write denial; anonymous SELECT denial; and rollback of synthetic test records. The test transaction was rolled back; the four Olympus tables remain at zero rows.

This is database-level SQL validation, not proof from two independent real browser-authenticated sessions. It does not complete true concurrent duplicate requests, concurrent same-account buys/sells, forced-failure rollback verification through separate API sessions, or independent SECURITY DEFINER review. Those remain open release gates. The Supabase security advisor continues to flag the intentionally authenticated-callable SECURITY DEFINER RPC; see its remediation guidance before any broader release.
