/* KATLAS engine citizens (DeWayn's own generators, 2026-12-26):
 * The Dirty Blocks / Clowns on the Block / GPK Blox.
 * Locks: (1) the canonical src/katlas-engines.js validators agree
 * with the ES5 mirror embedded in the built page, (2) the parser
 * accepts engine envelopes and stays strict (unknown engines,
 * engine+traits mixes, malformed specs all rejected), (3) the
 * registry keys engine citizens by engine + canonical spec and
 * never maps them into the voxel byOwner avatars, (4) voxel
 * citizens (#619) are untouched by the engine work.
 * Run: node tests/katlas-engines.mjs */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {
  KATLAS_ENGINES, validateEngineSpec, validateEngineSpecVerbose,
  engineSpecKey,
  engineCharacterEnvelope, engineCombinations,
} from '../src/katlas-engines.js';
import {
  parseKatlasInscription, buildKatlasCharacterRegistry,
  katlasEngineCharacterView,
} from '../src/katlas.js';
import { validateCharacterTraits } from '../src/katlas-characters.js';

let checks = 0;
function ok(cond, msg) { assert.ok(cond, msg); checks++; }
const enc = new TextEncoder();
function parse(obj) {
  return parseKatlasInscription('application/json', JSON.stringify(obj));
}

/* ---------- canonical validators ---------- */
ok(Object.keys(KATLAS_ENGINES).sort().join(',')
  === 'clowns,dirty-blocks,gpk-blox', 'three engines registered');
for (const id of Object.keys(KATLAS_ENGINES)) {
  ok(engineCombinations(id) === 49766400,
    id + ': 49,766,400 catalog combinations (8 catalog dims)');
}
const dirtySpec = { seed: 1985042, skin: 0, accent: 0, shirtColor: 0,
  pantsColor: 0, face: 0, shirt: 0, head: 0, body: 0,
  flies: true, fumes: false };
ok(validateEngineSpec('dirty-blocks', dirtySpec), 'dirty spec validates');
ok(validateEngineSpec('dirty-blocks',
  { ...dirtySpec, seed: 4294967295 }), 'dirty seed uint32 max ok');
ok(!validateEngineSpec('dirty-blocks',
  { ...dirtySpec, seed: 4294967296 }), 'dirty seed over uint32 rejected');
ok(!validateEngineSpec('dirty-blocks',
  { ...dirtySpec, skin: 10 }), 'dirty skin index out of range rejected');
ok(!validateEngineSpec('dirty-blocks',
  { ...dirtySpec, extra: 1 }), 'dirty extra key rejected');
const clownSpec = { seed: 851985, skin: 1, accent: 2, shirtColor: 3,
  pantsColor: 4, face: 5, shirt: 6, head: 7, body: 2 };
ok(validateEngineSpec('clowns', clownSpec), 'clowns spec validates');
ok(!validateEngineSpec('clowns', { ...clownSpec, flies: true }),
  'clowns spec with flies key rejected (engine has no such field)');
ok(!validateEngineSpec('clowns', { ...clownSpec, seed: 10000000 }),
  'clowns seed above 9,999,999 rejected');
const gpkSpec = { seed: 104829, skin: '#6DFF4F', accent: '#22C55E',
  shirtColor: '#1E293B', pantsColor: '#1E3A8A', face: 'snot',
  shirt: 'trash', head: 'bald', body: 'normal',
  flies: false, fumes: true };
const gpkValid = validateEngineSpec('gpk-blox', gpkSpec);
ok(gpkValid, 'gpk spec validates');
ok(gpkValid && gpkValid.skin === '#6DFF4F', 'gpk hex canonicalised');
ok(!validateEngineSpec('gpk-blox', { ...gpkSpec, seed: 0 }),
  'gpk seed 0 rejected (his applySeed clamps 1..9999999)');
ok(!validateEngineSpec('gpk-blox', { ...gpkSpec, skin: '#000000' }),
  'gpk off-palette hex rejected');
ok(!validateEngineSpec('gpk-blox', { ...gpkSpec, face: 'nope' }),
  'gpk unknown face id rejected');
ok(!validateEngineSpec('nope-engine', dirtySpec), 'unknown engine rejected');
ok(engineSpecKey('dirty-blocks', dirtySpec)
  !== engineSpecKey('clowns', clownSpec), 'identity includes the engine');

