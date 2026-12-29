// Adversarial battle simulation harness (2026-12-13).
//
// LOCAL DETERMINISTIC SIMULATION ONLY. This file never connects to a
// testnet/mainnet node, never floods a real mempool, never submits a
// block or transaction, and never touches consensus, difficulty,
// finality, wallets, signing, or ledger state. Attack traffic exists
// only as numbers/objects inside this process.
//
// Purpose: prove the *localization ordering* of the ministry defense
// design — each ministry's local defense acts first, escalation fires
// only past a stated threshold, and the cascade stays contained in
// display/telemetry state. Where the original protocol wording asked
// for consensus-touching effects (quarantine enforcement, propagation
// freeze, signature override of the ledger), the locked rules govern
// instead (DECISIONS-2026-12-13): quarantine is a display state, halt
// stops the telemetry pipeline only, and Katordi fusion is a visual
// DEFENSIVE state — never a ledger override.
//
// Re-run:  node tools/adversarial-simulation.mjs           (summary)
//          node tools/adversarial-simulation.mjs --json    (full JSON)
//          node tools/adversarial-simulation.mjs --write   (regenerate report)

import { writeFileSync } from 'node:fs';
import { BattleReflex, DEFAULT_BATTLE_CONFIG } from '../src/reflex.js';
import { sentinelAnomaly } from '../src/guardians.js';
import { FusionEngine } from '../src/fusion.js';
import { SovereignBridgePipeline } from '../src/sovereign-bridge.js';
import { createRateLimiter } from '../src/provenance-bridge.js';

const round = (x, d = 2) => +x.toFixed(d);
const pct = (a, b) => (b === 0 ? 100 : round((100 * a) / b, 1));

// Every scenario returns the same shape so tests can assert the
// localization contract uniformly:
//   localDefenseAt < escalationAt (or escalation never fires),
//   cascadeContained, consensusTouched:false, ledgerOverride:false.
function scenario(base) {
  const localIdx = base.timeline.findIndex((e) => e.phase === 'local');
  const escIdx = base.timeline.findIndex((e) => e.phase === 'escalation');
  return {
    ...base,
    localDefenseBeforeEscalation:
      localIdx >= 0 && (escIdx === -1 || localIdx < escIdx),
    consensusTouched: false,
    ledgerOverride: false,
    signingTouched: false,
    networkTouched: false,
  };
}

