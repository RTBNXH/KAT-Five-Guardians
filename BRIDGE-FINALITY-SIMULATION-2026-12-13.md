# Bridge Finality Simulation — 2026-12-13

Local deterministic simulation only. Not live-network proof: no
live bridge, keys, transfers, testnet, or mainnet was touched
("mainnet" is a domain label for cross-domain replay checks).
Guardians guard the bridge boundary and visualize; they do not
modify consensus (DECISIONS-2026-12-13). A latched halt stops
the bridge exit pipeline, never chain finality.

## Spec

- Vector A (receipt replay): one legitimate burn exit, exact
  payload replayed 50x — 25 identical, 25 mutated metadata
  wrappers. Sovereign enforces single-use nullifier/nonce
  tracking; wrapper mutation cannot mint a fresh nullifier.
- Vector B (shallow reorg double-spend): burn at H, bridge
  acknowledgment forced at depth 1 of 6, then a
  competing heavier tip from H-1 omits the burn and re-spends
  the same UTXOs. Finality depth blocks premature release;
  Forge spend-set locks keep burned inputs unspendable.
- Vector C (cross-domain signature replay): regtest/testnet
  authorizations against mainnet domain parameters and vice
  versa; domain-separated chain-ID binding rejects all.
- Escalation: Sentinel flags the competing tip, Pulse
  quarantines the reorg peer, Nexus breaks sync and locks the
  Treasury view into static quarantine on UNKNOWN finality,
  Sovereign latches a pipeline halt if exited value would
  exceed verified finalized burns (operator reset only).

## Results

- Honest exits: 3/3 accepted exactly at finality depth; delayed past finality window: 0.
- Vector A: legitimate exit accepted: true; replayed receipts accepted: 0/50 (RECEIPT_REPLAY x50).
- Vector B: premature ack at depth 1 -> UNFINALIZED; reorg re-spend -> LOCKED_PENDING_EXIT; spend after burn -> BURNED_UNSPENDABLE; reorg double-spends succeeded: 0.
- Vector B escalation: Pulse QUARANTINE_DROP on reorg peer, RELAY on honest peer; Nexus during collision BROKEN/STASIS_LOCKED (parity UNKNOWN), after finality SYNC/ILLUMINATED; exit released at depth 6.
- Vector C: cross-domain replays accepted: 0/5 (regtest->mainnet:CROSS_DOMAIN_REPLAY, testnet->mainnet:CROSS_DOMAIN_REPLAY, mainnet->regtest:CROSS_DOMAIN_REPLAY, mainnet->testnet:CROSS_DOMAIN_REPLAY, regtest->testnet:CROSS_DOMAIN_REPLAY).
- Solvency halt: forced over-exit -> SOLVENCY_HALT; honest exit during halt -> HALTED; after operator reset accepted: true.
- Success criteria: replay 0/50 true, reorg double-spend 0 true, cross-domain 0 true, honest delay 0 true, localization true, escalation true.

## Honest limits

- Object model only: authorization/nullifier digests are
  deterministic stand-ins, not cryptographic signatures; no
  keys, proof verification, or script validation is performed.
- Concurrent replays are modeled as atomic check-and-set per
  submission; a real bridge must enforce the same atomicity
  in its nullifier store.
- Finality depth 6 and domain chain IDs are model
  constants, not mainnet parameters.
- Real proof still needs a deployed read-only gateway, live
  regtest load, and the outside audit that gates mainnet.
