// Bridge finality / receipt-replay / reorg containment model
// (BRIDGE-FINALITY-SIMULATION-2026-12-13.md).
//
// LOCAL DETERMINISTIC MODEL ONLY. No live bridge, keys, transfers,
// or mainnet exist here; "mainnet" below is a domain label used to
// prove cross-domain replay rejection, nothing more. Guardians
// monitor/visualize and guard the bridge boundary; they do not
// modify consensus (DECISIONS-2026-12-13). A latched halt stops the
// bridge exit pipeline, never chain finality.
//
// Localization first:
// - SOVEREIGN (Monarch): single-use nullifier/nonce tracking on
//   every burn receipt, domain-separated chain-ID binding, and
//   mandatory confirmation-depth finality before any exit unlocks.
//   Duplicate, cross-domain, or unfinalized receipts are dropped
//   at the local boundary.
// - FORGE (Armorer): UTXO spend-set locks on inputs committed to a
//   pending bridge exit, so a local reorg cannot double-spend
//   burned inputs; finalized burns stay permanently unspendable.

// Domain-separated chain identities (model values). A receipt
// authorized for one domain can never verify in another.
export const BRIDGE_DOMAINS = Object.freeze({
  regtest: Object.freeze({ domain: 'kat-regtest', chainId: 300101 }),
  testnet: Object.freeze({ domain: 'kat-testnet', chainId: 300102 }),
  mainnet: Object.freeze({ domain: 'kat-mainnet', chainId: 3001 }),
});

export const DEFAULT_FINALITY_DEPTH = 6;

// Deterministic stand-in hash (cyrb53 pair -> 106-bit hex). This is
// a simulation model, NOT cryptographic authorization: no keys are
// involved and nothing here may be used to authorize real value.
function modelHash(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0');
}

// Canonical core of a burn receipt. Wrapper/metadata fields are
// deliberately excluded: mutating them cannot mint a fresh
// nullifier, and mutating any core field breaks authorization.
export function canonicalReceiptCore(r) {
  return [
    r.domain, r.chainId, r.nonce, r.burnTxId,
    [...(r.utxos || [])].sort().join(','),
    r.amountKat, r.recipient, r.burnHeight,
  ].join('|');
}

/** Single-use nullifier for a burn receipt (domain-bound). */
export function receiptNullifier(r) {
  return 'nullifier:' + modelHash('kat-bridge-nullifier|' +
    canonicalReceiptCore(r));
}

/** Model authorization digest bound to domain + chain ID. */
export function authorizationDigest(r) {
  return 'auth:' + modelHash('kat-bridge-exit-auth|' +
    canonicalReceiptCore(r));
}

/** Build a correctly authorized receipt for a domain (model only). */
export function makeReceipt(domainName, fields) {
  const d = BRIDGE_DOMAINS[domainName];
  if (!d) throw new Error('unknown bridge domain: ' + domainName);
  const r = { domain: d.domain, chainId: d.chainId, ...fields };
  r.nullifier = receiptNullifier(r);
  r.authorization = authorizationDigest(r);
  return r;
}

/**
 * FORGE spend-set locks. UTXOs committed to a pending bridge exit
 * cannot be spent locally (reorg double-spend containment); once
 * the burn finalizes they are burned and permanently unspendable.
 */
export class ForgeSpendLock {
  constructor() {
    this.locked = new Map(); // utxo -> exitId (pending)
    this.burned = new Set(); // finalized burns, forever unspendable
  }

  lock(utxos, exitId) {
    for (const u of utxos) {
      if (this.burned.has(u)) return { ok: false, reason: 'BURNED', utxo: u };
      if (this.locked.has(u) && this.locked.get(u) !== exitId) {
        return { ok: false, reason: 'ALREADY_LOCKED', utxo: u };
      }
    }
    for (const u of utxos) this.locked.set(u, exitId);
    return { ok: true, locked: [...utxos] };
  }

  /** Local spend attempt (e.g. reorg tip re-spending burned inputs). */
  trySpend(utxos) {
    for (const u of utxos) {
      if (this.burned.has(u)) {
        return { ok: false, reason: 'BURNED_UNSPENDABLE', utxo: u };
      }
      if (this.locked.has(u)) {
        return { ok: false, reason: 'LOCKED_PENDING_EXIT', utxo: u,
          exitId: this.locked.get(u) };
      }
    }
    return { ok: true };
  }

  /** Burn reached finality: inputs are gone for good. */
  finalizeBurn(utxos) {
    for (const u of utxos) { this.locked.delete(u); this.burned.add(u); }
    return { ok: true, burned: [...utxos] };
  }

  isLocked(u) { return this.locked.has(u); }
  isBurned(u) { return this.burned.has(u); }
}

/**
 * SOVEREIGN bridge-exit guard for one domain. Check-and-set on the
 * nullifier is atomic within a submission, so concurrent replays
 * of the same receipt can never both pass.
 */
