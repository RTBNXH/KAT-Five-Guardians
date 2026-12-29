/* KAT testnet coin selection (2026-12-23) — pure, no chain
   access. Single source: tools/build-website.mjs embeds this
   verbatim (minus `export`) at the top of the wallet-drawer
   and FORGE signing scripts; tests import it directly.
   Protected UTXOs (inscription/rune/.kat domain — a domain
   IS an inscription —/locked/unclassified/spendable===false/
   immature coinbase) are NEVER selected as plain KAT.
   Resulting tx depth (max input depth + 1) must stay <=20,
   under the node descendant limit 25; deeper inputs are
   excluded, and if only they could fund it: DESCENDANT_LIMIT. */
export var KAT_MAX_TX_DEPTH=20,KAT_MAX_INPUTS=100;
function katNonEmpty(v){return Array.isArray(v)?v.length>0:
v&&typeof v==="object"?Object.keys(v).length>0:!!v;}
export function katUtxoProtected(u){
if(!u||typeof u!=="object")return true;
if(!/^[0-9a-f]{64}$/.test(u.txid||"")||!Number.isInteger(u.vout)||
u.vout<0||!Number.isSafeInteger(u.valueSat)||u.valueSat<=0)return true;
if(u.protected||u.inscribed||u.locked||u.domain||u.isDomain||
u.katDomain||u.unclassified||u.classification==="unclassified"||
u.spendable===false)return true;
if(katNonEmpty(u.inscriptions)||katNonEmpty(u.inscriptionIds)||
katNonEmpty(u.runeBalances)||katNonEmpty(u.runes)||
katNonEmpty(u.balances))return true;
return !!(u.coinbase&&!((u.confirmations||0)>100));}
export function katUtxoDepth(u){var d=null;
["ancestorCount","descendantCount","chainDepth"].forEach(function(k){
var v=Number(u&&u[k]);if(isFinite(v)&&v>=0)d=d===null?v:Math.max(d,v);});
if(d!==null)return Math.floor(d);
return u&&(u.confirmations||0)>0?0:1;}
/* opts: targetSat, feeSatFor(nInputs,withChange), maxInputs,
   dustSat=330, initialSat/initialInputs (already-chosen inputs,
   e.g. rune inputs), allowZero, foldDust (accept change<dust,
   caller folds it into fee), exactNoChange (default true),
   excludeKeys {txid:vout:1} counted as protected. */
export function katSelectCoins(utxos,opts){opts=opts||{};
var target=Number(opts.targetSat)||0,
feeFor=typeof opts.feeSatFor==="function"?opts.feeSatFor:function(){return 0;},
maxInputs=Math.max(1,Math.min(KAT_MAX_INPUTS,Math.floor(opts.maxInputs)||KAT_MAX_INPUTS)),
dust=Number.isSafeInteger(opts.dustSat)?opts.dustSat:330,
initSat=Number(opts.initialSat)||0,
initN=Math.max(0,Math.floor(opts.initialInputs)||0),
maxDepth=Math.max(1,Math.floor(opts.maxDepth)||KAT_MAX_TX_DEPTH),
excl=opts.excludeKeys||null,seen={},pool=[],deep=[],
exP={count:0,sat:0},exD={count:0,sat:0};
(Array.isArray(utxos)?utxos:[]).forEach(function(u){
var key=u&&u.txid+":"+u.vout;if(key&&seen[key])return;if(key)seen[key]=1;
if(katUtxoProtected(u)||(excl&&key&&excl[key])){exP.count++;
if(u&&Number.isSafeInteger(u.valueSat)&&u.valueSat>0)exP.sat+=u.valueSat;return;}
if(katUtxoDepth(u)+1>maxDepth){exD.count++;exD.sat+=u.valueSat;deep.push(u);return;}
pool.push(u);});
function attempt(list){var sorted=list.slice().sort(function(a,b){
return katUtxoDepth(a)-katUtxoDepth(b)||b.valueSat-a.valueSat||
(a.txid<b.txid?-1:a.txid>b.txid?1:a.vout-b.vout);}),inputs=[],inSum=0;
function check(){var n=initN+inputs.length,total=initSat+inSum,
feeCh=feeFor(n,true),change=total-target-feeCh;
if(change>=dust||(opts.foldDust&&change>=0))return{inputs:inputs,
inSum:inSum,feeSat:feeCh,change:change,withChange:change>=dust};
if(opts.exactNoChange!==false){var feeNc=feeFor(n,false);
if(total-target-feeNc===0)return{inputs:inputs,inSum:inSum,
feeSat:feeNc,change:0,withChange:false};}return null;}
if(opts.allowZero){var z=check();if(z)return z;}
for(var i=0;i<sorted.length&&inputs.length<maxInputs;i++){
inputs.push(sorted[i]);inSum+=sorted[i].valueSat;
var hit=check();if(hit)return hit;}return null;}
var spendableSat=pool.reduce(function(s,u){return s+u.valueSat;},0),
chosen=attempt(pool),
out={excludedProtected:exP,excludedDescendant:exD,
spendableSat:spendableSat,eligibleCount:pool.length,maxDepth:maxDepth};
if(!chosen){var deepCould=deep.length>0&&!!attempt(pool.concat(deep));
out.ok=false;out.code=deepCould?"DESCENDANT_LIMIT":"INSUFFICIENT";
out.inputs=[];out.inSum=spendableSat;out.totalInSum=initSat+spendableSat;
out.feeSat=null;out.change=null;out.depth=null;
out.detail=deepCould?"DESCENDANT_LIMIT — only UTXOs deep in an "+
"unconfirmed chain (resulting depth over "+maxDepth+"/20) could fund "+
"this; wait for a confirmation / confirm the split first, then retry. "+
"Nothing signed.":"INSUFFICIENT — spendable "+spendableSat+" Katoshi after "+
"excluding "+exP.count+" protected UTXO(s) ("+exP.sat+" Katoshi, never "+
"spent) and "+exD.count+" too-deep UTXO(s). Nothing signed.";
return out;}
var maxIn=chosen.inputs.reduce(function(m,u){
return Math.max(m,katUtxoDepth(u));},0);
out.ok=true;out.code="OK";out.inputs=chosen.inputs;out.inSum=chosen.inSum;
out.totalInSum=initSat+chosen.inSum;out.feeSat=chosen.feeSat;
out.change=chosen.change;out.withChange=chosen.withChange;
out.maxInputDepth=chosen.inputs.length?maxIn:0;
out.depth=chosen.inputs.length?maxIn+1:(initN?null:0);
out.detail="selected "+chosen.inputs.length+" input(s), depth "+
(out.depth===null?"from existing inputs":out.depth+"/20")+"; excluded "+
exP.count+" protected UTXO(s) ("+exP.sat+" Katoshi) and "+exD.count+
" too-deep UTXO(s)";return out;}
export function katPlanFanout(countOrUtxos,batchMax){
var cap=Math.max(1,Math.min(KAT_MAX_TX_DEPTH,Math.floor(batchMax)||KAT_MAX_TX_DEPTH)),
items=Array.isArray(countOrUtxos)?countOrUtxos:Array.from(
{length:Math.max(0,Math.floor(Number(countOrUtxos))||0)},
function(_,i){return i;}),batches=[];
for(var i=0;i<items.length;i+=cap)batches.push(items.slice(i,i+cap));
return{batches:batches,batchCount:batches.length,total:items.length,
batchMax:cap,confirmBetween:true,note:"Fan-out in batches of at most "+
cap+" chained spends; confirm each batch (wait for a block) before "+
"chaining the next, so unconfirmed depth never passes "+
KAT_MAX_TX_DEPTH+"/20 (node limit 25)."};}
/* mempool: gateway /api/mempool shape {total,totalVsize,
   feeEstimate:{basis:{txCount,totalVsize},tiers:[{id,satPerVb}]}}
   or plain {txCount,totalVsize,feeEstimate:{tiers}}. Result is
   max(user base, congestion floor), floor capped 1000, never
   below base; quiet mempool floor is the 1 Katoshi/vB relay min. */
