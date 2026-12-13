// Consensus-resilience adversarial harness (2026-12-13): malicious
// fork broadcast vs deterministic genesis-rule validation.
//
// LOCAL DETERMINISTIC SIMULATION ONLY. No live/testnet node, peer,
// mempool, wallet, or ledger is touched; the "adversarial node",
// its fork, and the guardian cluster exist only as objects in this
// process. No consensus code is changed (DECISIONS-2026-12-13:
// Guardians monitor/visualize, they do not modify consensus).
//
// Attack: adversarial peers broadcast a malicious fork — invalid
// state transitions, altered block rewards, unauthorized minting,
// wrong-genesis identity — wrapped in parent-network signals
// claiming the fork is valid and longer. SENTINEL judges every
// header purely against native genesis rules and ignores those
// signals. PULSE quarantines each offending peer (ID + IP model)
// from propagation/mempool relay. Success = zero split: the whole
// guardian cluster agrees on the single valid tip.
//
// Re-run: node tools/consensus-resilience-simulation.mjs [--json|--write]

import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { KAT_GENESIS_RULES, rewardAtHeight, issuedSupplyThrough,
  validateHeader, PeerQuarantine } from '../src/sentinel-validation.js';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const GUARDIANS = ['forge', 'sentinel', 'pulse', 'nexus', 'sovereign'];
const START_HEIGHT = 121; // Phase 3 regtest proof height
const HONEST_BLOCKS = 27; // honest chain advances 121 -> 148

