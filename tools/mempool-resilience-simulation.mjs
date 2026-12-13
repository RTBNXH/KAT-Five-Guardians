// Mempool resilience adversarial harness (2026-12-13): Pulse dynamic
// relay thresholds + Forge UTXO-weight prioritization under a
// SIMULTANEOUS fee-spike + micro-UTXO flood replay.
//
// LOCAL DETERMINISTIC SIMULATION ONLY. No live/testnet node, mempool,
// peer, wallet, or ledger is touched; attack traffic exists only as
// objects inside this process. Consensus, difficulty, and finality
// are never modified (DECISIONS-2026-12-13 locked rules).
//
// Re-run:  node tools/mempool-resilience-simulation.mjs          (summary)
//          node tools/mempool-resilience-simulation.mjs --json   (full JSON)
//          node tools/mempool-resilience-simulation.mjs --write  (report)

import { writeFileSync } from 'node:fs';
import { PulseRelay } from '../src/pulse-relay.js';
import { ForgeMempool, requiredFeeRate } from '../src/forge-weighting.js';
import { BattleReflex } from '../src/reflex.js';
import { sentinelAnomaly } from '../src/guardians.js';

const round = (x, d = 2) => +x.toFixed(d);
const pct = (a, b) => (b === 0 ? 100 : round((100 * a) / b, 1));
// Deterministic PRNG (mulberry32); same seed => same replay, always.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STEPS = 40;               // 1 step = 1 minute of replay
const ATTACK_START = 5, ATTACK_END = 25; // simultaneous flood + spike
const LEGIT_PEERS = 18, LEGIT_TX_PER_PEER = 12;
const FLOOD_PEERS = 6, FLOOD_TX_PER_PEER = 900;   // Pulse must shed
const SYBIL_PEERS = 40, SYBIL_TX_PER_PEER = 100;  // under Pulse ceiling:
                                                  // Forge is the backstop
const CONFIRM_PER_STEP = 300, CAPACITY = 2000;
// Attacker raw fee (sat/B) escalates through the attack window: the
// fee-spike half of the replay. Legit native fee follows the market
// partway (3 -> 15), never to spam levels.
const attackerFee = (step) => step < 10 ? 5 : step < 15 ? 25
  : step < 20 ? 50 : 80;
const legitFee = (step, rand) =>
  (step >= ATTACK_START && step < ATTACK_END ? 15 : 3) + rand() * 2;

