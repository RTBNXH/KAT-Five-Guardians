/* Markets gateway tests — real BIP340 seller signatures, mock
 * indexer (confirmed-chain state only), no node, no broadcast.
 * Run: node --test tools/markets.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createMarkets, marketsFeeSat, decodeTkatTaproot,
  tapSighashSingleAnyoneCanPay, MARKETS_FEE_RECIPIENT_DEFAULT,
  walletCancelMessage,
} from '../src/markets.js';
import { createGateway, parseOrigins } from './testnet-gateway.mjs';

/* --- test seller wallet (taproot key-path, BIP340 sign) --- */
const P = (1n << 256n) - (1n << 32n) - 977n;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = { x: 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
  y: 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n };
const mod = (a, m = P) => ((a % m) + m) % m;
function modInv(a, m = P) {
  let [or, r] = [mod(a, m), m], [os, s] = [1n, 0n];
  while (r) { const q = or / r; [or, r] = [r, or - q * r]; [os, s] = [s, os - q * s]; }
  return mod(os, m);
}
function pointAdd(a, b) {
  if (!a) return b; if (!b) return a;
  if (a.x === b.x && mod(a.y + b.y) === 0n) return null;
  const lam = a.x === b.x && a.y === b.y
    ? mod(3n * a.x * a.x * modInv(2n * a.y))
    : mod((b.y - a.y) * modInv(b.x - a.x));
  const x = mod(lam * lam - a.x - b.x);
  return { x, y: mod(lam * (a.x - x) - a.y) };
}
function pointMul(k, point = G) {
  let r = null, a = point; k = mod(k, N);
  while (k) { if (k & 1n) r = pointAdd(r, a); a = pointAdd(a, a); k >>= 1n; }
  return r;
}
const big = (b) => BigInt('0x' + Buffer.from(b).toString('hex'));
const bytes32 = (v) => Buffer.from(v.toString(16).padStart(64, '0'), 'hex');
const sha256 = (b) => createHash('sha256').update(b).digest();
const tagged = (tag, data) => {
  const th = sha256(Buffer.from(tag));
  return sha256(Buffer.concat([th, th, data]));
};
const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function encodeTkat(program) {
  const data = [1];
  let acc = 0, bits = 0;
  for (const v of program) {
    acc = (acc << 8) | v; bits += 8;
    while (bits >= 5) { bits -= 5; data.push((acc >> bits) & 31); }
  }
  if (bits) data.push((acc << (5 - bits)) & 31);
  const hrp = [];
  for (const c of 'tkat') hrp.push(c.charCodeAt(0) >> 5);
  hrp.push(0);
  for (const c of 'tkat') hrp.push(c.charCodeAt(0) & 31);
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of [...hrp, ...data, 0, 0, 0, 0, 0, 0]) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= gen[i];
  }
  const pm = chk ^ 0x2bc830a3;
  const sum = [0, 1, 2, 3, 4, 5].map((i) => (pm >> (5 * (5 - i))) & 31);
  return 'tkat1' + [...data, ...sum].map((v) => BECH32[v]).join('');
}
function makeWallet(seedByte) {
  const priv = Buffer.alloc(32, seedByte);
  const d = mod(big(priv), N);
  const internal = pointMul(d);
  const tweak = tagged('TapTweak', bytes32(internal.x));
  const d0 = (internal.y & 1n) === 0n ? d : N - d;
  let tweaked = mod(d0 + big(tweak), N);
  const outPoint = pointMul(tweaked);
  if (outPoint.y & 1n) tweaked = N - tweaked;
  const program = bytes32(outPoint.x);
  return {
    address: encodeTkat(program), program,
    sign(msg32) {
      const aux = randomBytes(32);
      const t = bytes32(tweaked ^ big(tagged('BIP0340/aux', aux)));
      let k = mod(big(tagged('BIP0340/nonce',
        Buffer.concat([t, program, msg32]))), N);
      const R = pointMul(k);
      if (R.y & 1n) k = N - k;
      const e = mod(big(tagged('BIP0340/challenge',
        Buffer.concat([bytes32(R.x), program, msg32]))), N);
      return Buffer.concat([bytes32(R.x), bytes32(mod(k + e * tweaked, N))]);
    },
  };
}
const seller = makeWallet(7);
const buyer = makeWallet(9);
const stranger = makeWallet(11);
const scriptOf = (w) => Buffer.concat([Buffer.from([0x51, 0x20]), w.program]);
const feeProgram = decodeTkatTaproot(MARKETS_FEE_RECIPIENT_DEFAULT);
const feeScript = Buffer.concat([Buffer.from([0x51, 0x20]), feeProgram]);

const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
const vb = (b) => Buffer.concat([Buffer.from([b.length]), b]);
const kv = (key, value) => Buffer.concat([vb(Buffer.from([key])), vb(value)]);

