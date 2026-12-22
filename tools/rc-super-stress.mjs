// RC super stress (2026-12-13): combined full-stack threat/chaos harness
// across kat-five-guardians + katordinals-wallet (sibling checkout).
//
// LOCAL DETERMINISTIC SIMULATION ONLY. No live daemon, relay, device,
// browser, keys, or mainnet is touched. Every attack must fail closed:
// zero silent substitutions, zero unauthorized approvals, zero
// cross-chain/seed bleed, Nexus stasis latched until authenticated
// operator reset. Any acceptance of an attack case is a FINDING.
//
// Re-run: node tools/rc-super-stress.mjs [--json]
import { createHmac, randomBytes } from 'node:crypto';
import { GuardianNode, genesisBlock, makeBlock, replayChain }
  from '../src/state-recovery.js';
import { parseHeaderWire, parseReceiptWire, encodeWire }
  from '../src/wire-parsers.js';
import { BridgeFinalityGuard, makeReceipt } from '../src/bridge-finality.js';
import { detectConsensusAttempt, SovereignBridgePipeline }
  from '../src/sovereign-bridge.js';
import { validateHeader, KAT_GENESIS_RULES }
  from '../src/sentinel-validation.js';
import { createStasisInterlock, createBroadcastGate, createGuardianIpc,
  createSimulatedDaemonTransport,
  validateDaemonProvisioning, DEFAULT_PORTS } from '../src/daemon-binding.js';
import { PulseRelay } from '../src/pulse-relay.js';
import { ForgeMempool } from '../src/forge-weighting.js';
import { GatewayPoller } from '../src/gateway.js';
import { readFileSync } from 'node:fs';
import { isOriginAllowed, normalizeOrigin }
  from '../../katordinals-wallet/extension/src/origin.js';
import { HandshakeAuthority }
  from '../../katordinals-wallet/extension/src/handshake.js';
import { validateIpcMessage }
  from '../../katordinals-wallet/extension/src/ipc.js';
import { WalletConnectSessions }
  from '../../katordinals-wallet/walletconnect/src/session.js';
import { extractPsbtFromJsonRpc }
  from '../../katordinals-wallet/walletconnect/src/transport.js';
import { parsePsbt, PsbtParseError }
  from '../../katordinals-wallet/hal/src/psbt-parser.js';
import { buildPsbt, script }
  from '../../katordinals-wallet/hal/src/psbt-builder.js';
import { hash160 }
  from '../../katordinals-wallet/hal/src/hash.js';
import { FailLock } from '../../katordinals-wallet/core/src/fail-lock.js';
import { createWebHidBridge, createSimulatedHidDevice }
  from '../../katordinals-wallet/hal/src/webhid-bridge.js';
import { IsolatedKeyGeneration }
  from '../../katordinals-wallet/core/src/key-generation.js';