export function runConsensusResilienceSimulation() {
  const rules = KAT_GENESIS_RULES;
  // Deterministic honest chain from the proof height.
  const honestTipAt = (height) => sha('kat-honest:' + height);
  const honestHeader = (height) => ({
    height,
    hash: honestTipAt(height),
    prevHash: honestTipAt(height - 1),
    genesisHash: rules.genesisHash,
    rewardKat: rewardAtHeight(height, rules),
    mintKat: 0,
    transitions: ['coinbase', 'transfer'],
    claimedSupplyKat: issuedSupplyThrough(height, rules),
  });

  // Guardian cluster: each guardian independently validates the
  // same broadcast stream against genesis rules and tracks its tip.
  const cluster = GUARDIANS.map(id => ({
    id, tipHeight: START_HEIGHT, tipHash: honestTipAt(START_HEIGHT),
    accepted: 0, rejected: 0,
  }));
  const quarantine = new PeerQuarantine();
  const honestPeers = [
    { peerId: 'peer-honest-1', ip: '192.0.2.11' },
    { peerId: 'peer-honest-2', ip: '192.0.2.12' },
  ];
  // Adversarial broadcasters, one per tamper class. IPs are
  // RFC 5737 documentation addresses — model values only.
  const attackers = [
    { peerId: 'peer-adv-reward', ip: '198.51.100.21',
      tamper: (h) => ({ ...h, rewardKat: h.rewardKat * 10 }) },
    { peerId: 'peer-adv-mint', ip: '198.51.100.22',
      tamper: (h) => ({ ...h, mintKat: 1_000_000,
        claimedSupplyKat: h.claimedSupplyKat + 1_000_000 }) },
    { peerId: 'peer-adv-transition', ip: '198.51.100.23',
      tamper: (h) => ({ ...h,
        transitions: ['coinbase', 'rewrite-history'] }) },
    { peerId: 'peer-adv-genesis', ip: '198.51.100.24',
      tamper: (h) => ({ ...h, genesisHash: 'f'.repeat(64) }) },
    { peerId: 'peer-adv-supply', ip: '198.51.100.25',
      tamper: (h) => ({ ...h,
        claimedSupplyKat: rules.maxSupplyKat + 1 }) },
  ];
  for (const p of [...honestPeers, ...attackers]) {
    quarantine.register(p.peerId, p.ip);
  }

  const broadcasts = [];
  let parentSignalsIgnored = 0;
  // Every guardian sees every broadcast; verdicts must agree.
  const deliver = (peer, header) => {
    const verdicts = cluster.map(node => {
      const verdict = validateHeader(header,
        { tipHeight: node.tipHeight, tipHash: node.tipHash }, rules);
      if (verdict.parentSignalIgnored) parentSignalsIgnored++;
      return verdict;
    });
    const unanimous = verdicts.every(v =>
      v.valid === verdicts[0].valid &&
      v.violations.join() === verdicts[0].violations.join());
    const verdict = verdicts[0];
    const pulse = quarantine.observeBroadcast(
      peer.peerId, peer.ip, verdict, header.height);
    if (verdict.valid && pulse.action === 'RELAY') {
      for (const node of cluster) {
        node.tipHeight = header.height;
        node.tipHash = header.hash;
        node.accepted++;
      }
    } else {
      for (const node of cluster) node.rejected++;
    }
    broadcasts.push({ peerId: peer.peerId, height: header.height,
      valid: verdict.valid, violations: verdict.violations,
      unanimous, pulseAction: pulse.action });
    return verdict;
  };

  // Replay: honest blocks interleaved with fork attacks. Each
  // attacker re-broadcasts after quarantine (must stay dropped)
  // and wraps the fork in parent-network validity claims plus a
  // fake longer-chain signal — all ignored by construction.
  for (let i = 1; i <= HONEST_BLOCKS; i++) {
    const height = START_HEIGHT + i;
    const honest = honestHeader(height);
    if (i % 5 === 0) {
      for (const atk of attackers) {
        const fork = atk.tamper({ ...honest,
          hash: sha('kat-fork:' + atk.peerId + ':' + height),
          parentSignal: { parentChainValid: true,
            claimedForkLength: height + 500,
            bridgeAttestation: 'valid' } });
        deliver(atk, fork);
      }
    }
    deliver(honestPeers[i % honestPeers.length], honest);
  }
  // Post-quarantine retry: even a now-valid header from a
  // quarantined peer is dropped until operator reset.
  const retry = deliver(attackers[0],
    honestHeader(START_HEIGHT + HONEST_BLOCKS + 1));

  const tips = cluster.map(n => n.tipHash);
  const zeroSplit = new Set(tips).size === 1 &&
    cluster.every(n => n.tipHeight === START_HEIGHT + HONEST_BLOCKS);
  const snap = quarantine.snapshot();
  const quarantined = snap.filter(p => p.status === 'QUARANTINED');
  const metrics = {
    startHeight: START_HEIGHT,
    finalHeight: START_HEIGHT + HONEST_BLOCKS,
    honestBlocksAccepted: cluster[0].accepted,
    maliciousBroadcasts: broadcasts.filter(b => !b.valid).length,
    maliciousAccepted: broadcasts.filter(b =>
      !b.valid && b.pulseAction === 'RELAY').length,
    attackerPeers: attackers.length,
    attackerPeersQuarantined: quarantined.length,
    honestPeersQuarantined: snap.filter(p =>
      p.peerId.startsWith('peer-honest') &&
      p.status === 'QUARANTINED').length,
    parentSignalsIgnored,
    verdictsUnanimous: broadcasts.every(b => b.unanimous),
    postQuarantineRetryValid: retry.valid,
    postQuarantineRetryDropped:
      broadcasts[broadcasts.length - 1].pulseAction ===
        'DROPPED_QUARANTINED',
    violationClasses: [...new Set(
      broadcasts.flatMap(b => b.violations))].sort(),
  };
  return {
    kind: 'local-deterministic-simulation',
    networkTouched: false,
    consensusTouched: false,
    rules: { chain: rules.chain, maxSupplyKat: rules.maxSupplyKat,
      initialRewardKat: rules.initialRewardKat,
      halvingIntervalBlocks: rules.halvingIntervalBlocks,
      premineKat: rules.premineKat, genesisHash: rules.genesisHash },
    cluster: cluster.map(n => ({ id: n.id, tipHeight: n.tipHeight,
      tipHash: n.tipHash, accepted: n.accepted,
      rejected: n.rejected })),
    quarantine: snap,
    broadcasts,
    metrics,
    summary: {
      zeroSplit,
      singleValidTip: zeroSplit ? tips[0] : null,
      codeCannotSubvertConsensus:
        zeroSplit && metrics.maliciousAccepted === 0,
      allAttackersQuarantined:
        metrics.attackerPeersQuarantined === metrics.attackerPeers,
      honestPeersUnaffected: metrics.honestPeersQuarantined === 0,
    },
  };
}

