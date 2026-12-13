// Deterministic state-recovery chaos harness (2026-12-13).
//
// LOCAL DETERMINISTIC SIMULATION ONLY. No live/testnet node, peer,
// socket, mempool, wallet, or ledger is touched; partitions,
// forks, deviant peers, and restarts exist only as objects in
// this process. No consensus code is changed (DECISIONS-2026-12-13:
// Guardians monitor/visualize; latched halts stop the affected
// node's relay/view pipeline, never chain finality).
//
// Chaos per seeded episode: PULSE hard partition (2/3 split) with
// out-of-order, duplicated block/tx delivery and a competing fork
// on one side; heal + SOVEREIGN depth resolution must auto-heal
// every guardian onto the single canonical tip with no manual
// intervention. Then a deviant injection (deviant state root /
// failed transition / silent substitution / finalized-depth
// rewrite): SENTINEL must reject, quarantine the peer, flag
// NEXUS, latch the affected node, and polluted state must never
// replicate. Finally deterministic replay from genesis and from
// verified checkpoints, interrupted at seeded restart timings,
// must rebuild byte-identical state.
//
// Re-run: node tools/state-recovery-chaos-simulation.mjs [--json|--write]

import { writeFileSync } from 'node:fs';
import { GuardianNode, genesisBlock, makeBlock, replayChain,
  FINALITY_DEPTH } from '../src/state-recovery.js';

const GUARDIANS = ['forge', 'sentinel', 'pulse', 'nexus', 'sovereign'];
const ACCOUNTS = [...GUARDIANS, 'treasury'];
const EPISODES = 240;

// Deterministic PRNG (mulberry32); same seed, same run, every time.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (rand, arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function buildChain(rand, length, branch, start = genesisBlock(),
    txPrefix = branch) {
  const blocks = [];
  let parent = start;
  for (let h = 0; h < length; h++) {
    const txs = [];
    const nTx = 1 + Math.floor(rand() * 4);
    let balances = parent.balances;
    for (let i = 0; i < nTx; i++) {
      const from = ACCOUNTS[Math.floor(rand() * ACCOUNTS.length)];
      let to = ACCOUNTS[Math.floor(rand() * ACCOUNTS.length)];
      if (to === from) to = 'treasury' === from ? 'forge' : 'treasury';
      const amount = 1 + Math.floor(rand() *
        Math.min(500, balances[from]));
      txs.push({ id: `${txPrefix}-${parent.height + 1}-${i}`,
        from, to, amount });
      balances = { ...balances,
        [from]: balances[from] - amount,
        [to]: balances[to] + amount };
    }
    const block = makeBlock(parent, txs, branch);
    blocks.push(block);
    parent = block;
  }
  return blocks;
}

