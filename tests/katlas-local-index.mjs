// KATLAS local-index tests — load src/katlas-ui.js in a vm
// stub-DOM harness with a mocked gateway fetch and verify:
//  - unlock math matches src/katlas.js exactly (incl. the
//    4930-5070 window split at a fixed height, brute-forced)
//  - claim envelope round-trip + strict rejection rules
//  - registry semantics: first confirmed claim wins,
//    builds kept only from the current owner
//  - map colour mapping: gold mine / red claimed /
//    green unlocked / dark locked (cellColor + drawn pixels)
//  - parse cache: a rescan fetches no content twice
// Run: node tests/katlas-local-index.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  KATLAS_LAUNCH_HEIGHT as L, KATLAS_CAP,
  katlasUnlockedCount, katlasIsUnlocked, katlasUnlockHeight,
  katlasRankOf, katlasRingOf, katlasPlotNumber,
  parseKatlasInscription,
} from '../src/katlas.js';

const ME = 'tkat1pme';
const OTHER = 'tkat1pother';
const OTHER2 = 'tkat1pother2';
const STRANGER = 'tkat1pstranger';
const HEIGHT = 2750; // unlocked = 10000 + 79*100 = 17,900

/* ---- fixture inscriptions ---- */
const enc = new TextEncoder();
function rec(id, number, contentType, text, extra = {}) {
  const bytes = text === null ? 0 : enc.encode(text).length;
  return {
    id, number,
    height: extra.height !== undefined ? extra.height : 2700 + number,
    contentType,
    size: bytes, sha256: 'sha-' + id,
    owner: extra.owner ?? OTHER, creator: extra.creator ?? OTHER,
    ownerHistory: extra.ownerHistory,
    delegate: null, unbound: false, burned: false,
    lostToFee: false, contentOversized: false,
    _text: text,
  };
}
const plotA = katlasPlotNumber(5000, 5000); // claimed by OTHER
const plotB = katlasPlotNumber(5001, 5000); // claimed by ME
const plotE = katlasPlotNumber(5002, 5000); // ME -> OTHER (buildings travel)
const plotC = katlasPlotNumber(4940, 4940); // early claim rejected, valid wins
const plotD = katlasPlotNumber(4955, 4955); // unconfirmed claim — pending
const claim = (plot) => JSON.stringify({ p: 'katlas', op: 'claim', plot });
const buildA = JSON.stringify({ p: 'katlas', op: 'build', plot: plotA, v: 1,
  data: [[0, 0, 0, 3], [1, 0, 0, 13], [1, 1, 0, 13]] });
const buildAStranger = JSON.stringify({ p: 'katlas', op: 'build', plot: plotA, v: 2,
  data: [[5, 0, 5, 15]] });
const records = [
  rec('a1i0', 10, 'application/json', claim(plotA), { owner: OTHER, creator: OTHER }),
  rec('b1i0', 11, 'application/json', claim(plotB), { owner: ME, creator: ME }),
  // duplicate later claim on A by ME — first confirmed must win
  rec('a2i0', 12, 'application/json', claim(plotA), { owner: ME, creator: ME }),
  // owner build v1 on A (creator == owner) — kept
  rec('ab1i0', 13, 'application/json', buildA, { owner: OTHER, creator: OTHER }),
  // stranger build on A (creator ME != owner OTHER) — excluded
  rec('ab2i0', 14, 'application/json', buildAStranger, { owner: OTHER, creator: ME }),
  // non-KATLAS JSON — parsed, ignored
  rec('x1i0', 15, 'application/json', JSON.stringify({ p: 'other', op: 'claim', plot: plotA })),
  // image inscription — never a content candidate
  rec('img1i0', 16, 'image/png', null),
  // build on an unclaimed plot — parked, no entry, ignored
  rec('ub1i0', 17, 'application/json',
    JSON.stringify({ p: 'katlas', op: 'build', plot: katlasPlotNumber(4960, 4960), v: 1, data: [[0, 0, 0, 1]] })),
  // plot C (4940,4940): rank 13924, unlocks at height 2711.
  // Claim at height 2700 (still locked) is REJECTED; the later
  // valid claim at 2720 wins.
  rec('c0i0', 20, 'application/json', claim(plotC), { owner: STRANGER, creator: STRANGER, height: 2700 }),
  rec('c1i0', 21, 'application/json', claim(plotC), { owner: OTHER2, creator: OTHER2, height: 2720 }),
  // plot D (4955,4955): unconfirmed (mempool) claim — PENDING.
  rec('d1i0', 22, 'application/json', claim(plotD), { owner: ME, creator: ME, height: null }),
  // plot E: claimed by ME at h2730, transferred to OTHER at
  // h2740 (lineage on the claim record). ME's v1 (h2731, inside
  // ME's window) TRAVELS; OTHER's v2 (h2741) continues the
  // chain; ME's v3 (h2742, after the transfer) is rejected.
  rec('e1i0', 30, 'application/json', claim(plotE),
    { owner: OTHER, creator: ME, height: 2730,
      ownerHistory: [{ height: 2730, owner: ME },
        { height: 2740, owner: OTHER }] }),
  rec('eb1i0', 31, 'application/json',
    JSON.stringify({ p: 'katlas', op: 'build', plot: plotE, v: 1, data: [[0, 0, 0, 3]] }),
    { owner: ME, creator: ME, height: 2731 }),
  rec('eb2i0', 32, 'application/json',
    JSON.stringify({ p: 'katlas', op: 'build', plot: plotE, v: 2, data: [[1, 0, 0, 15], [2, 0, 0, 15]] }),
    { owner: OTHER, creator: OTHER, height: 2741 }),
  rec('eb3i0', 33, 'application/json',
    JSON.stringify({ p: 'katlas', op: 'build', plot: plotE, v: 3, data: [[3, 0, 0, 15]] }),
    { owner: ME, creator: ME, height: 2742 }),
];
const byId = new Map(records.map((r) => [r.id, r]));
const contentFetches = [];
let currentAccount = ME;

