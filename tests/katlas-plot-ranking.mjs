/* KATLAS plot market ranking (DeWayn 2026-12-26 19:21 plan,
 * approved 19:26 "Let's do it"): ONE Plots market ranked in
 * lanes — number classes computed as pure arithmetic on the
 * plot number (Genesis Centre / 1-100 / low hundreds / round /
 * digit patterns, stated as facts only) and a built lane from
 * the gateway's own KATLAS plot view (buildings-travel model).
 * This suite proves:
 *  1. katlasNumberFacts is exact arithmetic across classes,
 *     overlaps and edges, and null outside the grid;
 *  2. the Plots tab carries the class chips + sort select, and
 *     sort/filter behave exactly (lowest number, price lanes,
 *     most built, bare vs built, each number class);
 *  3. plot cards headline the plot NUMBER big, carry the
 *     factual number-class labels and the built badge/summary;
 *  4. honesty: no $ anywhere in the rendered market, and no
 *     valuation words in any ranking label, chip or sort name;
 *  5. the built portal carries the ranking code.
 * Run: node tests/katlas-plot-ranking.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src', 'markets-ui.js'), 'utf8');

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok ' + name); };
const atest = async (name, fn) => { await fn(); passed++; console.log('ok ' + name); };

/* ---- plain vm (no DOM): number-facts arithmetic ---- */
const sandbox = { console, crypto, AbortSignal, URL,
  fetch: () => Promise.reject(new Error('no net in test')),
  document: { readyState: 'complete', getElementById: () => null,
    addEventListener: () => {} },
  window: {} };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const M = sandbox.__katMarkets;
assert.ok(M && typeof M.katlasNumberFacts === 'function',
  '__katMarkets exposes katlasNumberFacts');

test('number facts: genesis centre is exactly the centre 100x100', () => {
  assert.equal(M.katlasNumberFacts(50005000).genesis, true); // 5000,5000
  assert.equal(M.katlasNumberFacts(49504950).genesis, true); // 4950,4950 corner
  assert.equal(M.katlasNumberFacts(50495049).genesis, true); // 5049,5049 corner
  assert.equal(M.katlasNumberFacts(50004949).genesis, false); // x=4949 outside
  assert.equal(M.katlasNumberFacts(50505050).genesis, false); // 5050 outside
  assert.equal(M.katlasNumberFacts(0).genesis, false);
});

test('number facts: low classes from the number itself', () => {
  assert.equal(M.katlasNumberFacts(1).lowClass, '1–100');
  assert.equal(M.katlasNumberFacts(42).lowClass, '1–100');
  assert.equal(M.katlasNumberFacts(100).lowClass, '1–100');
  assert.equal(M.katlasNumberFacts(101).lowClass, 'Low hundreds');
  assert.equal(M.katlasNumberFacts(999).lowClass, 'Low hundreds');
  assert.equal(M.katlasNumberFacts(1000).lowClass, null);
  assert.equal(M.katlasNumberFacts(0).lowClass, null);
  assert.equal(M.katlasNumberFacts(50005000).lowClass, null);
});

test('number facts: round numbers are digit facts', () => {
  assert.equal(M.katlasNumberFacts(100).round, 'Round number — ends in 00');
  assert.equal(M.katlasNumberFacts(200).round, 'Round number — ends in 00');
  assert.equal(M.katlasNumberFacts(1000).round, 'Round number — ends in 000');
  assert.equal(M.katlasNumberFacts(2000).round, 'Round number — ends in 000');
  assert.equal(M.katlasNumberFacts(50005000).round, 'Round number — ends in 000');
  assert.equal(M.katlasNumberFacts(150).round, null);
  assert.equal(M.katlasNumberFacts(0).round, null);
});

test('number facts: patterns computed from the digits', () => {
  assert.deepEqual(M.katlasNumberFacts(777).patterns, ['Repeating digits']);
  assert.deepEqual(M.katlasNumberFacts(11).patterns, ['Repeating digits']);
  assert.deepEqual(M.katlasNumberFacts(99999999).patterns, ['Repeating digits']);
  assert.deepEqual(M.katlasNumberFacts(1221).patterns, ['Palindrome']);
  assert.deepEqual(M.katlasNumberFacts(50005000).patterns, []);
  assert.deepEqual(M.katlasNumberFacts(42).patterns, []);
  assert.deepEqual(M.katlasNumberFacts(7).patterns, []); // single digit: no pattern claim
  assert.deepEqual(M.katlasNumberFacts(0).patterns, []);
});

