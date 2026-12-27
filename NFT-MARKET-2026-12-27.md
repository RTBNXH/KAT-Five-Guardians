# KAT NFT Market — standalone storefront (2026-12-27)

DeWayn locked the sequence at 09:59 ("NFT market next, then DeFi
vaults") and set the design direction at 10:11: OpenSea / Magic
Eden shape, anti-rug and anti-spam by construction. This is the
dedicated storefront for the KATORDINALS marketplace, built on
the existing, proven market rails — no settlement mechanics were
reinvented.

## What shipped

**`nft-market.html`** — a standalone page (paper-wallet pattern),
linked from the portal Marketplace panel ("NFT Market — full
storefront"). Self-contained single file; sources:
`src/nft-market.page.html` (shell), `src/nft-market-preview.js`,
`src/nft-market-bridge.js`, `src/nft-market-glue.js`, assembled
by `tools/build-nft-market.mjs`, which inlines
`src/markets-ui.js` **verbatim** (the same list/buy/delist
builders and gateway contract the portal runs) and the canonical
character model from `src/katlas-characters.js`.

- **Board**: live listings from gateway `/markets/listings`
  (38 active at ship time — the New Hustle town board), category
  chips (All / Inscriptions / Plots / Citizens / Runes), the
  KATLAS plot-ranking chips + sorts in the Plots view, real
  asset previews (the [Preview] standard — actual content
  rendered; citizen portraits drawn from the canonical voxel
  model; never letter tiles), full listing detail view, and the
  shipped list / buy / delist flows with wallet approval.
- **Collections** (OpenSea/Magic Eden shape): stat strips read
  live from the gateway — *items* and *floor* (lowest asking
  price) from active listings; *volume* and *sales* from **real
  settlements only** (the sold records the gateway returns, 100
  most recent). Collection pages (banner) show the same stats
  plus a **settlement history** — real sales with prices, block
  heights and settlement-tx links. Provenance over promises.
- **Left-rail filters**: category, asking-price range, sort
  (recent / price ↑ / price ↓), and a classified-sats rarity
  filter that lights up when the Rare Sats index answers.
  Plus card search across loaded listings.
- **Anti-rug / anti-spam, visible in the product**:
  - "Atomic settlement — payment and asset move together in
    the same on-chain transaction, or neither moves" — in the
    hero, every collection banner and every detail view.
  - Indexed-assets-only, stated on the page: an asset dropped
    into a wallet unsolicited shows no price and no listing
    here; a price exists only from a real signed offer or a
    real settlement.
  - **KAT-Backed badge**: read from backing data
    (`?backing=` / localStorage `katMarketBacking` /
    `backing.json` beside the page). Backing mechanics ship
    with the DeFi phase; until data exists the badge renders
    nowhere. At ship time: no backing data published, no badge
    shown — verified in the live-page run.
- **Rare Sats shelf**: listings whose asset UTXO carries
  classified sats, fed by the Rare Sats index API (documented
  base `gateway.8ie8ieengine.xyz/rare-sats-api`, overridable via
  `?api=` / localStorage). Against the sibling build's real
  local index (height 3425) exactly **1** of the 38 board
  listings carries a classified sat — an UNCOMMON sat
  (ordinal 612575000000, exotic `round_number`) — and the shelf
  renders exactly that card. On the public gateway the route is
  not proxied yet, so the shelf shows its honest "index
  syncing" state; the one remaining step is the gateway-side
  proxy + CORS for `/rare-sats-api/` from the Rare Sats
  deployment doc.
- **killahaudiotools.hub bundle**: `hub-bundle/` holds the
  identical page bytes plus `PUBLISH.md` — DeWayn's steps to
  pin it and point the .hub record at it via Unstoppable (his
  account, his step). .hub is the Web3 mirror; IPFS content is
  called hosted, never on-chain; 8ie8ieengine.xyz stays the
  main door.

## Portal changes

- Marketplace panel gains the storefront entry
  (`tools/build-website.mjs` markets section) and
  `nft-market.html` joins the docs/ sibling sync list.
- `src/markets-ui.js` gains exactly two things, both inert in
  the portal: cards carry `data-listing-id`, a Details button
  appears only when a page defines `window.__katMarketDetail`,
  and `buyListing` / `cancelListing` / `listings()` are exposed
  on `window.__katMarkets` for the storefront.
- Portal after rebuild: 1,680,303 B (cap 1,696,000 B);
  `website/check-site.mjs` 220 ok / 0 FAIL;
  `tools/markets.test.mjs` green;
  `website/check-nft-market.mjs` all ok.
- One more shared-module fix, found by the storefront's live
  verification: `classifyListing` used to mark an asset
  permanently classified on ANY error, so a transient gateway
  content-fetch flake locked town plots in as plain
  inscriptions (one verification pass saw only 3 of 38 plots).
  Failures now land in a `failed` state with a 45-second
  cooldown and retry when next driven — the portal board gets
  the same self-healing on its next load/refresh. The module
  has no poll of its own, so the storefront glue drives the
  retries: board kinds re-driven every 25 s until settled,
  settlement kinds in batches of 4 (firing all 76 at once
  throttled the gateway) with a 20 s re-drive. (Two glue bugs
  of my own were caught by the same verification: a
  `Promise.all` wrapped around an already-promised drive,
  which silently killed its completion re-render, and stats
  that froze at their last render — both fixed and proven by
  the final run below.)

## Proof (testnet, reconciled to the sat)

Full cycle driven with the page's own inlined builders +
portal web-wallet signer, two branch wallets
(`…/kat-nft-market-2026-12-27/proof-trade.mjs`,
`proof-result.json`):

- Seller flood15 listed plot 49985013's claim inscription at
  0.30 KAT → listing `0733e53dfcb896b42cfcc1b21065d368`,
  visible on the live board (39 active).
- Buyer flood0 (treasury top-up 32,450,000 sat) bought it;
  settlement tx
  `3622ac571a4180dd98dfa86787f313d19290d4d678210e2639552ecd56df59a6`,
  confirmed at height 3435.
- Read-back: seller received exactly 30,000,000 sat; the
  marketplace fee recipient received exactly 450,000 sat
  (1.5%); the asset UTXO sits in the buyer's wallet per the
  indexer; the board returned to 38 active.

Live-page verification (Playwright, built docs/ under the real
origin against the real gateway; `verify-page.mjs` +
`verify-result.json` + screenshots in the same proof folder)
— final run: **VERIFY PASSED**, every check green:
38 listings on first load, town plots classified **38/38**,
plot ranking bar, detail
view, search, collections stats matched against independently
computed gateway ground truth to the sat (KATLAS Plots: items
38, floor 0.22 KAT, **sales 15, volume 6.78 KAT** — the town
wave's 12 settlements, the proof sale, and two earlier sales,
one of them the proof plot's own earlier 0.55 KAT sale;
Citizens: 1 sale, 0.04 KAT), settlement history with plot
labels, price filter (21 cards ≤ 0.35 KAT, all compliant),
price sort ascending, shelf in both states (syncing publicly;
live against the local index with exactly the 1 real
classified-sat card, isolated exactly by the rarity filter),
citizen portrait renderer probe passed, and zero page errors
in the final run.

## Regression fix — 2026-12-27 (later the same day)

The plot-sharing wave's audit caught two failures that traced
to this morning's NFT-market build files (not to the sharing
wave). Both fixed at the root; no test weakened, no lint
exemption added.

1. **`tests/run.mjs` repo-scan lint — 6 `innerHTML` sinks in
   `src/nft-market-glue.js`.** The repo lint
   (`tools/security-scan.mjs`, rule `lint-innerhtml-assign`)
   bans `.innerHTML =` in shipped `src/` code outright, and
   the rest of the codebase builds DOM with
   `createElement`/`textContent`. The glue was the outlier:
   the collections empty state, a collection-card heading and
   stat strip, the whole collection banner (heading, backed
   line, stats, settlement-history rows, clear button), the
   detail title, and the detail spec table were all built as
   HTML strings. All six sites are rewritten as element
   construction — new `appendBadge` / `statSpan` helpers
   replace the `backedBadge` HTML-string builder, every
   dynamic value (collection names, rune names, seller
   addresses, asset ids, prices) now lands in `textContent`,
   and the now-dead `esc()` helper is removed. Rendered
   output is unchanged (same elements, classes and text —
   proven by the live verification below).
   `tools/security-scan.mjs`: **PASS, 326 files, 0 findings**.
2. **`katlas-trading` + `katlas-plot-ranking` threw at
   `src/markets-ui.js:698`** — the storefront hook added
   `c.dataset.listingId = …`, the only `dataset` write in
   shipped code; the suites' DOM stub elements (like several
   other harnesses) expose `setAttribute` but no `dataset`,
   so card rendering threw `TypeError: Cannot set properties
   of undefined`. Fixed the codebase way (same pattern as
   `src/katlas-ui.js`): `c.setAttribute("data-listing-id", …)`
   — in a real browser this is the identical attribute the
   storefront's filter/sort reads back as
   `card.dataset.listingId`, so page behaviour is unchanged.

