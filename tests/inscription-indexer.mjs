// KAT FORGE inscription indexer tests — run against BOTH gateway
// copies (v32 desktop package + kat-five-guardians tools) so the
// two cannot drift. Run: node tests/inscription-indexer.mjs
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import * as v26 from '../../rtbnxh-chain/kat-desktop-seed/KAT-TESTNET-APP-v32/gateway/testnet-gateway.mjs';
import * as portal from '../tools/testnet-gateway.mjs';

const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const push = (data) => {
  const b = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (b.length === 0) return Buffer.from([0]);
  if (b.length < 76) return Buffer.concat([Buffer.from([b.length]), b]);
  if (b.length <= 255) return Buffer.concat([Buffer.from([0x4c, b.length]), b]);
  const h = Buffer.alloc(3); h[0] = 0x4d; h.writeUInt16LE(b.length, 1);
  return Buffer.concat([h, b]);
};
function envelope(contentType, content, chunk = 520) {
  const parts = [push(Buffer.alloc(32, 7)), Buffer.from([0xac, 0x00, 0x63]),
    push('ord')];
  if (contentType) parts.push(push(Buffer.from([1])), push(contentType));
  parts.push(Buffer.from([0x00]));
  for (let i = 0; i < content.length; i += chunk) {
    parts.push(push(content.subarray(i, i + chunk)));
  }
  parts.push(Buffer.from([0x68]));
  return Buffer.concat(parts).toString('hex');
}
const txid = (c) => c.repeat(64);
const OWNER = 'tkat1p' + 'q'.repeat(58);
const OWNER2 = 'tkat1p' + 'p'.repeat(58);
const COMMIT = 'tkat1p' + 'z'.repeat(58);
const out = (sat, address, type = 'witness_v1_taproot') => ({
  value: sat / 1e8, scriptPubKey: { address, type },
});

