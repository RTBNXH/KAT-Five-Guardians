/* RTBNXH Gallery (2026-12-17, DeWayn): six-chain project gallery on
 * the live portal — neat, no clutter, not a marketplace. Data is the
 * 32 on-chain links on file (LINKS.md, supplied by DeWayn 2026-11-05:
 * 17 Fractal, 3 Bitcoin, 7 Litecoin, 5 Tezos OBJKT). No Dogecoin or
 * Robinhood links are on file, so those chains show an honest
 * links-pending card; Robinhood stays exploration-only, never
 * presented as deployed. NAT's Ethereum/EVM start is a note card.
 * Preview tiles are generated artwork (chain gradient + monogram +
 * waveform bars): the single-file portal CSP (img-src 'self' data:,
 * frame-src 'none') cannot embed live inscription screenshots, so
 * tapping a card opens its description and the real on-chain page
 * externally, where access/purchase happens if listed. Listing and
 * price are UNKNOWN here — nothing is sold inside the portal and no
 * price, listing, or return is claimed. */

const CHAIN = {
  B: ['Bitcoin', 'Ordinals · Runes', 'https://static.unisat.space/preview/', '#f7931a'],
  F: ['Fractal Bitcoin', 'Ordinals', 'https://fractal-static.unisat.space/preview/', '#e10618'],
  L: ['Litecoin', 'LiteScribe', 'https://ord.chikun.market/content/', '#7fb2e5'],
  Z: ['Tezos', 'Objkt NFTs', 'https://objkt.com/', '#2c7df7'],
};
const CAT = {
  V: 'Browser-native vocal tool, inscribed on-chain — opens live in your browser, no install.',
  K: 'Browser-native keys/synth tool, inscribed on-chain — opens live in your browser, no install.',
  B: 'Browser-native beats/drums tool, inscribed on-chain — opens live in your browser, no install.',
  S: 'Browser-native sampler/slicer tool, inscribed on-chain — opens live in your browser, no install.',
  W: 'Browser-native audio workstation, inscribed on-chain — opens live in your browser, no install.',
  C: 'On-chain portal/OS piece — opens live in your browser, no install.',
  I: 'On-chain image piece by DeWayn (DMT — DeWayn Music Tools).',
  T: 'Browser-native music tool, inscribed on-chain — opens live in your browser, no install.',
};
/* [chain, name, inscription-id-64hex | objkt-path, category, extra?] */
const ITEMS = [
  ['B', 'Bitcoin Audio Workstation (BAW)', 'd31ff065d961232392160caa7e4d3094e2c2603471788a3621305adce5884f22', 'W',
    'First multi-track recording studio etched on Bitcoin using Runes (11/9/2024). Rune 869551:3109.',
    'https://uniscan.cc/inscription/d31ff065d961232392160caa7e4d3094e2c2603471788a3621305adce5884f22i0'],
  ['B', 'Rune Audio Workstation (RAW)', 'ee9534fefcded2d0e1b3f24802b9eaa2f3602c86f5f13fc3d30541147df45146', 'W'],
  ['B', 'Bitcoin Got Beats Sampler', '2a7f153936bec65cc764f1c60513ccf4b064cc7e6a3e855b561db29cc30bc96c', 'S'],
  ['F', 'DMT', '2b4e12ba8069bcc361d87d80c808acaf0d76428844be4d5f24e05306cdd9ff2d', 'I'],
  ['F', 'rtbnxh•five•band•equalizer', '681bd73306a449c17fe639b0a0297280d01cd3a2e5b9ca2c38e341a1d57d04bf', 'V'],
  ['F', 'rtbnxh Limited Vocal Compressor', 'bded31d613a6a6ade2cb6ad6189968b6e7f441219beb3045de64ca37230955a5', 'V'],
  ['F', 'rtbnxh audio compressor', '53d04ddbd7c3c5968c807c80e200d1dc40c3260ac4c54f36960f3c078291555e', 'V'],
  ['F', 'KAT 1 Live Vocal Processsor', '5030e6e77f4f8bd5321f17194e05f28294fa275b06861d4e0a6510869d10b528', 'V'],
  ['F', 'Sound Tune', 'a569b0d28dd68b076d53ab3f9ca081ff22c4ab94af93c5c2278e652998a5f682', 'V'],
  ['F', 'Killah Vocal Tools (Beta)', 'de7415784519c47aeff27c173520fc6dad075abe8e4e4c88ef9e22ea403055a3', 'V'],
  ['F', 'killah keys 2', 'a19f44a016ab57dea234121285cb4650e18bbd947e68d6e66306492c4ac64d15', 'K'],
  ['F', 'killah sin keys', 'd79aa69cda603614795d1596b562da6bdf92cc6087b4d7d295c4dee3e228f959', 'K'],
  ['F', 'killah keys 3', '7fb26bf7183161df19eeac04261f401e3d260828ec8d0f297193c667df403f01', 'K'],
  ['F', 'killah slice tools', '6ee4879573af73f3d3488fe3a44bf0380b9a406cf33c298d42818dacc74f947e', 'S'],
  ['F', 'killah•beats', '662e18619bd9fb6a3994eac137beb55862e43559b3e9e8f247b72fb939a1ba14', 'B'],
  ['F', 'DeWaynGotBeats', 'a23694c16b43bfc8324c9a5fa1e623588b77459ebcb4ad16e5440d62e9f96e69', 'B'],
  ['F', 'DMT ONE', 'fa44ccfeaf46e8f6d3c7e582c4a697ee18ea29a70bd9fbbbf96c88c9329922d2', 'T'],
  ['F', 'rtbnxh•xae•one', '5c2ab9dfaeec193d7ab054e0f57dfebf151aa711fd2d1b5445f7225802511b1e', 'T'],
  ['F', 'XAEON (XAE) CLOUD', '6c2a8081c804d13b0076ec8577e8831e24f9bd303061e02223575b3ec646f83b', 'C'],
  ['F', 'Rune Audio Workstation Two (RAW)', 'c540de28b4812c4e78a32c8276306405451d328eedf26128dfc7e754c6b9e173', 'W'],
  ['L', 'Litecoin Audio Workstation (LAW)', 'f294a411d218f7f6def96c0f174b5009d21b54c11edc2b0b3a124ca230ac9f70', 'W'],
  ['L', 'Killah Vocal Tools', '4364c47a8323879d680af0f45ee99e9eddb15a3cb1d3266f65ddab13a911cbd1', 'V'],
  ['L', 'The Omega Blaze of Beats', '1cc5119f64c06fd6844d2a6b94c903819c4d5698d5ff2c436d0adce14e143dbd', 'B'],
  ['L', 'iGotBeats 2', '20e9925b4c0cd93e2eb2ae5b865ea6e5a97f9983ef33742c36046a33b9252cc9', 'B'],
  ['L', 'KILLAH•AUDIO•TOOLS•AE•DEMO•TWO', 'ddde1c0f171259e5defba2a701fe6f8f2e8eaaf52f47761a4d62ebbcca35dba5', 'T'],
  ['L', 'THUNDER•KAT•VERSION•TWO•ONE', 'a5ffd877f30c6855bf41e0ddad5e03c51fb46856cb87683b5b6c36fb3393cf97', 'T'],
  ['L', 'LITECOIN•OS', 'a00f219c7d50df59cdeaef28b8e121d2778a324a76e6ebf0dde48d8eeae6993b', 'C'],
  ['Z', 'Command Center — App Grid', 'tokens/open_objkt/38109', 'C',
    'App grid / Command Center: filter by chain and tag, embedded modal launcher for third-party inscriptions, BPM sync, keyboard shortcuts. A portal for experimental on-chain music production and utility tools.'],
  ['Z', 'Killah Audio Tools', 'curations/objkt/killah-audio-tools-466a3d8f', 'T',
    'Killah Audio Tools delivers a suite of pro music-production apps across multiple blockchains — samplers, synths, drum machines, editors, and more real-time tools for desktop, Android and iOS.'],
  ['Z', 'Xaeon Cloud', 'curations/objkt/xaeon-cloud-c8e15e78', 'C',
    'Xaeon Cloud is a futuristic digital ecosystem combining cloud infrastructure, AI, blockchain, immersive technology, and creator tools.'],
  ['Z', 'Clothes By DeWayn', 'curations/objkt/clothes-by-dewayn-83f2ef6a', 'I',
    '3D-born fashion since 2020, blending bold digital designs with wearable style. Built for the real world and the metaverse.'],
  ['Z', 'Tezos Early Learning for Kids', 'curations/objkt/tezos-early-learning-for-kids-18fdd5aa', 'T',
    'Kid-friendly early learning on Tezos — phonics, letters, and literacy through interactive lessons, fun mascots, and gamified activities.'],
];
if (ITEMS.length !== 32) throw new Error('gallery must carry the 32 links on file');
for (const [c, , id] of ITEMS)
  if (c !== 'Z' && !/^[0-9a-f]{64}$/.test(id)) throw new Error('gallery bad inscription id ' + id);

