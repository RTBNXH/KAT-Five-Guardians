#!/usr/bin/env node
/* Generate the KAT emblem boot sequence, red/black theme, and
 * NATIVE inline lion viewer into website/index.html.
 *
 * WHY: DeWayn opens the portal as a single file on his phone.
 * 1) iframe src="prototype-v2.1.html" needs a sibling file that a
 *    single-file preview does not have -> blank Guardians/Home frames.
 * 2) iframe srcdoc inlining fixed the sibling problem on paper, but
 *    the 265 KB document white-paged in his mobile preview and the
 *    lions still did not show in the Guardians section, while
 *    prototype-v2.1.html alone rendered fine.
 * So the portal now carries a native canvas lion viewer component:
 * no iframe, no srcdoc, no sibling file, no WebGL. It draws the five
 * dimensional 2D lions from metadata colors/names/parts, ring ->
 * fused positions from metadata pose/fusion windows, with
 * Fuse/Reverse/slider, tap-to-select, drag-to-rotate-the-ring, and
 * focus synced from the Guardians detail panel. Home and Guardians
 * instances share one state. prototype-v2.1.html remains the
 * full-screen 3D viewer link for the deployed site.
 *
 * SINGLE SOURCE OF TRUTH: viewer markup/CSS/JS and the lion data
 * table are generated here from data/guardians.json. Never hand-edit
 * the GENERATED blocks in website/index.html — edit this script (or
 * the metadata) and rerun it, or the copies will drift.
 *
 * Deterministic/idempotent: same inputs -> same output bytes.
 * The lite copy (../8ie8ie-portal-lite.html) is byte-identical to
 * index.html — one single file is the whole portal now.
 *
 * Usage: node tools/build-website.mjs [--index website/index.html]
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { galleryCss, galleryHtml, galleryJs, homeStripHtml } from './gallery.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? resolve(process.argv[i + 1]) : join(root, fallback);
};
const indexPath = arg('index', 'website/index.html');

const meta = JSON.parse(readFileSync(join(root, 'data', 'guardians.json'), 'utf8'));
const PART_LABEL = {
  right_arm: 'Right arm', left_arm: 'Left arm', torso: 'Torso',
  hips_legs: 'Hips & legs', head: 'Head',
};
const lions = meta.metadata.map((g) => {
  const a = g.attributes;
  return {
    id: g.id, name: g.name.toUpperCase(), part: PART_LABEL[g.part] || g.part,
    body: a.palette.body.hex, glow: a.palette.emissive.hex,
    angle: a.pose.ring.angle_deg, rs: a.pose.ring.radius_start,
    re: a.pose.ring.radius_end,
    fx: a.pose.fused.position[0], fy: a.pose.fused.position[1],
    fs: a.pose.fused.scale,
    w0: a.fusion.window.start, w1: a.fusion.window.end,
  };
});
const duration = meta.combined_form.timeline.duration_s;

/* Fierce lion icons (2026-12-14): generated artwork, 192px WebP,
   stored base64-as-text in data/lion-icons/ so the single-file
   portal embeds each icon exactly once as a CSS variable and every
   .lion-face reuses it. Letter circles are hidden, never removed,
   so tap routing/labels/colors are untouched. Final 3D models by
   DeWayn remain pending — icons do not claim otherwise. */
const lionIconCss = ':root{' + lions.map((l) => {
  const b64 = readFileSync(join(root, 'data', 'lion-icons', `${l.id}.webp.b64`), 'utf8').trim();
  if (!/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length > 20000) {
    throw new Error(`lion icon ${l.id}: invalid or oversized base64 asset`);
  }
  return `--lion-icon-${l.id}:url(data:image/webp;base64,${b64})`;
}).join(';') + '}' +
  '.lion-face{background-image:var(--lion-icon);background-size:cover;background-position:center;background-repeat:no-repeat}' +
  '.lion-face .lion-mane,.lion-face .lion-head{display:none}';

function viewerHtml(instance, idAttr, extraClass, label) {
  const chips = lions.map((l) =>
    `<button type="button" data-lv-lion="${l.id}" aria-pressed="${l.id === 'forge'}" ` +
    `style="--glow:${l.glow}" aria-label="Focus ${l.name}, ${l.part}">${l.name}</button>`).join('');
  return `<div class="lion-viewer ${extraClass}"${idAttr} data-lion-viewer="${instance}" role="group" aria-label="${label}">` +
    `<canvas class="lv-canvas" width="720" height="520" aria-label="Five guardian lions viewer"></canvas>` +
    `<div class="lv-bar"><button type="button" class="btn hot" data-lv="fuse">Fuse into Katordi</button>` +
    `<button type="button" class="btn" data-lv="reverse">Reverse</button>` +
    `<input type="range" data-lv="slider" min="0" max="1000" value="0" aria-label="Fusion progress">` +
    `<span class="lv-status" data-lv="status" aria-live="polite">SEPARATE · p=0.00 · FORGE</span></div>` +
    `<div class="lv-chips" role="group" aria-label="Focus a lion">${chips}</div>` +
    `<details class="lv-weapon"><summary>Jaguar Blaze Blade — executive access token (visual only · NOT MINTED)</summary>` +
    `<p>Original RTBNXH composite: jaguar emblem guard, blazing blade, seer-eye pommel, bound to Katordi's right hand. ` +
    `Genesis-block mint has not happened — NOT MINTED, no mainnet, nothing broadcast. Scopes: guardian-state:read, ` +
    `alert:visualize, counter-sweep:animate. Denied: treasury, signing, mainnet mint. Guardian finality: locked design, not yet active. ` +
    `Armory modules: Nexus Vision resonance sensors, Sentinel Interceptor plasma blasters, Forge Heavy Ordnance micro-missiles, Sovereign Command kinetic shield (passive normally), Pulse Herald beacon relay. Measured gateway alerts only: ` +
    `malicious-traffic sprites stream in and the counter-sweep shatters them. Blade token visual only, NOT MINTED.</p></details></div>`;
}

/* Inscriptions: native status panel instead of an iframe viewer.
   Honest states only — 0 inscriptions on the proof chain, viewer
   build is local, operational state UNKNOWN without a gateway. */
const inscriptionPanel =
  `<div class="insc-native" role="group" aria-label="Inscription viewer status">` +
  `<div class="insc-native-head"><b>Five Guardians — Tier A inscription viewer</b>` +
  `<span class="hg-tag">NOT INSCRIBED YET · FINAL 3D PENDING</span></div>` +
  `<p>Native status panel (single-file portal — no embedded frame). ` +
  `The Tier A standalone viewer build is 4,529 bytes with zero external dependencies; ` +
  `generated lion art, final 3D models by DeWayn. The viewer itself is ` +
  `<b>not inscribed yet</b> on KAT testnet. Live testnet inscriptions indexed: ` +
  `<b id="insc-live-count">UNKNOWN — connecting to gateway…</b> ` +
  `Tap any live tile above for its full inscription ID and owner.</p>` +
  `<div class="lv-chips" role="group" aria-label="Lion inscription slots">` +
  lions.map((l) =>
    `<button type="button" data-goto="guardians" data-lion="${l.id}" style="--glow:${l.glow}" ` +
    `aria-label="Open ${l.name} in Guardians">${l.name}</button>`).join('') +
  `</div><p><button type="button" class="btn hot" data-detail-kind="inscription" data-detail-id="five-guardians-viewer">View inscription detail</button></p></div>`;

const viewerCss = `
/* Native lion viewer (generated): no iframe/srcdoc/sibling file. */
.lion-viewer{border:1px solid #2b3347;border-radius:16px;background:#0b0e14;overflow:hidden}
.lion-viewer.focused{border-color:var(--glow,#e8b84a);box-shadow:0 0 0 1px var(--glow,#e8b84a),0 0 24px -6px var(--glow,#e8b84a)}
.lv-canvas{display:block;width:100%;height:min(62vh,560px);min-height:380px;touch-action:pan-y;cursor:pointer}
.lion-viewer.lv-home .lv-canvas{height:min(46vh,430px);min-height:320px}
.lv-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;border-top:1px solid #232b3f;background:rgba(255,255,255,.02)}
.lv-bar .btn{flex:0 0 auto}
.lv-bar input[type=range]{flex:1 1 120px;min-width:100px;accent-color:var(--gold)}
.lv-status{flex:1 1 100%;color:#aeb8cb;font-size:12.5px;font-weight:700;letter-spacing:.04em}
.lv-chips{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 12px}
.lv-chips button{flex:1 1 0;min-width:0;background:#101625;color:#c8d0df;border:1px solid #2b3347;border-radius:999px;padding:7px 4px;font:inherit;font-size:11px;font-weight:800;letter-spacing:.05em;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lv-chips button[aria-pressed="true"]{border-color:var(--glow);color:#fff;box-shadow:0 0 0 1px var(--glow),0 0 14px -4px var(--glow)}
.insc-native{border:1px solid #2b3347;border-radius:16px;background:linear-gradient(160deg,#151b29,#0b0e15 72%);padding:16px}
.insc-native-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.insc-native p{color:#aeb8cb;line-height:1.6;margin:10px 0 12px}
.insc-native .lv-chips{padding:0}
.lv-weapon{padding:0 12px 12px;color:#c8d0df;font-size:12.5px;line-height:1.55}.lv-weapon summary{cursor:pointer;font-weight:800;color:#ffb3b8;min-height:44px;display:flex;align-items:center}
@media(max-width:560px){.lv-canvas{height:min(58vh,500px);min-height:340px}.lion-viewer.lv-home .lv-canvas{height:min(52vh,390px);min-height:310px}.lv-bar .btn{flex:1 1 40%}}
`;

/* Generated JS: plain string (no template interpolation inside) so
   the emitted code is exactly what is reviewed here. Lion data +
   duration are injected from data/guardians.json above. */
const viewerJs = `
/* Native lion viewer (generated): 2D canvas, shared state, placeholder lions. */
(function(){
"use strict";
var LIONS=__LION_DATA__;
var DUR=__DURATION__;
var WEAPON_ASSET=Object.freeze({id:"kat-jaguar-blaze-blade",name:"Jaguar Blaze Blade",boundTo:"katordi.right_hand",preloaded:true,mesh:"procedural-pseudo-3d-polygon",palette:Object.freeze({blade:"#FF7A1A",ember:"#E10618",gold:"#C99A3F",eye:"#FFD23F"}),caps:Object.freeze({sprites:12,shards:72,eventBytes:512,alertsPerWindow:6,windowMs:10000,logEntries:8,missiles:6,bolts:8,sensorRings:3}),modules:Object.freeze({forge:"heavy-ordnance:micro-missiles",sentinel:"interceptor:plasma-blasters",pulse:"herald-beacon:resonance-relay",nexus:"vision:resonance-sensors",sovereign:"command:kinetic-shield-passive"})});
var state={p:0,target:0,sel:"forge",rot:0,last:0,weapon:{alerts:0,sprites:[],shards:[],sweep:0,shattered:0,seed:4930124,beacon:0,summon:0,phase:"standby",shield:0,shieldMode:"passive",shieldActivations:0,rejected:0,rateLimited:0,stamps:[],log:[]}};
var instances=[];
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function ss(a,b,x){var t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}
function lerp(a,b,t){return a+(b-a)*t;}
function shade(hex,f){var n=parseInt(hex.slice(1),16);
  var r=clamp(Math.round(((n>>16)&255)*f),0,255),
      g=clamp(Math.round(((n>>8)&255)*f),0,255),
      b=clamp(Math.round((n&255)*f),0,255);
  return "rgb("+r+","+g+","+b+")";}
function alpha(hex,a){var n=parseInt(hex.slice(1),16);
  return "rgba("+((n>>16)&255)+","+((n>>8)&255)+","+(n&255)+","+a+")";}
function statusText(){
  var th=(typeof poller!=="undefined"&&poller)?poller.threat:null;
  var earned=typeof fusionSnap!=="undefined"&&fusionSnap&&fusionSnap.earned===true;
  var unknown=typeof guardianEngine!=="undefined"&&guardianEngine&&
    guardianEngine.all().some(function(s){return s.healthStatus==="UNKNOWN";});
  var s=unknown?"UNKNOWN":earned&&state.p>=1?"KATORDI ACTIVE (EARNED)":
    th==="CRITICAL"?"CRITICAL · DEFENSIVE PREVIEW — NOT EARNED":
    th==="DEFENSIVE"?"DEFENSIVE PREVIEW — NOT EARNED":
    state.p<=0?"SEPARATE":state.p>=1?"KATORDI PREVIEW — NOT EARNED":
    state.target>state.p?"ASSEMBLING PREVIEW — NOT EARNED":"DISASSEMBLING PREVIEW — NOT EARNED";
  var sel=LIONS.filter(function(l){return l.id===state.sel;})[0];
  var lions=typeof guardianEngine!=="undefined"&&guardianEngine?
    " · "+guardianEngine.all().map(function(g){return g.guardianName+" "+g.healthStatus;}).join(" · "):"";
  return "Native 2D viewer · "+s+" · p="+state.p.toFixed(2)+
    " · "+(sel?sel.name:"")+lions+" · Jaguar Blaze Blade right-hand · alerts "+
    state.weapon.alerts+" shattered "+state.weapon.shattered+
    " · shield "+state.weapon.shieldMode+" · visual only, not minted";
}
function sync(){
  instances.forEach(function(inst){
    if(inst.status)inst.status.textContent=statusText();
    if(inst.slider&&document.activeElement!==inst.slider)
      inst.slider.value=String(Math.round(state.p*1000));
    inst.chips.forEach(function(c){
      c.setAttribute("aria-pressed",
        c.getAttribute("data-lv-lion")===state.sel?"true":"false");});
  });
}
function select(id,fromViewer){
  if(!LIONS.some(function(l){return l.id===id;}))return;
  state.sel=id;sync();
  if(fromViewer&&window.__selectLion)window.__selectLion(id,false);
}
window.__lionViewerFocus=function(id){select(id,false);};
function lionPos(l){
  var a=(l.angle-90)*Math.PI/180+state.rot;
  var shrink=lerp(1,l.re/l.rs,ss(0,.27,state.p));
  var rx=Math.cos(a)*4.3*shrink, ry=2.7+Math.sin(a)*1.45*shrink;
  var m=ss(l.w0,l.w1,state.p);
  return {x:lerp(rx,l.fx,m),y:lerp(ry,l.fy,m),
    s:lerp(1,l.fs,m),m:m,depth:Math.sin(a)};
}
function drawLion(x,sx,sy,s,l,t,m){
  var dir=sx<x.canvas._cx?1:-1;
  x.save();
  x.fillStyle="rgba(0,0,0,.45)";
  x.beginPath();x.ellipse(sx,sy+s*.95,s*1.05,s*.2,0,0,7);x.fill();
  x.translate(sx,sy);
  x.rotate(m*(l.id==="forge"?.45:l.id==="sentinel"?.45:0));
  x.strokeStyle=shade(l.body,1);x.lineWidth=s*.14;x.lineCap="round";
  x.beginPath();x.moveTo(-dir*s*.85,-s*.1);
  x.quadraticCurveTo(-dir*s*1.35,-s*.55,-dir*s*1.15,-s*1.05+Math.sin(t*2)*s*.06);
  x.stroke();
  x.fillStyle=l.glow;x.beginPath();
  x.arc(-dir*s*1.15,-s*1.08+Math.sin(t*2)*s*.06,s*.15,0,7);x.fill();
  x.fillStyle=shade(l.body,.92);
  [-.62,-.25,.3,.68].forEach(function(lx){
    x.fillRect(dir*lx*s-s*.11,s*.32,s*.22,s*.62);
    x.fillRect(dir*lx*s-s*.13,s*.86,s*.3,s*.13);});
  var bg=x.createLinearGradient(0,-s*.75,0,s*.55);
  bg.addColorStop(0,shade(l.body,1.45));bg.addColorStop(.55,l.body);
  bg.addColorStop(1,shade(l.body,.55));
  x.fillStyle=bg;x.strokeStyle=alpha(l.glow,.85);x.lineWidth=s*.045;
  x.beginPath();x.ellipse(0,-s*.08,s*1.02,s*.58,0,0,7);x.fill();x.stroke();
  x.fillStyle=alpha(l.glow,.9);
  x.beginPath();x.ellipse(dir*s*.18,-s*.05,s*.3,s*.34,0,0,7);x.fill();
  x.fillStyle="rgba(255,255,255,.9)";
  x.beginPath();x.arc(dir*s*.18,-s*.05,s*.12,0,7);x.fill();
  var hx=dir*s*1.02,hy=-s*.52,hr=s*.52;
  x.fillStyle=shade(l.body,.95);
  for(var k=0;k<12;k++){var a=k*Math.PI/6+Math.sin(t*1.4)*.03;
    x.beginPath();
    x.moveTo(hx+Math.cos(a)*hr*.82,hy+Math.sin(a)*hr*.82);
    x.lineTo(hx+Math.cos(a+.26)*hr*1.28,hy+Math.sin(a+.26)*hr*1.28);
    x.lineTo(hx+Math.cos(a+.52)*hr*.82,hy+Math.sin(a+.52)*hr*.82);
    x.closePath();x.fill();}
  x.strokeStyle=l.glow;x.lineWidth=s*.06;
  x.beginPath();x.arc(hx,hy,hr*.92,0,7);x.stroke();
  var fg=x.createRadialGradient(hx-hr*.3,hy-hr*.35,hr*.1,hx,hy,hr);
  fg.addColorStop(0,shade(l.body,1.5));fg.addColorStop(1,l.body);
  x.fillStyle=fg;x.beginPath();x.arc(hx,hy,hr*.78,0,7);x.fill();
  x.fillStyle=shade(l.body,.95);
  [-1,1].forEach(function(e){
    x.beginPath();
    x.moveTo(hx+e*hr*.55,hy-hr*.62);x.lineTo(hx+e*hr*.82,hy-hr*1.08);
    x.lineTo(hx+e*hr*.18,hy-hr*.82);x.closePath();x.fill();});
  x.fillStyle=l.glow;x.shadowColor=l.glow;x.shadowBlur=s*.22;
  [-1,1].forEach(function(e){
    x.beginPath();x.arc(hx+e*hr*.3,hy-hr*.12,hr*.1,0,7);x.fill();});
  x.shadowBlur=0;
  x.fillStyle=shade(l.body,1.35);
  x.beginPath();x.ellipse(hx,hy+hr*.34,hr*.4,hr*.27,0,0,7);x.fill();
  x.fillStyle="#14100c";
  x.beginPath();x.ellipse(hx,hy+hr*.22,hr*.13,hr*.09,0,0,7);x.fill();
  x.strokeStyle="rgba(10,8,6,.8)";x.lineWidth=s*.035;
  x.beginPath();x.moveTo(hx,hy+hr*.3);x.lineTo(hx,hy+hr*.46);
  x.moveTo(hx,hy+hr*.46);
  x.quadraticCurveTo(hx-hr*.16,hy+hr*.58,hx-hr*.3,hy+hr*.5);
  x.moveTo(hx,hy+hr*.46);
  x.quadraticCurveTo(hx+hr*.16,hy+hr*.58,hx+hr*.3,hy+hr*.5);
  x.stroke();
  x.restore();
  x.save();x.textAlign="center";
  if(state.sel===l.id){x.strokeStyle=l.glow;x.lineWidth=2.5;
    x.beginPath();x.arc(sx,sy-s*.25,s*1.55,0,7);x.stroke();}
  x.font="700 "+Math.max(10,s*.34)+"px system-ui,sans-serif";
  x.fillStyle="#e8ecf3";x.fillText(l.name,sx,sy+s*1.42);
  x.font="500 "+Math.max(8,s*.25)+"px system-ui,sans-serif";
  x.fillStyle=l.glow;x.fillText(l.part.toUpperCase(),sx,sy+s*1.72);
  x.restore();
}

function wrnd(){var w=state.weapon;w.seed=(w.seed*1664525+1013904223)>>>0;return w.seed/4294967296;}
function validateAlertEvent(ev){
  if(!ev||typeof ev!=="object"||Array.isArray(ev))return{ok:false,code:"EVENT_REJECTED"};
  var bytes;try{bytes=JSON.stringify(ev).length;}catch(e){return{ok:false,code:"EVENT_REJECTED"};}
  if(bytes>WEAPON_ASSET.caps.eventBytes)return{ok:false,code:"EVENT_TOO_LARGE"};
  var keys=Object.keys(ev).sort().join(",");
  if(keys!=="count,type"&&keys!=="count,source,type")return{ok:false,code:"EVENT_SCHEMA"};
  if(ev.type!=="malicious-traffic")return{ok:false,code:"EVENT_SCHEMA"};
  if(ev.source!=="gateway")return{ok:false,code:"EVENT_SCHEMA"};
  if(!Number.isInteger(ev.count)||ev.count<1||ev.count>WEAPON_ASSET.caps.sprites)return{ok:false,code:"EVENT_SCHEMA"};
  return{ok:true,count:ev.count};
}
function alertLog(text){var w=state.weapon;w.log.push(String(text).slice(0,120));
  while(w.log.length>WEAPON_ASSET.caps.logEntries)w.log.shift();
  var el=document.getElementById("armory-log");
  if(el)el.textContent=w.log.join("\\n");
  var st=document.getElementById("armory-status");
  if(st)st.textContent="Armory listener: LIVE GATEWAY WATCH · phase "+w.phase+
   " · alerts "+w.alerts+" · shattered "+w.shattered+" · rejected "+w.rejected+
   " · rate-limited "+w.rateLimited+" · shield "+w.shieldMode+" · modules vision/interceptor/heavy/command/herald · no RPC, no secrets";}
function measuredAlert(input){
  var w=state.weapon;
  var ev=input;
  var v=validateAlertEvent(ev);
  if(!v.ok){w.rejected++;alertLog("REJECTED "+v.code+" — fail closed, text only");
    return{ok:false,code:v.code,consensusTouched:false};}
  var now=Date.now();
  w.stamps=w.stamps.filter(function(t){return now-t<WEAPON_ASSET.caps.windowMs;});
  if(w.stamps.length>=WEAPON_ASSET.caps.alertsPerWindow){w.rateLimited++;
    alertLog("RATE_LIMITED — alert burst capped");
    return{ok:false,code:"RATE_LIMITED",consensusTouched:false};}
  w.stamps.push(now);w.alerts++;
  w.phase="beacon-flare";w.beacon=1;w.summon=1;state.target=1;w.sweep=1;w.shield=1;w.shieldMode="active";w.shieldActivations++;
  var spawned=0;
  for(var i=0;i<v.count&&w.sprites.length<WEAPON_ASSET.caps.sprites;i++){
    w.sprites.push({x:wrnd(),y:wrnd()*.65,v:.25+wrnd()*.45,born:Date.now()/1000});spawned++;}
  w.phase="counter-sweep";
  var src="LIVE GATEWAY";
  alertLog("ALERT "+w.alerts+" ["+src+"] DEFENSIVE PREVIEW — NOT EARNED beacon flare -> kinetic shield ACTIVE -> summon Jaguar Blaze Blade (right hand) -> counter-sweep "+spawned+" sprites (sensors/blasters/missiles visual)");
  sync();return{ok:true,alert:w.alerts,spawned:spawned,
    phases:["beacon-flare","shield-raise","summon","counter-sweep","shield-passive"],shield:w.shieldMode,shieldActivations:w.shieldActivations,modules:Object.keys(WEAPON_ASSET.modules),boundTo:"katordi.right_hand",
    readOnly:true,rpc:false,consensusTouched:false};
}
window.__katWeapon={id:WEAPON_ASSET.id,name:WEAPON_ASSET.name,asset:WEAPON_ASSET,
 boundTo:"katordi.right_hand",minted:false,mainnet:false,visualOnly:true,
 readOnly:true,rpc:false,secrets:false,
 scopes:["guardian-state:read","alert:visualize","counter-sweep:animate"],
 validateAlertEvent:validateAlertEvent,measuredAlert:measuredAlert,
 listener:{emit:measuredAlert,readOnly:true,rpc:false},
 state:function(){var w=state.weapon;return{alerts:w.alerts,sprites:w.sprites.length,
  shards:w.shards.length,shattered:w.shattered,sweep:w.sweep,beacon:w.beacon,
  phase:w.phase,shield:w.shield,shieldMode:w.shieldMode,shieldActivations:w.shieldActivations,modules:WEAPON_ASSET.modules,rejected:w.rejected,rateLimited:w.rateLimited,log:w.log.slice()};}};
window.__katArmory={assetPreloaded:true,boundTo:"katordi.right_hand",modules:WEAPON_ASSET.modules,shieldNormal:"passive",readOnly:true,
 rpc:false,secrets:false,caps:WEAPON_ASSET.caps,emit:measuredAlert,
 state:window.__katWeapon.state};
/* Live gateway threat watch (2026-12-22): Armory polls the real
   KAT testnet gateway /status + /api/mempool every 15s (read-only
   GETs, exact CSP origin, no RPC/secrets). Measured telemetry only:
   mempool depth/growth/bytes/min-fee, peers, indexer lag, header
   gap, IBD, and reorg (tip hash change at same/lower height, or
   previous-height ancestry hash change via /block/<h>). Levels:
   NOMINAL < WATCH (mempool>=5/growth>=5/lag>=1) < DEFENSIVE
   (mempool>=20/growth>=15/0 peers/lag>2/minfee>5) < FUSED
   (reorg/mempool>=50). DEFENSIVE/FUSED fuse the lions + shield +
   banner; clearing stands them down. Telemetry visual only: this page never signs. Guardian consensus
   finality is a LOCKED DESIGN, NOT YET ACTIVE (Armory card).
   Offline = UNKNOWN, no alert invented. No simulated alerts: gateway-measured only. */
var GUARDIAN_STATE_KEYS=["guardian.forge","guardian.sentinel","guardian.pulse","guardian.nexus","guardian.sovereign"];
/* Canonical engine: src/guardian-engine.js embedded verbatim by the
   builder (GENERATED GUARDIAN ENGINE JS block, version+sha256 stamp).
   No second guardian implementation lives in the portal. Ownership is
   unconfigured here (no verified ownership source), so fusion can
   never be earned in the portal yet; slider/Fuse are preview only. */
var GE=window.__katGuardianEngine||null;
var guardianEngine=GE?new GE.GuardianStateEngine():null;
var fusionEngine=GE?new GE.FusionEngine():null;
var fusionSnap=fusionEngine?fusionEngine.evaluate(guardianEngine.all(),null):null;
function applyGuardianSignals(signals){
 if(!GE)return null;
 var states=GE.evaluateGuardianSignals(signals,Date.now());
 states.forEach(function(s){guardianEngine.states.set(s.guardianId,s);});
 fusionSnap=fusionEngine.evaluate(states,null);
 return states;}
function guardianUnknown(){return !guardianEngine||guardianEngine.all()
 .some(function(s){return s.healthStatus==="UNKNOWN";});}
window.__katGuardianState={keys:GUARDIAN_STATE_KEYS.slice(),telemetryVisual:true,authority:"LOCKED_DESIGN_NOT_YET_ACTIVE",consensusTouched:false,
 engineVersion:GE?GE.GUARDIAN_ENGINE_VERSION:null,
 state:function(){var o={};if(guardianEngine)guardianEngine.all().forEach(function(s){
  o[s.stateKey]={key:s.stateKey,status:s.healthStatus,verified:s.verified,
   simulated:s.simulated,missing:s.missing,observation:s.observation,probeId:s.probeId,
   telemetryVisual:true,authority:"LOCKED_DESIGN_NOT_YET_ACTIVE",consensusTouched:false};});
  return o;},
 fusion:function(){return fusionSnap;}};
var poller={status:"connecting",height:null,peers:null,mempoolTx:null,
 indexerHeight:null,lastPollAt:null,latencyMs:null,alertsFired:0,shield:"passive",
 threat:"UNKNOWN",reasons:[],bestHash:null,prevHeight:null,prevHash:null,
 prevMempool:null,reorgs:0,autoFused:false,mempoolBytes:null,minFee:null,
 extra:null,extraAt:0};
function threatBanner(level,text){
 var el=document.getElementById?document.getElementById("armory-threat-banner"):null;
 if(!el)return;
 el.hidden=false;el.setAttribute("data-threat",level);
 el.textContent=text;}
function pollerStatus(){
 var el=document.getElementById?document.getElementById("armory-relay-status"):null;
 if(el)el.textContent=poller.status==="live"
  ?"Gateway watch: LIVE · threat "+poller.threat+" · height "+poller.height+" · peers "+poller.peers+
   " · mempool "+poller.mempoolTx+" txs · indexer @ "+poller.indexerHeight+
   " · poll "+poller.latencyMs+"ms · guardians "+(guardianEngine?guardianEngine.all().map(function(g){return g.guardianName+" "+g.healthStatus;}).join(" · "):"UNKNOWN")+
   " · "+(poller.reasons.join("; ")||"nominal")+
   " · telemetry visual · finality locked design, not yet active · read-only, no RPC, no secrets"
  :"Gateway watch: UNKNOWN — gateway unreachable, no alert invented · read-only, no RPC, no secrets";
 if(poller.status!=="live")threatBanner("UNKNOWN",
  "⚠ UNKNOWN — live gateway unreachable. No alert invented; lions hold position. Telemetry visual; Guardian finality locked design, not yet active.");
 return poller.status;}
function evaluateThreat(d,mp,reorg){
 var mem=Math.max(typeof d.mempoolTx==="number"?d.mempoolTx:0,
   mp&&typeof mp.total==="number"?mp.total:0);
 var bytes=mp&&typeof mp.bytes==="number"?mp.bytes:null;
 var minFee=mp&&typeof mp.mempoolMinFeeSatPerVb==="number"?mp.mempoolMinFeeSatPerVb:null;
 var lag=(typeof d.height==="number"&&typeof d.indexerHeight==="number")?d.height-d.indexerHeight:null;
 var gap=(typeof d.headers==="number"&&typeof d.height==="number")?d.headers-d.height:null;
 var growth=poller.prevMempool===null?0:mem-poller.prevMempool;
 var reasons=[],level="NOMINAL";
 function raise(l,r){reasons.push(r);
  var order={NOMINAL:0,WATCH:1,DEFENSIVE:2,CRITICAL:3};
  if(order[l]>order[level])level=l;}
 if(reorg)raise("CRITICAL","REORG detected at height "+d.height+" (tip/ancestry hash changed)");
 if(mem>=50)raise("CRITICAL","mempool congestion "+mem+" txs (>=50)");
 else if(mem>=20)raise("DEFENSIVE","mempool congestion "+mem+" txs (>=20)");
 else if(mem>=5)raise("WATCH","mempool "+mem+" txs (>=5)");
 if(growth>=15)raise("DEFENSIVE","mempool surge +"+growth+" txs since last poll");
 else if(growth>=5)raise("WATCH","mempool growing +"+growth+" txs since last poll");
 if(d.peers===0)raise("DEFENSIVE","zero peers — node isolated");
 if(lag!==null&&lag>2)raise("DEFENSIVE","indexer lag "+lag+" blocks (>2)");
 else if(lag!==null&&lag>=1)raise("WATCH","indexer lag "+lag+" block(s)");
 if(minFee!==null&&minFee>5)raise("DEFENSIVE","mempool min fee "+minFee+" Katoshi/vB (>5, fee pressure)");
 if(bytes!==null&&bytes>=2000000)raise("DEFENSIVE","mempool "+bytes+" bytes (>=2 MB)");
 if(gap!==null&&gap>2)raise("WATCH","headers "+gap+" ahead of blocks (syncing)");
 if(d.initialBlockDownload)raise("WATCH","initial block download in progress");
 if(d.indexerState&&d.indexerState!=="synced")raise("WATCH","indexer state "+d.indexerState);
 return{level:level,reasons:reasons,mempoolTx:mem,mempoolBytes:bytes,
  minFee:minFee,lag:lag,growth:growth,reorg:!!reorg};}
function applyThreat(ev,d){
 var prev=poller.threat;poller.threat=ev.level;poller.reasons=ev.reasons;
 var hot=ev.level==="DEFENSIVE"||ev.level==="CRITICAL";
 var wasHot=prev==="DEFENSIVE"||prev==="CRITICAL";
 if(hot){
  if(!wasHot&&state.target<1)poller.autoFused=true;
  state.target=1;state.weapon.shield=1;state.weapon.shieldMode="active";
  var res=measuredAlert({type:"malicious-traffic",
   count:Math.min(12,Math.max(3,ev.mempoolTx||6)),source:"gateway"});
  if(res&&res.ok)poller.alertsFired++;
  threatBanner(ev.level,(guardianUnknown()?"⚠ UNKNOWN — ":"")+
   (ev.level==="CRITICAL"?"🔴 CRITICAL — DEFENSIVE PREVIEW — NOT EARNED: ":"🟠 DEFENSIVE PREVIEW — NOT EARNED, shield ACTIVE: ")+
   ev.reasons.join("; ")+" · live gateway height "+d.height+" · mempool "+ev.mempoolTx+
   " txs · peers "+d.peers+" · telemetry visual; finality not yet active.");
 }else if(wasHot){
  if(poller.autoFused){state.target=0;poller.autoFused=false;}
  state.weapon.shieldMode="passive";
  alertLog("THREAT CLEARED ["+"LIVE GATEWAY"+"] now "+ev.level+" — lions stand down, shield passive");
  threatBanner(ev.level,(guardianUnknown()?"⚠ UNKNOWN — ":"")+"🟢 "+ev.level+" — threat cleared on live gateway (height "+d.height+
   ", mempool "+ev.mempoolTx+" txs, peers "+d.peers+"). Shield passive. Telemetry visual; Guardian finality locked design, not yet active.");
 }else{
  threatBanner(ev.level,(guardianUnknown()?"⚠ UNKNOWN — ":"")+(ev.level==="WATCH"?"🟡 WATCH — ":"🟢 NOMINAL — ")+
   (ev.reasons.join("; ")||"live gateway healthy")+" · height "+d.height+" · mempool "+
   ev.mempoolTx+" txs · peers "+d.peers+" · indexer @ "+d.indexerHeight+
   " · polled "+new Date().toLocaleTimeString()+" · telemetry visual; finality not yet active.");
 }
 sync();return ev;}
var KAT_GENESIS="00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878";
function guardianSignals(d,mp,reorg,extra){
 extra=extra||{};var now=Date.now();
 var verified=d&&d.genesisHash===KAT_GENESIS&&d.chain==="test";
 var base={source:"https://gateway.8ie8ieengine.xyz",observedAt:now,
  lastSuccessfulUpdate:now,networkId:verified?"test":null,
  verificationStatus:verified?"NETWORK_VERIFIED":"RESPONSE_VALIDATED"};
 var blk=extra.blocks&&extra.blocks.blocks&&extra.blocks.blocks[0];
 var tipTime=blk&&blk.hash===d.bestHash&&typeof blk.time==="number"?blk.time
  :(typeof d.tipTime==="number"?d.tipTime:undefined);
 var addr=extra.address||{};
 var gw=function(x){return x?{height:x.height,bestHash:x.bestHash||x.bestblockhash,
  genesisHash:x.genesisHash}:null;};
 return{
  pulse:Object.assign({},base,{height:d.height,headers:d.headers,bestHash:d.bestHash,
   genesisHash:d.genesisHash,peers:d.peers,tipTime:tipTime,
   initialBlockDownload:d.initialBlockDownload===true,reorgDetected:!!reorg}),
  sentinel:Object.assign({},base,mp?{total:mp.total,bytes:mp.bytes,
   totalVsize:mp.totalVsize,totalFeeSat:mp.totalFeeSat,
   feeRateSatPerVb:typeof mp.feeRateSatPerVb==="number"?mp.feeRateSatPerVb
    :typeof mp.mempoolMinFeeSatPerVb==="number"?mp.mempoolMinFeeSatPerVb:undefined}:{}),
  forge:Object.assign({},base,{
   creationReady:d.txBroadcast===true?true:d.txBroadcast===false?false:undefined,
   runeCount:extra.runes&&typeof extra.runes.runeCount==="number"?extra.runes.runeCount:undefined,
   inscriptionCount:extra.inscriptions&&typeof extra.inscriptions.inscriptionCount==="number"
    ?extra.inscriptions.inscriptionCount:undefined,
   activeListings:extra.listings&&extra.listings.markets
    &&typeof extra.listings.markets.activeListings==="number"
    ?extra.listings.markets.activeListings:undefined,
   feeRateSatPerVb:typeof d.feeRateSatPerVb==="number"?d.feeRateSatPerVb:undefined,
   feeRecipient:d.forgeFeeRecipient,feeModel:d.forgeFeeModel,
   utxoSpendableSat:typeof addr.spendableSat==="number"?addr.spendableSat:undefined,
   utxoProtectedCount:typeof addr.protectedUtxoCount==="number"?addr.protectedUtxoCount:undefined,
   utxoClassified:typeof addr.spendableSat==="number"&&
    typeof addr.protectedUtxoCount==="number"?true:undefined,
   authorization:"AUTHORIZED"}),
  nexus:Object.assign({},base,{height:d.height,indexerHeight:d.indexerHeight,
   indexerState:d.indexerState,
   inscriptionCount:typeof d.inscriptionCount==="number"?d.inscriptionCount:undefined,
   runeCount:extra.runes&&typeof extra.runes.runeCount==="number"?extra.runes.runeCount:undefined,
   domainCount:extra.domains&&typeof extra.domains.domainCount==="number"
    ?extra.domains.domainCount:undefined,
   secondaryInscriptionCount:extra.gw2&&typeof extra.gw2.inscriptions==="number"
    ?extra.gw2.inscriptions:undefined,
   gateways:[gw(d),gw(extra.gw2),gw(extra.gw3)].filter(Boolean)}),
  sovereign:Object.assign({},base,{
   routesOk:extra.runes&&extra.inscriptions&&extra.domains&&extra.listings?true:undefined})};}
function ingestStatus(d,mp,reorg,extra){
 var ev=evaluateThreat(d,mp,reorg);
 poller.height=d.height;poller.peers=d.peers;poller.mempoolTx=ev.mempoolTx;
 poller.mempoolBytes=ev.mempoolBytes;poller.minFee=ev.minFee;
 poller.indexerHeight=d.indexerHeight;poller.bestHash=d.bestHash||null;
 poller.status="live";poller.lastPollAt=new Date().toISOString();
 if(reorg)poller.reorgs++;
 applyGuardianSignals(guardianSignals(d,mp,reorg,extra||poller.extra));
 applyThreat(ev,d);
 poller.prevHeight=typeof d.height==="number"?d.height:poller.prevHeight;
 poller.prevHash=d.bestHash||poller.prevHash;
 poller.prevMempool=ev.mempoolTx;
 pollerStatus();sync();
 return{ok:true,status:"live",threat:ev.level,reasons:ev.reasons,reorg:ev.reorg,
  height:d.height,peers:d.peers,mempoolTx:ev.mempoolTx,
  indexerHeight:d.indexerHeight,lag:ev.lag,alertsFired:poller.alertsFired,
  guardians:guardianEngine?guardianEngine.all().map(function(s){
   return{id:s.guardianId,health:s.healthStatus,verified:s.verified,missing:s.missing};}):[],
  fusion:fusionSnap,readOnly:true,rpc:false,consensusTouched:false};}
function gwFetch(url){
 var opts={credentials:"omit",referrerPolicy:"no-referrer"};
 try{if(typeof AbortSignal!=="undefined"&&AbortSignal.timeout)opts.signal=AbortSignal.timeout(8000);
 else if(typeof AbortController!=="undefined"){var c=new AbortController();opts.signal=c.signal;
  setTimeout(function(){try{c.abort();}catch(e){}},8000);}}catch(e){}
 return fetch(url,opts).then(function(r){if(!r.ok)throw new Error("http "+r.status);return r.json();});}
function pollerPoll(){
 var gw=null;try{gw=(typeof KAT_GATEWAY!=="undefined"&&KAT_GATEWAY)||"https://gateway.8ie8ieengine.xyz";}catch(e){}
 if(!gw||typeof fetch==="undefined"){poller.status="unknown";poller.threat="UNKNOWN";poller.height=null;poller.peers=null;poller.mempoolTx=null;poller.indexerHeight=null;applyGuardianSignals({});pollerStatus();sync();
  return Promise.resolve({ok:false,code:"UNKNOWN_OFFLINE",threat:"UNKNOWN",readOnly:true,rpc:false});}
 var base=gw.charAt(gw.length-1)==="/"?gw.slice(0,-1):gw,t0=Date.now();
 var soft=function(p){return p.catch(function(){return null;});};
 /* Independent guardian probes: full set every 60s (forge etch/
    inscribe/listing/UTXO, nexus registry+gw2/gw3 agreement, pulse
    tip block), status+mempool every 15s. Each failure leaves only
    its own guardian UNKNOWN/DEGRADED. */
 var full=!poller.extra||Date.now()-poller.extraAt>60000;
 var jobs=[gwFetch(base+"/status"),soft(gwFetch(base+"/api/mempool"))];
 if(full)jobs=jobs.concat([
  soft(gwFetch(base+"/blocks?limit=1")),soft(gwFetch(base+"/runes?limit=1")),
  soft(gwFetch(base+"/inscriptions?limit=1")),
  soft(gwFetch(base+"/markets/listings?status=active&limit=1")),
  soft(gwFetch(base+"/domains?limit=1")),
  soft(gwFetch("https://gateway2.8ie8ieengine.xyz/status")),
  soft(gwFetch("https://gateway3.8ie8ieengine.xyz/status"))]);
 return Promise.all(jobs)
 .then(function(rs){
  var d=rs[0],mp=rs[1];poller.latencyMs=Date.now()-t0;
  var finish=function(extra){
   if(extra){poller.extra=extra;poller.extraAt=Date.now();}
   var reorg=false;
   if(poller.prevHeight!==null&&typeof d.height==="number"){
    if(d.height<poller.prevHeight)reorg=true;
    else if(d.height===poller.prevHeight&&poller.prevHash&&d.bestHash&&
      String(d.bestHash)!==String(poller.prevHash))reorg=true;}
   if(!reorg&&poller.prevHeight!==null&&poller.prevHash&&
      typeof d.height==="number"&&d.height>poller.prevHeight){
    return gwFetch(base+"/block/"+poller.prevHeight).then(function(b){
     var h=b&&b.block?b.block.hash:(b?b.hash:null);
     return ingestStatus(d,mp,!!(h&&String(h)!==String(poller.prevHash)),poller.extra);
    }).catch(function(){return ingestStatus(d,mp,false,poller.extra);});}
   return ingestStatus(d,mp,reorg,poller.extra);};
  if(!full)return finish(null);
  var extra={blocks:rs[2],runes:rs[3],inscriptions:rs[4],listings:rs[5],
   domains:rs[6],gw2:rs[7],gw3:rs[8],address:null};
  if(d.forgeFeeRecipient)
   return soft(gwFetch(base+"/address/"+encodeURIComponent(d.forgeFeeRecipient)))
    .then(function(a){extra.address=a;return finish(extra);});
  return finish(extra);})
 .catch(function(){poller.status="unknown";poller.threat="UNKNOWN";poller.height=null;poller.peers=null;poller.mempoolTx=null;poller.indexerHeight=null;poller.reasons=[];applyGuardianSignals({});pollerStatus();sync();
  return{ok:false,code:"UNKNOWN_OFFLINE",threat:"UNKNOWN",readOnly:true,rpc:false};});}
window.__katGatewayPoll={readOnly:true,rpc:false,secrets:false,visualizerOnly:true,
 consensusTouched:false,poll:pollerPoll,evaluate:evaluateThreat,ingest:ingestStatus,
 state:function(){return{status:poller.status,threat:poller.threat,reasons:poller.reasons.slice(),
  height:poller.height,peers:poller.peers,mempoolTx:poller.mempoolTx,
  mempoolBytes:poller.mempoolBytes,minFee:poller.minFee,bestHash:poller.bestHash,
  indexerHeight:poller.indexerHeight,lastPollAt:poller.lastPollAt,
  latencyMs:poller.latencyMs,alertsFired:poller.alertsFired,reorgs:poller.reorgs,
  shield:state.weapon.shieldMode,autoFused:poller.autoFused,readOnly:true,rpc:false,
  consensusTouched:false};},
 send:function(){return{ok:false,code:"READ_ONLY"};}};
window.__katRelay=window.__katGatewayPoll;
pollerStatus();pollerPoll();if(typeof setInterval==="function")setInterval(pollerPoll,15000);
/* Threat-matrix telemetry exporter (read-only): allowlist-only JSON
   of authorized public state — guardian status, weapon loadout
   identifiers, sanitized traffic vectors. Built field-by-field,
   never spreads state, so secrets/device/memory data cannot leak.
   No RPC, no signing, no outbound anything. */
var TELEMETRY_LOADOUT={forge:"heavy-ordnance:micro-missile-pods",
 sentinel:"interceptor:plasma-blasters",pulse:"herald-beacon:resonance-beacon-relay",
 nexus:"vision:resonance-sensors",sovereign:"command:kinetic-shield-projector"};
function telemetryExport(){
 var w=state.weapon;
 var phase=["standby","beacon-flare","shield-raise","summon","counter-sweep","shield-passive"].indexOf(w.phase)>=0?w.phase:"standby";
 return{schema:"kat-telemetry/1",readOnly:true,rpc:false,signing:false,
  director:{phase:phase,shield:w.shieldMode==="active"&&phase!=="standby"?"active":"passive",
   alerts:Math.max(0,w.alerts|0)},
  weapon:{id:"kat-jaguar-blaze-blade",boundTo:"katordi.right_hand",minted:false},
  guardians:["forge","sentinel","pulse","nexus","sovereign"].map(function(id){
   var gs=guardianEngine?guardianEngine.get(id):null;return{id:id,status:gs?gs.healthStatus:"UNKNOWN",verified:gs?gs.verified:false,loadout:TELEMETRY_LOADOUT[id]};}),
  vectors:w.sprites.slice(0,12).map(function(){return{type:"malicious-traffic",count:1};})};}
window.__katTelemetry={schema:"kat-telemetry/1",readOnly:true,rpc:false,signing:false,
 export:telemetryExport,
 exportJson:function(){return JSON.stringify(telemetryExport());},
 send:function(){return{ok:false,code:"READ_ONLY"};},
 sign:function(){return{ok:false,code:"READ_ONLY"};}};

function drawModules(x,cx,ground,scale,t,qs){
  var w=state.weapon,active=w.shield>0||w.beacon>0;
  /* Sovereign Command kinetic shield: passive faint normally,
     bright segmented dome on alert, decays back to passive. */
  var sov=qs.filter(function(q){return q.l.id==="sovereign";})[0];
  x.save();
  x.strokeStyle="rgba(255,204,64,"+(.10+w.shield*.55)+")";
  x.lineWidth=scale*(.035+w.shield*.05);
  x.setLineDash([scale*.5,scale*.22]);x.lineDashOffset=-t*scale*.6;
  x.beginPath();x.ellipse(cx,ground-scale*2.55,scale*4.9,scale*2.75,0,Math.PI,0);x.stroke();
  x.setLineDash([]);
  if(sov){x.fillStyle=sov.l.glow;x.shadowColor=sov.l.glow;x.shadowBlur=active?18:6;
    x.save();x.translate(sov.sx,sov.sy-sov.s*1.55);x.rotate(Math.PI/4);
    x.fillRect(-scale*.11,-scale*.11,scale*.22,scale*.22);x.restore();x.shadowBlur=0;}
  if(w.shield>0){w.shield=Math.max(0,w.shield-.008);
    if(w.shield===0)w.shieldMode="passive";}
  qs.forEach(function(q){
    var id=q.l.id,s=q.s,sx=q.sx,sy=q.sy;
    x.save();x.strokeStyle=q.l.glow;x.fillStyle=q.l.glow;
    x.shadowColor=q.l.glow;x.shadowBlur=active?12:4;x.lineWidth=Math.max(1.5,s*.05);
    if(id==="nexus"){ /* Vision resonance sensor rings (cap 3) */
      for(var r=0;r<WEAPON_ASSET.caps.sensorRings;r++){
        var rr=s*(.55+((t*.35+r/3)%1)*1.15);
        x.globalAlpha=.75-((t*.35+r/3)%1)*.55;
        x.beginPath();x.arc(sx,sy-s*.55,rr,0,7);x.stroke();}
      x.globalAlpha=1;x.beginPath();x.arc(sx,sy-s*1.25,s*.09,0,7);x.fill();
      x.beginPath();x.moveTo(sx,sy-s*.7);x.lineTo(sx,sy-s*1.25);x.stroke();
    }else if(id==="sentinel"){ /* Interceptor plasma blasters */
      [-1,1].forEach(function(e){
        x.beginPath();x.moveTo(sx+e*s*.55,sy+s*.15);
        x.lineTo(sx+e*s*1.25,sy-s*.25);x.stroke();
        x.beginPath();x.arc(sx+e*s*1.28,sy-s*.27,s*.1,0,7);x.fill();});
      if(active)for(var b=0;b<WEAPON_ASSET.caps.bolts;b++){
        var bp=((t*1.4+b/8)%1),bx=sx+(cx-sx)*bp,by=sy-s*.3+(ground-scale*2.5-sy)*bp;
        x.globalAlpha=1-bp;x.beginPath();x.arc(bx,by,s*.07,0,7);x.fill();}
      x.globalAlpha=1;
    }else if(id==="forge"){ /* Heavy Ordnance micro-missile pods (cap 6) */
      for(var mI=0;mI<WEAPON_ASSET.caps.missiles;mI++){
        var mx=sx+(mI%3-1)*s*.34,my=sy-s*.95-Math.floor(mI/3)*s*.3;
        x.fillRect(mx-s*.09,my-s*.13,s*.18,s*.26);
        if(active){var mp=((t*.9+mI/6)%1);
          x.globalAlpha=1-mp;x.beginPath();
          x.moveTo(mx,my);x.lineTo(mx+(cx-mx)*mp*.55,my-s*2.2*mp);x.stroke();
          x.beginPath();x.arc(mx+(cx-mx)*mp*.55,my-s*2.2*mp,s*.07,0,7);x.fill();}}
      x.globalAlpha=1;
    }else if(id==="pulse"){ /* Herald resonance beacon relay */
      var pr=s*(.42+Math.sin(t*3)*.07+w.beacon*.8);
      x.globalAlpha=.35+w.beacon*.6;
      x.beginPath();x.arc(sx,sy-s*.1,pr,0,7);x.stroke();
      x.globalAlpha=1;x.beginPath();x.arc(sx,sy-s*.1,s*.13,0,7);x.fill();
    }
    x.restore();
  });
  x.restore();
}
function drawWeapon(x,cx,ground,scale,t,qs){
  var lk=ss(.8,.97,state.p);if(lk<=.01)return;
  var forge=qs.filter(function(q){return q.l.id==="forge";})[0];
  var hx=forge.sx+scale*.9,hy=forge.sy+scale*.55;
  var w=state.weapon,sweep=w.sweep>0?Math.sin(Math.min(1,w.sweep)*Math.PI):0;
  if(w.beacon>0){var br=scale*(1.2+(1-w.beacon)*4.2);
    x.save();x.globalAlpha=w.beacon*.55;x.strokeStyle="#FFD23F";
    x.lineWidth=scale*.09;x.beginPath();x.arc(cx,ground-scale*4.6,br,0,7);x.stroke();
    x.globalAlpha=w.beacon*.28;x.fillStyle="#FF7A1A";x.beginPath();
    x.arc(cx,ground-scale*4.6,br*.55,0,7);x.fill();x.restore();
    w.beacon=Math.max(0,w.beacon-.02);}
  var ang=-.7+sweep*1.9+Math.sin(t*1.6)*.06,len=scale*2.6;
  var tx=hx+Math.cos(ang)*len,ty=hy+Math.sin(ang)*len;
  x.save();x.globalAlpha=lk;
  /* flame trail + pseudo-3D blade mesh (faceted polygons) */
  x.strokeStyle="rgba(255,90,20,.55)";x.lineWidth=scale*.34;x.lineCap="round";
  x.beginPath();x.moveTo(hx,hy);x.lineTo(tx,ty);x.stroke();
  var px=Math.cos(ang+Math.PI/2),py=Math.sin(ang+Math.PI/2);
  [[.16,"#FFD23F"],[.1,"#FF7A1A"],[.045,"#FFF3D6"]].forEach(function(f){
    x.fillStyle=f[1];x.beginPath();
    x.moveTo(hx+px*scale*f[0],hy+py*scale*f[0]);
    x.lineTo(tx,ty);x.lineTo(hx-px*scale*f[0],hy-py*scale*f[0]);
    x.closePath();x.fill();});
  /* jaguar emblem guard: rosette spots + amber eyes */
  x.fillStyle="#C99A3F";x.beginPath();x.arc(hx,hy,scale*.34,0,7);x.fill();
  x.fillStyle="#1a0d02";
  [[-.16,-.1],[.14,-.16],[0,.14],[-.2,.12],[.2,.08]].forEach(function(o){
    x.beginPath();x.arc(hx+o[0]*scale,hy+o[1]*scale,scale*.055,0,7);x.fill();});
  x.fillStyle="#FFD23F";x.shadowColor="#FF7A1A";x.shadowBlur=scale*.3;
  [-1,1].forEach(function(e){x.beginPath();
    x.arc(hx+e*scale*.12,hy-scale*.05,scale*.05,0,7);x.fill();});
  /* seer-eye pommel */
  var gx=hx-Math.cos(ang)*scale*.42,gy=hy-Math.sin(ang)*scale*.42;
  x.fillStyle="#FFD23F";x.beginPath();x.arc(gx,gy,scale*.16,0,7);x.fill();
  x.fillStyle="#E10618";x.beginPath();x.arc(gx,gy,scale*.075,0,7);x.fill();
  x.shadowBlur=0;
  /* malicious-traffic glowing sprites streaming toward Katordi */
  var now=Date.now()/1000;
  w.sprites=w.sprites.filter(function(sp){
    var age=now-sp.born,prog=Math.min(1,age*sp.v);
    var sx=(sp.x<.5?0:x.canvas.clientWidth)+ (cx-(sp.x<.5?0:x.canvas.clientWidth))*prog;
    var sy=sp.y*x.canvas.clientHeight+(ground-scale*2.4-sp.y*x.canvas.clientHeight)*prog;
    if(prog>=1||(w.sweep>0&&age>.45)){
      for(var k=0;k<6&&w.shards.length<WEAPON_ASSET.caps.shards;k++)w.shards.push({x:sx,y:sy,vx:(wrnd()-.5)*3,vy:(wrnd()-.7)*3,born:now});
      w.shattered++;return false;}
    x.fillStyle="#FF2A35";x.shadowColor="#FF2A35";x.shadowBlur=16;
    x.beginPath();x.arc(sx,sy,scale*.11,0,7);x.fill();
    x.fillStyle="#fff";x.beginPath();x.arc(sx,sy,scale*.04,0,7);x.fill();
    x.shadowBlur=0;return true;});
  /* shatter shards */
  w.shards=w.shards.filter(function(sh){
    var age=now-sh.born;if(age>.8)return false;
    x.save();x.globalAlpha=1-age/.8;x.fillStyle="#FFB3B8";
    x.translate(sh.x+sh.vx*age*scale,sh.y+sh.vy*age*scale+age*age*scale);
    x.rotate(age*7);x.fillRect(-scale*.05,-scale*.02,scale*.1,scale*.04);
    x.restore();return true;});
  if(w.sweep>0)w.sweep=Math.max(0,w.sweep-.016);if(w.sweep===0&&w.sprites.length===0)w.phase="standby";
  x.restore();
}
function draw(inst,t){
  var c=inst.canvas,x=inst.ctx;
  if(!x)return;
  var w=c.clientWidth,h=c.clientHeight;
  if(!w||!h)return;
  var dpr=Math.min(window.devicePixelRatio||1,1.5);
  if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){
    c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}
  x.setTransform(dpr,0,0,dpr,0,0);
  var bg=x.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,"#11182a");bg.addColorStop(.6,"#0b0e14");
  bg.addColorStop(1,"#070a10");
  x.fillStyle=bg;x.fillRect(0,0,w,h);
  var scale=Math.min(w/11.4,h/10.8),cx=w/2,ground=h*.96;
  x.canvas._cx=cx;
  x.strokeStyle="rgba(120,150,200,.16)";x.lineWidth=1;
  for(var gy=0;gy<=5;gy++){var yy=ground-gy*scale*1.7;
    x.beginPath();x.moveTo(0,yy);x.lineTo(w,yy);x.stroke();}
  x.strokeStyle="rgba(232,184,74,"+(.3*(1-ss(0,.5,state.p)))+")";
  x.lineWidth=1.6;x.beginPath();
  x.ellipse(cx,ground-2.7*scale,4.3*scale,1.45*scale,0,0,7);x.stroke();
  var qs=LIONS.map(function(l){
    var pp=lionPos(l);
    return {l:l,sx:cx+pp.x*scale,sy:ground-pp.y*scale,
      s:scale*.92*pp.s,m:pp.m,z:pp.depth*(1-pp.m)};});
  inst.scr=qs.map(function(q){return [q.sx,q.sy,q.s*1.5,q.l.id];});
  var lk=ss(.83,.96,state.p);
  if(lk>.01){
    x.save();x.globalAlpha=lk;
    x.strokeStyle="rgba(255,204,64,.85)";x.lineWidth=2.5;x.beginPath();
    ["sovereign","forge","pulse","sentinel","nexus"].forEach(function(id,j){
      var q=qs.filter(function(v){return v.l.id===id;})[0];
      if(j===0)x.moveTo(q.sx,q.sy);else x.lineTo(q.sx,q.sy);});
    x.stroke();
    x.font="800 "+Math.max(13,scale*.5)+"px system-ui,sans-serif";
    x.textAlign="center";x.fillStyle="#ffcc40";
    var sov=qs.filter(function(v){return v.l.id==="sovereign";})[0];
    x.fillText(fusionSnap&&fusionSnap.earned?"KATORDI":"KATORDI PREVIEW — NOT EARNED",cx,Math.max(24,sov.sy-scale*2.1));
    x.restore();
  }
  qs.slice().sort(function(a,b){return a.z-b.z;}).forEach(function(q){
    drawLion(x,q.sx,q.sy,q.s,q.l,t,q.m);});
  drawModules(x,cx,ground,scale,t,qs);
  drawWeapon(x,cx,ground,scale,t,qs);
}
function frame(ts){
  requestAnimationFrame(frame);
  if(document.hidden)return;
  var t=ts/1000,dt=state.last?Math.min(.05,t-state.last):0;
  state.last=t;
  if(state.p!==state.target){
    var step=dt/DUR;
    state.p+=Math.sign(state.target-state.p)*
      Math.min(Math.abs(state.target-state.p),step);
    sync();
  }
  instances.forEach(function(inst){
    try{draw(inst,t);}catch(e){}});
}
document.querySelectorAll("[data-lion-viewer]").forEach(function(rootEl){
  var canvas=rootEl.querySelector(".lv-canvas");
  var inst={root:rootEl,canvas:canvas,ctx:null,scr:[],
    status:rootEl.querySelector('[data-lv="status"]'),
    slider:rootEl.querySelector('[data-lv="slider"]'),
    chips:Array.prototype.slice.call(
      rootEl.querySelectorAll("[data-lv-lion]"))};
  try{inst.ctx=canvas.getContext("2d");}catch(e){inst.ctx=null;}
  if(!inst.ctx&&inst.status)
    inst.status.textContent="Native 2D viewer unavailable in this browser — lion cards above still select each Guardian.";
  var fuse=rootEl.querySelector('[data-lv="fuse"]');
  var rev=rootEl.querySelector('[data-lv="reverse"]');
  if(fuse)fuse.addEventListener("click",function(){state.target=1;sync();});
  if(rev)rev.addEventListener("click",function(){state.target=0;sync();});
  if(inst.slider)inst.slider.addEventListener("input",function(e){
    state.p=state.target=clamp(Number(e.target.value)/1000,0,1);sync();});
  inst.chips.forEach(function(chip){
    chip.addEventListener("click",function(){
      select(chip.getAttribute("data-lv-lion"),true);});});
  var drag=null;
  canvas.addEventListener("pointerdown",function(e){
    drag={x:e.clientX,y:e.clientY,moved:0};});
  canvas.addEventListener("pointermove",function(e){
    if(!drag)return;
    var dx=e.clientX-drag.x;
    drag.moved+=Math.abs(dx);drag.x=e.clientX;
    if(drag.moved>6)state.rot+=dx*.005;});
  canvas.addEventListener("pointerup",function(e){
    if(!drag)return;
    var wasDrag=drag.moved>10;drag=null;
    if(wasDrag)return;
    var r=canvas.getBoundingClientRect();
    var px=e.clientX-r.left,py=e.clientY-r.top,best=null,bd=1e18;
    inst.scr.forEach(function(q){
      var dx=px-q[0],dy=py-q[1],d=dx*dx+dy*dy;
      if(d<bd&&d<q[2]*q[2]*2.6){bd=d;best=q[3];}});
    if(best)select(best,true);
  });
  canvas.addEventListener("pointercancel",function(){drag=null;});
  instances.push(inst);
});
var start=(location.hash.match(/^#guardians\\/([a-z]+)$/)||[])[1];
if(start&&LIONS.some(function(l){return l.id===start;}))state.sel=start;
window.__lionViewer={state:state,instances:instances,
  focus:window.__lionViewerFocus};
sync();
requestAnimationFrame(frame);
})();
`
  .replace('__LION_DATA__', JSON.stringify(lions))
  .replace('__DURATION__', JSON.stringify(duration));

/* KAT emblem boot + red/black theme. The optimized emblem asset is
 * the single source; it is embedded once as a data URI so the
 * single-file mobile preview needs no sibling image. */
const emblemPath = join(root, 'website', 'kat-emblem.webp');
/* KAT-2026-047 clean-clone: kat-emblem.webp is a local binary asset
 * not tracked in git, so a clean clone crashed here (ENOENT) before
 * building anything. Asset-optional: when absent, embed a 1x1
 * transparent placeholder and warn loudly; the portal still builds
 * and boots (text/K fallback), and a build with the real asset is
 * byte-identical to before. Never silently ship the placeholder as
 * the emblem: the warning names the missing file. */
const EMBLEM_PLACEHOLDER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const emblemData = existsSync(emblemPath)
  ? 'data:image/webp;base64,' + readFileSync(emblemPath).toString('base64')
  : (console.warn('WARNING KAT-2026-047: website/kat-emblem.webp '
      + 'missing (clean clone) — building with placeholder emblem; '
      + 'restore the asset for a release build'), EMBLEM_PLACEHOLDER);
const bootHtml = `<div id="kat-boot" role="dialog" aria-modal="true" aria-labelledby="kat-boot-title" aria-describedby="kat-boot-status">
<div class="kat-boot-scan" aria-hidden="true"></div>
<div class="kat-boot-core">
<div class="kat-boot-kicker">RTBNXH · KAT FIVE GUARDIANS</div>
<button id="kat-boot-emblem" type="button" aria-label="Tap the KAT emblem to enter 8IE8IE Engine"><span aria-hidden="true"></span></button>
<h1 id="kat-boot-title">8IE8IE <b>ENGINE</b></h1>
<div class="kat-boot-prompt">TAP THE EMBLEM TO ENTER</div>
<div class="kat-boot-progress" aria-hidden="true"><i id="kat-boot-bar"></i></div>
<div id="kat-boot-status" aria-live="polite">BOOTING KAT EMBLEM…</div>
<button id="kat-boot-enter" type="button">Enter</button>
<div class="kat-boot-note">TESTNET · MAINNET NOT LIVE · GENERATED LIONS · FINAL 3D PENDING</div>
</div></div>`;
const bootCss = `
/* Boot + red/black theme (generated). */
:root{--bg:#030203;--fg:#fff5f5;--mut:#c2a7aa;--pn:#120607;--ln:#45131a;--red:#e10618;--red2:#ff2a35;--cyan:#ff5964;--gold:#c99a3f;--kat-emblem:url("${emblemData}")}
body{background:radial-gradient(900px 520px at 50% -10%,rgba(225,6,24,.20),transparent 62%),#030203}
a{color:#ff7a82}header{background:rgba(5,2,3,.96);border-bottom-color:#5c1119;box-shadow:0 8px 30px rgba(225,6,24,.12)}
.logo{color:#fff}.logo b{color:var(--red2);text-shadow:0 0 14px rgba(225,6,24,.75)}
.hstat,.kicker,.role,th,.mp-src,.ex-note,.hm-src{color:#ff5964}
nav.tabs{background:#0d0506;border-bottom-color:#6d2a31}
[role=tab]{color:#f3e3e5;background:#1a070a;border-color:#6d2a31;text-shadow:none}[role=tab][aria-selected=true]{background:#4a060d;color:#fff;border-color:#ffb3b8;box-shadow:none;text-shadow:none}
[role=tab]:focus-visible,.btn:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #ff5964;outline-offset:2px}
.hero{background:radial-gradient(650px 330px at 50% 0,rgba(225,6,24,.30),transparent),radial-gradient(500px 260px at 82% 18%,rgba(120,0,12,.24),transparent)}
h1 .c,h2 span,.part{color:#ff5964}.card{background:linear-gradient(160deg,#170708,#090304);border-color:#45131a}
.btn{border-color:#5c1a21;background:rgba(24,5,7,.72)}.btn:hover{border-color:#e10618}
.btn.hot,.hm-viewall,.fg-next{background:linear-gradient(90deg,#8f0010,#e10618 55%,#ff2a35);border-color:#ff5964;color:#fff;box-shadow:0 8px 24px rgba(225,6,24,.28)}
input,select,textarea,.mono,.out{background:#0b0304;border-color:#45131a}
.home,.fg{background:radial-gradient(720px 430px at 16% 0,rgba(225,6,24,.24),transparent),#050203;border-color:#45131a}
.hm-mark{background:var(--kat-emblem) center/cover;border:1px solid #6d1420;color:transparent;text-shadow:none}
.hm-chain,.hm-big{background:#160507;border-color:#5c1a21}.hm-chain .coin{background:radial-gradient(circle at 35% 30%,#ff5964,#a80012 62%,#4d0008)}
.hm-hero h1{background:linear-gradient(90deg,#fff,#ffb3b8 42%,#e10618);-webkit-background-clip:text;background-clip:text}
.hm-stats .n,.hm-runes-h{color:#ff2a35}.hm-checks .ck{background:#b80014}
.eco,.mp,.ex,.mp-card,.ex-card,.ex-stat{background:linear-gradient(160deg,#170708,#080304);border-color:#45131a}
.bottomnav{background:rgba(13,5,6,.98);border-top-color:#6d2a31}.bottomnav button{color:#e8d7d9;text-shadow:none}.bottomnav button[aria-current=true]{color:#fff;background:#4a060d;text-shadow:none}
.fg-subtabs button[aria-selected=true],.fg-chips button[aria-pressed=true],.fg-toggle button[aria-pressed=true]{color:#fff;background:#4a060d;border-color:#ffb3b8;text-shadow:none}
.fg-chips button[aria-pressed=true],.fg-toggle button[aria-pressed=true]{background:#2a0509}
.fg textarea.big,.fg-drop{border-color:#8f0010}.fg-radios input,.fg-inline-radio input,.fg-slider input[type=range],.lv-bar input[type=range]{accent-color:#e10618}
.lion-viewer,.insc-native{border-color:#45131a;background:#080304}.lv-bar{border-top-color:#351016}.lv-chips button{background:#160507;border-color:#45131a}
#kat-boot{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;overflow:hidden;background:radial-gradient(circle at 50% 42%,rgba(225,6,24,.34),transparent 34%),radial-gradient(circle at 50% 115%,rgba(120,0,12,.5),transparent 55%),#000;color:#fff;text-align:center;padding:24px 18px calc(24px + env(safe-area-inset-bottom));transition:opacity .55s ease,transform .55s ease,filter .55s ease}
#kat-boot::before,#kat-boot::after{content:"";position:absolute;inset:-20%;pointer-events:none;background:repeating-linear-gradient(0deg,transparent 0 3px,rgba(255,42,53,.055) 3px 4px);mix-blend-mode:screen;animation:kat-scan 5s linear infinite}
#kat-boot::after{background:linear-gradient(90deg,transparent,rgba(225,6,24,.16),transparent);transform:translateX(-70%);animation:kat-sweep 2.8s ease-in-out infinite}
.kat-boot-scan{position:absolute;left:0;right:0;height:18vh;top:-20vh;background:linear-gradient(180deg,transparent,rgba(255,42,53,.18),transparent);animation:kat-scanline 2.6s linear infinite;pointer-events:none}
.kat-boot-core{position:relative;z-index:1;display:grid;justify-items:center;gap:12px;width:min(94vw,560px)}
.kat-boot-kicker{font-size:11px;font-weight:900;letter-spacing:.34em;color:#ff8b93;text-shadow:0 0 14px rgba(225,6,24,.8)}
#kat-boot-emblem{position:relative;width:min(72vw,340px);aspect-ratio:1;border:0;border-radius:50%;padding:0;background:transparent;cursor:pointer;-webkit-tap-highlight-color:transparent;animation:kat-shake 2.9s steps(1,end) infinite,kat-pulse 1.8s ease-in-out infinite}
#kat-boot-emblem::before,#kat-boot-emblem::after,#kat-boot-emblem span{content:"";position:absolute;inset:0;border-radius:50%;background:var(--kat-emblem) center/cover no-repeat}
#kat-boot-emblem span{filter:drop-shadow(0 0 24px rgba(225,6,24,.72)) contrast(1.08);animation:kat-glitch-main 2.9s steps(1,end) infinite}
#kat-boot-emblem::before{transform:translate(-5px,0);opacity:.62;filter:hue-rotate(-18deg) saturate(2.4);clip-path:inset(12% 0 58% 0);animation:kat-rgb-a 1.45s steps(1,end) infinite}
#kat-boot-emblem::after{transform:translate(5px,0);opacity:.5;filter:hue-rotate(28deg) saturate(2);clip-path:inset(58% 0 10% 0);animation:kat-rgb-b 1.7s steps(1,end) infinite}
#kat-boot-title{margin:2px 0 0;font-size:clamp(34px,10vw,62px);letter-spacing:.08em;line-height:1;text-shadow:3px 0 rgba(225,6,24,.8),-3px 0 rgba(255,255,255,.28),0 0 28px rgba(225,6,24,.55);animation:kat-flicker 3.4s steps(1,end) infinite}
#kat-boot-title b{color:#ff2a35}.kat-boot-prompt{font-weight:900;letter-spacing:.22em;font-size:clamp(12px,3.6vw,16px);color:#fff;animation:kat-prompt 1.15s ease-in-out infinite}
.kat-boot-progress{width:min(82vw,380px);height:5px;background:#2a0509;border:1px solid #5c1119;overflow:hidden;transform:skewX(-14deg)}
#kat-boot-bar{display:block;height:100%;width:4%;background:linear-gradient(90deg,#5c000a,#e10618,#fff);box-shadow:0 0 16px #e10618;transition:width .32s ease}
#kat-boot-status{min-height:20px;font:700 12px/1.5 ui-monospace,monospace;letter-spacing:.12em;color:#ffb3b8}
#kat-boot-enter{background:transparent;border:1px solid #6d1420;color:#ffd7da;border-radius:999px;padding:8px 22px;font:inherit;font-size:13px;font-weight:800;letter-spacing:.14em;cursor:pointer}
#kat-boot-enter:hover{border-color:#ff2a35;color:#fff;box-shadow:0 0 18px rgba(225,6,24,.45)}
.kat-boot-note{font-size:10px;font-weight:800;letter-spacing:.16em;color:#9c777c}
#kat-boot.exiting{opacity:0;transform:scale(1.14);filter:brightness(2.4) contrast(1.5);pointer-events:none}
#kat-boot.exiting #kat-boot-emblem{animation:kat-explode .62s ease-in forwards}
#kat-boot[hidden]{display:none}
@keyframes kat-pulse{0%,100%{filter:drop-shadow(0 0 8px rgba(225,6,24,.45))}50%{filter:drop-shadow(0 0 34px rgba(225,6,24,.95))}}
@keyframes kat-shake{0%,86%,100%{translate:0 0}87%{translate:-4px 2px}89%{translate:5px -3px}91%{translate:-3px -2px}93%{translate:2px 3px}95%{translate:0 0}}
@keyframes kat-glitch-main{0%,88%,100%{clip-path:inset(0);transform:translate(0)}89%{clip-path:inset(18% 0 46% 0);transform:translate(6px,-2px)}91%{clip-path:inset(54% 0 12% 0);transform:translate(-7px,2px)}93%{clip-path:inset(0);transform:translate(2px,0)}}
@keyframes kat-rgb-a{0%,78%,100%{opacity:.18;transform:translate(-2px,0)}80%{opacity:.85;transform:translate(-10px,3px)}84%{opacity:.45;transform:translate(-5px,-2px)}}
@keyframes kat-rgb-b{0%,70%,100%{opacity:.14;transform:translate(2px,0)}72%{opacity:.8;transform:translate(11px,-3px)}77%{opacity:.4;transform:translate(5px,2px)}}
@keyframes kat-scan{to{transform:translateY(28px)}}@keyframes kat-sweep{0%,55%{transform:translateX(-75%)}90%,100%{transform:translateX(75%)}}
@keyframes kat-scanline{to{transform:translateY(140vh)}}@keyframes kat-prompt{50%{opacity:.42;text-shadow:0 0 18px #e10618}}
@keyframes kat-flicker{0%,91%,94%,100%{opacity:1}92%{opacity:.45}93%{opacity:.8}}
@keyframes kat-explode{0%{transform:scale(1);filter:brightness(1)}35%{transform:scale(.92) rotate(-2deg);filter:brightness(2.8)}100%{transform:scale(2.6) rotate(4deg);filter:brightness(4);opacity:0}}
@media(max-width:560px){#kat-boot-emblem{width:min(78vw,320px)}.kat-boot-core{gap:10px}}
@media(prefers-reduced-motion:reduce){#kat-boot,#kat-boot::before,#kat-boot::after,.kat-boot-scan,#kat-boot-emblem,#kat-boot-emblem::before,#kat-boot-emblem::after,#kat-boot-emblem span,#kat-boot-title,.kat-boot-prompt{animation:none!important;transition:none!important}}
`;
const bootJs = `
/* Boot: tap-to-enter only, reduced-motion instant. */
(function(){
"use strict";
var boot=document.getElementById("kat-boot");
if(!boot)return;
var emblem=document.getElementById("kat-boot-emblem");
var enter=document.getElementById("kat-boot-enter");
var status=document.getElementById("kat-boot-status");
var bar=document.getElementById("kat-boot-bar");
var reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var lines=["BOOTING KAT EMBLEM…","FORGE · SENTINEL · PULSE","NEXUS · SOVEREIGN","KATORDINALS INDEX READY","TESTNET · MAINNET NOT LIVE","GUARDIANS READY — TAP TO ENTER"];
var step=0,entered=false;
var behind=Array.prototype.slice.call(document.querySelectorAll("header,nav.tabs,main,.bottomnav,#more-menu,#faucet,#inventory,#detail-overlay,#detail-full,#kat-battle"));
behind.forEach(function(el){try{el.inert=true;}catch(e){}el.setAttribute("aria-hidden","true");});
function tick(){
  if(entered)return;
  if(status)status.textContent=lines[Math.min(step,lines.length-1)];
  if(bar)bar.style.width=Math.min(100,12+step*18)+"%";
  step++;
  if(step<lines.length)setTimeout(tick,reduced?60:430);
  else if(bar)bar.style.width="100%";
}
function reveal(){
  if(entered)return;entered=true;
  if(status)status.textContent="ENTERING 8IE8IE ENGINE…";
  if(bar)bar.style.width="100%";
  boot.classList.add("exiting");
  behind.forEach(function(el){try{el.inert=false;}catch(e){}el.removeAttribute("aria-hidden");});
  setTimeout(function(){
    boot.hidden=true;
    var first=document.querySelector("[role=tab][aria-selected=true]")||document.querySelector("main");
    if(first&&first.focus)first.focus({preventScroll:true});
  },reduced?0:640);
}
if(emblem)emblem.addEventListener("click",reveal);
if(enter)enter.addEventListener("click",reveal);
document.addEventListener("keydown",function(e){
  if(entered||boot.hidden)return;
  if(e.key==="Enter"||e.key===" "||e.key==="Spacebar"){
    e.preventDefault();reveal();
  }
});
tick();
if(emblem&&emblem.focus)emblem.focus({preventScroll:true});
window.__katBoot={reveal:reveal,get entered(){return entered;}};
})();
`;

/* Inscription / rune detail information pages.
 * Clicking an indexer tile, lion slot/collectible, or market row
 * opens an ordinals-style detail view (header, big gray title,
 * centered preview, parents, nested metadata, chain fields), and
 * its preview/content links open full-screen views. Lion entries
 * are generated from data/guardians.json; every unknown chain
 * field stays UNKNOWN/null/NOT INSCRIBED — nothing is invented. */
const lionDetailEntries = meta.metadata.map((g) => {
  const a = g.attributes;
  return {
    id: 'lion-' + g.id, kind: 'inscription',
    name: g.name.toUpperCase() + ' — inscription slot',
    art: 'lion', glyph: g.name[0].toUpperCase(),
    body: a.palette.body.hex, glow: a.palette.emissive.hex,
    status: 'NOT INSCRIBED · INSCRIPTION-READY · MODEL PENDING',
    parents: [],
    metadata: [
      ['license', 'UNKNOWN'],
      ['project', 'KAT Five Guardians'],
      ['creator', 'DeWayn Blaze — Pioneer & Creator, RTBNXH'],
      ['collection', meta.collection],
      ['slot', a.inscription.slot],
      ['inscription_id', 'null'],
      ['traits', [
        ['role', g.role], ['part', g.part],
        ['ability', a.ability.name], ['ability_id', a.ability.id],
        ['ability_description', a.ability.description],
        ['socket', a.fusion.socket],
        ['docks_to', a.fusion.docks_to.entity + ' · ' + a.fusion.docks_to.socket],
        ['dock_window', a.fusion.window.start + ' – ' + a.fusion.window.end],
        ['fusion_order', String(a.fusion.order)],
        ['body_palette', a.palette.body.hex],
        ['emissive_palette', a.palette.emissive.hex],
        ['model_status', a.model.status],
        ['model_format', 'null'], ['model_uri', 'null'], ['model_sha256', 'null'],
        ['part_budget', String(a.model.part_budget)],
        ['triangle_budget', String(a.model.triangle_budget)],
        ['rig', a.rig.template + ' · ' + a.rig.joint_count + ' joints'],
        ['sprite_sheet', a.sprites.sheet],
        ['sprite_cell_px', a.sprites.cell_px.join('×')],
      ]],
    ],
    fields: {
      id: 'null — NOT INSCRIBED', contentLength: 'UNKNOWN',
      contentType: 'UNKNOWN — model pending, no inscription content yet',
    },
    contentText: 'NOT INSCRIBED\n\n' + g.name.toUpperCase() +
      ' inscription slot: ' + a.inscription.slot +
      '\ninscription_id: null\nmodel: pending (format/uri/sha256 null)' +
      '\nrole: ' + g.role + '\npart: ' + g.part +
      '\nability: ' + a.ability.name +
      '\n\nRaw on-chain content does not exist yet. This is the ' +
      'honest slot record from data/guardians.json (schema ' +
      meta.schema_version + '), not invented chain data.',
  };
});
const cf = meta.combined_form;
const detailEntries = [
  {
    id: 'five-guardians-viewer', kind: 'inscription',
    name: 'Five Guardians viewer', art: 'guardians', glyph: '5',
    status: 'LOCAL BUILD · NOT INSCRIBED YET',
    parents: [],
    metadata: [
      ['license', 'UNKNOWN'], ['project', 'KAT Five Guardians'],
      ['creator', 'DeWayn Blaze — Pioneer & Creator, RTBNXH'],
      ['collection', meta.collection], ['build', 'Tier A standalone viewer'],
      ['traits', [['guardians', 'FORGE · SENTINEL · PULSE · NEXUS · SOVEREIGN'],
        ['combined_form', 'Katordi'], ['model', 'pending'],
        ['external_dependencies', '0'], ['inscription_id', 'null']]],
    ],
    fields: { id: 'null — NOT INSCRIBED', contentLength: '4,529 bytes',
      contentType: 'text/html' },
    contentText: 'NOT INSCRIBED — LOCAL BUILD\n\nFive Guardians Tier A ' +
      'standalone viewer\ncontent length: 4,529 bytes\ncontent type: ' +
      'text/html\nexternal dependencies: 0\ninscription_id: null\n\n' +
      'The raw HTML source is the local inscription.html build in ' +
      'this repo. It is not inscribed on KAT testnet yet. Live ' +
      'inscriptions are listed from the gateway indexer above. ' +
      'No ownership or listing is claimed for this viewer.',
  },
  {
    id: 'katordi-fusion', kind: 'inscription', name: 'Katordi fusion',
    art: 'katordi', glyph: 'K',
    status: 'COMBINED FORM · NOT INSCRIBED YET', parents: [],
    metadata: [
      ['license', 'UNKNOWN'], ['project', 'KAT Five Guardians'],
      ['creator', 'DeWayn Blaze — Pioneer & Creator, RTBNXH'],
      ['combined_form', cf.name], ['role', cf.role],
      ['formed_from', cf.formed_from.join(' · ')],
      ['states', cf.states.join(' · ')],
      ['timeline', cf.timeline.duration_s + 's · ' +
        cf.timeline.phases.map((p) => p.id).join(' → ')],
      ['sockets', cf.sockets.map((s) =>
        s.id + ': ' + s.parent + ' → ' + s.child).join(' · ')],
      ['abilities', cf.abilities.map((x) =>
        x.name + ' (' + x.source + ')').join(' · ')],
      ['emblem', cf.emblem.id + ' · ' + cf.emblem.shape + ' · ' +
        cf.emblem.color.hex + ' · anchor_xy null'],
      ['eligibility', 'required_guardians ' +
        cf.eligibility.required_guardians +
        ' · distinct_owners_required null · min_confirmations null' +
        ' · grace_period_s null (owner decisions pending)'],
      ['model', cf.model.status + ' · format/uri/sha256 null'],
      ['sprites', cf.sprites.sheet + ' · ' + cf.sprites.cell_px.join('×')],
      ['inscription_id', 'null'],
    ],
    fields: { id: 'null — NOT INSCRIBED', contentLength: 'UNKNOWN',
      contentType: 'UNKNOWN — combined form, final 3D model pending' },
    contentText: 'NOT INSCRIBED\n\nKatordi combined form record from ' +
      'data/guardians.json (schema ' + meta.schema_version + ').\n' +
      'formed_from: ' + cf.formed_from.join(', ') +
      '\nmodel: pending\ninscription_id: null\n\nRaw on-chain ' +
      'content does not exist yet.',
  },
  {
    id: 'kat-emblem', kind: 'inscription', name: 'KAT emblem',
    art: 'emblem', glyph: 'K',
    status: 'LOCAL ASSET · NOT INSCRIBED YET', parents: [],
    metadata: [['license', 'UNKNOWN'], ['project', 'KAT / RTBNXH'],
      ['creator', 'DeWayn Blaze — Pioneer & Creator, RTBNXH'],
      ['traits', [['asset', 'kat-emblem.webp (optimized local asset)'],
        ['theme', 'red / black'], ['inscription_id', 'null']]]],
    fields: { id: 'null — NOT INSCRIBED', contentLength: '12,056 bytes',
      contentType: 'image/webp' },
    contentText: 'NOT INSCRIBED — LOCAL ASSET\n\nKAT emblem optimized ' +
      'asset: kat-emblem.webp\ncontent length: 12,056 bytes\n' +
      'content type: image/webp\ninscription_id: null\n\nThe preview ' +
      'shows the emblem artwork. No on-chain content exists yet.',
  },
  ...lionDetailEntries,
];
const detailCss = `
/* Inscription / rune detail + full-screen preview/content. */
.detail-row{cursor:pointer}.detail-row:hover,.detail-row:focus-visible{outline:2px solid #e10618;outline-offset:-2px}
#detail-overlay,#detail-full{position:fixed;inset:0;z-index:9000;background:#050203;color:#eef1f8;overflow-y:auto;-webkit-overflow-scrolling:touch}
#detail-overlay[hidden],#detail-full[hidden]{display:none}
.detail-shell{max-width:900px;margin:auto;padding:14px 16px calc(34px + env(safe-area-inset-bottom))}
.detail-back{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:9px 16px;border:1px solid #5c1a21;border-radius:999px;background:#160507;color:#fff;font:inherit;font-weight:800;cursor:pointer}
.detail-back:hover{border-color:#e10618}
.detail-ix{background:#0b0304;border:1px solid #351016;border-radius:16px;padding:16px;margin-top:12px}
.detail-title{font-size:clamp(30px,8vw,52px);line-height:1.05;font-weight:900;color:#98a2ad;letter-spacing:-1.2px;margin:24px 0 16px;overflow-wrap:anywhere}
.detail-status{display:inline-block;border:1px solid rgba(255,89,100,.65);color:#ff8b93;border-radius:6px;padding:4px 9px;font-size:11px;font-weight:900;letter-spacing:.08em}
.detail-live-id{white-space:pre-wrap;margin:14px 0 0;font:700 15px/1.55 ui-monospace,Menlo,Consolas,monospace;color:#f5b83d;overflow-wrap:anywhere;word-break:break-all}
.detail-preview{display:grid;place-items:center;margin:18px auto;width:min(100%,560px);aspect-ratio:1;background:#000;border:1px solid #2b2b2b;overflow:hidden;position:relative}
.detail-art{position:absolute;inset:0}
.detail-art .ix-glyph{font-size:clamp(64px,18vw,150px)}
.detail-art .ix-bar{position:absolute;left:29%;top:11%;width:42%;height:78%}
.detail-art.emblem-art{background:var(--kat-emblem) center/cover no-repeat #000}
.detail-art canvas{position:absolute;inset:0;width:100%;height:100%}
.detail-art .detail-lion-face{position:absolute;inset:18%;width:auto;height:auto;margin:0}
.detail-art .detail-lion-face .lion-head{font-size:clamp(44px,14vw,96px)}
.detail-dl{margin:18px 0 0;font-size:17px;line-height:1.45}
.detail-dl dt{color:#98a2ad;font-weight:800;margin-top:16px}
.detail-dl dd{margin:2px 0 0 34px;color:#d7dce8;overflow-wrap:anywhere}
.detail-dl dl{margin:0}.detail-dl dl dt{margin-top:10px}.detail-dl dl dd{margin-left:34px}
.detail-link{background:none;border:0;padding:0;color:#5b8cff;font:inherit;cursor:pointer;text-decoration:none}
.detail-link:hover{text-decoration:underline} .detail-actions{display:flex;gap:12px;justify-content:center;margin:14px auto 4px;flex-wrap:wrap} .detail-action{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:10px 26px;border:2px solid #e10618;border-radius:10px;background:#160607;color:#fff;font:800 16px system-ui,sans-serif;text-decoration:none;cursor:pointer} .detail-action:hover,.detail-action:focus-visible{background:#e10618;outline:none}
.detail-parents{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.detail-parent-thumb{width:92px;height:92px;display:grid;place-items:center;background:#000;border:1px solid #2b2b2b;color:#f5b83d;font-weight:900;text-align:center;padding:8px}
.detail-none{color:#98a2ad}
#detail-full{background:#000;overflow:hidden;display:flex;flex-direction:column}
#detail-full[hidden]{display:none}
.detail-full-bar{flex:0 0 auto;display:flex;align-items:center;gap:12px;padding:calc(10px + env(safe-area-inset-top)) 14px 10px;background:rgba(0,0,0,.92);border-bottom:1px solid #351016}
.detail-full-title{font-weight:900;letter-spacing:.06em;overflow-wrap:anywhere}
.detail-full-body{flex:1 1 auto;display:grid;place-items:center;min-height:0;padding:0;background:#000}
.detail-full-art{position:relative;width:min(100vw,calc(100vh - 150px));height:min(100vw,calc(100vh - 150px));max-width:900px;max-height:900px;background:#000;overflow:hidden}
.detail-full-note{flex:0 0 auto;padding:12px 16px calc(14px + env(safe-area-inset-bottom));color:#ffb3b8;font-size:13px;font-weight:700;text-align:center;background:#000}
.detail-content{width:100%;height:100%;overflow:auto;margin:0;padding:18px;background:#050505;color:#e8ecf3;font:14px/1.65 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere;text-align:left}
.cube{background:#000;border:1px solid #00e5ff;color:#cffafe;box-shadow:14px -14px 0 -2px #06333d}.cube::before{background:#00e5ff}.cube::after{background:#06333d}.cube .range{color:#67e8f9}.cube.hot{border-color:#ff3b47;color:#ffe4e6;box-shadow:14px -14px 0 -2px #5c060e}.cube.hot::before{background:#e10618}.cube.hot::after{background:#5c060e}.cube.hot .range{color:#ff8b93}.cube.dim{background:#111;border-color:#444;color:#999;box-shadow:14px -14px 0 -2px #222}.cube.dim::before{background:#333}.cube.dim::after{background:#1c1c1c}.cube.dim .range{color:#888}
@media(max-width:560px){.detail-shell{padding-inline:10px}.detail-ix{padding:12px}.detail-dl{font-size:16px}.detail-dl dd{margin-left:22px}.detail-full-art{width:100vw;height:min(100vw,calc(100vh - 170px))}}
`;
const detailHtml = `<div id="detail-overlay" hidden role="dialog" aria-modal="true" aria-labelledby="detail-title">
<div class="detail-shell">
<button class="detail-back" id="detail-back" type="button">&#8592; Back to index</button>
<div class="detail-ix" id="detail-root"></div>
<div style="margin-top:14px"><button class="detail-back" id="detail-back-2" type="button">&#8592; Back to index</button></div>
</div></div>
<div id="detail-full" hidden role="dialog" aria-modal="true" aria-labelledby="detail-full-title">
<div class="detail-full-bar"><button class="detail-back" id="detail-full-back" type="button">&#8592; Back</button><div class="detail-full-title" id="detail-full-title"></div></div>
<div class="detail-full-body" id="detail-full-body"></div>
<div class="detail-full-note" id="detail-full-note"></div>
<div class="detail-full-bar"><button class="detail-back" id="detail-full-back-2" type="button">&#8592; Back</button></div>
</div>`;

/* Inscription/rune reveal previews (2026-12-22): single-file HTML
   renders ONLY in an iframe sandbox="allow-scripts" (no
   allow-same-origin: opaque origin, cannot touch portal DOM,
   storage, or wallet). URLs must be exact-gateway /content|/preview
   inscription URLs or nothing renders. Image/audio/video/text are
   native elements / textContent, never innerHTML. KatRune logo etch
   metadata: indexer fields when present; FORGE-prepared logo meta
   is remembered locally and labelled prepared/NOT inscribed. */
const previewJs = `
(function(){
"use strict";
function gw(){try{var g=(typeof KAT_GATEWAY!=="undefined"&&KAT_GATEWAY)||"https://gateway.8ie8ieengine.xyz";var u=new URL(g);if(u.protocol!=="https:"||/^(localhost|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.)/.test(u.hostname))return null;return u.origin;}catch(e){return null;}}
function safe(u){var o=gw();if(!o||typeof u!=="string")return null;try{var x=new URL(u);if(x.origin!==o)return null;if(!/^\\/(content|preview)\\/[0-9a-f]{64}i\\d+$/.test(x.pathname))return null;return x.href;}catch(e){return null;}}
function kind(ct){ct=String(ct||"").split(";")[0].trim().toLowerCase();
 if(ct==="text/html"||ct==="application/xhtml+xml")return"html";
 if(/^image\\//.test(ct))return"image";
 if(/^audio\\//.test(ct))return"audio";
 if(/^video\\//.test(ct))return"video";
 if(/^text\\//.test(ct)||ct==="application/json"||ct==="application/javascript")return"text";
 return"other";}
function node(o){o=o||{};var k=kind(o.ct),url=safe(o.url),prev=safe(o.preview);
 var ct0=String(o.ct||"").split(";")[0].trim().toLowerCase();
 if(k==="html"||ct0==="image/svg+xml"){if(!url&&!prev)return null;
  var f=document.createElement("iframe");
  f.setAttribute("sandbox","allow-scripts");
  f.setAttribute("referrerpolicy","no-referrer");
  f.loading="lazy";f.title=(o.name||"Inscription")+" \\u2014 sandboxed preview";
  f.style.cssText=o.thumb?"width:200%;height:200%;min-height:240px;transform:scale(.5);transform-origin:0 0;pointer-events:none;border:0;background:#000;display:block"
   :"width:100%;height:100%;min-height:320px;border:0;background:#000;display:block";
  if(url)fetch(url,{credentials:"omit",referrerPolicy:"no-referrer"})
   .then(function(r){if(!r.ok)throw new Error(r.status);return r.text();})
   .then(function(t){if(t.length>262144)throw new Error("big");
    f.src=URL.createObjectURL(new Blob([t],{type:ct0}));})
   .catch(function(){f.src=prev||url;});
  else f.src=prev;
  return f;}
 if(!url)return null;
 if(k==="image"){var im=document.createElement("img");im.src=url;
  im.alt=o.name||"Inscription content";im.loading="lazy";
  im.style.cssText="width:100%;height:100%;object-fit:contain;display:block";return im;}
 if(k==="audio"||k==="video"){var m=document.createElement(k);m.src=url;
  m.controls=!o.thumb;m.preload="metadata";if(k==="video")m.playsInline=true;
  if(o.thumb){m.muted=true;m.style.pointerEvents="none";}
  m.style.cssText="width:100%;height:100%;object-fit:contain;background:#000;display:block";return m;}
 if(k==="text"){var pre=document.createElement("pre");pre.className="detail-content";
  if(o.thumb)pre.style.cssText="position:absolute;inset:0;font-size:9px;line-height:1.45;padding:24px 8px 36px;overflow:hidden;pointer-events:none;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)";
  pre.textContent=o.thumb?"":"Loading inscription content\\u2026";
  fetch(url,{credentials:"omit",referrerPolicy:"no-referrer"})
   .then(function(r){if(!r.ok)throw new Error(r.status);return r.text();})
   .then(function(t){if(ct0==="application/json"){try{t=JSON.stringify(JSON.parse(t),null,1);}catch(e){}}
    var lim=o.thumb?1400:32768;
    pre.textContent=t.slice(0,lim)+(t.length>lim&&!o.thumb?"\\n\\u2026 truncated in viewer; open Content / Raw for all bytes":"");})
   .catch(function(){pre.textContent=o.thumb?"content UNKNOWN":"Content UNKNOWN \\u2014 gateway did not serve /content bytes. Nothing invented.";});
  return pre;}
 return null;}
function normName(n){return String(n||"").toUpperCase().replace(/[\\u2022\\s]/g,"");}
function localLogo(name){try{var all=JSON.parse(localStorage.getItem("kat-rune-logo-meta-v1")||"{}");
 var v=all[normName(name)];return v&&typeof v==="object"?v:null;}catch(e){return null;}}
function rememberLogo(name,logo){if(!name||!logo)return;
 try{var all=JSON.parse(localStorage.getItem("kat-rune-logo-meta-v1")||"{}");
  all[normName(name)]={mode:String(logo.mode||"").slice(0,16),
   contentType:String(logo.contentType||"").slice(0,80),
   bytes:typeof logo.bytes==="number"?logo.bytes:null,
   fileName:String(logo.fileName||logo.title||"").slice(0,120),
   text:String(logo.text||"").slice(0,280),prepared:!logo.inscriptionId,
   inscriptionId:/^[0-9a-f]{64}i\d+$/.test(String(logo.inscriptionId||""))?logo.inscriptionId:null};
  localStorage.setItem("kat-rune-logo-meta-v1",JSON.stringify(all));}catch(e){}}
function runeLogo(r){if(!r||typeof r!=="object")return null;
 var m=(r.etchMetadata&&typeof r.etchMetadata==="object"&&r.etchMetadata.logo)||
  (r.metadata&&typeof r.metadata==="object"&&r.metadata.logo)||r.logo||null;
 var L={};
 if(m&&typeof m==="object"){L.mode=m.mode||m.kind;L.text=m.text||m.logoText;
  L.fileName=m.fileName||m.filename||m.title;L.contentType=m.contentType;
  L.bytes=m.bytes!=null?m.bytes:m.size;L.inscriptionId=m.inscriptionId||m.id;}
 L.inscriptionId=L.inscriptionId||r.logoInscriptionId||null;
 L.contentType=L.contentType||r.logoContentType||null;
 L.text=L.text||r.logoText||null;L.fileName=L.fileName||r.logoFileName||null;
 L.bytes=L.bytes!=null?L.bytes:(r.logoBytes!=null?r.logoBytes:null);
 L.mode=L.mode||r.logoMode||(L.text?"text":L.fileName?"file":L.inscriptionId?"inscription":null);
 if(L.mode||L.text||L.fileName||L.inscriptionId){L.onChain=!!L.inscriptionId;return L;}
 var loc=localLogo(r.spacedName||r.name);
 return loc?{mode:loc.mode,text:loc.text,fileName:loc.fileName,
  contentType:loc.contentType,bytes:loc.bytes,
  inscriptionId:loc.inscriptionId||null,
  prepared:!loc.inscriptionId,onChain:!!loc.inscriptionId}:null;}
function logoLine(r){var L=runeLogo(r);if(!L)return"";
 var bits=["logo "+(L.mode||"metadata")];
 if(L.text)bits.push("\\u201c"+String(L.text).slice(0,80)+"\\u201d");
 if(L.fileName)bits.push(L.fileName);
 if(L.contentType)bits.push(L.contentType);
 if(L.bytes!=null)bits.push(L.bytes+" B");
 if(L.inscriptionId)bits.push("inscription "+L.inscriptionId);
 bits.push(L.onChain?"logo inscribed on KAT testnet":"logo NOT inscribed yet (prepared locally) \\u2014 finish in FORGE etch+logo with the same file");
 return bits.join(" \\u00b7 ");}
function logoRows(r){var L=runeLogo(r);
 if(!L)return[["logo","no logo etched \\u2014 coin/symbol shown, nothing invented"],
  ["logo_status","no logo inscription linked in indexer record"]];
 return[["logo_mode",L.mode||"UNKNOWN"],["logo_text",L.text||"UNKNOWN"],
  ["logo_file",L.fileName||"UNKNOWN"],
  ["logo_content_type",L.contentType||"UNKNOWN"],
  ["logo_bytes",L.bytes!=null?String(L.bytes):"UNKNOWN"],
  ["logo_inscription_id",L.inscriptionId||"null"],
  ["logo_status",L.onChain?"logo inscribed on KAT testnet":
   "logo NOT inscribed yet (prepared locally) \\u2014 the rune itself is etched on-chain; finish the logo in FORGE etch+logo with the same file (etcher only)"]];}
function logoTextDiv(t,thumb){var d=document.createElement("div");
 d.textContent=String(t).slice(0,280);
 d.style.cssText="display:grid;place-items:center;width:100%;height:100%;min-height:"+(thumb?"72px":"160px")+";background:#000;color:#ff5964;font:900 clamp(24px,7vw,56px) system-ui,sans-serif;text-align:center;padding:14px;box-sizing:border-box;overflow-wrap:anywhere";
 return d;}
function logoNode(r,name,thumb){var L=runeLogo(r),o=gw();
 if(L&&L.text&&L.mode==="text")return logoTextDiv(L.text,thumb);
 if(!L||!L.inscriptionId||!o)return null;
 if(!/^[0-9a-fA-F]{64}i\\d+$/.test(String(L.inscriptionId)))return null;
 var id=String(L.inscriptionId).toLowerCase(),ct=String(L.contentType||"").split(";")[0].trim().toLowerCase();
 /* Known visual file logo: render directly (image contain,
    SVG/HTML sandboxed). Text-mode logos are JSON declaration
    inscriptions {kind:"rune-logo",logoText:"..."} with no text
    field in the indexer record, and unknown types must not be
    guessed as PNG: fetch the actual bytes and render by the
    served content-type (logoText big, SVG/HTML blob iframe,
    image contain, short text big). */
 if(ct==="image/svg+xml"||ct==="text/html"||(/^image\\//.test(ct)&&ct!=="image/svg+xml")||/^audio\\//.test(ct)||/^video\\//.test(ct))
  return node({ct:ct,url:o+"/content/"+id,thumb:!!thumb,
   preview:o+"/preview/"+id,name:(name||"KatRune")+" logo"});
 var box=document.createElement("div");
 box.style.cssText="display:grid;place-items:center;width:100%;height:100%;min-height:"+(thumb?"72px":"160px")+";background:#000;color:#a3a3a3;overflow:hidden;position:relative;box-sizing:border-box";
 box.textContent="logo\u2026";
 fetch(o+"/content/"+id,{credentials:"omit",referrerPolicy:"no-referrer"})
  .then(function(resp){if(!resp.ok)throw new Error(resp.status);
   var served=String(resp.headers.get("content-type")||ct).split(";")[0].trim().toLowerCase();
   return resp.blob().then(function(b){return{ct:served,blob:b};});})
  .then(function(x){box.textContent="";
   if(x.ct==="application/json"||/^text\\//.test(x.ct)){
    return x.blob.text().then(function(t){var txt="";
     try{var j=JSON.parse(t);txt=j.logoText||j.text||j.logo||"";}catch(e){txt=t.trim();}
     box.appendChild(logoTextDiv(txt||"logo UNKNOWN",thumb));});}
   if(x.ct==="image/svg+xml"||x.ct==="text/html"){var f=document.createElement("iframe");
    f.setAttribute("sandbox","allow-scripts");f.setAttribute("referrerpolicy","no-referrer");
    f.title=(name||"KatRune")+" logo";f.src=URL.createObjectURL(x.blob);
    f.style.cssText="width:100%;height:100%;min-height:"+(thumb?"72px":"160px")+";border:0;background:#000;display:block;pointer-events:none";
    box.appendChild(f);return;}
   if(/^image\\//.test(x.ct)){var im=document.createElement("img");
    im.src=URL.createObjectURL(x.blob);im.alt=(name||"KatRune")+" logo";
    im.style.cssText="width:100%;height:100%;object-fit:contain;display:block";
    box.appendChild(im);return;}
   box.textContent=(String(name||"R").replace(/[^A-Za-z0-9]/g,"")
    .charAt(0)||"R").toUpperCase();
   box.title="Logo bytes unsupported type "+(x.ct||"unknown")+
    " \u2014 honest initial shown";})
  .catch(function(){
   box.textContent=(String(name||"R").replace(/[^A-Za-z0-9]/g,"")
    .charAt(0)||"R").toUpperCase();
   box.title="Gateway did not serve logo bytes \u2014 honest initial shown";});
 return box;}
window.__katPreview={kind:kind,node:node,safeUrl:safe,gateway:gw,
 runeLogo:runeLogo,logoLine:logoLine,logoRows:logoRows,logoNode:logoNode,
 rememberLogo:rememberLogo};
})();
`;
const detailJs = `
/* Inscription / rune detail pages — generated by
   tools/build-website.mjs. Safe DOM only (createElement +
   textContent). Routes:
   #<panel>/detail/<id>[/preview|/content]
   Back from detail returns to the index panel; back from
   preview/content returns to the detail page. */
(function(){
"use strict";
var ENTRIES=__DETAIL_DATA__;
var byId={};ENTRIES.forEach(function(e){byId[e.id]=e;});
var overlay=document.getElementById("detail-overlay");
var root=document.getElementById("detail-root");
var full=document.getElementById("detail-full");
var fullBody=document.getElementById("detail-full-body");
var fullTitle=document.getElementById("detail-full-title");
var fullNote=document.getElementById("detail-full-note");
if(!overlay||!root||!full)return;
var current=null;
function el(tag,cls,text){var n=document.createElement(tag);
  if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;}
function parseHash(){
  var m=location.hash.match(/^#(ordinals|inscriptions|runes|marketplace)\\/detail\\/([0-9a-f]{64}i\\d+|\\d+:\\d+|[a-z0-9-]+)(?:\\/(preview|content))?$/);
  return m?{panel:m[1],id:m[2],view:m[3]||"detail"}:null;
}
/* Live gateway entries (inscription <txid>i<n>, rune <height>:<tx>)
   register here from the explorer poller before navigation, so the
   same overlay shows full ID + number for live testnet records.
   Static not-inscribed slot records stay labelled as such. */
window.__katLiveDetail=function(entry){
  if(entry&&typeof entry.id==="string"&&entry.id)byId[entry.id]=entry;
};
function artNode(e,fullScreen){
  var art=el("div","detail-art");
  var ct=String(e.contentType||(e.fields&&e.fields.contentType)||"").toLowerCase();
  if(window.__katPreview){
    if(e.kind==="rune"&&e.runeRecord){
      var ln=window.__katPreview.logoNode(e.runeRecord,e.name);
      if(ln){art.appendChild(ln);return art;}}
    var pv=window.__katPreview.node({ct:ct,url:e.contentUrl,
      preview:e.previewUrl,name:e.name});
    if(pv){art.appendChild(pv);return art;}}
  if(e.img){
    var im=document.createElement("img");
    im.src=e.img;im.alt=e.name||"Inscription content";im.loading="lazy";
    im.style.cssText="width:100%;height:100%;object-fit:contain;display:block";
    art.appendChild(im);return art;
  }
  if(e.art==="emblem"){art.className+=" emblem-art";return art;}
  if(e.art==="lion"||e.art==="guardians"){
    var c=document.createElement("canvas");
    c.width=720;c.height=720;
    c.setAttribute("role","img");
    c.setAttribute("aria-label",e.name+" generated lion artwork");
    art.appendChild(c);
    var x=null;try{x=c.getContext("2d");}catch(err){x=null;}
    if(x){
      x.fillStyle="#050505";x.fillRect(0,0,720,720);
      var lions=e.art==="guardians"
        ? ENTRIES.filter(function(v){return v.art==="lion";})
        : [e];
      lions.forEach(function(l,i){
        var cx=lions.length===1?360:130+(i%3)*230;
        var cy=lions.length===1?350:(i<3?245:520);
        var r=lions.length===1?210:105;
        x.fillStyle=l.body||"#333";
        for(var k=0;k<16;k++){var a=k*Math.PI/8;
          x.beginPath();
          x.moveTo(cx+Math.cos(a)*r*.78,cy+Math.sin(a)*r*.78);
          x.lineTo(cx+Math.cos(a+.2)*r*1.22,cy+Math.sin(a+.2)*r*1.22);
          x.lineTo(cx+Math.cos(a+.4)*r*.78,cy+Math.sin(a+.4)*r*.78);
          x.closePath();x.fill();}
        x.strokeStyle=l.glow||"#f5b83d";x.lineWidth=7;
        x.beginPath();x.arc(cx,cy,r*.9,0,7);x.stroke();
        x.fillStyle="#10131b";x.beginPath();x.arc(cx,cy,r*.74,0,7);x.fill();
        x.fillStyle=l.glow||"#fff";x.textAlign="center";
        x.font="900 "+Math.round(r*.72)+"px system-ui,sans-serif";
        x.fillText(l.glyph||"?",cx,cy+r*.26);
        x.font="800 "+Math.max(17,Math.round(r*.19))+"px system-ui,sans-serif";
        x.fillStyle="#e8ecf3";
        x.fillText((l.name||"").split(" —")[0],cx,cy+r*1.34);
      });
    }
    return art;
  }
  if(e.art==="gold"){
    art.className+=" ix-gold";
    art.appendChild(el("span","ix-bar",e.bar||""));
    return art;
  }
  if(e.art==="rune"){
    art.className+=" ix-rune-tile";
    art.appendChild(el("span","ix-glyph",e.glyph||"RG"));
    return art;
  }
  var bg=el("span","ix-art "+e.art);art.appendChild(bg);
  if(e.glyph)art.appendChild(el("span","ix-glyph",e.glyph));
  return art;
}
function dlRow(dl,label,value){
  dl.appendChild(el("dt",null,label));
  var dd=el("dd");
  if(value&&typeof value==="object"&&value.nodeType)dd.appendChild(value);
  else dd.textContent=value==null?"UNKNOWN":String(value);
  dl.appendChild(dd);return dd;
}
function metadataDl(items){
  var dl=el("dl","detail-dl");
  (items||[]).forEach(function(pair){
    if(/^(preview|content|recursive)(_url|_link|Url|Link)?$/i.test(String(pair[0])))return;
    if(Array.isArray(pair[1]))dlRow(dl,pair[0],metadataDl(pair[1]));
    else dlRow(dl,pair[0],pair[1]);
  });
  return dl;
}
function headerNode(e){
  var wrap=el("div");
  var head=el("div","ix-head");
  var logo=el("div","ix-logo",e.kind==="rune"?"KATRUNES":"KATORDINALS");
  logo.appendChild(el("sup",null,"beta"));head.appendChild(logo);
  var icons=el("div","ix-icons");
  [["ordinals","KATORDINALS Indexer","▣"],["explorer","Blocks — Explorer","◇"],
   ["runes","KATRUNES","▦"],
   ["mempool","Recent — Mempool","◷"],["marketplace","Rare — Marketplace","◆"],
   ["overview","Docs — Overview","▤"]].forEach(function(t){
    var b=el("button","ix-icon",t[2]);b.type="button";
    b.setAttribute("aria-label",t[1]);b.title=t[1];
    b.addEventListener("click",function(){location.hash="#"+t[0];});
    icons.appendChild(b);
  });
  head.appendChild(icons);wrap.appendChild(head);
  var form=el("form","ix-search");
  var input=document.createElement("input");input.name="q";
  input.autocomplete="off";
  input.placeholder="Search inscription ID, Katoshi, rune, or address";
  input.setAttribute("aria-label","Search the KAT indexer");
  var go=el("button",null,"⌕");go.type="submit";
  go.setAttribute("aria-label","Search");
  var out=el("div","out");out.setAttribute("aria-live","polite");
  form.appendChild(input);form.appendChild(go);form.appendChild(out);
  form.addEventListener("submit",function(ev){
    ev.preventDefault();
    var q=input.value.trim();
    if(!q){out.textContent="Enter a value to look up.";return;}
    if(window.__katLiveSearch)window.__katLiveSearch(q,out,"Indexer");
    else out.textContent="Lookup: UNKNOWN — gateway offline. No result is invented.";
  });
  wrap.appendChild(form);
  return wrap;
}
function renderDetail(route){
  var e=byId[route.id];
  root.textContent="";
  if(!e){
    root.appendChild(headerNode({kind:"inscription"}));
    var t=el("h3","ix-title detail-title","Inscription UNKNOWN...");
    t.id="detail-title";root.appendChild(t);
    root.appendChild(el("p","ix-note",
      "Detail not in the live index yet — search above queries the gateway. No inscription, rune, owner, or chain record is invented."));
    return;
  }
  root.appendChild(headerNode(e));
  var title=el("h3","ix-title detail-title",
    (e.kind==="rune"?"KatRune ":"Inscription ")+e.name+"...");
  title.id="detail-title";root.appendChild(title);
  root.appendChild(el("span","detail-status",e.status));
  if(e.liveId){
    root.appendChild(el("p","detail-live-id",
      (e.kind==="rune"?"KatRune ID: ":"Inscription ID: ")+e.liveId+
      (e.etchingTxid?"\\nEtching txid: "+e.etchingTxid:"")));
  }
  var prev=el("div","detail-preview");
  prev.appendChild(artNode(e,false));
  prev.title="Preview — rendered view (image fits, SVG/HTML runs sandboxed)";
  prev.style.cursor="pointer";
  prev.addEventListener("click",function(){
    if(e.previewUrl&&e.previewUrl.indexOf("https://")===0)
      window.open(e.previewUrl,"_blank","noopener");
    else location.hash="#"+route.panel+"/detail/"+route.id+"/preview";});
  root.appendChild(prev);
  /* TWO buttons only (2026-12-24 lockdown): Preview = rendered,
     Content / Raw = exact raw bytes. No recursive/raw-data links. */
  var actions=el("div","detail-actions");
  [["preview",e.previewUrl,"Preview"],
   ["content",e.contentUrl,"Content / Raw"]].forEach(function(t){
    if(t[1]&&t[1].indexOf("https://")===0){
      var a=el("a","detail-action",t[2]);
      a.href=t[1];a.target="_blank";a.rel="noopener noreferrer";
      a.setAttribute("data-detail-view",t[0]);actions.appendChild(a);return;}
    var b=el("button","detail-action",t[2]);
    b.type="button";b.setAttribute("data-detail-view",t[0]);
    b.addEventListener("click",function(){
      location.hash="#"+route.panel+"/detail/"+route.id+"/"+t[0];});
    actions.appendChild(b);});
  root.appendChild(actions);
  root.appendChild(el("p","ix-note",
    "Tap artwork / logo for Preview. Preview renders it (image fits whole, SVG/HTML interactive sandboxed, audio/video/text/code readable). Content / Raw is the exact inscribed file bytes."));
  var dl=el("dl","detail-dl");
  var parents=el("div","detail-parents");
  if(e.parents&&e.parents.length){
    e.parents.forEach(function(p){
      parents.appendChild(el("span","detail-parent-thumb",p));
    });
    parents.appendChild(el("span","detail-link","all"));
  }else{
    parents.appendChild(el("span","detail-parent-thumb","—"));
    parents.appendChild(el("span","detail-none",
      "No parent inscription recorded · UNKNOWN"));
  }
  dlRow(dl,"parents",parents);
  var f=e.fields||{};
  if(f.number!=null)
    dlRow(dl,e.kind==="rune"?"rune number":"inscription number",
      "#"+f.number);
  dlRow(dl,"id",f.id||"UNKNOWN");
  if(f.etchingTxid)dlRow(dl,"etching txid",f.etchingTxid);
  if(f.mints!=null)dlRow(dl,"mints",f.mints);
  if(f.supply!=null)dlRow(dl,"supply",f.supply);
  if(f.premine!=null)dlRow(dl,"premine",f.premine);
  if(f.owner)dlRow(dl,"owner",f.owner);
  dlRow(dl,"metadata",metadataDl(e.metadata));
  dlRow(dl,"address",f.address||"UNKNOWN");
  dlRow(dl,"value",f.value||"UNKNOWN");
  dlRow(dl,"Katoshi",f.sat||"UNKNOWN");
  dlRow(dl,"Katoshi name",f.satName||"UNKNOWN");
  dlRow(dl,"content length",f.contentLength||"UNKNOWN");
  dlRow(dl,"content type",f.contentType||"UNKNOWN");
  dlRow(dl,"timestamp",f.timestamp||"UNKNOWN");
  dlRow(dl,"height",f.height||"UNKNOWN");
  dlRow(dl,"fee",f.fee||"UNKNOWN");
  dlRow(dl,"reveal transaction",f.reveal||"UNKNOWN");
  dlRow(dl,"location",f.location||"UNKNOWN");
  dlRow(dl,"output",f.output||"UNKNOWN");
  dlRow(dl,"offset",f.offset||"UNKNOWN");
  root.appendChild(dl);
}
function renderFull(route){
  var e=byId[route.id];
  fullBody.textContent="";
  if(!e){
    fullTitle.textContent="UNKNOWN";
    fullBody.appendChild(el("p","detail-none","Detail not found. Nothing invented."));
    fullNote.textContent="UNKNOWN · NOT INSCRIBED";
    return;
  }
  fullTitle.textContent=(route.view==="preview"?"Preview · ":"Content · ")+e.name;
  if(route.view==="preview"){
    var art=el("div","detail-full-art");
    art.appendChild(artNode(e,true));
    fullBody.appendChild(art);
    fullNote.textContent=e.status+" · rendered artwork preview";
  }else{
    var art2=el("div","detail-full-art");
    art2.appendChild(artNode(e,true));
    fullBody.appendChild(art2);
    var hasContent=!!(e.contentUrl||(e.runeRecord&&window.__katPreview&&window.__katPreview.runeLogo(e.runeRecord)&&window.__katPreview.runeLogo(e.runeRecord).inscriptionId));
    fullNote.textContent=e.status+(hasContent?
      " · live content from gateway /content — SVG/HTML interactive, sandboxed":
      " · no on-chain content bytes for this record yet — honest status, nothing invented");
  }
}
/* Scroll return (DeWayn 2026-12-26 22:55): opening a detail
 * or full view must not cost him his place in the list. The
 * portal scrolls inside <main id="main">, and the tab router
 * (select()) zeroes that scroll AND switches panels the
 * moment the hash becomes #<panel>/detail/<id> — so by the
 * time this router runs, the position is already gone.
 * Track his place continuously while no detail is open
 * (scroll listener + last non-detail hash), snapshot it on
 * entry, and on exit send him back to that hash (the router
 * re-selects the panel he came from) with the scroll
 * restored after the router has run. */
var savedY=null,savedBox=null,savedHash=null,savedPanel=null;
var trackY=0,trackHash="",trackPanel="";
function readPanel(){try{var ts=document.querySelectorAll('[role="tab"]');
  for(var i=0;i<ts.length;i++){
    if(ts[i].getAttribute("aria-selected")==="true")
      return ts[i].id.replace("tab-","");}}catch(e){}
  return "";}
(function(){var mb=document.getElementById("main");
  if(mb){trackY=mb.scrollTop||0;
    mb.addEventListener("scroll",function(){
      /* Tab switches ride history.replaceState (no
       * hashchange), so the selected tab is tracked from
       * the DOM while he scrolls a list; the detail hash
       * gate freezes tracking the moment a detail opens,
       * whichever order the listeners run in. */
      if(!current&&location.hash.indexOf("/detail/")<0){
        trackY=mb.scrollTop;var p=readPanel();if(p)trackPanel=p;}
    },{passive:true});}
  trackHash=location.hash||"";trackPanel=readPanel();})();
function backTarget(){
  /* Never "return" to a detail/full hash itself (deep-link
   * load straight into a detail): fall back to the panel
   * index, the long-standing behavior. A tracked hash wins
   * only when it names the same panel he was browsing
   * (keeps sub-paths like #kingdom/guardians); otherwise
   * the tracked panel itself is the return target — this
   * is what brings him back to KATLAS, whose citizens open
   * #ordinals details. */
  if(savedHash&&savedHash.length>1&&savedHash.indexOf("/detail/")<0&&
    (!savedPanel||savedHash.slice(1).split("/")[0]===savedPanel))
    return savedHash;
  if(savedPanel)return "#"+savedPanel;
  return "#"+(current?current.panel:"ordinals");}
function route(){
  var r=parseHash();var was=current;current=r;
  if(r&&!was){savedBox=document.getElementById("main");
    savedY=trackY;savedHash=trackHash;savedPanel=trackPanel;}
  if(!r){overlay.hidden=true;full.hidden=true;
    trackHash=location.hash||"";
    var rp=readPanel();if(rp)trackPanel=rp;
    if(was&&savedY!==null){var y=savedY,b=savedBox;savedY=null;savedBox=null;savedHash=null;savedPanel=null;
      var rs=function(){try{if(b)b.scrollTop=y;window.scrollTo(0,y);}catch(e){}};
      if(typeof requestAnimationFrame==="function")requestAnimationFrame(rs);
      else rs();
      if(typeof setTimeout==="function")setTimeout(rs,90);}
    return;}
  if(r.view==="detail"){
    full.hidden=true;overlay.hidden=false;
    renderDetail(r);overlay.scrollTop=0;
    var back=document.getElementById("detail-back");
    var boot=document.getElementById("kat-boot");
    if(back&&back.focus&&(!boot||boot.hidden))back.focus({preventScroll:true});
  }else{
    overlay.hidden=true;full.hidden=false;
    renderFull(r);
    var fb=document.getElementById("detail-full-back");
    var boot2=document.getElementById("kat-boot");
    if(fb&&fb.focus&&(!boot2||boot2.hidden))fb.focus({preventScroll:true});
  }
}
document.querySelectorAll("[data-detail-id]").forEach(function(card){
  function open(){
    var panelEl=card.closest?card.closest("section.panel"):null;
    var panel=panelEl?panelEl.id.replace("panel-",""):"ordinals";
    if(["ordinals","inscriptions","runes","marketplace"].indexOf(panel)<0)
      panel=card.getAttribute("data-detail-kind")==="rune"?"runes":"ordinals";
    location.hash="#"+panel+"/detail/"+card.getAttribute("data-detail-id");
  }
  card.addEventListener("click",open);
  card.addEventListener("keydown",function(ev){
    if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();open();}
  });
});
function detailGoBack(){
  location.hash=backTarget();
}
var backBtn=document.getElementById("detail-back");
if(backBtn)backBtn.addEventListener("click",detailGoBack);
var backBtn2=document.getElementById("detail-back-2");
if(backBtn2)backBtn2.addEventListener("click",detailGoBack);
function detailFullBack(){
  if(current)location.hash="#"+current.panel+"/detail/"+current.id;
  else location.hash="#ordinals/indexer";
}
var fullBack=document.getElementById("detail-full-back");
if(fullBack)fullBack.addEventListener("click",detailFullBack);
var fullBack2=document.getElementById("detail-full-back-2");
if(fullBack2)fullBack2.addEventListener("click",detailFullBack);
document.addEventListener("keydown",function(ev){
  if(ev.key!=="Escape"||!current)return;
  if(current.view==="detail")location.hash="#"+current.panel;
  else location.hash="#"+current.panel+"/detail/"+current.id;
});
window.addEventListener("hashchange",route);
window.__detailRoute=route;
window.__detailEntries=byId;
route();
})();
`
  .replace('__DETAIL_DATA__', JSON.stringify(detailEntries));


/* Locked sequence 2026-12-13 (DECISIONS-2026-12-13.md): battle-state
 * telemetry visualizer, read-only gateway polling with STALE
 * demotion, audio SVG generator. Browser mirrors of src/reflex.js,
 * src/gateway.js, src/audio-svg.js — keep behavior in sync. */
const battleCss = `
#kat-battle{position:fixed;left:8px;right:8px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:8000;max-height:42vh;overflow-y:auto;background:rgba(20,2,4,.96);border:2px solid #e8323a;border-radius:14px;color:#f4f4f6;padding:10px 12px;box-shadow:0 0 24px rgba(232,50,58,.55);font-size:13px}
#kat-battle[hidden]{display:none}
#kat-battle h2{margin:0;font-size:16px;letter-spacing:.08em;color:#ff5a63}
#kat-battle .kb-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}
#kat-battle .kb-chip{border:1px solid #7a1620;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700}
#kat-battle button{background:#2a0508;color:#f4f4f6;border:1px solid #e8323a;border-radius:8px;padding:6px 10px;font-weight:700;min-height:36px}
#kat-battle button[aria-pressed="true"]{background:#e8323a;color:#fff}
body.kat-battle-on{box-shadow:inset 0 0 0 3px #e8323a}
@media (prefers-reduced-motion:no-preference){body.kat-battle-on #kat-battle{animation:kb-pulse 1.2s ease-in-out infinite alternate}@keyframes kb-pulse{from{box-shadow:0 0 12px rgba(232,50,58,.35)}to{box-shadow:0 0 34px rgba(232,50,58,.8)}}}
.kb-status{margin-top:6px;color:#ffb3b8}
.asvg-out{white-space:pre-wrap;word-break:break-word;margin-top:10px}
.asvg-canvas{width:100%;height:auto;display:block;margin-top:10px;border:1px solid #7a1620;border-radius:10px;background:#0a0a0c}
`;
const battleHtml = `<section id="kat-battle" hidden aria-live="polite" aria-label="Katordi battle state">
<h2 id="kb-title">⚔ KATORDI BATTLE STATE</h2>
<div class="kb-status" id="kb-status">Battle telemetry visual — Guardian finality locked design, not yet active.</div>
<div class="kb-row" id="kb-chips"></div>
<div class="kb-row" role="group" aria-label="Battle visual override">
<button type="button" data-kb-mode="auto" aria-pressed="true">Auto</button>
<button type="button" data-kb-mode="on" aria-pressed="false">Battle on</button>
<button type="button" data-kb-mode="off" aria-pressed="false">Battle off</button>
</div>
<div class="kb-status">SENTINEL locked thresholds · manual override wins · telemetry visual; no difficulty/finality change from this page</div>
</section>`;
const battleJs = `
/* Battle visualizer + gateway polling + audio SVG generator.
   Telemetry visual only on this page; read-only gateway; Guardian finality locked design, NOT YET ACTIVE;
   testnet signing authorized 2026-12-17. Mirrors src/reflex.js, src/gateway.js,
   src/audio-svg.js. */
(function(){
"use strict";
var CFG={depthWarn:250,depthCritical:1500,feeWarn:10,feeCritical:50,
 exitRatio:0.7,confirmSamples:2,minDurationMs:60000,cooldownMs:120000,
 pollMs:15000,staleMs:45000};
if(window.KAT_BATTLE_CONFIG)for(var k in window.KAT_BATTLE_CONFIG)
  if(k in CFG&&typeof window.KAT_BATTLE_CONFIG[k]==="number")
    CFG[k]=window.KAT_BATTLE_CONFIG[k];
var GUARD=["FORGE","SENTINEL","PULSE","NEXUS","SOVEREIGN"];
var banner=document.getElementById("kat-battle"),
 statusEl=document.getElementById("kb-status"),
 chipsEl=document.getElementById("kb-chips");
var R={battle:false,level:"UNKNOWN",source:"none",reason:"init",since:null,
 hot:0,cooldownUntil:0,manual:null,depth:null,gateway:"UNKNOWN",
 lastOk:null};
/* Guardian trust label: SINGLE derivation from the shared genesis
   verdict (window.__katIdentity, published by the explorer gateway JS
   from genesisVerdict). No surface computes its own trust wording and
   the stale unverified-hedge wording is never emitted: verified ->
   VERIFIED - genesis matched; mismatch -> NOT VERIFIED (red via
   tone); gateway not answering -> UNREACHABLE + last verified time
   when one is known; answering but verdict pending -> RESPONDING. */
var lastVerifiedAt=null;
function trustTone(raw){
 var id=null;try{id=window.__katIdentity||null;}catch(e){}
 if(id&&id.state==="verified"){if(id.at)lastVerifiedAt=id.at;return"verified";}
 if(id&&id.state==="mismatch")return"mismatch";
 if(raw==="LIVE")return"pending";
 return"unreachable";}
function trustLabel(raw){
 var t=trustTone(raw);
 if(t==="verified")return"gateway VERIFIED — genesis matched";
 if(t==="mismatch")return"NOT VERIFIED — genesis mismatch";
 if(t==="pending")return"gateway RESPONDING — genesis check pending";
 return"gateway UNREACHABLE"+(lastVerifiedAt?" — last verified "+
  new Date(lastVerifiedAt).toLocaleTimeString():" — genesis identity check pending");}
window.__katTrustLabel=trustLabel;window.__katTrustTone=trustTone;
function render(){
 banner.hidden=!R.battle&&R.manual===null&&R.level!=="WARNING"&&R.level!=="CRITICAL";
 document.body.classList.toggle("kat-battle-on",R.battle);
 statusEl.textContent=(R.battle?"BATTLE STATE — Katordi defensive visual":
   "Battle visual standby")+" · SENTINEL "+R.level+
   (R.depth!==null?" · mempool depth "+R.depth:"")+
   " · "+((typeof window!=="undefined"&&window.__katTrustLabel)?window.__katTrustLabel(R.gateway):"gateway UNKNOWN — genesis identity check pending")+" · "+R.reason+
   " · finality locked design, not yet active";
 chipsEl.textContent="";
 GUARD.forEach(function(g){
  var c=document.createElement("span");c.className="kb-chip";
  c.textContent=g+" "+(g==="SENTINEL"?R.level:"UNKNOWN");
  chipsEl.appendChild(c);});
 document.querySelectorAll("[data-kb-mode]").forEach(function(b){
  var m=b.getAttribute("data-kb-mode");
  b.setAttribute("aria-pressed",
   (m==="auto"&&R.manual===null)||(m==="on"&&R.manual===true)||
   (m==="off"&&R.manual===false)?"true":"false");});
 window.__katBattle={battle:R.battle,level:R.level,source:R.source,
  reason:R.reason,manual:R.manual,depth:R.depth,gateway:R.gateway,
  consensusTouched:false,visualOnly:true};}
function enter(src,reason,now){if(!R.battle){R.battle=true;R.since=now;}
 R.source=src;R.reason=reason;}
function exit(src,reason,now){if(R.battle&&src==="autonomic")
  R.cooldownUntil=now+CFG.cooldownMs;
 R.battle=false;R.since=null;R.source=src;R.reason=reason;R.hot=0;}
function update(level,depth,now){
 R.level=level;if(depth!==null)R.depth=depth;
 if(R.manual!==null){render();return;}
 var hot=level==="WARNING"||level==="CRITICAL";
 if(!R.battle){R.hot=hot?R.hot+1:0;
  if(hot&&R.hot>=CFG.confirmSamples&&now>=R.cooldownUntil)
   enter("autonomic","SENTINEL "+level+" confirmed (locked thresholds)",now);
  else if(hot&&now<R.cooldownUntil)R.reason="SENTINEL "+level+" during cooldown";
 }else{
  var held=now-(R.since||now)>=CFG.minDurationMs;
  var cooled=depth!==null?depth<CFG.depthWarn*CFG.exitRatio:level==="NOMINAL";
  if(held&&cooled)exit("autonomic","mempool cooled below hysteresis exit",now);
  else R.reason=held?"battle held: hysteresis":"battle held: minimum duration";}
 render();}
function markStale(now){R.gateway=R.lastOk?"STALE":"UNKNOWN";
 if(R.manual===null&&R.battle)
  exit("autonomic","telemetry STALE/UNKNOWN; battle claim withdrawn",now);
 R.level="UNKNOWN";render();}
document.querySelectorAll("[data-kb-mode]").forEach(function(b){
 b.addEventListener("click",function(){
  var m=b.getAttribute("data-kb-mode"),now=Date.now();
  if(m==="on"){R.manual=true;enter("manual","manual override: battle visual on",now);}
  else if(m==="off"){R.manual=false;exit("manual","manual override: battle visual off",now);}
  else{R.manual=null;R.reason="manual override cleared; autonomic control resumed";}
  render();});});
/* Read-only gateway polling: operator-configured HTTPS public host only.
   KAT_GATEWAY=null => UNKNOWN, no fetch, proof data stays labeled. */
var gw=null;
try{if(typeof KAT_GATEWAY!=="undefined"&&KAT_GATEWAY){
 var u=new URL(KAT_GATEWAY);
 if(u.protocol==="https:"&&!/^(localhost|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|\\[?::1)/.test(u.hostname))
  gw=KAT_GATEWAY.replace(/\\/$/,"");}}catch(e){gw=null;}
var failures=0;
function poll(){
 if(!gw){markStale(Date.now());return;}
 fetch(gw+"/api/mempool?chain=markets",{signal:AbortSignal.timeout(8000),
  credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"})
 .then(function(r){if(!r.ok)throw new Error("http "+r.status);return r.json();})
 .then(function(d){
  var total=typeof d.total==="number"?d.total:
   typeof d.size==="number"?d.size:null;
  if(total===null)throw new Error("depth not reported");
  failures=0;R.lastOk=Date.now();R.gateway="LIVE";
  var mp=document.getElementById("mp-unconfirmed");
  if(mp)mp.textContent=String(total);
  var src=document.getElementById("mp-source");
  if(src)src.textContent="Data source: operator-configured read-only gateway — "+
   ((typeof window!=="undefined"&&window.__katIdentityLine)?
    window.__katIdentityLine():"gateway UNKNOWN — genesis identity check pending")+".";
  var feeRate=(typeof d.totalFeeSat==="number"&&typeof d.bytes==="number"&&d.bytes>0)
   ?d.totalFeeSat/d.bytes:null;
  update((total>=CFG.depthCritical||(feeRate!==null&&feeRate>=CFG.feeCritical&&total>=CFG.depthWarn))?"CRITICAL":
   (total>=CFG.depthWarn||(feeRate!==null&&feeRate>=CFG.feeWarn&&total>=CFG.depthWarn/2))?"WARNING":"NOMINAL",
   total,Date.now());
  setTimeout(poll,CFG.pollMs);})
 .catch(function(){failures++;
  if(!R.lastOk||Date.now()-R.lastOk>CFG.staleMs)markStale(Date.now());
  else render();
  setTimeout(poll,Math.min(CFG.pollMs*Math.pow(2,Math.min(failures,3)),240000));});}
render();poll();
/* Audio SVG generator behind the Forge form (src/audio-svg.js mirror).
   Local file only; inscribing goes through authorized FORGE testnet
   workflow (wallet approval, tkat1 only); 65 KB cap checked. */
var form=document.querySelector('form[data-kind="Audio SVG session inscription"]');
if(form){
 var CAP=65000,PRESETS={
  guardians:[45,48,52,57,60,57,52,48,45,48,52,55,57,55,52,50],
  pulse:[38,38,50,38,41,41,53,41,43,43,55,43,45,45,57,45],
  sovereign:[57,60,64,69,64,60,62,64,65,64,62,60,59,57,55,57]};
 var panel=document.createElement("div");
 var label=document.createElement("label");label.className="fg-field";
 var span=document.createElement("span");span.textContent="Pattern preset";
 var sel=document.createElement("select");sel.setAttribute("aria-label","Audio SVG pattern preset");
 Object.keys(PRESETS).forEach(function(p){var o=document.createElement("option");
  o.value=p;o.textContent=p;sel.appendChild(o);});
 label.appendChild(span);label.appendChild(sel);panel.appendChild(label);
 var gen=document.createElement("button");gen.type="button";gen.className="fg-next";
 gen.textContent="Generate audio SVG";panel.appendChild(gen);
 var play=document.createElement("button");play.type="button";play.className="fg-next";
 play.textContent="Preview play";play.disabled=true;panel.appendChild(play);
 var dl=document.createElement("a");dl.textContent="Download .svg";
 dl.setAttribute("download","kat-audio-session.svg");dl.hidden=true;
 panel.appendChild(dl);
 var canvas=document.createElement("canvas");canvas.width=800;canvas.height=220;
 canvas.className="asvg-canvas";canvas.hidden=true;panel.appendChild(canvas);
 var out=document.createElement("div");out.className="asvg-out";
 out.setAttribute("aria-live","polite");panel.appendChild(out);
 form.appendChild(panel);
 var current=null,dlUrl=null;
 function esc(s){return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;")
  .replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
 function notes(){return PRESETS[sel.value].map(function(m,i){
  return{m:m,s:i*0.5,d:0.45,v:i%4===0?1:0.7};});}
 gen.addEventListener("click",function(){
  var title=(form.querySelector('input[name="title"]').value||"Untitled session").slice(0,120);
  var artist=(form.querySelector('input[name="artist"]').value||"").slice(0,120);
  var file=form.querySelector('input[name="audioFile"]');
  var fileMeta=file&&file.files&&file.files[0]?
   {sourceFile:file.files[0].name.slice(0,120),sourceBytes:file.files[0].size}:{};
  var ns=notes(),meta={standard:"kat-audio-svg/1",title:title,artist:artist,
   bpm:120,waveform:"sawtooth",noteCount:ns.length,chain:"KAT",
   signing:"AUTHORIZED_TESTNET",preset:sel.value};
  for(var fk in fileMeta)meta[fk]=fileMeta[fk];
  var bars=ns.map(function(n,i){var x=40+(n.s/8)*720,h=30+((n.m-36)/60)*180;
   return '<rect x="'+x.toFixed(1)+'" y="'+(300-h).toFixed(1)+'" width="6" height="'+h.toFixed(1)+'" rx="3" fill="'+(i%5===0?"#e8323a":"#f5a623")+'"/>';}).join("");
  var data=JSON.stringify({notes:ns,bpm:120,waveform:"sawtooth"});
  var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 420" role="img" aria-label="'+esc(title)+'">'
   +"<title>"+esc(title)+(artist?" — "+esc(artist):"")+"</title>"
   +"<metadata>"+esc(JSON.stringify(meta))+"</metadata>"
   +'<rect width="800" height="420" fill="#0a0a0c"/>'
   +'<rect x="24" y="24" width="752" height="372" rx="18" fill="none" stroke="#e8323a" stroke-width="3"/>'
   +'<text x="48" y="84" font-family="system-ui,sans-serif" font-size="34" font-weight="800" fill="#f4f4f6">'+esc(title)+"</text>"
   +'<text x="48" y="118" font-family="system-ui,sans-serif" font-size="19" fill="#b9b9c4">'+esc(artist||"KAT audio SVG")+" · 120 BPM · "+ns.length+" notes · tap to play</text>"
   +bars
   +'<text x="48" y="372" font-family="system-ui,sans-serif" font-size="16" fill="#8a8a96">KAT · RTBNXH · self-contained audio SVG · testnet signing authorized via FORGE</text>'
   +"<script><![CDATA[var D="+data+";var ctx=null;"
   +"document.documentElement.addEventListener('click',function(){"
   +"if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();"
   +"if(ctx.state==='suspended')ctx.resume();"
   +"var t0=ctx.currentTime+0.05,spb=60/D.bpm;"
   +"D.notes.forEach(function(n){var o=ctx.createOscillator(),g=ctx.createGain();"
   +"o.type=D.waveform;o.frequency.value=440*Math.pow(2,(n.m-69)/12);"
   +"var t=t0+n.s*spb,d=Math.max(n.d*spb,0.05);"
   +"g.gain.setValueAtTime(0.0001,t);"
   +"g.gain.exponentialRampToValueAtTime(Math.max(n.v*0.25,0.001),t+0.02);"
   +"g.gain.exponentialRampToValueAtTime(0.0001,t+d);"
   +"o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+d+0.05);});});"
   +"]]><\\/script></svg>";
  var bytes=new Blob([svg]).size;
  current={svg:svg,notes:ns,bytes:bytes};
  if(dlUrl)URL.revokeObjectURL(dlUrl);
  dlUrl=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
  dl.href=dlUrl;dl.hidden=false;play.disabled=false;
  canvas.hidden=false;
  var c=canvas.getContext("2d");c.fillStyle="#0a0a0c";c.fillRect(0,0,800,220);
  ns.forEach(function(n,i){var x=40+(n.s/8)*720,h=20+((n.m-36)/60)*150;
   c.fillStyle=i%5===0?"#e8323a":"#f5a623";c.fillRect(x,190-h,6,h);});
  out.textContent="Generated locally: "+bytes.toLocaleString()+" bytes · 65 KB cap ("+
   CAP.toLocaleString()+" B): "+(bytes<=CAP?"WITHIN CAP":"OVER CAP — do not inscribe")+
   "\\nPreset "+sel.value+" · "+ns.length+" notes · embedded metadata · no external references"+
   (fileMeta.sourceFile?"\\nSource file name/size recorded in metadata only; audio bytes not embedded":"")+
   "\\nDownload/preview only here — inscribe via FORGE testnet signing (authorized 2026-12-17, wallet approval). Nothing broadcast yet.";
  window.__katAudioSvg={bytes:bytes,withinCap:bytes<=CAP,noteCount:ns.length};});
 play.addEventListener("click",function(){
  if(!current)return;
  var AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  var ctx=play._ctx||(play._ctx=new AC());
  if(ctx.state==="suspended")ctx.resume();
  var t0=ctx.currentTime+0.05;
  current.notes.forEach(function(n){
   var o=ctx.createOscillator(),g=ctx.createGain();
   o.type="sawtooth";o.frequency.value=440*Math.pow(2,(n.m-69)/12);
   var t=t0+n.s*0.5,d=Math.max(n.d*0.5,0.05);
   g.gain.setValueAtTime(0.0001,t);
   g.gain.exponentialRampToValueAtTime(Math.max(n.v*0.25,0.001),t+0.02);
   g.gain.exponentialRampToValueAtTime(0.0001,t+d);
   o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+d+0.05);});});
}
})();`;

/* Kingdom + Nexus Sorceress + Co-Op Formation (specs 2026-12-13):
   ministries telemetry/reporting; Guardian finality locked design, NOT YET ACTIVE; treasury design-only/stasis-locked
   unless Co-Op Sync; mirror telemetry visual. */
const kingdomCss = `
.km-card{text-align:left;color:inherit;font:inherit;cursor:pointer;width:100%}
.km-card p{margin:6px 0}
.km-status{font:700 12px ui-monospace,monospace;color:#ffb3b8}
.km-open{border-style:dashed}
.km-mirror{width:100%;height:auto;display:block;border:1px solid #5a1420;border-radius:14px;background:#050607}
.km-stasis{opacity:.45;filter:grayscale(.7)}
.km-lit{border-color:#c99a3f;box-shadow:0 0 18px rgba(201,154,63,.45)}
.km-subnav{position:sticky;top:0;z-index:6;display:flex;gap:6px;overflow-x:auto;padding:8px 0;background:var(--bg,#030203);scrollbar-width:none}
.km-subnav button{flex:1 0 auto;min-height:44px;padding:10px 14px;border-radius:999px;border:1px solid #5c1a21;background:#1a070a;color:#f3e3e5;font:inherit;font-weight:800;cursor:pointer;touch-action:manipulation;white-space:nowrap}
.km-subnav button[aria-selected="true"]{background:#4a060d;color:#fff;border-color:#e10618}
.km-subpanel[hidden]{display:none}
`;
const kingdomHtml = `<section class="panel" role="tabpanel" id="panel-kingdom" aria-labelledby="tab-kingdom" hidden>
<h2>Autonomous <span>Kingdom</span></h2>
<p class="sub">Ministries report to the King — DeWayn Blaze, Pioneer &amp; Creator. Ministries report telemetry; Guardian consensus finality is a locked design, NOT YET ACTIVE. Never treasury. Princess: reserved, inactive.</p>
<nav class="km-subnav" role="tablist" aria-label="Kingdom sections"><button type="button" role="tab" data-km-sub="ministries" aria-selected="true">Ministries</button><button type="button" role="tab" data-km-sub="guardians" aria-selected="false">Guardians</button><button type="button" role="tab" data-km-sub="katordi" aria-selected="false">Katordi</button><button type="button" role="tab" data-km-sub="command" aria-selected="false">Command</button><button type="button" role="tab" data-km-sub="armory" aria-selected="false">Armory</button><button type="button" role="tab" data-km-sub="telemetry" aria-selected="false">Telemetry</button><button type="button" role="tab" data-km-sub="fees" aria-selected="false">Fees &amp; Treasury</button></nav>
<div class="km-subpanel" id="km-sub-ministries">
<div class="grid">
<button type="button" class="card km-card" data-goto="forge" aria-label="FORGE — open forge"><h3>FORGE</h3><div class="role">ARMORER · RIGHT ARM</div><p>Etch/inscribe readiness. Node layer creates UTXOs.</p><div class="km-status" id="km-forge">STATUS: UNKNOWN</div></button>
<button type="button" class="card km-card" data-goto="mempool" aria-label="SENTINEL — open mempool"><h3>SENTINEL</h3><div class="role">WARDEN · LEFT ARM</div><p>Mempool depth/fees/anomaly telemetry; finality signer in locked design, not yet active.</p><div class="km-status" id="km-sentinel">STATUS: UNKNOWN</div></button>
<button type="button" class="card km-card" data-goto="overview" aria-label="PULSE — open overview"><h3>PULSE</h3><div class="role">HERALD · TORSO</div><p>Height, interval, tip freshness.</p><div class="km-status" id="km-pulse">STATUS: UNKNOWN</div></button>
<button type="button" class="card km-card" data-goto="ordinals" aria-label="NEXUS — open ordinals"><h3>NEXUS</h3><div class="role">SORCERESS · HIPS &amp; LEGS</div><p>Beacon of truth — state proofs. Executes nothing.</p><div class="km-status" id="km-nexus">STATUS: UNKNOWN</div></button>
<button type="button" class="card km-card" data-goto="explorer" aria-label="SOVEREIGN — open explorer"><h3>SOVEREIGN</h3><div class="role">MONARCH · HEAD</div><p>Gateway + explorer verification; reports to King.</p><div class="km-status" id="km-sovereign">STATUS: UNKNOWN</div></button>
</div>
</div>
<div class="km-subpanel" id="km-sub-guardians" hidden><!--KM-GUARDIANS-INNER--></div>
<div class="km-subpanel" id="km-sub-katordi" hidden><!--KM-KATORDI-INNER--></div>
<div class="km-subpanel" id="km-sub-command" hidden><!--KM-COMMAND-INNER--></div>
<div class="km-subpanel" id="km-sub-armory" hidden><!--KM-ARMORY-INNER--></div>
<div class="km-subpanel" id="km-sub-telemetry" hidden>
<h2>Telemetry <span>Mesh</span></h2>
<div class="mono" id="km-mesh" aria-live="polite">Gateway: connecting to live KAT testnet gateway… UNKNOWN until it answers.
Telemetry visual — Guardian finality locked design, not yet active.</div>
<h2>Nexus <span>Magic Mirror</span></h2>
<canvas class="km-mirror" id="km-mirror" width="640" height="300" role="img" aria-label="Nexus magic mirror telemetry visualization"></canvas>
<div class="mono" id="km-proof" aria-live="polite">Indexer state: UNKNOWN — connecting to gateway…</div>
<h2>Sovereign <span>Gateway Link</span></h2>
<canvas class="km-mirror" id="km-bridge" width="640" height="180" role="img" aria-label="Sovereign gateway link telemetry visualization"></canvas>
<div class="mono" id="km-bridge-status" aria-live="polite">Gateway link: UNKNOWN — connecting…</div>
</div>
<div class="km-subpanel" id="km-sub-fees" hidden>
<h2>Fees <span>&amp; Treasury</span></h2>
<p class="sub">Live fee recipient + marketplace counters from the gateway. No transfers happen here.</p>
<div class="grid">
<div class="card km-stasis" id="km-tier1"><h3>FORGE FEE RECIPIENT</h3><div class="role">LIVE FROM GATEWAY</div><p id="km-fee-recipient">UNKNOWN — connecting…</p></div>
<div class="card km-stasis" id="km-tier2"><h3>MARKETPLACE</h3><div class="role">LIVE FROM GATEWAY</div><p id="km-market-counts">UNKNOWN — connecting…</p></div>
<div class="card"><h3>CO-OP FORMATION</h3><div class="role">BACK-TO-BACK SYNC</div><p>Gateway live + indexer synced + mempool nominal = Sync; else stasis.</p><div class="km-status" id="km-sync">CO-OP SYNC: UNKNOWN</div></div>
<div class="card"><h3>FAUCET</h3><div class="role">LIVE FROM GATEWAY</div><p id="km-faucet-state">UNKNOWN — connecting…</p></div>
</div>
<p class="sub">Native UTXO only. Specs in repo.</p>
</div>
</section>`;
const kingdomJs = `
/* Kingdom telemetry mirror: same source as battle banner, so views
   never disagree. Honest UNKNOWN without a gateway; telemetry visual. */
(function(){
"use strict";
var mesh=document.getElementById("km-mesh");if(!mesh)return;
var sent=document.getElementById("km-sentinel");
function render(){
 var b=window.__katBattle||{battle:false,level:"UNKNOWN",depth:null,
  gateway:"UNKNOWN",source:"none",reason:"init"};
 var tl=(typeof window!=="undefined"&&window.__katTrustLabel)?window.__katTrustLabel(b.gateway):"gateway UNKNOWN — genesis identity check pending";
 mesh.textContent=tl.charAt(0).toUpperCase()+tl.slice(1)+
  "\\nNode stress: SENTINEL "+b.level+
  (b.depth!==null?" · mempool depth "+b.depth:" · depth UNKNOWN")+
  "\\nDefense state: "+(b.battle?"KATORDI BATTLE STATE (visual)":"standby")+
  " · source "+b.source+" · "+b.reason+
  "\\nTelemetry visual — Guardian finality locked design, not yet active.";
 if(sent){sent.textContent="STATUS: "+b.level+
  (b.depth!==null?" · depth "+b.depth:"")+" · "+tl;
  var idv=(typeof window!=="undefined"&&window.__katIdentity)||null;
  sent.style.color=(idv&&idv.state==="mismatch")?"#e8323a":"";}
 window.__katKingdom={ministries:["forge:armorer","sentinel:warden",
  "pulse:herald","nexus:sorceress","sovereign:monarch"],
  treasury:"DESIGN_ONLY",childhoodConcept:"COOP_FORMATION",
  consensusTouched:false,visualOnly:true};
 var live=window.__katLiveState||null;
 var gG=!!(live&&live.ok&&live.indexerState==="synced"&&live.height===live.indexerHeight);
 var sG=gG&&b.level!=="CRITICAL"&&!window.__katTreasurySyncBreak;
 var sync=window.__katTreasurySyncBreak?"STASIS":gG&&sG?"SYNC":(b.level==="UNKNOWN"||b.gateway!=="LIVE")?"UNKNOWN":"STASIS";
 var se=document.getElementById("km-sync");
 if(se)se.textContent="CO-OP SYNC: "+sync+" — Guardians "+(gG?"GREEN":b.level)+
  " · Indexer "+(window.__katTreasurySyncBreak?"SYNC BREAK — wallet bypass probe":sG?"SYNCED":"UNKNOWN")+
  (sync==="SYNC"?" · all ministries reporting live":" · stasis until gateway + indexer agree");
 ["km-tier1","km-tier2"].forEach(function(id){var el=document.getElementById(id);
  if(el&&el.classList){el.classList.toggle("km-stasis",sync!=="SYNC");
   el.classList.toggle("km-lit",sync==="SYNC");}});
 window.__katCoopSync={state:sync,guardiansGreen:gG,scribesGreen:sG,
  treasuryView:sync==="SYNC"?"ILLUMINATED_FOR_REVIEW":"STASIS_LOCKED",
  consensusTouched:false,visualOnly:true};
}
render();setInterval(render,2000);

/* Nexus mirror: 2D canvas, capped, reduced-motion static. */
var cv=document.getElementById("km-mirror"),pf=document.getElementById("km-proof");
var cx=cv&&cv.getContext?cv.getContext("2d"):null;
var reduced=window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches;
var P=[];for(var i=0;i<90;i++)P.push([Math.random(),Math.random(),.6+Math.random()*1.8,.2+Math.random()]);
function drawMirror(t){
 var b=window.__katBattle||{battle:false,level:"UNKNOWN",depth:null,gateway:"UNKNOWN"};
 var syncOn=window.__katCoopSync&&window.__katCoopSync.state==="SYNC";
 var m=syncOn?[45,70,1,"CO-OP SYNC"]:b.battle||b.level==="CRITICAL"?[352,90,2.2,"CRITICAL"]:
  b.level==="WARNING"?[38,60,1.4,"WARNING"]:
  b.level==="NOMINAL"?[120,36,.7,"NOMINAL"]:[174,14,.3,"UNKNOWN"];
 var unknown=b.gateway==="UNKNOWN"||b.gateway==="STALE";
 if(pf)pf.textContent="Indexer state: "+(unknown?
  "UNKNOWN — gateway offline; nothing fabricated":
  b.gateway+" — live gateway state")+
  "\\nTelemetry: "+(b.depth!==null?"depth "+b.depth:"UNKNOWN")+
  " · defense "+(b.battle?"BATTLE (visual)":m[3])+" · visualization only.";
 window.__katNexusMirror={title:"sorceress",state:m[3],particles:m[1],cap:90,
  proofs:unknown?"UNKNOWN":b.gateway,consensusTouched:false,visualOnly:true};
 if(!cx)return;
 var W=cv.width,H=cv.height,g=cx.createRadialGradient(W/2,H/2,10,W/2,H/2,W/1.6);
 g.addColorStop(0,"hsl("+m[0]+",80%,"+(m[3]==="UNKNOWN"?10:20)+"%)");
 g.addColorStop(1,"#050607");cx.fillStyle=g;cx.fillRect(0,0,W,H);
 cx.strokeStyle="hsla("+m[0]+",90%,65%,.55)";cx.lineWidth=2;
 cx.beginPath();cx.ellipse(W/2,H/2,W*.34,H*.38,0,0,7);cx.stroke();
 for(var j=0;j<m[1];j++){var q=P[j],y=((q[1]-(t||0)*.00002*m[2]*q[3])%1+1)%1;
  cx.fillStyle="hsla("+(syncOn&&j%2?187:m[0])+",95%,"+(55+q[3]*20)+"%,"+(.35+q[3]*.4)+")";
  cx.beginPath();cx.arc(q[0]*W,y*H,q[2],0,7);cx.fill();}
 cx.fillStyle="hsla("+m[0]+",95%,80%,.9)";
 cx.font="700 15px ui-monospace,monospace";cx.textAlign="center";
 cx.fillText("NEXUS · SORCERESS · "+m[3],W/2,H-14);}
function mirrorLoop(t){
 var panel=document.getElementById("panel-kingdom");
 if(!document.hidden&&panel&&!panel.hidden)drawMirror(t);
 if(!reduced&&window.requestAnimationFrame)requestAnimationFrame(mirrorLoop);}
drawMirror(0);
if(!reduced&&window.requestAnimationFrame)requestAnimationFrame(mirrorLoop);
setInterval(function(){if(reduced){drawMirror(0);drawBridge(0);}},2000);
/* Sovereign bridge visual: zero-trust, read-only. Only verified
   telemetry (window.__katBridge, set by a future verified pipeline)
   shows metrics; UNKNOWN/UNVERIFIED never parity. Gold parity,
   cyan sync (same Co-Op state as mirror). Halt = pipeline halt. */
var bcv=document.getElementById("km-bridge"),
 bs=document.getElementById("km-bridge-status");
var bx=bcv&&bcv.getContext?bcv.getContext("2d"):null;
function drawBridge(t){
 var br=window.__katBridge||{state:"UNKNOWN",metrics:null};
 var syncOn=window.__katCoopSync&&window.__katCoopSync.state==="SYNC";
 var st=br.state==="PARITY"&&syncOn?"SYNC":br.state;
 var hue=st==="SYNC"?187:st==="PARITY"?45:st==="CONGESTED"?38:
  st==="HALTED"?352:174;
 var m=st==="PARITY"||st==="SYNC"||st==="CONGESTED"?br.metrics:null;
 var lv=window.__katLiveState||null;
 if(bs)bs.textContent=lv&&lv.ok
  ?"Gateway link: LIVE · height "+lv.height+" · peers "+lv.peers+
   " · indexer "+lv.indexerState+" @ "+lv.indexerHeight+
   " · mempool "+lv.mempoolTx+" txs · poll "+lv.latencyMs+"ms\nRead-only HTTPS · no RPC · finality locked design, not yet active."
  :"Gateway link: UNKNOWN — gateway offline, metrics never fabricated.\nRead-only HTTPS · no RPC · finality locked design, not yet active.";
 window.__katSovereignBridge={state:st,hue:hue,metrics:m,cap:60,
  consensusTouched:false,visualOnly:true,writeAccess:"NONE"};
 if(!bx)return;
 var W=bcv.width,H=bcv.height,g=bx.createLinearGradient(0,0,W,0);
 g.addColorStop(0,"#050607");
 g.addColorStop(.5,"hsl("+hue+",80%,"+(m?22:10)+"%)");
 g.addColorStop(1,"#050607");bx.fillStyle=g;bx.fillRect(0,0,W,H);
 bx.strokeStyle="hsla("+hue+",90%,65%,.6)";bx.lineWidth=2;
 for(var j=0;j<3;j++){bx.beginPath();
  bx.moveTo(20,H/2+(j-1)*34);
  bx.quadraticCurveTo(W/2,H/2+(j-1)*70,W-20,H/2+(j-1)*34);bx.stroke();}
 var n=m?60:12;
 for(var i2=0;i2<n;i2++){var q=P[i2%90],
  x=((q[0]+(t||0)*.00003*(m?1:.3)*q[3])%1)*W;
  bx.fillStyle="hsla("+hue+",95%,"+(55+q[3]*20)+"%,.7)";
  bx.beginPath();bx.arc(x,H/2+Math.sin(q[0]*9+j)*40,q[2],0,7);bx.fill();}
 bx.fillStyle="hsla("+hue+",95%,80%,.9)";
 bx.font="700 15px ui-monospace,monospace";bx.textAlign="center";
 bx.fillText("SOVEREIGN · GATEWAY · "+((window.__katLiveState&&window.__katLiveState.ok)?"LIVE":"UNKNOWN"),W/2,H-12);}
drawBridge(0);
if(!reduced&&window.requestAnimationFrame)
 (function bridgeLoop(t){var panel=document.getElementById("panel-kingdom");
  if(!document.hidden&&panel&&!panel.hidden)drawBridge(t);
  requestAnimationFrame(bridgeLoop);})(0);
})();
/* Kingdom sub-tabs (Ivan declutter 2026-12-24): Command + Armory live
   here as sub-panels, one visible at a time, no doom-scroll.
   P7 (DeWayn 2026-12-26): the whole Guardians tab moved in as the
   Guardians sub-panel; its top-level tab is gone.
   Katordi move (DeWayn 2026-12-26): the whole Katordi tab moved in
   as the Katordi sub-panel the same way; its top-level tab is gone. */
(function(){
"use strict";
var subs=["ministries","guardians","katordi","command","armory","telemetry","fees"];
function show(name){
 if(subs.indexOf(name)<0)name="ministries";
 subs.forEach(function(n){
  var p=document.getElementById("km-sub-"+n);
  if(p)p.hidden=n!==name;});
 document.querySelectorAll("[data-km-sub]").forEach(function(b){
  b.setAttribute("aria-selected",
   b.getAttribute("data-km-sub")===name?"true":"false");});
 window.__katKingdomSubCurrent=name;
 var panel=document.getElementById("panel-kingdom");
 if(panel&&!panel.hidden&&history.replaceState)
  history.replaceState(null,"","#kingdom/"+name);
}
document.querySelectorAll("[data-km-sub]").forEach(function(b){
 b.addEventListener("click",function(){
  show(b.getAttribute("data-km-sub"));});});
window.__katKingdomSub=show;
})();
`;


/* Armory (approved blueprint 2026-12-14): inspect the composite
   weapon alongside the lions. Read-only measured gateway alert listener:
   schema-validated, byte/rate capped, text-only rendering. No direct
   RPC, no sockets, no secrets in the public portal — a future live
   feed arrives only via an outbound authenticated relay, never
   browser-to-node RPC. */
const armoryCss = `
.armory-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:12px 0}
.armory-card{border:1px solid #5c1119;border-radius:14px;padding:12px;background:rgba(20,4,6,.9)}
.armory-card h3{margin:0 0 4px}.armory-card p{margin:2px 0;font-size:13px;line-height:1.5}
#armory-log{white-space:pre-wrap;word-break:break-word}
.armory-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
.armory-actions button{min-height:44px;touch-action:manipulation}
#armory-threat-banner{border:2px solid #2f7d4f;background:rgba(10,40,24,.92);color:#d9ffe6;border-radius:14px;padding:14px 16px;margin:12px 0;font-weight:800;line-height:1.55}
#armory-threat-banner[data-threat="WATCH"]{border-color:#c9a227;background:rgba(52,40,4,.94);color:#fff3c4}
#armory-threat-banner[data-threat="DEFENSIVE"]{border-color:#ff801a;background:rgba(58,26,2,.96);color:#ffe3c7}
#armory-threat-banner[data-threat="FUSED"]{border-color:#e10618;background:rgba(64,4,10,.97);color:#ffd7da;box-shadow:0 0 22px rgba(225,6,24,.55)}
#armory-threat-banner[data-threat="UNKNOWN"]{border-color:#5c1119;background:rgba(20,4,6,.92);color:#ffb3b8}
#armory-threat-banner[hidden]{display:none}
`
const ARMORY_MODULE_CARDS = {
  forge: ['HEAVY ORDNANCE', 'Micro-Missile Pods', 'right-arm shoulder pods, cap 6 streaks on alert'],
  sentinel: ['INTERCEPTOR', 'Plasma Blasters', 'left-arm forearm barrels, cap 8 bolts on alert'],
  pulse: ['HERALD BEACON', 'Resonance Beacon Relay', 'torso core flare that summons the blade'],
  nexus: ['VISION', 'Resonance Sensors', 'hips/legs sensor array, cap 3 resonance rings'],
  sovereign: ['COMMAND', 'Kinetic Shield Projector', 'head crown projector; shield PASSIVE normally, ACTIVE on alert'],
};
const armoryHtml = `<section class="panel" role="tabpanel" id="panel-armory" aria-labelledby="tab-armory" hidden>
<h2>The <span>Armory</span></h2>
<p class="sub">Jaguar Blaze Blade pre-loaded in this file, bound to Katordi's right hand. Inspect the weapon alongside the Five Lions. Genesis mint: NOT MINTED — visual only, no mainnet, nothing broadcast. Alerts below watch the live testnet gateway.</p>
${viewerHtml('armory', ' id="armory-viewer"', 'lv-home', 'Armory weapon and Five Guardians lion viewer')}
<div id="armory-threat-banner" data-threat="UNKNOWN" role="alert" aria-live="assertive">⚠ UNKNOWN — connecting to live KAT testnet gateway… Telemetry visual: lions react to measured mempool / peers / indexer lag / reorg data. Guardian consensus finality is a locked design, NOT YET ACTIVE — this page never signs.</div>
<div class="armory-actions"><button type="button" class="btn" id="armory-fuse">Fuse / summon sword</button><button type="button" class="btn" id="armory-relay">Poll gateway now</button></div>
<div class="mono" id="armory-status" aria-live="polite">Armory listener: UNKNOWN — connecting · phase standby · shield passive · alerts 0 · shattered 0 · rejected 0 · rate-limited 0 · no RPC, no secrets</div>
<div class="mono" id="armory-relay-status" aria-live="polite">Gateway watch: UNKNOWN — connecting to live KAT testnet gateway…</div>
<div class="armory-grid">
<div class="armory-card"><h3>Jaguar Blaze Blade</h3><div class="role">KATORDI.RIGHT_HAND · PRE-LOADED</div><p>Jaguar emblem guard, blazing blade, seer-eye pommel. Original RTBNXH design; procedural mesh, final 3D model by DeWayn pending.</p></div>
${lions.map((l) => `<div class="armory-card"><h3 style="color:${l.glow}">${l.name}</h3><div class="role">${l.part.toUpperCase()} · ${ARMORY_MODULE_CARDS[l.id][0]}</div><p><b>${ARMORY_MODULE_CARDS[l.id][1]}</b> — ${ARMORY_MODULE_CARDS[l.id][2]}. Guardian state key: guardian.${l.id}; finality signer in locked design, NOT YET ACTIVE.</p></div>`).join('')}
<div class="armory-card"><h3>Guardian consensus finality</h3><div class="role">LOCKED DESIGN · NOT YET ACTIVE · SINGLE-OPERATOR TESTNET</div><p>The Five Guardians are consensus finality signers in the locked design: <b>4-of-5 checkpoints every 50 blocks, 50-deep</b>. Guardians can <b>NEVER mint, seize, censor, or halt</b> the chain, and finality is <b>fail-open</b> — if Guardians are offline, blocks keep flowing. <b>Not yet active live:</b> activation is pending the key ceremony and DeWayn's go. Until then no checkpoint is signed and nothing on this page signs.</p></div>
<div class="armory-card"><h3>Executive access</h3><div class="role">TELEMETRY VISUALIZE</div><p>Scopes: guardian-state:read, alert:visualize, counter-sweep:animate. Denied: treasury, signing, mainnet mint. Guardian finality: locked design, not yet active.</p></div>
<div class="armory-card"><h3>Alert listener</h3><div class="role">READ-ONLY · LIVE GATEWAY</div><p>Polls the live testnet gateway (/status + /api/mempool) every 15s. WATCH at mempool ≥5 txs, DEFENSIVE PREVIEW — NOT EARNED (shield up, banner) at ≥20 txs / surge +15 / zero peers / indexer lag &gt;2, CRITICAL at ≥50 txs or a detected reorg (tip/ancestry hash change). Each lion reads its own independent probe (FORGE creation/etch/inscribe/fee/listing/UTXO, SENTINEL mempool/fee, PULSE tip/peers/staleness, NEXUS indexer/gateway agreement/registry, SOVEREIGN presents the others); UNKNOWN never reads HEALTHY and mock/simulated data never earns health or fusion. Telemetry visual only on this page — it never signs checkpoints. Schema-validated, 512-byte cap, max 12 sprites, 6 alerts / 10s, text-only log. No RPC, no secrets.</p></div>
<div class="armory-card"><h3>Telemetry exporter</h3><div class="role">READ-ONLY · ALLOWLIST JSON</div><p>Director state machine exports authorized public state only: guardian status, weapon loadout identifiers, sanitized traffic vectors. Zero secrets, device info, or memory data. No RPC, no signing keys — ever.</p></div>
<div class="armory-card"><h3>Gateway watch</h3><div class="role">LIVE · READ-ONLY HTTPS</div><p>Exact gateway origin only (CSP connect-src). Height, peers, mempool and indexer state measured every poll; offline reads UNKNOWN and no alert is invented.</p></div>
</div>
<h2>Alert <span>Log</span></h2>
<div class="mono" id="armory-log" aria-live="polite">Shield passive. No alerts yet. Live gateway DEFENSIVE/CRITICAL telemetry fires the beacon flare, shield raise, sword summon, and counter-sweep as a VISUAL PREVIEW — NOT EARNED fusion. No simulated alerts — real measured gateway data only; offline reads UNKNOWN.</div>
</section>`;
const armoryJs = `
/* Armory controls: delegate to the shared read-only listener model
   (window.__katArmory from the lion viewer). Text-only updates. */
(function(){
"use strict";
var fuse=document.getElementById("armory-fuse");
var relayBtn=document.getElementById("armory-relay");
if(fuse)fuse.addEventListener("click",function(){
 var v=document.querySelector('#armory-viewer [data-lv="fuse"]');
 if(v)v.click();});
if(relayBtn)relayBtn.addEventListener("click",function(){
 if(window.__katGatewayPoll)window.__katGatewayPoll.poll();});
})();
`;
/* Declutter: Armory markup moves inside Kingdom sub-panel (single
   copy, same ids/handlers); no separate Armory top panel/tab. */
const armoryInner = armoryHtml
  .replace(/^<section[^>]*>/, '')
  .replace(/<\/section>$/, '');
const kingdomPanelHtml = kingdomHtml.replace(
  '<!--KM-ARMORY-INNER-->', () => armoryInner);

/* KATORDINALS WALLET portal wiring (post-freeze; 183fd3c baseline
   untouched historically). Request-only: portal never stores or
   processes keys, cannot confirm signing. Extension UI confirms.
   Portal LOCKED to KAT Testnet (kat:testnet, tkat1) only; mainnet
   (incl. mainnet-address-only) and regtest rejected before any request.
   WalletConnect is a local simulated session flow: no relay, no
   projectId, honest RELAY_NOT_CONFIGURED. Fail closed throughout. */
const walletCss = `
#kw{border:1px solid #5c1a21;border-radius:16px;background:#0d0405;padding:14px;margin:12px 0}
#kw[hidden],#kw-prompt[hidden],#kw-approve[hidden]{display:none}
#kw h3{margin:0 0 6px}#kw p{color:#c2a7aa;line-height:1.55;margin:6px 0}
.kw-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}
.kw-row .btn,.kw-row select{min-height:44px}
#kw-prompt{white-space:pre-wrap;overflow-wrap:anywhere;background:#050203;border:1px solid #45131a;border-radius:12px;padding:12px;margin-top:10px;font:13px/1.6 ui-monospace,monospace;color:#ffd7da}
#kw-status{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:10px;color:#ffb3b8;font-weight:700}
#kw-web input,#kw-web textarea{font-size:16px}#kw-web .btn{min-height:48px;touch-action:manipulation}
#kw-modal{position:fixed;inset:0;z-index:9500;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.72);padding:12px 12px calc(12px + env(safe-area-inset-bottom));touch-action:manipulation}
#kw-modal[hidden]{display:none}
.kw-modal-card{width:min(480px,100%);max-height:92vh;max-height:92dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;border:1px solid #5c1a21;border-radius:16px;background:#0d0405;padding:16px;box-shadow:0 18px 50px rgba(0,0,0,.65)}
.kw-modal-card h3{margin:0 0 6px}.kw-modal-card p{color:#c2a7aa;line-height:1.55;margin:6px 0}
.kw-choice{display:block;width:100%;min-height:56px;margin-top:10px;text-align:left}
.kw-choice[disabled]{opacity:.45}
#kw-modal-status{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:10px;color:#ffb3b8;font-weight:700}
@media(max-width:560px){.kw-row .btn{flex:1 1 42%}.kw-row select{flex:1 1 100%}}
#kw-pop{position:fixed;top:66px;right:12px;width:280px;max-width:calc(100vw - 24px);z-index:8900;background:#0f0f0f;border:1px solid #2a2a2a;border-radius:12px;padding:14px;color:#fff;box-shadow:0 18px 50px rgba(0,0,0,.65)}
#kw-pop[hidden],#kw-toast[hidden],#kw-banner[hidden],#kw-sim[hidden],#kw-pop-note[hidden]{display:none}
.kw-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#f59e0b;margin-right:7px;vertical-align:middle}
.kw-mono{font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all;font-size:12px;color:#d4d4d4}
.kw-badge{color:#f59e0b;border:1px solid #7c4a03;border-radius:999px;padding:2px 8px;font-size:10px;font-weight:800;text-transform:uppercase}
#kw-pop button{display:block;width:100%;min-height:42px;margin-top:8px;border-radius:10px;border:1px solid #2a2a2a;background:#1a1a1a;color:#fff;font:inherit;font-weight:700;cursor:pointer;text-align:left;padding:10px 12px}
#kw-pop button.kw-danger{color:#fca5a5;border-color:#7f1d1d}
.kw-pop-row{display:flex;justify-content:space-between;gap:10px;margin-top:9px;font-size:13px;color:#a3a3a3}
.kw-pop-row b{color:#fff}
#kw-pop-note{font-size:12px;color:#fbbf24;line-height:1.5}
#kw-toast{position:fixed;bottom:88px;left:50%;transform:translateX(-50%);z-index:8950;background:#1a1a1a;border:1px solid #f59e0b;color:#fff;border-radius:999px;padding:10px 18px;font-weight:700;max-width:calc(100vw - 24px);text-align:center}
#kw-testnet-banner{border:1px solid #f59e0b;background:#241a05;color:#fde68a;border-radius:999px;padding:8px 14px;margin:12px 0;font-weight:800;text-align:center}
#kw-banner{border:1px solid #f59e0b;background:#241a05;color:#fde68a;border-radius:12px;padding:12px 14px;margin:12px 0;line-height:1.55}
#kw-sim{border:1px dashed #f59e0b;border-radius:12px;padding:10px 12px;margin:12px 0;color:#fbbf24;font-size:12px}
#kw-sim button{min-height:38px;margin:6px 6px 0 0;border-radius:8px;border:1px solid #7c4a03;background:#1a1a1a;color:#fbbf24;font:inherit;font-weight:700;cursor:pointer;padding:8px 10px}
/* Persistent wallet connect (DeWayn 2026-12-17): the Connect pill
   lives in the site header, outside every tab panel, so it stays
   visible and usable on Home/FORGE/Runes/Explorer/everywhere.
   The wallet status panel is a fixed sheet above the bottom nav
   for the same reason — tab switches hide panels, never the wallet. */
header{position:relative;z-index:8700}
header .bar{flex-wrap:nowrap}
header .hm-connect{position:relative;z-index:2;flex:0 0 auto;min-width:96px;min-height:48px;padding:10px 16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:58vw;touch-action:manipulation;pointer-events:auto;-webkit-tap-highlight-color:transparent}
.hm-netstat,.hm-lightstat{font-size:12px;font-weight:800;color:#7ee2a8;white-space:nowrap;pointer-events:none}
.hm-netstat.off,.hm-lightstat.off{color:#fbbf24}
.hm-lightstat{color:#7dd3fc}
@media(max-width:700px){.hstat{display:none}.logo{font-size:12px;letter-spacing:.02em}.hm-netstat,.hm-lightstat{font-size:10px}header{padding-left:10px;padding-right:10px}header .bar{gap:8px}header .hm-connect{padding:10px 12px;max-width:46vw}}
#kw{position:fixed;left:8px;right:8px;bottom:calc(72px + env(safe-area-inset-bottom));z-index:8650;max-height:min(62vh,560px);overflow-y:auto;-webkit-overflow-scrolling:touch;margin:0;box-shadow:0 18px 50px rgba(0,0,0,.65)}
.kwo-welcome{text-align:center;padding:18px 8px 8px}.kwo-hero{width:92px;height:92px;margin:0 auto 12px;border-radius:50%;background:var(--kat-emblem) center/cover;border:2px solid #f5a623;box-shadow:0 0 0 10px rgba(245,166,35,.08),0 14px 34px rgba(0,0,0,.55)}
.kwo-welcome h4{font-size:28px;margin:4px 0}.kwo-cta{width:100%;min-height:54px;border:0;border-radius:999px;background:linear-gradient(135deg,#ffd97a,#f5a623);color:#1a1205;font:inherit;font-weight:900;cursor:pointer;transition:transform .18s ease,opacity .18s ease}.kwo-cta:active{transform:scale(.985)}.kwo-cta[disabled]{opacity:.45}
.kwo-head{display:flex;align-items:center;gap:10px}.kwo-head h4{flex:1;text-align:center;margin:8px 0;font-size:20px}.kwo-back{min-width:44px;min-height:44px;border:0;background:none;color:#f5a623;font-size:26px;cursor:pointer}
.kwo-steps{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:12px 0 16px;text-align:center;font-size:10px;color:#8a8a8a}.kwo-steps b{display:grid;place-items:center;width:30px;height:30px;margin:0 auto 4px;border-radius:50%;border:1px solid #444;background:#17171a;color:#a3a3a3;transition:all .2s ease}.kwo-steps .on{color:#fff}.kwo-steps .on b,.kwo-steps .done b{background:#f5a623;border-color:#f5a623;color:#1a1205}
.kwo-warn{border:1px solid #7c4a03;background:#1d1405;border-radius:14px;padding:12px;color:#fde68a;line-height:1.5;font-size:13px}.kwo-field{position:relative;display:block;margin:12px 0}.kwo-field input{width:100%;min-height:52px;margin-top:5px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:12px;padding:12px 48px 12px 12px;font:inherit}.kwo-eye{position:absolute;right:4px;bottom:4px;min-width:44px;min-height:44px;border:0;background:none;color:#f5a623;cursor:pointer;font-size:18px}.kwo-err{min-height:20px;color:#f87171;font-size:13px;font-weight:700}.kwo-nav{display:flex;gap:8px;position:sticky;bottom:0;padding:12px 0 2px;background:#0d0405}.kwo-nav .kwo-cta{flex:2}.kwo-secondary{flex:1;min-height:54px;border-radius:999px;border:1px solid #444;background:#17171a;color:#fff;font:inherit;font-weight:800;cursor:pointer}
.kwo-seed,.kwo-verify{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0}.kwo-chip{min-height:48px;border:1px solid #333;border-radius:12px;background:#17171a;color:#fff;padding:9px 7px;font:inherit;font-weight:800;text-align:left}.kwo-chip small{color:#f5a623;margin-right:5px}.kwo-seed:not(.revealed) .kwo-word{filter:blur(7px);user-select:none}.kwo-hold{width:100%;min-height:50px;border:1px dashed #f5a623;border-radius:999px;background:#1d1405;color:#ffd97a;font:inherit;font-weight:900;cursor:pointer;touch-action:none}.kwo-tray{min-height:112px;border:1px solid #444;border-radius:16px;padding:10px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-content:start;background:#080808}.kwo-tray:empty:before{content:"Tap words below in order";grid-column:1/-1;color:#777;text-align:center;padding:34px 0}.kwo-verify .kwo-chip{cursor:pointer;text-align:center}.kwo-verify .used{visibility:hidden}.kwo-shake{animation:kwo-shake .28s ease}@keyframes kwo-shake{25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
.kwo-addr{display:block;width:100%;min-height:76px;text-align:left;margin:10px 0;padding:14px;border:1px solid #333;border-radius:16px;background:#141417;color:#fff;font:inherit;cursor:pointer;position:relative}.kwo-addr.sel{border-color:#f5a623;box-shadow:0 0 0 1px #f5a623}.kwo-addr[disabled]{opacity:.48;cursor:not-allowed}.kwo-addr small{display:block;color:#a3a3a3;margin-top:4px;word-break:break-all}.kwo-rec{color:#22c55e;font-weight:900}.kwo-check{position:absolute;right:12px;top:10px;color:#f5a623;font-weight:900}
@media(prefers-reduced-motion:reduce){.kwo-cta,.kwo-steps b{transition:none}.kwo-shake{animation:none}}
`;
const walletBannerHtml = `<div id="kw-testnet-banner" role="note">TESTNET · KAT Testnet (kat:testnet) locked · tkat1… · no mainnet, no real funds</div>`;
/* Modal/popover/status sheet live OUTSIDE <main> tab panels (moved
   before the bottom nav at build time): a hidden panel ancestor
   would hide even fixed-position wallet UI on every other tab. */
const walletHtml = `<div id="kw-modal" hidden role="dialog" aria-modal="true" aria-labelledby="kw-modal-title">
<div class="kw-modal-card"><h3 id="kw-modal-title">Connect Wallet</h3>
<p>Choose how to connect. KAT Testnet only (tkat1…), no mainnet, no real funds. Built-in web wallet: create or import here — seed/private key stays in this browser, encrypted with your password, never transmitted. Do not reuse a mainnet seed.</p>
<button type="button" class="btn hot kw-choice" data-kw-choice="ext">Browser extension (window.cat) — keys in extension vault</button>
<button type="button" class="btn kw-choice" data-kw-choice="desktop">Desktop wallet app — approve there</button>
<div id="kw-desktop" hidden><p id="kw-desktop-status" aria-live="polite">Opening desktop wallet… approve there.</p><label style="display:block;margin:8px 0">Paste the code from the desktop app:<textarea id="kw-desktop-code" rows="3" style="width:100%;margin-top:6px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:8px;font-family:monospace;font-size:11px" placeholder="Paste desktop connect code"></textarea></label><button type="button" class="btn hot" data-kw-choice="desktop-code">Connect with code</button></div>
<button type="button" class="btn kw-choice" data-kw-choice="web">Built-in web wallet — create / import / unlock (testnet, stored encrypted in this browser)</button>
<div id="kw-web" hidden>
<p style="color:#fbbf24"><b>TESTNET ONLY.</b> Browser wallet is less safe than extension/desktop. Anyone with your seed, private key, or password + this browser storage can take the testnet coins. Never share them; RTBNXH will never ask. Clearing browser data deletes the vault — your written seed is the backup.</p>
<div id="kw-web-unlock" hidden><label style="display:block;margin:8px 0">Unlock saved web wallet<input id="kw-web-unlock-pass" type="password" autocomplete="current-password" style="width:100%;margin-top:4px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:10px"></label><div class="kw-row"><button type="button" class="btn hot" data-kw-choice="web-unlock">Unlock &amp; connect</button><button type="button" class="btn kw-danger" data-kw-choice="web-delete">Delete saved vault</button></div></div>
<div id="kw-welcome" class="kwo-welcome" hidden><div class="kwo-hero" aria-hidden="true"></div><h4>Welcome to KATORDINALS</h4><p>Your KAT testnet wallet for KATORDINALS, KATRUNES and .kat domains. Keys stay encrypted in this browser.</p><button type="button" class="kwo-cta" data-kw-choice="web-create-start">Get Started</button><p><button type="button" class="btn" data-kw-choice="web-import-start">Import existing wallet</button></p></div>
<div class="kw-row" id="kw-web-actions"><button type="button" class="btn" data-kw-choice="web-create-start">Create new wallet</button><button type="button" class="btn" data-kw-choice="web-import-start">Import seed / private key</button></div>
<div id="kw-web-create" hidden>
<div class="kwo-head"><button type="button" class="kwo-back" data-kw-onboard="back" aria-label="Back">‹</button><h4>Create new HD Wallet</h4><span style="width:44px"></span></div>
<div class="kwo-steps" id="kw-onboard-steps" aria-label="Wallet creation progress"><span data-kwo-step="1"><b>1</b>Secure</span><span data-kwo-step="2"><b>2</b>Recovery</span><span data-kwo-step="3"><b>3</b>Verify</span><span data-kwo-step="4"><b>4</b>Address</span></div>
<div data-kwo-panel="1"><div class="kwo-warn"><b>Secure this browser vault.</b> Password encrypts the seed here; it cannot recover a lost seed and is never transmitted.</div>
<label class="kwo-field">New password<input id="kw-web-create-pass" type="password" autocomplete="new-password" placeholder="At least 8 characters"><button type="button" class="kwo-eye" data-kw-eye="kw-web-create-pass" aria-label="Show or hide password">👁</button></label>
<label class="kwo-field">Confirm password<input id="kw-web-create-pass2" type="password" autocomplete="new-password" placeholder="Repeat password"><button type="button" class="kwo-eye" data-kw-eye="kw-web-create-pass2" aria-label="Show or hide confirm password">👁</button></label></div>
<div data-kwo-panel="2" hidden><div class="kwo-warn"><b>Recovery phrase — offline only.</b> Write all 12 words in order. Never screenshot, copy, photograph or share them. Anyone with them controls this testnet wallet.</div>
<div id="kw-web-phrase" class="kwo-seed" aria-label="Recovery phrase, press and hold to reveal"></div>
<button type="button" class="kwo-hold" id="kw-seed-reveal">Press and hold to reveal</button>
<label style="display:flex;gap:9px;align-items:center;min-height:48px;margin-top:8px"><input id="kw-web-backed" type="checkbox"> I wrote the seed down offline</label></div>
<div data-kwo-panel="3" hidden><p>Tap the words in the exact order you wrote them.</p><div id="kw-verify-tray" class="kwo-tray" aria-label="Selected recovery words"></div><div id="kw-verify-words" class="kwo-verify"></div><button type="button" class="btn" data-kw-onboard="verify-reset">Reset order</button></div>
<div data-kwo-panel="4" hidden><p>Choose the address type for Account 1.</p>
<button type="button" class="kwo-addr sel" data-kwo-address="taproot" aria-pressed="true"><span class="kwo-check">✓</span><b>Taproot</b> <span class="kwo-rec">Recommended</span><small>P2TR · m/86'/1'/0'/0/0 · <span id="kw-onboard-address">tkat1p…</span></small></button>
<button type="button" class="kwo-addr" disabled aria-disabled="true"><b>Native SegWit</b><small>P2WPKH · tkat1q… · Not supported in browser wallet yet — Taproot only, no silent fallback</small></button>
<label style="display:flex;gap:9px;align-items:center;min-height:48px"><input type="checkbox" disabled> Custom HD path <span style="color:#a3a3a3">— locked to audited m/86'/1'/0'/0/0 for testnet</span></label></div>
<p id="kw-onboard-error" class="kwo-err" aria-live="polite"></p>
<div class="kwo-nav"><button type="button" class="kwo-secondary" data-kw-onboard="back">Back</button><button type="button" class="kwo-cta" id="kw-onboard-next" data-kw-onboard="next">Next</button><button type="button" class="kwo-cta" id="kw-onboard-create" data-kw-choice="web-create" hidden>Create encrypted wallet &amp; connect</button></div>
</div>
<div id="kw-web-import" hidden><label style="display:block;margin:8px 0">Seed phrase (12/24 words) OR private key (64-hex / WIF)<textarea id="kw-web-secret" rows="3" autocomplete="off" spellcheck="false" style="width:100%;margin-top:4px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:10px;font-family:monospace"></textarea></label><label style="display:block;margin:8px 0">New vault password (8+ characters)<input id="kw-web-import-pass" type="password" autocomplete="new-password" style="width:100%;margin-top:4px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:10px"></label><button type="button" class="btn hot" data-kw-choice="web-import">Import encrypted &amp; connect</button></div>
</div>
<div id="kw-modal-status" aria-live="polite"></div>
<div class="kw-row"><button type="button" class="btn" data-kw-choice="close">Cancel</button></div>
</div></div>
<section id="kw" hidden aria-label="KATORDINALS WALLET connect">
<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3>KATORDINALS WALLET</h3><button type="button" class="btn" id="kw-close">Close</button></div>
<p>Extension/desktop keys stay in their vault. Built-in web wallet seed stays in this browser only, encrypted, never transmitted. Testnet only.</p>
<div class="kw-row"><label>Chain <select id="kw-chain" aria-label="Wallet chain (locked to KAT Testnet)"><option value="kat:testnet" selected>kat:testnet — KAT Testnet (locked)</option></select></label><span class="kw-badge">TESTNET</span>
<button type="button" class="btn hot" data-kw="ext">Connect extension</button>
<button type="button" class="btn" data-kw="sign">Request signature</button>
<button type="button" class="btn" data-kw="wc">WalletConnect session</button>
<button type="button" class="btn" data-kw="kill">Kill switch</button></div>
<div id="kw-prompt" hidden aria-live="polite"></div>
<div class="kw-row" id="kw-approve" hidden><button type="button" class="btn hot" data-kw="approve">Approve session</button><button type="button" class="btn" data-kw="reject">Reject</button></div>
<div id="kw-status" aria-live="polite">Wallet: UNAUTHORIZED — handshake required.</div>
</section><div id="kw-pop" hidden role="dialog" aria-label="Wallet account">
<div><b>Account</b> <span id="kw-pop-net" class="kw-badge">TESTNET · kat:testnet</span></div>
<p id="kw-pop-addr" class="kw-mono"></p>
<button type="button" data-kw-pop="portfolio">Wallet Portfolio — assets, receive, send</button>
<button type="button" data-kw-pop="copy">Copy Address</button>
<button type="button" data-kw-pop="explorer">View on Explorer</button>
<div class="kw-pop-row"><span>Balance</span><b id="kw-pop-balance">0.00000000 KAT testnet</b></div><p id="kw-pop-balance-note" style="font-size:11px;color:#a3a3a3;margin:4px 0">Starting balance — gateway not connected yet.</p>
<div class="kw-pop-row"><span>Collectibles</span><b id="kw-pop-collectibles">UNKNOWN</b></div>
<div class="kw-pop-row"><span>Tokens</span><b id="kw-pop-tokens">UNKNOWN</b></div>
<div class="kw-pop-row"><span>Connected to</span><b>8IE8IE Engine</b></div>
<button type="button" data-kw-pop="format">Switch Address Format</button>
<button type="button" data-kw-pop="verify">Verify Ownership</button>
<p id="kw-pop-note" hidden></p>
<button type="button" class="kw-danger" data-kw-pop="disconnect">Disconnect</button>
</div>
<div id="kw-banner" hidden role="alert"></div>
<div id="kw-toast" hidden aria-live="polite"></div>

`;
const webWalletJs = readFileSync(join(root, 'src', 'web-wallet.js'), 'utf8')
  .replace(/^export /gm, '');
const walletJs = `
/* KATORDINALS WALLET portal wiring: request-only, fail closed.
   Web mode is a built-in testnet signer (src/web-wallet.js):
   create/import seed or private key, encrypted localStorage vault,
   seed never transmitted, disconnect locks signer in memory. */
(function(){
"use strict";
${webWalletJs}
var CHAINS=["kat:testnet"],sessions=new Map(),pending=null,account=null,mode=null,connecting=false,webTimer=null,net="testnet",listening=false,toastTimer=null,noAuto=false,webSigner=null,webLocked=false,lastAct=Date.now(),hiddenAt=0,balanceKat=null,collectibleCount=null,runeCount=null,locked=false,
wstate=Object.freeze({state:"UNAUTHORIZED",authorized:false});
function setState(st){wstate=Object.freeze({state:st,authorized:st==="AUTHORIZED"});return wstate;}
function syncBreak(reason){window.__katTreasurySyncBreak=Object.freeze(
 {type:"NEXUS_TREASURY_SYNC_BREAK",reason:reason,treasuryView:"STASIS_LOCKED",
  consensusTouched:false});setState("UNAUTHORIZED");}
function $(id){return document.getElementById(id);}
var panel=$("kw"),statusEl=$("kw-status"),promptEl=$("kw-prompt"),
 approveRow=$("kw-approve"),chainEl=$("kw-chain"),connectBtn=$("hm-connect"),
 modal=$("kw-modal"),modalStatus=$("kw-modal-status"),pop=$("kw-pop"),
 toastEl=$("kw-toast"),bannerEl=$("kw-banner"),
 extChoice=document.querySelector?document.querySelector('[data-kw-choice="ext"]'):null;
if(!panel||!statusEl||!promptEl||!chainEl)return;
function out(m){statusEl.textContent=m;}
function trunc(a){return a&&a.length>16?a.slice(0,8)+"…"+a.slice(-4):(a||"");}
function toast(m){if(!toastEl)return;toastEl.textContent=m;toastEl.hidden=false;
 if(toastTimer)clearTimeout(toastTimer);
 toastTimer=setTimeout(function(){toastEl.hidden=true;},3600);}
function netLabel(){return "TESTNET · kat:testnet";}
function isTkat(a){return typeof a==="string"&&/^tkat1[a-z0-9]{10,}$/.test(a);}
function checkBanner(){if(!bannerEl)return;
 if(account&&(mode==="extension"||mode==="desktop")&&net&&net!=="testnet"){bannerEl.hidden=false;
  bannerEl.textContent="Network rejected: wallet is on "+(net||"unknown")+
   ", portal is locked to kat:testnet. Switch the wallet to KAT Testnet (tkat1…). Nothing was sent.";}
 else bannerEl.hidden=true;}
function hideBal(){try{return localStorage.getItem("kat_hide_balances")==="1";}catch(e){return false;}}
function balLabel(){if(hideBal()||webLocked)return "•••• KAT";return balanceKat===null?"0 KAT":balanceKat.toFixed(8).replace(/0+$/,"").replace(/\\.$/,".0")+" KAT";}
function renderPill(){checkBanner();if(!connectBtn)return;
 if(account&&(mode==="extension"||mode==="desktop"||mode==="web")){
  if(!document.createElement||!connectBtn.append){
   connectBtn.textContent=balLabel()+" · "+trunc(account)+" ▾";return;}
  connectBtn.textContent="";
  var dot=document.createElement("span");dot.className="kw-dot";
  var label=document.createElement("span");
  label.textContent=balLabel()+" · "+trunc(account)+" ▾";
  label.className="kw-mono";
  connectBtn.append(dot,label);
  connectBtn.setAttribute("aria-haspopup","true");
  var pa=$("kw-pop-addr");if(pa)pa.textContent=(hideBal()||webLocked)?"•••••••• (hidden)":account;
  var pn=$("kw-pop-net");if(pn)pn.textContent=netLabel()+(mode==="web"?" · WEB WALLET":mode==="desktop"?" · DESKTOP":" · EXTENSION");
  var pb=$("kw-pop-balance");if(pb)pb.textContent=(hideBal()||webLocked)?"•••• KAT testnet (hidden)":balanceKat===null?"0.00000000 KAT testnet":balanceKat.toFixed(8)+" KAT testnet";
  var pbn=$("kw-pop-balance-note");if(pbn)pbn.textContent=balanceKat===null?"Starting balance — gateway not connected yet.":"Live from the testnet gateway indexer.";
  var pc=$("kw-pop-collectibles");if(pc)pc.textContent=collectibleCount===null?"UNKNOWN":String(collectibleCount);
  var pt=$("kw-pop-tokens");if(pt)pt.textContent=runeCount===null?"UNKNOWN":runeCount+" rune balance(s)";
 }else{
  connectBtn.textContent=locked?"Unlock wallet":"Connect";
  if(connectBtn.setAttribute)connectBtn.setAttribute("aria-label",locked?
   "Wallet locked — unlock in the extension, then connect":
   "Connect wallet");
  if(pop)pop.hidden=true;
 }}
function clearSession(msg){locked=false;if(webSigner){try{webSigner.destroy();}catch(e){}webSigner=null;}
 account=null;mode=null;net="testnet";balanceKat=null;collectibleCount=null;runeCount=null;
 setState("UNAUTHORIZED");renderPill();if(msg)toast(msg);}
function gatewayBase(){try{var g=(typeof KAT_GATEWAY!=="undefined"&&KAT_GATEWAY)?KAT_GATEWAY:"https://gateway.8ie8ieengine.xyz";var u=new URL(g);if(u.protocol!=="https:")return null;return g.replace(/\\/$/,"");}catch(e){return "https://gateway.8ie8ieengine.xyz";}}
async function refreshBalance(){var gw=gatewayBase(),acct=account;
 if(!gw||!acct||!/^tkat1[a-z0-9]+$/.test(acct))return null;
 try{var r=await fetch(gw+"/address/"+encodeURIComponent(acct),
  {cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",
   signal:typeof AbortSignal!=="undefined"&&AbortSignal.timeout?AbortSignal.timeout(10000):undefined});
  var d=await r.json().catch(function(){return null;});
  if(!r.ok||!d||d.ok!==true||d.address!==acct)return null;
  if(account!==acct)return null;
  balanceKat=typeof d.balanceKat==="number"?d.balanceKat:null;
  collectibleCount=Number.isInteger(d.inscriptionCount)?d.inscriptionCount:null;
  runeCount=Array.isArray(d.runeBalances)?d.runeBalances.length:null;
  renderPill();return d;}catch(e){return null;}}
function onAccountsChanged(list,simulated){
 /* Built-in web wallet is the active signer: extension events must
    never flip mode or clearSession (which destroys webSigner).
    That race broke approve->sign for every web action when the
    extension was also present (2026-12-23). */
 if(mode==="web"&&!simulated)return;
 if(!Array.isArray(list)||!list.length){noAuto=true;clearSession("Wallet disconnected");
  out("Wallet disconnected. Session cleared.");return;}
 var next=list[0];
 if(!isTkat(next)){clearSession("MAINNET_REJECTED — portal is locked to KAT Testnet (tkat1…)");out("MAINNET_REJECTED — account is not a tkat1 testnet address. Session cleared, nothing sent.");return;}
 var changed=account&&next!==account;
 account=next;mode="extension";connecting=false;locked=false;setState("AUTHORIZED");renderPill();refreshBalance();
 if(changed||simulated)toast("Switched to "+trunc(next));}
function onNetworkChanged(n,simulated){
 if(mode==="web"&&!simulated)return;
 if(n!=="testnet"){var was=account;clearSession("MAINNET_REJECTED — portal locked to KAT Testnet");out("MAINNET_REJECTED — network "+String(n)+" rejected; portal is locked to kat:testnet (tkat1…)."+(was?" Session cleared.":"")+" Nothing was sent.");return;}
 net="testnet";renderPill();
 toast("Network "+netLabel());}
function attachListeners(p){if(listening||!p||typeof p.on!=="function")return;
 listening=true;
 p.on("accountsChanged",function(a){onAccountsChanged(a,false);});
 p.on("networkChanged",function(n){onNetworkChanged(n,false);});}
async function refreshNet(p){try{if(p&&typeof p.getNetwork==="function"){var n=await withTimeout(p.getNetwork(),8000);if(n!=="testnet"){onNetworkChanged(n,false);return;}net="testnet";}}catch(e){}
 renderPill();}
async function autoReconnect(){if(noAuto||connecting||account)return;var p=provider();if(!p)return;
 attachListeners(p);
 if(connectBtn&&!account)connectBtn.textContent="Checking…";
 try{var list=typeof p.getAccounts==="function"?await withTimeout(p.getAccounts(),8000):[];
  if(account||mode==="web")return;
  if(Array.isArray(list)&&list.length&&isTkat(list[0])){
   account=list[0];mode="extension";locked=false;setState("AUTHORIZED");
   await refreshNet(p);refreshBalance();
   out("Connected (request-only) — session resumed.\\nAccount: "+trunc(account));
   return;}
 }catch(e){}
 if(!account){try{var lk=await withTimeout(p.request("kat_lockStatus"),8000);
   locked=!!(lk&&lk.locked===true);if(locked)setState("LOCKED");}catch(e){}
  renderPill();}}
async function disconnectWallet(){noAuto=true;
 if(mode==="web"){clearWebTimer();clearSession("Web wallet locked");
  out("Disconnected / locked. Signer destroyed in memory; encrypted vault remains in this browser — unlock to reconnect.");return;}
 if(mode==="desktop"){deskPending=null;if(deskTimer)clearInterval(deskTimer);
  clearSession("Wallet disconnected");out("Disconnected. Desktop session cleared.");return;}
 var p=provider(),ok=false;
 try{if(p&&typeof p.disconnect==="function"){await p.disconnect();ok=true;}}catch(e){}
 clearSession("Wallet disconnected");
 out(ok?"Disconnected. Site revoked. Reconnect needs fresh approval.":
  "Disconnected here. Extension revoke failed — disconnect in extension Settings > Connected sites.");}
function showPrompt(t,approve){promptEl.textContent=t;promptEl.hidden=false;
 if(approveRow)approveRow.hidden=!approve;}
function origin(){var l=window.location;
 if(l.protocol==="https:"&&l.origin&&l.origin!=="null")return l.origin;
 if(l.protocol==="file:")return "file://local-portal";
 out("ORIGIN_REJECTED — portal origin not verified. Fail closed.");return null;}
function provider(){var ps=[window.cat,window.katordinals].filter(Boolean);
 if(ps.some(p=>!(p.isKatordinalsWallet===true&&typeof p.request==="function"))){
  syncBreak("SPOOFED_PROVIDER");return null;}
 return ps[0]||null;}
function present(){return window.__katordinalsPresent===true||
 typeof window.__katordinalsConnect==="function"||!!provider();}
function absent(){account=null;setState("UNAUTHORIZED");
 return "WALLET_UNAVAILABLE / UNAUTHORIZED — not detected. "+
  "Install or sideload KATORDINALS WALLET, reload. Fail closed.";}
function chain(){var c=chainEl.value||"kat:testnet";
 if(CHAINS.indexOf(c)<0){syncBreak("MAINNET_ATTEMPT");out("MAINNET_REJECTED — chain not allowlisted: "+String(c)+
  "\\nPortal locked to kat:testnet only. No request was sent.");return null;}
 return c;}
function errCode(e){var m=e&&typeof e.message==="string"?e.message:"";
 return /^[A-Z][A-Z0-9_]{2,60}$/.test(m)?m:"WALLET_REJECTED";}
function nonce(){var a=new Uint8Array(16);crypto.getRandomValues(a);
 return Array.from(a,b=>b.toString(16).padStart(2,"0")).join("");}
function detect(){out(provider()?"Provider detected (authorized). Request-only.":
 present()?"Extension detected — Connect extension to authorize. "+
  "Presence is not authorization.":absent());}
if(typeof window.addEventListener==="function"){
 window.addEventListener("katordinals#initialized",detect);
 window.addEventListener("katordinals#lockChanged",function(){
  noAuto=true;clearSession("Wallet locked");
  locked=true;setState("LOCKED");renderPill();
  out("WALLET_LOCKED — account cleared; tap Unlock wallet in the header, unlock in the extension, then reconnect.");});
 window.addEventListener("katordinals#initialized",function(){detect();autoReconnect();});}
function withTimeout(p,ms){return typeof setTimeout!=="function"?p:
 Promise.race([p,new Promise(function(_,rej){setTimeout(function(){
  rej(new Error("WALLET_TIMEOUT"));},ms);})]);}
function clearWebTimer(){if(webTimer)clearTimeout(webTimer);webTimer=null;}
function spoofed(){var ps=[window.cat,window.katordinals].filter(Boolean);
 return ps.some(p=>!(p.isKatordinalsWallet===true&&typeof p.request==="function"));}
function openModal(){if(!modal){panel.hidden=false;detect();return;}
 var bad=spoofed(),here=!bad&&present();
 if(bad)syncBreak("SPOOFED_PROVIDER");
 if(extChoice)extChoice.disabled=!here;
 if(modalStatus)modalStatus.textContent=bad?
  "SPOOFED_PROVIDER / UNAUTHORIZED — window.cat failed verification. Extension option disabled, fail closed.":
  locked&&here?"Wallet is LOCKED — tap Browser extension below, unlock in the extension popup, then approve. This Connect button stays in the header on every tab.":
  here?"Extension detected (window.cat). Presence is not authorization.":
  "Not detected. Install or sideload, then reload — or use web wallet.";
 modal.hidden=false;
 var first=document.querySelector?document.querySelector('[data-kw-choice="web"]'):null;
 try{if(here&&extChoice)extChoice.focus({preventScroll:true});
 else if(first)first.focus({preventScroll:true});}catch(e){}}
function closeModal(){clearWebDraft();var wc2=$("kw-web-create");if(wc2)wc2.hidden=true;if(modal)modal.hidden=true;
 if(connectBtn&&connectBtn.focus)connectBtn.focus();}

var deskPending=null,deskTimer=null;
function b64urlDecode(t){t=t.replace(/-/g,"+").replace(/_/g,"/");while(t.length%4)t+="=";return atob(t);}
function applyDesktopResult(r){
 if(!deskPending||!r||r.v!==1||r.type!=="katordinals-desktop-connect")throw new Error("DESKTOP_BAD_CODE");
 if(r.origin!==deskPending.origin||r.nonce!==deskPending.nonce||r.chain!==deskPending.chain)throw new Error("DESKTOP_MISMATCH");
 if(!(r.exp>Date.now())||r.exp!==deskPending.exp)throw new Error("DESKTOP_EXPIRED");
 if(!isTkat(r.account))throw new Error("DESKTOP_BAD_ACCOUNT");
 if(r.network!=="testnet"||r.chain!=="kat:testnet")throw new Error("DESKTOP_BAD_NETWORK");
 account=r.account;mode="desktop";locked=false;net=r.network;setState("AUTHORIZED");
 deskPending=null;if(deskTimer)clearInterval(deskTimer);
 closeModal();panel.hidden=false;renderPill();refreshBalance();
 out("Connected via desktop wallet on "+r.chain+"\\nAccount: "+trunc(account)+"\\nOrigin: "+r.origin+"\\nBalance: 0 KAT testnet (starting, gateway not connected).");
 toast("Connected "+trunc(account));}
function chooseDesktop(){noAuto=false;var c=chain(),o=origin();if(!c||!o)return;
 if(o!=="https://8ie8ieengine.xyz"&&o!=="https://rtbnxh.github.io"){
  var ms=$("kw-modal-status");if(ms)ms.textContent="Desktop connect only from 8ie8ieengine.xyz or rtbnxh.github.io — fail closed.";return;}
 clearWebTimer();
 deskPending={origin:o,nonce:nonce(),chain:c,exp:Date.now()+300000};
 var box=$("kw-desktop");if(box)box.hidden=false;
 var st=$("kw-desktop-status");if(st)st.textContent="Opening desktop wallet… approve there, keep it open. Waiting for callback (5 min).";
 var link="katordinals://connect?origin="+encodeURIComponent(o)+"&nonce="+deskPending.nonce+"&chain="+encodeURIComponent(c)+"&exp="+deskPending.exp;
 try{window.location.href=link;}catch(e){}
 if(deskTimer)clearInterval(deskTimer);
 var tries=0;
 deskTimer=setInterval(async function(){tries++;
  if(!deskPending||tries>100){clearInterval(deskTimer);return;}
  try{var res=await fetch("http://127.0.0.1:17331/callback?nonce="+deskPending.nonce,{cache:"no-store"});
   if(res.ok){applyDesktopResult(await res.json());}}catch(e){/* desktop not approved yet / no app: paste fallback stays */}},3000);}
function chooseDesktopCode(){var ta=$("kw-desktop-code");
 try{applyDesktopResult(JSON.parse(b64urlDecode((ta&&ta.value||"").trim())));}
 catch(e){var st=$("kw-desktop-status");if(st)st.textContent=errCode(e)+" — code rejected, fail closed. Check it matches this request and has not expired.";}}
var WEB_VAULT_KEY="kat-web-wallet-v1",webDraftPhrase=null,webStep=1,webVerifyOrder=[],webVerifyPicked=[],webOnboardAddress=null;
function webVault(){try{var v=localStorage.getItem(WEB_VAULT_KEY);return v?JSON.parse(v):null;}catch(e){return null;}}
function revealEl(el){if(!el)return;el.hidden=false;
 try{el.scrollIntoView({block:"nearest",behavior:"smooth"});}catch(e){
  try{el.scrollIntoView();}catch(e2){}}}
function webStatus(m){var ms=$("kw-modal-status");if(!ms)return;ms.textContent=m;
 try{ms.scrollIntoView({block:"nearest"});}catch(e){}}
function showWeb(){revealEl($("kw-web"));
 var has=!!webVault(),u=$("kw-web-unlock"),w=$("kw-welcome"),a=$("kw-web-actions");
 if(u)u.hidden=!has;if(w)w.hidden=has;if(a)a.hidden=!has;
 webStatus(has?"Saved web wallet found in this browser — unlock, or create/import to replace it.":"Welcome — Get Started creates a new HD wallet, or import an existing testnet wallet.");}
async function connectWebSigner(signer,label){mode="web";net="testnet";locked=false;webLocked=false;lastAct=Date.now();account=signer.address;setState("AUTHORIZED");
 balanceKat=null;closeModal();panel.hidden=true;renderPill();refreshBalance();
 out(label+" on kat:testnet\\nAddress: "+account+(signer.coinType?"\\nDerivation: "+signer.derivationPath+(signer.legacy?" (Legacy 3001 — pre-unification; primary testnet is coin 1, funds here stay spendable, migrate only when you choose)":" (primary testnet coin 1, matches Paper Wallet)"):"")+"\\nPortfolio / Receive / Send / FORGE work here. Testnet coins have no value. Disconnect locks the signer; saved vault stays encrypted in this browser.");
 toast("Web wallet "+trunc(account));
 if(window.__katDrawer&&window.__katDrawer.open)window.__katDrawer.open();}
async function saveWebVault(password,material,signer){
 if(webVault()&&!window.confirm("Replace the saved web wallet vault in this browser? The old vault will be deleted. Continue only if you have its seed backed up."))throw new Error("WEB_VAULT_REPLACE_CANCELLED");
 var blob=await encryptWebVault(password,material);blob.address=signer.address;blob.kind=material.kind;if(signer.coinType)blob.coinType=signer.coinType;if(material.dualAddresses)blob.dualAddresses=material.dualAddresses;
 localStorage.setItem(WEB_VAULT_KEY,JSON.stringify(blob));}
async function chooseWeb(){noAuto=false;var c=chain();if(!c)return;showWeb();}
async function scanDualAddresses(primaryAddress,legacyAddress){
 async function one(a){try{var r=await fetch(gatewayBase()+"/address/"+encodeURIComponent(a),{cache:"no-store"});
  if(!r.ok)return null;var d=await r.json();
  return{balanceSat:Number(d.balanceSat)||0,inscriptions:Array.isArray(d.inscriptions)?d.inscriptions.length:(d.inscriptionCount||0),
   runes:Array.isArray(d.runeBalances)?d.runeBalances.length:0,utxos:Array.isArray(d.utxos)?d.utxos.length:(d.utxoCount||0)};}
  catch(e){return null;}}
 var both=await Promise.all([one(primaryAddress),one(legacyAddress)]);
 return{primary:both[0],legacy:both[1]};}
function dualLine(primaryAddress,legacyAddress,scan){
 function fmt(x){return x?((x.balanceSat/1e8).toFixed(8)+" KAT, "+x.inscriptions+" inscriptions, "+x.runes+" KatKatRune balances, "+x.utxos+" UTXOs"):"UNKNOWN (gateway unreachable)";}
 return "Primary coin 1 m/86'/1'/0'/0/0: "+primaryAddress+" — "+fmt(scan&&scan.primary)
 +"\\nLegacy 3001 m/86'/3001'/0'/0/0: "+legacyAddress+" — "+fmt(scan&&scan.legacy);}

function onboardError(m){var e=$("kw-onboard-error");if(e)e.textContent=m||"";}
function clearWebDraft(){webDraftPhrase=null;webVerifyOrder=[];webVerifyPicked=[];webOnboardAddress=null;webStep=1;
 ["kw-web-phrase","kw-verify-tray","kw-verify-words"].forEach(function(id){var e=$(id);if(e){e.textContent="";e.classList.remove("revealed");}});
 ["kw-web-create-pass","kw-web-create-pass2"].forEach(function(id){var e=$(id);if(e)e.value="";});
 var b=$("kw-web-backed");if(b)b.checked=false;onboardError("");}
function renderOnboard(){document.querySelectorAll("[data-kwo-panel]").forEach(function(e){e.hidden=Number(e.getAttribute("data-kwo-panel"))!==webStep;});
 document.querySelectorAll("[data-kwo-step]").forEach(function(e){var n=Number(e.getAttribute("data-kwo-step"));
  e.classList.toggle("on",n===webStep);e.classList.toggle("done",n<webStep);
  var b=e.querySelector?e.querySelector("b"):null;if(b)b.textContent=n<webStep?"✓":String(n);});
 var nx=$("kw-onboard-next"),cr=$("kw-onboard-create");
 if(nx)nx.hidden=webStep===4;if(cr)cr.hidden=webStep!==4;
 var titles={1:"Secure — set a vault password (8+).",2:"Recovery — write the 12 words offline.",3:"Verify — tap words in order.",4:"Address — Taproot tkat1p recommended."};
 webStatus(titles[webStep]);}
function passError(){var a=$("kw-web-create-pass"),b=$("kw-web-create-pass2");
 if(!a||a.value.length<8)return "Not long enough — at least 8 characters.";
 if(!b||a.value!==b.value)return "Passwords do not match.";return "";}
function renderSeed(){var box=$("kw-web-phrase");if(!box||!webDraftPhrase)return;box.textContent="";box.classList.remove("revealed");
 webDraftPhrase.split(" ").forEach(function(w,i){var c=document.createElement("span");c.className="kwo-chip";
  var n=document.createElement("small");n.textContent=String(i+1);
  var t=document.createElement("span");t.className="kwo-word";t.textContent=w;
  c.append(n,t);box.appendChild(c);});}
function renderVerify(){var tray=$("kw-verify-tray"),box=$("kw-verify-words");if(!tray||!box||!webDraftPhrase)return;
 var words=webDraftPhrase.split(" ");tray.textContent="";box.textContent="";
 webVerifyPicked.forEach(function(idx,pos){var c=document.createElement("button");c.type="button";c.className="kwo-chip";
  c.textContent=(pos+1)+" "+words[idx];c.title="Tap to undo from here";
  c.addEventListener("click",function(){webVerifyPicked=webVerifyPicked.slice(0,pos);onboardError("");renderVerify();});
  tray.appendChild(c);});
 webVerifyOrder.forEach(function(idx){var c=document.createElement("button");c.type="button";
  c.className="kwo-chip"+(webVerifyPicked.includes(idx)?" used":"");c.textContent=words[idx];
  c.disabled=webVerifyPicked.includes(idx);c.setAttribute("aria-hidden",c.disabled?"true":"false");
  c.addEventListener("click",function(){if(webVerifyPicked.includes(idx))return;
   webVerifyPicked.push(idx);onboardError("");renderVerify();});
  box.appendChild(c);});}
function startVerify(){webVerifyPicked=[];webVerifyOrder=webDraftPhrase.split(" ").map(function(_,i){return i;});
 for(var i=webVerifyOrder.length-1;i>0;i--){var r=new Uint32Array(1);crypto.getRandomValues(r);
  var j=r[0]%(i+1),t=webVerifyOrder[i];webVerifyOrder[i]=webVerifyOrder[j];webVerifyOrder[j]=t;}
 if(webVerifyOrder.every(function(v,i){return v===i;}))webVerifyOrder.reverse();
 renderVerify();}
async function onboardNext(){onboardError("");
 if(webStep===1){var pe=passError();if(pe){onboardError(pe);return;}
  try{if(!webDraftPhrase)webDraftPhrase=await generateMnemonic(128);}
  catch(e){onboardError("WEB_WALLET_FAILED — could not generate seed. Nothing stored.");return;}
  renderSeed();webStep=2;renderOnboard();return;}
 if(webStep===2){if(!($("kw-web-backed")&&$("kw-web-backed").checked)){
   onboardError("Confirm you wrote the seed down offline first.");return;}
  var box=$("kw-web-phrase");if(box)box.classList.remove("revealed");
  startVerify();webStep=3;renderOnboard();return;}
 if(webStep===3){var ok=webVerifyPicked.length===12&&webVerifyPicked.every(function(v,i){return v===i;});
  if(!ok){onboardError(webVerifyPicked.length<12?"Tap all 12 words in order ("+webVerifyPicked.length+"/12).":"Order does not match — reset and tap the written order.");
   var tray=$("kw-verify-tray");if(tray){tray.classList.remove("kwo-shake");void tray.offsetWidth;tray.classList.add("kwo-shake");}
   return;}
  try{var signer=await createWebWalletFromMnemonic(webDraftPhrase);
   webOnboardAddress=signer.address;signer.destroy();
   var a=$("kw-onboard-address");if(a)a.textContent=webOnboardAddress.slice(0,12)+"…"+webOnboardAddress.slice(-6);
  }catch(e){onboardError("ADDRESS_DERIVE_FAILED — nothing stored.");return;}
  webStep=4;renderOnboard();}}
function onboardBack(){onboardError("");
 if(webStep>1){webStep--;if(webStep===2)renderSeed();if(webStep===3)renderVerify();renderOnboard();return;}
 clearWebDraft();var c=$("kw-web-create");if(c)c.hidden=true;showWeb();}
document.querySelectorAll("[data-kw-onboard]").forEach(function(b){b.addEventListener("click",function(){
 var v=b.getAttribute("data-kw-onboard");
 if(v==="next")onboardNext();else if(v==="back")onboardBack();
 else if(v==="verify-reset"){webVerifyPicked=[];onboardError("");renderVerify();}});});
document.querySelectorAll("[data-kw-eye]").forEach(function(b){b.addEventListener("click",function(){
 var i=$(b.getAttribute("data-kw-eye"));if(!i)return;
 i.type=i.type==="password"?"text":"password";
 b.textContent=i.type==="password"?"👁":"🙈";});});
["kw-web-create-pass","kw-web-create-pass2"].forEach(function(id){var i=$(id);
 if(i)i.addEventListener("input",function(){if(webStep===1)onboardError(
  i.value||($("kw-web-create-pass")&&$("kw-web-create-pass").value)?passError():"");});});
(function(){var hold=$("kw-seed-reveal"),box=$("kw-web-phrase");if(!hold||!box)return;
 function on(e){if(e&&e.preventDefault)e.preventDefault();box.classList.add("revealed");hold.textContent="Release to hide";}
 function off(){box.classList.remove("revealed");hold.textContent="Press and hold to reveal";}
 hold.addEventListener("pointerdown",on);hold.addEventListener("pointerup",off);
 hold.addEventListener("pointerleave",off);hold.addEventListener("pointercancel",off);
 hold.addEventListener("keydown",function(e){if(e.key===" "||e.key==="Enter")on(e);});
 hold.addEventListener("keyup",off);hold.addEventListener("blur",off);})();
async function chooseWebCreateStart(){try{
 if(!window.isSecureContext||!(window.crypto&&crypto.subtle))
  throw new Error("WEB_INSECURE_CONTEXT");
 clearWebDraft();
 var imp=$("kw-web-import"),w=$("kw-welcome"),a=$("kw-web-actions");
 if(imp)imp.hidden=true;if(w)w.hidden=true;if(a)a.hidden=true;
 revealEl($("kw-web-create"));webStep=1;renderOnboard();
 var p=$("kw-web-create-pass");if(p&&p.focus)p.focus({preventScroll:true});}
 catch(e){webStatus(errCode(e)==="WEB_INSECURE_CONTEXT"?
  "WEB_INSECURE_CONTEXT — open https://8ie8ieengine.xyz (no www) in a current browser; seed generation needs secure crypto. Nothing stored.":
  "WEB_WALLET_FAILED — could not generate seed. Nothing stored. Try reopening https://8ie8ieengine.xyz (no www).");}}
async function chooseWebCreate(){try{
 if(!webDraftPhrase||webStep!==4)throw new Error("WEB_ONBOARDING_INCOMPLETE");
 if(!($("kw-web-backed")&&$("kw-web-backed").checked)){onboardError("Confirm you wrote the seed down offline first.");return;}
 if(!(webVerifyPicked.length===12&&webVerifyPicked.every(function(v,i){return v===i;}))){onboardError("Verify the recovery phrase order first.");return;}
 var pe=passError();if(pe){onboardError(pe);return;}
 var pass=$("kw-web-create-pass").value;
 var signer=await createWebWalletFromMnemonic(webDraftPhrase);
 await saveWebVault(pass,{kind:"bip39",mnemonic:webDraftPhrase,coinType:1},signer);
 webSigner=signer;clearWebDraft();
 var cr=$("kw-web-create");if(cr)cr.hidden=true;
 await connectWebSigner(signer,"Built-in web wallet created (encrypted in this browser)");
 }catch(e){webStatus(errCode(e)+" — wallet not created, nothing transmitted.");}}
async function chooseWebImport(){try{
 var secret=($("kw-web-secret").value||"").trim(),pass=$("kw-web-import-pass").value,signer,material;
 var words=normalizeMnemonic(secret).split(" ").filter(Boolean);
 if([12,15,18,21,24].includes(words.length)&&await validateMnemonic(secret)){
  var dual=await createWebWalletDual(secret);
  var scan=await scanDualAddresses(dual.primary.address,dual.legacy.address);
  var legacyFunded=!!(scan.legacy&&(scan.legacy.balanceSat>0||scan.legacy.inscriptions>0||scan.legacy.runes>0));
  var primaryFunded=!!(scan.primary&&(scan.primary.balanceSat>0||scan.primary.inscriptions>0||scan.primary.runes>0));
  signer=dual.primary;
  if(legacyFunded&&!primaryFunded&&window.confirm("Legacy 3001 address has funds/assets and primary coin 1 is empty.\\n\\n"+dualLine(dual.primary.address,dual.legacy.address,scan)+"\\n\\nUse Legacy 3001 as active wallet so nothing is stranded? Cancel = primary coin 1 (Paper Wallet). You can re-import to switch; no silent switch."))signer=dual.legacy;
  (signer===dual.primary?dual.legacy:dual.primary).destroy();
  material={kind:"bip39",mnemonic:normalizeMnemonic(secret),coinType:signer.coinType,
   dualAddresses:{primary:dual.primary.address,legacy:dual.legacy.address}};
  setTimeout(function(){out(dualLine(dual.primary.address,dual.legacy.address,scan)+"\\nActive: "+(signer.legacy?"Legacy 3001":"primary coin 1"));},0);}
 else{var priv=await parsePrivateKeyInput(secret);
  signer=await createWebWalletFromPrivateKey(priv);
  material={kind:"privkey",privHex:Array.from(priv,function(b){return b.toString(16).padStart(2,"0");}).join("")};
  priv.fill(0);}
 await saveWebVault(pass,material,signer);
 webSigner=signer;$("kw-web-secret").value="";$("kw-web-import-pass").value="";
 await connectWebSigner(signer,"Built-in web wallet imported (encrypted in this browser)");
 }catch(e){webStatus("IMPORT_FAILED — check seed/private key and password (8+). Nothing transmitted, nothing stored.");}}
async function chooseWebUnlock(){try{
 var blob=webVault();if(!blob)throw new Error("WEB_NO_VAULT");
 var material=await decryptWebVault($("kw-web-unlock-pass").value,blob),signer;
 if(material.kind==="bip39"){var resolved=await resolveWebWalletMnemonic(material.mnemonic,{storedAddress:blob.address||null,coinType:material.coinType});signer=resolved.signer;resolved.other.destroy();}
 else if(material.kind==="privkey"){var priv=await parsePrivateKeyInput(material.privHex);
  signer=await createWebWalletFromPrivateKey(priv);priv.fill(0);}
 else throw new Error("VAULT_BAD_FORMAT");
 if(blob.address&&signer.address!==blob.address)throw new Error("VAULT_ADDRESS_MISMATCH");
 webSigner=signer;$("kw-web-unlock-pass").value="";
 await connectWebSigner(signer,"Built-in web wallet unlocked");
 }catch(e){webStatus("UNLOCK_FAILED — wrong password or damaged vault. Nothing transmitted.");}}
function chooseWebDelete(){if(!window.confirm("Delete the saved web wallet vault from this browser? Without the seed/private key backup it cannot be recovered."))return;
 try{localStorage.removeItem(WEB_VAULT_KEY);}catch(e){}
 showWeb();webStatus("Saved web vault deleted from this browser.");}
function chooseExt(){clearWebTimer();if(spoofed()||!present()){openModal();out(absent());return;}
 closeModal();panel.hidden=false;mode="extension";connectExt();}
document.querySelectorAll("[data-kw-choice]").forEach(b=>{
 b.addEventListener("click",()=>{var v=b.getAttribute("data-kw-choice");
  if(v==="ext")chooseExt();else if(v==="desktop")chooseDesktop();else if(v==="desktop-code")chooseDesktopCode();else if(v==="web")chooseWeb();else if(v==="web-create-start")chooseWebCreateStart();else if(v==="web-create")chooseWebCreate();else if(v==="web-import-start"){clearWebDraft();var wc=$("kw-web-create"),ww=$("kw-welcome");if(wc)wc.hidden=true;if(ww)ww.hidden=true;revealEl($("kw-web-import"));webStatus("Paste seed phrase or private key, set a vault password (8+), then Import.");}else if(v==="web-import")chooseWebImport();else if(v==="web-unlock")chooseWebUnlock();else if(v==="web-delete")chooseWebDelete();else closeModal();});});
if(modal)modal.addEventListener("click",e=>{if(e.target===modal)closeModal();});
if(document.addEventListener)document.addEventListener("keydown",e=>{
 if(e.key==="Escape"&&modal&&!modal.hidden)closeModal();});
var kwClose=$("kw-close");
if(kwClose)kwClose.addEventListener("click",function(){panel.hidden=true;
 if(connectBtn&&connectBtn.focus)connectBtn.focus();});
if(connectBtn)connectBtn.addEventListener("click",function(){
 if(account&&(mode==="extension"||mode==="desktop"||mode==="web")){
  panel.hidden=true;renderPill();refreshBalance();
  if(window.__katDrawer&&window.__katDrawer.open)window.__katDrawer.open();
  else if(pop)pop.hidden=!pop.hidden;}
 else openModal();});
if(document.addEventListener)document.addEventListener("click",function(e){
 if(pop&&!pop.hidden&&!(connectBtn&&connectBtn.contains&&connectBtn.contains(e.target))&&!pop.contains(e.target))pop.hidden=true;});
document.querySelectorAll("[data-kw-pop]").forEach(function(b){
 b.addEventListener("click",async function(){
  var v=b.getAttribute("data-kw-pop"),note=$("kw-pop-note");
  if(v==="portfolio"){if(pop)pop.hidden=true;
   if(window.__katDrawer&&window.__katDrawer.open)window.__katDrawer.open();}
  if(v==="copy"){try{await navigator.clipboard.writeText(account||"");
    b.textContent="Copied";toast("Address copied");
    setTimeout(function(){b.textContent="Copy Address";},1800);}
   catch(e){toast("Copy failed — address is shown in full above.");}}
  else if(v==="explorer"){if(pop)pop.hidden=true;
   var tab=$("tab-explorer");if(tab)tab.click();
   toast("Explorer — live testnet gateway data");}
  else if(v==="format"){if(note){note.hidden=false;
   note.textContent="Current: Taproot (P2TR). Other formats unavailable until audited.";}}
  else if(v==="verify"){if(note){note.hidden=false;
   note.textContent="Verify Ownership locked: message signing disabled until audit. Nothing requested.";}}
  else if(v==="disconnect"){if(pop)pop.hidden=true;disconnectWallet();}
 });});
if(chainEl&&chainEl.addEventListener)chainEl.addEventListener("change",checkBanner);
async function connectExt(){noAuto=false;if(connecting){
  out("WALLET_CONNECT_PENDING");return;}
 var o=origin(),c=chain();if(!c||!o)return;
 if(!present()){out(absent());return;}
 connecting=true;
 if(connectBtn)connectBtn.textContent="Connecting…";
 toast("Approve in the wallet popup");
 out("Connecting — approve in the wallet popup. No window? Click the extension icon.");
 try{var p=provider();
  if(!p&&typeof window.__katordinalsConnect==="function"){
   await withTimeout(window.__katordinalsConnect([c]),125000);p=provider();}
  if(!p){absent();
   out("WALLET_UNAVAILABLE / UNAUTHORIZED — no authorized provider. "+
    "Reload or reinstall. Fail closed.");return;}
  attachListeners(p);
  var list;
  if(typeof p.requestAccounts==="function"){
   list=await withTimeout(p.requestAccounts([c]),125000);
  }else{
   if(typeof window.__katordinalsConnect==="function")
    await withTimeout(window.__katordinalsConnect([c]),125000);
   var lock=await p.request("kat_lockStatus");
   if(lock&&lock.locked===true){locked=true;setState("LOCKED");
    out("WALLET_LOCKED / LOCKED — unlock in the extension, then tap Unlock wallet in the header.");return;}
   var r=await p.request("kat_getAccounts");
   list=r&&r.accounts;
  }
  if(!Array.isArray(list)||!list.length||!isTkat(list[0]))
   throw new Error("MAINNET_REJECTED");
  account=list[0];mode="extension";locked=false;setState("AUTHORIZED");
  await refreshNet(p);refreshBalance();
  out("Connected (request-only) on "+c+"\\nAccount: "+trunc(account)+"\\nOrigin: "+o+"\\nBalance: 0 KAT testnet (starting, gateway not connected).");
  toast("Connected "+trunc(account));
 }catch(e){account=null;mode=null;var code=errCode(e);
  locked=code==="LOCKED"||code==="WALLET_LOCKED";
  setState(locked?"LOCKED":"UNAUTHORIZED");renderPill();
  out(code+" / "+wstate.state+" — connection failed closed, no traces.");
 }finally{connecting=false;renderPill();}}
async function sign(){if(mode==="web"){out("Web wallet connected — use Send in Wallet Portfolio or FORGE etch/inscribe; you approve each signature here. Testnet only.");return;}
 var o=origin(),c=chain();if(!c||!o)return;
 var p=provider();if(!p){detect();return;}
 if(!account){out("WALLET_NOT_CONNECTED — connect the extension first. No request sent.");return;}
 var packet={version:1,chainId:c.replace(":","-"),
  inputs:[{txid:"a".repeat(64),vout:0,amountSat:10000}],
  outputs:[{address:account,amountSat:9500}],feeSat:500,
  nonce:nonce(),expiresAt:Date.now()+300000};
 showPrompt("SIGNING REQUEST — confirm in extension UI only.\\nChains: "+c+
  "\\nPermissions: kat_signPsbt\\nOrigin: "+o+
  "\\nPSBT test packet: in 10000, out 9500 Katoshi to "+account+
  ", fee 500 Katoshi. No real funds.\\nNonce: "+packet.nonce+
  "\\nExpires: "+new Date(packet.expiresAt).toISOString(),false);
 try{var r=await p.request("kat_signPsbt",{packet:packet});
  if(!r||(typeof r.signature!=="string"&&
   r.status!=="PENDING_USER_CONFIRMATION"))throw new Error("WALLET_BAD_RESPONSE");
  out(r.signature?"Signature received: "+r.signature.slice(0,24)+"…\\n":
   "kat_signPsbt pending — confirm in extension UI only.\\n");
 }catch(e){out(errCode(e)+" — signing failed closed; zero signatures from portal.");}}
function proposeWc(){var o=origin(),c=chain();if(!c||!o)return;
 pending={id:"sim-"+nonce(),chains:[c],
  methods:["kat_signPsbt"],events:["accountsChanged","chainChanged"],origin:o};
 showPrompt("WALLETCONNECT APPROVAL (SIMULATED)\\nRelay: RELAY_NOT_CONFIGURED\\n"+
  "Chains: "+pending.chains.join(", ")+"\\nPermissions (methods): "+pending.methods.join(", ")+
  "\\nEvents: "+pending.events.join(", ")+"\\nOrigin: "+o,true);
 out("Proposal pending.");}
function approveWc(){if(!pending){out("WC_NO_PENDING_SESSION — nothing to approve.");return;}
 sessions.set(pending.id,pending);var id=pending.id;pending=null;
 if(approveRow)approveRow.hidden=true;
 out("WC session: "+id+"\\nSessions: "+sessions.size+" · RELAY_NOT_CONFIGURED");}
function rejectWc(){pending=null;if(approveRow)approveRow.hidden=true;promptEl.hidden=true;
 out("WC session rejected. Sessions: "+sessions.size);}
function kill(){noAuto=true;deskPending=null;if(deskTimer)clearInterval(deskTimer);
 clearWebTimer();var n=sessions.size;sessions.clear();pending=null;
 var p=provider();if(p&&typeof p.disconnect==="function")p.disconnect().catch(function(){});
 clearSession(null);
 if(approveRow)approveRow.hidden=true;promptEl.hidden=true;
 out("KILL SWITCH — revoked "+n+" session(s), disconnected.");}
var actions={ext:connectExt,sign:sign,wc:proposeWc,approve:approveWc,reject:rejectWc,kill:kill};
document.querySelectorAll("[data-kw]").forEach(b=>{
 b.addEventListener("click",()=>{var f=actions[b.getAttribute("data-kw")];
  if(f)f();});});
autoReconnect();
(function(){if(typeof setInterval!=="function")return;var tries=0;var iv=setInterval(function(){tries++;
 if(account||tries>=10){clearInterval(iv);return;}
 if(present())autoReconnect();},600);})();
(function(){if(typeof setInterval==="function")setInterval(function(){if(account&&!document.hidden)refreshBalance();},15000);})();

/* Built-in web wallet approve->sign: in-page two-step modal.
   Native window.confirm was the only approve gate and browsers can
   suppress/not surface it (user report 2026-12-23: approve never
   appeared for send/etch/mint/inscribe in web wallet, extension
   fine). Step 1 Approve signs nothing; Step 2 Sign is the actual
   signature request. Reject/Back/Escape at either step. Overlay
   z-index above drawer (9600) and connect modal (9500). */
function webApprove(summary,opts){
 opts=opts||{};
 return new Promise(function(resolve){
  var old=document.getElementById("kw-approve-modal");
  if(old)old.remove();
  var ov=document.createElement("div");
  ov.id="kw-approve-modal";ov.setAttribute("role","dialog");
  ov.setAttribute("aria-modal","true");
  ov.setAttribute("aria-label",opts.title||"Approve transaction");
  ov.style.cssText="position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.78);padding:14px";
  var card=document.createElement("div");
  card.style.cssText="width:min(480px,100%);max-height:92dvh;overflow-y:auto;background:#111;border:2px solid #e10618;border-radius:16px;padding:18px;color:#fff;box-shadow:0 18px 50px rgba(0,0,0,.7)";
  var h=document.createElement("h3");h.style.cssText="margin:0 0 4px;font-size:18px";
  var sub=document.createElement("p");
  sub.style.cssText="margin:0 0 10px;font-size:13px;color:#a3a3a3";
  var body=document.createElement("pre");
  body.style.cssText="white-space:pre-wrap;word-break:break-word;font:13px/1.55 ui-monospace,monospace;background:#0a0a0a;border:1px solid #333;border-radius:10px;padding:12px;margin:0 0 14px";
  body.textContent=summary;
  var row=document.createElement("div");
  row.style.cssText="display:flex;gap:8px;flex-wrap:wrap";
  var primary=document.createElement("button");
  primary.type="button";primary.className="btn hot";
  primary.style.cssText="flex:1;min-height:52px;font-size:16px;font-weight:900";
  var secondary=document.createElement("button");
  secondary.type="button";secondary.className="btn";
  secondary.style.cssText="flex:1;min-height:52px;font-size:16px";
  row.append(secondary,primary);
  card.append(h,sub,body,row);ov.append(card);
  var step=1,done=false;
  function render(){
   if(step===1){
    h.textContent=opts.title?opts.title+" — Approve":"Step 1 of 2 — Approve transaction";
    sub.textContent=opts.approveSub||"Built-in web wallet · KAT TESTNET. Approving signs nothing yet.";
    primary.textContent="Approve";
    secondary.textContent="Reject";
   }else{
    h.textContent=opts.title?opts.title+" — Sign":"Step 2 of 2 — Signature request";
    sub.textContent=opts.signSub||"Sign with your built-in web wallet key in this browser. Nothing is broadcast until the signature succeeds.";
    primary.textContent="Sign";
    secondary.textContent="Back";
   }
   try{primary.focus();}catch(e){}
  }
  function finish(ok){
   if(done)return;done=true;
   document.removeEventListener("keydown",onKey,true);
   ov.remove();resolve(ok);
  }
  function onKey(e){
   if(e.key==="Escape"){e.preventDefault();finish(false);}
  }
  primary.addEventListener("click",function(){
   if(step===1){step=2;render();}
   else finish(true);
  });
  secondary.addEventListener("click",function(){
   if(step===2){step=1;render();}
   else finish(false);
  });
  ov.addEventListener("click",function(e){
   if(e.target===ov)finish(false);
  });
  document.addEventListener("keydown",onKey,true);
  document.body.append(ov);
  render();
 });
}
async function requestSign(packet){
 if(mode==="web"){
  if(!webSigner)throw new Error("WEB_WALLET_LOCKED");
  if(packet&&packet.version===3){
   var tr=packet.transfer;
   var tsum="Approve SEND on KAT TESTNET?\\nAmount: "+tr.amountSat+" Katoshi\\nTo: "+tr.destination+"\\nNetwork fee: "+packet.feeSat+" Katoshi · From: "+account+"\\nTestnet coins have no value.";
   if(!(await webApprove(tsum)))throw new Error("USER_REJECTED — nothing signed or sent.");
   return signWebTransfer(packet,webSigner);}
  if(packet&&packet.version===5&&packet.runeSend){
   var rs=packet.runeSend;
   var rsum="Approve KATRUNE SEND on KAT TESTNET?\\nRune: "+(rs.name||rs.runeId)+" ("+rs.runeId+")\\nAmount (raw units): "+rs.amount+"\\nTo: "+rs.destination+"\\nNetwork fee: "+packet.feeSat+" Katoshi · Leftover KatRunes return to you.\\nTestnet coins have no value.";
   if(!(await webApprove(rsum)))throw new Error("USER_REJECTED — nothing signed or sent.");
   return signWebRuneSend(packet,webSigner);}
  if(packet&&packet.version===2&&packet.forge){
   var f=packet.forge;
   /* Domain-website publish clarity (DeWayn 2026-12-25): the two
      FORGE prompts must never read as a repeated charge. Commit
      pays 8 KAT + size + network and reserves; Reveal pays tiny
      network only and publishes the actual bytes. UX text only —
      packet, fees, recipient and payload are untouched. */
   var domSite=f.action==="inscribe"&&f.extraServiceFeeSat===800000000;
   var domName=domSite?String(f.name||"").replace(/^Publish /,"").replace(/^Claim /,"domain claim + website: "):"";
   var katFmt=function(sat){return (sat/100000000).toFixed(8).replace(/0+$/,"").replace(/\.$/,"");};
   var summary,approveOpts=null;
   if(domSite&&f.phase==="commit"){
    var sizeSat=(f.serviceFeeSat||0)-800000000;
    summary="You are publishing a website: Domain website: "+domName+" on KAT TESTNET.\\n\\nTHIS IS PROMPT 1 OF 2 — COMMIT (approve, then sign).\\nWhat it does: reserves your website inscription. The website bytes are NOT live yet.\\nYou pay NOW: 8 KAT domain site fee + "+katFmt(sizeSat)+" KAT inscription size (0.05 KAT/KB, payload "+(f.payloadBytes||0).toLocaleString()+" bytes) + "+packet.feeSat+" Katoshi commit network fee.\\nFee recipient: "+(f.serviceFeeRecipient||"FORGE fee address")+"\\nFrom: "+account+"\\n\\nWhat happens next: wait ~1 block for Commit to confirm, then PROMPT 2 OF 2 — REVEAL appears automatically in this same flow. Reveal is a tiny network fee ONLY — it is NOT a second 8 KAT or size charge.\\nKeep this page open. Do NOT press Publish again.\\nTestnet coins have no value.";
    approveOpts={title:"Wallet prompt 1 of 2 — Commit: reserve website",
     approveSub:"KAT TESTNET · Commit pays 8 KAT + size + network and reserves the inscription. Approving signs nothing yet.",
     signSub:"Sign the Commit with your built-in web wallet key. Then wait ~1 block — Prompt 2 (Reveal, tiny network fee only) follows automatically. Keep this page open."};
   }else if(domSite&&f.phase==="reveal"){
    summary="You are publishing a website: Domain website: "+domName+" on KAT TESTNET.\\n\\nTHIS IS PROMPT 2 OF 2 — REVEAL (approve, then sign).\\nWhat it does: publishes the actual website bytes on-chain.\\nYou pay NOW: network fee ONLY — "+packet.feeSat+" Katoshi ("+katFmt(packet.feeSat)+" KAT).\\nNOT a duplicate charge: the 8 KAT domain site fee and inscription size fee were already paid in Prompt 1 (Commit). They are NOT charged again here.\\nPayload: "+(f.payloadBytes||0).toLocaleString()+" bytes · From: "+account+"\\n\\nWhat happens next: after you sign, the Reveal broadcasts; wait ~1 block for it to confirm, then the website is live and the indexer registers it.\\nKeep this page open until it says Website live. Do NOT press Publish again.\\nTestnet coins have no value.";
    approveOpts={title:"Wallet prompt 2 of 2 — Reveal website",
     approveSub:"KAT TESTNET · Reveal pays tiny network fee only — no second 8 KAT/size charge. Approving signs nothing yet.",
     signSub:"Sign the Reveal with your built-in web wallet key. This publishes the actual website bytes; wait ~1 block, then Website live. Keep this page open."};
   }else{
    var itemLabel=f.action==="etch"?"KatRune":(f.logoRune?"KatRune-logo inscription":"Item");
    summary="Approve FORGE "+f.action+(f.phase?" "+f.phase:"")+" on KAT TESTNET?\\nFee: "+packet.feeSat+" Katoshi · From: "+account+(f.name?"\\n"+itemLabel+": "+f.name:"")+(f.payloadBytes?"\\nPayload: "+f.payloadBytes+" bytes":"")+(f.metadataBytes?"\\nTag-5 rune-logo declaration for "+(f.logoRune||"rune"):"")+(f.logoRune&&!f.metadataBytes?"\\nKatRune-logo inscription for "+f.logoRune:"")+"\\nTestnet coins have no value.";
    if(f.action==="inscribe"&&(f.phase==="commit"||f.phase==="reveal"))
     approveOpts={title:f.phase==="commit"?"Wallet prompt 1 of 2 — Commit: reserve inscription":"Wallet prompt 2 of 2 — Reveal inscription",
      approveSub:f.phase==="commit"?"KAT TESTNET · Commit pays inscription size + network and reserves it. Reveal (tiny network fee only) follows after ~1 block. Approving signs nothing yet.":"KAT TESTNET · Reveal pays tiny network fee only — size fee was already paid in Commit, not charged again. Approving signs nothing yet."};
   }
   if(!(await webApprove(summary,approveOpts)))throw new Error("USER_REJECTED");
   return signWebForge(packet,webSigner);}
  throw new Error("WEB_WALLET_BAD_PACKET");}
 if(mode==="desktop")throw new Error("SEND_IN_DESKTOP_APP");
 var p=provider();if(!p)throw new Error("WALLET_UNAVAILABLE");
 return p.request("kat_signPsbt",{packet:packet});}
async function signMarketDesktop(params){
 /* Desktop wallet market signing (testnet only): deep link carries
    the exact market params to the desktop app, which shows its own
    approval (asset/price/1.5% fee) and signs there — keys never
    leave the app. Signed result returns via the same single-use
    127.0.0.1 callback as desktop connect, bound to origin+nonce+
    chain+expiry+account; anything else fails closed. */
 var o=origin(),c=chain();
 if(!o||c!=="kat:testnet"||!account||!isTkat(account))
  throw new Error("DESKTOP_MARKET_UNAVAILABLE — reconnect the desktop wallet on kat:testnet first. Nothing signed.");
 if(o!=="https://8ie8ieengine.xyz"&&o!=="https://rtbnxh.github.io")
  throw new Error("DESKTOP_MARKET_ORIGIN — desktop signing only from 8ie8ieengine.xyz or rtbnxh.github.io. Nothing signed.");
 var p=Object.assign({},params);
 if(!p.nonce)p.nonce=nonce();
 if(!p.expiresAt)p.expiresAt=Date.now()+300000;
 var payload=btoa(JSON.stringify(p)).split("+").join("-").split("/").join("_").split("=").join("");
 if(payload.length>8192)
  throw new Error("DESKTOP_MARKET_TOO_LARGE — market request too large for desktop deep link. Nothing signed.");
 var req={origin:o,nonce:nonce(),chain:c,exp:Date.now()+300000,account:account};
 var link="katordinals://sign-market?origin="+encodeURIComponent(o)
  +"&nonce="+req.nonce+"&chain="+encodeURIComponent(c)
  +"&exp="+req.exp+"&payload="+payload;
 toast("Opening desktop wallet — approve the MARKET "+String(p.action||"").toUpperCase()+" there (testnet).");
 try{window.location.href=link;}catch(e){}
 var deadline=Date.now()+300000;
 while(Date.now()<deadline){
  await new Promise(function(r){setTimeout(r,3000);});
  try{
   var res=await fetch("http://127.0.0.1:17331/callback?nonce="+req.nonce,{cache:"no-store"});
   if(!res.ok)continue;
   var r=await res.json();
   if(!r||r.v!==1||r.type!=="katordinals-desktop-market"
    ||r.origin!==req.origin||r.nonce!==req.nonce||r.chain!==req.chain
    ||r.exp!==req.exp||!(r.exp>Date.now())||r.account!==req.account
    ||r.network!=="testnet"||!r.result||typeof r.result!=="object")
    throw new Error("DESKTOP_MARKET_BAD_RESULT — desktop result did not match this request; nothing broadcast or listed.");
   return r.result;
  }catch(e){
   if(e&&/^DESKTOP_MARKET_/.test(e.message||""))throw e;
   /* desktop not approved yet / app closed: keep waiting till expiry */
  }
 }
 throw new Error("DESKTOP_MARKET_TIMEOUT — no approval returned from the desktop wallet in 5 minutes. Nothing signed, listed, bought, cancelled, or broadcast.");}
async function signMarket(params){
 if(mode==="web"){
  if(!webSigner)throw new Error("WEB_WALLET_LOCKED — unlock the built-in web wallet first. Nothing signed.");
  var summary="Approve MARKET "+String(params&&params.action||"?").toUpperCase()+" on KAT TESTNET?\\nAsset: "+(params.asset?params.asset.kind+" "+params.asset.id:"UNKNOWN")+"\\nPrice (seller set): "+params.priceSat+" Katoshi · Marketplace fee 1.5% buyer side: "+params.marketFeeSat+" Katoshi\\nSeller: "+params.seller+(params.buyer?"\\nBuyer: "+params.buyer+" (you)":"")+"\\nTestnet coins have no value.";
  if(!(await webApprove(summary)))throw new Error("USER_REJECTED — nothing signed, listed, bought, or cancelled.");
  return signWebMarket(params,webSigner);}
 if(mode==="desktop")return signMarketDesktop(params);
 var p=provider();
 if(p&&typeof p.signMarketPsbt==="function")return p.signMarketPsbt(params);
 throw new Error("WALLET_UNAVAILABLE — connect extension or built-in web wallet first. Nothing signed.");}

/* KATLAS VISITING / PRESENCE v1 signing (2026-12-26): off-chain
   canonical BIP340 statements (src/katlas-presence.js). Web
   mode signs via signWebPresence after a plain-words approval;
   an extension that grows a signPresenceMessage method is
   picked up automatically; otherwise the error says exactly
   what cannot happen yet. Presence heartbeats are signed by
   an ephemeral SESSION wallet created here (its key never
   leaves this closure; the wallet key signs only the JOIN
   that binds it). Nothing here moves funds or writes chain. */
async function signPresence(params){
 if(mode==="web"){
  if(!webSigner)throw new Error("WEB_WALLET_LOCKED — unlock the built-in web wallet first. Nothing signed.");
  var act=String(params&&params.action||"?").toUpperCase();
  var summary="Approve KATLAS VISITING "+act+" on KAT TESTNET?\\nAn off-chain signed statement for the city visiting relay — it moves NO funds and writes NOTHING to the chain."+(params&&params.plot!==undefined?"\\nPlot: "+params.plot:"")+(params&&params.character?"\\nCharacter: "+params.character:"")+(params&&params.guest?"\\nGuest: "+params.guest:"")+(params&&params.access?"\\nVisiting: "+params.access:"")+"\\nTestnet, no value.";
  if(!(await webApprove(summary)))throw new Error("USER_REJECTED — nothing signed.");
  return signWebPresence(params,webSigner);}
 var p=provider();
 if(p&&typeof p.signPresenceMessage==="function")return p.signPresenceMessage(params);
 throw new Error("PRESENCE_SIGNING_UNAVAILABLE — this wallet cannot sign KATLAS visiting statements yet; the built-in web wallet can, and extension support arrives with a wallet update. Nothing signed.");}
var presenceSessionWallet=null;
async function presenceSessionStart(){
 if(presenceSessionWallet)return {address:presenceSessionWallet.address};
 presenceSessionWallet=await createEphemeralWebWallet();
 return {address:presenceSessionWallet.address};}
async function presenceSessionSign(msg32Hex){
 if(!presenceSessionWallet)throw new Error("PRESENCE_SESSION_NOT_STARTED — enter the city as your citizen first.");
 if(!/^[0-9a-f]{64}$/.test(msg32Hex||""))throw new Error("PRESENCE_BAD_MSG32");
 return presenceSessionWallet.signSchnorr(bytesOfHex(msg32Hex));}
function presenceSessionEnd(){
 if(presenceSessionWallet){try{presenceSessionWallet.destroy();}catch(e){}presenceSessionWallet=null;}}

/* Security lockdown (2026-12-23): idle auto-lock for built-in web
   wallet (signer destroyed, balances/address hidden+blurred,
   password unlock), hide-balances eye. Extension/desktop keep
   their own locks; eye hides portal balances for every mode. */
function lockMins(){try{var v=parseInt(localStorage.getItem("kat_lock_mins")||"5",10);
 return [0,1,5,15,30].indexOf(v)>=0?v:5;}catch(e){return 5;}}
function setLockMins(v){try{localStorage.setItem("kat_lock_mins",String(parseInt(v,10)||0));}catch(e){}
 lastAct=Date.now();toast("Auto-lock: "+(lockMins()?lockMins()+" min idle":"never"));}
function toggleHideBal(){try{localStorage.setItem("kat_hide_balances",hideBal()?"0":"1");}catch(e){}
 renderPill();if(window.__katDrawer&&window.__katDrawer.render)window.__katDrawer.render();
 toast(hideBal()?"Balances hidden":"Balances shown");}
function lockNowWeb(reason){
 if(mode!=="web"||!webSigner){try{localStorage.setItem("kat_hide_balances","1");}catch(e){}
  renderPill();if(window.__katDrawer&&window.__katDrawer.render)window.__katDrawer.render();
  toast("Balances hidden. Lock the extension/desktop app itself for its keys.");return;}
 try{webSigner.destroy();}catch(e){}webSigner=null;webLocked=true;locked=true;
 setState("LOCKED");renderPill();
 if(window.__katDrawer&&window.__katDrawer.render)window.__katDrawer.render();
 var old=document.getElementById("kw-lockov");if(old)old.remove();
 var ov=document.createElement("div");ov.id="kw-lockov";
 ov.setAttribute("role","dialog");ov.setAttribute("aria-modal","true");
 ov.setAttribute("aria-label","Web wallet locked");
 ov.style.cssText="position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.84);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);padding:14px";
 var card=document.createElement("div");
 card.style.cssText="width:min(430px,100%);background:#111;border:2px solid #e10618;border-radius:16px;padding:20px;color:#fff;text-align:center";
 var ico=document.createElement("div");ico.style.fontSize="52px";ico.textContent="🔒";
 var hh=document.createElement("h3");hh.style.margin="6px 0";hh.textContent="Web wallet locked";
 var pp=document.createElement("p");pp.style.cssText="color:#a3a3a3;font-size:14px";
 pp.textContent=(reason==="idle"?"Auto-locked after "+lockMins()+" min idle. ":"")
  +"Signer destroyed in memory; balances and address hidden. Encrypted vault stays in this browser.";
 var msgEl=document.createElement("p");msgEl.id="kw-lockmsg";
 msgEl.setAttribute("aria-live","polite");msgEl.style.cssText="color:#f66;font-size:14px";
 var inpEl=document.createElement("input");inpEl.id="kw-lockpw";inpEl.type="password";
 inpEl.autocomplete="current-password";inpEl.placeholder="Web wallet password";
 inpEl.style.cssText="width:100%;box-sizing:border-box;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:12px;margin:8px 0";
 var unB=document.createElement("button");unB.type="button";unB.className="btn hot";
 unB.id="kw-lockunlock";unB.textContent="Unlock";
 unB.style.cssText="width:100%;min-height:52px;font-size:16px;font-weight:900";
 var dcB=document.createElement("button");dcB.type="button";dcB.className="btn";
 dcB.id="kw-lockdisc";dcB.textContent="Disconnect instead";
 dcB.style.cssText="width:100%;min-height:44px;margin-top:8px";
 card.append(ico,hh,pp,msgEl,inpEl,unB,dcB);ov.append(card);
 document.body.appendChild(ov);
 var inp=document.getElementById("kw-lockpw");if(inp)inp.focus();
 async function tryUnlock(){
  var msg=document.getElementById("kw-lockmsg");
  try{var blob=webVault();if(!blob)throw new Error("WEB_NO_VAULT");
   var material=await decryptWebVault(inp.value,blob),signer;
   if(material.kind==="bip39"){var resolved=await resolveWebWalletMnemonic(material.mnemonic,{storedAddress:blob.address||null,coinType:material.coinType});signer=resolved.signer;resolved.other.destroy();}
   else if(material.kind==="privkey"){var priv=await parsePrivateKeyInput(material.privHex);
    signer=await createWebWalletFromPrivateKey(priv);priv.fill(0);}
   else throw new Error("VAULT_BAD_FORMAT");
   if(blob.address&&signer.address!==blob.address)throw new Error("VAULT_ADDRESS_MISMATCH");
   webSigner=signer;inp.value="";ov.remove();
   await connectWebSigner(signer,"Built-in web wallet unlocked");
  }catch(e){if(msg)msg.textContent="Wrong password — still locked. Nothing transmitted.";}}
 document.getElementById("kw-lockunlock").addEventListener("click",tryUnlock);
 if(inp)inp.addEventListener("keydown",function(e){if(e.key==="Enter")tryUnlock();});
 document.getElementById("kw-lockdisc").addEventListener("click",function(){
  ov.remove();webLocked=false;disconnectWallet();});
}
if(document.addEventListener){
 ["pointerdown","keydown","touchstart","wheel"].forEach(function(ev){
  document.addEventListener(ev,function(){if(!webLocked)lastAct=Date.now();},{passive:true});});
 document.addEventListener("visibilitychange",function(){
  if(document.hidden)hiddenAt=Date.now();
  else if(hiddenAt&&lockMins()&&Date.now()-hiddenAt>=lockMins()*60000)lockNowWeb("idle");
  else if(!webLocked)lastAct=Date.now();});
}
if(typeof setInterval==="function")setInterval(function(){
 if(mode==="web"&&webSigner&&!webLocked&&lockMins()&&
  Date.now()-lastAct>=lockMins()*60000)lockNowWeb("idle");},5000);
async function requestSignBtc(packet){
 if(mode!=="web")throw new Error("BTC_WEB_WALLET_ONLY — Bitcoin Testnet signing here is built-in web wallet only; extension/desktop BTC signing is NOT WIRED. Nothing signed.");
 if(!webSigner||webLocked)throw new Error("WEB_WALLET_LOCKED");
 if(!packet||packet.version!==3||packet.chainId!=="bitcoin-testnet4"||!packet.transfer)
  throw new Error("WEB_WALLET_BAD_PACKET");
 var tr=packet.transfer;
 var bsum="Approve SEND on BITCOIN TESTNET (testnet4)?\\nAmount: "+tr.amountSat+" sat ("+(tr.amountSat/1e8).toFixed(8)+" tBTC)\\nTo: "+tr.destination+"\\nNetwork fee: "+packet.feeSat+" sat · From: "+taprootAddressFor(webSigner,"tb")+"\\nProvider: mempool.space testnet4 Esplora. Testnet coins have no value.";
 if(!(await webApprove(bsum,{title:"Bitcoin Testnet — Approve",approveSub:"Built-in web wallet · BITCOIN TESTNET4. Approving signs nothing yet.",signSub:"Sign with your built-in web wallet key in this browser. Broadcast goes to mempool.space testnet4 Esplora."})))throw new Error("USER_REJECTED — nothing signed or sent.");
 return signBtcTestnetTransfer(packet,webSigner);}
window.__katWallet={chains:CHAINS.slice(),relay:"RELAY_NOT_CONFIGURED",lockNow:lockNowWeb,toggleHideBal:toggleHideBal,hideBal:hideBal,lockMins:lockMins,setLockMins:setLockMins,webLocked:()=>webLocked,
 requestSign:requestSign,requestSignBtc:requestSignBtc,btcAccount:()=>mode==="web"&&webSigner&&!webLocked?taprootAddressFor(webSigner,"tb"):null,btcProvider:"mempool.space testnet4 Esplora (keyless, CORS *)",signMarket:signMarket,signPresence:signPresence,presenceSessionStart:presenceSessionStart,presenceSessionSign:presenceSessionSign,presenceSessionEnd:presenceSessionEnd,webApprove:webApprove,refreshBalance:refreshBalance,
 balance:()=>balanceKat,gateway:gatewayBase,
 state:()=>wstate,syncBreak:()=>window.__katTreasurySyncBreak||null,
 providerDetected:()=>!!provider(),extensionPresent:present,mode:()=>mode,
 modalOpen:()=>!!(modal&&!modal.hidden),openModal:openModal,
 sessions:()=>sessions.size,pending:()=>!!pending,
 account:()=>account,network:()=>net,locked:()=>locked,autoReconnect:autoReconnect,disconnect:disconnectWallet,disconnected:()=>noAuto};
})();
`;

const moreNav=[["explorer","Explorer"],["mempool","Mempool"],["ordinals","KATORDINALS"],["marketplace","Marketplace"],["kingdom","Kingdom"],["gallery","Gallery"],["domains",".kat Domains"]]
  .map(([id,label])=>`<button type="button" data-more-nav="${id}" style="min-height:44px">${label}</button>`).join('');
const menuCss = `
/* More menu + faucet: fixed sheets ABOVE the bottom nav (never in-flow,
   never covering the More tap target), below detail/boot modals. */
#more-menu{position:fixed;left:8px;right:8px;bottom:calc(72px + env(safe-area-inset-bottom));z-index:8600;max-height:min(55vh,540px);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 16px;border:1px solid #5c1119;border-radius:16px;background:rgba(5,2,3,.98);box-shadow:0 18px 50px rgba(0,0,0,.65)}
#faucet{position:fixed;left:8px;right:8px;bottom:calc(72px + env(safe-area-inset-bottom));z-index:8600;max-height:min(62vh,560px);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:14px 16px;border:1px solid #5c1119;border-radius:16px;background:rgba(5,2,3,.98);box-shadow:0 18px 50px rgba(0,0,0,.65)}
#more-menu[hidden]{display:none}
#faucet[hidden]{display:none}
#more-menu,#faucet{color:#fff5f5}#more-menu h3{color:#ffd7da}#more-menu button{background:#1c070a;color:#fff;border:1px solid #6d2a31;text-shadow:none}#more-menu a{color:#ffd7da}
.faucet-main{display:flex;align-items:center;min-height:52px;padding:10px 12px;border:1px solid #ffb3b8;border-radius:12px;background:#4a060d;color:#fff!important;font-weight:900;text-decoration:none;text-shadow:none}
/* KATINET (Ivan 2026-12-29): our browser, featured in More. */
.katinet-card{display:block;padding:14px;border:1px solid #00e5ff;border-radius:16px;background:linear-gradient(135deg,#160607 0%,#2b060b 45%,#032830 100%);color:#fff!important;text-decoration:none;box-shadow:0 0 0 1px rgba(225,6,24,.45),0 12px 34px rgba(0,229,255,.14)}
.katinet-card:hover,.katinet-card:focus-visible{border-color:#e10618;outline:none}
.katinet-card .kn-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.katinet-card .kn-name{font-size:22px;font-weight:950;letter-spacing:.14em}
.katinet-card .kn-name b{color:#ff3b47}.katinet-card .kn-name i{color:#00e5ff;font-style:normal}
.katinet-card .kn-badge{flex:0 0 auto;padding:4px 9px;border:1px solid #00e5ff;border-radius:999px;color:#a5f3fc;font-size:11px;font-weight:900;letter-spacing:.08em}
.katinet-card .kn-sub{margin:7px 0 0;color:#f3e3e5;font-size:13.5px;line-height:1.5}
.katinet-card .kn-open{display:inline-flex;align-items:center;min-height:44px;margin-top:10px;padding:0 18px;border-radius:11px;background:#e10618;color:#fff;font-weight:950}
.katinet-card .kn-domains{margin:9px 0 0;color:#9be9f5;font-size:12px;font-weight:700;letter-spacing:.03em}
.faucet-note{margin:6px 0;font-size:13px;color:#f3e3e5}.faucet-repo{display:inline-flex;align-items:center;min-height:44px;font-size:13px}
#more-menu button,#faucet button{min-height:44px}
#faucet-link{display:inline-flex;align-items:center;min-height:44px}
#faucet-addr{font-size:16px;min-height:44px}
.bottomnav button,#more-menu button,#more-menu a,#faucet button{touch-action:manipulation}
/* Multi-chain inventory: isolated full-view workspace replacing the
   dashboard frame (own scroll, above nav/menu, below detail/boot). */
#inventory{position:fixed;inset:0;z-index:8700;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:calc(16px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom));background:#050203}
#inventory[hidden]{display:none}
#inventory button{min-height:44px;touch-action:manipulation}
#downloads{position:fixed;inset:0;z-index:8700;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:calc(16px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom));background:#050203}
#downloads[hidden]{display:none}
#downloads a.btn{display:inline-flex;align-items:center;min-height:44px;margin:4px 6px 4px 0}
.dl-card{border:1px solid #5c1119;border-radius:14px;padding:12px;margin:10px 0;background:rgba(20,4,6,.9)}
.dl-card p{margin:4px 0;font-size:13px}
.inv-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:12px}
.inv-card{border:1px solid #5c1119;border-radius:14px;padding:12px;background:rgba(20,4,6,.9)}
.inv-card h4{margin:0 0 4px;font-size:15px}
.inv-card p{margin:2px 0;font-size:13px}
`
const faucetHtml = `<div id="more-menu" hidden role="menu" aria-label="More sections and developer tools"><h3 style="margin:4px 0 8px;font-size:13px;letter-spacing:.08em">KATINET BROWSER</h3><p style="margin:0"><a class="katinet-card" href="https://rtbnxh.github.io/KATINET/" target="_blank" rel="noopener noreferrer" role="menuitem" aria-label="Open KATINET, the Katinternet browser"><span class="kn-top"><span class="kn-name"><b>KATI</b><i>NET</i></span><span class="kn-badge">TESTNET LIVE</span></span><span class="kn-sub" style="display:block">Katinternet — our own browser for our own domains. Type a name, it opens full-screen like a real website. Built-in web wallet + extensions inside.</span><span class="kn-open">Open KATINET &#8599;</span><span class="kn-domains" style="display:block">.kat &middot; .kom &middot; .hiphop &middot; .music &middot; .nexthustle &middot; + 18 more namespaces</span></a></p><h3 style="margin:14px 0 8px;font-size:13px;letter-spacing:.08em">TESTNET FAUCET · DEVELOPER TOOLS</h3><p style="margin:0"><a href="#faucet" id="faucet-link" class="faucet-main" role="menuitem">Testnet Faucet (KAT Testnet only) — main option</a></p><p class="faucet-note">Main faucet page on this portal. LIVE on KAT testnet via the stable gateway (gateway.8ie8ieengine.xyz): real 10 KAT drip, tkat1 only, 24h cooldown, IP+daily caps. No real funds/mainnet.</p><p style="margin:0"><a class="faucet-repo" href="https://github.com/RTBNXH/KAT-Five-Guardians" target="_blank" rel="noopener noreferrer" role="menuitem">GitHub repo (secondary option)</a></p><h3 style="margin:14px 0 8px;font-size:13px;letter-spacing:.08em">DOWNLOADS</h3><p style="margin:0 0 6px;font-size:13px"><a href="#downloads" id="downloads-link" role="menuitem" style="display:inline-flex;align-items:center;min-height:44px">Download KATORDINALS Wallet (desktop / Android / extension)</a></p><h3 style="margin:4px 0 8px;font-size:13px;letter-spacing:.08em">MORE</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px">${moreNav}</div><p style="margin:8px 0 0"><a href="paper-wallet.html" id="paper-wallet-link" role="menuitem" style="display:inline-flex;align-items:center;min-height:44px">KAT Paper Wallet Generator (offline, testnet default)</a></p><h3 style="margin:14px 0 8px;font-size:13px;letter-spacing:.08em">ASSETS</h3><p style="margin:0;font-size:13px"><a href="#inventory" id="inventory-link" role="menuitem">Multi-Chain Inventory (read-only)</a></p><p style="margin:0;font-size:13px"><a href="#kw-drawer" id="kw-drawer-link" role="menuitem">Wallet Portfolio (assets / receive / send)</a></p></div><section id="faucet" hidden aria-label="Testnet faucet"><h3>Testnet Faucet — main page</h3><p>LIVE — real claim broadcasts on KAT testnet via the stable gateway (10 KAT, caps, 24h cooldown, tkat1 only). If the faucet's funds are immature coinbase (under 101 confirmations) the claim refuses honestly and nothing is sent. No real funds/mainnet.</p><div class="kw-row"><label>Address <input id="faucet-addr" autocomplete="off" placeholder="tkat1..."></label><button type="button" class="btn hot" id="faucet-btn">Request drip</button><button type="button" class="btn" id="faucet-close">Close</button></div><div id="faucet-status" aria-live="polite">LIVE on KAT testnet · drip 10 KAT · 24h cooldown · caps apply.</div><p style="margin:8px 0 0"><a class="faucet-repo" href="https://github.com/RTBNXH/KAT-Five-Guardians" target="_blank" rel="noopener noreferrer">GitHub repo (secondary option)</a></p></section>`;

const downloadsHtml = `<section id="downloads" hidden aria-label="Download KATORDINALS Wallet"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">Download KATORDINALS Wallet</h3><button type="button" class="btn" id="downloads-close">Close</button></div><p><b>Pre-audit, testnet/regtest only — no real money.</b> Builds are unsigned: Windows SmartScreen will warn, Android is a debug APK (not on Google Play). Only download from the official RTBNXH GitHub, and check the SHA-256 checksum matches before installing. Nobody from RTBNXH will ever ask for your recovery words.</p><p>Direct downloads from release <b>v0.4.3</b>:</p><p><a class="btn" href="https://github.com/RTBNXH/KATORDINALS-WALLET/releases/tag/v0.4.3" target="_blank" rel="noopener noreferrer">Release page v0.4.3</a></p><div class="dl-card"><h4>Desktop — Windows</h4><p>katordinals-wallet-0.4.3-windows.zip · 4.8 MB · unsigned, needs WebView2 — unzip, keep exe + WebView2Loader.dll together</p><p>SHA-256: d4d2d0b7…b889e</p><a class="btn hot" href="https://github.com/RTBNXH/KATORDINALS-WALLET/releases/download/v0.4.3/katordinals-wallet-0.4.3-windows.zip">Download Windows zip</a><a class="btn" href="https://github.com/RTBNXH/KATORDINALS-WALLET/tree/main/desktop" target="_blank" rel="noopener noreferrer">Desktop guide</a><a class="btn" href="https://github.com/RTBNXH/KATORDINALS-WALLET/blob/main/desktop/RELEASE-MANIFEST.md" target="_blank" rel="noopener noreferrer">Manifest + checksum</a></div><div class="dl-card"><h4>Desktop — Linux</h4><p>katordinals-wallet-0.4.0-linux-x86_64 · 7.3 MB · unsigned · not attached to v0.4.3 release yet</p><p>SHA-256: 5bf420e6…04418</p><a class="btn" href="https://github.com/RTBNXH/KATORDINALS-WALLET/tree/main/desktop" target="_blank" rel="noopener noreferrer">Desktop guide</a></div><div class="dl-card"><h4>Android APK</h4><p>katordinals-wallet-0.4.0-debug.apk · 138 KB · debug-signed, not Play Store</p><p>SHA-256: fcf59708…cd583</p><a class="btn hot" href="https://github.com/RTBNXH/KATORDINALS-WALLET/releases/download/v0.4.3/katordinals-wallet-0.4.0-debug.apk">Download Android APK</a><a class="btn" href="https://github.com/RTBNXH/KATORDINALS-WALLET/tree/main/android" target="_blank" rel="noopener noreferrer">Android guide</a><a class="btn" href="https://github.com/RTBNXH/KATORDINALS-WALLET/blob/main/android/RELEASE-MANIFEST.md" target="_blank" rel="noopener noreferrer">Manifest + checksum</a></div><div class="dl-card"><h4>Browser extension</h4><p>katordinals-wallet-extension-v0.4.2.zip · 177 KB · load unpacked in Chrome/Edge/Opera/Brave. window.cat connects to this portal.</p><p>SHA-256: 26958374…422cf</p><a class="btn hot" href="https://github.com/RTBNXH/KATORDINALS-WALLET/releases/download/v0.4.3/katordinals-wallet-extension-v0.4.2.zip">Download extension zip</a><a class="btn" href="https://github.com/RTBNXH/KATORDINALS-WALLET/tree/main/browser-extension" target="_blank" rel="noopener noreferrer">Extension install guide</a></div></section>`;
const downloadsJs = `(function(){"use strict";var l=document.getElementById("downloads-link"),p=document.getElementById("downloads"),c=document.getElementById("downloads-close"),menu=document.getElementById("more-menu"),more=document.getElementById("nav-more");function close(){if(p)p.hidden=true;}function open(){renderNetChrome();showView("main");if(menu)menu.hidden=true;if(more)more.setAttribute("aria-expanded","false");if(!p)return;p.hidden=false;if(location.hash!=="#downloads")history.replaceState(null,"","#downloads");}if(l&&p)l.addEventListener("click",function(e){e.preventDefault();open();});if(c)c.addEventListener("click",function(){close();var sel=document.querySelector("[role=tab][aria-selected=true]");history.replaceState(null,"","#"+(sel?sel.id.replace("tab-",""):"overview"));if(more&&more.focus)more.focus({preventScroll:true});});document.addEventListener("keydown",function(e){if(e.key==="Escape")close();});document.querySelectorAll("[data-nav]").forEach(function(b){b.addEventListener("click",close);});window.addEventListener("hashchange",close);if(location.hash==="#downloads")history.replaceState(null,"","#overview");window.__katDownloads={open:open,close:close,releases:"https://github.com/RTBNXH/KATORDINALS-WALLET/releases"};})();`;
/* Wallet portfolio profile (DeWayn 2026-12-17): Connect opens
   this drawer — balance/assets/inscriptions/runes/activity from
   the gateway indexer, Receive (address + faucet), Send (packet
   v3, extension approval or built-in web-wallet signing,
   desktop = send in app). FORGE fee recipient is pinned; the
   profile verifies whether the connected wallet IS that
   recipient — a web page can never redirect fees. */
const drawerHtml = `<section id="kw-drawer" hidden aria-label="KAT wallet portfolio" style="position:fixed;top:0;right:0;bottom:0;width:min(400px,96vw);z-index:9600;overflow-y:auto;padding:14px 14px 76px;background:#0b0b0d;border-left:1px solid #2a2a2a;color:#fff;box-shadow:-18px 0 50px rgba(0,0,0,.65)">
<style>
.kwd-top{display:flex;gap:8px;align-items:center;justify-content:space-between}
.kwd-pill{border:1px solid #333;background:#17171a;border-radius:999px;padding:8px 12px;font-weight:800;font-size:13px;color:#fff}
.kwd-net{display:flex;align-items:center;gap:7px}
.kwd-emb{width:24px;height:24px;border-radius:50%;background:var(--kat-emblem) center/cover;flex:0 0 auto}
.kwd-acct{display:flex;align-items:center;gap:11px;width:100%;text-align:left;margin-top:12px;padding:12px;border:1px solid #26262b;border-radius:16px;background:#141417;color:#fff;cursor:pointer}
.kwd-ava{width:44px;height:44px;border-radius:50%;background:var(--kat-emblem) center/cover;border:2px solid #f5a623;flex:0 0 auto}
.kwd-addr{font-family:monospace;font-size:12px;color:#a3a3a3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px}
.kwd-gold{margin-top:12px;padding:16px;border-radius:18px;color:#1a1205;background:linear-gradient(135deg,#ffd97a,#f5a623 55%,#d97c06);box-shadow:0 10px 28px rgba(245,166,35,.25)}
.kwd-gold .lab{font-size:11px;font-weight:900;letter-spacing:.14em;display:flex;justify-content:space-between;align-items:center}
.kwd-eye{border:0;background:rgba(0,0,0,.14);border-radius:999px;min-width:40px;min-height:34px;font-size:16px;cursor:pointer}
.kwd-avail{display:flex;justify-content:space-between;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid rgba(0,0,0,.22);font-size:13px;font-weight:700}
.kwd-info{border:0;background:none;cursor:pointer;font-size:15px;padding:2px}
.kwd-unlock{border:0;border-radius:999px;background:#1a1205;color:#ffd97a;font-weight:900;padding:7px 14px;cursor:pointer}
.kwd-actions{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0}
.kwd-act{position:relative;border:1px solid #26262b;background:#141417;color:#fff;border-radius:16px;padding:12px 2px;font-weight:800;font-size:13px;cursor:pointer;min-height:64px}
.kwd-act span{display:block;font-size:20px;margin-bottom:3px}
.kwd-badge{position:absolute;top:6px;right:6px;background:#f5a623;color:#1a1205;border-radius:999px;font-size:10px;font-weight:900;padding:1px 6px}
.kwd-tabs{display:flex;gap:16px;border-bottom:1px solid #26262b;position:sticky;top:0;background:#0b0b0d;z-index:2}
.kwd-tabs button{border:0;background:none;color:#a3a3a3;font:inherit;font-weight:900;font-size:13px;letter-spacing:.04em;padding:10px 2px;cursor:pointer;border-bottom:3px solid transparent}
.kwd-tabs button.hot{color:#fff;border-bottom-color:#f5a623}
.kwd-filters{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0 2px}
.kwd-filters button{border:1px solid #333;background:#17171a;color:#d4d4d4;border-radius:999px;padding:6px 11px;font-weight:700;font-size:12px;cursor:pointer}
.kwd-filters button.hot{background:#f5a623;color:#1a1205;border-color:#f5a623}
.kwd-card{margin-bottom:12px;padding:14px;background:#141417;border:1px solid #26262b;border-radius:16px}
.kwd-note{font-size:13px;color:#a3a3a3;line-height:1.55}
.kwd-bottom{position:fixed;bottom:0;right:0;width:min(400px,96vw);display:grid;grid-template-columns:repeat(4,1fr);background:#101013;border-top:1px solid #26262b;z-index:3}
.kwd-bottom button{border:0;background:none;color:#a3a3a3;font:inherit;font-weight:800;font-size:12px;padding:9px 2px calc(9px + env(safe-area-inset-bottom));cursor:pointer}
.kwd-bottom button span{display:block;font-size:19px}
.kwd-bottom button.hot{color:#f5a623}
.kwd-back{border:0;background:none;color:#f5a623;font:inherit;font-weight:900;cursor:pointer;padding:6px 0;min-height:44px}
.kwd-tabs button{position:relative;min-height:44px;transition:color .18s ease,border-color .18s ease}.kwd-tabs button.hot:after{content:"";position:absolute;left:50%;bottom:3px;width:5px;height:5px;border-radius:50%;background:#f5a623;transform:translateX(-50%)}
.kwd-filters button,.kwd-bottom button,.kwd-info,.kwd-eye,.kwd-unlock{min-height:44px}.kwd-act,.kwd-pill,.kwd-acct button{transition:transform .16s ease,border-color .16s ease}.kwd-act:active,.kwd-pill:active{transform:scale(.97)}
.kwd-view-in{animation:kwd-in .22s ease}@keyframes kwd-in{from{opacity:0;transform:translateX(8px)}to{opacity:1;transform:none}}
.kwd-addrtype{margin-top:10px;border:1px solid rgba(0,0,0,.35);background:rgba(0,0,0,.14);border-radius:999px;min-height:44px;padding:8px 13px;font:inherit;font-weight:900;color:#1a1205;cursor:pointer}
.kwd-sheet-wrap{position:fixed;inset:0;z-index:9700;display:flex;align-items:flex-end;justify-content:center}.kwd-sheet-wrap[hidden]{display:none}.kwd-scrim{position:absolute;inset:0;background:rgba(0,0,0,.68);animation:kwd-fade .2s ease}.kwd-sheet{position:relative;width:min(400px,100%);max-height:72dvh;overflow-y:auto;background:#17171a;border:1px solid #333;border-radius:22px 22px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));animation:kwd-up .26s ease;box-shadow:0 -18px 50px rgba(0,0,0,.65)}.kwd-sheet-head{display:flex;align-items:center;justify-content:space-between}.kwd-sheet-head h3{margin:0}.kwd-sheet-x{min-width:44px;min-height:44px;border:0;background:none;color:#fff;font-size:24px;cursor:pointer}.kwd-option{display:flex;align-items:center;gap:11px;width:100%;min-height:68px;text-align:left;margin-top:10px;padding:13px;border:1px solid #333;border-radius:16px;background:#101013;color:#fff;font:inherit;cursor:pointer;transition:border-color .16s ease,transform .16s ease}.kwd-option.sel{border-color:#f5a623;box-shadow:0 0 0 1px #f5a623}.kwd-option[disabled]{opacity:.48;cursor:not-allowed}.kwd-option small{display:block;color:#a3a3a3;margin-top:3px}.kwd-option .kwd-check{margin-left:auto;color:#f5a623;font-weight:900;font-size:20px}
.kwd-send-stages{display:flex;gap:5px;flex-wrap:wrap;margin:10px 0}.kwd-send-stages span{border:1px solid #333;border-radius:999px;padding:5px 8px;font-size:11px;color:#a3a3a3}.kwd-send-stages b{color:#f5a623}.kwd-success{border:1px solid #166534;background:#052e16;border-radius:14px;padding:12px;color:#bbf7d0;word-break:break-all}
@keyframes kwd-up{from{transform:translateY(100%)}to{transform:none}}@keyframes kwd-fade{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.kwd-view-in,.kwd-sheet,.kwd-scrim{animation:none}.kwd-tabs button,.kwd-act,.kwd-pill,.kwd-option{transition:none}}

.kwd-send-head{display:flex;align-items:center;gap:11px}.kwd-send-ico{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#ffd97a,#d97c06);color:#1a1205;font-weight:900;font-size:20px;flex:0 0 auto}
.kwd-seg{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:12px 0}.kwd-seg button{min-height:44px;border:1px solid #333;border-radius:999px;background:#101013;color:#a3a3a3;font:inherit;font-weight:900;cursor:pointer}.kwd-seg button.sel{background:#f5a623;color:#1a1205;border-color:#f5a623}
.kwd-field{display:block;margin:14px 0 4px;font-weight:900}.kwd-fieldrow{display:flex;gap:6px;margin-top:6px}.kwd-fieldrow input{flex:1;min-width:0;min-height:48px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:12px;padding:11px;font:inherit}.kwd-fieldrow input.mono{font-family:monospace;font-size:12px}
.kwd-fieldrow button{min-height:48px;border:1px solid #444;border-radius:12px;background:#1c1c20;color:#ffd97a;font:inherit;font-weight:900;padding:0 12px;cursor:pointer}
.kwd-fieldrow input.kwd-invalid{border-color:#ef4444;box-shadow:0 0 0 1px #ef4444}.kwd-fieldrow input.kwd-valid{border-color:#22c55e}
.kwd-msg{min-height:20px;margin:5px 0;font-size:13px;color:#a3a3a3}.kwd-msg.err{color:#fca5a5}.kwd-msg.ok{color:#86efac}.kwd-msg.warn{color:#fcd34d}
.kwd-resolved{border:1px solid #166534;background:#052e16;border-radius:12px;padding:10px;font-size:13px;word-break:break-all}
.kwd-fees{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:6px}.kwd-fee{min-height:76px;border:1px solid #333;border-radius:14px;background:#101013;color:#fff;font:inherit;cursor:pointer;padding:8px 3px;transition:border-color .16s ease,background .16s ease}.kwd-fee b{display:block;font-size:13px}.kwd-fee span{display:block;color:#a3a3a3;font-size:11px;margin-top:3px;line-height:1.35;white-space:pre-line}.kwd-fee.sel{border-color:#f5a623;background:rgba(245,166,35,.16);box-shadow:0 0 0 1px #f5a623}.kwd-fee.sel b{color:#ffd97a}
.kwd-next{width:100%;min-height:54px;margin-top:14px;border:0;border-radius:999px;background:#3f3f46;color:#d4d4d4;font:inherit;font-weight:900;font-size:16px;cursor:not-allowed}.kwd-next.ready{background:linear-gradient(135deg,#ffd97a,#f5a623);color:#1a1205;cursor:pointer}
.kwd-review{border:1px solid #f5a623;background:#171207;border-radius:16px;padding:14px;margin-top:14px}.kwd-review pre{white-space:pre-wrap;word-break:break-all;font:13px/1.6 system-ui,sans-serif;margin:8px 0}
.kwd-rowbtns{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.kwd-rowbtns button{min-height:48px;flex:1}
.kwd-qr{width:218px;max-width:100%;margin:14px auto;background:#fff;border-radius:18px;padding:10px;cursor:pointer;text-align:center;color:#111}.kwd-qr canvas{width:100%;height:auto;display:block}
.kwd-hist{display:block;width:100%;text-align:left;border:1px solid #2a2a2a;border-radius:14px;background:#141417;color:#fff;padding:12px;margin:0 0 9px;font:inherit;cursor:pointer;min-height:64px}.kwd-hist small{display:block;color:#a3a3a3;margin-top:4px;word-break:break-all}.kwd-hist .st{float:right;font-weight:900;color:#fcd34d}.kwd-hist .st.conf{color:#86efac}.kwd-hist .st.fail{color:#fca5a5}
.kwd-scan{width:100%;border-radius:14px;background:#000;margin-top:8px}
@media(prefers-reduced-motion:reduce){.kwd-fee,.kwd-next{transition:none}}

.kwd-home-sec{display:flex;align-items:center;justify-content:space-between;margin:16px 0 8px;font-weight:900;font-size:15px}
.kwd-home-sec button{border:0;background:none;color:#f5a623;font:inherit;font-weight:900;cursor:pointer;min-height:44px}
.kwd-chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px}
.kwd-chip{flex:0 0 auto;display:flex;align-items:center;gap:8px;border:1px solid #26262b;background:#141417;color:#fff;border-radius:999px;padding:8px 12px;font:inherit;font-weight:800;font-size:12px;cursor:pointer;min-height:44px}
.kwd-chip img{width:26px;height:26px;border-radius:50%;object-fit:cover}
.kwd-histgroup{font-size:12px;font-weight:900;color:#a3a3a3;letter-spacing:.08em;margin:12px 0 6px}
.kwd-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
@media(max-width:380px){.kwd-grid3{grid-template-columns:repeat(2,1fr)}}
.kwd-insc{border:1px solid #2a2a2a;border-radius:14px;background:#141417;color:#fff;padding:0;overflow:hidden;cursor:pointer;text-align:left;font:inherit;width:100%}
.kwd-insc .pv{position:relative;height:110px;background:#000;overflow:hidden}
.kwd-insc .pv>*{width:100%;height:100%}
.kwd-sats{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.72);color:#fff;border-radius:8px;padding:2px 7px;font-size:11px;font-weight:900}
.kwd-insc .ft{padding:7px 9px;font-size:12px}
.kwd-insc .ft b{color:#f5c542;display:block;font-size:13px}
.kwd-insc .ft span{color:#a3a3a3}
.kwd-rune-row{display:flex;align-items:center;gap:11px;width:100%;text-align:left;border:1px solid #26262b;background:#1b1b1f;color:#fff;border-radius:16px;padding:12px;margin:0 0 9px;font:inherit;cursor:pointer;min-height:64px}
.kwd-rune-row .lg{width:44px;height:44px;border-radius:50%;overflow:hidden;background:#000;flex:0 0 auto;display:grid;place-items:center}
.kwd-rune-row .lg>*{width:100%;height:100%}
.kwd-rune-row .nm{flex:1;min-width:0}
.kwd-rune-row .nm b{color:#f5c542;display:block;overflow-wrap:anywhere}
.kwd-rune-row .nm small,.kwd-rune-row .rt small{display:block;color:#a3a3a3}
.kwd-rune-row .rt{text-align:right;font-weight:900}
.kwd-dom-row{display:flex;align-items:center;gap:11px;width:100%;text-align:left;border:1px solid #26262b;background:#1b1b1f;color:#fff;border-radius:16px;padding:12px;margin:0 0 9px;font:inherit;cursor:pointer;min-height:60px}
.kwd-dom-row b{flex:1;overflow-wrap:anywhere}
.kwd-dom-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-bottom:12px}
.kwd-plot-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-bottom:12px}
.kwd-plot-card{border:1px solid #f4c542;border-radius:12px;padding:7px;background:#141005;display:flex;flex-direction:column;gap:3px}
.kwd-plot-card.pending{border-color:#ff7a00}
.kwd-plot-card.superseded{border-color:#5c1a21}
.kwd-plot-thumb{width:100%;height:92px;object-fit:contain;display:block;border-radius:8px;background:#0a0a0c}
.kwd-plot-name{font-weight:900;color:#f2e9e4;font-size:14px;line-height:1.25;overflow-wrap:anywhere}
.kwd-plot-sub{font-size:11.5px;line-height:1.35;color:#9a9aa5;overflow-wrap:anywhere}
.kwd-plot-sub.gold{color:#f4c542;font-weight:700}
.kwd-plot-sub.pending{color:#ff7a00;font-weight:700}
.kwd-plot-link{align-self:flex-start;background:none;border:none;color:#f4c542;font-weight:700;cursor:pointer;padding:2px 0;text-align:left;font-size:12.5px;min-height:34px;display:inline-flex;align-items:center}
.kwd-plot-actions{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}
.kwd-plot-actions button{flex:1 1 40%;min-height:36px;font-size:12.5px;padding:4px 6px}
.kwd-dom-card{--h:45;border:1px solid #26262b;background:#1b1b1f;color:#fff;border-radius:16px;padding:0;overflow:hidden;cursor:pointer;text-align:left;font:inherit;width:100%}
.kwd-dom-card:focus-visible{outline:2px solid #f5a623;outline-offset:2px}
.kwd-dom-pv{height:60px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;background:radial-gradient(220px 90px at 50% 0,hsla(var(--h),85%,55%,.38),transparent),#0c0c0f;pointer-events:none}
.kwd-dom-mono{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-weight:900;font-size:12px;color:#fff;background:radial-gradient(circle at 32% 28%,hsl(var(--h),90%,60%),hsl(var(--h),85%,30%) 72%);border:2px solid hsl(var(--h),90%,68%)}
.kwd-dom-pvcap{font-size:10px;font-weight:900;letter-spacing:.09em;color:#e4e4e7}
.kwd-dom-ft{padding:6px 8px 8px}
.kwd-dom-ft b{color:#f5c542;display:block;font-size:13.5px;line-height:1.25;overflow-wrap:anywhere}
.kwd-dom-tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;align-items:center}
.kwd-dom-chip{border:1px solid hsl(var(--h),80%,52%);color:hsl(var(--h),92%,74%);border-radius:999px;padding:1px 7px;font-size:10px;font-weight:900}
.kwd-dom-badge{border:1px solid #f5a623;color:#ffd97a;border-radius:999px;padding:1px 7px;font-size:10px;font-weight:900}
.kwd-dom-meta{display:block;color:#a3a3a3;font-size:11px;margin-top:4px;line-height:1.35}
.kwd-badge2{border:1px solid #f5a623;color:#ffd97a;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:900}
.kwd-search{display:flex;gap:6px;margin:10px 0}
.kwd-search input{flex:1;min-width:0;min-height:48px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:12px;padding:11px;font:inherit}
.kwd-search button{min-height:48px;border:0;border-radius:12px;background:linear-gradient(135deg,#ffd97a,#f5a623);color:#1a1205;font:inherit;font-weight:900;padding:0 16px;cursor:pointer}
.kwd-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.kwd-stats div{border:1px solid #26262b;background:#141417;border-radius:14px;padding:11px}
.kwd-stats b{display:block;font-size:18px}
.kwd-stats span{color:#a3a3a3;font-size:12px;font-weight:700}
.kwd-feat{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.kwd-feat button{border:1px solid #26262b;background:#141417;color:#fff;border-radius:16px;padding:14px 10px;font:inherit;font-weight:900;cursor:pointer;min-height:74px;text-align:left}
.kwd-feat button span{display:block;font-size:22px;margin-bottom:4px}
.kwd-feat button small{display:block;color:#a3a3a3;font-weight:700;margin-top:2px}
.kwd-setrow{display:flex;align-items:center;gap:11px;width:100%;text-align:left;border:0;border-bottom:1px solid #26262b;background:none;color:#fff;padding:13px 4px;font:inherit;font-weight:800;cursor:pointer;min-height:56px}
.kwd-setrow small{display:block;color:#a3a3a3;font-weight:600}
.kwd-setrow .chev{margin-left:auto;color:#a3a3a3;font-size:18px}
.kwd-setgroup{border:1px solid #26262b;background:#141417;border-radius:16px;padding:2px 12px;margin-bottom:12px}
.kwd-dtable{border:1px solid #26262b;background:#141417;border-radius:16px;padding:2px 12px;margin-top:12px}
.kwd-drow{display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid #26262b;font-size:13px}
.kwd-drow:last-child{border-bottom:0}
.kwd-drow span{color:#a3a3a3;font-weight:700;flex:0 0 auto}
.kwd-drow b{text-align:right;overflow-wrap:anywhere;font-weight:800}
.kwd-drow button{border:0;background:none;color:#f5a623;font:inherit;font-weight:900;cursor:pointer}
.kwd-bigprev{position:relative;border-radius:16px;overflow:hidden;background:#000;border:1px solid #2a2a2a}
.kwd-bigprev .pv{height:300px}.kwd-bigprev .pv>*{width:100%;height:100%}
.kwd-halo{width:92px;height:92px;border-radius:50%;margin:18px auto 10px;display:grid;place-items:center;background:radial-gradient(circle,#14532d 0%,#052e16 62%,transparent 63%);border:3px solid #22c55e;color:#4ade80;font-size:44px;font-weight:900}
.kwd-review-head{border-radius:14px;padding:13px;color:#1a1205;background:linear-gradient(135deg,#ffd97a,#f5a623 55%,#d97c06);font-weight:900}
.kwd-ov{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.kwd-ov div{border:1px solid #7c5a10;background:#241a05;border-radius:12px;padding:10px}
.kwd-ov b{display:block;font-size:16px;color:#ffd97a}
.kwd-ov span{color:#d6c08a;font-size:12px;font-weight:800}
.kwd-psbt{margin-top:10px}.kwd-psbt summary{cursor:pointer;font-weight:900;color:#ffd97a;min-height:44px;display:flex;align-items:center}
.kwd-psbt pre{white-space:pre-wrap;word-break:break-all;font-size:11px;color:#d4d4d4}
.kwd-fee[data-kw-fee="slow"]{box-shadow:inset 0 3px 0 #ef4444}
.kwd-fee[data-kw-fee="fast"]{box-shadow:inset 0 3px 0 #2dd4bf}
.kwd-rbf{display:flex;gap:8px;align-items:flex-start;border:1px solid #26262b;background:#101013;border-radius:12px;padding:10px;font-size:13px;margin-top:10px}
#kw-drawer.kwd-wide{width:min(780px,97vw)}
#kw-drawer.kwd-wide .kwd-bottom{width:min(780px,97vw)}
.kwd-utxo{display:flex;justify-content:space-between;gap:10px;border:1px solid #26262b;background:#141417;border-radius:14px;padding:11px;margin:0 0 8px;font-size:12px;overflow-wrap:anywhere}
.kwd-ab-in{width:100%;min-height:46px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:10px;font:inherit;margin-top:6px}

</style>
<div class="kwd-top"><span class="kwd-pill">HD Wallet #1</span><button type="button" class="kwd-pill kwd-net" data-kw-sheet="network" aria-label="Select network, KAT Testnet selected"><span class="kwd-emb"></span>KAT Testnet ▾</button><button type="button" class="btn" id="kw-drawer-expand" aria-label="Expand or narrow wallet panel">⤢ Expand</button><button type="button" class="btn" id="kw-drawer-close">Close</button></div>
<p id="kw-net-note" class="kwd-note" hidden>Network locked to KAT Testnet (kat:testnet) · tkat1… · mainnet not live, testnet coins have NO value. <button type="button" class="kwd-info" data-kw-info="kw-net-note" aria-label="Close network info">✕</button></p>
<div class="kwd-acct"><span class="kwd-ava"></span><span style="flex:1;min-width:0"><b>Account 1</b><br><span id="kw-drawer-pill" class="kwd-addr" style="display:block">Not connected · tkat1…</span></span><button type="button" class="btn" id="kw-drawer-copy" aria-label="Copy address">⧉</button><button type="button" class="btn" data-kw-sheet="account" aria-label="Select account">›</button></div>
<div class="kwd-gold"><div class="lab"><span>TOTAL BALANCE · TESTNET · NO VALUE</span><button type="button" class="kwd-eye" id="kw-drawer-eye" aria-label="Hide or show balances">👁</button></div>
<p id="kw-drawer-balance" style="font-size:30px;font-weight:900;margin:6px 0 2px">UNKNOWN</p>
<p id="kw-drawer-summary" style="font-size:13px;font-weight:800;margin:0">KAT UNKNOWN · Inscriptions UNKNOWN · KATRUNES UNKNOWN</p>
<p id="kw-drawer-sub" style="font-size:12px;margin:5px 0 0;color:#4a3205">Connect a wallet to see live testnet portfolio.</p><button type="button" class="kwd-addrtype" id="kw-addrtype-btn" data-kw-sheet="address">Taproot · tkat1p… ▾</button>
<div class="kwd-avail"><span>Available<br><b id="kw-avail">UNKNOWN</b></span><span>Unavailable <button type="button" class="kwd-info" data-kw-info="kw-protected" aria-label="What is unavailable balance">ⓘ</button><br><b id="kw-unavail">UNKNOWN</b></span><button type="button" class="kwd-unlock" id="kw-protected-open">Unlock</button></div></div>
<div id="kw-protected" class="kwd-card" hidden style="margin-top:12px"><b>Protected UTXOs — explain / manage</b><p class="kwd-note">Unavailable = value locked inside inscription / rune / domain UTXOs (plus immature coinbase). Send and FORGE never silently spend or sweep these — cardinal UTXOs pay fees. Unlocking here only explains and manages: to move an asset, use its own transfer flow and approve the exact asset. Spending a protected UTXO as plain KAT can burn the inscription/KatRune/domain on it.</p><p id="kw-drawer-proof" style="color:#10b981;font-size:13px">Cardinal UTXOs pay fees. Inscribed/KatRune UTXOs are protected and never selected.</p><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn" data-kw-goto-tab="inscriptions">KATORDINALS</button><button type="button" class="btn" data-kw-goto-tab="runes">KATRUNES</button><button type="button" class="btn" data-kw-goto-tab="domains">Domains</button><button type="button" class="btn hot" data-kw-info="kw-protected">Keep protected ✓</button></div></div>
<div class="kwd-actions"><button type="button" class="kwd-act" id="kw-drawer-receive-btn"><span>⬇</span>Receive</button><button type="button" class="kwd-act" id="kw-drawer-send-btn"><span>⬆</span>Send</button><button type="button" class="kwd-act" id="kw-act-utxo"><span>▤</span>UTXO<span class="kwd-badge" id="kw-utxo-badge" title="UTXOs">?</span></button><button type="button" class="kwd-act" id="kw-act-more"><span>•••</span>More</button></div>
<div id="kw-view-main">
<div class="kwd-home-sec"><span>Assets</span><button type="button" id="kw-home-all-assets">All Assets ›</button></div>
<div class="kwd-chips" id="kw-home-chips"><span class="kwd-note">UNKNOWN — connect a wallet.</span></div>
<div class="kwd-home-sec"><span>History</span></div>
<div id="kw-home-history"><p class="kwd-note">UNKNOWN — connect a wallet to see history.</p></div>
</div>
<div id="kw-view-assets" hidden>
<div style="display:flex;align-items:center;justify-content:space-between"><h3 style="margin:4px 0">Assets</h3><button type="button" class="kwd-pill kwd-net" data-kw-sheet="network" aria-label="Select network, KAT Testnet selected"><span class="kwd-emb"></span>KAT Testnet ▾</button></div>
<div id="kw-asset-selector" role="group" aria-label="Asset selector" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0"><button type="button" class="btn" data-kw-asset-sel="assets">KAT<br><small>UNKNOWN</small></button><button type="button" class="btn" data-kw-asset-sel="runes">KATRUNES<br><small>UNKNOWN</small></button><button type="button" class="btn" data-kw-asset-sel="inscriptions">KATORDINALS<br><small>UNKNOWN</small></button><button type="button" class="btn" data-kw-asset-sel="plots">KATLAS<br><small>UNKNOWN</small></button><button type="button" class="btn" data-kw-asset-sel="characters">Characters<br><small>UNKNOWN</small></button><button type="button" class="btn" data-kw-asset-sel="domains">Domains .kat/.kom/.rom/.8ie<br><small>UNKNOWN</small></button></div><p class="kwd-note">Protected KatRune/Katordinal/domain/KATLAS UTXOs never fund plain KAT sends — move an asset only via its own exact-asset flow. UNKNOWN = gateway has not reported it; nothing invented.</p>
<div class="kwd-tabs" role="tablist" aria-label="Wallet assets"><button type="button" class="hot" data-kw-drawer-tab="inscriptions">KATORDINALS</button><button type="button" data-kw-drawer-tab="runes">KATRUNES</button><button type="button" data-kw-drawer-tab="domains">Domains</button><button type="button" data-kw-drawer-tab="plots">Plots</button><button type="button" data-kw-drawer-tab="characters">Characters</button></div>
<div class="kwd-filters" aria-label="Asset filters"><button type="button" data-kw-filter="assets">All</button><button type="button" data-kw-filter="inscriptions">Inscriptions</button><button type="button" data-kw-filter="runes">KATRUNES</button><button type="button" data-kw-filter="domains">Domains</button><button type="button" data-kw-filter="plots">Plots</button><button type="button" data-kw-filter="characters">Characters</button><button type="button" data-kw-filter="activity">Activity</button></div>
<div id="kw-drawer-body" aria-live="polite" style="margin-top:12px;font-size:14px;white-space:pre-wrap;word-break:break-word">UNKNOWN — connect a wallet.</div>
</div>
<div id="kw-view-discover" hidden>
<div style="display:flex;align-items:center;justify-content:space-between"><h3 style="margin:4px 0">Discover</h3><button type="button" class="kwd-pill kwd-net" data-kw-sheet="network" aria-label="Select network, KAT Testnet selected"><span class="kwd-emb"></span>KAT Testnet ▾</button></div>
<div class="kwd-search"><input id="kw-disc-q" autocomplete="off" spellcheck="false" placeholder="Search Address / TXID" aria-label="Search address or transaction id"><button type="button" id="kw-disc-go" aria-label="Search in Explorer">→</button></div>
<p id="kw-disc-msg" class="kwd-msg" aria-live="polite"></p>
<b>Live chain · KAT Testnet</b>
<div class="kwd-stats" style="margin-top:8px"><div><b id="kw-stat-height">UNKNOWN</b><span>Height</span></div><div><b id="kw-stat-peers">UNKNOWN</b><span>Peers</span></div><div><b id="kw-stat-mempool">UNKNOWN</b><span>Mempool txs</span></div><div><b id="kw-stat-insc">UNKNOWN</b><span>Total inscriptions</span></div><div><b id="kw-stat-runes">UNKNOWN</b><span>Total runes</span></div><div><b id="kw-stat-domains">UNKNOWN</b><span>Total .kat domains</span></div></div>
<p class="kwd-note">Totals are live gateway counts only — no invented 24h tx or address counts.</p>
<b>8IE8IE Engine features</b>
<div class="kwd-feat"><button type="button" data-kw-feat="forge"><span>⚒</span>FORGE Inscribe<small>Forge KatKATRUNES (etch) · inscribe files</small></button><button type="button" data-kw-feat="market"><span>🛒</span>Marketplace<small>Signed listings, on-chain settle</small></button><button type="button" data-kw-feat="katordinals"><span>▦</span>KATORDINALS<small>Your inscriptions</small></button><button type="button" data-kw-feat="domains"><span>🌐</span>Domains Indexer<small>.kat names + websites</small></button><button type="button" data-kw-feat="paper"><span>🧾</span>Paper Wallet<small>Offline generator</small></button><button type="button" data-kw-feat="faucet"><span>💧</span>Faucet<small>10 test KAT / 24h</small></button></div>
</div>
<div id="kw-view-utxo" hidden><button type="button" class="kwd-back" data-kw-view="main">‹ Wallet</button>
<div class="kwd-card"><b>UTXO Manager</b><p class="kwd-note">Every UTXO on Account 1 from the gateway portfolio. Protected = inscription / rune / domain UTXOs — Send and FORGE never spend them as plain KAT. Immature coinbase cannot be spent yet.</p><div id="kw-utxo-list"><p class="kwd-note">UNKNOWN — connect a wallet.</p></div></div></div>
<div id="kw-view-insc" hidden><button type="button" class="kwd-back" data-kw-view="assets">‹ Assets</button><div id="kw-insc-detail"></div></div>
<div id="kw-view-rune" hidden><button type="button" class="kwd-back" data-kw-view="assets">‹ Assets</button><div id="kw-rune-detail"></div></div>
<div id="kw-view-abook" hidden><button type="button" class="kwd-back" data-kw-view="settings">‹ Settings</button>
<div class="kwd-card"><b>Address Book</b><p class="kwd-note">Saved on this device only. Names + addresses — never keys or seeds.</p><div id="kw-ab-list"></div>
<label class="kwd-field" for="kw-ab-name">Name</label><input class="kwd-ab-in" id="kw-ab-name" autocomplete="off" placeholder="e.g. Treasury">
<label class="kwd-field" for="kw-ab-addr">Address or name (.kat)</label><input class="kwd-ab-in" id="kw-ab-addr" autocomplete="off" spellcheck="false" placeholder="tkat1p… or name.kat">
<p id="kw-ab-msg" class="kwd-msg" aria-live="polite"></p>
<button type="button" class="btn hot" id="kw-ab-add" style="width:100%;min-height:48px">Save contact</button></div></div>
<div id="kw-view-receive" hidden><button type="button" class="kwd-back" data-kw-view="main">‹ Wallet</button>
<div id="kw-drawer-receive" class="kwd-card"><div class="kwd-send-head"><span class="kwd-send-ico">K</span><span><b style="font-size:19px" id="kw-receive-title">Receive KAT</b><br><span class="kwd-note" id="kw-receive-sub">Account 1 · KAT Testnet · Taproot tkat1p</span></span></div>
<div id="kw-receive-qr" class="kwd-qr" role="button" tabindex="0" aria-label="Receive QR code, tap to copy address"><span class="kwd-note">QR loading…</span></div>
<p class="kwd-note" style="text-align:center">Tap QR or address to copy. Only send <b>KAT testnet</b> to this address — mainnet kat1 / Bitcoin sends cannot be recovered here. Testnet coins have NO value.</p>
<p id="kw-drawer-addr" role="button" tabindex="0" title="Tap to copy address" style="font-family:monospace;font-size:12px;word-break:break-all;text-align:center;cursor:pointer"></p>
<div class="kwd-rowbtns"><button type="button" class="btn hot" data-kw-copy2="1">Copy address</button><button type="button" class="btn" id="kw-receive-share">Share</button><button type="button" class="btn" id="kw-drawer-faucet">Claim 10 KAT faucet</button></div>
<p id="kw-drawer-faucet-out" aria-live="polite" style="font-size:13px"></p></div></div>
<div id="kw-view-send" hidden><button type="button" class="kwd-back" data-kw-view="main">‹ Wallet</button>
<div id="kw-drawer-send" class="kwd-card" data-send-flow="kat">
<div class="kwd-send-head"><span class="kwd-send-ico" aria-hidden="true">K</span><span style="flex:1"><b style="font-size:20px" id="kw-send-title">Send KAT</b><br><span class="kwd-note" id="kw-send-sub">KAT Testnet · Account 1 · testnet, NO value</span></span><button type="button" class="kwd-info" data-kw-info="kw-send-note" aria-label="Send safety info">ⓘ</button></div>
<div class="kwd-seg" role="group" aria-label="Send asset" id="kw-send-seg"><button type="button" class="sel" id="kw-send-asset-kat" aria-pressed="true">● KAT</button><button type="button" id="kw-drawer-rune-send-btn" aria-pressed="false">KATRUNES</button></div>
<div class="kwd-send-stages" aria-label="Send steps"><span><b>1</b> Asset</span><span><b>2</b> Recipient + amount</span><span><b>3</b> Fee</span><span><b>4</b> Review</span><span><b>5</b> Sign</span><span><b>6</b> Pending</span></div>
<p id="kw-send-note" class="kwd-note" hidden>tkat1p or name.kat only — mainnet kat1 rejected. Inscription/KatRune/domain UTXOs are protected, never spent as plain KAT. Sends are irreversible once broadcast.</p>
<div style="display:flex;justify-content:space-between;align-items:flex-end"><label class="kwd-field" for="kw-send-dest">Recipient</label><button type="button" id="kw-send-abook" style="border:0;background:none;color:#f5a623;font:inherit;font-weight:900;cursor:pointer;min-height:44px">Address Book ›</button></div>
<div class="kwd-fieldrow"><input id="kw-send-dest" class="mono" autocomplete="off" spellcheck="false" placeholder="Address or name (.kat)" aria-describedby="kw-send-dest-msg"><button type="button" id="kw-send-paste">Paste</button><button type="button" id="kw-send-scan">Scan QR</button></div>
<p id="kw-send-dest-msg" class="kwd-msg" aria-live="polite"></p>
<div id="kw-send-resolved" class="kwd-resolved" hidden></div>
<video id="kw-send-scan-video" class="kwd-scan" hidden playsinline muted aria-label="QR scanner camera"></video>
<div class="kwd-rowbtns"><button type="button" class="btn" id="kw-send-scan-stop" hidden>Stop scanner</button></div>
<label class="kwd-field" for="kw-send-amount" id="kw-send-amount-label">Amount (KAT)</label>
<div class="kwd-fieldrow"><input id="kw-send-amount" inputmode="decimal" autocomplete="off" placeholder="0.00000000" aria-describedby="kw-send-amount-msg kw-send-available"><button type="button" id="kw-send-max">MAX</button></div>
<p id="kw-send-available" class="kwd-msg">Available UNKNOWN — connect wallet / refresh portfolio. Protected balance is not available.</p>
<p id="kw-send-unavail" class="kwd-msg">Unavailable UNKNOWN — protected inscription/KatRune/domain UTXOs are never spent as plain KAT. Tap Unlock on the balance card to explain / manage them.</p>
<p id="kw-send-amount-msg" class="kwd-msg" aria-live="polite"></p>
<div class="kwd-field" id="kw-send-fee-label">Network fee <span class="kwd-note">(estimate, not a guarantee)</span></div>
<div class="kwd-fees" role="group" aria-labelledby="kw-send-fee-label">
<button type="button" class="kwd-fee" data-kw-fee="slow" aria-pressed="false"><b>Slow</b><span data-fee-detail>—</span></button>
<button type="button" class="kwd-fee sel" data-kw-fee="avg" aria-pressed="true"><b>✓ Avg</b><span data-fee-detail>—</span></button>
<button type="button" class="kwd-fee" data-kw-fee="fast" aria-pressed="false"><b>Fast</b><span data-fee-detail>—</span></button>
<button type="button" class="kwd-fee" data-kw-fee="custom" aria-pressed="false"><b>Custom</b><span data-fee-detail>Set rate</span></button></div>
<input type="hidden" id="kw-send-rate" value="2">
<p id="kw-send-fee-note" class="kwd-msg" aria-live="polite">Fee tiers loading from live mempool…</p>
<div class="kwd-rbf"><span aria-hidden="true">↻</span><span><b>Replace-by-fee (RBF)</b><br><span class="kwd-note">The built-in web wallet signs sends with RBF signalling (sequence 0xfffffffd), so a stuck send can later be replaced at a higher fee. A one-tap fee-bump button is NOT BUILT yet — labelled honestly, not faked.</span></span></div>
<button type="button" class="kwd-next" id="kw-send-prepare" disabled>Next</button>
<p id="kw-send-next-reason" class="kwd-msg" aria-live="polite">Enter a valid recipient and amount.</p>
<div id="kw-send-review-box" class="kwd-review" hidden><div class="kwd-review-head"><span style="font-size:17px">✦ Send KAT</span><span style="float:right">KAT Testnet</span></div>
<div id="kw-review-rows" class="kwd-dtable" style="background:#101013"></div>
<b style="display:block;margin-top:12px">Transaction Overview</b>
<div class="kwd-ov"><div><span>Network Fee</span><b id="kw-review-fee">UNKNOWN</b></div><div><span>Fee Rate</span><b id="kw-review-rate">UNKNOWN</b></div></div>
<div id="kw-review-io"></div>
<details class="kwd-psbt"><summary>PSBT Data — exact review packet</summary><pre id="kw-send-review" data-send-stage="review" aria-live="polite"></pre></details>
<p class="kwd-msg warn">⚠ Verify the full recipient address. Once broadcast this cannot be reversed or cancelled.</p>
<div class="kwd-rowbtns"><button type="button" class="btn" id="kw-send-edit">Reject</button><button type="button" class="btn hot" id="kw-send-confirm">Sign &amp; Broadcast</button></div></div>
<p id="kw-send-status" class="kwd-msg" aria-live="polite"></p>
<div id="kw-send-success" class="kwd-success" data-send-stage="pending" hidden><div class="kwd-halo" id="kw-send-halo" aria-hidden="true">✓</div><b id="kw-send-success-title" style="display:block;text-align:center;font-size:19px">Transaction Sent</b><p style="text-align:center;margin:4px 0">broadcast successfully, waiting for confirmation</p><div id="kw-send-success-text"></div>
<div class="kwd-rowbtns"><button type="button" class="btn" id="kw-send-copy-txid">Copy txid</button><button type="button" class="btn" id="kw-send-view-explorer">View explorer</button><button type="button" class="btn" id="kw-send-view-history">History</button><button type="button" class="btn hot" id="kw-send-done">Done</button></div></div>
</div>
<div id="kw-drawer-rune-send" hidden class="kwd-card" data-send-flow="runes"><b>Send KATRUNES (KAT testnet)</b><div class="kwd-send-stages" aria-label="KatRune send steps"><span><b>1</b> Asset KatRune</span><span><b>2</b> Address + amount</span><span><b>3</b> Fee</span><span><b>4</b> Review</span><span><b>5</b> Sign</span><span><b>6</b> Success</span></div> <button type="button" class="kwd-info" data-kw-info="kw-rune-note" aria-label="KatRune send info">ⓘ</button><p id="kw-rune-note" class="kwd-note" hidden>Built-in web wallet signs here after your approval (extension/desktop rune send not wired yet — use the web wallet or send in the app). Leftover runes, including any other KatRunes on the spent UTXOs, return to you via the runestone pointer — never burned. tkat1p only.</p><label style="display:block;margin:8px 0">KatRune<select id="kw-rune-send-rune" style="width:100%;margin-top:4px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:10px"></select></label><label style="display:block;margin:8px 0">Destination<input id="kw-rune-send-dest" autocomplete="off" spellcheck="false" placeholder="tkat1p…" style="width:100%;margin-top:4px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:10px;font-family:monospace;font-size:12px"></label><label style="display:block;margin:8px 0">Amount<input id="kw-rune-send-amount" inputmode="decimal" autocomplete="off" placeholder="1" style="width:100%;margin-top:4px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:10px"></label><label style="display:block;margin:8px 0">Fee rate<select id="kw-rune-send-rate" style="width:100%;margin-top:4px;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:10px;padding:10px"><option value="1" selected>Economy · 1 Katoshi/vB</option><option value="2">Normal · 2 Katoshi/vB</option><option value="5">Fast · 5 Katoshi/vB</option></select></label><p id="kw-rune-send-review" data-send-stage="review" aria-live="polite" style="font-size:13px;white-space:pre-wrap"></p><div id="kw-rune-send-success" class="kwd-success" data-send-stage="success" hidden></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn hot" id="kw-rune-send-prepare">Review rune send</button><button type="button" class="btn hot" id="kw-rune-send-confirm" hidden>Approve, sign &amp; broadcast</button></div></div></div>
<div id="kw-view-settings" hidden><button type="button" class="kwd-back" data-kw-view="main">‹ Home</button>
<div style="display:flex;align-items:center;justify-content:space-between"><h3 style="margin:4px 0">Settings</h3><button type="button" class="kwd-pill kwd-net" data-kw-sheet="network" aria-label="Select network, KAT Testnet selected"><span class="kwd-emb"></span>KAT Testnet ▾</button></div>
<div class="kwd-setgroup">
<button type="button" class="kwd-setrow" id="kw-set-sites"><span>🌐</span><span>Connected Sites<small id="kw-sites-sub">No site permissions granted by this browser wallet</small></span><span class="chev">›</span></button>
<div id="kw-sites-list" hidden><p class="kwd-note">This built-in browser wallet keeps no per-site permission grants — pages on this portal use the wallet only while you are on them, and signing always asks you first. Nothing to revoke. External extension/desktop connections are managed in those apps.</p></div>
<button type="button" class="kwd-setrow" id="kw-set-abook"><span>📖</span><span>Address Book<small>Saved names + addresses on this device</small></span><span class="chev">›</span></button>
<button type="button" class="kwd-setrow" data-kw-sheet="address"><span>🏷</span><span>Address Type<small>Taproot recommended · legacy coin 3001 detected + labelled on import, never silently switched</small></span><span class="chev">›</span></button>
<button type="button" class="kwd-setrow" id="kw-set-expand"><span>⤢</span><span>Expand View<small id="kw-expand-sub">Panel is narrow — tap to widen</small></span><span class="chev">›</span></button>
</div>
<b>Wallet Settings</b>
<div class="kwd-setgroup" style="margin-top:8px">
<button type="button" class="kwd-setrow" id="kw-drawer-lock"><span>🔒</span><span>Lock Immediately<small>Locks the built-in web wallet now</small></span></button>
<div class="kwd-setrow"><span>⏱</span><span>Auto-lock<small>Idle time before the web wallet locks</small></span><select id="kw-drawer-lockmins" aria-label="Auto-lock minutes" style="margin-left:auto;background:#0a0a0a;color:#fff;border:1px solid #333;border-radius:8px;padding:8px"><option value="1">1 min</option><option value="5" selected>5 min</option><option value="15">15 min</option><option value="30">30 min</option><option value="0">Never</option></select></div>
<button type="button" class="kwd-setrow" id="kw-drawer-refresh"><span>↻</span><span>Refresh Portfolio<small>Reload balance + assets from the gateway</small></span></button>
<button type="button" class="kwd-setrow" id="kw-drawer-disconnect"><span>⛔</span><span>Disconnect<small>Clears the connection on this page</small></span></button>
</div>
<b>About</b>
<div class="kwd-setgroup" style="margin-top:8px">
<div class="kwd-setrow"><span>ℹ</span><span>8IE8IE Engine Browser Wallet<small>Network KAT Testnet (kat:testnet) · tkat1… · testnet coins have NO value</small></span></div>
<div class="kwd-setrow"><span>🔑</span><span>Derivation<small>Testnet coin type 1 primary (m/86'/1'/0'/0/0) · legacy testnet 3001 detected · mainnet coin 3001 NOT LIVE</small></span></div>
<a class="kwd-setrow" href="https://github.com/RTBNXH/KAT-Five-Guardians" target="_blank" rel="noopener" style="text-decoration:none"><span>🐙</span><span>GitHub<small>RTBNXH/KAT-Five-Guardians — source + releases</small></span><span class="chev">›</span></a>
</div>
<p style="margin-top:14px"><b>FORGE fee recipient</b> <button type="button" class="kwd-info" data-kw-info="kw-forge-note" aria-label="FORGE fee info">ⓘ</button></p><p id="kw-forge-note" class="kwd-note" hidden>Inscribe 0.05 KAT/KB + etch 0.001 KAT flat go to the pinned recipient below. A web page can never redirect fees; gateway mismatch refuses FORGE.</p><p id="kw-drawer-forge-fee" style="font-size:12px;color:#a3a3a3;word-break:break-all">Pinned recipient loading…</p></div>
<div id="kw-sheet" class="kwd-sheet-wrap" hidden role="dialog" aria-modal="true" aria-labelledby="kw-sheet-title"><div class="kwd-scrim" data-kw-sheet-close="1"></div><div class="kwd-sheet"><div class="kwd-sheet-head"><h3 id="kw-sheet-title">Select</h3><button type="button" class="kwd-sheet-x" data-kw-sheet-close="1" aria-label="Close selector">✕</button></div><div id="kw-sheet-options"></div></div></div>
<nav class="kwd-bottom" aria-label="Wallet navigation"><button type="button" class="hot" data-kw-view="main"><span>⌂</span>Home</button><button type="button" data-kw-view="assets"><span>▦</span>Assets</button><button type="button" data-kw-view="discover" id="kw-nav-explore"><span>◎</span>Discover</button><button type="button" data-kw-view="settings"><span>⚙</span>Settings</button></nav>
</section>`;
/* Coin selection: single source src/coin-select.js, embedded
   verbatim (exports stripped) at the top of BOTH the drawer
   and FORGE signing IIFEs (each script stays self-contained
   for extraction tests; protected/descendant/congestion
   rules can never drift between send and FORGE). */
const coinSelectJs = readFileSync(join(root, 'src', 'coin-select.js'), 'utf8')
  .replace(/^export /gm, '');
const drawerJs = `(function(){"use strict";
${coinSelectJs}
var d=document.getElementById("kw-drawer"),l=document.getElementById("kw-drawer-link"),c=document.getElementById("kw-drawer-close"),menu=document.getElementById("more-menu"),more=document.getElementById("nav-more"),body=document.getElementById("kw-drawer-body"),pill=document.getElementById("kw-drawer-pill");
var FORGE_FEE_ADDR="tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj";
var pf=null,pfStatus=null,lastAcct=null,tab="inscriptions",pfDomains=null,pfDomainsAt=0,pfDomainsState="idle",pfPlots=null,pfPlotsAddr=null,pfPlotsState="idle",pfPlotsSig="",pfChars=null,pfCharsAddr=null,pfCharsState="idle",pfCharsSig="",pendingPacket=null,pendingRunePacket=null,pfState="idle",pfAt=0,pfTimer=null,pfBusy=false;
function hideBalD(){try{return localStorage.getItem("kat_hide_balances")==="1"||(window.__katWallet&&window.__katWallet.webLocked&&window.__katWallet.webLocked());}catch(e){return false;}}
(function(){var st=document.createElement("style");
 st.textContent=".kat-hide-bal #kw-drawer-balance,.kat-hide-bal #kw-drawer-summary,.kat-hide-bal #kw-drawer-sub,.kat-hide-bal #kw-drawer-body,.kat-hide-bal #kw-drawer-pill,.kat-hide-bal #kw-drawer-addr{filter:blur(9px);user-select:none}";
 (document.head||document.body).appendChild(st);})();
function arr(v){return Array.isArray(v)?v:[];}
function rname(r){return (r&&(r.spacedName||r.name))||(r&&r.id)||"UNKNOWN rune";}
function mintable(r){if(!r)return null;if(typeof r.mintable==="boolean")return r.mintable;
 if(r.terms&&typeof r.terms.mintable==="boolean")return r.terms.mintable;
 if(r.terms&&(r.terms.amount!==undefined||r.terms.cap!==undefined))return true;return null;}
function $(id){return document.getElementById(id);}
function acct(){try{return window.__katWallet&&window.__katWallet.account?window.__katWallet.account():null;}catch(e){return null;}}
function wmode(){try{return window.__katWallet&&window.__katWallet.mode?window.__katWallet.mode():null;}catch(e){return null;}}
function gw(){try{return (window.__katWallet&&window.__katWallet.gateway&&window.__katWallet.gateway())||"https://gateway.8ie8ieengine.xyz";}catch(e){return "https://gateway.8ie8ieengine.xyz";}}
function kat(sat){return (sat/1e8).toFixed(8)+" KAT";}
function getJson(url,tryN){tryN=tryN||0;return fetch(url,{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:typeof AbortSignal!=="undefined"&&AbortSignal.timeout?AbortSignal.timeout(12000):undefined}).then(function(r){return r.json().catch(function(){return null;}).then(function(j){if((!r.ok||!j)&&tryN<2)return new Promise(function(res){setTimeout(res,700*(tryN+1));}).then(function(){return getJson(url,tryN+1);});return{status:r.status,data:j};});}).catch(function(e){if(tryN<2)return new Promise(function(res){setTimeout(res,700*(tryN+1));}).then(function(){return getJson(url,tryN+1);});throw e;});}
function normalizePf(d,a){if(!d||d.ok!==true||d.address!==a)return null;d.balanceSat=Number.isFinite(d.balanceSat)?d.balanceSat:0;d.balanceKat=Number.isFinite(d.balanceKat)?d.balanceKat:d.balanceSat/1e8;d.spendableSat=Number.isFinite(d.spendableSat)?d.spendableSat:0;d.utxoCount=Number.isInteger(d.utxoCount)?d.utxoCount:arr(d.utxos).length;d.inscriptionCount=Number.isInteger(d.inscriptionCount)?d.inscriptionCount:arr(d.inscriptions).length;d.runeBalances=arr(d.runeBalances);d.inscriptions=arr(d.inscriptions);d.activity=arr(d.activity);if(!Array.isArray(d.etchedRunes))d.etchedRunes=null;return d;}
/* KATLAS plots in the wallet (DeWayn 2026-12-26): a claimed
   plot IS a claim inscription {"p":"katlas","op":"claim",
   "plot":n}. Recognition is LOCAL parsing of content fetched
   from this wallet's existing read-only gateway /content route
   (the same bytes the KATORDINALS views show) — no new
   endpoint, no signing, no keys anywhere near this code, and
   deep links out carry only the public plot number /
   inscription id. The parser mirrors src/katlas.js
   parseKatlasInscription's claim branch exactly (strict keys,
   65,000 B cap). Parse results cache per inscription id in
   localStorage: inscription content never changes. */
var KW_PLOT_CACHE_KEY="katlas_wallet_plots_v1";
function kwPlotCache(){try{var c=JSON.parse(localStorage.getItem(KW_PLOT_CACHE_KEY)||"{}");return c&&typeof c==="object"?c:{};}catch(e){return{};}}
function kwPlotCacheSet(id,val){try{var c=kwPlotCache();c[id]=val;localStorage.setItem(KW_PLOT_CACHE_KEY,JSON.stringify(c));}catch(e){}}
function kwParseClaim(ct,text,byteLen){var base=String(ct||"").split(";")[0].trim().toLowerCase();
 if(base!=="application/json"&&base!=="text/plain")return null;
 if(typeof byteLen!=="number"||byteLen===0||byteLen>65000)return null;
 if(typeof text!=="string")return null;
 var j;try{j=JSON.parse(text);}catch(e){return null;}
 if(!j||typeof j!=="object"||Array.isArray(j))return null;
 if(j.p!=="katlas"||j.op!=="claim")return null;
 var keys=Object.keys(j);for(var q=0;q<keys.length;q++){var k=keys[q];if(k!=="p"&&k!=="op"&&k!=="plot")return null;}
 if(!Number.isInteger(j.plot)||j.plot<0||j.plot>=100000000)return null;
 return{plot:j.plot};}
/* KATLAS character claims (2026-12-26): strict mirror of the
 character branch of src/katlas.js parseKatlasInscription +
 validateCharacterTraits in src/katlas-characters.js. Trait
 option ids per layer, in canonical layer order. */
var KW_CHAR_TRAITS=[["body",["male","female","male-tall","female-tall","male-broad","female-broad"]],["skin",["porcelain","fair","sand","honey","tan","bronze","amber","umber","deep","espresso"]],["hair",["bald","buzz","fade","spikes","mohawk","waves","bun","ponytail","braids","dreads","long","afro"]],["hairColor",["black","brown","blonde","red","orange","gold","pink","purple","blue","green","silver","white"]],["face",["determined","chill","fierce","happy","cool","royal","sly","sweet","stoic","star"]],["outfit",["hoodie","denim","leather","armor","robe","tee","suit","crimson","goldset","neon","forest","royal","sunset","shadow","genesis-hoodie","rune-jacket","circuit-bomber","forge-crew","camo-set","varsity","band-tee","denim-vest","eclipse-coat","shadow-robe","tech-racer","tech-racer-blue","neon-circuit","neon-circuit-gold","shadow-ops-pro","gold-hood-set","cavalier","guardian-armor"]],["accessory",["none","chain","headphones","crown","cap","shades","mic","sword","shield","halo","earrings","bandana","gold-medallion","vinyl-charm","glow-wristband","side-bag","black-halo","scroll-case"]],["aura",["none","gold-glow","neon-red","neon-blue","neon-green","neon-pink","purple-haze","frost","shadow","white-halo"]],["headwear",["auto","none","kat-cap-gold","genesis-hood","sentinel-visor","waveform-beanie","snapback","beanie-grey","bucket-camo","fitted-royal","leather-band","bandana-rock","hood-shadow","eclipse-cowl","void-mask","tech-visor","racer-beanie","racer-headset","neon-visor","ops-mask","gold-hood","cavalier-hat","guardian-helm"]],["footwear",["auto","barefoot","gold-runners","circuit-kicks","genesis-boots","hightops","retro-runners","work-boots","leather-boots","studded-boots","chelsea-boots","shadow-wraps","eclipse-boots","silent-slippers","racer-hightops","neon-runners","ops-boots","buckle-boots","guardian-boots"]]];
var KW_CHAR_BASE_COUNT=8;
var KW_CHAR_NAMES={male:"Male",female:"Female","male-tall":"Male — Tall","female-tall":"Female — Tall","male-broad":"Male — Broad","female-broad":"Female — Broad",porcelain:"Porcelain",fair:"Fair",sand:"Sand",honey:"Honey",tan:"Tan",bronze:"Bronze",amber:"Amber",umber:"Umber",deep:"Deep",espresso:"Espresso",bald:"Bald",buzz:"Buzz Cut",fade:"Fade",spikes:"Spikes",mohawk:"Mohawk",waves:"Waves",bun:"Top Bun",ponytail:"Ponytail",braids:"Braids",dreads:"Dreads",long:"Long",afro:"Afro",black:"Black",brown:"Brown",blonde:"Blonde",red:"Red",orange:"Orange",gold:"Gold",pink:"Pink",purple:"Purple",blue:"Blue",green:"Green",silver:"Silver",white:"White",determined:"Determined",chill:"Chill",fierce:"Fierce",happy:"Happy",cool:"Cool",royal:"Royal",sly:"Sly",sweet:"Sweet",stoic:"Stoic",star:"Star",hoodie:"Hoodie",denim:"Denim Jacket",leather:"Leather Jacket",armor:"Knight Armor",robe:"Sorcerer Robe",tee:"Classic Tee",suit:"Midnight Suit",crimson:"Crimson Street",goldset:"Gold Set",neon:"Neon Suit",forest:"Forest Kit",sunset:"Sunset Set",shadow:"Shadow Ops","genesis-hoodie":"Genesis Hoodie Set","rune-jacket":"Rune-Etched Jacket","circuit-bomber":"Circuit Bomber","forge-crew":"FORGE Crew Tee",camo:"Camo","camo-set":"Camo Set",varsity:"Varsity Jacket","band-tee":"RTBNXH Band Tee","denim-vest":"Denim Vest","eclipse-coat":"Eclipse Coat","shadow-robe":"Shadow Robe",none:"None",chain:"Gold Chain",headphones:"Headphones",crown:"Crown",cap:"Cap",shades:"Shades",mic:"Hand Mic",sword:"Sword",shield:"Shield",halo:"Halo",earrings:"Earrings",bandana:"Bandana","gold-medallion":"KAT Gold Medallion","vinyl-charm":"Vinyl Charm","glow-wristband":"Glow Wristband","side-bag":"Side Bag","black-halo":"Black Halo","scroll-case":"Scroll Case","gold-glow":"Gold Glow","neon-red":"Neon Red","neon-blue":"Neon Blue","neon-green":"Neon Green","neon-pink":"Neon Pink","purple-haze":"Purple Haze",frost:"Frost","white-halo":"White Halo",auto:"Auto (outfit set)","kat-cap-gold":"KAT Gold Cap","genesis-hood":"Genesis Hood","sentinel-visor":"SENTINEL Visor","waveform-beanie":"Waveform Beanie",snapback:"Snapback","beanie-grey":"Grey Beanie","bucket-camo":"Camo Bucket Hat","fitted-royal":"Royal Fitted","leather-band":"Leather Band","bandana-rock":"Rock Bandana","hood-shadow":"Shadow Hood","eclipse-cowl":"Eclipse Cowl","void-mask":"Void Mask",barefoot:"Barefoot","gold-runners":"Gold Runners","circuit-kicks":"Circuit Kicks","genesis-boots":"Genesis Boots",hightops:"High-Tops","retro-runners":"Retro Runners","work-boots":"Work Boots","leather-boots":"Leather Boots","studded-boots":"Studded Boots","chelsea-boots":"Chelsea Boots","shadow-wraps":"Shadow Wraps","eclipse-boots":"Eclipse Boots","silent-slippers":"Silent Slippers","tech-racer":"Tech Racer Set — Red/Black","tech-racer-blue":"Tech Racer Set — Black/Blue","neon-circuit":"Neon Circuit Set","neon-circuit-gold":"Neon Circuit Set — KAT Gold","shadow-ops-pro":"Shadow Ops Pro Set","gold-hood-set":"Gold Hood Adventurer Set",cavalier:"Cavalier Performer Set","guardian-armor":"Guardian Armor Set","tech-visor":"Tech Racer Visor","racer-beanie":"Racer Beanie","racer-headset":"Racer Headset","neon-visor":"Neon Circuit Visor","ops-mask":"Shadow Ops Mask","gold-hood":"Gold Hood","cavalier-hat":"Cavalier Feather Hat","guardian-helm":"Guardian Helm","racer-hightops":"Racer High-Tops","neon-runners":"Neon Circuit Runners","ops-boots":"Shadow Ops Boots","buckle-boots":"Cavalier Buckle Boots","guardian-boots":"Guardian Plate Boots"};
function kwCharName(v){if(typeof v!=="string")return undefined;
 var t=v.trim();if(t.length===0)return null;
 if(t.length>24)return undefined;
 for(var ci=0;ci<t.length;ci++){var cc=t.charCodeAt(ci);if(cc<32||cc===127)return undefined;}
 return t;}
var KW_ENGINES={"dirty-blocks":{"t":"The Dirty Blocks","f":[{"k":"skin","kind":"i","v":["Zombie Moss","Rotten Olive","Bruised Violet","Corpse Teal","Jaundice Tan","Classic Blox","Umber Clay","Ash Ghoul","Radioactive Skin","Crimson Rash"],"n":["Zombie Moss","Rotten Olive","Bruised Violet","Corpse Teal","Jaundice Tan","Classic Blox","Umber Clay","Ash Ghoul","Radioactive Skin","Crimson Rash"]},{"k":"accent","kind":"i","v":["Toxic Lime","Acid Bile","Nether Ooze","Ectoplasm","Blood Sludge","Booger Snot","Void Tar","Mutagen Pink"],"n":["Toxic Lime","Acid Bile","Nether Ooze","Ectoplasm","Blood Sludge","Booger Snot","Void Tar","Mutagen Pink"]},{"k":"shirtColor","kind":"i","v":["Grime Charcoal","Faded Cyan","Stained White","Hazard Gold","Rust Orange","Sludge Olive","Dried Maroon","Cyber Indigo","Sewer Brown","Toxic Mint"],"n":["Grime Charcoal","Faded Cyan","Stained White","Hazard Gold","Rust Orange","Sludge Olive","Dried Maroon","Cyber Indigo","Sewer Brown","Toxic Mint"]},{"k":"pantsColor","kind":"i","v":["Rotted Denim","Mud Cargo","Hazmat Yellow","Void Black","Swamp Moss","Nether Jorts","Rust Workwear","Ashen Gray"],"n":["Rotted Denim","Mud Cargo","Hazmat Yellow","Void Black","Swamp Moss","Nether Jorts","Rust Workwear","Ashen Gray"]},{"k":"face","kind":"i","v":["Snot Drip","Slime Barf","Bug-Eyed","Zit Creeper","Zombie Stitch","Melting Pixels","Dangling Eye","X-Eyes Dead","Toothless Grin","Cyber Visor","Booger Snort","Acid Drool"],"n":["Snot Drip","Slime Barf","Bug-Eyed","Zit Creeper","Zombie Stitch","Melting Pixels","Dangling Eye","X-Eyes Dead","Toothless Grin","Cyber Visor","Booger Snort","Acid Drool"]},{"k":"shirt","kind":"i","v":["I ♥ ROT","Biohazard","Exposed Ribs","Sloppy Burger","ROTTEN Tee","Mega Band-Aid","Moldy Cheese","Silverfish Nest","Ooze Barrel","Worm Infested","Slime Splatter","Hazmat Suit"],"n":["I ♥ ROT","Biohazard","Exposed Ribs","Sloppy Burger","ROTTEN Tee","Mega Band-Aid","Moldy Cheese","Silverfish Nest","Ooze Barrel","Worm Infested","Slime Splatter","Hazmat Suit"]},{"k":"head","kind":"i","v":["Bald Scalp","Exposed Brain","Melting Slime","Toilet Plunger","Cracked Skull","Trash Can Lid","Spring Eyes","Cyber Mohawk","Garbage Bag"],"n":["Bald Scalp","Exposed Brain","Melting Slime","Toilet Plunger","Cracked Skull","Trash Can Lid","Spring Eyes","Cyber Mohawk","Garbage Bag"]},{"k":"body","kind":"i","v":["Standard Blox","Tentacle Arm","Hollow Ribcage","Neck Bolts","Trash Bin Torso","Dripping Pixels"],"n":["Standard Blox","Tentacle Arm","Hollow Ribcage","Neck Bolts","Trash Bin Torso","Dripping Pixels"]},{"k":"flies","kind":"bool"},{"k":"fumes","kind":"bool"}]},"clowns":{"t":"Clowns on the Block","f":[{"k":"skin","kind":"i","v":["Chalk White","Grease Cream","Peach Block","Warm Tan","Cocoa Brick","Zombie Mint","Toxic Slime","Bubblegum","Ghost Blue","Asphalt Gray"],"n":["Chalk White","Grease Cream","Peach Block","Warm Tan","Cocoa Brick","Zombie Mint","Toxic Slime","Bubblegum","Ghost Blue","Asphalt Gray"]},{"k":"accent","kind":"i","v":["Circus Red","Toxic Lime","Cyber Purple","Electric Cyan","Hot Magenta","Blaze Orange","Circus Gold","Cobalt Blue"],"n":["Circus Red","Toxic Lime","Cyber Purple","Electric Cyan","Hot Magenta","Blaze Orange","Circus Gold","Cobalt Blue"]},{"k":"shirtColor","kind":"i","v":["Arcade Black","Bulls-Eye Red","Block Yellow","Slime Green","Royal Purple","Street Blue","Traffic Orange","Neon Pink","Cloud White","Teal Turq"],"n":["Arcade Black","Bulls-Eye Red","Block Yellow","Slime Green","Royal Purple","Street Blue","Traffic Orange","Neon Pink","Cloud White","Teal Turq"]},{"k":"pantsColor","kind":"i","v":["Baggy Denim","Checker Purple","Clown Crimson","Mustard Baggy","Alley Charcoal","Acid Green","Bubble Pink","Subway Teal"],"n":["Baggy Denim","Checker Purple","Clown Crimson","Mustard Baggy","Alley Charcoal","Acid Green","Bubble Pink","Subway Teal"]},{"k":"face","kind":"i","v":["Manic Grin","Sad Trombone","Bug-Eyed","Paint Smear","Stitched Smile","Melting Makeup","Popped Eyeball","X-Eyes KO","Gap-Tooth Laugh","Neon Shades","Honk Snort","Dripping Grease"],"n":["Manic Grin","Sad Trombone","Bug-Eyed","Paint Smear","Stitched Smile","Melting Makeup","Popped Eyeball","X-Eyes KO","Gap-Tooth Laugh","Neon Shades","Honk Snort","Dripping Grease"]},{"k":"shirt","kind":"i","v":["Polka Riot","Stripes & Stars","Target Bulls-Eye","Boombox Crew","BLOCK KING Tee","Giant Bowtie","Confetti Splash","Chain & Ruff","Hazard Clown","Starburst","Paint Splatter","Street Suit"],"n":["Polka Riot","Stripes & Stars","Target Bulls-Eye","Boombox Crew","BLOCK KING Tee","Giant Bowtie","Confetti Splash","Chain & Ruff","Hazard Clown","Starburst","Paint Splatter","Street Suit"]},{"k":"head","kind":"i","v":["Bald Block Dome","Rainbow Voxel Fro","Dunce / Party Cone","Top Hat","Propeller Beanie","Jester Horns","Spring Eyeballs","Mohawk Spikes","Bucket Hat"],"n":["Bald Block Dome","Rainbow Voxel Fro","Dunce / Party Cone","Top Hat","Propeller Beanie","Jester Horns","Spring Eyeballs","Mohawk Spikes","Bucket Hat"]},{"k":"body","kind":"i","v":["Classic Block Rig","Balloon-Animal Arm","Giant Ruff Collar","Oversized Shoe Rig","Spring-Coil Torso","Dripping Paint FX"],"n":["Classic Block Rig","Balloon-Animal Arm","Giant Ruff Collar","Oversized Shoe Rig","Spring-Coil Torso","Dripping Paint FX"]}]},"gpk-blox":{"t":"GPK Blox","f":[{"k":"skin","kind":"hex","v":["#6DFF4F","#F5CD47","#86EFAC","#93C5FD","#FCA5A5","#D8B4FE","#FDBA74","#CBD5E1","#FDE047","#5EEAD4"]},{"k":"accent","kind":"hex","v":["#6DFF4F","#22C55E","#EAB308","#EC4899","#06B6D4","#A855F7","#F97316","#EF4444"]},{"k":"shirtColor","kind":"hex","v":["#1E293B","#7C3AED","#DC2626","#059669","#D97706","#2563EB","#DB2777","#334155","#4D7C0F","#0F172A"]},{"k":"pantsColor","kind":"hex","v":["#0F172A","#1E3A8A","#3F6212","#7F1D1D","#4C1D95","#334155","#78350F","#111827"]},{"k":"face","kind":"id","v":["snot","barf","bugeyed","zit","rot","melt","dangle","xscream","toothless","wink","snort","drool"],"n":["Snot Rocket","Slime Barf","Bug-Eyed","Zit Volcano","Stitched Rot","Face Melt","Dangling Eye","X-Eyes Screamer","Toothless Grin","Fly-Swatter Wink","Booger Snort","Acid Drool"]},{"k":"shirt","kind":"id","v":["trash","bio","guts","burger","rotten","bandaid","cheese","roaches","barrel","worms","splatter","hazmat"],"n":["I ♥ TRASH","Biohazard","Exposed Guts","Sloppy Burger","ROTTEN Tee","Mega Band-Aid","Moldy Swiss","Roach Nest","Ooze Barrel","Worm Infested","Slime Splatter","Hazmat Suit"]},{"k":"head","kind":"id","v":["bald","brain","slime","plunger","cracked","trashlid","springs","mohawk","bag"],"n":["Bald Scalp","Swollen Brain","Melting Slime","Toilet Plunger","Cracked Skull","Trash Can Lid","Spring Eyeballs","Toxic Mohawk","Garbage Bag"]},{"k":"body","kind":"id","v":["normal","tentacle","ribs","bolts","trashbin","drips"],"n":["Normal Blox","Mutant Tentacle Arm","Exposed Ribs","Stitched Bolts","Trash Bin Torso","Slime Drips"]},{"k":"flies","kind":"bool"},{"k":"fumes","kind":"bool"}]}};
var KW_ENG_SEED={"dirty-blocks":4294967295,"clowns":9999999,"gpk-blox":9999999};
var KW_SWATCH={"dirty-blocks":{skin:["#6aa84f","#8b9a46","#8e7cc3","#5da9a6","#d4b46a","#d99b72","#8d5524","#94a3b8","#84cc16","#c25959"],accent:["#6dff4f","#facc15","#c084fc","#22d3ee","#f43f5e","#a3e635","#38bdf8","#f472b6"],shirtColor:["#27272a","#0ea5e9","#cbd5e1","#eab308","#ea580c","#4d7c0f","#881337","#4338ca","#713f12","#10b981"],pantsColor:["#1e3a8a","#57534e","#ca8a04","#18181b","#14532d","#581c87","#7c2d12","#475569"]},"clowns":{skin:["#f8fafc","#fef3c7","#fed7aa","#d97706","#78350f","#a7f3d0","#bef264","#fbcfe8","#bae6fd","#94a3b8"],accent:["#ef4444","#6dff4f","#a855f7","#06b6d4","#ec4899","#f97316","#facc15","#3b82f6"],shirtColor:["#1e293b","#dc2626","#eab308","#16a34a","#7e22ce","#2563eb","#ea580c","#db2777","#f1f5f9","#0d9488"],pantsColor:["#1d4ed8","#6b21a8","#b91c1c","#ca8a04","#0f172a","#4d7c0f","#be185d","#0f766e"]}};
function kwNormHex(v){if(typeof v!=="string")return null;var m=/^#([0-9a-fA-F]{6})$/.exec(v.trim());return m?"#"+m[1].toUpperCase():null;}
function kwValidateEngineSpec(engine,spec){var d=KW_ENGINES[engine];if(!d)return null;
 if(!spec||typeof spec!=="object"||Array.isArray(spec))return null;
 var out={},seen={};
 for(var fi=0;fi<d.f.length;fi++){var f=d.f[fi],v=spec[f.k];
  if(v===undefined)return null;seen[f.k]=true;
  if(f.kind==="i"){if(!Number.isInteger(v)||v<0||v>=f.v.length)return null;out[f.k]=v;}
  else if(f.kind==="id"){if(typeof v!=="string"||f.v.indexOf(v)<0)return null;out[f.k]=v;}
  else if(f.kind==="hex"){var hx=kwNormHex(v);if(hx===null||f.v.indexOf(hx)<0)return null;out[f.k]=hx;}
  else if(f.kind==="bool"){if(typeof v!=="boolean")return null;out[f.k]=v;}}
 var ks=Object.keys(spec);for(var ki=0;ki<ks.length;ki++){if(ks[ki]!=="seed"&&!seen[ks[ki]])return null;}
 if(!Number.isInteger(spec.seed))return null;
 var lo=engine==="gpk-blox"?1:0;
 if(spec.seed<lo||spec.seed>KW_ENG_SEED[engine])return null;
 out.seed=spec.seed;return out;}
function kwEngineSummary(engine,spec){var d=KW_ENGINES[engine];if(!d||!spec)return"";
 var parts=["Seed "+spec.seed];
 for(var fi=0;fi<d.f.length;fi++){var f=d.f[fi],v=spec[f.k];
  if(f.kind==="bool"){if(v)parts.push(f.k==="flies"?"Flies":"Fumes");continue;}
  if(f.kind==="id"){var ni=f.v.indexOf(v);parts.push(ni>=0&&f.n?f.n[ni]:String(v));}
  else if(f.n)parts.push(f.n[v]);else parts.push(String(v));}
 return parts.join(" · ");}
function kwParseCharacter(ct,text,byteLen){var base=String(ct||"").split(";")[0].trim().toLowerCase();
 if(base!=="application/json"&&base!=="text/plain")return null;
 if(typeof byteLen!=="number"||byteLen===0||byteLen>65000)return null;
 if(typeof text!=="string")return null;
 var j;try{j=JSON.parse(text);}catch(e){return null;}
 if(!j||typeof j!=="object"||Array.isArray(j))return null;
 if(j.p!=="katlas"||j.op!=="character")return null;
 var keys=Object.keys(j);for(var q=0;q<keys.length;q++){var k=keys[q];if(k!=="p"&&k!=="op"&&k!=="traits"&&k!=="name"&&k!=="engine"&&k!=="spec")return null;}
 var cname=null;
 if("name" in j){cname=kwCharName(j.name);if(cname===undefined)return null;}
 if("engine" in j||"spec" in j){
  if(!("engine" in j)||!("spec" in j)||("traits" in j))return null;
  if(typeof j.engine!=="string"||!KW_ENGINES[j.engine])return null;
  var espec=kwValidateEngineSpec(j.engine,j.spec);
  if(!espec)return null;
  return{engine:j.engine,spec:espec,name:cname};}
 var t=j.traits;if(!t||typeof t!=="object"||Array.isArray(t))return null;
 var tkeys=Object.keys(t);
 if(tkeys.length<KW_CHAR_BASE_COUNT||tkeys.length>KW_CHAR_TRAITS.length)return null;
 var spec={};
 for(var li=0;li<KW_CHAR_TRAITS.length;li++){var lk=KW_CHAR_TRAITS[li][0],opts=KW_CHAR_TRAITS[li][1],v=t[lk];
  if(v===undefined){if(li<KW_CHAR_BASE_COUNT)return null;continue;}
  if(typeof v!=="string"||opts.indexOf(v)<0)return null;
  if(li>=KW_CHAR_BASE_COUNT&&v==="auto")continue;
  spec[lk]=v;}
 for(var ti=0;ti<tkeys.length;ti++){var known=false;
  for(var lj=0;lj<KW_CHAR_TRAITS.length;lj++){if(KW_CHAR_TRAITS[lj][0]===tkeys[ti])known=true;}
  if(!known)return null;}
 return{traits:spec,name:cname};}
function kwCharSummary(spec){if(!spec)return"";
 var parts=[];
 KW_CHAR_TRAITS.forEach(function(pair){var v=spec[pair[0]];
  if(v===undefined)return;
  if(pair[0]==="aura"&&v==="shadow"){parts.push("Shadow");return;}
  parts.push(KW_CHAR_NAMES[v]||v);});
 return parts.join(" · ");}
var KW_CHAR_CACHE_KEY="katlas_wallet_chars_v3";
function kwCharCache(){try{var c=JSON.parse(localStorage.getItem(KW_CHAR_CACHE_KEY)||"{}");return c&&typeof c==="object"?c:{};}catch(e){return{};}}
function kwCharCacheSet(id,val){try{var c=kwCharCache();c[id]=val;localStorage.setItem(KW_CHAR_CACHE_KEY,JSON.stringify(c));}catch(e){}}
function ensureCharacters(a){
 if(!pf||pf.address!==a)return;
 var sig=arr(pf.inscriptions).map(function(i){return i&&i.id;}).join(",");
 if(pfChars&&pfCharsAddr===a&&pfCharsSig===sig)return;
 if(pfCharsState==="loading"&&pfCharsAddr===a&&pfCharsSig===sig)return;
 pfCharsState="loading";pfCharsAddr=a;pfCharsSig=sig;
 var cache=kwCharCache();
 var cands=arr(pf.inscriptions).filter(function(i){if(!i||!i.id)return false;
  var base=String(i.contentType||"").split(";")[0].trim().toLowerCase();
  if(base!=="application/json"&&base!=="text/plain")return false;
  if(typeof i.size==="number"&&i.size>65000)return false;return true;});
 var chars=[],unreadable=0,done=0;
 function finish(){chars.sort(function(p,q){return (p.insc.number||0)-(q.insc.number||0);});
  pfChars={address:a,chars:chars,checked:cands.length,unreadable:unreadable};
  pfCharsState="live";if(tab==="characters")render();}
 if(!cands.length){finish();return;}
 cands.forEach(function(i){
  function done1(hit,failed){if(failed)unreadable++;
   else if(hit){chars.push({insc:i,traits:hit.traits||null,engine:hit.engine||null,spec:hit.spec||null,name:hit.name||null,
     pending:!(i.confirmations>0)||i.height===null||i.height===undefined});}
   done++;if(done>=cands.length)finish();}
  var cached=cache[i.id];
  if(cached&&typeof cached==="object"&&("t" in cached||"g" in cached)){done1(cached.g?{engine:cached.g,spec:cached.s,name:cached.n||null}:(cached.t?{traits:cached.t,name:cached.n||null}:null),false);return;}
  kwFetchContent(i.id).then(function(res){
   if(!res){done1(null,true);return;}
   var hit=kwParseCharacter(i.contentType,res.text,res.byteLen);
   kwCharCacheSet(i.id,{t:hit?hit.traits:null,g:hit?hit.engine:null,s:hit?hit.spec:null,n:hit?hit.name:null});
   done1(hit,false);}).catch(function(){done1(null,true);});});
}
function kwGotoCharacter(id){var h="#katlas/character/"+id;
 close();
 if(location.hash===h){if(window.__katKatlas&&window.__katKatlas.deepLink)window.__katKatlas.deepLink();}
 else location.hash=h;}
function kwCoords(n){return{x:n%10000,y:Math.floor(n/10000)};}
function kwDistrict(x,y){var dx=Math.floor((x-4950)/100),dy=Math.floor((y-4950)/100);
 return{dx:dx,dy:dy,name:(dx===0&&dy===0)?"Genesis District":"District "+dx+", "+dy};}
function kwFetchContent(id){return fetch(gw()+"/content/"+encodeURIComponent(id),{credentials:"omit",referrerPolicy:"no-referrer"})
 .then(function(r){if(!r.ok)return null;return r.arrayBuffer();})
 .then(function(buf){if(!buf)return null;try{return{text:new TextDecoder("utf-8",{fatal:true}).decode(new Uint8Array(buf)),byteLen:buf.byteLength};}catch(e){return null;}})
 .catch(function(){return null;});}
function ensurePlots(a){
 if(!pf||pf.address!==a)return;
 var sig=arr(pf.inscriptions).map(function(i){return i&&i.id;}).join(",");
 if(pfPlots&&pfPlotsAddr===a&&pfPlotsSig===sig)return;
 if(pfPlotsState==="loading"&&pfPlotsAddr===a&&pfPlotsSig===sig)return;
 pfPlotsState="loading";pfPlotsAddr=a;pfPlotsSig=sig;
 var cache=kwPlotCache();
 var cands=arr(pf.inscriptions).filter(function(i){if(!i||!i.id)return false;
  var base=String(i.contentType||"").split(";")[0].trim().toLowerCase();
  if(base!=="application/json"&&base!=="text/plain")return false;
  if(typeof i.size==="number"&&i.size>65000)return false;return true;});
 var plots=[],unreadable=0,done=0;
 function finish(){plots.sort(function(p,q){return p.plot-q.plot;});
  pfPlots={address:a,plots:plots,checked:cands.length,unreadable:unreadable};
  pfPlotsState="live";if(tab==="plots")render();}
 if(!cands.length){finish();return;}
 cands.forEach(function(i){
  function done1(hit,failed){if(failed)unreadable++;
   else if(hit){var c=kwCoords(hit.plot);
    plots.push({insc:i,plot:hit.plot,x:c.x,y:c.y,district:kwDistrict(c.x,c.y),
     pending:!(i.confirmations>0)||i.height===null||i.height===undefined});}
   done++;if(done>=cands.length)finish();}
  var cached=cache[i.id];
  if(cached&&typeof cached==="object"&&"p" in cached){done1(cached.p?{plot:cached.p}:null,false);return;}
  kwFetchContent(i.id).then(function(res){
   if(!res){done1(null,true);return;}
   var hit=kwParseClaim(i.contentType,res.text,res.byteLen);
   kwPlotCacheSet(i.id,{p:hit?hit.plot:null});
   done1(hit,false);}).catch(function(){done1(null,true);});});
}
function kwGotoPlot(n,mode){var h="#katlas/plot/"+n+(mode?"/"+mode:"");
 close();
 if(location.hash===h){if(window.__katKatlas&&window.__katKatlas.deepLink)window.__katKatlas.deepLink();}
 else location.hash=h;}
function render(){if(d)d.classList.toggle("kat-hide-bal",hideBalD());
 var eye=$("kw-drawer-eye");if(eye)eye.textContent=hideBalD()?"🙈":"👁";
 if(netId==="btct"){renderBtc();return;}
 var fcR=$("kw-drawer-faucet");if(fcR&&fcR.textContent!=="Claim 10 KAT faucet")fcR.textContent="Claim 10 KAT faucet";
 /* Preserve connected state/tab content across auto-refresh:
    transient acct() null (extension lock/reconnect) or a failed
    fetch must not overwrite etched KatRunes with UNKNOWN-connect.
    Only explicit Disconnect or an account switch clears pf. */
 var a=acct()||(pf&&pf.address)||null,m=wmode();
 if(pill)pill.textContent=a?(a+" · "+(m==="web"?"WEB WALLET":m==="desktop"?"DESKTOP":"EXTENSION")+" · KAT testnet"):"Not connected · KAT testnet · tkat1…";
 var bal=$("kw-drawer-balance"),sub=$("kw-drawer-sub"),addr=$("kw-drawer-addr");
 if(addr)addr.textContent=a||"Connect first.";if(typeof renderReceive==="function")renderReceive(a);
 if(!a){if(bal)bal.textContent="UNKNOWN";if(body)body.textContent="UNKNOWN — connect a wallet (extension, desktop, or built-in web wallet).";return;}
 var sum=$("kw-drawer-summary");
 if(pf&&pf.address===a){
  if(bal)bal.textContent=pf.balanceKat.toFixed(8)+" KAT";
  if(sum)sum.textContent="KAT "+pf.balanceKat.toFixed(8)+" · Inscriptions "+pf.inscriptionCount+" · KATRUNES "+(arr(pf.runeBalances).length+arr(pf.etchedRunes).length)+" ("+arr(pf.runeBalances).length+" balance, "+arr(pf.etchedRunes).length+" etched)";
  if(sub)sub.textContent="Spendable "+kat(pf.spendableSat||0);
 }else{if(bal)bal.textContent="UNKNOWN";if(sum)sum.textContent="KAT UNKNOWN · Inscriptions UNKNOWN · KATRUNES UNKNOWN — tap Refresh";if(sub)sub.textContent=pfState==="offline"?"UNKNOWN — gateway offline/unreachable. Nothing invented; auto-retry every 15s while open.":"Loading live portfolio from gateway indexer…";}
 var LAB={inscriptions:"KATORDINALS",runes:"KATRUNES",domains:"Domains",plots:"Plots",characters:"Characters"};
 document.querySelectorAll("[data-kw-drawer-tab]").forEach(function(b){var t=b.getAttribute("data-kw-drawer-tab");
  b.textContent=LAB[t]||t;b.classList.toggle("hot",t===tab);});
 var cnt={assets:null,inscriptions:null,runes:null,domains:null,plots:null,characters:null,activity:null};
 if(pf&&pf.address===a){cnt.inscriptions=pf.inscriptionCount;cnt.runes=arr(pf.runeBalances).length+arr(pf.etchedRunes).length;cnt.activity=arr(pf.activity).length;
  if(pfDomains&&pfDomains.address===a)cnt.domains=pfDomains.domains.length;
  if(pfPlots&&pfPlotsAddr===a)cnt.plots=pfPlots.plots.filter(function(p){return !p.pending;}).length;
  if(pfChars&&pfCharsAddr===a)cnt.characters=pfChars.chars.filter(function(p){return !p.pending;}).length;
  cnt.assets=cnt.inscriptions+cnt.runes+(cnt.domains||0);}
 document.querySelectorAll("[data-kw-filter]").forEach(function(b){var t=b.getAttribute("data-kw-filter");
  b.textContent=(t==="assets"?"All":t.charAt(0).toUpperCase()+t.slice(1))+(cnt[t]===null?"":" ("+cnt[t]+")");
  b.classList.toggle("hot",t===tab);});
 var SEL={assets:["KAT",pf&&pf.address===a?pf.balanceKat.toFixed(8)+" KAT":"UNKNOWN"],runes:["KATRUNES",cnt.runes],inscriptions:["KATORDINALS",cnt.inscriptions],plots:["KATLAS",cnt.plots],characters:["Characters",cnt.characters],domains:["Domains .kat/.kom/.rom/.8ie",cnt.domains]};
 document.querySelectorAll("[data-kw-asset-sel]").forEach(function(b){var t=b.getAttribute("data-kw-asset-sel"),v=SEL[t];if(v)b.textContent=v[0]+" · "+(v[1]===null||v[1]===undefined?"UNKNOWN":v[1]);b.classList.toggle("hot",t===tab);});
 var av=$("kw-avail"),un=$("kw-unavail"),ub=$("kw-utxo-badge");
 if(av)av.textContent=pf&&pf.address===a?kat(pf.spendableSat||0):"UNKNOWN";
 if(un)un.textContent=pf&&pf.address===a?kat(Math.max(0,(pf.balanceSat||0)-(pf.spendableSat||0))):"UNKNOWN";
 if(ub)ub.textContent="UTXO "+(pf&&pf.address===a?pf.utxoCount:"?");
 var pl=$("kw-drawer-pill");if(pl&&a)pl.title=a;
 var at=$("kw-addrtype-btn");if(at)at.textContent="Taproot · "+(a?a.slice(0,10)+"…"+a.slice(-4):"tkat1p…")+" ▾";
 var proof=$("kw-drawer-proof");
 if(proof&&pf)proof.textContent="Protected UTXOs: "+(pf.protectedUtxoCount||0)+" (inscription/KatRune) — never spent by Send/FORGE. Spendable UTXOs fund fees.";
 var ff=$("kw-drawer-forge-fee");
 if(ff){var gwRec=pfStatus&&pfStatus.forgeFeeRecipient;
  ff.textContent="Inscribe 0.05 KAT/KB + etch 0.001 KAT go to pinned "+FORGE_FEE_ADDR
   +(a===FORGE_FEE_ADDR?" — YOU are the FORGE fee recipient (connected wallet matches).":" — connected wallet is not the recipient.")
   +(gwRec?(gwRec===FORGE_FEE_ADDR?" Gateway matches pinned recipient.":" Gateway recipient MISMATCH — FORGE refuses."):" Gateway recipient UNKNOWN.");}
 if(!body)return;
 if(!pf||pf.address!==a){body.textContent=pfState==="offline"?"UNKNOWN — gateway offline/unreachable. Balance, assets, inscriptions, runes and activity are UNKNOWN until it answers. Nothing invented.":"UNKNOWN — portfolio loading from gateway indexer. Nothing invented.";return;}
 var rb=arr(pf.runeBalances),et=Array.isArray(pf.etchedRunes)?pf.etchedRunes:null,ins=arr(pf.inscriptions),act=arr(pf.activity);
 if(tab==="assets"){body.__pfSig=null;body.style.whiteSpace="pre-wrap";
  var spendU=arr(pf.utxos).filter(function(u){return u&&u.spendable&&!u.protected;}).length;
  body.textContent="KAT testnet balance: "+pf.balanceKat.toFixed(8)+" KAT\\nSpendable now: "+kat(pf.spendableSat||0)+"\\nNot spendable now (protected/immature): "+kat(Math.max(0,(pf.balanceSat||0)-(pf.spendableSat||0)))+"\\nUTXOs: "+pf.utxoCount+" total · "+(pf.protectedUtxoCount||0)+" protected"+(pf.utxos?" · "+spendU+" spendable listed":"")+(pf.utxosTruncated?" (list truncated)":"")+"\\nInscriptions: "+pf.inscriptionCount+(pf.inscriptionsTruncated?" (list truncated)":"")+"\\nKatRune balances: "+rb.length+(rb.length?" — "+rb.map(function(r){return rname(r)+" "+(r.displayAmount!==undefined?r.displayAmount:r.amount);}).join(", "):"")+"\\nKATRUNES etched by you: "+(et===null?"UNKNOWN (gateway does not report etchedKATRUNES yet)":et.length+(et.length?" — "+et.map(rname).join(", "):""))+"\\nDomains owned: "+(pfDomains&&pfDomains.address===a?pfDomains.domains.length+(pfDomains.domains.length?" — "+pfDomains.domains.map(function(x){return x.name;}).join(", "):""):"UNKNOWN (open the Domains tab)")+"\\nActivity entries: "+act.length+"\\nChain height: "+(pfStatus&&pfStatus.height!==undefined?pfStatus.height:"UNKNOWN")+" · testnet coins have no value";
 }else if(tab==="inscriptions"){body.style.whiteSpace="pre-wrap";
  var isig="ins:"+ins.map(function(i){return i.id+"|"+(i.contentType||"")+"|"+(i.confirmations||0);}).join(",");
  if(body.__pfSig===isig)return;body.__pfSig=isig;
  body.textContent="";
  if(!ins.length){body.textContent="No inscriptions at this address.";}
  var grid=document.createElement("div");grid.className="kwd-grid3";body.appendChild(grid);
  ins.slice(0,24).forEach(function(i){
   var card=document.createElement("button");card.type="button";card.className="kwd-insc";
   var ct=i.contentType||"unknown type";
   var url=null;
   if(typeof i.contentUrl==="string"&&/^\\/content\\/[0-9a-fA-F]{64}i\\d+$/.test(i.contentUrl))url=gw()+i.contentUrl;
   else if(/^[0-9a-fA-F]{64}i\\d+$/.test(String(i.id||"")))url=gw()+"/content/"+String(i.id).toLowerCase();
   var pv=window.__katPreview&&url?window.__katPreview.node({ct:ct,url:url,
    preview:url.replace("/content/","/preview/"),
    name:"Inscription "+(i.number!==undefined?"#"+i.number:i.id)}):null;
   var wrap=document.createElement("div");wrap.className="pv";
   if(pv)wrap.appendChild(pv);
   var post=inscPostage(i);
   var badge=document.createElement("span");badge.className="kwd-sats";
   badge.textContent=post!==null?post+" Katoshi":"postage UNKNOWN";
   wrap.appendChild(badge);card.appendChild(wrap);
   var ft=document.createElement("div");ft.className="ft";
   var nb=document.createElement("b");nb.textContent=i.number!==undefined?"#"+i.number:"#UNKNOWN";
   var dt=document.createElement("span");dt.textContent=inscDate(i);
   ft.append(nb,dt);card.appendChild(ft);
   card.title="Open inscription detail";
   card.addEventListener("click",function(){openInscDetail(i);});
   grid.appendChild(card);});
  if(ins.length>24){var more=document.createElement("div");
   more.textContent="Showing first 24 of "+ins.length+" inscriptions with previews.";
   body.appendChild(more);}
 }else if(tab==="runes"){
  var balById={};rb.forEach(function(r){if(r&&r.id)balById[r.id]=r;});
  var merged=rb.slice();arr(et).forEach(function(r){if(r&&r.id&&!balById[r.id])merged.push(r);});
  var rsig="runes:"+merged.map(function(r){var b=balById[r.id];
   return r.id+"|"+(b?(b.displayAmount!==undefined?b.displayAmount:b.amount):"0")+"|"+(r.logoInscriptionId||(r.logo&&r.logo.inscriptionId)||"")+"|"+(r.logoText||(r.logo&&r.logo.logoText)||"");}).join(",");
  if(body.__pfSig===rsig)return;body.__pfSig=rsig;
  body.textContent="";body.style.whiteSpace="normal";
  var head=document.createElement("div");
  head.textContent="RUNE TOKENS · "+rb.length+" balance(s) · "+(et===null?"etched UNKNOWN":et.length+" etched by you")+" · testnet, no value";
  head.style.cssText="font-weight:900;margin-bottom:10px";body.appendChild(head);
  if(!merged.length){var none=document.createElement("div");
   none.textContent="No KatKatRune balances or etched KatRunes at this address.";body.appendChild(none);}
  var grid=document.createElement("div");
  merged.forEach(function(r){
   var b=balById[r.id],mb=mintable(r);
   var tile=document.createElement("button");tile.type="button";tile.className="kwd-rune-row";
   var art=document.createElement("span");art.className="lg";
   var ln=window.__katPreview?window.__katPreview.logoNode(r,rname(r),true):null;
   if(ln){ln.style.width="100%";ln.style.height="100%";art.appendChild(ln);}
   else{var coin=document.createElement("span");
    var hue=0;String(r.id||rname(r)).split("").forEach(function(ch){hue=(hue*31+ch.charCodeAt(0))%360;});
    coin.textContent=r.symbol||rname(r).replace(/[^A-Z0-9]/gi,"").slice(0,2).toUpperCase()||"K";
    coin.style.cssText="width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font:900 17px system-ui,sans-serif;color:#fff;background:radial-gradient(circle at 32% 28%,hsl("+hue+",90%,62%),hsl("+hue+",85%,32%) 70%);border:2px solid hsl("+hue+",90%,70%)";
    art.appendChild(coin);}
   tile.appendChild(art);
   var nm=document.createElement("span");nm.className="nm";
   var nmb=document.createElement("b");nmb.textContent=rname(r);nm.appendChild(nmb);
   var nms=document.createElement("small");
   nms.textContent="$- · PRICE_NOT_SET"+(arr(et).some(function(x){return x.id===r.id;})?" · etched by you":"")+(mb===true?" · mintable":mb===false?" · not mintable":"")+" · id "+(r.id||"UNKNOWN");
   nm.appendChild(nms);tile.appendChild(nm);
   var rt=document.createElement("span");rt.className="rt";
   rt.textContent=(b?(b.displayAmount!==undefined?b.displayAmount:b.amount):"0")+(r.symbol?" "+r.symbol:"");
   var rts=document.createElement("small");rts.textContent="$-";rt.appendChild(rts);
   tile.appendChild(rt);
   tile.title="Open "+rname(r)+" detail";
   tile.addEventListener("click",function(){openRuneDetail(r,b);});
   grid.appendChild(tile);});
  body.appendChild(grid);
 }else if(tab==="plots"){body.__pfSig=null;body.style.whiteSpace="normal";body.textContent="";
  var phead=document.createElement("div");phead.textContent="KATLAS PLOTS OWNED · testnet, no value";phead.style.cssText="font-weight:900;margin-bottom:10px";body.appendChild(phead);
  ensurePlots(a);
  if(!pfPlots||pfPlotsAddr!==a){
   var pl=document.createElement("div");pl.textContent="Checking this wallet's inscriptions for KATLAS claim envelopes — local parsing of gateway content, nothing sent anywhere.";body.appendChild(pl);
  }else{
   var owned=pfPlots.plots.filter(function(p){return !p.pending;});
   var pend=pfPlots.plots.filter(function(p){return p.pending;});
   var KK=window.__katKatlas||null;
   var idxReady=!!(KK&&KK.indexInfo&&KK.indexInfo().ready);
   if(KK&&KK.scanIndex&&!idxReady){try{KK.scanIndex();}catch(e){}}
   if(!pfPlots.plots.length){var pn=document.createElement("div");pn.textContent="No KATLAS plots owned by this wallet yet ("+pfPlots.checked+" claim candidate(s) checked). Claim one in the KATLAS tab.";body.appendChild(pn);
   var pgb=document.createElement("button");pgb.type="button";pgb.className="btn hot";pgb.style.cssText="width:100%;min-height:48px;margin-top:8px";pgb.textContent="Claim a Plot — guided, step by step";pgb.addEventListener("click",function(){close();var tb=document.getElementById("tab-katlas");if(tb&&tb.click)tb.click();else if(typeof select==="function")select("katlas",true);setTimeout(function(){var KK3=window.__katKatlas;if(KK3&&KK3.guide&&KK3.guide.open)KK3.guide.open();},80);});body.appendChild(pgb);}
   if(pfPlots.plots.length){var pgrid=document.createElement("div");pgrid.className="kwd-plot-grid";
    pfPlots.plots.forEach(function(p){var i=p.insc;
     var pv=null,canonical=null;
     if(idxReady&&KK.plotView){try{pv=KK.plotView(p.plot);}catch(e){pv=null;}
      if(pv)canonical=pv.claimInscriptionId===i.id;}
     var card=document.createElement("div");
     card.className="kwd-plot-card"+(p.pending?" pending":canonical===false?" superseded":"");
     card.setAttribute("data-kw-plot",String(p.plot));
     var cv=document.createElement("canvas");cv.width=144;cv.height=108;cv.className="kwd-plot-thumb";
     cv.setAttribute("aria-label","Plot pattern for "+p.x+", "+p.y);card.appendChild(cv);
     if(KK&&KK.drawThumb){try{KK.drawThumb(cv,pv||{plot:p.plot,x:p.x,y:p.y,status:p.pending?"pending":"claimed",claimInscriptionId:i.id});}catch(e){}}
     var nm=document.createElement("div");nm.className="kwd-plot-name";
     nm.textContent="Plot "+p.x.toLocaleString()+", "+p.y.toLocaleString();card.appendChild(nm);
     var sb=document.createElement("div");sb.className="kwd-plot-sub";
     sb.textContent="#"+p.plot.toLocaleString()+" · "+p.district.name;card.appendChild(sb);
     var cl=document.createElement("button");cl.type="button";cl.className="kwd-plot-link";
     cl.textContent="Claim inscription "+(i.number!==undefined&&i.number!==null?"#"+i.number:"#UNKNOWN");
     cl.addEventListener("click",function(){openInscDetail(i);});
     card.appendChild(cl);
     var st=document.createElement("div");
     if(p.pending){st.className="kwd-plot-sub pending";st.textContent="PENDING — claim unconfirmed, not owned yet";}
     else if(canonical===false){st.className="kwd-plot-sub";st.textContent="Superseded claim — the KATLAS index has an earlier confirmed claim for this plot; first confirmed claim wins. This inscription is yours, the plot is not.";}
     else if(pv&&pv.owner&&pv.owner!==a){st.className="kwd-plot-sub";st.textContent="Index shows a different current owner — portfolio may be stale; tap Refresh.";}
     else{st.className="kwd-plot-sub gold";st.textContent="Yours"+(idxReady?" · index-confirmed":" · index check pending");}
     card.appendChild(st);
     if(pv&&pv.build){var bl=document.createElement("div");bl.className="kwd-plot-sub gold";var bh=pv.buildHistory&&pv.buildHistory.length?pv.buildHistory.length:1;bl.textContent="Built — v"+pv.build.version+" · "+pv.build.blocks+" blocks · "+bh+" version"+(bh===1?"":"s")+" — travels with the plot";card.appendChild(bl);}
     var acts=document.createElement("div");acts.className="kwd-plot-actions";
     function abtn(label,fn){var b=document.createElement("button");b.type="button";b.className="btn";b.textContent=label;b.addEventListener("click",fn);acts.appendChild(b);return b;}
     abtn("View on map",function(){kwGotoPlot(p.plot,"");});
     if(!p.pending&&canonical!==false){
      abtn("Enter city here",function(){kwGotoPlot(p.plot,"city");});
      abtn("Build",function(){kwGotoPlot(p.plot,"build");});
      abtn("Transfer",function(){kwdToast("Transfer Plot "+p.x.toLocaleString()+", "+p.y.toLocaleString()+" — Send in this inscription's detail moves the claim inscription; the plot follows it.");openInscDetail(i);});
      abtn("List for sale",function(){kwdToast("Opening the Marketplace list form prefilled with this plot's claim inscription — set your price there. Nothing listed yet.");
       close();location.hash="#inscriptions";
       setTimeout(function(){var t=document.querySelector('[data-koview="market"]');if(t)t.click();
        var ai=document.getElementById("kmkt-asset");if(ai)ai.value=String(i.id||"");
        var ty=document.getElementById("kmkt-type");if(ty)ty.value="inscription";
        var st2=document.getElementById("kmkt-status");
        if(st2)st2.textContent="List form prefilled with the claim inscription for Plot "+p.x.toLocaleString()+", "+p.y.toLocaleString()+" ("+String(i.id||"")+"). Set your price and tap List — nothing is listed yet. Everything built on this plot goes with it: the buyer gets the land and the buildings, and can keep building on top of them.";
        var pr=document.getElementById("kmkt-price");if(pr&&pr.focus)pr.focus();},140);});
     }
     card.appendChild(acts);
     pgrid.appendChild(card);});
    body.appendChild(pgrid);}
   if(pend.length){var pp=document.createElement("div");pp.textContent=pend.length+" claim(s) still unconfirmed — shown as PENDING above, never as owned.";body.appendChild(pp);}
   if(pfPlots.unreadable){var pu=document.createElement("div");pu.textContent=pfPlots.unreadable+" candidate inscription(s) could not be read from the gateway — NOT counted as plots or as non-plots.";body.appendChild(pu);}
  }
 }else if(tab==="characters"){body.__pfSig=null;body.style.whiteSpace="normal";body.textContent="";
  var chead=document.createElement("div");chead.textContent="KATLAS CHARACTERS OWNED · testnet, no value";chead.style.cssText="font-weight:900;margin-bottom:10px";body.appendChild(chead);
  ensureCharacters(a);
  if(!pfChars||pfCharsAddr!==a){
   var chl=document.createElement("div");chl.textContent="Checking this wallet's inscriptions for KATLAS character envelopes — local parsing of gateway content, nothing sent anywhere.";body.appendChild(chl);
  }else{
   var KKc=window.__katKatlas||null;
   var cIdxReady=!!(KKc&&KKc.indexInfo&&KKc.indexInfo().ready);
   if(KKc&&KKc.scanIndex&&!cIdxReady){try{KKc.scanIndex();}catch(e){}}
   if(!pfChars.chars.length){var cn=document.createElement("div");cn.textContent="No KATLAS characters owned by this wallet yet ("+pfChars.checked+" candidate(s) checked). Generate and claim one free in the KATLAS tab — claiming costs inscription + network only.";body.appendChild(cn);}
   if(pfChars.chars.length){var cgrid=document.createElement("div");cgrid.className="kwd-plot-grid";
    pfChars.chars.forEach(function(p){var i=p.insc;
     var cst=null,canonical=null;
     if(p.engine){if(cIdxReady&&KKc&&KKc.characters&&KKc.characters.engineStatusFor){try{cst=KKc.characters.engineStatusFor(p.engine,p.spec);}catch(e){cst=null;}
      if(cst&&cst.status==="claimed")canonical=cst.inscriptionId===i.id;}}
     else if(cIdxReady&&KKc&&KKc.characters&&KKc.characters.statusFor){try{cst=KKc.characters.statusFor(p.traits);}catch(e){cst=null;}
      if(cst&&cst.status==="claimed")canonical=cst.inscriptionId===i.id;}
     var card=document.createElement("div");
     card.className="kwd-plot-card"+(p.pending?" pending":canonical===false?" superseded":"");
     card.setAttribute("data-kw-character",String(i.id));
     var cv=document.createElement("canvas");cv.width=144;cv.height=180;cv.className="kwd-plot-thumb";
     cv.setAttribute("aria-label","Voxel character portrait");card.appendChild(cv);
     if(p.engine){try{var cx2=cv.getContext("2d");if(cx2){cx2.fillStyle="#0b0e14";cx2.fillRect(0,0,144,180);
      var swt=KW_SWATCH[p.engine];var swk=["skin","accent","shirtColor","pantsColor"];
      for(var swi=0;swi<4;swi++){var hx2=p.engine==="gpk-blox"?p.spec[swk[swi]]:(swt&&swt[swk[swi]]?swt[swk[swi]][p.spec[swk[swi]]]:null);
       cx2.fillStyle=hx2||"#222";cx2.fillRect(12+swi*31,118,26,26);}
      cx2.fillStyle="#e8ecf4";cx2.font="900 21px system-ui";cx2.textAlign="center";
      cx2.fillText(p.engine==="dirty-blocks"?"DIRTY":p.engine==="clowns"?"CLOWN":"GPK",72,58);
      cx2.font="700 11px system-ui";cx2.fillStyle="#9aa4b2";
      cx2.fillText("BLOCKS STUDIO",72,78);}}catch(e){}}
     else if(KKc&&KKc.characters&&KKc.characters.drawPortrait){try{KKc.characters.drawPortrait(cv,p.traits);}catch(e){}}
     var nm=document.createElement("div");nm.className="kwd-plot-name";
     nm.textContent=p.name?p.name:"KATLAS Citizen";card.appendChild(nm);
     var sb=document.createElement("div");sb.className="kwd-plot-sub";
     sb.textContent="Character "+(i.number!==undefined&&i.number!==null?"#"+i.number:"#UNKNOWN")+" · "+(p.engine?(KW_ENGINES[p.engine]?KW_ENGINES[p.engine].t:p.engine)+" · "+kwEngineSummary(p.engine,p.spec):kwCharSummary(p.traits));card.appendChild(sb);
     var cl=document.createElement("button");cl.type="button";cl.className="kwd-plot-link";
     cl.textContent="Claim inscription "+(i.number!==undefined&&i.number!==null?"#"+i.number:"#UNKNOWN");
     cl.addEventListener("click",function(){openInscDetail(i);});
     card.appendChild(cl);
     var st=document.createElement("div");
     if(p.pending){st.className="kwd-plot-sub pending";st.textContent="PENDING — claim unconfirmed, not owned yet";}
     else if(canonical===false){st.className="kwd-plot-sub";st.textContent="Duplicate claim — the KATLAS index has an earlier confirmed claim for this exact combination; first confirmed claim wins. This inscription is yours, the combination is not.";}
     else if(cst&&cst.owner&&cst.owner!==a){st.className="kwd-plot-sub";st.textContent="Index shows a different current owner — portfolio may be stale; tap Refresh.";}
     else{st.className="kwd-plot-sub gold";st.textContent="Yours"+(cIdxReady?" · index-confirmed":" · index check pending")+(p.engine?" · "+(KW_ENGINES[p.engine]?KW_ENGINES[p.engine].t:p.engine)+" citizen — rendered by its own studio (KATLAS Citizens tab)":" · your city avatar");}
     card.appendChild(st);
     var acts=document.createElement("div");acts.className="kwd-plot-actions";
     function abtn2(label,fn){var b=document.createElement("button");b.type="button";b.className="btn";b.textContent=label;b.addEventListener("click",fn);acts.appendChild(b);return b;}
     abtn2("View in KATLAS",function(){kwGotoCharacter(i.id);});
     if(!p.pending&&canonical!==false){
      abtn2("Transfer",function(){kwdToast("Transfer this character — Send in this inscription's detail moves the claim inscription; the character follows it.");openInscDetail(i);});
      abtn2("List for sale",function(){kwdToast("Opening the Marketplace list form prefilled with this character's claim inscription — set your price there. Nothing listed yet.");
       close();location.hash="#inscriptions";
       setTimeout(function(){var t=document.querySelector('[data-koview="market"]');if(t)t.click();
        var ai=document.getElementById("kmkt-asset");if(ai)ai.value=String(i.id||"");
        var ty=document.getElementById("kmkt-type");if(ty)ty.value="inscription";
        var st2=document.getElementById("kmkt-status");
        if(st2)st2.textContent="List form prefilled with the character claim inscription for "+(p.name?p.name:"KATLAS Citizen")+" ("+String(i.id||"")+") — the same inscription the wallet Plots tab prefills for a plot. Set your price and tap List — nothing is listed yet. Citizens are avatars: if this citizen is the one standing on your plots as your city avatar, selling it makes it the buyer's avatar when the sale settles.";
        var pr=document.getElementById("kmkt-price");if(pr&&pr.focus)pr.focus();},140);});
     }
     card.appendChild(acts);
     cgrid.appendChild(card);});
    body.appendChild(cgrid);}
   var cpend=pfChars.chars.filter(function(p){return p.pending;});
   if(cpend.length){var cpp=document.createElement("div");cpp.textContent=cpend.length+" character claim(s) still unconfirmed — shown as PENDING above, never as owned.";body.appendChild(cpp);}
   if(pfChars.unreadable){var cpu=document.createElement("div");cpu.textContent=pfChars.unreadable+" candidate inscription(s) could not be read from the gateway — NOT counted as characters or as non-characters.";body.appendChild(cpu);}
  }
 }else if(tab==="domains"){body.__pfSig=null;body.style.whiteSpace="normal";body.textContent="";
  var dhead=document.createElement("div");dhead.textContent="DOMAINS OWNED · testnet, no value";dhead.style.cssText="font-weight:900;margin-bottom:10px";body.appendChild(dhead);
  if(!pfDomains||pfDomains.address!==a||Date.now()-pfDomainsAt>15000){
   if(pfDomainsState!=="loading"){pfDomainsState="loading";
    getJson(gw()+"/address/"+encodeURIComponent(a)+"/domains").then(function(res){
     pfDomainsAt=Date.now();
     if(res.status===200&&res.data&&Array.isArray(res.data.domains)){pfDomains={address:a,domains:res.data.domains};pfDomainsState="live";}
     else pfDomainsState="offline";
     if(tab==="domains")render();}).catch(function(){pfDomainsAt=Date.now();pfDomainsState="offline";if(tab==="domains")render();});}
   var dl=document.createElement("div");dl.textContent=pfDomains&&pfDomains.address===a?"Refreshing domains from gateway…":"UNKNOWN — loading domains from gateway indexer. Nothing invented.";body.appendChild(dl);}
  if(pfDomains&&pfDomains.address===a){
   if(!pfDomains.domains.length){var dn=document.createElement("div");dn.textContent="No .kat domains owned by this wallet yet.";body.appendChild(dn);}
   if(pfDomains.domains.length){var dgrid=document.createElement("div");dgrid.className="kwd-dom-grid";
   var NSL={kat:".kat",kom:".kom",rom:".rom","8ie":".8ie",company:".company",nexthustle:".NextHustle",katordinals:".katordinals",enterprise:".enterprise"};
   var NSH={kat:45,kom:120,rom:190,"8ie":320,company:210,nexthustle:275,katordinals:14,enterprise:160};
   var CATL={interactive:"Interactive",music:"Music",business:"Business",creator:"Creator / Portfolio",tools:"Tools",community:"Community",personal:"Personal",other:"Other"};
   pfDomains.domains.forEach(function(x){if(!x||!x.name)return;
    var ns=x.namespace||String(x.name).split(".").pop();
    var site=x.records&&x.records.site?x.records.site:null;
    var hasSite=!!(site&&(site.hasSite||site.contentType||site.data));
    var target=hasSite?"#domain/"+x.name+"/open":"#domain/"+x.name;
    var card=document.createElement("button");card.type="button";card.className="kwd-dom-card";
    card.style.setProperty("--h",String(NSH[ns]!==undefined?NSH[ns]:45));
    card.setAttribute("data-kw-domain",x.name);
    card.setAttribute("data-kw-domain-target",target);
    var pv=document.createElement("div");pv.className="kwd-dom-pv";
    var mono=document.createElement("span");mono.className="kwd-dom-mono";
    mono.textContent=String(x.label||String(x.name).split(".")[0]||"?").replace(/[^a-z0-9]/gi,"").slice(0,2).toUpperCase()||"K";
    pv.appendChild(mono);
    var cap=document.createElement("span");cap.className="kwd-dom-pvcap";
    cap.textContent=hasSite?"WEBSITE v"+(site.version||1):"NO WEBSITE YET";
    pv.appendChild(cap);card.appendChild(pv);
    var ft=document.createElement("div");ft.className="kwd-dom-ft";
    var nb=document.createElement("b");nb.textContent=x.name;ft.appendChild(nb);
    var tags=document.createElement("div");tags.className="kwd-dom-tags";
    var chip=document.createElement("span");chip.className="kwd-dom-chip";chip.textContent=NSL[ns]||("."+ns);tags.appendChild(chip);
    if(hasSite){var bd=document.createElement("span");bd.className="kwd-dom-badge";bd.textContent="Website v"+(site.version||1);tags.appendChild(bd);
    var cb=document.createElement("span");cb.className="kwd-dom-chip";cb.textContent=(site.cat&&CATL[site.cat])?CATL[site.cat]:(site.category||"Uncategorized");tags.appendChild(cb);}
    ft.appendChild(tags);
    var meta=document.createElement("span");meta.className="kwd-dom-meta";
    meta.textContent=(hasSite?"":"No website yet · ")+"Claimed · height "+(x.height!==undefined&&x.height!==null?x.height:"UNKNOWN");
    ft.appendChild(meta);card.appendChild(ft);
    card.title=hasSite?("Open "+x.name+" website — full view"):("Open "+x.name+" detail — no website yet");
    card.addEventListener("click",function(){close();location.hash=target;});
    dgrid.appendChild(card);});
   body.appendChild(dgrid);}
  }else if(pfDomainsState==="offline"){var df=document.createElement("div");df.textContent="UNKNOWN — gateway domains route unavailable. Nothing invented.";body.appendChild(df);}
  var claimB=document.createElement("button");claimB.type="button";claimB.className="btn hot";claimB.textContent="Claim / manage .kat domains";
  claimB.addEventListener("click",function(){close();location.hash="#domains";});body.appendChild(claimB);
 }else{body.__pfSig=null;body.style.whiteSpace="normal";body.textContent="";
  prunePendingSends(act);
  var pend=pendingSends().filter(function(x){return x&&x.txid&&!act.some(function(y){return y.txid===x.txid;});});
  var hhead=document.createElement("div");hhead.textContent="HISTORY · "+(act.length+pend.length)+" entr"+(act.length+pend.length===1?"y":"ies")+" · tap a row for txid detail · testnet, no value";
  hhead.style.cssText="font-weight:900;margin-bottom:10px";body.appendChild(hhead);
  if(!act.length&&!pend.length){var hn=document.createElement("div");hn.textContent="No confirmed or pending activity yet.";body.appendChild(hn);}
  pend.forEach(function(x){
   var b=document.createElement("button");b.type="button";b.className="kwd-hist";
   var st=x.status==="uncertain"?"Uncertain":x.status==="failed"?"Failed":"Pending";
   b.textContent="↑ Sent · "+kat(x.amountSat||0);
   var badge=document.createElement("span");badge.className="st"+(st==="Failed"?" fail":"");badge.textContent=st;b.appendChild(badge);
   var sm=document.createElement("small");
   sm.textContent="To "+(x.name?x.name+" → ":"")+(x.to||"UNKNOWN")+" · "+(x.time?new Date(x.time).toLocaleString():"time UNKNOWN")+" · fee "+(x.feeSat!==undefined?x.feeSat+" "+feeUnit(x.net||netId):"UNKNOWN")+" · not confirmed yet";
   b.appendChild(sm);
   var det=document.createElement("small");det.hidden=true;det.textContent="txid "+x.txid+" · status "+st+" — verify in explorer before any resend.";
   b.appendChild(det);
   b.addEventListener("click",function(){det.hidden=!det.hidden;});
   body.appendChild(b);});
  act.forEach(function(x){
   var delta=typeof x.deltaSat==="number"?x.deltaSat:((x.receivedSat||0)-(x.sentSat||0));
   var dir=x.coinbase?"⛏ Coinbase":delta>0?"↓ Received":delta<0?"↑ Sent":"• "+String(x.type||x.kind||x.label||"Activity").toUpperCase();
   var b=document.createElement("button");b.type="button";b.className="kwd-hist";
   b.textContent=dir+" · "+(delta>=0?"+":"−")+kat(Math.abs(delta)).replace(" KAT","")+" KAT"+(x.label&&delta===0?" · "+x.label:"");
   var conf=typeof x.confirmations==="number"?x.confirmations:null;
   var badge=document.createElement("span");badge.className="st"+(conf>0?" conf":"");
   badge.textContent=conf>0?"Confirmed":conf===0?"Pending":"UNKNOWN";b.appendChild(badge);
   var cp=x.counterparty||x.from||x.to||x.recipient||x.sender||null;
   var when=x.timestamp||x.time||x.blockTime||null;
   var sm=document.createElement("small");
   sm.textContent=String(x.type||x.kind||"transfer").toUpperCase()+" · counterparty "+(cp?truncA(String(cp)):"UNKNOWN (gateway does not report it)")
    +" · "+(when?new Date(typeof when==="number"&&when<1e12?when*1000:when).toLocaleString():"height "+(x.height!==undefined?x.height:"UNKNOWN"))
    +" · fee "+(typeof x.feeSat==="number"?x.feeSat+" "+feeUnit(x.net||netId):"UNKNOWN")
    +(conf!==null?" · "+conf+" conf":"")
    +((x.receivedSat||x.sentSat)?" · received "+kat(x.receivedSat||0)+" · sent "+kat(x.sentSat||0):"");
   b.appendChild(sm);
   var det=document.createElement("small");det.hidden=true;
   det.textContent="txid "+(x.txid||"UNKNOWN")+" · height "+(x.height!==undefined?x.height:"UNKNOWN")
    +" · status "+badge.textContent+(x.label?" · "+x.label:"")
    +(cp?" · counterparty full "+cp:" · counterparty UNKNOWN — gateway activity does not report it, nothing invented");
   b.appendChild(det);
   b.addEventListener("click",function(){det.hidden=!det.hidden;});
   body.appendChild(b);});
 }
 renderHome();renderUtxo();
}
async function refresh(){
 if(netId==="btct"){await refreshBtc();return;}
 var a=acct(),g=gw();
 if(a)lastAcct=a;
 if(!a){if(pf&&lastAcct){pfState="stale";render();return;}
  pfState="idle";render();return;}
 if(!g){pfState="offline";render();return;}
 if(pfBusy)return;pfBusy=true;
 if(!pf||pf.address!==a)pfState="loading";
 render();
 try{var rs=await Promise.all([getJson(g+"/status"),getJson(g+"/address/"+encodeURIComponent(a))]);
  if(rs[0].data&&rs[0].data.ok)pfStatus=rs[0].data;
  var npf=normalizePf(rs[1].data,a);if(npf){pf=npf;pfState="live";pfAt=Date.now();}
  else pfState="offline"; /* keep last good pf for this address */
 }catch(e){pfState="offline";}
 pfBusy=false;pfDomainsAt=0;
 render();if(typeof updateSendUi==="function")updateSendUi();
 if(window.__katWallet&&window.__katWallet.refreshBalance)window.__katWallet.refreshBalance();
}
function pollRefresh(){[2000,5000,10000,20000,40000,75000].forEach(function(ms){setTimeout(function(){refresh();},ms);});}
async function watchClaim(prevSat,out,txid){var delays=[2000,4000,8000,15000,25000,40000,60000];
 for(var i=0;i<delays.length;i++){await new Promise(function(r){setTimeout(r,delays[i]-(i?delays[i-1]:0));});
  await refresh();
  if(pf&&typeof pf.balanceSat==="number"&&prevSat!==null&&pf.balanceSat>prevSat){
   if(out)out.textContent="DRIP CONFIRMED txid "+txid+" — balance now "+pf.balanceKat.toFixed(8)+" KAT (was "+(prevSat/1e8).toFixed(8)+").";
   return;}}
 if(out&&pf)out.textContent="DRIP SENT txid "+txid+" — still confirming/indexing, balance "+pf.balanceKat.toFixed(8)+" KAT; auto-refresh keeps checking every 15s.";}
function close(){if(d)d.hidden=true;/* keep 15s portfolio poll running while connected, drawer open or closed */}
function open(){showView("main");if(menu)menu.hidden=true;if(more)more.setAttribute("aria-expanded","false");if(!d)return;d.hidden=false;refresh();
 if(!pfTimer&&typeof setInterval==="function")pfTimer=setInterval(function(){if(!document.hidden&&acct())refresh();},15000);}
if(l)l.addEventListener("click",function(e){e.preventDefault();open();});
if(c)c.addEventListener("click",close);
document.addEventListener("keydown",function(e){if(e.key!=="Escape")return;var sh=$("kw-sheet");if(sh&&!sh.hidden)closeSheet();else close();});
function showView(v){["main","assets","discover","utxo","insc","rune","abook","receive","send","settings"].forEach(function(x){var el=$("kw-view-"+x);if(el){el.hidden=x!==v;
 if(x===v){el.classList.remove("kwd-view-in");void el.offsetWidth;el.classList.add("kwd-view-in");}}});
 document.querySelectorAll(".kwd-bottom [data-kw-view]").forEach(function(b){var bv=b.getAttribute("data-kw-view");b.classList.toggle("hot",bv===v||(bv==="assets"&&(v==="insc"||v==="rune"||v==="utxo"))||(bv==="settings"&&v==="abook")||(bv==="main"&&(v==="receive"||v==="send")));});
 if(v==="discover")renderDiscover();
 if(v==="utxo")renderUtxo();
 if(v==="abook")renderAbook();
 if(d)d.scrollTop=0;
 if(v==="receive"&&typeof renderReceive==="function")renderReceive(acct());
 if(v==="send"&&typeof updateSendUi==="function"){updateSendUi();fetchFeeTiers();}
 var viewEl=$("kw-view-"+v);
 if(viewEl&&viewEl.querySelector){var foc=viewEl.querySelector(v==="send"?"#kw-send-dest":"button");
  if(foc&&foc.focus)setTimeout(function(){try{foc.focus({preventScroll:true});}catch(e){foc.focus();}},40);}}
function setTab(t){tab=t;showView(t==="activity"?"main":"assets");render();}
function kwdToast(m){var t=document.getElementById("kw-toast");if(!t)return;
 t.textContent=m;t.hidden=false;clearTimeout(kwdToast._t);
 kwdToast._t=setTimeout(function(){t.hidden=true;},2400);}
function closeSheet(){var sh=$("kw-sheet");if(sh)sh.hidden=true;}
function sheetOption(title,sub,sel,disabled,fn){var b=document.createElement("button");
 b.type="button";b.className="kwd-option"+(sel?" sel":"");b.disabled=!!disabled;
 var main=document.createElement("span"),t=document.createElement("b"),sm=document.createElement("small");
 t.textContent=title;sm.textContent=sub;main.append(t,sm);b.appendChild(main);
 if(sel){var ck=document.createElement("span");ck.className="kwd-check";ck.textContent="✓";b.appendChild(ck);}
 if(fn&&!disabled)b.addEventListener("click",fn);return b;}
function openSheet(kind){var sh=$("kw-sheet"),title=$("kw-sheet-title"),box=$("kw-sheet-options");
 if(!sh||!title||!box)return;box.textContent="";var a=acct();
 if(kind==="network"){title.textContent="Select Network";
  ["kat","btct","fractalT","btc","fractal","katmain"].forEach(function(id){var N=NETS[id];
   var sub=id==="kat"?"kat:testnet · tkat1p… · LIVE · testnet coins have NO value"
    :id==="btct"?"Bitcoin testnet4 · tb1p… · LIVE · provider mempool.space testnet4 Esplora · testnet coins have NO value"
    :N.note;
   box.appendChild(sheetOption((N.icon?N.icon+" ":"")+N.name,sub,netId===id,!N.live,N.live?function(){setNetwork(id);}:null));});}
 else if(kind==="more"){title.textContent="More";
  box.appendChild(sheetOption("💧 Faucet","Claim 10 test KAT (KAT Testnet, Receive view)",false,false,function(){closeSheet();showView("receive");}));
  box.appendChild(sheetOption("▤ UTXO Manager","Every UTXO, protected vs spendable",false,false,function(){closeSheet();showView("utxo");}));
  box.appendChild(sheetOption("🧾 Paper Wallet","Offline paper wallet generator (opens paper-wallet.html)",false,false,function(){closeSheet();close();window.open("paper-wallet.html","_blank");}));
  box.appendChild(sheetOption("🌐 .kat Domains","Claim / manage / publish .kat domain websites",false,false,function(){closeSheet();close();location.hash="#domains";}));
  box.appendChild(sheetOption("⚙ Settings","Lock, auto-lock, address book, about",false,false,function(){closeSheet();showView("settings");}));}
 else if(kind==="abook"){title.textContent="Address Book";
  var bk=abookLoad();
  if(!bk.length)box.appendChild(sheetOption("No saved contacts","Add one in Settings → Address Book",false,true,null));
  bk.forEach(function(en){box.appendChild(sheetOption(en.name,en.address,false,false,function(){closeSheet();var de=$("kw-send-dest");if(de){de.value=en.address;sendDest=destCheck(en.address);resolveDest(true);updateSendUi();kwdToast("Recipient set from Address Book");}}));});}
 else if(kind==="account"){title.textContent="Select Account";
  box.appendChild(sheetOption("HD Wallet #1 · Account 1",a?a.slice(0,12)+"…"+a.slice(-6)+" · Taproot":"Not connected · connect or create a wallet",true,false,closeSheet));
  box.appendChild(sheetOption("Wallet settings","Lock, auto-lock, refresh, disconnect",false,false,function(){closeSheet();showView("settings");}));
  box.appendChild(sheetOption("Add / import account","One browser account for now — use Connect to create, import or switch vault (replace warns first)",false,true,null));}
 else if(kind==="fee-custom"){title.textContent="Custom network fee";openCustomFee(box);}
 else{title.textContent="Address Type";
  box.appendChild(sheetOption("Taproot","P2TR · "+(a?a.slice(0,12)+"…"+a.slice(-6):"tkat1p…")+" · Recommended",true,false,closeSheet));
  box.appendChild(sheetOption("Native SegWit","P2WPKH · tkat1q… · Not supported in browser wallet yet — no silent fallback",false,true,null));}
 sh.hidden=false;}
document.querySelectorAll("[data-kw-sheet]").forEach(function(b){b.addEventListener("click",function(){openSheet(b.getAttribute("data-kw-sheet"));});});
document.querySelectorAll("[data-kw-sheet-close]").forEach(function(b){b.addEventListener("click",closeSheet);});
document.querySelectorAll("[data-kw-drawer-tab]").forEach(function(b){b.addEventListener("click",function(){setTab(b.getAttribute("data-kw-drawer-tab"));});});
document.querySelectorAll("[data-kw-filter]").forEach(function(b){b.addEventListener("click",function(){setTab(b.getAttribute("data-kw-filter"));});});
document.querySelectorAll("[data-kw-asset-sel]").forEach(function(b){b.addEventListener("click",function(){setTab(b.getAttribute("data-kw-asset-sel"));});});
document.querySelectorAll("[data-kw-view]").forEach(function(b){b.addEventListener("click",function(){showView(b.getAttribute("data-kw-view"));});});
document.querySelectorAll("[data-kw-info]").forEach(function(b){b.addEventListener("click",function(){var x=$(b.getAttribute("data-kw-info"));if(x)x.hidden=!x.hidden;});});
document.querySelectorAll("[data-kw-goto-tab]").forEach(function(b){b.addEventListener("click",function(){var x=$("kw-protected");if(x)x.hidden=true;setTab(b.getAttribute("data-kw-goto-tab"));});});
var po=$("kw-protected-open");if(po)po.addEventListener("click",function(){var x=$("kw-protected");if(x){x.hidden=!x.hidden;if(!x.hidden&&x.scrollIntoView)x.scrollIntoView({block:"nearest"});}});
var ah=$("kw-act-history");if(ah)ah.addEventListener("click",function(){setTab("activity");});
var am=$("kw-act-more");if(am)am.addEventListener("click",function(){openSheet("more");});
/* kw-nav-explore is the Discover bottom-nav button now — handled by data-kw-view. */
var rb=$("kw-drawer-receive-btn"),sb=$("kw-drawer-send-btn"),rf=$("kw-drawer-refresh"),dc=$("kw-drawer-disconnect");
if(rb)rb.addEventListener("click",function(){showView("receive");render();renderReceive(netAcct());});
if(sb)sb.addEventListener("click",function(){showView("send");updateSendUi();
 if(wmode()==="desktop"){var st=$("kw-send-status");if(st){st.textContent="Desktop-connected here is address/portfolio only — Send in the desktop wallet app (same address).";st.className="kwd-msg warn";}}});
if(rf)rf.addEventListener("click",refresh);
var eyeB=$("kw-drawer-eye"),lockB=$("kw-drawer-lock"),lmS=$("kw-drawer-lockmins");
if(lmS&&window.__katWallet&&window.__katWallet.lockMins)lmS.value=String(window.__katWallet.lockMins());
if(eyeB)eyeB.addEventListener("click",function(){if(window.__katWallet&&window.__katWallet.toggleHideBal)window.__katWallet.toggleHideBal();render();});
if(lockB)lockB.addEventListener("click",function(){if(window.__katWallet&&window.__katWallet.lockNow)window.__katWallet.lockNow("manual");render();});
if(lmS)lmS.addEventListener("change",function(){if(window.__katWallet&&window.__katWallet.setLockMins)window.__katWallet.setLockMins(lmS.value);});
if(dc)dc.addEventListener("click",function(){if(pfTimer){clearInterval(pfTimer);pfTimer=null;}pf=null;pfStatus=null;lastAcct=null;pfState="idle";close();if(window.__katWallet&&window.__katWallet.disconnect)window.__katWallet.disconnect();});
document.querySelectorAll("[data-kw-copy2]").forEach(function(b){b.addEventListener("click",async function(){try{await navigator.clipboard.writeText(netAcct()||"");b.textContent="Copied";kwdToast("Address copied");setTimeout(function(){b.textContent="Copy address";},1600);}catch(e){b.textContent="Copy failed";kwdToast("Copy failed — select the address");}});});
var cp=$("kw-drawer-copy");
if(cp)cp.addEventListener("click",async function(){try{await navigator.clipboard.writeText(netAcct()||"");cp.textContent="✓";kwdToast("Address copied");setTimeout(function(){cp.textContent="⧉";},1600);}catch(e){cp.textContent="Copy failed — select address above";kwdToast("Copy failed — select the address");}});
var fc=$("kw-drawer-faucet");
if(fc)fc.addEventListener("click",async function(){var out=$("kw-drawer-faucet-out"),a=acct(),g=gw();
 if(netId!=="kat"){if(out)out.textContent="Faucet is KAT Testnet only — switch network to KAT Testnet to claim.";return;}
 if(!a||!g){out.textContent="FAUCET OFFLINE — connect wallet + gateway first.";return;}
 out.textContent="Claiming…";var prevSat=pf&&typeof pf.balanceSat==="number"?pf.balanceSat:null;
 try{var r=await fetch(g+"/api/faucet/claim",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"omit",referrerPolicy:"no-referrer",body:JSON.stringify({address:a})});
  var j=await r.json().catch(function(){return null;});
  var rsn=(j&&(j.reason||j.error))||"unknown";
  out.textContent=j&&j.ok?("DRIP SENT txid "+j.txid+" height "+j.height+" — waiting for confirmation, balance updates here automatically…"):
   ("REFUSED "+rsn+" — "+((j&&j.detail)||"no detail from gateway")+
    (/^(internal|unknown)$/i.test(String(rsn))?
     " — nothing sent, try again in a moment.":""));
  if(j&&j.ok)watchClaim(prevSat,out,j.txid);else refresh();
 }catch(e){out.textContent="FAUCET UNREACHABLE — nothing sent.";}});
function parseAmount(t){var m=/^(\\d+)(?:\\.(\\d{1,8}))?$/.exec(String(t||"").trim());if(!m)return null;
 var sat=BigInt(m[1])*100000000n+BigInt(((m[2]||"").padEnd(8,"0"))||"0");
 return sat>0n&&sat<=9007199254740991n?Number(sat):null;}
function isTkatP(a){return typeof a==="string"&&/^tkat1p[ac-hj-np-z02-9]{58}$/.test(a);}
var lastSendProof=null;
async function liveRate(userRate){try{
  var r=await getJson(gw()+"/api/mempool");
  if(!r||r.status!==200||!r.data||r.data.ok===false)throw new Error("UNKNOWN");
  var c=katCongestionRate(r.data,userRate);
  return{rate:c.rate,note:c.raised?c.reason:""};
 }catch(e){return{rate:userRate,note:"Mempool congestion UNKNOWN — gateway /api/mempool unreachable; kept your "+userRate+" Katoshi/vB, not blocked."};}}
function buildPacket(dest,amountSat,rate){
 var a=acct();
 var sel=katSelectCoins(pf&&pf.utxos||[],{targetSat:amountSat,
  feeSatFor:function(n,withChange){return Math.ceil((10.5+57.5*n+43*(withChange?2:1))*rate-1e-9);}});
 lastSendProof=sel;
 if(!sel.ok)throw new Error(sel.code==="DESCENDANT_LIMIT"?sel.detail:
  "INSUFFICIENT_TESTNET_FUNDS spendable "+sel.spendableSat+" Katoshi — protected/inscription/KatRune UTXOs never spent ("+sel.excludedProtected.count+" protected, "+sel.excludedDescendant.count+" too-deep excluded), nothing sent");
 return packet(a,dest,amountSat,rate,sel.inputs,sel.withChange?sel.change:0,sel.feeSat);}
function packet(a,dest,amountSat,rate,inputs,change,feeSat){
 var outputs=[{role:"payment",address:dest,amountSat:amountSat}];
 if(change>=330)outputs.push({role:"change",address:a,amountSat:change});
 var nb=new Uint8Array(16);crypto.getRandomValues(nb);
 return{version:3,chainId:"kat-testnet",sighashType:0,
  transfer:{destination:dest,amountSat:amountSat,feeRateSatPerVb:rate},
  inputs:inputs.map(function(u){return{txid:u.txid,vout:u.vout,amountSat:u.valueSat,address:a};}),
  outputs:outputs,feeSat:feeSat,
  nonce:Array.from(nb,function(b){return b.toString(16).padStart(2,"0");}).join(""),
  expiresAt:Date.now()+300000};}
var sendFee={id:"avg",customRate:null,tiers:null,mempool:null,tiersLive:false};
var sendDest={input:"",address:"",name:null,state:"empty",msg:"",warn:false};
var sendMaxMode=false,sendBusy=false,sendStage="edit",sendMeta=null,lastSendTx=null,scanStream=null,scanTimer=null,destSeq=0;
function truncA(a){return a&&a.length>18?a.slice(0,12)+"…"+a.slice(-6):(a||"UNKNOWN");}
function fmtKatInput(sat){return (sat/1e8).toFixed(8).replace(/0+$/,"").replace(/\\.$/,"");}
function bech32mOk(a){
 var cs="qpzry9x8gf2tvdw0s3jn54khce6mua7l";
 if(typeof a!=="string"||a.length!==64||a.slice(0,6)!=="tkat1p")return false;
 var vals=[];for(var i=5;i<a.length;i++){var v=cs.indexOf(a[i]);if(v<0)return false;vals.push(v);}
 if(vals[0]!==1)return false;
 var hrp="tkat",chk=1;
 function polymod(v){var gen=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3],b=chk>>25;
  chk=((chk&0x1ffffff)<<5)^v;for(var j=0;j<5;j++)if((b>>j)&1)chk^=gen[j];}
 for(var h=0;h<hrp.length;h++)polymod(hrp.charCodeAt(h)>>5);
 polymod(0);
 for(var h2=0;h2<hrp.length;h2++)polymod(hrp.charCodeAt(h2)&31);
 vals.forEach(polymod);
 if((chk>>>0)!==0x2bc830a3)return false;
 var data=vals.slice(1,-6),acc=0,bits=0,bytes=[];
 data.forEach(function(v){acc=(acc<<5)|v;bits+=5;
  while(bits>=8){bits-=8;bytes.push((acc>>bits)&255);}});
 return bytes.length===32;}
function destCheck(raw){
 if(netId==="btct")return btcDestCheck(raw);
 var input=String(raw||"").trim(),a=acct();
 if(!input)return{input:input,address:"",name:null,state:"empty",msg:"",warn:false};
 var low=input.toLowerCase();
 if(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?\\.kat$/.test(low)&&low.length>=7&&low.length<=36&&low.indexOf("--")<0)
  return{input:input,address:"",name:low,state:"domain",msg:"Resolving "+low+" via gateway…",warn:false};
 if(/\\.kat$/i.test(input))return{input:input,address:"",name:null,state:"invalid",msg:"Invalid .kat name — use 3–32 lowercase letters, numbers or single hyphens, like name.kat.",warn:false};
 var addr=input===input.toUpperCase()?low:input;
 if(addr.indexOf("kat1")===0)return{input:input,address:"",name:null,state:"invalid",msg:"Wrong network — kat1 is KAT mainnet (NO-GO, not live). Use a tkat1p testnet address or name.kat.",warn:false};
 if(addr.indexOf("bc1")===0||addr.indexOf("tb1")===0)return{input:input,address:"",name:null,state:"invalid",msg:"Wrong network — that is a Bitcoin address. Use a tkat1p KAT testnet address or name.kat.",warn:false};
 if(addr.indexOf("tkat1q")===0)return{input:input,address:"",name:null,state:"invalid",msg:"Native SegWit tkat1q is not supported in this browser wallet yet — use Taproot tkat1p or name.kat. Nothing sent.",warn:false};
 if(addr.indexOf("tkat1p")!==0)return{input:input,address:"",name:null,state:"invalid",msg:"Invalid recipient — enter a checksum-valid tkat1p testnet address or name.kat.",warn:false};
 if(!bech32mOk(addr))return{input:input,address:"",name:null,state:"invalid",msg:"Invalid tkat1p address — length or bech32m checksum failed. Check every character; nothing sent.",warn:false};
 if(a&&addr===a)return{input:input,address:addr,name:null,state:"valid",msg:"⚠ Self-send — this is your own Account 1 address. You will pay the network fee to move KAT to yourself.",warn:true};
 return{input:input,address:addr,name:null,state:"valid",msg:"✓ Valid KAT Testnet Taproot address "+truncA(addr)+".",warn:false};}
async function resolveDest(force){
 var el=$("kw-send-dest");if(!el)return sendDest;
 var raw=el.value.trim();
 if(!force&&sendDest.input===raw&&(sendDest.state==="valid"||sendDest.state==="resolving"))return sendDest;
 var chk=destCheck(raw),seq=++destSeq;
 if(chk.state!=="domain"){sendDest=chk;updateSendUi();return sendDest;}
 sendDest={input:raw,address:"",name:chk.name,state:"resolving",msg:chk.msg,warn:false};updateSendUi();
 try{
  var res=await getJson(gw()+"/domain/"+encodeURIComponent(chk.name));
  if(seq!==destSeq)return sendDest;
  var d=res.data&&(res.data.domain&&typeof res.data.domain==="object"?res.data.domain:res.data);
  var target=d&&((d.records&&d.records.kat)||d.owner);
  if(res.status===200&&d&&(d.owner||d.inscriptionId)&&target){
   var tc=destCheck(target);
   if(tc.state!=="valid")sendDest={input:raw,address:"",name:chk.name,state:"invalid",msg:chk.name+" resolves to an invalid/non-testnet record ("+truncA(String(target))+") — send blocked, nothing signed.",warn:false};
   else sendDest={input:raw,address:target,name:chk.name,state:"valid",warn:tc.warn,
    msg:(tc.warn?"⚠ Self-send — ":"✓ ")+chk.name+" → "+truncA(target)+" · KAT Testnet"+(d.records&&d.records.kat?" · records.kat":" · domain owner")+(tc.warn?". This is your own address; you will pay the fee.":". Verify in Review before signing.")};
  }else if(res.status===404||(res.data&&(res.data.available===true||res.data.claimable===true||res.data.status==="available")))
   sendDest={input:raw,address:"",name:chk.name,state:"invalid",msg:chk.name+" is not claimed / not indexed — no recipient to send to. Claim it in Domains first; nothing sent.",warn:false};
  else sendDest={input:raw,address:"",name:chk.name,state:"invalid",msg:"UNKNOWN — gateway could not resolve "+chk.name+" (HTTP "+res.status+"). Send blocked until it resolves; nothing signed.",warn:false};
 }catch(e){if(seq===destSeq)sendDest={input:raw,address:"",name:chk.name,state:"invalid",msg:"UNKNOWN — gateway unreachable resolving "+chk.name+". Send blocked; nothing signed.",warn:false};}
 updateSendUi();return sendDest;}
function feeBaseRate(){
 var t=sendFee.tiers||{};
 if(sendFee.id==="custom")return sendFee.customRate||2;
 if(sendFee.id==="slow")return t.economy||1;
 if(sendFee.id==="fast")return t.fast||5;
 return t.normal||2;}
function feeUnit(net){return (net||netId)==="btct"?"sat":"Katoshi";} /* display unit: 1 KAT = 100,000,000 Katoshi; BTC keeps sat. */
function feeEta(id){if(netId==="btct")return id==="slow"?"~3 blocks · ~30 min est.":id==="fast"?"~1 block · ~10 min est.":id==="custom"?"ETA depends on rate":"~2 blocks · ~20 min est.";return id==="slow"?"~3 blocks · ~7.5 min est.":id==="fast"?"~1 block · ~2.5 min est.":id==="custom"?"ETA depends on rate":"~2 blocks · ~5 min est.";}
function effectiveRate(){
 var base=feeBaseRate();
 if(sendFee.mempool){var c=katCongestionRate(sendFee.mempool,base);
  return{rate:c.rate,base:base,raised:c.raised,note:c.reason};}
 return{rate:base,base:base,raised:false,note:""};}
function eligibleUtxos(){
 return arr(pf&&pf.utxos).filter(function(u){return u&&!katUtxoProtected(u)&&katUtxoDepth(u)+1<=20;})
  .sort(function(x,y){return katUtxoDepth(x)-katUtxoDepth(y)||y.valueSat-x.valueSat;});}
function feeForTx(n,withChange,rate){return Math.ceil((10.5+57.5*n+43*(withChange?2:1))*rate-1e-9);}
function previewSelect(amountSat,rate){
 if(!pf||!arr(pf.utxos).length)return null;
 return katSelectCoins(pf.utxos,{targetSat:amountSat,
  feeSatFor:function(n,withChange){return feeForTx(n,withChange,rate);}});}
function computeMax(rate){
 var pool=eligibleUtxos();if(!pool.length)return null;
 var sum=0,best=null;
 for(var i=0;i<pool.length;i++){sum+=pool[i].valueSat;
  var fee=feeForTx(i+1,false,rate),amt=sum-fee;
  if(amt>=330&&(!best||amt>best.amountSat))best={amountSat:amt,feeSat:fee,inputs:i+1,totalSat:sum,rate:rate};}
 return best;}
function amountCheck(){
 var el=$("kw-send-amount"),raw=el?String(el.value||"").trim():"";
 if(!raw)return{state:"empty",sat:null,msg:""};
 if(!/^\\d+(\\.\\d+)?$/.test(raw))return{state:"invalid",sat:null,msg:"Amount must be a plain number in KAT, like 1.5 — no commas, signs or exponent."};
 var frac=(raw.split(".")[1]||"");
 if(frac.length>8)return{state:"invalid",sat:null,msg:"Too many decimals — KAT has 8 decimal places (1 Katoshi = 0.00000001 KAT)."};
 var sat=parseAmount(raw);
 if(sat===null||sat<=0)return{state:"invalid",sat:null,msg:"Amount must be greater than 0 KAT."};
 if(sat<330)return{state:"invalid",sat:sat,msg:"Below dust minimum — send at least 0.00000330 KAT (330 Katoshi)."};
 return{state:"valid",sat:sat,msg:""};}
function renderFeeTiles(previewFee){
 document.querySelectorAll("[data-kw-fee]").forEach(function(b){
  var id=b.getAttribute("data-kw-fee"),sel=sendFee.id===id;
  b.classList.toggle("sel",sel);b.setAttribute("aria-pressed",sel?"true":"false");
  var title=b.querySelector("b");
  if(title)title.textContent=(sel?"✓ ":"")+(id==="avg"?"Avg":id.charAt(0).toUpperCase()+id.slice(1));
  var det=b.querySelector("[data-fee-detail]");if(!det)return;
  var rate=id==="custom"?(sendFee.customRate||null)
   :id==="slow"?((sendFee.tiers&&sendFee.tiers.economy)||1)
   :id==="fast"?((sendFee.tiers&&sendFee.tiers.fast)||5)
   :((sendFee.tiers&&sendFee.tiers.normal)||2);
  if(id==="custom"&&!rate){det.textContent="Set rate\\n"+feeEta(id);return;}
  var eff=sel?effectiveRate().rate:rate;
  var total=sel&&previewFee!==null&&previewFee!==undefined?previewFee:Math.ceil(141*eff);
  det.textContent=eff+" "+feeUnit()+"/vB · fee ~"+total+" "+feeUnit()+"\\n"+feeEta(id);});
 var rateEl=$("kw-send-rate");if(rateEl)rateEl.value=String(effectiveRate().rate);
 var note=$("kw-send-fee-note");if(!note)return;
 var eff=effectiveRate();
 note.textContent=(sendFee.tiersLive?"Live mempool tiers (gateway estimate, not a guarantee). ":"Live tiers UNKNOWN — defaults Slow 1 / Avg 2 / Fast 5 Katoshi/vB shown as estimates. ")
  +"Selected "+eff.base+" Katoshi/vB"+(eff.raised?" → congestion floor raises actual to "+eff.rate+" Katoshi/vB before Review. "+eff.note:"")
  +" · "+feeEta(sendFee.id)+". Block target ~150s; confirmation time is never guaranteed.";
 if(netId==="btct")note.textContent=(sendFee.tiersLive?"Live fee estimates from mempool.space testnet4 Esplora (not a guarantee). ":"Live tiers UNKNOWN — defaults Slow 1 / Avg 2 / Fast 5 sat/vB shown as estimates. ")+"Selected "+eff.base+" sat/vB · "+feeEta(sendFee.id)+". Block target ~10 min; confirmation time is never guaranteed.";}
function updateSendUi(){
 if(netId==="btct")return btcUpdateSendUi();
 var destEl=$("kw-send-dest");if(!destEl)return null;
 var raw=destEl.value.trim();
 if(sendDest.input!==raw&&sendDest.state!=="resolving")sendDest=destCheck(raw);
 var dmsg=$("kw-send-dest-msg"),resBox=$("kw-send-resolved");
 destEl.classList.toggle("kwd-invalid",sendDest.state==="invalid");
 destEl.classList.toggle("kwd-valid",sendDest.state==="valid");
 if(sendDest.state==="invalid")destEl.setAttribute("aria-invalid","true");
 else destEl.removeAttribute("aria-invalid");
 if(dmsg){dmsg.textContent=sendDest.msg||"";
  dmsg.className="kwd-msg"+(sendDest.state==="invalid"?" err":sendDest.warn?" warn":sendDest.state==="valid"?" ok":"");}
 if(resBox){var show=!!(sendDest.name&&sendDest.address);
  resBox.hidden=!show;
  if(show)resBox.textContent="✓ "+sendDest.name+" resolves to "+sendDest.address+" · KAT Testnet";}
 var avail=$("kw-send-available"),spendable=pf&&pf.address===acct()?(pf.spendableSat||0):null;
 var pool=eligibleUtxos(),poolSat=pool.reduce(function(s,u){return s+u.valueSat;},0);
 if(avail)avail.textContent=spendable===null
  ?"Available UNKNOWN — connect wallet / refresh portfolio. Protected balance is not available."
  :"Available "+kat(spendable)+" (spendable only; protected inscription/KatRune/domain UTXOs excluded)"
   +(pf&&pf.utxosTruncated?" · UTXO list truncated — MAX uses listed UTXOs only ("+kat(poolSat)+")":"")
   +" · Total balance "+kat(pf.balanceSat||0)+" is NOT all spendable.";
 var un2=$("kw-send-unavail");if(un2)un2.textContent="Unavailable "+(pf&&pf.address===acct()?kat(Math.max(0,(pf.balanceSat||0)-(pf.spendableSat||0))):"UNKNOWN")+" — protected inscription/KatRune/domain UTXOs are never spent as plain KAT. Tap Unlock on the balance card to explain / manage them.";
 var amt=amountCheck(),amsg=$("kw-send-amount-msg"),amtEl=$("kw-send-amount");
 var eff=effectiveRate(),preview=null,previewFee=null,amtErr=amt.state==="invalid"?amt.msg:"";
 if(amt.state==="valid"){
  preview=previewSelect(amt.sat,eff.rate);
  if(preview&&preview.ok)previewFee=preview.feeSat;
  else if(pf&&arr(pf.utxos).length){
   var estFee=feeForTx(Math.max(1,pool.length),false,eff.rate);
   if(preview&&preview.code==="DESCENDANT_LIMIT")amtErr=preview.detail;
   else amtErr="Insufficient available — amount "+kat(amt.sat)+" + network fee (about "+estFee+" Katoshi at "+eff.rate+" Katoshi/vB) exceeds available "+kat(poolSat)+" from listed spendable UTXOs. Protected balance cannot pay. Lower amount or use MAX.";
  }else if(spendable!==null&&amt.sat>spendable)
   amtErr="Insufficient available — amount "+kat(amt.sat)+" exceeds available "+kat(spendable)+" before network fee. Protected balance cannot pay.";
 }
 if(amtEl){amtEl.classList.toggle("kwd-invalid",!!amtErr);
  amtEl.classList.toggle("kwd-valid",amt.state==="valid"&&!amtErr);
  if(amtErr)amtEl.setAttribute("aria-invalid","true");else amtEl.removeAttribute("aria-invalid");}
 if(amsg){amsg.textContent=amtErr||(amt.state==="valid"&&previewFee!==null
   ?"✓ Amount + network fee "+previewFee+" Katoshi = total debit "+kat(amt.sat+previewFee)+(sendMaxMode?" · MAX recalculates if fee changes":""):"");
  amsg.className="kwd-msg"+(amtErr?" err":amt.state==="valid"?" ok":"");}
 renderFeeTiles(previewFee);
 var reason="";
 if(!acct())reason="Connect a wallet first.";
 else if(wmode()==="desktop")reason="Desktop-connected here is portfolio/receive only — Send in the desktop wallet app.";
 else if(sendDest.state==="empty")reason="Enter a valid recipient (tkat1p… or name.kat).";
 else if(sendDest.state==="resolving")reason="Resolving "+sendDest.name+"…";
 else if(sendDest.state==="domain")reason="Resolving "+sendDest.name+"…";
 else if(sendDest.state==="invalid")reason=sendDest.msg;
 else if(amt.state==="empty")reason="Enter an amount, or press MAX.";
 else if(amtErr)reason=amtErr;
 else if(spendable===null)reason="Portfolio UNKNOWN — refresh before sending.";
 var next=$("kw-send-prepare");
 if(next&&sendStage==="edit"){next.disabled=!!reason||sendBusy;
  next.classList.toggle("ready",!reason&&!sendBusy);
  next.textContent=sendBusy?"Working…":"Next";}
 var nr=$("kw-send-next-reason");
 if(nr)nr.textContent=reason||"Ready — Next opens Review. Nothing is signed yet.";
 return{dest:sendDest,amount:amt,amountErr:amtErr,preview:preview,previewFee:previewFee,eff:eff,reason:reason,spendable:spendable,poolSat:poolSat};}
async function fetchFeeTiers(){
 if(netId==="btct"){await fetchBtcFees();return;}
 try{var r=await getJson(gw()+"/api/mempool");
  if(r.status===200&&r.data&&r.data.ok!==false){
   sendFee.mempool=r.data;
   var tiers={},arrT=r.data.feeEstimate&&Array.isArray(r.data.feeEstimate.tiers)?r.data.feeEstimate.tiers:[];
   arrT.forEach(function(t){if(t&&t.id&&isFinite(Number(t.satPerVb))&&Number(t.satPerVb)>0)tiers[t.id]=Number(t.satPerVb);});
   if(tiers.economy||tiers.normal||tiers.fast){sendFee.tiers=tiers;sendFee.tiersLive=true;}
  }}catch(e){}
 updateSendUi();}
function applyMax(announce){
 if(netId==="btct"){btcApplyMax();return;}
 var eff=effectiveRate(),mx=computeMax(eff.rate),amsg=$("kw-send-amount-msg");
 if(!mx){sendMaxMode=false;
  if(amsg){amsg.textContent="MAX unavailable — no listed spendable UTXO can cover amount + fee at "+eff.rate+" Katoshi/vB after excluding protected/too-deep UTXOs. Refresh portfolio or lower the fee.";
   amsg.className="kwd-msg err";}
  updateSendUi();return null;}
 sendMaxMode=true;
 var el=$("kw-send-amount");if(el)el.value=fmtKatInput(mx.amountSat);
 updateSendUi();
 if(amsg){amsg.textContent="MAX "+kat(mx.amountSat)+" = listed spendable "+kat(mx.totalSat)+" − network fee "+mx.feeSat+" Katoshi at "+eff.rate+" Katoshi/vB ("+mx.inputs+" input(s), no change output, dust avoided). Protected UTXOs excluded. Changing fee recalculates MAX.";
  amsg.className="kwd-msg ok";}
 if(announce)kwdToast("MAX amount set after fee");
 return mx;}
function selectFee(id){
 if(id==="custom"){openSheet("fee-custom");return;}
 sendFee.id=id;
 if(sendMaxMode)applyMax(false);else updateSendUi();}
function openCustomFee(box){
 var eff=effectiveRate(),cur=sendFee.customRate||eff.base||2;
 var wrap=document.createElement("div");
 var lab=document.createElement("label");lab.className="kwd-field";lab.textContent="Custom fee rate ("+feeUnit()+"/vB)";
 var row=document.createElement("div");row.className="kwd-fieldrow";
 var inp=document.createElement("input");inp.id="kw-fee-custom-rate";inp.inputMode="decimal";
 inp.value=String(cur);inp.setAttribute("aria-label","Custom fee rate "+(netId==="btct"?"satoshis":"Katoshi")+" per virtual byte");
 row.appendChild(inp);wrap.appendChild(lab);wrap.appendChild(row);
 var info=document.createElement("p");info.className="kwd-msg";info.setAttribute("aria-live","polite");wrap.appendChild(info);
 var btns=document.createElement("div");btns.className="kwd-rowbtns";
 var cancel=document.createElement("button");cancel.type="button";cancel.className="btn";cancel.textContent="Cancel";
 var apply=document.createElement("button");apply.type="button";apply.className="btn hot";apply.textContent="Apply custom fee";
 btns.appendChild(cancel);btns.appendChild(apply);wrap.appendChild(btns);box.appendChild(wrap);
 function sync(){
  var rate=Number(inp.value),valid=isFinite(rate)&&rate>=1&&rate<=1000;
  var amt=amountCheck(),preview=valid&&amt.state==="valid"?previewSelect(amt.sat,rate):null;
  var total=preview&&preview.ok?preview.feeSat:Math.ceil(141*rate);
  var fast=(sendFee.tiers&&sendFee.tiers.fast)||5;
  info.textContent=!valid?"Enter a rate from 1 to 1000 "+feeUnit()+"/vB."
   :"Estimated network fee ~"+total+" "+feeUnit()+" at "+rate+" "+feeUnit()+"/vB · "+feeEta("custom")
    +(rate>100||rate>fast*10?" · ⚠ EXTREME fee — far above Fast ("+fast+" "+feeUnit()+"/vB). This burns testnet "+(netId==="btct"?"tBTC":"KAT")+" for little/no speed gain.":"")
    +(rate<((sendFee.tiers&&sendFee.tiers.economy)||1)?" · Below live Slow tier — may wait many blocks.":"");
  info.className="kwd-msg"+(valid&&(rate>100||rate>fast*10)?" warn":valid?"":" err");
  apply.disabled=!valid;
  apply.textContent=valid&&(rate>100||rate>fast*10)?"Apply extreme fee anyway":"Apply custom fee";
  return valid?rate:null;}
 inp.addEventListener("input",sync);sync();
 cancel.addEventListener("click",closeSheet);
 apply.addEventListener("click",function(){var rate=sync();if(rate===null)return;
  sendFee.id="custom";sendFee.customRate=rate;closeSheet();
  if(sendMaxMode)applyMax(false);else updateSendUi();
  kwdToast("Custom fee "+rate+" "+feeUnit()+"/vB");});
 setTimeout(function(){if(inp.focus)inp.focus();},30);}
function pendingSends(){
 try{var x=JSON.parse(localStorage.getItem("kat_pending_sends")||"[]");
  return Array.isArray(x)?x:[];}catch(e){return[];}}
function savePendingSend(x){
 try{var list=pendingSends().filter(function(y){return y.txid!==x.txid;});
  list.unshift(x);localStorage.setItem("kat_pending_sends",JSON.stringify(list.slice(0,20)));}catch(e){}}
function prunePendingSends(act){
 try{var ids={};arr(act).forEach(function(x){if(x&&x.txid)ids[x.txid]=1;});
  var list=pendingSends().filter(function(y){return !ids[y.txid];});
  localStorage.setItem("kat_pending_sends",JSON.stringify(list));}catch(e){}}
function renderReceive(a){
 var box=$("kw-receive-qr");if(!box)return;
 if(renderReceive._a===a&&box.children&&box.children.length)return;renderReceive._a=a;
 box.textContent="";
 if(!a){box.textContent="Connect a wallet to show your receive QR.";return;}
 if(window.__katQr){try{var qr=window.__katQr(0,"M");qr.addData(a);qr.make();
  var n=qr.getModuleCount(),cv=document.createElement("canvas");
  cv.width=cv.height=(n+8)*6;cv.setAttribute("role","img");
  cv.setAttribute("aria-label","QR code for KAT testnet address "+a);
  var ctx=cv.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,cv.width,cv.height);
  ctx.fillStyle="#000";
  for(var r=0;r<n;r++)for(var c=0;c<n;c++)if(qr.isDark(r,c))ctx.fillRect((c+4)*6,(r+4)*6,6,6);
  box.appendChild(cv);return;}catch(e){}}
 box.textContent="QR unavailable in this browser — copy the address below. "+a;}
async function copyAddrText(){
 var a=netAcct();if(!a){kwdToast("Connect a wallet first");return false;}
 try{await navigator.clipboard.writeText(a);kwdToast("Address copied");return true;}
 catch(e){kwdToast("Copy failed — select the address");return false;}}
function stopScan(){
 if(scanTimer){clearTimeout(scanTimer);scanTimer=null;}
 if(scanStream){try{scanStream.getTracks().forEach(function(t){t.stop();});}catch(e){}scanStream=null;}
 var v=$("kw-send-scan-video");if(v){v.hidden=true;try{v.srcObject=null;}catch(e){}}
 var stop=$("kw-send-scan-stop");if(stop)stop.hidden=true;}
async function startScan(){
 var status=$("kw-send-status");
 if(!window.BarcodeDetector||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){
  if(status){status.textContent="Scan QR unavailable — this browser has no BarcodeDetector/camera API here. Paste the tkat1p address or name.kat instead.";
   status.className="kwd-msg warn";}
  return;}
 try{
  scanStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});
  var v=$("kw-send-scan-video"),stop=$("kw-send-scan-stop");
  v.srcObject=scanStream;v.hidden=false;if(stop)stop.hidden=false;
  if(v.play)await v.play();
  var detector=new window.BarcodeDetector({formats:["qr_code"]});
  var tick=async function(){
   if(!scanStream)return;
   try{var codes=await detector.detect(v);
    if(codes&&codes.length){
     var raw=String(codes[0].rawValue||"");
     var m=raw.match(/tkat1p[ac-hj-np-z02-9]{58}/i)||raw.match(/tb1p[ac-hj-np-z02-9]{58}/i)||raw.match(/[a-z0-9][a-z0-9-]*\\.kat/i);
     stopScan();
     if(m){$("kw-send-dest").value=m[0].toLowerCase();sendDest=destCheck(m[0]);
      await resolveDest(true);kwdToast("Recipient scanned");}
     else if(status){status.textContent="QR scanned but no tkat1p address or name.kat found in it — nothing filled.";
      status.className="kwd-msg err";}
     return;}}catch(e){}
   scanTimer=setTimeout(tick,350);};
  tick();
 }catch(e){stopScan();
  if(status){status.textContent="Camera unavailable or permission denied — Scan QR cannot start. Paste the recipient instead; nothing sent.";
   status.className="kwd-msg warn";}}}
function bindSendMechanics(){
 var dest=$("kw-send-dest"),amt=$("kw-send-amount");
 if(dest&&!dest.__kwBound){dest.__kwBound=1;
  dest.addEventListener("input",function(){
   pendingPacket=null;sendStage="edit";
   var box=$("kw-send-review-box");if(box)box.hidden=true;
   var chk=destCheck(dest.value);
   if(chk.state==="domain"){sendDest=chk;updateSendUi();
    clearTimeout(dest.__kwT);dest.__kwT=setTimeout(function(){resolveDest(true);},450);}
   else{destSeq++;sendDest=chk;updateSendUi();}});
  dest.addEventListener("blur",function(){dest.value=dest.value.trim();resolveDest(false);});}
 if(amt&&!amt.__kwBound){amt.__kwBound=1;
  amt.addEventListener("input",function(){sendMaxMode=false;pendingPacket=null;sendStage="edit";
   var box=$("kw-send-review-box");if(box)box.hidden=true;updateSendUi();});}
 document.querySelectorAll("[data-kw-fee]").forEach(function(b){
  if(b.__kwBound)return;b.__kwBound=1;
  b.addEventListener("click",function(){selectFee(b.getAttribute("data-kw-fee"));});});
 var maxB=$("kw-send-max");
 if(maxB&&!maxB.__kwBound){maxB.__kwBound=1;maxB.addEventListener("click",function(){applyMax(true);});}
 var paste=$("kw-send-paste");
 if(paste&&!paste.__kwBound){paste.__kwBound=1;paste.addEventListener("click",async function(){
  var status=$("kw-send-status");
  if(!navigator.clipboard||!navigator.clipboard.readText){
   if(status){status.textContent="Paste unavailable — clipboard read is blocked here. Long-press the Recipient field and paste manually.";
    status.className="kwd-msg warn";}return;}
  try{var t=await navigator.clipboard.readText();
   dest.value=String(t||"").trim();await resolveDest(true);kwdToast("Recipient pasted");}
  catch(e){if(status){status.textContent="Paste denied by the browser — long-press the Recipient field and paste manually.";
   status.className="kwd-msg warn";}}});}
 var scan=$("kw-send-scan");
 if(scan&&!scan.__kwBound){scan.__kwBound=1;scan.addEventListener("click",startScan);}
 var scanStop=$("kw-send-scan-stop");
 if(scanStop&&!scanStop.__kwBound){scanStop.__kwBound=1;scanStop.addEventListener("click",stopScan);}
 var katBtn=$("kw-send-asset-kat");
 if(katBtn&&!katBtn.__kwBound){katBtn.__kwBound=1;katBtn.addEventListener("click",function(){
  var x=$("kw-drawer-rune-send");if(x)x.hidden=true;
  katBtn.classList.add("sel");katBtn.setAttribute("aria-pressed","true");
  var rb2=$("kw-drawer-rune-send-btn");if(rb2){rb2.classList.remove("sel");rb2.setAttribute("aria-pressed","false");}
  updateSendUi();});}
 var edit=$("kw-send-edit");
 if(edit&&!edit.__kwBound){edit.__kwBound=1;edit.addEventListener("click",function(){
  if(sendBusy)return;pendingPacket=null;sendMeta=null;sendStage="edit";
  $("kw-send-review-box").hidden=true;
  var st=$("kw-send-status");if(st)st.textContent="Editing — packet discarded, nothing signed.";
  updateSendUi();if(dest&&dest.focus)dest.focus();});}
 var share=$("kw-receive-share");
 if(share&&!share.__kwBound){share.__kwBound=1;share.addEventListener("click",async function(){
  var a=netAcct();if(!a){kwdToast("Connect a wallet first");return;}
  var text="My "+curNet().name+" address (testnet, no value): "+a;
  if(navigator.share){try{await navigator.share({title:"Receive KAT Testnet",text:text});
   kwdToast("Receive address shared");return;}catch(e){if(e&&e.name==="AbortError")return;}}
  if(await copyAddrText())kwdToast("Share unavailable — address copied");});}
 var qrBox=$("kw-receive-qr"),addrEl=$("kw-drawer-addr");
 [qrBox,addrEl].forEach(function(el){if(el&&!el.__kwBound){el.__kwBound=1;
  el.addEventListener("click",copyAddrText);
  el.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();copyAddrText();}});}});
 var copyTx=$("kw-send-copy-txid");
 if(copyTx&&!copyTx.__kwBound){copyTx.__kwBound=1;copyTx.addEventListener("click",async function(){
  if(!lastSendTx)return;
  try{await navigator.clipboard.writeText(lastSendTx.txid);kwdToast("txid copied");}
  catch(e){kwdToast("Copy failed — select the txid");}});}
 var viewEx=$("kw-send-view-explorer");
 if(viewEx&&!viewEx.__kwBound){viewEx.__kwBound=1;viewEx.addEventListener("click",function(){
  if(!lastSendTx)return;
  if(lastSendTx.net==="btct"){window.open(NETS.btct.explorer+"/tx/"+lastSendTx.txid,"_blank");return;}
  close();location.hash="#explorer";
  setTimeout(function(){var f=document.querySelector('form[data-lookup="Explorer"]');
   if(f){var inp=f.querySelector("input");if(inp)inp.value=lastSendTx.txid;
    if(f.requestSubmit)f.requestSubmit();
    else f.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));}},60);});}
 var viewHist=$("kw-send-view-history");
 if(viewHist&&!viewHist.__kwBound){viewHist.__kwBound=1;
  viewHist.addEventListener("click",function(){setTab("activity");});}
 var done=$("kw-send-done");
 if(done&&!done.__kwBound){done.__kwBound=1;done.addEventListener("click",function(){
  $("kw-send-success").hidden=true;sendStage="edit";
  if(dest)dest.value="";if(amt)amt.value="";sendMaxMode=false;
  sendDest=destCheck("");updateSendUi();showView("main");});}
 updateSendUi();}
var prep=$("kw-send-prepare"),conf=$("kw-send-confirm");
bindSendMechanics();
if(prep)prep.addEventListener("click",async function(){
 if(sendBusy)return;
 if(netId==="btct"){await btcPrepare();return;}
 var rev=$("kw-send-review"),status=$("kw-send-status");
 sendBusy=true;updateSendUi();
 try{
  if(!acct())throw new Error("Connect a wallet first.");
  if(wmode()==="desktop")throw new Error("SEND_IN_DESKTOP_APP — desktop connection here is portfolio/receive only; send in the desktop app.");
  if(status){status.textContent="Refreshing portfolio + live fee tiers…";status.className="kwd-msg";}
  await refresh();await fetchFeeTiers();await resolveDest(true);
  if(sendMaxMode)applyMax(false);
  var v=updateSendUi();
  if(v.reason)throw new Error(v.reason);
  var dest=v.dest.address,amountSat=v.amount.sat,rate=v.eff.rate;
  pendingPacket=buildPacket(dest,amountSat,rate);
  var changeOut=pendingPacket.outputs.filter(function(o){return o.role==="change";})[0];
  var change=changeOut?changeOut.amountSat:0;
  var totalDebit=amountSat+pendingPacket.feeSat;
  var remaining=(v.spendable||0)-totalDebit;
  sendMeta={name:v.dest.name,from:acct(),to:dest,amountSat:amountSat,rate:rate,
   baseRate:v.eff.base,raised:v.eff.raised,eta:feeEta(sendFee.id),feeSat:pendingPacket.feeSat,
   serviceSat:0,totalDebit:totalDebit,remaining:remaining,change:change,
   protectedCount:lastSendProof.excludedProtected.count,protectedSat:lastSendProof.excludedProtected.sat,
   depth:lastSendProof.depth,selfSend:v.dest.warn};
  rev.textContent=
   "Asset: KAT · KAT Testnet (no value)\\n"+
   "Amount: "+kat(amountSat)+"\\n"+
   "From: "+sendMeta.from+" (Account 1)\\n"+
   "To: "+(sendMeta.name?sendMeta.name+" → ":"")+dest+"\\n"+
   "Network: KAT Testnet · Taproot tkat1p\\n"+
   "Network fee: "+pendingPacket.feeSat+" Katoshi at "+rate+" Katoshi/vB"+(v.eff.raised?" (raised from selected "+v.eff.base+" by live congestion floor)":"")+" · ETA "+sendMeta.eta+" (estimate)\\n"+
   "Service fee: 0 Katoshi (plain KAT send)\\n"+
   "Total debit: "+kat(totalDebit)+"\\n"+
   "Remaining available after send: "+kat(Math.max(0,remaining))+"\\n"+
   "Change back to you: "+kat(change)+"\\n"+
   "Inputs: "+pendingPacket.inputs.length+" spendable UTXO(s) · protected excluded "+sendMeta.protectedCount+" ("+sendMeta.protectedSat+" Katoshi, never spent) · depth "+sendMeta.depth+"/20"+
   (sendMeta.selfSend?"\\n⚠ SELF-SEND: recipient is your own address; network fee still applies.":"")+
   "\\n"+(wmode()==="web"?"Confirm signs in this page with your unlocked web wallet.":"Confirm asks the extension to approve/sign.");
  fillReview(sendMeta,pendingPacket);
  sendStage="review";
  $("kw-send-review-box").hidden=false;
  $("kw-send-success").hidden=true;
  if(status){status.textContent="Review carefully — nothing signed or broadcast yet.";status.className="kwd-msg warn";}
  if(conf){conf.disabled=false;if(conf.focus)conf.focus();}
 }catch(e){
  pendingPacket=null;sendMeta=null;sendStage="edit";
  if(status){status.textContent=String(e&&e.message||e);status.className="kwd-msg err";}
 }
 sendBusy=false;updateSendUi();
 var nx=$("kw-send-prepare");if(nx&&sendStage==="review"){nx.disabled=true;nx.classList.remove("ready");nx.textContent="Next";}
});
if(conf)conf.addEventListener("click",async function(){
 if(sendBusy)return;
 if(sendMeta&&sendMeta.net==="btct"){await btcConfirm();return;}
 var rev=$("kw-send-review"),status=$("kw-send-status");
 if(!pendingPacket||!sendMeta){if(status)status.textContent="Review the send first — no packet to sign.";return;}
 if(Date.now()>pendingPacket.expiresAt){
  pendingPacket=null;sendMeta=null;sendStage="edit";$("kw-send-review-box").hidden=true;
  if(status){status.textContent="Review expired — press Next to rebuild the packet at current fees/UTXOs. Nothing signed.";
   status.className="kwd-msg warn";}
  updateSendUi();return;}
 sendBusy=true;conf.disabled=true;
 var editB=$("kw-send-edit");if(editB)editB.disabled=true;
 var packet=pendingPacket,meta=sendMeta,signed=null,stage="sign";
 if(status){status.textContent="Signing… "+(wmode()==="extension"?"approve in the extension popup.":"unlock/approve in this page.");
  status.className="kwd-msg";}
 try{
  signed=await window.__katWallet.requestSign(packet);
  if(!signed||typeof signed.txHex!=="string"||!/^[0-9a-f]{64}$/.test(signed.txid||""))
   throw new Error("WALLET_NO_SIGNED_TX — nothing broadcast.");
  if(signed.phase!=="transfer"||signed.destination!==packet.transfer.destination||signed.amountSat!==packet.transfer.amountSat)
   throw new Error("WALLET_BAD_SIGNED_TX — destination/amount mismatch, nothing broadcast.");
  stage="broadcast";
  if(status)status.textContent="Signed — broadcasting via gateway… do not tap again.";
  var g=gw();if(!g)throw new Error("GATEWAY_UNREACHABLE — signed tx "+signed.txid+" not relayed.");
  var r,j=null;
  try{
   r=await fetch(g+"/api/tx/broadcast",{method:"POST",headers:{"Content-Type":"application/json"},
    credentials:"omit",referrerPolicy:"no-referrer",body:JSON.stringify({txHex:signed.txHex})});
   j=await r.json().catch(function(){return null;});
  }catch(netErr){
   lastSendTx={txid:signed.txid,amountSat:meta.amountSat,to:meta.to,name:meta.name,
    feeSat:meta.feeSat,time:Date.now(),status:"uncertain"};
   savePendingSend(lastSendTx);
   pendingPacket=null;sendMeta=null;sendStage="uncertain";
   $("kw-send-review-box").hidden=true;
   var sucU=$("kw-send-success");sucU.hidden=false;
   var uTt=$("kw-send-success-title");if(uTt)uTt.textContent="Broadcast UNCERTAIN";var uHh=$("kw-send-halo");if(uHh)uHh.textContent="⚠";
   $("kw-send-success-text").textContent="⚠ Broadcast UNCERTAIN — the gateway connection failed after signing, so this tx may or may not be in the mempool. Do NOT send again. Check History/explorer for txid "+signed.txid+" first. Amount "+kat(meta.amountSat)+" to "+(meta.name?meta.name+" → ":"")+meta.to+".";
   if(status){status.textContent="Uncertain broadcast — duplicate-send guard locked this packet. Verify txid before any retry.";
    status.className="kwd-msg warn";}
   sendBusy=false;conf.disabled=false;if(editB)editB.disabled=false;refresh();pollRefresh();return;
  }
  if(!r.ok||!j||j.ok!==true){
   if(r.status===429||r.status>=500){
    lastSendTx={txid:signed.txid,amountSat:meta.amountSat,to:meta.to,name:meta.name,
     feeSat:meta.feeSat,time:Date.now(),status:"uncertain"};
    savePendingSend(lastSendTx);
    pendingPacket=null;sendMeta=null;sendStage="uncertain";
    $("kw-send-review-box").hidden=true;
    var sucU2=$("kw-send-success");sucU2.hidden=false;
    var u2Tt=$("kw-send-success-title");if(u2Tt)u2Tt.textContent="Broadcast UNCERTAIN";var u2Hh=$("kw-send-halo");if(u2Hh)u2Hh.textContent="⚠";
    $("kw-send-success-text").textContent="⚠ Broadcast UNCERTAIN — gateway answered HTTP "+r.status+" after signing; the tx may already be relayed. Do NOT send again. Check History/explorer for txid "+signed.txid+" first.";
    if(status){status.textContent="Uncertain broadcast — verify txid before any retry.";status.className="kwd-msg warn";}
    sendBusy=false;conf.disabled=false;if(editB)editB.disabled=false;refresh();pollRefresh();return;
   }
   throw new Error("BROADCAST_FAILED "+((j&&j.error)||r.status)+" — signed tx "+signed.txid+" was rejected and is not in the mempool. Review again before retrying.");
  }
  lastSendTx={txid:j.txid||signed.txid,amountSat:meta.amountSat,to:meta.to,name:meta.name,
   feeSat:meta.feeSat,time:Date.now(),status:"pending"};
  savePendingSend(lastSendTx);
  pendingPacket=null;sendMeta=null;sendStage="pending";
  $("kw-send-review-box").hidden=true;
  var suc=$("kw-send-success");suc.hidden=false;
  var sTt=$("kw-send-success-title");if(sTt)sTt.textContent="Transaction Sent";var sHh=$("kw-send-halo");if(sHh)sHh.textContent="✓";
  $("kw-send-success-text").textContent="◷ Pending — broadcast to mempool, NOT confirmed yet. Amount "+kat(meta.amountSat)+" to "+(meta.name?meta.name+" → ":"")+meta.to+" · network fee "+meta.feeSat+" Katoshi · txid "+lastSendTx.txid+". It confirms when mined; History shows Pending until the indexer reads it back.";
  if(status){status.textContent="Pending confirmation — do not resend.";status.className="kwd-msg ok";}
  kwdToast("Send pending — mempool");
  refresh();pollRefresh();
 }catch(e){
  var msg=String(e&&e.message||e);
  var cancelled=stage==="sign"&&/cancel|reject|denied|user.*(abort|declin)/i.test(msg);
  if(status){
   status.textContent=cancelled
    ?"Cancelled — signing was rejected/cancelled. Nothing was broadcast; your review packet is still here if you want to retry before it expires."
    :(stage==="sign"?"Signing failed — nothing was broadcast. ":"Broadcast failed — ")+msg;
   status.className="kwd-msg "+(cancelled?"warn":"err");}
  if(!cancelled&&stage==="broadcast"){pendingPacket=null;sendMeta=null;sendStage="edit";
   $("kw-send-review-box").hidden=true;}
 }
 sendBusy=false;conf.disabled=false;if(editB)editB.disabled=false;
 updateSendUi();
 var nx2=$("kw-send-prepare");
 if(nx2&&sendStage==="review"){nx2.disabled=true;nx2.classList.remove("ready");}
});
/* ---- Send KATRUNES (built-in web wallet approve->sign) ---- */
function fillRuneSelect(){var sel=$("kw-rune-send-rune");if(!sel)return;
 var cur=sel.value;sel.textContent="";
 arr(pf&&pf.runeBalances).forEach(function(r){
  var o=document.createElement("option");o.value=r.id;
  o.textContent=rname(r)+" · "+(r.displayAmount!==undefined?r.displayAmount:r.amount)+(r.symbol?" "+r.symbol:"")+" · id "+r.id;
  sel.appendChild(o);});
 if(cur)sel.value=cur;
 if(!sel.options.length){var o2=document.createElement("option");
  o2.value="";o2.textContent="No KatKatRune balances — UNKNOWN until portfolio loads";
  sel.appendChild(o2);}}
function runeLeb(n){var o=[];n=BigInt(n);do{var b=Number(n&127n);n>>=7n;
 if(n>0n)b|=128;o.push(b);}while(n>0n);return o;}
function runeSendHex(runeId,amount){var m=/^(\d+):(\d+)$/.exec(runeId);
 var payload=[22n,2n,0n,BigInt(m[1]),BigInt(m[2]),BigInt(amount),1n]
  .flatMap(runeLeb);
 var push=payload.length<76?[payload.length]
  :payload.length<=255?[0x4c,payload.length]
  :[0x4d,payload.length&255,payload.length>>8];
 return [0x6a,0x5d].concat(push,payload)
  .map(function(b){return b.toString(16).padStart(2,"0");}).join("");}
function parseRuneAmount(text,div){var m=/^(\d+)(?:\.(\d+))?$/.exec(String(text||"").trim());
 if(!m)return null;var frac=m[2]||"";
 if(frac.length>div)return null;
 var raw=BigInt(m[1])*(10n**BigInt(div))+BigInt(frac.padEnd(div,"0")||"0");
 return raw>0n?raw:null;}
function fmtRune(raw,div){raw=BigInt(raw);if(!div)return raw.toString();
 var s=raw.toString().padStart(div+1,"0");
 return s.slice(0,-div)+"."+s.slice(-div).replace(/0+$/,"").replace(/\.$/,"");}
var rsb=$("kw-drawer-rune-send-btn");
if(rsb)rsb.addEventListener("click",function(){var x=$("kw-drawer-rune-send");
 x.hidden=!x.hidden;fillRuneSelect();
 rsb.classList.toggle("sel",!x.hidden);rsb.setAttribute("aria-pressed",!x.hidden?"true":"false");
 var kb=$("kw-send-asset-kat");if(kb){kb.classList.toggle("sel",x.hidden);kb.setAttribute("aria-pressed",x.hidden?"true":"false");}
 if(wmode()!=="web")$("kw-rune-send-review").textContent=
  "KatRune send signing is built-in web wallet only for now — connect/create the web wallet here, or send KatRunes in the extension/desktop app. Nothing signed.";});
var rsp=$("kw-rune-send-prepare"),rsc=$("kw-rune-send-confirm");
if(rsp)rsp.addEventListener("click",async function(){
 var rev=$("kw-rune-send-review");pendingRunePacket=null;if(rsc)rsc.hidden=true;var rsuc0=$("kw-rune-send-success");if(rsuc0)rsuc0.hidden=true;
 try{
  var a=acct();if(!a)throw new Error("Connect a wallet first.");
  if(wmode()!=="web")throw new Error("RUNE_SEND_WEB_WALLET_ONLY — extension/desktop rune-send signing is not wired in the portal yet; use the built-in web wallet. Nothing signed.");
  await refresh();fillRuneSelect();
  var runeId=$("kw-rune-send-rune").value;
  var bal=arr(pf&&pf.runeBalances).filter(function(r){return r.id===runeId;})[0];
  if(!bal)throw new Error("Pick a rune with a balance (portfolio UNKNOWN or empty).");
  var div=Number.isInteger(bal.divisibility)?bal.divisibility:0;
  var dest=$("kw-rune-send-dest").value.trim();
  if(dest.indexOf("kat1")===0)throw new Error("MAINNET_REJECTED — kat1 mainnet address, KAT testnet tkat1p only.");
  if(!isTkatP(dest))throw new Error("Destination must be a tkat1p testnet address (wallet re-checks checksum).");
  if(dest===a)throw new Error("Destination is your own address — nothing to send.");
  var raw=parseRuneAmount($("kw-rune-send-amount").value,div);
  if(raw===null)throw new Error("Amount must be over 0 with at most "+div+" decimal(s) for this rune.");
  var live=await liveRate(Number($("kw-rune-send-rate").value)),rate=live.rate;
  var rr=await getJson(gw()+"/address/"+encodeURIComponent(a)+"/runes");
  var outs=rr.data&&Array.isArray(rr.data.runeOutpoints)?rr.data.runeOutpoints:null;
  if(!outs)throw new Error("RUNE_OUTPOINTS_UNAVAILABLE — gateway did not return send-ready rune outpoints; nothing signed.");
  var cands=outs.map(function(o){var b=arr(o.balances)
    .filter(function(x){return x.id===runeId;})[0];
   return b?{txid:o.txid,vout:o.vout,valueSat:o.valueSat,
    confirmations:o.confirmations,ancestorCount:o.ancestorCount,
    descendantCount:o.descendantCount,chainDepth:o.chainDepth,
    runeAmount:BigInt(b.amount),
    other:arr(o.balances).some(function(x){return x.id!==runeId;})}:null;})
   .filter(function(o){return o&&Number.isSafeInteger(o.valueSat)&&o.valueSat>0;})
   .sort(function(x,y){return x.runeAmount>y.runeAmount?-1:1;});
  var runeIns=[],runeSum=0n;
  for(var i=0;i<cands.length&&runeSum<raw;i++){
   runeIns.push(cands[i]);runeSum+=cands[i].runeAmount;}
  if(runeSum<raw)throw new Error("INSUFFICIENT_RUNES — outpoints hold "+fmtRune(runeSum,div)+" of "+rname(bal)+", need "+fmtRune(raw,div)+". Nothing signed.");
  var runeKeys={};runeIns.forEach(function(o){runeKeys[o.txid+":"+o.vout]=1;});
  var runeDepth=runeIns.reduce(function(m,o){return Math.max(m,katUtxoDepth(o));},0);
  if(runeDepth+1>20)throw new Error("DESCENDANT_LIMIT — a rune UTXO is deep in an unconfirmed chain (resulting depth over 20/20); wait for a confirmation / confirm the split first, then retry. Nothing signed.");
  var dataHex=runeSendHex(runeId,raw.toString());
  var inputs=runeIns.map(function(o){return{txid:o.txid,vout:o.vout,
   amountSat:o.valueSat,address:a,runeAmount:o.runeAmount.toString()};});
  var sel=katSelectCoins(arr(pf&&pf.utxos),{targetSat:660,allowZero:true,
   initialSat:inputs.reduce(function(s,x){return s+x.amountSat;},0),
   initialInputs:runeIns.length,excludeKeys:runeKeys,
   feeSatFor:function(n,withChange){return Math.ceil(Math.ceil(10.5+57.5*n+(9+dataHex.length/2)+43*(withChange?3:2))*rate-1e-9);}});
  if(!sel.ok)throw new Error(sel.code==="DESCENDANT_LIMIT"?sel.detail:
   "INSUFFICIENT_TESTNET_FUNDS for postage + network fee — protected/inscription UTXOs never spent ("+sel.excludedProtected.count+" protected, "+sel.excludedDescendant.count+" too-deep excluded), nothing signed.");
  sel.inputs.forEach(function(u){inputs.push({txid:u.txid,vout:u.vout,
   amountSat:u.valueSat,address:a,runeAmount:"0"});});
  var chosen={feeSat:sel.feeSat,change:sel.withChange?sel.change:0};
  var txDepth=Math.max(runeDepth,sel.maxInputDepth)+1;
  var outputs=[{role:"opreturn",amountSat:0,dataHex:dataHex},
   {role:"destination",address:dest,amountSat:330},
   {role:"rune-change",address:a,amountSat:330}];
  if(chosen.change>=330)outputs.push({role:"change",address:a,amountSat:chosen.change});
  var nb=new Uint8Array(16);crypto.getRandomValues(nb);
  pendingRunePacket={version:5,chainId:"kat-testnet",sighashType:0,
   runeSend:{runeId:runeId,name:rname(bal),amount:raw.toString(),
    divisibility:div,destination:dest,feeRateSatPerVb:rate},
   inputs:inputs,outputs:outputs,feeSat:chosen.feeSat,
   nonce:Array.from(nb,function(b){return b.toString(16).padStart(2,"0");}).join(""),
   expiresAt:Date.now()+300000};
  rev.textContent="Send "+fmtRune(raw,div)+" "+rname(bal)+" ("+runeId+", raw "+raw.toString()+") to "+dest
   +"\\nLeftover runes back to you: "+fmtRune(runeSum-raw,div)
   +(runeIns.some(function(o){return o.other;})?" + other KatRunes on spent UTXOs return via pointer":"")
   +"\\nPostage 330 Katoshi to destination + 330 Katoshi rune-change to you"
   +"\\nNetwork fee "+chosen.feeSat+" Katoshi at "+rate+" Katoshi/vB · KAT change "+kat(chosen.change)
   +(live.note?"\\n"+live.note+"; protected UTXOs excluded, depth "+txDepth+"/20":"")
   +"\\nInputs: "+inputs.length+" ("+runeIns.length+" rune, "+(inputs.length-runeIns.length)+" cardinal)"
   +"\\nKAT TESTNET ONLY — no value. Approve next to sign in the built-in web wallet.";
  if(rsc)rsc.hidden=false;
 }catch(e){rev.textContent=String(e&&e.message||e);}});
if(rsc)rsc.addEventListener("click",async function(){
 var rev=$("kw-rune-send-review");
 if(!pendingRunePacket){rev.textContent="Review the rune send first.";return;}
 rsc.disabled=true;rev.textContent="Approve in the confirm dialog — signing…";
 try{
  var signed=await window.__katWallet.requestSign(pendingRunePacket);
  if(!signed||typeof signed.txHex!=="string"||!/^[0-9a-f]{64}$/.test(signed.txid||""))
   throw new Error("WALLET_NO_SIGNED_TX — nothing broadcast.");
  if(signed.phase!=="rune-send"||signed.destination!==pendingRunePacket.runeSend.destination
   ||signed.amount!==pendingRunePacket.runeSend.amount
   ||signed.runeId!==pendingRunePacket.runeSend.runeId)
   throw new Error("WALLET_BAD_SIGNED_TX — nothing broadcast.");
  rev.textContent="Signed — broadcasting via gateway…";
  var r=await fetch(gw()+"/api/tx/broadcast",{method:"POST",
   headers:{"Content-Type":"application/json"},credentials:"omit",
   referrerPolicy:"no-referrer",body:JSON.stringify({txHex:signed.txHex})});
  var j=await r.json().catch(function(){return null;});
  if(!r.ok||!j||j.ok!==true||j.txid!==signed.txid)
   throw new Error("BROADCAST_FAILED "+((j&&j.error)||r.status)+" — signed tx "+signed.txid+" not in mempool.");
  rev.textContent="RUNE SEND BROADCAST — txid "+j.txid+" (mempool; runes move when it confirms and the indexer reads it back).";
  var rsuc=$("kw-rune-send-success");if(rsuc){rsuc.hidden=false;rsuc.textContent="✓ Success — rune send broadcast to mempool. txid "+j.txid+" · runes move when it confirms and the indexer reads it back.";}
  kwdToast("KatRune send broadcast — mempool");
  pendingRunePacket=null;rsc.hidden=true;refresh();pollRefresh();
 }catch(e){rev.textContent=String(e&&e.message||e);}
 rsc.disabled=false;});
/* ==== 2026-12-26 wallet rebuild: networks, home, discover, utxo, details ==== */
var NETS={
 kat:{id:"kat",name:"KAT Testnet",unit:"KAT",icon:"✦",live:true},
 btct:{id:"btct",name:"Bitcoin Testnet",unit:"tBTC",icon:"₿",live:true,api:"https://mempool.space/testnet4/api",explorer:"https://mempool.space/testnet4",provider:"mempool.space testnet4 Esplora (keyless, CORS *)"},
 fractalT:{id:"fractalT",name:"Fractal Bitcoin Testnet",unit:"FB",icon:"F",live:false,note:"NOT CONFIGURED — no keyless address API: mempool-testnet.fractalbitcoin.io answers height/fees but has NO address index (address lookups disabled), and the vendor open API needs an API key. Not faked live."},
 btc:{id:"btc",name:"Bitcoin",unit:"BTC",icon:"₿",live:false,note:"NOT LIVE — PRE-AUDIT. Real-funds signing stays off under the standing pre-audit NO-GO."},
 fractal:{id:"fractal",name:"Fractal Bitcoin",unit:"FB",icon:"F",live:false,note:"NOT LIVE — PRE-AUDIT. Real-funds signing stays off under the standing pre-audit NO-GO."},
 katmain:{id:"katmain",name:"KAT Mainnet",unit:"KAT",icon:"✦",live:false,note:"NOT LIVE — Phase 2 gate + outside audit pending (NO-GO)."}};
var netId="kat";try{var _nn=localStorage.getItem("kat_wallet_network");if(_nn&&NETS[_nn]&&NETS[_nn].live)netId=_nn;}catch(e){}
var bpf=null,bpfState="idle",bpfBusy=false,bpfAt=0;
function curNet(){return NETS[netId];}
function netAcct(){if(netId==="btct"){try{return window.__katWallet&&window.__katWallet.btcAccount?window.__katWallet.btcAccount():null;}catch(e){return null;}}return acct();}
function activePf(){return netId==="btct"?bpf:pf;}
function unit(){return curNet().unit;}
function unitKat(sat){return (sat/1e8).toFixed(8)+" "+unit();}
function setNetwork(id){if(!NETS[id]||!NETS[id].live||id===netId){closeSheet();return;}
 netId=id;try{localStorage.setItem("kat_wallet_network",id);}catch(e){}
 pendingPacket=null;pendingRunePacket=null;sendMeta=null;sendStage="edit";sendMaxMode=false;
 var de=$("kw-send-dest"),ae=$("kw-send-amount");if(de)de.value="";if(ae)ae.value="";
 var rb2=$("kw-send-review-box");if(rb2)rb2.hidden=true;var su=$("kw-send-success");if(su)su.hidden=true;
 closeSheet();renderNetChrome();
 kwdToast("Switched to "+NETS[id].name+" — send draft cleared (nothing was signed)");
 refresh();showView("main");}
function renderNetChrome(){var N=curNet();
 document.querySelectorAll("[data-kw-sheet=\\"network\\"]").forEach(function(b){var t=b.lastChild;if(t&&t.nodeType===3)t.textContent=" "+N.name+" ▾";});
 var st=$("kw-send-title");if(st)st.textContent="Send "+N.unit;
 var ss=$("kw-send-sub");if(ss)ss.textContent=N.name+" · Account 1 · testnet, NO value";
 var al=$("kw-send-amount-label");if(al)al.textContent="Amount ("+N.unit+")";
 var rt=$("kw-receive-title");if(rt)rt.textContent="Receive "+N.unit;
 var rs=$("kw-receive-sub");if(rs)rs.textContent="Account 1 · "+N.name+(netId==="btct"?" · Taproot tb1p":" · Taproot tkat1p");
 var seg=$("kw-send-seg");if(seg)seg.style.display=netId==="btct"?"none":"";
 var at=$("kw-addrtype-btn");if(at){var a=netAcct();at.textContent="Taproot · "+(a?a.slice(0,10)+"…"+a.slice(-4):(netId==="btct"?"tb1p…":"tkat1p…"))+" ▾";}}
async function refreshBtc(){var a=netAcct();
 if(!a){bpfState="idle";renderBtc();return;}
 if(bpfBusy)return;bpfBusy=true;
 try{var api=NETS.btct.api;
  var rs=await Promise.all([getJson(api+"/address/"+a),getJson(api+"/address/"+a+"/utxo"),getJson(api+"/blocks/tip/height"),getJson(api+"/address/"+a+"/txs")]);
  var ad=rs[0].data,ux=rs[1].data,tip=typeof rs[2].data==="number"?rs[2].data:null,txs=Array.isArray(rs[3].data)?rs[3].data:[];
  if(!ad||!ad.chain_stats)throw new Error("esplora bad address payload");
  var bal=(ad.chain_stats.funded_txo_sum-ad.chain_stats.spent_txo_sum)+((ad.mempool_stats?ad.mempool_stats.funded_txo_sum-ad.mempool_stats.spent_txo_sum:0));
  var utxos=arr(ux).map(function(u){var conf=u.status&&u.status.confirmed;return{txid:u.txid,vout:u.vout,valueSat:u.value,confirmations:conf&&tip&&u.status.block_height?Math.max(1,tip-u.status.block_height+1):0,spendable:!!conf,protected:false};});
  var spend=utxos.filter(function(u){return u.spendable;}).reduce(function(x,u){return x+u.valueSat;},0);
  var act=txs.map(function(tx){var rec=0,sent=0;
   arr(tx.vout).forEach(function(o){if(o.scriptpubkey_address===a)rec+=o.value;});
   arr(tx.vin).forEach(function(v){if(v.prevout&&v.prevout.scriptpubkey_address===a)sent+=v.prevout.value;});
   return{type:sent>rec?"transfer-out":"transfer",deltaSat:rec-sent,receivedSat:rec,sentSat:sent,feeSat:typeof tx.fee==="number"?tx.fee:null,txid:tx.txid,height:tx.status&&tx.status.block_height?tx.status.block_height:null,confirmations:tx.status&&tx.status.confirmed&&tip&&tx.status.block_height?Math.max(1,tip-tx.status.block_height+1):0,timestamp:tx.status&&tx.status.block_time?tx.status.block_time:null,counterparty:null};});
  bpf={address:a,balanceSat:bal,balanceKat:bal/1e8,spendableSat:spend,utxoCount:utxos.length,utxos:utxos,protectedUtxoCount:0,inscriptions:[],inscriptionCount:0,runeBalances:[],etchedRunes:[],activity:act,tip:tip};
  bpfState="live";bpfAt=Date.now();
 }catch(e){bpfState="offline";}
 bpfBusy=false;renderBtc();if(typeof updateSendUi==="function")updateSendUi();}
function renderBtc(){if(d)d.classList.toggle("kat-hide-bal",hideBalD());
 var eye=$("kw-drawer-eye");if(eye)eye.textContent=hideBalD()?"🙈":"👁";
 var a=netAcct(),m=wmode();
 if(pill)pill.textContent=a?(a+" · "+(m==="web"?"WEB WALLET":m==="desktop"?"DESKTOP":"EXTENSION")+" · Bitcoin Testnet"):"Not connected · Bitcoin Testnet · tb1p…";
 var bal=$("kw-drawer-balance"),sub=$("kw-drawer-sub"),sum=$("kw-drawer-summary"),addr=$("kw-drawer-addr");
 if(addr)addr.textContent=a||"Connect first.";if(typeof renderReceive==="function")renderReceive(a);
 var av=$("kw-avail"),un=$("kw-unavail"),ub=$("kw-utxo-badge");
 if(!a){if(bal)bal.textContent="UNKNOWN";if(body)body.textContent="UNKNOWN — connect the built-in web wallet (Bitcoin Testnet here is web-wallet only).";if(av)av.textContent="UNKNOWN";if(un)un.textContent="UNKNOWN";renderHome();renderUtxo();return;}
 if(bpf&&bpf.address===a){
  if(bal)bal.textContent=bpf.balanceKat.toFixed(8)+" tBTC";
  if(sum)sum.textContent="tBTC "+bpf.balanceKat.toFixed(8)+" · Inscriptions UNKNOWN — NOT INDEXED on Bitcoin Testnet · Runes UNKNOWN — NOT INDEXED";
  if(sub)sub.textContent="Spendable "+unitKat(bpf.spendableSat);
 }else{if(bal)bal.textContent="UNKNOWN";if(sum)sum.textContent="tBTC UNKNOWN — loading from mempool.space testnet4 Esplora…";if(sub)sub.textContent=bpfState==="offline"?"UNKNOWN — Esplora unreachable. Nothing invented.":"Loading live Bitcoin Testnet portfolio…";}
 if(av)av.textContent=bpf&&bpf.address===a?unitKat(bpf.spendableSat):"UNKNOWN";
 if(un)un.textContent=bpf&&bpf.address===a?unitKat(Math.max(0,bpf.balanceSat-bpf.spendableSat))+" (unconfirmed)":"UNKNOWN";
 if(ub)ub.textContent=bpf&&bpf.address===a?String(bpf.utxoCount):"?";
 var fc2=$("kw-drawer-faucet");if(fc2)fc2.textContent="Faucet — KAT Testnet only";
 if(!body)return;
 if(!bpf||bpf.address!==a){body.textContent=bpfState==="offline"?"UNKNOWN — mempool.space testnet4 Esplora unreachable. Balance, UTXOs and history are UNKNOWN until it answers. Nothing invented.":"UNKNOWN — portfolio loading from Esplora. Nothing invented.";renderHome();renderUtxo();return;}
 body.style.whiteSpace="normal";body.textContent="";
 if(tab==="assets"){body.style.whiteSpace="pre-wrap";body.textContent="Bitcoin Testnet balance: "+bpf.balanceKat.toFixed(8)+" tBTC\\nSpendable now (confirmed UTXOs): "+unitKat(bpf.spendableSat)+"\\nUnconfirmed: "+unitKat(Math.max(0,bpf.balanceSat-bpf.spendableSat))+"\\nUTXOs: "+bpf.utxoCount+" (see UTXO view)\\nInscriptions: UNKNOWN — Ordinals NOT INDEXED for Bitcoin Testnet in this wallet\\nRunes: UNKNOWN — NOT INDEXED for Bitcoin Testnet in this wallet\\nProvider: mempool.space testnet4 Esplora (keyless) · tip height "+(bpf.tip!==null&&bpf.tip!==undefined?bpf.tip:"UNKNOWN")+" · testnet coins have no value";}
 else if(tab==="inscriptions"){body.textContent="UNKNOWN — Ordinals / inscriptions are NOT INDEXED for Bitcoin Testnet in this wallet. Nothing invented. Switch to KAT Testnet for KATORDINALS.";}
 else if(tab==="runes"){body.textContent="UNKNOWN — Runes are NOT INDEXED for Bitcoin Testnet in this wallet. Nothing invented. Switch to KAT Testnet for KATRUNES.";}
 else if(tab==="domains"){body.textContent=".kat domains live on KAT Testnet only — switch network to KAT Testnet to see domains.";}
 else if(tab==="plots"){body.textContent="KATLAS plots live on KAT Testnet only — switch network to KAT Testnet to see plots.";}
 else if(tab==="characters"){body.textContent="KATLAS characters live on KAT Testnet only — switch network to KAT Testnet to see characters.";}
 renderHome();renderUtxo();}
function inscPostage(i){if(!i)return null;
 if(typeof i.outputValue==="number")return i.outputValue;
 if(typeof i.valueSat==="number")return i.valueSat;
 var loc=i.location;var txid=null,vout=null;
 if(typeof loc==="string"){var mm=/^([0-9a-f]{64}):(\\d+)/.exec(loc);if(mm){txid=mm[1];vout=Number(mm[2]);}}
 else if(loc&&typeof loc==="object"){txid=loc.txid;vout=loc.vout;}
 if(txid!==null&&vout!==null&&pf){var u=arr(pf.utxos).filter(function(x){return x.txid===txid&&x.vout===vout;})[0];if(u)return u.valueSat;}
 return null;}
function inscDate(i){var t=i.timestamp||i.createdAt||i.time||null;
 if(t)return new Date(typeof t==="number"&&t<1e12?t*1000:t).toLocaleDateString();
 if(i.height!==undefined&&i.height!==null)return "height "+i.height;
 return "date UNKNOWN";}
function drow(k,v){var r=document.createElement("div");r.className="kwd-drow";var a=document.createElement("span");a.textContent=k;var b=document.createElement("b");b.textContent=v;r.append(a,b);return r;}
function openInscDetail(i){var box=$("kw-insc-detail");if(!box)return;box.textContent="";
 var ct=i.contentType||"unknown type";var url=null;
 if(typeof i.contentUrl==="string"&&/^\\/content\\/[0-9a-fA-F]{64}i\\d+$/.test(i.contentUrl))url=gw()+i.contentUrl;
 else if(/^[0-9a-fA-F]{64}i\\d+$/.test(String(i.id||"")))url=gw()+"/content/"+String(i.id).toLowerCase();
 var big=document.createElement("div");big.className="kwd-bigprev";
 var pv=window.__katPreview&&url?window.__katPreview.node({ct:ct,url:url,preview:url.replace("/content/","/preview/"),name:"Inscription "+(i.number!==undefined?"#"+i.number:i.id)}):null;
 var pvw=document.createElement("div");pvw.className="pv";if(pv)pvw.appendChild(pv);
 var post=inscPostage(i);var badge=document.createElement("span");badge.className="kwd-sats";badge.textContent=post!==null?post+" Katoshi":"postage UNKNOWN";
 pvw.appendChild(badge);big.appendChild(pvw);box.appendChild(big);
 var hd=document.createElement("p");hd.style.cssText="font-size:17px;margin:10px 0 2px";
 var hdb=document.createElement("b");hdb.style.color="#f5c542";hdb.textContent=i.number!==undefined?"#"+i.number:"#UNKNOWN";
 hd.appendChild(hdb);hd.appendChild(document.createTextNode("  "+inscDate(i)));box.appendChild(hd);
 var send=document.createElement("button");send.type="button";send.className="btn hot";send.style.cssText="width:100%;min-height:52px";
 send.textContent="➤ Send — open protected transfer flow";
 send.addEventListener("click",function(){close();if(window.__katOpenInsc)window.__katOpenInsc(i);else location.hash="#inscriptions/detail/"+String(i.id||"").toLowerCase();});
 box.appendChild(send);
 var note=document.createElement("p");note.className="kwd-note";note.textContent="Sending an inscription uses its own protected transfer flow in the detail page — the UTXO is never spent as plain KAT from Send.";box.appendChild(note);
 var tbl=document.createElement("div");tbl.className="kwd-dtable";
 var idRow=document.createElement("div");idRow.className="kwd-drow";var idk=document.createElement("span");idk.textContent="id";
 var idv=document.createElement("b");idv.textContent=truncA(String(i.id||"UNKNOWN"));
 var cp=document.createElement("button");cp.type="button";cp.textContent="Copy";cp.addEventListener("click",async function(){try{await navigator.clipboard.writeText(String(i.id||""));kwdToast("Inscription id copied");}catch(e){kwdToast("Copy failed");}});
 idv.appendChild(document.createTextNode(" "));idv.appendChild(cp);idRow.append(idk,idv);tbl.appendChild(idRow);
 tbl.appendChild(drow("address",i.owner||i.address||(pf?pf.address:"UNKNOWN")));
 tbl.appendChild(drow("Inscription Output Value",post!==null?String(post):"UNKNOWN"));
 tbl.appendChild(drow("content length",i.size!==undefined?String(i.size):"UNKNOWN"));
 tbl.appendChild(drow("content type",ct));
 tbl.appendChild(drow("timestamp",i.timestamp?new Date(typeof i.timestamp==="number"&&i.timestamp<1e12?i.timestamp*1000:i.timestamp).toLocaleString():(i.height!==undefined?"height "+i.height:"UNKNOWN")));
 tbl.appendChild(drow("genesis transaction",String(i.id||"").slice(0,64)||"UNKNOWN"));
 box.appendChild(tbl);
 var row=document.createElement("div");row.className="kwd-rowbtns";
 var bPrev=document.createElement("button");bPrev.type="button";bPrev.className="btn hot";bPrev.textContent="[Preview]";
 bPrev.addEventListener("click",function(){close();if(window.__katOpenInsc)window.__katOpenInsc(i);});
 var bRaw=document.createElement("button");bRaw.type="button";bRaw.className="btn";bRaw.textContent="[Content / Raw]";
 var pre=document.createElement("pre");pre.style.cssText="white-space:pre-wrap;word-break:break-all;font-size:11px";pre.hidden=true;
 bRaw.addEventListener("click",async function(){if(!url){kwdToast("Content URL UNKNOWN");return;}
  bRaw.textContent="Loading exact bytes…";
  try{var r=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer"});var buf=await r.arrayBuffer();
   pre.hidden=false;
   if(/^text\\/|json|svg|xml/.test(ct))pre.textContent=new TextDecoder().decode(buf).slice(0,20000);
   else pre.textContent="Exact bytes: "+buf.byteLength+" B · content type "+ct+" — binary content is shown in [Preview] / the portal detail, not dumped as text.";
  }catch(e){pre.hidden=false;pre.textContent="UNKNOWN — content fetch failed ("+String(e&&e.message||e)+"). Nothing invented.";}
  bRaw.textContent="[Content / Raw]";});
 row.append(bPrev,bRaw);box.appendChild(row);box.appendChild(pre);
 showView("insc");}
function openRuneDetail(r,balObj){var box=$("kw-rune-detail");if(!box)return;
 var renderDetail=function(rec){box.textContent="";
  var ctr=document.createElement("div");ctr.style.cssText="text-align:center;padding-top:8px";
  var lg=document.createElement("div");lg.style.cssText="width:76px;height:76px;border-radius:50%;overflow:hidden;background:#000;margin:0 auto;display:grid;place-items:center";
  var ln=window.__katPreview?window.__katPreview.logoNode(rec,rname(rec),true):null;
  if(ln){ln.style.width="100%";ln.style.height="100%";lg.appendChild(ln);}
  else{var coin=document.createElement("span");coin.textContent=rec.symbol||"R";coin.style.cssText="font:900 30px system-ui;color:#f5c542";lg.appendChild(coin);}
  ctr.appendChild(lg);
  var nm=document.createElement("p");nm.style.cssText="font-weight:900;font-size:17px;margin:8px 0 0;overflow-wrap:anywhere";nm.textContent=rname(rec);ctr.appendChild(nm);
  var bb=document.createElement("p");bb.style.cssText="font-size:26px;font-weight:900;margin:2px 0";bb.textContent=(balObj?(balObj.displayAmount!==undefined?balObj.displayAmount:balObj.amount):"0")+(rec.symbol?" "+rec.symbol:"");ctr.appendChild(bb);
  box.appendChild(ctr);
  var tbl=document.createElement("div");tbl.className="kwd-dtable";
  tbl.appendChild(drow("runeid",rec.id||"UNKNOWN"));
  tbl.appendChild(drow("mints",rec.mints!==undefined?String(rec.mints):"UNKNOWN"));
  tbl.appendChild(drow("current supply",rec.supply!==undefined?String(rec.supply)+(rec.symbol?" "+rec.symbol:""):"UNKNOWN"));
  tbl.appendChild(drow("premine",rec.premine!==undefined?String(rec.premine):"UNKNOWN"));
  tbl.appendChild(drow("burned",rec.burned!==undefined?String(rec.burned):"UNKNOWN"));
  tbl.appendChild(drow("divisibility",rec.divisibility!==undefined?String(rec.divisibility):"UNKNOWN"));
  tbl.appendChild(drow("symbol",rec.symbol||"UNKNOWN"));
  tbl.appendChild(drow("holders",rec.holders!==undefined?String(rec.holders):"UNKNOWN"));
  tbl.appendChild(drow("transactions",rec.transactions!==undefined?String(rec.transactions):(rec.txCount!==undefined?String(rec.txCount):"UNKNOWN")));
  tbl.appendChild(drow("etching",rec.etchingTxid||rec.txid||"UNKNOWN"));
  tbl.appendChild(drow("parent",rec.parent||rec.parentInscriptionId||"UNKNOWN"));
  box.appendChild(tbl);
  var ex=document.createElement("button");ex.type="button";ex.className="btn";ex.style.cssText="width:100%;min-height:48px;margin-top:10px";ex.textContent="View in Explorer ›";
  ex.addEventListener("click",function(){close();if(window.__katOpenRune)window.__katOpenRune(rec);else location.hash="#runes/detail/"+(rec.id||"");});
  box.appendChild(ex);
  var row=document.createElement("div");row.className="kwd-rowbtns";
  var mb=mintable(rec);
  var bMint=document.createElement("button");bMint.type="button";bMint.className="btn";
  bMint.textContent=mb===true?"Mint":"Mint — not open";
  bMint.disabled=mb!==true;
  if(mb!==true){var why=document.createElement("p");why.className="kwd-note";why.textContent=mb===false?"Mint unavailable — this rune's mint is closed (terms ended).":"Mint availability UNKNOWN — gateway does not report open mint terms for this rune.";box.appendChild(why);}
  bMint.addEventListener("click",function(){close();location.hash="#inscriptions";setTimeout(function(){var t=document.querySelector('[data-koview="forge"]');if(t)t.click();kwdToast("FORGE — mint "+rname(rec));},80);});
  var bSend=document.createElement("button");bSend.type="button";bSend.className="btn hot";bSend.textContent="Send";
  bSend.addEventListener("click",function(){showView("send");var x=$("kw-drawer-rune-send");if(x&&x.hidden){var rsb2=$("kw-drawer-rune-send-btn");if(rsb2)rsb2.click();}fillRuneSelect();var sel=$("kw-rune-send-rune");if(sel)sel.value=rec.id;});
  var bTrade=document.createElement("button");bTrade.type="button";bTrade.className="btn";bTrade.textContent="Trade";
  bTrade.addEventListener("click",function(){close();if(window.__katOpenRune)window.__katOpenRune(rec);kwdToast("Marketplace — "+rname(rec));});
  row.append(bMint,bSend,bTrade);box.appendChild(row);};
 renderDetail(r);showView("rune");
 if(!(r.supply!==undefined&&r.premine!==undefined&&r.mints!==undefined)){
  getJson(gw()+"/rune/"+encodeURIComponent(r.id)).then(function(res){var rec=res&&res.data&&res.data.rune?res.data.rune:null;if(rec)renderDetail(Object.assign({},r,rec));}).catch(function(){});}}
function dateLabel(t){if(!t)return null;var d=new Date(t),now=new Date();
 var same=function(x,y){return x.getFullYear()===y.getFullYear()&&x.getMonth()===y.getMonth()&&x.getDate()===y.getDate();};
 if(same(d,now))return "Today";var y=new Date(now);y.setDate(y.getDate()-1);
 if(same(d,y))return "Yesterday";return d.toLocaleDateString();}
function renderHome(){var chips=$("kw-home-chips"),hist=$("kw-home-history");if(!chips||!hist)return;
 var p=activePf(),a=netAcct();
 chips.textContent="";hist.textContent="";
 if(!a){chips.textContent="";var n=document.createElement("span");n.className="kwd-note";n.textContent="UNKNOWN — connect a wallet.";chips.appendChild(n);
  var n2=document.createElement("p");n2.className="kwd-note";n2.textContent="UNKNOWN — connect a wallet to see history.";hist.appendChild(n2);return;}
 if(netId==="btct"){
  var c1=document.createElement("button");c1.type="button";c1.className="kwd-chip";c1.textContent="₿ tBTC "+(p&&p.address===a?p.balanceKat.toFixed(8):"UNKNOWN");c1.addEventListener("click",function(){showView("utxo");});chips.appendChild(c1);
  var c2=document.createElement("button");c2.type="button";c2.className="kwd-chip";c2.textContent="▤ UTXOs "+(p&&p.address===a?p.utxoCount:"UNKNOWN");c2.addEventListener("click",function(){showView("utxo");});chips.appendChild(c2);
  var c3=document.createElement("span");c3.className="kwd-chip";c3.textContent="Ordinals UNKNOWN — NOT INDEXED";chips.appendChild(c3);
  var c4=document.createElement("span");c4.className="kwd-chip";c4.textContent="Runes UNKNOWN — NOT INDEXED";chips.appendChild(c4);
 }else{
  var k1=document.createElement("button");k1.type="button";k1.className="kwd-chip";k1.textContent="▦ KATORDINALS "+(p&&p.address===a?p.inscriptionCount:"UNKNOWN");k1.addEventListener("click",function(){setTab("inscriptions");});chips.appendChild(k1);
  if(p&&p.address===a){arr(p.runeBalances).slice(0,3).forEach(function(r){var chip=document.createElement("button");chip.type="button";chip.className="kwd-chip";
   var ln=window.__katPreview?window.__katPreview.logoNode(r,rname(r),true):null;
   if(ln&&ln.tagName==="IMG"){ln.style.width="26px";ln.style.height="26px";ln.style.borderRadius="50%";chip.appendChild(ln);}
   chip.appendChild(document.createTextNode(rname(r)+" "+(r.displayAmount!==undefined?r.displayAmount:r.amount)));chip.addEventListener("click",function(){openRuneDetail(r,r);});chips.appendChild(chip);});}
  var k3=document.createElement("button");k3.type="button";k3.className="kwd-chip";k3.textContent="🌐 Domains "+(pfDomains&&pfDomains.address===a?pfDomains.domains.length:"— tap to load");k3.addEventListener("click",function(){setTab("domains");});chips.appendChild(k3);
 }
 if(!p||p.address!==a){var hp=document.createElement("p");hp.className="kwd-note";hp.textContent="UNKNOWN — history loading / gateway unreachable. Nothing invented.";hist.appendChild(hp);return;}
 var pend=pendingSends().filter(function(x){return x&&x.txid&&(x.net||"kat")===netId&&!arr(p.activity).some(function(y){return y.txid===x.txid;});});
 var groups={},order=[];
 function pushRow(label,x,pending){if(!groups[label]){groups[label]=[];order.push(label);}groups[label].push({x:x,pending:pending});}
 pend.forEach(function(x){pushRow(dateLabel(x.time)||"Pending",x,true);});
 arr(p.activity).forEach(function(x){var t=x.timestamp||x.time||x.blockTime||null;var lab=dateLabel(t?(typeof t==="number"&&t<1e12?t*1000:t):null)||(x.height!==undefined&&x.height!==null?"Height "+x.height:"UNKNOWN date");pushRow(lab,x,false);});
 if(!order.length){var hn=document.createElement("p");hn.className="kwd-note";hn.textContent="No confirmed or pending activity yet.";hist.appendChild(hn);return;}
 order.forEach(function(lab){var h=document.createElement("div");h.className="kwd-histgroup";h.textContent=lab;hist.appendChild(h);
  groups[lab].forEach(function(en){var x=en.x;
   var b=document.createElement("button");b.type="button";b.className="kwd-hist";
   var delta=en.pending?-(x.amountSat||0):(typeof x.deltaSat==="number"?x.deltaSat:((x.receivedSat||0)-(x.sentSat||0)));
   var dir=en.pending?"↑ Send":x.coinbase?"⛏ Coinbase":delta>0?"↓ Receive":delta<0?"↑ Send":"• Activity";
   b.textContent=dir+" · "+unit();
   var badge=document.createElement("span");badge.className="st"+(en.pending?"":(x.confirmations>0?" conf":""));
   badge.textContent=en.pending?(x.status==="uncertain"?"Uncertain":"Pending"):(x.confirmations>0?"Confirmed":x.confirmations===0?"Pending":"UNKNOWN");
   b.appendChild(badge);
   var amt=document.createElement("span");amt.style.cssText="float:right;font-weight:900;margin-right:8px";
   amt.textContent=(delta>=0?"+":"−")+(Math.abs(delta)/1e8).toFixed(8);b.appendChild(amt);
   var cp=x.counterparty||x.from||x.to||x.recipient||x.sender||null;
   var sm=document.createElement("small");
   sm.textContent=(en.pending?"To "+(x.name?x.name+" → ":"")+(x.to||"UNKNOWN"):"counterparty "+(cp?truncA(String(cp)):"UNKNOWN"))+" · "+(x.txid?truncA(x.txid):"txid UNKNOWN");
   b.appendChild(sm);
   var det=document.createElement("small");det.hidden=true;det.textContent="txid "+(x.txid||"UNKNOWN")+" · status "+badge.textContent+" · fee "+(typeof x.feeSat==="number"?x.feeSat+" "+feeUnit(x.net||netId):"UNKNOWN");
   b.appendChild(det);
   b.addEventListener("click",function(){if(netId==="btct"&&x.txid){window.open(NETS.btct.explorer+"/tx/"+x.txid,"_blank");return;}det.hidden=!det.hidden;});
   hist.appendChild(b);});});}
function renderUtxo(){var box=$("kw-utxo-list");if(!box)return;var p=activePf(),a=netAcct();box.textContent="";
 if(!a){var n0=document.createElement("p");n0.className="kwd-note";n0.textContent="UNKNOWN — connect a wallet.";box.appendChild(n0);return;}
 if(!p||p.address!==a){var n1=document.createElement("p");n1.className="kwd-note";n1.textContent="UNKNOWN — UTXOs loading. Nothing invented.";box.appendChild(n1);return;}
 var sum=document.createElement("p");sum.className="kwd-note";
 sum.textContent=p.utxoCount+" UTXO(s) · spendable "+unitKat(p.spendableSat)+" · protected "+(p.protectedUtxoCount||0)+(netId==="btct"?" · Ordinals/Runes NOT INDEXED on Bitcoin Testnet — no UTXO is marked protected here":"");
 box.appendChild(sum);
 if(!arr(p.utxos).length){var n=document.createElement("p");n.className="kwd-note";n.textContent="No UTXOs listed by the "+(netId==="btct"?"Esplora provider":"gateway")+".";box.appendChild(n);return;}
 arr(p.utxos).forEach(function(u){var row=document.createElement("div");row.className="kwd-utxo";
  var left=document.createElement("span");left.textContent=truncA(u.txid)+":"+u.vout+" · "+(u.confirmations!==undefined?u.confirmations+" conf":"conf UNKNOWN");
  var right=document.createElement("b");var prot=u.protected||(typeof katUtxoProtected==="function"&&netId==="kat"&&katUtxoProtected(u));
  right.textContent=unitKat(u.valueSat)+" · "+(prot?"PROTECTED":u.spendable?"SPENDABLE":"UNCONFIRMED");
  row.append(left,right);box.appendChild(row);});}
var discBusy=false;
async function renderDiscover(){if(discBusy)return;discBusy=true;
 var set=function(id,v){var el=$(id);if(el)el.textContent=v;};
 if(netId==="btct"){try{var rs=await Promise.all([getJson(NETS.btct.api+"/blocks/tip/height"),getJson(NETS.btct.api+"/mempool")]);
   set("kw-stat-height",typeof rs[0].data==="number"?String(rs[0].data):"UNKNOWN");
   set("kw-stat-mempool",rs[1].data&&typeof rs[1].data.count==="number"?String(rs[1].data.count):"UNKNOWN");
  }catch(e){set("kw-stat-height","UNKNOWN");}
  set("kw-stat-peers","— (Esplora)");set("kw-stat-insc","NOT INDEXED");set("kw-stat-runes","NOT INDEXED");set("kw-stat-domains","KAT only");discBusy=false;return;}
 try{var g=gw();var rs2=await Promise.all([getJson(g+"/status"),getJson(g+"/runes?limit=1"),getJson(g+"/domains?limit=1")]);
  var st=rs2[0].data||{};
  set("kw-stat-height",st.height!==undefined?String(st.height):"UNKNOWN");
  set("kw-stat-peers",st.peers!==undefined?String(st.peers):"UNKNOWN");
  set("kw-stat-mempool",st.mempool!==undefined?String(st.mempool):(st.mempoolCount!==undefined?String(st.mempoolCount):"UNKNOWN"));
  set("kw-stat-insc",st.inscriptions!==undefined?String(st.inscriptions):(st.inscriptionCount!==undefined?String(st.inscriptionCount):"UNKNOWN"));
  var rc=rs2[1].data&&(rs2[1].data.total!==undefined?rs2[1].data.total:(Array.isArray(rs2[1].data.runes)?rs2[1].data.runeCount:undefined));
  set("kw-stat-runes",rc!==undefined?String(rc):(st.runeCount!==undefined?String(st.runeCount):"UNKNOWN"));
  var dc=rs2[2].data&&(rs2[2].data.total!==undefined?rs2[2].data.total:rs2[2].data.domainCount);
  set("kw-stat-domains",dc!==undefined?String(dc):(st.domainCount!==undefined?String(st.domainCount):"UNKNOWN"));
 }catch(e){["kw-stat-height","kw-stat-peers","kw-stat-mempool","kw-stat-insc","kw-stat-runes","kw-stat-domains"].forEach(function(id){set(id,"UNKNOWN");});}
 discBusy=false;}

/* ==== Address Book (local only) ==== */
var ABOOK_KEY="kat_address_book_v1";
function abookLoad(){try{var x=JSON.parse(localStorage.getItem(ABOOK_KEY)||"[]");return Array.isArray(x)?x.filter(function(e){return e&&e.name&&e.address;}):[];}catch(e){return[];}}
function abookSave(list){try{localStorage.setItem(ABOOK_KEY,JSON.stringify(list.slice(0,50)));}catch(e){}}
function renderAbook(){var box=$("kw-ab-list");if(!box)return;box.textContent="";
 var list=abookLoad();
 if(!list.length){var n=document.createElement("p");n.className="kwd-note";n.textContent="No saved contacts yet — add one below.";box.appendChild(n);return;}
 list.forEach(function(en,idx){var row=document.createElement("div");row.className="kwd-utxo";
  var left=document.createElement("span");var nm=document.createElement("b");nm.textContent=en.name;
  left.appendChild(nm);left.appendChild(document.createElement("br"));left.appendChild(document.createTextNode(en.address));
  var right=document.createElement("span");
  var use=document.createElement("button");use.type="button";use.className="btn hot";use.textContent="Use in Send";
  use.addEventListener("click",function(){showView("send");var de=$("kw-send-dest");if(de){de.value=en.address;sendDest=destCheck(en.address);resolveDest(true);updateSendUi();}});
  var del=document.createElement("button");del.type="button";del.className="btn";del.textContent="Delete";
  del.addEventListener("click",function(){var l=abookLoad();l.splice(idx,1);abookSave(l);renderAbook();kwdToast("Contact deleted");});
  right.append(use,document.createTextNode(" "),del);row.append(left,right);box.appendChild(row);});}
var abAdd=$("kw-ab-add");if(abAdd)abAdd.addEventListener("click",function(){var nm=($("kw-ab-name")||{}).value||"",ad=($("kw-ab-addr")||{}).value||"";
 var msg=$("kw-ab-msg");nm=String(nm).trim();ad=String(ad).trim();
 var chk=destCheck(ad);
 if(!nm){if(msg){msg.textContent="Enter a name for the contact.";msg.className="kwd-msg err";}return;}
 if(chk.state!=="valid"&&chk.state!=="domain"){if(msg){msg.textContent="Address not saved — "+(chk.msg||"invalid recipient for the current network.");msg.className="kwd-msg err";}return;}
 var list=abookLoad();list=list.filter(function(e){return e.address.toLowerCase()!==ad.toLowerCase();});
 list.unshift({name:nm.slice(0,40),address:ad});abookSave(list);
 if(msg){msg.textContent="Saved "+nm+" — available in Send → Address Book.";msg.className="kwd-msg ok";}
 $("kw-ab-name").value="";$("kw-ab-addr").value="";renderAbook();});
var sab=$("kw-send-abook");if(sab)sab.addEventListener("click",function(){openSheet("abook");});
var setAb=$("kw-set-abook");if(setAb)setAb.addEventListener("click",function(){showView("abook");});
var setSites=$("kw-set-sites");if(setSites)setSites.addEventListener("click",function(){var x=$("kw-sites-list");if(x)x.hidden=!x.hidden;});
function toggleExpand(){if(!d)return;var wide=d.classList.toggle("kwd-wide");
 var sub=$("kw-expand-sub");if(sub)sub.textContent=wide?"Panel is wide — tap to narrow":"Panel is narrow — tap to widen";
 kwdToast(wide?"Wallet panel expanded":"Wallet panel narrow");}
var setEx=$("kw-set-expand");if(setEx)setEx.addEventListener("click",toggleExpand);
var topEx=$("kw-drawer-expand");if(topEx)topEx.addEventListener("click",toggleExpand);
var actU=$("kw-act-utxo");if(actU)actU.addEventListener("click",function(){showView("utxo");});
var haa=$("kw-home-all-assets");if(haa)haa.addEventListener("click",function(){showView("assets");});
var dgo=$("kw-disc-go");if(dgo)dgo.addEventListener("click",function(){var q=(($("kw-disc-q")||{}).value||"").trim();var msg=$("kw-disc-msg");
 if(!q){if(msg)msg.textContent="Type an address or TXID first.";return;}
 if(netId==="btct"){window.open(NETS.btct.explorer+(/^[0-9a-f]{64}$/i.test(q)?"/tx/":"/address/")+q,"_blank");return;}
 close();location.hash="#explorer";
 setTimeout(function(){var f=document.querySelector('form[data-lookup="Explorer"]');if(f){var inp=f.querySelector("input");if(inp)inp.value=q;if(f.requestSubmit)f.requestSubmit();else f.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));}},60);});
document.querySelectorAll("[data-kw-feat]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-kw-feat");
 if(k==="forge"){close();location.hash="#inscriptions";setTimeout(function(){var t=document.querySelector('[data-koview="forge"]');if(t)t.click();},80);}
 else if(k==="market"){close();location.hash="#inscriptions";setTimeout(function(){var t2=document.querySelector('[data-koview="market"]');if(t2)t2.click();},80);}
 else if(k==="katordinals"){setTab("inscriptions");}
 else if(k==="domains"){close();location.hash="#domains";}
 else if(k==="paper"){window.open("paper-wallet.html","_blank");}
 else if(k==="faucet"){if(netId!=="kat"){kwdToast("Faucet is KAT Testnet only — switch network first");return;}showView("receive");}});});
/* ==== Structured send review ==== */
function fillReview(meta,pk){var rows=$("kw-review-rows");if(rows){rows.textContent="";
  rows.appendChild(drow("To",(meta.name?meta.name+" → ":"")+meta.to));
  rows.appendChild(drow("Amount",unitKat(meta.amountSat)));
  rows.appendChild(drow("Spending Amount",unitKat(meta.totalDebit)));}
 var fEl=$("kw-review-fee");if(fEl)fEl.textContent=meta.feeSat+" "+feeUnit(meta.net);
 var rEl=$("kw-review-rate");if(rEl)rEl.textContent=meta.rate+" "+feeUnit(meta.net)+"/vB";
 var io=$("kw-review-io");if(!io||!pk)return;io.textContent="";
 var ih=document.createElement("b");ih.style.display="block";ih.style.marginTop="12px";ih.textContent="Transaction Details — Inputs ("+pk.inputs.length+")";io.appendChild(ih);
 pk.inputs.forEach(function(inp){io.appendChild(drow(unitKat(inp.amountSat),truncA(inp.address)+" · My Address · to-sign"));});
 var oh=document.createElement("b");oh.style.display="block";oh.style.marginTop="10px";oh.textContent="Outputs ("+pk.outputs.length+")";io.appendChild(oh);
 pk.outputs.forEach(function(o){io.appendChild(drow(o.role==="change"?"Change":"Recipient",unitKat(o.amountSat)+" · "+truncA(o.address)+(o.role==="change"?" · My Address":"")));});}
/* ==== Bitcoin Testnet (Esplora) send ==== */
function btcBech32mOk(a){var cs="qpzry9x8gf2tvdw0s3jn54khce6mua7l";
 if(typeof a!=="string"||a.length!==63||a.slice(0,5)!=="tb1p")return false;
 var vals=[];for(var i=4;i<a.length;i++){var v=cs.indexOf(a[i]);if(v<0)return false;vals.push(v);}
 if(vals[0]!==1)return false;
 var hrp="tb",chk=1;
 function polymod(v){var gen=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3],bb=chk>>25;
  chk=((chk&0x1ffffff)<<5)^v;for(var j=0;j<5;j++)if((bb>>j)&1)chk^=gen[j];}
 for(var h=0;h<hrp.length;h++)polymod(hrp.charCodeAt(h)>>5);
 polymod(0);
 for(var h2=0;h2<hrp.length;h2++)polymod(hrp.charCodeAt(h2)&31);
 vals.forEach(polymod);
 if((chk>>>0)!==0x2bc830a3)return false;
 var data=vals.slice(1,-6),acc=0,bits=0,bytes=[];
 data.forEach(function(v){acc=(acc<<5)|v;bits+=5;while(bits>=8){bits-=8;bytes.push((acc>>bits)&255);}});
 return bytes.length===32;}
function btcDestCheck(raw){var input=String(raw||"").trim(),a=netAcct();
 if(!input)return{input:input,address:"",name:null,state:"empty",msg:"",warn:false};
 var low=input.toLowerCase();
 if(/\\.kat$/i.test(input))return{input:input,address:"",name:null,state:"invalid",msg:"Wrong network — .kat domains live on KAT Testnet only. Use a tb1p Bitcoin Testnet address.",warn:false};
 var addr=input===input.toUpperCase()?low:input;
 if(addr.indexOf("tkat1")===0||addr.indexOf("kat1")===0)return{input:input,address:"",name:null,state:"invalid",msg:"Wrong network — that is a KAT address. Use a tb1p Bitcoin Testnet address.",warn:false};
 if(addr.indexOf("bc1")===0)return{input:input,address:"",name:null,state:"invalid",msg:"Wrong network — bc1 is Bitcoin MAINNET (NOT LIVE here, pre-audit). Use a tb1p testnet address.",warn:false};
 if(addr.indexOf("tb1q")===0)return{input:input,address:"",name:null,state:"invalid",msg:"Native SegWit tb1q is not supported in this wallet yet — use Taproot tb1p. Nothing sent.",warn:false};
 if(addr.indexOf("tb1p")!==0)return{input:input,address:"",name:null,state:"invalid",msg:"Invalid recipient — enter a checksum-valid tb1p Bitcoin Testnet address.",warn:false};
 if(!btcBech32mOk(addr))return{input:input,address:"",name:null,state:"invalid",msg:"Invalid tb1p address — length or bech32m checksum failed. Check every character; nothing sent.",warn:false};
 if(a&&addr===a)return{input:input,address:addr,name:null,state:"valid",msg:"⚠ Self-send — this is your own Bitcoin Testnet address. You will pay the network fee to move tBTC to yourself.",warn:true};
 return{input:input,address:addr,name:null,state:"valid",msg:"✓ Valid Bitcoin Testnet Taproot address "+truncA(addr)+".",warn:false};}
function btcAmountCheck(){var el=$("kw-send-amount"),raw=el?String(el.value||"").trim():"";
 if(!raw)return{state:"empty",sat:null,msg:""};
 if(!/^\\d+(\\.\\d+)?$/.test(raw))return{state:"invalid",sat:null,msg:"Amount must be a plain number in tBTC, like 0.001 — no commas, signs or exponent."};
 var frac=(raw.split(".")[1]||"");
 if(frac.length>8)return{state:"invalid",sat:null,msg:"Too many decimals — tBTC has 8 decimal places (1 sat = 0.00000001 tBTC)."};
 var sat=parseAmount(raw);
 if(sat===null||sat<=0)return{state:"invalid",sat:null,msg:"Amount must be greater than 0 tBTC."};
 if(sat<330)return{state:"invalid",sat:sat,msg:"Below dust minimum — send at least 0.00000330 tBTC (330 sat)."};
 return{state:"valid",sat:sat,msg:""};}
function btcPool(){return arr(bpf&&bpf.utxos).filter(function(u){return u&&u.spendable;}).sort(function(x,y){return y.valueSat-x.valueSat;});}
function btcSel(amountSat,rate){var pool=btcPool(),sum=0;
 for(var i=0;i<pool.length;i++){sum+=pool[i].valueSat;
  var feeC=feeForTx(i+1,true,rate);
  if(sum>=amountSat+feeC){var change=sum-amountSat-feeC;if(change>=330)return{ok:true,inputs:pool.slice(0,i+1),feeSat:feeC,change:change};}
  var feeN=feeForTx(i+1,false,rate);
  if(sum>=amountSat+feeN)return{ok:true,inputs:pool.slice(0,i+1),feeSat:feeN,change:0};}
 return{ok:false};}
function btcUpdateSendUi(){var destEl=$("kw-send-dest");if(!destEl)return null;
 var raw=destEl.value.trim();
 if(sendDest.input!==raw)sendDest=btcDestCheck(raw);
 var dmsg=$("kw-send-dest-msg"),resBox=$("kw-send-resolved");
 destEl.classList.toggle("kwd-invalid",sendDest.state==="invalid");
 destEl.classList.toggle("kwd-valid",sendDest.state==="valid");
 if(sendDest.state==="invalid")destEl.setAttribute("aria-invalid","true");else destEl.removeAttribute("aria-invalid");
 if(dmsg){dmsg.textContent=sendDest.msg||"";dmsg.className="kwd-msg"+(sendDest.state==="invalid"?" err":sendDest.warn?" warn":sendDest.state==="valid"?" ok":"");}
 if(resBox)resBox.hidden=true;
 var a=netAcct(),spendable=bpf&&bpf.address===a?bpf.spendableSat:null;
 var avail=$("kw-send-available");
 if(avail)avail.textContent=spendable===null?"Available UNKNOWN — connect the built-in web wallet / refresh. Provider: mempool.space testnet4 Esplora.":"Available "+unitKat(spendable)+" (confirmed UTXOs only, via mempool.space testnet4 Esplora) · Total balance "+unitKat(bpf.balanceSat)+" · Ordinals/Runes NOT INDEXED on Bitcoin Testnet — no UTXO is treated as protected here.";
 var un2=$("kw-send-unavail");if(un2)un2.textContent="Unavailable "+(bpf&&bpf.address===a?unitKat(Math.max(0,bpf.balanceSat-bpf.spendableSat))+" (unconfirmed — spendable after 1 confirmation)":"UNKNOWN");
 var amt=btcAmountCheck(),amsg=$("kw-send-amount-msg"),amtEl=$("kw-send-amount");
 var eff=effectiveRate(),preview=null,previewFee=null,amtErr=amt.state==="invalid"?amt.msg:"";
 if(amt.state==="valid"){preview=btcSel(amt.sat,eff.rate);
  if(preview&&preview.ok)previewFee=preview.feeSat;
  else if(spendable!==null)amtErr="Insufficient available — amount + network fee exceeds confirmed available "+unitKat(spendable)+". Unconfirmed tBTC cannot pay yet.";}
 if(amtEl){amtEl.classList.toggle("kwd-invalid",!!amtErr);amtEl.classList.toggle("kwd-valid",amt.state==="valid"&&!amtErr);
  if(amtErr)amtEl.setAttribute("aria-invalid","true");else amtEl.removeAttribute("aria-invalid");}
 if(amsg){amsg.textContent=amtErr||(amt.state==="valid"&&previewFee!==null?"✓ Amount + network fee "+previewFee+" sat = total debit "+unitKat(amt.sat+previewFee):"");amsg.className="kwd-msg"+(amtErr?" err":amt.state==="valid"?" ok":"");}
 renderFeeTiles(previewFee);
 var reason="";
 if(!a)reason="Connect the built-in web wallet first (Bitcoin Testnet signing is web-wallet only here).";
 else if(sendDest.state==="empty")reason="Enter a valid recipient (tb1p…).";
 else if(sendDest.state==="invalid")reason=sendDest.msg;
 else if(amt.state==="empty")reason="Enter an amount, or press MAX.";
 else if(amtErr)reason=amtErr;
 else if(spendable===null)reason="Portfolio UNKNOWN — refresh before sending.";
 var next=$("kw-send-prepare");
 if(next&&sendStage==="edit"){next.disabled=!!reason||sendBusy;next.classList.toggle("ready",!reason&&!sendBusy);next.textContent=sendBusy?"Working…":"Next";}
 var nr=$("kw-send-next-reason");if(nr)nr.textContent=reason||"Ready — Next opens Review. Nothing is signed yet.";
 return{dest:sendDest,amount:amt,amountErr:amtErr,preview:preview,previewFee:previewFee,eff:eff,reason:reason,spendable:spendable};}
function btcApplyMax(){var eff=effectiveRate(),pool=btcPool(),sum=0,best=null;
 for(var i=0;i<pool.length;i++){sum+=pool[i].valueSat;var fee=feeForTx(i+1,false,eff.rate),amt=sum-fee;
  if(amt>=330&&(!best||amt>best.amountSat))best={amountSat:amt,feeSat:fee,inputs:i+1,totalSat:sum};}
 var amsg=$("kw-send-amount-msg");
 if(!best){sendMaxMode=false;if(amsg){amsg.textContent="MAX unavailable — no confirmed UTXO can cover amount + fee at "+eff.rate+" sat/vB.";amsg.className="kwd-msg err";}btcUpdateSendUi();return null;}
 sendMaxMode=true;var el=$("kw-send-amount");if(el)el.value=fmtKatInput(best.amountSat);
 btcUpdateSendUi();
 if(amsg){amsg.textContent="MAX "+unitKat(best.amountSat)+" = confirmed spendable "+unitKat(best.totalSat)+" − network fee "+best.feeSat+" sat at "+eff.rate+" sat/vB (no change output).";amsg.className="kwd-msg ok";}
 kwdToast("MAX amount set after fee");return best;}
async function fetchBtcFees(){try{var r=await getJson(NETS.btct.api+"/v1/fees/recommended");
  if(r.status===200&&r.data&&isFinite(Number(r.data.fastestFee))){sendFee.tiers={economy:Math.max(1,Number(r.data.economyFee)||1),normal:Math.max(1,Number(r.data.halfHourFee)||1),fast:Math.max(1,Number(r.data.fastestFee)||1)};sendFee.tiersLive=true;sendFee.mempool=null;}
 }catch(e){} btcUpdateSendUi();}
async function btcPrepare(){if(sendBusy)return;sendBusy=true;
 var rev=$("kw-send-review"),status=$("kw-send-status");
 try{
  if(status){status.textContent="Refreshing Bitcoin Testnet portfolio + fee estimates…";status.className="kwd-msg";}
  await refreshBtc();await fetchBtcFees();
  if(sendMaxMode)btcApplyMax();
  var v=btcUpdateSendUi();if(!v||v.reason)throw new Error(v?v.reason:"UNKNOWN");
  var dest=v.dest.address,amountSat=v.amount.sat,rate=v.eff.rate,sel=v.preview;
  if(!sel||!sel.ok)throw new Error("Insufficient confirmed tBTC — nothing signed.");
  var outputs=[{role:"payment",address:dest,amountSat:amountSat}];
  if(sel.change>=330)outputs.push({role:"change",address:netAcct(),amountSat:sel.change});
  var nb=new Uint8Array(16);crypto.getRandomValues(nb);
  pendingPacket={version:3,chainId:"bitcoin-testnet4",sighashType:0,
   transfer:{destination:dest,amountSat:amountSat,feeRateSatPerVb:rate},
   inputs:sel.inputs.map(function(u){return{txid:u.txid,vout:u.vout,amountSat:u.valueSat,address:netAcct()};}),
   outputs:outputs,feeSat:sel.feeSat,
   nonce:Array.from(nb,function(x){return x.toString(16).padStart(2,"0");}).join(""),
   expiresAt:Date.now()+300000};
  var totalDebit=amountSat+sel.feeSat;
  sendMeta={net:"btct",name:null,from:netAcct(),to:dest,amountSat:amountSat,rate:rate,baseRate:v.eff.base,raised:false,eta:feeEta(sendFee.id),feeSat:sel.feeSat,serviceSat:0,totalDebit:totalDebit,remaining:(v.spendable||0)-totalDebit,change:sel.change||0,protectedCount:0,protectedSat:0,depth:1,selfSend:v.dest.warn};
  rev.textContent="Asset: tBTC · Bitcoin Testnet4 (no value)\\nAmount: "+unitKat(amountSat)+"\\nFrom: "+sendMeta.from+" (Account 1)\\nTo: "+dest+"\\nNetwork: Bitcoin Testnet · Taproot tb1p · provider mempool.space testnet4 Esplora\\nNetwork fee: "+sel.feeSat+" sat at "+rate+" sat/vB · ETA "+sendMeta.eta+" (estimate)\\nService fee: 0 sat (plain tBTC send)\\nTotal debit: "+unitKat(totalDebit)+"\\nRemaining available after send: "+unitKat(Math.max(0,sendMeta.remaining))+"\\nChange back to you: "+unitKat(sel.change||0)+"\\nInputs: "+pendingPacket.inputs.length+" confirmed UTXO(s) · Ordinals/Runes NOT INDEXED on Bitcoin Testnet — no protected UTXOs here"+(sendMeta.selfSend?"\\n⚠ SELF-SEND: recipient is your own address; network fee still applies.":"")+"\\nConfirm signs in this page with your unlocked web wallet.";
  fillReview(sendMeta,pendingPacket);
  sendStage="review";$("kw-send-review-box").hidden=false;$("kw-send-success").hidden=true;
  if(status){status.textContent="Review carefully — nothing signed or broadcast yet.";status.className="kwd-msg warn";}
  var conf=$("kw-send-confirm");if(conf){conf.disabled=false;if(conf.focus)conf.focus();}
 }catch(e){pendingPacket=null;sendMeta=null;sendStage="edit";
  if(status){status.textContent=String(e&&e.message||e);status.className="kwd-msg err";}}
 sendBusy=false;btcUpdateSendUi();
 var nx=$("kw-send-prepare");if(nx&&sendStage==="review"){nx.disabled=true;nx.classList.remove("ready");nx.textContent="Next";}}
async function btcConfirm(){if(sendBusy)return;
 var status=$("kw-send-status");
 if(!pendingPacket||!sendMeta||sendMeta.net!=="btct"){if(status)status.textContent="Review the send first — no packet to sign.";return;}
 if(Date.now()>pendingPacket.expiresAt){pendingPacket=null;sendMeta=null;sendStage="edit";$("kw-send-review-box").hidden=true;
  if(status){status.textContent="Review expired — press Next to rebuild the packet at current fees/UTXOs. Nothing signed.";status.className="kwd-msg warn";}btcUpdateSendUi();return;}
 sendBusy=true;var conf=$("kw-send-confirm");if(conf)conf.disabled=true;
 var editB=$("kw-send-edit");if(editB)editB.disabled=true;
 var packet=pendingPacket,meta=sendMeta,signed=null,stage="sign";
 if(status){status.textContent="Signing… approve in this page.";status.className="kwd-msg";}
 function uncertain(why){lastSendTx={txid:signed.txid,amountSat:meta.amountSat,to:meta.to,name:meta.name,feeSat:meta.feeSat,time:Date.now(),status:"uncertain",net:"btct"};
  savePendingSend(lastSendTx);pendingPacket=null;sendMeta=null;sendStage="uncertain";
  $("kw-send-review-box").hidden=true;var suc=$("kw-send-success");suc.hidden=false;
  var tt=$("kw-send-success-title");if(tt)tt.textContent="Broadcast UNCERTAIN";var hh=$("kw-send-halo");if(hh)hh.textContent="⚠";
  $("kw-send-success-text").textContent="⚠ Broadcast UNCERTAIN — "+why+" Do NOT send again. Check History/explorer for txid "+signed.txid+" first. Amount "+unitKat(meta.amountSat)+" to "+meta.to+".";
  if(status){status.textContent="Uncertain broadcast — duplicate-send guard locked this packet. Verify txid before any retry.";status.className="kwd-msg warn";}
  sendBusy=false;if(conf)conf.disabled=false;if(editB)editB.disabled=false;refreshBtc();}
 try{
  signed=await window.__katWallet.requestSignBtc(packet);
  if(!signed||typeof signed.txHex!=="string"||!/^[0-9a-f]{64}$/.test(signed.txid||""))throw new Error("WALLET_NO_SIGNED_TX — nothing broadcast.");
  if(signed.chainId!=="bitcoin-testnet4"||signed.destination!==packet.transfer.destination||signed.amountSat!==packet.transfer.amountSat)throw new Error("WALLET_BAD_SIGNED_TX — destination/amount mismatch, nothing broadcast.");
  stage="broadcast";
  if(status)status.textContent="Signed — broadcasting via mempool.space testnet4 Esplora… do not tap again.";
  var resp,bodyText="";
  try{resp=await fetch(NETS.btct.api+"/tx",{method:"POST",headers:{"Content-Type":"text/plain"},credentials:"omit",referrerPolicy:"no-referrer",body:signed.txHex});
   bodyText=await resp.text();
  }catch(netErr){uncertain("the Esplora connection failed after signing, so this tx may or may not be in the mempool.");return;}
  if(!resp.ok){if(resp.status===429||resp.status>=500){uncertain("Esplora answered HTTP "+resp.status+" after signing; the tx may already be relayed.");return;}
   throw new Error("BROADCAST_FAILED "+(bodyText||resp.status)+" — signed tx "+signed.txid+" was rejected and is not in the mempool. Review again before retrying.");}
  var txid=(bodyText||"").trim()||signed.txid;
  lastSendTx={txid:txid,amountSat:meta.amountSat,to:meta.to,name:meta.name,feeSat:meta.feeSat,time:Date.now(),status:"pending",net:"btct"};
  savePendingSend(lastSendTx);pendingPacket=null;sendMeta=null;sendStage="pending";
  $("kw-send-review-box").hidden=true;var suc2=$("kw-send-success");suc2.hidden=false;
  var tt2=$("kw-send-success-title");if(tt2)tt2.textContent="Transaction Sent";var hh2=$("kw-send-halo");if(hh2)hh2.textContent="✓";
  $("kw-send-success-text").textContent="◷ Pending — broadcast to mempool, NOT confirmed yet. Amount "+unitKat(meta.amountSat)+" to "+meta.to+" · network fee "+meta.feeSat+" sat · txid "+txid+". It confirms when mined; History shows Pending until Esplora reads it back.";
  if(status){status.textContent="Pending confirmation — do not resend.";status.className="kwd-msg ok";}
  kwdToast("tBTC send pending — mempool");refreshBtc();
 }catch(e){var msg=String(e&&e.message||e);
  var cancelled=stage==="sign"&&/cancel|reject|denied|user.*(abort|declin)/i.test(msg);
  if(status){status.textContent=cancelled?"Cancelled — signing was rejected/cancelled. Nothing was broadcast; your review packet is still here if you want to retry before it expires.":(stage==="sign"?"Signing failed — nothing was broadcast. ":"Broadcast failed — ")+msg;status.className="kwd-msg "+(cancelled?"warn":"err");}
  if(!cancelled&&stage==="broadcast"){pendingPacket=null;sendMeta=null;sendStage="edit";$("kw-send-review-box").hidden=true;}}
 sendBusy=false;if(conf)conf.disabled=false;if(editB)editB.disabled=false;btcUpdateSendUi();}

window.__katDrawer={open:open,close:close,showView:showView,setTab:setTab,openSheet:openSheet,closeSheet:closeSheet,toast:kwdToast,isOpen:function(){return !!d&&!d.hidden;},render:render,refresh:refresh,portfolio:function(){return pf;},state:function(){return pfState;},autoRefreshMs:15000,autoRefreshing:function(){return !!pfTimer;},forgeFeeRecipient:FORGE_FEE_ADDR,fillRuneSelect:fillRuneSelect,runeSendHex:runeSendHex,parseRuneAmount:parseRuneAmount,pendingRunePacket:function(){return pendingRunePacket;},coinSelect:{select:katSelectCoins,protected:katUtxoProtected,depth:katUtxoDepth,fanout:katPlanFanout,congestion:katCongestionRate},sendProof:function(){return lastSendProof;},network:function(){return netId;},setNetwork:setNetwork,networks:function(){return NETS;},btcPortfolio:function(){return bpf;},abook:abookLoad,openInscDetail:openInscDetail,openRuneDetail:openRuneDetail,sendMechanics:{validate:updateSendUi,checkDest:destCheck,bech32mOk:bech32mOk,computeMax:computeMax,effectiveRate:effectiveRate,feeState:function(){return sendFee;},destState:function(){return sendDest;},stage:function(){return sendStage;},lastTx:function(){return lastSendTx;},resolveDest:resolveDest,fetchFeeTiers:fetchFeeTiers}};})();`;

const faucetJs = `(function(){"use strict";
/* More menu routing is wired independently of the faucet: a missing
   faucet element must never kill primary/secondary navigation. */
var menu=document.getElementById("more-menu"),more=document.getElementById("nav-more");
var l=document.getElementById("faucet-link"),p=document.getElementById("faucet"),
 b=document.getElementById("faucet-btn"),a=document.getElementById("faucet-addr"),
 s=document.getElementById("faucet-status"),closeBtn=document.getElementById("faucet-close");
var used=0,last=0;
function setMenu(open){if(!menu||!more)return;menu.hidden=!open;
 more.setAttribute("aria-expanded",open?"true":"false");}
function closeFaucet(){if(p)p.hidden=true;}
function openFaucet(){setMenu(false);if(!p)return;p.hidden=false;
 if(location.hash!=="#faucet")history.replaceState(null,"","#faucet");
 if(a&&a.focus)a.focus({preventScroll:true});}
if(menu&&more){
 more.setAttribute("aria-haspopup","true");
 more.setAttribute("aria-controls","more-menu");
 setMenu(false);
 more.addEventListener("click",function(e){e.stopPropagation();setMenu(menu.hidden);});
 menu.querySelectorAll("[data-more-nav]").forEach(function(btn){
  btn.addEventListener("click",function(){
   var tab=document.getElementById("tab-"+btn.getAttribute("data-more-nav"));
   setMenu(false);closeFaucet();
   if(tab)tab.click();
   else if(typeof select==="function")select(btn.getAttribute("data-more-nav"),true);});});
 document.addEventListener("click",function(e){
  if(menu.hidden)return;
  var t=e.target;
  if(t===more||menu.contains(t)||(p&&p.contains(t))||(t.closest&&t.closest("#kat-battle")))return;
  setMenu(false);});
 document.addEventListener("keydown",function(e){
  if(e.key!=="Escape")return;
  if(!menu.hidden){setMenu(false);if(more.focus)more.focus({preventScroll:true});}
  else closeFaucet();});
 document.querySelectorAll("[data-nav]").forEach(function(btn){
  btn.addEventListener("click",function(){setMenu(false);closeFaucet();});});
 window.addEventListener("hashchange",function(){
  /* Sheets open ONLY from More-tab clicks (DeWayn 2026-12-14): a
     persisted/deep-link #faucet hash must never auto-open on launch. */
  setMenu(false);closeFaucet();});
 if(location.hash==="#faucet")history.replaceState(null,"","#overview");
}
if(l&&p)l.addEventListener("click",function(e){e.preventDefault();openFaucet();});
if(closeBtn)closeBtn.addEventListener("click",function(){closeFaucet();
 var sel=document.querySelector("[role=tab][aria-selected=true]");
 history.replaceState(null,"","#"+(sel?sel.id.replace("tab-",""):"overview"));
 if(more&&more.focus)more.focus({preventScroll:true});});
function validKatAddr(v){var m=/^(kat|tkat|bcrt)1p([ac-hj-np-z02-9]{58})$/.exec(v||"");
 if(!m)return false;var cs="qpzry9x8gf2tvdw0s3jn54khce6mua7l",chk=1,
 GEN=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3],vals=[],i,j;
 for(i=0;i<m[1].length;i++)vals.push(m[1].charCodeAt(i)>>5);
 vals.push(0);
 for(i=0;i<m[1].length;i++)vals.push(m[1].charCodeAt(i)&31);
 var data="p"+m[2];
 for(i=0;i<data.length;i++){var d=cs.indexOf(data[i]);if(d<0)return false;vals.push(d);}
 for(i=0;i<vals.length;i++){var top=chk>>25;chk=((chk&0x1ffffff)<<5)^vals[i];
  for(j=0;j<5;j++)if((top>>j)&1)chk^=GEN[j];}
 return chk===0x2bc830a3;}
var FAUCET_SERVICE=(typeof KAT_GATEWAY!=="undefined"&&KAT_GATEWAY)?(KAT_GATEWAY.slice(-1)==="/" ? KAT_GATEWAY.slice(0,-1) : KAT_GATEWAY):"";/*faucet claim proxied by the stable gateway; ""=offline*/
if(b&&a&&s&&FAUCET_SERVICE)b.addEventListener("click",function(){var addr=a.value.trim();
if(!/^tkat1/.test(addr)||!validKatAddr(addr)){s.textContent="ADDRESS_INVALID — tkat1 testnet only, nothing sent.";return;}
s.textContent="Broadcasting…";
fetch(FAUCET_SERVICE+"/api/faucet/claim",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({address:addr})})
.then(function(r){return r.json();}).then(function(d){
if(!d.ok){var rsn=d.reason||d.error||"unknown";
s.textContent="REFUSED "+rsn+" — "+(d.detail||"no detail from gateway")+
(/^(internal|unknown)$/i.test(String(rsn))?
" — nothing sent, try again in a moment.":"");return;}
window.__katFaucet={simulation:false,txid:d.txid,height:d.height};
s.textContent="DRIP SENT txid "+d.txid+" height "+d.height+" — waiting for confirmation, balance updates here and in your wallet automatically…";
var prevBal=null,tries=0;
function pollBal(){tries++;
 fetch(FAUCET_SERVICE+"/address/"+encodeURIComponent(addr),{cache:"no-store"}).then(function(r){return r.json();})
 .then(function(bal){var bk=bal&&bal.ok&&typeof bal.balanceKat==="number"?bal.balanceKat:null;
  if(prevBal===null&&bk!==null)prevBal=bk;
  if(window.__katWallet&&window.__katWallet.refreshBalance)window.__katWallet.refreshBalance();
  if(window.__katDrawer&&window.__katDrawer.refresh)window.__katDrawer.refresh();
  if(bk!==null&&(bk>0&&tries>1||tries>=12)){s.textContent="DRIP "+(tries>=12?"SENT":"CONFIRMED")+" txid "+d.txid+" height "+d.height+" balance "+bk.toFixed(8)+" KAT ("+d.network+")"+(tries>=12?" — wallet auto-refresh keeps checking every 15s.":"");return;}
  if(tries<12)setTimeout(pollBal,tries<4?3000:8000);
 }).catch(function(){if(tries<12)setTimeout(pollBal,8000);});}
pollBal();})
.catch(function(){s.textContent="FAUCET UNREACHABLE — nothing sent.";});});
if(b&&a&&s&&!FAUCET_SERVICE)b.addEventListener("click",function(){s.textContent="FAUCET OFFLINE — gateway not connected, nothing sent.";});
window.__katMoreMenu={open:function(){return !!menu&&!menu.hidden;},
 faucetOpen:function(){return !!p&&!p.hidden;},
 toggle:function(){setMenu(!!menu&&menu.hidden);},
 close:function(){setMenu(false);closeFaucet();},devTools:true};
})();`;

/* FORGE signing workflow (TESTNET ONLY, authorized by DeWayn
   2026-12-17) — ONE reconciled contract, wallet packet v2
   (KATORDINALS WALLET psbt-packet.js is authoritative):
   prepare inscribe payload locally (65,536 B cap, SHA-256 shown)
   -> packet {version:2, chainId:'kat-testnet', sighashType:0,
   forge:{action:'inscribe',contentType,contentHash,name?,
   destination}, inputs:[{txid,vout,amountSat,address}],
   outputs:[{role:'destination'|'change',address,amountSat}],
   feeSat, nonce, expiresAt} -> window.cat kat_signPsbt approval
   in the wallet popup (exact portal origin, checksum-valid
   tkat1p only, kat1/mainnet rejected, keys never in portal)
   -> wallet returns {signedPsbtHex, txHex, txid, chainId,
   testnetOnly, sighashType} -> portal POSTs {txHex} to gateway
   /api/tx/broadcast (exact portal Origin) -> poll /tx/<txid>.
   The legacy v1 packet and {signedTxHex}/{signedTxs} returns are
   retired: they yield WALLET_NO_SIGNED_TX, nothing broadcast.
   Inscribe is a real commit/reveal: packet carries the exact
   payload (<=65,536 B base64); wallet derives the P2TR
   script-path commit address from the user's internal key +
   tapscript envelope (OP_FALSE OP_IF "ord" ...) and verifies
   sha256/reserve before the popup; portal broadcasts commit,
   polls to confirmation, then reveal packet (script-path
   signing in wallet) broadcasts + polls; INSCRIBED only after
   reveal confirmation. Etch/mint are single-tx runestone packets
   (forge.phase etch/mint, OP_RETURN dataHex + postage + etch
   0.001 KAT pinned fee output + change; mint network fee only),
   coin selection excludes inscribed/KatRune UTXOs, exact
   vsize x rate fee, broadcast + poll + indexer read-back
   (/rune, /address/<addr>/runes). Etch is the labelled KAT
   testnet single-tx adaptation (no ord name-commitment tx).
   See FORGE-SIGNING-2026-12-17.md. */
/* Fair size-based FORGE fees: single source src/forge-fees.js,
   embedded verbatim (exports stripped) so portal and tests can
   never drift. See FORGE-FEE-MODEL-2026-12-17.md. */
const forgeFeesJs = readFileSync(join(root, 'src', 'forge-fees.js'), 'utf8')
  .replace(/^export /gm, '');
const forgeFeeUiHtml = `<div class="fg-card" id="fg-fee-ui"><h3 style="margin-top:0">FORGE fee — pay for size, like Bitcoin</h3><p class="fg-help">Locked: inscribe 0.05 KAT/KB service fee + network Katoshi/vB; etch 0.001 KAT flat + network; mint network fee only. Plus 330 Katoshi postage. Display unit: 1 KAT = 100,000,000 Katoshi. Bigger file pays more. Testnet KAT has no USD price. Priority tiers are live estimates from the actual mempool (projected-block cutoff fee rates, floored at the node relay minimum) — never invented. Custom is your own bid.</p><div class="fg-radios" role="radiogroup" aria-label="Fee rate tier"><label><input type="radio" name="fg-fee-tier" value="economy" checked> <span id="fg-tier-economy">Economy — loading live estimate…</span></label><label><input type="radio" name="fg-fee-tier" value="normal"> <span id="fg-tier-normal">Normal — loading live estimate…</span></label><label><input type="radio" name="fg-fee-tier" value="fast"> <span id="fg-tier-fast">Fast — loading live estimate…</span></label><div class="fg-help" id="fg-fee-live-note">Live fee estimate: loading from gateway mempool…</div><label><input type="radio" name="fg-fee-tier" value="custom"> Custom <input type="number" id="fg-fee-custom" min="0.1" max="1000" step="0.1" value="1" aria-label="Custom fee rate in Katoshi per virtual byte"> Katoshi/vB</label></div><div class="out" id="fg-fee-est" aria-live="polite">Prepare an inscription or etch above to see the exact vB breakdown for its size.</div></div>`;
const forgeSigningJs = `(function(){"use strict";
${coinSelectJs}
${forgeFeesJs}
var ORIGINS=["https://8ie8ieengine.xyz","https://rtbnxh.github.io"];
var CAP=65536,GENESIS="00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878";
var POSTAGE=330;
var pending=null,state={stage:"IDLE"};
/* Order lifecycle: prepare() replaces the pending order
 * wholesale (commit:null). A funded commit makes the order a live
 * recovery (reveal-only) UNTIL its reveal is known confirmed,
 * at which point the finalize paths set pending.resolved=true
 * (broadcastRevealAndFinalize / commitResolutionDone).
 * recoveryInfo() ignores a resolved order, so a completed
 * publish never blocks or swallows the next one in the same
 * page session (2026-12-26 second-publish defect). */
/* In-flight reveal broadcast, keyed by reveal txid: the same
 * reveal is never broadcast twice concurrently, but a CHAINED
 * flow (logo declaration prepared inside the parent flow's
 * finalize) carries a different txid and must not be mistaken
 * for a duplicate — a boolean flag here stalled the chained
 * declaration at COMMIT_CONFIRMED forever. */
var broadcastRevealTxidInFlight=null;
function outEl(){return document.getElementById?document.getElementById("fg-out"):null;}
function render(lines){var el=outEl();if(el)el.textContent=lines.join("\\n");}
function setStage(stage,lines){state={stage:stage,lines:lines};render(lines);try{renderFlowCard();}catch(e){}return state;}

/* ---- persistent FORGE progress card (DeWayn 2026-12-26) ----
 * One card stays on screen from the first tap to the final
 * confirmation for EVERY forge flow (inscribe / etch / mint;
 * KATLAS claims, builds and domain publishes ride the same
 * engine, and the card is a fixed overlay, so it is visible in
 * every tab). Plain-words steps on the card face; the technical
 * stage lines stay in the fg-out expert log. Hiding is manual
 * and any stage change brings the card back. On page load,
 * restoreRecovery re-stages the flow, so the card reappears
 * where the work left off (watcher already running when the
 * reveal was pre-signed). */
var flowKind=null,flowPhase=null,flowCardHiddenFor=null,lastCardSteps=null;
function flowStepsFor(kind){
if(kind==="rune")return ["Approve in your wallet","Sent — waiting for it to confirm","Done — confirmed on the testnet"];
return ["Approve in your wallet","First part sent — waiting for it to confirm","Second part — finishing up","Done — confirmed on the testnet"];}
function flowCardModel(){
var st=state&&state.stage;
if(!st||st==="IDLE"||st==="RECOVERY_ABANDONED")return null;
var kind=flowKind||(pending&&pending.kind==="rune-etch"||pending&&pending.kind==="rune-mint"?"rune":"inscribe");
var rune=kind==="rune";
var steps=flowStepsFor(kind),active=-1,doneUpto=-1,detail="",err=false;
var lines=(state.lines||[]).filter(Boolean);
if(st==="PREPARED"){active=0;detail="Ready when you are — the wallet asks for your approval first.";}
else if(st==="VERIFYING_GATEWAY"){active=0;detail="Checking the testnet gateway before anything is signed…";}
else if(st==="WALLET_APPROVAL_PENDING"){
if(!rune&&flowPhase==="reveal"){active=2;doneUpto=0;detail="Approve the second part in your wallet — after this, everything else is automatic. No more prompts after the wait.";}
else{active=0;detail=rune?"Approve in your wallet to send it.":"Approve in your wallet — step 1 of 2. The second approval comes right after, before anything is sent.";}}
else if(st==="BROADCAST_PENDING"){
if(!rune&&flowPhase==="wait-reveal"){active=2;doneUpto=1;detail="Sending the second part…";}
else if(!rune&&flowPhase==="wait-commit"){active=1;doneUpto=0;detail="Sending the first part…";}
else{active=1;doneUpto=0;detail="Sending…";}}
else if(st==="CONFIRMATION_PENDING"){
if(!rune&&flowPhase==="wait-reveal"){active=2;doneUpto=1;detail="Second part sent — waiting for it to confirm…";}
else if(!rune&&flowPhase==="wait-commit"){active=1;doneUpto=0;detail="First part sent — waiting for it to confirm…";}
else{active=1;doneUpto=0;detail="Sent — waiting for it to confirm…";}}
else if(st==="COMMIT_CONFIRMED"){active=2;doneUpto=1;detail="Confirmed — finishing the second part now…";}
else if(st==="COMMIT_UNCONFIRMED_REVEAL_PENDING"){active=1;doneUpto=0;
detail=(pending&&pending.signedReveal)
?"First part sent — waiting for it to confirm… The second part is already approved and finishes by itself. You can leave and come back — this card picks up where it left off."
:"First part sent — waiting for it to confirm… Once it confirms, one more approval finishes the second part.";}
else if(st==="RECOVERY_COMMIT_FUNDED"){active=1;doneUpto=0;
detail=(pending&&pending.signedReveal)
?"Welcome back — still working. Waiting for the first part to confirm; the second part is already approved and finishes by itself."
:"Welcome back — the first part is already paid for. Finish the second part to complete it (tiny network fee only — you will NOT be charged the main fee again).";}
else if(st==="REVEAL_BROADCAST_UNCONFIRMED"){active=2;doneUpto=1;detail="Second part sent — still waiting for it to confirm…";}
else if(st==="INSCRIBED_CONFIRMED"||st.indexOf("ETCH_CONFIRMED")===0||st.indexOf("MINT_CONFIRMED")===0){
doneUpto=steps.length-1;detail="Done — confirmed on the testnet.";}
else if(st.indexOf("LOGO_")===0){doneUpto=steps.length-1;detail=lines[0]||"Done — confirmed on the testnet.";}
else{err=true;detail=lines.slice(0,2).join(" ");}
var model={stage:st,title:(pending&&pending.title)||"FORGE",
steps:steps,active:active,doneUpto:doneUpto,detail:detail,err:err,
txid:(pending&&pending.commit)?pending.commit.txid:null,
inscription:(pending&&pending.reveal)?pending.reveal.inscriptionId:null,
done:doneUpto===steps.length-1,
needsTap:((st==="RECOVERY_COMMIT_FUNDED"||st==="COMMIT_UNCONFIRMED_REVEAL_PENDING")&&!(pending&&pending.signedReveal))};
if(!err)lastCardSteps={steps:steps,active:active,doneUpto:doneUpto};
else if(lastCardSteps){model.steps=lastCardSteps.steps;model.active=lastCardSteps.active;model.doneUpto=lastCardSteps.doneUpto;}
return model;}
function flowCardEl(){
if(typeof document==="undefined"||!document.body)return null;
var c=document.getElementById("fg-flow-card");
if(c)return c;
var style=document.createElement("style");
style.textContent="#fg-flow-card{position:fixed;left:8px;right:8px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:8500;background:rgba(8,3,4,.98);border:1px solid #ffb3b8;border-radius:14px;padding:12px 14px;color:#fff5f5;box-shadow:0 18px 50px rgba(0,0,0,.7);max-height:46vh;overflow-y:auto}"
+"#fg-flow-card .fgfc-head{display:flex;justify-content:space-between;align-items:center;gap:8px}"
+"#fg-flow-card .fgfc-head b{font-size:15px}"
+"#fg-flow-card button{min-height:40px;padding:6px 12px;border-radius:10px;border:1px solid #6d2a31;background:#1c070a;color:#fff}"
+"#fg-flow-card ol{list-style:none;margin:10px 0;padding:0}"
+"#fg-flow-card li{display:flex;gap:9px;align-items:flex-start;padding:4px 0;font-size:14px;color:#c9a3a8}"
+"#fg-flow-card li.done{color:#ffd7da}"
+"#fg-flow-card li.active{color:#fff;font-weight:700}"
+"#fg-flow-card .fgfc-ic{flex:0 0 20px;text-align:center}"
+"#fg-flow-card .fgfc-spin{display:inline-block;width:13px;height:13px;border:2px solid #6d2a31;border-top-color:#ffb3b8;border-radius:50%;animation:fgfcspin 0.9s linear infinite;vertical-align:-2px}"
+"@keyframes fgfcspin{to{transform:rotate(360deg)}}"
+"#fg-flow-card .fgfc-detail{font-size:13.5px;line-height:1.45}"
+"#fg-flow-card .fgfc-meta{font-size:12px;color:#c9a3a8;margin-top:6px;overflow-wrap:anywhere}"
+"#fg-flow-card.err{border-color:#ff5964}";
document.head.appendChild(style);
c=document.createElement("div");c.id="fg-flow-card";c.setAttribute("role","status");
/* built with createElement only — the portal bans innerHTML */
var hd=document.createElement("div");hd.className="fgfc-head";
var tt=document.createElement("b");tt.id="fgfc-title";tt.textContent="FORGE";
var sp2=document.createElement("span");
var ab=document.createElement("button");ab.type="button";ab.id="fgfc-action";ab.hidden=true;
var hb=document.createElement("button");hb.type="button";hb.id="fgfc-hide";hb.textContent="Hide";
sp2.appendChild(ab);sp2.appendChild(hb);
hd.appendChild(tt);hd.appendChild(sp2);
var ol0=document.createElement("ol");ol0.id="fgfc-steps";
var dt0=document.createElement("div");dt0.className="fgfc-detail";dt0.id="fgfc-detail";
var mt0=document.createElement("div");mt0.className="fgfc-meta";mt0.id="fgfc-meta";
c.appendChild(hd);c.appendChild(ol0);c.appendChild(dt0);c.appendChild(mt0);
document.body.appendChild(c);
c.querySelector("#fgfc-hide").addEventListener("click",function(){flowCardHiddenFor=state.stage;c.hidden=true;});
c.querySelector("#fgfc-action").addEventListener("click",function(){
var a=c.querySelector("#fgfc-action");
if(a.getAttribute("data-act")==="close"){flowCardHiddenFor=state.stage;c.hidden=true;return;}
signAndBroadcast({});});
return c;}
function renderFlowCard(){
var model=flowCardModel();
if(!model){var old=document.getElementById&&document.getElementById("fg-flow-card");if(old)old.hidden=true;return;}
var c=flowCardEl();
if(!c){if(typeof document!=="undefined"&&document.readyState==="loading"
&&document.addEventListener)document.addEventListener("DOMContentLoaded",function(){renderFlowCard();});
return;}
if(flowCardHiddenFor!==model.stage)c.hidden=false;
c.className=model.err?"err":"";
c.querySelector("#fgfc-title").textContent=(model.err?"Needs attention — ":model.done?"Done — ":"In progress — ")+model.title;
var ol=c.querySelector("#fgfc-steps");ol.textContent="";
model.steps.forEach(function(label,i){
var li=document.createElement("li");
if(i<=model.doneUpto)li.className="done";
else if(i===model.active)li.className="active";
var ic=document.createElement("span");ic.className="fgfc-ic";
if(i<=model.doneUpto)ic.textContent="✓";
else if(i===model.active){var sp=document.createElement("span");sp.className="fgfc-spin";ic.appendChild(sp);}
else ic.textContent="•";
li.appendChild(ic);
var tx=document.createElement("span");tx.textContent=label;li.appendChild(tx);
ol.appendChild(li);});
c.querySelector("#fgfc-detail").textContent=model.detail;
c.querySelector("#fgfc-meta").textContent=model.inscription
?("Inscription: "+model.inscription)
:(model.txid?("First part: "+model.txid):"");
var a=c.querySelector("#fgfc-action");
if(model.err||model.done){a.hidden=false;a.textContent="Close";a.setAttribute("data-act","close");}
else if(model.needsTap){a.hidden=false;a.textContent="Finish the second part";a.setAttribute("data-act","resume");}
else a.hidden=true;}
function fail(code,detail){var e=new Error(code);e.code=code;e.detail=detail||"";return e;}
function isTkat(a){return typeof a==="string"&&/^tkat1p[ac-hj-np-z02-9]{58}$/.test(a);}
function gateway(){try{if(typeof KAT_GATEWAY==="undefined"||!KAT_GATEWAY)return null;
var u=new URL(KAT_GATEWAY);if(u.protocol!=="https:"||/^(localhost|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|\\[?::1)/.test(u.hostname))return null;
return KAT_GATEWAY.replace(/\\/$/,"");}catch(e){return null;}}
function nonce(){var a=new Uint8Array(16);crypto.getRandomValues(a);
return Array.from(a,function(b){return b.toString(16).padStart(2,"0");}).join("");}
function sha256Hex(bytes){return crypto.subtle.digest("SHA-256",bytes).then(function(d){
return Array.from(new Uint8Array(d),function(b){return b.toString(16).padStart(2,"0");}).join("");});}
function b64(bytes){var s="";for(var i=0;i<bytes.length;i+=32768)
s+=String.fromCharCode.apply(null,bytes.subarray(i,i+32768));return btoa(s);}
function getJson(url){return fetch(url,{signal:AbortSignal.timeout(10000),credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"})
.then(function(r){return r.json().catch(function(){return null;}).then(function(d){return{status:r.status,data:d};});});}
/* Funded-commit recovery (DeWayn 2026-12-25): once a commit is
   broadcast, the session is saved locally (payload + commit
   outpoint only, NO keys) so refresh/retry can only REVEAL —
   never pay the domain/size fee again. Cleared on reveal confirm
   or explicit abandon. */
var RECOVERY_KEY="kat_forge_recovery_v1";
function saveRecovery(){try{if(!pending||!pending.commit||!pending.payloadBytes)return;
localStorage.setItem(RECOVERY_KEY,JSON.stringify({v:2,kind:pending.kind,
contentType:pending.contentType,title:pending.title,
payloadBase64:b64(pending.payloadBytes),payloadSha256:pending.payloadSha256,
extraServiceFeeSat:pending.extraServiceFeeSat||0,
metadataBase64:pending.metadataBytes?b64(pending.metadataBytes):null,
metadataSha256:pending.metadataSha256||null,
signedReveal:pending.signedReveal||null,
commit:pending.commit,ts:Date.now()}));}catch(e){}}
function clearRecovery(){stopBundledWatcher();try{localStorage.removeItem(RECOVERY_KEY);}catch(e){}}
function readRecovery(){try{var r=JSON.parse(localStorage.getItem(RECOVERY_KEY)||"null");
if(!r||(r.v!==1&&r.v!==2)||!r.commit||!/^[0-9a-f]{64}$/.test(r.commit.txid||"")
||!isTkat(r.commit.address||"")||!(r.commit.amountSat>=330))return null;
if(r.signedReveal){var sr=r.signedReveal;
if(!sr||typeof sr.txHex!=="string"||!/^[0-9a-fA-F]+$/.test(sr.txHex)
||sr.txHex.length%2!==0||!/^[0-9a-f]{64}$/.test(sr.txid||"")
||sr.inscriptionId!==sr.txid+"i0")r.signedReveal=null;}
return r;}catch(e){return null;}}
function unb64(t){var bin=atob(t||""),out=new Uint8Array(bin.length);
for(var i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;}
/* Bundled-flow watcher: while a pre-signed reveal waits on
 * its commit, poll the commit every 20s; the moment it
 * confirms, resume signAndBroadcast, whose resume branch
 * broadcasts the stored reveal with NO new wallet prompt.
 * Started by the fresh bundled flow (when its own poll window
 * ends first) and by restoreRecovery (navigate-away-and-return).
 * One watcher max; it stops itself whenever the recovery
 * record clears or the signed reveal is gone. */
var bundledWatch=null,bundledWatchBusy=false;
function startBundledWatcher(){
if(bundledWatch)return;
if(!pending||!pending.commit||!pending.signedReveal)return;
bundledWatch=setInterval(tickBundledWatcher,20000);
tickBundledWatcher();}
function stopBundledWatcher(){if(bundledWatch){clearInterval(bundledWatch);bundledWatch=null;}}
function tickBundledWatcher(){
if(!pending||!pending.commit||!pending.signedReveal){stopBundledWatcher();return;}
if(bundledWatchBusy)return;bundledWatchBusy=true;
var gw=gateway();if(!gw){bundledWatchBusy=false;return;}
var txid=pending.commit.txid;
getJson(gw+"/tx/"+txid).then(function(res){
var tx=res.data&&res.data.tx;
bundledWatchBusy=false;
if(!pending||!pending.commit||pending.commit.txid!==txid||!pending.signedReveal)return;
if(res.status===200&&tx&&tx.confirmations>=1){
stopBundledWatcher();
setStage("COMMIT_CONFIRMED",["FIRST PART CONFIRMED on KAT testnet — finishing the second part now",
"Commit txid: "+txid,
"Second part was approved up front — sending it now, no wallet prompt needed."]);
signAndBroadcast({});}
}).catch(function(){bundledWatchBusy=false;});}
function restoreRecovery(){if(pending&&pending.commit&&!pending.resolved)return pending;
var r=readRecovery();if(!r)return null;
try{var bytes=unb64(r.payloadBase64);
if(!bytes.length||bytes.length>CAP)return null;
pending={kind:r.kind||"inscribe-text",contentType:r.contentType||"application/json",
payloadBytes:bytes,payloadSha256:r.payloadSha256,params:null,
title:r.title||"inscription",metadataBytes:r.metadataBase64?unb64(r.metadataBase64):null,
metadataSha256:r.metadataSha256,extraServiceFeeSat:r.extraServiceFeeSat||0,
signedReveal:r.signedReveal||null,
logoOf:null,logoQueue:null,logoRole:null,commit:r.commit};
setStage("RECOVERY_COMMIT_FUNDED",
[r.signedReveal
?"STILL WORKING — the first part is paid for and the second part is already approved; it finishes automatically once the first part confirms."
:"RETRY REVEAL ONLY — a funded commit already exists for "+pending.title,
"Commit: "+r.commit.txid+":"+r.commit.vout+" · "+r.commit.amountSat+" Katoshi reserve",
"Protocol/size fees were already paid in that commit. Reveal pays tiny network fee only.",
"Do NOT publish/prepare again (double charge). Use RETRY REVEAL, or explicitly abandon the funded commit."]);
if(r.signedReveal)startBundledWatcher();
showSignButton();
var restoredTxid=r.commit.txid;
Promise.resolve().then(function(){return findCommitResolution();})
.then(function(done){if(done&&pending&&pending.commit
&&pending.commit.txid===restoredTxid)commitResolutionDone(done);})
.catch(function(){});
return pending;}catch(e){return null;}}
function recoveryInfo(){var p=(pending&&pending.commit&&!pending.resolved)?pending:restoreRecovery();
if(!p||!p.commit)return null;
return{title:p.title,commit:p.commit,extraServiceFeeSat:p.extraServiceFeeSat||0,
payloadBytes:p.payloadBytes?p.payloadBytes.length:0};}
function abandonRecovery(){var info=recoveryInfo();clearRecovery();
if(pending&&pending.commit)pending=null;
setStage("RECOVERY_ABANDONED",
["Funded-commit recovery abandoned by you"+(info?" for "+info.title:"")+".",
info?"Commit "+info.commit.txid+" reserve ("+info.commit.amountSat+" Katoshi) stays at the commit address; fees already paid are NOT refunded and the website/inscription will not publish from this record.":"Nothing was abandoned.",
"A fresh publish will pay the full fee again."]);
showSignButton();return info;}
function adoptCommit(commit){if(!pending||pending.commit||!commit
||!/^[0-9a-f]{64}$/.test(commit.txid||"")||!isTkat(commit.address||"")
||!(commit.amountSat>=330)||!Number.isInteger(commit.vout))
throw fail("ADOPT_COMMIT_INVALID","funded commit record failed validation — nothing adopted, nothing signed");
pending.commit={txid:commit.txid,vout:commit.vout,amountSat:commit.amountSat,
address:commit.address,feeRate:commit.feeRate||1,
feeRecipient:commit.feeRecipient||ETCH_FEE_ADDR};
saveRecovery();showSignButton();return pending.commit;}
/* Spent-commit resolution (2026-12-26): a funded commit whose reveal
   already confirmed MUST never be signed against again. The node
   rejects a second reveal with -25 inputs-missingorspent, and until
   now the portal showed only a generic BROADCAST_REJECTED while the
   inscription was already live (DeWayn's 55,765 B publish: commit
   6fc23ee3 confirmed h2623, reveal 707aa53f confirmed h2624 as
   inscription #513, recovery record never cleared because the
   confirm poll died with the page session). Before ANY reveal
   signature on a restored/resumed commit, re-read the chain: if the
   commit output is spent, find the spending tx and check whether it
   inscribed THIS payload (size + SHA-256 match). */
function commitResolutionDone(done){if(!done||!done.spent||!done.inscription
||!pending||!pending.commit)return false;
if(done.inscription.size!==pending.payloadBytes.length
||done.inscription.sha256!==pending.payloadSha256)return false;
clearRecovery();pending.resolved=true;
pending.reveal={txid:done.spendTxid,inscriptionId:done.inscription.id};
setStage("INSCRIBED_CONFIRMED",
["INSCRIBED — this order already completed on KAT testnet",
"Found on-chain: the funded commit was already spent by its reveal. No new signature and no new charge were needed.",
"Inscription ID: "+done.inscription.id,
"Inscription #: "+(done.inscription.number===undefined?"UNKNOWN":done.inscription.number),
"Reveal txid: "+done.spendTxid,
"Commit txid: "+pending.commit.txid,
"Height: "+(done.inscription.height===null||done.inscription.height===undefined?"UNKNOWN":done.inscription.height),
"Payload: "+pending.payloadBytes.length.toLocaleString()+" bytes · "+pending.contentType+" · SHA-256 "+pending.payloadSha256]);
showSignButton();return true;}
function findCommitResolution(){var c=pending&&pending.commit;
if(!c)return Promise.resolve(null);
var gw=gateway();if(!gw)return Promise.resolve(null);
return getJson(gw+"/tx/"+c.txid).then(function(res){
var tx=res.data&&res.data.tx;
if(!(res.status===200&&tx)||!Array.isArray(tx.vout))return null;
var out=tx.vout.filter(function(o){return o.n===c.vout;})[0];
if(!out||!out.spent)return null;
return getJson(gw+"/address/"+encodeURIComponent(c.address))
.then(function(ares){var act=ares.data&&ares.data.activity;
var spend=Array.isArray(act)?act.filter(function(a){
return a&&a.sentSat>0&&/^[0-9a-f]{64}$/.test(a.txid||"");})[0]:null;
if(!spend)return{spent:true,spendTxid:null,inscription:null};
return getJson(gw+"/inscription/"+spend.txid+"i0")
.then(function(ires){return{spent:true,spendTxid:spend.txid,
inscription:(ires.data&&ires.data.inscription)||null};})
.catch(function(){return{spent:true,spendTxid:spend.txid,
inscription:null};});})
.catch(function(){return{spent:true,spendTxid:null,
inscription:null};});}).catch(function(){return null;});}
/* Named failure reasons: a bare FORGE_FAILED hid the real cause
   (2026-12-25: Caddy 64KB body limit -> 413 without CORS ->
   browser fetch TypeError). Always surface phase + original text. */
function classifyForgeError(e,phase){
var msg=String((e&&e.message)||e||"unknown error").slice(0,240);
var code=(e&&e.code)||(/^[A-Z][A-Z0-9_]{2,60}$/.test(msg)?msg:null);
var detail=(e&&e.detail)||"";
if(!code){
if(/USER_REJECTED|rejected|denied|cancel/i.test(msg))code="SIGN_REJECTED_BY_USER";
else if(e&&e.name==="AbortError"||/timed? ?out|abort/i.test(msg))
code=(phase?phase.toUpperCase()+"_":"")+"GATEWAY_TIMEOUT";
else if(/failed to fetch|network|load failed|fetch/i.test(msg))
code=(phase?phase.toUpperCase()+"_":"")+"BROADCAST_UNREACHABLE";
else code=(phase?phase.toUpperCase()+"_":"")+"FORGE_ERROR";
detail=msg+(phase==="reveal"?" — reveal broadcast may not have reached the gateway (large reveal txs need the gateway body limit above the tx size). Commit stays funded; RETRY REVEAL ONLY, no new domain/size charge.":"");}
return{code:code,detail:detail};}
function cleanContentType(ct){var base=String(ct||"").split(";")[0].trim().toLowerCase();
return /^[\\w.+-]+\\/[\\w.+-]+$/.test(base)&&base.length<=64?base:"application/octet-stream";}
function cleanName(t){var s=String(t||"").replace(/[^\\x20-\\x7e]/g,"").replace(/[<>"'\`\\\\]/g,"").trim().slice(0,64);
return s||null;}
/* Rune etch/mint (testnet, single-tx etch — no ord name-commitment
   tx; indexer-enforced uniqueness, name yours only once confirmed
   + read back). Runestone encoder mirrors src/runestone.js and the
   wallet forge-runes.js byte-for-byte (ord field order, Mint tag
   repeated per value, pointer=1 postage output); wallet re-derives
   and rejects any mismatch before the popup. Etch service fee is
   the wallet-pinned 0.001 KAT recipient, never gateway-supplied. */
var ETCH_FEE_ADDR="tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj";
var U128_MAX=(1n<<128n)-1n;
function leb(n){var out=[];n=BigInt(n);do{var b=Number(n&127n);n>>=7n;
if(n>0n)b|=128;out.push(b);}while(n>0n);return out;}
function parseRuneName(name){
if(typeof name!=="string"||!/^[A-Z](\\u2022?[A-Z])*$/.test(name))
throw fail("RUNE_BAD_NAME","rune name: A-Z letters with \\u2022 spacers between letters only");
var letters=name.replace(/\\u2022/g,"");
if(letters.length>28)throw fail("RUNE_BAD_NAME","rune name over 28 letters");
var spacers=0,li=-1,value=0n,i;
for(i=0;i<name.length;i++){if(name[i]==="\\u2022")spacers|=1<<li;else li++;}
for(i=0;i<letters.length;i++){if(i>0)value+=1n;
value=value*26n+BigInt(letters.charCodeAt(i)-65);}
if(value>=6402364363415443603228541259936211926n)
throw fail("RUNE_NAME_RESERVED","reserved rune names are protocol-allocated, not etched");
return{letters:letters,spacers:spacers,value:value};}
function amtStr(v,code){if(v===null||v===undefined||v==="")return null;
var s=String(v).trim();
if(!/^(0|[1-9][0-9]*)$/.test(s)||BigInt(s)>U128_MAX)
throw fail(code,"amount must be a decimal string fitting u128: "+s);
return s;}
function normalizeEtch(p){p=p||{};
var raw=String(p.name||"").trim().toUpperCase().replace(/\\s+/g,"\\u2022");
var parsed=parseRuneName(raw),out={name:parsed.spacers?raw:parsed.letters};
if(p.divisibility!==null&&p.divisibility!==undefined&&p.divisibility!==""){
var d=Number(p.divisibility);
if(!Number.isInteger(d)||d<0||d>38)
throw fail("RUNE_BAD_DIVISIBILITY","divisibility must be an integer 0-38");
out.divisibility=d;}
if(p.symbol!==null&&p.symbol!==undefined&&String(p.symbol).trim()!==""){
var sym=String(p.symbol).trim(),chars=Array.from(sym);
if(chars.length!==1||chars[0].codePointAt(0)<0x21||chars[0].codePointAt(0)===0x7f)
throw fail("RUNE_BAD_SYMBOL","symbol must be exactly one printable character");
out.symbol=sym;}
var premine=amtStr(p.premine,"RUNE_BAD_PREMINE");
if(premine&&premine!=="0")out.premine=premine;
var t=p.terms||p,terms={},any=false;
["cap","amount","heightStart","heightEnd","offsetStart","offsetEnd"]
.forEach(function(k){var v=amtStr(t[k],"RUNE_BAD_TERMS");
if(v!==null){terms[k]=v;any=true;}});
if(p.mintable===false)any=false;
if(any){
if(terms.cap==="0"||terms.amount==="0")
throw fail("RUNE_BAD_TERMS","mint cap and amount must be over 0");
if((terms.cap&&!terms.amount)||(terms.amount&&!terms.cap))
throw fail("RUNE_BAD_TERMS","mintable etch needs both cap and amount");
if(terms.offsetStart&&terms.offsetEnd
&&BigInt(terms.offsetStart)>=BigInt(terms.offsetEnd))
throw fail("RUNE_BAD_TERMS","offset window start must be before end");
if(terms.heightStart&&terms.heightEnd
&&BigInt(terms.heightStart)>=BigInt(terms.heightEnd))
throw fail("RUNE_BAD_TERMS","height window start must be before end");
out.terms=terms;}
if(p.turbo===true)out.turbo=true;
var supply=BigInt(out.premine||"0")
+(out.terms?BigInt(out.terms.cap||"0")*BigInt(out.terms.amount||"0"):0n);
if(supply>U128_MAX)throw fail("RUNE_SUPPLY_OVERFLOW","premine + cap x amount exceeds u128");
if(supply===0n)throw fail("RUNE_BAD_ETCH","etch of nothing: set a premine or mint terms");
out._parsed=parsed;return out;}
function parseRuneIdStr(s){var m=/^([0-9]+):([0-9]+)$/.exec(String(s||"").trim());
if(!m||(m[1].length>1&&m[1][0]==="0")||(m[2].length>1&&m[2][0]==="0"))
return null;
var block=Number(m[1]),tx=Number(m[2]);
if(!Number.isSafeInteger(block)||block<1||tx>4294967295)return null;
return{block:block,tx:tx,text:block+":"+tx};}
function runestoneHex(etch,runeId){var ints=[],f=function(tag,v){
if(v!==null&&v!==undefined)ints.push(BigInt(tag),BigInt(v));};
if(etch){var p=etch._parsed||parseRuneName(etch.name);
f(2,1|(etch.terms?2:0)|(etch.turbo?4:0));f(4,p.value);
f(1,etch.divisibility);if(p.spacers)f(3,p.spacers);
f(5,etch.symbol?etch.symbol.codePointAt(0):null);f(6,etch.premine);
if(etch.terms){f(10,etch.terms.amount);f(8,etch.terms.cap);
f(12,etch.terms.heightStart);f(14,etch.terms.heightEnd);
f(16,etch.terms.offsetStart);f(18,etch.terms.offsetEnd);}}
else{var id=parseRuneIdStr(runeId);
if(!id)throw fail("RUNE_BAD_ID","rune id must be block:tx with block over 0");
ints.push(20n,BigInt(id.block),20n,BigInt(id.tx));}
f(22,1);
var payload=[];ints.forEach(function(n){payload.push.apply(payload,leb(n));});
var push=payload.length<76?[payload.length]
:payload.length<=255?[0x4c,payload.length]
:[0x4d,payload.length&255,payload.length>>8];
return [0x6a,0x5d].concat(push,payload)
.map(function(b){return b.toString(16).padStart(2,"0");}).join("");}
function runeVsize(inputCount,outputs){
var vl=function(n){return n<0xfd?1:n<=0xffff?3:5;};
var nonWit=4+vl(inputCount)+inputCount*41+vl(outputs.length)+4;
outputs.forEach(function(o){var sl=o.role==="opreturn"?o.dataHex.length/2:34;
nonWit+=8+vl(sl)+sl;});
return Math.ceil((nonWit*4+2+inputCount*66)/4);}
function buildRunePacket(account,utxos,feeRate,now,protectedSet){
var isEtch=pending.kind==="rune-etch",p=pending.params;
var dataHex=isEtch?pending.runestoneHex:runestoneHex(null,p.runeId);
var base=[{role:"opreturn",amountSat:0,dataHex:dataHex},
{role:"destination",address:account,amountSat:POSTAGE}];
if(isEtch)base.push({role:"forge-fee",address:ETCH_FEE_ADDR,
amountSat:FORGE_ETCH_SERVICE_SAT});
var outSum=base.reduce(function(s,o){return s+o.amountSat;},0);
var sel=katSelectCoins(utxos||[],{targetSat:outSum,excludeKeys:protectedSet,
feeSatFor:function(n,withChange){return Math.ceil(runeVsize(n,
withChange?base.concat([{role:"change"}]):base)*feeRate-1e-9);}});
if(!sel.ok)throw fail(sel.code==="DESCENDANT_LIMIT"?"DESCENDANT_LIMIT":
"INSUFFICIENT_TESTNET_FUNDS",sel.code==="DESCENDANT_LIMIT"?sel.detail:
"spendable (inscribed/KatRune UTXOs excluded) "+sel.spendableSat+" Katoshi, need "
+(isEtch?"0.001 KAT etch service fee + ":"")+POSTAGE+" Katoshi postage + network fee at "
+feeRate+" Katoshi/vB — nothing signed");
var inputs=sel.inputs,chosen={outputs:sel.withChange?base.concat(
[{role:"change",address:account,amountSat:sel.change}]):base,
feeSat:sel.feeSat};
var forge=isEtch?{action:"etch",phase:"etch",name:p.name}
:{action:"mint",phase:"mint",runeId:p.runeId};
if(isEtch){["divisibility","symbol","premine","terms","turbo"]
.forEach(function(k){if(p[k]!==undefined)forge[k]=p[k];});
forge.serviceFeeSat=FORGE_ETCH_SERVICE_SAT;
forge.serviceFeeRecipient=ETCH_FEE_ADDR;}
forge.destination=account;forge.postageSat=POSTAGE;
forge.feeRateSatPerVb=feeRate;
return{version:2,chainId:"kat-testnet",forge:forge,sighashType:0,
inputs:inputs.map(function(u){return{txid:u.txid,vout:u.vout,
amountSat:u.valueSat,address:account};}),
outputs:chosen.outputs,feeSat:chosen.feeSat,
nonce:nonce(),expiresAt:now+300000};}
/* Exact reveal vsize, mirroring the wallet envelope accounting
   (forge-inscription.js): script = key+CHECKSIG+OP_FALSE OP_IF
   "ord" tag1 content-type OP_0 body chunks(<=520) OP_ENDIF;
   witness = sig+script+control block. Wallet re-derives and
   rejects any reserve/fee mismatch before the approval popup. */
function pushOver(n){return n===0?1:n<76?1:n<=255?2:3;}
function scriptLen(n,ct,metaLen){var len=33+1+2+4+2+pushOver(ct.length)+ct.length+1+1,left=n,ml=metaLen||0;
while(ml>0){var mc=Math.min(520,ml);len+=1+pushOver(mc)+mc;ml-=mc;}
while(left>0){var c=Math.min(520,left);len+=pushOver(c)+c;left-=c;}return len;}
function revealVsize(n,ct,change,metaLen){var sl=scriptLen(n,ct,metaLen);
var wit=1+65+(sl<253?1:sl<=65535?3:5)+sl+34;
var stripped=4+1+41+1+(change?2:1)*43+4;
return Math.ceil((stripped*4+2+wit)/4);}
function prepare(spec){
var funded=recoveryInfo();
if(funded)return Promise.reject(fail("COMMIT_ALREADY_FUNDED_REVEAL_PENDING",
"a funded commit already exists for "+funded.title+" ("+funded.commit.txid+"). Fresh prepare/publish is blocked to prevent a double charge — RETRY REVEAL ONLY (tiny network fee), or explicitly abandon the funded commit first."));
if(!spec||["inscribe-text","inscribe-file","audio-svg","rune-etch","rune-mint"].indexOf(spec.kind)<0)
return Promise.reject(fail("FORGE_KIND_UNSUPPORTED","etch/mint/inscribe only; nothing prepared"));
if(spec.kind==="rune-etch"||spec.kind==="rune-mint"){
try{var isEtch=spec.kind==="rune-etch",params,hex=null;
if(isEtch){params=normalizeEtch(spec.params||{});hex=runestoneHex(params);}
else{var runeIn=String((spec.params&&spec.params.rune)||"").trim();
if(!runeIn)throw fail("PAYLOAD_EMPTY","enter a rune id (block:tx) or name to mint");
var idIn=parseRuneIdStr(runeIn);
params={rune:runeIn,runeId:idIn?idIn.text:null};
if(idIn)hex=runestoneHex(null,idIn.text);}
if(isEtch&&spec.logo&&spec.logo.payloadBytes&&spec.logo.payloadBytes.length>CAP)
throw fail("PAYLOAD_TOO_LARGE","logo payload exceeds cap 65,536; nothing prepared");
pending={kind:spec.kind,contentType:"application/json",payloadBytes:null,
payloadSha256:null,params:params,runestoneHex:hex,logo:isEtch?(spec.logo||null):null,
title:spec.title||spec.kind,commit:null};
var rlines=["PREPARED (testnet only — not signed, not broadcast)",
"Kind: "+pending.kind+" · "+pending.title];
if(isEtch){rlines.push("KatRune: "+params.name
+(params.symbol?" · symbol "+params.symbol:"")
+" · divisibility "+(params.divisibility||0)
+" · premine "+(params.premine||"0")
+(params.terms?" · mint cap "+params.terms.cap+" x amount "+params.terms.amount
+(params.terms.offsetStart||params.terms.offsetEnd
?" · offset window ["+(params.terms.offsetStart||"0")+", "
+(params.terms.offsetEnd||"open")+")":""):" · not mintable"),
"Runestone: "+hex,
"Single-tx etch (KAT testnet adaptation, no name-commitment tx): the name is only yours once the etch confirms and the indexer reads it back — first confirmed etch wins.");
if(pending.logo)rlines.push("With Logo ("+pending.logo.mode+"): payload "+
 pending.logo.payloadBytes.length.toLocaleString()+" bytes / cap 65,536 \u00b7 "+
 pending.logo.contentType+" \u2014 after the etch confirms, FORGE inscribes the logo declaration by you (etcher) in this same flow: text = JSON rune-logo inscription; file = file inscription with tag-5 rune-logo metadata (built-in web wallet) or file + JSON declaration inscription (extension). Each logo inscription pays the normal inscribe fee 0.05 KAT/KB + network and needs its own wallet approval. Gateway links the logo to the rune everywhere once it confirms; nothing is claimed linked before read-back.");
try{rlines.push.apply(rlines,forgeFeeLines(
forgeEstimateEtch(params.name,selectedFeeRate())));}
catch(e){rlines.push("FORGE fee: UNKNOWN — live mempool estimate not loaded yet; signing refreshes it and fails closed if unavailable.");}}
else rlines.push("KatRune: "+params.rune+(params.runeId?"":" (name resolved via gateway /rune lookup at signing; mint window + terms checked before any wallet request)"),
hex?"Runestone: "+hex:"Runestone built after lookup resolves the rune id.",
"Mint fee: network fee only (exact vsize x rate) + "+POSTAGE+" Katoshi postage to yourself. No service fee.");
rlines.push("Next: connect KATORDINALS extension (tkat1p), request signature. Keys stay in wallet; approve in popup only.");
setStage("PREPARED",rlines);showSignButton();showFeeEstimate();
return Promise.resolve(pending);
}catch(e){return Promise.reject(e);}}
var bytes=spec.payloadBytes;
if(!(bytes instanceof Uint8Array)||bytes.length===0)
return Promise.reject(fail("PAYLOAD_EMPTY","nothing to etch/inscribe"));
if(bytes.length>CAP)return Promise.reject(fail("PAYLOAD_TOO_LARGE",
bytes.length+" bytes exceeds the 65,536-byte KAT cap — nothing prepared, nothing signed"));
var metaBytes=spec.metadataBytes instanceof Uint8Array?spec.metadataBytes:null;
if(metaBytes&&(!metaBytes.length||metaBytes.length>1024))
return Promise.reject(fail("PAYLOAD_TOO_LARGE","tag-5 metadata must be 1-1024 bytes; nothing prepared"));
if([0,800000000,100000000].indexOf(spec.extraServiceFeeSat||0)<0)
return Promise.reject(fail("EXTRA_FEE_UNSUPPORTED","extra service fee must be 0, exactly 8 KAT domain site fee, or exactly 1 KAT KATLAS claim fee; nothing prepared"));
return Promise.all([sha256Hex(bytes),metaBytes?sha256Hex(metaBytes):Promise.resolve(null)])
.then(function(hs){var hash=hs[0];
pending={kind:spec.kind,contentType:cleanContentType(spec.contentType),
payloadBytes:bytes,payloadSha256:hash,params:spec.params||null,title:spec.title||spec.kind,
metadataBytes:metaBytes,metadataSha256:hs[1],
extraServiceFeeSat:[0,800000000,100000000].indexOf(spec.extraServiceFeeSat||0)>=0?(spec.extraServiceFeeSat||0):-1,
logoOf:spec.logoOf||null,logoQueue:spec.logoQueue||null,
logoRole:spec.logoRole||null,commit:null};
var lines=["PREPARED (testnet only — not signed, not broadcast)",
"Kind: "+pending.kind+(pending.title!==pending.kind?" · "+pending.title:""),
"Payload: "+bytes.length.toLocaleString()+" bytes (cap 65,536) · "+pending.contentType,
"SHA-256: "+hash].concat(pending.extraServiceFeeSat===800000000?["Domain site fee: 8 KAT (800,000,000 Katoshi) to FORGE fee recipient "+ETCH_FEE_ADDR+" \u2014 separate from inscription size fee below. Testnet, no value."]:pending.extraServiceFeeSat===100000000?["KATLAS claim fee: 1 KAT (100,000,000 Katoshi) to FORGE fee recipient "+ETCH_FEE_ADDR+" \u2014 separate from inscription size fee below. Testnet, no value."]:[]);
try{lines.push.apply(lines,forgeFeeLines(
forgeEstimateInscribe(bytes.length,selectedFeeRate()))
.concat(forgeTierLines(bytes.length),
["Exact commit reserve at selected rate: "+reserveSat(selectedFeeRate())
+" Katoshi (wallet-verified reveal vsize "+revealVsize(bytes.length,pending.contentType,false,metaBytes?metaBytes.length:0)
+" vB; estimate above may differ by a few Katoshi)."]));}
catch(e){lines.push.apply(lines,forgeTierLines(bytes.length)
.concat(["FORGE fee: UNKNOWN — live mempool estimate not loaded yet; signing refreshes it and fails closed if unavailable."]));}
refreshFeeTiers();
lines.push("Commit/reveal: wallet derives the commit address from your key + exact payload, you approve commit, it confirms, then you approve the reveal that puts the payload on-chain. Not inscribed until the reveal confirms.",
"Next: connect KATORDINALS extension (tkat1p), request signature. Keys stay in wallet; approve in popup only.");
setStage("PREPARED",lines);showSignButton();showFeeEstimate();return pending;});}
function showSignButton(){var el=outEl();if(!el||!el.parentNode||!document.createElement)return;
var btn=document.getElementById("fg-sign-btn");
if(!btn){btn=document.createElement("button");btn.id="fg-sign-btn";btn.type="button";
btn.className="fg-next";btn.addEventListener("click",function(){signAndBroadcast();});
el.parentNode.insertBefore(btn,el.nextSibling);}
btn.textContent=pending&&pending.commit&&!pending.resolved
?"RETRY REVEAL ONLY — tiny network fee, no new domain/size charge" 
:"Request wallet signature — KAT testnet (tkat1p only)";btn.hidden=false;}
var feeSel={tier:"economy",custom:1};
function renderLiveTiers(note){try{FORGE_FEE_TIERS.forEach(function(t){
var el=document.getElementById("fg-tier-"+t.id);if(el)el.textContent=
t.label+" "+(t.satPerVb===null?"UNKNOWN":t.satPerVb+" Katoshi/vB")+
" (~"+t.targetBlocks+" block"+(t.targetBlocks>1?"s":"")+")";});
var n=document.getElementById("fg-fee-live-note");
if(n&&note)n.textContent=note;}catch(e){}}
function refreshFeeTiers(){var gw=gateway();if(!gw)return Promise.resolve(false);
return getJson(gw+"/api/mempool").then(function(res){
var fe=res.data&&res.data.feeEstimate;
if(res.status===200&&fe&&forgeSetLiveFeeTiers(fe.tiers)){
renderLiveTiers("Live fee estimate from anchor mempool: "+
fe.basis.txCount+" unconfirmed tx, "+fe.basis.totalVsize+
" vB. "+fe.note);showFeeEstimate();return true;}
renderLiveTiers("Live fee estimate UNKNOWN — gateway gave no estimate; nothing invented. Custom bid still available.");
return false;}).catch(function(){
renderLiveTiers("Live fee estimate UNKNOWN — gateway unreachable; nothing invented.");
return false;});}
try{refreshFeeTiers();setInterval(refreshFeeTiers,15000);}catch(e){}
function feeSelection(){var rate;try{rate=selectedFeeRate(
forgeTierRate(feeSel.tier,feeSel.custom));}catch(e){rate=null;}
return{tier:feeSel.tier,custom:feeSel.custom,rate:rate};}
function setFeeTier(tier,custom){feeSel={tier:tier,
custom:custom===undefined?feeSel.custom:custom};
try{var radios=document.querySelectorAll?
document.querySelectorAll('input[name="fg-fee-tier"]'):[];
for(var i=0;i<radios.length;i++)radios[i].checked=radios[i].value===tier;
var c=document.getElementById("fg-fee-custom");
if(c&&custom!==undefined)c.value=custom;}catch(e){}
showFeeEstimate();return feeSelection();}
function forgeMeta(phase,account,feeRate,feeRecipient){
var forge={action:"inscribe",phase:phase,contentType:pending.contentType,
contentHash:pending.payloadSha256,destination:account,
payloadBase64:b64(pending.payloadBytes),payloadBytes:pending.payloadBytes.length,
postageSat:POSTAGE,feeRateSatPerVb:feeRate,
serviceFeeSat:forgeServiceFeeSat(pending.payloadBytes.length)+(pending.extraServiceFeeSat||0),
extraServiceFeeSat:pending.extraServiceFeeSat||0,
serviceFeeRecipient:feeRecipient||null};
if(pending.metadataBytes){forge.metadataBase64=b64(pending.metadataBytes);
forge.metadataBytes=pending.metadataBytes.length;
forge.metadataHash=pending.metadataSha256;}
if(pending.logoOf)forge.logoRune=pending.logoOf.rune;
var name=cleanName(pending.title);if(name)forge.name=name;return forge;}
function reserveSat(feeRate){return POSTAGE+Math.ceil(
revealVsize(pending.payloadBytes.length,pending.contentType,false,
pending.metadataBytes?pending.metadataBytes.length:0)*feeRate);}
function selectedFeeRate(){
try{var r=document.querySelector?document.querySelector('input[name="fg-fee-tier"]:checked'):null;
if(r){var custom=document.getElementById("fg-fee-custom");
return forgeTierRate(r.value,custom?custom.value:undefined);}}catch(e){
if(e&&e.code)throw e;}
return forgeTierRate(feeSel.tier,feeSel.custom);}
function showFeeEstimate(){try{var el=document.getElementById("fg-fee-est");
if(!el||!pending)return;
if(pending.kind==="rune-etch"&&pending.params)
el.textContent=forgeFeeLines(forgeEstimateEtch(pending.params.name,selectedFeeRate())).join("\\n");
else if(pending.kind==="rune-mint")
el.textContent="Mint fee: network fee only — exact vsize x "
+selectedFeeRate()+" Katoshi/vB + "+POSTAGE+" Katoshi postage to yourself. No service fee.";
else el.textContent=forgeFeeLines(forgeEstimateInscribe(pending.payloadBytes.length,selectedFeeRate())).join("\\n")
+"\\nExact packet reserve uses the wallet-verified reveal vsize for this content type.";
}catch(e){var el2=document.getElementById("fg-fee-est");
if(el2)el2.textContent=(e&&e.code?e.code:"FEE_RATE_INVALID")+" — fix the fee rate; nothing signed.";}}
function buildCommitPacket(account,utxos,feeRate,now,feeRecipient){
if(pending.kind==="rune-etch"||pending.kind==="rune-mint")
throw fail("FORGE_KIND_UNSUPPORTED","rune etch/mint use buildRunePacket, not the inscribe commit packet");
feeRecipient=feeRecipient||ETCH_FEE_ADDR;
if(feeRecipient!==ETCH_FEE_ADDR)throw fail("FORGE_FEE_RECIPIENT_MISMATCH",
"gateway FORGE fee recipient does not match the wallet-pinned recipient — fees cannot be redirected, nothing signed");
var serviceFee=forgeServiceFeeSat(pending.payloadBytes.length)+(pending.extraServiceFeeSat||0);
var reserve=reserveSat(feeRate);
var sel=katSelectCoins(utxos||[],{targetSat:reserve+serviceFee,
foldDust:true,exactNoChange:false,
feeSatFor:function(n){return Math.ceil(Math.ceil(10.5+57.5*n+43*3)*feeRate);}});
if(!sel.ok){var feeSat=sel.eligibleCount?Math.ceil(Math.ceil(
10.5+57.5*sel.eligibleCount+43*3)*feeRate):0;
throw fail(sel.code==="DESCENDANT_LIMIT"?"DESCENDANT_LIMIT":
"INSUFFICIENT_TESTNET_FUNDS",sel.code==="DESCENDANT_LIMIT"?sel.detail:
"spendable "+sel.spendableSat+" Katoshi, need "+(reserve+serviceFee+feeSat)+" ("+reserve+" commit reserve + "+serviceFee+" FORGE fees (0.05 KAT/KB"+(pending.extraServiceFeeSat===800000000?" + 8 KAT domain site fee":pending.extraServiceFeeSat===100000000?" + 1 KAT KATLAS claim fee":"")+") + "+feeSat+" network fee) — nothing signed");}
var inputs=sel.inputs,inSum=sel.inSum,feeSat=sel.feeSat;
var outputs=[{role:"commit",amountSat:reserve},
{role:"forge-fee",address:feeRecipient,amountSat:serviceFee}];
var change=inSum-reserve-serviceFee-feeSat;
if(change>=330)outputs.push({role:"change",address:account,amountSat:change});
else feeSat=inSum-reserve-serviceFee;
if(feeSat>1000000)throw fail("FEE_TOO_HIGH","fee "+feeSat+" Katoshi exceeds the wallet FORGE cap — nothing signed");
return{version:2,chainId:"kat-testnet",forge:forgeMeta("commit",account,feeRate,feeRecipient),
sighashType:0,
inputs:inputs.map(function(u){return{txid:u.txid,vout:u.vout,amountSat:u.valueSat,address:account};}),
outputs:outputs,feeSat:feeSat,nonce:nonce(),expiresAt:now+300000};}
function buildRevealPacket(account,now){
var c=pending.commit;
var metaLen=pending.metadataBytes?pending.metadataBytes.length:0;
var vsizeNC=revealVsize(pending.payloadBytes.length,pending.contentType,false,metaLen);
var vsizeCh=revealVsize(pending.payloadBytes.length,pending.contentType,true,metaLen);
var feeExact=Math.ceil(vsizeNC*c.feeRate),change=c.amountSat-POSTAGE-feeExact;
var outputs=[{role:"destination",address:account,amountSat:POSTAGE}],feeSat;
if(change>=330){feeSat=Math.ceil(vsizeCh*c.feeRate);
change=c.amountSat-POSTAGE-feeSat;
if(change<330)throw fail("REVEAL_RESERVE_SHORT","commit reserve cannot cover postage + reveal fee + change — nothing signed");
outputs.push({role:"change",address:account,amountSat:change});}
else feeSat=c.amountSat-POSTAGE;/* dust slack folds into fee (wallet-checked) */
if(feeSat<=0||feeSat>1000000)throw fail("FEE_TOO_HIGH","reveal fee "+feeSat+" Katoshi outside wallet FORGE bounds — nothing signed");
return{version:2,chainId:"kat-testnet",forge:forgeMeta("reveal",account,c.feeRate,c.feeRecipient),
sighashType:0,
inputs:[{txid:c.txid,vout:c.vout,amountSat:c.amountSat,address:c.address}],
outputs:outputs,feeSat:feeSat,nonce:nonce(),expiresAt:now+300000};}
function poll(txid,opts,label){opts=opts||{};var interval=opts.intervalMs||15000,
max=opts.maxTries||40,gw=gateway(),tries=0;
function once(){tries++;return getJson(gw+"/tx/"+txid).then(function(res){
var tx=res.data&&res.data.tx;
if(res.status===200&&tx&&tx.confirmations>=1)return{confirmed:true,tx:tx};
if(tries>=max)return{confirmed:false,tx:tx||null};
setStage("CONFIRMATION_PENDING",["BROADCAST "+label+" to KAT testnet — waiting for confirmation",
"Txid: "+txid,
"Status: "+(tx?"in mempool, 0 confirmations":"not seen by gateway yet"),
"Check "+tries+"/"+max+" — polling every "+Math.round(interval/1000)+"s",
label==="reveal"?"Not inscribed until the reveal confirms."
:label==="commit"?"Not inscribed — reveal still to come."
:"Not "+(label==="etch"?"etched":"minted")+" until it confirms and the indexer reads it back."]);
return new Promise(function(r){setTimeout(r,interval);}).then(once);})
.catch(function(){if(tries>=max)return{confirmed:false,tx:null};
return new Promise(function(r){setTimeout(r,interval);}).then(once);});}
return once();}
function checkWalletTx(r,phase){
if(r&&r.status==="PENDING_USER_CONFIRMATION")
throw fail("SIGNING_PENDING_IN_WALLET",
"approve in the wallet; it must return the signed txHex to this page — portal broadcast nothing");
if(!r||typeof r.txHex!=="string")
throw fail("WALLET_NO_SIGNED_TX","wallet returned no txHex — nothing broadcast");
if((r.chainId&&r.chainId!=="kat-testnet")||r.testnetOnly===false
||r.phase!==phase||!isTkat(r.commitAddress||"")
||!/^[0-9a-fA-F]+$/.test(r.txHex)||r.txHex.length%2!==0
||r.txHex.length<120||r.txHex.length>262144
||!/^[0-9a-f]{64}$/.test(r.txid||""))
throw fail("WALLET_BAD_SIGNED_TX","signed "+phase+" tx failed shape/chain/phase validation — nothing broadcast");
if(phase==="commit"&&(r.commitTxid!==r.txid
||!Number.isInteger(r.commitVout)||r.commitVout<0
||!Number.isSafeInteger(r.commitAmountSat)||r.commitAmountSat<330))
throw fail("WALLET_BAD_SIGNED_TX","wallet commit result missing commit outpoint — nothing broadcast");
if(phase==="reveal"&&r.inscriptionId!==r.txid+"i0")
throw fail("WALLET_BAD_SIGNED_TX","wallet reveal inscription id does not bind its txid — nothing broadcast");
return r;}
function broadcast(gw,r,phase){
try{if(!window.KatGatewayFailover)throw new Error("Buy/broadcast blocked: gateway cross-check layer not loaded.");KatGatewayFailover.assertCanBuyBroadcast(window.__katGatewayFailover);}catch(e){return Promise.reject(e);}
flowPhase=phase==="commit"?"wait-commit":phase==="reveal"?"wait-reveal":"wait-single";
setStage("BROADCAST_PENDING",["Wallet signed "+phase+" — broadcasting to KAT testnet via gateway…"]);
return fetch(gw+"/api/tx/broadcast",{method:"POST",
headers:{"Content-Type":"application/json"},credentials:"omit",referrerPolicy:"no-referrer",
signal:AbortSignal.timeout(20000),body:JSON.stringify({txHex:r.txHex.toLowerCase()})})
.then(function(res){return res.json().catch(function(){return null;})
.then(function(d){if(res.status!==200||!d||d.ok!==true||!/^[0-9a-f]{64}$/.test(d.txid||""))
throw fail("BROADCAST_REJECTED","gateway/node refused "+phase+": "
+((d&&(d.reason||d.error))||("HTTP "+res.status))
+(d&&d.nodeMessage&&d.nodeMessage!==d.reason?" ["+d.nodeMessage+"]":"")
+(d&&d.rpcCode!==undefined&&d.rpcCode!==null?" (node code "+d.rpcCode+")":"")
+(d&&d.detail?" — "+d.detail:""));
if(d.txid!==r.txid)throw fail("BROADCAST_TXID_MISMATCH",
"gateway txid does not match wallet-signed "+phase+" txid");
return d.txid;});});}
function checkWalletRuneTx(r,phase,packet){
if(r&&r.status==="PENDING_USER_CONFIRMATION")
throw fail("SIGNING_PENDING_IN_WALLET",
"approve in the wallet; it must return the signed txHex to this page — portal broadcast nothing");
if(!r||typeof r.txHex!=="string")
throw fail("WALLET_NO_SIGNED_TX","wallet returned no txHex — nothing broadcast");
if((r.chainId&&r.chainId!=="kat-testnet")||r.testnetOnly===false
||r.phase!==phase||!/^[0-9a-fA-F]+$/.test(r.txHex)||r.txHex.length%2!==0
||r.txHex.length<120||r.txHex.length>262144
||!/^[0-9a-f]{64}$/.test(r.txid||"")
||(r.runestoneScriptHex&&r.runestoneScriptHex!==packet.outputs[0].dataHex)
||(r.destination&&r.destination!==packet.forge.destination)
||(phase==="etch"&&r.serviceFeeSat!==undefined
&&r.serviceFeeSat!==FORGE_ETCH_SERVICE_SAT))
throw fail("WALLET_BAD_SIGNED_TX","signed "+phase+" tx failed shape/chain/phase/runestone validation — nothing broadcast");
return r;}
function runeTermsLine(rune){
if(!rune)return "Terms: UNKNOWN";
var t=rune.terms;
if(!t)return "Terms: none (not mintable) · supply "+(rune.supply||"UNKNOWN");
return "Terms: amount "+t.amount+" · cap "+t.cap+" · mints "+rune.mints
+" · mint window ["+(t.mintStart===null?"open":t.mintStart)+", "
+(t.mintEnd===null?"open":t.mintEnd)+") · mintable: "
+(t.mintable?"YES":"NO");}
function runeReadBack(gw,account,lookup,phase,txid,tx,triesLeft){
return Promise.all([
getJson(gw+"/rune/"+encodeURIComponent(lookup)).catch(function(){return{status:0,data:null};}),
getJson(gw+"/address/"+encodeURIComponent(account)+"/runes").catch(function(){return{status:0,data:null};})
]).then(function(rs){
var rune=rs[0].data&&rs[0].data.rune;
var balances=rs[1].data&&Array.isArray(rs[1].data.runeBalances)
?rs[1].data.runeBalances:null;
if((!rune||balances===null)&&triesLeft>0)
return new Promise(function(r){setTimeout(r,3000);}).then(function(){
return runeReadBack(gw,account,lookup,phase,txid,tx,triesLeft-1);});
var head=phase==="etch"?"ETCHED — etch confirmed on KAT testnet"
:"MINTED — mint confirmed on KAT testnet";
var lines=[head,phase+" txid: "+txid,
"Height: "+(tx.height===null||tx.height===undefined?"UNKNOWN":tx.height)
+" · Confirmations: "+tx.confirmations];
if(rune)lines.push("Indexer rune: "+(rune.spacedName||rune.name)
+" ("+rune.id+") · supply "+rune.supply+" · mints "+rune.mints,
runeTermsLine(rune));
else lines.push("Indexer read-back: UNKNOWN — /rune lookup did not return the rune (gateway indexer route unavailable or not yet synced). The tx is confirmed; the rune claim above rests on the tx, not the indexer.");
if(balances){var mine=rune?balances.filter(function(b){return b.id===rune.id;}):balances;
lines.push(mine.length?"Your rune balance ("+account+"): "
+mine.map(function(b){return (b.spacedName||b.name||b.id)+" "
+(b.displayAmount!==undefined?b.displayAmount:b.amount)
+(b.symbol?" "+b.symbol:"")+" ("+b.id+")";}).join(" · ")
:"Your rune balance: none indexed for this rune yet (UNKNOWN until indexer sync).");}
else lines.push("Your rune balance: UNKNOWN — /address/<addr>/runes unavailable on this gateway.");
lines.push("Destination: "+account+" (testnet — no real funds)");
setStage(rune?(phase==="etch"?"ETCH_CONFIRMED":"MINT_CONFIRMED")
:(phase==="etch"?"ETCH_CONFIRMED_INDEXER_UNKNOWN":"MINT_CONFIRMED_INDEXER_UNKNOWN"),
lines);return state;});}
/* With Logo chain (etcher-created declaration, gateway-linked):
   text logo = one JSON {kind:"rune-logo",rune,logoText} inscription;
   file logo + built-in web wallet = file inscription carrying the
   declaration in tag-5 metadata; file logo + extension = file
   inscription then a JSON {kind:"rune-logo",rune,inscriptionId}
   declaration inscription (extension signer has no tag-5 yet).
   Every step is its own approve->sign->broadcast->confirm; the
   logo is claimed linked only after gateway /rune read-back shows
   logoInscriptionId. Third-party declarations never link. */
function logoJobs(name,logo,mode){
var decl=new TextEncoder().encode(JSON.stringify(
{kind:"rune-logo",rune:name}));
if(logo.mode==="text")return[{role:"logo-text",kind:"inscribe-text",
contentType:"application/json",payloadBytes:logo.payloadBytes,
title:"KatRune logo "+name}];
if(mode==="web")return[{role:"logo-file-tag5",kind:"inscribe-file",
contentType:logo.contentType,payloadBytes:logo.payloadBytes,
metadataBytes:decl,title:logo.title||("KatRune logo "+name)}];
return[{role:"logo-file",kind:"inscribe-file",
contentType:logo.contentType,payloadBytes:logo.payloadBytes,
title:logo.title||("KatRune logo "+name)},
{role:"logo-decl",declFor:name,title:"KatRune logo declaration "+name}];}
function prepareLogoJob(job,logoOf,queue){
var spec={kind:job.kind||"inscribe-text",
contentType:job.contentType||"application/json",
payloadBytes:job.payloadBytes,metadataBytes:job.metadataBytes||null,
title:job.title,logoOf:logoOf,logoQueue:queue,logoRole:job.role};
return prepare(spec);}
function startLogoChain(etchTxid,account,mode,opts){
var name=pending.params.name,logo=pending.logo;
var jobs=logoJobs(name,logo,mode);
var logoOf={rune:name,etchTxid:etchTxid,mode:logo.mode,
contentType:logo.contentType,title:logo.title||"",
bytes:logo.payloadBytes.length,
text:logo.mode==="text"?logo.logoText||"":""};
setStage("LOGO_INSCRIBE_PENDING",["ETCH CONFIRMED — now inscribing the logo declaration by you (etcher)",
"KatRune: "+name+" · etch txid: "+etchTxid,
"Logo steps: "+jobs.map(function(j){return j.role;}).join(" -> ")
+" · each step: approve in wallet, commit confirms, approve reveal",
"Logo is NOT linked until the gateway /rune read-back shows it."]);
return prepareLogoJob(jobs[0],logoOf,jobs.slice(1))
.then(function(){return signAndBroadcast(opts);});}
function logoReadBack(gw,logoOf,inscriptionId,triesLeft){
var lookup=logoOf.rune.replace(/\u2022/g,"");
return getJson(gw+"/rune/"+encodeURIComponent(lookup))
.then(function(res){
var rune=res.data&&res.data.rune;
var linked=rune&&(rune.logoInscriptionId===inscriptionId
||(rune.logo&&rune.logo.inscriptionId===inscriptionId));
if(!linked&&triesLeft>0)
return new Promise(function(r){setTimeout(r,3000);}).then(function(){
return logoReadBack(gw,logoOf,inscriptionId,triesLeft-1);});
if(linked&&window.__katPreview)window.__katPreview.rememberLogo(
logoOf.rune,{mode:logoOf.mode,contentType:logoOf.contentType,
bytes:logoOf.bytes,title:logoOf.title,text:logoOf.text,
inscriptionId:inscriptionId});
var lines=[linked?"LOGO LINKED — gateway indexer shows the logo on the rune"
:"LOGO INSCRIBED — gateway link read-back PENDING (UNKNOWN, not failed)",
"KatRune: "+(rune?(rune.spacedName||rune.name)+" ("+rune.id+")":logoOf.rune),
"Logo inscription ID: "+inscriptionId,
"Etch txid: "+(logoOf.etchTxid||"UNKNOWN"),
linked?"logoInscriptionId read back from /rune/"+lookup
+" — lists, detail, portfolio and balances now render this logo."
:"/rune/"+lookup+" did not show logoInscriptionId yet (indexer lag or gateway without logo linking). The declaration inscription is confirmed on-chain; check the KATRUNES tab shortly. Nothing invented."];
setStage(linked?"LOGO_LINKED_CONFIRMED":"LOGO_INSCRIBED_LINK_PENDING",lines);
return state;})
.catch(function(){
setStage("LOGO_INSCRIBED_LINK_PENDING",
["LOGO INSCRIBED — gateway link read-back unavailable (UNKNOWN)",
"KatRune: "+logoOf.rune,"Logo inscription ID: "+inscriptionId,
"Check the KATRUNES tab once the gateway answers."]);
return state;});}
function signAndBroadcast(opts){opts=opts||{};var broadcastTxid=null,forgePhase=null;
if(opts.feeTier!==undefined||opts.customSatPerVb!==undefined)
setFeeTier(opts.feeTier||feeSel.tier,opts.customSatPerVb);
function stageErr(e){flowPhase="error";var cls=classifyForgeError(e,forgePhase),code=cls.code;
if(pending&&pending.commit)saveRecovery();
setStage(code,[code+(cls.detail?" — "+cls.detail:""),
broadcastTxid?"Txid: "+broadcastTxid:"Nothing was broadcast.",
pending&&pending.commit&&code!=="INSCRIBED_CONFIRMED"
?"Commit is funded ("+pending.commit.txid+":"+pending.commit.vout+"); reveal can be retried from this page — not inscribed yet.":"",
pending&&pending.logoOf?"Logo for "+pending.logoOf.rune+" is NOT linked yet (etch txid "+(pending.logoOf.etchTxid||"UNKNOWN")+").":""].filter(Boolean));
showSignButton();return state;}
if(!pending)return Promise.resolve(stageErr(fail("NOT_PREPARED","prepare an inscription, etch or mint first")));
/* A completed order (pending.resolved) is never signed
 * against again: return its own confirmed state untouched —
 * the stage/lines ARE the named outcome (INSCRIBED_CONFIRMED
 * + inscription id), with zero wallet calls and zero
 * broadcasts. (2026-12-26 second-publish defect: pending kept
 * its commit after INSCRIBED_CONFIRMED, recoveryInfo() stayed
 * truthy all session, and every later publish silently
 * diverted into the finished order's resume path — the new
 * publish was never prepared, signed or broadcast.) */
if(pending.resolved)return Promise.resolve(state);
try{selectedFeeRate();}catch(e){if(!e||e.code!=="FEE_ESTIMATE_UNAVAILABLE")return Promise.resolve(stageErr(e));}
var origin=window.location&&window.location.origin;
if(ORIGINS.indexOf(origin)<0)return Promise.resolve(stageErr(fail("ORIGIN_REJECTED",
"signing only from https://8ie8ieengine.xyz or https://rtbnxh.github.io — fail closed")));
var wallet=window.__katWallet,account=wallet&&wallet.account?wallet.account():null,
mode=wallet&&wallet.mode?wallet.mode():null;
if(typeof account==="string"&&account.indexOf("kat1")===0)
return Promise.resolve(stageErr(fail("MAINNET_REJECTED","kat1 mainnet address — portal is tkat1p testnet only")));
if((mode!=="extension"&&mode!=="web")||typeof account!=="string")
return Promise.resolve(stageErr(fail("WALLET_NOT_CONNECTED",
"connect the KATORDINALS extension or built-in web wallet with a tkat1p testnet account first — no request sent")));
if(!isTkat(account))
return Promise.resolve(stageErr(fail("WALLET_ADDRESS_NOT_TAPROOT",
"FORGE v2 needs a tkat1p Taproot account — no request sent")));
var ps=[window.cat,window.katordinals].filter(Boolean);
if(mode==="extension"&&ps.some(function(p){return !(p.isKatordinalsWallet===true&&typeof p.request==="function");}))
return Promise.resolve(stageErr(fail("SPOOFED_PROVIDER","window.cat failed verification — fail closed")));
var provider=mode==="web"
?{request:function(m,args){return window.__katWallet.requestSign(args.packet);}}
:ps[0];
if(!provider)return Promise.resolve(stageErr(fail("WALLET_UNAVAILABLE","extension not detected — no request sent")));
var gw=gateway();
if(!gw)return Promise.resolve(stageErr(fail("GATEWAY_UNAVAILABLE",
"no testnet gateway configured — not signing a tx that cannot broadcast")));
setStage("VERIFYING_GATEWAY",["Verifying testnet gateway identity before signing…"]);
/* Shared reveal tail: broadcast an already-signed reveal
 * (fresh from the wallet, or the pre-signed one stored by the
 * bundled flow / recovery), poll, finalize. Used by
 * revealFlow, the bundled fresh path and the resume path. */
function broadcastRevealAndFinalize(r){
if(broadcastRevealTxidInFlight&&broadcastRevealTxidInFlight===r.txid)return Promise.resolve(state);
broadcastRevealTxidInFlight=r.txid;
return broadcast(gw,r,"reveal").then(function(txid){
broadcastTxid=txid;
return poll(txid,opts.poll,"reveal").then(function(res){
if(res.confirmed){clearRecovery();pending.reveal={txid:txid,inscriptionId:r.inscriptionId};pending.resolved=true;
if(pending.logoOf){var logoOf=pending.logoOf,queue=pending.logoQueue||[];
if(queue.length){var job=queue[0];
if(job.declFor)job={role:job.role,kind:"inscribe-text",
contentType:"application/json",title:job.title,
payloadBytes:new TextEncoder().encode(JSON.stringify(
{kind:"rune-logo",rune:job.declFor,inscriptionId:r.inscriptionId}))};
setStage("LOGO_DECLARATION_PENDING",
["LOGO FILE INSCRIBED — now the declaration inscription",
"Logo file inscription ID: "+r.inscriptionId,
"Approve the declaration commit/reveal next; logo links only after gateway read-back."]);
return prepareLogoJob(job,logoOf,queue.slice(1))
.then(function(){return signAndBroadcast(opts);});}
return logoReadBack(gw,logoOf,r.inscriptionId,6);}
setStage("INSCRIBED_CONFIRMED",["INSCRIBED — reveal confirmed on KAT testnet",
"Inscription ID: "+r.inscriptionId,
"Reveal txid: "+txid,
"Commit txid: "+pending.commit.txid,
"Height: "+(res.tx.height===null||res.tx.height===undefined?"UNKNOWN":res.tx.height),
"Confirmations: "+res.tx.confirmations,
"Payload: "+pending.payloadBytes.length.toLocaleString()+" bytes · "+pending.contentType+" · SHA-256 "+pending.payloadSha256,
"Destination: "+account+" (testnet — no real funds)"]);return state;}
setStage("REVEAL_BROADCAST_UNCONFIRMED",
["REVEAL BROADCAST — not yet confirmed after polling (UNKNOWN, not failed, NOT inscribed yet)",
"Reveal txid: "+txid,"Expected inscription ID once confirmed: "+r.inscriptionId,
"Check it in the Explorer tab. Nothing is claimed inscribed until it confirms."]);
return state;});}).then(function(v){if(broadcastRevealTxidInFlight===r.txid)broadcastRevealTxidInFlight=null;return v;},
function(e){if(broadcastRevealTxidInFlight===r.txid)broadcastRevealTxidInFlight=null;throw e;});}
function revealFlow(){forgePhase="reveal";flowPhase="reveal";
var packet=buildRevealPacket(account,Date.now());
setStage("WALLET_APPROVAL_PENDING",
["REVEAL SIGNING REQUEST — approve in the wallet only",
"Kind: "+pending.kind+" · "+pending.payloadBytes.length.toLocaleString()+" bytes · SHA-256 "+pending.payloadSha256,
"Commit: "+pending.commit.txid+":"+pending.commit.vout+" · "+pending.commit.amountSat+" Katoshi at "+pending.commit.address,
"Reveal puts the payload on-chain (tapscript envelope); inscription id is reveal txid + i0, only once confirmed.",
"Chain: kat:testnet · Origin: "+origin,
"Postage: "+POSTAGE+" Katoshi to "+account+" · Reveal fee: "+packet.feeSat+" Katoshi",
"Expires: "+new Date(packet.expiresAt).toISOString()]);
return provider.request("kat_signPsbt",{packet:packet}).then(function(r){
checkWalletTx(r,"reveal");
if(r.commitAddress!==pending.commit.address)
throw fail("WALLET_BAD_SIGNED_TX","reveal commit address does not match funded commit — nothing broadcast");
return broadcastRevealAndFinalize(r);});}
function runeFlow(feeRate){
var isEtch=pending.kind==="rune-etch",phase=isEtch?"etch":"mint",notes=[],logoOnlyTxid=null;
var lookup=isEtch?pending.params.name.replace(/\\u2022/g,""):pending.params.rune;
return getJson(gw+"/rune/"+encodeURIComponent(lookup))
.then(function(res){
var rune=res.data&&res.data.rune,err=res.data&&res.data.error;
if(isEtch){
if(res.status===200&&rune&&pending.logo&&rune.etcher===account){
logoOnlyTxid=rune.etchingTxid;return{logoOnly:true};}
if(res.status===200&&rune)throw fail("RUNE_NAME_TAKEN",
rune.spacedName+" already etched as "+rune.id+" — first confirmed etch wins; nothing signed");
if(err!=="RUNE_NOT_FOUND")notes.push("Name-availability check unavailable on this gateway ("+(err||("HTTP "+res.status))+") — uniqueness is indexer-enforced at confirmation.");
}else{
if(res.status!==200||!rune)throw fail(err==="RUNE_NOT_FOUND"?"RUNE_NOT_FOUND":"MINT_LOOKUP_UNAVAILABLE",
err==="RUNE_NOT_FOUND"?"no rune "+lookup+" in the indexer — nothing signed"
:"gateway /rune lookup unavailable ("+(err||("HTTP "+res.status))+") — mint terms cannot be verified, nothing signed");
if(!rune.terms||rune.terms.mintable!==true)throw fail("MINT_NOT_OPEN",
(rune.spacedName||rune.name)+" ("+rune.id+") is not mintable now. "+runeTermsLine(rune)+" — nothing signed");
pending.params.runeId=rune.id;pending.runestoneHex=runestoneHex(null,rune.id);
pending.mintTerms=runeTermsLine(rune);pending.mintName=rune.spacedName||rune.name;}
return Promise.all([getJson(gw+"/address/"+encodeURIComponent(account)),
getJson(gw+"/address/"+encodeURIComponent(account)+"/runes")
.catch(function(){return{status:0,data:null};})]);})
.then(function(rs){
if(rs&&rs.logoOnly)return startLogoChain(logoOnlyTxid,account,mode,opts);
var res=rs[0];
if(res.status!==200||!res.data||!Array.isArray(res.data.utxos))
throw fail("UTXO_LOOKUP_FAILED","gateway returned no UTXO list — nothing signed");
var protectedSet={};
(res.data.inscriptions||[]).forEach(function(i){
if(i&&i.location&&i.location.txid)
protectedSet[i.location.txid+":"+i.location.vout]=1;});
var rr=rs[1].data;
if(rr&&Array.isArray(rr.runeOutpoints))rr.runeOutpoints.forEach(function(o){
protectedSet[o.txid+":"+o.vout]=1;});
else notes.push("KatRune-outpoint check unavailable on this gateway — inscribed UTXOs are still excluded from coin selection.");
var packet=buildRunePacket(account,res.data.utxos,feeRate,Date.now(),protectedSet);
var vsize=runeVsize(packet.inputs.length,packet.outputs);
setStage("WALLET_APPROVAL_PENDING",
[(isEtch?"ETCH":"MINT")+" SIGNING REQUEST — approve in the wallet only",
isEtch?"KatRune: "+pending.params.name+" · premine "+(pending.params.premine||"0")
+(pending.params.terms?" · cap "+pending.params.terms.cap+" x amount "+pending.params.terms.amount:" · not mintable")
:"KatRune: "+(pending.mintName||pending.params.rune)+" ("+pending.params.runeId+")",
isEtch?"Single-tx etch: name is only yours once confirmed + indexer read-back."
:pending.mintTerms,
"Runestone: "+packet.outputs[0].dataHex,
"Chain: kat:testnet · Origin: "+origin,
"Inputs: "+packet.inputs.length+" (inscribed/KatRune UTXOs excluded) · Postage: "+POSTAGE+" Katoshi to "+account,
isEtch?"FORGE service fee: 0.001 KAT ("+FORGE_ETCH_SERVICE_SAT+" Katoshi) to "+ETCH_FEE_ADDR
:"Service fee: none (mint is network fee only)",
isEtch&&pending.logo?"With Logo ("+pending.logo.mode+"): after etch confirms, logo declaration inscription(s) follow in this flow, each approved by you, inscribe fee 0.05 KAT/KB + network each.":"",
"Network fee: "+packet.feeSat+" Katoshi ("+vsize+" vB x "+feeRate+" Katoshi/vB, exact)"]
.concat(notes,["Expires: "+new Date(packet.expiresAt).toISOString()]));
return provider.request("kat_signPsbt",{packet:packet}).then(function(r){
checkWalletRuneTx(r,phase,packet);
return broadcast(gw,r,phase).then(function(txid){
broadcastTxid=txid;
return poll(txid,opts.poll,phase).then(function(pres){
if(!pres.confirmed){
setStage(isEtch?"ETCH_BROADCAST_UNCONFIRMED":"MINT_BROADCAST_UNCONFIRMED",
[(isEtch?"ETCH":"MINT")+" BROADCAST — not yet confirmed after polling (UNKNOWN, not failed, NOT "+(isEtch?"etched":"minted")+" yet)",
phase+" txid: "+txid,"Check it in the Explorer tab. Nothing is claimed until it confirms and the indexer reads it back.",
isEtch&&pending.logo?"Logo NOT inscribed yet — once the etch confirms, re-run this same etch+logo prepare/sign and FORGE will inscribe only the logo (you are the etcher).":""].filter(Boolean));
return state;}
return runeReadBack(gw,account,
isEtch?lookup:pending.params.runeId,phase,txid,pres.tx,2)
.then(function(st){
if(isEtch&&pending&&pending.logo)
return startLogoChain(txid,account,mode,opts);
return st;});});});});});}
return refreshFeeTiers().then(function(){return Promise.all([getJson(gw+"/status"),getJson(gw+"/block/0")]);}).then(function(rs){
var st=rs[0].data,gen=rs[1].data&&rs[1].data.block&&rs[1].data.block.hash;
if(rs[0].status!==200||!st)throw fail("GATEWAY_UNREACHABLE","status check failed — nothing signed");
if(st.chain!=="test")throw fail("CHAIN_NOT_TESTNET",
"gateway chain is "+(st.chain||"UNKNOWN")+", not test — nothing signed");
if(gen!==GENESIS)throw fail("GENESIS_UNVERIFIED",
"gateway genesis does not match the pinned KAT testnet genesis — nothing signed");
if(st.broadcast===false||st.txBroadcast===false)throw fail("BROADCAST_DISABLED",
"gateway broadcast is disabled — nothing signed");
var feeRate=selectedFeeRate();
showFeeEstimate();
if(pending.kind==="rune-etch"||pending.kind==="rune-mint")
return runeFlow(feeRate);
if(pending.commit){
/* Resume: reveal only once the funded commit is confirmed. */
return getJson(gw+"/tx/"+pending.commit.txid).then(function(res){
var tx=res.data&&res.data.tx;
if(!(res.status===200&&tx&&tx.confirmations>=1)){
setStage("COMMIT_UNCONFIRMED_REVEAL_PENDING",
["FIRST PART SENT — waiting for it to confirm (not inscribed yet)",
"Commit txid: "+pending.commit.txid,
"Commit address: "+pending.commit.address,
pending.signedReveal
?"The second part is already approved and goes out automatically the moment this confirms — keep this page open, or come back later: the progress card picks it up where it left off. Nothing more to approve, nothing more to pay."
:"Retry from this page once it confirms; the reserve stays in the commit UTXO."]);
if(pending.signedReveal)startBundledWatcher();
showSignButton();return state;}
return findCommitResolution().then(function(done){
if(done&&done.spent){
if(commitResolutionDone(done))return state;
setStage("COMMIT_ALREADY_SPENT",
["COMMIT ALREADY SPENT — the funded commit is gone, so no reveal can ever be signed against it",
"Commit: "+pending.commit.txid+":"+pending.commit.vout+" · "+pending.commit.amountSat+" Katoshi reserve",
done.spendTxid?("Spent by tx: "+done.spendTxid):"Spending tx: UNKNOWN (gateway could not read it back)",
done.inscription?("That spend inscribed a DIFFERENT payload (inscription "+done.inscription.id+") — it is not this order's reveal.")
:"That spend did not inscribe this order's payload.",
"Nothing was signed or broadcast, and no new fee was charged. Do NOT retry the reveal and do NOT publish again from this record.",
"If that spend was not yours, keep this record and report it. Otherwise use Abandon funded commit to clear the record — a fresh publish pays the full fee again."]);
showSignButton();return state;}
if(pending.signedReveal){
setStage("COMMIT_CONFIRMED",["FIRST PART CONFIRMED on KAT testnet — finishing the second part now",
"Commit txid: "+pending.commit.txid,
"Second part was approved up front — sending it now, no wallet prompt needed."]);
return broadcastRevealAndFinalize(pending.signedReveal);}
return revealFlow();});});}
return getJson(gw+"/address/"+encodeURIComponent(account)).then(function(res){
if(res.status!==200||!res.data||!Array.isArray(res.data.utxos))
throw fail("UTXO_LOOKUP_FAILED","gateway returned no UTXO list — nothing signed");
forgePhase="commit";flowPhase="commit";
var packet=buildCommitPacket(account,res.data.utxos,feeRate,Date.now(),st.forgeFeeRecipient||ETCH_FEE_ADDR);
setStage("WALLET_APPROVAL_PENDING",
["COMMIT SIGNING REQUEST — approve in the wallet only",
"Kind: "+pending.kind+" · "+pending.payloadBytes.length.toLocaleString()+" bytes · SHA-256 "+pending.payloadSha256,
"Wallet derives the commit address from your key + exact payload; popup shows it. Payload is not on-chain until the reveal confirms.",
"Chain: kat:testnet · Origin: "+origin,
"Inputs: "+packet.inputs.length+" · Commit reserve: "+packet.outputs[0].amountSat+" Katoshi (postage "+POSTAGE+" + reveal fee)",
"FORGE fees: "+packet.forge.serviceFeeSat+" Katoshi total (inscription 0.05 KAT/KB"+(packet.forge.extraServiceFeeSat?" + domain site fee 8 KAT":"")+") to "+packet.forge.serviceFeeRecipient+" \u2014 testnet, no value",
"Commit network fee: "+packet.feeSat+" Katoshi ("+feeRate+" Katoshi/vB)",
"Expires: "+new Date(packet.expiresAt).toISOString()]);
return provider.request("kat_signPsbt",{packet:packet}).then(function(r){
checkWalletTx(r,"commit");
pending.commit={txid:r.txid,vout:r.commitVout,amountSat:r.commitAmountSat,
address:r.commitAddress,feeRate:feeRate,feeRecipient:packet.forge.serviceFeeRecipient};
saveRecovery();
/* BUNDLED APPROVALS (DeWayn 2026-12-26): the reveal is fully
 * determined by the signed commit — its txid is known before
 * broadcast — so the wallet is asked for the second approval
 * NOW, back-to-back. Only after BOTH approvals does anything
 * broadcast: commit, wait for one confirmation, then the
 * pre-signed reveal goes out automatically. No second wallet
 * visit after the block wait. If the second approval does not
 * complete, nothing has been broadcast and nothing is charged:
 * the signed commit is discarded and the recovery record is
 * cleared (the rejection handler below). */
forgePhase="reveal";flowPhase="reveal";
var revealPacket;
try{revealPacket=buildRevealPacket(account,Date.now());}
catch(e2){pending.commit=null;pending.signedReveal=null;clearRecovery();
return stageErr(e2);}
setStage("WALLET_APPROVAL_PENDING",
["SECOND APPROVAL — right now, back-to-back (approval 2 of 2)",
"Kind: "+pending.kind+" · "+pending.payloadBytes.length.toLocaleString()+" bytes · SHA-256 "+pending.payloadSha256,
"Approve the second part in the wallet now. After this, everything else is automatic: the first part is sent, waits for one confirmation, and the second part goes out by itself — you will NOT be asked again after the wait.",
"Commit: "+pending.commit.txid+":"+pending.commit.vout+" · "+pending.commit.amountSat+" Katoshi at "+pending.commit.address,
"Reveal puts the payload on-chain (tapscript envelope); inscription id is reveal txid + i0, only once confirmed.",
"Chain: kat:testnet · Origin: "+origin,
"Postage: "+POSTAGE+" Katoshi to "+account+" · Reveal fee: "+revealPacket.feeSat+" Katoshi",
"Expires: "+new Date(revealPacket.expiresAt).toISOString()]);
return provider.request("kat_signPsbt",{packet:revealPacket}).then(function(r2){
checkWalletTx(r2,"reveal");
if(r2.commitAddress!==pending.commit.address)
throw fail("WALLET_BAD_SIGNED_TX","reveal commit address does not match the signed commit — nothing broadcast");
pending.signedReveal={txHex:r2.txHex,txid:r2.txid,inscriptionId:r2.inscriptionId,commitAddress:r2.commitAddress};
saveRecovery();
return broadcast(gw,r,"commit").then(function(txid){
broadcastTxid=txid;
return poll(txid,opts.poll,"commit").then(function(res){
if(!res.confirmed){
setStage("COMMIT_UNCONFIRMED_REVEAL_PENDING",
["FIRST PART SENT — waiting for it to confirm (not inscribed yet)",
"Commit txid: "+txid,"Commit address: "+r.commitAddress,
"The second part is already approved and goes out automatically the moment this confirms — keep this page open, or come back later: the progress card picks it up where it left off. Nothing more to approve, nothing more to pay."]);
startBundledWatcher();
showSignButton();return state;}
setStage("COMMIT_CONFIRMED",["FIRST PART CONFIRMED on KAT testnet — finishing the second part now",
"Commit txid: "+txid,"Commit address: "+r.commitAddress,
"Second part was approved up front — sending it now, no wallet prompt needed."]);
return broadcastRevealAndFinalize(pending.signedReveal);});});
},function(e){
/* Second approval refused/failed BEFORE any broadcast:
 * discard the signed commit, clear the recovery record —
 * nothing was sent, nothing was charged. */
pending.commit=null;pending.signedReveal=null;clearRecovery();
return stageErr(e);});});});})
.catch(stageErr);}
function field(form,name){var el=form.querySelector?form.querySelector('[name="'+name+'"]'):null;
return el?el.value:"";}
function checked(form,name){var el=form.querySelector?form.querySelector('[name="'+name+'"]'):null;
return !!(el&&el.checked);}
function specFromForm(form){
var ord=form.getAttribute("data-ordpanel"),runes=form.getAttribute("data-runespanel"),
kind=form.getAttribute("data-kind")||"";
if(ord==="text"){if(field(form,"bulk")==="bulk")
return Promise.reject(fail("BULK_NOT_SUPPORTED","single inscription only in this workflow"));
var text=field(form,"text");if(!text.trim())return Promise.reject(fail("PAYLOAD_EMPTY","enter inscription text"));
return Promise.resolve({kind:"inscribe-text",contentType:"text/plain;charset=utf-8",
payloadBytes:new TextEncoder().encode(text),title:"Ordinal text inscription"});}
if(ord==="files"||kind.indexOf("Audio SVG")===0){
var input=form.querySelector?form.querySelector('input[type="file"]'):null;
var file=input&&input.files&&input.files[0];
var isAudio=kind.indexOf("Audio SVG")===0;
var params=isAudio?{title:field(form,"title"),artist:field(form,"artist")}:null;
if(isAudio&&!params.title.trim())return Promise.reject(fail("PAYLOAD_EMPTY","session title required"));
if(!file){if(!isAudio)return Promise.reject(fail("PAYLOAD_EMPTY","choose a file"));
return Promise.resolve({kind:"audio-svg",contentType:"application/json",
payloadBytes:new TextEncoder().encode(JSON.stringify({kind:"audio-svg-session",
title:params.title,artist:params.artist})),params:params,title:params.title});}
return file.arrayBuffer().then(function(buf){return{
kind:isAudio?"audio-svg":"inscribe-file",
contentType:file.type||"application/octet-stream",
payloadBytes:new Uint8Array(buf),params:params,
title:(isAudio?params.title:file.name)||file.name};});}
if(runes==="etch"){var name=field(form,"name").trim().toUpperCase();
var logoModeEl=form.querySelector?form.querySelector('[name="logo"]:checked'):null;
var logoMode=logoModeEl?logoModeEl.value:"none";
var logoP=Promise.resolve(null);
if(logoMode==="text"){var lt=field(form,"logoText");
 if(!lt.trim())return Promise.reject(fail("PAYLOAD_EMPTY","enter logo text or pick No logo"));
 var lb=new TextEncoder().encode(JSON.stringify({kind:"rune-logo",rune:name,logoText:lt}));
 if(lb.length>CAP)return Promise.reject(fail("PAYLOAD_TOO_LARGE","logo payload "+lb.length+" bytes exceeds cap 65,536; nothing prepared"));
 logoP=Promise.resolve({mode:"text",contentType:"application/json",payloadBytes:lb,logoText:lt});}
else if(logoMode==="file"){var li=form.querySelector?form.querySelector('[name="logoFile"]'):null;
 var lf=li&&li.files&&li.files[0];
 if(!lf)return Promise.reject(fail("PAYLOAD_EMPTY","choose a logo file or pick No logo"));
 if(lf.size>CAP)return Promise.reject(fail("PAYLOAD_TOO_LARGE","logo file "+lf.size+" bytes exceeds cap 65,536; nothing prepared"));
 logoP=lf.arrayBuffer().then(function(buf){var b=new Uint8Array(buf);
  if(b.length>CAP)throw fail("PAYLOAD_TOO_LARGE","logo payload exceeds cap 65,536; nothing prepared");
  return{mode:"file",contentType:lf.type||"application/octet-stream",payloadBytes:b,title:lf.name};});}
var params={name:name,symbol:field(form,"symbol").trim(),
divisibility:field(form,"divisibility"),
premine:field(form,"premine").trim()||"0",
mintable:checked(form,"mintable"),
amount:field(form,"amount").trim(),cap:field(form,"cap").trim(),
offsetStart:field(form,"offsetStart").trim(),
offsetEnd:field(form,"offsetEnd").trim()};
return logoP.then(function(logo){
 if(logo&&window.__katPreview){var lt2="";
  if(logo.mode==="text"){try{lt2=JSON.parse(new TextDecoder()
   .decode(logo.payloadBytes)).logoText||"";}catch(e){}}
  window.__katPreview.rememberLogo(name,{mode:logo.mode,
   contentType:logo.contentType,bytes:logo.payloadBytes.length,
   title:logo.title||"",text:lt2});}
 if(logo&&typeof document!=="undefined"&&document.dispatchEvent)
  document.dispatchEvent(new CustomEvent("kat-forge-payload",{detail:
   {kind:"rune-etch-logo",rune:name,mode:logo.mode,
    contentType:logo.contentType,bytes:logo.payloadBytes.length,
    cap:CAP,payloadBytes:logo.payloadBytes}}));
 return{kind:"rune-etch",params:params,logo:logo,title:"Etch "+name};});}
if(runes==="mint"){if((Number(field(form,"repeat"))||1)!==1)
return Promise.reject(fail("REPEAT_NOT_SUPPORTED","one mint tx per approval"));
var rune=field(form,"rune").trim();if(!rune)return Promise.reject(fail("PAYLOAD_EMPTY","enter a rune"));
return Promise.resolve({kind:"rune-mint",params:{rune:rune},
title:"Mint "+rune});}
return null;}
(function(){var tx=document.getElementById("fg-logo-text"),fl=document.getElementById("fg-logo-file");
if(!tx||!fl||!tx.closest||!fl.closest)return;
var tp=tx.closest("label"),fp=fl.closest("label"),help=fp.nextElementSibling;
tx.rows=7;tx.style.cssText="width:100%;min-height:132px;box-sizing:border-box";
var pv=document.createElement("div");pv.id="fg-logo-preview";
pv.style.cssText="display:none;height:180px;background:#000;border:1px solid #333;border-radius:12px;overflow:hidden;margin:8px 0;place-items:center";
fp.parentNode.insertBefore(pv,fp.nextSibling);var objUrl=null;
function mode(){var r=document.querySelector('input[name="logo"]:checked');return r?r.value:"none";}
function show(node){pv.textContent="";if(node){pv.appendChild(node);pv.style.display="grid";}else pv.style.display="none";}
function render(){var m=mode(),v=tx.value.trim();
 if(m==="text"&&v){if(/^<(svg|!doctype|html)/i.test(v)){
   var f=document.createElement("iframe");f.setAttribute("sandbox","allow-scripts");
   f.style.cssText="width:100%;height:100%;border:0;background:#000";
   f.src=URL.createObjectURL(new Blob([v],{type:/^<svg/i.test(v)?"image/svg+xml":"text/html"}));show(f);}
  else{var d=document.createElement("div");d.textContent=v.slice(0,280);
   d.style.cssText="color:#ff5964;font:900 clamp(28px,8vw,56px) system-ui,sans-serif;text-align:center;padding:16px;overflow-wrap:anywhere";show(d);}return;}
 if(m==="file"&&fl.files&&fl.files[0]){if(objUrl)URL.revokeObjectURL(objUrl);
  objUrl=URL.createObjectURL(fl.files[0]);
  var im=document.createElement("img");im.src=objUrl;im.alt="Logo preview";
  im.style.cssText="width:100%;height:100%;object-fit:contain;display:block";show(im);return;}
 show(null);}
function sync(){var m=mode();tp.style.display=m==="text"?"":"none";
 fp.style.display=m==="file"?"":"none";
 if(help&&help.classList&&help.classList.contains("fg-help"))
  help.style.display=m==="none"?"none":"";render();}
document.querySelectorAll('input[name="logo"]').forEach(function(r){r.addEventListener("change",sync);});
tx.addEventListener("input",render);fl.addEventListener("change",render);sync();})();
var panel=document.getElementById?document.getElementById("panel-forge"):null;
if(panel&&panel.addEventListener)panel.addEventListener("submit",function(e){
var form=e.target;if(!form||!form.getAttribute)return;
var specP;try{specP=specFromForm(form);}catch(err){specP=Promise.reject(err);}
if(!specP)return;
e.preventDefault();e.stopPropagation();
specP.then(prepare).catch(function(err){
setStage(err&&err.code?err.code:"PREPARE_FAILED",
[(err&&err.code?err.code:"PREPARE_FAILED")+(err&&err.detail?" — "+err.detail:""),
"Nothing was signed or broadcast."]);});},true);
restoreRecovery();
window.__katForge={prepare:prepare,signAndBroadcast:signAndBroadcast,recovery:recoveryInfo,abandonRecovery:abandonRecovery,adoptCommit:adoptCommit,classifyError:classifyForgeError,
buildPacket:function(a,u,f,r){return buildCommitPacket(a,u,f,Date.now(),r);},
buildCommitPacket:function(a,u,f,r){return buildCommitPacket(a,u,f,Date.now(),r);},
buildRevealPacket:function(a){return buildRevealPacket(a,Date.now());},
buildRunePacket:function(a,u,f,ps){return buildRunePacket(a,u,f,Date.now(),ps);},
runestoneHex:runestoneHex,normalizeEtch:normalizeEtch,
etchFeeRecipient:ETCH_FEE_ADDR,forgeFeeRecipient:ETCH_FEE_ADDR,
revealVsize:revealVsize,reserveSat:reserveSat,
fees:{estimateInscribe:forgeEstimateInscribe,estimateEtch:forgeEstimateEtch,
tierRate:forgeTierRate,setLiveFeeTiers:forgeSetLiveFeeTiers,refreshFeeTiers:refreshFeeTiers,feeLines:forgeFeeLines,tierLines:forgeTierLines,
tiers:FORGE_FEE_TIERS,postageSat:FORGE_POSTAGE_SAT,serviceFeeSat:forgeServiceFeeSat,etchServiceSat:FORGE_ETCH_SERVICE_SAT},
feeSelection:feeSelection,setFeeTier:setFeeTier,
poll:poll,state:function(){return state;},pending:function(){return pending;},
origins:ORIGINS.slice(),cap:CAP,isTkat:isTkat,coinSelect:{select:katSelectCoins,protected:katUtxoProtected,depth:katUtxoDepth,fanout:katPlanFanout,congestion:katCongestionRate}};
})();`;


/* Multi-chain inventory workspace (More > Assets): isolated full view,
   read-only, zero signing. Each chain queries in its own Blob worker
   thread (domain-separated); no RPC is configured in this build, so
   every chain honestly reports UNKNOWN — balances are never invented
   and external-chain latency can never touch the main KAT ledger. */
const inventoryChains = [
  ['kat','KAT','KAT','KATORDINALS · KATRUNES'],
  ['bitcoin','Bitcoin','BTC','Ordinals · Runes'],
  ['litecoin','Litecoin','LTC','LiteScribe'],
  ['fractal','Fractal Bitcoin','FB','Ordinals'],
  ['dogecoin','Dogecoin','DOGE','Doginals'],
  ['tezos','Tezos','XTZ','Objkt NFTs'],
  ['robinhood','Robinhood Chain','EXPLORATION ONLY','NFT collections · not deployed']];
const inventoryHtml = `<section id="inventory" hidden aria-label="Multi-chain asset inventory"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0">Multi-Chain Inventory</h3><span><button type="button" class="btn" id="inventory-refresh">Refresh (read-only)</button> <button type="button" class="btn hot" id="inventory-close">Back</button></span></div><p>READ-ONLY · ZERO SIGNING in this view. KAT reads live from the testnet gateway (balance/assets when a wallet is connected). Other chains: UNKNOWN until a verified source is connected — balances are never invented. No keys here.</p><div class="inv-grid">${inventoryChains.map(([id,name,sym,proto])=>`<article class="inv-card" data-inv-chain="${id}"><h4>${name} (${sym})</h4><p>${proto}</p><p>Balance: UNKNOWN</p><p>Assets: UNKNOWN</p><p id="inv-status-${id}" aria-live="polite">Status: UNKNOWN — connecting…</p></article>`).join('')}</div></section>`;
const inventoryJs = `(function(){"use strict";
var view=document.getElementById("inventory"),link=document.getElementById("inventory-link"),
 closeBtn=document.getElementById("inventory-close"),refreshBtn=document.getElementById("inventory-refresh"),
 menu=document.getElementById("more-menu"),more=document.getElementById("nav-more");
if(!view)return;
var CHAINS=["kat","bitcoin","litecoin","fractal","dogecoin","tezos","robinhood"],seq=0,open=false;
function behind(){return Array.prototype.slice.call(
 document.querySelectorAll("header,nav.tabs,main,.bottomnav"));}
function setInert(v){behind().forEach(function(el){
 try{el.inert=v;}catch(e){}});}
function openView(){if(menu)menu.hidden=true;
 if(more)more.setAttribute("aria-expanded","false");
 view.hidden=false;open=true;setInert(true);
 if(location.hash!=="#inventory")history.replaceState(null,"","#inventory");
 if(closeBtn&&closeBtn.focus)closeBtn.focus({preventScroll:true});}
function closeView(){if(!open)return;open=false;view.hidden=true;setInert(false);
 var sel=document.querySelector("[role=tab][aria-selected=true]");
 history.replaceState(null,"","#"+(sel?sel.id.replace("tab-",""):"overview"));
 if(more&&more.focus)more.focus({preventScroll:true});}
if(link)link.addEventListener("click",function(e){e.preventDefault();openView();});
if(closeBtn)closeBtn.addEventListener("click",closeView);
document.addEventListener("keydown",function(e){
 if(e.key==="Escape"&&open)closeView();});
window.addEventListener("hashchange",function(){
 /* More-tab click only; #inventory hash never auto-opens on launch. */
 if(open){open=false;view.hidden=true;setInert(false);}});
if(location.hash==="#inventory")history.replaceState(null,"","#overview");
function setStatus(chain,text){var el=document.getElementById("inv-status-"+chain);
 if(el)el.textContent=text;}
function setCard(chain,bal,assets){var card=document.querySelector('[data-inv-chain="'+chain+'"]');
 if(!card)return;var ps=card.querySelectorAll("p");
 if(ps[1])ps[1].textContent="Balance: "+bal;
 if(ps[2])ps[2].textContent="Assets: "+assets;}
function queryChain(chain){
 if(chain!=="kat"){
  var reason=chain==="robinhood"?"EXPLORATION_ONLY — Robinhood Chain not deployed; no balance invented"
   :"UNKNOWN — no verified "+chain+" source connected in this portal; balance never invented";
  setStatus(chain,"Status: "+reason);
  return Promise.resolve({chain:chain,status:"UNKNOWN",reason:reason,readOnly:true,signing:false});}
 var gw=null;try{gw=(typeof KAT_GATEWAY!=="undefined"&&KAT_GATEWAY)||"https://gateway.8ie8ieengine.xyz";}catch(e){}
 if(!gw||typeof fetch==="undefined"){setStatus("kat","Status: UNKNOWN — gateway offline");
  return Promise.resolve({chain:"kat",status:"UNKNOWN",reason:"GATEWAY_OFFLINE",readOnly:true,signing:false});}
 return fetch(gw.replace(/\\/$/,"")+"/status",{signal:AbortSignal.timeout(8000),credentials:"omit",referrerPolicy:"no-referrer"})
 .then(function(r){if(!r.ok)throw new Error("http "+r.status);return r.json();})
 .then(function(d){
  setStatus("kat","Status: LIVE KAT testnet · height "+d.height+" · peers "+d.peers+
   " · indexer "+d.indexerState+" @ "+d.indexerHeight+" · mempool "+d.mempoolTx+" txs");
  var pf=window.__katDrawer&&window.__katDrawer.portfolio?window.__katDrawer.portfolio():null;
  if(pf&&pf.address){
   setCard("kat",(pf.balanceKat!=null?pf.balanceKat+" KAT testnet":"UNKNOWN"),
    (pf.inscriptionCount!=null?pf.inscriptionCount+" inscriptions":"UNKNOWN")+" · "+
    (Array.isArray(pf.runeBalances)?pf.runeBalances.length+" KatKatRune balances":"UNKNOWN"));}
  else setCard("kat","UNKNOWN — connect a wallet","UNKNOWN — connect a wallet");
  return{chain:"kat",status:"LIVE",height:d.height,readOnly:true,signing:false};})
 .catch(function(){setStatus("kat","Status: UNKNOWN — gateway offline, nothing invented");
  return{chain:"kat",status:"UNKNOWN",reason:"GATEWAY_OFFLINE",readOnly:true,signing:false};});}
function refresh(){return Promise.all(CHAINS.map(queryChain));}
if(refreshBtn)refreshBtn.addEventListener("click",function(){refresh();});
window.__katInventory={open:function(){return open;},readOnly:true,
 signing:false,chains:CHAINS.slice(),refresh:refresh,
 sign:function(){return{ok:false,code:"READ_ONLY_NO_SIGNING"};}};
})();`;
/* Explorer + Mempool search and live chain status, wired to the
   operator-configured read-only gateway (KAT_GATEWAY). Null or
   invalid gateway: this block does nothing and the hand-written
   handlers keep their honest UNAVAILABLE wording; no fetch fires.
   Configured HTTPS non-private gateway: the submit listeners below
   register after the hand-written ones and overwrite their output
   with real gateway data, rendered via textContent only. Identity
   stays gateway UNKNOWN unless /status chain AND /block/0 genesis
   both match a pinned pair. KAT main/test/testnet4/signet share one
   genesis hash (chainparams.cpp), so genesis alone must never label
   a testnet gateway as mainnet: chain=test + shared genesis is
   GENESIS-VERIFIED (testnet); chain=main is unexpected here because
   this portal is testnet-locked and is never verified as mainnet.
   No price, volume, signing, or broadcast: read-only GETs only. */
const explorerGatewayJs = `
(function(){"use strict";
var gw=null;
try{if(typeof KAT_GATEWAY!=="undefined"&&KAT_GATEWAY){
 var u=new URL(KAT_GATEWAY);
 if(u.protocol==="https:"&&!/^(localhost|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|\\[?::1)/.test(u.hostname))
  gw=KAT_GATEWAY.replace(/\\/$/,"");}}catch(e){gw=null;}
var GENESIS_SHARED="00000000099973128de7aa365e79c0ef1493fd8f1e7ece02b0d7e3ed18f4d878";
var GENESIS_REGTEST="52244effc0295b498697a67ca9fae4d9834f5100933cef4c43a66499a08ccce4";
var identity="gateway UNKNOWN — genesis identity check pending",genesisNote="",chainName="",genesisHash="";
var statusHeight=null,statusBestHash="",identityState="pending",genesisAt=0;
function identityLineText(){
 if(identityState==="verified")
  return "VERIFIED \u2014 KAT testnet \u00b7 genesis matched (genesis "+short(GENESIS_SHARED)+")";
 if(identityState==="mismatch")
  return "NOT VERIFIED \u2014 genesis mismatch";
 return "gateway UNKNOWN — genesis identity check pending";}
function publishIdentity(){
 var line=identityLineText();
 try{window.__katIdentity={state:identityState,line:line,chain:chainName,
   genesisHash:genesisHash,at:Date.now()};
  window.__katIdentityLine=function(){return line;};}catch(e){}
 if(typeof document!=="undefined"&&document.querySelectorAll){
  var els=document.querySelectorAll("[data-kat-identity]");
  for(var i=0;i<els.length;i++){els[i].textContent=line;
   if(els[i].style)els[i].style.color=
    identityState==="mismatch"?"#e8323a":
    identityState==="verified"?"#2fbf8f":"";}}}
function updateIdentity(){
 var bhOk=/^[0-9a-f]{64}$/.test(statusBestHash||"");
 if(chainName==="test"&&genesisHash&&genesisHash!==GENESIS_SHARED){
  identity="NOT VERIFIED \u2014 genesis mismatch";identityState="mismatch";
  genesisNote="gateway reports genesis "+short(genesisHash)+
   " \u2014 expected KAT genesis "+short(GENESIS_SHARED)+
   "; this gateway's data is NOT trusted";}
 else if(chainName==="test"&&genesisHash===GENESIS_SHARED&&
   typeof statusHeight==="number"&&statusHeight>=0&&bhOk){
  identity="VERIFIED \u2014 KAT testnet \u00b7 genesis matched "+short(GENESIS_SHARED);
  identityState="verified";genesisNote="";}
 else if(chainName==="regtest"&&genesisHash===GENESIS_REGTEST){
  identity="GENESIS-VERIFIED (regtest)";identityState="pending";genesisNote="";}
 else{identity="gateway UNKNOWN — genesis identity check pending";identityState="pending";
  genesisNote=genesisHash?
   "chain "+(chainName||"UNKNOWN")+" + genesis "+short(genesisHash)+
   " is not a pinned testnet pair \u2014 gateway UNKNOWN":"";}
 publishIdentity();}
function short(h){return typeof h==="string"&&h.length>20?
 h.slice(0,12)+"\\u2026"+h.slice(-6):String(h);}
function num(v){return typeof v==="number"&&isFinite(v)?String(v):"UNKNOWN";}
function str(v){return typeof v==="string"&&v?v:"UNKNOWN";}
function classify(q){
 if(/^\\d{1,10}$/.test(q))return{kind:"height",value:q};
 if(/^[0-9a-fA-F]{64}$/.test(q))return{kind:"hex",value:q.toLowerCase()};
 if(/^(tkat1|kat1)[a-zA-Z0-9]{8,84}$/.test(q))return{kind:"address",value:q};
 return{kind:"invalid",value:q};}
function get(path){
 return fetch(gw+path,{signal:AbortSignal.timeout(8000),
  credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"})
 .then(function(r){return r.json().catch(function(){return null;})
  .then(function(d){var ra=Number(r.headers&&r.headers.get?
   r.headers.get("retry-after"):NaN);
   return{status:r.status,data:d,retryAfter:isFinite(ra)?ra:null};});});}
function transient(s){return s===429||s===502||s===503||s===504||!s;}
function backoff(fails,ra){return Math.min(120000,
 Math.max(30000*Math.pow(2,Math.min(fails-1,2)),
  ra?ra*1000:0));}
function head(label){return label+" lookup \\u2014 KAT testnet gateway ("+
 identity+")\\n";}
function errText(label,q,res){
 var code=res.data&&typeof res.data.error==="string"?res.data.error:"";
 if(res.status===404||code==="BLOCK_NOT_FOUND"||code==="TX_NOT_FOUND")
  return head(label)+"NOT FOUND on this chain.\\nQuery: "+q+
   "\\nThe gateway answered; this chain holds no such block, "+
   "transaction, or address record. Nothing is invented.";
 if(code==="INDEXER_NOT_SYNCED")
  return head(label)+"Indexer syncing \\u2014 gateway is connected "+
   "but its index is not synced yet.\\nQuery: "+q+
   "\\nTry again shortly; no partial answer is shown as truth.";
 return head(label)+"Gateway error (HTTP "+res.status+
  (code?", "+code:"")+").\\nQuery: "+q+
  "\\nNo result is invented.";}
function unreachable(label,q){
 return head(label)+"Gateway unreachable \\u2014 the configured "+
  "gateway did not answer (node or tunnel may be down).\\nQuery: "+
  q+"\\nNo result is invented.";}
function katS(sat){return typeof sat==="number"&&isFinite(sat)?
 (sat/1e8).toFixed(8)+" KAT ("+sat+" Katoshi)":"UNKNOWN";}
function when(t){return typeof t==="number"&&isFinite(t)?
 new Date(t*1000).toLocaleString():"UNKNOWN";}
function ago(t){if(typeof t!=="number"||!isFinite(t))return "";
 var s=Math.max(0,Math.floor(Date.now()/1000)-t);
 return s<90?s+"s ago":s<5400?Math.round(s/60)+"m ago":
  s<172800?Math.round(s/3600)+"h ago":Math.round(s/86400)+"d ago";}
function el(tag,cls,text){var e=document.createElement(tag);
 if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
var detailOut=null,detailLabel="Explorer";
function navBtn(text,q,title){var b=el("button","ex-nav",text);
 b.type="button";if(title)b.title=title;
 b.style.cssText="background:none;border:none;color:#7ee2a8;cursor:pointer;padding:0;font:inherit;text-align:left;overflow-wrap:anywhere";
 b.addEventListener("click",function(){
  if(detailOut)lookup(q,detailOut,detailLabel);});
 return b;}
function row(parent,label,value,q){
 var r=el("div");r.style.cssText=
  "display:flex;gap:10px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.07);flex-wrap:wrap";
 var l=el("span",null,label);
 l.style.cssText="min-width:130px;color:#9fb3c8;font-size:12px;text-transform:uppercase;letter-spacing:.04em";
 r.appendChild(l);
 if(q)r.appendChild(navBtn(String(value),q,String(value)));
 else{var v=el("span",null,String(value));
  v.style.cssText="overflow-wrap:anywhere";r.appendChild(v);}
 parent.appendChild(r);}
function card(out,label,title){
 detailOut=out;detailLabel=label;out.textContent="";
 var h=el("div",null,head(label)+title);
 h.style.cssText="font-weight:700;margin-bottom:6px;white-space:pre-line";
 out.appendChild(h);return out;}
function ioList(out,title,items,render){
 if(!items||!items.length)return;
 var h=el("div",null,title+" ("+items.length+")");
 h.style.cssText="font-weight:700;margin:10px 0 4px";out.appendChild(h);
 items.slice(0,50).forEach(function(it){render(it);});
 if(items.length>50)out.appendChild(el("div",null,
  "\u2026and "+(items.length-50)+" more"));}
function renderBlock(out,label,b){
 card(out,label,"Block found \u2014 height "+num(b.height));
 row(out,"Height",num(b.height));
 row(out,"Hash",str(b.hash));
 row(out,"Confirmations",num(b.confirmations));
 row(out,"Time",when(b.time)+" ("+ago(b.time)+")");
 row(out,"Transactions",num(b.nTx));
 row(out,"Size / weight",num(b.size)+" B / "+num(b.weight)+" WU");
 row(out,"Miner",str(b.miner),b.miner||null);
 row(out,"Coinbase reward",katS(b.coinbaseOutSat));
 row(out,"Total fees",katS(b.totalFeesSat));
 row(out,"Subsidy",katS(b.subsidySat));
 if(b.previousblockhash)row(out,"Previous block",
  short(b.previousblockhash),b.previousblockhash);
 if(b.nextblockhash)row(out,"Next block",
  short(b.nextblockhash),b.nextblockhash);
 var txs=Array.isArray(b.txs)?b.txs:[];
 ioList(out,"Transactions in block",txs,function(t){
  var r=el("div");r.style.cssText=
   "padding:5px 0;border-bottom:1px solid rgba(255,255,255,.07);overflow-wrap:anywhere";
  r.appendChild(navBtn(short(str(t.txid)),t.txid,t.txid));
  r.appendChild(el("span",null,(t.coinbase?" coinbase":"")+
   " \u00b7 out "+katS(t.totalOutSat)+
   (t.coinbase?"":" \u00b7 fee "+katS(t.feeSat)+
    " \u00b7 "+num(t.feeRateSatPerVb)+" Katoshi/vB")+
   " \u00b7 "+num(t.vsize)+" vB"));
  out.appendChild(r);});
 if(!txs.length&&Array.isArray(b.txids))
  ioList(out,"Txids",b.txids,function(t){
   var r=el("div");r.appendChild(navBtn(str(t),t,t));
   out.appendChild(r);});}
function renderTx(out,label,t){
 card(out,label,"Transaction found \u2014 "+
  (t.inMempool?"in mempool, 0 confirmations":
   num(t.confirmations)+" confirmations"));
 row(out,"Txid",str(t.txid));
 row(out,"Status",t.inMempool?"Unconfirmed (mempool)":
  "Confirmed at height "+num(t.height),
  t.inMempool?null:(typeof t.height==="number"?String(t.height):null));
 if(t.blockHash)row(out,"Block",short(t.blockHash),t.blockHash);
 row(out,"Time",when(t.blockTime||t.mempoolTime));
 row(out,"Coinbase",t.coinbase?"yes":"no");
 row(out,"Size / vsize",num(t.size)+" B / "+num(t.vsize)+" vB");
 row(out,"Total in",katS(t.totalInSat));
 row(out,"Total out",katS(t.totalOutSat));
 if(!t.coinbase){row(out,"Fee",katS(t.feeSat));
  row(out,"Fee rate",num(t.feeRateSatPerVb)+" Katoshi/vB");}
 ioList(out,"Inputs",Array.isArray(t.vin)?t.vin:[],function(v){
  var r=el("div");r.style.cssText=
   "padding:5px 0;border-bottom:1px solid rgba(255,255,255,.07);overflow-wrap:anywhere";
  if(v.coinbase)r.appendChild(el("span",null,"Coinbase (new KAT)"));
  else{r.appendChild(navBtn(short(str(v.address||v.txid)),
    v.address||v.txid,v.address||v.txid));
   r.appendChild(el("span",null," \u00b7 "+katS(v.valueSat)+
    " \u00b7 from "));r.appendChild(navBtn(short(str(v.txid))+":"+
    num(v.vout),v.txid,v.txid));}
  out.appendChild(r);});
 ioList(out,"Outputs",Array.isArray(t.vout)?t.vout:[],function(o){
  var r=el("div");r.style.cssText=
   "padding:5px 0;border-bottom:1px solid rgba(255,255,255,.07);overflow-wrap:anywhere";
  r.appendChild(el("span",null,"#"+num(o.n)+" "));
  if(o.address)r.appendChild(navBtn(short(o.address),o.address,o.address));
  else r.appendChild(el("span",null,str(o.type)));
  r.appendChild(el("span",null," \u00b7 "+katS(o.valueSat)+
   (o.type?" \u00b7 "+o.type:"")+(o.spent?" \u00b7 spent":"")));
  out.appendChild(r);});}
function renderAddress(out,label,d){
 card(out,label,"Address found");
 row(out,"Address",str(d.address));
 row(out,"Balance",katS(d.balanceSat));
 row(out,"Spendable",katS(d.spendableSat));
 row(out,"UTXOs",num(d.utxoCount));
 row(out,"Inscriptions",num(d.inscriptionCount));
 row(out,"KATRUNES held",Array.isArray(d.runeBalances)?
  d.runeBalances.length:"UNKNOWN");
 row(out,"Indexer height",num(d.indexerHeight));
 if(d.found===false)out.appendChild(el("div",null,
  "No UTXOs for this address on this chain yet."));
 ioList(out,"UTXOs",Array.isArray(d.utxos)?d.utxos:[],function(x){
  var r=el("div");r.style.cssText=
   "padding:5px 0;border-bottom:1px solid rgba(255,255,255,.07);overflow-wrap:anywhere";
  r.appendChild(navBtn(short(str(x.txid))+":"+num(x.vout),x.txid,x.txid));
  r.appendChild(el("span",null," \u00b7 "+katS(x.valueSat)+
   " @ height "+num(x.height)+" ("+num(x.confirmations)+" conf)"+
   (x.protected?" \u00b7 protected asset":"")));
  out.appendChild(r);});
 ioList(out,"Activity",Array.isArray(d.activity)?d.activity:[],
  function(a){
  var r=el("div");r.style.cssText=
   "padding:5px 0;border-bottom:1px solid rgba(255,255,255,.07);overflow-wrap:anywhere";
  r.appendChild(el("span",null,str(a.type)+" \u00b7 h"+num(a.height)+
   " \u00b7 "+katS(a.amountSat)+" \u00b7 "));
  if(a.txid)r.appendChild(navBtn(short(a.txid),a.txid,a.txid));
  out.appendChild(r);});}
function classify2(q){
 if(/^[0-9a-fA-F]{64}i\\d{1,6}$/.test(q))
  return{kind:"inscription",value:q.toLowerCase()};
 return classify(q);}
function lookup(q,out,label){
 if(!gw||!out||!q)return false;
 var c=classify2(q);
 if(c.kind==="invalid"){
  out.textContent=head(label)+"Unrecognized query: "+q+
   "\nEnter a block height (digits), a 64-hex block hash or "+
   "txid, an inscription id, or a tkat1\u2026 testnet address. No lookup was sent.";
  return true;}
 out.textContent=label+" lookup: searching gateway\u2026";
 var fail=function(){out.textContent=unreachable(label,q);};
 var path=c.kind==="height"?"/block/"+c.value:
  c.kind==="address"?"/address/"+encodeURIComponent(c.value):
  c.kind==="inscription"?"/inscription/"+c.value:"/tx/"+c.value;
 get(path).then(function(res){
  if(res.status===200&&res.data){
   if(c.kind==="height"&&res.data.block)
    return renderBlock(out,label,res.data.block);
   if(c.kind==="address"){
    renderAddress(out,label,res.data);
    if(c.value.indexOf("kat1")===0)out.appendChild(el("div",null,
     "Note: kat1 is mainnet-style; this gateway serves testnet (tkat1)."));
    return;}
   if(c.kind==="inscription"&&res.data.inscription){
    var i=res.data.inscription;
    card(out,label,"Inscription found");
    row(out,"ID",str(i.id));row(out,"Number",num(i.number));
    row(out,"Owner",str(i.owner),i.owner||null);
    row(out,"Height",num(i.height),
     typeof i.height==="number"?String(i.height):null);
    row(out,"Content type",str(i.contentType));
    row(out,"Size",num(i.size)+" B");return;}
   if(res.data.tx)return renderTx(out,label,res.data.tx);}
  if(c.kind==="hex"&&res.status===404){
   return get("/block/"+c.value).then(function(res2){
    if(res2.status===200&&res2.data&&res2.data.block)
     renderBlock(out,label,res2.data.block);
    else out.textContent=errText(label,q,res2);});}
  out.textContent=errText(label,q,res);
 }).catch(fail);
 return true;}
window.__katGateway={configured:!!gw,classify:classify,lookup:lookup,
 identity:function(){return identity;}};
var netEl=document.getElementById("hm-netstat");
function setHome(id,v){var e=document.getElementById(id);if(e)e.textContent=v;}
function liveBox(id,lines){var e=document.getElementById(id);if(!e)return;
 e.textContent="";lines.forEach(function(t){var d=document.createElement("div");
  d.className="mk-empty";d.textContent=t;e.appendChild(d);});}
function val(v){return v==null||v===""?"UNKNOWN":String(v);}
function intOrNull(v){
 var n=typeof v==="number"?v:
  (typeof v==="string"&&/^\\d+$/.test(v)?Number(v):null);
 return n!=null&&isFinite(n)&&Math.floor(n)===n&&n>=0?n:null;}
function inscNumber(i){
 var n=intOrNull(i&&i.inscriptionNumber);
 return n==null?intOrNull(i&&i.number):n;}
function numLabel(n){return n==null?"#UNKNOWN":"#"+n;}
/* Latest first, client-side belt-and-braces: etching/inscription
   height desc, then number desc, then id desc — even if the API
   returns oldest first (gateway /runes is number-ascending). */
function sortLatest(list,isRune){
 return list.slice().sort(function(a,b){
  var ha=intOrNull(a&&a.height),hb=intOrNull(b&&b.height);
  if(ha!==hb)return (hb==null?-1:hb)-(ha==null?-1:ha);
  var na=isRune?intOrNull(a&&a.number):inscNumber(a);
  var nb=isRune?intOrNull(b&&b.number):inscNumber(b);
  if(na!==nb)return (nb==null?-1:nb)-(na==null?-1:na);
  return String((b&&b.id)||"").localeCompare(String((a&&a.id)||""));});}
function registerLive(entry){
 try{if(window.__katLiveDetail)window.__katLiveDetail(entry);}catch(e){}}
function openLive(panel,id){
 try{location.hash="#"+panel+"/detail/"+id;}catch(e){}}
function runeEntry(r){
 var n=intOrNull(r.number),name=str(r.spacedName||r.name);
 /* Rune Preview/Content = its logo inscription URLs (file-upload
    or text logo), absolute gateway hrefs. No logo inscription =
    null, detail falls back to in-site view, nothing invented. */
 var lg=r&&r.logo&&typeof r.logo==="object"?r.logo:null;
 var lgId=lg&&(lg.inscriptionId||lg.id)||r.logoInscriptionId||null;
 var lgUrl=null;
 if(gw&&typeof lgId==="string"&&/^[0-9a-fA-F]{64}i\\d+$/.test(lgId))
  lgUrl=gw+"/content/"+lgId.toLowerCase();
 else if(gw&&lg&&typeof lg.contentUrl==="string"
  &&/^\\/content\\/[0-9a-fA-F]{64}i\\d+$/.test(lg.contentUrl))
  lgUrl=gw+lg.contentUrl.toLowerCase();
 return {id:String(r.id||""),kind:"rune",
  contentUrl:lgUrl,contentType:lg?str(lg.contentType):null,
  previewUrl:lgUrl?lgUrl.replace("/content/","/preview/"):null,
  name:name+" "+numLabel(n),art:"rune",
  glyph:typeof r.symbol==="string"&&r.symbol?r.symbol:"R",
  status:"ETCHED ON KAT TESTNET \u00b7 height "+num(r.height)+" \u00b7 NOT LISTED \u00b7 NO MARKET \u00b7 no price invented",
  parents:[],liveId:val(r.id),etchingTxid:val(r.etchingTxid),
  metadata:[["rune_number",numLabel(n)],["rune_id",val(r.id)],
   ["spaced_name",name],["etching_height",num(r.height)],
   ["etching_txid",val(r.etchingTxid)],["etcher",val(r.etcher)],
   ["divisibility",val(r.divisibility)],["symbol",val(r.symbol)],
   ["mintable",r.terms&&r.terms.mintable?"yes":"no"],
   ["mint_amount",val(r.terms&&r.terms.amount)],
   ["mint_cap",val(r.terms&&r.terms.cap)],
   ["max_supply",val(r.maxSupply)],["burned",val(r.burned)]]
   .concat(window.__katPreview?window.__katPreview.logoRows(r):[]),
  runeRecord:r,
  fields:{id:val(r.id),number:n==null?"UNKNOWN":String(n),
   etchingTxid:val(r.etchingTxid),mints:val(r.mints),
   supply:val(r.supply),premine:val(r.premine),
   address:val(r.etcher),owner:val(r.etcher),
   contentLength:"UNKNOWN",
   contentType:"KatRune etching record (live KAT testnet)",
   height:num(r.height),reveal:val(r.etchingTxid)},
  contentText:name+" "+numLabel(n)+"\\nrune_id: "+val(r.id)+
   "\\nrune_number: "+numLabel(n)+
   "\\netching_height: "+num(r.height)+
   "\\netching_txid: "+val(r.etchingTxid)+
   "\\nmints: "+val(r.mints)+"\\nsupply: "+val(r.supply)+
   "\\npremine: "+val(r.premine)+
   (window.__katPreview&&window.__katPreview.logoLine(r)?
    "\\n"+window.__katPreview.logoLine(r):"")+
   "\\nEtched on KAT testnet at height "+num(r.height)+
   " (indexer-confirmed). NOT LISTED, no market, "+
   "no price or volume invented."};}
function inscEntry(i,url){
 var n=inscNumber(i),ct=str(i.contentType);
 return {id:String(i.id||"").toLowerCase(),kind:"inscription",
  name:numLabel(n),
  art:"live",glyph:ct==="UNKNOWN"?"?":ct.charAt(0).toUpperCase(),
  img:url&&/^image\\//i.test(ct)?url:null,contentUrl:url||null,contentType:ct,
  previewUrl:url?url.replace("/content/","/preview/"):null,
  status:"INSCRIBED ON KAT TESTNET \u00b7 height "+num(i.height)+" \u00b7 NOT LISTED \u00b7 no price invented",
  parents:[],liveId:val(i.id),
  metadata:[["inscription_number",numLabel(n)],
   ["inscription_id",val(i.id)],["owner",val(i.owner)],
   ["creator",val(i.creator)],["height",num(i.height)],
   ["confirmations",num(i.confirmations)],
   ["content_type",ct],
   ["size",typeof i.size==="number"?i.size+" B":"UNKNOWN"],
   ["sha256",val(i.sha256)]],
  fields:{id:val(i.id),number:n==null?"UNKNOWN":String(n),
   owner:val(i.owner),address:val(i.owner),
   contentLength:typeof i.size==="number"?i.size+" bytes":"UNKNOWN",
   contentType:ct,height:num(i.height),
   reveal:val(i.txid),
   location:i.location&&typeof i.location==="object"?
    val(i.location.txid)+":"+val(i.location.vout)+
     " offset "+val(i.location.offset):val(i.location),
   output:i.location&&typeof i.location==="object"?
    val(i.location.txid)+":"+val(i.location.vout):"UNKNOWN",
   offset:i.location&&typeof i.location==="object"?
    val(i.location.offset):"UNKNOWN"},
  contentText:"Inscription "+numLabel(n)+
   "\\ninscription_id: "+val(i.id)+
   "\\ninscription_number: "+numLabel(n)+
   "\\nheight: "+num(i.height)+"\\nowner: "+val(i.owner)+
   "\\ncontent_type: "+ct+
   "\\nInscribed on KAT testnet at height "+num(i.height)+
   " (indexer-confirmed). NOT LISTED; no price "+
   "or volume invented."};}
window.__katOpenRune=function(r){
 if(!r||!r.id)return;
 var open=function(rec){registerLive(runeEntry(rec));openLive("runes",String(rec.id));};
 if(r.supply!==undefined&&r.premine!==undefined&&r.mints!==undefined){open(r);return;}
 get("/rune/"+encodeURIComponent(r.id)).then(function(res){
  open(res&&res.data&&res.data.rune?res.data.rune:r);
 }).catch(function(){open(r);});};
window.__katOpenInsc=function(i){
 if(!i||!i.id)return;
 registerLive(inscEntry(i,inscUrl(i)));
 openLive("ordinals",String(i.id).toLowerCase());};
/* Satflow-style KATRUNES view (DeWayn 2026-12-24): feature banner of
   latest etchings/mint activity, real-data stats, table columns,
   right activity feed. Presentation only — same gateway endpoints,
   indexer untouched. No invented floor/volume/%/sparkline. */
function sfRel(sec){if(typeof sec!=="number"||!isFinite(sec))return "";
 var d=Math.floor(Date.now()/1000)-sec;if(d<0)return "";
 if(d<3600)return Math.max(1,Math.floor(d/60))+"m ago";
 if(d<86400)return Math.floor(d/3600)+"h ago";
 return Math.floor(d/86400)+"d ago";}
function sfKat(sat){return typeof sat==="number"?(sat/1e8)+" KAT":"UNKNOWN";}
function sfEl(tag,cls,text){var e=document.createElement(tag);
 if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function sfArt(r,name){var ln=window.__katPreview?
  window.__katPreview.logoNode(r,name,true):null;
 if(ln){ln.style.width="100%";ln.style.height="100%";return ln;}
 var g=sfEl("span","sf-glyph",
  typeof r.symbol==="string"&&r.symbol?r.symbol:
  (name.replace(/[^A-Za-z0-9]/g,"").charAt(0)||"R").toUpperCase());
 g.title="No logo etched \u2014 honest placeholder";return g;}
function sfOpen(r){registerLive(runeEntry(r));
 openLive("runes",String(r.id||""));}
var sfTradesCache=null,sfTradesAt=0,sfTabsInit=false;
/* Bug fix (DeWayn 2026-12-24 20:22, tapped Indexer = missing):
   in the shipped markup #sf-view-indexer is NESTED inside
   #sf-view-markets, so hiding Markets hid the Indexer with it.
   Un-nest it to a sibling before any toggle, and wire the tabs
   immediately (not only after gateway data renders) so a tap
   works even while data is still loading/offline. */
function sfUnnest(){var mk=document.getElementById("sf-view-markets"),
  ix=document.getElementById("sf-view-indexer");
 if(mk&&ix&&mk.contains(ix)&&mk.parentNode)
  mk.parentNode.insertBefore(ix,mk.nextSibling);}
function sfInitTabs(){if(sfTabsInit)return;
 var btns=document.querySelectorAll("[data-sfview]");
 if(!btns.length)return;sfTabsInit=true;sfUnnest();
 btns.forEach(function(b){b.addEventListener("click",function(){
  var v=b.getAttribute("data-sfview");sfUnnest();
  btns.forEach(function(x){var on=x===b;
   x.setAttribute("aria-selected",on?"true":"false");
   x.className="sf-subtab"+(on?" on":"");});
  var mk=document.getElementById("sf-view-markets"),
   ix=document.getElementById("sf-view-indexer");
  if(mk)mk.hidden=v!=="markets";
  if(ix)ix.hidden=v!=="indexer";});});}
if(document.readyState==="loading")
 document.addEventListener("DOMContentLoaded",sfInitTabs);
else sfInitTabs();
function sfRender(list,total,ok,ixHeight){
 sfInitTabs();
 var ixState=document.getElementById("sf-ix-state");
 if(ixState)ixState.textContent=ok?
  "Indexer: "+total+" runes indexed \u00b7 indexer height "+
   (typeof ixHeight==="number"?ixHeight:"UNKNOWN")+
   " \u00b7 latest first \u00b7 KAT testnet, mainnet not live":
  "Indexer: UNKNOWN \u2014 gateway did not answer. Nothing invented.";
 var banner=document.getElementById("sf-banner"),
  stats=document.getElementById("sf-stats"),
  feed=document.getElementById("sf-feed");
 if(!banner||!stats||!feed)return;
 banner.textContent="";stats.textContent="";feed.textContent="";
 if(!ok||!list.length){
  banner.appendChild(sfEl("div","mk-empty",ok?
   "0 KatKATRUNES etched yet \u2014 honest empty. Forge the first KatRune (etch) in Forge.":
   "Latest etchings UNKNOWN \u2014 gateway did not answer. Nothing invented."));
  stats.appendChild(sfEl("div","sf-stat","KATRUNES indexed: UNKNOWN"));
  feed.appendChild(sfEl("h4",null,"Activity Feed"));
  feed.appendChild(sfEl("div","sf-fi","UNKNOWN \u2014 gateway offline."));
  return;}
 var seen={},feat=[];
 list.slice(0,6).forEach(function(r){seen[r.id]=1;
  feat.push({r:r,tag:"ETCHED \u00b7 h"+num(r.height)});});
 list.filter(function(r){return Number(r.mints)>0;})
  .sort(function(a,b){return (b.lastActivityHeight||0)-
   (a.lastActivityHeight||0);}).slice(0,8)
  .forEach(function(r){if(seen[r.id])return;seen[r.id]=1;
   feat.push({r:r,tag:"MINTS "+val(r.mints)+
    " \u00b7 last h"+num(r.lastActivityHeight)});});
 feat.slice(0,12).forEach(function(f){
  var r=f.r,name=str(r.spacedName||r.name),
   n=intOrNull(r.number);
  var t=sfEl("button","sf-tile");t.type="button";
  t.setAttribute("aria-label","Open rune "+name+" "+numLabel(n));
  t.addEventListener("click",function(){sfOpen(r);});
  var art=sfEl("span","sf-art");art.appendChild(sfArt(r,name));
  t.appendChild(art);
  t.appendChild(sfEl("span","sf-tag",f.tag));
  t.appendChild(sfEl("span","sf-tname",name));
  t.appendChild(sfEl("small","sf-tsub",numLabel(n)+
   " \u00b7 ID "+val(r.id)+
   (sfRel(r.timestamp)?" \u00b7 "+sfRel(r.timestamp):"")));
  banner.appendChild(t);});
 var mints=list.reduce(function(a,r){
   return a+(Number(r.mints)||0);},0),
  mintable=list.filter(function(r){
   return r.terms&&r.terms.mintable;}).length;
 [["KATRUNES indexed",String(total)],["Total mints",String(mints)],
  ["Mintable",String(mintable)],
  ["KatKatRune listings","checking\u2026"],["KatRune floor","checking\u2026"]]
 .forEach(function(pair,i){
  var d=sfEl("div","sf-stat");
  d.appendChild(sfEl("b",i===3?"sf-listings":
   i===4?"sf-floor":null,pair[1]));
  d.appendChild(sfEl("span",null,pair[0]+" \u00b7 testnet"));
  stats.appendChild(d);});
 feed.appendChild(sfEl("h4",null,"Activity Feed"));
 feed.appendChild(sfEl("div","sf-fh","Latest rune activity"));
 var acts=[];
 list.slice(0,6).forEach(function(r){acts.push({h:r.height||0,
  r:r,text:"Etched "+str(r.spacedName||r.name)+" "+
   numLabel(intOrNull(r.number)),
  sub:"h"+num(r.height)+(sfRel(r.timestamp)?
   " \u00b7 "+sfRel(r.timestamp):"")});});
 list.filter(function(r){return Number(r.mints)>0&&
   r.lastActivityHeight&&r.lastActivityHeight>r.height;})
  .sort(function(a,b){return b.lastActivityHeight-
   a.lastActivityHeight;}).slice(0,6)
  .forEach(function(r){acts.push({h:r.lastActivityHeight,r:r,
   text:"Mint activity "+str(r.spacedName||r.name),
   sub:val(r.mints)+" mints total \u00b7 last h"+
    num(r.lastActivityHeight)});});
 acts.sort(function(a,b){return b.h-a.h;}).slice(0,10)
 .forEach(function(a){
  var it=sfEl("button","sf-fi sf-fbtn");it.type="button";
  it.addEventListener("click",function(){sfOpen(a.r);});
  it.appendChild(sfEl("span",null,a.text));
  it.appendChild(sfEl("small",null,a.sub));feed.appendChild(it);});
 var mh=sfEl("div","sf-fh","Market activity");
 mh.id="sf-market-head";feed.appendChild(mh);
 var mb=sfEl("div",null);mb.id="sf-market";
 mb.appendChild(sfEl("div","sf-fi","checking listings/trades\u2026"));
 feed.appendChild(mb);}
function sfMarket(ls){
 var lEl=document.querySelector(".sf-listings"),
  fEl=document.querySelector(".sf-floor"),
  mb=document.getElementById("sf-market");
 var runeLs=ls?ls.filter(function(x){
  return x.assetType==="rune";}):null;
 if(lEl)lEl.textContent=ls?String(runeLs.length):"UNKNOWN";
 if(fEl)fEl.textContent=!ls?"UNKNOWN":runeLs.length?
  sfKat(Math.min.apply(null,runeLs.map(function(x){
   return x.priceSat;}))):"NOT LISTED";
 var show=function(trades){
  if(!mb)return;mb.textContent="";
  var items=[];
  (trades||[]).slice(0,8).forEach(function(t){
   items.push({t:t.detectedAt||"",text:(t.assetType==="rune"?
     "KatRune sale ":"Inscription sale ")+sfKat(t.priceSat),
    sub:"h"+num(t.height)+
     (t.detectedAt?" \u00b7 "+
      sfRel(Math.floor(Date.parse(t.detectedAt)/1000)):"")});});
  (ls||[]).slice(0,5).forEach(function(x){
   items.push({t:x.createdAt||"",text:"Listed "+
    (x.assetType==="rune"?"rune ":"inscription ")+
    sfKat(x.priceSat),
    sub:x.createdAt?sfRel(Math.floor(
     Date.parse(x.createdAt)/1000)):"live listing"});});
  items.sort(function(a,b){return a.t<b.t?1:-1;});
  if(!items.length)mb.appendChild(sfEl("div","sf-fi",
   ls?"No market activity yet \u2014 testnet.":
   "Market UNKNOWN \u2014 gateway did not answer."));
  items.slice(0,10).forEach(function(it){
   var d=sfEl("div","sf-fi");
   d.appendChild(sfEl("span",null,it.text));
   d.appendChild(sfEl("small",null,it.sub));mb.appendChild(d);});
  var rt=(trades||[]).filter(function(t){
   return t.assetType==="rune";});
  var top=sfEl("div","sf-fi sf-top",rt.length?
   "Top rune sale: "+sfKat(Math.max.apply(null,
    rt.map(function(t){return t.priceSat;})))+
    " \u00b7 testnet, no USD value":
   "Top rune sale: none yet \u2014 testnet");
  mb.appendChild(top);};
 if(sfTradesCache&&Date.now()-sfTradesAt<60000){
  show(sfTradesCache);return;}
 get("/markets/trades").then(function(res){
  var tr=res&&res.status===200&&res.data&&
   Array.isArray(res.data.trades)?res.data.trades:null;
  if(tr){sfTradesCache=tr;sfTradesAt=Date.now();}
  show(tr);}).catch(function(){show(null);});}
function runeTiles(list,total,state,fullTotal){
 var note=document.getElementById("live-runes-note");
 var grid=document.getElementById("live-rune-tiles");
 if(note)note.textContent=state==="unknown"?
  "gateway unreachable \u2014 live runes UNKNOWN":
  state==="empty"?"0 KatKATRUNES etched on KAT testnet yet \u2014 honest empty":
  (typeof fullTotal==="number"&&fullTotal!==total?
   fullTotal+" runes indexed on KAT testnet \u00b7 "+total+
   " match the current search/filters":
   total+" rune"+(total===1?"":"s")+
   " indexed on KAT testnet, latest first");
 if(!grid)return;
 grid.textContent="";
 if(state!=="ok"){
  var d=document.createElement("div");d.className="mk-empty";
  d.style.gridColumn="1/-1";
  d.textContent=state==="empty"?
   "0 KatKATRUNES etched on KAT testnet yet \u2014 honest empty. Forge the first KatRune (etch) in Forge.":
   "Live rune tiles UNKNOWN \u2014 gateway did not serve the rune list. Nothing is invented.";
  grid.appendChild(d);return;}
 if(!list.length){
  var d0=document.createElement("div");d0.className="mk-empty";
  d0.style.gridColumn="1/-1";
  d0.textContent="No KatRunes match the current search/filters \u2014 clear them to see every rune.";
  grid.appendChild(d0);return;}
 list.slice(0,24).forEach(function(r){
  var n=intOrNull(r.number),name=str(r.spacedName||r.name);
  var tile=document.createElement("button");tile.type="button";
  tile.className="ix-tile ix-rune-tile";
  tile.title="KatRune "+numLabel(n)+" \u00b7 ID "+val(r.id)+
   " \u00b7 etching txid "+val(r.etchingTxid);
  tile.setAttribute("aria-label","Open rune "+name+" "+numLabel(n)+
   " detail, ID "+val(r.id));
  tile.addEventListener("click",function(){
   registerLive(runeEntry(r));openLive("runes",String(r.id||""));});
  var ln2=window.__katPreview?window.__katPreview.logoNode(r,name,true):null;
  if(ln2){ln2.style.width="100%";ln2.style.height="120px";tile.appendChild(ln2);}
  else{var g=document.createElement("span");g.className="ix-glyph";
  g.setAttribute("aria-hidden","true");
  g.textContent=typeof r.symbol==="string"&&r.symbol?r.symbol:
   (name.replace(/[^A-Za-z0-9]/g,"").charAt(0)||"R").toUpperCase();
  g.title="No logo etched \u2014 honest initial";
  tile.appendChild(g);}
  var tag=document.createElement("span");tag.className="ix-tag";
  tag.textContent="LIVE \u00b7 "+numLabel(n)+" \u00b7 h"+num(r.height);
  tile.appendChild(tag);
  var cap=document.createElement("span");cap.className="ix-cap";
  cap.textContent=name;
  var s1=document.createElement("small");
  s1.textContent=numLabel(n)+" \u00b7 ID "+val(r.id);
  cap.appendChild(s1);
  var s2=document.createElement("small");
  s2.textContent="mints "+val(r.mints)+" \u00b7 supply "+val(r.supply);
  cap.appendChild(s2);
  tile.appendChild(cap);grid.appendChild(tile);});
 if(total>24){
  var m=document.createElement("div");m.className="mk-empty";
  m.style.gridColumn="1/-1";
  m.textContent="Showing latest "+Math.min(24,list.length)+
   " of "+total+" runes.";
  grid.appendChild(m);}}
/* UniSat-style KATRUNES table + FORGE mint picker (DeWayn 2026-12-26):
   the FORGE "Search runes" text wall is gone. FORGE Mint keeps one
   Rune / Rune Id input; typing opens a short dropdown (logo + name
   + runeid only, max 6 rows visible, scrolls inside itself) and a
   selection fills the input with the exact rune id, so the existing
   mint order path (specFromForm -> prepare rune-mint) reads the
   same field it always did. The KATRUNES tab carries the full search
   + All/Mintable/Finished + 1h/6h/24h filters over a clean table:
   Name (logo + name + runeid) | Progress | 6h Mints | Holders |
   Transactions | Action [Trade] [Mint]. Progress is derived only
   from served terms (mints/cap, else supply/maxSupply) \u2014 never
   invented; 6h Mints/Holders/Transactions render \u2014 when the
   gateway serves no such field. Full etching detail lives only in
   the rune detail view (runeEntry). */
var runeCache=null,runeFilter={q:"",status:"all",win:0},runeShown=24;
function runeProgress(r){
 var t=r&&r.terms;
 if(t){var cap=Number(t.cap),mn=Number(r.mints);
  if(isFinite(cap)&&cap>0&&isFinite(mn))
   return Math.max(0,Math.min(100,mn/cap*100));}
 var ms=Number(r&&r.maxSupply),sp=Number(r&&r.supply);
 if(isFinite(ms)&&ms>0&&isFinite(sp))
  return Math.max(0,Math.min(100,sp/ms*100));
 return null;}
function runeMatches(r){
 var q=runeFilter.q.trim().toLowerCase();
 if(q){var nm=str(r.spacedName||r.name).toLowerCase(),
   un=nm.replace(/[\u2022\u00b7.\s-]/g,""),
   qq=q.replace(/[\u2022\u00b7.\s-]/g,"");
  if(nm.indexOf(q)<0&&un.indexOf(qq)<0&&
     String(r.id||"").toLowerCase().indexOf(q)<0)return false;}
 if(runeFilter.status==="mintable"&&!(r.terms&&r.terms.mintable))
  return false;
 if(runeFilter.status==="finished"&&(r.terms&&r.terms.mintable))
  return false;
 if(runeFilter.win>0){
  var ts=typeof r.timestamp==="number"?r.timestamp:null;
  if(ts==null||Date.now()/1000-ts>runeFilter.win*3600)return false;}
 return true;}
function dashNum(v){
 var n=typeof v==="number"?v:
  (typeof v==="string"&&/^\d+$/.test(v)?Number(v):null);
 return n==null?"\u2014":n.toLocaleString();}
function gotoPanel(name){
 var b=document.querySelector?
  document.querySelector('[data-goto="'+name+'"]'):null;
 if(b&&b.click){b.click();return;}
 try{location.hash="#"+name;}catch(e){}}
function runeTrade(r){gotoPanel("marketplace");
 if(window.__katMarkets&&window.__katMarkets.showRune)
  window.__katMarkets.showRune(String(r.id||""));}
function runeMint(r){gotoPanel("forge");
 var fm=document.querySelector?
  document.querySelector('[data-fgmode="runes"]'):null;
 if(fm&&fm.click)fm.click();
 var mm=document.querySelector?
  document.querySelector('[data-runesmode="mint"]'):null;
 if(mm&&mm.click)mm.click();
 fgSelect(r);}
function paintTilesOnly(){
 if(!runeCache)return;
 var f=runeCache.list.filter(runeMatches);
 runeTiles(f,f.length,!runeCache.ok?"unknown":
  !runeCache.list.length?"empty":"ok",runeCache.total);}
function paintRuneRows(){
 var e=document.getElementById("live-runes");if(!e)return;
 var cnt=document.getElementById("rt-count"),
  more=document.getElementById("rt-more");
 if(!runeCache||!runeCache.ok){liveBox("live-runes",
  ["Gateway unreachable \u2014 live runes UNKNOWN. Nothing is invented."]);
  if(cnt)cnt.textContent="";if(more)more.hidden=true;return;}
 var all=runeCache.list;
 if(!all.length){liveBox("live-runes",
  ["0 KatKATRUNES etched on KAT testnet yet \u2014 honest empty. Forge the first KatRune (etch) in Forge."]);
  if(cnt)cnt.textContent="";if(more)more.hidden=true;return;}
 var list=all.filter(runeMatches);
 e.textContent="";
 if(!list.length){liveBox("live-runes",
  ["No KatRunes match the current search/filters \u2014 clear them to see all "+all.length+" runes."]);
  if(cnt)cnt.textContent="0 of "+all.length+" runes";
  if(more)more.hidden=true;return;}
 list.slice(0,runeShown).forEach(function(r){
  registerLive(runeEntry(r));
  var n=intOrNull(r.number),name=str(r.spacedName||r.name);
  var row=document.createElement("div");
  row.className="mk-row detail-row sf-row";
  row.setAttribute("role","button");row.setAttribute("tabindex","0");
  row.title="KatRune "+numLabel(n)+" \u00b7 ID "+val(r.id);
  row.setAttribute("aria-label","Open rune "+name+" "+numLabel(n)+
   " detail, ID "+val(r.id));
  var open=function(){registerLive(runeEntry(r));
   openLive("runes",String(r.id||""));};
  row.addEventListener("click",open);
  row.addEventListener("keydown",function(ev){
   if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();open();}});
  var item=document.createElement("span");item.className="mk-item";
  var ava=document.createElement("span");ava.className="mk-ava rt-logo";
  var rln=window.__katPreview?window.__katPreview.logoNode(r,name,true):null;
  if(rln){ava.style.cssText="width:44px;height:44px;overflow:hidden;border-radius:50%;background:#000;display:inline-grid;place-items:center;flex:0 0 auto";
   rln.style.width="100%";rln.style.height="100%";ava.appendChild(rln);}
  else{ava.textContent=typeof r.symbol==="string"&&r.symbol?r.symbol:
   (name.replace(/[^A-Za-z0-9]/g,"").charAt(0)||"R").toUpperCase();
   ava.title="No logo etched \u2014 honest initial";}
  item.appendChild(ava);
  var wrap=document.createElement("span");
  var nm=document.createElement("span");nm.className="mk-name rt-name";
  nm.textContent=name;wrap.appendChild(nm);
  var sub=document.createElement("span");sub.className="mk-sub";
  sub.style.display="block";sub.textContent=val(r.id);
  wrap.appendChild(sub);
  item.appendChild(wrap);row.appendChild(item);
  var pc=document.createElement("span");pc.className="sf-cell rt-prog";
  var pct=runeProgress(r);
  if(pct==null){pc.textContent="\u2014";
   pc.title="Mint progress UNKNOWN \u2014 gateway serves no cap or max supply for this rune.";}
  else{var pt=document.createElement("span");pt.className="rt-pct";
   pt.textContent=pct.toFixed(2)+"%";pc.appendChild(pt);
   var bar=document.createElement("span");bar.className="rt-pbar";
   var fill=document.createElement("i");fill.style.width=pct+"%";
   bar.appendChild(fill);pc.appendChild(bar);}
  row.appendChild(pc);
  [["6h mints",r.mints6h!=null?r.mints6h:r.mintsLast6h],
   ["holders",r.holders],
   ["transactions",r.transactions!=null?r.transactions:r.txCount]]
  .forEach(function(c){
   var cell=sfEl("span","sf-cell sf-c",dashNum(c[1]));
   if(dashNum(c[1])==="\u2014")
    cell.title="UNKNOWN \u2014 gateway does not serve "+c[0]+" per rune.";
   row.appendChild(cell);});
  var act=document.createElement("span");act.className="rt-act";
  var tb=document.createElement("button");tb.type="button";
  tb.className="rt-btn";tb.textContent="Trade";
  tb.setAttribute("aria-label","Trade "+name+" in the Marketplace");
  tb.addEventListener("click",function(ev){
   if(ev&&ev.stopPropagation)ev.stopPropagation();runeTrade(r);});
  var mb=document.createElement("button");mb.type="button";
  mb.className="rt-btn gold";mb.textContent="Mint";
  mb.setAttribute("aria-label","Mint "+name+" in Forge");
  mb.addEventListener("click",function(ev){
   if(ev&&ev.stopPropagation)ev.stopPropagation();runeMint(r);});
  act.appendChild(tb);act.appendChild(mb);row.appendChild(act);
  e.appendChild(row);});
 if(cnt)cnt.textContent="Showing "+Math.min(runeShown,list.length)+
  " of "+list.length+" runes"+
  (list.length!==all.length?" (filtered from "+all.length+")":"")+
  " \u00b7 latest first";
 if(more){more.hidden=list.length<=runeShown;
  more.textContent="Show more runes ("+
   Math.min(runeShown,list.length)+" of "+list.length+" shown)";}}
var rtWired=false;
function rtWire(){
 if(rtWired)return;
 var q=document.getElementById("rt-q"),
  more=document.getElementById("rt-more"),
  sBtns=document.querySelectorAll?
   document.querySelectorAll("[data-rstatus]"):[],
  wBtns=document.querySelectorAll?
   document.querySelectorAll("[data-rwindow]"):[];
 if(!q&&!more&&!sBtns.length&&!wBtns.length)return;
 rtWired=true;
 if(q)q.addEventListener("input",function(){
  runeFilter.q=q.value;runeShown=24;paintRuneRows();paintTilesOnly();});
 sBtns.forEach(function(b){b.addEventListener("click",function(){
  runeFilter.status=b.getAttribute("data-rstatus")||"all";
  runeShown=24;
  sBtns.forEach(function(x){
   x.setAttribute("aria-pressed",x===b?"true":"false");});
  paintRuneRows();paintTilesOnly();});});
 wBtns.forEach(function(b){b.addEventListener("click",function(){
  var w=Number(b.getAttribute("data-rwindow"))||0;
  var on=runeFilter.win!==w;runeFilter.win=on?w:0;runeShown=24;
  wBtns.forEach(function(x){
   x.setAttribute("aria-pressed",on&&x===b?"true":"false");});
  paintRuneRows();paintTilesOnly();});});
 if(more)more.addEventListener("click",function(){
  runeShown+=24;paintRuneRows();});}
/* ---- FORGE Mint rune picker ---- */
var fgWired=false,fgPick=null;
function fgEls(){
 var form=document.querySelector?
  document.querySelector('form[data-runespanel="mint"]'):null;
 return {form:form,
  input:form&&form.querySelector?
   form.querySelector('input[name="rune"]'):null,
  dd:document.getElementById("fg-rune-dd"),
  note:document.getElementById("fg-mint-note"),
  browse:document.getElementById("fg-rune-browse")};}
function fgTermsLine(r){
 var t=r.terms;
 if(!t)return "etch record only \u00b7 no mint terms";
 if(t.mintable)return "Mintable \u00b7 "+val(t.amount)+
  " per mint \u00b7 cap "+val(t.cap);
 return "Finished \u00b7 supply "+val(r.supply);}
function fgNote(){
 var E=fgEls();if(!E.note)return;
 var r=fgPick;E.note.textContent="";
 if(!r){E.note.textContent=
  "Progress shows here once a rune is selected.";return;}
 var head=document.createElement("span");head.className="fg-pick-head";
 var av=document.createElement("span");av.className="fg-pick-logo";
 var ln=window.__katPreview?
  window.__katPreview.logoNode(r,str(r.spacedName||r.name),true):null;
 if(ln){ln.style.width="100%";ln.style.height="100%";av.appendChild(ln);}
 else av.textContent=typeof r.symbol==="string"&&r.symbol?r.symbol:
  (str(r.spacedName||r.name).replace(/[^A-Za-z0-9]/g,"").charAt(0)||"R")
  .toUpperCase();
 head.appendChild(av);
 var nm=document.createElement("b");nm.className="fg-pick-name";
 nm.textContent=str(r.spacedName||r.name);head.appendChild(nm);
 head.appendChild(document.createTextNode(" \u00b7 "+val(r.id)));
 var x=document.createElement("button");x.type="button";
 x.className="fg-pick-clear";x.textContent="\u2715 Clear";
 x.setAttribute("aria-label","Clear selected rune");
 x.addEventListener("click",function(){fgClear();});
 head.appendChild(x);E.note.appendChild(head);
 var meta=document.createElement("span");meta.className="fg-pick-meta";
 meta.textContent="mints "+val(r.mints)+" \u00b7 supply "+
  val(r.supply)+" \u00b7 "+fgTermsLine(r);
 E.note.appendChild(meta);
 var pct=runeProgress(r);
 if(pct!=null){
  var bar=document.createElement("span");bar.className="rt-pbar fg-pbar";
  var fill=document.createElement("i");fill.style.width=pct+"%";
  bar.appendChild(fill);E.note.appendChild(bar);
  var pt=document.createElement("span");pt.className="fg-pick-meta";
  pt.textContent=pct.toFixed(2)+"% minted";E.note.appendChild(pt);}}
function fgMatches(){
 var E=fgEls();if(!E.input)return[];
 var q=E.input.value.trim().toLowerCase();if(!q)return[];
 var list=runeCache&&runeCache.ok?runeCache.list:[];
 return list.filter(function(r){
  var nm=str(r.spacedName||r.name).toLowerCase(),
   un=nm.replace(/[\u2022\u00b7.\s-]/g,""),
   qq=q.replace(/[\u2022\u00b7.\s-]/g,"");
  return nm.indexOf(q)>=0||(qq&&un.indexOf(qq)>=0)||
   String(r.id||"").toLowerCase().indexOf(q)>=0;});}
function fgRenderDd(){
 var E=fgEls();if(!E.dd||!E.input)return;
 var q=E.input.value.trim();
 E.dd.textContent="";
 if(!q||(fgPick&&q===String(fgPick.id))){
  E.dd.hidden=true;E.input.setAttribute("aria-expanded","false");return;}
 if(!runeCache){
  var h=document.createElement("div");h.className="fg-dd-hint";
  h.textContent="Live runes connecting \u2014 UNKNOWN until the gateway answers.";
  E.dd.appendChild(h);E.dd.hidden=false;return;}
 var ms=fgMatches();
 if(!ms.length){
  var h2=document.createElement("div");h2.className="fg-dd-hint";
  h2.textContent="No KatRune matches \u2014 browse the KATRUNES tab.";
  E.dd.appendChild(h2);E.dd.hidden=false;return;}
 ms.forEach(function(r){
  var b=document.createElement("button");b.type="button";
  b.className="fg-dd-row";b.setAttribute("role","option");
  b.setAttribute("aria-label","Select rune "+
   str(r.spacedName||r.name)+", ID "+val(r.id));
  var av=document.createElement("span");av.className="fg-dd-logo";
  var ln=window.__katPreview?
   window.__katPreview.logoNode(r,str(r.spacedName||r.name),true):null;
  if(ln){ln.style.width="100%";ln.style.height="100%";av.appendChild(ln);}
  else{av.textContent=typeof r.symbol==="string"&&r.symbol?r.symbol:
   (str(r.spacedName||r.name).replace(/[^A-Za-z0-9]/g,"").charAt(0)||"R")
   .toUpperCase();av.title="No logo etched \u2014 honest initial";}
  b.appendChild(av);
  var tx=document.createElement("span");tx.className="fg-dd-tx";
  var nm=document.createElement("span");nm.className="fg-dd-name";
  nm.textContent=str(r.spacedName||r.name);tx.appendChild(nm);
  var id=document.createElement("small");id.textContent=val(r.id);
  tx.appendChild(id);b.appendChild(tx);
  b.addEventListener("mousedown",function(ev){
   if(ev&&ev.preventDefault)ev.preventDefault();});
  b.addEventListener("click",function(){fgSelect(r);});
  E.dd.appendChild(b);});
 E.dd.hidden=false;E.input.setAttribute("aria-expanded","true");}
function fgSelect(r){
 fgPick=r;var E=fgEls();
 if(E.input){E.input.value=String(r.id||"");
  try{E.input.dispatchEvent(new Event("input",{bubbles:true}));}
  catch(e){}
  try{E.input.dispatchEvent(new Event("change",{bubbles:true}));}
  catch(e){}}
 if(E.dd)E.dd.hidden=true;
 fgNote();}
function fgClear(){
 fgPick=null;var E=fgEls();
 if(E.input)E.input.value="";
 fgNote();fgRenderDd();
 if(E.input&&E.input.focus)E.input.focus();}
function fgRefresh(){
 var E=fgEls();
 if(fgPick&&E.input&&E.input.value.trim()!==String(fgPick.id))
  fgPick=null;
 fgNote();fgRenderDd();}
function fgWire(){
 if(fgWired)return;
 var E=fgEls();
 if(!E.input||!E.dd)return;
 fgWired=true;
 E.input.addEventListener("input",function(){
  if(fgPick&&E.input.value.trim()!==String(fgPick.id))fgPick=null;
  fgNote();fgRenderDd();});
 E.input.addEventListener("focus",function(){fgRenderDd();});
 E.input.addEventListener("blur",function(){
  setTimeout(function(){
   var d=document.getElementById("fg-rune-dd");
   if(d)d.hidden=true;},150);});
 if(E.browse)E.browse.addEventListener("click",function(){
  var carry=fgPick?str(fgPick.spacedName||fgPick.name):
   E.input.value.trim();
  gotoPanel("runes");
  var mk=document.querySelector?
   document.querySelector('[data-sfview="markets"]'):null;
  if(mk&&mk.click)mk.click();
  runeFilter.status="all";runeFilter.win=0;runeShown=24;
  document.querySelectorAll("[data-rstatus]").forEach(function(x){
   x.setAttribute("aria-pressed",
    x.getAttribute("data-rstatus")==="all"?"true":"false");});
  document.querySelectorAll("[data-rwindow]").forEach(function(x){
   x.setAttribute("aria-pressed","false");});
  var q=document.getElementById("rt-q");
  if(q){q.value=carry;runeFilter.q=carry;
   paintRuneRows();paintTilesOnly();
   if(q.focus)q.focus();}
  else{runeFilter.q=carry;paintRuneRows();paintTilesOnly();}});
 fgNote();}
window.__katForgePick=fgSelect;
function renderRunes(rr){
 var ok=!!(rr&&rr.status===200&&rr.data&&Array.isArray(rr.data.runes));
 var list=ok?sortLatest(rr.data.runes,true):[];
 var total=ok&&typeof rr.data.runeCount==="number"?
  rr.data.runeCount:list.length;
 runeCache={ok:ok,list:list,total:total};
 window.__katRunes=list;
 rtWire();fgWire();
 paintRuneRows();paintTilesOnly();
 sfRender(list,total,ok,ok?rr.data.indexerHeight:null);
 fgRefresh();
 /* Marketplace-aware stats: real floor/count from live listings;
    NOT LISTED only when no rune truly has an active listing.
    Only fetched when the rune list itself answered (the pre-2026-
    12-26 code returned before this fetch on !ok \u2014 preserved). */
 if(!ok)return;
 get("/markets/listings?status=active").then(function(res){
  var ls=res&&res.status===200&&res.data&&
   Array.isArray(res.data.listings)?res.data.listings:null;
  sfMarket(ls);}).catch(function(){sfMarket(null);});}
function renderInsc(n){var ord=document.getElementById("live-insc-ord");
 var notes=document.querySelectorAll(".live-insc-note");
 if(n===null){if(ord)ord.textContent="Gateway unreachable \u2014 live inscriptions UNKNOWN.";
  notes.forEach(function(note){note.textContent="gateway unreachable \u2014 UNKNOWN";});return;}
 var t=n===0?"0 inscriptions on KAT testnet yet \u2014 honest empty. No collections to rank; floor/volume UNKNOWN, never invented. Inscribe the first in Forge.":
  n+" inscription"+(n===1?"":"s")+" indexed on KAT testnet. Floor/volume UNKNOWN \u2014 never invented.";
 if(ord)ord.textContent=t;
 notes.forEach(function(note){note.textContent=n===0?
  "0 inscriptions on KAT testnet yet \u2014 honest empty":
  n+" inscription"+(n===1?"":"s")+" indexed on KAT testnet";});}
function inscBox(t){document.querySelectorAll(".live-insc-list").forEach(function(e){
 e.textContent="";var d=document.createElement("div");d.className="mk-empty";
 d.style.gridColumn="1/-1";d.textContent=t;e.appendChild(d);});}
function inscUrl(i){var u=i&&typeof i.contentUrl==="string"?i.contentUrl:"";
 if(/^\\/content\\/[0-9a-fA-F]{64}i\\d+$/.test(u))return gw+u;
 if(i&&/^[0-9a-fA-F]{64}i\\d+$/.test(String(i.id||"")))
  return gw+"/content/"+String(i.id).toLowerCase();return null;}
function renderInscTiles(res){
 if(!res||res.status!==200||!res.data||
    !Array.isArray(res.data.inscriptions)){
  inscBox("Live inscription tiles UNKNOWN \u2014 gateway did not "+
   "serve the inscription list. Nothing is invented.");return;}
 var list=sortLatest(res.data.inscriptions,false);
 var total=typeof res.data.inscriptionCount==="number"?
  res.data.inscriptionCount:list.length;
 if(!list.length){inscBox("0 inscriptions on KAT testnet yet "+
  "\u2014 honest empty. Inscribe the first in Forge.");return;}
 document.querySelectorAll(".live-insc-list").forEach(function(e){
  e.textContent="";
  list.slice(0,24).forEach(function(i){
   var url=inscUrl(i),n=inscNumber(i),ct=str(i.contentType);
   var valid=/^[0-9a-fA-F]{64}i\\d+$/.test(String(i.id||""));
   registerLive(inscEntry(i,url));
   var tile=document.createElement(valid?"button":"div");
   if(valid)tile.type="button";
   tile.className="ix-tile";
   tile.title="Inscription "+numLabel(n)+" \u00b7 ID "+val(i.id)+
    " \u00b7 height "+num(i.height)+" \u00b7 owner "+val(i.owner);
   tile.setAttribute("aria-label","Open inscription "+numLabel(n)+
    " detail, ID "+val(i.id));
   if(valid)tile.addEventListener("click",function(){
    registerLive(inscEntry(i,url));
    openLive("ordinals",String(i.id).toLowerCase());});
   var pk=window.__katPreview?window.__katPreview.kind(ct):"other";
   var thumb=(pk==="image"||pk==="video"||pk==="html"||pk==="text")&&window.__katPreview?
    window.__katPreview.node({ct:ct,url:url,thumb:true,
     preview:url?url.replace("/content/","/preview/"):null,
     name:"Inscription "+numLabel(n)}):null;
   if(thumb)tile.appendChild(thumb);
   else{var g=document.createElement("span");g.className="ix-glyph";
    g.setAttribute("aria-hidden","true");
    g.textContent=pk==="html"?"</>":pk==="audio"?"\u266a":
     pk==="text"?"\u2261":ct==="UNKNOWN"?"?":ct.charAt(0).toUpperCase();
    tile.appendChild(g);}
   var tag=document.createElement("span");tag.className="ix-tag";
   tag.textContent=numLabel(n)+" \u00b7 LIVE \u00b7 h"+num(i.height);
   tile.appendChild(tag);
   var cap=document.createElement("span");cap.className="ix-cap";
   cap.textContent=numLabel(n)+" \u00b7 "+ct+
    (pk==="html"?" \u00b7 tap: sandboxed HTML":
     pk==="audio"||pk==="video"?" \u00b7 tap: play":
     pk==="text"?" \u00b7 tap: read":"");
   var s1=document.createElement("small");
   s1.textContent=(typeof i.size==="number"?i.size+" B":"size UNKNOWN")+
    " \u00b7 height "+num(i.height)+" \u00b7 "+
    num(i.confirmations)+" conf";
   cap.appendChild(s1);
   var s2=document.createElement("small");
   s2.textContent="ID "+short(val(i.id))+" \u00b7 owner "+
    (typeof i.owner==="string"&&i.owner?short(i.owner):"UNKNOWN");
   cap.appendChild(s2);tile.appendChild(cap);e.appendChild(tile);});
  if(total>24||list.length>24){
   var m=document.createElement("div");m.className="mk-empty";
   m.style.gridColumn="1/-1";
   m.textContent="Showing latest "+Math.min(24,list.length)+
    " of "+total+" inscriptions.";
   e.appendChild(m);}});}
function homeUnknown(){renderRunes(null);renderInsc(null);renderInscTiles(null);["hm-h","hm-m","hm-r","hm-eco-h","hm-eco-m","hm-eco-i","hm-eco-fee","ex-height","ex-mempool","ex-insc","ex-runes"].forEach(function(id){setHome(id,"UNKNOWN");});
 setHome("ex-height-sub","(gateway offline \u2014 UNKNOWN)");
 setHome("hm-s","Gateway unreachable \u2014 UNKNOWN \u00b7 Mainnet not live");}
function setNet(text,off,title){if(!netEl)return;netEl.textContent=text;
 netEl.className="hm-netstat"+(off?" off":"");
 if(netEl.setAttribute)netEl.setAttribute("title",title);}
if(!gw){homeUnknown();setNet("\\u25cf gateway UNKNOWN",true,
 "No gateway configured \\u2014 live height/peers UNKNOWN");return;}
[["#panel-explorer form[data-lookup]","ex-search-out","Explorer"],
 ["#panel-mempool form[data-lookup]","mp-search-out","Mempool"]]
.forEach(function(cfg){
 var form=document.querySelector(cfg[0]);
 if(!form)return;
 form.addEventListener("submit",function(){
  var input=form.querySelector("input[name=q]");
  var q=input?input.value.trim():"";
  if(q)lookup(q,document.getElementById(cfg[1]),cfg[2]);});});
var anchor=document.getElementById("ex-search-out");
var statusEl=null;
if(anchor&&anchor.parentNode){
 statusEl=document.createElement("div");
 statusEl.className="out";statusEl.id="ex-live-status";
 statusEl.setAttribute("aria-live","polite");
 statusEl.style.marginTop="12px";
 statusEl.textContent="Live chain status: connecting to gateway"+
  "\\u2026 (testnet)";
 anchor.parentNode.insertBefore(statusEl,anchor.nextSibling);}
function fetchGenesis(){
 genesisAt=Date.now();
 return get("/block/0").then(function(res){
  var h=res.data&&res.data.block?res.data.block.hash:null;
  if(typeof h==="string"){genesisHash=h;updateIdentity();}
 }).catch(function(){});}
fetchGenesis();

/* Light-client presence (2026-12-22): gateway-visible screens
   (TV/phone wallet heartbeats, 90s window). NOT P2P peers, do
   not relay blocks — shown separate, never merged with peers. */
var lightEl=document.getElementById("hm-lightstat");
function setLight(text,off,title){if(!lightEl)return;lightEl.textContent=text;
 lightEl.className="hm-lightstat"+(off?" off":"");
 if(lightEl.setAttribute)lightEl.setAttribute("title",title);}
function pollPresence(){
 get("/api/presence").then(function(res){
  var d=res.status===200?res.data:null;
  var n=d&&typeof d.light_clients_online==="number"&&isFinite(d.light_clients_online)&&d.light_clients_online>=0?Math.floor(d.light_clients_online):null;
  if(n===null){setLight("Light clients online: UNKNOWN",true,
   "Presence registry did not answer — light clients UNKNOWN. Gateway-visible screens only, NOT P2P peers.");return;}
  var dev=d.by_device&&typeof d.by_device==="object"?Object.keys(d.by_device).filter(function(k){return typeof d.by_device[k]==="number";}).map(function(k){return k+" "+d.by_device[k];}).join(", "):"";
  setLight("Light clients online: "+n,false,
   "Light clients online: "+n+(dev?" ("+dev+")":"")+" — gateway-visible screens seen in last "+
   (typeof d.window_seconds==="number"?d.window_seconds:90)+"s. NOT P2P peers, do not relay blocks; separate from node peer count.");
 }).catch(function(){setLight("Light clients online: UNKNOWN",true,
  "Presence registry unreachable — light clients UNKNOWN. Gateway-visible screens only, NOT P2P peers.");});}
var statusFails=0,lastStatus=null,lastStatusAt=0,pollTick=0,statusTimer=null,statusBusy=false;
function schedStatus(ms){if(statusTimer)clearTimeout(statusTimer);statusTimer=setTimeout(pollStatus,ms);}
function pollStatus(){
 if(statusBusy)return;statusBusy=true;
 pollPresence();
 get("/status").then(function(res){
  if(res.status!==200||!res.data){var e=new Error("http "+res.status);
   e.status=res.status;e.retryAfter=res.retryAfter;throw e;}
  var d=res.data;statusFails=0;lastStatus=d;lastStatusAt=Date.now();pollTick++;
  chainName=typeof d.chain==="string"?d.chain:"";
  statusHeight=typeof d.height==="number"?d.height:null;
  statusBestHash=typeof d.bestHash==="string"?d.bestHash:"";
  updateIdentity();
  if(Date.now()-genesisAt>300000)fetchGenesis();
  setNet("\\u25cf h"+num(d.height)+" \\u00b7 "+num(d.peers)+" peers",
   d.chain!=="test",
   "Live KAT "+str(d.chain)+" anchor \\u00b7 height "+num(d.height)+
   " \\u00b7 peers "+num(d.peers)+" connected via anchor \\u00b7 indexer "+
   str(d.indexerState)+" \\u00b7 "+identity);
  setHome("hm-h",num(d.height));setHome("hm-eco-h",num(d.height));
  setHome("ex-height",num(d.height));
  setHome("ex-height-sub","(live testnet \u00b7 indexer "+str(d.indexerState)+" @ "+num(d.indexerHeight)+" - updated "+new Date().toLocaleTimeString()+")");
  setHome("hm-m",num(d.mempoolTx));setHome("hm-eco-m",num(d.mempoolTx));
  setHome("ex-mempool",num(d.mempoolTx));
  var insc=typeof d.inscriptionCount==="number"?d.inscriptionCount:
   typeof d.inscriptionsCount==="number"?d.inscriptionsCount:
   typeof d.inscriptions==="number"?d.inscriptions:
   Array.isArray(d.inscriptions)?d.inscriptions.length:null;
  setHome("ex-insc",insc===null?"UNKNOWN":String(insc));
  setHome("hm-eco-i",insc===null?"UNKNOWN":String(insc));
  setHome("hm-eco-fee",typeof d.feeRateSatPerVb==="number"&&d.feeRateSatPerVb>0?"~"+d.feeRateSatPerVb+" Katoshi/vB":"UNKNOWN");
  setHome("hm-s","Live testnet \u00b7 indexer "+str(d.indexerState)+" @ "+num(d.indexerHeight)+" \u00b7 Mainnet not live \u00b7 multi-gateway cross-check (RAK reads degraded parity)");
  renderInsc(insc);
  if(pollTick%2===1)get("/inscriptions").then(function(ir){
   if(ir.status===200&&ir.data&&Array.isArray(ir.data.inscriptions)&&
    typeof ir.data.inscriptionCount==="number"){
    setHome("ex-insc",String(ir.data.inscriptionCount));
    setHome("hm-eco-i",String(ir.data.inscriptionCount));
    renderInsc(ir.data.inscriptionCount);}
   renderInscTiles(ir);
  }).catch(function(){renderInscTiles(null);});
  if(pollTick%2===1)get("/runes").then(function(rr){
   var rc=rr.status===200&&rr.data&&typeof rr.data.runeCount==="number"?String(rr.data.runeCount):"UNKNOWN";
   setHome("hm-r",rc);setHome("ex-runes",rc);renderRunes(rr);
  }).catch(function(){setHome("hm-r","UNKNOWN");setHome("ex-runes","UNKNOWN");renderRunes(null);});
  if(statusEl)statusEl.textContent=
   "Live chain status \\u2014 chain: "+str(d.chain)+
   (d.chain==="test"?"":" (expected test)")+
   " \\u00b7 height "+num(d.height)+
   " \\u00b7 best "+short(str(d.bestHash))+
   " \\u00b7 peers "+num(d.peers)+
   " \\u00b7 mempool "+num(d.mempoolTx)+" tx"+
   " \\u00b7 indexer "+str(d.indexerState)+" @ "+num(d.indexerHeight)+
   "\\nSource: primary gateway cross-checked vs gateway2/3 RAK witness (non-primary reads DEGRADED PARITY), "+identity+
   (genesisNote?"; "+genesisNote:"")+
   ". Testnet coins have no value; no price or market data.";
  if(statusEl)statusEl.style.color=identityState==="mismatch"?"#e8323a":"";
  statusBusy=false;schedStatus(15000);
 }).catch(function(e){
  statusBusy=false;
  statusFails++;
  var wait=backoff(statusFails,e&&e.retryAfter);
  var recon=transient(e&&e.status)&&statusFails<5;
  if(lastStatus&&recon){
   setNet("\\u25cf reconnecting \\u00b7 h"+num(lastStatus.height)+
    " \\u00b7 "+num(lastStatus.peers)+" peers (last known)",true,
    "Gateway busy/unreachable (HTTP "+((e&&e.status)||"network")+
    ") \\u2014 reconnecting, showing last known height/peers from "+
    new Date(lastStatusAt).toLocaleTimeString());
   setHome("ex-height-sub","(STALE - last known h"+num(lastStatus.height)+" - "+Math.max(0,Math.round((Date.now()-lastStatusAt)/1000))+"s ago - reconnecting)");
   setHome("hm-s","STALE - last known height "+num(lastStatus.height)+" - gateway reconnecting - Mainnet not live");
   if(statusEl)statusEl.textContent=
    "Live chain status: reconnecting\\u2026 gateway answered HTTP "+
    ((e&&e.status)||"network error")+" (rate-limited or restarting)"+
    " \\u00b7 showing last known height "+num(lastStatus.height)+
    " from "+new Date(lastStatusAt).toLocaleTimeString()+
    " \\u00b7 retry in "+Math.round(wait/1000)+"s. Not offline, nothing invented.";
  }else if(recon){
   setNet("\\u25cf reconnecting \\u00b7 UNKNOWN",true,
    "Gateway busy/unreachable \\u2014 reconnecting, live height UNKNOWN");
   if(statusEl)statusEl.textContent=
    "Live chain status: reconnecting\\u2026 gateway HTTP "+
    ((e&&e.status)||"network error")+" \\u00b7 retry in "+
    Math.round(wait/1000)+"s. Live values UNKNOWN until it answers.";
  }else{
   homeUnknown();
   setNet("\\u25cf offline \\u00b7 UNKNOWN",true,
    "Gateway unreachable \\u2014 live height/peers UNKNOWN, retrying");
   if(statusEl)statusEl.textContent=
    "Live chain status: gateway offline after "+statusFails+
    " tries \\u2014 live height UNKNOWN. Gateway: "+gw+
    " \\u00b7 retry in "+Math.round(wait/1000)+"s\\u2026";}
  schedStatus(wait);});}
/* Live mempool cubes: fee-band buckets + projected blocks from
   gateway /api/mempool (ancestor feerate, CPFP-aware). Honest
   empty/offline states; textContent only for gateway data. */
var mpPanel=document.getElementById("panel-mempool");
function mpEl(tag,cls,text){var e=document.createElement(tag);
 if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function fmtRate(r){return typeof r==="number"&&isFinite(r)?
 (r>=100?Math.round(r):Math.round(r*10)/10):"UNKNOWN";}
function drawCubes(cv,buckets,next){
 var dpr=window.devicePixelRatio||1;
 var w=cv.clientWidth||320,h=210;
 cv.width=w*dpr;cv.height=h*dpr;
 var x=cv.getContext("2d");x.scale(dpr,dpr);x.clearRect(0,0,w,h);
 x.fillStyle="#000";x.fillRect(0,0,w,h);
 var items=buckets.map(function(b){return{label:(b.maxFeeRate===null?
   b.minFeeRate+"+":b.minFeeRate+"-"+b.maxFeeRate)+" Katoshi/vB",
  sub:b.txCount+" tx \\u00b7 "+b.totalVsize+" vB",v:b.totalVsize,
  rate:b.minFeeRate};});
 if(next)items.push({label:"NEXT BLOCK",sub:next.txCount+" tx \\u00b7 "+
  next.fillPct+"% full",v:Math.max(next.totalVsize,1),rate:999,next:true});
 if(!items.length){x.fillStyle="#9fb3c8";x.font="14px system-ui";
  x.textAlign="center";x.fillText("Mempool empty \\u2014 no cubes",w/2,h/2);
  x.font="12px system-ui";
  x.fillText("Unconfirmed txs will stack here by fee rate",w/2,h/2+20);return;}
 var maxV=Math.max.apply(null,items.map(function(i){return i.v;}));
 var slot=w/items.length,bw=Math.min(74,slot*0.58),depth=14,base=h-42;
 items.forEach(function(it,i){
  var bh=26+Math.sqrt(it.v/maxV)*108;
  var cx=slot*i+slot/2-bw/2,top=base-bh;
  var hot=it.next||it.rate>=5,dim=!it.v;
  var pal=dim?["#1c1c1c","#333","#111","#555"]:hot?
   ["#160002","#e10618","#5c060e","#ff3b47"]:
   ["#000","#00e5ff","#06333d","#00e5ff"];
  x.fillStyle=pal[0];
  x.fillRect(cx,top,bw,bh);
  x.fillStyle=pal[1];
  x.beginPath();x.moveTo(cx,top);x.lineTo(cx+depth,top-depth);
  x.lineTo(cx+bw+depth,top-depth);x.lineTo(cx+bw,top);x.closePath();x.fill();
  x.fillStyle=pal[2];
  x.beginPath();x.moveTo(cx+bw,top);x.lineTo(cx+bw+depth,top-depth);
  x.lineTo(cx+bw+depth,base-depth);x.lineTo(cx+bw,base);x.closePath();x.fill();
  x.strokeStyle=pal[3];x.lineWidth=hot?2:1;x.strokeRect(cx,top,bw,bh);
  x.fillStyle=dim?"#888":hot?"#ff8b93":"#a5f3fc";x.textAlign="center";x.font="bold 11px system-ui";
  x.fillText(it.label,slot*i+slot/2,base+16);
  x.fillStyle="#9fb3c8";x.font="10px system-ui";
  x.fillText(it.sub,slot*i+slot/2,base+30);});
 x.fillStyle="#9fb3c8";x.font="10px system-ui";x.textAlign="left";
 x.fillText("low fee \\u2192",6,14);x.textAlign="right";
 x.fillText("\\u2192 high fee / next block",w-6,14);}
function renderMempool(d){
 if(!mpPanel)return;
 var net=mpPanel.querySelector(".mp-net");
 if(net)net.textContent="KAT \\u00b7 TESTNET LIVE";
 var src=document.getElementById("mp-source");
 var cubes=mpPanel.querySelector(".mp-cuberow")||mpPanel.querySelector(".mp-cubes");
 var wrap=document.getElementById("mp-live");
 if(!wrap&&cubes&&cubes.parentNode){wrap=mpEl("div");wrap.id="mp-live";
  cubes.parentNode.insertBefore(wrap,cubes);}
 if(!wrap)return;
 wrap.textContent="";
 if(!d){wrap.appendChild(mpEl("p","mp-note","Mempool UNKNOWN \\u2014 gateway offline. Retrying\\u2026"));return;}
 var cv=document.createElement("canvas");
 cv.style.cssText="width:100%;height:210px;display:block;border-radius:10px";
 cv.setAttribute("aria-label","Mempool fee-band cubes");
 wrap.appendChild(cv);
 var buckets=Array.isArray(d.buckets)?d.buckets:[];
 var blocks=Array.isArray(d.projectedBlocks)?d.projectedBlocks:[];
 drawCubes(cv,buckets,blocks[0]&&blocks[0].txCount?blocks[0]:null);
 if(Array.isArray(d.txs)&&d.txs.length){
  wrap.appendChild(mpEl("div","mp-h","UNCONFIRMED TRANSACTIONS \\u00b7 HIGHEST FEE FIRST"));
  var list=mpEl("div","mp-card");
  d.txs.slice(0,20).forEach(function(t){
   var row=mpEl("div",null,fmtRate(t.ancestorFeeRate)+" Katoshi/vB \\u00b7 "+
    num(t.vsize)+" vB \\u00b7 "+num(t.feeSat)+" Katoshi fee \\u00b7 "+short(str(t.txid))+
    (t.depends?" \\u00b7 depends on "+t.depends:""));
   row.style.cssText="padding:6px 2px;border-bottom:1px solid rgba(255,255,255,.08);font-size:13px;overflow-wrap:anywhere";
   list.appendChild(row);});
  wrap.appendChild(list);}}
var mpHad=false;
function pollMempool(){
 if(document.hidden){setTimeout(pollMempool,30000);return;}
 get("/api/mempool").then(function(res){
  if(res.status===200&&res.data&&res.data.ok){mpHad=true;renderMempool(res.data);}
  else if(mpHad&&transient(res.status)){var s=document.getElementById("mp-source");
   if(s)s.textContent="Reconnecting\\u2026 gateway HTTP "+res.status+" \u2014 showing last known mempool, retrying.";}
  else renderMempool(null);
 }).catch(function(){if(!mpHad)renderMempool(null);})
 .then(function(){setTimeout(pollMempool,30000);});}
/* Latest blocks + txs + mempool summary (Bitcoin-explorer
   style), live from gateway, click-through to detail. */
var exLive=null,exHad=false;
var exParent=statusEl&&(statusEl.parentNode||
 (anchor&&anchor.parentNode));
if(exParent&&document.createElement){
 exLive=document.createElement("div");exLive.className="out";
 exLive.id="ex-live-lists";exLive.style.marginTop="12px";
 exLive.textContent="Latest blocks / transactions: loading\u2026";
 exParent.insertBefore(exLive,statusEl.nextSibling);}
function exSection(title){
 var h=el("div",null,title);
 h.style.cssText="font-weight:700;margin:12px 0 4px";return h;}
function exRow(){var r=el("div");r.style.cssText=
 "padding:5px 0;border-bottom:1px solid rgba(255,255,255,.07);overflow-wrap:anywhere";
 return r;}
function renderLatest(blocks,txs,mp){
 if(!exLive)return;exLive.textContent="";
 detailOut=document.getElementById("ex-search-out")||detailOut;
 detailLabel="Explorer";
 exLive.appendChild(exSection("MEMPOOL"));
 var mr=exRow();
 if(mp&&mp.ok){mr.appendChild(el("span",null,
  num(mp.total)+" unconfirmed tx \u00b7 "+num(mp.totalVsize)+
  " vB \u00b7 fees "+katS(mp.totalFeeSat)+
  (mp.feeRate?" \u00b7 "+num(mp.feeRate.min)+"\u2013"+
   num(mp.feeRate.max)+" Katoshi/vB":"")+
  " \u00b7 see Mempool tab for cubes"));}
 else mr.appendChild(el("span",null,"Mempool UNKNOWN \u2014 gateway offline."));
 exLive.appendChild(mr);
 if(mp&&Array.isArray(mp.txs))mp.txs.slice(0,5).forEach(function(t){
  var r=exRow();r.appendChild(navBtn(short(str(t.txid)),t.txid,t.txid));
  r.appendChild(el("span",null," unconfirmed \u00b7 "+
   num(t.ancestorFeeRate)+" Katoshi/vB \u00b7 "+num(t.vsize)+" vB"));
  exLive.appendChild(r);});
 exLive.appendChild(exSection("LATEST BLOCKS"));
 if(!blocks)exLive.appendChild(el("div",null,
  "Latest blocks UNKNOWN \u2014 gateway offline."));
 else if(!blocks.length)exLive.appendChild(el("div",null,"No blocks yet."));
 else blocks.forEach(function(b){
  var r=exRow();
  r.appendChild(navBtn("#"+num(b.height),String(b.height),
   str(b.hash)));
  r.appendChild(el("span",null," \u00b7 "+ago(b.time)+
   " \u00b7 "+num(b.nTx)+" tx \u00b7 "+num(b.size)+" B \u00b7 fees "+
   katS(b.totalFeesSat)+" \u00b7 miner "));
  if(b.miner)r.appendChild(navBtn(short(b.miner),b.miner,b.miner));
  else r.appendChild(el("span",null,"UNKNOWN"));
  exLive.appendChild(r);});
 exLive.appendChild(exSection("LATEST TRANSACTIONS"));
 if(!txs)exLive.appendChild(el("div",null,
  "Latest transactions UNKNOWN \u2014 gateway offline."));
 else if(!txs.length)exLive.appendChild(el("div",null,"No transactions yet."));
 else txs.forEach(function(t){
  var r=exRow();r.appendChild(navBtn(short(str(t.txid)),t.txid,t.txid));
  r.appendChild(el("span",null," \u00b7 h"+num(t.height)+
   (t.coinbase?" coinbase":"")+" \u00b7 out "+katS(t.totalOutSat)+
   (t.coinbase?"":" \u00b7 fee "+num(t.feeRateSatPerVb)+" Katoshi/vB")+
   " \u00b7 "+num(t.confirmations)+" conf"));
  exLive.appendChild(r);});}
function pollExplorer(){
 if(!exLive)return;
 if(document.hidden){setTimeout(pollExplorer,30000);return;}
 Promise.all([
  get("/blocks?limit=10").then(function(r){
   return r.status===200&&r.data&&Array.isArray(r.data.blocks)?
    r.data.blocks:null;}).catch(function(){return null;}),
  get("/txs?limit=10").then(function(r){
   return r.status===200&&r.data&&Array.isArray(r.data.txs)?
    r.data.txs:null;}).catch(function(){return null;}),
  get("/api/mempool").then(function(r){
   return r.status===200&&r.data&&r.data.ok?r.data:null;})
   .catch(function(){return null;})
 ]).then(function(a){if(a[0]||a[1]||a[2]||!exHad){exHad=!!(a[0]||a[1]||a[2]);renderLatest(a[0],a[1],a[2]);}})
 .then(function(){setTimeout(pollExplorer,30000);});}
pollExplorer();
pollMempool();
pollStatus();
document.addEventListener("visibilitychange",function(){
 if(!document.hidden&&Date.now()-lastStatusAt>10000){pollStatus();pollExplorer();pollMempool();}});
window.addEventListener("pageshow",function(){
 if(Date.now()-lastStatusAt>10000){pollStatus();pollExplorer();pollMempool();}});
})();
`;
/* Generated output ships comment-free: single-file byte budget.
   Source comments above stay in this script for reviewers. */
/* Also drop line-only // comments BEFORE the newline join below:
   a lone // comment in embedded src (e.g. web-wallet) would
   otherwise comment out the rest of the joined script. */
/* .kat domains portal UI (testnet only): search/resolve/claim/My
   Domains against gateway GET /domains, /domain/<name.kat>,
   /address/<addr>/domains. Claim reuses the FORGE inscribe
   prepare -> wallet approve/sign -> broadcast flow: plain
   text/plain "name.kat", or JSON kat-domain claim when a URL
   record is given. First confirmed claim inscription wins; owner
   is the current inscription owner. Price is the inscription fee
   only (0.05 KAT/KB + network, tiny) — no extra domain price is
   invented; DeWayn's domain pricing is still open. Testnet names
   and coins have no value; mainnet is not live. Gateway answers
   are read tolerantly (domain object flat or nested, 404 =
   unclaimed) and anything else is honest UNKNOWN, never invented
   availability. Reserved names are blocked here and the gateway
   stays authoritative. */
const qrJs = readFileSync(join(root, 'src', 'qrcode-generator.js'), 'utf8');
const domainsCss = `.kd-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}.kd-row input{flex:1 1 200px;min-height:44px;font-size:16px;padding:8px 10px}.kd-row button{min-height:44px}.kd-list{display:grid;gap:8px;margin:10px 0}.kd-item{text-align:left;width:100%;min-height:44px;padding:10px 12px;word-break:break-all}.kd-item b{font-size:16px}.kd-drop{border:2px dashed #7a1620;border-radius:12px;padding:16px;text-align:center;margin:10px 0;cursor:pointer;min-height:44px}.kd-drop.kd-over{border-color:#e10618;background:#1a070a}.kd-code{width:100%;box-sizing:border-box;min-height:110px;max-height:190px;overflow:auto;font:13px ui-monospace,monospace;padding:10px}.kd-frame{border:0;background:#fff}.kd-preview-shell{overflow:auto;max-height:min(72vh,860px);border:1px solid #7a1620;border-radius:12px;background:#222;scrollbar-gutter:stable}.kd-preview-stage{position:relative;margin:0 auto;flex:0 0 auto}.kd-preview-stage iframe{position:absolute;left:0;top:0;border:0;background:#fff;transform-origin:0 0}.kd-preview-meta{font:12px ui-monospace,monospace;margin:6px 0;overflow-wrap:anywhere}.kd-wizard{border:1px solid #5c1a21;border-radius:14px;padding:12px;margin:12px 0;background:#120406}.kd-step{font-size:18px;font-weight:900;margin:14px 0 6px}.kd-step:first-child{margin-top:0}.kd-publishbar{position:sticky;bottom:0;z-index:8;background:#160507;border:2px solid #e10618;border-radius:14px;padding:10px;margin:12px 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center;box-shadow:0 -8px 24px rgba(0,0,0,.55)}.kd-publishbar button{flex:1 1 220px;min-height:58px;font-size:19px;font-weight:950;letter-spacing:.02em}.kd-publish-status{flex:1 1 100%;white-space:pre-wrap;overflow-wrap:anywhere}.kd-detailtabs{display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;position:sticky;top:0;z-index:7;background:#0d0304;padding:8px 0;scrollbar-width:thin}.kd-detailtab{flex:1 0 auto;min-height:48px;padding:8px 12px;border-radius:999px}.kd-detailtab[aria-selected="true"]{background:#e10618;color:#fff;border-color:#e10618;font-weight:900}.kd-detail-panel{padding:4px 0 8px}.kd-info{border:1px solid #5c1a21;border-radius:12px;padding:8px 10px;margin:10px 0;background:#160507}.kd-info summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:800}.kd-info div{white-space:pre-wrap;overflow-wrap:anywhere;padding:4px 0 8px}.kd-ownerline{border:1px solid #5c1a21;border-radius:10px;padding:10px;margin:10px 0;overflow-wrap:anywhere;white-space:pre-wrap}.kd-site-meta{white-space:pre-wrap;word-break:break-word;margin:8px 0}.kd-perm{border:2px solid #e10618;background:#2a0508;border-radius:12px;padding:12px;margin:10px 0;font-weight:700}.kd-preview-mobile .kd-preview-shell{max-width:430px;margin:0 auto}.kd-ver{flex:0 1 130px!important}.kd-detail{border:2px solid #7a1620;border-radius:16px;padding:16px;margin:12px 0;background:radial-gradient(560px 300px at 15% 0,rgba(225,6,24,.22),transparent),#0d0304}.kd-hero{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.kd-emblem{width:96px;height:96px;border-radius:50%;background:var(--kat-emblem) center/cover;border:2px solid #e10618;flex:0 0 auto}.kd-big{font-size:clamp(34px,8vw,56px);font-weight:900;overflow-wrap:anywhere;line-height:1.05}.kd-share{font-family:ui-monospace,monospace;word-break:break-all;background:#160507;border:1px solid #5c1a21;border-radius:10px;padding:10px;margin:12px 0}.kd-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin:12px 0}.kd-meta>div{background:#160507;border:1px solid #351016;border-radius:10px;padding:10px;word-break:break-all;white-space:pre-wrap}.kd-qr{background:#fff;padding:10px;border-radius:12px;width:196px;height:196px;margin:12px 0}.kd-qr canvas{width:176px;height:176px;display:block}.kd-subtabs{display:flex;gap:6px;flex-wrap:wrap;position:sticky;top:0;z-index:5;background:#0d0304;padding:8px 0}.kd-subtab{min-height:44px;padding:8px 14px;border-radius:999px}.kd-subtab[aria-selected="true"]{background:#e10618;color:#fff;border-color:#e10618;font-weight:800}.kd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;margin:12px 0}.kd-card{border:1px solid #5c1a21;border-radius:14px;overflow:hidden;background:#160507;cursor:pointer;text-align:left;padding:0;color:inherit;width:100%}.kd-card:focus-visible{outline:2px solid #e10618}.kd-thumb{height:150px;overflow:hidden;background:radial-gradient(300px 150px at 50% 0,rgba(225,6,24,.35),transparent),#0d0304;position:relative;pointer-events:none}.kd-thumb iframe{width:1280px;height:800px;border:0;transform:scale(.2);transform-origin:0 0;pointer-events:none;background:#fff}.kd-thumb .kd-emblem{width:72px;height:72px;margin:24px auto 6px}.kd-thumb .kd-nosite{text-align:center;font-weight:800;letter-spacing:.08em}.kd-cardbody{padding:10px 12px}.kd-badge{display:inline-block;padding:2px 8px;border-radius:999px;border:1px solid #7a1620;font-size:11px;font-weight:800}.kd-badge.site{background:#e10618;color:#fff}.kd-badge.cat{border-color:#8a6d1f;color:#ffd9a0}.kd-cat-chip[aria-pressed="true"]{background:#e10618;color:#fff;border-color:#e10618;font-weight:800}.kd-row select{min-height:44px;font-size:16px;padding:8px}.kd-cardbtns{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 12px}.kd-cardbtns button{min-height:44px}.kd-viewer{position:fixed;inset:0;z-index:9999;background:#050102;display:flex;flex-direction:column}.kd-viewer[hidden]{display:none}.kd-vbar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:8px;background:#160507;border-bottom:1px solid #5c1a21}.kd-vbar b{font-size:18px;margin-right:auto;overflow-wrap:anywhere}.kd-vbar button{min-height:44px}.kd-vwarn{padding:6px 10px;font-size:13px;background:#2a0508}.kd-vframe{flex:1;width:100%;border:0;background:#fff}.kd-vmsg{flex:1;display:grid;place-items:center;text-align:center;padding:20px}.kd-filters{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:10px 0}.kd-filters input,.kd-filters select{min-height:44px;font-size:16px;padding:8px}.kd-filters input{flex:1 1 180px}@media(max-width:640px){.kd-detail{padding:12px}.kd-emblem{width:64px;height:64px}.kd-big{font-size:36px}.kd-publishbar{bottom:64px}.kd-preview-shell{max-height:62vh}}
/* compact one-screen detail/publish (DeWayn 2026-12-25 doom-scroll fix) */
#panel-domains{max-width:880px;margin:0 auto}
#panel-domains.kd-focus>h2,#panel-domains.kd-focus>.kd-subtabs,#panel-domains.kd-focus>[data-kd-panel]{display:none!important}
.kd-detail{padding:10px;margin:6px 0}.kd-hero{gap:10px;position:sticky;top:0;z-index:6;background:#0d0304;padding:6px 0}
.kd-emblem{width:40px;height:40px}.kd-thumb .kd-emblem{width:48px;height:48px;margin:14px auto 4px}
.kd-big{font-size:clamp(22px,6vw,30px)}.kd-row{margin:6px 0;gap:6px}.kd-row button{min-height:40px}
.kd-wizard{padding:8px;margin:6px 0}.kd-step{font-size:14px;margin:8px 0 4px}
.kd-acc{border:1px solid #351016;border-radius:10px;margin:6px 0;background:#0d0304}
.kd-acc>summary{min-height:40px;display:flex;align-items:center;gap:6px;padding:4px 10px;cursor:pointer;font-weight:850;font-size:14px;list-style:none}
.kd-acc>summary::-webkit-details-marker{display:none}.kd-acc .kd-accbody{padding:2px 8px 8px}
.kd-drop{padding:10px;margin:6px 0}.kd-code{min-height:56px;max-height:96px}
.kd-preview-shell{max-height:46vh}.kd-preview-meta{margin:3px 0;font-size:11px}
.kd-info{padding:2px 8px;margin:6px 0}.kd-info summary{min-height:32px;font-size:13px}
.kd-ownerline{padding:6px 8px;margin:6px 0;font-size:13px}
.kd-publishbar{padding:8px;margin:8px 0;bottom:env(safe-area-inset-bottom,0px)}
.kd-publishbar button{flex:1 1 180px;min-height:48px;font-size:16px}
.kd-publish-status{font-size:13px}.kd-site-meta{margin:4px 0;font-size:13px}
.kd-pill{display:flex;align-items:center;gap:6px;background:#2a1a05;border:1px solid #b97a12;color:#ffd27a;border-radius:999px;padding:5px 8px 5px 12px;font-weight:750}
.kd-pill span{flex:1;min-width:0;overflow-wrap:anywhere;white-space:pre-wrap}.kd-checklist{border:1px solid #b97a12;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13px;line-height:1.45;background:#1a1002;white-space:pre-wrap;overflow-wrap:anywhere}
.kd-ibtn{flex:0 0 auto;width:32px;height:32px;min-height:32px!important;border-radius:50%;padding:0}
.kd-feetable{width:100%;border-collapse:collapse;font-size:14px}
.kd-feetable td{padding:3px 4px;border-bottom:1px solid #351016}
.kd-feetable td:last-child{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.kd-feetable tr:last-child td{border-bottom:0;font-weight:900}
.kd-recip{font-size:12px;opacity:.85;display:flex;align-items:center;gap:4px}
.kd-detailtabs{padding:4px 0}.kd-detailtab{min-height:40px;padding:6px 10px}
.kd-subtabs{padding:4px 0}.kd-subtab{min-height:40px;padding:6px 12px}
.kd-grid{grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;margin:8px 0}
.kd-thumb{height:104px}.kd-cardbody{padding:8px 10px}.kd-cardbtns{padding:0 10px 10px}
.kd-item{padding:8px 10px;min-height:40px}.kd-list{gap:6px;margin:6px 0}
.kd-meta{gap:6px;margin:6px 0}.kd-meta>div{padding:7px 9px;font-size:13px}
.kd-share{padding:7px 9px;margin:6px 0;font-size:13px}.kd-qr{width:156px;height:156px;margin:6px 0}.kd-qr canvas{width:136px;height:136px}
.kd-modal{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.72);display:grid;place-items:center;padding:16px}
.kd-modal[hidden]{display:none}.kd-modalbox{max-width:520px;width:100%;max-height:80vh;overflow:auto;background:#160507;border:1px solid #7a1620;border-radius:14px;padding:14px}
.kd-modalbox h3{margin:0 32px 8px 0}.kd-modalbox .kd-mtext{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px}
.kd-modalx{float:right;width:36px;height:36px;min-height:36px!important;border-radius:50%;padding:0}
/* true mobile focus mode (DeWayn phone screenshot 2026-12-25): detail open =
   slim bar (logo + h/peers) only; DataTrust/top tabs/hero chrome hidden */
@media(max-width:640px){
body.kd-focus-mode #gw-trust,body.kd-focus-mode nav.tabs,body.kd-focus-mode .hstat,body.kd-focus-mode .hm-lightstat,body.kd-focus-mode #hm-connect{display:none!important}
body.kd-focus-mode header{padding:6px 10px}
body.kd-focus-mode .bar{gap:8px;flex-wrap:nowrap}
body.kd-focus-mode .logo{font-size:15px;white-space:nowrap}
body.kd-focus-mode .hm-netstat{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
body.kd-focus-mode #panel-domains{padding:8px 8px calc(10px + env(safe-area-inset-bottom))}
body.kd-focus-mode .bottomnav button{padding:5px 2px 6px;font-size:11px;gap:1px}
body.kd-focus-mode .bottomnav button .ic{font-size:16px}
.kd-detail{padding:8px;margin:0;border-width:1px}
.kd-hero{flex-wrap:nowrap;gap:8px;padding:2px 0 6px;position:static}
.kd-emblem{width:36px;height:36px}
.kd-herotext{flex:1 1 auto;min-width:0}
.kd-big{font-size:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kd-herostatus{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kd-back{flex:0 0 auto;min-height:40px;padding:6px 12px}
.kd-detailtabs{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;overflow:visible;padding:4px 0}
.kd-detailtab{min-height:40px;padding:6px 2px;font-size:12px;border-radius:10px;white-space:nowrap;min-width:0}
.kd-wizard{padding:6px;margin:4px 0}
.kd-acc{margin:4px 0}.kd-acc>summary{min-height:36px;font-size:13px;padding:2px 8px}
.kd-acc .kd-accbody{padding:2px 6px 6px}
.kd-preview-controls{flex-wrap:nowrap;margin:4px 0}
.kd-preview-controls button{flex:1 1 0;min-width:0;min-height:40px;padding:6px 2px;font-size:13px;white-space:nowrap}
.kd-preview-shell{height:36vh;max-height:36vh}
.kd-publishbar{display:grid;grid-template-columns:1fr auto;gap:6px;padding:6px;margin:6px 0;bottom:calc(50px + env(safe-area-inset-bottom,0px))}
.kd-publishbar button{flex:none;min-height:48px;font-size:15px;padding:6px 10px;white-space:normal;line-height:1.15}
.kd-publish-status{grid-column:1/-1}
.kd-pill{border-radius:12px;padding:6px 6px 6px 10px;font-size:13px;line-height:1.3}
.kd-pill span{white-space:pre-wrap;overflow:visible}
.kd-modal{padding:10px}.kd-modalbox{padding:12px;max-height:84dvh}
.kd-modalbox h3{font-size:17px;overflow-wrap:anywhere;line-height:1.25}
.kd-feetable{font-size:13px}.kd-feetable td{padding:2px 4px}
.kd-row button{min-height:40px}
}`;
const domainsHtml = `<section class="panel" role="tabpanel" id="panel-domains" aria-labelledby="tab-domains" hidden><h2 style="margin:0">KAT Names</h2><div class="kd-subtabs" role="tablist" aria-label="KAT Names sections"><button type="button" class="btn kd-subtab" role="tab" data-kd-sub="claim" aria-selected="true">Claim</button><button type="button" class="btn kd-subtab" role="tab" data-kd-sub="mine" aria-selected="false">My Domains</button><button type="button" class="btn kd-subtab" role="tab" data-kd-sub="indexer" aria-selected="false">Indexer</button><button type="button" class="btn kd-subtab" role="tab" data-kd-sub="all" aria-selected="false">All Claimed</button></div><div id="kd-detail" hidden></div><div data-kd-panel="claim"><p class="fg-help" style="margin:4px 0">Claim <b>yourname</b> in a namespace below · KAT testnet registry only — not ICANN, not DNS; names resolve only via KAT gateways/portal · testnet, no value · first confirmed claim wins per namespace (yourname.kat, yourname.kom, yourname.rom and yourname.8ie are different names).</p><details class="kd-info"><summary>ⓘ How KAT name claims and website fees work</summary><div>A claim is a tiny inscription: the first confirmed claim inscription wins, and the owner is whoever currently owns that inscription (send the inscription, send the name). Reserved names are blocked. Attach a single-file website (HTML/CSS/JS or standalone SVG, max 65,000 bytes total claim) and resolving the name renders it sandboxed. Price: inscription fee only — FORGE 0.05 KAT/KB + network. With a website: domain site fee 8 KAT + inscription size fee 0.05 KAT/KB + network, to the existing FORGE fee address. Name-only claim: inscription fee only. Testnet, no value. DeWayn's domain pricing is still open.</div></details><div class="kd-row"><input id="kd-name" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="yourname or yourname.company" aria-label="KAT name (label or full name.namespace)"><button type="button" class="btn hot" id="kd-check">Check / Resolve</button></div><div class="kd-row" role="group" aria-label="Namespace"><span class="fg-help">Namespace:</span><button type="button" class="btn kd-ns" data-kd-ns="kat" aria-pressed="true">.kat</button><button type="button" class="btn kd-ns" data-kd-ns="kom" aria-pressed="false">.kom</button><button type="button" class="btn kd-ns" data-kd-ns="rom" aria-pressed="false">.rom</button><button type="button" class="btn kd-ns" data-kd-ns="8ie" aria-pressed="false">.8ie</button><button type="button" class="btn kd-ns" data-kd-ns="company" aria-pressed="false">.company</button><button type="button" class="btn kd-ns" data-kd-ns="nexthustle" aria-pressed="false">.NextHustle</button><button type="button" class="btn kd-ns" data-kd-ns="katordinals" aria-pressed="false">.katordinals</button><button type="button" class="btn kd-ns" data-kd-ns="enterprise" aria-pressed="false">.enterprise</button></div><div class="kd-row"><input id="kd-url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Optional website URL record (https, saved with the claim)" aria-label="Optional URL record"></div><div class="kd-wizard" id="kd-publish-wizard"><details class="kd-acc" data-kd-step="1" open><summary>Step 1 — Choose your single-file website</summary><div class="kd-accbody"><div class="kd-drop" id="kd-drop" tabindex="0" role="button" aria-label="Drop a single-file website">Drop your single-file website here (.html / .svg, HTML+CSS+JS in one file, max 65,000 bytes) — or tap to pick a file</div><input type="file" id="kd-site-file" accept=".html,.htm,.svg,text/html,image/svg+xml" hidden><textarea class="kd-code" id="kd-site-code" placeholder="…or paste single-file HTML / SVG code here (optional for a name-only claim; required to publish a website)" aria-label="Paste single-file website code" spellcheck="false"></textarea><div class="kd-row"><button type="button" class="btn" id="kd-site-clear">Clear website</button><button type="button" class="btn" id="kd-save-draft">Save draft on this device</button><button type="button" class="btn" id="kd-restore-draft">Restore saved draft</button></div><div class="out kd-site-meta" id="kd-site-meta" aria-live="polite">No website attached — name-only claim.</div><div class="kd-row"><label>Site category <select id="kd-site-cat" aria-label="Site category"><option value="interactive">Interactive</option><option value="music">Music</option><option value="business">Business</option><option value="creator">Creator / Portfolio</option><option value="tools">Tools</option><option value="community">Community</option><option value="personal">Personal</option><option value="other" selected>Other</option></select></label><span class="fg-help">What kind of site is this? The Names Indexer files it under your pick — change it any time by publishing a new version.</span></div></details><details class="kd-acc" data-kd-step="2"><summary>Step 2 — Preview exact size</summary><div class="kd-accbody"><div class="kd-row kd-preview-controls"><button type="button" class="btn" id="kd-view-desktop" data-kd-preview-mode="desktop" aria-pressed="true">Desktop</button><button type="button" class="btn" id="kd-view-mobile" data-kd-preview-mode="mobile" aria-pressed="false">Mobile</button><button type="button" class="btn" data-kd-preview-zoom="fit" aria-pressed="true">Fit</button><button type="button" class="btn" data-kd-preview-zoom="100" aria-pressed="false">100%</button></div><div class="kd-preview-meta" id="kd-preview-meta">Desktop 1280×800 · Fit · exact bytes, never stretched ⓘ in Step 3</div><div id="kd-site-preview"></div><div class="kd-row"><button type="button" class="btn hot" data-kd-gostep="3">Looks good → Fee &amp; publish</button></div></div></details><details class="kd-acc" data-kd-step="3"><summary>Step 3 — Fee, permanence, publish</summary><div class="kd-accbody"><details class="kd-info"><summary>ⓘ Permanent on-chain — this version can't be edited/deleted</summary><div>ON-CHAIN PERMANENT — make it look good. A published website version cannot be edited or deleted; publish a new version inscription to update, the old version stays in history forever. Preview desktop + mobile before approve/sign.</div></details><div class="kd-row"><label>Version <input class="kd-ver" id="kd-site-version" type="number" min="1" max="1000000" step="1" value="1" aria-label="Website version"></label></div><div class="out kd-site-meta" id="kd-publish-fee" aria-live="polite">Attach a file for the exact fee table.</div></div></details><div class="kd-publishbar"><button type="button" class="btn hot" id="kd-site-update">PUBLISH WEBSITE</button><button type="button" class="btn" id="kd-save-draft-bar">Save draft</button><button type="button" class="btn" id="kd-abandon-commit" hidden>Abandon funded commit</button><div class="kd-publish-status" id="kd-publish-status" aria-live="polite">Choose a file → preview → PUBLISH. Every press explains the next step.</div></div></div><div id="kd-resolve-site"></div><div class="out" id="kd-out" aria-live="polite">Enter a name (1-63 chars, lowercase a-z 0-9 -, no leading/trailing/double hyphen) in .kat, .kom, .rom, .8ie, .company, .NextHustle, .katordinals or .enterprise to check availability or resolve its owner and records. KAT testnet registry only — not ICANN, not DNS. UNKNOWN until the gateway answers.</div><div class="kd-row"><button type="button" class="btn hot" id="kd-claim">Click to claim</button></div></div><div data-kd-panel="mine" hidden><h3>My Domains</h3><div class="kd-list" id="kd-mine"><div class="fg-help">Connect a tkat1p wallet, then My Domains loads from the gateway.</div></div></div><div data-kd-panel="indexer" hidden><h3 style="margin:4px 0">Names Indexer</h3><p class="fg-help" style="margin:2px 0">KAT testnet registry only — not ICANN, not DNS. Tap a card for detail/share. Websites render sandboxed (scripts only). Hide any domain locally.</p><div class="kd-filters"><input id="kd-idx-search" type="search" placeholder="Search name or owner…" aria-label="Search names indexer"><select id="kd-idx-ns" aria-label="Filter by namespace"><option value="all">All namespaces</option><option value="kat">.kat</option><option value="kom">.kom</option><option value="rom">.rom</option><option value="8ie">.8ie</option><option value="company">.company</option><option value="nexthustle">.NextHustle</option><option value="katordinals">.katordinals</option><option value="enterprise">.enterprise</option></select><button type="button" class="btn kd-idx-filter" data-kd-filter="all" aria-pressed="true">All</button><button type="button" class="btn kd-idx-filter" data-kd-filter="websites" aria-pressed="false">Websites</button><button type="button" class="btn kd-idx-filter" data-kd-filter="nosite" aria-pressed="false">No website</button><select id="kd-idx-sort" aria-label="Sort indexer"><option value="newest">Newest first</option><option value="name">Name A–Z</option><option value="oldest">Oldest first</option></select><button type="button" class="btn" id="kd-idx-refresh">Refresh</button></div><div class="kd-filters" id="kd-idx-cats" role="group" aria-label="Filter by site category"></div><div class="out" id="kd-idx-status" aria-live="polite">UNKNOWN — indexer not loaded yet.</div><div class="kd-grid" id="kd-idx-grid"></div><div class="kd-row"><button type="button" class="btn" id="kd-idx-more" hidden>Show more</button><button type="button" class="btn" id="kd-idx-unhide" hidden>Unhide all hidden</button></div></div><div data-kd-panel="all" hidden><h3>Claimed KAT names (live testnet indexer)</h3><div class="kd-list" id="kd-list"><div class="fg-help">UNKNOWN — not loaded yet.</div></div></div><div class="kd-modal" id="kd-modal" role="dialog" aria-modal="true" aria-labelledby="kd-modal-title" hidden><div class="kd-modalbox"><button type="button" class="btn kd-modalx" id="kd-modal-x" aria-label="Close">✕</button><h3 id="kd-modal-title">Info</h3><div class="kd-mtext" id="kd-modal-text"></div></div></div><div class="kd-viewer" id="kd-viewer" role="dialog" aria-modal="true" aria-label=".kat website viewer" hidden><div class="kd-vbar"><b id="kd-v-name">.kat</b><button type="button" class="btn" id="kd-v-copy">Copy Open Website link</button><button type="button" class="btn" id="kd-v-qr-btn">QR</button><button type="button" class="btn" id="kd-v-detail">Open detail</button><button type="button" class="btn" id="kd-v-full">Fullscreen</button><button type="button" class="btn" id="kd-v-hide">Hide domain</button><button type="button" class="btn hot" id="kd-v-close">✕ Close</button></div><div class="kd-vwarn" id="kd-v-warn"></div><div class="kd-qr" id="kd-v-qr" hidden></div><div id="kd-v-body" style="flex:1;display:flex;flex-direction:column;min-height:0"></div></div></section>`;
const katlasCss = `.ka-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0}.ka-row input{flex:1 1 160px;min-height:44px;font-size:16px;padding:8px 10px}.ka-row button{min-height:44px}#ka-map{width:100%;max-width:720px;aspect-ratio:1/1;display:block;margin:10px auto;border:1px solid #5c1a21;border-radius:12px;touch-action:none;background:#0b0b0e}#ka-view{width:100%;max-width:720px;aspect-ratio:720/460;display:block;margin:10px auto;border:1px solid #5c1a21;border-radius:12px;touch-action:none;background:#0b0b10}#ka-ed-grid{width:100%;max-width:560px;aspect-ratio:1/1;display:block;margin:10px auto;border:1px solid #5c1a21;border-radius:12px;touch-action:none}.ka-swatch{min-height:40px;border-radius:10px;color:#0b0b0e;font-weight:800;text-shadow:0 1px 0 rgba(255,255,255,.35);margin:2px}.ka-item{text-align:left;width:100%;min-height:44px;padding:10px 12px;margin:4px 0}.ka-list{display:grid;gap:6px;margin:10px 0}#ka-plot{border:1px solid #5c1a21;border-radius:12px;padding:10px 12px;margin:10px 0;background:#160507;white-space:pre-wrap;overflow-wrap:anywhere}.ka-share-card{border:1px solid #6b4e12;border-radius:12px;padding:10px 12px;margin:10px 0;background:#160f04}.ka-share-link{font-family:ui-monospace,monospace;font-size:15px;word-break:break-all;background:#0d0507;border:1px solid #5c1a21;border-radius:10px;padding:10px;margin:8px 0;color:#ffe9b0}.ka-share-qr{display:grid;place-items:center;margin:8px 0}.ka-share-qr canvas{max-width:232px;width:100%;height:auto;border-radius:8px}.ka-share-status{font-size:13px;color:#ffd9a0;min-height:18px;margin-top:6px}.ka-sec{border:1px solid #5c1a21;border-radius:14px;padding:12px;margin:12px 0;background:#120406}#panel-katlas{max-width:880px;margin:0 auto}#ka-hover{font-size:13px;color:#d8d8de;margin:2px 0 6px;min-height:18px}.ka-row select{flex:1 1 140px;min-height:44px;font-size:15px;padding:8px;background:#160507;color:#f2e9e4;border:1px solid #5c1a21;border-radius:10px}.ka-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:10px 0}@media (min-width:900px){.ka-cards{grid-template-columns:repeat(auto-fill,minmax(230px,280px));justify-content:start}}.ka-card{border:1px solid #5c1a21;border-radius:12px;padding:8px;background:#0d0507;display:flex;flex-direction:column;gap:4px;min-width:0;overflow:hidden}.ka-card-media{aspect-ratio:4/5;width:100%;overflow:hidden;border-radius:8px;background:#0a0a0c;display:flex;align-items:center;justify-content:center}.ka-card-media .ka-thumb,.ka-card-media canvas{width:100%;height:100%;object-fit:contain;display:block}.ka-card-media .ka-row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-content:center;padding:10px;margin:0}.ka-thumb{width:100%;height:auto;display:block;border-radius:8px;background:#0a0a0c}.ka-card-name{font-weight:800;color:#f2e9e4;overflow-wrap:anywhere}.ka-card-dist{font-size:12px;color:#9a9aa5;overflow-wrap:anywhere}.ka-card-sub{font-size:13px;color:#d8d8de;overflow-wrap:anywhere}.ka-card-price{overflow-wrap:anywhere}.ka-card-sub.gold{color:#f4c542;font-weight:700}.ka-card-sub.pending{color:#ff7a00;font-weight:700}.ka-card-price{font-size:13px;color:#ffb020;font-weight:700}.ka-card button{margin-top:auto;min-height:40px}.ka-tabbtn[aria-selected="true"]{background:#e10618;color:#fff;border-color:#e10618}.ka-act-row{padding:8px 10px;border:1px solid #3a1218;border-radius:10px;margin:6px 0;background:#120406;overflow-wrap:anywhere;font-size:14px}.ka-act-row a{color:#f4c542}#ka-city-wrap{position:relative}#ka-city{width:100%;display:block;border-radius:12px;touch-action:none;background:#1a0b12;border:1px solid #5c1a21}#ka-city-fps{position:absolute;top:8px;right:8px;background:rgba(5,2,3,.82);color:#ffd9a0;font:700 12px ui-monospace,monospace;padding:4px 8px;border-radius:8px;border:1px solid #6b4e12}#ka-city-load{position:absolute;left:8px;bottom:8px;background:rgba(5,2,3,.82);color:#f2e9e4;font-size:12px;padding:4px 8px;border-radius:8px;max-width:75%}#ka-city-card{position:absolute;left:50%;transform:translateX(-50%);bottom:10px;width:min(430px,92%);background:rgba(10,4,6,.95);border:1px solid #f4c542;border-radius:12px;padding:10px 12px;color:#f2e9e4;font-size:13px}#ka-city-card button{margin-top:6px;min-height:40px}#ka-city-labels{position:absolute;inset:0;overflow:hidden;pointer-events:none}.ka-city-label{position:absolute;transform:translate(-50%,-100%);background:rgba(5,2,3,.85);color:#ffe9b0;font:700 11px ui-sans-serif,system-ui;padding:2px 7px;border-radius:7px;border:1px solid #6b4e12;white-space:nowrap}.ka-city-sign{position:absolute;transform:translate(-50%,-100%);background:rgba(30,10,2,.92);color:#ffd9a0;font:800 12px ui-sans-serif,system-ui;padding:5px 10px;border-radius:9px;border:1px solid #f4c542;white-space:nowrap}#ka-visit-banner{border:1px solid #f4c542;border-radius:12px;padding:10px 12px;margin:10px 0;background:#160f04;color:#f2e9e4}#ka-visit-banner button{min-height:44px;margin:4px 6px 0 0}.ka-room-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border:1px solid #3a1218;border-radius:10px;padding:6px 10px;margin:6px 0;background:#120406;font-size:14px}.ka-room-row button{min-height:40px}#ka-city-stick{position:absolute;width:104px;height:104px;border-radius:50%;border:2px solid rgba(255,217,160,.5);background:rgba(20,8,10,.35);display:none}#ka-city-nub{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,217,160,.55)}#ka-char-wrap{position:relative;max-width:420px;margin:10px auto}#ka-char-view{width:100%;display:block;border-radius:12px;touch-action:none;background:#0d0a14;border:1px solid #5c1a21}#ka-char-fps{position:absolute;top:8px;right:8px;background:rgba(5,2,3,.82);color:#ffd9a0;font:700 12px ui-monospace,monospace;padding:4px 8px;border-radius:8px;border:1px solid #6b4e12}#ka-char-portrait{display:block;margin:10px auto;border:1px solid #5c1a21;border-radius:12px;background:#0a0a0c}.ka-char-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin:10px 0}@media (min-width:900px){.ka-char-grid{grid-template-columns:repeat(4,1fr)}}.ka-char-lab{display:flex;flex-direction:column;gap:4px;font-size:13px;color:#d8d8de}.ka-char-lab select{min-height:44px;font-size:15px;padding:8px;background:#160507;color:#f2e9e4;border:1px solid #5c1a21;border-radius:10px}.ka-guide-note{font-size:14px;color:#ffd9a0;margin:8px 0;white-space:pre-wrap;overflow-wrap:anywhere}.ka-guide-price{border:1px solid #6b4e12;border-radius:12px;padding:10px 12px;margin:10px 0;background:#160f04}.ka-guide-line{font-size:16px;margin:4px 0;color:#f2e9e4}.ka-guide-total{font-size:22px;font-weight:900;color:#f4c542;margin:8px 0 2px}#ka-guide button{min-height:48px;font-size:15px}.ka-legend{position:sticky;top:0;z-index:3;background:#0d0507;border:1px solid #5c1a21;border-radius:10px;padding:6px 8px;margin:6px 0;font-size:13px;color:#f2e9e4}.ka-lg{display:inline-block;padding:1px 7px;border-radius:6px;margin:1px 2px;font-weight:700;color:#0d0d10}.ka-lg-yours{background:#f4c542}.ka-lg-claimed{background:#e10618;color:#fff}.ka-lg-avail{background:#2ee66b}.ka-lg-pending{background:repeating-linear-gradient(45deg,#ff8c1a 0 5px,#c26100 5px 10px);color:#fff}.ka-lg-locked{background:repeating-linear-gradient(45deg,#2c3547 0 4px,#1b2231 4px 8px);color:#aebdd4}#ka-legend-counts{display:block;margin-top:3px;color:#ffd9a0;font-weight:700}#ka-editor-sec.ka-ed-open{position:fixed;inset:0;z-index:9600;background:#07090d;display:flex;flex-direction:column;padding:8px;margin:0;border:0;border-radius:0;overflow-y:auto}#ka-walk-sec{position:fixed;inset:0;z-index:9400;background:#07090d;display:flex;flex-direction:column;padding:8px;margin:0;border:0;border-radius:0}#ka-walk-sec[hidden]{display:none}#ka-walk-wrap{position:relative;flex:1 1 auto;min-height:0}#ka-walk{width:100%;height:100%;display:block;touch-action:none;background:#1a0b12;border-radius:10px}#ka-walk-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:flex-start;pointer-events:none}#ka-walk-hud .btn{pointer-events:auto;min-height:48px}#ka-walk-pos{background:rgba(5,2,3,.82);color:#ffd9a0;font:700 12px ui-monospace,monospace;padding:6px 9px;border-radius:8px;border:1px solid #6b4e12}#ka-walk-out{flex:0 0 auto}#ka-walk-labels{position:absolute;inset:0;overflow:hidden;pointer-events:none}#ka-walk-stick{position:absolute;width:112px;height:112px;border-radius:50%;border:2px solid rgba(255,217,160,.5);background:rgba(20,8,10,.35);display:none}#ka-walk-nub{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,217,160,.55)}#ka-walk-jump{position:absolute;right:14px;bottom:14px;width:64px;height:64px;min-height:64px;border-radius:50%;font-weight:800;font-size:15px;z-index:3;touch-action:none}
.ka-ed-top{display:flex;gap:8px;align-items:center;flex:0 0 auto}
#ka-ed-title{flex:1 1 auto;font-weight:900;font-size:16px;color:#f2e9e4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ka-ed-top button{min-height:44px;flex:0 0 auto}
#ka-editor-sec .out{flex:0 0 auto;max-height:64px;overflow-y:auto}
#ka-ed-stage{position:relative;flex:1 1 auto;min-height:180px;margin:6px 0}
#ka-ed-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;border-radius:12px;background:#141021}
#ka-ed-grid{display:none}
#ka-ed-stage.ka-ed-legacy #ka-ed-canvas{display:none}
#ka-ed-stage.ka-ed-legacy #ka-ed-grid{display:block;position:absolute;inset:0;margin:auto;width:min(100%,52vh);height:auto;aspect-ratio:1/1;touch-action:none;border:1px solid #5c1a21;border-radius:12px}
#ka-ed-stage.ka-ed-legacy .ka-ed-modebar,#ka-ed-stage.ka-ed-legacy .ka-ed-layerctl{display:none}
.ka-ed-modebar{position:absolute;top:8px;left:8px;display:flex;gap:6px;z-index:4}
.ka-ed-modebar button{min-height:44px;min-width:54px;background:rgba(16,5,7,.85)}
.ka-ed-modebtn[aria-pressed="true"]{background:#e10618;color:#fff;border-color:#e10618}
.ka-ed-layerctl{position:absolute;right:8px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;background:rgba(5,2,3,.72);padding:6px;border-radius:12px;z-index:4}
.ka-ed-layerctl button{width:52px;height:52px;font-size:24px;line-height:1}
#ka-ed-layer-val{font-size:12px;font-weight:800;color:#ffd9a0}
#ka-ed-price{position:absolute;left:50%;transform:translateX(-50%);bottom:10px;width:min(430px,94%);background:rgba(10,4,6,.97);border:1px solid #f4c542;border-radius:12px;padding:12px;color:#f2e9e4;z-index:6}
.ka-ed-ptitle{font-weight:900;font-size:16px;margin-bottom:4px}
#ka-ed-price button{min-height:48px}
.ka-ed-actions{display:flex;gap:6px;flex-wrap:wrap;flex:0 0 auto}
.ka-ed-actions button{flex:1 1 auto;min-height:48px}
#ka-ed-tools{display:flex;gap:6px;overflow-x:auto;padding:6px 0 2px;flex:0 0 auto;-webkit-overflow-scrolling:touch}
.ka-ed-tool{flex:0 0 auto;min-width:66px;min-height:58px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:12px;font-weight:700}
.ka-ed-tool[aria-pressed="true"]{outline:2px solid #f4c542;background:#2a2008;color:#ffd9a0}
.ka-ed-chip{width:26px;height:18px;border-radius:5px;border:1px solid rgba(0,0,0,.5);display:block}
#ka-ed-palette{flex-wrap:nowrap;overflow-x:auto;flex:0 0 auto}
.ka-ed-more{flex:0 0 auto;color:#d8d8de;font-size:13px}
.ka-ed-more summary{min-height:36px;display:flex;align-items:center;cursor:pointer}
#ka-ed-genpanel{flex:0 0 auto;border:1px solid #6b4e12;border-radius:12px;padding:10px 12px;margin:8px 0;background:#160f04;max-height:62vh;overflow-y:auto}
.ka-ed-gentitle{font-weight:900;font-size:16px;color:#ffd9a0}
#ka-ed-gen-families{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}
@media (min-width:700px){#ka-ed-gen-families{grid-template-columns:repeat(4,minmax(0,1fr))}}
.ka-ed-genfam{min-height:56px;text-align:left;display:flex;flex-direction:column;gap:2px;align-items:flex-start;justify-content:center;font-size:15px}
.ka-ed-genfam small{font-weight:400;color:#d8d8de;font-size:12px}
.ka-ed-genfam[aria-pressed="true"]{background:#e10618;color:#fff;border-color:#e10618}
.ka-ed-genfam[aria-pressed="true"] small{color:#ffe9b0}
#ka-ed-genpanel select{min-height:48px;font-size:15px;padding:8px;background:#160507;color:#f2e9e4;border:1px solid #5c1a21;border-radius:10px;width:100%}
#ka-ed-genpanel input[type="range"]{min-height:32px;width:100%}
#ka-ed-genpanel .btn{min-height:56px}
#ka-ed-gen-seed{font-weight:800;color:#ffd9a0;font-size:15px}`;
const explorerCss = `.bx{--bx-card:#14161c;--bx-line:#262a35;--bx-blue:#2b6bff;--bx-dim:#9aa3b2;background:#0b0b0e;border:1px solid var(--bx-line);border-radius:16px;padding:14px;margin:0 0 18px;color:#e8ebf0}.bx-nav{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 14px}.bx-nav button{min-height:44px;border-radius:999px;border:1px solid var(--bx-line);background:#1a1d24;color:#e8ebf0;padding:8px 16px;font:inherit;font-weight:700;cursor:pointer}.bx-nav button.on{background:var(--bx-blue);border-color:var(--bx-blue);color:#fff}.bx-search{display:flex;gap:8px;flex:1 1 220px}.bx-search input{flex:1;min-height:44px;border-radius:10px;border:1px solid var(--bx-line);background:#101218;color:#e8ebf0;padding:8px 12px;font-size:16px}.bx-head{background:var(--bx-card);border:1px solid var(--bx-line);border-radius:14px;padding:14px;margin:0 0 12px}.bx-coin{display:flex;gap:12px;align-items:center}.bx-logo{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:#f7931a;color:#111;font-size:24px;font-weight:900;flex:0 0 auto}.bx-sub2{color:var(--bx-dim);font-size:13px}.bx-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin:12px 0 0}.bx-stat{background:#101218;border:1px solid var(--bx-line);border-radius:10px;padding:8px 10px}.bx-stat small{display:block;color:var(--bx-dim);letter-spacing:.08em;font-size:11px}.bx-stat b{font-size:17px}.bx-eval{margin:12px 0 0;border-top:1px solid var(--bx-line);padding-top:10px}.bx-eval-label{font-weight:800}.bx-eval-value{font-size:22px;font-weight:900;color:#7fb0ff}.bx-eval-sub{color:var(--bx-dim);font-size:13px}.bx-how{margin-top:8px;color:#c9d1de;font-size:14px}.bx-how summary{min-height:44px;display:flex;align-items:center;cursor:pointer;color:#7fb0ff;font-weight:700}.bx-how table{border-collapse:collapse;margin:8px 0}.bx-how td{border:1px solid var(--bx-line);padding:4px 10px}.bx-cols{display:grid;grid-template-columns:1fr;gap:12px}@media(min-width:760px){.bx-cols{grid-template-columns:1fr 1fr}}.bx-card{background:var(--bx-card);border:1px solid var(--bx-line);border-radius:14px;padding:12px}.bx-card-h{font-weight:800;font-size:17px;margin:0 0 8px}.bx-row{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--bx-line)}.bx-right{text-align:right}.bx-dim{color:var(--bx-dim);font-size:13px}.bx-link{background:none;border:0;color:#5b9dff;font:inherit;font-weight:700;cursor:pointer;padding:6px 2px;min-height:36px;text-align:left}.bx-btn{display:inline-block;min-height:44px;border-radius:999px;border:0;background:var(--bx-blue);color:#fff;padding:10px 18px;font:inherit;font-weight:800;cursor:pointer;margin-top:10px}.bx-btn[disabled]{opacity:.45}.bx-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}.bx-table{border-collapse:collapse;width:100%;min-width:640px;font-size:14px}.bx-table th{text-align:left;color:var(--bx-dim);font-size:12px;letter-spacing:.06em;padding:8px}.bx-table td{border-top:1px solid var(--bx-line);padding:8px;white-space:nowrap}.bx-drow{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-top:1px solid var(--bx-line)}.bx-dval{overflow-wrap:anywhere;text-align:right}.bx textarea{width:100%;min-height:110px;border-radius:10px;border:1px solid var(--bx-line);background:#101218;color:#e8ebf0;padding:10px;font-size:14px}`;
const katlasHtml = `<section class="panel" role="tabpanel" id="panel-katlas" aria-labelledby="tab-katlas" hidden><h2 style="margin:0">KATLAS</h2><p class="fg-help" style="margin:4px 0">The KATLAS metaverse land registry — 100,000,000 Plots max, ever. Genesis district (center 10,000) open at launch; +100 Plots unlock per block in rings. Claim = inscription, first confirmed claim wins. Plot 32x32 blocks, build height 64. Testnet, no value.</p><div class="ka-row"><button type="button" class="btn hot" id="ka-guide-open" style="flex:1 1 100%;min-height:52px;font-size:17px">Claim a Plot — guided, step by step</button></div><section class="ka-sec" id="ka-guide" hidden aria-label="Claim a Plot, guided steps"><div id="ka-guide-body"></div></section><div class="ka-row" role="tablist" aria-label="KATLAS views" id="ka-subnav"><button type="button" class="btn ka-tabbtn" id="ka-nav-map" aria-selected="true">Map &amp; Plots</button><button type="button" class="btn ka-tabbtn" id="ka-nav-citizens" aria-selected="false">Citizens</button><button type="button" class="btn ka-tabbtn" id="ka-nav-browse" aria-selected="false">Browse</button></div><div id="ka-visit-banner" hidden></div><div id="ka-group-map"><div class="out" id="ka-status" aria-live="polite">KATLAS index not loaded yet.</div><div class="ka-row"><button type="button" class="btn" id="ka-zoom-in">Zoom in</button><button type="button" class="btn" id="ka-zoom-out">Zoom out</button><button type="button" class="btn" id="ka-goto-genesis">Genesis district</button><button type="button" class="btn" id="ka-refresh">Refresh</button><button type="button" class="btn hot" id="ka-city-enter">Enter the City</button></div><canvas id="ka-map" width="720" height="720" aria-label="KATLAS world map"></canvas><div class="ka-legend" id="ka-legend" aria-live="polite"><span class="ka-lg ka-lg-yours">Yours</span> <span class="ka-lg ka-lg-claimed">Claimed</span> <span class="ka-lg ka-lg-avail">Available</span> <span class="ka-lg ka-lg-pending">Pending</span> <span class="ka-lg ka-lg-locked">Locked</span> <span id="ka-legend-counts">Index not loaded yet.</span></div><div class="ka-row"><label style="flex:1 1 100%"><input type="checkbox" id="ka-avail-only"> Available only — dim everything else so claimable plots pop</label></div><div class="fg-help" id="ka-map-label">Map loading…</div><div id="ka-hover" aria-live="polite">Hover the map for coordinates.</div><div class="ka-row"><button type="button" class="btn" id="ka-pan-n">↑ North</button><button type="button" class="btn" id="ka-pan-w">← West</button><button type="button" class="btn" id="ka-pan-e">East →</button><button type="button" class="btn" id="ka-pan-s">↓ South</button></div><div class="ka-row"><input id="ka-plot-input" inputmode="numeric" autocomplete="off" placeholder="Plot number 0 – 99,999,999" aria-label="Plot number"><button type="button" class="btn hot" id="ka-goto-plot">Go to plot</button></div><div id="ka-plot">Tap a plot on the map (or enter its number) to see its status.</div><div class="out" id="ka-out" aria-live="polite">KATLAS ready — unlock states computed from block height, claims indexed from inscriptions, never invented.</div><div class="ka-row"><button type="button" class="btn" id="ka-mine-btn">My Plots</button></div><div class="ka-list" id="ka-mine"><div class="fg-help">Connect a tkat1p wallet, then My Plots loads from the local index.</div></div></div><div class="ka-sec" id="ka-browse-sec" hidden><h3 style="margin:4px 0">Browse plots &amp; districts</h3><div class="ka-row" role="tablist" aria-label="Browse tabs"><button type="button" class="btn ka-tabbtn" id="ka-br-tab-all" aria-selected="true">All</button><button type="button" class="btn ka-tabbtn" id="ka-br-tab-listed" aria-selected="false">Listed</button><button type="button" class="btn ka-tabbtn" id="ka-br-tab-activity" aria-selected="false">Activity</button><button type="button" class="btn ka-tabbtn" id="ka-br-tab-characters" aria-selected="false">Characters</button></div><div class="ka-row"><input id="ka-br-search" autocomplete="off" placeholder="Search coords '5000,5000', plot # or district" aria-label="Search plots"><select id="ka-br-filter" aria-label="Status filter"><option value="all">Status: All</option><option value="yours">Yours</option><option value="claimed">Claimed</option><option value="unlocked">Unlocked</option><option value="locked">Locked</option></select><select id="ka-br-sort" aria-label="Sort"><option value="coord-asc">Sort: coordinate ↑</option><option value="coord-desc">Sort: coordinate ↓</option><option value="recent">Sort: recently claimed</option></select></div><div class="fg-help" id="ka-br-count">0 results</div><div class="ka-cards" id="ka-cards"></div><div id="ka-activity" style="display:none"></div><div class="ka-row"><button type="button" class="btn" id="ka-br-more" style="display:none">Show more</button></div><h3 style="margin:14px 0 4px">Districts</h3><div class="ka-cards" id="ka-districts"></div></div><div class="ka-sec" id="ka-char-sec" hidden><h3 style="margin:4px 0">Generate your Citizen</h3><div class="ka-row" id="ka-char-back-row" hidden><button type="button" class="btn" id="ka-char-back" style="flex:1 1 100%;min-height:48px">&#8617; Back to where you were</button></div><p class="fg-help" style="margin:2px 0">Every citizen is a trait spec — body, skin tone, hair style, hair colour, face, outfit, accessory, aura, headwear, footwear. Generate is a free local reroll with a live 3D preview; or pick every trait yourself below. Claim inscribes the spec — inscription size fee + network ONLY, no protocol fee — and the first confirmed claim wins that exact combination. Your claimed citizen stands in the city as your avatar. Testnet, no value.</p><div class="ka-row" role="tablist" aria-label="Character style" id="ka-eng-tabs"><button type="button" class="btn ka-tabbtn" id="ka-eng-tab-voxel" aria-selected="true">KATLAS Voxel</button><button type="button" class="btn ka-tabbtn" id="ka-eng-tab-dirty-blocks" aria-selected="false">The Dirty Blocks</button><button type="button" class="btn ka-tabbtn" id="ka-eng-tab-clowns" aria-selected="false">Clowns on the Block</button><button type="button" class="btn ka-tabbtn" id="ka-eng-tab-gpk-blox" aria-selected="false">GPK Blox</button></div><p class="fg-help">Four citizen styles: the built-in KATLAS Voxel generator, plus the studios built by DeWayn — The Dirty Blocks, Clowns on the Block and GPK Blox — running sandboxed with every dependency vendored into the portal (no network, no CDN). Every style claims the same way: generate, optional name, one claim inscription, first confirmed claim wins the exact combination.</p><div class="fg-help" id="ka-char-combos"></div><div id="ka-char-wrap"><canvas id="ka-char-view" width="360" height="300" aria-label="Character 3D preview"></canvas><div id="ka-char-fps">Preview idle</div></div><div class="fg-help" id="ka-char-nogl" hidden>3D preview unavailable on this device (no WebGL2) — the portrait below is your character, rendered from the same trait spec.</div><canvas id="ka-char-portrait" width="144" height="180" aria-label="Character portrait"></canvas><div class="ka-card-name" id="ka-char-summary">—</div><div class="out" id="ka-char-status" aria-live="polite">Pick or generate a character.</div><div class="ka-char-grid" id="ka-char-pickers"></div><div class="ka-row"><label style="flex:1 1 100%">Citizen name (optional — blank keeps the default) <input id="ka-char-name" maxlength="24" autocomplete="off" placeholder="KATLAS Citizen" aria-label="Citizen name" style="width:100%;margin-top:4px;min-height:44px"></label></div><div class="ka-row"><button type="button" class="btn" id="ka-char-gen">Generate — free reroll</button><button type="button" class="btn" id="ka-char-walk" aria-pressed="false">Walk preview</button><button type="button" class="btn hot" id="ka-char-claim">Claim this character</button></div><div class="out" id="ka-char-out" aria-live="polite">Claim feedback shows here — every tap on Claim explains itself: still loading, wallet not connected, extension not found, taken, pending, or the wallet's own answer. Nothing is ever silent.</div><div id="ka-eng-panel" hidden><p class="fg-help">This studio is a generator built by DeWayn, sandboxed with everything vendored — no network. Roll and pick traits in the studio; the character named below it is exactly what your claim inscribes. Claim = inscription size fee + network ONLY, no protocol fee — same as voxel citizens.</p><div id="ka-eng-frame-slot"></div><div class="ka-card-name" id="ka-eng-summary">Studio loading…</div><div class="out" id="ka-eng-status" aria-live="polite">Pick a character in the studio — its spec appears here, checked against the claim index.</div><div class="ka-row"><button type="button" class="btn hot" id="ka-eng-claim">Claim this citizen</button><button type="button" class="btn" id="ka-eng-reload" hidden>Reload the studio</button></div><div class="out" id="ka-eng-out" aria-live="polite">Engine claim feedback shows here — nothing is ever silent.</div><div id="ka-eng-export" hidden></div></div><h3 style="margin:14px 0 4px">Citizens</h3><div class="ka-row" role="tablist" aria-label="Citizens lists"><button type="button" class="btn ka-tabbtn" id="ka-cit-tab-mine" aria-selected="false">My Citizens</button><button type="button" class="btn ka-tabbtn" id="ka-cit-tab-all" aria-selected="true">All Citizens</button></div><div class="fg-help" id="ka-citizens-count">No citizens indexed yet.</div><div class="ka-cards" id="ka-citizens"></div></div><div class="ka-sec" id="ka-city-sec" hidden><h3 style="margin:4px 0">KATLAS City — sunset voxel view</h3><div id="ka-city-wrap"><canvas id="ka-city" width="960" height="540" aria-label="KATLAS city 3D view"></canvas><div id="ka-city-fps">FPS —</div><div id="ka-city-load"></div><div id="ka-city-stick"><div id="ka-city-nub"></div></div><div id="ka-city-card" hidden></div><div id="ka-city-labels"></div></div><div class="fg-help">Desktop: click the view to look around — WASD move, mouse look, R/F or Q/E up/down, Shift fast. Mobile: left thumbstick moves, drag the right side to look. Tap a building for its plot card. Buildings come from the local index: real build data when loaded, a default tower for claimed plots, an empty lot otherwise; your plots wear gold.</div><div class="out" id="ka-city-out" aria-live="polite">City idle.</div><div class="out" id="ka-city-presence" aria-live="polite">Visiting: not entered. Enter as your citizen to see and be seen — or as a Guest Ghost if you have no citizen yet. Visiting is free, off-chain, and signed by your wallet; your citizen is your identity.</div><div class="ka-row"><button type="button" class="btn hot" id="ka-city-join">Enter as your citizen</button><button type="button" class="btn" id="ka-city-join-ghost">Enter as Guest Ghost</button><button type="button" class="btn" id="ka-city-gen-citizen" hidden>Generate your Citizen</button><button type="button" class="btn" id="ka-city-leave" hidden>Leave visiting</button><button type="button" class="btn hot" id="ka-city-walk" hidden>Walk the city — ground level</button></div><div id="ka-city-room"></div><div class="ka-row"><button type="button" class="btn" id="ka-city-close">Back to 2D map</button></div></div><div class="ka-sec" id="ka-walk-sec" hidden role="dialog" aria-label="Walk the city at ground level"><div id="ka-walk-wrap"><canvas id="ka-walk" width="960" height="540" aria-label="Ground-level walk view"></canvas><div id="ka-walk-labels"></div><div id="ka-walk-stick"><div id="ka-walk-nub"></div></div><button type="button" class="btn" id="ka-walk-jump" aria-label="Jump">Jump</button><div id="ka-walk-hud"><span id="ka-walk-pos">—</span><button type="button" class="btn" id="ka-walk-cam" aria-pressed="false">Camera: Third person</button><button type="button" class="btn" id="ka-walk-fs">Go fullscreen</button><button type="button" class="btn hot" id="ka-walk-exit">Exit walk</button></div></div><div class="out" id="ka-walk-out" aria-live="polite">Walk idle.</div><div class="fg-help" style="padding:4px 2px">Desktop: WASD or arrow keys walk, drag to look, Shift runs, Space jumps. Phone: left thumbstick walks, drag the right side to look, Jump button hops. You stand 1.6 blocks tall — a house wall runs about 3 blocks. Walls and builds are solid: you walk around them, and the Jump hop clears a one-block step. Esc exits fullscreen; in window mode Esc closes the walk.</div></div><div class="ka-sec" id="ka-viewer-sec" hidden><h3 style="margin:4px 0">Plot viewer</h3><div class="ka-row"><button type="button" class="btn" id="ka-view-close-top" style="flex:1 1 100%;min-height:48px">Close viewer</button></div><canvas id="ka-view" width="720" height="460" aria-label="KATLAS plot 3D viewer"></canvas><div class="fg-help" id="ka-view-info">Viewer idle.</div><div class="fg-help" id="ka-view-fallback" hidden>3D viewer unavailable on this device — the plot and its build data are still listed above; try the map and plot panel instead.</div><div class="ka-row"><button type="button" class="btn" id="ka-view-close" style="flex:1 1 100%;min-height:48px">Close viewer</button></div></div><div class="ka-sec" id="ka-editor-sec" hidden><div class="ka-ed-top"><span id="ka-ed-title">Build</span><button type="button" class="btn" id="ka-ed-view">Preview in City</button><button type="button" class="btn hot" id="ka-ed-publish">Publish</button><button type="button" class="btn" id="ka-ed-close">Exit</button></div><div class="out" id="ka-ed-out" aria-live="polite">Editor idle.</div><div id="ka-ed-stage"><canvas id="ka-ed-canvas" width="720" height="720" aria-label="KATLAS 3D build view"></canvas><canvas id="ka-ed-grid" width="640" height="640" aria-label="KATLAS build grid"></canvas><div class="ka-ed-modebar" role="group" aria-label="Camera mode"><button type="button" class="btn ka-ed-modebtn" id="ka-ed-mode-build" aria-pressed="true">Build</button><button type="button" class="btn ka-ed-modebtn" id="ka-ed-mode-look" aria-pressed="false">Look</button><button type="button" class="btn ka-ed-modebtn" id="ka-ed-topview" aria-pressed="false">Top view</button></div><div class="ka-ed-layerctl"><button type="button" class="btn" id="ka-ed-plus" aria-label="Layer up">+</button><span id="ka-ed-layer-val">Layer 0</span><button type="button" class="btn" id="ka-ed-minus" aria-label="Layer down">−</button></div><div id="ka-ed-price" hidden></div></div><div class="fg-help" id="ka-ed-meta">No draft.</div><div class="ka-ed-actions"><button type="button" class="btn" id="ka-ed-fill">Fill ground</button><button type="button" class="btn hot" id="ka-ed-gen">Generate</button><button type="button" class="btn" id="ka-ed-undo">Undo</button><button type="button" class="btn" id="ka-ed-redo">Redo</button><button type="button" class="btn" id="ka-ed-clear">Clear plot</button><button type="button" class="btn" id="ka-ed-discard" hidden>Reset to published</button></div><div id="ka-ed-genpanel" hidden><div class="ka-ed-gentitle">Generate a build for this plot</div><p class="fg-help" style="margin:2px 0">Pick a style — a whole build is drafted for you in one tap. It is a starting point, not a lock-in: every block stays editable with all the tools, and Undo brings back what you had. Publishing works exactly like any build you place by hand.</p><div id="ka-ed-gen-families" role="group" aria-label="Style family"></div><div class="ka-row"><span id="ka-ed-gen-seed">Seed —</span><button type="button" class="btn" id="ka-ed-gen-reroll" style="flex:1 1 auto">Generate another</button></div><div class="ka-row"><label style="flex:1 1 150px">Fullness <input id="ka-ed-gen-density" type="range" min="1" max="10" step="1" value="5" aria-label="Generation fullness"></label><label style="flex:1 1 130px">Height <select id="ka-ed-gen-height" aria-label="Generation height"><option value="0">Low</option><option value="1" selected>Standard</option><option value="2">Tall</option></select></label><label style="flex:1 1 150px">Materials <select id="ka-ed-gen-theme" aria-label="Material theme"></select></label></div><div class="out" id="ka-ed-gen-info" aria-live="polite">Pick a style.</div><div class="ka-row"><button type="button" class="btn hot" id="ka-ed-gen-apply" style="flex:1 1 auto">Build it on my plot</button><button type="button" class="btn" id="ka-ed-gen-close">Close</button></div></div><div id="ka-ed-tools" role="group" aria-label="Build tools"><button type="button" class="btn ka-ed-tool" data-ed-tool="grass" aria-pressed="true"><span class="ka-ed-chip" style="background:#4caf50"></span>Grass</button><button type="button" class="btn ka-ed-tool" data-ed-tool="dirt" aria-pressed="false"><span class="ka-ed-chip" style="background:#8a5a2b"></span>Dirt</button><button type="button" class="btn ka-ed-tool" data-ed-tool="stone" aria-pressed="false"><span class="ka-ed-chip" style="background:#8d8d93"></span>Stone</button><button type="button" class="btn ka-ed-tool" data-ed-tool="wood" aria-pressed="false"><span class="ka-ed-chip" style="background:#b08954"></span>Wood</button><button type="button" class="btn ka-ed-tool" data-ed-tool="glass" aria-pressed="false"><span class="ka-ed-chip" style="background:#bfe9ef"></span>Glass</button><button type="button" class="btn ka-ed-tool" data-ed-tool="water" aria-pressed="false"><span class="ka-ed-chip" style="background:#2f7fe0"></span>Water</button><button type="button" class="btn ka-ed-tool" data-ed-tool="tree" aria-pressed="false"><span class="ka-ed-chip" style="background:linear-gradient(180deg,#2e7d32 55%,#6b4a26 55%)"></span>Tree</button><button type="button" class="btn ka-ed-tool" id="ka-ed-erase" data-ed-tool="erase" aria-pressed="false"><span class="ka-ed-chip" style="background:#e10618"></span>Eraser</button></div><p class="fg-help" style="margin:4px 0 0">All blocks — tap one, then tap the plot:</p><div id="ka-ed-palette" class="ka-row" role="group" aria-label="Block palette"></div><details class="ka-ed-more"><summary>Height layer &amp; layer tools</summary><div class="ka-row"><label style="flex:1 1 220px">Layer Y <input id="ka-ed-layer" type="range" min="0" max="63" step="1" value="0" style="width:100%" aria-label="Height layer"></label><button type="button" class="btn" id="ka-ed-clear-layer">Clear layer</button></div></details></div></section>`;
const domainsJs = `(function(){"use strict";
${qrJs}
window.__katQr=qrcode;
var RESERVED={"kat":1,"rtbnxh":1,"forge":1,"sentinel":1,"pulse":1,"nexus":1,"sovereign":1,"katordi":1,"killah":1,"8ie8ie":1,"admin":1,"root":1,"www":1,"api":1,"gateway":1,"faucet":1,"wallet":1,"explorer":1,"marketplace":1,"domains":1,"domain":1,"testnet":1,"mainnet":1,"dewayn":1,"next-hustle":1,"nexthustle":1};
var DOMAIN_SITE_FEE_KAT=8; /* LOCKED DeWayn 2026-12-24: domain site build fee, separate from inscription KB fee. Recipient: existing FORGE fee address. */
var DOMAIN_SITE_FEE_SAT=800000000;
var FORGE_FEE_RECIPIENT="tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj";
function feeBreakdown(payloadBytes,withSite){var insc=payloadBytes*0.00005;var siteFee=withSite?DOMAIN_SITE_FEE_KAT:0;return{domainSiteFeeKat:siteFee,inscriptionFeeKat:insc,networkFee:"exact Katoshi/vB at wallet approval",subtotalKat:siteFee+insc,recipient:FORGE_FEE_RECIPIENT,testnet:true};}
function feeLines(payloadBytes,withSite){var f=feeBreakdown(payloadBytes,withSite);var fmt=function(x){return x.toFixed(5).replace(/0+$/,"").replace(/\.$/,"");};return (withSite?"Domain site fee: 8 KAT\n":"")+"Inscription size fee: "+fmt(f.inscriptionFeeKat)+" KAT (0.05 KAT/KB exact)\nNetwork fee: exact Katoshi/vB shown at wallet approval\nSubtotal before network: "+fmt(f.subtotalKat)+" KAT\nFee recipient: "+f.recipient+" (existing FORGE fee address) \u2014 testnet, no value";}
var SITE_CAP=65000,site=null,siteBlobUrl=null,resolveBlobUrl=null,previewMode="desktop",previewZoom="fit",detailTab="website";
/* Site categories (2026-12-26, DeWayn): publisher picks one at
   publish; it rides the site record as cat and the Names
   Indexer files the site under it. Closed set — mirrors
   KAT_DOMAIN_SITE_CATEGORIES in src/kat-domains.js. A site
   with no cat (legacy) or an out-of-set cat displays as
   Uncategorized; never silently filed under Other. */
var SITE_CATS=[["interactive","Interactive"],["music","Music"],["business","Business"],["creator","Creator / Portfolio"],["tools","Tools"],["community","Community"],["personal","Personal"],["other","Other"]];
var SITE_CAT_LABEL={};SITE_CATS.forEach(function(x){SITE_CAT_LABEL[x[0]]=x[1];});
var siteCatSel="other";
function siteCatId(st){return st&&SITE_CAT_LABEL[st.cat]?st.cat:null;}
function siteCatLabel(st){var id=siteCatId(st);return id?SITE_CAT_LABEL[id]:"Uncategorized";}
function siteCat(){var v=null;["kd-site-cat","kd-dpub-cat"].forEach(function(id){var s=$(id);if(s&&s.value)v=s.value;});return v&&SITE_CAT_LABEL[v]?v:(SITE_CAT_LABEL[siteCatSel]?siteCatSel:"other");}
function syncSiteCat(v,src){if(!SITE_CAT_LABEL[v])v="other";siteCatSel=v;["kd-site-cat","kd-dpub-cat"].forEach(function(id){if(id===src)return;var s=$(id);if(s)s.value=v;});if(site)site.cat=v;}
function $(id){return document.getElementById(id);}
function byteLen(t){return new TextEncoder().encode(t).length;}
function detectSite(data,hint){var t=String(data||"").trim();
if(!t)return null;
if(/^<svg[\\s>]/i.test(t)||(/^(<\\?xml[^>]*>\\s*)?(<!--[^>]*-->\\s*)?<svg[\\s>]/i.test(t)))return"image/svg+xml";
if(/^<!doctype\\s+html/i.test(t)||/^<html[\\s>]/i.test(t)||/<(head|body|style|script|div|main|section|h1|p|a|button|canvas)[\\s>]/i.test(t))return"text/html";
if(hint==="image/svg+xml"||/\\.svg$/i.test(hint||""))return"image/svg+xml";
if(hint==="text/html"||/\\.html?$/i.test(hint||""))return"text/html";
return null;}
function externalRefs(data){var out=[],seen={},re=/(?:src|href)\\s*=\\s*["']((?:https?:)?\\/\\/[^"'\\s]+)|url\\(\\s*["']?((?:https?:)?\\/\\/[^)"'\\s]+)|@import\\s+(?:url\\()?["']((?:https?:)?\\/\\/[^"'\\s]+)/gi,m;
while((m=re.exec(data))&&out.length<10){var u=m[1]||m[2]||m[3];if(u&&!seen[u]){seen[u]=1;out.push(u);}}
return out;}
function siteWarnings(data){var w=[],ext=externalRefs(data);
if(ext.length)w.push("External resources (loaded by visitors' browsers, not on-chain): "+ext.join(" · "));
if(/javascript\\s*:/i.test(data))w.push("Contains javascript: links — review before claiming.");
if(/<form[\\s>]/i.test(data))w.push("Contains a form — forms are blocked in the sandboxed preview/resolve frame.");
return w;}
function previewDims(){return previewMode==="mobile"?{w:390,h:844,label:"Mobile 390×844"}:{w:1280,h:800,label:"Desktop 1280×800"};}
function isHiddenEl(el){var n=el;while(n){if(n.hidden)return true;n=n.parentNode||n.parent;}return false;}
function previewInto(el,st){if(!el)return;el.textContent="";
if(!st||!st.data)return null;
var d=previewDims(),shell=document.createElement("div");shell.className="kd-preview-shell";
shell.setAttribute("aria-label",d.label+" exact-viewport sandboxed preview; scroll inside preview only");
var stage=document.createElement("div");stage.className="kd-preview-stage";
var avail=(el.clientWidth||390)-2;if(!isFinite(avail)||avail<240)avail=388;
var scale=previewZoom==="100"?1:Math.min(1,avail/d.w);
stage.style.width=Math.round(d.w*scale)+"px";stage.style.height=Math.round(d.h*scale)+"px";
stage.setAttribute("data-viewport-width",String(d.w));stage.setAttribute("data-viewport-height",String(d.h));
stage.setAttribute("data-preview-scale",String(scale));
var f=document.createElement("iframe");f.className="kd-frame";
f.setAttribute("sandbox","allow-scripts");
f.setAttribute("allow","camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; usb 'none'");
f.setAttribute("referrerpolicy","no-referrer");f.setAttribute("loading","lazy");
f.title="Sandboxed .kat website preview at exact "+d.label+" viewport";
f.style.width=d.w+"px";f.style.height=d.h+"px";f.style.transform="scale("+scale+")";
f.setAttribute("width",String(d.w));f.setAttribute("height",String(d.h));
/* Exact user bytes via srcdoc: no wrapper, no injected CSS/reset, viewport meta preserved.
   Sandbox has allow-scripts only (no allow-same-origin), so the frame gets an opaque origin. */
f.srcdoc=st.data;
stage.appendChild(f);shell.appendChild(stage);el.appendChild(shell);return f;}
function renderSitePreviews(){["kd-site-preview","kd-dpub-preview"].forEach(function(id){var el=$(id);if(!el)return;
if(site&&isHiddenEl(el)){el.textContent="Preview ready — open this Publish tab to render the exact "+previewDims().label+" viewport.";return;}
previewInto(el,site);});
var d=previewDims(),msg=d.label+" · "+(previewZoom==="100"?"100% scroll-inside":"Fit")+" · exact bytes, never stretched";
["kd-preview-meta","kd-dpub-preview-meta"].forEach(function(id){var el=$(id);if(el)el.textContent=msg;});
document.querySelectorAll("[data-kd-preview-mode]").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-kd-preview-mode")===previewMode?"true":"false");});
document.querySelectorAll("[data-kd-preview-zoom]").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-kd-preview-zoom")===previewZoom?"true":"false");});}
function setSite(data,name,hint,fromCode){var metas=[$("kd-site-meta"),$("kd-dpub-meta")].filter(Boolean);
function sayMeta(t){metas.forEach(function(m){m.textContent=t;});}
if(!String(data||"").trim()){site=null;renderSitePreviews();
sayMeta("No website attached — name-only claim.");
syncUpdateBtn();return null;}
var ct=detectSite(data,hint),bytes=byteLen(data);
if(!ct){site=null;renderSitePreviews();
sayMeta("REJECTED — not recognized as single-file HTML or standalone SVG. Nothing attached; choose an .html/.svg file or paste complete code.");
syncUpdateBtn();return null;}
if(bytes>SITE_CAP){site=null;renderSitePreviews();
sayMeta("REJECTED — "+bytes.toLocaleString()+" bytes exceeds the 65,000-byte cap by "+(bytes-SITE_CAP).toLocaleString()+" bytes. Shrink the file; nothing attached.");
syncUpdateBtn();return null;}
var verEl=$("kd-site-version"),ver=verEl?parseInt(verEl.value,10):1;
if(!isFinite(ver)||ver<1)ver=1;
site={data:String(data),contentType:ct,name:name||"pasted code",bytes:bytes,version:ver,cat:siteCat()};
["kd-site-code","kd-dpub-code"].forEach(function(id){var code=$(id);if(code&&fromCode!==id)code.value=site.data;});
renderSitePreviews();
var w=siteWarnings(site.data);
sayMeta("✓ "+site.name+" · "+bytes.toLocaleString()+" / 65,000 B"+(w.length?" · ⚠ "+w.length+" warning(s) — shown at publish confirm":" · self-contained")+" → Step 2 preview");
openStep(2);
syncUpdateBtn();return site;}
function truncAddr(a){a=String(a||"UNKNOWN");return a.length>22?a.slice(0,12)+"…"+a.slice(-6):a;}
function openInfo(title,text){var m=$("kd-modal");if(!m)return;$("kd-modal-title").textContent=title;$("kd-modal-text").textContent=text;m.hidden=false;var x=$("kd-modal-x");if(x&&x.focus)x.focus();}
function closeInfo(){var m=$("kd-modal");if(m)m.hidden=true;}
function statusPill(el,short,full){if(!el)return;el.textContent="";var pill=document.createElement("div");pill.className="kd-pill";
var sp=document.createElement("span");sp.textContent=short;sp.title=short;pill.appendChild(sp);
var b=document.createElement("button");b.type="button";b.className="btn kd-ibtn";b.textContent="ⓘ";b.setAttribute("aria-label","Details: "+short);
b.addEventListener("click",function(){openInfo(short.split(" — ")[0],full);});pill.appendChild(b);el.appendChild(pill);}
function shortStatus(t){if(t.indexOf("SITE_PARSER_NOT_DEPLOYED")===0)return "⚠ Parser not deployed — draft saved, no charge";
return t.split("\\n")[0];}
/* Guided publish timeline: beginner always sees which of the two
   wallet prompts they are on and that Reveal is not a re-charge. */
function publishTimeline(stage,lines){
var txt=(lines||[]).join("\\n"),cur=0;
if(stage==="INSCRIBED_CONFIRMED")cur=4;
else if(stage==="REVEAL_BROADCAST_UNCONFIRMED"||/BROADCAST reveal/.test(txt))cur=3;
else if(stage==="COMMIT_CONFIRMED"||stage==="RECOVERY_COMMIT_FUNDED"||/REVEAL SIGNING REQUEST/.test(txt))cur=2;
else if(stage==="COMMIT_UNCONFIRMED_REVEAL_PENDING"||/BROADCAST commit/.test(txt))cur=1;
else if(stage==="WALLET_APPROVAL_PENDING"&&/REVEAL/.test(txt))cur=2;
else if(stage==="WALLET_APPROVAL_PENDING")cur=0;
else if(pendingRecovery())cur=2;
var nodes=["Commit pending/confirmed","Reveal approval (Prompt 2 of 2)","Reveal pending/confirmed","Website live"];
return nodes.map(function(n,i){return (i<cur?"✓ ":i===cur?"● ":"○ ")+n;}).join(" → ");}
function pendingRecovery(){try{return window.__katForge&&window.__katForge.recovery?window.__katForge.recovery():null;}catch(e){return null;}}
function publishChecklist(bytes){var f=feeBreakdown(bytes,true),fmt=function(x){return x.toFixed(5).replace(/0+$/,"").replace(/\.$/,"");};
return "HOW PUBLISHING WORKS — 2 wallet prompts, one guided flow:\\n"
+"1) COMMIT (approve + sign): pays 8 KAT domain site + "+fmt(f.inscriptionFeeKat)+" KAT inscription size (0.05 KAT/KB) + commit network fee. Reserves your website inscription — not live yet. Wait ~1 block.\\n"
+"2) REVEAL (approve + sign): tiny network fee ONLY. Publishes the actual website bytes. NOT a duplicate domain/size charge.\\n"
+"Total estimate: "+fmt(f.subtotalKat)+" KAT + 2 small network fees (exact Katoshi shown in each prompt). Keep this page open until Website live. Do NOT press Publish again.";}
function publishSay(lines){var t=(Array.isArray(lines)?lines:[lines]).join("\\n");
/* ONE status render (publish bar pill + ⓘ modal). Never mirror into kd-out/share: that was the duplicated paragraph wall. */
["kd-publish-status","kd-dpub-status"].forEach(function(id){statusPill($(id),shortStatus(t),t);});return t;}
function openStep(n){document.querySelectorAll("[data-kd-step]").forEach(function(d){d.open=String(n)===d.getAttribute("data-kd-step");});
if(n===2)renderSitePreviews();}
function normAddr(a){return String(a||"").trim().toLowerCase();}
function sameAddr(a,b){return !!a&&!!b&&normAddr(a)===normAddr(b);}
function ownerState(d){var a=account(),owner=d&&d.owner?String(d.owner):null;
if(!a)return{state:"none",account:null,owner:owner};
if(owner&&sameAddr(a,owner))return{state:"owner",account:a,owner:owner};
return{state:"wrong",account:a,owner:owner};}
function openWalletModal(){try{if(window.__katWallet&&window.__katWallet.openModal)window.__katWallet.openModal();}catch(e){}}
function draftKey(){return "kat_domain_site_draft";}
function readDraft(){try{return JSON.parse(localStorage.getItem(draftKey())||"null");}catch(e){return null;}}
function saveDraft(name,reason){if(!site){publishSay("NO WEBSITE FILE — choose or paste a single-file website in Step 1 before saving a draft. Nothing saved.");return null;}
var target=name||(detailData&&detailData.name)||(resolved&&resolved.name)||(($("kd-name")||{}).value||"");
var n=norm(target);var draft={name:n.full||String(target||""),fileName:site.name,contentType:site.contentType,data:site.data,bytes:site.bytes,version:site.version||1,cat:site.cat||siteCat(),savedAt:Date.now(),reason:reason||"manual"};
try{localStorage.setItem(draftKey(),JSON.stringify(draft));}catch(e){publishSay("DRAFT SAVE FAILED — browser storage unavailable/full. Keep your original file; nothing was charged or signed.");return null;}
publishSay("Draft saved on this device only: "+(draft.name||"no domain selected")+" · "+draft.fileName+" · "+draft.bytes.toLocaleString()+" bytes. It is NOT published and no fee was charged. After the gateway parser deploy, restore the draft and press PUBLISH WEBSITE once.");return draft;}
function restoreDraft(){var d=readDraft();
if(!d||!d.data){publishSay("NO SAVED DRAFT on this device — choose or paste your single-file website in Step 1.");return null;}
if(d.name&&$("kd-name"))$("kd-name").value=d.name;
var restored=setSite(d.data,d.fileName||"saved draft",d.contentType);
if(restored&&d.cat&&SITE_CAT_LABEL[d.cat])syncSiteCat(d.cat);
if(restored)publishSay("Draft restored: "+(d.name||"domain not selected")+(d.name&&detailName&&d.name!==detailName?" — WARNING: draft was saved for "+d.name+", but the open detail is "+detailName+"; the Publish button label names the actual target. Open "+d.name+" before publishing if that is the intended domain.":"")+" · "+restored.name+" · "+restored.bytes.toLocaleString()+" bytes. Preview Desktop + Mobile, connect the owner wallet, then press PUBLISH WEBSITE. Fee: 8 KAT + 0.05 KAT/KB + network.");
return restored;}
function clearDraft(){try{localStorage.removeItem(draftKey());}catch(e){}}
function publishPayloadBytes(){if(!site)return 0;var target=resolved||detailData;
try{if(target&&target.name)return byteLen(JSON.stringify({p:"kat-domain",op:"site",name:target.name,records:{site:{contentType:site.contentType,data:site.data,version:site.version||1,cat:siteCat()}}}));
var n=norm(($("kd-name")||{}).value||detailName||"");if(n.full)return payloadFor(n.full,account()||"tkat1p000000000000000000000000000000000000000000000000000000000",String(($("kd-url")||{}).value||"").trim()).bytes;}catch(e){}
return site.bytes+320;}
function updatePublishFee(){var boxes=[$("kd-publish-fee"),$("kd-dpub-fee")].filter(Boolean);if(!boxes.length)return;
boxes.forEach(function(b){b.textContent="";
if(!site){b.textContent="Attach a file — fee table: Site 8 KAT + size 0.05/KB + network.";return;}
var pb=publishPayloadBytes(),f=feeBreakdown(pb,true),fmt=function(x){return x.toFixed(5).replace(/0+$/,"").replace(/\.$/,"");};
var tbl=document.createElement("table");tbl.className="kd-feetable";
[["Name",(($("kd-name")||{}).value||"—")],["Site category",siteCatLabel(site)],["Domain site fee","8 KAT"],["Inscription size ("+pb.toLocaleString()+" B payload)",fmt(f.inscriptionFeeKat)+" KAT"],["Network fee","at wallet approval"],["Subtotal before network",fmt(f.subtotalKat)+" KAT"]].forEach(function(r){
var tr=document.createElement("tr");var a=document.createElement("td");a.textContent=r[0];var c=document.createElement("td");c.textContent=r[1];tr.appendChild(a);tr.appendChild(c);tbl.appendChild(tr);});
b.appendChild(tbl);
var rec=document.createElement("div");rec.className="kd-recip";
var rs=document.createElement("span");rs.textContent="Fee recipient "+truncAddr(f.recipient)+" · testnet, no value · checks before charge";rec.appendChild(rs);
var ib=document.createElement("button");ib.type="button";ib.className="btn kd-ibtn";ib.textContent="ⓘ";ib.setAttribute("aria-label","Fee recipient details");
ib.addEventListener("click",function(){openInfo("Fee recipient","Domain site fee: 8 KAT\\n"+feeLines(pb,true)+"\\nFile: "+site.name+" ("+site.bytes.toLocaleString()+" B); estimated inscription payload "+pb.toLocaleString()+" B.\\nON-CHAIN PERMANENT — this version cannot be edited/deleted. Parser/wallet/owner checks run before any charge or signing.");});
rec.appendChild(ib);b.appendChild(rec);
var chk=document.createElement("div");chk.className="kd-checklist";chk.textContent=publishChecklist(pb);b.appendChild(chk);});}
function payloadFor(full,account,url){var records={kat:account};
if(url)records.url=url;
if(site)records.site={contentType:site.contentType,data:site.data,version:site.version||1,cat:siteCat()};
if(!url&&!site)return{payload:full,contentType:"text/plain",bytes:byteLen(full)};
var payload=JSON.stringify({p:"kat-domain",op:"claim",name:full,records:records});
return{payload:payload,contentType:"application/json",bytes:byteLen(payload)};}
function renderResolve(d,targetId){var el=targetId&&typeof targetId!=="string"?targetId:$(targetId||"kd-resolve-site");if(!el)return;
el.textContent="";resolveBlobUrl=null;
if(!d)return;var r=d.records||{},st=r.site;
var head=document.createElement("h3");
head.textContent=(d.name||"Domain")+" website";
el.appendChild(head);
if(st&&st.data){var info=document.createElement("div");info.className="fg-help";
info.textContent="Latest owner-authorized site v"+(st.version||1)+": "+st.contentType+" · "+byteLen(st.data).toLocaleString()+" bytes · category "+siteCatLabel(st)+" · owner "+(d.owner||"UNKNOWN")+(d.height!==undefined&&d.height!==null?" · height "+d.height:"")+". Rendered sandboxed (allow-scripts only).";
el.appendChild(info);
var frameBox=document.createElement("div");el.appendChild(frameBox);
previewInto(frameBox,st);
var row=document.createElement("div");row.className="kd-row";
var raw=document.createElement("button");raw.type="button";raw.className="btn";raw.textContent="Open raw site";
raw.addEventListener("click",function(){var u=URL.createObjectURL(new Blob([st.data],{type:st.contentType}));window.open(u,"_blank","noopener");});
row.appendChild(raw);
if(d.inscriptionId&&gw()){[["Preview inscription","/preview/"],["Content / Raw","/content/"]].forEach(function(t){
var b=document.createElement("button");b.type="button";b.className="btn";b.textContent=t[0];
b.addEventListener("click",function(){window.open(gw()+t[1]+encodeURIComponent(d.inscriptionId),"_blank","noopener");});
row.appendChild(b);});}
el.appendChild(row);
if(d.siteHistory&&d.siteHistory.length){var hist=document.createElement("div");hist.className="fg-help";
hist.textContent="Version history (permanent): "+d.siteHistory.map(function(h){return "v"+h.version+" · "+h.contentType+" · "+h.bytes.toLocaleString()+" B"+(h.height!==null&&h.height!==undefined?" · height "+h.height:"")+" · "+h.inscriptionId;}).join("  |  ");
el.appendChild(hist);}
var w=siteWarnings(st.data);
if(w.length){var warn=document.createElement("div");warn.className="fg-help";
warn.textContent="WARNING: "+w.join(" WARNING: ");el.appendChild(warn);}
return;}
var none=document.createElement("div");none.className="fg-help";
none.textContent=st&&st.hasSite?("Site record present ("+st.contentType+", "+(st.bytes||"UNKNOWN")+" bytes) but gateway did not return site data — UNKNOWN, nothing rendered.")
:(r.url?("No on-chain site file. URL record: "+r.url):"No website attached to this domain — resolves to owner/records above.");
el.appendChild(none);
if(r.url){var row2=document.createElement("div");row2.className="kd-row";
var open=document.createElement("button");open.type="button";open.className="btn";open.textContent="Open URL record";
open.addEventListener("click",function(){window.open(r.url,"_blank","noopener");});
row2.appendChild(open);el.appendChild(row2);}}
function $(id){return document.getElementById(id);}
function gw(){try{if(typeof KAT_GATEWAY==="undefined"||!KAT_GATEWAY)return null;
var u=new URL(KAT_GATEWAY);if(u.protocol!=="https:"||/^(localhost|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|\\[?::1)/.test(u.hostname))return null;
return KAT_GATEWAY.replace(/\\/$/,"");}catch(e){return null;}}
function get(path){var g=gw();if(!g)return Promise.resolve({status:0,data:null});
return fetch(g+path,{signal:AbortSignal.timeout(10000),credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"})
.then(function(r){return r.json().catch(function(){return null;}).then(function(d){return{status:r.status,data:d};});})
.catch(function(){return{status:0,data:null};});}
var NAMESPACES=[["kat",".kat"],["kom",".kom"],["rom",".rom"],["8ie",".8ie"],["company",".company"],["nexthustle",".NextHustle"],["katordinals",".katordinals"],["enterprise",".enterprise"]];
var selNs="kat";
function nsDisplay(id){for(var i=0;i<NAMESPACES.length;i++)if(NAMESPACES[i][0]===id)return NAMESPACES[i][1];return "."+id;}
function nsKnown(id){return NAMESPACES.some(function(x){return x[0]===id;});}
function syncNsPills(){document.querySelectorAll("[data-kd-ns]").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-kd-ns")===selNs?"true":"false");});}
function setNs(id,quiet){if(!nsKnown(id))return;selNs=id;syncNsPills();if(!quiet)out("Namespace "+nsDisplay(id)+" selected — type a name and tap Check / Resolve. First confirmed claim wins in "+nsDisplay(id)+"; the same label in another namespace is a different name.");}
function norm(raw){var s=String(raw||"").trim().toLowerCase();var ns=selNs;
var dot=s.lastIndexOf(".");
if(dot>=0){var suf=s.slice(dot+1);
if(nsKnown(suf)){ns=suf;s=s.slice(0,dot);if(ns!==selNs)setNs(ns,true);}
else return{error:"."+suf+" is not a KAT testnet-registry namespace. Use .kat, .kom, .rom, .8ie, .company, .NextHustle, .katordinals or .enterprise — these are KAT testnet registry names only, not ICANN/DNS, and a name in the wrong namespace is a different asset, so nothing was checked."};}
if(s.length<1||s.length>63)return{error:"Name must be 1-63 characters before "+nsDisplay(ns)+"."};
if(!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(s)||s.indexOf("--")>=0)
return{error:"Use lowercase a-z, 0-9 and single hyphens only — no leading, trailing or double hyphen."};
return{label:s,full:s+"."+ns,namespace:ns,reserved:!!RESERVED[s]};}
function out(lines){var el=$("kd-out");if(el)el.textContent=(Array.isArray(lines)?lines:[lines]).join("\\n");}
function domOf(d){if(!d||typeof d!=="object")return null;
var x=d.domain&&typeof d.domain==="object"?d.domain:d;
return x&&(x.name||x.owner)?x:null;}
function domainState(res){var d=domOf(res&&res.data),x=(res&&res.data)||{};
if(x.reserved===true||x.status==="reserved")return"reserved";
if(x.available===true||x.claimable===true||x.status==="available")return"available";
if(d&&(d.owner||d.inscriptionId||x.status==="claimed"))return"claimed";
if(res&&res.status===404)return"available";
return"unknown";}
function arrOf(d){if(Array.isArray(d))return d;
if(d&&Array.isArray(d.domains))return d.domains;
if(d&&Array.isArray(d.items))return d.items;return null;}
function recLines(d){var r=d.records&&typeof d.records==="object"?d.records:{};
var lines=[(d.name||"UNKNOWN")+" — CLAIMED on KAT testnet (no value)",
"Owner (current inscription owner): "+(d.owner||"UNKNOWN")];
if(r.kat)lines.push("Record kat: "+r.kat);
if(r.url)lines.push("Record url: "+r.url);
if(r.site)lines.push("Record site: "+r.site.contentType+" single-file website"+(r.site.data?" ("+byteLen(r.site.data).toLocaleString()+" bytes, rendered below sandboxed)":r.site.hasSite?" ("+(r.site.bytes||"UNKNOWN")+" bytes)":""));
if(!r.kat&&!r.url&&!r.site)lines.push("Records: none set — resolves to the owner above.");
if(d.inscriptionId)lines.push("Claim inscription: "+d.inscriptionId);
if(d.height!==undefined&&d.height!==null)lines.push("Claim height: "+d.height);
return lines;}
var checked=null,busy=false,resolved=null;
function setClaim(){var b=$("kd-claim");if(!b)return;b.disabled=!!busy;
b.textContent=busy?"Claim working…":checked?("Claim "+checked+" — approve in wallet"):"Click to claim";}
function check(){var n=norm($("kd-name")?$("kd-name").value:"");
checked=null;setClaim();
if(n.error){out("INVALID NAME — "+n.error+" Nothing checked, nothing claimed.");return Promise.resolve(null);}
out("Checking "+n.full+" on the live testnet gateway…");
return get("/domain/"+encodeURIComponent(n.full)).then(function(res){
var d=domOf(res.data),err=res.data&&res.data.error,st=domainState(res);
if(st==="claimed"&&d){resolved=d;checked=null;setClaim();lastSiteSupport=siteSupport(res.data);var pm=pendingMark();if(pm&&pm.name===n.full)setPendingMark(null);out(recLines(d));renderResolve(null);var hasSite=!!(d.records&&d.records.site);renderDetail(d.name||n.full,"CLAIMED",d,hasSite?"Website live below — rendered sandboxed (allow-scripts only, no same-origin). Share the neat link, not the raw inscription URL.":"CLAIMED — NO WEBSITE YET. This name resolves to its owner/records; owner can publish a single-file website as a new version (8 KAT site fee + size + network).");syncUpdateBtn();return d;}
if(st==="available"&&n.reserved){checked=null;resolved=null;setClaim();renderResolve(null);renderDetail(n.full,"RESERVED",null,"Reserved names are blocked and cannot be claimed. Nothing is indexed under this name.");out(n.full+" — RESERVED. Reserved names are blocked and cannot be claimed.");syncUpdateBtn();return null;}
if(st==="available"){
checked=n.full;resolved=null;setClaim();renderResolve(null);lastSiteSupport=siteSupport(res.data);var pm2=pendingMark();renderDetail(n.full,"AVAILABLE — NOT CLAIMED / NOT INDEXED",null,(pm2&&pm2.name===n.full)?"CLAIM STARTED LOCALLY on this device — if a commit already paid the 8 KAT site fee, do NOT claim again (double charge). Check FORGE stage/wallet activity for the commit tx; reveal may still be pending.":"No claim inscription for this name in the live indexer yet. Claim it below — first confirmed claim wins.");syncUpdateBtn();
out([n.full+" — AVAILABLE on KAT testnet (no value).",
"First confirmed claim inscription wins — someone else can still beat you to confirmation.",
"Price: inscription fee only (FORGE 0.05 KAT/KB + network, tiny). No extra domain price is set; DeWayn's domain pricing is still open.",
"Connect a tkat1p wallet, optionally add a URL record and/or drop a single-file website above, then Claim — you approve commit and reveal in your wallet (approve, then sign). With website: domain site fee 8 KAT + inscription 0.05 KAT/KB + network. Name-only: inscription fee only. Testnet, no value."].concat(site&&lastSiteSupport&&!lastSiteSupport.supported?["SITE_PARSER_NOT_DEPLOYED — gateway domain view has no siteHistory/capability (old parser). A website claim would NOT register, so Claim will stop before charging 8 KAT. Claim name-only, or wait for the gateway deploy, then publish the site."]:[]));
return null;}
if(st==="reserved"||(err&&/RESERVED/.test(String(err)))){renderDetail(n.full,"RESERVED",null,"Reserved names are blocked and cannot be claimed.");out(n.full+" — RESERVED. Reserved names are blocked and cannot be claimed.");return null;}
renderDetail(n.full,"UNKNOWN",null,"Gateway did not answer clearly (HTTP "+res.status+"). Availability is never invented — try again when the gateway is up.");
out(n.full+" — UNKNOWN. The gateway domains route did not answer clearly (HTTP "+res.status+"). Availability is never invented — try again when the gateway is up. Nothing claimed.");
return null;});}
function renderList(el,arr,empty){if(!el)return;el.textContent="";
if(!arr){var u=document.createElement("div");u.className="fg-help";
u.textContent="UNKNOWN — gateway domains route unavailable. Nothing invented.";el.appendChild(u);return;}
if(!arr.length){var e=document.createElement("div");e.className="fg-help";
e.textContent=empty;el.appendChild(e);return;}
arr.slice(0,200).forEach(function(d){if(!d||!d.name)return;
var b=document.createElement("button");b.type="button";b.className="btn kd-item";
var t=document.createElement("b");t.textContent=d.name;b.appendChild(t);
b.appendChild(document.createTextNode(" — owner "+(d.owner?String(d.owner).slice(0,18)+"…":"UNKNOWN")
+(d.height!==undefined&&d.height!==null?" · height "+d.height:"")
+(d.records&&d.records.site?" · website · "+siteCatLabel(d.records.site):" · no website")+(d.records&&d.records.url?" · "+d.records.url:"")+" · tap to open/share"));
b.title="Open "+d.name+" detail / share page";b.addEventListener("click",function(){openDomain(d.name);});
el.appendChild(b);});}
function listAll(){return get("/domains?limit=100").then(function(res){
renderList($("kd-list"),res.status===200?arrOf(res.data):null,
"No KAT names claimed on testnet yet — be the first.");});}
function account(){try{return window.__katWallet&&window.__katWallet.account?window.__katWallet.account():null;}catch(e){return null;}}
function mine(){var a=account(),el=$("kd-mine");
if(!a){if(el)el.textContent="Connect a tkat1p wallet first — My Domains reads /address/<your address>/domains from the gateway.";return Promise.resolve();}
return get("/address/"+encodeURIComponent(a)+"/domains").then(function(res){
renderList(el,res.status===200?arrOf(res.data):null,
"No KAT names owned by "+a+" yet.");});}
function syncUpdateBtn(){var target=resolved||detailData,label="PUBLISH WEBSITE";
var rec=pendingRecovery();
if(rec&&!busy)label="RETRY REVEAL ONLY — NO NEW 8 KAT/SIZE CHARGE";
else if(busy)label="PUBLISHING… (press for status)";
else if(target&&target.name)label="PUBLISH TO "+target.name.toUpperCase();
else if(checked)label="CLAIM + PUBLISH TO "+checked.toUpperCase();
["kd-site-update","kd-dpub-publish"].forEach(function(id){var b=$(id);if(!b)return;b.disabled=false;b.textContent=label;});
["kd-abandon-commit","kd-dpub-abandon"].forEach(function(id){var b=$(id);if(b)b.hidden=!rec;});
var os=ownerState(target),line;
if(rec)line="⚠ FUNDED COMMIT PENDING REVEAL for "+rec.title+" — fresh publish is BLOCKED (double-charge guard). Press RETRY REVEAL ONLY (tiny network fee) or Abandon funded commit.";
else if(!target||!target.owner)line="Owner: open/check a claimed domain (connected: "+(os.account?truncAddr(os.account):"none")+").";
else if(os.state==="owner")line="✓ Owner check PASS — "+truncAddr(os.account);
else if(os.state==="wrong")line="⚠ WRONG OWNER — connected "+truncAddr(os.account)+" ≠ owner "+truncAddr(os.owner)+". Switch wallet; nothing charged.";
else line="⚠ WALLET NOT CONNECTED — owner "+truncAddr(os.owner)+". Connect/unlock it to publish.";
["kd-ownerline","kd-dpub-owner"].forEach(function(id){var el=$(id);if(el)el.textContent=line;});
updatePublishFee();}

function retryReveal(){var rec=pendingRecovery();
if(!rec){publishSay("NO FUNDED COMMIT SESSION — nothing to retry. Choose a website and press PUBLISH WEBSITE.");syncUpdateBtn();return Promise.resolve();}
if(busy){publishSay("REVEAL ALREADY WORKING — wait for the wallet prompt. Nothing new was sent.");return Promise.resolve();}
busy=true;syncUpdateBtn();
publishSay([publishTimeline("RECOVERY_COMMIT_FUNDED",[]),
"RETRY REVEAL ONLY for "+rec.title+" — Wallet prompt 2 of 2 (approve, then sign). Tiny network fee only; NO new 8 KAT domain site or inscription size charge — already paid in the funded commit.",
"Commit: "+rec.commit.txid+":"+rec.commit.vout+" · reserve "+rec.commit.amountSat+" Katoshi",
"Keep this page open until Website live. Do NOT press Publish again."]);
var mirror=setInterval(function(){try{var fst=window.__katForge.state();
if(fst&&fst.lines)publishSay([publishTimeline(fst.stage,fst.lines)+" · "+fst.stage,
"Publishing "+rec.title+" — stage "+fst.stage].concat(fst.lines));}catch(e){}},1200);
return window.__katForge.signAndBroadcast().then(function(fst){
clearInterval(mirror);busy=false;syncUpdateBtn();
var stage=fst&&fst.stage?fst.stage:"UNKNOWN",lines=(fst&&fst.lines)||[];
publishSay([publishTimeline(stage,lines)+" · "+stage].concat(lines).concat(
stage==="INSCRIBED_CONFIRMED"?["✓ Website live — indexer verify: refreshing from the gateway now."]
:["Reveal not confirmed yet — the button stays RETRY REVEAL ONLY. Do NOT publish again (double charge)."]));
if(stage==="INSCRIBED_CONFIRMED"){clearDraft();
setTimeout(function(){check();mine();listAll();if(idxData)loadIndexer();},1500);}
return fst;},function(e){clearInterval(mirror);busy=false;syncUpdateBtn();
publishSay([publishTimeline("RECOVERY_COMMIT_FUNDED",[]),
"REVEAL RETRY FAILED: "+((e&&e.code)||(e&&e.message)||"UNKNOWN")+" — commit stays funded; press RETRY REVEAL ONLY again. No new domain/size charge."]);});}
function abandonFundedCommit(){var rec=pendingRecovery();if(!rec){syncUpdateBtn();return;}
if(!window.confirm("Abandon the funded commit for "+rec.title+"?\nCommit: "+rec.commit.txid+"\nWARNING: the 8 KAT domain site fee + inscription size fee already paid are NOT refunded, the "+rec.commit.amountSat+" Katoshi reserve stays at the commit address, and the website will NOT publish from this recovery record. A fresh publish pays the full fee again.\nOnly abandon if you accept losing that commit. Continue?")){
publishSay("Abandon cancelled — funded commit kept. Press RETRY REVEAL ONLY to finish publishing; no new domain/size charge.");return;}
window.__katForge.abandonRecovery();syncUpdateBtn();
publishSay("Funded commit abandoned by you for "+rec.title+". Fees already paid are not refunded; reserve stays at the commit address. Fresh publish is unblocked and will pay the full 8 KAT + size + network again.");}
/* Reconstruct a funded commit after refresh/old page: exact fee
   output (8 KAT + 5000*payloadBytes to FORGE recipient) + unspent
   commit reserve output 0 + change to owner + owner input. Match
   is exact-amount, so adopting it can only reveal the same payload. */
function scanFundedCommit(d,bytes){var feeSat=800000000+5000*bytes;
return get("/address/"+encodeURIComponent(d.owner)).then(function(res){
var act=res.data&&res.data.activity;if(!Array.isArray(act))return null;
var txids=act.slice(0,12).map(function(a){return a&&a.txid;}).filter(Boolean);
return Promise.all(txids.map(function(t){return get("/tx/"+t);})).then(function(rs){
var matches=[];
rs.forEach(function(r){var tx=r.data&&r.data.tx;if(!tx||!tx.vout)return;
var feeOut=tx.vout.filter(function(o){return o.address===FORGE_FEE_RECIPIENT&&o.valueSat===feeSat;});
var commitOut=tx.vout.filter(function(o){return o.n===0&&!o.spent&&o.valueSat>330&&o.valueSat<100000&&o.address!==d.owner&&o.address!==FORGE_FEE_RECIPIENT;});
var changeOut=tx.vout.filter(function(o){return o.address===d.owner;});
var inOwner=(tx.vin||[]).some(function(i){return i.address===d.owner;});
if(feeOut.length&&commitOut.length&&changeOut.length&&inOwner)
matches.push({tx:tx,commitOut:commitOut[0]});});
if(!matches.length)return null;
matches.sort(function(a,b){return (b.tx.height||0)-(a.tx.height||0);});
var m=matches[0],reserve=m.commitOut.valueSat;
var feeRate=Math.max(1,(reserve-330)/(Math.ceil(bytes/4)+260));
return{commit:{txid:m.tx.txid,vout:m.commitOut.n,amountSat:reserve,
address:m.commitOut.address,feeRate:feeRate,feeRecipient:FORGE_FEE_RECIPIENT},
matches:matches.length,height:m.tx.height};});}).catch(function(){return null;});}
function updateSite(){if(pendingRecovery())return retryReveal();
if(busy){publishSay("PUBLISH ALREADY WORKING — wait for the FORGE/wallet stage. Nothing new was sent.");return Promise.resolve();}
var target=resolved||detailData;
if(!target||!target.name){publishSay("NO DOMAIN SELECTED — check/open a claimed .kat domain first, then press PUBLISH WEBSITE. Nothing signed.");return Promise.resolve();}
if(!site){publishSay("NO WEBSITE FILE — Step 1 is empty. Choose or paste your single-file HTML/SVG, preview it in Step 2, then press PUBLISH WEBSITE TO "+target.name.toUpperCase()+". Nothing signed.");
if(detailData&&detailData.name===target.name)showDetailTab("publish");var drop=$("kd-dpub-drop")||$("kd-drop");if(drop&&drop.focus)drop.focus();return Promise.resolve();}
var os=ownerState(target);
if(os.state==="none"){saveDraft(target.name,"wallet-not-connected");publishSay("WALLET NOT CONNECTED — opening wallet connect. Connect/unlock the owner wallet "+target.owner+", then press PUBLISH WEBSITE again. Draft saved on this device; nothing charged or signed.");openWalletModal();return Promise.resolve();}
if(os.state==="wrong"){saveDraft(target.name,"wrong-owner");publishSay("WRONG OWNER — connected wallet "+os.account+" is not the owner of "+target.name+". Owner is "+target.owner+". Switch/import the owner wallet, then press PUBLISH WEBSITE again. Draft saved; nothing charged or signed.");openWalletModal();return Promise.resolve();}
publishSay("Checking "+target.name+" owner + gateway site parser before any charge…");
return get("/domain/"+encodeURIComponent(target.name)).then(function(res){
var d=domOf(res.data),st=domainState(res);
if(st!=="claimed"||!d){publishSay(target.name+" — UNKNOWN on fresh gateway check (HTTP "+res.status+"). Publish stopped before charging 8 KAT; nothing signed. Try again when the gateway answers.");return null;}
resolved=d;detailData=d;lastSiteSupport=siteSupport(res.data);
var fresh=ownerState(d);
if(fresh.state!=="owner"){saveDraft(d.name,"wrong-owner-fresh");publishSay("WRONG OWNER — fresh gateway owner is "+d.owner+", connected wallet is "+(fresh.account||"none")+". Switch/import the owner wallet. Draft saved; nothing charged or signed.");openWalletModal();syncUpdateBtn();return null;}
if(!lastSiteSupport.supported){saveDraft(d.name,"site-parser-not-deployed");publishSay("SITE_PARSER_NOT_DEPLOYED — gateway domain view has no siteHistory/capability (old parser), so this website would NOT register. Publish stopped BEFORE charging 8 KAT; nothing signed. SideKick/AWS gateway parser deploy is needed. Your draft is saved on this device — after deploy, restore it and press PUBLISH WEBSITE once.");syncUpdateBtn();return null;}
if(!window.__katForge||!window.__katForge.prepare||!window.__katForge.signAndBroadcast){publishSay("FORGE SIGNING UNAVAILABLE in this build — nothing published or charged. Draft remains in Step 1; save it before leaving.");return null;}
var cur=(d.records&&d.records.site&&d.records.site.version)||0,histMax=0;
(d.siteHistory||[]).forEach(function(h){if(h.version>histMax)histMax=h.version;});
var ver=Math.max(site.version||1,cur+1,histMax+1);
var payload=JSON.stringify({p:"kat-domain",op:"site",name:d.name,records:{site:{contentType:site.contentType,data:site.data,version:ver,cat:siteCat()}}});
var bytes=byteLen(payload);
if(bytes>SITE_CAP){publishSay("PAYLOAD TOO BIG — "+bytes.toLocaleString()+" bytes is over the 65,000-byte cap. Shrink the website file. Nothing signed; 8 KAT not charged.");return null;}
var warn=siteWarnings(site.data);
return scanFundedCommit(d,bytes).then(function(found){
if(found){publishSay([publishTimeline("RECOVERY_COMMIT_FUNDED",[]),
"FUNDED COMMIT FOUND on-chain for this exact website payload — you already paid 8 KAT + size. Fresh publish stopped to prevent a double charge.",
"Using latest funded commit "+found.commit.txid+" (height "+found.height+", reserve "+found.commit.amountSat+" Katoshi)"+(found.matches>1?"; "+found.matches+" funded commits match this payload — reveal only once, older reserves stay at the commit address":"")+".",
"Now RETRY REVEAL ONLY: Wallet prompt 2 of 2, tiny network fee only."]);
return window.__katForge.prepare({kind:"inscribe-text",contentType:"application/json",payloadBytes:new TextEncoder().encode(payload),extraServiceFeeSat:DOMAIN_SITE_FEE_SAT,title:"Publish "+d.name+" v"+ver})
.then(function(){window.__katForge.adoptCommit(found.commit);syncUpdateBtn();return retryReveal();});}
return proceedPublish();});
function proceedPublish(){
if(!window.confirm("Publish "+d.name+" website v"+ver+" on KAT TESTNET?\nPayload: "+bytes.toLocaleString()+" bytes · "+site.contentType+"\nON-CHAIN PERMANENT — make it look good. This version cannot be edited or deleted; publish another version to update, old versions stay in history.\\nCategory: "+siteCatLabel(site)+" — the Names Indexer files this site under "+siteCatLabel(site)+".\\n"+feeLines(bytes,true)+(warn.length?"\nWARNING: "+warn.join("\nWARNING: "):"")+"\n"+publishChecklist(bytes))){
publishSay("Publish cancelled at confirmation — nothing signed, broadcast, or charged.");return null;}
busy=true;syncUpdateBtn();publishSay([publishTimeline("WALLET_APPROVAL_PENDING",[]),"Preparing publish for "+d.name+" website v"+ver+" — Wallet prompt 1 of 2 COMMIT next (8 KAT + size + network, reserves inscription). Prompt 2 REVEAL after ~1 block is tiny network fee only. Keep page open; do not press Publish again."]);
return window.__katForge.prepare({kind:"inscribe-text",contentType:"application/json",payloadBytes:new TextEncoder().encode(payload),extraServiceFeeSat:DOMAIN_SITE_FEE_SAT,title:"Publish "+d.name+" v"+ver})
.then(function(){publishSay("FORGE packet ready for "+d.name+" v"+ver+" — opening wallet approval/signing now. Approve commit, then reveal.");
var mirror=setInterval(function(){try{var fst=window.__katForge.state();if(fst&&fst.lines)publishSay([publishTimeline(fst.stage,fst.lines)+" · "+fst.stage,"Publishing "+d.name+" v"+ver+" — stage "+fst.stage].concat(fst.lines));}catch(e){}},1200);
return window.__katForge.signAndBroadcast().then(function(fst){clearInterval(mirror);busy=false;syncUpdateBtn();
var stage=fst&&fst.stage?fst.stage:"UNKNOWN",lines=(fst&&fst.lines)||[];
publishSay([publishTimeline(stage,lines)+" · "+stage,"Publish "+d.name+" v"+ver+" — stage "+stage].concat(lines).concat(stage==="INSCRIBED_CONFIRMED"?["✓ Website live — indexer verify: refreshing "+d.name+" from the gateway now."]:["PENDING/UNKNOWN — do not publish again. If a commit was funded, use RETRY REVEAL ONLY (tiny network fee, no new 8 KAT/size charge)."]));syncUpdateBtn();
if(stage==="INSCRIBED_CONFIRMED"){clearDraft();setTimeout(function(){check();mine();listAll();if(idxData)loadIndexer();},1500);}
return fst;},function(e){clearInterval(mirror);throw e;});})
.catch(function(e){busy=false;syncUpdateBtn();publishSay([publishTimeline(pendingRecovery()?"RECOVERY_COMMIT_FUNDED":"IDLE",[]),
"Publish failed: "+((e&&e.code)||(e&&e.message)||"UNKNOWN")+" — nothing changes until a reveal confirms and the gateway indexer reads it back. If a commit was funded, the button is now RETRY REVEAL ONLY — do NOT publish again."]);syncUpdateBtn();});}
});}
function publishWebsite(source){if(pendingRecovery())return retryReveal();
if(busy){publishSay("PUBLISH ALREADY WORKING — wait for the FORGE/wallet stage. Nothing new was sent.");return Promise.resolve();}
var target=(source==="detail"&&detailData&&detailData.name)?detailData:(resolved&&resolved.name?resolved:null);
if(!site){publishSay("NO WEBSITE FILE — Step 1 is empty. Choose or paste your single-file HTML/SVG, preview Desktop + Mobile in Step 2, then press PUBLISH WEBSITE. Nothing signed or charged.");
if(source==="detail")showDetailTab("publish");var drop=$(source==="detail"?"kd-dpub-drop":"kd-drop");if(drop&&drop.focus)drop.focus();return Promise.resolve();}
if(target&&target.owner)return updateSite();
var raw=target&&target.name?target.name:(source==="detail"&&detailName?detailName:(($("kd-name")||{}).value||""));
var n=norm(raw);
if(n.error){publishSay("INVALID DOMAIN — "+n.error+" Enter the .kat name, check it, then press PUBLISH WEBSITE. Nothing signed.");showSub("claim");var ni=$("kd-name");if(ni&&ni.focus)ni.focus();return Promise.resolve();}
if($("kd-name"))$("kd-name").value=n.full;
if(checked===n.full){
if(!account()){saveDraft(n.full,"wallet-not-connected");publishSay("WALLET NOT CONNECTED — opening wallet connect. Connect/unlock a tkat1p wallet, then press CLAIM + PUBLISH WEBSITE again. Draft saved; nothing charged.");openWalletModal();return Promise.resolve();}
return claim();}
publishSay("Checking "+n.full+" before publish — claimed names publish as owner update; available names claim + publish in one flow…");
return check().then(function(d){
if(resolved&&resolved.name===n.full)return updateSite();
if(checked===n.full){
if(!account()){saveDraft(n.full,"wallet-not-connected");publishSay("WALLET NOT CONNECTED — "+n.full+" is available. Opening wallet connect; connect/unlock tkat1p, then press CLAIM + PUBLISH WEBSITE again. Draft saved; nothing charged.");openWalletModal();return null;}
return claim();}
publishSay((($("kd-out")||{}).textContent||n.full+" status UNKNOWN")+"\nPublish not started — fix the status above, then press PUBLISH WEBSITE again. Nothing signed or charged.");return null;});}
function claim(){if(pendingRecovery()){publishSay("FUNDED COMMIT PENDING REVEAL — fresh claim/publish blocked (double-charge guard). Finishing the reveal only.");return retryReveal();}
if(busy){out("Claim already working — wait for the wallet/FORGE stage above. Nothing new sent.");return Promise.resolve();}
var inputNorm=norm($("kd-name")?$("kd-name").value:"");
if(checked&&(!inputNorm.full||inputNorm.full!==checked))checked=null;
if(!checked){out("Checking availability before claim — one moment…");setClaim();
return check().then(function(){if(checked)return claim();
out(($("kd-out")?$("kd-out").textContent:"")+" Claim not started — fix the name/status above, then press Click to claim again.");return null;});}
var n=norm(checked),url=String(($("kd-url")||{}).value||"").trim(),a=account();
if(n.error||n.reserved){out("INVALID OR RESERVED NAME — nothing claimed.");return Promise.resolve();}
if(url&&!/^https:\\/\\//.test(url)){out("URL record must start with https:// — fix it or clear it. Nothing claimed.");return Promise.resolve();}
if(!a||!/^tkat1p[ac-hj-np-z02-9]{58}$/.test(a)){
if(site)saveDraft(n.full,"wallet-not-connected");publishSay("WALLET NOT CONNECTED — opening wallet connect. Connect/unlock a tkat1p testnet account, then press "+(site?"CLAIM + PUBLISH WEBSITE":"Claim "+n.full)+" again. "+(site?"Draft saved on this device. ":"")+"No request sent, nothing claimed or charged.");
try{if(window.__katWallet&&window.__katWallet.openModal)window.__katWallet.openModal();}catch(e){}
return Promise.resolve();}
if(!window.__katForge||!window.__katForge.prepare||!window.__katForge.signAndBroadcast){
out("FORGE signing unavailable in this build — nothing claimed.");return Promise.resolve();}
var pmk=pendingMark();
if(pmk&&pmk.name===n.full&&pmk.account===a&&!window.confirm("A claim for "+n.full+" was already started on this device"+(pmk.withSite?" WITH a website (8 KAT site fee)":"")+". If its commit already paid, claiming again pays the fee AGAIN and the first reveal may still register. Continue only if no commit transaction exists. Continue?")){
out("Claim stopped — pending-claim guard. Check FORGE stage / wallet activity for the earlier commit; if it confirmed, finish the reveal from that session instead of re-claiming. Nothing signed.");return Promise.resolve();}
busy=true;setClaim();out("Re-checking "+n.full+" before signing…");
return get("/domain/"+encodeURIComponent(n.full)).then(function(res){
var d=domOf(res.data),st=domainState(res);
if(st==="claimed"&&d){busy=false;checked=null;setClaim();
out(recLines(d).concat(["Claim stopped — already claimed. Nothing signed."]));return null;}
if(st!=="available"){
busy=false;setClaim();
out(n.full+" — UNKNOWN on re-check (HTTP "+res.status+"). Claim stopped; availability is never invented. Nothing signed.");return null;}
var pf=payloadFor(n.full,a,url),payload=pf.payload,ct=pf.contentType;
var sup=siteSupport(res.data);lastSiteSupport=sup;
if(site&&!sup.supported){busy=false;setClaim();
saveDraft(n.full,"site-parser-not-deployed");publishSay("SITE_PARSER_NOT_DEPLOYED — gateway domain view has no siteHistory/capability (old site parser), so this website claim would not register. Claim stopped BEFORE charging the 8 KAT domain site fee; nothing signed. SideKick/AWS gateway parser deploy is needed. Draft saved on this device — after deploy, restore it and press CLAIM + PUBLISH WEBSITE once. Or Clear website and claim the name only now.");return null;}
var cap=site?sup.cap:SITE_CAP;
if(pf.bytes>cap){busy=false;setClaim();
out("Claim payload is "+pf.bytes.toLocaleString()+" bytes \u2014 over the "+cap.toLocaleString()+"-byte cap by "+(pf.bytes-cap).toLocaleString()+" bytes (JSON wrapping counts). Shrink the website file. Nothing signed, 8 KAT not charged.");return null;}
var svcKat=(pf.bytes*0.00005).toFixed(5).replace(/0+$/,"").replace(/\.$/,"");
var warn=site?siteWarnings(site.data):[];
if(!window.confirm("Claim "+n.full+" on KAT TESTNET?\\nPayload: "+pf.bytes.toLocaleString()+" bytes \u00b7 "+ct+(site?"\\nWebsite v"+site.version+": "+site.name+" ("+site.contentType+", "+site.bytes.toLocaleString()+" bytes) in the claim inscription\\nCategory: "+siteCatLabel(site)+" — the Names Indexer files this site under "+siteCatLabel(site)+".\\nON-CHAIN PERMANENT \u2014 make it look good. Published version cannot be edited or deleted; publish a new version inscription to update, old version stays in history.":"")+"\\n"+feeLines(pf.bytes,!!site)+""+(warn.length?"\\nWARNING: "+warn.join("\\nWARNING: "):"")+"\\nFirst confirmed claim wins. Testnet has no value; mainnet is not live.\\nYou approve commit, then reveal, in your wallet (approve, then sign).")){
busy=false;setClaim();out("Claim cancelled — nothing signed or broadcast.");return null;}
setPendingMark({name:n.full,account:a,bytes:pf.bytes,withSite:!!site,ts:Date.now()});
out("Preparing claim inscription for "+n.full+" via FORGE…");
return window.__katForge.prepare({kind:"inscribe-text",contentType:ct,
payloadBytes:new TextEncoder().encode(payload),extraServiceFeeSat:site?DOMAIN_SITE_FEE_SAT:0,title:"Claim "+n.full})
.then(function(){var mirror=setInterval(function(){
try{var st=window.__katForge.state();
if(st&&st.lines)out(["Claiming "+n.full+" — FORGE stage "+st.stage].concat(st.lines));}catch(e){}},1200);
return window.__katForge.signAndBroadcast().then(function(st){
clearInterval(mirror);busy=false;
var stage=st&&st.stage?st.stage:"UNKNOWN";
out(["Claim "+n.full+" — FORGE stage "+stage].concat((st&&st.lines)||[]));
if(stage==="INSCRIBED_CONFIRMED"){checked=null;setClaim();setPendingMark(null);
setTimeout(function(){check();mine();listAll();},1500);}
else setClaim();
return st;},function(e){clearInterval(mirror);throw e;});});
}).catch(function(e){busy=false;setClaim();
out("Claim failed: "+((e&&e.code)||(e&&e.message)||"UNKNOWN")+" — see the FORGE tab for the signing stage. Nothing is claimed until a reveal confirms and the gateway reads it back.");});}

var detailName=null,detailData=null,lastSiteSupport=null;
function shareUrl(full,open){var p=location.pathname||"/";if(p.slice(-10)==="/index.html")p=p.slice(0,-10);if(p==="/")p="";return location.origin+p+"/#domain/"+full+(open?"/open":"");}
function shortDomainUrl(full){var o=(typeof location!=="undefined"&&location.origin&&location.origin!=="null")?location.origin:"https://8ie8ieengine.xyz";return o+"/d/?"+encodeURIComponent(full);}
function parseRoute(hash){var m=String(hash||"").match(/^#domains?\\/([^/?#]+)(\\/open)?\\/?$/);if(!m)return null;var raw=m[1];try{raw=decodeURIComponent(raw);}catch(e){}var n=norm(raw);return n.error?{error:n.error,raw:raw,open:!!m[2]}:{label:n.label,full:n.full,reserved:n.reserved,open:!!m[2]};}
function siteSupport(data){if(!data||typeof data!=="object")return{supported:false,cap:SITE_CAP,reason:"no gateway domain view"};
var cap=Number(data.domainSiteCap||(data.capabilities&&data.capabilities.domainSiteCap))||SITE_CAP;
var ok=Array.isArray(data.siteHistory)||!!data.domainSiteCap||!!(data.capabilities&&data.capabilities.domainSite);
return{supported:ok,cap:cap,reason:ok?"gateway site-record parser present":"gateway domain view has no siteHistory/capability (old parser)"};}
function pendingMark(){try{return JSON.parse(localStorage.getItem("kat_domain_pending")||"null");}catch(e){return null;}}
function setPendingMark(v){try{if(v)localStorage.setItem("kat_domain_pending",JSON.stringify(v));else localStorage.removeItem("kat_domain_pending");}catch(e){}}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function copyText(t,statusEl){function done(ok){if(statusEl)statusEl.textContent=ok?"Share link copied: "+t:"Copy failed — select the link above manually.";}
function fallback(){try{var ta=document.createElement("textarea");ta.value=t;document.body.appendChild(ta);ta.select();var ok=document.execCommand&&document.execCommand("copy");if(ta.remove)ta.remove();done(!!ok);}catch(e){done(false);}}
if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(function(){done(true);},fallback);else fallback();}
function drawQr(box,text){box.textContent="";try{var qr=qrcode(0,"M");qr.addData(text);qr.make();var n=qr.getModuleCount(),cv=document.createElement("canvas");cv.width=cv.height=(n+8)*6;cv.setAttribute("role","img");cv.setAttribute("aria-label","QR code for "+text);var ctx=cv.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,cv.width,cv.height);ctx.fillStyle="#000";for(var r=0;r<n;r++)for(var c=0;c<n;c++)if(qr.isDark(r,c))ctx.fillRect((c+4)*6,(r+4)*6,6,6);box.appendChild(cv);}catch(e){box.textContent="QR unavailable — use the share link above.";}}
function metaBox(parent,label,value){var d=el("div");d.appendChild(el("b",null,label));d.appendChild(el("div",null,value));parent.appendChild(d);}
function showDetailTab(name){detailTab=name;var box=$("kd-detail");if(!box)return;
box.querySelectorAll("[data-kd-detail-panel]").forEach(function(p){p.hidden=p.getAttribute("data-kd-detail-panel")!==name;});
box.querySelectorAll("[data-kd-detail-tab]").forEach(function(t){t.setAttribute("aria-selected",t.getAttribute("data-kd-detail-tab")===name?"true":"false");});
if(name==="publish"){renderSitePreviews();syncUpdateBtn();}
if(name==="website"&&detailData){var sb=$("kd-detail-site");if(sb)renderResolve(detailData,sb);}}
function attachPreviewControls(root){if(!root||!root.querySelectorAll)return;
root.querySelectorAll("[data-kd-preview-mode]").forEach(function(b){b.addEventListener("click",function(){previewMode=b.getAttribute("data-kd-preview-mode");
var p=$("panel-domains");if(p)p.classList.toggle("kd-preview-mobile",previewMode==="mobile");renderSitePreviews();
var sb=$("kd-detail-site");if(sb&&detailData&&detailTab==="website")renderResolve(detailData,sb);});});
root.querySelectorAll("[data-kd-preview-zoom]").forEach(function(b){b.addEventListener("click",function(){previewZoom=b.getAttribute("data-kd-preview-zoom");renderSitePreviews();
var sb=$("kd-detail-site");if(sb&&detailData&&detailTab==="website")renderResolve(detailData,sb);});});}
function buildPublishWizard(container,targetName){container.textContent="";
var wiz=el("div","kd-wizard");wiz.id="kd-detail-publish-wizard";
function acc(n,title,open){var d=document.createElement("details");d.className="kd-acc";d.setAttribute("data-kd-step",String(n));if(open)d.open=true;
var sm=document.createElement("summary");sm.textContent=title;d.appendChild(sm);var bd=el("div","kd-accbody");d.appendChild(bd);wiz.appendChild(d);return bd;}
var acc1=acc(1,"Step 1 — Choose your single-file website",true);
var drop=el("div","kd-drop","Drop your single-file website here (.html / .svg, max 65,000 bytes) — or tap to pick a file");
drop.id="kd-dpub-drop";drop.tabIndex=0;drop.setAttribute("role","button");drop.setAttribute("aria-label","Drop a single-file website for "+targetName);acc1.appendChild(drop);
var fileIn=document.createElement("input");fileIn.type="file";fileIn.id="kd-dpub-file";fileIn.accept=".html,.htm,.svg,text/html,image/svg+xml";fileIn.hidden=true;acc1.appendChild(fileIn);
var codeIn=document.createElement("textarea");codeIn.className="kd-code";codeIn.id="kd-dpub-code";codeIn.placeholder="…or paste single-file HTML / SVG code here";codeIn.setAttribute("aria-label","Paste single-file website code");codeIn.setAttribute("spellcheck","false");acc1.appendChild(codeIn);
var row=el("div","kd-row");
function wbtn(label,fn){var b=el("button","btn",label);b.type="button";b.addEventListener("click",fn);row.appendChild(b);return b;}
wbtn("Clear website",function(){["kd-site-code","kd-dpub-code"].forEach(function(id){var c=$(id);if(c)c.value="";});["kd-site-file","kd-dpub-file"].forEach(function(id){var f=$(id);if(f)f.value="";});setSite("");publishSay("Website cleared — Step 1 is empty. Choose or paste a file to publish.");});
wbtn("Save draft on this device",function(){saveDraft(targetName,"manual");});
wbtn("Restore saved draft",function(){restoreDraft();});
acc1.appendChild(row);
var meta=el("div","out kd-site-meta");meta.id="kd-dpub-meta";meta.setAttribute("aria-live","polite");
meta.textContent=site?"✓ Website attached — Step 2 preview.":"No website attached yet.";acc1.appendChild(meta);
var catRow=el("div","kd-row");
var catLab=document.createElement("label");catLab.textContent="Site category ";
var catSel=document.createElement("select");catSel.id="kd-dpub-cat";catSel.setAttribute("aria-label","Site category");
SITE_CATS.forEach(function(x){var o=document.createElement("option");o.value=x[0];o.textContent=x[1];catSel.appendChild(o);});
catSel.value=siteCat();
catSel.addEventListener("change",function(){syncSiteCat(catSel.value,"kd-dpub-cat");updatePublishFee();});
catLab.appendChild(catSel);catRow.appendChild(catLab);
catRow.appendChild(el("span","fg-help","The Names Indexer files your site under this category. Change it by publishing a new version."));
acc1.appendChild(catRow);
var acc2=acc(2,"Step 2 — Preview exact size",false);
var prow=el("div","kd-row kd-preview-controls");
[["Desktop","desktop"],["Mobile","mobile"]].forEach(function(x){var b=el("button","btn",x[0]);b.type="button";b.setAttribute("data-kd-preview-mode",x[1]);b.setAttribute("aria-pressed",previewMode===x[1]?"true":"false");prow.appendChild(b);});
[["Fit","fit"],["100%","100"]].forEach(function(x){var b=el("button","btn",x[0]);b.type="button";b.setAttribute("data-kd-preview-zoom",x[1]);b.setAttribute("aria-pressed",previewZoom===x[1]?"true":"false");prow.appendChild(b);});
acc2.appendChild(prow);
var pmeta=el("div","kd-preview-meta");pmeta.id="kd-dpub-preview-meta";acc2.appendChild(pmeta);
var prev=el("div");prev.id="kd-dpub-preview";acc2.appendChild(prev);
var grow=el("div","kd-row");var gb=el("button","btn hot","Looks good → Fee & publish");gb.type="button";gb.setAttribute("data-kd-gostep","3");gb.addEventListener("click",function(){openStep(3);});grow.appendChild(gb);acc2.appendChild(grow);
var acc3=acc(3,"Step 3 — Fee, permanence, publish",false);
var info=document.createElement("details");info.className="kd-info";
var sum=document.createElement("summary");sum.textContent="ⓘ Permanent on-chain — this version can't be edited/deleted";info.appendChild(sum);
info.appendChild(el("div",null,"ON-CHAIN PERMANENT — make it look good. A published website version cannot be edited or deleted; publish a new version inscription to update, the old version stays in history forever. Preview desktop + mobile before approve/sign."));
acc3.appendChild(info);
var fee=el("div","out kd-site-meta");fee.id="kd-dpub-fee";fee.setAttribute("aria-live","polite");acc3.appendChild(fee);
var owner=el("div","kd-ownerline");owner.id="kd-dpub-owner";acc3.appendChild(owner);
var bar=el("div","kd-publishbar");
var pub=el("button","btn hot","PUBLISH WEBSITE");pub.type="button";pub.id="kd-dpub-publish";
pub.addEventListener("click",function(){publishWebsite("detail");});bar.appendChild(pub);
var sdb=el("button","btn","Save draft");sdb.type="button";sdb.addEventListener("click",function(){saveDraft(targetName,"manual");});bar.appendChild(sdb);
var ab=el("button","btn","Abandon funded commit");ab.type="button";ab.id="kd-dpub-abandon";ab.hidden=true;
ab.addEventListener("click",function(){abandonFundedCommit();});bar.appendChild(ab);
var status=el("div","kd-publish-status");status.id="kd-dpub-status";status.setAttribute("aria-live","polite");
var draft=readDraft();
status.textContent=draft&&draft.data?("Draft saved: "+(draft.fileName||"website")+" · "+(draft.bytes||byteLen(draft.data)).toLocaleString()+" B — Restore, preview, PUBLISH.")
:"Choose a file → preview → PUBLISH. Every press explains the next step.";
bar.appendChild(status);wiz.appendChild(bar);container.appendChild(wiz);
drop.addEventListener("click",function(){fileIn.click();});
drop.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();fileIn.click();}});
["dragenter","dragover"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add("kd-over");});});
["dragleave","drop"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove("kd-over");});});
drop.addEventListener("drop",function(e){var f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];
if(f)readSiteFile(f);else{var t=e.dataTransfer&&e.dataTransfer.getData("text");if(t)setSite(t,"dropped code");}});
fileIn.addEventListener("change",function(){readSiteFile(fileIn.files&&fileIn.files[0]);});
var timer=null;codeIn.addEventListener("input",function(){clearTimeout(timer);
timer=setTimeout(function(){setSite(codeIn.value,"pasted code",null,"kd-dpub-code");},350);});
attachPreviewControls(wiz);
if(site){codeIn.value=site.data;setSite(site.data,site.name,site.contentType,"kd-dpub-code");}
else{renderSitePreviews();syncUpdateBtn();}
return wiz;}
function setFocus(on){var p=$("panel-domains");if(p&&p.classList)p.classList.toggle("kd-focus",!!on);if(document.body&&document.body.classList)document.body.classList.toggle("kd-focus-mode",!!on);}
function renderDetail(full,status,d,msg){var box=$("kd-detail");if(!box)return;detailName=full;detailData=d||null;box.hidden=false;box.className="kd-detail";box.textContent="";setFocus(true);
var r=(d&&d.records)||{},st=r.site||null,openUrl=shareUrl(full,true),detailUrl=shareUrl(full,false),shortUrl=shortDomainUrl(full);
var hero=el("div","kd-hero");hero.appendChild(el("div","kd-emblem"));
var ht=el("div","kd-herotext");ht.appendChild(el("div","kd-big",full));
ht.appendChild(el("div","fg-help kd-herostatus",status+" · testnet · no value"));
hero.appendChild(ht);
var backBtn=el("button","btn kd-back","← Back");backBtn.type="button";backBtn.id="kd-detail-back";backBtn.title="Back to My Domains";
backBtn.addEventListener("click",function(){var b=$("kd-detail");if(b)b.hidden=true;detailName=null;detailData=null;setFocus(false);
showSub("mine");var m=$("kd-mine");if(m&&m.scrollIntoView)m.scrollIntoView({behavior:"smooth",block:"start"});});
hero.appendChild(backBtn);box.appendChild(hero);
if(msg){var info=document.createElement("details");info.className="kd-info";
var sum=document.createElement("summary");sum.textContent="ⓘ What this status means";info.appendChild(sum);
info.appendChild(el("div",null,msg));box.appendChild(info);}
var statusEl=el("div","fg-help");statusEl.id="kd-share-status";statusEl.setAttribute("aria-live","polite");
var tabs=el("div","kd-detailtabs");tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label",full+" detail sections");
var panels={};
[["website","Website"],["share","Share"],["records","Records"],["history","History"],["publish","Publish"]].forEach(function(x){
var t=el("button","btn kd-detailtab",x[1]);t.type="button";t.setAttribute("role","tab");
t.setAttribute("data-kd-detail-tab",x[0]);t.setAttribute("aria-selected","false");
t.addEventListener("click",function(){showDetailTab(x[0]);});tabs.appendChild(t);});
box.appendChild(tabs);
["website","share","records","history","publish"].forEach(function(name){
var p=el("div","kd-detail-panel");p.setAttribute("data-kd-detail-panel",name);p.hidden=true;panels[name]=p;box.appendChild(p);});
/* Website panel */
if(d){var orow=el("div","kd-row");var ob=el("button","btn hot",st&&st.data?"Open Website fullscreen":r.url?"Open URL record":"No website yet — Publish");
ob.type="button";ob.id="kd-detail-open-website";
ob.addEventListener("click",function(){if(st&&st.data||r.url)openViewer(d);else{showDetailTab("publish");openStep(site?3:1);
publishSay(full+" — no website yet. "+(site?"File attached: check fee, press PUBLISH.":"Step 1: choose/paste your file."));
var drop=$("kd-dpub-drop");if(drop&&drop.focus)drop.focus();}});
orow.appendChild(ob);panels.website.appendChild(orow);
var siteBox=el("div");siteBox.id="kd-detail-site";siteBox.textContent="Open the Website tab to render the exact-viewport sandboxed preview.";panels.website.appendChild(siteBox);}
else panels.website.appendChild(el("div","fg-help",status+" — no website to render. Use Publish to claim + publish, or Share / QR for the neat link."));
/* Share panel: the SHORT link (8ie8ieengine.xyz/d/?<name>) is the
 * primary share artifact — it routes to the same fullscreen
 * website viewer via /open, and the QR below encodes the short
 * link itself. The long links stay available underneath. */
panels.share.appendChild(el("div","fg-help","Short link — one neat line on 8ie8ieengine.xyz. It opens the fullscreen website viewer when a site exists; with no site it opens this name and says NO WEBSITE YET. The QR code scans to the same short link."));
panels.share.appendChild(el("div","kd-share",shortUrl));
panels.share.appendChild(el("div","kd-share",openUrl));
var srow=el("div","kd-row");
function sbtn(label,fn,hot){var b=el("button","btn"+(hot?" hot":""),label);b.type="button";b.addEventListener("click",fn);srow.appendChild(b);return b;}
sbtn("Copy short link",function(){copyText(shortUrl,statusEl);},true);
sbtn("Copy Open Website link",function(){copyText(openUrl,statusEl);});
sbtn("Copy detail link",function(){copyText(detailUrl,statusEl);});
sbtn("Share",function(){var text=full+" on KAT testnet (no value) — open website: "+shortUrl;
if(navigator.share)navigator.share({title:full,text:text,url:shortUrl}).then(function(){statusEl.textContent="Shared "+full+" short link";},function(){copyText(shortUrl,statusEl);});
else copyText(shortUrl,statusEl);});
panels.share.appendChild(srow);panels.share.appendChild(statusEl);
var qrBox=el("div","kd-qr");drawQr(qrBox,shortUrl);panels.share.appendChild(qrBox);
panels.share.appendChild(el("div","fg-help","Scan to open "+full+" — the QR carries the short link above. Detail link: "+detailUrl));
/* Records panel */
if(d){var meta=el("div","kd-meta");
metaBox(meta,"Owner",d.owner||"UNKNOWN");
metaBox(meta,"Claim height",d.height!==undefined&&d.height!==null?String(d.height):"UNKNOWN");
metaBox(meta,"Inscription",(d.number!==undefined&&d.number!==null?"#"+d.number+" · ":"")+(d.inscriptionId||"UNKNOWN"));
metaBox(meta,"Website version",st?("v"+(st.version||1)+" · "+st.contentType+" · "+(st.data?byteLen(st.data):st.bytes||"UNKNOWN")+" bytes"):"none — claimed, no website yet");
metaBox(meta,"Site category",st?(siteCatLabel(st)+(st.cat?"":" — no category inscribed on this version (legacy); the Indexer files it as Uncategorized")):"none — no website yet");
metaBox(meta,"Fee model",st?"Domain site fee 8 KAT + inscription 0.05 KAT/KB + network (locked model; exact paid fee UNKNOWN — gateway does not report it)":"Name-only: inscription fee 0.05 KAT/KB + network (exact paid fee UNKNOWN — gateway does not report it)");
metaBox(meta,"Records",[r.kat?"kat: "+r.kat:null,r.url?"url: "+r.url:null,st?"site: "+st.contentType+" v"+(st.version||1):null].filter(Boolean).join("\n")||"none set — resolves to owner");
panels.records.appendChild(meta);}
else panels.records.appendChild(el("div","fg-help","No owner/records indexed for "+full+" yet — status: "+status+". Nothing invented."));
/* History panel */
var hist=el("div","kd-meta");
metaBox(hist,"Claim",d?("height "+(d.height!==undefined&&d.height!==null?d.height:"UNKNOWN")+" · inscription "+(d.number!==undefined&&d.number!==null?"#"+d.number+" · ":"")+(d.inscriptionId||"UNKNOWN")):"not claimed / not indexed");
metaBox(hist,"Website versions",d&&d.siteHistory&&d.siteHistory.length?d.siteHistory.map(function(h){return "v"+h.version+" · height "+(h.height===null||h.height===undefined?"UNKNOWN":h.height)+" · "+h.bytes+" B · "+h.inscriptionId+" \u00b7 "+(h.category||"Uncategorized");}).join("\n"):(st?"v"+(st.version||1)+" current · full history UNKNOWN until gateway site parser reports siteHistory":"none yet — first publish creates v1; every version stays permanent in history"));
panels.history.appendChild(hist);
var hinfo=document.createElement("details");hinfo.className="kd-info";
var hsum=document.createElement("summary");hsum.textContent="ⓘ Why old versions stay forever";hinfo.appendChild(hsum);
hinfo.appendChild(el("div",null,"Each publish is a new permanent inscription. Updating points the name at the latest owner-authorized version; old versions remain in history and cannot be edited or deleted."));
panels.history.appendChild(hinfo);
/* Publish panel */
buildPublishWizard(panels.publish,full);
if(!d&&status.indexOf("AVAILABLE")===0){var cr=el("div","kd-row");var cb=el("button","btn hot","Claim "+full+" name-only (tiny fee)");cb.type="button";cb.id="kd-detail-claim-only";
cb.addEventListener("click",function(){claim();});cr.appendChild(cb);
cr.appendChild(el("span","fg-help","or attach a website below: 8 KAT + size + network."));panels.publish.insertBefore(cr,panels.publish.firstChild);}
var startTab=(d&&st&&st.data)?"website":(status==="RESERVED"?"share":"publish");
showDetailTab(startTab);syncUpdateBtn();}
function showDomainsPanel(){document.querySelectorAll('[role="tabpanel"]').forEach(function(p){p.hidden=p.id!=="panel-domains";});
document.querySelectorAll('[role="tab"]').forEach(function(t){var on=t.id==="tab-domains";t.setAttribute("aria-selected",on?"true":"false");t.tabIndex=on?0:-1;});
document.querySelectorAll("[data-nav]").forEach(function(b){if(b.getAttribute("data-nav")==="domains")b.setAttribute("aria-current","true");else b.removeAttribute("aria-current");});}
function resolveDetail(n){showDomainsPanel();var i=$("kd-name");if(i)i.value=n.full;
renderDetail(n.full,"LOADING",null,"Resolving on the live testnet gateway…");
return check().then(function(d){if(n.open)openViewer(d||detailData||{name:n.full,records:{}});return d;});}
function openDomain(name,openAfter){var n=norm(name);
if(n.error){showDomainsPanel();renderDetail(String(name||"UNKNOWN"),"INVALID NAME",null,n.error);return Promise.resolve(null);}
showDomainsPanel();var i=$("kd-name");if(i)i.value=n.full;
var hash="#domain/"+n.full+(openAfter?"/open":"");
if(location.hash!==hash){location.hash=hash;return Promise.resolve(null);}
return resolveDetail({label:n.label,full:n.full,reserved:n.reserved,open:!!openAfter});}
function routeDomain(){var sm=String(location.hash||"").match(/^#domains\\/(claim|mine|indexer|all)$/);
if(sm){showDomainsPanel();showSub(sm[1],true);return;}
var r=parseRoute(location.hash);
if(r){if(/[?&]open=website(?:&|$)/.test(String(location.search||"")))r.open=true;
if(r.error){showDomainsPanel();renderDetail(r.raw,"INVALID NAME",null,r.error);return;}resolveDetail(r);return;}
if(location.hash==="#domains"){var b=$("kd-detail");if(b)b.hidden=true;detailName=null;detailData=null;setFocus(false);showSub("claim",true);}}

var kdSub="claim",idxData=null,idxMeta={},idxFilter="all",idxSort="newest",idxQuery="",idxNs="all",idxCat="all",idxShow=24,idxUrls=[],viewerData=null,viewerUrl=null;
function siteOf(d){return d&&d.records&&d.records.site?d.records.site:null;}
function hasSite(d){var st=siteOf(d);return !!(st&&(st.data||st.hasSite||st.contentType));}
/* The index category a domain files under: the latest site
   version's valid cat id, "uncategorized" for a site with no
   valid cat (legacy or invalid — display state only), or null
   when the domain has no website at all. */
function categoryOf(d){var st=siteOf(d);if(!hasSite(d))return null;return siteCatId(st)||"uncategorized";}
function hiddenDomains(){try{var a=JSON.parse(localStorage.getItem("kat_domain_hidden")||"[]");return Array.isArray(a)?a:[];}catch(e){return[];}}
function setHiddenDomains(a){try{localStorage.setItem("kat_domain_hidden",JSON.stringify(a));}catch(e){}}
function hideDomain(name){var h=hiddenDomains();if(h.indexOf(name)<0)h.push(name);setHiddenDomains(h);renderIndexer();}
function indexerFilter(arr,q,filter,sort,hidden,nsf,catf){var out=(arr||[]).filter(function(d){return d&&d.name&&hidden.indexOf(d.name)<0;});
if(nsf&&nsf!=="all")out=out.filter(function(d){return (d.namespace||String(d.name).split(".").pop())===nsf;});
if(filter==="websites")out=out.filter(hasSite);else if(filter==="nosite")out=out.filter(function(d){return !hasSite(d);});
if(catf&&catf!=="all")out=out.filter(function(d){return categoryOf(d)===catf;});
q=String(q||"").trim().toLowerCase();
if(q)out=out.filter(function(d){return d.name.toLowerCase().indexOf(q)>=0||String(d.owner||"").toLowerCase().indexOf(q)>=0;});
out=out.slice();
if(sort==="name")out.sort(function(a,b){return a.name<b.name?-1:1;});
else out.sort(function(a,b){var x=(a.height||0)-(b.height||0);return sort==="oldest"?x:-x;});
return out;}
function showSub(name,noHash){kdSub=name;setFocus(false);var _db=$("kd-detail");if(_db)_db.hidden=true;detailName=null;detailData=null;
document.querySelectorAll("[data-kd-panel]").forEach(function(p){p.hidden=p.getAttribute("data-kd-panel")!==name;});
document.querySelectorAll("[data-kd-sub]").forEach(function(t){t.setAttribute("aria-selected",t.getAttribute("data-kd-sub")===name?"true":"false");});
if(!noHash){var h=name==="claim"?"#domains":"#domains/"+name;if(location.hash!==h)location.hash=h;}
if(name==="indexer"&&!idxData)loadIndexer();
if(name==="all")listAll();
if(name==="mine")mine();renderSitePreviews();syncUpdateBtn();}
function loadIndexer(){var st=$("kd-idx-status");if(st)st.textContent="Loading .kat indexer from the live testnet gateway…";
return get("/domains?limit=100").then(function(res){var arr=res.status===200?arrOf(res.data):null;
if(!arr){idxData=null;if(st)st.textContent="UNKNOWN — gateway domains route unavailable (HTTP "+res.status+"). Nothing invented; tap Refresh when the gateway is up.";var g=$("kd-idx-grid");if(g)g.textContent="";return null;}
idxData=arr;var d=res.data||{};
idxMeta={height:d.indexerHeight,total:(d.domainCount!==undefined?d.domainCount:(d.total!==undefined?d.total:arr.length)),truncated:!!(d.domainsTruncated||d.hasMore)};
renderIndexer();return arr;});}
function renderIndexer(){var grid=$("kd-idx-grid"),st=$("kd-idx-status");if(!grid||!st)return;
idxUrls.forEach(function(u){URL.revokeObjectURL(u);});idxUrls=[];grid.textContent="";
if(!idxData){st.textContent="UNKNOWN — indexer not loaded yet.";return;}
var hidden=hiddenDomains(),all=indexerFilter(idxData,idxQuery,idxFilter,idxSort,hidden,idxNs,idxCat);
var catsBox=$("kd-idx-cats");
if(catsBox){catsBox.textContent="";var catCounts={};idxData.forEach(function(d){var c=categoryOf(d);if(c)catCounts[c]=(catCounts[c]||0)+1;});
var catTotal=Object.keys(catCounts).reduce(function(s,k){return s+catCounts[k];},0);
var mkChip=function(val,label,count){var b=el("button","btn kd-cat-chip",label+" ("+count+")");b.type="button";b.setAttribute("data-kd-cat",val);b.setAttribute("aria-pressed",idxCat===val?"true":"false");b.addEventListener("click",function(){idxCat=val;idxShow=24;renderIndexer();});catsBox.appendChild(b);};
mkChip("all","All categories",catTotal);
SITE_CATS.forEach(function(x){mkChip(x[0],x[1],catCounts[x[0]]||0);});
mkChip("uncategorized","Uncategorized",catCounts.uncategorized||0);}
var sites=idxData.filter(hasSite).length;
var idxShort="h"+(idxMeta.height!==undefined&&idxMeta.height!==null?idxMeta.height:"UNKNOWN")+" · "+idxMeta.total+" claimed · "+sites+" websites · showing "+Math.min(idxShow,all.length)+"/"+all.length+(hidden.length?" · "+hidden.length+" hidden":"")+(sites?"":" · ⚠ SITE_PARSER_NOT_DEPLOYED (no site records yet)");
statusPill(st,idxShort,"Indexer height "+(idxMeta.height!==undefined&&idxMeta.height!==null?idxMeta.height:"UNKNOWN")+" · "+idxMeta.total+" claimed .kat domains · "+sites+" with websites · "+idxData.length+" loaded"+(idxMeta.truncated?", gateway truncated the list — total is authoritative":"")+"."+(sites?" Latest owner-authorized site version only, sandboxed.":" SITE_PARSER_NOT_DEPLOYED — gateway has no site records yet (old parser), so claimed names list honestly as NO WEBSITE; website cards/previews appear when the parser deploy + site records go live. killahaudio.kat is not indexed (reveal pending) and does not appear until it confirms."));
var un=$("kd-idx-unhide");if(un)un.hidden=!hidden.length;
var more=$("kd-idx-more");if(more)more.hidden=all.length<=idxShow;
if(!all.length){var e=el("div","fg-help",idxCat!=="all"?"No domains in this category yet — a site appears here once its publisher picks this category for a site version.":(idxFilter==="websites"?"No websites indexed yet — claimed names exist, but no site records are live (gateway site parser pending). Nothing invented.":"No domains match this search/filter."));grid.appendChild(e);return;}
all.slice(0,idxShow).forEach(function(d){var stt=siteOf(d),card=el("article","kd-card");
card.tabIndex=0;card.setAttribute("role","button");card.setAttribute("aria-label","Open "+d.name+" detail");
var th=el("div","kd-thumb");
if(stt&&stt.data){var f=document.createElement("iframe");f.setAttribute("sandbox","allow-scripts");
f.setAttribute("allow","camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; usb 'none'");
f.setAttribute("referrerpolicy","no-referrer");f.setAttribute("loading","lazy");f.title=d.name+" website preview (sandboxed exact 1280x800 viewport, scaled proportionally)";
f.style.width="1280px";f.style.height="800px";f.style.transform="scale("+((th.clientWidth||240)/1280)+")";f.srcdoc=stt.data;th.appendChild(f);if(window.requestAnimationFrame)requestAnimationFrame(function(){if(th.clientWidth)f.style.transform="scale("+(th.clientWidth/1280)+")";});}
else{th.appendChild(el("div","kd-emblem"));th.appendChild(el("div","kd-nosite",hasSite(d)?"WEBSITE — OPEN TO LOAD":"NO WEBSITE YET"));}
card.appendChild(th);
var body=el("div","kd-cardbody");
body.appendChild(el("b",null,d.name));body.appendChild(document.createTextNode(" "));
body.appendChild(el("span","kd-badge ns",nsDisplay(d.namespace||String(d.name).split(".").pop())));
body.appendChild(el("span","kd-badge"+(hasSite(d)?" site":""),hasSite(d)?"WEBSITE v"+(stt.version||1):(d.records&&d.records.url?"URL RECORD":"NO WEBSITE")));
if(hasSite(d))body.appendChild(el("span","kd-badge cat",siteCatLabel(stt)));
body.appendChild(el("div","fg-help","Owner "+(d.owner?String(d.owner).slice(0,18)+"…":"UNKNOWN")+" · height "+(d.height!==undefined&&d.height!==null?d.height:"UNKNOWN")+" · inscription "+(d.number!==undefined&&d.number!==null?"#"+d.number:(d.inscriptionId?String(d.inscriptionId).slice(0,12)+"…":"UNKNOWN"))));
card.appendChild(body);
var btns=el("div","kd-cardbtns");
var ob=el("button","btn hot",hasSite(d)||(d.records&&d.records.url)?"Open Website":"Open detail");ob.type="button";
ob.addEventListener("click",function(ev){ev.stopPropagation();if(hasSite(d)||(d.records&&d.records.url))openViewer(d);else openDomain(d.name);});
var hb=el("button","btn","Hide");hb.type="button";hb.title="Hide "+d.name+" on this device (local block list)";
hb.addEventListener("click",function(ev){ev.stopPropagation();hideDomain(d.name);});
btns.appendChild(ob);btns.appendChild(hb);card.appendChild(btns);
card.addEventListener("click",function(){openDomain(d.name);});
card.addEventListener("keydown",function(ev){if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();openDomain(d.name);}});
grid.appendChild(card);});}
function closeViewer(){var v=$("kd-viewer");if(v)v.hidden=true;viewerData=null;
var b=$("kd-v-body");if(b)b.textContent="";
if(viewerUrl){URL.revokeObjectURL(viewerUrl);viewerUrl=null;}
try{if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen();}catch(e){}}
function openViewer(d){if(!d||!d.name)return Promise.resolve(null);
if(!siteOf(d)&&!(d.records&&d.records.url)&&d.owner===undefined)return get("/domain/"+encodeURIComponent(d.name)).then(function(res){var dd=domOf(res.data);return openViewer(dd||d);});
viewerData=d;var v=$("kd-viewer"),body=$("kd-v-body"),warn=$("kd-v-warn"),qr=$("kd-v-qr");
if(!v||!body)return Promise.resolve(null);
v.hidden=false;body.textContent="";if(qr)qr.hidden=true;
if(viewerUrl){URL.revokeObjectURL(viewerUrl);viewerUrl=null;}
$("kd-v-name").textContent=d.name;
var stt=siteOf(d),url=shareUrl(d.name,true);
if(stt&&stt.data){var w=siteWarnings(stt.data);
warn.textContent="Sandboxed viewer — allow-scripts ONLY: no same-origin, popups, forms, downloads, top navigation, camera/mic/geolocation/payment/USB. Latest owner-authorized v"+(stt.version||1)+" · owner "+(d.owner||"UNKNOWN")+" · testnet, no value."+(w.length?" WARNING: "+w.join(" WARNING: "):" No external resources found.");
var f=document.createElement("iframe");f.className="kd-vframe";f.setAttribute("sandbox","allow-scripts");
f.setAttribute("allow","camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; usb 'none'");
f.setAttribute("referrerpolicy","no-referrer");f.title=d.name+" website (sandboxed fullscreen viewer)";
f.srcdoc=stt.data;body.appendChild(f);}
else if(d.records&&d.records.url){warn.textContent="URL record (external https, NOT on-chain): "+d.records.url+" — external sites are never framed here; open it in a new tab only if you trust the owner. Share link: "+url;
var m=el("div","kd-vmsg");var inner=el("div");inner.appendChild(el("h3",null,d.name+" — URL record only"));
var ob=el("button","btn hot","Open URL record in new tab");ob.type="button";
ob.addEventListener("click",function(){window.open(d.records.url,"_blank","noopener");});
inner.appendChild(ob);m.appendChild(inner);body.appendChild(m);}
else{warn.textContent=(d.owner?"CLAIMED — NO WEBSITE YET. Nothing to render; owner can publish a single-file website (8 KAT + size + network, gateway parser preflight first).":"NOT CLAIMED / NOT INDEXED — NO WEBSITE YET. Open detail to claim + publish; nothing rendered or invented.");
var m2=el("div","kd-vmsg");var inner2=el("div");inner2.appendChild(el("div","kd-emblem"));
inner2.appendChild(el("h3",null,d.name));inner2.appendChild(el("div","fg-help","Owner "+(d.owner||"UNKNOWN")+" · height "+(d.height!==undefined&&d.height!==null?d.height:"UNKNOWN")));
var db=el("button","btn hot","Open detail / share");db.type="button";
db.addEventListener("click",function(){closeViewer();openDomain(d.name);});
inner2.appendChild(db);m2.appendChild(inner2);body.appendChild(m2);}
var c=$("kd-v-close");if(c&&c.focus)c.focus();
return Promise.resolve(d);}

var lastAcct="__none",wasVisible=false;
function tick(){var p=$("panel-domains");if(!p)return;
var vis=!p.hidden,a=account()||"";
if(vis&&!wasVisible){if(kdSub==="indexer"&&!idxData)loadIndexer();else if(kdSub==="all")listAll();else if(kdSub==="mine")mine();}
else if(vis&&a!==lastAcct){mine();syncUpdateBtn();}
wasVisible=vis;lastAcct=a;}
if($("kd-modal-x"))$("kd-modal-x").addEventListener("click",closeInfo);
if($("kd-modal"))$("kd-modal").addEventListener("click",function(e){if(e.target===$("kd-modal"))closeInfo();});
document.addEventListener("keydown",function(e){if(e.key==="Escape")closeInfo();});
document.querySelectorAll("[data-kd-gostep]").forEach(function(b){b.addEventListener("click",function(){openStep(Number(b.getAttribute("data-kd-gostep")));});});
if($("kd-save-draft-bar"))$("kd-save-draft-bar").addEventListener("click",function(){saveDraft(null,"manual");});
if($("kd-abandon-commit"))$("kd-abandon-commit").addEventListener("click",function(){abandonFundedCommit();});
if($("kd-check"))$("kd-check").addEventListener("click",check);
if($("kd-name"))$("kd-name").addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();check();}});
if($("kd-claim"))$("kd-claim").addEventListener("click",claim);
if($("kd-mine-btn"))$("kd-mine-btn").addEventListener("click",function(){showSub("mine");});
if($("kd-list-btn"))$("kd-list-btn").addEventListener("click",function(){showSub("all");});
var drop=$("kd-drop"),fileIn=$("kd-site-file"),codeIn=$("kd-site-code");
function readSiteFile(f){if(!f)return;
if(f.size>SITE_CAP){setSite("x".repeat(SITE_CAP+1),f.name,f.type);return;}
f.text().then(function(t){setSite(t,f.name,f.type||f.name);})
.catch(function(){var m=$("kd-site-meta");if(m)m.textContent="Could not read that file — nothing attached.";});}
if(drop&&fileIn){drop.addEventListener("click",function(){fileIn.click();});
drop.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();fileIn.click();}});
["dragenter","dragover"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add("kd-over");});});
["dragleave","drop"].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove("kd-over");});});
drop.addEventListener("drop",function(e){var f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];
if(f)readSiteFile(f);
else{var t=e.dataTransfer&&e.dataTransfer.getData("text");if(t)setSite(t,"dropped code");}});
fileIn.addEventListener("change",function(){readSiteFile(fileIn.files&&fileIn.files[0]);});}
var codeTimer=null;
if(codeIn)codeIn.addEventListener("input",function(){clearTimeout(codeTimer);
codeTimer=setTimeout(function(){setSite(codeIn.value,"pasted code",null,"kd-site-code");},350);});
attachPreviewControls(document);
if($("kd-save-draft"))$("kd-save-draft").addEventListener("click",function(){saveDraft(null,"manual");});
if($("kd-restore-draft"))$("kd-restore-draft").addEventListener("click",function(){restoreDraft();});
if($("kd-site-version"))$("kd-site-version").addEventListener("change",function(){if(site)setSite(site.data,site.name,site.contentType);});
if($("kd-site-cat"))$("kd-site-cat").addEventListener("change",function(){syncSiteCat(this.value,"kd-site-cat");updatePublishFee();});
if($("kd-site-update"))$("kd-site-update").addEventListener("click",function(){publishWebsite("claim");});
if($("kd-site-clear"))$("kd-site-clear").addEventListener("click",function(){
["kd-site-code","kd-dpub-code"].forEach(function(id){var c=$(id);if(c)c.value="";});
["kd-site-file","kd-dpub-file"].forEach(function(id){var f=$(id);if(f)f.value="";});
setSite("");publishSay("Website cleared — Step 1 is empty. Choose or paste a file to publish.");});
syncUpdateBtn();

document.querySelectorAll("[data-kd-sub]").forEach(function(t){t.addEventListener("click",function(){showSub(t.getAttribute("data-kd-sub"));});});
document.querySelectorAll("[data-kd-filter]").forEach(function(t){t.addEventListener("click",function(){idxFilter=t.getAttribute("data-kd-filter");idxShow=24;
document.querySelectorAll("[data-kd-filter]").forEach(function(x){x.setAttribute("aria-pressed",x===t?"true":"false");});renderIndexer();});});
if($("kd-idx-search"))$("kd-idx-search").addEventListener("input",function(){idxQuery=this.value;idxShow=24;renderIndexer();});
if($("kd-idx-ns"))$("kd-idx-ns").addEventListener("change",function(){idxNs=this.value;idxShow=24;renderIndexer();});
document.querySelectorAll("[data-kd-ns]").forEach(function(b){b.addEventListener("click",function(){setNs(b.getAttribute("data-kd-ns"));});});
if($("kd-idx-sort"))$("kd-idx-sort").addEventListener("change",function(){idxSort=this.value;renderIndexer();});
if($("kd-idx-refresh"))$("kd-idx-refresh").addEventListener("click",loadIndexer);
if($("kd-idx-more"))$("kd-idx-more").addEventListener("click",function(){idxShow+=24;renderIndexer();});
if($("kd-idx-unhide"))$("kd-idx-unhide").addEventListener("click",function(){setHiddenDomains([]);renderIndexer();});
if($("kd-v-close"))$("kd-v-close").addEventListener("click",closeViewer);
if($("kd-v-copy"))$("kd-v-copy").addEventListener("click",function(){if(viewerData)copyText(shareUrl(viewerData.name,true),$("kd-v-warn"));});
if($("kd-v-qr-btn"))$("kd-v-qr-btn").addEventListener("click",function(){var q=$("kd-v-qr");if(!q||!viewerData)return;q.hidden=!q.hidden;if(!q.hidden)drawQr(q,shareUrl(viewerData.name,true));});
if($("kd-v-detail"))$("kd-v-detail").addEventListener("click",function(){if(viewerData){var n=viewerData.name;closeViewer();openDomain(n);}});
if($("kd-v-hide"))$("kd-v-hide").addEventListener("click",function(){if(viewerData){var n=viewerData.name;closeViewer();hideDomain(n);}});
if($("kd-v-full"))$("kd-v-full").addEventListener("click",function(){var v=$("kd-viewer");
try{var pr=v&&v.requestFullscreen?v.requestFullscreen():null;if(pr&&pr.catch)pr.catch(function(){$("kd-v-warn").textContent="Fullscreen unavailable in this browser — viewer already fills the screen. Close with ✕ or Esc.";});}
catch(e){$("kd-v-warn").textContent="Fullscreen unavailable in this browser — viewer already fills the screen. Close with ✕ or Esc.";}});
document.addEventListener("keydown",function(e){if(e.key==="Escape"){var v=$("kd-viewer");if(v&&!v.hidden)closeViewer();}});
setInterval(tick,4000);
window.addEventListener("hashchange",routeDomain);
routeDomain();
window.__katDomains={check:check,claim:claim,mine:mine,list:listAll,normalize:norm,reserved:RESERVED,setSite:setSite,detectSite:detectSite,payloadFor:payloadFor,renderResolve:renderResolve,updateSite:updateSite,openDomain:openDomain,parseRoute:parseRoute,shareUrl:shareUrl,siteSupport:siteSupport,renderDetail:renderDetail,renderList:renderList,routeDomain:routeDomain,showSub:showSub,loadIndexer:loadIndexer,renderIndexer:renderIndexer,indexerFilter:indexerFilter,openViewer:openViewer,closeViewer:closeViewer,publishWebsite:publishWebsite,showDetailTab:showDetailTab,saveDraft:saveDraft,restoreDraft:restoreDraft,readDraft:readDraft,previewDims:previewDims,ownerState:ownerState,sameAddr:sameAddr,renderSitePreviews:renderSitePreviews,hiddenDomains:hiddenDomains,hideDomain:hideDomain,hasSite:hasSite,siteCatLabel:siteCatLabel,siteCatId:siteCatId,categoryOf:categoryOf,siteCats:SITE_CATS,setNamespace:setNs,selectedNamespace:function(){return selNs;},namespaces:NAMESPACES,domainSiteFeeKat:DOMAIN_SITE_FEE_KAT,feeBreakdown:feeBreakdown,feeRecipient:FORGE_FEE_RECIPIENT,siteCap:SITE_CAP};
})();`;
const stripComments = (code) => code
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '');
let html = readFileSync(indexPath, 'utf8');

function splice(name, block, legacyPatterns) {
  const begin = `<!-- BEGIN GENERATED ${name} — via tools/build-website.mjs; do not hand-edit -->`;
  const end = `<!-- END GENERATED ${name} -->`;
  const wrapped = `${begin}\n${block}\n${end}`;
  const b = html.indexOf(begin), e = html.indexOf(end);
  if (b >= 0 && e > b) {
    html = html.slice(0, b) + wrapped + html.slice(e + end.length);
    return;
  }
  for (const legacy of legacyPatterns) {
    if (legacy.test(html)) {
      html = html.replace(legacy, () => wrapped);
      return;
    }
  }
  throw new Error(`${name}: neither generated markers nor legacy block found in ${indexPath}`);
}

const srcdocBlock = (name) => new RegExp(
  `<!-- BEGIN GENERATED ${name} VIEWER SRCDOC[\\s\\S]*?<!-- END GENERATED ${name} VIEWER SRCDOC -->`);

splice('HOME NATIVE LION VIEWER',
  viewerHtml('home', '', 'lv-home',
    'Five Guardians lion viewer'),
  [srcdocBlock('HOME')]);
splice('GUARDIANS NATIVE LION VIEWER',
  viewerHtml('guardians', ' id="g-viewer"', '',
    'Five Guardians lion viewer'),
  [srcdocBlock('GUARDIANS')]);
splice('INSCRIPTION NATIVE STATUS PANEL', inscriptionPanel,
  [srcdocBlock('INSCRIPTION')]);

function spliceGenerated(name, block, insertBefore) {
  const begin = `<!-- BEGIN GENERATED ${name} — via tools/build-website.mjs; do not hand-edit -->`;
  const end = `<!-- END GENERATED ${name} -->`;
  const wrapped = `${begin}\n${block}\n${end}`;
  const b = html.indexOf(begin), e = html.indexOf(end);
  if (b >= 0 && e > b) {
    html = html.slice(0, b) + wrapped + html.slice(e + end.length);
  } else if (insertBefore === '<body>') {
    html = html.replace(/<body[^>]*>/, (m) => `${m}\n${wrapped}`);
  } else if (html.includes(insertBefore)) {
    html = html.replace(insertBefore, () => `${wrapped}\n${insertBefore}`);
  } else {
    throw new Error(`${name}: no insertion point ${insertBefore}`);
  }
}
spliceGenerated('KAT EMBLEM BOOT', bootHtml, '<body>');


{
  const begin = '/* BEGIN GENERATED NATIVE LION VIEWER CSS — via tools/build-website.mjs; do not hand-edit */';
  const end = '/* END GENERATED NATIVE LION VIEWER CSS */';
  const wrapped = `${begin}${stripComments(viewerCss+lionIconCss+bootCss+detailCss+battleCss+kingdomCss+armoryCss+walletCss+menuCss+galleryCss+domainsCss+katlasCss+explorerCss).replace(/\n\s*/g,'')}${end}\n`;
  const b = html.indexOf(begin), e = html.indexOf(end);
  if (b >= 0 && e > b) {
    html = html.slice(0, b) + wrapped + html.slice(e + end.length).replace(/^\n/, '');
  } else if (html.includes('</style>')) {
    html = html.replace('</style>', () => wrapped + '</style>');
  } else {
    throw new Error('no </style> for generated viewer CSS');
  }
}

/* Canonical Guardian engine (KAT-2026-024): src/guardian-engine.js is
   the single implementation; the portal embeds it verbatim
   (export-stripped, comment/indent-stripped like other generated JS)
   with a version+sha256 stamp so "which engine is live" is answerable
   and drift fails tests/guardians-phase-b.mjs + check-site. */
{
  const engineSrc = readFileSync(join(root, 'src', 'guardian-engine.js'), 'utf8');
  const version = (engineSrc.match(/GUARDIAN_ENGINE_VERSION='([^']+)'/) || [])[1];
  if (!version) throw new Error('guardian engine version stamp missing in src/guardian-engine.js');
  const { createHash } = await import('node:crypto');
  const hash = createHash('sha256').update(engineSrc).digest('hex');
  const body = stripComments(engineSrc)
    .replace(/^export\s+/gm, '')
    .replace(/\n\s*/g, '');
  const engineJs = `/* GUARDIAN ENGINE ${version} sha256:${hash} src/guardian-engine.js */` +
    `window.__katGuardianEngine=(function(){${body}` +
    `return{GUARDIAN_ENGINE_VERSION:GUARDIAN_ENGINE_VERSION,GUARDIANS:GUARDIANS,` +
    `GuardianStateEngine:GuardianStateEngine,normalizeState:normalizeState,` +
    `evaluateGuardianSignals:evaluateGuardianSignals,sentinelAnomaly:sentinelAnomaly,` +
    `FusionEngine:FusionEngine,ownershipPolicies:ownershipPolicies,` +
    `fusionBlockers:fusionBlockers,STALE_AFTER_MS:STALE_AFTER_MS};})();`;
  const { Script } = await import('node:vm');
  new Script(engineJs); // compile-check only: broken embed fails build
  spliceGenerated('GUARDIAN ENGINE JS', `<script>${engineJs}</script>`, '</body>');
  /* Engine must load before the lion viewer that consumes it. */
  const eBegin = '<!-- BEGIN GENERATED GUARDIAN ENGINE JS';
  const eEnd = '<!-- END GENERATED GUARDIAN ENGINE JS -->';
  const eb = html.indexOf(eBegin), ee = html.indexOf(eEnd);
  const vBegin = html.indexOf('<!-- BEGIN GENERATED NATIVE LION VIEWER JS');
  if (eb < 0 || ee < 0 || (vBegin >= 0 && eb > vBegin)) {
    const block = html.slice(eb, ee + eEnd.length);
    html = html.slice(0, eb) + html.slice(ee + eEnd.length);
    const vb = html.indexOf('<!-- BEGIN GENERATED NATIVE LION VIEWER JS');
    if (vb < 0) throw new Error('guardian engine: viewer JS anchor missing');
    html = html.slice(0, vb) + block + '\n' + html.slice(vb);
  }
}

{
  const begin = '<!-- BEGIN GENERATED NATIVE LION VIEWER JS — via tools/build-website.mjs; do not hand-edit -->';
  const end = '<!-- END GENERATED NATIVE LION VIEWER JS -->';
  const wrapped = `${begin}\n<script>${stripComments(viewerJs).replace(/\n\s*/g,'')}</script>\n${end}\n`;
  const b = html.indexOf(begin), e = html.indexOf(end);
  if (b >= 0 && e > b) {
    html = html.slice(0, b) + wrapped + html.slice(e + end.length).replace(/^\n/, '');
  } else if (html.includes('</body>')) {
    html = html.replace('</body>', () => wrapped + '</body>');
  } else {
    throw new Error('no </body> for generated viewer JS');
  }
}

spliceGenerated('KAT EMBLEM BOOT JS', `<script>${stripComments(bootJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('INSCRIPTION RUNE DETAIL', detailHtml, '</body>');
spliceGenerated('INSCRIPTION RUNE PREVIEW JS', `<script>${stripComments(previewJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('INSCRIPTION RUNE DETAIL JS', `<script>${stripComments(detailJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('KAT BATTLE STATE', battleHtml, '</body>');
spliceGenerated('KAT BATTLE STATE JS', `<script>${stripComments(battleJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('EXPLORER GATEWAY JS', `<script>${stripComments(explorerGatewayJs).replace(/\n\s*/g,'')}</script>`, '</body>');
/* Declutter move (idempotent): Command inner comes from the base
   panel-command section on first build, from km-sub-command on
   rebuilds; the section/top tab are removed, content single-copy. */
let commandInner = null;
{
  const base = html.match(/<section class="panel" role="tabpanel" id="panel-command"[^>]*>([\s\S]*?)<\/section>/);
  const moved = html.match(/id="km-sub-command" hidden>([\s\S]*?)<\/div><div class="km-subpanel" id="km-sub-armory"/);
  if (base) { commandInner = base[1]; html = html.replace(base[0], ''); }
  else if (moved && moved[1].trim()) commandInner = moved[1];
  if (!commandInner) throw new Error('declutter: Command content not found');
  html = html.replace(/<!-- BEGIN GENERATED ARMORY[\s\S]*?<!-- END GENERATED ARMORY -->/, '');
}
/* P7 Kingdom move (DeWayn 2026-12-26): the whole Guardians tab moves
   inside Kingdom as the Guardians sub-panel; the top-level Guardians
   section is removed. Same idempotent single-copy pattern as Command:
   content comes from panel-guardians on first build, from
   km-sub-guardians on rebuilds. */
let guardiansInner = null;
{
  const base = html.match(/<section class="panel" role="tabpanel" id="panel-guardians"[^>]*>([\s\S]*?)<\/section>/);
  const moved = html.match(/id="km-sub-guardians" hidden>([\s\S]*?)<\/div><div class="km-subpanel" id="km-sub-(?:katordi|command)"/);
  if (base) { guardiansInner = base[1]; html = html.replace(base[0], ''); }
  else if (moved && moved[1].trim()) guardiansInner = moved[1];
  if (!guardiansInner) throw new Error('kingdom move: Guardians content not found');
}
/* Katordi Kingdom move (DeWayn 2026-12-26): the whole Katordi tab
   moves inside Kingdom as the Katordi sub-panel; the top-level
   Katordi section is removed. Same idempotent single-copy pattern
   as Guardians: content comes from panel-katordi on first build,
   from km-sub-katordi on rebuilds. */
let katordiInner = null;
{
  const base = html.match(/<section class="panel" role="tabpanel" id="panel-katordi"[^>]*>([\s\S]*?)<\/section>/);
  const moved = html.match(/id="km-sub-katordi" hidden>([\s\S]*?)<\/div><div class="km-subpanel" id="km-sub-command"/);
  if (base) { katordiInner = base[1]; html = html.replace(base[0], ''); }
  else if (moved && moved[1].trim()) katordiInner = moved[1];
  if (!katordiInner) throw new Error('kingdom move: Katordi content not found');
}
spliceGenerated('KINGDOM MINISTRY TELEMETRY', kingdomPanelHtml, '</main>');
html = html.replace('<!--KM-COMMAND-INNER-->', () => commandInner);
html = html.replace('<!--KM-GUARDIANS-INNER-->', () => guardiansInner);
html = html.replace('<!--KM-KATORDI-INNER-->', () => katordiInner);
spliceGenerated('RTBNXH GALLERY', galleryHtml, '</main>');
spliceGenerated('KAT DOMAINS', domainsHtml, '</main>');
spliceGenerated('KATLAS', katlasHtml, '</main>');
spliceGenerated('HOME FAUCET GALLERY STRIP', homeStripHtml, '<div class="hm-hero">');
/* Persistent wallet UI (DeWayn 2026-12-17): modal/popover/status
   sheet must NOT live inside the Home tab panel — switching tabs
   hides the panel and took Connect with it. Move the generated
   wallet block out of <main> to before the bottom nav on every
   build (idempotent), keep only the testnet banner on Home, and
   relocate the Connect pill into the site header bar so it is
   visible on every tab. Wallet account state is JS closure state,
   untouched by tab switches. */
function moveGenerated(name, block, insertBefore) {
  const begin = `<!-- BEGIN GENERATED ${name} — via tools/build-website.mjs; do not hand-edit -->`;
  const end = `<!-- END GENERATED ${name} -->`;
  const wrapped = `${begin}\n${block}\n${end}`;
  const b = html.indexOf(begin), e = html.indexOf(end);
  if (b >= 0 && e > b) html = html.slice(0, b) + html.slice(e + end.length);
  if (!html.includes(insertBefore)) {
    throw new Error(`${name}: no insertion point ${insertBefore}`);
  }
  html = html.replace(insertBefore, () => `${wrapped}\n${insertBefore}`);
}
moveGenerated('KATORDINALS WALLET', walletHtml, '<nav class="bottomnav"');
spliceGenerated('KAT TESTNET BANNER', walletBannerHtml, '<div class="hm-hero">');
{
  const btnMatch = html.match(
    /<button class="hm-connect" type="button" id="hm-connect"[^>]*>[^<]*<\/button>/);
  if (!btnMatch) throw new Error('hm-connect button not found for header relocation');
  html = html.replace(btnMatch[0], '');
  /* Live anchor height/peers pill beside Connect (DeWayn
     2026-12-17): fed by the existing gateway /status poller,
     honest UNKNOWN when the gateway does not answer. */
  html = html.replace(/<div class="hm-netstat" id="hm-netstat"[^>]*>[^<]*<\/div>/, '');
  html = html.replace(/<div class="hm-lightstat" id="hm-lightstat"[^>]*>[^<]*<\/div>/, '');
  const headerAnchor = ['<div class="hstat">REGTEST PROOF · MAINNET NOT LIVE</div></div></header>',
    '<div class="hstat">TESTNET · MAINNET NOT LIVE</div></div></header>',
    '<div class="hstat">TESTNET</div><span id="gw-trust-slot"></span></div></header>']
    .find((a) => html.includes(a));
  if (!headerAnchor) {
    throw new Error('header bar anchor not found for Connect pill');
  }
  /* Header declutter (Ivan 2026-12-29): TESTNET + trust icon/dot
     + Connect only. Height/peers/light-clients/cross-check text
     lives in the trust details modal (click the icon), never as
     duplicate header clutter. */
  html = html.replace(headerAnchor,
    '<div class="hstat">TESTNET</div>' +
    '<span id="gw-trust-slot"></span>' +
    '<button class="hm-connect" type="button" id="hm-connect" aria-label="Connect wallet">Connect</button>' +
    '</div></header>');
}
/* Gateway trust label: live numbers come from the primary
   gateway, cross-checked against gateway2/3 RAK signed witness
   tips by gateway-failover.js (badge CROSS-CHECKED / PARTIAL /
   DEGRADED with the exact reason, KAT-2026-069). Say so
   persistently under the header, on every tab, and never let
   genesis identity or same-gateway consistency read as
   independent verification. Testnet only. */
moveGenerated('GATEWAY TRUST LABEL',
  '<div id="gw-trust" role="note" aria-label="Gateway trust label" style="display:contents">' +
  '<button type="button" id="gw-trust-btn" aria-haspopup="dialog" aria-label="Data trust details" title="Data trust — click for cross-check details" style="border:1px solid #6b4e12;background:#241a05;color:#f5d9a0;border-radius:999px;padding:4px 9px;font:inherit;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px">ⓘ<span id="gw-trust-dot" aria-hidden="true" style="width:8px;height:8px;border-radius:50%;background:#f59e0b;display:inline-block"></span></button>' +
  '<span id="gw-trust-status" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">CROSS-CHECK PENDING</span>' +
  '<div id="gw-trust-modal" hidden role="dialog" aria-modal="true" aria-label="Data trust details" style="position:fixed;inset:0;z-index:9700;background:rgba(0,0,0,.72);align-items:center;justify-content:center;padding:14px">' +
  '<div style="width:min(520px,100%);max-height:86dvh;overflow-y:auto;background:#171106;border:1px solid #6b4e12;border-radius:16px;padding:18px;color:#f5d9a0;font-size:13px;line-height:1.6">' +
  '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b>DATA TRUST: MULTI-GATEWAY CROSS-CHECK · PRIMARY + RAK WITNESS</b>' +
  '<button type="button" id="gw-trust-close" aria-label="Close data trust" style="border:1px solid #6b4e12;background:#241a05;color:#f5d9a0;border-radius:999px;min-width:40px;min-height:40px;cursor:pointer">✕</button></div>' +
  '<p>Live numbers come from the primary gateway, cross-checked against two independent RAK read-only gateways (gateway2/3) with signed witness tips. RAK indexer parity is incomplete, so non-primary reads are labeled DEGRADED PARITY, never complete. Buy/broadcast blocks on disagreement, lag, or no cross-check.</p>' +
  '<p id="gw-trust-cross" aria-live="polite">Cross-check: PENDING — probing primary + gateway2/3 witness. Internal consistency: UNKNOWN (connecting…). Verify with your own node. Testnet only — mainnet not live.</p>' +
  '<p class="hm-netstat" id="hm-netstat" aria-live="polite">● testnet …</p>' +
  '<p class="hm-lightstat" id="hm-lightstat" aria-live="polite">Light clients online: UNKNOWN</p>' +
  '<p>multi-gateway cross-checked data — degraded-parity reads are labeled; verify with your own node before trusting a balance.</p></div></div>' +
  '<script>(function(){var m=document.getElementById("gw-trust-modal"),b=document.getElementById("gw-trust-btn"),c=document.getElementById("gw-trust-close"),slot=document.getElementById("gw-trust-slot");if(slot&&b)slot.appendChild(b);' +
  'function open(){m.hidden=false;m.style.display="flex";if(c)c.focus();}function close(){m.hidden=true;m.style.display="none";if(b)b.focus();}' +
  'if(b)b.addEventListener("click",open);if(c)c.addEventListener("click",close);' +
  'if(m)m.addEventListener("click",function(e){if(e.target===m)close();});' +
  'document.addEventListener("keydown",function(e){if(e.key==="Escape"&&m&&!m.hidden)close();});' +
  'window.__katTrustBubble={open:open,close:close};})();</script></div>',
  '<nav class="tabs"');
/* Home stats live (DeWayn 2026-12-18): replace regtest proof
   121/11/1 with gateway height/mempool/runes; UNKNOWN offline.
   Guardians 5 stays. Idempotent regex covers both forms. */
html = html.replace(/<div class="hm-stats">[\s\S]*?<\/div><p class="hm-src">[^<]*<\/p>/,
  '<div class="hm-stats">' +
  '<div><div class="n" id="hm-h">UNKNOWN</div><div class="l">Block Height</div></div>' +
  '<div><div class="n" id="hm-m">UNKNOWN</div><div class="l">Mempool TXs</div></div>' +
  '<div><div class="n" id="hm-r">UNKNOWN</div><div class="l">KATRUNES Indexed</div></div>' +
  '<div><div class="n">5</div><div class="l">Guardians</div></div></div>' +
  '<p class="hm-src" id="hm-s">Live testnet connecting\u2026 \u00b7 Mainnet not live</p>');
if (!html.includes('id="hm-h"')) throw new Error('home live stats transform failed');
/* Explorer + Home eco cards live (2026-12-18): regtest proof
   numbers out; gateway height/mempool/inscriptions/runes in,
   UNKNOWN offline; environment TESTNET; true max supply.
   Exact-fragment replaces, idempotent on rebuild. */
html = html
  .split('aria-label="Chain: KAT regtest, open Explorer"')
  .join('aria-label="Chain: KAT testnet, open Explorer"')
  .split('<span>KAT <small>regtest</small></span>')
  .join('<span>KAT <small>testnet</small></span>')
  .split('Regtest proof 2026-12-12. Mainnet not live.</div><h2 class="hm-explore">')
  .join('Mainnet not live.</div><h2 class="hm-explore">')
  .split('<div><b>121</b><div class="l">Blocks (regtest proof)</div></div>')
  .join('<div><b id="hm-eco-h">UNKNOWN</b><div class="l">Latest block (live testnet)</div></div>')
  .split('<div><b>UNKNOWN</b><div class="l">Hashrate (not in proof record)</div></div>')
  .join('<div><b id="hm-eco-hr">connecting\u2026</b><div class="l">Hashrate (live testnet)</div></div>')
  .split('<div><b>UNKNOWN</b><div class="l">Hashrate (not reported by gateway)</div></div>')
  .join('<div><b id="hm-eco-hr">connecting\u2026</b><div class="l">Hashrate (live testnet)</div></div>')
  .split('<div><b>~1.3 sat/vB</b><div class="l">Avg fee rate (proof-derived)</div></div>')
  .join('<div><b id="hm-eco-fee">UNKNOWN</b><div class="l">Fee rate estimate (live testnet)</div></div>')
  .split('<div><b>11 TXs</b><div class="l">Mempool (regtest proof)</div></div>')
  .join('<div><b id="hm-eco-m">UNKNOWN</b><div class="l">Mempool TXs (live testnet)</div></div>')
  .split('aria-label="Chain activity chart area: single regtest proof point, no live series"')
  .join('aria-label="Chain activity chart area: live testnet cards above, no invented series"')
  .split('<p class="hm-src">Single proof point 2026-12-12 — no invented time series.</p>')
  .join('<p class="hm-src">Live testnet gateway cards — UNKNOWN offline, no invented time series.</p>')
  .split('<div><b>0</b><div class="l">Inscriptions (rebuilt regtest)</div></div>')
  .join('<div><b id="hm-eco-i">UNKNOWN</b><div class="l">Inscriptions indexed (live testnet)</div></div>')
  .split('Regtest proof activity 2026-12-12: height 121 · 11 mempool txs · 1 rune · 0 inscriptions.')
  .join('Live testnet cards below update from the gateway every 15s — UNKNOWN offline.')
  .split('<div class="ex-big"><b>121</b><span class="ago">(regtest proof 2026-12-12 · live UNKNOWN)</span>')
  .join('<div class="ex-big"><b id="ex-height">UNKNOWN</b><span class="ago" id="ex-height-sub">(live testnet · gateway)</span>')
  .split('<span class="ago">(not in proof record · live value in Explorer status)</span>')
  .join('<span class="ago">(live hashrate in cards above)</span>')
  .split('<div class="d">DigiShield per-block retarget · value not in proof record</div>')
  .join('<div class="d">DigiShield per-block retarget · value not reported by gateway</div>')
  .split('<div class="ex-lab">MEMPOOL TRANSACTIONS</div><div class="v">11</div><div class="d">Regtest proof 2026-12-12 · 130,321 sats fees</div>')
  .join('<div class="ex-lab">MEMPOOL TRANSACTIONS</div><div class="v" id="ex-mempool">UNKNOWN</div><div class="d">Live testnet mempool · UNKNOWN offline</div>')
  .split('<div class="ex-lab">INSCRIPTIONS INDEXED</div><div class="v">0</div><div class="d">Rebuilt regtest chain · re-inscribe still owed</div>')
  .join('<div class="ex-lab">INSCRIPTIONS INDEXED</div><div class="v" id="ex-insc">UNKNOWN</div><div class="d">Live testnet indexer · UNKNOWN if gateway does not report it</div>')
  .split('<div class="ex-lab">RUNES INDEXED</div><div class="v">1</div><div class="d">RTBNXH•GENESIS · regtest proof 2026-12-12</div>')
  .join('<div class="ex-lab">RUNES INDEXED</div><div class="v" id="ex-runes">UNKNOWN</div><div class="d">Live testnet KatRune indexer · UNKNOWN offline</div>')
  .split('<div class="ex-lab">MAX SUPPLY</div><div class="v">21,000,000 KAT</div><div class="d">Design value · not a market claim</div>')
  .join('<div class="ex-lab">MAX SUPPLY</div><div class="v">20,999,987.541 KAT</div><div class="d">True spendable max · not a market claim</div>')
  .split('<div class="ex-lab">ENVIRONMENT</div><div class="v">REGTEST</div><div class="d">Genesis verified 2026-12-12 · Mainnet not live · outside audit gates mainnet</div>')
  .join('<div class="ex-lab">ENVIRONMENT</div><div class="v">TESTNET</div><div class="d">Live KAT testnet · Mainnet not live · outside audit gates mainnet</div>')
  .split('Live state UNKNOWN here until a verified gateway is deployed.')
  .join('Live testnet state from the gateway above — UNKNOWN offline.');
if (!html.includes('id="ex-height"') || !html.includes('20,999,987.541 KAT')
    || html.includes('<div class="ex-lab">ENVIRONMENT</div><div class="v">REGTEST</div>'))
  throw new Error('explorer/home live cards transform failed');
/* Runes/Inscriptions/Ordinals pages live (2026-12-18): regtest
   proof rows out; gateway /runes list + /status inscriptionCount
   rendered by the status poller; UNKNOWN offline, honest empty. */
html = html.replace(/<div class="mk-row detail-row"[^>]*data-detail-id="rtbnxh-genesis"[\s\S]*?<div class="mk-empty">Only verified proof runes[\s\S]*?<\/div><\/div>/,
  '<div id="live-runes" aria-live="polite"><div class="mk-empty">Live testnet KatRunes connecting\u2026 UNKNOWN until the gateway answers.</div></div></div>');
html = html
  .split('Pagination: only one page — 1 proof rune.')
  .join('Pagination: live KatRune list above — one page.')
  .split('Rune etchings, balances, and provenance are indexed by NEXUS. Etching happens in the Forge tab — preparation only until a signing workflow is authorized. The row above is the dated proof record, not a live feed. 8IE8IE Engine · Mainnet not live.')
  .join('Live testnet KatRunes from the gateway indexer, refreshed every 15s. Etching/minting happens in the Forge tab with wallet approval. No prices or volumes are invented — NOT LISTED. 8IE8IE Engine · Mainnet not live.')
  .split('<div class="mk-empty"><b>0 inscriptions</b> in the regtest proof 2026-12-12 (ord synced at height 121).<br>No collections exist to rank yet — floor and volume are <b>UNKNOWN</b>, never invented.<br>Testnet gateway connected (read-only); collection index not served yet — UNKNOWN here.</div>')
  .join('<div class="mk-empty" id="live-insc-ord" aria-live="polite">Live testnet inscriptions connecting\u2026 UNKNOWN until the gateway answers.</div>')
  .split('Pagination: only one page — 0 proof collections.')
  .join('Pagination: live inscription count above — one page.')
  .split('The Five Guardians Tier A viewer (4,529 B) is a local build in the Inscriptions tab — it is not inscribed on the KAT regtest proof chain, so it is not listed here as a collection.')
  .join('The Five Guardians Tier A viewer is a local build in the Inscriptions tab — not inscribed on KAT testnet yet, so it is not listed here as a collection.')
  .split('<b>Honest indexer state:</b> 0 inscriptions on the regtest proof chain 2026-12-12 (height 121). Tiles below are local builds and procedural PLACEHOLDER art — not on-chain latest inscriptions, and no ownership or listing is claimed. Testnet gateway connected (read-only); inscription index not served yet. 8IE8IE Engine.')
  .join('<b>Live indexer state:</b> <span id="live-insc-note" aria-live="polite">connecting\u2026 UNKNOWN until the gateway answers</span>. Tiles below are local builds and placeholder art — not on-chain inscriptions, and no ownership or listing is claimed. 8IE8IE Engine.');
html = html.replace(/<div class="fg-rune-row"><div class="fg-rune-ic"[^>]*>R<\/div><div><strong>RTBNXH[\s\S]*?Only verified proof runes are listed — no invented market\.<\/p>/,
  '<div id="live-runes-forge" aria-live="polite"><p class="fg-help">Live testnet KatRunes connecting\u2026 UNKNOWN until the gateway answers.</p></div>');
/* Latest Inscriptions live tiles (2026-12-18): live container above
   the local-build/placeholder grid, relabeled so placeholders are
   never presented as the latest on-chain inscriptions. Idempotent
   exact-fragment split/join; the anchor vanishes after first build. */
html = html.split('<span id="live-insc-note" aria-live="polite">connecting\u2026 UNKNOWN until the gateway answers</span>. Tiles below are local builds and placeholder art \u2014 not on-chain inscriptions, and no ownership or listing is claimed. 8IE8IE Engine.</p><div class="ix-grid">')
  .join('<span class="live-insc-note" aria-live="polite">connecting\u2026 UNKNOWN until the gateway answers</span>. Live tiles below come from the gateway indexer, latest first. 8IE8IE Engine.</p>' +
    '<div class="ix-grid live-insc-list" aria-live="polite"><div class="mk-empty" style="grid-column:1/-1">Live inscriptions connecting\u2026 UNKNOWN until the gateway answers.</div></div>' +
    '<p class="ix-note" style="margin-top:14px"><b>Local builds &amp; placeholder art</b> \u2014 not on-chain inscriptions, and no ownership or listing is claimed.</p><div class="ix-grid">');
/* Local builds & placeholder art section removed (DeWayn, 2026-12-18):
   heading + placeholder tile grid cut from both panel copies; live
   inscriptions grid, mk-out, and NEXUS strip stay. Idempotent. */
html = html.replace(/<p class="ix-note" style="margin-top:14px"><b>Local builds &amp; placeholder art<\/b>[\s\S]*?<div class="out mk-out"/g,
  '<div class="out mk-out"');
/* Latest KATRUNES indexer tiles live (2026-12-18): the static regtest
   proof tile + empty placeholders are replaced by a live container
   the gateway poller fills latest-first (id, number, etching
   height/txid, mints/supply per rune). The dated proof record
   stays reachable below the grid, labelled proof — never mixed
   into the live list. Idempotent: anchor vanishes after build. */
if (!html.includes('id="live-rune-tiles"')) {
  const before = html;
  const seg = html.match(
    /<h3 class="ix-title">Latest KATRUNES<\/h3><p class="ix-note">[\s\S]*?<div class="ix-grid">[\s\S]*?<\/div><div class="out mk-out"/);
  if (!seg || seg[0].length > 4000
      || !seg[0].includes('Empty tiles are placeholders'))
    throw new Error('latest runes live transform anchor missing/oversized');
  html = html.replace(seg[0],
    '<h3 class="ix-title">Latest KATRUNES</h3>' +
    '<p class="ix-note"><b>Live indexer state:</b> ' +
    '<span id="live-runes-note" aria-live="polite">connecting\u2026 UNKNOWN until the gateway answers</span>. ' +
    'Live tiles below come from the gateway indexer, latest first \u2014 tap a rune for its full ID, number, and etching txid. ' +
    '8IE8IE Engine \u00b7 Mainnet not live.</p>' +
    '<div class="ix-grid" id="live-rune-tiles" aria-live="polite">' +
    '<div class="mk-empty" style="grid-column:1/-1">Live runes connecting\u2026 UNKNOWN until the gateway answers.</div></div>' +
    '<p class="ix-note" style="margin-top:14px">Regtest proof record (not a live testnet rune): ' +
    'RTBNXH\u2022GENESIS \u00b7 1:0 \u00b7 regtest proof 2026-12-12. ' +
    '<button type="button" class="detail-link" data-detail-kind="rune" data-detail-id="rtbnxh-genesis">View proof detail</button></p>' +
    '<div class="out mk-out"');
  if (html === before) throw new Error('latest runes live transform anchor missing');
}
if (!html.includes('id="live-runes"') || !html.includes('id="live-insc-ord"')
    || !html.includes('live-insc-list') || !html.includes('id="live-rune-tiles"')
    || html.includes('Only verified proof runes') || html.includes('0 inscriptions</b> in the regtest')
    || html.includes('Empty tiles are placeholders'))
  throw new Error('runes/inscriptions live transform failed');

/* Satflow-style KATRUNES layout (DeWayn 2026-12-24): feature banner,
   real-data stats, column table, activity feed rail. Presentation
   only; fake Volume range toggle removed (no real volume series).
   Idempotent: sf-banner anchor vanishes after first build. */
if (!html.includes('id="sf-banner"')) {
  const sfBefore = html;
  html = html.replace(
    '<div class="mk-table"><div class="mk-head"><span>#</span><span>Name</span><span class="vol">Volume <select data-mk-range aria-label="Volume range"><option>30d</option><option>7d</option><option>24h</option></select></span></div><div id="live-runes"',
    '<style>.sf-hero{margin:18px 0 10px}.sf-hero h3{margin:0;font-size:26px}.sf-hero p{margin:4px 0 0;color:#9aa5bb}.sf-banner{display:flex;gap:10px;overflow-x:auto;padding:6px 2px 12px;scrollbar-width:thin}.sf-tile{flex:0 0 150px;text-align:left;background:#101010;border:1px solid #262626;border-radius:12px;padding:8px;color:#eef1f8;cursor:pointer}.sf-art{display:grid;place-items:center;height:96px;background:radial-gradient(circle at 50% 35%,#2a1a05,#000);border-radius:9px;overflow:hidden}.sf-glyph{font-size:52px;font-weight:900;color:#f5a623}.sf-tag{display:inline-block;margin-top:8px;font-size:11px;font-weight:800;color:#0a0a0a;background:#f5a623;border-radius:5px;padding:2px 6px}.sf-tname{display:block;margin-top:6px;font-weight:800;font-size:13px;overflow-wrap:anywhere}.sf-tsub{color:#9aa5bb;font-size:11px}.sf-stats{display:flex;gap:10px;flex-wrap:wrap;margin:4px 0 14px}.sf-stat{flex:1 1 130px;border:1px solid #262626;border-radius:12px;padding:10px 12px;background:#0d0d0d}.sf-stat b{display:block;font-size:20px}.sf-stat span{color:#9aa5bb;font-size:12px}.sf-layout{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:14px;align-items:start}.sf-table{margin-top:0}.sf-head,.sf-row{grid-template-columns:38px minmax(170px,1fr) 62px 54px 74px 74px 70px 118px 82px}.sf-cell{font-variant-numeric:tabular-nums;color:#c9cfdd}.sf-feed{border:1px solid #262626;border-radius:14px;background:#0d0d0d;padding:12px 14px}.sf-feed h4{margin:0 0 8px;font-size:17px}.sf-fh{color:#f5a623;font-weight:800;font-size:12px;text-transform:uppercase;margin:12px 0 6px}.sf-fi{display:block;width:100%;text-align:left;padding:7px 0;border-bottom:1px solid #1e1e1e;color:#eef1f8;background:none;border-top:0;border-left:0;border-right:0;font-size:14px}.sf-fi small{display:block;color:#9aa5bb}.sf-fbtn{cursor:pointer}.sf-top{color:#f5c04a;font-weight:700}@media(max-width:980px){.sf-layout{grid-template-columns:minmax(0,1fr)}}@media(max-width:860px){.sf-head,.sf-row{grid-template-columns:34px minmax(140px,1fr) 50px 104px}.sf-c{display:none}}</style>' +
    '<div class="sf-hero"><h3>KATRUNES on KAT Testnet</h3>' +
    '<p>Latest etchings &amp; mint activity \u00b7 live NEXUS indexer \u00b7 TESTNET \u2014 mainnet not live</p></div>' +
    '<div id="sf-banner" class="sf-banner" aria-live="polite"></div>' +
    '<div id="sf-stats" class="sf-stats" aria-live="polite"></div>' +
    '<div class="sf-layout"><div class="mk-table sf-table">' +
    '<div class="mk-head sf-head"><span>#</span><span>KatRune</span>' +
    '<span class="sf-c">Etched</span><span>Mints</span>' +
    '<span class="sf-c">Supply</span><span class="sf-c">Premine</span>' +
    '<span class="sf-c">Mintable</span><span>Listed / Floor</span>' +
    '<span class="sf-c">Last activity</span></div><div id="live-runes"');
  html = html.replace(
    'UNKNOWN until the gateway answers.</div></div></div><div class="mk-page"><button type="button" data-mk-note="Pagination: live KatRune list above',
    'UNKNOWN until the gateway answers.</div></div></div>' +
    '<aside id="sf-feed" class="sf-feed" aria-live="polite"></aside></div>' +
    '<div class="mk-page"><button type="button" data-mk-note="Pagination: live KatRune list above');
  if (html === sfBefore || !html.includes('id="sf-feed"')
      || !html.includes('id="sf-stats"'))
    throw new Error('satflow runes layout transform failed');
}

/* KATRUNES sub-tabs (DeWayn 2026-12-24 20:14): Markets | Indexer
   inside the KATRUNES section — one tap to the runes indexer view
   (all indexed runes latest-first, indexer height/state/count,
   search). Presentation only, indexer untouched. Idempotent. */
if (!html.includes('id="sf-subtabs"')) {
  const sfTabBefore = html;
  html = html.replace('<div class="mk"><h2 class="mk-title">KatRune Markets</h2>',
    '<style>.sf-subtabs{display:flex;gap:8px;margin:14px 0 4px}' +
    '.sf-subtab{flex:1;min-height:48px;border-radius:12px;border:1px solid #333;background:#111;color:#c9cfdd;font-size:16px;font-weight:800;cursor:pointer}' +
    '.sf-subtab.on{background:linear-gradient(90deg,#f5c04a,#e07b24);color:#1a1200;border-color:#e07b24}' +
    '#sf-ix-state{border:1px solid #262626;border-radius:12px;background:#0d0d0d;padding:10px 12px;margin:10px 0;color:#c9cfdd}</style>' +
    '<div class="sf-subtabs" id="sf-subtabs" role="tablist" aria-label="KATRUNES views">' +
    '<button type="button" class="sf-subtab on" role="tab" aria-selected="true" data-sfview="markets">Markets</button>' +
    '<button type="button" class="sf-subtab" role="tab" aria-selected="false" data-sfview="indexer">Indexer</button></div>' +
    '<div class="mk" id="sf-view-markets"><h2 class="mk-title">KatRune Markets</h2>');
  html = html.replace(
    '<div class="ix"><div class="ix-head"><div class="ix-logo">KATRUNES<sup>beta</sup></div>',
    '<div class="ix" id="sf-view-indexer" hidden><div class="ix-head"><div class="ix-logo">KATRUNES<sup>beta</sup> Indexer</div>');
  html = html.replace('<form class="ix-search" data-lookup="KATRUNES indexer">',
    '<div id="sf-ix-state" aria-live="polite">Indexer: connecting\u2026 UNKNOWN until the gateway answers.</div>' +
    '<form class="ix-search" data-lookup="KATRUNES indexer">');
  if (html === sfTabBefore || !html.includes('id="sf-view-indexer"')
      || !html.includes('id="sf-ix-state"')
      || !html.includes('data-sfview="indexer"'))
    throw new Error('runes sub-tabs transform failed');
}

/* KATORDINALS merge (DeWayn voice 2026-12-24): Inscriptions tab
   folds into Ordinals, renamed KATORDINALS everywhere visible.
   Sub-tabs Market | Indexer | Create | Lookup, one panel visible,
   no doom-scroll. Single copy: the duplicate ix indexer block from
   Inscriptions is dropped (identical live grid/note classes);
   NEXUS presence kept once, FORGE presence moves to Create,
   Tier A viewer + lion slots + lookup move under Indexer/Lookup.
   Idempotent: ko-subtabs anchor vanishes after first build. */
if (!html.includes('id="ko-subtabs"')) {
  const koSection = (id) => {
    const start = html.indexOf(
      `<section class="panel" role="tabpanel" id="panel-${id}"`);
    if (start < 0) throw new Error(`ko merge: panel-${id} not found`);
    const open = html.indexOf('>', start) + 1;
    const next = html.indexOf('<section class="panel"', open);
    const close = html.lastIndexOf('</section>', next < 0 ? html.length : next);
    return { start, end: close + '</section>'.length,
             inner: html.slice(open, close) };
  };
  const ord = koSection('ordinals');
  const insc = koSection('inscriptions');
  const mkAt = ord.inner.indexOf('<div class="mk">');
  const ixAt = ord.inner.indexOf('<div class="ix">');
  if (mkAt < 0 || ixAt < 0) throw new Error('ko merge: ordinals mk/ix anchors missing');
  const nexusBtn = ord.inner.slice(0, mkAt);
  const mkBlock = ord.inner.slice(mkAt, ixAt)
    .replace('<h2 class="mk-title">Ordinals Markets</h2>','');
  const ixBlock = ord.inner.slice(ixAt);
  const forgeBtnM = insc.inner.match(
    /<button class="g-presence"[^>]*data-lion="forge"[\s\S]*?<\/button>/);
  if (!forgeBtnM) throw new Error('ko merge: FORGE presence button missing');
  const tierAt = insc.inner.indexOf('<h2><span>Inscriptions</span></h2>');
  const lookupAt = insc.inner.indexOf('Inscription <span>lookup</span>');
  if (tierAt < 0 || lookupAt < 0) throw new Error('ko merge: tier/lookup anchors missing');
  const lookupStart = insc.inner.lastIndexOf('<h2', lookupAt);
  const tierBlock = insc.inner.slice(tierAt, lookupStart);
  const lookupBlock = insc.inner.slice(lookupStart);
  const koCss = '<style>.ko-subtabs{display:flex;gap:8px;margin:14px 0 4px;position:sticky;top:0;z-index:5;background:#050505;padding:8px 0}' +
    '.ko-subtab{flex:1;min-height:48px;border-radius:12px;border:1px solid #333;background:#111;color:#c9cfdd;font-size:15px;font-weight:800;cursor:pointer;padding:6px 2px}' +
    '.ko-subtab.on{background:linear-gradient(90deg,#f5c04a,#e07b24);color:#1a1200;border-color:#e07b24}' +
    '.ko-hero{margin:14px 0 4px}.ko-hero h2{margin:0;font-size:clamp(28px,7vw,40px);font-weight:900}' +
    '.ko-hero p{margin:4px 0 0;color:#9aa5bb}' +
    '#ko-banner{display:flex;gap:10px;overflow-x:auto;padding:8px 2px 12px;scrollbar-width:thin}' +
    '.ko-tile{flex:0 0 150px;text-align:left;background:#101010;border:1px solid #262626;border-radius:12px;padding:8px;color:#eef1f8;cursor:pointer;font:inherit}' +
    '.ko-art{display:grid;place-items:center;height:110px;background:radial-gradient(circle at 50% 35%,#2a1a05,#000);border-radius:9px;overflow:hidden;position:relative}' +
    '.ko-art img,.ko-art iframe,.ko-art video{width:100%;height:100%;object-fit:cover;border:0;pointer-events:none}' +
    '.ko-tname{display:block;margin-top:6px;font-weight:800;font-size:13px;overflow-wrap:anywhere}' +
    '.ko-tsub{color:#9aa5bb;font-size:11px;display:block}' +
    '.ko-stats{display:flex;gap:10px;flex-wrap:wrap;margin:2px 0 12px}' +
    '.ko-stat{flex:1 1 120px;border:1px solid #262626;border-radius:12px;padding:10px 12px;background:#0d0d0d}' +
    '.ko-stat b{display:block;font-size:19px}.ko-stat span{color:#9aa5bb;font-size:12px}' +
    '@media(max-width:560px){.ko-subtab{font-size:13px}}</style>';
  const koNav = '<div class="ko-subtabs" id="ko-subtabs" role="tablist" aria-label="KATORDINALS views">' +
    '<button type="button" class="ko-subtab on" role="tab" aria-selected="true" data-koview="market">Market</button>' +
    '<button type="button" class="ko-subtab" role="tab" aria-selected="false" data-koview="indexer">Indexer</button>' +
    '<button type="button" class="ko-subtab" role="tab" aria-selected="false" data-koview="create">Create / FORGE</button>' +
    '<button type="button" class="ko-subtab" role="tab" aria-selected="false" data-koview="lookup">Lookup</button></div>';
  const koMarket = '<div id="ko-view-market">' +
    '<div class="ko-hero"><h2>KATORDINALS Markets</h2>' +
    '<p>Inscription listings &amp; latest activity · live NEXUS indexer · TESTNET — mainnet not live</p></div>' +
    '<div id="ko-banner" aria-live="polite"></div>' +
    '<div class="ko-stats" id="ko-stats" aria-live="polite"></div>' +
    mkBlock + '</div>';
  const koIndexer = '<div id="ko-view-indexer" hidden>' + ixBlock + tierBlock + '</div>';
  const koCreate = '<div id="ko-view-create" hidden>' + forgeBtnM[0] +
    '<h2 style="margin-top:18px">Create in <span>FORGE</span></h2>' +
    '<p class="sub">Inscribe art, SVG, HTML, audio, text or files on KAT testnet — commit/reveal with wallet approval, service fee 0.05 KAT/KB + network. Forge KatKatRune names (etch) in the same FORGE tab.</p>' +
    '<div class="mk-actions"><button class="mk-btn gold" type="button" data-goto="forge">Open FORGE — inscribe</button>' +
    '<button class="mk-btn" type="button" data-ko-goto="indexer">Browse KATORDINALS Indexer</button></div></div>';
  const koLookup = '<div id="ko-view-lookup" hidden>' + lookupBlock + '</div>';
  const koInner = nexusBtn + koCss + koNav + koMarket + koIndexer + koCreate + koLookup;
  const koPanel = '<section class="panel" role="tabpanel" id="panel-ordinals" aria-labelledby="tab-ordinals" hidden>' +
    koInner + '</section>';
  /* Replace ordinals panel, delete inscriptions panel (order in
     document: ordinals ... runes ... inscriptions ... forge). */
  html = html.slice(0, ord.start) + koPanel + html.slice(ord.end);
  const insc2 = koSection('inscriptions');
  html = html.slice(0, insc2.start) + html.slice(insc2.end);
  if (html.includes('id="panel-inscriptions"') || !html.includes('id="ko-subtabs"'))
    throw new Error('ko merge: panel surgery failed');
}
/* KATORDINALS rename + tab removal (idempotent): visible Ordinals
   becomes KATORDINALS; code ids/hashes (panel-ordinals, #ordinals,
   data-goto) stay as routing identifiers. */
html = html.split('Ordinals').join('KATORDINALS')
  .split('Search ordinals by').join('Search KATORDINALS by')
  .split('ordinals, runes, inscriptions, Forge')
    .join('KATORDINALS, runes, inscriptions, Forge')
  .split('["inscriptions","Inscriptions"],').join('')
  .split('data-goto="inscriptions"').join('data-goto="ordinals"')
  .split('Open Inscription Viewer').join('Open KATORDINALS Indexer')
  .split('aria-label="Inscriptions" title="Inscriptions"')
    .join('aria-label="KATORDINALS Indexer" title="KATORDINALS Indexer" data-ko-goto="indexer"')
  .split('aria-label="Sats — KATORDINALS" title="Sats — KATORDINALS"')
    .join('aria-label="KATORDINALS Market" title="KATORDINALS Market" data-ko-goto="market"');
/* Alias routing: #inscriptions[/<sub>|/<lion>] and
   #ordinals/<sub> land on KATORDINALS with the right sub-panel. */
if (!html.includes('var koSub=null')) {
  html = html.replace(
    'var kmSub=null;if(id==="command"||id==="armory"){kmSub=id;id="kingdom";}if(id==="kingdom"&&lionPart)kmSub=lionPart;',
    'var kmSub=null;if(id==="command"||id==="armory"){kmSub=id;id="kingdom";}if(id==="kingdom"&&lionPart)kmSub=lionPart;' +
    'var koSub=null;var koSubs=["market","indexer","create","lookup"];' +
    'if(id==="inscriptions"){id="ordinals";koSub=koSubs.indexOf(lionPart)>=0?lionPart:"indexer";}' +
    'if(id==="ordinals"&&lionPart&&koSubs.indexOf(lionPart)>=0)koSub=lionPart;');
  html = html.replace(
    'history.replaceState(null,"","#"+id+(kmSub?"/"+kmSub:""));if(kmSub&&window.__katKingdomSub)window.__katKingdomSub(kmSub);',
    'history.replaceState(null,"","#"+id+((kmSub||koSub)?"/"+(kmSub||koSub):""));if(kmSub&&window.__katKingdomSub)window.__katKingdomSub(kmSub);if(koSub&&window.__katKoSub)window.__katKoSub(koSub);');
  html = html.replace(
    'if((id==="marketplace"||id==="inscriptions")&&lionPart&&window.__highlightLion)window.__highlightLion(id,lionPart);',
    'if((id==="marketplace"||id==="ordinals")&&lionPart&&window.__highlightLion)window.__highlightLion(id,lionPart);');
  html = html.replace('/^#(marketplace|inscriptions)\\/([a-z]+)$/',
    '/^#(marketplace|ordinals|inscriptions)\\/([a-z]+)$/');
  if (!html.includes('var koSub=null'))
    throw new Error('ko merge: select() alias anchor not found');
}
const koJs = `(function(){"use strict";
var subs=["market","indexer","create","lookup"];
/* Bug fix (DeWayn 2026-12-24 21:25, KATORDINALS Indexer missing):
   #ko-view-indexer is NESTED inside #ko-view-market in shipped
   markup (unclosed mk divs), so hiding Market hid Indexer too —
   same class as KATRUNES sfUnnest. Move every ko view to a direct
   child of #panel-ordinals before any toggle, every tap. */
function koUnnest(){var p=document.getElementById("panel-ordinals");
 if(!p)return;subs.forEach(function(n){
  var v=document.getElementById("ko-view-"+n);
  if(v&&v.parentNode!==p)p.appendChild(v);});}
function show(name){
 koUnnest();
 if(subs.indexOf(name)<0)name="market";
 subs.forEach(function(n){
  var p=document.getElementById("ko-view-"+n);
  if(p)p.hidden=n!==name;});
 document.querySelectorAll("[data-koview]").forEach(function(b){
  var on=b.getAttribute("data-koview")===name;
  b.classList.toggle("on",on);
  b.setAttribute("aria-selected",on?"true":"false");});
 window.__katKoSubCurrent=name;
 var panel=document.getElementById("panel-ordinals");
 if(panel&&!panel.hidden&&history.replaceState)
  history.replaceState(null,"","#ordinals/"+name);
}
var koWired=false;
function koWire(){if(koWired)return;
 var btns=document.querySelectorAll("[data-koview],[data-ko-goto]");
 if(!btns.length)return;koWired=true;koUnnest();
 btns.forEach(function(b){b.addEventListener("click",function(){
  show(b.getAttribute("data-koview")||b.getAttribute("data-ko-goto"));});});}
koWire();
if(document.readyState==="loading")
 document.addEventListener("DOMContentLoaded",koWire);
window.__katKoSub=show;
/* Market banner + stats: real gateway listings with real previews
   (previewUrl/contentType), floor/count from live data only. */
function gw(){try{var g=(typeof KAT_GATEWAY!=="undefined"&&KAT_GATEWAY)||"https://gateway.8ie8ieengine.xyz";
 var u=new URL(g);return u.protocol==="https:"?u.origin:null;}catch(e){return null;}}
function el(tag,cls,text){var e=document.createElement(tag);
 if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function fmtKat(sat){return (sat/1e8).toLocaleString(undefined,
 {minimumFractionDigits:0,maximumFractionDigits:8})+" KAT";}
function renderMarket(){
 var banner=document.getElementById("ko-banner");
 var stats=document.getElementById("ko-stats");
 var origin=gw();if(!banner||!origin)return;
 fetch(origin+"/markets/listings?status=active&limit=100",
  {credentials:"omit",referrerPolicy:"no-referrer"})
 .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
 .then(function(d){
  var list=(d&&d.listings)||[];
  var insc=list.filter(function(l){
   return /^[0-9a-f]{64}i\\d+$/.test(String(l.assetId||""));});
  banner.textContent="";
  if(!insc.length){
   banner.appendChild(el("div","mk-empty",
    "No inscription listings live right now — honest empty. List one from Marketplace."));}
  insc.slice(0,10).forEach(function(l){
   var tile=el("button","ko-tile");tile.type="button";
   var art=el("span","ko-art");
   var pv=l.previewUrl?(l.previewUrl.charAt(0)==="/"?
     origin+l.previewUrl:l.previewUrl):origin+"/preview/"+l.assetId;
   var cu=l.contentUrl?(l.contentUrl.charAt(0)==="/"?
     origin+l.contentUrl:l.contentUrl):origin+"/content/"+l.assetId;
   var thumb=window.__katPreview?window.__katPreview.node(
    {ct:l.contentType||"",url:cu,preview:pv,thumb:true,
     name:"Inscription "+String(l.assetId).slice(0,10)}):null;
   if(thumb)art.appendChild(thumb);
   else art.appendChild(el("span","ix-glyph","\\u25c9"));
   tile.appendChild(art);
   tile.appendChild(el("span","ko-tname",
    "#"+(l.number!=null?l.number:String(l.assetId).slice(0,8)+"\\u2026")));
   tile.appendChild(el("span","ko-tsub",
    (typeof l.priceSat==="number"?fmtKat(l.priceSat):"price UNKNOWN")+
    (l.contentType?" \\u00b7 "+String(l.contentType).split(";")[0]:"")));
   tile.addEventListener("click",function(){
    location.hash="#ordinals/detail/"+l.assetId;});
   banner.appendChild(tile);});
  if(stats){
   stats.textContent="";
   var prices=insc.map(function(l){return l.priceSat;})
    .filter(function(p){return typeof p==="number";});
   [["Inscription listings",String(insc.length)],
    ["Floor",prices.length?fmtKat(Math.min.apply(null,prices)):"NOT LISTED"],
    ["All active listings",String(list.length)]].forEach(function(pair){
     var s=el("div","ko-stat");s.appendChild(el("b",null,pair[1]));
     s.appendChild(el("span",null,pair[0]));stats.appendChild(s);});}
 })
 .catch(function(){
  banner.textContent="";
  banner.appendChild(el("div","mk-empty",
   "Listings UNKNOWN — gateway unreachable. Nothing invented."));
  if(stats)stats.textContent="";});
}
/* Indexer state line: count + indexer height/state from existing
   /status + /inscriptions only; latest inscription gets real
   gateway Preview/Content anchors. UNKNOWN when gateway silent. */
function koIx(){koUnnest();
 var v=document.getElementById("ko-view-indexer");if(!v)return;
 var s=document.getElementById("ko-ix-state");
 if(!s){s=el("div");s.id="ko-ix-state";s.setAttribute("aria-live","polite");
  s.style.cssText="border:1px solid #262626;border-radius:12px;background:#0d0d0d;padding:10px 12px;margin:10px 0;color:#c9cfdd";
  v.insertBefore(s,v.firstChild);}
 var o=gw();
 if(!o){s.textContent="KATORDINALS Indexer: UNKNOWN \\u2014 gateway not configured.";return;}
 function fj(u){return fetch(o+u,{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"})
  .then(function(r){return r.json();}).catch(function(){return null;});}
 Promise.all([fj("/status"),fj("/inscriptions?limit=24")]).then(function(a){
  var st=a[0],ins=a[1];
  if(!st||typeof st.height!=="number"){
   s.textContent="KATORDINALS Indexer: UNKNOWN \\u2014 gateway did not answer. Nothing invented.";return;}
  var n=ins&&typeof ins.inscriptionCount==="number"?
   ins.inscriptionCount:st.inscriptionCount;
  s.textContent="";
  s.appendChild(el("div",null,"KATORDINALS Indexer: "+
   (typeof n==="number"?n:"UNKNOWN")+" inscriptions indexed \\u00b7 indexer "+
   (st.indexerState||"UNKNOWN")+" @ "+
   (typeof st.indexerHeight==="number"?st.indexerHeight:"UNKNOWN")+
   " \\u00b7 height "+st.height+
   " \\u00b7 latest first \\u00b7 KAT testnet, mainnet not live"));
  var list=ins&&Array.isArray(ins.inscriptions)?
   ins.inscriptions.filter(function(i){
    return /^[0-9a-f]{64}i\\d+$/.test(String(i.id||""));}) :[];
  list.sort(function(x,y){return (y.number||0)-(x.number||0);});
  if(list.length){var i=list[0],p=el("div");
   p.appendChild(el("span",null,
    "Latest #"+(i.number!=null?i.number:"?")+": "));
   [["Preview","/preview/"],["Content","/content/"]]
   .forEach(function(x,k){var a2=el("a",null,x[0]);
    a2.href=o+x[1]+i.id;a2.target="_blank";
    a2.rel="noopener noreferrer";a2.style.color="#f5c04a";
    p.appendChild(a2);
    if(!k)p.appendChild(el("span",null," \\u00b7 "));});
   s.appendChild(p);}});}
renderMarket();koIx();
setInterval(function(){renderMarket();koIx();},30000);
})();`;
spliceGenerated('KATORDINALS MERGE JS',
  `<script>${stripComments(koJs).replace(/\n\s*/g,'')}</script>`, '</body>');

spliceGenerated('KATORDINALS WALLET JS', `<script>${stripComments(walletJs).replace(/\n[ \t]+/g,'\n')}</script>`, '</body>');
/* Mobile Connect fallback (DeWayn 2026-12-18: tap did nothing on
   phone). Independent of the wallet script: if a tap/click on the
   header Connect pill does not open the modal (wallet script died,
   stuck inert from boot/sheet, overlay ate the tap), force it open
   and wire Cancel + web-wallet toggle. Connected state (▾) is left
   to the wallet script's portfolio drawer. */
const connectFallbackJs = `(function(){"use strict";
function $(id){return document.getElementById(id);}
function unstick(){var boot=$("kat-boot");
 if(!boot||boot.hidden){document.querySelectorAll("header,nav.tabs,main,.bottomnav").forEach(function(el){
  try{el.inert=false;}catch(e){}el.removeAttribute("aria-hidden");});}}
function forceOpen(){var modal=$("kw-modal");if(!modal||!modal.hidden)return;
 unstick();modal.hidden=false;
 var st=$("kw-modal-status");
 if(st&&!st.textContent)st.textContent="Choose how to connect — built-in web wallet works on mobile. Testnet only.";
 wireFallback();}
function reveal(id){var box=$(id);if(!box)return;box.hidden=false;
 try{box.scrollIntoView({block:"nearest",behavior:"smooth"});}
 catch(e){try{box.scrollIntoView();}catch(e2){}}}
function note(m){var st=$("kw-modal-status");if(st){st.textContent=m;
 try{st.scrollIntoView({block:"nearest"});}catch(e){}}}
function wireFallback(){
 var map={web:"kw-web","web-create-start":"kw-web-create",
  "web-import-start":"kw-web-import"};
 Object.keys(map).forEach(function(k){
  var b=document.querySelector('[data-kw-choice="'+k+'"]');
  if(!b||b.__katFallback)return;b.__katFallback=true;
  b.addEventListener("click",function(){
   if(k==="web-create-start"){var i=$("kw-web-import");if(i)i.hidden=true;}
   if(k==="web-import-start"){var c=$("kw-web-create");if(c)c.hidden=true;}
   reveal("kw-web");reveal(map[k]);
   if(k==="web-create-start")setTimeout(function(){
    var ph=$("kw-web-phrase");
    if(ph&&!ph.textContent)note("Seed did not generate — open https://8ie8ieengine.xyz (no www) in a current browser, then Create again. Nothing stored.");},600);
   if(k==="web-import-start")note("Paste seed phrase or private key, set a vault password (8+), then Import.");});});
 var cancel=document.querySelector('[data-kw-choice="close"]');
 if(cancel&&!cancel.__katFallback){cancel.__katFallback=true;
  cancel.addEventListener("click",function(){var m=$("kw-modal");if(m)m.hidden=true;});}}
var lastTap=0;
function onTap(e){var btn=$("hm-connect");if(!btn)return;
 if(e.target!==btn&&!(btn.contains&&btn.contains(e.target)))return;
 if((btn.textContent||"").indexOf("\\u25be")>=0)return;
 var now=Date.now();if(now-lastTap<350)return;lastTap=now;
 unstick();setTimeout(forceOpen,60);}
document.addEventListener("click",onTap,true);
document.addEventListener("touchend",onTap,true);
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){unstick();wireFallback();});
else{unstick();wireFallback();}
window.__katConnectFallback={forceOpen:forceOpen,unstick:unstick};
})();`;
spliceGenerated('MOBILE CONNECT FALLBACK JS', `<script>${connectFallbackJs}</script>`, '</body>');
spliceGenerated('KINGDOM MINISTRY TELEMETRY JS', `<script>${stripComments(kingdomJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('ARMORY JS', `<script>${stripComments(armoryJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('RTBNXH GALLERY JS', `<script>${stripComments(galleryJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('TESTNET FAUCET', faucetHtml, '<nav class="bottomnav"');
/* More sub-menu owns #nav-more (generated TESTNET FAUCET JS below);
   retire the legacy scroll-to-tablist handler exactly once. */
html = html.replace('var more=document.getElementById("nav-more");if(more)more.addEventListener("click",toTabs);', '');
if (!html.includes('id="nav-more" aria-haspopup')) {
  html = html.replace('id="nav-more"',
    'id="nav-more" aria-haspopup="true" aria-expanded="false" aria-controls="more-menu"');
}
spliceGenerated('TESTNET FAUCET JS', `<script>${faucetJs}</script>`, '</body>');
spliceGenerated('FORGE FEE UI', forgeFeeUiHtml, '<div class="out" id="fg-out"');
spliceGenerated('FORGE SIGNING JS', `<script>${stripComments(forgeSigningJs).replace(/\n\s*/g,'')}</script>`, '</body>');
const forgeCompressJs = readFileSync(join(root, 'src', 'forge-compress.js'), 'utf8')
  .replace(/^export /gm, '');
spliceGenerated('FORGE COMPRESS JS', `<script>${stripComments(forgeCompressJs).replace(/\n\s*/g,'')}</script>`, '</body>');
const forgeOrderJs = readFileSync(join(root, 'src', 'forge-order-ui.js'), 'utf8')
  .replace(/^export /gm, '');
spliceGenerated('FORGE ORDER UI JS', `<script>${stripComments(forgeOrderJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('KAT DOMAINS JS', `<script>${stripComments(domainsJs).replace(/\n\s*/g,'')}</script>`, '</body>');
const explorerBxHtml = `<div class="bx" id="bx-app"><div class="bx-nav"><button type="button" data-bx-view="home" class="on">Home</button><button type="button" data-bx-view="blocks">Blocks</button><button type="button" data-bx-view="txs">Transactions</button><button type="button" data-bx-view="broadcast">Broadcast</button><form class="bx-search" id="bx-search"><input id="bx-q" autocomplete="off" placeholder="Search height, txid, address, inscription id" aria-label="Search the KAT testnet chain"><button type="submit">Search</button></form></div><section id="bx-home"><div class="bx-head"><div class="bx-coin"><span class="bx-logo">K</span><div><b style="font-size:20px">Killah Audio Tools (KAT)</b><div class="bx-sub2">KAT testnet explorer — live gateway data or UNKNOWN, never invented. Testnet coins have no value.</div></div></div><div class="bx-stats"><div class="bx-stat"><small>HEIGHT</small><b id="bx-h">UNKNOWN</b></div><div class="bx-stat"><small>PEERS</small><b id="bx-peers">UNKNOWN</b></div><div class="bx-stat"><small>MEMPOOL</small><b id="bx-mempool">UNKNOWN</b></div><div class="bx-stat"><small>INSCRIPTIONS</small><b id="bx-insc">UNKNOWN</b></div></div><div class="bx-eval"><div class="bx-eval-label">KAT Evaluation (production-cost model)</div><div class="bx-eval-value" id="bx-eval-value">EVALUATION UNAVAILABLE — live chain data required</div><div class="bx-eval-sub">Production-cost floor — NOT A MARKET PRICE. KAT is not listed on any exchange. Testnet coins have no value.</div><div class="bx-eval-sub" id="bx-eval-ref">Display reference: $0.01 per KAT — reference evaluation, not a market price · KAT is NOT LISTED</div><details class="bx-how"><summary>How is this calculated?</summary><p><b>Layer 1 — Production floor.</b> Implied USD per KAT = cost to mine one block / block reward. Formula: network hashrate x avg block seconds / 60 hashes-per-joule reference efficiency / 3,600,000 J per kWh x $0.10 per kWh / 12.375 KAT reward. Assumptions on the table: RandomX reference rig efficiency 60 hashes per joule, electricity $0.10/kWh. Live inputs: hashrate <b id="bx-ev-hashrate">UNKNOWN</b>, difficulty <b id="bx-ev-difficulty">UNKNOWN</b>, avg block time <b id="bx-ev-blocktime">UNKNOWN</b>, reward 12.375 KAT.</p><table aria-label="Production cost scenarios"><tbody id="bx-ev-scenarios"></tbody></table><p>Scenario rows use the live average block time at reference network hashrates (1 MH/s, 10 MH/s, 100 MH/s, 1 GH/s).</p><p><b>Layer 2 — Utility demand.</b> KAT is spent inside the ecosystem: FORGE inscribe 0.05 KAT/KB + network, etch 0.001 KAT flat + network; markets take a 1.5% fee in KAT; .kat domains and domain websites cost 8 KAT; KATLAS has 100,000,000 Plots at a 1 KAT claim fee each against a ~21M lifetime supply. Live counts from the gateway: inscriptions <b id="bx-ev-insc">UNKNOWN</b>, market trades <b id="bx-ev-trades">UNKNOWN</b>, active listings <b id="bx-ev-listings">UNKNOWN</b>, KATLAS <b id="bx-ev-katlas">UNKNOWN</b>. No volumes are invented — counts shown only where the gateway provides them.</p><p><b>Layer 3 — Scarcity.</b> Max supply 20,999,987.541 KAT. Block reward 12.375 KAT, halving every 840,000 blocks. Premine 210,000 KAT locked, released 120 x 1,750 KAT monthly over 10 years.</p><p>Mainnet reference evaluation: $0.05 floor / $0.10-$0.25 utility-adjusted scenario range. Scenarios, not a price, not a promise.</p></details></div></div><div class="bx-cols"><div class="bx-card"><div class="bx-card-h">Latest Blocks</div><div id="bx-latest-blocks"><div class="bx-dim">Loading…</div></div><button type="button" class="bx-btn" data-bx-goto="blocks">View All Blocks</button></div><div class="bx-card"><div class="bx-card-h">Latest Transactions</div><div id="bx-latest-txs"><div class="bx-dim">Loading…</div></div><button type="button" class="bx-btn" data-bx-goto="txs">View All Transactions</button></div></div></section><section id="bx-blocks" hidden><h3 style="margin:4px 0">Blocks History</h3><div class="bx-dim" id="bx-blocks-count"></div><div class="bx-scroll"><table class="bx-table"><thead><tr><th>Number</th><th>Hash</th><th>Mined At</th><th>Mined In</th><th>Tx Count</th><th>Size</th><th>Nonce</th><th>Confirmations</th></tr></thead><tbody id="bx-blocks-body"></tbody></table></div><button type="button" class="bx-btn" id="bx-blocks-more">Load more</button><div class="out" id="bx-blocks-out" aria-live="polite">Blocks idle.</div></section><section id="bx-txs" hidden><h3 style="margin:4px 0">Transactions History</h3><div class="bx-scroll"><table class="bx-table"><thead><tr><th>Tx Hash</th><th>Block</th><th>Input Count</th><th>Output Count</th><th>Output (KAT)</th></tr></thead><tbody id="bx-txs-body"></tbody></table></div><button type="button" class="bx-btn" id="bx-txs-more">Load more</button><div class="out" id="bx-txs-out" aria-live="polite">Transactions idle.</div></section><section id="bx-broadcast" hidden><h3 style="margin:4px 0">Broadcast Transaction</h3><p class="bx-dim">Paste a signed raw transaction hex. It is relayed by the testnet gateway (testnet only) — the gateway never signs and holds no keys.</p><textarea id="bx-hex" placeholder="Raw transaction hex" aria-label="Raw transaction hex"></textarea><br><button type="button" class="bx-btn" id="bx-send">Broadcast</button><div class="out" id="bx-broadcast-out" aria-live="polite">Broadcast idle — nothing sent yet.</div></section><section id="bx-detail" hidden><button type="button" class="bx-btn" id="bx-back">&larr; Back</button><h3 id="bx-detail-title" style="margin:10px 0 4px">Detail</h3><div id="bx-detail-body">Loading…</div></section></div>`;
const katlasUiJs = readFileSync(join(root, 'src', 'katlas-ui.js'), 'utf8');
spliceGenerated('EXPLORER BX', explorerBxHtml, '<div class="ex">');
const katEvalJs = readFileSync(join(root, 'src', 'kat-evaluation.js'), 'utf8')
  .replace(/^export /gm, '');
spliceGenerated('KAT EVAL JS', `<script>${stripComments(katEvalJs).replace(/\n\s*/g,'')}</script>`, '</body>');
const explorerUiJs = readFileSync(join(root, 'src', 'explorer-ui.js'), 'utf8');
spliceGenerated('EXPLORER UI JS', `<script>${stripComments(explorerUiJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('KATLAS JS', `<script>${stripComments(katlasUiJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('DOWNLOADS', downloadsHtml, '<nav class="bottomnav"');
spliceGenerated('DOWNLOADS JS', `<script>${stripComments(downloadsJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('MULTICHAIN INVENTORY', inventoryHtml, '<nav class="bottomnav"');
spliceGenerated('MULTICHAIN INVENTORY JS', `<script>${stripComments(inventoryJs).replace(/\n\s*/g,'')}</script>`, '</body>');
spliceGenerated('KAT WALLET DRAWER', drawerHtml, '<nav class="bottomnav"');
spliceGenerated('KAT WALLET DRAWER JS', `<script>${stripComments(drawerJs).replace(/\n\s*/g,'')}</script>`, '</body>');
/* Gateway failover/cross-check layer (2026-12-29): external file,
   self-injects badge, installs broadcast guard.
   KAT-2026-069: root CSP script-src was 'unsafe-inline' only —
   no 'self' — so the browser blocked this same-origin script and
   the badge/guard never ran live. Normalize script-src to
   'self' 'unsafe-inline' (inline portal scripts still need
   unsafe-inline; no other origin is added) and fail the build
   if that ever regresses. Cache-bust query forces phones past
   any cached pre-fix HTML/JS pairing. */
html = html.replace("script-src 'unsafe-inline';",
  "script-src 'self' 'unsafe-inline';");
if (!html.includes("script-src 'self' 'unsafe-inline';")) {
  throw new Error('root CSP script-src must be \'self\' \'unsafe-inline\' ' +
    '(KAT-2026-069: without self, gateway-failover.js is blocked)');
}
spliceGenerated('GATEWAY FAILOVER JS',
  '<script src="gateway-failover.js?v=2026-12-29-069"></script>', '</body>');
/* Declutter tab registration (Ivan 2026-12-24): Command + Armory
   top tabs removed (sub-tabs inside Kingdom); Kingdom/Gallery/
   Domains ensured exactly once. Idempotent. */
html = html.split('["command","Command"],').join('')
           .split('["armory","Armory"],').join('');
if (!html.includes('["kingdom","Kingdom"]')) {
  if (!html.includes('["marketplace","Marketplace"]]') &&
      !html.includes('["marketplace","Marketplace"],')) {
    throw new Error('TABS table anchor not found for kingdom tab');
  }
  html = html.replace('["marketplace","Marketplace"]]',
    '["marketplace","Marketplace"],["kingdom","Kingdom"]]');
}
if (!html.includes('["gallery","Gallery"]')) {
  html = html.replace('["kingdom","Kingdom"]]',
    '["kingdom","Kingdom"],["gallery","Gallery"]]');
}
if (!html.includes('["domains","Domains"]')) {
  html = html.replace('["gallery","Gallery"]]',
    '["gallery","Gallery"],["domains","Domains"]]');
}
if (!html.includes('["katlas","KATLAS"]')) {
  html = html.replace('["domains","Domains"]]',
    '["domains","Domains"],["katlas","KATLAS"]]');
}
/* Hash/data-goto aliases: #command, #armory, #kingdom/<sub> route to
   Kingdom with the right sub-panel. Idempotent string patches. */
if (!html.includes('var kmSub=null')) {
  html = html.replace(
    'if(id&&id.indexOf("/")>0){var pp=id.split("/");id=pp[0];lionPart=pp[1];}',
    'if(id&&id.indexOf("/")>0){var pp=id.split("/");id=pp[0];lionPart=pp[1];}' +
    'var kmSub=null;if(id==="command"||id==="armory"){kmSub=id;id="kingdom";}' +
    'if(id==="kingdom"&&lionPart)kmSub=lionPart;');
  html = html.replace(
    'if(focusHash&&location.hash!=="#"+id)history.replaceState(null,"","#"+id);',
    'if(focusHash&&location.hash!=="#"+id+(kmSub?"/"+kmSub:""))' +
    'history.replaceState(null,"","#"+id+(kmSub?"/"+kmSub:""));' +
    'if(kmSub&&window.__katKingdomSub)window.__katKingdomSub(kmSub);');
  if (!html.includes('var kmSub=null'))
    throw new Error('declutter: select() alias anchor not found');
}
/* P7 Kingdom move (DeWayn 2026-12-26): Guardians top tab removed.
   #guardians[/<lion>] and data-goto="guardians" alias to
   Kingdom > Guardians with lion focus preserved; #kingdom/guardians
   selects the sub-panel directly (existing kingdom/<sub> rule).
   Idempotent string patches, same style as the declutter above. */
html = html.split('["guardians","Guardians"],').join('');
if (!html.includes('id==="guardians"){kmSub="guardians"')) {
  html = html.replace(
    'var kmSub=null;if(id==="command"||id==="armory"){kmSub=id;id="kingdom";}if(id==="kingdom"&&lionPart)kmSub=lionPart;',
    'var kmSub=null;if(id==="command"||id==="armory"){kmSub=id;id="kingdom";}if(id==="guardians"){kmSub="guardians";id="kingdom";}if(id==="kingdom"&&lionPart&&!kmSub)kmSub=lionPart;');
  html = html.replace(
    'if(id==="guardians"&&lionPart&&window.__selectLion)window.__selectLion(lionPart,true);',
    'if(kmSub==="guardians"&&lionPart&&lionPart!=="guardians"&&window.__selectLion)window.__selectLion(lionPart,true);');
  if (!html.includes('id==="guardians"){kmSub="guardians"'))
    throw new Error('kingdom move: select() guardians alias anchor not found');
  if (!html.includes('kmSub==="guardians"&&lionPart'))
    throw new Error('kingdom move: select() lion-focus anchor not found');
}
/* Katordi Kingdom move (DeWayn 2026-12-26): Katordi top tab removed.
   #katordi[/<lion>] and data-goto="katordi" alias to
   Kingdom > Katordi; #kingdom/katordi selects the sub-panel
   directly (existing kingdom/<sub> rule). Same idempotent style. */
html = html.split('["katordi","Katordi"],').join('');
if (!html.includes('id==="katordi"){kmSub="katordi"')) {
  html = html.replace(
    'if(id==="guardians"){kmSub="guardians";id="kingdom";}if(id==="kingdom"&&lionPart&&!kmSub)kmSub=lionPart;',
    'if(id==="guardians"){kmSub="guardians";id="kingdom";}if(id==="katordi"){kmSub="katordi";id="kingdom";}if(id==="kingdom"&&lionPart&&!kmSub)kmSub=lionPart;');
  if (!html.includes('id==="katordi"){kmSub="katordi"'))
    throw new Error('kingdom move: select() katordi alias anchor not found');
}
/* Gallery -> More move (DeWayn 2026-12-26): Gallery top tab
   removed; the More menu entry (data-more-nav="gallery", already
   in moreNav) opens the full existing Gallery panel via
   select("gallery") — panel content + handlers byte-preserved.
   #gallery hashes/deep links and data-goto="gallery" buttons
   route through the same select() alias: gallery becomes a
   virtual tab (no tab button; select() shows panel-gallery and
   hides every real panel, and hides it again on any other
   select). Idempotent string patches, same style as above. */
html = html.split('["gallery","Gallery"],').join('');
if (!html.includes('id!=="gallery")')) {
  html = html.replace(
    'if(!tabEls[id])id="overview";',
    'if(!tabEls[id]&&id!=="gallery")id="overview";');
  html = html.replace(
    'document.getElementById("panel-"+t[0]).hidden=!on;',
    'document.getElementById("panel-"+t[0]).hidden=!on;' +
    'var gp=document.getElementById("panel-gallery");if(gp)gp.hidden=id!=="gallery";');
  html = html.replace(
    'tabEls[id].scrollIntoView({block:"nearest",inline:"nearest"});',
    'if(tabEls[id])tabEls[id].scrollIntoView({block:"nearest",inline:"nearest"});');
  if (!html.includes('id!=="gallery")'))
    throw new Error('gallery move: select() alias anchor not found');
  if (!html.includes('gp.hidden=id!=="gallery"'))
    throw new Error('gallery move: select() panel anchor not found');
}

/* Frames: only the exact gateway origin, only for sandboxed
   (allow-scripts, no allow-same-origin) inscription HTML previews;
   rewired to the KAT_GATEWAY origin below, 'none' if unset. */
html = html.replace("frame-src 'self' about:;", "frame-src 'none';")
           .replace("frame-src 'self';", "frame-src 'none';");
/* Security hardening (audit 2026-12-12), generated so rebuilds keep it:
   CSP object/form lockdown; gateway fetch rejects private hosts and
   sends no credentials/referrer (operator-configured HTTPS only). */
/* Tight connect-src (approved blueprint): 'self' only. No relay is
   configured, so no external origin is allowlisted; an operator
   gateway on another origin fails closed until its exact relay
   origin is added here deliberately. Never https: wholesale. */
html = html.replace("connect-src 'self' https:; base-uri 'none'",
                    "connect-src 'self' http://127.0.0.1:17331; worker-src blob:; object-src 'none'; form-action 'self'; base-uri 'none'");
html = html.replace("connect-src 'self' https:; worker-src blob:; object-src 'none'",
                    "connect-src 'self' http://127.0.0.1:17331; worker-src blob:; object-src 'none'");
if (!html.includes("worker-src blob:"))
  html = html.replace("connect-src 'self'; object-src 'none'",
                      "connect-src 'self' http://127.0.0.1:17331; worker-src blob:; object-src 'none'");
html = html.split('if(u.protocol==="https:"){').join(
  'if(u.protocol==="https:"&&!/^(localhost|127\\.|10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|\\[?::1)/.test(u.hostname)){');
html = html.split('{signal:AbortSignal.timeout(8000)}').join(
  '{signal:AbortSignal.timeout(8000),credentials:"omit",referrerPolicy:"no-referrer"}');


/* Gateway CSP: connect-src follows KAT_GATEWAY exactly. Setting
   var KAT_GATEWAY="https://<tunnel-host>"; in index.html and
   rebuilding allowlists that one exact origin (never https:
   wholesale); null/invalid/private restores connect-src 'self';.
   Without this the browser would CSP-block every gateway fetch. */
{
  const gm = html.match(/var KAT_GATEWAY=(null|"(https:\/\/[^"]+)");/);
  let gwOrigin = null;
  if (gm && gm[2]) {
    try {
      const gu = new URL(gm[2]);
      if (gu.protocol === 'https:' && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/.test(gu.hostname))
        gwOrigin = gu.origin;
    } catch { gwOrigin = null; }
  }
  /* Phase B (KAT-2026-012): NEXUS gateway agreement + Phase A witness
     failover fetch gateway2/3 RAK witnesses; CSP must allowlist those
     two exact origins or the browser blocks them and agreement can
     never verify (new finding KAT-2026-046). Exact origins only. */
  const witnessOrigins = gwOrigin === 'https://gateway.8ie8ieengine.xyz'
    ? ' https://gateway2.8ie8ieengine.xyz https://gateway3.8ie8ieengine.xyz' : '';
  html = html.replace(/connect-src 'self'(?: https:\/\/[a-z0-9.-]+(?::\d+)?)*;/,
    gwOrigin ? `connect-src 'self' ${gwOrigin}${witnessOrigins};` : "connect-src 'self';");
  /* Inscription image tiles load from that same exact gateway
     origin only; null/invalid gateway restores 'self' data:. */
  html = html.replace(/img-src 'self' data:(?: blob:)?(?: https:\/\/[a-z0-9.-]+(?::\d+)?)?;/,
    gwOrigin ? `img-src 'self' data: blob: ${gwOrigin};` : "img-src 'self' data: blob:;");
  html = html.replace(/media-src 'self'(?: https:\/\/[a-z0-9.-]+(?::\d+)?)?; ?/,
    gwOrigin ? `media-src 'self' ${gwOrigin}; ` : "media-src 'self'; ");
  if (!html.includes('media-src'))
    html = html.replace("frame-src 'none';",
      `frame-src 'none'; media-src 'self'${gwOrigin ? ' ' + gwOrigin : ''};`);
  /* 'self' permits about:srcdoc exact-byte domain previews; those frames are
     sandboxed allow-scripts only (opaque origin, no allow-same-origin). */
  html = html.replace(/frame-src (?:'none'|'self'(?: blob:)?(?: https:\/\/[a-z0-9.-]+(?::\d+)?)?|blob:(?: https:\/\/[a-z0-9.-]+(?::\d+)?)?|https:\/\/[a-z0-9.-]+(?::\d+)?);/,
    gwOrigin ? `frame-src 'self' blob: ${gwOrigin};` : "frame-src 'self';");
}
/* Stale-copy guard: with a gateway configured, hand-written
   "gateway not deployed" copy is false and must not ship. The
   dated regtest proof cubes stay labeled as proof; only the
   deployment claim changes. Null gateway keeps honest wording. */
if (html.includes('var KAT_GATEWAY="https://')) {
  html = html.split('Public gateway not deployed yet — lookups return honest UNKNOWN, never invented data.')
    .join('Read-only testnet gateway connected — lookups return live chain data or honest UNKNOWN, never invented data.');
  html = html.split('Data source: dated regtest proof 2026-12-12 — not a live feed. Public gateway not deployed yet.')
    .join('Data source: cubes are the dated regtest proof 2026-12-12; live mempool depth + lookup come from the connected read-only testnet gateway.');
  html = html.split('<div class="mp-net">KAT · REGTEST PROOF</div>')
    .join('<div class="mp-net">KAT · TESTNET</div>');
}

/* FORGE etch/mint live copy + fields (2026-12-17): hand-written
   panel predates the runestone workflow; generated replaces keep
   labels honest on every rebuild (idempotent — anchors vanish
   after first build). */
html = html
  .replace('gateway broadcasts the commit/reveal funding tx',
    'gateway broadcasts')
  .replace('Inscription reveal and rune etch/mint are NOT IMPLEMENTED yet — no inscription/KatRune is created by this tx.',
    'Inscription commit/reveal and rune etch/mint are live on testnet. Etch is single-tx (no name-commitment tx): the name is only yours once the etch confirms and the indexer reads it back. Mint checks the open mint window + terms via the gateway before any wallet request.')
  .replace('inscribe commit/reveal funding → wallet approval',
    'inscribe commit/reveal + rune etch/mint → wallet approval')
  .replace('Inscription reveal and rune etch/mint are NOT IMPLEMENTED yet. Keys never enter this page.',
    'Etch is single-tx on testnet (name yours only once confirmed + indexer read-back); mint verifies the mint window first. Keys never enter this page.')
  .replace('Phase: <strong style="color:#f5a623">UNKNOWN on KAT</strong> — name-length phases are a Bitcoin Runes rule; KAT phase rules are not verified here, so no countdown is invented.',
    'Mint lookup: enter a rune id (block:tx) or name — the gateway indexer returns its terms and whether the mint window is open before any wallet request. Closed/unknown runes refuse; nothing is signed.')
  .replace('Progress will be shown here once a KatRune (Ticker) name is entered below and a gateway is connected.',
    'Fee: network fee only (exact vsize x rate) + 330 Katoshi postage to yourself. No service fee.')
  .replace('Phase: <strong style="color:#f5a623">UNKNOWN on KAT</strong> — no invented charset countdown.',
    'Single-tx etch on KAT testnet (no name-commitment tx): first confirmed etch of a name wins; the name is only yours once confirmed and read back by the indexer. Fee: 0.001 KAT flat + network + 330 Katoshi postage.')
  .replace('<input type="number" name="premine" min="0" value="0" placeholder="the premine amount" data-supply>',
    '<input type="text" inputmode="numeric" name="premine" value="0" placeholder="the premine amount (decimal)" data-supply>')
  .replace('<input type="number" name="amount" min="0" value="0" data-supply>',
    '<input type="text" inputmode="numeric" name="amount" value="" placeholder="per mint (decimal)" data-supply>')
  .replace('<input type="number" name="cap" min="0" value="0" data-supply>',
    '<input type="text" inputmode="numeric" name="cap" value="" placeholder="max mints (decimal)" data-supply>');
html = html.split('<span>Logo Text panel</span>').join('<span>Logo text / SVG markup</span>')
  .split('<span>Logo File panel (image, max 65,536 bytes)</span>')
  .join('<span>Logo file (image/SVG, max 65,536 bytes)</span>');
if (!html.includes('id="fg-logo-text"')) {
  const logoRow = '<div class="fg-row"><span>With Logo</span>';
  if (!html.includes(logoRow)) throw new Error('etch With Logo row anchor missing');
  const logoPanels =
    '<label class="fg-field"><span>Logo text / SVG markup</span><textarea id="fg-logo-text" name="logoText" maxlength="60000" placeholder="logo text / SVG markup (used when With Logo = Text)" aria-label="KatRune logo text"></textarea></label>' +
    '<label class="fg-field"><span>Logo file (image/SVG, max 65,536 bytes)</span><input id="fg-logo-file" type="file" name="logoFile" accept="image/*,.svg"></label>' +
     '<p class="fg-help">Logo payload cap 65,536 bytes (KAT 65 KB moat). After the etch confirms, FORGE inscribes your logo declaration in the same flow (text: JSON inscription; file: tag-5 metadata inscription with the built-in web wallet, or file + JSON declaration with the extension), each step approved by you and paying the normal inscribe fee 0.05 KAT/KB + network. The gateway then links the logo to the rune in lists, detail, portfolio and balances. Nothing extra is signed silently.</p>';
  const rowEnd = html.indexOf('</div>', html.indexOf(logoRow));
  html = html.slice(0, rowEnd + 6) + logoPanels + html.slice(rowEnd + 6);
}
if (!html.includes('name="divisibility"')) {
  const mintableRow = '<div class="fg-row"><span>Mintable</span>';
  if (!html.includes(mintableRow)) throw new Error('etch form anchor missing');
  html = html.replace(mintableRow,
    '<div class="fg-grid2"><label class="fg-field"><span>Divisibility (0-38)</span><input type="number" name="divisibility" min="0" max="38" value="0"></label>' +
    '<label class="fg-field"><span>Offset start (blocks after etch, optional)</span><input type="text" inputmode="numeric" name="offsetStart" value="" placeholder="0"></label></div>' +
    '<div class="fg-grid2"><label class="fg-field"><span>Offset end (blocks after etch, optional)</span><input type="text" inputmode="numeric" name="offsetEnd" value="" placeholder="open"></label></div>' +
    mintableRow);
}

/* Lion icons: tag every .lion-face with its Guardian's icon variable
   (matched on the metadata body/glow pair, idempotent). Buttons,
   data-lion routing, aria labels and glow colors are unchanged. */
for (const l of lions) {
  html = html.split(
    `class="lion-face" style="--lion:${l.body};--glow:${l.glow}"`).join(
    `class="lion-face" style="--lion-icon:var(--lion-icon-${l.id});--lion:${l.body};--glow:${l.glow}"`);
}
/* Markets live 2026-12-18: remove stale unavailable/royalty copy.
   Only fee is 1.5% buyer side; no royalties are charged. */
html = html.replace('Fees approved on regtest: 1.5% buyer side, listing free, creator royalties 0–10% (default 5%).',
  'Live on KAT testnet: seller sets the price, buyer pays price + 1.5% marketplace fee, listing/delisting free.');
html = html.replace('Import your collection directly from KAT Marketplace — UNAVAILABLE until the marketplace API is deployed.',
  'Import your collection from live KAT testnet Marketplace listings.');
html = html.replace('<div class="card"><h3>Creator royalties</h3><p>0–10%, default 5% (regtest-approved fee schedule).</p></div>', '');
html = html.replace('Functional pieces, creator royalties, honest listings.',
  'Functional pieces, seller-set prices, honest listings.');
html = html.replace(
  'The Five Lions — placeholder art in metadata colors; final 3D models by DeWayn (model: pending).',
  'The Five Lions — fierce generated icons in metadata colors; final 3D models by DeWayn (model: pending).');

/* KAT Markets UI (2026-12-18): live testnet listings from gateway
   /markets/listings inside the Marketplace panel; list/buy/cancel
   via window.cat signMarketPsbt (wallet packet v4 dummy-template,
   reconciled with gateway src/markets.js same day).
   Source: src/markets-ui.js, embedded verbatim. Idempotent:
   prior generated blocks are stripped and re-inserted so a
   markets-ui.js change always reaches the built portal. */
html = html.replace(/<!-- BEGIN GENERATED KAT MARKETS —[\s\S]*?<!-- END GENERATED KAT MARKETS -->/, '');
html = html.replace(/<!-- BEGIN GENERATED KAT MARKETS JS[\s\S]*?<!-- END GENERATED KAT MARKETS JS -->/, '');
if (!html.includes('id="kmkt"')) {
  const marketsUiJs = readFileSync(join(root, 'src', 'markets-ui.js'), 'utf8');
  const marketsSection = '<!-- BEGIN GENERATED KAT MARKETS — via tools/build-website.mjs; do not hand-edit -->' +
  '<style>.kmkt{border:1px solid #2b3347;border-radius:14px;padding:14px;margin:14px 0}.kmkt h3{margin:0 0 6px}.kmkt-card{border:1px solid #262626;border-radius:12px;padding:12px;margin:10px 0;overflow-wrap:anywhere}.kmkt-lines{margin:6px 0;line-height:1.5}.kmkt-row{display:flex;gap:8px;flex-wrap:wrap}.kmkt-row .btn,.kmkt .btn{min-height:44px}.kmkt label{display:block;margin:10px 0 4px}.kmkt input,.kmkt select{width:100%;box-sizing:border-box;min-height:44px;font-size:16px;padding:8px;border-radius:8px}.kmkt-art{position:relative;aspect-ratio:1;max-height:340px;background:#000;border-radius:10px;overflow:hidden;display:grid;place-items:center;color:#a3a3a3;margin-bottom:10px}.kmkt-art>*{width:100%;height:100%}.kmkt-chips{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0;position:sticky;top:0;z-index:6;background:#0b0f16;padding:8px 0}.kmkt-chips .btn[aria-pressed="true"]{outline:2px solid #10b981}.kmkt-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;margin:8px 0}.kmkt-cards .kmkt-card{margin:0;display:flex;flex-direction:column}.kmkt-cards .kmkt-row{margin-top:auto}.kmkt-meta{color:#a3a3a3;font-size:12px}.kmkt-badge{position:absolute;top:8px;left:8px;width:auto!important;height:auto!important;background:#f4c542;color:#141005;font:800 11px system-ui;padding:3px 8px;border-radius:999px;z-index:2}.kmkt-count{color:#a3a3a3;font-size:13px;margin:6px 0}.kmkt-more{width:100%;margin:10px 0}.kmkt-group{margin:16px 0 4px;font-size:15px}.kmkt-explain{font-size:12px;color:#a3a3a3;line-height:1.5}.kmkt-card-out{margin:8px 0 0;font-size:13px;line-height:1.5;color:#e8ecf4;border-left:3px solid #f4c542;padding:2px 0 2px 8px;overflow-wrap:anywhere}.kmkt-card-out:empty{display:none}.kmkt-grid{display:grid;grid-template-columns:1fr;gap:4px}@media(min-width:640px){.kmkt-grid{grid-template-columns:1fr 1fr}}.kmkt-num{font-size:21px;line-height:1.25}.kmkt-plotbar{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:2px 0 10px}.kmkt-pchips{display:flex;gap:8px;flex-wrap:wrap}.kmkt-pchips .btn[aria-pressed="true"]{outline:2px solid #f4c542}.kmkt-sortwrap{display:flex;gap:6px;align-items:center;color:#a3a3a3;font-size:13px;margin:0}.kmkt-sort{min-height:44px;font-size:16px;padding:8px;border-radius:8px}</style>' +
  '<div class="kmkt" id="kmkt"><h3>Markets — live listings (KAT testnet)</h3>' +
  '<p class="sub">Real listings from the testnet gateway <b>/markets/listings</b>. KAT testnet only — testnet coins have no value, mainnet not live. Marketplace fee 1.5% buyer side; listing/delisting free.</p>' +
  '<p class="sub">Listing = signed offer in orderbook (off-chain). Sale settles on-chain in one tx. Delist removes offer; to fully revoke signed offer move the UTXO.</p>' +
  '<p class="sub"><a class="btn hot" href="nft-market.html">NFT Market — full storefront</a> Every listing with big previews, search, plot rankings and the Rare KATs shelf, on its own page.</p>' +
  '<p id="kmkt-status" aria-live="polite">Loading live listings …</p>' +
  '<button type="button" class="btn" id="kmkt-refresh">Refresh listings</button>' +
  '<div id="kmkt-list"></div>' +
  '<h3 style="margin-top:18px">List my asset (testnet)</h3>' +
  '<div class="kmkt-grid"><div><label for="kmkt-type">Asset type</label><select id="kmkt-type"><option value="inscription">Inscription</option><option value="rune">KatRune</option></select></div>' +
  '<div><label for="kmkt-days">Expires in (days, 1–30)</label><input id="kmkt-days" type="number" min="1" max="30" value="7" inputmode="numeric"></div></div>' +
  '<label for="kmkt-asset">Inscription id / rune id (must be owned by your connected tkat1 wallet)</label>' +
  '<input id="kmkt-asset" type="text" autocomplete="off" placeholder="txid i0 / rune id">' +
  '<label for="kmkt-price">Price (KAT testnet)</label>' +
  '<input id="kmkt-price" type="number" min="0" step="any" inputmode="decimal" placeholder="e.g. 10">' +
  '<p id="kmkt-preview" aria-live="polite">Price + 1.5% buyer fee breakdown appears here.</p>' +
  '<button type="button" class="btn hot" id="kmkt-list-btn">List asset (wallet approval)</button>' +
  '<p class="sub" id="kmkt-gap" aria-live="polite"></p>' +
  '<div class="out" id="kmkt-out" aria-live="polite"></div></div>' +
  '<!-- END GENERATED KAT MARKETS -->';
  const mkAnchor = '<h2 class="mk-title">KAT Marketplace</h2>';
  if (!html.includes(mkAnchor)) throw new Error('marketplace title anchor missing');
  html = html.replace(mkAnchor, mkAnchor + marketsSection);
  html = html.replace('</body>',
    '<!-- BEGIN GENERATED KAT MARKETS JS — via tools/build-website.mjs; do not hand-edit --><script>' +
    marketsUiJs + '</script><!-- END GENERATED KAT MARKETS JS --></body>');
}

/* Rare KATs entry inside the Marketplace panel (2026-12-27): a tab
   strip under the Marketplace title linking to the dedicated
   rare-sats.html page (paper-wallet pattern — index.html is at its
   size cap, so the Rare KATs explorer lives on its own page).
   Idempotent: keyed on the strip's own id. */
if (!html.includes('id="krs-tab"')) {
  const rareStrip = '<nav aria-label="Marketplace sections" style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 2px">'
    + '<a class="btn" href="#kmkt" style="min-height:44px;display:inline-flex;align-items:center">Listings</a>'
    + '<a class="btn hot" id="krs-tab" href="rare-sats.html" style="min-height:44px;display:inline-flex;align-items:center">◆ Rare KATs — every Katoshi, numbered</a></nav>';
  const mkA2 = '<h2 class="mk-title">KAT Marketplace</h2>';
  if (!html.includes(mkA2)) throw new Error('marketplace title anchor missing (rare sats strip)');
  html = html.replace(mkA2, mkA2 + rareStrip);
}

/* Live sweep transforms (2026-12-18): remove every regtest-proof /
   UNAVAILABLE / placeholder stale panel and replace with live
   gateway containers (filled by the live sweep JS below; honest
   UNKNOWN offline). Idempotent: anchors vanish after first build. */
html = html.split(' Inscribe in Forge when ready.').join('');
html = html.split('b.setAttribute("data-rune-name",n);').join('');
html = html
  .split('placeholder lions until DeWayn\'s final 3D models land (model: pending)')
    .join('generated lions until DeWayn\'s final 3D models land')
  .split('Placeholder lion — model pending').join('Generated lion — final 3D model by DeWayn pending')
  .split('Placeholder art in metadata colors — model: pending for every lion.')
    .join('Generated lion icons in metadata colors — final 3D models by DeWayn pending.')
  .split('Placeholder lions — final 3D models by DeWayn replace them later.')
    .join('Generated lions — final 3D models by DeWayn replace them later.')
  .split('Placeholder art — models pending.').join('Generated art — final 3D models pending.')
  .split('placeholder art').join('generated art')
  .split('PLACEHOLDER · MODEL PENDING').join('GENERATED ART · FINAL 3D PENDING')
  .split('model: pending').join('final 3D pending')
  .split('MODEL: PENDING').join('FINAL 3D: PENDING')
  .split('model pending').join('final 3D pending')
  /* home markets + runes live */
  .replace('<div><b>UNKNOWN</b><div class="l">Volume (no public market)</div></div>',
    '<div><b data-live-volume>UNKNOWN</b><div class="l" data-live-volume-label>Active listings (live testnet)</div></div>')
  .replace('<tbody><tr><td>1</td><td>RTBNXH•GENESIS <span class="badge">1:0</span></td><td>UNKNOWN</td></tr></tbody>',
    '<tbody><tr><td>1</td><td><span id="hm-rune-name">Loading live runes… </span><span class="badge" id="hm-rune-id">UNKNOWN</span></td><td id="hm-rune-vol">UNKNOWN</td></tr></tbody>')
  .replace('<p class="hm-src">Regtest proof 2026-12-12 · no market volume exists to report.</p>',
    '<p class="hm-src" id="hm-rune-src">Live KAT testnet rune index connecting… UNKNOWN offline.</p>')
  /* katordi fusion live */
  .replace('<div class="mono">Fusion state: LOCKED (live claim)\nReason: subsystems proven healthy on local regtest 2026-12-12, but ownership verification source is not deployed. Health alone never reads as fusion.\nVisual assembly: try it in the Inscriptions tab viewer.</div>',
    '<div class="mono" id="fusion-reason">Fusion state: UNKNOWN — connecting to live KAT testnet gateway… Health alone never reads as fusion. Visual assembly: try it in the Guardians viewer.</div>')
  /* explorer avg block live */
  .replace('<div class="ex-big"><b style="font-size:clamp(24px,6vw,36px)">UNKNOWN</b><span class="ago">(not reported by gateway)</span></div>',
    '<div class="ex-big"><b id="ex-avg-block" style="font-size:clamp(24px,6vw,36px)">UNKNOWN</b><span class="ago" id="ex-avg-block-sub">(live from gateway blocks)</span></div>')
  /* mempool live */
  .replace('Data source: cubes are the dated regtest proof 2026-12-12; live mempool depth + lookup come from the connected read-only testnet gateway.',
    'Data source: live KAT testnet gateway mempool — connecting… UNKNOWN offline.')
  .replace('<div class="fee" id="mp-cube-fee">~1.3 sat/vB avg</div><div class="range">fee range UNKNOWN</div><div class="total">0.00130321 KAT</div><div class="txs">11 transactions</div>',
    '<div class="fee" id="mp-cube-fee">UNKNOWN Katoshi/vB</div><div class="range">fee range UNKNOWN</div><div class="total">— KAT</div><div class="txs">transactions UNKNOWN</div>')
  .replace('Cube 1 aggregates the full proof mempool (11 txs · 130,321 sats · 100,957 bytes, 2026-12-12). Per-block projection needs a live gateway.',
    'Each cube is one block at the consensus ceiling: 4,000,000 weight units (4 MWU) = 1,000,000 virtual bytes (1 vMB); raw size varies with the witness discount. Projected blocks fill from the live gateway mempool in ancestor-feerate order; confirmed cubes are the latest KAT testnet blocks. Tap a cube for its transactions / block detail. UNKNOWN offline.')
  .replace('Average derived from proof totals (130,321 sats / 100,957 bytes). Priority tiers need live fee estimation — not invented.',
    'Priority tiers are live projected-block cutoff estimates from the actual mempool — UNKNOWN offline, never invented.')
  .replace('Visualization of the 11 proof transactions as equal-area squares. Per-transaction size, fee, and category were not in the proof record — categories are unclassified, colors are illustrative only.',
    'Live mempool transactions as squares, colored by fee rate (green under 2, amber 2–5, red 5+ Katoshi/vB). Filter by fee band below.')
  .replace('<b>UNKNOWN</b> <small>sat/vB</small></div><div><div class="lab">Unconfirmed</div><b id="mp-unconfirmed">11</b> <small>TXs (proof)</small>',
    '<b id="mp-min-fee">UNKNOWN</b> <small>Katoshi/vB</small></div><div><div class="lab">Unconfirmed</div><b id="mp-unconfirmed">UNKNOWN</b> <small>TXs (live)</small>')
  .replace('<div class="mp-bar"><i style="width:33%"></i></div><p class="mp-note">100,957 bytes in proof mempool · node limit UNKNOWN — bar is illustrative, not a measured ratio.</p>',
    '<div class="mp-bar"><i id="mp-mem-bar" style="width:0%"></i></div><p class="mp-note" id="mp-mem-note">Memory usage UNKNOWN — connecting to gateway…</p>')
  .replace('Single proof snapshot (11 txs, 2026-12-12). No time series is invented; the line appears when a gateway feeds real observations.',
    'Transactions per block, last 20 blocks, live from the gateway. UNKNOWN offline.')
  .replace('<div class="mp-h">RECENT REPLACEMENTS</div><div class="mp-card"><table><tr><th>TXID</th><th>New fee</th><th>Status</th></tr><tr><td class="tx" colspan="3">UNAVAILABLE — no replacement data in proof record; live feed needs gateway.</td></tr></table></div>',
    '<div class="mp-h">FEE BANDS (LIVE)</div><div class="mp-card"><div id="mp-fee-bands" aria-live="polite">UNKNOWN — connecting to gateway…</div></div>')
  .replace('<div class="mp-h">RECENT TRANSACTIONS</div><div class="mp-card"><table><tr><th>TXID</th><th>Fee</th></tr><tr><td class="tx" colspan="2">UNAVAILABLE — proof record holds totals only (11 txs · 130,321 sats, 2026-12-12). No txids presented as current.</td></tr></table></div>',
    '<div class="mp-h">RECENT MEMPOOL TRANSACTIONS (LIVE)</div><div class="mp-card"><div id="mp-recent-txs" aria-live="polite">UNKNOWN — connecting to gateway…</div></div>')
  .replace('<span id="mp-sentinel">NOMINAL on regtest proof 2026-12-12 · depth 11 within thresholds · live state UNKNOWN here — monitoring, not consensus security.</span>',
    '<span id="mp-sentinel">UNKNOWN — connecting to live gateway… telemetry; Guardian finality locked design, not yet active.</span>')
  /* ordinals / runes footers + proof record */
  .split('states are VERIFIED, UNVERIFIED, UNAVAILABLE, STALE, or CONFLICTING')
    .join('states are VERIFIED, UNVERIFIED, UNKNOWN, STALE, or CONFLICTING')
  .split('8IE8IE Engine · regtest proof 2026-12-12 · Mainnet not live.')
    .join('8IE8IE Engine · live KAT testnet · Mainnet not live.')
  .replace(/<p class="ix-note" style="margin-top:14px">Regtest proof record \(not a live testnet rune\): RTBNXH•GENESIS · 1:0 · regtest proof 2026-12-12\. <button type="button" class="detail-link" data-detail-kind="rune" data-detail-id="rtbnxh-genesis">View proof detail<\/button><\/p>/,
    '<p class="ix-note" style="margin-top:14px">Every rune above is etched live on KAT testnet and read back from the gateway indexer. Forge your KatRune (etch) in Forge — 0.001 KAT flat + network.</p>')
  .replace('Regtest proof record (not a live testnet rune): RTBNXH•GENESIS · 1:0 · regtest proof 2026-12-12.',
    'Every rune above is etched live on KAT testnet and read back from the gateway indexer.')
  /* inscriptions */
  .replace('Tier A standalone viewer build — 4,529 bytes, zero external dependencies, placeholder lions. Status panel below; operational state shown honestly as UNKNOWN without a verified gateway.',
    'Tier A standalone viewer build — 4,529 bytes, zero external dependencies, generated lions, not inscribed yet. Live inscriptions above come from the gateway indexer.')
  .replace('One inscription-ready slot per lion (metadata slot names below). NOT yet inscribed — inscription_id is null for every lion, final 3D pending, generated art.',
    'One inscription-ready slot per lion (metadata slot names below). NOT yet inscribed — inscription_id is null for every lion, final 3D pending, generated art. Inscribe in Forge when ready.')
  .split('Ownership is verified through an authoritative source or labeled UNVERIFIED / UNAVAILABLE — never assumed.')
    .join('Ownership is read from the live gateway indexer or labeled UNVERIFIED / UNKNOWN — never assumed.')
  .replace('<b>No new collections.</b><br>The Five Guardians Tier A viewer is a local build in the Inscriptions tab — not inscribed on KAT testnet yet, so it is not listed here as a collection.',
    '<b>Newest live inscriptions</b> are in the Latest Inscriptions grid below, straight from the gateway indexer. The Five Guardians Tier A viewer is not inscribed on KAT testnet yet, so it is not listed here as a collection.')
  /* forge */
  .replace('<p class="fg-help">Name availability: UNKNOWN — no public gateway. Cards are preparation shortcuts, not ownership claims.</p>',
    '<p class="fg-help" id="fg-names-note">Name availability checked live against the gateway rune index. Cards are shortcuts, not ownership claims.</p>')
  .replace('Fee: 25 KAT flat + network + 330 sat postage.',
    'Fee: 0.001 KAT flat + network + 330 Katoshi postage.')
  .replace('<p>KatRune ID: <strong style="float:right">1:0</strong></p><p>Mint Progress: <strong style="float:right">UNKNOWN</strong></p>',
    '<p id="fg-mm-rune">Latest live rune connecting… UNKNOWN offline</p>')
  .replace('<p>Inscription ID: <strong style="float:right">UNAVAILABLE</strong></p><p>Mint Progress: <strong style="float:right">UNKNOWN</strong></p>',
    '<p id="fg-mm-insc">Live inscriptions connecting… UNKNOWN offline</p>')
  /* marketplace fees + collectibles */
  .replace('Fees <span>regtest approved</span>', 'Fees <span>live on testnet</span>')
  .replace('Etch 0.001 KAT · inscribe 5 KAT · launchpad collection 50 KAT (regtest schedule; etch re-locked 2026-12-18).',
    'Etch 0.001 KAT flat · inscribe 0.05 KAT/KB · mint network fee only · plus 330 Katoshi postage. Live on KAT testnet.')
  .replace('<div class="card"><h3>AMM swap</h3><p>0.3% — 0.25% to LPs, 0.05% treasury (regtest schedule, mechanism not live).</p></div>',
    '<div class="card"><h3>Faucet</h3><p>10 KAT testnet drip · tkat1 only · 24h cooldown · caps apply. Testnet coins have no value.</p></div>')
  /* command live */
  .replace('<p>0 pending in regtest proof 2026-12-12. No approval workflow is live here.</p>',
    '<p id="pending-decisions">UNKNOWN — connecting to live gateway… Approvals happen in your wallet, never here.</p>')
  .replace(/<div class="mono" style="margin-top:16px">King view \(regtest proof 2026-12-12\):[^<]*<\/div>/,
    '<div class="mono" id="king-view" style="margin-top:16px">King view: UNKNOWN — connecting to live KAT testnet gateway…</div>')
  .split('Pre-audit, testnet/regtest only — no real money.')
    .join('Pre-audit, KAT testnet only — mainnet NO-GO, no real money.');
/* marketplace placeholder rows -> live containers */
html = html.replace(/<div class="mk-row detail-row"[^>]*data-detail-id="five-guardians-viewer"[\s\S]*?marketplace data source is not publicly deployed yet\.<\/div>/,
  '<div id="mk-live-rankings" aria-live="polite"><div class="mk-empty">Live listings connecting… UNKNOWN until the gateway answers.</div></div>');
html = html.replace(/<div class="mk-empty"[^>]*><b>Nothing newly listed\.<\/b>[\s\S]*?<\/div>/,
  '<div class="mk-empty" id="mk-live-new" aria-live="polite">Live listings connecting… UNKNOWN until the gateway answers.</div>');
html = html.split('Pagination: only one page — placeholder rows only.')
  .join('Pagination: live listings above — one page.');
/* dead buttons -> live actions */
html = html
  .replace(/data-mk-note="Apply filters:[^"]*"/g, 'data-live-action="apply"')
  .replace(/data-mk-note="Activity:[^"]*"/g, 'data-live-action="activity"')
  .replace(/data-mk-note="List[^"]*NOT_AUTHORIZED[^"]*"/g, 'data-live-action="list"')
  .replace(/data-mk-note="Name: ([a-z0-9]+) —[^"]*"/g,
    'data-live-action="name" data-rune-name="$1"')
  .replace(/data-fg-note="FORGE tracking:[^"]*"/g, 'data-live-action="tracking"')
  .replace(/data-fg-note="Order History:[^"]*"/g, 'data-live-action="orders"');
/* forge name cards get rune-name hooks */
html = html.replace(/<button class="fg-name" type="button" data-live-action="name" data-rune-name="([a-z0-9]+)"><b>([a-z0-9]+)<\/b><span>View details<\/span><\/button>/g,
  '<button class="fg-name" type="button" data-live-action="name" data-rune-name="$1"><b>$2</b><span>Checking live index…</span></button>');
/* mempool static placeholders: connecting, never UNKNOWN — live
   wiring (renderMempool + card poll + goggles) fills these in */
html = html
  .split('ETA UNKNOWN').join('ETA connecting…')
  .split('UNKNOWN sat/vB').join('connecting…')
  .split('fee range UNKNOWN').join('fee range connecting…')
  .split('transactions UNKNOWN').join('transactions connecting…')
  .split('<b>UNKNOWN %</b>').join('<b>connecting…</b>')
  .split('Previous: UNKNOWN').join('Previous: connecting…')
  .split('proof average').join('connecting…')
  .split('<span class="u">UNKNOWN</span>').join('<span class="u">connecting…</span>');
/* Katoshi display unit (Ivan 2026-12-29): 1 KAT = 100,000,000
   Katoshi, display only — internal/API field names unchanged.
   Static hand-HTML labels rename here so regeneration from an
   older index.html keeps Katoshi; anchors vanish after first
   build (idempotent). BTC views keep sat via feeUnit() above. */
html = html
  .split('UNKNOWN Katoshi/vB').join('connecting…')
  .split('<small>sat/vB</small>').join('<small>Katoshi/vB</small>')
  .split('<small>sat/tx</small>').join('<small>Katoshi/tx</small>')
  .split('(sat/vByte)').join('(Katoshi/vByte)')
  .split('inscription ID, or sat"').join('inscription ID, or Katoshi"')
  .split('Search inscription ID, sat, rune, or address')
    .join('Search inscription ID, Katoshi, rune, or address')
  .split('330 sat postage').join('330 Katoshi postage')
  .split('Economy · 1 sat/vB').join('Economy · 1 Katoshi/vB')
  .split('Normal · 2 sat/vB').join('Normal · 2 Katoshi/vB')
  .split('Fast · 5 sat/vB').join('Fast · 5 Katoshi/vB')
  .split('red 5+ sat/vB').join('red 5+ Katoshi/vB')
  .split('Only RBF-signalled and 5+ sat/vB transactions')
    .join('Only RBF-signalled and 5+ Katoshi/vB transactions')
  .split('>Under 2 sat/vB</button>').join('>Under 2 Katoshi/vB</button>')
  .split('>2-5 sat/vB</button>').join('>2-5 Katoshi/vB</button>')
  .split('>5+ sat/vB</button>').join('>5+ Katoshi/vB</button>');
/* mempool goggles -> fee bands */
html = html
  .replace('<button type="button" data-g="all" aria-pressed="true">All</button>',
    '<button type="button" data-mp-band="all" aria-pressed="true">All</button>')
  .replace('<button type="button" data-g="consolidation" aria-pressed="false">Consolidation</button>',
    '<button type="button" data-mp-band="low" aria-pressed="false">Under 2 Katoshi/vB</button>')
  .replace('<button type="button" data-g="coinjoin" aria-pressed="false">Coinjoin</button>',
    '<button type="button" data-mp-band="med" aria-pressed="false">2-5 Katoshi/vB</button>')
  .replace('<button type="button" data-g="data" aria-pressed="false">Data</button>',
    '<button type="button" data-mp-band="high" aria-pressed="false">5+ Katoshi/vB</button>');
/* dead hand handlers -> live gateway search */
html = html
  .split('out.textContent=f.getAttribute("data-lookup")+" lookup: UNAVAILABLE\\nQuery: "+q+"\\nReason: public read-only gateway not deployed yet. No result is invented. Local regtest proof 2026-12-12 is in the repo.";')
    .join('if(window.__katLiveSearch)window.__katLiveSearch(q,out,f.getAttribute("data-lookup")+" lookup");else out.textContent="Lookup: UNKNOWN — gateway offline. No result is invented.";')
  .split('note("Filter: "+b.textContent+" — list shows verified proof runes only; live filtering UNAVAILABLE without a gateway.");')
    .join('note("Filter: "+b.textContent+" — live KatRune list above refreshes from the gateway indexer every 15s.");')
  .split('note("KatRune search: UNAVAILABLE\\nQuery: "+search.value.trim()+"\\nNo result is invented. Verified proof: RTBNXH\\u2022GENESIS 1:0 (regtest 2026-12-12).");')
    .join('if(window.__katLiveSearch&&search.value.trim())window.__katLiveSearch(search.value.trim(),out,"KatRune search");else note("Enter a rune name or id to search the live index.");')
  .split('note("Name: "+n+"\\nAvailability: UNKNOWN — no public gateway.\\nName claiming is not built yet. No claim was made.");')
    .join('if(window.__katLiveSearch)window.__katLiveSearch(n,out,"KatRune name "+n);else note("Name: "+n+" — UNKNOWN, gateway offline. No claim was made.");')
  .split('var b=document.createElement("button");b.type="button";b.className="fg-name"+(i===0?" sel":"");')
    .join('var b=document.createElement("button");b.type="button";b.className="fg-name"+(i===0?" sel":"");b.setAttribute("data-rune-name",n);')
  .split('d.textContent="\\u{1F310} View details";')
    .join('d.textContent="Checking live index…";')
  .split('<select name="multiRune"><option>RTBNXH•GENESIS</option></select>')
    .join('<select name="multiRune"><option>Latest live rune (below)</option></select>')
  .split('<select name="multiInscription"><option>Five Guardians viewer (4,529 B)</option></select>')
    .join('<select name="multiInscription"><option>Latest live inscriptions (below)</option></select>');
/* home runes + mempool lookup hand handlers */
html = html.replace(/document\.getElementById\("hm-runes-out"\)\.textContent=q\?\s*"KATRUNES search: UNAVAILABLE[^;]*;/,
  'var _o=document.getElementById("hm-runes-out");if(q&&window.__katLiveSearch)window.__katLiveSearch(q,_o,"KATRUNES search");else _o.textContent="Enter a rune name to search.";');
html = html.replace(/document\.getElementById\("mp-search-out"\)\.textContent=q\?\s*"Mempool lookup: UNAVAILABLE[^;]*;/,
  'var _o2=document.getElementById("mp-search-out");if(q&&window.__katLiveSearch)window.__katLiveSearch(q,_o2,"Mempool lookup");else _o2.textContent="Enter a txid, block, or address to explore.";');
html = html.replace(/document\.getElementById\("ex-search-out"\)\.textContent=q\?\s*"Explorer lookup: UNAVAILABLE[^;]*;/,
  'var _o3=document.getElementById("ex-search-out");if(q&&window.__katLiveSearch)window.__katLiveSearch(q,_o3,"Explorer lookup");else _o3.textContent="Enter a block, txid, or address to explore.";');
/* proof charts: sweep redraws live; initial draw must not claim proof */
html = html
  .split('c.fillText("11 TXs · proof 2026-12-12",px-190,py-14);')
    .join('c.fillText("live mempool loading…",px-190,py-14);')
  .split('c.fillText("121 blocks · proof 2026-12-12",px-250,py-16);')
    .join('c.fillText("live blocks loading…",px-250,py-16);')
  .split('ctx.fillText("Category data unavailable in proof record.",W/2,H/2+22);')
    .join('ctx.fillText("Live mempool loading…",W/2,H/2+22);');

html = html
  .split('placeholder="RTBNXH•GENESIS or 1:0"').join('placeholder="KILLAH•TOOLS•TEST or 240:1"')
  .split('verified, unverified, unavailable, stale, conflicting').join('verified, unverified, unknown, stale, conflicting')
  .split('Floor: UNKNOWN · placeholder, not listed').join('Floor: NOT LISTED · not inscribed yet');
const liveSweepJs = `/* Live sweep (2026-12-18): every panel that used to show regtest
   proof / UNAVAILABLE / placeholder copy now renders live KAT
   testnet gateway data. Offline = honest UNKNOWN only, nothing
   invented. Read-only GETs to the exact gateway origin. */
(function(){"use strict";
var GW=null;try{GW=(typeof KAT_GATEWAY!=="undefined"&&KAT_GATEWAY)||"https://gateway.8ie8ieengine.xyz";}catch(e){GW="https://gateway.8ie8ieengine.xyz";}
GW=GW.replace(/\\/$/,"");
function $(id){return document.getElementById(id);}
function set(id,text){var e=$(id);if(e)e.textContent=text;}
function esc(s){return String(s==null?"UNKNOWN":s);}
function kat(sat){return (Number(sat||0)/1e8).toFixed(8).replace(/0+$/,"").replace(/\.$/,".0")+" KAT";}
function get(path){return fetch(GW+path,{signal:AbortSignal.timeout(8000),credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"})
 .then(function(r){return r.json().catch(function(){return null;}).then(function(d){return{status:r.status,data:d};});});}
var state={ok:false};window.__katLiveState=state;

/* ---- live search: block / tx / address / inscription / rune ---- */
window.__katLiveSearch=function(q,out,label){
 q=String(q||"").trim();if(!out)return Promise.resolve(false);
 if(!q){out.textContent="Enter a value to look up.";return Promise.resolve(false);}
 out.textContent=(label||"Lookup")+": searching live KAT testnet gateway…";
 var runeLike=/^[0-9]+:[0-9]+$/.test(q)||/^[A-Za-z•·. -]{2,40}$/.test(q)&&!/^(tkat1|kat1)/.test(q)&&!/^[0-9a-f]{64}/i.test(q);
 var path=runeLike?"/rune/"+encodeURIComponent(q.replace(/[•·. -]/g,"").toUpperCase())
  :"/search/"+encodeURIComponent(q);
 return get(path).then(function(res){
  var d=res.data;
  if(res.status!==200||!d||d.ok===false){
   out.textContent=(label||"Lookup")+": NOT FOUND on KAT testnet\\nQuery: "+q+
    "\\nGateway answered "+res.status+(d&&d.error?" ("+d.error+")":"")+". Nothing invented.";
   return false;}
  if(d.rune){var r=d.rune;
   out.textContent="KatRune "+(r.spacedName||r.name)+" · id "+r.id+" · #"+r.number+
    "\\nSupply "+r.supply+" / "+r.maxSupply+" · mints "+r.mints+
    " · mintable "+(r.terms&&r.terms.mintable?"yes":"no")+
    "\\nEtched at height "+r.height+" · txid "+r.etchingTxid+
    "\\nIndexer height "+d.indexerHeight+" · KAT testnet, mainnet not live.";
   return true;}
  if(d.kind==="block"&&d.block){var b=d.block;
   out.textContent="Block "+b.height+"\\nHash: "+b.hash+"\\nTransactions: "+b.nTx+
    " · confirmations "+b.confirmations+"\\nMiner: "+esc(b.miner)+
    "\\nKAT testnet · mainnet not live.";return true;}
  if(d.kind==="tx"&&d.tx){var t=d.tx;
   out.textContent="Transaction "+t.txid+"\\nHeight: "+esc(t.height)+
    " · confirmations "+esc(t.confirmations)+"\\nFee: "+(t.feeSat!=null?kat(t.feeSat):"UNKNOWN")+
    "\\nKAT testnet · mainnet not live.";return true;}
  if(d.kind==="inscription"&&d.inscription){var i=d.inscription;
   out.textContent="Inscription #"+i.number+"\\nID: "+i.id+"\\nType: "+i.contentType+
    " · "+i.size+" bytes · height "+i.height+"\\nOwner: "+esc(i.owner)+
    "\\nKAT testnet · mainnet not live.";return true;}
  if(d.kind==="address"){
   out.textContent="Address "+q+"\\nBalance: "+(d.balanceKat!=null?d.balanceKat+" KAT testnet":"UNKNOWN")+
    "\\nInscriptions: "+esc(d.inscriptionCount)+" · KatKatRune balances: "+
    (Array.isArray(d.runeBalances)?d.runeBalances.length:"UNKNOWN")+
    "\\nIndexer height "+esc(d.indexerHeight)+" · KAT testnet, mainnet not live.";
   return true;}
  out.textContent=(label||"Lookup")+": gateway answered, shape UNKNOWN for query "+q+". Nothing invented.";
  return false;
 }).catch(function(){
  out.textContent=(label||"Lookup")+": UNKNOWN — gateway offline. No result is invented.";
  return false;});
};

/* ---- charts from live blocks / mempool ---- */
function drawBars(cv,values,label,color){
 if(!cv||!cv.getContext)return;var x=null;try{x=cv.getContext("2d");}catch(e){}
 if(!x)return;var W=cv.width,H=cv.height;
 x.fillStyle="rgba(0,0,0,.35)";x.fillRect(0,0,W,H);
 x.strokeStyle="#26304a";x.fillStyle="#9aa5bb";x.font="14px system-ui";
 for(var g=0;g<4;g++){var gy=34+g*(H-80)/3;x.beginPath();x.moveTo(56,gy);x.lineTo(W-20,gy);x.stroke();}
 if(!values.length){x.fillText("UNKNOWN — gateway offline",70,H/2);return;}
 var max=Math.max.apply(null,values.concat([1])),bw=(W-90)/values.length;
 x.fillStyle=color;
 values.forEach(function(v,i){var h=Math.max(3,(v/max)*(H-110));
  x.fillRect(60+i*bw+2,H-46-h,Math.max(3,bw-5),h);});
 x.fillStyle="#eef1f8";x.font="700 15px system-ui";x.fillText(label,60,26);}
function mpRate(t){return t.ancestorFeeRate!=null?t.ancestorFeeRate:
 (t.feeRate!=null?t.feeRate:(t.vsize?t.feeSat/t.vsize:null));}
function drawTreemap(txs,band,meta){
 band=band||"all";meta=meta||{};
 var cv=$("mp-treemap");if(!cv||!cv.getContext)return;
 var x=null;try{x=cv.getContext("2d");}catch(e){}if(!x)return;
 var W=cv.width,H=cv.height;x.fillStyle="#0b0e14";x.fillRect(0,0,W,H);
 var all=txs||[],counts={all:all.length,low:0,med:0,high:0};
 all.forEach(function(t){var r=mpRate(t);if(r===null)return;
  if(r<2)counts.low++;else if(r<5)counts.med++;else counts.high++;});
 var labels={all:"All",low:"Under 2 Katoshi/vB",med:"2-5 Katoshi/vB",high:"5+ Katoshi/vB"};
 document.querySelectorAll("[data-mp-band]").forEach(function(b){
  var k=b.getAttribute("data-mp-band");
  b.textContent=labels[k]+" ("+counts[k]+")";
  b.setAttribute("aria-pressed",k===band?"true":"false");});
 var total=meta.total!=null?meta.total:all.length;
 var note=$("mp-goggle-note");
 function say(t){if(note)note.textContent=t;}
 function center(lines){x.textAlign="center";lines.forEach(function(s,i){
  x.fillStyle=i?"#9aa5bb":"#eef1f8";x.font=(i?"13px":"700 17px")+" system-ui";
  x.fillText(s,W/2,H/2-10+i*24);});x.textAlign="left";}
 if(txs===null){center(["NEXT BLOCK","connecting to live mempool…"]);
  say("Live mempool connecting… cubes appear by fee band.");return;}
 var stale=meta.stale?" · stale — gateway flap, last known":"";
 if(total===0){
  var cx=W/2-70,cy=H/2-95;
  x.strokeStyle="#00e5ff";x.lineWidth=2;x.strokeRect(cx,cy,140,120);
  x.beginPath();x.moveTo(cx,cy);x.lineTo(cx+22,cy-22);x.lineTo(cx+162,cy-22);
  x.lineTo(cx+140,cy);x.moveTo(cx+140,cy);x.lineTo(cx+162,cy-22);
  x.lineTo(cx+162,cy+98);x.lineTo(cx+140,cy+120);x.stroke();
  center(["NEXT BLOCK","0 tx waiting"+(meta.lastBlock?
   " · last block h"+meta.lastBlock.height+" · "+meta.lastBlock.nTx+" tx":"")+stale]);
  say("0 tx waiting for the next block"+(meta.lastBlock?
   " · last block h"+meta.lastBlock.height+" carried "+meta.lastBlock.nTx+" tx":"")+
   ". Squares stack here by fee band when txs arrive."+stale);return;}
 var rates=all.map(mpRate).filter(function(r){return r!==null;})
  .sort(function(a,b){return a-b;});
 var median=rates.length?rates[Math.floor(rates.length/2)]:null;
 say(total+" tx waiting · Under 2: "+counts.low+" · 2-5: "+counts.med+
  " · 5+: "+counts.high+" Katoshi/vB"+(median!==null?
  " · median fee ~"+(Math.round(median*10)/10)+" Katoshi/vB":"")+
  ". Tap a band to filter the cubes."+stale);
 var list=all.filter(function(t){var r=mpRate(t);
  if(band==="low")return r!==null&&r<2;
  if(band==="med")return r!==null&&r>=2&&r<5;
  if(band==="high")return r!==null&&r>=5;return true;}).slice(0,48);
 if(!list.length){center(["0 tx in "+labels[band]+" right now",
  counts.low+" under 2 · "+counts.med+" in 2-5 · "+counts.high+
  " at 5+ Katoshi/vB — tap All or the band with txs"+stale]);return;}
 x.fillStyle="#eef1f8";x.font="700 14px system-ui";
 x.fillText(counts[band]+" tx · "+labels[band]+
  (counts[band]>list.length?" · showing "+list.length:"")+stale,14,22);
 var cols=Math.ceil(Math.sqrt(list.length*W/(H-36))),
  rows=Math.ceil(list.length/cols),cw=W/cols,ch=(H-36)/rows;
 list.forEach(function(t,i){var r=mpRate(t);if(r===null)r=1;
  x.fillStyle=r>=5?"#e8323a":r>=2?"#f5a623":"#2fbf8f";
  x.fillRect((i%cols)*cw+2,36+Math.floor(i/cols)*ch+2,cw-4,ch-4);});}

/* ---- marketplace live rows ---- */
function listingLine(l){
 return (l.assetType==="rune"?"KatRune ":"Inscription ")+l.assetId+
  " · "+kat(l.priceSat)+" + 1.5% fee · seller "+String(l.sellerAddress||"UNKNOWN").slice(0,18)+"…";}
function renderMarket(listings,trades){
 var rank=$("mk-live-rankings"),nw=$("mk-live-new");
 if(rank){rank.textContent="";
  if(!listings.length)rank.textContent="No active listings on KAT testnet right now — honest empty. List yours above with wallet approval.";
  listings.slice(0,10).forEach(function(l,i){
   var d=document.createElement("div");d.className="mk-row";
   d.textContent=(i+1)+". "+listingLine(l);rank.appendChild(d);});}
 if(nw){nw.textContent=listings.length
  ?"Latest live listing: "+listingLine(listings[0])+" · "+listings.length+" active · "+trades+" trades total on testnet."
  :"Nothing newly listed — "+trades+" trades total on KAT testnet. New listings appear here live.";}
 var vol=document.querySelector("[data-live-volume]");
 if(vol)vol.textContent=String(listings.length);
 var volLab=document.querySelector("[data-live-volume-label]");
 if(volLab)volLab.textContent="Active listings (live testnet) · "+trades+" trades";}

/* ---- name availability from live rune index ---- */
function renderNames(runes){
 var taken={};(runes||[]).forEach(function(r){
  taken[String(r.name||"").toUpperCase()]=r;});
 document.querySelectorAll("[data-rune-name]").forEach(function(el){
  var name=el.getAttribute("data-rune-name").toUpperCase();
  var hit=taken[name],span=el.querySelector("span");
  if(span)span.textContent=hit?("ETCHED · id "+hit.id+" · tap for detail")
   :"AVAILABLE to etch on testnet · tap for detail";
  el.setAttribute("data-rune-state",hit?"etched":"available");});
 var note=$("fg-names-note");
 if(note)note.textContent="Name availability checked live against the gateway rune index ("+
  (runes?runes.length:0)+" KatRunes etched). Etching is single-tx: first confirmed etch wins. Cards are shortcuts, not ownership claims.";}

/* ---- gateway trust / cross-check status ----
   Independent cross-check comes from gateway-failover.js:
   primary vs gateway2/3 signed witness tips, badge
   CROSS-CHECKED (all secondaries verified) / PARTIAL (some
   verified, exact missing reason) / DEGRADED (none verified,
   blocked). This sweep additionally checks the primary gateway
   against itself across the endpoints already fetched — internal
   consistency only, a lying gateway can be self-consistent —
   and the label says exactly that. Hard MISMATCH is reserved
   for disagreements a mid-poll block/tx cannot explain; races
   read UNKNOWN. P2P peers are the primary node's connections,
   reported separately from the gateway count. */
function trustCross(st,mp,bl,li,tr){
 var checks=[];
 function chk(name,ok,detail){checks.push({name:name,
  status:ok===null?"UNKNOWN":ok?"MATCH":"MISMATCH",detail:detail});}
 var top=bl&&Array.isArray(bl.blocks)&&bl.blocks.length?bl.blocks[0]:null;
 var dh=top&&typeof top.height==="number"&&typeof st.height==="number"
  ?Math.abs(top.height-st.height):null;
 chk("height vs /blocks",dh===null?null:dh===0?true:dh===1?null:false,
  top?"status "+st.height+" / blocks "+top.height:"no blocks served");
 chk("best hash vs top block",
  top&&st.bestHash&&top.hash&&top.height===st.height
   ?String(top.hash)===String(st.bestHash):null,
  top&&st.bestHash?"status "+String(st.bestHash).slice(0,12)+
   "… / block "+String(top.hash||"UNKNOWN").slice(0,12)+"…"
   :"hash not comparable this poll");
 chk("indexer not ahead of chain",
  typeof st.indexerHeight==="number"&&typeof st.height==="number"
   ?st.indexerHeight<=st.height:null,
  "indexer "+esc(st.indexerHeight)+" / height "+esc(st.height));
 chk("mempool vs /api/mempool",
  mp&&typeof mp.total==="number"&&typeof st.mempoolTx==="number"
   ?(mp.total===st.mempoolTx?true:null):null,
  "status "+esc(st.mempoolTx)+" / mempool "+
   (mp?esc(mp.total):"UNKNOWN")+" (timing can differ)");
 chk("market trades",
  tr&&typeof tr.tradeCount==="number"&&st.markets
   ?(tr.tradeCount===st.markets.trades?true:null):null,
  "status "+(st.markets?esc(st.markets.trades):"UNKNOWN")+
   " / trades "+(tr?esc(tr.tradeCount):"UNKNOWN"));
 chk("market listings",
  li&&Array.isArray(li.listings)&&st.markets
   ?(li.listings.length===st.markets.activeListings?true:null):null,
  "status "+(st.markets?esc(st.markets.activeListings):"UNKNOWN")+
   " / listings "+(li&&Array.isArray(li.listings)?li.listings.length:"UNKNOWN"));
 var bad=checks.filter(function(c){return c.status==="MISMATCH";});
 var unk=checks.filter(function(c){return c.status==="UNKNOWN";});
 var verdict=bad.length?"MISMATCH":unk.length?"PARTIAL":"CONSISTENT";
 var fo=window.__katGatewayFailover||null;
 window.__katGatewayTrust={mode:fo?(fo.badge?String(fo.badge).toLowerCase():(fo.crossChecked?"cross-checked":"degraded")):"pending",badge:fo&&fo.badge?fo.badge:null,reason:fo&&fo.reason?fo.reason:null,partial:!!(fo&&fo.partial),p2pPeers:fo&&typeof fo.p2pPeers==="number"?fo.p2pPeers:null,oracle:"trusted",
  independentCrossCheck:!!(fo&&fo.crossChecked),internalConsistency:verdict,
  checks:checks,gateway:GW,checkedAt:Date.now()};
 set("gw-trust-status",fo?(fo.shortLabel||fo.badge||"CROSS-CHECK PENDING"):"CROSS-CHECK PENDING");
 var dot=document.getElementById("gw-trust-dot");if(dot)dot.style.background=fo&&fo.badge==="CROSS-CHECKED"?"#22c55e":fo&&fo.badge==="PARTIAL"?"#f59e0b":fo?"#e8323a":"#f59e0b";
 set("gw-trust-cross","Cross-check: "+(fo?fo.label:"PENDING — probing gateway2/3")+
  ". Internal consistency (same "+
  "gateway agreeing with itself — not proof): "+verdict+" — "+
  checks.map(function(c){return c.name+" "+c.status;}).join(" · ")+
  (bad.length?". Treat live numbers as suspect until this clears.":"")+
  " Verify with your own node. Testnet only.");
 return verdict;}
function trustOffline(){
 var fo=window.__katGatewayFailover||null;
 window.__katGatewayTrust={mode:fo?(fo.badge?String(fo.badge).toLowerCase():(fo.crossChecked?"cross-checked":"degraded")):"pending",badge:fo&&fo.badge?fo.badge:null,reason:fo&&fo.reason?fo.reason:null,partial:!!(fo&&fo.partial),p2pPeers:fo&&typeof fo.p2pPeers==="number"?fo.p2pPeers:null,oracle:"trusted",
  independentCrossCheck:!!(fo&&fo.crossChecked),internalConsistency:"UNKNOWN",
  checks:[],gateway:GW,checkedAt:Date.now()};
 set("gw-trust-status",fo?(fo.shortLabel||fo.badge||"CROSS-CHECK PENDING"):"CROSS-CHECK PENDING");
 var dot=document.getElementById("gw-trust-dot");if(dot)dot.style.background=fo&&fo.badge==="CROSS-CHECKED"?"#22c55e":fo&&fo.badge==="PARTIAL"?"#f59e0b":fo?"#e8323a":"#f59e0b";
 set("gw-trust-cross","Cross-check: "+(fo?fo.label:"PENDING — probing gateway2/3")+
  ". Internal consistency: UNKNOWN "+
  "— gateway offline, live numbers UNKNOWN. Verify with your own "+
  "node. Testnet only.");}

/* ---- main poll ---- */
var lastMempool=null,lastMpMeta=null;
function poll(){
 var t0=Date.now();
 return Promise.all([
  get("/status").catch(function(){return{status:0,data:null};}),
  get("/api/mempool").catch(function(){return{status:0,data:null};}),
  get("/blocks?limit=20").catch(function(){return{status:0,data:null};}),
  get("/runes").catch(function(){return{status:0,data:null};}),
  get("/markets/listings").catch(function(){return{status:0,data:null};}),
  get("/markets/trades").catch(function(){return{status:0,data:null};})
 ]).then(function(rs){
  var st=rs[0].data,mp=rs[1].data,bl=rs[2].data,ru=rs[3].data,li=rs[4].data,tr=rs[5].data;
  if(!st||st.ok===false||typeof st.height!=="number"){
   state={ok:false};window.__katLiveState=state;trustOffline();
   set("insc-live-count","UNKNOWN — gateway offline");
   set("fusion-reason","Fusion state: UNKNOWN — gateway offline. Health alone never reads as fusion. Visual assembly: try it in the Guardians viewer.");
   set("king-view","King view: UNKNOWN — gateway offline. Nothing invented.");
   ["km-pulse","km-nexus","km-sentinel","km-sovereign","km-forge"].forEach(function(id){
    set(id,"STATUS: UNKNOWN - gateway offline, last height stale/cleared");});
   return state;}
  var latency=Date.now()-t0;
  state={ok:true,height:st.height,peers:st.peers,mempoolTx:st.mempoolTx,
   indexerState:st.indexerState,indexerHeight:st.indexerHeight,
   inscriptionCount:st.inscriptionCount,latencyMs:latency,
   markets:st.markets||null,forgeFeeRecipient:st.forgeFeeRecipient||null,
   faucetClaim:st.faucetClaim};
  window.__katLiveState=state;
  trustCross(st,mp,bl,li,tr);
  var lag=st.height-st.indexerHeight;
  set("insc-live-count",String(st.inscriptionCount)+" at height "+st.height);
  set("fusion-reason","Fusion state: "+(st.indexerState==="synced"&&lag===0?"READY — all five subsystems reporting":"LOCKED")+
   " · live KAT testnet height "+st.height+" · peers "+st.peers+" · indexer "+st.indexerState+
   " @ "+st.indexerHeight+" · mempool "+st.mempoolTx+" txs. Visual assembly: try it in the Guardians viewer. Mainnet not live.");
  set("king-view","King view (live KAT testnet): height "+st.height+" · peers "+st.peers+
   " · indexer "+st.indexerState+" @ "+st.indexerHeight+" · mempool "+st.mempoolTx+
   " txs · inscriptions "+st.inscriptionCount+" · markets "+
   (st.markets?st.markets.activeListings+" listings / "+st.markets.trades+" trades":"UNKNOWN")+
   " · mainnet NO-GO pending outside audit.");
  set("pending-decisions","Live: mempool "+st.mempoolTx+" tx(s) awaiting a block · indexer lag "+lag+
   " · faucet "+(st.faucetClaim?"open (10 KAT, caps)":"closed")+". Approvals happen in your wallet, never here.");
  /* kingdom ministries */
  set("km-forge","STATUS: LIVE · etch 0.001 KAT / inscribe 0.05 KAT/KB · fee recipient pinned");
  set("km-sentinel","STATUS: "+(st.mempoolTx>=50?"CONGESTED":st.mempoolTx>0?"WATCHING":"NOMINAL")+" · mempool "+st.mempoolTx+" txs");
  set("km-pulse","STATUS: LIVE · height "+st.height+" · peers "+st.peers);
  set("km-nexus","STATUS: "+String(st.indexerState).toUpperCase()+" · indexer @ "+st.indexerHeight+" · "+st.inscriptionCount+" inscriptions");
  set("km-sovereign","STATUS: LIVE · gateway "+latency+"ms · chain test · mainnet NO-GO");
  set("km-fee-recipient",esc(st.forgeFeeRecipient)+" · etch 0.001 KAT flat · inscribe 0.05 KAT/KB");
  set("km-market-counts",st.markets?(st.markets.activeListings+" active listings · "+st.markets.trades+" trades · 1.5% buyer fee"):"UNKNOWN");
  set("km-faucet-state",st.faucetClaim?"OPEN · 10 KAT drip · tkat1 only · 24h cooldown · caps apply":"CLOSED right now — claim refuses honestly");
  /* home rune row + chart */
  var runes=ru&&Array.isArray(ru.runes)?ru.runes:[];
  if(runes.length){var top=runes[0];
   set("hm-rune-name",(top.spacedName||top.name)+" ");
   set("hm-rune-id",top.id);
   set("hm-rune-vol","supply "+top.supply);
   set("hm-rune-src","Live KAT testnet rune index · "+runes.length+" KatRunes etched · NOT LISTED, no price invented.");}
  renderNames(runes);
  var blocks=bl&&Array.isArray(bl.blocks)?bl.blocks.slice().reverse():[];
  drawBars($("hm-chart"),blocks.map(function(b){return b.nTx;}),
   "Tx per block · last "+blocks.length+" blocks · height "+st.height,"#a855f7");
  var avg=$("ex-avg-block");
  if(avg&&blocks.length>1){
   var span=blocks[blocks.length-1].time-blocks[0].time;
   avg.textContent=span>0?Math.round(span/(blocks.length-1))+"s":"UNKNOWN";
   set("ex-avg-block-sub","(live, last "+blocks.length+" blocks)");}
  if(mp&&typeof mp.total==="number")lastMempool=mp;
  /* markets */
  var listings=li&&Array.isArray(li.listings)?li.listings:[];
  var trades=tr&&typeof tr.tradeCount==="number"?tr.tradeCount
   :(st.markets?st.markets.trades:0);
  renderMarket(listings,trades);
  /* forge multi-mint live cards */
  if(runes.length)set("fg-mm-rune",(runes[0].spacedName||runes[0].name)+" · id "+runes[0].id+
   " · supply "+runes[0].supply+" · mints "+runes[0].mints);
  set("fg-mm-insc",st.inscriptionCount+" inscriptions indexed · latest tiles in Inscriptions tab · height "+st.height);
  return state;
 }).catch(function(){state={ok:false};window.__katLiveState=state;trustOffline();return state;});
}
window.__katLiveSweep={poll:poll,state:function(){return state;},readOnly:true};

/* ---- wire formerly-dead buttons ---- */
function outNear(el){var scope=el.closest?el.closest(".mk-panel,.mk,section"):null;
 return scope?scope.querySelector(".mk-out,.out"):null;}
document.querySelectorAll("[data-live-action]").forEach(function(b){
 b.addEventListener("click",function(){
  var act=b.getAttribute("data-live-action"),out=outNear(b);
  function say(t){if(out)out.textContent=t;}
  if(act==="activity"){
   say("Loading live marketplace activity…");
   get("/markets/trades").then(function(res){
    var d=res.data;
    if(!d||d.ok===false){say("Activity: UNKNOWN — gateway offline. No trades invented.");return;}
    var list=Array.isArray(d.trades)?d.trades:[];
    say("Live KAT testnet marketplace: "+(d.tradeCount!=null?d.tradeCount:list.length)+
     " trades total"+(list.length?". Latest: "+list.slice(0,3).map(function(t){
      return (t.assetType||"asset")+" "+String(t.assetId||"").slice(0,16)+"… "+kat(t.priceSat);}).join(" · "):"")+
     ". No floors or volumes invented.");})
   .catch(function(){say("Activity: UNKNOWN — gateway offline. No trades invented.");});}
  else if(act==="apply"){
   var panel=b.closest?b.closest(".mk-panel"):null;
   var input=panel?panel.querySelector("input[name=q]"):null;
   var q=input?input.value.trim().toLowerCase():"";
   var rows=panel?panel.querySelectorAll(".mk-row,[data-live-row]"):[];
   var shown=0;
   rows.forEach(function(r){var hit=!q||r.textContent.toLowerCase().indexOf(q)>=0;
    r.hidden=!hit;if(hit)shown++;});
   say(q?("Filter applied live: "+shown+" row(s) match "+q+".")
        :"Filter cleared — showing all live rows.");}
  else if(act==="list"){
   var tab=$("tab-marketplace");if(tab)tab.click();
   var form=$("kmkt");if(form&&form.scrollIntoView)form.scrollIntoView({block:"start"});
   say("List in the live Markets form above — wallet approval, tkat1 only, 1.5% buyer fee.");}
  else if(act==="name"){
   var name=b.getAttribute("data-rune-name")||"";
   if(out)window.__katLiveSearch(name,out,"KatRune name "+name);}
  else if(act==="tracking"){
   say("FORGE tracking (live): height "+(state.ok?state.height:"UNKNOWN")+
    " · indexer "+(state.ok?state.indexerState+" @ "+state.indexerHeight:"UNKNOWN")+
    " · mempool "+(state.ok?state.mempoolTx+" txs":"UNKNOWN")+
    ". Your broadcast txid + confirmations show in the signing flow; look any txid up in Explorer.");}
  else if(act==="orders"){
   var pf=window.__katDrawer&&window.__katDrawer.portfolio?window.__katDrawer.portfolio():null;
   if(pf&&pf.address){
    say("Loading your live testnet activity…");
    get("/address/"+encodeURIComponent(pf.address)).then(function(res){
     var d=res.data;
     if(!d||d.ok===false){say("Order history: UNKNOWN — gateway offline.");return;}
     var act2=Array.isArray(d.activity)?d.activity:[];
     say("Your KAT testnet activity ("+pf.address.slice(0,14)+"…): "+
      act2.length+" entries · balance "+(d.balanceKat!=null?d.balanceKat+" KAT":"UNKNOWN")+
      (act2.length?". Latest: "+act2.slice(0,3).map(function(a){
       return (a.type||"tx")+" @ "+(a.height!=null?a.height:"mempool");}).join(" · "):""));})
    .catch(function(){say("Order history: UNKNOWN — gateway offline.");});}
   else say("Order history: UNKNOWN — connect a wallet to load your live testnet activity. Nothing invented.");}
 });});
poll();if(typeof setInterval==="function")setInterval(poll,15000);
})();
`;
html = html.replace(/<!-- BEGIN GENERATED LIVE SWEEP JS[\s\S]*?<!-- END GENERATED LIVE SWEEP JS -->/, '');
html = html.replace('</body>', '<!-- BEGIN GENERATED LIVE SWEEP JS — via tools/build-website.mjs; do not hand-edit --><script>' + liveSweepJs + '</script><!-- END GENERATED LIVE SWEEP JS --></body>');

/* KAT Mempool panel redesign (2026-12-26): mempool.space-style
   layout, KAT testnet data only, no USD. Source: src/mempool-ui.js,
   embedded verbatim. Idempotent strip + re-insert so src changes
   always reach the built portal. Owns every mp-* panel element;
   the live sweep / explorer-gateway / Ivan blocks no longer write
   to the Mempool panel (their overlapping writers were removed). */
const mempoolUiJs = readFileSync(join(root, 'src', 'mempool-ui.js'), 'utf8');
html = html.replace(/<!-- BEGIN GENERATED MEMPOOL UI JS[\s\S]*?<!-- END GENERATED MEMPOOL UI JS -->/, '');
html = html.replace('</body>', '<!-- BEGIN GENERATED MEMPOOL UI JS — via tools/build-website.mjs; do not hand-edit --><script>' + mempoolUiJs + '</script><!-- END GENERATED MEMPOOL UI JS --></body>');
/* Portal unknowns audit 2026-12-29: live-filled labels. Static
   UNKNOWN/offline wording only where truly offline; difficulty
   change vs 10 blocks ago, light clients (/api/presence), seed
   connections (gateway2 /network else peer total, in/out split
   UNKNOWN), 144-block + 24h windows (bounded /blocks pagination)
   are computed in src/mempool-ui.js. Fee penny reference is
   Ivan's testnet target $0.01/KAT: target only, not a market
   price, no guarantee. Idempotent split/joins. */
html = html
  .split('No dollar values: testnet KAT has no value.')
  .join("Fee reference: Ivan's testnet target $0.01 per KAT (a penny) — target/reference only, not a market price and no guarantee; testnet KAT itself has no market value.")
  .split('<div class="prev">Change vs previous period — gateway does not expose it</div>')
  .join('<div class="prev" id="mp-diff-change-sub">DigiShield change vs 10 blocks ago · computed from live /block difficulty</div>')
  .split('<b id="mp-net-light">UNKNOWN</b> <small>separate — not peers</small>')
  .join('<b id="mp-net-light">UNKNOWN</b> <small id="mp-net-light-sub">live · gateway /api/presence · separate — not peers</small>')
  .split('<p class="mp-note">Seed connections: UNKNOWN — the gateway does not expose a seed-connection count. Light clients are gateway-visible screens (heartbeats); they do not relay blocks and are never counted as peers.</p>')
  .join('<p class="mp-note" id="mp-net-seed-note">Seed connections: live peer total from gateway status (gateway2 /network seed count when served; in/out split UNKNOWN until a gateway exposes it). Light clients are gateway-visible screens (heartbeats, /api/presence); they do not relay blocks and are never counted as peers.</p>')
  .split('The gateway serves at most 50 blocks per request, so the window is the last 50 blocks — a 144-block window is UNKNOWN from this gateway.')
  .join('144-block + 24h windows are computed client-side from bounded /blocks pagination (50/page via ?before=).')
  .split('<button type="button" disabled title="Gateway keeps no 24h history">24H — no gateway history</button>')
  .join('<button type="button" disabled title="24h chain stats are computed from bounded live /blocks pagination in the note below; no 24h mempool series is served">24H chain stats below</button>')
  .split('24H / 1W stay greyed — the gateway exposes no history endpoints and none is fabricated.')
  .join('24h chain stats are computed from bounded live /blocks pagination; 1W mempool history is not served and none is fabricated.');

/* Ivan/DeWayn website fixes 2026-12-24: live cards bound to gateway
   fields with honest derivation fallback, draggable mempool cubes
   with click drill, inscriptions Show More pagination. */
const ivanJs = `(function(){"use strict";
var GW="https://gateway.8ie8ieengine.xyz";
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;}
function get(p){return fetch(GW+p,{cache:"no-store",credentials:"omit",headers:{accept:"application/json"}}).then(function(r){return r.json();});}
function num(v){return typeof v==="number"&&isFinite(v)?v:null;}
function fmtDiff(d){if(d==null)return"UNKNOWN";if(d>=0.01)return d.toFixed(4);return d.toExponential(3);}
function fmtHash(h){if(h==null)return"UNKNOWN";var u=["H/s","kH/s","MH/s","GH/s","TH/s"],i=0;while(h>=1000&&i<4){h/=1000;i++;}return (h>=100?Math.round(h):h.toFixed(1))+" "+u[i];}
var style=el("style");style.textContent=".iv-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:12px 0}.iv-card{border:1px solid #2b3347;border-radius:12px;padding:12px;background:#050505}.iv-card small{display:block;color:#9fb3c8;letter-spacing:.08em}.iv-card b{display:block;font-size:20px;margin:4px 0}.iv-card span{color:#a3a3a3;font-size:12px;line-height:1.4;display:block}.kmkt-art{place-items:stretch}.kmkt-art img{width:100%;height:100%;object-fit:cover;object-position:center;display:block}.kmkt-art iframe,.kmkt-art video{width:100%;height:100%;object-fit:contain;border:0}.iv-cube-wrap{overflow:hidden;cursor:grab;touch-action:pan-y}.iv-cube-wrap:active{cursor:grabbing}.iv-drill{border:1px solid #2b3347;border-radius:10px;padding:10px;margin:8px 0;font-size:13px;overflow-wrap:anywhere}.iv-more{display:flex;gap:10px;align-items:center;margin:10px 0;flex-wrap:wrap}#mp-goggle-chips{position:relative;z-index:3}#mp-goggle-chips button{pointer-events:auto;touch-action:manipulation}";
document.head.appendChild(style);
document.querySelectorAll("button,a").forEach(function(b){if(/test[- ]run/i.test(b.textContent||""))b.remove();});
var cards=[];
function cardStrip(host){if(!host||host.querySelector(".iv-cards"))return;
 var isExplorer=host.id==="panel-explorer";
 var s=el("div","iv-cards");s.setAttribute("aria-live","polite");
 [["mempool","MEMPOOL"],["difficulty","DIFFICULTY"],["hashrate","HASHRATE"],["eta","NEXT BLOCK ETA"]].forEach(function(k){
  var c=el("div","iv-card");c.appendChild(el("small",null,k[1]));
  var b=el("b",null,"connecting\\u2026");b.dataset.k=k[0];
  if(isExplorer&&k[0]==="difficulty")b.id="explorer-difficulty";
  if(isExplorer&&k[0]==="difficulty")c.id="explorer-difficulty-card";
  c.appendChild(b);
  var sub=el("span",null,"");sub.dataset.s=k[0];c.appendChild(sub);s.appendChild(c);});
 host.insertBefore(s,host.firstChild);cards.push(s);}
cardStrip(document.getElementById("panel-mempool"));
cardStrip(document.getElementById("panel-explorer"));
function setCards(v){cards.forEach(function(s){Object.keys(v).forEach(function(k){
 var b=s.querySelector('[data-k="'+k+'"]'),sub=s.querySelector('[data-s="'+k+'"]');
 if(b)b.textContent=v[k][0];if(sub)sub.textContent=v[k][1];});});}
function bitsDiff(bits){var n=parseInt(bits,16);if(!isFinite(n))return null;
 var exp=n>>>24,mant=n&0x7fffff;if(!mant)return null;
 var target=mant*Math.pow(2,8*(exp-3));
 return Math.pow(2,208)*65535/target;}
var lastEta=null,etaTimer=null,lastVals=null,lastOkAt=0,prevDiff=null;
function etaText(left){return left>0?"~"+left+"s":"due any moment";}
function renderEta(){if(!lastEta)return;
 var left=Math.max(0,Math.round(lastEta.at-Date.now()/1000));
 window.__katNextEtaText=etaText(left);
 setCards({eta:[etaText(left),lastEta.label]});
 var cells=document.querySelectorAll(".mp-diff > div");
 if(cells[1]){var b=cells[1].querySelector("b");
  if(b)b.textContent="ETA "+etaText(left);}}
function wireDiffPanel(d,eta,target){
 var cells=document.querySelectorAll(".mp-diff > div");
 if(cells[0]){var b0=cells[0].querySelector("b"),p0=cells[0].querySelector(".prev");
  if(b0)b0.textContent=d!=null?fmtDiff(d):"per-block retarget";
  if(p0)p0.textContent="Previous poll: "+(prevDiff!=null?fmtDiff(prevDiff):"—")+
   " · DigiShield retargets every block, no 2016-block epoch";}
 if(cells[1]){var b1=cells[1].querySelector("b"),p1=cells[1].querySelector(".prev");
  if(b1)b1.textContent="ETA "+etaText(Math.round(eta));
  if(p1)p1.textContent="KAT uses DigiShield per-block retarget — "+
   target+"s target, difficulty adjusts every block.";}
 var bar=document.querySelector(".mp-diff")&&
  document.querySelector(".mp-diff").parentNode.querySelector(".mp-bar i");
 if(bar)bar.style.width=Math.max(2,Math.min(100,
  Math.round((target-eta)/target*100)))+"%";
 if(d!=null)prevDiff=d;}
function pollCards(){
 Promise.all([get("/status"),get("/blocks?limit=20"),get("/api/mempool").catch(function(){return null;}),
  fetch("https://gateway2.8ie8ieengine.xyz/status",{cache:"no-store",credentials:"omit",headers:{accept:"application/json"}}).then(function(x){return x.json();}).catch(function(){return null;})])
 .then(function(r){var st=r[0],bl=(r[1]&&r[1].blocks)||[],mp=r[2],gw2=r[3];
  if(!st||st.ok===false||typeof st.height!=="number")throw new Error("down");
  var target=num(st.targetSeconds)||num(st.blockTargetSeconds)||150;
  var diff=num(st.difficulty);
  var avg=null;if(bl.length>1){var span=bl[0].time-bl[bl.length-1].time;if(span>0)avg=span/(bl.length-1);}
  function finish(d,src){
   if(d==null)d=prevDiff;
   var hr=num(st.hashrate)||num(st.hashrateEstimate)||num(st.networkHashrate);
   var hrSrc="gateway field";
   if(hr==null&&d!=null){hr=d*4294967296/(avg||target);hrSrc="ESTIMATE \u00b7 difficulty\u00d72\u00b3\u00b2 / "+Math.round(avg||target)+"s avg block";}
   var eta=num(st.nextBlockEtaSeconds);if(eta==null)eta=num(st.etaSeconds);if(eta==null)eta=num(st.nextBlockEta);
   var lastT=bl.length?bl[0].time:null;
   if(eta==null&&lastT)eta=Math.max(0,target-(Date.now()/1000-lastT));
   if(eta==null)eta=target;
   lastEta={at:Date.now()/1000+eta,label:target+"s target \u00b7 DigiShield per-block"};
   window.__katNextEtaText=etaText(Math.round(eta));
   lastVals={
    mempool:[String(num(st.mempoolTx)!=null?st.mempoolTx:(mp?mp.total:0))+" tx",
     (mp&&mp.totalVsize!=null?mp.totalVsize+" vB \u00b7 ":"")+"height "+st.height+" \u00b7 "+st.peers+" peers \u00b7 live"],
    difficulty:[d!=null?fmtDiff(d):"per-block retarget",src+" \u00b7 "+target+"s target \u00b7 DigiShield per-block"],
    hashrate:[hr!=null?fmtHash(hr):"retargeting\u2026",hrSrc],
    eta:[etaText(Math.round(eta)),target+"s target \u00b7 DigiShield per-block"]};
   lastOkAt=Date.now();setCards(lastVals);/* difficulty panel owned by src/mempool-ui.js (2026-12-26 redesign) */
   var hrEl=document.getElementById("hm-eco-hr");
   if(hrEl&&hr!=null)hrEl.textContent=fmtHash(hr)+
    (hrSrc.indexOf("ESTIMATE")===0?" est.":"");
   if(etaTimer)clearInterval(etaTimer);etaTimer=setInterval(renderEta,1000);}
  if(diff!=null)finish(diff,"gateway field");
  else if(gw2&&num(gw2.difficulty)!=null&&num(gw2.height)!=null)
   finish(gw2.difficulty,"gateway2 status \\u00b7 height "+gw2.height+" \\u00b7 live");
  else get("/block/"+st.height).then(function(bd){var b=(bd&&bd.block)||bd||{};
    finish(num(b.difficulty)!=null?num(b.difficulty):bitsDiff(b.bits),
     "latest block "+st.height+" bits "+(b.bits||""));})
   .catch(function(){finish(null,"live \u00b7 last known difficulty");});
 }).catch(function(){
  if(lastVals){var age=Math.round((Date.now()-lastOkAt)/1000),v={};
   Object.keys(lastVals).forEach(function(k){
    v[k]=[lastVals[k][0],lastVals[k][1]+" \u00b7 stale "+age+"s, gateway flap \u2014 last known"];});
   setCards(v);}
  else setCards({
   mempool:["connecting\u2026","gateway unreachable, retrying"],
   difficulty:["connecting\u2026","gateway unreachable, retrying"],
   hashrate:["connecting\u2026","gateway unreachable, retrying"],
   eta:["connecting\u2026","150s target \u00b7 DigiShield per-block \u00b7 retrying"]});})
 .then(function(){setTimeout(pollCards,15000);});}
pollCards();
/* Draggable cubes: pan + ctrl/cmd-wheel zoom, click drill.
   Plain wheel/touch vertical = page scroll, never hijacked. */
function drill(cv,frac){
 get("/api/mempool").then(function(mp){
  var host=cv.parentNode,old=host.querySelector(".iv-drill");if(old)old.remove();
  var box=el("div","iv-drill");var buckets=mp.buckets||[],blocks=mp.projectedBlocks||[];
  var items=buckets.length+(blocks[0]&&blocks[0].txCount?1:0);
  if(!items){box.textContent="Mempool empty \\u2014 no projected block yet. Next block ETA card above.";host.appendChild(box);return;}
  var idx=Math.min(items-1,Math.max(0,Math.floor(frac*items)));
  var txs=(mp.txs||[]).slice(),title;
  if(idx<buckets.length){var b=buckets[idx];
   title="Fee band "+b.minFeeRate+(b.maxFeeRate==null?"+":"\\u2013"+b.maxFeeRate)+" Katoshi/vB \\u00b7 "+b.txCount+" tx \\u00b7 "+b.totalVsize+" vB";
   txs=txs.filter(function(t){return t.ancestorFeeRate>=b.minFeeRate&&(b.maxFeeRate==null||t.ancestorFeeRate<=b.maxFeeRate);});}
  else{var nb=blocks[0];title="NEXT BLOCK projection \\u00b7 "+nb.txCount+" tx \\u00b7 "+nb.fillPct+"% full \\u00b7 median "+nb.medianFeeRate+" Katoshi/vB";
   txs=txs.slice(0,Math.max(nb.txCount,0));}
  box.appendChild(el("b",null,title));
  if(!txs.length)box.appendChild(el("div",null,"No tx rows in this band in the gateway list."));
  txs.slice(0,20).forEach(function(t){box.appendChild(el("div",null,
   t.ancestorFeeRate+" Katoshi/vB \\u00b7 "+t.vsize+" vB \\u00b7 "+t.feeSat+" Katoshi \\u00b7 "+String(t.txid).slice(0,16)+"\\u2026"));});
  host.appendChild(box);}).catch(function(){});}
function wireCubes(){
 document.querySelectorAll("#mp-live canvas").forEach(function(cv){
  if(cv.dataset.ivWired)return;cv.dataset.ivWired="1";
  var wrap=el("div","iv-cube-wrap");cv.parentNode.insertBefore(wrap,cv);wrap.appendChild(cv);
  var pan=0,zoom=1,drag=null,moved=false;
  function apply(){cv.style.transform="translateX("+pan+"px) scale("+zoom+")";cv.style.transformOrigin="center";}
  cv.addEventListener("pointerdown",function(e){drag={x:e.clientX,pan:pan};moved=false;});
  cv.addEventListener("pointermove",function(e){if(!drag)return;var dx=e.clientX-drag.x;
   if(Math.abs(dx)>6)moved=true;if(moved){pan=drag.pan+dx;apply();}});
  function end(e){if(drag&&!moved){var r=cv.getBoundingClientRect();
    drill(cv,(e.clientX-r.left)/Math.max(r.width,1));}drag=null;}
  cv.addEventListener("pointerup",end);
  cv.addEventListener("pointercancel",function(){drag=null;});
  cv.addEventListener("wheel",function(e){if(!e.ctrlKey&&!e.metaKey)return;
   e.preventDefault();zoom=Math.min(2.5,Math.max(0.6,zoom*(e.deltaY<0?1.1:0.9)));apply();},{passive:false});
  cv.title="Drag to pan \\u00b7 click a cube for its txs \\u00b7 Ctrl+wheel zooms";});}
new MutationObserver(wireCubes).observe(document.body,{childList:true,subtree:true});wireCubes();
/* Inscriptions Show More: limit/offset append, dedupe, local
   fallback slice if gateway still returns the latest-100 page. */
document.querySelectorAll(".live-insc-list").forEach(function(list){
 var bar=el("div","iv-more"),btn=el("button","btn","Show more inscriptions");
 btn.type="button";var lab=el("span",null,"");bar.appendChild(btn);bar.appendChild(lab);
 list.parentNode.insertBefore(bar,list.nextSibling);
 var shown=24,total=null,cache=null,seen={};
 function tile(i){var valid=/^[0-9a-f]{64}i\\d+$/.test(String(i.id||""));if(!valid||seen[i.id])return false;
  seen[i.id]=1;var t=el("button","ix-tile");t.type="button";
  var ct=String(i.contentType||""),url=i.contentUrl?(i.contentUrl.charAt(0)==="/" ?GW+i.contentUrl:i.contentUrl):GW+"/content/"+i.id;
  var pv=i.previewUrl?(i.previewUrl.charAt(0)==="/" ?GW+i.previewUrl:i.previewUrl):GW+"/preview/"+i.id;
  var thumb=window.__katPreview?window.__katPreview.node({ct:ct,url:url,preview:pv,thumb:true,
   name:"Inscription #"+(i.number!=null?i.number:"")}):null;
  if(thumb)t.appendChild(thumb);
  t.appendChild(el("span","ix-tag","#"+(i.number!=null?i.number:"?")+" \\u00b7 h"+(i.height!=null?i.height:"?")));
  t.appendChild(el("span","ix-cap","#"+(i.number!=null?i.number:"?")+" \\u00b7 "+ct));
  t.addEventListener("click",function(){location.hash="#ordinals/detail/"+i.id;});
  list.appendChild(t);return true;}
 function label(){lab.textContent="Showing "+Math.min(shown,total||shown)+(total?" of "+total:"")+" inscriptions";
  btn.disabled=total!=null&&shown>=total;btn.textContent=btn.disabled?"All inscriptions shown":"Show more inscriptions";}
 get("/status").then(function(st){total=st.inscriptionCount;label();}).catch(label);
 btn.addEventListener("click",function(){btn.disabled=true;btn.textContent="Loading\\u2026";
  list.querySelectorAll(".ix-tile").forEach(function(t){var m=(t.title||"").match(/ID ([0-9a-f]{64}i\\d+)/);if(m)seen[m[1]]=1;});
  /* Growing limit + offset: server pagination auto-used when it
     lands; until then dedupe-by-id slices the latest page. */
  get("/inscriptions?limit="+(shown+24)+"&offset="+shown).then(function(d){
   total=d.inscriptionCount!=null?d.inscriptionCount:total;
   var added=0;(d.inscriptions||[]).forEach(function(i){if(added<24&&tile(i))added++;});
   shown+=added;label();
   if(!added&&total!=null&&shown<total){
    btn.disabled=false;btn.textContent="Show more inscriptions";
    lab.textContent="Showing "+shown+" of "+total+" \u00b7 gateway page cap reached \u2014 retry after pagination deploy.";}
  }).catch(function(){btn.disabled=false;btn.textContent="Show more inscriptions";
   lab.textContent="Gateway unreachable \\u2014 try again.";});});
 new MutationObserver(function(){var n=list.querySelectorAll(".ix-tile").length;
  if(n>0&&n<=24&&shown>24){shown=n;seen={};label();}}).observe(list,{childList:true});
 label();});
/* Trim internal narration in rendered copy. */
var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),tn;
while(tn=walker.nextNode()){var v=tn.nodeValue;
 if(/honest empty|nothing invented|Nothing invented/.test(v))
  tn.nodeValue=v.replace(/honest empty/g,"empty").replace(/\\s*[\\u2014.-]?\\s*[Nn]othing invented\\.?/g,"");}
})();
`;
html = html.replace(/<!-- BEGIN GENERATED IVAN FIXES JS[\s\S]*?<!-- END GENERATED IVAN FIXES JS -->/, '');
html = html.replace('</body>', '<!-- BEGIN GENERATED IVAN FIXES JS — via tools/build-website.mjs; do not hand-edit --><script>' + ivanJs + '</script><!-- END GENERATED IVAN FIXES JS --></body>');
/* Post-freeze wallet wiring byte budget: ship comment/indent-free
   hand-written CSS/JS (source in index.html history; generated
   markers preserved). Line-start // comments and indentation only. */
html = html.replace(/\/\*[\s\S]*?\*\//g, (m) =>
  m.includes('BEGIN GENERATED') || m.includes('END GENERATED') ? m : '');
html = html.replace(/^[ \t]*\/\/.*$/gm, '');
html = html.replace(/\n[ \t]+/g, '\n').replace(/\n{2,}/g, '\n');
html = html.split(/(<script>[\s\S]*?<\/script>|<style>[\s\S]*?<\/style>)/)
  .map((seg) => seg.startsWith('<script') || seg.startsWith('<style')
    ? seg : seg.replace(/\n(?=<)|(?<=>)\n/g, '')).join('');
/* Old honest-connect stub superseded by generated wallet wiring. */
html = html.replace(/var connect=document\.getElementById\("hm-connect"\);[\s\S]*?\}\);\n/, '');
/* Guardian consensus finality copy (locked design 2026-12-22, NOT YET
   ACTIVE): base-HTML strings that predate the lock. Idempotent. */
html = html
  .split('Monitoring and visualization layer — not a consensus security guarantee.')
  .join('Guardian consensus finality: LOCKED DESIGN, NOT YET ACTIVE — 4-of-5 checkpoints every 50 blocks, 50-deep; NEVER mint/seize/censor/halt; fail-open. SINGLE-OPERATOR TESTNET. Activation pending key ceremony + DeWayn\'s go.')
  .split('The five lions watch the KAT chain and fuse into Katordi. This is the native lion viewer')
  .join('The five lions watch the KAT chain and fuse into Katordi. Guardian consensus finality is a locked design, NOT YET ACTIVE: 4-of-5 checkpoints every 50 blocks, 50-deep, fail-open, SINGLE-OPERATOR TESTNET — activation pending key ceremony + DeWayn\'s go. This is the native lion viewer')
  .split('UNKNOWN — connecting to live gateway… monitoring, not consensus security.')
  .join('UNKNOWN — connecting to live gateway… telemetry; Guardian finality locked design, not yet active.');
/* Static markup must stay iframe/srcdoc-free (native lion viewer). Dynamic
   domain previews assign f.srcdoc in JS with sandbox allow-scripts only. */
/* KATRUNES display rename for static base-HTML fragments (2026-12-29):
   display only — /runes routes, JSON fields, internal ids and Bitcoin
   Runes/sat are untouched. Idempotent split/join. */
html = html
  .split('Runes Markets').join('KatRune Markets')
  .split('KAT Runes').join('KATRUNES')
  .split('Latest Runes').join('Latest KATRUNES')
  .split('>RUNES INDEXED<').join('>KATRUNES INDEXED<')
  .split('>Runes<').join('>KATRUNES<')
  .split('Runes &amp; Inscriptions').join('KATRUNES &amp; Inscriptions')
  .split('Runes + Inscriptions').join('KATRUNES + Inscriptions')
  .split('data-lookup="Runes indexer"').join('data-lookup="KATRUNES indexer"')
  .split('aria-label="Runes views"').join('aria-label="KATRUNES views"')
  .split('<span>Rune</span>').join('<span>KatRune</span>')
  .split('Open Indexer — Runes').join('Open Indexer — KATRUNES')
  .split('KATORDINALS, Runes,').join('KATORDINALS, KATRUNES,')
  .split('Live testnet runes').join('Live testnet KatRunes')
  .split('Rare Sats').join('Rare KATs')
  .split('Rare Satoshis').join('Rare KATs')
  .split('Browse all runes').join('Browse all KatRunes')
  .split('inscriptions, runes and activity are UNKNOWN').join('inscriptions, KatRunes and activity are UNKNOWN')
  .split('inscribe commit/reveal + rune etch/mint').join('inscribe commit/reveal + KatRune forge (etch/mint)')
  .split('+" runes";').join('+" KatRunes";')
  .split('Latest live rune (below)').join('Latest live KatRune (below)')
  .split('send-ready rune outpoints').join('send-ready KatRune outpoints')
  .split('+" runes indexed on KAT testnet').join('+" KatRunes indexed on KAT testnet')
  .split('Inscription id / rune id').join('Inscription id / KatRune id')
  .split('+" rune"+(total===1?"":"s")+" indexed').join('+" KatRune"+(total===1?"":"s")+" indexed')
  .split('+" runes indexed · indexer height').join('+" KatRunes indexed · indexer height')
  .split('carrying only this rune.').join('carrying only this KatRune.')
  .split('Closed/unknown runes refuse').join('Closed/unknown KatRunes refuse')
  .split('No inscription, rune, owner').join('No inscription, KatRune, owner')
  .split('live runes UNKNOWN').join('live KatRunes UNKNOWN')
  .split('KatKATRUNES').join('KATRUNES')
  .split("this rune's mint is closed").join("this KatRune's mint is closed")
  .split('rune list. Nothing is invented').join('KatRune list. Nothing is invented')
  .split('Review the rune send first').join('Review the KatRune send first')
  .split('Success — rune send broadcast').join('Success — KatRune send broadcast')
  .split('data-kind="Rune etching"').join('data-kind="KatRune forging (etching)"')
  .split('Single-tx etch on KAT testnet').join('Single-tx forge (etch) on KAT testnet')
  .split('Latest etchings &amp; mint activity').join('Latest forgings (etchings) &amp; mint activity')
  .split('Latest etchings UNKNOWN').join('Latest forgings (etchings) UNKNOWN')
  .split('first KatRune (etch) in Forge').join('first KatRune forge (etch) in Forge')
  .split('KatRune etching record').join('KatRune forging (etching) record')
  .split('"etching txid"').join('"forging (etching) txid"')
  .split('Etching txid:').join('Forging (etching) txid:')
  .split('· etching txid ').join('· forging (etching) txid ')
  .split('Etching is single-tx: first confirmed etch wins').join('Forging (etching) is single-tx: first confirmed forge (etch) wins')
  .split('first confirmed etch wins').join('first confirmed forge (etch) wins')
  .split('KatRunes etched').join('KatRunes forged (etched)')
  .split('etched KatRunes').join('forged (etched) KatRunes')
  .split('Etching/minting happens in the Forge tab').join('Forging (etching)/minting happens in the Forge tab')
  .split('["runes","Runes"]').join('["runes","KATRUNES"]')
  .split('aria-label="Runes" title="Runes"').join('aria-label="KATRUNES" title="KATRUNES"')
  .split('aria-label="Runes mint or etch"').join('aria-label="KATRUNES forge (etch/mint)"')
  .split('Mint Runes with inscriptions').join('Mint KatRunes with inscriptions')
  .split('<h3>&#9638; Runes</h3>').join('<h3>&#9638; KATRUNES</h3>')
  .split('Etch runes in the <strong>Runes tab</strong>').join('Forge KatRunes in the <strong>KATRUNES tab</strong>')
  .split('data-lookup="Runes"').join('data-lookup="KATRUNES"')
  .split('NEXUS watches Runes indexer').join('NEXUS watches KATRUNES indexer')
  .split('NEXUS indexes Runes — etching records').join('NEXUS indexes KATRUNES — forging (etching) records')
  .split('Runes on KAT Testnet').join('KATRUNES on KAT Testnet')
  .split('KATORDINALS/Runes/Audio SVG').join('KATORDINALS/KATRUNES/Audio SVG')
  .split('>Runes + Audio SVG<').join('>KATRUNES + Audio SVG<')
  .split('View in Runes tab').join('View in KATRUNES tab')
  .split('it etches Runes and inscribes').join('it forges KatRunes (etch) and inscribes')
  .split('Forge — rune etching & inscription creation').join('Forge — KatRune forging (etching) & inscription creation')
  .split('Open Forge — etch / inscribe').join('Open Forge — forge (etch) / inscribe')
  .split('FORGE creates rune etchings').join('FORGE creates KatRune forgings (etchings)')
  .split('FORGE creates — rune etching, inscriptions').join('FORGE creates — KatRune forging (etching), inscriptions')
  .split('rune etch/mint are live').join('KatRune forge (etch/mint) is live')
  .split('KATORDINALS, runes, inscriptions, Forge etcher').join('KATORDINALS, KATRUNES, inscriptions, Forge')
  .split('Runes Indexed').join('KATRUNES Indexed')
  .split('Loading live runes').join('Loading live KatRunes')
  .split('Live KAT testnet rune index').join('Live KAT testnet KatRune index')
  .split('gateway rune index').join('gateway KatRune index')
  .split('Search runes by name').join('Search KatRunes by name')
  .split('aria-label="Search runes"').join('aria-label="Search KatRunes"')
  .split('placeholder="&#128269; Search runes"').join('placeholder="&#128269; Search KatRunes"')
  .split('aria-label="Rune status filter"').join('aria-label="KatRune status filter"')
  .split('aria-label="Rune time filter"').join('aria-label="KatRune time filter"')
  .split('Show more runes').join('Show more KatRunes')
  .split('live rune list above').join('live KatRune list above')
  .split('Search rune name or ID').join('Search KatRune name or ID')
  .split('Search the KAT runes indexer').join('Search the KAT KatRunes indexer')
  .split('tap a rune for its full ID, number, and etching txid').join('tap a KatRune for its full ID, number, and forging (etching) txid')
  .split('Live runes connecting').join('Live KatRunes connecting')
  .split('Every rune above is etched live').join('Every KatRune above is forged (etched) live')
  .split('rune etchings, balances, mint progress').join('KatRune forgings (etchings), balances, mint progress')
  .split('Etch names and runes in the same FORGE tab').join('Forge names and KatRunes in the same FORGE tab')
  .split('inscriptions, runes or data payloads').join('inscriptions, KatRunes or data payloads')
  .split('Katoshi, rune, or address').join('Katoshi, KatRune, or address')
  .split("Don't mint rune or token JSON").join("Don't mint KatRune or token JSON")
  .split('Don&rsquo;t mint rune or token JSON').join('Don&rsquo;t mint KatRune or token JSON')
  .split('Etch runes in the').join('Forge KatRunes in the')
  .split('"Runes search"').join('"KATRUNES search"')
  .split('Enter a rune name to search').join('Enter a KatRune name to search')
  .split('"Rune name "').join('"KatRune name "')
  .split('UNKNOWN rune').join('UNKNOWN KatRune')
  .split('Top rune sale').join('Top KatRune sale')
  .split('Latest rune activity').join('Latest KatRune activity')
  .split('Latest live rune connecting').join('Latest live KatRune connecting')
  .split('Bad rune id').join('Bad KatRune id')
  .split('(or rune id)').join('(or KatRune id)')
  .split('rune:"rune"').join('rune:"KatRune"')
  .split('No active listings for rune ').join('No active listings for KatRune ')
  .split('" for rune "').join('" for KatRune "')
  .split('" · rune "').join('" · KatRune "')
  .split('listings of this rune').join('listings of this KatRune')
  .split('inscription / rune / domain UTXOs').join('inscription / KatRune / domain UTXOs')
  .split('per rune.').join('per KatRune.')
  .split('symbol of the rune').join('symbol of the KatRune')
  .split('reserved rune names are protocol-allocated, not etched').join('reserved KatRune names are protocol-allocated, not forged (etched)')
  .split('rune name over 28 letters').join('KatRune name over 28 letters')
  .split('rune name: A-Z letters').join('KatRune name: A-Z letters')
  .split('already etched as ').join('already forged (etched) as ')
  .split('the rune claim above').join('the KatRune claim above')
  .split('RUNE SEND BROADCAST').join('KATRUNE SEND BROADCAST')
  .split('runes move when it confirms').join('KatRunes move when it confirms')
  .split('Your rune balance').join('Your KatRune balance')
  .split('Leftover runes back to you').join('Leftover KatRunes back to you')
  .split('Leftover runes, including').join('Leftover KatRunes, including')
  .split('extension/desktop rune send not wired').join('extension/desktop KatRune send not wired')
  .split('Review rune send').join('Review KatRune send')
  .split('once a rune is selected').join('once a KatRune is selected')
  .split('see every rune.').join('see every KatRune.')
  .split('+" runes."]').join('+" KatRunes."]')
  .split('No KatKatRune balances').join('No KatRune balances')
  .split('enter a rune id (block:tx) or name to mint').join('enter a KatRune id (block:tx) or name to mint')
  .split('txid i0 / rune id').join('txid i0 / KatRune id')
  .split('Open rune ').join('Open KatRune ')
  .split('rune balance(s)').join('KatRune balance(s)')
  .split('for this rune.').join('for this KatRune.')
  .split('open mint terms for this rune').join('open mint terms for this KatRune')
  .split('no rune "').join('no KatRune "')
  .split('a rune UTXO is deep').join('a KatRune UTXO is deep')
  .split('rune etch/mint use buildRunePacket').join('KatRune forge (etch/mint) uses buildRunePacket')
  .split('"Rune: "').join('"KatRune: "')
  .split('Rune-Etched Jacket Set').join('KatRune-Forged Jacket Set');
const staticHtml = html.replace(/<script>[\s\S]*?<\/script>/g, '');
if (/<iframe[\s>]/.test(staticHtml) || staticHtml.includes('srcdoc=')) {
  throw new Error('static iframe/srcdoc still present after native viewer splice; refusing to write');
}
const bytes = Buffer.byteLength(html);
if (bytes >= 1760000) { /* raised 1696->1760 KB 2026-12-29 Phase B: canonical guardian engine embedded verbatim (src/guardian-engine.js) + independent guardian probes; portal was 1,688,143 B */
  throw new Error(`index.html ${bytes} B exceeds 1192 KB single-file target (wallet modal+connected pill/dropdown+faucet+nav+inventory+fierce lion icons ~45 KB base64+composite weapon scene+armory tab+armory modules/shield+relay client hardening+downloads section+embedded wallet drawer+desktop connect+explorer gateway wiring; raised 378->388 KB 2026-12-16 for explorer/mempool gateway lookup + live status, portal was at 377,992 B; raised 388->404 KB 2026-12-17 for six-chain RTBNXH Gallery (32 on-chain links) + home faucet/gallery strip, portal was at 387,503 B; raised 404->420 KB 2026-12-17 for FORGE testnet signing workflow (prepare/wallet approval/broadcast/confirmation polling), portal was at 402,909 B; raised 420->430 KB 2026-12-17 for FORGE fair size-based fee model (tier UI + vB breakdown, src/forge-fees.js embedded), portal was at 419,686 B; raised 430->435 KB 2026-12-17 for FORGE real commit/reveal portal flow (payload packet, commit poll, reveal sign/broadcast/poll, resume), portal was at 426,928 B before fee-model embed; raised 435->437 KB 2026-12-17 for locked FORGE service fee 0.05 KAT/KB + etch 25 flat, portal 435,743 B; raised 437->455 KB 2026-12-17 for FORGE rune etch/mint live (runestone encoder, etch/mint forms, coin selection, indexer lookup/read-back), portal 452,231 B; raised 455->480 KB 2026-12-17 for wallet portfolio profile + ephemeral web wallet + Send, src/web-wallet.js embedded; raised 480->482 KB 2026-12-18 for Home live gateway stats, portal 480,816 B; raised 482->489 KB 2026-12-18 for rich wallet portfolio drawer (etchedKATRUNES + balances, assets counts, activity types, 15s auto-refresh, UNKNOWN offline), portal 485,107 B; raised 487->489 KB 2026-12-18 for live Runes/Inscriptions pages, portal 487,720 B; raised 489->493 KB 2026-12-18 for live Latest Inscriptions tiles from gateway /inscriptions + img-src gateway origin + faucet internal-retry wording, portal 491,797 B; raised 493->506 KB 2026-12-18 for KAT Markets UI (live /markets/listings, list/buy/cancel fail-closed wallet gap, src/markets-ui.js embedded), portal was 491,797 B; raised 506->516 KB 2026-12-18 for markets reconciliation (real signMarketPsbt list/buy/cancel construction: dummy+payment coin selection, runestone, broadcast, src/markets-ui.js), portal was 504,489 B; raised 516->524 KB 2026-12-18 for live inscription number/ID tiles + detail and latest-first KATRUNES rows/tiles with etching txid/mints/supply, portal was 514,105 B; raised 524->560 KB 2026-12-18 for built-in web wallet create/import/unlock (BIP39 wordlist + encrypted vault + FORGE packet signing in src/web-wallet.js); raised 560->578 KB 2026-12-18 for Bitcoin-style explorer (search/detail/latest blocks+txs/mempool in explorer gateway JS), portal was 559,253 B; raised 592->604 KB 2026-12-22 for portal fixes: isometric black/cyan mempool cubes, inscription viewer by content type (/content /preview /r), rune etch With Logo text/file panels, reconnecting-on-429/502 + reduced polling; raised 604->614 KB 2026-12-22 for sandboxed HTML/media/text reveal previews + rune logo etch metadata in lists/detail/portfolio, portal was 599,240 B; raised 614->640 KB 2026-12-22 for FORGE With Logo inscription chain (tag-5/declaration, gateway read-back) + built-in web wallet rune send approve/sign, portal was 608,160 B; raised 640->648 KB 2026-12-22 for .kat domains portal UI (search/resolve/claim via FORGE/My Domains), portal was 631,413 B; raised 648->656 KB 2026-12-22 for Armory live threat watch (mempool/reorg telemetry -> DEFENSIVE/FUSED banner, portal was 643,268 B); raised 656->668 KB 2026-12-23 for wallet balance auto-refresh (15s connected poll + post-faucet/send watch) and rune token tiles with logo/coin art in portfolio; raised 668->680 KB 2026-12-23 for security lockdown (idle auto-lock web wallet + hide-balances eye + drawer lock controls); raised 680->692 KB 2026-12-23 for coin selection (src/coin-select.js embedded in drawer+FORGE: protected-UTXO exclusion, descendant-depth<=20, congestion-reacting send fees), portal was 669,977 B; raised 692->704 KB 2026-12-24 for marketplace asset-preview cards/filter chips/collection grouping + async rune logo declaration rendering, portal was 689,080 B; raised 704->720 KB 2026-12-24 Ivan fixes: live difficulty/hashrate/ETA cards + draggable mempool cubes/drill + inscriptions Show More; raised 720->732 KB 2026-12-24 Satflow-style KATRUNES banner/stats/table/activity-feed (presentation only, indexer untouched); raised 732->734 KB 2026-12-24 KATORDINALS Indexer un-nest fix + indexer state/latest Preview-Content line (presentation only, indexer untouched), portal was 730,685 B; raised 734->752 KB 2026-12-24 .kat domain single-file websites (drop/paste/preview desktop-mobile/version/update/resolve sandboxed, domain site fee 8 KAT locked), portal 748,705 B; raised 752->758 KB 2026-12-25 paper wallet MORE + coin-type unification dual derivation/scan, portal 755,099 B; raised 758->782 KB 2026-12-25 .kat domain detail/share page (neat #domain/name.kat link, QR qrcode-generator core, copy/share, wallet Domains tab, site-parser preflight before 8 KAT charge), portal 757,064 B; raised 782->800 KB 2026-12-25 Data Trust info bubble + browser wallet HD/gold-card redesign (asset tabs/filter pills/protected-UTXO explain/action grid/bottom nav, handlers preserved), portal 781,016 B; raised 800->816 KB 2026-12-25 browser wallet interaction pass (Welcome/Get Started, 4-step HD onboarding password/recovery press-hold/verify tap-order/address type, network/account/address bottom sheets, modular Send stages/success, copy toast, reduced-motion), portal 792,513 B; raised 816->864 KB 2026-12-25 Send mechanics completion (recipient checksum/.kat resolve/Paste/Scan, available+MAX after fee, Slow/Avg/Fast/Custom tiles+sheet, review/sign/pending/uncertain states, Receive QR/share, History rows/detail), portal 813,593 B; raised 864->884 KB 2026-12-25 .kat Domains Indexer tab (Claim/My Domains/Indexer/All Claimed sub-tabs, search/filter/sort cards, sandboxed scaled previews, fullscreen viewer modal+Fullscreen API, local hide list), portal 853,441 B; raised 884->912 KB 2026-12-25 .kat publish wizard/detail tabs/exact-viewport srcdoc preview/QR open route/local draft (never-silent Publish), portal 870,362 B; raised 912->956 KB 2026-12-25 UniSat-style Forge order UI (protocol pills incl Names .kat, file two-column + Advanced/receiving/fee cards+slider, Inscribing Order modal Payment->Result->Start wired to existing Approve/Sign, Local Orders localStorage, bulk queue, honest NOT LIVE delegate/parent-child/reinscription), portal was 905,255 B; raised 956->972 KB 2026-12-25 domain publish clarity + funded-commit RETRY REVEAL recovery (guided Commit/Reveal prompts, timeline, local recovery record, funded-commit reconstruction scan, named broadcast errors), portal was 945,337 B; raised 972->1040 KB 2026-12-26 UniSat-style browser wallet rebuild (Home/Assets/Discover/Settings views, KATORDINALS grid + rune rows, in-wallet inscription/KatRune detail, UTXO manager, address book, structured send review/success) + real network selector (Bitcoin Testnet4 via mempool.space Esplora: tb1p derive/balance/UTXO/history/send, Fractal Testnet NOT CONFIGURED evidence, mainnets locked NOT LIVE), portal was 961,886 B; raised 1040->1088 KB 2026-12-26 for FORGE in-browser compression (src/forge-compress.js embedded: image/SVG/audio/video/3D/text compress-to-fit panel in the Forge order UI, oversized uploads compress instead of failing), portal was 1,028,814 B; raised 1088->1104 KB 2026-12-26 for the Mempool panel redesign (src/mempool-ui.js embedded: projected/confirmed cubes, 4-tier fee band, DigiShield difficulty card, vsize treemap Goggles, session incoming graph, replacements, recent-tx table), portal was 1,095,312 B; raised 1104->1168 KB 2026-12-26 for the Mempool expansion (seven sub-tabs: Dashboard/Fee Priority (RBF)/Mining/Network/Graphs/Blocks/About) + six-network switcher with mempool.space-style external API adapters in src/mempool-ui.js, portal was 1,141,941 B; raised 1168->1192 KB 2026-12-26 for KATLAS (src/katlas-ui.js embedded: world map + claim via FORGE + canvas voxel viewer + build editor + presence client, panel + CSS), portal was 1,177,274 B; raised 1192->1216 KB 2026-12-26 for P6 Explorer rebuild (BlockExplorer-style sub-views + production-cost evaluation, src/explorer-ui.js + src/kat-evaluation.js embedded), portal was 1,203,889 B; raised 1216->1232 KB 2026-12-26 for the UniSat-style KATRUNES table (Name/Progress/6h Mints/Holders/Transactions/Action + search + All/Mintable/Finished + 1h/6h/24h filters + Show More) and the FORGE Mint rune picker (short logo+name+runeid dropdown, selected-rune progress note, Search-runes text wall removed), portal was 1,203,889 B; raised 1232->1264 KB 2026-12-26 for KATLAS made real (src/katlas-ui.js rewire: client-side claim/build indexer over /inscriptions + /content with localStorage parse cache, unlock math from block height, default map window X/Y 4930-5070, Bitmap-style browse cards + districts + activity), portal was 1,261,199 B; raised 1264->1280 KB 2026-12-26 for the KATLAS validated evidence model (portal local index + src/katlas.js mirror: confirmed-only claims, unlock-at-claim-height rejection, mempool PENDING state, coverage line, district unlocked counts), portal was 1,265,684 B; raised 1280->1312 KB 2026-12-26 for the KATLAS sunset city viewer (raw WebGL2 instanced voxel city in src/katlas-ui.js: chunk loading, WASD/twin-stick, tap raycast, adaptive pixel ratio, real FPS readout, WebGL fallback), portal was 1,290,108 B; raised 1312->1376 KB 2026-12-26 for the KATLAS voxel character generator (8 trait layers / 145,152,000 combinations, deterministic voxel model + WebGL2 preview + FORGE claim flow in src/katlas-ui.js, character registry in src/katlas.js, wallet Characters tab), portal was 1,304,424 B; raised 1376->1440 KB 2026-12-26 for the KATLAS mega-scope (beginner guided plot claim + character names + clothing expansion with headwear/footwear layers / 217,479,168,000 combinations incl. the REMIXED families + renderer v2 + Citizens sub-tab + map legibility patterns/legend/frontier, wallet character mirror extended), portal was 1,412,489 B; raised 1440->1504 KB 2026-12-26 for the KATLAS full-screen 3D build editor (instanced WYSIWYG renderer + procedural materials atlas + beginner tool bar/tree stamp/fill + local drafts + in-editor price card in src/katlas-ui.js, Water block in src/katlas.js) and the concurrent Citizens claim-flow progress card, portal was 1,433,184 B; raised 1504->1568 KB 2026-12-26 for the Citizens claim-flow completion (persistent FORGE progress card + claim recovery in src/katlas-ui.js) landing alongside the build editor, portal was 1,490,399 B; raised 1568->1600 KB 2026-12-26 for the KATLAS Guest Ghost (ghost join + guest kick + ghost model mirror + citizens/guests presence counts in src/katlas-ui.js) landing on the local build editor + trading + DeWayn-generators tree at 1,567,876 B; raised 1600->1632 KB 2026-12-26 for the KATLAS build generator (8 procedural style families x seeds/params in the build editor, src/katlas-generate.js mirrored into src/katlas-ui.js + generator panel); raised 1664->1696 KB 2026-12-26 for the KATLAS walk view (fullscreen ground-level visiting: third/first person, person-scale 2-block avatars, editor-renderer reuse, presence-driven walking in src/katlas-ui.js + walk panel/CSS in the builder); raised 1632->1664 KB 2026-12-26 for the engine-studio fix wave (bridge handshake state machine + verbose spec validator + game-wave removal from Citizens lists + card containment in src/katlas-ui.js) and the bridge-mediated studio exports (SVG export 8 KAT paid flow + paid-delivery recovery + svg-export receipt parsing in src/katlas-ui.js, export hooks in the three studio bridges), portal was at 1,595,698 B; refusing to write`);
}
writeFileSync(indexPath, html);
/* Lite copy is byte-identical: the single file IS the portal. */
const litePath = join(root, '..', '8ie8ie-portal-lite.html');
writeFileSync(litePath, html);
/* GitHub Pages publishes docs/ (main branch, /docs folder), so docs/
 * is a GENERATED copy of website/ — never hand-edit it, or the live
 * site drifts from the portal DeWayn approved on his phone.
 * docs/CNAME is the one exception: GitHub writes it when the custom
 * domain (8ie8ieengine.xyz) is set in Settings > Pages, so this
 * script must never create, overwrite, or delete it. */
const docsDir = join(root, 'docs');
mkdirSync(docsDir, { recursive: true });
writeFileSync(join(docsDir, 'index.html'), html);
for (const sibling of ['inscription.html', 'prototype-v2.1.html', 'kat-emblem.webp', 'tv.html', 'paper-wallet.html', 'rare-sats.html', 'rare-sats-snapshot.json', 'rare-sats-history.json', 'nft-market.html', 'gateway-failover.js', 'check-site.mjs', 'p/index.html', 'd/index.html']) {
  const from = join(root, 'website', sibling);
  if (existsSync(from)) {
    mkdirSync(dirname(join(docsDir, sibling)), { recursive: true });
    copyFileSync(from, join(docsDir, sibling));
  }
}
/* Drift guard (KAT-2026-024): generated duplicates must be
   byte-identical or the build fails; guardian engine stamp required. */
for (const sibling of ['index.html', 'gateway-failover.js', 'check-site.mjs']) {
  const a = readFileSync(join(root, 'website', sibling));
  const b = readFileSync(join(docsDir, sibling));
  if (!a.equals(b)) throw new Error(`docs/${sibling} drifted from website/${sibling}`);
}
if (!html.includes('GUARDIAN ENGINE guardian-engine/') ||
    (html.match(/BEGIN GENERATED GUARDIAN ENGINE JS/g) || []).length !== 1)
  throw new Error('guardian engine stamp/block missing or duplicated in portal');
console.log(`built ${indexPath}: ${bytes} B KAT emblem boot + red/black theme + native lion viewer x3 + inscription/KatRune detail pages, sandboxed-HTML preview iframe (allow-scripts only, exact-byte srcdoc + gateway origin); lite copy identical ${litePath}: ${bytes} B; docs/ (GitHub Pages) synced byte-identical, docs/CNAME untouched`);
