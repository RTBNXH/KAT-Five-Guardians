/* KAT Evaluation — production-cost model (2026-12-26, DeWayn).
 *
 * This is NOT a market price. KAT is not listed on any exchange
 * and there is no market data. The model estimates what it costs
 * to PRODUCE one KAT at the network's current hashrate, using
 * stated reference assumptions. On testnet the hashrate is tiny,
 * so the floor honestly reads near $0.00 — that is correct and
 * is never fudged.
 *
 * Formula (per block):
 *   hashesPerBlock = networkHashrate (H/s) * avgBlockSeconds
 *   energyKwh      = hashesPerBlock / EFFICIENCY_H_PER_JOULE
 *                    / 3.6e6 (J per kWh)
 *   costPerBlock   = energyKwh * ELECTRICITY_USD_PER_KWH
 *   usdPerKat      = costPerBlock / BLOCK_REWARD_KAT (12.375)
 * Reference assumptions: RandomX reference rig efficiency
 * 60 hashes per joule (60 H/s per watt), electricity $0.10/kWh.
 * No live hashrate/difficulty -> null (UI must show
 * "EVALUATION UNAVAILABLE — live chain data required").
 */

export const KAT_EVAL_EFFICIENCY_H_PER_JOULE = 60;
export const KAT_EVAL_ELECTRICITY_USD_PER_KWH = 0.10;
export const KAT_EVAL_BLOCK_REWARD_KAT = 12.375;
export const KAT_EVAL_LABEL = 'KAT Evaluation (production-cost model)';
export const KAT_EVAL_SUBLABEL =
  'Production-cost floor — NOT A MARKET PRICE. KAT is not listed on any exchange. Testnet coins have no value.';
export const KAT_EVAL_UNAVAILABLE =
  'EVALUATION UNAVAILABLE — live chain data required';
export const KAT_EVAL_REFERENCE_RANGE =
  'Mainnet reference evaluation: $0.05 floor / $0.10-$0.25 utility-adjusted scenario range. Scenarios, not a price, not a promise.';

/* usdPerKat for the given live inputs, or null when any input
 * is missing/invalid (never a made-up number). opts may override
 * the reference assumptions (used by the scenario table). */
export function katProductionCostUsdPerKat(hashrate, avgBlockSeconds,
    opts = {}) {
  const eff = opts.efficiencyHPerJoule ?? KAT_EVAL_EFFICIENCY_H_PER_JOULE;
  const price = opts.electricityUsdPerKwh
    ?? KAT_EVAL_ELECTRICITY_USD_PER_KWH;
  const reward = opts.blockRewardKat ?? KAT_EVAL_BLOCK_REWARD_KAT;
  if (typeof hashrate !== 'number' || !Number.isFinite(hashrate)
      || hashrate <= 0) return null;
  if (typeof avgBlockSeconds !== 'number'
      || !Number.isFinite(avgBlockSeconds) || avgBlockSeconds <= 0) {
    return null;
  }
  if (!(eff > 0) || !(price >= 0) || !(reward > 0)) return null;
  const hashesPerBlock = hashrate * avgBlockSeconds;
  const energyKwh = hashesPerBlock / eff / 3.6e6;
  const costPerBlock = energyKwh * price;
  return costPerBlock / reward;
}

/* Hashrate from difficulty when the gateway does not expose a
 * hashrate directly: hashps = difficulty * 2^32 / blockSeconds
 * (standard Bitcoin-family relation). Null when unusable. */
export function katHashrateFromDifficulty(difficulty, avgBlockSeconds) {
  if (typeof difficulty !== 'number' || !Number.isFinite(difficulty)
      || difficulty <= 0) return null;
  if (typeof avgBlockSeconds !== 'number'
      || !Number.isFinite(avgBlockSeconds) || avgBlockSeconds <= 0) {
    return null;
  }
  return difficulty * 4294967296 / avgBlockSeconds;
}

/* Scenario table (Layer 1 explainer): what the floor would be
 * at reference hashrates, using the live avg block time. */
export function katEvalScenarios(avgBlockSeconds) {
  return [1e6, 1e7, 1e8, 1e9].map((h) => ({
    hashrate: h,
    usdPerKat: katProductionCostUsdPerKat(h, avgBlockSeconds),
  }));
}

export function formatKatEvalUsd(v) {
  if (v === null || v === undefined || !Number.isFinite(v)) return null;
  return '$' + v.toFixed(4);
}
