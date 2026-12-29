/* FORGE testnet signing portal tests — real commit/reveal:
 * prepare -> commit packet (exact payload, wallet-derived commit
 * address) -> broadcast -> poll confirmed -> reveal packet
 * (script-path) -> broadcast -> poll -> INSCRIBED_CONFIRMED only
 * then. Extracts generated FORGE SIGNING JS from website/index.html
 * and drives it with mock gateway + mock/real wallet. Happy path
 * also signs with REAL KATORDINALS wallet modules (sibling repo).
 * Run: node tests/forge-signing.mjs */
import assert from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { encodeRunestoneHex, decipherRunestone } from '../src/runestone.js';

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
const begin = idx.indexOf('BEGIN GENERATED FORGE SIGNING JS');
const end = idx.indexOf('END GENERATED FORGE SIGNING JS');
assert.ok(begin > 0 && end > begin, 'forge signing block present');
const script = idx.slice(idx.indexOf('<script>', begin) + 8,
  idx.indexOf('</script>', begin));
assert.ok(script.includes('/api/tx/broadcast'), 'broadcast endpoint wired');
assert.ok(script.includes('kat_signPsbt'), 'wallet signing method');
assert.ok(script.includes('version:2') && script.includes('sighashType:0'),
  'wallet packet v2');
assert.ok(script.includes('INSCRIBED_CONFIRMED')
  && script.includes('COMMIT_UNCONFIRMED_REVEAL_PENDING'),
  'commit/reveal stages wired');
assert.ok(!script.includes('REVEAL_NOT_IMPLEMENTED')
  && !script.includes('RUNESTONE_NOT_IMPLEMENTED')
  && !script.includes('MINT_NOT_IMPLEMENTED')
  && script.includes('ETCH_CONFIRMED') && script.includes('MINT_CONFIRMED')
  && script.includes('/address/') && script.includes('/runes')
  && script.includes('payloadBase64') && !script.includes('signedTxs')
  && !script.includes('signedTxHex'), 'legacy reserve-only contract retired');
assert.ok(!/seed|privateKey|mnemonic/i.test(script), 'no keys in portal');
/* KAT-2026-054: CSP now lists gateway1/2/3 (multi-gateway
 * failover); the old single-origin regex captured all three and
 * compared against the primary KAT_GATEWAY. Assert the exact
 * origin set and that KAT_GATEWAY is the primary (first) origin. */
const csp = idx.match(/connect-src 'self' ([^;]+);/);
assert.ok(csp, 'CSP connect-src present');
assert.deepEqual(csp[1].trim().split(/\s+/), [
  'https://gateway.8ie8ieengine.xyz',
  'https://gateway2.8ie8ieengine.xyz',
  'https://gateway3.8ie8ieengine.xyz',
], 'CSP connect-src exact gateway origins');
assert.ok(idx.includes(
  'var KAT_GATEWAY="https://gateway.8ie8ieengine.xyz";'),
  'KAT_GATEWAY is the primary gateway origin');

const GENESIS = '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
// Checksum-valid tkat1p (wallet test vector shape); real-signer test
// below uses the signer's own address.
const ACCT = 'tkat1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sjr2nsq';
const TXID = 'd'.repeat(64);
const COMMIT_TXID = 'e'.repeat(64);
const REVEAL_TXID = 'f'.repeat(64);
const COMMIT_ADDR = 'tkat1p' + 'q'.repeat(58);

