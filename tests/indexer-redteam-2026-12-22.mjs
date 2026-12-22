// Redteam 2026-12-22 indexer regressions: pointer tag (2),
// push-zero body tag, fail-closed unbound/unclassified
// protection, incremental rollback, reorg-during-scan, fuzz.
// Portal/tools gateway copy only (desktop package copy syncs on
// its next package build). Run:
//   node tests/indexer-redteam-2026-12-22.mjs
import assert from 'node:assert';
import {
  BlockIndexer, parseInscriptionEnvelopes,
  parseInscriptionEnvelopesDetailed,
} from '../tools/testnet-gateway.mjs';
import { encodeRunestoneHex } from '../src/runestone.js';

const push = (data) => {
  const b = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (b.length === 0) return Buffer.from([0]);
  if (b.length < 76) return Buffer.concat([Buffer.from([b.length]), b]);
  if (b.length <= 255) {
    return Buffer.concat([Buffer.from([0x4c, b.length]), b]);
  }
  const h = Buffer.alloc(3); h[0] = 0x4d; h.writeUInt16LE(b.length, 1);
  return Buffer.concat([h, b]);
};
const pushData1 = (data) => {
  const b = Buffer.isBuffer(data) ? data : Buffer.from(data);
  return Buffer.concat([Buffer.from([0x4c, b.length]), b]);
};
// fields: [[tagTokenBuffer, valueBuffer], ...]; bodyTag token raw.
function envelope({ fields = [], body = Buffer.from('BODY'),
    bodyTag = Buffer.from([0]), contentType = 'text/plain' } = {}) {
  const parts = [Buffer.from([0, 0x63]), push('ord')];
  if (contentType) parts.push(push(Buffer.from([1])), push(contentType));
  for (const [tag, value] of fields) parts.push(tag, push(value));
  parts.push(bodyTag);
  if (body.length) parts.push(push(body));
  parts.push(Buffer.from([0x68]));
  return Buffer.concat(parts).toString('hex');
}
const tagPush = (n) => push(Buffer.from([n]));
const tagOp = (n) => Buffer.from([0x50 + n]); // OP_1..OP_16
const le = (n, bytes = 8) => {
  const b = Buffer.alloc(bytes); let v = BigInt(n);
  for (let i = 0; i < bytes; i++) { b[i] = Number(v & 0xffn); v >>= 8n; }
  // trim trailing zero bytes like a minimal encoder would
  let end = bytes; while (end > 1 && b[end - 1] === 0) end--;
  return b.subarray(0, end);
};
const txid = (c) => c.repeat(64);
const A = 'tkat1p' + 'q'.repeat(58);
const B = 'tkat1p' + 'p'.repeat(58);
const C = 'tkat1p' + 'z'.repeat(58);
const out = (sat, address, type = 'witness_v1_taproot') => ({
  value: sat / 1e8, scriptPubKey: { address, type },
});
const wit = (scriptHex) => ['aa'.repeat(64), scriptHex,
  'c0' + '11'.repeat(32)];
const H = (h) => String(h % 10).repeat(64);

// Chain: genesis coinbase 3 taproot UTXOs to C; reveal spends one.
function revealIndexer(scriptHex, vouts, commitSat = 20000) {
  const idx = new BlockIndexer(async () => { throw new Error('no rpc'); });
  idx.applyBlock({ height: 0, hash: H(0), previousblockhash: null,
    time: 1, tx: [{ txid: txid('c'), vin: [{ coinbase: '00' }],
      vout: [out(commitSat, C), out(commitSat, C), out(commitSat, C)] }] });
  idx.applyBlock({ height: 1, hash: H(1), previousblockhash: H(0),
    time: 2, tx: [{ txid: txid('b'),
      vin: [{ txid: txid('c'), vout: 0, txinwitness: wit(scriptHex) }],
      vout: vouts }] });
  return idx;
}
const protectedKeys = (idx, addr) => idx.addressView(addr).utxos
  .filter((u) => u.protected).map((u) => u.txid + ':' + u.vout);

