# KATLAS Plot Market Ranking — 2026-12-26

DeWayn's plan (DESIGN-TALK 19:21 addendum), approved 19:26 ET:
"Let's do it I love both threads. No failure." One Plots market,
ranked in lanes — number value and built value as sort/filter
modes over the single list, never separate markets.

## What shipped (src/markets-ui.js, embedded in the portal)

**Number lanes — pure arithmetic on the plot number**
(`katlasNumberFacts` / `katlasNumberLabels`, mirrored in the
market module like the trading classifier):

- **Genesis Centre** — coords inside the centre 100×100 genesis
  district (x and y in 4950–5049).
- **Number 1–100 class** — plot number 1–100; **Low hundreds** —
  101–999 (card labels; the 1–100 class also gets a filter chip).
- **Round number** — ends in 00 (…00) or 000 (…000), labelled
  with the actual ending.
- **Patterns** — computed from the decimal digits: all-same-digit
  → "Repeating digits"; otherwise digit-palindrome →
  "Palindrome". Single-digit numbers claim no pattern.

Labels state digit facts only. No rarity, valuation, or price
language exists in any ranking label, chip, or sort name — a
test sweeps the whole ranking vocabulary for valuation words
and for `$`/USD.

**Built lane — on-chain build facts** (`plotFacts`, cached):
read from the gateway's own KATLAS plot view — latest build
version, block count, version count, latest build height —
under the buildings-travel model (the validated build chain
stays on the plot for whoever owns it). A plot whose view
cannot be read shows no badge and no built rank: a build is
never invented. The card badge fetch and the lane share one
cache (`mkPlotFacts`).

**UX (Marketplace → Plots tab only)**

- Plot cards headline the plot **number big** ("Plot
  #50,005,000", `.kmkt-num`), with coords · district · claim
  inscription # on the sub line, number-class labels appended
  when they apply, and the BUILT badge + summary ("Built — v3 ·
  412 blocks · 3 versions · latest build at block 3050 —
  buildings go with the plot").
- Class chips: All plots · Bare land · Built · Genesis Centre ·
  1–100 · Round · Pattern.
- Sort select: Newest · Price low → high · Price high → low ·
  Lowest number · Most built (blocks, then versions, then
  latest build height; unbuilt/unknown last).
- Bare/Built filtering waits for facts honestly: while plot
  views are still loading, the empty state says so instead of
  claiming no listings.

## Coordination / dependencies

- Rides the buildings-travel rule change (sibling agent): this
  build reads build state through the same gateway plot view
  their card badge used, and unified that fetch into the shared
  facts cache. Their updated `PLOT_SALE_WARNING` and trading
  assertions were already in the tree and are untouched.
- Thread 2 (domain categories) is a separate build by another
  agent; this build was made on the shared tree after their
  src changes landed, and the portal rebuild carries both.
- CSS for the ranking bar lives with the rest of the kmkt
  styles in tools/build-website.mjs (`.kmkt-plotbar`,
  `.kmkt-pchips`, `.kmkt-sortwrap`, `.kmkt-sort`, `.kmkt-num`).

## Proof

- `tests/katlas-plot-ranking.mjs` — 8 tests: number-facts
  arithmetic (genesis edges, low classes, round, patterns,
  invalid numbers), vocabulary honesty sweep, and a stub-DOM
  rendered Plots tab with five listings across the classes
  (genesis-centre built, round bare, 1–100, repeating-digits
  built, palindrome) asserting the chips/sort exist, cards
  headline the number with factual labels, and every sort and
  class filter produces the exact expected card order/set.
  (The VM's Chromium is policy-blocked for live screenshots —
  the trading build hit the same wall — so the rendered-DOM
  harness at the shipped code path is the visual proof;
  DeWayn's phone tap-through remains the deciding check.)
- Live read-back: the shipped classifier + facts code ran
  against the live gateway's active listings (3 plain
  inscriptions at check time — the day's proof plot/citizen
  listings have settled, so no live plot listing exists to
  rank right now; counts came back honest, no invention).
- Suites: check-site **214 ok / 0 FAIL**; markets-ui 12/12;
  katlas-trading 9/9; gateway markets 16/16; full KATLAS family
  (katlas, katlas-ui, katlas-local-index, katlas-guide,
  katlas-characters, katlas-editor, katlas-presence,
  katlas-engines 39, wallet-plots, wallet-characters) all PASS.
- Build: 1,586,319 B, under the 1,600,000 B builder cap, no
  cap raise.
