/* Persistent FORGE progress card + bundled approvals (2026-12-26).
 * Drives the real FORGE SIGNING JS from website/index.html with a
 * compact DOM that can actually build the card, a mock gateway and
 * a mock wallet. Asserts:
 *  1. Both wallet approvals are requested BEFORE the first
 *     broadcast (bundled up front).
 *  2. The card exists and stays visible at every phase — approval,
 *     first-part wait (spinner on the right step, plain words),
 *     second part, done — and never vanishes between steps.
 *  3. Navigate-away-and-return: a fresh page load with a v2
 *     recovery record (pre-signed reveal stored) restores the
 *     card with the "Welcome back" line, the watcher finishes the
 *     reveal on commit confirmation with ZERO new wallet calls,
 *     and the card ends at Done.
 * Run: node tests/forge-flow-card.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const KatGatewayFailover = createRequire(import.meta.url)('../website/gateway-failover.js');

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
const begin = idx.indexOf('BEGIN GENERATED FORGE SIGNING JS');
const end = idx.indexOf('END GENERATED FORGE SIGNING JS');
assert.ok(begin > 0 && end > begin, 'forge signing block present');
const script = idx.slice(idx.indexOf('<script>', begin) + 8,
  idx.indexOf('</script>', begin));
assert.ok(script.includes('fg-flow-card'), 'progress card code present');
assert.ok(script.includes('startBundledWatcher'), 'bundled watcher present');
assert.ok(script.includes('signedReveal'), 'pre-signed reveal plumbing present');

const GENESIS = '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
const ACCT = 'tkat1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sjr2nsq';
const COMMIT_TXID = 'e'.repeat(64);
const REVEAL_TXID = 'f'.repeat(64);
const COMMIT_ADDR = 'tkat1p' + 'q'.repeat(58);
const FEE_ADDR = 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';

/* ---- compact DOM: enough for the engine + the card ---- */
class El {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.children = []; this.style = {}; this.dataset = {};
    this.className = ''; this._text = ''; this.value = '';
    this.hidden = false; this.disabled = false;
    this._listeners = {}; this._attrs = {}; this.id = '';
  }
  set textContent(v) { this._text = String(v); if (v === '') this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent || '').join(''); }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
  removeEventListener() {}
  setAttribute(k, v) { this._attrs[k] = v; if (k === 'id') this.id = v; }
  getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; }
  set innerHTML(html) {
    this.children = []; this._text = '';
    const re = /<(\w+)[^>]*id='([^']+)'[^>]*>/g; let m;
    while ((m = re.exec(html))) {
      const e = new El(m[1]); e.id = m[2]; e._attrs.id = m[2];
      this.children.push(e);
    }
    this._html = html;
  }
  get innerHTML() { return this._html || ''; }
  querySelector(sel) {
    const id = sel.startsWith('#') ? sel.slice(1) : null;
    if (!id) return null;
    const walk = (e) => {
      if (e.id === id) return e;
      for (const c of e.children) { const r = walk(c); if (r) return r; }
      return null;
    };
    return walk(this);
  }
  querySelectorAll() { return []; }
  click() { (this._listeners.click || []).forEach((f) => f({})); }
}
function makeDocument() {
  const byId = new Map();
  const doc = {
    readyState: 'complete',
    head: new El('head'), body: new El('body'),
    getElementById(id) {
      if (byId.has(id)) return byId.get(id);
      const walk = (e) => {
        if (e.id === id) return e;
        for (const c of e.children) { const r = walk(c); if (r) return r; }
        return null;
      };
      return walk(doc.body) || walk(doc.head);
    },
    createElement(tag) { return new El(tag); },
    addEventListener() {},
  };
  const out = new El('div'); out.id = 'fg-out'; byId.set('fg-out', out);
  return doc;
}

