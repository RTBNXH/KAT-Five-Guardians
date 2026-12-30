/* Mempool panel redesign (src/mempool-ui.js) — pure view models
 * plus a fake-DOM wiring test with mocked gateway data (no
 * network). Follows tests/markets-ui.mjs style.
 * Run: node tests/mempool-ui.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src', 'mempool-ui.js'), 'utf8');
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok ' + name); };
const atest = async (name, fn) => { await fn(); passed++; console.log('ok ' + name); };

const MP = {
  total: 3, bytes: 900, usage: 900, maxMempool: 33554432,
  minRelayFeeSatPerVb: 1, mempoolMinFeeSatPerVb: 1,
  totalVsize: 600, totalFeeSat: 5000,
  feeRate: { min: 0.5, max: 10, median: 2 },
  feeEstimate: { tiers: [
    { id: 'economy', label: 'Economy', targetBlocks: 3, satPerVb: 1 },
    { id: 'normal', label: 'Normal', targetBlocks: 2, satPerVb: 2 },
    { id: 'fast', label: 'Fast', targetBlocks: 1, satPerVb: 5 }] },
  buckets: [{ minFeeRate: 0, maxFeeRate: 1, txCount: 1, totalVsize: 100, totalFeeSat: 50 },
    { minFeeRate: 5, maxFeeRate: null, txCount: 1, totalVsize: 300, totalFeeSat: 3000 }],
  projectedBlocks: [
    { index: 0, label: 'Next block', txCount: 2, totalVsize: 500, totalFeeSat: 3400, minFeeRate: 2, maxFeeRate: 10, medianFeeRate: 6, fillPct: 0.1 },
    { index: 1, label: 'Block +1', txCount: 1, totalVsize: 100, totalFeeSat: 1600, minFeeRate: 0.5, maxFeeRate: 0.5, medianFeeRate: 0.5, fillPct: 0 },
    { index: 2, label: 'Block +2', txCount: 0, totalVsize: 0, totalFeeSat: 0, minFeeRate: null, maxFeeRate: null, medianFeeRate: null, fillPct: 0 }],
  txs: [
    { txid: 'a'.repeat(64), vsize: 300, feeSat: 3000, feeRate: 10, ancestorFeeRate: 10, bip125Replaceable: true },
    { txid: 'b'.repeat(64), vsize: 200, feeSat: 400, feeRate: 2, ancestorFeeRate: 2 },
    { txid: 'c'.repeat(64), vsize: 100, feeSat: 50, feeRate: 0.5, ancestorFeeRate: 0.5 }],
};
const BLOCKS = [
  { height: 2585, nTx: 12, time: 1766800000, miner: 'tkat1miner' },
  { height: 2584, nTx: 3, time: 1766799850, miner: null },
  { height: 2583, nTx: 7, time: 1766799700, miner: null }];

/* --- pure view models in a bare vm (no document) --- */
const sb0 = { console, window: {} };
sb0.window = sb0;
vm.createContext(sb0);
vm.runInContext(src, sb0);
const M = sb0.__katMempoolUI;
assert.ok(M, '__katMempoolUI exported');

test('projected cubes: median/range/fees/count/ETA from gateway projection', () => {
  const c = M.projectedCubes(MP);
  assert.equal(c.length, 3);
  assert.equal(c[0].median, 6);
  assert.equal(c[0].lo, 2); assert.equal(c[0].hi, 10);
  assert.equal(c[0].totalFeeKat, '0.000034');
  assert.equal(c[0].txCount, 2);
  assert.equal(c[0].etaText, 'In ~2.5 min');
  assert.equal(c[1].etaText, 'In ~5 min');
  assert.deepEqual(c.map((x) => x.index), [0, 1, 2]);
  assert.equal(c[2].txCount, 0);
  assert.deepEqual({ ...M.projectedCubes(null)[0] || {} }, {});
  assert.equal(M.projectedCubes({}).length, 0);
});

test('confirmed cubes: height/txs/ago, miner only when exposed', () => {
  const now = (1766800000 + 125) * 1000;
  const c = M.confirmedCubes(BLOCKS, now);
  assert.equal(c[0].height, 2585);
  assert.equal(c[0].nTx, 12);
  assert.equal(c[0].timeAgo, '2 min ago');
  assert.equal(c[0].miner, 'tkat1miner');
  assert.equal(c[1].miner, null);
});

test('fee tiers: No Priority = relay floor, Low/Med/High from feeEstimate', () => {
  const t = M.feeTiers(MP);
  assert.deepEqual(t.map((x) => x.label),
    ['No Priority', 'Low Priority', 'Medium Priority', 'High Priority']);
  assert.deepEqual(t.map((x) => x.satPerVb), [1, 1, 2, 5]);
  assert.equal(M.feeTiers({}).every((x) => x.satPerVb === null), true);
});