// --- 1. push-zero body tag: every encoding keeps full body ---
for (const [name, bodyTag] of [
  ['OP_0', Buffer.from([0])],
  ['push([0x00])', push(Buffer.from([0]))],
  ['PUSHDATA1([0x00])', pushData1(Buffer.from([0]))],
]) {
  const hex = envelope({ body: Buffer.from('HELLO'), bodyTag });
  // two body chunks: rebuild manually to prove chunk 1 survives
  const two = Buffer.concat([Buffer.from([0, 0x63]), push('ord'),
    tagPush(1), push('text/plain'), bodyTag, push('HELLO'),
    push('WORLD'), Buffer.from([0x68])]).toString('hex');
  assert.equal(parseInscriptionEnvelopes(two)[0].content.toString(),
    'HELLOWORLD', name + ' body tag must not eat first chunk');
  assert.equal(parseInscriptionEnvelopes(hex)[0].content.toString(),
    'HELLO', name);
}
console.log('ok push-zero body tag (OP_0 / push0 / pushdata1)');

// --- 2. pointer tag placement (ord output-space offset) ---
{
  // vout0 330 A, vout1 19000 B; pointer 330 -> first sat of vout1.
  for (const [name, tag] of [['push tag', tagPush(2)],
      ['OP_2 tag', tagOp(2)], ['pushdata1 tag', pushData1(Buffer.from([2]))]]) {
    const idx = revealIndexer(
      envelope({ fields: [[tag, le(330)]] }),
      [out(330, A), out(19000, B)]);
    const insc = idx.inscriptions.get(txid('b') + 'i0');
    assert.equal(insc.owner, B, name + ' pointer owner');
    assert.deepEqual(insc.location,
      { txid: txid('b'), vout: 1, offset: 0 }, name);
    assert.equal(insc.pointer, '330');
    assert.equal(insc.pointerApplied, true);
    assert.deepEqual(protectedKeys(idx, B), [txid('b') + ':1'],
      name + ' pointer UTXO protected');
    assert.deepEqual(protectedKeys(idx, A), [],
      name + ' default UTXO not protected');
  }
  // pointer inside vout0 at offset 100
  let idx = revealIndexer(envelope({ fields: [[tagPush(2), le(100)]] }),
    [out(330, A), out(19000, B)]);
  assert.deepEqual(idx.inscriptions.get(txid('b') + 'i0').location,
    { txid: txid('b'), vout: 0, offset: 100 });
  // pointer 0 explicitly = first output sat
  idx = revealIndexer(envelope({ fields: [[tagPush(2), Buffer.alloc(0)]] }),
    [out(330, A), out(19000, B)]);
  assert.equal(idx.inscriptions.get(txid('b') + 'i0').owner, A);
  assert.equal(idx.inscriptions.get(txid('b') + 'i0').pointerApplied, true);
  // pointer at/past total output (19330): ord ignores it
  for (const p of [19330, 999999]) {
    idx = revealIndexer(envelope({ fields: [[tagPush(2), le(p)]] }),
      [out(330, A), out(19000, B)]);
    const insc = idx.inscriptions.get(txid('b') + 'i0');
    assert.equal(insc.owner, A, 'pointer >= total ignored, default');
    assert.equal(insc.pointerIgnored, true);
    assert.equal(insc.pointerApplied, false);
  }
  // pointer into a no-address output burns (sat accounting)
  idx = revealIndexer(envelope({ fields: [[tagPush(2), le(400)]] }),
    [out(330, A), { value: 1000 / 1e8, scriptPubKey: { type: 'nulldata' } },
     out(18000, B)]);
  const burned = idx.inscriptions.get(txid('b') + 'i0');
  assert.equal(burned.owner, null); assert.equal(burned.burned, true);
  console.log('ok pointer placement / ignored / burn');
}