test('number facts: labels compose factually, invalid numbers rejected', () => {
  assert.deepEqual(M.katlasNumberLabels(50005000),
    ['Genesis Centre', 'Round number — ends in 000']);
  assert.deepEqual(M.katlasNumberLabels(42), ['Number 1–100 class']);
  assert.deepEqual(M.katlasNumberLabels(777),
    ['Low hundreds', 'Repeating digits']);
  assert.deepEqual(M.katlasNumberLabels(30000001), []); // no class applies
  assert.equal(M.katlasNumberFacts(-1), null);
  assert.equal(M.katlasNumberFacts(100000000), null);
  assert.equal(M.katlasNumberFacts(1.5), null);
  assert.equal(M.katlasNumberFacts('42'), null);
});

test('honesty: ranking vocabulary carries no valuation language', () => {
  const vocab = JSON.stringify(M.PLOT_CLASS_CHIPS)
    + JSON.stringify(M.PLOT_SORTS)
    + [1, 42, 100, 777, 1221, 2000, 50005000, 99999999]
      .map((n) => M.katlasNumberLabels(n).join(' ')).join(' ');
  assert.ok(!/\$|USD/.test(vocab), 'no USD in ranking vocabulary');
  for (const w of ['valuable', 'rare', 'rarity', 'investment',
    'appreciat', 'moon', 'undervalued', 'bargain', 'profit']) {
    assert.ok(!vocab.toLowerCase().includes(w),
      'no valuation word in ranking vocabulary: ' + w);
  }
});