/* ---------- verbose validator (2026-12-26 loud failures) ----
 * The portal names the failing field for every rejected
 * studio spec; the canonical verbose validator and the plain
 * one must agree on every input, and the named field must be
 * the one that is actually wrong. */
{
  const vOk = validateEngineSpecVerbose('dirty-blocks', dirtySpec);
  ok(vOk.ok && vOk.spec.seed === dirtySpec.seed,
    'verbose: valid dirty spec passes with canonical spec');
  const cases = [
    ['dirty-blocks', { ...dirtySpec, seed: 4294967296 }, 'seed'],
    ['dirty-blocks', { ...dirtySpec, skin: 10 }, 'skin'],
    ['dirty-blocks', { ...dirtySpec, extra: 1 }, 'extra'],
    ['dirty-blocks', { seed: 5 }, 'skin'],
    ['clowns', { ...clownSpec, flies: true }, 'flies'],
    ['clowns', { ...clownSpec, seed: 10000000 }, 'seed'],
    ['gpk-blox', { ...gpkSpec, skin: '#000000' }, 'skin'],
    ['gpk-blox', { ...gpkSpec, face: 'nope' }, 'face'],
    ['gpk-blox', { ...gpkSpec, flies: 'yes' }, 'flies'],
    ['nope-engine', dirtySpec, 'engine'],
    ['clowns', null, 'spec'],
    ['clowns', [1, 2], 'spec'],
  ];
  for (const [eng, spec, field] of cases) {
    const v = validateEngineSpecVerbose(eng, spec);
    ok(!v.ok && v.field === field && typeof v.reason === 'string'
      && v.reason.length > 0,
      'verbose names field "' + field + '" for ' + eng);
    ok(validateEngineSpec(eng, spec) === null,
      'plain validator agrees (null) for ' + eng + '/' + field);
  }
  for (const [eng, spec] of [['dirty-blocks', dirtySpec],
      ['clowns', clownSpec], ['gpk-blox', gpkSpec]]) {
    const v = validateEngineSpecVerbose(eng, spec);
    ok(v.ok && JSON.stringify(v.spec)
      === JSON.stringify(validateEngineSpec(eng, spec)),
      'verbose/plain canonical specs identical for ' + eng);
  }
}

/* ---------- envelope + parser ---------- */
const env = engineCharacterEnvelope('clowns', clownSpec, 'Blaze Runner');
ok(env && env.p === 'katlas' && env.op === 'character'
  && env.engine === 'clowns' && !('traits' in env)
  && env.name === 'Blaze Runner', 'envelope shape: engine + spec, no traits');
const parsed = parse(env);
ok(parsed && parsed.op === 'character' && parsed.engine === 'clowns'
  && parsed.name === 'Blaze Runner', 'parser accepts the engine envelope');
ok(parse({ p: 'katlas', op: 'character', engine: 'clowns',
  spec: clownSpec, traits: {} }) === null, 'engine + traits mix rejected');
ok(parse({ p: 'katlas', op: 'character', engine: 'clowns' }) === null,
  'engine without spec rejected');
ok(parse({ p: 'katlas', op: 'character', engine: 'threejs-thing',
  spec: clownSpec }) === null, 'unknown engine in envelope rejected');

/* ---------- registry: engine citizens keyed, never voxel-mapped ---------- */
function crec(id, number, height, owner, envObj) {
  const text = JSON.stringify(envObj);
  return { id, number, height, contentType: 'application/json',
    content: text, size: enc.encode(text).length,
    owner, creator: owner, unbound: false, burned: false,
    lostToFee: false };
}
const reg = buildKatlasCharacterRegistry([
  crec('e1i0', 700, 2900, 'tkat1pAAA', env),
  crec('e2i0', 619, 2600, 'tkat1pAAA',
    { p: 'katlas', op: 'character', traits: {
      body: 'male', skin: 'tan', hair: 'fade', hairColor: 'black',
      face: 'chill', outfit: 'hoodie', accessory: 'none',
      aura: 'none' } }),
]);
ok(reg.size === 2, 'registry holds voxel + engine citizens');
const engEntry = [...reg.values()].find(e => e.engine === 'clowns');
ok(engEntry && engEntry.traits === null && engEntry.spec
  && engEntry.name === 'Blaze Runner',
  'engine entry carries spec, no traits');
const avatar = reg.byOwner.get('tkat1pAAA');
ok(avatar && !avatar.engine
  && avatar.canonical.inscription.id === 'e2i0',
  'byOwner city avatar is the voxel citizen, never the engine one');
const view = katlasEngineCharacterView(reg, 'clowns', clownSpec);
ok(view && view.status === 'claimed' && view.number === 700
  && view.owner === 'tkat1pAAA', 'engine view reports the claim');
