# Guardian Asset Contract

Canonical metadata (DeWayn, 2026-12-12):

- `data/guardians.json` — exactly five guardians (forge, sentinel, pulse,
  nexus, sovereign), combined form Katordi, `schema_version` 1.0.0.
- `data/guardians.schema.json` — strict JSON Schema. Unknown keys are
  rejected everywhere except `attributes.extensions`, the only free block.
  Any new field must be added to the schema first; bump `schema_version`.
- Validate: `node tools/validate-guardians.mjs`
- Consume: `src/guardian-metadata.js` (`validateGuardianMetadata`,
  `indexGuardians`, `loadGuardianMetadata`) — adds semantic cross-checks
  (id↔part, fusion order/windows, palette hex↔rgb, model status coupling).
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

## Notes

- Fused pose values (`pose.fused`) come from the prototype and are
  first-pass numbers, not yet render-verified.
- Sprite `cell_px` is 208×208, the measured sheet size.
- Fusion windows/order match the prototype: nexus 0.27–0.40 (1),
  pulse 0.38–0.52 (2), forge 0.50–0.62 (3), sentinel 0.57–0.71 (4),
  sovereign 0.71–0.83 (5).
