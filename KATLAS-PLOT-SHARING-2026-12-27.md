# KATLAS Plot + Domain Sharing — 2026-12-27

DeWayn's order (2026-12-27 11:45, scope added 11:47): sharing a
KATLAS plot — and a domain with a published website — must give
(1) a **QR code that actually scans** and lands on the thing, and
(2) a **short, neat share link** on his own domain (the portal's
hash links were, in his words, "long as fuck"). Domains also get
**rich link previews** (Open Graph / Twitter cards) when the link
is posted to Facebook / X / iMessage.

Two halves shipped differently, by design:

- **Client-side parts are LIVE** with this push (short links,
  share cards, QR codes).
- **The gateway preview endpoint is STAGED, NOT DEPLOYED** —
  built into the gateway source, proven locally against real
  domain records, and written into ONE combined anchor deploy
  batch with the Rare Sats gateway step (checklist at the end).
  It is not live until that deploy runs. Nothing below claims
  otherwise.

## The short-link scheme (his domain only, no shortener services)

| Thing | Short link | Lands on |
|---|---|---|
| KATLAS plot | `https://8ie8ieengine.xyz/p/?49995016` | `/#katlas/plot/49995016` |
| Domain + website | `https://8ie8ieengine.xyz/d/?killah.kat` | `/#domain/killah.kat/open` |

- `website/p/index.html` and `website/d/index.html` are tiny
  standalone redirect shims (2,805 B / 3,784 B, zero
  dependencies). They validate the input (plot: 1–8 digits,
  `< 100,000,000`; domain: the portal's own namespaces
  `kat|company|nexthustle|katordinals|enterprise`, no `--`) and
  `location.replace` onward, so the shim never sits in history.
  Bad input gets a branded "check the link" page, not a blank.
- The portal's own deep links did not change: `#katlas/plot/<n>`
  and `#domain/<name>/open` are exactly what the portal opens
  from its own UI, so the shim lands on the identical view.
- **Extension path:** citizens and inscriptions get their own
  one-letter prefixes later (`/c/?…`, `/i/?…`) — same shim
  pattern, same validation-then-replace shape, one new folder
  each. The prefix table lives in the shim sources and here;
  nothing about plots/domains needs to change when they land.

## Share cards

**Plot panel** (KATLAS → tap a plot): a **Share this plot**
button in the plot's action row opens a share card with the
short link in a selectable box, the QR code for that exact
link, a **Copy link** button (turns to **Copied ✓** for ~2.4 s,
plus a status line that names what happened), a native
**Share…** button only where `navigator.share` exists (its
success/cancel is reported in the same status line), and a
**Close** button. Opening/hiding/closing all report through the
panel's own status line — no silent clicks.

**Domain detail → Share tab:** the panel now leads with the
short link box + **Copy short link** button; the older full
portal link stays below it as the secondary "full portal link"
box. The Share button and the QR code now carry the **short**
link (before this wave the domain QR encoded the long hash
link). Copy feedback is the panel's existing
`Share link copied: <link>` status line.

**Deploy switch (honest staging):** the domain shim carries
`VIA_SHARE_ENDPOINT = false`. Today `/d/?killah.kat` routes
straight to the portal. In the same change that deploys the
gateway `/s/` endpoint (checklist below), the switch flips to
`true` and the shim routes via
`https://gateway.8ie8ieengine.xyz/s/killah.kat`. Links and QR
codes printed before the flip keep working — the switch only
changes where the shim's next hop points.

**Crawler mechanics, stated plainly:** a social crawler
fetching the `/d/?…` short link reads the *shim's* static tags
— it never runs the JS redirect — so the short link itself can
only ever show the shim's generic card. The URL that carries a
domain's real preview is the `/s/<domain>` URL itself. That is
why the deploy checklist also promotes the `/s/` URL to the
domain Share panel's primary link once the endpoint is live:
humans keep the neat `/d/` link, and anyone posting for reach
gets the preview-carrying one. (The shims ship no `og:image`
at all: the only candidate file 404s on Pages — see `/s/card`
below — and a broken image tag is worse than none.)

## QR approach — and one honest deviation from the brief

