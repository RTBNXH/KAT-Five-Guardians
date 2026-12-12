#!/usr/bin/env node
/* Generate the NATIVE inline lion viewer into website/index.html.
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

function viewerHtml(instance, idAttr, extraClass, label) {
  const chips = lions.map((l) =>
    `<button type="button" data-lv-lion="${l.id}" aria-pressed="${l.id === 'forge'}" ` +
    `style="--glow:${l.glow}" aria-label="Focus ${l.name}, ${l.part}">${l.name}</button>`).join('');
  return `<div class="lion-viewer ${extraClass}"${idAttr} data-lion-viewer="${instance}" role="group" aria-label="${label}">` +
    `<canvas class="lv-canvas" width="720" height="520" aria-label="Native 2D view of the five guardian lions. Tap a lion to select it; drag to rotate the ring."></canvas>` +
    `<div class="lv-bar"><button type="button" class="btn hot" data-lv="fuse">Fuse into Katordi</button>` +
    `<button type="button" class="btn" data-lv="reverse">Reverse</button>` +
    `<input type="range" data-lv="slider" min="0" max="1000" value="0" aria-label="Fusion progress">` +
    `<span class="lv-status" data-lv="status" aria-live="polite">SEPARATE · p=0.00 · FORGE</span></div>` +
    `<div class="lv-chips" role="group" aria-label="Focus a lion">${chips}</div></div>`;
}

/* Inscriptions: native status panel instead of an iframe viewer.
   Honest states only — 0 inscriptions on the proof chain, viewer
   build is local, operational state UNKNOWN without a gateway. */
const inscriptionPanel =
  `<div class="insc-native" role="group" aria-label="Inscription viewer status">` +
  `<div class="insc-native-head"><b>Five Guardians — Tier A inscription viewer</b>` +
  `<span class="hg-tag">PLACEHOLDER · MODEL PENDING</span></div>` +
  `<p>Native status panel (single-file portal — no embedded frame). ` +
  `The Tier A standalone viewer build is 4,529 bytes with zero external dependencies; ` +
  `placeholder lions, final 3D models by DeWayn. It is a local build, ` +
  `<b>not inscribed</b> on the regtest proof chain (0 inscriptions, 2026-12-12). ` +
  `Operational state: <b>UNKNOWN</b> without a verified gateway — no ownership, ` +
  `listing, or live claim is made.</p>` +
  `<div class="lv-chips" role="group" aria-label="Lion inscription slots">` +
  lions.map((l) =>
    `<button type="button" data-goto="guardians" data-lion="${l.id}" style="--glow:${l.glow}" ` +
    `aria-label="Open ${l.name} in Guardians">${l.name}</button>`).join('') +
  `</div></div>`;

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
@media(max-width:560px){.lv-canvas{height:min(58vh,500px);min-height:340px}.lion-viewer.lv-home .lv-canvas{height:min(52vh,390px);min-height:310px}.lv-bar .btn{flex:1 1 40%}}
`;

/* Generated JS: plain string (no template interpolation inside) so
   the emitted code is exactly what is reviewed here. Lion data +
   duration are injected from data/guardians.json above. */
const viewerJs = `
/* Native inline lion viewer — generated by tools/build-website.mjs
   from data/guardians.json (schema 1.1.0). No iframe, no srcdoc,
   no sibling file, no WebGL: dimensional 2D canvas lions that
   render in the single-file mobile preview. Home + Guardians
   instances share one state; detail panel focus syncs via
   window.__lionViewerFocus; tap/chip select syncs back through
   window.__selectLion. Placeholder lions — model pending. */
