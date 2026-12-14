// Threat-matrix telemetry: director state machine + JSON metadata
// exporter. STRICTLY READ-ONLY by construction:
//   - no node RPC, no sockets, no fetch, no wallet/signing access
//     (this module imports only public armory metadata);
//   - the exporter builds its payload from an ALLOWLIST — it never
//     spreads caller input, so secrets, device info, memory dumps,
//     addresses, or any other field cannot leak through it;
//   - only authorized public state is serialized: guardian status,
//     weapon loadout identifiers, sanitized traffic vectors.
// Director phases mirror the Armory alert sequence. Transitions are
// driven only by schema-validated alert events and explicit phase
// ticks; there is no command surface that mutates chain/wallet state.
import { ARMORY_MODULES, COMPOSITE_WEAPON, validateAlertEvent } from './composite-weapon.js';

export const TELEMETRY_SCHEMA = 'kat-telemetry/1';
export const DIRECTOR_PHASES = Object.freeze([
  'standby', 'beacon-flare', 'shield-raise', 'summon',
  'counter-sweep', 'shield-passive',
]);
export const GUARDIAN_IDS = Object.freeze(
  ['forge', 'sentinel', 'pulse', 'nexus', 'sovereign']);
export const GUARDIAN_STATUSES = Object.freeze(
  ['UNKNOWN', 'HEALTHY', 'DEGRADED', 'STALE', 'DOWN', 'STASIS']);
export const TELEMETRY_CAPS = Object.freeze({
  maxVectors: 12, maxCountPerVector: 12, maxPayloadBytes: 4096,
  maxAlertsPerWindow: 6, windowMs: 10000,
});

const LOADOUT_IDS = Object.freeze(Object.fromEntries(
  GUARDIAN_IDS.map((g) => [g,
    `${ARMORY_MODULES[g].role}:${ARMORY_MODULES[g].name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`])));

function deepFreeze(v) {
  if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) deepFreeze(v[k]);
    Object.freeze(v);
  }
  return v;
}

// Sanitized traffic vector: type + bounded count ONLY. Source IPs,
// peer ids, payloads, timestamps, device data — never serialized.
export function sanitizeVector(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  if (v.type !== 'malicious-traffic') return null;
  if (!Number.isInteger(v.count) || v.count < 1 ||
      v.count > TELEMETRY_CAPS.maxCountPerVector) return null;
  return Object.freeze({ type: 'malicious-traffic', count: v.count });
}

// Allowlist exporter. Input may be a director snapshot or any
// caller object — every field is re-derived or enum-checked here;
// unknown/malicious fields are dropped, never copied.
export function exportTelemetry(input = {}) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const phase = DIRECTOR_PHASES.includes(src.phase) ? src.phase : 'standby';
  const shield = src.shield === 'active' && phase !== 'standby' &&
    phase !== 'shield-passive' ? 'active' : 'passive';
  const guardiansIn = src.guardians && typeof src.guardians === 'object'
    ? src.guardians : {};
  const guardians = GUARDIAN_IDS.map((id) => {
    const g = guardiansIn[id];
    const status = g && GUARDIAN_STATUSES.includes(g.status) ? g.status : 'UNKNOWN';
    return { id, status, loadout: LOADOUT_IDS[id] };
  });
  const vectorsIn = Array.isArray(src.vectors) ? src.vectors : [];
  const vectors = [];
  for (const v of vectorsIn) {
    const s = sanitizeVector(v);
    if (s && vectors.length < TELEMETRY_CAPS.maxVectors) vectors.push(s);
  }
  const alerts = Number.isInteger(src.alerts) && src.alerts >= 0 ? src.alerts : 0;
  const payload = deepFreeze({
    schema: TELEMETRY_SCHEMA,
    simulation: true,
    readOnly: true,
    rpc: false,
    signing: false,
    director: { phase, shield, alerts },
    weapon: { id: COMPOSITE_WEAPON.id, boundTo: 'katordi.right_hand', minted: false },
    guardians,
    vectors,
  });
  // Final hygiene gate: if the allowlist ever regresses, fail closed
  // with an empty-but-valid payload instead of leaking.
  return validateTelemetryPayload(payload).ok ? payload
    : deepFreeze({
      schema: TELEMETRY_SCHEMA, simulation: true, readOnly: true,
      rpc: false, signing: false,
      director: { phase: 'standby', shield: 'passive', alerts: 0 },
      weapon: { id: COMPOSITE_WEAPON.id, boundTo: 'katordi.right_hand', minted: false },
      guardians: GUARDIAN_IDS.map((id) =>
        ({ id, status: 'UNKNOWN', loadout: LOADOUT_IDS[id] })),
      vectors: [],
    });
}