const viewFree = katlasEngineCharacterView(reg, 'clowns',
  { ...clownSpec, seed: 42 });
ok(viewFree && viewFree.status === 'available',
  'unclaimed spec is available');

/* ---------- UI mirror agreement (src/katlas-ui.js in a vm,
 * the same fake-DOM harness pattern as katlas-characters.mjs) ---------- */
function makeCtx() {
  return { fills: [], fillStyle: '', strokeStyle: '', lineWidth: 1,
    font: '', fillRect() {}, strokeRect() {}, beginPath() {},
    moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {},
    arc() {}, fillText() {} };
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
    this.hidden = false; this.disabled = false;
    this.width = 0; this.height = 0;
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
    if (kind === 'webgl2') { if (!this._gl) this._gl = fakeGl(); return this._gl; }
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
function mockFetch(url) {
  const u = String(url);
  const json = (data) => Promise.resolve({ status: 200,
    json: () => Promise.resolve(data),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
  if (u.endsWith('/status')) return json({ height: 3000, indexerHeight: 3000 });
  if (u.includes('/inscriptions?')) {
    return json({ inscriptions: [], total: 0, hasMore: false });
  }
  if (u.endsWith('/markets/listings')) return json({ listings: [] });
  if (u.endsWith('/markets/trades')) return json({ trades: [] });
  if (u.includes('/katlas/presence')) return json({ visitors: [] });
  return Promise.resolve({ status: 404, json: () => Promise.resolve(null),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
}
const store = {};
const sandbox = {
  console, Promise, Map, Set, Object, Array, JSON, Math, Number, String,
  Boolean, Date, RegExp, Error, URL, TextEncoder, TextDecoder, Proxy,
  setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
  requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
  fetch: mockFetch,
  KAT_GATEWAY: 'https://gateway.8ie8ieengine.xyz',
  document: documentStub,
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  },
};
sandbox.window = sandbox;
sandbox.window.confirm = () => false;
sandbox.addEventListener = () => {};
sandbox.removeEventListener = () => {};
vm.createContext(sandbox);
vm.runInContext(readFileSync(new URL('../src/katlas-ui.js', import.meta.url),
  'utf8'), sandbox, { filename: 'katlas-ui.js' });
const M = sandbox.__katKatlas;
ok(M && M.characters && M.characters.engines, 'UI exposes engine API');
const page = readFileSync(new URL('../website/index.html', import.meta.url),
  'utf8');
ok(page.includes('ka-eng-frame-slot') && page.includes('engineStatusFor'),
  'built page carries the engine panel + API');
for (const [id, spec] of [['dirty-blocks', dirtySpec],
    ['clowns', clownSpec], ['gpk-blox', gpkSpec]]) {
  const mv = M.characters.validateEngineSpec(id, spec);
  const cv = validateEngineSpec(id, spec);
  ok(JSON.stringify(mv) === JSON.stringify(cv),
    id + ': built-page mirror validates identically');
  ok(M.characters.engineSpecKey(id, spec) === engineSpecKey(id, spec),
    id + ': built-page mirror keys identically');
}
ok(M.characters.validateEngineSpec('clowns',
  { ...clownSpec, flies: true }) === null,
  'built-page mirror rejects clowns+flies too');
/* verbose mirror agreement: same field + same reason text */
for (const [eng, spec] of [
    ['dirty-blocks', { ...dirtySpec, skin: 10 }],
    ['dirty-blocks', { ...dirtySpec, seed: 4294967296 }],
    ['clowns', { ...clownSpec, flies: true }],
    ['gpk-blox', { ...gpkSpec, skin: '#000000' }],
    ['gpk-blox', { ...gpkSpec, face: 'nope' }],
    ['dirty-blocks', dirtySpec]]) {
  const mv = M.characters.validateEngineSpecVerbose(eng, spec);
  const cv = validateEngineSpecVerbose(eng, spec);
  ok(JSON.stringify(mv) === JSON.stringify(cv),
    'verbose mirror agrees for ' + eng + ' (' + (cv.field || 'ok') + ')');
}

/* ---------- #619 voxel regression ---------- */
const spec619 = validateCharacterTraits({
  body: 'female-broad', skin: 'espresso', hair: 'dreads',
  hairColor: 'gold', face: 'star', outfit: 'guardian-armor',
  accessory: 'black-halo', aura: 'white-halo',
  headwear: 'guardian-helm', footwear: 'guardian-boots' });
ok(spec619, 'voxel #619 spec still validates');

console.log('katlas-engines: ' + checks + ' checks passed');
