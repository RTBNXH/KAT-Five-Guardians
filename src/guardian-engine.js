// Canonical Five Guardians engine (KAT-2026-012/013/020/021/024).
// SINGLE SOURCE: portal embeds this file verbatim (export-stripped) via
// tools/build-website.mjs with a version+sha256 stamp; src/state.js,
// src/fusion.js and src/guardians.js are re-export shims, never copies.
// Rules: UNKNOWN never HEALTHY; mock/simulated never HEALTHY or fusion;
// missing required signal = UNKNOWN; stale/null timestamps never fresh;
// fusion READY/FUSED only when all five are independently verified
// (distinct probe domains), nominal, fresh, and ownership-eligible.
// SOVEREIGN only presents the other four; it can never override them.
// Visual preview progress is separate and always labeled NOT EARNED.
export const GUARDIAN_ENGINE_VERSION='guardian-engine/2.0.0-phase-b';
export const HEALTH=['HEALTHY','DEGRADED','DOWN','UNKNOWN','STALE'];
export const VERIFICATION_LEVELS=['UNAVAILABLE','SOURCE_IDENTIFIED','RESPONSE_VALIDATED',
 'NETWORK_VERIFIED','CORROBORATED','STALE','CONFLICTING'];
export const SEVERITIES=['NOMINAL','NOTICE','WARNING','CRITICAL','UNKNOWN'];
export const GUARDIANS=[
 {id:'forge',name:'FORGE',role:'Creator',part:'right arm',subsystem:'etch-inscribe',color:'#e07b2a'},
 {id:'sentinel',name:'SENTINEL',role:'Protector',part:'left arm',subsystem:'mempool-watch',color:'#3fa7c4'},
 {id:'pulse',name:'PULSE',role:'Life Force',part:'torso',subsystem:'block-heartbeat',color:'#c44fd8'},
 {id:'nexus',name:'NEXUS',role:'Connector',part:'hips and legs',subsystem:'indexer-relay',color:'#2fbf8f'},
 {id:'sovereign',name:'SOVEREIGN',role:'Leader',part:'head',subsystem:'explorer-command',color:'#e8b84a'}];
// 150s DigiShield target
export const BLOCK_TIME_MS=150000;
// stale after >5 block-times
export const STALE_AFTER_MS=5*BLOCK_TIME_MS;
export const SENTINEL_THRESHOLDS={depthWarn:250,depthCritical:1500,feeWarn:10,feeCritical:50};
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
const isHash=v=>typeof v==='string'&&/^[0-9a-f]{64}$/i.test(v);
const VERIFY_WEIGHT={CORROBORATED:1,NETWORK_VERIFIED:.9,RESPONSE_VALIDATED:.7,
 SOURCE_IDENTIFIED:.5,CONFLICTING:.3,STALE:.4,UNAVAILABLE:0};