(function(){
"use strict";
var LIONS=__LION_DATA__;
var DUR=__DURATION__;
var state={p:0,target:0,sel:"forge",rot:0,last:0};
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
  var s=state.p<=0?"SEPARATE":state.p>=1?"KATORDI ACTIVE":
    state.target>state.p?"ASSEMBLING":"DISASSEMBLING";
  var sel=LIONS.filter(function(l){return l.id===state.sel;})[0];
  return "Native 2D viewer · "+s+" · p="+state.p.toFixed(2)+
    " · "+(sel?sel.name:"")+" · placeholder lions, model pending";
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
function draw(inst,t){
  var c=inst.canvas,x=inst.ctx;
  if(!x)return;
  var w=c.clientWidth,h=c.clientHeight;
  if(!w||!h)return;
  var dpr=Math.min(window.devicePixelRatio||1,2);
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
    x.fillText("KATORDI",cx,Math.max(24,sov.sy-scale*2.1));
    x.restore();
  }
  qs.slice().sort(function(a,b){return a.z-b.z;}).forEach(function(q){
    drawLion(x,q.sx,q.sy,q.s,q.l,t,q.m);});
}
function frame(ts){
  requestAnimationFrame(frame);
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
    'KAT Five Guardians native lion viewer — tap a lion, Fuse into Katordi'),
  [srcdocBlock('HOME')]);
splice('GUARDIANS NATIVE LION VIEWER',
  viewerHtml('guardians', ' id="g-viewer"', '',
    'KAT Five Guardians native lion viewer — tap a lion, Fuse into Katordi'),
  [srcdocBlock('GUARDIANS')]);
splice('INSCRIPTION NATIVE STATUS PANEL', inscriptionPanel,
  [srcdocBlock('INSCRIPTION')]);

{
  const begin = '/* BEGIN GENERATED NATIVE LION VIEWER CSS — via tools/build-website.mjs; do not hand-edit */';
  const end = '/* END GENERATED NATIVE LION VIEWER CSS */';
  const wrapped = `${begin}${viewerCss}${end}\n`;
  const b = html.indexOf(begin), e = html.indexOf(end);
  if (b >= 0 && e > b) {
    html = html.slice(0, b) + wrapped + html.slice(e + end.length).replace(/^\n/, '');
  } else if (html.includes('</style>')) {
    html = html.replace('</style>', () => wrapped + '</style>');
  } else {
    throw new Error('no </style> for generated viewer CSS');
  }
}

{
  const begin = '<!-- BEGIN GENERATED NATIVE LION VIEWER JS — via tools/build-website.mjs; do not hand-edit -->';
  const end = '<!-- END GENERATED NATIVE LION VIEWER JS -->';
  const wrapped = `${begin}\n<script>${viewerJs}</script>\n${end}\n`;
  const b = html.indexOf(begin), e = html.indexOf(end);
  if (b >= 0 && e > b) {
    html = html.slice(0, b) + wrapped + html.slice(e + end.length).replace(/^\n/, '');
  } else if (html.includes('</body>')) {
    html = html.replace('</body>', () => wrapped + '</body>');
  } else {
    throw new Error('no </body> for generated viewer JS');
  }
}

/* No frames at all now: CSP forbids them outright. */
html = html.replace("frame-src 'self' about:;", "frame-src 'none';")
           .replace("frame-src 'self';", "frame-src 'none';");

if (/<iframe[\s>]/.test(html) || html.includes('srcdoc=')) {
  throw new Error('iframe/srcdoc still present after native viewer splice; refusing to write');
}
const bytes = Buffer.byteLength(html);
if (bytes >= 200000) {
  throw new Error(`index.html ${bytes} B exceeds 200 KB single-file target; refusing to write`);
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
for (const sibling of ['inscription.html', 'prototype-v2.1.html']) {
  const from = join(root, 'website', sibling);
  if (existsSync(from)) copyFileSync(from, join(docsDir, sibling));
}
console.log(`built ${indexPath}: ${bytes} B native lion viewer x2 + inscription status panel, no iframe/srcdoc; lite copy identical ${litePath}: ${bytes} B; docs/ (GitHub Pages) synced byte-identical, docs/CNAME untouched`);