test('difficulty view: avg vs 150s target, % change UNKNOWN when not exposed', () => {
  const v = M.difficultyView({ difficulty: 0.25 }, BLOCKS, (1766800000 + 75) * 1000);
  assert.equal(v.current, 0.25);
  assert.equal(v.avgSec, 150);
  assert.equal(v.targetSec, 150);
  assert.equal(v.progressPct, 50);
  assert.equal(v.changePct, null); // gateway does not expose it
  assert.equal(M.difficultyView({}, [], 0).current, null);
});

test('stats: min fee live, memory pct only when bytes+max exposed', () => {
  const v = M.statsView(MP);
  assert.equal(v.minFee, 1);
  assert.equal(v.unconfirmed, 3);
  assert.equal(v.pct, 0); // 900 / 33554432 rounds to 0 — computed, not faked
  assert.equal(M.statsView({ total: 0 }).pct, null);
  assert.equal(M.statsView({ total: 0 }).bytes, null);
});

test('replacements: not exposed -> honest empty + RBF-signalled count', () => {
  const v = M.replacementsView(MP);
  assert.equal(v.exposed, false);
  assert.equal(v.rows.length, 0);
  assert.equal(v.rbfSignalled, 1);
  const v2 = M.replacementsView({ replacements: [{ txid: 'x', feeRate: 2 }], txs: [] });
  assert.equal(v2.exposed, true); assert.equal(v2.rows.length, 1);
});

test('recent rows: amount UNKNOWN (mempool feed has no output totals)', () => {
  const v = M.recentRows(MP, 2);
  assert.equal(v.total, 3);
  assert.equal(v.rows.length, 2);
  assert.equal(v.rows[0].amountKat, null);
  assert.equal(v.rows[0].feeRate, 10);
  assert.equal(v.rows[0].short, 'aaaaaaaaaa…aaaaaa');
  const v2 = M.recentRows({ txs: [{ txid: 'd'.repeat(64), totalOutSat: 150000000, ancestorFeeRate: 1 }] }, 10);
  assert.equal(v2.rows[0].amountKat, '1.5');
});

test('goggles treemap: squares sized by vsize, colored by fee band, area exact', () => {
  const r = M.gogglesModel(MP.txs, 'all', 640, 420);
  assert.equal(r.length, 3);
  const area = r.reduce((n, q) => n + q.w * q.h, 0);
  assert.ok(Math.abs(area - 640 * 420) < 1, 'treemap fills the canvas');
  const big = r.reduce((a, b) => (a.w * a.h > b.w * b.h ? a : b));
  assert.equal(big.txid, 'a'.repeat(64)); // largest vsize -> largest square
  assert.equal(big.color, '#e8323a'); // 10 sat/vB -> high band
  assert.equal(M.gogglesModel(MP.txs, 'low', 640, 420).length, 1);
  assert.equal(M.gogglesModel([], 'all', 640, 420).length, 0);
  assert.equal(M.bandOf(0.5), 'low'); assert.equal(M.bandOf(3), 'med');
  assert.equal(M.bandOf(9), 'high');
});

/* --- fake-DOM wiring with mocked gateway --- */
class El {
  constructor(tag) { this.tagName = tag; this.children = [];
    this.listeners = {}; this.attrs = {}; this.className = '';
    this.style = {}; this._text = ''; this.hidden = false; }
  appendChild(c) { this.children.push(c); return c; }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(k, fn) { this.listeners[k] = fn; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text +
    this.children.map((c) => c.textContent || '').join(''); }
  getContext() { return { fillStyle: '', strokeStyle: '', font: '',
    lineWidth: 1, globalAlpha: 1, textAlign: '', fillRect() {}, fillText() {},
    beginPath() {}, closePath() {}, arc() {}, fill() {},
    moveTo() {}, lineTo() {}, stroke() {},
    createLinearGradient: () => ({ addColorStop() {} }) }; }
}
const IDS = ['panel-mempool', 'mp-proj-cubes', 'mp-conf-cubes', 'mp-drill',
  'mp-fees', 'mp-diff-avg', 'mp-diff-avg-sub', 'mp-diff-cur', 'mp-diff-change',
  'mp-diff-bar', 'mp-treemap', 'mp-goggle-note', 'mp-goggles-title',
  'mp-incoming', 'mp-min-fee', 'mp-unconfirmed', 'mp-mem-note', 'mp-mem-bar',
  'mp-fee-bands', 'mp-sentinel', 'mp-replacements', 'mp-recent-txs',
  'mp-about-identity',
  'mp-recent-more', 'mp-source',
  'mp-shared-head', 'mp-net-btn', 'mp-net-menu', 'mp-net-name', 'mp-net-ic',
  'mp-net-label', 'mp-net-note', 'mp-diff-title', 'mp-mine-diff-title',
  'mp-about-provider', 'mp-diff-note', 'mp-fee-title', 'mp-fee-honesty',
  'mp-acc-rbf', 'mp-acc-maxfee', 'mp-acc-vsize', 'mp-acc-stats',
  'mp-acc-goggles', 'mp-acc-gog-note', 'mp-acc-trend',
  'mp-mine-window', 'mp-mine-reward', 'mp-mine-reward-unit', 'mp-mine-avgfees',
  'mp-mine-avgfees-unit', 'mp-mine-avgtxfee', 'mp-mine-note', 'mp-mine-diff',
  'mp-mine-trend', 'mp-mine-halving', 'mp-mine-halving-note', 'mp-mine-donut',
  'mp-mine-legend', 'mp-mine-graph',
  'mp-net-graph', 'mp-net-peers', 'mp-net-light', 'mp-net-height',
  'mp-net-mempool', 'mp-net-lag', 'mp-net-seeds', 'mp-net-gw', 'mp-net-history',
  'mp-graph-area', 'mp-graph-brush', 'mp-graph-vbs', 'mp-graph-note',
  'mp-blocks-list'];
