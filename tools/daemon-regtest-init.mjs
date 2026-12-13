// Regtest daemon init: writes loopback config + locally generated rpcauth
// (0600, outside repo, never logged). Boots a local binary ONLY if one is
// explicitly provided via KAT_DAEMON_BIN and exists; otherwise runs the
// honest simulation harness. Regtest only — mainnet is rejected.
import { buildDaemonConfig, generateRpcAuth, validateRpcAuthLine,
  validateDaemonProvisioning, createDaemonProvisioningPlan, DEFAULT_PORTS,
  createGuardianIpc, createDaemonHeartbeat, createStasisInterlock,
  createSimulatedDaemonTransport, createBroadcastGate, REGTEST_GENESIS_PARAMS }
  from '../src/daemon-binding.js';
import { mkdirSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_PATH = resolve(join(dirname(fileURLToPath(import.meta.url)), '..'));

export async function runDaemonBindingSimulation() {
  const cfg = buildDaemonConfig({ datadir: '/tmp/kat-regtest-sim' });
  const transport = createSimulatedDaemonTransport();
  const ipc = createGuardianIpc(transport);
  const gate = createBroadcastGate({ allowlist: ['https://rtbnxh.github.io'], nexus: ipc.nexus });
  const header = await ipc.sentinel.parseHeader({
    genesisHash: REGTEST_GENESIS_PARAMS.genesisHash, height: 122,
    rewardKat: 12.375, mintKat: 0, transitions: ['coinbase', 'transfer'] });
  const badHeader = await ipc.sentinel.parseHeader({
    genesisHash: 'f'.repeat(64), height: 122, rewardKat: 123.75, mintKat: 1_000_000 });
  const results = {
    simulated: true, configOk: cfg.ok,
    mainnetRejected: buildDaemonConfig({ datadir: '/tmp/x', network: 'mainnet' }).ok === false,
    nonLoopbackRejected: buildDaemonConfig({ datadir: '/tmp/x', bind: '0.0.0.0' }).ok === false,
    height: await ipc.nexus.height(),
    peers: (await ipc.pulse.peers()).length,
    mempoolSize: (await ipc.forge.mempool()).size,
    headerValid: header.valid, badHeaderRejected: !badHeader.valid,
    bridgeUnfinalized: ipc.sovereign.verifyBridgeState(
      { proofChainId: 'kat:regtest', confirmations: 2 }).ok === false,
    bridgeFinalized: ipc.sovereign.verifyBridgeState(
      { proofChainId: 'kat:regtest', confirmations: 6 }).ok === true,
    bridgeWrongChain: ipc.sovereign.verifyBridgeState(
      { proofChainId: 'kat:mainnet', confirmations: 99 }).ok === false,
    broadcastBypassRejected: gate.authorize(
      { origin: 'https://evil.example', kind: 'state_mutation', operatorAuthorized: true }).ok === false,
    broadcastHaltedLatched: gate.authorize(
      { origin: 'https://rtbnxh.github.io', kind: 'read' }).ok === false,
    telemetryEvents: ipc.telemetry().length,
    // Provisioning hardening (simulation): absent binary is BLOCKED,
    // partial ports rejected, heartbeat + stasis latch honestly.
    absentBinaryBlocked: validateDaemonProvisioning({
      binaryPath: '/opt/kat/bin/katd', datadir: '/tmp/kat-regtest-sim',
      ports: DEFAULT_PORTS, fsExists: () => false }).live === 'BLOCKED',
    partialPortsRejected: validateDaemonProvisioning({
      binaryPath: '/opt/kat/bin/katd', datadir: '/tmp/kat-regtest-sim',
      ports: { rpc: 19443 }, fsExists: () => true }).ok === false,
    rpcauthFormatValid: validateRpcAuthLine(generateRpcAuth().rpcauthLine).ok,
    heartbeatAuthorized: (await createDaemonHeartbeat({ transport }).ping()).ok,
    stasisTripsOnBypass: (() => { const s = createStasisInterlock({ nexus: ipc.nexus });
      s.check({ origin: 'https://evil.example', allowlist: ['https://rtbnxh.github.io'],
        kind: 'state_mutation', operatorAuthorized: true });
      return s.state().treasuryView === 'STASIS_LOCKED'
        && Object.values(s.state().ministries).every((v) => v === 'STASIS'); })(),
    planOutsideRepo: createDaemonProvisioningPlan({
      binaryPath: '/opt/kat/bin/katd', datadir: '/tmp/kat-regtest-sim',
      ports: DEFAULT_PORTS, fsExists: () => false })
      .plan.writes.every((w) => w.kind === 'mkdir' || w.outsideRepo === true),
  };
  results.pass = Object.entries(results).every(([k, v]) =>
    k === 'height' ? v === 121 : k === 'peers' ? v === 1
    : k === 'mempoolSize' ? v === 11 : k === 'telemetryEvents' ? v > 0 : v === true);
  return results;
}

async function main() {
  const datadir = process.env.KAT_REGTEST_DATADIR || join(homedir(), '.kat-regtest');
  const bin = process.env.KAT_DAEMON_BIN || null;
  // Provisioning gate BEFORE any write/spawn: complete ports object,
  // strict binary/datadir paths, datadir outside repo, regtest +
  // loopback only. A named-but-absent/invalid binary is BLOCKED and
  // exits nonzero — never a silent simulation dressed as live.
  let provisioning = null;
  if (bin) {
    provisioning = validateDaemonProvisioning({ binaryPath: bin, datadir,
      ports: DEFAULT_PORTS, fsExists: existsSync, repoPath: REPO_PATH });
    if (!provisioning.ok) {
      console.error(`live daemon BLOCKED: ${provisioning.error} (binary not booted, nothing written)`);
      process.exit(1);
    }
  }
  const cfg = buildDaemonConfig({ datadir, ports: DEFAULT_PORTS, repoPath: REPO_PATH });
  if (!cfg.ok) { console.error(cfg.error); process.exit(1); }
  const auth = generateRpcAuth();
  if (!auth.ok || !validateRpcAuthLine(auth.rpcauthLine).ok) {
    console.error('DAEMON_BAD_RPCAUTH_LINE'); process.exit(1);
  }
  mkdirSync(datadir, { recursive: true, mode: 0o700 });
  chmodSync(datadir, 0o700);
  mkdirSync(join(datadir, 'regtest'), { recursive: true, mode: 0o700 });
  const confPath = join(datadir, 'kat.conf');
  writeFileSync(confPath, cfg.config + auth.rpcauthLine + '\n', { mode: 0o600 });
  chmodSync(confPath, 0o600);
  const cookiePath = join(datadir, 'regtest', '.cookie');
  writeFileSync(cookiePath, `${auth.user}:${auth.password}`, { mode: 0o600 });
  chmodSync(cookiePath, 0o600);
  // Redacted only: the secret itself is never logged.
  console.log(`regtest config written (0600, auth redacted): ${confPath}`);
  console.log(`genesis ${REGTEST_GENESIS_PARAMS.genesisHash} chain ${REGTEST_GENESIS_PARAMS.chainId}`);
  if (provisioning) {
    console.log('booting local daemon binary in -regtest (loopback only, shell:false)…');
    const child = spawn(bin, [...provisioning.args, `-conf=${confPath}`],
      { stdio: 'inherit', shell: false });
    child.on('exit', (code) => process.exit(code ?? 0));
  } else {
    console.log('live daemon BLOCKED: no local daemon binary (KAT_DAEMON_BIN unset) — simulation harness only, not live proof:');
    const r = await runDaemonBindingSimulation();
    console.log(JSON.stringify(r, null, 1));
    process.exit(r.pass ? 0 : 1);
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main();
