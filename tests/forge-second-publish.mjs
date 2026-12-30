/* FORGE second-publish regression (2026-12-26) — the defect the
 * buildings-travel proof found: in ONE page session, the FIRST
 * FORGE publish worked and every LATER publish silently never
 * broadcast (no commit tx, no charge, no named failure).
 *
 * Root cause: the FORGE core never retired a completed order.
 * broadcastRevealAndFinalize / commitResolutionDone called
 * clearRecovery() (localStorage only) but left pending.commit
 * set in memory, so recoveryInfo() stayed truthy for the whole
 * session. Every publish entry point gates on recovery() and
 * diverted into retryRevealOnly against the FINISHED order,
 * whose resume path re-displayed its own INSCRIBED_CONFIRMED —
 * the new publish was never prepared, signed or broadcast.
 *
 * Fix: the finalize paths set pending.resolved=true;
 * recoveryInfo()/restoreRecovery() ignore a resolved order;
 * signAndBroadcast() on a resolved order answers with the named
 * stage ORDER_ALREADY_CONFIRMED instead of re-running resume.
 *
 * This test drives the real FORGE SIGNING JS from the built
 * page (mock gateway + mock wallet, per-order txids):
 *  1. Three publishes back-to-back in one session — each gets
 *     its own two approvals and its own commit+reveal broadcast
 *     pair, each ends INSCRIBED_CONFIRMED with its own id.
 *  2. After each completion, recovery() is null (the gate that
 *     swallowed publishes is lifted).
 *  3. A stray signAndBroadcast() on a completed order returns
 *     that order's own confirmed state (zero wallet calls, zero
 *     broadcasts) — never a silent re-resume against it.
 *  4. A genuinely UNFINISHED funded order still blocks a fresh
 *     prepare (COMMIT_ALREADY_FUNDED_REVEAL_PENDING) — the
 *     double-charge guard is not weakened.
 * Run: node tests/forge-second-publish.mjs
 * (FORGE_INDEX env var can point at another built index.html,
 * e.g. the pre-fix build, to watch this test fail.) */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const KatGatewayFailover = createRequire(import.meta.url)('../website/gateway-failover.js');

const idxPath = process.env.FORGE_INDEX
  || new URL('../website/index.html', import.meta.url).pathname;
const idx = readFileSync(idxPath, 'utf8');
const begin = idx.indexOf('BEGIN GENERATED FORGE SIGNING JS');
const end = idx.indexOf('END GENERATED FORGE SIGNING JS');
assert.ok(begin > 0 && end > begin, 'forge signing block present');
const script = idx.slice(idx.indexOf('<script>', begin) + 8,
  idx.indexOf('</script>', begin));
assert.ok(script.includes('pending.resolved'),
  'resolved-order fix present in the built forge block');

const GENESIS = '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
const ACCT = 'tkat1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sjr2nsq';
const COMMIT_ADDR = 'tkat1p' + 'q'.repeat(58);
const FEE_ADDR = 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';
/* per-order txids: order n commit = n1.., reveal = n2.. */
const txid = (hex) => hex.repeat(32);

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

