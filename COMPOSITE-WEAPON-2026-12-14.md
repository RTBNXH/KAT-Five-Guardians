# Composite Weapon — Jaguar Blaze Blade (2026-12-14)

Original RTBNXH design. No trademarked design copied: jaguar emblem
guard (rosette spots, amber eyes) + blazing blade (flame-edged,
ember fuller) + original seer-eye pommel.

## Metadata / executive access token
- Source: `src/composite-weapon.js`; data mirror:
  `data/composite-weapon.json` (test asserts deep-equal).
- Schema `kat-composite-weapon/1`, id `kat-jaguar-blaze-blade`,
  bound to `katordi.right_hand`.
- Scopes: `guardian-state:read`, `alert:visualize`,
  `counter-sweep:animate`. Denied: consensus modify, treasury spend,
  signing authorize, mainnet mint. Validator rejects scope overreach.
- `guardian_state_keys` map forge/sentinel/pulse/nexus/sovereign to
  their ministry state logic (armorer/warden/herald/sorceress/monarch).

## Genesis-block mint — simulation only
`simulateGenesisMint()` returns a deterministic model record:
block 0, quantity 1, `minted:false`, `broadcast:false`,
`NOT_MINTED_SIMULATION`, regtest-simulation. No real mint,
inscription, or mainnet claim. Mainnet NO-GO pending premine lock,
D13, and external audit.

## Scene + node event listener simulation
Portal lion viewer (Home + Guardians, shared state): at fusion
p>0.8 the procedural pseudo-3D faceted blade mesh renders in
Katordi's right hand (Forge side) with flame trail, jaguar guard,
seer-eye pommel. Final 3D model by DeWayn remains pending — this is
canvas polygons, not WebGL and not the final model.

"Simulate node alert" button (both viewers): assembles Katordi,
streams 6 glowing malicious-traffic sprites toward the assembly,
counter-sweep arc shatters them into shards on impact.
`window.__katWeapon` exposes id/binding/scopes/simulateAlert/state.
`createNodeEventListener()` in src is the deterministic, capped,
fail-closed model (malformed/oversize events rejected).

Visual only throughout — consensus, treasury, and signing untouched.

## Verification
- Tests 132/132 (new composite-weapon test), site check 150 ok,
  UI navigation regression incl. weapon alert checks.
- Portal 332,433 B; cap raised honestly 330→345 KB in
  build/check/tests. website/docs/lite byte-identical, build
  idempotent.
- Caveat: DOM-stub/static proof; DeWayn's phone tap-through is the
  visual proof. Not pushed by this agent.
