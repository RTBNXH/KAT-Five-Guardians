# Domain Site Categories — 2026-12-26

DeWayn approved the proposal and said build it (2026-12-26 19:26 ET,
"Let's do it I love both threads. No failure"). This supersedes the
old discussion-only lock on domain categories. Design record:
`~/workspace/rtbnxh-chain/katlas/DESIGN-TALK-2026-12-26.md` (19:21
domain addendum).

## The category set (as approved, unedited)

Interactive · Music · Business · Creator / Portfolio · Tools ·
Community · Personal · Other — ids `interactive, music, business,
creator, tools, community, personal, other`.

## How it works

- **Publish flow.** When a user publishes a domain website (the
  8 KAT site publish), the publish form requires a category pick.
  'Other' is preselected so nobody is blocked. Both pickers (claim
  wizard Step 1 and the domain detail Publish tab) mirror each
  other, the fee table names the picked category before publish,
  both confirm dialogs name it, and a saved draft carries it.
- **On-chain.** The category rides the site inscription as a `cat`
  key in the site record, in the same envelope as the existing
  site fields (`records.site = {contentType, data, version, cat}`),
  on both the claim-with-site payload and the `op:"site"` update
  payload. Site publish economics are unchanged: 8 KAT + 0.05
  KAT/KB size + network, to the existing FORGE fee recipient.
- **Parser rule (closed set).** Parsers accept exactly the 8 ids.
  An out-of-set or wrong-type `cat` rejects ONLY the cat field —
  the site itself stands — and the site displays as
  **Uncategorized**. An invalid cat is never silently mapped to
  'Other'. Legacy sites inscribed without `cat` also display as
  Uncategorized. Uncategorized is a display state, not a ninth
  category. A new site version may re-pick; the index follows the
  latest version, and site history keeps each version's category.
- **Domain Index.** Category filter chips — All categories + the
  8 + Uncategorized — with counts over site-bearing domains.
  Cards show the category label; search works within the active
  category filter; an empty category shows a named empty state.
  The domain detail Records panel shows "Site category" (with a
  legacy note when no cat is inscribed), the resolve view names
  the category, and Site History lists each version's category.
- **Wallets.** Portal wallet domain cards show a category chip
  (picked label, or Uncategorized for legacy sites). The
  KATORDINALS extension mirrors it as a display badge fed from
  the existing gateway summary field (`site.category`) — no new
  endpoints.

## Where it lives

- Canonical parser/views: `src/kat-domains.js`
  (`KAT_DOMAIN_SITE_CATEGORIES`, `katDomainSiteCategoryId`,
  `katDomainSiteCategoryLabel`; list summaries and site history
  carry `cat` + `category`). The testnet gateway imports these
  views, so its repo-side domain routes serve categories with no
  gateway change; the host deploy still awaits DeWayn's AWS login.
- Portal: `tools/build-website.mjs` (domains section + wallet
  drawer), built to `website/index.html` / `docs/index.html` /
  `~/workspace/8ie8ie-portal-lite.html` (byte-identical; the
  build carrying this change is 1,589,845 B, md5
  `bc11f78c3087e6af2df434bcb5a98f03` — the live build below).
- Extension: `katordinals-wallet/extension/src/gateway.js`
  (`siteCategory` in `parseAddressDomains`) +
  `extension/popup.js` badge. Packaging (zip/APK version bump)
  not done here — flagged to DeWayn's agent; v0.5.6 also owes the
  presence `signPresenceMessage` packet (separate follow-up).

## Tests

- `tests/kat-domains.mjs`: closed-set parse on claim+site ops,
  field-level rejection of 10 invalid cat shapes (site stands,
  cat dropped, label Uncategorized), unknown-key site still
  dropped whole, re-pick across versions, legacy Uncategorized,
  history cats. PASS.
