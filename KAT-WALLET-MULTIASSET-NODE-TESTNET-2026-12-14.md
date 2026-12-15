# KAT Wallet Multi-Asset Display + Testnet Node Setup — 2026-12-14

Status: **pre-audit, testnet/regtest only, no live shared testnet, no real
funds, mainnet NO-GO.** This document confirms the architecture and states
plainly what exists today, what is planned, and what is UNKNOWN. Nothing
here claims a live balance, a live network, or a guarantee against leaks
or exploits — no system can honestly guarantee that; the controls below
reduce and contain risk, and the outside audit is the gate.

## 1. Multi-asset display: architecture confirmed, with gaps

Target architecture (all four clients — extension, desktop, Android, web):
one shared core + shared UI, thin platform shells
(`KAT-MULTIPLATFORM-ARCHITECTURE-2026-12-14.md`). Because display logic
lives in the shared core/UI, every client shows the same asset model
simultaneously:

| Asset class | Display model | Exists today | Planned / gap |
|---|---|---|---|
| Native KAT (testnet/regtest) | Balance card + Tokens tab | Extension popup: balance **UNKNOWN** (no gateway connected, nothing invented); address derivation kat1/tkat1/bcrt1 | Live balance needs read-only gateway/indexer |
| Bitcoin | Separate chain card, read-only | Portal More → Assets inventory: Bitcoin card (Ordinals · Runes), balance UNKNOWN, zero signing | BTC keys/signing in wallet NOT built; display-only via verified source later |
| KATORDINALS (ordinal equivalent) | Collectibles tab / inscription cards | Portal KATORDINALS list + detail pages (Preview/Content, UNKNOWN/NOT INSCRIBED honestly); extension Collectibles tab; inscription UTXOs flagged protected, never spent as plain KAT | Live inscription ownership needs indexer; transfer signing not audited |
| KAT Runes (rune equivalent) | Rune cards + detail pages | Portal KAT Runes list/detail; extension protected-UTXO warning covers Rune UTXOs | Live rune balances UNKNOWN until indexer; etch/transfer not live |
| Interactive assets (Armory/weapons/Guardians) | Armory tab, module cards, metadata scopes read/visualize/animate only | Portal Armory + Jaguar Blaze Blade (genesis mint NOT_MINTED_SIMULATION); metadata denies consensus/treasury/signing/mainnet-mint | On-chain mint/ownership not built; display is simulation |
| Other chains (LTC/Fractal/DOGE/Tezos/Robinhood) | Inventory cards, read-only | Portal 7-chain inventory, worker-per-chain isolation, UNKNOWN balances, Robinhood EXPLORATION ONLY | No RPC configured; unverified-source balances rejected by design |

Per-client truth today:

- **Extension (exists):** KAT address + UNKNOWN balance + Tokens/
  Collectibles/Activity tabs + protected-UTXO warning. No BTC display
  inside the extension yet; no live amounts anywhere.
- **Web/portal (exists):** fullest display — KATORDINALS, KAT Runes,
  Armory interactive assets, 7-chain inventory incl. Bitcoin — all
  read-only, UNKNOWN without a verified source, signing refused in the
  built-in web wallet.
- **Desktop (planned, not built):** Tauri shell reusing shared UI, so it
  inherits the same simultaneous display; optional local katd pairing.
- **Android (planned, not built):** Capacitor shell, same shared UI and
  asset model; Keystore-wrapped storage, biometric gate.

So: **yes, the architecture displays native KAT, Bitcoin, and
ordinal/rune/interactive equivalents simultaneously on every client** —
that is the design and the portal already renders that model. **No, it
does not yet show live amounts**: every balance is UNKNOWN until a
verified read-only gateway/indexer per chain is connected, and desktop/
Android clients do not exist yet. Any client claiming a number without a
verified source is rejected (`UNVERIFIED_SOURCE`) — that is deliberate.

## 2. Testnet node setup

### 2.1 What exists
- Node starter package (`node-starter/`): beginner automated **regtest**
  default — `listen=0`, RPC/ZMQ loopback-only, cookie auth, preflight
  (disk/arch/port/pidfile), stop/status/logs/reset. **No katd binary
  included**; missing binary = BLOCKED, never a faked node.
- RandomX harness proof 12/12 (`RANDOMX-BUILD-PHASE-2026-12-14.md`);
  integrated RandomX katd **not yet built** — current binary is
  SHA256d/AuxPoW-era and must not be deployed publicly as the KAT node.
- No seed/anchor nodes, no shared testnet peers. Premine unlocked
  (CRITICAL), D13 pending, outside audit pending.

### 2.2 Target testnet configuration (when RandomX katd lands)
1. **Binary:** depends-vendored pinned RandomX, AuxPoW deleted, signed
   reproducible release with published SHA-256 manifest; verify checksum
   before first run.
