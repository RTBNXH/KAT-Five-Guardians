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

## ADDENDUM — RULE CHANGE 2026-12-26 19:18 ET: buildings travel with the plot

DeWayn's decision (recorded in `rtbnxh-chain/katlas/DESIGN-TALK-2026-12-26.md`):
*"Whatever they build on their plots, transfer it. If they sell it and
somebody buys it, everything goes right along with it."*

**This SUPERSEDES the buildings rule shipped earlier the same day**
(the "Safety facts" section above and the original `PLOT_SALE_WARNING`):
builds no longer stay with their creator. The old text is preserved
above as history; it is not the rule anymore.

### New model

- Builds bind to the **plot**, not the creator. A plot's current build
  is the latest version in its build-version chain, rendered for
  whoever currently owns the plot claim. Sales and plain transfers
  behave identically; nothing extra moves on-chain — the claim UTXO
  moves and the build lineage follows by index rule.
- **Authorship-at-height (the safety core):** a build version counts
  only if its author owned the plot at the height that version was
  inscribed. A build inscribed by a non-owner NEVER attaches — before
  or after this change. Versions by strangers are ignored, not errors.
- **Lineage source:** the gateway indexer now records `ownerHistory`
  (ownership change points `[{height, owner}]`, `owner: null` from a
  burn/loss) on every inscription record from creation, journalled for
  rollback, and serves it on `/inscription(s)`. Both registries
  (canonical `src/katlas.js` and the portal mirror in
  `src/katlas-ui.js`) validate builds against it via
  `katlasOwnerAtHeight`. Records with NO lineage (an index predating
  this change) fall back to the pre-change rule (creator == live
  owner) so builds never silently vanish on a stale index.
- **The buyer keeps building:** the editor loads the plot's existing
  build as the starting state; the new owner publishes the next
  version continuing the chain. The seller's older versions stay in
  history. The editor is owner-gated, so an ex-owner is refused by
  name at open ("EDITOR BLOCKED — the connected wallet does not own
  plot …"), and publish is blocked the same way.
- **Surfaces:** `PLOT_SALE_WARNING` (both copies) now leads with
  "Everything built on this plot goes with it — the buyer gets the
  land and the buildings, and can keep building." The plot panel line,
  the wallet Plots List prefill, and the wallet Plots cards (new
  "Built — vN · X blocks · M versions — travels with the plot" line)
  match. Marketplace plot cards gain a **BUILT — vN badge + build
  summary** ("Built — vN · X blocks · M versions — buildings go with
  the plot") read from the gateway's own KATLAS plot view; if that
  view cannot be read, no badge is shown — a build is never invented.
- Citizens (voxel and engine) are untouched by this change.

### Proof — real testnet, branch wallets, reconciled (2026-12-26 evening)

Proof dir: `goals/own-bitcoin-fork/hidden_files/katlas-buildings-travel-proof-2026-12-26/`
(`travel-proof.mjs`, result `TRAVEL_PROOF_PASS`).

- **Plot 50004999** (4999, 5000, Genesis District), claimed by
  inscribe2 (A) via the guided flow: claim inscription **#642**
  (`0687eed7…i0`), confirmed h3083; FORGE received exactly
  100,215,000 sat (1 KAT claim + 215,000 size/network), delta 0.
- **A builds:** v1 **#643** (`e282ac50…i0`, 4 blocks, FORGE size fee
  exactly 490,000 sat), v2 **#644** (`ee7d5166…i0`, 6 blocks, 590,000
  sat), v3 **#647** (`660d0478…i0`, 7 blocks, 640,000 sat) — every
  on-chain envelope byte-identical to the editor scene that made it.
- **Sale:** A listed at 2,000,000 sat (listing
  `8ffaf06065e9aced94b02f377c49d500`); market2 (B) bought. Settlement
  tx `8985be0c16c0ea6a2ee61ede4c7efb25b706223ad367fca1b610719c0ddd7b9b`,
  confirmed h3099. Fee exactly **30,000 sat (1.5%)** to the fee
  recipient; seller output exactly 2,000,000. UTXO set-diffs exact:
  seller **+1,999,670** (price − 330 postage), buyer **−2,030,026**
  (−(price + fee + 356 network) + 330 postage). Delta 0 everywhere.
