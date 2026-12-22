/* Unit tests for tools/testnet-gateway.mjs — mock RPC, no node needed.
 * Run: node --test tools/testnet-gateway.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert';
import {
  createGateway, parseOrigins, originAllowed, validateRpcUrl,
  BlockIndexer,
} from './testnet-gateway.mjs';

const ADDR = 'bcrt1qexampleaddress00000000000000000000';
const HASH0 = 'a'.repeat(64);
const HASH1 = 'b'.repeat(64);
const TX0 = 'c'.repeat(64);
const TX1 = 'd'.repeat(64);

function mockRpc() {
  const blocks = {
    [HASH0]: { height: 0, hash: HASH0, time: 1, size: 200, tx: [
      { txid: TX0, vin: [{ coinbase: 'aa' }], vout: [
        { value: 12.375, scriptPubKey: { address: ADDR, type: 'witness_v0_keyhash' } },
      ] },
    ] },
    [HASH1]: { height: 1, hash: HASH1, previousblockhash: HASH0, time: 2, size: 300, tx: [
      { txid: TX1, vin: [{ txid: TX0, vout: 0 }], vout: [
        { value: 5, scriptPubKey: { address: ADDR, type: 'witness_v0_keyhash' } },
        { value: 7.374, scriptPubKey: { type: 'nulldata' } },
      ] },
    ] },
  };
  return async (method, params = []) => {
    if (method === 'getblockchaininfo') return {
      chain: 'regtest', blocks: 1, headers: 1, bestblockhash: HASH1,
      initialblockdownload: false };
    if (method === 'getblockhash') return params[0] === 0 ? HASH0 : HASH1;
    if (method === 'getblock') return blocks[params[0]];
    if (method === 'getmempoolinfo') return { size: 0 };
    if (method === 'getnetworkinfo') return { connections: 0 };
    throw new Error('unexpected ' + method);
  };
}

async function withGateway(fn, cfgExtra = {}) {
  const cfg = {
    port: 0, rpcUrl: 'http://127.0.0.1:18443', cookieFile: null,
    rpcUser: null, rpcPass: null,
    origins: parseOrigins(null, true), rateLimit: 120,
    pollMs: 60000, maxBlocks: 20000, ...cfgExtra,
  };
  const gw = createGateway(cfg, { rpc: mockRpc() });
  const addr = await gw.start();
  try { await fn('http://127.0.0.1:' + addr.port, gw); }
  finally { await gw.stop(); }
}

test('origin policy: exact allowlist, local opt-in, no wildcards', () => {
  const p = parseOrigins(null, false);
  assert.equal(originAllowed('https://rtbnxh.github.io', p), true);
  assert.equal(originAllowed('https://8ie8ieengine.xyz', p), true);
  assert.equal(originAllowed('http://8ie8ieengine.xyz', p), true);
  assert.equal(originAllowed('http://www.8ie8ieengine.xyz', p), true);
  assert.equal(originAllowed('https://www.8ie8ieengine.xyz', p), true);
  assert.equal(originAllowed('http://8ie8ieengine.xyz.evil.example', p), false);
  assert.equal(originAllowed('https://evil.example', p), false);
  assert.equal(originAllowed('https://rtbnxh.github.io.evil.example', p), false);
  assert.equal(originAllowed('http://127.0.0.1:8080', p), false);
  assert.equal(originAllowed('http://127.0.0.1:8080', parseOrigins(null, true)), true);
  assert.throws(() => parseOrigins('https://*.example.com', false));
  assert.throws(() => parseOrigins('https://example.com/path', false));
});

test('rpc url must be loopback http without embedded credentials', () => {
  assert.ok(validateRpcUrl('http://127.0.0.1:18443'));
  assert.throws(() => validateRpcUrl('http://192.168.1.5:18443'));
  assert.throws(() => validateRpcUrl('https://127.0.0.1:18443'));
});

test('indexer: spend removes UTXO, OP_RETURN not indexed', async () => {
  const idx = new BlockIndexer(mockRpc());
  assert.equal(await idx.syncOnce(), 'synced');
  assert.equal(idx.height, 1);
  const view = idx.addressView(ADDR);
  assert.equal(view.balanceSat, 500000000);
  assert.equal(view.utxoCount, 1);
  assert.equal(view.utxos[0].txid, TX1);
});

test('gateway: status/block/tx/address happy paths, regtest labelled', async () => {
  await withGateway(async (base) => {
    const status = await (await fetch(base + '/status', {
      headers: { origin: 'https://rtbnxh.github.io' } })).json();
    assert.equal(status.chain, 'regtest');
    assert.equal(status.height, 1);
    assert.equal(status.readOnly, false); // broadcast on by default (testnet only)
    assert.equal(status.txBroadcast, true);
    const block = await (await fetch(base + '/block/1')).json();
    assert.equal(block.block.hash, HASH1);
    const tx = await (await fetch(base + '/tx/' + TX1)).json();
    assert.equal(tx.tx.vout[0].valueSat, 500000000);
    const addr = await (await fetch(base + '/address/' + ADDR)).json();
    assert.equal(addr.balanceKat, 5);
    const health = await (await fetch(base + '/health')).json();
    assert.equal(health.ok, true);
  });
});

test('gateway: evil origin 403, POST 405, bad params 400, unknown 404', async () => {
  await withGateway(async (base) => {
    const evil = await fetch(base + '/status', {
      headers: { origin: 'https://evil.example' } });
    assert.equal(evil.status, 403);
    assert.equal(evil.headers.get('access-control-allow-origin'), null);
    const post = await fetch(base + '/status', { method: 'POST' });
    assert.equal(post.status, 405);
    assert.equal((await fetch(base + '/tx/nothex')).status, 400);
    assert.equal((await fetch(base + '/nope')).status, 404);
    const good = await fetch(base + '/status', {
      headers: { origin: 'https://8ie8ieengine.xyz' } });
    assert.equal(good.headers.get('access-control-allow-origin'),
      'https://8ie8ieengine.xyz');
  });
});

test('gateway: rate limit 429', async () => {
  await withGateway(async (base) => {
    let last;
    for (let i = 0; i < 4; i++) last = await fetch(base + '/health');
    assert.equal(last.status, 429);
  }, { rateLimit: 3 });
});

/* ---- F-2 regression tests (Phase 6-8, 2026-12-17) ---- */
const HASH2 = 'e'.repeat(64);
const HASH1FORK = 'f'.repeat(64);
const TX2 = '1'.repeat(64);
const TXFORK = '2'.repeat(64);
function coinbaseBlock(height, hash, prev, txid, addr, value) {
  return { height, hash, previousblockhash: prev, time: height + 1, size: 200,
    tx: [{ txid, vin: [{ coinbase: 'aa' }],
      vout: [{ value, scriptPubKey: { address: addr, type: 'witness_v1_taproot' } }] }] };
}
// Mutable mock chain: test rewrites state.tip / state.byHeight to
// simulate shrink and reorg between syncs.
function mutableRpc(state) {
  return async (method, params = []) => {
    if (method === 'getblockchaininfo') return { chain: 'test',
      blocks: state.tip, headers: state.tip,
      bestblockhash: state.byHeight[state.tip].hash,
      initialblockdownload: false };
    if (method === 'getblockhash') {
      const b = state.byHeight[params[0]];
      if (!b) throw new Error('height out of range');
      return b.hash;
    }
    if (method === 'getblock') {
      const b = Object.values(state.byHeight).find((x) => x.hash === params[0])
        || state.extra?.[params[0]];
      if (!b) throw new Error('block not found');
      if (state.delayMs) await new Promise((r) => setTimeout(r, state.delayMs));
      state.getblockCalls = (state.getblockCalls || 0) + 1;
      return b;
    }
    if (method === 'getmempoolinfo') return { size: 0 };
    if (method === 'getnetworkinfo') return { connections: 0 };
    throw new Error('unexpected ' + method);
  };
}
function chainState() {
  const b0 = coinbaseBlock(0, HASH0, undefined, TX0, ADDR, 12.375);
  const b1 = coinbaseBlock(1, HASH1, HASH0, TX1, ADDR, 12.375);
  const b2 = coinbaseBlock(2, HASH2, HASH1, TX2, ADDR, 12.375);
  return { tip: 2, byHeight: { 0: b0, 1: b1, 2: b2 } };
}

