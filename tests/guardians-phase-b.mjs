import assert from'node:assert';
import{readFileSync}from'node:fs';
import{createHash}from'node:crypto';
import vm from'node:vm';
import{GuardianStateEngine,normalizeState,GUARDIANS,evaluateGuardianSignals,
 sentinelAnomaly,refreshGuardians,FusionEngine,ownershipPolicies,
 GUARDIAN_ENGINE_VERSION,STALE_AFTER_MS,SENTINEL_THRESHOLDS}from'../src/guardian-engine.js';
import{DEFAULT_BATTLE_CONFIG}from'../src/reflex.js';
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name);};
const ta=async(name,fn)=>{await fn();n++;console.log('ok',name);};
const NOW=1800000000000,H='ab'.repeat(32),G='00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878';
const base={source:'https://gateway.example',observedAt:NOW,lastSuccessfulUpdate:NOW,
 verificationStatus:'NETWORK_VERIFIED',networkId:'test'};
const goodSignals=()=>({
 pulse:{...base,height:4715,headers:4715,bestHash:H,genesisHash:G,peers:5,
  tipTime:NOW/1000-60,initialBlockDownload:false},
 sentinel:{...base,total:3,bytes:900,totalVsize:800,totalFeeSat:4000,feeRateSatPerVb:5},
 forge:{...base,creationReady:true,runeCount:96,inscriptionCount:945,activeListings:43,
  feeRateSatPerVb:5,feeRecipient:'tkat1example',feeModel:'inscribe+etch',
  utxoSpendableSat:1000000,utxoProtectedCount:3,utxoClassified:true,
  authorization:'AUTHORIZED'},
 nexus:{...base,height:4715,indexerHeight:4715,indexerState:'synced',
  inscriptionCount:945,runeCount:96,domainCount:53,secondaryInscriptionCount:945,
  gateways:[{height:4715,bestHash:H,genesisHash:G},{height:4715,bestHash:H,genesisHash:G},
   {height:4714,bestHash:'cd'.repeat(32),genesisHash:G}]},
 sovereign:{...base,routesOk:true}});
const ownAll=Object.fromEntries(GUARDIANS.map(g=>[g.id,{status:'VERIFIED',owner:'kat1test'}]));
const byId=states=>Object.fromEntries(states.map(s=>[s.guardianId,s]));

t('all independent verified signals HEALTHY + verified, sovereign presents',()=>{
 const s=byId(evaluateGuardianSignals(goodSignals(),NOW));
 for(const id of['forge','sentinel','pulse','nexus','sovereign']){
  assert.equal(s[id].healthStatus,'HEALTHY',id+' '+s[id].observation+' '+s[id].missing);
  assert.equal(s[id].verified,true,id);assert.equal(s[id].simulated,false,id);}
 assert.match(s.sovereign.observation,/FORGE HEALTHY verified/);
 assert.equal(new Set(Object.values(s).map(x=>x.probeId)).size,5,'distinct probes');});

t('mock/simulated never HEALTHY, never verified, fusion rejected (013)',()=>{
 const sig=goodSignals();
 for(const k of Object.keys(sig))sig[k]={...sig[k],source:'mock',simulated:true,
  verificationStatus:'NETWORK_VERIFIED',networkId:'mock'};
 const states=evaluateGuardianSignals(sig,NOW);
 for(const s of states){assert.equal(s.healthStatus,'UNKNOWN',s.guardianId);
  assert.equal(s.verified,false);assert.equal(s.confidence,0);}
 const f=new FusionEngine(ownershipPolicies.representedByAnyone);
 const snap=f.evaluate(states,ownAll);
 assert.equal(snap.state,'UNKNOWN');assert.equal(snap.earned,false);
 assert.equal(f.advance(99).rejected,true);assert.equal(f.progress,0);
 const pv=f.advancePreview(99);
 assert.equal(pv.progress,1);assert.equal(pv.earned,false);
 assert.match(pv.label,/VISUAL PREVIEW — NOT EARNED/);
 assert.equal(f.evaluate(states,ownAll).state,'UNKNOWN','preview never FUSED');});

t('single simulated guardian blocks fusion, others unaffected',()=>{
 const sig=goodSignals();sig.forge={...sig.forge,simulated:true,source:'mock'};
 const s=byId(evaluateGuardianSignals(sig,NOW));
 assert.equal(s.forge.healthStatus,'UNKNOWN');
 assert.equal(s.pulse.healthStatus,'HEALTHY');
 assert.equal(s.sovereign.healthStatus,'UNKNOWN','sovereign cannot override');
 const f=new FusionEngine(ownershipPolicies.representedByAnyone);
 assert.equal(f.evaluate(Object.values(s),ownAll).earned,false);});

