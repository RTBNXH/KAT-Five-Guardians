/* KATLAS Citizens — DeWayn's own character engines (2026-12-26).
 *
 * Canonical registry for the three character generators DeWayn
 * wrote himself (for Tezos and another chain) and handed over on
 * 2026-12-26 to become KATLAS Citizens engines:
 *   - 'dirty-blocks'  The Dirty Blocks
 *   - 'clowns'        Clowns on the Block — Voxel Clown Studio
 *   - 'gpk-blox'      GPK Blox 3D — Front-Facing Studio
 *
 * Every engine is SEED-DETERMINISTIC: a Mulberry32 PRNG keyed by
 * a numeric seed picks every trait, and the studio's pickers then
 * override individual traits. A generated character is therefore
 * fully and exactly reproduced by a small native spec:
 *   { seed, <trait fields...> }
 * That spec is what a claim inscription carries (envelope key
 * 'spec', sibling of 'engine'); identity/uniqueness of an engine
 * citizen is engine + canonical spec. The engines' own catalogs
 * (names below) are DeWayn's, transcribed from his files
 * unchanged — his files themselves are preserved untouched in
 * the repo under dewayn-generators-2026-12-26/.
 *
 * Field model (uniform across engines; values are HIS):
 *   seed        integer, engine seed range
 *   skin        palette index (dirty/clowns) or palette hex (gpk)
 *   accent      palette index / hex (his 'slime' / 'accent')
 *   shirtColor  palette index / hex
 *   pantsColor  palette index / hex
 *   face        option index (dirty/clowns) or option id (gpk)
 *   shirt       option index / id (shirt design / decal)
 *   head        option index / id (head mutation)
 *   body        option index / id (body horror / prop / mutation)
 *   flies,fumes boolean particle toggles (dirty + gpk only;
 *               part of the look, so part of the spec; clowns
 *               has no such toggles and forbids the keys)
 * Strict: unknown engines, unknown keys, out-of-range indices,
 * unknown ids, off-palette hexes and wrong types all reject
 * (return null) — fail closed, same as the voxel parser.
 */

const IDX = (names) => ({ kind: 'index', size: names.length, names });
const IDS = (pairs) => ({ kind: 'id', size: pairs.length,
  ids: pairs.map((p) => p.id),
  names: pairs.map((p) => p.name) });
const HEX = (hexes) => ({ kind: 'hex', size: hexes.length, hexes });