Proof after the fix:

- `tests/katlas-trading.mjs` 9 passed;
  `tests/katlas-plot-ranking.mjs` 8 passed;
  `tests/run.mjs` **135 passed** (includes the repo-scan
  lint assertion); `tests/markets-ui.mjs` 12 passed;
  `tools/markets.test.mjs` green.
- `website/check-site.mjs` 225 ok / **0 FAIL**;
  `website/check-nft-market.mjs` all ok.
- Live-page verification re-run against the rebuilt page
  (Playwright, built `docs/` under the real origin, real
  gateway): board reads **38 active listings**, 38/38 town
  plots classified, collections stats match ground truth
  (Plots: floor 0.22 KAT, sales 15, volume 6.78 KAT), detail
  view, search, price filter + sort (both read
  `data-listing-id` back through `dataset` — working),
  portrait probe, Rare Sats shelf in both states (public
  "index syncing"; exactly 1 classified-sat card against the
  local index, isolated exactly by the rarity filter).
  One check in that proof script still reads FAIL and it is
  **not** a regression: the script hardcodes the Rare Sats
  index height from ship time (3425); the live local index
  has since advanced with the chain to **3480**, which is
  what the shelf correctly reports. The stale expectation
  lives in the one-off proof script, not in shipped code or
  any test suite, and was left untouched rather than edited
  to pass.
- Sizes: portal `index.html` **1,686,071 B** (cap
  1,696,000 B; +14 B vs the pre-fix build — the one-line
  `setAttribute` change), md5 `bf0626e031979efe403621f30158d6e8`;
  `nft-market.html` 169,436 B, md5
  `38e48d9765f74fe11200dc708905291c` (website/, docs/ and
  hub-bundle/ copies byte-identical).

## Honest limits

- The Rare Sats shelf lights up publicly only when the gateway
  proxies `/rare-sats-api/` (with CORS) per the Rare Sats
  deployment doc — staged, not yet on the anchor.
- Collection volume/sales cover the 100 most recent
  settlements the gateway returns; the page labels the window.
- The KAT-Backed badge is UI + data contract only until the
  DeFi phase publishes backing records.
