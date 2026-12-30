# KAT Node Starter — macOS


> **Recent work note — 2026-12-30:** this starter is unchanged and stays
> **regtest-only**. Separately, KAT **testnet** joiners opened 2026-12-29
> (portal More → JOIN NETWORK; light / full-node / witness-gateway tiers,
> safe `chain=test` config, 3-gateway witness verifier) and both home RAK
> witness gateways run gateway v2.8. Testnet coins have no value; mainnet
> remains NO-GO. Do not point this regtest starter at testnet/mainnet.

**REGTEST ONLY — no value. Mainnet NO-GO. No `katd` binary included.**
This is the node starter, separate from the wallet extension.

## Beginner (one click)

1. Unzip the package (keep the folder structure).
2. Put the `katd` build for your Mac in this `macos/` folder.
   Apple Silicon (M1/M2/M3/M4) needs an **arm64** build; Intel Macs
   need **x86_64**. The starter's preflight prints which one you are.
3. Double-click **`start-kat-node.command`**.

First run: macOS Gatekeeper blocks unsigned downloads. Right-click
the `.command` file → **Open** → **Open** again, only if you got this
package from DeWayn/RTBNXH and `shasum -a 256 -c ../SHA256SUMS.txt`
passes. If the binary itself is quarantined:
`xattr -d com.apple.quarantine ./katd` (same trust condition).

It checks disk space, already-running node, and RPC port 19443;
writes `~/Library/Application Support/KAT-regtest/kat.conf`
(regtest, `listen=0`, RPC/ZMQ on 127.0.0.1 only, cookie auth, 0600);
launches the node in the background; prints `RUNNING` with its pid.
Missing binary = config written + honest `BLOCKED`, not running.

- `stop-kat-node.command` / `.sh` — clean stop of the recorded pid.
- `status-kat-node.command` / `.sh` — running or not, datadir, port.
- `logs-kat-node.command` / `.sh` — last log lines (`--follow`).
- `reset-kat-node.sh` — moves regtest data to a timestamped backup
  (type `RESET`; nothing deleted; refuses while running).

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
