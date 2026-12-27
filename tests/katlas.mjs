// KATLAS tests — unlock math, inscription parsing, registry
// (src/katlas.js) plus gateway routes (tools/testnet-gateway.mjs).
// Run: node tests/katlas.mjs
import assert from 'node:assert';
import {
  KATLAS_CAP, KATLAS_LAUNCH_HEIGHT, KATLAS_GENESIS_COUNT,
  katlasPlotCoords, katlasPlotNumber, katlasRingOf, katlasRankOf,
  katlasUnlockedCount, katlasIsUnlocked, katlasUnlockHeight,
  validateKatlasBuildData, parseKatlasInscription,
  buildKatlasRegistry, katlasPlotView, katlasBuildData,
  katlasStatusView, katlasMapView, katlasOwnerPlots,
  katlasOwnerAtHeight,
} from '../src/katlas.js';
import * as gw from '../tools/testnet-gateway.mjs';

const L = KATLAS_LAUNCH_HEIGHT;

/* ---- coords ---- */
assert.deepEqual(katlasPlotCoords(0), { x: 0, y: 0 });
assert.deepEqual(katlasPlotCoords(99999999), { x: 9999, y: 9999 });
assert.deepEqual(katlasPlotCoords(49504950), { x: 4950, y: 4950 });
assert.equal(katlasPlotCoords(100000000), null);
assert.equal(katlasPlotCoords(-1), null);
assert.equal(katlasPlotNumber(4950, 4950), 49504950);
assert.equal(katlasPlotNumber(10000, 0), null);
for (const n of [0, 1, 9999, 49504950, 50495049, 99999999, 12345678]) {
  const c = katlasPlotCoords(n);
  assert.equal(katlasPlotNumber(c.x, c.y), n);
}
console.log('ok coords');

/* ---- rings ---- */
assert.equal(katlasRingOf(4950, 4950), 0);
assert.equal(katlasRingOf(5049, 5049), 0);
assert.equal(katlasRingOf(4949, 5000), 1);
assert.equal(katlasRingOf(5050, 5050), 1);
assert.equal(katlasRingOf(0, 0), 4950);
assert.equal(katlasRingOf(9999, 9999), 4950);
console.log('ok rings');

/* ---- rank: brute-force check over rings 0..3 ---- */
{
  const cells = [];
  for (let y = 4947; y <= 5052; y++) {
    for (let x = 4947; x <= 5052; x++) {
      if (katlasRingOf(x, y) > 3) continue;
      cells.push({ x, y, ring: katlasRingOf(x, y) });
    }
  }
  cells.sort((a, b) => (a.ring - b.ring) || (a.y - b.y) || (a.x - b.x));
  cells.forEach((c, i) => {
    assert.equal(katlasRankOf(katlasPlotNumber(c.x, c.y)), i,
      `rank ${c.x},${c.y}`);
  });
  // Ring sizes: ring k border = 8k + 396 (k>=1); genesis 10000.
  assert.equal(cells.filter((c) => c.ring === 0).length, 10000);
  assert.equal(cells.filter((c) => c.ring === 1).length, 404);
  assert.equal(cells.filter((c) => c.ring === 2).length, 412);
  // Last plot overall is the final rank.
  assert.equal(katlasRankOf(99999999), KATLAS_CAP - 1);
  // Plot (0,9999): ring 4950, bottom row, first cell of that row:
  // rank = (100+2*4949)^2 + side + 2*(side-2) where side=10000.
  const side = 10000;
  assert.equal(katlasRankOf(katlasPlotNumber(0, 9999)),
    9998 * 9998 + side + 2 * (side - 2));
}
console.log('ok rank closed form vs brute force');