t('missing fields -> UNKNOWN per guardian, no shared-signal rescue (012/020)',()=>{
 const cases=[
  ['pulse',s=>{delete s.pulse.height;}],['pulse',s=>{delete s.pulse.bestHash;}],
  ['pulse',s=>{delete s.pulse.peers;}],['pulse',s=>{delete s.pulse.tipTime;}],
  ['pulse',s=>{delete s.pulse.genesisHash;}],
  ['sentinel',s=>{delete s.sentinel.total;}],
  ['sentinel',s=>{delete s.sentinel.feeRateSatPerVb;delete s.sentinel.totalFeeSat;
    delete s.sentinel.mempoolMinFeeSatPerVb;}],
  ['sentinel',s=>{delete s.sentinel.bytes;delete s.sentinel.totalVsize;}],
  ['forge',s=>{delete s.forge.runeCount;}],['forge',s=>{delete s.forge.inscriptionCount;}],
  ['forge',s=>{delete s.forge.feeRateSatPerVb;}],['forge',s=>{delete s.forge.activeListings;}],
  ['forge',s=>{delete s.forge.utxoSpendableSat;}],
  ['forge',s=>{s.forge.utxoClassified=false;}],
  ['forge',s=>{delete s.forge.creationReady;}],
  ['nexus',s=>{delete s.nexus.indexerHeight;}],
  ['nexus',s=>{delete s.nexus.domainCount;}],
  ['nexus',s=>{s.nexus.gateways=s.nexus.gateways.slice(0,1);}],
  ['sovereign',s=>{delete s.sovereign.routesOk;}]];
 for(const[id,mut]of cases){const sig=goodSignals();mut(sig);
  const s=byId(evaluateGuardianSignals(sig,NOW));
  assert.equal(s[id].healthStatus,'UNKNOWN',id+' missing -> '+s[id].healthStatus);
  assert.ok(s[id].missing.length,id+' missing named');}
 // killing forge probe only degrades forge (+sovereign presentation)
 const sig=goodSignals();delete sig.forge.runeCount;
 const s=byId(evaluateGuardianSignals(sig,NOW));
 assert.equal(s.pulse.healthStatus,'HEALTHY');assert.equal(s.nexus.healthStatus,'HEALTHY');
 assert.equal(s.sentinel.healthStatus,'HEALTHY');});

t('null timestamps never fresh; stale >5 block-times; frozen tip STALE (020)',()=>{
 const sig=goodSignals();sig.pulse.observedAt=null;sig.pulse.lastSuccessfulUpdate=null;
 assert.equal(byId(evaluateGuardianSignals(sig,NOW)).pulse.healthStatus,'UNKNOWN');
 const sig2=goodSignals();
 sig2.pulse.observedAt=NOW-STALE_AFTER_MS-1;sig2.pulse.lastSuccessfulUpdate=NOW-STALE_AFTER_MS-1;
 assert.equal(byId(evaluateGuardianSignals(sig2,NOW)).pulse.healthStatus,'STALE');
 const sig3=goodSignals();sig3.pulse.tipTime=(NOW-STALE_AFTER_MS-60000)/1000;
 const p=byId(evaluateGuardianSignals(sig3,NOW)).pulse;
 assert.equal(p.healthStatus,'STALE','frozen tip: '+p.observation);
 const sig4=goodSignals();sig4.sentinel.lastSuccessfulUpdate=NOW+3600000;
 assert.equal(byId(evaluateGuardianSignals(sig4,NOW)).sentinel.healthStatus,'UNKNOWN',
  'future timestamp rejected');});

t('pulse measured impairment DEGRADED not HEALTHY (peers/sync/IBD)',()=>{
 for(const mut of[s=>{s.pulse.peers=0;},s=>{s.pulse.peers=1;},
   s=>{s.pulse.headers=s.pulse.height+9;},s=>{s.pulse.initialBlockDownload=true;}]){
  const sig=goodSignals();mut(sig);
  assert.equal(byId(evaluateGuardianSignals(sig,NOW)).pulse.healthStatus,'DEGRADED');}});