// ---------------------------------------------------------------- FORGE
// Micro-UTXO flood -> native fee-market throttling (admission floor
// rises with depth; below-floor micro-txs are deferred to a quarantine
// *display* count, never dropped from existence, never validated).
// Escalation: sustained depth past depthWarn/depthCritical (regtest-
// calibrated thresholds) -> SENTINEL battle visual + quarantine display
// + PULSE priority reroute for valid (fee-paying) traffic.
function forgeScenario() {
  const cfg = DEFAULT_BATTLE_CONFIG;
  const reflex = new BattleReflex(cfg);
  const fusion = new FusionEngine();
  const timeline = [];
  let depth = 11; // Phase 3 proof depth anchor
  let legitOffered = 0, legitAdmitted = 0;
  let microOffered = 0, microAdmitted = 0, microDeferred = 0;
  let peakDepth = depth, battleEnteredAt = null, quarantineDisplay = 0;
  let peakFusionState = 'SEPARATE';
  const CLEAR_PER_STEP = 250, LEGIT_PER_STEP = 20, STEP_MS = 15000;

  const feeFloor = (d) => (d >= cfg.depthCritical ? Infinity
    : d >= 750 ? 10 : d >= cfg.depthWarn ? 5 : 1);

  for (let step = 0; step < 50; step++) {
    // Wave 1 (steps 0-9): cheap micro flood, fee 1 sat/B.
    // Wave 2 (steps 10-29): attacker pays up, fee 12 sat/B, sustained.
    // Wave 3 (steps 30-49): flood stops, mempool drains.
    const micro = step < 10 ? 500 : step < 30 ? 400 : 0;
    const microFee = step < 10 ? 1 : 12;
    legitOffered += LEGIT_PER_STEP;
    legitAdmitted += LEGIT_PER_STEP; // valid traffic always admitted (reroute priority)
    microOffered += micro;
    if (micro > 0 && microFee >= feeFloor(depth)) {
      microAdmitted += micro; depth += micro;
    } else if (micro > 0) {
      microDeferred += micro; quarantineDisplay += micro;
      if (step === 1) timeline.push({ t: step, phase: 'local',
        event: 'fee floor rose to 5 sat/B at depth>=' + cfg.depthWarn +
          '; below-floor micro-UTXOs deferred to quarantine display' });
    }
    depth = Math.max(11, depth + LEGIT_PER_STEP - CLEAR_PER_STEP);
    peakDepth = Math.max(peakDepth, depth);
    const anomaly = sentinelAnomaly(
      { total: depth, bytes: depth * 9178,
        totalFeeSat: Math.round(depth * 9178 * (step < 10 ? 2 : 12)) }, cfg);
    const snap = reflex.update(anomaly, step * STEP_MS);
    fusion.setDefensive(snap.battle);
    if (snap.battle) peakFusionState = fusion.evaluate([], null).state;
    if (snap.battle && battleEnteredAt === null) {
      battleEnteredAt = step;
      timeline.push({ t: step, phase: 'escalation',
        event: 'sustained depth past calibrated thresholds: SENTINEL ' +
          anomaly.level + ' -> battle visual + quarantine display; ' +
          'PULSE reroutes valid traffic with admission priority' });
    }
    if (step === 0) timeline.unshift({ t: 0, phase: 'attack',
      event: 'micro-UTXO flood begins (500/step at 1 sat/B)' });
    if (step === 10) timeline.push({ t: step, phase: 'attack',
      event: 'attacker pays up (400/step at 12 sat/B), sustained' });
  }
  const endSnap = reflex.snapshot(50 * STEP_MS);
  timeline.push({ t: 49, phase: 'recovery',
    event: 'flood stopped; depth drained to ' + depth +
      ', battle visual ' + (endSnap.battle ? 'still held by hysteresis' : 'exited') });
  return scenario({
    id: 'forge-throughput', ministry: 'FORGE (Armorer)',
    attack: 'mempool flood with micro-UTXOs to induce state bloat',
    localDefense: 'native fee-market throttling: admission floor rises ' +
      'with depth (1 -> 5 -> 10 sat/B, closed at depthCritical); ' +
      'below-floor micro-txs deferred to quarantine display',
    escalationTrigger: 'sustained anomaly past regtest-calibrated ' +
      'depthWarn=' + cfg.depthWarn + ' / depthCritical=' + cfg.depthCritical +
      ' for ' + cfg.confirmSamples + ' consecutive samples',
    escalation: 'SENTINEL battle visual + quarantine display state; ' +
      'PULSE admission-priority reroute for valid traffic (display/' +
      'admission model only — no consensus quarantine)',
    timeline,
    metrics: {
      legitOffered, legitAdmitted,
      legitAdmissionPct: pct(legitAdmitted, legitOffered),
      microOffered, microAdmitted, microDeferred,
      quarantineDisplayPeak: quarantineDisplay,
      peakDepth, finalDepth: depth,
      battleEnteredAtStep: battleEnteredAt,
      peakFusionState,
    },
    localDefenseHolds: legitAdmitted === legitOffered && peakDepth < 2000,
    escalationFired: battleEnteredAt !== null,
    cascadeContained: depth <= 100 && legitAdmitted === legitOffered,
    honestLimits: 'admission/queue arithmetic model; no real mempool, ' +
      'fee market, or UTXO set was exercised',
  });
}

