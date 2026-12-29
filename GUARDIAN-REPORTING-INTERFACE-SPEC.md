# Guardian Reporting Interface Specification

Phase 2 Royal Governance — DeWayn / RTBNXH, 2026-12-12. Addition, not replacement. Off-chain governance; not consensus, not legal corporate governance.

GuardianReport: guardian, event, severity (NOMINAL/NOTICE/WARNING/CRITICAL/UNKNOWN), timestamp, source, verificationStatus (VERIFIED/UNVERIFIED/UNAVAILABLE/STALE/CONFLICTING/SIMULATED), observation, recommendedAction, authorizationRequired, resolutionStatus. Observations separated from recommendations. Privileged recommendations (sign/broadcast/transfer/allocate/mainnet/deploy/override) auto-flag authorizationRequired. Engine never executes. Aggregation: Guardians → SOVEREIGN → King view with alerts, pending decisions, fusion readiness. Phase B fusion readiness is `VERIFIED_READY_OWNERSHIP_UNVERIFIED` only when all five states are independently verified on distinct probes and non-simulated; otherwise `NOT_READY`.

## Exists
Canonical Guardian engine (`src/guardian-engine.js`) with independent probes, source/verification fields, missing-field honesty, and preview-vs-earned fusion labeling. The portal embeds the same generated engine with a version/SHA-256 stamp.

## Must be added
Nothing for Phase B reporting; `src/reporting.js` provides makeReport/reportFromState/aggregateForKing.

## Must be changed
Nothing.

## Requires approval
Any action execution from a report.

## Must remain untouched
Existing guardian responsibilities, fusion requirements, token distributions, prototype-original.html, KAT chain name.
