// Rune indexer tests — synthetic blocks through BOTH gateway
// copies (portal tools + v32 desktop) so they cannot drift,
// plus HTTP routes and journal persistence/restart/reorg.
// Run: node tests/rune-indexer.mjs
import assert from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as portal from '../tools/testnet-gateway.mjs';
import * as desktop from '../../rtbnxh-chain/kat-desktop-seed/KAT-TESTNET-APP-v32/gateway/testnet-gateway.mjs';
import { encodeRunestoneHex } from '../src/runestone.js';
import { RuneIndexer } from '../src/rune-indexer.js';

const A = 'tkat1p' + 'q'.repeat(58);
const B = 'tkat1p' + 'p'.repeat(58);
const C = 'tkat1p' + 'z'.repeat(58);
const FEE = 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';
const TR = '5120' + '22'.repeat(32);
const txid = (c) => c.repeat(64);
const out = (sat, address, hex = TR) => ({
  value: sat / 1e8,
  scriptPubKey: { address, type: address ? 'witness_v1_taproot' : 'nulldata', hex },
});
const rsOut = (rs) => out(0, null, encodeRunestoneHex(rs));
const hash = (n, fork = 'a') => fork.repeat(63) + n.toString(16);
function block(height, txs, fork = 'a') {
  return { height, hash: hash(height, fork),
    previousblockhash: height ? hash(height - 1, fork) : null,
    time: 1700000000 + height, size: 1000, tx: txs };
}
const coinbase = (id, addr) => ({ txid: id, vin: [{ coinbase: '00' }],
  vout: [out(1237500000, addr)] });

// etch at 1:0 premine 1000 (400 edict + 600 pointer -> A),
// terms amount 100 cap 2, mint opens offset 1 (height 2)
const etchTx = { txid: txid('1'), vin: [{ txid: txid('0'), vout: 0 }],
  vout: [rsOut({ etching: { rune: 'KILLAHAUDIOTOOLS', divisibility: 2,
      spacers: 0b10000100000, symbol: 'K', premine: 1000n,
      terms: { amount: 100n, cap: 2n, offsetStart: 1n } },
    pointer: 1, edicts: [{ id: '0:0', amount: 400n, output: 1 }] }),
    out(330, A), out(2500000000, FEE)] }; // 25 KAT etch fee output
const mintTx = (id) => ({ txid: id, vin: [{ txid: txid('f'), vout: 0 }],
  vout: [rsOut({ mint: '1:0' }), out(330, B)] });
const blocks = [
  block(0, [coinbase(txid('0'), A)]),
  block(1, [etchTx]),
  block(2, [mintTx(txid('2'))]),                    // B +100
  block(3, [{ txid: txid('3'), vin: [{ txid: txid('1'), vout: 1 }],
    vout: [rsOut({ pointer: 2,
      edicts: [{ id: '1:0', amount: 250n, output: 1 }] }),
      out(330, C), out(330, A)] }]),                // C 250, A 750
  block(4, [{ txid: txid('4'), vin: [{ txid: txid('3'), vout: 1 }],
    vout: [{ value: 0, scriptPubKey: { type: 'nulldata',
      hex: '6a5d021801' } }, out(330, C)] }]),      // cenotaph burns 250
  block(5, [mintTx(txid('5'))]),                    // B +100 (cap hit)
  block(6, [mintTx(txid('6'))]),                    // over cap: no mint
];

