# KATLAS Citizens Claim — Loud Failures + Bundled FORGE Approvals (2026-12-26)

DeWayn, on his phone, in the live portal (18:02 EST): "I'm done
generating and I'm about to push Claim This Character — nothing
happens." Second workstream (18:07 voice note): FORGE flows
should bundle the two wallet approvals up front like Ordinals /
Runes flows on Bitcoin, and the progress state must STAY on
screen until the block confirms — never vanish mid-flow.

## (a) Wiring audit result

The Citizens wiring is intact in the live build (md5
eeb7d018602c457c11203689644e9daa, verified equal across live
apex, docs/index.html and website/index.html before any edit):

- `#ka-char-claim` exists in the static KATLAS markup inside
  `#ka-char-sec`; `wireCharacters()` binds its click to
  `claimCharacter` and is called from init.
- `showKaView("citizens")` calls `renderCharPanel()` +
  `renderCitizens()`; the extension provider detection is the
  shared `__katWallet` bridge (not view-scoped), so nothing
  about the move to the Citizens sub-tab broke the handler.

Two real defects were found anyway — both are "silent click"
class bugs, exactly what DeWayn hit the shape of:

1. **Every claim-flow message went to a hidden element.** All
   feedback from `claimCharacter`'s early returns, `forgeRun`
   progress/failure lines and `waitForCharacterIndexed` was
   written via `out()` to `#ka-out`, which lives inside
   `#ka-group-map` — the map group that is HIDDEN while the
   Citizens view is showing. Any blocked or failed claim was
   invisible from the generator's own tab.
2. **A disabled button swallowed taps.** The claim button was
   `disabled` whenever the local index was not ready, while
   still labelled "Claim this character". On a cold phone cache
   the index scan (paginated inscriptions + content fetches)
   can take a long while; a disabled button gives no feedback
   at all — the tap simply does nothing.

## (b) Loud-failure changes shipped (portal)

- New `#ka-char-out` feedback element in the Citizens view,
  directly under the Claim button. Every claim-path message
  (blocked, failed, progress, success) now lands there, in
  plain words. Generate / Walk-preview / open-character
  feedback moved to the same sink.
