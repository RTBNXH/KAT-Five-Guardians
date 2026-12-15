# KAT Unified Multiplatform Architecture — 2026-12-14

Status: DRAFT architecture, pre-audit, testnet/regtest only. No real keys,
no real funds, no mainnet/store claim. Companion to KATORDINALS WALLET
(extension v0.4.0 line) and the 8IE8IE Engine portal.

## 1. Principle: one core, thin shells

```
packages/
  kat-core/        pure JS/TS, zero platform APIs
                   BIP39, derivation m/86'/3001'/acct'/0/i, kat1/tkat1/bcrt1
                   addresses, PSBT packet barrier, vault blob format,
                   handshake/consent state machines, prefs schema
  kat-ui/          shared screens (onboarding, unlock, connect, sign review)
  shell-extension/ MV3: background vault + popup + content bridge + inpage
  shell-android/   Capacitor (or Tauri Mobile) wrapper -> APK/AAB
  shell-desktop/   Tauri 2 wrapper -> Win/macOS/Linux installers
  shell-web/       portal built-in web wallet (ephemeral, signing refused)
```

Rules that never move: keys only in the vault context of each shell;
`kat_signPsbt` is the only signing method; no blind signMessage/
signTransaction; UI never touches raw material; provider is request-only.

Framework choice: **Capacitor for Android** (reuses the exact web core/UI,
broad device compatibility, mature plugin bridge for secure storage/
biometrics) and **Tauri 2 for desktop** (small binaries, Rust shell,
OS keychain access, no bundled Chromium). One TypeScript core compiles to
all three; shells differ only in storage adapter + consent surface +
deep-link/QR transport. React Native/Flutter would force a second UI and
second crypto audit surface — rejected for a one-builder stack.

## 2. Android APK pipeline (broad compatibility)

1. `kat-core` + `kat-ui` built once (Vite), unit/adversarial suites green.
2. Capacitor sync into `android/` project; minSdk 26 (Android 8) for broad
   reach, targetSdk current Play requirement; arm64-v8a + armeabi-v7a +
   x86_64 splits, universal APK for sideload.
3. Native plugins only: secure storage (Android Keystore-wrapped),
   biometric unlock gate, QR scanner, deep links (`kat:` URI scheme),
   clipboard guard. No plugin gets raw seed access.
4. Signing: release keystore offline, Play App Signing for store build,
   sideload APK signed with same key; SHA-256 of APK published in release
   manifest (same pattern as extension zip manifest).
5. CI: reproducible build job, dependency lockfile, SBOM, artifact hash
   pinned; emulator smoke (create/restore test wallet, lock timeout,
   PSBT review render) + one physical-device pass before any release.
6. Distribution: sideload APK first (testnet), Play listing only after
   outside audit + DeWayn sign-off.

## 3. Desktop client packaging

1. Tauri 2 shell wraps same `kat-ui`; vault runs in Rust-side command
   boundary (keys never in webview JS memory beyond transient unlock).
2. Targets: Windows NSIS/MSI, macOS universal DMG (notarized), Linux
   AppImage + .deb. Code-signing certs are a DeWayn procurement step.
3. Auto-update: signed update manifest, fail-closed on bad signature,
   never silent-update the vault format.
4. Node companion optional: desktop client can pair with local katd
   (loopback RPC, pairing token, exact Origin/Host) — same read-only
   gateway pattern as portal; signing stays in client vault.
5. Same release discipline: hash manifest, reproducible build notes,
   pre-audit label until external audit passes.

## 4. State synchronization & identity consistency

Identity = the seed. Same BIP39 mnemonic + optional passphrase +
derivation path `m/86'/3001'/account'/0/index` yields identical kat1/
tkat1/bcrt1 addresses on every platform. Nothing else is identity.

Sync model, in order of sensitivity:

| State | Sync? | Mechanism |
|---|---|---|
| Seed / private keys | NEVER synced | Per-device encrypted vault; user restores by mnemonic on each device. No cloud, no relay, no QR export of seed. |
| Vault blob | No | Device-local only (see stores below). |
| Public identity (addresses, account index, network pref) | Optional, user-opt-in | Encrypted sync bundle: XChaCha20-Poly1305, key derived from seed via HKDF domain `kat-sync-v1`; relay sees ciphertext only; versioned, last-writer-wins per field with vector clock. |
| Address book / labels / tx notes | Optional, same bundle | Same encryption; never contains keys. |
| dApp sessions / consents | NEVER synced | Per-device, per-origin; new device = new consent. |
| Balances / UTXOs / inscriptions | Not synced, derived | Each client reads chain via gateway/indexer; UNKNOWN when no live source. |
| Pending PSBTs | Explicit handoff only | QR/file/deep-link, packet barrier re-validates on receiving device. |

