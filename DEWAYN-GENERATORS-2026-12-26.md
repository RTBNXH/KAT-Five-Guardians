# DeWayn's Character Generators → KATLAS Citizens — 2026-12-26

DeWayn's order (18:22–18:31): he has his own character generator
code (written for Tezos and another chain) and wants it
incorporated with KATLAS — generated characters go through the
SAME flow as current citizens (generate → optional name, default
"KATLAS Citizen" → claim inscription → wallets / city /
tradeable), branded **KATLAS Citizens**. His files are preserved
untouched in `~/workspace/user/files/` and copied as-is into
`dewayn-generators-2026-12-26/` in this repo; the portal works
on copies.

Three engines, all integrated:

| Engine id | His title | His file | Size |
|---|---|---|---|
| `dirty-blocks` | The Dirty Blocks | `The_Dirty_Blocks_-_Copy.html` | 149,764 B |
| `clowns` | Clowns on the Block | `clowns_on_the_block_voxel_clown_studio.html` | 127,814 B |
| `gpk-blox` | GPK Blox | `GPK_Blox_3D___Front-Facing_Studio.html` | 83,620 B |

## Phase 1 — what each engine is (read end to end, never run in the portal during analysis)

All three are the same species: a **seed-deterministic Babylon.js
voxel character studio**. One numeric seed (Mulberry32 PRNG)
plus eight catalog trait picks fully determine the character;
each studio has seed load, per-trait pickers with prev/next,
randomize, rarity scoring, turntable idle animation and JSON /
PNG / GLB export. That determinism is what makes them claimable:
a claim only needs the seed + trait picks (~150–250 bytes).

Per engine:

- **The Dirty Blocks** — zombie/horror blox figures. Traits:
  skin 10 · slime 8 · shirt colour 10 · pants 8 · face 12 ·
  shirt design 12 · head mutation 9 · body horror 6, plus
  flies / fumes particle toggles. Babylon from
  `cdn.babylonjs.com` (floating version), Tailwind Play CDN,
  Google Fonts (Oswald / Inter). State entry points:
  `characterStatePayload` (his minimal export payload) and
  `syncAllStateToSceneAndUI()`.
- **Clowns on the Block** — voxel clown studio. Same catalog
  shape: skin 10 · accent 8 · shirt colour 10 · pants 8 ·
  face 12 · shirt design 12 · head mutation 9 · body prop 6,
  no toggles. Babylon via jsDelivr pinned `babylonjs@7.34.0`,
  Tailwind Play CDN, Google Fonts (Luckiest Guy / Nunito).
  Sync: `computeRarity()` + `refreshAllVisualsAndUI()`.
- **GPK Blox** — garbage-kid style front-facing studio. Skin /
  slime / shirt / pants are **hex colours from fixed palettes**
  (10 / 8 / 10 / 8); face / shirt decal / head mutation / body
  mutation are **string ids** (12 / 12 / 9 / 6); flies / fumes
  toggles. His own code carries the formula
  `TOTAL_COMBINATIONS = product of the 8 catalog dimensions`.
  Sync: `syncAllVisuals()`. Seed clamps to 1..9,999,999.

Combinations: **49,766,400 per engine** (10×8×10×8×12×12×9×6 —
the product of the eight catalog dimensions, his GPK formula;
seed and toggles are part of a spec's identity, not counted in
the catalog product).

Rendering: Babylon.js only — MeshBuilder primitives
(CreateBox / CreateCylinder / CreateSphere / CreateTorus /
CreatePlane), StandardMaterial, canvas DynamicTexture painters
for faces and shirt art. **No external models, textures or
images anywhere.** Audio is self-contained Web Audio synth.

Safety pass (static, all three files): **zero** `fetch` /
`XMLHttpRequest` / `WebSocket` / `sendBeacon` calls. The only
`.src=` assignment in any file is a download anchor in Dirty
Blocks' export. External references are exactly: the Babylon
CDN, the Tailwind Play CDN and Google Fonts — all three now
vendored or removed in the portal copies (below). Nothing in
his code exfiltrates, phones home, or touches keys.

