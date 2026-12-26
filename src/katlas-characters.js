/* KATLAS voxel characters (DeWayn 2026-12-26): generative
 * trait-layer characters for the KATLAS city. A character is
 * FULLY described by its trait spec — eight layers, each a
 * named option — and any client rebuilds the identical voxel
 * model from the spec alone (buildCharacterModel is pure and
 * deterministic; characterModelHash fingerprints the model).
 *
 * Claim envelope (inscription, JSON, <= 65,000 B):
 *   {"p":"katlas","op":"character","traits":{...spec...}}
 * First confirmed claim wins the exact combination; the
 * registry lives in src/katlas.js (buildKatlasCharacterRegistry)
 * and is mirrored by the portal local index in
 * src/katlas-ui.js. Claiming costs the inscription size fee
 * (0.05 KAT/KB) + network ONLY — no protocol fee (DeWayn set
 * none). Characters are VOXEL style, matching the city
 * renderer — never 2D layered (DeWayn 2026-12-26 10:11).
 *
 * Model grid: x 0..7 (width), z 0..3 (depth, front = z 2/3
 * face), y 0.. up. Blocks are [x, y, z, "#rrggbb"].
 * Pure module: no chain, network, filesystem access.
 */

/* ---- trait layers ----
 * Order is canonical: spec objects are always serialised in
 * this layer order, and the combination count is the true
 * product of the option counts (computed, never hardcoded). */
