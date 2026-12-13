# Nexus, the Sorceress — State-Proof Layer Spec (2026-12-13)

Status: **spec + portal magic-mirror view**. Directed by DeWayn
2026-12-13: "configure Nexus as the Sorceress — the central beacon of
truth and sole provider of immutable state proofs."

This spec renames the Nexus ministry **Archivist → Sorceress** and
defines her layer. It sits under the locked constraints of
`KINGDOM-ARCHITECTURE-SPEC-2026-12-13.md` §0 and
`DECISIONS-2026-12-13.md`, which are not reopened here:

1. **Non-consensus.** Nexus never executes transactions, alters chain
   consensus, controls finality, or writes chain state. She reads,
   proves, and broadcasts.
2. **Read-only first.** No signing, no writes. Signing boundaries stay
   in `SIGNING-DESIGN-2026-12-13.md`, disabled until DeWayn authorizes.
3. **Honest states.** Without a deployed, identity-verified gateway,
   state and proofs are `UNKNOWN` — never fabricated. A proof that
   cannot be verified is labeled unverified, not rounded up.
4. **Governance preserved.** King (DeWayn, Pioneer & Creator) is
   supreme authority; Princess reserved/unassigned/inactive; SOVEREIGN
   coordinates and reports to the King; KAT is never renamed Katordi.
   Eligibility nulls in `data/guardians.json` untouched.
5. **No mainnet.** Outside audit still gates mainnet; RandomX
   standalone/native; no AuxPoW bridge. Gateway hosting still needs
   DeWayn's authorization and target host.

## 1. Title and ministry map update

| Ministry | Guardian | Part | Watch domain |
|---|---|---|---|
| Armorer | FORGE | right arm | Creation readiness |
| Warden | SENTINEL | left arm | Mempool defense watch |
| Herald | PULSE | torso | Propagation heartbeat |
| **Sorceress** | **NEXUS** | hips & legs | **Explorer + indexer truth: state proofs, provenance, registry** |
| Monarch | SOVEREIGN | head | Coordination, command view |

"Sorceress" replaces "Archivist" everywhere the ministry map appears
(kingdom spec, portal Kingdom cards, tests, site checks, README).
Nexus's guardian role in `data/guardians.json` (Connector, hips &
legs, Link Beam) is unchanged — the ministry title is a kingdom-layer
role, not a metadata change. Zero overlap into treasury governance,
same as every ministry.

## 2. Functional scope

Nexus **strictly governs the block explorer and indexer
infrastructure** as the read/proof layer:

- **Explorer truth.** Block, transaction, address, and inscription/
  rune detail surfaces (KATORDINALS, KAT Runes, detail pages with
  parents + Preview/Content) present Nexus-served state. Every field
  carries its verification status; unavailable fields read `UNKNOWN`
  / `NOT INSCRIBED`, never invented values.
- **Indexer truth.** Inscription/rune registry, parent+mint provenance
  history (`PROVENANCE-ENDPOINT-SPEC-2026-12-13.md`, bridge handler
  `src/provenance-bridge.js`, local only, not deployed), and
  telemetry records.
- **State-proof broadcast.** Nexus is the **sole provider of
  immutable state proofs** to clients, peers, and defensive systems:
  other ministries and portal views consume Nexus proofs rather than
  each inventing their own chain reads. SENTINEL's anomaly input,
  PULSE's tip freshness, and SOVEREIGN's roll-up all cite the same
  Nexus-served snapshot, so views cannot disagree (the portal already
  enforces this pattern: Kingdom telemetry mirrors the battle-banner
  state object).
- **No execution.** Nexus processes and broadcasts proofs *about*
  state. She does not execute transactions, relay writes, sign, or
  alter consensus/finality. A proof request can never become a write
  path.

## 3. State proofs: format and verification honesty

A Nexus state proof is a read-only, self-describing record. Design
shape (implementation rides the existing adapter/bridge contracts in
`src/adapter.js`, `src/gateway.js`, `src/provenance-bridge.js`):

```
{
  chain:        chain identifier the proof claims (e.g. "markets"),
  height:       block height the state is anchored at, or null,
  blockHash:    hash at that height, or null,
  subject:      what is proven (inscription id / rune id / mempool /
                tip / provenance history),
  payload:      the state itself (parents, events, depth, …),
  source:       gateway/bridge origin that served it,
  servedAt:     timestamp of service,
  verification: ladder status (below)
}
```

Verification ladder (existing, `src/adapter.js` / `src/state.js`):
`UNAVAILABLE → SOURCE_IDENTIFIED → RESPONSE_VALIDATED →
NETWORK_VERIFIED → CORROBORATED`, plus `STALE` and `CONFLICTING`.

Honesty rules, non-negotiable:

- **Source presence is never VERIFIED.** A responding gateway is
  `LIVE-UNVERIFIED` until network identity is proven by genesis hash
  / chain ID against an operator-configured trusted value
  (`NETWORK_VERIFIED`), and `CORROBORATED` only when two independent
  identity-verified sources agree.
- **No gateway = UNKNOWN.** With `KAT_GATEWAY=null` (current default)
  Nexus serves no live proof and the portal says so. Regtest proof
  numbers (height 121, mempool 11, RTBNXH•GENESIS 1:0) stay labeled
  regtest proof, never presented as live state.