t('sentinel feeRateSatPerVb wired; congestion severity blocks fusion (020)',()=>{
 assert.equal(sentinelAnomaly({total:300,feeRateSatPerVb:60,bytes:1000}).level,'CRITICAL');
 assert.equal(sentinelAnomaly({total:3,feeRateSatPerVb:5,bytes:900}).feeRateSatPerVb,5);
 assert.equal(sentinelAnomaly({total:3,bytes:900}).feeRateSatPerVb,null);
 assert.equal(sentinelAnomaly({}).level,'UNKNOWN');
 const sig=goodSignals();sig.sentinel={...sig.sentinel,total:5000,bytes:3000000,
  feeRateSatPerVb:60};
 const states=evaluateGuardianSignals(sig,NOW);const s=byId(states);
 assert.equal(s.sentinel.severity,'CRITICAL');
 const f=new FusionEngine(ownershipPolicies.representedByAnyone);
 assert.equal(f.evaluate(states,ownAll).earned,false,'critical anomaly blocks fusion');
 assert.equal(SENTINEL_THRESHOLDS.depthWarn,DEFAULT_BATTLE_CONFIG.depthWarn);
 assert.equal(SENTINEL_THRESHOLDS.feeCritical,DEFAULT_BATTLE_CONFIG.feeCritical);});

t('nexus disagreement + incompleteness DEGRADED/CONFLICTING, only nexus (012)',()=>{
 const sig=goodSignals();
 sig.nexus.gateways[1]={height:4715,bestHash:'ff'.repeat(32),genesisHash:G};
 let s=byId(evaluateGuardianSignals(sig,NOW));
 assert.equal(s.nexus.healthStatus,'DEGRADED');
 assert.equal(s.nexus.verificationStatus,'CONFLICTING');
 assert.equal(s.pulse.healthStatus,'HEALTHY');assert.equal(s.forge.healthStatus,'HEALTHY');
 assert.equal(s.sovereign.healthStatus,'DEGRADED','sovereign presents, no override');
 const sig2=goodSignals();sig2.nexus.secondaryInscriptionCount=442; // live RAK parity gap
 s=byId(evaluateGuardianSignals(sig2,NOW));
 assert.equal(s.nexus.healthStatus,'DEGRADED');
 assert.match(s.nexus.observation,/completeness 46\.8%/);
 const sig3=goodSignals();sig3.nexus.indexerHeight=4710;
 assert.equal(byId(evaluateGuardianSignals(sig3,NOW)).nexus.healthStatus,'DEGRADED');});

t('sovereign never overrides: routes ok + others unknown = UNKNOWN',()=>{
 const s=byId(evaluateGuardianSignals({sovereign:{...base,routesOk:true}},NOW));
 assert.equal(s.sovereign.healthStatus,'UNKNOWN');
 const sig=goodSignals();sig.sovereign.routesOk=false;
 const s2=byId(evaluateGuardianSignals(sig,NOW));
 assert.equal(s2.sovereign.healthStatus,'DEGRADED');
 assert.equal(s2.pulse.healthStatus,'HEALTHY','route failure does not drag pulse');});

t('fusion earned only all independently verified + ownership (021)',()=>{
 const states=evaluateGuardianSignals(goodSignals(),NOW);
 const f=new FusionEngine(ownershipPolicies.representedByAnyone);
 assert.equal(f.evaluate(states,ownAll).state,'READY');
 assert.equal(f.advance(6).progress,.5);
 assert.equal(f.evaluate(states,ownAll).state,'ASSEMBLING');
 f.advance(99);assert.equal(f.evaluate(states,ownAll).state,'FUSED');
 // ownership missing
 const g=new FusionEngine(ownershipPolicies.representedByAnyone);
 assert.equal(g.evaluate(states,{}).state,'LOCKED');
 assert.equal(g.advance(99).rejected,true);
 // unverified (response-validated only) healthy is not fusion-grade
 const sig=goodSignals();
 for(const k of Object.keys(sig))sig[k].verificationStatus='RESPONSE_VALIDATED';
 const un=evaluateGuardianSignals(sig,NOW);
 assert.ok(un.every(s=>s.healthStatus==='HEALTHY'||s.guardianId==='sovereign'));
 const h=new FusionEngine(ownershipPolicies.representedByAnyone);
 const snap=h.evaluate(un,ownAll);assert.equal(snap.earned,false);
 assert.ok(snap.blockers.some(b=>/not independently verified/.test(b)),snap.blockers.join());
 // shared probe domain rejected even if verified
 const shared=states.map(s=>({...s,probeId:'getNodeStatus'}));
 const i=new FusionEngine(ownershipPolicies.representedByAnyone);
 const snap2=i.evaluate(shared,ownAll);assert.equal(snap2.earned,false);
 assert.ok(snap2.blockers.some(b=>/not independent/.test(b)));});

t('UNKNOWN wins headline over defensive; preview labeled (021)',()=>{
 const f=new FusionEngine(ownershipPolicies.representedByAnyone);f.setDefensive(true);
 const e=new GuardianStateEngine();
 const snap=f.evaluate(e.all(),ownAll);
 assert.equal(snap.state,'UNKNOWN');assert.equal(snap.healthy,false);
 assert.match(snap.previewLabel,/NOT EARNED/);
 const states=evaluateGuardianSignals(goodSignals(),NOW);
 const g=new FusionEngine();g.setDefensive(true);
 assert.equal(g.evaluate(states,ownAll).state,'DEFENSIVE');
 assert.match(g.reason,/NOT EARNED/);});

