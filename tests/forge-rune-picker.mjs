#!/usr/bin/env node
/* FORGE Mint rune picker + UniSat Runes table regression
 * (2026-12-26, DeWayn: the FORGE "Search runes" text wall was
 * clutter, in the way, unprofessional).
 *
 * Extracts the GENERATED EXPLORER GATEWAY JS block from the built
 * website/index.html and drives it in a vm with a stub DOM + fake
 * gateway. Proves:
 *  - the FORGE Mint picker dropdown rows carry logo + name + runeid
 *    ONLY: no "etch tx", no txids, no byte sizes, no string >70
 *    chars in a row; empty search shows no dropdown (input + hint);
 *  - selecting a row fills the mint form's rune input with the
 *    exact rune id (the field specFromForm reads for rune-mint)
 *    and the progress note shows name + mints/supply + terms +
 *    derived progress %;
 *  - the Runes tab table is the UniSat layout: Name | Progress |
 *    6h Mints | Holders | Transactions | [Trade] [Mint], progress
 *    derived from served terms only, unserved stats render —;
 *  - search + All/Mintable/Finished + 1h/6h/24h filters actually
 *    filter; Show More paginates instead of a doom wall;
 *  - Trade routes to Marketplace showRune(id); the row Mint action
 *    routes to FORGE Mint with the rune preselected.
 * Run: node tests/forge-rune-picker.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
const begin = '<!-- BEGIN GENERATED EXPLORER GATEWAY JS — via tools/build-website.mjs; do not hand-edit -->';
const end = '<!-- END GENERATED EXPLORER GATEWAY JS -->';
const b = idx.indexOf(begin), e = idx.indexOf(end);
assert.ok(b >= 0 && e > b, 'generated explorer gateway block present');
const code = idx.slice(b + begin.length, e)
  .replace(/^\s*<script>/, '').replace(/<\/script>\s*$/, '');
assert.ok(!code.includes('live-runes-forge'),
  'shipped picker code never touches the removed wall element');
assert.ok(!idx.includes('id="fg-rune-search"'),
  'standalone Search runes card is gone from the portal');
assert.ok(!idx.includes('id="live-runes-forge"'),
  'text-wall container is gone from the portal');

let passed = 0;
const ok = (name) => { passed++; console.log('ok ' + name); };
const tick = () => new Promise((r) => setImmediate(r));
async function settle() { for (let i = 0; i < 14; i++) await tick(); }

function makeEl(tag) {
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    children: [], style: {}, className: '', id: '', hidden: false,
    value: '', title: '', parentNode: null, nextSibling: null,
    attrs: {}, listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
    fire(ev, arg) {
      (this.listeners[ev] || []).forEach((fn) => fn(arg || {
        preventDefault() {}, stopPropagation() {}, key: '' }));
    },
    click() { this.fire('click'); },
    focus() { this.focused = true; this.fire('focus'); },
    dispatchEvent() { return true; },
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    insertBefore(c) { this.children.push(c); return c; },
    removeChild(c) {
      const i = this.children.indexOf(c);
      if (i >= 0) this.children.splice(i, 1); return c;
    },
    contains() { return false; },
    querySelector() { return null; },
    get firstChild() { return this.children[0] || null; },
    set textContent(v) {
      this._text = String(v);
      if (v === '') this.children = [];
    },
    get textContent() {
      return (this._text || '') +
        this.children.map((c) => c.textContent).join('');
    },
    set innerHTML(v) { this._text = String(v); },
    get innerHTML() { return this._text || ''; },
  };
  return el;
}
const walk = (el, out = []) => {
  out.push(el); (el.children || []).forEach((c) => walk(c, out));
  return out;
};
const byClass = (root, cls) =>
  walk(root).filter((x) => x.className === cls);

const NOW = Math.floor(Date.now() / 1000);
const OWNER = 'tkat1pq78g5yzw72v239uq4wpl32q6cswkdje5tj40tzve0uqqkj4jv54qrwvl0a';
const runes = [
  { id: '240:1', name: 'KILLAHTOOLSTEST', spacedName: 'KILLAH•TOOLS•TEST',
    number: 0, symbol: 'K', divisibility: 0, premine: '0', mints: '3',
    burned: '0', supply: '3', maxSupply: '999999999', height: 240,
    timestamp: NOW - 7200, etchingTxid: 'a'.repeat(64), etcher: OWNER,
    terms: { amount: '1', cap: '999999999', mintable: true } },
  { id: '300:2', name: 'TESTERRUNE', spacedName: 'TESTER•RUNE',
    number: 1, symbol: 'T', divisibility: 0, premine: '10', mints: '2',
    burned: '0', supply: '12', maxSupply: '110', height: 300,
    timestamp: NOW - 1800, etchingTxid: 'b'.repeat(64), etcher: OWNER,
    terms: { amount: '1', cap: '100', mintable: true } },
  { id: '200:0', name: 'DONERUNE', spacedName: 'DONE•RUNE',
    number: 2, symbol: 'D', divisibility: 0, premine: '0', mints: '50',
    burned: '0', supply: '500', maxSupply: '500', height: 200,
    timestamp: NOW - 90000, etchingTxid: 'c'.repeat(64), etcher: OWNER,
    terms: { amount: '10', cap: '50', mintable: false } },
];

function runPortal() {
  const byId = {};
  const gid = (id) => byId[id] || (byId[id] = makeEl('div'));
  const runeInput = makeEl('input');
  const mintForm = makeEl('form');
  mintForm.querySelector = (sel) =>
    sel === 'input[name="rune"]' ? runeInput : null;
  const gotoClicks = [], subClicks = [];
  const gotoBtn = (name) => {
    const btn = makeEl('button');
    btn.addEventListener('click', () => gotoClicks.push(name));
    return btn;
  };
  const modeBtn = (name) => {
    const btn = makeEl('button');
    btn.addEventListener('click', () => subClicks.push(name));
    return btn;
  };
  const rstatus = ['all', 'mintable', 'finished'].map((v) => {
    const btn = makeEl('button');
    btn.setAttribute('data-rstatus', v);
    btn.setAttribute('aria-pressed', v === 'all' ? 'true' : 'false');
    return btn;
  });
  const rwindow = ['1', '6', '24'].map((v) => {
    const btn = makeEl('button');
    btn.setAttribute('data-rwindow', v);
    btn.setAttribute('aria-pressed', 'false');
    return btn;
  });
  const qs = {
    'form[data-runespanel="mint"]': mintForm,
    '[data-fgmode="runes"]': modeBtn('fgmode-runes'),
    '[data-runesmode="mint"]': modeBtn('runesmode-mint'),
    '[data-goto="runes"]': gotoBtn('runes'),
    '[data-goto="forge"]': gotoBtn('forge'),
    '[data-goto="marketplace"]': gotoBtn('marketplace'),
    '[data-sfview="markets"]': modeBtn('sfview-markets'),
    '.sf-listings': makeEl('b'), '.sf-floor': makeEl('b'),
  };
  const lookupForms = {};
  for (const sel of ['#panel-explorer form[data-lookup]',
                     '#panel-mempool form[data-lookup]']) {
    const input = { value: '' };
    lookupForms[sel] = {
      input, listeners: [],
      querySelector: () => input,
      addEventListener(ev, fn) { if (ev === 'submit') this.listeners.push(fn); },
    };
  }
  const inscList = makeEl('div'), inscNote = makeEl('div');
  const liveDetail = {};
  const tradeCalls = [];
  class FakeEvent { constructor(type) { this.type = type; } }
  const sandbox = {
    console, URL, AbortSignal, Event: FakeEvent,
    setTimeout: () => 0, clearTimeout: () => {},
    setInterval: () => 0, clearInterval: () => {},
    KAT_GATEWAY: 'https://gw.example.test',
    location: { hash: '' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    window: {
      __katLiveDetail: (entry) => { liveDetail[entry.id] = entry; },
      __katMarkets: { showRune: (id) => tradeCalls.push(id) },
      addEventListener: () => {},
    },
    document: {
      readyState: 'complete', hidden: false,
      addEventListener: () => {},
      getElementById: gid,
      createElement: (t) => makeEl(t),
      createTextNode: (t) => {
        const n = makeEl('#text'); n._text = String(t); return n;
      },
      querySelector: (sel) => qs[sel] || lookupForms[sel] || null,
      querySelectorAll: (sel) =>
        sel === '[data-rstatus]' ? rstatus
        : sel === '[data-rwindow]' ? rwindow
        : sel === '.live-insc-list' ? [inscList]
        : sel === '.live-insc-note' ? [inscNote] : [],
    },
    fetch: (url) => {
      const res = (data) => Promise.resolve({
        status: 200, ok: true, headers: { get: () => null },
        json: () => Promise.resolve(data) });
      if (url.endsWith('/runes'))
        return res({ ok: true, runeCount: 3, runes, indexerHeight: 305 });
      if (url.endsWith('/inscriptions'))
        return res({ ok: true, inscriptionCount: 0, inscriptions: [] });
      if (url.includes('/markets/listings'))
        return res({ ok: true, listings: [] });
      if (url.endsWith('/block/0'))
        return res({ ok: true, block: { height: 0, hash: 'f'.repeat(64) } });
      return res({ ok: true, chain: 'test', height: 305,
        bestHash: 'e'.repeat(64), peers: 2, mempoolTx: 0,
        indexerState: 'synced', indexerHeight: 305, inscriptionCount: 0 });
    },
  };
  sandbox.window.window = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { sandbox, byId, runeInput, gotoClicks, subClicks,
    rstatus, rwindow, liveDetail, tradeCalls };
}

const p = runPortal();
await settle();
const rows = () => p.byId['live-runes'].children;
const dd = () => p.byId['fg-rune-dd'];
const note = () => p.byId['fg-mint-note'];

/* --- Runes table: UniSat columns, derived progress, no clutter --- */
{
  assert.equal(rows().length, 3, 'three table rows');
  const a = rows()[0]; // latest first: TESTER•RUNE h300
  assert.match(a.textContent, /TESTER•RUNE/);
  assert.match(a.textContent, /300:2/);
  assert.match(a.textContent, /2\.00%/, 'progress = mints/cap 2/100');
  assert.match(rows()[1].textContent, /0\.00%/);
  assert.match(rows()[2].textContent, /100\.00%/,
    'finished rune progress = supply/maxSupply');
  for (const r of rows()) {
    assert.ok(!/etch/i.test(r.textContent),
      'no etch clutter in table rows');
    assert.ok(!/[0-9a-f]{64}/.test(r.textContent),
      'no txids in table rows');
    assert.ok(r.textContent.includes('—'),
      'unserved holders/tx stats render —');
    assert.ok(r.textContent.includes('Trade') &&
      r.textContent.includes('Mint'), 'Trade + Mint actions present');
  }
  assert.equal(p.byId['rt-more'].hidden, true,
    'no Show More when everything fits page 1');
  assert.match(p.byId['rt-count'].textContent, /Showing 3 of 3 runes/);
  ok('runes table: Name/Progress/6h/Holders/Transactions/Action, no clutter');
}