// --- 3. fail-closed: unbound + unclassified stay protected ---
{
  // duplicate pointer -> unbound, candidate (first pointer) protected
  let idx = revealIndexer(envelope({ fields: [
    [tagPush(2), le(330)], [tagPush(2), le(0)]] }),
    [out(330, A), out(19000, B)]);
  let insc = idx.inscriptions.get(txid('b') + 'i0');
  assert.equal(insc.unbound, true);
  assert.match(insc.unboundReason, /DUPLICATE_TAG_2/);
  assert.equal(insc.owner, null); assert.equal(insc.location, null);
  assert.deepEqual(protectedKeys(idx, B), [txid('b') + ':1']);
  assert.equal(idx.addressView(B).utxos[0].spendable, false);
  assert.equal(idx.inscriptionView(insc).unbound, true);

  // unrecognized even tag -> unbound; odd unknown tag -> bound
  idx = revealIndexer(envelope({ fields: [[tagPush(4), Buffer.from('x')]] }),
    [out(330, A), out(19000, B)]);
  insc = idx.inscriptions.get(txid('b') + 'i0');
  assert.equal(insc.unbound, true);
  assert.match(insc.unboundReason, /UNRECOGNIZED_EVEN_TAG_4/);
  assert.deepEqual(protectedKeys(idx, A), [txid('b') + ':0']);
  idx = revealIndexer(envelope({ fields: [[tagPush(17), Buffer.from('x')]] }),
    [out(330, A), out(19000, B)]);
  insc = idx.inscriptions.get(txid('b') + 'i0');
  assert.equal(insc.unbound, false); assert.equal(insc.owner, A);

  // over-long pointer -> unbound, default candidate protected
  idx = revealIndexer(envelope({ fields: [
    [tagPush(2), Buffer.alloc(9, 1)]] }),
    [out(330, A), out(19000, B)]);
  insc = idx.inscriptions.get(txid('b') + 'i0');
  assert.equal(insc.unboundReason, 'POINTER_TOO_LONG');
  assert.deepEqual(protectedKeys(idx, A), [txid('b') + ':0']);

  // zero-value reveal input -> unbound
  idx = revealIndexer(envelope({}), [out(330, A)], 0);
  insc = idx.inscriptions.get(txid('b') + 'i0');
  assert.equal(insc.unboundReason, 'ZERO_VALUE_INPUT');
  assert.equal(insc.owner, null);

  // malformed envelope-like (unterminated): not an inscription,
  // but candidate UTXO protected + listed, follows spends
  const truncated = Buffer.concat([Buffer.from([0, 0x63]), push('ord'),
    tagPush(1), push('text/plain'), Buffer.from([0]),
    push('PARTIAL')]).toString('hex'); // no OP_ENDIF
  const det = parseInscriptionEnvelopesDetailed(truncated);
  assert.equal(det.envelopes.length, 0);
  assert.equal(det.malformed[0].reason, 'UNTERMINATED_ENVELOPE');
  idx = revealIndexer(truncated, [out(330, A), out(19000, B)]);
  assert.equal(idx.inscriptions.size, 0);
  assert.equal(idx.unclassifiedEnvelopes.size, 1);
  assert.deepEqual(protectedKeys(idx, A), [txid('b') + ':0']);
  assert.equal(idx.addressView(A).unclassifiedEnvelopeCount, 1);
  // spend candidate UTXO as 2nd input: protection follows the sat
  idx.applyBlock({ height: 2, hash: H(2), previousblockhash: H(1),
    time: 3, tx: [{ txid: txid('d'),
      vin: [{ txid: txid('b'), vout: 1 }, { txid: txid('b'), vout: 0 }],
      vout: [out(19000, B), out(330, C)] }] });
  assert.deepEqual(protectedKeys(idx, C), [txid('d') + ':1'],
    'unclassified candidate follows spend');
  assert.equal(idx.addressView(C).unclassifiedEnvelopeCount, 1);

  // bad tag (2-byte push) + non-push in body: malformed, protected
  for (const script of [
    Buffer.concat([Buffer.from([0, 0x63]), push('ord'),
      push(Buffer.from([2, 0])), push(le(330)), Buffer.from([0]),
      push('X'), Buffer.from([0x68])]).toString('hex'),
    Buffer.concat([Buffer.from([0, 0x63]), push('ord'),
      Buffer.from([0]), push('X'), Buffer.from([0xac, 0x68])]).toString('hex'),
  ]) {
    const d = parseInscriptionEnvelopesDetailed(script);
    assert.equal(d.envelopes.length, 0);
    assert.equal(d.malformed.length, 1);
    const ix = revealIndexer(script, [out(330, A), out(19000, B)]);
    assert.deepEqual(protectedKeys(ix, A), [txid('b') + ':0']);
  }

  // unknown prevout with envelope witness: fail closed, not dropped
  idx = new BlockIndexer(async () => { throw new Error('no rpc'); });
  idx.applyBlock({ height: 0, hash: H(0), previousblockhash: null,
    time: 1, tx: [{ txid: txid('c'), vin: [{ coinbase: '00' }],
      vout: [out(20000, C)] }] });
  idx.applyBlock({ height: 1, hash: H(1), previousblockhash: H(0),
    time: 2, tx: [{ txid: txid('b'),
      vin: [{ txid: txid('9'), vout: 0,
        txinwitness: wit(envelope({})) }],
      vout: [out(330, A), out(19000, B)] }] });
  assert.equal(idx.inscriptions.size, 0);
  assert.equal([...idx.unclassifiedEnvelopes.values()][0].reason,
    'UNKNOWN_PREVOUT');
  assert.deepEqual(protectedKeys(idx, A), [txid('b') + ':0']);
  console.log('ok fail-closed unbound/unclassified protection');
}

