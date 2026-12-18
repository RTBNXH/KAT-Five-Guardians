# FORGE Fee Model — fair, size-based, like Bitcoin (2026-12-17)

Part B of the FORGE build. Single source of truth:
`src/forge-fees.js` (pure functions); `tools/build-website.mjs`
embeds it verbatim into the portal FORGE signing JS, so the UI,
the wallet packet and the tests can never drift apart.

## The rule

You pay for the block space you use — nothing else.

- **No flat FORGE tax.** The old 500 sat funding-fee floor is gone.
  No percentage, no service charge, no optional add-on.
- **Bigger file pays more**, in direct proportion to its witness size.
- **No USD / mainnet price claims.** Testnet KAT has no price; the UI
  shows sat + KAT only and says so.
- Postage (330 sat) is not a fee: it is the inscription UTXO value
  that stays locked to your sat.

## Inscribe estimate

```
commitVsize = ceil(10.5 + 57.5·inputs + 43·outputs)   [P2TR in/out]
revealVsize = ceil(payloadBytes / 4) + 250             [witness discount
                                                        + overhead allowance]
total       = ceil(commitVsize·rate) + ceil(revealVsize·rate) + 330 postage
```

Estimate assumes 1 input / 2 outputs → commit 154 vB; the packet
recomputes exactly for the real input count (each extra input
+57.5 vB). The funding packet splits the total exactly:
`feeSat` = commit leg, destination reserve = 330 + reveal leg.
250 vB reveal overhead covers envelope script, control block,
signature, postage output and padding; reveal is **not implemented
yet**, so this remains an estimate, never a quote. Change under
330 sat (dust) folds into the commit fee to the miner — shown in
the approval breakdown, not a FORGE charge.

## Tiers (user-chosen bid, sat/vB)

| Tier | Rate | Meaning |
|---|---|---|
| Economy (default) | 1 | Minimum-relay convention; sane on near-empty testnet |
| Normal | 2 | Voluntary priority bid |
| Fast | 5 | Voluntary priority bid |
| Custom | 0.1–1000 | Your rate; invalid values refuse before any wallet request (`FEE_RATE_INVALID`) |

Tiers are **not** a live mempool estimate — the gateway sends no
fee estimate and testnet blocks are near-empty, so no speed is
promised. If a gateway later reports `feeRateSatPerVb`, the portal
shows it as reference only and keeps the user's chosen rate.

## Worked totals (sat, incl. 330 postage)

| Payload | vB (commit+reveal) | Economy 1 | Normal 2 | Fast 5 |
|---|---|---|---|---|
| 0 B (overhead only; prepare still refuses empty) | 404 | 734 | 1,138 | 2,350 |
| 1 KB (1,024 B) | 660 | 990 | 1,650 | 3,630 |
| Audio Studio One 62,248 B | 15,966 | **16,296** (0.00016296 KAT) | 32,262 | 80,160 |

Audio Studio One at Economy splits as commit fee 154 sat +
reserve 16,142 sat (330 postage + 15,812 reveal fee).

## Etch estimate — ESTIMATE ONLY

No runestone encoder exists yet; signing still refuses
(`RUNESTONE_NOT_IMPLEMENTED`). The estimate is shown so pricing is
transparent before the encoder lands:

```
nameVarintBytes     = ceil(nameLength · 5 / 7)   [base-26 name, 7-bit varints]
runestoneScript     = 3 + nameVarintBytes + 14   [OP_RETURN+magic+push,
                                                  field allowance]
opReturnVsize       = 9 + runestoneScript        [non-witness: full vsize]
etchTxVsize         = ceil(10.5 + 57.5·inputs + 43 + opReturnVsize)
total               = ceil(etchTxVsize · rate) + 330 postage
```

Example: `KILLAH•AUDIO•TOOLS` (18 chars) → script ~30 B,
OP_RETURN 39 vB, tx ~150 vB, Economy total **480 sat**
(0.00000480 KAT). Longer names pay more. The name-commitment tx
is not included and is labelled as such in the UI.

## UI

FORGE tab fee card (generated `FORGE FEE UI` block): tier radios +
custom sat/vB input + live estimate panel. Preparing an
inscription/etch shows file size, commit/reveal vB breakdown,
commit fee + reveal fee + postage = total in sat and KAT, plus
all three tier totals. The wallet-approval stage repeats the
breakdown with the actual input count and total cost.

## Tests

- `node tests/forge-fees.mjs` — module math (0 / 1 KB / 62,248 B ×
  tiers), monotonic fairness, exact packet split, custom-rate
  validation, etch estimate, portal parity (embedded copy ==
  module), Fast tier flowing into the real packet
  (770 + 79,390 = 80,160), invalid custom refusing pre-wallet,
  etch estimate-only refusal, honest labels.
- `node tests/forge-signing.mjs` — packet fee now 154 sat at
  Economy (was flat 500). Note 2026-12-17 late: its real-wallet
  integration leg currently fails `PSBT_BAD_FORGE_PHASE` because
  the wallet (concurrent part A) now requires `forge.phase`
  commit/reveal — proven fee-independent (154 and 500 both
  rejected); portal phase wiring is part A's to land.

Single-file budget raised 420→430 KB for this UI + embedded
module (portal 428,319 B; builder/run/check-site caps updated).

## LOCKED 2026-12-17 evening (DeWayn: "Cheaper 0.05 KAT/KB")

Supersedes "no flat FORGE tax" above:

- **Inscribe service fee: 0.05 KAT per KB** (1 KB = 1,000 bytes =
  5,000 sat/byte) **+ network sat/vB** (tiers above) + 330 postage.
  Audio Studio One 62,248 B = 62.248 KB → **3.1124 KAT service fee**
  (311,240,000 sat); Economy total 3.11256339 KAT.
- **Etch service fee: 0.001 KAT flat** (100,000 sat) + network
  (re-locked 2026-12-18; supersedes the 25 KAT flat locked
  2026-12-17 evening — see final section).
- Service fee is a separate `forge-fee` output in the commit tx
  (etch tx when encoder lands), never miner fee. Recipient comes
  from gateway `/status.forgeFeeRecipient`, set by operator env
  `KAT_FORGE_FEE_RECIPIENT` / app datadir `forge-fee-recipient.txt`.
  Unset/invalid → portal refuses `FORGE_FEE_RECIPIENT_UNSET`,
  wallet refuses `PSBT_BAD_FORGE_SERVICE_FEE` on any amount/
  recipient mismatch (exact formula enforced in wallet).
- Commit estimate now 3 outputs (commit + forge-fee + change).

## RE-LOCKED 2026-12-18 (DeWayn: etch 0.001 KAT flat)

Supersedes the etch line in the 2026-12-17 evening lock above:

- **Etch service fee: 0.001 KAT flat** (100,000 sat) + network
  sat/vB + 330 sat postage. `FORGE_ETCH_SERVICE_SAT = 100000`
  in `src/forge-fees.js` (single source; portal copy regenerated
  by `tools/build-website.mjs`).
- Inscribe service fee unchanged: **0.05 KAT/KB** + network.
- Fee recipient unchanged:
  `tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj`
  (wallet-pinned; gateway `/status.forgeFeeModel` string updated
  to match — live gateway serves the new string only after it is
  redeployed with the updated `tools/testnet-gateway.mjs`).
- The 2026-12-17 25 KAT flat is historical: the first live
  testnet etch (KILLAH•TOOLS•TEST, height 240) paid it. Dated
  docs from 2026-12-17 and earlier keep the 25 KAT figure as the
  record of what was locked then.
