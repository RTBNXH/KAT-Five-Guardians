// Composite weapon asset: ORIGINAL RTBNXH design (jaguar emblem +
// blazing blade + seer-eye pommel). No trademarked design is copied.
// Executive access token = guardian-state visualization scope only:
// no consensus, treasury, signing, or mainnet authority. Genesis
// mint below is a deterministic SIMULATION model — nothing is minted,
// inscribed, or broadcast, and mainnet stays NO-GO pending audit.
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

// Node event listener (simulation): malicious-traffic alerts spawn
// glowing attack sprites; each alert triggers one counter-sweep that
// shatters its sprites. Deterministic (seeded), capped, fail-closed
// on malformed events. Visual only — consensus untouched.
export function createNodeEventListener({ maxSprites = 24 } = {}) {
  const state = { alerts: 0, sprites: [], shattered: 0, sweeps: 0, rejected: 0 };
  let seed = 0x4b4154;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  return {
    state,
    emit(event) {
      if (!event || event.type !== 'malicious-traffic' ||
          !Number.isInteger(event.count) || event.count < 1 || event.count > 64) {
        state.rejected++;
        return Object.freeze({ ok: false, code: 'EVENT_REJECTED', simulation: true });
      }
      state.alerts++;
      const spawned = [];
      for (let i = 0; i < event.count && state.sprites.length < maxSprites; i++) {
        const s = { id: `atk-${state.alerts}-${i}`, x: rnd(), y: rnd() * 0.7,
          vx: 0.2 + rnd() * 0.4, glow: '#FF2A35', shattered: false };
        state.sprites.push(s); spawned.push(s.id);
      }
      // Counter-sweep: shatter every live sprite from this alert.
      state.sweeps++;
      for (const s of state.sprites) if (!s.shattered) { s.shattered = true; state.shattered++; }
      state.sprites = state.sprites.filter((s) => !s.shattered);
      return Object.freeze({ ok: true, simulation: true, alert: state.alerts,
        spawned: spawned.length, shattered: spawned.length,
        sweep: state.sweeps, consensusTouched: false });
    },
  };
}
