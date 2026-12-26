// Wallet KATLAS plots (DeWayn 2026-12-26): claimed plots are
// first-class wallet assets. This suite proves, with REAL
// gateway fixtures (branch wallet inscribe0, owner of the
// KATLAS proof claim — Plot X 4949, Y 5000, inscription #616):
//  1. the built portal carries the Plots drawer tab/filter,
//     the plot-card actions and the #katlas/plot/<n> deep link;
//  2. the SHIPPED drawer parser (extracted from the built
//     page) accepts the real #616 claim envelope and rejects
//     inscribe0's two non-claim JSON inscriptions (#409/#430
//     wave notes) plus synthetic negatives — and agrees with
//     the canonical src/katlas.js parser on every input;
//  3. the KATLAS local index (src/katlas-ui.js in a vm
//     harness, fed the real inscribe0 portfolio) resolves
//     plot 50004949 as claimed by inscribe0 via #616, and the
//     deep link selects the plot with its card naming
//     "Plot 4,949, 5,000".
// Run: node tests/wallet-plots.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseKatlasInscription } from '../src/katlas.js';

const ROOT = new URL('..', import.meta.url);
const built = readFileSync(new URL('website/index.html', ROOT), 'utf8');
const FIX = new URL('tests/fixtures/katlas-wallet/', ROOT);
const OWNER = 'tkat1phpljhwlpcmx5cl75zfq0wxazhktlzfuzuzkqtfdw89thn3t5856sa84wkg';
const CLAIM_ID =
  '56e1ae3367df4a24fc248f39a4bb318c75bd4a0c1b34ac2177579b44bdd53a38i0';

/* ---- 1. built-page surface ---- */
for (const s of [
  'data-kw-drawer-tab="plots"',
  'data-kw-filter="plots"',
  'KATLAS PLOTS OWNED',
  'kwParseClaim',
  'ensurePlots',
  '#katlas/plot/',
  'View on map',
  'Enter city here',
  'List for sale',
  'KATLAS plots live on KAT Testnet only',
  'PENDING — claim unconfirmed, not owned yet',
  'Superseded claim',
]) assert.ok(built.includes(s), 'built page carries: ' + s);
console.log('ok built page: Plots drawer tab, actions, deep link, honest states');

/* ---- 2. shipped drawer parser vs fixtures + canonical ---- */
const m = built.match(/function kwParseClaim[\s\S]*?return\{plot:j\.plot\};\}/);
assert.ok(m, 'kwParseClaim extractable from built page');
const kwParseClaim = new Function(m[0] + '; return kwParseClaim;')();
const c616 = readFileSync(new URL('content-616.bin', FIX));
const c409 = readFileSync(new URL('content-409.bin', FIX));
const c430 = readFileSync(new URL('content-430.bin', FIX));
const cases = [
  ['application/json', c616.toString('utf8'), c616.length, 50004949],
  ['application/json', c409.toString('utf8'), c409.length, null],
  ['application/json', c430.toString('utf8'), c430.length, null],
  ['application/json', '{"p":"katlas","op":"build","plot":50004949,"v":1,"data":[]}', 55, null],
  ['application/json', '{"p":"katlas","op":"claim","plot":50004949,"x":1}', 46, null],
  ['application/json', '{"p":"kat","op":"claim","plot":50004949}', 40, null],
  ['application/json', '{"p":"katlas","op":"claim","plot":100000000}', 43, null],
  ['application/json', '{"p":"katlas","op":"claim","plot":50004949}', 65001, null],
  ['image/png', '{"p":"katlas","op":"claim","plot":50004949}', 43, null],
  ['text/plain', '{"p":"katlas","op":"claim","plot":7}', 37, 7],
];
for (const [ct, text, len, want] of cases) {
  const got = kwParseClaim(ct, text, len);
  assert.equal(got ? got.plot : null, want,
    'drawer parser: ' + ct + ' ' + text.slice(0, 44));
  // canonical parser measures the bytes it is given; pad to the
  // declared length so the oversize case is oversize for both.
  let canonBytes = new TextEncoder().encode(text);
  if (len > canonBytes.length) {
    const padded = new Uint8Array(len).fill(0x20);
    padded.set(canonBytes);
    canonBytes = padded;
  }
  const canon = parseKatlasInscription(ct, canonBytes);
  const canonPlot = canon && canon.op === 'claim' ? canon.plot : null;
  assert.equal(got ? got.plot : null, canonPlot,
    'drawer parser agrees with canonical parser: ' + text.slice(0, 44));
}
console.log('ok shipped drawer parser: real claim accepted, '
  + 'non-claims rejected, agrees with canonical parser');

/* ---- 3. vm harness: real inscribe0 portfolio + deep link ---- */
const portfolio = JSON.parse(
  readFileSync(new URL('inscribe0-portfolio.json', FIX), 'utf8'));