export function normalizeState(g,obs,now=Date.now()){
  const base={stateKey:'guardian.'+g.id,visualOnly:true,authority:'NONE',consensusTouched:false,
    guardianId:g.id,guardianName:g.name,subsystem:g.subsystem,operationalStatus:'UNKNOWN',
    healthStatus:'UNKNOWN',subsystemHealth:'UNKNOWN',capabilityReadiness:'UNAVAILABLE',
    authorization:'NOT_AUTHORIZED',observation:null,source:null,probeId:null,signalSources:[],
    observedAt:null,lastSuccessfulUpdate:null,latency:null,confidence:0,severity:'UNKNOWN',
    anomalySeverity:null,anomalyConfidence:null,verificationStatus:'UNAVAILABLE',verified:false,
    simulated:false,networkId:null,environment:'UNVERIFIED',missing:[],signals:{},
    engineVersion:GUARDIAN_ENGINE_VERSION,dataVersion:3,errors:[]};
  if(!obs||typeof obs!=='object')return{...base,missing:['observation'],errors:['no observation']};
  const simulated=obs.simulated===true||obs.source==='mock'||obs.networkId==='mock'||
    obs.verificationStatus==='SIMULATED';
  let verification=VERIFICATION_LEVELS.includes(obs.verificationStatus)?obs.verificationStatus
    :(obs.source?'SOURCE_IDENTIFIED':'UNAVAILABLE');
  if(simulated&&['NETWORK_VERIFIED','CORROBORATED','RESPONSE_VALIDATED'].includes(verification))
    verification='SOURCE_IDENTIFIED';
  const missing=Array.isArray(obs.missing)?obs.missing.map(String):[];
  const s={...base,observation:obs.observation??null,source:obs.source??null,simulated,missing,
    probeId:typeof obs.probeId==='string'?obs.probeId:null,
    signalSources:Array.isArray(obs.signalSources)?obs.signalSources.map(String):[],
    signals:(obs.signals&&typeof obs.signals==='object')?obs.signals:{},
    observedAt:isNum(obs.observedAt)?obs.observedAt:null,
    lastSuccessfulUpdate:isNum(obs.lastSuccessfulUpdate)?obs.lastSuccessfulUpdate:null,
    latency:isNum(obs.latency)?obs.latency:null,
    networkId:['NETWORK_VERIFIED','CORROBORATED'].includes(verification)&&!simulated?(obs.networkId??null):null,
    environment:['NETWORK_VERIFIED','CORROBORATED'].includes(verification)&&!simulated?(obs.networkId??'UNVERIFIED'):'UNVERIFIED',
    verificationStatus:verification,
    capabilityReadiness:obs.capabilityReadiness==='AVAILABLE'&&!simulated&&!missing.length?'AVAILABLE':'UNAVAILABLE',
    authorization:obs.authorization==='AUTHORIZED'?'AUTHORIZED':'NOT_AUTHORIZED',
    anomalySeverity:SEVERITIES.includes(obs.anomalySeverity)?obs.anomalySeverity:null,
    anomalyConfidence:isNum(obs.anomalyConfidence)?obs.anomalyConfidence:null,
    errors:Array.isArray(obs.errors)?obs.errors.map(String):[]};
  const completeness=isNum(obs.completeness)?Math.max(0,Math.min(1,obs.completeness))
    :(missing.length?0:1);
  // Confidence is computed from verification x signal completeness.
  // No invented default: unverified/incomplete input earns ~0.
  s.confidence=Math.round((VERIFY_WEIGHT[verification]??0)*completeness*100)/100;
  if(simulated){
    s.healthStatus='UNKNOWN';s.operationalStatus='UNKNOWN';s.confidence=0;
    s.capabilityReadiness='UNAVAILABLE';s.severity='UNKNOWN';
    if(!s.errors.includes('simulated/mock data: health not earned'))
      s.errors.push('simulated/mock data: health not earned');
  }else if(obs.ok===false&&s.source&&(!missing.length||obs.measuredFailure===true)){
    // A measured failure is DOWN/DEGRADED even without timestamps.
    // Missing required fields are UNKNOWN unless the probe itself was
    // attempted against a source and explicitly failed.
    if(obs.reachable===true){s.healthStatus='DEGRADED';s.operationalStatus='DEGRADED';s.severity='WARNING';}
    else{s.healthStatus='DOWN';s.operationalStatus='UNAVAILABLE';s.severity='CRITICAL';}
  }else if(!s.source||missing.length||s.observedAt===null||s.lastSuccessfulUpdate===null){
    // Unmeasured is UNKNOWN, never HEALTHY and never fresh.
    s.healthStatus='UNKNOWN';s.operationalStatus='UNKNOWN';s.severity='UNKNOWN';
    if(!s.source)s.verificationStatus='UNAVAILABLE';
    if(s.observedAt===null&&!missing.includes('observedAt'))s.missing.push('observedAt');
    if(s.lastSuccessfulUpdate===null&&!missing.includes('lastSuccessfulUpdate'))
      s.missing.push('lastSuccessfulUpdate');
  }else if(s.observedAt>now+60000||s.lastSuccessfulUpdate>now+60000){
    s.healthStatus='UNKNOWN';s.operationalStatus='UNKNOWN';s.severity='UNKNOWN';
    s.verificationStatus='CONFLICTING';s.errors.push('timestamp in future');
  }else if(obs.ok===true&&obs.degraded===true){
    s.healthStatus='DEGRADED';s.operationalStatus='DEGRADED';s.severity='WARNING';
  }else if(obs.ok===true){
    s.healthStatus='HEALTHY';s.operationalStatus='OPERATIONAL';s.severity='NOMINAL';
  }else if(obs.ok===false&&obs.reachable===true){
    s.healthStatus='DEGRADED';s.operationalStatus='DEGRADED';s.severity='WARNING';
  }else if(obs.ok===false){
    s.healthStatus='DOWN';s.operationalStatus='UNAVAILABLE';s.severity='CRITICAL';
  }
  if(s.anomalySeverity&&!simulated){s.severity=s.anomalySeverity;
    if(s.anomalyConfidence!==null&&s.healthStatus!=='UNKNOWN')
      s.confidence=Math.min(s.confidence||s.anomalyConfidence,s.anomalyConfidence);}
  const staleAfter=isNum(obs.staleAfterMs)?obs.staleAfterMs:STALE_AFTER_MS;
  if(!simulated&&s.lastSuccessfulUpdate!==null&&now-s.lastSuccessfulUpdate>staleAfter&&
     ['HEALTHY','DEGRADED'].includes(s.healthStatus)){
    s.healthStatus='STALE';s.operationalStatus='STALE';
    s.confidence=Math.min(s.confidence,.4);
    if(s.verificationStatus!=='CONFLICTING')s.verificationStatus='STALE';
    if(!s.anomalySeverity)s.severity='WARNING';}
  s.verified=!simulated&&s.healthStatus==='HEALTHY'&&!s.missing.length&&
    ['NETWORK_VERIFIED','CORROBORATED'].includes(s.verificationStatus)&&!!s.probeId;
  s.subsystemHealth=s.healthStatus;
  return s;}

