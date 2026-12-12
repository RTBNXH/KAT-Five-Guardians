// Read-only ChainAdapter contracts. Verified local interface: kat-explorer bridge
// (GET-only, 127.0.0.1:18791 in kat-explorer/config.json) over regtest chains.
// No keys, no signing, no broadcast, no admin RPC. Responses are untrusted: validated.
export const CHAIN_ADAPTER_METHODS=['getNetworkInfo','getChainTip','getBlock','getTransaction',
 'getMempoolInfo','getMempoolTransactions','getInscription','getInscriptionHistory','getRune',
 'getRuneEtching','getOwnership','getIndexerStatus','getNodeStatus'];
const unavailable=(what)=>({ok:false,reachable:false,observation:what+' unavailable',source:null,errors:[what+' not connected']});
export class UnavailableAdapter{
  constructor(reason='no verified data source configured'){this.reason=reason;this.networkId=null;}
  async call(){return unavailable(this.reason);}
}
for(const m of CHAIN_ADAPTER_METHODS)UnavailableAdapter.prototype[m]=function(){return this.call();};

export function validateSnapshot(d){
  const errors=[];if(!d||typeof d!=='object')return{valid:false,errors:['not an object']};
  if(d.chains!==undefined&&!Array.isArray(d.chains))errors.push('chains not array');
  if(d.height!==undefined&&typeof d.height!=='number')errors.push('height not number');
  return{valid:errors.length===0,errors};}

export class ExplorerBridgeAdapter{
  // baseUrl must be operator-configured (server-side gateway in production).
  // Never point a public browser at privileged node RPC.
  constructor({baseUrl,chain='markets',fetchImpl=globalThis.fetch,timeoutMs=5000,retries=2}={}){
    this.baseUrl=baseUrl?baseUrl.replace(/\/$/,''):null;this.chain=chain;
    this.fetchImpl=fetchImpl;this.timeoutMs=timeoutMs;this.retries=retries;this.networkId='regtest';}
  async get(path){
    if(!this.baseUrl)return unavailable('explorer bridge not configured');
    let lastErr;
    for(let attempt=0;attempt<=this.retries;attempt++){
      const t0=Date.now();
      try{
        const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),this.timeoutMs);
        const res=await this.fetchImpl(this.baseUrl+path,{signal:ctl.signal,headers:{accept:'application/json'}});
        clearTimeout(timer);
        if(!res.ok)throw new Error('bridge HTTP '+res.status);
        const data=await res.json();
        const v=validateSnapshot(data);
        if(!v.valid)return{ok:false,reachable:true,observation:'invalid bridge response',source:this.baseUrl,errors:v.errors,latency:Date.now()-t0};
        return{ok:true,reachable:true,data,source:this.baseUrl,observedAt:Date.now(),lastSuccessfulUpdate:Date.now(),latency:Date.now()-t0,networkId:this.networkId};
      }catch(e){lastErr=e;if(attempt<this.retries)await new Promise(r=>setTimeout(r,250*(attempt+1)**2));}
    }
    return{ok:false,reachable:false,observation:'explorer bridge unreachable',source:this.baseUrl,
      errors:[String(lastErr&&lastErr.message||lastErr)],networkId:this.networkId};}
  getNetworkInfo(){return this.get('/api/chains');}
  getNodeStatus(){return this.get('/api/status?chain='+encodeURIComponent(this.chain));}
  getChainTip(){return this.get('/api/status?chain='+encodeURIComponent(this.chain));}
  getBlock(id){return this.get('/api/block/'+encodeURIComponent(id)+'?chain='+encodeURIComponent(this.chain));}
  getTransaction(txid){return this.get('/api/tx/'+encodeURIComponent(txid)+'?chain='+encodeURIComponent(this.chain));}
  getMempoolInfo(){return this.get('/api/mempool?chain='+encodeURIComponent(this.chain));}
  getMempoolTransactions(){return this.getMempoolInfo();}
  getInscription(id){return this.get('/api/inscription/'+encodeURIComponent(id)+'?chain='+encodeURIComponent(this.chain));}
  getInscriptionHistory(){return Promise.resolve(unavailable('inscription history/provenance endpoint not verified in bridge'));}
  getRune(name){return this.get('/api/rune/'+encodeURIComponent(name)+'?chain='+encodeURIComponent(this.chain));}
  getRuneEtching(){return Promise.resolve(unavailable('rune etching status endpoint not verified'));}
  getOwnership(){return Promise.resolve({ok:false,reachable:false,status:'UNAVAILABLE',
    observation:'ownership lookup not verified; inscription existence is not ownership',source:null,errors:['no verified ownership source']});}
  getIndexerStatus(){return this.get('/api/chains');}
}
