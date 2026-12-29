// Re-export shim: canonical implementation is src/guardian-engine.js
// (KAT-2026-024, no duplicate engine copies).
export{sentinelAnomaly,refreshGuardians,evaluateGuardianSignals,
 GuardianStateEngine}from'./guardian-engine.js';