function harness({ store, neverConfirm = false }) {
  const walletCalls = [];       // phases in request order
  const broadcasts = [];        // txids in broadcast order
  const confCalls = new Map();  // txid -> /tx/ poll count
  let signSeq = 0;
  const documentStub = makeDocument();
  const signedFor = (packet) => {
    /* sign calls alternate commit, reveal, commit, reveal… */
    const order = Math.floor(signSeq / 2) + 1;
    const isCommit = signSeq % 2 === 0;
    signSeq++;
    const id = txid(String(order) + (isCommit ? '1' : '2'));
    const base = { txHex: id + id, chainId: 'kat-testnet',
      testnetOnly: true, sighashType: 0, commitAddress: COMMIT_ADDR };
    return isCommit
      ? { ...base, phase: 'commit', txid: id, commitTxid: id,
          commitVout: 0, commitAmountSat: packet.outputs[0].amountSat }
      : { ...base, phase: 'reveal', txid: id, inscriptionId: id + 'i0' };
  };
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
        const body = JSON.parse(opts.body || '{}');
        const id = String(body.txHex || '').slice(0, 64);
        broadcasts.push(id);
        return json(200, { ok: true, txid: id, chain: 'test' });
      }
      if (url.includes('/tx/')) {
        const id = url.split('/tx/')[1];
        const n = (confCalls.get(id) || 0) + 1;
        confCalls.set(id, n);
        const conf = !neverConfirm && n >= 2 ? 1 : 0;
        return json(200, { ok: true, tx: { txid: id,
          confirmations: conf, height: conf ? 121 : null,
          vout: [{ n: 0, spent: false }] } });
      }
      throw new Error('unexpected fetch ' + url);
    },
  };
  sandbox.window = sandbox;
  sandbox.__katWallet = { account: () => ACCT, mode: () => 'extension',
    requestSign: async (packet) => signedFor(packet) };
  sandbox.cat = { isKatordinalsWallet: true,
    request: async (method, params) => {
      walletCalls.push(params.packet.forge.phase);
      return signedFor(params.packet);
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
  return { forge: sandbox.__katForge, walletCalls, broadcasts,
    document: documentStub };
}
const cardTitle = (doc) => {
  const c = doc.getElementById('fg-flow-card');
  const t = c && c.querySelector('#fgfc-title');
  return t ? t.textContent : '';
};
const publish = async (forge, n) => {
  await forge.prepare({ kind: 'inscribe-text',
    contentType: 'application/json',
    payloadBytes: new TextEncoder().encode('{"order":' + n + '}'),
    title: 'Order ' + n });
  return forge.signAndBroadcast({ poll: { intervalMs: 5, maxTries: 60 } });
};

/* ---- 1+2+3: three sequential publishes, one session ---- */
{
  const store = {};
  const h = harness({ store });
  for (let n = 1; n <= 3; n++) {
    const st = await publish(h.forge, n);
    assert.equal(st.stage, 'INSCRIBED_CONFIRMED',
      'order ' + n + ' confirmed: ' + JSON.stringify(st.lines));
    assert.ok(st.lines.join('\n').includes(txid(String(n) + '2') + 'i0'),
      'order ' + n + ' carries its own inscription id');
    assert.equal(h.forge.recovery(), null,
      'recovery() clears after order ' + n + ' completes (was: stale '
      + 'funded record blocked every later publish)');
    assert.equal(store.kat_forge_recovery_v1, undefined,
      'recovery record removed after order ' + n);
    assert.ok(cardTitle(h.document).includes('Order ' + n),
      'flow card belongs to order ' + n + ' at Done: ' + cardTitle(h.document));
  }
  assert.deepEqual(h.walletCalls,
    ['commit', 'reveal', 'commit', 'reveal', 'commit', 'reveal'],
    'each order requested its own two approvals');
  assert.deepEqual(h.broadcasts,
    [txid('11'), txid('12'), txid('21'), txid('22'), txid('31'), txid('32')],
    'each order broadcast its own commit+reveal pair');
  console.log('PASS second-publish: 3 sequential publishes in one session, '
    + 'each with its own approvals, broadcasts and flow-card lifecycle');

  /* stray sign on the completed order: returns its own
   * confirmed state untouched — named (INSCRIBED_CONFIRMED +
   * the order's inscription id), never a silent re-resume */
  const wc = h.walletCalls.length, bc = h.broadcasts.length;
  const stray = await h.forge.signAndBroadcast();
  assert.equal(stray.stage, 'INSCRIBED_CONFIRMED',
    'stray sign returns the completed state: ' + stray.stage);
  assert.ok(stray.lines.join('\n').includes(txid('32') + 'i0'),
    'stray sign names the completed order it belongs to');
  assert.equal(h.walletCalls.length, wc, 'no wallet call for the stray sign');
  assert.equal(h.broadcasts.length, bc, 'no broadcast for the stray sign');
  console.log('PASS second-publish: stray sign on completed order returns its confirmed state, signs/broadcasts nothing');
}

/* ---- 4: an unfinished funded order still blocks (guard intact) ---- */
{
  const store = {};
  const h = harness({ store, neverConfirm: true });
  await h.forge.prepare({ kind: 'inscribe-text',
    contentType: 'application/json',
    payloadBytes: new TextEncoder().encode('{"order":"stuck"}'),
    title: 'Stuck order' });
  const st = await h.forge.signAndBroadcast(
    { poll: { intervalMs: 5, maxTries: 2 } });
  assert.equal(st.stage, 'COMMIT_UNCONFIRMED_REVEAL_PENDING');
  assert.ok(h.forge.recovery(), 'unfinished order is a live recovery');
  let code = null;
  try {
    await h.forge.prepare({ kind: 'inscribe-text',
      contentType: 'application/json',
      payloadBytes: new TextEncoder().encode('{"order":"next"}'),
      title: 'Next order' });
  } catch (e) { code = e && e.code; }
  assert.equal(code, 'COMMIT_ALREADY_FUNDED_REVEAL_PENDING',
    'fresh prepare still blocked while a commit is genuinely funded');
  console.log('PASS second-publish: double-charge guard intact for a live funded commit');
}
console.log('forge-second-publish: all PASS');
