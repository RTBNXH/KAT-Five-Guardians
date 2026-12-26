# KATLAS mega-scope — 2026-12-26

Six workstreams shipped together in the portal (built
`website/index.html` == `docs/index.html`, 1,412,489 B) plus a
KATORDINALS wallet fix packaged as v0.5.5.

## 1. BUG — character claim failed on DeWayn's phone (root cause)

**Root cause, one sentence:** the portal's FORGE inscribe
packets always carry a `forge.extraServiceFeeSat` field (and
fold the locked protocol extra into `serviceFeeSat`), but the
KATORDINALS wallet's packet barrier never learned that field
or those locked extras, so in extension mode the wallet
rejected every FORGE inscribe — including character claims —
with `PSBT_UNKNOWN_FIELD` before any approval prompt.

Evidence: `repro-extension.mjs` (real portal-built packets run
through the real extension `validatePsbtPacket`) — character
claim (extra 0), plot claim (extra 100,000,000), domain site
(extra 800,000,000) all rejected `PSBT_UNKNOWN_FIELD`; with
only the field removed, plot/domain then failed
`PSBT_BAD_FORGE_SERVICE_FEE`. The #619 harness proof passed
because it signed with the built-in web wallet, which tolerates
the field; DeWayn's restored account lives in the extension.

Fix (katordinals-wallet `extension/src/psbt-packet.js`):
`extraServiceFeeSat` allowlisted for inscribe only; the
inscribe fee check is now `serviceFeeSat == payloadBytes*5000
+ extra` with extra in the DeWayn-locked list
`FORGE_INSCRIBE_EXTRA_SERVICE_SATS = [0, 100000000, 800000000]`
(plain inscribe/character 0, KATLAS plot claim 1 KAT, .kat
domain site 8 KAT) and the recipient still pinned; etch/mint
reject the field outright; the value is bound into the
canonical packet the user approves and shown in the popup
summary when > 0. Negatives fail closed (unlisted extra, or
extra declared without raising the total, both
`PSBT_BAD_FORGE_SERVICE_FEE`).

Proof (through the previously-failing extension path, real
`window.cat` provider surface -> real validator -> real
extension signer, branch wallet inscribe0): character
inscription `6b67f92147d9f19027a8f93c0751a00ddb1b749227de12073173055f1e35d604i0`,
**#622**, confirmed height **2929**, spec male · sand · waves ·
brown · happy · hoodie · cap · neon-green. Fees reconciled to
the sat: FORGE received exactly 880,000 sat = 176 B x 5,000
(size fee only, protocol fee 0); total spend 880,707 sat =
880,000 + 330 postage + 197 commit fee + 180 reveal fee,
delta 0. Index read-back claimed with the right owner; the
spec is TAKEN afterwards with the claim button disabled; the
character stands as the city avatar on plot 50,004,949.
Records: `katlas-claim-bug-2026-12-26/` (repro + verify).
Wallet packages: **v0.5.5** (see §7).

## 2. Character names