function mockFetch(url) {
  const u = String(url);
  const json = (data) => Promise.resolve({
    status: 200, json: () => Promise.resolve(data),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
  });
  if (u.endsWith('/status')) return json({ height: HEIGHT, indexerHeight: HEIGHT });
  if (u.includes('/inscriptions?')) {
    return json({ inscriptions: records.map(({ _text, ...r }) => r),
      total: records.length, hasMore: false });
  }
  if (u.includes('/content/')) {
    const id = decodeURIComponent(u.split('/content/')[1]);
    contentFetches.push(id);
    const r = byId.get(id);
    const buf = enc.encode(r && r._text ? r._text : '');
    return Promise.resolve({ status: 200,
      json: () => Promise.resolve(null),
      arrayBuffer: () => Promise.resolve(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)) });
  }
  if (u.endsWith('/markets/listings')) return json({ listings: [] });
  if (u.endsWith('/markets/trades')) return json({ trades: [] });
  if (u.includes('/katlas/presence')) return json({ visitors: [] });
  return Promise.resolve({ status: 404, json: () => Promise.resolve(null),
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)) });
}

/* ---- stub DOM ---- */
function makeCtx() {
  return {
    fills: [], fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    fillRect(x, y, w, h) { this.fills.push({ fillStyle: this.fillStyle, x, y, w, h }); },
    strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
    closePath() {}, fill() {}, stroke() {}, arc() {}, fillText() {},
  };
}
class El {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.children = []; this.style = {}; this.dataset = {};
    this.className = ''; this._text = ''; this.value = '';
    this.hidden = false; this.disabled = false; this.width = 0; this.height = 0;
    this._listeners = {}; this._ctx = null;
  }
  set textContent(v) { this._text = String(v); if (v === '') this.children = []; }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent || '').join('');
  }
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
      const e = new El(id === 'ka-map' || id === 'ka-view' || id === 'ka-ed-grid' ? 'canvas' : 'div');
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
const sandbox = {
  console, Promise, Map, Set, Object, Array, JSON, Math, Number, String,
  Boolean, Date, RegExp, Error, URL, TextEncoder, TextDecoder,
  setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
  fetch: mockFetch,
  KAT_GATEWAY: 'https://gateway.8ie8ieengine.xyz',
  document: documentStub,
  localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  },
};
sandbox.window = sandbox;
sandbox.window.__katWallet = { account: () => currentAccount };
sandbox.window.confirm = () => false;
vm.createContext(sandbox);
vm.runInContext(readFileSync(new URL('../src/katlas-ui.js', import.meta.url), 'utf8'),
  sandbox, { filename: 'katlas-ui.js' });
const K = sandbox.window.__katKatlas;
assert.ok(K, '__katKatlas exported');

