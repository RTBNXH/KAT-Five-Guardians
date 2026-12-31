/* Forge order UI flow test: mocked wallet/gateway, no spend.
   Drives src/forge-order-ui.js in a stub DOM: prepare -> order
   modal -> Pay (existing signAndBroadcast) -> confirmed stage ->
   local order + Preview/Content links. Fee math asserted exact. */
import assert from 'node:assert';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { forgeOrderMath } from '../src/forge-order-ui.js';

/* Fee math: inscribe 0.05 KAT/KB = 5000 Katoshi/B, etch 0.001 flat. */
const insc = forgeOrderMath.breakdown('inscribe-file', 1000, 2, 0);
assert.equal(insc.serviceSat, 5000000);
assert.equal(insc.vsize, 197 + 250 + 250);
assert.equal(insc.networkSat, 1394);
assert.equal(insc.postageSat, 330);
assert.equal(insc.totalSat, 5000000 + 1394 + 330);
const etch = forgeOrderMath.breakdown('rune-etch', 0, 1, 0);
assert.equal(etch.serviceSat, 100000);
assert.equal(etch.totalSat, 100000 + 197 + 330);
assert.equal(forgeOrderMath.breakdown('rune-mint', 0, 1, 0)
  .serviceSat, 0);
assert.equal(forgeOrderMath.breakdown('inscribe-text', 10, null, 0)
  .totalSat, null, 'no live rate = UNKNOWN total, fail closed');
assert.equal(forgeOrderMath.validTkat(
  'tkat1p' + 'q'.repeat(58)), true);
assert.equal(forgeOrderMath.validTkat('kat1p' + 'q'.repeat(58)),
  false);
assert.equal(forgeOrderMath.validTkat('bc1qxyz'), false);

class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = []; this.parentNode = null;
    this.handlers = {}; this.attrs = {};
    this.className = ''; this.id = ''; this.hidden = false;
    this.value = ''; this.checked = false; this.disabled = false;
    this.style = {}; this._text = '';
    const self = this;
    this.classList = {
      add: (...c) => {
        const s = new Set(self.className.split(/\s+/).filter(Boolean));
        c.forEach(x => s.add(x)); self.className = [...s].join(' ');
      },
      contains: c => self.className.split(/\s+/).includes(c)
    };
  }
  get textContent() {
    return this._text + this.children.map(c => c.textContent).join('');
  }
  set textContent(v) { this._text = String(v ?? ''); this.children = []; }
  get firstChild() { return this.children[0] || null; }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c, ref) {
    c.parentNode = this;
    const i = this.children.indexOf(ref);
    if (i < 0) this.children.push(c); else this.children.splice(i, 0, c);
    return c;
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(ev, fn) { (this.handlers[ev] ??= []).push(fn); }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  focus() {}
  click() {
    (this.handlers.click || []).forEach(fn =>
      fn({ target: this, preventDefault() {}, stopPropagation() {} }));
  }
  find(pred, out = []) {
    if (pred(this)) out.push(this);
    this.children.forEach(c => c.find(pred, out));
    return out;
  }
}
const panel = new El('section');
const byId = { 'panel-forge': panel };
const intervals = [];
let stage = { stage: 'IDLE', lines: [] };
let pending = null;
let signCalls = 0;
let recovery = null;
let preparedSpecs = [];
const store = new Map();
const sandbox = {
  console, TextEncoder, TextDecoder, URL, Event: class {},
  setInterval: (fn) => { intervals.push(fn); return intervals.length; },
  setTimeout, Promise, Date, JSON, Math, Array, Object, String,
  Number, isFinite, crypto: globalThis.crypto,
  localStorage: {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v))
  },
  location: { hash: '' },
  fetch: () => Promise.reject(new Error('offline in test')),
  document: {
    head: new El('head'),
    createElement: t => new El(t),
    getElementById: id => byId[id] || panel.find(e => e.id === id)[0] || null
  }
};
sandbox.window = sandbox;
sandbox.KAT_GATEWAY = 'https://gateway.8ie8ieengine.xyz';
sandbox.__katWallet = { account: () => 'tkat1p' + 'q'.repeat(58) };
sandbox.__katForge = {
  pending: () => pending,
  state: () => stage,
  feeSelection: () => ({ tier: 'normal', rate: 2 }),
  setFeeTier: () => {},
  fees: { tiers: [
    { id: 'economy', satPerVb: 1 },
    { id: 'normal', satPerVb: 2 },
    { id: 'fast', satPerVb: 5 }] },
  prepare: (spec) => {
    preparedSpecs.push(spec);
    pending = { kind: spec.kind, title: spec.title,
      contentType: spec.contentType,
      payloadBytes: spec.payloadBytes, payloadSha256: 'a'.repeat(64) };
    stage = { stage: 'PREPARED', lines: ['PREPARED'] };
    return Promise.resolve(pending);
  },
  recovery: () => recovery,
  signAndBroadcast: () => { signCalls++; return Promise.resolve({}); }
};
const src = readFileSync(new URL('../src/forge-order-ui.js',
  import.meta.url), 'utf8').replace(/^export /gm, '');
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const tick = () => intervals.forEach(fn => fn());
assert.ok(sandbox.__katForgeOrder, 'order API exposed');

