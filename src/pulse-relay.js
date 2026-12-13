// Pulse (Herald) dynamic relay thresholds — network-boundary model.
//
// LOCAL MODEL ONLY (2026-12-13): no socket is opened, no peer is really
// connected or dropped, and no consensus/relay rule of any live node is
// changed. This is the deterministic policy engine the adversarial
// mempool-resilience harness exercises; wiring it into a real node's
// relay layer is a separate, operator-authorized step.
//
// Policy: incoming traffic is classified by UTXO density (outputs and
// dust fraction per transaction) and broadcast frequency (tx/min,
// bytes/min). A peer exceeding adaptive throughput limits WITHOUT
// matching cryptographic proofs is dropped immediately. A peer over
// the limit WITH proofs is throttled, never dropped — a legitimate
// burst that can prove itself must not be treated as an attack.
// "Proof" here is an abstract verified-count supplied by the caller
// (e.g. valid signature/proof-of-ownership checks done upstream);
// this module performs no cryptographic verification itself and
// never fabricates a proof ratio from absent data.

export const DEFAULT_PULSE_RELAY_CONFIG = {
  // Normal-throughput ceilings per peer, per minute.
  maxTxPerMin: 240,
  maxBytesPerMin: 2_000_000,
  // UTXO-density abuse shape: many outputs, most of them dust.
  maxAvgOutputsPerTx: 50,
  maxDustRatio: 0.8,
  // Fraction of a peer's txs that must carry verified proofs once it
  // is over a throughput ceiling; below this, over-limit = drop.
  minProofRatio: 0.5,
  // Adaptive tightening: under network stress (0..1, from SENTINEL
  // anomaly depth vs calibrated thresholds) ceilings shrink by up to
  // this fraction, so flood headroom closes as the mempool fills.
  maxStressTightening: 0.6,
  calibrated: false,
  calibration: 'model-constants-2026-12-13 (not mainnet-calibrated)',
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));

// sample: {txCount, bytes, totalOutputs, dustOutputs, proofVerified}
// over windowMinutes. Absent fields stay absent: density/proof ratios
// are null when unreported, never invented.
export function classifyPeerTraffic(sample, windowMinutes = 1,
  config = DEFAULT_PULSE_RELAY_CONFIG, stress = 0) {
  const cfg = { ...DEFAULT_PULSE_RELAY_CONFIG, ...config };
  const win = windowMinutes > 0 ? windowMinutes : 1;
  const txPerMin = (sample.txCount || 0) / win;
  const bytesPerMin = (sample.bytes || 0) / win;
  const avgOutputsPerTx = sample.txCount > 0 &&
    typeof sample.totalOutputs === 'number'
    ? sample.totalOutputs / sample.txCount : null;
  const dustRatio = typeof sample.totalOutputs === 'number' &&
    sample.totalOutputs > 0 && typeof sample.dustOutputs === 'number'
    ? sample.dustOutputs / sample.totalOutputs : null;
  const proofRatio = sample.txCount > 0 &&
    typeof sample.proofVerified === 'number'
    ? sample.proofVerified / sample.txCount : null;

  const tighten = 1 - cfg.maxStressTightening * clamp01(stress);
  const limits = {
    txPerMin: cfg.maxTxPerMin * tighten,
    bytesPerMin: cfg.maxBytesPerMin * tighten,
  };
  const overThroughput = txPerMin > limits.txPerMin ||
    bytesPerMin > limits.bytesPerMin;
  const densityAbuse = avgOutputsPerTx !== null &&
    avgOutputsPerTx > cfg.maxAvgOutputsPerTx &&
    dustRatio !== null && dustRatio > cfg.maxDustRatio;
  // Proofs only excuse throughput when they are actually reported and
  // cover the required fraction. Unreported proofs = no proofs.
  const hasProofs = proofRatio !== null &&
    proofRatio >= cfg.minProofRatio;

  let action = 'ALLOW', reason = 'within adaptive relay thresholds';
  if ((overThroughput || densityAbuse) && !hasProofs) {
    action = 'DROP';
    reason = (densityAbuse && !overThroughput
      ? 'UTXO-density abuse shape' : 'throughput exceeded') +
      ' without matching cryptographic proofs' +
      (proofRatio === null ? ' (proofs unreported)'
        : ' (proof ratio ' + proofRatio.toFixed(2) + ' < ' +
          cfg.minProofRatio + ')');
  } else if (overThroughput || densityAbuse) {
    action = 'THROTTLE';
    reason = 'over adaptive threshold but proof ratio ' +
      proofRatio.toFixed(2) + ' >= ' + cfg.minProofRatio +
      '; throttled, not dropped';
  }
  return {
    action, reason, txPerMin, bytesPerMin, avgOutputsPerTx,
    dustRatio, proofRatio, overThroughput, densityAbuse, hasProofs,
    limits, stress: clamp01(stress),
    networkTouched: false, consensusTouched: false,
  };
}

// Stateful boundary: dropped peers stay dropped (their later traffic
// is shed at the boundary and counted, never relayed), throttled
// peers are admitted at the adaptive ceiling fraction.
export class PulseRelay {
  constructor(config = {}) {
    this.config = { ...DEFAULT_PULSE_RELAY_CONFIG, ...config };
    this.dropped = new Map(); // peerId -> {atStep, reason}
    this.stats = {
      observed: 0, allowed: 0, throttled: 0, droppedPeers: 0,
      shedTx: 0, relayedTx: 0,
    };
  }

  // Returns {action, relayFraction, classification}. relayFraction is
  // the share of this sample's txs admitted past the boundary.
  observe(peerId, sample, { windowMinutes = 1, stress = 0,
    step = null } = {}) {
    this.stats.observed++;
    if (this.dropped.has(peerId)) {
      this.stats.shedTx += sample.txCount || 0;
      return { action: 'DROP', relayFraction: 0, alreadyDropped: true,
        classification: null };
    }
    const c = classifyPeerTraffic(sample, windowMinutes,
      this.config, stress);
    if (c.action === 'DROP') {
      this.dropped.set(peerId, { atStep: step, reason: c.reason });
      this.stats.droppedPeers++;
      this.stats.shedTx += sample.txCount || 0;
      return { action: 'DROP', relayFraction: 0, classification: c };
    }
    if (c.action === 'THROTTLE') {
      this.stats.throttled++;
      const relayFraction = Math.min(1,
        c.limits.txPerMin / Math.max(1, c.txPerMin));
      this.stats.relayedTx += (sample.txCount || 0) * relayFraction;
      this.stats.shedTx += (sample.txCount || 0) * (1 - relayFraction);
      return { action: 'THROTTLE', relayFraction, classification: c };
    }
    this.stats.allowed++;
    this.stats.relayedTx += sample.txCount || 0;
    return { action: 'ALLOW', relayFraction: 1, classification: c };
  }

  // Operator-only reset, mirroring the bridge pipeline rule: a dropped
  // peer never re-admits itself by behaving for one window.
  resetPeer(peerId) { return this.dropped.delete(peerId); }
}
