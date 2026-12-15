# KAT Opt-In CPU Mining Architecture — 2026-12-14

Design only. **No live mining, no mainnet, no pool, no binary shipped by
this document.** KAT remains pre-audit, testnet/regtest only, mainnet
NO-GO. This specifies how an opt-in RandomX CPU mining module would be
built for the desktop and extension wallets if DeWayn approves it after
the RandomX katd integration (`RANDOMX-BUILD-PHASE-2026-12-14.md`) and
the outside audit gate.

Locked direction it builds on (2026-12-13): RandomX standalone/native,
no AuxPoW bridge. Guardians never modify consensus; mining is a client
feature, not a Guardian power.

## 1. Non-negotiable rules

1. **Strictly opt-in, default OFF.** Fresh install, upgrade, restore,
   and every new device start with mining disabled. No setting,
   migration, sync bundle, or remote config may turn it on.
2. **No silent mining, ever.** Mining runs only while a visible
   indicator is shown (desktop tray/window badge; extension badge +
   popup state). Closing the indicator's host stops mining unless the
   user explicitly chose "keep mining in tray" on desktop.
3. **Keys never reach the miner.** Private keys, mnemonic seed,
   vault blob, wallet password, and session tokens are inaccessible to
   the mining process by construction (separate process, §5), not by
   convention. The miner receives only public data (§5.3).
4. **Payout address is public data only.** The miner is handed a
   receive address string the wallet derived. It cannot derive,
   enumerate, or change addresses.
5. **No pool credentials to leak.** There is no pool account, API key,
   or password. If pool mining is ever offered, the Stratum username
   is the public payout address and the password field is the literal
   `x` (industry convention) — nothing secret exists to steal.
6. **Hardware protection outranks hashrate.** Thermal/battery/CPU
   limits (§4) throttle or stop mining automatically; the user can
   lower limits but cannot raise them past hard caps.
7. **Honest labelling.** Testnet/regtest coins have no value; the UI
   says so wherever mining is offered. No earnings estimates, no
   price/return claims, UNKNOWN where there is no live data.

## 2. Where mining can and cannot run (honest platform limits)

### 2.1 Desktop (Tauri shell) — primary home

The desktop client (`KAT-MULTIPLATFORM-ARCHITECTURE-2026-12-14.md`)
runs the miner as a **separate sandboxed sidecar process** (§5).
Full RandomX fast mode needs a ~2 GB dataset + 256 MB cache per
seed epoch; light mode needs the 256 MB cache only and hashes
identically, slower. Desktop defaults to light mode; fast mode is a
separate explicit opt-in with a RAM warning. CPU threads are capped
(§4). This is the only surface where sustained mining is realistic.

### 2.2 Browser extension (MV3) — control panel, not a miner

Honest limits, stated plainly so nobody designs against fiction:

- MV3 service workers are killed after ~30 s idle and cannot hold a
  long-running compute loop; there is no persistent background page.
- Offscreen documents exist but are for DOM/audio-style APIs, are
  single-instance, and are not a sanctioned always-on compute host;
  Chrome may terminate them and store policy treats hidden resource
  use harshly.
- RandomX in WASM: light mode's 256 MB cache plus JIT-less WASM
  execution makes hashrate a small fraction of native, at full
  battery/thermal cost. Extension CSP also restricts WASM/JIT
  (`wasm-unsafe-eval` must be declared and justified at store review).
- Browser/store policy: undisclosed or background mining is a
  removal/ban risk for the whole wallet listing.

Therefore the extension **does not mine in the background**. Its
mining surface is:

1. **Settings + status mirror**: opt-in toggle (default off),
   thermal/CPU limits, payout address display, live status read from
   the paired desktop miner over the existing exact-origin,
   consent-gated channel. Toggling in the extension sends a signed,
   user-confirmed start/stop command to the desktop sidecar; the
   extension itself hashes nothing.
