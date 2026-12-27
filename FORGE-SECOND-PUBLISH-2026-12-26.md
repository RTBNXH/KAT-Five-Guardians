# FORGE second publish in one session never broadcasts — FIXED (2026-12-26)

Defect flagged by the buildings-travel proof (agent c4d512a8):
in a single page session, the FIRST FORGE publish worked; a
SECOND publish in the same session silently never broadcast —
reproduced twice (v2-after-v1, v3-after-v2 produced no commit
tx; the same publish in a fresh session confirmed normally).
Nothing was charged in the failed attempts, but the user got
no success and no named failure — the silent-failure class
DeWayn has banned.

## Root cause

The FORGE core (`tools/build-website.mjs`, the FORGE SIGNING
JS block) never retired a completed order in memory:

- When a reveal confirms, `broadcastRevealAndFinalize()` calls
  `clearRecovery()` — which only deletes the localStorage
  recovery record and stops the bundled watcher. The in-memory
  `pending` order kept its `commit` (and `signedReveal`).
  `commitResolutionDone()` (the reveal chain-check path) had
  the same omission.
- `recoveryInfo()` returns the in-memory order whenever
  `pending.commit` is set:
  `var p = (pending && pending.commit) ? pending : restoreRecovery()`.
  So `window.__katForge.recovery()` stayed truthy for the
  ENTIRE page session after the first successful publish.
- Every publish entry point gates on that: KATLAS
  `publishBuild()` / `claimSelected()` / guided claim /
  "Build on my plot" (`if (forgeRecovery()) { retryRevealOnly(...); return; }`),
  and the domain publish flow (`updateSite()` /
  `publishWebsite()` start with `if (pendingRecovery()) return retryReveal()`).
  The diverted `signAndBroadcast()` ran the RESUME branch
  against the finished order: old commit confirmed → spent by
  its matching reveal → `commitResolutionDone()` re-displayed
  the OLD order's INSCRIBED_CONFIRMED. The new publish was
  never prepared, never signed, never broadcast — and the
  only thing on screen was the previous order's "Done".
- Even bypassing the UI gates, `prepare()` itself rejected
  against the stale order with
  COMMIT_ALREADY_FUNDED_REVEAL_PENDING.
- A fresh session worked because `pending` starts null and
  `clearRecovery()` had removed the stored record, so
  `restoreRecovery()` found nothing.

Suspects checked and cleared: the katlas `busy` flag (reset
on both settle paths), the bundled watcher (stopped by
clearRecovery), the recovery record key (storage was cleared
correctly — the leak was in-memory only), UTXO caching (coin
selection reads the gateway fresh at signing).

## The fix (FORGE core, `tools/build-website.mjs`)

1. **Orders now retire.** Both finalize paths set
   `pending.resolved = true` the moment the reveal is known
   confirmed: `broadcastRevealAndFinalize()` (right after
   `pending.reveal` is set, before the logo-chain branch so a
   chained declaration prepare is not blocked by its own
   parent) and `commitResolutionDone()`.
2. **`recoveryInfo()` / `restoreRecovery()` ignore a resolved
   order** (`pending.commit && !pending.resolved`). A
   genuinely unfinished funded commit is still a live
   recovery and still blocks a fresh prepare with
   COMMIT_ALREADY_FUNDED_REVEAL_PENDING — the double-charge
   guard is unchanged.
3. **`signAndBroadcast()` on a resolved order returns its own
   confirmed state untouched** — stage INSCRIBED_CONFIRMED
   with the order's inscription id, zero wallet calls, zero
   broadcasts (the semantics `tests/forge-recovery-spent.mjs`
   case A already pinned for the chain-check path).
4. **`showSignButton()`** no longer labels a completed order
   "RETRY REVEAL ONLY" (same `!pending.resolved` condition).