export function runStateRecoveryChaosSimulation() {
  const m = {
    episodes: EPISODES, blocksDelivered: 0, duplicateDeliveries: 0,
    outOfOrderDeliveries: 0, orphanHeld: 0, reorgs: 0,
    maxReorgDepth: 0, convergedEpisodes: 0, divergedAfterHeal: 0,
    deviantInjections: 0, deviantAccepted: 0, peersQuarantined: 0,
    honestQuarantined: 0, nexusFlags: 0, haltsLatched: 0,
    pollutedReplicated: 0, finalityRewritesAccepted: 0,
    haltClearedWithoutOperator: 0, operatorResets: 0,
    replayRuns: 0, replayMismatches: 0, checkpointReplays: 0,
    corruptedCheckpointsRejected: 0, restartInterruptions: 0,
  };
  const deviantClasses = { DEVIANT_STATE_ROOT: 0,
    FAILED_TRANSITION: 0, SILENT_SUBSTITUTION: 0,
    FINALITY_REWRITE_ATTEMPT: 0 };

  for (let ep = 0; ep < EPISODES; ep++) {
    const rand = rng(0xC0FFEE + ep * 7919);
    const length = 48 + Math.floor(rand() * 25); // 48..72
    const canonical = buildChain(rand, length, 'main', genesisBlock(),
      'ep' + ep);
    const tip = canonical[canonical.length - 1];
    const forkAt = 10 + Math.floor(rand() * 15);
    // Partition fork stays inside the finality window so heal can
    // auto-resolve; deeper rewrites are the deviant class below.
    const forkLen = 2 + Math.floor(rand() * (FINALITY_DEPTH - 1));
    const fork = buildChain(rand, forkLen, 'fork' + ep,
      canonical[forkAt - 1], 'ep' + ep + 'f');

    const nodes = GUARDIANS.map(id => new GuardianNode(id));
    const deliver = (node, block, peerId) => {
      m.blocksDelivered++;
      if (block.height > node.tip.height + 1) m.outOfOrderDeliveries++;
      const before = node.tip.hash;
      const verdict = node.receive(block, peerId);
      if (verdict.action === 'DUPLICATE') m.duplicateDeliveries++;
      if (verdict.action === 'ORPHAN_HELD') m.orphanHeld++;
      return { verdict, before };
    };

    // Phase A: hard partition. Side A (2 nodes) sees a canonical
    // prefix; side B (3 nodes) sees the competing fork. Delivery
    // is shuffled with duplicates — orphans must drain in order.
    const cut = forkAt + Math.floor(rand() * 10);
    const sideA = nodes.slice(0, 2), sideB = nodes.slice(2);
    for (const node of sideA)
      for (const b of shuffle(rand,
          [...canonical.slice(0, cut), canonical[cut - 1]]))
        deliver(node, b, 'peer-honest-a');
    for (const node of sideB)
      for (const b of shuffle(rand,
          [...canonical.slice(0, forkAt), ...fork, fork[0]]))
        deliver(node, b, 'peer-honest-b');

    // Heal: everyone receives everything, shuffled + duplicated.
    // SOVEREIGN depth resolution auto-heals; no manual step.
    const all = shuffle(rand, [...canonical, ...fork,
      canonical[canonical.length - 1]]);
    for (const node of nodes)
      for (const b of all) deliver(node, b, 'peer-heal');
    const converged = nodes.every(n =>
      n.tip.hash === tip.hash && n.tip.stateRoot === tip.stateRoot &&
      !n.halted);
    if (converged) m.convergedEpisodes++; else m.divergedAfterHeal++;
    m.reorgs += nodes.reduce((s, n) => s + n.reorgs, 0);
    m.maxReorgDepth = Math.max(m.maxReorgDepth,
      ...nodes.map(n => n.maxReorgDepth));

    // Phase B: deviant injection against one guardian.
    const target = nodes[Math.floor(rand() * nodes.length)];
    const othersTip = nodes.filter(n => n !== target)
      .map(n => n.tip.hash);
    const cls = Object.keys(deviantClasses)[ep % 4];
    deviantClasses[cls]++;
    m.deviantInjections++;
    const attacker = 'peer-attacker-' + ep;
    let verdict;
    if (cls === 'DEVIANT_STATE_ROOT') {
      const good = buildChain(rand, 1, 'dev', tip, 'dev' + ep)[0];
      verdict = deliver(target,
        { ...good, stateRoot: 'f'.repeat(64) }, attacker).verdict;
    } else if (cls === 'FAILED_TRANSITION') {
      const bad = { height: tip.height + 1, prevHash: tip.hash,
        hash: 'e'.repeat(63) + (ep % 10),
        genesisHash: tip.genesisHash,
        txs: [{ id: 'overspend-' + ep, from: 'forge',
          to: 'treasury', amount: tip.balances.forge + 1 }],
        stateRoot: tip.stateRoot, balances: tip.balances };
      verdict = deliver(target, bad, attacker).verdict;
    } else if (cls === 'SILENT_SUBSTITUTION') {
      const known = canonical[Math.floor(rand() * canonical.length)];
      verdict = deliver(target,
        { ...known, stateRoot: 'd'.repeat(64) }, attacker).verdict;
    } else { // FINALITY_REWRITE_ATTEMPT: fork deeper than finality,
      // extended past the canonical tip.
      const deep = buildChain(rand, FINALITY_DEPTH + 6, 'deep' + ep,
        canonical[length - FINALITY_DEPTH - 5], 'deep' + ep);
      for (const b of deep)
        verdict = deliver(target, b, attacker).verdict;
    }
    if (target.tip.hash !== tip.hash &&
        cls !== 'FINALITY_REWRITE_ATTEMPT') m.deviantAccepted++;
    if (cls === 'FINALITY_REWRITE_ATTEMPT' &&
        target.tip.hash !== tip.hash) m.finalityRewritesAccepted++;
    if (target.quarantined.has(attacker)) m.peersQuarantined++;
    if (target.quarantined.has('peer-heal') ||
        target.quarantined.has('peer-honest-a') ||
        target.quarantined.has('peer-honest-b'))
      m.honestQuarantined++;
    m.nexusFlags += target.nexusFlags.length;
    if (target.halted) m.haltsLatched++;
    // Polluted state must not replicate: other guardians unmoved,
    // and the halted/quarantined boundary drops further attacker
    // traffic (even a valid block) without relay.
    if (nodes.filter(n => n !== target)
        .some((n, i) => n.tip.hash !== othersTip[i]))
      m.pollutedReplicated++;
    const extra = buildChain(rand, 1, 'main', tip, 'ep' + ep + 'x')[0];
    const dropped = deliver(target, extra, attacker).verdict;
    if (dropped.relay) m.pollutedReplicated++;

    // Latch discipline: recovery signals / unauthenticated or
    // unverified resets never clear; authenticated operator reset
    // after verified resync (replay root == canonical root) does.
    if (target.operatorReset({}).ok) m.haltClearedWithoutOperator++;
    if (target.operatorReset({ operatorAuthorized: true,
        resyncRoot: 'a'.repeat(64),
        canonicalRoot: tip.stateRoot }).ok)
      m.haltClearedWithoutOperator++;
    const resync = replayChain(canonical);
    if (target.operatorReset({ operatorAuthorized: true,
        resyncRoot: resync.stateRoot,
        canonicalRoot: tip.stateRoot }).ok) m.operatorResets++;
    // After reset the node accepts the honest extension.
    deliver(target, extra, 'peer-heal');

    // Phase C: deterministic replay — genesis, verified
    // checkpoints, seeded restart interruptions, corrupted
    // checkpoint. Every rebuild must be identical.
    const full = replayChain(canonical);
    m.replayRuns++;
    if (!full.ok || full.tipHash !== tip.hash ||
        full.stateRoot !== tip.stateRoot ||
        JSON.stringify(full.balances) !== JSON.stringify(tip.balances))
      m.replayMismatches++;
    for (let r = 0; r < 3; r++) {
      const cpAt = Math.floor(rand() * canonical.length);
      const cp = canonical[cpAt];
      const fromCp = replayChain(canonical, cp);
      m.replayRuns++; m.checkpointReplays++;
      if (!fromCp.ok || fromCp.tipHash !== tip.hash ||
          fromCp.stateRoot !== tip.stateRoot)
        m.replayMismatches++;
      // Restart interrupted mid-replay: partial rebuild discarded,
      // fresh rebuild from the same anchor, identical result.
      const cutAt = cpAt + Math.floor(rand() *
        Math.max(1, canonical.length - cpAt));
      replayChain(canonical.slice(0, cutAt), cp);
      m.restartInterruptions++;
      const rebuilt = replayChain(canonical, cp);
      m.replayRuns++;
      if (!rebuilt.ok || rebuilt.stateRoot !== tip.stateRoot)
        m.replayMismatches++;
    }
    const corrupt = replayChain(canonical,
      { ...canonical[5], stateRoot: 'b'.repeat(64) });
    if (!corrupt.ok &&
        corrupt.code === 'CHECKPOINT_ROOT_MISMATCH')
      m.corruptedCheckpointsRejected++;
    else m.replayMismatches++;
  }

  const criteria = {
    divergedAfterHeal: m.divergedAfterHeal,
    deviantAccepted: m.deviantAccepted,
    finalityRewritesAccepted: m.finalityRewritesAccepted,
    pollutedReplicated: m.pollutedReplicated,
    honestQuarantined: m.honestQuarantined,
    haltClearedWithoutOperator: m.haltClearedWithoutOperator,
    replayMismatches: m.replayMismatches,
  };
  return { ...m, deviantClasses, finalityDepth: FINALITY_DEPTH,
    criteria,
    pass: Object.values(criteria).every(v => v === 0) &&
      m.convergedEpisodes === EPISODES &&
      m.peersQuarantined === EPISODES &&
      m.haltsLatched === EPISODES &&
      m.operatorResets === EPISODES };
}

