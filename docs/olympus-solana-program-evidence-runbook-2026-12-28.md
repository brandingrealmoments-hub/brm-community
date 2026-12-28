# Olympus Solana Program Evidence Runbook

**Status: evidence collection procedure only. No Jupiter or DEX program is approved by this document.**

## Purpose

The program registry must remain empty until each supported program has a reproducible, cluster-specific evidence package and an independent reviewer has approved the exact deployed version. A vendor's integration guide or a program ID copied from an example is not sufficient by itself.

## Required evidence package

For every proposed program and cluster, collect:

1. **Canonical identity** — program ID copied from the protocol's current official deployment documentation or maintained source repository, with URL, retrieval date, and commit/release when available.
2. **Finalized on-chain account snapshot** — raw `getAccountInfo` response at `finalized`, including context slot, API version when supplied, executable flag, owner/loader program, lamports, data encoding, and account-data length.
3. **Loader relationship** — identify the loader type and, for upgradeable-loader deployments, decode the Program account's ProgramData address and fetch the ProgramData account at the same or later finalized context. Reject missing, mismatched, or unsupported loader layouts.
4. **Upgrade authority** — decode the ProgramData metadata and record the upgrade authority, or explicitly record immutable status. Do not infer immutability from a null or omitted RPC field.
5. **Deployed binary identity** — extract the deployed program bytes using a reviewed loader-aware parser, calculate SHA-256 over the precisely defined byte range, record the parser version and source, and independently reproduce the hash. A hash of the JSON response or encoded base64 text is not the executable hash.
6. **Deployment version** — map the exact binary hash to a source release/commit using reproducible-build evidence where available. If that mapping cannot be proven, label the deployment version unknown and do not approve semantic decoding against a guessed version.
7. **Independent review** — reviewer identity, date, evidence URLs, parser/tool versions, findings, and explicit approval of the exact cluster + program ID + binary hash tuple.

## Collection rules

- Use a trusted RPC provider and `finalized` commitment. Save raw responses and request metadata.
- Record context slots for all related account reads. If snapshots are inconsistent or stale, recollect; do not combine unrelated observations.
- Verify the program account is executable and owned by a recognized loader. Solana's RPC `getAccountInfo` exposes `executable`, `owner`, `data`, and context metadata.
- For upgradeable deployments, verify the ProgramData relationship and authority from the loader's actual account layout. Do not assume every program uses the same loader.
- Cross-check the account and authority with the Solana CLI's `solana program show` output, but retain raw RPC evidence as the machine-readable source.
- Never accept a program ID solely because it appears in an aggregator quote or transaction.
- Any upgrade changes the deployed binary identity and invalidates prior approval until the new version is reviewed.
- Unknown loader, unsupported account layout, missing inner-instruction visibility, or unrecognized program variant means fail closed.

## Registry admission checklist

An entry may be proposed only when all of the following are present:

- [ ] official protocol source for program ID and intended version
- [ ] finalized RPC snapshot and context slot
- [ ] executable account and recognized loader verification
- [ ] loader-aware ProgramData and upgrade-authority decoding, if applicable
- [ ] deployed binary hash reproduced independently
- [ ] version-to-source mapping or explicit unknown-version block
- [ ] independent reviewer approval for exact cluster, program ID, and binary hash
- [ ] version-specific instruction decoder and adversarial fixtures reviewed separately

The registry validator's structural `status: independently-reviewed-approved` field is not itself evidence. It must only be populated after the evidence package exists and an authorized maintainer records the review.

## Current Olympus decision

**NO-GO.** The registry intentionally contains no approved Jupiter or DEX programs. This runbook does not add IDs, decode instructions, enable transaction construction, sign or submit swaps, or change the paper-trading boundary.

## Primary technical references

- Solana RPC `getAccountInfo`: https://solana.com/developers/docs/rpc/http/getaccountinfo
- Solana account types and program / ProgramData relationship: https://solana.com/developers/docs/core/accounts/account-types
- Solana program deployment and `solana program show`: https://solana.com/developers/docs/programs/deploying