/* ---- unlock schedule ---- */
assert.equal(katlasUnlockedCount(L - 1), 0);
assert.equal(katlasUnlockedCount(L), KATLAS_GENESIS_COUNT);
assert.equal(katlasUnlockedCount(L + 1), 10100);
assert.equal(katlasUnlockedCount(L + 999900), KATLAS_CAP);
assert.equal(katlasUnlockedCount(L + 999901), KATLAS_CAP);
assert.equal(katlasUnlockedCount(L + 10000000), KATLAS_CAP);
// Genesis plots unlock at launch, ring-1 first plot at L+1
// only once its rank is reached: rank 10000 -> L+1.
const genesisPlot = katlasPlotNumber(5000, 5000);
assert.equal(katlasIsUnlocked(genesisPlot, L), true);
assert.equal(katlasIsUnlocked(genesisPlot, L - 1), false);
assert.equal(katlasUnlockHeight(genesisPlot), L);
const ring1First = katlasPlotNumber(4949, 4949); // ring1, y0 row, x0
assert.equal(katlasRankOf(ring1First), 10000);
assert.equal(katlasUnlockHeight(ring1First), L + 1);
assert.equal(katlasIsUnlocked(ring1First, L), false);
assert.equal(katlasIsUnlocked(ring1First, L + 1), true);
// Last plot unlocks exactly at launch + 999,900.
assert.equal(katlasUnlockHeight(99999999), L + 999900);
assert.equal(katlasIsUnlocked(99999999, L + 999899), false);
assert.equal(katlasIsUnlocked(99999999, L + 999900), true);
// Monotonic: unlocked count never decreases, ranks unique-ish spot check.
let prev = 0;
for (const h of [L, L + 10, L + 1000, L + 500000, L + 999900]) {
  const c = katlasUnlockedCount(h);
  assert.ok(c >= prev && c <= KATLAS_CAP);
  prev = c;
}
console.log('ok unlock schedule (genesis 10000, +100/block, full at +999900)');

/* ---- build data validation ---- */
assert.deepEqual(validateKatlasBuildData([[0, 0, 0, 1], [31, 63, 31, 24]]),
  [[0, 0, 0, 1], [31, 63, 31, 24]]);
assert.deepEqual(validateKatlasBuildData([[1, 2, 3, 5], [1, 2, 3, 6]]),
  [[1, 2, 3, 6]], 'duplicate coord: last wins');
assert.equal(validateKatlasBuildData([[32, 0, 0, 1]]), null);
assert.equal(validateKatlasBuildData([[0, 64, 0, 1]]), null);
assert.equal(validateKatlasBuildData([[0, 0, 32, 1]]), null);
assert.equal(validateKatlasBuildData([[0, 0, 0, 0]]), null);
assert.deepEqual(validateKatlasBuildData([[0, 0, 0, 25]]), [[0, 0, 0, 25]]); // block 25 = Water (palette extended 2026-12-26, build editor)
assert.equal(validateKatlasBuildData([[0, 0, 0, 26]]), null);
assert.equal(validateKatlasBuildData([[0, 0, 0]]), null);
assert.equal(validateKatlasBuildData('nope'), null);
assert.deepEqual(validateKatlasBuildData([]), []);
console.log('ok build data validation');

/* ---- inscription parsing ---- */
const J = (o) => JSON.stringify(o);
assert.deepEqual(
  parseKatlasInscription('application/json', J({ p: 'katlas', op: 'claim', plot: 42 })),
  { op: 'claim', plot: 42 });
assert.deepEqual(
  parseKatlasInscription('text/plain;charset=utf-8', J({ p: 'katlas', op: 'claim', plot: 42 })),
  { op: 'claim', plot: 42 });
assert.equal(parseKatlasInscription('application/json',
  J({ p: 'katlas', op: 'claim', plot: 100000000 })), null, 'cap');
assert.equal(parseKatlasInscription('application/json',
  J({ p: 'katlas', op: 'claim', plot: -1 })), null);
assert.equal(parseKatlasInscription('application/json',
  J({ p: 'katlas', op: 'claim', plot: 1.5 })), null);
assert.equal(parseKatlasInscription('application/json',
  J({ p: 'katlas', op: 'claim', plot: 42, extra: 1 })), null,
  'unknown key rejects');
assert.equal(parseKatlasInscription('application/json',
  J({ p: 'kat-domain', op: 'claim', plot: 42 })), null);
assert.equal(parseKatlasInscription('text/html',
  J({ p: 'katlas', op: 'claim', plot: 42 })), null);