The brief asked for a compact QR encoder vendored as a separate
lazily-loaded file. **That file was not needed, and none was
added:** the built portal page already ships the qrcode-generator
encoder in-page — the domain Share panel and the wallet Receive
screen both draw QR codes with it today. Vendoring a second
encoder would have duplicated ~10 KB for zero new capability.
Instead, the domains block now exposes the encoder it already
had as `window.__katQr`, and the plot share card reuses it
(canvas, scale 6, quiet zone 4 — the same rendering the domain
QR has always used). If that encoder is ever unavailable, the
card shows a named fallback line instead of a blank box.
Marginal cost to the main page: the share-card code only.

**Size (DeWayn's standing site-weight rule):**

| | bytes |
|---|---|
| index.html before | 1,680,303 |
| index.html after | 1,686,057 (+5,754) |
| cap | 1,696,000 |
| headroom left | **9,943** |

## Proofs (his bar: "make sure you can actually scan it")

Browser proof `proof-share.mjs` — the local `docs/` build
(byte-identical to the pushed files) served under the real
origin against the real live gateway; QR pixels decoded with
jsQR. **18/18 checks passed:**

- `https://8ie8ieengine.xyz/p/?49995016` → routed to
  `#katlas/plot/49995016`; panel read-back: **Plot 49,995,016 ·
  X 5016 · Y 4999 · Owner = the town treasury
  `tkat1pgdhylxk09yusx3yv5v9nhlk675a4xzgfup2h4z6w27egdt4umsdssj5xez`
  · Build v1 (Town Hall)** — matching the town wave's own
  records (`assignments.json`: square plot 49995016, holder
  TREASURY, build townhall).
- **QR DECODE (plot): `https://8ie8ieengine.xyz/p/?49995016` —
  exact match to the share link.**
- Copy button: label changed to `Copied ✓`, status line
  confirmed, and `navigator.clipboard.readText()` returned the
  short link exactly.
- `https://8ie8ieengine.xyz/d/?killah.kat` → routed to
  `#domain/killah.kat/open` (the published-site view).
- **QR DECODE (domain): `https://8ie8ieengine.xyz/d/?killah.kat`
  — exact match.** Domain copy feedback:
  `Share link copied: https://8ie8ieengine.xyz/d/?killah.kat`.

Suites: `website/check-site.mjs` **225 ok / 0 FAIL** (5 new
sharing assertions); gateway tests **35/35** (3 new share
tests); `tests/katlas-ui.mjs` + all 6 other KATLAS suites PASS.

**Two pre-existing failures, NOT from this wave** (named per
the audit rule): `tests/run.mjs` stops at its repo-scan lint
with 6 `lint-innerhtml-assign` findings in
`src/nft-market-glue.js`, and `tests/katlas-trading.mjs` /
`tests/katlas-plot-ranking.mjs` throw
`TypeError: Cannot set properties of undefined (setting
'listingId')` at `src/markets-ui.js:698`
(`c.dataset.listingId=…`). Both files belong to this morning's
NFT-market build (modified 15:27/15:58 UTC); this wave touched
neither file. The suites covering this wave's changes are
green; the parent routes the sibling fixes.

## Rich previews — gateway `/s/` endpoint (STAGED)

Social crawlers don't run JS and don't read hash fragments, so
no portal URL can carry a preview. The gateway source
(`tools/testnet-gateway.mjs`) gains:

- `GET /s/<domain>` — a tiny crawler-readable HTML page:
  `og:title` = the domain name, `og:description` = the site's
  `<meta name="description">`, else its `<title>`, else its
  first text (≤200 chars), `og:image` per below,
  `twitter:card = summary_large_image`, then a human redirect
  (meta refresh + JS `location.replace`) to the portal view —
  `/#domain/<name>/open` when a site is published, else
  `/#domain/<name>`. The site's own HTML is **never** embedded
  (no stored-XSS surface); restrictive CSP on the page.
- `GET /s/<domain>/image` — the card image bytes. Extraction
  from the site's own content, in order: the site's declared
  `og:image` → first `<img src>` — `data:` bytes decoded and
  served (≤1 MB), an absolute http(s) image = 302 to it, a
  `/content/<id>` or bare inscription id = served from the
  indexer; an SVG site is its own image. No usable image →
  honest `404 NO_SITE_IMAGE`.
- `GET /s/card` — the fallback card: the KAT emblem
  (`website/kat-emblem.webp`, 12,056 B WebP) **embedded as
  base64 text in the gateway source**. Why: the portal origin
  has no standalone emblem file — GitHub Pages 404s
  `/kat-emblem.webp` (verified live 2026-12-27) because the
  repo push path is UTF-8-text-only. Embedding makes the
  fallback resolve the moment the gateway deploys.
- Contract matches the rest of the gateway: invalid name →
  `400 BAD_DOMAIN_NAME` like `/domain`; `/s/` sits behind the
  same synced-gate (503 until the indexer is synced) and the
  same rate limiter; bases overridable via
  `KAT_GATEWAY_SHARE_PORTAL_BASE` /
  `KAT_GATEWAY_SHARE_GATEWAY_BASE` for testing.

**Local proof** (`proof-share-gateway.mjs`, 14/14): the real
gateway booted with a stub indexer carrying the **real**
killah.kat + newhustle.enterprise records fetched from the
live gateway. killah.kat's site is canvas art with **no
`<img>`**, so its card honestly falls back:
`og:title = killah.kat`,
`og:description = "K.A.T. BLOCKCHAIN // PROTOCOL v4.0.9"`
(from the site's `<title>`),
`og:image = https://gateway.8ie8ieengine.xyz/s/card`, and
`/s/card` served bytes **byte-identical** to
`website/kat-emblem.webp`. A fixture domain with a `data:` GIF
proved the extraction path: `og:image` →
`/s/gifproof.kat/image`, which served the exact GIF bytes.

## Combined gateway deploy checklist (ONE anchor deploy)

Do these together, once, on DeWayn's go:

1. **Deploy the gateway source** with the `/s/` routes: build
   the anchor's flat layout from `tools/testnet-gateway.mjs`
   exactly as in `gateway-parser-deploy-2026-12-25/
   DEPLOY-2026-12-26.md` (repo gateway deploys with flattened
   imports to `/opt/kat-services/`, unit `kat-gateway.service`,
   local port 19887 behind Caddy), restart the unit, then
   verify from outside:
   `curl -s https://gateway.8ie8ieengine.xyz/s/killah.kat`
   shows the OG tags above, and
   `curl -sI https://gateway.8ie8ieengine.xyz/s/card` → 200
   `image/webp`.
2. **Flip the domain shim switch + promote the preview URL:**
   set `VIA_SHARE_ENDPOINT = true` in `website/d/index.html`
   and `docs/d/index.html` (both copies, byte-identical) so
   `/d/?<domain>` routes via `/s/<domain>` for humans, AND in
   the domain Share panel make the gateway `/s/<domain>` URL
   the primary share link (the `/d/` short link stays as the
   neat human link) — only the `/s/` URL itself carries the
   preview to crawlers (see "Crawler mechanics" above).
   Rebuild, re-run `website/check-site.mjs`, push, read back
   md5s. Old links/QRs keep working throughout.
3. **Rare Sats proxy** (from
   `~/workspace/rtbnxh-chain/rare-sats/docs/DEPLOYMENT.md`):
   ship `rare-sats/` (src + `data/index.json`) to the anchor,
   run `KAT_RARE_SATS_PORT=19931 node src/api.mjs` under its
   own systemd unit as a non-privileged user on loopback, and
   expose Caddy `gateway.8ie8ieengine.xyz/rare-sats-api/` →
   `127.0.0.1:19931`, GET-only, same rate-limit posture. Then
   set the portal rare-sats page's production API default to
   that path.
4. **Post-deploy spot checks:** post the killah.kat short link
   to a Facebook/X preview debugger (or just re-run
   `proof-share-gateway.mjs` against the live gateway base) —
   card shows the domain name + emblem (killah.kat) or the
   site's own first image (sites that have one); the Rare Sats
   page reads live API data instead of its snapshot.

## Files

- `website/p/index.html`, `docs/p/index.html` (new)
- `website/d/index.html`, `docs/d/index.html` (new)
- `src/katlas-ui.js` (plot share card + `window.__katQr` reuse)
- `tools/build-website.mjs` (share-card styles, domain short
  link + Share panel, shim sync)
- `tools/testnet-gateway.mjs` (`/s/` routes + helpers +
  embedded emblem card)
- `tools/testnet-gateway.test.mjs` (3 share tests)
- `tests/katlas-ui.mjs`, `website/check-site.mjs` (assertions)
- Proofs + records:
  `~/workspace/goals/own-bitcoin-fork/hidden_files/katlas-plot-sharing-2026-12-27/`
  (`proof-share.mjs`, `proof-share-gateway.mjs`, result JSONs,
  screenshots, fetched real domain records, sample share HTML)
