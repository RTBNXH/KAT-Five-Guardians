# UI snapshots — generated previews, not screenshots

> **Stale as of 2026-12-30:** the portal UI changed after these previews
> (uniform/aligned mempool cubes in 7.5/5/2.5 order, decluttered header,
> KAT emblem, readable market cards, icon rankings). Treat images here as
> historical generated previews only — live proof is https://8ie8ieengine.xyz
> on a real device, hard-refreshed.

No headless browser is available on the build machine (no chromium /
firefox / playwright), so these 1920px images are **generated
previews**: card/collection text parsed verbatim from the generated
portal (`website/index.html`) and drawn in the portal red/black style
by `tools/render-ui-snapshots.py`. Each image carries that label.
They are not proof of browser rendering — DeWayn's phone playthrough
is the visual proof for the live portal.

- `inventory-7-chains.png` — Multi-Chain Inventory, 7 chains incl.
  Robinhood Chain (EXPLORATION ONLY, not deployed), all UNKNOWN.
- `collections.png` — Marketplace lion collectibles (NOT LISTED /
  NOT INSCRIBED / MODEL PENDING) + Ordinals Markets honest-empty.

Regenerate after a portal rebuild: `python3 tools/render-ui-snapshots.py`
(also copies to `~/workspace/kat-ui-snapshots-2026-12-13/`).
