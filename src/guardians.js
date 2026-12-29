// Five guardian modules: derive normalized observations from adapter results.
// Each guardian is independent; one down never fabricates another's health.
// Anomaly severity and FORGE capability/authorization are separate dimensions from health.
import{GuardianStateEngine}from'./state.js';
import{DEFAULT_BATTLE_CONFIG}from'./reflex.js';
const obs=(r,text)=>r&&r.ok?{ok:true,observation:text,source:r.source,observedAt:r.observedAt,
  lastSuccessfulUpdate:r.lastSuccessfulUpdate,latency:r.latency,networkId:r.networkId,
  verificationStatus:r.verificationStatus,simulated:r.simulated===true||r.source==='mock',confidence:.9}
  :{ok:false,reachable:!!(r&&r.reachable),observation:(r&&r.observation)||'unavailable',
    source:r?r.source:null,networkId:r?r.networkId:null,verificationStatus:r?r.verificationStatus:undefined,
    simulated:!!r&&(r.simulated===true||r.source==='mock'),errors:(r&&r.errors)||['unavailable']};
export function sentinelAnomaly(mempool,thresholds=DEFAULT_BATTLE_CONFIG){
  const size=mempool&&(typeof mempool.size==='number'?mempool.size:typeof mempool.total==='number'?mempool.total:undefined);
  if(typeof size!=='number')return{level:'UNKNOWN',confidence:0,depth:null,observation:'mempool size not reported'};
  // Fee dimension (optional): only when the bridge reports both total fees
  // and bytes. Absent fee data never invents a fee rate.
  const feeRate=mempool&&typeof mempool.totalFeeSat==='number'&&
    typeof mempool.bytes==='number'&&mempool.bytes>0
    ?mempool.totalFeeSat/mempool.bytes:null;
  const feeWarn=thresholds.feeWarn??Infinity,feeCritical=thresholds.feeCritical??Infinity;
  if(size>=thresholds.depthCritical||(feeRate!==null&&feeRate>=feeCritical&&size>=thresholds.depthWarn))
    return{level:'CRITICAL',confidence:.7,depth:size,feeRate,
      observation:'mempool depth '+size+(feeRate!==null?' fee '+feeRate.toFixed(2)+' Katoshi/B':'')+' >= critical threshold'};
  if(size>=thresholds.depthWarn||(feeRate!==null&&feeRate>=feeWarn&&size>=thresholds.depthWarn/2))
    return{level:'WARNING',confidence:.7,depth:size,feeRate,
      observation:'mempool depth '+size+(feeRate!==null?' fee '+feeRate.toFixed(2)+' Katoshi/B':'')+' >= warn threshold'};
  return{level:'NOMINAL',confidence:.9,depth:size,feeRate,observation:'mempool depth '+size+' within thresholds'};}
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
  // Testnet signing authorized by DeWayn 2026-12-17 (inscribe commit/reveal +
  // rune etch/mint, tkat1 only, wallet approval). Capability is AVAILABLE only
  // when creation infrastructure is reachable — never fake etch success.
  // Mainnet, marketplace listing, and message signing remain unauthorized.
  const forge=obs(st,st.ok?'creation infrastructure reachable; testnet signing authorized 2026-12-17 (wallet approval, tkat1 only)'
    :'creation infrastructure unavailable');
  forge.capabilityReadiness=st.ok?'AVAILABLE':'UNAVAILABLE';forge.authorization='AUTHORIZED';
  engine.update('forge',forge);
  return{engine,anomaly};}
export{GuardianStateEngine};
