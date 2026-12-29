/* KATRUNES display + asset selector: gateway JSON unchanged,
 * UNKNOWN never invented, protected UTXO / PSBT fail-closed,
 * BTC keeps Runes + sat. */
import assert from 'node:assert';
import { ASSET_CATEGORIES, DOMAIN_TLDS, assetKindLabel, btcAssetLabel,
  katUnitLabel, domainTld, isProtectedUtxo, normalizeAssetInventory,
  selectAsset, assertPsbtAssetSelection } from '../src/asset-selector.js';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

assert.deepEqual(ASSET_CATEGORIES.map((c) => c.label),
  ['KAT', 'KATRUNES', 'KATORDINALS', 'KATLAS', 'Characters', 'Domains']);
ok(assetKindLabel('rune') === 'KatRune' && assetKindLabel('runes') === 'KATRUNES',
  'singular KatRune / plural KATRUNES');
ok(btcAssetLabel('rune') === 'Runes' && katUnitLabel('btc') === 'sat'
  && katUnitLabel('kat') === 'Katoshi', 'BTC Runes/sat unchanged, KAT Katoshi');
assert.deepEqual([...DOMAIN_TLDS], ['.kat', '.kom', '.rom', '.8ie']);
ok(domainTld('killah.kat') === '.kat' && domainTld('x.8ie') === '.8ie'
  && domainTld('x.com') === null, 'domain TLDs .kat/.kom/.rom/.8ie only');

/* Absent gateway data = UNKNOWN, never 0. */
const empty = normalizeAssetInventory(null);
ok(empty.cards.every((c) => c.status === 'UNKNOWN' && c.count === null),
  'no gateway data -> all UNKNOWN');
ok(empty.domainTlds.every((t) => t.count === null), 'TLD counts UNKNOWN');

/* Present-but-empty = real 0; fields keep gateway names. */
const gw = { balanceSat: 500000000, spendableSat: 400000000,
  runeBalances: [{ id: '240:1', spacedName: 'KILLAH•TOOLS', amount: '40' }],
  etchedRunes: [{ id: '240:1', spacedName: 'KILLAH•TOOLS' },
    { id: '300:2', spacedName: 'FORGE•KAT' }],
  inscriptions: [{ id: 'a'.repeat(64) + 'i0', number: 7 }],
  domains: [{ name: 'killah.kat' }, { name: 'shop.kom' },
    { name: 'art.rom' }, { name: 'engine.8ie' }],
  plots: [{ id: '50005000', name: 'Cabin' }], characters: [],
  utxos: [{ txid: 'b'.repeat(64), vout: 0, spendable: true },
    { txid: 'c'.repeat(64), vout: 1, protected: true, runeBalances: [{ id: '240:1' }] }] };
const inv = normalizeAssetInventory(gw);
const byId = Object.fromEntries(inv.cards.map((c) => [c.id, c]));
ok(byId.kat.balanceKatoshi === 500000000 && byId.kat.protectedUtxoCount === 1,
  'KAT card Katoshi + protected count');
ok(byId.katrunes.count === 2 && byId.katrunes.label === 'KATRUNES',
  'KatRunes balance+etched deduped');
ok(byId.katordinals.count === 1 && byId.katlas.count === 1
  && byId.characters.count === 0 && byId.domains.count === 4, 'all cards');
assert.deepEqual(inv.domainTlds.map((t) => t.count), [1, 1, 1, 1]);

const sel = selectAsset(inv, 'katrunes', '240:1');
ok(sel.kind === 'rune' && sel.protected === true, 'exact KatRune selection, internal kind rune');
assert.throws(() => selectAsset(empty, 'katrunes', '240:1'), /UNKNOWN_DATA/);
assert.throws(() => selectAsset(inv, 'katrunes', '999:9'), /NOT_EXACTLY_ONE/);
assert.throws(() => selectAsset(inv, 'nope', 'x'), /UNKNOWN_CATEGORY/); n += 3;

ok(isProtectedUtxo(null) && isProtectedUtxo({ inscriptions: ['x'] })
  && !isProtectedUtxo({ spendable: true }), 'protected detection, unknown=protected');

/* PSBT fail-closed. */
ok(assertPsbtAssetSelection(null,
  { transfer: {}, inputs: [{ txid: 'b'.repeat(64), vout: 0, spendable: true }] }),
  'plain KAT cardinal inputs pass');
assert.throws(() => assertPsbtAssetSelection(null,
  { transfer: {}, inputs: [{ protected: true }] }), /PROTECTED_UTXO/);
assert.throws(() => assertPsbtAssetSelection(sel,
  { assetType: 'rune', assetId: '300:2', inputs: [{}] }), /ID_MISMATCH/);
assert.throws(() => assertPsbtAssetSelection(null,
  { assetType: 'rune', assetId: '240:1', inputs: [{}] }), /SELECTION_MISMATCH/);
assert.throws(() => assertPsbtAssetSelection(sel, {}), /UNKNOWN/);
ok(assertPsbtAssetSelection(sel,
  { runeSend: { runeId: '240:1' }, inputs: [{ protected: true }] }),
  'exact KatRune packet passes'); n += 4;

console.log('asset-selector: ' + n + ' checks passed');