const FORBIDDEN_KEY = /secret|password|passwd|private|seed|mnemonic|token|credential|api[_-]?key|device|useragent|memory|heap|address|wallet|rpc|signing[_-]?key/i;
const FORBIDDEN_VALUE = /-----BEGIN|ghp_[A-Za-z0-9]{10,}|github_pat_|AKIA[0-9A-Z]{16}|xox[baprs]-|kat1[a-z0-9]{20,}|bc1[a-z0-9]{20,}/;

// Exact-shape validation of an exported payload: exact keys at every
// level, enum values only, byte cap, forbidden key/value scan.
export function validateTelemetryPayload(p) {
  const bad = (code) => ({ ok: false, code });
  if (!p || typeof p !== 'object' || Array.isArray(p)) return bad('TELEMETRY_SCHEMA');
  let json;
  try { json = JSON.stringify(p); } catch { return bad('TELEMETRY_SCHEMA'); }
  if (json.length > TELEMETRY_CAPS.maxPayloadBytes) return bad('TELEMETRY_TOO_LARGE');
  if (FORBIDDEN_VALUE.test(json)) return bad('TELEMETRY_FORBIDDEN_VALUE');
  const exact = (o, want) => o && typeof o === 'object' && !Array.isArray(o) &&
    Object.keys(o).sort().join(',') === want;
  if (!exact(p, 'director,guardians,readOnly,rpc,schema,signing,simulation,vectors,weapon'))
    return bad('TELEMETRY_SCHEMA');
  // 'rpc'/'signing' are allowed ONLY as the literal false flags.
  for (const k of Object.keys(p))
    if (k !== 'rpc' && k !== 'signing' && FORBIDDEN_KEY.test(k))
      return bad('TELEMETRY_FORBIDDEN_KEY');
  if (p.schema !== TELEMETRY_SCHEMA || p.simulation !== true ||
      p.readOnly !== true || p.rpc !== false || p.signing !== false)
    return bad('TELEMETRY_SCHEMA');
  if (!exact(p.director, 'alerts,phase,shield') ||
      !DIRECTOR_PHASES.includes(p.director.phase) ||
      !['passive', 'active'].includes(p.director.shield) ||
      !Number.isInteger(p.director.alerts) || p.director.alerts < 0)
    return bad('TELEMETRY_SCHEMA');
  if (!exact(p.weapon, 'boundTo,id,minted') ||
      p.weapon.id !== COMPOSITE_WEAPON.id ||
      p.weapon.boundTo !== 'katordi.right_hand' || p.weapon.minted !== false)
    return bad('TELEMETRY_SCHEMA');
  if (!Array.isArray(p.guardians) || p.guardians.length !== GUARDIAN_IDS.length)
    return bad('TELEMETRY_SCHEMA');
  for (let i = 0; i < GUARDIAN_IDS.length; i++) {
    const g = p.guardians[i];
    if (!exact(g, 'id,loadout,status') || g.id !== GUARDIAN_IDS[i] ||
        !GUARDIAN_STATUSES.includes(g.status) ||
        g.loadout !== LOADOUT_IDS[g.id]) return bad('TELEMETRY_SCHEMA');
  }
  if (!Array.isArray(p.vectors) || p.vectors.length > TELEMETRY_CAPS.maxVectors)
    return bad('TELEMETRY_SCHEMA');
  for (const v of p.vectors)
    if (!exact(v, 'count,type') || !sanitizeVector(v)) return bad('TELEMETRY_SCHEMA');
  return { ok: true };
}

