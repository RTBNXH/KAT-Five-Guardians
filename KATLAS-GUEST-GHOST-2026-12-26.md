# KATLAS Guest Ghost (2026-12-26)

DeWayn's decision 2026-12-26 18:53 ET: visitors WITHOUT a
claimed citizen walk as a **Ghost — a friendly voxel spirit**
(his pick over Spark Bot / Monster). Record:
`~/workspace/rtbnxh-chain/katlas/DESIGN-TALK-2026-12-26.md`
(18:53 addendum). Processing of this tree approved by DeWayn
18:56 ET ("Yes — process kat-five-guardians anyway") after the
first attempt was blocked by the execution-risk check; this
run executed that agent's verified blueprint.

## What a ghost is

- **Neutral by construction.** The default guest is not a
  human body at all — no gender surface, nothing to claim.
  Claimed citizens keep whatever body their owner picked in
  the generator; the Ghost is only the no-citizen default.
- **Name label is exactly "Guest".** No name customisation.
- **Model:** a built-in constant in the citizen coordinate
  space (x 0..7, z 0..3) — sheet ghost with a domed head,
  wavy hem, little side arms; soft white `#f4f6ff` with
  shaded sides/back, gold `#f4c542` eyes + cheek/dome trim
  on the front face. 228 blocks; FNV-1a model hash
  `9e7a0bb5`, asserted distinct from a swept set of citizen
  model hashes (every single-layer variation + 300 random
  specs). The city draw gives ghosts a **hover bob** (lifted
  sine, no walk cycle) via the session kind flag.
- **Translucency is palette-level only.** The instanced city
  shader is opaque RGB, so the ghost reads as a pale spirit
  by colour, not by alpha — stated honestly, never faked.

## Identity + rights (the visitor floor)

- **Join is wallet-signed** (`KATLAS PRESENCE GHOST JOIN v1`,
  chain:kat-testnet, sha256 → BIP340) and binds an ephemeral
  session address exactly like a citizen join; heartbeats are
  session-signed, seq-strict, replays reject. One live ghost
  per wallet (a new join replaces the old).
