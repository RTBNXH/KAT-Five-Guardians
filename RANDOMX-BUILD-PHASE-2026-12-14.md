# KAT RandomX Build Phase — 2026-12-14

Phase 1 started on DeWayn's word (2026-12-14 evening). Locked
direction (2026-12-13): RandomX standalone/native, no AuxPoW bridge.
**No mainnet, no premine change, chain repo not pushed.** This
report is the verification record for the first step: assessment of
the current PoW code + a working standalone RandomX regtest proof.

## Verdict

GO for the integration build. The PoW swap is contained: block
identity, retarget math, supply, and wallet formats do not change.
The hard parts are (1) seed-context plumbing in header validation,
(2) RandomX verification cost as a DoS surface, and (3) vendoring
RandomX reproducibly for Windows/macOS/Linux/Pi. None block
starting; all must land before a public testnet binary.

## Current state (verified against source)

- Chain source: `rtbnxh-chain/build/core` — Bitcoin Core v29.0 fork
  (upstream `f490f5562d`), KAT diff uncommitted in working tree.
  Binary present (`build/bin/bitcoind` v29.0.0) is the AuxPoW build.
- PoW today: SHA256d of the 80-byte pure header
  (`CPureBlockHeader::GetHash`), or AuxPoW parent hash when the
  auxpow flag is set (`src/validation.cpp` `CheckProofOfWork`,
  ~line 3974). Chain ID `0x4B41`, strict, AuxPoW from height 0 on
  every network (`src/kernel/chainparams.cpp`).
- AuxPoW touches 28 files under `src/` (auxpow.*, primitives/block,
  validation, net_processing, node/miner, rpc/mining +
  rpc/auxpow_miner, chain, blockstorage, versionbits, tests).
- Retarget: DigiShield per-block, 150s spacing, amplitude filter
  1/8, target clamps −25%/+50%, divide-first overflow guard
  (`src/pow.cpp`). Min-difficulty escape on test/regtest only.
- Params: powLimit `00000000ffff…` (main/test), regtest
  `7fffffff…`; magic KAT!/KATt/KAT4/KATr; ports 29333/19333/
  49333/39333; HRPs kat/tkat; genesis shared across networks
  (hash `0000000009997312…`, nBits `0x1d00ffff`, 12.5 KAT).
- RandomX in tree: **zero** hits. Confirms the 2026-12-14 audit.

## Design (what integration will implement)

1. **Identity hash unchanged.** `GetHash()` stays SHA256d of the
   pure header. Txids, merkle root, indexer/ord formats, wallet
   code: untouched.
2. **PoW hash = RandomX(seed_key, 80-byte pure header)**, compared
   little-endian to the nBits target — the exact comparison
   `CheckProofOfWorkImpl` does today. One PoW rule, no fallback.
3. **Seed epochs (Monero-style):** epoch = height / 2048 blocks
   (~3.55 days at 150s); seed key = block hash at
   `epoch_start − 64` (lag so boundary reorgs cannot change the
   seed under a miner). Epoch 0 seed = genesis hash.
4. **AuxPoW removed, not bypassed:** delete auxpow.*,
   rpc/auxpow_miner, chain-ID version bits, `createauxblock`/
   `submitauxblock`; `CBlockHeader` collapses back to the pure
   header. `generatetoaddress` mines RandomX directly.
5. **Nonce space:** 32-bit header nonce is ample at CPU hashrates;
   coinbase extraNonce remains the overflow path, as today.

## Proof harness (built and run tonight)

`rtbnxh-chain/randomx/` — standalone, builds against system
librandomx (apt `librandomx-dev 1.1.10-3`, light mode: 256 MB
cache, no 2 GB dataset; hash identical to full-mem mode).

- `kat_randomx_pow.h` — pure-header serialization, compact target
  decode, target check, DigiShield port, seed schedule.
- `kat_randomx_proof.cpp` + `Makefile` (`make test`).

Result: **12/12 PASS** (~2.8 s on this VM).

- Deterministic vector: seed `"KAT RandomX regtest seed v1 epo…"`
  (32 B), header v1/prev `0x11…`/merkle `0x22…`/time 1795937460/
  bits `0x207fffff`/nonce 0 →
  `154373bc297544d501ac39e39f66075bd0b0e052b4b82c8b072e96147e8a712f`
- Nonce tamper and wrong-seed both change the hash.
- Regtest target mined at nonce 0; same work rejected when claiming
  harder nBits `0x1d00ffff` (no free difficulty).
- DigiShield port reproduces both consensus test vectors exactly
  (`0x1c05a3f4 → 0x1c0875ed`, `0x1c387f6f → 0x1c54bf26` from
  `src/test/pow_tests.cpp`), clamps and pow-limit cap hold.
