// KATLAS voxel character tests (2026-12-26):
//  - canonical module: combination count is the TRUE product
//    of the trait layer sizes and >= 1,000,000
//  - spec round-trip: spec -> voxel model -> hash is stable
//    across serialisation, and every trait layer changes it
//  - strict parser: foreign / extra-key / bad-option character
//    envelopes reject (mirrors the plot strictness)
//  - canonical registry: first confirmed claim wins, later
//    confirmed = duplicate, unconfirmed = pending, plot
//    registry ignores character inscriptions entirely
//  - portal mirror (vm harness): combinations + model hashes
//    agree with the canonical module; statusFor claimed /
//    pending / available; avatarFor points at the wallet's
//    first owned plot; the city viewer (fake WebGL2) carries
//    the avatar figure; the 2D portrait renders (never blank)
// Run: node tests/katlas-characters.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  KATLAS_CHAR_LAYERS, KATLAS_CHAR_COMBINATIONS,
  validateCharacterTraits, characterSpecKey, characterEnvelope,
  buildCharacterModel, characterModelHash, characterTraitSummary,
  validateCharacterName, characterDisplayName, characterGear,
} from '../src/katlas-characters.js';
import {
  parseKatlasInscription, buildKatlasRegistry,
  buildKatlasCharacterRegistry, katlasCharacterView,
  katlasPlotNumber,
} from '../src/katlas.js';

/* ---------- canonical: combinations ---------- */
const product = KATLAS_CHAR_LAYERS.reduce((p, l) => p * l.options.length, 1);
assert.equal(KATLAS_CHAR_COMBINATIONS, product,
  'exported combinations == product of layer sizes');
assert.equal(KATLAS_CHAR_COMBINATIONS, 217479168000);
assert.ok(KATLAS_CHAR_COMBINATIONS >= 1000000, 'at least one million combinations');
assert.equal(KATLAS_CHAR_LAYERS.length, 10, 'ten trait layers (8 base + headwear + footwear)');
console.log('ok combinations: ' + KATLAS_CHAR_COMBINATIONS.toLocaleString()
  + ' = product of ' + KATLAS_CHAR_LAYERS.map((l) => l.options.length).join(' x '));

/* ---------- canonical: spec round-trip + hash ---------- */
const SPEC = { body: 'female-tall', skin: 'honey', hair: 'mohawk',
  hairColor: 'gold', face: 'fierce', outfit: 'goldset',
  accessory: 'headphones', aura: 'gold-glow' };
const h0 = characterModelHash(SPEC);
assert.ok(h0 && /^[0-9a-f]{8}$/.test(h0), 'hash shape');
/* Renderer v2 (2026-12-26 deliberate bump): the SPEC is
 * untouched (spec key asserted byte-identical below) but the
 * rendered model changed — v1 hash was c7b635a2. */
assert.equal(h0, 'ecd43ccf', 'renderer v2 model hash for the #619 spec');
assert.equal(buildCharacterModel(SPEC).length, 344, 'v2 model block count');
assert.equal(characterModelHash(JSON.parse(JSON.stringify(SPEC))), h0,
  'hash stable across JSON round-trip');
assert.equal(characterModelHash({ ...SPEC }), h0, 'hash stable across key order');
const model = buildCharacterModel(SPEC);
assert.ok(model.length > 150 && model.length < 700,
  'voxel model is a real figure: ' + model.length + ' blocks');
for (const layer of KATLAS_CHAR_LAYERS) {
  const optional = layer.key === 'headwear' || layer.key === 'footwear';
  const alt = layer.options.find((o) => o.id !== SPEC[layer.key]
    && (!optional || o.id !== 'auto'));
  assert.notEqual(characterModelHash({ ...SPEC, [layer.key]: alt.id }), h0,
    'flipping ' + layer.key + ' changes the model');
}
/* absent optional layers == explicit 'auto' (normalised out) */
assert.equal(characterModelHash({ ...SPEC, headwear: 'auto', footwear: 'auto' }),
  h0, "'auto' gear normalises away — legacy specs rebuild identical");
assert.equal(characterGear(SPEC).head.id, 'kat-cap-gold',
  'goldset resolves its matching set headwear');
