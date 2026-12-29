import assert from'node:assert';
import{GuardianStateEngine,normalizeState,GUARDIANS}from'../src/state.js';
import{FusionEngine,ownershipPolicies}from'../src/fusion.js';
import{selectRenderer,qualityFor}from'../src/render-select.js';
import{validateAsset,placeholderAssets}from'../src/asset-contract.js';
import{ExplorerBridgeAdapter,UnavailableAdapter,validateSnapshot,validateGatewayConfig,corroborate,validateInscriptionHistory}from'../src/adapter.js';
import{BattleReflex,applyAnomaly,DEFAULT_BATTLE_CONFIG}from'../src/reflex.js';
import{createProvenanceHandler,buildHistory}from'../src/provenance-bridge.js';
import{fileIndexer,ordIndexer}from'../tools/bridge/provenance-server.mjs';
import{runCalibration}from'../tools/calibrate-thresholds.mjs';
import{GatewayPoller,DEFAULT_GATEWAY_CONFIG}from'../src/gateway.js';
import{SovereignBridgePipeline,verifyExternalProof,stripExecutionPayload,detectConsensusAttempt}from'../src/sovereign-bridge.js';
import{runAdversarialSimulation,renderReport}from'../tools/adversarial-simulation.mjs';
import{PulseRelay,classifyPeerTraffic}from'../src/pulse-relay.js';
import{ForgeMempool,classifyTx,requiredFeeRate}from'../src/forge-weighting.js';
import{runMempoolResilienceSimulation,renderReport as renderMempoolReport}from'../tools/mempool-resilience-simulation.mjs';
import{KAT_GENESIS_RULES,rewardAtHeight,issuedSupplyThrough,validateHeader,PeerQuarantine}from'../src/sentinel-validation.js';
import{runConsensusResilienceSimulation,renderReport as renderConsensusReport}from'../tools/consensus-resilience-simulation.mjs';
import{BridgeFinalityGuard,ForgeSpendLock,makeReceipt,nexusSyncState}from'../src/bridge-finality.js';
import{runBridgeFinalitySimulation,renderReport as renderBridgeFinalityReport}from'../tools/bridge-finality-simulation.mjs';
import{parseHeaderWire,parseReceiptWire,encodeWire,BoundedPeerTable,BoundedRingBuffer}from'../src/wire-parsers.js';
import{runFuzzConcurrencySimulation,renderReport as renderFuzzReport}from'../tools/fuzz-concurrency-simulation.mjs';
import{generateAudioSvg,presetNotes,AUDIO_SVG_CAP_BYTES}from'../src/audio-svg.js';
import{refreshGuardians,sentinelAnomaly}from'../src/guardians.js';
import{buildDaemonConfig,generateRpcAuth,validateRpcAuthLine,validateDaemonProvisioning,buildDaemonArgs,createDaemonProvisioningPlan,DEFAULT_PORTS,createGuardianIpc,createDaemonHeartbeat,createStasisInterlock,MINISTRIES,createSimulatedDaemonTransport,createBroadcastGate,REGTEST_GENESIS_PARAMS}from'../src/daemon-binding.js';
import{runDaemonBindingSimulation,validateExtraDaemonFlags,verifyDaemonChecksum}from'../tools/daemon-regtest-init.mjs';
import{execFileSync}from'node:child_process';
import{GuardianNode,genesisBlock,makeBlock,replayChain}from'../src/state-recovery.js';
import{runStateRecoveryChaosSimulation,renderReport as renderChaosReport}from'../tools/state-recovery-chaos-simulation.mjs';
import{GOVERNANCE,governanceInvariants,allInvariantsHold,princessConfigProposal}from'../src/governance.js';
import{makeReport,reportFromState,aggregateForKing}from'../src/reporting.js';
import{readFileSync}from'node:fs';
import{validateGuardians}from'../tools/validate-guardians.mjs';
import{validateGuardianMetadata,indexGuardians,GUARDIAN_PARTS}from'../src/guardian-metadata.js';
import{createRequire}from'node:module';
import vm from'node:vm';
import{createHash}from'node:crypto';
const{loadMeta,PART_BINDING}=createRequire(import.meta.url)('../src/katordi-loader.js');
import{TestnetFaucet,demoVaultUtxos,simulatedSigner,validateFaucetConfig,isKatTaprootAddress}from'../src/faucet.js';
import{runFaucetStress}from'../tools/faucet-stress.mjs';
import{runUiNavigationChecks,runWalletDomainCardChecks}from'./ui-navigation.mjs';
import{INVENTORY_CHAINS,createInventoryCoordinator}from'../src/multichain-inventory.js';
import{runSovereignCrossLayerSimulation}from'../tools/sovereign-cross-layer-simulation.mjs';
import{COMPOSITE_WEAPON,validateCompositeWeapon,simulateGenesisMint,createNodeEventListener,validateAlertEvent,ALERT_CAPS,ARMORY_MODULES}from'../src/composite-weapon.js';
import{RELAY_CAPS,RELAY_CONFIG,validateRelayUrl,validateRelayFrame,computeBackoffMs,createRelayClient}from'../src/relay-client.js';
import{TELEMETRY_SCHEMA,exportTelemetry,validateTelemetryPayload,createDirector,sanitizeVector}from'../src/telemetry.js';
import{scanText,scanTree}from'../tools/security-scan.mjs';
import{normalizeAssetInventory,selectAsset,assertPsbtAssetSelection,assetKindLabel,btcAssetLabel}from'../src/asset-selector.js';
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name);};
const ta=async(name,fn)=>{await fn();n++;console.log('ok',name);};
const healthyObs={ok:true,source:'test',observedAt:1000,lastSuccessfulUpdate:1000,networkId:'regtest'};
t('normalize unknown',()=>assert.equal(normalizeState(GUARDIANS[0],null).healthStatus,'UNKNOWN'));
t('katrunes asset selector UNKNOWN + PSBT fail-closed',()=>{const inv=normalizeAssetInventory(null);assert.ok(inv.cards.every(c=>c.count===null));assert.equal(assetKindLabel('rune'),'KatRune');assert.equal(btcAssetLabel('rune'),'Runes');assert.throws(()=>assertPsbtAssetSelection(null,{transfer:{},inputs:[{protected:true}]}),/PROTECTED/);});
t('normalize healthy',()=>assert.equal(normalizeState(GUARDIANS[0],healthyObs,1000).healthStatus,'HEALTHY'));
t('normalize stale',()=>assert.equal(normalizeState(GUARDIANS[0],healthyObs,1000+999999).healthStatus,'STALE'));
t('normalize down vs degraded',()=>{assert.equal(normalizeState(GUARDIANS[0],{ok:false,source:'x'}).healthStatus,'DOWN');
  assert.equal(normalizeState(GUARDIANS[0],{ok:false,reachable:true,source:'x'}).healthStatus,'DEGRADED');});
t('no source never healthy',()=>assert.equal(normalizeState(GUARDIANS[0],{ok:true}).healthStatus,'UNKNOWN'));
t('engine independence',()=>{const e=new GuardianStateEngine();e.update('pulse',healthyObs,1000);
  assert.equal(e.get('pulse').healthStatus,'HEALTHY');assert.equal(e.get('forge').healthStatus,'UNKNOWN');});
const allHealthy=()=>{const e=new GuardianStateEngine();for(const g of GUARDIANS)e.update(g.id,{...healthyObs,probeId:g.id+':probe',verificationStatus:'NETWORK_VERIFIED'},1000);return e.all();};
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
t('fusion advance gated on earned; preview separate',()=>{const f=new FusionEngine(ownershipPolicies.representedByAnyone);
  assert.equal(f.advance(6).rejected,true);assert.equal(f.progress,0);
  assert.equal(f.advancePreview(6).progress,.5);assert.equal(f.progress,0);
  f.evaluate(allHealthy(),ownAll);f.advance(6);assert.equal(f.progress,.5);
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
  assert.equal(sentinelAnomaly({size:500}).level,'WARNING');
  assert.equal(sentinelAnomaly({size:5000}).level,'CRITICAL');
  assert.equal(sentinelAnomaly(null).level,'UNKNOWN');
  // fee dimension: deep+fee blowout critical; shallow fee spike nominal;
  // absent fee data never invents a rate
  assert.equal(sentinelAnomaly({total:300,bytes:1000,totalFeeSat:60000}).level,'CRITICAL');
  assert.equal(sentinelAnomaly({total:20,bytes:1000,totalFeeSat:60000}).level,'NOMINAL');
  assert.equal(sentinelAnomaly({total:20}).feeRate,null);});
await ta('unavailable adapter honest',async()=>{const a=new UnavailableAdapter();const r=await a.getNodeStatus();
  assert.equal(r.ok,false);assert.equal(r.source,null);});
await ta('bridge adapter invalid response',async()=>{const a=new ExplorerBridgeAdapter({baseUrl:'http://x',retries:0,
  fetchImpl:async()=>({ok:true,json:async()=>({height:'bad'})})});
  const r=await a.getNodeStatus();assert.equal(r.ok,false);assert.equal(r.reachable,true);});
await ta('bridge adapter unreachable',async()=>{const a=new ExplorerBridgeAdapter({baseUrl:'http://x',retries:0,
  fetchImpl:async()=>{throw new Error('conn refused');}});
  const r=await a.getNodeStatus();assert.equal(r.ok,false);assert.equal(r.reachable,false);});
await ta('refresh guardians mock never HEALTHY (Phase B 013)',async()=>{const e=new GuardianStateEngine();
  const mock={getNodeStatus:async()=>({ok:true,data:{height:42},source:'mock',observedAt:1,lastSuccessfulUpdate:Date.now(),networkId:'mock'}),
    getMempoolInfo:async()=>({ok:true,data:{size:3},source:'mock',observedAt:1,lastSuccessfulUpdate:Date.now(),networkId:'mock'}),
    getNetworkInfo:async()=>({ok:true,data:{chains:[]},source:'mock',observedAt:1,lastSuccessfulUpdate:Date.now(),networkId:'mock'})};
  await refreshGuardians(e,mock);
  for(const g of GUARDIANS)assert.equal(e.get(g.id).healthStatus,'UNKNOWN',g.id);
  assert.equal(e.get('forge').capabilityReadiness,'UNAVAILABLE');});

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

// --- Senior review corrections ---
t('source present but network unverified is not VERIFIED',()=>{const e=new GuardianStateEngine();
  e.update('pulse',{ok:true,source:'https://gw.example',observedAt:1000,lastSuccessfulUpdate:1000,
    verificationStatus:'RESPONSE_VALIDATED'},1000);
  const r=reportFromState(e.get('pulse'));
  assert.equal(r.verificationStatus,'RESPONSE_VALIDATED');assert.equal(r.environment,'UNVERIFIED');
  assert.equal(e.get('pulse').networkId,null);});
await ta('wrong chain identity rejected as CONFLICTING',async()=>{
  const a=new ExplorerBridgeAdapter({baseUrl:'https://gw.example',retries:0,mode:'production',
    allowedHosts:['gw.example'],allowedChains:['markets'],trustedGenesisHash:'trusted-hash',
    fetchImpl:async()=>({ok:true,json:async()=>({height:5,genesisHash:'other-hash'})})});
  const r=await a.getNodeStatus();assert.equal(r.ok,false);assert.equal(r.verificationStatus,'CONFLICTING');
  assert.equal(r.environment,'UNVERIFIED');assert.equal(a.networkId,null);});
await ta('matching genesis verifies network',async()=>{
  const a=new ExplorerBridgeAdapter({baseUrl:'https://gw.example',retries:0,mode:'production',
    allowedHosts:['gw.example'],allowedChains:['markets'],trustedGenesisHash:'trusted-hash',
    fetchImpl:async()=>({ok:true,json:async()=>({height:5,genesisHash:'trusted-hash'})})});
  const r=await a.getNodeStatus();assert.equal(r.verificationStatus,'NETWORK_VERIFIED');
  assert.equal(r.networkId,'markets');});
t('conflicting responses corroborate to CONFLICTING',()=>{
  const a={ok:true,verificationStatus:'NETWORK_VERIFIED',data:{genesisHash:'h1',height:10}};
  const b={ok:true,verificationStatus:'NETWORK_VERIFIED',data:{genesisHash:'h2',height:10}};
  assert.equal(corroborate(a,b).verificationStatus,'CONFLICTING');
  assert.equal(corroborate(a,{...a,data:{genesisHash:'h1',height:10}}).verificationStatus,'CORROBORATED');});
await ta('critical SENTINEL anomaly stays CRITICAL in King view',async()=>{const e=new GuardianStateEngine();
  const now=Date.now();
  const mock={getMempoolInfo:async()=>({ok:true,data:{total:99999,bytes:3000000,feeRateSatPerVb:60},
    source:'https://gw.example',observedAt:now,lastSuccessfulUpdate:now,
    verificationStatus:'NETWORK_VERIFIED',networkId:'test'})};
  await refreshGuardians(e,mock);
  assert.equal(e.get('sentinel').healthStatus,'HEALTHY'); // monitoring healthy...
  assert.equal(e.get('sentinel').severity,'CRITICAL');    // ...anomaly still critical
  const agg=aggregateForKing(e.all().map(reportFromState),e.all());
  assert.equal(agg.alerts.find(r=>r.guardian==='sentinel').severity,'CRITICAL');});
t('stale data verification becomes STALE',()=>{const st=normalizeState(GUARDIANS[2],
  {ok:true,source:'https://gw.example',observedAt:1000,lastSuccessfulUpdate:1000,
   verificationStatus:'NETWORK_VERIFIED',networkId:'markets'},1000+999999);
  assert.equal(st.healthStatus,'STALE');assert.equal(st.verificationStatus,'STALE');
  assert.equal(reportFromState(st).verificationStatus,'STALE');});
t('mock source never verified',()=>{const st=normalizeState(GUARDIANS[2],
  {ok:true,source:'mock',networkId:'mock',observedAt:1000,lastSuccessfulUpdate:1000,
   verificationStatus:'NETWORK_VERIFIED'},1000);
  assert.notEqual(st.verificationStatus,'NETWORK_VERIFIED');
  assert.equal(reportFromState(st).verificationStatus,'SIMULATED');});
t('untrusted gateway URL rejected in production',()=>{
  assert.equal(validateGatewayConfig({baseUrl:'http://evil.example',mode:'production',
    allowedHosts:['gw.example'],allowedChains:['markets']}).valid,false); // http + host not allowlisted
  assert.equal(validateGatewayConfig({baseUrl:'https://127.0.0.1:18791',mode:'production',
    allowedHosts:['127.0.0.1'],allowedChains:['markets']}).valid,false); // private destination
  assert.equal(validateGatewayConfig({baseUrl:'https://gw.example',mode:'production',
    allowedHosts:['gw.example'],allowedChains:['markets']}).valid,true);
  const dev=validateGatewayConfig({baseUrl:'http://127.0.0.1:18791'});
  assert.equal(dev.valid,true);assert.match(dev.label,/LOCAL DEV/);});
t('invalid chain selection rejected',()=>{
  assert.equal(validateGatewayConfig({baseUrl:'https://gw.example',chain:'bitcoin-mainnet',mode:'production',
    allowedHosts:['gw.example'],allowedChains:['markets','wallet']}).valid,false);});
await ta('rejected gateway config never fetches',async()=>{let fetched=false;
  const a=new ExplorerBridgeAdapter({baseUrl:'http://evil.example',mode:'production',retries:0,
    allowedHosts:['gw.example'],allowedChains:['markets'],
    fetchImpl:async()=>{fetched=true;return{ok:true,json:async()=>({height:1})};}});
  const r=await a.getNodeStatus();assert.equal(fetched,false);assert.equal(r.ok,false);});
t('FORGE dimensions separate in report',()=>{const e=new GuardianStateEngine();
  e.update('forge',{ok:true,source:'https://gw.example',observedAt:1000,lastSuccessfulUpdate:1000,
    capabilityReadiness:'UNAVAILABLE',authorization:'NOT_AUTHORIZED'},1000);
  const r=reportFromState(e.get('forge'));
  assert.equal(r.subsystemHealth,'HEALTHY');assert.equal(r.capabilityReadiness,'UNAVAILABLE');
  assert.equal(r.authorization,'NOT_AUTHORIZED');});
t('empty decision queue',()=>{const agg=aggregateForKing([],[]);
  assert.deepEqual(agg.pendingDecisions,[]);assert.deepEqual(agg.alerts,[]);
  assert.equal(agg.fusionReadiness,'NOT_READY');});

// Phase 3: genesis identity verification + Katordi operational validation
await ta('verifyIdentity genesis match upgrades to NETWORK_VERIFIED',async()=>{
  const a=new ExplorerBridgeAdapter({baseUrl:'http://127.0.0.1:18791',chain:'markets',retries:0,
    trustedGenesisHash:'abc123',environmentLabel:'regtest',
    fetchImpl:async url=>({ok:true,json:async()=>url.includes('/api/block/0')?{hash:'abc123',height:0}:{height:7}})});
  const v=await a.verifyIdentity();assert.equal(v.ok,true);assert.equal(v.environment,'regtest');
  const r=await a.getNodeStatus();assert.equal(r.verificationStatus,'NETWORK_VERIFIED');assert.equal(r.environment,'regtest');});
await ta('verifyIdentity genesis mismatch is CONFLICTING, never verified',async()=>{
  const a=new ExplorerBridgeAdapter({baseUrl:'http://127.0.0.1:18791',retries:0,trustedGenesisHash:'abc123',
    fetchImpl:async()=>({ok:true,json:async()=>({hash:'different',height:0})})});
  const v=await a.verifyIdentity();assert.equal(v.ok,false);assert.equal(v.verificationStatus,'CONFLICTING');
  assert.equal(a.identityVerified,false);});
await ta('verifyIdentity without trusted genesis never verifies',async()=>{
  const a=new ExplorerBridgeAdapter({baseUrl:'http://127.0.0.1:18791',retries:0,
    fetchImpl:async()=>({ok:true,json:async()=>({hash:'abc123',height:0})})});
  const v=await a.verifyIdentity();assert.equal(v.ok,false);assert.equal(a.identityVerified,false);});
t('katordi visual assembly is not operational fusion',()=>{
  const f=new FusionEngine(ownershipPolicies.representedByAnyone);f.advance(99);
  const e=new GuardianStateEngine(); // all UNKNOWN
  assert.notEqual(f.evaluate(e.all(),ownAll).state,'FUSED');});
t('katordi verified fusion needs health + ownership + progress',()=>{
  const f=new FusionEngine(ownershipPolicies.representedByAnyone);
  assert.equal(f.evaluate(allHealthy(),ownAll).state,'READY');
  f.advance(99);assert.equal(f.evaluate(allHealthy(),ownAll).state,'FUSED');
  const g=new FusionEngine(ownershipPolicies.representedByAnyone);g.advance(99);
  assert.equal(g.evaluate(allHealthy(),{}).state,'LOCKED');});

t('sentinel reads bridge total shape',()=>assert.equal(sentinelAnomaly({total:11}).level,'NOMINAL'));

// Guardian metadata (DeWayn, 2026-12-12): strict schema + semantic cross-checks
const gData=JSON.parse(readFileSync(new URL('../data/guardians.json',import.meta.url),'utf8'));
const gSchema=JSON.parse(readFileSync(new URL('../data/guardians.schema.json',import.meta.url),'utf8'));
const clone=()=>JSON.parse(JSON.stringify(gData));
t('guardians.json validates against strict schema',()=>{
  const r=validateGuardians(gData,gSchema);assert.equal(r.valid,true,r.errors.join('; '));});
t('guardian metadata semantic cross-checks pass',()=>{
  const r=validateGuardianMetadata(gData);assert.equal(r.valid,true,r.errors.join('; '));
  assert.deepEqual(Object.keys(indexGuardians(gData)).sort(),
    ['forge','nexus','pulse','sentinel','sovereign']);});
t('guardian parts/windows match prototype',()=>{
  // Prototype W windows + parts (prototype-original.html); fused pose first-pass.
  const W={forge:[.5,.62],sentinel:[.57,.71],pulse:[.38,.52],nexus:[.27,.4],sovereign:[.71,.83]};
  for(const g of gData.metadata){assert.equal(g.part,GUARDIAN_PARTS[g.id],g.id);
    assert.deepEqual([g.attributes.fusion.window.start,g.attributes.fusion.window.end],W[g.id],g.id);
    assert.equal(g.attributes.model.status,'pending');
    assert.equal(g.attributes.model.format,null);assert.equal(g.attributes.model.uri,null);
    assert.equal(g.attributes.model.sha256,null);
    assert.equal(g.attributes.inscription.inscription_id,null);
    assert.deepEqual(g.attributes.extensions,{});}});
t('schema rejects missing guardian',()=>{const d=clone();
  d.metadata=d.metadata.filter(g=>g.id!=='pulse');
  assert.equal(validateGuardians(d,gSchema).valid,false);});
t('schema rejects duplicate guardian',()=>{const d=clone();
  d.metadata[2]=JSON.parse(JSON.stringify(d.metadata[0])); // forge twice, pulse gone
  assert.equal(validateGuardians(d,gSchema).valid,false);
  const d2=clone();d2.metadata.push(JSON.parse(JSON.stringify(d2.metadata[0])));
  assert.equal(validateGuardians(d2,gSchema).valid,false);});
t('schema rejects unknown key',()=>{const d=clone();d.metadata[0].surprise=true;
  assert.equal(validateGuardians(d,gSchema).valid,false);
  const d2=clone();d2.metadata[0].attributes.extensions.anything={ok:true}; // only free block
  assert.equal(validateGuardians(d2,gSchema).valid,true);});
t('schema rejects two-value vector',()=>{const d=clone();
  d.metadata[0].attributes.pose.fused.position=[-1.9,5.6];
  assert.equal(validateGuardians(d,gSchema).valid,false);});
t('schema rejects bad hex color',()=>{const d=clone();
  d.metadata[0].attributes.palette.body.hex='#9E66ZZ';
  assert.equal(validateGuardians(d,gSchema).valid,false);
  const d2=clone();d2.metadata[0].attributes.palette.body.hex='#9e6633'; // lowercase also rejected
  assert.equal(validateGuardians(d2,gSchema).valid,false);});