function scenario(name, gw, opts = {}) {
  const ix = new gw.BlockIndexer(async () => { throw new Error('no rpc'); },
    opts);
  for (const b of blocks) ix.applyBlock(b);
  const ri = ix.runeIndexer;
  const rune = ri.getRune('1:0');
  assert.equal(rune.name, 'KILLAHAUDIOTOOLS', name);
  assert.equal(rune.spacedName, 'KILLAH•AUDIO•TOOLS', name);
  assert.equal(rune.premine, '1000');
  assert.equal(rune.mints, '2', name + ' cap enforced');
  assert.equal(rune.supply, '1200');
  assert.equal(rune.maxSupply, '1200');
  assert.equal(rune.burned, '250', name + ' cenotaph burn');
  assert.equal(rune.terms.mintStart, 2);
  assert.equal(rune.terms.mintable, false, 'cap reached');
  assert.equal(ri.getRune('killah•audio•tools').id, '1:0', 'name lookup');
  const bal = (addr) => ri.addressRunes(addr).runeBalances[0]?.amount;
  assert.equal(bal(A), '750', name + ' A');
  assert.equal(bal(B), '200', name + ' B');
  assert.equal(bal(C), undefined, name + ' C burned');
  assert.equal(ix.addressView(A).runeBalances[0].displayAmount, '7.50');
  assert.equal(ix.addressView(FEE).balanceSat, 2500000000,
    'etch fee output is plain KAT, no runes');
  assert.equal(ix.addressView(FEE).runeBalances.length, 0);
  // etchedRunes: etcher derived first-input (coinbase UTXO of A
  // funded the etch); fee recipient etched nothing.
  const etched = ix.addressView(A).etchedRunes;
  assert.equal(etched.length, 1, name + ' etchedRunes');
  assert.equal(etched[0].id, '1:0');
  assert.equal(etched[0].spacedName, 'KILLAH•AUDIO•TOOLS');
  assert.equal(etched[0].etcher, A);
  assert.equal(etched[0].etcherSource, 'first-input');
  assert.equal(rune.etcher, A, name + ' runeView etcher');
  assert.equal(ix.addressView(FEE).etchedRunes.length, 0);
  assert.equal(ri.addressRunes(A).etchedRunes[0].id, '1:0');
  // activity types, newest first
  const act = (addr) => ix.addressView(addr).activity;
  const byTx = (addr, id) => act(addr).find((e) => e.txid === id);
  assert.equal(byTx(A, txid('1')).type, 'etch', name + ' act etch');
  assert.equal(byTx(A, txid('1')).runeId, '1:0');
  assert.equal(byTx(A, txid('0')).type, 'coinbase', name + ' act coinbase');
  assert.equal(byTx(A, txid('3')).type, 'transfer', name + ' act transfer');
  assert.equal(byTx(B, txid('2')).type, 'mint', name + ' act mint');
  assert.equal(byTx(B, txid('2')).runeAmount, '100');
  assert.equal(byTx(B, txid('5')).type, 'mint', name + ' act mint2');
  assert.equal(byTx(B, txid('6')).type, 'transfer',
    name + ' over-cap mint attempt is NOT labelled mint');
  assert.equal(byTx(C, txid('4')).type, 'burn', name + ' act burn');
  assert.equal(byTx(C, txid('4')).runeAmount, '250');
  assert.equal(byTx(FEE, txid('1')).type, 'transfer', name + ' fee transfer');
  console.log('ok', name, 'etch->mint->transfer->burn');
  return ix;
}
scenario('portal', portal);
scenario('desktop-v32', desktop);

