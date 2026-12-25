# Coin-type unification (2026-12-25)

- PRIMARY testnet: coin type 1, m/86'/1'/0'/0/0 (KAT Paper Wallet ordered spec; mainnet coin 3001, NOT LIVE).
- LEGACY testnet: coin type 3001, m/86'/3001'/0'/0/0 (pre-unification web wallet + KATORDINALS extension katTest coinType:3001, extension/src/kat-core.js).
- Portal web wallet: new wallets coin 1; import derives/scans/displays BOTH addresses (gateway /address balance/inscriptions/runes/UTXOs), labels Legacy 3001, prompts before using funded legacy; stored vault restore matches stored address first — no silent address switch, migrate only by user choice (re-import).
- Extension follow-up (separate repo, not changed here): same dual derivation + Legacy 3001 label + stored-address preservation before any default change; do not flip extension default alone or paper/web/extension diverge again.
- Known vector abandon...about: coin1 tkat1p8wpt9v4frpf3tkn0srd97pksgsxc5hs52lafxwru9kgeephvs7rqjluzml; legacy3001 tkat1p7rljyt78cmevxwy7ewv4sv2ntfdefrhngmp924upxjmas2v5c6jsr0ff6s.
