# Deployment Guide
Static portal: serve repo root over HTTPS (portal/index.html imports ../src/*.js). Configure read-only gateway: portal/?bridge=https://<gateway>&chain=markets. Gateway must proxy only the verified bridge GET routes, with CORS, rate limiting, CSP, no RPC credentials exposed. Inscription: inscription/kat-five-guardians.html single file. Domain: 8ie8ieengine.xyz per DeWayn; no domain purchased/configured in this run. Do not deploy against mainnet claims; environment is regtest until verified otherwise.

## Website: 8ie8ieengine.xyz (built 2026-12-12, not yet deployed)
Static site in `website/` (index.html + inscription.html), no build step.
Deploy steps (DeWayn executes DNS/hosting; agents do not configure DNS or purchase):
1. Pick any static host (GitHub Pages, Netlify, Cloudflare Pages, Vercel static, or plain nginx/S3).
2. Publish the contents of `website/` as the site root.
3. In the domain registrar/DNS for 8ie8ieengine.xyz, point apex + www to the host per its instructions (A/ALIAS or CNAME records the host provides).
4. Enable HTTPS on the host; force HTTPS redirect.
5. Optional live status: set `KAT_GATEWAY` in website/index.html to the approved HTTPS read-only gateway URL once deployed (see PHASE3-GATEWAY-RUNBOOK.md). Until then status stays UNKNOWN/UNVERIFIED by design.
6. Verify: page loads on phone Safari, inscription viewer fuses/reverses, status line honest.

## GitHub Pages route (chosen 2026-12-12)
`docs/` is a GENERATED copy of `website/` — `node tools/build-website.mjs`
syncs it byte-identical; never hand-edit `docs/`. One exception:
`docs/CNAME`, which GitHub writes itself when the custom domain is set —
never delete or overwrite it in a push, or the domain disconnects.
1. Repo Settings > Pages > Source: Deploy from a branch, main, /docs, Save.
   Live at https://rtbnxh.github.io/KAT-Five-Guardians/ (first build ~1 min).
2. Custom domain, same Pages screen: enter `8ie8ieengine.xyz`, Save
   (GitHub commits `docs/CNAME` — pull it into the local copy after).
3. At the DNS provider for 8ie8ieengine.xyz:
   - Four A records, host `@`: 185.199.108.153, 185.199.109.153,
     185.199.110.153, 185.199.111.153 (remove any default/parked A record).
   - One CNAME, host `www`, target `rtbnxh.github.io` (no repo path).
   - No wildcard records; extra A/AAAA/CNAME can block HTTPS setup.
4. Back in Settings > Pages, once the DNS check passes, tick Enforce HTTPS.
   DNS can take up to 24 h to propagate, usually far less.
