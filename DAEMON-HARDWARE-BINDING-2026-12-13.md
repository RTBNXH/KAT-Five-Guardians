# Daemon + Hardware Binding — 2026-12-13

Local only. Regtest only. No mainnet, real device, or real keys.
Guardians remain monitoring/visualization; consensus untouched.

## 1. Daemon regtest initialization
- `tools/daemon-regtest-init.mjs` + `src/daemon-binding.js`
  `buildDaemonConfig()`: `-regtest`, RPC/ZMQ on 127.0.0.1 only
  (rpc 19443, p2p 19444, zmq block/tx/sequence 28332–28334),
  `rpcallowip=127.0.0.1`. Mainnet and non-loopback binds rejected
  fail-closed (`DAEMON_NETWORK_NOT_ALLOWED`, `DAEMON_BIND_NOT_LOOPBACK`).
- Auth: `generateRpcAuth()` creates a local rpcauth secret + cookie,
  written 0600 to `~/.kat-regtest/` (outside repo), never committed
  or logged; only the redacted form is ever printed.
- Deterministic genesis recorded in `REGTEST_GENESIS_PARAMS`: chain
  `kat:regtest`, genesis
  `52244effc0295b498697a67ca9fae4d9834f5100933cef4c43a66499a08ccce4`,
  21M cap, 12.375 reward, 840,000 halving, 210,000 premine, SLIP-0044 3001.
- Boot: if `KAT_DAEMON_BIN` points at an existing local binary it is
  spawned `-regtest` loopback. **No local daemon binary was found on
  this machine**, so the honest simulation harness ran instead
  (`runDaemonBindingSimulation()`, PASS) — not live-node proof.

## 2. Guardian IPC binding
`createGuardianIpc(transport)` over injected RPC/ZMQ transport:
SENTINEL header parsing vs native genesis rules, PULSE peer info,
FORGE mempool/fee-market reads, NEXUS read-only block/height +
telemetry sink, SOVEREIGN bridge bound to `kat:regtest` with
confirmation-depth finality (6) one-way validation.

## 3. Telemetry guardrail sync
Wallet lock/unlock, origin rejection, latched halt, operator reset
ingest into the Nexus pipeline; secret-shaped fields rejected.
`createBroadcastGate()`: non-allowlisted origin or state mutation
without explicit operator authorization is rejected and latched;
only authenticated operator reset clears it.

## Verification
Guardians tests 118/118, site 143/143. Simulation PASS (all checks).
Wallet side: see KATORDINALS-WALLET `WALLET-WEBHID-BRIDGE-2026-12-13.md`.

## Blockers
Real daemon binary + live regtest boot, real ZMQ socket client,
physical hardware devices, external audit gating mainnet.
