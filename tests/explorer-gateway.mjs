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
assert.ok(idx.includes("connect-src 'self' " + shippedGw[1] +
  ' https://gateway2.8ie8ieengine.xyz https://gateway3.8ie8ieengine.xyz;'),
  'CSP connect-src matches shipped KAT_GATEWAY + exact witness origins');

let passed = 0;
const ok = (name) => { passed++; console.log('ok ' + name); };
const tick = () => new Promise((r) => setImmediate(r));
async function settle() { for (let i = 0; i < 6; i++) await tick(); }

function makeEl() {
  const el = {
    children: [], style: {}, className: '', id: '', nextSibling: null,
    parentNode: null, _text: '', innerHTMLUsed: false,
    attrs: {}, listeners: {}, title: '',
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(ev, fn) {
      (this.listeners[ev] ||= []).push(fn);
    },
    click() { (this.listeners.click || []).forEach((fn) => fn()); },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    append(...cs) { cs.forEach((c) => this.appendChild(c)); },
    set textContent(v) {
      this._text = String(v);
      if (v === '') this.children = [];
    },
    get textContent() {
      return this._text + this.children.map((c) => c.textContent).join('');
    },
    set innerHTML(v) { this.innerHTMLUsed = true; this._text = String(v); },
    get innerHTML() { return this._text; },
  };
  return el;
}

