# Mempool panel redesign — 2026-12-26 (LOCAL ONLY, awaiting DeWayn's approval)

Phase 1 of the mempool.space-style redesign (reference screenshot
2026-12-26 02:11), built on top of the unpushed namespace work and
the Marketplace declutter (both untouched — `src/markets-ui.js` md5
unchanged). No `.git` in this environment; nothing was reset /
checked out / stashed; no commit was made (hashes below in lieu).
**NOT pushed. NOT deployed.** The build only wrote local files
(`website/index.html`, byte-identical `docs/index.html` sync and
`~/workspace/8ie8ie-portal-lite.html`, as the builder always does).

## What changed

### New: `src/mempool-ui.js` (embedded verbatim by the build)
Owns every `mp-*` element in the Mempool panel. Polls the gateway
every 15s (`/api/mempool`, `/status`, `/blocks?limit=50`,
`/api/presence`). Pure view models + DOM wiring, exported as
`__katMempoolUI` for tests. Layout top→bottom, KAT data only,
no mempool.space branding, **no USD anywhere**:

1. **Block cubes row** — projected cubes (green gradient) from the
   gateway's `projectedBlocks` (median fee ~x sat/vB, fee range,
   total fees KAT, tx count, "In ~2.5/5/7.5 min" at the 150s
   target); dashed divider; confirmed cubes (purple/blue) from
   `/blocks` (height, tx count, time ago, miner only when the
   gateway exposes a coinbase payout address). Cubes are buttons →
   drill box (`#mp-drill`) with the block's txs / block detail via
   the existing `__katLiveSearch`. Five Lions (SENTINEL) strip
   stays at the top of the panel; the pre-existing `#mp-live`
   fee-band canvas + Ivan drag/drill also still work.
2. **Transaction Fees band** — gradient bar No Priority | Low |
   Medium | High; values live from the gateway fee estimates (the
   FORGE fee-tiers source): No Priority = node relay floor,
   Low/Medium/High = feeEstimate economy/normal/fast. No $ values.
3. **Difficulty — DigiShield** card — progress bar = time into the
   current block vs the 150s target; average block time labelled
   vs target; current difficulty live; % change vs previous
   period = **UNKNOWN** (gateway does not expose it).
4. **Mempool Goggles** — title "Mempool Goggles: \<filter\>";
   chips All | Under 2 | 2-5 | 5+ sat/vB (the only filters the
   gateway feed supports — it does not flag inscriptions/runes/
   data per tx, and the panel says so); squarified treemap sized
   by vsize, colored by fee band, named empty states.
5. **Stats + graph** — Minimum fee (live relay floor), Memory
   Usage bar (gateway `bytes` vs `maxMempool` — both real
   getmempoolinfo fields; no 300MB figure anywhere), Unconfirmed
   TXs; "Incoming Transactions" gradient line graph from the
   panel's own poll history, labelled as a session window.
   A slim FEE BANDS (LIVE) line (gateway buckets) sits in the
   same card.
6. **Recent Replacements** — renders rows only if a
   `replacements` array ever appears in the gateway answer;
   today: "No recent replacements — the gateway does not expose
   RBF replacement events" + live count of RBF-signalled
   (bip125) waiting txs, labelled as signalling ≠ replacement.
7. **Recent Transactions** table — TXID (middle-truncated link) |
   Amount KAT (testnet) | Fee sat/vB, live from gateway mempool,
   Show More pagination (10/page), tap → tx detail. Amount is
   **UNKNOWN** per row: the gateway mempool feed carries no
   output totals (verified in `buildMempoolView`).

### `tools/build-website.mjs`
- Embeds `src/mempool-ui.js` (strip + re-insert, idempotent).
- Removed the overlapping Mempool-panel writers so the module is
  the single owner: live-sweep poll no longer writes mp-source /
  mp-min-fee / mp-unconfirmed / memory / recent-txs / fee-bands /
  treemap / mp-incoming bars or the goggles chips; the
  explorer-gateway `renderMempool` keeps only the `#mp-live`
  canvas, its source-agnostic note and the unconfirmed list (DOM
  cubes + fees blocks removed); Ivan `wireDiffPanel` call removed
  (his MEMPOOL/DIFFICULTY/HASHRATE/ETA card strip still runs).
- Single-file cap raised 1088 → 1104 KB with the dated reason in
  the builder string (house precedent), portal at 1,095,312 B
  after this phase.

### `website/index.html` (panel template, pre-build source)
Mempool panel markup restructured to the seven sections above
(ids: mp-proj-cubes, mp-conf-cubes, mp-drill, mp-fees,
mp-diff-bar/avg/cur/change, mp-goggles-title, mp-treemap,
mp-min-fee, mp-unconfirmed, mp-mem-bar, mp-fee-bands,
mp-incoming, mp-replacements, mp-recent-txs, mp-recent-more).

### `website/check-site.mjs`
- Updated only where the design legitimately changed: cube check
  now expects `cube proj` / `cube conf` classes + ids; difficulty
  check expects the new "Difficulty — DigiShield" title + ids;
  tables check expects "RECENT TRANSACTIONS (LIVE)".
- Added: "mempool redesign 2026-12-26 cubes fees goggles
  replacements recent" (incl. an assertion that no "300 MB"
  figure exists).

## LIVE vs UNKNOWN on KAT today

| Section | LIVE from gateway | UNKNOWN / honest state |
|---|---|---|
| Projected cubes | median/range/fees/count from `projectedBlocks` | — |
| Confirmed cubes | height, nTx, time; miner = coinbase payout address from `/blocks` | miner omitted when null |
| Fee band | relay floor + feeEstimate tiers | tiers UNKNOWN if gateway sends none |
| Difficulty | current difficulty (`/status` or latest block bits), avg block time, bar vs 150s | % change per period — not exposed |
| Goggles | txs sized by vsize, fee-band colors | inscription/rune/data filters — feed doesn't flag them (labelled) |
| Stats | min fee, unconfirmed, bytes vs maxMempool | memory UNKNOWN if fields missing |
| Incoming graph | panel's own 15s poll history | labelled session window, starts empty |
| Replacements | RBF-signalled count | replacement events — not exposed, honest empty |
| Recent txs | txid, fee sat/vB, vsize order | Amount — feed has no output totals |

## Tests
- `website/check-site.mjs`: 193 ok / 0 FAIL → **194 ok / 0 FAIL**
  (phase-1 state; see the expansion note for the current count).
- `tests/mempool-ui.mjs` (new): 11 passed in this phase (view
  models + fake-DOM wiring with mocked gateway).
- Full `tests/*.mjs` sweep: every suite that passed at baseline
  still passes; the pre-existing failures (explorer-gateway,
  forge-logo-rune-send, forge-signing, portal-fixes-2026-12-22,
  reveal-previews-2026-12-22, run, runestone, ui-navigation) are
  identical to baseline. `tools/markets.test.mjs` 16/16,
  `tools/testnet-gateway.test.mjs` 32/32.
- Build is idempotent: rebuilding yields the identical md5.

## File hashes (md5, in lieu of a commit)
Phase-1 hashes superseded by the expansion build — see
`MEMPOOL-REDESIGN-EXPANSION-2026-12-26.md` for current md5s.

**Status: ready for DeWayn's approval. Nothing pushed, nothing
deployed, live portal unchanged.**
