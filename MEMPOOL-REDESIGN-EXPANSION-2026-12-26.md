# Mempool expansion + network switcher — 2026-12-26 (LOCAL ONLY)

Expansion of `MEMPOOL-REDESIGN-2026-12-26.md` (DeWayn 02:17 +
02:19): the Mempool panel is now a tabbed area matching every
mempool.space icon-tab, plus a six-network switcher. Same rules:
built on the unpushed tree, no `.git`, nothing reset/stashed,
**NOT pushed, NOT deployed** (local build outputs only).

## Sub-tab bar (one section at a time — no doom scroll)
Icon tabs under the panel header (inline SVG: gauge / rocket /
pickaxe / bolt / chart / layers / info), `role="tablist"`,
exactly one `data-mp-section` visible. The block-cubes row is a
shared header (`#mp-shared-head`) shown on Dashboard, Fee
Priority and Mining. The Five Lions SENTINEL strip stays on the
panel (top), untouched.

1. **Dashboard** — the phase-1 spec, unchanged.
2. **Fee Priority (RBF)** (rocket) — titled honestly: KAT has
   **no accelerator service** (stated in the tab). Cards:
   Fee-boosted (RBF) pending count, Highest fee rate in mempool,
   Total vSize (all live); session stats card (24h = UNKNOWN —
   no source keeps it); Goggles filtered to RBF-signalled +
   5+ sat/vB; Historical Trend = session series (max fee rate +
   RBF count per 15s poll).
3. **Mining** (pickaxe) — Reward Stats over the gateway window
   (gateway serves max 50 blocks/request, so "last 50 blocks" is
   labelled and the 144-block figure is UNKNOWN): Miners Reward
   = 12.375 KAT/block + fees, Avg Block Fees, Avg Tx Fee — KAT
   only, no USD. Difficulty card: current difficulty, trend
   estimate (avg block time vs 150s, labelled ESTIMATE), Next
   Halving block 840,000 + blocks remaining + ETA at 150s.
   Miners donut: recent blocks grouped by coinbase payout
   address — Anchor (pays the testnet premine address on file) /
   Other miners (with distinct-address count) / UNKNOWN.
   Hashrate + Difficulty graph: session series, hashrate =
   difficulty × 2³² ÷ avg block time, labelled ESTIMATE.
4. **Network** (bolt) — titled "Network", with the note "KAT
   runs no Lightning Network — this is the KAT peer network."
   Canvas link graph (anchor node, peers cyan ring, light
   clients green ring) over a dark starfield. NETWORK
   STATISTICS: Peers, Light clients online (**separate** count,
   from `/api/presence`), Best height, Mempool. CONNECTIONS
   STATISTICS: Indexer height lag (labelled as such), Seed
   connections = UNKNOWN (gateway doesn't expose), Gateway
   status LIVE/STALE/UNKNOWN. History graph: peers + light
   clients session series, separate lines.
5. **Graphs** (chart) — chips Mempool | Goggles | Mining |
   Network | More (jump to those views); range chips 2H (LIVE)
   active, 24H / 1W **disabled and labelled** "no gateway
   history". Stacked-area "Mempool by vBytes (sat/vByte)" by fee
   band from session poll history (buckets grouped <2 / 2–5 /
   5+), "Transaction vBytes per second (vB/s)" session estimate
   (vsize growth ÷ 15s, drops not counted), brush/mini-overview
   bar under the area chart. Span labelled honestly (N polls ×
   15s of the 2H window).
6. **Blocks** (layers) — confirmed-blocks ledger (up to 50):
   height, hash, fees, tx count, time, miner/pool; tap → block
   detail (KAT gateway lookup, or the provider explorer when an
   external network is selected).
7. **About** (info) — KAT chain facts card: genesis line
   "29/Nov/2026 — Next Hustle since 1997, one man built his own
   chain, no permission asked.", max supply 20,999,987.541 KAT,
   reward 12.375 KAT, halving 840,000, premine 210,000 KAT
   locked, RandomX standalone, ports RPC 19332 / P2P 19333,
   Phase 2 mainnet NO-GO status, plus the per-network data
   provider labelling (below).

## Network switcher (DeWayn 02:19)
Dropdown top-left by the panel title (icon + name rows, status
tag per row). Selection swaps the data source of **all seven
sub-tabs** and the panel header label; search/drill routes to
the selected backend (KAT gateway lookup, or the provider's
explorer for tx/block on external networks). Choice persists in
its **own** localStorage key `kat-explorer-network` — the
wallet's network choice/storage is never read or written
(test asserts the only key written is ours). KAT-only panels
(FORGE, Markets, Domains, Faucet) are separate code and stay on
KAT Testnet. Selecting a mainnet network shows the note
"Explorer view — wallet signing NOT LIVE" in the switcher.
KAT Mainnet row is visible, disabled, tagged "NOT LIVE —
Phase 2 gate".

**Known scope limit:** the portal's separate Explorer *tab*
(latest blocks/txs lists rendered by the explorer-gateway JS)
still reads the KAT gateway; the switcher governs the
Mempool area and its seven sub-tabs. Flagged for DeWayn rather
than silently half-swapped.

### Per-network API verification (from this build, 2026-12-26)
All four external bases were fetched with an `Origin` header:
`Access-Control-Allow-Origin: *` on every one — **no CORS
blocks**, so no network had to be degraded to "API BLOCKED".

| Network | API base | CORS | Endpoints used (shape verified) | Provider label in About |
|---|---|---|---|---|
| KAT Testnet | gateway.8ie8ieengine.xyz | n/a (own) | `/api/mempool`, `/status`, `/blocks?limit=50`, `/api/presence`, `/block/<h>` | KAT testnet gateway |
| Bitcoin Testnet (testnet4) | mempool.space/testnet4/api | `*` OK | `/mempool`, `/v1/fees/recommended`, `/v1/fees/mempool-blocks`, `/v1/blocks`, `/mempool/recent`, `/v1/difficulty-adjustment` | mempool.space testnet4 API (read-only) |
| Fractal Bitcoin Testnet | mempool-testnet.fractalbitcoin.io/api | `*` OK | same six (mempool currently empty there — honest empty states) | Fractal testnet API (read-only; address lookup refused by their backend = UNKNOWN, per earlier probing) |
| Bitcoin (mainnet) | mempool.space/api | `*` OK | same six; `/v1/blocks` extras give totalFees + pool name; block `difficulty` served | mempool.space API (read-only) |
| Fractal Bitcoin (mainnet) | mempool.fractalbitcoin.io/api | `*` OK | same six (extras may be absent → fees UNKNOWN) | Fractal Bitcoin API (read-only) |
| KAT Mainnet | — | — | none — locked, not selectable | NOT LIVE — Phase 2 gate |

External normalization (`normalizeExternal`, unit-tested):
fee histogram → fee-band buckets; mempool-blocks → projected
cubes; recent txs carry output totals, so **Amount is LIVE on
external networks** (still UNKNOWN on KAT, whose feed lacks
them); difficulty % change is LIVE on external networks (their
difficulty-adjustment endpoint) while current difficulty comes
from the tip block. External peers / light clients / seed
connections are **UNKNOWN** — never filled with KAT numbers;
the Network tab says so on its canvas. BTC subsidy follows the
210,000-block schedule (3.125 BTC at current heights); the
Fractal subsidy schedule is **not asserted** — Fractal mining
rewards show fees only, labelled.

## check-site changes (design-legitimate only)
- Two new checks: "mempool expansion tabs…" and "mempool
  network switcher six networks locked kat mainnet own key".
- External-refs whitelist extended with the three switcher
  provider origins (+ bare-origin exact matches) — these are
  the read-only APIs the switcher is required to call.
- The old "mempool.space only as labelled testnet4 provider"
  check was rewritten as "mempool.space only in labelled
  switcher/wallet provider contexts" (every occurrence must be
  inside a provider URL or a labelled provider phrase), because
  mempool.space is now also the labelled mainnet provider.
