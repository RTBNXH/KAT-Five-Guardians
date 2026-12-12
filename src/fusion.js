// Katordi fusion state machine. Health, ownership, animation, defensive mode are separate inputs.
export const FUSION_STATES=['SEPARATE','READY','ASSEMBLING','FUSED','DEGRADED','DEFENSIVE','DISASSEMBLING','LOCKED','UNKNOWN'];
// Ownership policy interface: evaluate(ownership) -> {eligible, reason}. Default: not configured = not eligible, never assumed.
export const ownershipPolicies={
  unconfigured:{name:'unconfigured',evaluate:()=>({eligible:false,reason:'ownership policy not configured'})},
  representedByAnyone:{name:'represented-by-anyone',evaluate:o=>{
    const ids=['forge','sentinel','pulse','nexus','sovereign'];
    const ok=ids.every(id=>o&&o[id]&&o[id].status==='VERIFIED'&&o[id].owner);
    return{eligible:ok,reason:ok?'all five verified represented':'missing or unverified guardian'};}},
  singleWallet:{name:'single-wallet',evaluate:o=>{
    const ids=['forge','sentinel','pulse','nexus','sovereign'];
    const owners=ids.map(id=>o&&o[id]&&o[id].status==='VERIFIED'?o[id].owner:null);
    const ok=owners.every(Boolean)&&new Set(owners).size===1;
    return{eligible:ok,reason:ok?'single verified wallet holds all five':'not one verified wallet'};}}};
export class FusionEngine{
  constructor(policy=ownershipPolicies.unconfigured){this.state='SEPARATE';this.progress=0;this.policy=policy;this.defensive=false;this.reason='init';}
  evaluate(states,ownership){
    const healthy=states.length===5&&states.every(s=>s.healthStatus==='HEALTHY');
    const anyUnknown=states.some(s=>s.healthStatus==='UNKNOWN');
    const own=this.policy.evaluate(ownership);
    if(this.defensive){this.state='DEFENSIVE';this.reason='defensive mode: stress response, health not claimed';return this.snapshot(healthy,own);}
    if(anyUnknown&&this.progress===0){this.state='UNKNOWN';this.reason='guardian state unknown';}
    else if(!healthy){this.state=this.progress>0?'DEGRADED':'LOCKED';this.reason='not all subsystems healthy';}
    else if(!own.eligible){this.state='LOCKED';this.reason=own.reason;}
    else if(this.progress>=1){this.state='FUSED';this.reason='Katordi unified';}
    else if(this.progress>0){this.state=this.direction<0?'DISASSEMBLING':'ASSEMBLING';this.reason='assembly in progress';}
    else{this.state='READY';this.reason='all healthy, ownership policy satisfied';}
    return this.snapshot(healthy,own);}
  snapshot(healthy,own){return{state:this.state,progress:this.progress,healthy,ownership:own,defensive:this.defensive,reason:this.reason};}
  setDefensive(on){this.defensive=!!on;if(on)this.state='DEFENSIVE';}
  // Animation progress only; caller must gate on evaluate() READY/ASSEMBLING for forward motion.
  advance(dt,dir=1){this.direction=dir;this.progress=Math.min(1,Math.max(0,this.progress+dir*dt/12));return this.progress;}
  interrupt(){this.direction=0;return this.progress;}
}
