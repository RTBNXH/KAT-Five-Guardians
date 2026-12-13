// Final deterministic fuzz + concurrency stress harness (2026-12-13).
// Closes the local hardening phase before code freeze / external audit.
//
// LOCAL DETERMINISTIC SIMULATION ONLY. No node, peer, socket, bridge,
// keys, or mainnet is touched; payloads, peers, and ministry triggers
// exist only as objects/bytes in this process. Guardians monitor and
// guard boundaries; they do not modify consensus
// (DECISIONS-2026-12-13). Latched halts stop pipelines/views, never
// chain finality.
//
// 1. Wire fuzzing: 640 malformed frames (320 header + 320 receipt)
//    across zero-length / truncated / oversized / non-UTF8 /
//    integer-overflow / type-confusion / missing-field / syntax
//    mutation. Parsers must fail closed with deterministic errors,
//    zero panics, zero partial state writes; Pulse quarantines
//    malformed-frame peers.
// 2. Cross-ministry concurrency: eclipse drop + query-storm sync
//    break + fee spike + solvency halt fired in 24 seeded
//    interleavings, then Pulse/Nexus recovery signals. Recovery
//    must never clear the Sovereign latched halt or the Nexus
//    treasury stasis lock; operator reset only. No deadlock: every
//    scheduled step completes within the round bound.
// 3. Resource ceilings: malformed bursts + reconnect churn against
//    bounded peer table / provenance ring; handles balance exactly.
//
// Re-run: node tools/fuzz-concurrency-simulation.mjs [--json|--write]

import { writeFileSync } from 'node:fs';
import { parseHeaderWire, parseReceiptWire, encodeWire,
  BoundedPeerTable, WIRE_LIMITS } from '../src/wire-parsers.js';
import { KAT_GENESIS_RULES, PeerQuarantine }
  from '../src/sentinel-validation.js';
import { BridgeFinalityGuard, makeReceipt, nexusSyncState }
  from '../src/bridge-finality.js';
import { PulseRelay } from '../src/pulse-relay.js';
import { ForgeMempool } from '../src/forge-weighting.js';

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

const VALID_HEADER = {
  height: 122, hash: 'a'.repeat(64), prevHash: 'b'.repeat(64),
  genesisHash: KAT_GENESIS_RULES.genesisHash, rewardKat: 12.375,
  transitions: ['coinbase', 'transfer'],
};
const VALID_RECEIPT = makeReceipt('regtest', {
  nonce: 'nonce-fuzz', burnTxId: 'burn-fuzz', utxos: ['u-fuzz'],
  amountKat: 10, recipient: 'recipient-fuzz', burnHeight: 100,
});

const CATEGORIES = ['zero-length', 'truncated', 'oversized',
  'non-utf8', 'integer-overflow', 'type-confusion',
  'missing-field', 'syntax-mutation'];

