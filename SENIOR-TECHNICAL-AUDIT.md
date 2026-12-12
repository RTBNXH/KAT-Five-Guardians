# Senior Technical Audit — KAT Five Guardians + Katordi
2026-12-12. Full 8-phase run authorized by DeWayn.

## Existing implementation
- Guardians repo: README, DIRECTIVE, KATORDI plan, portal spec, protocol statement, super breakdown, prototype-original.html (15,894 B, preserved untouched). Prototype: custom WebGL1, box/cylinder procedural lions, mock ownership/WATCH, fusion progress, context-loss recovery.
- KAT infrastructure (local ~/workspace): rtbnxh-chain (Bitcoin Core fork docs/decisions), kat-explorer (read-only bridge), kat-markets, kat-pool (KAT Lair), kat-wallet, kat-faucet.

## Confirmed integration points (from source/config only)
- kat-explorer bridge: GET-only, rate-limited, 127.0.0.1:18791 (kat-explorer/config.json). Routes: /health, /api/chains, /api/status, /api/blocks, /api/block/:id, /api/tx/:id, /api/address/:a, /api/mempool, /api/inscriptions, /api/inscription/:id, /api/content/:id, /api/runes, /api/rune/:name (all ?chain=).
- Four regtest chains in explorer config: wallet rpc 19446 + ord 18081; markets rpc 19463 + ord 18082; pool rpc 19503; faucet rpc 19583. No ord index on pool/faucet (bridge reports honestly).
- Node RPC methods evidenced in source: getblockchaininfo, getblockcount, getmempoolinfo, getrawmempool, estimatesmartfee, getpeerinfo. Ord endpoints evidenced: /address/:a, /runes, /rune/:name, /inscriptions, /inscription/:id.
- Environment: regtest only. No mainnet/testnet verified. Nothing was listening on KAT ports at audit time, so no live integration is claimed.

## Missing / blockers
- No public/server-side read-only gateway deployed; bridge is localhost dev tooling.
- Ownership lookup: no verified authoritative endpoint wired (inscription existence != ownership).
- Inscription history/provenance + parent-child endpoint not verified in bridge.
- Rune etching status, FORGE signing workflow: not authorized/implemented in portal.
- Marketplace read API for portal not verified. WebSocket/SSE: none evidenced; polling fallback.
- Genesis-hash chain identity check: genesis recorded for DeWayn's Windows test node in project memory, not verified from a running node here; adapter must verify before trusting a gateway.
- Final lion models pending DeWayn. WATCH thresholds uncalibrated. Ownership policy unconfigured by design.

## Conflicting specifications (reconciled, not silently resolved)
- Fusion needs all healthy vs autonomic fusion on stress -> defensive mode separate, never fakes healthy.
- 65 KB proposed cap vs ~16 KB viewer target -> separate budgets.
- On-chain state tracking vs read-only -> read-only now; writes need explicit authorization (signer/fees/frequency TBD).
- Premine 60/40 + smart staking vs recorded premine/bond -> separate workstream, does not block portal.