test('F-2: chain shrink rolls back orphan UTXOs/txs/blocks', async () => {
  const state = chainState();
  const idx = new BlockIndexer(mutableRpc(state));
  assert.equal(await idx.syncOnce(), 'synced');
  assert.equal(idx.height, 2);
  assert.equal(idx.addressView(ADDR).balanceSat, 3712500000);
  // Shrink tip 2 -> 1 (ancestor hash at probe height still matches:
  // the exact case the old probe missed).
  state.tip = 1;
  assert.equal(await idx.syncOnce(), 'synced');
  assert.equal(idx.height, 1);
  assert.equal(idx.bestHash, HASH1);
  assert.equal(idx.addressView(ADDR).balanceSat, 2475000000);
  assert.equal(idx.addressView(ADDR).utxoCount, 2);
  assert.equal(idx.txs.has(TX2), false);
  assert.equal(idx.blocks.has(HASH2), false);
  assert.equal(idx.hashByHeight.has(2), false);
  // Grow again on the same chain: re-applies cleanly.
  state.tip = 2;
  assert.equal(await idx.syncOnce(), 'synced');
  assert.equal(idx.addressView(ADDR).balanceSat, 3712500000);
});

test('F-2: reorg to a fork at same height rebuilds, orphan coin gone', async () => {
  const state = chainState();
  const idx = new BlockIndexer(mutableRpc(state));
  await idx.syncOnce();
  const fork1 = coinbaseBlock(1, HASH1FORK, HASH0, TXFORK, ADDR, 1);
  state.byHeight = { 0: state.byHeight[0], 1: fork1 };
  state.tip = 1; // shrink + fork together
  assert.equal(await idx.syncOnce(), 'synced');
  assert.equal(idx.height, 1);
  assert.equal(idx.bestHash, HASH1FORK);
  assert.equal(idx.addressView(ADDR).balanceSat, 1237500000 + 100000000);
  assert.equal(idx.txs.has(TX1), false);
  assert.equal(idx.txs.has(TX2), false);
});