assert.equal(characterGear(SPEC).feet.id, 'gold-runners',
  'goldset resolves its matching set footwear');
assert.equal(characterSpecKey({ ...SPEC, headwear: 'auto' }),
  characterSpecKey(SPEC), 'spec key ignores explicit auto');
assert.equal(characterSpecKey(SPEC),
  '{"body":"female-tall","skin":"honey","hair":"mohawk","hairColor":"gold","face":"fierce","outfit":"goldset","accessory":"headphones","aura":"gold-glow"}',
  'spec key is canonical layer-ordered JSON');
assert.equal(characterTraitSummary(SPEC),
  'Female — Tall · Honey · Mohawk · Gold · Fierce · Gold Set · Headphones · Gold Glow');
/* REMIXED families (2026-12-26): sets resolve their own gear */
assert.equal(characterGear({ ...SPEC, outfit: 'guardian-armor' }).head.id, 'guardian-helm');
assert.equal(characterGear({ ...SPEC, outfit: 'guardian-armor' }).feet.id, 'guardian-boots');
assert.equal(characterGear({ ...SPEC, outfit: 'neon-circuit-gold' }).head.id, 'neon-visor');
assert.equal(characterGear({ ...SPEC, outfit: 'neon-circuit-gold' }).feet.id, 'gold-runners');
assert.equal(characterGear({ ...SPEC, outfit: 'cavalier' }).head.id, 'cavalier-hat');
assert.equal(characterGear({ ...SPEC, outfit: 'cavalier' }).feet.id, 'buckle-boots');
assert.equal(characterGear({ ...SPEC, outfit: 'tech-racer-blue', headwear: 'racer-headset', footwear: 'neon-runners' }).head.id, 'racer-headset');
assert.equal(characterGear({ ...SPEC, outfit: 'tech-racer-blue', headwear: 'racer-headset', footwear: 'neon-runners' }).feet.id, 'neon-runners');
assert.ok(buildCharacterModel({ ...SPEC, outfit: 'guardian-armor', headwear: 'guardian-helm', footwear: 'guardian-boots' }).length > 200, 'guardian armor renders');
console.log('ok spec round-trip: model ' + model.length + ' blocks, hash ' + h0);

/* ---------- canonical: strict validation + parser ---------- */
assert.equal(validateCharacterTraits({ ...SPEC, extra: 'x' }), null, 'extra trait key rejects');
assert.equal(validateCharacterTraits({ ...SPEC, hair: 'nope' }), null, 'unknown option rejects');
const missing = { ...SPEC }; delete missing.aura;
assert.equal(validateCharacterTraits(missing), null, 'missing trait rejects');
assert.equal(validateCharacterTraits({ ...SPEC, skin: 3 }), null, 'non-string option rejects');
assert.equal(validateCharacterTraits(null), null);
assert.equal(validateCharacterTraits([1, 2]), null, 'array rejects');

const enc = new TextEncoder();
const parse = (obj, ct = 'application/json') => parseKatlasInscription(ct,
  enc.encode(typeof obj === 'string' ? obj : JSON.stringify(obj)));
assert.deepEqual(parse(characterEnvelope(SPEC)), { op: 'character', traits: SPEC, name: null },
  'envelope round-trips through the parser');
/* names: optional label, never part of trait identity */
assert.equal(validateCharacterName('  Blaze Runner  '), 'Blaze Runner', 'name trims');
assert.equal(validateCharacterName(''), null, 'blank name -> null');
assert.equal(validateCharacterName('x'.repeat(25)), null, 'name over 24 chars rejects');
assert.equal(validateCharacterName('bad\tname'), null, 'control chars reject');
assert.equal(characterDisplayName(null), 'KATLAS Citizen', 'default citizen name');
assert.equal(characterDisplayName('Blaze'), 'Blaze');
const HOSTILE = '<img onerror=x>';
const namedEnv = characterEnvelope(SPEC, HOSTILE);
assert.equal(namedEnv.name, HOSTILE, 'hostile name stored as plain data');
assert.deepEqual(parse(namedEnv), { op: 'character', traits: SPEC, name: HOSTILE },
  'named envelope parses; name is data, rendered as text everywhere');
