// Daemon regtest binding + Guardian IPC adapters + telemetry guardrail
// sync (2026-12-13). Local only: loopback RPC/ZMQ config, regtest only,
// guardians remain monitoring/visualization (DECISIONS-2026-12-13) —
// no consensus, difficulty, finality, or ledger mutation from here.
// Auth secrets are generated locally by the init tool, written 0600
// outside the repo, never committed or logged; this module only ever
// handles redacted config.
import { KAT_GENESIS_RULES, validateHeader } from './sentinel-validation.js';
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';

export const DAEMON_CHAIN_ID = 'kat:regtest';
export const LOOPBACK = '127.0.0.1';
export const DEFAULT_PORTS = Object.freeze({ rpc: 19443, p2p: 19444, zmqBlock: 28332, zmqTx: 28333, zmqSequence: 28334 });

// Deterministic genesis parameters recorded from project record.
export const REGTEST_GENESIS_PARAMS = Object.freeze({
  chainId: DAEMON_CHAIN_ID, network: 'regtest',
  genesisHash: KAT_GENESIS_RULES.genesisHash,
  genesisLine: KAT_GENESIS_RULES.genesisLine,
  maxSupplyKat: KAT_GENESIS_RULES.maxSupplyKat,
  initialRewardKat: KAT_GENESIS_RULES.initialRewardKat,
  halvingIntervalBlocks: KAT_GENESIS_RULES.halvingIntervalBlocks,
  premineKat: KAT_GENESIS_RULES.premineKat,
  coinTypeSlip44: 3001,
});

const fail = (error) => ({ ok: false, error });

