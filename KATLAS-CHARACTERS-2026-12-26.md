# KATLAS Voxel Character Generator — 2026-12-26

DeWayn approved the design talk 2026-12-26 10:09–10:11 ET ("Do it"
11:17): KATLAS citizens are **voxel characters** — claim one, and it
stands in the city as your avatar. Design record:
`~/workspace/rtbnxh-chain/katlas/DESIGN-TALK-2026-12-26.md`.

## What shipped (portal, live on 8ie8ieengine.xyz)

**Generator** — KATLAS tab → "Character generator — voxel citizens":
- 8 trait layers: body (6) × skin tone (10) × hair style (12) ×
  hair colour (12) × face (10) × outfit (14) × accessory (12) ×
  aura (10) = **145,152,000 combinations** — the true product of
  the layer tables, computed in the UI and asserted in tests.
- **Generate** = free unlimited local rerolls (skips taken/pending
  combos), with a live WebGL2 instanced 3D preview (same tech as
  the city viewer: drag rotate, scroll zoom, adaptive pixel
  ratio, honest FPS readout). No WebGL2 → the 2D isometric
  portrait of the same model is the preview — never blank.
- Manual mode: pick every trait from the dropdowns.
- A character is fully described by its trait spec; any client
  rebuilds the identical voxel model from the spec alone
  (deterministic builder + FNV-1a model hash, canonical module
  `src/katlas-characters.js`, mirrored in `src/katlas-ui.js` —
  tests cross-check hashes for every layer flip).

**Claim** — "Claim this character" inscribes
`{"p":"katlas","op":"character","traits":{…}}` (192 B for the
proof spec) through FORGE. Fee = **inscription size fee
(0.05 KAT/KB) + network ONLY — no protocol fee** (DeWayn set
none). Wallet prompts labelled 1 of 2 / 2 of 2; the funded-commit
RETRY REVEAL ONLY recovery guard applies.

**Uniqueness** — the local index (same scan/cache pattern as
plots; parse cache bumped to `katlas_parse_v2`) collects claimed
specs: confirmed = **TAKEN** (UI names the claim inscription +
holder, claim button blocked, Generate rerolls skip it), mempool
= **PENDING** (blocks with that named state). First confirmed
claim wins the combination; later confirmed claims are
duplicates (yours as an inscription, not the combination).

**City** — your claimed character renders in the city viewer as
your avatar figure (full voxel model) on your first owned plot,
or at spawn (genesis centre) if you own no plot. Plot panels show
the owner's character portrait.

**Browse** — KATLAS Browse gains a **Characters** tab: the 12
game-wave characters as the first collectible set with their real
inscription numbers (#559–#594), labelled **game-wave set, NOT
generator claims**, then generator-claimed characters (portrait,
trait summary, owner, claim #) and pending claims.

**Wallet** — portal wallet drawer gains a **Characters** tab +
filter chip: cards with the voxel portrait, trait summary, claim
inscription link, honest PENDING / duplicate / transferred
states, **View in KATLAS** (deep link `#katlas/character/<id>`,
public data only) and **Transfer** (inscription detail send
flow). Extension/Android: NOT this pass.

**Safety** — read-only gateway routes only, no new gateway
surface, keys never leave wallet handling.

## Proof (branch wallet inscribe0, real portal code path)

- Spec: female-tall · honey · mohawk · gold · fierce · goldset ·
  headphones · gold-glow — model hash `c7b635a2`, 258 blocks.
- Inscription **#619** —
  `9e26dffbc60b3c08d365ea4bc8b8c73dc972c60f93339adf3f3b8d38f8aa52cfi0`,
  confirmed at height **2897**; commit
  `11a116f883beb0d5da725cda27dbbcdebcc99fec46b9fcf427950bcf0fbfc602`.
- Fees reconciled to the sat: FORGE address received exactly
  **960,000 sat = 192 B × 5,000** (size fee only, protocol fee 0);
  total spend 960,711 sat = 960,000 + 330 postage + 197 commit
  fee + 184 reveal fee; **delta 0**. inscribe0: 12,600,000 →
  11,639,289 sat (no top-up, no sweep — the claim cost is the
  spend).
- Index read-back: spec CLAIMED, owner inscribe0, #619, h2897.
  Second claim attempt blocked as TAKEN, balance unchanged.
  City harness: avatar on plot 50004949, 258 blocks.
- Records: `~/workspace/goals/own-bitcoin-fork/hidden_files/katlas-char-proof-2026-12-26/`
  (`proof-result.json`, `proof-run.log`, `proof-verify.log`);
  the proof envelope is a test fixture at
  `tests/fixtures/katlas-char/proof-envelope.json`.

## Tests

- `tests/katlas-characters.mjs` — combinations product asserted
  (145,152,000 ≥ 1M), spec→model hash round-trip + every-layer
  flip, strict parser rejects (foreign/extra-key/bad-option),
  canonical registry first-wins/duplicate/pending/byOwner, plot
  registry untouched by character inscriptions, UI mirror hash
  agreement, TAKEN/PENDING/available, avatar plot, city avatar
  (fake WebGL2), generator preview FPS + TAKEN button block.
- `tests/wallet-characters.mjs` — built-page surface; shipped
  `kwParseCharacter` extracted from the built page agrees with
  the canonical parser on 14 cases; summary parity; real proof
  envelope fixture parses.
- Full regression green: katlas, katlas-ui, katlas-local-index,
  wallet-plots, ui-navigation, mempool-ui, explorer-gateway,
  web-wallet, markets-ui, forge-fees, check-site.

## Notes

- Build size 1,356,960 B; single-file cap raised 1312 → 1376 KB
  with the dated justification in `tools/build-website.mjs`.
- Portal code must never use a trailing `//` comment in
  `src/katlas-ui.js`: the builder's comment stripper only removes
  full-line `//` comments, and its newline collapse would let a
  trailing one eat the rest of the file (bit this build once;
  caught by check-site's inline-script parse check).
- DeWayn's tap path: **KATLAS → Character generator → Generate →
  Claim this character** (wallet prompts 1 of 2, 2 of 2). Browse
  → Characters shows the game-wave set + claimed citizens.
  Phone proof still owed, as with every portal pass.