test('F-2: applyBlock refuses prevhash discontinuity without mutating', async () => {
  const state = chainState();
  const idx = new BlockIndexer(mutableRpc(state));
  await idx.syncOnce();
  const bad = coinbaseBlock(3, '3'.repeat(64), HASH0, '4'.repeat(64), ADDR, 99);
  assert.throws(() => idx.applyBlock(bad), /PREVHASH_MISMATCH/);
  assert.equal(idx.height, 2);
  assert.equal(idx.addressView(ADDR).balanceSat, 3712500000);
  const skip = coinbaseBlock(5, '5'.repeat(64), HASH2, '6'.repeat(64), ADDR, 99);
  assert.throws(() => idx.applyBlock(skip), /PREVHASH_MISMATCH/);
  assert.equal(idx.height, 2);
});

test('F-2: overlapping syncOnce calls share one in-flight sync', async () => {
  const state = chainState();
  state.delayMs = 40; // long scan: poll would overlap without the guard
  const idx = new BlockIndexer(mutableRpc(state));
  const [a, b, c] = await Promise.all(
    [idx.syncOnce(), idx.syncOnce(), idx.syncOnce()]);
  assert.deepEqual([a, b, c], ['synced', 'synced', 'synced']);
  assert.equal(state.getblockCalls, 3); // blocks 0,1,2 fetched once each
  assert.equal(idx.height, 2);
  assert.equal(idx.addressView(ADDR).utxoCount, 3);
  // Guard releases after completion: a later sync runs again.
  state.delayMs = 0;
  assert.equal(await idx.syncOnce(), 'synced');
});

test('F-5: gateway claim shape accepts tkat1q (44/64) and tkat1p, rejects kat1q', async () => {
  const cfg = {
    port: 0, rpcUrl: 'http://127.0.0.1:18443', cookieFile: null,
    rpcUser: null, rpcPass: null, origins: parseOrigins(null, true),
    rateLimit: 120, pollMs: 60000, maxBlocks: 20000,
    faucetEnabled: true, faucetUrl: 'http://127.0.0.1:18781',
    faucetClaimRate: 50,
  };
  const proxied = [];
  const fetchImpl = async (url, opts) => {
    proxied.push(JSON.parse(opts.body).address);
    return { status: 200, text: async () => JSON.stringify({ ok: true }) };
  };
  const gw = createGateway(cfg, { rpc: mockRpc(), fetchImpl });
  const addr = await gw.start();
  const base = 'http://127.0.0.1:' + addr.port;
  const claim = (address) => fetch(base + '/api/faucet/claim', {
    method: 'POST',
    headers: { origin: 'https://8ie8ieengine.xyz',
      'content-type': 'application/json' },
    body: JSON.stringify({ address }) });
  try {
    const q44 = 'tkat1qqqqsyqcyq5rqwzqfpg9scrgwpugpzysna3hmww';
    const q64 = 'tkat1qqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sc526gu';
    const p64 = 'tkat1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sjr2nsq';
    assert.equal((await claim(q44)).status, 200);
    assert.equal((await claim(q64)).status, 200);
    assert.equal((await claim(p64)).status, 200);
    assert.deepEqual(proxied, [q44, q64, p64]);
    assert.equal((await claim('kat1' + q44.slice(5))).status, 400);
    assert.equal((await claim(q44.slice(0, -1))).status, 400);
    assert.equal(proxied.length, 3); // rejects never reached the faucet
  } finally { await gw.stop(); }
});

