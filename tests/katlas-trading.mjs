/* KATLAS trading (DeWayn 2026-12-26): plots and citizens are
 * listable, buyable and sellable on the existing Marketplace.
 * This suite proves:
 *  1. the markets-ui KATLAS envelope classifier is strict —
 *     valid claim -> plot, valid character -> citizen, and
 *     every malformed / foreign envelope stays an ordinary
 *     inscription (never guessed into a category);
 *  2. the mirrored trait option lists in markets-ui.js are
 *     byte-equal to the canonical src/katlas-characters.js
 *     tables (no drift);
 *  3. category counts / filtering are pure and exact;
 *  4. rendered Marketplace cards: Plots and Citizens sub-tabs,
 *     plot cards (coords + district + claim #), citizen cards
 *     (portrait + name or "KATLAS Citizen" + traits), grouped
 *     collection headers, and NO USD anywhere in market UI;
 *  5. the built portal carries every List-for-sale surface
 *     (wallet Characters cards, Citizens view, KATLAS plot
 *     panel) and both plain-words sale warnings.
 * Run: node tests/katlas-trading.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { KATLAS_CHAR_LAYERS } from '../src/katlas-characters.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src', 'markets-ui.js'), 'utf8');

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok ' + name); };
const atest = async (name, fn) => { await fn(); passed++; console.log('ok ' + name); };

/* ---- load markets-ui in a vm (no DOM, no network) ---- */
const sandbox = { console, crypto, AbortSignal, URL,
  fetch: () => Promise.reject(new Error('no net in test')),
  document: { readyState: 'complete', getElementById: () => null,
    addEventListener: () => {} },
  window: {} };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const M = sandbox.__katMarkets;
assert.ok(M && typeof M.classifyKatlasContent === 'function',
  '__katMarkets exposes the KATLAS classifier');

const CLAIM = JSON.stringify({ p: 'katlas', op: 'claim', plot: 50005000 });
const CITIZEN = JSON.stringify({ p: 'katlas', op: 'character',
  traits: { body: 'female', skin: 'amber', hair: 'ponytail',
    hairColor: 'purple', face: 'star', outfit: 'circuit-bomber',
    accessory: 'vinyl-charm', aura: 'neon-pink',
    headwear: 'sentinel-visor', footwear: 'circuit-kicks' },
  name: 'Blaze Runner' });
const CITIZEN_NONAME = JSON.stringify({ p: 'katlas', op: 'character',
  traits: { body: 'male', skin: 'sand', hair: 'waves',
    hairColor: 'brown', face: 'happy', outfit: 'hoodie',
    accessory: 'cap', aura: 'neon-green' } });

test('classifier: claim envelope -> plot with coords', () => {
  assert.deepEqual(M.classifyKatlasContent('application/json', CLAIM),
    { kind: 'plot', plot: 50005000 });
  assert.deepEqual(M.classifyKatlasContent('text/plain; charset=utf-8', CLAIM),
    { kind: 'plot', plot: 50005000 });
  assert.deepEqual(M.katlasCoords(50005000), { x: 5000, y: 5000 });
  assert.equal(M.katlasDistrictName(5000, 5000), 'Genesis District');
  assert.equal(M.katlasDistrictName(0, 0), 'District -50, -50');
});

test('classifier: character envelope -> citizen, name is a label', () => {
  const c = M.classifyKatlasContent('application/json', CITIZEN);
  assert.equal(c.kind, 'citizen');
  assert.equal(c.name, 'Blaze Runner');
  assert.equal(c.traits.outfit, 'circuit-bomber');
  assert.equal(c.traits.headwear, 'sentinel-visor');
  const n = M.classifyKatlasContent('application/json', CITIZEN_NONAME);
  assert.equal(n.kind, 'citizen');
  assert.equal(n.name, null);
});

