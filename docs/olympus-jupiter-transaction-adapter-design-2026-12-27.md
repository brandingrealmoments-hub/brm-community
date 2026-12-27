# Olympus Exchange · Jupiter transaction adapter design

Date: 2026-12-27

## Scope and current status

This document completes the design review for engineering step 5 only. It does **not** implement a Jupiter transaction request, construct or deserialize a transaction, request a wallet signature, submit a transaction, or enable a live swap.

The current Olympus Jupiter integration remains the authenticated, read-only quote path. The Devnet memo-signature harness remains isolated and is not a swap adapter.

## Provider interface decision

Before any execution implementation, use the Jupiter Swap API v2 **Build** flow as the candidate integration boundary, not an opaque Order/Execute shortcut. Build is the only candidate that exposes the transaction message/instruction material needed for independent inspection before a customer wallet is asked to sign. This is an architecture choice, not confirmation that a safe Devnet route is available or that Olympus is approved to execute Mainnet swaps.

The adapter must be a server-independent, deterministic module with these stages:

1. Accept an immutable, unexpired Olympus review intent and a separately fetched provider quote/build response.
2. Verify provider response version, requested input/output mint, exact input base units, minimum output, slippage ceiling, quote identity, and expiry against the immutable review.
3. Deserialize the returned transaction locally using a pinned and reviewed Solana SDK version. Resolve every address lookup table from trusted chain state; reject unresolved, stale, or ambiguous lookup tables.
4. Decode every compiled instruction using a program-specific decoder. Do not infer instruction meaning from program IDs, labels, route names, or provider-supplied display text.
5. Run the strict allowlist gate in `olympus-transaction-preflight.js` against the decoded instruction audit. Unknown programs, unknown instruction variants, unrecognized account roles, unexpected signers, unexpected writable accounts, token approvals/delegations, arbitrary transfers, and any fee/commission transfer fail closed.
6. Reconcile the fully decoded message against the review intent: fee payer and required signer must be the connected customer wallet; source/destination mints and token accounts must match; input amount must be exact; minimum output must be at least the user's approved slippage floor; all destinations and rent/lamport debits must be explained.
7. Freeze an audit report and show the exact transaction summary to the customer. No signing occurs in this design milestone.
8. Only after independent security review and separate Founder release approval may a future milestone add a user-click-only wallet signing path. Submission, confirmation, retries, settlement, and accounting require separate milestones and approvals.

## Why Build rather than Order/Execute

An opaque provider-managed order/execute path would reduce Olympus's opportunity to independently inspect the exact message before signing. A Build-style response makes local transaction inspection possible. It still does not make the message safe by itself: every instruction, account, signer, lookup-table resolution, amount, and destination must be independently decoded and checked.

## Provider and network gate

Jupiter's current Swap API documentation describes its swap order/build/landing flow with Mainnet routing/landing. A supported Devnet swap route for Olympus has **not** been established. Therefore:
- do not point this adapter at Devnet and assume Jupiter routes exist;
- do not send test-cluster signatures to Mainnet;
- do not use Mainnet with real funds as a substitute for missing Devnet acceptance;
- keep the adapter disabled until provider capability, network selection, and test strategy are formally verified.

## Required immutable adapter output

A future audit-only adapter may return:
- provider/API version and quote identifier;
- cluster identifier and blockhash context;
- exact fee payer and required signer set;
- message version and resolved lookup-table addresses;
- decoded instruction list, program IDs, semantic instruction kinds, account roles and writable/signer flags;
- source and destination mints/accounts and exact base-unit amounts;
- minimum output and slippage basis points;
- all lamport/token debits, rent, and fee destinations;
- a deterministic message digest;
- allowlist policy version and pass/fail reasons.

The output must not contain secret keys, seed phrases, wallet private material, or a fabricated safety verdict based only on provider metadata.

## Explicit non-goals

No transaction construction in the app, signing, submission, RPC broadcast, Jupiter Execute call, fee collection, token mint, custody, liquidity commitment, or production deployment is included. A passing unit test is not a security audit.