export class GuardianStateEngine{
  constructor(){this.states=new Map(GUARDIANS.map(g=>[g.id,normalizeState(g,null)]));
    this.listeners=new Set();}
  update(id,obs,now){const nid=String(id).toLowerCase().replace(/^guardian\./,'');
    const g=GUARDIANS.find(x=>x.id===nid);if(!g)throw new Error('unknown guardian '+id);
    const s=normalizeState(g,obs,now);this.states.set(nid,s);
    for(const f of this.listeners)f(s,this.all());return s;}
  get(id){return this.states.get(String(id).toLowerCase().replace(/^guardian\./,''));}
  all(){return GUARDIANS.map(g=>this.states.get(g.id));}
  onChange(f){this.listeners.add(f);return()=>this.listeners.delete(f);}
  allHealthy(){return this.all().every(s=>s.healthStatus==='HEALTHY');}
  allVerified(){return this.all().every(s=>s.verified);}
  represented(){return this.all().filter(s=>s.healthStatus!=='UNKNOWN').length;}
}

// SENTINEL anomaly: depth + fee (feeRateSatPerVb wired, Katoshi/vB).
// Absent fee data never invents a rate; guardian layer treats it missing.
export function sentinelAnomaly(mempool,thresholds=SENTINEL_THRESHOLDS){
  const depth=mempool&&(isNum(mempool.total)?mempool.total:isNum(mempool.size)?mempool.size
    :isNum(mempool.mempoolTx)?mempool.mempoolTx:undefined);
  if(!isNum(depth))return{level:'UNKNOWN',confidence:0,depth:null,feeRate:null,
    feeRateSatPerVb:null,observation:'mempool depth not reported'};
  let feeRate=null;
  if(isNum(mempool.feeRateSatPerVb))feeRate=mempool.feeRateSatPerVb;
  else if(isNum(mempool.feeRate))feeRate=mempool.feeRate;
  else if(isNum(mempool.totalFeeSat)&&isNum(mempool.totalVsize)&&mempool.totalVsize>0)
    feeRate=mempool.totalFeeSat/mempool.totalVsize;
  else if(isNum(mempool.totalFeeSat)&&isNum(mempool.bytes)&&mempool.bytes>0)
    feeRate=mempool.totalFeeSat/mempool.bytes;
  else if(isNum(mempool.mempoolMinFeeSatPerVb))feeRate=mempool.mempoolMinFeeSatPerVb;
  else if(isNum(mempool.minRelayFeeSatPerVb))feeRate=mempool.minRelayFeeSatPerVb;
  const bytes=isNum(mempool.bytes)?mempool.bytes:isNum(mempool.totalVsize)?mempool.totalVsize:null;
  const feeWarn=thresholds.feeWarn??Infinity,feeCritical=thresholds.feeCritical??Infinity;
  // Congestion level from calibrated depth+fee thresholds; bytes are
  // reported as a signal (portal threat layer watches byte size too).
  let level='NOMINAL';
  if(depth>=thresholds.depthCritical||
     (feeRate!==null&&feeRate>=feeCritical&&depth>=thresholds.depthWarn))level='CRITICAL';
  else if(depth>=thresholds.depthWarn||
     (feeRate!==null&&feeRate>=feeWarn&&depth>=thresholds.depthWarn/2))level='WARNING';
  return{level,confidence:feeRate===null?.4:.9,depth,feeRate,feeRateSatPerVb:feeRate,bytes,
    observation:'mempool depth '+depth+(bytes!==null?' '+bytes+' B':'')+
      (feeRate!==null?' fee '+feeRate.toFixed(2)+' Katoshi/vB':' fee not reported')+
      ' -> '+level};}

