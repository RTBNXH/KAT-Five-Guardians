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
  2026-12-12, minimally hardened) — embedded in the prototype page;
  invalid metadata returns errors and rendering stops. It projects
  G/W/F for the renderer. Full validity remains schema + semantic layer;
  the loader alone is not stricter overall (it does not check rig,
  ability, inscription, or model fields).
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

## Notes

- Fused pose values (`pose.fused`) come from the prototype and are
  first-pass numbers, not yet render-verified.
- Sprite `cell_px` is 208×208, the measured sheet size.
- Fusion windows/order match the prototype: nexus 0.27–0.40 (1),
  pulse 0.38–0.52 (2), forge 0.50–0.62 (3), sentinel 0.57–0.71 (4),
  sovereign 0.71–0.83 (5).