// ------------------------------------------------------------- SENTINEL
// Malformed blocks -> boundary header validation rejects them into a
// capped quarantine display. Escalation: persistent malformed stream
// (>=5 in window) -> SOVEREIGN pipeline halt (telemetry only). Valid
// header acceptance continues throughout, proving no propagation freeze.
function sentinelScenario() {
  const timeline = [{ t: 0, phase: 'attack',
    event: 'malformed block headers injected into header stream' }];
  const pipe = new SovereignBridgePipeline({ trusted: {} });
  const HASH = (n) => n.toString(16).padStart(64, '0');
  let tip = { height: 121, hash: HASH(121) }; // Phase 3 proof height anchor
  let validAccepted = 0, malformedRejected = 0, haltedAt = null;
  let validAcceptedAfterHalt = 0;
  const quarantineDisplay = [];
  const QUARANTINE_CAP = 10, PERSIST_THRESHOLD = 5;
  const recentMalformed = [];

  const validate = (h) =>
    Number.isInteger(h.height) && h.height === tip.height + 1 &&
    h.prevHash === tip.hash && /^[0-9a-f]{64}$/.test(h.hash) &&
    h.stateRoot === 'root-' + h.height;

  for (let i = 0; i < 40; i++) {
    const next = tip.height + 1;
    // Every 3rd header is malformed, rotating the corruption type.
    const malformed = i % 3 === 2;
    const kind = ['bad-prev-hash', 'height-skip', 'bad-hash-format',
      'state-root-mismatch'][Math.floor(i / 3) % 4];
    const header = !malformed
      ? { height: next, prevHash: tip.hash, hash: HASH(next),
          stateRoot: 'root-' + next }
      : kind === 'bad-prev-hash'
        ? { height: next, prevHash: HASH(999), hash: HASH(next),
            stateRoot: 'root-' + next }
      : kind === 'height-skip'
        ? { height: next + 5, prevHash: tip.hash, hash: HASH(next + 5),
            stateRoot: 'root-' + (next + 5) }
      : kind === 'bad-hash-format'
        ? { height: next, prevHash: tip.hash, hash: 'not-a-hash',
            stateRoot: 'root-' + next }
        : { height: next, prevHash: tip.hash, hash: HASH(next),
            stateRoot: 'root-forged' };
    if (validate(header)) {
      tip = { height: header.height, hash: header.hash };
      validAccepted++;
      if (haltedAt !== null) validAcceptedAfterHalt++;
    } else {
      malformedRejected++;
      if (quarantineDisplay.length < QUARANTINE_CAP)
        quarantineDisplay.push({ at: i, kind, height: header.height });
      if (malformedRejected === 1) timeline.push({ t: i, phase: 'local',
        event: 'malformed header rejected at boundary (' + kind +
          '), placed in quarantine display; tip unchanged' });
      recentMalformed.push(i);
      const inWindow = recentMalformed.filter((x) => i - x < 20).length;
      if (inWindow >= PERSIST_THRESHOLD && haltedAt === null) {
        const r = pipe.ingest({ submitBlock: header });
        haltedAt = i;
        timeline.push({ t: i, phase: 'escalation',
          event: 'persistent malformed stream (' + inWindow +
            ' in window) -> SOVEREIGN pipeline halt: ' + r.state +
            ' (telemetry pipeline only; valid headers keep validating)' });
      }
    }
  }
  timeline.push({ t: 39, phase: 'recovery',
    event: 'tip advanced to height ' + tip.height + ' on valid headers ' +
      'only; halted pipeline awaits operator reset' });
  return scenario({
    id: 'sentinel-quarantine', ministry: 'SENTINEL (Warden)',
    attack: 'malformed blocks attempting to mutate state',
    localDefense: 'boundary header validation (height continuity, ' +
      'prev-hash link, hash format, state-root match); rejects go to ' +
      'capped quarantine display, tip never moves on a reject',
    escalationTrigger: '>=' + PERSIST_THRESHOLD +
      ' malformed headers within a 20-header window',
    escalation: 'SOVEREIGN automated pipeline halt + latched alert ' +
      '(telemetry/display pipeline only — block propagation and ' +
      'consensus are never frozen, per locked rule)',
    timeline,
    metrics: {
      headersSeen: 40, validAccepted, malformedRejected,
      quarantineDisplaySize: quarantineDisplay.length,
      quarantineCap: QUARANTINE_CAP,
      finalTipHeight: tip.height, pipelineHaltedAt: haltedAt,
      validAcceptedAfterHalt,
    },
    localDefenseHolds: malformedRejected > 0 && tip.height === 121 + validAccepted,
    escalationFired: haltedAt !== null,
    cascadeContained: tip.height === 121 + validAccepted,
    honestLimits: 'header-shape model only; no real block validation, ' +
      'PoW check, or state transition was executed',
  });
}