- Measured here: cache init ~0.9 s, light-mode hash ~32 ms
  (~31 H/s on this throttled VM). Full-mem mining mode is the
  production miner config; do not quote phone/desktop hashrates
  until measured on DeWayn's hardware.

Two harness bugs found and fixed during the run (compact sign-bit
shift, multiply-before-divide overflow) — both are exactly the
classes of bug the consensus vectors exist to catch.

## Integration plan (file by file)

1. `depends/` — vendor RandomX as a pinned depends package
   (upstream release + SHA-256 in `PINS.md`/`SBOM.md`; system
   1.1.10 is for the harness only, too old to ship). Static link.
2. `src/pow.h/.cpp` — `GetPoWHash(header, seed_key)`,
   `CheckProofOfWork` takes seed context; retarget unchanged.
3. `src/validation.cpp/.h` — header check resolves seed height
   from the parent index (ancestor lookup), caches per-epoch VMs
   (light mode), parallel header verification; delete AuxPoW
   branch + chain-ID check.
4. `src/primitives/block.h`, `pureheader.*` — collapse header,
   delete auxpow serialization.
5. `src/node/miner.cpp`, `src/rpc/mining.cpp` — RandomX mining
   loop (full-mem dataset, thread pool), delete auxblock RPCs.
6. `src/kernel/chainparams.cpp` — new testnet genesis (RandomX-
   mined at declared nBits), fresh magic/ports for the shared
   testnet so AuxPoW-era chains can never peer with it; mainnet
   params stay unlaunched (premine lock + D13 + audit still gate).
   Signet: repair-or-remove decision rides along (audit item).
7. Tests — `pow_tests` RandomX vectors (harness vector above is
   the first), `auxpow_tests` deleted, `kat_consensus_tests`
   updated, regtest mine/reorg/restart/wallet-send proof script.
8. Node starter — binary name/config unchanged for users;
   beginner regtest default already refuses mainnet.

## Difficulty / CPU notes

- DigiShield constants carry over; what changes is the hashrate
  scale. Initial testnet nBits must be set from measured CPU
  hashrate so first blocks land near 150 s, then DigiShield
  self-corrects per block (max +50% target/block eases a stall
  in ~minutes, not days — the liveness fix vs 2016-block retarget).
- Mainnet has no min-difficulty escape today; with CPU mining and
  a small network, hashrate collapse is the known stall risk
  (audit HIGH/MEDIUM). Decision for DeWayn before mainnet:
  keep pure DigiShield, or add a bounded min-difficulty rule.
  Not decided here.
- Verification cost: ~32 ms/hash light-mode here vs nanoseconds
  for SHA256d. Headers-first sync and peer header spam become a
  real DoS surface: mitigations are per-epoch VM cache, parallel
  verification, minimum-chain-work/checkpoint policy for testnet,
  and peer misbehavior scoring on invalid-PoW headers. Must be
  in the integration, not after.

## Reproducible build notes

- Pin RandomX version + tarball SHA-256 in `PINS.md`/`SBOM.md`
  alongside Core `f490f5562d`; build via `depends/` for
  win64/linux/macOS/aarch64 (Pi) from one source.
- Publish binary SHA-256s with the release; sign when a release
  key exists. Current gaps (uncommitted KAT diff, no published
  binary hash, manual apt deps) are already recorded in
  `REPRODUCIBLE-BUILD.md` — RandomX vendoring should close the
  Core-dependency gap, not widen it.
- Harness reproducibility: `make test` in `randomx/`; record
  `dpkg -l librandomx-dev` + binary hash with any quoted result.

## Honest blockers

- **No integrated katd yet.** Tonight is assessment + standalone
  proof. Full Core rebuild on this VM is memory-tight (8 GB,
  ~350 MB free during the run); integration build needs a
  deliberate build window or DeWayn's desktop for Windows.
- Seed-context validation plumbing is the main design risk
  (headers without ancestors, reorg across epoch boundary,
  assumevalid/checkpoint interaction) — needs its own tests.
- Phone mining: not claimed. Light-mode verification (256 MB)
  is plausible on modern phones; full-mem mining (2 GB dataset)
  is desktop-class. Later question, per runbook.
- Premine lock, D13, seed/anchor hosting, outside audit:
  unchanged gates. Mainnet NO-GO. Current AuxPoW binary must
  still not be deployed publicly as "the KAT node."

## Next step

Integration branch work in `build/core`: depends-vendored
RandomX + pow/validation/miner swap + AuxPoW deletion, then
regtest proof (mine/reorg/restart/wallet) reproduced
independently before any push.