export const KATLAS_ENGINES = {
  'dirty-blocks': {
    id: 'dirty-blocks',
    title: 'The Dirty Blocks',
    short: 'Dirty Blocks',
    seedMin: 0, seedMax: 4294967295,
    fields: [
      ['skin', IDX(["Zombie Moss","Rotten Olive","Bruised Violet","Corpse Teal","Jaundice Tan","Classic Blox","Umber Clay","Ash Ghoul","Radioactive Skin","Crimson Rash"])],
      ['accent', IDX(["Toxic Lime","Acid Bile","Nether Ooze","Ectoplasm","Blood Sludge","Booger Snot","Void Tar","Mutagen Pink"])],
      ['shirtColor', IDX(["Grime Charcoal","Faded Cyan","Stained White","Hazard Gold","Rust Orange","Sludge Olive","Dried Maroon","Cyber Indigo","Sewer Brown","Toxic Mint"])],
      ['pantsColor', IDX(["Rotted Denim","Mud Cargo","Hazmat Yellow","Void Black","Swamp Moss","Nether Jorts","Rust Workwear","Ashen Gray"])],
      ['face', IDX(["Snot Drip","Slime Barf","Bug-Eyed","Zit Creeper","Zombie Stitch","Melting Pixels","Dangling Eye","X-Eyes Dead","Toothless Grin","Cyber Visor","Booger Snort","Acid Drool"])],
      ['shirt', IDX(["I ♥ ROT","Biohazard","Exposed Ribs","Sloppy Burger","ROTTEN Tee","Mega Band-Aid","Moldy Cheese","Silverfish Nest","Ooze Barrel","Worm Infested","Slime Splatter","Hazmat Suit"])],
      ['head', IDX(["Bald Scalp","Exposed Brain","Melting Slime","Toilet Plunger","Cracked Skull","Trash Can Lid","Spring Eyes","Cyber Mohawk","Garbage Bag"])],
      ['body', IDX(["Standard Blox","Tentacle Arm","Hollow Ribcage","Neck Bolts","Trash Bin Torso","Dripping Pixels"])],
      ['flies', { kind: 'bool' }],
      ['fumes', { kind: 'bool' }],
    ],
  },
  'clowns': {
    id: 'clowns',
    title: 'Clowns on the Block',
    short: 'Clowns',
    seedMin: 0, seedMax: 9999999,
    fields: [
      ['skin', IDX(["Chalk White","Grease Cream","Peach Block","Warm Tan","Cocoa Brick","Zombie Mint","Toxic Slime","Bubblegum","Ghost Blue","Asphalt Gray"])],
      ['accent', IDX(["Circus Red","Toxic Lime","Cyber Purple","Electric Cyan","Hot Magenta","Blaze Orange","Circus Gold","Cobalt Blue"])],
      ['shirtColor', IDX(["Arcade Black","Bulls-Eye Red","Block Yellow","Slime Green","Royal Purple","Street Blue","Traffic Orange","Neon Pink","Cloud White","Teal Turq"])],
      ['pantsColor', IDX(["Baggy Denim","Checker Purple","Clown Crimson","Mustard Baggy","Alley Charcoal","Acid Green","Bubble Pink","Subway Teal"])],
      ['face', IDX(["Manic Grin","Sad Trombone","Bug-Eyed","Paint Smear","Stitched Smile","Melting Makeup","Popped Eyeball","X-Eyes KO","Gap-Tooth Laugh","Neon Shades","Honk Snort","Dripping Grease"])],
      ['shirt', IDX(["Polka Riot","Stripes & Stars","Target Bulls-Eye","Boombox Crew","BLOCK KING Tee","Giant Bowtie","Confetti Splash","Chain & Ruff","Hazard Clown","Starburst","Paint Splatter","Street Suit"])],
      ['head', IDX(["Bald Block Dome","Rainbow Voxel Fro","Dunce / Party Cone","Top Hat","Propeller Beanie","Jester Horns","Spring Eyeballs","Mohawk Spikes","Bucket Hat"])],
      ['body', IDX(["Classic Block Rig","Balloon-Animal Arm","Giant Ruff Collar","Oversized Shoe Rig","Spring-Coil Torso","Dripping Paint FX"])],
    ],
  },
  'gpk-blox': {
    id: 'gpk-blox',
    title: 'GPK Blox',
    short: 'GPK Blox',
    seedMin: 1, seedMax: 9999999,
    fields: [
      ['skin', HEX(["#6DFF4F","#F5CD47","#86EFAC","#93C5FD","#FCA5A5","#D8B4FE","#FDBA74","#CBD5E1","#FDE047","#5EEAD4"])],
      ['accent', HEX(["#6DFF4F","#22C55E","#EAB308","#EC4899","#06B6D4","#A855F7","#F97316","#EF4444"])],
      ['shirtColor', HEX(["#1E293B","#7C3AED","#DC2626","#059669","#D97706","#2563EB","#DB2777","#334155","#4D7C0F","#0F172A"])],
      ['pantsColor', HEX(["#0F172A","#1E3A8A","#3F6212","#7F1D1D","#4C1D95","#334155","#78350F","#111827"])],
      ['face', IDS([{"id":"snot","name":"Snot Rocket"},{"id":"barf","name":"Slime Barf"},{"id":"bugeyed","name":"Bug-Eyed"},{"id":"zit","name":"Zit Volcano"},{"id":"rot","name":"Stitched Rot"},{"id":"melt","name":"Face Melt"},{"id":"dangle","name":"Dangling Eye"},{"id":"xscream","name":"X-Eyes Screamer"},{"id":"toothless","name":"Toothless Grin"},{"id":"wink","name":"Fly-Swatter Wink"},{"id":"snort","name":"Booger Snort"},{"id":"drool","name":"Acid Drool"}])],
      ['shirt', IDS([{"id":"trash","name":"I ♥ TRASH"},{"id":"bio","name":"Biohazard"},{"id":"guts","name":"Exposed Guts"},{"id":"burger","name":"Sloppy Burger"},{"id":"rotten","name":"ROTTEN Tee"},{"id":"bandaid","name":"Mega Band-Aid"},{"id":"cheese","name":"Moldy Swiss"},{"id":"roaches","name":"Roach Nest"},{"id":"barrel","name":"Ooze Barrel"},{"id":"worms","name":"Worm Infested"},{"id":"splatter","name":"Slime Splatter"},{"id":"hazmat","name":"Hazmat Suit"}])],
      ['head', IDS([{"id":"bald","name":"Bald Scalp"},{"id":"brain","name":"Swollen Brain"},{"id":"slime","name":"Melting Slime"},{"id":"plunger","name":"Toilet Plunger"},{"id":"cracked","name":"Cracked Skull"},{"id":"trashlid","name":"Trash Can Lid"},{"id":"springs","name":"Spring Eyeballs"},{"id":"mohawk","name":"Toxic Mohawk"},{"id":"bag","name":"Garbage Bag"}])],
      ['body', IDS([{"id":"normal","name":"Normal Blox"},{"id":"tentacle","name":"Mutant Tentacle Arm"},{"id":"ribs","name":"Exposed Ribs"},{"id":"bolts","name":"Stitched Bolts"},{"id":"trashbin","name":"Trash Bin Torso"},{"id":"drips","name":"Slime Drips"}])],
      ['flies', { kind: 'bool' }],
      ['fumes', { kind: 'bool' }],
    ],
  },
};

