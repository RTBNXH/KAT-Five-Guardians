/* Coin selection tests (2026-12-23): protected UTXOs
 * (inscription/rune/.kat domain/locked/immature coinbase)
 * never selected — dry-run exclusion proof; descendant
 * depth <=20 with DESCENDANT_LIMIT when only deep inputs
 * could fund; fan-out batches <=20 confirm-between;
 * congestion rate rises under load, never below user base.
 * Run: node tests/coin-select.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  katCongestionRate, katPlanFanout, katSelectCoins,
  katUtxoDepth, katUtxoProtected,
} from '../src/coin-select.js';

let n = 0;
const u = (i, valueSat, extra = {}) => ({
  txid: i.toString(16).padStart(64, '0'), vout: 0, valueSat,
  confirmations: 10, ...extra });
const fee10 = (inputs) => inputs * 10;

// --- protected predicate: every flag/shape ---
for (const bad of [
  u(1, 1000, { protected: true }), u(2, 1000, { inscribed: true }),
  u(3, 1000, { locked: true }), u(4, 1000, { domain: 'aim.kat' }),
  u(5, 1000, { katDomain: true }), u(6, 1000, { spendable: false }),
  u(7, 1000, { inscriptions: ['ab'.repeat(32) + 'i0'] }),
  u(8, 1000, { runeBalances: [{ id: '240:1', amount: '5' }] }),
  u(9, 1000, { runes: { '240:1': '5' } }),
  u(10, 1000, { balances: [{ id: '240:1', amount: '5' }] }),
  u(11, 1000, { unclassified: true }),
  u(12, 1000, { classification: 'unclassified' }),
  u(13, 1000, { coinbase: true, confirmations: 100 }),
  u(14, 1000, { coinbase: true, confirmations: 0 }),
  u(15, 1000, { coinbase: true, confirmations: undefined }),
  null, undefined, {}, u(16, 0), u(17, -5),
  { txid: 'zz', vout: 0, valueSat: 1000 },
  { txid: 'aa'.repeat(32), vout: -1, valueSat: 1000 },
]) assert.equal(katUtxoProtected(bad), true, JSON.stringify(bad));
assert.equal(katUtxoProtected(u(20, 1000)), false);
assert.equal(katUtxoProtected(
  u(21, 1000, { coinbase: true, confirmations: 101 })), false,
  'mature coinbase (101 conf) spendable');
assert.equal(katUtxoProtected(u(22, 1000,
  { protected: false, spendable: true, inscriptions: [],
    runeBalances: [] })), false);
console.log('ok protected predicate (inscription/rune/domain/locked/' +
  'unclassified/immature/invalid)'); n++;

// --- dry-run exclusion proof: protected are largest, never picked ---
{
  const pool = [
    u(31, 9000000, { inscriptions: ['cd'.repeat(32) + 'i0'] }),
    u(32, 8000000, { runeBalances: [{ id: '240:1', amount: '9' }] }),
    u(33, 7000000, { domain: 'dewayn.kat' }),
    u(34, 6000000, { locked: true }),
    u(35, 5000000, { coinbase: true, confirmations: 50 }),
    u(36, 2000), u(37, 3000),
  ];
  const sel = katSelectCoins(pool, { targetSat: 4000, feeSatFor: fee10 });
  assert.equal(sel.ok, true, sel.detail);
  assert.deepEqual(sel.inputs.map((x) => x.valueSat), [3000, 2000],
    'only cardinal UTXOs, largest first within depth');
  assert.deepEqual(sel.excludedProtected,
    { count: 5, sat: 35000000 }, 'dry-run exclusion proof');
  assert.deepEqual(sel.excludedDescendant, { count: 0, sat: 0 });
  assert.equal(sel.inSum, 5000);
  assert.equal(sel.feeSat, 20);
  assert.equal(sel.change, 5000 - 4000 - 20);
  assert.equal(sel.depth, 1, 'confirmed inputs -> resulting depth 1/20');
  console.log('ok dry-run proof: 5 protected (35,000,000 Katoshi) excluded, ' +
    'cardinal-only selection'); n++;
}
// Only protected funds exist -> insufficient, nothing selected.
{
  const sel = katSelectCoins(
    [u(41, 99999999, { domain: 'only.kat' }),
     u(42, 88888888, { inscribed: true })],
    { targetSat: 1000, feeSatFor: fee10 });
  assert.equal(sel.ok, false);
  assert.equal(sel.code, 'INSUFFICIENT');
  assert.deepEqual(sel.inputs, []);
  assert.equal(sel.excludedProtected.count, 2);
  assert.match(sel.detail, /never spent/);
  console.log('ok protected-only wallet -> INSUFFICIENT, zero inputs'); n++;
}
// excludeKeys (indexer protected set) counted as protected.
{
  const a = u(43, 5000), b = u(44, 5000);
  const sel = katSelectCoins([a, b], { targetSat: 1000,
    feeSatFor: fee10, excludeKeys: { [a.txid + ':0']: 1 } });
  assert.deepEqual(sel.inputs.map((x) => x.txid), [b.txid]);
  assert.equal(sel.excludedProtected.count, 1);
  console.log('ok excludeKeys protected set'); n++;
}

// --- depth: preference, boundary, descendant limit ---
assert.equal(katUtxoDepth(u(50, 1)), 0, 'confirmed = depth 0');
assert.equal(katUtxoDepth(u(51, 1, { confirmations: 0 })), 1);
assert.equal(katUtxoDepth(u(52, 1, { ancestorCount: 7 })), 7,
  'explicit field wins over confirmations');
assert.equal(katUtxoDepth(u(53, 1,
  { confirmations: 0, descendantCount: 3, chainDepth: 9 })), 9);
{
  // Confirmed smaller beats unconfirmed huge.
  const sel = katSelectCoins(
    [u(54, 100000, { confirmations: 0, ancestorCount: 5 }), u(55, 2000)],
    { targetSat: 1000, feeSatFor: fee10 });
  assert.deepEqual(sel.inputs.map((x) => x.valueSat), [2000]);
  assert.equal(sel.depth, 1);
  // Boundary: input depth 19 -> resulting 20 OK; depth 20 excluded.
  const at19 = katSelectCoins(
    [u(56, 5000, { confirmations: 0, ancestorCount: 19 })],
    { targetSat: 1000, feeSatFor: fee10 });
  assert.equal(at19.ok, true); assert.equal(at19.depth, 20);
  const at20 = katSelectCoins(
    [u(57, 5000, { confirmations: 0, ancestorCount: 20 }), u(58, 5000)],
    { targetSat: 1000, feeSatFor: fee10 });
  assert.equal(at20.ok, true);
  assert.deepEqual(at20.inputs.map((x) => x.txid), [u(58, 1).txid]);
  assert.equal(at20.excludedDescendant.count, 1);
  console.log('ok depth preference + 19/20 boundary'); n++;
}
{
  // Only deep inputs could fund -> DESCENDANT_LIMIT, plain detail.
  const sel = katSelectCoins(
    [u(60, 100000, { confirmations: 0, chainDepth: 25 }), u(61, 100)],
    { targetSat: 5000, feeSatFor: fee10 });
  assert.equal(sel.ok, false);
  assert.equal(sel.code, 'DESCENDANT_LIMIT');
  assert.deepEqual(sel.inputs, []);
  assert.equal(sel.excludedDescendant.count, 1);
  assert.match(sel.detail, /DESCENDANT_LIMIT/);
  assert.match(sel.detail, /wait for a confirmation \/ confirm the split first/);
  // Deep + protected only: protected never counts toward funding,
  // deep alone could fund -> still DESCENDANT_LIMIT.
  const sel2 = katSelectCoins(
    [u(62, 100000, { confirmations: 0, ancestorCount: 30 }),
     u(63, 100000, { inscribed: true })],
    { targetSat: 5000, feeSatFor: fee10 });
  assert.equal(sel2.code, 'DESCENDANT_LIMIT');
  assert.equal(sel2.excludedProtected.count, 1);
  console.log('ok DESCENDANT_LIMIT when only deep inputs could fund'); n++;
}

// --- fee/change shapes preserved: exact-no-change, fold-dust, caps ---
{
  const exact = katSelectCoins([u(70, 1100)], { targetSat: 1000,
    feeSatFor: (i, withChange) => withChange ? 200 : 100 });
  assert.equal(exact.ok, true);
  assert.equal(exact.withChange, false);
  assert.equal(exact.feeSat, 100); assert.equal(exact.change, 0);
  const fold = katSelectCoins([u(71, 1150)], { targetSat: 1000,
    foldDust: true, exactNoChange: false, feeSatFor: () => 100 });
  assert.equal(fold.ok, true); assert.equal(fold.change, 50);
  const noFold = katSelectCoins([u(71, 1150)], { targetSat: 1000,
    feeSatFor: () => 100 });
  assert.equal(noFold.ok, false, 'dust change not accepted by default');
  const many = Array.from({ length: 150 }, (_, i) => u(100 + i, 100));
  const capped = katSelectCoins(many,
    { targetSat: 20000, feeSatFor: () => 0, maxInputs: 500 });
  assert.equal(capped.ok, false, 'input cap clamps at 100');
  assert.equal(capped.eligibleCount, 150);
  const zero = katSelectCoins([u(72, 5000)], { targetSat: 660,
    allowZero: true, initialSat: 10000, initialInputs: 1,
    feeSatFor: () => 200 });
  assert.equal(zero.ok, true);
  assert.deepEqual(zero.inputs, [], 'rune inputs already fund postage+fee');
  assert.equal(zero.depth, null, 'depth comes from existing inputs');
  console.log('ok exact-no-change / fold-dust / input cap / allowZero'); n++;
}

// --- fan-out plan ---
{
  const plan = katPlanFanout(45);
  assert.deepEqual(plan.batches.map((b) => b.length), [20, 20, 5]);
  assert.equal(plan.confirmBetween, true);
  assert.match(plan.note, /confirm each batch/);
  assert.match(plan.note, /20\/20 \(node limit 25\)/);
  const items = Array.from({ length: 21 }, (_, i) => 'x' + i);
  const p2 = katPlanFanout(items, 100);
  assert.deepEqual(p2.batches.map((b) => b.length), [20, 1],
    'batchMax clamped to 20');
  assert.equal(p2.batches[0][0], 'x0');
  assert.deepEqual(katPlanFanout(0).batches, []);
  assert.deepEqual(katPlanFanout(3, 2).batches.map((b) => b.length), [2, 1]);
  console.log('ok fanout batches <=20, confirmBetween'); n++;
}

// --- congestion rate ---
{
  const quiet = { txCount: 0, totalVsize: 0, feeEstimate: { tiers: [
    { id: 'normal', satPerVb: 1 }, { id: 'fast', satPerVb: 2 }] } };
  assert.equal(katCongestionRate(quiet, 1).rate, 1);
  assert.equal(katCongestionRate(quiet, 1).raised, false);
  assert.equal(katCongestionRate(quiet, 5).rate, 5, 'never below base');
  const busy = { txCount: 900, totalVsize: 2500000,
    feeEstimate: { tiers: [{ id: 'economy', satPerVb: 2 },
      { id: 'normal', satPerVb: 3 }, { id: 'fast', satPerVb: 7 }] } };
  const raised = katCongestionRate(busy, 1);
  assert.equal(raised.rate, 7, '>1 block queued -> fast tier floor');
  assert.equal(raised.raised, true);
  assert.match(raised.reason, /Network busy — fee raised 1->7 Katoshi\/vB so it confirms/);
  assert.equal(katCongestionRate(busy, 10).rate, 10,
    'user base above floor kept');
  const mild = { ...busy, totalVsize: 400000 };
  assert.equal(katCongestionRate(mild, 1).rate, 3,
    '<=1 block queued -> normal tier floor');
  // Gateway shape: total + feeEstimate.basis.
  const gw = { total: 12, totalVsize: 3000000, feeEstimate: {
    basis: { txCount: 12, totalVsize: 3000000 },
    tiers: [{ id: 'normal', satPerVb: 4 }, { id: 'fast', satPerVb: 9 }] } };
  assert.equal(katCongestionRate(gw, 2).rate, 9);
  // No live tiers: vsize steps, then txCount steps.
  assert.equal(katCongestionRate({ totalVsize: 4000000 }, 1).rate, 10);
  assert.equal(katCongestionRate({ totalVsize: 1500000 }, 1).rate, 2);
  assert.equal(katCongestionRate({ txCount: 20000 }, 1).rate, 10);
  // Cap 1000; null mempool keeps base.
  const wild = { totalVsize: 9000000, feeEstimate: { tiers: [
    { id: 'fast', satPerVb: 5000 }] } };
  assert.equal(katCongestionRate(wild, 1).rate, 1000);
  assert.equal(katCongestionRate(null, 2).rate, 2);
  assert.equal(katCongestionRate(undefined, 0).rate, 1);
  console.log('ok congestion rises under load, never below base, cap 1000'); n++;
}

// --- markets-ui carries the identical spendable predicate ---
{
  const src = readFileSync(new URL('../src/markets-ui.js', import.meta.url),
    'utf8');
  const sandbox = { console, crypto, AbortSignal, URL,
    fetch: () => Promise.reject(new Error('no net')),
    document: { readyState: 'complete', getElementById: () => null,
      addEventListener: () => {} }, window: {} };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  const M = sandbox.__katMarkets;
  assert.equal(M.spendable(u(80, 5000)), true);
  for (const bad of [u(81, 5000, { domain: 'x.kat' }),
    u(82, 5000, { runeBalances: [{ id: '1:1' }] }),
    u(83, 5000, { inscriptions: ['i'] }),
    u(84, 5000, { locked: true }),
    u(85, 5000, { coinbase: true, confirmations: 100 }),
    u(86, 5000, { confirmations: 0, ancestorCount: 20 })]) {
    assert.equal(M.spendable(bad), false, JSON.stringify(bad));
    assert.equal(katUtxoProtected(bad) ||
      katUtxoDepth(bad) + 1 > 20, true, 'matches coin-select rule');
  }
  console.log('ok markets-ui spendable = coin-select predicate + depth'); n++;
}

// --- portal parity: embedded in built index (drawer + FORGE) ---
{
  const idx = readFileSync(new URL('../website/index.html', import.meta.url),
    'utf8');
  const count = idx.split('function katSelectCoins').length - 1;
  assert.ok(count >= 2, 'katSelectCoins embedded in drawer+FORGE: ' + count);
  for (const s of ['katCongestionRate', 'DESCENDANT_LIMIT',
    'Network busy — fee raised', 'Mempool congestion UNKNOWN',
    'protected UTXOs excluded, depth']) {
    assert.ok(idx.includes(s), 'portal contains: ' + s);
  }
  const docs = readFileSync(new URL('../docs/index.html', import.meta.url),
    'utf8');
  assert.equal(docs, idx, 'docs/index.html byte-identical to website/');
  console.log('ok portal parity: katSelectCoins x' + count +
    ' in website+docs index'); n++;
}
console.log('coin-select: all PASS (' + n + ' groups)');