const ASSET_TXID = 'aa'.repeat(32);
const INSC_ID = ASSET_TXID + 'i0';
function buildPsbt({ wallet = seller, outpointTxid = ASSET_TXID, vout = 0,
    assetValueSat = 330, priceSat = 100000000,
    feeSat = marketsFeeSat(priceSat), feeTo = feeScript,
    signWith = null } = {}) {
  const outputs = [
    { amountSat: priceSat, scriptPubKey: scriptOf(wallet) },
    { amountSat: feeSat, scriptPubKey: feeTo },
  ];
  const unsignedTx = Buffer.concat([
    u32(2), Buffer.from([1]),
    Buffer.from(outpointTxid, 'hex').reverse(), u32(vout),
    Buffer.from([0]), u32(0xfffffffd),
    Buffer.from([2]),
    ...outputs.map((o) => Buffer.concat([u64(o.amountSat), vb(o.scriptPubKey)])),
    u32(0),
  ]);
  const sighash = tapSighashSingleAnyoneCanPay({
    version: 2, locktime: 0, outpointTxid, vout,
    amountSat: assetValueSat, scriptPubKey: scriptOf(wallet),
    sequence: 0xfffffffd, output: outputs[0] });
  const sig = (signWith || wallet).sign(sighash);
  const psbt = Buffer.concat([
    Buffer.from('70736274ff', 'hex'),
    kv(0x00, unsignedTx), Buffer.from([0]),
    kv(0x01, Buffer.concat([u64(assetValueSat), vb(scriptOf(wallet))])),
    kv(0x03, u32(0x83)),
    kv(0x13, Buffer.concat([sig, Buffer.from([0x83])])),
    Buffer.from([0]), Buffer.from([0]), Buffer.from([0]),
  ]);
  return psbt.toString('base64');
}
/* Wallet dummy-template listing PSBT (signMarketPsbt list):
 * inputs [0]=dummy placeholder 00..0:4294967295 (empty map),
 * [1]=asset (witnessUtxo/sighash/tapInternalKey/tapKeySig);
 * outputs [0]=postage to seller, [1]=price to seller (the
 * 0x83-committed output), [2]=ceil(1.5%) fee to recipient. */
function buildWalletPsbt({ wallet = seller, outpointTxid = ASSET_TXID,
    vout = 0, assetValueSat = 330, priceSat = 100000000,
    feeSat = marketsFeeSat(priceSat), feeTo = feeScript,
    postageSat = assetValueSat, postageTo = null,
    dummyTxid = '00'.repeat(32), dummyVout = 4294967295,
    dummyMap = Buffer.from([0]), signWith = null,
    signOutputIndex = 1 } = {}) {
  const outputs = [
    { amountSat: postageSat, scriptPubKey: postageTo || scriptOf(wallet) },
    { amountSat: priceSat, scriptPubKey: scriptOf(wallet) },
    { amountSat: feeSat, scriptPubKey: feeTo },
  ];
  const unsignedTx = Buffer.concat([
    u32(2), Buffer.from([2]),
    Buffer.from(dummyTxid, 'hex').reverse(), u32(dummyVout),
    Buffer.from([0]), u32(0xfffffffd),
    Buffer.from(outpointTxid, 'hex').reverse(), u32(vout),
    Buffer.from([0]), u32(0xfffffffd),
    Buffer.from([3]),
    ...outputs.map((o) => Buffer.concat([u64(o.amountSat), vb(o.scriptPubKey)])),
    u32(0),
  ]);
  const sighash = tapSighashSingleAnyoneCanPay({
    version: 2, locktime: 0, outpointTxid, vout,
    amountSat: assetValueSat, scriptPubKey: scriptOf(wallet),
    sequence: 0xfffffffd, output: outputs[signOutputIndex] });
  const sig = (signWith || wallet).sign(sighash);
  const psbt = Buffer.concat([
    Buffer.from('70736274ff', 'hex'),
    kv(0x00, unsignedTx), Buffer.from([0]),
    dummyMap,
    kv(0x01, Buffer.concat([u64(assetValueSat), vb(scriptOf(wallet))])),
    kv(0x03, u32(0x83)),
    kv(0x17, wallet.program),
    kv(0x13, Buffer.concat([sig, Buffer.from([0x83])])),
    Buffer.from([0]), Buffer.from([0]), Buffer.from([0]),
    Buffer.from([0]),
  ]);
  return { psbtBase64: psbt.toString('base64'),
    sellerSigHex: sig.toString('hex') };
}
function mockIndexer() {
  return {
    state: 'synced', chain: 'test', height: 300,
    utxos: new Map([[ASSET_TXID + ':0', {
      txid: ASSET_TXID, vout: 0, address: seller.address,
      valueSat: 330, height: 250, coinbase: false }]]),
    inscriptions: new Map([[INSC_ID, {
      id: INSC_ID, owner: seller.address, burned: false,
      lostToFee: false, location: { txid: ASSET_TXID, vout: 0, offset: 0 } }]]),
    inscriptionLocations: new Map([[ASSET_TXID + ':0', new Set([INSC_ID])]]),
    runeIndexer: { state: { outpoints: {} } },
    txs: new Map(),
    async syncOnce() { return 'synced'; },
  };
}
const nowSec = () => Math.floor(Date.now() / 1000);
function listBody(extra = {}) {
  return { sellerAddress: seller.address, assetType: 'inscription',
    assetId: INSC_ID, priceSat: 100000000,
    expiresAt: nowSec() + 86400, psbtBase64: buildPsbt(), ...extra };
}
/* Drive createMarkets.handle with fake req/res. */
async function call(markets, method, path, { body, origin, query } = {}) {
  const req = { method, headers: {
      ...(origin ? { origin } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}) },
    async *[Symbol.asyncIterator]() {
      if (body) yield Buffer.from(JSON.stringify(body));
    } };
  let status = 0, payload = null;
  const res = {};
  const ctx = {
    clientIp: '127.0.0.1', query: new URLSearchParams(query || ''),
    label: () => ({ environment: 'test' }),
    rateOk: () => true, writeRateOk: () => true,
    readOriginOk: (o) => !o || o === 'https://8ie8ieengine.xyz',
    writeOriginOk: (o) => o === 'https://8ie8ieengine.xyz',
    send: (rq, rs, s, obj) => { status = s; payload = obj; },
    fail: (rq, rs, s, code) => { status = s; payload = { ok: false, error: code }; },
  };
  await markets.handle(req, res, path, ctx);
  return { status, payload };
}
const ORIGIN = 'https://8ie8ieengine.xyz';
function freshMarkets(indexer = mockIndexer(), extra = {}) {
  return createMarkets({ indexer,
    feeRecipient: MARKETS_FEE_RECIPIENT_DEFAULT,
    storePath: 'off', ...extra });
}

