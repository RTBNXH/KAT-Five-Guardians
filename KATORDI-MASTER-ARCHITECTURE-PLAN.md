# Master Architecture Plan: KAT Protocol & Katordi Engine
Received from DeWayn 2026-12-12 11:41 EST.

## 1. Brand & identity separation
- Base layer (blockchain, mempool, indexer, explorer, inscription/rune etcher) stays branded KAT.
- Fused form of the five guardians is branded Katordi.
- Never rename the base KAT chain/ledger to Katordi. KAT = infrastructure; Katordi = unified operational state.

## 2. Guardian mechanics & autonomic fusion
- Five guardians retain distinct roles, duties, defensive/offensive capabilities separately.
- Autonomic fusion: dynamic stress-trigger; network stress spike or direct attack triggers fusion into Katordi, pooling functions into a hardened defensive threshold. Manual override remains available.
- State tracking: individual guardian states and fused Katordi state tracked live on-chain.

## 3. Unified portal & ingestion engine
- One frontend: Indexer, Mempool, Block Explorer, Marketplace, Inscription/Rune Etcher.
- Frontend state machine wired directly into mempool; anomalies/user actions reflect immediately.
- Indexer tracks parent inscription + subsequent mints for complete provenance.

## 4. Minting, runes, node inscriptions
- Etcher supports Runes + broader node inscriptions.
- Deployer allocation: fair mint (deployer controls parent, rest first-come) or pre-mine/reserve.
- Audio SVG template with embedded metadata; users mint session files onto the ledger.

## Engineering notes / open calls
- On-chain state tracking means writes: who signs, who pays fees, how often? Read-only visualization stays the default until that workflow is explicitly authorized.
- Autonomic trigger needs measurable thresholds (block interval, mempool depth, peer count, reorg) from real data; "attack" detection is heuristic, labeled with confidence.
- Defensive/offensive capabilities = monitoring, alerting, rate-limit/portal hardening actions; not consensus modification.
- Marketplace joins the portal (KAT Markets fees already approved for regtest 2026-12-01).