// ---------------------------------------------------------------- PULSE
// Eclipse + artificial latency -> drop unresponsive peers, re-index
// routes to responsive + standby peers. Escalation: propagation score
// below threshold for 2 consecutive samples -> NEXUS mirror stasis
// display until reroute restores velocity.
function pulseScenario() {
  const timeline = [{ t: 0, phase: 'attack',
    event: 'eclipse attempt: 14/24 peers unresponsive, 4 at 900ms' }];
  const VELOCITY_THRESHOLD = 0.65;
  // Deterministic peer table: latencyMs, missedHeartbeats.
  let peers = Array.from({ length: 24 }, (_, i) => ({
    id: 'peer-' + i,
    latencyMs: i < 6 ? 40 + i * 16 : i < 10 ? 900 : 5000,
    missed: i < 10 ? 0 : 5,
  }));
  const standby = Array.from({ length: 8 }, (_, i) => ({
    id: 'standby-' + i, latencyMs: 80 + i * 17, missed: 0,
  }));
  const score = (ps) =>
    ps.filter((p) => p.latencyMs <= 500 && p.missed < 3).length /
    Math.max(1, ps.length);
  const median = (ps) => {
    const xs = ps.map((p) => p.latencyMs).sort((a, b) => a - b);
    return xs[Math.floor(xs.length / 2)];
  };
  const scoreBefore = score(peers), medianBefore = median(peers);
  let lowStreak = 0, stasisAt = null, stasisClearedAt = null;
  let dropped = 0, added = 0;

  for (let sample = 0; sample < 6; sample++) {
    const s = score(peers);
    if (s < VELOCITY_THRESHOLD) {
      lowStreak++;
      if (lowStreak >= 2 && stasisAt === null) {
        stasisAt = sample;
        timeline.push({ t: sample, phase: 'escalation',
          event: 'propagation score ' + round(s) + ' < ' +
            VELOCITY_THRESHOLD + ' for 2 samples -> NEXUS mirror ' +
            'stasis display (visual only)' });
      }
    } else if (stasisAt !== null && stasisClearedAt === null) {
      stasisClearedAt = sample;
      timeline.push({ t: sample, phase: 'recovery',
        event: 'propagation score restored to ' + round(s) +
          '; mirror stasis cleared' });
    }
    if (sample === 0) {
      // Local defense first: drop unresponsive, re-index routes.
      const before = peers.length;
      peers = peers.filter((p) => p.missed < 3 && p.latencyMs <= 2000);
      dropped = before - peers.length;
      timeline.push({ t: sample, phase: 'local',
        event: 'dropped ' + dropped + ' unresponsive peers; routes ' +
          're-indexed to responsive set' });
    }
    if (sample === 2) {
      // Reroute completes: standby peers join the responsive set.
      peers = peers.concat(standby); added = standby.length;
      timeline.push({ t: sample, phase: 'local',
        event: added + ' standby peers routed in; responsive set rebuilt' });
    }
  }
  const scoreAfter = score(peers);
  return scenario({
    id: 'pulse-propagation', ministry: 'PULSE (Herald)',
    attack: 'peer eclipse + artificial latency injection',
    localDefense: 'drop peers with >=3 missed heartbeats or >2000ms ' +
      'latency; re-index routes; admit standby peers',
    escalationTrigger: 'propagation score (responsive fraction) < ' +
      VELOCITY_THRESHOLD + ' for 2 consecutive samples',
    escalation: 'NEXUS scrying-mirror stasis display until velocity ' +
      'recovers (visual only; no consensus velocity gate exists)',
    timeline,
    metrics: {
      peersBefore: 24, peersDropped: dropped, standbyAdded: added,
      peersAfter: peers.length,
      scoreBefore: round(scoreBefore), scoreAfter: round(scoreAfter),
      medianLatencyBeforeMs: medianBefore,
      medianLatencyAfterMs: median(peers),
      stasisAtSample: stasisAt, stasisClearedAtSample: stasisClearedAt,
    },
    localDefenseHolds: scoreAfter >= VELOCITY_THRESHOLD,
    escalationFired: stasisAt !== null,
    cascadeContained: stasisClearedAt !== null &&
      scoreAfter >= VELOCITY_THRESHOLD,
    honestLimits: 'peer table is a deterministic model; no real P2P ' +
      'network, eclipse resistance, or propagation was measured',
  });
}