// --- 4. incremental rollback == fresh indexer at fork height ---
function snapshot(idx) {
  return JSON.stringify({
    height: idx.height, bestHash: idx.bestHash,
    next: idx.nextInscriptionNumber,
    utxos: [...idx.utxos.entries()].sort(),
    txs: [...idx.txs.keys()].sort(),
    blocks: [...idx.blocks.keys()].sort(),
    hashes: [...idx.hashByHeight.entries()].sort(),
    insc: [...idx.inscriptions.values()].map((i) => [i.id, i.number,
      i.owner, i.location, i.candidateLocation, i.burned,
      i.lostToFee, i.unbound]).sort(),
    unclass: [...idx.unclassifiedEnvelopes.values()]
      .map((r) => [r.id, r.reason, r.candidateLocation]).sort(),
    runeCount: idx.runeIndexer.runeCount,
    runeHeight: idx.runeIndexer.height,
    balances: [A, B, C].map((a) => idx.addressView(a).balanceSat),
    protected: [A, B, C].map((a) => protectedKeys(idx, a).sort()),
  });
}
function buildChain() {
  // h0 coinbase, h1 reveal(pointer->B) + rune etch, h2 transfer,
  // h3 malformed envelope reveal, h4 plain spend
  const etchHex = encodeRunestoneHex({
    etching: { rune: 'ROLLBACKTEST', premine: 1000n }, pointer: 1 });
  const blocks = [
    { height: 0, hash: H(0), previousblockhash: null, time: 1, tx: [
      { txid: txid('c'), vin: [{ coinbase: '00' }],
        vout: [out(50000, C), out(50000, C), out(50000, C)] }] },
    { height: 1, hash: H(1), previousblockhash: H(0), time: 2, tx: [
      { txid: txid('b'),
        vin: [{ txid: txid('c'), vout: 0,
          txinwitness: wit(envelope({
            fields: [[tagPush(2), le(330)]] })) }],
        vout: [out(330, A), out(49000, B)] },
      { txid: txid('e'), vin: [{ txid: txid('c'), vout: 1 }],
        vout: [{ value: 0, scriptPubKey: { type: 'nulldata',
            hex: etchHex } },
          out(330, A), out(49000, A)] },
    ] },
    { height: 2, hash: H(2), previousblockhash: H(1), time: 3, tx: [
      { txid: txid('d'), vin: [{ txid: txid('b'), vout: 1 }],
        vout: [out(48000, C), out(900, B)] }] },
    { height: 3, hash: H(3), previousblockhash: H(2), time: 4, tx: [
      { txid: txid('f'),
        vin: [{ txid: txid('c'), vout: 2,
          txinwitness: wit(Buffer.concat([Buffer.from([0, 0x63]),
            push('ord'), Buffer.from([0]), push('NOENDIF')])
            .toString('hex')) }],
        vout: [out(330, A), out(49000, A)] }] },
    { height: 4, hash: H(4), previousblockhash: H(3), time: 5, tx: [
      { txid: txid('a'), vin: [{ txid: txid('d'), vout: 0 }],
        vout: [out(47000, A)] }] },
  ];
  return blocks;
}
{
  const blocks = buildChain();
  for (const target of [3, 2, 1, 0, -1]) {
    const idx = new BlockIndexer(async () => { throw new Error('x'); });
    for (const b of blocks) idx.applyBlock(structuredClone(b));
    assert.equal(idx.runeIndexer.runeCount, 1);
    assert.equal(idx.rollbackTo(target), true);
    const fresh = new BlockIndexer(async () => { throw new Error('x'); });
    for (const b of blocks.slice(0, target + 1)) {
      fresh.applyBlock(structuredClone(b));
    }
    assert.equal(snapshot(idx), snapshot(fresh),
      'rollback to ' + target + ' equals fresh');
    // re-apply the same blocks: converges to full state again
    for (const b of blocks.slice(target + 1)) {
      idx.applyBlock(structuredClone(b));
    }
    const full = new BlockIndexer(async () => { throw new Error('x'); });
    for (const b of blocks) full.applyBlock(structuredClone(b));
    assert.equal(snapshot(idx), snapshot(full),
      're-apply after rollback to ' + target);
  }
  // fork: rollback 2, apply different blocks, orphan etch/insc gone
  const idx = new BlockIndexer(async () => { throw new Error('x'); });
  for (const b of blocks) idx.applyBlock(structuredClone(b));
  idx.rollbackTo(0);
  assert.equal(idx.runeIndexer.runeCount, 0, 'orphan etch rolled back');
  assert.equal(idx.inscriptions.size, 0);
  idx.applyBlock({ height: 1, hash: txid('7'),
    previousblockhash: H(0), time: 9, tx: [
      { txid: txid('8'), vin: [{ txid: txid('c'), vout: 0 }],
        vout: [out(49000, A)] }] });
  assert.equal(idx.height, 1);
  assert.equal(idx.addressView(A).balanceSat, 49000);
  console.log('ok incremental rollback equivalence + fork');
}