// Director state machine (read-only): validated alert events walk
// beacon-flare -> shield-raise -> summon -> counter-sweep ->
// shield-passive -> standby via tick(). No RPC, no signing, no
// outbound anything; snapshot()/exportJson() are the only outputs.
export function createDirector({ now = () => Date.now() } = {}) {
  const state = {
    phase: 'standby', shield: 'passive', alerts: 0,
    rejected: 0, rateLimited: 0, vectors: [],
    guardians: Object.fromEntries(GUARDIAN_IDS.map((id) => [id, { status: 'UNKNOWN' }])),
    readOnly: true, rpc: false, signing: false,
  };
  const stamps = [];
  const SEQUENCE = ['beacon-flare', 'shield-raise', 'summon',
    'counter-sweep', 'shield-passive'];
  let step = -1;
  return Object.freeze({
    readOnly: true, rpc: false, signing: false,
    // Guardian status intake: enum only, everything else dropped.
    observeGuardian(id, status) {
      if (!GUARDIAN_IDS.includes(id) || !GUARDIAN_STATUSES.includes(status))
        return Object.freeze({ ok: false, code: 'STATUS_REJECTED' });
      state.guardians[id] = { status };
      return Object.freeze({ ok: true });
    },
    emit(event) {
      const v = validateAlertEvent(event);
      if (!v.ok) {
        state.rejected++;
        return Object.freeze({ ok: false, code: v.code, simulation: true });
      }
      if (state.phase !== 'standby') {
        state.rateLimited++;
        return Object.freeze({ ok: false, code: 'DIRECTOR_BUSY', simulation: true });
      }
      const t = now();
      while (stamps.length && t - stamps[0] >= TELEMETRY_CAPS.windowMs) stamps.shift();
      if (stamps.length >= TELEMETRY_CAPS.maxAlertsPerWindow) {
        state.rateLimited++;
        return Object.freeze({ ok: false, code: 'RATE_LIMITED', simulation: true });
      }
      stamps.push(t);
      state.alerts++;
      state.vectors = [{ type: 'malicious-traffic', count: v.count }];
      step = 0;
      state.phase = SEQUENCE[step];
      state.shield = 'active';
      return Object.freeze({ ok: true, simulation: true, phase: state.phase,
        shield: state.shield, readOnly: true, rpc: false, signing: false });
    },
    tick() {
      if (step < 0) return Object.freeze({ ok: true, phase: state.phase });
      step++;
      if (step >= SEQUENCE.length) {
        step = -1; state.phase = 'standby'; state.shield = 'passive';
        state.vectors = [];
      } else {
        state.phase = SEQUENCE[step];
        if (state.phase === 'shield-passive') state.shield = 'passive';
      }
      return Object.freeze({ ok: true, phase: state.phase, shield: state.shield });
    },
    snapshot() {
      return exportTelemetry({
        phase: state.phase, shield: state.shield, alerts: state.alerts,
        guardians: state.guardians, vectors: state.vectors,
      });
    },
    exportJson() { return JSON.stringify(this.snapshot()); },
    // No command surface exists: send/sign/rpc are refused, always.
    send() { return Object.freeze({ ok: false, code: 'READ_ONLY' }); },
    sign() { return Object.freeze({ ok: false, code: 'READ_ONLY' }); },
    rpcCall() { return Object.freeze({ ok: false, code: 'READ_ONLY' }); },
  });
}
