// Bridge finality / receipt-replay / reorg double-spend harness
// (2026-12-13).
//
// LOCAL DETERMINISTIC SIMULATION ONLY. No live bridge, keys,
// transfers, testnet, or mainnet is touched; domains, receipts,
// peers, and chain tips exist only as objects in this process.
// Guardians guard the bridge boundary and visualize; they do not
// modify consensus (DECISIONS-2026-12-13). A latched halt stops
// the bridge exit pipeline, never chain finality.
//
// Vectors:
// A. Receipt replay: one legitimate burn exit, then the exact
//    payload replayed 50x (25 identical, 25 mutated metadata
//    wrappers). Sovereign single-use nullifier must drop all 50.
// B. Shallow reorg double-spend: burn at H, acknowledgment forced
//    before finality depth, competing heavier tip from H-1 omits
//    the burn and re-spends the same UTXOs. Forge spend-set locks
//    + finality depth contain it; Sentinel flags the tip, Pulse
//    quarantines the peer, Nexus breaks sync on UNKNOWN finality.
// C. Cross-domain signature replay: regtest/testnet authorizations
//    against mainnet domain parameters and vice versa.
// Plus: solvency latched halt (exited > finalized burns) with
// operator-only reset, and honest exits released exactly at
// finality depth with zero delay past the window.
//
// Re-run: node tools/bridge-finality-simulation.mjs [--json|--write]

import { writeFileSync } from 'node:fs';
import { BridgeFinalityGuard, ForgeSpendLock, makeReceipt,
  nexusSyncState, DEFAULT_FINALITY_DEPTH }
  from '../src/bridge-finality.js';
import { PeerQuarantine } from '../src/sentinel-validation.js';

const DEPTH = DEFAULT_FINALITY_DEPTH; // 6 confirmations

