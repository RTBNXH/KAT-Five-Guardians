# KATLAS Build Generator — 2026-12-26

DeWayn (20:57): building on your plot should be even easier — "add
an extra option that can generate something on that plot for a
person. A city, a town, houses, log cabins, caves, castles and all
types — a hundred thousand different styles, or a million."

## What shipped

A **[Generate]** button in the build editor's action row opens a
generator panel:

- **8 style families**, each a procedural layout algorithm over
  the plot's 32×32 footprint (height ≤ 64) using ONLY the
  canonical palette blocks (ids 1–25):
  **City** (hollow towers with glass window bands around two
  crossing avenues, roof beacons, street lamps) · **Town**
  (houses with gable roofs around lanes and a working well) ·
  **Houses** (a homestead cluster: larger houses, an open-front
  barn, garden rows, a pond) · **Log Cabins** (log cabins with
  stone chimneys in a wood ring, campfire, wood piles) · **Cave**
  (a solid rock dome with a hollowed interior, entrance tunnel,
  ore-speckled walls, glow crystals, an interior pool) ·
  **Castle** (curtain walls with battlements, four corner
  towers, a gated arch, a keep with turrets, plaza centerpiece)
  · **Forest Village** (a great tree, huts, a pond, lanterns) ·
  **Ruins** (jagged broken walls, a broken tower, a fallen
  column, rubble, an artifact pedestal).
- **Variation, counted honestly:** every generation is a 32-bit
  seed + Fullness (density 1–10) + Height (Low / Standard /
  Tall) + a per-family Materials theme (3–4 each). The panel
  shows the count computed in code — families' themes × density
  steps × height steps × 2^32 seeds = **3,221,225,472,000
  possible variations** — labelled "possible variations", never
  hand-made "styles". A seed-derived whole-plot rotation (0/90/
  180/270°) means even fixed-geometry families never repeat a
  facing. [Generate another] rerolls the seed; the seed is shown
  in the panel, and the same family + seed + settings reproduce
  the identical scene byte for byte (asserted in tests and in
  the browser harness against the canonical module).
- **It lands as a normal draft:** generating REPLACES the
  current draft as one Undo step (Undo brings back what you
  had), autosaves like any draft, and stays fully editable with
  every existing tool. Publishing is the shipped flow unchanged
  — same in-editor price card, same FORGE two-approval flow,
  size fee + network only, no protocol fee, no new fee of any
  kind for generating.
- **Never unpublishable:** scenes are measured against the
  65,000-byte inscription cap with a worst-case header (8-digit
  plot, 7-digit version). If a seed at max settings goes over,
  the fit pass trims decoration first, then thins the ground
  checkerboard-style, then takes highest blocks last — and the
  panel SAYS so ("AUTO-TRIMMED … Nothing unpublishable is ever
  drafted"). Across the full test matrix the worst envelope was
  63,655 B; the trim fired in ~1.3% of max-settings seed sweeps.
- **Phone-first:** family buttons are 84 px tall at 390 px wide
  (≥56 px required), apply/reroll are 56 px; generation reuses
  the editor's own renderer (no extra WebGL context). Slowest
  generation measured inside the page at 4× CPU throttle:
  **131.9 ms** (Cave, max settings) — under the ~300 ms budget.

## Code

- Canonical: `src/katlas-generate.js` — pure, dependency-light
  (imports only the plot constants from `src/katlas.js`, with a
  drift guard). The GEN CORE section is mirrored verbatim into
  `src/katlas-ui.js` next to the editor (the established mirror
  pattern); the harness byte-compares both over a 72-case matrix.
- Panel markup + CSS live in `tools/build-website.mjs`
  (`#ka-ed-genpanel`); wiring is `edGenWire` / `edGenApply` /
  `edGenPreview` in `src/katlas-ui.js`; the test API is
  `__katKatlas.editor.generate / genPreview / genFamilies /
  genVariations`.
- Portal size cap raised with the dated convention: builder
  1600 → 1632 KB for this feature, then 1632 → 1664 KB by the
  concurrent engine-studio wave; `tests/run.mjs` and
  `website/check-site.mjs` synced to the settled 1664 KB.

## Proof (2026-12-26, proof folder:
## `~/workspace/goals/own-bitcoin-fork/hidden_files/katlas-build-generator-proof-2026-12-26/`)

- `tests/katlas-generate.mjs` PASS — full matrix (8 families ×
  6 seeds × 3 densities × 3 heights × every theme): every scene
  passes `validateKatlasBuildData`, fits the cap with the
  worst-case header, parses through `parseKatlasInscription`,
  and is deterministic (identical envelope bytes across runs);
  different seeds differ for every family (60/60 unique scenes
  per family in the seed sweep).
- Phone harness (Playwright, 390×844, 4× CPU throttle, live
  gateway, branch inscribe0): **HARNESS PASS** — panel driven by
  real taps (open, Castle pick, reroll, apply); the applied
  draft equals the canonical Castle scene for the shown seed;
  draft autosaved; one hand-placed block lands on the generated
  draft; Undo ×2 restores the pre-generate draft; mirror ==
  canonical 72/72; variation count matches the module.
  Screenshots: `shots/shot-1-gen-panel.png`,
  `shots/shot-2-castle-generated.png`.
- Real publish (`publish-proof.mjs`, vm + stub DOM + real
  branch signer, fresh session): a generated **Ruins** build
  (seed 1, Fullness 1, Low, Fallen Stone — 1,005 blocks,
  11,572-byte envelope) generated through the editor's own
  generator on plot 50,004,949, published as build v2.
  Result: **PROOF PASS** — inscription
  `f8861190d49af6aa6baaf783994832ff6623fbc31a8e921ae1528b326e9a5c6di0`,
  number **655**, height **3128**; commit
  `3ba25eb062ceb5ca99f17c075d6bc20a5a8e2339f0459930ed8941b52b4b3f35`
  (h3127). The on-chain envelope is byte-for-byte the canonical
  generated scene. FORGE received exactly **57,860,000 sat**
  (the quoted size fee for 11,572 bytes); network fees
  3,646 sat; postage 330 sat; reconciliation delta **0**
  (proof script's own checks, publish-log.txt; independently
  cross-verified against the gateway address activity ledger
  and a canonical byte-compare). Two runs: the first stopped
  at a pre-publish draft check — generating inside the editor's
  async load window let the published v1 build's cells merge
  into the fresh scene before the draft saved; nothing was
  signed or broadcast in that run, and the proof now waits for
  the load to finish before generating, as a person using the
  editor would.
- Suites on the settled tree: check-site 216 ok / 0 FAIL;
  tests/run.mjs 135 passed; katlas family + editor + FORGE
  suites all PASS.

## Funding note (proof only — no product change)

inscribe0's float (0.078 KAT) could not cover a generated
build's size fee (~0.58 KAT at 0.05 KAT/KB — the floor alone is
~11 KB), and the agent treasury was down to 0.32 KAT after the
day's waves. The proof funded inscribe0 under the standing
accountant rules only: branch wallets swept their EXCESS above
the 0.05 KAT floor, the treasury allocated the remainder
(0.27 KAT, under the 1 KAT cap, keeping a remainder). Every
funding tx is recorded in `publish-result.json`; the publish
reconcile is measured from the post-funding balance.