const sigBase=(sig,probeId)=>({source:sig&&sig.source?sig.source:null,
  probeId:(sig&&sig.probeId)||probeId,
  signalSources:(sig&&sig.signalSources)||[probeId],
  observedAt:sig?sig.observedAt:undefined,
  lastSuccessfulUpdate:sig?sig.lastSuccessfulUpdate:undefined,
  simulated:!!sig&&(sig.simulated===true||sig.source==='mock'),
  verificationStatus:sig?sig.verificationStatus:undefined,
  networkId:sig?sig.networkId:undefined,latency:sig?sig.latency:undefined});
const missingOf=(pairs)=>pairs.filter(([,v])=>v===undefined||v===null||v===false&&false).map(([k])=>k);

// Pure signal evaluation: one independent probe domain per guardian.
// signals: {forge,sentinel,pulse,nexus,sovereign?} raw measured fields
// plus source/observedAt/lastSuccessfulUpdate/verificationStatus/simulated.
export function evaluateGuardianSignals(signals={},now=Date.now()){
  const out={};
  // PULSE: height/tip/peers/sync/staleness
  {const d=signals.pulse||{};
   const height=isNum(d.height)?d.height:isNum(d.blocks)?d.blocks:null;
   const tipHash=d.bestHash||d.tipHash||d.hash||null;
   const tipTime=isNum(d.tipTime)?(d.tipTime<1e12?d.tipTime*1000:d.tipTime)
     :isNum(d.tipTimestamp)?(d.tipTimestamp<1e12?d.tipTimestamp*1000:d.tipTimestamp):null;
   const missing=missingOf([['height',height],['tipHash',isHash(tipHash)?tipHash:null],
     ['peers',isNum(d.peers)?d.peers:null],['headers',isNum(d.headers)?d.headers:null],
     ['tipTime',tipTime],['genesisHash',isHash(d.genesisHash)?d.genesisHash:null]]);
   const gap=isNum(d.headers)&&height!==null?d.headers-height:null;
   const tipAge=tipTime!==null?now-tipTime:null;
   const degraded=!missing.length&&(d.peers<2||gap>2||d.initialBlockDownload===true||
     d.reorgDetected===true);
   const staleTip=tipAge!==null&&tipAge>STALE_AFTER_MS;
   out.pulse={...sigBase(d,'pulse:chain-tip'),ok:!missing.length,reachable:d.reachable!==false,
     measuredFailure:d.probeFailed===true&&!!d.source,
     degraded:degraded||staleTip,missing,completeness:1-missing.length/6,
     observation:missing.length?'pulse missing '+missing.join(',')
       :'height '+height+' peers '+d.peers+' header-gap '+gap+' tip-age '+
         Math.round(tipAge/1000)+'s'+(staleTip?' STALE TIP':''),
     anomalySeverity:d.reorgDetected===true?'CRITICAL':null,
     anomalyConfidence:d.reorgDetected===true?.9:null,
     signals:{height,tipHash,peers:d.peers??null,headers:d.headers??null,headerGap:gap,
       tipAgeMs:tipAge,initialBlockDownload:d.initialBlockDownload===true,
       reorgDetected:d.reorgDetected===true},
     errors:[...(staleTip?['tip older than 5 block-times']:[]),
       ...(d.reorgDetected===true?['REORG detected']:[])]};
   if(staleTip&&!missing.length){out.pulse.ok=true;
     out.pulse.lastSuccessfulUpdate=Math.min(out.pulse.lastSuccessfulUpdate??now,
       now-STALE_AFTER_MS-1);}}
  // SENTINEL: mempool depth/fee/congestion
  {const d=signals.sentinel||{};const a=sentinelAnomaly(d,d.thresholds);
   const missing=[];if(a.depth===null)missing.push('mempoolDepth');
   if(a.feeRateSatPerVb===null)missing.push('feeRateSatPerVb');
   if(a.bytes===null)missing.push('mempoolBytes');
   out.sentinel={...sigBase(d,'sentinel:mempool'),ok:!missing.length,
     reachable:d.reachable!==false,measuredFailure:d.probeFailed===true&&!!d.source,
     missing,completeness:1-missing.length/3,
     observation:a.observation,anomalySeverity:a.level==='UNKNOWN'?null:a.level,
     anomalyConfidence:a.confidence,
     signals:{depth:a.depth,feeRateSatPerVb:a.feeRateSatPerVb,bytes:a.bytes,anomaly:a.level}};}
  // FORGE: creation/etch/inscribe/fee/listing/UTXO readiness
  {const d=signals.forge||{};
   const feeRate=isNum(d.feeRateSatPerVb)?d.feeRateSatPerVb:null;
   const missing=missingOf([
     ['creation',d.creationReady===true?true:d.creationReady===false?'measured-false':null],
     ['etch',isNum(d.runeCount)?d.runeCount:null],
     ['inscribe',isNum(d.inscriptionCount)?d.inscriptionCount:null],
     ['fee',feeRate!==null&&feeRate>0&&(d.feeRecipient||d.feeModel)?feeRate:null],
     ['listing',isNum(d.activeListings)?d.activeListings:null],
     ['utxo',isNum(d.utxoSpendableSat)&&isNum(d.utxoProtectedCount)&&
       d.utxoClassified===true?d.utxoSpendableSat:null]]);
   const measuredDown=d.creationReady===false||(isNum(d.utxoSpendableSat)&&d.utxoSpendableSat<=0);
   out.forge={...sigBase(d,'forge:creation'),ok:!missing.length&&!measuredDown,
     reachable:d.reachable!==false,measuredFailure:d.probeFailed===true&&!!d.source,
     degraded:measuredDown&&!missing.length,
     missing,completeness:1-missing.length/6,
     capabilityReadiness:!missing.length&&!measuredDown?'AVAILABLE':'UNAVAILABLE',
     authorization:d.authorization==='AUTHORIZED'?'AUTHORIZED':'NOT_AUTHORIZED',
     observation:missing.length?'forge missing '+missing.join(',')
       :'etch runes '+d.runeCount+' inscriptions '+d.inscriptionCount+' listings '+
         d.activeListings+' fee '+feeRate+' Katoshi/vB spendableUTXO '+d.utxoSpendableSat+
         ' protected '+d.utxoProtectedCount,
     signals:{runeCount:d.runeCount??null,inscriptionCount:d.inscriptionCount??null,
       activeListings:d.activeListings??null,feeRateSatPerVb:feeRate,
       utxoSpendableSat:d.utxoSpendableSat??null,utxoProtectedCount:d.utxoProtectedCount??null}};}
  // NEXUS: indexer completeness/gateway agreement/registry
  {const d=signals.nexus||{};
   const lag=isNum(d.height)&&isNum(d.indexerHeight)?d.height-d.indexerHeight:null;
   const gws=Array.isArray(d.gateways)?d.gateways:[];
   const valid=gws.filter(x=>x&&isNum(x.height)&&isHash(x.bestHash)&&isHash(x.genesisHash));
   const genesisSet=new Set(valid.map(x=>x.genesisHash));
   const heights=valid.map(x=>x.height);
   const heightGap=heights.length?Math.max(...heights)-Math.min(...heights):null;
   const sameHeight=valid.filter(x=>x.height===Math.max(...heights,0));
   const hashAgree=sameHeight.length>0&&new Set(sameHeight.map(x=>x.bestHash)).size===1;
   const agree=valid.length>=2&&genesisSet.size===1&&heightGap!==null&&heightGap<=1&&hashAgree;
   const disagree=valid.length>=2&&!agree;
   const counts=[d.inscriptionCount,d.runeCount,d.domainCount];
   const missing=missingOf([['indexerHeight',isNum(d.indexerHeight)?d.indexerHeight:null],
     ['height',isNum(d.height)?d.height:null],
     ['registryCounts',counts.every(isNum)?counts:null],
     ['gatewayAgreement',valid.length>=2?valid.length:null]]);
   // Completeness: secondary indexer counts vs primary, when reported.
   let completenessRatio=isNum(d.completenessRatio)?d.completenessRatio:null;
   if(completenessRatio===null&&isNum(d.secondaryInscriptionCount)&&
      isNum(d.inscriptionCount)&&d.inscriptionCount>0)
     completenessRatio=d.secondaryInscriptionCount/d.inscriptionCount;
   const incomplete=completenessRatio!==null&&completenessRatio<0.99;
   const degraded=!missing.length&&(lag>0||disagree||incomplete||
     (d.indexerState&&d.indexerState!=='synced'));
   out.nexus={...sigBase(d,'nexus:indexer-gateways'),ok:!missing.length,
     reachable:d.reachable!==false,measuredFailure:d.probeFailed===true&&!!d.source,
     degraded,missing,completeness:1-missing.length/4,
     verificationStatus:disagree?'CONFLICTING':(agree&&d.verificationStatus==='NETWORK_VERIFIED'
       ?'CORROBORATED':d.verificationStatus),
     observation:missing.length?'nexus missing '+missing.join(',')
       :'indexer lag '+lag+' gateways '+valid.length+' agree '+agree+
         ' registry insc/runes/domains '+counts.join('/')+
         (completenessRatio!==null?' completeness '+(completenessRatio*100).toFixed(1)+'%':''),
     signals:{indexerHeight:d.indexerHeight??null,lag,gatewayCount:valid.length,
       gatewayAgreement:agree,registryCounts:counts,completenessRatio},
     errors:disagree?['gateway disagreement']:incomplete?['indexer completeness below 99%']:[]};}
  const engine=new GuardianStateEngine();
  for(const id of['forge','sentinel','pulse','nexus'])engine.update(id,out[id],now);
  // SOVEREIGN: presents verified others, no override. Explorer route
  // health may only degrade it further, never upgrade another lion.
  {const d=signals.sovereign||{};const others=['forge','sentinel','pulse','nexus']
     .map(id=>engine.get(id));
   const anyUnknown=others.some(s=>s.healthStatus==='UNKNOWN');
   const anyBad=others.some(s=>['DEGRADED','DOWN','STALE'].includes(s.healthStatus));
   const allVerified=others.every(s=>s.verified);
   const routesOk=d.routesOk===undefined?null:d.routesOk===true;
   const missing=[];
   if(anyUnknown)missing.push('verifiedOthers');
   if(routesOk===null)missing.push('explorerRoutes');
   const simulated=others.some(s=>s.simulated)||d.simulated===true||d.source==='mock';
   const obs={...sigBase(d,'sovereign:presentation'),
     source:d.source||(others.find(s=>s.source)||{}).source||null,
     observedAt:isNum(d.observedAt)?d.observedAt:Math.min(...others.map(s=>s.observedAt??Infinity)),
     lastSuccessfulUpdate:isNum(d.lastSuccessfulUpdate)?d.lastSuccessfulUpdate
       :Math.min(...others.map(s=>s.lastSuccessfulUpdate??Infinity)),
     simulated,missing,completeness:others.filter(s=>s.verified).length/4,
     verificationStatus:allVerified&&!simulated?'CORROBORATED':d.verificationStatus,
     ok:!anyUnknown&&allVerified&&routesOk===true,
     degraded:!anyUnknown&&(!allVerified||anyBad||routesOk===false),
     reachable:true,
     observation:'presents '+others.map(s=>s.guardianName+' '+s.healthStatus+
       (s.verified?' verified':' unverified')).join(' · ')+
       (routesOk===null?' · explorer routes unmeasured':' · explorer routes '+(routesOk?'ok':'degraded')),
     signals:{others:Object.fromEntries(others.map(s=>[s.guardianId,
       {health:s.healthStatus,verified:s.verified}])),routesOk}};
   if(!Number.isFinite(obs.observedAt))obs.observedAt=undefined;
   if(!Number.isFinite(obs.lastSuccessfulUpdate))obs.lastSuccessfulUpdate=undefined;
   engine.update('sovereign',obs,now);}
  return engine.all();}