assert.equal(portfolio.address, OWNER);
const records = portfolio.inscriptions;
const CONTENT = new Map([
  [CLAIM_ID, c616],
  ['ce873a91f26e4c347c830f56b0cbb9a9cbe43a49090a5d198f32c3c811a24944i0', c409],
  ['9ea51a24e5c954e5876e30b4138417439460c28a5f3b29304cd9bad7ab17e83di0', c430],
]);
const enc = new TextEncoder();
function mockFetch(url) {
  const u = String(url);
  const json = (data) => Promise.resolve({ status: 200,
    json: () => Promise.resolve(data),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
  if (u.endsWith('/status')) {
    return json({ height: 2854, indexerHeight: 2854 });
  }
  if (u.includes('/inscriptions?')) {
    return json({ inscriptions: records, total: records.length,
      hasMore: false });
  }
  if (u.includes('/content/')) {
    const id = decodeURIComponent(u.split('/content/')[1]);
    const buf = CONTENT.get(id)
      || enc.encode('{"note":"unrelated inscription"}');
    return Promise.resolve({ status: 200,
      json: () => Promise.resolve(null),
      arrayBuffer: () => Promise.resolve(
        buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)) });
  }
  if (u.endsWith('/markets/listings')) return json({ listings: [] });
  if (u.endsWith('/markets/trades')) return json({ trades: [] });
  if (u.includes('/katlas/presence')) return json({ visitors: [] });
  return Promise.resolve({ status: 404,
    json: () => Promise.resolve(null),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
}
function makeCtx() {
  return { fills: [], fillStyle: '', strokeStyle: '', lineWidth: 1,
    font: '', fillRect() {}, strokeRect() {}, beginPath() {},
    moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {},
    arc() {}, fillText() {} };
}
class El {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.children = []; this.style = {}; this.dataset = {};
    this.className = ''; this._text = ''; this.value = '';
    this.hidden = false; this.disabled = false;
    this.width = 0; this.height = 0; this._listeners = {}; this._ctx = null;
  }
  set textContent(v) { this._text = String(v); if (v === '') this.children = []; }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent || '').join('');
  }
  set innerHTML(v) { this._text = String(v); }
  get innerHTML() { return this._text; }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
  removeEventListener() {}
  setAttribute() {} getAttribute() { return null; }
  click() { (this._listeners.click || []).forEach((f) => f({})); }
  getContext() { if (!this._ctx) this._ctx = makeCtx(); return this._ctx; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 720, height: 720 }; }
  setPointerCapture() {}
  scrollIntoView() {}
}
const elements = new Map();
const documentStub = {
  readyState: 'complete',
  getElementById(id) {
    if (!elements.has(id)) {
      const e = new El(id === 'ka-map' || id === 'ka-view'
        || id === 'ka-ed-grid' ? 'canvas' : 'div');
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
let selectedTab = null;
const sandbox = {
  console, Promise, Map, Set, Object, Array, JSON, Math, Number, String,
  Boolean, Date, RegExp, Error, URL, TextEncoder, TextDecoder,
  setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
  fetch: mockFetch,
  KAT_GATEWAY: 'https://gateway.8ie8ieengine.xyz',
  document: documentStub,
  location: { hash: '' },
  addEventListener: () => {},
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  },
};
sandbox.window = sandbox;
sandbox.window.__katWallet = { account: () => OWNER };
sandbox.window.confirm = () => false;
sandbox.window.select = (id) => { selectedTab = id; };
vm.createContext(sandbox);
vm.runInContext(readFileSync(new URL('../src/katlas-ui.js', import.meta.url), 'utf8'),
  sandbox, { filename: 'katlas-ui.js' });
const K = sandbox.window.__katKatlas;
assert.ok(K && K.deepLink && K.drawThumb, 'deepLink + drawThumb exported');
for (let i = 0; i < 150 && !K.indexInfo().ready; i++) {
  await new Promise((r) => setTimeout(r, 20));
}
assert.equal(K.indexInfo().ready, true, 'index ready on real portfolio');
const v = K.plotView(50004949);
assert.equal(v.status, 'claimed', 'proof plot claimed in local index');
assert.equal(v.owner, OWNER, 'proof plot owner is inscribe0');
assert.equal(v.claimInscriptionId, CLAIM_ID, 'canonical claim is #616');
assert.equal(v.x, 4949); assert.equal(v.y, 5000);
// negative: the two non-claim JSON inscriptions create no plots
const allPlots = [];
for (const r of records) {
  const c = CONTENT.get(r.id);
  if (!c) continue;
  const p = K.parseInscription(r.contentType, c.toString('utf8'), c.length);
  if (p && p.op === 'claim') allPlots.push(p.plot);
}
assert.deepEqual(allPlots, [50004949],
  'exactly one claim among inscribe0 inscriptions — #409/#430 are NOT plots');
// deep link selects the plot and opens its card
sandbox.location.hash = '#katlas/plot/50004949';
assert.equal(K.deepLink(), true, 'deep link recognised');
assert.equal(selectedTab, 'katlas', 'deep link switches to the KATLAS tab');
const panelText = elements.get('ka-plot').textContent;
assert.ok(panelText.includes('X 4949') && panelText.includes('Y 5000'),
  'plot card names X 4949, Y 5000: ' + panelText.slice(0, 120));
assert.ok(panelText.includes('50,004,949'), 'plot card names #50,004,949');
console.log('ok vm harness: proof plot claimed by inscribe0 via #616; '
  + 'deep link opens its card; non-claims are not plots');
console.log('wallet-plots: all tests passed');
