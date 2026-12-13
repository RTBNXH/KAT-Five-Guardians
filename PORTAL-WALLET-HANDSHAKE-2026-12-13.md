# Portal–Wallet Authorization Handshake (2026-12-13)

Post-freeze portal wiring; frozen baseline `183fd3c` untouched.
Wallet-side detail: `RTBNXH/KATORDINALS-WALLET`
`WALLET-AUTHORIZATION-HANDSHAKE-2026-12-13.md`.

- Connect runs `__katordinalsConnect([chain])` handshake (exact origin
  + regtest/testnet allowlist) before provider use; provider object is
  exposed by the extension only after user consent in its modal.
- Fallback states are immutable frozen `UNAUTHORIZED` / `LOCKED`
  (`__katWallet.state()`), no error traces shown.
- Bypass probes (spoofed provider shape, mainnet attempt) set
  `window.__katTreasurySyncBreak`; Kingdom Co-Op render forces
  `STASIS` + treasury stasis-locked, Scribes not green, consensus
  untouched, visual only.
- Signing payload chain id canonicalized to vault form
  (`kat-regtest`/`kat-testnet`); display chains remain
  `kat:regtest`/`kat:testnet`.
- Verification: tests 118/118, site 143/143, index 261,987 B
  (<262 KB cap), website/docs/lite byte-identical, build idempotent.
  Phone playthrough remains the visual proof.