/* ---- FORGE broadcast (testnet signing, 2026-12-17) ---- */
function broadcastRpc(chain = 'test', sent = []) {
  const base = mockRpc();
  return async (method, params = []) => {
    if (method === 'getblockchaininfo') return {
      chain, blocks: 1, headers: 1, bestblockhash: HASH1,
      initialblockdownload: false };
    if (method === 'sendrawtransaction') {
      sent.push(params[0]);
      if (params[0].startsWith('dead')) {
        const e = new Error('RPC_FAILED'); e.rpcCode = -26; throw e;
      }
      return TX1;
    }
    if (method === 'getrawtransaction') {
      if (params[0] === TX1) return { txid: TX1, confirmations: 0,
        vin: [{ txid: TX0, vout: 0 }],
        vout: [{ value: 0.00001, scriptPubKey: { address: ADDR, type: 'witness_v1_taproot' } }] };
      throw new Error('not found');
    }
    if (method === 'estimatesmartfee') return { feerate: 0.00001, blocks: 6 };
    return base(method, params);
  };
}
const TXHEX = 'ab'.repeat(100);
async function withBroadcastGateway(fn, cfgExtra = {}, rpc) {
  const cfg = {
    port: 0, rpcUrl: 'http://127.0.0.1:18443', cookieFile: null,
    rpcUser: null, rpcPass: null, origins: parseOrigins(null, true),
    rateLimit: 120, pollMs: 60000, maxBlocks: 20000,
    broadcastEnabled: true, broadcastRate: 5, ...cfgExtra,
  };
  const gw = createGateway(cfg, { rpc: rpc || broadcastRpc() });
  const addr = await gw.start();
  try { await fn('http://127.0.0.1:' + addr.port, gw); }
  finally { await gw.stop(); }
}
const postTx = (base, txHex, origin = 'https://8ie8ieengine.xyz') =>
  fetch(base + '/api/tx/broadcast', { method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ txHex }) });

test('broadcast: exact https portal origin relays signed tx on chain=test', async () => {
  const sent = [];
  await withBroadcastGateway(async (base) => {
    const r = await postTx(base, TXHEX);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'),
      'https://8ie8ieengine.xyz');
    const j = await r.json();
    assert.deepEqual([j.ok, j.txid, j.network, j.chain],
      [true, TX1, 'testnet', 'test']);
    assert.deepEqual(sent, [TXHEX]);
    const pre = await fetch(base + '/api/tx/broadcast', { method: 'OPTIONS',
      headers: { origin: 'https://rtbnxh.github.io' } });
    assert.equal(pre.status, 204);
    const status = await (await fetch(base + '/status')).json();
    assert.equal(status.txBroadcast, true);
    assert.equal(status.readOnly, false);
    assert.equal(status.feeRateSatPerVb, 1);
  }, {}, broadcastRpc('test', sent));
});

test('broadcast: evil/http/no origin refused, nothing relayed', async () => {
  const sent = [];
  await withBroadcastGateway(async (base) => {
    assert.equal((await postTx(base, TXHEX, 'https://evil.example')).status, 403);
    assert.equal((await postTx(base, TXHEX, 'http://8ie8ieengine.xyz')).status, 403);
    const noOrigin = await fetch(base + '/api/tx/broadcast', { method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ txHex: TXHEX }) });
    assert.equal(noOrigin.status, 403);
    assert.deepEqual(sent, []);
  }, {}, broadcastRpc('test', sent));
});

test('broadcast: mainnet/regtest node chain refused before relay', async () => {
  for (const chain of ['main', 'regtest']) {
    const sent = [];
    await withBroadcastGateway(async (base) => {
      const r = await postTx(base, TXHEX);
      assert.equal(r.status, 403, chain);
      assert.equal((await r.json()).error, 'CHAIN_NOT_TESTNET');
      assert.deepEqual(sent, [], chain + ' never relayed');
    }, {}, broadcastRpc(chain, sent));
  }
});

