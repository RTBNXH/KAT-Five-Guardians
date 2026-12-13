// Sovereign (Monarch) bridge layer — SOVEREIGN-BRIDGE-SPEC-2026-12-13.md
// Zero-trust, read-only observation of external bridges. Bridges are
// untrusted observers: nothing they send is acknowledged until Sovereign
// independently verifies the external state proof. Execution payloads are
// stripped; only verified state changes reach the Nexus mirror.
// Consensus isolation (locked rule): zero external write-access. A bridge
// attempt to alter block creation/consensus halts the BRIDGE PIPELINE and
// raises an alert — it never touches chain finality or consensus.
// No bridge deployment, no keys, no transfers in this module.

export const BRIDGE_STATES = Object.freeze([
  'UNKNOWN', 'UNVERIFIED', 'PARITY', 'SYNC', 'CONGESTED', 'HALTED',
]);

// Fields a bridge may report for visual telemetry. Everything else is an
// execution payload (or noise) and is stripped before it goes further.
export const BRIDGE_TELEMETRY_FIELDS = Object.freeze([
  'chain', 'height', 'blockHash', 'liquidity', 'latencyMs',
  'congestion', 'observedAt',
]);

// Any of these in a bridge message is an attempt to write/execute/alter
// consensus — an isolation breach, not telemetry.
const CONSENSUS_ATTEMPT_KEYS = new Set([
  'alterConsensus', 'consensus', 'difficulty', 'finality', 'freeze',
  'blockTemplate', 'createBlock', 'mine', 'mint', 'etch', 'inscribe',
  'write', 'execute', 'transaction', 'tx', 'rawTx', 'script', 'calldata',
  'signature', 'sign', 'privateKey', 'seedPhrase', 'transfer', 'send',
  'relay', 'broadcastTx', 'submitBlock', 'setDifficulty', 'haltChain',
]);
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const HASH64 = /^[0-9a-f]{64}$/i;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0
  ? v : null);

/** Detect a bridge attempt to alter block creation / consensus / write.
 * Recursive bounded scan (RC hardening): nesting an attempt inside
 * wrappers/arrays, or naming it as a method/type/action value, must
 * trip the same latched halt as a top-level field — allowlist stripping
 * already neutralized the payload, but the halt must not be evadable. */
export function detectConsensusAttempt(msg) {
  if (!msg || typeof msg !== 'object') return null;
  let nodes = 0;
  const scan = (v, depth) => {
    if (depth > 6 || ++nodes > 256) return 'oversized bridge message';
    if (Array.isArray(v)) {
      for (const x of v) { const r = scan(x, depth + 1); if (r) return r; }
      return null;
    }
    if (!v || typeof v !== 'object') return null;
    for (const k of Object.keys(v)) {
      const val = v[k];
      if (CONSENSUS_ATTEMPT_KEYS.has(k) && val !== undefined &&
          val !== null && val !== false) {
        return 'execution/consensus field: ' + k;
      }
      if ((k === 'method' || k === 'type' || k === 'action') &&
          typeof val === 'string' &&
          (WRITE_METHODS.has(val.toUpperCase()) ||
           CONSENSUS_ATTEMPT_KEYS.has(val))) {
        return 'write method ' + val;
      }
      if (k === 'intent' && typeof val === 'string' &&
          /consensus|finality|difficulty|block|mint|write|execute|transfer/i
            .test(val)) {
        return 'intent: ' + val;
      }
      const r = scan(val, depth + 1); if (r) return r;
    }
    return null;
  };
  return scan(msg, 0);
}

/**
 * Strip execution payloads: keep only allowlisted telemetry fields with
 * sane types. Returns {clean, stripped:[keys]} — stripped values never
 * propagate to the mirror, the indexer, or the ledger.
 */
export function stripExecutionPayload(msg) {
  const clean = {};
  const stripped = [];
  if (!msg || typeof msg !== 'object') return { clean, stripped };
  for (const k of Object.keys(msg)) {
    if (!BRIDGE_TELEMETRY_FIELDS.includes(k)) { stripped.push(k); continue; }
    const v = msg[k];
    if (k === 'chain' || k === 'blockHash') {
      if (typeof v === 'string' && v.length <= 128) clean[k] = v;
      else stripped.push(k);
    } else if (num(v) !== null) clean[k] = v;
    else stripped.push(k);
  }
  return { clean, stripped };
}

/**
 * Independently verify an external state proof before any bridge
 * telemetry is acknowledged. `trusted` is the operator-configured anchor
 * registry: { [chain]: { genesisHash?, anchorHeight?, anchorHash? } }.
 * Without a trusted anchor the proof is UNVERIFIED — never parity.
 * Ladder: UNAVAILABLE < SOURCE_IDENTIFIED < RESPONSE_VALIDATED <
 * NETWORK_VERIFIED / CONFLICTING (same ladder as src/adapter.js).
 */