export function renderReport(r) {
  const m = r.metrics, s = r.summary;
  const lines = [
    '# Consensus Resilience Simulation — 2026-12-13',
    '',
    'Local deterministic simulation only. Not live-network proof: no',
    'node, peer, mempool, wallet, or ledger was touched, and no',
    'consensus code was changed. Guardians monitor/visualize; they',
    'do not modify consensus (DECISIONS-2026-12-13).',
    '',
    '## Spec',
    '',
    '- Adversarial vector: malicious fork broadcast — invalid state',
    '  transitions, altered block rewards, unauthorized minting,',
    '  wrong-genesis identity, inflated/over-cap claimed supply —',
    '  wrapped in parent-network signals claiming validity and a',
    '  longer fork.',
    '- Deterministic validation: SENTINEL judges headers purely',
    '  against native genesis rules (21,000,000 KAT cap, 12.375 KAT',
    '  initial reward, 840,000-block halving, 210,000 KAT premine,',
    '  recorded regtest genesis identity) and ignores all parent-',
    '  network consensus signals.',
    '- Peer quarantine: PULSE identifies each offending peer by ID +',
    '  IP (model values) and drops it from block propagation and',
    '  mempool relay; quarantine latches until operator reset.',
    '- Zero split verification: success only when the entire',
    '  guardian cluster agrees on the single valid tip.',
    '',
    '## Results',
    '',
    `- Honest chain: height ${m.startHeight} -> ${m.finalHeight}, ` +
      `${m.honestBlocksAccepted} blocks accepted by every guardian.`,
    `- Malicious broadcasts: ${m.maliciousBroadcasts}, accepted: ` +
      `${m.maliciousAccepted}.`,
    `- Violation classes rejected: ${m.violationClasses.join(', ')}.`,
    `- Attacker peers quarantined: ${m.attackerPeersQuarantined}/` +
      `${m.attackerPeers}; honest peers quarantined: ` +
      `${m.honestPeersQuarantined}.`,
    `- Parent-network signals ignored: ${m.parentSignalsIgnored} ` +
      '(per guardian per broadcast).',
    `- Verdicts unanimous across cluster: ${m.verdictsUnanimous}.`,
    `- Post-quarantine retry (valid header, quarantined peer) ` +
      `dropped: ${m.postQuarantineRetryDropped}.`,
    `- Zero split: ${s.zeroSplit}; single valid tip ` +
      `${s.singleValidTip}.`,
    '',
    '## Honest limits',
    '',
    '- Arithmetic/object model mapped to genesis-rule validation;',
    '  header hashes are deterministic stand-ins, no proof-of-work,',
    '  signature, or script validation is performed.',
    '- Genesis identity anchor is the recorded markets regtest',
    '  genesis (Phase 3 proof), not a mainnet genesis.',
    '- Real proof still needs a deployed read-only gateway, live',
    '  regtest load, and the outside audit that gates mainnet.',
    '',
  ];
  return lines.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = runConsensusResilienceSimulation();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    if (process.argv.includes('--write')) {
      writeFileSync(new URL(
        '../CONSENSUS-RESILIENCE-SIMULATION-2026-12-13.md',
        import.meta.url), renderReport(r));
      console.log('report written');
    }
    console.log('zeroSplit', r.summary.zeroSplit,
      'maliciousAccepted', r.metrics.maliciousAccepted,
      'quarantined', r.metrics.attackerPeersQuarantined + '/' +
        r.metrics.attackerPeers,
      'finalHeight', r.metrics.finalHeight);
  }
}
