# FORGE Inscription Indexer Read-Back — 2026-12-17 (part C)

Implements the indexer half of FORGE inscribe. The portal/wallet
reveal builder landed later 2026-12-17 (authorized testnet
workflow); a funding confirmation is still never presented as
inscribed — only a confirmed reveal is. This indexer reads back any
real commit/reveal inscription that reaches a block, whoever
built it. No mainnet, no ord binary, no `--index-sats`.

## What was built (both gateway copies, identical logic)

- `rtbnxh-chain/kat-desktop-seed/KAT-TESTNET-APP-v26/gateway/testnet-gateway.mjs`
  (SHA256SUMS.txt updated; the v26 **zip is stale** — repackage
  before shipping, e.g. as v27)
- `kat-five-guardians/tools/testnet-gateway.mjs`

`BlockIndexer` now parses ord envelopes from taproot script-path
witnesses in the blocks it already scans (`getblock` verbosity 2
`txinwitness`): `OP_FALSE OP_IF "ord" <tag> <value>… OP_0
<body chunks…> OP_ENDIF`, tag 1 = content-type. Only
`witness_v1_taproot` prevouts count (ord rule; P2WSH envelope
bytes are ignored). Malformed/truncated envelopes are skipped,
never half-indexed. Record: id `<reveal txid>i<index>`,
content-type, size, SHA-256, height/block, content bytes
(in-memory like the rest of the alpha indexer; >1 MiB bodies
keep metadata only, `contentOversized`).

Owner/location follow the inscribed sat (first sat of the reveal
input) through later spends by sat-offset accounting over
input/output values. No-address/OP_RETURN output = `burned`,
offset past total output value = `lostToFee`; owner is `null`
in both. On testnet the owner is the node's `tkat1p…` address;
regtest reports `bcrt1p…` (regtest HRP).

## Routes (read-only, same Origin gate as /block|/tx|/address,
## 502 until indexer synced)

- `GET /inscription/<txid>i<n>` — JSON metadata + `contentBase64`
- `GET /inscription/<txid>i<n>/content` — raw bytes, exact
  content-type only when bare `type/subtype` (else octet-stream),
  `Content-Security-Policy: sandbox`, `x-kat-content-sha256`
- `GET /address/<address>/inscriptions` — owned inscriptions
- `GET /address/<address>` now also carries `inscriptionCount`
  + `inscriptions` (additive; balance shape unchanged otherwise)

## Tests

- `kat-desktop-seed/KAT-FORGE-inscription-indexer.test.mjs` and
  `kat-five-guardians/tests/inscription-indexer.mjs` — same suite
  run against **both** gateway copies: parser (chunked body,
  62,248 B, truncated/non-ord rejected), reveal indexing, owner
  = postage address, transfer sat-tracking (inscription as second
  input), burn, P2WSH ignored, HTTP routes + origin refusal.
  PASS both copies.
- Existing suites still pass: v26 gateway test, guardians
  `node --test tools/testnet-gateway.test.mjs` (17/17).

## Regtest proof (real commit/reveal, local katd)

`kat-desktop-seed/KAT-FORGE-inscription-regtest-proof.mjs`,
evidence `KAT-FORGE-INSCRIPTION-REGTEST-PROOF.json` — PASS.
Ephemeral in-memory keys (BIP340/341/342 implemented in the
harness), every tx broadcast only through the v26 gateway
`POST /api/tx/broadcast` (exact portal Origin), mined on local
regtest katd (build-kat bitcoind), read back via the indexer
routes with exact byte/SHA-256 equality asserted:

- small `text/plain` 65 B — inscription
  `87f5ec84…aa161i0`, height 103, sha256 `e167b7a1…c9a`
- 62,248 B `text/html` at Audio Studio One **size** — inscription
  `f4e55df1…ef9i0`, height 105, sha256 `bbcce072…366`.
  Honest limit: deterministic synthetic bytes; the real Audio
  Studio One file is not in this repo, so its exact bytes were
  **not** inscribed or claimed.
- `/address/<owner>/inscriptions` listed both; key-path transfer
  of the small inscription moved owner to the new address
  (tx `479a3e1e…4c4`, height 106).

Regtest txids are disposable-chain evidence only — nothing here
is on testnet or mainnet yet. Live order unchanged: repackage
desktop app, Play + fresh public link, funded `tkat1p` reveal
from the wallet/portal builder part, then read back
`/inscription/<id>` on the live gateway. His screen is proof.
Mainnet NO-GO: outside audit + DeWayn go-ahead.