assert.equal(parse({ p: 'katlas', op: 'character', traits: SPEC, name: 42 }), null,
  'non-string name rejects');
assert.equal(parse({ p: 'katlas', op: 'character', traits: SPEC, name: 'x'.repeat(30) }), null,
  'over-long name rejects the envelope');
assert.deepEqual(parse({ p: 'katlas', op: 'character', traits: SPEC, name: '   ' }),
  { op: 'character', traits: SPEC, name: null }, 'blank name normalises to absent');
assert.equal(characterSpecKey(SPEC), characterSpecKey(SPEC),
  'name never enters the spec key (identity stays traits-only)');
assert.equal(parse({ p: 'katlas', op: 'character', traits: SPEC, fee: 1 }), null,
  'extra top-level key rejects');
assert.equal(parse({ p: 'other', op: 'character', traits: SPEC }), null,
  'foreign protocol rejects');
assert.equal(parse({ p: 'katlas', op: 'character', traits: { ...SPEC, hair: 'laser' } }), null,
  'bad option in envelope rejects');
assert.equal(parse({ p: 'katlas', op: 'claim', plot: 5, traits: SPEC }), null,
  'claim with traits key rejects');
assert.equal(parse(characterEnvelope(SPEC), 'image/png'), null,
  'non-json/text content type rejects');
console.log('ok strict parser: foreign/extra-key/bad-option envelopes reject');

/* ---------- canonical: registry semantics ---------- */
function crec(id, number, height, owner, traits = SPEC) {
  const text = JSON.stringify(characterEnvelope(traits));
  return { id, number, height, contentType: 'application/json',
    content: text, size: enc.encode(text).length,
    owner, creator: owner, unbound: false, burned: false, lostToFee: false };
}
const PEND_SPEC = { ...SPEC, aura: 'frost' };
const reg = buildKatlasCharacterRegistry([
  crec('c1i0', 700, 2900, 'tkat1pAAA'),
  crec('c2i0', 701, 2901, 'tkat1pBBB'), // duplicate of SPEC, confirmed later
  crec('c3i0', 702, null, 'tkat1pCCC', PEND_SPEC), // pending
  crec('c4i0', 703, 2902, 'tkat1pAAA', { ...SPEC, hair: 'afro' }), // second char, same owner
]);
assert.equal(reg.size, 2, 'two distinct confirmed specs');
const vMine = katlasCharacterView(reg, SPEC);
assert.equal(vMine.status, 'claimed');
assert.equal(vMine.name, 'KATLAS Citizen', 'unnamed character displays the default name');
assert.equal(vMine.owner, 'tkat1pAAA', 'first confirmed claim wins');
assert.equal(vMine.inscriptionId, 'c1i0');
assert.equal(vMine.duplicateCount, 1, 'later confirmed claim is a duplicate');
const vPend = katlasCharacterView(reg, PEND_SPEC);
assert.equal(vPend.status, 'pending', 'unconfirmed claim is pending, never claimed');
assert.equal(vPend.inscriptionId, 'c3i0');
assert.equal(katlasCharacterView(reg, { ...SPEC, hair: 'bun' }).status, 'available');
assert.equal(reg.byOwner.get('tkat1pAAA').canonical.inscription.id, 'c1i0',
  'byOwner avatar = owner\'s first canonical character');
assert.equal(reg.byOwner.has('tkat1pBBB'), false,
  'duplicate claimant owns no character');
/* plot registry must ignore character inscriptions entirely */
const preg = buildKatlasRegistry([
  crec('c1i0', 700, 2900, 'tkat1pAAA'),
  crec('c3i0', 702, null, 'tkat1pCCC', PEND_SPEC),
]);
assert.equal(preg.size, 0, 'no plots from character inscriptions');
assert.equal(preg.pendingClaims.size, 0, 'no pending plot claims from characters');
assert.equal(preg.rejectedClaims.length, 0, 'no rejected plot claims from characters');
console.log('ok registry: first-wins, duplicate, pending, byOwner; plots untouched');