// --- Strict provisioning validation (2026-12-13 hardening) -----------
// Paths: absolute, plain charset only (every shell metacharacter —
// ; & | $ ` \ " ' < > ( ) { } [ ] * ? ! # ~ space, newline — fails the
// charset), no '.'/'..' segments, no '//', no trailing slash, length
// capped. Symlink-ish spellings ('~', '//', '/./', '/../') all fail.
const PATH_RE = /^\/[A-Za-z0-9._\/-]+$/;
function badPath(p, maxLen) {
  return typeof p !== 'string' || p.length < 2 || p.length > maxLen
    || !PATH_RE.test(p) || p.endsWith('/') || p.includes('//')
    || p.split('/').some((s) => s === '.' || s === '..');
}
const SYSTEM_ROOTS = ['/etc', '/usr', '/bin', '/sbin', '/proc', '/sys', '/dev', '/boot'];
export function validateDatadir(datadir, { repoPath = null } = {}) {
  if (badPath(datadir, 200)) return fail('DAEMON_BAD_DATADIR');
  if (SYSTEM_ROOTS.some((r) => datadir === r || datadir.startsWith(r + '/')))
    return fail('DAEMON_DATADIR_SYSTEM_PATH');
  // Auth/config must live outside the repo: reject the repo itself,
  // anything under it, and (default heuristic) any path carrying the
  // repo directory name as a segment.
  if (repoPath && (datadir === repoPath || datadir.startsWith(repoPath + '/')))
    return fail('DAEMON_DATADIR_IN_REPO');
  if (datadir.split('/').includes('kat-five-guardians'))
    return fail('DAEMON_DATADIR_IN_REPO');
  return { ok: true, datadir };
}
export function validateBinaryPath(binaryPath) {
  if (badPath(binaryPath, 512)) return fail('DAEMON_BAD_BINARY_PATH');
  if (!binaryPath.slice(binaryPath.lastIndexOf('/') + 1))
    return fail('DAEMON_BAD_BINARY_PATH');
  return { ok: true, binaryPath };
}
// Ports: a supplied object must be COMPLETE — all five required
// endpoints, no missing keys, no extra keys, integers, non-privileged
// (>=1024), <=65535, unique. Partial objects are rejected, never
// silently merged, so init can never bind an unintended endpoint.
export const REQUIRED_PORTS = Object.freeze(Object.keys(DEFAULT_PORTS));
export function validatePorts(ports) {
  if (!ports || typeof ports !== 'object' || Array.isArray(ports))
    return fail('DAEMON_BAD_PORTS');
  const keys = Object.keys(ports);
  for (const k of REQUIRED_PORTS)
    if (!keys.includes(k)) return fail(`DAEMON_MISSING_PORT_${k}`);
  for (const k of keys)
    if (!REQUIRED_PORTS.includes(k)) return fail(`DAEMON_EXTRA_PORT_${k}`);
  for (const k of REQUIRED_PORTS) {
    const v = ports[k];
    if (!Number.isInteger(v) || v < 1024 || v > 65535)
      return fail(`DAEMON_BAD_PORT_${k}`);
  }
  if (new Set(REQUIRED_PORTS.map((k) => ports[k])).size !== REQUIRED_PORTS.length)
    return fail('DAEMON_PORT_COLLISION');
  return { ok: true, ports: Object.freeze(Object.fromEntries(
    REQUIRED_PORTS.map((k) => [k, ports[k]]))) };
}
// Exact spawn argv (shell:false, no interpolation). Regtest + loopback
// only; there is no code path that can emit a mainnet/testnet or
// non-loopback argument.
export function buildDaemonArgs({ datadir, ports } = {}) {
  const d = validateDatadir(datadir); if (!d.ok) return d;
  const p = validatePorts(ports); if (!p.ok) return p;
  const args = Object.freeze([
    '-regtest', '-server=1', '-listen=0', '-upnp=0', '-natpmp=0',
    '-discover=0', '-dnsseed=0', '-maxconnections=8', '-maxmempool=50',
    `-datadir=${datadir}`,
    '-rpcbind=127.0.0.1', `-rpcport=${p.ports.rpc}`,
    '-rpcallowip=127.0.0.1',
    '-bind=127.0.0.1:' + p.ports.p2p, `-port=${p.ports.p2p}`,
    `-zmqpubhashblock=tcp://127.0.0.1:${p.ports.zmqBlock}`,
    `-zmqpubhashtx=tcp://127.0.0.1:${p.ports.zmqTx}`,
    `-zmqpubsequence=tcp://127.0.0.1:${p.ports.zmqSequence}`,
  ]);
  return { ok: true, args };
}
// Full provisioning gate, run before any init/write/spawn. fsExists is
// injectable for tests; a missing binary is honest BLOCKED — live is
// never claimed without a real binary present on disk.
export function validateDaemonProvisioning(
  { binaryPath, datadir, ports, network = 'regtest', bind = LOOPBACK,
    fsExists = existsSync, repoPath = null } = {}) {
  if (network !== 'regtest')
    return { ...fail('DAEMON_NETWORK_NOT_ALLOWED'), live: 'BLOCKED' };
  if (bind !== LOOPBACK)
    return { ...fail('DAEMON_BIND_NOT_LOOPBACK'), live: 'BLOCKED' };
  const b = validateBinaryPath(binaryPath);
  if (!b.ok) return { ...b, live: 'BLOCKED' };
  const d = validateDatadir(datadir, { repoPath });
  if (!d.ok) return { ...d, live: 'BLOCKED' };
  const p = validatePorts(ports);
  if (!p.ok) return { ...p, live: 'BLOCKED' };
  const built = buildDaemonArgs({ datadir, ports: p.ports });
  if (!built.ok) return { ...built, live: 'BLOCKED' };
  let present = false;
  try { present = typeof fsExists === 'function' && fsExists(binaryPath) === true; }
  catch { present = false; }
  if (!present) return { ok: false, error: 'DAEMON_BINARY_ABSENT',
    live: 'BLOCKED', simulationOnly: true, binaryPath, datadir,
    ports: p.ports, args: built.args };
  return { ok: true, live: 'READY_TO_BOOT', simulationOnly: false,
    binaryPath, datadir, ports: p.ports, args: built.args,
    network, bind, shell: false };
}
// Provisioning PLAN only: describes the external-auth writes the init
// tool performs. Generates no secret, writes nothing, logs nothing.
// Auth lands in the datadir (outside repo, validated above) at 0600.
export function createDaemonProvisioningPlan(input = {}) {
  const v = validateDaemonProvisioning(input);
  const datadir = typeof input.datadir === 'string' ? input.datadir : null;
  const plan = Object.freeze({
    live: v.live, executable: v.ok === true,
    binaryPath: input.binaryPath ?? null, datadir,
    args: v.args ?? null, shell: false,
    writes: Object.freeze([
      Object.freeze({ path: datadir ? `${datadir}` : null, kind: 'mkdir', mode: '0700' }),
      Object.freeze({ path: datadir ? `${datadir}/kat.conf` : null, kind: 'config+rpcauth', mode: '0600', outsideRepo: true }),
      Object.freeze({ path: datadir ? `${datadir}/regtest/.cookie` : null, kind: 'rpc-cookie', mode: '0600', outsideRepo: true }),
    ]),
    secretHandling: 'rpcauth generated at init, written 0600 outside repo, never logged, never committed',
    spawn: v.ok ? Object.freeze({ command: input.binaryPath, args: v.args, shell: false }) : null,
  });
  return v.ok ? { ok: true, plan } : { ok: false, error: v.error, live: 'BLOCKED', plan };
}