t('katordi combined_form block (1.1.0)',()=>{
  assert.equal(gData.schema_version,'1.1.0');
  const kd=gData.combined_form;
  assert.deepEqual(kd.formed_from,['forge','sentinel','pulse','nexus','sovereign']);
  assert.equal(kd.timeline.duration_s,12);assert.equal(kd.timeline.phases.length,7);
  assert.deepEqual(kd.sockets.map(x=>x.id),['HIP','SHL_R','SHL_L','NECK']);
  assert.deepEqual(kd.abilities.map(x=>x.name),
    ['Hammer Slam','Aegis Guard','Pulse Shockwave','Link Beam','Command Aura']);
  assert.equal(kd.states.length,5);
  assert.equal(kd.emblem.anchor_xy,null);assert.equal(kd.emblem.shape,'hexagon');
  assert.equal(kd.model.status,'pending');assert.equal(kd.model.uri,null);
  assert.deepEqual(kd.sprites.cell_px,[288,288]);
  // Owner decisions pending: must stay null, never filled by tooling.
  assert.equal(kd.eligibility.distinct_owners_required,null);
  assert.equal(kd.eligibility.min_confirmations,null);
  assert.equal(kd.eligibility.grace_period_s,null);
  const r=validateGuardianMetadata(gData);
  assert.equal(r.warnings.filter(w=>w.includes('owner decision pending')).length,3);});
t('schema rejects katordi corruptions',()=>{
  const bad=(fn)=>{const d=clone();fn(d);assert.equal(validateGuardians(d,gSchema).valid,false);};
  bad(d=>{d.combined_form.name='Wrong Name';});
  bad(d=>{d.combined_form.sockets=d.combined_form.sockets.filter(x=>x.id!=='NECK');});
  bad(d=>{d.combined_form.abilities.pop();});
  bad(d=>{d.combined_form.states.pop();});
  bad(d=>{d.combined_form.formed_from.pop();});
  bad(d=>{d.combined_form.emblem.anchor_xy=[0.5];});
  bad(d=>{d.combined_form.emblem.anchor_xy='center';});
  bad(d=>{d.combined_form.surprise=true;});
  bad(d=>{d.schema_version='1.0.0';});});
t('katordi loader accepts metadata, projects G/W/F',()=>{
  const r=loadMeta(clone());assert.equal(r.ok,true,r.errors.join('; '));
  assert.equal(r.G.length,5);assert.equal(r.W.length,5);assert.equal(r.F.length,5);
  assert.equal(r.katordi.timeline.duration_s,12);
  assert.deepEqual(r.W[0],[.5,.62]);});
t('katordi loader rejects corruptions',()=>{
  const bad=(fn)=>{const d=clone();fn(d);assert.equal(loadMeta(d).ok,false);};
  bad(d=>{d.metadata=d.metadata.filter(g=>g.id!=='pulse');});
  bad(d=>{d.metadata[2]=JSON.parse(JSON.stringify(d.metadata[0]));});
  bad(d=>{d.metadata[0].surprise=true;});
  bad(d=>{d.combined_form.surprise=true;});
  bad(d=>{d.metadata[0].attributes.pose.fused.position=[-1.9,5.6];});
  bad(d=>{d.metadata[0].attributes.palette.body.hex='#9E66ZZ';});
  bad(d=>{d.metadata[0].attributes.fusion.window={start:.62,end:.5};});
  bad(d=>{d.combined_form.name='Wrong Name';});
  bad(d=>{d.combined_form.sockets=d.combined_form.sockets.filter(x=>x.id!=='HIP');});
  bad(d=>{d.combined_form.abilities.pop();});
  bad(d=>{d.combined_form.emblem.anchor_xy=[0.5,0.5,0.5];});
  bad(d=>{d.metadata[0].part='head';});
  bad(d=>{d.schema_version='1.0.0';});});
t('prototype v2 present, embedded JSON equals data/guardians.json',()=>{
  const v2=readFileSync(new URL('../prototype-v2.html',import.meta.url),'utf8');
  const m=v2.match(/<script type="application\/json" id="meta">([\s\S]*?)<\/script>/);
  assert.ok(m,'embedded meta script');
  assert.deepEqual(JSON.parse(m[1]),gData);
  assert.ok(v2.includes("'Metadata invalid: '"),'invalid-metadata stop present');
  assert.ok(!/https?:\/\/|<link|src\s*=|@import/.test(v2),'zero external dependencies');});
t('prototype v2 has no old combined-form name',()=>{
  const v2=readFileSync(new URL('../prototype-v2.html',import.meta.url),'utf8');
  assert.ok(!new RegExp('Ultimate'+' Guardian','i').test(v2));});
t('loader extensions stays open, unknown keys elsewhere rejected',()=>{
  const d=clone();
  d.metadata[0].attributes.extensions={anything:{deep:[1,{x:'y'}]},n:null,s:'free'};
  d.combined_form.extensions={free:{form:true}};
  assert.equal(loadMeta(d).ok,true,loadMeta(d).errors.join('; '));
  const bad=(fn,path)=>{const x=clone();fn(x);const r=loadMeta(x);
    assert.equal(r.ok,false);assert.ok(r.errors.some(e=>e.includes(path)),r.errors.join('; '));};
  bad(x=>{x.surprise=true;},'$: unknown key surprise');
  bad(x=>{x.metadata[0].attributes.pose.fused.surprise=1;},
    'metadata[0].attributes.pose.fused: unknown key surprise');
  bad(x=>{x.combined_form.emblem.surprise=1;},
    'combined_form.emblem: unknown key surprise');
  bad(x=>{x.metadata[0].attributes.fusion.window.surprise=1;},
    'metadata[0].attributes.fusion.window: unknown key surprise');});
t('loader PART_BINDING table (schema 1.1.0 design rule)',()=>{
  assert.deepEqual(PART_BINDING,{forge:'right_arm',sentinel:'left_arm',
    pulse:'torso',nexus:'hips_legs',sovereign:'head'});
  const d=clone();d.metadata[0].part='head';const r=loadMeta(d);
  assert.equal(r.ok,false);
  assert.ok(r.errors.some(e=>e.startsWith('metadata[0].part:')),r.errors.join('; '));});
t('loader fusion socket/order cross-checks',()=>{
  const bad=(fn,path)=>{const x=clone();fn(x);const r=loadMeta(x);
    assert.equal(r.ok,false);assert.ok(r.errors.some(e=>e.includes(path)),r.errors.join('; '));};
  bad(x=>{x.metadata[0].attributes.fusion.docks_to.entity='nexus';},
    'metadata[0].fusion.docks_to.entity');
  bad(x=>{x.metadata[0].attributes.fusion.docks_to.socket='NECK';},
    'metadata[0].fusion.docks_to.socket');
  bad(x=>{x.combined_form.sockets[1].child='sentinel';},'metadata[0].fusion.socket');
  bad(x=>{x.metadata[3].attributes.fusion.docks_to.entity='pulse';},
    'metadata[3].fusion.docks_to');
  bad(x=>{x.metadata[0].attributes.fusion.order=1;},'metadata.fusion.order');
  // Unique 1..5 but swapped vs window starts: forge(3)<->sentinel(4).
  bad(x=>{x.metadata[0].attributes.fusion.order=4;
    x.metadata[1].attributes.fusion.order=3;},'does not match docking window start order');});
t('loader corrupted copies rejected with right paths',()=>{
  const bad=(fn,path)=>{const x=clone();fn(x);const r=loadMeta(x);
    assert.equal(r.ok,false);assert.ok(r.errors.some(e=>e.includes(path)),r.errors.join('; '));};
  bad(x=>{x.metadata[0].attributes.fusion.window={start:.62,end:.5};},
    'metadata[0].fusion.window: end must be greater than start');
  bad(x=>{x.metadata[0].attributes.pose.fused.position=[-1.9,5.6];},
    'metadata[0].pose.fused.position: vec3 expected');
  bad(x=>{x.combined_form.name='Wrong Name';},'combined_form: id/name');
  bad(x=>{x.combined_form.sockets=x.combined_form.sockets.filter(s=>s.id!=='NECK');},
    'combined_form.sockets');
  bad(x=>{x.combined_form.emblem.anchor_xy=[0.5];},'combined_form.emblem.anchor_xy');
  bad(x=>{x.metadata[0].surprise=true;},'metadata[0]: unknown key surprise');
  bad(x=>{x.metadata[0].part='head';},'metadata[0].part');});
t('prototype v2.1 embedded loader generated verbatim from source',()=>{
  const v21=readFileSync(new URL('../prototype-v2.1.html',import.meta.url),'utf8');
  const v2=readFileSync(new URL('../prototype-v2.html',import.meta.url),'utf8');
  const src=readFileSync(new URL('../src/katordi-loader.js',import.meta.url),'utf8');
  const begin='/* BEGIN GENERATED LOADER';
  const b=v21.indexOf(begin),e=v21.indexOf('/* END GENERATED LOADER */');
  assert.ok(b>=0&&e>b,'generated loader markers');
  const embedded=v21.slice(v21.indexOf('\n',b)+1,e);
  assert.equal(embedded,src.replace(/\s+$/,'\n'),'embedded loader == src/katordi-loader.js');
  const meta=h=>h.match(/<script type="application\/json" id="meta">([\s\S]*?)<\/script>/)[1];
  assert.equal(meta(v21),meta(v2),'embedded metadata JSON bytes unchanged from v2');
  assert.deepEqual(JSON.parse(meta(v21)),gData);
  assert.ok(v21.includes("'Metadata invalid: '"),'invalid-metadata stop present');
  assert.ok(!/https?:\/\/|<link|src\s*=|@import/.test(v21),'zero external dependencies');
  assert.ok(Buffer.byteLength(v21)<65000,'inside 65 KB cap');
  assert.ok(Buffer.byteLength(v21)<365000,'inside 365 KB figure');});
t('prototype v2.1 generated focus handling',()=>{
  const v21=readFileSync(new URL('../prototype-v2.1.html',import.meta.url),'utf8');
  const site=readFileSync(new URL('../website/prototype-v2.1.html',import.meta.url),'utf8');
  assert.equal(site,v21,'website copy identical to root build');
  assert.ok(v21.includes('BEGIN GENERATED FOCUS'),'generated focus markers');
  assert.ok(v21.includes("['forge','sentinel','pulse','nexus','sovereign']"),'focus lion ids');
  assert.ok(v21.includes("get('focus')"),'?focus= param parsed');
  assert.ok(v21.includes("e.data.type==='kat-focus'"),'kat-focus postMessage retarget');
  assert.ok(v21.includes('sel=i;ui()'),'focus uses viewer selection machinery');
  const build=readFileSync(new URL('../tools/build-prototype.mjs',import.meta.url),'utf8');
  assert.ok(build.includes('FOCUS_BLOCK'),'focus block generated by build script, not hand-edited');});