2. **Optional foreground demo (regtest only, if ever built)**: a
   WASM light-mode worker inside the open popup/options page, running
   only while that page is visible and focused, hard-capped at
   1 thread and a short session timer, stopping the instant the page
   closes or loses visibility. Labelled a test/demo, never earnings.
   This is explicitly **not** in scope until after audit; the
   default recommendation is to skip it.

### 2.3 Web wallet / portal — no mining

The ephemeral web wallet and the 8IE8IE portal never mine. No WASM
miner is loaded by the portal, for any visitor, under any setting.
A public page that can hash is a cryptojacking surface even with a
toggle; the portal's job is display and consent, not compute.

### 2.4 Android — deferred

Not in this design's scope. Phone thermals, battery, and Play policy
on on-device mining make it a separate decision for DeWayn later;
the architecture below (isolated process, public-data-only IPC)
is the pattern it would have to follow.

## 3. Opt-in flow and settings

### 3.1 First enable (desktop)

1. Settings → Mining shows state **Off** and a plain-language panel:
   what mining does, that it uses CPU/electricity and makes heat,
   testnet coins have no value, keys are never given to the miner.
2. User presses **Enable mining** → consent sheet restating the
   above + chosen limits (threads, CPU %, temperature cap, battery
   rule) → user confirms with wallet unlock (proves presence; the
   password is used by the wallet process only and never passed on).
3. Only then is `mining.enabled=true` persisted, on this device only.
   It is **never synced** (the optional encrypted prefs bundle
   excludes mining state by schema) and never restored onto a new
   device as enabled.
4. Starting a session is a separate explicit **Start** action each
   time, unless the user separately opts into "start on launch"
   (default off, desktop only, still shows the indicator).

### 3.2 Settings schema (per-device, local only)

```json
{
  "mining": {
    "enabled": false,
    "startOnLaunch": false,
    "mode": "solo-local-node",
    "threads": 1,
    "cpuCapPercent": 50,
    "tempCapC": 80,
    "pauseOnBattery": true,
    "pauseBelowBatteryPercent": 50,
    "pauseWhenUserActive": false,
    "fastModeDataset": false
  }
}
```

- `enabled:false` is the schema default; unknown/missing/corrupt
  settings parse as **off** (fail-closed), never on.
- Hard caps enforced in the sidecar as well as the UI, so a tampered
  settings file cannot exceed them: threads ≤ physical cores − 1
  (min 1 reserved for the OS/wallet), `cpuCapPercent` ≤ 90,
  `tempCapC` ≤ 90, session auto-stop after 24 h continuous mining
  requiring a fresh Start.
- Disabling is one click, immediate (SIGTERM-equivalent to the
  sidecar, §5.4), and does not require unlock.

### 3.3 Payout address

Wallet derives a dedicated mining receive address (own derivation
index, labelled "Mining payout" in the wallet) and passes only that
address string to the miner. Rotating it is a wallet action; the
miner accepts a new address only over the authenticated IPC channel
(§5.3) and echoes it back for UI display so a mismatch is visible.

## 4. Thermal management and auto-throttling

Layered, in priority order — any layer can throttle or stop;
none can override a stricter layer:

1. **Thread + duty-cycle cap (always on).** Miner runs at most
   `threads` workers and duty-cycles them to `cpuCapPercent`
   (work slice / sleep slice per 100 ms window). This bounds heat
   even where no temperature sensor exists.
2. **Temperature feedback (where the OS exposes it).**
   Windows: WMI/thermal zones where available; macOS: SMC via
   IOKit (may require entitlement — if unavailable, fall back to
   layer 1 + 3); Linux: `/sys/class/thermal` + hwmon. Policy with
   hysteresis: at `tempCapC − 5` halve duty cycle; at `tempCapC`
   pause; resume only below `tempCapC − 10` for 60 s. Sensor read
   failure = treat as hot (fail-closed to layer-1 minimums).