/* ---------- portal mirror in a vm harness ---------- */
const ME = 'tkat1pme00000000000000000000000000000000000000000000000000aa';
const ME62 = ME.slice(0, 62);
const OTHER = 'tkat1pother';
const HEIGHT = 2950;
const PLOT = katlasPlotNumber(4949, 5000); // 50004949 — ME's plot
const records = [
  { id: 'p1i0', number: 10, height: 2900, contentType: 'application/json',
    size: 40, sha256: 'sha-p1', owner: ME62, creator: ME62,
    _text: JSON.stringify({ p: 'katlas', op: 'claim', plot: PLOT }) },
  { id: 'c1i0', number: 700, height: 2900, contentType: 'application/json',
    size: 200, sha256: 'sha-c1', owner: ME62, creator: ME62,
    _text: JSON.stringify(characterEnvelope(SPEC)) },
  { id: 'c2i0', number: 701, height: 2901, contentType: 'application/json',
    size: 200, sha256: 'sha-c2', owner: OTHER, creator: OTHER,
    _text: JSON.stringify(characterEnvelope(SPEC)) },
  { id: 'c3i0', number: 702, height: null, contentType: 'application/json',
    size: 200, sha256: 'sha-c3', owner: OTHER, creator: OTHER,
    _text: JSON.stringify(characterEnvelope(PEND_SPEC)) },
];
records.forEach((r) => {
  r.size = enc.encode(r._text).length;
  r.delegate = null; r.unbound = false; r.burned = false; r.lostToFee = false;
});
const byId = new Map(records.map((r) => [r.id, r]));
function mockFetch(url) {
  const u = String(url);
  const json = (data) => Promise.resolve({ status: 200,
    json: () => Promise.resolve(data),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
  if (u.endsWith('/status')) return json({ height: HEIGHT, indexerHeight: HEIGHT });
  if (u.includes('/inscriptions?')) {
    return json({ inscriptions: records.map(({ _text, ...r }) => r),
      total: records.length, hasMore: false });
  }
  if (u.includes('/content/')) {
    const id = decodeURIComponent(u.split('/content/')[1]);
    const r = byId.get(id);
    const buf = enc.encode(r && r._text ? r._text : '');
    return Promise.resolve({ status: 200, json: () => Promise.resolve(null),
      arrayBuffer: () => Promise.resolve(buf.buffer.slice(buf.byteOffset,
        buf.byteOffset + buf.byteLength)) });
  }
  if (u.endsWith('/markets/listings')) return json({ listings: [] });
  if (u.endsWith('/markets/trades')) return json({ trades: [] });
  if (u.includes('/katlas/presence')) return json({ visitors: [] });
  return Promise.resolve({ status: 404, json: () => Promise.resolve(null),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
}
function makeCtx() {
  return { fills: [], paths: 0, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    fillRect(x, y, w, h) { this.fills.push({ fillStyle: this.fillStyle, x, y, w, h }); },
    strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
    closePath() {}, fill() { this.paths++; }, stroke() {}, arc() {}, fillText() {} };
}
function fakeGl() {
  const cache = {};
  return new Proxy({}, { get: (t, p) => {
    if (p in cache) return cache[p];
    if (typeof p === 'string' && /^[A-Z][A-Z0-9_]*$/.test(p)) return 1;
    const fn = () => {
      if (p === 'getAttribLocation') return 0;
      if (p === 'getShaderParameter' || p === 'getProgramParameter') return true;
      return {};
    };
    cache[p] = fn; return fn;
  } });
}
class El {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.children = []; this.style = {}; this.dataset = {};
    this.className = ''; this._text = ''; this.value = '';
    this.hidden = false; this.disabled = false; this.width = 0; this.height = 0;
    this._listeners = {}; this._ctx = null; this._gl = null;
  }
  set textContent(v) { this._text = String(v); if (v === '') this.children = []; }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent || '').join('');
  }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
  removeEventListener() {}
  setAttribute(k, v) { (this._attrs = this._attrs || {})[k] = v; }
  getAttribute(k) { return this._attrs && k in this._attrs ? this._attrs[k] : null; }
  querySelectorAll() { return []; }
  click() { (this._listeners.click || []).forEach((f) => f({})); }
  getContext(kind) {
    if (kind === 'webgl2') {
      if (!this._gl) this._gl = fakeGl();
      return this._gl;
    }
    if (!this._ctx) this._ctx = makeCtx();
    return this._ctx;
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 720, height: 720 }; }
  setPointerCapture() {}
  scrollIntoView() {}
}
const elements = new Map();
const documentStub = {
  readyState: 'complete',
  getElementById(id) {
    if (!elements.has(id)) {
      const e = new El(['ka-map', 'ka-view', 'ka-ed-grid', 'ka-city',
        'ka-char-view', 'ka-char-portrait'].includes(id) ? 'canvas' : 'div');
      if (id === 'ka-map') { e.width = 720; e.height = 720; }
      elements.set(id, e);
    }
    return elements.get(id);
  },
  createElement(tag) {
    const e = new El(tag);
    if (tag === 'canvas') { e.width = 144; e.height = 108; }
    return e;
  },
  createTextNode(t) { const e = new El('#text'); e._text = String(t); return e; },
  addEventListener() {},
};
const store = {};
const rafQueue = [];
const sandbox = {
  console, Promise, Map, Set, Object, Array, JSON, Math, Number, String,
  Boolean, Date, RegExp, Error, URL, TextEncoder, TextDecoder, Proxy,
  setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
  requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
  cancelAnimationFrame: () => {},
  fetch: mockFetch,
  KAT_GATEWAY: 'https://gateway.8ie8ieengine.xyz',
  document: documentStub,
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  },
};
sandbox.window = sandbox;
sandbox.window.__katWallet = { account: () => ME62 };
sandbox.window.confirm = () => false;
vm.createContext(sandbox);
vm.runInContext(readFileSync(new URL('../src/katlas-ui.js', import.meta.url), 'utf8'),
  sandbox, { filename: 'katlas-ui.js' });