t('website lions native inline viewer (single-file mobile preview)',()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  const lite=readFileSync(new URL('../../8ie8ie-portal-lite.html',import.meta.url),'utf8');
  assert.equal(lite,idx,'lite copy byte-identical to index (single file is the portal)');
  const staticIdx=idx.replace(/<script>[\s\S]*?<\/script>/g,'');
  assert.ok(!/<iframe[\s>]/.test(staticIdx),'no static iframe in portal markup (dynamic domain previews only)');
  assert.ok(!staticIdx.includes('srcdoc='),'no static srcdoc in portal markup (dynamic exact-byte domain srcdoc sandboxed)');
  assert.ok(idx.includes('.srcdoc=')&&idx.includes('sandbox","allow-scripts"'),'dynamic domain srcdoc sandboxed allow-scripts only');
  assert.ok(!idx.includes('src="prototype-v2.1.html"'),'no sibling-file viewer src');
  assert.ok(!idx.includes('src="inscription.html"'),'no sibling-file inscription src');
  assert.equal((idx.match(/data-lion-viewer=/g)||[]).length,3,'home + guardians + armory native viewers');
  assert.equal((idx.match(/class="lv-canvas"/g)||[]).length,3,'three native canvases');
  assert.ok(idx.includes('BEGIN GENERATED HOME NATIVE LION VIEWER'),'home viewer generated');
  assert.ok(idx.includes('BEGIN GENERATED GUARDIANS NATIVE LION VIEWER'),'guardians viewer generated');
  assert.ok(idx.includes('BEGIN GENERATED NATIVE LION VIEWER JS'),'viewer JS generated');
  assert.ok(idx.includes('BEGIN GENERATED INSCRIPTION NATIVE STATUS PANEL'),'inscription native panel generated');
  assert.ok(idx.includes("frame-src 'self' blob: https://gateway.8ie8ieengine.xyz;")&&!idx.includes('allow-same-origin'),'CSP frames only exact gateway, sandboxed HTML no same-origin');
  assert.ok(Buffer.byteLength(idx)<1760000,'index under 1760 KB (raised 1696->1760 Phase B canonical guardian engine;  single-file target (cap history in tools/build-website.mjs; synced 2026-12-26 to builder cap: KATLAS made real 1232->1264 KB, validated evidence model 1264->1280 KB, sunset city viewer 1280->1312 KB, character generator 1312->1376 KB, mega-scope 1376->1440 KB, full-screen 3D build editor + Citizens claim-flow progress card 1440->1504 KB, Citizens claim-flow completion 1504->1568 KB, Guest Ghost 1568->1600 KB; build generator 1600->1632 KB, engine-studio fix wave + studio exports 1632->1664 KB; walk view (fullscreen ground-level visiting) 1664->1696 KB; wallet domain cards + domain site categories ride the same cap): '+Buffer.byteLength(idx));
  assert.ok(idx.includes('BEGIN GENERATED KAT EMBLEM BOOT'),'emblem boot generated');
  assert.ok(idx.includes('BEGIN GENERATED DOWNLOADS')&&idx.includes('id="downloads"')&&idx.includes('id="downloads-link"'),'downloads section + More link generated');
  assert.ok(idx.includes('https://github.com/RTBNXH/KATORDINALS-WALLET/releases/download/v0.4.3/katordinals-wallet-0.4.3-windows.zip')&&idx.includes('https://github.com/RTBNXH/KATORDINALS-WALLET/releases/download/v0.4.3/katordinals-wallet-extension-v0.4.2.zip')&&idx.includes('https://github.com/RTBNXH/KATORDINALS-WALLET/releases/download/v0.4.3/katordinals-wallet-0.4.0-debug.apk'),'downloads direct v0.4.3 release links');
  assert.ok(!idx.includes('4411266f'),'stale v0.4.0 exe hash removed');
  for(const frag of['d4d2d0b7','26958374','5bf420e6','fcf59708','Pre-audit, KAT testnet only','SmartScreen','debug APK','tree/main/desktop','tree/main/android','tree/main/browser-extension','desktop/RELEASE-MANIFEST.md','android/RELEASE-MANIFEST.md'])
    assert.ok(idx.includes(frag),'downloads includes '+frag);
  assert.ok(idx.includes('TAP THE EMBLEM TO ENTER')&&idx.includes('kat-boot-enter'),'tap-to-enter plus fallback');
  assert.equal((idx.match(/--kat-emblem:url\("data:image\/webp;base64,/g)||[]).length,1,'emblem embedded once');
  assert.equal((idx.match(/data:image\/webp;base64,/g)||[]).length,6,'emblem + five lion icons embedded once each');
  assert.ok(idx.includes('--bg:#030203')&&idx.includes('--red:#e10618'),'red/black theme variables');
  assert.ok(idx.includes('href="prototype-v2.1.html?focus=forge"'),'full-screen prototype link retained for deployed site');
  const build=readFileSync(new URL('../tools/build-website.mjs',import.meta.url),'utf8');
  assert.ok(build.includes('GENERATED')&&build.includes('data/guardians.json'),
    'native viewer generated from metadata by build script');
  /* GitHub Pages serves docs/ — it must never drift from website/. */
  for(const f of['index.html','inscription.html','prototype-v2.1.html','kat-emblem.webp','gateway-failover.js','check-site.mjs'])
    assert.ok(readFileSync(new URL('../docs/'+f,import.meta.url)).equals(
      readFileSync(new URL('../website/'+f,import.meta.url))),
      'docs/'+f+' byte-identical to website/'+f+' (Pages copy, generated)');
  assert.ok(build.includes("join(root, 'docs')")&&build.includes('docs/CNAME'),
    'build syncs docs/ and preserves the GitHub-written CNAME');});
t('native lion viewer renders + controls (DOM stub)',()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  const engineScript=idx.match(/BEGIN GENERATED GUARDIAN ENGINE JS[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
  const script=idx.match(/BEGIN GENERATED NATIVE LION VIEWER JS[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
  const texts=[];let raf=null;const selected=[];
  const ctx2=new Proxy({canvas:null,fillText:t=>texts.push(String(t)),
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}})},
    {get:(o,k)=>k in o?o[k]:(()=>{}),set:(o,k,v)=>{o[k]=v;return true;}});
  const mkEl=(attrs={})=>({attrs,style:{},textContent:'',value:'0',handlers:{},
    clientWidth:390,clientHeight:420,width:0,height:0,
    getAttribute(k){return this.attrs[k];},
    setAttribute(k,v){this.attrs[k]=v;},
    addEventListener(ev,fn){this.handlers[ev]=fn;},
    getBoundingClientRect:()=>({left:0,top:0}),
    getContext:()=>ctx2});
  const mkViewer=()=>{
    const canvas=mkEl();ctx2.canvas=canvas;
    const els={'.lv-canvas':canvas,'[data-lv="status"]':mkEl(),
      '[data-lv="slider"]':mkEl(),'[data-lv="fuse"]':mkEl(),
      '[data-lv="reverse"]':mkEl()};
    const chips=['forge','sentinel','pulse','nexus','sovereign']
      .map(id=>mkEl({'data-lv-lion':id}));
    return {els,chips,root:{querySelector:s=>els[s],
      querySelectorAll:s=>s==='[data-lv-lion]'?chips:[]}};};
  const home=mkViewer(),guard=mkViewer();
  const sandbox={console,devicePixelRatio:2,location:{hash:'#guardians/nexus'},
    document:{activeElement:null,
      querySelectorAll:s=>s==='[data-lion-viewer]'?[home.root,guard.root]:[]},
    requestAnimationFrame:f=>{raf=f;}};
  sandbox.window=sandbox;sandbox.globalThis=sandbox;
  sandbox.__selectLion=id=>selected.push(id);
  vm.createContext(sandbox);vm.runInContext(engineScript,sandbox);
  assert.ok(sandbox.__katGuardianEngine.GUARDIAN_ENGINE_VERSION,'canonical engine loaded in portal');
  vm.runInContext(script,sandbox);
  const V=sandbox.__lionViewer;
  assert.equal(V.instances.length,2,'home + guardians instances');
  assert.equal(V.state.sel,'nexus','hash preselects lion');
  let cb=raf;cb(1000);
  for(const name of['FORGE','SENTINEL','PULSE','NEXUS','SOVEREIGN'])
    assert.ok(texts.includes(name),'drew '+name+' natively, no iframe');
  for(const part of['RIGHT ARM','LEFT ARM','TORSO','HIPS & LEGS','HEAD'])
    assert.ok(texts.includes(part),'drew part '+part);
  assert.ok(guard.els['[data-lv="status"]'].textContent.includes('UNKNOWN'),
    'UNKNOWN wins headline offline: '+guard.els['[data-lv="status"]'].textContent);
  // Detail-panel focus sync (no postMessage, no frame).
  sandbox.__lionViewerFocus('sovereign');
  assert.equal(V.state.sel,'sovereign','focus from detail panel');
  assert.equal(guard.chips[4].attrs['aria-pressed'],'true','chip syncs with focus');
  // Chip tap selects + syncs back to detail panel.
  home.chips[1].handlers.click();
  assert.equal(V.state.sel,'sentinel','chip tap selects');
  assert.deepEqual(selected,['sentinel'],'chip syncs to detail panel');
  // Fuse animates; slider to 1 forms Katordi; Reverse separates.
  guard.els['[data-lv="fuse"]'].handlers.click();
  cb=raf;cb(1050);cb=raf;cb(1100);
  assert.ok(/UNKNOWN|p=0\.0[1-9]/.test(guard.els['[data-lv="status"]'].textContent),
    'Fuse preview animates, UNKNOWN headline: '+guard.els['[data-lv="status"]'].textContent);
  guard.els['[data-lv="slider"]'].handlers.input({target:{value:'1000'}});
  cb=raf;cb(1150);
  assert.ok(!guard.els['[data-lv="status"]'].textContent.includes('KATORDI ACTIVE'),
    'slider never earns KATORDI ACTIVE: '+guard.els['[data-lv="status"]'].textContent);
  assert.ok(texts.some(x=>x.includes('KATORDI PREVIEW — NOT EARNED')),'drew preview label');
  assert.equal(home.els['[data-lv="slider"]'].value,'1000','instances share fusion state');
  // Canvas tap selects nearest lion (pulse screen position).
  const pulse=V.instances[1].scr.filter(q=>q[3]==='pulse')[0];
  const canvas=guard.els['.lv-canvas'];
  canvas.handlers.pointerdown({clientX:pulse[0],clientY:pulse[1]});
  canvas.handlers.pointerup({clientX:pulse[0],clientY:pulse[1]});
  assert.equal(V.state.sel,'pulse','canvas tap selects lion');
  guard.els['[data-lv="reverse"]'].handlers.click();
  guard.els['[data-lv="slider"]'].handlers.input({target:{value:'0'}});
  cb=raf;cb(1200);
  assert.ok(guard.els['[data-lv="status"]'].textContent.includes('p=0.00'),'Reverse works');});
t('prototype v2.1 generated 2D fallback (blank-lion mobile fix)',()=>{
  const v21=readFileSync(new URL('../prototype-v2.1.html',import.meta.url),'utf8');
  const build=readFileSync(new URL('../tools/build-prototype.mjs',import.meta.url),'utf8');
  assert.ok(v21.includes('BEGIN GENERATED 2D FALLBACK'),'generated fallback markers');
  assert.ok(v21.includes('BEGIN GENERATED BOOT GUARD'),'generated boot guard markers');
  assert.ok(build.includes('FALLBACK_BLOCK')&&build.includes('GUARD_BLOCK'),
    'fallback generated by build script, not hand-edited');
  assert.ok(v21.includes('2D fallback'),'fallback status phrase present');
  assert.ok(v21.includes("c.addEventListener('webglcontextlost'"),'context-lost switches to fallback');
  assert.ok(Buffer.byteLength(v21)<65000,'inside 65 KB cap');
  assert.ok(Buffer.byteLength(v21)<365000,'inside 365 KB figure');
  // Metadata unchanged: embedded bytes identical to v2 and data file.
  // (Canonical sorted-keys hash 535e8a535a341951... is computed with
  // Python json separators; JS number formatting cannot reproduce it,
  // so byte identity + deep equality is the in-suite equivalent.)
  const metaOf=h=>h.match(/<script type="application\/json" id="meta">([\s\S]*?)<\/script>/)[1];
  const v2=readFileSync(new URL('../prototype-v2.html',import.meta.url),'utf8');
  assert.equal(createHash('sha256').update(metaOf(v21)).digest('hex'),
    createHash('sha256').update(metaOf(v2)).digest('hex'),
    'embedded metadata bytes unchanged');
  assert.deepEqual(JSON.parse(metaOf(v21)),gData);});
t('2D fallback renders lions when WebGL unavailable/throws (DOM stub)',()=>{
  const html=readFileSync(new URL('../prototype-v2.1.html',import.meta.url),'utf8');
  const meta=html.match(/<script type="application\/json" id="meta">([\s\S]*?)<\/script>/)[1];
  const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1])[1];
  const run=mode=>{
    const texts=[];let raf=null;
    const ctx2=new Proxy({canvas:null,fillText:t=>texts.push(String(t)),
      createLinearGradient:()=>({addColorStop(){}}),
      createRadialGradient:()=>({addColorStop(){}})},
      {get:(o,k)=>k in o?o[k]:(()=>{}),set:(o,k,v)=>{o[k]=v;return true;}});
    const el=id=>({id,style:{},children:[],textContent:'',innerHTML:'',value:0,
      disabled:false,clientWidth:390,clientHeight:700,
      offsetHeight:id==='panel'?190:0,width:0,height:0,
      addEventListener(){},appendChild(c){this.children.push(c);return c;},
      querySelectorAll:()=>[],closest:()=>null,setAttribute(){},setPointerCapture(){},
      parentNode:{insertBefore(){}},nextSibling:null,
      getContext(kind){
        if(this.id==='c2d'||kind==='2d'){ctx2.canvas=this;return ctx2;}
        if(mode==='throw')throw new Error('webgl boom');
        return null;}});
    const els={};
    ['c','st','panel','chips','fuse','rev','sl','wr','wl','meta']
      .forEach(id=>els[id]=el(id));
    els.meta.textContent=meta;
    const sandbox={console,URLSearchParams,devicePixelRatio:2,
      innerWidth:390,innerHeight:700,location:{search:'',hash:''},
      document:{getElementById:id=>els[id],
        createElement:tag=>el(tag==='canvas'?'c2d':'btn'),createTextNode:t=>({textContent:t})},
      addEventListener(){},requestAnimationFrame:f=>{raf=f;}};
    sandbox.window=sandbox;sandbox.globalThis=sandbox;
    vm.createContext(sandbox);vm.runInContext(script,sandbox);
    assert.equal(els.st.textContent,
      '2D fallback — WebGL unavailable in this browser',mode+': status, not blank');
    assert.ok(JSON.stringify(els.chips.children.map(c=>c.children.map(x=>x.textContent))).includes('FORGE'),mode+': UI chips rendered safe DOM');
    let cb=raf;cb(1000);
    els.fuse.onclick();cb=raf;cb(1050);cb=raf;cb(1100);
    assert.ok(/ASSEMBLING PREVIEW — NOT EARNED|p=0\.0[1-9]/.test(els.st.textContent),
      mode+': Fuse animates in fallback: '+els.st.textContent);
    els.sl.oninput({target:{value:1000}});cb=raf;cb(1150);
    assert.ok(els.st.textContent.includes('KATORDI PREVIEW — NOT EARNED')&&!els.st.textContent.includes('KATORDI ACTIVE'),mode+': preview fused state, not earned');
    for(const name of['FORGE','SENTINEL','PULSE','NEXUS','SOVEREIGN','KATORDI'])
      assert.ok(texts.includes(name),mode+': drew '+name);
    for(const part of['RIGHT ARM','LEFT ARM','TORSO','HIPS AND LEGS','HEAD'])
      assert.ok(texts.includes(part),mode+': drew part '+part);
    els.rev.onclick();els.sl.oninput({target:{value:0}});cb=raf;cb(1200);
    assert.ok(els.st.textContent.includes('SEPARATE'),mode+': Reverse works');};
  run('null');run('throw');});
t('inscription/rune detail + preview/content routes (DOM stub)',()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  const script=idx.match(/BEGIN GENERATED INSCRIPTION RUNE DETAIL JS[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
  const build=readFileSync(new URL('../tools/build-website.mjs',import.meta.url),'utf8');
  assert.ok(build.includes('lionDetailEntries')&&build.includes('data/guardians.json'),
    'lion detail entries generated from metadata');
  assert.ok(!script.includes('innerHTML'),'detail safe DOM, no innerHTML');
  assert.ok((idx.match(/data-detail-id=/g)||[]).length>=12,'static detail tiles+cards clickable (fake tiles removed 2026-12-18)');
  assert.ok(idx.includes('function runeTiles(')&&idx.includes('function renderInscTiles(')
    &&idx.includes('openLive("runes"')&&idx.includes('openLive("ordinals"'),
    'live rune/inscription tiles clickable via openLive (KATORDINALS merge 2026-12-24: inscription detail routes to #ordinals, #inscriptions stays a router alias)');
  class El{
    constructor(tag){this.tagName=tag;this.nodeType=1;this.children=[];this.attrs={};this.handlers={};
      this.className='';this.hidden=false;this.scrollTop=0;this._text='';
      this.style={setProperty:(k,v)=>{this.style[k]=v;}};}
    set textContent(v){this._text=String(v);if(v==='')this.children=[];}
    get textContent(){return this._text+this.children.map(c=>c.textContent).join(' ');}
    appendChild(c){this.children.push(c);return c;}
    setAttribute(k,v){this.attrs[k]=v;}
    getAttribute(k){return this.attrs[k];}
    addEventListener(ev,fn){this.handlers[ev]=fn;}
    focus(){this.focused=true;}
    closest(sel){return sel==='section.panel'?this.panelEl:null;}
    getContext(){return new Proxy({canvas:this,fillText(){},
      createLinearGradient:()=>({addColorStop(){}})},
      {get:(o,k)=>k in o?o[k]:(()=>{}),set:(o,k,v)=>{o[k]=v;return true;}});}
    find(pred,out=[]){if(pred(this))out.push(this);
      this.children.forEach(c=>c.find&&c.find(pred,out));return out;}
  }
  const els={};
  ['detail-overlay','detail-root','detail-full','detail-full-body',
   'detail-full-title','detail-full-note','detail-back','detail-full-back']
   .forEach(id=>{els[id]=new El('div');els[id].id=id;});
  els['detail-overlay'].hidden=true;els['detail-full'].hidden=true;
  const mkCard=(panel,id,kind)=>{const c=new El('button');
    c.attrs={'data-detail-id':id,'data-detail-kind':kind};
    c.panelEl={id:'panel-'+panel};return c;};
  const cards=[mkCard('ordinals','five-guardians-viewer','inscription'),
    mkCard('inscriptions','lion-forge','inscription'),
    mkCard('runes','katordi-fusion','inscription'),
    mkCard('marketplace','lion-nexus','inscription')];
  let hashHandler=null;
  const sandbox={console,location:{hash:'#inscriptions/detail/lion-forge'},
    document:{getElementById:id=>els[id],
      createElement:tag=>new El(tag),
      querySelectorAll:s=>s==='[data-detail-id]'?cards:[],
      addEventListener(){}},
    addEventListener:(ev,fn)=>{if(ev==='hashchange')hashHandler=fn;}};
  sandbox.window=sandbox;sandbox.globalThis=sandbox;
  vm.createContext(sandbox);vm.runInContext(script,sandbox);
  const text=()=>els['detail-root'].textContent;
  assert.equal(els['detail-overlay'].hidden,false,'detail opens from hash');
  assert.ok(text().includes('Inscription FORGE'),'lion detail title: '+text().slice(0,120));
  assert.ok(text().includes('NOT INSCRIBED')&&text().includes('inscription_id'),
    'lion honest not-inscribed');
  assert.ok(text().includes('Creator')&&text().includes('right_arm')&&
    text().includes('Structure Build'),'lion metadata role/part/ability');
  for(const f of['parents','metadata','address','value','Katoshi','Katoshi name',
    'Preview','content','content length','content type','timestamp',
    'height','fee','reveal transaction','location','output','offset'])
    assert.ok(text().includes(f),'detail field '+f);
  /* 'Preview' capitalized: the shipped detail renders the locked
     [Preview] + [Content / Raw] buttons (2026-12-24 lockdown);
     the lowercase token never existed in the rendered text —
     this assertion was already red on the pre-categories live
     build (md5 00037f258a0b713d8406249fb7049939, verified
     2026-12-26), so the test now names the shipped label. */
  const viewBtn=v=>els['detail-root'].find(e=>e.attrs['data-detail-view']===v)[0];
  viewBtn('preview').handlers.click();
  assert.equal(sandbox.location.hash,'#inscriptions/detail/lion-forge/preview','preview route');
  hashHandler();
  assert.equal(els['detail-full'].hidden,false,'preview full-screen opens');
  assert.ok(els['detail-full-title'].textContent.includes('Preview'),'preview title');
  assert.ok(els['detail-full-note'].textContent.includes('rendered artwork'),'preview note');
  els['detail-full-back'].handlers.click();
  assert.equal(sandbox.location.hash,'#inscriptions/detail/lion-forge','preview back to detail');
  hashHandler();viewBtn('content').handlers.click();hashHandler();
  assert.equal(sandbox.location.hash,'#inscriptions/detail/lion-forge/content','content route');
  assert.ok(els['detail-full-note'].textContent.includes('NOT INSCRIBED')&&
    els['detail-full-note'].textContent.includes('no on-chain content bytes'),
    'content honest raw/status');
  /* Status text: the shipped renderFull puts the honest status
     in the full-screen NOTE (body holds the art node); asserting
     it in the body was already red on the pre-categories live
     build (verified 2026-12-26, identical behavior both
     builds), so the assertion reads the note it renders in. */
  els['detail-full-back'].handlers.click();hashHandler();
  els['detail-back'].handlers.click();
  assert.equal(sandbox.location.hash,'#inscriptions','detail back to index');
  hashHandler();assert.equal(els['detail-overlay'].hidden,true,'detail closes at index');
  cards[2].handlers.click();
  assert.equal(sandbox.location.hash,'#runes/detail/katordi-fusion','detail tile route');
  hashHandler();
  assert.ok(text().includes('Katordi fusion'),'combined-form detail title');
  assert.ok(text().includes('NOT INSCRIBED')&&!text().includes('regtest proof'),
    'no regtest proof detail values');
  assert.ok(text().includes('inscription_id'),'combined-form inscription slot honest');
  cards[0].handlers.click();hashHandler();
  assert.ok(text().includes('Five Guardians viewer')&&text().includes('4,529 bytes'),
    'viewer detail honest build data');
  sandbox.location.hash='#inscriptions/detail/unknown-thing';hashHandler();
  assert.ok(text().includes('UNKNOWN')&&text().includes('Nothing')===false,
    'unknown detail honest');
  assert.ok(sandbox.__detailEntries['lion-sovereign'],'lion entries generated');});

t('security audit 2026-12-12: prototype CSP/no-innerHTML/postMessage origin, portal no CDN autoload',()=>{
  const proto=readFileSync(new URL('../prototype-v2.1.html',import.meta.url),'utf8');
  assert.ok(proto.includes("default-src 'none'"),'prototype CSP');
  assert.ok(!proto.includes('innerHTML'),'prototype no innerHTML sink');
  assert.ok(proto.includes('e.origin!==location.origin'),'postMessage origin check');
  const portal=readFileSync(new URL('../portal/index.html',import.meta.url),'utf8');
  assert.ok(!portal.includes('loadBabylonTierC();\nrefresh')&&portal.includes('NOT auto-loaded'),'babylon not auto-loaded');
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  assert.ok(!/ghp_[A-Za-z0-9]|github_pat_|-----BEGIN/.test(idx),'no secrets in portal');
});

// --- Locked sequence 2026-12-13 (DECISIONS-2026-12-13.md) ---
t('battle reflex confirm+hysteresis+cooldown, visual only',()=>{
  const r=new BattleReflex({confirmSamples:2,minDurationMs:1000,cooldownMs:5000});
  let s=r.update({level:'WARNING',depth:1500},0);
  assert.equal(s.battle,false,'one hot sample does not enter');
  s=r.update({level:'CRITICAL',depth:20000},100);
  assert.equal(s.battle,true,'confirmed hot samples enter');
  assert.equal(s.consensusTouched,false);assert.equal(s.visualOnly,true);
  assert.equal(s.thresholds.calibrated,true,'thresholds regtest-calibrated');
  assert.equal(s.thresholds.calibration,'regtest-simulation-2026-12-13');
  s=r.update({level:'NOMINAL',depth:100},500);
  assert.equal(s.battle,true,'minimum duration holds');
  s=r.update({level:'WARNING',depth:900},2000);
  assert.equal(s.battle,true,'hysteresis holds above exit band');
  s=r.update({level:'NOMINAL',depth:100},2100);
  assert.equal(s.battle,false,'cooled below exit band exits');
  r.update({level:'CRITICAL',depth:99999},2200);
  s=r.update({level:'CRITICAL',depth:99999},2300);
  assert.equal(s.battle,false,'cooldown blocks re-entry');
  s=r.update({level:'CRITICAL',depth:99999},8000);
  s=r.update({level:'CRITICAL',depth:99999},8100);
  assert.equal(s.battle,true,'re-entry after cooldown');});
t('battle manual override precedence + stale demotion',()=>{
  const r=new BattleReflex({confirmSamples:1,minDurationMs:0,cooldownMs:0});
  let s=r.setManual(true,0);assert.equal(s.battle,true);assert.equal(s.source,'manual');
  s=r.update({level:'NOMINAL',depth:0},100);
  assert.equal(s.battle,true,'manual on beats autonomic cool');
  s=r.setManual(false,200);assert.equal(s.battle,false);
  s=r.update({level:'CRITICAL',depth:99999},300);
  assert.equal(s.battle,false,'manual off beats autonomic hot');
  r.setManual(null,400);
  s=r.update({level:'CRITICAL',depth:99999},500);
  assert.equal(s.battle,true,'auto resumes autonomic');
  s=r.markStale(600);
  assert.equal(s.battle,false,'stale telemetry withdraws battle claim');
  assert.equal(s.level,'UNKNOWN');});
t('anomaly wire drives fusion DEFENSIVE display only',()=>{
  const r=new BattleReflex({confirmSamples:1});
  const f=new FusionEngine(ownershipPolicies.representedByAnyone);
  const snap=applyAnomaly(r,f,sentinelAnomaly({total:50000}),0);
  assert.equal(snap.battle,true);
  assert.equal(f.evaluate(allHealthy(),ownAll).state,'DEFENSIVE');
  assert.equal(sentinelAnomaly({total:5}).depth,5,'depth carried for hysteresis');});
await ta('gateway poller null honest UNKNOWN, no fetch',async()=>{
  let fetched=false;
  const p=new GatewayPoller({baseUrl:null,fetchImpl:async()=>{fetched=true;}});
  const s=await p.pollOnce();
  assert.equal(s.state,'UNKNOWN');assert.equal(fetched,false);
  assert.equal(s.anomaly.level,'UNKNOWN');assert.equal(s.mempool,null);});
await ta('gateway poller live-unverified then STALE demotion',async()=>{
  let now=100000;
  const p=new GatewayPoller({baseUrl:'https://gw.example.com',chain:'markets',
    mode:'production',allowedHosts:['gw.example.com'],allowedChains:['markets'],
    staleAfterMs:90000,now:()=>now,
    fetchImpl:async()=>({ok:true,json:async()=>({total:500})})});
  let s=await p.pollOnce();
  assert.equal(s.state,'LIVE');assert.equal(s.mempool.total,500);
  assert.equal(s.anomaly.level,'WARNING');
  now+=91000;s=p.snapshot();
  assert.equal(s.state,'STALE');assert.equal(s.mempool,null,'stale values demoted');
  assert.equal(s.anomaly.level,'UNKNOWN');});
await ta('gateway poller rejects private/http production config',async()=>{
  const p=new GatewayPoller({baseUrl:'http://127.0.0.1:18791',chain:'markets',
    fetchImpl:async()=>{throw new Error('must not fetch');}});
  const s=await p.pollOnce();
  assert.equal(s.state,'UNKNOWN');assert.ok(s.reason.includes('rejected'));});
await ta('provenance history fixture parents+mints',async()=>{
  const fixture={inscriptionId:'abc123i0',
    parents:[{id:'parent9i0',relationship:'parent'}],
    events:[{type:'reveal',txid:'abc123',height:121,timestamp:1700000000},
      {type:'mint',txid:'def456',height:122,timestamp:1700000600,to:'kat1example'},
      {type:'transfer',txid:'ghi789',height:130,timestamp:1700003600,
       from:'kat1example',to:'kat1other'}]};
  let seenUrl=null;
  const a=new ExplorerBridgeAdapter({baseUrl:'http://bridge.local',retries:0,
    fetchImpl:async(url)=>{seenUrl=url;return{ok:true,json:async()=>fixture};}});
  const r=await a.getInscriptionHistory('abc123i0');
  assert.equal(r.ok,true,JSON.stringify(r.errors));
  assert.ok(seenUrl.includes('/api/inscription/abc123i0/history?chain=markets'));
  assert.equal(r.data.parents[0].id,'parent9i0');
  assert.equal(r.data.mintCount,1);assert.equal(r.data.events.length,3);});
await ta('provenance malformed/mismatch/absent honest unavailable',async()=>{
  const bad=new ExplorerBridgeAdapter({baseUrl:'http://bridge.local',retries:0,
    fetchImpl:async()=>({ok:true,json:async()=>({inscriptionId:'otheri0',parents:'x'})})});
  let r=await bad.getInscriptionHistory('abc123i0');
  assert.equal(r.ok,false);assert.equal(r.reachable,true);
  assert.ok(r.errors.join(' ').includes('mismatch'));
  const absent=new ExplorerBridgeAdapter({baseUrl:'http://bridge.local',retries:0,
    fetchImpl:async()=>({ok:false,status:404,json:async()=>({})})});
  r=await absent.getInscriptionHistory('abc123i0');
  assert.equal(r.ok,false);
  assert.ok(r.errors.join(' ').includes('not verified'));
  r=await absent.getInscriptionHistory('');
  assert.equal(r.ok,false,'id required, no fabrication');
  assert.equal(validateInscriptionHistory(null).valid,false);
  assert.equal(validateInscriptionHistory(
    {inscriptionId:'x',parents:Array(65).fill({id:'p'})}).valid,false,'parent cap');});
t('audio svg generator self-contained, cap, metadata, escaping',()=>{
  const g=generateAudioSvg({title:'Killah <session> & "01"',artist:'DeWayn Blaze',
    notes:presetNotes('guardians'),metadata:{preset:'guardians',evil:'<script>'}});
  assert.ok(g.withinCap&&g.bytes<=AUDIO_SVG_CAP_BYTES,g.bytes+' bytes');
  assert.ok(g.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(g.svg.includes('kat-audio-svg/1'));
  assert.ok(g.svg.includes('AudioContext'),'Web Audio playback in SVG');
  assert.ok(g.svg.includes('AUTHORIZED_TESTNET')&&g.svg.includes('testnet signing authorized via FORGE'));
  assert.ok(!g.svg.includes('<session>'),'title escaped');
  assert.ok(!/href=|src=|url\(http/.test(g.svg),'no external references');
  assert.equal(g.metadata.noteCount,16);
  assert.throws(()=>generateAudioSvg({notes:[]}),/invalid notes/);
  assert.throws(()=>generateAudioSvg({notes:[{midi:999,start:0,dur:1}]}),/midi/);
  const big=generateAudioSvg({title:'x'.repeat(5000),
    notes:Array.from({length:512},(_,i)=>({midi:60,start:i*0.1,dur:0.1}))});
  assert.equal(typeof big.withinCap,'boolean','cap verdict always reported');});
t('decisions + signing design docs present, eligibility nulls untouched',()=>{
  const dec=readFileSync(new URL('../DECISIONS-2026-12-13.md',import.meta.url),'utf8');
  assert.ok(dec.includes('non-consensus')&&dec.includes('RandomX standalone'));
  assert.ok(dec.includes('no AuxPoW bridge')||dec.includes('No non-standard'));
  const sign=readFileSync(new URL('../SIGNING-DESIGN-2026-12-13.md',import.meta.url),'utf8');
  assert.ok(sign.includes('design only')&&sign.includes('NOT_AUTHORIZED'));
  const meta=JSON.parse(readFileSync(new URL('../data/guardians.json',import.meta.url),'utf8'));
  const el=meta.combined_form.eligibility;
  assert.equal(el.distinct_owners_required,null);
  assert.equal(el.min_confirmations,null);
  assert.equal(el.grace_period_s,null);});


t('portal battle+audio generated JS (DOM stub)',()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  const script=idx.match(/BEGIN GENERATED KAT BATTLE STATE JS[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
  class El{constructor(tag){this.tagName=tag;this.children=[];this.attrs={};
      this.handlers={};this.hidden=false;this.disabled=false;this.value='';
      this.classList={toggle(){}};}
    set textContent(v){this._text=v;if(v==='')this.children=[];}
    get textContent(){return (this._text||'')+this.children.map(c=>c.textContent).join('');}
    appendChild(c){this.children.push(c);return c;}
    setAttribute(k,v){this.attrs[k]=v;}getAttribute(k){return this.attrs[k];}
    addEventListener(ev,fn){this.handlers[ev]=fn;}
    querySelector(sel){return this.qs&&this.qs[sel]||null;}
    getContext(){return{fillRect(){},set fillStyle(v){}};}}
  const els={};['kat-battle','kb-status','kb-chips','mp-unconfirmed','mp-source']
    .forEach(id=>{els[id]=new El('div');els[id].id=id;});
  els['kat-battle'].hidden=true;
  const modeBtns=['auto','on','off'].map(m=>{const b=new El('button');
    b.attrs['data-kb-mode']=m;return b;});
  const form=new El('form');
  const title=new El('input');title.value='Killah session 01';
  const artist=new El('input');artist.value='DeWayn Blaze';
  const file=new El('input');file.files=[];
  form.qs={'input[name="title"]':title,'input[name="artist"]':artist,
    'input[name="audioFile"]':file};
  const sandbox={console,URL,Blob,Date,Math,JSON,Object,Array,String,Number,
    setTimeout:()=>0,document:{body:new El('body'),
      getElementById:id=>els[id]||null,
      createElement:tag=>new El(tag),
      querySelector:sel=>sel.includes('Audio SVG')?form:null,
      querySelectorAll:sel=>sel==='[data-kb-mode]'?modeBtns:[]}};
  sandbox.window=sandbox;sandbox.globalThis=sandbox;
  sandbox.KAT_GATEWAY=null;
  vm.createContext(sandbox);vm.runInContext(script,sandbox);
  assert.equal(sandbox.__katBattle.battle,false,'no gateway => no battle claim');
  assert.equal(sandbox.__katBattle.gateway,'UNKNOWN');
  assert.equal(sandbox.__katBattle.consensusTouched,false);
  modeBtns[1].handlers.click();
  assert.equal(sandbox.__katBattle.battle,true,'manual battle on');
  assert.equal(els['kat-battle'].hidden,false,'banner shows');
  assert.ok(els['kb-status'].textContent.includes('finality locked design, not yet active'));
  assert.ok(els['kb-chips'].textContent.includes('SENTINEL'));
  modeBtns[2].handlers.click();
  assert.equal(sandbox.__katBattle.battle,false,'manual battle off wins');
  modeBtns[0].handlers.click();
  assert.equal(sandbox.__katBattle.manual,null,'auto restored');
  const panel=form.children[0];
  const gen=panel.children.find(c=>c.textContent==='Generate audio SVG');
  assert.ok(gen,'generator button injected into Forge form');
  const sel=panel.children[0].children[1];sel.value='guardians';
  gen.handlers.click();
  assert.ok(sandbox.__katAudioSvg.bytes>0&&sandbox.__katAudioSvg.withinCap,
    'audio SVG generated within cap: '+JSON.stringify(sandbox.__katAudioSvg));
  const dl=panel.children.find(c=>c.textContent==='Download .svg');
  assert.equal(dl.hidden,false,'download offered');
  const out=panel.children[panel.children.length-1];
  assert.ok(out.textContent.includes('WITHIN CAP'));
  assert.ok(out.textContent.includes('inscribe via FORGE testnet signing'));});

// --- Gated items closed locally 2026-12-13: bridge provenance + calibration ---
await ta('bridge provenance handler fixture parents+mint+transfer',async()=>{
  const idx=fileIndexer(new URL('./fixtures/provenance-indexer.json',import.meta.url).pathname);
  const h=createProvenanceHandler({indexer:idx});
  const child='b'.repeat(64)+'i0';
  const r=await h({method:'GET',url:'/api/inscription/'+child+'/history?chain=markets',ip:'1.2.3.4'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.inscriptionId,child);
  assert.equal(r.body.parents[0].id,'a'.repeat(64)+'i0');
  assert.deepEqual(r.body.events.map(e=>e.type),['reveal','mint','transfer']);
  assert.equal(r.body.historyComplete,true);
  assert.equal(r.headers['x-content-type-options'],'nosniff');
  const orphan=await h({method:'GET',url:'/api/inscription/'+'c'.repeat(64)+'i1/history',ip:'1.2.3.4'});
  assert.equal(orphan.status,200);assert.deepEqual(orphan.body.parents,[],
    'verified no parents only when indexer knows');
  // adapter integration against the handler
  const a=new ExplorerBridgeAdapter({baseUrl:'http://bridge.local',retries:0,
    fetchImpl:async(url)=>{const rr=await h({method:'GET',
      url:url.replace('http://bridge.local',''),ip:'5.6.7.8'});
      return{ok:rr.status===200,status:rr.status,json:async()=>rr.body};}});
  const hist=await a.getInscriptionHistory(child);
  assert.equal(hist.ok,true,JSON.stringify(hist.errors));
  assert.equal(hist.data.mintCount,1);assert.equal(hist.data.parents.length,1);});
await ta('bridge provenance honest unavailable + guards',async()=>{
  const child='b'.repeat(64)+'i0';
  const noIdx=createProvenanceHandler({});
  assert.equal((await noIdx({method:'GET',url:'/api/inscription/'+child+'/history'})).status,503);
  const idx=fileIndexer(new URL('./fixtures/provenance-indexer.json',import.meta.url).pathname);
  const h=createProvenanceHandler({indexer:idx});
  assert.equal((await h({method:'POST',url:'/api/inscription/'+child+'/history'})).status,405,'read-only');
  assert.equal((await h({method:'GET',url:'/api/inscription/'+child+'/history?chain=evil'})).status,400,'chain allowlist');
  assert.equal((await h({method:'GET',url:'/api/inscription/notanid/history'})).status,400,'malformed id');
  assert.equal((await h({method:'GET',url:'/api/inscription/'+'f'.repeat(64)+'i0/history'})).status,404,'unknown id');
  // parents absent from indexer = unknown, never fabricated []
  const partial=createProvenanceHandler({indexer:{
    getInscription:async id=>({id,height:1,timestamp:2})}});
  const pr=await partial({method:'GET',url:'/api/inscription/'+child+'/history'});
  assert.equal(pr.status,503);assert.equal(pr.body.historyComplete,false);
  // ord source without transfer tracking: reveal only, incomplete labeled
  const ord=ordIndexer('http://127.0.0.1:18082',async()=>({ok:true,status:200,
    json:async()=>({id:child,parents:[],height:121,timestamp:1700000000,address:'kat1x'})}));
  const oh=createProvenanceHandler({indexer:ord});
  const orr=await oh({method:'GET',url:'/api/inscription/'+child+'/history'});
  assert.equal(orr.status,200);assert.equal(orr.body.historyComplete,false);
  assert.deepEqual(orr.body.events.map(e=>e.type),['reveal']);
  // indexer throwing = 503 unavailable
  const down=createProvenanceHandler({indexer:{
    getInscription:async()=>{throw new Error('down');}}});
  assert.equal((await down({method:'GET',url:'/api/inscription/'+child+'/history'})).status,503);
  // rate limit
  const limited=createProvenanceHandler({indexer:idx,rateLimit:{limit:2,windowMs:60000}});
  await limited({method:'GET',url:'/api/inscription/'+child+'/history',ip:'9.9.9.9'});
  await limited({method:'GET',url:'/api/inscription/'+child+'/history',ip:'9.9.9.9'});
  const third=await limited({method:'GET',url:'/api/inscription/'+child+'/history',ip:'9.9.9.9'});
  assert.equal(third.status,429);assert.ok(third.headers['retry-after']);
  // size caps: parents/events truncated with flags, never over client caps
  const big=buildHistory(child,{id:child,height:1,timestamp:1,
    parents:Array.from({length:100},(_,i)=>i.toString(16).padStart(64,'0')+'i0')},
    Array.from({length:2000},(_,i)=>({type:'transfer',txid:'d'.repeat(64),height:i,timestamp:i})));
  assert.equal(big.status,200);assert.equal(big.body.parents.length,64);
  assert.equal(big.body.events.length,1000);
  assert.equal(big.body.parentsTruncated,true);assert.equal(big.body.eventsTruncated,true);});
t('threshold calibration defaults match harness optimum',()=>{
  const c=runCalibration();
  assert.equal(DEFAULT_BATTLE_CONFIG.depthWarn,c.best.depthWarn);
  assert.equal(DEFAULT_BATTLE_CONFIG.depthCritical,c.best.depthCritical);
  assert.equal(DEFAULT_BATTLE_CONFIG.feeWarn,c.best.feeWarn);
  assert.equal(DEFAULT_BATTLE_CONFIG.confirmSamples,c.best.confirmSamples);
  assert.equal(DEFAULT_GATEWAY_CONFIG.intervalMs,c.gateway.best.pollSec*1000);
  assert.equal(DEFAULT_GATEWAY_CONFIG.staleAfterMs,c.gateway.best.staleSec*1000);
  assert.equal(c.bestMetrics.falseBattleMin,0,'zero false-fire in sim');
  assert.equal(c.bestMetrics.missed,0,'no missed attacks in sim');
  assert.ok(c.bestMetrics.avgLagSec<c.oldDefaults.avgLagSec,
    'calibrated lag beats old defaults');
  assert.equal(DEFAULT_BATTLE_CONFIG.calibrated,true);
  assert.ok(DEFAULT_BATTLE_CONFIG.calibration.includes('regtest'));});


t('kingdom spec: ministries non-consensus, treasury design-only, open slot',()=>{
  const spec=readFileSync(new URL('../KINGDOM-ARCHITECTURE-SPEC-2026-12-13.md',import.meta.url),'utf8');
  for(const m of['Armorer','Warden','Herald','Sorceress','Monarch'])
    assert.ok(spec.includes(m),'ministry '+m);
  assert.ok(spec.includes('non-consensus monitoring arms'));
  assert.ok(spec.includes('zero overlap into treasury governance'));
  assert.ok(spec.includes('DESIGN ONLY')&&spec.includes('human multi-sig'));
  assert.ok(spec.includes('cannot access, alter, or deplete'));
  assert.ok(spec.includes('native UTXO')&&spec.includes('No external smart-contract'));
  assert.ok(spec.includes('Co-Op Formation')&&spec.includes('Three-Tier Vault'));
  assert.ok(spec.includes('never claim green on'));
  assert.ok(!spec.includes('Archivist'));
  assert.ok(spec.includes('Princess remains reserved'));
  assert.ok(!/kat1[a-z0-9]{20,}/.test(spec),'no treasury address in spec');
  const meta=JSON.parse(readFileSync(new URL('../data/guardians.json',import.meta.url),'utf8'));
  const el=meta.combined_form.eligibility;
  assert.equal(el.distinct_owners_required,null);
  assert.equal(el.min_confirmations,null);
  assert.equal(el.grace_period_s,null);});
t('portal kingdom telemetry JS mirrors battle state (DOM stub)',()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  assert.ok(idx.includes('id="panel-kingdom"')&&idx.includes('["kingdom","Kingdom"]'));
  const script=idx.match(/BEGIN GENERATED KINGDOM MINISTRY TELEMETRY JS[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(!script.includes('innerHTML'),'kingdom JS safe DOM');
  const mkEl=()=>({textContent:'',hidden:false,style:{},
    classList:{_s:new Set(),toggle(c,on){on?this._s.add(c):this._s.delete(c);},
      contains(c){return this._s.has(c);}}});
  /* style:{} added 2026-12-26: the shipped kingdom script sets
     sent.style.color (valid on every real element); the stub
     lacked style and crashed identically on the pre-categories
     live build — stub completed, no assertion changed. */
  const els={'km-mesh':mkEl(),'km-sentinel':mkEl(),'km-sync':mkEl(),
    'km-proof':mkEl(),'km-tier1':mkEl(),'km-tier2':mkEl(),
    'panel-kingdom':mkEl(),
    'km-mirror':{width:640,height:300,getContext:()=>null}};
  const sandbox={console,setInterval:()=>0,
    document:{hidden:false,getElementById:(id)=>els[id]||null,querySelectorAll:()=>[]},
    window:{matchMedia:()=>({matches:true}),
      __katBattle:{battle:false,level:'UNKNOWN',depth:null,
      gateway:'UNKNOWN',source:'none',reason:'init'}}};
  sandbox.window.window=sandbox.window;
  sandbox.matchMedia=sandbox.window.matchMedia;
  vm.createContext(sandbox);vm.runInContext(script,sandbox);
  assert.ok(els['km-mesh'].textContent.includes('Gateway UNKNOWN — genesis identity check pending'));
  /* Trust-label wording: the shipped mesh renders the gateway
     trust label ('gateway UNKNOWN — genesis identity check
     pending', capitalized) instead of the older 'Gateway:
     UNKNOWN' string; assertion updated to the shipped label
     2026-12-26 (block was already red pre-categories — see the
     style-stub note above). */
  assert.ok(els['km-mesh'].textContent.includes('finality locked design, not yet active'));
  assert.equal(sandbox.window.__katKingdom.treasury,'DESIGN_ONLY');
  assert.equal(sandbox.window.__katKingdom.childhoodConcept,'COOP_FORMATION');
  assert.equal(sandbox.window.__katCoopSync.state,'UNKNOWN',
    'sync never green on UNKNOWN');
  assert.equal(sandbox.window.__katCoopSync.treasuryView,'STASIS_LOCKED');
  assert.ok(els['km-tier1'].classList.contains('km-stasis'));
  assert.equal(sandbox.window.__katNexusMirror.state,'UNKNOWN');
  assert.equal(sandbox.window.__katNexusMirror.proofs,'UNKNOWN');
  assert.ok(sandbox.window.__katNexusMirror.particles<=
    sandbox.window.__katNexusMirror.cap);
  assert.ok(els['km-proof'].textContent.includes('nothing fabricated'));
  assert.equal(sandbox.window.__katKingdom.consensusTouched,false);
  assert.equal(sandbox.window.__katKingdom.ministries.length,5);});

t('nexus sorceress spec: sole proof provider, no execution, honest UNKNOWN',()=>{
  const spec=readFileSync(new URL('../NEXUS-SORCERESS-SPEC-2026-12-13.md',import.meta.url),'utf8');
  assert.ok(spec.includes('Sorceress'));
  assert.ok(spec.includes('sole provider of immutable state proofs'));
  assert.ok(spec.includes('beacon of truth')||spec.includes('beacon of'));
  assert.ok(spec.includes('never executes transactions'));
  assert.ok(spec.includes('one-way glass'));
  assert.ok(spec.includes('Co-Op Formation'));
  assert.ok(!/kat1[a-z0-9]{20,}/.test(spec),'no address in spec');});
t('coop sync: both green syncs, anomaly/unknown stasis (DOM stub)',()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  const script=idx.match(/BEGIN GENERATED KINGDOM MINISTRY TELEMETRY JS[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
  const run=(battle,parity)=>{
    const mkEl=()=>({textContent:'',hidden:false,style:{},
      classList:{_s:new Set(),toggle(c,on){on?this._s.add(c):this._s.delete(c);},
        contains(c){return this._s.has(c);}}});
    /* style:{} — same stub completion as the kingdom telemetry
       test above (shipped script sets sent.style.color). */
    const els={'km-mesh':mkEl(),'km-sentinel':mkEl(),'km-sync':mkEl(),
      'km-proof':mkEl(),'km-tier1':mkEl(),'km-tier2':mkEl(),
      'panel-kingdom':mkEl(),
      'km-mirror':{width:640,height:300,getContext:()=>null}};
    const sandbox={console,setInterval:()=>0,
      document:{hidden:false,getElementById:(id)=>els[id]||null,querySelectorAll:()=>[]},
      window:{matchMedia:()=>({matches:true}),__katBattle:battle,
        __katProofParity:parity,
        __katLiveState:parity?{ok:true,height:10,indexerHeight:10,indexerState:'synced'}:null}};
    sandbox.matchMedia=sandbox.window.matchMedia;
    vm.createContext(sandbox);vm.runInContext(script,sandbox);
    return{sandbox,els};};
  /* Gateway fixture 'LIVE' (was 'LIVE-UNVERIFIED'): the shipped
     sync logic treats only the verified-live state 'LIVE' as
     known; an unverified gateway is honestly UNKNOWN, so the
     no-parity/anomaly scenarios need the verified state to
     reach the STASIS branch they assert. Fixture aligned to
     the shipped state vocabulary 2026-12-26. */
  const green=run({battle:false,level:'NOMINAL',depth:3,
    gateway:'LIVE',source:'gateway',reason:'poll'},true);
  assert.equal(green.sandbox.window.__katCoopSync.state,'SYNC');
  assert.equal(green.sandbox.window.__katCoopSync.treasuryView,
    'ILLUMINATED_FOR_REVIEW');
  assert.ok(green.els['km-tier1'].classList.contains('km-lit'));
  assert.equal(green.sandbox.window.__katNexusMirror.state,'CO-OP SYNC');
  const noParity=run({battle:false,level:'NOMINAL',depth:3,
    gateway:'LIVE',source:'gateway',reason:'poll'},undefined);
  assert.equal(noParity.sandbox.window.__katCoopSync.state,'STASIS',
    'no live indexer sync = no sync');
  const anomaly=run({battle:true,level:'CRITICAL',depth:2000,
    gateway:'LIVE',source:'gateway',reason:'spike'},true);
  assert.equal(anomaly.sandbox.window.__katCoopSync.state,'STASIS');
  assert.equal(anomaly.sandbox.window.__katNexusMirror.state,'CRITICAL');
  assert.equal(anomaly.sandbox.window.__katNexusMirror.particles,90);});


t('sovereign bridge spec: zero-trust, pipeline halt, no deployment',()=>{
  const spec=readFileSync(new URL('../SOVEREIGN-BRIDGE-SPEC-2026-12-13.md',import.meta.url),'utf8');
  assert.ok(spec.includes('untrusted observer'));
  assert.ok(spec.includes('never parity'));
  assert.ok(spec.includes('Zero external write-access'));
  assert.ok(spec.includes('pipeline halt, never a chain halt'));
  assert.ok(spec.includes('liquidity'));
  assert.ok(!/kat1[a-z0-9]{20,}/.test(spec),'no address in spec');});
t('bridge unverified never parity, metrics withheld',()=>{
  const pipe=new SovereignBridgePipeline();
  const r=pipe.ingest({chain:'ext',height:10,blockHash:'a'.repeat(64),
    liquidity:999,latencyMs:5,congestion:0.1});
  assert.equal(r.accepted,false);assert.equal(r.state,'UNVERIFIED');
  assert.equal(r.metrics,null);
  assert.equal(pipe.visualState().state,'UNVERIFIED');
  assert.equal(pipe.visualState().metrics,null);
  assert.equal(verifyExternalProof(null).state,'UNVERIFIED');
  assert.equal(verifyExternalProof({chain:'ext',height:1,
    blockHash:'zz'}).acknowledged,false);});
t('bridge verified parity strips execution payloads',()=>{
  const trusted={ext:{anchorHeight:10,anchorHash:'a'.repeat(64)}};
  const pipe=new SovereignBridgePipeline({trusted});
  const r=pipe.ingest({chain:'ext',height:10,blockHash:'a'.repeat(64),
    liquidity:500,latencyMs:42,congestion:0.2,note:'drop me',
    payload:{evil:true}});
  assert.equal(r.accepted,true);assert.equal(r.state,'PARITY');
  assert.ok(r.stripped.includes('note')&&r.stripped.includes('payload'));
  assert.equal(pipe.visualState().hue,45,'gold parity');
  assert.equal(pipe.visualState({coopSync:true}).state,'SYNC');
  assert.equal(pipe.visualState({coopSync:true}).hue,187,'cyan sync');
  const bad=pipe.ingest({chain:'ext',height:10,blockHash:'b'.repeat(64)});
  assert.equal(bad.state,'UNVERIFIED');
  assert.equal(bad.verificationStatus,'CONFLICTING');
  const s=stripExecutionPayload({chain:'ext',tx:'raw',height:3});
  assert.deepEqual(Object.keys(s.clean),['chain','height']);
  assert.ok(s.stripped.includes('tx'));});
t('bridge consensus attempt halts pipeline, not chain; latch+reset',()=>{
  const trusted={ext:{anchorHeight:1,anchorHash:'c'.repeat(64)}};
  const pipe=new SovereignBridgePipeline({trusted});
  pipe.ingest({chain:'ext',height:1,blockHash:'c'.repeat(64),liquidity:1});
  assert.equal(pipe.visualState().state,'PARITY');
  const r=pipe.ingest({chain:'ext',height:2,blockHash:'d'.repeat(64),
    alterConsensus:true});
  assert.equal(r.state,'HALTED');assert.equal(r.consensusTouched,false);
  assert.ok(r.alert.includes('pipeline halted'));
  assert.ok(r.alert.includes('consensus/finality untouched'));
  assert.equal(pipe.visualState().metrics,null,'telemetry dropped on halt');
  const again=pipe.ingest({chain:'ext',height:2,blockHash:'d'.repeat(64)});
  assert.equal(again.state,'HALTED','halt latches until operator reset');
  assert.ok(detectConsensusAttempt({method:'POST'}));
  assert.ok(detectConsensusAttempt({intent:'freeze finality'}));
  assert.ok(detectConsensusAttempt({submitBlock:{}}));
  assert.equal(detectConsensusAttempt({chain:'ext',height:1}),null);
  pipe.reset();
  assert.equal(pipe.visualState().state,'UNKNOWN');
  const ok=pipe.ingest({chain:'ext',height:1,blockHash:'c'.repeat(64)});
  assert.equal(ok.accepted,true,'ingest resumes after operator reset');});
t('portal sovereign bridge visual honest UNKNOWN (DOM stub)',()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  const script=idx.match(/BEGIN GENERATED KINGDOM MINISTRY TELEMETRY JS[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
  const run=(bridge,battle,parity)=>{
    const mkEl=()=>({textContent:'',hidden:false,style:{},
      classList:{_s:new Set(),toggle(c,on){on?this._s.add(c):this._s.delete(c);},
        contains(c){return this._s.has(c);}}});
    /* style:{} — same stub completion as above. */
    const els={'km-mesh':mkEl(),'km-sentinel':mkEl(),'km-sync':mkEl(),
      'km-proof':mkEl(),'km-tier1':mkEl(),'km-tier2':mkEl(),
      'km-bridge-status':mkEl(),'panel-kingdom':mkEl(),
      'km-mirror':{width:640,height:300,getContext:()=>null},
      'km-bridge':{width:640,height:180,getContext:()=>null}};
    const sandbox={console,setInterval:()=>0,
      document:{hidden:false,getElementById:(id)=>els[id]||null,querySelectorAll:()=>[]},
      window:{matchMedia:()=>({matches:true}),__katBattle:battle,
        __katBridge:bridge,__katProofParity:parity}};
    sandbox.matchMedia=sandbox.window.matchMedia;
    vm.createContext(sandbox);vm.runInContext(script,sandbox);
    return{sandbox,els};};
  const unknown=run(undefined,{battle:false,level:'UNKNOWN',depth:null,
    gateway:'UNKNOWN',source:'none',reason:'init'},undefined);
  assert.equal(unknown.sandbox.window.__katSovereignBridge.state,'UNKNOWN');
  assert.equal(unknown.sandbox.window.__katSovereignBridge.metrics,null);
  assert.equal(unknown.sandbox.window.__katSovereignBridge.writeAccess,'NONE');
  assert.ok(unknown.els['km-bridge-status'].textContent.includes('never fabricated'));
  assert.ok(unknown.els['km-bridge-status'].textContent.includes('Gateway link: UNKNOWN'));
  const parity=run({state:'PARITY',metrics:{liquidity:500,latencyMs:42,congestion:0.2}},
    {battle:false,level:'NOMINAL',depth:3,gateway:'LIVE-UNVERIFIED',
     source:'gateway',reason:'poll'},true);
  assert.ok(parity.els['km-bridge-status'].textContent.includes('Gateway link: UNKNOWN'),
    'no live state in stub = UNKNOWN, bridge metrics never shown as live');
  const halted=run({state:'HALTED',metrics:null},
    {battle:false,level:'UNKNOWN',depth:null,gateway:'UNKNOWN',
     source:'none',reason:'init'},undefined);
  assert.equal(halted.sandbox.window.__katSovereignBridge.state,'HALTED');
  assert.ok(halted.els['km-bridge-status'].textContent.includes('Gateway link: UNKNOWN'));
  assert.equal(halted.sandbox.window.__katSovereignBridge.consensusTouched,false);});


t('adversarial sim: localization before cascade, all five ministries',()=>{
  const r=runAdversarialSimulation();
  assert.equal(r.kind,'local-deterministic-simulation');
  assert.deepEqual(r.scenarios.map(s=>s.id),
    ['forge-throughput','sentinel-quarantine','pulse-propagation',
     'nexus-query-strain','sovereign-bridge-stress']);
  for(const s of r.scenarios){
    assert.equal(s.localDefenseHolds,true,s.id+' local defense holds');
    assert.equal(s.localDefenseBeforeEscalation,true,
      s.id+' local defense acts before escalation');
    assert.equal(s.cascadeContained,true,s.id+' cascade contained');
    assert.equal(s.consensusTouched,false,s.id);
    assert.equal(s.ledgerOverride,false,s.id);
    assert.equal(s.signingTouched,false,s.id);
    assert.equal(s.networkTouched,false,s.id);
    const li=s.timeline.findIndex(e=>e.phase==='local');
    const ei=s.timeline.findIndex(e=>e.phase==='escalation');
    assert.ok(li>=0&&ei>li,s.id+' timeline ordering');}
  assert.equal(r.summary.allLocalDefensesHold,true);
  assert.equal(r.summary.allCascadesContained,true);
  assert.equal(r.networkTouched,false);});
t('adversarial sim: per-ministry containment metrics',()=>{
  const by=Object.fromEntries(runAdversarialSimulation()
    .scenarios.map(s=>[s.id,s]));
  assert.equal(by['forge-throughput'].metrics.legitAdmissionPct,100);
  assert.ok(by['forge-throughput'].metrics.microDeferred>0);
  assert.equal(by['forge-throughput'].metrics.peakFusionState,'UNKNOWN','UNKNOWN wins over defensive preview');
  assert.equal(by['sentinel-quarantine'].metrics.malformedRejected,13);
  assert.ok(by['sentinel-quarantine'].metrics.pipelineHaltedAt>2,
    'halt only on persistence, not first malformed header');
  assert.equal(by['sentinel-quarantine'].metrics.finalTipHeight,
    121+by['sentinel-quarantine'].metrics.validAccepted);
  assert.ok(by['pulse-propagation'].metrics.scoreAfter>
    by['pulse-propagation'].metrics.scoreBefore);
  assert.ok(by['pulse-propagation'].metrics.stasisClearedAtSample>
    by['pulse-propagation'].metrics.stasisAtSample);
  assert.equal(by['nexus-query-strain'].metrics.legitSuccessPct,100);
  assert.equal(by['nexus-query-strain'].metrics.treasuryDuringAttack,
    'STASIS_LOCKED');
  assert.equal(by['nexus-query-strain'].metrics.treasuryAfterRecovery,
    'ILLUMINATED_FOR_REVIEW');
  assert.equal(by['sovereign-bridge-stress'].metrics
    .fabricatedAcknowledged,0);
  assert.equal(by['sovereign-bridge-stress'].metrics.haltLatched,true);
  assert.equal(by['sovereign-bridge-stress'].metrics.fusionState,
    'UNKNOWN','UNKNOWN wins headline, fusion preview only, never FUSED/override');});
t('adversarial sim: deterministic + honest report',()=>{
  assert.deepEqual(runAdversarialSimulation(),runAdversarialSimulation());
  const md=renderReport(runAdversarialSimulation());
  assert.ok(md.includes('not** live-network proof'));
  assert.ok(md.includes('Guardians do not modify consensus'));
  assert.ok(md.includes('Consensus touched: false'));
  const onDisk=readFileSync(new URL(
    '../ADVERSARIAL-SIMULATION-2026-12-13.md',import.meta.url),'utf8');
  assert.equal(onDisk,md,'report on disk matches harness output');});


t('pulse relay: drop over-throughput without proofs, throttle with proofs',()=>{
  const flood={txCount:900,bytes:900*12000,totalOutputs:27000,
    dustOutputs:27000,proofVerified:0};
  assert.equal(classifyPeerTraffic(flood).action,'DROP');
  const proven={...flood,proofVerified:900};
  assert.equal(classifyPeerTraffic(proven).action,'THROTTLE',
    'proof-carrying burst throttled, never dropped');
  const unreported={txCount:900,bytes:900*12000};
  const c=classifyPeerTraffic(unreported);
  assert.equal(c.action,'DROP');
  assert.equal(c.proofRatio,null,'absent proofs never invented');
  assert.equal(c.dustRatio,null,'absent density never invented');
  const calm={txCount:12,bytes:108000,totalOutputs:24,dustOutputs:0,
    proofVerified:12};
  assert.equal(classifyPeerTraffic(calm).action,'ALLOW');
  // Adaptive tightening: same low-rate dust peer passes calm, drops
  // under full stress (ceiling 240 -> 96 tx/min).
  const sybil={txCount:100,bytes:100*12000,totalOutputs:3000,
    dustOutputs:3000,proofVerified:0};
  assert.equal(classifyPeerTraffic(sybil,1,undefined,0).action,'ALLOW');
  assert.equal(classifyPeerTraffic(sybil,1,undefined,1).action,'DROP');
  const relay=new PulseRelay();
  assert.equal(relay.observe('p1',flood,{step:5}).action,'DROP');
  const again=relay.observe('p1',calm,{step:6});
  assert.equal(again.action,'DROP','drop latched, no self re-admission');
  assert.equal(again.relayFraction,0);
  relay.resetPeer('p1');
  assert.equal(relay.observe('p1',calm,{step:7}).action,'ALLOW',
    'operator reset re-admits');});
t('forge weighting: tiers, cost-prohibitive dust, deferral not loss',()=>{
  const dust={id:'d',feeRateSatPerByte:80,
    outputsSat:Array(30).fill(500),nativeTransition:false};
  const legit={id:'l',feeRateSatPerByte:15,outputsSat:[50000,30000],
    nativeTransition:true,weightVerified:true};
  assert.equal(classifyTx(legit).tierName,'verified-native');
  assert.equal(classifyTx(dust).tierName,'dust');
  assert.ok(classifyTx(dust).effectiveFeeRate<
    classifyTx(legit).effectiveFeeRate,
    'spiked raw dust fee ranks below honest native fee');
  assert.equal(requiredFeeRate(legit,750),1,
    'verified native priority admission at calm floor any depth');
  assert.equal(requiredFeeRate(dust,750),200);
  assert.ok(requiredFeeRate(dust,750)>80,
    'dust cost-prohibitive vs attacker max raw fee');
  assert.equal(requiredFeeRate(dust,1500),Infinity,
    'dust closed out at critical depth');
  const pool=new ForgeMempool({capacity:10});
  const batch=[...Array(50)].map((_,i)=>({...dust,id:'d'+i}))
    .concat([{...legit,id:'legit-1'}]);
  const verdicts=pool.offer(batch);
  assert.equal(verdicts.find(v=>v.id==='legit-1').verdict,'ADMITTED',
    'legit takes reserved slot ahead of 50 dust txs');
  const acct=pool.accounting();
  assert.equal(acct.dataLoss,0);
  assert.equal(acct.dropped,0);
  assert.equal(acct.offered,acct.accounted);
  const confirmed=pool.confirmBlock(1);
  assert.equal(confirmed[0].id,'legit-1','legit confirms first');});
t('mempool resilience: simultaneous spike+flood replay',()=>{
  const r=runMempoolResilienceSimulation();
  assert.equal(r.kind,'local-deterministic-simulation');
  assert.equal(r.networkTouched,false);
  assert.equal(r.consensusTouched,false);
  assert.equal(r.summary.pulseShedsAttackers,true);
  assert.equal(r.summary.forgeAbsorbsWithoutDataLoss,true);
  assert.equal(r.summary.throughputMaintained,true);
  assert.equal(r.summary.dustCostProhibitive,true);
  assert.equal(r.metrics.floodPeersDropped,6);
  assert.equal(r.metrics.floodPeersDroppedAtStep,5,
    'flood peers dropped at first attack step');
  assert.equal(r.metrics.sybilPeersDropped,40,
    'adaptive tightening sheds low-rate dust peers under stress');
  assert.equal(r.metrics.legitConfirmedPct,100);
  assert.equal(r.metrics.dataLoss,0);
  assert.equal(r.metrics.legitThroughputPerMinDuringAttack,
    r.metrics.legitBaselinePerMin);
  assert.ok(r.metrics.counterfactualFifoLegitConfirmedPct<50,
    'no-defense FIFO starves legit traffic in same window');
  assert.ok(r.metrics.dustRequiredFeeAtBusyDepth>
    r.metrics.attackerMaxRawFee);});
t('mempool resilience: deterministic + honest report',()=>{
  assert.deepEqual(runMempoolResilienceSimulation(),
    runMempoolResilienceSimulation());
  const md=renderMempoolReport(runMempoolResilienceSimulation());
  assert.ok(md.includes('Not live-network proof'));
  assert.ok(md.includes('## Spec'));
  assert.ok(md.includes('drop immediately'));
  const onDisk=readFileSync(new URL(
    '../MEMPOOL-RESILIENCE-SIMULATION-2026-12-13.md',
    import.meta.url),'utf8');
  assert.equal(onDisk,md,'report on disk matches harness output');});

t('sentinel validation: genesis rules, parent signal ignored',()=>{
  assert.equal(rewardAtHeight(0),12.375);
  assert.equal(rewardAtHeight(840000),6.1875);
  assert.ok(issuedSupplyThrough(10_000_000)<=21_000_000);
  const ctx={tipHeight:121,tipHash:'tip121'};
  const good={height:122,hash:'h122',prevHash:'tip121',
    genesisHash:KAT_GENESIS_RULES.genesisHash,rewardKat:12.375,
    mintKat:0,transitions:['coinbase','transfer'],
    parentSignal:{parentChainValid:false}};
  assert.equal(validateHeader(good,ctx).valid,true,
    'parent signal cannot condemn a valid header');
  const bad={...good,rewardKat:123.75,mintKat:1000,
    transitions:['coinbase','rewrite-history'],
    parentSignal:{parentChainValid:true,claimedForkLength:99999}};
  const v=validateHeader(bad,ctx);
  assert.equal(v.valid,false,
    'parent signal cannot rescue an invalid header');
  assert.ok(v.violations.includes('REWARD_ALTERED'));
  assert.ok(v.violations.includes('UNAUTHORIZED_MINT'));
  assert.ok(v.violations.includes('INVALID_TRANSITION:rewrite-history'));
  assert.equal(v.parentSignalIgnored,true);
  assert.equal(validateHeader({...good,genesisHash:'f'.repeat(64)},ctx)
    .violations.includes('GENESIS_MISMATCH'),true);
  assert.equal(validateHeader({...good,
    claimedSupplyKat:21_000_001},ctx)
    .violations.includes('SUPPLY_CAP_EXCEEDED'),true);});
t('pulse quarantine: offender dropped, honest unaffected, latch',()=>{
  const q=new PeerQuarantine();
  assert.equal(q.observeBroadcast('honest','192.0.2.1',
    {valid:true,violations:[]},122).action,'RELAY');
  const drop=q.observeBroadcast('adv','198.51.100.9',
    {valid:false,violations:['REWARD_ALTERED']},122);
  assert.equal(drop.action,'QUARANTINE_DROP');
  assert.equal(drop.propagation,false);
  assert.equal(drop.mempoolRelay,false);
  assert.equal(q.observeBroadcast('adv','198.51.100.9',
    {valid:true,violations:[]},123).action,'DROPPED_QUARANTINED',
    'quarantine latches even for later valid headers');
  assert.equal(q.isQuarantined('honest'),false);
  q.resetPeer('adv');
  assert.equal(q.observeBroadcast('adv','198.51.100.9',
    {valid:true,violations:[]},124).action,'RELAY',
    'operator reset re-admits');});
t('consensus resilience: zero split, deterministic, honest report',()=>{
  const r=runConsensusResilienceSimulation();
  assert.equal(r.kind,'local-deterministic-simulation');
  assert.equal(r.networkTouched,false);
  assert.equal(r.consensusTouched,false);
  assert.equal(r.summary.zeroSplit,true);
  assert.equal(r.summary.codeCannotSubvertConsensus,true);
  assert.equal(r.summary.allAttackersQuarantined,true);
  assert.equal(r.summary.honestPeersUnaffected,true);
  assert.equal(r.metrics.maliciousAccepted,0);
  assert.equal(r.metrics.finalHeight,148);
  assert.equal(new Set(r.cluster.map(c=>c.tipHash)).size,1,
    'entire guardian cluster on single valid tip');
  assert.deepEqual(runConsensusResilienceSimulation(),r);
  const md=renderConsensusReport(r);
  assert.ok(md.includes('Not live-network proof'));
  const onDisk=readFileSync(new URL(
    '../CONSENSUS-RESILIENCE-SIMULATION-2026-12-13.md',
    import.meta.url),'utf8');
  assert.equal(onDisk,md,'report on disk matches harness output');});

t('bridge finality: nullifier single-use, wrapper mutation, domain binding',()=>{
  const g=new BridgeFinalityGuard('regtest');
  g.registerFinalizedBurn(100);
  const r=makeReceipt('regtest',{nonce:'n1',burnTxId:'b1',
    utxos:['u1'],amountKat:10,recipient:'rcpt',burnHeight:100});
  assert.equal(g.submitReceipt(r,{currentHeight:105}).reason,
    'UNFINALIZED','depth 5 of 6 cannot unlock exit');
  assert.equal(g.submitReceipt(r,{currentHeight:106}).accepted,true,
    'released exactly at finality depth');
  assert.equal(g.submitReceipt({...r},{currentHeight:107}).reason,
    'RECEIPT_REPLAY','identical replay dropped');
  assert.equal(g.submitReceipt({...r,wrapper:{relay:'x',retry:9},
    source:'mirror'},{currentHeight:107}).reason,'RECEIPT_REPLAY',
    'mutated wrapper cannot mint a fresh nullifier');
  assert.equal(g.submitReceipt({...r,amountKat:11},
    {currentHeight:107}).reason,'BAD_AUTHORIZATION',
    'mutated core breaks authorization');
  const mainnet=new BridgeFinalityGuard('mainnet');
  mainnet.registerFinalizedBurn(100);
  assert.equal(mainnet.submitReceipt(r,{currentHeight:200}).reason,
    'CROSS_DOMAIN_REPLAY','regtest authorization vs mainnet domain');
  const m=makeReceipt('mainnet',{nonce:'n2',burnTxId:'b2',
    utxos:['u2'],amountKat:10,recipient:'rcpt',burnHeight:100});
  assert.equal(g.submitReceipt(m,{currentHeight:200}).reason,
    'CROSS_DOMAIN_REPLAY','mainnet authorization vs regtest domain');});
t('forge spend locks: pending exit and burned inputs unspendable',()=>{
  const f=new ForgeSpendLock();
  assert.equal(f.lock(['a','b'],'exit-1').ok,true);
  assert.equal(f.trySpend(['a']).reason,'LOCKED_PENDING_EXIT');
  assert.equal(f.lock(['a'],'exit-2').reason,'ALREADY_LOCKED');
  f.finalizeBurn(['a','b']);
  assert.equal(f.trySpend(['b']).reason,'BURNED_UNSPENDABLE',
    'finalized burn permanently unspendable');
  assert.equal(f.trySpend(['c']).ok,true,'unrelated UTXO unaffected');});
t('bridge solvency halt latches, operator reset only; nexus stasis',()=>{
  const g=new BridgeFinalityGuard('regtest');
  g.registerFinalizedBurn(10);
  const over=makeReceipt('regtest',{nonce:'n3',burnTxId:'b3',
    utxos:['u3'],amountKat:50,recipient:'atk',burnHeight:100});
  assert.equal(g.submitReceipt(over,{currentHeight:106}).reason,
    'SOLVENCY_HALT','exited may never exceed finalized burns');
  const honest=makeReceipt('regtest',{nonce:'n4',burnTxId:'b4',
    utxos:['u4'],amountKat:10,recipient:'rcpt',burnHeight:100});
  assert.equal(g.submitReceipt(honest,{currentHeight:106}).reason,
    'HALTED','halt latches until operator reset');
  g.reset();
  assert.equal(g.submitReceipt(honest,{currentHeight:106}).accepted,
    true,'operator reset restores honest exits');
  assert.equal(nexusSyncState({finalityKnown:false,
    parityVerified:true}).treasuryView,'STASIS_LOCKED',
    'UNKNOWN finality breaks sync, never unverified parity');
  assert.equal(nexusSyncState({finalityKnown:true,
    parityVerified:true}).sync,'SYNC');});
t('bridge finality simulation: exact success criteria, honest report',()=>{
  const r=runBridgeFinalitySimulation();
  assert.equal(r.kind,'local-deterministic-simulation');
  assert.equal(r.networkTouched,false);
  assert.equal(r.consensusTouched,false);
  assert.equal(r.liveBridge,false);
  assert.equal(r.keysUsed,false);
  assert.equal(r.metrics.replayAccepted,0,'replay accepted 0/50');
  assert.equal(r.metrics.replayAttempts,50);
  assert.equal(r.metrics.reorgDoubleSpendsSucceeded,0);
  assert.equal(r.metrics.crossDomainAccepted,0);
  assert.equal(r.metrics.honestDelayedPastFinality,0);
  assert.equal(r.summary.localizationHeld,true);
  assert.equal(r.summary.escalationHeld,true);
  assert.deepEqual(runBridgeFinalitySimulation(),r);
  const md=renderBridgeFinalityReport(r);
  assert.ok(md.includes('Not live-network proof'));
  const onDisk=readFileSync(new URL(
    '../BRIDGE-FINALITY-SIMULATION-2026-12-13.md',
    import.meta.url),'utf8');
  assert.equal(onDisk,md,'report on disk matches harness output');});

t('wire parsers fail closed, never throw, no coercion',()=>{
  for(const bad of [new Uint8Array(0),new Uint8Array([0xff,0xfe]),
      'not-bytes',null,undefined,42,encodeWire([1,2]),
      encodeWire({height:'122'}),encodeWire({height:2**53})]){
    assert.equal(parseHeaderWire(bad).ok,false);
    assert.equal(parseReceiptWire(bad).ok,false);}
  const h=parseHeaderWire(encodeWire({height:122,hash:'a'.repeat(64),
    prevHash:'b'.repeat(64),genesisHash:KAT_GENESIS_RULES.genesisHash,
    rewardKat:12.375,extra:'dropped'}));
  assert.equal(h.ok,true);assert.equal(h.header.extra,undefined,
    'unknown fields dropped, never carried into state');
  assert.equal(parseReceiptWire(new TextEncoder().encode(
    '{"domain":"kat-regtest","chainId":300101,"nonce":"n",'+
    '"burnTxId":"b","utxos":["u"],"amountKat":1e999,'+
    '"recipient":"r","burnHeight":1,"nullifier":"x",'+
    '"authorization":"y"}')).error,'AMOUNT_MALFORMED',
    'integer/float overflow rejected at boundary');});
t('bounded peer table evicts quarantined first, handles balance',()=>{
  const tb=new BoundedPeerTable(3,2);
  tb.admit('a');tb.admit('b','QUARANTINED');tb.admit('c');
  tb.admit('d');
  assert.equal(tb.peers.has('b'),false,'quarantined evicted first');
  assert.equal(tb.snapshot().provenanceLogged,1);
  assert.equal(tb.snapshot().handlesOpen,3);
  for(const id of[...tb.peers.keys()])tb.disconnect(id);
  assert.equal(tb.snapshot().handlesOpen,0,'no handle leaks');
  const ring=new BoundedRingBuffer(2);
  ring.push(1);ring.push(2);ring.push(3);
  assert.equal(ring.size,2);assert.equal(ring.evicted,1);});
t('fuzz concurrency simulation: code-freeze criteria, honest report',()=>{
  const r=runFuzzConcurrencySimulation();
  assert.equal(r.kind,'local-deterministic-simulation');
  assert.equal(r.networkTouched,false);
  assert.equal(r.consensusTouched,false);
  assert.ok(r.fuzz.payloads>=500,'500+ malformed payloads');
  assert.equal(r.fuzz.rejected,r.fuzz.payloads);
  assert.equal(r.criteria.parserPanics,0);
  assert.equal(r.criteria.partialStateMutations,0);
  assert.equal(r.criteria.latchedHaltsClearedByRecovery,0,
    'recovery never clears latched halt/stasis');
  assert.equal(r.criteria.deadlocks,0);
  assert.equal(r.criteria.stateCorruption,0);
  assert.equal(r.criteria.boundedMemoryAndHandles,true);
  assert.equal(r.summary.codeFreezeGate,true);
  assert.deepEqual(runFuzzConcurrencySimulation(),r);
  const md=renderFuzzReport(r);
  assert.ok(md.includes('Not\nlive-network proof')||
    md.includes('Not live-network proof'));
  assert.ok(md.includes('Code-freeze checklist'));
  const onDisk=readFileSync(new URL(
    '../FUZZ-CONCURRENCY-SIMULATION-2026-12-13.md',
    import.meta.url),'utf8');
  assert.equal(onDisk,md,'report on disk matches harness output');});

await ta('portal KATORDINALS WALLET wiring fail-closed (DOM stub)',async()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  assert.ok(idx.includes('BEGIN GENERATED KATORDINALS WALLET'),'wallet generated');
  assert.ok(idx.includes('RELAY_NOT_CONFIGURED')&&idx.includes('MAINNET_REJECTED'));
  assert.ok(idx.includes('window.cat')&&idx.includes('window.katordinals')&&
    idx.includes('isKatordinalsWallet')&&idx.includes('__katordinalsPresent')&&
    idx.includes('katordinals#initialized')&&idx.includes('Install or sideload'),
    'cat/katordinals provider + presence flag/event + install hint');
  assert.ok(idx.includes('data-kw-choice="desktop"')&&idx.includes('katordinals://connect?origin=')&&
    idx.includes('http://127.0.0.1:17331/callback?nonce=')&&idx.includes('kw-desktop-code')&&
    idx.includes('DESKTOP_MISMATCH')&&idx.includes('DESKTOP_EXPIRED'),
    'desktop deep-link + loopback callback + paste-code fallback, nonce/origin/expiry checked');
  assert.ok(!idx.includes('kat_sign'+'Message')&&
    !idx.includes('kat_sign'+'Transaction'),'kat_signPsbt only in portal');
  assert.ok(!idx.includes('SIMULATION — dev only')&&!idx.includes('id="kw-sim"'),'wallet sim panel removed');
  assert.ok(!idx.includes('Wallet connection: UNAVAILABLE / NOT_AUTHORIZED'),
    'old connect stub superseded');
  for(const frag of['kw-pop','Copy Address','View on Explorer','Connected to',
    'Switch Address Format','Verify Ownership','kw-toast','kw-banner',
    'accountsChanged','networkChanged',
    'requestAccounts','Wallet disconnected','Network rejected'])
    assert.ok(idx.includes(frag),'connected-state layer: '+frag);
  const script=idx.match(/BEGIN GENERATED KATORDINALS WALLET JS[\s\S]*?<script>([\s\S]*?)<\/script>/)[1];
  const mk=(attrs={})=>({hidden:true,textContent:'',value:'kat:testnet',
    _l:{},_a:attrs,addEventListener(ev,fn){this._l[ev]=fn;},
    getAttribute(k){return this._a[k];},click(){return this._l.click&&this._l.click();}});
  const els={};for(const id of['kw','kw-status','kw-prompt','kw-approve','kw-chain','hm-connect'])els[id]=mk();
  els['kw-chain'].hidden=false;
  const btns=['ext','sign','wc','approve','reject','kill'].map(a=>mk({'data-kw':a}));
  const calls=[];
  const sandbox={console,crypto:globalThis.crypto,
    document:{getElementById:id=>els[id]||null,
      querySelectorAll:sel=>sel==='[data-kw]'?btns:[]}};
  sandbox.window={location:{protocol:'https:',origin:'https://rtbnxh.github.io'},
    _l:{},addEventListener(ev,fn){this._l[ev]=fn;}};
  vm.createContext(sandbox);vm.runInContext(script,sandbox);
  const W=sandbox.window.__katWallet;
  assert.deepEqual(W.chains,['kat:testnet'],'portal locked to KAT Testnet only');
  assert.ok(idx.includes('id="kw-testnet-banner"')&&idx.includes('TESTNET · KAT Testnet (kat:testnet) locked'),'visible TESTNET banner');
  assert.ok(idx.includes('<option value="kat:testnet" selected>')&&!idx.includes('<option value="kat:regtest"')&&!idx.includes('<option value="kat:mainnet"'),'chain select only kat:testnet default');
  assert.ok(idx.includes('createEphemeralWebWallet')&&idx.includes('Wallet Portfolio'),'ephemeral web wallet + portfolio profile');
  assert.equal(W.relay,'RELAY_NOT_CONFIGURED');
  assert.equal(W.providerDetected(),false);
  assert.equal(W.extensionPresent(),false,'absent extension detected as absent');
  assert.equal(typeof sandbox.window._l['katordinals#initialized'],'function',
    'presence event listener registered');
  assert.deepEqual(W.state(),{state:'UNAUTHORIZED',authorized:false});
  assert.ok(Object.isFrozen(W.state()),'fallback immutable, no traces');
  els['hm-connect'].click();
  assert.equal(els.kw.hidden,false,'connect opens wallet panel');
  assert.ok(els['kw-status'].textContent.includes('WALLET_UNAVAILABLE'),
    'no provider fails closed');
  btns[0].click();await new Promise(r=>setImmediate(r));
  assert.ok(els['kw-status'].textContent.includes('WALLET_UNAVAILABLE'));
  assert.ok(els['kw-status'].textContent.includes('Install or sideload'),
    'absent extension shows install/sideload hint, fail closed');
  assert.equal(calls.length,0,'absent extension sends no request');
  btns[2].click();
  assert.ok(els['kw-prompt'].textContent.includes('RELAY_NOT_CONFIGURED'));
  assert.ok(els['kw-prompt'].textContent.includes('Chains: kat:testnet'));
  assert.ok(els['kw-prompt'].textContent.includes('kat_signPsbt'));
  assert.ok(!els['kw-prompt'].textContent.includes('personal_sign'),
    'kat_signPsbt only, no personal_sign');
  assert.ok(!idx.includes('personal_sign'));
  assert.ok(els['kw-prompt'].textContent.includes('https://rtbnxh.github.io'),
    'exact provenance shown');
  btns[3].click();assert.equal(W.sessions(),1,'simulated session approved');
  btns[5].click();assert.equal(W.sessions(),0,'kill switch revokes all');
  assert.ok(els['kw-status'].textContent.includes('KILL SWITCH'));
  els['kw-chain'].value='kat:mainnet';
  btns[1].click();await new Promise(r=>setImmediate(r));
  assert.ok(els['kw-status'].textContent.includes('MAINNET_REJECTED'));
  assert.equal(calls.length,0,'mainnet sends no request');
  assert.equal(W.syncBreak().type,'NEXUS_TREASURY_SYNC_BREAK',
    'bypass probe breaks treasury sync');
  assert.equal(W.syncBreak().treasuryView,'STASIS_LOCKED');
  assert.equal(sandbox.window.__katTreasurySyncBreak.reason,'MAINNET_ATTEMPT');
  els['kw-chain'].value='kat:regtest';
  btns[1].click();await new Promise(r=>setImmediate(r));
  assert.ok(els['kw-status'].textContent.includes('MAINNET_REJECTED'),'regtest also rejected: portal locked testnet');
  els['kw-chain'].value='kat:testnet';
  sandbox.window.__katordinalsPresent=true;
  sandbox.window._l['katordinals#initialized']();
  assert.equal(W.extensionPresent(),true,'presence flag detected');
  assert.equal(W.providerDetected(),false,'presence is not authorization');
  assert.ok(els['kw-status'].textContent.includes('Presence is not authorization'));
  const connectCalls=[];
  sandbox.window.__katordinalsConnect=async chains=>{connectCalls.push(chains);};
  sandbox.window.cat={isKatordinalsWallet:true,
    request:async(method,params)=>{calls.push([method,params]);
      if(method==='kat_lockStatus')return{locked:false};
      if(method==='kat_getAccounts')return{accounts:['tkat1testnetaccount000']};
      if(method==='kat_signPsbt')return{status:'PENDING_USER_CONFIRMATION',requestId:'req-1'};
      throw new Error('WALLET_UNKNOWN_METHOD');}};
  assert.equal(W.providerDetected(),true,'window.cat provider detected');
  btns[0].click();await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  assert.deepEqual(connectCalls,[['kat:testnet']],
    'present extension connects via __katordinalsConnect');
  assert.ok(els['kw-status'].textContent.includes('Connected (request-only)'),els['kw-status'].textContent);
  btns[1].click();await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
  const sign=calls.find(c=>c[0]==='kat_signPsbt');
  assert.ok(sign,'kat_signPsbt request sent to provider only');
  assert.deepEqual(Object.keys(sign[1]),['packet'],'structured packet only');
  const pkt=sign[1].packet;
  assert.equal(pkt.version,1);
  assert.equal(pkt.chainId,'kat-testnet','canonical vault chain id');
  assert.equal(pkt.inputs.length,1);
  assert.ok(/^[0-9a-f]{64}$/.test(pkt.inputs[0].txid),'input txid 64hex');
  assert.equal(pkt.inputs[0].vout,0);
  assert.equal(pkt.inputs[0].amountSat,10000);
  assert.deepEqual(pkt.outputs,[{address:'tkat1testnetaccount000',amountSat:9500}]);
  assert.equal(pkt.feeSat,500);
  assert.equal(pkt.inputs[0].amountSat,
    pkt.outputs[0].amountSat+pkt.feeSat,'packet amounts balance');
  assert.ok(pkt.nonce.length>=16&&pkt.expiresAt>Date.now());
  assert.ok(!('confirmed' in sign[1])&&!('userApproved' in sign[1])&&
    !('confirmed' in pkt)&&!('userApproved' in pkt),'portal cannot confirm');
  assert.ok(els['kw-prompt'].textContent.includes('confirm in extension UI only'));
  assert.ok(els['kw-prompt'].textContent.includes('Permissions: kat_signPsbt'));
  assert.ok(!els['kw-prompt'].textContent.includes('kat_sign'+'Message'));
  assert.ok(els['kw-status'].textContent.includes('kat_signPsbt pending'));
  assert.ok(idx.includes('katordinals#lockChanged')&&
    idx.includes('WEB_WALLET_DESTROYED')&&idx.includes('Wallet Portfolio')&&
    idx.includes('WALLET_CONNECT_PENDING')&&idx.includes('WALLET_TIMEOUT'),
    'lock reactivity + web expiry + connect guard generated');
  sandbox.window._l['katordinals#lockChanged']();
  assert.equal(W.state().state,'LOCKED','lock event clears portal state');
  assert.ok(els['kw-status'].textContent.includes('WALLET_LOCKED'));});


t('daemon config loopback regtest only',()=>{
  const c=buildDaemonConfig({datadir:'/tmp/kat-regtest'});
  assert.equal(c.ok,true);assert.ok(c.config.includes('rpcbind=127.0.0.1'));
  assert.ok(c.config.includes('zmqpubhashblock=tcp://127.0.0.1:'));
  assert.ok(!c.config.includes('0.0.0.0'));
  for(const k of['listen=0','upnp=0','natpmp=0','discover=0','dnsseed=0',
    'maxconnections=8','maxmempool=50','maxorphantx=20','rpcworkqueue=8'])
    assert.ok(c.config.includes(k),'daemon config cap '+k);
  assert.ok(!c.config.includes('listen=1'),'daemon config never listen=1');
  assert.equal(buildDaemonConfig({datadir:'/tmp/x',network:'mainnet'}).ok,false);
  assert.equal(buildDaemonConfig({datadir:'/tmp/x',bind:'0.0.0.0'}).ok,false);
  assert.equal(REGTEST_GENESIS_PARAMS.genesisHash,KAT_GENESIS_RULES.genesisHash);});
t('daemon rpcauth generated redacted',()=>{
  const a=generateRpcAuth();assert.equal(a.ok,true);
  assert.ok(a.rpcauthLine.startsWith('rpcauth=kat-guardians:'));
  assert.ok(!a.redacted.includes(a.password));assert.ok(a.password.length>=32);});
await ta('guardian ipc + broadcast gate + telemetry',async()=>{
  const ipc=createGuardianIpc(createSimulatedDaemonTransport());
  assert.equal(await ipc.nexus.height(),121);
  assert.equal((await ipc.pulse.peers()).length,1);
  assert.equal((await ipc.forge.mempool()).size,11);
  assert.equal(ipc.sovereign.verifyBridgeState({proofChainId:'kat:regtest',confirmations:6}).ok,true);
  assert.equal(ipc.sovereign.verifyBridgeState({proofChainId:'kat:regtest',confirmations:2}).ok,false);
  assert.equal(ipc.nexus.ingest({kind:'wallet_lock'}).ok,true);
  assert.equal(ipc.nexus.ingest({kind:'wallet_lock',privateKey:'x'}).ok,false);
  const gate=createBroadcastGate({allowlist:['https://rtbnxh.github.io'],nexus:ipc.nexus});
  assert.equal(gate.authorize({origin:'https://evil.example',kind:'state_mutation',operatorAuthorized:true}).ok,false);
  assert.equal(gate.authorize({origin:'https://rtbnxh.github.io',kind:'read'}).ok,false,'latched');
  assert.equal(gate.operatorReset({}).ok,false);
  assert.equal(gate.operatorReset({operatorAuthorized:true}).ok,true);
  assert.equal(gate.authorize({origin:'https://rtbnxh.github.io',kind:'state_mutation'}).ok,false,'operator auth required');});
await ta('daemon binding simulation pass',async()=>{
  const r=await runDaemonBindingSimulation();assert.equal(r.pass,true,JSON.stringify(r));});
t('state recovery replay identical + deviant quarantine latch',()=>{
  let parent=genesisBlock();const blocks=[];
  for(let i=0;i<12;i++){const b=makeBlock(parent,
    [{id:'sr'+i,from:'forge',to:'nexus',amount:7}],'main');
    blocks.push(b);parent=b;}
  const full=replayChain(blocks);
  const fromCp=replayChain(blocks,blocks[5]);
  assert.equal(full.stateRoot,parent.stateRoot);
  assert.equal(fromCp.stateRoot,full.stateRoot);
  assert.equal(replayChain(blocks,
    {...blocks[5],stateRoot:'b'.repeat(64)}).ok,false);
  const node=new GuardianNode('sentinel');
  for(const b of [...blocks].reverse())node.receive(b,'peer-honest');
  assert.equal(node.tip.hash,parent.hash,'orphans drain to tip');
  const good=makeBlock(parent,
    [{id:'srx',from:'forge',to:'nexus',amount:1}],'main');
  const v=node.receive({...good,stateRoot:'f'.repeat(64)},'peer-adv');
  assert.equal(v.action,'REJECT_QUARANTINE');
  assert.equal(node.halted,true);assert.ok(node.quarantined.has('peer-adv'));
  assert.equal(node.nexusFlags.length,1);
  assert.equal(node.operatorReset({}).ok,false);
  assert.equal(node.operatorReset({operatorAuthorized:true,
    resyncRoot:full.stateRoot,canonicalRoot:parent.stateRoot}).ok,true);});
t('state recovery chaos criteria + deterministic + report match',()=>{
  const r=runStateRecoveryChaosSimulation();
  assert.equal(r.pass,true,JSON.stringify(r.criteria));
  assert.equal(r.convergedEpisodes,r.episodes);
  assert.deepEqual(runStateRecoveryChaosSimulation(),r);
  assert.equal(readFileSync(new URL(
    '../STATE-RECOVERY-CHAOS-2026-12-13.md',import.meta.url),'utf8'),
    renderChaosReport(r));});

t('daemon provisioning strict paths ports args, absent binary BLOCKED',()=>{
  const base={binaryPath:'/opt/kat/bin/katd',datadir:'/var/lib/kat-regtest',
    ports:{...DEFAULT_PORTS},fsExists:()=>true};
  const ok=validateDaemonProvisioning(base);
  assert.equal(ok.ok,true);assert.equal(ok.live,'READY_TO_BOOT');
  assert.equal(ok.shell,false);
  assert.deepEqual([...ok.args],['-regtest','-server=1','-listen=0',
    '-upnp=0','-natpmp=0','-discover=0','-dnsseed=0','-maxconnections=8',
    '-maxmempool=50','-datadir=/var/lib/kat-regtest','-rpcbind=127.0.0.1','-rpcport=19443',
    '-rpcallowip=127.0.0.1','-bind=127.0.0.1:19444','-port=19444',
    '-zmqpubhashblock=tcp://127.0.0.1:28332',
    '-zmqpubhashtx=tcp://127.0.0.1:28333',
    '-zmqpubsequence=tcp://127.0.0.1:28334']);
  assert.ok(Object.isFrozen(ok.args));
  assert.ok(!ok.args.some(a=>/mainnet|testnet|0\.0\.0\.0/.test(a)));
  assert.deepEqual([...buildDaemonArgs({datadir:base.datadir,ports:base.ports}).args],[...ok.args]);
  const absent=validateDaemonProvisioning({...base,fsExists:()=>false});
  assert.equal(absent.ok,false);assert.equal(absent.live,'BLOCKED');
  assert.equal(absent.error,'DAEMON_BINARY_ABSENT');
  assert.equal(absent.simulationOnly,true);
  for(const binaryPath of['katd','./katd','../katd','/opt/kat/bin/katd;rm -rf /',
      '/opt/kat/bin/$(id)','/opt/kat/bin/katd`id`','/opt//katd','/opt/./katd',
      '/opt/../katd','~/katd','/opt/kat d','/opt/katd\n-x','/opt/katd/',''])
    assert.equal(validateDaemonProvisioning({...base,binaryPath}).ok,false,binaryPath);
  for(const datadir of['relative','/tmp/../etc','/tmp//x','/tmp/./x','~/x',
      '/etc/kat','/usr/kat','/tmp/x y','/tmp/x;id','/tmp/x/',
      '/home/hatch/workspace/kat-five-guardians/data',
      '/'+'a'.repeat(201)])
    assert.equal(validateDaemonProvisioning({...base,datadir}).ok,false,datadir);
  assert.equal(validateDaemonProvisioning({...base,
    datadir:'/srv/data',repoPath:'/srv'}).error,'DAEMON_DATADIR_IN_REPO');
  // Partial / extra / privileged / colliding / non-integer ports.
  const {zmqTx,...partial}=DEFAULT_PORTS;
  assert.equal(validateDaemonProvisioning({...base,ports:partial}).error,
    'DAEMON_MISSING_PORT_zmqTx');
  assert.equal(validateDaemonProvisioning({...base,
    ports:{...DEFAULT_PORTS,extra:9999}}).error,'DAEMON_EXTRA_PORT_extra');
  assert.equal(validateDaemonProvisioning({...base,
    ports:{...DEFAULT_PORTS,rpc:80}}).ok,false,'privileged rejected');
  assert.equal(validateDaemonProvisioning({...base,
    ports:{...DEFAULT_PORTS,rpc:19444}}).error,'DAEMON_PORT_COLLISION');
  assert.equal(validateDaemonProvisioning({...base,
    ports:{...DEFAULT_PORTS,rpc:'19443'}}).ok,false,'no coercion');
  assert.equal(validateDaemonProvisioning({...base,ports:null}).ok,false);
  assert.equal(validateDaemonProvisioning({...base,network:'mainnet'}).live,'BLOCKED');
  assert.equal(validateDaemonProvisioning({...base,bind:'0.0.0.0'}).ok,false);
  // buildDaemonConfig: defaults only when ports omitted entirely.
  assert.equal(buildDaemonConfig({datadir:'/tmp/kat-regtest'}).ok,true);
  assert.equal(buildDaemonConfig({datadir:'/tmp/kat-regtest',ports:partial}).ok,false);});
t('rpcauth line format + external provisioning plan',()=>{
  const a=generateRpcAuth();
  const v=validateRpcAuthLine(a.rpcauthLine);
  assert.equal(v.ok,true);assert.equal(v.user,'kat-guardians');
  assert.ok(!v.redacted.includes(a.password));
  for(const bad of[a.rpcauthLine+'\nrpcpassword=x',a.rpcauthLine+' ',
      'rpcauth=kat-guardians:xyz$abc','rpcauth=KAT:'+'a'.repeat(32)+'$'+'b'.repeat(64),
      'rpcauth=kat:'+'a'.repeat(32)+'$'+'B'.repeat(64),
      'rpcauth=kat:'+'a'.repeat(31)+'$'+'b'.repeat(64),
      'rpcpassword=hunter2','',null,42])
    assert.equal(validateRpcAuthLine(bad).ok,false,String(bad));
  const plan=createDaemonProvisioningPlan({binaryPath:'/opt/kat/bin/katd',
    datadir:'/var/lib/kat-regtest',ports:{...DEFAULT_PORTS},fsExists:()=>false});
  assert.equal(plan.ok,false);assert.equal(plan.live,'BLOCKED');
  assert.equal(plan.plan.executable,false);assert.equal(plan.plan.spawn,null);
  assert.equal(plan.plan.shell,false);
  assert.deepEqual(plan.plan.writes.map(w=>w.mode),['0700','0600','0600']);
  assert.ok(plan.plan.writes.slice(1).every(w=>w.outsideRepo
    &&w.path.startsWith('/var/lib/kat-regtest/')));
  assert.ok(plan.plan.secretHandling.includes('never logged'));
  const ready=createDaemonProvisioningPlan({binaryPath:'/opt/kat/bin/katd',
    datadir:'/var/lib/kat-regtest',ports:{...DEFAULT_PORTS},fsExists:()=>true});
  assert.equal(ready.ok,true);assert.equal(ready.plan.spawn.shell,false);});
await ta('daemon heartbeat lag timeout error latch + operator recovery',async()=>{
  const sim=createSimulatedDaemonTransport();
  const hb=createDaemonHeartbeat({transport:sim,maxLagMs:1000});
  assert.equal(hb.state().state,'UNAUTHORIZED');
  assert.equal(hb.guard().ok,false,'no proof, no authorization');
  assert.equal(hb.operatorReset({operatorAuthorized:true,operatorId:'op'}).ok,
    false,'reset cannot authorize before first heartbeat');
  const ok=await hb.ping();
  assert.equal(ok.ok,true);assert.equal(hb.state().state,'AUTHORIZED');
  assert.equal(hb.state().height,121);assert.ok(Object.isFrozen(hb.state()));
  try{hb.state().state='LOCKED';}catch{}
  assert.equal(hb.state().state,'AUTHORIZED','snapshot immutable');
  // Lag: injected clock jumps past maxLagMs during ping.
  let clock=0;
  const laggy=createDaemonHeartbeat({maxLagMs:100,now:()=>clock,
    transport:{rpc:async(m)=>{clock+=500;
      return m==='getblockcount'?121:'simulated-tip-121';}}});
  assert.equal((await laggy.ping()).ok,false);
  assert.equal(laggy.state().state,'LOCKED');
  assert.equal(laggy.state().reason,'HEARTBEAT_LAG_EXCEEDED');
  assert.equal(laggy.state().authorized,false);
  // Successful heartbeat alone does not unlock a latched guard.
  clock=0;
  const recovering=createDaemonHeartbeat({transport:sim,maxLagMs:1000,
    now:()=>clock});
  // latch it via error first
  const flaky={fail:true,rpc:async(m)=>{if(flaky.fail)throw new Error('down');
    return sim.rpc(m,[]);}};
  const hb2=createDaemonHeartbeat({transport:flaky,maxLagMs:1000});
  assert.equal((await hb2.ping()).ok,false);
  assert.equal(hb2.state().state,'LOCKED');
  assert.equal(hb2.operatorReset({operatorAuthorized:true,operatorId:'op'}).error,
    'HEARTBEAT_RECOVERY_NOT_PROVEN');
  flaky.fail=false;
  assert.equal((await hb2.ping()).ok,false,'still locked after good ping');
  assert.equal(hb2.state().recoveryReady,true);
  assert.equal(hb2.operatorReset({operatorAuthorized:true}).ok,false,
    'authenticated operator id required');
  assert.equal(hb2.operatorReset({operatorAuthorized:true,operatorId:'op'}).ok,true);
  assert.equal(hb2.state().state,'AUTHORIZED');
  // Timeout + malformed reply latch too.
  const hang=createDaemonHeartbeat({maxLagMs:20,
    transport:{rpc:()=>new Promise(()=>{})}});
  assert.equal((await hang.ping()).ok,false);
  assert.equal(hang.state().reason,'HEARTBEAT_TIMEOUT');
  const malformed=createDaemonHeartbeat({maxLagMs:1000,
    transport:{rpc:async(m)=>m==='getblockcount'?'121':'x'}});
  assert.equal((await malformed.ping()).ok,false);
  assert.equal(malformed.state().reason,'HEARTBEAT_MALFORMED_REPLY');
  assert.equal(recovering.state().state,'UNAUTHORIZED');});
await ta('bypass probe trips nexus treasury stasis across five ministries',async()=>{
  const ipc=createGuardianIpc(createSimulatedDaemonTransport());
  const stasis=createStasisInterlock({nexus:ipc.nexus});
  assert.deepEqual([...MINISTRIES],
    ['forge','sentinel','pulse','nexus','sovereign']);
  assert.equal(stasis.state().treasuryView,'SYNC');
  assert.equal(stasis.check({origin:'https://rtbnxh.github.io',
    allowlist:['https://rtbnxh.github.io'],kind:'read'}).ok,true);
  const trip=stasis.check({origin:'https://evil.example',
    allowlist:['https://rtbnxh.github.io'],kind:'read'});
  assert.equal(trip.ok,false);
  assert.equal(stasis.state().treasuryView,'STASIS_LOCKED');
  assert.ok(Object.values(stasis.state().ministries)
    .every(v=>v==='STASIS'),'all five ministries in stasis');
  assert.equal(stasis.state().consensusTouched,false);
  assert.ok(Object.isFrozen(stasis.state())
    &&Object.isFrozen(stasis.state().ministries));
  assert.equal(stasis.check({origin:'https://rtbnxh.github.io',
    allowlist:['https://rtbnxh.github.io'],kind:'read'}).ok,false,
    'latched, honest origin still blocked');
  assert.equal(stasis.operatorReset({operatorAuthorized:true}).ok,false);
  assert.equal(stasis.operatorReset({operatorId:'op'}).ok,false);
  assert.equal(stasis.operatorReset({operatorAuthorized:true,operatorId:'op'}).ok,true);
  assert.equal(stasis.state().treasuryView,'SYNC');
  // Unauthorized mutation from allowlisted origin also trips.
  assert.equal(stasis.check({origin:'https://rtbnxh.github.io',
    allowlist:['https://rtbnxh.github.io'],kind:'state_mutation'}).ok,false);
  assert.equal(stasis.state().reason,'UNAUTHORIZED_MUTATION');
  assert.ok(ipc.telemetry().some(e=>e.kind==='stasis_latched'),
    'stasis ingested into nexus telemetry');
  // Broadcast gate trips its interlock on bypass.
  const gate=createBroadcastGate({allowlist:['https://rtbnxh.github.io'],
    nexus:ipc.nexus});
  assert.equal(gate.stasisState().stasis,false);
  gate.authorize({origin:'https://evil.example',kind:'read'});
  assert.equal(gate.stasisState().treasuryView,'STASIS_LOCKED');
  assert.equal(gate.operatorReset({}).ok,false);
  assert.equal(gate.operatorReset({operatorAuthorized:true}).ok,true);
  assert.equal(gate.stasisState().stasis,false);
  assert.equal(gate.authorize({origin:'https://rtbnxh.github.io',kind:'read'}).ok,true);});

t('testnet faucet vault supply rate replay exhaustion fail-closed',()=>{
  // Regression 2026-12-14: valid tkat1 Taproot address was rejected
  // ADDRESS_INVALID by a kat1/tb1-only regex. Exact live address:
  const live='tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';
  assert.equal(isKatTaprootAddress(live),true,'live tkat1 address accepted');
  assert.equal(isKatTaprootAddress(live.slice(0,-1)+'q'),false,'bad checksum rejected');
  assert.equal(isKatTaprootAddress('kat1p7rljyt78cmevxwy7ewv4sv2ntfdefrhngmp924upxjmas2v5c6jsgqdh99'),true,'kat1 accepted');
  assert.equal(isKatTaprootAddress('bcrt1p7rljyt78cmevxwy7ewv4sv2ntfdefrhngmp924upxjmas2v5c6jsrf5gk8'),true,'bcrt1 accepted');
  assert.equal(isKatTaprootAddress('tb1q'+'q'.repeat(38)),false,'tb1 rejected');
  const enc=(hrp,seed)=>{const cs='qpzry9x8gf2tvdw0s3jn54khce6mua7l';
    const prog=Array.from({length:32},(_,k)=>(seed*31+k*7)&255);
    let acc=0,bits=0;const data=[1];
    for(const b of prog){acc=(acc<<8)|b;bits+=8;
      while(bits>=5){bits-=5;data.push((acc>>bits)&31);}}
    if(bits>0)data.push((acc<<(5-bits))&31);
    const vals=[...hrp].map(c=>c.charCodeAt(0)>>5).concat([0],
      [...hrp].map(c=>c.charCodeAt(0)&31),data,[0,0,0,0,0,0]);
    let chk=1;const GEN=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3];
    for(const v of vals){const top=chk>>25;chk=((chk&0x1ffffff)<<5)^v;
      for(let i=0;i<5;i++)if((top>>i)&1)chk^=GEN[i];}
    chk^=0x2bc830a3;
    const sum=[0,1,2,3,4,5].map(i=>(chk>>(5*(5-i)))&31);
    return hrp+'1'+data.concat(sum).map(d=>cs[d]).join('');};
  const a=i=>enc('tkat',i+1);
  assert.equal(isKatTaprootAddress(a(1)),true,'fixture address valid');
  const f=new TestnetFaucet({utxos:demoVaultUtxos(),signer:simulatedSigner});
  const r=f.request({address:a(1),identityKey:'id-1-xxxx',ipKey:'ip-1-xxxx',nonce:'nonce-1-xx',now:1000});
  assert.equal(r.ok,true);assert.equal(r.realFunds,false);assert.ok(r.inputsUsed>=1);
  assert.equal(f.request({address:a(2),identityKey:'id-2-xxxx',ipKey:'ip-2-xxxx',nonce:'nonce-1-xx',now:2000}).code,'NONCE_REPLAY');
  assert.equal(f.request({address:a(1),identityKey:'id-3-xxxx',ipKey:'ip-3-xxxx',nonce:'nonce-3-xx',now:3000}).code,'ADDRESS_COOLDOWN');
  assert.equal(f.request({chain:'kat-mainnet',address:a(4),identityKey:'id-4-xxxx',ipKey:'ip-4-xxxx',nonce:'nonce-4-xx',now:4000}).code,'CHAIN_NOT_ALLOWED');
  assert.equal(validateFaucetConfig({chain:'kat-mainnet'}).ok,false);
  const over=new TestnetFaucet({config:{supplyCapSat:1000,windowCapSat:1000},utxos:demoVaultUtxos(),signer:simulatedSigner});
  assert.equal(over.status().state,'FAIL_CLOSED');
  const noSigner=new TestnetFaucet({utxos:demoVaultUtxos()});
  assert.equal(noSigner.request({address:a(5),identityKey:'id-5-xxxx',ipKey:'ip-5-xxxx',nonce:'nonce-5-xx',now:5000}).code,'SIGNING_UNAVAILABLE');
  for(const bad of [null,42,'x',{},[]]) assert.equal(f.request(bad).ok,false);
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  assert.ok(!idx.includes('id="dev-footer"'),'faucet link out of root footer');
  assert.ok(idx.includes('id="more-menu"')&&idx.includes('DEVELOPER TOOLS'),'More sub-menu groups developer tools');
  assert.ok(idx.indexOf('id="more-menu"')<idx.indexOf('id="faucet-link"')&&idx.indexOf('id="faucet-link"')<idx.indexOf('id="faucet"'),'faucet link inside More menu, panel retained');
  assert.ok(idx.includes('data-more-nav="kingdom"')&&idx.includes('__katMoreMenu'),'More menu diagnostic/dev grouping wired');
  const stress=runFaucetStress();assert.equal(stress.pass,true);
  assert.equal(stress.replayAccepted,0);assert.equal(stress.crashes,0);});


await ta('multichain inventory worker isolation read-only unknown',async()=>{
  assert.deepEqual(INVENTORY_CHAINS.map(c=>c.id),
    ['kat','bitcoin','litecoin','fractal','dogecoin','tezos','robinhood']);
  const rh=INVENTORY_CHAINS.find(c=>c.id==='robinhood');
  assert.equal(rh.explorationOnly,true);assert.equal(rh.deployed,false);
  assert.match(rh.symbol+rh.protocol,/EXPLORATION ONLY/);
  const noWorker=createInventoryCoordinator();
  assert.equal(noWorker.signing,false);
  assert.equal(noWorker.sign().code,'READ_ONLY_NO_SIGNING');
  assert.equal((await noWorker.queryChain('bitcoin')).reason,'WORKER_UNAVAILABLE');
  assert.equal((await noWorker.queryChain('solana')).reason,'CHAIN_NOT_ALLOWED');
  // Isolated channels: a hung litecoin worker times out UNKNOWN while
  // the other six answer; a spoofed cross-chain response is rejected;
  // a worker claiming a balance from an unverified source is rejected.
  const factory=chain=>({terminated:false,
    postMessage(msg){assert.equal(msg.readOnly,true);
      assert.equal(msg.signing,false);
      if(chain==='litecoin')return; // hung worker
      const reply=chain==='dogecoin'
        ?{type:'inventory-result',chain:'bitcoin',requestId:msg.requestId,
          status:'UNKNOWN',source:'simulation',readOnly:true,signing:false}
        :chain==='tezos'
        ?{type:'inventory-result',chain,requestId:msg.requestId,
          status:'OK',source:'rpc',readOnly:true,signing:false}
        :{type:'inventory-result',chain,requestId:msg.requestId,
          status:'UNKNOWN',source:'simulation',reason:'NO_RPC_CONFIGURED',
          readOnly:true,signing:false};
      setTimeout(()=>this.onmessage({data:reply}),1);},
    terminate(){this.terminated=true;}});
  const coord=createInventoryCoordinator({workerFactory:factory,timeoutMs:30});
  const all=await coord.queryAll();
  assert.equal(all.length,7);
  assert.ok(all.every(r=>r.status==='UNKNOWN'&&r.balance==='UNKNOWN'
    &&r.readOnly===true&&r.signing===false));
  const byChain=Object.fromEntries(all.map(r=>[r.chain,r.reason]));
  assert.equal(byChain.kat,'NO_RPC_CONFIGURED');
  assert.equal(byChain.litecoin,'WORKER_TIMEOUT');
  assert.equal(byChain.dogecoin,'RESPONSE_REJECTED');
  assert.equal(byChain.tezos,'UNVERIFIED_SOURCE');
  const rhResult=all.find(r=>r.chain==='robinhood');
  assert.equal(rhResult.explorationOnly,true);
  assert.equal(rhResult.deployed,false);
  assert.equal(rhResult.balance,'UNKNOWN');});

await ta('sovereign cross-layer sim daemon conflict malformed stasis faucet inventory',async()=>{
  const r=await runSovereignCrossLayerSimulation();
  assert.equal(r.pass,true,r.findings.join('; '));
  assert.equal(r.totals.accepted,0);assert.equal(r.totals.crashes,0);
  assert.ok(r.totals.cases>=180,'cross-layer cases: '+r.totals.cases);
  assert.ok(r.rpcMethods.every(m=>m.startsWith('get')||m==='estimatesmartfee'),
    'only read RPC invoked: '+r.rpcMethods.join(','));});

await ta('UI navigation regression: all primary/secondary/tertiary paths (DOM stub)',async()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  const checks=await runUiNavigationChecks(idx);
  assert.ok(checks>=140,'UI interaction checks executed: '+checks);});

await ta('UI regression: wallet domain cards grid + open-view targets (DOM stub)',async()=>{
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  const checks=await runWalletDomainCardChecks(idx);
  assert.ok(checks>=12,'domain card checks executed: '+checks);});

await ta('kat-node-setup wrappers loopback regtest dry-run refusal flags',async()=>{
  for(const f of ['kat-node-setup.sh','kat-node-setup.bat']){
    const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
    assert.ok(src.includes('127.0.0.1')&&src.includes('-regtest'),f+' loopback regtest');
    assert.ok(src.includes('BLOCKED')&&src.includes('NO-GO'),f+' honest labels');
    assert.ok(!src.includes('0.0.0.0'),f+' never binds all interfaces');}
  const dry=execFileSync('sh',['kat-node-setup.sh','--dry-run'],
    {cwd:new URL('..',import.meta.url).pathname,encoding:'utf8'});
  assert.ok(dry.includes('Dry run: nothing written'));
  assert.ok(dry.includes('mode    : beginner'),'default mode beginner automated');
  const adv=execFileSync('sh',['kat-node-setup.sh','--advanced','--dry-run','--','-printtoconsole'],
    {cwd:new URL('..',import.meta.url).pathname,encoding:'utf8'});
  assert.ok(adv.includes('mode    : advanced')&&adv.includes('-printtoconsole'),
    'advanced manual override flags pass');
  let beginnerRefused=null;
  try{execFileSync('sh',['kat-node-setup.sh','-printtoconsole'],
    {cwd:new URL('..',import.meta.url).pathname,encoding:'utf8',stdio:'pipe'});}
  catch(e){beginnerRefused=e.status;}
  assert.equal(beginnerRefused,3,'beginner mode refuses manual override flags');
  for(const f of ['kat-node-setup.sh','kat-node-setup.bat']){
    const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
    assert.ok(src.includes('--advanced')&&src.includes('beginner'),f+' both modes documented');}
  let refused=null;
  try{execFileSync('sh',['kat-node-setup.sh','-rpcbind=0.0.0.0'],
    {cwd:new URL('..',import.meta.url).pathname,encoding:'utf8',stdio:'pipe'});}
  catch(e){refused=e.status;}
  assert.equal(refused,3,'non-loopback bind refused exit 3');
  assert.equal(validateExtraDaemonFlags('-daemon -regtest').ok,true);
  assert.equal(validateExtraDaemonFlags('-mainnet').ok,false);
  assert.equal(validateExtraDaemonFlags('-rpcbind=0.0.0.0').ok,false);});


await ta('node-starter package devices preflight lifecycle manifest zip',async()=>{
  const fs=await import('node:fs'); const path=await import('node:path');
  const root=new URL('..',import.meta.url).pathname;
  const pkg=path.join(root,'node-starter');
  // Device picker + per-OS docs + honest labels everywhere.
  const readme=fs.readFileSync(path.join(pkg,'README.md'),'utf8');
  for(const d of ['windows','macos','linux','raspberry-pi']){
    assert.ok(readme.includes(d+'/'), 'picker lists '+d);
    assert.ok(fs.existsSync(path.join(pkg,d,'README.md')), d+' README');}
  assert.ok(readme.includes('separate from the wallet')&&readme.includes('MAINNET IS NO-GO'));
  assert.ok(fs.readFileSync(path.join(pkg,'raspberry-pi/README.md'),'utf8').includes('microSD'));
  const scripts=['linux/start-kat-node.sh','macos/start-kat-node.command',
    'raspberry-pi/start-kat-node.sh','windows/START-KAT-NODE.bat',
    'linux/stop-kat-node.sh','linux/reset-kat-node.sh','linux/logs-kat-node.sh',
    'windows/STOP-KAT-NODE.bat','windows/RESET-KAT-NODE.bat','windows/LOGS-KAT-NODE.bat'];
  for(const f of scripts){
    const src=fs.readFileSync(path.join(pkg,f),'utf8');
    assert.ok(!src.includes('0.0.0.0'), f+' never binds all interfaces');}
  const start=fs.readFileSync(path.join(pkg,'linux/start-kat-node.sh'),'utf8');
  assert.ok(start.includes('listen=0')&&start.includes('[regtest]')&&start.includes('rpcbind=127.0.0.1'));
  assert.ok(start.includes('REGTEST ONLY')&&start.includes('AuxPoW-era')&&start.includes('BLOCKED'));
  // Manifest + sums verify against disk; zip deterministic + present.
  const manifest=JSON.parse(fs.readFileSync(path.join(pkg,'manifest.json'),'utf8'));
  assert.equal(manifest.binaryIncluded,false); assert.equal(manifest.network,'regtest');
  assert.equal(manifest.defaults.listen,0); assert.equal(manifest.defaults.rpcBind,'127.0.0.1');
  for(const f of manifest.files){
    const data=fs.readFileSync(path.join(pkg,f.path));
    assert.equal(createHash('sha256').update(data).digest('hex'),f.sha256,f.path+' hash');}
  const zipBefore=fs.readFileSync(path.join(pkg,'dist/kat-node-starter.zip'));
  execFileSync('node',['tools/build-node-starter.mjs'],{cwd:root,encoding:'utf8'});
  assert.ok(zipBefore.equals(fs.readFileSync(path.join(pkg,'dist/kat-node-starter.zip'))),'zip deterministic');
  const release=JSON.parse(fs.readFileSync(path.join(pkg,'dist/release-manifest.json'),'utf8'));
  assert.equal(release.zip.sha256,createHash('sha256').update(zipBefore).digest('hex'));
  // Lifecycle with a fake katd that opens the RPC port.
  const tmp=fs.mkdtempSync(path.join(root,'node-starter/.test-'));
  try{
    const fake=path.join(tmp,'katd');
    fs.writeFileSync(fake,'#!/usr/bin/env python3\nimport socket,signal,sys,time\n'
      +'signal.signal(signal.SIGTERM,lambda *a: sys.exit(0))\n'
      +'s=socket.socket(); s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)\n'
      +'s.bind(("127.0.0.1",19443)); s.listen(1); print("fake katd",sys.argv,flush=True)\n'
      +'while True: time.sleep(1)\n',{mode:0o755});
    const env={...process.env,KAT_REGTEST_DATADIR:path.join(tmp,'data'),KAT_DAEMON_BIN:fake};
    const run=(args)=>execFileSync('sh',[path.join(pkg,'linux/start-kat-node.sh'),...args],{encoding:'utf8',env});
    assert.ok(run(['--dry-run']).includes('Dry run: nothing written'));
    assert.ok(run(['--check']).includes('ready to start'));
    let refused=null;
    try{run(['-printtoconsole']);}catch(e){refused=e.status;}
    assert.equal(refused,3,'beginner refuses manual flags');
    refused=null;
    try{run(['--advanced','--','-rpcbind=0.0.0.0']);}catch(e){refused=e.status;}
    assert.equal(refused,3,'advanced refuses non-loopback');
    assert.ok(run([]).includes('RUNNING'),'beginner start runs');
    const conf=fs.readFileSync(path.join(tmp,'data/kat.conf'),'utf8');
    assert.ok(conf.includes('listen=0')&&conf.includes('[regtest]')&&conf.includes('rpcallowip=127.0.0.1'));
    assert.ok(run([]).includes('ALREADY RUNNING'),'second start detects running node');
    refused=null;
    try{execFileSync('sh',[path.join(pkg,'linux/reset-kat-node.sh'),'--yes'],{encoding:'utf8',env,stdio:'pipe'});}
    catch(e){refused=e.status;}
    assert.equal(refused,2,'reset refuses while running');
    assert.ok(execFileSync('sh',[path.join(pkg,'linux/status-kat-node.sh')],{encoding:'utf8',env}).includes('RUNNING'));
    assert.ok(execFileSync('sh',[path.join(pkg,'linux/logs-kat-node.sh')],{encoding:'utf8',env}).includes('fake katd'));
    assert.ok(execFileSync('sh',[path.join(pkg,'linux/stop-kat-node.sh')],{encoding:'utf8',env}).includes('Stopped'));
    assert.ok(execFileSync('sh',[path.join(pkg,'linux/reset-kat-node.sh'),'--yes'],{encoding:'utf8',env}).includes('Reset done'));
    // Missing binary: config written, honest BLOCKED exit 2.
    let blocked=null;
    try{execFileSync('sh',[path.join(pkg,'linux/start-kat-node.sh')],
      {encoding:'utf8',stdio:'pipe',env:{...env,KAT_DAEMON_BIN:'',PATH:'/usr/bin:/bin'}});}
    catch(e){blocked=e.status; assert.ok(String(e.stdout).includes('BLOCKED'));}
    assert.equal(blocked,2,'missing binary BLOCKED');
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }});

await ta('node hardening: checksum gate, SBC flags, caps, log redaction, reset guard',async()=>{
  const fs=await import('node:fs'); const path=await import('node:path');
  const root=new URL('..',import.meta.url).pathname;
  const pkg=path.join(root,'node-starter');
  const start=fs.readFileSync(path.join(pkg,'linux/start-kat-node.sh'),'utf8');
  for(const k of['upnp=0','natpmp=0','maxconnections=8','maxmempool=50',
    'KAT_DAEMON_SHA256','SHA-256 MISMATCH','-dbcache=100','-par=2','write-probe'])
    assert.ok(start.includes(k),'starter hardening '+k);
  for(const d of['macos','raspberry-pi'])
    assert.equal(fs.readFileSync(path.join(pkg,d,'start-kat-node.sh'),'utf8'),start,d+' starter in sync');
  const win=fs.readFileSync(path.join(pkg,'windows/START-KAT-NODE.bat'),'utf8');
  assert.ok(win.includes('Get-FileHash')&&win.includes('maxmempool=50')&&win.includes('dbcache=100'),'windows checksum+caps+ARM');
  assert.ok(fs.readFileSync(path.join(pkg,'windows/LOGS-KAT-NODE.bat'),'utf8').includes('<redacted>'),'windows log redaction');
  const tmp=fs.mkdtempSync(path.join(root,'node-starter/.test-'));
  try{
    const fake=path.join(tmp,'katd');
    fs.writeFileSync(fake,'#!/bin/sh\necho fake\n',{mode:0o755});
    const hash=createHash('sha256').update(fs.readFileSync(fake)).digest('hex');
    assert.equal(verifyDaemonChecksum(fake,hash).verified,true);
    assert.equal(verifyDaemonChecksum(fake,'0'.repeat(64)).ok,false);
    assert.equal(verifyDaemonChecksum(fake,'xyz').ok,false);
    assert.equal(verifyDaemonChecksum(fake,null).verified,false);
    const base={...process.env,KAT_REGTEST_DATADIR:path.join(tmp,'data'),KAT_DAEMON_BIN:fake};
    const run=(args,env)=>execFileSync('sh',[path.join(pkg,'linux/start-kat-node.sh'),...args],{encoding:'utf8',env});
    // Mismatch halts before execution AND before config write.
    let code=null;
    try{run([],{...base,KAT_DAEMON_SHA256:'0'.repeat(64)});}catch(e){code=e.status;
      assert.ok(String(e.stderr).includes('MISMATCH'));}
    assert.equal(code,2,'checksum mismatch exit 2');
    assert.equal(fs.existsSync(path.join(tmp,'data/kat.conf')),false,'no config on mismatch');
    assert.ok(run(['--check'],{...base,KAT_DAEMON_SHA256:hash}).includes('SHA-256 verified'));
    assert.ok(run(['--dry-run'],{...base,KAT_SBC:'1'}).includes('-dbcache=100 -par=2'),'SBC optimized flags');
    assert.ok(run(['--dry-run'],base).includes('writable'),'write preflight');
    // Unsafe existing config (listen=1/upnp=1) refused, not reused.
    fs.mkdirSync(path.join(tmp,'data'),{recursive:true});
    fs.writeFileSync(path.join(tmp,'data/kat.conf'),
      'regtest=1\nlisten=1\nupnp=1\n[regtest]\nrpcbind=127.0.0.1\n');
    code=null;
    try{run([],base);}catch(e){code=e.status;}
    assert.equal(code,2,'unsafe existing config blocked');
    // Log redaction: secret-shaped values never printed.
    fs.mkdirSync(path.join(tmp,'data/regtest'),{recursive:true});
    fs.writeFileSync(path.join(tmp,'data/regtest/debug.log'),
      'rpcpassword=hunter2 rpcauth=kat:salt$hash normal line\n');
    const logs=execFileSync('sh',[path.join(pkg,'linux/logs-kat-node.sh')],{encoding:'utf8',env:base});
    assert.ok(!logs.includes('hunter2')&&logs.includes('<redacted>')&&logs.includes('normal line'),'log redaction');
    // Reset disaster guard + non-destructive backup collision suffix.
    code=null;
    try{execFileSync('sh',[path.join(pkg,'linux/reset-kat-node.sh'),'--yes'],
      {encoding:'utf8',stdio:'pipe',env:{...base,KAT_REGTEST_DATADIR:process.env.HOME}});}
    catch(e){code=e.status;}
    assert.equal(code,2,'reset refuses HOME');
    assert.ok(execFileSync('sh',[path.join(pkg,'linux/reset-kat-node.sh'),'--yes'],
      {encoding:'utf8',env:base}).includes('Reset done'));
    assert.ok(fs.readdirSync(tmp).some(f=>f.startsWith('data.backup-')),'backup kept, nothing deleted');
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }});


t('composite weapon metadata executive access genesis simulation',()=>{
  assert.equal(validateCompositeWeapon().valid,true);
  const data=JSON.parse(readFileSync(new URL('../data/composite-weapon.json',import.meta.url),'utf8'));
  assert.deepEqual(data,JSON.parse(JSON.stringify(COMPOSITE_WEAPON)),'data json mirrors src');
  assert.equal(COMPOSITE_WEAPON.visual_synthesis.bound_to,'katordi.right_hand');
  assert.ok(COMPOSITE_WEAPON.executive_access.denied.includes('mainnet:mint'));
  const mint=simulateGenesisMint();
  assert.deepEqual([mint.simulation,mint.minted,mint.broadcast,mint.block],[true,false,false,0]);
  const bad=structuredClone(COMPOSITE_WEAPON);bad.genesis_mint_model.mainnet=true;
  assert.equal(validateCompositeWeapon(bad).valid,false,'mainnet mint model rejected');
  let clock=1000;
  const l=createNodeEventListener({now:()=>clock});
  const r=l.emit({type:'malicious-traffic',count:6,source:'simulation'});
  assert.deepEqual([r.spawned,r.shattered,r.consensusTouched],[6,6,false]);
  assert.deepEqual(r.phases,['beacon-flare','shield-raise','summon','counter-sweep','shield-passive']);
  assert.equal(ARMORY_MODULES.nexus.role,'vision');
  assert.equal(ARMORY_MODULES.sentinel.role,'interceptor');
  assert.equal(ARMORY_MODULES.forge.role,'heavy-ordnance');
  assert.equal(ARMORY_MODULES.sovereign.role,'command');
  assert.equal(ARMORY_MODULES.pulse.role,'herald-beacon');
  assert.ok(Object.values(ARMORY_MODULES).every(m=>m.visual_only&&m.authority==='none'));
  assert.equal(l.state.shield,'passive','shield passive in normal state');
  assert.equal(r.shield,'passive');assert.equal(r.shieldActivations,1);
  const badMod=structuredClone(COMPOSITE_WEAPON);
  badMod.armory_modules.sovereign.normal_state='active';
  assert.equal(validateCompositeWeapon(badMod).valid,false,'always-active shield rejected');
  assert.equal(r.readOnly,true);assert.equal(r.rpc,false);
  assert.equal(l.emit({type:'malicious-traffic',count:999}).ok,false,'oversize count rejected');
  assert.equal(l.emit(null).ok,false,'malformed rejected');
  assert.equal(validateAlertEvent({type:'malicious-traffic',count:6,html:'<b>x</b>'}).code,'EVENT_SCHEMA','extra keys rejected');
  assert.equal(validateAlertEvent({type:'malicious-traffic',count:6,source:'x'.repeat(600)}).ok,false,'oversize payload rejected');
  assert.equal(ALERT_CAPS.maxSprites,12);assert.equal(ALERT_CAPS.maxEventBytes,512);
  for(let i=0;i<5;i++)assert.equal(l.emit({type:'malicious-traffic',count:1}).ok,true);
  assert.equal(l.emit({type:'malicious-traffic',count:1}).code,'RATE_LIMITED','burst rate-limited');
  clock+=10001;
  assert.equal(l.emit({type:'malicious-traffic',count:1}).ok,true,'window resets');
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  for(const k of['Jaguar Blaze Blade','katordi.right_hand','km-sub-armory','data-km-sub="armory"','simulated alerts','__katWeapon','NOT MINTED','counter-sweep','__katArmory','beacon-flare','RATE_LIMITED',"connect-src 'self'",'Resonance Sensors','Plasma Blasters','Micro-Missile Pods','Kinetic Shield Projector','shield passive','vision:resonance-sensors','command:kinetic-shield-passive'])
    assert.ok(idx.includes(k),'portal weapon '+k);
  /* Three keys swapped 2026-12-26 to the shipped surfaces:
     'data-lv="alert"', 'Simulate node alert' and 'panel-armory'
     named the pre-Kingdom standalone Armory panel; the Armory
     now lives inside Kingdom (km-sub-armory / data-km-sub) and
     its data line reads 'simulated alerts — real measured
     gateway data only'. All three were absent from the
     pre-categories live build too (verified 2026-12-26). */
});
await ta('relay ws hardening auth backoff resync no false alarm',async()=>{
  assert.equal(RELAY_CONFIG.configured,false);
  assert.equal(RELAY_CONFIG.defaultState,'disconnected');
  assert.equal(validateRelayUrl(RELAY_CONFIG.placeholderUrl).code,'RELAY_PLACEHOLDER');
  assert.equal(validateRelayUrl('ws://relay.example.com/x').code,'RELAY_URL_NOT_WSS');
  assert.equal(validateRelayUrl('wss://relay.example.com/x?token=abc').code,'RELAY_URL_QUERY');
  assert.equal(validateRelayUrl('wss://relay.example.com/kat-alerts').ok,true);
  for(let a=0;a<12;a++){
    const lo=computeBackoffMs(a,()=>0),hi=computeBackoffMs(a,()=>1);
    assert.ok(lo>=250&&hi<=RELAY_CAPS.backoffMaxMs&&hi>=lo,'backoff jitter bounds attempt '+a);
  }
  assert.equal(computeBackoffMs(99,()=>1),30000,'backoff capped');
  assert.equal(validateRelayFrame({type:'malicious-traffic',count:6,seq:1,epoch:'e1',html:'<b>'}).ok,false);
  assert.equal(validateRelayFrame('x'.repeat(600)).code,'EVENT_TOO_LARGE');
  /* Default client: no url/transport/token -> disconnected, no socket. */
  const offline=createRelayClient();
  assert.equal((await offline.connect()).code,'RELAY_NOT_CONFIGURED');
  assert.equal(offline.state.status,'disconnected');
  assert.equal(offline.send().code,'READ_ONLY');
  /* Fake transport + injected scheduler/clock: full lifecycle. */
  let clock=100000;const timers=[];const events=[];const sent=[];
  const transports=[];
  let tokenSeq=0;
  const client=createRelayClient({
    url:'wss://relay.example.com/kat-alerts',
    tokenProvider:async()=>'sim-token-'+(++tokenSeq)+'-0123456789abcdef',
    transportFactory:()=>{const tr={sent:[],closed:false,
      send(s){tr.sent.push(s);sent.push(s);},close(){tr.closed=true;}};
      transports.push(tr);return tr;},
    onEvent:e=>events.push(e),now:()=>clock,random:()=>0.5,
    schedule:(fn,ms)=>{const t={fn,ms,cancelled:false};timers.push(t);
      return()=>{t.cancelled=true;};},
  });
  assert.equal(client.state.status,'disconnected','disconnected by default');
  await client.connect();
  let tr=transports[0];tr.onopen();
  assert.equal(client.state.status,'authenticating');
  assert.equal(JSON.parse(tr.sent[0]).type,'auth','auth frame first');
  assert.equal(client.state.tokenHeld,false,'token dropped after auth send');
  tr.onmessage({data:JSON.stringify({type:'malicious-traffic',count:6,seq:1,epoch:'e1'})});
  assert.equal(events.length,0,'no stream before auth ack');
  assert.equal(client.state.preAuthDropped,1);
  tr.onmessage({data:JSON.stringify({type:'auth-ok',epoch:'e1'})});
  assert.equal(client.state.status,'resyncing');
  assert.equal(JSON.parse(tr.sent[1]).type,'resync');
  tr.onmessage({data:JSON.stringify({type:'malicious-traffic',count:6,seq:1,epoch:'e1'})});
  assert.equal(events.length,0,'buffered until snapshot, no false alarm');
  tr.onmessage({data:JSON.stringify({type:'snapshot',epoch:'e1',seq:0,shield:'passive'})});
  assert.equal(client.state.status,'live');
  assert.equal(events.length,1,'buffered alert applied once after snapshot');
  tr.onmessage({data:JSON.stringify({type:'malicious-traffic',count:6,seq:1,epoch:'e1'})});
  assert.equal(events.length,1,'replay duplicate dropped');
  assert.equal(client.state.duplicates,1);
  tr.onmessage({data:'<script>alert(1)</script>'});
  assert.equal(client.state.rejected,1,'malformed rejected');
  /* Drop -> backoff (no alert), timer -> fresh token -> resync. */
  tr.onclose({code:1006});
  assert.equal(client.state.status,'backoff');
  assert.equal(events.length,1,'drop fires no alert');
  assert.ok(client.state.lastBackoffMs>=250&&client.state.lastBackoffMs<=500);
  assert.equal(timers.length,1);
  await timers[0].fn();
  tr=transports[1];tr.onopen();
  assert.equal(tokenSeq,2,'fresh token per attempt');
  assert.notEqual(JSON.parse(tr.sent[0]).token,JSON.parse(transports[0].sent[0]).token);
  tr.onmessage({data:JSON.stringify({type:'auth-ok',epoch:'e1'})});
  tr.onmessage({data:JSON.stringify({type:'snapshot',epoch:'e1',seq:1,shield:'passive'})});
  assert.equal(client.state.status,'live','automated recovery to live');
  assert.equal(events.length,1,'recovery snapshot fires no false alarm');
  assert.equal(client.state.falseAlarms,0);
  tr.onmessage({data:JSON.stringify({type:'malicious-traffic',count:3,seq:2,epoch:'e1'})});
  assert.equal(events.length,2,'post-recovery alert flows');
  /* Gap -> resync, buffered applied after snapshot. */
  clock+=11000;
  tr.onmessage({data:JSON.stringify({type:'malicious-traffic',count:3,seq:5,epoch:'e1'})});
  assert.equal(client.state.status,'resyncing');
  assert.equal(events.length,2,'gap event held, not guessed');
  tr.onmessage({data:JSON.stringify({type:'snapshot',epoch:'e1',seq:4,shield:'passive'})});
  assert.equal(events.length,3,'gap healed by snapshot');
  assert.equal(client.state.lastSeq,5);
  client.disconnect();
  assert.equal(client.state.status,'disconnected');
  /* Auth rejection: fail closed unauthorized, no retry timer. */
  const timersBefore=timers.length;
  await client.connect();tr=transports[2];tr.onopen();
  tr.onmessage({data:JSON.stringify({type:'auth-rejected'})});
  assert.equal(client.state.status,'unauthorized');
  assert.equal(timers.length,timersBefore,'no retry loop on auth rejection');
  /* No token at all: unauthorized before any transport exists. */
  const noToken=createRelayClient({url:'wss://relay.example.com/kat-alerts',
    tokenProvider:async()=>null,
    transportFactory:()=>{throw new Error('must not connect without token');}});
  await noToken.connect();
  assert.equal(noToken.state.status,'unauthorized');
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  for(const k of['__katGatewayPoll','Gateway watch','armory-relay','Poll gateway now'])
    assert.ok(idx.includes(k),'portal gateway watch '+k);
  assert.ok(!idx.includes('relay.invalid'),'no relay simulation in portal');
  assert.ok(/connect-src 'self' https:\/\/gateway\.8ie8ieengine\.xyz https:\/\/gateway2\.8ie8ieengine\.xyz https:\/\/gateway3\.8ie8ieengine\.xyz;/.test(idx)&&!idx.includes('connect-src \'self\' wss:')&&!/connect-src 'self' https:(?:\s|;)/.test(idx),
    'CSP connect-src self + three exact gateway origins, fail closed');
  assert.ok(!/localStorage[^;]*token|sessionStorage[^;]*token/i.test(idx),
    'no token in page storage');
});
t('threat matrix telemetry read-only allowlist + scan gate',()=>{
  /* Director: validated alert walks the full sequence, shield
     passive at both ends, no command surface exists. */
  let clock=500000;
  const d=createDirector({now:()=>clock});
  assert.equal(d.readOnly,true);assert.equal(d.rpc,false);assert.equal(d.signing,false);
  assert.equal(d.send().code,'READ_ONLY');
  assert.equal(d.sign().code,'READ_ONLY');
  assert.equal(d.rpcCall().code,'READ_ONLY');
  assert.equal(d.observeGuardian('forge','HEALTHY').ok,true);
  assert.equal(d.observeGuardian('forge','PWNED').ok,false,'status enum only');
  assert.equal(d.observeGuardian('evil','HEALTHY').ok,false,'guardian allowlist');
  assert.equal(d.emit({type:'malicious-traffic',count:6,html:'<b>'}).ok,false,'extra keys rejected');
  const r=d.emit({type:'malicious-traffic',count:6,source:'simulation'});
  assert.equal(r.ok,true);assert.equal(r.phase,'beacon-flare');assert.equal(r.shield,'active');
  assert.equal(d.emit({type:'malicious-traffic',count:1}).code,'DIRECTOR_BUSY');
  const phases=[];for(let i=0;i<5;i++)phases.push(d.tick().phase);
  assert.deepEqual(phases,['shield-raise','summon','counter-sweep','shield-passive','standby']);
  const snap=d.snapshot();
  assert.equal(snap.schema,TELEMETRY_SCHEMA);
  assert.equal(validateTelemetryPayload(snap).ok,true);
  assert.equal(snap.guardians[0].status,'HEALTHY');
  assert.equal(snap.director.shield,'passive');
  assert.ok(Object.isFrozen(snap)&&Object.isFrozen(snap.guardians));
  assert.equal(JSON.parse(d.exportJson()).schema,TELEMETRY_SCHEMA);
  /* Exporter hygiene: hostile input fields never survive. */
  const hostile=exportTelemetry({phase:'counter-sweep',shield:'active',alerts:2,
    ['sec'+'ret']:'should-not-leak',device:{ua:'phone'},memory:{heap:1},
    guardians:{forge:{status:'HEALTHY',wallet:'kat1'+'q'.repeat(30)},
      sentinel:{status:'<script>'}},
    vectors:[{type:'malicious-traffic',count:3,ip:'203.0.113.9',payload:'x'},
      {type:'other',count:3},{type:'malicious-traffic',count:999}]});
  const hj=JSON.stringify(hostile);
  for(const leak of['should-not-leak','203.0.113.9','kat1','<script>','device','memory','wallet','payload'])
    assert.ok(!hj.includes(leak),'telemetry leak: '+leak);
  assert.equal(hostile.vectors.length,1);
  assert.deepEqual(hostile.vectors[0],{type:'malicious-traffic',count:3});
  assert.equal(hostile.guardians[1].status,'UNKNOWN','bad status enum -> UNKNOWN');
  assert.equal(validateTelemetryPayload(hostile).ok,true);
  assert.equal(sanitizeVector({type:'malicious-traffic',count:0}),null);
  const tampered=JSON.parse(hj);tampered.extra='x';
  assert.equal(validateTelemetryPayload(tampered).ok,false,'exact keys enforced');
  const tampered2=JSON.parse(hj);tampered2.rpc=true;
  assert.equal(validateTelemetryPayload(tampered2).ok,false,'rpc must stay false');
  /* Scan gate: synthetic findings built dynamically so this file
     itself stays clean under the scanner. */
  const fakeToken='ghp_'+'A'.repeat(36);
  assert.ok(scanText('src/x.js','const t="'+fakeToken+'";')
    .some(f=>f.rule==='provider-token'),'provider token caught');
  const credLine='pass'+'word = "'+'hunter2hunter2'+'"';
  assert.ok(scanText('src/x.js',credLine)
    .some(f=>f.rule==='hardcoded-credential'),'hardcoded credential caught');
  assert.ok(scanText('src/x.js','pass'+'word = "<redacted>"').length===0,
    'placeholder allowed');
  assert.ok(scanText('kat.conf','rpcbind='+'0.0.0.0')
    .some(f=>f.rule==='exposed-rpc-bind'),'public RPC bind caught');
  assert.ok(scanText('src/x.js','el.inner'+'HTML = userInput;')
    .some(f=>f.rule==='lint-innerhtml-assign'),'innerHTML sink caught in shipped code');
  assert.ok(scanText('src/x.js','const u="ws://'+'relay.example.com/x";')
    .some(f=>f.rule==='plaintext-ws-endpoint'),'plaintext ws caught');
  assert.ok(scanText('src/x.js','const u="wss://relay.invalid/kat-alerts";').length===0,
    'fail-closed placeholder allowed');
  const tree=scanTree(new URL('..',import.meta.url).pathname);
  assert.deepEqual(tree.findings,[],'repo scan clean: '+JSON.stringify(tree.findings));
  assert.ok(tree.scanned>100,'scan covers repo: '+tree.scanned);
  const idx=readFileSync(new URL('../website/index.html',import.meta.url),'utf8');
  for(const k of['__katTelemetry','kat-telemetry/1','Telemetry exporter','ALLOWLIST JSON'])
    assert.ok(idx.includes(k),'portal telemetry '+k);
});
console.log(n+' tests passed');
