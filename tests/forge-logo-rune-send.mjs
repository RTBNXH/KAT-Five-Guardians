/* FORGE With Logo inscription chain + rune-send wiring tests.
 * Drives generated FORGE SIGNING JS with mock gateway/wallet:
 * etch+text logo -> JSON declaration inscribe -> gateway read-back
 * LOGO_LINKED_CONFIRMED; etch+file logo web -> tag-5 metadata in
 * commit packet; etch+file logo extension -> file + declaration
 * inscription. Static: drawer rune-send panel + v5 approve/sign.
 * Run: node tests/forge-logo-rune-send.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const idx = readFileSync(new URL('../website/index.html', import.meta.url), 'utf8');
assert.ok(idx.includes('id="kw-drawer-rune-send"')
  && idx.includes('Approve, sign')
  && idx.includes('signWebRuneSend')
  && idx.includes('RUNE_SEND_WEB_WALLET_ONLY'),
  'drawer rune-send approve/sign wired, extension gap honest');
const begin = idx.indexOf('BEGIN GENERATED FORGE SIGNING JS');
const script = idx.slice(idx.indexOf('<script>', begin) + 8,
  idx.indexOf('</script>', begin));
assert.ok(script.includes('LOGO_LINKED_CONFIRMED')
  && script.includes('logo-file-tag5')
  && script.includes('metadataBase64'));

const GENESIS = '00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
const ACCT = 'tkat1pqqqsyqcyq5rqwzqfpg9scrgwpugpzysnzs23v9ccrydpk8qarc0sjr2nsq';
const FEE = 'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';

function harness(mode) {
  const packets = [], broadcasts = [];
  let revealTxid = null, etched = false;
  const out = { textContent: '', parentNode: null };
  const sandbox = {
    console, TextEncoder, TextDecoder, Uint8Array, Promise, Date, Math,
    JSON, Array, Object, String, Number, Error, URL, btoa, atob,
    setTimeout, crypto: globalThis.crypto, AbortSignal,
    setInterval: () => 0, location: { origin: 'https://8ie8ieengine.xyz' },
    KAT_GATEWAY: 'https://gateway.example.test',
    document: { getElementById: (id) => (id === 'fg-out' ? out : null),
      createElement: () => ({ addEventListener() {} }) },
    fetch: async (url, opts = {}) => {
      const json = (status, data) => ({ status, json: async () => data });
      if (url.endsWith('/api/mempool')) return json(200, { ok: true,
        feeEstimate: { method: 'x', basis: { txCount: 0, totalVsize: 0 },
          note: 'empty', tiers: [{ id: 'economy', satPerVb: 1 },
            { id: 'normal', satPerVb: 2 }, { id: 'fast', satPerVb: 5 }] } });
      if (url.endsWith('/status')) return json(200,
        { ok: true, chain: 'test', broadcast: true, forgeFeeRecipient: FEE });
      if (url.endsWith('/block/0')) return json(200,
        { ok: true, block: { hash: GENESIS, height: 0 } });
      if (url.includes('/rune/')) {
        if (!etched) return json(404, { ok: false, error: 'RUNE_NOT_FOUND' });
        return json(200, { ok: true, rune: { id: '900:1', name: 'LOGOTEST',
          spacedName: 'LOGO•TEST', supply: '100', mints: '0', terms: null,
          etcher: ACCT, etchingTxid: 'a'.repeat(64),
          logoInscriptionId: revealTxid ? revealTxid + 'i0' : null,
          logo: revealTxid ? { inscriptionId: revealTxid + 'i0' } : null } });
      }
      if (url.includes('/address/') && url.endsWith('/runes'))
        return json(200, { ok: true, runeBalances: [], runeOutpoints: [] });
      if (url.includes('/address/')) return json(200, { ok: true,
        inscriptions: [], utxos: [{ txid: 'c'.repeat(64), vout: 0,
          valueSat: 100000000, coinbase: false, confirmations: 5 }] });
      if (url.endsWith('/api/tx/broadcast')) {
        const txid = broadcasts.shift();
        return json(200, { ok: true, txid, chain: 'test' });
      }
      if (url.includes('/tx/')) return json(200, { ok: true,
        tx: { txid: url.split('/tx/')[1], confirmations: 1, height: 900 } });
      throw new Error('unexpected fetch ' + url);
    },
  };
  sandbox.window = sandbox;
  const sign = async (packet) => {
    packets.push(packet);
    const f = packet.forge;
    const base = { txHex: 'ab'.repeat(100), chainId: 'kat-testnet',
      testnetOnly: true, sighashType: 0,
      commitAddress: 'tkat1p' + 'q'.repeat(58) };
    if (f.phase === 'etch') {
      etched = true; broadcasts.push('a'.repeat(64));
      return { ...base, phase: 'etch', txid: 'a'.repeat(64),
        runestoneScriptHex: packet.outputs[0].dataHex,
        destination: ACCT, serviceFeeSat: 100000 };
    }
    if (f.phase === 'commit') {
      const txid = String(packets.length).repeat(64).slice(0, 64);
      broadcasts.push(txid);
      return { ...base, phase: 'commit', txid, commitTxid: txid,
        commitVout: 0, commitAmountSat: packet.outputs[0].amountSat };
    }
    const txid = String(packets.length + 5).repeat(64).slice(0, 64);
    broadcasts.push(txid); revealTxid = txid;
    return { ...base, phase: 'reveal', txid, inscriptionId: txid + 'i0' };
  };
  sandbox.__katWallet = { account: () => ACCT, mode: () => mode,
    requestSign: sign };
  sandbox.cat = { isKatordinalsWallet: true,
    request: async (m, params) => sign(params.packet) };
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  return { forge: sandbox.__katForge, packets, out };
}

const etchSpec = (logo) => ({ kind: 'rune-etch',
  params: { name: 'LOGO•TEST', premine: '100', mintable: false },
  logo, title: 'Etch LOGO•TEST' });

// 1. Text logo: etch -> JSON declaration commit/reveal -> linked.
{
  const h = harness('web');
  const payload = new TextEncoder().encode(JSON.stringify(
    { kind: 'rune-logo', rune: 'LOGO•TEST', logoText: 'K.A.T.' }));
  await h.forge.prepare(etchSpec({ mode: 'text',
    contentType: 'application/json', payloadBytes: payload,
    logoText: 'K.A.T.' }));
  const st = await h.forge.signAndBroadcast({ poll: { intervalMs: 1 } });
  assert.equal(st.stage, 'LOGO_LINKED_CONFIRMED', h.out.textContent);
  assert.deepEqual(h.packets.map((p) => p.forge.phase),
    ['etch', 'commit', 'reveal']);
  const decl = JSON.parse(Buffer.from(
    h.packets[1].forge.payloadBase64, 'base64').toString('utf8'));
  assert.deepEqual(decl, { kind: 'rune-logo', rune: 'LOGO•TEST',
    logoText: 'K.A.T.' });
  assert.equal(h.packets[1].forge.logoRune, 'LOGO•TEST');
  console.log('PASS etch+text logo -> declaration -> LOGO_LINKED_CONFIRMED');
}
// 2. File logo + web wallet: tag-5 metadata in commit packet.
{
  const h = harness('web');
  await h.forge.prepare(etchSpec({ mode: 'file', contentType: 'image/png',
    payloadBytes: new Uint8Array([137, 80, 78, 71]), title: 'logo.png' }));
  const st = await h.forge.signAndBroadcast({ poll: { intervalMs: 1 } });
  assert.equal(st.stage, 'LOGO_LINKED_CONFIRMED', h.out.textContent);
  assert.deepEqual(h.packets.map((p) => p.forge.phase),
    ['etch', 'commit', 'reveal']);
  const meta = JSON.parse(Buffer.from(
    h.packets[1].forge.metadataBase64, 'base64').toString('utf8'));
  assert.deepEqual(meta, { kind: 'rune-logo', rune: 'LOGO•TEST' });
  assert.equal(h.packets[1].forge.metadataBytes,
    Buffer.from(JSON.stringify(meta)).length);
  assert.match(h.packets[1].forge.metadataHash, /^[0-9a-f]{64}$/);
  console.log('PASS etch+file logo (web) -> tag-5 metadata -> linked');
}
// 3. File logo + extension: file inscribe + declaration inscribe.
{
  const h = harness('extension');
  await h.forge.prepare(etchSpec({ mode: 'file', contentType: 'image/png',
    payloadBytes: new Uint8Array([137, 80, 78, 71]), title: 'logo.png' }));
  const st = await h.forge.signAndBroadcast({ poll: { intervalMs: 1 } });
  assert.equal(st.stage, 'LOGO_LINKED_CONFIRMED', h.out.textContent);
  assert.deepEqual(h.packets.map((p) => p.forge.phase),
    ['etch', 'commit', 'reveal', 'commit', 'reveal']);
  assert.equal(h.packets[1].forge.metadataBase64, undefined);
  const decl = JSON.parse(Buffer.from(
    h.packets[3].forge.payloadBase64, 'base64').toString('utf8'));
  assert.equal(decl.kind, 'rune-logo');
  assert.match(decl.inscriptionId, /^[0-9a-f]{64}i0$/);
  console.log('PASS etch+file logo (extension) -> file + declaration -> linked');
}
console.log('forge-logo-rune-send: all PASS');
