/* Gateway failover / cross-check (2026-12-29): offline unit tests.
   Witness sample is generated here with a throwaway Ed25519 key in
   the exact RAK witness format (canonical JSON, sorted keys, sig
   base64, pubkey hex) — no live gateway needed. */
import assert from 'node:assert';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const F = require('../website/gateway-failover.js');
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok', name); };

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const pubHex = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex');
const gw2 = { id: 'gateway2', base: 'https://gateway2.8ie8ieengine.xyz', primary: false, witnessPubkey: pubHex };
const HASH = 'ab'.repeat(32);

function witness(over = {}) {
  const w = { v: 1, gateway: 'gateway2', chain: 'test', genesisHash: F.GENESIS,
    height: 4660, bestHash: HASH, chainwork: '00ff', headerHex: '00'.repeat(80),
    indexerHeight: 4660, inscriptionCount: 440,
    observedAt: 1798565135, expiresAt: 1798565255, ...over };
  w.sig = sign(null, Buffer.from(F.witnessSignedPayload(w)), privateKey).toString('base64');
  w.pubkey = pubHex; w.sigAlg = 'ed25519-canonical-json';
  return w;
}

await t('canonical JSON sorts keys compactly', () => {
  assert.equal(F.canonicalJson({ b: 1, a: { d: 2, c: [3] } }), '{"a":{"c":[3],"d":2},"b":1}');
});

await t('real-format witness verifies VERIFIED', async () => {
  const v = await F.verifyWitness(gw2, witness(), 1798565200);
  assert.equal(v.status, 'VERIFIED', JSON.stringify(v));
});

await t('tampered height after signing: INVALID', async () => {
  const w = witness(); w.height = 9999;
  assert.equal((await F.verifyWitness(gw2, w, 1798565200)).status, 'INVALID');
});

await t('expired / wrong genesis / unpinned pubkey: INVALID', async () => {
  assert.equal((await F.verifyWitness(gw2, witness(), 1798569999)).status, 'INVALID');
  assert.equal((await F.verifyWitness(gw2, witness({ genesisHash: '00'.repeat(32) }), 1798565200)).status, 'INVALID');
  const w = witness(); w.pubkey = '11'.repeat(32);
  assert.equal((await F.verifyWitness(gw2, w, 1798565200)).status, 'INVALID');
});

const probe = (id, primary, height, hash = HASH, lag = 0) =>
  ({ id, primary, ok: true, chain: 'test', height, bestHash: hash, indexerLag: lag });

await t('agree + cross-check: buy/broadcast allowed', () => {
  const s = F.crossCheck([probe('gateway1', true, 4660), probe('gateway2', false, 4660), probe('gateway3', false, 4659, 'cd'.repeat(32))]);
  assert.equal(s.state, 'agree'); assert.equal(s.blockBuyBroadcast, false);
  assert.equal(F.assertCanBuyBroadcast(s), true);
});

await t('same height different hash: disagree, blocked', () => {
  const s = F.crossCheck([probe('gateway1', true, 4660), probe('gateway2', false, 4660, 'ff'.repeat(32))]);
  assert.equal(s.state, 'disagree'); assert.throws(() => F.assertCanBuyBroadcast(s), /blocked/);
});

await t('height gap > 5: disagree, blocked', () => {
  const s = F.crossCheck([probe('gateway1', true, 4660), probe('gateway2', false, 4650)]);
  assert.equal(s.state, 'disagree'); assert.equal(s.blockBuyBroadcast, true);
});

await t('primary indexer lag > 5: blocked', () => {
  const s = F.crossCheck([probe('gateway1', true, 4660, HASH, 9), probe('gateway2', false, 4660)]);
  assert.equal(s.blockBuyBroadcast, true); assert.match(s.blockReason, /lag/);
});

await t('single-source primary: labeled, blocked until cross-check', () => {
  const s = F.crossCheck([probe('gateway1', true, 4660),
    { id: 'gateway2', primary: false, ok: false, error: 'offline' }]);
  assert.equal(s.state, 'single-source'); assert.equal(s.blockBuyBroadcast, true);
  assert.match(s.label, /NOT CROSS-CHECKED/);
});

await t('primary down: read failover source labeled DEGRADED PARITY', async () => {
  const fetchImpl = (url) => url.startsWith('https://gateway.8ie8ieengine.xyz')
    ? Promise.reject(new Error('offline'))
    : Promise.resolve({ ok: true, json: () => Promise.resolve({ total: 440 }) });
  const r = await F.readWithFailover('/inscriptions?limit=2&offset=0', fetchImpl);
  assert.equal(r.source, 'gateway2'); assert.equal(r.degradedParity, true);
  assert.match(r.label, /DEGRADED PARITY/);
});

await t('probeAll with mock fetch: witness verified, agree', async () => {
  const w = witness();
  const fetchImpl = (url) => {
    const body = url.endsWith('/witness') ? w
      : { ok: true, chain: 'test', height: 4660, bestHash: HASH, peers: 3,
          indexerHeight: 4660, indexerLag: 0, inscriptions: 440 };
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  };
  const s = await F.probeAll(fetchImpl, { gateways: [F.GATEWAYS[0], gw2], nowSec: 1798565200 });
  assert.equal(s.state, 'agree'); assert.match(s.label, /VERIFIED/);
});

await t('pinned pubkeys + primary has no witness', () => {
  assert.equal(F.GATEWAYS[0].witnessPubkey, null);
  assert.equal(F.GATEWAYS[1].witnessPubkey, 'de61b69009e0e3f63ff15b90df22b7123809be73f6abbbaa4560f1370a4d8433');
  assert.equal(F.GATEWAYS[2].witnessPubkey, '2892389f35abb4155dd6484aef5769717d84e735661a14166df53c9520164992');
});

await t('assert before first probe: blocked, not a crash', () => {
  assert.throws(() => F.assertCanBuyBroadcast(undefined), /has not completed yet/);
  assert.throws(() => F.assertCanBuyBroadcast(null), /has not completed yet/);
});

await t('broadcast guard: blocks POST broadcast, passes GET/other POST', async () => {
  let sent = 0;
  const raw = () => { sent++; return Promise.resolve({ ok: true, status: 200 }); };
  const guarded = F.installBroadcastGuard(raw);
  assert.equal(F.isBroadcastRequest('https://gateway.8ie8ieengine.xyz/api/tx/broadcast', { method: 'POST' }), true);
  assert.equal(F.isBroadcastRequest('https://gateway.8ie8ieengine.xyz/status', {}), false);
  globalThis.__katGatewayFailover = undefined;
  const blocked = await guarded('https://gateway.8ie8ieengine.xyz/api/tx/broadcast', { method: 'POST' });
  assert.equal(blocked.status, 403); assert.equal(sent, 0);
  const body = await blocked.json();
  assert.equal(body.ok, false); assert.match(body.error, /blocked/);
  await guarded('https://gateway.8ie8ieengine.xyz/status', {});
  await guarded('https://gateway.8ie8ieengine.xyz/api/faucet', { method: 'POST' });
  assert.equal(sent, 2);
  globalThis.__katGatewayFailover = F.crossCheck(
    [probe('gateway1', true, 4660), probe('gateway2', false, 4660)]);
  await guarded('https://gateway.8ie8ieengine.xyz/api/tx/broadcast', { method: 'POST' });
  assert.equal(sent, 3);
  delete globalThis.__katGatewayFailover;
});

console.log(`gateway-failover: ${n} checks passed`);