/* ---- unlock math vs canonical ---- */
assert.equal(K.unlockedCountAt(L), 10000);
assert.equal(K.unlockedCountAt(L + 1), 10100);
assert.equal(K.unlockedCountAt(L - 1), 0);
assert.equal(K.unlockedCountAt(L + 999900), KATLAS_CAP);
for (const h of [0, L - 1, L, L + 1, 2750, 2823, 5000, L + 999900, L + 2000000]) {
  assert.equal(K.unlockedCountAt(h), katlasUnlockedCount(h), 'count h=' + h);
}
// Brute-force the whole default window at HEIGHT against canonical.
let locked = 0, unlocked = 0;
for (let y = 4930; y <= 5070; y++) {
  for (let x = 4930; x <= 5070; x++) {
    const n = katlasPlotNumber(x, y);
    assert.equal(K.rankOf(n), katlasRankOf(n), 'rank ' + n);
    assert.equal(K.ringOf(x, y), katlasRingOf(x, y), 'ring ' + x + ',' + y);
    assert.equal(K.isUnlockedAt(n, HEIGHT), katlasIsUnlocked(n, HEIGHT), 'unlock ' + n);
    assert.equal(K.unlockHeightOf(n), katlasUnlockHeight(n), 'unlockHeight ' + n);
    if (katlasIsUnlocked(n, HEIGHT)) unlocked++; else locked++;
  }
}
assert.ok(unlocked > 0 && locked > 0,
  `window must split at h=${HEIGHT}: ${unlocked} unlocked / ${locked} locked`);
console.log(`ok unlock math (window at h=${HEIGHT}: ${unlocked} unlocked, ${locked} locked)`);

/* ---- envelope round-trip ---- */
const claimJson = JSON.stringify({ p: 'katlas', op: 'claim', plot: 50004949 });
const parsed = K.parseInscription('application/json', claimJson, enc.encode(claimJson).length);
assert.deepEqual(parsed, { op: 'claim', plot: 50004949 });
assert.deepEqual(parsed, parseKatlasInscription('application/json',
  new TextEncoder().encode(claimJson)));
assert.equal(K.parseInscription('application/json',
  JSON.stringify({ p: 'katlas', op: 'claim', plot: 1, extra: 1 }), 40), null,
  'unknown key rejects');
assert.equal(K.parseInscription('image/png', claimJson, 30), null,
  'non-json/text content type rejects');
assert.equal(K.parseInscription('application/json', claimJson, 65001), null,
  'over byte cap rejects');
const badBuild = JSON.stringify({ p: 'katlas', op: 'build', plot: 1, v: 1, data: [[0, 0, 0, 99]] });
assert.equal(K.parseInscription('application/json', badBuild, enc.encode(badBuild).length),
  null, 'unknown block id rejects');
console.log('ok envelope round-trip + rejection rules');

/* ---- scan + registry semantics ---- */
for (let i = 0; i < 100 && !K.indexInfo().ready; i++) {
  await new Promise((r) => setTimeout(r, 20));
}
const info = K.indexInfo();
assert.equal(info.ready, true, 'index ready: ' + JSON.stringify(info));
assert.equal(info.height, HEIGHT);
assert.equal(info.claimedCount, 4, 'four claimed plots (A, B, C, E)');
assert.equal(info.buildCount, 3, 'valid builds: A v1 + travelled E v1/v2');
assert.equal(info.pendingCount, 1, 'one pending (unconfirmed) claim');
assert.equal(info.rejectedCount, 1, 'one locked-at-height claim rejected');
assert.equal(info.scanned, info.total, 'coverage complete: scanned == total');
assert.equal(info.contentFailed, 0);

const vA = K.plotView(plotA);
assert.equal(vA.status, 'claimed');
assert.equal(vA.owner, OTHER, 'first confirmed claim wins over later duplicate');
assert.equal(vA.claimInscriptionId, 'a1i0');
assert.equal(vA.duplicateCount, 1);
assert.equal(vA.build.version, 1);
assert.equal(vA.build.blocks, 3);
assert.equal(vA.buildHistory.length, 1, 'stranger build excluded');

const vB = K.plotView(plotB);
assert.equal(vB.status, 'claimed');
assert.equal(vB.owner, ME);

const vFree = K.plotView(katlasPlotNumber(4960, 4960));
assert.equal(vFree.status, 'available', 'parked build creates no claim');
assert.equal(vFree.build, null);
console.log('ok registry: first-wins, owner-only builds, parked build ignored');

/* ---- buildings travel with the plot (2026-12-26 19:18) ---- */
const vE = K.plotView(plotE);
assert.equal(vE.status, 'claimed');
assert.equal(vE.owner, OTHER, 'plot E now belongs to the buyer');
assert.equal(vE.build.version, 2, 'buyer continues the chain at v2');
assert.equal(vE.build.blocks, 2);
assert.deepEqual(vE.buildHistory.map((b) => b.version), [1, 2],
  'seller v1 stays in history; ex-owner v3 rejected');
