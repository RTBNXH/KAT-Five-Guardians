# Armory Modules per Guardian Rig (2026-12-14)

Original RTBNXH module mapping, visual only — no consensus,
treasury, signing, or mainnet authority. Not pushed by this agent.

## Mapping (src/composite-weapon.js `ARMORY_MODULES`)
| Guardian rig | Role | Module | Mount | Cap |
|---|---|---|---|---|
| NEXUS (hips/legs) | Vision | Resonance Sensors | sensor array | 3 rings |
| SENTINEL (left arm) | Interceptor | Plasma Blasters | forearm barrels | 8 bolts |
| FORGE (right arm) | Heavy Ordnance | Micro-Missile Pods | shoulder pods | 6 streaks |
| SOVEREIGN (head) | Command | Kinetic Shield Projector | crown projector | 1 dome |
| PULSE (torso) | Herald Beacon | Resonance Beacon Relay | torso core | 1 flare |

Metadata mirror `data/composite-weapon.json` carries
`armory_modules`; the validator rejects wrong role/rig, authority
other than `none`, caps outside 1..12, and a shield that is not
passive-normal / active-alert.

## Scene + alert sequence
- `drawModules()` in the generated lion viewer (Home/Guardians/
  Armory shared state): sensor rings on Nexus, blaster barrels on
  Sentinel, missile pods on Forge, beacon core on Pulse, crown
  projector + segmented kinetic-shield dome from Sovereign.
- **Normal state: shield passive** (faint dome, `shieldMode:
  "passive"`). On a validated alert: beacon flare → shield raise
  (bright dome, bolts/missile streaks) → composite Jaguar Blaze
  Blade summoned into Katordi's right hand → counter-sweep
  shatters malicious-traffic sprites → shield decays back to
  passive. Phases: `beacon-flare, shield-raise, summon,
  counter-sweep, shield-passive`.
- Armory cards inspect each module alongside the lions;
  `window.__katArmory.modules` + `shieldNormal:"passive"` and
  `__katWeapon.state().shieldMode/shieldActivations` expose state.

## Listener safety (unchanged blueprint)
Read-only simulation: exact-key schema
`{type:'malicious-traffic', count:1..12, source?:'simulation'}`,
512-byte cap, 6 alerts/10 s rate limit, extra-key/HTML/oversize
rejected fail-closed, text-only log (`textContent`, zero
`innerHTML`), no RPC/sockets/secrets, CSP `connect-src 'self'`.
Live feed only via a future outbound authenticated relay.

## Mobile caps
12 sprites, 72 shards, 6 missiles, 8 bolts, 3 sensor rings,
8 log entries, DPR ≤ 1.5, hidden panels/document draw nothing.

## Verification
- Tests 132/132 (module mapping, shield passive→active→passive,
  always-active shield rejected), site check 152 ok, UI
  navigation regression 205 interaction checks.
- Portal 345,970 B; single-file cap raised honestly 345→350 KB
  in build/check/tests for the module scene. Website/docs/lite
  byte-identical (md5 `3169c941…`), build idempotent.
- Caveat: DOM-stub/static proof — DeWayn's phone tap-through is
  the visual proof. Genesis mint NOT MINTED simulation;
  mainnet/live/real funds remain NO-GO.