2. **Chain params:** testnet genesis, DigiShield 150s target, CPU-scale
   initial nBits, 2048-block seed epochs/64-block lag, premine locked to
   DeWayn's kat1 address with slow-drip rules + D13 recorded **before**
   any public block 1.
3. **Seeds/anchors:** 2–3 always-on anchor nodes, static IPs, hardcoded
   seeds/DNS seed in chainparams, P2P port open on anchors only; home
   nodes outbound-only, no port forwarding required.
4. **RPC/ZMQ:** loopback only (`rpcbind=127.0.0.1`, `rpcallowip=127.0.0.1`),
   cookie or strong rpcpassword in a 600-perm config, never exposed to
   LAN/internet. Browser never talks to node RPC directly: node → local
   read-only daemon → outbound authenticated relay → portal, or operator
   loopback companion with exact Origin/Host + pairing token.
5. **Confirmations:** block confirmations come from the chain itself —
   a tx is confirmed when mined, deeper with each block (150s target).
   Wallet/portal display confirmation count from the indexer/gateway,
   never from mempool presence; reorg handling: display drops back to
   unconfirmed if the block leaves the best chain, finality language
   only at the depth DeWayn sets (eligibility `min_confirmations` is
   still his open decision — UNKNOWN until set). Faucet/vault admits
   only confirmed UTXOs; coinbase maturity 100 blocks.
6. **Mining (testnet):** RandomX CPU mining, light/full mode per device;
   header-spam DoS controls (VM cache, parallel verify, min-work policy)
   required before public peers — RandomX verify ~32ms/hash measured on
   the build VM.

### 2.3 Faucet address tracking
- Exists today as **simulation** (`FAUCET-2026-12-13.md`): dedicated
  UTXO vault model, drip 10,000 sat, caps/cooldowns, nonce burned
  before signing, replay 0/50, Sybil 500→9 dispensed, fail-closed,
  signer boundary simulated in the wallet repo (keys never in portal).
- Live tracking design: every drip records address, txid, amount, time,
  identity/IP keys, nonce in an append-only operator log; per-address
  cooldown (1/day default), per-identity/IP/global caps, rolling window
  cap, lifetime supply cap; address validation accepts kat1/tkat1/bcrt1
  shapes for the configured chain only, mainnet/malformed rejected.
  Confirmation tracking: drip marked pending until tx reaches the set
  confirmation depth via indexer; unconfirmed/reorged drips do not
  reset cooldown (anti-drain), vault change returns to vault address.
- No live faucet until: RandomX katd + seeds, funded testnet vault
  wallet on operator machine (never in repo/portal), gateway deployed,
  audit sign-off.

### 2.4 Security protocols (leak/exploit prevention, honestly scoped)
- **No secrets in public repos/Pages:** security-scan pre-commit gate
  (163 files, 0 findings at last run), no signing keys/tokens/endpoints
  hardcoded; relay auth token first-frame, single-use, never stored/logged.
- **Keys:** vault PBKDF2-HMAC-SHA256 600k → AES-256-GCM, 5-min auto-lock,
  zero-fill, keys only in vault context, `kat_signPsbt` only, no blind
  signing, PSBT packet barrier, protected inscription/Rune UTXOs never
  spent as plain KAT. Seed/vault/sessions never sync across devices.
- **Network:** RPC loopback-only, anchors expose P2P only, read-only
  gateway schema-validated/capped/rate-limited/text-rendered, CSP
  `connect-src 'self'` fail-closed, exact-origin provider injection
  (8ie8ieengine.xyz + rtbnxh.github.io), consent popup per connect/sign.
- **Honesty rails:** UNKNOWN/NOT LISTED/NOT_AUTHORIZED without verified
  data; Guardians are monitoring/visualization only and never modify
  consensus; Dynamic Consensus Reflex is a visualizer, never difficulty
  spike/finality freeze.
- **Gates that remain:** outside audit, premine lock + D13, signed
  reproducible release, seed liveness, real-browser extension test,
  DeWayn phone playthrough. Until then: testnet/regtest labels on
  everything, no real funds, no mainnet.

## 3. Bottom line

Architecture confirmed for simultaneous multi-asset display across
extension/desktop/Android/web; portal renders the full model today with
honest UNKNOWN balances, extension shows KAT + collectibles shell,
desktop/Android inherit it when built. Testnet node path is specified
end-to-end (RandomX katd → seeds → confirmations via indexer → faucet
tracking with caps/cooldowns/nonces → loopback RPC + read-only gateway
security), but the live shared testnet does not exist yet — RandomX
integration, premine lock, seeds, and outside audit are the blockers,
in that order.