const CANVAS = new Set(['mp-treemap', 'mp-incoming', 'mp-acc-goggles',
  'mp-acc-trend', 'mp-mine-donut', 'mp-mine-graph', 'mp-net-graph',
  'mp-net-history', 'mp-graph-area', 'mp-graph-brush', 'mp-graph-vbs']);
const byId = {};
IDS.forEach((id) => { byId[id] = new El(CANVAS.has(id) ? 'canvas' : 'div');
  if (CANVAS.has(id)) { byId[id].width = 640; byId[id].height = 300; } });
const chips = ['all', 'low', 'med', 'high'].map((b) => {
  const c = new El('button'); c.attrs['data-mp-band'] = b; return c; });
const SECTIONS = ['dashboard', 'fee', 'mining', 'network', 'graphs', 'blocks', 'about'];
const sectionEls = SECTIONS.map((k) => { const e = new El('div');
  e.attrs['data-mp-section'] = k; e.hidden = k !== 'dashboard'; return e; });
const tabEls = SECTIONS.map((k) => { const e = new El('button');
  e.attrs['data-mp-tab'] = k; return e; });
const head = new El('head');
const EXT = { mempool: { count: 100, vsize: 50000, total_fee: 60000,
    fee_histogram: [[0.5, 10000], [3, 20000], [7, 20000]] },
  fees: { fastestFee: 5, halfHourFee: 2, hourFee: 1, minimumFee: 1 },
  proj: [{ blockVSize: 40000, nTx: 80, totalFees: 50000, medianFee: 3, feeRange: [1, 9] }],
  blocks: [{ id: 'abc', height: 981658, timestamp: 1798268636, tx_count: 6338,
    difficulty: 1.3e14, extras: { totalFees: 176700, pool: { name: 'F2Pool' } } }],
  recent: [{ txid: 'x'.repeat(64), fee: 220, vsize: 140, value: 5116 }],
  diffAdj: { difficultyChange: -6.61 } };
const store = {};
const sb = { console, URL, localStorage: {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); } },
  fetch: (u) => Promise.resolve({ json: () => Promise.resolve(
    u.startsWith('https://mempool.space/api')
      ? (u.includes('/mempool/recent') ? EXT.recent
        : u.includes('/v1/fees/mempool-blocks') ? EXT.proj
        : u.includes('/v1/fees/recommended') ? EXT.fees
        : u.includes('/v1/difficulty-adjustment') ? EXT.diffAdj
        : u.includes('/v1/blocks') ? EXT.blocks
        : u.includes('/mempool') ? EXT.mempool : {})
    : u.includes('/api/mempool') ? MP
    : u.includes('/api/presence') ? { light_clients_online: 2 }
    : u.includes('/status') ? { height: 2585, mempoolTx: 3, difficulty: 0.25, peers: 3, indexerHeight: 2585, chain: 'test', bestHash: 'b'.repeat(64) }
    : u.includes('/block/0') ? { block: { height: 0, hash: '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878' } }
    : u.includes('/tx/' + 'a'.repeat(64)) ? { ok: true, tx: { totalOutSat: 123456789 } }
    : u.includes('/tx/' + 'b'.repeat(64)) ? { ok: true, tx: { vout: [{ valueSat: 1000 }, { valueSat: 2500 }] } }
    : u.includes('/tx/' + 'c'.repeat(64)) ? { ok: false, error: 'TX_NOT_FOUND' }
    : u.includes('/blocks') ? { blocks: BLOCKS } : {}) }),
  document: { readyState: 'complete', head,
    getElementById: (id) => byId[id] || null,
    createElement: (t) => new El(t),
    querySelectorAll: (sel) => (sel === '[data-mp-band]' ? chips
      : sel === '[data-mp-section]' ? sectionEls
      : sel === '[data-mp-tab]' ? tabEls : []),
    addEventListener: () => {} },
  window: {} };
sb.window = sb;
vm.createContext(sb);
vm.runInContext(src, sb);