- `claimCharacter` audited end to end: EVERY early return now
  writes a named reason on screen — forge-recovery pending,
  another claim running, no spec generated, index still
  loading (tap triggers a rescan and says so), index failed
  (with the scan error), spec taken / pending (with the
  inscription id), invalid name, confirm cancelled, wallet
  block, forge failure (with the "tap Claim again — RETRY
  REVEAL ONLY, no second charge" note), and unexpected
  exceptions via a try/catch wrapper.
- New `claimWalletBlockReason()` names the exact wallet state:
  extension installed but not connected (names the required
  version, v0.5.5 or newer), built-in wallet locked, or no
  wallet and no extension found. The connect modal still opens
  after the message.
- Button is now disabled ONLY for states that are genuinely
  impossible, and the label carries the reason ("Claim
  working — watch for the wallet prompts…", "Taken — already
  claimed", "Pending — claim in mempool"). Index-not-ready no
  longer disables it; the label says "(index still loading —
  tap to check)" and the tap explains itself.
- Confirm dialogs and forge progress lines now say the two
  approvals happen back-to-back up front and that the progress
  card stays on screen until confirmation (see below).

## (c) Most probable cause of the 18:02 tap

The failed tap most likely predates the v0.5.5 install:
DeWayn reported the dead tap at 18:02 and confirmed at 18:04
that he had installed v0.5.5 and "it works, it's looking
great"; at 18:07 he added "that hard refresh was needed, my
bad." On v0.5.4 the extension's PSBT barrier rejected every
FORGE packet carrying `extraServiceFeeSat` with
PSBT_UNKNOWN_FIELD before any prompt — and even that rejection
message went to the then-hidden `#ka-out`, so from his seat it
was indistinguishable from a dead button. No new code defect
is claimed for the tap itself; the loud-failure fixes above
stand regardless, so any future block names itself on screen.

## Bundled FORGE approvals + persistent progress card

Feasibility (from source): the wallet returns the signed
commit tx + txid + commit outpoint, and the reveal packet is
built purely from the stored commit record — the extension
signer derives the reveal from packet fields only, with no
gateway/on-chain lookup of the commit. So the reveal can be
signed BEFORE the commit broadcasts, for every FORGE
commit→reveal flow (inscribe / etch / claim / domain /
character / plot / build — they all share this engine).

- **Fresh flow:** approve commit → build reveal packet from
  the wallet's commit result → approve reveal immediately
  (back-to-back, "approval 2 of 2") → store the signed reveal
  in the recovery record → broadcast commit → on ≥1
  confirmation the stored reveal broadcasts automatically. No
  second visit to the wallet after a block wait.
- **If the second approval fails** before any broadcast:
  nothing is sent and nothing is charged — the staged commit
  and signed reveal are discarded and the error names itself.
- **Recovery v2:** the recovery record now also stores the
  pre-signed reveal (shape-validated on read; v1 records still
  load). A watcher polls the commit every 20 s; on
  confirmation it finishes the reveal with no prompt. Legacy
  records without a signed reveal keep the old RETRY REVEAL
  ONLY path.
- **Persistent progress card** (`#fg-flow-card`, engine
  rendered, safe-DOM only — the portal's no-innerHTML rule
  holds): fixed bottom card from the first tap to final
  confirmation, plain-words steps ("Approve in your wallet /
  First part sent — waiting for it to confirm / Second part —
  finishing up / Done — confirmed on the testnet"; 3 steps for
  single-tx rune flows), spinner on the active step, gold
  checks on done steps, a detail line per stage, the
  inscription id / txid once known, a Hide button (the card
  reappears on any stage change), and an action button where
  one exists ("Finish the second part" for legacy recovery,
  "Close" when done or failed). If the user navigates away and
  returns, the card restores from the recovery record with a
  "Welcome back — still working…" line and resumes watching.
- Wallet: NO change needed. The v0.5.5 validator/signer
  already accepts the packets in either order; the proofs
  below ran through the real v0.5.5 extension code.

## Proofs (real chain, real extension provider surface)

Harness pattern: the built portal's KATLAS + FORGE blocks in a
vm, `window.cat` backed by the REAL extension
`validatePsbtPacket` + `prepareForgePsbt` + `signForgePsbt`
from the wallet repo, branch wallet inscribe0. Testnet only.

1. **Citizens-tab bundled claim** (`proof-citizens-bundled.mjs`):
   KATLAS → Citizens view (map group hidden, generator
   visible) → Generate → Claim. Event log proves the order:
   sign(commit) #240 → sign(reveal) #241 → first broadcast
   #242 — both approvals before anything was sent. Stage
   sampling every 5 s never went blank and passed through the
   confirmation wait. Result: citizen **"Bundle Scout"**,
   inscription **#635**
   `7d91ffd5c99425f7c7aba4292ac2272c52b6710587b5930280c54dcb8f1213e5i0`,
   payload read back byte-exact (spec + name). Fees: FORGE
   received exactly 1,325,000 sat = 265 B × 5,000 sat/B (size
   fee only, protocol fee 0); total spend 1,325,730 sat =
   size fee + 330 postage + 197 commit fee + 203 reveal fee;
   **reconciliation delta 0** (verified by
   `verify-proof-a.mjs` after the proof script's own
   bookkeeping tripped on the correctly-cleared recovery
   record; the script has been fixed for future runs).
2. **Navigate-away-and-return** (`proof-return-midwait.mjs`):
   session 1 starts a text inscription with a deliberately
   short commit poll and "leaves" at
   COMMIT_UNCONFIRMED_REVEAL_PENDING with the reveal
   pre-signed in the v2 recovery record (reveal verified NOT
   yet broadcast). Session 2 is a fresh page over the same
   storage with a POISONED wallet provider (any signing call
   fails the proof): the restored watcher finished the reveal
   on commit confirmation with **zero wallet calls**, recovery
   record cleared, inscription
   `7cfe81efdd2748088f7dc81641af5d684f741cac23a8db5ad8d765da93544aafi0`
   confirmed at height 3054. Fees: 59 B × 5,000 = 295,000 sat;
   spend 295,677 sat; **delta 0**.
3. **Card unit proof** (`tests/forge-flow-card.mjs`): the card
   exists and is visible at every sampled phase (approval,
   wait with spinner on the waiting step, second part, Done),
   never hidden between steps; the return scenario restores it
   with the "Welcome back" line and finishes with zero wallet
   calls.

Test suites: katlas-characters (new loud-claim block),
katlas-ui, katlas-guide, katlas, wallet-plots,
wallet-characters, markets-ui, explorer-gateway, web-wallet,
mempool-ui, ui-navigation, forge-fees, forge-order-ui,
forge-fresh, forge-recovery-spent, forge-signing (updated to
the bundled contract), forge-flow-card — all PASS.
check-site: 213 ok / 0 FAIL.

## Build / push note

The built portal is 1,493,550 B (builder cap 1,504,000). The
segment diff against the previous live build is larger than
this change alone: the src tree already contained
previously-unbuilt mega-scope follow-up work (KATLAS
browse/list-for-sale wiring, wallet and markets updates) that
had never been built into the live file. This push ships the
src of record; every suite above runs against that src and
passes. Live md5 before: eeb7d018602c457c11203689644e9daa.

## What DeWayn needs installed

Nothing new. The fix is portal-side; the wallet stays at
**v0.5.5** (the version he confirmed working at 18:04). A hard
refresh of 8ie8ieengine.xyz picks up the new portal build.
