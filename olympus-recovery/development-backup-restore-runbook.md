# Olympus Development backup and restore runbook

**Scope:** Olympus Development only. Project ref: `hcozvaoriwnepkymkhkx`. PostgreSQL 17.12.  
**Current subscription:** Supabase Free.  
**Status:** Procedure documented; no database export or restore rehearsal has yet been executed. Founder authorized safe Development recovery work on 2026-12-22; that approval does not mean a backup has been created.  
**Production:** Out of scope. Do not point any command in this runbook at Production.

## Verified Development snapshot

The live Development catalog was inspected read-only on 2026-12-20:

- Project status: `ACTIVE_HEALTHY`; PostgreSQL 17.12.
- Olympus tables: 5; RLS enabled on all 5.
- Indexes: 8; all valid and ready.
- Owner-scoped SELECT policies: 4.
- Olympus constraints: all validated.
- RPCs: 3 SECURITY DEFINER functions; `olympus_consume_quote_rate_limit()` and `olympus_execute_paper_order(...)` use an empty fixed `search_path`, while `olympus_founder_dashboard_snapshot()` uses fixed `search_path=pg_catalog, public` and checks the Founder UUID.
- Migration history currently records four versions:
  - `20261220035339` `create_olympus_paper_trading_sandbox`
  - `20261220035359` `index_olympus_paper_ledger`
  - `20261220054139` `harden_paper_order_overflow_and_idempotency`
  - `20261220103101` `olympus_durable_quote_rate_limit`
  - `20261221041151` `olympus_founder_dashboard_snapshot`

The repository baseline at `olympus-recovery/reconstructed-development-baseline.sql` is a **reconstruction from the live catalog**, not the original historical migration chain. The isolated PostgreSQL 17 replay and assertions passed in CI. Do not use this baseline to repair remote migration history or claim historical equivalence.

## Important Free-plan limitation

Supabase Free does not provide automatic daily database backups. Supabase recommends manual logical exports with the Supabase CLI. A logical dump is not a complete Supabase-project backup: managed schemas such as Auth and Storage are excluded from the normal CLI dump; Storage object binaries, Auth configuration, Edge Function deployments, API keys, Realtime settings, integrations, and project-level settings require separate handling. Do not put credentials, dump files, customer data, or secrets in Git.

References:
- https://supabase.com/kb/faqs/platform/free-plan-backups
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/reference/cli/supabase-config

## A. Create a manual Development logical export

Run from a trusted local Linux environment with the current Supabase CLI and Docker installed. The CLI backup workflow uses Docker. The current CLI accepts a remote connection URL with `--remote="$OLYMPUS_DB_URL"`; this is the supported current flag form. Confirm the CLI version before running and inspect the emitted `Target:` line to ensure it identifies only Olympus Development. Do not paste the database password into a chat, source file, GitHub issue, or shell command.

1. In the Supabase Dashboard, open **Olympus Development** (verify project ref `hcozvaoriwnepkymkhkx`) → **Connect**. Copy the direct database connection string. If the network does not support IPv6 and no IPv4 add-on is available, use the Session pooler string instead.
2. In a private terminal session, create a private backup directory and read the connection string without echoing it:

   ```bash
   umask 077
   mkdir -p "$HOME/olympus-development-backups"
   cd "$HOME/olympus-development-backups"
   read -rsp "Development database connection string: " OLYMPUS_DB_URL
   printf '\n'
   export OLYMPUS_DB_URL
   ```

3. Confirm the CLI and Docker are available:

   ```bash
   supabase --version
   docker version
   ```

4. Create the three logical-export components (roles, schema, and data):

   ```bash
   supabase db dump --remote="$OLYMPUS_DB_URL" -f roles.sql --role-only
   supabase db dump --remote="$OLYMPUS_DB_URL" -f schema.sql
   supabase db dump --remote="$OLYMPUS_DB_URL" -f data.sql --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"
   sha256sum roles.sql schema.sql data.sql > SHA256SUMS
   ```

5. Confirm all three files are non-empty, record their sizes and hashes, and store an encrypted copy outside the repository (for example, in an encrypted offline drive or approved encrypted cloud vault). Do not upload plaintext SQL to GitHub.
6. Clear the connection string from the shell environment:

   ```bash
   unset OLYMPUS_DB_URL
   ```

7. Keep a second encrypted copy in a separate failure domain. Restrict access to the Founder. Retain a dated inventory of the files, hashes, project ref, PostgreSQL major version, and export date.

**Do not run** `supabase db push`, `supabase migration repair`, `supabase db reset`, `apply_migration`, or any restore command against Development or Production as part of the export.

## B. Validate the export before calling it a backup

- Re-run `sha256sum -c SHA256SUMS` after copying the files to the encrypted destination.
- Check the SQL files contain expected Olympus objects and are not empty.
- Confirm `roles.sql`, `schema.sql`, and `data.sql` all exist and the export process exited successfully.
- Store a separate copy of the repository migration/reconstruction artifacts and CI evidence.
- Record that Supabase-managed Auth/Storage configuration and Storage object binaries are not covered by these three database dump files.

