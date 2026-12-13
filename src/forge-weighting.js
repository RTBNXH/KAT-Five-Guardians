// Forge (Armorer) UTXO-weight prioritization — mempool admission model.
//
// LOCAL MODEL ONLY (2026-12-13): no real mempool, UTXO set, fee market,
// wallet, or node is touched, and no consensus rule changes. This is
// the deterministic admission/priority policy the adversarial
// mempool-resilience harness exercises.
//
// Policy: during fee spikes the mempool prioritizes native UTXO state
// transitions over speculative dust. Priority is by tier first —
// verified-weight native transitions, then native transitions, then
// dust — and by dust-penalized effective fee rate inside a tier, so
// dust cannot buy its way past legitimate traffic merely by paying a
// spiked raw fee. Micro-UTXO spam instead faces a required fee rate
// that escalates with its dust shape until it is cost-prohibitive.
// Nothing is ever dropped from existence: below-requirement or
// over-capacity transactions are DEFERRED (retained, counted, and
// re-admitted when the floor falls), so admission accounting always
// balances — offered = admitted + deferred, confirmed comes out of
// admitted, data loss is structurally zero.

import { DEFAULT_BATTLE_CONFIG } from './reflex.js';

export const DEFAULT_FORGE_WEIGHTING_CONFIG = {
  // Output value (sats) at/below which an output counts as dust.
  dustThresholdSat: 1000,
  // A tx is dust-shaped when at least this fraction of its outputs
  // are dust, or it fans out past maxNativeOutputs mostly into dust.
  dustRatioThreshold: 0.5,
  maxNativeOutputs: 20,
  // Required-fee escalation for dust: multiplier grows with dust
  // ratio and dust-output count (see requiredFeeRate).
  dustBaseMultiplier: 4,
  dustPerOutputMultiplier: 0.5,
  // Admission floor (sat/B) by mempool depth, anchored on the
  // regtest-calibrated battle thresholds.
  floorSatPerByte: { calm: 1, warn: 5, busy: 10 },
  busyDepth: 750,
  // Fraction of capacity dust may never take: native transitions
  // always have reserved admission slots, even mid-flood.
  nativeReserveRatio: 0.3,
  depthWarn: DEFAULT_BATTLE_CONFIG.depthWarn,
  depthCritical: DEFAULT_BATTLE_CONFIG.depthCritical,
  calibrated: false,
  calibration: 'model-constants-2026-12-13 (not mainnet-calibrated)',
};

// tx: {id, feeRateSatPerByte, outputsSat:[..], weightVerified?,
//      nativeTransition?} — nativeTransition defaults to true for
// ordinary state transitions; speculative dust sets it false or is
// detected by shape.
export function classifyTx(tx, config = DEFAULT_FORGE_WEIGHTING_CONFIG) {
  const cfg = { ...DEFAULT_FORGE_WEIGHTING_CONFIG, ...config };
  const outputs = Array.isArray(tx.outputsSat) ? tx.outputsSat : [];
  const dustOutputs = outputs.filter(
    (v) => typeof v === 'number' && v <= cfg.dustThresholdSat).length;
  const dustRatio = outputs.length ? dustOutputs / outputs.length : 0;
  const dustShaped = dustRatio >= cfg.dustRatioThreshold ||
    (outputs.length > cfg.maxNativeOutputs && dustRatio > 0);
  const native = tx.nativeTransition !== false && !dustShaped;
  const tier = native && tx.weightVerified === true ? 0
    : native ? 1 : 2;
  return {
    tier,
    tierName: ['verified-native', 'native', 'dust'][tier],
    native, dustShaped, dustOutputs, dustRatio,
    outputCount: outputs.length,
    // Dust-penalized effective fee: raw fee discounted by dust shape,
    // so a spiked raw fee on spam ranks below honest native fees.
    effectiveFeeRate: (tx.feeRateSatPerByte || 0) /
      (1 + cfg.dustBaseMultiplier * dustRatio +
        cfg.dustPerOutputMultiplier * dustOutputs),
  };
}

export function admissionFloor(depth,
  config = DEFAULT_FORGE_WEIGHTING_CONFIG) {
  const cfg = { ...DEFAULT_FORGE_WEIGHTING_CONFIG, ...config };
  if (depth >= cfg.depthCritical) return Infinity; // dust closed out
  if (depth >= cfg.busyDepth) return cfg.floorSatPerByte.busy;
  if (depth >= cfg.depthWarn) return cfg.floorSatPerByte.warn;
  return cfg.floorSatPerByte.calm;
}

