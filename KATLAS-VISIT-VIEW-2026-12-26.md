# KATLAS Visit View — ground-level walking (2026-12-26)

Built to DeWayn's voice-note spec of 2026-12-26 23:03, recorded the
same night as a dated addendum in
`~/workspace/rtbnxh-chain/katlas/DESIGN-TALK-2026-12-26.md`.
Live on the portal (8ie8ieengine.xyz) with the build below.

## His spec → what shipped

When visiting (Enter as Citizen OR Enter as Guest Ghost), a new
button appears in the city view: **"Walk the city — ground
level"**. It opens a full-viewport walk view:

1. **Fullscreen** — a "Go fullscreen" button uses the Fullscreen
   API on the walk view; while fullscreen is on, the same button
   reads "Exit fullscreen". Esc also exits fullscreen (that part
   is the browser's own behaviour — the page never traps Esc;
   while fullscreen is up Esc belongs to the browser, and the
   proof below verifies the page does not close the walk on Esc).
   If the Fullscreen API is unavailable or refused, the view is
   already a full-viewport overlay and the refusal is named on
   screen ("Fullscreen was refused by this browser — you are in
   full-window mode instead"). The toggle decides on the LIVE
   `document.fullscreenElement`, never a cached flag.
2. **Third person by default** — you see your own citizen (or
   Ghost) walking. A "Camera: Third person / First person"
   button toggles; first person hides your own avatar and puts
   the eye at head height (1.62 blocks). Every switch names
   itself on screen and on the button.
3. **Ground level** — the camera walks on the ground among the
   builds, reusing the build editor's instanced WebGL2 voxel
   renderer: the full real build data of the 5×5 plots around
   you (per-plot safety cap 12,000 blocks with a named trim
   note), ground slabs under every plot, and the city's default
   towers on claimed plots whose build has not loaded yet.
4. **Realistic scale, locked ratio** — every avatar (yours and
   every visitor's) is scaled so its total height is **exactly
   2.0 blocks**, against one-storey houses at ~5–8 blocks and
   the plaza build measured below at 12 blocks. The scale is
   stated on the walk view itself: "You stand 2 blocks tall; a
   one-storey house runs about 5–8 blocks." Citizens walk with a
   gentle bob; Ghosts hover. Name labels ride over heads.
5. **Easy walking, desktop + phone** — WASD / arrow keys (Shift
   runs), drag to look; on touch screens a left-half thumbstick
   walks and a right-half drag looks. Walk 6 blocks/sec, run 10.
   Movement rides the existing signed presence move channel
   (500 ms beat floor while moving, well under the relay's
   3.0 plots/sec clamp); the relay's answer is authoritative —
   if it clamps you or a plot blocks you, the walk snaps to the
   relay's position and names it. Blocked-plot kicks mirror to
   the walk's status line too.

Standing rules kept: the walk canvas is a fresh element created
on open and removed on close (its WebGL context is destroyed);
the city fly view's render loop stops while you walk and its
section hides — honestly noted: the city canvas element stays
allocated-but-dormant during a walk and renders again on exit
(proven: city back at 733 instances after exit). The walk view
lazy-mounts only on the button press. No silent buttons:
entering, exiting, camera switches, fullscreen changes, blocked
moves and kicks all write a named line. Leaving the walk
returns to the city overview **still visiting**; Leave ends the
visit as before. Exiting the walk also exits fullscreen first.

Also in this change: the walk frame's dt clamp went 0.05 s →
0.25 s after the proof showed slow frames (low-end phones,
software GL) otherwise walk at a fraction of the set speed; the
relay's own speed clamp still governs what the server accepts.
Site size cap raised by the standing dated convention:
1664 KB → **1696 KB** (builder + check-site + tests mirror).

Files: `src/katlas-ui.js` (walk view + presence beat sharing),
`tools/build-website.mjs` (walk section HTML/CSS + button),
`website/check-site.mjs` (walk marker check + cap),
`tests/run.mjs` (cap mirror). Final build **1,671,735 B**,
md5 **2c85c312d7642692e9f54d99da6cfe51** — identical across
`website/index.html`, the lite copy and `docs/index.html`.
(The byte count includes a sibling agent's FORGE change that
landed in the shared tree between walk builds; gates re-run on
the final tree: check-site **219 ok / 0 FAIL**, tests/run.mjs
**135 passed**, presence/editor/generate/characters/trading/
katlas suites all PASS.)

## Proof (harness — DeWayn's phone walk is the final proof)

`~/workspace/goals/own-bitcoin-fork/hidden_files/katlas-walk-proof-2026-12-26/`
— `proof.mjs` (final run **PROOF PASS**, 2026-12-26 ~23:5x ET),
`proof-log.txt`, `proof-result.json`, `phone-probe.mjs`,
`phone-probe-result.json`, `phone-rects.json`, `shots/`.

The harness drove the real built portal (local docs/ copy,
byte-identical to the live build, served under the real https
origin at the network layer) in Chromium against the **real
live gateway** (chain test, h3175, peers 3, lag 0 at start).
The final full run passed end to end just after midnight ET
(2026-12-27 ~00:03); the scale screenshot was retaken in a
separate short framing run minutes later (same build, same
gateway) after the first framing came out too close to the
build's wall.
Two branch-wallet Guest Ghosts (flood0 = A, flood1 = B) joined
through the portal's own UI; presence signing ran the real
`signWebPresence` path. Highlights:

- Spawn proven from the join response itself: A at exactly
  (5000.5, 5000.5), the Genesis plaza. (After joining, the city
  fly view drifts your ghost to its camera ground point — that
  is the city view's existing behaviour; the walk starts
  wherever your ghost stands.)
- Walk opens in **third person**, avatar height state reads
  exactly **2 blocks**, scene ~3,245 instances around the plaza.
- **Scale check**: the plaza build on plot 50005000 (build v2,
  #627; 1,245 blocks fetched from its on-chain content) stands
  **12 blocks tall** — avatar 2.0 vs build 12. Screenshot
  `shots/A-third-person-scale.png`: A's Ghost in the foreground,
  B's Ghost just ahead at the build (both "Guest" labels
  visible), the build's house, hedge and trees towering over
  both. Nobody is bigger than a building.
- B walked ~9 blocks east in its own walk view; A tracked B's
  Ghost at the walked position from live presence state
  (guest address, name "Guest", kind "ghost"). B then walked
  to the build centroid and exited its walk, still visiting.
- Fullscreen: entered on the walk section (element + state +
  button label all verified), exited via the button. **Esc
  observation**: in this headless Chromium, a CDP synthetic Esc
  did NOT exit fullscreen (`escExitObserved: false`) — Esc-to-
  exit is browser-UI behaviour and a synthetic key is not a
  trusted UI gesture here; what the portal controls is proven:
  the page does not trap Esc and does not close the walk on Esc,
  and the on-screen Exit fullscreen button always works. A
  direct `document.exitFullscreen()` resolved and cleared it.
  On DeWayn's real browser, Esc is the standard native exit.
- Camera: third → first → third, state and button agreeing;
  `shots/A-first-person.png` taken in first person.
- **Full-plot walk**: A walked north a full plot length
  (z 5000.620 → 4999.636); 11 signed move responses captured;
  the relay's read-back position converged to the walk's end
  position **exactly** (4999.635793659755 both sides); A
  crossed into plot 5000,4999; no move was blocked.
- **Phone**: at 390×844 the Camera / Fullscreen / Exit walk
  buttons measure 48 px tall and inside the viewport. A CDP
  touch starting on the canvas's left half (probe target:
  `ka-walk`, the canvas) raised the thumbstick; dragging up
  walked the Ghost north; release hid the stick. A separate
  true-mobile-context probe (flood2, iPhone UA) measured the
  canvas filling the phone screen and walked z 5001.938 →
  5001.600 by thumbstick alone; its screenshot is
  `shots/A-phone-390.png` (ground level, Ghost person-sized,
  second Guest visible ahead by the builds).
- Exit path: Exit walk destroyed the walk context, the city
  overview rendered again (733 instances), presence stayed
  active; both ghosts then left cleanly and the relay returned
  to baseline (citizensHere 0, guestsHere 0). Zero page errors
  on both pages.

Earlier runs (kept in the same folder's git-less history of
this doc): runs 1–6 each failed on harness-environment issues
that were fixed in the harness or diagnosed as environment
limits — SwiftShader at ~1 fps starving presence beats (fixed
by the dt-clamp change + convergence polling), Playwright
click actionability stalls under GL load (DOM clicks on the
same buttons instead), a fixed touch coordinate landing on the
status strip below the canvas (canvas-relative point instead),
and the Esc/fullscreen behaviour above. No run found a defect
in the walk view's own logic; the one code change the proof
produced was the dt clamp.

Harness numbers are harness numbers: frame rates under
SwiftShader (1–7 fps) say nothing about a real phone GPU.
**DeWayn's own walk on his phone — join as Ghost, Walk the
city, Go fullscreen, walk a plot — is the final proof.**