t('confidence computed, never invented 0.9 default (013)',()=>{
 const s=normalizeState(GUARDIANS[2],{ok:true,source:'x',observedAt:NOW,
  lastSuccessfulUpdate:NOW},NOW);
 assert.equal(s.confidence,.5,'source-identified weight, not 0.9');
 const m=normalizeState(GUARDIANS[2],{ok:true,source:'mock',observedAt:NOW,
  lastSuccessfulUpdate:NOW,confidence:.99},NOW);
 assert.equal(m.healthStatus,'UNKNOWN');assert.equal(m.confidence,0);});

await ta('refreshGuardians independent probes; missing probe = UNKNOWN',async()=>{
 const sig=goodSignals();
 const wrap=d=>async()=>({ok:true,source:base.source,observedAt:NOW,
  lastSuccessfulUpdate:NOW,verificationStatus:'NETWORK_VERIFIED',networkId:'test',data:d});
 const adapter={getChainTip:wrap(sig.pulse),getMempoolInfo:wrap(sig.sentinel),
  getForgeReadiness:wrap(sig.forge),getIndexerStatus:wrap(sig.nexus),
  getExplorerStatus:wrap(sig.sovereign)};
 const e=new GuardianStateEngine();
 await refreshGuardians(e,adapter,NOW);
 assert.ok(e.all().every(s=>s.healthStatus==='HEALTHY'&&s.verified),
  e.all().map(s=>s.guardianId+' '+s.healthStatus+' '+s.missing).join(';'));
 // old 3-call adapter shape: forge/nexus/sovereign probes absent
 const old={getNodeStatus:wrap(sig.pulse),getMempoolInfo:wrap(sig.sentinel),
  getNetworkInfo:wrap({chains:[]})};
 const e2=new GuardianStateEngine();
 await refreshGuardians(e2,old,NOW);
 assert.equal(e2.get('forge').healthStatus,'UNKNOWN','no shared getNodeStatus forge');
 assert.equal(e2.get('sovereign').healthStatus,'UNKNOWN');
 assert.equal(e2.get('pulse').healthStatus,'UNKNOWN',
  'getNodeStatus alone no longer feeds pulse (getChainTip required)');});

t('portal embeds canonical engine verbatim + version/hash stamp (024)',()=>{
 const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
 const docs=readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');
 assert.equal(docs,idx,'docs byte-identical to website');
 const src=readFileSync(new URL('../src/guardian-engine.js',import.meta.url),'utf8');
 const hash=createHash('sha256').update(src).digest('hex');
 assert.ok(idx.includes('GUARDIAN ENGINE '+GUARDIAN_ENGINE_VERSION+' sha256:'+hash),
  'version+hash stamp in portal');
 assert.equal((idx.match(/BEGIN GENERATED GUARDIAN ENGINE JS/g)||[]).length,1,
  'exactly one generated engine block');
 assert.ok(!idx.includes('function setGuardianState'),'duplicate guardian state removed');
 assert.ok(idx.includes('VISUAL PREVIEW — NOT EARNED'),'preview label shipped');
 for(const origin of['https://gateway.8ie8ieengine.xyz',
   'https://gateway2.8ie8ieengine.xyz','https://gateway3.8ie8ieengine.xyz'])
  assert.ok(idx.includes(origin),'CSP/fetch origin '+origin);
 const csp=idx.match(/connect-src ([^;]+);/)[1];
 for(const origin of['https://gateway.8ie8ieengine.xyz',
   'https://gateway2.8ie8ieengine.xyz','https://gateway3.8ie8ieengine.xyz'])
  assert.ok(csp.includes(origin),'connect-src allows '+origin);
 assert.ok(!/connect-src 'self' https:(?:\s|;)/.test(idx),'no wholesale https CSP');
 const script=idx.match(/BEGIN GENERATED GUARDIAN ENGINE JS[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
 const sandbox={console};sandbox.window=sandbox;sandbox.globalThis=sandbox;
 vm.createContext(sandbox);vm.runInContext(script,sandbox);
 assert.equal(sandbox.__katGuardianEngine.GUARDIAN_ENGINE_VERSION,GUARDIAN_ENGINE_VERSION);
 const embedded=sandbox.__katGuardianEngine.evaluateGuardianSignals({},NOW);
 assert.ok(embedded.every(x=>x.healthStatus==='UNKNOWN'&&x.verified===false),
  'embedded engine executes and missing signals stay UNKNOWN');});

console.log(n+' guardians-phase-b tests passed');