function runPortal({ gateway, fetchImpl }) {
  const outs = { 'ex-search-out': makeEl(), 'mp-search-out': makeEl(),
    'live-runes': makeEl(), 'live-runes-forge': makeEl(),
    'live-rune-tiles': makeEl(), 'live-runes-note': makeEl(),
    'live-insc-ord': makeEl() };
  const inscList = makeEl(), inscNote = makeEl();
  const liveDetail = {};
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
    location: { hash: '' },
    window: { __katLiveDetail: (e) => { liveDetail[e.id] = e; },
      addEventListener: () => {} },
    document: {
      /* 2026-12-26 harness repair: the shipped explorer JS has
       * used document.addEventListener (visibilitychange/pageshow
       * repoll) since the 2026-12-25 stale-tip fix; the fake DOM
       * never grew one, so the suite died in setup. No-op is the
       * honest fake: these tests drive lookups directly. */
      addEventListener: () => {},
      hidden: false,
      querySelector: (sel) => forms[sel] || null,
      querySelectorAll: (sel) => sel === '.live-insc-list' ? [inscList]
        : sel === '.live-insc-note' ? [inscNote] : [],
      getElementById: (id) => outs[id] || null,
      createElement: () => makeEl(),
    },
    fetch: (url, opts) => { calls.push(url); return fetchImpl(url, opts); },
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { sandbox, outs, forms, calls, parent, inscList, inscNote,
    liveDetail };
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
    ['/blocks?limit=10']: jsonRes(200, { ok: true, blocks: [
      { height: 6, hash: HEX, time: 1, nTx: 1, size: 200, totalFeesSat: 0, miner: ADDR }] }),
    ['/txs?limit=10']: jsonRes(200, { ok: true, txs: [
      { txid: HEX, height: 6, coinbase: true, totalOutSat: 1237500000, confirmations: 1 }] }),
    ['/api/mempool']: jsonRes(200, { ok: true, total: 1, totalVsize: 141,
      totalFeeSat: 141, feeRate: { min: 1, max: 1, median: 1 },
      txs: [{ txid: HEX, ancestorFeeRate: 1, vsize: 141 }] }),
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
  assert.equal(parent.inserted.length, 2, 'live status + latest lists inserted');
  assert.match(parent.inserted[0].textContent, /chain: test/);
  assert.match(parent.inserted[0].textContent, /height 6/);
  assert.match(parent.inserted[0].textContent, /peers 1/);
  assert.match(parent.inserted[0].textContent, /NOT VERIFIED \u2014 genesis mismatch/);
  assert.match(parent.inserted[0].textContent, /gateway reports genesis/);
  assert.match(parent.inserted[0].textContent, /NOT trusted/);
  assert.equal(sandbox.window.__katIdentity.state, 'mismatch');
  assert.equal(sandbox.window.__katIdentityLine(), 'NOT VERIFIED \u2014 genesis mismatch');
  ok('configured: /status + /block/0 poll, tampered genesis (fff\u2026) on chain=test -> NOT VERIFIED');
  assert.match(parent.inserted[1].textContent, /LATEST BLOCKS/);
  assert.match(parent.inserted[1].textContent, /LATEST TRANSACTIONS/);
  assert.match(parent.inserted[1].textContent, /MEMPOOL/);
  assert.match(parent.inserted[1].textContent, /1 unconfirmed tx/);
  ok('latest blocks/txs/mempool lists rendered');

  forms['#panel-explorer form[data-lookup]'].submit('6');
  await settle();
  assert.ok(calls.includes('https://gw.example.test/block/6'));
  assert.match(outs['ex-search-out'].textContent, /Block found/);
  assert.match(outs['ex-search-out'].textContent, /Block found — height 6/);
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
  assert.match(outs['ex-search-out'].textContent, /Balance10\.00000000 KAT \(1000000000 Katoshi\)/);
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
  assert.match(p.parent.inserted[0].textContent, /reconnecting/);
  ok('fetch failure -> gateway unreachable (search) + reconnecting (status, not offline)');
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
  assert.equal(p.sandbox.window.__katGateway.identity(),'VERIFIED \u2014 KAT testnet \u00b7 genesis matched 000000000999\u2026f4d878');
  assert.match(p.parent.inserted[0].textContent,/VERIFIED \u2014 KAT testnet \u00b7 genesis matched/);
  assert.doesNotMatch(p.parent.inserted[0].textContent,/mainnet record/);
  assert.equal(p.sandbox.window.__katIdentity.state, 'verified');
  assert.match(p.sandbox.window.__katIdentityLine(), /VERIFIED \u2014 KAT testnet \u00b7 genesis matched \(genesis 000000000999\u2026f4d878\)/);
  ok('shared genesis + chain=test + consistent tip -> VERIFIED (testnet), not mainnet');
  p=mk('main'); await settle();
  assert.equal(p.sandbox.window.__katGateway.identity(),'gateway UNKNOWN — genesis identity check pending');
  ok('shared genesis + chain=main -> never verified in testnet-locked portal');
}
/* (e) live Latest Inscriptions + Runes: number/ID/owner, latest
   first client-side, etching txid truncated + full in title/detail.
   Payloads mirror gateway runeView/inscriptionView shapes and are
   deliberately oldest-first, as /runes returns them. */
{
  const owner = 'tkat1pq78g5yzw72v239uq4wpl32q6cswkdje5tj40tzve0uqqkj4jv54qrwvl0a';
  const etch1 = '0df50442' + 'a'.repeat(50) + 'e8e2f8';
  const etch2 = 'b'.repeat(64);
  const insc0 = '5de6a024' + 'c'.repeat(53) + 'c9f' + 'i0';
  const insc1 = 'd'.repeat(64) + 'i0';
  const runes = [
    { id: '240:1', name: 'KILLAHTOOLSTEST',
      spacedName: 'KILLAH•TOOLS•TEST', number: 0, symbol: 'K',
      divisibility: 0, premine: '0', mints: '3', burned: '0',
      supply: '3', maxSupply: '999999999', height: 240,
      etchingTxid: etch1, etcher: owner,
      terms: { amount: '1', cap: '999999999', mintable: true } },
    { id: '300:2', name: 'TESTERRUNE', spacedName: 'TESTER•RUNE',
      number: 1, symbol: 'T', divisibility: 0, premine: '10',
      mints: '2', burned: '0', supply: '12', maxSupply: '110',
      height: 300, etchingTxid: etch2, etcher: owner,
      terms: { amount: '1', cap: '100', mintable: true } },
  ];
  const inscriptions = [
    { id: insc0, inscriptionNumber: 0, txid: insc0.slice(0, 64),
      index: 0, contentType: 'image/jpeg', size: 10705, height: 261,
      confirmations: 45, owner,
      contentUrl: '/content/' + insc0 },
    { id: insc1, inscriptionNumber: 1, txid: 'd'.repeat(64),
      index: 0, contentType: 'text/plain', size: 42, height: 305,
      confirmations: 1, owner,
      contentUrl: '/content/' + insc1 },
  ];
  const p = runPortal({
    gateway: 'https://gw.example.test',
    fetchImpl: (url) => {
      if (url.endsWith('/runes')) return jsonRes(200,
        { ok: true, runeCount: 2, runes });
      if (url.endsWith('/inscriptions')) return jsonRes(200,
        { ok: true, inscriptionCount: 2, inscriptions });
      if (url.endsWith('/block/0')) return jsonRes(200,
        { ok: true, block: { height: 0, hash: 'f'.repeat(64) } });
      return jsonRes(200, { ok: true, chain: 'test', height: 305,
        bestHash: 'e'.repeat(64), peers: 2, mempoolTx: 0,
        indexerState: 'synced', indexerHeight: 305,
        inscriptionCount: 2 });
    },
  });
  await settle();
  const rows = p.outs['live-runes'].children;
  assert.equal(rows.length, 2, 'two live rune rows');
  assert.match(rows[0].textContent, /TESTER•RUNE/);
  assert.match(rows[0].textContent, /300:2/);
  assert.match(rows[0].textContent, /2\.00%/,
    'progress = mints/cap from served terms');
  assert.match(rows[1].textContent, /KILLAH•TOOLS•TEST/);
  assert.match(rows[1].textContent, /240:1/);
  assert.match(rows[1].textContent, /0\.00%/);
  assert.ok(rows[1].textContent.includes('Trade'),
    'row carries a Trade action');
  assert.ok(rows[1].textContent.includes('Mint'),
    'row carries a Mint action');
  assert.ok(!/etch/i.test(rows[1].textContent),
    'no etch clutter in table row (clean UniSat treatment)');
  assert.ok(!rows[1].textContent.includes(etch1.slice(0, 12)),
    'no truncated etching txid in row text');
  assert.ok(!rows[1].textContent.includes(etch1),
    'full etching txid not in row text');
  const tiles = p.outs['live-rune-tiles'].children;
  assert.equal(tiles.length, 2, 'two Latest KATRUNES tiles');
  assert.match(tiles[0].textContent, /TESTER•RUNE/);
  assert.match(tiles[1].textContent, /KILLAH•TOOLS•TEST/);
  assert.match(tiles[1].textContent, /#0 · ID 240:1/);
  assert.match(tiles[1].textContent, /mints 3 · supply 3/);
  assert.ok(!/etch tx/i.test(tiles[1].textContent),
    'no etch tx line in tile (clean treatment)');
  assert.ok(tiles[1].title.includes(etch1),
    'full etching txid in tile title');
  assert.match(p.outs['live-runes-note'].textContent,
    /2 runes indexed on KAT testnet, latest first/);
  assert.deepEqual(
    p.sandbox.window.__katRunes.map((r) => r.id), ['300:2', '240:1'],
    'forge picker cache holds the full list, latest first');
  rows[1].click();
  assert.equal(p.sandbox.location.hash, '#runes/detail/240:1');
  assert.equal(p.liveDetail['240:1'].etchingTxid, etch1);
  assert.equal(p.liveDetail['240:1'].fields.number, '0');
  assert.equal(p.liveDetail['240:1'].fields.mints, '3');
  assert.equal(p.liveDetail['240:1'].fields.supply, '3');
  ok('runes latest-first unisat rows+tiles+picker cache, progress, no etch clutter');

  const itiles = p.inscList.children;
  assert.equal(itiles.length, 2, 'two Latest Inscriptions tiles');
  assert.match(itiles[0].textContent, /#1 · LIVE · h305/);
  assert.match(itiles[0].textContent, /#1 · text\/plain/);
  assert.match(itiles[0].textContent, /height 305/);
  assert.match(itiles[1].textContent, /#0 · LIVE · h261/);
  assert.ok(itiles[1].textContent.includes(insc0.slice(0, 12)),
    'inscription ID truncated in tile');
  assert.ok(!itiles[1].textContent.includes(insc0),
    'full inscription ID not in tile text');
  assert.ok(itiles[1].title.includes(insc0),
    'full inscription ID in tile title');
  assert.ok(itiles[1].title.includes(owner),
    'full owner in tile title');
  assert.ok(itiles[1].textContent.includes(owner.slice(0, 12)),
    'owner shown truncated in tile');
  itiles[1].click();
  /* KATORDINALS merge (2026-12-24): inscription detail routes to
     the canonical #ordinals/detail/<id>; #inscriptions/* stays a
     router alias. This expectation predated the merge. */
  assert.equal(p.sandbox.location.hash,
    '#ordinals/detail/' + insc0);
  const det = p.liveDetail[insc0];
  assert.equal(det.liveId, insc0, 'detail full inscription ID');
  assert.equal(det.name, '#0', 'detail inscription number prominent');
  assert.equal(det.fields.number, '0');
  assert.equal(det.fields.owner, owner);
  assert.equal(det.fields.height, '261');
  ok('inscriptions latest-first tiles #number/ID/height/owner + detail entry');
}
console.log(`explorer-gateway: ${passed}/${passed} passed`);