await atest('wiring: poll renders cubes, fees, difficulty, stats live', async () => {
  await sb.__katMempoolPoll();
  assert.match(byId['mp-proj-cubes'].textContent, /~6 Katoshi\/vB/);
  assert.match(byId['mp-proj-cubes'].textContent, /In ~2\.5 min/);
  assert.match(byId['mp-conf-cubes'].textContent, /#2585/);
  assert.match(byId['mp-conf-cubes'].textContent, /Miner tkat1miner/);
  assert.match(byId['mp-fees'].textContent, /No Priority/);
  assert.match(byId['mp-diff-avg'].textContent, /150s average block time/);
  assert.equal(byId['mp-diff-cur'].textContent, '0.25');
  assert.equal(byId['mp-diff-change'].textContent, 'UNKNOWN');
  assert.equal(byId['mp-min-fee'].textContent, '1');
  assert.equal(byId['mp-unconfirmed'].textContent, '3');
  assert.match(byId['mp-mem-note'].textContent, /900 bytes in mempool of 33554432 bytes/);
  assert.match(byId['mp-source'].textContent, /live KAT testnet gateway mempool · 3 txs/);
});

await atest('wiring: replacements honest empty, recent table + Show More', async () => {
  assert.match(byId['mp-replacements'].textContent, /No recent replacements/);
  assert.match(byId['mp-replacements'].textContent, /1 waiting transaction\(s\) are RBF-signalled/);
  assert.match(byId['mp-recent-txs'].textContent, /AMOUNT KAT \(TESTNET\)/);
  assert.match(byId['mp-recent-txs'].textContent, /UNKNOWN/); // amount
  assert.equal(byId['mp-recent-more'].hidden, true); // only 3 txs < page 10
});

await atest('wiring: goggles chip filters + title updates', async () => {
  chips[1].listeners.click(); // low
  assert.equal(byId['mp-goggles-title'].textContent, 'Mempool Goggles: Under 2 Katoshi/vB');
  assert.equal(chips[1].attrs['aria-pressed'], 'true');
  chips[0].listeners.click();
  assert.equal(byId['mp-goggles-title'].textContent, 'Mempool Goggles: All');
});

/* --- expansion: pure models --- */
test('expansion pure: normalizeExternal maps mempool.space shapes', () => {
  const v = M.normalizeExternal(M.NETWORKS['btc-mainnet'], {
    mempool: { count: 100, vsize: 50000, total_fee: 60000,
      fee_histogram: [[0.5, 10000], [3, 20000], [7, 20000]] },
    fees: { fastestFee: 5, halfHourFee: 2, hourFee: 1, minimumFee: 1 },
    projBlocks: [{ blockVSize: 40000, nTx: 80, totalFees: 50000, medianFee: 3, feeRange: [1, 9] }],
    blocks: [{ id: 'abc', height: 981658, timestamp: 1798268636, tx_count: 6338,
      difficulty: 1.3e14, extras: { totalFees: 176700, pool: { name: 'F2Pool' } } }],
    recent: [{ txid: 'x'.repeat(64), fee: 220, vsize: 140, value: 5116 }],
    diffAdj: { difficultyChange: -6.61 } });
  assert.equal(v.mp.total, 100);
  assert.equal(v.mp.projectedBlocks[0].medianFeeRate, 3);
  assert.equal(v.mp.txs[0].totalOutSat, 5116); // amount KNOWN on this API
  assert.equal(v.st.peers, null); // never invented
  assert.equal(v.st.difficultyChangePct, -6.61);
  assert.equal(v.blocks[0].miner, 'F2Pool');
  assert.equal(M.subsidyFor('btc-mainnet', 981658), 3.125);
  assert.equal(M.subsidyFor('fractal-mainnet', 100), null);
  assert.equal(M.subsidyFor('kat-testnet', 5), 12.375);
  assert.equal(M.nextHalving(2585, 840000), 840000);
  assert.equal(M.nextHalving(981658, 210000), 1050000);
});

test('expansion pure: mining/halving/miner groups/network view', () => {
  const mv = M.miningView(BLOCKS.map((b) => ({ ...b, totalFeesSat: 100000 })), 12.375);
  assert.equal(mv.reward, '37.128'); // 3*12.375 + 0.003 fees
  assert.equal(mv.avgTxFeeSat, 13636.4); // 300000 sat / 22 tx
  const hv = M.halvingView(2585, 840000, 150);
  assert.equal(hv.remaining, 837415);
  const g = M.minerGroups(BLOCKS);
  assert.equal(g[0].count, 0); // fixture miner is not the premine address
  assert.equal(g[1].count, 1); // tkat1miner -> other
  assert.equal(g[2].count, 2); // null miners -> UNKNOWN
  const nv = M.networkView({ peers: 3, height: 2585, mempoolTx: 3, indexerHeight: 2580 },
    { light_clients_online: 2 });
  assert.deepEqual({ ...nv }, { peers: 3, light: 2, height: 2585, mempoolTx: 3, indexerLag: 5 });
  const nv2 = M.networkView({ height: 981658 }, null);
  assert.equal(nv2.peers, null); assert.equal(nv2.light, null);
  const vb = M.vbsSeries([{ t: 0, vsize: 100 }, { t: 15000, vsize: 400 }, { t: 30000, vsize: 200 }]);
  assert.equal(vb[0].vbs, 20); assert.equal(vb[1].vbs, 0); // drops are not negative flow
});

/* --- expansion: wiring --- */
await atest('expansion wiring: KAT poll fills mining + network tabs', async () => {
  await sb.__katMempoolPoll();
  assert.equal(byId['mp-mine-reward'].textContent, '37.125'); // 3 blocks x 12.375, fees UNKNOWN in fixture
  assert.equal(byId['mp-mine-halving'].textContent, 'Block 840000');
  assert.equal(byId['mp-net-peers'].textContent, '3');
  assert.equal(byId['mp-net-light'].textContent, '2'); // separate from peers
  assert.match(byId['mp-net-seeds'].textContent, /3 peers/); // peer total, in/out UNKNOWN split
  assert.match(byId['mp-mine-note'].textContent, /\$0\.01 per KAT \(a penny\)/);
  assert.equal(byId['mp-net-lag'].textContent, '0');
  assert.match(byId['mp-blocks-list'].textContent, /#2585/);
  assert.match(byId['mp-acc-maxfee'].textContent, /10/);
});

await atest('expansion wiring: sub-tabs show exactly one section', async () => {
  const vis = () => sectionEls.filter((e) => !e.hidden)
    .map((e) => e.attrs['data-mp-section']);
  tabEls[2].listeners.click(); // mining
  assert.deepEqual(vis(), ['mining']);
  assert.equal(byId['mp-shared-head'].style.display, ''); // cubes header stays
  tabEls[3].listeners.click(); // network
  assert.deepEqual(vis(), ['network']);
  assert.equal(byId['mp-shared-head'].style.display, 'none');
  tabEls[0].listeners.click();
  assert.deepEqual(vis(), ['dashboard']);
});

await atest('switcher: locked KAT Mainnet, mainnet note, own storage key, external routing', async () => {
  const rows = byId['mp-net-menu'].children;
  assert.equal(rows.length, 6);
  const katMain = rows.find((r) => r.attrs['data-mp-network'] === 'kat-mainnet');
  assert.equal(katMain.disabled, true);
  assert.equal(sb.__katSelectNetwork('kat-mainnet'), false);
  assert.equal(sb.__katSelectNetwork('btc-mainnet'), true);
  assert.equal(store['kat-explorer-network'], 'btc-mainnet');
  assert.deepEqual(Object.keys(store), ['kat-explorer-network']); // wallet keys untouched
  assert.equal(byId['mp-net-name'].textContent, 'Bitcoin (mainnet)');
  assert.equal(byId['mp-net-note'].textContent, 'Explorer view — wallet signing NOT LIVE');
  assert.equal(byId['mp-diff-title'].textContent, 'Difficulty Adjustment');
  await sb.__katMempoolPoll(); // routes to mempool.space API mock
  assert.equal(byId['mp-unconfirmed'].textContent, '100');
  assert.equal(byId['mp-net-peers'].textContent, 'UNKNOWN'); // API serves no peers
  assert.equal(byId['mp-net-light'].textContent, 'UNKNOWN — KAT-only metric');
  assert.match(byId['mp-recent-txs'].textContent, /0\.00005116/); // amount live on this API
  assert.equal(sb.__katSelectNetwork('kat-testnet'), true);
  assert.equal(byId['mp-net-name'].textContent, 'KAT Testnet');
});

/* --- genesis identity verdict + tx totals (2026-12-26) --- */
test('pure: genesisVerdict verified only for the pinned testnet pair', () => {
  const G = M.GENESIS_KAT;
  const v = M.genesisVerdict({ chain: 'test', genesisHash: G, height: 2821, bestHash: 'b'.repeat(64) });
  assert.equal(v.state, 'verified');
  assert.match(v.line, /VERIFIED \u2014 KAT testnet \u00b7 genesis matched \(genesis 000000000999\u2026f4d878\)/);
  const tampered = M.genesisVerdict({ chain: 'test', genesisHash: 'f'.repeat(64), height: 6, bestHash: 'b'.repeat(64) });
  assert.equal(tampered.state, 'mismatch');
  assert.equal(tampered.line, 'NOT VERIFIED \u2014 genesis mismatch');
  assert.equal(M.genesisVerdict({ chain: 'main', genesisHash: G, height: 6, bestHash: 'b'.repeat(64) }).state, 'pending');
  assert.equal(M.genesisVerdict({ chain: 'test', genesisHash: G, height: 6, bestHash: '' }).state, 'pending');
  assert.equal(M.genesisVerdict({ chain: 'test', genesisHash: '', height: 6, bestHash: 'b'.repeat(64) }).state, 'pending');
  assert.equal(M.genesisVerdict(null).state, 'pending');
});

test('pure: txOutTotal prefers totalOutSat, falls back to vout sum', () => {
  assert.equal(M.txOutTotal({ totalOutSat: 6109074721, vout: [{ valueSat: 1 }] }), 6109074721);
  assert.equal(M.txOutTotal({ vout: [{ valueSat: 4308 }, { valueSat: 823700000 }, { valueSat: 5285370413 }] }), 6109074721);
  assert.equal(M.txOutTotal({ vout: [{ valueSat: 100 }, {}] }), null);
  assert.equal(M.txOutTotal({}), null);
  assert.equal(M.txOutTotal(null), null);
});

await atest('wiring: genesis check publishes VERIFIED + recent amounts enrich via /tx', async () => {
  await sb.__katMempoolPoll();
  for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r));
  assert.equal(sb.__katIdentity.state, 'verified');
  assert.match(sb.__katIdentityLine(), /VERIFIED \u2014 KAT testnet \u00b7 genesis matched/);
  assert.match(byId['mp-about-identity'].textContent, /VERIFIED \u2014 KAT testnet \u00b7 genesis matched/);
  assert.match(byId['mp-source'].textContent, /VERIFIED \u2014 KAT testnet \u00b7 genesis matched/);
  const recent = byId['mp-recent-txs'].textContent;
  assert.match(recent, /1\.23456789/); // tx a: totalOutSat from /tx
  assert.match(recent, /0\.000035/); // tx b: vout sum 3500 sat
  assert.match(recent, /UNKNOWN/); // tx c: /tx answered TX_NOT_FOUND, stays UNKNOWN
});