// Build daemon config text. Loopback-only, regtest-only; any attempt at
// mainnet/testnet or non-loopback bind is rejected fail-closed. Ports
// default only when omitted entirely; a supplied partial object fails.
export function buildDaemonConfig({ datadir, ports, network = 'regtest', bind = LOOPBACK, repoPath = null } = {}) {
  if (network !== 'regtest') return fail('DAEMON_NETWORK_NOT_ALLOWED');
  if (bind !== LOOPBACK) return fail('DAEMON_BIND_NOT_LOOPBACK');
  const d = validateDatadir(datadir, { repoPath });
  if (!d.ok) return d;
  const p = validatePorts(ports === undefined ? DEFAULT_PORTS : ports);
  if (!p.ok) return p;
  ports = p.ports;
  const lines = [
    '# KAT regtest daemon — generated locally, loopback only. DO NOT COMMIT auth.',
    'regtest=1', 'server=1', 'daemon=0', 'listen=0',
    'upnp=0', 'natpmp=0', 'discover=0', 'dnsseed=0',
    // DoS/resource caps (regtest): peer, mempool, orphan, buffer, RPC queue.
    'maxconnections=8', 'maxmempool=50', 'maxorphantx=20',
    'maxsendbuffer=1000', 'maxreceivebuffer=2000', 'mempoolexpiry=24',
    'rpcworkqueue=8', 'rpcthreads=2', 'maxuploadtarget=100',
    `datadir=${datadir}`,
    '[regtest]',
    `rpcbind=${LOOPBACK}`, `rpcport=${ports.rpc}`, 'rpcallowip=127.0.0.1',
    `bind=${LOOPBACK}:${ports.p2p}`, `port=${ports.p2p}`,
    `zmqpubhashblock=tcp://${LOOPBACK}:${ports.zmqBlock}`,
    `zmqpubhashtx=tcp://${LOOPBACK}:${ports.zmqTx}`,
    `zmqpubsequence=tcp://${LOOPBACK}:${ports.zmqSequence}`,
    'txindex=1', 'fallbackfee=0.00001',
    '# rpcauth is appended by the init tool from a locally generated secret;',
    '# the secret itself never enters the repo, logs, or this config template.',
  ];
  return { ok: true, config: lines.join('\n') + '\n', ports, genesis: REGTEST_GENESIS_PARAMS };
}

