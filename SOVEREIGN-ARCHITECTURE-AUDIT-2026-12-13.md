# Sovereign Architecture Audit — 2026-12-13

Read-only audit of `~/workspace/kat-five-guardians` against the master prompt
blueprint (System Directive: Reset & Sovereign Architecture Sync), plus the
follow-on directive: Dynamic Consensus Reflex, three-tier guardian fallback
mesh, Sentinel mempool quarantine sidecar.

**Scope honored:** no code changes, no push, regtest proof untouched. This
report is the only file written. Counts below are occurrence counts from a
case-insensitive scan of all non-binary files (`.webp` excluded), including
generated copies (`docs/`, `website/prototype-v2.1.html`) unless stated.
Line references are to the files as found 2026-12-13 ~01:07 EST.

**Headline:** Branding separation (KAT base / Katordi fused) is DONE and
enforced in code. Portal unification is DONE as UI, PARTIAL as live wiring
(gateway is `null`; data is dated regtest proof). Guardian autonomy,
stress-trigger fusion, telemetry, provenance, and mint controls exist as
engines/UI with honest NOT_AUTHORIZED boundaries — the missing layer in every
case is the same: a deployed read-only public gateway + authorized signing
workflow + calibrated thresholds. The three new directives (Consensus Reflex,
fallback mesh, quarantine sidecar) are MISSING as implementations and, for
Consensus Reflex, conflict directly with the recorded architecture rule that
Guardians do not modify consensus.

---

## 1. Core infrastructure & branding

### 1.1 KAT base layer branding — DONE
- Base layer branded KAT throughout: explorer ("KAT explorer",
  `website/index.html:721` area), mempool ("KAT mempool.portal",
  `website/index.html:753`), indexer KATORDINALS (`website/index.html:870`,
  13 occurrences / 4 files), KAT Runes (`website/index.html:910`).
- Spec: `KATORDI-MASTER-ARCHITECTURE-PLAN.md:5` "Base layer … stays branded
  KAT"; `PORTAL-ARCHITECTURE-SPEC.md:41` "base layer stays KAT, never renamed".
- Code invariant: `src/governance.js:6`
  `chain:{id:'kat',name:'KAT',kind:'blockchain',renamedToKatordi:false}` and
  `src/governance.js:29` `katNotRenamed` check. This is a tested invariant,
  not just copy.

### 1.2 Katordi fused-state branding — DONE
- "Katordi": 351 occurrences / 32 files. `combined_form`: 197 / 14 files
  (schema 1.1.0 metadata in `data/guardians.json`, loader
  `src/katordi-loader.js`, generated detail data in `website/index.html`).
- Fused form named Katordi in portal tab list (`website/index.html:1229`),
  detail entries (`website/index.html:2060`, katordi-fusion entry), fusion
  engine (`src/fusion.js:1,25`).
- Zero occurrences of "Katordi chain" or "Katordi blockchain" — the base
  chain is never renamed in copy or code.

### 1.3 Legacy / mismatched names — PARTIAL (2 stale spots, 0 in live site)
Verified zero occurrences repo-wide: "Ultimate Guardian", "KAT Ordinals",
"Killer" (so no "Killer Audio Tools"), "A.I.E. Engine".
Remaining legacy references:
1. `PORTAL-ARCHITECTURE-SPEC.md:38` — "under the A.I.E. name" (pre-rename
   hosting note; superseded by 8IE8IE Engine correction 2026-12-12 16:19 EST).
2. `portal/index.html:18` — old portal shell header still says "A.I.E.".
   This shell is superseded by `website/index.html` but still in repo.
