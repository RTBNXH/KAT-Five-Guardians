# Guardian State Engine
src/state.js. GuardianState: guardianId, guardianName, subsystem, operationalStatus, healthStatus (HEALTHY/DEGRADED/DOWN/UNKNOWN/STALE), observation, source, observedAt, lastSuccessfulUpdate, latency, confidence, severity, networkId, dataVersion, errors. No source => UNKNOWN. Stale healthy data => STALE. Engine publishes per-guardian updates; guardians independent.