test('classifier: optional gear "auto" normalises away like canonical', () => {
  const env = JSON.stringify({ p: 'katlas', op: 'character',
    traits: { body: 'male', skin: 'sand', hair: 'waves',
      hairColor: 'brown', face: 'happy', outfit: 'hoodie',
      accessory: 'cap', aura: 'neon-green',
      headwear: 'auto', footwear: 'auto' } });
  const c = M.classifyKatlasContent('application/json', env);
  assert.equal(c.kind, 'citizen');
  assert.equal('headwear' in c.traits, false);
  assert.equal('footwear' in c.traits, false);
});

test('classifier: malformed / foreign envelopes stay plain inscriptions', () => {
  const bad = [
    JSON.stringify({ p: 'katlas', op: 'claim', plot: 50005000, x: 1 }),
    JSON.stringify({ p: 'katlas', op: 'claim', plot: 100000000 }),
    JSON.stringify({ p: 'katlas', op: 'claim', plot: -1 }),
    JSON.stringify({ p: 'katlas', op: 'claim', plot: 1.5 }),
    JSON.stringify({ p: 'katlas', op: 'build', plot: 1, v: 1, data: [] }),
    JSON.stringify({ p: 'other', op: 'claim', plot: 1 }),
    JSON.stringify({ p: 'katlas', op: 'character',
      traits: { body: 'male', skin: 'sand', hair: 'waves',
        hairColor: 'brown', face: 'happy', outfit: 'NOPE',
        accessory: 'cap', aura: 'neon-green' } }),
    JSON.stringify({ p: 'katlas', op: 'character',
      traits: { body: 'male', skin: 'sand', hair: 'waves',
        hairColor: 'brown', face: 'happy', outfit: 'hoodie',
        accessory: 'cap' } }), // missing aura (base layer)
    JSON.stringify({ p: 'katlas', op: 'character',
      traits: { body: 'male', skin: 'sand', hair: 'waves',
        hairColor: 'brown', face: 'happy', outfit: 'hoodie',
        accessory: 'cap', aura: 'neon-green', wings: 'big' } }),
    JSON.stringify({ p: 'katlas', op: 'character', name: 'x'.repeat(25),
      traits: JSON.parse(CITIZEN_NONAME).traits }),
    JSON.stringify({ p: 'katlas', op: 'character', name: 'bad\nname',
      traits: JSON.parse(CITIZEN_NONAME).traits }),
    '{"p":"katlas","op":"claim","plot":50005000',
    'hello world',
    '',
  ];
  for (const b of bad) {
    assert.equal(M.classifyKatlasContent('application/json', b), null,
      'rejects: ' + b.slice(0, 60));
  }
  assert.equal(M.classifyKatlasContent('image/png', CLAIM), null);
  assert.equal(M.classifyKatlasContent('text/html', CLAIM), null);
});

test('mirror trait tables equal the canonical character tables', () => {
  for (const layer of KATLAS_CHAR_LAYERS) {
    assert.deepEqual(M.TRAIT_OPTIONS[layer.key],
      layer.options.map((o) => o.id),
      'trait layer in sync: ' + layer.key);
  }
});

test('counts + filter: kinds classify listings exactly', () => {
  const kinds = {
    a: { state: 'done', kind: 'plot' },
    b: { state: 'done', kind: 'citizen' },
    c: { state: 'done', kind: null },
    d: { state: 'loading', kind: null },
  };
  const listings = [
    { assetType: 'inscription', assetId: 'a' },
    { assetType: 'inscription', assetId: 'b' },
    { assetType: 'inscription', assetId: 'c' },
    { assetType: 'inscription', assetId: 'd' },
    { assetType: 'inscription', assetId: 'e' }, // never classified
    { assetType: 'rune', assetId: '240:1' },
  ];
  assert.deepEqual(M.marketCounts(listings, kinds),
    { all: 6, inscription: 3, plot: 1, citizen: 1, rune: 1 });
  assert.equal(M.applyMarketFilter(listings, 'plot', null, kinds).length, 1);
  assert.equal(M.applyMarketFilter(listings, 'citizen', null, kinds).length, 1);
  assert.equal(M.applyMarketFilter(listings, 'inscription', null, kinds).length, 3);
  assert.equal(M.applyMarketFilter(listings, 'rune', null, kinds).length, 1);
  assert.equal(M.applyMarketFilter(listings, 'all', null, kinds).length, 6);
  assert.equal(M.listingKind(listings[0], kinds), 'plot');
  assert.equal(M.listingKind(listings[4], kinds), 'inscription');
});

