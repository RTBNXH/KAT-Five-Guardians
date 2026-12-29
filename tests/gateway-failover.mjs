/* Gateway failover / cross-check (2026-12-29): offline unit tests.
   Witness sample is generated here with a throwaway Ed25519 key in
   the exact RAK witness format (canonical JSON, sorted keys, sig
   base64, pubkey hex) — no live gateway needed. */
import assert from 'node:assert';
import { generateKeyPairSync, sign, createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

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

/* F11 contract: a probe only counts with valid status (genesis,
   64-hex hash, numeric height/lag) and, for secondaries, a VERIFIED
   unexpired witness whose tip exactly equals the status tip. */
const DIVERSITY_OK = { v: 1, total: 3, inbound: 1, outbound: 2,
  distinctGroups: 3, largestGroup: 1, asnKnown: false, distinctAsns: null,
  seedSources: 1, verdict: 'ok' };
const probe = (id, primary, height, hash = HASH, lag = 0, peers = primary ? 5 : 1) => ({
  id, primary, ok: true, chain: 'test', height, bestHash: hash, indexerLag: lag, peers,
  genesisHash: F.GENESIS, peerDiversity: { ...DIVERSITY_OK },
  ...(primary ? {} : {
    witness: { status: 'VERIFIED', reason: 'Ed25519 signature valid' },
    witnessHeight: height, witnessHash: hash,
    witnessExpiresAt: Math.floor(Date.now() / 1000) + 3600,
  }),
});

await t('full agree: CROSS-CHECKED badge, peers separate, allowed', () => {
  const s = F.crossCheck([probe('gateway1', true, 4660), probe('gateway2', false, 4660),
    { ...probe('gateway3', false, 4659, 'cd'.repeat(32)), ancestryVerified: true }]);
  assert.equal(s.state, 'agree'); assert.equal(s.blockBuyBroadcast, false);
  assert.equal(s.badge, 'CROSS-CHECKED'); assert.equal(s.partial, false);
  assert.match(s.label, /^CROSS-CHECKED — gateway1\+gateway2\+gateway3 agree h4660/);
  assert.equal(s.p2pPeers, 5);
  assert.match(s.label, /P2P peers \(primary node, not gateways\): 5$/);
  assert.deepEqual(s.gateways.map((g) => [g.id, g.peers]),
    [['gateway1', 5], ['gateway2', 1], ['gateway3', 1]]);
  assert.equal(F.assertCanBuyBroadcast(s), true);
});

await t('KAT-2026-069 partial: gateway2 down, gateway3 verified, honest PARTIAL', () => {
  const s = F.crossCheck([probe('gateway1', true, 4741),
    { id: 'gateway2', primary: false, ok: false, error: 'http 502' },
    probe('gateway3', false, 4741)]);
  assert.equal(s.state, 'partial'); assert.equal(s.badge, 'PARTIAL');
  assert.equal(s.partial, true); assert.equal(s.crossChecked, true);
  assert.equal(s.blockBuyBroadcast, false);
  assert.match(s.label, /^PARTIAL — gateway3 witness VERIFIED and agrees h4741; gateway2 down: http 502 \(1 of 2 secondaries verified/);
  assert.match(s.label, /not full agreement\)/);
  assert.equal(s.p2pPeers, 5); // primary node peers, not gateway count
  assert.equal(F.assertCanBuyBroadcast(s), true);
});

await t('KAT-2026-069 partial via probeAll: gateway2 fetch 502, gateway3 witness verifies', async () => {
  const gw3 = { id: 'gateway3', base: 'https://gateway3.8ie8ieengine.xyz',
    primary: false, witnessPubkey: pubHex };
  const fetchImpl = (url) => {
    if (url.startsWith('https://gateway2.'))
      return Promise.resolve({ ok: false, status: 502,
        json: () => Promise.resolve({}) });
    const body = url.endsWith('/witness') ? witness({ gateway: 'gateway3' })
      : { ok: true, chain: 'test', genesisHash: F.GENESIS, height: 4660,
          bestHash: HASH, peers: url.startsWith('https://gateway.') ? 5 : 1,
          indexerHeight: 4660, indexerLag: 0, inscriptions: 440,
          peerDiversity: { ...DIVERSITY_OK } };
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  };
  const s = await F.probeAll(fetchImpl,
    { gateways: [F.GATEWAYS[0], gw2, gw3], nowSec: 1798565200 });
  assert.equal(s.badge, 'PARTIAL', s.label);
  assert.match(s.label, /gateway2 down: http 502/);
  assert.match(s.label, /P2P peers \(primary node, not gateways\): 5$/);
  assert.equal(s.blockBuyBroadcast, false);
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

await t('no qualifying secondary: DEGRADED exact reason, blocked', () => {
  const s = F.crossCheck([probe('gateway1', true, 4660),
    { id: 'gateway2', primary: false, ok: false, error: 'offline' },
    { id: 'gateway3', primary: false, ok: false,
      error: 'witness INVALID: Ed25519 signature invalid' }]);
  assert.equal(s.state, 'degraded'); assert.equal(s.badge, 'DEGRADED');
  assert.equal(s.blockBuyBroadcast, true);
  assert.match(s.label, /^DEGRADED — no VERIFIED secondary witness cross-check — gateway2: down: offline; gateway3: witness INVALID: Ed25519 signature invalid — buy\/broadcast blocked/);
});

await t('KAT-2026-069 tampered/expired witness: DEGRADED exact reason', () => {
  const tampered = { ...probe('gateway2', false, 4660), ok: false,
    witness: { status: 'INVALID', reason: 'Ed25519 signature invalid' },
    error: 'witness INVALID: Ed25519 signature invalid' };
  const s1 = F.crossCheck([probe('gateway1', true, 4660), tampered,
    { id: 'gateway3', primary: false, ok: false, error: 'http 502' }]);
  assert.equal(s1.badge, 'DEGRADED');
  assert.match(s1.reason, /gateway2: witness INVALID: Ed25519 signature invalid/);
  assert.equal(s1.blockBuyBroadcast, true);
  const expired = { ...probe('gateway2', false, 4660),
    witnessExpiresAt: 1000 };
  const s2 = F.crossCheck([probe('gateway1', true, 4660), expired],
    { nowSec: 2000 });
  assert.equal(s2.badge, 'DEGRADED');
  assert.match(s2.reason, /gateway2: witness expired at 1000 \(now 2000\)/);
  assert.equal(s2.blockBuyBroadcast, true);
});

await t('KAT-2026-069 stale passing state: badge flips DEGRADED exact', () => {
  const s = F.crossCheck([probe('gateway1', true, 4660),
    probe('gateway2', false, 4660), probe('gateway3', false, 4660)]);
  assert.match(F.badgeLabel(s), /^CROSS-CHECKED/);
  const now = Math.floor(Date.now() / 1000);
  assert.match(F.badgeLabel({ ...s, validUntilSec: now - 1 }, now),
    /^DEGRADED — secondary witness expired at \d+ \(now \d+\)/);
  assert.match(F.badgeLabel({ ...s, checkedAtSec: now - 10000 }, now),
    /^DEGRADED — gateway cross-check stale \(checked 10000s ago, limit 180s\)/);
  assert.match(F.badgeLabel(undefined, now), /^DEGRADED — .*not completed/);
});

await t('KAT-2026-069 CSP self + cache-bust + no stale strings (website+docs)', () => {
  for (const rel of ['../website/index.html', '../docs/index.html']) {
    const idx = readFileSync(new URL(rel, import.meta.url), 'utf8');
    assert.ok(idx.includes("script-src 'self' 'unsafe-inline';"), rel);
    assert.ok(!idx.includes("script-src 'unsafe-inline';"), rel);
    assert.ok(idx.includes(
      '<script src="gateway-failover.js?v=2026-12-29-phase2-sybil"></script>'), rel);
    assert.ok(!/single[- ]gateway/i.test(idx), rel);
    assert.ok(!idx.includes('single-source'), rel);
  }
  const js = readFileSync(new URL('../website/gateway-failover.js',
    import.meta.url), 'utf8');
  assert.ok(!js.includes('single-source') && !/single[- ]gateway/i.test(js));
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
      : { ok: true, chain: 'test', genesisHash: F.GENESIS, height: 4660, bestHash: HASH, peers: 3,
          indexerHeight: 4660, indexerLag: 0, inscriptions: 440,
          peerDiversity: { ...DIVERSITY_OK } };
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

/* ---- F11 regressions: only VERIFIED witness == status == primary
   agreement unblocks; everything else blocks assert + guard. ---- */
const NOW = 1798565200;
const statusBody = (over = {}) => ({ ok: true, chain: 'test', genesisHash: F.GENESIS,
  height: 4660, bestHash: HASH, peers: 3, indexerHeight: 4660, indexerLag: 0, peerDiversity: { ...DIVERSITY_OK },
  inscriptions: 440, ...over });
function mockProbeAll({ primary = {}, secondary = {}, wit = witness(),
    witnessError = null, block = null } = {}) {
  const fetchImpl = (url) => {
    if (url.endsWith('/witness')) {
      if (witnessError) return Promise.reject(new Error(witnessError));
      return Promise.resolve({ ok: true, json: () => Promise.resolve(wit) });
    }
    if (url.includes('/block/')) {
      if (!block) return Promise.resolve({ ok: false, status: 404,
        json: () => Promise.resolve({ ok: false }) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve(block) });
    }
    const body = url.startsWith('https://gateway.8ie8ieengine.xyz')
      ? statusBody(primary) : statusBody(secondary);
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  };
  return F.probeAll(fetchImpl, { gateways: [F.GATEWAYS[0], gw2], nowSec: NOW });
}
const blocked = (s, re) => {
  assert.equal(s.blockBuyBroadcast, true, JSON.stringify(s.label));
  assert.throws(() => F.assertCanBuyBroadcast(s), re || /blocked/);
};

await t('F11 agree pass: VERIFIED witness == status == primary', async () => {
  const s = await mockProbeAll();
  assert.equal(s.state, 'agree'); assert.equal(s.blockBuyBroadcast, false);
  assert.equal(s.crossChecked, true); assert.match(s.label, /VERIFIED/);
});

await t('F11 witness height != status height: blocked', async () => {
  blocked(await mockProbeAll({ secondary: { height: 4661, indexerHeight: 4661 } }),
    /witness tip/);
});

await t('F11 witness hash != status hash: blocked', async () => {
  blocked(await mockProbeAll({ secondary: { bestHash: 'cd'.repeat(32) } }),
    /witness tip|disagree/);
});

await t('F11 witness fetch failure: blocked + guard 403, nothing sent', async () => {
  const s = await mockProbeAll({ witnessError: 'offline' });
  blocked(s, /witness fetch failed/);
  let sent = 0;
  const guarded = F.installBroadcastGuard(() => { sent++; return Promise.resolve({ ok: true }); });
  globalThis.__katGatewayFailover = s;
  const r = await guarded('https://gateway.8ie8ieengine.xyz/api/tx/broadcast', { method: 'POST' });
  assert.equal(r.status, 403); assert.equal(sent, 0);
  delete globalThis.__katGatewayFailover;
});

await t('F11 UNVERIFIED witness: blocked (crossCheck level)', () => {
  const sec = { ...probe('gateway2', false, 4660),
    witness: { status: 'UNVERIFIED', reason: 'WebCrypto Ed25519 unavailable' } };
  blocked(F.crossCheck([probe('gateway1', true, 4660), sec]), /UNVERIFIED/);
  const noWit = probe('gateway2', false, 4660); delete noWit.witness;
  blocked(F.crossCheck([probe('gateway1', true, 4660), noWit]), /no VERIFIED/);
});

await t('F11 expired witness: blocked; missing expiresAt/sig shape INVALID', async () => {
  const s = await F.probeAll((url) => Promise.resolve({ ok: true,
    json: () => Promise.resolve(url.endsWith('/witness') ? witness() : statusBody()) }),
    { gateways: [F.GATEWAYS[0], gw2], nowSec: 1798569999 });
  blocked(s, /expired/);
  const noExp = witness(); delete noExp.expiresAt;
  noExp.sig = sign(null, Buffer.from(F.witnessSignedPayload(noExp)), privateKey).toString('base64');
  assert.equal((await F.verifyWitness(gw2, noExp, NOW)).status, 'INVALID');
  const shortSig = witness(); shortSig.sig = Buffer.alloc(10).toString('base64');
  assert.equal((await F.verifyWitness(gw2, shortSig, NOW)).status, 'INVALID');
  const badHeight = witness({ height: null });
  assert.equal((await F.verifyWitness(gw2, badHeight, NOW)).status, 'INVALID');
});

await t('F11 tampered witness via probeAll: blocked', async () => {
  const w = witness(); w.bestHash = 'ef'.repeat(32);
  blocked(await mockProbeAll({ wit: w }), /INVALID|signature/);
});

await t('F11 malformed/null status fields: blocked', async () => {
  blocked(await mockProbeAll({ primary: { height: null } }), /invalid status|primary/);
  blocked(await mockProbeAll({ secondary: { height: null } }), /invalid status|no VERIFIED/);
  blocked(await mockProbeAll({ primary: { bestHash: 'xyz' } }), /invalid status|primary/);
  blocked(await mockProbeAll({ primary: { genesisHash: '00'.repeat(32) } }), /genesis|primary/);
  blocked(await mockProbeAll({ primary: { genesisHash: null } }), /genesis|primary/);
  blocked(await mockProbeAll({ secondary: { genesisHash: '00'.repeat(32) } }),
    /genesis|no VERIFIED/);
  blocked(await mockProbeAll({ primary: { indexerLag: null, indexerHeight: null } }),
    /indexerLag|primary/);
  const nullSec = { ...probe('gateway2', false, 4660), height: null };
  blocked(F.crossCheck([probe('gateway1', true, 4660), nullSec]));
});

await t('F11 stale primary (gap > 5 behind verified secondary): blocked', async () => {
  const s = await mockProbeAll({ primary: { height: 4650, indexerHeight: 4650,
    bestHash: 'cd'.repeat(32) } });
  blocked(s, /primary stale/);
});

await t('F11 different heights: ancestry lookup proves or blocks', async () => {
  const secLower = { secondary: { height: 4659, indexerHeight: 4659,
      bestHash: 'cd'.repeat(32) },
    wit: witness({ height: 4659, bestHash: 'cd'.repeat(32) }) };
  const proven = await mockProbeAll({ ...secLower,
    block: { ok: true, block: { height: 4659, hash: 'cd'.repeat(32) } } });
  assert.equal(proven.blockBuyBroadcast, false, proven.label);
  blocked(await mockProbeAll({ ...secLower,
    block: { ok: true, block: { height: 4659, hash: 'ef'.repeat(32) } } }),
    /no VERIFIED/);
  blocked(await mockProbeAll({ ...secLower }), /no VERIFIED/); // /block 404
  const noAncestry = probe('gateway2', false, 4659, 'cd'.repeat(32));
  blocked(F.crossCheck([probe('gateway1', true, 4660), noAncestry]), /no VERIFIED/);
});

await t('F11 passing state re-blocks on witness expiry / stale probe', () => {
  const s = F.crossCheck([probe('gateway1', true, 4660), probe('gateway2', false, 4660)]);
  assert.equal(F.assertCanBuyBroadcast(s), true);
  assert.throws(() => F.assertCanBuyBroadcast(
    { ...s, validUntilSec: Math.floor(Date.now() / 1000) - 1 }), /expired/);
  assert.throws(() => F.assertCanBuyBroadcast(
    { ...s, checkedAtSec: Math.floor(Date.now() / 1000) - 10000 }), /stale/);
});

await t('F11 broadcast guard: Request object cannot bypass', async () => {
  let sent = 0;
  const guarded = F.installBroadcastGuard(() => { sent++; return Promise.resolve({ ok: true }); });
  globalThis.__katGatewayFailover = undefined;
  const req = new Request('https://gateway.8ie8ieengine.xyz/api/tx/broadcast',
    { method: 'POST', body: '{}' });
  assert.equal(F.isBroadcastRequest(req), true);
  const r = await guarded(req);
  assert.equal(r.status, 403); assert.equal(sent, 0);
  delete globalThis.__katGatewayFailover;
});

/* Phase A live finding: RAK /block/<h> is 404 on gateway2/3, so a
   secondary exactly one block ahead proves ancestry from the
   SIGNED witness headerHex instead (SHA256d(header) == bestHash,
   header prev-hash == primary tip). Mismatch still blocks. */
await t('F11/F22 signed-header ancestry: secondary primary+1, /block 404', async () => {
  const header = Buffer.alloc(80);
  Buffer.from(HASH, 'hex').reverse().copy(header, 4); // prev-hash, internal order
  header.writeUInt32LE(1798565200, 68);
  const secHash = createHash('sha256')
    .update(createHash('sha256').update(header).digest()).digest().reverse().toString('hex');
  const ahead = { secondary: { height: 4661, indexerHeight: 4661, bestHash: secHash },
    wit: witness({ height: 4661, bestHash: secHash, headerHex: header.toString('hex') }) };
  const s = await mockProbeAll(ahead); // block: null -> every /block lookup 404s
  assert.equal(s.blockBuyBroadcast, false, s.label);
  assert.equal(s.state, 'agree');
  const badHeader = Buffer.from(header);
  Buffer.from('cd'.repeat(32), 'hex').reverse().copy(badHeader, 4);
  const badHash = createHash('sha256')
    .update(createHash('sha256').update(badHeader).digest()).digest().reverse().toString('hex');
  blocked(await mockProbeAll({ secondary: { height: 4661, indexerHeight: 4661, bestHash: badHash },
    wit: witness({ height: 4661, bestHash: badHash, headerHex: badHeader.toString('hex') }) }),
    /no VERIFIED/);
  // Header whose SHA256d is not the signed bestHash proves nothing.
  blocked(await mockProbeAll({ secondary: { height: 4661, indexerHeight: 4661, bestHash: secHash },
    wit: witness({ height: 4661, bestHash: secHash, headerHex: '00'.repeat(80) }) }),
    /no VERIFIED/);
});

await t('F22 broadcast guard re-probes a >30s-old agreement (poll race)', async () => {
  const stale = F.crossCheck([probe('gateway1', true, 4660), probe('gateway2', false, 4660)]);
  stale.checkedAtSec = Math.floor(Date.now() / 1000) - 60; // passes assert, too old to trust
  assert.equal(F.assertCanBuyBroadcast(stale), true);
  let broadcastSent = 0, probeCalls = 0;
  const raw = (url) => {
    if (String(url).includes('/api/tx/broadcast')) {
      broadcastSent++; return Promise.resolve({ ok: true, status: 200 });
    }
    probeCalls++; // gateways now disagree/unreachable: witness 404s
    return Promise.resolve({ ok: false, status: 404,
      json: () => Promise.resolve({ ok: false }) });
  };
  const guarded = F.installBroadcastGuard(raw);
  globalThis.__katGatewayFailover = stale;
  const r = await guarded('https://gateway.8ie8ieengine.xyz/api/tx/broadcast', { method: 'POST' });
  assert.equal(r.status, 403); assert.equal(broadcastSent, 0);
  assert.ok(probeCalls > 0, 'guard must re-probe before broadcast');
  delete globalThis.__katGatewayFailover;
});

await t('F22 XHR broadcast cannot bypass the gate', async () => {
  let sent = 0;
  class FakeXHR {
    open(method, url) { this.method = method; this.url = url; }
    send() { sent++; }
  }
  F.installXhrGuard(FakeXHR);
  globalThis.__katGatewayFailover = undefined;
  const x = new FakeXHR();
  x.open('POST', 'https://gateway.8ie8ieengine.xyz/api/tx/broadcast');
  assert.throws(() => x.send(), /blocked/); assert.equal(sent, 0);
  const g = new FakeXHR();
  g.open('GET', 'https://gateway.8ie8ieengine.xyz/status'); g.send();
  assert.equal(sent, 1);
  globalThis.__katGatewayFailover = F.crossCheck(
    [probe('gateway1', true, 4660), probe('gateway2', false, 4660)]);
  const okX = new FakeXHR();
  okX.open('POST', 'https://gateway.8ie8ieengine.xyz/api/tx/broadcast'); okX.send();
  assert.equal(sent, 2);
  delete globalThis.__katGatewayFailover;
});

await t('F11 status/witness block race: one re-probe re-binds the tip', async () => {
  const secHash = 'cd'.repeat(32);
  let gw2StatusCalls = 0;
  const fetchImpl = (url) => {
    let body;
    if (url.endsWith('/witness')) body = witness({ height: 4661, bestHash: secHash });
    else if (url.startsWith('https://gateway2.')) {
      gw2StatusCalls++;
      body = gw2StatusCalls === 1 ? statusBody()
        : statusBody({ height: 4661, indexerHeight: 4661, bestHash: secHash });
    } else body = statusBody({ height: 4661, indexerHeight: 4661, bestHash: secHash });
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  };
  const s = await F.probeAll(fetchImpl, { gateways: [F.GATEWAYS[0], gw2], nowSec: NOW });
  assert.equal(gw2StatusCalls, 2);
  assert.equal(s.state, 'agree', s.label);
  assert.equal(s.blockBuyBroadcast, false);
});


/* Phase 2 Sybil/eclipse gate (fail-closed) */
await t('eclipse: 8 peers one /16 on primary blocks despite agree+witness', () => {
  const ecl = { ...DIVERSITY_OK, total: 8, inbound: 0, outbound: 8,
    distinctGroups: 1, largestGroup: 8 };
  const s = F.crossCheck([{ ...probe('gateway1', true, 4660), peerDiversity: ecl },
    probe('gateway2', false, 4660), probe('gateway3', false, 4660)]);
  assert.equal(s.blockBuyBroadcast, true);
  assert.match(s.blockReason, /eclipse check failed.*ECLIPSE-RISK/);
  assert.throws(() => F.assertCanBuyBroadcast(s), /blocked/);
});
await t('eclipse: /16-spread single ASN on all secondaries blocks', () => {
  const asn = { ...DIVERSITY_OK, total: 4, inbound: 0, outbound: 4,
    distinctGroups: 4, largestGroup: 1, asnKnown: true, distinctAsns: 1 };
  const s = F.crossCheck([probe('gateway1', true, 4660),
    { ...probe('gateway2', false, 4660), peerDiversity: asn },
    { ...probe('gateway3', false, 4660), peerDiversity: asn }]);
  assert.equal(s.blockBuyBroadcast, true);
  assert.match(s.blockReason, /one ASN/);
});
await t('eclipse: missing diversity UNKNOWN blocks (pre-v2.2 gateway)', () => {
  const p1 = probe('gateway1', true, 4660); delete p1.peerDiversity;
  const s = F.crossCheck([p1, probe('gateway2', false, 4660),
    probe('gateway3', false, 4660)]);
  assert.equal(s.blockBuyBroadcast, true);
  assert.match(s.blockReason, /UNKNOWN/);
});
await t('eclipse: forged ok verdict recomputed from numbers', () => {
  const forged = { ...DIVERSITY_OK, total: 8, inbound: 8, outbound: 0,
    distinctGroups: 1, largestGroup: 8, verdict: 'ok' };
  assert.equal(F.evaluatePeerDiversity(forged).verdict, 'eclipse-risk');
  assert.equal(F.evaluatePeerDiversity(DIVERSITY_OK).verdict, 'ok');
  assert.equal(F.evaluatePeerDiversity(null).verdict, 'unknown');
});
await t('bootstrap config: gw2/3 HTTP not P2P, DNS stub not live', () => {
  assert.equal(F.DNS_SEED_PLAN.live, false);
  for (const e of F.BOOTSTRAP_SEEDS)
    if (/gateway[23]\./.test(e.host)) assert.notEqual(e.kind, 'p2p');
  assert.equal(F.BOOTSTRAP_SEEDS.filter((e) => e.kind === 'p2p' && e.public)
    .length, 2); // name + IP of the SAME anchor
});

console.log(`gateway-failover: ${n} checks passed`);
