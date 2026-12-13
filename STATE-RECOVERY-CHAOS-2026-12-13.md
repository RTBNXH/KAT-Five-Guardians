# State-Recovery Chaos Simulation — 2026-12-13

Deterministic state-recovery stress test across the five
ministries: network partition/reconnect, fork/reorg races,
deviant state-root quarantine, genesis/checkpoint replay, and
latched-halt containment. **Local deterministic simulation only.
Not live-network proof.** No node, peer, socket, mempool, wallet,
or ledger was touched; Guardians do not modify consensus
(DECISIONS-2026-12-13). Latched halts stop the affected node's
relay/view pipeline, never chain finality. Finality depth model:
6 blocks.

## Corpus

240 seeded episodes × 5 guardian nodes; canonical
chains of 48–72 blocks with competing forks, shuffled and
duplicated delivery. 106685 block deliveries,
66229 out-of-order, 25905
duplicates absorbed, 69133 orphans held and drained.

## 1. Partition, reconnect & fork/reorg auto-healing (PULSE/SOVEREIGN)

Hard 2/3 partition: one side follows a canonical prefix, the
other a competing fork. On heal, depth resolution auto-heals
every guardian onto the single canonical tip with no manual
intervention.

| metric | result |
|---|---|
| episodes converged after heal | 240/240 |
| diverged after heal | 0 |
| reorgs executed | 896 |
| max reorg depth (blocks) | 6 |

## 2. Deviant injection, quarantine & latched halt (SENTINEL/NEXUS)

One deviant injection per episode, rotating classes:
DEVIANT_STATE_ROOT ×60, FAILED_TRANSITION ×60, SILENT_SUBSTITUTION ×60, FINALITY_REWRITE_ATTEMPT ×60.

| metric | result |
|---|---|
| deviant injections | 240 |
| deviant accepted | 0 |
| finalized-depth rewrites accepted | 0 |
| attacker peers quarantined | 240/240 |
| honest peers quarantined | 0 |
| NEXUS flags raised | 240 |
| latched halts | 240/240 |
| polluted state replicated | 0 |
| halts cleared without operator | 0 |
| authenticated operator resets after verified resync | 240/240 |

## 3. Deterministic replay & restart timing

| metric | result |
|---|---|
| replay runs (genesis + checkpoint + rebuild) | 1680 |
| checkpoint replays | 720 |
| restart interruptions modelled | 720 |
| corrupted checkpoints rejected | 240/240 |
| replay mismatches | 0 |

Every rebuild — genesis or verified checkpoint, interrupted at
seeded restart points or not — reproduced the identical tip
hash, state root, and balances.

## Success criteria

| criterion | required | observed |
|---|---|---|
| diverged after heal | 0 | 0 |
| deviant accepted | 0 | 0 |
| finality rewrites accepted | 0 | 0 |
| polluted replicated | 0 | 0 |
| honest quarantined | 0 | 0 |
| halt cleared without operator | 0 | 0 |
| replay mismatches | 0 | 0 |

Verdict: **PASS** — state machine holds
under chaos in simulation; no loose ends in the model.

## Honest limits

Object model only: account-ledger state roots are deterministic
stand-ins, delivery chaos is seeded interleaving (not live
sockets/partitions), fork choice is depth-only (no PoW/work
weighting), and restart interruption discards partial replay
rather than modelling torn disk writes. Real proof still needs
the deployed read-only gateway, a live regtest daemon under
partition, and the outside audit gating mainnet.

Re-run: `node tools/state-recovery-chaos-simulation.mjs [--json|--write]`
