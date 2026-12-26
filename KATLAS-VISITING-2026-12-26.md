# KATLAS Visiting / Presence — Phase 1 (2026-12-26)

DeWayn's "Go" 2026-12-26 18:20 ET, on the design explained the
same day (DESIGN-TALK-2026-12-26.md addenda 18:12–18:14).
Locked: **visits are FREE** (no door fee — parked); per-plot
access **Open / Invite only / Closed**, set by the plot owner;
**default for plots that never set it: OPEN** ("grow the city
first" — a one-line change in `KATLAS_DEFAULT_ACCESS` if
DeWayn flips it); landless citizens spawn at the Genesis
plaza, plot owners at their first plot; streets and unclaimed
plots are walkable by all; **building rights never leave the
plot owner** (visiting grants presence only); **no chat, no
voice** (moderation decision separate and unmade).

## Architecture

Live presence is **off-chain**. The chain is the deed office;
the gateway is the sidewalk. The gateway relays small
wallet-signed presence messages (join / move / leave
heartbeats) between connected city clients. Every message is
signature-verified against the character inscription's
**current owner** (read live from the gateway's inscription
index — burned / lost-to-fee / unbound characters have no
owner and cannot appear). You can only appear as a citizen
you own. The chain is never written by presence; the gateway
gains **no signing, no keys, no chain writes** — it stays the
read-only render surface plus this signed-message relay. If
the gateway is down, visitors vanish and everything on-chain
is untouched — the portal's presence line says exactly that
("Visiting is unavailable right now — the city still works…"
plus the off-chain note), and never fakes citizens.

### Identity + session keys

`wallet signMessage` is locked by design in KATORDINALS, so
presence follows the established markets pattern: canonical
message texts (v1, `chain:kat-testnet`), msg32 = sha256(utf8
text), BIP340 schnorr, verified gateway-side with the same
`verifySchnorr` + `decodeTkatTaproot` the markets use.

- **Join** is signed by the character owner's wallet key and
  binds an **ephemeral session address** (portal: a throwaway
  in-memory web wallet, never persisted). Body:
  `{characterId, address, sessionAddress, ts, message,
  signatureHex}` over `KATLAS PRESENCE JOIN v1`.
- **Move / leave** heartbeats are signed by the session key
  only (`KATLAS PRESENCE MOVE v1` / `LEAVE v1`, strictly
  increasing `seq` — replays reject). The owner's wallet is
  prompted once at join, never per heartbeat.
- One live session per character; a new join replaces the
  old. Sessions expire after 20 s without a heartbeat;
  gateway restart = everyone rejoins cleanly (all state is
  in-memory; nothing to corrupt, nothing to reconcile).

### Access, invites, kicks (owner statements)

Persisted as **signed owner statements** the gateway
verifies and stores in memory — changeable any time with
one signature, **no fee, nothing on-chain**:

- `KATLAS VISITING ACCESS v1` `{plot, access, ts}` — sets
  Open / Invite only / Closed. A stale (older-ts) statement
  is refused, so an old signature can't resurrect an old
  setting. Because statements live in gateway memory and
  are only valid inside a 10-minute freshness window at
  signing time, a gateway restart returns plots to the
  default (OPEN) until the owner re-applies from the plot
  panel — the panel says this plainly.
- `KATLAS VISITING INVITE v1` `{plot, guest, expiresAt,
  nonce, ts}` — a pass for a specific citizen (inscription
  id), a specific wallet address, or `any` (open link). The
  portal builds a share link
  (`#katlas/visit/<plot>?inv=<base64url pass>`); the pass is
  public data + the owner's signature, verified at the door
  on `/enter`. Guests store passes in their own browser
  (localStorage `katlas_passes_v1`) and present them
  automatically on join.
- `KATLAS VISITING REVOKE v1` `{plot, inviteNonce, ts}` —
  revoked nonces stop working immediately.
- `KATLAS VISITING KICK v1` `{plot, character, ts}` — the
  citizen is out and stays out for 1 hour; **a kick beats an
  invite grant**. The kicked citizen's next heartbeat carries
  the notice ("Owner removed you from Plot X, Y").

### Movement + boundary honesty

- Max speed **3.0 plots/sec** (plus a small fixed slack):
  faster targets are clamped along the segment — no
  teleporting. Heartbeats faster than 350 ms are refused
  (per-session floor) on top of the gateway's IP buckets.