test('sale warnings are plain and say the true facts', () => {
  assert.match(M.PLOT_SALE_WARNING, /Everything built on this plot goes with it/);
  assert.match(M.PLOT_SALE_WARNING, /buyer gets the land and the buildings/);
  assert.match(M.PLOT_SALE_WARNING, /can keep building on top of them/);
  assert.match(M.PLOT_SALE_WARNING, /can no longer publish new builds to it/);
  assert.match(M.CITIZEN_SALE_WARNING, /Citizens are avatars/);
  assert.match(M.CITIZEN_SALE_WARNING, /buyer's avatar/);
  assert.ok(!/\$|USD/.test(M.PLOT_SALE_WARNING + M.CITIZEN_SALE_WARNING),
    'no USD in sale warnings');
});

/* ---- rendered cards with a stub DOM + stub gateway ---- */
class El {
  constructor(tag) { this.tagName = tag; this.children = [];
    this.listeners = {}; this.attrs = {}; this.className = '';
    this.style = {}; this._text = ''; }
  get firstChild() { return this.children[0] || null; }
  appendChild(c) { this.children.push(c); return c; }
  removeChild(c) { const i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1); return c; }
  insertBefore(c) { this.children.push(c); return c; }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(k, fn) { this.listeners[k] = fn; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text +
    this.children.map((c) => c.textContent || '').join(''); }
}
const PLOT_ID = 'aa'.repeat(32) + 'i0';
const CIT_ID = 'bb'.repeat(32) + 'i0';
const CIT2_ID = 'cc'.repeat(32) + 'i0';
const PLAIN_ID = 'dd'.repeat(32) + 'i0';
const CONTENT = { [PLOT_ID]: CLAIM, [CIT_ID]: CITIZEN,
  [CIT2_ID]: CITIZEN_NONAME, [PLAIN_ID]: '{"hello":"world"}' };
const NUMBERS = { [PLOT_ID]: 618, [CIT_ID]: 626, [CIT2_ID]: 622,
  [PLAIN_ID]: 500 };