/* --- 2026-12-26 steers: CPFP packing, cube taps, tiers, offline --- */
const gwMod = await import('../tools/testnet-gateway.mjs');
const INFO = { size: 3, bytes: 600, usage: 600, maxmempool: 33554432,
  minrelaytxfee: 0.00001, mempoolminfee: 0.00001 };
/* CPFP fixture: parent P pays 1 sat/vB alone; child C pays for
 * both (ancestor fee 4200 sat over 400 vB = 10.5 sat/vB); an
 * unrelated tx U sits at 5 sat/vB. Node verbose fields carry
 * fees.ancestor/ancestorsize — the gateway must lift P to C's
 * effective rate. */
const CPFP_RAW = {
  ['p'.repeat(64)]: { vsize: 200, fees: { base: 0.00000200, ancestor: 0.00004200 },
    ancestorsize: 400, ancestorcount: 1, descendantcount: 2, depends: [],
    time: 1, 'bip125-replaceable': false },
  ['c'.repeat(64)]: { vsize: 200, fees: { base: 0.00004000, ancestor: 0.00004200 },
    ancestorsize: 400, ancestorcount: 2, descendantcount: 1,
    depends: ['p'.repeat(64)], time: 2, 'bip125-replaceable': false },
  ['u'.repeat(64)]: { vsize: 100, fees: { base: 0.00000500, ancestor: 0.00000500 },
    ancestorsize: 100, ancestorcount: 1, descendantcount: 1, depends: [],
    time: 3, 'bip125-replaceable': false },
};
test('CPFP packing: child pays for parent — parent packs at child effective rate', () => {
  const view = gwMod.buildMempoolView(CPFP_RAW, INFO);
  assert.equal(view.txs[0].ancestorFeeRate, 10.5);
  assert.equal(view.txs[1].ancestorFeeRate, 10.5);
  assert.deepEqual([view.txs[0].txid, view.txs[1].txid].sort(),
    ['c'.repeat(64), 'p'.repeat(64)].sort());
  assert.equal(view.txs[2].txid, 'u'.repeat(64));
  assert.equal(view.txs[2].ancestorFeeRate, 5);
  assert.equal(view.projectedBlocks[0].txCount, 3);
  /* portal mirror packs the same members in the same order */
  const packed = M.packProjected(view.txs);
  assert.deepEqual(packed[0].members.map((t) => t.txid),
    view.txs.map((t) => t.txid));
});
test('packing skips an oversize tx instead of cutting the block', () => {
  const txs = [
    { txid: 'a'.repeat(64), vsize: 600000, ancestorFeeRate: 30, feeRate: 30 },
    { txid: 'b'.repeat(64), vsize: 600000, ancestorFeeRate: 20, feeRate: 20 },
    { txid: 'd'.repeat(64), vsize: 100000, ancestorFeeRate: 10, feeRate: 10 }];
  const packed = M.packProjected(txs);
  assert.deepEqual(packed[0].members.map((t) => t.txid[0]), ['a', 'd']);
  assert.deepEqual(packed[1].members.map((t) => t.txid[0]), ['b']);
});
test('ancestor-feerate fill: high fee next block, slow txs later cubes', () => {
  const txs = [50, 40, 30, 20, 10, 5, 2, 1].map((rate, i) => ({
    txid: String(i).repeat(64), vsize: 400000,
    ancestorFeeRate: rate, feeRate: rate }));
  const packed = M.packProjected(txs);
  assert.deepEqual(packed.map((b) => b.members.map((t) => t.ancestorFeeRate)),
    [[50, 40], [30, 20], [10, 5]]);
  /* remaining slow txs (2, 1) wait beyond the 3 projected cubes */
});
test('tier derivation equals projected-block packing cutoffs', () => {
  const raw = {};
  [['a', 30], ['b', 20], ['d', 10]].forEach(([ch, rate]) => {
    raw[ch.repeat(64)] = { vsize: 600000,
      fees: { base: rate * 600000 / 1e8, ancestor: rate * 600000 / 1e8 },
      ancestorsize: 600000, ancestorcount: 1, descendantcount: 1,
      depends: [], time: 1, 'bip125-replaceable': false };
  });
  const view = gwMod.buildMempoolView(raw, INFO);
  const byId = Object.fromEntries(
    view.feeEstimate.tiers.map((t) => [t.id, t.satPerVb]));
  assert.equal(byId.fast, 20.1); // marginal tx of block 1 + 0.1
  assert.equal(byId.normal, 1); // all fit in 2 blocks -> relay floor
  assert.equal(byId.economy, 1);
  assert.equal(view.feeEstimate.method, 'projected-block-cutoff');
});
await atest('wiring: projected cubes display 7.5/5/2.5 left-to-right, next nearest divider', async () => {
  const cubes = byId['mp-proj-cubes'].children.filter((c) => c.listeners.click);
  assert.equal(cubes.length, 3);
  assert.match(cubes[0].textContent, /In ~7\.5 min/);
  assert.match(cubes[1].textContent, /In ~5 min/);
  assert.match(cubes[2].textContent, /In ~2\.5 min/);
  /* farthest cube drills Block +2 (empty), not the next block */
  cubes[0].listeners.click();
  assert.match(byId['mp-drill'].textContent, /Block \+2/);
  assert.match(byId['mp-drill'].textContent,
    /No transactions are projected into this block/);
});
await atest('wiring: projected cube tap drills member txs with vsize + amount', async () => {
  const cube = byId['mp-proj-cubes'].children
    .filter((c) => c.listeners.click).pop(); // rightmost = next block
  assert.ok(cube, 'projected cube is tappable');
  cube.listeners.click();
  const drill = byId['mp-drill'].textContent;
  assert.match(drill, /members packed by ancestor feerate/);
  assert.match(drill, /300 vB/);
  await new Promise((r) => setTimeout(r, 10));
  const drill2 = byId['mp-drill'].textContent;
  assert.match(drill2, /Σ out 0\.000035 KAT/); // tx b vout sum
  assert.match(drill2, /amount UNKNOWN/); // tx a: no vout in answer
  const row = byId['mp-drill'].children.find((c) => c.listeners.click);
  assert.ok(row, 'drill row is tappable (named feedback via lookup)');
});
await atest('wiring: fees name the derivation + tx count', async () => {
  assert.match(byId['mp-fees'].textContent,
    /from projected block cutoffs · mempool 3 txs/);
  assert.match(byId['mp-fees'].textContent,
    /same gateway estimates FORGE uses/);
});
/* offline sandbox: every fetch rejects */
const byId2 = {};
IDS.forEach((id) => { byId2[id] = new El(CANVAS.has(id) ? 'canvas' : 'div');
  if (CANVAS.has(id)) { byId2[id].width = 640; byId2[id].height = 300; } });