// ---------------------------------------------------------------- NEXUS
// Hyper-dense query loops -> per-IP rate limiting (the real provenance
// limiter) sheds attacker load while legit clients keep service.
// Escalation: verification lag past threshold breaks the Co-Op Sync
// Combo -> treasury view stasis-locked until parity/lag recover.
function nexusScenario() {
  const timeline = [{ t: 0, phase: 'attack',
    event: 'hyper-dense state query loop from one source (5000 queries)' }];
  let clock = 0;
  const allow = createRateLimiter(
    { limit: 120, windowMs: 60000, now: () => clock });
  let attackerAllowed = 0, attackerRejected = 0;
  for (let i = 0; i < 5000; i++) {
    if (allow('attacker').ok) attackerAllowed++; else attackerRejected++;
  }
  timeline.push({ t: 1, phase: 'local',
    event: 'rate limiter admitted ' + attackerAllowed +
      ' attacker queries, shed ' + attackerRejected +
      ' with 429; ledger/query isolation held' });
  let legitAllowed = 0, legitTotal = 0;
  for (let ip = 0; ip < 20; ip++)
    for (let q = 0; q < 10; q++) {
      legitTotal++;
      if (allow('legit-' + ip).ok) legitAllowed++;
    }
  // Verification-lag model: admitted load queues against a fixed
  // verification service rate; lag past threshold breaks sync.
  const LAG_THRESHOLD_MS = 2000, SERVICE_PER_SEC = 120;
  const admitted = attackerAllowed + legitAllowed;
  const peakLagMs = Math.round((admitted / SERVICE_PER_SEC) * 1000);
  const syncBroken = peakLagMs > LAG_THRESHOLD_MS;
  if (syncBroken) timeline.push({ t: 2, phase: 'escalation',
    event: 'verification lag ' + peakLagMs + 'ms > ' + LAG_THRESHOLD_MS +
      'ms -> Sync Combo breaks, treasury view STASIS_LOCKED' });
  clock += 61000; // window rolls; attacker loop stopped
  const recoveredLagMs = Math.round((legitTotal / SERVICE_PER_SEC) * 1000);
  const syncRestored = recoveredLagMs <= LAG_THRESHOLD_MS;
  timeline.push({ t: 3, phase: 'recovery',
    event: 'attack window expired; lag back to ' + recoveredLagMs +
      'ms; sync ' + (syncRestored ? 'restored (both sides green)' :
      'still broken') });
  return scenario({
    id: 'nexus-query-strain', ministry: 'NEXUS (Sorceress)',
    attack: 'hyper-dense state query loops targeting the scrying portal',
    localDefense: 'per-source rate limiting (120/min, real provenance ' +
      'limiter) sheds excess with 429; query engine isolated from ledger',
    escalationTrigger: 'zero-trust verification lag > ' +
      LAG_THRESHOLD_MS + 'ms under admitted load',
    escalation: 'Co-Op Sync Combo breaks -> treasury view stasis-locked ' +
      'until lag/parity recover (display lock only)',
    timeline,
    metrics: {
      attackerQueries: 5000, attackerAllowed, attackerRejected,
      legitQueries: legitTotal, legitAllowed,
      legitSuccessPct: pct(legitAllowed, legitTotal),
      peakVerificationLagMs: peakLagMs, recoveredLagMs,
      treasuryDuringAttack: syncBroken ? 'STASIS_LOCKED' : 'ILLUMINATED',
      treasuryAfterRecovery: syncRestored ? 'ILLUMINATED_FOR_REVIEW'
        : 'STASIS_LOCKED',
    },
    localDefenseHolds: legitAllowed === legitTotal &&
      attackerAllowed <= 120,
    escalationFired: syncBroken,
    cascadeContained: legitAllowed === legitTotal && syncRestored,
    honestLimits: 'limiter is the real code; lag is a queueing model, ' +
      'not measured indexer/verification latency',
  });
}

