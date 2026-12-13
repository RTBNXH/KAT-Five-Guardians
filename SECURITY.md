# Security Policy

## Current status

- **Target release:** `audit-freeze-183fd3c`
- **Frozen code baseline:** commit `183fd3c`
- **Ecosystem:** RTBNXH / KAT (Katordi)
- **Deployment status:** pre-audit code freeze
- **Mainnet:** strictly gated pending independent external audit sign-off
- **Verification baseline:** 113/113 deterministic harness tests and 142/142
  portal/site integrity checks passing

This repository contains the KAT Five Guardians portal, monitoring and
visualization models, deterministic adversarial simulations, and related
architecture specifications. It is not, by itself, proof that a live mainnet,
public gateway, production bridge, wallet, or signing path is deployed or safe
for real funds.

The Guardians and Katordi fusion are a monitoring, telemetry, and visual layer.
Fusion is strictly visual/telemetry-only: it does not create multisignature
authority, sign transactions, move treasury assets, or override native UTXO
ledger consensus rules.

## Supported audit target

Security review should use commit `183fd3c` as the frozen code baseline for
`audit-freeze-183fd3c`. Documentation added for the audit handoff should be
identified separately from that code baseline so auditors can distinguish
documentation changes from the frozen implementation.

The full auditor brief is in
[`EXTERNAL-AUDIT-HANDOFF-2026-12-13.md`](EXTERNAL-AUDIT-HANDOFF-2026-12-13.md).

## Reporting a vulnerability

Report suspected vulnerabilities privately to the repository owner,
DeWayn Blaze / RTBNXH, through GitHub. Do not publish exploit details, private
keys, seed phrases, credentials, or personal data in a public issue.

A useful report includes:

- affected commit and file or component;
- the security invariant believed to be violated;
- minimal reproduction steps or a proof of concept;
- expected versus observed behavior;
- impact and any prerequisites;
- whether the issue affects the deterministic model, portal, gateway design,
  bridge design, or a future live deployment.

Never send a seed phrase, private key, password, or other secret as part of a
report.

## Critical security invariants

Treat a demonstrated violation of any of these invariants as a critical
finding:

1. **Fail-closed zero-trust telemetry:** `UNKNOWN` never means green.
   Ambiguous synchronization, partial wire deserialization, stale data, or an
   unverified bridge receipt must result in rejection, `UNKNOWN`, or static
   quarantine—not optimistic acceptance.
2. **Solvency and bridge finality:** exited bridge liquidity must never exceed
   cryptographically finalized native-chain burn proofs. Receipts must be
   single-use, bound to a chain-domain ID, and subject to mandatory
   confirmation-depth finality.
3. **Burned UTXO immutability:** a UTXO committed to a finalized bridge exit
   must remain permanently unspendable on the native chain, including across
   shallow or deep reorganizations.
4. **Latched halt authority:** once Sovereign latches a pipeline halt or Nexus
   locks Treasury stasis, peer recovery or traffic normalization must not clear
   the lock. Clearance requires explicit, authenticated operator authorization.
5. **Native genesis sovereignty:** external chain tips, altered reward
   schedules, unauthorized minting rules, and other illicit state transitions
   must be rejected against native genesis rules regardless of external hash
   power or parent-chain claims.

## Five-ministry isolation model

- **FORGE (Armorer):** mempool and resource allocation, UTXO-weight
  prioritization, fee-market throttling, and spend-set locks for UTXOs
  committed to pending bridge exits.
- **SENTINEL (Warden):** header and state-transition validation against native
  genesis rules; malformed wire frames fail closed at the parser boundary.
- **PULSE (Herald):** peer scoring, adaptive rate limiting, eclipse detection,
  and quarantine or eviction of abusive peers.
- **NEXUS (Sorceress):** read-only indexing, state proofs, and the scrying
  portal; unverifiable synchronization breaks sync and locks the Treasury view
  in stasis.
- **SOVEREIGN (Monarch):** bridge-exit validation, single-use burn nullifiers,
  domain separation, confirmation-depth finality, and latched pipeline halts.

Local defenses are expected to absorb or reject threats at their module
boundary before cross-ministry escalation. Escalation must never turn a
monitoring or visualization state into unauthorized consensus, signing, or
treasury authority.

## Reproducing the baseline

From the repository root:

```sh
node tests/run.mjs
node website/check-site.mjs
```

Expected baseline at the freeze: **113/113 tests** and **142/142 site checks**
passing.

## Audit focus

External review should pay particular attention to the transition from
deterministic local harnesses to untrusted public-network I/O:

- live RPC/P2P gateway exposure, slow-loris and socket exhaustion, TCP framing,
  and asynchronous timing windows;
- distributed slow-drip Sybil traffic that remains below per-peer thresholds
  while degrading aggregate throughput;
- fee-floor recovery hysteresis and oscillation attacks that keep legitimate
  low-fee transactions priced out;
- operator-reset authentication, replay protection, access control, and key
  hygiene;
- persistence of quarantines, burned-UTXO nullifiers, and latched halts across
  restarts and sudden process or power loss.

## Mainnet gate

No mainnet launch, real-fund bridge operation, production signing path, or
treasury movement is authorized by this document. Those steps remain gated on
independent audit findings being addressed and explicit owner authorization.
