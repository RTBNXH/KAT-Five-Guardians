/* HTTP integration tests for the KATLAS VISITING / PRESENCE
 * v1 gateway routes — real gateway, real BIP340 signatures,
 * registry providers injected (the indexer-derived defaults
 * are covered by tests/katlas-presence.mjs engine tests +
 * the registry suites). Includes the brief's forged-message
 * case: an unsigned presence POST must be rejected, and the
 * rejection is asserted from the response (the gateway logs
 * nothing to chain; the route answers BAD_SIGNATURE).
 * Run: node --test tools/katlas-presence-gateway.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import { createGateway, parseOrigins } from './testnet-gateway.mjs';
import {
  presenceJoinMessage, presenceMoveMessage,
  presenceGhostJoinMessage,
} from '../src/katlas-presence.js';
import {
  createWebWalletFromPrivateKey, createEphemeralWebWallet,
  signWebPresence,
} from '../src/web-wallet.js';

const HASH0 = 'a'.repeat(64);
const HASH1 = 'b'.repeat(64);
const TX0 = 'c'.repeat(64);
const ADDR = 'bcrt1qexampleaddress00000000000000000000';
function mockRpc() {
  const blocks = {
    [HASH0]: { height: 0, hash: HASH0, time: 1, size: 200, tx: [
      { txid: TX0, vin: [{ coinbase: 'aa' }], vout: [
        { value: 12.375, scriptPubKey: { address: ADDR,
          type: 'witness_v0_keyhash' } }] }] },
    [HASH1]: { height: 1, hash: HASH1, previousblockhash: HASH0,
      time: 2, size: 300, tx: [
        { txid: TX0, vin: [{ coinbase: 'aa' }], vout: [
          { value: 12.375, scriptPubKey: { address: ADDR,
            type: 'witness_v0_keyhash' } }] }] },
  };
  return async (method, params = []) => {
    if (method === 'getblockchaininfo') return { chain: 'regtest',
      blocks: 1, headers: 1, bestblockhash: HASH1,
      initialblockdownload: false };
    if (method === 'getblockhash') return params[0] === 0 ? HASH0 : HASH1;
    if (method === 'getblock') return blocks[params[0]];
    if (method === 'getmempoolinfo') return { size: 0 };
    if (method === 'getnetworkinfo') return { connections: 0 };
    throw new Error('unexpected ' + method);
  };
}

const HOST_PLOT = 50015000;
const CHAR_VISITOR = 'b'.repeat(64) + 'i0';
const key = (n) => new Uint8Array(32).fill(n);
const sha256 = (t) => createHash('sha256').update(t, 'utf8').digest();

test('presence routes: signed join/move over HTTP, forged rejects', async () => {
  const host = await createWebWalletFromPrivateKey(key(7));
  const visitor = await createWebWalletFromPrivateKey(key(9));
  const cfg = {
    port: 0, rpcUrl: 'http://127.0.0.1:18443', cookieFile: null,
    rpcUser: null, rpcPass: null,
    origins: parseOrigins(null, true), rateLimit: 600,
    pollMs: 60000, maxBlocks: 20000,
  };
  const gw = createGateway(cfg, { rpc: mockRpc(),
    presenceProviders: {
      characters: (id) => (id === CHAR_VISITOR
        ? { owner: visitor.address, name: 'Blaze Runner', spec: {} }
        : null),
      plotOwner: (plot) => (plot === HOST_PLOT ? host.address : null),
      firstPlotOf: () => null,
    } });
  const addr = await gw.start();
  const base = 'http://127.0.0.1:' + addr.port;
  const origin = { Origin: 'http://127.0.0.1:3000',
    'Content-Type': 'application/json' };
  const post = async (path, body, headers = origin) => {
    const r = await fetch(base + path, { method: 'POST',
      headers, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => null) };
  };
  try {
    /* city status: available, zero citizens */
    let r = await fetch(base + '/katlas/presence/city');
    let d = await r.json();
    assert.equal(r.status, 200);
    assert.equal(d.available, true);
    assert.equal(d.citizensHere, 0);

    /* FORGED: join with a garbage signature -> 403 BAD_SIGNATURE */
    const session = await createEphemeralWebWallet();
    const ts = Date.now();
    const msg = presenceJoinMessage({ character: CHAR_VISITOR,
      address: visitor.address, session: session.address, ts });
    let res = await post('/katlas/presence/join', {
      characterId: CHAR_VISITOR, address: visitor.address,
      sessionAddress: session.address, ts, message: msg,
      signatureHex: '0'.repeat(128) });
    assert.equal(res.status, 403, 'forged join refused');
    assert.equal(res.data.error, 'BAD_SIGNATURE');

    /* FORGED: no Origin -> 403 ORIGIN_NOT_ALLOWED */
    res = await post('/katlas/presence/join', {
      characterId: CHAR_VISITOR, address: visitor.address,
      sessionAddress: session.address, ts, message: msg,
      signatureHex: '0'.repeat(128) }, { 'Content-Type': 'application/json' });
    assert.equal(res.status, 403);
    assert.equal(res.data.error, 'ORIGIN_NOT_ALLOWED');

    /* REAL join via the web-wallet presence signer */
    const signed = await signWebPresence({ action: 'join',
      character: CHAR_VISITOR, address: visitor.address,
      session: session.address, ts }, visitor);
    res = await post('/katlas/presence/join', {
      characterId: CHAR_VISITOR, address: visitor.address,
      sessionAddress: session.address, ts,
      message: signed.message, signatureHex: signed.signatureHex });
    assert.equal(res.status, 200, 'signed join accepted');
    assert.equal(res.data.you.name, 'Blaze Runner');
    assert.deepEqual([res.data.spawn.x, res.data.spawn.z],
      [5000.5, 5000.5], 'landless spawn = Genesis plaza');
    const token = res.data.token;
    assert.match(token, /^[0-9a-f]{48}$/);

    /* unsigned move -> BAD_SIGNATURE; signed move -> 200 */
    const m1ts = Date.now();
    const m1 = presenceMoveMessage({ session: session.address,
      seq: 1, x: 5000.5, z: 5001.5, ts: m1ts });
    res = await post('/katlas/presence/move', { token, seq: 1,
      x: 5000.5, z: 5001.5, ts: m1ts, message: m1,
      signatureHex: 'f'.repeat(128) });
    assert.equal(res.data.error, 'BAD_SIGNATURE');
    const sig1 = await session.signSchnorr(sha256(m1));
    res = await post('/katlas/presence/move', { token, seq: 1,
      x: 5000.5, z: 5001.5, ts: m1ts, message: m1,
      signatureHex: sig1 });
    assert.equal(res.status, 200);
    assert.equal(res.data.you.plot, HOST_PLOT,
      'visitor walked into the host plot (default open)');
    assert.equal(res.data.citizensHere, 1);

    /* access read: default open, then owner-signed closed */
    r = await fetch(base + '/katlas/presence/access?plot=' + HOST_PLOT);
    d = await r.json();
    assert.equal(d.access, 'open');
    assert.equal(d.source, 'default');
    const ats = Date.now();
    const asigned = await signWebPresence({ action: 'access',
      plot: HOST_PLOT, access: 'closed', owner: host.address,
      ts: ats }, host);
    res = await post('/katlas/presence/access', { plot: HOST_PLOT,
      access: 'closed', ts: ats, message: asigned.message,
      signatureHex: asigned.signatureHex });
    assert.equal(res.status, 200);
    assert.equal(res.data.access, 'closed');
    assert.equal(res.data.source, 'owner');

    /* the visitor (standing inside) is put out on the next move */
    await new Promise((r2) => setTimeout(r2, 400));
    const m2ts = Date.now();
    const m2 = presenceMoveMessage({ session: session.address,
      seq: 2, x: 5000.5, z: 5001.6, ts: m2ts });
    const sig2 = await session.signSchnorr(sha256(m2));
    res = await post('/katlas/presence/move', { token, seq: 2,
      x: 5000.5, z: 5001.6, ts: m2ts, message: m2,
      signatureHex: sig2 });
    assert.equal(res.status, 200);
    assert.equal(res.data.you.blocked.reason, 'closed');
    assert.notEqual(res.data.you.plot, HOST_PLOT);

    /* plot read for the 2D viewer: nobody inside anymore */
    r = await fetch(base + '/katlas/presence?plot=' + HOST_PLOT);
    d = await r.json();
    assert.equal(d.visitors.length, 0);
  } finally {
    await gw.stop();
  }
});

