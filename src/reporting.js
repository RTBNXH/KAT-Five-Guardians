// Guardian reporting engine. Observations separated from recommendations.
// A report never grants or executes privileged authority. Source presence is
// NOT verification: VERIFIED requires network identity actually verified.
import {GUARDIANS,VERIFICATION_LEVELS} from './state.js';
export const SEVERITIES=['NOMINAL','NOTICE','WARNING','CRITICAL','UNKNOWN'];
export const VERIFICATION=[...VERIFICATION_LEVELS,'VERIFIED','UNVERIFIED','SIMULATED'];
export const RESOLUTION=['OPEN','ACKNOWLEDGED','IN_PROGRESS','RESOLVED','REJECTED'];
const IDS=new Set(GUARDIANS.map(g=>g.id));
let seq=0;
export function makeReport(input={}){
  if(!IDS.has(input.guardian))throw new Error('unknown guardian '+(input.guardian??''));
  if(!input.event||typeof input.event!=='string')throw new Error('report event required');
  const severity=SEVERITIES.includes(input.severity)?input.severity:'UNKNOWN';
  let verificationStatus=VERIFICATION.includes(input.verificationStatus)?input.verificationStatus:'UNVERIFIED';
  if(input.simulated===true&&verificationStatus==='VERIFIED')verificationStatus='SIMULATED';
  const privileged=input.privileged===true||/sign|broadcast|transfer|allocat|mainnet|deploy|override/i.test(input.recommendedAction||'');
  return Object.freeze({reportId:'rpt-'+(++seq),guardian:input.guardian,event:input.event,severity,
    confidence:typeof input.confidence==='number'?input.confidence:null,
    healthStatus:input.healthStatus??null,subsystemHealth:input.subsystemHealth??input.healthStatus??null,
    capabilityReadiness:input.capabilityReadiness??null,authorization:input.authorization??null,
    timestamp:typeof input.timestamp==='number'?input.timestamp:Date.now(),
    source:input.source??null,verificationStatus,simulated:input.simulated===true,
    environment:input.environment??'UNVERIFIED',
    observation:input.observation??null,
    recommendedAction:input.recommendedAction??null,
    authorizationRequired:privileged||input.authorizationRequired===true,
    authorizedBy:null,executed:false,
    resolutionStatus:RESOLUTION.includes(input.resolutionStatus)?input.resolutionStatus:'OPEN'});}
export function reportFromState(state){
  const healthSev={HEALTHY:'NOMINAL',DEGRADED:'WARNING',DOWN:'CRITICAL',STALE:'WARNING',UNKNOWN:'UNKNOWN'}[state.healthStatus]||'UNKNOWN';
  // Anomaly severity survives intact; health never demotes a CRITICAL anomaly.
  const sev=state.anomalySeverity||state.severity||healthSev;
  const level=state.verificationStatus||'UNAVAILABLE';
  const verificationStatus=state.simulated?'SIMULATED'
    :(['NETWORK_VERIFIED','CORROBORATED'].includes(level)?'VERIFIED':level);
  return makeReport({guardian:state.guardianId,event:'health:'+state.healthStatus,severity:sev,
    confidence:state.anomalyConfidence??state.confidence,healthStatus:state.healthStatus,
    subsystemHealth:state.subsystemHealth,capabilityReadiness:state.capabilityReadiness,
    authorization:state.authorization,environment:state.environment,simulated:state.simulated,
    source:state.source,verificationStatus,
    observation:state.observation,timestamp:state.observedAt||Date.now(),
    recommendedAction:state.healthStatus==='HEALTHY'&&sev==='NOMINAL'?null:'investigate '+state.subsystem+' data source'});}
export function aggregateForKing(reports,states=[]){
  const byGuardian={};for(const g of GUARDIANS)byGuardian[g.id]=[];
  for(const r of reports)if(byGuardian[r.guardian])byGuardian[r.guardian].push(r);
  const alerts=reports.filter(r=>['WARNING','CRITICAL'].includes(r.severity));
  const pendingDecisions=reports.filter(r=>r.authorizationRequired&&r.resolutionStatus==='OPEN');
  const health={};for(const s of states)health[s.guardianId]=s.healthStatus;
  return{coordinatedBy:'sovereign',reportsTo:'king',princess:{status:'RESERVED',active:false},
    guardianHealth:health,reportsByGuardian:byGuardian,alerts,pendingDecisions,
    fusionReadiness:states.length===5&&states.every(s=>s.verified===true&&!s.simulated)&&
      new Set(states.map(s=>s.probeId)).size===5
      ?'VERIFIED_READY_OWNERSHIP_UNVERIFIED':'NOT_READY',
    generatedAt:Date.now(),executedActions:0};}