// --- 5. sync: shallow reorg is O(depth), tip re-probe, labels ---
function mockChainRpc(state) {
  return async (method, params = []) => {
    if (method === 'getblockchaininfo') {
      state.infoCalls = (state.infoCalls || 0) + 1;
      if (state.onInfo) state.onInfo(state.infoCalls);
      return { chain: 'test', blocks: state.tip, headers: state.tip,
        bestblockhash: state.byHeight[state.tip].hash,
        initialblockdownload: false };
    }
    if (method === 'getblockhash') {
      const b = state.byHeight[params[0]];
      if (!b) throw new Error('height out of range');
      return b.hash;
    }
    if (method === 'getblock') {
      state.getblockCalls = (state.getblockCalls || 0) + 1;
      const b = state.all[params[0]];
      if (!b) throw new Error('block not found');
      if (state.onGetBlock) state.onGetBlock(b);
      return structuredClone(b);
    }
    throw new Error('unexpected ' + method);
  };
}
function coinbaseChain(n, addr = A, tag = '') {
  const byHeight = {}, all = {};
  let prev = null;
  for (let h = 0; h <= n; h++) {
    const hash = (tag + h).padStart(64, '0').slice(-64)
      .replace(/[^0-9a-f]/g, 'a');
    const b = { height: h, hash, previousblockhash: prev, time: h + 1,
      tx: [{ txid: (tag + 't' + h).padStart(64, '0').slice(-64)
          .replace(/[^0-9a-f]/g, 'b'),
        vin: [{ coinbase: 'aa' }], vout: [out(1237500000, addr)] }] };
    byHeight[h] = b; all[hash] = b; prev = hash;
  }
  return { tip: n, byHeight, all };
}
{
  // 1-block reorg at height 200: only the fork block is fetched
  const state = coinbaseChain(200);
  const idx = new BlockIndexer(mockChainRpc(state));
  assert.equal(await idx.syncOnce(), 'synced');
  assert.equal(state.getblockCalls, 201);
  const fork = { height: 200, hash: 'f'.repeat(64),
    previousblockhash: state.byHeight[199].hash, time: 999,
    tx: [{ txid: 'e'.repeat(64), vin: [{ coinbase: 'aa' }],
      vout: [out(100000000, B)] }] };
  state.byHeight[200] = fork; state.all[fork.hash] = fork;
  state.getblockCalls = 0;
  assert.equal(await idx.syncOnce(), 'synced');
  assert.equal(idx.bestHash, fork.hash);
  assert.ok(state.getblockCalls <= 2,
    'shallow reorg fetched ' + state.getblockCalls
    + ' blocks, not a genesis rescan');
  assert.equal(idx.addressView(B).balanceSat, 100000000);
  // shrink to ancestor: no block fetch at all
  state.tip = 150; state.getblockCalls = 0;
  assert.equal(await idx.syncOnce(), 'synced');
  assert.equal(idx.height, 150);
  assert.equal(state.getblockCalls, 0, 'shrink is pure rollback');

  // reorg between scan start and end: orphan tip never synced;
  // same poll converges onto the fork via re-probe + retry
  const s2 = coinbaseChain(3);
  const idx2 = new BlockIndexer(mockChainRpc(s2));
  let flipped = false;
  s2.onGetBlock = (b) => {
    if (b.height === 3 && !flipped) {
      flipped = true;
      const f3 = { height: 3, hash: 'f'.repeat(64),
        previousblockhash: s2.byHeight[2].hash, time: 99,
        tx: [{ txid: 'e'.repeat(64), vin: [{ coinbase: 'aa' }],
          vout: [out(500, B)] }] };
      s2.byHeight[3] = f3; s2.all[f3.hash] = f3;
    }
  };
  assert.equal(await idx2.syncOnce(), 'synced');
  assert.equal(idx2.bestHash, 'f'.repeat(64),
    'converged to fork, orphan tip not served synced');
  assert.equal(idx2.addressView(B).balanceSat, 500);

  // persistent churn: bounded retries, honest REORG label
  const s3 = coinbaseChain(2);
  const idx3 = new BlockIndexer(mockChainRpc(s3));
  let n = 0;
  s3.onInfo = () => {
    n++;
    const hash = String(n % 10).repeat(64);
    const b = { height: 2, hash,
      previousblockhash: s3.byHeight[1].hash, time: n,
      tx: [{ txid: 'd'.repeat(64), vin: [{ coinbase: 'aa' }],
        vout: [out(700, B)] }] };
    s3.byHeight[2] = b; s3.all[hash] = b;
  };
  const st = await idx3.syncOnce();
  assert.notEqual(st, 'synced');
  assert.equal(idx3.lastError, 'REORG_DURING_SCAN');
  console.log('ok sync shallow-reorg / re-probe / churn label');
}