export function katCongestionRate(mempool,baseRate){
var base=Number(baseRate);if(!isFinite(base)||base<=0)base=1;
var m=mempool&&typeof mempool==="object"?mempool:{},
fe=m.feeEstimate&&typeof m.feeEstimate==="object"?m.feeEstimate:{},
basis=fe.basis&&typeof fe.basis==="object"?fe.basis:{};
function pick(vals){for(var i=0;i<vals.length;i++)
if(vals[i]!==undefined&&vals[i]!==null&&isFinite(Number(vals[i])))
return Number(vals[i]);return null;}
var txCount=pick([m.txCount,m.total,basis.txCount]),
totalVsize=pick([m.totalVsize,basis.totalVsize]),tiers={};
(Array.isArray(fe.tiers)?fe.tiers:[]).forEach(function(t){
var r=Number(t&&t.satPerVb);
if(t&&t.id&&isFinite(r)&&r>0)tiers[t.id]=Math.min(r,1000);});
var floor=1,why="mempool quiet — relay minimum floor 1 Katoshi/vB",
blocks=totalVsize!==null?totalVsize/1000000:null;
if(tiers.normal||tiers.fast||tiers.economy){
var busy=blocks!==null&&blocks>1;
floor=busy&&tiers.fast?tiers.fast:(tiers.normal||tiers.fast||tiers.economy);
why="live gateway mempool estimate ("+(txCount===null?"UNKNOWN":txCount)+
" tx, "+(totalVsize===null?"UNKNOWN":totalVsize)+" vB"+
(blocks!==null?", ~"+blocks.toFixed(1)+" block(s) queued":"")+"): "+
(busy&&tiers.fast?"fast":"normal")+" tier floor "+floor+" Katoshi/vB";}
else if(blocks!==null&&blocks>1){
floor=blocks<=2?2:blocks<=3?5:blocks<=5?10:blocks<=10?20:50;
why="mempool holds ~"+blocks.toFixed(1)+" block(s) ("+totalVsize+
" vB) with no live tier estimate; congestion floor "+floor+" Katoshi/vB";}
else if(txCount!==null&&txCount>500){
floor=txCount<=2000?2:txCount<=10000?5:10;
why="mempool holds "+txCount+" tx with no live tier estimate; "+
"congestion floor "+floor+" Katoshi/vB";}
floor=Math.min(floor,1000);var rate=Math.max(base,floor);
return{rate:rate,baseRate:base,floor:floor,raised:rate>base,
txCount:txCount,totalVsize:totalVsize,reason:rate>base?
"Network busy — fee raised "+base+"->"+rate+" Katoshi/vB so it confirms ("+
why+")":"Fee kept at your "+base+" Katoshi/vB ("+why+")"};}
