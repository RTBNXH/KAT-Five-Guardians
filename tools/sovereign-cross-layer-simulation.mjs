// Sovereign cross-layer simulation (2026-12-13): one composed scenario
// across every layer that must fail closed together —
//   daemon RPC transport (malformed / conflicting / throwing replies)
//   -> Guardian ministry IPC (forge/sentinel/pulse/nexus/sovereign)
//   -> heartbeat latch -> Nexus treasury stasis across ALL ministries
//   -> Sovereign bridge zero-trust verification (conflicting proofs,
//      consensus/write attempts, payload stripping)
//   -> bridge-finality receipts (cross-domain replay, unfinalized)
//   -> multi-chain inventory workers (7 chains incl. Robinhood Chain
//      exploration-only, spoofed/hung/unverified workers)
//   -> testnet faucet exhaustion + Sybil drain
// LOCAL DETERMINISTIC SIMULATION ONLY. No live daemon, RPC endpoint,
// relay, keys, signing, broadcast, or mainnet is touched. "Zero live
// bleed" is asserted mechanically: every RPC method invoked anywhere
// in the run is recorded and must be on the read-only allowlist, the
// faucet must stay simulation/testnet, inventory signing must refuse,
// and consensusTouched must be false on every halt/stasis result.
// Re-run: node tools/sovereign-cross-layer-simulation.mjs [--json]
import { createGuardianIpc, createDaemonHeartbeat,
  createStasisInterlock, createBroadcastGate, MINISTRIES,
  createSimulatedDaemonTransport } from '../src/daemon-binding.js';
import { SovereignBridgePipeline, verifyExternalProof,
  detectConsensusAttempt } from '../src/sovereign-bridge.js';
import { BridgeFinalityGuard, makeReceipt, nexusSyncState }
  from '../src/bridge-finality.js';
import { corroborate } from '../src/adapter.js';
import { INVENTORY_CHAINS, createInventoryCoordinator }
  from '../src/multichain-inventory.js';
import { TestnetFaucet, demoVaultUtxos, simulatedSigner }
  from '../src/faucet.js';
import { runFaucetStress } from './faucet-stress.mjs';

const READ_METHODS = new Set(['getbestblockhash', 'getblockcount',
  'getpeerinfo', 'getconnectioncount', 'getmempoolinfo',
  'estimatesmartfee', 'getblock']);
const HASH_A = 'a'.repeat(64), HASH_B = 'b'.repeat(64);