assert.equal(parseKatlasInscription('application/json', 'not json'), null);
const build = parseKatlasInscription('application/json',
  J({ p: 'katlas', op: 'build', plot: 42, v: 2, data: [[0, 0, 0, 13]] }));
assert.equal(build.op, 'build');
assert.equal(build.v, 2);
assert.deepEqual(build.data, [[0, 0, 0, 13]]);
assert.equal(parseKatlasInscription('application/json',
  J({ p: 'katlas', op: 'build', plot: 42, v: 0, data: [] })), null);
assert.equal(parseKatlasInscription('application/json',
  J({ p: 'katlas', op: 'build', plot: 42, v: 1, data: [[0, 0, 0, 99]] })), null);
assert.equal(parseKatlasInscription('application/json',
  J({ p: 'katlas', op: 'build', plot: 42, v: 1,
    data: Array.from({ length: 9000 }, () => [0, 0, 0, 1]) })), null,
  'oversized payload rejects');
console.log('ok inscription parsing');

/* ---- registry: first claim wins, builds owner-only ---- */
const OWNER = 'tkat1p' + 'q'.repeat(58);
const OWNER2 = 'tkat1p' + 'p'.repeat(58);
const STRANGER = 'tkat1p' + 'r'.repeat(58);
let seq = 0;
function insc(content, owner, creator = owner) {
  const n = seq++;
  return {
    id: 'tx' + n + 'i0', number: n, inscriptionNumber: n,
    height: L + 1 + n, contentType: 'application/json',
    content: Buffer.from(typeof content === 'string' ? content : J(content)),
    sha256: 'sha' + n, owner, creator,
    burned: false, lostToFee: false, unbound: false, delegate: null,
  };
}
const P = katlasPlotNumber(5000, 5000); // genesis plot
const claimA = insc({ p: 'katlas', op: 'claim', plot: P }, OWNER);
const claimDup = insc({ p: 'katlas', op: 'claim', plot: P }, STRANGER);
const buildStranger = insc({ p: 'katlas', op: 'build', plot: P, v: 1, data: [[1, 1, 1, 13]] }, STRANGER);
const buildV1 = insc({ p: 'katlas', op: 'build', plot: P, v: 1, data: [[0, 0, 0, 3]] }, OWNER);
const buildV2 = insc({ p: 'katlas', op: 'build', plot: P, v: 2, data: [[0, 0, 0, 3], [1, 0, 0, 13]] }, OWNER);
const buildUnclaimed = insc({ p: 'katlas', op: 'build', plot: 7, v: 1, data: [] }, OWNER);
const reg = buildKatlasRegistry(
  [claimA, claimDup, buildStranger, buildV1, buildV2, buildUnclaimed]);
{
  const v = katlasPlotView(reg, P, { indexerHeight: L + 10 });
  assert.equal(v.status, 'claimed');
  assert.equal(v.owner, OWNER);
  assert.equal(v.duplicateCount, 1);
  assert.equal(v.build.version, 2, 'latest valid build wins');
  assert.equal(v.build.blocks, 2);
  assert.equal(v.buildHistory.length, 2,
    'stranger build excluded, owner builds only');
  assert.deepEqual(katlasBuildData(reg, P).data,
    [[0, 0, 0, 3], [1, 0, 0, 13]]);
  const s = katlasStatusView(reg, { indexerHeight: L + 10 });
  assert.equal(s.claimedCount, 1);
  assert.equal(s.buildCount, 2);
  assert.equal(s.unlockedCount, 11000);
  const unbuilt = katlasPlotView(reg, 7, { indexerHeight: L + 10 });
  assert.equal(unbuilt.status, 'locked', 'plot 7 is far-ring, locked');
  assert.equal(unbuilt.build, null);
}
/* ---- owner lineage resolution ---- */
{
  const noHist = { ownerHistory: undefined };
  assert.equal(katlasOwnerAtHeight(noHist, 100), undefined,
    'no lineage recorded -> undefined (caller falls back)');
  assert.equal(katlasOwnerAtHeight({}, 100), undefined);
  assert.equal(katlasOwnerAtHeight({ ownerHistory: [] }, 100), undefined);
  const hist = { ownerHistory: [
    { height: 10, owner: OWNER }, { height: 20, owner: OWNER2 },
    { height: 30, owner: null }] };
  assert.equal(katlasOwnerAtHeight(hist, 9), null,
    'before the first point: nobody owned it yet');
  assert.equal(katlasOwnerAtHeight(hist, 10), OWNER);
  assert.equal(katlasOwnerAtHeight(hist, 19), OWNER);
  assert.equal(katlasOwnerAtHeight(hist, 20), OWNER2);
  assert.equal(katlasOwnerAtHeight(hist, 29), OWNER2);
  assert.equal(katlasOwnerAtHeight(hist, 30), null,
    'burn/lost point: owner null from that height');
  assert.equal(katlasOwnerAtHeight(hist, 99), null);
  console.log('ok owner-at-height resolution');
}
// Transfer (2026-12-26 19:18 rule — builds travel with the
// plot): the claim's lineage says OWNER held it from its claim
// height (L+1) until the transfer at L+6, OWNER2 from L+6.
// OWNER's v1/v2 (inscribed while OWNER held it) STAY on the
// plot under OWNER2; OWNER2's v3 continues the chain; a build
// by OWNER2 inscribed BEFORE the transfer (L+5, still OWNER's
// window) never attaches; OWNER's v4 after the transfer is
// rejected — the ex-owner can no longer build there.
claimA.owner = OWNER2;
claimA.ownerHistory = [
  { height: claimA.height, owner: OWNER },
  { height: L + 6, owner: OWNER2 }];
