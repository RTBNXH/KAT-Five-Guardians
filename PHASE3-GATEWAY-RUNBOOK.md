# Phase 3 — Read-Only Gateway Deployment Runbook
Goal: one-step deployment when hosting is authorized. Nothing here is
deployed; no domain purchased/configured.

## Topology
KAT node (RPC localhost only) + ord (localhost) -> explorer bridge
(GET-only) -> TLS reverse proxy = public read-only gateway -> portal.
Node RPC and ord are never exposed directly.

## Requirements
- HTTPS only; portal production mode enforces HTTPS + host allowlist +
  chain allowlist and rejects private/local destinations
  (validateGatewayConfig, tested).
- Trusted genesis hash configured in portal/adapter; environment label
  shown only after verifyIdentity() NETWORK_VERIFIED.
- CSP: default-src 'self'; connect-src gateway origin only; no inline
  eval; inscription content sandboxed (bridge already sends
  `default-src 'none'; sandbox` + nosniff on /api/content).
- CORS: allow portal origin only, GET only.
- Rate limit per IP (bridge: 600/min) + proxy limit; cache status/ord
  briefly, never cache mempool.
- No admin RPC, no wallet methods, no signing/broadcast path at all.
- Secrets: node cookie/rpcpassword stay server-side in node files,
  never in frontend or repo.
- Logging: request path/status/latency only; no credentials.
- Health: /health + genesis check on deploy; fail closed to UNKNOWN.

## Deploy steps (when authorized)
1. Start node + ord + bridge with existing scripts on the host.
2. Put bridge behind TLS proxy on the approved host; set CORS origin.
3. Configure portal production gateway: host, chain allowlist,
   trusted genesis hash from node CLI `getblockhash 0`.
4. Run tools/phase3-proof.mjs against the gateway; expect
   NETWORK_VERIFIED + five HEALTHY guardians before announcing.

## Update 2026-12-13 — polling client ready, deployment still unauthorized
Locked sequence step 3 built the client side only: `src/gateway.js`
GatewayPoller + portal polling (30s, exponential backoff, STALE demotion
after 90s without success, honest UNKNOWN when KAT_GATEWAY=null, anomaly
feeds the non-consensus battle visual). Production config still requires
HTTPS + host/chain allowlists and rejects private/local destinations.
No hosting was purchased and nothing was deployed; the deploy steps above
still wait on DeWayn's hosting authorization. Provenance endpoint
contract: PROVENANCE-ENDPOINT-SPEC-2026-12-13.md (bridge side not built).

## Update 2026-12-13 (later) — provenance handler + calibration, still local

Bridge provenance handler built locally (src/provenance-bridge.js,
tools/bridge/provenance-server.mjs, 127.0.0.1 default, read-only,
rate/size limited) — deploy step 1 now includes it behind the TLS
proxy when hosting is authorized; nothing deployed yet. Polling
defaults regtest-calibrated: 15s poll, STALE after 45s
(THRESHOLD-CALIBRATION-2026-12-13.md).
