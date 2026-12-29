// Read-only ChainAdapter contracts. Verified local interface: kat-explorer bridge
// (GET-only, 127.0.0.1:18791 in kat-explorer/config.json) over regtest chains.
// No keys, no signing, no broadcast, no admin RPC. Responses are untrusted: validated.
// A supplied bridge URL is user-controlled input, NOT a production trust boundary:
// production requires trusted config (HTTPS + host/chain allowlists). Local dev is labeled.
export const CHAIN_ADAPTER_METHODS=['getNetworkInfo','getChainTip','getPulseStatus','getBlock','getTransaction',
 'getMempoolInfo','getMempoolTransactions','getInscription','getInscriptionHistory','getRune',
 'getRuneEtching','getOwnership','getIndexerStatus','getNexusStatus','getForgeReadiness',
 'getSovereignStatus','getExplorerStatus','getNodeStatus'];
const unavailable=(what,extra={})=>({ok:false,reachable:false,observation:what+' unavailable',
  source:null,verificationStatus:'UNAVAILABLE',environment:'UNVERIFIED',networkId:null,
  errors:[what+' not connected'],...extra});
export class UnavailableAdapter{
  constructor(reason='no verified data source configured'){this.reason=reason;this.networkId=null;
    this.environment='UNVERIFIED';}
  async call(){return unavailable(this.reason);}
}
for(const m of CHAIN_ADAPTER_METHODS)UnavailableAdapter.prototype[m]=function(){return this.call();};

export function validateSnapshot(d){
  const errors=[];if(!d||typeof d!=='object')return{valid:false,errors:['not an object']};
  if(d.chains!==undefined&&!Array.isArray(d.chains))errors.push('chains not array');
  if(d.height!==undefined&&typeof d.height!=='number')errors.push('height not number');
  return{valid:errors.length===0,errors};}

// Provenance history shape: {inscriptionId, parents:[{id,...}],
// events:[{type:'reveal'|'mint'|'transfer'|..., txid, height, timestamp}]}.
// Caps bound hostile payloads; unknown event types are kept but labeled.
export function validateInscriptionHistory(d,expectedId){
  const errors=[];
  if(!d||typeof d!=='object'||Array.isArray(d))
    return{valid:false,errors:['history not an object']};
  const id=d.inscriptionId??d.inscription_id??d.id;
  if(typeof id!=='string'||!id)errors.push('inscriptionId missing');
  else if(expectedId&&id!==expectedId)errors.push('inscriptionId mismatch');
  const parents=d.parents??[];
  if(!Array.isArray(parents))errors.push('parents not array');
  else if(parents.length>64)errors.push('parents over cap 64');
  else for(const p of parents)
    if(!p||typeof (p.id??p.inscriptionId)!=='string')
      errors.push('parent without string id');
  const events=d.events??d.history??[];
  if(!Array.isArray(events))errors.push('events not array');
  else if(events.length>1000)errors.push('events over cap 1000');
  else for(const e of events){
    if(!e||typeof e.type!=='string')errors.push('event without type');
    if(e&&e.height!==undefined&&e.height!==null&&typeof e.height!=='number')
      errors.push('event height not number');}
  if(errors.length)return{valid:false,errors};
  return{valid:true,errors,history:{
    inscriptionId:id,
    parents:parents.map(p=>({id:p.id??p.inscriptionId,
      relationship:typeof p.relationship==='string'?p.relationship:'parent'})),
    events:events.map(e=>({type:e.type,
      txid:typeof e.txid==='string'?e.txid:null,
      height:typeof e.height==='number'?e.height:null,
      timestamp:typeof e.timestamp==='number'?e.timestamp:null,
      from:typeof e.from==='string'?e.from:null,
      to:typeof e.to==='string'?e.to:null})),
    mintCount:events.filter(e=>e.type==='mint').length}};}

const isPrivateHost=h=>h==='localhost'||h.endsWith('.local')||h==='::1'||h==='[::1]'||
  /^127\./.test(h)||/^10\./.test(h)||/^192\.168\./.test(h)||/^172\.(1[6-9]|2\d|3[01])\./.test(h)||
  /^169\.254\./.test(h)||h==='0.0.0.0';