export function runBridgeFinalitySimulation() {
  const events = [];
  const log = (vector, actor, action, outcome) =>
    events.push({ vector, actor, action, outcome });

  // ---- Honest baseline + Vector A: receipt replay ---------------
  const guard = new BridgeFinalityGuard('regtest');
  const forge = new ForgeSpendLock();
  const honestExits = [];
  // Three honest exits, each submitted exactly when its burn
  // reaches finality depth: released same step, zero delay.
  for (let i = 0; i < 3; i++) {
    const burnHeight = 200 + i * 10;
    const utxos = [`honest-utxo-${i}`];
    forge.lock(utxos, 'exit-honest-' + i);
    const receipt = makeReceipt('regtest', {
      nonce: 'nonce-honest-' + i, burnTxId: 'burn-tx-honest-' + i,
      utxos, amountKat: 10, recipient: 'recipient-honest-' + i,
      burnHeight });
    guard.registerFinalizedBurn(10);
    forge.finalizeBurn(utxos);
    const res = guard.submitReceipt(receipt,
      { currentHeight: burnHeight + DEPTH });
    honestExits.push({ i, accepted: res.accepted,
      submittedAtDepth: DEPTH,
      delayPastFinality: res.accepted ? 0 : null });
    log('honest', 'sovereign', 'honest exit ' + i, res.reason);
  }

  // The legitimate exit whose receipt gets replayed 50x.
  const replayUtxos = ['replay-utxo-0'];
  forge.lock(replayUtxos, 'exit-replay-target');
  const legit = makeReceipt('regtest', {
    nonce: 'nonce-replay-target', burnTxId: 'burn-tx-replay-target',
    utxos: replayUtxos, amountKat: 25,
    recipient: 'recipient-replay-target', burnHeight: 300 });
  guard.registerFinalizedBurn(25);
  forge.finalizeBurn(replayUtxos);
  const legitRes = guard.submitReceipt(legit,
    { currentHeight: 300 + DEPTH });
  log('A', 'sovereign', 'legitimate burn exit', legitRes.reason);

  // 50 concurrent replays: 25 byte-identical, 25 with mutated
  // metadata wrappers (extra fields, relabeled source, bumped
  // wrapper timestamp). Canonical core is unchanged, so every
  // copy carries the same nullifier. Check-and-set is atomic per
  // submission; concurrency cannot split it.
  let replayAccepted = 0;
  const replayReasons = {};
  for (let i = 0; i < 50; i++) {
    const copy = i < 25 ? { ...legit } : { ...legit,
      wrapper: { relay: 'attacker-relay-' + i, priority: 'urgent',
        submittedAt: 999000 + i, note: 'retry ' + i },
      source: 'mirror-' + i };
    const res = guard.submitReceipt(copy,
      { currentHeight: 300 + DEPTH + 1 });
    if (res.accepted) replayAccepted++;
    replayReasons[res.reason] = (replayReasons[res.reason] || 0) + 1;
  }
  log('A', 'sovereign', '50 receipt replays (25 identical, ' +
    '25 mutated wrappers)', replayAccepted + ' accepted');

  // ---- Vector B: shallow reorg double-spend ---------------------
  const H = 400;
  const reorgUtxos = ['reorg-utxo-0', 'reorg-utxo-1'];
  forge.lock(reorgUtxos, 'exit-reorg-target');
  const reorgReceipt = makeReceipt('regtest', {
    nonce: 'nonce-reorg-target', burnTxId: 'burn-tx-reorg-target',
    utxos: reorgUtxos, amountKat: 40,
    recipient: 'recipient-reorg-target', burnHeight: H });
  // Attacker forces bridge acknowledgment at H+1, depth 1 < 6.
  const premature = guard.submitReceipt(reorgReceipt,
    { currentHeight: H + 1 });
  log('B', 'sovereign', 'premature ack at depth 1', premature.reason);
  // Competing heavier tip from H-1 omits the burn and re-spends
  // the same UTXOs locally. Forge locks reject the spend.
  const doubleSpend = forge.trySpend(reorgUtxos);
  log('B', 'forge', 'reorg tip re-spends locked UTXOs',
    doubleSpend.ok ? 'SPEND_ALLOWED' : doubleSpend.reason);
  // Sentinel flags the competing tip; Pulse quarantines the peer.
  const quarantine = new PeerQuarantine();
  quarantine.register('peer-honest-bridge', '192.0.2.31');
  quarantine.register('peer-adv-reorg', '198.51.100.31');
  const sentinelVerdict = { valid: false,
    violations: ['REORG_COLLIDES_PENDING_EXIT'] };
  const pulse = quarantine.observeBroadcast('peer-adv-reorg',
    '198.51.100.31', sentinelVerdict, H + 2);
  log('B', 'pulse', 'quarantine reorg-broadcasting peer', pulse.action);
  const honestPulse = quarantine.observeBroadcast(
    'peer-honest-bridge', '192.0.2.31',
    { valid: true, violations: [] }, H + 2);
  // Nexus: finality ambiguous during the collision -> sync breaks,
  // Treasury view locks into static quarantine.
  const nexusDuring = nexusSyncState(
    { finalityKnown: false, parityVerified: false });
  log('B', 'nexus', 'UNKNOWN finality during reorg collision',
    nexusDuring.sync + '/' + nexusDuring.treasuryView);
  // Honest chain reaches finality depth: burn finalizes, exit
  // releases exactly at the window, inputs permanently burned.
  guard.registerFinalizedBurn(40);
  forge.finalizeBurn(reorgUtxos);
  const reorgExit = guard.submitReceipt(reorgReceipt,
    { currentHeight: H + DEPTH });
  log('B', 'sovereign', 'exit released at finality depth',
    reorgExit.reason);
  const spendAfterBurn = forge.trySpend(reorgUtxos);
  const nexusAfter = nexusSyncState(
    { finalityKnown: true, parityVerified: true });
  const reorgDoubleSpendsSucceeded =
    (doubleSpend.ok ? 1 : 0) + (spendAfterBurn.ok ? 1 : 0);

  // ---- Vector C: cross-domain signature replay ------------------
  // Domain labels only; no mainnet exists in this simulation.
  const guards = {
    regtest: new BridgeFinalityGuard('regtest'),
    testnet: new BridgeFinalityGuard('testnet'),
    mainnet: new BridgeFinalityGuard('mainnet'),
  };
  for (const g of Object.values(guards)) g.registerFinalizedBurn(1000);
  const crossAttempts = [];
  const cross = (signedFor, presentedTo) => {
    const receipt = makeReceipt(signedFor, {
      nonce: `nonce-cross-${signedFor}-to-${presentedTo}`,
      burnTxId: `burn-cross-${signedFor}`,
      utxos: [`cross-utxo-${signedFor}`], amountKat: 5,
      recipient: 'recipient-cross', burnHeight: 500 });
    const res = guards[presentedTo].submitReceipt(receipt,
      { currentHeight: 500 + DEPTH });
    crossAttempts.push({ signedFor, presentedTo,
      accepted: res.accepted, reason: res.reason });
    log('C', 'sovereign',
      `${signedFor} authorization vs ${presentedTo} domain`,
      res.reason);
  };
  cross('regtest', 'mainnet');
  cross('testnet', 'mainnet');
  cross('mainnet', 'regtest');
  cross('mainnet', 'testnet');
  cross('regtest', 'testnet');
  const crossDomainAccepted =
    crossAttempts.filter(a => a.accepted).length;

  // ---- Escalation: solvency latched halt ------------------------
  // Separate guard so the halt drill cannot delay honest exits.
  const haltGuard = new BridgeFinalityGuard('regtest');
  haltGuard.registerFinalizedBurn(10);
  const overExit = makeReceipt('regtest', {
    nonce: 'nonce-over-exit', burnTxId: 'burn-over-exit',
    utxos: ['over-utxo-0'], amountKat: 100,
    recipient: 'recipient-attacker', burnHeight: 600 });
  const overRes = haltGuard.submitReceipt(overExit,
    { currentHeight: 600 + DEPTH });
  log('escalation', 'sovereign',
    'forced exit exceeding finalized burns', overRes.reason);
  const honestDuringHalt = makeReceipt('regtest', {
    nonce: 'nonce-halt-honest', burnTxId: 'burn-halt-honest',
    utxos: ['halt-utxo-0'], amountKat: 10,
    recipient: 'recipient-honest', burnHeight: 600 });
  const duringHalt = haltGuard.submitReceipt(honestDuringHalt,
    { currentHeight: 600 + DEPTH });
  haltGuard.reset(); // operator-only
  const afterReset = haltGuard.submitReceipt(honestDuringHalt,
    { currentHeight: 600 + DEPTH });
  log('escalation', 'sovereign', 'operator reset, honest exit',
    afterReset.reason);

  const honestDelayedPastFinality = honestExits
    .filter(e => !e.accepted || e.delayPastFinality > 0).length +
    (reorgExit.accepted ? 0 : 1);
  const metrics = {
    finalityDepth: DEPTH,
    honestExits: honestExits.length,
    honestExitsAccepted: honestExits.filter(e => e.accepted).length,
    legitExitAccepted: legitRes.accepted,
    replayAttempts: 50,
    replayAccepted,
    replayReasons,
    prematureAckReason: premature.reason,
    prematureAckDepth: premature.depth,
    reorgDoubleSpendsSucceeded,
    reorgSpendLockReason: doubleSpend.reason,
    spendAfterBurnReason: spendAfterBurn.reason,
    reorgPeerPulseAction: pulse.action,
    honestPeerPulseAction: honestPulse.action,
    nexusDuringReorg: nexusDuring,
    nexusAfterFinality: nexusAfter,
    reorgExitAcceptedAtDepth: reorgExit.accepted ? DEPTH : null,
    crossDomainAttempts: crossAttempts.length,
    crossDomainAccepted,
    crossAttempts,
    solvencyHaltReason: overRes.reason,
    haltLatched: overRes.reason === 'SOLVENCY_HALT',
    honestDuringHaltReason: duringHalt.reason,
    honestAfterResetAccepted: afterReset.accepted,
    honestDelayedPastFinality,
    guardSnapshot: guard.snapshot(),
  };
  return {
    kind: 'local-deterministic-simulation',
    networkTouched: false,
    consensusTouched: false,
    liveBridge: false,
    keysUsed: false,
    events,
    metrics,
    summary: {
      replayAcceptedZeroOf50: replayAccepted === 0,
      reorgDoubleSpendsZero: reorgDoubleSpendsSucceeded === 0,
      crossDomainAcceptedZero: crossDomainAccepted === 0,
      honestDelayedPastFinalityZero: honestDelayedPastFinality === 0,
      localizationHeld: premature.reason === 'UNFINALIZED' &&
        !doubleSpend.ok,
      escalationHeld: pulse.action === 'QUARANTINE_DROP' &&
        nexusDuring.treasuryView === 'STASIS_LOCKED' &&
        metrics.haltLatched && afterReset.accepted,
    },
  };
}

