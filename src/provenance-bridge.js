// Read-only bridge provenance handler (PROVENANCE-ENDPOINT-SPEC-2026-12-13).
// Local handler only: no hosting, no signing, no writes, no wallet path.
// Data comes from an injected ord/indexer source; anything the source does
// not actually know is reported unavailable/incomplete, never fabricated.
//   indexer.getInscription(id) -> ord-shaped inscription object or null
//     {id, parents:[id|{id}], height, timestamp, address?, fee?}
//     parents MUST be an array when known; absent = unknown -> 503,
//     because [] in the contract means "verified no parents".
//   indexer.getTransfers(id)   -> optional [{type?,txid,height,timestamp,
//     from,to}] mint/transfer events; absent method = history incomplete.
export const INSCRIPTION_ID_RE=/^[0-9a-f]{64}i\d+$/;
export const PROVENANCE_CAPS={parents:64,events:1000,responseBytes:262144};
const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const str=v=>typeof v==='string'&&v.length<=256?v:null;

export function createRateLimiter({limit=120,windowMs=60000,now=()=>Date.now()}={}){
  const hits=new Map();
  return function allow(key){
    const t=now(),bucket=hits.get(key);
    if(!bucket||t-bucket.start>=windowMs){
      hits.set(key,{start:t,count:1});
      if(hits.size>10000)for(const[k,b]of hits)if(t-b.start>=windowMs)hits.delete(k);
      return{ok:true,remaining:limit-1,retryAfterMs:0};}
    bucket.count++;
    if(bucket.count>limit)return{ok:false,remaining:0,
      retryAfterMs:windowMs-(t-bucket.start)};
    return{ok:true,remaining:limit-bucket.count,retryAfterMs:0};};}

function normalizeEvent(e,fallbackType){
  if(!e||typeof e!=='object')return null;
  const type=str(e.type)||fallbackType;
  if(!type)return null;
  return{type,txid:str(e.txid),height:num(e.height),
    timestamp:num(e.timestamp),from:str(e.from),to:str(e.to)};}

export function buildHistory(id,inscription,transfers){
  // Returns {status, body}; pure, fixture-testable.
  if(!inscription)return{status:404,body:{error:'inscription not found'}};
  if(inscription.id!==undefined&&inscription.id!==id)
    return{status:502,body:{error:'indexer returned mismatched inscription id'}};
  if(!Array.isArray(inscription.parents))
    return{status:503,body:{error:'parent provenance unavailable from indexer',
      inscriptionId:id,historyComplete:false}};
  const parents=[];
  for(const p of inscription.parents){
    const pid=typeof p==='string'?p:p&&str(p.id??p.inscriptionId);
    if(!pid||!INSCRIPTION_ID_RE.test(pid))
      return{status:502,body:{error:'indexer returned malformed parent id'}};
    parents.push({id:pid,relationship:'parent'});}
  const parentsTruncated=parents.length>PROVENANCE_CAPS.parents;
  const reveal={type:'reveal',txid:id.slice(0,64),
    height:num(inscription.height),timestamp:num(inscription.timestamp),
    from:null,to:str(inscription.address)};
  let events=[reveal],historyComplete=Array.isArray(transfers);
  if(historyComplete){
    const rest=transfers.map(e=>normalizeEvent(e,'transfer')).filter(Boolean)
      .filter(e=>!(e.type==='reveal'&&e.txid===reveal.txid));
    rest.sort((a,b)=>((a.height??Infinity)-(b.height??Infinity))||
      ((a.timestamp??Infinity)-(b.timestamp??Infinity)));
    events=[reveal,...rest];}
  const eventsTruncated=events.length>PROVENANCE_CAPS.events;
  const body={inscriptionId:id,
    parents:parents.slice(0,PROVENANCE_CAPS.parents),
    events:events.slice(0,PROVENANCE_CAPS.events),
    historyComplete,
    ...(parentsTruncated?{parentsTruncated:true}:{}),
    ...(eventsTruncated?{eventsTruncated:true}:{})};
  if(JSON.stringify(body).length>PROVENANCE_CAPS.responseBytes)
    return{status:502,body:{error:'provenance response over size cap'}};
  return{status:200,body};}

export function createProvenanceHandler({indexer,allowedChains=['markets'],
  corsOrigin=null,rateLimit={limit:120,windowMs:60000},now=()=>Date.now()}={}){
  const allow=createRateLimiter({...rateLimit,now});
  const headers=extra=>({'content-type':'application/json',
    'cache-control':'no-store','x-content-type-options':'nosniff',
    ...(corsOrigin?{'access-control-allow-origin':corsOrigin,
      'access-control-allow-methods':'GET'}:{}),...extra});
  // req: {method,url,headers?,ip?} -> {status,headers,body}
  return async function provenanceHandler(req){
    const reply=(status,body,extra)=>({status,headers:headers(extra),body});
    if(!indexer||typeof indexer.getInscription!=='function')
      return reply(503,{error:'provenance indexer not configured'});
    if((req.method||'GET')!=='GET')
      return reply(405,{error:'read-only: GET only'},{allow:'GET'});
    let url;try{url=new URL(req.url,'http://bridge.local');}
    catch{return reply(400,{error:'malformed url'});}
    const m=url.pathname.match(/^\/api\/inscription\/([^/]+)\/history$/);
    if(!m)return reply(404,{error:'not found'});
    const chain=url.searchParams.get('chain');
    if(chain!==null&&allowedChains.length&&!allowedChains.includes(chain))
      return reply(400,{error:'chain not in allowlist'});
    let id;try{id=decodeURIComponent(m[1]);}catch{return reply(400,{error:'malformed id'});}
    if(!INSCRIPTION_ID_RE.test(id))
      return reply(400,{error:'malformed inscription id'});
    const rl=allow(String(req.ip||'unknown'));
    if(!rl.ok)return reply(429,{error:'rate limit exceeded'},
      {'retry-after':String(Math.ceil(rl.retryAfterMs/1000))});
    let inscription,transfers;
    try{
      inscription=await indexer.getInscription(id);
      if(inscription&&typeof indexer.getTransfers==='function')
        transfers=await indexer.getTransfers(id);
    }catch{return reply(503,{error:'provenance indexer unavailable',
      inscriptionId:id,historyComplete:false});}
    if(transfers!==undefined&&!Array.isArray(transfers))
      return reply(502,{error:'indexer returned malformed transfers'});
    const{status,body}=buildHistory(id,inscription,transfers);
    return reply(status,body,
      {'x-ratelimit-remaining':String(rl.remaining)});};}