- **STALE demotes.** A proof older than the stale window (45 s,
  regtest-calibrated) is withdrawn/demoted, never shown as live.
- **Conflicts surface.** Genesis/chain-ID mismatch or disagreeing
  sources = `CONFLICTING`, rejected and reported — severity is never
  demoted on its way to the King.
- **Immutability claim is bounded.** A proof is immutable in the
  sense that it is anchored to a height + block hash and cannot be
  silently rewritten without changing its anchor; it is *not* a
  claim that the underlying chain is mainnet, final, or audited.
  Reorgs, if ever observed, produce a new proof at the new anchor and
  a CONFLICTING report for the old one — never a quiet edit.

## 4. State integrity and isolation

- **Query/validator decoupling.** Live query demand (explorer,
  indexer, proof broadcast) is isolated from core validator/node
  tasks: Nexus reads through the read-only gateway/bridge boundary,
  never through a path that can stall block production or validation.
  The bridge binds localhost by default, is GET-only, rate-limited
  per IP, and size-capped (parents/events/response) with truncation
  flags — a query flood degrades Nexus answers to honest
  `UNKNOWN`/429, it does not reach the node.
- **Zero-bloat delivery.** Proofs carry the minimum state that proves
  the claim: anchored identifiers and payload, no bulk chain dumps,
  no external references. Portal-side, the single-file budget
  (260 KB cap) and the 65 KB inscription budget are the same
  discipline at the presentation layer.
- **High-speed path.** Read-only polling (15 s, exponential backoff,
  STALE at 45 s — regtest-calibrated) with credentials omitted,
  no-referrer, HTTPS + host/chain allowlists in production, private
  hosts rejected. Invalid gateway config never fetches.
- **Failure isolation.** Nexus down ≠ chain down, and Nexus down
  never fabricates another ministry's state: each ministry derives
  independently, and a missing Nexus proof reads `UNKNOWN` in every
  consuming view.

## 5. Visual telemetry: the magic mirror

The portal interface for Nexus is a reactive **magic mirror** in the
Kingdom tab (`#kingdom`), generated by `tools/build-website.mjs`:

- **Canvas, not WebGL.** A 2D canvas mirror (shader-*like* radial
  gradient + hue shift + particle field). No WebGL means no blank
  screen on mobile webviews — the failure mode DeWayn already hit
  once. If a 2D context is unavailable, the status line still renders
  honest text; the mirror never white-pages the portal.
- **Driven by the one telemetry state object.** Hue, particle density,
  and particle speed map from `window.__katBattle` (the same object
  the battle banner and Kingdom mesh read): block propagation /
  mempool depth, SENTINEL anomaly level, defense (battle) state,
  gateway status. Views cannot disagree because there is one source.
  - `UNKNOWN` (no gateway): dim teal-grey, sparse slow particles —
    the mirror visibly shows it does not know.
  - `NOMINAL`: Nexus green (`#80FF80` emissive), calm density.
  - `WARNING`: amber, denser/faster.
  - `CRITICAL` / battle state: red alert hue, densest capped field.
- **Honest labels under the mirror.** Proof status line reads
  `State proofs: UNKNOWN — no live gateway; proofs are never
  fabricated` until a gateway is deployed and identity-verified;
  block/query/defense values show `UNKNOWN` when unmeasured. The
  mirror is a visualization of telemetry, never a source of truth —
  Nexus proofs are the truth; the mirror only reflects them.
- **Mobile-safe and performance-capped.** Particle count capped
  (≤ 90), fixed internal resolution scaled by CSS, animation pauses
  when the Kingdom panel is hidden or the document is hidden,
  `prefers-reduced-motion` renders a single static frame. Ledger
  performance is untouched by construction: the mirror consumes the
  already-polled state object and issues no fetches of its own.

## 6. Open decisions (DeWayn's, untouched by this spec)

- Gateway hosting authorization + target host (blocks live proofs).
- Trusted genesis hash / chain ID values for `NETWORK_VERIFIED`
  (operator config slots exist; empty = never verified).
- Whether proof broadcast to *peers/defensive systems* beyond the
  portal is wanted, and over what transport — design only until then.
- Eligibility nulls, Princess appointment/reward: unchanged.
  Childhood concept landed 2026-12-13 as Co-Op Formation +
  Three-Tier Vault (kingdom spec §6): Guardians perimeter/anomaly +
  Scribes/Indexers proof parity, both green simultaneously =
  Co-Op Sync (mirror gold/cyan, treasury blueprint illuminated for
  review); anomaly/out-of-sync = treasury view stasis-locked; sync
  never claims green on UNKNOWN. Tier 2 of the vault is this
  Sorceress layer: one-way glass, read-only bridge.
- Signing/write boundary: separate design, still unauthorized.

## 7. Verification

- Tests assert this spec's constraints (Sorceress title, sole proof
  provider, no execution/consensus, UNKNOWN honesty, no addresses)
  and DOM-stub the mirror JS (state mapping, particle cap, reduced
  motion, safe DOM — no `innerHTML`).
- Site checks assert the Kingdom panel carries SORCERESS (not
  ARCHIVIST), the mirror canvas + status line, and honest UNKNOWN
  proof labeling.
- DeWayn's phone playthrough remains the visual proof for mirror fit
  and feel.