/* ---- rendered Plots tab with a stub DOM + stub gateway ---- */
class El {
  constructor(tag) { this.tagName = tag; this.children = [];
    this.listeners = {}; this.attrs = {}; this.className = '';
    this.style = {}; this._text = ''; this.value = ''; }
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
const claim = (plot) => JSON.stringify({ p: 'katlas', op: 'claim', plot });
const IDS = {
  gen: 'a1'.repeat(32) + 'i0', round: 'a2'.repeat(32) + 'i0',
  low: 'a3'.repeat(32) + 'i0', pat: 'a4'.repeat(32) + 'i0',
  pal: 'a5'.repeat(32) + 'i0',
};
const CONTENT = { [IDS.gen]: claim(50005000), [IDS.round]: claim(2000),
  [IDS.low]: claim(42), [IDS.pat]: claim(777), [IDS.pal]: claim(1221) };
const NUMBERS = { [IDS.gen]: 640, [IDS.round]: 641, [IDS.low]: 642,
  [IDS.pat]: 643, [IDS.pal]: 644 };
const VIEWS = {
  50005000: { build: { version: 3, blocks: 412, number: 700,
      height: 3050, inscriptionId: 'x' },
    buildHistory: [{ version: 1 }, { version: 2 }, { version: 3 }] },
  2000: { build: null, buildHistory: [] },
  42: { build: null, buildHistory: [] },
  777: { build: { version: 1, blocks: 25, number: 701,
      height: 2900, inscriptionId: 'y' },
    buildHistory: [{ version: 1 }] },
  1221: { build: null, buildHistory: [] },
};
const PRICES = { [IDS.gen]: 500000000, [IDS.round]: 100000000,
  [IDS.low]: 300000000, [IDS.pat]: 200000000, [IDS.pal]: 50000000 };

await atest('rendered Plots tab: lanes sort + filter exactly, cards factual', async () => {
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
      const pv = u.match(/\/katlas\/plot\/(\d+)$/);
      if (pv) { const v = VIEWS[pv[1]];
        return Promise.resolve({ status: 200,
          json: () => Promise.resolve({ ok: true,
            plot: Number(pv[1]), build: v.build,
            buildHistory: v.buildHistory }) }); }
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
  const mk = (id) => ({ id: 'l-' + id.slice(0, 4),
    assetType: 'inscription', assetId: id,
    priceSat: PRICES[id], feeSat: 15000, sellerAddress: SELLER,
    status: 'active', sellerSigPresent: true,
    inscriptionNumber: NUMBERS[id] });
  const listings = [mk(IDS.gen), mk(IDS.round), mk(IDS.low),
    mk(IDS.pat), mk(IDS.pal)];
  for (const l of listings) await M2.classifyListing(l);
  M2.render(listings);
  const flush = () => new Promise((r) => setTimeout(r, 30));
  await flush(); await flush();
  const all = (cls, from) => { const out = [];
    const walk = (e) => { if (e.className === cls) out.push(e);
      (e.children || []).forEach(walk); };
    walk(from || box); return out; };
  const cardTitles = () => all('kmkt-card').map((c) => {
    const b = (c.children || []).find((x) => x.tagName === 'b');
    return b ? b.textContent : ''; });
  /* land on the Plots tab */
  const tabs = all('btn kmkt-tab');
  tabs.find((t) => t.textContent.startsWith('Plots')).listeners.click();
  await flush();
  /* ranking bar present: class chips + sort select */
  const pchips = all('btn kmkt-pchip');
  assert.deepEqual(pchips.map((c) => c.textContent),
    ['All plots', 'Bare land', 'Built', 'Genesis Centre', '1–100',
     'Round', 'Pattern']);
  const sel = all('kmkt-sort')[0];
  assert.ok(sel, 'sort select present in Plots view');
  assert.deepEqual(sel.children.map((o) => o.textContent),
    ['Newest', 'Price low → high', 'Price high → low',
     'Lowest number', 'Most built']);
  /* cards: big number headline + factual labels + built summary */
  assert.equal(all('kmkt-card').length, 5);
  assert.ok(cardTitles().includes('Plot #50,005,000'),
    'plot number headlines the card, big');
  assert.ok(cardTitles().includes('Plot #42'));
  assert.match(box.textContent, /Genesis Centre/);
  assert.match(box.textContent, /Number 1–100 class/);
  assert.match(box.textContent, /Round number — ends in 000/);
  assert.match(box.textContent, /Repeating digits/);
  assert.match(box.textContent, /Palindrome/);
  assert.match(box.textContent, /Low hundreds/);
  assert.match(box.textContent, /BUILT — v3/);
  assert.match(box.textContent,
    /Built — v3 · 412 blocks · 3 versions · latest build at block 3050/);
  assert.match(box.textContent, /BUILT — v1/);
  assert.ok(!box.textContent.includes('$'),
    'no USD ($) anywhere in the rendered Plots market');
  /* sorts */
  const setSort = async (v) => { const s = all('kmkt-sort')[0];
    s.value = v; s.listeners.change(); await flush(); };
  await setSort('numberAsc');
  assert.deepEqual(cardTitles(), ['Plot #42', 'Plot #777',
    'Plot #1,221', 'Plot #2,000', 'Plot #50,005,000']);
  await setSort('priceAsc');
  assert.deepEqual(cardTitles(), ['Plot #1,221', 'Plot #2,000',
    'Plot #777', 'Plot #42', 'Plot #50,005,000']);
  await setSort('priceDesc');
  assert.deepEqual(cardTitles(), ['Plot #50,005,000', 'Plot #42',
    'Plot #777', 'Plot #2,000', 'Plot #1,221']);
  await setSort('builtDesc');
  assert.deepEqual(cardTitles().slice(0, 2),
    ['Plot #50,005,000', 'Plot #777']);
  await setSort('new');
  /* class filters */
  const setClass = async (label) => {
    all('btn kmkt-pchip').find((c) => c.textContent === label)
      .listeners.click(); await flush(); };
  await setClass('Built');
  assert.deepEqual(cardTitles().sort(), ['Plot #50,005,000', 'Plot #777']);
  await setClass('Bare land');
  assert.deepEqual(cardTitles().sort(),
    ['Plot #1,221', 'Plot #2,000', 'Plot #42']);
  await setClass('Genesis Centre');
  assert.deepEqual(cardTitles(), ['Plot #50,005,000']);
  await setClass('1–100');
  assert.deepEqual(cardTitles(), ['Plot #42']);
  await setClass('Round');
  assert.deepEqual(cardTitles().sort(), ['Plot #2,000', 'Plot #50,005,000']);
  await setClass('Pattern');
  assert.deepEqual(cardTitles().sort(), ['Plot #1,221', 'Plot #777']);
  await setClass('All plots');
  assert.equal(all('kmkt-card').length, 5);
  /* pure view function agrees with the rendered lanes */
  M2.setPlotView('numberAsc', 'all');
  await flush();
  assert.deepEqual(cardTitles(), ['Plot #42', 'Plot #777',
    'Plot #1,221', 'Plot #2,000', 'Plot #50,005,000']);
  M2.setPlotView('new', 'all');
});

test('built page: ranking code + vocabulary present', () => {
  const built = readFileSync(join(root, 'website', 'index.html'), 'utf8');
  for (const s of ['katlasNumberFacts', 'katlasNumberLabels',
    'Lowest number', 'Most built', 'Genesis Centre',
    'Repeating digits', 'Round number — ends in 000',
    'kmkt-plotbar', 'applyPlotView']) {
    assert.ok(built.includes(s), 'built page carries: ' + s);
  }
});

console.log(`katlas-plot-ranking: ${passed} tests passed`);