export const galleryCss = `
/* RTBNXH Gallery: neat six-chain grid, generated preview tiles. */
.gal-strip{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0 4px}
.gal-strip button{min-height:56px;border-radius:14px;font:inherit;font-weight:900;cursor:pointer;touch-action:manipulation}
.gal-strip .gal-claim{background:#4a060d;color:#fff;border:1px solid #ffb3b8}
.gal-strip .gal-go{background:#14060a;color:#ffd7da;border:1px solid #6d2a31}
.gal-strip small{display:block;font-weight:600;font-size:12px;opacity:.85}
.gal-chips{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0}
.gal-chips button{min-height:44px;padding:8px 14px;border-radius:999px;border:1px solid #6d2a31;background:#14060a;color:#f3e3e5;font:inherit;font-size:14px;font-weight:700;cursor:pointer;touch-action:manipulation}
.gal-chips button[aria-pressed=true]{background:#4a060d;color:#fff;border-color:#ffb3b8}
.gal-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.gal-card{border:1px solid #5c1119;border-radius:16px;background:rgba(20,4,6,.9);color:#fff5f5;padding:0;overflow:hidden;text-align:left;font:inherit;cursor:pointer;touch-action:manipulation}
.gal-card:focus-visible,.gal-chips button:focus-visible,.gal-strip button:focus-visible{outline:2px solid #25d6e8;outline-offset:2px}
.gal-tile{height:96px;display:grid;place-items:center;position:relative;background:linear-gradient(135deg,#1a0508,var(--gc,#4a060d))}
.gal-tile:before{content:"";position:absolute;inset:auto 0 0;height:34px;background:repeating-linear-gradient(90deg,transparent 0 6px,rgba(255,255,255,.28) 6px 9px,transparent 9px 15px);opacity:.5}
.gal-tile b{font-size:34px;font-weight:900;letter-spacing:.04em;color:#fff;text-shadow:0 2px 14px rgba(0,0,0,.7)}
.gal-tile span{position:absolute;top:8px;left:8px;font-size:11px;font-weight:800;letter-spacing:.08em;background:rgba(0,0,0,.55);padding:3px 8px;border-radius:999px}
.gal-meta{padding:10px 12px 12px}
.gal-meta b{display:block;font-size:15px;line-height:1.3}
.gal-meta small{color:#d8b7bb;font-size:12px}
.gal-empty{border:1px dashed #6d2a31;border-radius:16px;padding:16px;color:#f3e3e5;background:rgba(20,4,6,.6)}
.gal-empty b{display:block;margin-bottom:4px}
.gal-empty p{margin:0;font-size:13px;color:#d8b7bb}
#gallery-detail{position:fixed;left:8px;right:8px;bottom:calc(72px + env(safe-area-inset-bottom));z-index:8650;max-height:min(70vh,600px);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:16px;border:1px solid #5c1119;border-radius:16px;background:rgba(5,2,3,.98);box-shadow:0 18px 50px rgba(0,0,0,.65);color:#fff5f5}
#gallery-detail[hidden]{display:none}
#gallery-detail h3{margin:0 0 4px}
#gallery-detail .gal-id{font-family:monospace;font-size:12px;word-break:break-all;color:#d8b7bb}
#gallery-detail a.btn{display:inline-flex;align-items:center;min-height:48px;margin:8px 8px 0 0}
#gallery-detail button{min-height:44px}
`;