- **Buildings under B:** the canonical registry over the live records
  + the observed lineage (claim h3083 by A; settlement h3099 to B)
  shows owner B, current build **v3**, history **[1, 2, 3]** — the
  seller's builds render for the buyer. B's own portal view (local
  index fed the same lineage) shows the same.
- **B keeps building:** B's editor loaded the travelled 7-block v3
  scene as its starting state (asserted cell-for-cell) and published
  v4 **#648** (`18744365…i0`, 8 blocks, FORGE size fee exactly
  690,000 sat), confirmed h3101.
- **A can no longer publish:** A's editor is refused by name —
  "EDITOR BLOCKED — the connected wallet does not own plot 50,004,999
  (index owner: <B>). Nothing editable." — and publish answers "Open
  the editor on one of your plots first. Nothing published." FORGE
  never left IDLE; nothing was signed.
- **Final canonical state:** owner B, current build v4, history
  **[1, 2, 3, 4]**.
- **Regression guards held:** builds #620 (plot 50005000) and #639
  (plot 50004949) — owner == creator — render identically under the
  new rule (canonical view verified over live records); the unit
  suites pin a stranger-authored build attaching to nothing, in both
  the lineage and no-lineage paths.

### Honest limits of this proof

- The **live host gateway does not serve `ownerHistory` yet** (the
  gateway code carries it; the host deploy still waits on DeWayn's
  AWS login — same queue as the /katlas routes and presence). The
  proof harnesses therefore injected the lineage — built only from
  observed on-chain facts (claim record height + creator; settlement
  tx height) — into the gateway responses the portal code consumed,
  exactly as the upgraded indexer will serve it. The registry math
  verified is the shipped code either way. Until the host deploy,
  the live portal's local index falls back to the pre-change rule
  for transferred plots.
- **Defect found during this proof (separate from the rule change):**
  a SECOND FORGE publish in the same page session never broadcasts —
  observed twice (run 1: v2 after v1 in one session produced no
  commit tx at all; run 3: v3 after v2 in one session likewise;
  in both cases the same publish in a fresh session broadcast and
  confirmed normally). First publish in a session is unaffected.
  Flagged for its own fix; not patched inside this change.
- The editor loads the current build into the scene asynchronously
  (`buildDataFor`); the proof driver waits for the "loaded" state
  before placing, as a human's taps naturally do.

### Tests

`tests/katlas.mjs` (owner-at-height units, new-rule transfer block,
no-lineage fallback block, gateway lineage routes),
`tests/inscription-indexer.mjs` (portal-only lineage section:
creation point, transfer point, buildings travel through real
blocks, ex-owner build rejected, rollback truncates lineage),
`tests/katlas-local-index.mjs` (transferred-plot mirror case),
`tests/katlas-trading.mjs` (new warning text, BUILT badge render) —
all green, with check-site **214 ok / 0 FAIL** and the katlas /
markets-ui / katlas-ui / wallet-plots / presence / gateway suites
passing. DeWayn's gate held: nothing shipped on a failure.

### Push state (addendum)

Pushed to RTBNXH/KAT-Five-Guardians `main` in four commits:
`9d10981e` (code/tests/doc), `84511a38` (portal mirror + gateway),
`257cd613` (website), `01b3d4efa` (docs). Live verification: the apex
page at 8ie8ieengine.xyz is byte-identical to the in-tree built page
(md5 `80226d8bdb0ce58d6284f598ed0366fe`) and contains the new warning
text (3×) with zero occurrences of the old "do NOT travel" text.
Note the built page also carries concurrent same-evening work from
the shared tree; the gate above was re-run on the exact tree state
that was pushed (check-site 215 ok / 0 FAIL at push time).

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
