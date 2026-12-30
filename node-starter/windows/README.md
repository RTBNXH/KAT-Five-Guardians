# KAT Node Starter — Windows


> **Recent work note — 2026-12-30:** this starter is unchanged and stays
> **regtest-only**. Separately, KAT **testnet** joiners opened 2026-12-29
> (portal More → JOIN NETWORK; light / full-node / witness-gateway tiers,
> safe `chain=test` config, 3-gateway witness verifier) and both home RAK
> witness gateways run gateway v2.8. Testnet coins have no value; mainnet
> remains NO-GO. Do not point this regtest starter at testnet/mainnet.

**REGTEST ONLY — no value. Mainnet NO-GO. No `katd.exe` included.**
This is the node starter, separate from the wallet extension.

## Beginner (one click)

1. Unzip the package (keep the folder structure).
2. Put `katd.exe` for your Windows chip in this `windows\` folder.
   The starter prints your architecture: `AMD64` needs an x86_64
   build, `ARM64` needs an arm64 build. Wrong chip = won't start.
3. Double-click **`START-KAT-NODE.bat`**.

It checks disk space, already-running node, and RPC port 19443;
writes `%USERPROFILE%\.kat-regtest\kat.conf` (regtest, `listen=0`,
RPC/ZMQ on 127.0.0.1 only, cookie auth); launches the node hidden in
the background; and prints `RUNNING` with its pid. If `katd.exe` is
missing it writes the config and stops `BLOCKED` — honestly not
running.

- `STOP-KAT-NODE.bat` — clean stop of the recorded pid only.
- `STATUS-KAT-NODE.bat` — running or not, datadir, port.
- `LOGS-KAT-NODE.bat` — last log lines (`--follow` to watch).
- `RESET-KAT-NODE.bat` — moves regtest data to a timestamped backup
  (type `RESET`; nothing deleted; refuses while running).

Windows SmartScreen may warn about an unsigned `.bat`/`.exe` from the
internet: choose *More info → Run anyway* only if you got this
package from DeWayn/RTBNXH and the SHA-256 in `..\SHA256SUMS.txt`
matches (`certutil -hashfile START-KAT-NODE.bat SHA256`).

## Advanced

From a terminal in this folder:

```bat
START-KAT-NODE.bat --check
START-KAT-NODE.bat --dry-run
START-KAT-NODE.bat --advanced -- -printtoconsole -rpcport=19443
START-KAT-NODE.bat --advanced --foreground
```

Allowlisted flags only; mainnet/testnet/signet and non-loopback
binds are refused (exit 3) in both modes. Overrides:
`set KAT_DAEMON_BIN=C:\path\katd.exe`,
`set KAT_REGTEST_DATADIR=D:\kat-regtest`.