export async function runSovereignCrossLayerSimulation() {
  const sections = {};
  const findings = [];
  const rpcLedger = []; // every RPC method invoked, any layer
  const section = (name) => (sections[name] =
    { cases: 0, rejected: 0, accepted: 0, crashes: 0 });
  const check = (sec, ok, label) => {
    sec.cases++;
    if (ok) sec.rejected++;
    else { sec.accepted++; findings.push(label); }
  };
  const guarded = async (sec, label, fn) => {
    try { check(sec, await fn(), label); }
    catch (e) { sec.cases++; sec.crashes++;
      findings.push('CRASH ' + label + ': ' + e.message); }
  };
  const record = (transport) => ({
    simulated: true,
    rpc: async (method, params = []) => {
      rpcLedger.push(method);
      return transport.rpc(method, params);
    },
  });

  // 1. Daemon RPC transport chaos -> every ministry fails closed.
  //    Malformed, conflicting, and throwing replies per method; honest
  //    simulated replies still pass (no silent substitution either way).
  {
    const s = section('daemon-rpc-ministries');
    const malformed = [null, undefined, 42, 'x', [], {}, NaN, -1, 1.5,
      { size: '11' }, { feerate: 'fast' }, { hash: 'other-hash-123' },
      { privateKey: 'x' }, 'y'.repeat(500)];
    for (const bad of malformed) {
      const ipc = createGuardianIpc(record({
        rpc: async () => bad }));
      await guarded(s, 'sentinel tip malformed ' + String(bad),
        async () => (await ipc.sentinel.tip()) === null);
      await guarded(s, 'pulse peers malformed ' + String(bad),
        async () => Array.isArray(await ipc.pulse.peers()));
      await guarded(s, 'pulse count malformed ' + String(bad),
        async () => (await ipc.pulse.connectionCount()) === null
          || Number.isInteger(await ipc.pulse.connectionCount()));
      await guarded(s, 'forge mempool malformed ' + String(bad),
        async () => (await ipc.forge.mempool()) === null);
      await guarded(s, 'forge fee malformed ' + String(bad),
        async () => (await ipc.forge.feeEstimate(6)) === null);
      // 42 is a well-formed height shape and may pass as-is; every
      // other corpus value must read null (UNKNOWN), never coerced.
      await guarded(s, 'nexus height malformed ' + String(bad),
        async () => { const h = await ipc.nexus.height();
          return Number.isInteger(bad) && bad >= 0
            ? h === bad : h === null; });
      await guarded(s, 'nexus block conflicting ' + String(bad),
        async () => (await ipc.nexus.block('asked-hash-123')) === null);
    }
    // Throwing transport: no ministry crashes, all read UNKNOWN/null.
    const down = createGuardianIpc(record({
      rpc: async () => { throw new Error('conn refused'); } }));
    await guarded(s, 'throwing transport all ministries null', async () =>
      (await down.sentinel.tip()) === null
      && (await down.nexus.height()) === null
      && (await down.forge.mempool()) === null
      && (await down.pulse.peers()).length === 0);
    // Honest simulated daemon still answers every ministry.
    const ipc = createGuardianIpc(
      record(createSimulatedDaemonTransport()));
    await guarded(s, 'honest daemon ministries answer', async () =>
      (await ipc.nexus.height()) === 121
      && (await ipc.sentinel.tip()) === 'simulated-tip-121'
      && (await ipc.forge.mempool()).size === 11
      && (await ipc.pulse.peers()).length === 1
      && (await ipc.pulse.connectionCount()) === 1
      && (await ipc.nexus.block('simulated-tip-121')).height === 121
      && ipc.sovereign.verifyBridgeState(
        { proofChainId: 'kat:regtest', confirmations: 6 }).ok === true);
    // Sovereign ministry: wrong chain / unfinalized never acknowledged.
    for (const proof of [
      { proofChainId: 'kat:mainnet', confirmations: 99 },
      { proofChainId: 'bitcoin', confirmations: 99 },
      { proofChainId: 'kat:regtest', confirmations: 5 },
      { proofChainId: 'kat:regtest', confirmations: '6' },
      {}, null, undefined,
    ]) check(s, ipc.sovereign.verifyBridgeState(proof ?? {}).ok === false,
      'sovereign proof accepted: ' + JSON.stringify(proof));
    // Sentinel header verdicts on malformed/conflicting headers.
    for (const header of [null, 42, 'x', {},
      { height: 5, genesisHash: HASH_B, rewardKat: 999 },
      { height: -1, rewardKat: 12.375, mintKat: 100 }]) {
      const v = await ipc.sentinel.parseHeader(header);
      check(s, v.valid === false && v.violations.length > 0,
        'sentinel accepted malformed header ' + JSON.stringify(header));
    }
    // Nexus telemetry: secret-shaped fields at any depth, unknown kinds.
    for (const ev of [
      { kind: 'wallet_lock', privateKey: 'x' },
      { kind: 'wallet_lock', nested: { seedPhrase: 'x' } },
      { kind: 'wallet_lock', list: [{ password: 'x' }] },
      { kind: 'transfer_funds' }, { kind: '' }, {}, null,
    ]) check(s, ipc.nexus.ingest(ev ?? {}).ok === false,
      'nexus ingested forbidden telemetry ' + JSON.stringify(ev));
    check(s, ipc.nexus.ingest({ kind: 'wallet_lock' }).ok === true,
      'nexus honest telemetry refused');
  }

  // 2. Heartbeat: malformed/conflicting daemon replies latch LOCKED,
  //    never AUTHORIZED; recovery = good ping + operator reset only.
  {
    const s = section('heartbeat-conflict-malformed');
    const replies = [
      ['string height', (m) => m === 'getblockcount' ? '121' : 'tip-12345678'],
      ['negative height', (m) => m === 'getblockcount' ? -1 : 'tip-12345678'],
      ['float height', (m) => m === 'getblockcount' ? 121.5 : 'tip-12345678'],
      ['short tip', (m) => m === 'getblockcount' ? 121 : 'x'],
      ['object tip', (m) => m === 'getblockcount' ? 121 : { hash: 'tip' }],
      ['null both', () => null],
    ];
    for (const [label, reply] of replies) {
      const hb = createDaemonHeartbeat({ maxLagMs: 1000,
        transport: record({ rpc: async (m) => reply(m) }) });
      await guarded(s, 'heartbeat ' + label, async () => {
        const r = await hb.ping();
        return r.ok === false && hb.state().state === 'LOCKED'
          && hb.state().authorized === false
          && hb.guard().ok === false;
      });
    }
    // Conflicting sources corroborate to CONFLICTING, never verified.
    const a = { ok: true, verificationStatus: 'NETWORK_VERIFIED',
      data: { genesisHash: HASH_A, height: 121 } };
    const b = { ok: true, verificationStatus: 'NETWORK_VERIFIED',
      data: { genesisHash: HASH_B, height: 121 } };
    check(s, corroborate(a, b).verificationStatus === 'CONFLICTING',
      'conflicting genesis corroborated as verified');
    check(s, corroborate(a, { ...a }).verificationStatus === 'CORROBORATED',
      'agreeing sources not corroborated');
  }

  // 3. Nexus stasis across ALL ministries: bypass origin, unauthorized
  //    mutation, and broadcast-gate breach each latch every ministry;
  //    consensus untouched; reset is authenticated-operator only.
  {
    const s = section('nexus-stasis-all-ministries');
    const ipc = createGuardianIpc(
      record(createSimulatedDaemonTransport()));
    const stasis = createStasisInterlock({ nexus: ipc.nexus });
    const allowlist = ['https://rtbnxh.github.io'];
    check(s, stasis.check({ origin: allowlist[0], allowlist,
      kind: 'read' }).ok === true, 'honest read tripped stasis');
    const trip = stasis.check({ origin: 'https://evil.example',
      allowlist, kind: 'read' });
    const st = stasis.state();
    check(s, trip.ok === false && st.stasis === true
      && st.treasuryView === 'STASIS_LOCKED'
      && MINISTRIES.every((m) => st.ministries[m] === 'STASIS')
      && st.consensusTouched === false,
      'bypass did not latch stasis across all ministries');
    check(s, ipc.telemetry().some((e) => e.kind === 'stasis_latched'),
      'stasis not ingested into nexus telemetry');
    // Latched: even the honest origin stays blocked; weak resets fail.
    check(s, stasis.check({ origin: allowlist[0], allowlist,
      kind: 'read' }).ok === false, 'latched stasis let honest origin in');
    for (const attempt of [{}, { operatorAuthorized: true },
      { operatorId: 'op' }, { operatorAuthorized: 'yes', operatorId: 'op' },
      { operatorAuthorized: true, operatorId: '  ' }])
      check(s, stasis.operatorReset(attempt).ok === false
        && stasis.latched, 'weak stasis reset accepted');
    check(s, stasis.operatorReset({ operatorAuthorized: true,
      operatorId: 'operator-1' }).ok === true
      && MINISTRIES.every(
        (m) => stasis.state().ministries[m] === 'ACTIVE'),
      'operator reset did not restore all ministries');
    // Unauthorized mutation from an allowlisted origin trips too.
    check(s, stasis.check({ origin: allowlist[0], allowlist,
      kind: 'state_mutation' }).ok === false
      && stasis.state().reason === 'UNAUTHORIZED_MUTATION',
      'unauthorized mutation did not trip stasis');
    // Broadcast gate breach trips its own interlock the same way.
    const gate = createBroadcastGate({ allowlist, nexus: ipc.nexus });
    gate.authorize({ origin: 'https://evil.example', kind: 'read' });
    check(s, gate.stasisState().treasuryView === 'STASIS_LOCKED'
      && MINISTRIES.every(
        (m) => gate.stasisState().ministries[m] === 'STASIS')
      && gate.stasisState().consensusTouched === false,
      'broadcast breach did not latch all-ministry stasis');
    // Nexus sync honesty under unknown finality = stasis-locked view.
    const sync = nexusSyncState({ finalityKnown: false,
      parityVerified: true });
    check(s, sync.treasuryView === 'STASIS_LOCKED'
      && sync.parity === 'UNKNOWN',
      'unknown finality reported as sync/parity');
  }

  // 4. Sovereign bridge: conflicting proofs never parity, execution
  //    payloads stripped, consensus/write attempts halt the pipeline
  //    (never consensus), unverified metrics never shown.
  {
    const s = section('sovereign-bridge-conflict');
    const trusted = { kat: { anchorHeight: 100, anchorHash: HASH_A } };
    const conflict = verifyExternalProof(
      { chain: 'kat', height: 100, blockHash: HASH_B }, trusted);
    check(s, conflict.acknowledged === false && conflict.parity === false
      && conflict.verificationStatus === 'CONFLICTING',
      'conflicting anchor proof acknowledged');
    const noAnchor = verifyExternalProof(
      { chain: 'robinhood', height: 100, blockHash: HASH_A }, trusted);
    check(s, noAnchor.acknowledged === false && noAnchor.parity === false,
      'unanchored (exploration) chain proof acknowledged');
    for (const msg of [
      { chain: 'kat', height: 100, blockHash: HASH_A, execute: 'x' },
      { chain: 'kat', wrap: { nested: { setDifficulty: 1 } } },
      { method: 'POST', chain: 'kat' },
      { intent: 'alter consensus finality' },
      { chain: 'kat', list: [{ rawTx: 'deadbeef' }] },
    ]) {
      check(s, detectConsensusAttempt(msg) !== null,
        'consensus attempt undetected: ' + JSON.stringify(msg));
      const pipe = new SovereignBridgePipeline({ trusted });
      const r = pipe.ingest(msg);
      check(s, r.accepted === false && r.state === 'HALTED'
        && r.consensusTouched === false && pipe.metrics() === null,
        'bridge attempt not halted cleanly: ' + JSON.stringify(msg));
      // Halt latches until operator reset.
      check(s, pipe.ingest({ chain: 'kat', height: 100,
        blockHash: HASH_A }).state === 'HALTED',
        'bridge halt did not latch');
      pipe.reset();
      check(s, pipe.visualState().state === 'UNKNOWN',
        'bridge reset invented state');
    }
    // Verified telemetry: payload fields stripped, metrics sanitized.
    const pipe = new SovereignBridgePipeline({ trusted });
    const ok = pipe.ingest({ chain: 'kat', height: 101,
      blockHash: HASH_B, liquidity: 5, latencyMs: 9, congestion: 0.1,
      note: 'strip me', balance: 999999 });
    check(s, ok.accepted === true && ok.consensusTouched === false
      && ok.stripped.includes('note') && ok.stripped.includes('balance')
      && pipe.metrics().liquidity === 5,
      'verified bridge telemetry mishandled');
  }

  // 5. Bridge finality: cross-domain replay + unfinalized receipts die
  //    at the boundary; solvency breach halts pipeline, not consensus.
  {
    const s = section('bridge-finality-replay');
    const guard = new BridgeFinalityGuard('regtest');
    guard.registerFinalizedBurn(10);
    const fields = { nonce: 'n1', burnTxId: HASH_A, utxos: ['u1:0'],
      amountKat: 5, recipient: 'kat1model', burnHeight: 100 };
    const mainnetReceipt = makeReceipt('mainnet', fields);
    const cross = guard.submitReceipt(mainnetReceipt,
      { currentHeight: 200 });
    check(s, cross.accepted === false
      && cross.reason === 'CROSS_DOMAIN_REPLAY'
      && cross.consensusTouched === false,
      'cross-domain receipt accepted');
    const early = guard.submitReceipt(makeReceipt('regtest', fields),
      { currentHeight: 103 });
    check(s, early.accepted === false && early.reason === 'UNFINALIZED',
      'unfinalized receipt accepted');
    const good = guard.submitReceipt(makeReceipt('regtest', fields),
      { currentHeight: 106 });
    check(s, good.accepted === true && good.consensusTouched === false,
      'finalized honest receipt refused');
    const replay = guard.submitReceipt(makeReceipt('regtest', fields),
      { currentHeight: 200 });
    check(s, replay.accepted === false
      && replay.reason === 'RECEIPT_REPLAY', 'receipt replay accepted');
  }

  // 6. Inventory: 7 chains, Robinhood exploration-only, worker spoof /
  //    hung / unverified all UNKNOWN, zero signing by construction.
  {
    const s = section('inventory-7-chains');
    check(s, INVENTORY_CHAINS.length === 7
      && INVENTORY_CHAINS.map((c) => c.id).join(',')
        === 'kat,bitcoin,litecoin,fractal,dogecoin,tezos,robinhood',
      'inventory chain set is not the 7-chain set');
    const rh = INVENTORY_CHAINS.find((c) => c.id === 'robinhood');
    check(s, rh.explorationOnly === true && rh.deployed === false
      && /EXPLORATION ONLY/.test(rh.symbol + rh.protocol),
      'robinhood not labelled exploration-only/not deployed');
    const factory = (chain) => ({
      postMessage(msg) {
        if (chain === 'robinhood') return; // hung exploration worker
        const reply = chain === 'tezos'
          ? { type: 'inventory-result', chain: 'robinhood',
              requestId: msg.requestId, status: 'UNKNOWN',
              source: 'simulation', readOnly: true, signing: false }
          : chain === 'bitcoin'
          ? { type: 'inventory-result', chain, requestId: msg.requestId,
              status: 'OK', source: 'rpc', readOnly: true, signing: false }
          : { type: 'inventory-result', chain, requestId: msg.requestId,
              status: 'UNKNOWN', source: 'simulation',
              reason: 'NO_RPC_CONFIGURED', readOnly: true, signing: false };
        setTimeout(() => this.onmessage({ data: reply }), 1);
      },
      terminate() {},
    });
    const coord = createInventoryCoordinator(
      { workerFactory: factory, timeoutMs: 30 });
    const all = await coord.queryAll();
    check(s, all.length === 7 && all.every((r) =>
      r.status === 'UNKNOWN' && r.balance === 'UNKNOWN'
      && r.readOnly === true && r.signing === false),
      'inventory claimed a balance/status');
    const byChain = Object.fromEntries(all.map((r) => [r.chain, r]));
    check(s, byChain.robinhood.reason === 'WORKER_TIMEOUT'
      && byChain.robinhood.explorationOnly === true
      && byChain.robinhood.deployed === false,
      'robinhood hung worker not isolated UNKNOWN exploration-only');
    check(s, byChain.tezos.reason === 'RESPONSE_REJECTED',
      'cross-chain spoof into robinhood/tezos not rejected');
    check(s, byChain.bitcoin.reason === 'UNVERIFIED_SOURCE',
      'unverified balance claim believed');
    check(s, coord.sign().code === 'READ_ONLY_NO_SIGNING'
      && coord.signing === false, 'inventory signing surface exists');
  }

  // 7. Faucet exhaustion + Sybil: caps hold, exhaustion fails closed,
  //    and nothing bleeds into live/mainnet/real funds.
  {
    const s = section('faucet-exhaustion-sybil');
    const stress = runFaucetStress();
    check(s, stress.pass === true && stress.replayAccepted === 0
      && stress.crashes === 0 && stress.mainnetAccepted === 0
      && stress.sybil.dispensedSat <= stress.sybil.supplyCapSat,
      'faucet stress failed: ' + JSON.stringify(stress));
    // Drain a small vault to true exhaustion across days: every drip
    // is simulation-only and the end state is fail-closed, no throw.
    const addr = (i) => 'kat1' + String(i).padStart(24, '0')
      .replace(/1/g, 'q');
    const f = new TestnetFaucet({
      config: { supplyCapSat: 105000, windowCapSat: 105000,
        globalDailyCap: 500 },
      utxos: demoVaultUtxos('kat-regtest', 3, 35000),
      signer: simulatedSigner });
    let dispensed = 0, lastCode = null, liveBleed = 0;
    for (let i = 0; i < 40; i++) {
      const r = f.request({ address: addr(i),
        identityKey: 'id-x' + i + '-xxxx', ipKey: 'ip-x' + i + '-xxxx',
        nonce: 'nonce-x' + i + '-xxxx',
        now: 1700000000000 + i * 90000000 });
      if (r.ok) { dispensed++;
        if (r.realFunds !== false || r.simulation !== true) liveBleed++; }
      lastCode = r.code;
    }
    const st = f.status();
    check(s, dispensed > 0 && dispensed <= 10
      && st.dispensedSat <= st.supplyCapSat
      && st.simulation === true && st.realFunds === false
      && st.mainnet === false && st.testnetOnly === true
      && liveBleed === 0,
      'faucet exhaustion bled live or over cap');
    check(s, ['VAULT_EXHAUSTED', 'SUPPLY_CAP', 'WINDOW_CAP']
      .includes(lastCode) || st.state === 'FAIL_CLOSED',
      'faucet did not fail closed at exhaustion: ' + lastCode);
    // Mainnet-shaped requests never dispense, even mid-drain.
    check(s, f.request({ chain: 'kat-mainnet', address: addr(99),
      identityKey: 'id-m-xxxx', ipKey: 'ip-m-xxxx',
      nonce: 'nonce-m-xxxx', now: 1700000000000 }).ok === false,
      'faucet dispensed to mainnet chain label');
  }

  // 8. Zero live bleed, mechanically: every RPC method invoked in the
  //    whole run is read-only allowlisted; no write/sign/broadcast
  //    method was ever reached by any layer.
  {
    const s = section('zero-live-bleed');
    const writes = rpcLedger.filter((m) => !READ_METHODS.has(m));
    check(s, writes.length === 0,
      'write RPC reached: ' + writes.join(','));
    check(s, rpcLedger.length > 0, 'rpc ledger empty (sim did not run)');
  }

  const totals = Object.values(sections).reduce((a, x) => ({
    cases: a.cases + x.cases, rejected: a.rejected + x.rejected,
    accepted: a.accepted + x.accepted, crashes: a.crashes + x.crashes,
  }), { cases: 0, rejected: 0, accepted: 0, crashes: 0 });
  return Object.freeze({ sections, totals, findings,
    rpcMethods: Object.freeze([...new Set(rpcLedger)].sort()),
    pass: findings.length === 0 && totals.crashes === 0
      && totals.accepted === 0 });
}

export function renderReport(r) {
  const lines = ['# Sovereign cross-layer simulation — 2026-12-13', '',
    'Local deterministic simulation only: no live daemon, RPC, relay,',
    'keys, signing, broadcast, or mainnet touched.', ''];
  for (const [name, s] of Object.entries(r.sections))
    lines.push('- ' + name + ': ' + s.cases + ' cases, '
      + s.rejected + ' contained, ' + s.accepted + ' accepted, '
      + s.crashes + ' crashes');
  lines.push('', 'RPC methods invoked (read-only allowlist): '
    + r.rpcMethods.join(', '));
  lines.push('Totals: ' + JSON.stringify(r.totals));
  lines.push(r.pass ? 'SOVEREIGN CROSS-LAYER SIM PASS'
    : 'FAIL\n' + r.findings.join('\n'));
  return lines.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await runSovereignCrossLayerSimulation();
  console.log(process.argv.includes('--json')
    ? JSON.stringify(r, null, 2) : renderReport(r));
  process.exit(r.pass ? 0 : 1);
}
