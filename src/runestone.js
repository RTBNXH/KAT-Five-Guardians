/* KAT runestone codec — testnet only, mainnet NO-GO.
 * KAT-2026-048: this module was missing from the repo while
 * src/rune-indexer.js and tests/forge-signing.mjs imported it, so a
 * clean clone could not run forge-signing or the rune indexer.
 * Reconstructed to mirror the portal encoder in
 * tools/build-website.mjs (runestoneHex) and the wallet encoder
 * byte-for-byte: ord tag order, Mint tag repeated per value,
 * pointer last before body, edicts delta-encoded after Body (0).
 * Decipher follows ord cenotaph rules for the cases the indexer
 * relies on: unknown even tag, duplicate singleton field, unknown
 * flag bits, out-of-range divisibility/pointer/edict output,
 * etching/terms fields without their flags, malformed pushes or
 * LEB128, and incomplete edicts are cenotaphs (burn), never throws.
 */
export const RESERVED_RUNE_VALUE =
  6402364363415443603228541259936211926n;
const U128_MAX = (1n << 128n) - 1n;

export function runeNameToValue(name) {
  const letters = String(name).replace(/•/g, '');
  if (!/^[A-Z]+$/.test(letters) || letters.length > 28)
    throw new Error('RUNE_BAD_NAME: ' + name);
  let value = 0n;
  for (let i = 0; i < letters.length; i++) {
    if (i > 0) value += 1n;
    value = value * 26n + BigInt(letters.charCodeAt(i) - 65);
  }
  return value;
}

export function runeValueToName(value) {
  let v = BigInt(value);
  let name = '';
  // Inverse of runeNameToValue: peel base-26 digits, subtracting
  // the +1 step added between letters.
  while (true) {
    name = String.fromCharCode(65 + Number(v % 26n)) + name;
    v = v / 26n;
    if (v === 0n) break;
    v -= 1n;
  }
  return name;
}

export function isReservedRuneValue(value) {
  return BigInt(value) >= RESERVED_RUNE_VALUE;
}

export function reservedRuneValue(height, txIndex) {
  return RESERVED_RUNE_VALUE
    + (BigInt(height) << 32n) + BigInt(txIndex);
}

export function spacedRuneName(name, spacers = 0) {
  if (!name) return name;
  let out = '';
  for (let i = 0; i < name.length; i++) {
    out += name[i];
    if (i < name.length - 1 && (Number(spacers) & (1 << i)))
      out += '•';
  }
  return out;
}

export function formatRuneId(id) {
  if (typeof id === 'string') return id;
  return id.block + ':' + id.tx;
}

export function parseRuneId(id) {
  if (id && typeof id === 'object'
      && Number.isInteger(id.block) && Number.isInteger(id.tx))
    return { block: id.block, tx: id.tx };
  const m = /^(\d+):(\d+)$/.exec(String(id ?? ''));
  if (!m) throw new Error('RUNE_BAD_ID: ' + id);
  return { block: Number(m[1]), tx: Number(m[2]) };
}

export function isOpReturnScript(hex) {
  return typeof hex === 'string'
    && hex.toLowerCase().startsWith('6a');
}

function leb(n) {
  const out = [];
  n = BigInt(n);
  if (n < 0n || n > U128_MAX) throw new Error('RUNESTONE_OVERFLOW');
  do {
    let b = Number(n & 127n);
    n >>= 7n;
    if (n > 0n) b |= 128;
    out.push(b);
  } while (n > 0n);
  return out;
}