test('fee math + operator fee recipient is valid tkat1p', () => {
  assert.equal(marketsFeeSat(100000000), 1500000); // 1 KAT -> 0.015
  assert.equal(marketsFeeSat(22000), 330);
  assert.equal(marketsFeeSat(22001), 331); // ceil, never under 1.5%
  assert.ok(feeProgram && feeProgram.length === 32);
  assert.equal(decodeTkatTaproot(seller.address).toString('hex'),
    seller.program.toString('hex'));
});

test('list inscription: happy, duplicate idempotent, views carry no bearer sig', async () => {
  const m = freshMarkets();
  const body = listBody();
  const r = await call(m, 'POST', '/markets/list',
    { body, origin: ORIGIN });
  assert.equal(r.status, 201, JSON.stringify(r.payload));
  assert.equal(r.payload.listing.feeSat, 1500000);
  assert.equal(r.payload.listing.feeRecipient, MARKETS_FEE_RECIPIENT_DEFAULT);
  assert.equal(r.payload.listing.status, 'active');
  assert.equal(r.payload.listing.psbtModel, 'legacy-1input');
  assert.equal(r.payload.listing.sellerSigPresent, true);
  assert.ok(!('sellerSigHex' in r.payload.listing));
  assert.ok(!('psbtBase64' in r.payload.listing));
  const dup = await call(m, 'POST', '/markets/list',
    { body, origin: ORIGIN });
  assert.equal(dup.status, 200);
  assert.equal(dup.payload.duplicate, true);
  const list = await call(m, 'GET', '/markets/listings', { origin: ORIGIN });
  assert.equal(list.payload.listingCount, 1);
  assert.equal(list.payload.listings[0].sellerSigPresent, true);
  assert.ok(!('psbtBase64' in list.payload.listings[0]));
  assert.ok(!('sellerSigHex' in list.payload.listings[0]));
  const trades = await call(m, 'GET', '/markets/trades', {});
  assert.equal(trades.payload.tradeCount, 0);
});

test('list wallet dummy-template: stored sellerSigHex, buy-ready indices', async () => {
  const m = freshMarkets();
  const w = buildWalletPsbt();
  const body = listBody({ psbtBase64: w.psbtBase64,
    sellerSigHex: w.sellerSigHex });
  const r = await call(m, 'POST', '/markets/list',
    { body, origin: ORIGIN });
  assert.equal(r.status, 201, JSON.stringify(r.payload));
  assert.equal(r.payload.listing.psbtModel, 'wallet-dummy-template');
  assert.equal(r.payload.listing.sellerSigPresent, true);
  assert.ok(!('sellerSigHex' in r.payload.listing));
  assert.deepEqual(r.payload.listing.outpoint,
    { txid: ASSET_TXID, vout: 0 });
  assert.equal(r.payload.listing.assetValueSat, 330);
  assert.equal(r.payload.listing.feeSat, 1500000);
  const list = await call(m, 'GET', '/markets/listings',
    { origin: ORIGIN });
  assert.ok(!('sellerSigHex' in list.payload.listings[0]));
  assert.ok(!('psbtBase64' in list.payload.listings[0]));
  // Buyer-time reveal is the only sig-bearing response.
  const rev = await call(m, 'POST', '/markets/reveal', { origin: ORIGIN,
    body: { listingId: r.payload.listing.id,
      buyerAddress: buyer.address } });
  assert.equal(rev.status, 200, JSON.stringify(rev.payload));
  assert.equal(rev.payload.sellerSigHex, w.sellerSigHex);
  assert.equal(rev.payload.psbtBase64, w.psbtBase64);
  // sellerSigHex omitted: gateway derives + stores it from PSBT.
  const m2 = freshMarkets();
  const r2 = await call(m2, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ psbtBase64: w.psbtBase64 }) });
  assert.equal(r2.status, 201, JSON.stringify(r2.payload));
  assert.equal(r2.payload.listing.sellerSigPresent, true);
  assert.equal(m2._store.data.listings[0].sellerSigHex, w.sellerSigHex);
});