test('broadcast: bad txHex shapes 400, node reject 400 with code only', async () => {
  await withBroadcastGateway(async (base) => {
    for (const bad of ['zz'.repeat(100), 'ab'.repeat(10), 'abc'.repeat(41),
      '', 42, null]) {
      assert.equal((await postTx(base, bad)).status, 400, String(bad).slice(0, 20));
    }
    const extra = await fetch(base + '/api/tx/broadcast', { method: 'POST',
      headers: { origin: 'https://8ie8ieengine.xyz',
        'content-type': 'application/json' },
      body: JSON.stringify({ txHex: TXHEX, address: 'kat1x' }) });
    assert.equal(extra.status, 400);
    const rej = await postTx(base, 'dead' + 'ab'.repeat(98));
    assert.equal(rej.status, 400);
    const j = await rej.json();
    assert.equal(j.error, 'BROADCAST_REJECTED');
    assert.equal(j.rpcCode, -26);
  }, { broadcastRate: 50 });
});

test('broadcast: kill switch and rate limit', async () => {
  await withBroadcastGateway(async (base) => {
    assert.equal((await postTx(base, TXHEX)).status, 405);
    const status = await (await fetch(base + '/status')).json();
    assert.equal(status.txBroadcast, false);
    assert.equal(status.readOnly, true);
  }, { broadcastEnabled: false });
  await withBroadcastGateway(async (base) => {
    assert.equal((await postTx(base, TXHEX)).status, 200);
    assert.equal((await postTx(base, TXHEX)).status, 200);
    assert.equal((await postTx(base, TXHEX)).status, 429);
  }, { broadcastRate: 2 });
});

test('tx polling: mempool tx returns 0 confirmations, unknown 404', async () => {
  await withBroadcastGateway(async (base, gw) => {
    const tx = await (await fetch(base + '/tx/' + TX1)).json();
    assert.equal(tx.tx.confirmations, 1);
    assert.equal(tx.tx.inMempool, false);
    assert.equal((await fetch(base + '/tx/' + '9'.repeat(64))).status, 404);
    // Indexer not synced (just-broadcast window): RPC mempool
    // fallback answers 0 confirmations instead of 502/404.
    gw.indexer.state = 'syncing';
    const mem = await (await fetch(base + '/tx/' + TX1)).json();
    assert.equal(mem.tx.confirmations, 0);
    assert.equal(mem.tx.inMempool, true);
    assert.equal(mem.tx.height, null);
  });
});

