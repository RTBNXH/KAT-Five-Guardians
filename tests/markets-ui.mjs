/* Portal markets-ui builders (src/markets-ui.js) — exact
 * window.cat signMarketPsbt packet-v4 params for list/buy/
 * cancel, loaded in a vm with a stub DOM (no network, no
 * signing). Wallet-side validation of these exact params is
 * covered by katordinals-wallet/tests/market-psbt.mjs; gateway
 * acceptance by tools/markets.test.mjs.
 * Run: node tests/markets-ui.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src', 'markets-ui.js'), 'utf8');
const sandbox = { console, crypto, AbortSignal, URL,
  fetch: () => Promise.reject(new Error('no net in test')),
  document: { readyState: 'complete', getElementById: () => null,
    addEventListener: () => {} },
  window: {} };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const M = sandbox.__katMarkets;
assert.ok(M, '__katMarkets exported');

const SELLER = 'tkat1p' + 'q'.repeat(58);
const BUYER = 'tkat1p' + 'p'.repeat(58);
const INSC = 'ab'.repeat(32) + 'i0';
const ATX = 'cd'.repeat(32);
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok ' + name); };

test('fee math exact ceil 1.5%', () => {
  assert.equal(M.feeSat(100000000), 1500000);
  assert.equal(M.feeSat(22000), 330);
  assert.equal(M.feeSat(22001), 331);
  assert.equal(M.FEE_RECIPIENT,
    'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj');
});

test('resolveAsset inscription + rune from gateway view', () => {
  const view = {
    utxos: [{ txid: ATX, vout: 0, valueSat: 330, protected: true,
      spendable: false, confirmations: 10 }],
    inscriptions: [{ id: INSC, location: { txid: ATX, vout: 0 } }],
    runeOutpoints: [] };
  assert.deepEqual({ ...M.resolveAsset('inscription', INSC, SELLER, view) },
    { kind: 'inscription', id: INSC, txid: ATX, vout: 0, amountSat: 330 });
  assert.throws(() => M.resolveAsset('inscription', INSC, SELLER,
    { utxos: [], inscriptions: [], runeOutpoints: [] }),
    /not in your connected wallet/);
  const rview = {
    utxos: [{ txid: ATX, vout: 1, valueSat: 330, protected: true,
      spendable: false, confirmations: 10 }],
    inscriptions: [],
    runeOutpoints: [{ txid: ATX, vout: 1,
      balances: [{ id: '240:1', amount: '999' }] }] };
  const r = M.resolveAsset('rune', '240:1', SELLER, rview);
  assert.equal(r.runeAmount, '999');
  assert.equal(r.runeId, '240:1');
  // Multi-rune outpoint is not a whole-outpoint listing.
  rview.runeOutpoints[0].balances.push({ id: '241:1', amount: '1' });
  assert.throws(() => M.resolveAsset('rune', '240:1', SELLER, rview),
    /exactly one outpoint/);
});

test('buildListParams is the wallet dummy-template', () => {
  const asset = { kind: 'inscription', id: INSC, txid: ATX, vout: 0,
    amountSat: 330 };
  const p = M.buildListParams(asset, SELLER, 1000000, 1893456000000);
  assert.equal(p.action, 'list');
  assert.equal(p.marketFeeSat, 15000);
  assert.equal(p.psbt.sighashType, 0x83);
  assert.equal(p.psbt.feeSat, 0);
  assert.deepEqual({ ...p.psbt.inputs[0] },
    { role: 'dummy-placeholder', txid: '0'.repeat(64),
      vout: 4294967295, amountSat: 0 });
  assert.equal(p.psbt.inputs[1].role, 'asset');
  assert.equal(p.psbt.inputs[1].inscribed, true);
  assert.ok(!('locked' in p.psbt.inputs[1]));
  assert.deepEqual(p.psbt.outputs.map((o) => o.role),
    ['asset', 'seller-payment', 'market-fee']);
  assert.equal(p.psbt.outputs[0].amountSat, 330);
  assert.equal(p.psbt.outputs[0].address, SELLER);
  assert.equal(p.psbt.outputs[1].amountSat, 1000000);
  assert.equal(p.psbt.outputs[2].address, M.FEE_RECIPIENT);
  assert.equal(p.psbt.outputs[2].amountSat, 15000);
});

const listing = { id: 'listing-1', assetType: 'inscription',
  assetId: INSC, sellerAddress: SELLER,
  outpoint: { txid: ATX, vout: 0 }, assetValueSat: 330,
  priceSat: 1000000, feeSat: 15000,
  expiresAt: 1893456000, sellerSigHex: 'ab'.repeat(64) };
const buyerUtxos = [
  { txid: '11'.repeat(32), vout: 0, valueSat: 1000,
    protected: false, spendable: true, confirmations: 5 },
  { txid: '22'.repeat(32), vout: 1, valueSat: 2000000,
    protected: false, spendable: true, confirmations: 5 },
  { txid: '33'.repeat(32), vout: 0, valueSat: 5000000,
    protected: true, spendable: false, confirmations: 5 }];

test('buildBuyParams dummy+payment, exact fee, change', () => {
  const p = M.buildBuyParams(listing, BUYER, buyerUtxos, 1);
  assert.equal(p.action, 'buy');
  assert.equal(p.sellerSigHex, listing.sellerSigHex);
  assert.equal(p.listingExpiresAt, listing.expiresAt * 1000);
  assert.deepEqual(p.psbt.inputs.map((i) => i.role),
    ['dummy', 'asset', 'payment']);
  assert.equal(p.psbt.inputs[0].txid, '11'.repeat(32)); // smallest dummy
  assert.equal(p.psbt.inputs[1].sighashType, 0x83);
  assert.deepEqual(p.psbt.outputs.map((o) => o.role),
    ['asset', 'seller-payment', 'market-fee', 'change']);
  assert.equal(p.psbt.outputs[0].amountSat, 1330); // dummy + postage
  assert.equal(p.psbt.outputs[0].address, BUYER);
  const inSum = p.psbt.inputs.reduce((s, i) => s + i.amountSat, 0);
  const outSum = p.psbt.outputs.reduce((s, o) => s + o.amountSat, 0);
  assert.equal(inSum, outSum + p.psbt.feeSat); // value conserved
  assert.equal(p.psbt.feeSat,
    Math.ceil(M.marketVsize(p.psbt.inputs, p.psbt.outputs) * 1 - 1e-9));
  assert.ok(p.psbt.outputs[3].amountSat >= 330);
});

test('buildBuyParams rune runestone canonical bytes', () => {
  // Known answer: pointer 0 + edict 240:1 amount 999 -> output 0,
  // byte-identical to wallet forge-runes encodeRunestone.
  assert.equal(M.runestoneHex('240:1', '999'),
    '6a5d09160000f00101e70700');
  const rl = { ...listing, assetType: 'rune', assetId: '240:1',
    runeAmount: '999' };
  const p = M.buildBuyParams(rl, BUYER, buyerUtxos, 2);
  assert.deepEqual(p.psbt.outputs.map((o) => o.role),
    ['asset', 'seller-payment', 'market-fee', 'opreturn', 'change']);
  assert.equal(p.psbt.outputs[3].dataHex, '6a5d09160000f00101e70700');
  assert.equal(p.psbt.inputs[1].locked, true);
  assert.ok(!('inscribed' in p.psbt.inputs[1]));
  const inSum = p.psbt.inputs.reduce((s, i) => s + i.amountSat, 0);
  const outSum = p.psbt.outputs.reduce((s, o) => s + o.amountSat, 0);
  assert.equal(inSum, outSum + p.psbt.feeSat);
});

test('buildBuyParams honest refusals', () => {
  assert.throws(() => M.buildBuyParams(
    { ...listing, sellerSigHex: null }, BUYER, buyerUtxos, 1),
    /No seller signature revealed/);
  assert.throws(() => M.buildBuyParams(listing, SELLER, buyerUtxos, 1),
    /self-buy/);
  assert.throws(() => M.buildBuyParams(listing, BUYER,
    [buyerUtxos[2]], 1), /No spendable dummy/);
  assert.throws(() => M.buildBuyParams(
    { ...listing, feeSat: 1 }, BUYER, buyerUtxos, 1), /feeSat/);
  assert.throws(() => M.buildBuyParams(listing, BUYER,
    [buyerUtxos[0]], 1), /Insufficient/);
});

test('buildCancelParams exact wallet shape', () => {
  const p = M.buildCancelParams(listing, SELLER,
    'cancel-nonce-000001', 1893456000000);
  assert.equal(p.action, 'cancel');
  assert.equal(p.listingId, 'listing-1');
  assert.equal(p.priceSat, 1000000);
  assert.equal(p.marketFeeSat, 15000);
  assert.equal(p.nonce, 'cancel-nonce-000001');
  assert.equal(p.expiresAt, 1893456000000);
  assert.ok(!('psbt' in p));
});

test('bearer warning is honest about delist vs revoke', () => {
  assert.match(M.BEARER_WARNING, /bearer instrument/);
  assert.match(M.BEARER_WARNING, /orderbook \(off-chain\)/);
  assert.match(M.BEARER_WARNING, /move the asset UTXO/);
  assert.match(src, /Delist offer/);
  assert.match(src, /Listing = signed offer in orderbook \(off-chain\)\. Sale settles on-chain in one tx\. Delist removes offer; to fully revoke signed offer move the UTXO\./);
  assert.match(src, /kmkt-art/);
  assert.match(src, /kmkt-price-big/);
  assert.ok(!src.includes('ex.className="kmkt-explain"'),
    'per-card explain repeat removed (doomscroll)');
  assert.match(src, /Content \/ Raw/);
  assert.match(src, /sellerSigPresent/);
  assert.ok(!src.includes('l.sellerSigHex?'),
    'render must not read sig from listing view');
});

sandbox.KAT_GATEWAY = 'https://gateway.example';
let revealBody = null;
sandbox.fetch = (url, opts) => {
  revealBody = { url, body: JSON.parse(opts.body) };
  return Promise.resolve({ status: 200, json: () => Promise.resolve(
    { ok: true, sellerSigHex: 'cd'.repeat(64) }) });
};
const revealed = await M.revealListing(
  { id: 'listing-1', priceSat: 1000000 }, BUYER);
assert.equal(revealBody.url, 'https://gateway.example/markets/reveal');
assert.deepEqual(revealBody.body,
  { listingId: 'listing-1', buyerAddress: BUYER });
assert.equal(revealed.sellerSigHex, 'cd'.repeat(64));
sandbox.fetch = () => Promise.resolve({ status: 409,
  json: () => Promise.resolve(
    { ok: false, error: 'LISTING_NOT_ACTIVE' }) });
await assert.rejects(
  M.revealListing({ id: 'listing-1' }, BUYER),
  /did not reveal.*delisted, expired, sold/);
console.log('ok revealListing buy-time reveal + closed refusal');
passed++;

/* Declutter (2026-12-26): sticky sub-tabs (All/Inscriptions/
 * Runes), one filtered view at a time, card grid, Show More
 * pagination at PAGE_SIZE — no doom-scroll. Minimal fake DOM;
 * readyState "loading" keeps init()/load() from firing. */
{
  class El {
    constructor(tag) { this.tagName = tag; this.children = [];
      this.listeners = {}; this.attrs = {}; this.className = '';
      this.style = {}; this._text = ''; }
    get firstChild() { return this.children[0] || null; }
    appendChild(c) { this.children.push(c); return c; }
    removeChild(c) { const i = this.children.indexOf(c);
      if (i >= 0) this.children.splice(i, 1); return c; }
    insertBefore(c) { this.children.push(c); return c; }
    setAttribute(k, v) { this.attrs[k] = v; }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener(k, fn) { this.listeners[k] = fn; }
    set textContent(v) { this._text = String(v); this.children = []; }
    get textContent() { return this._text +
      this.children.map((c) => c.textContent || '').join(''); }
  }
  const box = new El('div');
  const sb2 = { console, crypto, AbortSignal, URL,
    fetch: () => Promise.reject(new Error('no net in test')),
    document: { readyState: 'loading',
      getElementById: (id) => (id === 'kmkt-list' ? box : null),
      createElement: (t) => new El(t),
      createTextNode: (t) => ({ textContent: String(t) }),
      addEventListener: () => {} },
    window: {} };
  sb2.window = sb2;
  vm.createContext(sb2);
  vm.runInContext(src, sb2);
  const M2 = sb2.__katMarkets;
  const all = (el, cls, out = []) => { if (el.className === cls) out.push(el);
    (el.children || []).forEach((c) => all(c, cls, out)); return out; };
  const mk = (i, type) => ({ id: 'l' + i, assetType: type,
    assetId: type === 'rune' ? '240:1' : INSC, priceSat: 1000000,
    feeSat: 15000, sellerAddress: SELLER, status: 'active',
    sellerSigPresent: true });
  const listings = [];
  for (let i = 0; i < 30; i++) listings.push(mk(i, 'inscription'));
  listings.push(mk(99, 'rune'));
  test('declutter: grid + first page of 24 + count + Show More', () => {
    assert.equal(M2.PAGE_SIZE, 24);
    M2.render(listings);
    assert.equal(all(box, 'kmkt-card').length, 24);
    assert.equal(all(box, 'kmkt-cards').length >= 1, true);
    assert.match(box.textContent, /Showing 24 of 31 listing\(s\)/);
    const more = all(box, 'btn kmkt-more');
    assert.equal(more.length, 1);
    more[0].listeners.click();
    assert.equal(all(box, 'kmkt-card').length, 31);
    assert.equal(all(box, 'btn kmkt-more').length, 0);
    assert.match(box.textContent, /Showing 31 of 31 listing\(s\)/);
  });
  test('declutter: sub-tabs show one filtered view at a time', () => {
    M2.render(listings);
    const tabs = all(box, 'btn kmkt-tab');
    assert.equal(tabs.length, 5);
    assert.deepEqual(tabs.map((t) => t.textContent),
      ['All (31)', 'Inscriptions (30)', 'Plots (0)', 'Citizens (0)', 'KATRUNES (1)']);
    tabs[4].listeners.click(); // Runes
    assert.equal(all(box, 'kmkt-card').length, 1);
    assert.match(box.textContent, /Showing 1 of 1 listing\(s\) in KATRUNES/);
    tabs[1].listeners.click(); // Inscriptions, back to page 1
    assert.equal(all(box, 'kmkt-card').length, 24);
    tabs[2].listeners.click(); // Plots — none classified in this fixture
    assert.match(box.textContent, /No active KATLAS plot listings right now/);
  });
  test('showRune: Trade lands on the one-KatRune filtered view + clear chip', () => {
    const mixed = [
      { ...mk(1, 'rune'), assetId: '240:1' },
      { ...mk(2, 'rune'), assetId: '300:2' },
      { ...mk(3, 'rune'), assetId: '300:2' },
      mk(4, 'inscription')];
    M2.render(mixed);
    M2.showRune('300:2');
    assert.equal(all(box, 'kmkt-card').length, 2,
      'only the target rune listings show');
    assert.match(box.textContent, /for rune 300:2/);
    const chip = all(box, 'btn kmkt-tab')
      .find((t) => /show all/.test(t.textContent));
    assert.ok(chip, 'clear-rune-filter chip rendered');
    chip.listeners.click();
    assert.equal(all(box, 'kmkt-card').length, 3,
      'clearing returns to the KATRUNES sub-tab (all rune listings)');
    M2.showRune('999:9');
    assert.match(box.textContent, /No active listings for rune 999:9/);
  });
}

console.log(`markets-ui: ${passed} tests passed`);
