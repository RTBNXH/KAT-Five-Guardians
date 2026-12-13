// Local-only read-only provenance bridge server. NOT deployed, no hosting:
// binds 127.0.0.1 unless KAT_BRIDGE_HOST is explicitly set by the operator.
// Indexer source (pick one, both read-only):
//   KAT_PROVENANCE_INDEXER_FILE=<json>  {inscriptions:{id:{...}},
//                                        transfers:{id:[...]}}
//   KAT_ORD_URL=http://127.0.0.1:18082  ord server JSON /inscription/<id>
//     (parents/reveal only; no transfer tracking -> historyComplete:false)
// No source configured -> every request 503 honest unavailable.
import{createServer}from'node:http';
import{readFileSync}from'node:fs';
import{createProvenanceHandler}from'../../src/provenance-bridge.js';

export function fileIndexer(path){
  const data=JSON.parse(readFileSync(path,'utf8'));
  return{
    async getInscription(id){return data.inscriptions?.[id]??null;},
    async getTransfers(id){
      return Array.isArray(data.transfers?.[id])?data.transfers[id]:undefined;}};}

export function ordIndexer(baseUrl,fetchImpl=globalThis.fetch){
  const base=String(baseUrl).replace(/\/$/,'');
  return{async getInscription(id){
    const res=await fetchImpl(base+'/inscription/'+encodeURIComponent(id),
      {headers:{accept:'application/json'},signal:AbortSignal.timeout(5000)});
    if(res.status===404)return null;
    if(!res.ok)throw new Error('ord HTTP '+res.status);
    const d=await res.json();
    // ord reports parents as id list; absent field stays absent so the
    // handler answers 503 instead of fabricating "verified no parents".
    return{id:d.id,parents:d.parents,height:d.height,
      timestamp:d.timestamp,address:d.address};}};}

export function startProvenanceServer({indexer,host='127.0.0.1',port=18792,
  allowedChains=['markets'],corsOrigin=null}={}){
  const handler=createProvenanceHandler({indexer,allowedChains,corsOrigin});
  const server=createServer(async(req,res)=>{
    const r=await handler({method:req.method,url:req.url,
      ip:req.socket.remoteAddress});
    res.writeHead(r.status,r.headers);res.end(JSON.stringify(r.body));});
  return new Promise(resolve=>server.listen(port,host,()=>resolve(server)));}

if(import.meta.url==='file://'+process.argv[1]){
  const indexer=process.env.KAT_PROVENANCE_INDEXER_FILE
    ?fileIndexer(process.env.KAT_PROVENANCE_INDEXER_FILE)
    :process.env.KAT_ORD_URL?ordIndexer(process.env.KAT_ORD_URL):null;
  const host=process.env.KAT_BRIDGE_HOST||'127.0.0.1';
  const port=Number(process.env.KAT_BRIDGE_PORT||18792);
  const server=await startProvenanceServer({indexer,host,port,
    corsOrigin:process.env.KAT_CORS_ORIGIN||null});
  console.log('provenance bridge (read-only, local) http://'+host+':'+
    server.address().port+' indexer='+(indexer?'configured':'NONE (503)'));}
