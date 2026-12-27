# KATLAS TRADING — plots & citizens on the Marketplace (2026-12-26)

DeWayn's order (2026-12-26 18:12 ET): *"allow the user to list their
KATLAS character — let them sell it on the market. Same thing for their
plots and lands. Let them buy it. Let people buy, sell, trade."*

Shipped: first-class **List for sale** on every owner surface for
characters and plots, and **Plots** / **Citizens** categories in the
Marketplace — all flowing through the existing market mechanics (signed
off-chain offer, on-chain settlement, **1.5% buyer fee**, delist = remove
offer / revoke by moving the UTXO). No new market mechanics were built:
plots and citizens ARE inscriptions (claim / character envelopes), so
they list, buy and delist through the exact inscription flow.

## Surfaces shipped

- **Portal wallet → Characters cards**: "List for sale" beside Transfer
  (owner, confirmed, canonical characters only) → prefills the
  Marketplace list form with the character inscription; the prefill
  status line carries the avatar warning (below).
- **KATLAS → Citizens (My Citizens cards)**: owners get "List for sale"
  (suppressed when already listed; listed citizens show their price
  line instead). Same prefill flow, avatar warning shown before the
  wallet prompt.
- **KATLAS plot panel**: owners of a claimed plot get "List for sale"
  (suppressed when already listed), plus a persistent buildings line
  when the plot has builds (below). The wallet Plots tab List action
  stays, and its prefill status now carries the buildings warning too.
- **Marketplace categories**: filter chips are now **All / Inscriptions
  / Plots / Citizens / Runes** with live kind-based counts. Plot
  listings render as plot cards (KATLAS thumbnail, "Plot X, Y",
  district, "KATLAS Plot #N · Claim inscription #…"); citizen listings
  render as citizen cards (portrait render, citizen name or "KATLAS
  Citizen", "Character #N · headline traits"). Grouping headers read
  "KATLAS Plots collection" / "KATLAS Citizens collection". **Prices
  are KAT only — no USD anywhere in the market UI** (the $0.01 display
  reference stays on the Explorer evaluation block only).
- **Listing form**: when the entered inscription id classifies as a
  plot or a citizen, the matching sale warning prints before the wallet
  prompt (see Safety).

## Classification design

A listing's kind is decided by parsing the inscription's actual content
from the gateway (`/inscription/<id>` then `/content/<id>`, JSON/text
only, ≤65,000 bytes) with a strict mirror of the canonical KATLAS
parsers in `src/katlas.js` — same envelope rules, same trait tables
(byte-checked against the canonical tables by test). Anything that does
not parse exactly stays a plain inscription listing; kinds are never
guessed. Classification is client-side presentation only: settlement
never depends on it.

## Safety facts (verified in the build model, labelled in the UI)

- **Buildings do NOT travel with a plot.** Builds are separate version
  inscriptions; per `src/katlas.js` a build counts on a plot only while
  its creator is the plot's current claim owner. The listing warning
  says exactly this: the buyer gets the plot claim inscription and bare
  land; the seller's build inscriptions stay in the seller's wallet and
  show on the plot again only if the seller owns the plot again. No
  bundling rule was invented.
- **The avatar follows the character inscription.** The city avatar is
  the owner's first canonical character (`characters.byOwner`). The
  citizen listing warning says: selling your avatar citizen makes it
  the buyer's avatar on settlement; your next citizen becomes yours.

Canonical warning texts live in `src/markets-ui.js`
(`PLOT_SALE_WARNING` / `CITIZEN_SALE_WARNING`), mirrored in
`src/katlas-ui.js`; tests pin the wording.

## Proof — real testnet, branch wallets, reconciled to the sat

Proof dir: `~/workspace/goals/own-bitcoin-fork/hidden_files/katlas-trading-proof-2026-12-26/`
(gateway preflight each phase: chain=test, peers ≥2, indexer lag ≤5 —
h3052–h3069 window, lag 0 throughout.)

### Fresh plot (phase 1, `claim-plot.mjs` → `plot-state.json`)

Guided-claimed a FRESH plot for seller branch inscribe2 through the
real beginner guided flow in the built portal (not a proof plot):
**plot 49994999 (X 4999, Y 4999, Genesis District)**, claim inscription
**#638** `8b38233db3dc9ab309f95f2cd2007ab6bf6b941a2a92080c1305e0c196e140d5i0`,
confirmed h3055. Treasury top-up 120,000,000 sat (tx
`6de40e5f764b21eed3257f78f7d3f80d5536017f3c365e5ca52ab006282b9923`, fee
538). FORGE received exactly 100,215,000 sat (1 KAT claim fee + 215,000
size fee for the 43-byte envelope); total claim spend 100,215,673 sat,
**delta 0**.

### Citizen sale (phase 2a, `citizen-verify.mjs` → `citizen-result.json`)

inscribe0 listed character **#622** (unnamed; male · sand · waves ·
brown · happy · hoodie · cap · neon-green) at 4,000,000 sat; market1
bought it. Listing `e38c00f24f1eb3aa52ffb8ce10f0eee8`, gateway feeSat
60,000 = ceil(1.5% × price) exactly. The shipped portal classifier
called the listing a citizen with #622's exact traits before the buy.
Settlement tx
`10803b498685e20397fbd4c7ebeb2460366b27a14febd28c02693d442857d2ca`,
confirmed h3068:

- seller output **4,000,000** sat exactly; fee-recipient output
  **60,000** sat exactly; network fee 356 sat (= the buy params' fee).
- Buyer balance delta **−4,060,026** sat — matches the tx identity
  −(price + fee + network) + 330 postage (the seller's asset UTXO is a
  sale input, so its postage arrives inside the buyer's asset output)
  **to the sat**. Fee recipient balance delta +60,000 exact.
- Seller balanceSat delta measured +4,000,000 vs the tx identity
  +3,999,670: a +330 presentation difference — the seller's pre-sale
  balanceSat reading excluded the asset UTXO's postage. The tx-level
  reconciliation above is exact and is the governing record.
- Read-back: #622 owner = market1; the shipped character registry
  makes #622 **market1's city avatar** (its only citizen); inscribe0
  keeps #619/#626, so its avatar stays #619. The shipped wallet drawer
  parser (`kwParseCharacter` from the built page) parses #622 from the
  buyer's wallet view; #622 is gone from the seller's view.
- Buyer top-up: 6,000,000 sat from treasury (tx
  `d25dd34ebf8afa0daf8c4b56cdd6ff0a7d9d52ef62754468faefaac837a433e9`,
  fee 308).

### Plot sale (phase 2b, `plot-trade.mjs` → `plot-result.json`)

inscribe2 listed the fresh plot **49994999** (claim #638) at
50,000,000 sat; market2 bought it. Listing
`37652de5dbd8c8a466dbde15a75a7173`, gateway feeSat 750,000 = 1.5%
exactly. The shipped portal classifier called the listing a plot
(49994999) before the buy. Settlement tx
`760226a4be8c916998be85b5b9050826782ab5522b7374b58d8062ab617bc427`,
confirmed h3071, network fee 356 sat:

- seller output **50,000,000** sat exactly; fee-recipient output
  **750,000** sat exactly.
- UTXO set-diff reconciliation, exact to the sat: seller removed the
  330-sat claim UTXO, added 50,000,000 → **+49,999,670** (= price −
  postage). Buyer removed 80,000,000, added 29,249,974 (asset output
  incl. postage + change) → **−50,750,026** (= −(price + fee +
  network) + postage). Fee recipient balance delta **+750,000**
  exact.
- Read-back: the shipped plot registry (`katlasPlotView`) shows plot
  49994999 claimed by market2 with claim inscription #638; the shipped
  drawer parser (`kwParseClaim`) parses it from the buyer's wallet
  view; the plot is gone from the seller's view.
- Buyer top-up: 60,000,000 sat from treasury (tx
  `80c2615132eb4efbf0633add3c84049d43cd019fb33efed658d3fff92965f7d3`,
  fee 424).

## Screenshots

True browser screenshots were blocked in this environment (the VM
Chromium refuses CLI startup under the Hatch WebGL domain policy; no
headless renderer available). Included instead in the proof dir:
rendered-DOM snapshots of both new categories at 390 px phone width,
generated by running the shipped `src/markets-ui.js` against stub
listings with the real market CSS, explicitly labelled as DOM
snapshots, not browser screenshots (`market-plots-snapshot.html`,
`market-citizens-snapshot.html`, regenerated in the proof dir by
`render-snapshots.mjs` after a /tmp wipe ate the first pair — the
generator is kept in the proof dir this time). They render the two
REAL proof listings (plot #638, citizens #622/#626) through the
shipped code: Plots shows 1 card under "KATLAS Plots collection",
Citizens shows 2 under "KATLAS Citizens collection", chips read
All (3) / Inscriptions (0) / Plots (1) / Citizens (2) / Runes (0).
Canvas art serializes empty in DOM snapshots; card text, structure
and prices are exact. A live-site screenshot pass at phone width is
still owed.

## Tests

- `tests/katlas-trading.mjs` (new, 9 tests): classifier battery
  (valid/invalid envelopes, trait-table byte-equality with canonical),
  counts/filter purity, rendered plot/citizen cards (incl. **no `$`
  anywhere in rendered market output**), warning wording, built-page
  surfaces.
- `tests/markets-ui.mjs` updated for the 5-chip filter (12 tests).
- check-site: the trading assertion line passes; suites markets-ui,
  katlas-trading, katlas-ui, katlas-characters, wallet-characters,
  wallet-plots, katlas-local-index, ui-navigation, web-wallet, katlas,
  gateway `tools/markets.test.mjs` (16) all green.
- **Known not-mine check-site failures (2)**: the assertions for
  `katlas_parse_v3` and `katlas_wallet_chars_v2` fail against the
  current build because the claim/presence work bumped the cache keys
  to `katlas_parse_v4` (src/katlas-ui.js) and `katlas_wallet_chars_v3`
  (tools/build-website.mjs) without updating those two check-site
  strings. One-line fix each, owned by that work; left untouched here
  to avoid colliding with its push.

## Push state

The claim/prompt agent's push landed first (commit `071c3c17e913`,
including src/katlas-ui.js, tools/build-website.mjs and
website/check-site.mjs with this work's edits to those files), and the
built pages carrying the trading UI were pushed after it
(`f3e0ecf7390a` website, `65db049ae259` docs). This work's remaining
files (src/markets-ui.js, tests/markets-ui.mjs,
tests/katlas-trading.mjs, this doc) were pushed after that, head
`d9e672b5e4dcd6521a6fe83424dbb1f2f4a5b34f` at push time, and read back
from the remote to confirm (blob SHAs 453a8e2a… markets-ui,
249b0b10… katlas-trading). Final live check: the apex page at
8ie8ieengine.xyz is byte-identical to the in-tree built page
(md5 `00037f258a0b713d8406249fb7049939`) and contains the trading
classifier and surfaces — KATLAS trading is live.
