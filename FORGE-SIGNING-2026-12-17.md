# FORGE Signing Workflow — TESTNET ONLY (authorized by DeWayn 2026-12-17)

Supersedes "signing NOT_AUTHORIZED" for FORGE inscribe
commit/reveal only. Marketplace, delegate/gallery/
multi-mint, message signing, mainnet remain unauthorized. No
simulation: every state is a real result or an honest refusal.

## ONE reconciled contract (commit/reveal, 2026-12-17)

Wallet packet v2 is authoritative
(`katordinals-wallet/extension/src/psbt-packet.js` +
`forge-psbt.js` + `forge-inscription.js`). Inscribe is a real
two-transaction Ordinals commit/reveal. A phase-less
"reserve funding" inscribe is rejected (`PSBT_BAD_FORGE_PHASE`);
legacy v1/`{signedTxHex}` returns yield `WALLET_NO_SIGNED_TX`.

```
portal ──kat_signPsbt {packet v2, forge.phase:'commit',
         payloadBase64 (exact, <=65,536 B)}──▶ wallet
wallet: sha256(payload)==contentHash, builds tapscript envelope
        <internal> OP_CHECKSIG OP_FALSE OP_IF "ord" <01>
        <content-type> OP_0 <body chunks <=520 B> OP_ENDIF,
        derives P2TR script-path commit address (TapLeaf 0xc0 /
        TapTweak) from the user's internal key, verifies reserve
        = postage + exact reveal-vsize fee — BEFORE the popup,
        which shows the derived commit address
portal ◀──{signedPsbtHex, txHex, txid, phase:'commit',
           commitAddress, commitTxid, commitVout,
           commitAmountSat, …}── wallet (never broadcasts)
portal ──POST /api/tx/broadcast {txHex}──▶ gateway ──▶ node
portal polls /tx/<commit txid> to confirmation (resume-safe:
        COMMIT_UNCONFIRMED_REVEAL_PENDING, retry reveals only)
portal ──kat_signPsbt {forge.phase:'reveal', same payload,
         input = funded commit outpoint}──▶ wallet
wallet: re-derives commit address (must match input), BIP341
        script-path sighash, BIP340 sign with internal key
        (keys never leave wallet), witness [sig, script,
        control block], self-verifies signature
portal ◀──{…, phase:'reveal', inscriptionId: txid+'i0'}──
portal broadcasts reveal, polls: INSCRIBED_CONFIRMED only after
        reveal confirmation; otherwise
        REVEAL_BROADCAST_UNCONFIRMED (not claimed inscribed)
```

The site never supplies a commit address (commit output is
`{role:'commit', amountSat}` only) — it cannot substitute a
script/address it controls. Payload bytes travel portal→wallet
only (IPC cap for `kat_signPsbt` raised to 131,072 B; all other
methods stay 16,384 B); popup breakdown shows hash/size/commit
address, never payload bytes. Canonical approval bytes bind
sha256+length, not the base64.

## Flow (portal, `tools/build-website.mjs` → FORGE SIGNING JS)

1. **Prepare** — text/file/Audio SVG; payload capped **65,536 B**
   (`PAYLOAD_TOO_LARGE`; Audio Studio One 62,248 B fits), SHA-256
   shown, fee estimate + exact reserve shown, state `PREPARED`
   (not inscribed until reveal confirms).
2. **Commit request** — gates fail-closed before any wallet
   request: etch → `RUNESTONE_NOT_IMPLEMENTED`, mint →
   `MINT_NOT_IMPLEMENTED`; exact origin
   `https://8ie8ieengine.xyz`|`https://rtbnxh.github.io`;
   extension account `tkat1p…` (`kat1…` → `MAINNET_REJECTED`,
   `tkat1q…` → `WALLET_ADDRESS_NOT_TAPROOT`); verified
   `window.cat`; HTTPS gateway in CSP; `/status` chain exactly
   `test`, broadcast not disabled, `/block/0` = pinned genesis;
   spendable UTXOs from `/address/<tkat1p>` (coinbase >100
   confs); fee rate from the FORGE tier UI (Economy 1 / Normal 2
   / Fast 5 / Custom sat/vB, size-based, no flat tax).
   Exact reveal vsize mirrors wallet envelope accounting:
   AS1 text/html = **15,786 vB**, reserve at 1 sat/vB =
   330 + 15,786 = **16,116 sat**, commit fee 154 vB × rate.
3. **Wallet approvals (×2)** — packet v2 per phase, value
   conservation `inputs = outputs + feeSat`, sighash
   DEFAULT/ALL only, ≤10 min expiry, nonce single-use. Reveal
   fee is exact vsize×rate (dust slack <330 sat may fold into
   fee on a no-change reveal; overpay rejected
   `INSCRIPTION_REVEAL_FEE_MISMATCH`). Reject → `USER_REJECTED`.
4. **Broadcast + poll each tx** — shape/chain/phase-checked
   `txHex`, POST exactly `{txHex}`, gateway txid must match
   wallet txid; poll `/tx/<txid>` 15 s × 40 per phase.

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

- Wallet `node tests/forge-inscription.mjs` — envelope
  build/parse round-trip (1 B…65,536 B, 520 B chunks, canonical
  chunking), AS1 62,248 B commit→reveal: reveal spends the exact
  commit outpoint, witness script parses back to the payload
  (120 chunks), control block + TapLeaf/TapTweak independently
  re-derive the commit address/parity, BIP341 script-path
  sighash recomputed independently and BIP340 signature
  verifies against the internal key (tampered sighash fails),
  witness 62,765 B / reveal tx 62,861 B / vsize 15,786 exact;
  vault prepare shows commit address pre-approval, payload never
  in popup breakdown; negatives: phase-less, kat1 destination,
  65,537 B, hash/reserve/fee/commit-address mismatch,
  site-supplied commit address, tampered envelope; IPC cap.
