# Portal gateway failover / cross-check (2026-12-29)

Testnet only — mainnet not live. Merged 221107ca, live multi-gateway
2026-12-29; F11 hardening merged in Phase A (PR #5/#6).

## Gateways
- gateway1 (primary, AWS): https://gateway.8ie8ieengine.xyz — no witness endpoint yet
- gateway2 (RAK Node1, read-only): https://gateway2.8ie8ieengine.xyz
  witness pubkey `de61b69009e0e3f63ff15b90df22b7123809be73f6abbbaa4560f1370a4d8433`
- gateway3 (RAK Node2, read-only): https://gateway3.8ie8ieengine.xyz
  witness pubkey `2892389f35abb4155dd6484aef5769717d84e735661a14166df53c9520164992`

RAK indexer parity is incomplete (440 vs 943 inscriptions at install).
Non-primary reads are labeled DEGRADED PARITY, never complete.

## What `website/gateway-failover.js` does
- Probes `/status` on all three (3s timeout) + `/witness` on RAKs.
- Verifies Ed25519 canonical-JSON signed tip against pinned pubkey,
  chain=test, genesis, gateway name, expiry. Browsers without
  WebCrypto Ed25519 get an honest UNVERIFIED label — never faked.
- Cross-check badge (KAT-2026-069, exact reason always shown):
  CROSS-CHECKED = primary + every configured secondary witness
  VERIFIED and agreeing; PARTIAL = primary + some but not all
  secondaries verified (e.g. gateway2 down with its exact fetch
  error, gateway3 verified — buy/broadcast allowed on that one
  verified cross-check, never labeled full agreement); DEGRADED
  = no qualifying secondary / primary down or lagging /
  disagreement / stale / tampered witness, buy/broadcast
  blocked. The primary node's P2P peer count is shown separately
  from the gateway count — peers are node connections, not
  gateways. A passing state past witness expiry or >180s old
  renders DEGRADED with the exact stale/expired reason.

## F11 hardening (2026-12-29 audit, this branch)
Audit finding: the witness was stored but never compared with
/status or the primary, and UNVERIFIED / witness-fetch-failure
still unblocked buy/broadcast. Now unblock requires ALL of:
- Secondary witness VERIFIED Ed25519 (pinned pubkey), unexpired
  (numeric observedAt/expiresAt required), chain=test, genesis
  correct, well-formed height/bestHash, 64-byte sig.
- Signed witness height/hash EXACTLY equals that gateway's /status
  height/hash (binds status answers to the signed tip + genesis).
- Primary /status fully valid: numeric height, 64-hex bestHash,
  genesisHash == KAT genesis, indexer lag known and <= 5.
  Malformed/null fields on ANY status invalidate that probe.
- Height gap primary vs qualifying secondary <= 5 (stale primary
  blocks), same-height hash equal, and different-height tips only
  with ancestry proven by the signed witness headerHex when the
  secondary is exactly primary+1 (SHA256d(header) == signed
  bestHash and header prev-hash == primary tip; RAK /block/<h>
  verified 404 live on gateway2/3 2026-12-29, so the lookup path
  alone blocked every secondary-ahead window), else by a
  /block/<lowerHeight> hash lookup on the higher gateway
  (fallback: primary /block/<witnessHash>). Lookup/header
  failure or mismatch = blocked (fail-closed, documented).
  Secondary ahead by >1 still needs lookup/equalisation.
- UNVERIFIED, witness fetch failure, INVALID, expired, stale
  probe state (>180s or past witness expiry at assert time), and
  disagreement all block `assertCanBuyBroadcast` AND the fetch
  broadcast guard. At least one qualifying secondary is required;
  a second secondary failing its witness does not veto a verified
  agreement, but a valid-status disagreement does.
- Broadcast guard installs immediately at script load (not
  DOMContentLoaded) and recognises fetch(Request) objects.
  F22: a passing agreement older than 30s is re-probed
  immediately before broadcast (poll-race disagreement blocks),
  and an XHR POST to /api/tx/broadcast asserts on the cached
  state and throws before send (no XHR broadcast sites today).

## Broadcast-path audit (2026-12-29)
Every POST /api/tx/broadcast site in portal sources, all via the
guarded global fetch:
- src/markets-ui.js buyListing (also assertCanBuyBroadcast first)
- tools/build-website.mjs inline: wallet send, rune send,
  forge broadcast() (also assert first)
- src/explorer-ui.js raw-tx broadcast button
- website/nft-market.html standalone storefront: WAS A BYPASS
  (stale generated page, no failover script, no assert). Fixed in
  this branch: gateway-failover.js inlined verbatim by
  tools/build-nft-market.mjs before markets-ui, page regenerated
  (website + docs copies), check-nft-market asserts both verbatim.
No other broadcast sites in src/, website/ (incl. tv/paper-wallet/
prototype/engines/d/p), or portal/. tv.html POSTs are pair/presence
only. Remaining bypass surface: code that captured the original
fetch before gateway-failover.js loads, WebSocket transport
(none used for broadcast today; XHR is now gated), and any future
page that posts broadcast without loading the gate.
- `readWithFailover(path, fetch)` for idempotent GETs
  (status/inscriptions/domains/katlas/search where endpoints exist),
  returning `{data, source, degradedParity, label}`.
- Self-injects `#gw-failover-badge` after `#gw-trust`, polls 60s,
  exposes `window.__katGatewayFailover`.

## Integration (wired 2026-12-29)
- `website/index.html` + `docs/index.html` load
  `<script src="gateway-failover.js?v=2026-12-29-069"></script>`
  before `</body>`. KAT-2026-069: root CSP `script-src` was
  `'unsafe-inline'` only (no `'self'`), so browsers blocked this
  same-origin script and the badge/guard never ran live; it is
  now `script-src 'self' 'unsafe-inline'` (build fails if that
  regresses; check-site + tests pin it), cache-bust query above.
  (build source: spliceGenerated GATEWAY FAILOVER JS in
  tools/build-website.mjs; docs/gateway-failover.js added to the
  docs sibling-copy list).
- `buyListing` (src/markets-ui.js) and forge `broadcast(gw,r,phase)`
  (tools/build-website.mjs inline) call
  `KatGatewayFailover.assertCanBuyBroadcast(window.__katGatewayFailover)`
  fail-closed at the top.
- Broadcast guard: gateway-failover.js wraps fetch; every POST to
  /api/tx/broadcast (all portal sites, audit above) is blocked
  with synthetic 403 {ok:false,error} unless cross-check passes.
- gw-trust strip + live sweep read the failover badge/reason;
  __katGatewayTrust.mode is cross-checked / partial / degraded /
  pending (no single-gateway mode), with badge, reason, partial
  and p2pPeers fields; independentCrossCheck follows the
  failover state. tests/gateway-trust.mjs pins this.

## Tests
`node tests/gateway-failover.mjs` — 35 offline checks: the original
14 plus F11 regressions (witness != status height/hash, witness
fetch failure + guard 403, UNVERIFIED, expired/missing-expiry,
tampered via probeAll, malformed/null height/hash/genesis/lag,
stale primary, ancestry proven/mismatch/404, state expiry/staleness
re-block, Request-object guard, agree pass) plus Phase A checks
(signed-header ancestry with /block 404 + mismatch, >30s
broadcast re-probe race, XHR guard) plus KAT-2026-069 checks
(full CROSS-CHECKED, gateway2-down PARTIAL via crossCheck and
probeAll, DEGRADED exact reasons for down/tampered/expired,
stale-badge flip, CSP 'self' + cache-bust + no stale
single-gateway strings in website+docs index).

## Limitations
- Primary has no witness: cross-check is secondary-signed tip vs
  primary status (genesis-checked), not primary-signed.
- RAK /block/<height> verified 404 live on gateway2/3
  (2026-12-29, h4711; gateway1 /block 200). Secondary-ahead-by-1
  ancestry now proves from the signed witness header; ahead by
  >1 (or primary-ahead with a failed gateway1 lookup) blocks
  until heights equalise — fail-closed by design. Serving
  /block on the RAK gateways remains a Phase C item.
- Browsers without WebCrypto Ed25519 can no longer buy/broadcast
  (UNVERIFIED blocks). That is the F11 fix, not a bug; Ivan/AIM
  call before merge.
- Secondary /status genesisHash is enforced when present; when
  absent, genesis is proven via the signed witness bound to the
  status tip. Primary /status genesisHash is always required.
- Full suite / check-site / gateway-trust / check-nft-market
  rerun sandboxed before merge (they read the generated portal
  index); counts recorded in the merge commit / PR update.
