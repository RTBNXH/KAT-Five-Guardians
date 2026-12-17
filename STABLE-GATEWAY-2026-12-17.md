# Stable KAT gateway — stop tunnel-link churn (2026-12-17)

## Problem (proven today)
Quick tunnels (`*.trycloudflare.com`) get a new random hostname on every
restart. The portal hardcodes that hostname twice (`KAT_GATEWAY` + CSP
`connect-src` exact origin), so every restart = portal rebuild + push +
Pages propagation + browser-cache wait, and the KATORDINALS extension
discovers the gateway by parsing `KAT_GATEWAY` out of the portal HTML.
Four hostnames in one day (2026-12-17) broke live status each time.
This is a naming problem, not a gateway problem: the gateway itself
(chain=test, read-only, faucet-claim proxy, exact-Origin gates) is fine.

## Recommended: named Cloudflare Tunnel on our own domain (free, no spend)
One permanent hostname: **`https://gateway.8ie8ieengine.xyz`**.

- Cloudflare Tunnel (named, not quick) is free on the Cloudflare free plan.
  `cloudflared` on DeWayn's desktop runs with a tunnel token; the hostname
  never changes across restarts, reboots, or app versions.
- Portal change is one-time: `KAT_GATEWAY="https://gateway.8ie8ieengine.xyz"`,
  CSP exact origin follows automatically via `tools/build-website.mjs`.
  After that, tunnel restarts need **zero** portal pushes.
- Extension change is one-time: `extension/src/gateway.js` currently only
  accepts `*.trycloudflare.com`; allow exact `gateway.8ie8ieengine.xyz`
  (keep trycloudflare as fallback during transition), manifest
  `host_permissions`/CSP add `https://gateway.8ie8ieengine.xyz/*`.
- Gateway CORS/Origin gates unchanged (portal exact origin for faucet
  claim; extension read-only GET). RPC/faucet stay loopback-only; tunnel
  exposes only the gateway port, same as today.
- The tunnel token is a secret: it lives only on DeWayn's desktop
  (app config / `%USERPROFILE%\.kat-testnet`), never in the repo, portal,
  or chat. Anyone with the token could impersonate the gateway hostname,
  so treat it like a password; it can be rotated in the dashboard.

### What DeWayn must do (his accounts, one time, ~10 min)
1. Free Cloudflare account (if none) → Zero Trust → Networks → Tunnels →
   Create tunnel (Cloudflared) → name `kat-testnet` → copy the install
   token command it shows (do not paste the token in chat).
2. Public hostname: subdomain `gateway`, domain `8ie8ieengine.xyz`,
   service `http://localhost:<gateway-port>` (port from the v23 app).
   - If `8ie8ieengine.xyz` DNS is not on Cloudflare, Cloudflare will ask
     to move nameservers, OR the dashboard shows a CNAME target
     (`<tunnel-id>.cfargotunnel.com`) to add at the current DNS host
     (Unstoppable, where the Pages A/CNAME records were added).
     Adding one CNAME record there is the no-nameserver-move path;
     verify which the dashboard offers before changing nameservers —
     moving nameservers means re-creating the GitHub Pages A records +
     www CNAME in Cloudflare, doable but must not break the portal.
3. Tell A.I.M. "tunnel created" (no token). A.I.M. then: one-time portal
   re-wire to `gateway.8ie8ieengine.xyz`, extension allowlist update,
   app v24 runs `cloudflared tunnel run --token <stored locally>` instead
   of quick tunnel, public-link strip shows the permanent hostname.

No spend: free plan tunnel + domain already owned. Do not buy anything.

## Alternatives considered
- **Tailscale Funnel** — stable `*.ts.net` hostname, free personal tier,
  but adds a second account/agent on the desktop, hostname is tied to the
  device name, and Funnel availability/ports are more constrained.
  Workable backup if Cloudflare DNS path blocks.
- **ngrok static domain** — stable hostname, but account + authtoken and
  free-tier limits; another vendor in the path for no gain over Cloudflare.
- **Portal runtime config (`gateway.json`)** — portal fetches same-origin
  config + CSP `https://*.trycloudflare.com` wildcard. Re-wire becomes a
  1-line file push instead of a 403 KB rebuild, but still a push per
  restart, widens CSP to any trycloudflare host, and the desktop would
  need a GitHub token to self-update (token on desktop = risk). Interim
  only if named tunnel is refused; not recommended.
- **Direct port-forward + dynamic DNS** — exposes the gateway port on the
  home IP, no TLS hostname of our own, ISP/IP churn. Rejected: tunnel
  keeps RPC/faucet loopback and home IP unexposed.

## Until then
Quick-tunnel flow stays: app Play → paste public link → A.I.M. re-wires
portal (KAT_GATEWAY + CSP) → push → verify live md5. Height/faucet
claims are only claimed from a verified `/status` or DeWayn's screen.
Mainnet NO-GO unchanged; testnet coins have no value.