test('presence routes: guest ghost join/kick over HTTP', async () => {
  const host = await createWebWalletFromPrivateKey(key(7));
  const visitor = await createWebWalletFromPrivateKey(key(9));
  const ghost = await createWebWalletFromPrivateKey(key(13));
  const cfg = {
    port: 0, rpcUrl: 'http://127.0.0.1:18443', cookieFile: null,
    rpcUser: null, rpcPass: null,
    origins: parseOrigins(null, true), rateLimit: 600,
    pollMs: 60000, maxBlocks: 20000,
  };
  const gw = createGateway(cfg, { rpc: mockRpc(),
    presenceProviders: {
      characters: (id) => (id === CHAR_VISITOR
        ? { owner: visitor.address, name: 'Blaze Runner', spec: {} }
        : null),
      citizenOf: (address) => (address === visitor.address
        ? { id: CHAR_VISITOR, owner: visitor.address,
            name: 'Blaze Runner', spec: {} }
        : null),
      plotOwner: (plot) => (plot === HOST_PLOT ? host.address : null),
      firstPlotOf: () => null,
    } });
  const addr = await gw.start();
  const base = 'http://127.0.0.1:' + addr.port;
  const origin = { Origin: 'http://127.0.0.1:3000',
    'Content-Type': 'application/json' };
  const post = async (path, body, headers = origin) => {
    const r = await fetch(base + path, { method: 'POST',
      headers, body: JSON.stringify(body) });
    return { status: r.status, data: await r.json().catch(() => null) };
  };
  try {
    const session = await createEphemeralWebWallet();
    const ts = Date.now();
    const msg = presenceGhostJoinMessage({ address: ghost.address,
      session: session.address, ts });

    /* FORGED ghost join -> 403 BAD_SIGNATURE */
    let res = await post('/katlas/presence/ghostjoin', {
      address: ghost.address, sessionAddress: session.address,
      ts, message: msg, signatureHex: '0'.repeat(128) });
    assert.equal(res.status, 403, 'forged ghost join refused');
    assert.equal(res.data.error, 'BAD_SIGNATURE');

    /* citizen owner cannot downgrade -> 409 HAS_CITIZEN */
    const vsession = await createEphemeralWebWallet();
    const vsigned = await signWebPresence({ action: 'ghost-join',
      address: visitor.address, session: vsession.address,
      ts }, visitor);
    res = await post('/katlas/presence/ghostjoin', {
      address: visitor.address,
      sessionAddress: vsession.address, ts,
      message: vsigned.message, signatureHex: vsigned.signatureHex });
    assert.equal(res.status, 409, 'citizen owner ghost join conflicts');
    assert.equal(res.data.error, 'HAS_CITIZEN');

    /* REAL ghost join -> 200, plaza spawn, Guest by name */
    const signed = await signWebPresence({ action: 'ghost-join',
      address: ghost.address, session: session.address,
      ts }, ghost);
    res = await post('/katlas/presence/ghostjoin', {
      address: ghost.address, sessionAddress: session.address,
      ts, message: signed.message,
      signatureHex: signed.signatureHex });
    assert.equal(res.status, 200, 'signed ghost join accepted');
    assert.equal(res.data.you.kind, 'ghost');
    assert.equal(res.data.you.name, 'Guest');
    assert.deepEqual([res.data.spawn.x, res.data.spawn.z],
      [5000.5, 5000.5], 'ghost spawn = Genesis plaza');
    assert.equal(res.data.guestsHere, 1);
    assert.equal(res.data.citizensHere, 0);
    const token = res.data.token;

    /* city read counts citizens and guests separately */
    let r = await fetch(base + '/katlas/presence/city');
    let d = await r.json();
    assert.equal(d.citizensHere, 0);
    assert.equal(d.guestsHere, 1);

    /* ghost walks into the host plot (default open) */
    const m1ts = Date.now();
    const m1 = presenceMoveMessage({ session: session.address,
      seq: 1, x: 5000.5, z: 5001.5, ts: m1ts });
    const sig1 = await session.signSchnorr(sha256(m1));
    res = await post('/katlas/presence/move', { token, seq: 1,
      x: 5000.5, z: 5001.5, ts: m1ts, message: m1,
      signatureHex: sig1 });
    assert.equal(res.status, 200);
    assert.equal(res.data.you.plot, HOST_PLOT,
      'ghost entered the open plot');

    /* plot read lists the ghost for the 2D viewer */
    r = await fetch(base + '/katlas/presence?plot=' + HOST_PLOT);
    d = await r.json();
    assert.equal(d.citizens.length, 1);
    assert.equal(d.citizens[0].kind, 'ghost');
    assert.equal(d.citizens[0].name, 'Guest');
    assert.equal(d.citizens[0].guest, ghost.address);
    assert.equal(d.visitors[0].id, 'guest:' + ghost.address);

    /* owner kicks the guest over HTTP -> next move puts it out */
    const kts = Date.now();
    const ksigned = await signWebPresence({ action: 'kick-guest',
      plot: HOST_PLOT, guest: ghost.address, owner: host.address,
      ts: kts }, host);
    res = await post('/katlas/presence/kickguest', {
      plot: HOST_PLOT, guest: ghost.address, ts: kts,
      message: ksigned.message,
      signatureHex: ksigned.signatureHex });
    assert.equal(res.status, 200, 'owner guest-kick accepted');
    await new Promise((r2) => setTimeout(r2, 400));
    const m2ts = Date.now();
    const m2 = presenceMoveMessage({ session: session.address,
      seq: 2, x: 5000.6, z: 5001.5, ts: m2ts });
    const sig2 = await session.signSchnorr(sha256(m2));
    res = await post('/katlas/presence/move', { token, seq: 2,
      x: 5000.6, z: 5001.5, ts: m2ts, message: m2,
      signatureHex: sig2 });
    assert.equal(res.status, 200);
    assert.equal(res.data.you.blocked.reason, 'kicked');
    assert.equal(res.data.you.kickedFrom, HOST_PLOT);
    assert.notEqual(res.data.you.plot, HOST_PLOT);
  } finally {
    await gw.stop();
  }
});