export const FUSION_STATES=['SEPARATE','READY','ASSEMBLING','FUSED','DEGRADED','DEFENSIVE',
 'DISASSEMBLING','LOCKED','UNKNOWN'];
export const ownershipPolicies={
  unconfigured:{name:'unconfigured',evaluate:()=>({eligible:false,reason:'ownership policy not configured'})},
  representedByAnyone:{name:'represented-by-anyone',evaluate:o=>{
    const ids=['forge','sentinel','pulse','nexus','sovereign'];
    const ok=ids.every(id=>o&&o[id]&&o[id].status==='VERIFIED'&&o[id].owner);
    return{eligible:ok,reason:ok?'all five verified represented':'missing or unverified guardian'};}},
  singleWallet:{name:'single-wallet',evaluate:o=>{
    const ids=['forge','sentinel','pulse','nexus','sovereign'];
    const owners=ids.map(id=>o&&o[id]&&o[id].status==='VERIFIED'?o[id].owner:null);
    const ok=owners.every(Boolean)&&new Set(owners).size===1;
    return{eligible:ok,reason:ok?'single verified wallet holds all five':'not one verified wallet'};}}};
export function fusionBlockers(states,ownership,policy=ownershipPolicies.unconfigured){
  const blockers=[];
  if(!Array.isArray(states)||states.length!==5)blockers.push('five guardian states required');
  const list=Array.isArray(states)?states:[];
  for(const s of list){
    if(s.simulated)blockers.push(s.guardianName+' simulated/mock');
    if(s.healthStatus!=='HEALTHY')blockers.push(s.guardianName+' '+s.healthStatus);
    else if(!s.verified)blockers.push(s.guardianName+' not independently verified');
    if(s.severity&&s.severity!=='NOMINAL')blockers.push(s.guardianName+' severity '+s.severity);
    if(s.missing&&s.missing.length)blockers.push(s.guardianName+' missing '+s.missing.join(','));}
  const probes=list.map(s=>s.probeId).filter(Boolean);
  if(probes.length!==5||new Set(probes).size!==5)
    blockers.push('guardian probes not independent (distinct probe domains required)');
  const own=policy.evaluate(ownership);
  if(!own.eligible)blockers.push('ownership: '+own.reason);
  return{blockers,ownership:own};}
