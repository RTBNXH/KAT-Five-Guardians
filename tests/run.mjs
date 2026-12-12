import assert from'node:assert';
import{GuardianStateEngine,normalizeState,GUARDIANS}from'../src/state.js';
import{FusionEngine,ownershipPolicies}from'../src/fusion.js';
import{selectRenderer,qualityFor}from'../src/render-select.js';
import{validateAsset,placeholderAssets}from'../src/asset-contract.js';
import{ExplorerBridgeAdapter,UnavailableAdapter,validateSnapshot}from'../src/adapter.js';
import{refreshGuardians,sentinelAnomaly}from'../src/guardians.js';
import{GOVERNANCE,governanceInvariants,allInvariantsHold,princessConfigProposal}from'../src/governance.js';
import{makeReport,reportFromState,aggregateForKing}from'../src/reporting.js';
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name);};
const ta=async(name,fn)=>{await fn();n++;console.log('ok',name);};
const healthyObs={ok:true,source:'test',observedAt:1000,lastSuccessfulUpdate:1000,networkId:'regtest'};
t('normalize unknown',()=>assert.equal(normalizeState(GUARDIANS[0],null).healthStatus,'UNKNOWN'));
t('normalize healthy',()=>assert.equal(normalizeState(GUARDIANS[0],healthyObs,1000).healthStatus,'HEALTHY'));
t('normalize stale',()=>assert.equal(normalizeState(GUARDIANS[0],healthyObs,1000+999999).healthStatus,'STALE'));
t('normalize down vs degraded',()=>{assert.equal(normalizeState(GUARDIANS[0],{ok:false,source:'x'}).healthStatus,'DOWN');
  assert.equal(normalizeState(GUARDIANS[0],{ok:false,reachable:true,source:'x'}).healthStatus,'DEGRADED');});
t('no source never healthy',()=>assert.equal(normalizeState(GUARDIANS[0],{ok:true}).healthStatus,'UNKNOWN'));
t('engine independence',()=>{const e=new GuardianStateEngine();e.update('pulse',healthyObs,1000);
  assert.equal(e.get('pulse').healthStatus,'HEALTHY');assert.equal(e.get('forge').healthStatus,'UNKNOWN');});
const allHealthy=()=>{const e=new GuardianStateEngine();for(const g of GUARDIANS)e.update(g.id,healthyObs,1000);return e.all();};
const ownAll=Object.fromEntries(GUARDIANS.map(g=>[g.id,{status:'VERIFIED',owner:'kat1test'}]));
t('fusion ready',()=>{const f=new FusionEngine(ownershipPolicies.representedByAnyone);
  assert.equal(f.evaluate(allHealthy(),ownAll).state,'READY');});
t('fusion locked unconfigured ownership',()=>{const f=new FusionEngine();
  assert.equal(f.evaluate(allHealthy(),ownAll).state,'LOCKED');});
t('fusion locked unhealthy',()=>{const e=new GuardianStateEngine();const f=new FusionEngine(ownershipPolicies.representedByAnyone);
  assert.notEqual(f.evaluate(e.all(),ownAll).state,'READY');});
t('defensive never fakes healthy',()=>{const f=new FusionEngine(ownershipPolicies.representedByAnyone);f.setDefensive(true);
  const s=f.evaluate(allHealthy(),ownAll);assert.equal(s.state,'DEFENSIVE');assert.equal(s.healthy,true);
  const e=new GuardianStateEngine();assert.equal(f.evaluate(e.all(),ownAll).healthy,false);});
t('fusion advance/interrupt/reverse',()=>{const f=new FusionEngine();f.advance(6);assert.equal(f.progress,.5);
  f.interrupt();f.advance(3,-1);assert.equal(f.progress,.25);f.advance(99);assert.equal(f.progress,1);});
t('single wallet policy',()=>{assert.equal(ownershipPolicies.singleWallet.evaluate(ownAll).eligible,true);
  const split={...ownAll,forge:{status:'VERIFIED',owner:'other'}};
  assert.equal(ownershipPolicies.singleWallet.evaluate(split).eligible,false);
  assert.equal(ownershipPolicies.representedByAnyone.evaluate(split).eligible,true);});
t('renderer selection',()=>{assert.equal(selectRenderer({webgl2:true,maxTexture:8192,babylonAvailable:true}).tier,'C');
  assert.equal(selectRenderer({webgl1:true}).tier,'B');assert.equal(selectRenderer({canvas2d:true}).tier,'A');
  assert.equal(selectRenderer({}).tier,'none');
  assert.equal(selectRenderer({webgl2:true,maxTexture:8192,babylonAvailable:true,inscriptionContext:true}).tier,'B');});
t('quality',()=>{assert.equal(qualityFor({dpr:3}),'LOW');assert.equal(qualityFor({webgl2:true,maxTexture:8192}),'HIGH');});
t('asset contract placeholders',()=>{for(const a of placeholderAssets)assert.equal(validateAsset(a).valid,true,a.guardianId);
  assert.equal(validateAsset({guardianId:'forge'}).valid,false);});