// --- 6. atomic apply: malformed blocks mutate nothing ---
{
  const blocks = buildChain();
  const idx = new BlockIndexer(async () => { throw new Error('x'); });
  idx.applyBlock(structuredClone(blocks[0]));
  idx.applyBlock(structuredClone(blocks[1]));
  const before = snapshot(idx);
  const bads = [
    null, {}, { height: 2, hash: H(2), tx: 'nope' },
    { height: 2, hash: H(2), previousblockhash: H(1), tx: [
      { txid: txid('d'), vin: [{ txid: txid('b'), vout: 1 }],
        vout: [out(100, A)] },
      { txid: txid('a'), vin: [], vout: [{ value: -1,
        scriptPubKey: { address: A } }] }] },
    { height: 2, hash: H(2), previousblockhash: H(1), tx: [
      { txid: txid('d'), vin: [{ txid: txid('b'), vout: 1 }],
        vout: [{ value: NaN, scriptPubKey: { address: A } }] }] },
    { height: 2, hash: H(2), previousblockhash: H(0), tx: [] },
  ];
  for (const bad of bads) {
    assert.throws(() => idx.applyBlock(bad),
      /BAD_BLOCK|PREVHASH_MISMATCH/);
    assert.equal(snapshot(idx), before, 'no partial mutation');
    assert.equal(idx.height, 1);
  }
  console.log('ok atomic applyBlock (malformed = no mutation)');
}