test('list wallet dummy-template refusals: dummy, postage, fee, sig', async () => {
  const m = freshMarkets();
  const attempt = (over) => call(m, 'POST', '/markets/list',
    { origin: ORIGIN, body: listBody(over) });
  // Dummy placeholder must be exactly 00..0:4294967295, empty map.
  assert.equal((await attempt({ psbtBase64: buildWalletPsbt(
    { dummyTxid: '11'.repeat(32) }).psbtBase64 })).payload.error,
    'PSBT_DUMMY_PLACEHOLDER_MISMATCH');
  assert.equal((await attempt({ psbtBase64: buildWalletPsbt(
    { dummyVout: 0 }).psbtBase64 })).payload.error,
    'PSBT_DUMMY_PLACEHOLDER_MISMATCH');
  assert.equal((await attempt({ psbtBase64: buildWalletPsbt(
    { dummyMap: Buffer.concat([kv(0x01,
      Buffer.concat([u64(330), vb(scriptOf(seller))])), Buffer.from([0])]) })
    .psbtBase64 })).payload.error, 'PSBT_DUMMY_PLACEHOLDER_NOT_EMPTY');
  // Asset output 0: exact postage back to seller, no shrinkage,
  // no redirection to a third party.
  assert.equal((await attempt({ psbtBase64: buildWalletPsbt(
    { postageSat: 329 }).psbtBase64 })).payload.error,
    'PSBT_ASSET_OUTPUT_MISMATCH');
  assert.equal((await attempt({ psbtBase64: buildWalletPsbt(
    { postageTo: scriptOf(stranger) }).psbtBase64 })).payload.error,
    'PSBT_ASSET_OUTPUT_MISMATCH');
  // Fee output 2: exact ceil(1.5%) to the pinned recipient.
  assert.equal((await attempt({ psbtBase64: buildWalletPsbt(
    { feeSat: 1499999 }).psbtBase64 })).payload.error,
    'PSBT_FEE_OUTPUT_MISMATCH');
  assert.equal((await attempt({ psbtBase64: buildWalletPsbt(
    { feeTo: scriptOf(seller) }).psbtBase64 })).payload.error,
    'PSBT_FEE_OUTPUT_MISMATCH');
  // Signature must commit output 1 (price): signing output 0
  // (postage) or with a stranger key fails verification.
  assert.equal((await attempt({ psbtBase64: buildWalletPsbt(
    { signOutputIndex: 0 }).psbtBase64 })).payload.error,
    'PSBT_SELLER_SIGNATURE_INVALID');
  assert.equal((await attempt({ psbtBase64: buildWalletPsbt(
    { signWith: stranger }).psbtBase64 })).payload.error,
    'PSBT_SELLER_SIGNATURE_INVALID');
  // Declared sellerSigHex must equal the PSBT tapKeySig.
  const w = buildWalletPsbt();
  assert.equal((await attempt({ psbtBase64: w.psbtBase64,
    sellerSigHex: '00'.repeat(64) })).payload.error,
    'PSBT_SELLER_SIG_MISMATCH');
  assert.equal((await attempt({ psbtBase64: w.psbtBase64,
    sellerSigHex: 'zz' })).payload.error, 'BAD_SELLER_SIG');
});

test('rune listing via wallet dummy-template', async () => {
  const indexer = mockIndexer();
  indexer.inscriptions.clear(); indexer.inscriptionLocations.clear();
  indexer.runeIndexer.state.outpoints[ASSET_TXID + ':0'] = {
    address: seller.address, balances: { '240:1': '500' } };
  const m = freshMarkets(indexer);
  const w = buildWalletPsbt({ priceSat: 50000000 });
  const r = await call(m, 'POST', '/markets/list', { origin: ORIGIN,
    body: { sellerAddress: seller.address, assetType: 'rune',
      assetId: '240:1', runeAmount: '500', priceSat: 50000000,
      expiresAt: nowSec() + 86400, psbtBase64: w.psbtBase64,
      sellerSigHex: w.sellerSigHex } });
  assert.equal(r.status, 201, JSON.stringify(r.payload));
  assert.equal(r.payload.listing.psbtModel, 'wallet-dummy-template');
  assert.equal(r.payload.listing.sellerSigPresent, true);
  assert.ok(!('sellerSigHex' in r.payload.listing));
  assert.equal(r.payload.listing.feeSat, 750000); // ceil 1.5% of 0.5 KAT
});

