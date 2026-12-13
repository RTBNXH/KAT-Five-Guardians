# Decisions — 2026-12-13 (locked by DeWayn)

DeWayn locked the following on 2026-12-13 ("Lock it"), after the read-only
Sovereign Architecture Audit (`SOVEREIGN-ARCHITECTURE-AUDIT-2026-12-13.md`).
These decisions govern the locked sequence executed the same day. They
supersede earlier conflicting records where noted; nothing here authorizes
mainnet, signing, transfers, or spending.

## D-2026-12-13-1 — Dynamic Consensus Reflex = non-consensus visualizer

The Dynamic Consensus Reflex is redesigned as a **non-consensus battle-state
visualizer only**. SENTINEL anomaly telemetry may drive the portal battle
visual and the FusionEngine DEFENSIVE display state. It must never spike
proof-of-work difficulty, freeze block finality, or otherwise modify
consensus, transactions, wallets, or chain state. This preserves the
standing rule: Guardians do not modify consensus. Rationale recorded in the
audit: difficulty spikes during an attack price out honest miners first;
a finality freeze would need a trigger authority and deterministic exit
rules that do not exist.

## D-2026-12-13-2 — RandomX standalone/native; no AuxPoW bridge

Mining direction is **RandomX standalone/native** (CPU/GPU/cell-phone,
ASIC resistance). No non-standard auxiliary/bridge path to SHA-256d
merged mining will be built. This supersedes the earlier merged-mining /
AuxPoW day-one record (2026-11-30) as the going-forward direction; the
regtest proof already produced is untouched and remains what it was.
Consensus implementation itself lives in the chain repo, not this portal
repo, and remains gated by the outside audit before any mainnet.

## D-2026-12-13-3 — Read-only gateway first; signing separate

Gateway work is **read-only first**: polling, STALE demotion, honest
UNKNOWN when no gateway is configured. No hosting purchase or deployment
is authorized by this decision. Signing/write boundaries are designed
separately (`SIGNING-DESIGN-2026-12-13.md`) and no write or transfer logic
is enabled until DeWayn explicitly authorizes it.

## Locked sequence (executed in order)

1. Text cleanup (stale A.I.E. spots, README size drift, naming sweep).
2. Anomaly-to-battle wire (hysteresis/cooldown, manual override precedence,
   thresholds configurable and labeled uncalibrated).
3. Gateway/polling (read-only client, STALE demotion, honest UNKNOWN).
4. Provenance (bridge endpoint spec + adapter history implementation).
5. Audio SVG generator (real self-contained template, 65 KB cap check,
   signing NOT_AUTHORIZED).
6. Signing design doc only — no write code.

## Stop conditions (unchanged)

No mainnet. No signing or transfers. Eligibility nulls in
`data/guardians.json` untouched (owner decisions pending). Honest UNKNOWN
states when no public gateway is present. Outside audit still gates
mainnet. DeWayn's phone playthrough remains the visual proof.

## Status update — gated items closed locally (2026-12-13, later)

Two gated items closed locally; hosting/mainnet/signing still gated:

- Bridge provenance endpoint BUILT (local only, not deployed):
  `src/provenance-bridge.js` read-only handler +
  `tools/bridge/provenance-server.mjs` (127.0.0.1 default, file or ord
  indexer source), parents+mint/transfer history, honest
  404/503/incomplete, rate/size limits, fixture-tested. Deployment
  still needs DeWayn's hosting authorization.
- Threshold calibration DONE (regtest simulation):
  `tools/calibrate-thresholds.mjs` +
  `THRESHOLD-CALIBRATION-2026-12-13.md`. Adopted defaults depthWarn
  250 / depthCritical 1500 / feeWarn 10 / feeCritical 50 sat/B /
  confirm 2 / poll 15s / STALE 45s, labeled regtest-calibrated in
  code and portal. Zero false-fire, avg detection lag 87s vs 347s
  for the old uncalibrated defaults in simulation. Not
  mainnet-calibrated; re-calibrate on real load.