- Crossing into a plot that doesn't admit you **stops at the
  boundary** (binary-search along the segment) and returns a
  named reason: `closed` / `invite` / `kicked`. If the plot
  you are standing in closes (or kicks you) while you are
  inside, your next heartbeat **steps you out to the nearest
  edge** with `evicted: true` — enforcement lag is at most
  one heartbeat (~1.2 s in the portal).
- The city renders a plain sign at the boundary while you
  are blocked: "Plot X, Y · Closed" / "Private — invite
  only" / "Owner removed you".
- Presence list is capped (500 sessions; the city client
  renders at most 16 citizens nearest-first, each with its
  real renderer-v2 model from the on-chain trait spec, name
  shown escaped as everywhere).

### Gateway routes (repo-side; host deploy pending)

`tools/testnet-gateway.mjs`: all `/katlas/presence[/<sub>]`
paths route to the signed relay (the old anonymous P5 stub
is gone — an unsigned POST relays nobody):

- GET `city` → `{available, citizensHere}` · GET `''`/`plot`
  → citizens on a plot (+ the legacy `visitors` shape that
  feeds the 2D plot viewer) · GET `access` → a plot's
  setting + whether it is the default.
- POST `join` / `move` / `leave` / `enter` / `access` /
  `invite` / `revoke` / `kick` — origin-gated like broadcast,
  8 KB body cap; moves ride the read rate bucket, statements
  the markets write bucket. Error → HTTP map: bad signature /
  not-the-owner / invite-not-for-you **403**; unknown
  character / plot / session **404**; revoked / stale /
  bad-seq **409**; too-fast / full **429**.
- Character/plot ownership providers read the gateway's own
  `BlockIndexer` registries live (`katlasCharacterById`,
  `katlasPlotOwner`, `katlasFirstPlotOf`), fail-closed on
  unbound/burned/lost-to-fee. Providers are injectable
  (`deps.presenceProviders`) for tests.

**Deploy state: repo-side only.** The host gateway still
serves the pre-visiting build until the AWS anchor is
updated (awaits DeWayn's AWS login, like the other pending
gateway deploys). Until then the live portal's presence
calls fail and the city shows the honest unavailable line —
never fake citizens.

### Portal client

- City viewer: **Enter as your citizen** (join) / **Leave**
  buttons, a presence status line ("N citizens here now" /
  the unavailable wording), live citizens rendered as
  instanced renderer-v2 models with smooth interpolation
  (exponential smoothing toward heartbeat targets, idle bob,
  stronger bob while moving) and pooled DOM name labels.
  Your own citizen replaces the static avatar while you are
  joined, and walks with the existing controls (the camera
  ground position is the heartbeat source).
- Plot panel (claimed plots): the Visiting line (setting +
  default note + "Visiting is free — no door fee"); owners
  get Open / Invite only / Closed buttons, **Invite anyone —
  copy invite link**, **Invite a citizen…**, and a stored-
  invites list with **Revoke**. Owner statements are kept in
  the browser (`katlas_access_v1`, `katlas_invites_v1`) so
  they can be re-applied after a relay restart.
- Invite links open the portal with a banner: "<owner>…
  invited you to Plot X, Y" + **Enter the city** / Dismiss.
- City room list: citizens standing on **your** plot are
  listed with **Remove from my plot** (owner-signed kick).
- Every press gives named feedback; every signing goes
  through the wallet's plain-words approval ("off-chain
  signed statement… moves NO funds and writes NOTHING to
  the chain"), and the portal cross-checks that the wallet
  signed exactly the words the portal built
  (`PRESENCE_MESSAGE_MISMATCH` otherwise — nothing is sent).

### Wallet signing — web wallet today, extension follow-up

- The built-in **web wallet signs presence today**
  (`signWebPresence` in `src/web-wallet.js`: owner-binding
  checks — join only for your own character, statements
  only for your own plots — and self-verification of every
  signature it produces).
- The **extension wallet cannot sign presence statements
  yet** (its packet barrier carries market packets only).
  The portal feature-detects `provider.signPresenceMessage`;
  without it, joining/setting/inviting/kicking stops with a
  named error saying the built-in web wallet can — nothing
  is faked. **Follow-up:** a `signPresenceMessage` packet in
  katordinals-wallet (mirrors the market-cancel proof
  pattern) + a wallet release.

