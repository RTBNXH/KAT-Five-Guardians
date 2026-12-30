#!/usr/bin/env node
/* P6 Explorer rebuild tests (2026-12-26).
 * - Production-cost evaluation: fixed-input math, scenario table,
 *   unavailability (never a made-up number), exact label strings.
 * - Gateway: /blocks exposes nonce + intervalSec + confirmations
 *   and paginates with ?before=; /txs cursor pagination.
 * - Built portal: bx sub-views present once, NOT A MARKET PRICE
 *   label in the header, no 24h-change / price hype in the bx app,
 *   pre-existing explorer features still present.
 * Run: node tests/explorer-p6.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  katProductionCostUsdPerKat, katHashrateFromDifficulty,
  katEvalScenarios, formatKatEvalUsd, KAT_EVAL_LABEL,
  KAT_EVAL_SUBLABEL, KAT_EVAL_UNAVAILABLE, KAT_EVAL_REFERENCE_RANGE,
  KAT_DISPLAY_REFERENCE_USD_PER_KAT, KAT_DISPLAY_REFERENCE_LINE,
  katMinedSupplyKat, KAT_EVAL_MAX_SUPPLY_KAT,
} from '../src/kat-evaluation.js';
import * as gw from '../tools/testnet-gateway.mjs';

/* ---- evaluation math (fixed inputs -> fixed outputs) ---- */
{
  const v = katProductionCostUsdPerKat(1e6, 147);
  assert.equal(formatKatEvalUsd(v), '$0.0055');
  const sc = katEvalScenarios(147);
  assert.equal(formatKatEvalUsd(sc[0].usdPerKat), '$0.0055');
  assert.equal(formatKatEvalUsd(sc[1].usdPerKat), '$0.0550');
  assert.equal(formatKatEvalUsd(sc[2].usdPerKat), '$0.5499');
  assert.equal(formatKatEvalUsd(sc[3].usdPerKat), '$5.4994');
  /* live testnet scale: ~3 H/s honestly reads near-zero, shown
   * with enough decimals not to fake a $0.0000 */
  assert.equal(formatKatEvalUsd(katProductionCostUsdPerKat(3.04, 147)),
    '$0.00000002');
  /* unavailable inputs -> null, never a number */
  assert.equal(katProductionCostUsdPerKat(null, 147), null);
  assert.equal(katProductionCostUsdPerKat(0, 147), null);
  assert.equal(katProductionCostUsdPerKat(1e6, null), null);
  assert.equal(katProductionCostUsdPerKat(NaN, 147), null);
  assert.equal(katHashrateFromDifficulty(1, 150), 4294967296 / 150);
  assert.equal(katHashrateFromDifficulty(null, 150), null);
  assert.equal(KAT_EVAL_LABEL, 'KAT Evaluation (production-cost model)');
  assert.ok(KAT_EVAL_SUBLABEL.includes('NOT A MARKET PRICE'));
  assert.ok(KAT_EVAL_SUBLABEL.includes('not listed on any exchange'));
  assert.equal(KAT_EVAL_UNAVAILABLE,
    'EVALUATION UNAVAILABLE — live chain data required');
  assert.equal(KAT_EVAL_REFERENCE_RANGE,
    'Mainnet reference evaluation: $0.05 floor / $0.10-$0.25 utility-adjusted scenario range. Scenarios, not a price, not a promise.');
  /* Display reference (DeWayn 2026-12-26): static $0.01, single
   * constant, docs-side $0.05 floor above stays untouched. */
  assert.equal(KAT_DISPLAY_REFERENCE_USD_PER_KAT, 0.01);
  assert.equal(KAT_DISPLAY_REFERENCE_LINE,
    'Display reference: $0.01 per KAT — reference evaluation, not a market price · KAT is NOT LISTED');
  /* Live gateway2-scale inputs compute (not UNAVAILABLE, not a
   * rounded-to-zero fake): 3.57 H/s, 150.8 s avg block. */
  assert.equal(formatKatEvalUsd(
    katProductionCostUsdPerKat(3.57376778943898, 150.8)),
    '$0.00000002');
  assert.equal(katMinedSupplyKat(4873), 4873 * 12.375);
  assert.equal(katMinedSupplyKat(null), null);
  assert.equal(KAT_EVAL_MAX_SUPPLY_KAT, 20999987.541);
}
console.log('ok evaluation (scenarios, unavailability, exact labels)');

