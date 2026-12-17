#!/usr/bin/env node
/* Explorer/Mempool gateway wiring tests (2026-12-16).
 * Extracts the GENERATED EXPLORER GATEWAY JS block from the built
 * website/index.html and runs it in a vm with a fake DOM + fetch.
 * Proves: null gateway -> no fetch, UNAVAILABLE wording untouched;
 * configured gateway -> correct endpoint per query class;
 * 404 / 502 INDEXER_NOT_SYNCED / unreachable -> honest states;
 * gateway strings land via textContent only (XSS-safe).
 * Run: node tests/explorer-gateway.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
const begin = '<!-- BEGIN GENERATED EXPLORER GATEWAY JS — via tools/build-website.mjs; do not hand-edit -->';
const end = '<!-- END GENERATED EXPLORER GATEWAY JS -->';
const b = idx.indexOf(begin), e = idx.indexOf(end);
assert.ok(b >= 0 && e > b, 'generated explorer gateway block present in built index.html');
const code = idx.slice(b + begin.length, e).replace(/^\s*<script>/, '').replace(/<\/script>\s*$/, '');
assert.ok(!code.includes('innerHTML'), 'gateway block never uses innerHTML');
const shippedGw = idx.match(/var KAT_GATEWAY="(https:\/\/[a-z0-9.-]+)";/);
assert.ok(shippedGw, 'shipped file sets KAT_GATEWAY to an exact https origin (live testnet tunnel, 2026-12-16)');
assert.ok(idx.includes("connect-src 'self' " + shippedGw[1] + ';'),
  'CSP connect-src matches shipped KAT_GATEWAY origin exactly');

let passed = 0;
const ok = (name) => { passed++; console.log('ok ' + name); };
const tick = () => new Promise((r) => setImmediate(r));
async function settle() { for (let i = 0; i < 6; i++) await tick(); }

function makeEl() {
  const el = {
    children: [], style: {}, className: '', id: '', nextSibling: null,
    parentNode: null, _text: '', innerHTMLUsed: false,
    setAttribute() {}, addEventListener() {},
    set textContent(v) { this._text = String(v); },
    get textContent() { return this._text; },
    set innerHTML(v) { this.innerHTMLUsed = true; this._text = String(v); },
    get innerHTML() { return this._text; },
  };
  return el;
}

function runPortal({ gateway, fetchImpl }) {
  const outs = { 'ex-search-out': makeEl(), 'mp-search-out': makeEl() };
  const parent = { inserted: [], insertBefore(el) { this.inserted.push(el); } };
  outs['ex-search-out'].parentNode = parent;
  const forms = {};
  for (const sel of ['#panel-explorer form[data-lookup]', '#panel-mempool form[data-lookup]']) {
    const input = { value: '' };
    forms[sel] = {
      input, listeners: [],
      querySelector: () => input,
      addEventListener(ev, fn) { if (ev === 'submit') this.listeners.push(fn); },
      submit(q) { input.value = q; this.listeners.forEach((fn) => fn()); },
    };
  }
  const calls = [];
  const sandbox = {
    console, URL, AbortSignal, setTimeout: () => 0, clearTimeout: () => {},
    KAT_GATEWAY: gateway,
    window: {},
    document: {
      querySelector: (sel) => forms[sel] || null,
      getElementById: (id) => outs[id] || null,
      createElement: () => makeEl(),
    },
    fetch: (url, opts) => { calls.push(url); return fetchImpl(url, opts); },
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { sandbox, outs, forms, calls, parent };
}

const jsonRes = (status, data) => Promise.resolve({
  status, ok: status === 200, json: () => Promise.resolve(data),
});
const HEX = 'a'.repeat(64);
const ADDR = 'tkat1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';

/* (a) null gateway: no fetch, hand-written UNAVAILABLE stands */
{
  const { sandbox, outs, forms, calls } = runPortal({
    gateway: null,
    fetchImpl: () => { throw new Error('fetch must not fire'); },
  });
  assert.equal(sandbox.window.__katGateway.configured, false);
  outs['ex-search-out'].textContent =
    'Explorer lookup: UNAVAILABLE\nQuery: 6\nReason: public read-only gateway not deployed yet. No result is invented.';
  forms['#panel-explorer form[data-lookup]'].submit('6');
  await settle();
  assert.equal(calls.length, 0, 'null gateway fires no fetch');
  assert.match(outs['ex-search-out'].textContent, /UNAVAILABLE/);
  assert.equal(sandbox.window.__katGateway.lookup('6', outs['ex-search-out'], 'Explorer'), false);
  ok('null gateway: UNAVAILABLE stands, zero fetches');
}