## The inscription question — with real numbers

DeWayn asked about inscribing the generator code itself. The
KATLAS/FORGE single-inscription cap is **65,000 bytes**. Measured
(terser minification of each file's inline script, markup and
CSS excluded):

| Engine | Original | Minified inline JS alone | Fits 65,000 B? |
|---|---|---|---|
| The Dirty Blocks | 149,764 B | 67,897 B | No — JS alone is over |
| Clowns on the Block | 127,814 B | 65,051 B | No — JS alone is over, before any markup |
| GPK Blox | 83,620 B | 40,588 B | JS fits; full page does not |

And every studio needs Babylon.js to render: the official
minified UMD build is **6,176,995 bytes** — roughly 95× the cap
by itself. **A full self-contained inscribed studio is
impossible for all three engines.** Anyone who tells you
otherwise hasn't measured.

What COULD fit, honestly:

- A **distilled 2D card renderer** per engine (trait catalogs +
  Mulberry32 + the standalone SVG builders both Dirty Blocks and
  Clowns already contain): estimated ~20–35 KB inscribed. It
  would render a faithful flat portrait of any claimed spec
  on-chain, forever, with no Babylon. GPK is harder — its
  identity is the 3D rig + canvas painters — but a 2D card
  renderer from its palettes/ids is still plausible.
- **"Generator inscription" as a product** (OPTIONS for DeWayn,
  not built): inscribe each engine's distilled renderer as a
  listable engine inscription; a "mint with this engine" action
  in FORGE gated on holding/paying via that inscription;
  royalties/fees to the inscription's holder UTXO using the
  existing market machinery. All three are design decisions for
  DeWayn — nothing here was built or promised.

## Phase 2 — how the integration works

**Envelope.** A citizen claim gains an optional engine form:

```json
{"p":"katlas","op":"character","engine":"clowns",
 "spec":{"seed":851985,"skin":1,"accent":2,"shirtColor":3,
 "pantsColor":4,"face":5,"shirt":6,"head":7,"body":2},
 "name":"Blaze Runner"}
```

- `engine` + `spec` replace `traits`; the two forms can never
  mix (parser rejects engine+traits, spec-without-engine,
  unknown engines). Canonical spec keys are uniform across
  engines: `seed, skin, accent, shirtColor, pantsColor, face,
  shirt, head, body[, flies, fumes]` — indices for Dirty/Clowns,
  his string ids + palette hexes for GPK.
- Identity / uniqueness = `eng:<engine>:<canonical spec JSON>`.
  First confirmed claim wins, pending is never shown as owned,
  duplicates lose — identical semantics to voxel citizens.
- Names work identically: optional `name`, default
  "KATLAS Citizen", same validation and escaping.
- Claim cost: inscription size fee (0.05 KAT/KB) + network
  **only — no protocol fee**, exactly like voxel citizens.
- Voxel citizens are untouched: #619 and every existing claim
  parse, key and render exactly as before (regression-tested).
  Engine citizens are **never** fake-mapped into voxel traits.

**The studios in the portal.** Citizens tab → style chooser:
**KATLAS Voxel / The Dirty Blocks / Clowns on the Block /
GPK Blox** (his titles). Each studio runs in an iframe with
`sandbox="allow-scripts"` — no `allow-same-origin`, no network:
Babylon.js 7.34.0 and the Tailwind Play runtime are **vendored**
into `engines/vendor/` (Babylon is the official minified UMD
build split into string parts that reconstruct the original
bytes exactly — verified byte-identical; Apache-2.0. Tailwind
Play is MIT). Google Fonts links were removed (system font
fallbacks). His studio code is otherwise byte-identical, plus
one appended bridge script: it posts the current character as a
native spec to the portal whenever it changes, applies a spec
from `#spec=` (viewer mode) or postMessage, and the portal
re-validates every spec before showing or claiming it — the
iframe is never trusted.