3. **OS pressure signals.** Pause/throttle on: battery power (if
   `pauseOnBattery`), low battery, OS thermal-state notifications
   (macOS `ProcessInfo.thermalState` serious/critical; Windows
   power throttling / efficiency mode), system sleep/hibernate
   (stop; do not auto-resume on wake unless startOnLaunch and
   conditions re-check pass), and high foreground CPU load if
   `pauseWhenUserActive` is set.
4. **Watchdog.** Wallet process heartbeats the sidecar every 5 s;
   missed heartbeats, sidecar crash, or IPC schema violation →
   sidecar killed, mining state shown as stopped with reason.
   The sidecar also self-terminates if its parent dies (no orphan
   miners).

UI shows live state honestly: hashrate (measured, labelled
approximate), threads, duty cycle, temperature if known else
UNKNOWN, throttle reason when throttled ("Paused: temperature",
"Throttled: battery"). No projected earnings.

## 5. Isolation: sandboxed miner, keys inaccessible

### 5.1 Process boundary

```
┌─────────────────────────────┐      IPC (schema-exact, §5.3)
│ Wallet process (Tauri)      │ ◄──────────────────────────┐
│ vault, seed, signing, UI    │                            │
└─────────────────────────────┘                            │
                                                    ┌──────┴───────────────┐
   local katd (loopback RPC,                        │ Miner sidecar        │
   mining-scoped token) ── block template ────────► │ RandomX only         │
                                                    │ no keys, no vault,   │
                                                    │ no wallet files      │
                                                    └──────────────────────┘
```

The miner is a separate signed binary (`kat-miner`), spawned by the
wallet, never linked into the wallet process. A miner compromise
yields a CPU-burning process with a public address — not keys.

### 5.2 Sandbox per OS

- **Linux:** seccomp-bpf syscall allowlist + Landlock (no filesystem
  access beyond its own binary/libraries; no home directory), no
  network except the one configured endpoint (local katd loopback or
  pool host), dropped privileges, `no_new_privs`, resource limits
  (RLIMIT_CPU/AS) as backstop.
- **macOS:** App Sandbox entitlement profile for the sidecar: no
  file access except its container scratch, outbound network only
  to the configured endpoint, no keychain access.
- **Windows:** AppContainer / restricted token + Job Object (CPU
  rate cap, memory cap, kill-on-close so it dies with the wallet),
  no access to the wallet's AppData vault directory by ACL.

In all cases: the sidecar's working directory is an empty scratch
dir; it cannot read the vault blob, browser profile, or extension
storage (different process, different sandbox, no shared memory
with the wallet). Environment is scrubbed (no inherited secrets).

### 5.3 IPC contract (exact schema, both directions)

Wallet → miner (only these message types; anything else kills the
session):

- `configure { payoutAddress, threads, cpuCapPercent, tempCapC, mode }`
- `template { headerHex, seedKeyHex, targetHex, height }` — public
  block-template data from katd/pool
- `start` / `stop` / `setLimits {…}` (limits re-clamped to hard caps)

Miner → wallet:

- `status { hashrate, threads, dutyCycle, tempC|null, state, reason }`
- `solution { nonce, headerHex }` — wallet/katd verifies PoW before
  submission; miner cannot submit blocks itself in solo mode
- `error { code }` — codes only, no free-text passthrough to UI

No message type can carry a key, seed, password, vault data, or
arbitrary file/network request; the schema has no field for them.
Messages are length-capped, versioned, and fuzz-tested (§7).
Channel: anonymous pipe / Unix socket / named pipe with peer
verification (same user, parent-spawned), never a TCP port.

### 5.4 Node/pool connection

- **Solo (default, testnet):** miner gets templates via the wallet
  from local katd `getblocktemplate` over loopback. The wallet holds
  RPC credentials; the miner never sees the RPC cookie/password.
  A mining-scoped token (template + submit only) is used if katd
  supports scoped auth; full RPC credentials never leave the wallet.
  Browser/extension never talks to RPC directly (standing rule).
