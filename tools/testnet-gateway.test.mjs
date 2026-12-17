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
    assert.equal(status.readOnly, true);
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
