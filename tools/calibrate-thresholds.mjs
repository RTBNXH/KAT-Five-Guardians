// Regtest threshold calibration harness (2026-12-13). Deterministic seeded
// simulation only — no live chain, no consensus, visualizer thresholds only.
// Anchors from PHASE3-OPERATIONAL-PROOF.md (regtest, 2026-12-12): mempool
// depth 11 txs, 100,957 bytes (~9.2 KB/tx, inscription-heavy), total fees
// 130,321 sats (~1.29 sat/B). Assumptions are stated, sensitivity-checked,
// and every default this produces is labeled regtest-calibrated, NOT
// mainnet-calibrated. Re-run: node tools/calibrate-thresholds.mjs --write
import{writeFileSync}from'node:fs';
import{BattleReflex}from'../src/reflex.js';
import{sentinelAnomaly}from'../src/guardians.js';

export const ANCHORS={proofDepth:11,proofBytes:100957,proofFeeSat:130321,
  avgTxBytes:Math.round(100957/11),proofFeeRate:+(130321/100957).toFixed(2),
  blockBytesAssumed:1000000,blockIntervalSecAssumed:60};
ANCHORS.txPerBlock=Math.floor(ANCHORS.blockBytesAssumed/ANCHORS.avgTxBytes);

function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;
  let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;
  return((t^t>>>14)>>>0)/4294967296;};}
const gauss=(r,mu,sd)=>mu+sd*(r()+r()+r()+r()-2)*1.4;

// Depth trace at 5s steps: arrivals (tx/s) minus block clearing
// (txPerBlock per interval, jittered). feeRate rides congestion.
function trace({seed,minutes,arrival,feeBase=ANCHORS.proofFeeRate}){
  const r=rng(seed),steps=minutes*12,out=[];let depth=ANCHORS.proofDepth;
  for(let i=0;i<steps;i++){
    const t=i*5,rate=arrival(t/60,r);
    depth=Math.max(0,depth+gauss(r,rate*5,Math.sqrt(Math.max(rate*5,1))));
    if(i>0&&i%(ANCHORS.blockIntervalSecAssumed/5)===0)
      depth=Math.max(0,depth-gauss(r,ANCHORS.txPerBlock,ANCHORS.txPerBlock*0.15));
    const feeRate=Math.max(0.5,feeBase*(1+Math.log1p(depth/150))+gauss(r,0,0.15));
    out.push({t,depth:Math.round(depth),feeRate:+feeRate.toFixed(2)});}
  return out;}

// Labeled scenarios. Legit = battle must NOT fire. Attack = battle must
// fire fast. Ground truth is by construction, stated here, not hidden.
export const SCENARIOS=[
  {name:'baseline (proof-like)',kind:'legit',minutes:60,
   arrival:()=>0.18},                                   // ~11 tx/min in
  {name:'busy legit (5x baseline)',kind:'legit',minutes:60,
   arrival:()=>0.9},
  {name:'mint wave (legit burst, 4 min)',kind:'legit',minutes:30,
   arrival:m=>(m>=10&&m<14)?2.2:0.4},
  {name:'transient spike (45s burst, clears)',kind:'legit',minutes:20,
   arrival:m=>(m>=10&&m<10.75)?8:0.3},
  {name:'fee spike, shallow mempool',kind:'legit',minutes:30,
   arrival:()=>0.3,feeBase:8},
  {name:'spam flood sustained',kind:'attack',minutes:30,attackAtMin:5,
   arrival:m=>m<5?0.3:14},
  {name:'slow-grind flood',kind:'attack',minutes:60,attackAtMin:5,
   arrival:m=>m<5?0.3:3.2},
  {name:'fee-attack (deep + fee blowout)',kind:'attack',minutes:30,
   attackAtMin:5,arrival:m=>m<5?0.3:9,feeBase:25}];