- **No downgrading:** if the wallet owns a citizen, the
  gateway refuses the ghost join with **HAS_CITIZEN** (HTTP
  409) — checked against the live character registry via the
  new fail-closed indexer lookup `katlasCharacterByOwner`
  (unbound / burned / lost-to-fee characters don't count).
  The portal refuses in-UI first, with the reason on screen.
- **Spawn:** Genesis plaza, always (ghosts have no plot).
- **Access:** public ground + **OPEN plots only**. Invite-only
  refuses ghosts (`invite`) — invites name citizens, and a
  ghost session presenting any pass gets INVITE_NOT_FOR_YOU.
  Closed refuses (`closed`). No 'own plot' allowance: a ghost
  is refused at invite/closed plots even if its wallet owns
  them. Building rights: none (true for all visitors).
- **Kick:** owners remove a ghost with the owner-signed
  `KATLAS VISITING GUEST-KICK v1` (keyed by the guest's
  wallet address; 1 h TTL; the notice rides the ghost's next
  heartbeat; the kick holds over re-entry attempts). The
  city room panel lists ghosts on your plot with the same
  **Remove from my plot** button.
- **Counts split everywhere:** `citizensHere` counts citizen
  sessions only; `guestsHere` counts ghosts — join/move/leave
  responses and the gateway city read. Portal status line:
  "N citizens · M guests here now · you are … · signed
  gateway relay — off-chain only."
- Caps, heartbeat floor (350 ms), session TTL (20 s) and the
  3.0 plots/sec speed clamp are unchanged and shared.

## Surfaces

- **Engine** `src/katlas-presence.js`: `joinGhost`,
  `kickGuest`, ghost-aware `decision()` / `citizensInPlot()` /
  near views (`{guest, kind:'ghost', name:'Guest'}`), split
  counters, new `citizenOf` provider.
- **Gateway** `tools/testnet-gateway.mjs` (repo-only): two new
  subs on the existing route — POST `/katlas/presence/ghostjoin`
  and `/katlas/presence/kickguest` (statements bucket);
  HAS_CITIZEN → 409; city GET gains `guestsHere`; default
  providers gain `citizenOf`. No new endpoint family, no
  keys, no signing, no chain writes. **Host deploy still
  awaits DeWayn's AWS login** — until then the live portal
  shows the honest "Visiting is unavailable" line, never
  fake citizens or ghosts.
- **Signer** `src/web-wallet.js`: `presenceMessageFor` gains
  `ghost-join` (signer must equal the address) and
  `kick-guest` (plot-owner binding like kick). The wallet
  bridge summary (`tools/build-website.mjs`) names the guest
  on kick-guest approvals. Extension wallets still cannot
  sign presence (unchanged follow-up).
- **Portal** `src/katlas-ui.js` + city HTML: **Enter as Guest
  Ghost** button beside Leave, plus a hidden **Generate your
  Citizen** button (deep-links to KATLAS → Citizens) revealed
  when a citizen-less wallet tries to enter. `presJoin` with
  no citizen now explains and reveals Generate instead of
  dead-ending. `presGhostJoin` speaks first — "You don't have
  a citizen yet — you'll walk as a Guest Ghost." — then signs.
  Ghosts render from the mirrored built-in model (hash
  cross-checked byte-identical to `src/katlas-characters.js`).

## Tests + proof

- `tests/katlas-presence.mjs` — PASS, incl. new ghost arcs:
  canonical-text three-carrier agreement for both new texts;
  forged ghost join → BAD_SIGNATURE; citizen owner →
  HAS_CITIZEN; plaza spawn + split counts; invite-only
  refusal + pass useless (INVITE_NOT_FOR_YOU); open-plot
  mutual named visibility with a citizen (both directions,
  plot read lists the ghost as Guest); guest kick → out,
  notice delivered, kick holds; signed leave drops the guest
  count; ghost model hash distinct across the citizen sweep.
- `tools/katlas-presence-gateway.test.mjs` — PASS (2/2):
  forged ghost join → HTTP 403 BAD_SIGNATURE; citizen owner
  → 409 HAS_CITIZEN; real ghost join → 200 (plaza, Guest,
  guestsHere 1 / citizensHere 0); ghost enters the open plot;
  plot read lists the ghost; owner guest-kick over HTTP →
  next move puts the ghost out (`kicked`, notice delivered).
- KATLAS family suites PASS: katlas, katlas-ui,
  katlas-characters, katlas-local-index, katlas-guide,
  katlas-editor, katlas-trading, katlas-engines,
  wallet-characters, wallet-plots. Gateway suites PASS:
  testnet-gateway, markets.
- check-site **214 ok / 0 FAIL** (new check: "katlas guest
  ghost join/kick/model/counts"). Build 1,576,474 B under the
  dated 1568→1600 KB cap raise in `tools/build-website.mjs`
  (the local tree was already at 1,567,876 B with the build
  editor + trading + generators work).
- Two stale check-site assertions updated to the sources'
  current cache keys (`katlas_parse_v4`,
  `katlas_wallet_chars_v3` — bumped by the generators work in
  this tree; the checks' intent is unchanged).
- Phone-width render (390×844, generated from the real
  on-chain #626 "Blaze Runner" model + the built-in ghost
  model, honestly labelled — DeWayn's phone proof still
  owed): `~/workspace/goals/own-bitcoin-fork/hidden_files/`
  `katlas-guest-ghost-proof-2026-12-26/citizen-and-ghost-390x844.png`.

## Known pre-existing, untouched

- `tests/run.mjs` still halts at the old lion-detail
  "preview" assertion (documented 2026-12-26).
- Extension `signPresenceMessage` packet remains the wallet
  follow-up (v0.5.6 item) — ghosts join via the built-in web
  wallet today, same as citizens.