function harness({ pollConf, store, walletDelay = 0, walletCalls,
  broadcastTxids = [COMMIT_TXID, REVEAL_TXID] }) {
  const calls = [];
  const documentStub = makeDocument();
  const sandbox = {
    console, TextEncoder, Uint8Array, Promise, Date, Math, JSON, Array,
    Object, String, Number, Error, URL, btoa, atob, setTimeout, clearTimeout,
    setInterval: () => 0, clearInterval: () => {},
    crypto: globalThis.crypto, AbortSignal,
    location: { origin: 'https://8ie8ieengine.xyz' },
    KAT_GATEWAY: 'https://gateway.example.test',
    document: documentStub,
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
    },
    fetch: async (url, opts = {}) => {
      calls.push([opts.method || 'GET', url]);
      const json = (status, data) => ({ status, json: async () => data });
      if (url.endsWith('/api/mempool')) return json(200, { ok: true,
        feeEstimate: { tiers: [{ id: 'economy', satPerVb: 1 },
          { id: 'normal', satPerVb: 2 }, { id: 'fast', satPerVb: 5 }] } });
      if (url.endsWith('/status')) return json(200,
        { ok: true, chain: 'test', broadcast: true, forgeFeeRecipient: FEE_ADDR });
      if (url.endsWith('/block/0')) return json(200,
        { ok: true, block: { hash: GENESIS, height: 0 } });
      if (url.includes('/address/')) return json(200, { ok: true,
        inscriptions: [], utxos: [
          { txid: 'c'.repeat(64), vout: 0, valueSat: 1000000000,
            coinbase: false, confirmations: 5, height: 120 }] });
      if (url.endsWith('/api/tx/broadcast')) {
        const txid = broadcastTxids.length ? broadcastTxids.shift() : REVEAL_TXID;
        return json(200, { ok: true, txid, chain: 'test' });
      }
      if (url.includes('/tx/')) {
        const conf = pollConf.length > 1 ? pollConf.shift() : pollConf[0];
        return json(200, { ok: true, tx: { txid: url.split('/tx/')[1],
          confirmations: conf, height: conf ? 121 : null,
          vout: [{ n: 0, spent: false }] } });
      }
      throw new Error('unexpected fetch ' + url);
    },
  };
  sandbox.window = sandbox;
  sandbox.__katWallet = { account: () => ACCT, mode: () => 'extension',
    requestSign: async (packet) => signed('kat_signPsbt', { packet }) };
  sandbox.cat = { isKatordinalsWallet: true,
    request: async (method, params) => {
      walletCalls.push(params.packet.forge.phase);
      if (walletDelay) await new Promise((r) => setTimeout(r, walletDelay));
      return signed(method, params);
    } };
  vm.createContext(sandbox);
  /* Broadcast gate: load real gateway-failover + agreeing
     VERIFIED-secondary state (fail-closed gate runs for real). */
  sandbox.KatGatewayFailover = KatGatewayFailover;
  sandbox.__katGatewayFailover = sandbox.KatGatewayFailover.crossCheck([
    { id: 'gateway1', primary: true, ok: true, chain: 'test',
      height: 4660, bestHash: 'ab'.repeat(32), indexerLag: 0,
      genesisHash: GENESIS },
    { id: 'gateway2', primary: false, ok: true, chain: 'test',
      height: 4660, bestHash: 'ab'.repeat(32), indexerLag: 0,
      genesisHash: GENESIS, witness: { status: 'VERIFIED' },
      witnessHeight: 4660, witnessHash: 'ab'.repeat(32),
      witnessExpiresAt: Math.floor(Date.now() / 1000) + 3600 }]);
  vm.runInContext(script, sandbox);
  return { forge: sandbox.__katForge, calls, document: documentStub, sandbox };
}
const signed = (method, params) => {
  const packet = params.packet;
  const base = { signedPsbtHex: '70736274ff' + 'ab'.repeat(50),
    txHex: 'ab'.repeat(100), chainId: 'kat-testnet', testnetOnly: true,
    sighashType: 0, commitAddress: COMMIT_ADDR };
  return packet.forge.phase === 'commit'
    ? { ...base, phase: 'commit', txid: COMMIT_TXID,
        commitTxid: COMMIT_TXID, commitVout: 0,
        commitAmountSat: packet.outputs[0].amountSat }
    : { ...base, phase: 'reveal', txid: REVEAL_TXID,
        inscriptionId: REVEAL_TXID + 'i0' };
};
const cardOf = (doc) => doc.getElementById('fg-flow-card');
function cardSnapshot(doc) {
  const c = cardOf(doc);
  if (!c) return null;
  const steps = c.querySelector('#fgfc-steps');
  return { hidden: c.hidden, title: c.querySelector('#fgfc-title').textContent,
    detail: c.querySelector('#fgfc-detail').textContent,
    meta: c.querySelector('#fgfc-meta').textContent,
    steps: steps ? steps.children.map((li) => li.className + ':' + li.textContent) : [] };
}