// Fee rate a tx must pay to be admitted at this depth. Native
// transitions pay the plain floor; dust pays floor x escalating
// multiplier — at flood shapes this is cost-prohibitive by design,
// while verified-weight native traffic is never surcharged.
export function requiredFeeRate(tx, depth,
  config = DEFAULT_FORGE_WEIGHTING_CONFIG) {
  const cfg = { ...DEFAULT_FORGE_WEIGHTING_CONFIG, ...config };
  const c = classifyTx(tx, cfg);
  const floor = admissionFloor(depth, cfg);
  // Verified-weight native transitions keep priority admission at the
  // calm floor at any depth; plain native transitions pay the depth
  // floor but keep a lane even at critical depth.
  if (c.tier === 0) return cfg.floorSatPerByte.calm;
  if (c.native) return floor === Infinity ? cfg.floorSatPerByte.busy
    : floor;
  if (floor === Infinity) return Infinity;
  return floor * (1 + cfg.dustBaseMultiplier * c.dustRatio +
    cfg.dustPerOutputMultiplier * c.dustOutputs);
}

// Bounded mempool with deferral instead of loss. Admission is capped
// per step by capacity; priority order decides who takes the slots,
// everyone else waits in the deferred queue (retained + counted).
export class ForgeMempool {
  constructor({ capacity = 2000, config = {} } = {}) {
    this.capacity = capacity;
    this.config = { ...DEFAULT_FORGE_WEIGHTING_CONFIG, ...config };
    this.pool = [];      // admitted, awaiting confirmation
    this.deferred = [];  // retained, below requirement / over capacity
    this.stats = {
      offered: 0, admitted: 0, deferredTotal: 0, confirmed: 0,
      readmitted: 0, dropped: 0, // dropped is structurally always 0
    };
  }

  get depth() { return this.pool.length; }

  // Native tiers may use full capacity; dust is capped below the
  // native reserve so a flood can never occupy every slot.
  hasSlot(c) {
    const cap = c.native ? this.capacity
      : Math.floor(this.capacity *
          (1 - this.config.nativeReserveRatio));
    return this.pool.length < cap;
  }

  // Offer a batch; returns per-tx verdicts. Sorts by tier, then
  // effective fee descending, so verified native traffic takes
  // capacity before dust regardless of dust's raw spiked fee.
  offer(txs) {
    const scored = txs.map((tx) => ({
      tx, c: classifyTx(tx, this.config),
      required: requiredFeeRate(tx, this.depth, this.config),
    })).sort((a, b) => a.c.tier - b.c.tier ||
      b.c.effectiveFeeRate - a.c.effectiveFeeRate);
    const verdicts = [];
    for (const s of scored) {
      this.stats.offered++;
      const pays = (s.tx.feeRateSatPerByte || 0) >= s.required;
      if (pays && this.hasSlot(s.c)) {
        this.pool.push(s); this.stats.admitted++;
        verdicts.push({ id: s.tx.id, verdict: 'ADMITTED',
          tier: s.c.tierName, requiredFeeRate: s.required });
      } else {
        this.deferred.push(s); this.stats.deferredTotal++;
        verdicts.push({ id: s.tx.id, verdict: 'DEFERRED',
          tier: s.c.tierName, requiredFeeRate: s.required,
          reason: pays ? 'over capacity' : 'below required fee rate' });
      }
    }
    return verdicts;
  }

  // Re-try the deferred queue (floor may have fallen / capacity
  // freed). Deferred txs are never discarded; those still below
  // requirement simply keep waiting.
  retryDeferred() {
    const waiting = this.deferred.splice(0);
    let readmitted = 0;
    const scored = waiting.map((s) => ({
      ...s, required: requiredFeeRate(s.tx, this.depth, this.config),
    })).sort((a, b) => a.c.tier - b.c.tier ||
      b.c.effectiveFeeRate - a.c.effectiveFeeRate);
    for (const s of scored) {
      if ((s.tx.feeRateSatPerByte || 0) >= s.required &&
          this.hasSlot(s.c)) {
        this.pool.push(s); this.stats.admitted++;
        this.stats.readmitted++; readmitted++;
      } else this.deferred.push(s);
    }
    return readmitted;
  }

  // Confirm up to n highest-priority admitted txs (one block).
  confirmBlock(n) {
    this.pool.sort((a, b) => a.c.tier - b.c.tier ||
      b.c.effectiveFeeRate - a.c.effectiveFeeRate);
    const confirmed = this.pool.splice(0, n);
    this.stats.confirmed += confirmed.length;
    return confirmed.map((s) => s.tx);
  }

  // Accounting identity: every offered tx is confirmed, in the pool,
  // or deferred. dataLoss must always be 0.
  accounting() {
    const accounted = this.stats.confirmed + this.pool.length +
      this.deferred.length;
    return {
      offered: this.stats.offered, accounted,
      confirmed: this.stats.confirmed, inPool: this.pool.length,
      deferredWaiting: this.deferred.length,
      dataLoss: this.stats.offered - accounted,
      dropped: this.stats.dropped,
    };
  }
}