export const KATLAS_ENGINE_IDS = Object.keys(KATLAS_ENGINES);

export function katlasEngine(id) {
  return (typeof id === 'string'
    && Object.prototype.hasOwnProperty.call(KATLAS_ENGINES, id))
    ? KATLAS_ENGINES[id] : null;
}

/* Trait-space size per engine over the catalog dimensions
 * (seed excluded — the seed is the roll, the traits are the
 * identity; this matches how GPK's own TOTAL_COMBINATIONS is
 * computed in DeWayn's file: 12 x 12 x 9 x 6 x 10 x 8 x 10 x 8
 * = 49,766,400 for every engine — all three share the same
 * catalog shape). The flies/fumes particle toggles (dirty +
 * gpk) are two extra binary look options on top of that. */
export function engineCombinations(engineId) {
  const e = katlasEngine(engineId);
  if (!e) return null;
  return e.fields.reduce((p, [, f]) => p * (f.kind === 'bool' ? 1 : f.size), 1);
}

/* Validate + canonicalise a native engine spec, naming the
 * FIRST failing field (2026-12-26, DeWayn's loud-failure rule:
 * a rejected studio spec must say WHICH field failed and why —
 * never a silent null). Returns { ok:true, spec } with the
 * canonical spec (keys in field order, hexes upper-cased), or
 * { ok:false, field, reason }. Every field is required; no
 * extra keys. validateEngineSpec below keeps the original
 * null-on-failure contract for existing callers. */
