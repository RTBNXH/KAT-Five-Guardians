# UI snapshots — generated previews, not screenshots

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
