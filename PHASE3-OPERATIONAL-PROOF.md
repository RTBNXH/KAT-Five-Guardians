# Phase 3 — Live Network Integration & Operational Proof
Run 2026-12-12 ~15:14-15:20 EST by A.I.M. Regtest only. No mining, no premine
touch, no mainnet, no real funds, no signing/broadcast.

## Stack brought up (existing scripts, read-only use)
- Markets node: `kat-markets/tools/start-node.sh` (bitcoind, datadir
  kat-markets/regtest-node, RPC 127.0.0.1:19463, -listen=0 -dnsseed=0).
  First attempt blocked: libevent wiped by runtime restart
  (`libevent_extra/pthreads-2.1.so.7 not found`); apt cache empty and the
  runtime apt replay held the lock. Replay restored the libs; node then
  started clean. Wallets loaded by the script (seller/buyer/treasury/ord).
- ord: `kat-markets/tools/start-ord.sh` (127.0.0.1:18082, --index-runes,
  no --index-sats). Up first try.
- Explorer bridge: `kat-explorer/src/bridge.js` (GET-only, 127.0.0.1:18791).

## Network identity — verified, not assumed
- Node CLI: `getblockchaininfo` chain=regtest, height 121,
  best 9d2ca0597e242dbd…
- Node CLI genesis: `getblockhash 0` =
  52244effc0295b498697a67ca9fae4d9834f5100933cef4c43a66499a08ccce4
- Bridge `/api/block/0?chain=markets` hash matches exactly.
- Adapter `verifyIdentity()` (new, Phase 3) compares bridge genesis to the
  operator-configured trusted hash: NETWORK_VERIFIED, environment=regtest.
  Mismatch => CONFLICTING; no trusted value => never verified (tested).

## Real data captured (tools/phase3-proof.mjs, reproducible)
- /api/status: height 121, mempool size 11, bytes 100957,
  totalFeeSat 130321, ord reachable height 121, inscriptions 0, runes 1.
  (Rebuilt markets chain: emblem/listings re-inscribe still owed;
  RTBNXH•GENESIS rune 1:0 present, etching block 1.)
- /api/mempool: total 11. /api/inscriptions: total 0.
  /api/runes: total 1. /api/blocks: total 122.
- All responses verificationStatus=NETWORK_VERIFIED, environment=regtest.

## Guardians on real data
All five HEALTHY, verification NETWORK_VERIFIED:
- FORGE healthy; capability UNAVAILABLE, authorization NOT_AUTHORIZED
  (signing workflow not authorized — no fake etch).
- SENTINEL healthy, anomaly NOMINAL (mempool depth 11 within thresholds).
  Bug found+fixed live: bridge mempool shape is `total`, not `size`;
  sentinelAnomaly now reads both (test added).
- PULSE block height 121. NEXUS indexer registry reported.
  SOVEREIGN explorer status reported.
- Reports: all NOMINAL / VERIFIED (network-verified basis), no alerts,
  no pending decisions. King view fusion label renamed
  HEALTH_READY_OWNERSHIP_UNVERIFIED — health alone is not fusion.

## Katordi operational validation
- Visual assembly (progress=1) with UNKNOWN guardians: not FUSED (test).
- All healthy + visual full + no ownership records: LOCKED,
  "missing or unverified guardian" (live proof output).
- All healthy + verified ownership policy satisfied: READY, then FUSED
  at progress 1 (test). Ownership lookup itself remains UNAVAILABLE —
  no verified ownership source exists yet, so verified fusion cannot
  be claimed live today.

## Security / mobile notes
- Bridge localhost-only, GET-only, rate-limited, sandbox CSP on content.
  Production gateway requirements: PHASE3-GATEWAY-RUNBOOK.md.
- Mobile: inscription/portal unchanged this phase; DeWayn phone playthrough
  still the proof, pending.

## Investor demonstration readiness (evidence-backed)
Demonstrable now: five guardians reporting real regtest conditions with
verified network identity, honest FORGE authorization limits, Katordi
locking without ownership proof. Not demonstrable: live ownership,
marketplace API, public gateway, mainnet anything. No return promises.
Next milestone: deployed read-only gateway + ownership source.
