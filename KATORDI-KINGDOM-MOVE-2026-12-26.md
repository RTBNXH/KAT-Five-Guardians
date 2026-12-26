# Katordi → Kingdom move (DeWayn, 2026-12-26)

The whole top-level **Katordi** tab moved inside the **Kingdom** tab as a
selectable section, following the exact pattern used for Guardians (P7):

- Kingdom's section switcher gains a **Katordi** button
  (`data-km-sub="katordi"`, after Guardians); the panel content lives in
  `#km-sub-katordi`, between the Guardians and Command sub-panels.
- The moved content is byte-for-byte the old `panel-katordi` inner:
  fused-form heading, `#fusion-reason` state line, the five-lion strip
  (cards still route to Kingdom > Guardians with lion focus), the
  "Fuse in the viewer" (`data-goto="ordinals"`) and "Royal Command
  Center" (`data-goto="command"`) buttons. No feature, lion, button,
  or text dropped — DOM id diff of the whole page: only
  `panel-katordi` removed, only `km-sub-katordi` added; no `data-*`
  handler attributes added or removed.
- Top-level Katordi tab removed from the TABS table (12 → 11 tabs, so
  the tab bar fits mobile better) and from the More menu, same as
  Guardians/Command/Armory before it.
- Deep links: `#katordi` (and `#katordi/<lion>`) alias in `select()` to
  Kingdom with the Katordi sub-panel selected; `#kingdom/katordi`
  selects it directly via the existing `kingdom/<sub>` rule. Kingdom's
  sub-tab state writes `#kingdom/katordi` when the section is tapped.
- Builder (`tools/build-website.mjs`): idempotent single-copy move —
  content is extracted from `panel-katordi` on first build and from
  `#km-sub-katordi` on rebuilds (verified: second build byte-stable),
  same pattern as the Guardians/Command extractions. The Guardians
  extraction anchor now accepts `km-sub-katordi|km-sub-command` as its
  following sibling.

Tests:
- `tests/ui-navigation.mjs`: TABS list updated; More menu 8 → 7 with a
  no-katordi-entry assertion; new hash routes `#katordi` +
  `#kingdom/katordi`; new Katordi block — sub-tab shows the section,
  fusion line + five lion cards + both CTA buttons present, a lion
  card tap lands in Kingdom > Guardians focused on FORGE, and
  Fuse/Reverse work from that tap path. Green (exit 0).
- `website/check-site.mjs`: tab list updated; overview-panel slice
  boundaries moved from `panel-katordi` to `panel-explorer`; new check
  "katordi kingdom subtab top tab removed hash alias". 200 ok / 0 FAIL.
- `tests/katlas-ui.mjs`: panel regression list updated; Katordi
  sub-panel presence + top-panel absence asserted. PASS.
- `tests/run.mjs` still stops at the pre-existing inscription-detail
  "preview" field assertion (reported by two earlier agents today;
  detail-generator code untouched by this change).

Tap path: **Kingdom → Katordi**.

Push note (same morning): a parallel agent's genesis-identity /
mempool work was actively editing this shared tree (tools/build-
website.mjs, src/mempool-ui.js, tools/testnet-gateway.mjs, its tests)
and rebuilding website/docs while this move was made. The current
shared built file therefore contains BOTH changes, and all suites
above were re-run green against that combined build (katordi inner
still byte-identical, sha 192957798ce962b2). This commit carries the
move's exclusive files (tests + check-site + this note); the builder
and the built website/docs — which contain the Katordi builder edits
and the moved panel — land with the identity change's own push of
the same tree. Verify after that push: live md5 equals the tree's
website/index.html and the live page has `data-km-sub="katordi"`
with no `id="panel-katordi"`.
