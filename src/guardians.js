// Five guardian modules: derive normalized observations from adapter results.
// Each guardian is independent; one down never fabricates another's health.
// Anomaly severity and FORGE capability/authorization are separate dimensions from health.
import{GuardianStateEngine}from'./state.js';
const obs=(r,text)=>r&&r.ok?{ok:true,observation:text,source:r.source,observedAt:r.observedAt,
  lastSuccessfulUpdate:r.lastSuccessfulUpdate,latency:r.latency,networkId:r.networkId,
  verificationStatus:r.verificationStatus,simulated:r.simulated===true||r.source==='mock',confidence:.9}
  :{ok:false,reachable:!!(r&&r.reachable),observation:(r&&r.observation)||'unavailable',
    source:r?r.source:null,networkId:r?r.networkId:null,verificationStatus:r?r.verificationStatus:undefined,
    simulated:!!r&&(r.simulated===true||r.source==='mock'),errors:(r&&r.errors)||['unavailable']};
export function sentinelAnomaly(mempool,thresholds={depthWarn:1000,depthCritical:10000}){
  const size=mempool&&(typeof mempool.size==='number'?mempool.size:typeof mempool.total==='number'?mempool.total:undefined);
  if(typeof size!=='number')return{level:'UNKNOWN',confidence:0,depth:null,observation:'mempool size not reported'};
  if(size>=thresholds.depthCritical)return{level:'CRITICAL',confidence:.7,depth:size,observation:'mempool depth '+size+' >= critical threshold'};
  if(size>=thresholds.depthWarn)return{level:'WARNING',confidence:.7,depth:size,observation:'mempool depth '+size+' >= warn threshold'};
  return{level:'NOMINAL',confidence:.9,depth:size,observation:'mempool depth '+size+' within thresholds'};}
export async function refreshGuardians(engine,adapter){
  const[status,mempool,chains]=await Promise.allSettled([
    adapter.getNodeStatus(),adapter.getMempoolInfo(),adapter.getNetworkInfo()]);
  const val=r=>r.status==='fulfilled'?r.value:{ok:false,reachable:false,observation:'adapter error',source:null,errors:[String(r.reason)]};
  const st=val(status),mp=val(mempool),ch=val(chains);
  const height=st.ok&&st.data&&(st.data.height??st.data.blocks);
  engine.update('pulse',obs(st,typeof height==='number'?'block height '+height:'chain status reported'));
  const anomaly=sentinelAnomaly(mp.ok?mp.data:null);
  const sent=obs(mp,anomaly.observation);
  // Healthy monitoring can report a critical anomaly: health stays data-driven,
  // severity rides separately and is never demoted to WARNING.
  sent.anomalySeverity=anomaly.level;sent.anomalyConfidence=anomaly.confidence;
  engine.update('sentinel',sent);
  engine.update('nexus',obs(ch,'indexer/chain registry reported'));
  engine.update('sovereign',obs(st,'explorer status reported'));
  // FORGE: subsystem health, capability readiness, and authorization are three facts.
  // Signing is not authorized in the portal, so capability is UNAVAILABLE — never fake etch success.
  const forge=obs(st,st.ok?'creation infrastructure reachable; signing workflow not authorized in portal'
    :'creation infrastructure unavailable');
  forge.capabilityReadiness='UNAVAILABLE';forge.authorization='NOT_AUTHORIZED';
  if(st.ok)forge.errors=['signing workflow not authorized in portal'];
  engine.update('forge',forge);
  return{engine,anomaly};}
export{GuardianStateEngine};
