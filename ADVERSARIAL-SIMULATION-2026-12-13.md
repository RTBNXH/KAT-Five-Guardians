# Adversarial Battle Simulation — 2026-12-13

**Local deterministic simulation only.** No testnet/mainnet node was
flooded, eclipsed, or sent malformed blocks. No consensus, difficulty,
finality, wallet, signing, or ledger state was touched. This proves
the localization ordering of the ministry defense design against the
existing engines — it is **not** live-network proof.

Harness: `tools/adversarial-simulation.mjs` (`node tools/adversarial-simulation.mjs --write` regenerates this file).

## Summary

- Scenarios: 5
- All local defenses hold: true
- Local defense before escalation (every scenario): true
- All cascades contained: true
- Escalations fired: 5/5
- Consensus touched: false · Ledger override: false · Signing touched: false · Network touched: false

## FORGE (Armorer) — forge-throughput

- **Attack:** mempool flood with micro-UTXOs to induce state bloat
- **Local defense:** native fee-market throttling: admission floor rises with depth (1 -> 5 -> 10 sat/B, closed at depthCritical); below-floor micro-txs deferred to quarantine display
- **Local defense holds:** true
- **Escalation trigger:** sustained anomaly past regtest-calibrated depthWarn=250 / depthCritical=1500 for 2 consecutive samples
- **Escalation:** SENTINEL battle visual + quarantine display state; PULSE admission-priority reroute for valid traffic (display/admission model only — no consensus quarantine)
- **Escalation fired:** true (after local defense: true)
- **Cascade contained:** true
- **Metrics:**
  - legitOffered: 1000
  - legitAdmitted: 1000
  - legitAdmissionPct: 100
  - microOffered: 13000
  - microAdmitted: 8500
  - microDeferred: 4500
  - quarantineDisplayPeak: 4500
  - peakDepth: 1621
  - finalDepth: 11
  - battleEnteredAtStep: 11
  - peakFusionState: UNKNOWN
- **Timeline:**
  - [attack @0] micro-UTXO flood begins (500/step at 1 sat/B)
  - [local @1] fee floor rose to 5 sat/B at depth>=250; below-floor micro-UTXOs deferred to quarantine display
  - [attack @10] attacker pays up (400/step at 12 sat/B), sustained
  - [escalation @11] sustained depth past calibrated thresholds: SENTINEL WARNING -> battle visual + quarantine display; PULSE reroutes valid traffic with admission priority
  - [recovery @49] flood stopped; depth drained to 11, battle visual exited
- **Honest limits:** admission/queue arithmetic model; no real mempool, fee market, or UTXO set was exercised

## SENTINEL (Warden) — sentinel-quarantine

- **Attack:** malformed blocks attempting to mutate state
- **Local defense:** boundary header validation (height continuity, prev-hash link, hash format, state-root match); rejects go to capped quarantine display, tip never moves on a reject
- **Local defense holds:** true
- **Escalation trigger:** >=5 malformed headers within a 20-header window
- **Escalation:** SOVEREIGN automated pipeline halt + latched alert (telemetry/display pipeline only — block propagation and consensus are never frozen, per locked rule)
- **Escalation fired:** true (after local defense: true)
- **Cascade contained:** true
- **Metrics:**
  - headersSeen: 40
  - validAccepted: 27
  - malformedRejected: 13
  - quarantineDisplaySize: 10
  - quarantineCap: 10
  - finalTipHeight: 148
  - pipelineHaltedAt: 14
  - validAcceptedAfterHalt: 17
- **Timeline:**
  - [attack @0] malformed block headers injected into header stream
  - [local @2] malformed header rejected at boundary (bad-prev-hash), placed in quarantine display; tip unchanged
  - [escalation @14] persistent malformed stream (5 in window) -> SOVEREIGN pipeline halt: HALTED (telemetry pipeline only; valid headers keep validating)
  - [recovery @39] tip advanced to height 148 on valid headers only; halted pipeline awaits operator reset
- **Honest limits:** header-shape model only; no real block validation, PoW check, or state transition was executed

## PULSE (Herald) — pulse-propagation

- **Attack:** peer eclipse + artificial latency injection
- **Local defense:** drop peers with >=3 missed heartbeats or >2000ms latency; re-index routes; admit standby peers
- **Local defense holds:** true
- **Escalation trigger:** propagation score (responsive fraction) < 0.65 for 2 consecutive samples
- **Escalation:** NEXUS scrying-mirror stasis display until velocity recovers (visual only; no consensus velocity gate exists)
- **Escalation fired:** true (after local defense: true)
- **Cascade contained:** true
- **Metrics:**
  - peersBefore: 24
  - peersDropped: 14
  - standbyAdded: 8
  - peersAfter: 18
  - scoreBefore: 0.25
  - scoreAfter: 0.78
  - medianLatencyBeforeMs: 5000
  - medianLatencyAfterMs: 131
  - stasisAtSample: 1
  - stasisClearedAtSample: 3
