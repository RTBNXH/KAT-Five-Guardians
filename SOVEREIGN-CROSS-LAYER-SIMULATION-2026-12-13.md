# Sovereign Cross-Layer Simulation — 2026-12-13

One composed deterministic scenario across every layer that must fail
closed together. **Local simulation only** — no live daemon, RPC
endpoint, relay, keys, signing, broadcast, or mainnet is touched.
Guardians remain a non-consensus monitoring layer; every halt/stasis
result asserts `consensusTouched: false`.

Re-run: `node tools/sovereign-cross-layer-simulation.mjs` (`--json` for
machine output). Wired into `tests/run.mjs` as a regression test.

## Layers and results (182 cases, 182 contained, 0 accepted, 0 crashes)

| Section | Cases | What is proven |
|---|---|---|
| daemon-rpc-ministries | 121 | Malformed / conflicting / throwing daemon RPC replies fail closed at every ministry boundary (FORGE mempool+fee, SENTINEL tip+header verdicts, PULSE peers+count, NEXUS height+block+telemetry, SOVEREIGN bridge-state proof). Honest simulated replies still answer — no silent substitution either way. Secret-shaped telemetry fields are rejected at any nesting depth. |
| heartbeat-conflict-malformed | 8 | String/negative/float height, short/object tip, and null replies latch the heartbeat LOCKED (never AUTHORIZED); conflicting genesis sources corroborate to CONFLICTING, never verified. |
| nexus-stasis-all-ministries | 13 | Bypass origin, unauthorized state mutation, and broadcast-gate breach each latch Nexus treasury stasis across **all five ministries** (`STASIS_LOCKED`, every ministry `STASIS`); latched stasis blocks even the honest origin; weak resets fail; recovery is authenticated-operator reset only. Unknown finality reports parity UNKNOWN + stasis-locked view. |
| sovereign-bridge-conflict | 23 | Conflicting anchor proofs and unanchored-chain proofs are never acknowledged/parity; nested/method/intent consensus-or-write attempts halt the bridge pipeline (latched, operator reset only); verified telemetry has execution/balance payload fields stripped. |
| bridge-finality-replay | 4 | Cross-domain (mainnet-labelled) receipt replay and unfinalized receipts die at the boundary; finalized honest receipt releases once; identical replay is rejected by nullifier. |
| inventory-7-chains | 7 | Seven inventory chains incl. **Robinhood Chain (EXPLORATION ONLY, not deployed)**; hung Robinhood worker times out UNKNOWN in isolation, cross-chain spoof rejected, unverified balance claim rejected, signing refused by construction. |
| faucet-exhaustion-sybil | 4 | Faucet stress (500-identity Sybil, replay, signer failure, mainnet/malformed flood) passes; a small vault drained across days dispenses simulation-only drips within supply cap and fails closed at exhaustion; mainnet-labelled requests never dispense. |
| zero-live-bleed | 2 | Mechanical ledger: every RPC method invoked anywhere in the run is recorded and must be on the read-only allowlist (`estimatesmartfee, getbestblockhash, getblock, getblockcount, getconnectioncount, getmempoolinfo, getpeerinfo`). No write/sign/broadcast method was reached by any layer. |

## Hardening landed with this sim

`src/daemon-binding.js` ministry IPC now validates every transport
reply at the boundary (read-only method allowlist; malformed or
conflicting replies — e.g. `getblock` answering a different hash than
asked — read `null`/`[]`, never a coerced height/tip/fee, and a
throwing transport cannot crash a ministry). Nexus telemetry ingest
scans for secret-shaped fields recursively (bounded depth/nodes).

## Robinhood Chain inventory card

Portal **More → Assets → Multi-Chain Inventory** now lists 7 chains:
KAT, Bitcoin, Litecoin, Fractal Bitcoin, Dogecoin, Tezos, and
**Robinhood Chain (EXPLORATION ONLY)** — "NFT collections · not
deployed", Balance/Assets/Status UNKNOWN, same isolated read-only
Blob worker, zero signing (`EXPLORATION_ONLY_NO_RPC` on refresh).
Robinhood Chain is exploration only in the ecosystem record and is
never presented as deployed. Model: `src/multichain-inventory.js`
(`explorationOnly: true, deployed: false`).

## UI snapshots

No headless browser exists on this machine (no chromium/firefox/
playwright), so `docs/snapshots/` holds **generated preview images**
(1920px wide), not browser screenshots — each image says so on its
face. Card/collection text is parsed verbatim from the generated
portal by `tools/render-ui-snapshots.py`:

- `docs/snapshots/inventory-7-chains.png` (1920×1580)
- `docs/snapshots/collections.png` (1920×1240)

Copies also in `~/workspace/kat-ui-snapshots-2026-12-13/`. DeWayn's
phone playthrough remains the visual proof for the live portal.

## Verification

- `node tools/sovereign-cross-layer-simulation.mjs` — PASS, 182/182.
- `node tests/run.mjs` — **128/128** (incl. cross-layer sim test).
- `node website/check-site.mjs` — **147/147** (inventory check now
  requires all 7 chains + Robinhood exploration-only label).
- UI navigation regression — **165 interaction checks**.
- `node tools/faucet-stress.mjs` — PASS.
- Portal regenerated via `tools/build-website.mjs`: 275,453 B
  (under the 276 KB cap, no raise needed); `website/index.html`,
  `docs/index.html`, and `../8ie8ie-portal-lite.html` byte-identical.
- **Not pushed** — local only, per instruction.