// --- 7. deterministic fuzz ---
// Seeded PRNG so failures reproduce byte-for-byte.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
{
  // Parser mutation fuzz: never throws, invariants hold, and an
  // intact "ord" envelope start is never silently dropped
  // (it parses, or is reported malformed = protected upstream).
  const rand = rng(20261222);
  const base = Buffer.from(envelope({
    fields: [[tagPush(2), le(330)], [tagPush(3),
      Buffer.concat([Buffer.alloc(32, 9),
        Buffer.from([1, 0, 0, 0])])]],
    body: Buffer.from('fuzz-body-content-0123456789'),
  }), 'hex');
  let parsed = 0, malformed = 0, dropped = 0;
  for (let i = 0; i < 3000; i++) {
    const buf = Buffer.from(base);
    const mode = Math.floor(rand() * 4);
    if (mode === 0) { // byte flips
      for (let k = 0; k < 1 + rand() * 6; k++) {
        buf[Math.floor(rand() * buf.length)] =
          Math.floor(rand() * 256);
      }
    } else if (mode === 1) { // truncate
      buf.fill(0, Math.floor(rand() * buf.length));
    } else if (mode === 2) { // random tail
      for (let k = Math.floor(buf.length / 2); k < buf.length; k++) {
        buf[k] = Math.floor(rand() * 256);
      }
    } else { // pure random
      for (let k = 0; k < buf.length; k++) {
        buf[k] = Math.floor(rand() * 256);
      }
    }
    const hex = rand() < 0.1 ? buf.toString('hex').slice(1)
      : buf.toString('hex');
    let det;
    assert.doesNotThrow(() => {
      det = parseInscriptionEnvelopesDetailed(hex);
    }, 'parser threw on fuzz case ' + i);
    assert.ok(Array.isArray(det.envelopes)
      && Array.isArray(det.malformed));
    for (const env of det.envelopes) {
      assert.ok(Buffer.isBuffer(env.content));
      assert.ok(env.pointer === null
        || (typeof env.pointer === 'bigint' && env.pointer >= 0n));
      assert.equal(typeof env.unbound, 'boolean');
      if (env.unbound) assert.ok(env.unboundReason);
    }
    for (const m of det.malformed) assert.ok(m.reason);
    if (det.envelopes.length) parsed++;
    else if (det.malformed.length) malformed++;
    else dropped++;
  }
  assert.ok(parsed > 0 && malformed > 0,
    `fuzz exercised both paths parsed=${parsed} malformed=${malformed}`);
  // Targeted: intact envelope start + corrupted tail must be
  // classified (parsed or malformed), never silently dropped.
  for (let i = 0; i < 500; i++) {
    const buf = Buffer.from(base);
    for (let k = 12; k < buf.length; k++) {
      if (rand() < 0.5) buf[k] = Math.floor(rand() * 256);
    }
    const det = parseInscriptionEnvelopesDetailed(buf.toString('hex'));
    assert.ok(det.envelopes.length + det.malformed.length >= 1,
      'envelope-like script silently dropped, case ' + i);
  }
  console.log(`ok parser fuzz 3500 cases `
    + `(parsed=${parsed} malformed=${malformed} non-envelope=${dropped})`);
}
{
  // Random-chain fuzz: random spends/reveals (valid + pointer +
  // malformed), then rollback to a random height must equal a
  // fresh indexer, and protected UTXOs are never spendable.
  const rand = rng(987654321);
  const addrs = [A, B, C];
  for (let trial = 0; trial < 40; trial++) {
    const blocks = [];
    let utxoPool = []; // {txid,vout,sat,addr}
    let counter = 0;
    const nextTxid = () => (++counter).toString(16).padStart(64, '0');
    const genesisTx = nextTxid();
    const gOuts = [];
    for (let i = 0; i < 4; i++) {
      gOuts.push(out(60000, C));
      utxoPool.push({ txid: genesisTx, vout: i, sat: 60000 });
    }
    blocks.push({ height: 0, hash: H(0), previousblockhash: null,
      time: 1, tx: [{ txid: genesisTx, vin: [{ coinbase: '00' }],
        vout: gOuts }] });
    for (let h = 1; h <= 8; h++) {
      const txs = [];
      const nTx = 1 + Math.floor(rand() * 3);
      for (let t = 0; t < nTx && utxoPool.length; t++) {
        const pick = Math.floor(rand() * utxoPool.length);
        const [spent] = utxoPool.splice(pick, 1);
        const id = nextTxid();
        const dest = addrs[Math.floor(rand() * 3)];
        const kind = rand();
        const vin = { txid: spent.txid, vout: spent.vout };
        if (kind < 0.35) {
          vin.txinwitness = wit(envelope({
            fields: rand() < 0.5
              ? [[tagPush(2), le(Math.floor(rand() * 70000))]] : [],
            body: Buffer.from('trial' + trial + '-' + h + '-' + t),
          }));
        } else if (kind < 0.5) {
          vin.txinwitness = wit(Buffer.concat(
            [Buffer.from([0, 0x63]), push('ord'), Buffer.from([0]),
             push('UNTERMINATED')]).toString('hex'));
        }
        const vout = [out(330, dest),
          out(Math.max(0, spent.sat - 1000), dest)];
        txs.push({ txid: id, vin: [vin], vout });
        utxoPool.push({ txid: id, vout: 0, sat: 330 },
          { txid: id, vout: 1, sat: spent.sat - 1000 });
      }
      blocks.push({ height: h, hash: H(h),
        previousblockhash: H(h - 1), time: h + 1, tx: txs });
    }
    const idx = new BlockIndexer(async () => { throw new Error('x'); });
    for (const b of blocks) idx.applyBlock(structuredClone(b));
    for (const addr of addrs) {
      for (const u of idx.addressView(addr).utxos) {
        if (u.protected) assert.equal(u.spendable, false,
          'protected UTXO spendable');
      }
    }
    const target = Math.floor(rand() * 9) - 1;
    idx.rollbackTo(target);
    const fresh = new BlockIndexer(async () => { throw new Error('x'); });
    for (const b of blocks.slice(0, target + 1)) {
      fresh.applyBlock(structuredClone(b));
    }
    assert.equal(snapshot(idx), snapshot(fresh),
      `trial ${trial} rollback to ${target}`);
  }
  console.log('ok random-chain rollback fuzz (40 trials)');
}
{
  // Malformed-block fuzz: random corruption of a valid next
  // block either applies cleanly or throws with zero mutation.
  const rand = rng(424242);
  const blocks = buildChain();
  let applied = 0, rejected = 0;
  for (let i = 0; i < 400; i++) {
    const idx = new BlockIndexer(async () => { throw new Error('x'); });
    idx.applyBlock(structuredClone(blocks[0]));
    idx.applyBlock(structuredClone(blocks[1]));
    const before = snapshot(idx);
    const bad = structuredClone(blocks[2]);
    const corrupt = (obj, depth) => {
      if (!obj || typeof obj !== 'object' || depth > 4) return;
      const keys = Object.keys(obj);
      if (!keys.length) return;
      const k = keys[Math.floor(rand() * keys.length)];
      const r = rand();
      if (r < 0.3) obj[k] = [null, -1, NaN, 'x', [], {}]
        [Math.floor(rand() * 6)];
      else if (r < 0.5) delete obj[k];
      else corrupt(obj[k], depth + 1);
    };
    corrupt(bad, 0);
    try {
      idx.applyBlock(bad);
      applied++;
      assert.equal(idx.height, 2);
    } catch (e) {
      rejected++;
      assert.equal(snapshot(idx), before,
        'malformed block mutated state, case ' + i);
      assert.equal(idx.height, 1);
    }
  }
  assert.ok(rejected > 100, 'fuzz rejected=' + rejected);
  console.log(`ok malformed-block fuzz (applied=${applied} `
    + `rejected-clean=${rejected})`);
}
{
  // Rune apply throwing mid-block (after an etch in tx1) must
  // restore pre-block rune state, not leave the etch behind.
  const blocks = buildChain();
  const idx = new BlockIndexer(async () => { throw new Error('x'); });
  idx.applyBlock(structuredClone(blocks[0]));
  const before = snapshot(idx);
  const evilSpk = { type: 'nulldata' };
  Object.defineProperty(evilSpk, 'hex', {
    get() { throw new Error('BOOM'); } });
  const etchHex = encodeRunestoneHex({
    etching: { rune: 'ATOMICTEST', premine: 5n }, pointer: 1 });
  const bad = { height: 1, hash: H(1), previousblockhash: H(0),
    time: 2, tx: [
      { txid: txid('e'), vin: [{ txid: txid('c'), vout: 0 }],
        vout: [{ value: 0, scriptPubKey: { type: 'nulldata',
            hex: etchHex } }, out(330, A)] },
      { txid: txid('d'), vin: [{ txid: txid('c'), vout: 1 }],
        vout: [{ value: 0, scriptPubKey: evilSpk }, out(330, A)] },
    ] };
  assert.throws(() => idx.applyBlock(bad), /BOOM/);
  assert.equal(idx.runeIndexer.runeCount, 0,
    'mid-block rune throw rolled back the etch');
  assert.equal(snapshot(idx), before);
  console.log('ok rune mid-block throw atomicity');
}
console.log('PASS indexer redteam 2026-12-22');