## Proof (2026-12-26, local gateway + live chain data)

Two citizens in one session against the repo gateway, with
presence providers fed from the **live** chain state fetched
from the deployed gateway minutes before (639 inscriptions;
registries rebuilt with the production parsers):

- Casting: visitor **#626 "Blaze Runner"** and citizen
  **#635 "Bundle Scout"** (both owned by branch wallet
  inscribe0 — the only branch-owned citizens on-chain);
  **plot 49994999 (#638) owned by inscribe2**, a different
  wallet holding no citizen in the session — every owner
  statement was signed by inscribe2.
- Forged join (canonical text, garbage signature) →
  **HTTP 403 BAD_SIGNATURE**, logged.
- Both join; owners spawn at their first plot (49995000),
  not the plaza; city reports "2 citizens here now".
- Both walk onto the Open plot; **each sees the other with
  the correct on-chain name**.
- Owner sets **Closed** → A kept out (reason `closed`), B
  stepped out to the edge (`evicted`), plot reads empty.
- Owner issues an invite for A + sets **Invite only** → B
  (no invite) kept out (reason `invite`); A presents the
  pass at `/enter` and walks in.
- Owner **kicks** A → A out (reason `kicked`, notice
  delivered; kick holds over the still-standing invite).
- Signed leaves; city empty. **Fee charged: 0 sat** —
  presence never touched a broadcast endpoint (the proof
  gateway's RPC stub throws on any call).
- **28/28 checks PASS.** Log + scripts:
  `~/workspace/goals/own-bitcoin-fork/hidden_files/katlas-visiting-proof-2026-12-26/`
  (`discover.mjs`, `proof.mjs`, `proof-log.txt`).
- Phone-width render of the two citizens together on the
  plot, drawn from their **real renderer-v2 block data**
  (298 + 410 blocks): `visiting-two-citizens-390x844.png`
  in the same folder — a generated render, honestly
  labelled; **DeWayn's phone playthrough is still the
  proof that counts** and is owed.

## Tests

- `tests/katlas-presence.mjs` — engine suite: canonical-text
  agreement across gateway / web wallet / portal mirror;
  forged, stranger-signed and wrong-owner joins reject;
  full story (plaza spawn, open visit with mutual named
  visibility, teleport clamp, replay reject, Closed eviction
  + boundary stop, invite register/enter, stranger-signed
  invite reject, kick + notice + kick-beats-grant, revoke,
  signed leave). PASS.
- `tools/katlas-presence-gateway.test.mjs` — HTTP layer:
  forged join 403, missing origin 403, real signed
  join/move over HTTP, owner-signed Close evicting the
  visitor. PASS (gateway suite total 33/33).
- `tests/katlas.mjs` — the old anonymous-P5 presence block
  was replaced with the signed-relay surface assertions
  (anonymous POST relays nobody; forged join refused; no
  fake citizens). PASS.
- Portal: build green (1,530,093 B; the claim-flow agent's
  dated 1504→1568 KB cap raise covers this build),
  check-site **213 ok / 0 fail**; katlas family
  (katlas, katlas-ui, katlas-characters, katlas-local-index,
  katlas-guide, katlas-editor, katlas-trading) all PASS.
- Known pre-existing, untouched: `tests/run.mjs` halts at
  the old lion-detail "preview" assertion;
  `tools/security-scan.mjs` flags one fixture in
  `tests/kat-domains.mjs` (an intentionally invalid
  `https://user:pass@example.com` URL the validator must
  drop — not a credential).

## Files

- `src/katlas-presence.js` (new) — canonical texts + engine.
- `src/web-wallet.js` — `presenceMessageFor` /
  `signWebPresence`.
- `tools/testnet-gateway.mjs` — presence routes + indexer
  providers; P5 stub removed.
- `tools/build-website.mjs` — wallet `signPresence` +
  session-key helpers; city presence DOM/CSS.
- `src/katlas-ui.js` — Visiting client (join/heartbeat/
  rendering/labels/signs, plot-panel Visiting UI, invites,
  kick, deep links, `__katKatlas.presence` hook).
- `tests/katlas-presence.mjs`,
  `tools/katlas-presence-gateway.test.mjs` (new);
  `tests/katlas.mjs` (presence block updated).

Phase 2 (door fees) stays parked under DeWayn's
"free visits for now — grow the city first" (2026-12-26).
Chat remains a separate, unmade decision.
