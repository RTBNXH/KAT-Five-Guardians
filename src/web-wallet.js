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
const bytesToBig = (b) => BigInt('0x'
  + ([...b].map((x) => x.toString(16).padStart(2, '0')).join('') || '0'));
function bigToBytes(v, len = 32) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) { out[i] = Number(v & 255n); v >>= 8n; }
  return out;
}
const hexOf = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const bytesOfHex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
async function sha256(bytes) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}
async function taggedHash(tag, data) {
  const th = await sha256(new TextEncoder().encode(tag));
  const msg = new Uint8Array(th.length * 2 + data.length);
  msg.set(th); msg.set(th, th.length); msg.set(data, th.length * 2);
  const out = await sha256(msg); th.fill(0); msg.fill(0); return out;
}
const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function bech32Polymod(values) {
  const gen = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >> i) & 1) chk ^= gen[i];
  }
  return chk;
}
function hrpExpand(hrp) {
  const out = [];
  for (const c of hrp) out.push(c.charCodeAt(0) >> 5);
  out.push(0);
  for (const c of hrp) out.push(c.charCodeAt(0) & 31);
  return out;
}
function convertBits(data, from, to, pad = true) {
  let acc = 0, bits = 0; const out = [], max = (1 << to) - 1;
  for (const v of data) {
    acc = (acc << from) | v; bits += from;
    while (bits >= to) { bits -= to; out.push((acc >> bits) & max); }
  }
  if (pad && bits) out.push((acc << (to - bits)) & max);
  return out;
}
export function encodeTkatTaproot(outputKey) {
  const data = [1, ...convertBits(outputKey, 8, 5)];
  const pm = bech32Polymod([...hrpExpand('tkat'), ...data, 0, 0, 0, 0, 0, 0])
    ^ 0x2bc830a3;
  const checksum = [0, 1, 2, 3, 4, 5].map((i) => (pm >> (5 * (5 - i))) & 31);
  return 'tkat1' + [...data, ...checksum].map((v) => BECH32[v]).join('');
}
export function decodeTkatTaproot(address) {
  if (typeof address !== 'string' || address.length !== 64
      || !address.startsWith('tkat1p')) return null;
  const data = [];
  for (const c of address.slice(5)) {
    const v = BECH32.indexOf(c);
    if (v < 0) return null;
    data.push(v);
  }
  if (data[0] !== 1) return null;
  if (bech32Polymod([...hrpExpand('tkat'), ...data]) !== 0x2bc830a3) return null;
  const payload = data.slice(1, -6);
  let acc = 0, bits = 0; const program = [];
  for (const v of payload) {
    acc = (acc << 5) | v; bits += 5;
    while (bits >= 8) { bits -= 8; program.push((acc >> bits) & 0xff); }
  }
  if (bits >= 5 || ((acc << (8 - bits)) & 0xff) !== 0) return null;
  return program.length === 32 ? new Uint8Array(program) : null;
}
function liftX(x) {
  if (x >= P) return null;
  const y2 = mod(x * x * x + 7n);
  let y = 1n, base = y2, exp = (P + 1n) / 4n;
  while (exp) { if (exp & 1n) y = mod(y * base); base = mod(base * base); exp >>= 1n; }
  if (mod(y * y) !== y2) return null;
  return { x, y: (y & 1n) ? P - y : y };
}
export async function verifySchnorr(xonly, msg32, sig) {
  try {
    const pt = liftX(bytesToBig(xonly)); if (!pt) return false;
    const r = bytesToBig(sig.slice(0, 32)), s = bytesToBig(sig.slice(32));
    if (r >= P || s >= N) return false;
    const eBytes = await taggedHash('BIP0340/challenge',
      new Uint8Array([...sig.slice(0, 32), ...xonly, ...msg32]));
    const e = mod(bytesToBig(eBytes), N); eBytes.fill(0);
    const R = pointAdd(pointMul(s), pointMul(mod(N - e, N), pt));
    return !!R && (R.y & 1n) === 0n && R.x === r;
  } catch { return false; }
}
async function schnorrSign(priv, outputKey, msg32) {
  const d = bytesToBig(priv);
  const aux = crypto.getRandomValues(new Uint8Array(32));
  const auxHash = await taggedHash('BIP0340/aux', aux); aux.fill(0);
  const t = bigToBytes(d ^ bytesToBig(auxHash)); auxHash.fill(0);
  const rand = await taggedHash('BIP0340/nonce',
    new Uint8Array([...t, ...outputKey, ...msg32]));
  t.fill(0);
  let k = mod(bytesToBig(rand), N); rand.fill(0);
  if (k === 0n) throw new Error('SCHNORR_NONCE_FAIL');
  const R = pointMul(k);
  if (R.y & 1n) k = N - k;
  const eBytes = await taggedHash('BIP0340/challenge',
    new Uint8Array([...bigToBytes(R.x), ...outputKey, ...msg32]));
  const e = mod(bytesToBig(eBytes), N); eBytes.fill(0);
  const sig = new Uint8Array([...bigToBytes(R.x),
    ...bigToBytes(mod(k + e * d, N))]);
  if (!(await verifySchnorr(outputKey, msg32, sig))) {
    throw new Error('SCHNORR_SELF_VERIFY_FAIL');
  }
  return sig;
}