console.log('ok registry: buildings travel, authorship-at-height enforced');

/* ---- validated model: locked-at-height + pending ---- */
const vC = K.plotView(plotC);
assert.equal(vC.status, 'claimed');
assert.equal(vC.owner, OTHER2,
  'claim inscribed while the plot was locked is rejected; first valid claim wins');
assert.equal(vC.claimInscriptionId, 'c1i0');
const vD = K.plotView(plotD);
assert.equal(vD.status, 'pending', 'unconfirmed claim is pending, never claimed');
assert.equal(vD.owner, null);
assert.equal(vD.pendingOwner, ME);
assert.equal(vD.pendingInscriptionId, 'd1i0');
console.log('ok validated model: locked-at-height rejected, mempool pending');

/* ---- content fetch discipline + parse cache ---- */
assert.ok(!contentFetches.includes('img1i0'), 'image content never fetched');
const fetchesAfterFirst = contentFetches.length;
assert.ok(fetchesAfterFirst > 0);
await K.scanIndex();
assert.equal(contentFetches.length, fetchesAfterFirst,
  'rescan fetches no content twice (localStorage parse cache)');
console.log('ok content discipline + incremental rescan cache');

/* ---- colour mapping ---- */
currentAccount = ME;
assert.equal(K.cellColor(plotB), '#f4c542', 'mine = gold');
assert.equal(K.cellColor(plotA), '#e10618', 'claimed by other = red');
currentAccount = OTHER;
assert.equal(K.cellColor(plotB), '#e10618', 'theirs = red once account swaps');
currentAccount = ME;
assert.equal(K.cellColor(katlasPlotNumber(4950, 4950)), '#2ee66b', 'unlocked = bright green (2026-12-26 legibility palette)');
assert.equal(K.cellColor(katlasPlotNumber(4930, 4930)), '#232c3d', 'locked = dark blue-grey (legibility palette)');
assert.equal(K.cellColor(plotD), '#ff8c1a', 'pending = orange');

/* drawn pixels on the default window (4930-5070) */
const mapEl = documentStub.getElementById('ka-map');
mapEl.getContext().fills.length = 0; // measure one fresh draw only
K.setView(4930, 4930, 141);
const fills = mapEl.getContext().fills;
const cell = 720 / 141;
function drawnColor(x, y) {
  const cx = (x - 4930 + 0.5) * cell, cy = (y - 4930 + 0.5) * cell;
  const hit = fills.filter((f) => f.w <= 10 && cx >= f.x && cx < f.x + f.w
    && cy >= f.y && cy < f.y + f.h);
  assert.equal(hit.length, 1, `exactly one cell drawn at ${x},${y}`);
  return hit[0].fillStyle;
}
assert.equal(drawnColor(5001, 5000), '#f4c542', 'map: my plot gold');
assert.equal(drawnColor(5000, 5000), '#e10618', 'map: other plot red');
assert.equal(drawnColor(4950, 4950), '#2ee66b', 'map: unlocked bright green');
assert.equal(drawnColor(4930, 4930), '#232c3d', 'map: locked dark blue-grey');
assert.equal(drawnColor(4955, 4955), '#ff8c1a', 'map: pending orange');
/* ---- plot by number: 630007 resolves with real data ---- */
{
  const v = K.plotView(630007);
  assert.equal(v.plot, 630007);
  assert.equal(v.x, 7); assert.equal(v.y, 63);
  assert.equal(v.status, 'locked', 'far plot is locked at test height');
  assert.ok(v.unlockHeight > HEIGHT, 'unlock height in the future');
  assert.equal(v.owner, null);
  assert.equal(v.district, 'District -50, -49');
  console.log('ok plot-by-number 630007 -> (7, 63), locked, real unlock height');
}

console.log('ok colour mapping (cellColor + drawn map cells)');

/* ---- city viewer fallback: no WebGL in the stub, so Enter
 * the City must land on the named 2D-map notice, never a
 * blank screen or a throw. */
assert.ok(K.city && typeof K.city.open === 'function', 'city API exported');
K.city.open();
const cityOutText = documentStub.getElementById('ka-city-out').textContent;
assert.ok(cityOutText.includes('3D CITY UNAVAILABLE'),
  'city fallback notice shown: ' + cityOutText);
assert.ok(cityOutText.includes('2D map'), 'fallback points at the 2D map');
assert.equal(K.city.info().hasGl, false);
assert.equal(K.city.info().open, false);
console.log('ok city viewer WebGL fallback (named notice, no blank screen)');

console.log('PASS katlas-local-index');
