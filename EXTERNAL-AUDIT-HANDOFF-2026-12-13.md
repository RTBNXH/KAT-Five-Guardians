# External Security Audit Handoff Brief

**Target release:** `audit-freeze-183fd3c`  
**Frozen code baseline:** commit `183fd3c`  
**Ecosystem:** RTBNXH / KAT (Katordi) consensus and cross-chain bridge
architecture  
**Deployment status:** pre-audit code freeze; mainnet strictly gated pending
independent audit sign-off  
**Verification baseline:** 113/113 core deterministic harness tests passing and
142/142 portal/site integrity checks passing

> Documentation note: this handoff and `SECURITY.md` were prepared for the
> audit package after the `183fd3c` code baseline was identified. Auditors
> should record the exact commit containing these documents separately from
> the frozen implementation baseline. Applying the `audit-freeze-183fd3c` tag
> and publishing the package are operator steps.

## 1. Purpose and scope

This brief gives an external audit team the architecture, invariants,
deterministic hardening history, and highest-priority attack surfaces needed
to reproduce the local baseline and focus review on live-environment and
white-box risks.

The repository contains the KAT Five Guardians portal, Guardian/Kingdom
monitoring and visualization models, deterministic adversarial simulations,
bridge-finality models, wire-parser hardening, and architecture
specifications.

Important scope boundaries:

- The deterministic simulations are local models and harnesses. They are not
  live-network proof.
- No public gateway or production bridge deployment is established by this
  handoff.
- No production wallet, signing path, treasury movement, or real-fund operation
  is authorized by this brief.
- Katordi fusion is strictly visual/telemetry-only. It is not multisignature
  authority and never overrides UTXO ledger consensus rules.
- Mainnet remains gated on independent audit sign-off and explicit owner
  authorization.

## 2. System architecture: five-ministry isolation model

The protocol design isolates consensus-facing validation, networking,
indexing, mempool resource allocation, and bridge operations across five
autonomous ministries. Local defenses must absorb or reject threats at the
module boundary before any cross-ministry escalation triggers.

### FORGE (Armorer) — mempool and resource allocation

- Enforces UTXO-weight transaction prioritization.
- Applies dynamic fee-market throttling during congestion and spam events.
- Maintains spend-set locks on UTXOs committed to pending bridge exits.
- Is expected to protect legitimate native UTXO transitions from speculative
  dust and micro-UTXO floods without losing legitimate transactions.

### SENTINEL (Warden) — consensus and block validation

- Validates block headers and state transitions strictly against native
  genesis rules.
- Ignores external parent-network fork signals when deciding native validity.
- Rejects altered rewards, unauthorized minting, invalid transitions, wrong
  genesis identity, and supply-rule violations.
- Rejects malformed wire frames fail-closed at the parser boundary.

### PULSE (Herald) — P2P propagation and peer defense

- Manages peer scoring and dynamic, adaptive rate limiting.
- Detects eclipse and propagation-degradation conditions.
- Quarantines or evicts spam broadcasters, malformed-frame senders, and
  reorg-attacking peers.
- Must bound peer-table and provenance state under reconnect churn.

### NEXUS (Sorceress) — indexing and scrying portal

- Serves read-only state queries and state proofs.
- Applies zero-trust verification before presenting synchronization or parity
  as verified.
- Rate-limits query delivery so indexer strain does not lock the ledger.
- Triggers static Treasury-view quarantine, or stasis, whenever sync parity
  cannot be cryptographically verified.
- Must never report unverified parity from stale, partial, or ambiguous data.

### SOVEREIGN (Monarch) — bridge and solvency state

- Governs cross-chain exit validation.
- Enforces single-use burn nullifiers and nonce tracking.
- Binds authorizations to a specific chain-domain ID.
- Requires confirmation-depth finality before bridge state is unlocked.
- Latches a pipeline halt when exited value would exceed verified finalized
  burns or another solvency discrepancy is forced.
- Strips execution payloads from bridge telemetry before verified state is
  passed to the Nexus scrying portal.

## 3. Core security invariants

Auditors should treat a demonstrated violation of any of the following five
invariants as a **Critical** finding.

### 3.1 Fail-closed zero-trust telemetry

`UNKNOWN = no green`. Ambiguous sync states, partial wire deserializations,
stale telemetry, malformed frames, or unverified bridge receipts must
immediately default to rejection, `UNKNOWN`, or static quarantine—never
optimistic acceptance.