export const KATLAS_CHAR_LAYERS = [
  { key: 'body', name: 'Body', options: [
    { id: 'male', name: 'Male', legLen: 4, torsoLen: 5, torsoW: 6, hipW: 4, shoulderW: 6 },
    { id: 'female', name: 'Female', legLen: 4, torsoLen: 5, torsoW: 4, hipW: 6, shoulderW: 4 },
    { id: 'male-tall', name: 'Male — Tall', legLen: 5, torsoLen: 6, torsoW: 6, hipW: 4, shoulderW: 6 },
    { id: 'female-tall', name: 'Female — Tall', legLen: 5, torsoLen: 6, torsoW: 4, hipW: 6, shoulderW: 4 },
    { id: 'male-broad', name: 'Male — Broad', legLen: 4, torsoLen: 5, torsoW: 6, hipW: 6, shoulderW: 8 },
    { id: 'female-broad', name: 'Female — Broad', legLen: 4, torsoLen: 5, torsoW: 6, hipW: 8, shoulderW: 6 },
  ] },
  { key: 'skin', name: 'Skin tone', options: [
    { id: 'porcelain', name: 'Porcelain', color: '#f6d7b8' },
    { id: 'fair', name: 'Fair', color: '#f0c8a0' },
    { id: 'sand', name: 'Sand', color: '#e6b98c' },
    { id: 'honey', name: 'Honey', color: '#d9a05f' },
    { id: 'tan', name: 'Tan', color: '#c98a4b' },
    { id: 'bronze', name: 'Bronze', color: '#a96f35' },
    { id: 'amber', name: 'Amber', color: '#8a5527' },
    { id: 'umber', name: 'Umber', color: '#6e421c' },
    { id: 'deep', name: 'Deep', color: '#52300f' },
    { id: 'espresso', name: 'Espresso', color: '#38200a' },
  ] },
  { key: 'hair', name: 'Hair style', options: [
    { id: 'bald', name: 'Bald' },
    { id: 'buzz', name: 'Buzz Cut' },
    { id: 'fade', name: 'Fade' },
    { id: 'spikes', name: 'Spikes' },
    { id: 'mohawk', name: 'Mohawk' },
    { id: 'waves', name: 'Waves' },
    { id: 'bun', name: 'Top Bun' },
    { id: 'ponytail', name: 'Ponytail' },
    { id: 'braids', name: 'Braids' },
    { id: 'dreads', name: 'Dreads' },
    { id: 'long', name: 'Long' },
    { id: 'afro', name: 'Afro' },
  ] },
  { key: 'hairColor', name: 'Hair colour', options: [
    { id: 'black', name: 'Black', color: '#17171a' },
    { id: 'brown', name: 'Brown', color: '#6b4a26' },
    { id: 'blonde', name: 'Blonde', color: '#e8cf7a' },
    { id: 'red', name: 'Red', color: '#b03a1e' },
    { id: 'orange', name: 'Orange', color: '#e06a1b' },
    { id: 'gold', name: 'Gold', color: '#f4c542' },
    { id: 'pink', name: 'Pink', color: '#ff6bd5' },
    { id: 'purple', name: 'Purple', color: '#8a4bd6' },
    { id: 'blue', name: 'Blue', color: '#29b6ff' },
    { id: 'green', name: 'Green', color: '#2fa84f' },
    { id: 'silver', name: 'Silver', color: '#c9c9ce' },
    { id: 'white', name: 'White', color: '#f5f5f7' },
  ] },
  { key: 'face', name: 'Face', options: [
    { id: 'determined', name: 'Determined', eye: '#17171a', mouth: '#7a2a1a', mouthW: 2, brows: true, blush: false },
    { id: 'chill', name: 'Chill', eye: '#17171a', mouth: '#8a5a2b', mouthW: 1, brows: false, blush: false },
    { id: 'fierce', name: 'Fierce', eye: '#e10618', mouth: '#9e1220', mouthW: 2, brows: true, blush: false },
    { id: 'happy', name: 'Happy', eye: '#17171a', mouth: '#c4552a', mouthW: 2, brows: false, blush: true },
    { id: 'cool', name: 'Cool', eye: '#29b6ff', mouth: '#5a3a6b', mouthW: 1, brows: false, blush: false },
    { id: 'royal', name: 'Royal', eye: '#27408b', mouth: '#7a2a1a', mouthW: 1, brows: true, blush: false },
    { id: 'sly', name: 'Sly', eye: '#2fa84f', mouth: '#2e7d32', mouthW: 1, brows: true, blush: false },
    { id: 'sweet', name: 'Sweet', eye: '#52300f', mouth: '#ff6bd5', mouthW: 2, brows: false, blush: true },
    { id: 'stoic', name: 'Stoic', eye: '#3a3a40', mouth: '#3a3a40', mouthW: 1, brows: true, blush: false },
    { id: 'star', name: 'Star', eye: '#f4c542', mouth: '#c4552a', mouthW: 2, brows: false, blush: true },
  ] },
  { key: 'outfit', name: 'Outfit', options: [
    { id: 'hoodie', name: 'Hoodie', primary: '#2e7d32', accent: '#f5f5f7', pants: '#27408b' },
    { id: 'denim', name: 'Denim Jacket', primary: '#27408b', accent: '#d8d8dc', pants: '#17171a' },
    { id: 'leather', name: 'Leather Jacket', primary: '#241f31', accent: '#8a5a2b', pants: '#17171a' },
    { id: 'armor', name: 'Knight Armor', primary: '#8d8d93', accent: '#f4c542', pants: '#6e6e73' },
    { id: 'robe', name: 'Sorcerer Robe', primary: '#5b2a86', accent: '#b26bff', pants: '#241f31' },
    { id: 'tee', name: 'Classic Tee', primary: '#f5f5f7', accent: '#e10618', pants: '#8a5a2b' },
    { id: 'suit', name: 'Midnight Suit', primary: '#141821', accent: '#f4c542', pants: '#141821' },
    { id: 'crimson', name: 'Crimson Street', primary: '#9e1220', accent: '#17171a', pants: '#17171a' },
    { id: 'goldset', name: 'Gold Set', primary: '#f4c542', accent: '#17171a', pants: '#241f31' },
    { id: 'neon', name: 'Neon Suit', primary: '#10131c', accent: '#29b6ff', pants: '#10131c' },
    { id: 'forest', name: 'Forest Kit', primary: '#4a6741', accent: '#8a5a2b', pants: '#6b4a26' },
    { id: 'royal', name: 'Royal Fit', primary: '#27408b', accent: '#f4c542', pants: '#1a2a52' },
    { id: 'sunset', name: 'Sunset Set', primary: '#ff7a00', accent: '#ff6bd5', pants: '#5b2a86' },
    { id: 'shadow', name: 'Shadow Ops', primary: '#17171a', accent: '#3a3a40', pants: '#0d0d10' },
  ] },
  { key: 'accessory', name: 'Accessory', options: [
    { id: 'none', name: 'None' },
    { id: 'chain', name: 'Gold Chain' },
    { id: 'headphones', name: 'Headphones' },
    { id: 'crown', name: 'Crown' },
    { id: 'cap', name: 'Cap' },
    { id: 'shades', name: 'Shades' },
    { id: 'mic', name: 'Hand Mic' },
    { id: 'sword', name: 'Sword' },
    { id: 'shield', name: 'Shield' },
    { id: 'halo', name: 'Halo' },
    { id: 'earrings', name: 'Earrings' },
    { id: 'bandana', name: 'Bandana' },
  ] },
  { key: 'aura', name: 'Aura', options: [
    { id: 'none', name: 'None', color: null, ring: null },
    { id: 'gold-glow', name: 'Gold Glow', color: '#f4c542', ring: 'feet' },
    { id: 'neon-red', name: 'Neon Red', color: '#ff1e2d', ring: 'feet' },
    { id: 'neon-blue', name: 'Neon Blue', color: '#29b6ff', ring: 'feet' },
    { id: 'neon-green', name: 'Neon Green', color: '#39ff6a', ring: 'feet' },
    { id: 'neon-pink', name: 'Neon Pink', color: '#ff6bd5', ring: 'feet' },
    { id: 'purple-haze', name: 'Purple Haze', color: '#b26bff', ring: 'posts' },
    { id: 'frost', name: 'Frost', color: '#bfe9ef', ring: 'posts' },
    { id: 'shadow', name: 'Shadow', color: '#3a3a40', ring: 'posts' },
    { id: 'white-halo', name: 'White Halo', color: '#f5f5f7', ring: 'top' },
  ] },
];