export class FusionEngine{
  constructor(policy=ownershipPolicies.unconfigured){this.state='SEPARATE';this.progress=0;
    this.previewProgress=0;this.policy=policy;this.defensive=false;this.reason='init';
    this.earned=false;this.blockers=['not evaluated'];}
  evaluate(states,ownership){
    const{blockers,ownership:own}=fusionBlockers(states,ownership,this.policy);
    this.blockers=blockers;this.earned=blockers.length===0;
    const healthy=Array.isArray(states)&&states.length===5&&
      states.every(s=>s.healthStatus==='HEALTHY'&&!s.simulated);
    const anyUnknown=!Array.isArray(states)||states.length!==5||
      states.some(s=>s.healthStatus==='UNKNOWN'||s.simulated);
    // UNKNOWN always wins the headline, including over DEFENSIVE.
    if(anyUnknown){this.state='UNKNOWN';
      this.reason='guardian state unknown/simulated'+(this.defensive?' (defensive preview only)':'');}
    else if(this.defensive){this.state='DEFENSIVE';
      this.reason=this.earned?'defensive mode (earned health, stress response)'
        :'defensive preview — NOT EARNED fusion: '+blockers.join('; ');}
    else if(!this.earned){this.state=this.progress>0?'DEGRADED':'LOCKED';
      this.reason='fusion not earned: '+blockers.join('; ');}
    else if(this.progress>=1){this.state='FUSED';this.reason='Katordi unified (earned)';}
    else if(this.progress>0){this.state=this.direction<0?'DISASSEMBLING':'ASSEMBLING';
      this.reason='earned assembly in progress';}
    else{this.state='READY';this.reason='all independently verified, ownership satisfied';}
    return this.snapshot(healthy,own);}
  snapshot(healthy,own){return{state:this.state,progress:this.progress,
    previewProgress:this.previewProgress,healthy,earned:this.earned,
    previewLabel:this.earned?null:'VISUAL PREVIEW — NOT EARNED',
    blockers:[...this.blockers],ownership:own||this.policy.evaluate(null),
    defensive:this.defensive,reason:this.reason,engineVersion:GUARDIAN_ENGINE_VERSION};}
  setDefensive(on){this.defensive=!!on;}
  // Earned progress only: forward motion requires a prior earned
  // evaluate() (READY/ASSEMBLING/FUSED). Reverse always allowed.
  advance(dt,dir=1){
    if(dir>0&&!this.earned)return{progress:this.progress,earned:false,
      rejected:true,label:'VISUAL PREVIEW — NOT EARNED',blockers:[...this.blockers]};
    this.direction=dir;
    this.progress=Math.min(1,Math.max(0,this.progress+dir*dt/12));
    return{progress:this.progress,earned:this.earned,rejected:false};}
  // Visual-only preview: never changes earned state or label.
  advancePreview(dt,dir=1){this.previewProgress=
    Math.min(1,Math.max(0,this.previewProgress+dir*dt/12));
    return{progress:this.previewProgress,earned:false,
      label:'VISUAL PREVIEW — NOT EARNED'};}
  setPreview(p){this.previewProgress=Math.min(1,Math.max(0,p));
    return{progress:this.previewProgress,earned:false,
      label:'VISUAL PREVIEW — NOT EARNED'};}
  interrupt(){this.direction=0;return this.progress;}
}