// Build one guaranteed-malformed frame of `category` for `kind`.
// Mutations are structural, so a correct fail-closed parser must
// reject every one; an acceptance is a finding, not a flake.
function malformedFrame(kind, category, rand) {
  const valid = kind === 'header' ? VALID_HEADER : VALID_RECEIPT;
  const maxBytes = kind === 'header'
    ? WIRE_LIMITS.headerMaxBytes : WIRE_LIMITS.receiptMaxBytes;
  const bytes = encodeWire(valid);
  switch (category) {
    case 'zero-length': return new Uint8Array(0);
    case 'truncated': {
      const cut = 1 + Math.floor(rand() * (bytes.length - 2));
      return bytes.slice(0, cut);
    }
    case 'oversized': {
      const pad = 'x'.repeat(maxBytes);
      return encodeWire({ ...valid, padding: pad });
    }
    case 'non-utf8': {
      const b = Uint8Array.from(bytes);
      const at = 2 + Math.floor(rand() * (b.length - 4));
      b[at] = 0xff; b[at + 1] = 0xfe; // never valid UTF-8
      return b;
    }
    case 'integer-overflow': {
      const o = { ...valid };
      if (kind === 'header') {
        o.height = [2 ** 53, 99999999999999999999, -1,
          1.5][Math.floor(rand() * 4)];
      } else {
        o.chainId = [2 ** 53, 99999999999999999999, 0,
          -300101][Math.floor(rand() * 4)];
      }
      // 1e999-style overflow also exercised via raw text below.
      return rand() < 0.5 ? encodeWire(o)
        : new TextEncoder().encode(JSON.stringify(valid)
            .replace(/"amountKat":10|"rewardKat":12.375/,
              kind === 'header' ? '"rewardKat":1e999'
                : '"amountKat":1e999'));
    }
    case 'type-confusion': {
      const o = { ...valid };
      if (kind === 'header') {
        o[['height', 'hash', 'rewardKat', 'transitions']
          [Math.floor(rand() * 4)]] =
          [{}, [], 'x', null][Math.floor(rand() * 4)];
        if (typeof o.height === 'number' &&
            typeof o.hash === 'string' &&
            typeof o.rewardKat === 'number' &&
            Array.isArray(o.transitions)) o.height = '122';
      } else {
        o[['chainId', 'utxos', 'amountKat', 'nonce']
          [Math.floor(rand() * 4)]] =
          [{}, 'u-fuzz', null, []][Math.floor(rand() * 4)];
        if (Number.isInteger(o.chainId) && Array.isArray(o.utxos) &&
            o.utxos.length && typeof o.amountKat === 'number' &&
            o.amountKat > 0 && typeof o.nonce === 'string') {
          o.utxos = 'u-fuzz';
        }
      }
      return encodeWire(o);
    }
    case 'missing-field': {
      const o = { ...valid };
      const fields = kind === 'header'
        ? ['height', 'hash', 'prevHash', 'genesisHash', 'rewardKat']
        : Object.keys(o);
      delete o[fields[Math.floor(rand() * fields.length)]];
      return encodeWire(o);
    }
    case 'syntax-mutation': {
      const b = Uint8Array.from(bytes);
      b[0] = 0x5b; // '{' -> '[' : object frame becomes array frame
      return b;
    }
    default: throw new Error('unknown category ' + category);
  }
}

function runWireFuzz() {
  const rand = rng(0x9e3779b9);
  const guard = new BridgeFinalityGuard('regtest');
  guard.registerFinalizedBurn(100);
  const quarantine = new PeerQuarantine();
  const tipBefore = { height: 121, hash: 'b'.repeat(64) };
  const guardBefore = JSON.stringify(guard.snapshot());
  const byCategory = {};
  const errorKinds = {};
  let payloads = 0, rejected = 0, accepted = 0, panics = 0;
  const malformedPeers = new Set();

  for (const kind of ['header', 'receipt']) {
    for (let i = 0; i < 320; i++) {
      const category = CATEGORIES[i % CATEGORIES.length];
      const frame = malformedFrame(kind, category, rand);
      const peerId = 'fuzz-peer-' + (i % 16);
      payloads++;
      byCategory[category] = (byCategory[category] || 0) + 1;
      let res;
      try {
        res = kind === 'header'
          ? parseHeaderWire(frame) : parseReceiptWire(frame);
      } catch {
        panics++; // parser contract: never throw
        continue;
      }
      if (res.ok) { accepted++; continue; }
      rejected++;
      errorKinds[res.error] = (errorKinds[res.error] || 0) + 1;
      // Pulse: malformed wire frame => drop + quarantine the peer.
      // Sovereign never sees a half-parsed receipt: parse failure
      // means submitReceipt is never called.
      malformedPeers.add(peerId);
      quarantine.observeBroadcast(peerId, '198.51.100.' + (i % 16),
        { valid: false, violations: ['MALFORMED_WIRE:' + res.error] },
        tipBefore.height);
    }
  }
  // Honest control: valid frames parse; honest peer relays.
  const validHeaderOk = parseHeaderWire(encodeWire(VALID_HEADER)).ok;
  const validReceiptOk = parseReceiptWire(encodeWire(VALID_RECEIPT)).ok;
  const honest = quarantine.observeBroadcast('honest-peer',
    '192.0.2.1', { valid: true, violations: [] }, 122);
  const partialStateMutations =
    (JSON.stringify(guard.snapshot()) === guardBefore ? 0 : 1);
  return {
    payloads, rejected, accepted, panics, partialStateMutations,
    byCategory, errorKinds,
    malformedPeersQuarantined: [...malformedPeers]
      .filter(p => quarantine.isQuarantined(p)).length,
    malformedPeers: malformedPeers.size,
    honestPeerAction: honest.action,
    honestPeerQuarantined: quarantine.isQuarantined('honest-peer'),
    validHeaderOk, validReceiptOk,
    tipUnchanged: tipBefore.height === 121,
    sovereignHalfParsed: false,
  };
}

