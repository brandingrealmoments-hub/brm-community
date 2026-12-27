# Olympus Exchange · unsigned Solana v0 decoder milestone

Date: 2026-12-27

## Implemented in this milestone

- Add a pinned @solana/web3.js test/runtime dependency for an audit-only decoder.
- Deserialize base64 serialized Solana v0 transactions using the SDK rather than a handwritten wire parser.
- Require unsigned signatures (all signature bytes zero) at this decoder boundary.
- Resolve address lookup tables only when the caller supplies the exact lookup-table account set referenced by the message; reject missing, extra, or unresolved tables.
- Expand compiled instruction program IDs, account addresses, signer/writable flags, instruction data, recent blockhash, and a SHA-256 digest into a deterministic audit record.
- Add offline fixture tests for successful v0 decoding, account expansion, malformed input, invalid lookup-table input, and rejection of a signed transaction.

## Strict limitations

This is a structural decoder, not a swap validator. Every instruction is deliberately labelled semanticKind=undecoded and every account role semanticRole=undecoded. It does not decode System, SPL Token, Token-2022, Associated Token, Compute Budget, Jupiter, or DEX instruction semantics. It does not fetch lookup tables or blockhashes from chain, establish blockhash freshness, simulate, calculate fees, compare against an immutable customer-approved order intent, or establish that a message is safe.

The decoder is not imported by the live app and is not connected to any wallet. It has no signing, submission, RPC, fee collection, custody, or order execution path. Passing tests do not authorize a swap.

## Provider/network boundary

Jupiter's current Build documentation describes raw instruction responses and its own Mainnet landing endpoint. Olympus has not established a supported Devnet swap route. Therefore this milestone uses only an offline synthetic Memo instruction fixture and does not call Jupiter Build, access Mainnet, or broadcast any transaction.

## Next required work

1. Add audited program-specific instruction decoders and a curated, versioned program/account policy.
2. Resolve address lookup tables and blockhash lifetime against trusted RPC state in a read-only adapter.
3. Reconcile every debit, token account, mint, output threshold, compute budget, fee, and destination against an immutable user-approved intent.
4. Add simulation and independent security review before any user-controlled signing milestone.