// --- direct indexer: split rule, duplicate etch, reserved, pointer burn ---
{
  const ri = new RuneIndexer();
  const etch = { txid: txid('a'), vin: [{ coinbase: '00' }],
    vout: [rsOut({ etching: { rune: 'SPLIT', premine: 101n },
      edicts: [{ id: '0:0', amount: 0n, output: 4 }] }),
      out(330, A), out(330, B), out(330, C)] };
  ri.applyBlock(block(0, [coinbase(txid('0'), A)]));
  ri.applyBlock(block(1, [etch])); // 101 split 3 ways: 34/34/33
  const bal = (addr) => ri.addressRunes(addr).runeBalances[0]?.amount;
  assert.equal(bal(A), '34'); assert.equal(bal(B), '34');
  assert.equal(bal(C), '33');
  // duplicate name etch ignored (no premine, no second entry)
  ri.applyBlock(block(2, [{ txid: txid('b'), vin: [{ coinbase: '00' }],
    vout: [rsOut({ etching: { rune: 'SPLIT', premine: 999n } }),
      out(330, A)] }]));
  assert.equal(ri.runeCount, 1);
  assert.equal(bal(A), '34');
  // omitted rune -> reserved name entry; pointer to OP_RETURN burns
  ri.applyBlock(block(3, [{ txid: txid('c'), vin: [{ txid: txid('a'), vout: 1 }],
    vout: [rsOut({ etching: { premine: 5n }, pointer: 0 }), out(330, A)] }]));
  assert.equal(ri.runeCount, 2);
  // listRunes latest first: reserved etched height 3 before
  // SPLIT height 1, even though SPLIT has the lower number.
  assert.deepEqual(ri.listRunes().map((r) => r.number), [1, 0],
    'listRunes height desc');
  const reserved = ri.listRunes()[0];
  assert.ok(reserved.name.length >= 27, 'reserved name: ' + reserved.name);
  assert.equal(reserved.burned, '5', 'premine to OP_RETURN pointer burns');
  assert.equal(ri.getRune('SPLIT').burned, '34',
    'unallocated input to OP_RETURN pointer burns');
  console.log('ok split/duplicate/reserved/pointer-burn');
}

// --- listRunes latest-first (height desc, number desc) ---
{
  const ri = new RuneIndexer();
  const etch = (id, name, premine = 10n) => ({ txid: id,
    vin: [{ coinbase: '00' }],
    vout: [rsOut({ etching: { rune: name, premine } }), out(330, A)] });
  ri.applyBlock(block(0, [coinbase(txid('0'), A)]));
  ri.applyBlock(block(1, [etch(txid('a'), 'ALPHA')]));   // number 0
  ri.applyBlock(block(2, [etch(txid('b'), 'BETA')]));    // number 1
  ri.applyBlock(block(3, [etch(txid('c'), 'GAMMA'),      // number 2
    etch(txid('d'), 'DELTA')]));                         // number 3, same block
  const listed = ri.listRunes();
  assert.deepEqual(listed.map((r) => r.name),
    ['DELTA', 'GAMMA', 'BETA', 'ALPHA'], 'latest first');
  assert.deepEqual(listed.map((r) => r.number), [3, 2, 1, 0]);
  assert.deepEqual(listed.map((r) => r.height), [3, 3, 2, 1]);
  assert.deepEqual(listed.map((r) => r.lastActivityHeight), [3, 3, 2, 1],
    'lastActivityHeight starts at etch height');
  // Transfer ALPHA at height 4: lastActivityHeight moves, but
  // list order stays etch-height order (not activity order).
  ri.applyBlock(block(4, [{ txid: txid('e'),
    vin: [{ txid: txid('a'), vout: 1 }], vout: [out(330, B)] }]));
  assert.equal(ri.getRune('ALPHA').lastActivityHeight, 4);
  assert.equal(ri.getRune('ALPHA').height, 1, 'etch height unchanged');
  assert.deepEqual(ri.listRunes().map((r) => r.name),
    ['DELTA', 'GAMMA', 'BETA', 'ALPHA']);
  console.log('ok listRunes latest-first + lastActivityHeight');
}