const buildNewOwner = insc({ p: 'katlas', op: 'build', plot: P, v: 3, data: [[2, 2, 2, 15]] }, OWNER2);
const buildOldOwner = insc({ p: 'katlas', op: 'build', plot: P, v: 4, data: [[3, 3, 3, 15]] }, OWNER);
const buildTooEarly = { ...insc({ p: 'katlas', op: 'build', plot: P, v: 3, data: [[4, 4, 4, 15]] }, OWNER2),
  id: 'txTooEarlyi0', height: L + 5 };
const reg2 = buildKatlasRegistry(
  [claimA, claimDup, buildV1, buildV2, buildNewOwner, buildOldOwner,
    buildTooEarly]);
{
  const v = katlasPlotView(reg2, P, { indexerHeight: L + 10 });
  assert.equal(v.owner, OWNER2);
  assert.equal(v.build.version, 3,
    'new owner continues the chain: v3 is current');
  assert.deepEqual(v.buildHistory.map((b) => b.version), [1, 2, 3],
    'seller versions stay in history under the buyer');
  assert.deepEqual(katlasBuildData(reg2, P).data, [[2, 2, 2, 15]],
    'current build data is the buyer\'s v3');
}
/* Fallback: the SAME transfer with NO lineage on the record
 * (an index predating ownerHistory) keeps the pre-change rule —
 * creator == live owner — so builds never silently vanish on a
 * stale index: only the new owner's v3 attaches. */
{
  const claimNoHist = { ...claimA };
  delete claimNoHist.ownerHistory;
  const regFb = buildKatlasRegistry(
    [claimNoHist, claimDup, buildV1, buildV2, buildNewOwner,
      buildOldOwner]);
  const v = katlasPlotView(regFb, P, { indexerHeight: L + 10 });
  assert.equal(v.owner, OWNER2);
  assert.equal(v.build.version, 3);
  assert.equal(v.buildHistory.length, 1,
    'no lineage -> pre-change fallback rule');
}
// Map + owner views.
{
  const m = katlasMapView(reg, { x0: 4990, y0: 4990, x1: 5010, y1: 5010 },
    { indexerHeight: L });
  assert.equal(m.claimedInRect, 1);
  assert.equal(m.plots[0].plot, P);
  // claimA was transferred to OWNER2 above; ownership is read
  // live from the inscription record, so the owner view follows.
  const o = katlasOwnerPlots(reg, OWNER2, { indexerHeight: L });
  assert.equal(o.plotCount, 1);
  assert.equal(katlasOwnerPlots(reg, OWNER).plotCount, 0);
  assert.equal(katlasOwnerPlots(reg, STRANGER).plotCount, 0);
}
// Burned canonical: owner null, never re-claimable, builds hidden.
{
  const burnedClaim = { ...claimA, burned: true };
  const reg3 = buildKatlasRegistry([burnedClaim, buildV1]);
  const v = katlasPlotView(reg3, P, { indexerHeight: L });
  assert.equal(v.status, 'burned');
  assert.equal(v.owner, null);
  assert.equal(v.build, null);
}
console.log('ok registry (first-wins, owner-only builds, transfer, burn)');

