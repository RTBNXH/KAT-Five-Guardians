// Regtest daemon init: writes loopback config + locally generated rpcauth
// (0600, outside repo, never logged). Boots a local binary ONLY if one is
// explicitly provided via KAT_DAEMON_BIN and exists; otherwise runs the
// honest simulation harness. Regtest only — mainnet is rejected.
import { buildDaemonConfig, generateRpcAuth, validateRpcAuthLine,
  validateDaemonProvisioning, createDaemonProvisioningPlan, DEFAULT_PORTS,
  createGuardianIpc, createDaemonHeartbeat, createStasisInterlock,
  createSimulatedDaemonTransport, createBroadcastGate, REGTEST_GENESIS_PARAMS }
  from '../src/daemon-binding.js';
import { mkdirSync, writeFileSync, existsSync, chmodSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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

// Extra daemon flags from kat-node-setup.sh/.bat: allowlist only, so a
// wrapper can pass -daemon/-regtest through but can never smuggle a
// mainnet or non-loopback bind past the provisioning gate.
const EXTRA_FLAG_OK = /^(-regtest|-daemon|-server(=[01])?|-printtoconsole|-listen=[01]|-debug=[a-z]+|-rpcport=\d{4,5}|-port=\d{4,5}|-dbcache=\d{2,4}|-par=[0-9]|-maxconnections=\d{1,3}|-maxmempool=\d{2,4})$/;
export function validateExtraDaemonFlags(raw) {
  const flags = String(raw || '').split(/\s+/).filter(Boolean);
  for (const f of flags) {
    if (!EXTRA_FLAG_OK.test(f)) return { ok: false, error: 'DAEMON_EXTRA_FLAG_REFUSED:' + f };
  }
  return { ok: true, flags };
}

// Checksum gate before execution: expected hash from
// KAT_DAEMON_SHA256 or a <binary>.sha256 sidecar. Mismatch or a
// malformed expected hash HALTS (exit 2, nothing written/launched).
// No published katd hash exists yet, so absence is a loud UNVERIFIED
// warning, never a silent pass. No signature scheme exists yet.
export function verifyDaemonChecksum(bin, expected) {
  if (!expected) return { ok: true, verified: false };
  const want = String(expected).trim().split(/\s+/)[0].toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(want))
    return { ok: false, verified: false, error: 'DAEMON_SHA256_MALFORMED' };
  const got = createHash('sha256').update(readFileSync(bin)).digest('hex');
  return got === want ? { ok: true, verified: true }
    : { ok: false, verified: false, error: 'DAEMON_SHA256_MISMATCH' };
}
async function main() {
  const datadir = process.env.KAT_REGTEST_DATADIR || join(homedir(), '.kat-regtest');
  const bin = process.env.KAT_DAEMON_BIN || null;
  const extra = validateExtraDaemonFlags(process.env.KAT_DAEMON_EXTRA_FLAGS);
  if (!extra.ok) { console.error(extra.error); process.exit(3); }
  // Provisioning gate BEFORE any write/spawn: complete ports object,
  // strict binary/datadir paths, datadir outside repo, regtest +
  // loopback only. A named-but-absent/invalid binary is BLOCKED and
  // exits nonzero — never a silent simulation dressed as live.
  let provisioning = null;
  if (bin && existsSync(bin)) {
    const sidecar = existsSync(bin + '.sha256')
      ? readFileSync(bin + '.sha256', 'utf8') : null;
    const sum = verifyDaemonChecksum(bin,
      process.env.KAT_DAEMON_SHA256 || sidecar);
    if (!sum.ok) {
      console.error(`BLOCKED: ${sum.error} — katd checksum verification failed; not executing it.`);
      process.exit(2);
    }
    console.log(sum.verified
      ? 'katd checksum: SHA-256 verified before execution.'
      : 'WARNING: katd checksum UNVERIFIED (set KAT_DAEMON_SHA256 or ship katd.sha256).');
  }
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
  const cookiePath = join(datadir, 'regtest', '.cookie');
  // Re-running setup must not rotate credentials out from under a
  // configured wallet: keep an existing valid loopback conf + cookie
  // unless KAT_ROTATE_AUTH=1 explicitly asks for fresh rpcauth.
  const existing = existsSync(confPath) && existsSync(cookiePath)
    && process.env.KAT_ROTATE_AUTH !== '1'
    ? readFileSync(confPath, 'utf8') : null;
  const keepExisting = existing !== null
    && existing.includes('rpcbind=127.0.0.1')
    && !/^(mainnet|testnet|signet|listen|upnp|natpmp)=1$/m.test(existing)
    && !/^(rpcbind|bind|rpcallowip|externalip)=(?!127\.0\.0\.1)/m.test(existing)
    && !/zmqpub\w+=tcp:\/\/(?!127\.0\.0\.1)/.test(existing)
    && existing.split('\n').some((l) => validateRpcAuthLine(l).ok);
  if (!keepExisting) {
    writeFileSync(confPath, cfg.config + auth.rpcauthLine + '\n', { mode: 0o600 });
    writeFileSync(cookiePath, `${auth.user}:${auth.password}`, { mode: 0o600 });
  }
  chmodSync(confPath, 0o600);
  chmodSync(cookiePath, 0o600);
  // Redacted only: the secret itself is never logged.
  console.log(`regtest config ${keepExisting ? 'kept (existing credentials preserved)' : 'written'} (0600, auth redacted): ${confPath}`);
  console.log(`genesis ${REGTEST_GENESIS_PARAMS.genesisHash} chain ${REGTEST_GENESIS_PARAMS.chainId}`);
  if (provisioning) {
    console.log('booting local daemon binary in -regtest (loopback only, shell:false)…');
    const child = spawn(bin, [...provisioning.args, `-conf=${confPath}`, ...extra.flags],
      { stdio: 'inherit', shell: false });
    child.on('exit', (code) => process.exit(code ?? 0));
  } else if (process.env.KAT_SETUP_MODE === '1') {
    // Beginner wrapper: config is ready, node is honestly not running.
    console.log('BLOCKED: no katd binary found — config is ready above.');
    console.log('Put katd next to kat-node-setup, on PATH, or set KAT_DAEMON_BIN, then re-run.');
    process.exit(2);
  } else {
    console.log('live daemon BLOCKED: no local daemon binary (KAT_DAEMON_BIN unset) — simulation harness only, not live proof:');
    const r = await runDaemonBindingSimulation();
    console.log(JSON.stringify(r, null, 1));
    process.exit(r.pass ? 0 : 1);
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main();