export function encodeRunestoneHex({ etching = null, mint = null,
    pointer = null, edicts = [] } = {}) {
  const ints = [];
  const f = (tag, v) => {
    if (v !== null && v !== undefined)
      ints.push(BigInt(tag), BigInt(v));
  };
  if (etching) {
    f(2, 1 | (etching.terms ? 2 : 0) | (etching.turbo ? 4 : 0));
    if (etching.rune !== null && etching.rune !== undefined) {
      const value = typeof etching.rune === 'object'
        ? BigInt(etching.rune.value)
        : typeof etching.rune === 'bigint' || /^\d+$/.test(etching.rune)
          ? BigInt(etching.rune)
          : runeNameToValue(etching.rune);
      f(4, value);
    }
    f(1, etching.divisibility);
    if (etching.spacers) f(3, etching.spacers);
    f(5, etching.symbol
      ? String(etching.symbol).codePointAt(0) : null);
    f(6, etching.premine);
    if (etching.terms) {
      f(10, etching.terms.amount);
      f(8, etching.terms.cap);
      f(12, etching.terms.heightStart);
      f(14, etching.terms.heightEnd);
      f(16, etching.terms.offsetStart);
      f(18, etching.terms.offsetEnd);
    }
  }
  if (mint !== null && mint !== undefined) {
    const id = parseRuneId(mint);
    ints.push(20n, BigInt(id.block), 20n, BigInt(id.tx));
  }
  f(22, pointer);
  if (edicts && edicts.length) {
    ints.push(0n);
    const sorted = [...edicts].map((e) => ({
      id: parseRuneId(e.id), amount: BigInt(e.amount),
      output: e.output,
    })).sort((a, b) => a.id.block - b.id.block || a.id.tx - b.id.tx);
    let prev = { block: 0, tx: 0 };
    for (const e of sorted) {
      const dBlock = e.id.block - prev.block;
      const dTx = dBlock === 0 ? e.id.tx - prev.tx : e.id.tx;
      if (dBlock < 0 || dTx < 0) throw new Error('RUNESTONE_EDICT_ORDER');
      ints.push(BigInt(dBlock), BigInt(dTx), e.amount,
        BigInt(e.output));
      prev = e.id;
    }
  }
  const payload = ints.flatMap(leb);
  const push = payload.length < 76 ? [payload.length]
    : payload.length <= 255 ? [0x4c, payload.length]
    : [0x4d, payload.length & 255, payload.length >> 8];
  return [0x6a, 0x5d, ...push, ...payload]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

function scriptHexOf(output) {
  if (typeof output === 'string') return output.toLowerCase();
  return (output?.scriptPubKey?.hex || output?.hex || '')
    .toLowerCase();
}

function payloadBytes(hex) {
  // Returns {bytes} or {cenotaph:true} for non-push opcodes.
  const bytes = [];
  let i = 4; // skip 6a5d
  const byteAt = (j) => parseInt(hex.slice(j, j + 2), 16);
  while (i < hex.length) {
    const op = byteAt(i);
    i += 2;
    let len;
    if (op < 0x4c) len = op;
    else if (op === 0x4c) { len = byteAt(i); i += 2; }
    else if (op === 0x4d) {
      len = byteAt(i) | (byteAt(i + 2) << 8); i += 4;
    } else if (op === 0x4e) {
      len = byteAt(i) | (byteAt(i + 2) << 8)
        | (byteAt(i + 4) << 16) | (byteAt(i + 6) << 24);
      i += 8;
    } else return { cenotaph: true };
    if (i + len * 2 > hex.length) return { cenotaph: true };
    for (let k = 0; k < len; k++) bytes.push(byteAt(i + k * 2));
    i += len * 2;
  }
  return { bytes };
}

function decodeInts(bytes) {
  const ints = [];
  let i = 0;
  while (i < bytes.length) {
    let value = 0n, shift = 0n, terminated = false;
    while (i < bytes.length) {
      const b = bytes[i++];
      value |= BigInt(b & 0x7f) << shift;
      shift += 7n;
      if (!(b & 0x80)) { terminated = true; break; }
      if (shift > 140n) return { ints, cenotaph: true };
    }
    if (!terminated || value > U128_MAX)
      return { ints, cenotaph: true };
    ints.push(value);
  }
  return { ints, cenotaph: false };
}

const KNOWN_TAGS = new Set([0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14,
  16, 18, 20, 22]);

export function decipherRunestone(outputs) {
  const vout = Array.isArray(outputs) ? outputs : [];
  const hexes = vout.map(scriptHexOf);
  const idx = hexes.findIndex((h) => h.startsWith('6a5d'));
  if (idx === -1) return null;
  const result = { cenotaph: false, etching: null,
    etchingRune: null, mint: null, pointer: null, edicts: [] };
  const payload = payloadBytes(hexes[idx]);
  if (payload.cenotaph) { result.cenotaph = true; return result; }
  const decoded = decodeInts(payload.bytes);
  if (decoded.cenotaph) result.cenotaph = true;
  const ints = decoded.ints;
  const fields = new Map();
  let i = 0;
  while (i < ints.length) {
    const tag = ints[i++];
    if (tag === 0n) {
      const rest = ints.slice(i);
      if (rest.length % 4 !== 0) result.cenotaph = true;
      let prev = { block: 0, tx: 0 };
      for (let j = 0; j + 4 <= rest.length; j += 4) {
        const block = prev.block + Number(rest[j]);
        const tx = Number(rest[j]) === 0
          ? prev.tx + Number(rest[j + 1]) : Number(rest[j + 1]);
        const output = Number(rest[j + 3]);
        if (output > vout.length) result.cenotaph = true;
        result.edicts.push({ id: { block, tx },
          amount: rest[j + 2], output });
        prev = { block, tx };
      }
      i = ints.length;
      break;
    }
    if (i >= ints.length) { result.cenotaph = true; break; }
    const value = ints[i++];
    const t = Number(tag);
    if (!KNOWN_TAGS.has(t) && t % 2 === 0) result.cenotaph = true;
    if (fields.has(t) && t !== 20) result.cenotaph = true;
    if (!fields.has(t)) fields.set(t, []);
    fields.get(t).push(value);
  }
  const one = (t) => fields.has(t) ? fields.get(t)[0] : null;
  const flags = one(2);
  const etchingFlag = flags !== null && (flags & 1n) !== 0n;
  const termsFlag = flags !== null && (flags & 2n) !== 0n;
  if (flags !== null && (flags & ~7n) !== 0n)
    result.cenotaph = true;
  const runeValue = one(4);
  if (runeValue !== null)
    result.etchingRune = { value: runeValue,
      name: runeValueToName(runeValue) };
  const mintValues = fields.get(20) || [];
  if (mintValues.length) {
    if (mintValues.length !== 2) result.cenotaph = true;
    else result.mint = { block: Number(mintValues[0]),
      tx: Number(mintValues[1]) };
  }
  const pointer = one(22);
  if (pointer !== null) {
    result.pointer = Number(pointer);
    if (result.pointer >= vout.length) result.cenotaph = true;
  }
  const etchingFields = [1, 3, 4, 5, 6].some((t) => fields.has(t));
  const termsFields = [8, 10, 12, 14, 16, 18]
    .some((t) => fields.has(t));
  if (etchingFields && !etchingFlag) result.cenotaph = true;
  if (termsFields && !termsFlag) result.cenotaph = true;
  const divisibility = one(1);
  if (divisibility !== null && divisibility > 38n)
    result.cenotaph = true;
  const spacers = one(3);
  if (spacers !== null && spacers > 0x7ffffffn)
    result.cenotaph = true;
  const symbol = one(5);
  if (symbol !== null
      && (symbol < 0x21n || symbol === 0x7fn || symbol > 0x10ffffn))
    result.cenotaph = true;
  if (etchingFlag) {
    result.etching = {
      rune: result.etchingRune,
      divisibility: divisibility === null
        ? 0 : Number(divisibility),
      spacers: spacers === null ? 0 : Number(spacers),
      symbol: symbol === null
        ? null : String.fromCodePoint(Number(symbol)),
      premine: one(6),
      turbo: (flags & 4n) !== 0n,
      terms: termsFlag ? {
        amount: one(10), cap: one(8),
        heightStart: one(12), heightEnd: one(14),
        offsetStart: one(16), offsetEnd: one(18),
      } : null,
    };
  }
  if (result.cenotaph) result.etching = null;
  return result;
}