/* invalid/private gateway also fails closed */
{
  const { sandbox, calls } = runPortal({
    gateway: 'https://127.0.0.1:19887',
    fetchImpl: () => { throw new Error('fetch must not fire'); },
  });
  assert.equal(sandbox.window.__katGateway.configured, false);
  assert.equal(calls.length, 0);
  ok('private-IP gateway rejected, zero fetches');
}

/* (b) configured: endpoint per query class + status/genesis poll */
{
  const routes = {
    '/block/0': jsonRes(200, { ok: true, block: { height: 0, hash: 'f'.repeat(64) } }),
    '/status': jsonRes(200, { ok: true, chain: 'test', height: 6, headers: 6,
      bestHash: 'b'.repeat(64), peers: 1, mempoolTx: 2,
      indexerState: 'synced', indexerHeight: 6 }),
    '/block/6': jsonRes(200, { ok: true, block: { height: 6, hash: 'b'.repeat(64),
      confirmations: 1, nTx: 1, time: 1765900000, txids: [HEX] } }),
    ['/tx/' + HEX]: jsonRes(404, { ok: false, error: 'TX_NOT_FOUND' }),
    ['/block/' + HEX]: jsonRes(200, { ok: true, block: { height: 6, hash: HEX,
      confirmations: 1, nTx: 1, txids: [] } }),
    ['/address/' + ADDR]: jsonRes(200, { ok: true, address: ADDR, found: true,
      balanceSat: 1000000000, balanceKat: 10, spendableSat: 0, utxoCount: 1,
      indexerHeight: 6, utxos: [{ txid: HEX, vout: 0, valueSat: 1000000000,
        height: 3, coinbase: true, confirmations: 4 }], utxosTruncated: false }),
  };
  const { sandbox, outs, forms, calls, parent } = runPortal({
    gateway: 'https://gw.example.test',
    fetchImpl: (url) => {
      const path = url.replace('https://gw.example.test', '');
      return routes[path] || jsonRes(404, { ok: false, error: 'NOT_FOUND' });
    },
  });
  assert.equal(sandbox.window.__katGateway.configured, true);
  await settle();
  assert.ok(calls.includes('https://gw.example.test/status'), 'status poll fired');
  assert.ok(calls.includes('https://gw.example.test/block/0'), 'genesis check fired');
  assert.equal(parent.inserted.length, 1, 'live status element inserted');
  assert.match(parent.inserted[0].textContent, /chain: test/);
  assert.match(parent.inserted[0].textContent, /height 6/);
  assert.match(parent.inserted[0].textContent, /peers 1/);
  assert.match(parent.inserted[0].textContent, /LIVE-UNVERIFIED/);
  assert.match(parent.inserted[0].textContent, /not a pinned testnet pair/);
  ok('configured: /status + /block/0 poll, LIVE-UNVERIFIED testnet status');

  forms['#panel-explorer form[data-lookup]'].submit('6');
  await settle();
  assert.ok(calls.includes('https://gw.example.test/block/6'));
  assert.match(outs['ex-search-out'].textContent, /Block found/);
  assert.match(outs['ex-search-out'].textContent, /Height: 6/);
  ok('digits -> /block/N, block rendered');

  forms['#panel-mempool form[data-lookup]'].submit(HEX);
  await settle();
  const txAt = calls.indexOf('https://gw.example.test/tx/' + HEX);
  const blockAt = calls.indexOf('https://gw.example.test/block/' + HEX);
  assert.ok(txAt >= 0 && blockAt > txAt, 'hex tries /tx then /block');
  assert.match(outs['mp-search-out'].textContent, /Block found/);
  ok('64-hex -> /tx/<hex> then /block/<hex>, labelled by what was found');

  forms['#panel-explorer form[data-lookup]'].submit(ADDR);
  await settle();
  assert.ok(calls.includes('https://gw.example.test/address/' + ADDR));
  assert.match(outs['ex-search-out'].textContent, /Balance: 1000000000 sat \(10 KAT\)/);
  ok('tkat1 address -> /address/<addr>, balance rendered');

  const before = calls.length;
  forms['#panel-explorer form[data-lookup]'].submit('hello world!');
  await settle();
  assert.equal(calls.length, before, 'invalid query sends no fetch');
  assert.match(outs['ex-search-out'].textContent, /Unrecognized query/);
  ok('invalid query: format guidance, no fetch');
}

