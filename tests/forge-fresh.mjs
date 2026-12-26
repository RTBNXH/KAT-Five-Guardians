/* FORGE freshness regression (2026-12-26, DeWayn live-test rule):
   the create form must be FRESH after a successful inscription
   and after leaving/returning to the FORGE panel — while Local
   Orders, funded-commit recovery records and the saved
   domain-site draft stay byte-identical. Stub DOM drives
   src/forge-order-ui.js; the panel switch is simulated by
   toggling panel.hidden + firing the MutationObserver callback,
   exactly the edge the portal produces. */
import assert from 'node:assert';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.children = []; this.parentNode = null;
    this.handlers = {}; this.attrs = {};
    this.className = ''; this.id = ''; this.hidden = false;
    this.value = ''; this.checked = false; this.disabled = false;
    this.style = {}; this._text = ''; this.files = undefined;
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
  focus() {}
  scrollIntoView() {}
  click() {
    (this.handlers.click || []).forEach(fn =>
      fn({ target: this, preventDefault() {}, stopPropagation() {} }));
  }
  find(pred, out = []) {
    if (pred(this)) out.push(this);
    this.children.forEach(c => c.find(pred, out));
    return out;
  }
  reset() {
    if (this.tagName !== 'FORM') return;
    this.find(e => ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.tagName))
      .forEach(e => {
        e.value = ''; e.checked = false;
        if (e.attrs.type === 'file') e.files = [];
      });
  }
  _match(sel) {
    if (sel === ':scope > *') return false;
    let rest = sel.trim();
    const tag = (rest.match(/^[a-zA-Z]+/) || [''])[0];
    if (tag) {
      if (this.tagName !== tag.toUpperCase()) return false;
      rest = rest.slice(tag.length);
    }
    const cls = [...rest.matchAll(/\.([\w-]+)/g)].map(m => m[1]);
    for (const c of cls) if (!this.classList.contains(c)) return false;
    const idm = rest.match(/#([\w-]+)/);
    if (idm && this.id !== idm[1]) return false;
    for (const m of rest.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)) {
      const v = this.getAttribute(m[1]);
      if (v === null) return false;
      if (m[2] !== undefined && v !== m[2]) return false;
    }
    return true;
  }
  querySelector(sel) {
    if (sel === ':scope > *') return this.children[0] || null;
    return this.find(e => e !== this && e._match(sel))[0] || null;
  }
  querySelectorAll(sel) {
    if (sel === ':scope > *') return this.children.slice();
    return this.find(e => e !== this && e._match(sel));
  }
}
function el(tag, attrs, children) {
  const e = new El(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (k === 'id') e.id = v;
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  });
  (children || []).forEach(c => e.appendChild(c));
  return e;
}
const fakeFile = { name: 'big.png', size: 90000,
  type: 'image/png', lastModified: 3 };
const fileInput = el('input', { id: 'fg-file', type: 'file' });
fileInput.files = [fakeFile];
const filesForm = el('form', { 'data-ordpanel': 'files' }, [
  el('label', { class: 'fg-drop' }, [fileInput]),
  el('button', { class: 'fg-next' })]);
const textArea = el('textarea', { name: 'text' });
textArea.value = 'my inscription text';
const textForm = el('form', { 'data-ordpanel': 'text' }, [textArea]);
const runeName = el('input', { name: 'name' });
runeName.value = 'MY•RUNE';
const etchForm = el('form', { 'data-runespanel': 'etch' }, [runeName]);
const audioTitle = el('input', { name: 'title' });
audioTitle.value = 'My Session';
const audioForm = el('form', { 'data-kind': 'Audio SVG session' },
  [audioTitle]);
const mintRune = el('input', { name: 'rune' });
mintRune.value = 'SOME•RUNE';
const mintForm = el('form', { 'data-runespanel': 'mint' }, [mintRune]);
const namesDiv = el('div', { 'data-ordpanel': 'names' });
const panel = el('section', { id: 'panel-forge' },
  [filesForm, textForm, etchForm, audioForm, mintForm, namesDiv]);
panel.hidden = false;

const observers = [];
class MOStub {
  constructor(cb) { this.cb = cb; observers.push(this); }
  observe() {}
}
const intervals = [];
let stage = { stage: 'IDLE', lines: [] };
let pending = null;
const store = new Map();
const RECOVERY = JSON.stringify([{ id: 'site-1', domain: 'killah.kat',
  commitTxid: 'c'.repeat(64), reserveSat: 10627 }]);