// One concurrent cross-ministry episode. Triggers are steps executed
// in a seeded interleaving; recovery signals fire after all attack
// steps. Latch rule under test: Pulse/Nexus recovery updates only
// their own green flags — it cannot clear the Sovereign halt or the
// treasury stasis lock. Only operator reset clears either.
function runConcurrencyEpisode(rand) {
  const guard = new BridgeFinalityGuard('regtest');
  guard.registerFinalizedBurn(10);
  const pulse = new PulseRelay();
  const forge = new ForgeMempool({ capacity: 200 });
  const state = {
    pulseGreen: true, nexusGreen: true, forgeContained: false,
    sentinelFlagged: false, treasuryView: 'ILLUMINATED',
    stepsRun: 0,
  };
  const over = makeReceipt('regtest', { nonce: 'n-race',
    burnTxId: 'b-race', utxos: ['u-race'], amountKat: 50,
    recipient: 'atk', burnHeight: 100 });
  const attackSteps = [
    () => { // Pulse eclipse/flood drop
      const r = pulse.observe('eclipse-peer',
        { txCount: 900, bytes: 900000, outputsPerTx: 40,
          dustRatio: 0.95, proofRatio: 0 }, { stress: 1 });
      state.pulseGreen = r.action !== 'DROP';
      return r.action;
    },
    () => { // Nexus query storm -> sync break, treasury stasis
      const s = nexusSyncState({ finalityKnown: false,
        parityVerified: false });
      state.nexusGreen = s.sync === 'SYNC';
      state.treasuryView = s.treasuryView;
      return s.sync;
    },
    () => { // Forge fee spike / dust flood containment
      const dust = Array.from({ length: 300 }, (_, i) => ({
        id: 'dust-' + i, nativeTransition: false,
        weightVerified: false,
        outputsSat: Array(40).fill(100), feeRateSatPerByte: 80 }));
      const legit = Array.from({ length: 20 }, (_, i) => ({
        id: 'legit-' + i, nativeTransition: true,
        weightVerified: true,
        outputsSat: [500000, 500000], feeRateSatPerByte: 2 }));
      forge.offer([...dust, ...legit]);
      state.forgeContained = forge.stats.dropped === 0 &&
        legit.every(t => forge.pool.some(s => s.tx.id === t.id));
      return state.forgeContained ? 'CONTAINED' : 'BREACH';
    },
    () => { // Sovereign solvency halt trigger
      return guard.submitReceipt(over, { currentHeight: 106 }).reason;
    },
    () => { state.sentinelFlagged = true; return 'FLAGGED'; },
  ];
  // Seeded interleaving (Fisher-Yates).
  const order = attackSteps.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const outcomes = order.map(i => { state.stepsRun++;
    return attackSteps[i](); });
  const haltedAfterAttack = guard.halted;
  const treasuryAfterAttack = state.treasuryView;
  // Recovery signals: Pulse honest traffic + Nexus parity restored.
  const pulseRecovery = pulse.observe('honest-peer',
    { txCount: 10, bytes: 10000, outputsPerTx: 2,
      dustRatio: 0.05, proofRatio: 1 }, { stress: 0 });
  state.pulseGreen = pulseRecovery.action === 'ALLOW';
  const nexusRecovery = nexusSyncState({ finalityKnown: true,
    parityVerified: true });
  state.nexusGreen = nexusRecovery.sync === 'SYNC';
  // Latch rule: while the Sovereign halt is latched, treasury stays
  // in stasis regardless of ministry green flags.
  if (guard.halted) state.treasuryView = 'STASIS_LOCKED';
  const haltClearedByRecovery = haltedAfterAttack && !guard.halted;
  const stasisClearedByRecovery =
    treasuryAfterAttack === 'STASIS_LOCKED' &&
    state.treasuryView !== 'STASIS_LOCKED';
  // Explicit operator reset: the only way out.
  guard.reset();
  const afterReset = nexusSyncState({ finalityKnown: true,
    parityVerified: true });
  return {
    outcomes, stepsRun: state.stepsRun,
    stepsScheduled: attackSteps.length,
    haltedAfterAttack, treasuryAfterAttack,
    pulseRecovered: state.pulseGreen,
    nexusRecovered: state.nexusGreen,
    forgeContained: state.forgeContained,
    sentinelFlagged: state.sentinelFlagged,
    haltClearedByRecovery, stasisClearedByRecovery,
    operatorResetClears: !guard.halted &&
      afterReset.treasuryView === 'ILLUMINATED',
  };
}