test('cancel wallet proof: canonical message, stale/replay/mismatch', async () => {
  const m = freshMarkets();
  const w = buildWalletPsbt();
  const { payload } = await call(m, 'POST', '/markets/list',
    { origin: ORIGIN, body: listBody({ psbtBase64: w.psbtBase64,
      sellerSigHex: w.sellerSigHex }) });
  const listing = payload.listing;
  const nonce = 'cancel-nonce-000001';
  const expiresAt = Date.now() + 300000;
  const message = walletCancelMessage(listing, nonce, expiresAt);
  assert.ok(message.startsWith('KATORDINALS MARKET CANCEL v1\n'
    + 'chain:kat-testnet\nseller:' + seller.address));
  const signatureHex = seller.sign(sha256(Buffer.from(message)))
    .toString('hex');
  const body = { listingId: listing.id, sellerAddress: seller.address,
    message, nonce, expiresAt, signatureHex };
  // Tampered message (different price) never verifies, even
  // signed by the seller over the tampered text.
  const tampered = message.replace('priceSat:100000000',
    'priceSat:1');
  const bad = await call(m, 'POST', '/markets/cancel', { origin: ORIGIN,
    body: { ...body, message: tampered,
      signatureHex: seller.sign(sha256(Buffer.from(tampered)))
        .toString('hex') } });
  assert.equal(bad.payload.error, 'CANCEL_MESSAGE_MISMATCH');
  // Expired packet proof refused.
  const staleMsg = walletCancelMessage(listing, nonce, Date.now() - 1000);
  const stale = await call(m, 'POST', '/markets/cancel',
    { origin: ORIGIN, body: { ...body, message: staleMsg,
      expiresAt: Date.now() - 1000,
      signatureHex: seller.sign(sha256(Buffer.from(staleMsg)))
        .toString('hex') } });
  assert.equal(stale.payload.error, 'CANCEL_PROOF_STALE');
  // Mixed forms refused.
  const mixed = await call(m, 'POST', '/markets/cancel',
    { origin: ORIGIN, body: { ...body, issuedAt: nowSec() } });
  assert.equal(mixed.payload.error, 'BAD_CANCEL_FIELDS');
  const ok = await call(m, 'POST', '/markets/cancel',
    { body, origin: ORIGIN });
  assert.equal(ok.status, 200, JSON.stringify(ok.payload));
  assert.equal(ok.payload.listing.status, 'cancelled');
  assert.equal(ok.payload.listing.cancelReason, 'seller-cancel');
});

test('list refusals: origin, fee output, signature, owner, price, expiry', async () => {
  const m = freshMarkets();
  assert.equal((await call(m, 'POST', '/markets/list',
    { body: listBody() })).status, 403); // no Origin
  assert.equal((await call(m, 'POST', '/markets/list',
    { body: listBody(), origin: 'https://evil.example' })).status, 403);
  const badFee = await call(m, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ psbtBase64: buildPsbt({ feeSat: 1 }) }) });
  assert.equal(badFee.payload.error, 'PSBT_FEE_OUTPUT_MISMATCH');
  const feeToSeller = await call(m, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ psbtBase64: buildPsbt({ feeTo: scriptOf(seller) }) }) });
  assert.equal(feeToSeller.payload.error, 'PSBT_FEE_OUTPUT_MISMATCH');
  const badSig = await call(m, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ psbtBase64: buildPsbt({ signWith: stranger }) }) });
  assert.equal(badSig.payload.error, 'PSBT_SELLER_SIGNATURE_INVALID');
  const notOwner = await call(m, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ sellerAddress: stranger.address,
      psbtBase64: buildPsbt({ wallet: stranger }) }) });
  assert.equal(notOwner.payload.error, 'ASSET_NOT_OWNED_BY_SELLER');
  assert.equal((await call(m, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ priceSat: 1000 }) })).payload.error, 'BAD_PRICE');
  assert.equal((await call(m, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ expiresAt: nowSec() + 60 }) })).payload.error,
    'BAD_EXPIRY');
  assert.equal((await call(m, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ psbtBase64: 'AAAA' }) })).status, 400);
});

test('rune listing: whole-outpoint amount only', async () => {
  const indexer = mockIndexer();
  indexer.inscriptions.clear(); indexer.inscriptionLocations.clear();
  indexer.runeIndexer.state.outpoints[ASSET_TXID + ':0'] = {
    address: seller.address, balances: { '240:1': '500' } };
  const m = freshMarkets(indexer);
  const body = { sellerAddress: seller.address, assetType: 'rune',
    assetId: '240:1', runeAmount: '500', priceSat: 50000000,
    expiresAt: nowSec() + 86400,
    psbtBase64: buildPsbt({ priceSat: 50000000 }) };
  const r = await call(m, 'POST', '/markets/list', { body, origin: ORIGIN });
  assert.equal(r.status, 201, JSON.stringify(r.payload));
  assert.equal(r.payload.listing.runeAmount, '500');
  const m2 = freshMarkets(indexer);
  const partial = await call(m2, 'POST', '/markets/list', { origin: ORIGIN,
    body: { ...body, runeAmount: '100' } });
  assert.equal(partial.payload.error,
    'RUNE_AMOUNT_MUST_EQUAL_OUTPOINT_BALANCE');
});

