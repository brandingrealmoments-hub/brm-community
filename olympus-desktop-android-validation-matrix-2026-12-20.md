# Olympus Exchange — desktop and Android validation matrix
Date: 2026-12-20
Status: test procedure only; no deployment or live trading authorized.

## Preconditions
- Use an access-controlled, non-production preview only after confirming its Supabase project is a dedicated test project with no customer data or money movement.
- Keep Solana transaction construction/signing/execution absent.
- Use disposable wallets and test tokens only if wallet-provider testing is later approved. Never enter seed phrases or private keys into the app or ChatGPT.
- Record browser/version, device/viewport, commit SHA, test time, result, sanitized console/network errors, and screenshots with account data redacted.

## Desktop matrix
| Area | Cases | Expected result |
|---|---|---|
| Layout | Chromium, Firefox, WebKit; 1440px, 1024px, 768px | No overlap, clipped controls, or horizontal overflow |
| Keyboard/accessibility | Tab order, visible focus, Enter/Space, labels, contrast, zoom 200% | Controls reachable and understandable without a mouse |
| Authentication | Guest, valid magic-link session, expired session, sign-out | Guest remains sandbox; account data is private; expired session fails closed |
| Wallet discovery | No wallet, Phantom/Solflare installed, locked wallet | No page-load prompt; connect is user-initiated; public address only |
| Wallet lifecycle | User rejects, timeout, disconnect, account change, provider removed | Clear status; no signing prompt; stale address cleared |
| Quote API | Valid quote, no route, 4xx/5xx, malformed JSON, slow response, offline, rate limit | Clear error; no transaction object used; quote marked indicative |
| Token discovery | Search, latest profiles, latest boosts, empty results, hostile fields, unsafe URLs | Remote data treated as untrusted; only HTTPS links accepted |
| Sandbox | Pause/resume, reset, paper buy/sell, invalid/over-limit amount | Simulation clearly labelled; no real wallet or market effect |
| Privacy | Inspect browser storage, network, console, logs | No secret keys, seed phrases, or privileged Supabase key in client |

## Android matrix
- Chrome on a physical Android device at narrow portrait and landscape widths.
- Check safe-area insets, keyboard covering fields, scrolling, touch target sizes, and chart resizing.
- Repeat guest/auth, wallet absent, quote success/error, token search, and sandbox order cases.
- Confirm external token links open safely and return to the app without losing state.
- Repeat with slow network and offline mode.

## Release acceptance
- Every case has a dated pass/fail result and reproducible evidence.
- No critical/high severity defect remains open.
- Browser console and network logs contain no secrets or personal data.
- Fresh CI passes on the exact tested commit.
- Independent reviewer signs the results.
- Any failure blocks release. A passing matrix does not replace legal review, backend isolation tests, or a Solana transaction security audit.

## Explicitly out of scope
No mainnet swap, signing, token mint, authority change, liquidity, fee collection, production deployment, or PR merge.