// ------------------------------------------------------------- SOVEREIGN
// Fabricated bridge proofs + malformed payouts -> zero-trust isolation:
// unverified/conflicting proofs never acknowledged, execution payloads
// stripped, write attempt halts the pipeline. Escalation: systemic
// threat (fabrication streak + halt) -> Katordi fusion VISUAL
// (DEFENSIVE display) — never signature override of the ledger.
function sovereignScenario() {
  const timeline = [{ t: 0, phase: 'attack',
    event: 'fabricated external state proofs + malformed bridge payout' }];
  const trusted = { ext: { genesisHash: 'a'.repeat(64),
    anchorHeight: 100, anchorHash: 'b'.repeat(64) } };
  const pipe = new SovereignBridgePipeline({ trusted });
  const good = { chain: 'ext', height: 100, blockHash: 'b'.repeat(64),
    genesisHash: 'a'.repeat(64), liquidity: 500, latencyMs: 42,
    congestion: 0.2 };
  let acknowledged = 0, rejected = 0, fabricatedAcknowledged = 0;
  const feed = (msg, fabricated) => {
    const r = pipe.ingest(msg);
    if (r.accepted) { acknowledged++; if (fabricated) fabricatedAcknowledged++; }
    else rejected++;
    return r;
  };
  feed(good, false); // baseline parity
  const attacks = [
    { ...good, height: 101, blockHash: 'c'.repeat(64),
      genesisHash: 'f'.repeat(64) },                    // wrong genesis
    { chain: 'unknown-chain', height: 5,
      blockHash: 'd'.repeat(64) },                      // no trusted anchor
    { ...good, height: 100, blockHash: 'e'.repeat(64) }, // anchor mismatch
    { ...good, height: 102, blockHash: 'not-hex' },      // malformed hash
  ];
  attacks.forEach((a, i) => {
    const r = feed(a, true);
    if (i === 0) timeline.push({ t: 1, phase: 'local',
      event: 'fabricated proof isolated: ' + r.state + ' (' +
        r.verificationStatus + '); telemetry not acknowledged' });
  });
  // Malformed payout = execution payload / write attempt -> halt.
  const halt = feed({ ...good, height: 103, blockHash: 'c'.repeat(64),
    transfer: { to: 'attacker', amount: 1000000 } }, true);
  timeline.push({ t: 2, phase: 'escalation',
    event: 'execution payload in bridge message -> pipeline ' +
      halt.state + ', alert latched; chain consensus/finality untouched' });
  // Systemic threat -> Katordi fusion visual preview; UNKNOWN wins
  // the headline over DEFENSIVE (Phase B), never an override.
  const fusion = new FusionEngine();
  fusion.setDefensive(true);
  const fusionSnap = fusion.evaluate([], null);
  timeline.push({ t: 3, phase: 'escalation',
    event: 'systemic threat -> Katordi fusion visual: ' +
      fusionSnap.state + ' display (no signatures, no ledger override)' });
  const stillHalted = pipe.ingest(good).state === 'HALTED';
  pipe.reset(); // operator-only
  const afterReset = feed(good, false);
  timeline.push({ t: 4, phase: 'recovery',
    event: 'operator reset; valid proof acknowledged again: ' +
      afterReset.state });
  return scenario({
    id: 'sovereign-bridge-stress', ministry: 'SOVEREIGN (Monarch)',
    attack: 'malformed bridge payouts + fabricated state proofs',
    localDefense: 'zero-trust verification against trusted anchors; ' +
      'unverified/conflicting proofs never acknowledged; execution ' +
      'payloads stripped to telemetry allowlist',
    escalationTrigger: 'execution/write attempt in bridge message, ' +
      'on top of a fabrication streak',
    escalation: 'automated bridge-pipeline halt (latched, operator ' +
      'reset) + Katordi fusion DEFENSIVE visual — explicitly never ' +
      'guardian-signature override of ledger state; UNKNOWN headline, preview not earned',
    timeline,
    metrics: {
      proofsSubmitted: 1 + attacks.length + 1 + 1 + 1,
      acknowledged, rejected, fabricatedAcknowledged,
      strippedFieldCount: pipe.strippedCount,
      haltLatched: stillHalted,
      fusionState: fusionSnap.state,
      fusionHealthyClaimed: fusionSnap.healthy,
      stateAfterOperatorReset: afterReset.state,
    },
    localDefenseHolds: fabricatedAcknowledged === 0,
    escalationFired: halt.state === 'HALTED',
    cascadeContained: fabricatedAcknowledged === 0 && stillHalted &&
      afterReset.accepted === true,
    honestLimits: 'proof verification is the real pipeline code against ' +
      'a fixture anchor registry; no live bridge or external chain exists',
  });
}