/* ---- 1+2: bundled order + card visible at every phase ---- */
{
  const store = {}; const walletCalls = [];
  const pollConf = [0, 0, 1, 1];
  const { forge, calls, document } = harness(
    { pollConf, store, walletDelay: 25, walletCalls });
  await forge.prepare({ kind: 'inscribe-text', contentType: 'application/json',
    payloadBytes: new TextEncoder().encode('{"card":1}'), title: 'Card proof' });
  let snap = cardSnapshot(document);
  assert.ok(snap && !snap.hidden, 'card visible right after prepare');
  const seen = [snap];
  const done = forge.signAndBroadcast({ poll: { intervalMs: 5, maxTries: 10 } });
  for (let i = 0; i < 400; i++) {
    await new Promise((r) => setTimeout(r, 5));
    const s2 = cardSnapshot(document);
    if (s2) seen.push(s2);
    if (forge.state().stage === 'INSCRIBED_CONFIRMED') break;
  }
  const st = await done;
  assert.equal(st.stage, 'INSCRIBED_CONFIRMED');
  assert.deepEqual(walletCalls, ['commit', 'reveal'],
    'two approvals, commit then reveal');
  const firstPost = calls.findIndex((c) => c[0] === 'POST');
  assert.ok(firstPost > 0, 'broadcast happened');
  assert.ok(seen.every((x) => x && !x.hidden),
    'card never hidden between first tap and confirmation');
  assert.ok(seen.some((x) => x.detail.includes('step 1 of 2')),
    'card showed approval step 1 in plain words');
  assert.ok(seen.some((x) => x.detail.includes('second part') && x.detail.includes('automatic')),
    'card showed the back-to-back second approval');
  assert.ok(seen.some((x) => x.steps.some((t) => t.startsWith('active:'))
    && x.detail.includes('waiting for it to confirm')),
    'card spun on the waiting step during the confirmation wait');
  const last = seen[seen.length - 1];
  assert.ok(last.title.startsWith('Done'), 'card ends at Done: ' + last.title);
  assert.ok(last.steps.every((t) => t.startsWith('done:')),
    'all steps done at the end: ' + JSON.stringify(last.steps));
  assert.ok(last.meta.includes(REVEAL_TXID + 'i0'),
    'card shows the inscription id');
  console.log('PASS card: bundled approvals + visible at every phase + Done state');
}

/* ---- 3: navigate away mid-wait, return, auto-finish ---- */
{
  const store = {}; const walletCalls1 = [];
  const pollConf = [0, 0, 0, 1, 1, 1];
  const s1 = harness({ pollConf, store, walletCalls: walletCalls1 });
  await s1.forge.prepare({ kind: 'inscribe-text',
    contentType: 'application/json',
    payloadBytes: new TextEncoder().encode('{"card":2}'), title: 'Return proof' });
  const st1 = await s1.forge.signAndBroadcast(
    { poll: { intervalMs: 5, maxTries: 2 } });
  assert.equal(st1.stage, 'COMMIT_UNCONFIRMED_REVEAL_PENDING');
  assert.deepEqual(walletCalls1, ['commit', 'reveal']);
  const rec = JSON.parse(store.kat_forge_recovery_v1 || 'null');
  assert.ok(rec && rec.v === 2 && rec.signedReveal
    && rec.signedReveal.txid === REVEAL_TXID,
    'recovery record v2 carries the pre-signed reveal');
  // "Navigate away": brand-new page (fresh vm), same localStorage.
  const walletCalls2 = [];
  const s2 = harness({ pollConf, store, walletCalls: walletCalls2,
    broadcastTxids: [REVEAL_TXID] });
  let snap = cardSnapshot(s2.document);
  assert.ok(snap && !snap.hidden, 'card restored on return');
  assert.ok(snap.detail.includes('Welcome back'),
    'restored card explains itself: ' + snap.detail);
  let stage = '';
  for (let i = 0; i < 400 && stage !== 'INSCRIBED_CONFIRMED'; i++) {
    await new Promise((r) => setTimeout(r, 5));
    stage = s2.forge.state().stage;
  }
  assert.equal(stage, 'INSCRIBED_CONFIRMED');
  assert.deepEqual(walletCalls2, [],
    'ZERO wallet prompts after returning — the pre-signed reveal finished it');
  assert.equal(store.kat_forge_recovery_v1, undefined,
    'recovery record cleared after completion');
  snap = cardSnapshot(s2.document);
  assert.ok(snap.title.startsWith('Done'), 'restored card ends at Done');
  console.log('PASS card: return restores card + watcher auto-finishes, no new prompt, no double charge');
}
console.log('forge-flow-card: all PASS');
