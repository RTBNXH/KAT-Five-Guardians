# Marketplace declutter — 2026-12-26 (LOCAL ONLY, awaiting DeWayn's approval)

## ⚠️ Git state found (read first)

`~/workspace/kat-five-guardians` has **no `.git` directory** in this
environment (`git status` → "not a git repository"; only a `.githooks/`
folder is present). The unpushed namespace/FORGE working tree described
in the task is present on disk (e.g. `KAT-NAMESPACES-2026-12-26.md`,
`src/kat-domains.js` namespaces) and was built on top of — nothing was
reset, checked out, or stashed.

Because there is no git repository here, **no local commit could be
made** (commit hash: N/A). Initialising a fresh repo was deliberately
NOT done — it would have swallowed the whole tree as a fake first
commit and misrepresented the unpushed history. When the real repo is
available, commit these files with e.g.:

    git add src/markets-ui.js tools/build-website.mjs website/check-site.mjs \
            tests/markets-ui.mjs website/index.html docs/index.html \
            MARKET-DECLUTTER-2026-12-26.md
    git commit -m "Marketplace declutter: sticky All/Inscriptions/Runes sub-tabs, card grid, Show More pagination (24/page)"

**NOT pushed. NOT deployed** (no anchor/Pages deploy; the site build
only wrote local files: `website/index.html`, the byte-identical
`docs/` sync and `~/workspace/8ie8ie-portal-lite.html` that
`tools/build-website.mjs` always writes).

## Changes

### `src/markets-ui.js` (embedded verbatim into the portal by the build)
- Sticky sub-tabs: the All / Inscriptions / Runes filter chips are now a
  proper tablist (`role="tablist"`, buttons `role="tab"`,
  `aria-selected` + `aria-pressed`, class `kmkt-tab`) rendered at the
  top of the listings box; CSS makes the bar sticky. Exactly one
  filtered view is visible at a time (as before, now explicit).
- Pagination instead of doom-scroll: `PAGE_SIZE = 24`, `mkShown`
  state. A count line reads "Showing X of Y listing(s) … · page size
  24." A single **Show more listings** button (`#kmkt-more`, only
  rendered when more remain) appends the next page. Switching tabs or
  a fresh `load()` resets to page 1.
- Clean card grid: cards now render inside a `.kmkt-cards` grid
  container per collection group (group headers with floor price kept).
  Card body split into neat separate lines — Price / Marketplace fee
  (1.5% buyer side) / Total before network fee — plus a muted meta
  line (seller, status, expiry, testnet note).
- Untouched: list/buy/cancel flows, buy-time reveal, `[Preview]` /
  `[Content / Raw]` links on cards, rune logo handling (actual media /
  logo, letter coin only when no logo is etched), the signed off-chain
  offer wording (`EXPLAIN` / `BEARER_WARNING`: listing = signed
  off-chain offer, settlement on-chain, delist = move UTXO).
  `__katMarkets` additionally exports `render` and `PAGE_SIZE`.
- No duplicate panels/ids: built page checked — every `kmkt-*` id
  occurs exactly once.

### `tools/build-website.mjs` (markets section CSS only)
- `.kmkt-chips{position:sticky;top:0;z-index:6;background:…}` sticky tab bar.
- `.kmkt-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}`,
  cards flex-column with the action row pinned to the bottom,
  `.kmkt-meta`, `.kmkt-count`, `.kmkt-more` styles.

### Tests (assertions added only for the new design)
- `tests/markets-ui.mjs`: +2 tests with a minimal fake DOM —
  grid + first page of 24 + count + Show More expands to 31 and
  disappears; sub-tabs show one filtered view at a time and reset
  pagination. No existing assertions changed.
- `website/check-site.mjs`: +1 check "kat markets declutter sticky
  tabs grid show-more". No existing checks changed.

## Test results

Baseline (before changes) → after:

- `website/check-site.mjs`: **192 ok / 0 FAIL → 193 ok / 0 FAIL**
- `tests/markets-ui.mjs`: **9 passed → 11 passed**
- `tools/markets.test.mjs`: **16/16 pass → 16/16 pass** (gateway
  markets logic untouched)
- Full `tests/*.mjs` sweep: all suites that passed at baseline still
  pass. Pre-existing failures, verified identical against the saved
  baseline `website/index.html` (not caused by this change):
  `tests/run.mjs` (live rune/inscription tiles clickable),
  `tests/explorer-gateway.mjs`, `tests/forge-logo-rune-send.mjs`,
  `tests/forge-signing.mjs`, `tests/portal-fixes-2026-12-22.mjs`,
  `tests/reveal-previews-2026-12-22.mjs`.
- Build: `node tools/build-website.mjs` → `website/index.html`
  1,076,456 B (under the 1088 KB cap), docs/ synced byte-identical.

## File hashes (md5, in lieu of a commit hash)

- `src/markets-ui.js` 8961a018fe0958a5858b24e273fdc435
- `tools/build-website.mjs` 8dfe7adc404e15c569ee24bd71bae58c
- `website/check-site.mjs` 578d9b3b36bd67e0fc6a3feab334dbc9
- `tests/markets-ui.mjs` 63b0b3afd04a19ba5fc2e9aced85aa81
- `website/index.html` (built) a46f8457481a8f0c4071623842191498

## Status

Ready for DeWayn's approval. Nothing pushed, nothing deployed,
live portal unchanged.
