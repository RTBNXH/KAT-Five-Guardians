# FORGE rune picker declutter + UniSat Runes table — 2026-12-26

DeWayn's order (03:21 ET photo + 03:25 ET UniSat reference): the
FORGE Mint "Search runes" list rendered as a raw text wall (full
etch txids, inscription ids, logo byte sizes inline) under the
form — cluttered, in the way, unprofessional. Reference layout:
UniSat Runes page (search + All/Mintable/Finished + 1h/6h/24h
segmented controls + clean table; Mint card with progress note,
Rune / Rune Id input, Repeat Mint slider, gold Next).

## What changed

### FORGE → Runes → Mint (compact card, no list)
- The standalone Search-runes card (input + fake filter chips +
  `#live-runes-forge` text wall) is **removed**, along with its
  dead `data-rfilter`/`data-rtime` toast handlers and the dead
  `fg-rune-search` change handler in the base hand script.
- The mint form's own **Rune / Rune Id** input is now the picker:
  typing opens a short dropdown under the input (`.fg-rune-dd`,
  max-height 356px ≈ 6 rows, scrolls inside itself). Rows carry
  **logo thumbnail (actual logo, contain, circle) + gold name +
  runeid only** — no txids, no inscription ids, no byte sizes.
- Selecting a row fills the input with the **exact rune id** — the
  same `input[name="rune"]` field `specFromForm` reads for
  `prepare({kind:"rune-mint"})`, so the mint order path, order
  modal, fee tiers and recovery guard downstream are untouched.
  The **progress note** above the input (UniSat position) shows
  the selected rune: logo, gold name, runeid, mints · supply ·
  terms line, derived progress bar + % and a Clear control.
  Idle text: "Progress shows here once a rune is selected."
- **Browse all runes →** under the input switches to the Runes
  tab (Markets sub-view), carries the typed text (or the selected
  rune's name) into the Runes search, resets status/time filters,
  and focuses the search.
- Repeat Mint slider untouched (existing 1–1000 range + value box;
  the existing flow's repeat behavior is unchanged).

### Runes tab (UniSat table)
- Toolbar: search input (live filter) + **All | Mintable |
  Finished** segmented + **1h | 6h | 24h** segmented (time filter
  by served etch `timestamp`; pressing the active window again
  clears it). Defaults: All / no window, so the tab never opens
  empty on testnet-aged etches.
- Table columns: **Name** (logo circle + gold name + runeid) |
  **Progress** (% + thin gold bar) | **6h Mints** | **Holders** |
  **Transactions** | **Action [Trade] [Mint]**.
  Progress = mints/cap from served terms, else supply/maxSupply,
  else "—" with the bar hidden — never invented. 6h
  Mints/Holders/Transactions render "—" (gateway serves no such
  per-rune fields today; the code reads `mints6h`/`holders`/
  `transactions` if they ever appear). Full etching detail
  (txid, etcher, logo lines) lives only in the rune detail view.
- Pagination: 24/page + **Show more runes** + count line — no
  endless wall. Indexer tiles got the same clean treatment
  (name, # · ID, mints · supply; etch-tx/logo-byte lines removed).
- **Trade** → Marketplace panel with the Runes sub-tab filtered
  to that rune (`window.__katMarkets.showRune(id)`, new export in
  `src/markets-ui.js`; a "Rune <id> ✕ show all" chip clears it,
  filter state persists across `load()`).
- **Mint** → FORGE panel, Runes mode, Mint sub-mode, rune
  preselected in the picker.

### Preserved
FORGE compression, fresh-FORGE reset (picker selection clears
itself when the form reset empties the field — `fgRefresh` runs
on every 15s poll), funded-commit recovery guard, rune detail,
Mint/Send/Trade flows, Satflow banner/stats/feed. Builder size
cap raised 1216→1232 KB with the dated rationale recorded in the
builder (established pattern); check-site cap raised in step.

## Tests
- NEW `tests/forge-rune-picker.mjs` — 8/8: table shape/progress/
  no-clutter, picker idle/dropdown/selection/no-match, filters,
  Trade/Mint routing, Browse carry-over; asserts picker rows
  contain no "etch tx", no 64-hex, no string >70 chars.
- `tests/explorer-gateway.mjs` — 17/17 (rune assertions updated
  to the clean contract; one pre-existing stale assertion fixed:
  inscription detail routes to `#ordinals/detail/…` since the
  2026-12-24 KATORDINALS merge).
- `tests/markets-ui.mjs` — 12/12 (new `showRune` case).
- `tests/run.mjs` — same stale `#inscriptions` openLive
  expectation updated to `#ordinals`; suite still red on a
  PRE-EXISTING lion-detail "preview" field assertion (detail
  block + guardians.json untouched by this change).
- `website/check-site.mjs` — 199 ok / 0 fail (incl. new
  'forge mint rune picker compact no wall' and 'runes tab unisat
  table + filters' checks).
- Also green: forge-fresh, forge-order-ui, forge-compress,
  forge-fees, kat-namespaces, kat-domains, mempool-ui,
  ui-navigation, web-wallet, rune-indexer, btc-testnet,
  coin-select, explorer-p6, faucet-proxy, gateway-trust,
  indexer-redteam, inscription-indexer, katlas, katlas-ui,
  rewire-gateway, tools/testnet-gateway.test, tools/markets.test.
- PRE-EXISTING failures, untouched code paths, not this change:
  tests/forge-signing.mjs + tests/forge-logo-rune-send.mjs
  (funded-commit recovery-guard semantics from the 2026-12-25
  publish-clarity work), tests/runestone.mjs (desktop copy drift
  under rtbnxh-chain), tests/portal-fixes-2026-12-22.mjs
  (pollStatus is variable-delay since the 2026-12-25 stale-tip
  fix), tests/reveal-previews-2026-12-22.mjs (CSP frame-src
  gained 'self' in later work), tools/rc-super-stress.mjs
  (already known-failing on the Dec-26 portal CSP).

## Build
website/index.html == docs/index.html byte-identical,
1,219,004 B, md5 3d3d5e849ede40023cd586127a3a69ee.
