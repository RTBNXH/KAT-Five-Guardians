# Security Audit — 2026-12-12

Scope: portal `website/` + `docs/` (GitHub Pages), prototype v2.1, `src/` engines/loader,
`data/` metadata, `tools/`, repo files. Per DeWayn: leak / crack / protected / secure.
**Honest limit: nothing is "unhackable."** This audit found and fixed the issues below;
residual risks remain, and the outside third-party audit still gates mainnet/real funds.

## Fixed in this audit

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High | Prototype `ui()` interpolated metadata name/role/part into `innerHTML` — XSS sink if metadata ever attacker-controlled | Generated safe-DOM replacement in `tools/build-prototype.mjs`; build refuses if `innerHTML` remains |
| 2 | Medium | Prototype had **no CSP** | Generated CSP meta: `default-src 'none'`, inline script/style only, `connect-src 'none'`, `form-action 'none'` |
| 3 | Medium | Prototype `postMessage` focus handler accepted any origin | Same-origin check (`e.origin !== location.origin` rejected) |
| 4 | Medium | Portal auto-loaded Babylon from jsDelivr CDN, pinned 6.49.0 but **no SRI**, and the loaded code was unused | Auto-load removed; Tier C loads only behind explicit action + SRI when glTF models exist |
| 5 | Low | Website gateway fetch: HTTPS-only but private hosts allowed, credentials default | Private/local host rejection, `credentials:"omit"`, `referrerPolicy:"no-referrer"` (generated in build-website) |
| 6 | Low | Website CSP missing object/form lockdown | `object-src 'none'; form-action 'self'` added (generated) |

## Verified clean

- **Secrets/leaks:** no API keys, tokens, passwords, seed phrases, private keys, or personal
  data in repo/portal/docs. Only hits are warnings ("never enter a seed phrase") and
  runbook notes that node credentials stay server-side.
- **XSS:** portal/detail/viewer use `createElement`/`textContent`; no `eval`,
  `document.write`, `new Function`, iframe, or srcdoc in portal. Hash routes are
  regex-allowlisted (`[a-z]`, `[a-z0-9-]`).
- **External requests/trackers:** portal's only external link is the GitHub repo;
  no analytics/trackers/fonts. `KAT_GATEWAY=null` — no fetch happens by default.
- **Wallet/signing:** Connect is honest UNAVAILABLE/NOT_AUTHORIZED, no wallet requested,
  seed-phrase warning shown. Forge prepare-only, signing NOT_AUTHORIZED, no broadcast.
- **Uploads:** file inputs read name/size locally only, nothing uploaded, 65 KB cap warning.
- **Gateway trust (src/adapter):** production mode requires HTTPS + host/chain allowlists,
  rejects private hosts; `?bridge=` is local-dev/unverified only, labeled as such.
- **Metadata loader:** strict unknown-key rejection except inside `extensions`,
  PART_BINDING, socket/order cross-checks; canonical hash unchanged
  `535e8a535a3419517e08af5d518100c8b73e3ccef2bf0312944189ed9ef0298f`.
- **Pages exposure:** `docs/` contains only index/inscription/prototype/emblem —
  no check-site/test files public. `docs/CNAME` preserved by build (never overwritten).
- **Boot guard:** early errors surface in status line; invalid metadata stops rendering.

## Residual risks (not fixed here)

- **Inline scripts:** single-file design requires `script-src 'unsafe-inline'`; CSP cannot
  stop injected inline script if a future XSS sink appears. Safe-DOM discipline + tests
  are the mitigation. A hosted build with external JS + hashes would tighten this.
- **GitHub Pages headers:** Pages cannot set custom security headers (HSTS, frame-ancestors,
  X-Content-Type-Options beyond defaults). Meta CSP is the ceiling until custom hosting.
- **Supply chain:** no npm dependencies in portal/prototype (good). Babylon, if ever
  enabled, needs SRI + pinned version.
- **Gateway:** when deployed, it must stay read-only, GET-only, rate-limited, and never
  expose node RPC/cookies. Signing workflow needs its own authorization design + audit.
- **Size/DoS:** portal 239 KB, prototype 44 KB — fine. Public gateway needs rate limits.
- **Chain/mainnet:** regtest only, mainnet not live, outside audit still required.
  This audit covers the website/viewer/metadata, not consensus code.

## Tests

Site check 135/135 (incl. 4 new security checks), tests 73/73 (incl. security audit test).
Builds deterministic/idempotent; docs byte-identical to website.