// --- persistence: restart rescan skips, reorg truncates journal ---
{
  const dir = mkdtempSync(join(tmpdir(), 'kat-rune-'));
  const path = join(dir, 'rune-index.jsonl');
  const first = scenario('persist-first', portal, { runeIndexPath: path });
  assert.equal(first.runeIndexer.persistenceError, null);
  assert.equal(readFileSync(path, 'utf8').trim().split('\n').length, 7);
  // restart: new indexer, journal loaded, rescan same blocks
  const second = scenario('persist-restart', portal, { runeIndexPath: path });
  assert.equal(second.runeIndexer.height, 6);
  assert.equal(readFileSync(path, 'utf8').trim().split('\n').length, 7,
    'rescan did not double-append');
  // reorg: fork block at height 6 (no mint tx), then check rollback
  const ix = new portal.BlockIndexer(async () => {}, { runeIndexPath: path });
  for (const b of blocks.slice(0, 6)) ix.applyBlock(b);
  const fork6 = { ...block(6, [coinbase(txid('9'), A)]),
    previousblockhash: hash(5) };
  ix.applyBlock(fork6); // height 6 hash differs from journal -> truncate+apply
  assert.equal(ix.runeIndexer.getRune('1:0').mints, '2');
  const lines = readFileSync(path, 'utf8').trim().split('\n')
    .map((l) => JSON.parse(l));
  assert.equal(lines.length, 7);
  assert.equal(lines[6].hash, fork6.hash, 'journal truncated to fork');
  console.log('ok persistence restart + reorg truncation');
}