/* ---- validated model: unlock-at-claim-height + pending ---- */
{
  // Ring-1 first plot (4949,4949): rank 10000, unlocks at L+1.
  const R1 = katlasPlotNumber(4949, 4949);
  const earlyClaim = insc({ p: 'katlas', op: 'claim', plot: R1 }, STRANGER);
  earlyClaim.height = L; // at L only genesis (rank < 10000) is open
  const validClaim = insc({ p: 'katlas', op: 'claim', plot: R1 }, OWNER);
  validClaim.height = L + 1;
  const regV = buildKatlasRegistry([earlyClaim, validClaim]);
  const v = katlasPlotView(regV, R1, { indexerHeight: L + 10 });
  assert.equal(v.status, 'claimed');
  assert.equal(v.owner, OWNER,
    'too-early claim is rejected; the first VALID claim wins');
  assert.equal(v.claimInscriptionId, validClaim.id);
  assert.equal(regV.rejectedClaims.length, 1);
  assert.equal(regV.rejectedClaims[0].reason, 'plot-locked-at-claim-height');
  assert.equal(regV.rejectedClaims[0].unlockHeight, L + 1);
  const s = katlasStatusView(regV, { indexerHeight: L + 10 });
  assert.equal(s.rejectedClaimCount, 1);
  assert.equal(s.claimedCount, 1);

  // Unconfirmed (mempool) claim: PENDING, never claimed.
  const pendClaim = insc({ p: 'katlas', op: 'claim', plot: P }, OWNER2);
  pendClaim.height = null;
  const pendBuild = insc({ p: 'katlas', op: 'build', plot: P, v: 9, data: [[0, 0, 0, 13]] }, OWNER2);
  pendBuild.height = null;
  const regP = buildKatlasRegistry([pendClaim, pendBuild]);
  const pv = katlasPlotView(regP, P, { indexerHeight: L + 10 });
  assert.equal(pv.status, 'pending', 'unconfirmed claim shows pending');
  assert.equal(pv.owner, null, 'pending is not ownership');
  assert.equal(pv.pendingOwner, OWNER2);
  assert.equal(pv.pendingInscriptionId, pendClaim.id);
  assert.equal(pv.build, null, 'unconfirmed build does not apply');
  const ps = katlasStatusView(regP, { indexerHeight: L + 10 });
  assert.equal(ps.claimedCount, 0);
  assert.equal(ps.pendingClaimCount, 1);
  assert.equal(ps.pendingBuildCount, 1);
  const pm = katlasMapView(regP, { x0: 4990, y0: 4990, x1: 5010, y1: 5010 },
    { indexerHeight: L + 10 });
  assert.equal(pm.claimedInRect, 0);
  assert.equal(pm.pendingInRect, 1);
  assert.equal(pm.plots[0].status, 'pending');
  // Once the same claim confirms at a valid height, it claims.
  pendClaim.height = L + 2;
  const regC = buildKatlasRegistry([pendClaim]);
  assert.equal(katlasPlotView(regC, P, { indexerHeight: L + 10 }).status,
    'claimed');
  // Coverage passthrough.
  const cs = katlasStatusView(regC, { indexerHeight: L + 10,
    coverage: { scanned: 42, total: 50, throughHeight: L + 9 } });
  assert.deepEqual(cs.coverage, { inscriptionsScanned: 42,
    inscriptionsTotal: 50, throughHeight: L + 9 });
}
console.log('ok validated model (locked-at-height rejected, mempool pending, coverage)');

