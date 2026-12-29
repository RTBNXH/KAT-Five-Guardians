/* Gateway trust labels (2026-12-29): primary gateway cross-checked
   against gateway2/3 RAK witness tips; non-primary reads degraded
   parity. These checks pin that honesty:
   the persistent strip exists once under the header, the live
   sweep reports internal consistency only (same gateway agreeing
   with itself is not proof), hard mismatches surface as MISMATCH,
   and offline reads UNKNOWN. No mainnet claim anywhere in it. */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('trust strip present once, under header, honest wording', () => {
  assert.equal((idx.match(/id="gw-trust"/g) || []).length, 1);
  assert.ok(idx.indexOf('</header>') < idx.indexOf('id="gw-trust"'));
  assert.ok(idx.indexOf('id="gw-trust"') < idx.indexOf('<nav class="tabs"'));
  for (const s of ['MULTI-GATEWAY CROSS-CHECK', 'PRIMARY + RAK WITNESS',
    'DEGRADED PARITY', 'gateway2/3',
    'Verify with your own node', 'Testnet only — mainnet not live',
    'id="gw-trust-cross"', '<script src="gateway-failover.js"></script>'])
    assert.ok(idx.includes(s), s);
  assert.ok(!idx.includes('SINGLE GATEWAY'));
});

t('source lines + buy/broadcast gates wired', () => {
  assert.ok(idx.includes('multi-gateway cross-check (RAK reads degraded parity)'));
  assert.ok(idx.includes('primary gateway cross-checked vs gateway2/3 RAK witness'));
  assert.ok(idx.includes('__katGatewayTrust'));
  assert.ok(idx.includes('independentCrossCheck:!!(fo&&fo.crossChecked)'));
  assert.ok(idx.includes('KatGatewayFailover.assertCanBuyBroadcast(window.__katGatewayFailover)'));
  assert.equal((idx.match(/assertCanBuyBroadcast/g) || []).length, 2);
});

/* Run the generated live-sweep script in a stub DOM with canned
   gateway answers; it polls immediately on load. */
const sweep = idx.match(
  /BEGIN GENERATED LIVE SWEEP JS[^>]*--><script>([\s\S]*?)<\/script><!-- END GENERATED LIVE SWEEP JS/);
assert.ok(sweep, 'live sweep script found');

async function runSweep(routes, failover) {
  const els = new Map();
  const el = (id) => {
    if (!els.has(id)) els.set(id, { id, textContent: '', style: {},
      setAttribute() {}, appendChild() {}, querySelector: () => null });
    return els.get(id);
  };
  const sandbox = {
    console, setInterval: () => 0, AbortSignal,
    document: {
      getElementById: el,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ textContent: '', style: {}, appendChild() {} }),
    },
    fetch: (url) => {
      const path = Object.keys(routes).find((p) => url.includes(p));
      if (!path || routes[path] === null) return Promise.reject(new Error('offline'));
      return Promise.resolve({ status: 200,
        json: () => Promise.resolve(routes[path]) });
    },
  };
  sandbox.window = sandbox;
  if (failover) sandbox.__katGatewayFailover = failover;
  vm.createContext(sandbox);
  vm.runInContext(sweep[1], sandbox);
  await new Promise((r) => setTimeout(r, 30));
  return { trust: sandbox.__katGatewayTrust, cross: el('gw-trust-cross').textContent };
}

const HASH = '62c0a9e2f4082da4630d8958da1923f4643c8f6db30887e921a8ad8790def524';
const good = {
  '/status': { ok: true, chain: 'test', height: 805, bestHash: HASH, peers: 2,
    mempoolTx: 0, inscriptionCount: 99, indexerState: 'synced', indexerHeight: 805,
    markets: { activeListings: 0, trades: 54 }, forgeFeeRecipient: 'tkat1x',
    faucetClaim: true },
  '/api/mempool': { total: 0, totalVsize: 0, totalFeeSat: 0, txs: [], buckets: [] },
  '/blocks': { blocks: [{ height: 805, hash: HASH, time: 100, nTx: 1 },
    { height: 804, hash: 'aa', time: 50, nTx: 1 }] },
  '/runes': { runes: [] },
  '/markets/listings': { listings: [] },
  '/markets/trades': { tradeCount: 54, trades: [] },
};

const a = await runSweep(good);
t('consistent gateway, no failover state yet: PENDING, not cross-checked', () => {
  assert.equal(a.trust.mode, 'single-gateway');
  assert.equal(a.trust.independentCrossCheck, false);
  assert.equal(a.trust.internalConsistency, 'CONSISTENT');
  assert.ok(a.trust.checks.every((c) => c.status === 'MATCH'));
  assert.ok(a.cross.includes('PENDING'));
  assert.ok(a.cross.includes('not proof'));
});

const fo = await runSweep(good, { crossChecked: true, label: '3 gateways agree h805 (witness VERIFIED)' });
t('failover agree: independentCrossCheck true, label surfaced', () => {
  assert.equal(fo.trust.mode, 'multi-gateway');
  assert.equal(fo.trust.independentCrossCheck, true);
  assert.ok(fo.cross.includes('3 gateways agree'));
});

const badHash = { ...good, '/blocks': { blocks: [
  { height: 805, hash: 'ff'.repeat(32), time: 100, nTx: 1 }] } };
const b = await runSweep(badHash);
t('best-hash disagreement at same height: MISMATCH + suspect warning', () => {
  assert.equal(b.trust.internalConsistency, 'MISMATCH');
  assert.ok(b.cross.includes('best hash vs top block MISMATCH'));
  assert.ok(b.cross.includes('suspect'));
  assert.equal(b.trust.independentCrossCheck, false);
});

const ahead = { ...good, '/status': { ...good['/status'], indexerHeight: 900 } };
const c = await runSweep(ahead);
t('indexer ahead of chain: MISMATCH', () => {
  assert.equal(c.trust.internalConsistency, 'MISMATCH');
});

const off = await runSweep({ '/status': null });
t('gateway offline: UNKNOWN, never a consistency claim', () => {
  assert.equal(off.trust.internalConsistency, 'UNKNOWN');
  assert.ok(off.cross.includes('UNKNOWN'));
  assert.ok(off.cross.includes('PENDING'));
});

console.log(`gateway-trust: ${n} checks passed`);