### 3.2 Solvency and bridge finality

Exited bridge liquidity must never exceed cryptographically finalized
native-chain burn proofs. Every receipt must be bound to:

- a single-use nullifier;
- a specific chain-domain ID;
- the relevant burn and exit data; and
- a mandatory confirmation depth.

Identical replays, mutated-wrapper replays, premature exits, and cross-domain
replays must be rejected.

### 3.3 Burned UTXO immutability

Any UTXO committed to a finalized bridge exit is permanently unspendable on
the native chain. It must survive shallow and deep chain reorganizations
without a double-spend path. UTXOs committed to a pending exit must also be
protected by spend-set locks so a local reorg cannot spend burned inputs.

### 3.4 Latched halt authority

Once Sovereign latches a pipeline halt, such as on a solvency discrepancy, or
Nexus locks Treasury stasis, automated peer recovery or traffic normalization
must never clear the lock. Clearance requires explicit, authenticated operator
authorization. Recovery of one ministry must not overwrite another ministry's
latched state.

### 3.5 Native genesis sovereignty

External chain tips, altered reward schedules, unauthorized minting rules, and
other illicit state transitions are rejected unconditionally at the header
boundary, regardless of external hash power, claimed fork length, or
parent-chain validity signals.

## 4. Deterministic hardening progression

The progression below records the adversarial phases leading to the freeze.
Results are deterministic local-harness results, not claims of live-network
performance.

| Commit | Adversarial phase | Core/site tests | Verified telemetry and containment results |
|---|---|---:|---|
| `2c42812` | Five-ministry boundary and cascade | 99/99 | Absorbed 13,000 micro-UTXOs; rejected 13/13 bad headers; eclipse recovery improved modeled latency from 5,000 ms to 131 ms; shed 4,880/5,000 abusive queries; fabricated bridge proofs were not acknowledged. |
| `f4e9444` | Mempool fee-spike and flood | 103/103 | Shed 108,000 spam transactions and dropped 6/6 flood peers; confirmed 8,640/8,640 legitimate transactions; dust required fee scaled to 200 sat/B versus the attacker's 80 sat/B maximum. |
| `671a954` | Consensus poisoning | 106/106 | Accepted 0 malicious forks covering 10x reward, 1M unauthorized mint, history rewrite, wrong genesis, and over-cap supply; quarantined 5/5 attacker peers; guardian cluster retained one valid tip. |
| `2fba5e3` | Bridge replay and reorg | 110/110 | Accepted 0/50 receipt replays; 0 reorg double-spends; 0/5 cross-domain replays; 0 honest exits delayed past the finality window. |
| `183fd3c` | Wire fuzzing and async races | 113/113 core; 142/142 site | Rejected 640/640 malformed frames with 0 panics, 0 partial writes, and 0 handle leaks; 0 unauthorized latch clears under concurrent recovery. |

## 5. Reproducing the deterministic baseline

From the repository root at the frozen code baseline:

```sh
node tests/run.mjs
node website/check-site.mjs
```

Expected results:

```text
113 tests passed
142/142 site checks passed
```

The exact wording of the site-check summary may differ, but the count should
be 142/142.

Relevant simulation and specification files include:

- `ADVERSARIAL-SIMULATION-2026-12-13.md`
- `MEMPOOL-RESILIENCE-SIMULATION-2026-12-13.md`
- `CONSENSUS-RESILIENCE-SIMULATION-2026-12-13.md`
- `BRIDGE-FINALITY-SIMULATION-2026-12-13.md`
- `FUZZ-CONCURRENCY-SIMULATION-2026-12-13.md`
- `KINGDOM-ARCHITECTURE-SPEC-2026-12-13.md`
- `NEXUS-SORCERESS-SPEC-2026-12-13.md`
- `SOVEREIGN-BRIDGE-SPEC-2026-12-13.md`
- `SECURITY-AUDIT-2026-12-12.md`
- `SECURITY.md`

## 6. High-priority attack surfaces for external review

Commits `2c42812` through `183fd3c` were validated in deterministic local
harnesses. External auditors should therefore concentrate live-environment
and white-box analysis on the transition from simulated harnesses to
untrusted public-network I/O.

### 6.1 Real-world network I/O and gateway exposure

Audit the live RPC/P2P gateway boundary for:

