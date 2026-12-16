# TESTNET lock + local gateway — 2026-12-16

Status: DONE locally, NOT pushed. Public gateway NOT live — needs host, TLS,
auth/abuse controls, persistent indexer, seeds, premine lock (Item 2), audit.
Local proof is regtest-labelled; no shared/public testnet claimed. Mainnet NO-GO.

## Portal (index.html)
- Visible banner: TESTNET · KAT Testnet (kat:testnet) locked · tkat1… · no
  mainnet, no real funds. Chain select only kat:testnet; kat:mainnet and
  kat:regtest rejected pre-request. Extension/desktop accounts tkat1 only,
  network must be testnet; legacy mainnet-address-only clears session.
- Web ephemeral account tkat1testweb…; faucet tkat1 only.
- website/docs/lite byte-identical md5 d1aaba073c47e18dd68ecfb6f76ecebe, 377,296 B.
- Tests: run.mjs 134 passed, check-site ok, ui-navigation exit 0.

## Wallet extension/desktop/web
- Default KAT Testnet tkat1; katMain removed from derivation, popup options,
  prefs (stored katMain coerced+rewritten to katTest), create/import/set
  reject katMain. Explicit regtest remains in wallet for local dev; portal
  rejects it. Separated-state note in UI. Desktop connect rejects kat1.
- Shell www rebuilt (desktop/www, android/www).
- Tests: wallet npm test exit 0, sandbox-verify 29/29, portal-integration 4/4.
- Residuals: Rust desktop change uncompiled (no cargo here); stale generated
  android assets/native-shell copies refresh on cap sync/APK rebuild;
  guardians src/faucet.js library still accepts kat1/bcrt1 (portal faucet
  tkat1-only) — decision flagged.

## Local read-only gateway/indexer
Files: tools/testnet-gateway.mjs, tools/testnet-gateway.test.mjs (6/6).
Loopback bind hardcoded, GET only, exact Origin allowlist
(rtbnxh.github.io, 8ie8ieengine.xyz; local origin opt-in), rate limit,
RPC loopback + read-only method allowlist, cookie/env creds never exposed,
in-memory block-scan indexer (UTXO/address/tx), fail-closed 502 unsynced,
scan cap refuses rather than lies. Security scan PASS 171 files 0 findings.

Regtest proof (static katd build-kat/bin/bitcoind): height 5, best
3f4b1576f093d0c766d538ec39388cc3fbea20ff31f9292a2797b2fdbc13014c, peers 0,
indexer synced; /tx/1fce73ef…51ba coinbase 12.375 KAT; address balance
210,061.875 KAT incl. block-1 210,000 premine capture — confirms premine
lock required before any shared chain. Negatives: evil Origin 403, POST 405,
bad txid 400, unknown 404. Nodes/gateway cleaned up.

Run locally:
  KAT_GATEWAY_PORT=18787 KAT_RPC_URL=http://127.0.0.1:<rpcport> \
  KAT_RPC_COOKIE_FILE=<datadir>/regtest/.cookie \
  KAT_GATEWAY_ALLOW_LOCAL_ORIGIN=1 node tools/testnet-gateway.mjs

## Verification checklist
[ ] Portal banner TESTNET, chain kat:testnet only, pill tkat1
[ ] Extension/desktop default KAT Testnet, no mainnet option, kat1 rejected
[ ] Gateway /health /status network matches node, height/hash match RPC
[ ] Evil origin 403, POST 405, no RPC creds in responses/logs
[ ] Balance/address from gateway matches indexer scan; UNKNOWN if unsynced
[ ] Mainnet not targeted: no kat1, no mainnet RPC, no real funds

## Rollback
Portal/wallet: revert build-website.mjs + wallet network changes, rebuild
(node tools/build-website.mjs; wallet tools/build-shell-www.mjs), retest,
push only on DeWayn approval. Gateway: stop process; it is read-only and
holds no keys/state beyond in-memory index. No chain/premine state changed.
