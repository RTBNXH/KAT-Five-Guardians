# KATLAS close/back + wallet card fixes — 2026-12-26

DeWayn's voice note 2026-12-26 22:55 EST: (1) a character or plot opened
into full view could not be closed / he could not get back to where he
was; (2) wallet cards (Domains, Characters, Plots) were long stacked
cards — spec: compact two-column grid, "two two then two two".

## Root causes found

1. **Engine studio viewer never actually closed.** The overlay
   (`#ka-eng-viewer`, "View in studio" on engine-citizen cards) carries
   inline `display:flex`, which defeats the `hidden` attribute. Close
   set `hidden=true` and blanked the frame, but the overlay stayed
   rendered on top of the page intercepting every tap. Same trap class
   as the Dec 26 trust-modal veil.
2. **Plot viewer had one Close, at the bottom only** (`ka-viewer-sec`),
   and closing left him at the bottom of the KATLAS panel — no scroll
   restore.
3. **"Load in generator" jumps had no way back** — voxel citizen cards,
   the plot panel's owner-character row, and `openCharacterById` scroll
   to the generator at the top of Citizens with no return. The
   plot-panel version was worse: from Map view the character section is
   hidden, so the jump was a silent no-op.
4. **"View claim" buttons on character cards were dead.** They called
   `window.openInscDetail(id)`, defined nowhere; clicks fell through to
   a status line inside the hidden Map group — a completely silent
   button.
5. **Asset detail overlay Back existed at the top only**, while the
   overlay scrolls internally (Back scrolls away on long details). And
   its target was wrong for KATLAS: the tab router `select()` runs on
   every hashchange, switches panels, and zeroes `<main>` scroll — so
   opening a `#ordinals/detail/…` hash from Citizens had already moved
   him to the Ordinals panel at scroll 0 before any Back was pressed.
   The portal scrolls inside `<main id="main">`, not the window.
6. **Wallet cards were tall, not single-column** — the grids were
   already 2-up; card height came from full-width auto-height media
   (plot canvas ~114px, character portrait ~190px at drawer width),
   long status text, and up to 5 action buttons ≈ 480–560px per card.

## Fixes

- Engine viewer: `closeEngViewer()` also sets `display:none`; opening
  sets `display:flex`. Bottom Close bar added (48px), top Close kept;
  Escape closes it too.
- Plot viewer: Close at top AND bottom (`#ka-view-close-top`,
  `#ka-view-close`, both flex full-width, min-height 48px); opening
  records the `<main>` scroll position, closing restores it.
- Generator jumps: a "↩ Back to where you were" row (`#ka-char-back`,
  48px) appears after any jump into the generator and returns to the
  recorded list position and KATLAS sub-view; the plot-panel
  owner-character button now switches to the Citizens view first
  (was a silent tap from Map view). Switching KATLAS sub-views clears
  the pending return.
- "View claim" now routes through the working `window.__katOpenInsc`
  when present.
- Detail overlay: bottom Back buttons added in both the detail view
  (`#detail-back-2`) and the full view (`#detail-full-back-2`), 44px+.
  Return targeting rebuilt: his panel + `<main>` scroll are tracked
  continuously while no detail is open (scroll listener; tab switches
  ride `replaceState`, so the panel is read from the selected tab in
  the DOM and tracking freezes the moment a detail hash appears).
  Back returns to that panel's hash with scroll restored after the
  tab router runs. Deep-link loads straight into a detail still fall
  back to the panel index (long-standing behavior, suite-locked).
- Wallet cards (portal drawer only; the extension wallet does not
  share this rendering): plot/character media is a fixed-height
  contain-fit box (92px), domain preview 88→60px, monogram tile
  42→32px, tighter padding/type, action buttons min-height 36px,
  long names/status wrap (`overflow-wrap:anywhere`). Marketplace and
  Citizens main lists untouched. FORGE publish flow untouched
  (sibling agent's area; its suite passes on this tree).

## Verification (harness numbers — DeWayn's phone is final proof)

- Build 1,671,735 B (cap 1,696,000 after the walk-view raise);
  `website/index.html` = `docs/index.html` = lite copy, one md5.
- check-site: **219 ok / 0 FAIL**. tests/run.mjs: **135 passed**.
  Full tests/*.mjs sweep: only the 3 documented pre-existing failures
  (runestone, portal-fixes-2026-12-22, reveal-previews-2026-12-22),
  identical to the pre-change baseline; forge-second-publish PASS.
  (katlas-generate timed out once inside the loaded sweep, passes
  standalone in ~12s — flaky under load, unrelated files.)
- Playwright tap-path harness (real tap paths, live gateway data,
  page served at the real origin from the built file):
  - 390px, 20/20 PASS: Citizens → "Load in generator" → Back returns
    to the exact scroll (3327→3327, same card in view); engine viewer
    top+bottom Close = 48px, bottom Close leaves the overlay
    `display:none` intercepting nothing; citizen "View claim" →
    detail → bottom Back (44px) returns to the KATLAS panel at the
    exact scroll (2838→2838); plot 50004949 → "View in 3D" → top
    Close (48px; bottom also 48px) returns to the plot scroll
    (2015→2003).
  - Wallet geometry, 390px AND 1440px: Plots 2 cards, Characters
    5 cards, Domains 3 cards — all exactly 2 columns, zero overflow
    (every card and descendant `scrollWidth ≤ clientWidth`), all
    actions intact. Heights after: plots 389px, characters
    376–453px, domains 150–159px. (Pre-change heights were not
    measured before the old build was replaced; the old cards were
    ~480–560px by CSS construction. Domains — his named case — are
    now ~150px.)

## Live verification

- Pushed to RTBNXH/KAT-Five-Guardians main, commit
  `8b9e294ba62d2c825ddadd63ae91c6a7ba94787b`.
- Live read-back: `curl https://8ie8ieengine.xyz/` md5
  **2c85c312d7642692e9f54d99da6cfe51** == local
  website/index.html == docs/index.html == lite copy. (The tree was
  rebuilt once after the first harness pass at identical byte size;
  the full harness was re-run against this exact build — 20/20 PASS
  at 390px, same numbers — and check-site/run.mjs re-verified green
  on it: 219 ok / 0 FAIL, 135 passed.)

## Still owed

- DeWayn's phone tap-through of: Citizens → character → close;
  Map → plot → close; wallet Domains/Characters/Plots cards.
