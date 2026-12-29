#!/usr/bin/env node
/* Build prototype-v2.1.html from prototype-v2.html + src/katordi-loader.js.
 *
 * SINGLE SOURCE OF TRUTH for the embedded loader: the loader block in
 * the output is generated verbatim from src/katordi-loader.js. Never
 * hand-edit the embedded copy in prototype-v2.1.html — edit the source
 * loader and rerun this script, or the two copies will drift.
 *
 * Deterministic/idempotent: same inputs -> same output bytes; running
 * it on its own output (markers present) reproduces it exactly.
 * Embedded metadata JSON bytes are carried over untouched and asserted
 * identical before/after (data unchanged; only loader behavior changed).
 *
 * Usage: node tools/build-prototype.mjs [--input prototype-v2.html]
 *                                       [--output prototype-v2.1.html]
 *                                       [--loader src/katordi-loader.js]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? resolve(process.argv[i + 1]) : join(root, fallback);
};
const inputPath = arg('input', 'prototype-v2.html');
const outputPath = arg('output', 'prototype-v2.1.html');
const loaderPath = arg('loader', 'src/katordi-loader.js');

const BEGIN = '/* BEGIN GENERATED LOADER — from src/katordi-loader.js via tools/build-prototype.mjs; do not hand-edit */';
const END = '/* END GENERATED LOADER */';
const LEGACY_START = '/* KAT metadata loader.';
const LEGACY_END = "})(typeof window !== 'undefined' ? window : globalThis);";

const html = readFileSync(inputPath, 'utf8');
const loader = readFileSync(loaderPath, 'utf8').replace(/\s+$/, '\n');
if (loader.includes('</script>')) throw new Error('loader source contains </script>; cannot embed verbatim');

