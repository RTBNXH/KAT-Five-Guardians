# KAT Node Starter — Raspberry Pi (separate track)

**REGTEST ONLY — no value. Mainnet NO-GO. No `katd` binary included.**
This is the node starter, separate from the wallet extension.
The Pi is its own track because the hardware mistakes are different:

> **Recent work note — 2026-12-30:** Ivan's two RAK7248 WisGate Pi 4 home
> nodes run katd + witness gateways (gateway2/gateway3) on KAT **testnet**,
> gateway v2.8 installed 2026-12-29 with witness keys preserved and
> indexer lag 0. That is separate from this **regtest-only** starter;
> testnet coins have no value and mainnet remains NO-GO.
wrong OS bitness, chain data on the microSD card, and weak power
supplies are what kill Pi nodes — not the software.

## Hardware checklist (before you start)

- **Board:** Raspberry Pi 4 or 5, 4 GB RAM or more.
- **OS:** 64-bit Raspberry Pi OS. A 32-bit OS (`armv7l`) has no
  supported `katd` build — the preflight will warn you. Check with
  `uname -m`: you want `aarch64`.
- **Storage:** put the datadir on a **USB 3 SSD**, not the microSD
  card. Chain/log writes wear microSD out and are slow on it.
  Mount the SSD permanently (e.g. `/mnt/kat-ssd`, ext4, via
  `/etc/fstab` UUID) and start with
  `KAT_REGTEST_DATADIR=/mnt/kat-ssd/kat-regtest ./start-kat-node.sh`.
  Regtest is small, but build the right habit now.
- **Power:** the official supply for your board (Pi 5: 27 W USB-C;
  Pi 4: 15 W USB-C). Undervoltage causes random crashes and data
  corruption, especially with an SSD attached.
- **Cooling:** case with airflow or a fan for sustained runs.
- **Network:** ethernet preferred. Nothing here needs port
  forwarding — RPC is loopback-only and `listen=0` by default.
  **Do not port-forward RPC. Ever.**

## Beginner (one command)

```sh
unzip kat-node-starter.zip
cd kat-node-starter/raspberry-pi
cp /path/to/katd .          # aarch64 build
KAT_REGTEST_DATADIR=/mnt/kat-ssd/kat-regtest ./start-kat-node.sh
```

Without the env var it defaults to `~/.kat-regtest` (microSD) and
warns you. It checks disk space, already-running node, and RPC port
19443; writes `kat.conf` (regtest, `listen=0`, RPC/ZMQ on 127.0.0.1
only, cookie auth, 0600); launches in the background; prints
`RUNNING` with its pid. Missing binary = config written + honest
`BLOCKED`, not running. No arm64 `katd` build is published yet —
until one is, this track is ready-to-run the moment the binary
exists, and says so instead of faking it.

- `./stop-kat-node.sh` — clean stop; **always stop before unplugging**.
- `./status-kat-node.sh`, `./logs-kat-node.sh --follow`.
- `./reset-kat-node.sh` — timestamped backup move, refuses running.

## Advanced

```sh
./start-kat-node.sh --check
./start-kat-node.sh --advanced -- -printtoconsole -rpcport=19443
```

Same allowlist and refusals as every other device: no
mainnet/testnet/signet, no non-loopback binds, exit 3.
ARM/SBC detection adds `-dbcache=100 -par=2` plus peer/mempool caps.
Verify first: `sha256sum -c ../SHA256SUMS.txt` from the package root.
Set `KAT_DAEMON_SHA256=<hash>` (or ship `katd.sha256`) and the starter
halts on any binary checksum mismatch before execution.