export const homeStripHtml =
  `<div class="gal-strip" role="group" aria-label="Testnet faucet and gallery">` +
  `<button type="button" class="gal-claim" data-open-faucet>Claim 10 KAT testnet<small>Public faucet · tkat1 · 24h cooldown</small></button>` +
  `<button type="button" class="gal-go" data-goto="gallery">RTBNXH Gallery<small>Six chains · 32 on-chain pieces</small></button></div>`;

const FILTERS = [['all', 'All'], ['B', 'Bitcoin'], ['F', 'Fractal'], ['L', 'Litecoin'],
  ['Z', 'Tezos'], ['D', 'Dogecoin'], ['R', 'Robinhood']];

export const galleryHtml =
  `<section class="panel" role="tabpanel" id="panel-gallery" aria-labelledby="tab-gallery" hidden>` +
  `<h2 style="margin:0">RTBNXH Gallery</h2>` +
  `<p style="margin:6px 0 0;color:#d8b7bb">Real tools and pieces by DeWayn across six chains — Bitcoin, Litecoin, Fractal Bitcoin, Dogecoin, Robinhood Chain, Tezos. Tap a piece for its description, then open or buy it on its own chain page. Not a marketplace: nothing is sold here, listing/price UNKNOWN.</p>` +
  `<div class="gal-strip"><button type="button" class="gal-claim" data-open-faucet>Claim 10 KAT testnet<small>Public faucet · tkat1 · 24h cooldown · caps</small></button>` +
  `<button type="button" class="gal-go" data-goto="explorer">KAT testnet explorer<small>Live chain status · mempool</small></button></div>` +
  `<div class="gal-chips" role="group" aria-label="Filter gallery by chain">` +
  FILTERS.map(([id, label], i) =>
    `<button type="button" data-gal-filter="${id}" aria-pressed="${i === 0}">${label}</button>`).join('') +
  `</div><div class="gal-grid" id="gallery-grid"></div>` +
  `<p style="font-size:12px;color:#d8b7bb;margin-top:14px">Preview tiles are generated artwork — tap a piece to open the real inscription/collection. Dogecoin (Doginals) and Robinhood Chain links are not on file yet; Robinhood Chain is exploration only, not deployed. NAT (Next Audio Tools) started on Ethereum/EVM — 3D clothes, jewelry, art — before the six chains; EVM gallery links pending.</p>` +
  `</section>` +
  `<section id="gallery-detail" hidden role="dialog" aria-modal="false" aria-labelledby="gallery-detail-name">` +
  `<div class="gal-tile" id="gallery-detail-tile"><span id="gallery-detail-chain"></span><b id="gallery-detail-mono"></b></div>` +
  `<h3 id="gallery-detail-name"></h3><p id="gallery-detail-desc" style="margin:6px 0"></p>` +
  `<p class="gal-id" id="gallery-detail-id"></p>` +
  `<p style="font-size:13px;color:#d8b7bb;margin:6px 0">Listing/price: UNKNOWN — access or purchase happens on the external chain page, if listed. Verify the inscription ID there before paying anyone.</p>` +
  `<p style="margin:0"><a class="btn hot" id="gallery-detail-open" href="#" target="_blank" rel="noopener noreferrer">Buy / Open on-chain ↗</a>` +
  `<a class="btn" id="gallery-detail-info" href="#" target="_blank" rel="noopener noreferrer" hidden>Info page ↗</a>` +
  `<button type="button" class="btn" id="gallery-detail-close">Close</button></p></section>`;