const sbOff = { console, URL, localStorage: {
    getItem: () => null, setItem: () => {} },
  fetch: () => Promise.reject(new Error('offline')),
  document: { readyState: 'complete', head: new El('head'),
    getElementById: (id) => byId2[id] || null,
    createElement: (t) => new El(t),
    querySelectorAll: () => [], addEventListener: () => {} },
  window: {} };
sbOff.window = sbOff;
vm.createContext(sbOff);
vm.runInContext(src, sbOff);
await atest('offline: cubes UNKNOWN with reason, no tiers invented', async () => {
  await sbOff.__katMempoolPoll();
  assert.match(byId2['mp-proj-cubes'].textContent,
    /Projected blocks UNKNOWN — gateway not reached yet/);
  assert.match(byId2['mp-conf-cubes'].textContent,
    /Latest blocks UNKNOWN — gateway not reached yet/);
  assert.equal(byId2['mp-fees'].textContent, '');
});
/* empty-mempool sandbox: gateway reachable, zero txs */
const MP_EMPTY = { ...MP, total: 0, txs: [],
  feeEstimate: { tiers: [
    { id: 'economy', label: 'Economy', targetBlocks: 3, satPerVb: 1 },
    { id: 'normal', label: 'Normal', targetBlocks: 2, satPerVb: 1 },
    { id: 'fast', label: 'Fast', targetBlocks: 1, satPerVb: 1 }] },
  projectedBlocks: MP.projectedBlocks.map((b) => ({ ...b, txCount: 0,
    totalVsize: 0, totalFeeSat: 0, minFeeRate: null, maxFeeRate: null,
    medianFeeRate: null })) };
