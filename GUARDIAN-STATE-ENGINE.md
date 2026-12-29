# Guardian State Engine

Canonical implementation: `src/guardian-engine.js`
(`guardian-engine/2.0.0-phase-b`). `src/state.js`, `src/fusion.js`, and
`src/guardians.js` are re-export shims only. The portal embeds the same
engine through `tools/build-website.mjs`, stamped with its version and
SHA-256; generated website/docs copies must remain byte-identical.

GuardianState includes guardian identity, subsystem, operational and
health status (`HEALTHY`/`DEGRADED`/`DOWN`/`UNKNOWN`/`STALE`),
observation, source, `observedAt`, `lastSuccessfulUpdate`, latency,
computed confidence, anomaly severity, verification status, network ID,
probe ID, missing fields, simulated flag, verified flag, capability,
authorization, data version, and errors.

Rules:

- Missing required fields, missing source, or missing timestamps on a
  health claim => `UNKNOWN`, never `HEALTHY` and never fresh.
- Mock/simulated input caps at `UNKNOWN`, confidence 0, capability
  `UNAVAILABLE`, and can never earn fusion.
- Confidence is verification weight x signal completeness; there is no
  invented default confidence.
- Data older than five 150-second block-times is `STALE`; a frozen tip
  older than that threshold is also `STALE`.
- `verified` requires `HEALTHY`, no missing fields, a distinct probe ID,
  non-simulated data, and `NETWORK_VERIFIED` or `CORROBORATED` status.
- Fusion is earned only when all five Guardians are independently
  verified, nominal, non-simulated, complete, on distinct probes, and
  ownership policy is eligible. Slider/defensive/threat motion is a
  visual preview labeled `NOT EARNED` unless that gate has passed.
- `UNKNOWN` wins the headline, including over defensive preview.
