# KAT Five Guardians

> **Status — 2026-12-30:** KAT testnet is live; check current height/peers at https://gateway.8ie8ieengine.xyz/api/status and explore at https://8ie8ieengine.xyz. Testnet KAT has no value. KAT mainnet is NOT live and remains NO-GO until independent review. CPU-only RandomX; AuxPoW inert; 12.375 KAT/block; 150-second target. Build functional technology that lasts.


## Latest — newest first

- **Live BLOCK FOUND / SOLVED indication (2026-12-30):** when the polled chain height rises, Mempool shows a pulsing banner above the cubes, a global toast on any tab, and a flash on the newest confirmed cube; Explorer shows its own banner and flashes the newest block row. First sighting is a baseline (never a find); a height fall shows a reorg warning, never a find.
- **2026-12-30 — mempool cube order + readable market/rankings (PR #23 `953ee6f`, PR #24 `438ce85`, live):** projected cubes read **~7.5 → ~5 → ~2.5 min left to right**, next block nearest the divider/confirmed cubes; packing stays real ancestor-feerate order (highest-fee txs into the next block first, slower txs into later cubes only as earlier blocks fill the 1,000,000 vB cap — empty later cubes mean the mempool fits sooner, never invented congestion). Inscription previews fill the whole box snapped edge-to-edge (`object-fit: cover`, centered, no letterbox gaps) across detail, full-screen, market cards, Katordinals tiles and ranking icons. Market cards readable: short asset titles (full id on hover), big price, repeated per-card explain removed. Rankings are neat UniSat-style rows — real inscription thumb icon + rank badge, short name, type/seller, price right — top 10 + count line, no doomscroll. Tests: mempool-ui 30/30, markets-ui 12/12. Testnet only; mainnet NO-GO.

- **2026-12-29 evening — portal upgrade wave (PR #15–#22, live at https://8ie8ieengine.xyz):** uniform mempool cubes with exact 3D face alignment, capacity captions (4,000,000 WU = 1,000,000 vB) and clean 4-tier fees in Katoshi/vB (#15/#16); **KATINET** featured card in More (#16) — Katinternet/KATI browser at https://rtbnxh.github.io/KATINET/ (repo `RTBNXH/KATINET`, installers v0.3.0 Windows/Pi/Android, node add-on opt-in OFF by default; katinet.xyz **not purchased yet**); header decluttered to logo + TESTNET + trust icon/dot + Connect + tabs, details on click (#17); portal UNKNOWNs wired to live data — difficulty/DigiShield vs 10 blocks, fees with Ivan's **$0.01/KAT penny reference target only** (not a market price, KAT not listed, testnet coins no value), light clients, seed peers, 144-block/24h stats (#18); Ivan's transparent KAT emblem as boot/header/favicon and main-token icon everywhere (#19/#21); **Join Network** testnet tiers (light / full node / witness gateway) with safe config + verifier (#20); live production-cost evaluation from gateway2 difficulty/hashrate, **`.exchange` namespace added (24 namespaces total**, KAT testnet registry only — not ICANN/DNS), marketplace labelled not a full DEX (#21); inscribe **RETRY REVEAL ONLY** recovery + **Pay from another KAT wallet** (address/QR exact amount, funded orders show DO NOT PAY AGAIN) (#22). RAK gateway **v2.8** installed on both home nodes (gateway2/gateway3, witness keys preserved, CORS fixed, h4903 lag 0 at install; 949 inscriptions / 53 domains / 97 KatRunes / 69 KATLAS plots then). Ten clean-room `.exchange` DEX sites (20 names, e.g. katcake.exchange, killahswap.exchange, kati.exchange) inscribed and resolving via KATINET with KATLAS/character sections; in-page settlement stays fail-closed until verified seller-PSBT exposure — no fake liquidity. Phase 2 still **0/5 PASS, 5/5 PARTIAL — mainnet NO-GO** until Phase 2 evidence + independent audit. Testnet only, coins have no value.


- **2026-12-29 — KATRUNES + Katoshi + Rare KATs display rename + wallet asset selector (testnet):** KAT Runes display as **KATRUNES** (singular KatRune, KatRune Markets, Forge a KatRune with etch/mint as technical sublabel); KAT unit displays as **Katoshi** (1 KAT = 100,000,000 Katoshi, fees **Katoshi/vB**); milestone Katoshis display as **Rare KATs**. Display only: runestone/protocol, API routes (`/runes`, `/rare-sats` aliases kept), JSON fields and internal kinds unchanged; Bitcoin views keep Runes + sat. Wallet drawer asset selector cards KAT / KATRUNES / KATORDINALS / KATLAS / Characters / Domains (.kat/.kom/.rom/.8ie) read gateway data only (UNKNOWN when unreported); protected UTXOs never fund plain KAT sends; PSBT asset gate fails closed (`src/asset-selector.js`). Receipt: [KATRUNES-ASSET-SELECTOR-2026-12-29.md](KATRUNES-ASSET-SELECTOR-2026-12-29.md). Integrates PR #3 Katoshi. Testnet only; mainnet NO-GO.

- **2026-12-25 — .kat domain websites LIVE end-to-end (testnet):** gateway domain-site parser deployed on the anchor (`src/kat-domains.js` sha256 `d752f0bf…615f`, resolve passes `withSiteData:true`); domain views carry `siteHistory`, owner-authorized single-file websites ≤65,000 bytes, latest version + full history. First live site: **killah.kat v1** confirmed height **2398**, inscription **#497** (`08cc127a…4467i0`, 38,908 B HTML) — open at https://8ie8ieengine.xyz/#domain/killah.kat/open . Publish flow is one guided flow with 2 wallet prompts (Prompt 1 Commit pays 8 KAT domain-site fee + 0.05 KAT/KB size + network and reserves the inscription; Prompt 2 Reveal is tiny network fee only and publishes the actual bytes — not a duplicate charge), funded-commit **RETRY REVEAL ONLY** recovery (fresh Publish blocked while a funded commit exists), named broadcast errors. Root cause of the first reveal failures: anchor Caddy `request_body max_size 64KB` rejected the ~81 KB reveal broadcast body (HTTP 413, no CORS) — raised to **512KB**, see PHASE3-GATEWAY-RUNBOOK.md. Portal commit `f3dd23f3`, apex md5 `7983c03c…`. Testnet only, coins have no value; mainnet NO-GO, outside audit pending.

- **2026-12-18 — live sweep: UNAVAILABLE / regtest-proof stale copy removed portal-wide:** every panel now reads live gateway data (`gateway.8ie8ieengine.xyz`, 15s poll of `/status`, `/api/mempool`, `/blocks`, `/runes`, `/markets/listings`, `/markets/trades`) with honest **UNKNOWN offline only** — home rune row/chart/active listings, explorer avg block time, mempool cubes/fee bands/recent txs/treemap/incoming/SENTINEL, ordinals/runes/inscriptions indexes, FORGE name availability + tracking/order history + multi-mint latest, marketplace rankings/new/activity/apply/list actions, command king view, kingdom ministries/fees & treasury/faucet/gateway link/co-op sync, armory live gateway watch (relay simulation removed), inventory KAT live (other chains UNKNOWN, Robinhood exploration-only), wallet simulation panel removed, fake detail tiles removed, all searches live via gateway `/search` + `/rune`. Etch fee copy corrected to 0.001 KAT flat + network everywhere. Generated lions / final 3D by DeWayn pending and NOT INSCRIBED YET lion slots stay honestly labelled; Jaguar Blaze Blade NOT MINTED. Tests: check-site 171/171, run 134, ui-navigation 269 checks, explorer-gateway 17/17, markets-ui 7, forge-signing/forge-fees/web-wallet pass, security-scan 198 files 0 findings; website/docs/lite byte-identical, build idempotent. Testnet only, coins have no value; mainnet NO-GO, outside audit pending. DeWayn's phone hard-refresh is the final screen proof.

- **2026-12-18 — FORGE etch fee re-locked to 0.001 KAT flat:** DeWayn locked etch service fee **0.001 KAT flat (100,000 sat) + network** (supersedes 25 KAT flat locked 2026-12-17; first live etch at height 240 paid the old fee). Inscribe stays 0.05 KAT/KB + network; fee recipient unchanged. `FORGE_ETCH_SERVICE_SAT=100000` in `src/forge-fees.js`, portal regenerated via `tools/build-website.mjs`; see [FORGE-FEE-MODEL-2026-12-17.md](FORGE-FEE-MODEL-2026-12-17.md). Testnet only; mainnet NO-GO, outside audit pending.

- **2026-12-18 — stale FORGE `NOT_AUTHORIZED` text removed:** portal eco/Runes cards, audio-SVG generator, and FORGE guardian state now read authorized testnet workflow (DeWayn authorized 2026-12-17: inscribe commit/reveal + rune etch/mint, wallet approval tkat1 only, gateway broadcast, confirmation polling; fees inscribe 0.05 KAT/KB + network, etch 25 KAT + network). Marketplace listing, name claiming, message signing, and mainnet remain unauthorized/not live. First live testnet rune etched: **KILLAH•TOOLS•TEST** (id 240:1, height 240, txid `0df50442…f8e2f8`); gateway verified height 242, peers 2, indexer synced, runeCount 1. Testnet coins have no value; mainnet NO-GO, outside audit pending.

- **2026-12-17 — FORGE rune etch/mint wired live in portal:** etch form (name/divisibility/symbol/premine/cap/amount/offset window) + mint form (gateway `/rune` lookup, mintable/terms gate), coin selection excluding inscribed/rune UTXOs, exact vsize x rate fee (etch 25 KAT flat to pinned recipient, mint network-only), wallet approval → broadcast → confirmation → indexer read-back balance; honest `*_CONFIRMED_INDEXER_UNKNOWN` when read-back unavailable. Wallet mint runestone encoding fixed to ord repeated-Mint-tag form (extension rebuild/reload needed before mint signing); live anchor gateway did not yet serve `/runes` at wiring (height 187) — mint lookup refuses honestly until it is updated. See [FORGE-SIGNING-2026-12-17.md](FORGE-SIGNING-2026-12-17.md). Testnet only; mainnet is not live.
- **2026-12-17 — FORGE signing build + gateway re-wire (height 165):** portal `KAT_GATEWAY` updated to `https://exception-likelihood-considerable-browsing.trycloudflare.com` (CSP exact origin); gateway verified chain `test`, height 165, peers 1, mempool 0, indexer synced @165, genesis `0000000009997312…f4d878`, `faucetClaim:true` at wiring. FORGE prepare → wallet PSBT approval → gateway broadcast → confirmation polling, testnet only (at that hour commit/reveal reserve only; reveal/inscribe + rune etch/mint landed later 2026-12-17 — see newest entry). See [FORGE-SIGNING-2026-12-17.md](FORGE-SIGNING-2026-12-17.md). Testnet coins have no value; mainnet is not live.
- **2026-12-17 — gateway tunnel re-wired again (height 113):** quick-tunnel restarted again, portal `KAT_GATEWAY` updated to `https://pollution-biography-vernon-org.trycloudflare.com` (CSP exact origin). DeWayn's app screen at wiring: height 113, faucet spendable 150.875 KAT; gateway `/status` could not be independently fetched from the build VM (Cloudflare/egress limit, not proof of downtime) — his portal/extension refresh is the live proof. Four quick-tunnel hostnames in one day: see [STABLE-GATEWAY-2026-12-17.md](STABLE-GATEWAY-2026-12-17.md) — recommended fix is a free named Cloudflare Tunnel at `gateway.8ie8ieengine.xyz` (no spend, DeWayn creates it in his account). Testnet coins have no value; mainnet is not live.
- **2026-12-17 — gateway tunnel re-wired (height 113):** quick-tunnel restarted, portal `KAT_GATEWAY` updated to `https://newer-forums-fuel-reply.trycloudflare.com` (CSP exact origin); gateway verified chain `test`, height 113, headers 113, peers 0, mempool 0, indexer synced @113, `faucetClaim:true`, read-only at wiring. Previous tunnel hostname no longer resolved. Testnet coins have no value; mainnet is not live.
- **2026-12-17 — gateway tunnel re-wired (v23):** operator supplied new public link, portal `KAT_GATEWAY` updated to `https://supporting-gaming-dare-mistress.trycloudflare.com` (CSP exact origin). Gateway `/status` fetch failed from build VM, so live height/faucet/mempool not independently verified here — portal refresh/extension discovery is proof. Faucet drip 10 KAT; spendable was 2.375 KAT at height 101, claim cannot pay until more coinbase matures. Testnet coins have no value; mainnet is not live.
- **2026-12-17 — gateway tunnel re-wired again (height 101):** quick-tunnel restarted again, portal `KAT_GATEWAY` updated to `https://standing-editing-pull-powder.trycloudflare.com` (CSP exact origin) from the public link on the operator's app screen (height 101, faucet spendable 2.375 KAT). Gateway `/status` could not be verified from the build VM (empty reply via egress proxy) — operator screen / portal load is the proof. Faucet drip is 10 KAT > 2.375 KAT spendable, so a new claim cannot pay until more coinbase matures; no claim success claimed. Testnet coins have no value; mainnet is not live.
- **2026-12-17 — gateway tunnel re-wired (height 101):** quick-tunnel restarted, portal `KAT_GATEWAY` updated to `https://corporations-portion-folk-specialized.trycloudflare.com` (CSP derives exact origin); gateway verified chain `test`, height 101, headers 101, peers 0, mempool 1 tx, indexer synced @101, genesis `0000000009997312…f4d878`, block 101 `c6e903a9…389580`, `faucetClaim:true` at wiring. Faucet claim route is POST `/api/faucet/claim` (portal); no claim sent in verification. Testnet coins have no value; mainnet is not live.

- **2026-12-17 — gateway tunnel re-wired:** quick-tunnel restarted, portal `KAT_GATEWAY` updated to `https://used-phrase-encyclopedia-src.trycloudflare.com` (CSP derives exact origin); gateway verified chain `test`, height 83, peers 0 at wiring. Faucet claim route not served by this gateway (`/api/faucet/status` 404) — claims refuse honestly until faucet-aware gateway runs. Testnet coins have no value; mainnet is not live.

- **2026-12-16 — testnet identity + stale-copy fix:** KAT main/test/testnet4/signet share one genesis hash, so explorer identity now requires chain+genesis pair: chain `test` + shared genesis = `GENESIS-VERIFIED (testnet)`, never "mainnet record"; chain `main` is never verified in this testnet-locked portal. Removed stale "public gateway not deployed yet" copy; rune/inscription/collection indexes honestly say not served by gateway yet. Tests: explorer-gateway 14/14, check-site 156/156, run 134, ui-navigation pass; website/docs/lite byte-identical.

- **2026-12-16 — live KAT testnet gateway connected:** portal `KAT_GATEWAY` set to the operator desktop tunnel `https://eng-glance-beliefs-provisions.trycloudflare.com` (CSP `connect-src` derives that exact origin at build time); explorer/mempool/status now read the live testnet node (chain `test`, height 29 at wiring, genesis `0000000009997312…f4d878` verified before wiring). Quick-tunnel URL changes on tunnel restart — update `KAT_GATEWAY` in `website/index.html` and rebuild when it does. Testnet coins have no value; mainnet is not live. Tests: check-site 156/156, explorer-gateway 12/12, run 134, ui-navigation pass.

- **2026-12-16 — explorer/mempool gateway wiring (dormant):** explorer + mempool search wired to gateway /block, /tx, /address, live /status line (height, peers, mempool), CSP derives exact gateway origin at build time, honest NOT FOUND / indexer-syncing / unreachable states, testnet labelled LIVE-UNVERIFIED. KAT_GATEWAY still null — nothing connects until the desktop tunnel URL is set. Tests: explorer-gateway 12/12, check-site 156, run 134.

- **2026-12-16 — disconnect + lifecycle:** portal Disconnect revokes site session, explicit-disconnect guard blocks auto-reconnect resurrection, reconnect needs fresh approval; kill switch disconnects provider. Tests: disconnect 9/9, portal 134. Faucet remains simulation-labelled until real testnet broadcast lands.

- **2026-12-14 — KAT Wallet Drawer (DoggyMarket-style, built for KAT):** More → KAT Wallet Drawer slide-over with Runes/Inscriptions/Collections/Activity tabs, UNKNOWN balances, cardinal-vs-protected UTXO badge; keys stay in extension vault, kat_signPsbt only. Simulation/audit-gated, nothing broadcast, no real funds.
- **2026-12-14 — faucet/inventory sheets no longer auto-open on launch:** Testnet Faucet and Multi-Chain Inventory open only from More-tab clicks; a persisted/deep-link `#faucet`/`#inventory` hash is stripped to `#overview` and never opens a sheet on refresh/relaunch. UI regression covers hash-alone-never-opens + More-click-opens + Close-hides.
- **2026-12-14 — window.cat connected-state layer + faucet tkat1 fix:** portal account pill + 280px dropdown (copy address, explorer, UNKNOWN balances, disconnect), live accountsChanged/networkChanged sync with toasts, silent auto-reconnect, network-mismatch banner; testnet faucet validator now accepts kat1/tkat1/bcrt1 bech32m with checksum verification (was kat1/tb1 only, rejecting every real testnet wallet). See WALLET-DAPP-CONNECTION-2026-12-14.md. Pre-audit testnet/regtest only, no real funds.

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

Prototype v2.1: `prototype-v2.1.html` (43,899 B raw / 15,326 B gzip) — behavior change only, data unchanged (embedded JSON bytes identical to v2; canonical hash `535e8a535a341951…`). Its embedded loader is generated verbatim from `src/katordi-loader.js` by `tools/build-prototype.mjs` (single source of truth; never hand-edit the embedded copy — edit source and regenerate; build is deterministic/idempotent). Hardened loader: unknown keys rejected everywhere except inside `extensions`; part binding is the named `PART_BINDING` table versioned with schema 1.1.0; fusion socket/docks_to cross-checked against `combined_form.sockets`; `order` unique 1..5 matching docking-window start order. Generated 2D fallback: if WebGL is unavailable, context-lost, or init throws (blank lions on DeWayn's phone), the viewer draws the five lions on a 2D canvas from the same metadata colors/names/ring-to-fused positions, Fuse/Reverse/slider still animate, and the status line reads "2D fallback — WebGL unavailable in this browser" instead of blank; UI renders before init is attempted. Rebuild order: `node tools/build-prototype.mjs` then `node tools/build-website.mjs`. Portal lions are a native inline canvas viewer generated into `website/index.html` from `data/guardians.json` (no iframe/srcdoc/sibling file/WebGL — iframe and srcdoc both blanked/white-paged in DeWayn's single-file mobile preview while prototype-v2.1 alone rendered); Home + Guardians share state, detail-panel focus syncs directly, Inscriptions is a native honest status panel, index 261,901 B (<262 KB single-file cap, raised post-freeze for wallet wiring; frozen baseline 183fd3c untouched historically), and `../8ie8ie-portal-lite.html` is byte-identical to index.

Locked sequence 2026-12-13 (DECISIONS-2026-12-13.md): Dynamic Consensus Reflex is a non-consensus battle-state visualizer only (src/reflex.js, hysteresis/cooldown, manual override precedence, thresholds regtest-calibrated 2026-12-13); RandomX standalone/native, no AuxPoW bridge; read-only gateway polling client with STALE demotion (src/gateway.js, KAT_GATEWAY=null default, honest UNKNOWN); provenance history adapter + endpoint spec (PROVENANCE-ENDPOINT-SPEC-2026-12-13.md, bridge handler built locally src/provenance-bridge.js + tools/bridge/, not deployed/hosted); real audio SVG generator (src/audio-svg.js, Forge form, 65 KB cap, signing NOT_AUTHORIZED); signing design doc only (SIGNING-DESIGN-2026-12-13.md, no write code). Tests 87/87, site 138/138 after gated-items closure. Kingdom architecture 2026-12-13 (KINGDOM-ARCHITECTURE-SPEC-2026-12-13.md): five Guardian Ministries (Forge Armorer, Sentinel Warden, Pulse Herald, Nexus Sorceress, Sovereign Monarch) as non-consensus monitoring arms, portal Kingdom Ministry/Telemetry tab generated by tools/build-website.mjs, dual-tier treasury design-only (no wallet code/addresses/transfers), native UTXO/no external smart contracts, childhood concept woven in as Co-Op Formation + Three-Tier Vault. Nexus Sorceress layer 2026-12-13 (NEXUS-SORCERESS-SPEC-2026-12-13.md): central beacon of truth, sole provider of immutable state proofs, explorer/indexer governance, query isolation, portal magic-mirror canvas (hue/particle telemetry, capped, reduced-motion, honest UNKNOWN proofs), Co-Op Sync logic (both-green sync, anomaly/unknown treasury stasis, never green on UNKNOWN). Tests 91/91, site 141/141. Sovereign bridge layer 2026-12-13 (SOVEREIGN-BRIDGE-SPEC-2026-12-13.md, src/sovereign-bridge.js): zero-trust external bridge verification (trusted anchors, verification ladder, unverified never parity), read-only telemetry pipeline stripping execution payloads, portal Kingdom bridge canvas (liquidity/latency/congestion honest UNKNOWN, gold parity/cyan sync), consensus isolation with automated pipeline halt + alert on write/consensus attempts (chain finality/consensus untouched), no bridge deployment/keys/transfers. Tests 96/96, site 142/142.

Security and external audit: see [SECURITY.md](SECURITY.md) and the [External Audit Handoff Brief](EXTERNAL-AUDIT-HANDOFF-2026-12-13.md) for the `audit-freeze-183fd3c` target, critical invariants, deterministic baseline (113/113 tests, 142/142 site checks), and mainnet gate. Execution steps (tag publishing, gated 3-stage gateway plan, auditor Q&A) are in the [Audit-Freeze Playbook](AUDIT-FREEZE-PLAYBOOK-2026-12-13.md) — documentation only; no tag published or gateway deployed. Portal–wallet authorization handshake: [PORTAL-WALLET-HANDSHAKE-2026-12-13.md](PORTAL-WALLET-HANDSHAKE-2026-12-13.md).

Pioneer & Creator: DeWayn Blaze, Next Hustle since 1997.
Build functional technology that lasts.

## Portal wallet wiring (post-freeze, 2026-12-13)
Connect opens the KATORDINALS WALLET panel: injected provider detection
(`window.katordinals`), request-only signing prompts (confirmation in
extension UI only, keys never in portal), chain allowlist
`kat:regtest`/`kat:testnet` with mainnet rejected pre-request, and a
simulated WalletConnect session flow (honest `RELAY_NOT_CONFIGURED`, no
relay/projectId) with exact chains/permissions/provenance approval prompt
and kill switch. Generated by `tools/build-website.mjs`; docs/ + lite
copy byte-identical. Tests 114/114, site 143/143.

## State-recovery chaos simulation (2026-12-13)
Deterministic partition/reconnect, fork/reorg auto-healing inside the
6-block finality window, deviant state-root quarantine + Nexus flag,
latched-halt containment, and genesis/checkpoint replay identical under
seeded restart interruptions: 240 episodes, 106,685 deliveries, all
success criteria zero. Simulation only, no live node/consensus change.
See [STATE-RECOVERY-CHAOS-2026-12-13.md](STATE-RECOVERY-CHAOS-2026-12-13.md);
re-run `node tools/state-recovery-chaos-simulation.mjs`.

## Daemon provisioning hardening (2026-12-13)
Strict `validateDaemonProvisioning` (absolute metachar-free binary/datadir paths, datadir outside repo, complete five-port object — partial rejected, exact regtest/loopback argv, injectable exists check), `validateRpcAuthLine` + external-auth provisioning plan (0600 outside repo, never logged), heartbeat guard (lag/timeout/error → frozen LOCKED, recovery = good ping + authenticated operator reset), and bypass-probe → Nexus treasury stasis across all five ministries. Portal wallet prompt is `kat_signPsbt` only (`personal_sign` removed via generator; docs/lite byte-identical). Live daemon **BLOCKED** — no binary on this machine, simulation only. Tests 124/124, site 144/144. See [DAEMON-PROVISIONING-2026-12-13.md](DAEMON-PROVISIONING-2026-12-13.md).

## RC super stress sign-off (2026-12-13)
Combined cross-repo threat/chaos harness: 2,008 cases, zero accepted,
zero crashes; three hardening fixes (strict origin shape, nested IPC
scan, recursive consensus-attempt detection). GO for pre-audit freeze,
NO-GO mainnet/store until BLOCKED live gates clear. See
[RC-SIGNOFF-2026-12-13.md](RC-SIGNOFF-2026-12-13.md);
re-run `node tools/rc-super-stress.mjs`.

Testnet faucet (simulation, portal More → Developer Tools; self-contained `src/faucet.js` in this repo, signing boundary in `RTBNXH/KATORDINALS-WALLET` — no separate faucet repo needed): [FAUCET-2026-12-13.md](FAUCET-2026-12-13.md); re-run `node tools/faucet-stress.mjs`.

Multi-chain inventory (portal More → Assets; isolated full-view workspace,
read-only, zero signing, per-chain Blob worker threads, honest UNKNOWN —
no RPC configured): [MULTICHAIN-INVENTORY-2026-12-13.md](MULTICHAIN-INVENTORY-2026-12-13.md).

Total-coverage readiness audit (2026-12-13): GO final sovereign threat
simulation (local/regtest/model), NO-GO live/mainnet/store — BLOCKED gates
explicit. See [READINESS-AUDIT-2026-12-13.md](READINESS-AUDIT-2026-12-13.md);
cross-repo copy in `RTBNXH/KATORDINALS-WALLET`.

Sovereign cross-layer simulation (2026-12-13): daemon RPC
malformed/conflicting transport across all five ministries, heartbeat
latch, Nexus stasis across all ministries, sovereign bridge conflict,
bridge-finality replay, 7-chain inventory (Robinhood Chain
exploration-only card added, read-only worker, zero signing, UNKNOWN),
faucet exhaustion/Sybil, zero live bleed (read-only RPC ledger) —
182/182 contained, tests 128/128, site 147/147, UI 165 checks, portal
275,453 B docs/lite byte-identical, generated UI previews in
`docs/snapshots/` (no headless browser; labelled previews, not
screenshots). See
[SOVEREIGN-CROSS-LAYER-SIMULATION-2026-12-13.md](SOVEREIGN-CROSS-LAYER-SIMULATION-2026-12-13.md);
re-run `node tools/sovereign-cross-layer-simulation.mjs`. Not pushed.

- [KAT Full Audit 2026-12-14](KAT-FULL-AUDIT-2026-12-14.md) — whole-project audit: GO pre-audit freeze, NO-GO mainnet/live.
- [25 Questions Audit 2026-12-14](25-QUESTIONS-AUDIT-2026-12-14.md) — PASS 2 / PARTIAL 19 / FAIL 4; .cat domains, covenants, burn/treasury not built.
- [25-Point Launch Audit 2026-12-14](25-POINT-LAUNCH-AUDIT-2026-12-14.md) — PASS 10 / PARTIAL 12 / FAIL 3; .cat covenant + treasury fee not built; easy gaps fixed.
- [Composite Weapon 2026-12-14](COMPOSITE-WEAPON-2026-12-14.md) — Jaguar Blaze Blade executive-access metadata, genesis mint simulation only (not minted), right-hand scene + node-alert counter-sweep.
- [Armory 2026-12-14](ARMORY-2026-12-14.md) — Armory tab, weapon inspect alongside lions, read-only schema-validated alert listener simulation, beacon/summon/counter-sweep, tight CSP `connect-src 'self'`.
- [Armory Modules 2026-12-14](ARMORY-MODULES-2026-12-14.md) — per-Guardian rig modules: Nexus Vision sensors, Sentinel Interceptor blasters, Forge Heavy micro-missiles, Sovereign Command kinetic shield (passive normal), Pulse Herald beacon; alert beacon/shield-raise/summon/counter-sweep.
- [Relay WS Hardening 2026-12-14](RELAY-WS-HARDENING-2026-12-14.md) — relay WebSocket client simulation: auth token required before stream (memory-only, never stored), exponential backoff with jitter capped 30s, resync-snapshot recovery with replay dedupe and no false alarms, read-only schema-validated events, placeholder relay absent from CSP, disconnected fail-closed by default.
- [Threat Matrix & Telemetry 2026-12-14](THREAT-MATRIX-TELEMETRY-2026-12-14.md) — read-only director state machine + allowlist JSON telemetry exporter (guardian status, loadout ids, sanitized vectors; zero secrets/device/memory, no RPC/signing), plus `tools/security-scan.mjs` static-lint + secret-scan gate wired into tests and `.githooks/pre-commit` (`git config core.hooksPath .githooks`).

## One-click node starter (separate from the wallet)
[`node-starter/`](node-starter/README.md) is the downloadable
beginner package: pick your device (Windows / macOS / Linux /
Raspberry Pi separate track), one click starts a regtest node
(`listen=0`, loopback RPC, preflight checks, stop/status/logs/reset).
Zip: `node-starter/dist/kat-node-starter.zip` (checksums inside;
rebuild `node tools/build-node-starter.mjs`). No binary included,
regtest only, mainnet NO-GO. See
[NODE-STARTER-2026-12-14.md](NODE-STARTER-2026-12-14.md).

## Run a regtest node (beginner default, advanced overrides)
**Beginner mode (default, automated)** — one command, zero decisions:
`./kat-node-setup.sh` (Windows: `kat-node-setup.bat`) finds katd,
generates the loopback-only regtest config + credentials (0600,
outside repo), launches `-regtest -server=1`, RPC/ZMQ on 127.0.0.1
only, zero manual file editing. `--dry-run` prints the plan first;
`--daemon` launches in the background. Extra katd flags are refused
in beginner mode so nothing is configured by accident.
**Advanced mode (manual overrides)** —
`./kat-node-setup.sh --advanced -- -regtest -printtoconsole -rpcport=19443`
(`--manual` / `--mode=advanced` also work): allowlisted flags pass
through (`-daemon`, `-printtoconsole`, `-listen=0/1`, `-debug=*`,
`-rpcport=*`, `-port=*`); mainnet/testnet/signet and every
non-loopback bind are still refused, exit 3. No binary = config
written + honest BLOCKED exit 2. Regtest only, mainnet NO-GO. See
[SANDBOX-AND-NODE-SETUP-2026-12-14.md](SANDBOX-AND-NODE-SETUP-2026-12-14.md).

Portal **Connect Wallet** opens a dual-option modal: browser
extension (`window.cat`, detected fail-closed — absent or spoofed
disables the option) or the built-in ephemeral web wallet
(session-only, no keys in the page, signing unavailable there;
`kat_signPsbt` stays in the extension).

- [Release asset + modal + node modes 2026-12-14](RELEASE-ASSET-AND-MODAL-2026-12-14.md)
