# FORGE Signing Workflow — TESTNET ONLY (authorized by DeWayn 2026-12-17)

Supersedes "signing NOT_AUTHORIZED" for FORGE inscribe
commit/reveal funding only. Marketplace, delegate/gallery/
multi-mint, message signing, mainnet remain unauthorized. No
simulation: every state is a real result or an honest refusal.

## ONE reconciled contract (integration audit 2026-12-17)

Three builds disagreed; **wallet packet v2** is authoritative
(`katordinals-wallet/extension/src/psbt-packet.js` +
`forge-psbt.js`), the portal was rewritten to it, gateway v26
broadcast already matched. The portal's v1 packet
(`forge:{kind,payloadBase64,…}`) and `{signedTxHex}`/`{signedTxs}`
returns are **retired** — they now yield `WALLET_NO_SIGNED_TX`,
nothing broadcast.

```
portal ──kat_signPsbt {packet v2}──▶ wallet popup approval
portal ◀──{signedPsbtHex, txHex, txid, chainId:'kat-testnet',
           testnetOnly:true, sighashType}── wallet (never broadcasts)
portal ──POST /api/tx/broadcast {txHex}──▶ gateway (exact portal
           Origin, chain=test) ──▶ sendrawtransaction
portal ──GET /tx/<txid>──▶ gateway (confirmation polling)
```

## Flow (portal, `tools/build-website.mjs` → FORGE SIGNING JS)

1. **Prepare** — text/file/Audio SVG; payload capped **65,536 B**
   (`PAYLOAD_TOO_LARGE`; Audio Studio One 62,248 B fits), SHA-256
   shown, state `PREPARED` labelled `REVEAL_NOT_IMPLEMENTED`.
2. **Request signature** — gates fail-closed before any wallet
   request: etch → `RUNESTONE_NOT_IMPLEMENTED`, mint →
   `MINT_NOT_IMPLEMENTED`; exact origin
   `https://8ie8ieengine.xyz`|`https://rtbnxh.github.io`;
   extension account `tkat1p…` (`kat1…` → `MAINNET_REJECTED`,
   `tkat1q…` → `WALLET_ADDRESS_NOT_TAPROOT`); verified
   `window.cat`; HTTPS gateway in CSP; `/status` chain exactly
   `test`, broadcast not disabled (`broadcast:false` v26 /
   `txBroadcast:false` legacy both honored), `/block/0` = pinned
   genesis `0000000009997312…f4d878`; spendable UTXOs from
   `/address/<tkat1p>` (coinbase >100 confs); fee rate from
   `feeRateSatPerVb` or labelled 1 sat/vB floor (v26 sends none).
3. **Wallet approval** — packet v2, value conservation
   `inputs = outputs + feeSat`:

   ```json
   { "version": 2, "chainId": "kat-testnet", "sighashType": 0,
     "forge": { "action": "inscribe", "contentType": "text/html",
                "contentHash": "<payload sha256>",
                "name": "Audio Studio One", "destination": "tkat1p…" },
     "inputs":  [{ "txid": "…", "vout": 0, "amountSat": 123,
                   "address": "tkat1p…" }],
     "outputs": [{ "role": "destination", "address": "tkat1p…",
                   "amountSat": 16142 },
                 { "role": "change", "address": "tkat1p…",
                   "amountSat": 123 }],
     "feeSat": 500, "nonce": "…", "expiresAt": 0 }
   ```

   `contentType` bare `type/subtype` (params stripped); `name`
   sanitized or omitted. **Commit funding, honest:** destination
   is a commit/reveal **reserve to the signer's own tkat1p** =
   330 sat postage + reveal-fee estimate
   (`ceil(payloadBytes/4)+250` vB × rate); Audio Studio One at
   1 sat/vB = **16,142 sat**. Funding-tx fee is the small tx fee
   (500 floor), not payload vsize. Payload bytes never enter the
   packet; only `contentHash` binds them. Wallet validates
   (testnet, checksum tkat1p, ownership, sighash DEFAULT/ALL,
   dust, fee cap, ≤10 min expiry), popup shows full breakdown,
   approval returns `{signedPsbtHex, txHex, txid, …}`; reject →
   `USER_REJECTED`. Bridge polls the single-use decision; a bare
   `PENDING_USER_CONFIRMATION` at the portal broadcasts nothing.
4. **Broadcast** — shape/chain-checked `txHex`, POST exactly
   `{txHex}`. 5. **Poll** `/tx/<txid>` 15 s × 40 →
   `CONFIRMED` (labelled reveal-not-implemented) or honest
   `BROADCAST_UNCONFIRMED` (v26 indexer 404s until mined).

## Gateway (v26 desktop + `tools/testnet-gateway.mjs`)

`POST /api/tx/broadcast {txHex}` only: exact portal Origin
(extension/local/missing/lookalike → 403, no CORS echo), JSON
single-field hex size-capped (v26 10 B–200,000 B, 10/min/IP),
chain verified per call before the only write RPC
(`sendrawtransaction`, loopback; v26 allows test|regtest, portal
signs only against `test`), generic rejection (no upstream leak),
kill switch `KAT_BROADCAST_PUBLIC=0` (v26) /
`KAT_TX_BROADCAST_PUBLIC=0` (portal-repo). `/status` v26:
`broadcast` flag, no fee estimate; portal honors both shapes.

## Tests

- `node tests/forge-signing.mjs` — AS1 62,248 B packet asserted
  field-by-field (reserve 16,142, fee 500); **real wallet
  validator + Taproot signer integration** (portal broadcasts
  exactly the wallet txHex); cap/kat1/tkat1q/origin/chain/
  broadcast gates; legacy/simulated/pending broadcast nothing;
  `USER_REJECTED`; etch/mint refusal; content-type normalization.
- `node website/check-site.mjs` all ok; website/docs/lite
  byte-identical, 419,662 B under 420 KB cap; CSP unchanged.
- Wallet `node tests/forge-psbt.mjs` + full `npm test`.
- Gateway v26 test + `node --test tools/testnet-gateway.test.mjs`.

## Honest limits / still owed

- **Reveal/envelope NOT IMPLEMENTED** (no tapscript envelope,
  commit address, script-path signing, or ord indexer): the tx
  only funds the reserve UTXO; **no inscription exists, payload
  not on-chain**. Never present funding confirmation as inscribed.
- **Etch/mint NOT IMPLEMENTED** (no runestone encoder, name
  commitment, rune indexer); portal refuses pre-wallet. Wallet
  etch packet shape is ready for a future encoder.
- Live order: push/deploy portal → load updated extension (copy
  over loaded folder + Reload) → v26 app Play + fresh public link
  re-wired → funded tkat1p approves in popup. His screen is proof.
- Fee estimate may still be node-rejected (`BROADCAST_REJECTED`),
  shown as-is. Mainnet NO-GO: outside audit + DeWayn go-ahead.