const DATA = ITEMS.map(([c, name, id, cat, desc, info]) =>
  [c, name, id, cat, ...(desc || info ? [desc || '', ...(info ? [info] : [])] : [])]);
const CHAIN_JS = Object.fromEntries(Object.entries(CHAIN)
  .map(([k, [name, proto, base, color]]) => [k, [name, proto, base, color]]));

export const galleryJs = `(function(){"use strict";
var CH=${JSON.stringify(CHAIN_JS)},CAT=${JSON.stringify(CAT)},RAW=${JSON.stringify(DATA)};
var ITEMS=RAW.map(function(r){var c=r[0],id=r[2];return{c:c,name:r[1],
 mono:(r[1].replace(/[^A-Za-z0-9 ]/g," ").trim().split(" ").filter(Boolean).slice(0,2)
  .map(function(w){return w.charAt(0).toUpperCase();}).join("")||"K"),
 url:CH[c][2]+id+(c==="Z"?"":"i0"),desc:r[4]||CAT[r[3]],
 idLabel:c==="Z"?"objkt.com/"+id:id+"i0",info:r[5]||null};});
var grid=document.getElementById("gallery-grid"),detail=document.getElementById("gallery-detail");
if(!grid||!detail)return;
var EMPTY={D:["Dogecoin · Doginals","Doginals pieces are part of the six chains — gallery links are not on file yet. Nothing invented here."],
R:["Robinhood Chain","Exploration only — not deployed. Gallery links are not on file yet."]};
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;
 if(text!=null)e.textContent=text;return e;}
function card(it){var b=el("button","gal-card");b.type="button";
 b.setAttribute("aria-label",it.name+" — "+CH[it.c][0]+", open description");
 var t=el("div","gal-tile");t.style.setProperty("--gc",CH[it.c][3]);
 t.appendChild(el("span",null,CH[it.c][0].toUpperCase()));
 t.appendChild(el("b",null,it.mono));b.appendChild(t);
 var m=el("div","gal-meta");m.appendChild(el("b",null,it.name));
 m.appendChild(el("small",null,CH[it.c][0]+" · "+CH[it.c][1]));b.appendChild(m);
 b.addEventListener("click",function(){openDetail(it);});return b;}
function emptyCard(code){var d=el("div","gal-empty");
 d.appendChild(el("b",null,EMPTY[code][0]));d.appendChild(el("p",null,EMPTY[code][1]));return d;}
function render(f){while(grid.firstChild)grid.removeChild(grid.firstChild);
 ITEMS.forEach(function(it){if(f==="all"||f===it.c)grid.appendChild(card(it));});
 if(f==="all"||f==="D")grid.appendChild(emptyCard("D"));
 if(f==="all"||f==="R")grid.appendChild(emptyCard("R"));}
function openDetail(it){var tile=document.getElementById("gallery-detail-tile");
 tile.style.setProperty("--gc",CH[it.c][3]);
 document.getElementById("gallery-detail-chain").textContent=CH[it.c][0].toUpperCase();
 document.getElementById("gallery-detail-mono").textContent=it.mono;
 document.getElementById("gallery-detail-name").textContent=it.name;
 document.getElementById("gallery-detail-desc").textContent=it.desc;
 document.getElementById("gallery-detail-id").textContent=it.idLabel;
 var open=document.getElementById("gallery-detail-open");open.href=it.url;
 var info=document.getElementById("gallery-detail-info");
 if(it.info){info.href=it.info;info.hidden=false;}else{info.hidden=true;info.removeAttribute("href");}
 detail.hidden=false;
 var close=document.getElementById("gallery-detail-close");
 if(close&&close.focus)close.focus({preventScroll:true});}
function closeDetail(){detail.hidden=true;}
document.getElementById("gallery-detail-close").addEventListener("click",closeDetail);
document.addEventListener("keydown",function(e){if(e.key==="Escape")closeDetail();});
document.querySelectorAll("[data-gal-filter]").forEach(function(b){
 b.addEventListener("click",function(){
  document.querySelectorAll("[data-gal-filter]").forEach(function(x){
   x.setAttribute("aria-pressed",x===b?"true":"false");});
  closeDetail();render(b.getAttribute("data-gal-filter"));});});
document.querySelectorAll("[data-open-faucet]").forEach(function(b){
 b.addEventListener("click",function(){closeDetail();
  var l=document.getElementById("faucet-link");if(l)l.click();});});
render("all");
window.__katGallery={count:ITEMS.length,
 byChain:function(c){return ITEMS.filter(function(i){return i.c===c;}).length;},
 render:render,detailOpen:function(){return !detail.hidden;},close:closeDetail};
})();`;