// Gateway trust config. mode 'production': HTTPS + allowlists mandatory, private hosts rejected.
// mode 'local-dev': explicitly labeled; http/local allowed, environment stays UNVERIFIED.
// trustedGenesisHash / trustedChainId are operator config slots; empty = never NETWORK_VERIFIED.
// No genesis values are invented here.
export function validateGatewayConfig({baseUrl,chain='markets',mode='local-dev',
  allowedHosts=[],allowedChains=[],trustedGenesisHash=null,trustedChainId=null}={}){
  const errors=[];let url=null;
  if(!baseUrl)errors.push('gateway baseUrl not configured');
  else{try{url=new URL(baseUrl);}catch{errors.push('gateway baseUrl not a valid URL');}}
  if(url&&!['http:','https:'].includes(url.protocol))errors.push('gateway protocol must be http(s)');
  if(allowedChains.length&&!allowedChains.includes(chain))errors.push('chain not in allowlist: '+chain);
  if(mode==='production'){
    if(url&&url.protocol!=='https:')errors.push('production gateway requires HTTPS');
    if(!allowedHosts.length)errors.push('production gateway requires host allowlist');
    else if(url&&!allowedHosts.includes(url.hostname))errors.push('gateway host not in allowlist: '+url.hostname);
    if(url&&isPrivateHost(url.hostname))errors.push('production gateway rejects private/local destination');
    if(!allowedChains.length)errors.push('production gateway requires chain allowlist');
  }
  return{valid:errors.length===0,errors,mode,chain,host:url?url.hostname:null,
    label:mode==='production'?'PRODUCTION GATEWAY':'LOCAL DEV (user-supplied bridge, unverified)',
    trustedGenesisHash:trustedGenesisHash||null,trustedChainId:trustedChainId||null};}
// Two sources disagreeing on identity/height => CONFLICTING, never averaged into trust.
export function corroborate(a,b){
  if(!a||!b||!a.ok||!b.ok)return{verificationStatus:'RESPONSE_VALIDATED',conflicts:[]};
  const id=x=>x.data&&(x.data.genesisHash||x.data.chainId),h=x=>x.data&&(x.data.height??x.data.blocks);
  const conflicts=[];
  if(id(a)&&id(b)&&id(a)!==id(b))conflicts.push('chain identity conflict');
  if(typeof h(a)==='number'&&typeof h(b)==='number'&&Math.abs(h(a)-h(b))>1)conflicts.push('height conflict');
  return{verificationStatus:conflicts.length?'CONFLICTING':
    (a.verificationStatus==='NETWORK_VERIFIED'&&b.verificationStatus==='NETWORK_VERIFIED'?'CORROBORATED':'RESPONSE_VALIDATED'),
    conflicts};}