// --- HTTP routes + origin gate (portal copy) ---
{
  const rpc = async (method, params = []) => {
    if (method === 'getblockchaininfo') {
      return { chain: 'test', blocks: 6, headers: 6,
        bestblockhash: hash(6), initialblockdownload: false };
    }
    if (method === 'getblockhash') return hash(params[0]);
    if (method === 'getblock') return blocks.find((b) => b.hash === params[0]);
    if (method === 'getmempoolinfo') return { size: 0, bytes: 0 };
    if (method === 'getnetworkinfo') return { connections: 1 };
    throw new Error('unexpected rpc ' + method);
  };
  const cfg = portal.configFromEnv({ KAT_GATEWAY_PORT: '0',
    KAT_RUNE_INDEX_PATH: 'off' });
  const gw = portal.createGateway(cfg, { rpc });
  const addr = await gw.start();
  const base = 'http://127.0.0.1:' + addr.port;
  const good = { origin: 'https://8ie8ieengine.xyz' };
  try {
    let r = await fetch(base + '/runes', { headers: good });
    assert.equal(r.status, 200);
    let j = await r.json();
    assert.equal(j.runeCount, 1);
    assert.equal(j.runes[0].id, '1:0');
    assert.equal(j.runes[0].number, 0);
    assert.equal(j.runes[0].height, 1);
    assert.equal(j.runes[0].lastActivityHeight, 5,
      'last successful mint at height 5 (over-cap 6 is not activity)');
    r = await fetch(base + '/rune/KILLAHAUDIOTOOLS', { headers: good });
    assert.equal((await r.json()).rune.supply, '1200');
    r = await fetch(base + '/rune/9:9', { headers: good });
    assert.equal(r.status, 404);
    r = await fetch(base + '/address/' + A + '/runes', { headers: good });
    j = await r.json();
    assert.equal(j.runeBalances[0].amount, '750');
    assert.equal(j.runeOutpoints.length, 1);
    r = await fetch(base + '/address/' + A, { headers: good });
    j = await r.json();
    assert.equal(j.runeBalances[0].displayAmount, '7.50',
      'additive runeBalances in /address');
    assert.equal(j.etchedRunes.length, 1, 'etchedRunes in /address');
    assert.equal(j.etchedRunes[0].spacedName, 'KILLAH•AUDIO•TOOLS');
    assert.equal(j.etchedRunes[0].etcher, A);
    assert.ok(j.activity.some((e) => e.type === 'etch'
      && e.runeId === '1:0'), 'activity etch entry in /address');
    r = await fetch(base + '/address/' + A + '/runes', { headers: good });
    j = await r.json();
    assert.equal(j.etchedRunes[0].id, '1:0', 'etchedRunes in /runes subroute');
    r = await fetch(base + '/runes', { headers: good });
    j = await r.json();
    assert.equal(j.runes[0].etcher, A, 'etcher in /runes');
    r = await fetch(base + '/status', { headers: good });
    j = await r.json();
    assert.equal(j.inscriptionCount, 0,
      'global inscriptionCount in /status (Explorer card)');
    r = await fetch(base + '/runes',
      { headers: { origin: 'https://evil.example' } });
    assert.equal(r.status, 403, 'origin gate same as inscription routes');
  } finally { await gw.stop(); }
  console.log('ok http routes + origin gate');
}
// --- premine-0 etch (live 240:1 shape) + actor fallbacks ---
{
  // FORGE shape: OP_RETURN pointer=1, 330 dust to etcher, 25 KAT
  // fee, change to etcher; premine 0, mintable terms.
  const ix = new portal.BlockIndexer(async () => { throw new Error('no rpc'); });
  ix.applyBlock(block(0, [coinbase(txid('0'), A)]));
  const etch0 = { txid: txid('e'), vin: [{ txid: txid('0'), vout: 0 }],
    vout: [rsOut({ etching: { rune: 'KILLAHTOOLSTEST', divisibility: 8,
        spacers: 1056, symbol: 'K', premine: 0n,
        terms: { amount: 1n, cap: 999999999n } }, pointer: 1 }),
      out(330, A), out(2500000000, FEE), out(499997900, A)] };
  ix.applyBlock(block(1, [etch0]));
  const view = ix.addressView(A);
  assert.equal(view.runeBalances.length, 0, 'premine-0: zero rune balance');
  assert.equal(view.etchedRunes.length, 1, 'premine-0 still in etchedRunes');
  assert.equal(view.etchedRunes[0].spacedName, 'KILLAH•TOOLS•TEST');
  assert.equal(view.etchedRunes[0].premine, '0');
  assert.equal(view.etchedRunes[0].etcherSource, 'first-input');
  assert.equal(view.activity.find((e) => e.txid === txid('e')).type, 'etch');
  assert.equal(view.found, true);
  // Standalone indexer (no inputAddresses): pointer-output, then
  // first-non-OP_RETURN-output when no pointer is set.
  const ri = new RuneIndexer();
  ri.applyBlock(block(0, [coinbase(txid('0'), A)]));
  ri.applyBlock(block(1, [{ txid: txid('d'), vin: [{ coinbase: '00' }],
    vout: [rsOut({ etching: { rune: 'POINTERETCH', premine: 0n },
      pointer: 2 }), out(330, A), out(330, B)] }]));
  assert.equal(ri.getRune('POINTERETCH').etcher, B);
  assert.equal(ri.getRune('POINTERETCH').etcherSource, 'pointer-output');
  ri.applyBlock(block(2, [{ txid: txid('c'), vin: [{ coinbase: '00' }],
    vout: [rsOut({ etching: { rune: 'FIRSTOUTETCH', premine: 0n } }),
      out(330, C), out(330, A)] }]));
  assert.equal(ri.getRune('FIRSTOUTETCH').etcher, C);
  assert.equal(ri.getRune('FIRSTOUTETCH').etcherSource,
    'first-non-op-return-output');
  assert.equal(ri.etchedRunes(B)[0].name, 'POINTERETCH');
  console.log('ok premine-0 etchedRunes + actor fallbacks');
}

