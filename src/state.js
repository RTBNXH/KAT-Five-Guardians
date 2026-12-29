// Re-export shim: canonical implementation is src/guardian-engine.js
// (KAT-2026-024, no duplicate engine copies).
export{HEALTH,VERIFICATION_LEVELS,SEVERITIES,GUARDIANS,normalizeState,
 GuardianStateEngine,GUARDIAN_ENGINE_VERSION,STALE_AFTER_MS}from'./guardian-engine.js';