export class ExplorerBridgeAdapter{
  constructor({baseUrl,chain='markets',fetchImpl=globalThis.fetch,timeoutMs=5000,retries=2,
    mode='local-dev',allowedHosts=[],allowedChains=[],trustedGenesisHash=null,trustedChainId=null,environmentLabel=null}={}){
    this.environmentLabel=environmentLabel;this.identityVerified=false;this.verifiedGenesisHash=null;
    this.baseUrl=baseUrl?baseUrl.replace(/\/$/,''):null;this.chain=chain;
    this.fetchImpl=fetchImpl;this.timeoutMs=timeoutMs;this.retries=retries;
    this.networkId=null;this.environment='UNVERIFIED'; // never hardcoded; verified per-response
    this.gateway=validateGatewayConfig({baseUrl,chain,mode,allowedHosts,allowedChains,
      trustedGenesisHash,trustedChainId});}
  // Identity check: authoritative genesis hash / chain id vs configured trusted value.
  checkIdentity(data){
    const g=this.gateway,genesis=data&&(data.genesisHash||data.genesis_hash),
      chainId=data&&(data.chainId||data.chain_id||data.network);
    if(g.trustedGenesisHash&&genesis)
      return genesis===g.trustedGenesisHash?{status:'NETWORK_VERIFIED'}:{status:'CONFLICTING',error:'genesis hash mismatch'};
    if(g.trustedChainId&&chainId)
      return String(chainId)===String(g.trustedChainId)?{status:'NETWORK_VERIFIED'}:{status:'CONFLICTING',error:'chain id mismatch'};
    return{status:'RESPONSE_VALIDATED'};} // no trusted value or no identity reported: unverified
  async get(path){
    if(!this.baseUrl)return unavailable('explorer bridge not configured');
    if(!this.gateway.valid)return unavailable('gateway config rejected',
      {source:this.baseUrl,errors:this.gateway.errors});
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
        if(!v.valid)return{ok:false,reachable:true,observation:'invalid bridge response',source:this.baseUrl,
          verificationStatus:'SOURCE_IDENTIFIED',environment:'UNVERIFIED',networkId:null,
          errors:v.errors,latency:Date.now()-t0};
        const id=this.checkIdentity(data);
        if(id.status==='CONFLICTING')return{ok:false,reachable:true,observation:'network identity conflict',
          source:this.baseUrl,verificationStatus:'CONFLICTING',environment:'UNVERIFIED',networkId:null,
          errors:[id.error],latency:Date.now()-t0};
        const verified=id.status==='NETWORK_VERIFIED'||this.identityVerified;
        return{ok:true,reachable:true,data,source:this.baseUrl,observedAt:Date.now(),
          lastSuccessfulUpdate:Date.now(),latency:Date.now()-t0,
          verificationStatus:verified?'NETWORK_VERIFIED':id.status,environment:verified?(this.environmentLabel||this.chain):'UNVERIFIED',
          networkId:verified?this.chain:null};
      }catch(e){lastErr=e;if(attempt<this.retries)await new Promise(r=>setTimeout(r,250*(attempt+1)**2));}
    }
    return{ok:false,reachable:false,observation:'explorer bridge unreachable',source:this.baseUrl,
      verificationStatus:'SOURCE_IDENTIFIED',environment:'UNVERIFIED',networkId:null,
      errors:[String(lastErr&&lastErr.message||lastErr)]};}
  // Phase 3: prove network identity from genesis block (height 0) via bridge,
  // compared to operator-configured trusted genesis hash. No trusted value = never verified.
  async verifyIdentity(){
    const trusted=this.gateway.trustedGenesisHash;
    if(!trusted)return{ok:false,verificationStatus:'RESPONSE_VALIDATED',error:'no trusted genesis hash configured'};
    const r=await this.get('/api/block/0?chain='+encodeURIComponent(this.chain));
    if(!r.ok)return{ok:false,verificationStatus:r.verificationStatus,error:(r.errors||[]).join('; ')||'genesis fetch failed'};
    const hash=r.data&&(r.data.hash||r.data.blockHash||(r.data.block&&r.data.block.hash));
    if(!hash)return{ok:false,verificationStatus:'RESPONSE_VALIDATED',error:'genesis hash not reported by bridge'};
    if(hash!==trusted)return{ok:false,verificationStatus:'CONFLICTING',error:'genesis hash mismatch',genesisHash:hash};
    this.identityVerified=true;this.verifiedGenesisHash=hash;
    this.environment=this.environmentLabel||this.chain;this.networkId=this.chain;
    return{ok:true,verificationStatus:'NETWORK_VERIFIED',genesisHash:hash,environment:this.environment};}
  getNetworkInfo(){return this.get('/api/chains');}
  getNodeStatus(){return this.get('/api/status?chain='+encodeURIComponent(this.chain));}
  // Phase B independent Guardian probes. This bridge only verifies the
  // chain-tip and mempool shapes; Forge/Nexus/Sovereign readiness is not
  // fabricated from network-info/status, so those probes stay UNKNOWN
  // until a source reports their complete required fields.
  getChainTip(){return this.get('/api/status?chain='+encodeURIComponent(this.chain));}
  getPulseStatus(){return this.getChainTip();}
  getBlock(id){return this.get('/api/block/'+encodeURIComponent(id)+'?chain='+encodeURIComponent(this.chain));}
  getTransaction(txid){return this.get('/api/tx/'+encodeURIComponent(txid)+'?chain='+encodeURIComponent(this.chain));}
  getMempoolInfo(){return this.get('/api/mempool?chain='+encodeURIComponent(this.chain));}
  getMempoolTransactions(){return this.getMempoolInfo();}
  getInscription(id){return this.get('/api/inscription/'+encodeURIComponent(id)+'?chain='+encodeURIComponent(this.chain));}
  // Provenance: GET /api/inscription/:id/history?chain= (spec:
  // PROVENANCE-ENDPOINT-SPEC-2026-12-13.md). Response is untrusted and
  // shape-validated; malformed or absent endpoint = honest unavailable,
  // never fabricated parents/mints.
  async getInscriptionHistory(id){
    if(!id||typeof id!=='string')
      return unavailable('inscription history (id required)');
    const r=await this.get('/api/inscription/'+encodeURIComponent(id)+
      '/history?chain='+encodeURIComponent(this.chain));
    if(!r.ok)return{...r,observation:'inscription history unavailable',
      errors:[...(r.errors||[]),'provenance endpoint not verified on this gateway']};
    const v=validateInscriptionHistory(r.data,id);
    if(!v.valid)return{ok:false,reachable:true,
      observation:'invalid inscription history response',source:this.baseUrl,
      verificationStatus:'SOURCE_IDENTIFIED',environment:'UNVERIFIED',
      networkId:null,errors:v.errors,latency:r.latency};
    return{...r,data:v.history};}
  getRune(name){return this.get('/api/rune/'+encodeURIComponent(name)+'?chain='+encodeURIComponent(this.chain));}
  getRuneEtching(){return Promise.resolve(unavailable('rune etching status endpoint not verified'));}
  getOwnership(){return Promise.resolve({ok:false,reachable:false,status:'UNAVAILABLE',
    verificationStatus:'UNAVAILABLE',environment:'UNVERIFIED',networkId:null,
    observation:'ownership lookup not verified; inscription existence is not ownership',source:null,errors:['no verified ownership source']});}
  getIndexerStatus(){return Promise.resolve(unavailable('indexer completeness/gateway-agreement probe not verified on this bridge'));}
  getNexusStatus(){return this.getIndexerStatus();}
  getForgeReadiness(){return Promise.resolve(unavailable('forge creation/etch/inscribe/fee/listing/UTXO probe not verified on this bridge'));}
  getSovereignStatus(){return Promise.resolve(unavailable('sovereign presentation/explorer-route probe not verified on this bridge'));}
  getExplorerStatus(){return this.getSovereignStatus();}
}