export const KATLAS_CHAR_LAYER_KEYS =
  KATLAS_CHAR_LAYERS.map((l) => l.key);

/* The TRUE combination count: the product of the layer
 * option counts, computed from the tables above. */
export const KATLAS_CHAR_COMBINATIONS = KATLAS_CHAR_LAYERS
  .reduce((p, l) => p * l.options.length, 1);

const LAYER_BY_KEY = new Map(KATLAS_CHAR_LAYERS.map((l) => [l.key, l]));
export function charLayerOption(layerKey, optionId) {
  const layer = LAYER_BY_KEY.get(layerKey);
  if (!layer || typeof optionId !== 'string') return null;
  return layer.options.find((o) => o.id === optionId) || null;
}

/* Validate a raw traits value into a canonical spec (keys in
 * layer order, option ids only). Strict: non-object, missing
 * or extra trait keys, non-string or unknown options all
 * reject — fail closed, mirroring the plot parsers. */
export function validateCharacterTraits(traits) {
  if (!traits || typeof traits !== 'object' || Array.isArray(traits)) {
    return null;
  }
  const keys = Object.keys(traits);
  if (keys.length !== KATLAS_CHAR_LAYERS.length) return null;
  const spec = {};
  for (const layer of KATLAS_CHAR_LAYERS) {
    const v = traits[layer.key];
    if (!charLayerOption(layer.key, v)) return null;
    spec[layer.key] = v;
  }
  return spec;
}

/* Canonical uniqueness key for a spec: JSON with the trait
 * keys in layer order. Two specs are the same character iff
 * their keys are equal strings. */
export function characterSpecKey(spec) {
  const s = validateCharacterTraits(spec);
  if (!s) return null;
  return JSON.stringify(s);
}

export function characterEnvelope(spec) {
  const s = validateCharacterTraits(spec);
  if (!s) return null;
  return { p: 'katlas', op: 'character', traits: s };
}

