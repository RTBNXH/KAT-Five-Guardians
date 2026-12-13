# Daemon Provisioning Hardening — 2026-12-13

Guardians half only. Wallet repo untouched. Not pushed.

## Live status: BLOCKED (honest)

No KAT daemon binary exists on this machine (`KAT_DAEMON_BIN` unset;
no `katd`/`bitcoind`/`litecoind` on PATH). **Live daemon: BLOCKED.**
Nothing here is live proof; the simulation transport is a labeled
stand-in. `READY_TO_BOOT` is returned only when an injected/real
`fsExists` confirms the binary is present on disk — presence is
never assumed and live is never claimed without it.

## `validateDaemonProvisioning({binaryPath, datadir, ports, network, bind, fsExists, repoPath})`

In `src/daemon-binding.js`, run before any init/write/spawn:

- **binaryPath**: absolute only, plain charset `[A-Za-z0-9._/-]`
  (every shell metacharacter — `; & | $ \` \ " ' < > ( ) { } [ ] * ? ! # ~`,
  space, newline — fails), no `.`/`..` segments, no `//`, no trailing
  slash, ≤512 chars. Spawn is `shell:false` with an argv array; no
  interpolation anywhere.
- **datadir**: same path rules, ≤200 chars, system roots rejected
  (`/etc /usr /bin /sbin /proc /sys /dev /boot`), and auth/config
  must live **outside the repo** — the repo path (when supplied) and
  any path carrying a `kat-five-guardians` segment are rejected.
- **ports**: a supplied object must be **complete** — all five
  required endpoints (`rpc, p2p, zmqBlock, zmqTx, zmqSequence`)
  present, no missing keys, no extra keys, integers, non-privileged
  (≥1024), ≤65535, unique. Partial objects are rejected
  (`DAEMON_MISSING_PORT_*`), never silently merged, so init can
  never bind an unintended endpoint. (`buildDaemonConfig` defaults
  ports only when the object is omitted entirely.)
- **network/bind**: `regtest` + `127.0.0.1` only; anything else is
  `live: 'BLOCKED'`.
- **exists check**: injectable `fsExists` (defaults to `existsSync`);
  absent binary → `{ok:false, error:'DAEMON_BINARY_ABSENT',
  live:'BLOCKED', simulationOnly:true}` with the validated args
  still shown for review.

### Exact args builder

`buildDaemonArgs` emits exactly, frozen:

```
-regtest -server=1 -datadir=<datadir>
-rpcbind=127.0.0.1 -rpcport=<rpc> -rpcallowip=127.0.0.1
-bind=127.0.0.1:<p2p> -port=<p2p>
-zmqpubhashblock=tcp://127.0.0.1:<zmqBlock>
-zmqpubhashtx=tcp://127.0.0.1:<zmqTx>
-zmqpubsequence=tcp://127.0.0.1:<zmqSequence>
```

No code path can emit a mainnet/testnet or non-loopback argument.
The init tool appends only `-conf=<datadir>/kat.conf` at spawn.

## rpcauth external

- `generateRpcAuth` (existing): HMAC-SHA256, Bitcoin Core format.
- `validateRpcAuthLine(line)` (new): strict
  `rpcauth=<user>:<32-hex salt>$<64-hex hmac>`, single line, no
  trailing fields, no newline/config injection, no plaintext.
  Checked by the init tool before writing; returns redacted form.
- `createDaemonProvisioningPlan(...)` (new): plan only — generates
  no secret, writes nothing. Writes described: datadir mkdir `0700`,
  `<datadir>/kat.conf` (config+rpcauth) `0600` outside repo,
  `<datadir>/regtest/.cookie` `0600` outside repo; secret generated
  at init, never logged, never committed. `spawn` is `null` unless
  provisioning validated with a present binary.
- `tools/daemon-regtest-init.mjs`: provisioning gate runs **before**
  any write/spawn. A named-but-absent or metacharacter binary exits
  1 with `live daemon BLOCKED: … (binary not booted, nothing
  written)`. Unset binary writes the loopback regtest config
  (0700/0600 verified) and runs the simulation harness, labeled
  BLOCKED/not live proof. Output verified secret-free.

## Heartbeat guard

`createDaemonHeartbeat({transport, maxLagMs, now, nexus})` pings
`getblockcount` + `getbestblockhash`. Initial state `UNAUTHORIZED`
(no proof, no authorization; reset cannot authorize before the
first successful ping). Lag > `maxLagMs` (injected clock), timeout,
transport error, or malformed reply latches an **immutable frozen**
`LOCKED` state (`authorized:false`) and ingests `heartbeat_locked`
into Nexus telemetry. Recovery requires **both** a successful
heartbeat after the latch (`recoveryReady`) **and** an authenticated
operator reset (`operatorAuthorized:true` + non-empty `operatorId`);
a good ping alone never unlocks.

## Bypass probe → Nexus treasury stasis

`createStasisInterlock({nexus})`: an origin-bypass probe or an
unauthorized state mutation (even from an allowlisted origin)
latches stasis across all five ministries at once —
`forge/sentinel/pulse/nexus/sovereign` all `STASIS`, treasury view
`STASIS_LOCKED`, `consensusTouched:false` (monitoring layer only) —
and ingests `stasis_latched` into Nexus telemetry. Snapshots are
frozen; first reason/origin retained, attempts counted. Reset is
authenticated-operator only. `createBroadcastGate` now owns/accepts
an interlock and trips it on every rejection; gate reset clears it
only with operator authorization.

## Portal wallet prompt

`personal_sign` removed from the WalletConnect session prompt in
the `tools/build-website.mjs` generator — methods are now
`["kat_signPsbt"]` only. Regenerated: `website/index.html`,
`docs/index.html`, and `../8ie8ie-portal-lite.html` byte-identical
(md5 `1d1300631e09a9bb60e76e4b3b303904`, 261,971 B, idempotent
rebuild verified). Site check added:
`wallet prompt kat_signPsbt only no personal_sign`.

## Verification

- `node tests/run.mjs` — **124/124** (was 120; +4: provisioning
  strict paths/ports/args/BLOCKED, rpcauth+plan, heartbeat
  lag/timeout/error latch+recovery, stasis across five ministries;
  portal test now also asserts no `personal_sign`).
- `node website/check-site.mjs` — **144/144** (was 143; +1).
- Init tool exercised: absent binary → exit 1, nothing written;
  metacharacter binary → exit 1; unset → simulation pass, modes
  700/600/600, no secret in output.

Regtest only. Mainnet not live. No consensus, difficulty, finality,
or ledger mutation from any of this — Guardians remain the
monitoring/visualization layer. Outside audit still gates mainnet.