5. **Chained-flow stall in the same class, fixed:**
   `broadcastRevealInFlight` was a boolean held for the whole
   outer finalize, so a chained second flow (rune logo
   declaration prepared inside the parent flow's finalize)
   reached its own `broadcastRevealAndFinalize()` and was
   silently returned the parent's state at COMMIT_CONFIRMED —
   its reveal never broadcast. The flag is now keyed by
   reveal txid (`broadcastRevealTxidInFlight`): the same
   reveal can never broadcast twice concurrently, a different
   (chained) reveal proceeds. This also repaired
   `tests/forge-logo-rune-send.mjs`, which was red before
   this change (pre-fix it failed even earlier, at the stale
   prepare gate: COMMIT_ALREADY_FUNDED_REVEAL_PENDING).

## Regression test

`tests/forge-second-publish.mjs` drives the real built FORGE
block (mock gateway + wallet, per-order txids):

- three publishes back-to-back in one session — each gets its
  own two approvals and its own commit+reveal broadcast pair,
  each ends INSCRIBED_CONFIRMED with its own inscription id,
  and the flow card's Done title tracks the current order;
- after each completion, `recovery()` is null and the stored
  recovery record is gone;
- a stray `signAndBroadcast()` on a completed order returns
  its confirmed state with zero wallet calls / broadcasts;
- an unfinished funded order still blocks a fresh prepare
  (guard intact).

Verified against the pre-fix build (md5 `80226d8b…`, fetched
from the repo remote): the test fails there at
"recovery() clears after order 1 completes" — order 1
confirms, the gate never lifts. On the fixed build: all PASS.

## Suites

- check-site: 215 ok / 0 FAIL on the fix build (md5
  `a431b112…`); re-run on the current live build (md5
  `8ec63427…`, see Push / live): **216 ok / 0 FAIL**, all
  suites below re-run green there too.
- forge-signing, forge-fees, forge-flow-card, forge-fresh,
  forge-order-ui, forge-recovery-spent, forge-logo-rune-send
  (red pre-fix, green now), forge-compress, forge-rune-picker,
  forge-second-publish (new): PASS.
- katlas-editor, katlas-characters, katlas, katlas-ui,
  katlas-trading, kat-domains: PASS. tests/run.mjs: 135 passed.

## On-chain proof (real UI path, sequential publishes per session)

`goals/own-bitcoin-fork/hidden_files/katlas-second-publish-proof-2026-12-26/`
(`second-publish-proof.mjs`; harness = the shipped FORGE +
KATLAS blocks from the built page, branch wallet inscribe3,
funds consolidated from branch excess above floors —
`consolidation.json`):

**Result: SECOND_PUBLISH_PROOF_PASS.** Plot **49984999**
(Genesis District), claimed and built by inscribe3
(`tkat1pzv0k5hd45v9ncykr7uhqvxgnsqr7zltkngz0ggg3rs7f2h8tmaaqvqq6nv`).

| Publish | Commit (height) | Reveal (height) | Inscription | FORGE out (sat) | Network fees (sat) |
|---|---|---|---|---|---|
| Plot claim | `c18c497dcef18c4935e6fadf296937168f4062c777b8374c7482453829bc1882` (3115) | `387e742a4c60793a7d636c6818dcd1a0f571b6ab852444c5eef8a34acfd47829` (3116) | `387e742a…i0` **#650** | 100,215,000 (1 KAT claim fee + 43 B × 5,000) | 688 |
| Build v1 (2 blocks) | `41817c2c56ebe61bf620065b7905cc412995d07fc083b3a4ea0230d18f3c0e44` (3117) | `99b3e3768592fc57edf4edc9927249d38c282167d0df85f5ceff6b187fd485a1` (3118) | `99b3e376…i0` | 390,000 | 352 |
| Build v2 (3 blocks) | `68d3162411b3d882050b12b59c135b56996ffb824578ff06961bb36efa2425c3` (3119) | `97a0e283d7f21f374f65df0631b6d65ebda708ce16dd14b385c5674ecda262cc` (3120) | `97a0e283…i0` | 440,000 | 355 |
| Build v3 (4 blocks) | `95015d394444c63e1cc0c62c88c68d468a4e710416a73624fc8765baecad71db` (3126) | `a7d3a53bcff529df783033b75d4724e07702113c245351a1800d2405ce0c6fc0` (3127) | `a7d3a53b…i0` | 490,000 | 357 |
| Plain text inscription (104 B) | `d3d648f6848a8f569c4704d0c73a8275cd06893d0670e37f41f6e168f99deafa` (3130) | `9a51b8ce8576d29bc63c73d2e4e5a3820c5f598f6922b7eec80106b06fc37cb9` (3131) | `9a51b8ce…i0` | 520,000 | 357 |
| Build v4 (5 blocks) | `fdd9b0d98e56c0ebdacb7544c1b55d97d83d2c033cf458eb505b21673f120039` (3132) | `4e89bf30511f9192ff56a53f38e1774c0bb8c5b3cfdf68184f9db2331265d300` (3133) | `4e89bf30…i0` | 540,000 | 360 |

Every FORGE output is exact (claim = payload bytes × 5,000 +
100,000,000; builds/plain = payload bytes × 5,000, asserted
from each commit tx). **Wallet reconciliation exact to the
sat:** inscribe3 UTXO set-diff over the whole run =
**−108,393,587 sat**, equal to −(Σ FORGE outs + Σ network
fees over the 6 pairs) − one named external reconciling item
(a scheduled lean sweep, tx
`1476ecca6c79ea8a21914bc043922299fce1817b8ec9894b351128ee39f9f5ae`
h3121, moved inscribe3's excess above its floor — 5,795,694
sat + 424 fee — to inscribe0 mid-proof; verified from the tx
itself). No other unaccounted movement: a full activity scan
of the window found no unaccounted tx.

Session map (honest — two infrastructure interruptions, no
product failure):

- **Session 1:** claim → build v1 → build v2, three sequential
  publishes back-to-back — the exact sequence that silently
  died pre-fix. A runtime restart then killed the harness
  while v2's index-wait was polling; v2's bundled flow had
  already broadcast its reveal, which confirmed at h3120 and
  was recovered from chain (inscription content = the exact
  v2 envelope).
- **Session 2:** build v3 attempt raced the lean sweep above
  (it consumed the wallet's spendable UTXOs mid-flow; the
  FORGE commit was rejected, **nothing was charged** — no
  FORGE output exists from that attempt) and timed out.
- **Session 3:** build v3 published clean.
- **Session 4:** plain inscription → build v4 back-to-back in
  one session (the second required sequence).

Harness notes (not product defects): the proof harness runs
forge.js in a `vm` sandbox realm; a main-realm `Uint8Array`
fails `prepare()`'s `instanceof` check (PAYLOAD_EMPTY) — in
the real page payload and FORGE share one realm. The harness
now encodes through the sandbox realm's bridged TextEncoder,
the same path the editor uses. Funding: inscribe3 was topped
up to 111,844,079 sat by sweeping branch excess above the
0.05 KAT floors (7 donor txs, all confirmed h3114 —
`consolidation.json`); inscribe3's leftover after the proof
is its remaining UTXO set (~3,448,512 sat spendable + postage
UTXOs), left in place, not swept back.

## Push / live

The fix build (md5 `a431b112a479018163462ff7e8f736aa`)
was built locally and regression-tested; before this doc's
push, the engine-claim consolidation push rebuilt from the
same shared builder (which already contained this fix) and
pushed the result. Verified 2026-12-26 ~22:00 EST:

- `tools/build-website.mjs`: remote == local (md5
  `2b9cf7e53df237aae36fdd5621230d25`), fix present.
- `website/index.html` + `docs/index.html` at repo head
  `29b2841251c1c4dcce8277b0c30ada9b7a19eb10`: md5
  `8ec6342703356afbd2e4719aaec3ce2e`, byte-identical to the
  local copies; fix markers (`pending.resolved`,
  `broadcastRevealTxidInFlight`) present in the remote build.
- Live apex `https://8ie8ieengine.xyz/`: fix markers
  grep-verified present in the served page (its md5
  `cdffe59a…` differs — the apex serves the AWS-deployed
  copy, which carries additional same-evening changes).
- This push adds the two files that are this fix's own:
  `tests/forge-second-publish.mjs` and this doc.
- Gate on the live build before this push: check-site
  216 ok / 0 FAIL; forge-second-publish, forge-signing,
  forge-fees, forge-flow-card, forge-fresh, forge-order-ui,
  forge-recovery-spent, forge-logo-rune-send, forge-compress,
  forge-rune-picker, katlas, katlas-editor, katlas-characters,
  katlas-ui, katlas-trading (9/9), kat-domains: PASS;
  tests/run.mjs: 135 passed.