const metaOf = (h) => {
  const m = h.match(/<script type="application\/json" id="meta">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('embedded metadata <script id="meta"> not found');
  return m[1];
};
const metaBefore = metaOf(html);

let start, end;
const b = html.indexOf(BEGIN), e = html.indexOf(END);
if (b >= 0 && e > b) { start = b; end = e + END.length; }
else {
  start = html.indexOf(LEGACY_START);
  const le = html.indexOf(LEGACY_END, start);
  if (start < 0 || le < 0) throw new Error('embedded loader block not found (no markers, no legacy span)');
  end = le + LEGACY_END.length;
}

let out = html.slice(0, start) + BEGIN + '\n' + loader + END + html.slice(end);

/* Focus handling, generated here (never hand-edited in the output):
   ?focus=<lion-id> / #focus=<lion-id> preselects a lion, and the portal
   can retarget live via postMessage {type:'kat-focus',id}. Selection
   uses the viewer's own sel/pick machinery, so the camera genuinely
   focuses the chosen lion while all five remain visible. */
const FOCUS_BEGIN = '/* BEGIN GENERATED FOCUS — from tools/build-prototype.mjs; do not hand-edit */';
const FOCUS_END = '/* END GENERATED FOCUS */';
const FOCUS_BLOCK = FOCUS_BEGIN + `
(function(){var IDS=['forge','sentinel','pulse','nexus','sovereign'];
function focus(id){var i=IDS.indexOf(id);if(i<0)return;sel=i;ui();}
try{var q=new URLSearchParams(location.search).get('focus')||(location.hash.match(/focus=([a-z]+)/)||[])[1];
var i=IDS.indexOf(q);if(i>=0)sel=i;}catch(e){}
addEventListener('message',function(e){if(e.origin&&location.origin&&e.origin!==location.origin)return;if(e.data&&e.data.type==='kat-focus')focus(e.data.id);});
})();
` + FOCUS_END;
{
  const fb = out.indexOf(FOCUS_BEGIN), fe = out.indexOf(FOCUS_END);
  if (fb >= 0 && fe > fb) {
    out = out.slice(0, fb) + FOCUS_BLOCK + out.slice(fe + FOCUS_END.length);
  } else {
    const boot = 'if(init()){ui();requestAnimationFrame(frame)}';
    const at = out.indexOf(boot);
    if (at < 0) throw new Error('viewer boot line not found; cannot inject focus block');
    out = out.slice(0, at) + FOCUS_BLOCK + '\n' + out.slice(at);
  }
}
/* 2D fallback, generated here (never hand-edited in the output):
   DeWayn's phone showed a blank frame where the 3D lions should
   render — WebGL unavailable/context-lost/init-throwing in that
   browser left a white/blank canvas with no status. This block wraps
   init/frame: any WebGL failure switches to a 2D canvas overlay that
   draws the five lions dimensionally from the same metadata (colors,
   names, ring -> fused pose positions), so the fusion slider and
   Fuse/Reverse still animate them, and the status line says so
   instead of going blank. UI (chips/buttons) renders before init is
   even attempted, and a boot guard surfaces early script errors in
   the status line rather than a silent blank page. */
const GUARD_BEGIN = '<!-- BEGIN GENERATED BOOT GUARD — from tools/build-prototype.mjs; do not hand-edit -->';
const GUARD_END = '<!-- END GENERATED BOOT GUARD -->';
const GUARD_BLOCK = GUARD_BEGIN + `
<script>addEventListener('error',function(e){var s=document.getElementById('st');
if(s&&!s.textContent)s.textContent='Viewer error: '+((e&&e.message)||'failed to start')+' — controls below still available';});</script>
` + GUARD_END;
{
  const gb = out.indexOf(GUARD_BEGIN), ge = out.indexOf(GUARD_END);
  if (gb >= 0 && ge > gb) {
    out = out.slice(0, gb) + GUARD_BLOCK + out.slice(ge + GUARD_END.length);
  } else {
    const metaAt = out.indexOf('<script type="application/json" id="meta">');
    if (metaAt < 0) throw new Error('metadata script not found; cannot inject boot guard');
    out = out.slice(0, metaAt) + GUARD_BLOCK + '\n' + out.slice(metaAt);
  }
}
const FALLBACK_BEGIN = '/* BEGIN GENERATED 2D FALLBACK — from tools/build-prototype.mjs; do not hand-edit */';
const FALLBACK_END = '/* END GENERATED 2D FALLBACK */';
const FALLBACK_BLOCK = FALLBACK_BEGIN + `
(function(){
var glInit=init,glFrame=frame,mode2d=false,c2=null,x2=null,last2=0,scr=[];
var STATUS='2D fallback \\u2014 WebGL unavailable in this browser';
function rgb(a,al){return 'rgba('+Math.round(a[0]*255)+','+Math.round(a[1]*255)+','+Math.round(a[2]*255)+','+(al===undefined?1:al)+')';}
function ensureCanvas(){
  if(c2)return x2;
  c2=document.createElement('canvas');c2.id='c2d';
  c2.setAttribute('aria-label','2D fallback view of the five guardian lions');
  c2.style.cssText='position:fixed;inset:0;width:100%;height:100%;display:none;background:#0b0e14;touch-action:none';
  c.parentNode.insertBefore(c2,c.nextSibling);
  try{x2=c2.getContext('2d');}catch(e){x2=null;}
  c2.addEventListener('pointerdown',function(e){
    var best=-1,bd=1e9;
    for(var i=0;i<scr.length;i++){var dx=e.clientX-scr[i][0],dy=e.clientY-scr[i][1],d=dx*dx+dy*dy;
      if(d<bd&&d<scr[i][2]*scr[i][2]*2.6){bd=d;best=i;}}
    if(best>=0)pick(best);
  });
  return x2;
}
function startFallback(){
  mode2d=true;ensureCanvas();
  if(c2)c2.style.display='block';
  $('st').textContent=STATUS;
}
function stopFallback(){mode2d=false;if(c2)c2.style.display='none';}
init=function(){
  try{
    var ok=glInit();
    if(ok&&gl&&!(gl.isContextLost&&gl.isContextLost())){stopFallback();return 1;}
  }catch(e){}
  startFallback();return 1;
};
frame=function(ts){
  if(mode2d){fallbackFrame(ts);return;}
  try{glFrame(ts);}catch(e){startFallback();}
};
c.addEventListener('webglcontextlost',function(){startFallback();});
function lion(x,sx,sy,s,g,i,t,m){
  var dir=sx<x.canvas._cx?1:-1,dim=owned[i]?1:.35;
  x.save();x.globalAlpha=dim;
  x.fillStyle='rgba(0,0,0,.45)';
  x.beginPath();x.ellipse(sx,sy+s*.95,s*1.05,s*.2,0,0,7);x.fill();
  x.translate(sx,sy);x.rotate(m*(i===0?-.45:i===1?.45:0));
  x.strokeStyle=rgb(g.col);x.lineWidth=s*.14;x.lineCap='round';
  x.beginPath();x.moveTo(-dir*s*.85,-s*.1);
  x.quadraticCurveTo(-dir*s*1.35,-s*.55,-dir*s*1.15,-s*1.05+Math.sin(t*2+i)*s*.06);x.stroke();
  x.fillStyle=rgb(g.em);x.beginPath();
  x.arc(-dir*s*1.15,-s*1.08+Math.sin(t*2+i)*s*.06,s*.15,0,7);x.fill();
  x.fillStyle=rgb(g.col);
  [-.62,-.25,.3,.68].forEach(function(lx){
    x.fillRect(dir*lx*s-s*.11,s*.32,s*.22,s*.62);
    x.fillRect(dir*lx*s-s*.13,s*.86,s*.3,s*.13);
  });
  var bg=x.createLinearGradient(0,-s*.75,0,s*.55);
  bg.addColorStop(0,rgb(g.tr));bg.addColorStop(.55,rgb(g.col));
  bg.addColorStop(1,rgb(g.col.map(function(v){return v*.55;})));
  x.fillStyle=bg;x.strokeStyle=rgb(g.em,.85);x.lineWidth=s*.045;
  x.beginPath();x.ellipse(0,-s*.08,s*1.02,s*.58,0,0,7);x.fill();x.stroke();
  x.fillStyle=rgb(g.em,.9);
  x.beginPath();x.ellipse(dir*s*.18,-s*.05,s*.3,s*.34,0,0,7);x.fill();
  x.fillStyle='rgba(255,255,255,.9)';
  x.beginPath();x.arc(dir*s*.18,-s*.05,s*.12,0,7);x.fill();
  var hx=dir*s*1.02,hy=-s*.52,hr=s*.52;
  x.fillStyle=rgb(g.col);
  for(var k=0;k<12;k++){var a=k*Math.PI/6+Math.sin(t*1.4+i)*.03;
    x.beginPath();
    x.moveTo(hx+Math.cos(a)*hr*.82,hy+Math.sin(a)*hr*.82);
    x.lineTo(hx+Math.cos(a+.26)*hr*1.28,hy+Math.sin(a+.26)*hr*1.28);
    x.lineTo(hx+Math.cos(a+.52)*hr*.82,hy+Math.sin(a+.52)*hr*.82);
    x.closePath();x.fill();}
  x.strokeStyle=rgb(g.em);x.lineWidth=s*.06;
  x.beginPath();x.arc(hx,hy,hr*.92,0,7);x.stroke();
  var fg=x.createRadialGradient(hx-hr*.3,hy-hr*.35,hr*.1,hx,hy,hr);
  fg.addColorStop(0,rgb(g.tr));fg.addColorStop(1,rgb(g.col));
  x.fillStyle=fg;x.beginPath();x.arc(hx,hy,hr*.78,0,7);x.fill();
  x.fillStyle=rgb(g.col);
  [-1,1].forEach(function(e2){
    x.beginPath();
    x.moveTo(hx+e2*hr*.55,hy-hr*.62);x.lineTo(hx+e2*hr*.82,hy-hr*1.08);
    x.lineTo(hx+e2*hr*.18,hy-hr*.82);x.closePath();x.fill();
  });
  x.fillStyle=rgb(g.em);
  x.shadowColor=rgb(g.em);x.shadowBlur=s*.22;
  [-1,1].forEach(function(e2){
    x.beginPath();x.arc(hx+e2*hr*.3,hy-hr*.12,hr*.1,0,7);x.fill();
  });
  x.shadowBlur=0;
  x.fillStyle=rgb(g.tr);
  x.beginPath();x.ellipse(hx,hy+hr*.34,hr*.4,hr*.27,0,0,7);x.fill();
  x.fillStyle='#14100c';
  x.beginPath();x.ellipse(hx,hy+hr*.22,hr*.13,hr*.09,0,0,7);x.fill();
  x.strokeStyle='rgba(10,8,6,.8)';x.lineWidth=s*.035;
  x.beginPath();x.moveTo(hx,hy+hr*.3);x.lineTo(hx,hy+hr*.46);
  x.moveTo(hx,hy+hr*.46);x.quadraticCurveTo(hx-hr*.16,hy+hr*.58,hx-hr*.3,hy+hr*.5);
  x.moveTo(hx,hy+hr*.46);x.quadraticCurveTo(hx+hr*.16,hy+hr*.58,hx+hr*.3,hy+hr*.5);
  x.stroke();
  x.restore();
  x.save();x.globalAlpha=dim;
  if(sel===i){x.strokeStyle=rgb(g.em);x.lineWidth=2.5;
    x.beginPath();x.arc(sx,sy-s*.25,s*1.55,0,7);x.stroke();}
  x.textAlign='center';
  x.font='700 '+Math.max(10,s*.34)+'px system-ui,sans-serif';
  x.fillStyle='#e8ecf3';x.fillText(g.n,sx,sy+s*1.42);
  x.font='500 '+Math.max(8,s*.25)+'px system-ui,sans-serif';
  x.fillStyle=rgb(g.em);x.fillText(g.part.toUpperCase(),sx,sy+s*1.72);
  x.restore();
}
function draw2d(t){
  var dpr=Math.min(window.devicePixelRatio||1,2);
  var w=c2.clientWidth||window.innerWidth,h=c2.clientHeight||window.innerHeight;
  if(c2.width!==Math.round(w*dpr)||c2.height!==Math.round(h*dpr)){
    c2.width=Math.round(w*dpr);c2.height=Math.round(h*dpr);}
  var x=x2;x.setTransform(dpr,0,0,dpr,0,0);
  var bg=x.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#11182a');bg.addColorStop(.6,'#0b0e14');bg.addColorStop(1,'#070a10');
  x.fillStyle=bg;x.fillRect(0,0,w,h);
  var panelH=($('panel')&&$('panel').offsetHeight)||0;
  var avail=Math.max(180,h-panelH),cx=w/2,ground=avail*.94;
  var scale=Math.min(w/12.6,avail/10.6);
  x.canvas._cx=cx;
  x.strokeStyle='rgba(120,150,200,.16)';x.lineWidth=1;
  for(var gy=0;gy<=5;gy++){var yy=ground-gy*scale*1.7;
    x.beginPath();x.moveTo(0,yy);x.lineTo(w,yy);x.stroke();}
  x.strokeStyle='rgba(232,184,74,'+(.3*(1-ss(0,.5,p)))+')';x.lineWidth=1.6;
  x.beginPath();x.ellipse(cx,ground-1.2*scale,5*scale,1.15*scale,0,0,7);x.stroke();
  var ps=[0,1,2,3,4].map(function(i){return pose(i,t);});
  var scr2=ps.map(function(pp,i){
    var m=ss(W[i][0],W[i][1],p),sc=lerp(1,F[i].s,m);
    var depth=1/(1+Math.max(0,pp.pos[2]+4)*.035);
    return {i:i,m:m,sx:cx+pp.pos[0]*scale,
      sy:ground-pp.pos[1]*scale+pp.pos[2]*scale*.16,
      s:scale*.92*sc*depth,z:pp.pos[2]};
  });
  scr=[];scr2.forEach(function(q){scr[q.i]=[q.sx,q.sy,q.s*1.5];});
  var lk=ss(.83,.96,p);
  if(lk>.01){
    x.save();x.globalAlpha=lk;
    x.strokeStyle='rgba(255,204,64,.85)';x.lineWidth=2.5;
    x.beginPath();
    [4,0,2,1,3].forEach(function(i,j){
      if(j===0)x.moveTo(scr2[i].sx,scr2[i].sy);
      else x.lineTo(scr2[i].sx,scr2[i].sy);});
    x.stroke();
    x.font='800 '+Math.max(13,scale*.5)+'px system-ui,sans-serif';
    x.textAlign='center';x.fillStyle='#ffcc40';
    x.fillText('KATORDI',cx,Math.max(24,scr2[4].sy-scale*2.1));
    x.restore();
  }
  scr2.slice().sort(function(a,b){return a.z-b.z;}).forEach(function(q){
    lion(x,q.sx,q.sy,q.s,G[q.i],q.i,t,q.m);
  });
}
function fallbackFrame(ts){
  requestAnimationFrame(frame);
  var t=ts/1000,dt=last2?Math.min(.05,t-last2):0;last2=t;
  if(!elig())pT=0;
  if(!drag){p+=Math.sign(pT-p)*Math.min(Math.abs(pT-p),dt/KD.timeline.duration_s);
    $('sl').value=Math.round(p*1000);}
  if(x2){try{draw2d(t);}catch(e){}}
  var st=!elig()?(p>0?'DEGRADED':'LOCKED: all 5 guardians must be owned to form Katordi')
    :p<=0?'SEPARATE':p>=1?'KATORDI PREVIEW — NOT EARNED':pT>p?'ASSEMBLING PREVIEW — NOT EARNED':'DISASSEMBLING PREVIEW — NOT EARNED';
  $('st').textContent=STATUS+' | '+st+' | p='+p.toFixed(2);
}
})();
` + FALLBACK_END;
{
  const fb = out.indexOf(FALLBACK_BEGIN), fe = out.indexOf(FALLBACK_END);
  const BOOT_OLD = 'if(init()){ui();requestAnimationFrame(frame)}';
  const BOOT_NEW = "try{ui()}catch(e){var _s=$('st');if(_s&&!_s.textContent)_s.textContent='Viewer UI error \\u2014 status unavailable'}"
    + 'try{if(init())requestAnimationFrame(frame)}'
    + "catch(e){$('st').textContent='2D fallback \\u2014 WebGL unavailable in this browser'}";
  if (fb >= 0 && fe > fb) {
    out = out.slice(0, fb) + FALLBACK_BLOCK + out.slice(fe + FALLBACK_END.length);
  } else {
    const at = out.indexOf(BOOT_OLD);
    if (at < 0 && !out.includes(BOOT_NEW)) throw new Error('viewer boot line not found; cannot inject 2D fallback');
    const anchor = at >= 0 ? at : out.indexOf(BOOT_NEW);
    out = out.slice(0, anchor) + FALLBACK_BLOCK + '\n' + out.slice(anchor);
  }
  if (out.includes(BOOT_OLD)) out = out.replace(BOOT_OLD, BOOT_NEW);
  else if (!out.includes(BOOT_NEW)) throw new Error('viewer boot line not found; cannot guard boot');
}

/* v2.1: behavior changed (hardened loader), data did not. */
out = out.replace('Fusion Prototype</title>', 'Fusion Prototype v2.1</title>');
out = out.replace('&middot; prototype</b>', '&middot; prototype v2.1</b>');


/* Security hardening (audit 2026-12-12), generated:
   - CSP meta (none existed): no external anything.
   - ui() innerHTML -> safe DOM: metadata name/role/part are free text;
     interpolating them into innerHTML was an XSS sink if metadata were
     ever attacker-controlled. Replaced with createElement/textContent. */
{
  const CSP = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">';
  if (!out.includes('Content-Security-Policy')) {
    const at = out.indexOf('<meta charset');
    const end = at >= 0 ? out.indexOf('>', at) + 1 : out.indexOf('<head>') + 6;
    if (end <= 0) throw new Error('head not found; cannot inject CSP');
    out = out.slice(0, end) + '\n' + CSP + out.slice(end);
  }
  const UI_OLD = /function ui\(\)\{\$\('chips'\)\.innerHTML=[\s\S]*?\$\('wl'\)\.innerHTML='';\}/;
  const UI_NEW = "function ui(){var box=$('chips');box.textContent='';G.forEach(function(g,i){var d=document.createElement('div');d.className='chip'+(sel==i?' on':'');var b=document.createElement('button');b.setAttribute('data-i',i);b.textContent=g.n;var br=document.createElement('br');var sm=document.createElement('small');sm.textContent=g.role+' \\u2192 '+g.part;b.appendChild(br);b.appendChild(sm);var lab=document.createElement('label');var cb=document.createElement('input');cb.type='checkbox';cb.setAttribute('data-o',i);cb.checked=!!owned[i];lab.appendChild(cb);lab.appendChild(document.createTextNode(' owned'+(owned[i]?'':' (unavailable)')));d.appendChild(b);d.appendChild(lab);box.appendChild(d);});var e=elig();$('fuse').disabled=!e;$('sl').disabled=!e;$('wl').textContent='';}";
  if (UI_OLD.test(out)) out = out.replace(UI_OLD, UI_NEW);
  else if (!out.includes("box.textContent='';G.forEach")) throw new Error('ui() not found; cannot harden innerHTML');
  if (out.includes('innerHTML')) throw new Error('innerHTML remains in prototype output; refusing');
}

if (metaOf(out) !== metaBefore) throw new Error('embedded metadata JSON changed during build; refusing to write');
writeFileSync(outputPath, out);
/* Website copy for the Guardians-tab embed: same generated bytes,
   written by this script so it can never drift from the root build. */
const websiteCopy = join(root, 'website', 'prototype-v2.1.html');
if (resolve(websiteCopy) !== resolve(outputPath)) writeFileSync(websiteCopy, out);
console.log(`built ${outputPath}: ${Buffer.byteLength(out)} B (input ${Buffer.byteLength(html)} B, delta ${Buffer.byteLength(out) - Buffer.byteLength(html)} B); embedded metadata JSON unchanged (${Buffer.byteLength(metaBefore)} B); website copy ${websiteCopy}`);
