# KAT Integration Map
| Domain | Verified interface | Status |
|---|---|---|
| Node status/height | explorer bridge /api/status, /api/chains (regtest) | adapter implemented, gateway not deployed |
| Mempool | /api/mempool | adapter implemented |
| Blocks/tx/address | /api/blocks,/api/block,/api/tx,/api/address | via bridge |
| Inscriptions/runes | /api/inscriptions,/api/inscription,/api/runes,/api/rune | via bridge+ord |
| Ownership | none verified | UNAVAILABLE, policy interface only |
| Provenance/history | none verified | blocker |
| Etch/inscribe write | none authorized | FORGE read-only, degraded-honest |
| Marketplace | kat-markets local app | portal read API blocker |
| Events | none evidenced | 30s polling fallback |
Environment label always shown: regtest / mock (tests) / not connected. Never mixed.