// Adapter refresh: each guardian gets its own probe; a missing probe
// leaves that guardian UNKNOWN instead of sharing another's signal.
export async function refreshGuardians(engine,adapter,now=Date.now()){
  const call=async(fn)=>{try{return typeof fn==='function'?await fn.call(adapter)
    :{ok:false,reachable:false,source:null,errors:['probe not implemented']}; }
    catch(e){return{ok:false,reachable:false,source:null,errors:[String(e&&e.message||e)]};}};
  const[pulseR,sentinelR,forgeR,nexusR,sovereignR]=await Promise.all([
    call(adapter.getPulseStatus||adapter.getChainTip),
    call(adapter.getMempoolInfo),
    call(adapter.getForgeReadiness),
    call(adapter.getNexusStatus||adapter.getIndexerStatus),
    call(adapter.getSovereignStatus||adapter.getExplorerStatus)]);
  const wrap=(r,probeId)=>{const d=(r&&r.data)||{};
    return{...d,source:r?r.source:null,probeId,
      observedAt:r?r.observedAt:undefined,
      lastSuccessfulUpdate:r?r.lastSuccessfulUpdate:undefined,
      simulated:!!r&&(r.simulated===true||r.source==='mock'),
      verificationStatus:r?r.verificationStatus:undefined,
      networkId:r?r.networkId:undefined,latency:r?r.latency:undefined,
      reachable:r?r.reachable!==false:false,
      ...(r&&r.ok===false?{probeFailed:true}:{})};};
  const signals={pulse:wrap(pulseR,'pulse:chain-tip'),
    sentinel:wrap(sentinelR,'sentinel:mempool'),
    forge:wrap(forgeR,'forge:creation'),
    nexus:wrap(nexusR,'nexus:indexer-gateways'),
    sovereign:wrap(sovereignR,'sovereign:presentation')};
  // A failed probe is DOWN/DEGRADED only when it was actually attempted
  // against a source; unimplemented probe = UNKNOWN (missing fields).
  const states=evaluateGuardianSignals(signals,now);
  for(const s of states)engine.states.set(s.guardianId,s);
  for(const f of engine.listeners)f(engine.get('sovereign'),engine.all());
  return{engine,anomaly:sentinelAnomaly(signals.sentinel),states};}