- **Timeline:**
  - [attack @0] eclipse attempt: 14/24 peers unresponsive, 4 at 900ms
  - [local @0] dropped 14 unresponsive peers; routes re-indexed to responsive set
  - [escalation @1] propagation score 0.6 < 0.65 for 2 samples -> NEXUS mirror stasis display (visual only)
  - [local @2] 8 standby peers routed in; responsive set rebuilt
  - [recovery @3] propagation score restored to 0.78; mirror stasis cleared
- **Honest limits:** peer table is a deterministic model; no real P2P network, eclipse resistance, or propagation was measured

## NEXUS (Sorceress) — nexus-query-strain

- **Attack:** hyper-dense state query loops targeting the scrying portal
- **Local defense:** per-source rate limiting (120/min, real provenance limiter) sheds excess with 429; query engine isolated from ledger
- **Local defense holds:** true
- **Escalation trigger:** zero-trust verification lag > 2000ms under admitted load
- **Escalation:** Co-Op Sync Combo breaks -> treasury view stasis-locked until lag/parity recover (display lock only)
- **Escalation fired:** true (after local defense: true)
- **Cascade contained:** true
- **Metrics:**
  - attackerQueries: 5000
  - attackerAllowed: 120
  - attackerRejected: 4880
  - legitQueries: 200
  - legitAllowed: 200
  - legitSuccessPct: 100
  - peakVerificationLagMs: 2667
  - recoveredLagMs: 1667
  - treasuryDuringAttack: STASIS_LOCKED
  - treasuryAfterRecovery: ILLUMINATED_FOR_REVIEW
- **Timeline:**
  - [attack @0] hyper-dense state query loop from one source (5000 queries)
  - [local @1] rate limiter admitted 120 attacker queries, shed 4880 with 429; ledger/query isolation held
  - [escalation @2] verification lag 2667ms > 2000ms -> Sync Combo breaks, treasury view STASIS_LOCKED
  - [recovery @3] attack window expired; lag back to 1667ms; sync restored (both sides green)
- **Honest limits:** limiter is the real code; lag is a queueing model, not measured indexer/verification latency

## SOVEREIGN (Monarch) — sovereign-bridge-stress

- **Attack:** malformed bridge payouts + fabricated state proofs
- **Local defense:** zero-trust verification against trusted anchors; unverified/conflicting proofs never acknowledged; execution payloads stripped to telemetry allowlist
- **Local defense holds:** true
- **Escalation trigger:** execution/write attempt in bridge message, on top of a fabrication streak
- **Escalation:** automated bridge-pipeline halt (latched, operator reset) + Katordi fusion DEFENSIVE visual — explicitly never guardian-signature override of ledger state; UNKNOWN headline, preview not earned
- **Escalation fired:** true (after local defense: true)
- **Cascade contained:** true
- **Metrics:**
  - proofsSubmitted: 8
  - acknowledged: 2
  - rejected: 5
  - fabricatedAcknowledged: 0
  - strippedFieldCount: 5
  - haltLatched: true
  - fusionState: UNKNOWN
  - fusionHealthyClaimed: false
  - stateAfterOperatorReset: PARITY
- **Timeline:**
  - [attack @0] fabricated external state proofs + malformed bridge payout
  - [local @1] fabricated proof isolated: UNVERIFIED (CONFLICTING); telemetry not acknowledged
  - [escalation @2] execution payload in bridge message -> pipeline HALTED, alert latched; chain consensus/finality untouched
  - [escalation @3] systemic threat -> Katordi fusion visual: UNKNOWN display (no signatures, no ledger override)
  - [recovery @4] operator reset; valid proof acknowledged again: PARITY
- **Honest limits:** proof verification is the real pipeline code against a fixture anchor registry; no live bridge or external chain exists

## Honest limits (whole simulation)

- Simulation only: no testnet/mainnet node was flooded, eclipsed, or sent malformed blocks; this is not live-network proof.
- Models are deterministic arithmetic/object models mapped to the existing engines (reflex, sentinel anomaly, sovereign bridge pipeline, provenance rate limiter, fusion state machine).
- Thresholds are regtest-calibrated (2026-12-13) or stated model constants — not mainnet-calibrated.
- Consensus-touching wording in the source protocol (quarantine enforcement, propagation freeze, signature ledger override) is reinterpreted under the locked rules as display/telemetry states. Guardians do not modify consensus.
- Real proof still requires: deployed read-only gateway, live regtest load, outside audit before any mainnet claim.
