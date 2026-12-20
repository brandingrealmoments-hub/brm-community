# Olympus Exchange — next four release steps
Date: 2026-12-20
Status: preparation and verified evidence only. This document does not authorize production release or money movement.

## Five-step continuation — completed preparation and verified CI
1. **Verify pending CI:** runs #56 and #57 both completed successfully. Run #56 tested commit `8069a88cbb714d26ac39cc71539d8c4591cb53c5`; run #57 tested commit `53da04d7bbf65748dda536b43ee9acb106f1833b`. Both completed the static-sandbox job, including the Playwright browser checks.
2. **Validate hostile token data handling:** the new mocked DexScreener search test passed in both runs. It verifies token name/symbol payloads are rendered as text, injected image/SVG elements do not appear, and non-HTTPS provider links are rejected.
3. **Prepare device validation:** added [the desktop and Android validation matrix](olympus-desktop-android-validation-matrix-2026-12-20.md), including layout, accessibility, authentication, wallet lifecycle, quote failures, token discovery, sandbox, privacy, and mobile-network cases. This matrix is not yet executed.
4. **Recheck release controls:** PR #67 remains open, draft, and unmerged. Solana remains quote-only; Sagi remains unminted; fees, liquidity, and live trading remain disabled.
5. **Reconfirm external blockers:** two-account tests still require disposable authenticated test users in a dedicated non-production Supabase project; full-page device testing requires a verified non-production preview; transaction security, legal/brand clearance, and independent review remain outstanding.

