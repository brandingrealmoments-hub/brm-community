# Olympus Development Migration Recovery Inventory
Date: 2026-12-20

## Scope and safety

This is a read-only recovery inventory for the Olympus Exchange Development Supabase project only:
- Development project: `hcozvaoriwnepkymkhkx`
- Production project: intentionally not accessed or modified.

No database DDL, migration-history edits, resets, seed writes, backup exports, or production changes were performed for this inventory.

## Migration-history evidence

The Development project's remote migration history reports these four applied versions:

| Version | Recorded name |
|---|---|
| 20261220035339 | create_olympus_paper_trading_sandbox |
| 20261220035359 | index_olympus_paper_ledger |
| 20261220054139 | harden_paper_order_overflow_and_idempotency |
| 20261220103101 | olympus_durable_quote_rate_limit |

The current GitHub main tree has only one migration file for this feature:
`supabase/migrations/20261220180000_olympus_durable_quote_rate_limit.sql`.

The current file's SQL matches the live quote-rate-limit table/function design, but its filename version (20261220180000) differs from the remote applied version (20261220103101). The three earlier migration files were not found at their expected paths, including when checked against an earlier backend commit. GitHub commit-message searches did not recover their original SQL.

**Do not rename the existing file and assume the migration chain is repaired. Do not mark remote versions reverted/applied, reset the Development project, or apply reconstructed DDL to the existing Development project.**

## Live schema inventory (read-only catalog inspection)

Five Olympus tables exist in `public`; RLS is enabled on all five.

### `olympus_paper_accounts`
- `user_id uuid NOT NULL` — primary key, references `auth.users(id)` with cascade delete.
- `starting_cash_cents bigint NOT NULL DEFAULT 1000000`, check >= 0.
- `cash_balance_cents bigint NOT NULL DEFAULT 1000000`, check >= 0.
- `created_at timestamptz NOT NULL DEFAULT now()`.
- `updated_at timestamptz NOT NULL DEFAULT now()`.

### `olympus_paper_orders`
- `id uuid NOT NULL DEFAULT gen_random_uuid()` — primary key.
- `user_id uuid NOT NULL` — references `auth.users(id)` with cascade delete.
- `market_symbol text NOT NULL`, uppercase alphanumeric length 2–12 check.
- `side text NOT NULL`, restricted to buy/sell.
- `quantity numeric NOT NULL`, check > 0.
- `execution_price numeric NOT NULL`, check > 0.
- `notional_cents bigint NOT NULL`, check > 0.
- `order_status text NOT NULL DEFAULT 'simulated'`, restricted to simulated/cancelled.
- `execution_mode text NOT NULL DEFAULT 'paper'`, restricted to paper.
- `idempotency_key text NOT NULL`.
- `created_at timestamptz NOT NULL DEFAULT now()`.
- Unique constraint on (user_id, idempotency_key).

### `olympus_paper_positions`
- `user_id uuid NOT NULL` — references `auth.users(id)` with cascade delete.
- `market_symbol text NOT NULL`, uppercase alphanumeric length 2–12 check.
- `quantity numeric NOT NULL DEFAULT 0`, check >= 0.
- `updated_at timestamptz NOT NULL DEFAULT now()`.
- Composite primary key (user_id, market_symbol).

### `olympus_paper_ledger`
- `id uuid NOT NULL DEFAULT gen_random_uuid()` — primary key.
- `user_id uuid NOT NULL` — references `auth.users(id)` with cascade delete.
- `order_id uuid NULL` — references `olympus_paper_orders(id)`, ON DELETE SET NULL.
- `entry_type text NOT NULL`, restricted to paper_buy/paper_sell/paper_adjustment.
- `amount_cents bigint NOT NULL`, check <> 0.
- `note text NULL`.
- `created_at timestamptz NOT NULL DEFAULT now()`.
- Indexes on order_id and user_id.

### `olympus_quote_rate_limits`
- `user_id uuid NOT NULL` — primary key, references `auth.users(id)` with cascade delete.
- `last_request_at timestamptz NOT NULL`.
- RLS enabled; direct table privileges revoked from PUBLIC, anon, and authenticated. Access is mediated by the RPC.

## Index inventory