/* ---- gateway HTTP routes ---- */
{
  const idx = new gw.BlockIndexer(async () => { throw new Error('no rpc'); });
  let n = 0;
  const add = (content, owner) => {
    const rec = {
      id: 'gtx' + n + 'i0', number: n, inscriptionNumber: n,
      height: L + 1 + n, contentType: 'application/json',
      content: Buffer.from(J(content)), sha256: 'gsha' + n,
      owner, creator: owner, burned: false, lostToFee: false,
      unbound: false, delegate: null, location: null, index: 0,
      txid: 'gtx' + n, size: 10, contentOversized: false,
      pointer: null, parents: [], metaprotocol: null, metadata: null,
    };
    n++;
    idx.inscriptions.set(rec.id, rec);
    return rec;
  };
  const gwClaim = add({ p: 'katlas', op: 'claim', plot: P }, OWNER);
  add({ p: 'katlas', op: 'build', plot: P, v: 1, data: [[0, 0, 0, 13], [1, 0, 0, 15]] }, OWNER);
  idx.height = L + 5;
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
    origins: gw.parseOrigins(undefined, false), rateLimit: 1000,
    trustCfIp: false, publicTunnel: false,
    faucetUrl: 'http://127.0.0.1:18781', faucetEnabled: false,
    faucetClaimRate: 5, pollMs: 60000, maxBlocks: 20000,
    broadcastRate: 10, broadcastMaxBytes: 200000, broadcastEnabled: false,
    marketsStorePath: 'off',
  };
  const server = gw.createGateway(cfg, { rpc, indexer: idx });
  const addr = await server.start();
  const base = `http://127.0.0.1:${addr.port}`;
  try {
    let j = await (await fetch(base + '/katlas/status')).json();
    assert.equal(j.ok, true);
    assert.equal(j.claimedCount, 1);
    assert.equal(j.unlockedCount, 10500);
    assert.equal(j.launchHeight, L);
    j = await (await fetch(base + '/katlas/plot/' + P)).json();
    assert.equal(j.status, 'claimed');
    assert.equal(j.owner, OWNER);
    assert.equal(j.build.version, 1);
    j = await (await fetch(base + '/katlas/build/' + P)).json();
    assert.equal(j.version, 1);
    assert.deepEqual(j.data, [[0, 0, 0, 13], [1, 0, 0, 15]]);

    j = await (await fetch(base + '/katlas/plot/7')).json();
    assert.equal(j.status, 'locked');
    /* Plot 630007 (Ivan's example): x=7, y=63 — real computed
     * data from the validated model, not an error. */
    j = await (await fetch(base + '/katlas/plot/630007')).json();
    assert.equal(j.ok, true);
    assert.equal(j.plot, 630007);
    assert.equal(j.x, 7); assert.equal(j.y, 63);
    assert.equal(j.status, 'locked');
    assert.equal(j.unlockHeight, katlasUnlockHeight(630007));
    assert.equal(j.owner, null);
    /* District route: same validated pass as parcels. */
    j = await (await fetch(base + '/katlas/district/0/0')).json();
    assert.equal(j.ok, true);
    assert.equal(j.name, 'Genesis District');
    assert.equal(j.totalPlots, 10000);
    assert.equal(j.claimedCount, 1);
    assert.equal(j.unlockedCount, 10000);
    j = await (await fetch(base + '/katlas/district/-1/0')).json();
    assert.equal(j.name, 'District -1, 0');
    assert.equal(j.claimedCount, 0);
    assert.equal(j.unlockedCount, 100,
      'ring-1 west column unlocked by L+5');
    let rd = await fetch(base + '/katlas/district/99/0');
    assert.equal(rd.status, 400);
    rd = await fetch(base + '/katlas/district/a/0');
    assert.equal(rd.status, 400);
    console.log('ok HTTP /katlas/district + plot-by-number 630007');
    let r = await fetch(base + '/katlas/plot/100000000');
    assert.equal(r.status, 400);
    r = await fetch(base + '/katlas/plot/abc');
    assert.equal(r.status, 400);
    j = await (await fetch(base +
      '/katlas/map?x0=4990&y0=4990&x1=5010&y1=5010')).json();
    assert.equal(j.claimedInRect, 1);
    j = await (await fetch(base + '/katlas/owner/' + OWNER)).json();
    assert.equal(j.plotCount, 1);
    r = await fetch(base + '/katlas/owner/nope!');
    assert.equal(r.status, 400);
    console.log('ok HTTP /katlas routes');

    /* Buildings travel (2026-12-26 19:18): OWNER adds v2, then
     * the claim moves to OWNER2 (lineage recorded). The plot
     * view must show OWNER2 with BOTH versions attached. */
    add({ p: 'katlas', op: 'build', plot: P, v: 2, data: [[2, 0, 0, 15]] }, OWNER);
    gwClaim.ownerHistory = [
      { height: gwClaim.height, owner: OWNER },
      { height: L + 4, owner: OWNER2 }];
    gwClaim.owner = OWNER2;
    j = await (await fetch(base + '/katlas/plot/' + P)).json();
    assert.equal(j.owner, OWNER2);
    assert.equal(j.build.version, 2,
      'previous owner\'s builds travel with the plot');
    assert.deepEqual(j.buildHistory.map((b) => b.version), [1, 2]);
    j = await (await fetch(base + '/katlas/owner/' + OWNER2)).json();
    assert.equal(j.plotCount, 1);
    assert.equal(j.plots[0].build.version, 2,
      'owner view renders the travelled build under the buyer');
    console.log('ok HTTP buildings travel with the plot');

    /* ---- presence (Visiting v1): signed-only relay. The old
     * anonymous P5 stub is gone: nobody appears without a
     * wallet-signed join (full story in tests/katlas-presence.mjs
     * + tools/katlas-presence-gateway.test.mjs). ---- */
    const ORIGIN = { origin: 'https://8ie8ieengine.xyz' };
    let r2 = await fetch(base + '/katlas/presence', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...ORIGIN },
      body: JSON.stringify({ plot: P, id: 'visitor1', name: 'guest', x: 1, y: 0, z: 2 }),
    });
    assert.equal(r2.status, 404,
      'anonymous presence POST no longer relays anyone');
    const FORGE_ADDR = 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';
    const SESS_ADDR = 'tkat1prvfjsf0hz4xg5g4ghkgzeq5z4ye7agc4yfpkeu4rnp8ll76gv87qy3kcnh';
    const joinTs = Date.now();
    const joinMsg = ['KATLAS PRESENCE JOIN v1', 'chain:kat-testnet',
      'character:' + 'a'.repeat(64) + 'i0', 'address:' + FORGE_ADDR,
      'session:' + SESS_ADDR, 'ts:' + joinTs].join('\n');
    r2 = await fetch(base + '/katlas/presence/join', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...ORIGIN },
      body: JSON.stringify({ characterId: 'a'.repeat(64) + 'i0',
        address: FORGE_ADDR, sessionAddress: SESS_ADDR, ts: joinTs,
        message: joinMsg, signatureHex: '00'.repeat(64) }),
    });
    assert.equal(r2.status, 404,
      'forged join refused (character unknown to this index; '
      + 'the 403 bad-signature path is covered in '
      + 'tools/katlas-presence-gateway.test.mjs)');
    j = await (await fetch(base + '/katlas/presence?plot=' + P,
      { headers: ORIGIN })).json();
    assert.equal(j.ok, true);
    assert.equal(j.visitors.length, 0, 'no fake citizens');
    assert.equal(j.citizens.length, 0);
    assert.match(j.note, /not on-chain/);
    j = await (await fetch(base + '/katlas/presence/city',
      { headers: ORIGIN })).json();
    assert.equal(j.available, true);
    assert.equal(j.citizensHere, 0);
    r2 = await fetch(base + '/katlas/presence?plot=100000000',
      { headers: ORIGIN });
    assert.equal(r2.status, 400);
    console.log('ok HTTP /katlas/presence signed relay surface');
  } finally {
    await server.stop();
  }
}
console.log('PASS katlas');