function harness({ origin = 'https://8ie8ieengine.xyz', account = ACCT,
  mode = 'extension', chain = 'test', walletResult, utxoSat = 1000000000,
  pollConf = [0, 1, 0, 1], broadcast = true, feeRateSatPerVb = null,
  broadcastTxids = [COMMIT_TXID, REVEAL_TXID],
  runeLookup = null, runeBalances = [], utxos = null,
  inscriptions = [] } = {}) {
  const calls = [];
  const out = { textContent: '', parentNode: null };
  const sandbox = {
    console, TextEncoder, Uint8Array, Promise, Date, Math, JSON, Array,
    Object, String, Number, Error, URL, btoa, setTimeout,
    crypto: globalThis.crypto, AbortSignal, setInterval: () => 0,
    location: { origin },
    KAT_GATEWAY: 'https://gateway.example.test',
    document: {
      /* readyState 'loading' defers gateway-failover auto-start
       * (no live probe in unit tests); the broadcast guard still
       * installs immediately and asserts the seeded state. */
      readyState: 'loading',
      addEventListener() {},
      getElementById: (id) => (id === 'fg-out' ? out : null),
      createElement: () => ({ addEventListener() {},
        setAttribute() {}, style: {} }),
    },
    fetch: async (url, opts = {}) => {
      calls.push([opts.method || 'GET', url, opts.body || null]);
      const json = (status, data) => ({ status, json: async () => data });
      // v26 gateway /status shape: broadcast flag, no fee estimate.
      if (url.endsWith('/api/mempool')) return json(200, { ok: true,
        feeEstimate: { method: 'projected-block-cutoff',
          basis: { txCount: 0, totalVsize: 0 }, note: 'empty',
          tiers: [{ id: 'economy', satPerVb: 1 },
            { id: 'normal', satPerVb: 2 },
            { id: 'fast', satPerVb: 5 }] } });
      if (url.endsWith('/status')) return json(200,
        { ok: true, chain, broadcast, feeRateSatPerVb, forgeFeeRecipient: 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj' });
      if (url.endsWith('/block/0')) return json(200,
        { ok: true, block: { hash: GENESIS, height: 0 } });
      if (url.includes('/address/') && url.endsWith('/runes')) {
        return runeBalances === null
          ? json(404, { ok: false, error: 'NOT_FOUND' })
          : json(200, { ok: true, runeBalances, runeOutpoints: [] });
      }
      if (url.includes('/rune/')) {
        const r = runeLookup ? runeLookup(url)
          : { status: 404, data: { ok: false, error: 'RUNE_NOT_FOUND' } };
        return json(r.status, r.data);
      }
      if (url.includes('/address/')) return json(200, { ok: true,
        inscriptions,
        utxos: utxos || [
        { txid: 'c'.repeat(64), vout: 0, valueSat: utxoSat,
          coinbase: false, confirmations: 5, height: 120 }] });
      if (url.endsWith('/api/tx/broadcast')) {
        assert.deepEqual(Object.keys(JSON.parse(opts.body)), ['txHex'],
          'gateway body is exactly {txHex}');
        assert.equal(JSON.parse(opts.body).txHex.length % 2, 0);
        const txid = broadcastTxids.length
          ? broadcastTxids.shift() : TXID;
        return json(200, { ok: true, txid, chain: 'test' });
      }
      if (url.includes('/tx/')) {
        const conf = pollConf.length > 1 ? pollConf.shift() : pollConf[0];
        return json(200, { ok: true, tx: { txid: url.split('/tx/')[1],
          confirmations: conf, height: conf ? 121 : null } });
      }
      throw new Error('unexpected fetch ' + url);
    },
  };
  sandbox.window = sandbox;
  sandbox.__katWallet = { account: () => account, mode: () => mode,
    requestSign: async (packet) => signed('kat_signPsbt', { packet }) };
  sandbox.cat = { isKatordinalsWallet: true,
    request: async (method, params) => {
      calls.push(['WALLET', method, params]);
      return typeof walletResult === 'function'
        ? walletResult(method, params) : walletResult;
    } };
  vm.createContext(sandbox);
  /* KAT-2026-054: forge broadcast now requires the gateway
   * cross-check layer (F11 fail-closed). Load the REAL
   * gateway-failover.js and seed an agreeing cross-check state
   * (primary + VERIFIED-witness secondary at the same tip), so
   * assertCanBuyBroadcast runs for real — not a stub. */
  vm.runInContext(readFileSync(
    new URL('../website/gateway-failover.js', import.meta.url),
    'utf8'), sandbox);
  const F = sandbox.KatGatewayFailover;
  assert.ok(F, 'gateway cross-check layer loaded');
  const tipHash = 'ab'.repeat(32);
  sandbox.__katGatewayFailover = F.crossCheck([
    { id: 'gateway1', primary: true, ok: true, chain: 'test',
      height: 4660, bestHash: tipHash, indexerLag: 0,
      genesisHash: GENESIS },
    { id: 'gateway2', primary: false, ok: true, chain: 'test',
      height: 4660, bestHash: tipHash, indexerLag: 0,
      genesisHash: GENESIS,
      witness: { status: 'VERIFIED' }, witnessHeight: 4660,
      witnessHash: tipHash,
      witnessExpiresAt: Math.floor(Date.now() / 1000) + 3600 },
  ]);
  assert.equal(sandbox.__katGatewayFailover.blockBuyBroadcast,
    false, 'harness cross-check agrees');
  vm.runInContext(script, sandbox);
  return { forge: sandbox.__katForge, calls, out };
}
const spec = (bytes = 62248) => ({ kind: 'inscribe-file',
  contentType: 'text/html', title: 'Audio Studio One',
  payloadBytes: new Uint8Array(bytes).fill(65) });
// Phase-aware mock wallet: commit result carries the wallet-derived
// commit outpoint; reveal result binds inscriptionId to its txid.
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

const ETCH_ADDR =
  'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';
// Exact key-path vsize fee, mirroring wallet forgeKeyPathVsize.
function exactVsizeFee(packet, rate) {
  const vl = (n) => (n < 0xfd ? 1 : n <= 0xffff ? 3 : 5);
  let nonWit = 4 + vl(packet.inputs.length) + packet.inputs.length * 41
    + vl(packet.outputs.length) + 4;
  for (const o of packet.outputs) {
    const sl = o.role === 'opreturn' ? o.dataHex.length / 2 : 34;
    nonWit += 8 + vl(sl) + sl;
  }
  const vsize = Math.ceil((nonWit * 4 + 2 + packet.inputs.length * 66) / 4);
  return Math.ceil(vsize * rate - 1e-9);
}
const signedRune = (method, params) => {
  const packet = params.packet;
  const phase = packet.forge.phase;
  return { signedPsbtHex: '70736274ff' + 'ab'.repeat(50),
    txHex: 'ab'.repeat(100), chainId: 'kat-testnet', testnetOnly: true,
    sighashType: 0, phase,
    txid: phase === 'etch' ? 'a'.repeat(64) : 'b'.repeat(64),
    runestoneScriptHex: packet.outputs[0].dataHex,
    destination: packet.forge.destination,
    serviceFeeSat: phase === 'etch' ? 100000 : 0 };
};
// Happy path: Audio Studio One 62,248 B -> commit packet -> broadcast
// -> confirmed -> reveal packet -> broadcast -> INSCRIBED_CONFIRMED.
{
  const { forge, calls, out } = harness({ walletResult: signed });
  const prep = await forge.prepare(spec());
  assert.equal(prep.payloadBytes.length, 62248);
  assert.match(prep.payloadSha256, /^[0-9a-f]{64}$/);
  assert.match(out.textContent, /Commit\/reveal/);
  assert.match(out.textContent, /Not inscribed until the reveal confirms/);
  const st = await forge.signAndBroadcast({ poll: { intervalMs: 1, maxTries: 5 } });
  assert.equal(st.stage, 'INSCRIBED_CONFIRMED', out.textContent);
  assert.match(out.textContent, new RegExp('Inscription ID: ' + REVEAL_TXID + 'i0'));
  const walletCalls = calls.filter((c) => c[0] === 'WALLET');
  assert.equal(walletCalls.length, 2, 'commit + reveal approvals');
  const packet = walletCalls[0][2].packet;
  assert.equal(packet.version, 2);
  assert.equal(packet.chainId, 'kat-testnet');
  assert.equal(packet.sighashType, 0);
  assert.equal(packet.forge.action, 'inscribe');
  assert.equal(packet.forge.phase, 'commit');
  assert.equal(packet.forge.contentType, 'text/html');
  assert.equal(packet.forge.contentHash, prep.payloadSha256);
  assert.equal(packet.forge.destination, ACCT);
  assert.equal(packet.forge.name, 'Audio Studio One');
  assert.equal(packet.forge.payloadBytes, 62248);
  assert.equal(Buffer.from(packet.forge.payloadBase64, 'base64').length, 62248,
    'exact payload reaches wallet for commit derivation');
  assert.equal(packet.forge.postageSat, 330);
  assert.equal(packet.forge.feeRateSatPerVb, 1);
  assert.deepEqual(packet.inputs, [{ txid: 'c'.repeat(64), vout: 0,
    amountSat: 1000000000, address: ACCT }]);
  // Exact reserve: 330 postage + 15,786 vB reveal (wallet-verified
  // envelope accounting) at 1 sat/vB = 16,116 sat. Commit fee is
  // size-based: 154 vB x 1 = 154 sat. No flat floor, no FORGE tax.
  assert.deepEqual(packet.outputs[0], { role: 'commit', amountSat: 16116 });
  assert.deepEqual(packet.outputs[1], { role: 'forge-fee', address: 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj', amountSat: 311240000 });
  assert.equal(packet.outputs[2].role, 'change');
  assert.equal(packet.outputs[2].address, ACCT);
  assert.equal(packet.feeSat, 197);
  const inSum = packet.inputs.reduce((x, i) => x + i.amountSat, 0);
  const outSum = packet.outputs.reduce((x, o) => x + o.amountSat, 0);
  assert.equal(inSum, outSum + packet.feeSat, 'value conservation');
  assert.ok(packet.expiresAt > Date.now()
    && packet.expiresAt <= Date.now() + 10 * 60 * 1000, 'expiry within wallet cap');
  // Reveal packet spends the funded commit outpoint exactly.
  const reveal = walletCalls[1][2].packet;
  assert.equal(reveal.forge.phase, 'reveal');
  assert.deepEqual(reveal.inputs, [{ txid: COMMIT_TXID, vout: 0,
    amountSat: 16116, address: COMMIT_ADDR }]);
  assert.deepEqual(reveal.outputs,
    [{ role: 'destination', address: ACCT, amountSat: 330 }]);
  assert.equal(reveal.feeSat, 15786, 'exact reveal vsize fee');
  const posts = calls.filter((c) => c[0] === 'POST');
  assert.equal(posts.length, 2, 'commit + reveal broadcasts');
  assert.ok(calls.some((c) => c[1].includes('/tx/' + COMMIT_TXID)));
  assert.ok(calls.some((c) => c[1].includes('/tx/' + REVEAL_TXID)));
  console.log('PASS AS1 62248B commit->confirm->reveal->INSCRIBED_CONFIRMED');
}
// Commit unconfirmed (BUNDLED approvals, 2026-12-26): BOTH wallet
// approvals happen back-to-back BEFORE the commit broadcasts; the
// reveal is pre-signed and stored. When the commit outlasts the
// poll window, the stage stays COMMIT_UNCONFIRMED_REVEAL_PENDING
// and the bundled watcher finishes the reveal automatically the
// moment the commit confirms — no third wallet prompt, ever.
{
  const { forge, calls, out } = harness({ walletResult: signed,
    pollConf: [0, 0, 1, 1] });
  await forge.prepare(spec(100));
  const st1 = await forge.signAndBroadcast(
    { poll: { intervalMs: 1, maxTries: 2 } });
  assert.equal(st1.stage, 'COMMIT_UNCONFIRMED_REVEAL_PENDING', out.textContent);
  // fg-out is shared and the watcher may already have moved on;
  // the returned state's own lines are the stable record.
  const st1Text = (st1.lines || []).join('\n');
  assert.match(st1Text, /not inscribed yet/);
  assert.match(st1Text, /already approved/);
  const walletIdx = calls.map((c, i) => (c[0] === 'WALLET' ? i : -1))
    .filter((i) => i >= 0);
  assert.equal(walletIdx.length, 2, 'both approvals requested up front');
  const firstPost = calls.findIndex((c) => c[0] === 'POST');
  assert.ok(firstPost > walletIdx[1],
    'both approvals precede the first broadcast');
  // The watcher (immediate tick in this harness; the 20 s interval
  // is stubbed) sees the commit confirm and finishes the reveal
  // with NO further wallet call and NO new charge.
  let stage = '';
  for (let i = 0; i < 200 && stage !== 'INSCRIBED_CONFIRMED'; i++) {
    await new Promise((r) => setTimeout(r, 10));
    stage = forge.state().stage;
  }
  assert.equal(stage, 'INSCRIBED_CONFIRMED', out.textContent);
  assert.equal(calls.filter((c) => c[0] === 'WALLET').length, 2,
    'no third wallet prompt after the wait');
  assert.equal(calls.filter((c) => c[0] === 'POST').length, 2,
    'exactly commit + reveal broadcasts');
  console.log('PASS bundled: approvals up front, watcher auto-reveals on confirm');
}
// Real wallet integration: both packets pass the authoritative
// validator + prepare (payload hash, derived commit, exact reserve/
// fee) and the real signer returns txHexes the portal broadcasts in
// order; reveal spends the real commit outpoint. AS1 62,248 B.
{
  const walletRoot = new URL('../../katordinals-wallet/extension/src/', import.meta.url);
  if (!existsSync(new URL('psbt-packet.js', walletRoot))) {
    console.log('SKIP real-wallet integration (sibling repo absent)');
  } else {
    const { validatePsbtPacket } = await import(new URL('psbt-packet.js', walletRoot));
    const { signForgePsbt, prepareForgePsbt } =
      await import(new URL('forge-psbt.js', walletRoot));
    const { createKatTestnetTaprootSigner } =
      await import(new URL('kat-core.js', walletRoot));
    const signer = await createKatTestnetTaprootSigner(
      'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
    const signedTxids = [];
    const signedTxHexes = [];
    let revealTxid = null;
    const { forge, calls, out } = harness({ account: signer.address,
      broadcastTxids: signedTxids,
      walletResult: async (method, params) => {
        const v = validatePsbtPacket(params.packet);
        assert.equal(v.ok, true, 'wallet validator: ' + JSON.stringify(v));
        assert.match(v.summary, /FORGE INSCRIBE/);
        const prep = await prepareForgePsbt(v.fields, signer);
        assert.match(prep.commitAddress, /^tkat1p/);
        const r = await signForgePsbt(v.fields, signer);
        assert.equal(r.commitAddress, prep.commitAddress);
        signedTxids.push(r.txid);
        if (r.phase === 'reveal') revealTxid = r.txid;
        signedTxHexes.push(r.txHex);
        return r;
      } });
    await forge.prepare(spec());
    const st = await forge.signAndBroadcast({ poll: { intervalMs: 1, maxTries: 5 } });
    assert.equal(st.stage, 'INSCRIBED_CONFIRMED', out.textContent);
    assert.equal(signedTxHexes.length, 2);
    assert.ok(signedTxHexes[1].length / 2 > 62248,
      'reveal tx carries the AS1 payload in its witness');
    const posts = calls.filter((c) => c[0] === 'POST');
    assert.deepEqual(posts.map((c) => JSON.parse(c[2]).txHex), signedTxHexes,
      'portal broadcasts exactly the wallet-signed commit+reveal txHexes');
    assert.match(out.textContent,
      new RegExp('Inscription ID: ' + revealTxid + 'i0'));
    signer.destroy();
    console.log('PASS real wallet commit+reveal integration (AS1 62248B)');
  }
}
// Over cap rejected at prepare
{
  const { forge } = harness({ walletResult: signed });
  await assert.rejects(forge.prepare(spec(65537)),
    (e) => e.code === 'PAYLOAD_TOO_LARGE');
  console.log('PASS 65 KB cap');
}
// kat1 mainnet / tkat1q non-Taproot / wrong origin: wallet never asked
{
  const h1 = harness({ walletResult: signed,
    account: 'kat1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sjr2nsq' });
  await h1.forge.prepare(spec(100));
  assert.equal((await h1.forge.signAndBroadcast()).stage, 'MAINNET_REJECTED');
  assert.ok(!h1.calls.some((c) => c[0] === 'WALLET'));
  const h2 = harness({ walletResult: signed,
    account: 'tkat1q' + 'q'.repeat(38) });
  await h2.forge.prepare(spec(100));
  assert.equal((await h2.forge.signAndBroadcast()).stage,
    'WALLET_ADDRESS_NOT_TAPROOT');
  assert.ok(!h2.calls.some((c) => c[0] === 'WALLET'));
  const h3 = harness({ walletResult: signed, origin: 'https://evil.example' });
  await h3.forge.prepare(spec(100));
  assert.equal((await h3.forge.signAndBroadcast()).stage, 'ORIGIN_REJECTED');
  assert.ok(!h3.calls.some((c) => c[0] === 'WALLET'));
  console.log('PASS kat1 / tkat1q / origin gates');
}
// Non-testnet chain + broadcast disabled (v26 field): refuse pre-sign
{
  const h1 = harness({ walletResult: signed, chain: 'main' });
  await h1.forge.prepare(spec(100));
  assert.equal((await h1.forge.signAndBroadcast()).stage, 'CHAIN_NOT_TESTNET');
  assert.ok(!h1.calls.some((c) => c[0] === 'WALLET'));
  const h2 = harness({ walletResult: signed, broadcast: false });
  await h2.forge.prepare(spec(100));
  assert.equal((await h2.forge.signAndBroadcast()).stage, 'BROADCAST_DISABLED');
  assert.ok(!h2.calls.some((c) => c[0] === 'WALLET'));
  console.log('PASS chain=test + broadcast flag gates');
}
// Legacy/simulated/pending wallet returns: nothing broadcast
for (const [result, stage] of [
  [{ signature: 'SIMULATED-abc' }, 'WALLET_NO_SIGNED_TX'],
  [{ status: 'SIGNED', signedTxHex: 'ab'.repeat(100) }, 'WALLET_NO_SIGNED_TX'],
  [{ signedTxs: [{ role: 'commit', txHex: 'ab'.repeat(100) }] },
    'WALLET_NO_SIGNED_TX'],
  [{ status: 'PENDING_USER_CONFIRMATION', requestId: 'r1' },
    'SIGNING_PENDING_IN_WALLET'],
  [{ txHex: 'ab'.repeat(100), chainId: 'kat-mainnet' }, 'WALLET_BAD_SIGNED_TX'],
]) {
  const { forge, calls } = harness({ walletResult: result });
  await forge.prepare(spec(100));
  assert.equal((await forge.signAndBroadcast()).stage, stage);
  assert.ok(!calls.some((c) => c[0] === 'POST'), 'nothing broadcast');
  console.log('PASS honest no-broadcast:', stage);
}
// Wallet reject surfaces USER_REJECTED, nothing broadcast
{
  const { forge, calls } = harness({
    walletResult: () => { throw new Error('USER_REJECTED'); } });
  await forge.prepare(spec(100));
  assert.equal((await forge.signAndBroadcast()).stage, 'USER_REJECTED');
  assert.ok(!calls.some((c) => c[0] === 'POST'));
  console.log('PASS USER_REJECTED surfaced');
}
// Insufficient funds / web wallet mode
{
  const { forge } = harness({ walletResult: signed, utxoSat: 100 });
  await forge.prepare(spec(100));
  assert.equal((await forge.signAndBroadcast()).stage,
    'INSUFFICIENT_TESTNET_FUNDS');
  const h2 = harness({ walletResult: signed, mode: 'web' });
  await h2.forge.prepare(spec(100));
  assert.equal((await h2.forge.signAndBroadcast()).stage,
    'INSCRIBED_CONFIRMED');
  console.log('PASS funds gate + web-wallet FORGE allowed');
}
// Etch happy path (mock wallet): packet field-by-field, exact fee,
// broadcast -> confirm -> indexer read-back with balance.
const ETCH_PARAMS = { name: 'KILLAH•AUDIO•TOOLS', divisibility: 2,
  symbol: 'K', premine: '1000000',
  terms: { cap: '21000', amount: '1000',
    offsetStart: '0', offsetEnd: '100000' } };
const ETCH_TXID = 'a'.repeat(64);
const MINT_TXID = 'b'.repeat(64);
const RUNE_VIEW = { id: '187:1', name: 'KILLAHAUDIOTOOLS',
  spacedName: 'KILLAH•AUDIO•TOOLS', symbol: 'K', divisibility: 2,
  premine: '1000000', mints: '3', supply: '1003000', burned: '0',
  terms: { amount: '1000', cap: '21000', heightStart: null,
    heightEnd: null, offsetStart: '0', offsetEnd: '100000',
    mintStart: 187, mintEnd: null, mintable: true },
  etchingTxid: ETCH_TXID, height: 187 };
const RUNE_BAL = [{ id: '187:1', name: 'KILLAHAUDIOTOOLS',
  spacedName: 'KILLAH•AUDIO•TOOLS', symbol: 'K', divisibility: 2,
  amount: '1001000', displayAmount: '10010.00' }];
{
  let lookups = 0;
  const { forge, calls, out } = harness({ walletResult: signedRune,
    utxoSat: 3000000000, broadcastTxids: [ETCH_TXID],
    runeLookup: () => (++lookups === 1
      ? { status: 404, data: { ok: false, error: 'RUNE_NOT_FOUND' } }
      : { status: 200, data: { ok: true, rune: RUNE_VIEW } }),
    runeBalances: RUNE_BAL });
  const prep = await forge.prepare({ kind: 'rune-etch',
    title: 'Etch KILLAH•AUDIO•TOOLS', params: ETCH_PARAMS });
  assert.match(out.textContent, /Runestone: 6a5d/);
  assert.match(out.textContent, /name is only yours once the etch confirms/);
  const st = await forge.signAndBroadcast({ poll: { intervalMs: 1, maxTries: 5 } });
  assert.equal(st.stage, 'ETCH_CONFIRMED', out.textContent);
  assert.match(out.textContent, /Indexer rune: KILLAH•AUDIO•TOOLS \(187:1\)/);
  assert.match(out.textContent, /Your rune balance/);
  assert.match(out.textContent, /10010\.00 K \(187:1\)/);
  const packet = calls.find((c) => c[0] === 'WALLET')[2].packet;
  assert.equal(packet.version, 2);
  assert.equal(packet.chainId, 'kat-testnet');
  assert.equal(packet.sighashType, 0);
  assert.deepEqual(packet.forge, { action: 'etch', phase: 'etch',
    name: 'KILLAH•AUDIO•TOOLS', divisibility: 2, symbol: 'K',
    premine: '1000000',
    terms: { cap: '21000', amount: '1000',
      offsetStart: '0', offsetEnd: '100000' },
    serviceFeeSat: 100000,
    serviceFeeRecipient: ETCH_ADDR,
    destination: ACCT, postageSat: 330, feeRateSatPerVb: 1 });
  assert.deepEqual(packet.inputs, [{ txid: 'c'.repeat(64), vout: 0,
    amountSat: 3000000000, address: ACCT }]);
  const dataHex = encodeRunestoneHex({ etching: {
    rune: 'KILLAHAUDIOTOOLS', divisibility: 2, spacers: 32 | 1024,
    symbol: 'K', premine: 1000000n,
    terms: { amount: 1000n, cap: 21000n,
      offsetStart: 0n, offsetEnd: 100000n } }, pointer: 1 });
  assert.equal(prep.runestoneHex, dataHex, 'portal codec == src/runestone.js');
  assert.deepEqual(packet.outputs, [
    { role: 'opreturn', amountSat: 0, dataHex },
    { role: 'destination', address: ACCT, amountSat: 330 },
    { role: 'forge-fee', address: ETCH_ADDR, amountSat: 100000 },
    { role: 'change', address: ACCT,
      amountSat: 3000000000 - 330 - 100000 - packet.feeSat }]);
  assert.equal(packet.feeSat, exactVsizeFee(packet, 1), 'exact vsize x rate');
  const inSum = packet.inputs.reduce((x, i) => x + i.amountSat, 0);
  const outSum = packet.outputs.reduce((x, o) => x + o.amountSat, 0);
  assert.equal(inSum, outSum + packet.feeSat, 'value conservation');
  assert.ok(calls.some((c) => c[1].includes('/rune/KILLAHAUDIOTOOLS')));
  assert.ok(calls.some((c) => c[1].includes('/address/' + ACCT + '/runes')));
  console.log('PASS etch packet field-by-field -> ETCH_CONFIRMED + balance');
}
// Mint happy path by name: lookup resolves id + mintable terms,
// network-fee-only packet, read-back balance.
{
  const { forge, calls, out } = harness({ walletResult: signedRune,
    broadcastTxids: [MINT_TXID],
    runeLookup: () => ({ status: 200, data: { ok: true, rune: RUNE_VIEW } }),
    runeBalances: RUNE_BAL });
  await forge.prepare({ kind: 'rune-mint', title: 'Mint KILLAH•AUDIO•TOOLS',
    params: { rune: 'KILLAH•AUDIO•TOOLS' } });
  const st = await forge.signAndBroadcast({ poll: { intervalMs: 1, maxTries: 5 } });
  assert.equal(st.stage, 'MINT_CONFIRMED', out.textContent);
  assert.match(out.textContent, /Your rune balance/);
  const packet = calls.find((c) => c[0] === 'WALLET')[2].packet;
  assert.deepEqual(packet.forge, { action: 'mint', phase: 'mint',
    runeId: '187:1', destination: ACCT, postageSat: 330,
    feeRateSatPerVb: 1 });
  assert.ok(!('serviceFeeSat' in packet.forge)
    && !('serviceFeeRecipient' in packet.forge), 'mint: no service fee');
  const dataHex = encodeRunestoneHex({ mint: '187:1', pointer: 1 });
  assert.deepEqual(packet.outputs.slice(0, 2), [
    { role: 'opreturn', amountSat: 0, dataHex },
    { role: 'destination', address: ACCT, amountSat: 330 }]);
  assert.equal(packet.outputs[2].role, 'change');
  assert.equal(packet.feeSat, exactVsizeFee(packet, 1), 'exact vsize x rate');
  console.log('PASS mint lookup -> packet -> MINT_CONFIRMED + balance');
}
// Etch/mint refusals: wallet never asked, nothing broadcast.
{
  const cases = [
    ['rune-etch', { name: 'KILLAH•AUDIO•TOOLS', premine: '1' },
      () => ({ status: 200, data: { ok: true, rune: RUNE_VIEW } }),
      'RUNE_NAME_TAKEN', {}],
    ['rune-mint', { rune: '187:1' },
      () => ({ status: 200, data: { ok: true, rune: { ...RUNE_VIEW,
        terms: { ...RUNE_VIEW.terms, mintable: false } } } }),
      'MINT_NOT_OPEN', {}],
    ['rune-mint', { rune: 'NOPE' },
      () => ({ status: 404, data: { ok: false, error: 'RUNE_NOT_FOUND' } }),
      'RUNE_NOT_FOUND', {}],
    ['rune-mint', { rune: '187:1' },
      () => ({ status: 404, data: { ok: false, error: 'NOT_FOUND' } }),
      'MINT_LOOKUP_UNAVAILABLE', {}],
    ['rune-etch', { name: 'FRESH•RUNE', premine: '1' },
      () => ({ status: 404, data: { ok: false, error: 'RUNE_NOT_FOUND' } }),
      'INSUFFICIENT_TESTNET_FUNDS', { utxoSat: 100000 }] // 0.001 KAT = etch fee alone, short postage+network,
  ];
  for (const [kind, params, runeLookup, stage, extra] of cases) {
    const { forge, calls } = harness({ walletResult: signedRune,
      runeLookup, ...extra });
    await forge.prepare({ kind, title: kind, params });
    assert.equal((await forge.signAndBroadcast(
      { poll: { intervalMs: 1 } })).stage, stage);
    assert.ok(!calls.some((c) => c[0] === 'WALLET' || c[0] === 'POST'),
      stage + ': no wallet request, no broadcast');
    console.log('PASS honest refusal:', stage);
  }
}
// Coin selection excludes inscribed UTXOs (location from /address).
{
  const { forge, calls } = harness({ walletResult: signedRune,
    broadcastTxids: [MINT_TXID],
    runeLookup: () => ({ status: 200, data: { ok: true, rune: RUNE_VIEW } }),
    runeBalances: RUNE_BAL,
    utxos: [
      { txid: '9'.repeat(64), vout: 1, valueSat: 500000000,
        coinbase: false, confirmations: 5, height: 120 },
      { txid: 'c'.repeat(64), vout: 0, valueSat: 100000,
        coinbase: false, confirmations: 5, height: 120 }],
    inscriptions: [{ id: '9'.repeat(64) + 'i0',
      location: { txid: '9'.repeat(64), vout: 1, offset: 0 } }] });
  await forge.prepare({ kind: 'rune-mint', title: 'Mint',
    params: { rune: '187:1' } });
  const st = await forge.signAndBroadcast({ poll: { intervalMs: 1 } });
  assert.equal(st.stage, 'MINT_CONFIRMED');
  const packet = calls.find((c) => c[0] === 'WALLET')[2].packet;
  assert.deepEqual(packet.inputs.map((i) => i.txid), ['c'.repeat(64)],
    'inscribed UTXO excluded from coin selection');
  console.log('PASS inscribed UTXO excluded');
}
// USER_REJECTED on etch; indexer-unknown read-back stays honest.
{
  const h1 = harness({ utxoSat: 3000000000,
    walletResult: () => { throw new Error('USER_REJECTED'); },
    runeLookup: () => ({ status: 404,
      data: { ok: false, error: 'RUNE_NOT_FOUND' } }) });
  await h1.forge.prepare({ kind: 'rune-etch', title: 'Etch',
    params: ETCH_PARAMS });
  assert.equal((await h1.forge.signAndBroadcast()).stage, 'USER_REJECTED');
  assert.ok(!h1.calls.some((c) => c[0] === 'POST'));
  const h2 = harness({ walletResult: signedRune, utxoSat: 3000000000,
    broadcastTxids: [ETCH_TXID],
    runeLookup: () => ({ status: 404,
      data: { ok: false, error: 'NOT_FOUND' } }),
    runeBalances: null });
  await h2.forge.prepare({ kind: 'rune-etch', title: 'Etch',
    params: ETCH_PARAMS });
  const st = await h2.forge.signAndBroadcast(
    { poll: { intervalMs: 1, maxTries: 3 } });
  assert.equal(st.stage, 'ETCH_CONFIRMED_INDEXER_UNKNOWN', h2.out.textContent);
  assert.match(h2.out.textContent, /Indexer read-back: UNKNOWN/);
  console.log('PASS USER_REJECTED etch + honest indexer-unknown');
}
// Prepare-time validation negatives (wallet codes, nothing prepared).
{
  const { forge } = harness({ walletResult: signedRune });
  for (const [params, code] of [
    [{ name: 'bad name!', premine: '1' }, 'RUNE_BAD_NAME'],
    [{ name: 'A'.repeat(27), premine: '1' }, 'RUNE_NAME_RESERVED'],
    [{ name: 'OKRUNE', premine: '1', divisibility: 39 },
      'RUNE_BAD_DIVISIBILITY'],
    [{ name: 'OKRUNE', premine: '1', symbol: 'KK' }, 'RUNE_BAD_SYMBOL'],
    [{ name: 'OKRUNE', terms: { cap: '0', amount: '1' } },
      'RUNE_BAD_TERMS'],
    [{ name: 'OKRUNE', terms: { cap: '10', amount: '1',
        offsetStart: '100', offsetEnd: '100' } }, 'RUNE_BAD_TERMS'],
    [{ name: 'OKRUNE', premine: ((1n << 128n) - 1n).toString(),
        terms: { cap: '2', amount: '2' } }, 'RUNE_SUPPLY_OVERFLOW'],
    [{ name: 'OKRUNE' }, 'RUNE_BAD_ETCH'],
  ]) {
    await assert.rejects(forge.prepare({ kind: 'rune-etch',
      title: 'Etch', params }), (e) => e.code === code, code);
  }
  console.log('PASS etch prepare validation negatives');
}
// Real wallet integration: etch + mint packets pass the authoritative
// validator + prepareRuneForge and sign; portal broadcasts exactly
// the wallet txHex; mint runestone deciphers in the indexer codec.
{
  const walletRoot = new URL('../../katordinals-wallet/extension/src/', import.meta.url);
  if (!existsSync(new URL('psbt-packet.js', walletRoot))) {
    console.log('SKIP real-wallet etch/mint integration (sibling repo absent)');
  } else {
    const { validatePsbtPacket } = await import(new URL('psbt-packet.js', walletRoot));
    const { signForgePsbt, prepareForgePsbt } =
      await import(new URL('forge-psbt.js', walletRoot));
    const { createKatTestnetTaprootSigner } =
      await import(new URL('kat-core.js', walletRoot));
    const signer = await createKatTestnetTaprootSigner(
      'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
    for (const kind of ['rune-etch', 'rune-mint']) {
      const signedTxids = [];
      let lookups = 0;
      const { forge, calls, out } = harness({ account: signer.address,
        utxoSat: 3000000000, broadcastTxids: signedTxids,
        runeLookup: () => (kind === 'rune-etch' && ++lookups === 1
          ? { status: 404, data: { ok: false, error: 'RUNE_NOT_FOUND' } }
          : { status: 200, data: { ok: true, rune: RUNE_VIEW } }),
        runeBalances: RUNE_BAL,
        walletResult: async (method, params) => {
          const v = validatePsbtPacket(params.packet);
          assert.equal(v.ok, true, 'wallet validator: ' + JSON.stringify(v));
          const prep = await prepareForgePsbt(v.fields, signer);
          assert.equal(prep.runestoneScriptHex,
            params.packet.outputs[0].dataHex,
            'wallet-derived runestone == portal dataHex');
          const r = await signForgePsbt(v.fields, signer);
          assert.equal(r.phase, kind === 'rune-etch' ? 'etch' : 'mint');
          assert.equal(r.destination, signer.address);
          assert.ok(r.txHex.includes(params.packet.outputs[0].dataHex),
            'signed tx carries the runestone verbatim');
          if (kind === 'rune-mint') {
            const dec = decipherRunestone(
              [params.packet.outputs[0].dataHex, '5120' + '00'.repeat(32)]);
            assert.equal(dec.cenotaph, false);
            assert.deepEqual(dec.mint, { block: 187, tx: 1 });
            assert.equal(dec.pointer, 1);
          }
          signedTxids.push(r.txid);
          return r;
        } });
      await forge.prepare({ kind, title: kind,
        params: kind === 'rune-etch' ? ETCH_PARAMS : { rune: '187:1' } });
      const st = await forge.signAndBroadcast(
        { poll: { intervalMs: 1, maxTries: 5 } });
      assert.equal(st.stage,
        kind === 'rune-etch' ? 'ETCH_CONFIRMED' : 'MINT_CONFIRMED',
        out.textContent);
      assert.equal(calls.filter((c) => c[0] === 'POST').length, 1);
    }
    signer.destroy();
    console.log('PASS real wallet etch+mint integration');
  }
}
// Content-type params stripped to the wallet's bare type/subtype
{
  const { forge, calls } = harness({ walletResult: signed });
  await forge.prepare({ kind: 'inscribe-text',
    contentType: 'text/plain;charset=utf-8', title: 'note',
    payloadBytes: new TextEncoder().encode('hello kat') });
  const st = await forge.signAndBroadcast({ poll: { intervalMs: 1 } });
  assert.equal(st.stage, 'INSCRIBED_CONFIRMED', st.stage);
  const packet = calls.find((c) => c[0] === 'WALLET')[2].packet;
  assert.equal(packet.forge.contentType, 'text/plain');
  console.log('PASS contentType normalized for wallet v2');
}
console.log('forge-signing: all PASS');
