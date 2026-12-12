// Five guardian modules: derive normalized observations from adapter results.
// Each guardian is independent; one down never fabricates another's health.
import{GuardianStateEngine}from'./state.js';
const obs=(r,text)=>r&&r.ok?{ok:true,observation:text,source:r.source,observedAt:r.observedAt,
  lastSuccessfulUpdate:r.lastSuccessfulUpdate,latency:r.latency,networkId:r.networkId,confidence:.9}
  :{ok:false,reachable:!!(r&&r.reachable),observation:(r&&r.observation)||'unavailable',
    source:r?r.source:null,networkId:r?r.networkId:null,errors:(r&&r.errors)||['unavailable']};
export function sentinelAnomaly(mempool,thresholds={depthWarn:1000,depthCritical:10000}){
  // Configurable, measurable, never labels ordinary activity an attack.
  if(!mempool||typeof mempool.size!=='number')return{level:'UNKNOWN',confidence:0,observation:'mempool size not reported'};
  if(mempool.size>=thresholds.depthCritical)return{level:'CRITICAL',confidence:.7,observation:'mempool depth '+mempool.size+' >= critical threshold'};
  if(mempool.size>=thresholds.depthWarn)return{level:'WARNING',confidence:.7,observation:'mempool depth '+mempool.size+' >= warn threshold'};
  return{level:'NOMINAL',confidence:.9,observation:'mempool depth '+mempool.size+' within thresholds'};}
export async function refreshGuardians(engine,adapter){
  const[status,mempool,chains]=await Promise.allSettled([
    adapter.getNodeStatus(),adapter.getMempoolInfo(),adapter.getNetworkInfo()]);
  const val=r=>r.status==='fulfilled'?r.value:{ok:false,reachable:false,observation:'adapter error',source:null,errors:[String(r.reason)]};
  const st=val(status),mp=val(mempool),ch=val(chains);
  const height=st.ok&&st.data&&(st.data.height??st.data.blocks);
  engine.update('pulse',obs(st,typeof height==='number'?'block height '+height:'chain status reported'));
  const anomaly=sentinelAnomaly(mp.ok?mp.data:null);
  const sent=obs(mp,anomaly.observation);
  if(mp.ok&&anomaly.level==='CRITICAL'){sent.ok=false;sent.reachable=true;}
  engine.update('sentinel',sent);
  engine.update('nexus',obs(ch,'indexer/chain registry reported'));
  engine.update('sovereign',obs(st,'explorer status reported'));
  // FORGE creation is a write workflow: read-only portal reports availability only, never fake etch success.
  engine.update('forge',st.ok?{ok:false,reachable:true,observation:'creation requires explicitly authorized signing workflow; read-only here',
    source:st.source,networkId:st.networkId,errors:['signing workflow not authorized in portal']}
    :obs(st,'creation infrastructure unavailable'));
  return{engine,anomaly};}
export{GuardianStateEngine};