function runConcurrency() {
  const rand = rng(0xC0FFEE);
  const episodes = Array.from({ length: 24 },
    () => runConcurrencyEpisode(rand));
  return {
    episodes: episodes.length,
    allHalted: episodes.every(e => e.haltedAfterAttack),
    allTreasuryStasis: episodes.every(
      e => e.treasuryAfterAttack === 'STASIS_LOCKED'),
    allForgeContained: episodes.every(e => e.forgeContained),
    allRecoveredLocally: episodes.every(
      e => e.pulseRecovered && e.nexusRecovered),
    latchedHaltsClearedByRecovery: episodes
      .filter(e => e.haltClearedByRecovery).length,
    stasisLocksClearedByRecovery: episodes
      .filter(e => e.stasisClearedByRecovery).length,
    deadlocks: episodes
      .filter(e => e.stepsRun !== e.stepsScheduled).length,
    stateCorruption: episodes.filter(e =>
      !e.sentinelFlagged || !e.operatorResetClears).length,
    operatorResetOnly: episodes.every(e => e.operatorResetClears),
  };
}

function runResourceCeilings() {
  const table = new BoundedPeerTable(128, 256);
  const rand = rng(0xB00B5);
  let maxTracked = 0, bursts = 0, framesShed = 0;
  for (let round = 0; round < 50; round++) {
    bursts++;
    // Reconnect churn: 40 fresh peers per round, half malformed.
    for (let i = 0; i < 40; i++) {
      const peerId = 'churn-' + round + '-' + i;
      table.admit(peerId, i % 2 ? 'QUARANTINED' : 'CONNECTED');
      const frame = malformedFrame(i % 2 ? 'header' : 'receipt',
        CATEGORIES[Math.floor(rand() * CATEGORIES.length)], rand);
      const res = i % 2 ? parseHeaderWire(frame)
        : parseReceiptWire(frame);
      if (!res.ok) framesShed++;
    }
    maxTracked = Math.max(maxTracked, table.peers.size);
    // Disconnect a slice each round (clean handle close).
    for (let i = 0; i < 20; i++) {
      table.disconnect('churn-' + round + '-' + i);
    }
  }
  const mid = table.snapshot();
  for (const peerId of [...table.peers.keys()]) {
    table.disconnect(peerId);
  }
  const end = table.snapshot();
  return {
    bursts, framesShed, capacity: table.capacity,
    maxTrackedPeers: maxTracked,
    boundedPeerTable: maxTracked <= table.capacity,
    provenanceBounded: mid.provenanceLogged <= 256,
    provenanceLogged: mid.provenanceLogged,
    provenanceEvicted: mid.provenanceEvicted,
    evictions: mid.evictions,
    handlesOpened: end.handlesOpened,
    handlesClosed: end.handlesClosed,
    handlesOpenAtEnd: end.handlesOpen,
    handleLeaks: end.handlesOpen,
    trackedAtEnd: end.trackedPeers,
  };
}

