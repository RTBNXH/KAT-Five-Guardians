# KAT One-Click Node Starter (separate from the wallet)


> **Recent work note — 2026-12-30:** this starter is unchanged and stays
> **regtest-only**. Separately, KAT **testnet** joiners opened 2026-12-29
> (portal More → JOIN NETWORK; light / full-node / witness-gateway tiers,
> safe `chain=test` config, 3-gateway witness verifier) and both home RAK
> witness gateways run gateway v2.8. Testnet coins have no value; mainnet
> remains NO-GO. Do not point this regtest starter at testnet/mainnet.

This package starts a **KAT regtest node** on your own device with one
click. It is **not** the wallet extension — no keys, no signing, no
browser. It only runs the node daemon (`katd`) locally.

> **REGTEST ONLY — coins are disposable and have NO VALUE.**
> **MAINNET IS NO-GO** pending premine lock to DeWayn's confirmed
> `kat1…` address + D13 governance approval + external audit.
> **No `katd` binary is included in this package.** The proven binary
> is AuxPoW-era; under the 2026-12-13 RandomX standalone lock it runs
> labelled regtest/testnet only, never publicly as "the KAT node".
> If no binary is found, the starter writes the config and stops with
> an honest `BLOCKED` — it never fakes a running node.

## 1. Pick your device

| Your device | Folder | One-click start |
|---|---|---|
| Windows PC (64-bit) | [`windows/`](windows/README.md) | double-click `START-KAT-NODE.bat` |
| Mac (Apple Silicon or Intel) | [`macos/`](macos/README.md) | double-click `start-kat-node.command` |
| Linux PC / server (64-bit) | [`linux/`](linux/README.md) | `./start-kat-node.sh` |
| Raspberry Pi 4/5 (64-bit OS) | [`raspberry-pi/`](raspberry-pi/README.md) | `./start-kat-node.sh` — **separate track, read its README first** |

Not sure which chip you have? The starter's preflight prints your
OS/architecture and tells you exactly which `katd` build you need
(x86_64 for Intel/AMD, arm64/aarch64 for Apple Silicon / Pi 64-bit).
A binary built for the wrong chip will not start — that is the most
common beginner mistake, and the preflight is there to catch it.

## 2. Beginner mode (default — automated, zero decisions)

1. Unzip this package.
2. Put the `katd` build for your device **in your OS folder**, next to
   the start script (or on your PATH).
3. Run the one-click start for your device (table above).

The starter then, automatically:

- **Preflight:** checks OS/arch, free disk (blocks under 500 MB),
  datadir write access, whether a node is already running (pidfile),
  and whether RPC port 19443 is already taken on this machine.
  ARM/SBC devices (Raspberry Pi class) are detected and get
  low-memory flags (`-dbcache=100 -par=2`, capped peers/mempool).
- **Checksum gate:** if `KAT_DAEMON_SHA256` is set or a
  `katd.sha256` sidecar sits next to the binary, the starter verifies
  SHA-256 before execution and halts on mismatch. No published katd
  hash/signature exists yet, so without one it warns UNVERIFIED.
- **Config:** writes `kat.conf` (0600 where the OS supports it) with
  `regtest=1`, `listen=0` (no inbound peer connections), `upnp=0`/
  `natpmp=0` (no port forwarding), DoS caps (`maxconnections=8`,
  `maxmempool=50`, orphan/buffer/RPC-queue limits), P2P pinned to
  `bind=127.0.0.1:19444`, and RPC/ZMQ
  bound to **127.0.0.1 only** (`rpcbind` + `rpcallowip` under the
  `[regtest]` section). Cookie auth — no password in the file.
  An existing config is kept only if it is already a safe loopback
  regtest config; anything else blocks instead of being overwritten.
- **Launch:** starts `katd -regtest -server=1 -listen=0` in the
  background, records its pid, waits for the RPC port, and prints
  `RUNNING` only when the process is actually alive.

Companion scripts in each folder: **stop** (clean shutdown of the
recorded pid only), **status**, **logs** (`--follow` to watch), and
**reset** (moves the regtest datadir to a timestamped backup —
nothing is deleted; refuses while the node runs).

Check without starting: `--check` (preflight only) or `--dry-run`
(print the plan, write/start nothing).

## 3. Advanced mode (manual overrides, guardrails stay)

```sh
./start-kat-node.sh --advanced -- -printtoconsole -rpcport=19443
./start-kat-node.sh --advanced --foreground
```

Allowlisted flags only: `-regtest -daemon -server -server=1
-printtoconsole -listen=0 -listen=1 -debug=<word> -rpcport=<port>
-port=<port>`, plus `--foreground`. Beginner mode refuses all of
these so nothing is configured by accident. **Both modes refuse**
mainnet/testnet/signet and every non-loopback bind
(`-rpcbind`, `-bind`, `-rpcallowip`, `-externalip`, `-chain`,
`-datadir`, `-conf`, wallet/credential flags) — exit 3. This starter
cannot expose your node to the network; if you need that, you are
past this package and into operator territory.

Environment overrides: `KAT_DAEMON_BIN=/path/to/katd`,
`KAT_REGTEST_DATADIR=/path/to/datadir`.

## 4. Verify the package

`SHA256SUMS.txt` and `manifest.json` list every file with its
SHA-256. Check before you run anything:

```sh
# Linux / macOS / Pi, from inside the unzipped folder:
shasum -a 256 -c SHA256SUMS.txt      # macOS
sha256sum -c SHA256SUMS.txt          # Linux / Pi
```

```bat
:: Windows (compare against SHA256SUMS.txt):
certutil -hashfile windows\START-KAT-NODE.bat SHA256
```

The zip's own SHA-256 is in `dist/release-manifest.json` beside the
zip (a file cannot hash itself, so the in-package manifest lists the
contents, and the dist manifest adds the zip hash).

## 5. Honest limits

- No binary included; no mainnet; regtest coins have no value.
- Windows `.bat` and macOS `.command` paths are written to the same
  contract and statically tested here, but the real proof is running
  them on your device — report what you see.
- Raspberry Pi is a separate track (SSD, power, 64-bit OS) — see its
  README; do not run chain data off the microSD card long-term.
- This starter does not mine, inscribe, or touch any wallet.
