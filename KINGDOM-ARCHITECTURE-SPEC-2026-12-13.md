# Autonomous Kingdom Architecture — Spec (2026-12-13)

Status: **architecture spec + portal Ministry/Telemetry view**. Approved by
DeWayn 2026-12-13 ("proceed with the Architecture Spec + Portal
Ministry/Telemetry View, keeping the Treasury as design-only and leaving
consensus completely untouched").

This spec structures the KAT protocol as an autonomous kingdom: five
Guardian Ministries reporting through a live telemetry mesh to the King,
a dual-tier treasury with strict isolation between governance and
operational spending, and sovereign integrity on native UTXO state
transitions with no external smart-contract layer.

## 0. Locked constraints (govern every section below)

These constraints were locked by DeWayn on 2026-12-13
(`DECISIONS-2026-12-13.md`) and are not reopened by this spec:

1. **Guardians are non-consensus monitoring arms.** Ministry titles are
   roles and visualization. No Guardian executes ledger transitions,
   enforces consensus rules, controls finality, or executes a defense
   quarantine. The Dynamic Consensus Reflex is a battle-state
   **visualizer only** — it never spikes difficulty, freezes finality,
   or modifies consensus, transactions, wallets, or chain state.
2. **Treasury is design-only.** No wallet code, no addresses, no keys,
   no transfers, no drip automation is built or authorized by this
   spec. Implementation requires a separate explicit authorization from
   DeWayn naming signer set, addresses, and limits.
3. **Read-only first.** Gateway/telemetry is read-only; signing/write
   boundaries live in `SIGNING-DESIGN-2026-12-13.md` and stay disabled
   until DeWayn authorizes them.
4. **Honest states.** Without a deployed, identity-verified gateway,
   live values are `UNKNOWN` / `STALE` / `LIVE-UNVERIFIED` — never
   fabricated. Regtest proof numbers stay labeled as regtest proof.
5. **Governance preserved.** King (DeWayn, Pioneer & Creator) is
   supreme authority; Princess remains reserved/unassigned/inactive;
   SOVEREIGN coordinates the Five and reports to the King, never
   replaces him; KAT is never renamed Katordi (Katordi is the fused
   form only). Eligibility nulls in `data/guardians.json` untouched.
6. **No mainnet.** Outside audit still gates mainnet. RandomX
   standalone/native is the mining direction; no AuxPoW bridge.

Where the original master prompt described ledger execution
("Forge: native UTXO creation and block throughput", "Sentinel:
enforces consensus rules and executes the defense quarantine",
"Sovereign: maintains strict protocol finality"), this spec records
the locked reinterpretation: those functions belong to the chain/node
layer (chain repo, outside-audit gated); the ministries **watch,
measure, visualize, and report** them. The kingdom framing is kept;
the consensus boundary is not crossed.

## 1. Guardian Ministries (monitoring arms, zero treasury overlap)

The five Guardians operate as independent functional arms. Each
ministry has one watch domain, reports independently (one down never
fabricates another), and has **zero overlap into treasury governance**:
no ministry holds, moves, approves, or accounts for funds. Treasury
authority is human multi-sig only (§3).

| Ministry | Guardian | Part | Watch domain (visualization/reporting) | Portal surface |
|---|---|---|---|---|
| **Armorer** | FORGE | right arm | Creation readiness: etch/inscribe availability, fee/status presentation, capability vs authorization state. Watches the forge; does not create UTXOs or set block throughput (node/miner layer). | Forge tab, Kingdom card |
| **Warden** | SENTINEL | left arm | Mempool defense watch: depth, fee pressure, anomaly level (regtest-calibrated thresholds), battle-state trigger telemetry. Visualizes defense state; does not enforce consensus or execute quarantine. | Mempool tab, battle banner, Kingdom card |
| **Herald** | PULSE | torso | Propagation heartbeat: block height/interval, tip freshness, sync honesty, stale detection. Announces chain rhythm; does not reroute mempool traffic. | Overview/Command, Kingdom card |
| **Sorceress** | NEXUS | hips & legs | Central beacon of truth: governs explorer/indexer, sole provider of immutable state proofs, parent+mint provenance (see `NEXUS-SORCERESS-SPEC-2026-12-13.md`). Broadcasts proofs; executes no transactions, writes no chain state. | Indexer tabs, detail pages, Kingdom card + magic mirror |
| **Monarch** | SOVEREIGN | head | Coordination & command view: explorer overview, five-ministry roll-up, Katordi fusion presentation, reports to the King. Commands the *view*; does not control finality or the fusion reflex at consensus level. | Explorer tab, Command, Kingdom card |

Ministry rules:

- **Independent derivation.** Each ministry state is derived from its
  own source (`src/state.js`, `src/guardians.js`); verification ladder
  applies (UNAVAILABLE → SOURCE_IDENTIFIED → RESPONSE_VALIDATED →
  NETWORK_VERIFIED → CORROBORATED, plus STALE/CONFLICTING). Source
  presence is never "VERIFIED" by itself.
- **Reporting chain.** Ministries → SOVEREIGN coordination → King
  command view (`src/reporting.js`): every report carries guardian,
  event, severity, timestamp, source, verification status, recommended
  action, authorization required, resolution. Observation is separated
  from recommendation; CRITICAL severity is never demoted.
- **No privileged execution.** A ministry report can recommend; only
  the King authorizes. No ministry, agent, or automated system
  overrides the King.
- **Katordi.** When all five ministries are represented and healthy
  (plus verified ownership for a FUSED claim), the fused form is
  Katordi. Battle state (DEFENSIVE display) is driven by SENTINEL
  anomaly telemetry with hysteresis/cooldown/manual override
  (`src/reflex.js`) — visualization only, `consensusTouched:false`.

## 2. Live Telemetry Mesh

All operational metrics from the ministries report continuously to the
monitoring layer, giving visibility into node stress and defense
states.

- **Sources (read-only):** operator-configured HTTPS gateway
  (`src/gateway.js`, portal polling 15s, STALE demotion after 45s,
  exponential backoff, private-host rejection, credentials omitted).
  `KAT_GATEWAY=null` (current live site) = no fetch, honest UNKNOWN,
  regtest proof data stays labeled as proof.
- **Node stress:** mempool depth + fee pressure vs regtest-calibrated
  thresholds (depthWarn 250 / depthCritical 1500 / feeWarn 10 /
  feeCritical 50 sat/B; `THRESHOLD-CALIBRATION-2026-12-13.md`).
  Not mainnet-calibrated; re-calibrate on real load.
- **Defense state:** SENTINEL anomaly level
  (NOMINAL/WARNING/CRITICAL/UNKNOWN), battle visual on/off + source
  (autonomic/manual) + reason, cooldown/hysteresis state.
- **Ministry health:** per-ministry status line in the Kingdom view,
  fed from the same telemetry object as the battle banner
  (`window.__katBattle`) so banner, Kingdom view, and Command never
  disagree. Ministries without a live source read UNKNOWN.
- **Stale honesty:** telemetry older than the STALE window withdraws
  live claims (battle claim withdrawn, values demoted to STALE/UNKNOWN)
  rather than showing frozen numbers as current.
- **Deployment gate:** public gateway hosting still needs DeWayn's
  authorization and target host. Until then the mesh is wired and
  honest, not live.

## 3. Dual-Tier Treasury & Allowance Architecture (DESIGN ONLY)

Strict isolation between governance and operational spending.
**Nothing in this section is implemented.** No wallet code, addresses,
keys, or transfer logic exists in this repo, and none is authorized
by this spec.

### Tier 1 — Central Multi-Sig Vault (Core)

- Holds core protocol funds (premine allocation, protocol liquidity,
  reserves — amounts and splits remain DeWayn's recorded decisions,
  e.g. 210,000 KAT premine slow-drip; 60/40 validator-security /
  creator-grants reconciliation still owed).
- **Human multi-sig signatures required for any treasury movement or
  policy adjustment.** No agent, ministry, or automated system can
  sign, co-sign, or initiate a Tier 1 movement.
- Signer set, threshold (m-of-n), address, and recovery procedure:
  **undecided — DeWayn's decisions**, to be recorded before any
  implementation. Keys never enter the portal (see
  `SIGNING-DESIGN-2026-12-13.md`).

### Tier 2 — Operational Allowance Wallet

- Receives periodic, bounded UTXO drips from Tier 1 — each drip itself
  a human multi-sig Tier 1 movement, sized by protocol-enforced drip
  limits (per-drip cap, per-period cap, minimum interval; values
  undecided, DeWayn's call).
- Sub-agents draw **strictly** from the Allowance Wallet to fund
  approved operational costs: rewards, deployments, infrastructure.
- Sub-agent spending is bounded by allowance balance + drip limits;
  when the allowance is empty, spending stops — there is no automatic
  refill path that bypasses Tier 1 human signatures.

### Boundaries (hard rules)

- Sub-agents **cannot access, alter, or deplete** the Core Multi-Sig
  Vault. No ministry has treasury overlap (§1).
- Allowance ≠ authority: holding operational funds grants no
  governance, consensus, or policy rights.
- Every Tier 2 spend must be attributable (who/what/why) in reporting
  to the King; confidential treasury records never appear on the
  public portal. The portal Kingdom view shows treasury status as
  **DESIGN ONLY / NOT IMPLEMENTED** — no balances, no addresses.
- Implementation gate: separate explicit authorization from DeWayn
  naming signer set, threshold, addresses, drip limits, and audit
  requirements. Outside audit gates mainnet funds regardless.

## 4. Sovereign Integrity

- **Native UTXO state transitions only.** The protocol operates
  strictly on native UTXO transitions (inscriptions, Runes
  etch/mint, native transfers). **No external smart-contract layers**
  are permitted — no EVM/VM sidecar, no bridged contract state, no
  off-chain state machine presented as ledger truth.
- **Deterministic validation.** Governance (off-chain, King-led) and
  ledger validation (consensus, node layer) remain separate and
  deterministic; neither masquerades as the other.
- **Isolation from centralization vectors.** Read-only telemetry,
  human multi-sig treasury, allowance-bounded agents, honest UNKNOWN
  states, and no privileged portal execution keep any single
  component — including this portal — from becoming a control point.
  The portal can be wrong or offline without affecting the chain.
- **Naming integrity.** KAT is the base chain/protocol, never renamed;
  Katordi is exclusively the fused five-Guardian form; ministries are
  titles of the five Guardians, not new entities or tokens.

## 5. Portal Ministry/Telemetry view (implemented)

Generated into `website/index.html` by `tools/build-website.mjs`
(never hand-edit the generated blocks), synced byte-identical to
`docs/` and the lite single-file copy:

- **Kingdom tab** (`#kingdom`): five ministry cards (Armorer, Warden,
  Herald, Sorceress, Monarch) with watch domain, non-consensus
  boundary line, and live status line per ministry; each card routes
  to its protocol tab.
- **Telemetry mesh strip:** gateway state, node stress (mempool depth
  + SENTINEL level), defense/battle state + source, consensus line
  ("untouched — visualizer only"). UNKNOWN without a gateway.
- **Treasury panel:** Tier 1 / Tier 2 cards labeled DESIGN ONLY — no
  balances, addresses, or actions.
- **Governance strip:** King supreme, Princess reserved, reporting
  chain — mirroring Command.
- **Nexus magic mirror + Co-Op Formation:** see §6 and
  `NEXUS-SORCERESS-SPEC-2026-12-13.md`.

## 6. Childhood concept — Co-Op Formation + Three-Tier Vault (woven in)

DeWayn dropped the concept 2026-12-13; the open slot is filled by his
words, not invention:

- **Co-Op Formation (back-to-back sync).** Guardians hold the
  perimeter (SENTINEL anomaly watch); Scribes/Indexers hold proof
  parity (Nexus state proofs). Both green **simultaneously** triggers
  the **Co-Op Sync State**: magic mirror turns gold/cyan and the
  treasury blueprint is illuminated for review. Either anomaly or
  out-of-sync locks the treasury view in **stasis** (dimmed,
  `STASIS_LOCKED`). Implemented in the Kingdom view
  (`window.__katCoopSync`): Guardians green requires NOMINAL level,
  no battle state, and fresh gateway telemetry; Scribes green
  requires verified proof parity (`__katProofParity`, set only by a
  future identity-verified bridge). **Sync can never claim green on
  UNKNOWN** — without a gateway the state is `UNKNOWN` and the
  treasury view stays stasis-locked. Illumination is for *review*
  only; treasury remains design-only, no signing path opens.
- **Three-Tier Vault.** Tier 1 **Consensus Floor** — untouched
  bedrock (chain/node layer, outside-audit gated). Tier 2 **Nexus
  Sorceress Scrying Portal** — one-way glass: telemetry/read-only
  bridge, proofs flow out, nothing writes in. Tier 3 **Treasury
  Chamber** — design-only, air-gapped (§3). The tiers map to the
  locked boundaries: consensus untouched, read-only first, treasury
  design-only.

## 7. Open decisions (DeWayn's, untouched by this spec)

- Treasury: signer set, m-of-n threshold, addresses, drip limits,
  premine/60-40 reconciliation.
- Gateway hosting authorization + target host (telemetry mesh go-live).
- Eligibility nulls (`distinct_owners_required`,
  `min_confirmations`, `grace_period_s`), Princess appointment/reward,
  emblem anchor — unchanged.
- Signing/write authorization (separate design, disabled).
- Fallback mesh / quarantine sidecar: remain missing by decision;
  any future design must respect §0 (non-consensus, read-only first).
