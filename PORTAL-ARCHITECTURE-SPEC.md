# KAT Five Guardians — Unified Portal Architecture Spec
DeWayn approved 2026-12-12 11:25 EST. Lions are placeholders: DeWayn will create and replace the 3D lions with his own later. Engine must accept swapped lion assets without redesign.

## Purpose
Guardians are the face of the Unified Portal (indexer + mempool + block explorer + rune etcher). They watch and defend the KAT chain as a monitoring/visualization layer. They do not modify consensus, transactions, wallets, or chain state. Visual alerts are not a security guarantee.

## Lion = subsystem (do what they say, and more)
- FORGE (Creator, right arm) — rune etcher / inscribe. Creation flow, etch/inscribe status, fee display.
- SENTINEL (Protector, left arm) — mempool watch. Pending txs, unusual activity, WATCH state carrier.
- PULSE (Life Force, torso) — block heartbeat. Block interval, height, sync state; core rhythm = chain rhythm.
- NEXUS (Connector, hips/legs) — indexer/relay. Inscription/rune indexing, ownership lookup, relay health.
- SOVEREIGN (Leader, head) — explorer command. Overview, search, final network state, activation authority.

## Fusion rule
Fusion unlocks when all five subsystems are represented and reporting healthy/verified state. A down, stale, or unverified subsystem dims its lion and locks fusion. Missing data never renders as healthy.

## WATCH states (from reported data only)
NOMINAL / NOTICE / WARNING / CRITICAL / UNKNOWN, each with timestamp, data source, observation, severity, confidence, last successful update. Thresholds TBD with real KAT data sources; no invented endpoints.

## Two builds, one engine
1. Standalone inscription viewer: lean, ~16 KB target, under the 65 KB cap, procedural placeholder lions, mock-free honest states (unverified shown as unverified).
2. Portal build: extended, live read-only data adapters per subsystem, engagement during block confirmation.

## Lion asset replacement (later, DeWayn's models)
- Placeholder procedural lions now; DeWayn creates final 3D lions (Blender or other) and they replace placeholders.
- Asset contract per lion: named parts (head/jaw/mane/legs/paws/tail/cannon), fusion attachment points, origin, scale, emissive channels. Format TBD (glTF/GLB preferred for portal; inscription build may keep procedural or quantized geometry to fit cap).
- Renderer, fusion engine, and data adapters must not depend on placeholder geometry.

## Security
Read-only adapters; indexer responses untrusted and schema-validated; no keys/custody/signing/broadcast in viewer or portal; any transaction flow is a separate explicitly authorized workflow.

## Open decisions
- Real KAT data sources per subsystem (node RPC, indexer API, mempool feed) — none invented.
- WATCH thresholds. Ultimate protector name/weapon. Holder rights per guardian.
- Premine 60/40 and smart-staking reconciliation (separate track, does not block portal).

## Hosting / naming (DeWayn, 2026-12-12 11:26 EST)
Massive website, a section per subsystem/guardian. Lives on 8ie8ieengine.xyz (~2 years left on the domain) under the 8IE8IE Engine name until a traditional KAT website exists. DeWayn may look for a longer domain deal (~5 years); work with what exists now. No domain purchase authorized.

## Update 2026-12-12 11:41 EST — Katordi
Fused form branded Katordi; base layer stays KAT, never renamed. Autonomic fusion on network stress/attack trigger + manual override. Guardian and Katordi states tracked live on-chain (write workflow TBD: signer/fees/frequency). Portal adds Marketplace. Audio SVG session-file mint template. Full plan: KATORDI-MASTER-ARCHITECTURE-PLAN.md.
