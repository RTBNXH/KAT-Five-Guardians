# KAT RandomX katd Integration — 2026-12-14

Step 1 executed on DeWayn's word: RandomX integrated directly into
the daemon (`rtbnxh-chain/build/core`, Bitcoin Core v29.0 fork).
Consensus validation and block hashing now run RandomX natively —
not only in the standalone harness. **No premine lock, no D13, no
mainnet, chain repo not pushed, no local commit** (the whole KAT
diff vs upstream is uncommitted in the working tree; committing
only this step is not separable without first committing the
pre-existing KAT fork diff — that is a repo decision, not done
here).

## What changed

- **New `src/randomx_pow.h/.cpp`** (in `bitcoin_common`, linked
  against system librandomx 1.1.10 for now): `GetRandomXPoWHash`
  = RandomX(seed_key, 80-byte pure header), light mode (256 MB
  cache, hash identical to full-memory). Per-thread VM re-seeded
  only on epoch change; RAII cache/VM ownership, teardown in
  dependency order; allocation failure returns nullopt and every
  caller fails closed — no fallback hash.
- **Seed epochs (Monero-style):** epoch = height/2048, seed =
  ancestor hash at epoch_start−64, epoch 0 seed = genesis hash.
  `RandomXSeedForHeight` resolves from the parent index; unknown
  ancestor = fail closed.
- **`src/validation.cpp`:** header PoW check is seed-aware;
  AuxPoW-flagged version or attached auxpow data rejected
  (`bad-auxpow`) at every height — exactly one PoW rule.
  `AcceptBlockHeader` looks up the parent before checking PoW so
  the seed resolves (orphan headers also no longer burn a RandomX
  hash). Genesis exempt from PoW by hash (nBits predates RandomX;
  identity pinned by `hashGenesisBlock`). `HasValidProofOfWork`
  resolves seeds from the known parent or from inside a
  presync-from-genesis batch. Contextual check rejects auxpow but
  does not re-verify PoW (unmined templates go through it).
- **Miner/RPC:** templates are plain version 4 (no auxpow flag, no
  chain-ID field — `ComputeBlockVersion` returns 4), no dummy
  auxpow attached. `generatetoaddress` mines the header directly
  under the tip-resolved seed. `createauxblock`/`submitauxblock`
  now throw "AuxPoW disabled: KAT is RandomX standalone".
- **Block storage:** index load re-verifies RandomX PoW for
  heights 1..2047 from stored header fields (genesis exempt;
  ≥2048 defers to reindex because the seed ancestor may not be
  loaded yet — entries were fully validated on acceptance).
  Disk block read resolves the seed from the block index.
- **Identity unchanged:** block hash/txids/merkle stay SHA256d.
  DigiShield retarget math untouched.
- **Tests updated:** test mining helpers mine RandomX directly;
  `kat_consensus_tests` now asserts auxpow rejection, RandomX
  pass, PoW hash ≠ identity hash, seed schedule
  (2047→0, 2048→1984, 4096→4032); versionbits expectation = 4.

## Verification (this VM, 2026-12-14 night)

- `bitcoind` + `bitcoin-cli` + `test_bitcoin` compile clean
  (Release, `-j2`; memory tight — ~0.5 GB free at start).
- **Regtest proof, fresh datadir:** wallet created,
  `generatetoaddress 5` mined 5 RandomX blocks in ~4.2 s
  (version 4 headers), height 5. Restart: height persisted (5),
  mined 2 more (7), `invalidateblock` height-3 → height 2,
  mined 6 → height 8, `reconsiderblock` → height 8. Reorg path
  works under RandomX.
- **Unit suites:** pow, kat_consensus, validation,
  blockencodings, miner, headers_sync_chainwork, versionbits —
  **46 test cases, 86,117 assertions, all passed.**
- `auxpow_tests` fails as designed (it asserts the old merge-mining
  rules); suite deletion is pending cleanup, not a regression.

## Audit notes (memory safety / consensus edge / difficulty)

- Memory: no raw owning RandomX pointers; per-thread 256 MB cache
  bounds memory by verifying-thread count. Header-spam DoS is
  real: each header costs ~32 ms light-mode here. Mitigations in
  place: orphan headers rejected before hashing, presync
  anti-DoS work threshold unchanged. Still needed before public
  testnet: parallel header verification with a bounded VM pool
  and/or min-work policy — do not expose P2P publicly without it.
- Consensus edge: seed-boundary reorgs cannot change the seed
  under a miner (64-block lag); wrong-seed hash differs (tested);
  auxpow data can no longer smuggle a second PoW rule; genesis
  exemption is by exact hash only.
- Difficulty: DigiShield constants unchanged; initial testnet
  nBits must be set from measured CPU hashrate (regtest target is
  trivial). Full-memory mining mode (2 GB dataset) not yet wired
  for the miner — light mode only, slower but correct.

## Honest blockers / not done

1. **depends/ vendoring:** links system librandomx 1.1.10 —
   too old to ship. Pin a current RandomX release in depends/
   with SHA-256 for reproducible Windows/macOS/Linux/Pi builds.
2. **AuxPoW code deletion:** auxpow.* and rpc/auxpow_miner still
   compile (unreachable for consensus/RPC) — delete with
   auxpow_tests + functional auxpow tests.
3. **Full unit suite** (681 cases) not run end-to-end tonight;
   the 7 consensus-adjacent suites above passed. Functional
   tests not run.
4. **Header-verification DoS hardening** (above) before public P2P.
5. New shared-testnet genesis/magic/ports, seed/anchor nodes,
   premine lock + D13, outside audit — unchanged gates. Mainnet
   NO-GO. This binary is regtest/testnet-dev only.