- `olympus_paper_accounts_pkey`: unique (user_id).
- `olympus_paper_orders_pkey`: unique (id).
- `olympus_paper_orders_user_id_idempotency_key_key`: unique (user_id, idempotency_key).
- `olympus_paper_positions_pkey`: unique (user_id, market_symbol).
- `olympus_paper_ledger_pkey`: unique (id).
- `olympus_paper_ledger_order_id_idx`: btree (order_id).
- `olympus_paper_ledger_user_id_idx`: btree (user_id).
- `olympus_quote_rate_limits_pkey`: unique (user_id).

## RLS policies and grants observed

- The four paper tables each have an authenticated SELECT policy scoped to `auth.uid() = user_id`.
- The quote-rate-limit table has no client-facing table policy and direct privileges are revoked; the quote function uses the authenticated RPC.
- The quote RPC denies anon execution and grants authenticated execution.
- The paper-order RPC denies anon execution and grants authenticated execution.
- No direct client INSERT/UPDATE/DELETE policies were present on the four paper tables in the catalog result.

## Security-definer functions observed

Both functions are `SECURITY DEFINER`, use an empty fixed `search_path`, derive user identity from `auth.uid()`, and deny anon execution. Authenticated EXECUTE is granted intentionally.

1. `public.olympus_consume_quote_rate_limit()`
   - Returns boolean.
   - Atomically inserts/updates the caller's rate-limit row.
   - Enforces a 2,200 ms cooldown.
   - Raises an authentication error if `auth.uid()` is null.

2. `public.olympus_execute_paper_order(text,text,numeric,numeric,text)`
   - Validates market symbol, side, finite positive quantity/price, idempotency key, and integer-cent notional bounds.
   - Locks the caller's account row and, for sells, the caller's position row.
   - Writes paper orders, account balances, positions, and ledger entries in one database function transaction.
   - Returns a duplicate response for an identical idempotency-key replay and rejects a key reused for a different order.
   - This is paper-only. Its execution price is supplied by the caller and is not suitable as a trusted live-market execution price.

Supabase's Security Advisor still flags authenticated-callable SECURITY DEFINER functions in the exposed public schema. The fixed search path and caller checks are positive controls, but the warnings require documented review and independent assessment rather than suppression.

## Recovery plan — do not skip gates

1. Search all repository branches, PR refs, prior deployment artifacts, and available database exports for the original three missing migration SQL files.
2. Preserve the remote migration-history table exactly as-is while recovery proceeds.
3. If original SQL cannot be recovered, author a clearly labelled **reconstruction baseline**, not a claim that it is the original historical chain. It must reproduce all catalog-observed tables, constraints, indexes, RLS policies, grants, and function bodies.
4. Obtain an independently generated schema dump and compare it against this inventory.
5. Replay the complete proposed migration chain in a disposable isolated PostgreSQL/Supabase environment. Compare catalog objects, privileges, RLS, and function definitions with the Development reference.
6. Run the paper-account owner-isolation, idempotency, overflow, concurrent-order, and quote-cooldown tests against the disposable replay.
7. Only after a reviewed repair plan and replay proof should a separate, explicitly approved Development migration-history repair be considered.

## Remaining blockers

- Original three migration SQL files not recovered.
- No verified off-site database export or restore rehearsal was performed by this task.
- No disposable replay environment was provisioned.
- No migration-history repair was applied.
- No Production project was accessed or changed.
- This inventory is not an independent security audit or a production-readiness certification.

## Follow-up replay evidence — 2026-12-20

The earlier statement that no disposable replay environment had been provisioned is superseded by the subsequent CI work in PR #85:

- GitHub Actions run #172 created a disposable PostgreSQL 17 service and Supabase Auth fixture.
- The reconstructed Development baseline replay completed successfully.
- Automated assertions passed for schema objects, RLS, grants, function security configuration, paper-order idempotency/validation, and quote cooldown behavior.
- The reconstructed SECURITY DEFINER function definitions were separately compared against the live Development definitions and matched after normalization.
- The baseline remains a reconstruction from the live Development catalog; the test does not recover the original three missing migration files or prove historical equivalence.
- This CI service was ephemeral and isolated. It did not create a Supabase branch, change Development or Production, or alter remote migration history.

Still outstanding: independent full schema dump comparison, off-site logical backup export, restore rehearsal, and independent review. The historical migration chain must not be repaired by guessing, renaming, resetting, or marking remote versions applied/reverted.