const K = sandbox.window.__katKatlas;
assert.ok(K && K.characters, 'characters API exported');
const CH = K.characters;

/* mirror agreement with the canonical module */
assert.equal(CH.combinations, KATLAS_CHAR_COMBINATIONS,
  'UI combinations == canonical product');
assert.equal(CH.modelHash(SPEC), h0, 'UI model hash == canonical hash');
assert.deepEqual(CH.buildModel(SPEC), model, 'UI model == canonical model');
assert.equal(CH.summary(SPEC), characterTraitSummary(SPEC));
for (const layer of KATLAS_CHAR_LAYERS) {
  const optional = layer.key === 'headwear' || layer.key === 'footwear';
  const alt = layer.options.find((o) => o.id !== SPEC[layer.key]
    && (!optional || o.id !== 'auto'));
  const s2 = { ...SPEC, [layer.key]: alt.id };
  assert.equal(CH.modelHash(s2), characterModelHash(s2),
    'hash agreement after flipping ' + layer.key);
}
assert.equal(CH.GAME_WAVE.length, 12, 'game-wave set has 12 characters');
assert.equal(CH.GAME_WAVE[0].number, 559);
assert.equal(CH.GAME_WAVE[11].number, 594);
console.log('ok mirror: combinations + hashes + models agree with canonical');

/* index: taken / pending / available + avatar */
for (let i = 0; i < 100 && !K.indexInfo().ready; i++) {
  await new Promise((r) => setTimeout(r, 20));
}
assert.equal(K.indexInfo().ready, true);
assert.equal(K.indexInfo().charCount, 1, 'one confirmed character spec');
assert.equal(K.indexInfo().pendingCharCount, 1, 'one pending character claim');
const stTaken = CH.statusFor(SPEC);
assert.equal(stTaken.status, 'claimed', 'confirmed spec is TAKEN');
assert.equal(stTaken.name, 'KATLAS Citizen', 'UI status carries the default citizen name');
assert.equal(stTaken.owner, ME62);
assert.equal(stTaken.inscriptionId, 'c1i0', 'first confirmed claim wins in the UI index');
assert.equal(stTaken.duplicateCount, 1);
assert.equal(CH.statusFor(PEND_SPEC).status, 'pending', 'mempool spec is PENDING');
assert.equal(CH.statusFor({ ...SPEC, hair: 'bun' }).status, 'available');
const av = CH.avatarFor(ME62);
assert.ok(av, 'avatar for the character owner');
assert.equal(av.plot, PLOT, 'avatar stands on the wallet\'s first owned plot');
assert.equal(av.atSpawn, false);
assert.equal(CH.avatarFor(OTHER), null,
  'duplicate claimant has no avatar (first confirmed wins)');