A generated dump that has not been checked and safely stored is not a verified backup.

## C. Restore rehearsal — isolated target only

A restore rehearsal must never target the live Development or Production project.

Preferred no-new-project-cost rehearsal:
1. Use a local Supabase stack running PostgreSQL 17, with Docker and the Supabase CLI installed.
2. Start a fresh local stack in a disposable workspace. Confirm the local connection target is `127.0.0.1:54322` before any restore command.
3. Restore the roles and schema into that disposable local database, following the current Supabase CLI backup/restore guide. The target must already provide the Supabase-managed Auth schema expected by foreign keys.
4. Because the ordinary dump excludes managed Auth data, do not assume the public application data can be restored cleanly without matching Auth identities. For an application-data rehearsal, create only synthetic local Auth identities matching the exported public foreign-key IDs, or use a disposable Supabase project with explicit cost approval. Never copy real user credentials or passwords into the rehearsal.
5. Restore the data component only after the schema and required synthetic identity fixtures are ready.
6. Run read-only catalog checks and application reconciliation checks: table/column/constraint/index counts; RLS and policies; function definitions and grants; row counts; cash/ledger reconciliation; order/position reconciliation; idempotency uniqueness; and invalid/non-paper order counts.
7. Capture logs, command exit codes, object counts, and checksums. Tear down only the disposable local environment after preserving the test evidence.

If local Supabase/Docker cannot be run on the Chromebook, stop rather than substituting a remote live database. A separate paid Supabase project or branch requires a separate explicit cost approval before creation.

## D. Current restore-rehearsal acceptance criteria

The rehearsal is **not passed** until all of the following are evidenced:

- [ ] A real export completed successfully from the Development project.
- [ ] All three dump files exist, are non-empty, and pass checksum verification after encrypted off-site copy.
- [ ] A disposable PostgreSQL 17/Supabase-compatible target was restored without touching live Development or Production.
- [ ] Required synthetic Auth identity fixtures were documented; no real passwords or credentials were copied.
- [ ] All five Olympus tables, eight indexes, four owner policies, constraints, and all three RPCs were restored and verified.
- [ ] Row counts and reconciliation checks match the intended exported snapshot.
- [ ] The restore procedure, elapsed time, errors, and any manual reconfiguration are documented.
- [ ] A second person independently reviews the export and restore evidence.

## E. Explicitly prohibited without separate approval

- Paid plan upgrades, PITR add-ons, new Supabase projects/branches, or any other billable resources.
- Any change to Production.
- Any remote migration-history repair, migration replay, schema DDL, data mutation, project reset, or project restore.
- Any minting, live trading, transaction signing/submission, fee collection, liquidity, or custody changes.

## Current Development advisor notes

The live Supabase Security Issues check returned these findings:

- **Warning — leaked-password protection disabled.** The Auth feature is currently off. This was not changed because it may be plan-gated and no paid upgrade or Auth configuration change was approved.
- **Warning — three authenticated-callable SECURITY DEFINER RPCs.** These are the intended paper-order, quote-rate-limit, and Founder snapshot RPC entry points. All three verify `auth.uid()`; the paper-order and rate-limit functions use an empty fixed `search_path`, while the Founder snapshot uses `pg_catalog, public` and checks the hard-coded Founder UUID. All three are granted to `authenticated`; anonymous execution is false. The Founder snapshot returns aggregate paper metrics and a limited recent-order view, not member emails or account IDs. Do not revoke or change them without redesigning and re-testing the client flow; obtain independent security review.
- **Informational — quote-rate-limit table has RLS but no client policy.** This is intentional: the client has no direct table privileges, and access is mediated by the authenticated RPC.

The health checks returned no health issues. These findings remain open; they are not represented as resolved.

## Current outcome

**Catalog inspection:** completed read-only.  
**Reconstructed baseline CI replay:** passed (see PR #85 / CI run #178).  
**Live Development export:** not yet executed.  
**Encrypted off-site copy:** not yet verified.  
**Restore rehearsal:** not yet executed.  
**Production:** untouched.

This runbook makes the remaining recovery steps reproducible; it does not claim a backup exists until the export, checksum, encrypted-copy, and isolated-restore evidence are complete.


## Read-only verification update — 2026-12-22

A fresh Development-only check confirmed five migration records, the five Olympus tables with RLS enabled, and the active `olympus-jupiter-quote` Edge Function (version 2, JWT verification enabled). Three SECURITY DEFINER functions are executable by `authenticated` and not by `anon`; see the updated security review for the function-specific search paths and authorization boundaries. Paper integrity query returned 1 account, 6 orders, 6 ledger entries, 2 positions, aggregate cash 1,000,000 cents, and zero cash, position, duplicate-idempotency, invalid/non-paper, or negative-balance mismatches. This was read-only verification only; it did not create a backup or test a restore.