async function suite(name, gw) {
  const { BlockIndexer, parseInscriptionEnvelopes, isInscriptionId } = gw;

  // --- parser units ---
  const body = Buffer.from('hello KAT inscription');
  const [env] = parseInscriptionEnvelopes(envelope('text/plain', body, 5));
  assert.equal(env.contentType, 'text/plain');
  assert.deepEqual(env.content, body, 'chunked body reassembled');
  const big = Buffer.alloc(62248, 65);
  const [envBig] = parseInscriptionEnvelopes(envelope('text/html', big));
  assert.equal(envBig.content.length, 62248);
  assert.equal(sha256(envBig.content), sha256(big));
  assert.deepEqual(parseInscriptionEnvelopes('zz'), []);
  assert.deepEqual(parseInscriptionEnvelopes('0063036f7264'), [],
    'truncated envelope skipped, not half-indexed');
  assert.deepEqual(parseInscriptionEnvelopes(
    Buffer.concat([Buffer.from([0, 0x63]), push('xyz'),
      Buffer.from([0, 0x68])]).toString('hex')), [], 'non-ord marker ignored');
  assert.equal(isInscriptionId(txid('a') + 'i0'), true);
  assert.equal(isInscriptionId(txid('a')), false);
  assert.equal(isInscriptionId('i0'), false);
  console.log(`ok ${name} parser`);

  // --- indexer: commit -> reveal -> transfer -> burn ---
  const idx = new BlockIndexer(async () => { throw new Error('no rpc'); });
  const H = (h) => txid(String(h % 10));
  const coinbase = (h) => ({
    txid: txid('c'), vin: [{ coinbase: '00' }],
    vout: [out(1237500000, OWNER)],
  });
  idx.applyBlock({ height: 0, hash: H(0), previousblockhash: null, time: 1,
    tx: [coinbase(0)] });
  const commitTx = { txid: txid('a'), vin: [{ txid: txid('c'), vout: 0 }],
    vout: [out(20000, COMMIT), out(1237480000, OWNER)] };
  idx.applyBlock({ height: 1, hash: H(1), previousblockhash: H(0), time: 2,
    tx: [commitTx] });
  const revealTx = { txid: txid('b'),
    vin: [{ txid: txid('a'), vout: 0,
      txinwitness: ['aa'.repeat(64), envelope('text/plain', body),
        'c0' + '11'.repeat(32)] }],
    vout: [out(330, OWNER), out(19000, OWNER)] };
  idx.applyBlock({ height: 2, hash: H(2), previousblockhash: H(1), time: 3,
    tx: [revealTx] });
  const id = txid('b') + 'i0';
  const insc = idx.inscriptions.get(id);
  assert.ok(insc, 'inscription indexed');
  assert.equal(insc.contentType, 'text/plain');
  assert.equal(insc.size, body.length);
  assert.equal(insc.sha256, sha256(body));
  assert.deepEqual(insc.content, body);
  assert.equal(insc.owner, OWNER);
  assert.deepEqual(insc.location, { txid: txid('b'), vout: 0, offset: 0 });
  assert.equal(idx.addressInscriptions(OWNER).inscriptionCount, 1);
  assert.equal(idx.addressView(OWNER).inscriptionCount, 1);
  assert.equal(idx.inscriptionView(insc, { withContent: true }).contentBase64,
    body.toString('base64'));
  console.log(`ok ${name} reveal indexed, owner=postage address`);

  // Transfer: postage UTXO is second input (offset accounting):
  // first input 19000 sat change, inscription sat lands in vout1.
  const transferTx = { txid: txid('d'),
    vin: [{ txid: txid('b'), vout: 1 }, { txid: txid('b'), vout: 0 }],
    vout: [out(19000, OWNER), out(330, OWNER2)] };
  idx.applyBlock({ height: 3, hash: H(3), previousblockhash: H(2), time: 4,
    tx: [transferTx] });
  assert.equal(insc.owner, OWNER2, 'owner follows inscribed sat');
  assert.deepEqual(insc.location, { txid: txid('d'), vout: 1, offset: 0 });
  assert.equal(idx.addressInscriptions(OWNER).inscriptionCount, 0);
  assert.equal(idx.addressInscriptions(OWNER2).inscriptionCount, 1);

  // Burn: spend to OP_RETURN (no address) -> owner null, burned.
  const burnTx = { txid: txid('e'), vin: [{ txid: txid('d'), vout: 1 }],
    vout: [{ value: 0, scriptPubKey: { type: 'nulldata' } },
      out(300, OWNER)] };
  // sat offset 0 lands in the 0-value OP_RETURN? No: 0-value output
  // contains no sats, so it lands in vout1. Use value-bearing
  // no-address output to exercise burn.
  burnTx.vout = [{ value: 330 / 1e8, scriptPubKey: { type: 'nulldata' } }];
  idx.applyBlock({ height: 4, hash: H(4), previousblockhash: H(3), time: 5,
    tx: [burnTx] });
  assert.equal(insc.owner, null);
  assert.equal(insc.burned, true);
  console.log(`ok ${name} transfer + burn sat tracking`);

  // P2WSH prevout envelope bytes are NOT an inscription.
  const idx2 = new BlockIndexer(async () => { throw new Error('no rpc'); });
  idx2.applyBlock({ height: 0, hash: H(0), previousblockhash: null, time: 1,
    tx: [{ txid: txid('c'), vin: [{ coinbase: '00' }],
      vout: [out(100000, OWNER, 'witness_v0_scripthash')] }] });
  idx2.applyBlock({ height: 1, hash: H(1), previousblockhash: H(0), time: 2,
    tx: [{ txid: txid('f'),
      vin: [{ txid: txid('c'), vout: 0,
        txinwitness: ['aa', envelope('text/plain', body), 'bb'] }],
      vout: [out(99000, OWNER)] }] });
  assert.equal(idx2.inscriptions.size, 0, 'P2WSH envelope ignored');
  console.log(`ok ${name} non-taproot prevout ignored`);

  // --- HTTP routes over the real gateway, real indexer ---
  idx.state = 'synced'; idx.chain = 'test';
  const rpc = async (method, params = []) => {
    if (method === 'getblockchaininfo') {
      return { chain: 'test', blocks: idx.height, headers: idx.height,
        bestblockhash: idx.bestHash, initialblockdownload: false };
    }
    if (method === 'getblockhash') return idx.hashByHeight.get(params[0]);
    if (method === 'getmempoolinfo') return { size: 0, bytes: 0 };
    if (method === 'getnetworkinfo') return { connections: 0 };
    throw new Error('unexpected rpc ' + method);
  };
  const cfg = {
    port: 0, rpcUrl: 'http://127.0.0.1:19332', cookieFile: null,
    rpcUser: null, rpcPass: null,
    origins: gw.parseOrigins(undefined, false), rateLimit: 1000,
    trustCfIp: false, publicTunnel: false,
    faucetUrl: 'http://127.0.0.1:18781', faucetEnabled: false,
    faucetClaimRate: 5, pollMs: 60000, maxBlocks: 20000,
    broadcastRate: 10, broadcastMaxBytes: 200000, broadcastEnabled: false,
  };
  idx.rpc = rpc; // gateway start() re-syncs through the indexer
  const server = gw.createGateway(cfg, { rpc, indexer: idx });
  const addr = await server.start();
  const base = `http://127.0.0.1:${addr.port}`;
  const get = async (path, origin) => {
    const r = await fetch(base + path,
      { headers: origin ? { origin } : {} });
    return r;
  };
  try {
    let r = await get(`/inscription/${id}`, 'https://8ie8ieengine.xyz');
    assert.equal(r.status, 200);
    let j = await r.json();
    assert.equal(j.inscription.id, id);
    assert.equal(j.inscription.sha256, sha256(body));
    assert.equal(Buffer.from(j.inscription.contentBase64, 'base64')
      .equals(body), true, 'exact bytes via JSON');
    r = await get(`/inscription/${id}/content`, 'https://8ie8ieengine.xyz');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'text/plain');
    assert.equal(r.headers.get('content-security-policy'), 'sandbox');
    assert.equal(r.headers.get('x-kat-content-sha256'), sha256(body));
    assert.equal(Buffer.from(await r.arrayBuffer()).equals(body), true,
      'exact bytes via /content');
    r = await get(`/address/${OWNER2}/inscriptions`);
    assert.equal(r.status, 200);
    j = await r.json();
    assert.equal(j.inscriptionCount, 0, 'burned: no longer owned');
    r = await get(`/address/${OWNER}`);
    j = await r.json();
    assert.equal(j.inscriptionCount, 0);
    r = await get(`/inscription/${txid('9')}i0`);
    assert.equal(r.status, 404);
    r = await get('/inscription/not-an-id');
    assert.equal(r.status, 400);
    r = await get(`/inscription/${id}`, 'https://evil.example');
    assert.equal(r.status, 403, 'unlisted origin refused');
    console.log(`ok ${name} HTTP /inscription + /address/:a/inscriptions`);
  } finally {
    await server.stop();
  }
}