export function validateEngineSpecVerbose(engineId, spec) {
  const e = katlasEngine(engineId);
  if (!e) return { ok: false, field: 'engine',
    reason: 'unknown engine "' + String(engineId) + '"' };
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    return { ok: false, field: 'spec',
      reason: 'spec is not an object' };
  }
  const allowed = new Set(['seed', ...e.fields.map(([k]) => k)]);
  for (const k of Object.keys(spec)) {
    if (!allowed.has(k)) return { ok: false, field: k,
      reason: 'unknown field "' + k + '" for ' + e.title };
  }
  if (!Number.isInteger(spec.seed)
      || spec.seed < e.seedMin || spec.seed > e.seedMax) {
    return { ok: false, field: 'seed',
      reason: 'seed must be an integer in '
        + e.seedMin + '..' + e.seedMax + ', got '
        + JSON.stringify(spec.seed) };
  }
  const out = { seed: spec.seed };
  for (const [key, f] of e.fields) {
    const v = spec[key];
    if (v === undefined) return { ok: false, field: key,
      reason: 'field "' + key + '" is missing' };
    if (f.kind === 'index') {
      if (!Number.isInteger(v) || v < 0 || v >= f.size) {
        return { ok: false, field: key,
          reason: 'field "' + key + '" must be an integer in 0..'
            + (f.size - 1) + ', got ' + JSON.stringify(v) };
      }
      out[key] = v;
    } else if (f.kind === 'id') {
      if (typeof v !== 'string' || !f.ids.includes(v)) {
        return { ok: false, field: key,
          reason: 'field "' + key + '" must be one of '
            + f.ids.join('/') + ', got ' + JSON.stringify(v) };
      }
      out[key] = v;
    } else if (f.kind === 'hex') {
      if (typeof v !== 'string') {
        return { ok: false, field: key,
          reason: 'field "' + key + '" must be a palette colour string, got '
            + JSON.stringify(v) };
      }
      const up = v.toUpperCase();
      if (!f.hexes.includes(up)) {
        return { ok: false, field: key,
          reason: 'field "' + key + '" colour ' + v
            + ' is not in the ' + e.title + ' palette' };
      }
      out[key] = up;
    } else if (f.kind === 'bool') {
      if (typeof v !== 'boolean') {
        return { ok: false, field: key,
          reason: 'field "' + key + '" must be true or false, got '
            + JSON.stringify(v) };
      }
      out[key] = v;
    } else return { ok: false, field: key,
      reason: 'field "' + key + '" has an unknown kind' };
  }
  return { ok: true, spec: out };
}

export function validateEngineSpec(engineId, spec) {
  const r = validateEngineSpecVerbose(engineId, spec);
  return r.ok ? r.spec : null;
}

/* Canonical identity key: engine + canonical spec serialised in
 * field order. Two claims are the same citizen iff their keys
 * are equal. */
export function engineSpecKey(engineId, spec) {
  const s = validateEngineSpec(engineId, spec);
  if (s === null) return null;
  return 'eng:' + engineId + ':' + JSON.stringify(s);
}

/* The claim envelope for an engine citizen (name optional,
 * label only — same rule as voxel citizens). */
export function engineCharacterEnvelope(engineId, spec, name) {
  const s = validateEngineSpec(engineId, spec);
  if (s === null) return null;
  const env = { p: 'katlas', op: 'character', engine: engineId, spec: s };
  if (name !== undefined && name !== null) env.name = name;
  return env;
}

/* Human trait summary from HIS catalog names. */
export function engineTraitSummary(engineId, spec) {
  const e = katlasEngine(engineId);
  const s = validateEngineSpec(engineId, spec);
  if (!e || s === null) return null;
  const parts = ['Seed ' + s.seed];
  for (const [key, f] of e.fields) {
    if (f.kind === 'index') parts.push(f.names[s[key]]);
    else if (f.kind === 'id') parts.push(f.names[f.ids.indexOf(s[key])]);
    else if (f.kind === 'hex') parts.push(s[key]);
    else if (f.kind === 'bool') { if (s[key]) parts.push(key === 'flies' ? 'Flies' : 'Fumes'); }
  }
  return parts.join(' · ');
}
