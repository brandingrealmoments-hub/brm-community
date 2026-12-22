# Olympus Exchange — Real Solana Trading Upgrade

Status: engineering plan / not enabled for production trading  
Scope: upgrade the existing Olympus Exchange prototype in place. Preserve the current Mayhem sandbox, 1,000 simulated competitors, authenticated paper accounts, paper order history, live token discovery, and current visual identity.

## Current verified baseline

- `olympus-exchange.html` is a sandbox-first single-page application.
- Paper orders persist for authenticated users through `public.olympus_execute_paper_order`.
- The paper-order RPC is `SECURITY DEFINER`, has an empty search path, checks `auth.uid()`, validates inputs, locks the caller's account, enforces idempotency, and writes paper orders/positions/ledger atomically.
- `olympus-live-tokens.js` is read-only DexScreener discovery.
- `olympus-solana-swap.js` supports optional public-address wallet connection and a quote-only SOL/USDC request to Jupiter Swap API V2. It rejects unexpected transaction payloads.
- The current Supabase project is named **Olympus Development**. It is not a separately verified production environment.
- No live swap signing/submission, live transaction indexing, platform fee settlement, OLY token mint, liquidity pool, or production edge function is currently enabled.

## Target MVP: non-custodial Solana spot swaps

Use Jupiter Swap API V2 Meta-Aggregator flow (`GET /swap/v2/order` followed by wallet signing and `POST /swap/v2/execute`) as the default execution route. Do not use the legacy V1/Ultra API. Use quote-only requests without `taker` until the user explicitly opens the review/signing flow.

### Required user flow

1. User selects a supported Solana token pair and enters an amount.
2. Olympus requests a quote and validates the response schema, mints, amount, route, output amount, minimum output, price impact, fee fields, and quote expiry.
3. UI displays input amount, estimated output, minimum output, route venues, price impact, slippage policy, Jupiter fees, any Olympus integrator fee, and network/signature costs where known.
4. User opens a final confirmation panel that clearly names both token mints, amounts, fee recipient, fee rate, slippage, and wallet address.
5. The wallet provider constructs/signs only after a direct user click. No private keys, seed phrases, or signing authority are sent to Olympus servers.
6. The signed transaction is submitted using Jupiter's documented execute flow. The app must not auto-sign, auto-submit, retry a signed transaction blindly, or initiate background trades.
7. The UI tracks the returned signature until confirmed/finalized, handles failed/expired/replaced transactions, and reconciles actual token balances from chain data.
8. The saved activity record is written only after independently verifying the on-chain signature and token transfers.

## Architecture requirements

- Keep paper and live modes strictly separate. Distinct routes, labels, database tables, and execution functions. Never write a live transaction into paper tables.
- Non-custodial only for the first release. Never store wallet secrets or request seed phrases.
- Keep Jupiter API credentials server-side in Supabase Edge Function secrets or another approved secret manager. Never place API keys in `olympus-exchange.html`, `olympus-solana-swap.js`, public build variables, or browser storage.
- Add an authenticated quote/order-intent Edge Function only after current Supabase documentation is checked. It should validate supported mints, integer base-unit amounts, user session, rate limits, and provider responses. A quote request must never submit a transaction.
- Execution must require the user's connected wallet signature and an explicit confirmation action. Do not let the Edge Function sign for the user.
- Verify signatures and parsed token balance changes independently before recording fills or fee revenue. Use idempotency keyed by chain + signature.
- Treat RPC/indexer data and token metadata as untrusted. Validate addresses, decimals, token program, transaction status, and mint/account relationships.
- Maintain a provider-health state and fail closed when quotes, execution, or verification are unavailable.
- Do not use simulated bot orders, synthetic volume, or Mayhem chart ticks as live liquidity, real volume, market depth, or price discovery.

## Olympus revenue / integrator fees

- Do not hard-code a fee rate or assume every pair supports a fee.
- Current Jupiter V2 documentation describes referral fees for the Meta-Aggregator path using a configured referral account and referral fee. Eligibility, account initialization, fee range, pair support, current terms, and actual returned fee fields must be verified before enabling.
- Show the user the actual fee fields returned by the provider and distinguish Jupiter fees from Olympus revenue.
- No fee is considered earned until the confirmed on-chain transaction proves it reached the intended fee account.
- Do not create fee accounts, move funds, or choose a revenue rate without Founder approval.