const DRAFT = JSON.stringify({ name: 'nexthustle.kat', bytes: 38908 });
store.set('kat_forge_recovery_v1', RECOVERY);
store.set('kat_domain_site_draft', DRAFT);
const sandbox = {
  console, TextEncoder, TextDecoder, URL, Event: class {},
  MutationObserver: MOStub,
  setInterval: (fn) => { intervals.push(fn); return intervals.length; },
  setTimeout, Promise, Date, JSON, Math, Array, Object, String,
  Number, isFinite, crypto: globalThis.crypto,
  localStorage: {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  },
  location: { hash: '' },
  fetch: () => Promise.reject(new Error('offline in test')),
  document: {
    head: new El('head'),
    createElement: t => new El(t),
    getElementById: id => panel.find(e => e.id === id)[0] || null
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
    { id: 'economy', satPerVb: 1 }, { id: 'normal', satPerVb: 2 },
    { id: 'fast', satPerVb: 5 }] },
  prepare: (spec) => {
    pending = { kind: spec.kind, title: spec.title,
      contentType: spec.contentType,
      payloadBytes: spec.payloadBytes, payloadSha256: 'a'.repeat(64) };
    stage = { stage: 'PREPARED', lines: ['PREPARED'] };
    return Promise.resolve(pending);
  },
  signAndBroadcast: () => Promise.resolve({})
};
const src = readFileSync(new URL('../src/forge-order-ui.js',
  import.meta.url), 'utf8').replace(/^export /gm, '');
vm.createContext(sandbox);
vm.runInContext(src, sandbox);
const tick = () => intervals.forEach(fn => fn());
const fireObservers = () => observers.forEach(o => o.cb());
tick();
const katName = panel.find(e => e.id === 'fgx-kat-name')[0];
assert.ok(katName, 'names (.kat) input built');
katName.value = 'coolname.kat';
const banner = panel.find(e => e.id === 'fgx-over-banner')[0];
assert.ok(banner && banner.hidden === false,
  'oversized file shows the compressor banner before any reset');

function assertFresh(label) {
  assert.equal(textArea.value, '', label + ': text cleared');
  assert.equal(runeName.value, '', label + ': rune name cleared');
  assert.equal(audioTitle.value, '', label + ': audio title cleared');
  assert.equal(mintRune.value, '', label + ': mint rune cleared');
  assert.equal(katName.value, '', label + ': .kat name cleared');
  assert.ok(!fileInput.files || fileInput.files.length === 0,
    label + ': file selection cleared');
  assert.equal(banner.hidden, true, label + ': banner hidden');
}
function assertPreserved(label) {
  assert.equal(store.get('kat_forge_recovery_v1'), RECOVERY,
    label + ': funded-commit recovery record byte-identical ' +
    '(RETRY REVEAL data untouched)');
  assert.equal(store.get('kat_domain_site_draft'), DRAFT,
    label + ': saved domain-site draft untouched, not auto-filled');
}

/* Scenario 1: leave FORGE (panel hidden) and return -> fresh. */
panel.hidden = true;
fireObservers();
assertFresh('leave');
assertPreserved('leave');
panel.hidden = false;
fireObservers();
assertFresh('return');

/* Scenario 2: successful inscription -> form clears itself. */
textArea.value = 'second project';
runeName.value = 'NEW•RUNE';
katName.value = 'other.kat';
fileInput.files = [fakeFile];
await sandbox.__katForge.prepare({
  kind: 'inscribe-text', contentType: 'text/plain;charset=utf-8',
  payloadBytes: new TextEncoder().encode('second project'),
  title: 'Ordinal text inscription' });
tick();
const modal = panel.find(e => e.id === 'fgx-order-modal')[0];
assert.ok(modal && modal.hidden === false, 'order modal opened');
const inscId = 'b'.repeat(64) + 'i0';
stage = { stage: 'INSCRIBED_CONFIRMED',
  lines: ['INSCRIBED_CONFIRMED', 'Inscription: ' + inscId] };
tick();
assertFresh('success');
assertPreserved('success');
const orders = sandbox.__katForgeOrder.orders();
assert.equal(orders.length, 1, 'Local Orders history preserved');
assert.equal(orders[0].status, 'Confirmed');
assert.equal(orders[0].inscriptionId, inscId);
assert.ok(store.has('kat-forge-orders-v1'), 'orders persisted');

console.log('forge-fresh: success-clear + leave/return-clear + ' +
  'recovery/draft/orders preserved PASS');
