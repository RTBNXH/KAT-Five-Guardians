// Daemon regtest binding + Guardian IPC adapters + telemetry guardrail
// sync (2026-12-13). Local only: loopback RPC/ZMQ config, regtest only,
// guardians remain monitoring/visualization (DECISIONS-2026-12-13) —
// no consensus, difficulty, finality, or ledger mutation from here.
// Auth secrets are generated locally by the init tool, written 0600
// outside the repo, never committed or logged; this module only ever
// handles redacted config.
import { KAT_GENESIS_RULES, validateHeader } from './sentinel-validation.js';
import { createHmac, randomBytes } from 'node:crypto';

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

// Build daemon config text. Loopback-only, regtest-only; any attempt at
// mainnet/testnet or non-loopback bind is rejected fail-closed.
export function buildDaemonConfig({ datadir, ports = DEFAULT_PORTS, network = 'regtest', bind = LOOPBACK } = {}) {
  if (network !== 'regtest') return fail('DAEMON_NETWORK_NOT_ALLOWED');
  if (bind !== LOOPBACK) return fail('DAEMON_BIND_NOT_LOOPBACK');
  if (typeof datadir !== 'string' || !/^\/[A-Za-z0-9._\/-]+$/.test(datadir)) return fail('DAEMON_BAD_DATADIR');
  for (const k of Object.keys(DEFAULT_PORTS)) {
    const v = ports?.[k];
    if (!Number.isInteger(v) || v < 1024 || v > 65535) return fail(`DAEMON_BAD_PORT_${k}`);
  }
  if (new Set(Object.values(ports)).size !== Object.values(ports).length) return fail('DAEMON_PORT_COLLISION');
  const lines = [
    '# KAT regtest daemon — generated locally, loopback only. DO NOT COMMIT auth.',
    'regtest=1', 'server=1', 'daemon=0', 'listen=1',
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

// --- Guardian IPC adapters over an injected transport -----------------
// Transport contract: async rpc(method, params), subscribe(topic, cb).
// Real transport = loopback RPC/ZMQ client; tests/simulation inject a
// deterministic fake. Adapters are read/observe + guardrail only.
export function createGuardianIpc(transport, { chainId = DAEMON_CHAIN_ID } = {}) {
  if (!transport || typeof transport.rpc !== 'function') throw new Error('IPC_BAD_TRANSPORT');
  if (chainId !== DAEMON_CHAIN_ID) throw new Error('IPC_CHAIN_NOT_ALLOWED');
  const telemetry = []; // Nexus pipeline sink (bounded)
  const push = (event) => { telemetry.push(Object.freeze({ ...event })); if (telemetry.length > 256) telemetry.shift(); };

  const sentinel = Object.freeze({
    ministry: 'sentinel',
    async parseHeader(header) {
      const verdict = validateHeader(header);
      push({ ministry: 'sentinel', kind: 'header', ok: verdict.valid, violations: verdict.violations });
      return verdict;
    },
    async tip() { return transport.rpc('getbestblockhash', []); },
  });
  const pulse = Object.freeze({
    ministry: 'pulse',
    async peers() { const p = await transport.rpc('getpeerinfo', []); return Array.isArray(p) ? p : []; },
    async connectionCount() { return transport.rpc('getconnectioncount', []); },
  });
  const forge = Object.freeze({
    ministry: 'forge',
    async mempool() { return transport.rpc('getmempoolinfo', []); },
    async feeEstimate(blocks = 6) { return transport.rpc('estimatesmartfee', [blocks]); },
  });
  const nexus = Object.freeze({
    ministry: 'nexus', readOnly: true,
    async block(hash) { return transport.rpc('getblock', [hash]); },
    async height() { return transport.rpc('getblockcount', []); },
    telemetry: () => [...telemetry],
    ingest(event) { // wallet lock/origin/halt sync into Nexus pipeline
      const allowed = ['wallet_lock', 'wallet_unlock', 'origin_rejected', 'latched_halt', 'operator_reset'];
      if (!event || !allowed.includes(event.kind)) return fail('TELEMETRY_KIND_NOT_ALLOWED');
      // Secret-shaped fields never enter telemetry.
      for (const k of Object.keys(event)) {
        if (/key|seed|mnemonic|password|secret|signature/i.test(k)) return fail('TELEMETRY_SECRET_FIELD');
      }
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

// Broadcast guardrail: allowlisted origin + explicit operator
// authorization required; anything bypassing either is rejected and
// latched into Nexus telemetry. State mutation without operator
// authorization never reaches the daemon.
export function createBroadcastGate({ allowlist = [], nexus = null } = {}) {
  const allowed = new Set(allowlist);
  let halted = false;
  return Object.freeze({
    get halted() { return halted; },
    authorize({ origin, operatorAuthorized, kind } = {}) {
      const reject = (error) => {
        halted = true;
        nexus?.ingest({ kind: 'latched_halt', origin: String(origin ?? 'unknown'), reason: error });
        return fail(error);
      };
      if (halted) return fail('BROADCAST_HALTED_OPERATOR_RESET_REQUIRED');
      if (!allowed.has(origin)) return reject('BROADCAST_ORIGIN_NOT_ALLOWLISTED');
      if (kind === 'state_mutation' && operatorAuthorized !== true) return reject('BROADCAST_OPERATOR_AUTH_REQUIRED');
      return { ok: true };
    },
    operatorReset({ operatorAuthorized } = {}) {
      if (operatorAuthorized !== true) return fail('RESET_OPERATOR_AUTH_REQUIRED');
      halted = false;
      nexus?.ingest({ kind: 'operator_reset' });
      return { ok: true };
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