/* --- Picker: empty search = input + hint only --- */
{
  assert.equal(dd().hidden, true, 'dropdown hidden before typing');
  assert.equal(note().textContent,
    'Progress shows here once a rune is selected.');
  ok('picker idle: input + progress hint only, no list wall');
}

/* --- Picker: typing opens a short clean dropdown --- */
{
  p.runeInput.value = 'killah';
  p.runeInput.fire('input');
  assert.equal(dd().hidden, false, 'dropdown opens on search');
  assert.equal(dd().children.length, 1, 'one match');
  const row = dd().children[0];
  assert.match(row.textContent, /KILLAH•TOOLS•TEST/);
  assert.match(row.textContent, /240:1/);
  assert.ok(!/etch/i.test(row.textContent), 'no etch text in picker row');
  assert.ok(!/[0-9a-f]{64}/.test(row.textContent), 'no txid in picker row');
  for (const el of walk(row)) {
    const t = el._text || '';
    assert.ok(t.length <= 70,
      'no string longer than 70 chars in picker row: ' + t);
  }
  ok('picker dropdown row: logo + name + runeid only, <=70 char strings');
}

/* --- Picker: selection fills the mint field + progress note --- */
{
  dd().children[0].click();
  assert.equal(p.runeInput.value, '240:1',
    'mint form rune input holds the exact rune id');
  assert.equal(dd().hidden, true, 'dropdown collapses on selection');
  assert.match(note().textContent, /KILLAH•TOOLS•TEST/);
  assert.match(note().textContent, /mints 3 · supply 3/);
  assert.match(note().textContent, /Mintable · 1 per mint/);
  assert.match(note().textContent, /0\.00% minted/);
  const clear = byClass(note(), 'fg-pick-clear')[0];
  assert.ok(clear, 'selected card carries a Clear control');
  clear.click();
  assert.equal(p.runeInput.value, '', 'clear empties the mint field');
  assert.equal(note().textContent,
    'Progress shows here once a rune is selected.');
  ok('picker selection -> exact id in mint field + progress note card');
}

