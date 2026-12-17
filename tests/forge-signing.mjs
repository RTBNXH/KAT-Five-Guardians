/* FORGE testnet signing portal tests — ONE reconciled contract:
 * wallet packet v2 (forge action inscribe, sighashType, input/
 * output roles) in, {txHex,...} out, gateway POST {txHex}.
 * Extracts the generated FORGE SIGNING JS from website/index.html
 * and drives it with mock gateway + mock/real wallet. The happy
 * path signs with the REAL KATORDINALS wallet modules (sibling
 * repo) so packet validity is proven against the authoritative
 * validator, not a copy. No simulation in the portal.
 * Run: node tests/forge-signing.mjs */
import assert from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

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
assert.ok(script.includes('REVEAL_NOT_IMPLEMENTED'), 'reveal honestly labelled');
assert.ok(!script.includes('payloadBase64') && !script.includes('signedTxs')
  && !script.includes('signedTxHex'), 'legacy v1 contract retired');
assert.ok(!/seed|privateKey|mnemonic/i.test(script), 'no keys in portal');
const csp = idx.match(/connect-src 'self' (https:\/\/[^;]+);/);
assert.ok(csp, 'CSP connect-src exact gateway origin');
assert.ok(idx.includes('var KAT_GATEWAY="' + csp[1] + '";'),
  'CSP origin matches KAT_GATEWAY exactly');

const GENESIS = '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
// Checksum-valid tkat1p (wallet test vector shape); real-signer test
// below uses the signer's own address.
const ACCT = 'tkat1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sjr2nsq';
const TXID = 'd'.repeat(64);

function harness({ origin = 'https://8ie8ieengine.xyz', account = ACCT,
  mode = 'extension', chain = 'test', walletResult, utxoSat = 100000000,
  pollConf = [0, 1], broadcast = true, feeRateSatPerVb = null } = {}) {
  const calls = [];
  const out = { textContent: '', parentNode: null };
  const sandbox = {
    console, TextEncoder, Uint8Array, Promise, Date, Math, JSON, Array,
    Object, String, Number, Error, URL, btoa, setTimeout,
    crypto: globalThis.crypto, AbortSignal,
    location: { origin },
    KAT_GATEWAY: 'https://gateway.example.test',
    document: {
      getElementById: (id) => (id === 'fg-out' ? out : null),
      createElement: () => ({ addEventListener() {} }),
    },
    fetch: async (url, opts = {}) => {
      calls.push([opts.method || 'GET', url, opts.body || null]);
      const json = (status, data) => ({ status, json: async () => data });
      // v26 gateway /status shape: broadcast flag, no fee estimate.
      if (url.endsWith('/status')) return json(200,
        { ok: true, chain, broadcast, feeRateSatPerVb });
      if (url.endsWith('/block/0')) return json(200,
        { ok: true, block: { hash: GENESIS, height: 0 } });
      if (url.includes('/address/')) return json(200, { ok: true, utxos: [
        { txid: 'c'.repeat(64), vout: 0, valueSat: utxoSat,
          coinbase: false, confirmations: 5, height: 120 }] });
      if (url.endsWith('/api/tx/broadcast')) {
        assert.deepEqual(Object.keys(JSON.parse(opts.body)), ['txHex'],
          'gateway body is exactly {txHex}');
        assert.equal(JSON.parse(opts.body).txHex.length % 2, 0);
        return json(200, { ok: true, txid: TXID, chain: 'test' });
      }
      if (url.includes('/tx/')) {
        const conf = pollConf.length > 1 ? pollConf.shift() : pollConf[0];
        return json(200, { ok: true, tx: { txid: TXID,
          confirmations: conf, height: conf ? 121 : null } });
      }
      throw new Error('unexpected fetch ' + url);
    },
  };
  sandbox.window = sandbox;
  sandbox.__katWallet = { account: () => account, mode: () => mode };
  sandbox.cat = { isKatordinalsWallet: true,
    request: async (method, params) => {
      calls.push(['WALLET', method, params]);
      return typeof walletResult === 'function'
        ? walletResult(method, params) : walletResult;
    } };
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  return { forge: sandbox.__katForge, calls, out };
}
const spec = (bytes = 62248) => ({ kind: 'inscribe-file',
  contentType: 'text/html', title: 'Audio Studio One',
  payloadBytes: new Uint8Array(bytes).fill(65) });
const signed = { signedPsbtHex: '70736274ff' + 'ab'.repeat(50),
  txHex: 'ab'.repeat(100), txid: TXID,
  chainId: 'kat-testnet', testnetOnly: true, sighashType: 0 };

