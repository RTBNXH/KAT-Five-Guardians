# KATRUNES + Katoshi + asset selector — receipt (2026-12-29)

Ivan go-ahead: process cloned portal repo, branch
`katrunes-asset-selector-2026-12-29`, integrating PR #3 Katoshi.
Testnet only. Mainnet NO-GO. No new repo.

## Display only — compatibility exact
- KAT Runes -> **KATRUNES**, singular **KatRune**, KatRune Markets,
  Forge a KatRune (etch/mint kept as technical sublabel).
- KAT unit -> **Katoshi** (K-A-T-O-S-H-I): 1 KAT = 100,000,000 Katoshi,
  fee rate **Katoshi/vB** (never KAT/vB).
- Milestone Katoshis display as **Rare KATs** (unit Katoshi);
  `rare-sats.html` / `/rare-sats` route aliases kept for compatibility.
- Bitcoin views keep **Runes** and **sat / sat/vB** — not ours to rename.
- Unchanged: runestone encoding, OP_RETURN magic, etch/mint semantics,
  API routes (`/runes`, `/rune/<id>` canonical), JSON fields
  (`runes`, `runeBalances`, `etchedRunes`, `runeId`, `runeCount`),
  internal kinds (`assetType:"rune"`), existing on-chain KatRune names/IDs,
  consensus. `/katrunes` gateway alias is gateway-side, not in this repo.

## Asset inventory / selector (all portal wallet modes share the drawer)
Cards: **KAT · KATRUNES · KATORDINALS · KATLAS · Characters ·
Domains .kat/.kom/.rom/.8ie**, each selecting the existing inventory tab.
Counts come from gateway portfolio data only; absent data shows
**UNKNOWN**, never 0, never invented.
Pure logic in `src/asset-selector.js`
(`normalizeAssetInventory`, `selectAsset`, `assertPsbtAssetSelection`,
`isProtectedUtxo`), tested in `tests/asset-selector.mjs` + `tests/run.mjs`.

## Safety
- Protected UTXOs (KatRune/Katordinal/domain/KATLAS, or unknown) never
  fund plain KAT sends; an asset moves only via its own exact-asset flow.
- PSBT/packet gate fails closed: unknown kind/inputs, selection or ID
  mismatch, protected input in a KAT send, or asset outpoint not in
  inputs all throw — nothing signed.
- Existing coin-select / web-wallet protected-UTXO rules unchanged.

## Evidence
Build/test/check-site results are recorded in the PR body for this branch.
Generated `website/index.html` + `docs/index.html` rebuilt via
`tools/build-website.mjs` (byte-identical copies).