/* ---- gateway blocks/txs pagination + fields ---- */
const ADDR = 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';
function blockAt(h, txCount) {
  const txs = [{
    txid: String(h).padStart(64, 'a'),
    vin: [{ coinbase: 'aa' }],
    vout: [{ value: 12.375,
      scriptPubKey: { address: ADDR, type: 'witness_v1_taproot' } }],
  }];
  for (let i = 1; i < txCount; i++) {
    txs.push({
      txid: (h * 10 + i).toString(16).padStart(64, 'b'),
      vin: [{ txid: 'f'.repeat(64), vout: 0 }],
      vout: [{ value: 1.5,
        scriptPubKey: { address: ADDR, type: 'witness_v1_taproot' } }],
    });
  }
  return {
    height: h, hash: String(h).padStart(64, 'c'),
    previousblockhash: h > 0 ? String(h - 1).padStart(64, 'c') : undefined,
    time: 1000000 + h * 150, mediantime: 1000000 + h * 150,
    size: 200 + h, weight: 800, nonce: 4242 + h, difficulty: 1.5,
    tx: txs,
  };
}
{
  const blocks = [0, 1, 2, 3, 4].map((h) => blockAt(h, h === 3 ? 3 : 1));
  const byHeight = Object.fromEntries(blocks.map((b) => [b.height, b]));
  const rpc = async (method, params = []) => {
    if (method === 'getblockchaininfo') return { chain: 'test',
      blocks: 4, headers: 4, bestblockhash: byHeight[4].hash,
      initialblockdownload: false };
    if (method === 'getblockhash') return byHeight[params[0]].hash;
    if (method === 'getblock') {
      return blocks.find((b) => b.hash === params[0]);
    }
    if (method === 'getmempoolinfo') return { size: 0, bytes: 0 };
    if (method === 'getnetworkinfo') return { connections: 3 };
    throw new Error('unexpected rpc ' + method);
  };
  const idx = new gw.BlockIndexer(rpc);
  assert.equal(await idx.syncOnce(), 'synced');
  assert.equal(idx.height, 4);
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
    let j = await (await fetch(base + '/blocks?limit=2')).json();
    assert.equal(j.blocks.length, 2);
    assert.equal(j.blocks[0].height, 4);
    assert.equal(j.blocks[0].nonce, 4246);
    assert.equal(j.blocks[0].intervalSec, 150);
    assert.equal(j.blocks[0].confirmations, 1);
    assert.equal(j.blocks[1].confirmations, 2);
    j = await (await fetch(base + '/blocks?limit=2&before=2')).json();
    assert.deepEqual(j.blocks.map((b) => b.height), [2, 1]);
    assert.equal(j.blocks[1].intervalSec, 150);
    j = await (await fetch(base + '/blocks?limit=5&before=0')).json();
    assert.equal(j.blocks[0].intervalSec, null);
    j = await (await fetch(base + '/block/3')).json();
    assert.equal(j.block.nonce, 4245);
    /* txs: 7 total (5 coinbase + 2 extra in block 3) */
    j = await (await fetch(base + '/txs?limit=3')).json();
    assert.equal(j.txs.length, 3);
    assert.ok(j.nextCursor, 'first page has a cursor');
    const seen = new Set(j.txs.map((t) => t.txid));
    let cursor = j.nextCursor;
    let guard = 0;
    while (cursor && guard++ < 10) {
      j = await (await fetch(base + '/txs?limit=3&cursor='
        + encodeURIComponent(cursor))).json();
      for (const t of j.txs) {
        assert.ok(!seen.has(t.txid), 'pages never overlap');
        seen.add(t.txid);
      }
      cursor = j.nextCursor;
    }
    assert.equal(seen.size, 7);
    assert.equal(cursor, null);
    const one = await (await fetch(base + '/txs?limit=1')).json();
    assert.equal(one.txs[0].inputCount, 1);
    assert.equal(one.txs[0].outputCount, 1);
    assert.equal(typeof one.txs[0].totalOutSat, 'number');
  } finally {
    await server.stop();
  }
}
console.log('ok gateway (nonce/interval/confirmations, before + cursor pagination)');

/* ---- built portal wiring + honest labels ---- */
{
  const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
  const count = (s) => idx.split(s).length - 1;
  assert.equal(count('id="bx-app"'), 1);
  for (const v of ['home', 'blocks', 'txs', 'broadcast', 'detail']) {
    assert.equal(count('id="bx-' + v + '"'), 1, 'bx view ' + v);
  }
  for (const id of ['bx-search', 'bx-q', 'bx-eval-value', 'bx-latest-blocks',
      'bx-latest-txs', 'bx-blocks-body', 'bx-blocks-more', 'bx-txs-body',
      'bx-txs-more', 'bx-hex', 'bx-send', 'bx-broadcast-out', 'bx-detail-body',
      'bx-ev-scenarios', 'bx-ev-hashrate', 'bx-ev-insc', 'bx-ev-trades',
      'bx-ev-listings', 'bx-ev-katlas']) {
    assert.equal(count('id="' + id + '"'), 1, 'bx id ' + id);
  }
  assert.ok(idx.includes('KAT Evaluation (production-cost model)'));
  assert.ok(idx.includes('Production-cost floor — NOT A MARKET PRICE. KAT is not listed on any exchange. Testnet coins have no value.'));
  assert.ok(idx.includes('Mainnet reference evaluation: $0.05 floor / $0.10-$0.25 utility-adjusted scenario range. Scenarios, not a price, not a promise.'));
  assert.ok(idx.includes('EVALUATION UNAVAILABLE — live chain data required'));
  assert.ok(idx.includes('20,999,987.541 KAT'));
  assert.ok(idx.includes('120 x 1,750 KAT monthly over 10 years'));
  assert.ok(idx.includes('/api/tx/broadcast'));
  const bxStart = idx.indexOf('id="bx-app"');
  const bxEnd = idx.indexOf('<div class="ex">');
  const bx = idx.slice(bxStart, bxEnd);
  assert.ok(!/24H CHANGE|24h change/.test(bx), 'no 24h change indicator');
  assert.ok(!bx.includes('View All Blocks') === false);
  /* pre-existing explorer features intact */
  assert.ok(idx.includes('ex-search'), 'old explorer search kept');
  assert.ok(idx.includes('BEGIN GENERATED EXPLORER GATEWAY JS'), 'old explorer gateway JS kept');
  assert.ok(idx.includes('id="panel-katlas"'), 'KATLAS tab kept');
}
console.log('ok portal (bx views, evaluation labels, no hype, old features intact)');
console.log('EXPLORER P6 TESTS PASS');