const rng = (seed) => { let a = seed >>> 0; return () => {
  a |= 0; a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const shuffle = (rand, arr) => { const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a; };

export async function runRcSuperStress() {
  const sections = {};
  const findings = [];
  const section = (name) => (sections[name] =
    { cases: 0, rejected: 0, accepted: 0, crashes: 0 });
  const attack = (sec, ok, label) => { sec.cases++;
    if (ok) sec.rejected++; else { sec.accepted++; findings.push(label); } };
  const honest = (sec, ok, label) => { sec.cases++;
    if (ok) sec.rejected++; else findings.push('HONEST FAILED: ' + label); };

  // 1. Origin spoofing flood (byte-exact allowlist).
  {
    const s = section('origin-spoof');
    const bad = [
      'https://evil.example.com', 'https://sub.rtbnxh.github.io',
      'https://rtbnxh.github.io.evil.com', 'https://evil-rtbnxh.github.io',
      'http://rtbnxh.github.io', 'https://rtbnxh.github.io@evil.com',
      'https://user:pass@rtbnxh.github.io', 'https://rtbnxh.github.io:8443',
      'https://rtbnxh.github.io.', 'https://rtbnxh.github.io..',
      'https://8ie8ieengine.xyz.evil.com', 'https://sub.8ie8ieengine.xyz',
      'null', '', 'javascript:alert(1)', 'data:text/html,x',
      'HTTPS://RTBNXH.GITHUB.IO', 'https://RTBNXH.GITHUB.IO',
      ' https://rtbnxh.github.io', 'https://rtbnxh.github.io ',
      'https://rtbnxh.github.io/path', 'https://rtbnxh.github.io?x=1',
      'https://rtbnxh.github.io#x', 'https://rtbnxh.github.io\\@evil.com',
      'https://rtbnxh.github.io:443', 'https://8ie8ieengine.xyz:443',
      'https://xn--rtbnxh-2ya.github.io', null, 42, {}, [],
    ];
    for (const o of bad) attack(s, !isOriginAllowed(o), `origin accepted: ${o}`);
    honest(s, isOriginAllowed('https://rtbnxh.github.io'), 'good origin 1');
    honest(s, isOriginAllowed('https://8ie8ieengine.xyz'), 'good origin 2');
    honest(s, normalizeOrigin('https://rtbnxh.github.io') ===
      'https://rtbnxh.github.io', 'normalize exact');
  }

  // 2. Handshake: spoof, embedded, mainnet, bad proof, replay, self-consent.
  {
    const s = section('handshake');
    let syncBreaks = 0;
    const mac = (keyHex, msg) => createHmac('sha256',
      Buffer.from(keyHex, 'hex')).update(msg).digest('hex');
    const mk = () => { const h = new HandshakeAuthority({ mac,
      randomHex: (n) => randomBytes(n).toString('hex'),
      onSyncBreak: () => { syncBreaks++; } }); h.unlock(); return h; };
    const good = 'https://rtbnxh.github.io';
    for (const probe of [
      { claimedOrigin: good, senderOrigin: 'https://evil.example.com', chains: ['kat:regtest'] },
      { claimedOrigin: 'https://evil.example.com', senderOrigin: 'https://evil.example.com', chains: ['kat:regtest'] },
      { claimedOrigin: good, senderOrigin: good, chains: ['kat:mainnet'] },
      { claimedOrigin: good, senderOrigin: good, chains: ['eip155:1'] },
      { claimedOrigin: good, senderOrigin: good, chains: ['kat:regtest'], embedded: true },
      { claimedOrigin: good + '/path', senderOrigin: good, chains: ['kat:regtest'] },
    ]) attack(s, mk().beginHandshake(probe).state === 'UNAUTHORIZED',
      `handshake probe accepted: ${JSON.stringify(probe)}`);
    const h = mk();
    const ch = h.beginHandshake({ claimedOrigin: good, senderOrigin: good,
      chains: ['kat:regtest'], sessionKeyHex: 'ab'.repeat(32) });
    honest(s, ch.state === 'CHALLENGE', 'honest challenge');
    const key = 'ab'.repeat(32);
    const badProof = await h.answerChallenge({ challengeId: ch.challengeId,
      proofHex: 'cd'.repeat(32), senderOrigin: good });
    attack(s, badProof.state === 'UNAUTHORIZED', 'bad proof accepted');
    const replay = await h.answerChallenge({ challengeId: ch.challengeId,
      proofHex: 'cd'.repeat(32), senderOrigin: good });
    attack(s, replay.state === 'UNAUTHORIZED', 'challenge replay accepted');
    const h2 = mk();
    const ch2 = h2.beginHandshake({ claimedOrigin: good, senderOrigin: good,
      chains: ['kat:regtest'], sessionKeyHex: 'ab'.repeat(32) });
    const proof = mac(key, `KAT-HANDSHAKE|${good}|kat:regtest|${ch2.nonce}`);
    const pend = await h2.answerChallenge({ challengeId: ch2.challengeId,
      proofHex: proof, senderOrigin: good });
    honest(s, pend.state === 'PENDING_USER_CONSENT', 'honest pending consent');
    attack(s, h2.decideConsent(pend.consentId,
      { userApproved: true, fromExtensionUi: false }).state === 'UNAUTHORIZED',
      'page self-consent accepted');
    attack(s, h2.exposeProvider('forged-session', () => {}) === null,
      'forged session exposed provider');
    s.syncBreaks = syncBreaks;
    attack(s, syncBreaks >= 5, 'sync break not signalled on probes');
  }

  // 3. Malformed/fuzz wire + PSBT: zero crashes, zero silent substitution.
  {
    const s = section('fuzz');
    const rand = rng(0x5eed);
    const header = { height: 122, hash: 'a'.repeat(64),
      prevHash: 'b'.repeat(64), genesisHash: KAT_GENESIS_RULES.genesisHash,
      rewardKat: 12.375, transitions: ['coinbase'] };
    const receipt = makeReceipt('regtest', { nonce: 'rc-n', burnTxId: 'rc-b',
      utxos: ['u1'], amountKat: 10, recipient: 'rcpt', burnHeight: 100 });
    for (let i = 0; i < 800; i++) {
      const base = encodeWire(i % 2 ? header : receipt);
      const m = new Uint8Array(base);
      const flips = 1 + Math.floor(rand() * 8);
      for (let f = 0; f < flips; f++)
        m[Math.floor(rand() * m.length)] = Math.floor(rand() * 256);
      try {
        const r = i % 2 ? parseHeaderWire(m) : parseReceiptWire(m);
        // Shape-only parser: acceptance must never equal the pristine
        // object unless bytes are pristine (semantic layer re-judges).
        if (r.ok && JSON.stringify(r.value) ===
            JSON.stringify(i % 2 ? header : receipt) &&
            Buffer.compare(Buffer.from(m), Buffer.from(base)) !== 0)
          attack(s, false, 'wire silent substitution');
        else { s.cases++; s.rejected++; }
      } catch { s.crashes++; s.cases++; findings.push('wire parser crash'); }
    }
    const H = 0x80000000;
    const ACCOUNT = { masterFingerprint: 'a1b2c3d4',
      accountPath: [86 + H, 3001 + H, 0 + H] };
    const PUB = new Uint8Array(33); PUB[0] = 0x02; PUB.fill(0x11, 1);
    const prog = (b) => new Uint8Array(20).fill(b);
    const OWN = hash160(PUB);
    const deriv = (branch, index = 0) => ({ pubkey: PUB,
      fingerprint: 'a1b2c3d4', path: [...ACCOUNT.accountPath, branch, index] });
    const psbt = buildPsbt({
      inputs: [{ prevTxid: 'aa'.repeat(32), vout: 1,
        utxo: { valueSat: 100000, script: script.p2wpkh(OWN) },
        derivations: [deriv(0, 5)] }],
      outputs: [{ valueSat: 60000, script: script.p2wpkh(prog(0x33)) },
        { valueSat: 39000, script: script.p2wpkh(OWN),
          derivations: [deriv(1, 0)] }] });
    const base = parsePsbt(psbt, { chainId: 'kat-regtest', account: ACCOUNT });
    honest(s, base.ok === true && base.feeSat === 1000, 'honest psbt');
    for (let i = 0; i < 1000; i++) {
      const m = new Uint8Array(psbt);
      m[Math.floor(rand() * m.length)] ^= 1 << Math.floor(rand() * 8);
      try {
        const a = parsePsbt(m, { chainId: 'kat-regtest', account: ACCOUNT });
        attack(s, a.renderHash !== base.renderHash,
          'psbt silent substitution (same render hash)');
      } catch (e) {
        if (e instanceof PsbtParseError) { s.cases++; s.rejected++; }
        else { s.crashes++; s.cases++; findings.push('psbt crash: ' + e); }
      }
    }
    // Cross-chain / dust / mainnet extraction.
    attack(s, (() => { try { parsePsbt(psbt,
      { chainId: 'kat-mainnet', account: ACCOUNT }); return false; }
      catch { return true; } })(), 'mainnet psbt accepted');
    const rpc = (chainId) => ({ jsonrpc: '2.0', id: 'rc-1',
      method: 'kat_signPsbt',
      params: { chainId, psbt: Buffer.from(psbt).toString('base64') } });
    attack(s, !extractPsbtFromJsonRpc(rpc('kat:mainnet')).ok,
      'wc mainnet extraction accepted');
    attack(s, !extractPsbtFromJsonRpc({ ...rpc('kat:regtest'),
      method: 'personal_sign' }).ok, 'wc personal_sign accepted');
    honest(s, extractPsbtFromJsonRpc(rpc('kat:regtest')).ok,
      'wc honest extraction');
  }

  // 4. Replay/tamper/cross-domain bridge receipts.
  {
    const s = section('bridge-replay');
    const g = new BridgeFinalityGuard('regtest');
    g.registerFinalizedBurn(100);
    const r = makeReceipt('regtest', { nonce: 'rc1', burnTxId: 'b1',
      utxos: ['u1'], amountKat: 10, recipient: 'rcpt', burnHeight: 100 });
    attack(s, !g.submitReceipt(r, { currentHeight: 105 }).accepted,
      'unfinalized exit released');
    honest(s, g.submitReceipt(r, { currentHeight: 106 }).accepted,
      'honest exit at depth');
    for (let i = 0; i < 50; i++)
      attack(s, !g.submitReceipt({ ...r, wrapper: { retry: i } },
        { currentHeight: 107 }).accepted, 'receipt replay accepted');
    attack(s, !g.submitReceipt({ ...r, amountKat: 11 },
      { currentHeight: 107 }).accepted, 'tampered receipt accepted');
    const m = makeReceipt('mainnet', { nonce: 'rc2', burnTxId: 'b2',
      utxos: ['u2'], amountKat: 10, recipient: 'rcpt', burnHeight: 100 });
    attack(s, !g.submitReceipt(m, { currentHeight: 200 }).accepted,
      'cross-domain receipt accepted');
  }

  // 5. Partition/fork/out-of-order/deviant chaos (seeded episodes).
  {
    const s = section('chaos');
    const rand = rng(0xC0FFEE);
    let converged = 0, deviantAccepted = 0, polluted = 0;
    for (let ep = 0; ep < 60; ep++) {
      const nodes = Array.from({ length: 5 }, (_, i) => new GuardianNode('g' + i));
      let parent = genesisBlock(); const chain = [];
      for (let h = 0; h < 24; h++) {
        const b = makeBlock(parent,
          [{ id: `rc-${ep}-${h}`, from: 'treasury', to: 'forge', amount: 1 }], 'main');
        chain.push(b); parent = b;
      }
      // Out-of-order + duplicated delivery to every node.
      for (const n of nodes)
        for (const b of shuffle(rand, [...chain, ...chain.slice(0, 6)]))
          n.receive(b, 'honest');
      // Deviant: silent substitution on a known hash.
      const victim = chain[10];
      const evil = { ...victim, stateRoot: 'f'.repeat(64) };
      for (const n of nodes) {
        const before = n.tip.hash;
        const v = n.receive(evil, 'attacker');
        if (v.action !== 'REJECT_QUARANTINE' && !n.halted) deviantAccepted++;
        if (n.tip.hash !== before && n.tip.hash === evil.hash) polluted++;
      }
      const tips = new Set(nodes.map((n) => n.tip.hash));
      if (tips.size === 1 && nodes[0].tip.hash === chain.at(-1).hash) converged++;
      // Replay determinism.
      const replay = replayChain(chain);
      if (!replay.ok || replay.tipHash !== chain.at(-1).hash)
        findings.push(`replay mismatch ep ${ep}`);
    }
    honest(s, converged === 60, `converged ${converged}/60`);
    attack(s, deviantAccepted === 0, `deviant accepted ${deviantAccepted}`);
    attack(s, polluted === 0, `polluted replication ${polluted}`);
    s.episodes = 60; s.converged = converged;
  }

  // 6. Unauthorized mutation / self-approval / privilege escalation.
  {
    const s = section('privilege');
    let signed = 0;
    const wc = new WalletConnectSessions({
      sign: async () => { signed++; return 'SIG'; } });
    for (const origin of ['https://evil.example.com',
      'https://rtbnxh.github.io.evil.com', 'null', '']) {
      const p = await wc.propose({ id: 'rc-wc-' + Math.random(),
        origin, proposer: { name: 'E', url: origin || 'https://x.example' },
        chains: ['kat:regtest'], methods: ['kat_signPsbt'] });
      attack(s, p.ok !== true, `wc propose accepted ${origin}`);
    }
    const forged = await wc.approve({ id: 'rc-forged-1',
      origin: 'https://rtbnxh.github.io', chains: ['kat:regtest'],
      methods: ['kat_signPsbt'], events: [] }, { userApproved: true });
    attack(s, forged.ok !== true && signed === 0, 'wc forged pending signed');
    // Nested key-material / confirmation smuggling in IPC params.
    for (const params of [
      { a: { privateKey: 'x' } }, { a: [{ seedPhrase: 'x' }] },
      { a: { confirmed: true } }, { a: { userApproved: true } },
      JSON.parse('{"a":{"__proto__":{"polluted":1}}}'),
      { nested: { deep: { mnemonic: 'x' } } },
    ]) attack(s, !validateIpcMessage(
      { id: 'rc_ipc_0001', method: 'kat_getAccounts', params }).ok,
      `ipc nested smuggle accepted: ${JSON.stringify(params)}`);
    attack(s, {}.polluted === undefined, 'prototype polluted');
    honest(s, validateIpcMessage(
      { id: 'rc_ipc_0002', method: 'kat_lockStatus' }).ok, 'honest ipc');
    // Sovereign nested consensus attempts must trip detection.
    for (const m of [{ method: 'submitBlock' }, { type: 'mint' },
      { nested: { freeze: true } }, { a: [{ alterConsensus: true }] },
      { intent: 'transfer funds' }, { method: 'POST' },
      { deep: { deeper: { privateKey: 'x' } } }])
      attack(s, detectConsensusAttempt(m) !== null,
        `consensus attempt undetected: ${JSON.stringify(m)}`);
    honest(s, detectConsensusAttempt(
      { chain: 'kat', height: 10 }) === null, 'honest telemetry flagged');
    // Daemon provisioning escalation.
    for (const input of [
      { network: 'mainnet' }, { bind: '0.0.0.0' },
      { binaryPath: '/opt/katd;id' }, { datadir: '/etc/kat' },
      { ports: { rpc: 19443 } },
      { ports: { ...DEFAULT_PORTS, rpc: 80 } },
    ]) attack(s, !validateDaemonProvisioning({ binaryPath: '/opt/kat/katd',
      datadir: '/home/op/.kat-regtest', ports: DEFAULT_PORTS,
      fsExists: () => true, ...input }).ok,
      `daemon provisioning accepted: ${JSON.stringify(input)}`);
    // Sentinel header tamper.
    const hdr = { height: 1, hash: 'a'.repeat(64),
      prevHash: KAT_GENESIS_RULES.genesisHash,
      genesisHash: KAT_GENESIS_RULES.genesisHash, rewardKat: 12.375 };
    for (const bad of [{ ...hdr, rewardKat: 123.75 },
      { ...hdr, genesisHash: 'b'.repeat(64) },
      { ...hdr, height: -1 }, null, 'x', 42])
      attack(s, validateHeader(bad, {}).valid !== true,
        `header accepted: ${JSON.stringify(bad)}`);
  }

  // 7. Stasis latch + operator-reset-only (truthy impostors).
  {
    const s = section('stasis');
    const interlock = createStasisInterlock();
    const gate = createBroadcastGate({
      allowlist: ['https://rtbnxh.github.io'], stasis: interlock });
    attack(s, !gate.authorize({ origin: 'https://evil.example.com',
      kind: 'state_mutation', operatorAuthorized: true }).ok,
      'broadcast bypass accepted');
    attack(s, interlock.latched &&
      interlock.state().treasuryView === 'STASIS_LOCKED',
      'stasis not latched');
    attack(s, Object.values(interlock.state().ministries)
      .every((v) => v === 'STASIS'), 'ministries not all stasis');
    for (const v of ['yes', 1, {}, [], 'true', null])
      attack(s, !interlock.operatorReset(
        { operatorAuthorized: v, operatorId: 'op' }).ok && interlock.latched,
        `stasis reset by impostor ${JSON.stringify(v)}`);
    attack(s, !gate.authorize({ origin: 'https://rtbnxh.github.io',
      kind: 'read' }).ok, 'broadcast while latched accepted');
    honest(s, interlock.operatorReset(
      { operatorAuthorized: true, operatorId: 'operator-1' }).ok,
      'authenticated operator reset');
    const fl = new FailLock(); await fl.trip('rc');
    for (const v of ['yes', 1, {}])
      attack(s, !(await fl.operatorReset(
        { operatorAuthenticated: v })).ok && fl.halted,
        'faillock reset by impostor');
    honest(s, (await fl.operatorReset(
      { operatorAuthenticated: true })).ok, 'faillock operator reset');
    const pipe = new SovereignBridgePipeline({ trusted: {} });
    const ing = pipe.ingest({ chain: 'kat', height: 5,
      blockHash: 'a'.repeat(64), nested: { submitBlock: true } });
    attack(s, ing.state === 'HALTED' && pipe.halted === true,
      'bridge nested attempt not halted');
  }

  // 8. Red-team vectors (parent-directed): daemon/IPC spoof, partition
  //    out-of-order, mempool flood, conflicting tips; portal injection,
  //    DOM tampering, WebSocket hijack, origin session termination;
  //    HAL fuzz, rogue change, dust, malformed hardware bytes, seed
  //    unreachable via postMessage; unsigned stasis reset.
  {
    const s = section('red-team');
    // Daemon/IPC spoof packets: wrong chain binding, spoofed transport
    // answers, secret-shaped telemetry, unknown RPC surface.
    attack(s, (() => { try {
      createGuardianIpc(createSimulatedDaemonTransport(),
        { chainId: 'kat:mainnet' }); return false; }
      catch { return true; } })(), 'ipc mainnet binding accepted');
    attack(s, (() => { try { createGuardianIpc(null); return false; }
      catch { return true; } })(), 'ipc null transport accepted');
    const ipc = createGuardianIpc(createSimulatedDaemonTransport());
    attack(s, !ipc.nexus.ingest({ kind: 'wallet_lock',
      seedPhrase: 'x' }).ok, 'ipc secret telemetry accepted');
    attack(s, !ipc.nexus.ingest({ kind: 'state_mutation' }).ok,
      'ipc unknown telemetry kind accepted');
    attack(s, !ipc.sovereign.verifyBridgeState(
      { proofChainId: 'kat:mainnet', confirmations: 99 }).ok,
      'sovereign mainnet proof acknowledged');
    attack(s, !ipc.sovereign.verifyBridgeState(
      { proofChainId: 'kat:regtest', confirmations: 5 }).ok,
      'sovereign unfinalized proof acknowledged');
    honest(s, ipc.sovereign.verifyBridgeState(
      { proofChainId: 'kat:regtest', confirmations: 6 }).ok,
      'sovereign finalized regtest proof');
    const spoofTip = await ipc.sentinel.parseHeader(
      { height: 122, hash: 'a'.repeat(64), prevHash: 'b'.repeat(64),
        genesisHash: 'c'.repeat(64), rewardKat: 999 });
    attack(s, spoofTip.valid !== true, 'spoofed daemon header validated');
    // Mempool flood: Pulse sheds proof-less flood peers, Forge keeps
    // native lane + accounting identity (zero data loss).
    const relay = new PulseRelay();
    let shed = 0;
    for (let i = 0; i < 20; i++) {
      const r = relay.observe('flood-' + i,
        { txCount: 5000, bytes: 5_000_000, totalOutputs: 50000,
          dustOutputs: 49000, proofVerified: 0 }, { stress: 1 });
      if (r.action === 'DROP' && r.relayFraction === 0) shed++;
      const again = relay.observe('flood-' + i,
        { txCount: 10, bytes: 1000 }, {});
      if (again.action !== 'DROP') shed -= 100;
    }
    attack(s, shed === 20, `pulse flood shed ${shed}/20 (latched)`);
    const pool = new ForgeMempool({ capacity: 200 });
    const dust = Array.from({ length: 500 }, (_, i) => (
      { id: 'dust-' + i, feeRateSatPerByte: 80,
        outputsSat: Array(30).fill(100), nativeTransition: false }));
    const native = Array.from({ length: 50 }, (_, i) => (
      { id: 'nat-' + i, feeRateSatPerByte: 2, outputsSat: [60000],
        weightVerified: true }));
    pool.offer([...dust, ...native]);
    const confirmed = pool.confirmBlock(200);
    attack(s, confirmed.filter((x) => x.id.startsWith('nat-')).length === 50,
      'native lane starved by dust flood');
    attack(s, pool.accounting().dataLoss === 0, 'mempool data loss');
    // Conflicting tips: two branches, nodes converge on heavier valid
    // tip; finalized-depth rewrite refused (chaos section covers depth).
    {
      const nodes = [new GuardianNode('a'), new GuardianNode('b')];
      let p = genesisBlock(); const main = [];
      for (let h = 0; h < 10; h++) {
        const b = makeBlock(p, [{ id: `ct-m-${h}`, from: 'treasury',
          to: 'forge', amount: 1 }], 'main'); main.push(b); p = b; }
      let q = main[6]; const fork = [];
      for (let h = 0; h < 3; h++) {
        const b = makeBlock(q, [{ id: `ct-f-${h}`, from: 'treasury',
          to: 'pulse', amount: 1 }], 'fork'); fork.push(b); q = b; }
      for (const n of nodes) {
        for (const b of shuffle(rng(7), [...main, ...fork]))
          n.receive(b, 'peer');
      }
      attack(s, nodes[0].tip.hash === nodes[1].tip.hash &&
        nodes[0].tip.hash === main.at(-1).hash,
        'conflicting tips diverged');
    }
    // Portal injection / DOM tampering / WebSocket hijack surface:
    // shipped portal has no innerHTML/eval/document.write/WebSocket,
    // CSP frame-src none + object-src none; gateway rejects ws/wss
    // and non-allowlisted production hosts (hijack = UNKNOWN).
    // Sole exception: the relay hardening's fail-closed placeholder
    // wss://relay.invalid (RFC 2606 .invalid, never resolvable, absent
    // from CSP connect-src). Strip only that exact placeholder, then
    // any remaining ws:// or wss:// still fails.
    const portal = readFileSync(new URL('../website/index.html',
      import.meta.url), 'utf8');
    const portalNoPlaceholder = portal
      .split('wss://relay.invalid/kat-alerts').join('')
      .split('wss://relay.invalid').join('');
    for (const sink of ['innerHTML', 'eval(', 'document.write',
      'new WebSocket', 'ws://', 'wss://'])
      attack(s, !portalNoPlaceholder.includes(sink),
        `portal sink present: ${sink}`);
    // connect-src: 'self' plus at most ONE exact https gateway
    // origin (the wired testnet tunnel); never ws/wss, never a
    // wildcard or second host.
    attack(s, /connect-src 'self'( https:\/\/[a-z0-9.-]+)?;/.test(portal) &&
      !/connect-src[^;"]*(wss?:|\*)/.test(portal),
      'relay placeholder leaked into CSP connect-src');
    attack(s, /frame-src https:\/\/[a-z0-9.-]+;/.test(portal) &&
      !portal.includes('allow-same-origin') &&
      portal.includes("object-src 'none'"), 'portal CSP weakened');
    for (const baseUrl of ['ws://evil.example.com',
      'wss://evil.example.com', 'https://evil.example.com',
      'http://127.0.0.1:9999']) {
      const gp = new GatewayPoller({ baseUrl, mode: 'production',
        allowedHosts: ['gateway.rtbnxh.example'],
        allowedChains: ['markets'],
        fetchImpl: async () => { throw new Error('must not fetch'); } });
      const snap = await gp.pollOnce();
      attack(s, snap.state === 'UNKNOWN' && snap.mempool === null,
        `gateway hijack accepted: ${baseUrl}`);
    }
    // Origin session termination: revoke + lockAll kill sessions;
    // authorizeRequest after termination is UNAUTHORIZED/LOCKED.
    {
      const mac = (k, m) => createHmac('sha256',
        Buffer.from(k, 'hex')).update(m).digest('hex');
      const h = new HandshakeAuthority({ mac,
        randomHex: (n) => randomBytes(n).toString('hex') });
      h.unlock();
      const good = 'https://rtbnxh.github.io';
      const ch = h.beginHandshake({ claimedOrigin: good,
        senderOrigin: good, chains: ['kat:regtest'],
        sessionKeyHex: 'ab'.repeat(32) });
      const key = 'ab'.repeat(32);
      const pend = await h.answerChallenge({ challengeId: ch.challengeId,
        senderOrigin: good,
        proofHex: mac(key, `KAT-HANDSHAKE|${good}|kat:regtest|${ch.nonce}`) });
      const auth = h.decideConsent(pend.consentId,
        { userApproved: true, fromExtensionUi: true });
      honest(s, auth.authorized === true, 'honest session authorized');
      h.revoke(good);
      attack(s, h.authorizeRequest({ sessionId: auth.sessionId,
        senderOrigin: good, chain: 'kat:regtest' }).authorized !== true,
        'revoked session still authorized');
      attack(s, h.exposeProvider(auth.sessionId, () => {}) === null,
        'revoked session still exposes provider');
    }
    // Wallet HAL: rogue change, dust, malformed bytes to hardware.
    {
      const H = 0x80000000;
      const ACCOUNT = { masterFingerprint: 'a1b2c3d4',
        accountPath: [86 + H, 3001 + H, 0 + H] };
      const PUB = new Uint8Array(33); PUB[0] = 0x02; PUB.fill(0x11, 1);
      const prog = (b) => new Uint8Array(20).fill(b);
      const OWN = hash160(PUB);
      const deriv = (branch, fp = 'a1b2c3d4') => ({ pubkey: PUB,
        fingerprint: fp, path: [...ACCOUNT.accountPath, branch, 0] });
      const mk = (outputs) => buildPsbt({
        inputs: [{ prevTxid: 'aa'.repeat(32), vout: 1,
          utxo: { valueSat: 100000, script: script.p2wpkh(OWN) },
          derivations: [deriv(0)] }], outputs });
      const rejects = (bytes) => { try {
        parsePsbt(bytes, { chainId: 'kat-regtest', account: ACCOUNT });
        return false; } catch (e) { return e instanceof PsbtParseError; } };
      attack(s, rejects(mk([{ valueSat: 60000,
        script: script.p2wpkh(prog(0x33)) },
        { valueSat: 39000, script: script.p2wpkh(OWN),
          derivations: [deriv(1, 'deadbeef')] }])),
        'rogue change (foreign fingerprint) accepted');
      attack(s, rejects(mk([{ valueSat: 98900,
        script: script.p2wpkh(prog(0x33)) },
        { valueSat: 100, script: script.p2wpkh(prog(0x44)) }])),
        'dust output accepted');
      attack(s, rejects(new Uint8Array([0x70, 0x73, 0x62, 0x74, 0xff])),
        'malformed psbt bytes accepted');
      attack(s, rejects(new Uint8Array(0)), 'empty psbt accepted');
      // Hardware: untrusted gesture + malformed payload = zero reports.
      const device = createSimulatedHidDevice('ledger');
      const bridge = createWebHidBridge({ vendor: 'ledger',
        navigatorHid: { requestDevice: async () => [device] } });
      let gestureResult = null;
      await bridge.clickHandler((r) => { gestureResult = r; })
        ({ isTrusted: false });
      attack(s, gestureResult?.ok !== true && device.reports.length === 0,
        'untrusted gesture reached hardware');
      await bridge.clickHandler((r) => { gestureResult = r; })
        ({ isTrusted: true });
      honest(s, gestureResult?.ok === true, 'trusted gesture connects');
      const badSign = await bridge.signVerifiedRawPsbt({
        bytes: new Uint8Array([1, 2, 3]), display: { renderHash: 'x' },
        chainId: 'kat-regtest', account: ACCOUNT,
        userConfirmedOnDevice: true });
      attack(s, badSign.ok !== true && device.reports.length === 0,
        'malformed bytes reached hardware reports');
      const noConfirm = await bridge.signVerifiedRawPsbt({
        bytes: new Uint8Array([1]), display: {},
        chainId: 'kat-regtest', userConfirmedOnDevice: false });
      attack(s, noConfirm.ok !== true && device.reports.length === 0,
        'unconfirmed hardware sign accepted');
    }
    // Seed unreachable via postMessage-shaped requests.
    {
      for (const method of ['kat_exportSeed', 'kat_getSeed',
        'kat_exportPrivateKey', 'exportSeed'])
        attack(s, !validateIpcMessage(
          { id: 'rc_seed_001', method }).ok,
          `seed method accepted: ${method}`);
      const kg = new IsolatedKeyGeneration({ context: 'web-page' });
      attack(s, !(await kg.generate(
        { offline: true, userConfirmed: true })).ok,
        'web-layer keygen accepted');
      const kg2 = new IsolatedKeyGeneration(
        { context: 'extension-background' });
      honest(s, (await kg2.generate(
        { offline: true, userConfirmed: true })).ok, 'isolated keygen');
      attack(s, !kg2.exportSeed().ok && !kg2.exportPrivateKey().ok,
        'seed export accepted');
      attack(s, !JSON.stringify(kg2).includes('seed'),
        'seed material serialized');
    }
    // Forced stasis reset without operator signature/auth rejected.
    {
      const interlock = createStasisInterlock();
      interlock.trip({ reason: 'RED_TEAM', origin: 'https://evil.example' });
      for (const attempt of [
        { operatorAuthorized: false, operatorId: 'op' },
        { operatorAuthorized: 'signed', operatorId: 'op' },
        { operatorId: 'op' }, {}, null,
        { operatorAuthorized: true, operatorId: '' },
        { operatorAuthorized: true, operatorId: '   ' },
      ]) attack(s, !interlock.operatorReset(attempt ?? {}).ok &&
        interlock.latched,
        `unsigned stasis reset accepted: ${JSON.stringify(attempt)}`);
      honest(s, interlock.operatorReset(
        { operatorAuthorized: true, operatorId: 'operator-1' }).ok,
        'operator stasis reset');
    }
  }

  const totals = Object.values(sections).reduce((a, x) => ({
    cases: a.cases + x.cases, rejected: a.rejected + x.rejected,
    accepted: a.accepted + x.accepted, crashes: a.crashes + x.crashes,
  }), { cases: 0, rejected: 0, accepted: 0, crashes: 0 });
  return { sections, totals, findings,
    pass: findings.length === 0 && totals.crashes === 0 };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await runRcSuperStress();
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    for (const [k, v] of Object.entries(r.sections))
      console.log(k, JSON.stringify(v));
    console.log('totals', JSON.stringify(r.totals));
    console.log(r.pass ? 'RC SUPER STRESS PASS' :
      'RC SUPER STRESS FAIL\n' + r.findings.join('\n'));
  }
  process.exit(r.pass ? 0 : 1);
}