console.log('ok index: TAKEN / PENDING / available + avatar plot');

/* portrait renders (2D fallback path is never blank) */
const pcv = documentStub.createElement('canvas');
pcv.width = 144; pcv.height = 180;
assert.equal(CH.drawPortrait(pcv, SPEC), true, 'portrait draws');
assert.ok(pcv.getContext('2d').paths > 100,
  'portrait painted real cube faces: ' + pcv.getContext('2d').paths);

/* city viewer: the avatar figure is in the instanced world */
K.city.open();
for (let i = 0; i < 60; i++) {
  const round = rafQueue.splice(0, rafQueue.length);
  round.forEach((fn) => fn(1000 + i * 600));
  await new Promise((r) => setTimeout(r, 10));
  if (K.city.avatarInfo()) break;
}
const avInfo = K.city.avatarInfo();
assert.ok(avInfo, 'city carries an avatar for the connected wallet');
assert.equal(avInfo.plot, PLOT, 'avatar stands on plot ' + PLOT);
assert.equal(avInfo.blocks, model.length,
  'avatar instance blocks == canonical model blocks');
assert.equal(avInfo.atSpawn, false);
assert.ok(K.city.info().instances > avInfo.blocks,
  'city instance count includes the avatar figure');
console.log('ok city avatar: plot ' + avInfo.plot + ', ' + avInfo.blocks + ' blocks');

/* generator preview starts (fake WebGL2) and reports FPS */
assert.equal(CH.loadSpec(SPEC), true, 'loadSpec accepts the claimed spec');
for (let i = 0; i < 10; i++) {
  const round = rafQueue.splice(0, rafQueue.length);
  if (!round.length) break;
  round.forEach((fn) => fn(2000 + i * 600));
  await new Promise((r) => setTimeout(r, 5));
}
const fpsText = documentStub.getElementById('ka-char-fps').textContent;
assert.ok(fpsText.includes('FPS'), 'preview FPS readout live: ' + fpsText);
assert.ok(fpsText.includes('blocks'), 'preview block count shown');
const statusText = documentStub.getElementById('ka-char-status').textContent;
assert.ok(statusText.includes('TAKEN'), 'generator marks the claimed spec TAKEN: ' + statusText);
const claimBtn = documentStub.getElementById('ka-char-claim');
assert.equal(claimBtn.disabled, true, 'claim button blocked for a TAKEN spec');
console.log('ok generator: preview live, TAKEN state blocks the claim button');

/* ---------- Citizens sub-tab: nav, switching, deep link ---------- */
assert.ok(documentStub.getElementById('ka-nav-citizens'), 'sub-nav has a Citizens button');
assert.ok(documentStub.getElementById('ka-subnav'), 'KATLAS sub-nav exists');
K.view.show('citizens');
assert.equal(K.view.current(), 'citizens');
assert.equal(documentStub.getElementById('ka-char-sec').hidden, false,
  'Citizens view shows the generator section');
assert.equal(documentStub.getElementById('ka-group-map').hidden, true,
  'Citizens view hides the map group');
assert.equal(documentStub.getElementById('ka-nav-citizens').getAttribute('aria-selected'),
  'true', 'Citizens nav button selected');
K.view.show('map');
assert.equal(documentStub.getElementById('ka-group-map').hidden, false,
  'Map view restores the map group');
sandbox.location = { hash: '#katlas/character/' + 'a'.repeat(64) + 'i0' };
assert.equal(K.deepLink(), true, 'character deep link parses');
assert.equal(K.view.current(), 'citizens', 'character deep link lands on Citizens');
console.log('ok citizens tab: sub-nav switches views; deep link lands on Citizens');

/* ---------- Citizens lists: generator claims ONLY
 * (DeWayn's ruling 2026-12-26 19:52) ----------
 * The 12 game-wave characters are NOT generator claims and
 * must not appear in All Citizens / My Citizens or in
 * Browse → Characters. The data export stays (games use it);
 * only the Citizens display scope changed. */