// rpcauth line per Bitcoin Core format: rpcauth=user:salt$hmac.
// Secret is returned separately for 0600 storage; caller must not log it.
export function generateRpcAuth(user = 'kat-guardians') {
  if (!/^[a-z0-9-]{1,32}$/.test(user)) return fail('DAEMON_BAD_RPC_USER');
  const password = randomBytes(32).toString('base64url');
  const salt = randomBytes(16).toString('hex');
  const hmac = createHmac('sha256', salt).update(password).digest('hex'); // Bitcoin Core rpcauth format
  return { ok: true, user, password, rpcauthLine: `rpcauth=${user}:${salt}$${hmac}`,
    redacted: `rpcauth=${user}:<redacted>` };
}
// Strict rpcauth line format, checked before the init tool writes it:
// exactly rpcauth=<user>:<32-hex salt>$<64-hex hmac>, single line, no
// trailing fields, no newline/config injection, no plaintext password.
export function validateRpcAuthLine(line) {
  if (typeof line !== 'string' || line.length > 160
      || /[\r\n]/.test(line)) return fail('DAEMON_BAD_RPCAUTH_LINE');
  const m = /^rpcauth=([a-z0-9-]{1,32}):([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(line);
  if (!m) return fail('DAEMON_BAD_RPCAUTH_LINE');
  return { ok: true, user: m[1], redacted: `rpcauth=${m[1]}:<redacted>` };
}

// --- Guardian IPC adapters over an injected transport -----------------
// Transport contract: async rpc(method, params), subscribe(topic, cb).
// Real transport = loopback RPC/ZMQ client; tests/simulation inject a
// deterministic fake. Adapters are read/observe + guardrail only.
export function createGuardianIpc(transport, { chainId = DAEMON_CHAIN_ID } = {}) {
  if (!transport || typeof transport.rpc !== 'function') throw new Error('IPC_BAD_TRANSPORT');
  if (chainId !== DAEMON_CHAIN_ID) throw new Error('IPC_CHAIN_NOT_ALLOWED');
  const telemetry = []; // Nexus pipeline sink (bounded)
  const push = (event) => { telemetry.push(Object.freeze({ ...event })); if (telemetry.length > 256) telemetry.shift(); };
  // Malformed/conflicting transport replies fail closed to null/[] at
  // the ministry boundary: a hostile or broken daemon reply can never
  // crash a ministry, be read as a height/tip/fee, or authorize state.
  // Read-only method allowlist only — no write RPC exists here.
  const READ_METHODS = new Set(['getbestblockhash', 'getblockcount',
    'getpeerinfo', 'getconnectioncount', 'getmempoolinfo',
    'estimatesmartfee', 'getblock']);
  const safeRpc = async (method, params = []) => {
    if (!READ_METHODS.has(method)) return null;
    try { return await transport.rpc(method, params); }
    catch { return null; }
  };
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const nonNegInt = (v) => Number.isInteger(v) && v >= 0;

  const sentinel = Object.freeze({
    ministry: 'sentinel',
    async parseHeader(header) {
      const verdict = validateHeader(header);
      push({ ministry: 'sentinel', kind: 'header', ok: verdict.valid, violations: verdict.violations });
      return verdict;
    },
    async tip() { const t = await safeRpc('getbestblockhash');
      return typeof t === 'string' && /^[A-Za-z0-9-]{8,128}$/.test(t)
        ? t : null; },
  });
  const pulse = Object.freeze({
    ministry: 'pulse',
    async peers() { const p = await safeRpc('getpeerinfo');
      return Array.isArray(p) ? p.filter(isObj).slice(0, 256) : []; },
    async connectionCount() { const c = await safeRpc('getconnectioncount');
      return nonNegInt(c) ? c : null; },
  });
  const forge = Object.freeze({
    ministry: 'forge',
    async mempool() { const m = await safeRpc('getmempoolinfo');
      return isObj(m) && nonNegInt(m.size) ? m : null; },
    async feeEstimate(blocks = 6) {
      if (!Number.isInteger(blocks) || blocks < 1 || blocks > 1008)
        return null;
      const f = await safeRpc('estimatesmartfee', [blocks]);
      return isObj(f) && typeof f.feerate === 'number'
        && Number.isFinite(f.feerate) && f.feerate >= 0 ? f : null; },
  });
  const nexus = Object.freeze({
    ministry: 'nexus', readOnly: true,
    async block(hash) {
      if (typeof hash !== 'string' || !/^[A-Za-z0-9-]{8,128}$/.test(hash))
        return null;
      const b = await safeRpc('getblock', [hash]);
      // Conflicting reply (different hash than asked) is rejected.
      return isObj(b) && b.hash === hash ? b : null; },
    async height() { const h = await safeRpc('getblockcount');
      return nonNegInt(h) ? h : null; },
    telemetry: () => [...telemetry],
    ingest(event) { // wallet lock/origin/halt sync into Nexus pipeline
      const allowed = ['wallet_lock', 'wallet_unlock', 'origin_rejected', 'latched_halt', 'operator_reset', 'stasis_latched', 'stasis_reset', 'heartbeat_locked'];
      if (!event || !allowed.includes(event.kind)) return fail('TELEMETRY_KIND_NOT_ALLOWED');
      // Secret-shaped fields never enter telemetry, at any depth.
      let nodes = 0;
      const scan = (v, depth) => {
        if (depth > 4 || ++nodes > 128) return true;
        if (Array.isArray(v)) return v.some((x) => scan(x, depth + 1));
        if (!v || typeof v !== 'object') return false;
        return Object.keys(v).some((k) =>
          /key|seed|mnemonic|password|secret|signature/i.test(k)
          || scan(v[k], depth + 1));
      };
      if (scan(event, 0)) return fail('TELEMETRY_SECRET_FIELD');
      push({ ...event, ministry: 'nexus' });
      return { ok: true };
    },
  });
  const sovereign = Object.freeze({
    ministry: 'sovereign', chainId, finalityDepth: 6,
    // One-way validation: external proof acknowledged only at finality
    // depth on the bound chain; never writes to the ledger.
    verifyBridgeState({ proofChainId, confirmations } = {}) {
      if (proofChainId !== chainId) return fail('BRIDGE_CHAIN_MISMATCH');
      if (!Number.isInteger(confirmations) || confirmations < 6) return fail('BRIDGE_UNFINALIZED');
      return { ok: true, acknowledged: true };
    },
  });
  return Object.freeze({ sentinel, pulse, forge, nexus, sovereign, telemetry: nexus.telemetry });
}

// Nexus treasury stasis interlock: an origin-bypass probe or an
// unauthorized state mutation latches stasis across all five
// ministries at once (treasury view STASIS_LOCKED, consensus
// untouched — monitoring layer only). State snapshots are frozen;
// recovery is authenticated-operator reset only, never automatic.
export const MINISTRIES = Object.freeze(
  ['forge', 'sentinel', 'pulse', 'nexus', 'sovereign']);
export function createStasisInterlock({ nexus = null } = {}) {
  const ministries = (v) => Object.freeze(
    Object.fromEntries(MINISTRIES.map((m) => [m, v])));
  let state = Object.freeze({ stasis: false, treasuryView: 'SYNC',
    ministries: ministries('ACTIVE'), reason: null, origin: null,
    attempts: 0, consensusTouched: false });
  const trip = ({ reason = 'BYPASS_PROBE', origin = null } = {}) => {
    const first = !state.stasis;
    state = Object.freeze({ stasis: true, treasuryView: 'STASIS_LOCKED',
      ministries: ministries('STASIS'),
      reason: first ? String(reason) : state.reason,
      origin: first ? String(origin ?? 'unknown') : state.origin,
      attempts: state.attempts + 1, consensusTouched: false });
    nexus?.ingest({ kind: 'stasis_latched', origin: state.origin,
      reason: state.reason });
    return { ok: false, error: 'STASIS_LOCKED', state };
  };
  return Object.freeze({
    state: () => state,
    get latched() { return state.stasis; },
    trip,
    // Probe check: bypass origin or unauthorized mutation trips.
    check({ origin, allowlist = [], operatorAuthorized, kind } = {}) {
      if (state.stasis) { trip({ reason: state.reason, origin }); return fail('STASIS_LOCKED'); }
      if (!new Set(allowlist).has(origin))
        return trip({ reason: 'ORIGIN_BYPASS', origin });
      if (kind === 'state_mutation' && operatorAuthorized !== true)
        return trip({ reason: 'UNAUTHORIZED_MUTATION', origin });
      return { ok: true, state };
    },
    operatorReset({ operatorAuthorized, operatorId } = {}) {
      if (operatorAuthorized !== true
          || typeof operatorId !== 'string' || !operatorId.trim())
        return fail('STASIS_RESET_AUTHENTICATED_OPERATOR_REQUIRED');
      state = Object.freeze({ stasis: false, treasuryView: 'SYNC',
        ministries: ministries('ACTIVE'), reason: null, origin: null,
        attempts: 0, consensusTouched: false });
      nexus?.ingest({ kind: 'stasis_reset', origin: operatorId.trim() });
      return { ok: true, state };
    },
  });
}

// Broadcast guardrail: allowlisted origin + explicit operator
// authorization required; anything bypassing either is rejected,
// latched into Nexus telemetry, and trips treasury stasis across the
// five ministries. State mutation without operator authorization
// never reaches the daemon.
export function createBroadcastGate({ allowlist = [], nexus = null, stasis = null } = {}) {
  const allowed = new Set(allowlist);
  const interlock = stasis ?? createStasisInterlock({ nexus });
  let halted = false;
  return Object.freeze({
    get halted() { return halted; },
    stasisState: () => interlock.state(),
    authorize({ origin, operatorAuthorized, kind } = {}) {
      const reject = (error, reason) => {
        halted = true;
        nexus?.ingest({ kind: 'latched_halt', origin: String(origin ?? 'unknown'), reason: error });
        interlock.trip({ reason, origin });
        return fail(error);
      };
      if (halted || interlock.latched)
        return fail('BROADCAST_HALTED_OPERATOR_RESET_REQUIRED');
      if (!allowed.has(origin))
        return reject('BROADCAST_ORIGIN_NOT_ALLOWLISTED', 'ORIGIN_BYPASS');
      if (kind === 'state_mutation' && operatorAuthorized !== true)
        return reject('BROADCAST_OPERATOR_AUTH_REQUIRED', 'UNAUTHORIZED_MUTATION');
      return { ok: true };
    },
    operatorReset({ operatorAuthorized, operatorId = 'operator' } = {}) {
      if (operatorAuthorized !== true) return fail('RESET_OPERATOR_AUTH_REQUIRED');
      const r = interlock.operatorReset({ operatorAuthorized, operatorId });
      if (!r.ok) return r;
      halted = false;
      nexus?.ingest({ kind: 'operator_reset' });
      return { ok: true };
    },
  });
}

// Daemon heartbeat guard: pings getblockcount + getbestblockhash.
// Lag beyond maxLagMs, timeout, transport error, or a malformed
// reply latches an immutable frozen LOCKED state (authorized:false).
// A later successful heartbeat alone does NOT unlock: recovery needs
// that success AND an authenticated operator reset. Initial state is
// UNAUTHORIZED until the first successful ping proves the daemon.
export function createDaemonHeartbeat(
  { transport, maxLagMs = 5000, now = Date.now, nexus = null } = {}) {
  if (!transport || typeof transport.rpc !== 'function')
    throw new Error('HEARTBEAT_BAD_TRANSPORT');
  if (!Number.isFinite(maxLagMs) || maxLagMs <= 0)
    throw new Error('HEARTBEAT_BAD_MAX_LAG');
  let state = Object.freeze({ state: 'UNAUTHORIZED', authorized: false,
    latched: false, recoveryReady: false, height: null, tip: null,
    lastOkAt: null, lagMs: null, reason: 'NO_HEARTBEAT_YET' });
  const lock = (reason, lagMs = null) => {
    state = Object.freeze({ ...state, state: 'LOCKED', authorized: false,
      latched: true, recoveryReady: false, lagMs, reason });
    nexus?.ingest({ kind: 'heartbeat_locked', reason });
    return { ok: false, error: 'HEARTBEAT_LOCKED', state };
  };
  return Object.freeze({
    state: () => state,
    guard: () => state.state === 'AUTHORIZED' && state.authorized
      ? { ok: true, state } : fail('HEARTBEAT_NOT_AUTHORIZED'),
    async ping() {
      const start = now();
      let height, tip, timer;
      try {
        [height, tip] = await Promise.race([
          Promise.all([transport.rpc('getblockcount', []),
            transport.rpc('getbestblockhash', [])]),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('HEARTBEAT_TIMEOUT')), maxLagMs);
          }),
        ]);
      } catch (e) {
        return lock(e?.message === 'HEARTBEAT_TIMEOUT'
          ? 'HEARTBEAT_TIMEOUT' : 'HEARTBEAT_TRANSPORT_ERROR',
          Math.max(0, now() - start));
      } finally { clearTimeout(timer); }
      const lagMs = now() - start;
      if (!Number.isInteger(height) || height < 0
          || typeof tip !== 'string' || !/^[A-Za-z0-9-]{8,128}$/.test(tip))
        return lock('HEARTBEAT_MALFORMED_REPLY', lagMs);
      if (!(lagMs >= 0) || lagMs > maxLagMs)
        return lock('HEARTBEAT_LAG_EXCEEDED', lagMs);
      if (state.latched) {
        // Proven alive again, but stays LOCKED until operator reset.
        state = Object.freeze({ ...state, recoveryReady: true, height,
          tip, lastOkAt: now(), lagMs, reason: 'RECOVERY_READY_OPERATOR_RESET_REQUIRED' });
        return { ok: false, error: 'HEARTBEAT_LOCKED_OPERATOR_RESET_REQUIRED', state };
      }
      state = Object.freeze({ state: 'AUTHORIZED', authorized: true,
        latched: false, recoveryReady: false, height, tip,
        lastOkAt: now(), lagMs, reason: null });
      return { ok: true, state };
    },
    operatorReset({ operatorAuthorized, operatorId } = {}) {
      if (operatorAuthorized !== true
          || typeof operatorId !== 'string' || !operatorId.trim())
        return fail('HEARTBEAT_RESET_AUTHENTICATED_OPERATOR_REQUIRED');
      if (state.lastOkAt === null || (state.latched && !state.recoveryReady))
        return fail('HEARTBEAT_RECOVERY_NOT_PROVEN');
      state = Object.freeze({ ...state, state: 'AUTHORIZED',
        authorized: true, latched: false, recoveryReady: false,
        reason: null });
      nexus?.ingest({ kind: 'operator_reset', origin: operatorId.trim() });
      return { ok: true, state };
    },
  });
}

// Deterministic simulated daemon transport (honest stand-in when no
// local binary exists — labeled simulated, never live proof).
export function createSimulatedDaemonTransport({ height = 121 } = {}) {
  const calls = [];
  return {
    simulated: true, calls,
    async rpc(method, params = []) {
      calls.push([method, params]);
      switch (method) {
        case 'getbestblockhash': return 'simulated-tip-' + height;
        case 'getblockcount': return height;
        case 'getpeerinfo': return [{ id: 1, addr: '127.0.0.1:19444', inbound: false }];
        case 'getconnectioncount': return 1;
        case 'getmempoolinfo': return { size: 11, bytes: 101_000, usage: 202_000 };
        case 'estimatesmartfee': return { feerate: 0.00001, blocks: params[0] ?? 6 };
        case 'getblock': return { hash: params[0], height, confirmations: 1 };
        default: throw new Error('SIM_RPC_UNKNOWN_METHOD');
      }
    },
    subscribe() { return () => {}; },
  };
}