export function runMempoolResilienceSimulation() {
  const rand = rng(20261213);
  const pulse = new PulseRelay();
  const forge = new ForgeMempool({ capacity: CAPACITY });
  const reflex = new BattleReflex();
  const timeline = [];
  let legitOffered = 0, legitAdmitted = 0, legitConfirmed = 0;
  let dustOfferedToForge = 0, dustConfirmed = 0;
  let floodTxShedByPulse = 0, floodPeersDroppedAt = null;
  let sybilPeersDroppedAt = null;
  let peakDepth = 0, battleEnteredAt = null;
  let legitConfirmedDuringAttack = 0, attackSteps = 0;
  let txSeq = 0;

  const legitTx = (step) => ({
    id: 'legit-' + (txSeq++), kind: 'legit',
    feeRateSatPerByte: legitFee(step, rand),
    outputsSat: [50000 + Math.floor(rand() * 50000),
      20000 + Math.floor(rand() * 30000)],
    nativeTransition: true,
    weightVerified: rand() < 0.8,
  });
  const dustTx = (step) => ({
    id: 'dust-' + (txSeq++), kind: 'dust',
    feeRateSatPerByte: attackerFee(step),
    outputsSat: Array(30).fill(500), // 30 micro-UTXOs, all dust
    nativeTransition: false, weightVerified: false,
  });

  for (let step = 0; step < STEPS; step++) {
    const attacking = step >= ATTACK_START && step < ATTACK_END;
    if (step === ATTACK_START) timeline.push({ t: step, phase: 'attack',
      event: 'simultaneous replay begins: ' + FLOOD_PEERS +
        ' flood peers x ' + FLOOD_TX_PER_PEER + ' tx/min + ' +
        SYBIL_PEERS + ' low-rate dust peers x ' + SYBIL_TX_PER_PEER +
        ' tx/min, attacker fee spiking 5 -> 80 sat/B' });
    // Confirm first (one block/step), priority order inside Forge.
    for (const tx of forge.confirmBlock(CONFIRM_PER_STEP)) {
      if (tx.kind === 'legit') {
        legitConfirmed++;
        if (attacking) legitConfirmedDuringAttack++;
      } else dustConfirmed++;
    }
    if (attacking) attackSteps++;
    const stress = Math.min(1, forge.depth / 1500);

    // --- Pulse boundary classification, per peer class.
    const batch = [];
    for (let p = 0; p < LEGIT_PEERS; p++) {
      const r = pulse.observe('legit-peer-' + p, {
        txCount: LEGIT_TX_PER_PEER, bytes: LEGIT_TX_PER_PEER * 9000,
        totalOutputs: LEGIT_TX_PER_PEER * 2, dustOutputs: 0,
        proofVerified: LEGIT_TX_PER_PEER,
      }, { stress, step });
      const relayed = Math.round(LEGIT_TX_PER_PEER * r.relayFraction);
      for (let i = 0; i < relayed; i++) batch.push(legitTx(step));
      legitOffered += relayed;
    }
    if (attacking) {
      for (let p = 0; p < FLOOD_PEERS; p++) {
        const r = pulse.observe('flood-peer-' + p, {
          txCount: FLOOD_TX_PER_PEER, bytes: FLOOD_TX_PER_PEER * 12000,
          totalOutputs: FLOOD_TX_PER_PEER * 30,
          dustOutputs: FLOOD_TX_PER_PEER * 30, proofVerified: 0,
        }, { stress, step });
        floodTxShedByPulse += FLOOD_TX_PER_PEER *
          (1 - r.relayFraction);
        if (r.action === 'DROP' && floodPeersDroppedAt === null) {
          floodPeersDroppedAt = step;
          timeline.push({ t: step, phase: 'local',
            event: 'PULSE drops flood peers at the boundary: ' +
              r.classification.reason });
        }
        // Relayed fraction (0 once dropped) would reach Forge.
        const relayed = Math.round(FLOOD_TX_PER_PEER * r.relayFraction);
        for (let i = 0; i < relayed; i++) batch.push(dustTx(step));
        dustOfferedToForge += relayed;
      }
      // Low-rate dust peers stay under Pulse ceilings by design;
      // Forge weighting must absorb them without legit data loss.
      for (let p = 0; p < SYBIL_PEERS; p++) {
        const r = pulse.observe('sybil-peer-' + p, {
          txCount: SYBIL_TX_PER_PEER, bytes: SYBIL_TX_PER_PEER * 12000,
          totalOutputs: SYBIL_TX_PER_PEER * 30,
          dustOutputs: SYBIL_TX_PER_PEER * 30, proofVerified: 0,
        }, { stress, step });
        if (r.action === 'DROP' && sybilPeersDroppedAt === null) {
          sybilPeersDroppedAt = step;
          timeline.push({ t: step, phase: 'escalation',
            event: 'adaptive tightening under stress drops the ' +
              'low-rate dust peers too: ' + r.classification.reason });
        }
        const relayed = Math.round(SYBIL_TX_PER_PEER * r.relayFraction);
        for (let i = 0; i < relayed; i++) batch.push(dustTx(step));
        dustOfferedToForge += relayed;
      }
    }

    // --- Forge admission: tier + effective-fee priority, deferral
    // instead of loss. New legit traffic is offered before deferred
    // retries so backlogged dust never takes fresh legit slots.
    const verdicts = forge.offer(batch);
    const kindById = new Map(batch.map((tx) => [tx.id, tx.kind]));
    for (const v of verdicts)
      if (v.verdict === 'ADMITTED' && kindById.get(v.id) === 'legit')
        legitAdmitted++;
    if (step === ATTACK_START) timeline.push({ t: step, phase: 'local',
      event: 'FORGE weighting engages: verified-native and native ' +
        'tiers take capacity ahead of dust; dust required fee ' +
        'escalates with dust shape (see metrics)' });
    forge.retryDeferred();
    peakDepth = Math.max(peakDepth, forge.depth);

    const anomaly = sentinelAnomaly({ total: forge.depth,
      bytes: forge.depth * 9178,
      totalFeeSat: Math.round(forge.depth * 9178 *
        (attacking ? attackerFee(step) : 3)) });
    const snap = reflex.update(anomaly, step * 60000);
    if (snap.battle && battleEnteredAt === null) {
      battleEnteredAt = step;
      timeline.push({ t: step, phase: 'escalation',
        event: 'SENTINEL ' + anomaly.level +
          ' sustained -> battle visual (non-consensus) while Pulse ' +
          'sheds and Forge prioritizes' });
    }
  }
  // Final flush: confirm until every legit tx is confirmed or the
  // pool holds only dust — proves no legit tx was lost in deferral.
  let guard = 0;
  while (legitConfirmed < legitOffered && forge.depth > 0 &&
      guard++ < 100) {
    for (const tx of forge.confirmBlock(CONFIRM_PER_STEP)) {
      if (tx.kind === 'legit') legitConfirmed++; else dustConfirmed++;
    }
    forge.retryDeferred();
  }
  timeline.push({ t: STEPS - 1, phase: 'recovery',
    event: 'attack window closed; legit confirmed ' + legitConfirmed +
      '/' + legitOffered + ', accounting data loss ' +
      forge.accounting().dataLoss });

  // Counterfactual: same arrivals, NO Pulse, NO Forge weighting —
  // plain FIFO queue, attackers arrive first each step.
  const fifo = []; // [kind, count] batches
  let fifoLegitConfirmed = 0, fifoLegitOffered = 0;
  for (let step = 0; step < STEPS; step++) {
    let toConfirm = CONFIRM_PER_STEP;
    while (toConfirm > 0 && fifo.length) {
      const take = Math.min(toConfirm, fifo[0][1]);
      if (fifo[0][0] === 'legit') fifoLegitConfirmed += take;
      fifo[0][1] -= take; toConfirm -= take;
      if (fifo[0][1] === 0) fifo.shift();
    }
    if (step >= ATTACK_START && step < ATTACK_END)
      fifo.push(['dust', FLOOD_PEERS * FLOOD_TX_PER_PEER +
        SYBIL_PEERS * SYBIL_TX_PER_PEER]);
    fifo.push(['legit', LEGIT_PEERS * LEGIT_TX_PER_PEER]);
    fifoLegitOffered += LEGIT_PEERS * LEGIT_TX_PER_PEER;
  }

  const acct = forge.accounting();
  const dustProbe = { feeRateSatPerByte: 80,
    outputsSat: Array(30).fill(500), nativeTransition: false };
  const legitProbe = { feeRateSatPerByte: 15,
    outputsSat: [50000, 30000], nativeTransition: true,
    weightVerified: true };
  const metrics = {
    steps: STEPS, attackWindow: [ATTACK_START, ATTACK_END],
    legitOffered, legitAdmitted,
    legitAdmissionPct: pct(legitAdmitted, legitOffered),
    legitConfirmed, legitConfirmedPct: pct(legitConfirmed, legitOffered),
    legitThroughputPerMinDuringAttack:
      round(legitConfirmedDuringAttack / Math.max(1, attackSteps), 1),
    legitBaselinePerMin: LEGIT_PEERS * LEGIT_TX_PER_PEER,
    floodPeers: FLOOD_PEERS,
    floodPeersDropped: [...pulse.dropped.keys()]
      .filter((id) => id.startsWith('flood-peer-')).length,
    sybilPeersDropped: [...pulse.dropped.keys()]
      .filter((id) => id.startsWith('sybil-peer-')).length,
    sybilPeersDroppedAtStep: sybilPeersDroppedAt,
    floodPeersDroppedAtStep: floodPeersDroppedAt,
    floodTxShedByPulse: Math.round(floodTxShedByPulse),
    sybilDustOfferedToForge: dustOfferedToForge,
    dustConfirmed, peakDepth, capacity: CAPACITY,
    deferredWaitingAtEnd: acct.deferredWaiting,
    dataLoss: acct.dataLoss, droppedByForge: acct.dropped,
    accountingOffered: acct.offered, accountingAccounted: acct.accounted,
    dustRequiredFeeAtBusyDepth: requiredFeeRate(dustProbe, 750),
    dustRequiredFeeAtWarnDepth: requiredFeeRate(dustProbe, 250),
    attackerMaxRawFee: 80,
    legitRequiredFeeAtBusyDepth: requiredFeeRate(legitProbe, 750),
    battleEnteredAtStep: battleEnteredAt,
    counterfactualFifoLegitConfirmedPct:
      pct(fifoLegitConfirmed, fifoLegitOffered),
  };
  return {
    generated: '2026-12-13',
    kind: 'local-deterministic-simulation',
    networkTouched: false, consensusTouched: false,
    ledgerOverride: false, signingTouched: false,
    timeline, metrics,
    summary: {
      pulseShedsAttackers: metrics.floodPeersDropped === FLOOD_PEERS &&
        floodPeersDroppedAt === ATTACK_START,
      forgeAbsorbsWithoutDataLoss: acct.dataLoss === 0 &&
        metrics.legitConfirmedPct === 100,
      throughputMaintained:
        metrics.legitThroughputPerMinDuringAttack >=
          metrics.legitBaselinePerMin * 0.9,
      dustCostProhibitive:
        metrics.dustRequiredFeeAtBusyDepth > metrics.attackerMaxRawFee,
    },
    honestLimits: [
      'Simulation only: no live/testnet node, peer, or mempool was ' +
        'flooded; this is not live-network proof.',
      'Pulse/Forge are deterministic policy models; proof ratio is an ' +
        'abstract caller-supplied verified count — no cryptographic ' +
        'verification is performed by these modules.',
      'Low-rate dust peers start under Pulse ceilings and are ' +
        'admitted to Forge (the backstop) until adaptive tightening ' +
        'under stress drops them too; deferred dust is retained ' +
        '(counted), never silently dropped.',
      'Thresholds/multipliers are model constants, not ' +
        'mainnet-calibrated; real calibration needs live regtest load.',
      'Guardians do not modify consensus: relay/admission policy is ' +
        'node-local, battle state is visual only.',
    ],
  };
}

