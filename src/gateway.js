// Read-only gateway polling client (DECISIONS-2026-12-13 D3).
// Polls an operator-configured gateway; no deploy, no writes, no signing.
// Honest states: UNKNOWN (no gateway / never succeeded), LIVE
// (responding; the identity verdict itself lives in the portal's
// shared genesis check, never in this poller), STALE (last success
// older than staleAfterMs — values demoted, never presented as live).
import{validateGatewayConfig}from'./adapter.js';
import{sentinelAnomaly}from'./guardians.js';
// Regtest-calibrated 2026-12-13 (tools/calibrate-thresholds.mjs): 15s poll,
// STALE after 45s (3 missed polls), zero false-STALE in 24h jitter sim.
export const DEFAULT_GATEWAY_CONFIG={intervalMs:15000,staleAfterMs:45000,
  calibrated:true,calibration:'regtest-simulation-2026-12-13'};
export class GatewayPoller{
  constructor({baseUrl=null,chain='markets',mode='production',allowedHosts=[],
    allowedChains=[],intervalMs=15000,staleAfterMs=45000,fetchImpl=globalThis.fetch,
    now=()=>Date.now(),setTimer=setTimeout,clearTimer=clearTimeout,
    thresholds,onSnapshot=null}={}){
    this.baseUrl=baseUrl?String(baseUrl).replace(/\/$/,''):null;
    this.chain=chain;this.intervalMs=intervalMs;this.staleAfterMs=staleAfterMs;
    this.fetchImpl=fetchImpl;this.now=now;this.setTimer=setTimer;
    this.clearTimer=clearTimer;this.thresholds=thresholds;
    this.onSnapshot=onSnapshot;this.timer=null;this.failures=0;
    this.lastSuccessAt=null;this.lastData=null;this.lastError=null;
    this.gateway=this.baseUrl?validateGatewayConfig({baseUrl:this.baseUrl,chain,
      mode,allowedHosts,allowedChains}):null;}
  get configured(){return!!(this.baseUrl&&this.gateway&&this.gateway.valid);}
  status(now=this.now()){
    if(!this.baseUrl)return{state:'UNKNOWN',reason:'no gateway configured (KAT_GATEWAY=null)'};
    if(!this.gateway.valid)return{state:'UNKNOWN',
      reason:'gateway config rejected: '+this.gateway.errors.join('; ')};
    if(this.lastSuccessAt===null)return{state:'UNKNOWN',
      reason:'gateway configured; no successful poll yet'+
        (this.lastError?' ('+this.lastError+')':'')};
    if(now-this.lastSuccessAt>this.staleAfterMs)return{state:'STALE',
      reason:'last successful poll '+Math.round((now-this.lastSuccessAt)/1000)+
        's ago; values demoted, not live'};
    return{state:'LIVE',
      reason:'gateway responding; identity verdict comes from the shared genesis check'};}
  snapshot(now=this.now()){const st=this.status(now);
    const fresh=st.state==='LIVE';
    return{...st,configured:this.configured,lastSuccessAt:this.lastSuccessAt,
      failures:this.failures,mempool:fresh?this.lastData:null,
      anomaly:fresh?sentinelAnomaly(this.lastData,this.thresholds)
        :{level:'UNKNOWN',confidence:0,depth:null,
          observation:'no fresh gateway data'}};}
  async pollOnce(){
    if(!this.configured){const s=this.snapshot();
      if(this.onSnapshot)this.onSnapshot(s);return s;}
    try{
      const ctl=new AbortController();
      const timer=this.setTimer(()=>ctl.abort(),8000);
      let res;try{res=await this.fetchImpl(
        this.baseUrl+'/api/mempool?chain='+encodeURIComponent(this.chain),
        {signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer',
         headers:{accept:'application/json'}});}
      finally{this.clearTimer(timer);}
      if(!res.ok)throw new Error('gateway HTTP '+res.status);
      const data=await res.json();
      const total=data&&(typeof data.total==='number'?data.total:
        typeof data.size==='number'?data.size:null);
      if(total===null)throw new Error('mempool depth not reported');
      this.lastData={...data,total};this.lastSuccessAt=this.now();
      this.failures=0;this.lastError=null;
    }catch(e){this.failures++;this.lastError=String(e&&e.message||e);}
    const s=this.snapshot();if(this.onSnapshot)this.onSnapshot(s);return s;}
  start(){if(this.timer||!this.configured)return false;
    const tick=async()=>{await this.pollOnce();
      const backoff=Math.min(this.intervalMs*(2**Math.min(this.failures,3)),240000);
      this.timer=this.setTimer(tick,backoff);};
    this.timer=this.setTimer(tick,0);return true;}
  stop(){if(this.timer)this.clearTimer(this.timer);this.timer=null;}
}