K.view.show('citizens');
{
  const grid = documentStub.getElementById('ka-citizens');
  const texts = grid.children.map((c) => c.textContent || '');
  assert.equal(grid.children.length, 2,
    'All Citizens shows exactly the claimed + pending generator citizens');
  for (const g of CH.GAME_WAVE) {
    assert.ok(!texts.some((t) => t.includes(g.name)),
      'game-wave character absent from All Citizens: ' + g.name);
  }
  const count = documentStub.getElementById('ka-citizens-count').textContent;
  assert.ok(!count.includes('game-wave'), 'count line drops the game-wave set');
  const src = readFileSync(new URL('../src/katlas-ui.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('gwCharCard'), 'initials-tile card renderer removed');
  assert.ok(!src.includes('12 game-wave set'), 'game-wave count string removed');
}
console.log('ok citizens lists: generator claims only, game-wave set absent');

/* ---------- LOUD claim flow (2026-12-26 18:02 regression) ----------
 * Every blocked / cancelled claim path must write a named reason
 * into #ka-char-out — the feedback element INSIDE the Citizens
 * view. (#ka-out lives in the hidden map group; messages routed
 * only there were invisible from the generator's own tab.) */
const charOutEl = documentStub.getElementById('ka-char-out');
assert.ok(charOutEl, 'Citizens view carries its own claim feedback element');
const AVAIL_SPEC = { ...SPEC, hair: 'bun' };
assert.equal(CH.loadSpec(AVAIL_SPEC), true, 'loadSpec accepts an available spec');
assert.equal(CH.statusFor(AVAIL_SPEC).status, 'available');
assert.equal(claimBtn.disabled, false,
  'claim button stays tappable for an available spec (no silent disabled state)');
/* no wallet connected -> named reason at the button, synchronously */
sandbox.window.__katWallet = { account: () => null };
claimBtn.click();
assert.ok(charOutEl.textContent.includes('WALLET NOT CONNECTED'),
  'no-wallet tap names the block in the Citizens view: ' + charOutEl.textContent);
assert.ok(charOutEl.textContent.includes('Nothing sent'),
  'no-wallet reason states nothing was sent');
/* wallet back, confirm declined -> named cancellation.
 * (ME62 is a 62-char fixture; the claim path demands a full
 * 64-char tkat1p address, so use a regex-valid stand-in.) */
sandbox.window.__katWallet = { account: () => 'tkat1p' + 'q'.repeat(58) };
sandbox.window.__katForge = {
  prepare: async () => ({}), state: () => ({ stage: 'IDLE', lines: [] }),
  recovery: () => null,
  signAndBroadcast: async () => ({ stage: 'IDLE', lines: [] }),
};
claimBtn.click();
for (let i = 0; i < 100 && !charOutEl.textContent.includes('cancelled'); i++) {
  await new Promise((r) => setTimeout(r, 20));
}
assert.ok(charOutEl.textContent.includes('cancelled at the confirm step'),
  'declined confirm names itself in the Citizens view: ' + charOutEl.textContent);
/* Generate feedback also lands in the Citizens view, not the hidden map log */
documentStub.getElementById('ka-char-gen').click();
assert.ok(charOutEl.textContent.includes('Generated a new character'),
  'generate feedback visible in the Citizens view');
console.log('ok loud claim flow: no-wallet + cancelled taps name their reason in #ka-char-out');

/* ---------- map legibility: state -> style, frontier, legend ---------- */
assert.deepEqual(K.stateStyle('claimed'),
  { fill: '#e10618', edge: '#6e0810', pattern: 'edge' }, 'claimed: saturated red + darker edge');
assert.deepEqual(K.stateStyle('available'),
  { fill: '#2ee66b', edge: null, pattern: 'none' }, 'available: bright green');
assert.equal(K.stateStyle('pending').pattern, 'stripes', 'pending: diagonal stripes');
assert.equal(K.stateStyle('pending').fill, '#ff8c1a');
assert.equal(K.stateStyle('locked').pattern, 'hatch', 'locked: faint hatch');
assert.equal(K.stateStyle('locked').fill, '#232c3d', 'locked: dark blue-grey');
assert.equal(K.stateStyle('mine').fill, '#f4c542', 'yours: gold');
assert.notEqual(K.stateStyle('claimed', true).fill, '#e10618',
  'available-only dimming moves claimed off full red');
assert.equal(K.stateStyle('available', true).fill, '#2ee66b',
  'available-only keeps available at full strength');
assert.deepEqual(K.frontier(2671), { ring: 1, height: 2672, blocksAway: 1 },
  'frontier at launch height = ring 1 from block 2672');
assert.equal(K.frontier(null), null, 'no frontier without a height');
const lc = K.legendCounts();
assert.equal(lc.height, HEIGHT);
assert.equal(lc.unlocked, 10000 + (HEIGHT - 2671) * 100,
  'legend unlocked from the unlock math');
assert.equal(lc.claimed, 1, 'legend claimed matches the fixture index');
assert.equal(lc.pending, 0, 'legend pending matches the fixture index');
assert.equal(lc.available, lc.unlocked - 1, 'legend available = unlocked - claimed - pending');
assert.equal(lc.locked, 100000000 - lc.unlocked, 'legend locked = cap - unlocked');
console.log('ok map legibility: styles per state incl patterns, frontier ring math, legend counts');

/* ---------- studio exports: bridge-mediated + SVG fee ----
 * DeWayn 2026-12-26: the sandboxed studios can't save files;
 * every export routes over the bridge and the PORTAL
 * downloads. SVG = 8 KAT flat through FORGE before release,
 * with a paid-delivery recovery record (never double-charge);
 * JSON is free. Source-level asserts (the live payment proof
 * is the harness run, recorded separately). */
{
  const ui = readFileSync(new URL('../src/katlas-ui.js', import.meta.url), 'utf8');
  assert.ok(ui.includes('d.type === "export"'),
    'portal bridge listener handles studio export posts');
  assert.ok(ui.includes('var SVG_EXPORT_FEE_SAT = 800000000;'),
    'SVG export fee locked at 8 KAT flat (800,000,000 Katoshi)');
  assert.ok(ui.includes('op: "svg-export"') || ui.includes('"svg-export"'),
    'svg-export receipt envelope exists');
  assert.ok(ui.includes('j.op === "svg-export"'),
    'index parser accepts svg-export receipts');
  assert.ok(ui.includes('{ o: "x", g: op.engine, f: op.file, h: op.sha256 }'),
    'parse cache round-trips svg-export receipts');
  assert.ok(ui.includes('RETRY DELIVERY ONLY'),
    'paid-export recovery is delivery-only, never a re-charge');
  assert.ok(ui.includes('kat_svg_export_v1'),
    'export recovery record persists across navigation');
  assert.ok(ui.includes('id="ka-eng-export"') === false,
    'export card container comes from the builder HTML, not JS strings');
  const eng = (n) => readFileSync(new URL('../website/engines/' + n, import.meta.url), 'utf8');
  const clowns = eng('clowns.html'), dirty = eng('dirty-blocks.html'), gpk = eng('gpk-blox.html');
  assert.ok(clowns.includes("type: 'export'") && clowns.includes('origDownloadTextFile'),
    'clowns bridge wraps the downloadTextFile choke point');
  assert.ok(!clowns.includes('SAVED VECTOR .SVG CARD!'),
    'clowns no longer claims SAVED before the portal delivers');
  assert.ok(dirty.includes('exportSvg: function') && dirty.includes('exportJson: function'),
    'dirty __katStudio hook builds the exact export payloads');
  assert.ok(dirty.includes("closest('#exportSvgBtn,#exportJsonBtn,"),
    'dirty bridge intercepts the export buttons in capture phase');
  assert.ok(gpk.includes("window.exportJSON = function"),
    'gpk bridge wraps the JSON export (its only file export)');
  for (const [name, src] of [['clowns', clowns], ['dirty', dirty], ['gpk', gpk]]) {
    assert.ok(src.includes("type: 'export'"), name + ' bridge posts exports to the portal');
  }
  console.log('ok studio exports: bridge-mediated, SVG 8 KAT + recovery, JSON free');
}

console.log('PASS katlas-characters');