3. `README.md:3` — "One ultimate protector" (lowercase, descriptive, not the
   banned proper name; flagging for DeWayn's call, not a violation).
4. `README.md` size claims stale: prototype v2.1 listed 43,243 B (actual
   43,899 B) and "index <200 KB" (actual 238,987 B). Docs drift, not naming.
- Live site is clean and guarded: `website/check-site.mjs:67,101` assert
  `8IE8IE Engine` present and `A.I.E.` absent from `website/index.html`.
- 8IE8IE: 78 occurrences / 9 files; `8ie8ieengine` domain: 8 / 4 files.
  KATORDINALS rename is complete (0 "KAT Ordinals").

**Pending wiring:** update the 2 A.I.E. spots + README sizes in the next
approved change batch; decide whether `portal/index.html` is retired or kept
as a shell. No regression risk — text only, but `portal/index.html` should not
be linked publicly until renamed.

---

## 2. Autonomic guardian logistics

### 2.1 Individual autonomy / distinct duties — DONE (engine), PARTIAL (live)
- Duties defined once, consumed everywhere: `src/state.js:7-11` GUARDIANS
  table (FORGE Creator/etch-inscribe, SENTINEL Protector/mempool-watch,
  PULSE Life Force/block-heartbeat, NEXUS Connector/indexer-relay,
  SOVEREIGN Leader/explorer-command).
- Independent derivation: `src/guardians.js:17-40` `refreshGuardians` updates
  each guardian from its own adapter result; header comment and
  `GUARDIAN-RESPONSIBILITY-MATRIX.md` state "one down never fabricates
  another's health". FORGE health/capability/authorization kept as three
  separate facts (`src/guardians.js:33-39`).
- Portal presence: each lion bound to its tab with tap-to-breakdown and
  protocol deep links (`website/index.html:748` SENTINEL/Mempool,
  `:868` NEXUS/indexer, `:952` FORGE, `:1202` PULSE/Command, SOVEREIGN/
  Explorer), detail data generated from `data/guardians.json`.
- Live autonomy is only proven on regtest (`PHASE3-OPERATIONAL-PROOF.md`:
  all five HEALTHY + NETWORK_VERIFIED at height 121, 2026-12-12). Public
  portal shows dated proof values, not live autonomy — gateway is null (§3.2).

### 2.2 Dynamic stress-trigger autonomic fusion — PARTIAL (parts exist, not wired together)
What exists:
- Stress signal: `src/guardians.js:11-16` `sentinelAnomaly(mempool,
  thresholds={depthWarn:1000, depthCritical:10000})` → NOMINAL/WARNING/
  CRITICAL/UNKNOWN with confidence. Reads both `size` and bridge `total`
  shapes (bug found live in Phase 3, fixed, tested `tests/run.mjs:198`).
- Defensive state: `src/fusion.js:2` FUSION_STATES includes DEFENSIVE;
  `src/fusion.js:21` defensive mode short-circuits evaluate() with reason
  "stress response, health not claimed"; `src/fusion.js:30`
  `setDefensive(on)`. Tested: `tests/run.mjs:36` "defensive never fakes
  healthy".
- Manual override: portal Fuse/Reverse/slider (`website/index.html:580,684`,
  handlers `:1945-1947`) and prototype equivalents. Manual visual fusion
  works today.
What is missing — the actual autonomic wire:
- **Nothing calls `setDefensive` from anomaly output.** No code path maps
  SENTINEL WARNING/CRITICAL → FusionEngine defensive mode, in src, portal,
  or tools. The trigger is specified (`KATORDI-MASTER-ARCHITECTURE-PLAN.md:10`,
  `PORTAL-ARCHITECTURE-SPEC.md:41`) but not connected.
- Thresholds are defaults in code (1000/10000 depth), explicitly
  uncalibrated: `PORTAL-ARCHITECTURE-SPEC.md` WATCH section "Thresholds TBD
  with real KAT data sources". Only depth is measured — no fee-rate spike,
  block-interval stall, peer-count drop, or reorg signals.
- No hysteresis/cooldown: a naive wire would flap DEFENSIVE on/off at the
  threshold boundary. No minimum-duration, no exit condition defined.
- Eligibility inputs that gate FUSED are still null owner decisions:
  `data/guardians.json:132-136` distinct_owners_required / min_confirmations
  / grace_period_s = null (tested `tests/run.mjs:253-255`). Defensive mode
  bypasses ownership by design; whether autonomic fusion should also bypass
  it is a DeWayn decision, currently implicit in code.
- Portal has no defensive/battle visual state driven by telemetry (see §6.1).

**Pending wiring (in order):** (1) DeWayn calibrates/approves thresholds +
which signals count as "attack" vs "stress"; (2) pure function
anomaly→defensive-intent with hysteresis + cooldown, unit-tested;
(3) wire in refresh loop (§3.2) so portal + engine share it; (4) visual
DEFENSIVE state in viewer; (5) manual override precedence rule (manual
Reverse during autonomic defensive: allowed? logged? King-only?).

### 2.3 Live telemetry (individual + fused) — PARTIAL
- Engine telemetry: `src/state.js:57-65` GuardianStateEngine with
  `onChange` listeners; per-guardian observation/source/observedAt/
  lastSuccessfulUpdate/latency/confidence/severity/verificationStatus
  (`src/state.js:14-21`). Verification ladder UNAVAILABLE→…→NETWORK_VERIFIED
  /CORROBORATED/STALE/CONFLICTING (`src/state.js:4-5`); stale demotion after
  120s default (`src/state.js:48-51`, tested `tests/run.mjs:22,134-138`).
- Reporting: `src/reporting.js:30-51` severity never demoted, King view
  fusion label HEALTH_READY_OWNERSHIP_UNVERIFIED.
- Adapter: `src/adapter.js` read-only, GET-only bridge routes, identity
  verification vs trusted genesis (`verifyIdentity`, `:112-125`),
  production gateway trust config (HTTPS + allowlists, private-host reject,
  `:37-55`). Proven live on regtest (Phase 3 proof).
- Missing: on-chain state tracking (blueprint §2 "tracked live on-chain")
  is **not built** — write workflow TBD (signer/fees/frequency) per
  `KATORDI-MASTER-ARCHITECTURE-PLAN.md` engineering notes and
  `PORTAL-ARCHITECTURE-SPEC.md:41`. Portal telemetry is static proof data;
  no polling loop exists in `website/index.html` (no `setInterval`; only
  animation `requestAnimationFrame` and boot `setTimeout`).

---

## 3. Unified portal, indexer & mempool integration

### 3.1 Single command portal — DONE (UI)
- 11 tabs, one panel at a time, hash routing: Overview, Guardians, Katordi,
  Explorer, Mempool, Ordinals (KATORDINALS), Runes, Inscriptions, Forge,
  Marketplace, Command (`website/index.html:1229`; panels
  `panel-overview`…`panel-command`). Covers blueprint's Indexer, Mempool,
  Block Explorer, Marketplace, Inscription/Rune Etcher, plus Guardians/
  Katordi/Command.
- Detail information pages for inscriptions/runes with Preview/Content
  full-screen views (`website/index.html:2060` ENTRIES, `:2197-2208`
  parents rendering); 43 detail targets per build report.
- Boot sequence, red/black theme, native lion viewer, mobile fallback —
  delivered and live on GitHub Pages; `website/index.html` and
  `docs/index.html` byte-identical (238,987 B, sha256 prefix `c10eec605586`).
  No `docs/CNAME` present — custom domain not yet pointed (DeWayn's step).

### 3.2 Real-time state sync / stale UI — MISSING in portal, DONE in engine
- `website/index.html:1228` `var KAT_GATEWAY=null;` — by design. The only
  fetches are conditional: mempool lookup (`:1654-1658`) and health check
  (`:1739-1745`), both credential-less, 8s timeout, private-host guarded.
  With gateway null, every number on the portal is dated regtest proof
  (height 121, 11 mempool txs, 130,321 sats, 1 rune, 0 inscriptions) and
  labeled as such. Honest, but not real-time.
- No polling, no WebSocket/EventSource, no stale-UI banner logic in portal.
  Stale handling exists only in the engine (`src/state.js:48-51`) which the
  portal does not run.
- Pending actions/mints cannot update immediately because there is no
  signing/broadcast path at all (§4) — nothing to sync yet.

**Pending wiring:** deploy read-only public gateway (runbook exists:
`PHASE3-GATEWAY-RUNBOOK.md`; needs hosting authorization) → set
KAT_GATEWAY via build → polling loop with backoff + visible
last-updated/STALE state per panel → engine (state/fusion/reporting) bundled
or ported into portal so UI and tests share one state machine. Regression
risk: portal is a generated single file (`tools/build-website.mjs`, 1,142
lines); wiring must go through the generator, never hand-edits, and
`website/check-site.mjs` (135 checks) + `tests/run.mjs` (73 tests) must stay
green. Mobile blank-screen history means any new async boot path needs the
2D/no-gateway fallback preserved.

### 3.3 Provenance: parent inscriptions + subsequent mints — PARTIAL (display model only)
- Display: detail pages render parents section (`website/index.html:2197-2208`,
  "No parent inscription recorded · UNKNOWN" when empty); copy states the
  model (`website/index.html:868` NEXUS parent-child provenance, `:948`
  "indexer tracks the parent inscription plus subsequent mints"). All current
  ENTRIES have `"parents":[]` — correct, since regtest proof held
  0 inscriptions.
- Adapter contract: `getInscriptionHistory` exists in method list
  (`src/adapter.js:7`) but implementation returns unavailable:
  `src/adapter.js:130` "inscription history/provenance endpoint not verified
  in bridge". `getOwnership` likewise UNAVAILABLE (`:133-135`) — existence
  is never presented as ownership.
- Missing: bridge/indexer endpoint for parent+mint history, schema for mint
  events, enforcement that a mint without recorded parent is flagged
  CONFLICTING rather than silently accepted.

**Pending wiring:** verify/design bridge history endpoint on regtest →
adapter mapping + validation → detail page populates parents/mints from it →
provenance completeness check in tests. Blocked on indexer work outside this
repo (kat-explorer bridge / ord), not on portal code.

---

## 4. Minting, runes & inscriptions

### 4.1 Dual protocol support (Runes + inscriptions) — PARTIAL (UI complete, execution NOT_AUTHORIZED)
- Forge sub-tabs Ordinals/Runes/Audio SVG/Multi-Mint
  (`website/index.html:962-963`); inscription modes Text/Files/Names/
  Delegate/Gallery (`:971` delegate, `:998-1001` repeat slider 1–1000);
  Runes Mint/Etch toggle (`:1019-1021`), mint repeat slider (`:1028-1029`).
- Every action validates + summarizes only: `website/index.html:1109`
  "signing is NOT_AUTHORIZED, nothing is broadcast, no orders are created";
  mint button `:1070` UNAVAILABLE note; FORGE capability UNAVAILABLE /
  authorization NOT_AUTHORIZED in engine (`src/guardians.js:36`).
- 65 KB cap enforced as UI warning (`:983,989`); files read locally for
  name/size only, nothing uploaded.
- Missing: signing workflow design + King authorization, fee estimation from
  live gateway, broadcast + confirmation tracking. This is a deliberate
  gate, not an oversight.

### 4.2 Deployer mint controls: fair mint vs pre-mine split — DONE (UI), PARTIAL (semantics)
- Etch form: premine amount (`website/index.html:1038`), mintable switch
  (`:1040`), amount (`:1042`), cap (`:1043`), live max-supply math
  (`:1045`), allocation radios (`:1047-1048`): "Fair mint — deployer controls
  the parent, remaining supply first-come, first-served" vs "Pre-mine /
  reserve — controlled allocation, tracked transparently on-chain".
  Matches blueprint wording.
- Semantics gaps: no validation that premine ≤ max supply beyond form math;
  no parent-inscription linkage field on the etch form (fair-mint parent
  control is copy, not a bound input); allocation choice is not persisted or
  summarized into a signable payload (nothing to sign yet).
- Reconciliation still owed (recorded, does not block portal): 60/40
  protocol-liquidity premine vs 210,000 KAT slow-drip premine; 65 KB cap vs
  mentioned 365 KB budget (65 KB: 37 occurrences; 365 KB: 6, in
  README/ASSET-CONTRACT/tests as "mentioned, cap unchanged").

### 4.3 Audio SVG template — PARTIAL (form + placeholder, no generator)
- Forge Audio SVG panel (`website/index.html:1075-1082`): session file form,
  audio file input (.mp3/.wav/.svg), embedded-metadata copy, 65 KB warning,
  signing NOT_AUTHORIZED. Indexer placeholder entry `audio-svg-session`
  (`:2060`) labeled TEMPLATE · NOT INSCRIBED.
- Missing: actual template artifact — no standardized SVG file with embedded
  metadata schema in repo, no code that embeds audio+metadata into a
  self-contained SVG, no size estimator against the 65 KB cap. "Audio SVG"
  appears 9× in website, 0× in src.

**Pending wiring:** DeWayn approves template fields (title/creator/session
metadata) → generator producing valid self-contained SVG → byte-size check vs
cap → Forge prepare-summary includes payload hash. Execution still gated by
signing authorization.

---

## 5. Repository audit & cleanup scan

- Files: 61 tracked-style files (32 markdown docs, 9 src modules, 4 tools,
  tests, website/docs/inscription/portal/prototype HTML, data JSON+schema).
  Generated copies verified byte-identical: website/docs index
  (238,987 B), prototype-v2.1 ×3 (43,899 B), inscription ×3 (4,529 B).
  `prototype-original.html` (15,894 B) preserved untouched.
- Naming scan results in §1.3. No file needs renaming for Katordi/KAT
  separation; modified-files list for a cleanup batch would be:
  `PORTAL-ARCHITECTURE-SPEC.md` (A.I.E. line), `portal/index.html`
  (A.I.E. header or retire), `README.md` (sizes, "ultimate protector" call).
- Security posture (from `SECURITY-AUDIT-2026-12-12.md`, verified then):
  no secrets, safe DOM, CSP, gateway null, no trackers. This audit did not
  re-run the security scan; counts above are naming/wiring only.
- Test surface: `tests/run.mjs` 642 lines / 73 tests, `website/check-site.mjs`
  239 lines / 135 checks (per last verified run; not re-run in this read-only
  audit to avoid touching state).

---

## 6. New directive: Dynamic Consensus Reflex, fallback mesh, quarantine

### 6.1 Dynamic Consensus Reflex — MISSING, and conflicts with recorded architecture
Directive: difficulty spike + finality freeze on attack/hash anomaly,
RandomX pairing, frontend battle state from guardian telemetry.

Current state:
- Difficulty: 4 occurrences total, all portal copy/checks describing
  DigiShield adjustment (`website/index.html` mempool panel +
  `website/check-site.mjs`). No difficulty-control code in this repo; chain
  consensus code lives outside it (KAT fork repo). DigiShield is the
  recorded retarget mechanism.
- Finality: 0 occurrences. Freeze: 10, all `Object.freeze` in
  `src/governance.js`/`src/reporting.js` — unrelated.
- RandomX: 1 occurrence (`PROTOCOL-ARCHITECTURE-STATEMENT-2026-12-12.md:16`),
  in the open-questions list. Recorded chain design is PoW + merged
  mining/AuxPoW from day one; RandomX CPU/GPU/phone mining is DeWayn's
  stated direction (2026-12-09) not independently verified in this repo,
  and its pairing with AuxPoW merged mining is unresolved — AuxPoW parents
  are SHA-256d chains (BTC/LTC/DOGE family); a RandomX chain cannot
  merged-mine from them in the standard AuxPoW construction. This is the
  single biggest unresolved consensus question in the stack.
- Battle state: 0 occurrences. Portal has DEFENSIVE copy
  (`website/index.html:691`) and SENTINEL strip (`:818`) but no
  telemetry-driven battle visual.

Conflicts:
1. **Guardians modifying consensus** directly contradicts the approved spec:
   `PORTAL-ARCHITECTURE-SPEC.md:5` and `README.md:5` "They do not modify
   consensus, transactions, wallets, or chain state. Visual alerts are not
   a security guarantee." `KATORDI-MASTER-ARCHITECTURE-PLAN.md` engineering
   notes: "Defensive/offensive capabilities = monitoring, alerting,
   rate-limit/portal hardening actions; not consensus modification."
   Consensus Reflex moves the trigger into consensus itself — a different
   trust model requiring explicit supersession of those lines by DeWayn.
2. **Difficulty spike as defense is inverted for PoW security:** raising
   difficulty during a hash anomaly makes honest blocks slower and rarer,
   which helps an attacker with majority hash (their share of found blocks
   rises as honest miners are priced out by the spike) and stalls
   confirmations for everyone. DigiShield already retargets per-block;
   an emergency spike fights it and creates oscillation/manipulation
   surface (an attacker who can trigger the spike can grief liveness at
   will, then mine the frozen chain cheaply after honest hash leaves).
3. **Finality freeze = liveness kill switch:** PoW has probabilistic
   finality; a freeze rule needs a defined trigger authority. If trigger is
   heuristic telemetry (mempool depth, hash anomaly), false positives halt
   the chain; if trigger is a signed King/Guardian command, that key becomes
   the highest-value target in the system and a centralization point that
   must be disclosed as such. Freeze exit conditions are as dangerous as
   entry: who unfreezes, after what evidence, with what replay/reorg rules
   for blocks mined during freeze?
4. **Regtest proof regression:** Phase 3 proof (height 121, genesis
   `52244eff…`, NETWORK_VERIFIED) is against current consensus. Any reflex
   rule changes genesis/consensus parameters → new chain identity → proof,
   fixtures, and gateway trusted-genesis config all invalidate. Must be a
   deliberate re-genesis decision, never a patch.
5. Frontend battle state is the only part compatible today: it is pure
   visualization of SENTINEL/fusion telemetry (§2.2 wiring) and should be
   built regardless — labeled as monitoring, not consensus action.

Security risks if pursued: trigger manipulation (griefing via manufactured
anomaly), freeze-key compromise, difficulty oscillation, honest-miner
exodus during spikes, split-brain between frozen/non-frozen nodes,
regulatory/exchange perception of a freeze switch. Outside audit gate
already standing for mainnet applies double here.

**Decisions needed from DeWayn:** (a) Does Consensus Reflex supersede the
"Guardians do not modify consensus" rule, or is it chain-level (node) logic
with Guardians only visualizing? (b) RandomX vs AuxPoW merged mining — which
governs? (c) Freeze authority + exit rule. (d) Is difficulty spike really
intended, given the inversion above, or is the goal checkpoint/finality
gadget instead?

### 6.2 Three-tier guardian fallback mesh — MISSING (tier 3 partially specified)
Directive: peer offloading, sub-agent routing, Katordi fusion catastrophic
only.

Current state: offload 0, sidecar 0, peer-routing/sub-agent routing 0 in
repo. What exists that it would build on:
- Tier 3 substrate: fusion engine + defensive mode (§2.2) — but current
  spec triggers fusion on "stress spike or direct attack"
  (`KATORDI-MASTER-ARCHITECTURE-PLAN.md:10`), not "catastrophic only".
  Adopting tiering means raising the fusion threshold and defining
  catastrophic vs stress — a spec change, not just wiring.
- Independence substrate: each guardian derives from its own adapter result
  and one down never fabricates another (`src/guardians.js:1-3`). Peer
  offloading would deliberately break that isolation: if SENTINEL's mempool
  source dies and NEXUS offloads it, whose severity/confidence/verification
  labels apply? Current verification ladder assumes single-source
  observations; offloaded data needs provenance labeling or it silently
  upgrades trust.
- Sub-agent routing: no agent runtime in this repo at all (static portal +
  Node engines). Routing implies a service layer (who hosts, who pays,
  auth between agents) that does not exist and is not in the portal's
  read-only/no-keys security model.

Risks: cascading failure through offload paths, trust-label laundering,
routing loops, unauthenticated peer claims (a compromised peer feeding
NOMINAL during attack), cost/DoS amplification. Mitigations would need:
signed observations, per-source verification caps, offload only downward in
trust, hard rate limits.

**Decisions needed:** what runs where (portal-only visualization of tiers,
or real services?); catastrophic definition; whether offloaded observations
may ever raise verification status (recommendation: never).

### 6.3 Sentinel mempool quarantine sidecar — MISSING
Directive: invalid tx shunted to queryable sidecar, bypassing validation.

Current state: quarantine 0, sidecar 0. SENTINEL today only reads mempool
depth (`src/guardians.js:11-16`) via read-only bridge GET
(`src/adapter.js:127`). Portal mempool panel is proof-data display +
conditional lookup fetch. No tx validation, no shunt, no store, no query API.

Design conflicts/risks:
1. **"Bypass validation" is the dangerous phrase.** A quarantine that stores
   invalid txs without validating them is a storage-DoS and malware/content
   hosting surface: unbounded invalid payloads, illegal-content risk if
   queryable publicly, and a relay path if anything ever re-broadcasts from
   quarantine. Queryable must mean authenticated, rate-limited, size-capped,
   content never rendered unsanitized (portal CSP/safe-DOM rules apply).
2. **Who decides invalid?** Node mempool policy vs consensus validity are
   different; quarantining policy-rejected-but-valid txs creates a shadow
   mempool and censorship questions. Classification source must be the
   node's own rejection reasons, recorded verbatim.
3. **Sentinel authority creep:** today SENTINEL is read-only monitoring.
   A sidecar that accepts/shunts txs is a write path adjacent to consensus
   ingress — same supersession question as §6.1, smaller scale.
4. Retention/privacy: quarantined txs may contain user data; retention
   period, deletion, and access logging need policy before build.

Safer shape if approved: node-side rejection log → read-only bridge endpoint
→ SENTINEL displays counts/reasons; no public raw-tx query; hard caps;
nothing re-enters mempool from quarantine automatically.

**Decisions needed:** invalid = consensus-invalid or policy-rejected?;
public queryable or King/operator only?; retention; does Sentinel merely
display node quarantine, or operate it?

---

## 7. Classification summary

| Blueprint item | State | Blocker |
|---|---|---|
| KAT base / Katordi fused naming | DONE | 2 stale A.I.E. spots (text) |
| Guardian autonomy duties | DONE engine / PARTIAL live | public gateway |
| Stress-trigger autonomic fusion | PARTIAL | anomaly→defensive wire, thresholds, hysteresis |
| Manual override | DONE | precedence vs autonomic TBD |
| Live telemetry | PARTIAL | gateway + polling; on-chain writes TBD |
| Unified portal sections | DONE | — |
| Real-time sync / stale UI | MISSING portal / DONE engine | gateway deployment |
| Provenance parent+mint | PARTIAL display | bridge history endpoint |
| Runes + inscriptions dual | PARTIAL | signing authorization |
| Fair mint / pre-mine controls | DONE UI / PARTIAL semantics | parent binding, payload |
| Audio SVG template | PARTIAL form | template artifact + generator |
| Repo legacy cleanup | PARTIAL | 3 text edits, portal shell call |
| Dynamic Consensus Reflex | MISSING + conflicts | DeWayn supersession decisions |
| Three-tier fallback mesh | MISSING | service layer + trust rules |
| Sentinel quarantine sidecar | MISSING | authority/policy decisions |

## 8. Recommended order (no-regret first)

1. Text cleanup batch (A.I.E. spots, README sizes) — zero regression risk.
2. Anomaly→defensive wire with hysteresis in engine + tests; portal battle/
   defensive visual from same state (visualization only). Calibrate
   thresholds with DeWayn first.
3. Public read-only gateway deployment (hosting authorization) → portal
   polling + STALE banners → telemetry becomes real.
4. Bridge provenance endpoint on regtest → adapter + detail pages.
5. Audio SVG template artifact + generator (prepare-only).
6. Signing workflow design (separate authorization) → mint/etch execution.
7. Only after DeWayn decisions in §6: fallback mesh design doc; quarantine
   as node-side rejection log display; Consensus Reflex as chain-repo design
   + outside audit — never as a portal patch, and with full awareness it
   re-genesises the chain and invalidates the current regtest proof identity.

## 9. Honest limits of this audit

- Read-only: tests/site checks not re-run; last verified counts (73/73,
  135/135) cited from prior runs. Live site and GitHub remote not fetched;
  local tree audited as found.
- Chain consensus code (KAT fork, DigiShield, AuxPoW, any RandomX work) is
  outside this repo; §6.1 conflict analysis is against recorded design
  documents and memory, not chain source.
- Counts include generated duplicates; per-file evidence given for every
  load-bearing claim. Nothing here authorizes mainnet, signing, or
  consensus changes — outside audit still gates mainnet.

---

## 10. Status update — locked sequence executed 2026-12-13

DeWayn locked the §6 decisions the same day (DECISIONS-2026-12-13.md):
Reflex = non-consensus battle-state visualizer only; RandomX
standalone/native, no AuxPoW bridge; read-only gateway first, signing
separate. Executed in order, not pushed:

1. Text cleanup — DONE: 2 A.I.E. spots fixed, README sizes corrected,
   naming sweep clean (audit's own historical mentions remain).
2. Anomaly→battle wire — DONE: `src/reflex.js` hysteresis/cooldown/
   confirm-samples, manual override precedence, stale demotion, portal
   red-alert battle banner + guardian telemetry chips; thresholds
   configurable, labeled uncalibrated. Consensus untouched.
3. Gateway/polling — DONE (client): `src/gateway.js` + portal polling,
   STALE demotion, honest UNKNOWN at KAT_GATEWAY=null. Deployment/hosting
   still unauthorized — telemetry stays proof-labeled until then.
4. Provenance — DONE (client+spec): adapter `getInscriptionHistory`
   shape-validated against PROVENANCE-ENDPOINT-SPEC-2026-12-13.md,
   fixture-tested; bridge endpoint itself not yet built/deployed.
5. Audio SVG — DONE: `src/audio-svg.js` real self-contained generator
   behind the Forge form (embedded metadata, Web Audio playback, 65 KB
   cap check, preview/download, signing NOT_AUTHORIZED).
6. Signing — DESIGN ONLY: SIGNING-DESIGN-2026-12-13.md; no write code.

Still open: gateway deployment authorization, bridge provenance
endpoint, threshold calibration, eligibility nulls, Princess, final
lion models, phone playthrough, outside audit gating mainnet.
Fallback mesh and quarantine sidecar remain MISSING by decision —
not in the locked sequence.

## 11. Status update — gated items closed locally 2026-12-13

- Bridge provenance endpoint: BUILT locally (`src/provenance-bridge.js`,
  `tools/bridge/provenance-server.mjs`), read-only, rate/size limited,
  honest unavailable/incomplete, fixture + adapter-integration tested.
  Not deployed; hosting authorization still open.
- Threshold calibration: DONE via regtest simulation harness
  (`tools/calibrate-thresholds.mjs`,
  `THRESHOLD-CALIBRATION-2026-12-13.md`); defaults adopted and labeled
  regtest-calibrated (warn 250 / critical 1500 / fee 10-50 sat/B /
  poll 15s / STALE 45s). Simulation only — no live chain touched,
  not mainnet-calibrated.
- Still open: gateway deployment authorization, eligibility nulls,
  Princess, final lion models, phone playthrough, outside audit
  gating mainnet.
