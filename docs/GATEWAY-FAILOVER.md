# Portal gateway failover / cross-check (2026-12-29)

Testnet only — mainnet not live. Branch/PR only; do not merge/deploy
until gateway2/3 public DNS + witness are verified live and Ivan/AIM
review the buy/broadcast gate behavior.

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
- Cross-check: same-height hash conflict or height gap > 5 =
  DISAGREE (red badge, buy/broadcast blocked). Primary down or
  primary indexer lag > 5 or no secondary answer = buy/broadcast
  blocked with reason. Agree + cross-check = allowed.
- `readWithFailover(path, fetch)` for idempotent GETs
  (status/inscriptions/domains/katlas/search where endpoints exist),
  returning `{data, source, degradedParity, label}`.
- Self-injects `#gw-failover-badge` after `#gw-trust`, polls 60s,
  exposes `window.__katGatewayFailover`.

## Integration (wired 2026-12-29)
- `website/index.html` + `docs/index.html` load
  `<script src="gateway-failover.js"></script>` before `</body>`
  (build source: spliceGenerated GATEWAY FAILOVER JS in
  tools/build-website.mjs; docs/gateway-failover.js added to the
  docs sibling-copy list).
- `buyListing` (src/markets-ui.js) and forge `broadcast(gw,r,phase)`
  (tools/build-website.mjs inline) call
  `KatGatewayFailover.assertCanBuyBroadcast(window.__katGatewayFailover)`
  fail-closed at the top.
- Broadcast guard: gateway-failover.js wraps fetch; every POST to
  /api/tx/broadcast (all 4 portal sites) is blocked with synthetic
  403 {ok:false,error} unless cross-check passes.
- gw-trust strip + live sweep now read multi-gateway cross-check /
  DEGRADED PARITY; __katGatewayTrust.independentCrossCheck follows
  the failover state. tests/gateway-trust.mjs updated to match.
- Generated index copies were mirrored by asserted text transforms,
  NOT by running tools/build-website.mjs; run the build + full
  suite before merge and confirm no drift.

## Tests
`node tests/gateway-failover.mjs` — 14 offline checks: canonical
JSON, witness verify/tamper/expiry/genesis/pubkey, agree, disagree
(hash + gap), lag block, single-source block, read failover degraded
label, mock probeAll, pinned pubkeys.

## Limitations
- DNS propagation for gateway2/3 was pending 2026-12-29; tunnels
  verified local only at authoring time.
- Primary has no witness: cross-check is secondary-signed tip vs
  primary status, not primary-signed.
- Different-height agreement does not prove header ancestry.
- Until gateway2/3 DNS propagates and a secondary answers, the
  gate blocks ALL buy/broadcast (single-source) — by design; Ivan
  review before merge/deploy.
- Existing repo test suite was not run against this branch by the
  author; run `tests/run.mjs` / check-site before merge.
