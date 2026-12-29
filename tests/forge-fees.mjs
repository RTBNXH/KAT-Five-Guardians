/* FORGE fair size-based fee model tests (2026-12-17).
 * Module math for 0 / 1 KB / 62,248 B Audio Studio One at every
 * tier, etch estimate-only math, portal parity (the embedded copy
 * in website/index.html must produce identical numbers), tier
 * selection flowing into the actual wallet packet, custom-rate
 * validation, and honest labels (no USD price, no flat tax).
 * Run: node tests/forge-fees.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import {
  FORGE_FEE_TIERS, FORGE_POSTAGE_SAT, forgeCommitVsize,
  forgeEstimateEtch, forgeEstimateInscribe, forgeFeeLines,
  forgeFormatKat, forgeRevealVsize, forgeSetLiveFeeTiers,
  forgeTierLines, forgeTierRate,
} from '../src/forge-fees.js';

// Tiers start UNKNOWN (null) — no hardcoded/invented rates; live
// gateway estimate loads them, fail-closed before that.
assert.deepEqual(FORGE_FEE_TIERS.map((t) => [t.id, t.satPerVb]),
  [['economy', null], ['normal', null], ['fast', null]]);
assert.throws(() => forgeTierRate('fast'),
  (e) => e.code === 'FEE_ESTIMATE_UNAVAILABLE');
assert.match(forgeTierLines(100)[0], /UNKNOWN/);
assert.equal(forgeSetLiveFeeTiers([
  { id: 'economy', satPerVb: 1 }, { id: 'normal', satPerVb: 2 },
  { id: 'fast', satPerVb: 5 }]), true);
assert.equal(forgeTierRate('fast'), 5);
assert.equal(FORGE_POSTAGE_SAT, 330);
assert.equal(forgeCommitVsize(1, 2), 154, 'commit 1-in/2-out vB');
assert.equal(forgeCommitVsize(2, 2), 212, 'each extra input +57.5 vB');
assert.equal(forgeRevealVsize(0), 250);
assert.equal(forgeRevealVsize(1024), 506);
assert.equal(forgeRevealVsize(62248), 15812, '62248/4 + 250 overhead');

// Exact totals: (commit 154 + reveal) x rate + 330 postage.
const cases = [
  // bytes, economy, normal, fast (sat)
  [0, 777, 1224, 2565],
  [1024, 5121033, 5121736, 5123845],
  [62248, 311256339, 311272348, 311320375],
];
for (const [bytes, eco, norm, fast] of cases) {
  assert.equal(forgeEstimateInscribe(bytes, 1).totalSat, eco, bytes + ' eco');
  assert.equal(forgeEstimateInscribe(bytes, 2).totalSat, norm, bytes + ' norm');
  assert.equal(forgeEstimateInscribe(bytes, 5).totalSat, fast, bytes + ' fast');
}
// Fairness: bigger file pays strictly more at every tier; no flat tax
// (a 0-byte estimate is overhead+postage only, not a fixed charge).
for (const t of FORGE_FEE_TIERS) {
  const a = forgeEstimateInscribe(0, t.satPerVb).totalSat;
  const b = forgeEstimateInscribe(1024, t.satPerVb).totalSat;
  const c = forgeEstimateInscribe(62248, t.satPerVb).totalSat;
  assert.ok(a < b && b < c, t.id + ' monotonic in size');
}
// Packet split is exact: commit fee + reserve (postage+reveal) = total.
const as1 = forgeEstimateInscribe(62248, 1);
assert.equal(as1.commitFeeSat, 197);
assert.equal(as1.serviceFeeSat, 311240000, 'AS1 62.248KB x 0.05 = 3.1124 KAT');
assert.equal(as1.reserveSat, 16142);
assert.equal(as1.commitFeeSat + as1.reserveSat + as1.serviceFeeSat, as1.totalSat);
assert.equal(as1.totalKat, '3.11256339');
assert.equal(forgeFormatKat(80160), '0.00080160');
assert.equal(forgeFormatKat(100000000), '1.00000000');
// Fractional custom rate rounds each leg up, never down.
const frac = forgeEstimateInscribe(1024, 0.5);
assert.equal(frac.commitFeeSat, 99);
assert.equal(frac.revealFeeSat, 253);
assert.equal(frac.totalSat, 99 + 253 + 330 + 5120000);

// Custom rate validation.
assert.equal(forgeTierRate('custom', 3.5), 3.5);
for (const bad of [0, -1, 0.05, 1001, NaN, 'x']) {
  assert.throws(() => forgeTierRate('custom', bad),
    (e) => e.code === 'FEE_RATE_INVALID', 'custom ' + bad);
}
assert.throws(() => forgeTierRate('turbo'),
  (e) => e.code === 'FEE_TIER_INVALID');

// Etch: estimate-only, grows with name length, OP_RETURN full vsize.
const etch = forgeEstimateEtch('KILLAH•AUDIO•TOOLS', 1);
assert.equal(etch.estimateOnly, true);
assert.equal(etch.nameLength, 18);
assert.equal(etch.runestoneScriptBytes, 30);
assert.equal(etch.opReturnVsize, 39);
assert.equal(etch.txVsize, 193);
assert.equal(etch.totalSat, 100523);
assert.equal(etch.serviceFeeSat, 100000, 'etch 0.001 KAT flat');
assert.ok(forgeEstimateEtch('ABCDEFGHIJKLMNOP', 5).totalSat >
  forgeEstimateEtch('A', 5).totalSat, 'longer name pays more');
assert.match(forgeFeeLines(etch).join('\n'), /ESTIMATE \(1 input\)/);
assert.match(forgeFeeLines(etch).join('\n'), /no USD price/);

// Display lines: KAT + Katoshi, file size, vB breakdown, no flat tax.
const lines = forgeFeeLines(as1).join('\n');
assert.match(lines, /62,248 bytes/);
assert.match(lines, /commit 197 vB \+ reveal 15,812 vB/);
assert.match(lines, /311,256,339 Katoshi \(3\.11256339 KAT testnet, no USD price\)/);
assert.match(lines, /service fee 0\.05 KAT\/KB: 311,240,000 Katoshi \(3\.11240000 KAT\)/);
assert.match(lines, /etch 0\.001 KAT flat/);
assert.ok(!/\$|USD price of|mainnet price/i.test(
  lines.replace('no USD price', '')), 'no USD/mainnet price claim');
assert.deepEqual(forgeTierLines(62248), [
  'Economy 1 Katoshi/vB (live, ~3 blocks): 311,256,339 Katoshi (3.11256339 KAT)',
  'Normal 2 Katoshi/vB (live, ~2 blocks): 311,272,348 Katoshi (3.11272348 KAT)',
  'Fast 5 Katoshi/vB (live, ~1 block): 311,320,375 Katoshi (3.11320375 KAT)']);
console.log('PASS forge-fees module math 0/1KB/62248B x tiers + etch');

// Portal parity + tier flows into the real packet.
const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
for (const ui of ['id="fg-fee-ui"', 'name="fg-fee-tier"',
  'fg-tier-economy', 'loading live estimate', 'live estimates from the actual mempool',
  'id="fg-fee-custom"', 'id="fg-fee-est"', '0.05 KAT/KB', 'etch 0.001 KAT flat',
  'no USD price', 'Bigger file pays more']) {
  assert.ok(idx.includes(ui), 'portal fee UI: ' + ui);
}
assert.ok(!idx.includes('Math.max(500'), 'flat 500 Katoshi floor removed');
const begin = idx.indexOf('BEGIN GENERATED FORGE SIGNING JS');
const script = idx.slice(idx.indexOf('<script>', begin) + 8,
  idx.indexOf('</script>', begin));
const GENESIS = '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
const KatGatewayFailover = createRequire(import.meta.url)('../website/gateway-failover.js');
const ACCT = 'tkat1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sjr2nsq';
function harness() {
  const calls = [];
  const broadcastTxids = ['e'.repeat(64), 'f'.repeat(64)];
  const out = { textContent: '', parentNode: null };
  const est = { textContent: '' };
  const sandbox = {
    console, TextEncoder, Uint8Array, Promise, Date, Math, JSON, Array,
    Object, String, Number, Error, URL, btoa, setTimeout,
    crypto: globalThis.crypto, AbortSignal, setInterval: () => 0,
    location: { origin: 'https://8ie8ieengine.xyz' },
    KAT_GATEWAY: 'https://gateway.example.test',
    document: {
      getElementById: (id) => id === 'fg-out' ? out
        : id === 'fg-fee-est' ? est : null,
      createElement: () => ({ addEventListener() {} }),
      querySelectorAll: () => [],
    },
    fetch: async (url) => {
      const json = (data) => ({ status: 200, json: async () => data });
      if (url.endsWith('/api/mempool')) return json({ ok: true,
        feeEstimate: { method: 'projected-block-cutoff',
          basis: { txCount: 0, totalVsize: 0 },
          note: 'Mempool empty: relay floor.',
          tiers: [{ id: 'economy', satPerVb: 1 },
            { id: 'normal', satPerVb: 2 },
            { id: 'fast', satPerVb: 5 }] } });
      if (url.endsWith('/status')) return json(
        { ok: true, chain: 'test', broadcast: true, feeRateSatPerVb: null, forgeFeeRecipient: 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj' });
      if (url.endsWith('/block/0')) return json(
        { ok: true, block: { hash: GENESIS, height: 0 } });
      if (url.includes('/address/')) return json({ ok: true, utxos: [
        { txid: 'c'.repeat(64), vout: 0, valueSat: 1000000000,
          coinbase: false, confirmations: 5, height: 120 }] });
      if (url.endsWith('/api/tx/broadcast')) return json(
        { ok: true, txid: broadcastTxids.shift() || 'd'.repeat(64),
          chain: 'test' });
      if (url.includes('/tx/')) return json({ ok: true, tx: {
        txid: 'd'.repeat(64), confirmations: 1, height: 121 } });
      throw new Error('unexpected fetch ' + url);
    },
  };
  sandbox.window = sandbox;
  sandbox.KatGatewayFailover = KatGatewayFailover;
  const probe = (id, primary) => ({ id, primary, ok: true, chain: 'test',
    height: 4660, bestHash: 'ab'.repeat(32), indexerLag: 0,
    genesisHash: GENESIS,
    ...(primary ? {} : { witness: { status: 'VERIFIED', reason: 'test witness' },
      witnessHeight: 4660, witnessHash: 'ab'.repeat(32),
      witnessExpiresAt: Math.floor(Date.now() / 1000) + 3600 }) });
  sandbox.__katGatewayFailover = KatGatewayFailover.crossCheck(
    [probe('gateway1', true), probe('gateway2', false)]);
  sandbox.__katWallet = { account: () => ACCT, mode: () => 'extension' };
  sandbox.cat = { isKatordinalsWallet: true,
    request: async (method, params) => { calls.push([method, params]);
      const packet = params.packet;
      const base = { txHex: 'ab'.repeat(100), chainId: 'kat-testnet',
        testnetOnly: true, sighashType: 0,
        commitAddress: 'tkat1p' + 'q'.repeat(58) };
      return packet.forge.phase === 'commit'
        ? { ...base, phase: 'commit', txid: 'e'.repeat(64),
            commitTxid: 'e'.repeat(64), commitVout: 0,
            commitAmountSat: packet.outputs[0].amountSat }
        : { ...base, phase: 'reveal', txid: 'f'.repeat(64),
            inscriptionId: 'f'.repeat(64) + 'i0' }; } };
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  return { forge: sandbox.__katForge, calls, out, est };
}
{
  const { forge, calls, out, est } = harness();
  // Embedded module parity with src/forge-fees.js.
  forge.fees.setLiveFeeTiers([{ id: 'economy', satPerVb: 1 },
    { id: 'normal', satPerVb: 2 }, { id: 'fast', satPerVb: 5 }]);
  for (const [bytes] of cases) {
    for (const t of FORGE_FEE_TIERS) {
      assert.deepEqual(
        JSON.parse(JSON.stringify(
          forge.fees.estimateInscribe(bytes, t.satPerVb))),
        JSON.parse(JSON.stringify(forgeEstimateInscribe(bytes, t.satPerVb))),
        'portal parity ' + bytes + ' ' + t.id);
    }
  }
  assert.deepEqual(forge.feeSelection(),
    { tier: 'economy', custom: 1, rate: 1 }, 'economy default');
  await forge.prepare({ kind: 'inscribe-file', contentType: 'text/html',
    title: 'Audio Studio One',
    payloadBytes: new Uint8Array(62248).fill(65) });
  assert.match(out.textContent, /311,256,339 Katoshi \(3\.11256339 KAT/);
  assert.match(out.textContent, /Fast 5 Katoshi\/vB \(live, ~1 block\): 311,320,375 Katoshi/);
  assert.match(est.textContent, /commit 197 vB \+ reveal 15,812 vB/,
    'fee UI estimate panel updated');
  // Fast tier flows into packet: commit fee ceil(197*5)=985; reserve uses the
  // exact wallet-verified reveal vsize 15,786 (estimate panel above
  // uses ceil(bytes/4)+250=15,812 and is labelled an estimate):
  // reserve 330+15786*5=79,260, total 80,030.
  const st = await forge.signAndBroadcast(
    { feeTier: 'fast', poll: { intervalMs: 1, maxTries: 3 } });
  assert.equal(st.stage, 'INSCRIBED_CONFIRMED', out.textContent);
  const packet = calls[0][1].packet;
  assert.equal(packet.forge.phase, 'commit');
  assert.equal(packet.feeSat, 985);
  assert.deepEqual(packet.outputs[0], { role: 'commit', amountSat: 79260 });
  assert.deepEqual(packet.outputs[1], { role: 'forge-fee', address: 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj', amountSat: 311240000 });
  assert.equal(packet.forge.serviceFeeSat, 311240000);
  assert.equal(packet.feeSat + packet.outputs[0].amountSat + packet.outputs[1].amountSat, 311320245);
  const reveal = calls[1][1].packet;
  assert.equal(reveal.forge.phase, 'reveal');
  assert.equal(reveal.feeSat, 15786 * 5);
  console.log('PASS portal parity + Fast tier packet (985 + 79,260 + 311,240,000 service)');
}
{
  // Custom invalid rate refuses before any wallet request.
  const { forge, calls, out } = harness();
  await forge.prepare({ kind: 'inscribe-text', contentType: 'text/plain',
    title: 't', payloadBytes: new TextEncoder().encode('hello') });
  const st = await forge.signAndBroadcast(
    { feeTier: 'custom', customSatPerVb: 0 });
  assert.equal(st.stage, 'FEE_RATE_INVALID');
  assert.equal(calls.length, 0, 'no wallet request on bad rate');
  assert.match(out.textContent, /nothing signed/);
  forge.setFeeTier('economy');
  // Etch prepare shows the 1-input estimate + exact runestone;
  // signing is live (full etch/mint flow in tests/forge-signing.mjs).
  await forge.prepare({ kind: 'rune-etch',
    title: 'Etch KILLAH•AUDIO•TOOLS',
    params: { name: 'KILLAH•AUDIO•TOOLS', premine: '1000' } });
  assert.match(out.textContent, /ESTIMATE \(1 input\)/);
  assert.match(out.textContent, /runestone OP_RETURN script ~30 B = 39 vB/);
  assert.match(out.textContent, /100,523 Katoshi \(0\.00100523 KAT/);
  assert.match(out.textContent, /Runestone: 6a5d/);
  assert.match(out.textContent, /name is only yours once the etch confirms/);
  assert.ok(!out.textContent.includes('NOT_IMPLEMENTED'));
  assert.equal(forge.state().stage, 'PREPARED');
  console.log('PASS custom validation + etch estimate/runestone prepare');
}
console.log('forge-fees: all PASS');