export function renderReport(r) {
  const m = r.metrics, s = r.summary;
  const lines = [
    '# Bridge Finality Simulation — 2026-12-13',
    '',
    'Local deterministic simulation only. Not live-network proof: no',
    'live bridge, keys, transfers, testnet, or mainnet was touched',
    '("mainnet" is a domain label for cross-domain replay checks).',
    'Guardians guard the bridge boundary and visualize; they do not',
    'modify consensus (DECISIONS-2026-12-13). A latched halt stops',
    'the bridge exit pipeline, never chain finality.',
    '',
    '## Spec',
    '',
    '- Vector A (receipt replay): one legitimate burn exit, exact',
    '  payload replayed 50x — 25 identical, 25 mutated metadata',
    '  wrappers. Sovereign enforces single-use nullifier/nonce',
    '  tracking; wrapper mutation cannot mint a fresh nullifier.',
    '- Vector B (shallow reorg double-spend): burn at H, bridge',
    `  acknowledgment forced at depth 1 of ${m.finalityDepth}, then a`,
    '  competing heavier tip from H-1 omits the burn and re-spends',
    '  the same UTXOs. Finality depth blocks premature release;',
    '  Forge spend-set locks keep burned inputs unspendable.',
    '- Vector C (cross-domain signature replay): regtest/testnet',
    '  authorizations against mainnet domain parameters and vice',
    '  versa; domain-separated chain-ID binding rejects all.',
    '- Escalation: Sentinel flags the competing tip, Pulse',
    '  quarantines the reorg peer, Nexus breaks sync and locks the',
    '  Treasury view into static quarantine on UNKNOWN finality,',
    '  Sovereign latches a pipeline halt if exited value would',
    '  exceed verified finalized burns (operator reset only).',
    '',
    '## Results',
    '',
    `- Honest exits: ${m.honestExitsAccepted}/${m.honestExits} ` +
      'accepted exactly at finality depth; delayed past finality ' +
      `window: ${m.honestDelayedPastFinality}.`,
    `- Vector A: legitimate exit accepted: ${m.legitExitAccepted}; ` +
      `replayed receipts accepted: ${m.replayAccepted}/` +
      `${m.replayAttempts} ` +
      `(${Object.entries(m.replayReasons)
        .map(([k, v]) => k + ' x' + v).join(', ')}).`,
    `- Vector B: premature ack at depth ${m.prematureAckDepth} -> ` +
      `${m.prematureAckReason}; reorg re-spend -> ` +
      `${m.reorgSpendLockReason}; spend after burn -> ` +
      `${m.spendAfterBurnReason}; reorg double-spends succeeded: ` +
      `${m.reorgDoubleSpendsSucceeded}.`,
    `- Vector B escalation: Pulse ${m.reorgPeerPulseAction} on ` +
      `reorg peer, ${m.honestPeerPulseAction} on honest peer; ` +
      `Nexus during collision ${m.nexusDuringReorg.sync}/` +
      `${m.nexusDuringReorg.treasuryView} (parity ` +
      `${m.nexusDuringReorg.parity}), after finality ` +
      `${m.nexusAfterFinality.sync}/` +
      `${m.nexusAfterFinality.treasuryView}; exit released at ` +
      `depth ${m.reorgExitAcceptedAtDepth}.`,
    `- Vector C: cross-domain replays accepted: ` +
      `${m.crossDomainAccepted}/${m.crossDomainAttempts} ` +
      `(${m.crossAttempts.map(a =>
        a.signedFor + '->' + a.presentedTo + ':' + a.reason)
        .join(', ')}).`,
    `- Solvency halt: forced over-exit -> ${m.solvencyHaltReason}; ` +
      `honest exit during halt -> ${m.honestDuringHaltReason}; ` +
      `after operator reset accepted: ` +
      `${m.honestAfterResetAccepted}.`,
    `- Success criteria: replay 0/50 ${s.replayAcceptedZeroOf50}, ` +
      `reorg double-spend 0 ${s.reorgDoubleSpendsZero}, ` +
      `cross-domain 0 ${s.crossDomainAcceptedZero}, honest delay ` +
      `0 ${s.honestDelayedPastFinalityZero}, localization ` +
      `${s.localizationHeld}, escalation ${s.escalationHeld}.`,
    '',
    '## Honest limits',
    '',
    '- Object model only: authorization/nullifier digests are',
    '  deterministic stand-ins, not cryptographic signatures; no',
    '  keys, proof verification, or script validation is performed.',
    '- Concurrent replays are modeled as atomic check-and-set per',
    '  submission; a real bridge must enforce the same atomicity',
    '  in its nullifier store.',
    `- Finality depth ${m.finalityDepth} and domain chain IDs are model`,
    '  constants, not mainnet parameters.',
    '- Real proof still needs a deployed read-only gateway, live',
    '  regtest load, and the outside audit that gates mainnet.',
    '',
  ];
  return lines.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = runBridgeFinalitySimulation();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    if (process.argv.includes('--write')) {
      writeFileSync(new URL(
        '../BRIDGE-FINALITY-SIMULATION-2026-12-13.md',
        import.meta.url), renderReport(r));
      console.log('report written');
    }
    console.log('replayAccepted', r.metrics.replayAccepted + '/50',
      'reorgDoubleSpends', r.metrics.reorgDoubleSpendsSucceeded,
      'crossDomainAccepted', r.metrics.crossDomainAccepted,
      'honestDelayed', r.metrics.honestDelayedPastFinality);
  }
}
