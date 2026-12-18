// Self-contained audio SVG generator (locked sequence step 5).
// Produces a standalone SVG: embedded metadata, waveform art, and a
// Web Audio note sequence that plays on click when opened as a document.
// No external references. This generator only prepares a local file;
// inscribing it goes through the authorized FORGE testnet workflow
// (wallet approval, tkat1 only). Size checked against the 65 KB cap.
export const AUDIO_SVG_CAP_BYTES=65000; // 65 KB cap, conservative reading
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;')
  .replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function validateNotes(notes){
  const errors=[];
  if(!Array.isArray(notes)||!notes.length)errors.push('notes must be a non-empty array');
  else if(notes.length>512)errors.push('notes capped at 512');
  else for(const [i,n] of notes.entries()){
    if(!n||typeof n!=='object'){errors.push('note '+i+' not an object');continue;}
    if(!(n.midi>=0&&n.midi<=127))errors.push('note '+i+' midi out of 0..127');
    if(!(n.start>=0&&n.start<=3600))errors.push('note '+i+' start out of range');
    if(!(n.dur>0&&n.dur<=60))errors.push('note '+i+' dur out of range');}
  return{valid:errors.length===0,errors};}
export function generateAudioSvg({title='Untitled session',artist='',
  notes,bpm=120,waveform='sawtooth',metadata={}}={}){
  const v=validateNotes(notes);
  if(!v.valid)throw new Error('invalid notes: '+v.errors.join('; '));
  const wave=['sine','square','sawtooth','triangle'].includes(waveform)?waveform:'sine';
  const tempo=clamp(Math.round(bpm)||120,30,300);
  const clean=notes.map(n=>({m:Math.round(n.midi),
    s:+clamp(n.start,0,3600).toFixed(3),d:+clamp(n.dur,0.01,60).toFixed(3),
    v:+clamp(typeof n.vel==='number'?n.vel:0.8,0,1).toFixed(2)}))
    .sort((a,b)=>a.s-b.s);
  const meta={standard:'kat-audio-svg/1',title:String(title).slice(0,120),
    artist:String(artist).slice(0,120),bpm:tempo,waveform:wave,
    noteCount:clean.length,chain:'KAT',signing:'AUTHORIZED_TESTNET',
    ...Object.fromEntries(Object.entries(metadata||{})
      .filter(([k,val])=>/^[a-zA-Z0-9_-]{1,40}$/.test(k)&&
        ['string','number','boolean'].includes(typeof val))
      .slice(0,16).map(([k,val])=>[k,String(val).slice(0,200)]))};
  const total=Math.max(...clean.map(n=>n.s+n.d));
  const bars=clean.map((n,i)=>{
    const x=40+(n.s/Math.max(total,0.001))*720;
    const h=30+((n.m-36)/60)*180;
    return `<rect x="${x.toFixed(1)}" y="${(300-h).toFixed(1)}" width="6" height="${h.toFixed(1)}" rx="3" fill="${i%5===0?'#e8323a':'#f5a623'}" opacity="${(0.35+n.v*0.65).toFixed(2)}"/>`;}).join('');
  const data=JSON.stringify({notes:clean,bpm:tempo,waveform:wave});
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 420" role="img" aria-label="${esc(meta.title)}">
<title>${esc(meta.title)}${meta.artist?' — '+esc(meta.artist):''}</title>
<metadata>${esc(JSON.stringify(meta))}</metadata>
<rect width="800" height="420" fill="#0a0a0c"/>
<rect x="24" y="24" width="752" height="372" rx="18" fill="none" stroke="#e8323a" stroke-width="3"/>
<text x="48" y="84" font-family="system-ui,sans-serif" font-size="34" font-weight="800" fill="#f4f4f6">${esc(meta.title)}</text>
<text x="48" y="118" font-family="system-ui,sans-serif" font-size="19" fill="#b9b9c4">${esc(meta.artist||'KAT audio SVG')} · ${tempo} BPM · ${clean.length} notes · tap to play</text>
${bars}
<text x="48" y="372" font-family="system-ui,sans-serif" font-size="16" fill="#8a8a96">KAT · RTBNXH · self-contained audio SVG · testnet signing authorized via FORGE</text>
<script><![CDATA[
var D=${data};var ctx=null;
document.documentElement.addEventListener('click',function(){
  if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();
  if(ctx.state==='suspended')ctx.resume();
  var t0=ctx.currentTime+0.05,spb=60/D.bpm;
  D.notes.forEach(function(n){
    var o=ctx.createOscillator(),g=ctx.createGain();
    o.type=D.waveform;o.frequency.value=440*Math.pow(2,(n.m-69)/12);
    var t=t0+n.s*spb,d=Math.max(n.d*spb,0.05);
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(Math.max(n.v*0.25,0.001),t+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001,t+d);
    o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+d+0.05);});
});
]]></script>
</svg>`;
  const bytes=new TextEncoder().encode(svg).length;
  return{svg,bytes,capBytes:AUDIO_SVG_CAP_BYTES,
    withinCap:bytes<=AUDIO_SVG_CAP_BYTES,metadata:meta,notes:clean};}
// Deterministic starter pattern so the Forge form can generate immediately;
// user title/artist ride along. Not a claim about any real session.
export function presetNotes(preset='guardians'){
  const scales={guardians:[45,48,52,57,60,57,52,48,45,48,52,55,57,55,52,50],
    pulse:[38,38,50,38,41,41,53,41,43,43,55,43,45,45,57,45],
    sovereign:[57,60,64,69,64,60,62,64,65,64,62,60,59,57,55,57]};
  const seq=scales[preset]||scales.guardians;
  return seq.map((midi,i)=>({midi,start:i*0.5,dur:0.45,vel:i%4===0?1:0.7}));}
