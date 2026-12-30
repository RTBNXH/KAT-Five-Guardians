# KAT Node Starter — Linux


> **Recent work note — 2026-12-30:** this starter is unchanged and stays
> **regtest-only**. Separately, KAT **testnet** joiners opened 2026-12-29
> (portal More → JOIN NETWORK; light / full-node / witness-gateway tiers,
> safe `chain=test` config, 3-gateway witness verifier) and both home RAK
> witness gateways run gateway v2.8. Testnet coins have no value; mainnet
> remains NO-GO. Do not point this regtest starter at testnet/mainnet.

**REGTEST ONLY — no value. Mainnet NO-GO. No `katd` binary included.**
This is the node starter, separate from the wallet extension.

## Beginner (one command)

```sh
unzip kat-node-starter.zip
cd kat-node-starter/linux
cp /path/to/katd .          # build matching your arch (preflight tells you)
./start-kat-node.sh
```

x86_64 PCs/servers need an x86_64 build; ARM boards/servers need
arm64/aarch64. It checks disk space (blocks under 500 MB free),
already-running node, and RPC port 19443; writes
`~/.kat-regtest/kat.conf` (regtest, `listen=0`, RPC/ZMQ on 127.0.0.1
only, cookie auth, 0600); launches in the background; prints
`RUNNING` with its pid. Missing binary = config written + honest
`BLOCKED`, not running.

- `./stop-kat-node.sh` — clean stop of the recorded pid only.
- `./status-kat-node.sh` — running or not, datadir, port.
- `./logs-kat-node.sh --follow` — watch logs (Ctrl-C stops watching).
- `./reset-kat-node.sh` — moves regtest data to a timestamped backup
  (type `RESET`; nothing deleted; refuses while running).

No systemd unit is installed and nothing runs as root — this is a
user-level regtest starter, deliberately.

## Advanced

```sh
./start-kat-node.sh --check
./start-kat-node.sh --dry-run
./start-kat-node.sh --advanced -- -printtoconsole -rpcport=19443
./start-kat-node.sh --advanced --foreground
```

Allowlisted flags only; mainnet/testnet/signet and non-loopback
binds are refused (exit 3) in both modes. Overrides:
`KAT_DAEMON_BIN=/path/to/katd`,
`KAT_REGTEST_DATADIR=/path/to/datadir`.
Verify first: `sha256sum -c ../SHA256SUMS.txt` from the package root.
