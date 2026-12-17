import { createServer } from 'node:http';
import { createGateway, configFromEnv } from '/home/hatch/workspace/kat-five-guardians/tools/testnet-gateway.mjs';
let lastIp=null, claims=0;
const faucet = createServer((req,res)=>{
  lastIp=req.headers['x-kat-client-ip'];
  let b=''; req.on('data',c=>b+=c); req.on('end',()=>{
    res.writeHead(req.url.includes('claim')?200:200,{'content-type':'application/json'});
    if(req.url==='/api/faucet/claim'){claims++;res.end(JSON.stringify({ok:true,txid:'a'.repeat(64),height:101,confirmations:0,network:'testnet'}));}
    else if(req.url==='/api/faucet/status')res.end(JSON.stringify({ok:true,network:'testnet',dripAmountKat:10}));
    else res.end(JSON.stringify({ok:true,balanceKat:10}));
  });
});
await new Promise(r=>faucet.listen(0,'127.0.0.1',r));
const fp=faucet.address().port;
const cfg=configFromEnv({KAT_GATEWAY_PORT:'0',KAT_FAUCET_URL:`http://127.0.0.1:${fp}`,KAT_GATEWAY_TRUST_CF_IP:'1',KAT_GATEWAY_PUBLIC_TUNNEL:'1',KAT_FAUCET_CLAIM_RATE:'3'});
const rpc=async(m)=> m==='getblockchaininfo'?{chain:'test',blocks:0,headers:0,bestblockhash:'0'.repeat(64),initialblockdownload:false}
 : m==='getblockhash'?'0'.repeat(64)
 : m==='getblock'?{height:0,hash:'0'.repeat(64),time:1,size:1,tx:[]}
 : m==='getmempoolinfo'?{size:0,bytes:0}:{connections:0};
const gw=createGateway(cfg,{rpc});
const addr=await gw.start(); const base=`http://127.0.0.1:${addr.port}`;
const O={'Origin':'https://8ie8ieengine.xyz','Content-Type':'application/json','CF-Connecting-IP':'203.0.113.7'};
const addrT='tkat1pq78g5yzw72v239uq4wpl32q6cswkdje5tj40tzve0uqqkj4jv54qrwvl0a';
let n=0; const ok=(c,m)=>{console.log(c?'PASS':'FAIL',m); if(c)n++; else process.exitCode=1;};
let r=await fetch(base+'/api/faucet/claim',{method:'POST',headers:O,body:JSON.stringify({address:addrT})});
let j=await r.json(); ok(r.status===200&&j.ok&&j.txid,'claim proxied '+r.status+' '+JSON.stringify(j));
ok(lastIp==='203.0.113.7','client IP forwarded '+lastIp);
r=await fetch(base+'/api/faucet/claim',{method:'POST',headers:{...O,Origin:'https://evil.example'},body:JSON.stringify({address:addrT})});
ok(r.status===403,'evil origin 403');
r=await fetch(base+'/api/faucet/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({address:addrT})});
ok(r.status===403,'no origin 403');
r=await fetch(base+'/api/faucet/claim',{method:'POST',headers:O,body:JSON.stringify({address:'kat1pq78g5yzw72v239uq4wpl32q6cswkdje5tj40tzve0uqqkj4jv54qgpgpsg'})});
ok(r.status===400,'mainnet kat1 refused');
r=await fetch(base+'/api/faucet/status',{headers:O}); j=await r.json();
ok(r.status===200&&j.dripAmountKat===10,'status proxied');
r=await fetch(base+`/api/address/${addrT}/balance`,{headers:O}); j=await r.json();
ok(r.status===200&&j.balanceKat===10,'balance proxied');
r=await fetch(base+'/api/faucet/claim',{method:'OPTIONS',headers:{Origin:'https://8ie8ieengine.xyz','Access-Control-Request-Method':'POST'}});
ok(r.status===204&&r.headers.get('access-control-allow-origin')==='https://8ie8ieengine.xyz','preflight');
// claim rate: already 1 success +1 bad-addr counted? rate check before body: attempts so far from IP: success,evil(no,403 before),no-origin(no),kat1(yes)=2; 2 more ok, 3rd 429
await fetch(base+'/api/faucet/claim',{method:'POST',headers:O,body:JSON.stringify({address:addrT})});
r=await fetch(base+'/api/faucet/claim',{method:'POST',headers:O,body:JSON.stringify({address:addrT})});
ok(r.status===429,'claim rate limit 429 got '+r.status);
r=await fetch(base+'/status',{headers:O}); j=await r.json();
ok(j.faucetClaim===true&&j.chain==='test','status faucetClaim flag');
console.log(n+'/10'); await gw.stop(); faucet.close();
