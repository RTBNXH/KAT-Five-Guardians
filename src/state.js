// Guardian state engine. No chain access here; adapters feed observations in.
// Verification is carried, never inferred from source presence alone.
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
const isNum=v=>typeof v==='number'&&Number.isFinite(v);
export function normalizeState(g,obs,now=Date.now()){
  const base={stateKey:'guardian.'+g.id,visualOnly:true,authority:'NONE',consensusTouched:false,guardianId:g.id,guardianName:g.name,subsystem:g.subsystem,operationalStatus:'UNKNOWN',
    healthStatus:'UNKNOWN',subsystemHealth:'UNKNOWN',capabilityReadiness:'UNAVAILABLE',
    authorization:'NOT_AUTHORIZED',observation:null,source:null,observedAt:null,lastSuccessfulUpdate:null,
    latency:null,confidence:0,severity:'UNKNOWN',anomalySeverity:null,anomalyConfidence:null,
    verificationStatus:'UNAVAILABLE',simulated:false,networkId:null,environment:'UNVERIFIED',
    dataVersion:2,errors:[]};
  if(!obs||typeof obs!=='object')return{...base,errors:['no observation']};
  const simulated=obs.simulated===true||obs.source==='mock'||obs.networkId==='mock';
  let verification=VERIFICATION_LEVELS.includes(obs.verificationStatus)?obs.verificationStatus
    :(obs.source?'SOURCE_IDENTIFIED':'UNAVAILABLE');
  if(simulated&&['NETWORK_VERIFIED','CORROBORATED'].includes(verification))verification='SOURCE_IDENTIFIED';
  const s={...base,observation:obs.observation??null,source:obs.source??null,simulated,
    observedAt:isNum(obs.observedAt)?obs.observedAt:null,
    lastSuccessfulUpdate:isNum(obs.lastSuccessfulUpdate)?obs.lastSuccessfulUpdate:null,
    latency:isNum(obs.latency)?obs.latency:null,
    // Network identity only counts when actually verified; never claim an environment otherwise.
    networkId:['NETWORK_VERIFIED','CORROBORATED'].includes(verification)?(obs.networkId??null):null,
    environment:['NETWORK_VERIFIED','CORROBORATED'].includes(verification)?(obs.networkId??'UNVERIFIED'):'UNVERIFIED',
    verificationStatus:verification,
    capabilityReadiness:obs.capabilityReadiness==='AVAILABLE'?'AVAILABLE':'UNAVAILABLE',
    authorization:obs.authorization==='AUTHORIZED'?'AUTHORIZED':'NOT_AUTHORIZED',
    anomalySeverity:SEVERITIES.includes(obs.anomalySeverity)?obs.anomalySeverity:null,
    anomalyConfidence:isNum(obs.anomalyConfidence)?obs.anomalyConfidence:null,
    errors:Array.isArray(obs.errors)?obs.errors.map(String):[]};
  if(obs.ok===true){s.healthStatus='HEALTHY';s.operationalStatus='OPERATIONAL';
    s.confidence=isNum(obs.confidence)?obs.confidence:.9;s.severity='NOMINAL';}
  else if(obs.ok===false&&obs.reachable===true){s.healthStatus='DEGRADED';s.operationalStatus='DEGRADED';
    s.confidence=isNum(obs.confidence)?obs.confidence:.6;s.severity='WARNING';}
  else if(obs.ok===false){s.healthStatus='DOWN';s.operationalStatus='UNAVAILABLE';
    s.confidence=isNum(obs.confidence)?obs.confidence:.8;s.severity='CRITICAL';}
  // Anomaly severity is distinct from guardian health and is never demoted by it.
  if(s.anomalySeverity){s.severity=s.anomalySeverity;
    if(s.anomalyConfidence!==null)s.confidence=s.anomalyConfidence;}
  if(s.lastSuccessfulUpdate&&now-s.lastSuccessfulUpdate>(obs.staleAfterMs||120000)&&s.healthStatus==='HEALTHY'){
    s.healthStatus='STALE';s.operationalStatus='STALE';s.confidence=Math.min(s.confidence,.4);
    if(s.verificationStatus!=='CONFLICTING')s.verificationStatus='STALE';
    if(!s.anomalySeverity)s.severity='WARNING';}
  if(!s.source){s.healthStatus='UNKNOWN';s.operationalStatus='UNKNOWN';s.confidence=0;
    s.verificationStatus='UNAVAILABLE';s.networkId=null;s.environment='UNVERIFIED';}
  s.subsystemHealth=s.healthStatus;
  return s;}
export class GuardianStateEngine{
  constructor(){this.states=new Map(GUARDIANS.map(g=>[g.id,normalizeState(g,null)]));this.listeners=new Set();}
  update(id,obs,now){const nid=String(id).toLowerCase().replace(/^guardian\./,'');const g=GUARDIANS.find(x=>x.id===nid);id=nid;if(!g)throw new Error('unknown guardian '+id);
    const s=normalizeState(g,obs,now);this.states.set(id,s);for(const f of this.listeners)f(s,this.all());return s;}
  get(id){return this.states.get(String(id).toLowerCase().replace(/^guardian\./,''));}
  all(){return GUARDIANS.map(g=>this.states.get(g.id));}
  onChange(f){this.listeners.add(f);return()=>this.listeners.delete(f);}
  allHealthy(){return this.all().every(s=>s.healthStatus==='HEALTHY');}
  represented(){return this.all().filter(s=>s.healthStatus!=='UNKNOWN').length;}
}
