// Wire deserialization boundary (FUZZ-CONCURRENCY-SIMULATION-2026-12-13).
//
// LOCAL MODEL ONLY. These parsers are the fail-closed boundary in
// front of SENTINEL header validation and SOVEREIGN bridge-receipt
// handling. Contract:
// - NEVER throw, whatever bytes arrive. Every failure is a
//   deterministic { ok:false, error } rejection.
// - UNKNOWN = no green: anything not provably well-formed is
//   rejected whole; there is no partial parse, no coercion, no
//   default-filling of missing fields, and no state is touched
//   here at all (pure functions), so a malformed frame cannot
//   cause a partial state write downstream.
// - Hard ceilings on frame size, string length, array length, and
//   numeric range are checked BEFORE interpretation, so oversized
//   or integer-overflowing payloads die at the boundary.
//
// Wire format (model): one UTF-8 JSON object per frame. Semantic
// judgement stays where it belongs: SENTINEL validateHeader for
// headers, BridgeFinalityGuard for receipts. Parsing only proves
// shape; it never proves validity.

export const WIRE_LIMITS = Object.freeze({
  headerMaxBytes: 8192,
  receiptMaxBytes: 16384,
  maxString: 256,
  maxTransitions: 32,
  maxUtxos: 64,
  maxHeight: 2 ** 31 - 1,
  maxChainId: 2 ** 31 - 1,
  maxKat: 21_000_000, // recorded supply cap; above it is malformed
});

const HEX64 = /^[0-9a-f]{64}$/;
const utf8Strict = new TextDecoder('utf-8', { fatal: true });
const utf8 = new TextEncoder();

function reject(error) { return { ok: false, error }; }

// Shared frame gate: type, zero-length, size ceiling, strict UTF-8,
// JSON object shape. Returns {value} or {error}.
function decodeFrame(bytes, maxBytes) {
  if (!(bytes instanceof Uint8Array)) return { error: 'NOT_BYTES' };
  if (bytes.length === 0) return { error: 'ZERO_LENGTH' };
  if (bytes.length > maxBytes) return { error: 'OVERSIZED' };
  let text;
  try { text = utf8Strict.decode(bytes); }
  catch { return { error: 'NON_UTF8' }; }
  let value;
  try { value = JSON.parse(text); }
  catch { return { error: 'MALFORMED_JSON' }; }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'NOT_OBJECT' };
  }
  return { value };
}

function isBoundedInt(v, min, max) {
  return Number.isSafeInteger(v) && v >= min && v <= max;
}
function isBoundedKat(v) {
  return typeof v === 'number' && Number.isFinite(v) &&
    v >= 0 && v <= WIRE_LIMITS.maxKat;
}
function isBoundedString(v) {
  return typeof v === 'string' && v.length > 0 &&
    v.length <= WIRE_LIMITS.maxString;
}

/**
 * Parse a SENTINEL header frame. Shape only; genesis-rule judgement
 * remains validateHeader's job. Unknown extra fields are dropped,
 * never carried into state.
 */
export function parseHeaderWire(bytes) {
  const { value: h, error } = decodeFrame(bytes,
    WIRE_LIMITS.headerMaxBytes);
  if (error) return reject(error);
  if (!isBoundedInt(h.height, 0, WIRE_LIMITS.maxHeight)) {
    return reject('HEIGHT_MALFORMED');
  }
  for (const f of ['hash', 'prevHash', 'genesisHash']) {
    if (typeof h[f] !== 'string' || !HEX64.test(h[f])) {
      return reject('HASH_MALFORMED:' + f);
    }
  }
  if (!isBoundedKat(h.rewardKat)) return reject('REWARD_MALFORMED');
  if (h.mintKat !== undefined && !isBoundedKat(h.mintKat)) {
    return reject('MINT_MALFORMED');
  }
  if (h.claimedSupplyKat !== undefined &&
      !isBoundedKat(h.claimedSupplyKat)) {
    return reject('SUPPLY_MALFORMED');
  }
  if (h.transitions !== undefined) {
    if (!Array.isArray(h.transitions) ||
        h.transitions.length > WIRE_LIMITS.maxTransitions ||
        !h.transitions.every(isBoundedString)) {
      return reject('TRANSITIONS_MALFORMED');
    }
  }
  return { ok: true, header: {
    height: h.height, hash: h.hash, prevHash: h.prevHash,
    genesisHash: h.genesisHash, rewardKat: h.rewardKat,
    ...(h.mintKat !== undefined ? { mintKat: h.mintKat } : {}),
    ...(h.claimedSupplyKat !== undefined
      ? { claimedSupplyKat: h.claimedSupplyKat } : {}),
    ...(h.transitions !== undefined
      ? { transitions: [...h.transitions] } : {}),
  } };
}

/**
 * Parse a SOVEREIGN bridge burn-receipt frame. Shape only; domain
 * binding, nullifier single-use, finality, and solvency remain
 * BridgeFinalityGuard's job. A half-parsed receipt is impossible:
 * either every core field is provably well-formed or the frame is
 * rejected whole and the guard never sees it.
 */