const byId3 = {};
IDS.forEach((id) => { byId3[id] = new El(CANVAS.has(id) ? 'canvas' : 'div');
  if (CANVAS.has(id)) { byId3[id].width = 640; byId3[id].height = 300; } });
const sbEmpty = { console, URL, localStorage: {
    getItem: () => null, setItem: () => {} },
  fetch: (u) => Promise.resolve({ json: () => Promise.resolve(
    u.includes('/api/mempool') ? MP_EMPTY
    : u.includes('/api/presence') ? {}
    : u.includes('/status') ? { height: 2585, mempoolTx: 0, difficulty: 0.25, peers: 3, indexerHeight: 2585, chain: 'test', bestHash: 'b'.repeat(64) }
    : u.includes('/block/0') ? { block: { height: 0, hash: '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878' } }
    : u.includes('/blocks') ? { blocks: BLOCKS } : {}) }),
  document: { readyState: 'complete', head: new El('head'),
    getElementById: (id) => byId3[id] || null,
    createElement: (t) => new El(t),
    querySelectorAll: (sel) => (sel === '[data-mp-band]' ? chips
      : sel === '[data-mp-section]' ? sectionEls
      : sel === '[data-mp-tab]' ? tabEls : []),
    addEventListener: () => {} },
  window: {} };