Optional name at claim time (generator field, placeholder
"KATLAS Citizen", max 24 chars trimmed, control characters
rejected). Stored as an optional `name` key in the character
envelope, sibling of `traits`. The name is a LABEL, never part
of trait-spec identity — uniqueness stays traits-only and
duplicate names are allowed. Parsers (portal local index,
src/katlas.js, the wallet drawer's kwParseCharacter) accept
the key and stay strict otherwise; a blank string normalises
to absent. Every render surface (generator status, Browse,
Citizens, wallet Characters cards, plot-panel owner caption)
renders the name via textContent only — no HTML injection; a
hostile fixture name parses as data and displays as text.
Specs without a name display "KATLAS Citizen" (#619 included;
its spec key and identity are unchanged).

Named-claim proof (`katlas-named-claim-2026-12-26/`): a fresh
generator claim with name "Blaze Runner" and the new gear
layers (circuit-bomber outfit, sentinel-visor headwear,
circuit-kicks footwear, payload 274 B) confirmed as
inscription
`8622ccd863d15dd6ddf348c8e19c108e97a16c8c7d170d0f94f02bf4fbbac28fi0`
#626 at h2947; the on-chain envelope carries
`"name":"Blaze Runner"` and both gear keys; the spend
reconciled to the sat (1,370,732 sat = 274 B x 5,000 size fee
+ 330 postage + commit/reveal fees, delta 0, size fee only —
no protocol fee on character claims); the registry view
shows the citizen under the name "Blaze Runner".

## 3. Clothing expansion + renderer v2 (done together)

Outfits 14 -> **24**: the original 14 keep their ids, each now
carrying a coordinated set (`set.head` / `set.feet`). Ten new
coordinated sets:

- RTBNXH/blockchain: **genesis-hoodie** (Genesis hood + gold
  runners, medallion emblem), **rune-jacket** (rune emblem,
  circuit kicks), **circuit-bomber** (waveform beanie, circuit
  kicks), **forge-crew** (FORGE hammer tee, work boots).
- Urban hip-hop: **camo-set** (camo bucket, high-tops),
  **varsity** (snapback, retro runners).
- Rock'n'roll: **band-tee** (RTBNXH band tee, rock bandana,
  studded boots), **denim-vest** (leather band, leather boots).
- Mysterious: **eclipse-coat** (eclipse cowl, eclipse boots),
  **shadow-robe** (shadow hood, shadow wraps).

Accessories 12 -> **18**: + gold-medallion, vinyl-charm,
glow-wristband, side-bag, black-halo, scroll-case.
New layers: **headwear 15** (auto, none, kat-cap-gold,
genesis-hood, sentinel-visor, waveform-beanie, snapback,
beanie-grey, bucket-camo, fitted-royal, leather-band,
bandana-rock, hood-shadow, eclipse-cowl, void-mask) and
**footwear 14** (auto, barefoot, gold-runners, circuit-kicks,
genesis-boots, hightops, retro-runners, work-boots,
leather-boots, studded-boots, chelsea-boots, shadow-wraps,
eclipse-boots, silent-slippers). All pieces are original
designs in the four flavor lines; reference sheets were style
reference only — no Minecraft/Mojang or any game's assets, no
price/moon/hype graphics.

Layer counts: body 6 x skin 10 x hair 12 x hairColor 12 x
face 10 x outfit 24 x accessory 18 x aura 10 x headwear 15 x
footwear 14 = **78,382,080,000 combinations** (computed product
in code, displayed in the UI).

**REMIXED families addendum (DeWayn 14:04, three more style
sheets — original designs only):** six more coordinated sets,
each also split into individual headwear/footwear pieces:
- TECHWEAR / RACER: Tech Racer Set — Red/Black and
  Black/Blue colourways (moto jackets, cargo joggers);
  pieces: Tech Racer Visor, Racer Beanie, Racer Headset,
  Racer High-Tops.
- NEON CIRCUIT (RTBNXH line): Neon Circuit Set in
  purple/cyan plus a KAT Gold colourway; pieces: Neon
  Circuit Visor, Neon Circuit Runners.
- SHADOW OPS (extends Mysterious): Shadow Ops Pro Set;
  pieces: Shadow Ops Mask, Shadow Ops Boots.
- GOLD HOOD / ADVENTURER: Gold Hood Adventurer Set;
  pieces: Gold Hood (headwear), Gold Runners (footwear,
  shared with the Genesis line).
- CAVALIER (performer line): Cavalier Performer Set;
  pieces: Cavalier Feather Hat, Cavalier Buckle Boots.
- GUARDIAN ARMOR (Five Guardians): Guardian Armor Set;
  pieces: Guardian Helm, Guardian Plate Boots.
Updated counts: outfit 32, headwear 23, footwear 19 ->
**217,479,168,000 combinations**. #619's spec key and gear
resolution are unchanged (asserted in tests); the wallet
character mirror carries the new ids too.

Backward compatibility: absent headwear/footwear keys resolve
to 'auto' = the outfit set's matching pieces, and explicit
'auto' normalises OUT of the canonical spec, so legacy specs
keep byte-identical spec keys (#619 spec key asserted
unchanged in tests). Spec identity = full trait set with
defaults normalised.

**Renderer v2 (deliberate bump, recorded here):** the trait
spec and claim envelope did NOT change; the voxel renderer
was upgraded for every character uniformly — larger head with
face depth (nose/ears relief, brow segments, mouth shapes
with teeth), segmented limbs with seam shading, torso taper,
per-face directional shading, hair volume with a darker
under-layer, outfit pieces proud of the body by a voxel step
(z=3 relief), real headwear/footwear geometry. #619: spec key
identical, model hash c7b635a2 (v1) -> **ecd43ccf** (v2), 344
blocks. Generator preview: idle bob + slow turntable, plus a
Walk preview toggle (limb swing around hip/shoulder pivots).
City avatars get the idle bob (they stand on their plot; the
walk cycle lives in the generator preview — city avatars do
not walk in this build).

## 4. Citizens sub-tab

KATLAS gains a first-class sub-nav inside the tab:
**Map & Plots / Citizens / Browse**. The Citizens view is the
generator's home — header "Generate your Citizen", the full
generator (preview, Generate, pickers, name field, claim) —
with claimed citizens + Browse Characters below/behind a
"My Citizens / All Citizens" switch. Deep links
(#katlas/character/<id>, wallet "View in KATLAS") land on the
Citizens view with the citizen loaded. Tap path:
**KATLAS -> Citizens -> Generate your Citizen**.

## 5. Map legibility

One state->style mapping used by the map, district mosaics
and the legend — colour is never the only signal:
claimed = solid saturated red (#e10618) with a darker edge;
available = bright green (#2ee66b); pending = orange (#ff8c1a)
with diagonal stripes; locked = dark blue-grey (#232c3d) with
a faint hatch; yours = gold. Patterns are pre-rendered tiles
drawn in the same canvas pass (no per-cell DOM). Map span is
capped at 180 so a plot cell stays >= 4 px on the 720 px
canvas at phone zoom. The next ring that has not started
unlocking gets a bright outline plus a map-level label
"Unlocks from block <H>". A persistent legend + live counts
bar sits with the map: "Claimed N · Available N · Pending N ·
Locked N · Next unlock: ring R from block H (~B blocks
away)", computed from the local index and refreshed with it.
An "Available only" toggle (default off) dims claimed /
pending / locked to near-background. District cards carry the
same per-district claimed / available / pending / locked
counts and the same colours in their mosaics.

## 6. Beginner guided plot claim ("Claim a Plot")

Unchanged map flow kept as the expert path; the guided path
is added beside it (button at the top of the KATLAS tab + the
wallet Plots empty state). Step 1: "Pick for me" (nearest
available plot to the genesis district centre, one friendly
card + [Show me another]), "Choose from a list" (nearest ~12
available as cards), or "Pick on the map" (existing flow).
Step 2: one honest price card before any wallet prompt —
claim fee 1 KAT, size fee, network fee, postage, bold TOTAL
labelled estimate; "You'll be asked to approve 2 times…";
named states for no wallet ([Connect wallet]) and low balance
([Get testnet KAT] to the faucet). Step 3: plain progress
("Step 1 of 2 — reserving your plot…" / "Step 2 of 2 —
putting your name on it…"), then "Plot X, Y is yours" +
claim inscription # + [See it in my wallet] [Build on it]
[Enter the city here]; mempool-pending shows "Your claim is
in line — it turns gold when it confirms". No
commit/reveal/UTXO/envelope jargon in the guided path (raw
FORGE stage lines go to the expert log under the map only).
Availability comes only from the local index's validated
available set; a plot taken mid-flow is caught at claim time
and the flow offers the next available plot with a named
message. Funded steps resume through the shipped FORGE
recovery logic — never a double charge. Tap path:
**KATLAS -> Claim a Plot -> Pick for me -> Claim**.
Proof: `katlas-guide-proof-2026-12-26/`. Negative tests all
passed first: no wallet -> [Connect wallet] named state;
unreadable balance -> named state; zero balance -> named
message + [Get testnet KAT] faucet link, no Claim button;
taken-mid-flow (plot 50005000, already claimed) -> named
reroute "Plot 5000, 5000 was just taken — someone claimed it
first" offering the next available plot. Happy path: Pick
for me offered plot 49994999, [Show me another] rerolled to
plot 49995000; the price card matched the FORGE estimate to
the sat (payload 43 B, size fee 215,000 sat, total
100,215,788 sat incl. the 1 KAT claim fee); the claim
completed through the guided path — inscription
`c35d323b8e726c89b364c9a89f5800b3a50a7b8f04edeebb7d28db2a1b913783i0`
#625, confirmed h2943; the FORGE fee output was exactly
100,215,000 sat and the wallet spend reconciled to the sat
(100,215,673 sat, delta 0). Honest note: the harness's own
"Step 2 of 2" progress sighting raced its 200 ms poll (the
guide reached its success phase; the end state above is
independently verified on-chain by proof-verify.mjs), and
the map-flow regression is covered by the static suites
(katlas-guide + katlas-local-index) since the map flow code
was not touched. inscribe0 was restored to 10,758,582 sat
after the proof series.

## 7. Wallet v0.5.5 packages

- Extension zip: `katordinals-wallet-extension-v0.5.5.zip`
  SHA-256 `9e7bd909b8319b5d2876e9e631bfe0fe2ba15996ca986b8b693667b52e42ae4e`
- Android APK: `katordinals-wallet-0.5.5-debug.apk`
  SHA-256 `6967fcd7f9acda53eff400f93d38ce21b3a77e2ad1e3be71ba37573e98cc67b5`
- The APK's bundled psbt-packet.js was verified to contain
  the barrier fix. Wallet suites green: psbt-barrier 10,
  forge-psbt 11, forge-inscription 6, plots-wallet,
  extension-package, network-selector, restore-accounts,
  domains-grid. (The full `npm test` chain also hits a
  pre-existing rc-super-stress assertion about the portal's
  frame-src, which predates this work — the portal's
  frame-src gained `blob:` with the Dec 25 domain-site
  previews; the portal's own check-site suite is green.)

## Tests

Portal check-site: 211 ok / 0 FAIL (cap raised 1376 -> 1440
KB with the dated justification in the builder). Suites green:
katlas-characters (combinations, v2 hash + spec-key
assertions, names incl. hostile fixture, Citizens switching +
deep link, map style/frontier/legend), katlas-ui,
katlas-local-index, katlas-guide, katlas, wallet-plots,
wallet-characters, ui-navigation, mempool-ui,
explorer-gateway, web-wallet, markets-ui, forge-fees.
tests/run.mjs still halts at the pre-existing lion-detail
"preview" assertion (documented 2026-12-26, not part of this
scope).
