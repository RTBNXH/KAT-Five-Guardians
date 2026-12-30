/* FORGE recovery spent-commit tests (2026-12-26) — DeWayn's stuck
 * domain/inscribe publish: commit 6fc23ee3 (h2623) + reveal 707aa53f
 * (h2624, inscription #513, 55,765 B) BOTH confirmed, but the local
 * recovery record was never cleared, so RETRY REVEAL signed a fresh
 * reveal against the SPENT commit output and the node rejected it
 * (-25 bad-txns-inputs-missingorspent) while the portal showed only
 * a generic BROADCAST_REJECTED.
 *
 * These tests drive the generated FORGE SIGNING JS from
 * website/index.html with a mock gateway shaped like the live one:
 *  A) spent commit + matching inscription on-chain -> restore and
 *     sign both resolve INSCRIBED_CONFIRMED with ZERO wallet prompts
 *     and the recovery record cleared.
 *  B) spent commit + different payload inscribed -> sign stops at
 *     COMMIT_ALREADY_SPENT, zero wallet prompts, record kept.
 *  C) unspent commit + node rejection -> the gateway's reason,
 *     detail and nodeMessage reach the stage text verbatim.
 *  D) unspent commit + good reveal -> normal retry still inscribes.
 * Run: node tests/forge-recovery-spent.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const KatGatewayFailover = createRequire(import.meta.url)('../website/gateway-failover.js');

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
const begin = idx.indexOf('BEGIN GENERATED FORGE SIGNING JS');
const end = idx.indexOf('END GENERATED FORGE SIGNING JS');
assert.ok(begin > 0 && end > begin, 'forge signing block present');
const script = idx.slice(idx.indexOf('<script>', begin) + 8,
  idx.indexOf('</script>', begin));
assert.ok(script.includes('findCommitResolution'),
  'spent-commit resolution wired');
assert.ok(script.includes('d.nodeMessage'),
  'broadcast error passthrough wired');

const GENESIS = '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
const ACCT = 'tkat1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sjr2nsq';
const COMMIT_TXID = 'a'.repeat(64);
const SPEND_TXID = 'b'.repeat(64);
const REVEAL_TXID = 'c'.repeat(64);
const COMMIT_ADDR = 'tkat1p' + 'q'.repeat(58);
const ETCH = 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';

const payload = new Uint8Array(55765).fill(65);
const payloadSha = createHash('sha256').update(payload).digest('hex');
const payloadB64 = Buffer.from(payload).toString('base64');

function recoveryRecord() {
  return { v: 1, kind: 'inscribe-file', contentType: 'text/html',
    title: 'Domain website publish', payloadBase64: payloadB64,
    payloadSha256: payloadSha, extraServiceFeeSat: 0,
    metadataBase64: null, metadataSha256: null,
    commit: { txid: COMMIT_TXID, vout: 0, amountSat: 283450,
      address: COMMIT_ADDR, feeRate: 20, feeRecipient: ETCH },
    ts: Date.now() };
}

function harness({ spent = true, inscSha = payloadSha, inscSize = payload.length,
  broadcastReject = null } = {}) {
  const calls = [];
  const store = new Map();
  store.set('kat_forge_recovery_v1', JSON.stringify(recoveryRecord()));
  const out = { textContent: '', parentNode: null };
  const json = (status, data) => ({ status, json: async () => data });
  const sandbox = {
    console, TextEncoder, Uint8Array, Promise, Date, Math, JSON, Array,
    Object, String, Number, Error, URL, btoa, atob, setTimeout,
    crypto: globalThis.crypto, AbortSignal, setInterval: () => 0,
    location: { origin: 'https://8ie8ieengine.xyz' },
    KAT_GATEWAY: 'https://gateway.example.test',
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    document: {
      getElementById: (id) => (id === 'fg-out' ? out : null),
      createElement: () => ({ addEventListener() {} }),
    },
    fetch: async (url, opts = {}) => {
      calls.push([opts.method || 'GET', url]);
      if (url.endsWith('/api/mempool')) return json(200, { ok: true,
        feeEstimate: { tiers: [{ id: 'economy', satPerVb: 1 },
          { id: 'normal', satPerVb: 2 }, { id: 'fast', satPerVb: 5 }] } });
      if (url.endsWith('/status')) return json(200,
        { ok: true, chain: 'test', broadcast: true, forgeFeeRecipient: ETCH });
      if (url.endsWith('/block/0')) return json(200,
        { ok: true, block: { hash: GENESIS, height: 0 } });
      if (url.endsWith('/tx/' + COMMIT_TXID)) return json(200, { ok: true,
        tx: { txid: COMMIT_TXID, confirmations: 84, height: 2623,
          vout: [{ n: 0, valueSat: 283450, spent }] } });
      if (url.endsWith('/tx/' + REVEAL_TXID)) return json(200, { ok: true,
        tx: { txid: REVEAL_TXID, confirmations: 1, height: 2624, vout: [] } });
      if (url.includes('/address/' + COMMIT_ADDR)) return json(200,
        { ok: true, activity: [
          { txid: SPEND_TXID, sentSat: 283450, receivedSat: 0 },
          { txid: COMMIT_TXID, sentSat: 0, receivedSat: 283450 }] });
      if (url.endsWith('/inscription/' + SPEND_TXID + 'i0'))
        return json(200, { ok: true, inscription: {
          id: SPEND_TXID + 'i0', number: 513, size: inscSize,
          sha256: inscSha, height: 2624 } });
      if (url.endsWith('/api/tx/broadcast')) {
        if (broadcastReject) return json(400, broadcastReject);
        return json(200, { ok: true, txid: REVEAL_TXID, chain: 'test' });
      }
      throw new Error('unexpected fetch ' + url);
    },
  };
  sandbox.window = sandbox;
  sandbox.__katWallet = { account: () => ACCT, mode: () => 'extension',
    requestSign: async () => { throw new Error('web path unused'); } };
  sandbox.cat = { isKatordinalsWallet: true,
    request: async (method, params) => {
      calls.push(['WALLET', method, params]);
      return { signedPsbtHex: '70736274ff' + 'ab'.repeat(50),
        txHex: 'ab'.repeat(120), chainId: 'kat-testnet',
        testnetOnly: true, sighashType: 0, phase: 'reveal',
        commitAddress: COMMIT_ADDR, txid: REVEAL_TXID,
        inscriptionId: REVEAL_TXID + 'i0' };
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
  const walletCalls = () => calls.filter((c) => c[0] === 'WALLET');
  return { forge: sandbox.__katForge, calls, out, store, walletCalls };
}
const tick = () => new Promise((r) => setTimeout(r, 10));

// A) DeWayn's exact case: already inscribed — no signature, ever.
{
  const h = harness({ spent: true });
  const info = h.forge.recovery();
  assert.ok(info && info.commit.txid === COMMIT_TXID, 'record restored');
  await tick(); await tick();
  assert.equal(h.forge.state().stage, 'INSCRIBED_CONFIRMED',
    'restore revalidation completes the order: ' + h.out.textContent);
  assert.match(h.out.textContent, new RegExp('Inscription ID: ' + SPEND_TXID + 'i0'));
  assert.equal(h.store.has('kat_forge_recovery_v1'), false,
    'recovery record cleared');
  const st = await h.forge.signAndBroadcast();
  assert.equal(st.stage, 'INSCRIBED_CONFIRMED', h.out.textContent);
  assert.equal(h.walletCalls().length, 0,
    'ZERO wallet prompts for an already-spent commit');
  console.log('PASS A spent commit + matching inscription -> INSCRIBED_CONFIRMED, no signature');
}
// B) Spent by a different payload: stop, explain, never sign.
{
  const h = harness({ spent: true, inscSha: 'f'.repeat(64) });
  h.forge.recovery();
  await tick(); await tick();
  assert.equal(h.forge.state().stage, 'RECOVERY_COMMIT_FUNDED',
    'quiet path must not complete a mismatched order');
  const st = await h.forge.signAndBroadcast();
  assert.equal(st.stage, 'COMMIT_ALREADY_SPENT', h.out.textContent);
  assert.match(h.out.textContent, new RegExp('Spent by tx: ' + SPEND_TXID));
  assert.equal(h.walletCalls().length, 0, 'no signature on spent commit');
  assert.equal(h.store.has('kat_forge_recovery_v1'), true,
    'record kept for a spent-by-other outcome');
  console.log('PASS B spent commit, other payload -> COMMIT_ALREADY_SPENT, no signature');
}
// C) Node rejection reason reaches the user verbatim.
{
  const h = harness({ spent: false, broadcastReject: {
    ok: false, error: 'BROADCAST_REJECTED', errorClass: 'node-rejection',
    rpcCode: -25, reason: 'INPUT_SPENT_OR_UNKNOWN',
    detail: 'One of the coins this transaction spends is already spent or does not exist.',
    nodeMessage: 'bad-txns-inputs-missingorspent' } });
  h.forge.recovery();
  await tick();
  const st = await h.forge.signAndBroadcast();
  assert.equal(st.stage, 'BROADCAST_REJECTED', h.out.textContent);
  assert.match(h.out.textContent, /INPUT_SPENT_OR_UNKNOWN/);
  assert.match(h.out.textContent, /bad-txns-inputs-missingorspent/);
  assert.match(h.out.textContent, /already spent or does not exist/);
  assert.equal(h.walletCalls().length, 1, 'unspent commit signs once');
  console.log('PASS C broadcast rejection surfaces reason + detail + node message');
}
// D) Normal retry on an unspent commit still works end to end.
{
  const h = harness({ spent: false });
  h.forge.recovery();
  await tick();
  const st = await h.forge.signAndBroadcast(
    { poll: { intervalMs: 1, maxTries: 5 } });
  assert.equal(st.stage, 'INSCRIBED_CONFIRMED', h.out.textContent);
  assert.match(h.out.textContent, new RegExp('Inscription ID: ' + REVEAL_TXID + 'i0'));
  assert.equal(h.walletCalls().length, 1, 'reveal signed exactly once');
  assert.equal(h.store.has('kat_forge_recovery_v1'), false,
    'recovery cleared after confirmed reveal');
  console.log('PASS D unspent commit retry -> reveal -> INSCRIBED_CONFIRMED');
}
console.log('ALL forge-recovery-spent tests passed');
