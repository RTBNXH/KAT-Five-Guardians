# Guardian Responsibility Matrix

| Guardian | Part | Subsystem | Independent signal | Probe |
|---|---|---|---|---|
| FORGE | right arm | creation | creation readiness + rune etch count + inscription count + fee rate/recipient or model + active listings + classified spendable/protected UTXOs | `forge:creation` |
| SENTINEL | left arm | mempool-watch | mempool depth + bytes/vsize + fee rate (`feeRateSatPerVb` wired) + congestion severity | `sentinel:mempool` |
| PULSE | torso | block-heartbeat | height + tip hash/time + headers + peers + genesis + sync/reorg state + staleness | `pulse:chain-tip` |
| NEXUS | hips/legs | indexer-relay | indexer height/lag/state + inscription/rune/domain registry counts + at least two gateway agreement checks + completeness ratio | `nexus:indexer-gateways` |
| SOVEREIGN | head | presentation | presents the other four Guardians' verified health; explorer-route failure may only degrade Sovereign, never upgrade another Guardian | `sovereign:presentation` |

Each Guardian is measured independently. One Guardian's data never
fabricates another's health. Missing sub-signals read `UNKNOWN`;
measured impairment reads `DEGRADED`/`DOWN`/`STALE` as applicable.
Sovereign has no override authority.