- `tests/ui-navigation.mjs`: picker present with Other
  preselected, pickers mirror, fee table names the category,
  draft carries cat, published FORGE payload parses to
  `records.site.cat === 'music'`; chips with counts (All 2 /
  Music 1 / Uncategorized 1 / Tools 0), card labels, category
  filter, search-within-category, legacy site under
  Uncategorized; wallet cards show Music / Uncategorized /
  no-chip-for-no-site. PASS (inside the 135-test suite).
- `website/check-site.mjs`: new marker check "kat domain site
  categories publish picker indexer chips wallet chip
  (2026-12-26)". 215 ok, 0 FAIL.
- Extension `tests/domains-grid.mjs`: category label carried,
  no-site → null. PASS.

### Pre-existing suite failures found and repaired (not from this change)

The main suite (`tests/run.mjs`) was already red before this
change, masked by a stale size cap at line 428 — verified against
the untouched live build (md5 `00037f258a0b713d8406249fb7049939`,
1,576,474 B), which fails the same assertions. Repairs, each
aligned to the shipped behavior or the repo's own convention,
none weakening a live-behavior assertion:

1. Size cap: builder cap was raised 1568→1600 KB for the KATLAS
   Guest Ghost landing but the test still asserted <1568000
   (the pre-change build was 1,576,474 B). Test synced to the
   builder cap per the repo's cap-history convention.
2. Lion detail field list expected lowercase 'preview'; the
   shipped detail renders the locked [Preview] + [Content / Raw]
   buttons (2026-12-24 lockdown). Token aligned to 'Preview'.
3. "Content honest raw/status" asserted NOT INSCRIBED in the
   full-screen body; the shipped renderFull puts the status in
   the note line (body holds the art). Assertion reads the note.
4. Two Kingdom telemetry stubs lacked `style` on fake elements
   (shipped script sets `sent.style.color`, valid on any real
   element; crashed identically on the pre-change build). Stubs
   completed with `style:{}` (×3 tests).
5. Kingdom mesh assertion expected the old 'Gateway: UNKNOWN'
   string; shipped text is the trust label 'Gateway UNKNOWN —
   genesis identity check pending'. Aligned.
6. Coop-sync fixtures used gateway state 'LIVE-UNVERIFIED',
   which the shipped sync logic honestly maps to UNKNOWN; the
   STASIS scenarios need the verified state 'LIVE'. Fixtures
   aligned to the shipped state vocabulary.
