# Mempool Resilience Simulation — 2026-12-13

**Local deterministic simulation only.** No live/testnet node, peer,
or mempool was flooded. No consensus, difficulty, finality, wallet,
signing, or ledger state was touched. Not live-network proof.

Harness: `tools/mempool-resilience-simulation.mjs` (`--write` regenerates this file). Policy code: `src/pulse-relay.js`, `src/forge-weighting.js`.

## Spec

### Pulse (Herald) — dynamic relay thresholds

- Classify peer traffic by UTXO density (avg outputs/tx, dust
  ratio) and broadcast frequency (tx/min, bytes/min).
- Ceilings tighten adaptively as mempool stress rises (up to 60%).
- Over ceiling (or density-abuse shape) WITHOUT matching
  cryptographic proofs (proof ratio < 0.5, or unreported):
  **drop immediately**, latched until operator reset.
- Over ceiling WITH proofs: throttle to the ceiling, never drop.
- Absent density/proof data stays null — never invented.

### Forge (Armorer) — UTXO-weight prioritization

- Priority tiers: verified-weight native transitions, then native
  transitions, then dust; dust-penalized effective fee inside a
  tier, so spiked raw fees cannot buy dust past legit traffic.
- Verified-weight native transitions keep priority admission at
  the calm floor at any depth; plain native transitions pay the
  depth floor (1/5/10 sat/B) and keep a lane at critical depth.
- Dust required fee escalates with dust shape (ratio + count):
  cost-prohibitive at flood shapes (see metrics).
- Nothing is dropped: below-requirement / over-capacity txs are
  deferred, retained, counted, and re-admitted when the floor
  falls. Accounting: offered = confirmed + in-pool + deferred.

## Simultaneous replay

40 one-minute steps; attack window steps 5–24: flood peers + low-rate dust peers + attacker fee spike 5 → 80 sat/B, all at once, against 216 legit native tx/min.

## Results

- Pulse sheds attackers: true (6/6 flood peers dropped at step 5, 108000 flood tx shed at boundary; 40 low-rate dust peers also dropped at step 11 once adaptive ceilings tightened under stress)
- Forge absorbs without data loss: true (legit confirmed 8640/8640 = 100%, data loss 0, dropped 0)
- Throughput maintained: true (legit 216 confirmed/min during attack vs 216 baseline)
- Dust cost-prohibitive: true (dust required fee at busy depth 200 sat/B, at warn depth 100 sat/B, vs attacker max raw fee 80 sat/B; verified-native required 1 sat/B)
- Peak mempool depth: 1400 / capacity 2000; dust offered to Forge 24000, dust confirmed 3405, deferred still waiting (retained) 20000
- Battle visual entered at step: 11 (non-consensus)
- Counterfactual (no Pulse, no Forge weighting, plain FIFO): legit confirmed 15% in the same window
- Consensus touched: false · Network touched: false · Signing touched: false

## Timeline

- [attack @5] simultaneous replay begins: 6 flood peers x 900 tx/min + 40 low-rate dust peers x 100 tx/min, attacker fee spiking 5 -> 80 sat/B
- [local @5] PULSE drops flood peers at the boundary: throughput exceeded without matching cryptographic proofs (proof ratio 0.00 < 0.5)
- [local @5] FORGE weighting engages: verified-native and native tiers take capacity ahead of dust; dust required fee escalates with dust shape (see metrics)
- [escalation @11] adaptive tightening under stress drops the low-rate dust peers too: throughput exceeded without matching cryptographic proofs (proof ratio 0.00 < 0.5)
- [escalation @11] SENTINEL WARNING sustained -> battle visual (non-consensus) while Pulse sheds and Forge prioritizes
- [recovery @39] attack window closed; legit confirmed 8640/8640, accounting data loss 0

## Honest limits

- Simulation only: no live/testnet node, peer, or mempool was flooded; this is not live-network proof.
- Pulse/Forge are deterministic policy models; proof ratio is an abstract caller-supplied verified count — no cryptographic verification is performed by these modules.
- Low-rate dust peers start under Pulse ceilings and are admitted to Forge (the backstop) until adaptive tightening under stress drops them too; deferred dust is retained (counted), never silently dropped.
- Thresholds/multipliers are model constants, not mainnet-calibrated; real calibration needs live regtest load.
- Guardians do not modify consensus: relay/admission policy is node-local, battle state is visual only.
