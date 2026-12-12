// Guardian reporting engine. Observations separated from recommendations.
// A report never grants or executes privileged authority.
import {GUARDIANS} from './state.js';
export const SEVERITIES=['NOMINAL','NOTICE','WARNING','CRITICAL','UNKNOWN'];
export const VERIFICATION=['VERIFIED','UNVERIFIED','UNAVAILABLE','STALE','CONFLICTING','SIMULATED'];
export const RESOLUTION=['OPEN','ACKNOWLEDGED','IN_PROGRESS','RESOLVED','REJECTED'];
const IDS=new Set(GUARDIANS.map(g=>g.id));
let seq=0;
export function makeReport(input={}){
  if(!IDS.has(input.guardian))throw new Error('unknown guardian '+(input.guardian??''));
  if(!input.event||typeof input.event!=='string')throw new Error('report event required');
  const severity=SEVERITIES.includes(input.severity)?input.severity:'UNKNOWN';
  const verificationStatus=VERIFICATION.includes(input.verificationStatus)?input.verificationStatus:'UNVERIFIED';
  // Privileged/irreversible recommendations always require King authorization.
  const privileged=input.privileged===true||/sign|broadcast|transfer|allocat|mainnet|deploy|override/i.test(input.recommendedAction||'');
  return Object.freeze({reportId:'rpt-'+(++seq),guardian:input.guardian,event:input.event,severity,
    timestamp:typeof input.timestamp==='number'?input.timestamp:Date.now(),
    source:input.source??null,verificationStatus,
    observation:input.observation??null,               // what was seen
    recommendedAction:input.recommendedAction??null,   // what is suggested (separate)
    authorizationRequired:privileged||input.authorizationRequired===true,
    authorizedBy:null,executed:false,                  // engine never executes
    resolutionStatus:RESOLUTION.includes(input.resolutionStatus)?input.resolutionStatus:'OPEN'});}
export function reportFromState(state){
  const sev={HEALTHY:'NOMINAL',DEGRADED:'WARNING',DOWN:'CRITICAL',STALE:'WARNING',UNKNOWN:'UNKNOWN'}[state.healthStatus]||'UNKNOWN';
  return makeReport({guardian:state.guardianId,event:'health:'+state.healthStatus,severity:sev,
    source:state.source,verificationStatus:state.source?'VERIFIED':'UNAVAILABLE',
    observation:state.observation,timestamp:state.observedAt||Date.now(),
    recommendedAction:state.healthStatus==='HEALTHY'?null:'investigate '+state.subsystem+' data source'});}
// Aggregation: Guardians -> SOVEREIGN coordination -> King's command view. Display/decision support only.
export function aggregateForKing(reports,states=[]){
  const byGuardian={};for(const g of GUARDIANS)byGuardian[g.id]=[];
  for(const r of reports)if(byGuardian[r.guardian])byGuardian[r.guardian].push(r);
  const alerts=reports.filter(r=>['WARNING','CRITICAL'].includes(r.severity));
  const pendingDecisions=reports.filter(r=>r.authorizationRequired&&r.resolutionStatus==='OPEN');
  const health={};for(const s of states)health[s.guardianId]=s.healthStatus;
  return{coordinatedBy:'sovereign',reportsTo:'king',princess:{status:'RESERVED',active:false},
    guardianHealth:health,reportsByGuardian:byGuardian,alerts,pendingDecisions,
    fusionReadiness:states.length===5&&states.every(s=>s.healthStatus==='HEALTHY')?'READY':'NOT_READY',
    generatedAt:Date.now(),executedActions:0};}