function evaluate(cfg,pollSec){
  let falseBattleMin=0,flaps=0,lagSec=[],missed=0,perScenario=[];
  for(const sc of SCENARIOS){
   for(const seedOff of[0,1000,2000]){
    const tr=trace({seed:1234+sc.name.length*77+seedOff,minutes:sc.minutes,
      arrival:sc.arrival,feeBase:sc.feeBase});
    const reflex=new BattleReflex(cfg);let battleMin=0,enteredAt=null,prev=false;
    for(const s of tr){
      if(s.t%pollSec!==0)continue;
      const anomaly=sentinelAnomaly(
        {total:s.depth,bytes:s.depth*ANCHORS.avgTxBytes,
         totalFeeSat:Math.round(s.feeRate*s.depth*ANCHORS.avgTxBytes)},cfg);
      const snap=reflex.update(anomaly,s.t*1000);
      if(snap.battle){battleMin+=pollSec/60;
        if(!prev)flaps++;
        if(enteredAt===null)enteredAt=s.t;}
      prev=snap.battle;}
    if(sc.kind==='legit')falseBattleMin+=battleMin/3;
    else if(enteredAt===null||enteredAt<sc.attackAtMin*60)missed++;
    else lagSec.push(enteredAt-sc.attackAtMin*60);
    if(seedOff===0)perScenario.push({name:sc.name,kind:sc.kind,
      peakDepth:Math.max(...tr.map(s=>s.depth)),
      peakFeeRate:Math.max(...tr.map(s=>s.feeRate)),
      battleMin:+battleMin.toFixed(1),
      lagSec:sc.kind==='attack'&&enteredAt!==null
        ?enteredAt-sc.attackAtMin*60:null});}}
  const avgLag=lagSec.length?lagSec.reduce((a,b)=>a+b,0)/lagSec.length:9999;
  // Cost: false battle minutes hurt most (cry-wolf), then detection lag,
  // then flapping. Missed attack is disqualifying.
  const cost=missed*10000+falseBattleMin*10+avgLag/10+flaps*0.5;
  return{cfg,pollSec,falseBattleMin:+falseBattleMin.toFixed(1),flaps,
    avgLagSec:Math.round(avgLag),missed,cost:+cost.toFixed(2),perScenario};}

export function calibrateReflex(){
  const grid=[];
  // confirmSamples>=2 by design: one hot sample must never cry wolf.
  // feeWarn>=10: above the legit shallow fee-spike scenario (~9.5 sat/B).
  for(const depthWarn of[100,150,250,400,600,1000])
   for(const mult of[4,6,10])
    for(const confirmSamples of[2,3])
     for(const feeWarn of[10,20])
      for(const pollSec of[15,30]){
        const g=evaluate({depthWarn,depthCritical:depthWarn*mult,
          feeWarn,feeCritical:feeWarn*5,exitRatio:0.7,confirmSamples,
          minDurationMs:60000,cooldownMs:120000},pollSec);
        g.cost=+(g.cost+(pollSec===15?0.25:0)).toFixed(2); // request load
        grid.push(g);}
  grid.sort((a,b)=>a.cost-b.cost||
    Math.abs(a.cfg.depthCritical/a.cfg.depthWarn-6)-
    Math.abs(b.cfg.depthCritical/b.cfg.depthWarn-6));
  return grid;}

// Gateway timing: poll cycle + latency + failures. False-STALE = demoted
// while gateway actually up (jitter / single slow poll); outage lag = time
// from gateway death to STALE demotion. Backoff mirrors src/gateway.js.
export function calibrateGateway(){
  const rows=[];
  for(const pollSec of[15,20,30])
   for(const staleSec of[45,60,75,90,120]){
    const r=rng(987+pollSec*10+staleSec);
    let falseStale=0,cycles=0,lastOk=0,t=0,failures=0;
    while(t<86400){ // 24h jittery-but-up gateway, 1% slow/timeout polls
      cycles++;
      const slow=r()<0.01,latency=slow?8:0.2+r()*1.5;
      t+=pollSec;
      if(t-lastOk>staleSec)falseStale++;
      if(!slow){lastOk=t+latency;failures=0;}
      else{failures++;t+=Math.min(pollSec*2**Math.min(failures,3),240)-pollSec;}}
    rows.push({pollSec,staleSec,falseStalePerDay:falseStale,
      outageLagSec:staleSec,requestsPerDay:Math.round(86400/pollSec)});}
  // Pick: zero false-STALE in sim, smallest outage lag, then fewest requests.
  const ok=rows.filter(x=>x.falseStalePerDay===0&&x.staleSec>=3*x.pollSec)
    .sort((a,b)=>a.outageLagSec-b.outageLagSec||
      a.requestsPerDay-b.requestsPerDay);
  return{rows,best:ok[0]};}

export function runCalibration(){
  const grid=calibrateReflex(),gw=calibrateGateway();
  const best=grid[0];
  return{anchors:ANCHORS,best:{...best.cfg,pollSec:best.pollSec},
    bestMetrics:{falseBattleMin:best.falseBattleMin,flaps:best.flaps,
      avgLagSec:best.avgLagSec,missed:best.missed,cost:best.cost},
    perScenario:best.perScenario,
    top5:grid.slice(0,5).map(g=>({depthWarn:g.cfg.depthWarn,
      depthCritical:g.cfg.depthCritical,feeWarn:g.cfg.feeWarn,
      confirmSamples:g.cfg.confirmSamples,
      falseBattleMin:g.falseBattleMin,avgLagSec:g.avgLagSec,
      flaps:g.flaps,cost:g.cost})),
    oldDefaults:evaluate({depthWarn:1000,depthCritical:10000,feeWarn:Infinity,
      feeCritical:Infinity,exitRatio:0.8,confirmSamples:2,
      minDurationMs:30000,cooldownMs:60000},30),
    gateway:gw};}