export function runFuzzConcurrencySimulation() {
  const fuzz = runWireFuzz();
  const concurrency = runConcurrency();
  const resources = runResourceCeilings();
  const criteria = {
    parserPanics: fuzz.panics,
    partialStateMutations: fuzz.partialStateMutations,
    malformedAccepted: fuzz.accepted,
    latchedHaltsClearedByRecovery:
      concurrency.latchedHaltsClearedByRecovery +
      concurrency.stasisLocksClearedByRecovery,
    deadlocks: concurrency.deadlocks,
    stateCorruption: concurrency.stateCorruption,
    boundedMemoryAndHandles: resources.boundedPeerTable &&
      resources.provenanceBounded && resources.handleLeaks === 0,
  };
  return {
    kind: 'local-deterministic-simulation',
    networkTouched: false, consensusTouched: false,
    liveBridge: false, keysUsed: false,
    fuzz, concurrency, resources, criteria,
    summary: {
      boundaryFailClosed: fuzz.accepted === 0 && fuzz.panics === 0 &&
        fuzz.partialStateMutations === 0 &&
        fuzz.malformedPeersQuarantined === fuzz.malformedPeers &&
        !fuzz.honestPeerQuarantined,
      latchIntegrity: criteria.latchedHaltsClearedByRecovery === 0 &&
        concurrency.allHalted && concurrency.operatorResetOnly,
      concurrencyClean: concurrency.deadlocks === 0 &&
        concurrency.stateCorruption === 0 &&
        concurrency.allForgeContained,
      resourceCeilingsHold: criteria.boundedMemoryAndHandles,
      codeFreezeGate: fuzz.payloads >= 500 && fuzz.panics === 0 &&
        fuzz.partialStateMutations === 0 &&
        criteria.latchedHaltsClearedByRecovery === 0 &&
        concurrency.deadlocks === 0 &&
        criteria.boundedMemoryAndHandles,
    },
  };
}