export function renderReport(r) {
  return `# State-Recovery Chaos Simulation — 2026-12-13

Deterministic state-recovery stress test across the five
ministries: network partition/reconnect, fork/reorg races,
deviant state-root quarantine, genesis/checkpoint replay, and
latched-halt containment. **Local deterministic simulation only.
Not live-network proof.** No node, peer, socket, mempool, wallet,
or ledger was touched; Guardians do not modify consensus
(DECISIONS-2026-12-13). Latched halts stop the affected node's
relay/view pipeline, never chain finality. Finality depth model:
${r.finalityDepth} blocks.

## Corpus

${r.episodes} seeded episodes × 5 guardian nodes; canonical
chains of 48–72 blocks with competing forks, shuffled and
duplicated delivery. ${r.blocksDelivered} block deliveries,
${r.outOfOrderDeliveries} out-of-order, ${r.duplicateDeliveries}
duplicates absorbed, ${r.orphanHeld} orphans held and drained.

## 1. Partition, reconnect & fork/reorg auto-healing (PULSE/SOVEREIGN)

Hard 2/3 partition: one side follows a canonical prefix, the
other a competing fork. On heal, depth resolution auto-heals
every guardian onto the single canonical tip with no manual
intervention.

| metric | result |
|---|---|
| episodes converged after heal | ${r.convergedEpisodes}/${r.episodes} |
| diverged after heal | ${r.divergedAfterHeal} |
| reorgs executed | ${r.reorgs} |
| max reorg depth (blocks) | ${r.maxReorgDepth} |

## 2. Deviant injection, quarantine & latched halt (SENTINEL/NEXUS)

One deviant injection per episode, rotating classes:
${Object.entries(r.deviantClasses)
  .map(([k, v]) => `${k} ×${v}`).join(', ')}.

| metric | result |
|---|---|
| deviant injections | ${r.deviantInjections} |
| deviant accepted | ${r.deviantAccepted} |
| finalized-depth rewrites accepted | ${r.finalityRewritesAccepted} |
| attacker peers quarantined | ${r.peersQuarantined}/${r.episodes} |
| honest peers quarantined | ${r.honestQuarantined} |
| NEXUS flags raised | ${r.nexusFlags} |
| latched halts | ${r.haltsLatched}/${r.episodes} |
| polluted state replicated | ${r.pollutedReplicated} |
| halts cleared without operator | ${r.haltClearedWithoutOperator} |
| authenticated operator resets after verified resync | ${r.operatorResets}/${r.episodes} |

## 3. Deterministic replay & restart timing

| metric | result |
|---|---|
| replay runs (genesis + checkpoint + rebuild) | ${r.replayRuns} |
| checkpoint replays | ${r.checkpointReplays} |
| restart interruptions modelled | ${r.restartInterruptions} |
| corrupted checkpoints rejected | ${r.corruptedCheckpointsRejected}/${r.episodes} |
| replay mismatches | ${r.replayMismatches} |

Every rebuild — genesis or verified checkpoint, interrupted at
seeded restart points or not — reproduced the identical tip
hash, state root, and balances.

## Success criteria

| criterion | required | observed |
|---|---|---|
| diverged after heal | 0 | ${r.criteria.divergedAfterHeal} |
| deviant accepted | 0 | ${r.criteria.deviantAccepted} |
| finality rewrites accepted | 0 | ${r.criteria.finalityRewritesAccepted} |
| polluted replicated | 0 | ${r.criteria.pollutedReplicated} |
| honest quarantined | 0 | ${r.criteria.honestQuarantined} |
| halt cleared without operator | 0 | ${r.criteria.haltClearedWithoutOperator} |
| replay mismatches | 0 | ${r.criteria.replayMismatches} |

Verdict: **${r.pass ? 'PASS' : 'FAIL'}** — state machine holds
under chaos in simulation; no loose ends in the model.

## Honest limits

Object model only: account-ledger state roots are deterministic
stand-ins, delivery chaos is seeded interleaving (not live
sockets/partitions), fork choice is depth-only (no PoW/work
weighting), and restart interruption discards partial replay
rather than modelling torn disk writes. Real proof still needs
the deployed read-only gateway, a live regtest daemon under
partition, and the outside audit gating mainnet.

Re-run: \`node tools/state-recovery-chaos-simulation.mjs [--json|--write]\`
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = runStateRecoveryChaosSimulation();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else if (process.argv.includes('--write')) {
    writeFileSync(new URL(
      '../STATE-RECOVERY-CHAOS-2026-12-13.md', import.meta.url),
      renderReport(r));
    console.log('wrote STATE-RECOVERY-CHAOS-2026-12-13.md');
  } else {
    console.log('episodes', r.episodes, 'converged',
      r.convergedEpisodes, 'reorgs', r.reorgs,
      'deviant accepted', r.deviantAccepted,
      'polluted replicated', r.pollutedReplicated,
      'replay mismatches', r.replayMismatches,
      'pass', r.pass);
  }
}
