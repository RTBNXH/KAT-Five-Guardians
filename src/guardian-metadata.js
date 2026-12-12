// Guardian metadata consumption: loader + semantic validator-lite.
// Canonical data: data/guardians.json, strict schema: data/guardians.schema.json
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
  if (data.schema_version !== '1.0.0') errors.push('schema_version must be "1.0.0"');
  if (data.collection !== 'kat-five-guardians') errors.push('collection must be "kat-five-guardians"');
  if (!data.combined_form || data.combined_form.id !== 'katordi')
    errors.push('combined_form.id must be "katordi"');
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
