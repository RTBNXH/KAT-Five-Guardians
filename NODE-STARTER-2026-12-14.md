# KAT One-Click Node Starter — 2026-12-14

Separate package, not the wallet: [`node-starter/`](node-starter/README.md)
+ downloadable [`node-starter/dist/kat-node-starter.zip`](node-starter/dist/kat-node-starter.zip)
(rebuild: `node tools/build-node-starter.mjs`, deterministic).

**What it is:** device picker (Windows / macOS / Linux / Raspberry Pi
separate track), beginner automated regtest default (`listen=0`,
RPC/ZMQ loopback-only under `[regtest]`, cookie auth), advanced
allowlisted overrides, preflight (OS/arch + which binary build you
need, disk ≥500 MB block, already-running pidfile, RPC port free),
stop/status/logs/reset scripts per OS (reset = timestamped backup
move, refuses while running; stop = recorded pid only),
`manifest.json` + `SHA256SUMS.txt` in-package and
`dist/release-manifest.json` carrying the zip SHA-256.

**Honest labels:** REGTEST ONLY, no value, mainnet NO-GO, **no katd
binary included** (missing binary = config written + `BLOCKED`
exit 2, never a faked running node), proven binary AuxPoW-era under
the 2026-12-13 RandomX standalone lock. Pi track: 64-bit OS, SSD not
microSD, official power supply, no port forwarding.

**Verified here:** package builds byte-identical twice, checksums
verify, zip opens (31 entries), full Linux lifecycle against a fake
katd (dry-run/check/refusals/start/already-running/reset-refusal/
status/logs/stop/reset/missing-binary BLOCKED) in the test suite.
**Not verified here:** real katd boot (no binary), Windows `.bat`
and macOS `.command` on real devices — same contract, statically
checked; operator device run is the proof. Not pushed.
