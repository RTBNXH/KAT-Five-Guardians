# Guardian Asset Contract

Canonical metadata (DeWayn, 2026-12-12):

- `data/guardians.json` — exactly five guardians (forge, sentinel, pulse,
  nexus, sovereign), combined form Katordi, `schema_version` 1.1.0
  (1.1.0 adds the full Katordi block; guardian entries unchanged).
- `data/guardians.schema.json` — strict JSON Schema. Unknown keys are
  rejected everywhere except `attributes.extensions`, the only free block.
  Any new field must be added to the schema first; bump `schema_version`.
- Validate: `node tools/validate-guardians.mjs`
- Consume: `src/guardian-metadata.js` (`validateGuardianMetadata`,
  `indexGuardians`, `loadGuardianMetadata`) — adds semantic cross-checks
  (id↔part, fusion order/windows, palette hex↔rgb, model status coupling,
  Katordi timeline/sockets/abilities/emblem).
- Render projection: `src/katordi-loader.js` (`loadMeta`, DeWayn
  2026-12-12, hardened) — embedded in the prototype page;
  invalid metadata returns errors and rendering stops. It projects
  G/W/F for the renderer. Full validity remains schema + semantic layer;
  the loader alone is not stricter overall (it does not check rig,
  ability, inscription, or model fields). Unknown keys are rejected
  everywhere except inside `extensions` (any level), which stays open.
  Part binding is the named `PART_BINDING` table at the top of the
  loader, versioned with schema 1.1.0 (forge=right_arm,
  sentinel=left_arm, pulse=torso, nexus=hips_legs, sovereign=head):
  rearranging the fusion layout requires changing that table and
  `data/guardians.schema.json` together, with a `schema_version` bump.
  The loader also cross-checks `fusion.socket`/`docks_to` against
  `combined_form.sockets` and requires `fusion.order` unique 1..5
  matching docking-window start order.
- Runtime placeholder contract: `src/asset-contract.js` (attachment points
  forge=right-arm, sentinel=left-arm, pulse=torso, nexus=hips-legs,
  sovereign=head; metadata `part` uses underscores: `right_arm`, etc.).

## Model injection (placeholder → DeWayn's lions)

Each guardian's `attributes.model` starts as
`status: "pending"` with `format`, `uri`, and `sha256` all `null`, plus
`part_budget` (60) and `triangle_budget` (1800). When a final model is
injected: set `format` (`glb` or `procedural`), `uri`, and the model's
`sha256` (lowercase hex), then flip `status` to `"injected"`. The schema
still validates; `validateGuardianMetadata` additionally requires all
three fields to be non-null once injected, and null while pending.
`attributes.inscription.inscription_id` stays `null` until inscribed.

## Katordi block (schema 1.1.0)

`combined_form`: formed_from the five guardians; 12s assembly timeline,
7 contiguous phases (summon→activation); 4 sockets (HIP nexus→pulse,
SHL_R pulse→forge, SHL_L pulse→sentinel, NECK pulse→sovereign); latch
tolerances (4 pins, 12° twist); 5 abilities, one per source guardian
(Hammer Slam, Aegis Guard, Pulse Shockwave, Link Beam, Command Aura);
5 states; KAT hexagon emblem, gold, SVG overlay, `anchor_xy: null`
(unplaced); model placeholder pending (part_budget 120,
triangle_budget 9000); sprites `katordi.png`, 288×288 cells.
`eligibility.distinct_owners_required`, `min_confirmations`, and
`grace_period_s` are `null` = owner decisions pending. Do not fill
these values in tooling; `validateGuardianMetadata` warns while null.

Budget note: a 365 KB budget figure was mentioned alongside this
update vs the recorded 65 KB inscription cap. Unreconciled — the
65 KB cap stands until DeWayn decides otherwise.

Prototype v2 (`prototype-v2.html`, 26,179 B raw / 9,953 B gzip,
sha256 `4db3102c…aab8`) embeds the 1.1.0 metadata as minified JSON
(deep-equal to `data/guardians.json`; float formatting like `1.0`
preserved) and the loader; names/roles/parts/colors/proportions/
ring/windows/fused poses and the 12s duration come from that
metadata. Invalid metadata displays "Metadata invalid: <first
error>" and throws before rendering. The embedded loader is the
pre-hardening original: it accepts unknown keys, wrong id↔part
bindings, missing Katordi sockets, and bad emblem anchors that
`src/katordi-loader.js` (hardened) rejects; G/W/F projection is
identical. Zero external dependencies. 26,179 B is inside both
the 65 KB cap and the 365 KB mention.

Prototype v2.1 (`prototype-v2.1.html`, 43,243 B raw / 15,145 B gzip,
+17,064 B vs v2) supersedes v2's embedded loader: behavior changed,
data did not. Embedded metadata JSON bytes are identical to v2
(canonical hash — sorted keys, `separators=(',',':')` —
`535e8a535a3419517e08af5d518100c8b73e3ccef2bf0312944189ed9ef0298f`,
same as `data/guardians.json`). The embedded loader is generated
verbatim from `src/katordi-loader.js` by `tools/build-prototype.mjs`
between GENERATED LOADER markers — single source of truth, never
hand-edit the embedded copy; regeneration is deterministic and
idempotent (rebuilding from v2 or from v2.1 yields identical bytes).
The +8,555 B delta is the full hardened source (comments and Node
CLI included) replacing the pre-hardening embedded original, not
only the new checks. Still inside both the 65 KB cap and the
365 KB figure; cap unchanged pending owner decision. The generated
2D fallback (blank-lion mobile fix) wraps init/frame: WebGL
unavailable, context lost, or an init/frame exception switches to a
2D canvas overlay drawing the five lions dimensionally from the
metadata palette, names/parts, and ring-to-fused pose positions;
fusion slider and Fuse/Reverse still animate, tap selects a lion,
and the status line reads "2D fallback — WebGL unavailable in this
browser" rather than blank. UI renders before init; a generated
boot guard surfaces early script errors in the status line.
Rebuild: `node tools/build-prototype.mjs` then
`node tools/build-website.mjs` (native inline lion viewer generated
from metadata into `website/index.html`; `../8ie8ie-portal-lite.html`
byte-identical).

## Notes

- Fused pose values (`pose.fused`) come from the prototype and are
  first-pass numbers, not yet render-verified.
- Sprite `cell_px` is 208×208, the measured sheet size.
- Fusion windows/order match the prototype: nexus 0.27–0.40 (1),
  pulse 0.38–0.52 (2), forge 0.50–0.62 (3), sentinel 0.57–0.71 (4),
  sovereign 0.71–0.83 (5).
