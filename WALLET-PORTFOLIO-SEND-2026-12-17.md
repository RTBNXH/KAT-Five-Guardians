# Wallet Portfolio + Send/Receive — 2026-12-17

Testnet only. Testnet coins have no value. Mainnet NO-GO.

## What changed
- Portal Connect (connected) opens **Wallet Portfolio**: live balance,
  spendable, UTXO/inscription counts, Assets/Inscriptions/Runes/Activity
  tabs, Receive (full address, copy, faucet claim), Send (review →
  sign → broadcast), protected-UTXO line, FORGE fee recipient panel.
- Plain Send = packet v3, tkat1p only, mainnet rejected, protected
  (inscription/rune/locked) + immature coinbase inputs never spent,
  exact fee, change back to signer (vault-enforced), 10-min expiry.
- Web wallet: real ephemeral testnet Taproot key in page memory,
  receive + send in portal, dies on reload/disconnect, no seed import,
  cannot FORGE.
- Extension/desktop/Android UI: Portfolio tabs + two-step Send
  (prepare shows exact summary, nothing signs; confirm signs+broadcasts).
  Desktop-connected portal mode is portfolio/receive only — Send in
  the desktop app (honest label in UI).
- FORGE fee recipient pinned in wallet for inscribe + etch
  (tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj);
  gateway mismatch = FORGE refuses; profile badges "YOU are the FORGE
  fee recipient" only when connected wallet matches. A web page cannot
  redirect fees.
- Gateway: address view marks protected/spendable UTXOs + activity;
  broadcast relay accepts wallet-shell origins (still cannot sign);
  faucet claim stays exact-portal-origin only.

## Tests (all run 2026-12-17 late)
- Portal: tests/run.mjs 134 passed; website/check-site.mjs 160 ok;
  forge-signing, forge-fees, inscription-indexer, rune-indexer,
  runestone, explorer-gateway 14/14, faucet-proxy 10/10.
- Wallet: forge-psbt 11, forge-inscription 6, forge-runes 6,
  gateway-balance PASS, new transfer-send 13 (added to npm test).
- Portal build 477,191 B, website/docs/lite byte-identical, CNAME untouched.
- Live gateway read-only check: chain=test, height 189, peers 2,
  indexer synced. Portal https://8ie8ieengine.xyz 200.

## Packages
- Extension zip: katordinals-wallet/dist/katordinals-wallet-extension.zip
  sha256 740cc2cf04033da90e862d93f2599987037c822aeb0e1ea6ce2eb9681604a477
  (transfer.js + icons verified inside zip)
- Android debug APK rebuilt: katordinals-wallet/android/dist/
  katordinals-wallet-0.4.0-debug.apk sha256
  1573c398a822c4fe5baaa6d23d0202ad00a26c76e9c84de1d08df0bbfaa9f79e
  (transfer.js verified inside APK; debug-signed, not Play Store)
- KAT app v31: rtbnxh-chain/kat-desktop-seed/KAT-TESTNET-APP-v31.zip
  40,744,108 B, sha256
  b644f7d78fe3a426f9a19c46114036ae032e694024dc500779df8b52fd9ca371
  fresh-extract audit 42/42 checksums OK. v30 zip is stale, do not send.

## NOT done / blocked (honest)
- Desktop Windows exe NOT rebuilt: mingw cross-linker gone after VM
  restart, apt cache empty. desktop/www is updated; exe is stale.
  Never ship bare exe — zip exe+WebView2Loader.dll when rebuilt.
- Nothing pushed/deployed: portal, wallet, gateway anchor all local.
  Live anchor gateway lacks activity/protected flags + wallet-origin
  broadcast until deployed; extension internal Send broadcast will
  honestly report signed-but-not-relayed until then.
- DeWayn's screen is proof: extension reload, portal portfolio,
  web wallet send-out-before-close, Android install, v31 Play.
