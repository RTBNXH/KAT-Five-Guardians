// Wallet KATLAS characters (DeWayn 2026-12-26): claimed
// characters are first-class wallet assets, like plots.
// This suite proves:
//  1. the built portal carries the Characters drawer tab /
//     filter, the character cards and the
//     #katlas/character/<id> deep link;
//  2. the SHIPPED drawer parser (extracted from the built
//     page) accepts valid character envelopes and rejects
//     foreign / extra-key / bad-option ones — and agrees
//     with the canonical parsers (src/katlas.js +
//     src/katlas-characters.js) on every input;
//  3. the shipped trait summary names every layer.
// The real on-chain proof envelope joins as a fixture case
// when the proof claim lands (tests/fixtures/katlas-char/).
// Run: node tests/wallet-characters.mjs
import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { parseKatlasInscription } from '../src/katlas.js';
import { validateCharacterTraits, characterTraitSummary }
  from '../src/katlas-characters.js';

const ROOT = new URL('..', import.meta.url);
const built = readFileSync(new URL('website/index.html', ROOT), 'utf8');

/* ---- 1. built-page surface ---- */
for (const s of [
  'data-kw-drawer-tab="characters"',
  'data-kw-filter="characters"',
  'KATLAS CHARACTERS OWNED',
  'kwParseCharacter',
  'ensureCharacters',
  '#katlas/character/',
  'View in KATLAS',
  'KATLAS characters live on KAT Testnet only',
  'PENDING — claim unconfirmed, not owned yet',
  'Duplicate claim — the KATLAS index has an earlier confirmed claim',
  'your city avatar',
]) assert.ok(built.includes(s), 'built page carries: ' + s);
console.log('ok built page: Characters drawer tab, cards, deep link, honest states');

/* ---- 2. shipped drawer parser vs canonical ---- */
const start = built.indexOf('var KW_CHAR_TRAITS=');
const end = built.indexOf('var KW_CHAR_CACHE_KEY=');
assert.ok(start > 0 && end > start, 'character drawer block extractable');
const block = built.slice(start, end);
const { kwParseCharacter, kwCharSummary } = new Function(
  block + '; return { kwParseCharacter, kwCharSummary };')();
assert.equal(typeof kwParseCharacter, 'function');
assert.equal(typeof kwCharSummary, 'function');

const SPEC = { body: 'female-tall', skin: 'honey', hair: 'mohawk',
  hairColor: 'gold', face: 'fierce', outfit: 'goldset',
  accessory: 'headphones', aura: 'gold-glow' };
const env = (traits, extra = {}) => JSON.stringify(
  { p: 'katlas', op: 'character', traits, ...extra });
const valid = env(SPEC);
const cases = [
  // [contentType, text, byteLen, wantTraits|null]
  ['application/json', valid, valid.length, SPEC],
  ['text/plain', valid, valid.length, SPEC],
  ['application/json; charset=utf-8', valid, valid.length, SPEC],
  ['application/json', env(SPEC, { fee: 1 }), 999, null], // extra top-level key
  ['application/json', env({ ...SPEC, mood: 'x' }), 999, null], // extra trait key
  ['application/json', env({ body: 'male' }), 60, null], // missing traits
  ['application/json', env({ ...SPEC, hair: 'laser' }), 999, null], // bad option
  ['application/json', env({ ...SPEC, skin: 3 }), 999, null], // non-string
  ['application/json', JSON.stringify({ p: 'other', op: 'character', traits: SPEC }), 999, null],
  ['application/json', JSON.stringify({ p: 'katlas', op: 'claim', plot: 5 }), 40, null],
  ['application/json', valid, 65001, null], // over byte cap
  ['application/json', valid, 0, null], // empty
  ['image/png', valid, valid.length, null], // wrong content type
  ['application/json', 'not json', 8, null],
];
for (const [ct, text, len, want] of cases) {
  const got = kwParseCharacter(ct, text, len);
  assert.deepEqual(got ? got.traits : null, want,
    'drawer parser: ' + ct + ' ' + text.slice(0, 48));
  let canonBytes = new TextEncoder().encode(text);
  if (len === 0) canonBytes = new Uint8Array(0);
  if (len > canonBytes.length) {
    const padded = new Uint8Array(len).fill(0x20);
    padded.set(canonBytes);
    canonBytes = padded;
  }
  const canon = parseKatlasInscription(ct, canonBytes);
  const canonTraits = canon && canon.op === 'character' ? canon.traits : null;
  assert.deepEqual(got ? got.traits : null, canonTraits,
    'drawer parser agrees with canonical: ' + text.slice(0, 48));
}
console.log('ok shipped kwParseCharacter agrees with canonical on '
  + cases.length + ' cases');

/* ---- 3. summary parity ---- */
assert.equal(kwCharSummary(SPEC), characterTraitSummary(SPEC));
assert.equal(kwCharSummary(SPEC),
  'Female — Tall · Honey · Mohawk · Gold · Fierce · Gold Set · Headphones · Gold Glow');
assert.equal(kwCharSummary({ ...SPEC, aura: 'shadow' }).endsWith('· Shadow'), true,
  'aura Shadow is not the outfit Shadow Ops');
assert.equal(kwCharSummary({ ...SPEC, outfit: 'shadow' }).includes('Shadow Ops'), true);
console.log('ok trait summary parity (incl. shadow name disambiguation)');

/* ---- 4. real proof fixture (when present) ---- */
const FIX = new URL('tests/fixtures/katlas-char/proof-envelope.json', ROOT);
if (existsSync(FIX)) {
  const proofEnv = readFileSync(FIX, 'utf8');
  const got = kwParseCharacter('application/json', proofEnv,
    new TextEncoder().encode(proofEnv).length);
  assert.ok(got, 'proof envelope parses in the shipped drawer parser');
  assert.deepEqual(got.traits, validateCharacterTraits(
    JSON.parse(proofEnv).traits), 'proof traits validate canonically');
  console.log('ok real proof envelope fixture parses: '
    + kwCharSummary(got.traits));
} else {
  console.log('note: proof envelope fixture not present yet (proof runs after this suite)');
}

console.log('PASS wallet-characters');