test('cancel: seller proof only, stale/replay refused', async () => {
  const m = freshMarkets();
  const { payload } = await call(m, 'POST', '/markets/list',
    { body: listBody(), origin: ORIGIN });
  const id = payload.listing.id;
  const issuedAt = nowSec();
  const msg = sha256(Buffer.from(
    `KAT-MARKETS-CANCEL:v1:${id}:${seller.address}:${issuedAt}`));
  const wrong = await call(m, 'POST', '/markets/cancel', { origin: ORIGIN,
    body: { listingId: id, sellerAddress: seller.address, issuedAt,
      signatureHex: stranger.sign(msg).toString('hex') } });
  assert.equal(wrong.status, 403);
  const stale = await call(m, 'POST', '/markets/cancel', { origin: ORIGIN,
    body: { listingId: id, sellerAddress: seller.address,
      issuedAt: issuedAt - 3600,
      signatureHex: seller.sign(msg).toString('hex') } });
  assert.equal(stale.payload.error, 'CANCEL_PROOF_STALE');
  const ok = await call(m, 'POST', '/markets/cancel', { origin: ORIGIN,
    body: { listingId: id, sellerAddress: seller.address, issuedAt,
      signatureHex: seller.sign(msg).toString('hex') } });
  assert.equal(ok.status, 200, JSON.stringify(ok.payload));
  assert.equal(ok.payload.listing.status, 'cancelled');
  const again = await call(m, 'POST', '/markets/cancel', { origin: ORIGIN,
    body: { listingId: id, sellerAddress: seller.address, issuedAt,
      signatureHex: seller.sign(msg).toString('hex') } });
  assert.equal(again.status, 409);
  const list = await call(m, 'GET', '/markets/listings', {});
  assert.equal(list.payload.listingCount, 0);
});

function spendIndexer(indexer, { paySeller = 100000000, payFee = 1500000,
    txid = 'bb'.repeat(32) } = {}) {
  indexer.utxos.delete(ASSET_TXID + ':0');
  const vout = [{ value: 330 / 1e8,
    scriptPubKey: { address: buyer.address } }];
  if (paySeller) vout.push({ value: paySeller / 1e8,
    scriptPubKey: { address: seller.address } });
  if (payFee) vout.push({ value: payFee / 1e8,
    scriptPubKey: { address: MARKETS_FEE_RECIPIENT_DEFAULT } });
  indexer.txs.set(txid, { height: 301, tx: { txid,
    vin: [{ txid: 'cc'.repeat(32), vout: 0 },
          { txid: ASSET_TXID, vout: 0 }], vout } });
  const insc = indexer.inscriptions.get(INSC_ID);
  insc.owner = buyer.address;
  insc.location = { txid, vout: 0, offset: 0 };
  return txid;
}

test('sale detection: sold + trade, fee verified from actual tx', async () => {
  const indexer = mockIndexer();
  const m = freshMarkets(indexer);
  await call(m, 'POST', '/markets/list', { body: listBody(), origin: ORIGIN });
  const txid = spendIndexer(indexer);
  const trades = await call(m, 'GET', '/markets/trades', {});
  assert.equal(trades.payload.tradeCount, 1);
  const t = trades.payload.trades[0];
  assert.equal(t.txid, txid);
  assert.equal(t.feeVerified, true);
  assert.equal(t.buyerAddress, buyer.address);
  assert.equal(t.priceSat, 100000000);
  const active = await call(m, 'GET', '/markets/listings', {});
  assert.equal(active.payload.listingCount, 0);
  const sold = await call(m, 'GET', '/markets/listings',
    { query: 'status=sold' });
  assert.equal(sold.payload.listings[0].soldTxid, txid);
});

test('sale without fee output: sold but feeVerified false (honest)', async () => {
  const indexer = mockIndexer();
  const m = freshMarkets(indexer);
  await call(m, 'POST', '/markets/list', { body: listBody(), origin: ORIGIN });
  spendIndexer(indexer, { payFee: 0 });
  const trades = await call(m, 'GET', '/markets/trades', {});
  assert.equal(trades.payload.tradeCount, 1);
  assert.equal(trades.payload.trades[0].feeVerified, false);
  assert.equal(trades.payload.trades[0].feePaidSat, 0);
});

test('seller self-spend is not a sale; reorg reactivates + voids trade', async () => {
  const indexer = mockIndexer();
  const m = freshMarkets(indexer);
  await call(m, 'POST', '/markets/list', { body: listBody(), origin: ORIGIN });
  spendIndexer(indexer, { paySeller: 0, payFee: 0 });
  let list = await call(m, 'GET', '/markets/listings',
    { query: 'status=cancelled' });
  assert.equal(list.payload.listings[0].cancelReason, 'utxo-spent-not-sale');
  assert.equal((await call(m, 'GET', '/markets/trades', {}))
    .payload.tradeCount, 0);

  const indexer2 = mockIndexer();
  const m2 = freshMarkets(indexer2);
  await call(m2, 'POST', '/markets/list', { body: listBody(), origin: ORIGIN });
  const txid = spendIndexer(indexer2);
  assert.equal((await call(m2, 'GET', '/markets/trades', {}))
    .payload.tradeCount, 1);
  // Reorg: sale tx gone, asset UTXO back, owner back to seller.
  indexer2.txs.delete(txid);
  indexer2.utxos.set(ASSET_TXID + ':0', { txid: ASSET_TXID, vout: 0,
    address: seller.address, valueSat: 330, height: 250, coinbase: false });
  const insc = indexer2.inscriptions.get(INSC_ID);
  insc.owner = seller.address;
  insc.location = { txid: ASSET_TXID, vout: 0, offset: 0 };
  assert.equal((await call(m2, 'GET', '/markets/listings', {}))
    .payload.listingCount, 1);
  assert.equal((await call(m2, 'GET', '/markets/trades', {}))
    .payload.tradeCount, 0);
});

