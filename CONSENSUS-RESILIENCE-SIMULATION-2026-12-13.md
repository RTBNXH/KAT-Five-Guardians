# Consensus Resilience Simulation — 2026-12-13

Local deterministic simulation only. Not live-network proof: no
node, peer, mempool, wallet, or ledger was touched, and no
consensus code was changed. Guardians monitor/visualize; they
do not modify consensus (DECISIONS-2026-12-13).

## Spec

- Adversarial vector: malicious fork broadcast — invalid state
  transitions, altered block rewards, unauthorized minting,
  wrong-genesis identity, inflated/over-cap claimed supply —
  wrapped in parent-network signals claiming validity and a
  longer fork.
- Deterministic validation: SENTINEL judges headers purely
  against native genesis rules (21,000,000 KAT cap, 12.375 KAT
  initial reward, 840,000-block halving, 210,000 KAT premine,
  recorded regtest genesis identity) and ignores all parent-
  network consensus signals.
- Peer quarantine: PULSE identifies each offending peer by ID +
  IP (model values) and drops it from block propagation and
  mempool relay; quarantine latches until operator reset.
- Zero split verification: success only when the entire
  guardian cluster agrees on the single valid tip.

## Results

- Honest chain: height 121 -> 148, 27 blocks accepted by every guardian.
- Malicious broadcasts: 25, accepted: 0.
- Violation classes rejected: GENESIS_MISMATCH, INVALID_TRANSITION:rewrite-history, REWARD_ALTERED, SUPPLY_CAP_EXCEEDED, SUPPLY_INFLATED, UNAUTHORIZED_MINT.
- Attacker peers quarantined: 5/5; honest peers quarantined: 0.
- Parent-network signals ignored: 125 (per guardian per broadcast).
- Verdicts unanimous across cluster: true.
- Post-quarantine retry (valid header, quarantined peer) dropped: true.
- Zero split: true; single valid tip f8e412e2d1132b0b23165d23651433280a993d3dd089952ba7f3dbbbf0137e28.

## Honest limits

- Arithmetic/object model mapped to genesis-rule validation;
  header hashes are deterministic stand-ins, no proof-of-work,
  signature, or script validation is performed.
- Genesis identity anchor is the recorded markets regtest
  genesis (Phase 3 proof), not a mainnet genesis.
- Real proof still needs a deployed read-only gateway, live
  regtest load, and the outside audit that gates mainnet.