t('snapshot validation',()=>{assert.equal(validateSnapshot({height:5}).valid,true);
  assert.equal(validateSnapshot({height:'x'}).valid,false);assert.equal(validateSnapshot(null).valid,false);});
t('sentinel anomaly thresholds',()=>{assert.equal(sentinelAnomaly({size:5}).level,'NOMINAL');
  assert.equal(sentinelAnomaly({size:5000}).level,'WARNING');assert.equal(sentinelAnomaly(null).level,'UNKNOWN');});
await ta('unavailable adapter honest',async()=>{const a=new UnavailableAdapter();const r=await a.getNodeStatus();
  assert.equal(r.ok,false);assert.equal(r.source,null);});
await ta('bridge adapter invalid response',async()=>{const a=new ExplorerBridgeAdapter({baseUrl:'http://x',retries:0,
  fetchImpl:async()=>({ok:true,json:async()=>({height:'bad'})})});
  const r=await a.getNodeStatus();assert.equal(r.ok,false);assert.equal(r.reachable,true);});
await ta('bridge adapter unreachable',async()=>{const a=new ExplorerBridgeAdapter({baseUrl:'http://x',retries:0,
  fetchImpl:async()=>{throw new Error('conn refused');}});
  const r=await a.getNodeStatus();assert.equal(r.ok,false);assert.equal(r.reachable,false);});
await ta('refresh guardians mock-labeled',async()=>{const e=new GuardianStateEngine();
  const mock={getNodeStatus:async()=>({ok:true,data:{height:42},source:'mock',observedAt:1,lastSuccessfulUpdate:Date.now(),networkId:'mock'}),
    getMempoolInfo:async()=>({ok:true,data:{size:3},source:'mock',observedAt:1,lastSuccessfulUpdate:Date.now(),networkId:'mock'}),
    getNetworkInfo:async()=>({ok:true,data:{chains:[]},source:'mock',observedAt:1,lastSuccessfulUpdate:Date.now(),networkId:'mock'})};
  await refreshGuardians(e,mock);
  assert.equal(e.get('pulse').healthStatus,'HEALTHY');
  assert.equal(e.get('forge').healthStatus,'DEGRADED'); // signing not authorized, never fake creation
  assert.equal(e.get('sentinel').healthStatus,'HEALTHY');});

t('governance invariants hold',()=>{assert.equal(allInvariantsHold(),true);
  const i=governanceInvariants();assert.equal(i.princessReservedInactive,true);assert.equal(i.sovereignNotKing,true);
  assert.equal(i.katordiNotKing,true);assert.equal(i.katNotRenamed,true);});
t('princess unassigned inactive no rights',()=>{const p=GOVERNANCE.princess;
  assert.equal(p.person,null);assert.equal(p.active,false);assert.equal(p.tokensIssued,0);
  assert.equal(p.financialRights,null);assert.equal(p.adminAccount,null);assert.equal(p.isSixthGuardian,false);
  assert.equal(p.canOverrideKing,false);assert.equal(GOVERNANCE.guardians.includes('princess'),false);});
t('princess proposal never applies',()=>{const pr=princessConfigProposal({reward:'x'});
  assert.equal(pr.applied,false);assert.equal(pr.current.active,false);});
t('king ultimate sovereign coordinates',()=>{assert.equal(GOVERNANCE.king.authority,'ultimate');
  assert.equal(GOVERNANCE.coordinator.replacesKing,false);
  assert.deepEqual([...GOVERNANCE.reportingChain],['five-guardians','sovereign-coordination','king-command-view']);});
t('report format + observation vs recommendation',()=>{const r=makeReport({guardian:'sentinel',event:'mempool spike',
  severity:'WARNING',source:'bridge',verificationStatus:'VERIFIED',observation:'size 5000',
  recommendedAction:'watch fee distribution'});
  for(const k of['guardian','event','severity','timestamp','source','verificationStatus','recommendedAction','authorizationRequired','resolutionStatus'])assert.ok(k in r,k);
  assert.equal(r.observation,'size 5000');assert.equal(r.executed,false);assert.equal(r.authorizationRequired,false);});
t('privileged recommendation requires authorization',()=>{const r=makeReport({guardian:'forge',event:'etch ready',
  recommendedAction:'sign and broadcast etching'});assert.equal(r.authorizationRequired,true);assert.equal(r.executed,false);});
t('report validation',()=>{assert.throws(()=>makeReport({guardian:'princess',event:'x'}));
  assert.throws(()=>makeReport({guardian:'forge'}));});
t('aggregation to king view',()=>{const e=new GuardianStateEngine();
  const agg=aggregateForKing(e.all().map(reportFromState),e.all());
  assert.equal(agg.coordinatedBy,'sovereign');assert.equal(agg.reportsTo,'king');
  assert.equal(agg.princess.active,false);assert.equal(agg.fusionReadiness,'NOT_READY');assert.equal(agg.executedActions,0);});
console.log(n+' tests passed');
