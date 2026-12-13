# Multi-Chain Asset Inventory — 2026-12-13

Portal **More → Assets → Multi-Chain Inventory (read-only)** opens an
isolated full-view workspace (`#inventory`) that replaces the dashboard
frame entirely: fixed full-screen sheet (z-8700, below detail/boot),
own scroll, dashboard + bottom nav inert behind it, Back/Escape/hash
routing return to the selected tab. No page clutter, no scroll conflict.

## Chains

KAT (KATORDINALS · KAT Runes), Bitcoin (Ordinals · Runes), Litecoin
(LiteScribe), Fractal Bitcoin (Ordinals), Dogecoin (Doginals), Tezos
(Objkt NFTs) — one card each, mobile grid.

## State & security containment

- **Read-only, zero signing:** the sub-view has no signing capability by
  construction (`__katInventory.sign()` → `READ_ONLY_NO_SIGNING`); its
  only actions are Refresh and Back. No keys exist in this view.
- **Worker-thread isolation:** Refresh spawns one Blob Web Worker per
  chain (CSP `worker-src blob:`), each domain-separated: a worker may
  only answer its own chain + request id, read-only, unsigned.
  Cross-chain/spoofed responses are rejected, a hung worker times out
  UNKNOWN, and external-chain latency can never touch the main KAT
  ledger path. Workers are terminated after each query.
- **Honest UNKNOWN:** no RPC endpoint is configured in this build, so
  every balance/asset reads UNKNOWN and a worker claiming a balance
  from an unverified source is rejected (`UNVERIFIED_SOURCE`). Nothing
  is invented; live RPC wiring is a later, separately authorized step.
- Model: `src/multichain-inventory.js`
  (`createInventoryCoordinator`) mirrors the portal worker protocol for
  deterministic unit tests.

## Verification

- `node tests/run.mjs` — **127/127** (new unit test: chain set,
  no-worker UNKNOWN, hung-worker timeout isolation, cross-chain spoof
  rejection, unverified-source rejection, sign refused).
- `node website/check-site.mjs` — **147/147** (new inventory check:
  More-menu placement, six chains, UNKNOWN labels, worker CSP,
  full-view layering).
- UI navigation regression — **164 interaction checks** (inventory
  open/close/hash/refresh/inert-frame paths included; build fails on
  any routing break).
- Build idempotent; `website/index.html`, `docs/index.html`, and the
  lite copy byte-identical (275,101 B, under the 276 KB cap raised
  honestly for this wiring).

Caveat: DOM-stub proof, not a real-phone tap-through — DeWayn's mobile
playthrough remains the visual proof for workspace fit.