- Single-file cap 1104 → 1168 KB (builder + check), dated
  reason recorded in the builder string; portal is 1,141,941 B.

## Tests
- `website/check-site.mjs`: **196 ok / 0 FAIL** (was 194 after
  phase 1; +2 new checks, 2 provider checks updated as above).
- `tests/mempool-ui.mjs`: **16 passed** (11 phase-1 + pure
  normalize/subsidy/halving/miner-group/network-view tests +
  fake-DOM: KAT poll fills Mining/Network/Blocks/Fee tabs;
  sub-tabs show exactly one section and hide the shared cubes
  header off Dashboard/Fee/Mining; switcher menu has 6 rows,
  KAT Mainnet row disabled and `__katSelectNetwork('kat-mainnet')`
  returns false, selecting Bitcoin mainnet writes only
  `kat-explorer-network`, shows the signing note, retitles the
  difficulty card, and routes the next poll to the mempool.space
  mock — peers UNKNOWN, amounts LIVE there).
- Full sweep: all baseline-passing suites still pass;
  pre-existing failures unchanged (same 8 suites as baseline).
  `tools/markets.test.mjs` 16/16, `tools/testnet-gateway.test.mjs`
  32/32 (gateway untouched). Marketplace declutter intact
  (`src/markets-ui.js` md5 unchanged, markets-ui 11 tests).
- Build idempotent (identical md5 across rebuilds);
  `docs/index.html` and the lite copy are byte-identical
  builder outputs, as always.

## Per-tab LIVE vs UNKNOWN (KAT Testnet unless noted)
| Tab | LIVE | UNKNOWN / labelled |
|---|---|---|
| Dashboard | everything in phase-1 table | difficulty % change; recent-tx amounts |
| Fee Priority | RBF count, max fee rate, total vSize, session trend | 24h stats; external: RBF (API doesn't flag it) |
| Mining | reward/fees over last 50, difficulty, trend est., halving countdown, miner donut, session hashrate est. | 144-block window (gateway cap 50) |
| Network | peers, light clients (separate), height, mempool, indexer lag, gateway status, session history | seed connections; external: peers/light/graph (API serves none) |
| Graphs | session stacked area + vB/s estimate + brush | 24H / 1W ranges (disabled, labelled) |
| Blocks | up to 50 confirmed blocks w/ fees + miner | fees where a block/API omits them |
| About | static locked facts + live provider label | — |

## File hashes (md5, in lieu of a commit)
- `src/mempool-ui.js` 580de941e049dff422002ee052d87851
- `tools/build-website.mjs` 59cd8f0e0bfe686fa8ded72b8270f0e2
- `website/check-site.mjs` 7a90d1d44df923052ac16b8c1bc11e17
- `tests/mempool-ui.mjs` 2a7c4baba9603984f1cd6109f8f29817
- `website/index.html` (built) 74f7a88d2d0aab2c115514b64dbfaa63
- `src/markets-ui.js` 8961a018fe0958a5858b24e273fdc435 (unchanged — declutter preserved)

**Status: ready for DeWayn's approval. NOT pushed. NOT deployed.
Live portal unchanged.**
