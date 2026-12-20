# Olympus Exchange — five-step hardening continuation

**Date:** 2026-12-20  
**Scope:** Olympus Exchange only. This record does not cover TASKOLYMPUS or BRMMONEY Community.  
**Decision:** Keep the app in sandbox / paper mode. This is an internal engineering status record, not a production certification.

## Executive result

The five workstreams were continued with read-only inspections, source review, test review, and release research. No live trading, wallet signing, minting, liquidity, fee collection, customer-fund handling, production schema change, or paid-plan upgrade was performed.

**Current release decision: NO-GO for live trading, minting, liquidity, or real fee collection.**

## Step 1 — sandbox hardening and isolation

### Verified
- The dedicated Olympus Development Supabase project `hcozvaoriwnepkymkhkx` reports `ACTIVE_HEALTHY` and PostgreSQL 17.12.
- The five Olympus tables have RLS enabled: paper accounts, orders, positions, ledger, and quote rate limits.
- The four paper portfolio tables have authenticated SELECT policies scoped to `auth.uid() = user_id`.
- Direct privilege checks show `anon` has no SELECT/INSERT/UPDATE/DELETE on the four paper tables; `authenticated` has SELECT only and no direct INSERT/UPDATE/DELETE.
- The quote-rate-limit table has RLS enabled, no client policies, and no anon/authenticated table privileges. Its access is mediated by the database function.
- Both Olympus SECURITY DEFINER functions have an empty fixed search_path, derive the caller from `auth.uid()`, and deny anonymous EXECUTE. Authenticated EXECUTE is granted intentionally for the paper-order RPC and quote-rate-limit RPC.
- The main-branch browser bundle points to the dedicated Development project, not the separate production Supabase project. Static regression checks reject the production project reference and privileged browser keys.
- Existing CI includes mocked full-page Chromium coverage at a 390px viewport for guest auth, paper buy/sell, bot display, explicit wallet-connect behavior, and horizontal overflow.
- A read-only 24-hour Development log aggregation returned 193 Edge Function, 102 Postgres, 99 Auth, 90 pooler, and 45 PostgREST entries. No error/failure text was found in Edge Function, Postgres, or PostgREST messages. Auth logs included one error-level entry and one email-send rate-limit response (HTTP 429); sanitized aggregate review did not identify a root cause, so Auth delivery/rate-limit behavior remains a monitoring follow-up.

### Not completed / release blockers
- Separate authenticated A/B browser sessions, guessed-ID attacks, real PostgREST/RPC authorization tests, and concurrent API requests were not run because disposable test-user sessions were not available.
- Physical Android and cross-browser desktop matrix was not run. Mocked Chromium coverage is not equivalent to device testing.
- No independent security review or penetration test was performed.
- Supabase security advisors report two authenticated SECURITY DEFINER warnings. The current functions have explicit identity checks and fixed search_path, but their public-schema exposure and authenticated execution still require independent review; do not suppress the warnings.
- Leaked-password protection remains disabled. No plan upgrade or Auth setting change was made.

## Step 2 — infrastructure warnings and migration history

### Verified
- Development database migration history contains version `20261220103101` named `olympus_durable_quote_rate_limit`.
- The repository contains the matching migration SQL under filename `supabase/migrations/20261220180000_olympus_durable_quote_rate_limit.sql`.
- The SQL content matches the intended durable per-user 2,200ms quote cooldown, uses `auth.uid()`, enables RLS, revokes direct table access, and grants the RPC only to authenticated callers.
- The two SECURITY DEFINER findings are the quote cooldown RPC and paper-order RPC; anonymous EXECUTE is denied. The rate-limit table is inaccessible directly to anon/authenticated roles.
- The project-wide leaked-password-protection warning remains.
- Supabase's current Auth password-security documentation states leaked-password protection is available on Pro and above. The current project was not upgraded and the setting was not changed: https://supabase.com/docs/guides/auth/password-security

### Decision
- The repository migration timestamp and applied migration-history version do not match. This must be reconciled with a reviewed migration-repair plan. No migration history was rewritten, no duplicate migration was added, and no schema change was applied.
- Do not convert the functions to SECURITY INVOKER or revoke authenticated EXECUTE without redesigning the intended API and re-running the complete test suite.
- No paid Supabase plan upgrade was made or authorized.

## Step 3 — quote desk and trading-upgrade review

### Verified on current main
- The browser uses the authenticated `olympus-jupiter-quote` Supabase function as a server-side proxy.
- The proxy calls Jupiter's quote/order endpoint and does not call the execute endpoint.
- The current browser module displays indicative output, minimum output threshold, price impact, and a clear no-transaction-requested disclosure.
- Source inspection found no transaction construction, signing, or submission in the current quote module.
- Quote and wallet behavior remains read-only; wallet connection is optional and displays a public address only.

### Pull-request finding
- PR #76, “Improve Olympus Jupiter quote cost transparency,” remains a draft and is not mergeable. Its branch is based on an older main commit and its implementation differs from the current main architecture (the PR branch makes a direct browser-to-Jupiter request, while current main uses the authenticated server proxy).
- Its CI run failed because a smoke test expected the old text `transaction: not requested`, while the rendered copy says `no transaction requested`. A test-only correction was committed to the PR branch, but no subsequent CI run was available at this review. Do not merge PR #76; reconcile or close it only after comparing it with current main and revalidating the current proxy design.
- PR #75 remains a draft implementation plan, not a live trading implementation.

