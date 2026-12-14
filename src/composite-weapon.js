// Composite weapon asset: ORIGINAL RTBNXH design (jaguar emblem +
// blazing blade + seer-eye pommel). No trademarked design is copied.
// Executive access token = guardian-state visualization scope only:
// no consensus, treasury, signing, or mainnet authority. Genesis
// mint below is a deterministic SIMULATION model — nothing is minted,
// inscribed, or broadcast, and mainnet stays NO-GO pending audit.
// Armory modules bound to each Guardian rig (original RTBNXH,
// visual only — no consensus/treasury/signing authority). Mapping:
// Nexus=Vision, Sentinel=Interceptor, Forge=Heavy Ordnance,
// Sovereign=Command, Pulse=Herald beacon relay supporting the flare.
export const ARMORY_MODULES = Object.freeze({
  forge: Object.freeze({ rig: 'forge', role: 'heavy-ordnance',
    name: 'Micro-Missile Pods', mount: 'right-arm shoulder pods',
    cap: 6, visual_only: true, authority: 'none' }),
  sentinel: Object.freeze({ rig: 'sentinel', role: 'interceptor',
    name: 'Plasma Blasters', mount: 'left-arm forearm barrels',
    cap: 8, visual_only: true, authority: 'none' }),
  pulse: Object.freeze({ rig: 'pulse', role: 'herald-beacon',
    name: 'Resonance Beacon Relay', mount: 'torso core',
    cap: 1, visual_only: true, authority: 'none' }),
  nexus: Object.freeze({ rig: 'nexus', role: 'vision',
    name: 'Resonance Sensors', mount: 'hips/legs sensor array',
    cap: 3, visual_only: true, authority: 'none' }),
  sovereign: Object.freeze({ rig: 'sovereign', role: 'command',
    name: 'Kinetic Shield Projector', mount: 'head crown projector',
    cap: 1, visual_only: true, authority: 'none',
    normal_state: 'passive', alert_state: 'active' }),
});

export const COMPOSITE_WEAPON = Object.freeze({
  schema: 'kat-composite-weapon/1',
  id: 'kat-jaguar-blaze-blade',
  name: 'Jaguar Blaze Blade',
  collection: 'kat-five-guardians',
  original_design: true,
  visual_synthesis: Object.freeze({
    jaguar_emblem: 'rosette-spotted jaguar head guard, amber eyes',
    blazing_blade: 'flame-edged broad blade, ember core fuller',
    seer_eye_pommel: 'original all-seeing eye gem in the pommel',
    palette: Object.freeze({ blade: '#FF7A1A', ember: '#E10618', gold: '#C99A3F', eye: '#FFD23F' }),
    bound_to: 'katordi.right_hand',
    mesh: 'procedural-pseudo-3d-polygon (model pending, DeWayn final)',
  }),
  executive_access: Object.freeze({
    token_class: 'executive-access',
    holder_role: 'king',
    scopes: Object.freeze(['guardian-state:read', 'alert:visualize', 'counter-sweep:animate']),
    denied: Object.freeze(['consensus:modify', 'treasury:spend', 'signing:authorize', 'mainnet:mint']),
    transfer: 'locked-simulation',
  }),
  // Metadata keys -> automated guardian state logic (visual only).
  guardian_state_keys: Object.freeze({
    forge: 'guardian.forge.armorer.readiness',
    sentinel: 'guardian.sentinel.warden.threat_level',
    pulse: 'guardian.pulse.herald.tip_freshness',
    nexus: 'guardian.nexus.sorceress.state_proof',
    sovereign: 'guardian.sovereign.monarch.bridge_verdict',
  }),
  armory_modules: ARMORY_MODULES,
  genesis_mint_model: Object.freeze({
    status: 'NOT_MINTED_SIMULATION',
    network: 'regtest-simulation',
    target_block: 0,
    quantity: 1,
    mainnet: false,
    broadcast: false,
  }),
});

export function validateCompositeWeapon(m = COMPOSITE_WEAPON) {
  const errors = [];
  if (!m || typeof m !== 'object') return { valid: false, errors: ['not an object'] };
  if (m.schema !== 'kat-composite-weapon/1') errors.push('schema');
  if (m.original_design !== true) errors.push('original_design must be true');
  const vs = m.visual_synthesis || {};
  for (const k of ['jaguar_emblem', 'blazing_blade', 'seer_eye_pommel', 'bound_to'])
    if (!vs[k]) errors.push(`visual_synthesis.${k} missing`);
  if (vs.bound_to !== 'katordi.right_hand') errors.push('weapon must bind katordi.right_hand');
  const ea = m.executive_access || {};
  for (const d of ['consensus:modify', 'treasury:spend', 'signing:authorize', 'mainnet:mint'])
    if (!(ea.denied || []).includes(d)) errors.push(`executive_access.denied must include ${d}`);
  for (const s of ea.scopes || [])
    if (/consensus|treasury|signing|mainnet/.test(s)) errors.push(`scope overreach: ${s}`);
  const keys = m.guardian_state_keys || {};
  for (const g of ['forge', 'sentinel', 'pulse', 'nexus', 'sovereign'])
    if (!String(keys[g] || '').startsWith(`guardian.${g}.`)) errors.push(`guardian_state_keys.${g}`);
  const mods = m.armory_modules || {};
  const wantRoles = { forge: 'heavy-ordnance', sentinel: 'interceptor',
    pulse: 'herald-beacon', nexus: 'vision', sovereign: 'command' };
  for (const g of Object.keys(wantRoles)) {
    const mod = mods[g] || {};
    if (mod.rig !== g || mod.role !== wantRoles[g] || !mod.name || !mod.mount ||
        mod.visual_only !== true || mod.authority !== 'none' ||
        !Number.isInteger(mod.cap) || mod.cap < 1 || mod.cap > 12)
      errors.push(`armory_modules.${g}`);
  }
  if ((mods.sovereign || {}).normal_state !== 'passive' ||
      (mods.sovereign || {}).alert_state !== 'active')
    errors.push('armory_modules.sovereign shield must be passive normal / active alert');
  const gm = m.genesis_mint_model || {};
  if (gm.status !== 'NOT_MINTED_SIMULATION' || gm.mainnet !== false || gm.broadcast !== false)
    errors.push('genesis mint must stay NOT_MINTED_SIMULATION, no mainnet/broadcast');
  return { valid: errors.length === 0, errors };
}