export class BridgeFinalityGuard {
  constructor(domainName = 'regtest',
    { finalityDepth = DEFAULT_FINALITY_DEPTH } = {}) {
    const d = BRIDGE_DOMAINS[domainName];
    if (!d) throw new Error('unknown bridge domain: ' + domainName);
    this.domainName = domainName;
    this.domain = d.domain;
    this.chainId = d.chainId;
    this.finalityDepth = finalityDepth;
    this.seenNullifiers = new Set();
    this.finalizedBurnKat = 0; // verified finalized burn total
    this.exitedKat = 0;        // released exit total
    this.halted = false;
    this.alert = null;
    this.accepted = 0;
    this.rejected = {};        // reason -> count
  }

  /** Record a burn that has reached confirmation-depth finality. */
  registerFinalizedBurn(amountKat) {
    if (typeof amountKat === 'number' && amountKat > 0) {
      this.finalizedBurnKat += amountKat;
    }
    return this.finalizedBurnKat;
  }

  #reject(reason, extra = {}) {
    this.rejected[reason] = (this.rejected[reason] || 0) + 1;
    return { accepted: false, reason, domain: this.domain,
      consensusTouched: false, ...extra };
  }

  /**
   * Submit a burn-exit receipt at chain height `currentHeight`.
   * Order: halt -> domain binding -> authorization -> nullifier
   * single-use -> finality depth -> solvency (exited <= finalized
   * burns, else latched halt). Only then is the exit released.
   */
  submitReceipt(receipt, { currentHeight } = {}) {
    if (this.halted) {
      return this.#reject('HALTED', { alert: this.alert,
        note: 'bridge exit pipeline halted; operator reset required' });
    }
    if (!receipt || typeof receipt !== 'object') {
      return this.#reject('MALFORMED');
    }
    // Domain-separated chain-ID binding: a regtest/testnet
    // authorization is meaningless against mainnet parameters
    // and vice versa.
    if (receipt.domain !== this.domain ||
        receipt.chainId !== this.chainId) {
      return this.#reject('CROSS_DOMAIN_REPLAY', {
        receiptDomain: receipt.domain ?? null,
        receiptChainId: receipt.chainId ?? null });
    }
    if (receipt.authorization !== authorizationDigest(receipt) ||
        receipt.nullifier !== receiptNullifier(receipt)) {
      return this.#reject('BAD_AUTHORIZATION');
    }
    // Single-use nullifier: identical payloads and mutated-wrapper
    // copies canonicalize to the same nullifier and die here.
    if (this.seenNullifiers.has(receipt.nullifier)) {
      return this.#reject('RECEIPT_REPLAY',
        { nullifier: receipt.nullifier });
    }
    // Mandatory confirmation-depth finality before unlocking.
    const depth = Number.isInteger(currentHeight) &&
      Number.isInteger(receipt.burnHeight)
      ? currentHeight - receipt.burnHeight : -1;
    if (depth < this.finalityDepth) {
      return this.#reject('UNFINALIZED', { depth,
        requiredDepth: this.finalityDepth,
        note: 'exit not released before finality depth' });
    }
    // Solvency invariant: exited value may never exceed verified
    // finalized burns. Forcing a discrepancy latches the halt.
    if (this.exitedKat + receipt.amountKat > this.finalizedBurnKat) {
      this.halted = true;
      this.alert = 'BRIDGE SOLVENCY BREACH: exit of ' +
        receipt.amountKat + ' KAT would exceed verified finalized ' +
        'burns (' + this.finalizedBurnKat + ' KAT); pipeline ' +
        'halted, chain consensus/finality untouched';
      return this.#reject('SOLVENCY_HALT', { alert: this.alert });
    }
    this.seenNullifiers.add(receipt.nullifier);
    this.exitedKat += receipt.amountKat;
    this.accepted++;
    return { accepted: true, reason: 'EXIT_RELEASED',
      nullifier: receipt.nullifier, depth,
      exitedKat: this.exitedKat,
      finalizedBurnKat: this.finalizedBurnKat,
      consensusTouched: false };
  }

  /** Operator-only reset after reviewing a halt. Never automatic. */
  reset() {
    this.halted = false;
    this.alert = null;
    return { halted: false, domain: this.domain };
  }

  snapshot() {
    return { domain: this.domain, chainId: this.chainId,
      finalityDepth: this.finalityDepth, accepted: this.accepted,
      rejected: { ...this.rejected },
      nullifiersSeen: this.seenNullifiers.size,
      finalizedBurnKat: this.finalizedBurnKat,
      exitedKat: this.exitedKat, halted: this.halted,
      alert: this.alert };
  }
}

/**
 * NEXUS sync honesty: any ambiguity between burned-UTXO state and
 * bridge receipts (UNKNOWN finality) breaks sync and locks the
 * Treasury view into static quarantine. Unverified parity is
 * never reported.
 */
export function nexusSyncState({ finalityKnown, parityVerified } = {}) {
  if (!finalityKnown) {
    return { sync: 'BROKEN', treasuryView: 'STASIS_LOCKED',
      parity: 'UNKNOWN',
      reason: 'burned-UTXO finality UNKNOWN; unverified parity ' +
        'is never reported' };
  }
  if (!parityVerified) {
    return { sync: 'BROKEN', treasuryView: 'STASIS_LOCKED',
      parity: 'UNVERIFIED',
      reason: 'state-proof parity not verified' };
  }
  return { sync: 'SYNC', treasuryView: 'ILLUMINATED',
    parity: 'VERIFIED', reason: 'finality known, parity verified' };
}
