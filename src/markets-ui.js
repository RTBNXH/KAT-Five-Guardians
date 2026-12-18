(function(){"use strict";
var FEE_BPS=150,MIN_PRICE_SAT=22000;
function feeSat(p){return Math.ceil(p*FEE_BPS/10000);}
function breakdown(p){var f=feeSat(p);return{priceSat:p,feeSat:f,totalSat:p+f};}
function kat(sat){return (sat/1e8).toFixed(8).replace(/0+$/,"").replace(/\.$/,".0")+" KAT";}
function el(id){return document.getElementById(id);}
function gateway(){try{if(typeof KAT_GATEWAY==="undefined"||!KAT_GATEWAY)return null;
var u=new URL(KAT_GATEWAY);if(u.protocol!=="https:")return null;
return KAT_GATEWAY.replace(/\/$/,"");}catch(e){return null;}}
function provider(){var p=window.cat||window.katordinals;
return p&&p.isKatordinalsWallet===true&&typeof p.request==="function"?p:null;}
function out(m){var o=el("kmkt-out");if(o)o.textContent=m;}
function status(m){var o=el("kmkt-status");if(o)o.textContent=m;}
var GAP="NOT_AVAILABLE — exact wallet gap: window.cat signPsbt exists, but its packet barrier accepts only FORGE v2 (etch/mint/inscribe, sighash DEFAULT/ALL), plain-transfer v3 (protected inputs refused), and legacy v1 (simulated signatures). Markets need the seller asset input signed SIGHASH_SINGLE|ANYONECANPAY (0x83) for POST /markets/list, buyer inputs signed over the completed sale tx, and a BIP340 message signature for POST /markets/cancel — 0x83 is rejected (PSBT_SIGHASH_NOT_ALLOWED) and signMessage is locked (KAT_SIGN_MESSAGE_LOCKED). Nothing was signed, listed, bought, cancelled, or broadcast. Unblocks when the wallet ships a market packet (0x83 listing + buy completion + cancel proof) with popup approval showing price/fee/asset.";
function req(method,path,body){var g=gateway();if(!g)return Promise.reject(new Error("GATEWAY_UNAVAILABLE"));
return fetch(g+path,{method:method,headers:body?{"Content-Type":"application/json"}:{},
body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000),
credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"})
.then(function(r){return r.json().catch(function(){return null;})
.then(function(d){return{status:r.status,data:d};});});}
function account(){var p=provider();if(!p)return Promise.reject(new Error("WALLET_UNAVAILABLE — connect the KATORDINALS extension (window.cat) first. "+GAP));
return p.getAccounts().then(function(a){if(a&&a[0])return a[0];
return p.requestAccounts(["kat:testnet"]).then(function(b){
if(b&&b[0])return b[0];throw new Error("WALLET_UNAVAILABLE — no tkat1 account returned.");});});}
function marketSigner(){var p=provider();
return p&&typeof p.signMarketPsbt==="function"?p:null;}
function render(listings){var box=el("kmkt-list");if(!box)return;
while(box.firstChild)box.removeChild(box.firstChild);
if(!listings.length){var e=document.createElement("p");e.className="kmkt-empty";
e.textContent="No active listings on KAT testnet right now. Empty means empty — no placeholder listings, floors, or volumes are invented.";
box.appendChild(e);return;}
listings.forEach(function(l){var card=document.createElement("div");card.className="kmkt-card";
var t=document.createElement("b");
t.textContent=String(l.assetType||"asset")+" · "+String(l.assetId||l.inscriptionId||l.id||l.listingId||"UNKNOWN asset");
card.appendChild(t);var lines=document.createElement("div");lines.className="kmkt-lines";
if(!Number.isSafeInteger(l.priceSat)){lines.textContent="Price: UNKNOWN — gateway listing carried no priceSat.";}
else{var b=breakdown(l.priceSat);
lines.textContent="Price: "+kat(b.priceSat)+" · Marketplace fee (1.5% buyer side): "+kat(Number.isSafeInteger(l.feeSat)?l.feeSat:b.feeSat)+
" · Total before network fee: "+kat(b.totalSat)+" · Seller: "+String(l.sellerAddress||"UNKNOWN")+
" · Status: "+String(l.status||"UNKNOWN")+(l.expiresAt?" · Expires: "+new Date(l.expiresAt*1000).toISOString():"")+
" · Seller PSBT: "+(l.psbtBase64?"present":"MISSING")+" · KAT testnet — coins have no value.";}
card.appendChild(lines);var row=document.createElement("div");row.className="kmkt-row";
var buy=document.createElement("button");buy.type="button";buy.className="btn hot";buy.textContent="Buy (testnet)";
buy.addEventListener("click",function(){buyListing(l);});row.appendChild(buy);
var cancel=document.createElement("button");cancel.type="button";cancel.className="btn";cancel.textContent="Cancel listing";
cancel.addEventListener("click",function(){cancelListing(l);});row.appendChild(cancel);
card.appendChild(row);box.appendChild(card);});}
function load(){status("Loading live listings from gateway /markets/listings …");
return req("GET","/markets/listings?status=active").then(function(r){
if(r.status===404){status("NOT_AVAILABLE — gateway /markets/listings returned 404: the markets API is not deployed on the KAT testnet gateway yet. No listings are invented.");render([]);return;}
if(r.status!==200||!r.data||r.data.ok===false){status("UNKNOWN — gateway /markets/listings answered HTTP "+r.status+
(r.data&&r.data.error?" ("+r.data.error+")":"")+". Listings UNKNOWN, nothing invented.");render([]);return;}
var listings=Array.isArray(r.data)?r.data:(r.data.listings||[]);
status("Live from gateway /markets/listings — "+listings.length+" active listing(s). KAT testnet only; testnet coins have no value.");
render(listings);}).catch(function(e){status("UNKNOWN — could not reach gateway /markets/listings ("+(e.message||e)+"). Listings UNKNOWN, nothing invented.");render([]);});}
function buyListing(l){if(!Number.isSafeInteger(l.priceSat)){out("Buy refused: listing price UNKNOWN.");return;}
var b=breakdown(l.priceSat);
out("Buy breakdown — price "+kat(b.priceSat)+" + 1.5% marketplace fee "+kat(b.feeSat)+" = "+kat(b.totalSat)+
" before network fee. Completing the sale PSBT (dummy pair prepended so the seller asset input/output pair lands at index 1, fee + change appended), wallet signs buyer inputs, broadcast via gateway /api/tx/broadcast.");
var p=marketSigner();if(!p){out(outText()+GAP);return;}
account().then(function(addr){return p.signMarketPsbt({action:"buy",listingId:l.listingId||l.id,
psbtBase64:l.psbtBase64,priceSat:b.priceSat,feeSat:b.feeSat,buyerAddress:addr});})
.then(function(signed){if(!signed||!signed.txHex)throw new Error("Wallet returned no signed txHex; nothing broadcast.");
return req("POST","/api/tx/broadcast",{txHex:signed.txHex});})
.then(function(r){if(r.status!==200||!r.data||r.data.ok===false)throw new Error("Broadcast refused: HTTP "+r.status+" "+((r.data&&r.data.error)||"UNKNOWN"));
out("Broadcast on KAT testnet. Txid: "+String(r.data.txid||"UNKNOWN")+" — sale/fee verified only when the indexer reads it back.");load();})
.catch(function(e){out(String(e.message||e));});}
function outText(){var o=el("kmkt-out");return o?o.textContent+" ":"";}
function cancelListing(l){var id=l.listingId||l.id;
out("Cancel listing "+String(id)+" needs a seller BIP340 signature over the gateway cancel message via POST /markets/cancel.");
var p=marketSigner();if(!p){out(outText()+GAP);return;}
var issuedAt=Math.floor(Date.now()/1000);
account().then(function(addr){return p.signMarketPsbt({action:"cancel",listingId:id,sellerAddress:addr,issuedAt:issuedAt})
.then(function(s){return req("POST","/markets/cancel",{listingId:id,sellerAddress:addr,issuedAt:issuedAt,signatureHex:s.signatureHex});});})
.then(function(r){if(r.status!==200||!r.data||r.data.ok===false)throw new Error("Cancel refused by gateway: HTTP "+r.status+" "+((r.data&&r.data.error)||"UNKNOWN")+". Listing unchanged.");
out("Gateway confirmed cancel for listing "+String(id)+".");load();})
.catch(function(e){out(String(e.message||e));});}
function listAsset(){var id=(el("kmkt-asset").value||"").trim();
var type=el("kmkt-type").value;var katVal=parseFloat(el("kmkt-price").value);
var days=parseFloat(el("kmkt-days").value);
if(!id){out("Enter your inscription id (or rune id) first.");return;}
if(!isFinite(katVal)||katVal<=0){out("Enter a price in KAT greater than 0.");return;}
var priceSat=Math.round(katVal*1e8);
if(priceSat<MIN_PRICE_SAT){out("Price below gateway minimum "+kat(MIN_PRICE_SAT)+" (fee output must clear dust). Nothing listed.");return;}
if(!isFinite(days)||days<1||days>30){out("Expiry must be 1–30 days.");return;}
var b=breakdown(priceSat);
out("List breakdown — "+type+" "+id+" at "+kat(b.priceSat)+"; buyer pays +1.5% fee "+kat(b.feeSat)+" = "+kat(b.totalSat)+
" before network fee; listing/delisting free; expires in "+days+" day(s). POST /markets/list needs your seller-signed 0x83 PSBT.");
var p=marketSigner();if(!p){out(outText()+GAP);return;}
var expiresAt=Math.floor(Date.now()/1000)+Math.round(days*86400);
account().then(function(addr){return p.signMarketPsbt({action:"list",assetType:type,assetId:id,
priceSat:priceSat,feeSat:b.feeSat,sellerAddress:addr,expiresAt:expiresAt})
.then(function(s){if(!s||!s.psbtBase64)throw new Error("Wallet returned no signed listing PSBT; nothing listed.");
return req("POST","/markets/list",{sellerAddress:addr,assetType:type,assetId:id,priceSat:priceSat,expiresAt:expiresAt,psbtBase64:s.psbtBase64});});})
.then(function(r){if((r.status!==200&&r.status!==201)||!r.data||r.data.ok===false)
throw new Error("Listing refused by gateway: HTTP "+r.status+" "+((r.data&&r.data.error)||"UNKNOWN"));
out("Listed on KAT testnet. Listing id: "+String((r.data.listing&&(r.data.listing.listingId||r.data.listing.id))||r.data.listingId||"UNKNOWN"));load();})
.catch(function(e){out(String(e.message||e));});}
function preview(){var v=parseFloat(el("kmkt-price").value);var p=el("kmkt-preview");if(!p)return;
if(!isFinite(v)||v<=0){p.textContent="Price + 1.5% buyer fee breakdown appears here.";return;}
var b=breakdown(Math.round(v*1e8));
p.textContent="Buyer pays: price "+kat(b.priceSat)+" + 1.5% marketplace fee "+kat(b.feeSat)+" = "+kat(b.totalSat)+" before network fee. You receive the price if it sells.";}
function init(){var r=el("kmkt-refresh");if(r)r.addEventListener("click",load);
var lb=el("kmkt-list-btn");if(lb)lb.addEventListener("click",listAsset);
var pr=el("kmkt-price");if(pr)pr.addEventListener("input",preview);
var note=el("kmkt-gap");if(note)note.textContent=GAP;
load();}
window.__katMarkets={feeSat:feeSat,breakdown:breakdown,load:load,gap:GAP,marketSigner:marketSigner,account:account};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