await atest('rendered cards: Plots/Citizens categories, cards, no USD', async () => {
  const box = new El('div');
  const sb = { console, crypto, AbortSignal, URL,
    KAT_GATEWAY: 'https://gateway.example',
    fetch: (url) => {
      const u = String(url);
      const insc = u.match(/\/inscription\/([0-9a-f]+i\d+)$/);
      if (insc) return Promise.resolve({ status: 200,
        json: () => Promise.resolve({ ok: true, inscription: {
          id: insc[1], number: NUMBERS[insc[1]],
          contentType: 'application/json',
          size: (CONTENT[insc[1]] || '').length } }) });
      const cont = u.match(/\/content\/([0-9a-f]+i\d+)$/);
      if (cont) return Promise.resolve({ ok: true, status: 200,
        headers: { get: () => 'application/json' },
        text: () => Promise.resolve(CONTENT[cont[1]] || '') });
      if (u.endsWith('/katlas/plot/50005000')) return Promise.resolve({
        status: 200, json: () => Promise.resolve({ ok: true,
          plot: 50005000, build: { version: 2, blocks: 35, number: 620,
            height: 2900, inscriptionId: 'x' },
          buildHistory: [{ version: 1 }, { version: 2 }] }) });
      return Promise.reject(new Error('unexpected fetch ' + u));
    },
    document: { readyState: 'loading',
      getElementById: (id) => (id === 'kmkt-list' ? box : null),
      createElement: (t) => new El(t),
      createTextNode: (t) => ({ textContent: String(t) }),
      addEventListener: () => {} },
    window: {} };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(src, sb);
  const M2 = sb.__katMarkets;
  const SELLER = 'tkat1p' + 'q'.repeat(58);
  const mk = (id, type) => ({ id: 'l-' + id.slice(0, 4),
    assetType: type || 'inscription', assetId: id,
    priceSat: 1000000, feeSat: 15000, sellerAddress: SELLER,
    status: 'active', sellerSigPresent: true,
    inscriptionNumber: NUMBERS[id] });
  const listings = [mk(PLOT_ID), mk(CIT_ID), mk(CIT2_ID),
    mk(PLAIN_ID), { ...mk('240:1', 'rune'), assetId: '240:1',
      inscriptionNumber: undefined }];
  for (const l of listings) await M2.classifyListing(l);
  M2.render(listings);
  const all = (el, cls, out = []) => { if (el.className === cls) out.push(el);
    (el.children || []).forEach((c) => all(c, cls, out)); return out; };
  const tabs = all(box, 'btn kmkt-tab');
  assert.deepEqual(tabs.map((t) => t.textContent),
    ['All (5)', 'Inscriptions (1)', 'Plots (1)', 'Citizens (2)', 'KATRUNES (1)']);
  assert.match(box.textContent, /KATLAS Plots collection/);
  assert.match(box.textContent, /KATLAS Citizens collection/);
  assert.match(box.textContent, /Plot 5,000, 5,000/);
  assert.match(box.textContent, /Genesis District/);
  assert.match(box.textContent, /Claim inscription #618/);
  assert.match(box.textContent, /Blaze Runner/);
  assert.match(box.textContent, /KATLAS Citizen/);
  assert.match(box.textContent, /Character #626/);
  assert.ok(!box.textContent.includes('$'),
    'no USD ($) anywhere in the rendered Marketplace');
  await new Promise((r) => setTimeout(r, 25));
  assert.match(box.textContent, /BUILT — v2/,
    'built plot card carries the BUILT badge');
  assert.match(box.textContent, /Built — v2 · 35 blocks · 2 versions/,
    'built plot card carries the build summary');
  tabs[2].listeners.click(); // Plots
  assert.equal(all(box, 'kmkt-card').length, 1);
  assert.match(box.textContent, /Showing 1 of 1 listing\(s\) in Plots/);
  tabs[3].listeners.click(); // Citizens
  assert.equal(all(box, 'kmkt-card').length, 2);
  assert.match(box.textContent, /Showing 2 of 2 listing\(s\) in Citizens/);
  tabs[1].listeners.click(); // Inscriptions = plain only
  assert.equal(all(box, 'kmkt-card').length, 1);
});

/* ---- built portal surfaces (run after tools/build-website.mjs) ---- */
test('built page: categories, warnings, List-for-sale surfaces', () => {
  const built = readFileSync(join(root, 'website', 'index.html'), 'utf8');
  for (const s of [
    '["plot","Plots"]', '["citizen","Citizens"]',
    'KATLAS Plots collection', 'KATLAS Citizens collection',
    'Everything built on this plot goes with it',
    'Citizens are avatars',
    'classifyKatlasContent',
  ]) assert.ok(built.includes(s), 'built page carries: ' + s);
  const charBlock = built.slice(
    built.indexOf('KATLAS CHARACTERS OWNED'),
    built.indexOf('DOMAINS OWNED'));
  assert.ok(charBlock.includes('List for sale'),
    'wallet Characters cards carry List for sale');
  assert.ok(charBlock.includes('List form prefilled with the character claim inscription'),
    'wallet Characters List explains the prefill');
});

console.log(`katlas-trading: ${passed} tests passed`);