## OLY token is a separate release

No token mint or liquidity pool is included in this MVP. Before any OLY deployment, Founder must approve a written specification covering chain/program, mint authority, freeze authority, decimals, fixed or variable supply, mint/burn permissions, metadata authority, allocation, vesting, treasury custody, liquidity, disclosures, and a rollback/incident plan. Independent security and legal review are required before deployment or public sale.

## Mayhem mode rules

- Preserve all 1,000 bots as simulation-only competitors in the first live-trading release.
- Label bot count, bot P/L, bot volume, and leaderboard as simulated at every point where they appear.
- Do not inject simulated bot orders into public pools, route quotes, market feeds, customer order books, or reported trading volume.
- Any later user-funded automated trading requires a separate opt-in, explicit strategy/risk limits, wallet-level authorization, kill switch, and review.

## Security and operational gates

- Use a separate production Supabase project and production Vercel environment. Do not silently repurpose the current development project.
- Require MFA for Founder/admin access; use least-privilege service credentials; keep service-role keys server-side only.
- Review every RLS policy, function privilege, Edge Function auth mode, CORS allowlist, rate limit, logging field, and secret before deployment.
- The current database linter reports leaked-password protection disabled (Free-plan limitation) and an authenticated SECURITY DEFINER paper-order RPC. The latter is intentional for paper writes but must be independently reviewed; do not remove EXECUTE or change its security mode without a tested replacement.
- Add abuse controls, sanctions/KYC assessment, incident response, support process, terms, privacy policy, risk disclosures, and a qualified legal assessment for the intended jurisdictions/business model.
- No public real-money launch until provider onboarding, security review, legal/compliance sign-off, operational monitoring, and a Founder release checklist are complete.

## Acceptance tests before any live release

1. Quote-only requests return no transaction when no taker is provided.
2. Invalid/unsupported mint, decimals, amount, slippage, and malformed provider responses fail closed.
3. A quote cannot trigger wallet prompts or network writes.
4. Wallet connect requests only public-address access.
5. No transaction is signed until the user reviews the exact transaction summary and clicks confirm.
6. Cancel/reject in wallet produces no submitted transaction and no ledger entry.
7. Execute failure, timeout, duplicate request, stale quote, and uncertain confirmation are handled without duplicate submission.
8. Confirmed signature is independently fetched and parsed; actual token balance deltas match the user-visible fill.
9. Fee fields are checked against the actual fee account and on-chain transfer; zero/unsupported fee is displayed as zero, never assumed.
10. One user's account/activity cannot be read or changed by another user.
11. Paper orders remain paper-only and all existing paper account/ledger reconciliation tests still pass.
12. Mayhem bot activity never changes on-chain balances or actual market volume.
13. Production secrets are absent from built frontend assets, source maps, logs, and browser storage.
14. Provider outage, RPC outage, rate limiting, and suspicious token metadata all disable the affected live action safely.

## Work sequence

- [ ] Confirm the actual production host/domain and establish a separate production Supabase project.
- [ ] Confirm Jupiter API key/account and current Swap V2 integrator-fee eligibility.
- [ ] Choose and document supported wallet adapters and supported Solana wallet environments.
- [ ] Implement a server-side quote/order-intent proxy with secrets kept private.
- [ ] Implement explicit wallet signing and Jupiter V2 execute flow behind a disabled feature flag.
- [ ] Implement chain confirmation, independent signature verification, and live activity reconciliation.
- [ ] Add token-risk and mint validation, slippage caps, spend limits, and kill switch.
- [ ] Add live trading telemetry and audit logs without collecting private keys or unnecessary personal data.
- [ ] Complete security, legal, provider, and operational reviews.
- [ ] Run the acceptance suite on devnet/test fixtures and then a Founder-approved, low-value mainnet smoke test.
- [ ] Enable production trading only after separate explicit Founder release approval.

## Sources to re-check at implementation time

- Jupiter Swap API V2 overview: https://developers.jup.ag/docs/swap
- Jupiter Order endpoint: https://developers.jup.ag/docs/api-reference/swap/order
- Jupiter Order and Execute / fee documentation: https://developers.jup.ag/docs/swap/order-and-execute
- Supabase Edge Functions: https://supabase.com/docs/guides/functions
- Solana wallet and transaction standards: https://solana.com/docs