## Evidence links
- [CI run #56](https://github.com/brandingrealmoments-hub/brm-community/actions/runs/50575824092)
- [CI run #57](https://github.com/brandingrealmoments-hub/brm-community/actions/runs/50575827641)
- [Desktop and Android validation matrix](olympus-desktop-android-validation-matrix-2026-12-20.md)

## Completed in this pass
- CI run #53 passed on commit `32b0dc24fe4729355806c9906380ac9ec3c0b07c`; all steps in `static-sandbox-check` completed successfully. This pass was before the additional live-token browser test added in the latest commits.
- PR #67 metadata was rechecked: open, draft, unmerged, mergeable.
- Supabase paper-trading isolation test plan now records run #52.
- No database rows, RLS policies, grants, wallet settings, token authorities, liquidity, or fee settings were changed.

## Additional automated check added in this pass
- Added `tests/olympus-live-token-smoke.cjs`, a mocked-browser test that injects hostile token name/symbol fields and a `javascript:` pair URL. It asserts remote strings render as text, no injected image/SVG elements appear, and non-HTTPS links are rejected.
- Added this test to the Olympus CI workflow. The new workflow run must pass before this check is considered validated.

## Step 1 — execute two-account paper-trading isolation tests
Status: BLOCKED — disposable authenticated test sessions are not available in this task.
Required safe execution:
1. Provision two disposable users in a dedicated non-production Supabase test project, not customer accounts.
2. Obtain separate short-lived authenticated sessions through the normal login flow; never place JWTs, passwords, or service-role secrets in GitHub.
3. Run the isolation, direct-write denial, invalid-input, idempotency, concurrency, and rollback cases in `olympus-paper-trading-isolation-test-plan-2026-12-20.md`.
4. Save sanitized request/response evidence and have an independent reviewer verify account, order, position, and ledger invariants.
Exit criteria: A cannot read or affect B; unauthenticated access is denied; no duplicate ledger effects; no negative balances/positions; failures roll back atomically.

## Step 2 — complete-page and device validation
Status: NOT RUN — current CI browser coverage is mocked and does not test the full deployed page.
Required safe execution:
1. Deploy only to an access-controlled preview after the preview environment is confirmed not to point at production funds or live trading.
2. Test desktop Chromium, Firefox, WebKit, Android Chrome, keyboard navigation, and narrow/mobile layouts.
3. Exercise wallet absent/locked/rejected/timed-out/disconnected/account-changed states and quote success/no-route/error/slow/offline/rate-limit states.
4. Verify no page-load wallet prompt, no signature prompt, no transaction construction, no unsafe rendering, and clear indicative-quote disclosure.
Exit criteria: dated pass/fail matrix, screenshots or sanitized logs, no critical/high defects, fresh CI pass.

## Step 3 — real-transaction and wallet threat review
Status: NOT IMPLEMENTED — transaction code remains intentionally absent.
Required safe execution:
1. Keep all swap functionality quote-only while the threat model is independently reviewed.
2. Before any implementation, specify mint/program allowlists, destination ownership, fee account and basis points, slippage/minimum-output/expiry checks, permitted instruction set, simulation, replay protection, monitoring, and emergency pause.
3. Have an independent Solana security reviewer inspect the proposed transaction parser/builder and wallet-provider compatibility.
4. Test only on devnet with test tokens and an isolated wallet; do not use mainnet funds.
Exit criteria: written review, devnet evidence, no critical/high findings, and a separate explicit Founder approval for the exact future signing/execution change.

## Step 4 — token, legal, and operational release clearance
Status: NOT CLEARED — Sagi is unminted; metadata image, liquidity, fee recipient, name/mark clearance, and legal review remain incomplete.
Required safe execution:
1. Screen any market/token listings for authorities, token program, holder concentration, liquidity, restrictions, suspicious deployer history, and manipulation indicators.
2. Complete Sagi name/mark clearance and secure written commercial rights for final logo/artwork.
3. Obtain jurisdiction-specific legal/compliance advice on exchange routing, fees, token issuance/distribution, consumer disclosures, AML/sanctions, tax, privacy, and support.
4. Define monitoring, incident response, recovery, abuse handling, disclosures, customer support, and pause/rollback procedures.
Exit criteria: dated screening records, rights documentation, legal/compliance sign-off, operational readiness, independent security approval, and explicit Founder approval for each distinct irreversible action.

## Current hard boundaries
- No live swaps, transaction signing/submission, platform fee collection, Sagi minting, authority changes, liquidity, PR merge, or production deployment.
- The 1,000 Mayhem bots remain visual/simulation-only and must never generate fake on-chain volume or trade against customers.
- CI success is not a security certification, and a test plan is not evidence that tests were executed.

## Latest verification — 2026-12-20

- New failure-path browser test is included in CI and passed in pull-request run #63 on commit `b85e8fa2f9c99d89ec0ea3fb2540019387e87ca0`. The matching push run #62 also completed successfully.
- [CI run #62 — push](https://github.com/brandingrealmoments-hub/brm-community/actions/runs/50576288486)
- [CI run #63 — pull request](https://github.com/brandingrealmoments-hub/brm-community/actions/runs/50576289774)
- PR #67 was rechecked: open, draft, unmerged. No merge or deployment was performed.
- Supabase organization inventory returned only project `xsmmjtbzplxswzaxufqx`; it is the existing active project and is not a dedicated disposable Olympus test project. No dedicated non-production test project was found.
- Read-only inspection of the four Olympus paper-trading tables confirmed RLS enabled, user-scoped SELECT policies, no anon SELECT/INSERT, and no direct authenticated INSERT/UPDATE grants. This is source/configuration evidence only; it does not prove two-account isolation under adversarial requests.
- Read-only inspection of `olympus_execute_paper_order` confirmed it is SECURITY DEFINER with an empty search_path, derives the caller from `auth.uid()`, and validates inputs, locks the caller's account row, and checks a per-user idempotency key. Authenticated EXECUTE is granted; anon EXECUTE is not. Independent two-user, concurrency, rollback, and abuse tests remain outstanding.
- Supabase security advisor still reports unrelated SECURITY DEFINER function exposure and leaked-password protection disabled. The paper-order function is also flagged because authenticated users can execute a SECURITY DEFINER RPC; that can be intentional only if the function's authorization and data access are independently validated. No security settings or database objects were changed.
- Supabase quoted a development-branch compute cost of **$0.01344/hour**. Creating a dedicated isolated test branch is not free; no branch was created because this cost needs your explicit approval.
- Full-page desktop/Android validation remains unexecuted. No access-controlled non-production preview was available or created.

## Founder approval follow-up — 2026-12-20

- Founder approved the previously quoted development-branch rate of **$0.01344/hour**.
- The organization cost quote was refreshed: branch recurrence hourly, amount $0.01344. A cost confirmation ID was obtained.
- Supabase rejected branch creation with: **"Branching is supported only on the Pro plan or above."** No branch was created, no hourly branch compute charge began, and no production database was modified.
- [CI run #64](https://github.com/brandingrealmoments-hub/brm-community/actions/runs/50576718986) completed successfully on head commit `9f2301115901568a0ac9bb90786303b82a1fb547`. The static sandbox job and all its steps passed.
- PR #67 was rechecked after CI: open, draft, unmerged, mergeable. It remains intentionally unmerged.
- The live-token failure test source was reviewed: it covers mocked HTTP 503, malformed JSON, network failure, hostile profile fields, unsafe non-HTTPS links, and HTTP 429. The Solana desk source was reviewed: it remains quote-only and does not construct, sign, submit, or execute transactions.
- No live transaction, token mint, fee collection, liquidity action, merge, deployment, or production database write was performed.

## Current blockers after approval

1. Supabase Pro plan (or a separately provisioned isolated test project) is required before two-account database testing. The hourly branch cost is approved, but the plan restriction is not bypassable from this workspace.
2. A non-production full-page preview and real Android/desktop device matrix are still needed.
3. Independent Solana transaction/wallet security review, legal/compliance review, Sagi name/mark clearance, and final artwork rights remain open.
4. Sagi remains unminted; metadata image URI, liquidity, and fee recipient are not configured.
5. PR #67 remains draft and unmerged; production launch is not approved.

## No-cost development environment — Founder-approved

- Founder approved creating a separate **Olympus Development** Supabase project in the existing **BrandingRealMoments LLC** organization, with a refreshed quoted project cost of **$0/month**. No Pro plan or managed database branch was required.
- Created project `hcozvaoriwnepkymkhkx` in `us-east-1`; Supabase reported `ACTIVE_HEALTHY`. Existing production project `xsmmjtbzplxswzaxufqx` was not modified.
- Development project started empty. No production customer rows, auth users, keys, or data were copied.
- Recreated the four Olympus paper-trading tables in the isolated development project, enabled RLS, applied owner-only authenticated SELECT policies, and denied direct anon/authenticated table writes.
- Recreated the paper-order RPC with fixed empty search_path, auth.uid()-derived ownership, input and balance/position validation, row locking, paper-only execution, and authenticated-only EXECUTE. Added a unique per-user idempotency constraint and ledger foreign-key indexes.
- Verified two-account RLS isolation using disposable synthetic identities inside a rolled-back transaction: user A could not see user B's account; both could see only their own. The transaction was rolled back, leaving no test users or paper trades persisted.
- Verified idempotent retry, invalid symbol/quantity/price/side rejection, overspend rejection, short-sale rejection, direct authenticated INSERT/UPDATE denial, anon SELECT denial, and rollback behavior. These SQL assertions passed in the isolated project.
- Rechecked Supabase advisors. One warning remains by design for the authenticated-callable SECURITY DEFINER paper-order RPC; it has a fixed empty search_path and auth.uid() ownership checks, but still needs independent security review. Two fresh ledger indexes are currently unused because the sandbox is new; this is informational, not a failed security check.
- Development project API URL: `https://hcozvaoriwnepkymkhkx.supabase.co`. A publishable key was retrieved for later configuration, but no key was added to GitHub, no app was repointed, and no production client configuration was changed.

## Remaining validation

- **Not yet passed:** concurrent duplicate requests/race tests, two independent browser-authenticated sessions through the normal sign-in flow, full-page desktop/Android preview tests, wallet-provider lifecycle tests, independent review of the SECURITY DEFINER RPC, and the separate Solana transaction/legal/brand gates.
- The database isolation and paper-trading negative-path SQL assertions passed in the new no-cost development project. This does not certify real-money trading or authorize deployment.
- PR #67 remains draft and unmerged. Live swaps, transaction signing/submission, platform fee collection, Sagi minting, liquidity, and production deployment remain disabled.


## Development environment isolation — 2026-12-20
- Created separate Supabase project Olympus Development (hcozvaoriwnepkymkhkx) on the Free plan at $0/month. Existing production project xsmmjtbzplxswzaxufqx was left unchanged.
- Updated the Olympus Exchange page on this feature branch to use only the development project URL and its publishable browser key. A source check confirmed the production project reference and former production browser key are absent from the updated page.
- Added tests/olympus-dev-project-isolation.cjs and wired it into the Olympus CI workflow. The regression check rejects the production project ID, privileged keys, and any non-development Supabase URL.
- The commit is not yet verified by a fresh Actions run. The full page has not been deployed to a private preview, so real browser/device validation remains pending. Do not open a public GitHub Pages preview for this purpose.
- The Supabase security advisor still flags the authenticated-callable SECURITY DEFINER paper-order RPC. Its use is intentional for the paper-order interface but remains subject to independent review. The current database is empty; no test records were persisted.
- The RPC uses a per-user account row lock and a unique per-user idempotency constraint. True concurrent-request tests and separate real authenticated browser sessions have not yet been completed.
- No production database, production page configuration, live swaps, transaction signing/submission, fee collection, Sagi mint, liquidity, PR merge, or production deployment was changed or authorized.


## Latest CI result — 2026-12-20
- GitHub Actions push run #50578485551 completed successfully on exact head commit 7afb410e87ec5a2353f5226be13bdb522532b36a. The static safety checks, JavaScript syntax checks, existing mocked Solana/token tests, development-project isolation regression, and new full-page Playwright smoke test all passed.
- The full-page test uses a mocked Supabase client and no real wallet. It checks the complete page DOM, guest state, 1,000-agent display, sandbox buy/sell, wallet opt-in, and a 390px mobile viewport. It is not a private deployed preview, actual authenticated-session test, or physical-device test.
- The matching pull-request workflow run was still in progress at the time of this note. PR #67 remains open, draft, and unmerged.
- A private preview has not been deployed because the GitHub repository is public and no access-controlled preview host has been configured. No public preview was exposed.
