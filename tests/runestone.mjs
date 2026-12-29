/* KAT-2026-048 runestone codec tests. Known-answer vectors are
 * the canonical bytes already asserted elsewhere in this repo
 * (markets-ui edict, portal/wallet etch+mint shape). */
import assert from 'node:assert';
import {
  encodeRunestoneHex, decipherRunestone, runeNameToValue,
  runeValueToName, spacedRuneName, isReservedRuneValue,
  reservedRuneValue, formatRuneId, isOpReturnScript,
} from '../src/runestone.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const out = (hex) => ({ scriptPubKey: { hex } });
const TR = '5120' + '00'.repeat(32);

t('edict known answer (markets-ui canonical)', () => {
  assert.equal(
    encodeRunestoneHex({ pointer: 0,
      edicts: [{ id: '240:1', amount: 999n, output: 0 }] }),
    '6a5d09160000f00101e70700');
});

t('mint encode/decipher roundtrip, Mint tag repeated', () => {
  const hex = encodeRunestoneHex({ mint: '187:1', pointer: 1 });
  assert.equal(hex, '6a5d0714bb0114011601');
  const d = decipherRunestone([hex, TR]);
  assert.equal(d.cenotaph, false);
  assert.deepEqual(d.mint, { block: 187, tx: 1 });
  assert.equal(d.pointer, 1);
});

t('etch encode/decipher roundtrip with terms', () => {
  const hex = encodeRunestoneHex({ etching: {
    rune: 'KILLAHAUDIOTOOLS', divisibility: 2, spacers: 32 | 1024,
    symbol: 'K', premine: 1000000n,
    terms: { amount: 1000n, cap: 21000n,
      offsetStart: 0n, offsetEnd: 100000n } }, pointer: 1 });
  const d = decipherRunestone([out(hex), out(TR)]);
  assert.equal(d.cenotaph, false);
  assert.equal(d.etching.rune.name, 'KILLAHAUDIOTOOLS');
  assert.equal(d.etching.divisibility, 2);
  assert.equal(d.etching.symbol, 'K');
  assert.equal(d.etching.premine, 1000000n);
  assert.equal(d.etching.terms.cap, 21000n);
  assert.equal(spacedRuneName(d.etching.rune.name,
    d.etching.spacers), 'KILLAH•AUDIO•TOOLS');
});

t('name value roundtrip + reserved allocation', () => {
  assert.equal(runeValueToName(runeNameToValue('SPLIT')), 'SPLIT');
  assert.equal(runeValueToName(0n), 'A');
  const reserved = reservedRuneValue(3, 0);
  assert.ok(isReservedRuneValue(reserved));
  assert.equal(runeValueToName(reserved).length, 27);
  assert.ok(!isReservedRuneValue(runeNameToValue('KILLAH')));
});

t('cenotaph: unknown even tag burns, never throws', () => {
  const d = decipherRunestone([out('6a5d021801'), out(TR)]);
  assert.equal(d.cenotaph, true);
});

t('cenotaph: pointer out of range / bad divisibility', () => {
  const p = decipherRunestone(
    [encodeRunestoneHex({ mint: '1:0', pointer: 9 }), TR]);
  assert.equal(p.cenotaph, true);
  const div = decipherRunestone([out(
    encodeRunestoneHex({ etching: { rune: 'ABC',
      divisibility: 39, premine: 1n } })), out(TR)]);
  assert.equal(div.cenotaph, true);
});

t('no runestone output -> null; op-return detection', () => {
  assert.equal(decipherRunestone([out(TR)]), null);
  assert.ok(isOpReturnScript('6a5d00'));
  assert.ok(!isOpReturnScript(TR));
  assert.equal(formatRuneId({ block: 240, tx: 1 }), '240:1');
});

console.log(`runestone: ${n} tests passed`);