/* Text prepare -> modal opens with exact breakdown. */
await sandbox.__katForge.prepare({
  kind: 'inscribe-text', contentType: 'text/plain;charset=utf-8',
  payloadBytes: new TextEncoder().encode('x'.repeat(1000)),
  title: 'Ordinal text inscription' });
tick();
const modal = panel.find(e => e.id === 'fgx-order-modal')[0];
assert.ok(modal && modal.hidden === false, 'order modal opens');
assert.match(modal.textContent, /Inscribing Order/);
assert.match(modal.textContent, /Payment Result/);
assert.match(modal.textContent, /Start Inscribing/);
assert.match(modal.textContent, /5,000,000 Katoshi/);
assert.match(modal.textContent, /Katoshi In Item/);
assert.match(modal.textContent, /Local Orders|Order ID:/);
let orders = sandbox.__katForgeOrder.orders();
assert.equal(orders.length, 1);
assert.equal(orders[0].status, 'Pending');
assert.equal(orders[0].totalSat, 5001724);


/* Pay from another KAT wallet is the TOP payment option. */
const payLabels = modal.find(e => e.className === 'fgx-payopt')
  .map(e => e.textContent);
assert.match(payLabels[0], /Pay from another KAT wallet/);
assert.ok(modal.textContent.includes('fgx-other-pay') === false);
const otherModel = sandbox.__katForgeOrder.otherPayModel(pending);
assert.equal(otherModel.funded, false);
assert.equal(otherModel.address, 'tkat1p' + 'q'.repeat(58));
assert.equal(otherModel.amountSat, 5001724, 'exact amount shown');
/* Funded commit: amount due 0, do not pay again, reveal only. */
recovery = { title: 'Ordinal text inscription', commit: {
  txid: 'd'.repeat(64), vout: 0, amountSat: 283450,
  address: 'tkat1p' + 'z'.repeat(58) } };
const fundedModel = sandbox.__katForgeOrder.otherPayModel(pending);
assert.equal(fundedModel.funded, true);
assert.equal(fundedModel.dueSat, 0);
assert.equal(fundedModel.amountSat, 283450);
assert.equal(fundedModel.address, 'tkat1p' + 'z'.repeat(58));
recovery = null;

/* Pay wires to existing signAndBroadcast exactly once. */
const payBtn = panel.find(e => e.id === 'fgx-pay-btn')[0];
payBtn.click();
assert.equal(signCalls, 1);

/* Confirmed stage -> order confirmed + Preview/Content links. */
const inscId = 'b'.repeat(64) + 'i0';
stage = { stage: 'INSCRIBED_CONFIRMED',
  lines: ['INSCRIBED_CONFIRMED', 'Inscription: ' + inscId] };
tick();
orders = sandbox.__katForgeOrder.orders();
assert.equal(orders[0].status, 'Confirmed');
assert.equal(orders[0].inscriptionId, inscId);
const links = panel.find(e => e.tagName === 'A')
  .map(a => a.href);
assert.ok(links.includes(
  'https://gateway.8ie8ieengine.xyz/preview/' + inscId));
assert.ok(links.includes(
  'https://gateway.8ie8ieengine.xyz/content/' + inscId));
assert.ok(store.has('kat-forge-orders-v1'), 'orders persisted');

/* Bulk: submit handler queues lines 2..n, prepares item 1. */
preparedSpecs = [];
const form = new El('form');
form.attrs['data-ordpanel'] = 'text';
form.querySelector = (sel) => {
  if (sel.includes('bulk')) return { value: 'bulk' };
  if (sel.includes('textarea')) return { value: 'one\ntwo\nthree' };
  return null;
};
(panel.handlers.submit || []).forEach(fn => fn({
  target: form, preventDefault() {}, stopPropagation() {} }));
await new Promise(r => setTimeout(r, 10));
assert.equal(preparedSpecs.length, 1);
assert.equal(new TextDecoder().decode(preparedSpecs[0].payloadBytes),
  'one');
assert.deepEqual(sandbox.__katForgeOrder.bulkQueue(),
  ['two', 'three']);

/* Static shipped-file assertions. */
const idx = readFileSync(new URL('../website/index.html',
  import.meta.url), 'utf8');
for (const s of ['FORGE ORDER UI JS', 'fgx-order-modal',
  'Pay from another KAT wallet', 'fgx-other-pay',
  'ALREADY FUNDED', 'DO NOT PAY AGAIN', 'RETRY REVEAL ONLY',
  'fgx-local-orders', 'data-fgx-ns', 'Delegate — NOT LIVE',
  'Submit &amp; Pay invoice'.replace('&amp;', '&'),
  'To Multiple Addresses', 'Advanced — Parent/Child',
  'Auto-correcting image size', 'Keep original instead',
  'Auto-corrected image size',
  'Auto-correcting logo size', 'Keep original logo',
  'Auto compress logo to fit', 'fg-logo-compress',
  'logo text is', 'SVG minified'])
  assert.ok(idx.includes(s), 'index missing ' + s);
assert.ok(!idx.includes('UniSat'), 'no copied brand');
console.log('forge-order-ui: fee math + modal flow + bulk + ' +
  'local orders PASS');
