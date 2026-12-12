# Guardian Reporting Interface Specification

Phase 2 Royal Governance — DeWayn / RTBNXH, 2026-12-12. Addition, not replacement. Off-chain governance; not consensus, not legal corporate governance.

GuardianReport: guardian, event, severity (NOMINAL/NOTICE/WARNING/CRITICAL/UNKNOWN), timestamp, source, verificationStatus (VERIFIED/UNVERIFIED/UNAVAILABLE/STALE/CONFLICTING/SIMULATED), observation, recommendedAction, authorizationRequired, resolutionStatus. Observations separated from recommendations. Privileged recommendations (sign/broadcast/transfer/allocate/mainnet/deploy/override) auto-flag authorizationRequired. Engine never executes. Aggregation: Guardians → SOVEREIGN → King view with alerts, pending decisions, fusion readiness.

## Exists
GuardianState engine with source/verification fields.

## Must be added
src/reporting.js makeReport/reportFromState/aggregateForKing.

## Must be changed
Nothing.

## Requires approval
Any action execution from a report.

## Must remain untouched
Existing guardian responsibilities, fusion requirements, token distributions, prototype-original.html, KAT chain name.