Conflict rule: sync bundle is convenience, chain is truth. A stale or
hostile bundle can mislabel, never move funds; signing review always
shows derived addresses from the local seed.

## 5. Security per platform

- Vault blob format unchanged everywhere: PBKDF2-HMAC-SHA256 600k pinned
  -> AES-256-GCM, exact-shape validation, downgrade/tamper fail-closed.
- Platform key wrapping on top: Android Keystore / iOS Keychain (later) /
  Windows DPAPI / macOS Keychain / Linux Secret Service. Biometric gate
  unlocks the wrapper; password still required after reboot/timeout.
- Auto-lock 5 min everywhere; zero-fill on lock; material only in vault
  context private memory.
- Consent: every connect/sign shows origin (extension), app identity
  (Android intent caller), or dApp name+URL (desktop/WalletConnect);
  kat_signPsbt only, PSBT packet barrier, no blind signing.
- Transport: WalletConnect relay only with Reown projectId configured,
  else RELAY_NOT_CONFIGURED fail-closed (current state). Deep links and
  QR carry requests, never keys.
- Supply chain: pinned deps, lockfile, SBOM, signed releases, hash
  manifest per artifact; security-scan gate in pre-commit/CI.

## 6. Current state stores (mapped 2026-12-14, wallet repo)

| Store | Where | Contents | Sensitivity |
|---|---|---|---|
| `chrome.storage.local` vault blob | extension background via `core/src/vault-storage.js` adapter (refuses any other area) | PBKDF2-600k AES-256-GCM encrypted material (BIP39 JSON v2 or legacy 32-byte) | Encrypted seed — highest |
| `katordinals.prefs.v1` in `chrome.storage.local` | `extension/background.js` | network (katTest default), account index | Public prefs |
| `katordinals.session.<origin>` in `chrome.storage.session` | `extension/content-bridge.js`, isolated world | handshake session id for resume; never page-visible | Session token, ephemeral |
| In-memory only | `KeystoreUnlock` private fields, `Vault`, `HandshakeAuthority` | unlocked material, signer, pending requests, sessions | Wiped on lock/timeout |
| Portal web wallet | page memory only, no localStorage/sessionStorage/IndexedDB (test-enforced) | ephemeral identity, signing refused | Disposable |
| Release manifest | `dist/release-manifest.json` | artifact hashes/versions | Public |

No server-side store exists. No sync exists today. That is the correct
starting point: migration adds stores, it does not move secrets.

## 7. Migration path

1. **Extract core**: lift `extension/src/kat-core.js`, `core/src/*`
   (vault-storage, keystore-unlock, key-generation), PSBT barrier,
   handshake into `packages/kat-core` with a storage-adapter interface
   (`loadBlob/saveBlob/loadPrefs/savePrefs`) replacing the hard-coded
   `chrome.storage.local` area check with per-shell allowlisted adapters.
   Extension keeps working byte-identical vault format — existing test
   wallets restore unchanged.
2. **Adapter implementations**: extension (chrome.storage.local),
   Android (Keystore-wrapped file), desktop (OS keychain + app-data file),
   web (memory only). Adapter contract tests run the existing
   keystore-unlock/adversarial suites against each.
3. **Shells**: Capacitor Android + Tauri desktop wrap shared UI; consent
   surfaces per platform; QR/deep-link PSBT handoff.
4. **Sync bundle (optional, last)**: encrypted prefs/labels sync per §4,
   opt-in, relay ciphertext-only. Ships only after audit of the bundle
   format; identity never depends on it.
5. **Gates unchanged**: outside audit before store/mainnet/real funds;
   RandomX + premine lock + seeds before live testnet claims; DeWayn
   device playthrough is the proof on each platform.

## 8. Open decisions for DeWayn

- Capacitor+Tauri (recommended) vs single-framework alternative.
- Sync bundle: build it, or keep every device fully independent?
- Code-signing certs (Windows/macOS) and Play developer account timing.
- iOS: same Capacitor shell can target it later; Apple account required.