export function parseReceiptWire(bytes) {
  const { value: r, error } = decodeFrame(bytes,
    WIRE_LIMITS.receiptMaxBytes);
  if (error) return reject(error);
  if (!isBoundedString(r.domain)) return reject('DOMAIN_MALFORMED');
  if (!isBoundedInt(r.chainId, 1, WIRE_LIMITS.maxChainId)) {
    return reject('CHAIN_ID_MALFORMED');
  }
  for (const f of ['nonce', 'burnTxId', 'recipient',
      'nullifier', 'authorization']) {
    if (!isBoundedString(r[f])) return reject('FIELD_MALFORMED:' + f);
  }
  if (!Array.isArray(r.utxos) || r.utxos.length === 0 ||
      r.utxos.length > WIRE_LIMITS.maxUtxos ||
      !r.utxos.every(isBoundedString)) {
    return reject('UTXOS_MALFORMED');
  }
  if (!isBoundedKat(r.amountKat) || r.amountKat === 0) {
    return reject('AMOUNT_MALFORMED');
  }
  if (!isBoundedInt(r.burnHeight, 0, WIRE_LIMITS.maxHeight)) {
    return reject('BURN_HEIGHT_MALFORMED');
  }
  return { ok: true, receipt: {
    domain: r.domain, chainId: r.chainId, nonce: r.nonce,
    burnTxId: r.burnTxId, utxos: [...r.utxos],
    amountKat: r.amountKat, recipient: r.recipient,
    burnHeight: r.burnHeight, nullifier: r.nullifier,
    authorization: r.authorization,
  } };
}

/** Encode a model object as a wire frame (harness/test helper). */
export function encodeWire(obj) {
  return utf8.encode(JSON.stringify(obj));
}

/**
 * Bounded ring buffer: fixed capacity, oldest entry evicted on
 * overflow. Provenance/logging state can never grow without bound
 * under malformed-payload bursts.
 */
export class BoundedRingBuffer {
  constructor(capacity = 256) {
    this.capacity = capacity;
    this.items = [];
    this.evicted = 0;
  }
  push(item) {
    this.items.push(item);
    if (this.items.length > this.capacity) {
      this.items.shift();
      this.evicted++;
    }
    return this.items.length;
  }
  get size() { return this.items.length; }
}

/**
 * Bounded peer table with clean eviction (PULSE/FORGE resource
 * ceiling): at most `capacity` peers are tracked; admitting a new
 * peer beyond capacity evicts the oldest quarantined peer first
 * (after its provenance is logged to the bounded ring), then the
 * oldest peer overall. Handles are counted open/closed so churn
 * leaks are measurable: every admitted peer opens one handle,
 * every eviction/disconnect closes exactly one.
 */
export class BoundedPeerTable {
  constructor(capacity = 128, provenanceCapacity = 256) {
    this.capacity = capacity;
    this.peers = new Map(); // peerId -> {status, seq}
    this.seq = 0;
    this.provenance = new BoundedRingBuffer(provenanceCapacity);
    this.handlesOpened = 0;
    this.handlesClosed = 0;
    this.evictions = 0;
  }
  admit(peerId, status = 'CONNECTED') {
    const existing = this.peers.get(peerId);
    if (existing) { existing.status = status; return existing; }
    if (this.peers.size >= this.capacity) this.#evictOne();
    const peer = { peerId, status, seq: this.seq++ };
    this.peers.set(peerId, peer);
    this.handlesOpened++;
    return peer;
  }
  setStatus(peerId, status) {
    const p = this.peers.get(peerId);
    if (p) p.status = status;
    return !!p;
  }
  disconnect(peerId) {
    if (this.peers.delete(peerId)) this.handlesClosed++;
  }
  #evictOne() {
    let victim = null;
    for (const p of this.peers.values()) {
      if (p.status === 'QUARANTINED' &&
          (!victim || p.seq < victim.seq)) victim = p;
    }
    if (!victim) {
      for (const p of this.peers.values()) {
        if (!victim || p.seq < victim.seq) victim = p;
      }
    }
    if (!victim) return;
    this.provenance.push({ peerId: victim.peerId,
      status: victim.status, evictedSeq: victim.seq });
    this.peers.delete(victim.peerId);
    this.handlesClosed++;
    this.evictions++;
  }
  snapshot() {
    return {
      trackedPeers: this.peers.size,
      capacity: this.capacity,
      quarantined: [...this.peers.values()]
        .filter(p => p.status === 'QUARANTINED').length,
      provenanceLogged: this.provenance.size,
      provenanceEvicted: this.provenance.evicted,
      handlesOpened: this.handlesOpened,
      handlesClosed: this.handlesClosed,
      handlesOpen: this.handlesOpened - this.handlesClosed,
      evictions: this.evictions,
    };
  }
}