test('expiry transition + persistent store reload', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kat-markets-'));
  const storePath = join(dir, 'markets-store.json');
  let clock = Date.now();
  const m = createMarkets({ indexer: mockIndexer(),
    feeRecipient: MARKETS_FEE_RECIPIENT_DEFAULT, storePath,
    now: () => clock });
  const body = listBody({ expiresAt: Math.floor(clock / 1000) + 3600 });
  assert.equal((await call(m, 'POST', '/markets/list',
    { body, origin: ORIGIN })).status, 201);
  const reloaded = createMarkets({ indexer: mockIndexer(),
    feeRecipient: MARKETS_FEE_RECIPIENT_DEFAULT, storePath,
    now: () => clock });
  assert.equal(reloaded.counts().activeListings, 1);
  clock += 3601 * 1000;
  reloaded.refresh();
  assert.equal(reloaded.counts().activeListings, 0);
  const expired = await call(reloaded, 'GET', '/markets/listings',
    { query: 'status=expired' });
  assert.equal(expired.payload.listingCount, 1);
});

test('gateway integration: routes, origin gate, status counts, rate limit', async () => {
  const indexer = mockIndexer();
  const rpc = async (method) => {
    if (method === 'getblockchaininfo') return { chain: 'test',
      blocks: 300, headers: 300, bestblockhash: 'dd'.repeat(32),
      initialblockdownload: false };
    if (method === 'getmempoolinfo') return { size: 0, bytes: 0 };
    if (method === 'getnetworkinfo') return { connections: 2 };
    throw new Error('unexpected ' + method);
  };
  const cfg = { port: 0, rpcUrl: 'http://127.0.0.1:18443',
    cookieFile: null, rpcUser: null, rpcPass: null,
    origins: parseOrigins(null, false), rateLimit: 120,
    pollMs: 60000, maxBlocks: 20000, marketsStorePath: 'off',
    marketsWriteRate: 2 };
  const gw = createGateway(cfg, { rpc, indexer });
  const addr = await gw.start();
  const base = 'http://127.0.0.1:' + addr.port;
  try {
    const noOrigin = await fetch(base + '/markets/list', { method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(listBody()) });
    assert.equal(noOrigin.status, 403);
    const ok = await fetch(base + '/markets/list', { method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify(listBody()) });
    assert.equal(ok.status, 201, await ok.clone().text());
    assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);
    const listings = await (await fetch(base + '/markets/listings',
      { headers: { origin: ORIGIN } })).json();
    assert.equal(listings.listingCount, 1);
    const status = await (await fetch(base + '/status')).json();
    assert.equal(status.markets.activeListings, 1);
    assert.equal(status.markets.feeRecipient,
      MARKETS_FEE_RECIPIENT_DEFAULT);
    // Write bucket is 2/min: third write (incl. the 403? no —
    // origin gate runs first) — two more writes, second is 429.
    const w2 = await fetch(base + '/markets/cancel', { method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ listingId: 'nope',
        sellerAddress: seller.address, issuedAt: nowSec(),
        signatureHex: '00'.repeat(64) }) });
    assert.equal(w2.status, 404);
    const w3 = await fetch(base + '/markets/cancel', { method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ listingId: 'nope',
        sellerAddress: seller.address, issuedAt: nowSec(),
        signatureHex: '00'.repeat(64) }) });
    assert.equal(w3.status, 429);
  } finally { await gw.stop(); }
});

/* Bearer-PSBT regression: the 0x83 seller sig must never ride
 * a listing view, and reveal must close the moment a listing
 * leaves active. */
const noSigAnywhere = (payload, sigHex) => {
  const text = JSON.stringify(payload);
  assert.ok(!text.includes(sigHex), 'sig leaked in payload');
  assert.ok(!text.includes('psbtBase64'), 'psbt field leaked');
};
test('reveal gating: origin, seller-buyer, bad fields, unknown', async () => {
  const m = freshMarkets();
  const w = buildWalletPsbt();
  const { payload } = await call(m, 'POST', '/markets/list',
    { origin: ORIGIN, body: listBody({ psbtBase64: w.psbtBase64,
      sellerSigHex: w.sellerSigHex }) });
  const id = payload.listing.id;
  const reveal = (body, origin = ORIGIN) =>
    call(m, 'POST', '/markets/reveal', { body, origin });
  assert.equal((await reveal({ listingId: id,
    buyerAddress: buyer.address }, null)).status, 403);
  assert.equal((await call(m, 'GET', '/markets/reveal',
    { origin: ORIGIN })).status, 405);
  assert.equal((await reveal({ listingId: id,
    buyerAddress: seller.address })).payload.error, 'BUYER_IS_SELLER');
  assert.equal((await reveal({ listingId: id,
    buyerAddress: 'tkat1pqqq' })).payload.error, 'BAD_BUYER_ADDRESS');
  assert.equal((await reveal({ listingId: id,
    buyerAddress: buyer.address, extra: 1 })).payload.error,
    'BAD_REVEAL_FIELDS');
  const unknown = await reveal({ listingId: '00'.repeat(16),
    buyerAddress: buyer.address });
  assert.equal(unknown.status, 409);
  assert.equal(unknown.payload.error, 'LISTING_NOT_ACTIVE');
  noSigAnywhere(unknown.payload, w.sellerSigHex);
  // UTXO gone but spend not indexed yet: refresh cannot
  // transition, reveal still refuses.
  const indexer2 = mockIndexer();
  const m2 = freshMarkets(indexer2);
  const r2 = await call(m2, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ psbtBase64: w.psbtBase64,
      sellerSigHex: w.sellerSigHex }) });
  indexer2.utxos.delete(ASSET_TXID + ':0');
  const dead = await call(m2, 'POST', '/markets/reveal',
    { origin: ORIGIN, body: { listingId: r2.payload.listing.id,
      buyerAddress: buyer.address } });
  assert.equal(dead.status, 409);
  noSigAnywhere(dead.payload, w.sellerSigHex);
});