/* (c) honest error states */
{
  const mk = (fetchImpl) => runPortal({ gateway: 'https://gw.example.test', fetchImpl });
  let p = mk((url) => url.endsWith('/status') || url.endsWith('/block/0')
    ? jsonRes(502, { ok: false, error: 'INDEXER_NOT_SYNCED' })
    : jsonRes(404, { ok: false, error: 'BLOCK_NOT_FOUND' }));
  await settle();
  p.forms['#panel-explorer form[data-lookup]'].submit('999');
  await settle();
  assert.match(p.outs['ex-search-out'].textContent, /NOT FOUND on this chain/);
  ok('404 -> NOT FOUND on this chain');

  p = mk(() => jsonRes(502, { ok: false, error: 'INDEXER_NOT_SYNCED' }));
  await settle();
  p.forms['#panel-explorer form[data-lookup]'].submit('6');
  await settle();
  assert.match(p.outs['ex-search-out'].textContent, /Indexer syncing/);
  ok('502 INDEXER_NOT_SYNCED -> indexer syncing');

  p = mk(() => Promise.reject(new Error('down')));
  await settle();
  p.forms['#panel-mempool form[data-lookup]'].submit('6');
  await settle();
  assert.match(p.outs['mp-search-out'].textContent, /Gateway unreachable/);
  assert.match(p.parent.inserted[0].textContent, /gateway unreachable/);
  ok('fetch failure -> gateway unreachable (search + status)');
}

/* (d) XSS: gateway strings via textContent only */
{
  const evil = '<img src=x onerror=alert(1)>';
  const p = runPortal({
    gateway: 'https://gw.example.test',
    fetchImpl: (url) => url.includes('/block/6')
      ? jsonRes(200, { ok: true, block: { height: 6, hash: evil,
          confirmations: 1, nTx: 1, txids: [evil] } })
      : jsonRes(200, { ok: true, chain: 'test', height: 6, bestHash: evil,
          peers: 0, mempoolTx: 0, indexerState: 'synced', indexerHeight: 6,
          block: { hash: evil } }),
  });
  await settle();
  p.forms['#panel-explorer form[data-lookup]'].submit('6');
  await settle();
  assert.ok(p.outs['ex-search-out'].textContent.includes(evil),
    'evil string shown literally as text');
  assert.equal(p.outs['ex-search-out'].innerHTMLUsed, false);
  assert.equal(p.parent.inserted[0].innerHTMLUsed, false);
  ok('gateway strings rendered via textContent only (XSS-safe)');
}

/* genesis match upgrades identity label */
{
  const p = runPortal({
    gateway: 'https://gw.example.test',
    fetchImpl: (url) => url.endsWith('/block/0')
      ? jsonRes(200, { ok: true, block: { height: 0,
          hash: '52244effc0295b498697a67ca9fae4d9834f5100933cef4c43a66499a08ccce4' } })
      : jsonRes(200, { ok: true, chain: 'regtest', height: 3, bestHash: 'c'.repeat(64),
          peers: 0, mempoolTx: 0, indexerState: 'synced', indexerHeight: 3 }),
  });
  await settle();
  assert.match(p.sandbox.window.__katGateway.identity(), /GENESIS-VERIFIED \(regtest\)/);
  ok('genesis match -> GENESIS-VERIFIED label');
}

/* shared genesis + chain=test -> testnet verified, never mainnet */
{
  const SHARED='00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
  const mk=(chain)=>runPortal({gateway:'https://gw.example.test',
    fetchImpl:(url)=>url.endsWith('/block/0')
      ?jsonRes(200,{ok:true,block:{height:0,hash:SHARED}})
      :jsonRes(200,{ok:true,chain,height:29,bestHash:'b'.repeat(64),
        peers:0,mempoolTx:0,indexerState:'synced',indexerHeight:29})});
  let p=mk('test'); await settle();
  assert.equal(p.sandbox.window.__katGateway.identity(),'GENESIS-VERIFIED (testnet)');
  assert.match(p.parent.inserted[0].textContent,/GENESIS-VERIFIED \(testnet\)/);
  assert.doesNotMatch(p.parent.inserted[0].textContent,/mainnet record/);
  ok('shared genesis + chain=test -> GENESIS-VERIFIED (testnet), not mainnet');
  p=mk('main'); await settle();
  assert.equal(p.sandbox.window.__katGateway.identity(),'LIVE-UNVERIFIED');
  ok('shared genesis + chain=main -> never verified in testnet-locked portal');
}
console.log(`explorer-gateway: ${passed}/${passed} passed`);