**Rendering engine citizens.** Citizens list, Browse →
Characters, and the portal wallet's Characters tab all render
engine citizens honestly: his engine's title, his catalog trait
names, his real palette colours as swatches — never a fake
voxel portrait. **[View in studio]** opens the character in
DeWayn's own engine (full-screen viewer, exact claimed spec).
**[List for sale]** works through the existing Marketplace flow
(1.5% buyer fee, KAT only) with the citizen-sale warning; the
wallet drawer parses engine citizens too (cache v3) with
Transfer / List actions via the claim inscription.

**Known gap, stated plainly:** an engine citizen does **not**
stand in the 3D city as your avatar in this pass, and presence
does not draw it. The city figure is built from the voxel model;
a Babylon-based city figure is a separate build. Your city
avatar remains your first voxel citizen. Engine citizens live
in the Citizens list, Browse, wallets and the Marketplace, and
render in full 3D in their own studios. His standalone SVG
exporters as lightweight card portraits are the named follow-up.

## Verification

- `tests/katlas-engines.mjs` — **39 checks**: canonical
  validators, parser strictness, registry semantics (engine
  citizens keyed, never in byOwner), UI-mirror agreement with
  the canonical module, #619 voxel regression.
- Existing suites re-run green after this change:
  katlas-characters, katlas-local-index, katlas-trading,
  katlas-presence, katlas-editor, katlas-ui, katlas,
  katlas-guide, wallet-characters, wallet-plots, web-wallet,
  markets-ui, forge-fresh, forge-flow-card, kat-domains.
  (`tests/run.mjs` still halts at its pre-existing lion-detail
  assertion — not this scope, unchanged.)
- Portal build: `website/index.html` 1,567,950 B — inside the
  existing 1,568,000 B cap, no raise needed. The studio iframe
  is created dynamically in JS (the page's static markup stays
  iframe-free, per the house rule).
- **Live claim proof — PASS** (real portal code, branch wallet
  inscribe0, live gateway): a Clowns on the Block citizen (seed
  851985, named "Proof Clown") was claimed through the real
  engine path as **inscription #640** at height 3068,
  `c4a0d2c416403feec00e6f8b42f4e69565b4710a584611852b9bcea6e4109d63i0`.
  Fee reconciliation from the claim's own transactions: payload
  180 bytes → FORGE received exactly **900,000 sat** (180 ×
  5,000 sat/B size fee), **protocol fee 0**, network 197 + 181
  sat, postage 330 — expected total 900,708 sat. The portal
  index reads the spec back CLAIMED with the right owner and
  name, and a second claim of the same engine + spec is marked
  TAKEN and stops with nothing signed. Full record:
  `~/workspace/goals/own-bitcoin-fork/hidden_files/katlas-engine-proof-2026-12-26/proof-result.json`
  (the address-level balance delta is not used as evidence —
  the shared branch wallet was concurrently active in other
  KATLAS proof runs; the per-transaction fee reconciliation is
  exact).

## Screenshots — blocked in this environment, honestly

Sample screenshots (3 per engine) could not be captured here:
the Playwright Chromium download died twice at this VM's egress
proxy ("server closed connection"), the system Chromium is
policy-locked ("Hatch WebGL domain policy is required"), and
the sandbox Chromium wrapper is live-browser infrastructure,
not a standalone renderer. The studios were instead verified by
(a) byte-identical vendored Babylon reconstruction, (b) static
audit of every Babylon API his code calls against the vendored
7.34.0 build (the exact version Clowns already pins; Dirty's
floating CDN serves the same major line), and (c) the live
claim proof through the real claim path. DeWayn's own tap
through Citizens → Clowns on the live portal is the visual
proof — his screen outranks any harness.

## Not integrated + why

- **City avatar / presence figure for engine citizens** — out
  of scope for this pass (voxel-model city; see gap above).
- **Inscribed generator / distilled renderer inscriptions /
  paid-mint gating** — product options above; DeWayn's call,
  not built.
- **His studios' GLB/PNG export buttons inside the portal
  iframe** — his code keeps them; downloads from a sandboxed
  opaque-origin iframe may be blocked by some browsers. The
  claim flow does not depend on them.