- **Pool (future, only if DeWayn approves):** Stratum over TLS to a
  user-entered or pinned endpoint, username = payout address,
  password = `x`. No account, no API key, nothing to leak. Endpoint
  changes require re-consent. Pool mode is out of scope until a
  pool exists and is audited; solo testnet is the design target.

### 5.5 Supply chain

`kat-miner` ships inside the signed desktop installer, hash-pinned
in the release manifest (same discipline as the extension zip:
published SHA-256, verify before run). Wallet refuses to spawn a
sidecar whose hash/signature doesn't match the manifest
(fail-closed). No downloading miners at runtime, no auto-update of
the sidecar outside the signed app update path.

## 6. Threat model (what this defends, honestly)

| Threat | Defence |
|---|---|
| Cryptojacking via portal/extension | No miner in portal/web; extension cannot background-mine (§2.2); desktop requires local consent + unlock |
| Miner binary compromised | Sandbox (§5.2), no keys/vault access, public data only, kill switch, hash-pinned (§5.5) |
| Settings tampering to mine silently | Fail-closed parse, hard caps in sidecar, visible indicator, no sync of enabled state |
| Pool credential theft | No credentials exist; address-as-username, password `x`, TLS |
| Hardware damage / battery drain | §4 layered throttle, battery pause, watchdog, 24 h auto-stop |
| RPC credential leak via miner | Wallet brokers templates; miner never holds RPC auth |
| Payout redirection | Address set only via wallet IPC, echoed to UI, dedicated labelled address |
| Resource DoS on user's machine | Thread/CPU/temp caps, Job Object/RLIMIT backstops, parent-death self-termination |

Not defended / not claimed: a fully compromised OS or wallet
process (mining isolation doesn't fix that), mining profitability,
or network-level attacks on KAT itself — those are the chain/audit
gates, unchanged. Nothing here is "unhackable."

## 7. Test plan (design-stage; all must pass before any release)

1. **Default-off:** fresh install, upgrade, restore, corrupt
   settings, synced prefs — mining off in every case (automated).
2. **Key inaccessibility:** sidecar under sandbox attempts to open
   vault path, browser profile, keychain, `/proc/<wallet>/mem` —
   all denied; IPC fuzzing finds no message that elicits key
   material (there is no such field).
3. **Thermal/throttle:** simulated sensor feed drives
   throttle→pause→resume hysteresis exactly; sensor failure
   fail-closed; battery/sleep/thermal-state events pause within
   one heartbeat.
4. **Caps:** tampered settings above hard caps are clamped by the
   sidecar; CPU duty cycle measured within tolerance.
5. **Lifecycle:** wallet kill → sidecar dies; sidecar kill →
   wallet shows stopped; stop is immediate; 24 h auto-stop fires.
6. **Correctness:** regtest template → solution verified by katd
   RandomX harness vectors (`RANDOMX-BUILD-PHASE-2026-12-14.md`,
   12/12) before any testnet use.
7. **Extension:** no background hashing possible (service-worker
   termination test); toggle without paired desktop does nothing
   but explain; status mirror matches desktop state.
8. **Supply chain:** modified sidecar hash → wallet refuses to spawn.

## 8. Rollout gates

1. RandomX katd integrated + regtest mine/reorg/restart proof.
2. Premine lock to DeWayn's kat1 + D13 before any public block 1.
3. Seed/anchor nodes + shared testnet live.
4. Miner sidecar built, §7 tests green, included in outside-audit
   scope (consensus + wallet signing + miner sandbox).
5. DeWayn's explicit go-ahead. Mainnet mining remains NO-GO until
   the audit + his mainnet decision, separately.

## 9. Open decisions for DeWayn

- Solo-only vs pool-later (design assumes solo testnet first).
- Extension foreground WASM demo: build later or skip (recommend skip).
- Default limits: 1 thread / 50% CPU / 80 °C proposed — his call.
- Fast-mode (2 GB dataset) offered at all on desktop, or light-only.