// Deterministic genesis-block mint MODEL: same input -> same record.
// It creates no chain state; the record is labelled simulation.
export function simulateGenesisMint(m = COMPOSITE_WEAPON) {
  const v = validateCompositeWeapon(m);
  if (!v.valid) return Object.freeze({ ok: false, code: 'METADATA_INVALID', errors: v.errors });
  return Object.freeze({
    ok: true, simulation: true, minted: false, broadcast: false,
    network: 'regtest-simulation', block: 0, asset: m.id, quantity: 1,
    holder_role: m.executive_access.holder_role,
    note: 'Model only — no real mint, inscription, or mainnet claim.',
  });
}

// Read-only alert listener (simulation): the ONLY accepted shape is
// {type:'malicious-traffic', count:1..12, source?:'simulation'}.
// Exact-key schema, byte cap, and rate limit; anything else (extra
// keys, HTML-bearing strings, oversize payloads, bursts) is rejected
// fail-closed. No RPC, no sockets, no secrets — visual only.
export const ALERT_CAPS = Object.freeze({
  maxSprites: 12, maxShards: 72, maxEventBytes: 512,
  maxAlertsPerWindow: 6, windowMs: 10000, maxLogEntries: 8,
  maxMissiles: 6, maxBolts: 8, maxSensorRings: 3,
});
export function validateAlertEvent(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event))
    return { ok: false, code: 'EVENT_REJECTED' };
  let bytes;
  try { bytes = JSON.stringify(event).length; } catch { return { ok: false, code: 'EVENT_REJECTED' }; }
  if (bytes > ALERT_CAPS.maxEventBytes) return { ok: false, code: 'EVENT_TOO_LARGE' };
  const keys = Object.keys(event).sort().join(',');
  if (keys !== 'count,type' && keys !== 'count,source,type')
    return { ok: false, code: 'EVENT_SCHEMA' };
  if (event.type !== 'malicious-traffic') return { ok: false, code: 'EVENT_SCHEMA' };
  if (event.source !== undefined && event.source !== 'simulation')
    return { ok: false, code: 'EVENT_SCHEMA' };
  if (!Number.isInteger(event.count) || event.count < 1 ||
      event.count > ALERT_CAPS.maxSprites)
    return { ok: false, code: 'EVENT_SCHEMA' };
  return { ok: true, count: event.count };
}
export function createNodeEventListener({
  maxSprites = ALERT_CAPS.maxSprites,
  maxAlertsPerWindow = ALERT_CAPS.maxAlertsPerWindow,
  windowMs = ALERT_CAPS.windowMs,
  now = () => Date.now(),
} = {}) {
  const state = { alerts: 0, sprites: [], shattered: 0, sweeps: 0,
    rejected: 0, rateLimited: 0, phase: 'standby', shield: 'passive',
    shieldActivations: 0, modulesActive: [], readOnly: true,
    rpc: false, secrets: false };
  const stamps = [];
  let seed = 0x4b4154;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  return {
    state,
    emit(event) {
      const v = validateAlertEvent(event);
      if (!v.ok) {
        state.rejected++;
        return Object.freeze({ ok: false, code: v.code, simulation: true });
      }
      const t = now();
      while (stamps.length && t - stamps[0] >= windowMs) stamps.shift();
      if (stamps.length >= maxAlertsPerWindow) {
        state.rateLimited++;
        return Object.freeze({ ok: false, code: 'RATE_LIMITED', simulation: true });
      }
      stamps.push(t);
      state.alerts++;
      // Sequence: beacon flare -> shield raise -> sword summon ->
      // counter-sweep -> shield back to passive. Modules visual only.
      state.phase = 'beacon-flare';
      state.shield = 'active'; state.shieldActivations++;
      state.modulesActive = Object.keys(ARMORY_MODULES);
      const spawned = [];
      for (let i = 0; i < v.count && state.sprites.length < maxSprites; i++) {
        const s = { id: `atk-${state.alerts}-${i}`, x: rnd(), y: rnd() * 0.7,
          vx: 0.2 + rnd() * 0.4, glow: '#FF2A35', shattered: false };
        state.sprites.push(s); spawned.push(s.id);
      }
      state.phase = 'counter-sweep';
      state.sweeps++;
      for (const s of state.sprites) if (!s.shattered) { s.shattered = true; state.shattered++; }
      state.sprites = state.sprites.filter((s) => !s.shattered);
      state.phase = 'standby'; state.shield = 'passive';
      state.modulesActive = [];
      return Object.freeze({ ok: true, simulation: true, alert: state.alerts,
        spawned: spawned.length, shattered: spawned.length,
        sweep: state.sweeps, phases: Object.freeze(['beacon-flare', 'shield-raise', 'summon',
          'counter-sweep', 'shield-passive']),
        shield: state.shield, shieldActivations: state.shieldActivations,
        modules: Object.freeze(Object.keys(ARMORY_MODULES)),
        boundTo: 'katordi.right_hand', readOnly: true, rpc: false,
        consensusTouched: false });
    },
  };
}