7. Weapon marker list named the pre-Kingdom standalone Armory
   panel ('panel-armory', 'data-lv="alert"', 'Simulate node
   alert'), absent from both builds; swapped for the shipped
   Kingdom armory markers ('km-sub-armory',
   'data-km-sub="armory"', 'simulated alerts').
8. Repo secret-scan gate flagged two refusal-vector fixtures of
   the `url-embedded-credential` rule (a credential-URL the
   domain records validator must reject, in
   `tests/kat-domains.mjs`, and the same shape named in prose in
   `KATLAS-VISITING-2026-12-26.md`). Both added to the scanner's
   per-file+rule allowlist with reasons, the scanner's own
   established mechanism — no rule weakened.

Result: `tests/run.mjs` 135 passed, check-site 215 ok / 0 FAIL,
kat-domains PASS, kat-namespaces PASS.

## On-chain proof (KAT testnet, 2026-12-26)

Branch wallet `inscribe7`
(`tkat1pqdh06h64ryj0xfe7993m2vnghfrj6cak5689vjdxkzeh40pj7fdqf025v5`),
fees reconciled to the sat. Full record:
`~/workspace/goals/own-bitcoin-fork/hidden_files/kat-domain-categories-2026-12-26/results/proof-results.json`
(scripts in the sibling `scripts/` folder).

**Stage 1 — DONE and verified.** Claimed `catproof.kat` WITH a
website carrying `cat:'music'` (v1) through the real FORGE
commit/reveal flow:

- Treasury allocation: 811,876,182 sat, tx
  `d47bb5fed55e661da6cb054c36f3497d161fa7796af10c88b8f697e8f710a16c`,
  confirmed h3089, fee 5,024 sat.
- Claim commit `e0a0841f01a52626d5c9c098b0ccdd60b048bef238d775965e2ee98544b4d07a`
  (fee 394 sat), reveal
  `09f5d2f1be42e4ff1ed4bbb63bafd64c8060bce6a4bbebc60b4da44b5ec05fbf`
  (fee 458 sat) → inscription
  `09f5d2f1be42e4ff1ed4bbb63bafd64c8060bce6a4bbebc60b4da44b5ec05fbfi0`,
  confirmed h3090. Service fee 801,870,000 sat = 374 payload
  bytes × 5000 (0.05 KAT/KB) + 800,000,000 (8 KAT site fee) —
  economics unchanged.
- Read-back with the NEW parser over inscription data served by
  the live gateway: catproof.kat owner = branch, latest site v1,
  `cat:'music'`, category **Music**; chip counts over the proof
  set {music: 1, uncategorized: 1}; legacy `killah.kat` (site
  #497, no cat) → `cat: null`, category **Uncategorized**.
- Invalid-category fixture through the new parser: `cat:'bogus'`
  and `cat:'Music'` → site stands, cat field dropped;
  `cat:'tools'` → kept.
- Sweep-back 10,004,576 sat (tx
  `50ee932d667ef01fab18023ae2fcd10e1050deacfe201819e1b32258c42965bc`,
  fee 424 sat). Reconciliation re-verified read-only after
  indexer catch-up (h3091): **branch delta 0, treasury delta 0**,
  branch ends exactly at its 5,000,000 sat floor, protected
  UTXOs 28 → 29 (the +1 is the new claim inscription; none
  spent), 0 node rejects.
- Live-gateway caveat (expected): the live gateway still runs
  the pre-categories parser, which drops a site record carrying
  the unknown `cat` key — so on the live gateway catproof.kat
  shows claimed with the site not yet visible. The category
  read-back above rebuilds the registry with the NEW parser from
  the same on-chain inscriptions; the site and its category
  appear on the live gateway when the host deploy lands
  (pending DeWayn's AWS login, same queue as the other gateway
  updates).

**Stage 2 — BLOCKED on agent float, exact numbers.** The v2
re-pick (`op:'site'`, `cat:'interactive'`) needs ≈801,571,150 sat
(≈8.02 KAT). After stage 1, agent liquid available for it was
43,554,769 sat (treasury spendable 33,549,769 + branch above
floor 10,005,000) → **shortfall 758,016,381 sat (≈7.58 KAT)**.
Total agent liquid at proof start was 12.0866 KAT (treasury
8.4543 + all 50 branch wallets 3.6323) against ≈16.03 KAT for
both 8-KAT publishes; FORGE fees bank at the fee recipient
(309 KAT balance) whose key agents do not hold. The re-pick path
itself is covered by the module tests (re-pick across versions,
history [music, interactive]) and the UI tests (publish payload
carries the picked cat). To finish stage 2 on-chain: top up the
agent treasury by ≥7.6 KAT and run
`scripts/proof-publish.mjs` — it detects the existing claim and
publishes only v2.

**Incident note.** During the first proof run, a background
completion notice arrived describing a finished read-back
(v2 published, counts off by one) that had NOT happened — the
actual run was still waiting on the claim reveal in the mempool,
and the described v2 funding was impossible under the treasury
balance. The run was stopped, chain state was re-derived from
the gateway directly (allocation confirmed h3089; commit+reveal
in mempool), and the proof was finished by a resume script
anchored to the real txids. Nothing was double-claimed or
double-spent; every number in this doc is from gateway reads.

## Live state

Portal build with categories is live at https://8ie8ieengine.xyz
(md5 `bc11f78c3087e6af2df434bcb5a98f03`, verified after push —
the build was carried live in the Thread 1 push sequence and
re-verified here). Gateway-side category views land with the
pending host deploy.