export function verifyExternalProof(proof, trusted = {}) {
  const fail = (verificationStatus, error) => ({
    ok: false, acknowledged: false, parity: false,
    verificationStatus, state: 'UNVERIFIED', error,
  });
  if (!proof || typeof proof !== 'object') {
    return fail('UNAVAILABLE', 'no state proof supplied');
  }
  const { chain, height, blockHash } = proof;
  if (typeof chain !== 'string' || !chain || chain.length > 64) {
    return fail('SOURCE_IDENTIFIED', 'chain identity missing/invalid');
  }
  if (!Number.isInteger(height) || height < 0) {
    return fail('RESPONSE_VALIDATED', 'height missing/invalid');
  }
  if (typeof blockHash !== 'string' || !HASH64.test(blockHash)) {
    return fail('RESPONSE_VALIDATED', 'blockHash not a 64-hex anchor');
  }
  const anchor = trusted[chain];
  if (!anchor || (!anchor.genesisHash && !anchor.anchorHash)) {
    return fail('RESPONSE_VALIDATED',
      'no trusted anchor configured for chain "' + chain +
      '"; bridge is an untrusted observer, telemetry not acknowledged');
  }
  if (anchor.genesisHash && proof.genesisHash !== undefined &&
      String(proof.genesisHash).toLowerCase() !==
        String(anchor.genesisHash).toLowerCase()) {
    return { ok: false, acknowledged: false, parity: false,
      verificationStatus: 'CONFLICTING', state: 'UNVERIFIED',
      error: 'genesis hash mismatch for chain "' + chain + '"' };
  }
  if (anchor.anchorHash && height === anchor.anchorHeight &&
      blockHash.toLowerCase() !== String(anchor.anchorHash).toLowerCase()) {
    return { ok: false, acknowledged: false, parity: false,
      verificationStatus: 'CONFLICTING', state: 'UNVERIFIED',
      error: 'anchor height/hash mismatch for chain "' + chain + '"' };
  }
  if (anchor.anchorHash && height < anchor.anchorHeight) {
    return fail('RESPONSE_VALIDATED',
      'proof height below trusted anchor; cannot verify forward state');
  }
  return { ok: true, acknowledged: true, parity: true,
    verificationStatus: 'NETWORK_VERIFIED', state: 'PARITY',
    chain, height, blockHash: blockHash.toLowerCase() };
}

/**
 * Read-only bridge telemetry pipeline. Ingest bridge messages; only
 * verified, payload-stripped state changes are exposed for the Nexus
 * mirror. A consensus/write attempt halts the pipeline (not the chain)
 * and latches an alert until an operator reset.
 */
export class SovereignBridgePipeline {
  constructor({ trusted = {}, congestionWarn = 0.8, now = () => Date.now() } = {}) {
    this.trusted = trusted;
    this.congestionWarn = congestionWarn;
    this.now = now;
    this.halted = false;
    this.alert = null;
    this.lastVerified = null; // sanitized telemetry only
    this.lastVerification = null;
    this.strippedCount = 0;
  }

  ingest(msg) {
    if (this.halted) {
      return { accepted: false, state: 'HALTED', alert: this.alert,
        reason: 'bridge pipeline halted; operator reset required',
        consensusTouched: false, visualOnly: true };
    }
    const attempt = detectConsensusAttempt(msg);
    if (attempt) {
      this.halted = true;
      this.alert = 'BRIDGE ISOLATION BREACH: ' + attempt +
        ' — pipeline halted, chain consensus/finality untouched';
      this.lastVerified = null;
      return { accepted: false, state: 'HALTED', alert: this.alert,
        reason: attempt, consensusTouched: false, visualOnly: true };
    }
    const { clean, stripped } = stripExecutionPayload(msg);
    this.strippedCount += stripped.length;
    const v = verifyExternalProof(
      { chain: clean.chain, height: clean.height,
        blockHash: clean.blockHash,
        genesisHash: msg && msg.genesisHash }, this.trusted);
    this.lastVerification = v;
    if (!v.acknowledged) {
      // Unverified telemetry is never acknowledged, never parity, and its
      // metrics are never shown as bridge health.
      return { accepted: false, state: 'UNVERIFIED',
        verificationStatus: v.verificationStatus, reason: v.error,
        metrics: null, stripped, consensusTouched: false, visualOnly: true };
    }
    this.lastVerified = { ...clean, blockHash: v.blockHash,
      receivedAt: this.now() };
    return { accepted: true, state: this.visualState().state,
      verificationStatus: v.verificationStatus,
      metrics: this.metrics(), stripped,
      consensusTouched: false, visualOnly: true };
  }

  metrics() {
    if (!this.lastVerified) return null;
    const m = this.lastVerified;
    return {
      chain: m.chain, height: m.height,
      liquidity: num(m.liquidity), latencyMs: num(m.latencyMs),
      congestion: num(m.congestion),
    };
  }

  /** Visual state for the portal canvas. Gold = parity, cyan = sync. */
  visualState({ coopSync = false } = {}) {
    if (this.halted) {
      return { state: 'HALTED', hue: 352, alert: this.alert,
        metrics: null, consensusTouched: false, visualOnly: true };
    }
    if (!this.lastVerified) {
      return { state: this.lastVerification ? 'UNVERIFIED' : 'UNKNOWN',
        hue: 174, metrics: null,
        reason: this.lastVerification
          ? this.lastVerification.error
          : 'no live bridge; bridge health UNKNOWN, never fabricated',
        consensusTouched: false, visualOnly: true };
    }
    const m = this.metrics();
    if (m.congestion !== null && m.congestion >= this.congestionWarn) {
      return { state: 'CONGESTED', hue: 38, metrics: m,
        consensusTouched: false, visualOnly: true };
    }
    return coopSync
      ? { state: 'SYNC', hue: 187, metrics: m,
          consensusTouched: false, visualOnly: true }
      : { state: 'PARITY', hue: 45, metrics: m,
          consensusTouched: false, visualOnly: true };
  }

  /** Operator-only reset after reviewing a halt. Never automatic. */
  reset() {
    this.halted = false;
    this.alert = null;
    this.lastVerified = null;
    this.lastVerification = null;
    return this.visualState();
  }
}