export async function createEphemeralWebWallet(privBytes = null) {
  let priv = privBytes ? new Uint8Array(privBytes)
    : crypto.getRandomValues(new Uint8Array(32));
  let d = mod(bytesToBig(priv), N);
  if (d === 0n) { priv.fill(0); throw new Error('WEB_WALLET_KEY_FAIL'); }
  const internal = pointMul(d);
  const xonly = bigToBytes(internal.x);
  const tweak = await taggedHash('TapTweak', xonly);
  const d0 = (internal.y & 1n) === 0n ? d : N - d;
  let tweaked = bigToBytes(mod(d0 + bytesToBig(tweak), N));
  tweak.fill(0); priv.fill(0); d = 0n;
  const outputPoint = pointMul(bytesToBig(tweaked));
  if (outputPoint.y & 1n) tweaked = bigToBytes(N - bytesToBig(tweaked));
  const outputKey = bigToBytes(outputPoint.x);
  const address = encodeTkatTaproot(outputKey);
  let destroyed = false;
  return Object.freeze({
    address, network: 'katTest', ephemeral: true,
    signSchnorr: async (msg32) => {
      if (destroyed) throw new Error('WEB_WALLET_DESTROYED');
      if (!(msg32 instanceof Uint8Array) || msg32.length !== 32) {
        throw new Error('BAD_SIGHASH');
      }
      return hexOf(await schnorrSign(tweaked, outputKey, msg32));
    },
    destroy: () => { destroyed = true; tweaked.fill(0); },
  });
}

const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
const u32le = (n) => new Uint8Array(
  [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff]);
const u64le = (n) => {
  const b = new Uint8Array(8); let v = BigInt(n);
  for (let i = 0; i < 8; i++) { b[i] = Number(v & 0xffn); v >>= 8n; }
  return b;
};
const varint = (n) => n < 0xfd ? new Uint8Array([n])
  : n <= 0xffff ? concat(new Uint8Array([0xfd]), u32le(n).slice(0, 2))
  : concat(new Uint8Array([0xfe]), u32le(n));
const varBytes = (b) => concat(varint(b.length), b);

export async function signWebTransfer(packet, signer) {
  if (!packet || packet.version !== 3 || packet.chainId !== 'kat-testnet'
      || !packet.transfer || packet.transfer.destination === undefined) {
    throw new Error('PSBT_BAD_TRANSFER');
  }
  const signerScript = concat(new Uint8Array([0x51, 0x20]),
    decodeTkatTaproot(signer.address));
  const outputScripts = packet.outputs.map((o) => {
    const program = decodeTkatTaproot(o.address);
    if (!program) throw new Error('PSBT_BAD_OUTPUT_ADDRESS');
    return concat(new Uint8Array([0x51, 0x20]), program);
  });
  const unsignedTx = concat(
    u32le(2), varint(packet.inputs.length),
    ...packet.inputs.map((i) => concat(bytesOfHex(i.txid).reverse(),
      u32le(i.vout), new Uint8Array([0x00]), u32le(0xfffffffd))),
    varint(packet.outputs.length),
    ...packet.outputs.map((o, n) => concat(u64le(o.amountSat),
      varBytes(outputScripts[n]))),
    u32le(0));
  const prevouts = concat(...packet.inputs.map((i) =>
    concat(bytesOfHex(i.txid).reverse(), u32le(i.vout))));
  const amounts = concat(...packet.inputs.map((i) => u64le(i.amountSat)));
  const scripts = concat(...packet.inputs.map(() => varBytes(signerScript)));
  const sequences = concat(...packet.inputs.map(() => u32le(0xfffffffd)));
  const outputs = concat(...packet.outputs.map((o, n) =>
    concat(u64le(o.amountSat), varBytes(outputScripts[n]))));
  const [shaPrevouts, shaAmounts, shaScripts, shaSeq, shaOutputs] =
    await Promise.all([prevouts, amounts, scripts, sequences, outputs]
      .map(sha256));
  const sigs = [];
  for (let index = 0; index < packet.inputs.length; index++) {
    const msg = concat(
      new Uint8Array([0x00, 0x00]), u32le(2), u32le(0),
      shaPrevouts, shaAmounts, shaScripts, shaSeq, shaOutputs,
      new Uint8Array([0x00]), u32le(index));
    const sighash = await taggedHash('TapSighash', msg);
    const sigHex = await signer.signSchnorr(sighash);
    if (!/^[0-9a-f]{128}$/.test(sigHex ?? '')) {
      throw new Error('SIGNER_BAD_OUTPUT');
    }
    sigs.push(bytesOfHex(sigHex));
  }
  const tx = concat(
    u32le(2), new Uint8Array([0x00, 0x01]), varint(packet.inputs.length),
    ...packet.inputs.map((i) => concat(bytesOfHex(i.txid).reverse(),
      u32le(i.vout), new Uint8Array([0x00]), u32le(0xfffffffd))),
    varint(packet.outputs.length),
    ...packet.outputs.map((o, n) => concat(u64le(o.amountSat),
      varBytes(outputScripts[n]))),
    ...sigs.map((sig) => concat(new Uint8Array([0x01]), varBytes(sig))),
    u32le(0));
  const txid = hexOf((await sha256(await sha256(unsignedTx))).reverse());
  return Object.freeze({
    txHex: hexOf(tx), txid, chainId: 'kat-testnet', testnetOnly: true,
    phase: 'transfer', action: 'transfer',
    destination: packet.transfer.destination,
    amountSat: packet.transfer.amountSat, feeSat: packet.feeSat,
  });
}
