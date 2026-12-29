// Phase 3 operational proof: real local regtest stack, read-only.
// Usage: TRUSTED_GENESIS=<hash from node CLI getblockhash 0> node tools/phase3-proof.mjs
import{ExplorerBridgeAdapter}from'../src/adapter.js';
import{GuardianStateEngine,refreshGuardians}from'../src/guardians.js';
import{reportFromState,aggregateForKing}from'../src/reporting.js';
import{FusionEngine,ownershipPolicies}from'../src/fusion.js';
const genesis=process.env.TRUSTED_GENESIS;
const adapter=new ExplorerBridgeAdapter({baseUrl:'http://127.0.0.1:18791',chain:'markets',
  trustedGenesisHash:genesis||null,environmentLabel:'regtest',allowedChains:['markets']});
const identity=await adapter.verifyIdentity();
console.log('IDENTITY',JSON.stringify(identity));
const status=await adapter.getNodeStatus();
console.log('STATUS ok',status.ok,'verification',status.verificationStatus,'env',status.environment,
  'height',status.data&&status.data.height,'best',status.data&&status.data.bestBlockHash.slice(0,16),
  'mempool',status.data&&status.data.mempool,'ord',status.data&&status.data.ord);
const mp=await adapter.getMempoolInfo();
console.log('MEMPOOL ok',mp.ok,'total',mp.data&&mp.data.total,'totalFeeSat',mp.data&&mp.data.totalFeeSat);
for(const p of['/api/inscriptions?chain=markets','/api/runes?chain=markets','/api/blocks?chain=markets']){
  const r=await adapter.get(p);
  console.log(p,'ok',r.ok,'verification',r.verificationStatus,
    'total',r.data&&(r.data.total??(r.data.runes&&r.data.runes.length)??(r.data.blocks&&r.data.blocks.length)));
  if(p.includes('runes')&&r.data)console.log('RUNES',JSON.stringify(r.data).slice(0,300));}
const engine=new GuardianStateEngine();
const{anomaly}=await refreshGuardians(engine,adapter);
for(const s of engine.all())console.log('GUARDIAN',s.guardianId,s.healthStatus,
  'verification',s.verificationStatus||'-','severity',s.anomalySeverity||'-',
  'capability',s.capabilityReadiness||'-','authorization',s.authorization||'-','|',s.observation);
console.log('SENTINEL ANOMALY',JSON.stringify(anomaly));
const reports=engine.all().map(s=>reportFromState(s));
for(const r of reports)console.log('REPORT',r.guardian,r.severity,r.verificationStatus,'authReq',r.authorizationRequired);
const agg=aggregateForKing(reports,engine.all());
console.log('KING VIEW',JSON.stringify({alerts:agg.alerts.length,pending:agg.pendingDecisions.length,fusion:agg.fusionReadiness}));
const fusion=new FusionEngine(ownershipPolicies.representedByAnyone);
console.log('KATORDI (no ownership records)',JSON.stringify(fusion.evaluate(engine.all(),{})));
console.log('KATORDI earned advance rejected without verified ownership',JSON.stringify(fusion.advance(99)));
console.log('KATORDI visual preview only',JSON.stringify(fusion.setPreview(1)));
console.log('KATORDI state after preview (still not earned)',JSON.stringify(fusion.evaluate(engine.all(),{})));