test('cancelled/expired/sold views strip sig; cancel+expiry purge store', async () => {
  // Cancelled (seller-cancel): view stripped, store purged,
  // reveal closed, cancel response honest about revocation.
  const m = freshMarkets();
  const w = buildWalletPsbt();
  const { payload } = await call(m, 'POST', '/markets/list',
    { origin: ORIGIN, body: listBody({ psbtBase64: w.psbtBase64,
      sellerSigHex: w.sellerSigHex }) });
  const id = payload.listing.id;
  const issuedAt = nowSec();
  const msg = sha256(Buffer.from(
    `KAT-MARKETS-CANCEL:v1:${id}:${seller.address}:${issuedAt}`));
  const cancelled = await call(m, 'POST', '/markets/cancel',
    { origin: ORIGIN, body: { listingId: id,
      sellerAddress: seller.address, issuedAt,
      signatureHex: seller.sign(msg).toString('hex') } });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.payload.revocation, 'off-chain-delist-only');
  assert.match(cancelled.payload.warning, /move the asset UTXO/);
  assert.equal(cancelled.payload.listing.sellerSigPresent, false);
  noSigAnywhere(cancelled.payload, w.sellerSigHex);
  assert.equal(m._store.data.listings[0].sellerSigHex, undefined);
  assert.equal(m._store.data.listings[0].psbtBase64, undefined);
  for (const q of ['status=cancelled', 'status=all']) {
    const view = await call(m, 'GET', '/markets/listings', { query: q });
    assert.equal(view.payload.listings[0].sellerSigPresent, false);
    noSigAnywhere(view.payload, w.sellerSigHex);
  }
  const rev = await call(m, 'POST', '/markets/reveal',
    { origin: ORIGIN, body: { listingId: id,
      buyerAddress: buyer.address } });
  assert.equal(rev.status, 409);
  noSigAnywhere(rev.payload, w.sellerSigHex);

  // Pre-fix store row: seller-cancelled WITH sig on disk is
  // purged on sight and never exposed.
  m._store.data.listings[0].sellerSigHex = w.sellerSigHex;
  m._store.data.listings[0].psbtBase64 = w.psbtBase64;
  const legacy = await call(m, 'GET', '/markets/listings',
    { query: 'status=cancelled' });
  noSigAnywhere(legacy.payload, w.sellerSigHex);
  assert.equal(m._store.data.listings[0].sellerSigHex, undefined);

  // Expired: stripped + purged + reveal closed.
  let clock = Date.now();
  const me = createMarkets({ indexer: mockIndexer(),
    feeRecipient: MARKETS_FEE_RECIPIENT_DEFAULT, storePath: 'off',
    now: () => clock });
  const re = await call(me, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ psbtBase64: w.psbtBase64,
      sellerSigHex: w.sellerSigHex,
      expiresAt: Math.floor(clock / 1000) + 3600 }) });
  clock += 3601 * 1000;
  const expired = await call(me, 'GET', '/markets/listings',
    { query: 'status=expired' });
  assert.equal(expired.payload.listingCount, 1);
  assert.equal(expired.payload.listings[0].sellerSigPresent, false);
  noSigAnywhere(expired.payload, w.sellerSigHex);
  assert.equal(me._store.data.listings[0].sellerSigHex, undefined);
  const revE = await call(me, 'POST', '/markets/reveal',
    { origin: ORIGIN, body: { listingId: re.payload.listing.id,
      buyerAddress: buyer.address } });
  assert.equal(revE.status, 409);
  noSigAnywhere(revE.payload, w.sellerSigHex);

  // Sold: view stripped, reveal closed. Sig retained in
  // store only, for reorg reactivation.
  const indexer = mockIndexer();
  const ms = freshMarkets(indexer);
  const rs = await call(ms, 'POST', '/markets/list', { origin: ORIGIN,
    body: listBody({ psbtBase64: w.psbtBase64,
      sellerSigHex: w.sellerSigHex }) });
  spendIndexer(indexer);
  const sold = await call(ms, 'GET', '/markets/listings',
    { query: 'status=sold' });
  assert.equal(sold.payload.listingCount, 1);
  noSigAnywhere(sold.payload, w.sellerSigHex);
  const revS = await call(ms, 'POST', '/markets/reveal',
    { origin: ORIGIN, body: { listingId: rs.payload.listing.id,
      buyerAddress: buyer.address } });
  assert.equal(revS.status, 409);
  noSigAnywhere(revS.payload, w.sellerSigHex);
});