sbEmpty.window = sbEmpty;
vm.createContext(sbEmpty);
vm.runInContext(src, sbEmpty);
await atest('empty mempool: honest wording, distinct from offline', async () => {
  await sbEmpty.__katMempoolPoll();
  assert.match(byId3['mp-fees'].textContent,
    /Mempool empty — the next block takes any feerate/);
  assert.doesNotMatch(byId3['mp-proj-cubes'].textContent, /UNKNOWN/);
});
test('penny reference only: $0.01/KAT target, no other dollar amount', () => {
  assert.ok(!src.includes('USD'), 'mempool-ui.js contains no USD token');
  const dollars = src.match(/\$\s?\d+(?:\.\d+)?/g) || [];
  assert.ok(dollars.length > 0 && dollars.every((d) => d === '$0.01'),
    'only Ivan testnet penny target $0.01 appears: ' + dollars.join(','));
  assert.match(src, /target\/reference only, not a market price and no guarantee/);
});
test('unknowns audit: difficulty vs 10 ago, windowStats, seedView', () => {
  const dv = M.difficultyView({ difficulty: 0.3, difficultyPrev10: 0.25 }, BLOCKS, 0);
  assert.equal(dv.changePct, 20);
  assert.equal(M.difficultyView({ difficulty: 0.3 }, BLOCKS, 0).changePct, null);
  const now = 1798600000 * 1000;
  const rows = Array.from({ length: 200 }, (_, i) => ({
    height: 5000 - i, nTx: 2, totalFeesSat: 100000, time: 1798600000 - i * 150 }));
  const ws = M.windowStats(rows.concat(rows.slice(0, 10)), now);
  assert.equal(ws.last144.blocks, 144);
  assert.equal(ws.last144.txs, 288);
  assert.equal(ws.last24h.blocks, 200); // 200*150s < 24h
  assert.equal(ws.total, 200); // deduped
  assert.match(M.seedView({ peers: 5 }, { error: 'not found' }, { peers: 2 }).text,
    /5 peers \u00b7 gateway2 2 peers \u00b7 seed in\/out UNKNOWN/);
  assert.match(M.seedView({ peers: 5 }, { seedConnections: 3 }, null).text,
    /3 seed connection/);
  assert.match(M.seedView(null, null, null).text, /UNKNOWN \u2014 gateway offline/);
});

test('block found/solved: baseline, rise, multi, reorg, no-change', () => {
  assert.equal(M.blockFoundEvent(null, 5000), null);
  assert.equal(M.blockFoundEvent(5000, 5000), null);
  assert.equal(M.blockFoundEvent(5000, null), null);
  assert.deepEqual(M.blockFoundEvent(5000, 5001),
    { kind: 'found', height: 5001, count: 1, prev: 5000 });
  assert.equal(M.blockFoundEvent(5000, 5003).count, 3);
  assert.deepEqual(M.blockFoundEvent(5001, 5000),
    { kind: 'reorg', height: 5000, count: 1, prev: 5001 });
});

console.log(`mempool-ui: ${passed} tests passed`);
