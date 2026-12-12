/* KAT metadata loader. Strict structural checks, no dependencies.
   Integrated 2026-12-12 from DeWayn's katordi-loader.js with minimal
   hardening (unknown-key rejection, id<->part binding, NaN rgb,
   combined_form socket/ability/state/emblem checks); render-projection
   shape (G/W/F) unchanged. Schema + src/guardian-metadata.js remain
   the full-validity authority; this loader gates rendering.
   Browser: window.loadMeta(doc)   Node: require('./katordi-loader.js').loadMeta(doc)
   CLI:     node katordi-loader.js guardians.json                                  */
(function (root) {
  const IDS = ['forge', 'sentinel', 'pulse', 'nexus', 'sovereign'],
    PARTS = { right_arm: 'right arm', left_arm: 'left arm', torso: 'torso', hips_legs: 'hips and legs', head: 'head' },
    SOCK = ['GROUND', 'HIP', 'SHL_R', 'SHL_L', 'NECK'];
  function loadMeta(doc) {
    const E = [], e = (p, m) => E.push(p + ': ' + m);
    const num = (v, p, lo, hi) => { if (typeof v !== 'number' || !isFinite(v)) e(p, 'number expected'); else if ((lo !== undefined && v < lo) || (hi !== undefined && v > hi)) e(p, 'out of range'); };
    const v3 = (v, p) => { if (!Array.isArray(v) || v.length !== 3) e(p, 'vec3 expected'); else v.forEach((x, i) => num(x, p + '[' + i + ']')); };
    const col = (c, p) => { if (!c || !/^#[0-9A-F]{6}$/.test(c.hex)) e(p + '.hex', 'bad hex'); else if (!Array.isArray(c.rgb) || c.rgb.length !== 3 || c.rgb.some(x => typeof x !== 'number' || !isFinite(x) || x < 0 || x > 1)) e(p + '.rgb', 'three values in 0..1 expected'); };
    const keys = (o, p, allowed) => { if (o) Object.keys(o).forEach(k => { if (!allowed.includes(k)) e(p, 'unknown key ' + k); }); };
    keys(doc, '$', ['schema_version', 'collection', 'combined_form', 'metadata']);
    if (!doc || doc.schema_version !== '1.1.0') e('schema_version', 'expected 1.1.0');
    const kd = doc && doc.combined_form;
    if (!kd || kd.id !== 'katordi' || kd.name !== 'Katordi') e('combined_form', 'id/name must be katordi/Katordi');
    else {
      keys(kd, 'combined_form', ['id', 'name', 'role', 'formed_from', 'states', 'timeline', 'sockets', 'latch', 'abilities', 'emblem', 'eligibility', 'model', 'sprites', 'extensions']);
      num(kd.timeline && kd.timeline.duration_s, 'combined_form.timeline.duration_s', 1, 120);
      if (!Array.isArray(kd.formed_from) || kd.formed_from.length !== 5 || IDS.some(id => !kd.formed_from.includes(id))) e('combined_form.formed_from', 'exactly the five guardian ids expected');
      if (!Array.isArray(kd.states) || kd.states.length !== 5) e('combined_form.states', 'exactly 5 states expected');
      if (!Array.isArray(kd.sockets) || kd.sockets.length !== 4 || ['HIP', 'SHL_R', 'SHL_L', 'NECK'].some(id => !kd.sockets.some(x => x && x.id === id))) e('combined_form.sockets', 'HIP/SHL_R/SHL_L/NECK sockets expected');
      if (!Array.isArray(kd.abilities) || kd.abilities.length !== 5 || IDS.some(id => !kd.abilities.some(x => x && x.source === id))) e('combined_form.abilities', 'one ability per guardian expected');
      const an = kd.emblem && kd.emblem.anchor_xy;
      if (an !== null && (!Array.isArray(an) || an.length !== 2 || an.some(x => typeof x !== 'number' || !isFinite(x)))) e('combined_form.emblem.anchor_xy', 'null or vec2 expected');
      if (!kd.eligibility || kd.eligibility.required_guardians !== 5) e('combined_form.eligibility.required_guardians', 'expected 5');
    }
    const md = doc && doc.metadata;
    if (!Array.isArray(md) || md.length !== 5) e('metadata', 'exactly 5 entries expected');
    else {
      if (IDS.some(id => !md.some(g => g && g.id === id))) e('metadata', 'each of the five guardian ids must appear once');
      md.forEach((g, i) => {
        const p = 'metadata[' + i + ']';
        if (!g || !IDS.includes(g.id)) { e(p + '.id', 'unknown id'); return; }
        keys(g, p, ['id', 'name', 'role', 'part', 'attributes']);
        keys(g.attributes, p + '.attributes', ['palette', 'proportions', 'pose', 'fusion', 'ability', 'rig', 'model', 'inscription', 'sprites', 'extensions']);
        if (!PARTS[g.part]) e(p + '.part', 'unknown part');
        else if (g.part !== { forge: 'right_arm', sentinel: 'left_arm', pulse: 'torso', nexus: 'hips_legs', sovereign: 'head' }[g.id]) e(p + '.part', 'part does not match guardian id');
        ['name', 'role'].forEach(k => { if (typeof g[k] !== 'string' || !g[k]) e(p + '.' + k, 'string expected'); });
        const a = g.attributes || {}, pr = a.proportions || {}, po = a.pose || {}, fz = po.fused || {}, rg = po.ring || {}, fu = a.fusion || {}, w = fu.window || {};
        col(a.palette && a.palette.body, p + '.palette.body'); col(a.palette && a.palette.emissive, p + '.palette.emissive');
        ['body_width', 'body_height', 'body_length', 'head_size'].forEach(k => num(pr[k], p + '.proportions.' + k, 1e-4));
        v3(fz.position, p + '.pose.fused.position'); v3(fz.rotation_euler, p + '.pose.fused.rotation_euler'); num(fz.scale, p + '.pose.fused.scale', 1e-4);
        num(rg.angle_deg, p + '.pose.ring.angle_deg', 0, 359.999); num(rg.radius_start, p + '.pose.ring.radius_start', 1e-4); num(rg.radius_end, p + '.pose.ring.radius_end', 1e-4);
        num(w.start, p + '.fusion.window.start', 0, 1); num(w.end, p + '.fusion.window.end', 0, 1);
        if (w.end <= w.start) e(p + '.fusion.window', 'end must be greater than start');
        if (!SOCK.includes(fu.socket)) e(p + '.fusion.socket', 'unknown socket');
      });
    }
    if (E.length) return { ok: false, errors: E };
    const by = {}; md.forEach(g => by[g.id] = g);
    return {
      ok: true, errors: [], katordi: kd,
      G: IDS.map(id => { const g = by[id], a = g.attributes, q = a.proportions; return { id, n: g.name.toUpperCase(), role: g.role, part: PARTS[g.part], col: a.palette.body.rgb, em: a.palette.emissive.rgb, w: q.body_width, h: q.body_height, l: q.body_length, hd: q.head_size, ang: a.pose.ring.angle_deg, r0: a.pose.ring.radius_start, r1: a.pose.ring.radius_end }; }),
      W: IDS.map(id => [by[id].attributes.fusion.window.start, by[id].attributes.fusion.window.end]),
      F: IDS.map(id => { const f = by[id].attributes.pose.fused; return { p: f.position, pi: f.rotation_euler[0], s: f.scale }; })
    };
  }
  root.loadMeta = loadMeta;
  if (typeof module !== 'undefined') module.exports = { loadMeta };
  if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
    const r = loadMeta(JSON.parse(require('fs').readFileSync(process.argv[2] || 'guardians.json', 'utf8')));
    console.log(r.ok ? 'OK: 5 guardians + ' + r.katordi.name + ', ' + r.katordi.timeline.duration_s + 's timeline' : 'INVALID\n' + r.errors.join('\n'));
    process.exit(r.ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