/* ---- GET /inscriptions (2026-12-18, first live inscription) ---- */
function fakeInscription(n, height) {
  const txid = n.toString(16).padStart(64, '0');
  return { id: txid + 'i0', number: n - 1, inscriptionNumber: n - 1,
    txid, index: 0, height,
    blockHash: HASH1, contentType: 'image/jpeg', size: 123,
    sha256: 'a'.repeat(64), content: Buffer.from([1, 2, 3]),
    contentOversized: false, owner: ADDR, creator: ADDR,
    location: { txid, vout: 0, offset: 0 },
    burned: false, lostToFee: false };
}
test('inscriptions: empty list is honest 200, not 404', async () => {
  await withGateway(async (base) => {
    const r = await fetch(base + '/inscriptions');
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.ok, true);
    assert.equal(j.indexerHeight, 1);
    assert.equal(j.inscriptionCount, 0);
    assert.deepEqual(j.inscriptions, []);
    assert.equal(j.inscriptionsTruncated, false);
    assert.ok(j.environment); // label present
  });
});
test('inscriptions: latest-first, inscriptionView shape, cap 100 + truncated', async () => {
  await withGateway(async (base, gw) => {
    for (let n = 1; n <= 101; n++) {
      const insc = fakeInscription(n, n); // height = n
      gw.indexer.inscriptions.set(insc.id, insc);
    }
    gw.indexer.height = 101;
    const r = await fetch(base + '/inscriptions', {
      headers: { origin: 'https://8ie8ieengine.xyz' } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'),
      'https://8ie8ieengine.xyz');
    const j = await r.json();
    assert.equal(j.inscriptionCount, 101);
    assert.equal(j.inscriptions.length, 100);
    assert.equal(j.inscriptionsTruncated, true);
    assert.equal(j.inscriptions[0].height, 101); // latest first
    assert.equal(j.inscriptions[99].height, 2);
    assert.equal(j.inscriptions[0].number, 100); // highest number first
    assert.equal(j.inscriptions[0].inscriptionNumber, 100);
    assert.equal(j.inscriptions[99].number, 1);
    assert.equal(j.inscriptions[99].inscriptionNumber, 1);
    const first = j.inscriptions[0];
    assert.equal(first.contentType, 'image/jpeg');
    assert.equal(first.confirmations, 1);
    assert.equal(first.contentUrl, '/content/' + first.id);
    assert.equal(first.previewUrl, '/preview/' + first.id);
    assert.equal(first.recursiveUrl, '/r/inscription/' + first.id);
    assert.equal(first.contentBase64, undefined); // list carries no bytes
  });
});
test('inscriptions: synced gate 502 when indexer not synced', async () => {
  await withGateway(async (base, gw) => {
    gw.indexer.state = 'syncing';
    const r = await fetch(base + '/inscriptions');
    assert.equal(r.status, 502);
    assert.equal((await r.json()).error, 'INDEXER_NOT_SYNCED');
  });
});

import { buildMempoolView } from './testnet-gateway.mjs';
test('mempool view: buckets, projection, honest empty', () => {
  const empty = buildMempoolView({}, { size: 0, bytes: 0 });
  assert.equal(empty.total, 0);
  assert.equal(empty.buckets.length, 0);
  assert.equal(empty.projectedBlocks.length, 3);
  assert.equal(empty.projectedBlocks[0].txCount, 0);
  assert.equal(empty.feeRate, null);
  const raw = {
    ['a'.repeat(64)]: { vsize: 200, fees: { base: 0.00002, ancestor: 0.00002 },
      ancestorsize: 200, ancestorcount: 1, descendantcount: 1, time: 1 },
    ['b'.repeat(64)]: { vsize: 100, fees: { base: 0.000001, ancestor: 0.000001 },
      ancestorsize: 100, ancestorcount: 1, descendantcount: 1, time: 2 },
  };
  const v = buildMempoolView(raw, { size: 2, bytes: 300, maxmempool: 33554432,
    mempoolminfee: 0.00001, minrelaytxfee: 0.00001 });
  assert.equal(v.txs[0].ancestorFeeRate, 10);
  assert.equal(v.projectedBlocks[0].txCount, 2);
  assert.equal(v.projectedBlocks[0].totalFeeSat, 2100);
  assert.ok(v.buckets.some((b) => b.minFeeRate === 10 && b.txCount === 1));
  assert.equal(v.mempoolMinFeeSatPerVb, 1);
  // Live fee tiers: mempool fits one block -> relay floor, not invented.
  assert.deepEqual(v.feeEstimate.tiers.map((t) => t.satPerVb), [1, 1, 1]);
  assert.equal(v.feeEstimate.method, 'projected-block-cutoff');
  // Empty + no relay floor reported -> UNKNOWN null, never invented.
  assert.deepEqual(empty.feeEstimate.tiers.map((t) => t.satPerVb),
    [null, null, null]);
  // Congested: 30 tx x 100k vB at 30..1 sat/vB = 3 full blocks.
  const jam = {};
  for (let i = 0; i < 30; i++) jam[String(i).padStart(64, 'a')] = {
    vsize: 100000, ancestorsize: 100000,
    fees: { base: (30 - i) / 1000, ancestor: (30 - i) / 1000 } };
  const j = buildMempoolView(jam, { size: 30,
    mempoolminfee: 0.00001, minrelaytxfee: 0.00001 });
  // Fast displaces marginal 20 sat/vB tx; Normal 10; Economy fits 3 blocks.
  assert.deepEqual(j.feeEstimate.tiers.map((t) => t.satPerVb),
    [1, 10.1, 20.1]);
});

test('explorer: blocks/txs/search + enriched block/tx detail', async () => {
  await withGateway(async (base) => {
    const blocks = await (await fetch(base + '/blocks?limit=10')).json();
    assert.equal(blocks.blocks.length, 2);
    assert.equal(blocks.blocks[0].height, 1);
    assert.equal(blocks.blocks[0].confirmations, 1);
    assert.equal(blocks.blocks[1].miner, ADDR);
    const txs = await (await fetch(base + '/txs?limit=10')).json();
    assert.equal(txs.txs[0].txid, TX1);
    assert.equal(txs.txs[0].feeSat, 100000); // 12.375 - 5 - 7.374
    const block = await (await fetch(base + '/block/1')).json();
    assert.equal(block.block.totalFeesSat, 100000);
    assert.equal(block.block.txs.length, 1);
    assert.equal(block.block.previousblockhash, HASH0);
    const tx = await (await fetch(base + '/tx/' + TX1)).json();
    assert.equal(tx.tx.feeSat, 100000);
    assert.equal(tx.tx.totalInSat, 1237500000);
    assert.equal(tx.tx.vin[0].address, ADDR);
    assert.equal(tx.tx.vin[0].valueSat, 1237500000);
    assert.equal(tx.tx.confirmations, 1);
    const sH = await (await fetch(base + '/search/1')).json();
    assert.equal(sH.kind, 'block');
    const sTx = await (await fetch(base + '/search/' + TX1)).json();
    assert.equal(sTx.kind, 'tx');
    const sHash = await (await fetch(base + '/search/' + HASH0)).json();
    assert.equal(sHash.kind, 'block');
    assert.equal((await fetch(base + '/search/' + '9'.repeat(64))).status, 404);
    assert.equal((await fetch(base + '/search/hello!')).status, 400);
    const lim = await (await fetch(base + '/blocks?limit=999')).json();
    assert.ok(lim.blocks.length <= 50);
  });
});

/* ---- content-type / preview / rune logo / send data (2026-12-22) ---- */
import { safeContentType } from './testnet-gateway.mjs';
test('safeContentType preserves charset, rejects header injection', () => {
  assert.equal(safeContentType('text/plain;charset=utf-8'),
    'text/plain;charset=utf-8');
  assert.equal(safeContentType('text/html; charset="utf-8"'),
    'text/html; charset="utf-8"');
  assert.equal(safeContentType('image/svg+xml'), 'image/svg+xml');
  assert.equal(safeContentType('text/plain\r\nX-Evil: 1'),
    'application/octet-stream');
  assert.equal(safeContentType('not a type'), 'application/octet-stream');
  assert.equal(safeContentType(null), 'application/octet-stream');
});
test('content/preview serve inscribed type, preview CORS + html iframe',
  async () => {
    await withGateway(async (base, gw) => {
      const txt = { ...fakeInscription(7, 1),
        contentType: 'text/plain;charset=utf-8',
        content: Buffer.from('hello kat'), size: 9 };
      const html = { ...fakeInscription(8, 1),
        contentType: 'text/html;charset=utf-8',
        content: Buffer.from('<b>hi</b>'), size: 9 };
      gw.indexer.inscriptions.set(txt.id, txt);
      gw.indexer.inscriptions.set(html.id, html);
      const c = await fetch(base + '/content/' + txt.id,
        { headers: { origin: 'https://8ie8ieengine.xyz' } });
      assert.equal(c.headers.get('content-type'),
        'text/plain;charset=utf-8');
      assert.equal(c.headers.get('access-control-allow-origin'),
        'https://8ie8ieengine.xyz');
      assert.equal(await c.text(), 'hello kat');
      const p = await fetch(base + '/preview/' + html.id,
        { headers: { origin: 'https://8ie8ieengine.xyz' } });
      // Reveal preview: raw single-file HTML under an opaque-origin
      // sandbox CSP (allow-scripts, never allow-same-origin); the
      // portal iframes it with sandbox="allow-scripts" only.
      assert.equal(p.headers.get('access-control-allow-origin'), '*');
      assert.match(p.headers.get('content-security-policy'),
        /sandbox allow-scripts/);
      assert.ok(!p.headers.get('content-security-policy')
        .includes('allow-same-origin'));
      assert.equal(await p.text(), '<b>hi</b>');
      const r = await (await fetch(base + '/r/inscription/' + txt.id)).json();
      assert.equal(r.inscription.contentType, 'text/plain;charset=utf-8');
      assert.equal(r.inscription.contentUrl, '/content/' + txt.id);
    });
  });
test('rune logo linking: etch-tx, text, file; third party rejected; '
  + 'balances/outpoints send-ready', async () => {
  await withGateway(async (base, gw) => {
    const idx = gw.indexer;
    // Seed rune state directly (indexer unit shape).
    idx.runeIndexer.state.runes['240:1'] = {
      id: '240:1', name: 'KILLAHTOOLSTEST', spacers: 1056, number: 0,
      divisibility: 0, symbol: 'K', premine: '0', mints: '1',
      burned: '0', turbo: false, cenotaph: false,
      terms: { amount: '10', cap: '100', heightStart: null,
        heightEnd: null, offsetStart: null, offsetEnd: null },
      etchingTxid: 'e'.repeat(64), height: 1, timestamp: 1,
      etcher: ADDR, etcherSource: 'first-input' };
    idx.runeIndexer.state.nameToId.KILLAHTOOLSTEST = '240:1';
    idx.runeIndexer.state.outpoints[TX1 + ':0'] =
      { address: ADDR, balances: { '240:1': '10' } };
    idx.runeIndexer.height = 1;
    // No logo on chain yet: honest null.
    let rune = (await (await fetch(base + '/rune/240:1')).json()).rune;
    assert.equal(rune.logo, null);
    assert.equal(rune.logoInscriptionId, null);
    // Third-party declaration must NOT link.
    const declBody = Buffer.from(JSON.stringify(
      { kind: 'rune-logo', rune: 'KILLAH•TOOLS•TEST', logoText: 'EVIL' }));
    const evil = { ...fakeInscription(11, 1), number: 10,
      contentType: 'application/json', content: declBody,
      size: declBody.length, creator: 'tkat1psomeoneelse',
      sha256: 'f'.repeat(64) };
    idx.inscriptions.set(evil.id, evil);
    rune = (await (await fetch(base + '/rune/KILLAHTOOLSTEST')).json()).rune;
    assert.equal(rune.logo, null);
    // Etcher text declaration links.
    const goodBody = Buffer.from(JSON.stringify(
      { kind: 'rune-logo', rune: 'KILLAHTOOLSTEST', logoText: 'KAT!' }));
    const good = { ...fakeInscription(12, 1), number: 11,
      contentType: 'application/json', content: goodBody,
      size: goodBody.length, creator: ADDR, sha256: '1'.repeat(64) };
    idx.inscriptions.set(good.id, good);
    rune = (await (await fetch(base + '/rune/240:1')).json()).rune;
    assert.equal(rune.logo.mode, 'text');
    assert.equal(rune.logo.logoText, 'KAT!');
    assert.equal(rune.logoInscriptionId, good.id);
    assert.equal(rune.logo.contentUrl, '/content/' + good.id);
    // Etcher file declaration pointing at etcher image wins (latest).
    const img = { ...fakeInscription(13, 1), number: 12,
      contentType: 'image/png', creator: ADDR, sha256: '2'.repeat(64) };
    const fileDeclBody = Buffer.from(JSON.stringify(
      { kind: 'rune-logo', rune: '240:1', inscriptionId: img.id }));
    const fileDecl = { ...fakeInscription(14, 1), number: 13,
      contentType: 'application/json', content: fileDeclBody,
      size: fileDeclBody.length, creator: ADDR,
      sha256: '3'.repeat(64) };
    idx.inscriptions.set(img.id, img);
    idx.inscriptions.set(fileDecl.id, fileDecl);
    const runes = (await (await fetch(base + '/runes')).json()).runes;
    assert.equal(runes[0].logo.mode, 'file');
    assert.equal(runes[0].logo.contentType, 'image/png');
    assert.equal(runes[0].logoInscriptionId, img.id);
    // Balances + outpoints carry send data.
    const ar = await (await fetch(
      base + '/address/' + ADDR + '/runes')).json();
    assert.equal(ar.runeBalances[0].amount, '10');
    assert.equal(ar.runeBalances[0].logoInscriptionId, img.id);
    assert.equal(ar.runeBalances[0].etchingTxid, 'e'.repeat(64));
    assert.equal(ar.etchedRunes[0].logoInscriptionId, img.id);
    const op = ar.runeOutpoints[0];
    assert.equal(op.protected, true);
    assert.equal(op.spendableAsPlainKat, false);
    assert.equal(op.valueSat, 500000000); // TX1:0 in mock chain
    assert.equal(op.balances[0].spacedName, 'KILLAH•TOOLS•TEST');
    assert.equal(op.balances[0].logoInscriptionId, img.id);
    const addr = await (await fetch(base + '/address/' + ADDR)).json();
    assert.equal(addr.runeBalances[0].logoInscriptionId, img.id);
    assert.equal(addr.utxos[0].protected, true);
  });
});
