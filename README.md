# KAT Five Guardians

Five mechanical lions. One ultimate protector. RTBNXH | K.A.T. Blockchain.

The Guardians are the face of the KAT Unified Portal — indexer, mempool, block explorer, and rune etcher under one roof. They watch and defend the KAT chain as a monitoring and visualization layer. They do not modify consensus, transactions, wallets, or chain state.

- FORGE (Creator) — etch & inscribe
- SENTINEL (Protector) — mempool watch
- PULSE (Life Force) — block heartbeat
- NEXUS (Connector) — indexer / relay
- SOVEREIGN (Leader) — explorer command

Fusion unlocks when all five subsystems are represented and healthy.

Status: 8-phase build delivered 2026-12-12 — state/fusion engines, read-only adapters, portal shell, Tier A inscription (4,529 B). Regtest only; no live gateway deployed; see PRODUCTION-READINESS-REPORT.md. Placeholder lions; final 3D lions by DeWayn Blaze replace them later. Portal home: 8ie8ieengine.xyz (8IE8IE Engine) until the traditional KAT website.

Guardian metadata: `data/guardians.json` + strict `data/guardians.schema.json` (DeWayn, 2026-12-12). Validate with `node tools/validate-guardians.mjs`; consume via `src/guardian-metadata.js`; render projection via `src/katordi-loader.js` (schema_version 1.1.0, full Katordi block; eligibility thresholds null = owner decisions pending). Model injection flips `attributes.model.status` from `pending` to `injected` — see ASSET-CONTRACT.md. Fused pose values are first-pass prototype numbers.

Prototype v2: `prototype-v2.html` (26,179 B raw / 9,953 B gzip, DeWayn 2026-12-12) embeds the schema 1.1.0 metadata JSON verbatim-minified plus the loader; invalid metadata shows "Metadata invalid" and stops rendering. `prototype-original.html` (15,894 B) preserved untouched. Size is inside both the recorded 65 KB inscription cap and the mentioned 365 KB figure; cap unchanged pending owner decision.

Prototype v2.1: `prototype-v2.1.html` (43,899 B raw / 15,326 B gzip) — behavior change only, data unchanged (embedded JSON bytes identical to v2; canonical hash `535e8a535a341951…`). Its embedded loader is generated verbatim from `src/katordi-loader.js` by `tools/build-prototype.mjs` (single source of truth; never hand-edit the embedded copy — edit source and regenerate; build is deterministic/idempotent). Hardened loader: unknown keys rejected everywhere except inside `extensions`; part binding is the named `PART_BINDING` table versioned with schema 1.1.0; fusion socket/docks_to cross-checked against `combined_form.sockets`; `order` unique 1..5 matching docking-window start order. Generated 2D fallback: if WebGL is unavailable, context-lost, or init throws (blank lions on DeWayn's phone), the viewer draws the five lions on a 2D canvas from the same metadata colors/names/ring-to-fused positions, Fuse/Reverse/slider still animate, and the status line reads "2D fallback — WebGL unavailable in this browser" instead of blank; UI renders before init is attempted. Rebuild order: `node tools/build-prototype.mjs` then `node tools/build-website.mjs`. Portal lions are a native inline canvas viewer generated into `website/index.html` from `data/guardians.json` (no iframe/srcdoc/sibling file/WebGL — iframe and srcdoc both blanked/white-paged in DeWayn's single-file mobile preview while prototype-v2.1 alone rendered); Home + Guardians share state, detail-panel focus syncs directly, Inscriptions is a native honest status panel, index 252,877 B (<260 KB single-file cap), and `../8ie8ie-portal-lite.html` is byte-identical to index.

Locked sequence 2026-12-13 (DECISIONS-2026-12-13.md): Dynamic Consensus Reflex is a non-consensus battle-state visualizer only (src/reflex.js, hysteresis/cooldown, manual override precedence, thresholds regtest-calibrated 2026-12-13); RandomX standalone/native, no AuxPoW bridge; read-only gateway polling client with STALE demotion (src/gateway.js, KAT_GATEWAY=null default, honest UNKNOWN); provenance history adapter + endpoint spec (PROVENANCE-ENDPOINT-SPEC-2026-12-13.md, bridge handler built locally src/provenance-bridge.js + tools/bridge/, not deployed/hosted); real audio SVG generator (src/audio-svg.js, Forge form, 65 KB cap, signing NOT_AUTHORIZED); signing design doc only (SIGNING-DESIGN-2026-12-13.md, no write code). Tests 87/87, site 138/138 after gated-items closure.

Pioneer & Creator: DeWayn Blaze, Next Hustle since 1997.
Build functional technology that lasts.