/* Human summary: "Female — Tall · Honey · Mohawk · Gold ·
 * Fierce · Gold Set · Headphones · Gold Glow". */
export function characterTraitSummary(spec) {
  const s = validateCharacterTraits(spec);
  if (!s) return null;
  return KATLAS_CHAR_LAYERS.map((layer) => {
    const o = charLayerOption(layer.key, s[layer.key]);
    return layer.key === 'hairColor' || layer.key === 'aura'
      ? o.name : o.name;
  }).join(' · ');
}

/* ---- voxel model ----
 * Deterministic: the same spec always yields the same block
 * list, in the same order (sorted by y, then z, then x), on
 * every client. Returns [[x, y, z, "#rrggbb"], ...]. */
export function buildCharacterModel(spec) {
  const s = validateCharacterTraits(spec);
  if (!s) return null;
  const body = charLayerOption('body', s.body);
  const skin = charLayerOption('skin', s.skin).color;
  const hairStyle = s.hair;
  const hc = charLayerOption('hairColor', s.hairColor).color;
  const face = charLayerOption('face', s.face);
  const outfit = charLayerOption('outfit', s.outfit);
  const acc = s.accessory;
  const aura = charLayerOption('aura', s.aura);
  const B = new Map();
  const put = (x, y, z, c) => {
    if (x < 0 || x > 7 || z < 0 || z > 3 || y < 0 || y > 26) return;
    B.set(x + ',' + y + ',' + z, [x, y, z, c]);
  };
  const legLen = body.legLen, torsoLen = body.torsoLen;
  const hipY = legLen;
  const torsoY0 = legLen + 1, torsoY1 = legLen + torsoLen;
  const neckY = torsoY1 + 1;
  const headY0 = neckY + 1, headY1 = headY0 + 3;
  const capY = headY1, topY = headY1 + 1;
  const tx0 = 4 - body.torsoW / 2, tx1 = 4 + body.torsoW / 2 - 1;
  const hx0 = 4 - body.hipW / 2, hx1 = 4 + body.hipW / 2 - 1;
  const sx0 = 4 - body.shoulderW / 2, sx1 = 4 + body.shoulderW / 2 - 1;
  let x, y, z;
  /* legs + shoes (legs at x 2-3 and 4-5, z 0-1) */
  for (y = 0; y < legLen; y++) {
    for (x = 2; x <= 5; x++) {
      for (z = 0; z <= 1; z++) {
        put(x, y, z, y === 0 ? '#17171a' : outfit.pants);
      }
    }
  }
  /* hips */
  for (x = hx0; x <= hx1; x++) {
    for (z = 0; z <= 2; z++) put(x, hipY, z, outfit.primary);
  }
  /* torso + accent stripe down the front (z = 2) */
  for (y = torsoY0; y <= torsoY1; y++) {
    for (x = tx0; x <= tx1; x++) {
      for (z = 0; z <= 2; z++) put(x, y, z, outfit.primary);
    }
    put(3, y, 2, outfit.accent);
    put(4, y, 2, outfit.accent);
  }
  /* broad shoulders: one wider row at the top of the torso */
  if (body.shoulderW > body.torsoW) {
    for (x = sx0; x <= sx1; x++) {
      for (z = 0; z <= 2; z++) put(x, torsoY1, z, outfit.primary);
    }
    put(3, torsoY1, 2, outfit.accent);
    put(4, torsoY1, 2, outfit.accent);
  }
  /* arms at the torso edges: sleeve above, skin below */
  const ax0 = Math.max(0, tx0 - 1), ax1 = Math.min(7, tx1 + 1);
  for (y = hipY; y <= torsoY1; y++) {
    for (z = 0; z <= 1; z++) {
      const c = y > hipY + 1 ? outfit.primary : skin;
      put(ax0, y, z, c);
      put(ax1, y, z, c);
    }
  }
  /* neck + head */
  for (x = 3; x <= 4; x++) {
    for (z = 0; z <= 1; z++) put(x, neckY, z, skin);
  }
  for (y = headY0; y <= headY1; y++) {
    for (x = 1; x <= 6; x++) {
      for (z = 0; z <= 2; z++) put(x, y, z, skin);
    }
  }
  /* face on the front plane (z = 2): eyes row headY0+2,
   * mouth row headY0+1 */
  put(2, headY0 + 2, 2, face.eye);
  put(5, headY0 + 2, 2, face.eye);
  if (face.brows) {
    put(2, headY0 + 3, 2, hc);
    put(5, headY0 + 3, 2, hc);
  }
  if (face.mouthW === 2) {
    put(3, headY0 + 1, 2, face.mouth);
    put(4, headY0 + 1, 2, face.mouth);
  } else {
    put(3, headY0 + 1, 2, face.mouth);
  }
  if (face.blush) {
    put(1, headY0 + 1, 2, '#ff8fa3');
    put(6, headY0 + 1, 2, '#ff8fa3');
  }
  /* hair */
  const capFull = () => {
    for (x = 1; x <= 6; x++) {
      for (z = 0; z <= 2; z++) put(x, capY, z, hc);
    }
  };
  switch (hairStyle) {
    case 'bald': break;
    case 'buzz': capFull(); break;
    case 'fade':
      capFull();
      put(1, headY1, 0, hc); put(1, headY1, 1, hc); put(1, headY1, 2, hc);
      put(6, headY1, 0, hc); put(6, headY1, 1, hc); put(6, headY1, 2, hc);
      break;
    case 'spikes':
      capFull();
      put(1, topY, 1, hc); put(3, topY, 0, hc); put(5, topY, 2, hc);
      put(6, topY, 1, hc); put(3, topY + 1, 1, hc);
      break;
    case 'mohawk':
      for (x = 3; x <= 4; x++) {
        for (z = 0; z <= 2; z++) { put(x, capY, z, hc); put(x, topY, z, hc); }
      }
      put(3, topY + 1, 1, hc); put(4, topY + 1, 1, hc);
      break;
    case 'waves':
      capFull();
      for (x = 1; x <= 6; x++) put(x, headY1, 2, hc);
      break;
    case 'bun':
      capFull();
      put(3, topY, 0, hc); put(4, topY, 0, hc);
      put(3, topY, 1, hc); put(4, topY, 1, hc);
      break;
    case 'ponytail':
      capFull();
      for (y = headY0; y <= headY1; y++) put(3, y, 0, hc);
      break;
    case 'braids':
      capFull();
      for (y = headY0; y <= headY1; y++) {
        put(1, y, 2, hc); put(6, y, 2, hc);
      }
      break;
    case 'dreads':
      capFull();
      for (y = headY0 + 1; y <= headY1; y++) {
        for (z = 0; z <= 2; z++) { put(1, y, z, hc); put(6, y, z, hc); }
      }
      for (y = headY0 + 2; y <= headY1; y++) {
        for (x = 2; x <= 5; x++) put(x, y, 0, hc);
      }
      break;
    case 'long':
      capFull();
      for (y = headY0; y <= headY1; y++) {
        for (x = 1; x <= 6; x++) put(x, y, 0, hc);
        put(1, y, 1, hc); put(6, y, 1, hc);
      }
      for (y = torsoY0; y <= torsoY1; y++) {
        for (x = 2; x <= 5; x++) put(x, y, 0, hc);
      }
      break;
    case 'afro':
      capFull();
      for (x = 0; x <= 7; x++) {
        for (z = 0; z <= 2; z++) put(x, topY, z, hc);
      }
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) put(x, topY + 1, z, hc);
      }
      for (z = 0; z <= 2; z++) { put(0, headY1, z, hc); put(7, headY1, z, hc); }
      break;
    default: break;
  }
  /* accessory */
  switch (acc) {
    case 'none': break;
    case 'chain': {
      const gold = '#f4c542';
      put(tx0, torsoY1, 2, gold); put(tx1, torsoY1, 2, gold);
      put(3, torsoY1 - 1, 2, gold); put(4, torsoY1 - 1, 2, gold);
      break;
    }
    case 'headphones': {
      const band = '#232733';
      put(0, headY0 + 1, 1, '#e10618'); put(0, headY0 + 2, 1, '#e10618');
      put(7, headY0 + 1, 1, '#e10618'); put(7, headY0 + 2, 1, '#e10618');
      for (x = 1; x <= 6; x++) put(x, topY, 1, band);
      break;
    }
    case 'crown': {
      const gold = '#f4c542';
      for (x = 1; x <= 6; x++) { put(x, topY, 0, gold); put(x, topY, 2, gold); }
      put(1, topY, 1, gold); put(6, topY, 1, gold);
      put(1, topY + 1, 0, gold); put(6, topY + 1, 0, gold);
      put(1, topY + 1, 2, gold); put(6, topY + 1, 2, gold);
      break;
    }
    case 'cap': {
      const cap = '#e10618';
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) put(x, capY, z, cap);
        put(x, headY1, 2, cap);
      }
      break;
    }
    case 'shades':
      for (x = 1; x <= 6; x++) put(x, headY0 + 2, 2, '#101014');
      break;
    case 'mic':
      put(ax1, hipY + 1, 2, '#17171a');
      put(ax1, hipY + 2, 2, '#d8d8dc');
      break;
    case 'sword':
      put(ax1, hipY + 1, 2, '#f4c542');
      put(ax1, hipY + 2, 2, '#d8d8dc');
      put(ax1, hipY + 3, 2, '#d8d8dc');
      put(ax1, hipY + 4, 2, '#d8d8dc');
      put(ax1, hipY + 5, 2, '#d8d8dc');
      break;
    case 'shield':
      for (y = torsoY0; y <= torsoY1 - 1; y++) put(ax0, y, 2, '#8d8d93');
      put(ax0, torsoY0 + 1, 2, outfit.accent);
      break;
    case 'halo': {
      const gold = '#ffd94a';
      for (x = 2; x <= 5; x++) { put(x, topY + 1, 0, gold); put(x, topY + 1, 2, gold); }
      put(2, topY + 1, 1, gold); put(5, topY + 1, 1, gold);
      break;
    }
    case 'earrings':
      put(1, headY0 + 1, 2, '#f4c542');
      put(6, headY0 + 1, 2, '#f4c542');
      break;
    case 'bandana': {
      const bc = '#27408b';
      for (x = 1; x <= 6; x++) {
        put(x, headY1, 2, bc);
        put(x, headY1, 0, bc);
      }
      put(1, headY1, 1, bc); put(6, headY1, 1, bc);
      break;
    }
    default: break;
  }
  /* aura (drawn last: it wins ties against hair/accessory) */
  if (aura && aura.color) {
    if (aura.ring === 'feet' || aura.ring === 'posts') {
      for (x = 0; x <= 7; x++) {
        for (z = 0; z <= 2; z++) {
          if (x === 0 || x === 7 || z === 2) put(x, 0, z, aura.color);
        }
      }
      if (aura.ring === 'posts') {
        for (y = 1; y <= 2; y++) {
          put(0, y, 0, aura.color); put(7, y, 0, aura.color);
          put(0, y, 2, aura.color); put(7, y, 2, aura.color);
        }
      }
    } else if (aura.ring === 'top') {
      for (x = 2; x <= 5; x++) {
        put(x, topY + 1, 0, aura.color); put(x, topY + 1, 2, aura.color);
      }
      put(2, topY + 1, 1, aura.color); put(5, topY + 1, 1, aura.color);
    }
  }
  return [...B.values()].sort((a, b) =>
    (a[1] - b[1]) || (a[2] - b[2]) || (a[0] - b[0]));
}

/* Stable fingerprint of the model a spec rebuilds to:
 * FNV-1a 32-bit over the canonical model JSON. Two clients
 * agree on a character iff their hashes match. */
export function characterModelHash(spec) {
  const model = buildCharacterModel(spec);
  if (!model) return null;
  const text = JSON.stringify(model);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ('0000000' + (h >>> 0).toString(16)).slice(-8);
}