// Happy path: Audio Studio One 62,248 B -> v2 packet -> txHex ->
// broadcast -> confirmed, reveal labelled NOT IMPLEMENTED.
{
  const { forge, calls, out } = harness({ walletResult: signed });
  const prep = await forge.prepare(spec());
  assert.equal(prep.payloadBytes.length, 62248);
  assert.match(prep.payloadSha256, /^[0-9a-f]{64}$/);
  assert.match(out.textContent, /REVEAL_NOT_IMPLEMENTED/);
  const st = await forge.signAndBroadcast({ poll: { intervalMs: 1, maxTries: 5 } });
  assert.equal(st.stage, 'CONFIRMED', out.textContent);
  assert.match(out.textContent, /REVEAL_NOT_IMPLEMENTED/);
  const wallet = calls.find((c) => c[0] === 'WALLET');
  assert.equal(wallet[1], 'kat_signPsbt');
  const packet = wallet[2].packet;
  assert.equal(packet.version, 2);
  assert.equal(packet.chainId, 'kat-testnet');
  assert.equal(packet.sighashType, 0);
  assert.deepEqual(packet.forge, { action: 'inscribe',
    contentType: 'text/html', contentHash: prep.payloadSha256,
    destination: ACCT, name: 'Audio Studio One' });
  assert.deepEqual(packet.inputs, [{ txid: 'c'.repeat(64), vout: 0,
    amountSat: 100000000, address: ACCT }]);
  // Commit/reveal reserve: 330 postage + ceil(62248/4)+250 reveal
  // vsize at the 1 sat/vB floor = 16,142 sat. Commit fee is the
  // small funding-tx fee (500 floor), NOT the payload vsize.
  assert.deepEqual(packet.outputs[0],
    { role: 'destination', address: ACCT, amountSat: 16142 });
  assert.equal(packet.outputs[1].role, 'change');
  assert.equal(packet.outputs[1].address, ACCT);
  assert.equal(packet.feeSat, 500);
  const inSum = packet.inputs.reduce((s, i) => s + i.amountSat, 0);
  const outSum = packet.outputs.reduce((s, o) => s + o.amountSat, 0);
  assert.equal(inSum, outSum + packet.feeSat, 'value conservation');
  assert.ok(!JSON.stringify(packet).includes('payloadBase64'),
    'payload bytes never enter the packet');
  assert.ok(packet.expiresAt > Date.now()
    && packet.expiresAt <= Date.now() + 10 * 60 * 1000, 'expiry within wallet cap');
  const post = calls.find((c) => c[0] === 'POST');
  assert.ok(post && post[1].endsWith('/api/tx/broadcast'), 'broadcast POST');
  assert.equal(JSON.parse(post[2]).txHex, signed.txHex, 'txHex accepted as-is');
  assert.ok(calls.some((c) => c[1].includes('/tx/' + TXID)), 'poll /tx/:txid');
  console.log('PASS AS1 62248B v2 packet -> txHex -> broadcast -> confirmed');
}
// Real wallet integration: packet passes the authoritative
// validator and the real Taproot signer returns the txHex the
// portal broadcasts. Skipped only if the sibling repo is absent.
{
  const walletRoot = new URL('../../katordinals-wallet/extension/src/', import.meta.url);
  if (!existsSync(new URL('psbt-packet.js', walletRoot))) {
    console.log('SKIP real-wallet integration (sibling repo absent)');
  } else {
    const { validatePsbtPacket } = await import(new URL('psbt-packet.js', walletRoot));
    const { signForgePsbt } = await import(new URL('forge-psbt.js', walletRoot));
    const { createKatTestnetTaprootSigner } =
      await import(new URL('kat-core.js', walletRoot));
    const signer = await createKatTestnetTaprootSigner(
      'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
    let signedTxHex = null;
    const { forge, calls, out } = harness({ account: signer.address,
      walletResult: async (method, params) => {
        const v = validatePsbtPacket(params.packet);
        assert.equal(v.ok, true, 'wallet validator: ' + JSON.stringify(v));
        assert.match(v.summary, /FORGE INSCRIBE/);
        const r = await signForgePsbt(v.fields, signer);
        signedTxHex = r.txHex;
        return r;
      } });
    await forge.prepare(spec());
    const st = await forge.signAndBroadcast({ poll: { intervalMs: 1, maxTries: 5 } });
    assert.equal(st.stage, 'CONFIRMED', out.textContent);
    const post = calls.find((c) => c[0] === 'POST');
    assert.equal(JSON.parse(post[2]).txHex, signedTxHex,
      'portal broadcasts exactly the wallet-signed txHex');
    signer.destroy();
    console.log('PASS real wallet validator+signer integration (AS1 packet)');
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
    'WALLET_NOT_CONNECTED');
  console.log('PASS funds + extension-only gates');
}
// Etch/mint: prepared honestly, signing refuses, wallet never asked
for (const [kind, stage] of [['rune-etch', 'RUNESTONE_NOT_IMPLEMENTED'],
  ['rune-mint', 'MINT_NOT_IMPLEMENTED']]) {
  const { forge, calls, out } = harness({ walletResult: signed });
  const params = { name: 'KILLAH•AUDIO', symbol: 'K' };
  await forge.prepare({ kind, contentType: 'application/json',
    title: 'Etch KILLAH•AUDIO', params,
    payloadBytes: new TextEncoder().encode(JSON.stringify(params)) });
  assert.match(out.textContent, new RegExp(stage));
  assert.equal((await forge.signAndBroadcast()).stage, stage);
  assert.ok(!calls.some((c) => c[0] === 'WALLET' || c[0] === 'POST'));
  console.log('PASS honest refusal:', stage);
}
// Content-type params stripped to the wallet's bare type/subtype
{
  const { forge, calls } = harness({ walletResult: signed });
  await forge.prepare({ kind: 'inscribe-text',
    contentType: 'text/plain;charset=utf-8', title: 'note',
    payloadBytes: new TextEncoder().encode('hello kat') });
  const st = await forge.signAndBroadcast({ poll: { intervalMs: 1 } });
  assert.equal(st.stage, 'CONFIRMED');
  const packet = calls.find((c) => c[0] === 'WALLET')[2].packet;
  assert.equal(packet.forge.contentType, 'text/plain');
  console.log('PASS contentType normalized for wallet v2');
}
console.log('forge-signing: all PASS');