export function renderReport(r) {
  const m = r.metrics;
  const lines = [
    '# Mempool Resilience Simulation — 2026-12-13',
    '',
    '**Local deterministic simulation only.** No live/testnet node, peer,',
    'or mempool was flooded. No consensus, difficulty, finality, wallet,',
    'signing, or ledger state was touched. Not live-network proof.',
    '',
    'Harness: `tools/mempool-resilience-simulation.mjs` ' +
      '(`--write` regenerates this file). Policy code: ' +
      '`src/pulse-relay.js`, `src/forge-weighting.js`.',
    '',
    '## Spec',
    '',
    '### Pulse (Herald) — dynamic relay thresholds',
    '',
    '- Classify peer traffic by UTXO density (avg outputs/tx, dust',
    '  ratio) and broadcast frequency (tx/min, bytes/min).',
    '- Ceilings tighten adaptively as mempool stress rises (up to 60%).',
    '- Over ceiling (or density-abuse shape) WITHOUT matching',
    '  cryptographic proofs (proof ratio < 0.5, or unreported):',
    '  **drop immediately**, latched until operator reset.',
    '- Over ceiling WITH proofs: throttle to the ceiling, never drop.',
    '- Absent density/proof data stays null — never invented.',
    '',
    '### Forge (Armorer) — UTXO-weight prioritization',
    '',
    '- Priority tiers: verified-weight native transitions, then native',
    '  transitions, then dust; dust-penalized effective fee inside a',
    '  tier, so spiked raw fees cannot buy dust past legit traffic.',
    '- Verified-weight native transitions keep priority admission at',
    '  the calm floor at any depth; plain native transitions pay the',
    '  depth floor (1/5/10 sat/B) and keep a lane at critical depth.',
    '- Dust required fee escalates with dust shape (ratio + count):',
    '  cost-prohibitive at flood shapes (see metrics).',
    '- Nothing is dropped: below-requirement / over-capacity txs are',
    '  deferred, retained, counted, and re-admitted when the floor',
    '  falls. Accounting: offered = confirmed + in-pool + deferred.',
    '',
    '## Simultaneous replay',
    '',
    m.steps + ' one-minute steps; attack window steps ' +
      m.attackWindow[0] + '–' + (m.attackWindow[1] - 1) +
      ': flood peers + low-rate dust peers + attacker fee spike ' +
      '5 → 80 sat/B, all at once, against ' + m.legitBaselinePerMin +
      ' legit native tx/min.',
    '',
    '## Results',
    '',
    '- Pulse sheds attackers: ' + r.summary.pulseShedsAttackers +
      ' (' + m.floodPeersDropped + '/' + m.floodPeers +
      ' flood peers dropped at step ' + m.floodPeersDroppedAtStep +
      ', ' + m.floodTxShedByPulse + ' flood tx shed at boundary; ' +
      m.sybilPeersDropped + ' low-rate dust peers also dropped at ' +
      'step ' + m.sybilPeersDroppedAtStep +
      ' once adaptive ceilings tightened under stress)',
    '- Forge absorbs without data loss: ' +
      r.summary.forgeAbsorbsWithoutDataLoss + ' (legit confirmed ' +
      m.legitConfirmed + '/' + m.legitOffered + ' = ' +
      m.legitConfirmedPct + '%, data loss ' + m.dataLoss +
      ', dropped ' + m.droppedByForge + ')',
    '- Throughput maintained: ' + r.summary.throughputMaintained +
      ' (legit ' + m.legitThroughputPerMinDuringAttack +
      ' confirmed/min during attack vs ' + m.legitBaselinePerMin +
      ' baseline)',
    '- Dust cost-prohibitive: ' + r.summary.dustCostProhibitive +
      ' (dust required fee at busy depth ' +
      m.dustRequiredFeeAtBusyDepth + ' sat/B, at warn depth ' +
      m.dustRequiredFeeAtWarnDepth + ' sat/B, vs attacker max raw fee ' +
      m.attackerMaxRawFee + ' sat/B; verified-native required ' +
      m.legitRequiredFeeAtBusyDepth + ' sat/B)',
    '- Peak mempool depth: ' + m.peakDepth + ' / capacity ' + m.capacity +
      '; dust offered to Forge ' + m.sybilDustOfferedToForge +
      ', dust confirmed ' + m.dustConfirmed +
      ', deferred still waiting (retained) ' + m.deferredWaitingAtEnd,
    '- Battle visual entered at step: ' + m.battleEnteredAtStep +
      ' (non-consensus)',
    '- Counterfactual (no Pulse, no Forge weighting, plain FIFO): ' +
      'legit confirmed ' + m.counterfactualFifoLegitConfirmedPct +
      '% in the same window',
    '- Consensus touched: false · Network touched: false · ' +
      'Signing touched: false',
    '',
    '## Timeline',
    '',
  ];
  for (const e of r.timeline)
    lines.push('- [' + e.phase + ' @' + e.t + '] ' + e.event);
  lines.push('', '## Honest limits', '');
  for (const l of r.honestLimits) lines.push('- ' + l);
  lines.push('');
  return lines.join('\n');
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const result = runMempoolResilienceSimulation();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
  } else if (process.argv.includes('--write')) {
    writeFileSync(new URL(
      '../MEMPOOL-RESILIENCE-SIMULATION-2026-12-13.md', import.meta.url),
      renderReport(result));
    console.log('wrote MEMPOOL-RESILIENCE-SIMULATION-2026-12-13.md');
  } else {
    console.log(JSON.stringify(result.metrics, null, 2));
    console.log('summary', JSON.stringify(result.summary));
  }
}
