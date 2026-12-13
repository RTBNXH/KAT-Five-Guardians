// Battle-state reflex — NON-CONSENSUS visualizer (DECISIONS-2026-12-13 D1).
// SENTINEL anomaly telemetry drives the portal battle visual and the
// FusionEngine DEFENSIVE display state only. It never touches difficulty,
// finality, consensus, transactions, wallets, or chain state.
// Thresholds regtest-calibrated 2026-12-13 by seeded simulation anchored
// on the Phase 3 proof (tools/calibrate-thresholds.mjs,
// THRESHOLD-CALIBRATION-2026-12-13.md). NOT mainnet-calibrated.
export const DEFAULT_BATTLE_CONFIG={
  depthWarn:250,depthCritical:1500, // mempool depth txs (~2.3 / ~14 blocks
                                    // of proof-sized backlog)
  feeWarn:10,feeCritical:50,        // sat/B, only when bridge reports fees
  exitRatio:0.7,        // hysteresis: exit battle below warn*exitRatio
  confirmSamples:2,     // consecutive hot samples before autonomic entry
  minDurationMs:60000,  // minimum battle duration once entered
  cooldownMs:120000,    // no autonomic re-entry during cooldown after exit
  calibrated:true,calibration:'regtest-simulation-2026-12-13'};
const LEVELS=['NOMINAL','WARNING','CRITICAL'];
export class BattleReflex{
  constructor(config={}){this.config={...DEFAULT_BATTLE_CONFIG,...config};
    this.battle=false;this.level='UNKNOWN';this.source='none';this.reason='init';
    this.since=null;this.hotStreak=0;this.cooldownUntil=0;this.manual=null;
    this.lastDepth=null;this.lastSampleAt=null;}
  // Manual override takes precedence over autonomic triggers until cleared
  // with setManual(null) ("auto"). Manual entry/exit is immediate.
  setManual(on,now=Date.now()){
    this.manual=on===null?null:!!on;
    if(this.manual===true)this.enter('manual','manual override: battle visual on',now);
    else if(this.manual===false)this.exit('manual','manual override: battle visual off',now);
    else this.reason='manual override cleared; autonomic control resumed';
    return this.snapshot(now);}
  enter(source,reason,now){if(!this.battle){this.battle=true;this.since=now;}
    this.source=source;this.reason=reason;}
  exit(source,reason,now){if(this.battle&&source==='autonomic')
      this.cooldownUntil=now+this.config.cooldownMs;
    this.battle=false;this.since=null;this.source=source;this.reason=reason;
    this.hotStreak=0;}
  // anomaly: {level, depth?} from sentinelAnomaly(); depth optional but
  // required for hysteresis exit — without depth, NOMINAL is the exit signal.
  update(anomaly,now=Date.now()){
    const level=anomaly&&LEVELS.includes(anomaly.level)?anomaly.level:'UNKNOWN';
    const depth=anomaly&&typeof anomaly.depth==='number'?anomaly.depth:null;
    this.level=level;if(depth!==null)this.lastDepth=depth;this.lastSampleAt=now;
    if(this.manual!==null)return this.snapshot(now); // manual precedence
    const c=this.config,hot=level==='WARNING'||level==='CRITICAL';
    if(!this.battle){
      this.hotStreak=hot?this.hotStreak+1:0;
      if(hot&&this.hotStreak>=c.confirmSamples&&now>=this.cooldownUntil)
        this.enter('autonomic','SENTINEL '+level+' x'+this.hotStreak+
          ' (regtest-calibrated thresholds)',now);
      else if(hot&&now<this.cooldownUntil)
        this.reason='SENTINEL '+level+' during cooldown; battle held off';
    }else{
      const heldLongEnough=now-(this.since||now)>=c.minDurationMs;
      const cooled=depth!==null?depth<c.depthWarn*c.exitRatio:level==='NOMINAL';
      if(heldLongEnough&&cooled)
        this.exit('autonomic','mempool cooled below hysteresis exit',now);
      else if(!heldLongEnough)this.reason='battle held: minimum duration';
      else this.reason='battle held: hysteresis (exit below '+
        Math.round(c.depthWarn*c.exitRatio)+' depth)';
    }
    return this.snapshot(now);}
  // Stale/absent telemetry must never sustain a battle claim: demote to
  // UNKNOWN and drop autonomic battle (manual override still wins).
  markStale(now=Date.now()){
    this.level='UNKNOWN';
    if(this.manual===null&&this.battle)
      this.exit('autonomic','telemetry STALE/UNKNOWN; battle claim withdrawn',now);
    else if(this.manual===null)this.reason='telemetry STALE/UNKNOWN';
    return this.snapshot(now);}
  snapshot(now=Date.now()){return{battle:this.battle,level:this.level,
    source:this.source,reason:this.reason,since:this.since,
    manual:this.manual,depth:this.lastDepth,lastSampleAt:this.lastSampleAt,
    thresholds:{depthWarn:this.config.depthWarn,
      depthCritical:this.config.depthCritical,feeWarn:this.config.feeWarn,
      feeCritical:this.config.feeCritical,calibrated:this.config.calibrated,
      calibration:this.config.calibration||null},
    consensusTouched:false,visualOnly:true};}
}
// Wire anomaly -> FusionEngine DEFENSIVE display state. Display only.
export function applyAnomaly(reflex,fusion,anomaly,now=Date.now()){
  const snap=reflex.update(anomaly,now);
  if(fusion)fusion.setDefensive(snap.battle);
  return snap;}