// --- legacy journal (pre-etcher) is discarded and re-derived ---
{
  const dir = mkdtempSync(join(tmpdir(), 'kat-rune-legacy-'));
  const path = join(dir, 'rune-index.jsonl');
  const first = scenario('legacy-first', portal, { runeIndexPath: path });
  assert.equal(first.runeIndexer.journalResetLegacy, undefined);
  // Strip etcher/events to simulate a pre-upgrade journal.
  const { writeFileSync } = await import('node:fs');
  const lines = readFileSync(path, 'utf8').trim().split('\n')
    .map((l) => JSON.parse(l));
  for (const e of lines) {
    delete e.state.events;
    for (const r of Object.values(e.state.runes)) {
      delete r.etcher; delete r.etcherSource;
    }
  }
  writeFileSync(path, lines.map((e) => JSON.stringify(e)).join('\n') + '\n');
  const second = scenario('legacy-rederived', portal,
    { runeIndexPath: path });
  assert.equal(second.runeIndexer.journalResetLegacy, true,
    'legacy journal discarded');
  assert.equal(second.addressView(A).etchedRunes[0].etcher, A,
    'etcher re-derived after legacy journal reset');
  assert.equal(readFileSync(path, 'utf8').trim().split('\n').length, 7,
    'journal rewritten clean, no duplicate heights');
  console.log('ok legacy journal reset + re-derive');
}

// --- inscribe + faucet activity labels ---
{
  const push = (data) => {
    const b = Buffer.isBuffer(data) ? data : Buffer.from(data);
    return b.length === 0 ? Buffer.from([0])
      : Buffer.concat([Buffer.from([b.length]), b]);
  };
  const envelope = Buffer.concat([
    push(Buffer.alloc(32, 7)), Buffer.from([0xac, 0x00, 0x63]),
    push('ord'), push(Buffer.from([1])), push('text/plain'),
    Buffer.from([0x00]), push('hello'), Buffer.from([0x68]),
  ]).toString('hex');
  const mk = (opts) => new portal.BlockIndexer(
    async () => { throw new Error('no rpc'); }, opts);
  const ix = mk({ faucetAddress: FEE });
  ix.applyBlock(block(0, [coinbase(txid('0'), FEE)]));
  // faucet pays A exactly 10 KAT, change back to faucet
  ix.applyBlock(block(1, [{ txid: txid('a'),
    vin: [{ txid: txid('0'), vout: 0 }],
    vout: [out(1000000000, A), out(237498350, FEE)] }]));
  // A commits then reveals an inscription to itself
  ix.applyBlock(block(2, [{ txid: txid('b'),
    vin: [{ txid: txid('a'), vout: 0 }],
    vout: [out(20000, C), out(999980000, A)] }]));
  ix.applyBlock(block(3, [{ txid: txid('c'),
    vin: [{ txid: txid('b'), vout: 0,
      txinwitness: ['aa'.repeat(64), envelope, 'c0' + '11'.repeat(32)] }],
    vout: [out(330, A), out(19000, A)] }]));
  const actA = ix.addressView(A).activity;
  assert.equal(actA.find((e) => e.txid === txid('a')).type, 'faucet',
    'configured faucet sender labelled faucet');
  const insc = actA.find((e) => e.txid === txid('c'));
  assert.equal(insc.type, 'inscribe');
  assert.equal(insc.inscriptionId, txid('c') + 'i0');
  assert.equal(insc.inscriptionNumber, 0);
  assert.deepEqual(insc.inscriptionNumbers, [0]);
  assert.equal(ix.addressInscriptions(A).inscriptions[0].creator, A);
  assert.equal(ix.addressInscriptions(A).inscriptions[0].number, 0);
  assert.equal(ix.addressInscriptions(A).inscriptions[0]
    .inscriptionNumber, 0);
  // Same chain without faucet config: honest transfer + flag only.
  const ix2 = mk({});
  ix2.applyBlock(block(0, [coinbase(txid('0'), FEE)]));
  ix2.applyBlock(block(1, [{ txid: txid('a'),
    vin: [{ txid: txid('0'), vout: 0 }],
    vout: [out(1000000000, A), out(237498350, FEE)] }]));
  const e2 = ix2.addressView(A).activity[0];
  assert.equal(e2.type, 'transfer', 'unconfigured faucet never labelled');
  assert.equal(e2.possibleFaucetClaim, true);
  console.log('ok inscribe + faucet/possible-faucet activity');
}
console.log('rune-indexer: ALL PASS');
