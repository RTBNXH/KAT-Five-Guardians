// Re-export shim: canonical implementation is src/guardian-engine.js
// (KAT-2026-024, no duplicate engine copies).
export{FUSION_STATES,ownershipPolicies,FusionEngine,fusionBlockers}from'./guardian-engine.js';
