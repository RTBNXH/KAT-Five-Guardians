# Fuzz + Concurrency Simulation — 2026-12-13

Final deterministic adversarial fuzzing and concurrency stress
simulation closing the local hardening phase before code freeze and
external audit. **Local deterministic simulation only. Not
live-network proof.** No node, peer, socket, bridge, keys, or
mainnet was touched; Guardians do not modify consensus
(DECISIONS-2026-12-13). Latched halts stop pipelines/views, never
chain finality.

## 1. Malformed wire deserialization fuzzing (fail-closed)

640 malformed frames (320 Sentinel header + 320 Sovereign
bridge receipt) injected into `src/wire-parsers.js`:

| category | payloads |
|---|---|
| zero-length | 80 |
| truncated | 80 |
| oversized | 80 |
| non-utf8 | 80 |
| integer-overflow | 80 |
| type-confusion | 80 |
| missing-field | 80 |
| syntax-mutation | 80 |

Deterministic rejection errors:

| error | count |
|---|---|
| AMOUNT_MALFORMED | 39 |
| BURN_HEIGHT_MALFORMED | 2 |
| CHAIN_ID_MALFORMED | 28 |
| DOMAIN_MALFORMED | 5 |
| FIELD_MALFORMED:authorization | 2 |
| FIELD_MALFORMED:burnTxId | 4 |
| FIELD_MALFORMED:nonce | 15 |
| FIELD_MALFORMED:nullifier | 3 |
| FIELD_MALFORMED:recipient | 3 |
| HASH_MALFORMED:genesisHash | 8 |
| HASH_MALFORMED:hash | 22 |
| HASH_MALFORMED:prevHash | 5 |
| HEIGHT_MALFORMED | 39 |
| MALFORMED_JSON | 160 |
| NON_UTF8 | 80 |
| OVERSIZED | 80 |
| REWARD_MALFORMED | 40 |
| TRANSITIONS_MALFORMED | 6 |
| UTXOS_MALFORMED | 19 |
| ZERO_LENGTH | 80 |

- Rejected at boundary: **640/640**;
  accepted: **0**
- Parser panics/crashes: **0** (parsers never throw)
- Partial state mutations: **0** (guard
  snapshot byte-identical before/after; Sovereign never half-parsed)
- Pulse quarantine: **16/16**
  malformed-frame peers dropped + quarantined; honest peer
  `RELAY`, quarantined: false
- Valid control frames parse: header true,
  receipt true; tip unchanged: true

## 2. Cross-ministry async race + latch integrity

24 seeded interleavings of simultaneous triggers (Pulse
eclipse drop, Nexus query-storm sync break, Forge fee-spike/dust
flood, Sovereign solvency halt, Sentinel flag), followed by Pulse
+ Nexus recovery signals:

- Sovereign halt latched in every episode: true
- Treasury stasis-locked in every episode: true
- Forge contained locally every episode: true
- Pulse/Nexus recovered locally: true
- **Latched halts cleared by non-operator recovery:
  0**; stasis locks cleared by
  recovery: 0
- Deadlocks: **0** (every scheduled step completed);
  cross-ministry state corruption: **0**
- Operator reset is the only exit: true

## 3. Resource + memory ceilings

50 malformed-burst / reconnect-churn rounds against the
bounded peer table (capacity 128) and provenance ring:

- Max tracked peers: **128** (bounded:
  true); evictions after provenance logging:
  1284
- Provenance ring bounded: true
  (logged 256, evicted 1028)
- Handles opened 2000 / closed 2000 /
  open at end **0** — leaks: **0**
- Malformed frames shed during churn: 2000

## Success criteria (code-freeze gate)

| criterion | result |
|---|---|
| Parser panics / partial mutations | 0 / 0 of 640 |
| Latched halts cleared by recovery | 0 |
| Deadlocks / state corruption | 0 / 0 |
| Bounded memory + handles | true |
| Deterministic suite green | see tests/run.mjs |
| **Code-freeze gate** | **PASS** |

## Code-freeze checklist (pre-audit)

- [x] Wire parsers fail closed, deterministic errors, no panics
- [x] Latch integrity under concurrent cross-ministry stress
- [x] Bounded buffers / peer eviction / handle stability
- [x] Full deterministic test suite green (tests/run.mjs)
- [x] Site checks green (website/check-site.mjs)
- [ ] Tag frozen pre-audit commit — **operator action, not done here**
- [ ] External audit — gates mainnet; not started by this harness
- [ ] Gateway hosting authorization + target host (DeWayn)
- [ ] Eligibility nulls, Princess appointment, final lion models
      (DeWayn decisions, untouched)

## Honest limits

Object/byte model only: wire format is model JSON frames, not the
node P2P protocol; concurrency is seeded interleaving of ministry
steps, not OS threads or live sockets; memory stability is proven
for the bounded structures (peer table, provenance ring, handle
accounting), not heap profiling of a running node. Real proof
still needs the deployed read-only gateway, live regtest load, and
the outside audit gating mainnet.