### Decision
- Keep real swap execution disabled. No transaction builder, wallet signing, execution, settlement, real fee routing, or fee collection was enabled.

## Step 4 — Sagi token preparation

### Verified
- `sagi-token-profile.json` and `sagi-metadata-draft.json` parse as valid JSON.
- Draft arithmetic is correct: 2,300,000,000 whole tokens × 10^9 decimals = 2,300,000,000,000,000,000 base units.
- Mint address, metadata URI, logo URI, and metadata image remain null.
- Metadata status remains `draft_only_not_for_on_chain_publication`; token launch status remains `draft_not_minted`.
- Trademark status explicitly remains not cleared. The brand brief and prelaunch checklist preserve the requested Sagi-only logo wording and design constraints.

### Not completed / release blockers
- No final artwork was generated or approved in this pass; the temporary placeholder remains.
- No durable metadata hosting or external URL has been selected.
- No comprehensive trademark clearance or U.S. trademark attorney opinion has been completed.
- No mint, authority revocation, token allocation, metadata publication, liquidity, or fee configuration was performed.

## Step 5 — legal, security, and production-readiness gate

### Official issue-spotting sources reviewed
- FinCEN's 2013 virtual-currency guidance explains that administrators/exchangers that accept and transmit convertible virtual currency or buy/sell it may be money transmitters unless a limitation or exemption applies: https://www.fincen.gov/resources/statutes-regulations/guidance/application-fincens-regulations-persons-administering
- FinCEN MSB registration guidance describes registration responsibilities and exceptions: https://www.fincen.gov/resources/money-services-business-msb-registration
- FinCEN separately announced withdrawal of proposed convertible-virtual-currency travel-rule changes (Nov. 6, 2026) and other proposed digital-asset rules (Oct. 5, 2026). These were proposals withdrawn before becoming final rules; their withdrawal does not itself repeal the existing BSA/MSB framework. Counsel must assess the rules actually in force for the final operating model: https://www.fincen.gov/news/news-releases/fincen-announces-withdrawal-proposed-rule-related-recordkeeping-and-travel-rule and https://www.fincen.gov/news/news-releases/fincen-announces-withdrawals-proposed-digital-asset-related-rules
- The SEC's April 13, 2026 staff statement addresses certain self-custodial interfaces used to prepare user-initiated transactions in crypto asset securities. It is only a staff view on Exchange Act Section 15 broker-dealer registration, is not a Commission rule or legally binding, and does not extend to activities such as recommendations, taking/routing orders, execution/settlement, or handling customer funds. Its limited conditions include objective and independently verifiable interface parameters, user disclosures, venue controls, and compensation limited to a fixed user charge: https://www.sec.gov/newsroom/speeches-statements/staff-statement-regarding-broker-dealer-registration-certain-user-interfaces-utilized-prepare-staff-statement-regarding-broker-dealer-registration-certain-user-interfaces-utilized
- The CFTC explains its role over derivatives and anti-fraud/manipulation authority in virtual-currency spot markets: https://www.cftc.gov/check
- Virginia virtual-currency guidance and Virginia Code § 6.2-1929 remain relevant to state money-transmission analysis:
  - https://www.scc.virginia.gov/consumers/banks-consumer-lenders/consumer-resources/notice-to-residents-regarding-virtual-currency/
  - https://law.lis.virginia.gov/vacodeupdates/title6.2/section6.2-1929/
- OFAC sanctions obligations apply to digital-currency transactions as well as traditional fiat:
  - https://ofac.treasury.gov/faqs/560
  - https://ofac.treasury.gov/faqs/1021

### Required before any production release
- Qualified U.S. financial-regulatory counsel must assess the exact operator, asset, custody, order routing, execution, fees/referrals, fiat flows, token distribution, and target jurisdictions. This record is issue-spotting, not legal advice or a legal opinion.
- Determine applicable FinCEN/MSB/BSA/AML, state licensing, OFAC, securities, commodities/derivatives, consumer protection, tax, privacy, and recordkeeping requirements.
- Complete independent application/backend/wallet security review and penetration testing.
- Complete two-account/concurrency testing, desktop/Android validation, backup/recovery exercises, monitoring/alerting, incident response, and support operations.
- Finalize entity/operator, terms, privacy notice, risk/fee disclosures, complaint handling, customer support, and records retention.
- Obtain separate Founder approval for any later merge/deploy, token mint, authority change, liquidity, fee configuration, or real-trading activation.

## Final status

| Workstream | Result |
|---|---|
| 1. Sandbox hardening | Core controls inspected; authenticated adversarial/device tests remain |
| 2. Infrastructure | Mismatch and warnings diagnosed; repair intentionally deferred pending reviewed plan |
| 3. Trading upgrade | Current authenticated quote-only path reviewed; live execution remains disabled |
| 4. Sagi | Draft JSON and supply arithmetic verified; art, trademark, hosting, and mint remain pending |
| 5. Production readiness | Official issue-spotting research updated; counsel and independent review remain required |

**No live launch is authorized.** The current app remains a sandbox/paper prototype. No real trades, token minting, liquidity additions, customer-fund custody, or fee collections were performed.