- Wallet full `npm test` (incl. `tests/forge-psbt.mjs` etch +
  inscribe-commit sighash-ALL) — PASS.
- Portal `node tests/forge-signing.mjs` — AS1 commit packet
  field-by-field (reserve 16,116, commit fee 154), reveal packet
  spends funded commit (fee 15,786), commit-unconfirmed resume,
  **real wallet validator+prepare+signer integration** for both
  phases (portal broadcasts exactly the wallet txHexes, reveal
  witness carries AS1), cap/kat1/tkat1q/origin/chain/broadcast
  gates, legacy/simulated/pending broadcast nothing,
  `USER_REJECTED`, etch/mint refusal, content-type normalization.
- `node website/check-site.mjs` all ok; website/docs/lite
  byte-identical, 434,339 B under 435 KB cap; CSP unchanged.
- Gateway v26 test + `node --test tools/testnet-gateway.test.mjs`
  (broadcast cap 200,000 B > 62,861 B AS1 reveal tx).

## Honest limits / still owed

- **Not yet proven live**: commit/reveal construction and
  signatures are test-proven locally; no inscription is claimed
  until a real commit+reveal confirm on the KAT testnet and the
  inscription id reads back. Live order: deploy portal → load
  updated extension (copy over loaded folder + Reload) → v26+
  app Play + fresh public link re-wired → funded tkat1p approves
  commit, waits confirmation, approves reveal. His screen is
  proof. Nothing here was pushed live by the build.
- **Indexer read-back owed**: inscription recognition
  (ord-style envelope indexing, sat tracking) is separate work;
  until it reads the reveal back, INSCRIBED_CONFIRMED means
  "reveal tx confirmed with envelope witness", verified from
  the tx itself.
- **Etch/mint NOT IMPLEMENTED** (no runestone encoder, name
  commitment, rune indexer); portal refuses pre-wallet. Wallet
  etch packet shape is ready for a future encoder.
- Fee estimate panel (src/forge-fees.js) uses
  ceil(bytes/4)+250 vB reveal estimate (AS1 15,812 vB /
  16,296 sat total at Economy); the packet reserve/fee use the
  exact wallet-verified vsize (15,786 vB / 16,270 sat total).
  Estimate is labelled; exact numbers govern signing.
- Reveal fee rate is fixed at commit time (reserve-funded);
  if the mempool rate rises before reveal, the node may reject
  (`BROADCAST_REJECTED`, shown as-is) and the reserve stays in
  the commit UTXO. Mainnet NO-GO: outside audit + DeWayn
  go-ahead. Testnet tkat1p only; kat1 rejected everywhere.

## Update 2026-12-17 late — rune etch/mint wired live in portal

Supersedes "Etch/mint NOT IMPLEMENTED" above. Portal FORGE now
builds single-tx etch/mint packets (forge.phase etch/mint):
etch form (name, divisibility, symbol, premine, cap, amount,
offset window), mint form (id/name → gateway `/rune/<id-or-name>`
lookup, mintable/terms shown, closed/unknown refuse pre-wallet),
coin selection from `/address` UTXOs excluding inscribed
(inscription locations) and rune outpoints (`/address/<addr>/runes`
when served), exact `ceil(vsize x rate)` network fee (etch + 25
KAT flat to the wallet-pinned recipient, mint network-only),
330 sat postage to signer, wallet `kat_signPsbt` approval,
broadcast `POST /api/tx/broadcast`, confirmation poll, then
indexer read-back `/rune` + `/address/<addr>/runes` balance
(`ETCH_CONFIRMED`/`MINT_CONFIRMED`, or `*_CONFIRMED_INDEXER_UNKNOWN`
when read-back is unavailable — never a fake claim).
`USER_REJECTED` surfaces; nothing broadcasts without a signed
txHex. Etch remains the labelled KAT testnet single-tx adaptation
(no ord name-commitment tx; name yours only once confirmed +
indexer read-back).

Mint-encoding fix: wallet `forge-runes.js` emitted a single Mint
tag + two values, which deciphers as a cenotaph in the rune
indexer/ord; fixed to the repeated-tag form
(`6a5d0814c0a23314031601` for 840000:3) in wallet source + tests.
**The installed extension must be rebuilt/reloaded with that fix
before mint signing succeeds** (portal dataHex would otherwise
fail wallet `PSBT_RUNESTONE_MISMATCH`); etch encoding already
matched byte-for-byte.

Live gateway note at wiring: `https://gateway.8ie8ieengine.xyz`
(chain test, height 187) did not yet serve `/runes` (404
NOT_FOUND — older anchor gateway build); portal discloses that
(name-availability/rune-outpoint checks unavailable, mint lookup
refuses `MINT_LOOKUP_UNAVAILABLE`) until the anchor gateway is
updated with the rune-indexer routes in `tools/testnet-gateway.mjs`.

Tests: `tests/forge-signing.mjs` etch/mint packets field-by-field
+ real wallet validator/prepare/signer integration (etch+mint),
refusal negatives (name taken, mint closed/unknown/lookup-down,
insufficient, inscribed-UTXO exclusion, USER_REJECTED, prepare
validation); `website/check-site.mjs` 160 ok; byte cap raised
437→455 KB (portal 452,231 B).