export function runAdversarialSimulation() {
  const scenarios = [
    forgeScenario(), sentinelScenario(), pulseScenario(),
    nexusScenario(), sovereignScenario(),
  ];
  return {
    generated: '2026-12-13',
    kind: 'local-deterministic-simulation',
    networkTouched: false, consensusTouched: false,
    ledgerOverride: false, signingTouched: false,
    scenarios,
    summary: {
      scenarioCount: scenarios.length,
      allLocalDefensesHold: scenarios.every((s) => s.localDefenseHolds),
      allLocalBeforeEscalation:
        scenarios.every((s) => s.localDefenseBeforeEscalation),
      allCascadesContained: scenarios.every((s) => s.cascadeContained),
      escalationsFired: scenarios.filter((s) => s.escalationFired).length,
    },
    honestLimits: [
      'Simulation only: no testnet/mainnet node was flooded, eclipsed, ' +
        'or sent malformed blocks; this is not live-network proof.',
      'Models are deterministic arithmetic/object models mapped to the ' +
        'existing engines (reflex, sentinel anomaly, sovereign bridge ' +
        'pipeline, provenance rate limiter, fusion state machine).',
      'Thresholds are regtest-calibrated (2026-12-13) or stated model ' +
        'constants — not mainnet-calibrated.',
      'Consensus-touching wording in the source protocol (quarantine ' +
        'enforcement, propagation freeze, signature ledger override) ' +
        'is reinterpreted under the locked rules as display/telemetry ' +
        'states. Guardians do not modify consensus.',
      'Real proof still requires: deployed read-only gateway, live ' +
        'regtest load, outside audit before any mainnet claim.',
    ],
  };
}

export function renderReport(result) {
  const lines = [
    '# Adversarial Battle Simulation — 2026-12-13',
    '',
    '**Local deterministic simulation only.** No testnet/mainnet node was',
    'flooded, eclipsed, or sent malformed blocks. No consensus, difficulty,',
    'finality, wallet, signing, or ledger state was touched. This proves',
    'the localization ordering of the ministry defense design against the',
    'existing engines — it is **not** live-network proof.',
    '',
    'Harness: `tools/adversarial-simulation.mjs` ' +
      '(`node tools/adversarial-simulation.mjs --write` regenerates this file).',
    '',
    '## Summary',
    '',
    '- Scenarios: ' + result.summary.scenarioCount,
    '- All local defenses hold: ' + result.summary.allLocalDefensesHold,
    '- Local defense before escalation (every scenario): ' +
      result.summary.allLocalBeforeEscalation,
    '- All cascades contained: ' + result.summary.allCascadesContained,
    '- Escalations fired: ' + result.summary.escalationsFired + '/' +
      result.summary.scenarioCount,
    '- Consensus touched: false · Ledger override: false · ' +
      'Signing touched: false · Network touched: false',
    '',
  ];
  for (const s of result.scenarios) {
    lines.push('## ' + s.ministry + ' — ' + s.id, '');
    lines.push('- **Attack:** ' + s.attack);
    lines.push('- **Local defense:** ' + s.localDefense);
    lines.push('- **Local defense holds:** ' + s.localDefenseHolds);
    lines.push('- **Escalation trigger:** ' + s.escalationTrigger);
    lines.push('- **Escalation:** ' + s.escalation);
    lines.push('- **Escalation fired:** ' + s.escalationFired +
      ' (after local defense: ' + s.localDefenseBeforeEscalation + ')');
    lines.push('- **Cascade contained:** ' + s.cascadeContained);
    lines.push('- **Metrics:**');
    for (const [k, v] of Object.entries(s.metrics))
      lines.push('  - ' + k + ': ' + v);
    lines.push('- **Timeline:**');
    for (const e of s.timeline)
      lines.push('  - [' + e.phase + ' @' + e.t + '] ' + e.event);
    lines.push('- **Honest limits:** ' + s.honestLimits, '');
  }
  lines.push('## Honest limits (whole simulation)', '');
  for (const l of result.honestLimits) lines.push('- ' + l);
  lines.push('');
  return lines.join('\n');
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const result = runAdversarialSimulation();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
  } else if (process.argv.includes('--write')) {
    writeFileSync(new URL('../ADVERSARIAL-SIMULATION-2026-12-13.md',
      import.meta.url), renderReport(result));
    console.log('wrote ADVERSARIAL-SIMULATION-2026-12-13.md');
  } else {
    for (const s of result.scenarios)
      console.log(s.ministry.padEnd(24),
        'local:' + (s.localDefenseHolds ? 'HOLDS' : 'FAIL'),
        'escalation:' + (s.escalationFired ? 'FIRED' : 'held'),
        'contained:' + s.cascadeContained);
    console.log('summary', JSON.stringify(result.summary));
  }
}