function report(c){
  const b=c.best,m=c.bestMetrics,o=c.oldDefaults;
  const row=a=>'| '+a.join(' | ')+' |';
  return `# Threshold Calibration — 2026-12-13 (regtest simulation)

Generated by \`tools/calibrate-thresholds.mjs --write\`. Deterministic
seeded simulation; **no live chain was touched**. Defaults are
regtest-calibrated only — re-calibrate on real testnet/mainnet load
before trusting them there. Visualizer thresholds only; consensus,
difficulty, and finality are never touched (DECISIONS-2026-12-13 D1).

## Anchors (Phase 3 regtest proof, 2026-12-12)

- Mempool depth ${c.anchors.proofDepth} txs, ${c.anchors.proofBytes} bytes
  (~${c.anchors.avgTxBytes} B/tx inscription-heavy), fees
  ${c.anchors.proofFeeSat} sats (~${c.anchors.proofFeeRate} sat/B).
- Assumed block ${c.anchors.blockBytesAssumed} B every
  ${c.anchors.blockIntervalSecAssumed}s -> ~${c.anchors.txPerBlock}
  proof-sized txs/block clearing. Sensitivity: if blocks are slower or
  txs smaller, depth thresholds should scale with txs/block, not stay fixed.

## Scenarios (ground truth by construction)

${row(['scenario','kind','peak depth','peak fee sat/B','battle min','detect lag s'])}
${row(['---','---','---','---','---','---'])}
${c.perScenario.map(s=>row([s.name,s.kind,s.peakDepth,s.peakFeeRate,
  s.battleMin,s.lagSec??'—'])).join('\n')}

Legit scenarios must not fire battle (false-fire); attack scenarios must
fire fast (lag). Fee-only spike at shallow depth is legit here: high fees
alone do not prove an attack, so feeWarn sits above it.

## Grid search result (depth x critical-mult x confirm x feeWarn)

${row(['depthWarn','depthCritical','feeWarn','confirm','false battle min','avg lag s','flaps','cost'])}
${row(['---','---','---','---','---','---','---','---'])}
${c.top5.map(g=>row([g.depthWarn,g.depthCritical,g.feeWarn,
  g.confirmSamples,g.falseBattleMin,g.avgLagSec,g.flaps,g.cost])).join('\n')}

Cost = 10*false-battle-min + avg-lag/10 + 0.5*flaps; missed attack
disqualifies. Old uncalibrated defaults (warn 1000 / critical 10000, no
fee dimension): false battle ${o.falseBattleMin} min, avg lag
${o.avgLagSec}s, missed ${o.missed} — at regtest scale 1000-deep is
~${Math.round(1000/c.anchors.txPerBlock)} blocks of backlog before the
visual even warns.

## Calibrated defaults adopted

- depthWarn **${b.depthWarn}** (~${(b.depthWarn/c.anchors.txPerBlock).toFixed(1)}
  blocks backlog), depthCritical **${b.depthCritical}**, feeWarn
  **${b.feeWarn}** sat/B, feeCritical **${b.feeCritical}** sat/B,
  confirmSamples **${b.confirmSamples}** at ${b.pollSec}s poll,
  exitRatio 0.7 hysteresis, minDuration 60s, cooldown 120s.
- False-fire: ${m.falseBattleMin} battle-min across all legit scenarios;
  detection lag avg ${m.avgLagSec}s across attacks; flaps ${m.flaps}.
- Gateway: poll ${c.gateway.best.pollSec}s, STALE after
  ${c.gateway.best.staleSec}s — zero false-STALE in 24h jitter sim
  (1% slow polls), outage demotion lag ${c.gateway.best.outageLagSec}s,
  ~${c.gateway.best.requestsPerDay} requests/day.

## False-fire / lag analysis

- Cry-wolf risk is bounded by confirmSamples + hysteresis + cooldown:
  a legit mint wave peaks and clears inside the confirm window or below
  warn; sustained depth is what fires.
- Lag floor is poll interval x confirmSamples; lowering poll below
  ${c.gateway.best.pollSec}s buys lag with request load and false-STALE
  risk, not modeled as worth it at regtest scale.
- Fee dimension catches deep+fee blowouts earlier via WARNING, but a
  shallow fee spike alone stays NOMINAL by design.
- Limits: arrival/clearing model is stylized (Gaussian steps, assumed
  block size/interval); no adversarial timing, no real user load.
  Treat as regtest starting point, not mainnet truth.
`;};

if(import.meta.url==='file://'+process.argv[1]){
  const c=runCalibration();
  if(process.argv.includes('--json'))console.log(JSON.stringify(c,null,2));
  else{console.log(report(c));
    if(process.argv.includes('--write')){
      writeFileSync(new URL('../THRESHOLD-CALIBRATION-2026-12-13.md',
        import.meta.url),report(c));
      console.error('wrote THRESHOLD-CALIBRATION-2026-12-13.md');}}}