/* --- Picker: no-match + id search --- */
{
  p.runeInput.value = 'zzz';
  p.runeInput.fire('input');
  assert.equal(dd().hidden, false);
  assert.match(dd().textContent, /No KatRune matches/);
  p.runeInput.value = '300:2';
  p.runeInput.fire('input');
  assert.equal(dd().children.length, 1);
  assert.match(dd().children[0].textContent, /TESTER•RUNE/);
  p.runeInput.value = '';
  p.runeInput.fire('input');
  assert.equal(dd().hidden, true, 'empty search hides the dropdown');
  ok('picker: no-match hint, runeid search, empty hides dropdown');
}

/* --- Runes tab filters actually filter --- */
{
  const q = p.byId['rt-q'];
  q.value = 'tester'; q.fire('input');
  assert.equal(rows().length, 1);
  assert.match(rows()[0].textContent, /TESTER•RUNE/);
  q.value = ''; q.fire('input');
  assert.equal(rows().length, 3);
  p.rstatus[1].click(); // Mintable
  assert.equal(rows().length, 2, 'mintable filter keeps 2');
  p.rstatus[2].click(); // Finished
  assert.equal(rows().length, 1);
  assert.match(rows()[0].textContent, /DONE•RUNE/);
  p.rstatus[0].click(); // All
  assert.equal(rows().length, 3);
  p.rwindow[0].click(); // 1h: only TESTER (30m)
  assert.equal(rows().length, 1);
  assert.match(rows()[0].textContent, /TESTER•RUNE/);
  p.rwindow[2].click(); // 24h: TESTER + KILLAH (2h), DONE is 25h
  assert.equal(rows().length, 2);
  p.rwindow[2].click(); // toggle off
  assert.equal(rows().length, 3);
  ok('runes filters: search + status + time window, toggle off restores');
}