- slow-loris and socket-exhaustion attacks;
- TCP framing and message-boundary edge cases;
- partial reads, oversized frames, and integer-overflow paths;
- asynchronous timing windows not reproducible in single-process deterministic
  runners;
- backpressure failures and unbounded queues;
- accidental exposure of node RPC, cookies, credentials, or write methods
  through a nominally read-only gateway.

### 6.2 Distributed slow-drip Sybil evasion

Evaluate whether an adversary distributing micro-UTXO floods or query loops
across hundreds of low-rate IP addresses can remain below Pulse's per-peer
quarantine thresholds while degrading aggregate Forge or Nexus throughput.

Review aggregate and adaptive limits, identity costs, peer diversity,
connection churn, and whether honest users are disproportionately throttled
during a distributed attack.

### 6.3 Fee-floor recovery hysteresis

Inspect how Forge decays its elevated dust fee floor—modeled as high as
200 sat/B during attack conditions—back to baseline after an attack subsides.

Confirm that an attacker cannot cheaply oscillate traffic to keep the floor
elevated and legitimate low-fee transactions priced out. Review decay rates,
cooldowns, minimum durations, and the treatment of verified native UTXO
transitions during recovery.

### 6.4 Operator-reset authentication and key hygiene

Verify the cryptographic signing, replay protection, authorization scope, and
access control governing the operator override used to clear:

- Sovereign latched pipeline halts; and
- Nexus Treasury stasis locks.

The reset path must not be triggerable by a bridge peer, ordinary recovery
event, unauthenticated request, replayed authorization, or cross-domain
signature. Review key storage, rotation, revocation, audit logging, and
emergency-access procedures.

### 6.5 Cross-process state persistence

Audit disk and database persistence across node restarts to confirm that the
following survive sudden power loss or process termination without reverting
to an unlocked or reusable state:

- quarantined peer lists and provenance records;
- burned-UTXO nullifiers and spend-set locks;
- consumed bridge receipts and nonces;
- active Sovereign latched halts;
- Nexus Treasury stasis locks;
- finality and solvency accounting.

Review write ordering, fsync or transaction guarantees, corruption handling,
backup restoration, and whether recovery can resurrect a consumed receipt or
clear a latch.

## 7. Additional review questions

External reviewers are also asked to examine:

1. Whether every `UNKNOWN`, stale, conflicting, or unverified state is
   prevented from rendering as green, parity, sync, or verified.
2. Whether bridge authorization digests in a production implementation use
   real cryptographic signatures and canonical encoding rather than model
   stand-ins.
3. Whether nullifier check-and-set operations are atomic under true
   concurrency and across processes.
4. Whether confirmation-depth rules handle deep reorgs, checkpoint policy,
   and competing tips without releasing unfinalized exits.
5. Whether peer quarantine can be abused to eclipse honest nodes or censor
   legitimate propagation.
6. Whether query and mempool rate limits preserve honest throughput under
   distributed load.
7. Whether portal rendering remains safe-DOM-only and cannot be induced to
   execute attacker-controlled metadata or bridge payloads.
8. Whether generated portal/docs copies remain byte-identical to their source
   build and cannot drift silently.

## 8. Known limitations

- The adversarial results are deterministic simulations and object models.
- Header hashes, authorization digests, and some proof values in the harnesses
  are stand-ins, not production cryptographic verification.
- Thresholds are regtest-calibrated or model constants, not mainnet-calibrated.
- No live public gateway, production bridge, or mainnet deployment is proven
  by the freeze baseline.
- Operator-reset authentication and durable cross-process persistence require
  production design and review before real-fund use.
- The outside audit remains a hard gate for mainnet and real funds.

## 9. Requested audit output

Please provide:

- findings ordered by severity, with invariant mapping;
- exact affected files, functions, and commits;
- reproducible proof-of-concept steps where applicable;
- distinction between model-only issues and production-deployment risks;
- recommended fixes and regression tests;
- residual-risk statement;
- explicit mainnet/no-mainnet recommendation and conditions for sign-off.

## 10. Freeze statement

Tagging `183fd3c` as `audit-freeze-183fd3c`, together with this brief, is
intended to give the external audit team a reproducible deterministic baseline
and direct its hours toward live-network edge cases. The tag itself does not
authorize mainnet, bridge operation with real funds, signing, or treasury
movement.