await suite('v26', v26);
await suite('portal-tools', portal);

// --- inscription numbers (portal-tools copy; desktop v32 copy
// gets this on its next package sync — shared suite above must
// stay green on both, so numbering asserts live here only) ---
{
  const idx = new portal.BlockIndexer(
    async () => { throw new Error('no rpc'); });
  const wit = (text) => ['aa'.repeat(64),
    envelope('text/plain', Buffer.from(text)), 'c0' + '11'.repeat(32)];
  const genesis = { height: 0, hash: txid('0'), previousblockhash: null,
    time: 1, tx: [{ txid: txid('c'), vin: [{ coinbase: '00' }],
      vout: [out(20000, COMMIT), out(20000, COMMIT),
        out(20000, COMMIT), out(20000, COMMIT)] }] };
  // Block 1: tx b carries two envelopes (vin order), then tx d.
  const block1 = { height: 1, hash: txid('1'),
    previousblockhash: txid('0'), time: 2, tx: [
      { txid: txid('b'),
        vin: [{ txid: txid('c'), vout: 0, txinwitness: wit('one') },
          { txid: txid('c'), vout: 1, txinwitness: wit('two') }],
        vout: [out(20000, OWNER), out(20000, OWNER)] },
      { txid: txid('d'),
        vin: [{ txid: txid('c'), vout: 2, txinwitness: wit('three') }],
        vout: [out(330, OWNER), out(19000, OWNER)] },
    ] };
  const block2 = { height: 2, hash: txid('2'),
    previousblockhash: txid('1'), time: 3, tx: [
      { txid: txid('e'),
        vin: [{ txid: txid('c'), vout: 3, txinwitness: wit('four') }],
        vout: [out(330, OWNER)] },
    ] };
  idx.applyBlock(genesis); idx.applyBlock(block1); idx.applyBlock(block2);
  // Sequential from 0: height, then tx order, then envelope index.
  const expect = [[txid('b') + 'i0', 0], [txid('b') + 'i1', 1],
    [txid('d') + 'i0', 2], [txid('e') + 'i0', 3]];
  for (const [id, n] of expect) {
    const rec = idx.inscriptions.get(id);
    assert.equal(rec.number, n, id + ' number');
    assert.equal(rec.inscriptionNumber, n, id + ' inscriptionNumber');
    const view = idx.inscriptionView(rec);
    assert.equal(view.id, id);
    assert.equal(view.number, n);
    assert.equal(view.inscriptionNumber, n);
  }
  assert.equal(idx.nextInscriptionNumber, 4);
  assert.deepEqual(idx.allInscriptions().inscriptions
    .map((i) => i.number), [3, 2, 1, 0], '/inscriptions latest first');
  assert.deepEqual(idx.addressInscriptions(OWNER).inscriptions
    .map((i) => i.inscriptionNumber), [0, 1, 2, 3],
  'address inscriptions oldest first');
  assert.deepEqual(idx.addressView(OWNER).inscriptions
    .map((i) => i.number), [0, 1, 2, 3], '/address inscriptions');
  const actB = idx.addressView(OWNER).activity
    .find((e) => e.txid === txid('b'));
  assert.equal(actB.type, 'inscribe');
  assert.equal(actB.inscriptionNumber, 0);
  assert.deepEqual(actB.inscriptionNumbers, [0, 1]);
  assert.deepEqual(actB.inscriptionIds, [txid('b') + 'i0', txid('b') + 'i1']);
  const actE = idx.addressView(OWNER).activity
    .find((e) => e.txid === txid('e'));
  assert.equal(actE.inscriptionNumber, 3);
  assert.deepEqual(actE.inscriptionNumbers, [3]);

  // Reset (the reorg/shrink rebuild path) renumbers from 0.
  idx.reset();
  assert.equal(idx.nextInscriptionNumber, 0);
  assert.equal(idx.inscriptions.size, 0);
  idx.applyBlock(genesis); idx.applyBlock(block1);
  assert.deepEqual(idx.allInscriptions().inscriptions
    .map((i) => [i.id, i.number]),
  [[txid('d') + 'i0', 2], [txid('b') + 'i1', 1], [txid('b') + 'i0', 0]],
  'rebuild renumbers from genesis, no orphan counter');
  assert.equal(idx.nextInscriptionNumber, 3);

  // HTTP shape: /inscriptions, /inscription/<id>, /address(+/inscriptions)
  idx.state = 'synced'; idx.chain = 'test';
  const rpc = async (method, params = []) => {
    if (method === 'getblockchaininfo') {
      return { chain: 'test', blocks: idx.height, headers: idx.height,
        bestblockhash: idx.bestHash, initialblockdownload: false };
    }
    if (method === 'getblockhash') return idx.hashByHeight.get(params[0]);
    if (method === 'getmempoolinfo') return { size: 0, bytes: 0 };
    if (method === 'getnetworkinfo') return { connections: 0 };
    throw new Error('unexpected rpc ' + method);
  };
  idx.rpc = rpc;
  const cfg = {
    port: 0, rpcUrl: 'http://127.0.0.1:19332', cookieFile: null,
    rpcUser: null, rpcPass: null,
    origins: portal.parseOrigins(undefined, false), rateLimit: 1000,
    trustCfIp: false, publicTunnel: false,
    faucetUrl: 'http://127.0.0.1:18781', faucetEnabled: false,
    faucetClaimRate: 5, pollMs: 60000, maxBlocks: 20000,
    broadcastRate: 10, broadcastMaxBytes: 200000, broadcastEnabled: false,
  };
  const server = portal.createGateway(cfg, { rpc, indexer: idx });
  const addr = await server.start();
  const base = `http://127.0.0.1:${addr.port}`;
  try {
    let j = await (await fetch(base + '/inscriptions')).json();
    assert.deepEqual(j.inscriptions.map((i) => i.number), [2, 1, 0]);
    assert.deepEqual(j.inscriptions.map((i) => i.inscriptionNumber),
      [2, 1, 0]);
    j = await (await fetch(base + '/inscription/' + txid('b') + 'i1')).json();
    assert.equal(j.inscription.id, txid('b') + 'i1');
    assert.equal(j.inscription.number, 1);
    assert.equal(j.inscription.inscriptionNumber, 1);
    j = await (await fetch(base + '/address/' + OWNER)).json();
    assert.deepEqual(j.inscriptions.map((i) => i.number), [0, 1, 2]);
    assert.equal(j.activity.find((e) => e.txid === txid('b'))
      .inscriptionNumber, 0);
    j = await (await fetch(
      base + '/address/' + OWNER + '/inscriptions')).json();
    assert.deepEqual(j.inscriptions.map((i) => i.inscriptionNumber),
      [0, 1, 2]);
  } finally { await server.stop(); }
  console.log('ok portal-tools inscription numbers + reset + HTTP shape');
}
console.log('PASS inscription indexer (both gateway copies)');
