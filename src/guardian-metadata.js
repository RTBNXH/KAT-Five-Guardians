// Guardian metadata consumption: loader + semantic validator-lite.
// Canonical data: data/guardians.json (schema_version 1.1.0), strict schema: data/guardians.schema.json.
// src/katordi-loader.js is the render-projection loader (G/W/F) embedded
// in the prototype page; it gates rendering on structural checks. Full
// validity = schema (tools/validate-guardians.mjs) + this semantic layer.
// (validate with tools/validate-guardians.mjs). This module adds the
// cross-field checks JSON Schema alone does not express here: id<->part
// binding, fusion order/window sanity, dock targets, palette hex<->rgb
// agreement, and model status coupling. Browser + Node, no dependencies.
// Fused pose values are first-pass numbers from the prototype (not yet
// render-verified); treat them as provisional until DeWayn's playthrough.
export const GUARDIAN_PARTS = {
  forge: 'right_arm', sentinel: 'left_arm', pulse: 'torso',
  nexus: 'hips_legs', sovereign: 'head',
};
export const GUARDIAN_IDS = Object.keys(GUARDIAN_PARTS);

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export function validateGuardianMetadata(data) {
  const errors = [], warnings = [];
  if (!data || typeof data !== 'object') return { valid: false, errors: ['not an object'], warnings };
  if (data.schema_version !== '1.1.0') errors.push('schema_version must be "1.1.0"');
  if (data.collection !== 'kat-five-guardians') errors.push('collection must be "kat-five-guardians"');
  const kd = data.combined_form || {};
  if (kd.id !== 'katordi' || kd.name !== 'Katordi')
    errors.push('combined_form must be katordi/Katordi');
  if (!Array.isArray(kd.formed_from) || [...kd.formed_from].sort().join() !== [...GUARDIAN_IDS].sort().join())
    errors.push('combined_form.formed_from must be exactly the five guardian ids');
  const phases = (kd.timeline && kd.timeline.phases) || [];
  if (!(kd.timeline && kd.timeline.duration_s > 0) || !phases.length ||
      phases[0].start !== 0 || phases[phases.length - 1].end !== 1 ||
      phases.some((ph, i) => !(ph.start < ph.end) || (i && ph.start !== phases[i - 1].end)))
    errors.push('combined_form.timeline phases must be contiguous 0..1');
  const sockIds = (kd.sockets || []).map((x) => x && x.id).sort().join();
  if (sockIds !== 'HIP,NECK,SHL_L,SHL_R')
    errors.push('combined_form.sockets must be HIP/SHL_R/SHL_L/NECK');
  for (const sock of kd.sockets || [])
    if (!GUARDIAN_IDS.includes(sock.parent) || !GUARDIAN_IDS.includes(sock.child) || sock.parent === sock.child)
      errors.push(`socket ${sock.id}: parent/child must be distinct guardians`);
  const abilitySources = (kd.abilities || []).map((x) => x && x.source).sort().join();
  if (abilitySources !== [...GUARDIAN_IDS].sort().join())
    errors.push('combined_form.abilities must hold one ability per guardian');
  if (!Array.isArray(kd.states) || kd.states.length !== 5 || new Set(kd.states).size !== 5)
    errors.push('combined_form.states must hold 5 distinct states');
  const em = kd.emblem || {};
  if (!em.color || !/^#[0-9A-F]{6}$/.test(em.color.hex || '') ||
      !Array.isArray(em.color.rgb) || em.color.rgb.length !== 3 ||
      em.color.rgb.some((v, i) => Math.abs(v - hexToRgb(em.color.hex)[i]) > 0.001))
    errors.push('combined_form.emblem.color hex/rgb disagree');
  if (em.anchor_xy !== null && (!Array.isArray(em.anchor_xy) || em.anchor_xy.length !== 2))
    errors.push('combined_form.emblem.anchor_xy must be null or vec2');
  // Eligibility thresholds are owner decisions: null means pending, never
  // filled in by tooling. Warn (not error) while any remain undecided.
  const el = kd.eligibility || {};
  if (el.required_guardians !== 5) errors.push('eligibility.required_guardians must be 5');
  for (const k of ['distinct_owners_required', 'min_confirmations', 'grace_period_s'])
    if (el[k] === null || el[k] === undefined)
      warnings.push(`eligibility.${k} is null (owner decision pending)`);
  const km = kd.model || {};
  if (km.status === 'pending') {
    if (km.format !== null || km.uri !== null || km.sha256 !== null)
      errors.push('combined_form pending model must keep format/uri/sha256 null');
  } else if (km.status === 'injected') {
    if (!km.format || !km.uri || !/^[0-9a-f]{64}$/.test(km.sha256 || ''))
      errors.push('combined_form injected model requires format, uri, and sha256');
  } else errors.push('combined_form.model.status must be "pending" or "injected"');
  if (!kd.sprites || kd.sprites.atlas_key !== 'katordi' ||
      JSON.stringify(kd.sprites.cell_px) !== '[288,288]')
    errors.push('combined_form.sprites must be katordi atlas, 288x288 cells');
  const list = Array.isArray(data.metadata) ? data.metadata : [];
  if (list.length !== 5) errors.push(`metadata must hold exactly 5 guardians, got ${list.length}`);
  const seen = new Set(), orders = new Set();
  for (const g of list) {
    const at = `guardian ${g && g.id}`;
    if (!GUARDIAN_IDS.includes(g.id)) { errors.push(`${at}: unknown id`); continue; }
    if (seen.has(g.id)) errors.push(`${at}: duplicate guardian`);
    seen.add(g.id);
    if (g.part !== GUARDIAN_PARTS[g.id])
      errors.push(`${at}: part "${g.part}" != expected "${GUARDIAN_PARTS[g.id]}"`);
    const a = g.attributes || {};
    for (const slot of ['body', 'emissive']) {
      const c = a.palette && a.palette[slot];
      if (!c || !/^#[0-9A-F]{6}$/.test(c.hex || '')) { errors.push(`${at} palette.${slot}: bad hex`); continue; }
      if (!Array.isArray(c.rgb) || c.rgb.length !== 3) { errors.push(`${at} palette.${slot}: rgb must be vec3`); continue; }
      const want = hexToRgb(c.hex);
      // rgb is stored rounded to 3 decimals; allow that rounding only.
      if (c.rgb.some((v, i) => Math.abs(v - want[i]) > 0.001))
        errors.push(`${at} palette.${slot}: rgb ${c.rgb} disagrees with hex ${c.hex}`);
    }
    const f = a.fusion || {};
    if (orders.has(f.order)) errors.push(`${at}: duplicate fusion order ${f.order}`);
    orders.add(f.order);
    if (!(f.window && f.window.start < f.window.end))
      errors.push(`${at}: fusion window start must be < end`);
    if (f.docks_to && f.docks_to.entity !== null && !GUARDIAN_IDS.includes(f.docks_to.entity))
      errors.push(`${at}: docks_to unknown entity`);
    if (f.docks_to && f.docks_to.entity === g.id) errors.push(`${at}: docks to itself`);
    const m = a.model || {};
    if (m.status === 'pending') {
      if (m.format !== null || m.uri !== null || m.sha256 !== null)
        errors.push(`${at}: pending model must keep format/uri/sha256 null`);
    } else if (m.status === 'injected') {
      // Schema alone permits nulls here; consumption requires real values.
      if (!m.format || !m.uri || !/^[0-9a-f]{64}$/.test(m.sha256 || ''))
        errors.push(`${at}: injected model requires format, uri, and sha256`);
    } else errors.push(`${at}: model.status must be "pending" or "injected"`);
    if (!a.inscription || a.inscription.slot !== g.id)
      errors.push(`${at}: inscription.slot must equal guardian id`);
    if (!a.sprites || a.sprites.atlas_key !== g.id)
      errors.push(`${at}: sprites.atlas_key must equal guardian id`);
    if (!a.extensions || typeof a.extensions !== 'object' || Array.isArray(a.extensions))
      errors.push(`${at}: extensions must be an object`);
  }
  for (const id of GUARDIAN_IDS) if (!seen.has(id)) errors.push(`missing guardian ${id}`);
  if ([...orders].sort().join() !== '1,2,3,4,5')
    errors.push('fusion orders must be exactly 1..5');
  // Docking order should respect window starts (assembly sequence sanity).
  const byOrder = [...list].sort((x, y) => x.attributes.fusion.order - y.attributes.fusion.order);
  for (let i = 1; i < byOrder.length; i++)
    if (byOrder[i].attributes.fusion.window.start < byOrder[i - 1].attributes.fusion.window.start)
      warnings.push('fusion window starts are not monotonic with order');
  return { valid: errors.length === 0, errors, warnings };
}

export function indexGuardians(data) {
  const { valid, errors } = validateGuardianMetadata(data);
  if (!valid) throw new Error('invalid guardian metadata: ' + errors.join('; '));
  return Object.fromEntries(data.metadata.map((g) => [g.id, g]));
}

// Fetch is optional/injected so Node tests and offline inscription builds
// can pass parsed JSON directly via validateGuardianMetadata/indexGuardians.
export async function loadGuardianMetadata(url = 'data/guardians.json', fetchImpl) {
  const doFetch = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!doFetch) throw new Error('no fetch available; pass fetchImpl or parsed JSON');
  const res = await doFetch(url);
  if (!res || res.ok === false) throw new Error('failed to load guardian metadata from ' + url);
  const data = await res.json();
  return { data, byId: indexGuardians(data) };
}
