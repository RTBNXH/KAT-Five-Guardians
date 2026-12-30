(function(){"use strict";
/* KAT Markets portal UI (testnet only), reconciled 2026-12-18
 * with the KATORDINALS wallet signMarketPsbt packet v4 and the
 * gateway src/markets.js dummy-template contract:
 *  list   seller signs asset input 1 (0x83) over dummy-template
 *         inputs [dummy-placeholder, asset], outputs [asset
 *         postage to seller, price to seller, ceil(1.5%) fee to
 *         the pinned recipient]; portal POSTs /markets/list
 *         with signedPsbtBase64 + sellerSigHex.
 *  buy    portal builds the completed sale (buyer dummy input
 *         0, seller asset input 1, buyer payment inputs 2..;
 *         outputs asset dummy+postage to buyer, price, fee,
 *         runestone for runes, change), wallet verifies the
 *         stored sellerSigHex and signs buyer inputs; portal
 *         broadcasts the returned txHex via /api/tx/broadcast.
 *  cancel wallet BIP340 canonical-message proof; portal POSTs
 *         /markets/cancel {message, nonce, expiresAt,
 *         signatureHex} and the gateway rebuilds the message
 *         from the stored listing before verifying. Cancel is
 *         OFF-CHAIN DELIST ONLY: the 0x83 seller sig is a
 *         bearer instrument, so a copy already revealed while
 *         active stays fillable at the listed price until the
 *         seller moves the asset UTXO. UI says so plainly.
 *  reveal listing views carry no sellerSigHex/psbtBase64
 *         (any status); buy first POSTs /markets/reveal
 *         {listingId, buyerAddress}, which the gateway
 *         answers only while active+unexpired+UTXO unspent.
 * Nothing is signed without the wallet popup; nothing is
 * broadcast except a wallet-signed buy txHex; every failure
 * says exactly what did not happen. */
var FEE_RECIPIENT="tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj";
var MIN_PRICE_SAT=22000,DUST=330;
function feeSat(p){return Number((BigInt(p)*3n+199n)/200n);}
function breakdown(p){var f=feeSat(p);return{priceSat:p,feeSat:f,totalSat:p+f};}
function kat(sat){return (sat/1e8).toFixed(8).replace(/0+$/,"").replace(/\.$/,".0")+" KAT";}
function el(id){return document.getElementById(id);}
function gateway(){try{if(typeof KAT_GATEWAY==="undefined"||!KAT_GATEWAY)return null;
var u=new URL(KAT_GATEWAY);if(u.protocol!=="https:")return null;
return KAT_GATEWAY.replace(/\/$/,"");}catch(e){return null;}}
function provider(){var p=window.cat||window.katordinals;
return p&&p.isKatordinalsWallet===true&&typeof p.request==="function"?p:null;}
function marketSigner(){var p=provider();
if(p&&typeof p.signMarketPsbt==="function")return p;
/* Built-in web wallet fallback (mobile, no extension): portal
   wallet wiring exposes signMarket with confirm approval. */
var w=window.__katWallet;
if(w&&typeof w.signMarket==="function"&&typeof w.account==="function"
&&w.account())return{isKatordinalsWallet:true,
getAccounts:function(){return Promise.resolve([w.account()]);},
requestAccounts:function(){return Promise.resolve([w.account()]);},
signMarketPsbt:function(params){return w.signMarket(params);}};
return null;}
function out(m){var o=el("kmkt-out");if(o)o.textContent=m;}
function status(m){var o=el("kmkt-status");if(o)o.textContent=m;}
var NO_WALLET="WALLET_UNAVAILABLE — connect the KATORDINALS extension, desktop wallet, or unlock the built-in web wallet first. Nothing was signed, listed, bought, cancelled, or broadcast.";
function req(method,path,body){var g=gateway();if(!g)return Promise.reject(new Error("GATEWAY_UNAVAILABLE — no https KAT gateway configured; nothing was signed or sent."));
return fetch(g+path,{method:method,headers:body?{"Content-Type":"application/json"}:{},
body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000),
credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"})
.then(function(r){return r.json().catch(function(){return null;})
.then(function(d){return{status:r.status,data:d};});});}
function getJson(path){return req("GET",path).then(function(r){
if(r.status!==200||!r.data||r.data.ok===false)throw new Error("gateway "+path+" answered HTTP "+r.status+
(r.data&&r.data.error?" ("+r.data.error+")":"")+" — data UNKNOWN, nothing invented, nothing signed.");
return r.data;});}
function account(){var p=marketSigner();if(!p)return Promise.reject(new Error(NO_WALLET));
return p.getAccounts().then(function(a){if(a&&a[0])return a[0];
return p.requestAccounts(["kat:testnet"]).then(function(b){
if(b&&b[0])return b[0];throw new Error("WALLET_UNAVAILABLE — no tkat1 account returned. Nothing signed.");});});}
function nonce(){var b=new Uint8Array(16);crypto.getRandomValues(b);
return Array.prototype.map.call(b,function(x){return x.toString(16).padStart(2,"0");}).join("");}
function isUtxo(u){return u&&/^[0-9a-f]{64}$/.test(u.txid||"")&&Number.isInteger(u.vout)&&u.vout>=0
&&Number.isSafeInteger(u.valueSat)&&u.valueSat>0;}
/* Same protected predicate as src/coin-select.js
   katUtxoProtected (markets-ui is embedded standalone, so it
   carries the identical check): inscription/KatRune/.kat-domain/
   locked/unclassified/spendable===false/immature coinbase
   never selected; resulting depth (input depth+1) <=20. */
function nonEmpty(v){return Array.isArray(v)?v.length>0:
v&&typeof v==="object"?Object.keys(v).length>0:!!v;}
function utxoDepth(u){var d=null;
["ancestorCount","descendantCount","chainDepth"].forEach(function(k){
var v=Number(u&&u[k]);if(isFinite(v)&&v>=0)d=d===null?v:Math.max(d,v);});
if(d!==null)return Math.floor(d);
return u&&(u.confirmations||0)>0?0:1;}
function spendable(u){return isUtxo(u)&&!u.protected&&!u.inscribed
&&!u.locked&&!u.domain&&!u.isDomain&&!u.katDomain&&!u.unclassified
&&u.classification!=="unclassified"&&u.spendable!==false
&&!nonEmpty(u.inscriptions)&&!nonEmpty(u.inscriptionIds)
&&!nonEmpty(u.runeBalances)&&!nonEmpty(u.runes)&&!nonEmpty(u.balances)
&&(!u.coinbase||(u.confirmations||0)>100)&&utxoDepth(u)+1<=20;}
function addressView(addr){return getJson("/address/"+encodeURIComponent(addr));}
/* Resolve the seller's asset UTXO from the gateway indexer:
 * inscription location + owning UTXO value, or the single rune
 * outpoint carrying exactly that rune (whole-outpoint listing,
 * matching the gateway rule). Fails honest, never guesses. */
function resolveAsset(type,id,addr,view){
var utxos=(view.utxos||[]).filter(isUtxo);
function utxoAt(txid,vout){for(var i=0;i<utxos.length;i++)
if(utxos[i].txid===txid&&utxos[i].vout===vout)return utxos[i];return null;}
if(type==="inscription"){
if(!/^[0-9a-f]{64}i\d{1,6}$/.test(id))throw new Error("Bad inscription id — expected <64hex>i<n>. Nothing signed.");
var insc=null;(view.inscriptions||[]).forEach(function(x){if(x.id===id)insc=x;});
if(!insc||!insc.location)throw new Error("Inscription "+id+" is not in your connected wallet per the gateway indexer (owner/location UNKNOWN or not yours). Nothing signed.");
var u=utxoAt(insc.location.txid,insc.location.vout);
if(!u)throw new Error("Inscription UTXO "+insc.location.txid+":"+insc.location.vout+" not in the gateway UTXO list for your address (truncated or spent). Nothing signed.");
if(u.valueSat<DUST)throw new Error("Inscription postage "+u.valueSat+" Katoshi is below the 330 Katoshi wallet minimum. Nothing signed.");
return{kind:"inscription",id:id,txid:u.txid,vout:u.vout,amountSat:u.valueSat};}
if(!/^\d{1,10}:\d{1,6}$/.test(id))throw new Error("Bad rune id — expected <block>:<tx>. Nothing signed.");
var hits=[];
(view.runeOutpoints||[]).forEach(function(o){var bals=o.balances||[];
if(bals.length===1&&bals[0].id===id)hits.push({o:o,amount:String(bals[0].amount)});});
if(hits.length!==1)throw new Error("KatRune "+id+": gateway shows "+hits.length+" whole-outpoint balance(s) for your address; listing needs exactly one outpoint carrying only this rune. Nothing signed.");
var ru=utxoAt(hits[0].o.txid,hits[0].o.vout);
if(!ru)throw new Error("KatRune UTXO "+hits[0].o.txid+":"+hits[0].o.vout+" not in the gateway UTXO list for your address. Nothing signed.");
if(ru.valueSat<DUST)throw new Error("KatRune postage "+ru.valueSat+" Katoshi is below the 330 Katoshi wallet minimum. Nothing signed.");
return{kind:"rune",id:id,runeId:id,runeAmount:hits[0].amount,txid:ru.txid,vout:ru.vout,amountSat:ru.valueSat};}
function cleanInput(i){Object.keys(i).forEach(function(k){
if(i[k]===undefined)delete i[k];});return i;}
function assetFromListing(l){
if(!l||!l.outpoint||!/^[0-9a-f]{64}$/.test(l.outpoint.txid||"")
||!Number.isInteger(l.outpoint.vout)||!Number.isSafeInteger(l.assetValueSat))
throw new Error("Listing carries no usable asset outpoint/postage (UNKNOWN) — buy refused, nothing signed.");
if(l.assetType==="inscription")return{kind:"inscription",id:l.assetId,
txid:l.outpoint.txid,vout:l.outpoint.vout,amountSat:l.assetValueSat};
if(l.assetType==="rune"&&l.runeAmount)return{kind:"rune",id:l.assetId,
runeId:l.assetId,runeAmount:String(l.runeAmount),
txid:l.outpoint.txid,vout:l.outpoint.vout,amountSat:l.assetValueSat};
throw new Error("Listing asset type/amount UNKNOWN — buy refused, nothing signed.");}
/* ---- KATLAS plots & citizens (2026-12-26 trading) ----
 * Plots and citizens ARE inscriptions (claim / character
 * envelopes), so they list, buy and delist through the exact
 * inscription flow in this file — no new market mechanics, the
 * same 1.5% buyer fee, the same settlement. The Plots /
 * Citizens categories are a client-side classification of
 * inscription listings: fetch the content from the gateway and
 * parse the envelope with the strict mirror below (same rules
 * as src/katlas.js parseKatlasInscription claim/character
 * branches and the src/katlas-characters.js trait tables; the
 * mirrored option lists are asserted equal to the canonical
 * tables by tests/katlas-trading.mjs). Content that does not
 * parse as a KATLAS envelope stays an ordinary inscription
 * listing — never guessed into a category. Prices are KAT
 * only; no USD figure appears anywhere in market UI. */
var KATLAS_GRID=10000,KATLAS_CAP=100000000,KATLAS_GLO=4950;
var KMKT_TRAIT_OPTIONS={
body:["male","female","male-tall","female-tall","male-broad","female-broad"],
skin:["porcelain","fair","sand","honey","tan","bronze","amber","umber","deep","espresso"],
hair:["bald","buzz","fade","spikes","mohawk","waves","bun","ponytail","braids","dreads","long","afro"],
hairColor:["black","brown","blonde","red","orange","gold","pink","purple","blue","green","silver","white"],
face:["determined","chill","fierce","happy","cool","royal","sly","sweet","stoic","star"],
outfit:["hoodie","denim","leather","armor","robe","tee","suit","crimson","goldset","neon","forest","royal","sunset","shadow","genesis-hoodie","rune-jacket","circuit-bomber","forge-crew","camo-set","varsity","band-tee","denim-vest","eclipse-coat","shadow-robe","tech-racer","tech-racer-blue","neon-circuit","neon-circuit-gold","shadow-ops-pro","gold-hood-set","cavalier","guardian-armor"],
accessory:["none","chain","headphones","crown","cap","shades","mic","sword","shield","halo","earrings","bandana","gold-medallion","vinyl-charm","glow-wristband","side-bag","black-halo","scroll-case"],
aura:["none","gold-glow","neon-red","neon-blue","neon-green","neon-pink","purple-haze","frost","shadow","white-halo"],
headwear:["auto","none","kat-cap-gold","genesis-hood","sentinel-visor","waveform-beanie","snapback","beanie-grey","bucket-camo","fitted-royal","leather-band","bandana-rock","hood-shadow","eclipse-cowl","void-mask","tech-visor","racer-beanie","racer-headset","neon-visor","ops-mask","gold-hood","cavalier-hat","guardian-helm"],
footwear:["auto","barefoot","gold-runners","circuit-kicks","genesis-boots","hightops","retro-runners","work-boots","leather-boots","studded-boots","chelsea-boots","shadow-wraps","eclipse-boots","silent-slippers","racer-hightops","neon-runners","ops-boots","buckle-boots","guardian-boots"]};
var KMKT_TRAIT_REQUIRED=["body","skin","hair","hairColor","face","outfit","accessory","aura"];
var KMKT_TRAIT_OPTIONAL=["headwear","footwear"];
/* Mirror of validateCharacterTraits: strict keys, option ids
 * only, optional layers may be absent and "auto" normalises
 * away. Returns the canonical spec or null. */
function kmktValidTraits(t){
if(!t||typeof t!=="object"||Array.isArray(t))return null;
var keys=Object.keys(t);
for(var i=0;i<keys.length;i++){
if(KMKT_TRAIT_REQUIRED.indexOf(keys[i])<0&&KMKT_TRAIT_OPTIONAL.indexOf(keys[i])<0)return null;}
var spec={};
var order=KMKT_TRAIT_REQUIRED.concat(KMKT_TRAIT_OPTIONAL);
for(var j=0;j<order.length;j++){var k=order[j],v=t[k];
if(v===undefined){if(KMKT_TRAIT_OPTIONAL.indexOf(k)>=0)continue;return null;}
if(typeof v!=="string"||KMKT_TRAIT_OPTIONS[k].indexOf(v)<0)return null;
if(KMKT_TRAIT_OPTIONAL.indexOf(k)>=0&&v==="auto")continue;
spec[k]=v;}
return spec;}
/* Mirror of validateCharacterName: trims to 1..24 chars, no
 * control characters; null when malformed. */
function kmktValidName(n){
if(typeof n!=="string")return null;
var t=n.trim();
if(t.length<1||t.length>24)return null;
if(/[\u0000-\u001f\u007f]/.test(t))return null;
return t;}
/* Strict envelope classifier (mirror of the claim/character
 * branches of parseKatlasInscription). Returns
 * {kind:"plot",plot:n} | {kind:"citizen",traits,name} | null. */
function classifyKatlasContent(contentType,text){
var base=String(contentType||"").split(";")[0].trim().toLowerCase();
if(base!=="application/json"&&base!=="text/plain")return null;
if(typeof text!=="string"||!text.length||text.length>65000)return null;
var j;try{j=JSON.parse(text);}catch(e){return null;}
if(!j||typeof j!=="object"||Array.isArray(j))return null;
if(j.p!=="katlas")return null;
var keys=Object.keys(j);
if(j.op==="claim"){
for(var i=0;i<keys.length;i++)if(["p","op","plot"].indexOf(keys[i])<0)return null;
if(!Number.isInteger(j.plot)||j.plot<0||j.plot>=KATLAS_CAP)return null;
return{kind:"plot",plot:j.plot};}
if(j.op==="character"){
for(var i2=0;i2<keys.length;i2++)if(["p","op","traits","name"].indexOf(keys[i2])<0)return null;
var traits=kmktValidTraits(j.traits);
if(traits===null)return null;
var name=null;
if(j.name!==undefined){
if(typeof j.name!=="string")return null;
if(j.name.trim().length>0){name=kmktValidName(j.name);if(name===null)return null;}}
return{kind:"citizen",traits:traits,name:name};}
return null;}
function katlasCoords(n){return{x:n%KATLAS_GRID,y:Math.floor(n/KATLAS_GRID)};}
function katlasDistrictName(x,y){
var dx=Math.floor((x-KATLAS_GLO)/100),dy=Math.floor((y-KATLAS_GLO)/100);
return(dx===0&&dy===0)?"Genesis District":"District "+dx+", "+dy;}
/* ---- Plot number classes + built lane (2026-12-26 ranking) ----
 * DeWayn: one Plots market, ranked in lanes. NUMBER lanes are
 * pure arithmetic on the plot number itself — the genesis
 * centre 100x100, the 1-100 class, low hundreds, round numbers
 * and digit patterns are facts about the digits, stated as
 * facts only (no rarity or price claims anywhere). The BUILT
 * lane ranks by on-chain build facts from the gateway's own
 * KATLAS plot view (latest version, block count, version
 * count, latest build height) — the same view the card badge
 * reads. Lanes are sort/filter modes over the one Plots list,
 * never separate markets. */
function katlasNumberFacts(n){
if(!Number.isInteger(n)||n<0||n>=KATLAS_CAP)return null;
var c=katlasCoords(n),s=String(n);
var genesis=c.x>=KATLAS_GLO&&c.x<KATLAS_GLO+100
&&c.y>=KATLAS_GLO&&c.y<KATLAS_GLO+100;
var lowClass=null;
if(n>=1&&n<=100)lowClass="1–100";
else if(n>=101&&n<=999)lowClass="Low hundreds";
var round=null;
if(n>0&&n%1000===0)round="Round number — ends in 000";
else if(n>0&&n%100===0)round="Round number — ends in 00";
var patterns=[];
if(s.length>=2){
var allSame=true;
for(var i=1;i<s.length;i++)if(s[i]!==s[0]){allSame=false;break;}
if(allSame)patterns.push("Repeating digits");
else if(s===s.split("").reverse().join(""))patterns.push("Palindrome");}
return{genesis:genesis,lowClass:lowClass,round:round,patterns:patterns};}
function katlasNumberLabels(n){
var f=katlasNumberFacts(n);if(!f)return[];
var out=[];
if(f.genesis)out.push("Genesis Centre");
if(f.lowClass)out.push(f.lowClass==="1–100"?"Number 1–100 class":"Low hundreds");
if(f.round)out.push(f.round);
f.patterns.forEach(function(p){out.push(p);});
return out;}
/* Built facts per plot number, from the gateway KATLAS plot
 * view (buildings-travel model: the validated build chain on
 * the plot, whoever owns it now). Cached like mkKinds; a plot
 * whose view cannot be read stays state:"done" built:false
 * ONLY after a failed read — filters treat unknown (loading)
 * as not-yet-matching and the completion re-render settles it.
 * No build is ever invented: no badge, no built rank, until
 * the gateway's own view says so. */
var mkPlotFacts={};
function plotFacts(n){
if(!Number.isInteger(n))return Promise.resolve(null);
var cur=mkPlotFacts[n];
if(cur)return cur.promise||Promise.resolve(cur);
var entry={state:"loading",built:false,version:0,blocks:0,
versions:0,height:null};
mkPlotFacts[n]=entry;
var g=gateway();
if(!g){entry.state="done";return Promise.resolve(entry);}
entry.promise=getJson("/katlas/plot/"+n).then(function(d){
/* Gateway answers the plot view at top level (plot:<number>,
 * build:{...}); tolerate a {plot:{...}} wrap too. */
var v=d||{};
if(v.plot&&typeof v.plot==="object")v=v.plot;
var b=v.build;
if(b){entry.built=true;
entry.version=Number.isInteger(b.version)?b.version:0;
entry.blocks=Number.isInteger(b.blocks)?b.blocks:0;
entry.height=Number.isInteger(b.height)?b.height:null;
entry.versions=Array.isArray(v.buildHistory)&&v.buildHistory.length
?v.buildHistory.length:1;}
entry.state="done";
if(mkListings.length)render(mkListings);
return entry;}).catch(function(){entry.state="done";return entry;});
return entry.promise;}
function listingPlotNumber(l){
var k=l?mkKinds[l.assetId]:null;
return k&&k.state==="done"&&k.kind==="plot"
&&Number.isInteger(k.plot)?k.plot:null;}
function listingPlotFacts(l){
var n=listingPlotNumber(l);
if(n===null)return null;
var f=mkPlotFacts[n];
return f&&f.state==="done"?f:null;}
/* Plots-tab view state: class filter chip + sort mode. */
var mkPlotSort="new",mkPlotClass="all";
var PLOT_CLASS_CHIPS=[["all","All plots"],["bare","Bare land"],
["built","Built"],["genesis","Genesis Centre"],["low100","1–100"],
["round","Round"],["pattern","Pattern"]];
var PLOT_SORTS=[["new","Newest"],["priceAsc","Price low → high"],
["priceDesc","Price high → low"],["numberAsc","Lowest number"],
["builtDesc","Most built"]];
function plotMatchesClass(l){
if(mkPlotClass==="all")return true;
var n=listingPlotNumber(l);if(n===null)return false;
if(mkPlotClass==="bare"||mkPlotClass==="built"){
var f=listingPlotFacts(l);if(!f)return false;
return mkPlotClass==="built"?f.built:!f.built;}
var nf=katlasNumberFacts(n);if(!nf)return false;
if(mkPlotClass==="genesis")return nf.genesis;
if(mkPlotClass==="low100")return nf.lowClass==="1–100";
if(mkPlotClass==="round")return !!nf.round;
if(mkPlotClass==="pattern")return nf.patterns.length>0;
return true;}
function applyPlotView(listings){
var out=(listings||[]).filter(plotMatchesClass);
function price(l){return Number.isSafeInteger(l.priceSat)?l.priceSat:null;}
if(mkPlotSort==="priceAsc"||mkPlotSort==="priceDesc"){
var dir=mkPlotSort==="priceAsc"?1:-1;
out.sort(function(a,b){var x=price(a),y=price(b);
if(x===null&&y===null)return 0;
if(x===null)return 1;if(y===null)return -1;
return(x-y)*dir;});}
else if(mkPlotSort==="numberAsc"){
out.sort(function(a,b){var x=listingPlotNumber(a),y=listingPlotNumber(b);
if(x===null&&y===null)return 0;
if(x===null)return 1;if(y===null)return -1;
return x-y;});}
else if(mkPlotSort==="builtDesc"){
out.sort(function(a,b){
var fa=listingPlotFacts(a),fb=listingPlotFacts(b);
var ba=fa&&fa.built?fa.blocks:-1,bb=fb&&fb.built?fb.blocks:-1;
if(bb!==ba)return bb-ba;
var va=fa&&fa.built?fa.versions:0,vb=fb&&fb.built?fb.versions:0;
if(vb!==va)return vb-va;
var ha=fa&&fa.height!==null?fa.height:-1,
hb=fb&&fb.height!==null?fb.height:-1;
return hb-ha;});}
return out;}
function setPlotView(sort,cls){
if(sort)mkPlotSort=sort;
if(cls)mkPlotClass=cls;
mkShown=PAGE_SIZE;
if(mkListings.length)render(mkListings);}
/* Classification state per inscription id:
 * {state:"loading"|"done",kind:null|"plot"|"citizen",...}. */
var mkKinds={};
function listingKind(l,kinds){
if(!l)return "inscription";
if(l.assetType==="rune")return "rune";
var k=kinds?kinds[l.assetId]:null;
return k&&k.state==="done"&&k.kind?k.kind:"inscription";}
function marketCounts(listings,kinds){
var c={all:(listings||[]).length,inscription:0,plot:0,citizen:0,rune:0};
(listings||[]).forEach(function(l){c[listingKind(l,kinds)]++;});
return c;}
function applyMarketFilter(listings,filter,runeId,kinds){
return(listings||[]).filter(function(l){
if(runeId)return l.assetType==="rune"&&String(l.assetId)===String(runeId);
if(!filter||filter==="all")return true;
return listingKind(l,kinds)===filter;});}
function classifyListing(l){
if(!l||l.assetType!=="inscription")return Promise.resolve(null);
var id=l.assetId,cur=mkKinds[id];
if(cur){
/* A transient gateway failure must not permanently classify an
 * asset as a plain inscription (2026-12-27 storefront finding:
 * content-fetch flakes locked town plots in as inscriptions).
 * Failed entries retry after a cooldown instead. */
if(cur.state==="failed"&&Date.now()>=cur.retryAt)delete mkKinds[id];
else return cur.promise||Promise.resolve(cur);}
var g=gateway();
var entry={state:"loading",kind:null,plot:null,traits:null,name:null};
mkKinds[id]=entry;
if(!g){entry.state="done";return Promise.resolve(entry);}
entry.promise=getJson("/inscription/"+encodeURIComponent(id)).then(function(d){
var i=(d&&d.inscription)||d||{};
var ct=String(i.contentType||"").split(";")[0].trim().toLowerCase();
if((ct!=="application/json"&&ct!=="text/plain")
||!(typeof i.size==="number"&&i.size<=65000))return null;
return fetch(g+"/content/"+encodeURIComponent(id),
{signal:AbortSignal.timeout(12000),credentials:"omit",cache:"no-store",
referrerPolicy:"no-referrer"}).then(function(r){
if(!r.ok)throw new Error("content HTTP "+r.status);
var rct=r.headers.get("content-type")||i.contentType||"";
return r.text().then(function(t){return{ct:rct,text:t};});});})
.then(function(res){
if(res){var k=classifyKatlasContent(res.ct,res.text);
if(k){entry.kind=k.kind;
if(k.kind==="plot")entry.plot=k.plot;
if(k.kind==="citizen"){entry.traits=k.traits;entry.name=k.name;}}}
entry.state="done";
if(mkListings.length)render(mkListings);
return entry;})
.catch(function(){entry.state="failed";entry.retryAt=Date.now()+45000;entry.kind=null;return entry;});
return entry.promise;}
function classifyAll(listings){
(listings||[]).forEach(function(l){
if(l.assetType==="inscription")classifyListing(l);});}
function classifyAssetId(type,id){
if(type!=="inscription")return Promise.resolve(null);
return classifyListing({assetType:"inscription",assetId:id})
.then(function(e){return e?e.kind:null;});}
var PLOT_SALE_WARNING="Everything built on this plot goes with it — the buyer gets the land and the buildings, and can keep building on top of them. You are selling the plot's claim inscription; the builds stay on the plot for whoever owns it, and the buyer publishes the next versions. Your build inscriptions remain in your wallet as history, but once the plot is sold or transferred you can no longer publish new builds to it.";
var CITIZEN_SALE_WARNING="Citizens are avatars. If this citizen is the one standing on your plots as your city avatar, selling it makes it the buyer's avatar when the sale settles — and your next citizen (if you have one) becomes your avatar instead. The avatar follows whoever holds the character inscription.";
function buildListParams(asset,seller,priceSat,listingExpiresAt){
var f=feeSat(priceSat);
return{action:"list",asset:asset,seller:seller,priceSat:priceSat,
marketFeeSat:f,listingExpiresAt:listingExpiresAt,
psbt:{sighashType:0x83,feeSat:0,inputs:[
{role:"dummy-placeholder",txid:"0".repeat(64),vout:4294967295,amountSat:0},
{role:"asset",txid:asset.txid,vout:asset.vout,amountSat:asset.amountSat,
address:seller,sighashType:0x83,
inscribed:asset.kind==="inscription"?true:undefined,
locked:asset.kind==="rune"?true:undefined}].map(cleanInput),
outputs:[
{role:"asset",address:seller,amountSat:asset.amountSat},
{role:"seller-payment",address:seller,amountSat:priceSat},
{role:"market-fee",address:FEE_RECIPIENT,amountSat:f}]}};}
/* Canonical runestone for a rune sale: pointer 0 + one edict
 * moving the full rune amount to output 0 (asset to buyer).
 * Byte-identical to the wallet encoder (forge-runes.js). */
function leb(n){var out=[];n=BigInt(n);do{var b=Number(n&127n);n>>=7n;
if(n>0n)b|=128;out.push(b);}while(n>0n);return out;}
function runestoneHex(runeId,runeAmount){
var m=/^(\d+):(\d+)$/.exec(runeId||"");
if(!m)throw new Error("Bad rune id for runestone: "+runeId);
var ints=[22n,0n,0n,BigInt(m[1]),BigInt(m[2]),BigInt(runeAmount),0n];
var payload=[];ints.forEach(function(n){payload.push.apply(payload,leb(n));});
var push=payload.length<76?[payload.length]
:payload.length<=255?[0x4c,payload.length]
:[0x4d,payload.length&255,payload.length>>8];
return [0x6a,0x5d].concat(push,payload)
.map(function(b){return b.toString(16).padStart(2,"0");}).join("");}
/* Exact vsize of the completed sale, mirroring the wallet
 * marketKeyPathVsize: P2TR inputs, one Schnorr witness each
 * (+1 sighash byte on the seller 0x83 input), P2TR outputs,
 * optional runestone OP_RETURN. Network fee = ceil(vsize*rate)
 * exactly — the wallet rejects any other feeSat. */
function marketVsize(inputs,outputs){
function vl(n){return n<0xfd?1:n<=0xffff?3:5;}
var nonWit=4+vl(inputs.length)+inputs.length*41+vl(outputs.length)+4;
outputs.forEach(function(o){var sl=o.role==="opreturn"?o.dataHex.length/2:34;
nonWit+=8+vl(sl)+sl;});
var wit=2;inputs.forEach(function(i){wit+=1+1+64+(i.sighashType?1:0);});
return Math.ceil((nonWit*4+wit)/4);}
/* Buyer coin selection: smallest spendable UTXO >=330 Katoshi as
 * the dummy (its Katoshi return inside the asset output), then
 * payment inputs (confirmed/lowest-depth first, then largest)
 * until price+fee+network fee is covered with >=330 change,
 * or exactly covered with no change. Protected (inscription/
 * rune/.kat domain/locked), immature coinbase, and too-deep
 * (resulting depth >20) UTXOs are never selected. */
function buildBuyParams(l,buyer,utxos,feeRate){
var asset=assetFromListing(l);
if(!Number.isSafeInteger(l.priceSat)||l.priceSat<MIN_PRICE_SAT)
throw new Error("Listing price UNKNOWN or below minimum — buy refused, nothing signed.");
if(!/^[0-9a-f]{128}$/.test(l.sellerSigHex||""))
throw new Error("No seller signature revealed for this listing (gateway reveals it at buy time only while active; a delisted/expired/sold listing reveals nothing) — buy refused. Nothing signed.");
if(buyer===l.sellerAddress)throw new Error("You are the seller — self-buy refused. Cancel the listing instead. Nothing signed.");
var f=feeSat(l.priceSat);
if(Number.isSafeInteger(l.feeSat)&&l.feeSat!==f)
throw new Error("Listing feeSat "+l.feeSat+" != ceil(1.5% price) "+f+" — buy refused, nothing signed.");
var pool=(utxos||[]).filter(spendable)
.sort(function(a,b){return utxoDepth(a)-utxoDepth(b)||a.valueSat-b.valueSat;});
var dummy=null,payPool=[];
pool.forEach(function(u){if(!dummy&&u.valueSat>=DUST)dummy=u;else payPool.push(u);});
if(!dummy)throw new Error("No spendable dummy UTXO >=330 Katoshi in your wallet (protected/immature excluded). Nothing signed.");
payPool.sort(function(a,b){return utxoDepth(a)-utxoDepth(b)||b.valueSat-a.valueSat;});
var tail=asset.kind==="rune"
?[{role:"opreturn",amountSat:0,dataHex:runestoneHex(asset.runeId,asset.runeAmount)}]:[];
var baseOutputs=[
{role:"asset",address:buyer,amountSat:dummy.valueSat+asset.amountSat},
{role:"seller-payment",address:l.sellerAddress,amountSat:l.priceSat},
{role:"market-fee",address:FEE_RECIPIENT,amountSat:f}].concat(tail);
function inputsWith(pay){return[
{role:"dummy",txid:dummy.txid,vout:dummy.vout,amountSat:dummy.valueSat,address:buyer},
{role:"asset",txid:asset.txid,vout:asset.vout,amountSat:asset.amountSat,
address:l.sellerAddress,sighashType:0x83,
inscribed:asset.kind==="inscription"?true:undefined,
locked:asset.kind==="rune"?true:undefined}].map(cleanInput).concat(pay.map(function(u){
return{role:"payment",txid:u.txid,vout:u.vout,amountSat:u.valueSat,address:buyer};}));}
var pay=[],inSum=dummy.valueSat+asset.amountSat,chosen=null;
for(var i=0;i<payPool.length&&!chosen;i++){
pay.push(payPool[i]);inSum+=payPool[i].valueSat;
var outSum=baseOutputs.reduce(function(s,o){return s+o.amountSat;},0);
var inputs=inputsWith(pay);
var feeCh=Math.ceil(marketVsize(inputs,
baseOutputs.concat([{role:"change"}]))*feeRate-1e-9);
var change=inSum-outSum-feeCh;
if(change>=DUST)chosen={inputs:inputs,feeSat:feeCh,
outputs:baseOutputs.concat([{role:"change",address:buyer,amountSat:change}])};
else{var feeNc=Math.ceil(marketVsize(inputs,baseOutputs)*feeRate-1e-9);
if(inSum-outSum-feeNc===0)chosen={inputs:inputs,feeSat:feeNc,outputs:baseOutputs};}}
if(!chosen)throw new Error("Insufficient spendable testnet KAT: need price "+kat(l.priceSat)
+" + 1.5% fee "+kat(f)+" + network fee at "+feeRate+" Katoshi/vB (dummy "+dummy.valueSat
+" Katoshi returns in the asset output; protected UTXOs excluded). Nothing signed.");
return{action:"buy",asset:asset,seller:l.sellerAddress,buyer:buyer,
priceSat:l.priceSat,marketFeeSat:f,
listingExpiresAt:l.expiresAt*1000,listingId:l.id,
sellerSigHex:l.sellerSigHex,feeRateSatPerVb:feeRate,
psbt:{sighashType:0,feeSat:chosen.feeSat,inputs:chosen.inputs,outputs:chosen.outputs}};}
function buildCancelParams(l,seller,nonceValue,expiresAt){
var asset=assetFromListing(l);
return{action:"cancel",asset:asset,seller:seller,priceSat:l.priceSat,
marketFeeSat:feeSat(l.priceSat),listingId:l.id,
nonce:nonceValue,expiresAt:expiresAt};}
var EXPLAIN="Listing = signed offer in orderbook (off-chain). Sale settles on-chain in one tx. Delist removes offer; to fully revoke signed offer move the UTXO.";
var mkFilter="all",mkListings=[],mkRuneId=null;
/* Declutter (2026-12-26): one filtered view at a time behind
 * sticky sub-tabs, cards in a grid, paged by Show More —
 * never an endless doom-scroll list. */
var PAGE_SIZE=24,mkShown=PAGE_SIZE;
function shortAddr(a){a=String(a||"UNKNOWN");return a.length>20?a.slice(0,12)+"…"+a.slice(-6):a;}
function linkBtn(label,href){var a=document.createElement("a");a.className="btn";
a.textContent=label;a.href=href;a.target="_blank";a.rel="noopener noreferrer";return a;}
function absGw(u,g){if(typeof u!=="string"||!u)return null;
 if(u.charAt(0)==="/")return g+u;
 try{var x=new URL(u);return x.origin===new URL(g).origin?u:null;}
 catch(e){return null;}}
/* KATLAS card art: plot thumbnail + citizen portrait, drawn
 * with the portal's own KATLAS renderers when the KATLAS tab
 * module is present (window.__katKatlas), with a deterministic
 * local fallback in the same gold/amber tones — never a
 * letter, never invented art. */
function drawPlotThumb(cv,l,info){
 var n=info.plot,c=katlasCoords(n);
 var KK=window.__katKatlas;
 if(KK&&typeof KK.drawThumb==="function"){
  try{KK.drawThumb(cv,{plot:n,x:c.x,y:c.y,status:"claimed",
   claimInscriptionId:l.assetId});return;}catch(e){}}
 var ctx=cv.getContext&&cv.getContext("2d");if(!ctx)return;
 ctx.fillStyle="#0a0a0c";ctx.fillRect(0,0,cv.width,cv.height);
 var tones=["#f4c542","#ffb020","#ff7a00","#c46a1b","#6e4514"];
 var seed=2166136261;var s=String(c.x+","+c.y+":"+(l.assetId||""));
 for(var i=0;i<s.length;i++){seed^=s.charCodeAt(i);seed=(seed*16777619)>>>0;}
 function rnd(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;seed>>>=0;
  return seed/4294967296;}
 var cols=18,rows=13,cw=cv.width/cols,ch=cv.height/rows;
 for(var gy=0;gy<rows;gy++)for(var gx=0;gx<cols;gx++){
  if(rnd()>0.5)continue;
  ctx.fillStyle=tones[Math.floor(rnd()*tones.length)];
  ctx.fillRect(gx*cw+0.5,gy*ch+0.5,Math.max(1,cw-1),Math.max(1,ch-1));}}
function drawCitizenPortrait(cv,info){
 var KK=window.__katKatlas;
 if(KK&&KK.characters&&typeof KK.characters.drawPortrait==="function"
  &&info.traits){
  try{KK.characters.drawPortrait(cv,info.traits);return;}catch(e){}}
 var ctx=cv.getContext&&cv.getContext("2d");if(!ctx)return;
 ctx.fillStyle="#141821";ctx.fillRect(0,0,cv.width,cv.height);
 ctx.fillStyle="#f4c542";ctx.font="bold 52px sans-serif";
 ctx.textAlign="center";
 var nm=info.name||"KATLAS Citizen";
 ctx.fillText(nm.slice(0,1).toUpperCase()||"K",cv.width/2,cv.height/2+18);}
function prettyTrait(v){return String(v||"").replace(/-/g," ")
 .replace(/\b\w/g,function(ch){return ch.toUpperCase();});}
function citizenSummary(info){
 var KK=window.__katKatlas;
 if(KK&&KK.characters&&typeof KK.characters.summary==="function"
  &&info.traits){
  try{return KK.characters.summary(info.traits);}catch(e){}}
 var t=info.traits||{};
 return[t.body,t.skin,t.hair,t.face,t.outfit].filter(Boolean)
  .map(prettyTrait).join(" · ");}
function fillKatlasArt(art,title,l,kind,info,sub){
 if(kind==="plot"){
  if(!info||typeof info.plot!=="number"){
   art.textContent="Plot UNKNOWN — claim envelope unreadable. Nothing invented.";return;}
  var c=katlasCoords(info.plot);
  /* Collectors shop the number: the plot NUMBER is the card's
   * headline, big; coords + district + claim # ride the sub
   * line, with the number-class labels (arithmetic facts about
   * the digits) appended when they apply. */
  title.setAttribute("class","kmkt-num");
  title.textContent="Plot #"+info.plot.toLocaleString();
  if(sub){sub.textContent="Plot "+c.x.toLocaleString()+", "
   +c.y.toLocaleString()
   +" · "+katlasDistrictName(c.x,c.y)
   +" · Claim inscription "+(l.inscriptionNumber!=null
     ?"#"+l.inscriptionNumber:String(l.assetId).slice(0,12)+"…");
   var labels=katlasNumberLabels(info.plot);
   if(labels.length)sub.textContent+=" · "+labels.join(" · ");}
  var cv=document.createElement("canvas");cv.width=144;cv.height=108;
  cv.setAttribute("aria-label","Plot pattern for "+c.x+", "+c.y);
  art.textContent="";art.appendChild(cv);
  drawPlotThumb(cv,l,info);
  /* Built badge + summary (2026-12-26 buildings-travel rule):
   * a built plot's build shows on its card. Data comes from
   * the gateway's own KATLAS plot view via the shared facts
   * cache; if it cannot be read, NO badge is shown — a build
   * is never invented. */
  plotFacts(info.plot).then(function(f){
   if(!f||!f.built)return;
   var badge=document.createElement("div");badge.className="kmkt-badge";
   badge.textContent="BUILT — v"+f.version;
   art.appendChild(badge);
   if(sub)sub.textContent+=" · Built — v"+f.version+" · "+f.blocks
     +" blocks · "+f.versions+" version"+(f.versions===1?"":"s")
     +(f.height!==null?" · latest build at block "+f.height:"")
     +" — buildings go with the plot";
  }).catch(function(){});
  return;}
 if(kind==="citizen"){
  if(!info||!info.traits){
   art.textContent="Citizen UNKNOWN — character envelope unreadable. Nothing invented.";return;}
  title.textContent=info.name||"KATLAS Citizen";
  if(sub)sub.textContent="Character "
   +(l.inscriptionNumber!=null?"#"+l.inscriptionNumber
     :String(l.assetId).slice(0,12)+"…")
   +" · "+citizenSummary(info);
  var cv2=document.createElement("canvas");cv2.width=144;cv2.height=180;
  cv2.setAttribute("aria-label","Voxel character portrait");
  art.textContent="";art.appendChild(cv2);
  drawCitizenPortrait(cv2,info);return;}
 art.textContent="Preview UNKNOWN — asset type/id not recognized. Nothing invented.";}
function fillArt(art,title,l,sub){
 var kind=listingKind(l,mkKinds);
 if(kind==="plot"||kind==="citizen"){
  fillKatlasArt(art,title,l,kind,mkKinds[l.assetId],sub);return;}
 var g=gateway();if(!g){art.textContent="Preview UNKNOWN — no gateway configured.";return;}
 var joinedPv=absGw(l.previewUrl,g),joinedCt=l.contentType||null,
  joinedCu=absGw(l.contentUrl,g);
 function fail(){art.textContent="Preview UNKNOWN — gateway did not serve asset metadata. Nothing invented.";}
 if(l.assetType==="inscription"&&/^[0-9a-f]{64}i\d{1,6}$/.test(l.assetId||"")){
  if(joinedPv&&joinedCt&&window.__katPreview){
   var fn=window.__katPreview.node({ct:joinedCt,url:joinedCu||g+"/content/"+l.assetId,
    preview:joinedPv,thumb:true,name:"Inscription "+String(l.assetId).slice(0,12)});
   if(fn){art.textContent="";art.appendChild(fn);
    title.textContent="Inscription "+(l.inscriptionNumber!=null?"#"+l.inscriptionNumber:String(l.assetId).slice(0,12)+"…")
     +" · "+joinedCt;return;}}
  getJson("/inscription/"+encodeURIComponent(l.assetId)).then(function(d){
   var i=(d&&d.inscription)||d||{};
   var ct=joinedCt||i.contentType;
   title.textContent="Inscription #"+(i.number!=null?i.number:(l.inscriptionNumber!=null?l.inscriptionNumber:"UNKNOWN"))+" · "+String(ct||"type UNKNOWN")
    +(i.size!=null?" · "+i.size+" B":"")+" · "+String(l.assetId).slice(0,12)+"…";
   var n=window.__katPreview?window.__katPreview.node({ct:ct,
    url:joinedCu||g+"/content/"+l.assetId,preview:joinedPv||g+"/preview/"+l.assetId,thumb:true,
    name:"Inscription #"+(i.number!=null?i.number:"")}):null;
   art.textContent="";if(n)art.appendChild(n);
   else art.textContent="Preview UNKNOWN — unsupported content type "+String(i.contentType||"unknown")+". Open Content / Raw.";
  }).catch(fail);return;}
 if(l.assetType==="rune"&&/^\d{1,10}:\d{1,6}$/.test(l.assetId||"")){
  getJson("/rune/"+encodeURIComponent(l.assetId)).then(function(d){
   var r=(d&&d.rune)||d||{},name=String(r.spacedName||r.name||l.assetId);
   title.textContent=name+" · rune "+l.assetId
    +(l.runeAmount?" · amount "+l.runeAmount+" (raw units)":"");
   var ln=window.__katPreview?window.__katPreview.logoNode(r,name,true):null;
   art.textContent="";
   if(ln)art.appendChild(ln);
   else{var coin=document.createElement("div");
    coin.textContent=String(r.symbol||"K");
    coin.style.cssText="display:grid;place-items:center;width:96px;height:96px;border-radius:50%;font:900 40px system-ui,sans-serif;color:#fff;background:radial-gradient(circle at 32% 28%,#f59e0b,#92400e 70%)";
    var wrap=document.createElement("div");wrap.style.cssText="display:grid;place-items:center;gap:8px";
    wrap.appendChild(coin);
    var nl=document.createElement("div");nl.textContent="no logo etched";wrap.appendChild(nl);
    art.appendChild(wrap);}
  }).catch(fail);return;}
 art.textContent="Preview UNKNOWN — asset type/id not recognized. Nothing invented.";}
function card(l){var g=gateway();
 var c=document.createElement("div");c.className="kmkt-card";
 var art=document.createElement("div");art.className="kmkt-art";
 art.textContent="Loading asset preview…";c.appendChild(art);
 var t=document.createElement("b");
 var shortId=String(l.assetId||"UNKNOWN asset");
 t.textContent=(l.assetType==="rune"?"KatRune ":"Inscription ")
  +(shortId.length>18?shortId.slice(0,10)+"…"+shortId.slice(-4):shortId)
  +(l.assetType==="rune"&&l.runeAmount?" · amount "+l.runeAmount+" (raw units)":"");
 t.title=shortId;
 c.appendChild(t);
 var ksub=document.createElement("div");ksub.className="kmkt-meta";
 c.appendChild(ksub);
 var lines=document.createElement("div");lines.className="kmkt-lines";
 if(!Number.isSafeInteger(l.priceSat)){lines.textContent="Price: UNKNOWN — gateway listing carried no priceSat.";}
 else{var b=breakdown(l.priceSat);
  var big=document.createElement("div");big.className="kmkt-price-big";
  big.textContent=kat(b.priceSat);lines.appendChild(big);
  [["Marketplace fee (1.5% buyer side): ",kat(Number.isSafeInteger(l.feeSat)?l.feeSat:b.feeSat)],
   ["Total before network fee: ",kat(b.totalSat)]].forEach(function(pair){
   var d=document.createElement("div");var s=document.createElement("span");
   s.textContent=pair[0];d.appendChild(s);d.appendChild(document.createTextNode(pair[1]));
   lines.appendChild(d);});
  var meta=document.createElement("div");meta.className="kmkt-meta";
  meta.textContent="Seller: "+shortAddr(l.sellerAddress)
   +" · Status: "+String(l.status||"UNKNOWN")
   +(l.expiresAt?" · Expires: "+new Date(l.expiresAt*1000).toISOString():"")
   +" · KAT testnet — coins have no value.";
  lines.appendChild(meta);
  lines.title="Seller "+String(l.sellerAddress||"UNKNOWN")
   +" · Seller signature: "+(l.sellerSigPresent?"held by gateway, revealed to buyer at buy time only":"MISSING (buy refused)");}
 c.appendChild(lines);
 var row=document.createElement("div");row.className="kmkt-row";
 if(g&&l.assetType==="inscription"&&/^[0-9a-f]{64}i\d{1,6}$/.test(l.assetId||"")){
  row.appendChild(linkBtn("Preview",g+"/preview/"+l.assetId));
  row.appendChild(linkBtn("Content / Raw",g+"/content/"+l.assetId));}
 var cout=document.createElement("p");cout.className="kmkt-card-out";
 cout.setAttribute("aria-live","polite");
 if(mkSay[l.id])cout.textContent=mkSay[l.id];
 var say=cardSay(l.id,cout);
 var buy=document.createElement("button");buy.type="button";buy.className="btn hot";buy.textContent="Buy (testnet)";
 buy.addEventListener("click",function(){buyListing(l,say,buy);});row.appendChild(buy);
 var cancel=document.createElement("button");cancel.type="button";cancel.className="btn";
 cancel.textContent="Delist offer";cancel.title=EXPLAIN;
 cancel.addEventListener("click",function(){cancelListing(l,say,cancel);});row.appendChild(cancel);
 /* Storefront detail hook (2026-12-27, NFT Market page): the
  * standalone storefront defines window.__katMarketDetail to
  * open a full listing view; the portal does not define it, so
  * portal cards are byte-for-byte the old behaviour apart from
  * the data attribute. */
 c.setAttribute("data-listing-id",String(l.id||""));
 if(typeof window.__katMarketDetail==="function"){
  var det=document.createElement("button");det.type="button";det.className="btn";
  det.textContent="Details";
  det.addEventListener("click",function(){window.__katMarketDetail(l);});
  row.appendChild(det);}
 c.appendChild(row);
 c.appendChild(cout);
 /* EXPLAIN lives on the Delist button title — repeating it on
  * every card was doomscroll clutter (Ivan 2026-12-30). */
 fillArt(art,t,l,ksub);
 /* KatRune logo Preview/Content buttons appear once logo known. */
 if(g&&l.assetType==="rune"&&/^\d{1,10}:\d{1,6}$/.test(l.assetId||"")){
  getJson("/rune/"+encodeURIComponent(l.assetId)).then(function(d){
   var r=(d&&d.rune)||d||{},lid=r.logoInscriptionId||(r.logo&&r.logo.inscriptionId);
   if(lid&&/^[0-9a-f]{64}i\d{1,6}$/.test(lid)){
    row.insertBefore(linkBtn("Content / Raw",g+"/content/"+lid),buy);
    row.insertBefore(linkBtn("Preview",g+"/preview/"+lid),row.children[row.children.length-3]||buy);}
  }).catch(function(){});}
 return c;}
function render(listings){var box=el("kmkt-list");if(!box)return;
 if(listings!==mkListings)mkShown=PAGE_SIZE; /* fresh load = first page */
 mkListings=Array.isArray(listings)?listings:[];
 while(box.firstChild)box.removeChild(box.firstChild);
 if(!mkListings.length){var e=document.createElement("p");e.className="kmkt-empty";
  e.textContent="No active listings on KAT testnet right now. Empty means empty — no placeholder listings, floors, or volumes are invented.";
  box.appendChild(e);return;}
 var counts=marketCounts(mkListings,mkKinds);
 var chips=document.createElement("div");chips.className="kmkt-chips";
 chips.setAttribute("role","tablist");chips.setAttribute("aria-label","Marketplace filters");
 [["all","All"],["inscription","Inscriptions"],["plot","Plots"],["citizen","Citizens"],["rune","KATRUNES"]].forEach(function(pair){
  var b=document.createElement("button");b.type="button";b.className="btn kmkt-tab";
  b.textContent=pair[1]+" ("+counts[pair[0]]+")";
  b.setAttribute("role","tab");
  b.setAttribute("aria-selected",mkFilter===pair[0]?"true":"false");
  b.setAttribute("aria-pressed",mkFilter===pair[0]?"true":"false");
  b.addEventListener("click",function(){mkFilter=pair[0];mkRuneId=null;mkShown=PAGE_SIZE;render(mkListings);});
  chips.appendChild(b);});
 if(mkRuneId){
  var cb=document.createElement("button");cb.type="button";cb.className="btn kmkt-tab";
  cb.textContent="KatRune "+mkRuneId+" ✕ show all";
  cb.setAttribute("aria-label","Clear the single-KatRune filter and show all listings");
  cb.addEventListener("click",function(){mkRuneId=null;mkShown=PAGE_SIZE;render(mkListings);});
  chips.appendChild(cb);}
 box.appendChild(chips);
 /* Plots-tab ranking bar (2026-12-26): one market, two lanes.
  * Class chips filter by number class (arithmetic on the plot
  * number) or by built/bare (gateway build facts); the sort
  * select orders by price, by lowest number, or by most built.
  * Shown only in the Plots view; facts fetches kick off here so
  * the built lane settles, then the completion re-render lands
  * it. */
 if(mkFilter==="plot"){
  mkListings.forEach(function(l){var n=listingPlotNumber(l);
   if(n!==null)plotFacts(n);});
  var pbar=document.createElement("div");pbar.className="kmkt-plotbar";
  var pchips=document.createElement("div");pchips.className="kmkt-pchips";
  pchips.setAttribute("role","group");
  pchips.setAttribute("aria-label","Plot class filters");
  PLOT_CLASS_CHIPS.forEach(function(pair){
   var pb=document.createElement("button");pb.type="button";
   pb.className="btn kmkt-pchip";pb.textContent=pair[1];
   pb.setAttribute("aria-pressed",mkPlotClass===pair[0]?"true":"false");
   pb.addEventListener("click",function(){mkPlotClass=pair[0];
    mkShown=PAGE_SIZE;render(mkListings);});
   pchips.appendChild(pb);});
  pbar.appendChild(pchips);
  var swrap=document.createElement("label");swrap.className="kmkt-sortwrap";
  swrap.textContent="Sort: ";
  var sel=document.createElement("select");sel.className="kmkt-sort";
  sel.setAttribute("aria-label","Sort plot listings");
  PLOT_SORTS.forEach(function(pair){
   var op=document.createElement("option");op.value=pair[0];
   op.textContent=pair[1];sel.appendChild(op);});
  sel.value=mkPlotSort;
  sel.addEventListener("change",function(){mkPlotSort=sel.value;
   mkShown=PAGE_SIZE;render(mkListings);});
  swrap.appendChild(sel);pbar.appendChild(swrap);
  box.appendChild(pbar);}
 var filtered=applyMarketFilter(mkListings,mkFilter,mkRuneId,mkKinds);
 if(mkFilter==="plot")filtered=applyPlotView(filtered);
 if(!filtered.length){var e2=document.createElement("p");e2.className="kmkt-empty";
  var FILTER_NOUN={inscription:"inscription",plot:"KATLAS plot",citizen:"KATLAS citizen",rune:"rune"};
  var factsLoading=mkFilter==="plot"
   &&(mkPlotClass==="bare"||mkPlotClass==="built")
   &&mkListings.some(function(l){var n=listingPlotNumber(l);
    return n!==null&&(!mkPlotFacts[n]||mkPlotFacts[n].state!=="done");});
  e2.textContent=factsLoading?
   "Loading plot build facts from the gateway — the built / bare split settles when the plot views answer. Nothing invented.":
   mkRuneId?
   "No active listings for rune "+mkRuneId+" right now. Clear the KatRune filter above to see every listing — nothing invented.":
   "No active "+(FILTER_NOUN[mkFilter]||"inscription")+" listings right now. Switch filter or refresh — nothing invented.";
  box.appendChild(e2);return;}
 var shown=filtered.slice(0,mkShown);
 var count=document.createElement("p");count.className="kmkt-count";count.setAttribute("aria-live","polite");
 var FILTER_LABEL={inscription:"Inscriptions",plot:"Plots",citizen:"Citizens",rune:"KATRUNES"};
 count.textContent="Showing "+shown.length+" of "+filtered.length+" listing(s)"
  +(mkRuneId?" for rune "+mkRuneId:mkFilter==="all"?"":" in "+(FILTER_LABEL[mkFilter]||"Inscriptions"))+" · page size "+PAGE_SIZE+".";
 box.appendChild(count);
 /* Collection grouping: rune listings grouped by rune (name
    resolved on the card + header once fetched), KATLAS plot
    and citizen listings under their own collection headers,
    other inscriptions under one collection header. */
 var groups=[],byKey={};
 shown.forEach(function(l){var kind=listingKind(l,mkKinds);
  var key=kind==="rune"?"rune:"+l.assetId:kind==="plot"?"plots"
   :kind==="citizen"?"citizens":"inscriptions";
  if(!byKey[key]){byKey[key]={key:key,type:l.assetType,kind:kind,id:l.assetId,items:[]};groups.push(byKey[key]);}
  byKey[key].items.push(l);});
 groups.forEach(function(gr){
  var h=document.createElement("h4");h.className="kmkt-group";
  var floor=Math.min.apply(null,gr.items.map(function(l){
   return Number.isSafeInteger(l.priceSat)?l.priceSat:Infinity;}));
  h.textContent=(gr.kind==="rune"?"KatRune collection · "+gr.id
   :gr.kind==="plot"?"KATLAS Plots collection"
   :gr.kind==="citizen"?"KATLAS Citizens collection"
   :"Inscriptions collection")
   +" · "+gr.items.length+" listing(s)"
   +(isFinite(floor)?" · floor "+kat(floor):" · floor UNKNOWN");
  box.appendChild(h);
  if(gr.type==="rune"&&gateway()){
   getJson("/rune/"+encodeURIComponent(gr.id)).then(function(d){
    var r=(d&&d.rune)||d||{};
    if(r.spacedName||r.name)h.textContent="KatRune collection · "+String(r.spacedName||r.name)
     +" ("+gr.id+") · "+gr.items.length+" listing(s)"
     +(isFinite(floor)?" · floor "+kat(floor):" · floor UNKNOWN")
     +((r.logoInscriptionId||(r.logo&&r.logo.inscriptionId))?" · logo etched":" · no logo etched");
   }).catch(function(){});}
  var grid=document.createElement("div");grid.className="kmkt-cards";
  gr.items.forEach(function(l){grid.appendChild(card(l));});
  box.appendChild(grid);});
 if(filtered.length>shown.length){
  var more=document.createElement("button");more.type="button";
  more.className="btn kmkt-more";more.id="kmkt-more";
  more.textContent="Show more listings ("+shown.length+" of "+filtered.length+" shown)";
  more.addEventListener("click",function(){mkShown+=PAGE_SIZE;render(mkListings);});
  box.appendChild(more);}}
function load(){status("Loading live listings from gateway /markets/listings …");
return req("GET","/markets/listings?status=active").then(function(r){
if(r.status===404){status("UNKNOWN — gateway /markets/listings answered 404. Listings UNKNOWN, nothing invented.");render([]);return;}
if(r.status!==200||!r.data||r.data.ok===false){status("UNKNOWN — gateway /markets/listings answered HTTP "+r.status+
(r.data&&r.data.error?" ("+r.data.error+")":"")+". Listings UNKNOWN, nothing invented.");render([]);return;}
var listings=Array.isArray(r.data)?r.data:(r.data.listings||[]);
status("Live from gateway /markets/listings — "+listings.length+" active listing(s). KAT testnet only; testnet coins have no value.");
render(listings);classifyAll(listings);}).catch(function(e){status("UNKNOWN — could not reach gateway /markets/listings ("+(e.message||e)+"). Listings UNKNOWN, nothing invented.");render([]);});}
/* Per-listing card feedback (2026-12-27, DeWayn's silent-Buy
 * report): every buy/delist step used to write ONLY to the
 * panel-level #kmkt-out, which sits below the List form —
 * ~11,000+ px under the card on a phone — so a tap looked dead
 * even when the flow worked, and its one explanation (e.g.
 * WALLET_UNAVAILABLE) was invisible. Feedback now lands IN the
 * card that was tapped (and still in #kmkt-out as the panel
 * log), the tapped button shows a working state, and the last
 * message per listing survives the classification re-renders
 * via mkSay, restored by card(). */
var mkSay={};
function cardSay(id,node){return function(m){mkSay[id]=m;
if(node)node.textContent=m;out(m);};}
function buyListing(l,say,btn){
say=say||out;
try{if(!window.KatGatewayFailover)throw new Error("Buy/broadcast blocked: gateway cross-check layer not loaded.");KatGatewayFailover.assertCanBuyBroadcast(window.__katGatewayFailover);}catch(e){say(e.message+" Nothing signed.");return;}
var p=marketSigner();if(!p){say(NO_WALLET);return;}
if(!Number.isSafeInteger(l.priceSat)){say("Buy refused: listing price UNKNOWN. Nothing signed.");return;}
var b=breakdown(l.priceSat);
if(btn){btn.disabled=true;btn.textContent="Working…";}
say("Buy breakdown — price "+kat(b.priceSat)+" + 1.5% marketplace fee "+kat(b.feeSat)+" = "+kat(b.totalSat)+
" + network fee. Building the completed sale (your dummy + payment inputs, seller asset input 1), wallet verifies the seller signature and asks your approval, then broadcast via gateway /api/tx/broadcast.");
return account().then(function(addr){
say("Contacting the gateway — revealing the seller signature for this listing and reading your spendable UTXOs…");
return revealListing(l,addr).then(function(revealed){
return Promise.all([addressView(addr),getJson("/status")]).then(function(rs){
var st=rs[1]||{};
var rate=(typeof st.feeRateSatPerVb==="number"&&st.feeRateSatPerVb>0)?st.feeRateSatPerVb:1;
var params=buildBuyParams(revealed,addr,rs[0].utxos,rate);
say("Approve in your wallet: price "+kat(b.priceSat)+" + fee "+kat(b.feeSat)
+" + network fee "+params.psbt.feeSat+" Katoshi at "+rate+" Katoshi/vB. Nothing broadcast until you approve.");
return p.signMarketPsbt(params);});});})
.then(function(signed){if(!signed||!signed.txHex)throw new Error("Wallet returned no signed txHex; nothing broadcast.");
say("Wallet approved — broadcasting the sale on KAT testnet…");
return req("POST","/api/tx/broadcast",{txHex:signed.txHex});})
.then(function(r){if(r.status!==200||!r.data||r.data.ok===false)
throw new Error("Broadcast refused: HTTP "+r.status+" "+((r.data&&r.data.error)||"UNKNOWN")+" — sale NOT broadcast; listing unchanged.");
say("Broadcast on KAT testnet. Txid: "+String(r.data.txid||"UNKNOWN")+" — sale/fee verified only when the indexer reads it back.");load();})
.catch(function(e){say(String(e.message||e));})
.then(function(){if(btn){btn.disabled=false;btn.textContent="Buy (testnet)";}});}
var BEARER_WARNING="Listing = signed offer in orderbook (off-chain). Sale settles on-chain in one tx. Delist removes offer; to fully revoke signed offer move the UTXO. The seller signature is a bearer instrument: anyone holding it can fill at the listed price while the asset UTXO is unspent, even after delisting or expiry — move the asset UTXO (send it to yourself) and wait for confirmation to truly revoke.";
function revealListing(l,buyer){
return req("POST","/markets/reveal",{listingId:l.id,buyerAddress:buyer})
.then(function(r){
if(r.status!==200||!r.data||r.data.ok===false||!/^[0-9a-f]{128}$/.test(r.data.sellerSigHex||""))
throw new Error("Gateway did not reveal the seller signature (HTTP "+r.status+" "+((r.data&&r.data.error)||"UNKNOWN")+"). The listing may be delisted, expired, sold, or its UTXO spent — buy refused, nothing signed.");
var copy={};Object.keys(l).forEach(function(k){copy[k]=l[k];});
copy.sellerSigHex=r.data.sellerSigHex;return copy;});}
function cancelListing(l,say,btn){
say=say||out;
var p=marketSigner();if(!p){say(NO_WALLET);return;}
if(btn){btn.disabled=true;btn.textContent="Working…";}
say("Delist offer for listing "+String(l.id)+" (removes the orderbook offer) — wallet asks your approval to sign the canonical cancel proof; gateway verifies it, removes the listing and purges its stored signature. No tx, no fee. "+BEARER_WARNING);
var n=nonce(),expiresAt=Date.now()+300000;
return account().then(function(addr){
if(addr!==l.sellerAddress)throw new Error("Connected wallet "+addr+" is not the listing seller "+l.sellerAddress+" — cancel refused, nothing signed.");
return p.signMarketPsbt(buildCancelParams(l,addr,n,expiresAt))
.then(function(s){if(!s||!s.signatureHex||!s.message)
throw new Error("Wallet returned no cancel proof; listing unchanged.");
return req("POST","/markets/cancel",{listingId:l.id,sellerAddress:addr,
message:s.message,nonce:n,expiresAt:expiresAt,signatureHex:s.signatureHex});});})
.then(function(r){if(r.status!==200||!r.data||r.data.ok===false)
throw new Error("Cancel refused by gateway: HTTP "+r.status+" "+((r.data&&r.data.error)||"UNKNOWN")+". Listing unchanged.");
say("Gateway confirmed delist for listing "+String(l.id)+" and purged its stored signature. Offer removed, NOT revocation: "+BEARER_WARNING);load();})
.catch(function(e){say(String(e.message||e));})
.then(function(){if(btn){btn.disabled=false;btn.textContent="Delist offer";}});}
function listAsset(){var id=(el("kmkt-asset").value||"").trim();
var type=el("kmkt-type").value;var katVal=parseFloat(el("kmkt-price").value);
var days=parseFloat(el("kmkt-days").value);
if(!id){out("Enter your inscription id (or rune id) first.");return;}
if(!isFinite(katVal)||katVal<=0){out("Enter a price in KAT greater than 0.");return;}
var priceSat=Math.round(katVal*1e8);
if(priceSat<MIN_PRICE_SAT){out("Price below gateway minimum "+kat(MIN_PRICE_SAT)+" (fee output must clear dust). Nothing listed.");return;}
if(!isFinite(days)||days<1||days>30){out("Expiry must be 1–30 days.");return;}
var p=marketSigner();if(!p){out(NO_WALLET);return;}
var b=breakdown(priceSat);
out("List breakdown — "+type+" "+id+" at "+kat(b.priceSat)+"; buyer pays +1.5% fee "+kat(b.feeSat)+" = "+kat(b.totalSat)+
" before network fee; listing/delisting free; expires in "+days+" day(s). "+BEARER_WARNING+" Only list at a price you would still accept if filled later. Checking ownership on the gateway indexer, then wallet approval.");
var expiresAtSec=Math.floor(Date.now()/1000)+Math.round(days*86400);
account().then(function(addr){
return addressView(addr).then(function(view){
var asset=resolveAsset(type,id,addr,view);
return classifyAssetId(type,id).then(function(kind){
if(kind==="plot")out("KATLAS PLOT — read before you sign: "+PLOT_SALE_WARNING
+" Listing breakdown — price "+kat(b.priceSat)+"; buyer pays +1.5% fee "+kat(b.feeSat)+". Wallet approval is next; nothing is listed until you approve.");
else if(kind==="citizen")out("KATLAS CITIZEN — read before you sign: "+CITIZEN_SALE_WARNING
+" Listing breakdown — price "+kat(b.priceSat)+"; buyer pays +1.5% fee "+kat(b.feeSat)+". Wallet approval is next; nothing is listed until you approve.");
return p.signMarketPsbt(buildListParams(asset,addr,priceSat,expiresAtSec*1000))
.then(function(s){if(!s||!s.signedPsbtBase64||!s.sellerSigHex)
throw new Error("Wallet returned no signed listing PSBT/sellerSigHex; nothing listed.");
return req("POST","/markets/list",{sellerAddress:addr,assetType:type,assetId:id,
runeAmount:type==="rune"?asset.runeAmount:undefined,
priceSat:priceSat,expiresAt:expiresAtSec,
psbtBase64:s.signedPsbtBase64,sellerSigHex:s.sellerSigHex});});});});})
.then(function(r){if((r.status!==200&&r.status!==201)||!r.data||r.data.ok===false)
throw new Error("Listing refused by gateway: HTTP "+r.status+" "+((r.data&&r.data.error)||"UNKNOWN")+". Nothing listed.");
out("Listed on KAT testnet. Listing id: "+String((r.data.listing&&r.data.listing.id)||"UNKNOWN")
+" — seller signature held by the gateway and revealed to a buyer only at buy time while active. "+BEARER_WARNING);load();})
.catch(function(e){out(String(e.message||e));});}
function preview(){var v=parseFloat(el("kmkt-price").value);var p=el("kmkt-preview");if(!p)return;
if(!isFinite(v)||v<=0){p.textContent="Price + 1.5% buyer fee breakdown appears here.";return;}
var b=breakdown(Math.round(v*1e8));
p.textContent="Buyer pays: price "+kat(b.priceSat)+" + 1.5% marketplace fee "+kat(b.feeSat)+" = "+kat(b.totalSat)+" before network fee. You receive the price if it sells.";}
function init(){var r=el("kmkt-refresh");if(r)r.addEventListener("click",load);
var lb=el("kmkt-list-btn");if(lb)lb.addEventListener("click",listAsset);
var pr=el("kmkt-price");if(pr)pr.addEventListener("input",preview);
var note=el("kmkt-gap");if(note)note.textContent=
"List/buy/delist sign through your KATORDINALS extension, desktop wallet, or built-in web wallet (testnet only) with approval showing asset, seller-set price and 1.5% buyer fee. Listing views never carry the seller signature; the gateway reveals it to the buyer at buy time only while the listing is active. "+BEARER_WARNING+" Listing expiry is gateway policy, not consensus.";
load();}
/* Runes-table Trade action: land on Marketplace with the Runes
   sub-tab filtered to exactly this rune id. State persists across
   load(), so a late listings fetch still renders the filtered
   view; the chip rendered by render() clears it. */
function showRune(id){mkFilter="rune";mkRuneId=String(id||"");
mkShown=PAGE_SIZE;
if(mkListings.length)render(mkListings);else load();}
window.__katMarkets={feeSat:feeSat,breakdown:breakdown,load:load,render:render,showRune:showRune,PAGE_SIZE:PAGE_SIZE,
buyListing:buyListing,cancelListing:cancelListing,listings:function(){return mkListings;},
spendable:spendable,utxoDepth:utxoDepth,
marketSigner:marketSigner,account:account,buildListParams:buildListParams,
buildBuyParams:buildBuyParams,buildCancelParams:buildCancelParams,
revealListing:revealListing,BEARER_WARNING:BEARER_WARNING,
resolveAsset:resolveAsset,runestoneHex:runestoneHex,marketVsize:marketVsize,
FEE_RECIPIENT:FEE_RECIPIENT,
classifyKatlasContent:classifyKatlasContent,classifyListing:classifyListing,
classifyAssetId:classifyAssetId,listingKind:listingKind,
marketCounts:marketCounts,applyMarketFilter:applyMarketFilter,
katlasCoords:katlasCoords,katlasDistrictName:katlasDistrictName,
katlasNumberFacts:katlasNumberFacts,katlasNumberLabels:katlasNumberLabels,
plotFacts:plotFacts,plotFactsCache:function(){return mkPlotFacts;},
applyPlotView:applyPlotView,setPlotView:setPlotView,
plotViewState:function(){return{sort:mkPlotSort,class:mkPlotClass};},
PLOT_CLASS_CHIPS:PLOT_CLASS_CHIPS,PLOT_SORTS:PLOT_SORTS,
TRAIT_OPTIONS:KMKT_TRAIT_OPTIONS,kinds:function(){return mkKinds;},
PLOT_SALE_WARNING:PLOT_SALE_WARNING,CITIZEN_SALE_WARNING:CITIZEN_SALE_WARNING};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