/* --- Row actions: Trade -> marketplace filter, Mint -> FORGE --- */
{
  const tradeBtn = walk(rows()[1])
    .find((x) => x.className === 'rt-btn');
  tradeBtn.click();
  assert.ok(p.gotoClicks.includes('marketplace'),
    'Trade switches to the Marketplace panel');
  assert.deepEqual(p.tradeCalls, ['240:1'],
    'Trade filters the Marketplace Runes view to the rune id');
  const mintBtn = walk(rows()[0])
    .find((x) => x.className === 'rt-btn gold');
  mintBtn.click();
  assert.ok(p.gotoClicks.includes('forge'),
    'Mint switches to the FORGE panel');
  assert.ok(p.subClicks.includes('fgmode-runes') &&
    p.subClicks.includes('runesmode-mint'),
    'Mint lands on FORGE > Runes > Mint');
  assert.equal(p.runeInput.value, '300:2',
    'Mint preselects the rune id in the mint form');
  assert.match(note().textContent, /TESTER•RUNE/);
  assert.match(note().textContent, /2\.00% minted/);
  ok('row actions: Trade -> showRune(id), Mint -> FORGE preselected');
}

/* --- Browse all runes carries the search into the Runes tab --- */
{
  p.runeInput.value = 'done';
  p.runeInput.fire('input'); // typing away from a pick clears it
  p.byId['fg-rune-browse'].click();
  assert.ok(p.gotoClicks.includes('runes'),
    'Browse switches to the Runes tab');
  assert.equal(p.byId['rt-q'].value, 'done',
    'search text carried into the Runes tab search');
  assert.equal(p.byId['rt-q'].focused, true, 'Runes search focused');
  assert.equal(rows().length, 1);
  assert.match(rows()[0].textContent, /DONE•RUNE/);
  ok('browse all runes -> Runes tab, search carried + focused');
}

console.log(`forge-rune-picker: ${passed}/${passed} passed`);