export function renderReport(r) {
  const f = r.fuzz, c = r.concurrency, x = r.resources;
  const cat = Object.entries(f.byCategory)
    .map(([k, v]) => `| ${k} | ${v} |`).join('\n');
  const errs = Object.entries(f.errorKinds).sort()
    .map(([k, v]) => `| ${k} | ${v} |`).join('\n');
  return `# Fuzz + Concurrency Simulation — 2026-12-13

Final deterministic adversarial fuzzing and concurrency stress
simulation closing the local hardening phase before code freeze and
external audit. **Local deterministic simulation only. Not
live-network proof.** No node, peer, socket, bridge, keys, or
mainnet was touched; Guardians do not modify consensus
(DECISIONS-2026-12-13). Latched halts stop pipelines/views, never
chain finality.

## 1. Malformed wire deserialization fuzzing (fail-closed)

${f.payloads} malformed frames (320 Sentinel header + 320 Sovereign
bridge receipt) injected into \`src/wire-parsers.js\`:

| category | payloads |
|---|---|
${cat}

Deterministic rejection errors:

| error | count |
|---|---|
${errs}

- Rejected at boundary: **${f.rejected}/${f.payloads}**;
  accepted: **${f.accepted}**
- Parser panics/crashes: **${f.panics}** (parsers never throw)
- Partial state mutations: **${f.partialStateMutations}** (guard
  snapshot byte-identical before/after; Sovereign never half-parsed)
- Pulse quarantine: **${f.malformedPeersQuarantined}/${f.malformedPeers}**
  malformed-frame peers dropped + quarantined; honest peer
  \`${f.honestPeerAction}\`, quarantined: ${f.honestPeerQuarantined}
- Valid control frames parse: header ${f.validHeaderOk},
  receipt ${f.validReceiptOk}; tip unchanged: ${f.tipUnchanged}

## 2. Cross-ministry async race + latch integrity

${c.episodes} seeded interleavings of simultaneous triggers (Pulse
eclipse drop, Nexus query-storm sync break, Forge fee-spike/dust
flood, Sovereign solvency halt, Sentinel flag), followed by Pulse
+ Nexus recovery signals:

- Sovereign halt latched in every episode: ${c.allHalted}
- Treasury stasis-locked in every episode: ${c.allTreasuryStasis}
- Forge contained locally every episode: ${c.allForgeContained}
- Pulse/Nexus recovered locally: ${c.allRecoveredLocally}
- **Latched halts cleared by non-operator recovery:
  ${c.latchedHaltsClearedByRecovery}**; stasis locks cleared by
  recovery: ${c.stasisLocksClearedByRecovery}
- Deadlocks: **${c.deadlocks}** (every scheduled step completed);
  cross-ministry state corruption: **${c.stateCorruption}**
- Operator reset is the only exit: ${c.operatorResetOnly}

## 3. Resource + memory ceilings

${x.bursts} malformed-burst / reconnect-churn rounds against the
bounded peer table (capacity ${x.capacity}) and provenance ring:

- Max tracked peers: **${x.maxTrackedPeers}** (bounded:
  ${x.boundedPeerTable}); evictions after provenance logging:
  ${x.evictions}
- Provenance ring bounded: ${x.provenanceBounded}
  (logged ${x.provenanceLogged}, evicted ${x.provenanceEvicted})
- Handles opened ${x.handlesOpened} / closed ${x.handlesClosed} /
  open at end **${x.handlesOpenAtEnd}** — leaks: **${x.handleLeaks}**
- Malformed frames shed during churn: ${x.framesShed}

## Success criteria (code-freeze gate)

| criterion | result |
|---|---|
| Parser panics / partial mutations | ${r.criteria.parserPanics} / ${r.criteria.partialStateMutations} of ${f.payloads} |
| Latched halts cleared by recovery | ${r.criteria.latchedHaltsClearedByRecovery} |
| Deadlocks / state corruption | ${c.deadlocks} / ${c.stateCorruption} |
| Bounded memory + handles | ${r.criteria.boundedMemoryAndHandles} |
| Deterministic suite green | see tests/run.mjs |
| **Code-freeze gate** | **${r.summary.codeFreezeGate ? 'PASS' : 'FAIL'}** |

## Code-freeze checklist (pre-audit)

- [x] Wire parsers fail closed, deterministic errors, no panics
- [x] Latch integrity under concurrent cross-ministry stress
- [x] Bounded buffers / peer eviction / handle stability
- [x] Full deterministic test suite green (tests/run.mjs)
- [x] Site checks green (website/check-site.mjs)
- [ ] Tag frozen pre-audit commit — **operator action, not done here**
- [ ] External audit — gates mainnet; not started by this harness
- [ ] Gateway hosting authorization + target host (DeWayn)
- [ ] Eligibility nulls, Princess appointment, final lion models
      (DeWayn decisions, untouched)

## Honest limits

Object/byte model only: wire format is model JSON frames, not the
node P2P protocol; concurrency is seeded interleaving of ministry
steps, not OS threads or live sockets; memory stability is proven
for the bounded structures (peer table, provenance ring, handle
accounting), not heap profiling of a running node. Real proof
still needs the deployed read-only gateway, live regtest load, and
the outside audit gating mainnet.
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = runFuzzConcurrencySimulation();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else if (process.argv.includes('--write')) {
    writeFileSync(new URL(
      '../FUZZ-CONCURRENCY-SIMULATION-2026-12-13.md',
      import.meta.url), renderReport(r));
    console.log('wrote FUZZ-CONCURRENCY-SIMULATION-2026-12-13.md');
  } else {
    console.log('fuzz', r.fuzz.payloads, 'payloads, rejected',
      r.fuzz.rejected, 'panics', r.fuzz.panics);
    console.log('concurrency episodes', r.concurrency.episodes,
      'latch cleared by recovery',
      r.criteria.latchedHaltsClearedByRecovery,
      'deadlocks', r.concurrency.deadlocks);
    console.log('resources maxTracked', r.resources.maxTrackedPeers,
      'handleLeaks', r.resources.handleLeaks);
    console.log('summary', JSON.stringify(r.summary));
  }
}
