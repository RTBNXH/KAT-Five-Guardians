/* KATLAS portal tab (2026-12-26): 2D world map, plot claim via
 * FORGE, canvas voxel viewer, build editor, gateway-relay
 * presence — plus the Bitmap-style browse/district cards.
 * Source of truth for the portal's KATLAS panel;
 * tools/build-website.mjs embeds this file verbatim.
 *
 * LOCAL INDEX (2026-12-26, "make KATLAS real"): the deployed
 * gateway does NOT serve /katlas/* yet, so the tab derives
 * everything itself from data the gateway already serves:
 *  - UNLOCK STATE is pure math from chain height (mirror of
 *    src/katlas.js: genesis district = center 10,000 plots open
 *    at KATLAS_LAUNCH_HEIGHT, then +100 plots/block in expanding
 *    square rings, ring order then Y then X).
 *  - CLAIMS/BUILDS are indexed client-side by scanning
 *    GET /inscriptions?limit&offset (full pagination) and
 *    fetching content for JSON/text candidates only, parsed
 *    with the exact src/katlas.js envelope rules (unknown keys
 *    reject, 65,000-byte cap, first confirmed claim wins,
 *    builds valid only from the current owner). Parse results
 *    are cached in localStorage by inscription id + sha256
 *    (content is immutable), so refreshes only fetch new
 *    inscriptions; ownership is always read live from the
 *    fresh list, so transfers move plots exactly like the
 *    gateway registry. A failed rescan keeps the last good
 *    index and labels the map STALE — states are never
 *    invented.
 *  - LISTINGS/PRICES come from GET /markets/listings and
 *    activity sales from GET /markets/trades, matched to
 *    plots by claim inscription id. No price is ever shown
 *    for an unlisted plot.
 *
 * Claim = inscription via the existing FORGE approve -> sign
 * flow: 1 KAT protocol fee (extraServiceFeeSat) + FORGE
 * inscription size fee 0.05 KAT/KB + network. A funded FORGE
 * recovery session turns Claim/Publish into RETRY REVEAL
 * ONLY — a fresh claim is never started over a funded commit.
 * Presence stays a gateway relay (nothing stored, nothing
 * on-chain) and simply shows no visitors until the gateway
 * serves it.
 */
(function () {
  "use strict";
  var GRID = 10000, CAP = 100000000, GLO = 4950, GHI = 5049;
  var LAUNCH = 2671; /* KATLAS_LAUNCH_HEIGHT, mirror src/katlas.js */
  var GENESIS_COUNT = 10000, PER_BLOCK = 100;
  var PLOT_W = 32, PLOT_H = 64, MAX_BYTES = 65000;
  var FEE_SAT = 100000000;
  var FEE_RECIPIENT = "tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj";
  var COL = { mine: "#f4c542", claimed: "#e10618",
    open: "#2ee66b", locked: "#232c3d", pending: "#ff8c1a" };
  var PALETTE = [
    [1, "Grass", "#4caf50"], [2, "Dirt", "#8a5a2b"],
    [3, "Stone", "#8d8d93"], [4, "Cobble", "#6e6e73"],
    [5, "Planks", "#b08954"], [6, "Log", "#6b4a26"],
    [7, "Leaves", "#2e7d32"], [8, "Glass", "#bfe9ef"],
    [9, "Sand", "#e3d9a0"], [10, "Brick", "#a34a3a"],
    [11, "Concrete", "#c9c9ce"], [12, "Obsidian", "#241f31"],
    [13, "Gold", "#f4c542"], [14, "Iron", "#d8d8dc"],
    [15, "Neon Red", "#ff1e2d"], [16, "Neon Orange", "#ff7a00"],
    [17, "Neon Green", "#39ff6a"], [18, "Neon Blue", "#29b6ff"],
    [19, "Neon Purple", "#b26bff"], [20, "Neon Pink", "#ff6bd5"],
    [21, "White", "#f5f5f7"], [22, "Black", "#17171a"],
    [23, "Crimson", "#9e1220"], [24, "Royal", "#27408b"],
    [25, "Water", "#2f7fe0"]
  ];
  var COLOR = {};
  var BLOCK_IDS = {};
  PALETTE.forEach(function (p) { COLOR[p[0]] = p[2]; BLOCK_IDS[p[0]] = true; });

  /* ---- voxel characters (mirror of src/katlas-characters.js;
   * the tables and the model builder MUST agree with the
   * canonical module — tests cross-check combination count
   * and model hashes). A character is fully described by its
   * trait spec; claim envelope {"p":"katlas","op":"character",
   * "traits":{...}}; first confirmed claim wins the combo;
   * claiming costs inscription size fee + network ONLY. ---- */
  var CHAR_LAYERS = [
 {
  'key': 'body',
  'name': 'Body',
  'options': [
   {
    'id': 'male',
    'name': 'Male',
    'legLen': 4,
    'torsoLen': 5,
    'torsoW': 6,
    'hipW': 4,
    'shoulderW': 6
   },
   {
    'id': 'female',
    'name': 'Female',
    'legLen': 4,
    'torsoLen': 5,
    'torsoW': 4,
    'hipW': 6,
    'shoulderW': 4
   },
   {
    'id': 'male-tall',
    'name': 'Male — Tall',
    'legLen': 5,
    'torsoLen': 6,
    'torsoW': 6,
    'hipW': 4,
    'shoulderW': 6
   },
   {
    'id': 'female-tall',
    'name': 'Female — Tall',
    'legLen': 5,
    'torsoLen': 6,
    'torsoW': 4,
    'hipW': 6,
    'shoulderW': 4
   },
   {
    'id': 'male-broad',
    'name': 'Male — Broad',
    'legLen': 4,
    'torsoLen': 5,
    'torsoW': 6,
    'hipW': 6,
    'shoulderW': 8
   },
   {
    'id': 'female-broad',
    'name': 'Female — Broad',
    'legLen': 4,
    'torsoLen': 5,
    'torsoW': 6,
    'hipW': 8,
    'shoulderW': 6
   }
  ]
 },
 {
  'key': 'skin',
  'name': 'Skin tone',
  'options': [
   {
    'id': 'porcelain',
    'name': 'Porcelain',
    'color': '#f6d7b8'
   },
   {
    'id': 'fair',
    'name': 'Fair',
    'color': '#f0c8a0'
   },
   {
    'id': 'sand',
    'name': 'Sand',
    'color': '#e6b98c'
   },
   {
    'id': 'honey',
    'name': 'Honey',
    'color': '#d9a05f'
   },
   {
    'id': 'tan',
    'name': 'Tan',
    'color': '#c98a4b'
   },
   {
    'id': 'bronze',
    'name': 'Bronze',
    'color': '#a96f35'
   },
   {
    'id': 'amber',
    'name': 'Amber',
    'color': '#8a5527'
   },
   {
    'id': 'umber',
    'name': 'Umber',
    'color': '#6e421c'
   },
   {
    'id': 'deep',
    'name': 'Deep',
    'color': '#52300f'
   },
   {
    'id': 'espresso',
    'name': 'Espresso',
    'color': '#38200a'
   }
  ]
 },
 {
  'key': 'hair',
  'name': 'Hair style',
  'options': [
   {
    'id': 'bald',
    'name': 'Bald'
   },
   {
    'id': 'buzz',
    'name': 'Buzz Cut'
   },
   {
    'id': 'fade',
    'name': 'Fade'
   },
   {
    'id': 'spikes',
    'name': 'Spikes'
   },
   {
    'id': 'mohawk',
    'name': 'Mohawk'
   },
   {
    'id': 'waves',
    'name': 'Waves'
   },
   {
    'id': 'bun',
    'name': 'Top Bun'
   },
   {
    'id': 'ponytail',
    'name': 'Ponytail'
   },
   {
    'id': 'braids',
    'name': 'Braids'
   },
   {
    'id': 'dreads',
    'name': 'Dreads'
   },
   {
    'id': 'long',
    'name': 'Long'
   },
   {
    'id': 'afro',
    'name': 'Afro'
   }
  ]
 },
 {
  'key': 'hairColor',
  'name': 'Hair colour',
  'options': [
   {
    'id': 'black',
    'name': 'Black',
    'color': '#17171a'
   },
   {
    'id': 'brown',
    'name': 'Brown',
    'color': '#6b4a26'
   },
   {
    'id': 'blonde',
    'name': 'Blonde',
    'color': '#e8cf7a'
   },
   {
    'id': 'red',
    'name': 'Red',
    'color': '#b03a1e'
   },
   {
    'id': 'orange',
    'name': 'Orange',
    'color': '#e06a1b'
   },
   {
    'id': 'gold',
    'name': 'Gold',
    'color': '#f4c542'
   },
   {
    'id': 'pink',
    'name': 'Pink',
    'color': '#ff6bd5'
   },
   {
    'id': 'purple',
    'name': 'Purple',
    'color': '#8a4bd6'
   },
   {
    'id': 'blue',
    'name': 'Blue',
    'color': '#29b6ff'
   },
   {
    'id': 'green',
    'name': 'Green',
    'color': '#2fa84f'
   },
   {
    'id': 'silver',
    'name': 'Silver',
    'color': '#c9c9ce'
   },
   {
    'id': 'white',
    'name': 'White',
    'color': '#f5f5f7'
   }
  ]
 },
 {
  'key': 'face',
  'name': 'Face',
  'options': [
   {
    'id': 'determined',
    'name': 'Determined',
    'eye': '#17171a',
    'mouth': '#7a2a1a',
    'mouthShape': 'flat',
    'mouthW': 2,
    'brows': true,
    'blush': false
   },
   {
    'id': 'chill',
    'name': 'Chill',
    'eye': '#17171a',
    'mouth': '#8a5a2b',
    'mouthShape': 'flat',
    'mouthW': 1,
    'brows': false,
    'blush': false
   },
   {
    'id': 'fierce',
    'name': 'Fierce',
    'eye': '#e10618',
    'mouth': '#9e1220',
    'mouthShape': 'frown',
    'mouthW': 2,
    'brows': true,
    'blush': false
   },
   {
    'id': 'happy',
    'name': 'Happy',
    'eye': '#17171a',
    'mouth': '#c4552a',
    'mouthShape': 'grin',
    'mouthW': 2,
    'teeth': true,
    'brows': false,
    'blush': true
   },
   {
    'id': 'cool',
    'name': 'Cool',
    'eye': '#29b6ff',
    'mouth': '#5a3a6b',
    'mouthShape': 'flat',
    'mouthW': 1,
    'brows': false,
    'blush': false
   },
   {
    'id': 'royal',
    'name': 'Royal',
    'eye': '#27408b',
    'mouth': '#7a2a1a',
    'mouthShape': 'flat',
    'mouthW': 1,
    'brows': true,
    'blush': false
   },
   {
    'id': 'sly',
    'name': 'Sly',
    'eye': '#2fa84f',
    'mouth': '#2e7d32',
    'mouthShape': 'smirk',
    'mouthW': 2,
    'brows': true,
    'blush': false
   },
   {
    'id': 'sweet',
    'name': 'Sweet',
    'eye': '#52300f',
    'mouth': '#ff6bd5',
    'mouthShape': 'grin',
    'mouthW': 2,
    'teeth': false,
    'brows': false,
    'blush': true
   },
   {
    'id': 'stoic',
    'name': 'Stoic',
    'eye': '#3a3a40',
    'mouth': '#3a3a40',
    'mouthShape': 'flat',
    'mouthW': 1,
    'brows': true,
    'blush': false
   },
   {
    'id': 'star',
    'name': 'Star',
    'eye': '#f4c542',
    'mouth': '#c4552a',
    'mouthShape': 'grin',
    'mouthW': 2,
    'teeth': true,
    'brows': false,
    'blush': true
   }
  ]
 },
 {
  'key': 'outfit',
  'name': 'Outfit',
  'options': [
   {
    'id': 'hoodie',
    'name': 'Hoodie',
    'primary': '#2e7d32',
    'accent': '#f5f5f7',
    'pants': '#27408b',
    'set': {
     'head': 'none',
     'feet': 'hightops'
    }
   },
   {
    'id': 'denim',
    'name': 'Denim Jacket',
    'primary': '#27408b',
    'accent': '#d8d8dc',
    'pants': '#17171a',
    'set': {
     'head': 'none',
     'feet': 'work-boots'
    }
   },
   {
    'id': 'leather',
    'name': 'Leather Jacket',
    'primary': '#241f31',
    'accent': '#8a5a2b',
    'pants': '#17171a',
    'set': {
     'head': 'leather-band',
     'feet': 'leather-boots'
    }
   },
   {
    'id': 'armor',
    'name': 'Knight Armor',
    'primary': '#8d8d93',
    'accent': '#f4c542',
    'pants': '#6e6e73',
    'set': {
     'head': 'none',
     'feet': 'eclipse-boots'
    }
   },
   {
    'id': 'robe',
    'name': 'Sorcerer Robe',
    'primary': '#5b2a86',
    'accent': '#b26bff',
    'pants': '#241f31',
    'long': true,
    'set': {
     'head': 'hood-shadow',
     'feet': 'silent-slippers'
    }
   },
   {
    'id': 'tee',
    'name': 'Classic Tee',
    'primary': '#f5f5f7',
    'accent': '#e10618',
    'pants': '#8a5a2b',
    'sleeve': 'short',
    'set': {
     'head': 'snapback',
     'feet': 'hightops'
    }
   },
   {
    'id': 'suit',
    'name': 'Midnight Suit',
    'primary': '#141821',
    'accent': '#f4c542',
    'pants': '#141821',
    'set': {
     'head': 'none',
     'feet': 'chelsea-boots'
    }
   },
   {
    'id': 'crimson',
    'name': 'Crimson Street',
    'primary': '#9e1220',
    'accent': '#17171a',
    'pants': '#17171a',
    'set': {
     'head': 'bandana-rock',
     'feet': 'studded-boots'
    }
   },
   {
    'id': 'goldset',
    'name': 'Gold Set',
    'primary': '#f4c542',
    'accent': '#17171a',
    'pants': '#241f31',
    'set': {
     'head': 'kat-cap-gold',
     'feet': 'gold-runners'
    }
   },
   {
    'id': 'neon',
    'name': 'Neon Suit',
    'primary': '#10131c',
    'accent': '#29b6ff',
    'pants': '#10131c',
    'set': {
     'head': 'sentinel-visor',
     'feet': 'circuit-kicks'
    }
   },
   {
    'id': 'forest',
    'name': 'Forest Kit',
    'primary': '#4a6741',
    'accent': '#8a5a2b',
    'pants': '#6b4a26',
    'set': {
     'head': 'bucket-camo',
     'feet': 'work-boots'
    }
   },
   {
    'id': 'royal',
    'name': 'Royal Fit',
    'primary': '#27408b',
    'accent': '#f4c542',
    'pants': '#1a2a52',
    'set': {
     'head': 'none',
     'feet': 'chelsea-boots'
    }
   },
   {
    'id': 'sunset',
    'name': 'Sunset Set',
    'primary': '#ff7a00',
    'accent': '#ff6bd5',
    'pants': '#5b2a86',
    'set': {
     'head': 'waveform-beanie',
     'feet': 'retro-runners'
    }
   },
   {
    'id': 'shadow',
    'name': 'Shadow Ops',
    'primary': '#17171a',
    'accent': '#3a3a40',
    'pants': '#0d0d10',
    'set': {
     'head': 'eclipse-cowl',
     'feet': 'shadow-wraps'
    }
   },
   {
    'id': 'genesis-hoodie',
    'name': 'Genesis Hoodie Set',
    'line': 'RTBNXH',
    'primary': '#141416',
    'accent': '#f4c542',
    'pants': '#1c1c20',
    'emblem': 'medallion',
    'set': {
     'head': 'genesis-hood',
     'feet': 'gold-runners'
    }
   },
   {
    'id': 'rune-jacket',
    'name': 'Rune-Etched Jacket Set',
    'line': 'RTBNXH',
    'primary': '#1a2340',
    'accent': '#f4c542',
    'pants': '#10131c',
    'emblem': 'rune',
    'set': {
     'head': 'none',
     'feet': 'circuit-kicks'
    }
   },
   {
    'id': 'circuit-bomber',
    'name': 'Circuit Bomber Set',
    'line': 'RTBNXH',
    'primary': '#101820',
    'accent': '#29b6ff',
    'pants': '#17171a',
    'emblem': 'wave',
    'set': {
     'head': 'waveform-beanie',
     'feet': 'circuit-kicks'
    }
   },
   {
    'id': 'forge-crew',
    'name': 'FORGE Hammer Tee Set',
    'line': 'RTBNXH',
    'primary': '#232733',
    'accent': '#ff7a00',
    'pants': '#3a2e22',
    'emblem': 'hammer',
    'sleeve': 'short',
    'set': {
     'head': 'none',
     'feet': 'work-boots'
    }
   },
   {
    'id': 'camo-set',
    'name': 'Camo Field Set',
    'line': 'Urban',
    'primary': '#4a6741',
    'accent': '#8a5a2b',
    'pants': '#55613f',
    'set': {
     'head': 'bucket-camo',
     'feet': 'hightops'
    }
   },
   {
    'id': 'varsity',
    'name': 'Varsity Jacket Set',
    'line': 'Urban',
    'primary': '#9e1220',
    'accent': '#f5f5f7',
    'pants': '#27408b',
    'set': {
     'head': 'snapback',
     'feet': 'retro-runners'
    }
   },
   {
    'id': 'band-tee',
    'name': 'RTBNXH Band Tee Set',
    'line': 'Rock',
    'primary': '#17171a',
    'accent': '#e10618',
    'pants': '#27408b',
    'detail': 'rips',
    'sleeve': 'short',
    'set': {
     'head': 'bandana-rock',
     'feet': 'studded-boots'
    }
   },
   {
    'id': 'denim-vest',
    'name': 'Denim Vest Set',
    'line': 'Rock',
    'primary': '#3a5a8c',
    'accent': '#d8d8dc',
    'pants': '#17171a',
    'sleeve': 'vest',
    'set': {
     'head': 'leather-band',
     'feet': 'leather-boots'
    }
   },
   {
    'id': 'eclipse-coat',
    'name': 'Eclipse Coat Set',
    'line': 'Mysterious',
    'primary': '#241b33',
    'accent': '#8a4bd6',
    'pants': '#17121f',
    'long': true,
    'set': {
     'head': 'eclipse-cowl',
     'feet': 'eclipse-boots'
    }
   },
   {
    'id': 'shadow-robe',
    'name': 'Shadow Robe Set',
    'line': 'Mysterious',
    'primary': '#101014',
    'accent': '#3a3a40',
    'pants': '#0d0d10',
    'long': true,
    'set': {
     'head': 'hood-shadow',
     'feet': 'shadow-wraps'
    }
   },
   {
    'id': 'tech-racer',
    'name': 'Tech Racer Set — Red/Black',
    'line': 'Techwear',
    'primary': '#8c0f16',
    'accent': '#17171a',
    'pants': '#17171a',
    'set': {
     'head': 'tech-visor',
     'feet': 'racer-hightops'
    }
   },
   {
    'id': 'tech-racer-blue',
    'name': 'Tech Racer Set — Black/Blue',
    'line': 'Techwear',
    'primary': '#12233f',
    'accent': '#29b6ff',
    'pants': '#10131c',
    'set': {
     'head': 'racer-beanie',
     'feet': 'racer-hightops'
    }
   },
   {
    'id': 'neon-circuit',
    'name': 'Neon Circuit Set',
    'line': 'RTBNXH',
    'primary': '#2a1052',
    'accent': '#22e6ff',
    'pants': '#1b0b38',
    'emblem': 'wave',
    'set': {
     'head': 'neon-visor',
     'feet': 'neon-runners'
    }
   },
   {
    'id': 'neon-circuit-gold',
    'name': 'Neon Circuit Set — KAT Gold',
    'line': 'RTBNXH',
    'primary': '#2a1052',
    'accent': '#f4c542',
    'pants': '#1b0b38',
    'emblem': 'wave',
    'set': {
     'head': 'neon-visor',
     'feet': 'gold-runners'
    }
   },
   {
    'id': 'shadow-ops-pro',
    'name': 'Shadow Ops Pro Set',
    'line': 'Mysterious',
    'primary': '#0d0d10',
    'accent': '#23272e',
    'pants': '#0d0d10',
    'set': {
     'head': 'ops-mask',
     'feet': 'ops-boots'
    }
   },
   {
    'id': 'gold-hood-set',
    'name': 'Gold Hood Adventurer Set',
    'line': 'RTBNXH',
    'primary': '#2e2a1a',
    'accent': '#f4c542',
    'pants': '#3a3a40',
    'set': {
     'head': 'gold-hood',
     'feet': 'gold-runners'
    }
   },
   {
    'id': 'cavalier',
    'name': 'Cavalier Performer Set',
    'line': 'Cavalier',
    'primary': '#7a1f4d',
    'accent': '#2e9e5b',
    'pants': '#241f31',
    'set': {
     'head': 'cavalier-hat',
     'feet': 'buckle-boots'
    }
   },
   {
    'id': 'guardian-armor',
    'name': 'Guardian Armor Set',
    'line': 'Guardians',
    'primary': '#8c0f16',
    'accent': '#f4c542',
    'pants': '#5e0a10',
    'set': {
     'head': 'guardian-helm',
     'feet': 'guardian-boots'
    }
   }
  ]
 },
 {
  'key': 'accessory',
  'name': 'Accessory',
  'options': [
   {
    'id': 'none',
    'name': 'None'
   },
   {
    'id': 'chain',
    'name': 'Gold Chain'
   },
   {
    'id': 'headphones',
    'name': 'Headphones'
   },
   {
    'id': 'crown',
    'name': 'Crown'
   },
   {
    'id': 'cap',
    'name': 'Cap'
   },
   {
    'id': 'shades',
    'name': 'Shades'
   },
   {
    'id': 'mic',
    'name': 'Hand Mic'
   },
   {
    'id': 'sword',
    'name': 'Sword'
   },
   {
    'id': 'shield',
    'name': 'Shield'
   },
   {
    'id': 'halo',
    'name': 'Halo'
   },
   {
    'id': 'earrings',
    'name': 'Earrings'
   },
   {
    'id': 'bandana',
    'name': 'Bandana'
   },
   {
    'id': 'gold-medallion',
    'name': 'KAT-Gold Medallion'
   },
   {
    'id': 'vinyl-charm',
    'name': 'Vinyl Charm'
   },
   {
    'id': 'glow-wristband',
    'name': 'Glow Wristband'
   },
   {
    'id': 'side-bag',
    'name': 'Side Bag'
   },
   {
    'id': 'black-halo',
    'name': 'Black Halo'
   },
   {
    'id': 'scroll-case',
    'name': 'Scroll Case'
   }
  ]
 },
 {
  'key': 'aura',
  'name': 'Aura',
  'options': [
   {
    'id': 'none',
    'name': 'None',
    'color': null,
    'ring': null
   },
   {
    'id': 'gold-glow',
    'name': 'Gold Glow',
    'color': '#f4c542',
    'ring': 'feet'
   },
   {
    'id': 'neon-red',
    'name': 'Neon Red',
    'color': '#ff1e2d',
    'ring': 'feet'
   },
   {
    'id': 'neon-blue',
    'name': 'Neon Blue',
    'color': '#29b6ff',
    'ring': 'feet'
   },
   {
    'id': 'neon-green',
    'name': 'Neon Green',
    'color': '#39ff6a',
    'ring': 'feet'
   },
   {
    'id': 'neon-pink',
    'name': 'Neon Pink',
    'color': '#ff6bd5',
    'ring': 'feet'
   },
   {
    'id': 'purple-haze',
    'name': 'Purple Haze',
    'color': '#b26bff',
    'ring': 'posts'
   },
   {
    'id': 'frost',
    'name': 'Frost',
    'color': '#bfe9ef',
    'ring': 'posts'
   },
   {
    'id': 'shadow',
    'name': 'Shadow',
    'color': '#3a3a40',
    'ring': 'posts'
   },
   {
    'id': 'white-halo',
    'name': 'White Halo',
    'color': '#f5f5f7',
    'ring': 'top'
   }
  ]
 },
 {
  'key': 'headwear',
  'name': 'Headwear',
  'options': [
   {
    'id': 'auto',
    'name': 'Auto — outfit set match'
   },
   {
    'id': 'none',
    'name': 'None'
   },
   {
    'id': 'kat-cap-gold',
    'name': 'KAT-Gold Cap',
    'line': 'RTBNXH',
    'kind': 'cap',
    'main': '#f4c542',
    'trim': '#17171a'
   },
   {
    'id': 'genesis-hood',
    'name': 'Genesis Hood',
    'line': 'RTBNXH',
    'kind': 'hood',
    'main': '#141416',
    'trim': '#f4c542'
   },
   {
    'id': 'sentinel-visor',
    'name': 'SENTINEL Visor',
    'line': 'RTBNXH',
    'kind': 'visor',
    'main': '#141821',
    'trim': '#f4c542'
   },
   {
    'id': 'waveform-beanie',
    'name': 'Waveform Beanie',
    'line': 'RTBNXH',
    'kind': 'beanie',
    'main': '#232733',
    'trim': '#29b6ff'
   },
   {
    'id': 'snapback',
    'name': 'Crimson Snapback',
    'line': 'Urban',
    'kind': 'cap',
    'main': '#9e1220',
    'trim': '#17171a'
   },
   {
    'id': 'beanie-grey',
    'name': 'Grey Beanie',
    'line': 'Urban',
    'kind': 'beanie',
    'main': '#4a4a52',
    'trim': '#d8d8dc'
   },
   {
    'id': 'bucket-camo',
    'name': 'Camo Bucket Hat',
    'line': 'Urban',
    'kind': 'bucket',
    'main': '#4a6741',
    'trim': '#8a5a2b'
   },
   {
    'id': 'fitted-royal',
    'name': 'Royal Fitted Cap',
    'line': 'Urban',
    'kind': 'cap',
    'main': '#27408b',
    'trim': '#f4c542'
   },
   {
    'id': 'leather-band',
    'name': 'Leather Headband',
    'line': 'Rock',
    'kind': 'band',
    'main': '#241f31',
    'trim': '#8a5a2b'
   },
   {
    'id': 'bandana-rock',
    'name': 'Rock Bandana',
    'line': 'Rock',
    'kind': 'bandana',
    'main': '#17171a',
    'trim': '#e10618'
   },
   {
    'id': 'hood-shadow',
    'name': 'Shadow Hood',
    'line': 'Mysterious',
    'kind': 'hood',
    'main': '#101014',
    'trim': '#3a3a40'
   },
   {
    'id': 'eclipse-cowl',
    'name': 'Eclipse Cowl',
    'line': 'Mysterious',
    'kind': 'hood',
    'main': '#241b33',
    'trim': '#8a4bd6'
   },
   {
    'id': 'void-mask',
    'name': 'Void Mask',
    'line': 'Mysterious',
    'kind': 'mask',
    'main': '#101014',
    'trim': '#8a4bd6'
   },
   {
    'id': 'tech-visor',
    'name': 'Tech Racer Visor',
    'line': 'Techwear',
    'kind': 'visor',
    'main': '#17171a',
    'trim': '#e10618'
   },
   {
    'id': 'racer-beanie',
    'name': 'Racer Beanie',
    'line': 'Techwear',
    'kind': 'beanie',
    'main': '#12233f',
    'trim': '#29b6ff'
   },
   {
    'id': 'racer-headset',
    'name': 'Racer Headset',
    'line': 'Techwear',
    'kind': 'band',
    'main': '#17171a',
    'trim': '#e10618'
   },
   {
    'id': 'neon-visor',
    'name': 'Neon Circuit Visor',
    'line': 'RTBNXH',
    'kind': 'visor',
    'main': '#2a1052',
    'trim': '#22e6ff'
   },
   {
    'id': 'ops-mask',
    'name': 'Shadow Ops Mask',
    'line': 'Mysterious',
    'kind': 'mask',
    'main': '#0d0d10',
    'trim': '#23272e'
   },
   {
    'id': 'gold-hood',
    'name': 'Gold Hood',
    'line': 'RTBNXH',
    'kind': 'hood',
    'main': '#8a6d1f',
    'trim': '#f4c542'
   },
   {
    'id': 'cavalier-hat',
    'name': 'Cavalier Feather Hat',
    'line': 'Cavalier',
    'kind': 'cap',
    'main': '#7a1f4d',
    'trim': '#2e9e5b'
   },
   {
    'id': 'guardian-helm',
    'name': 'Guardian Helm',
    'line': 'Guardians',
    'kind': 'hood',
    'main': '#8c0f16',
    'trim': '#f4c542'
   }
  ]
 },
 {
  'key': 'footwear',
  'name': 'Footwear',
  'options': [
   {
    'id': 'auto',
    'name': 'Auto — outfit set match'
   },
   {
    'id': 'barefoot',
    'name': 'Barefoot'
   },
   {
    'id': 'gold-runners',
    'name': 'Gold Runners',
    'line': 'RTBNXH',
    'main': '#f4c542',
    'sole': '#f5f5f7',
    'accent': '#17171a'
   },
   {
    'id': 'circuit-kicks',
    'name': 'Circuit Kicks',
    'line': 'RTBNXH',
    'main': '#101820',
    'sole': '#29b6ff',
    'accent': '#29b6ff'
   },
   {
    'id': 'genesis-boots',
    'name': 'Genesis Boots',
    'line': 'RTBNXH',
    'main': '#141416',
    'sole': '#3a3a40',
    'accent': '#f4c542'
   },
   {
    'id': 'hightops',
    'name': 'High-Top Sneakers',
    'line': 'Urban',
    'main': '#f5f5f7',
    'sole': '#e10618',
    'accent': '#17171a'
   },
   {
    'id': 'retro-runners',
    'name': 'Retro Runners',
    'line': 'Urban',
    'main': '#e8cf7a',
    'sole': '#f5f5f7',
    'accent': '#9e1220'
   },
   {
    'id': 'work-boots',
    'name': 'Work Boots',
    'line': 'Urban',
    'main': '#8a5a2b',
    'sole': '#3a2a16',
    'accent': '#d8d8dc'
   },
   {
    'id': 'leather-boots',
    'name': 'Leather Boots',
    'line': 'Rock',
    'main': '#241f31',
    'sole': '#17171a',
    'accent': '#8a5a2b'
   },
   {
    'id': 'studded-boots',
    'name': 'Studded Boots',
    'line': 'Rock',
    'main': '#17171a',
    'sole': '#101014',
    'accent': '#d8d8dc'
   },
   {
    'id': 'chelsea-boots',
    'name': 'Chelsea Boots',
    'line': 'Rock',
    'main': '#3a3a40',
    'sole': '#17171a',
    'accent': '#6e6e73'
   },
   {
    'id': 'shadow-wraps',
    'name': 'Shadow Wraps',
    'line': 'Mysterious',
    'main': '#101014',
    'sole': '#0d0d10',
    'accent': '#3a3a40'
   },
   {
    'id': 'eclipse-boots',
    'name': 'Eclipse Boots',
    'line': 'Mysterious',
    'main': '#241b33',
    'sole': '#17121f',
    'accent': '#8a4bd6'
   },
   {
    'id': 'silent-slippers',
    'name': 'Silent Slippers',
    'line': 'Mysterious',
    'main': '#5b2a86',
    'sole': '#241f31',
    'accent': '#b26bff'
   },
   {
    'id': 'racer-hightops',
    'name': 'Racer High-Tops',
    'line': 'Techwear',
    'main': '#17171a',
    'sole': '#e10618',
    'accent': '#f5f5f7'
   },
   {
    'id': 'neon-runners',
    'name': 'Neon Circuit Runners',
    'line': 'RTBNXH',
    'main': '#2a1052',
    'sole': '#22e6ff',
    'accent': '#22e6ff'
   },
   {
    'id': 'ops-boots',
    'name': 'Shadow Ops Boots',
    'line': 'Mysterious',
    'main': '#0d0d10',
    'sole': '#17171a',
    'accent': '#23272e'
   },
   {
    'id': 'buckle-boots',
    'name': 'Cavalier Buckle Boots',
    'line': 'Cavalier',
    'main': '#241f31',
    'sole': '#17171a',
    'accent': '#f4c542'
   },
   {
    'id': 'guardian-boots',
    'name': 'Guardian Plate Boots',
    'line': 'Guardians',
    'main': '#8c0f16',
    'sole': '#3a3a40',
    'accent': '#f4c542'
   }
  ]
 }
];;
  var CHAR_COMBINATIONS = CHAR_LAYERS.reduce(function (p, l) {
    return p * l.options.length;
  }, 1);
  function charLayer(key) {
    for (var i = 0; i < CHAR_LAYERS.length; i++) {
      if (CHAR_LAYERS[i].key === key) return CHAR_LAYERS[i];
    }
    return null;
  }
  function charOpt(key, id) {
    var layer = charLayer(key);
    if (!layer || typeof id !== "string") return null;
    for (var i = 0; i < layer.options.length; i++) {
      if (layer.options[i].id === id) return layer.options[i];
    }
    return null;
  }
  function validateCharTraits(traits) {
  if (!traits || typeof traits !== 'object' || Array.isArray(traits)) {
    return null;
  }
  for (var k of Object.keys(traits)) {
    if (!charLayer(k)) return null;
  }
  var spec = {};
  for (var layer of CHAR_LAYERS) {
    var v = traits[layer.key];
    if (v === undefined) {
      if (CHAR_OPTIONAL[layer.key]) continue;
      return null;
    }
    if (!charOpt(layer.key, v)) return null;
    if (CHAR_OPTIONAL[layer.key] && v === 'auto') {
      continue;
    }
    spec[layer.key] = v;
  }
  return spec;
}
  function charSpecKey(spec) {
    var s = validateCharTraits(spec);
    return s ? JSON.stringify(s) : null;
  }
  function charSummary(spec) {
    var s = validateCharTraits(spec);
    if (!s) return null;
    return CHAR_LAYERS.filter(function (layer) {
      return s[layer.key] !== undefined;
    }).map(function (layer) {
      return charOpt(layer.key, s[layer.key]).name;
    }).join(" · ");
  }
  var CHAR_OPTIONAL = { headwear: 1, footwear: 1 };
  var CHAR_DEFAULT_NAME = "KATLAS Citizen";
  var CHAR_NAME_MAX = 24;
  function charShade(hex, f) {
    var n = parseInt(String(hex).slice(1), 16);
    var c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
    var r = c((n >> 16) & 255), g = c((n >> 8) & 255), b = c(n & 255);
    return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
  }
  function charGear(spec) {
    var s = validateCharTraits(spec);
    if (!s) return null;
    var outfit = charOpt('outfit', s.outfit);
    var headId = s.headwear !== undefined ? s.headwear
      : (outfit.set ? outfit.set.head : 'none');
    var feetId = s.footwear !== undefined ? s.footwear
      : (outfit.set ? outfit.set.feet : 'barefoot');
    return { head: charOpt('headwear', headId),
      feet: charOpt('footwear', feetId), outfit };
  }
  function validateCharName(name) {
    if (typeof name !== "string") return null;
    var t = name.trim();
    if (t.length < 1 || t.length > CHAR_NAME_MAX) return null;
    if (/[\u0000-\u001f\u007f]/.test(t)) return null;
    return t;
  }
  function charDisplayName(name) {
    return validateCharName(name) || CHAR_DEFAULT_NAME;
  }
  /* ---- DeWayn's engines — mirror of src/katlas-engines.js ----
   * The three character generators DeWayn wrote (The Dirty
   * Blocks / Clowns on the Block / GPK Blox) as KATLAS Citizens
   * engines. Seed-deterministic (Mulberry32 in his studios); a
   * citizen is engine + native spec. Validators, canonical keys
   * and summaries mirror the canonical module exactly — the
   * agreement is asserted in tests/katlas-engines.mjs. */
  var ENGINES = {
    "dirty-blocks": { title: "The Dirty Blocks", seedMin: 0, seedMax: 4294967295, fields: [
      ["skin", { kind: "index", size: 10, names: ["Zombie Moss","Rotten Olive","Bruised Violet","Corpse Teal","Jaundice Tan","Classic Blox","Umber Clay","Ash Ghoul","Radioactive Skin","Crimson Rash"] }],
      ["accent", { kind: "index", size: 8, names: ["Toxic Lime","Acid Bile","Nether Ooze","Ectoplasm","Blood Sludge","Booger Snot","Void Tar","Mutagen Pink"] }],
      ["shirtColor", { kind: "index", size: 10, names: ["Grime Charcoal","Faded Cyan","Stained White","Hazard Gold","Rust Orange","Sludge Olive","Dried Maroon","Cyber Indigo","Sewer Brown","Toxic Mint"] }],
      ["pantsColor", { kind: "index", size: 8, names: ["Rotted Denim","Mud Cargo","Hazmat Yellow","Void Black","Swamp Moss","Nether Jorts","Rust Workwear","Ashen Gray"] }],
      ["face", { kind: "index", size: 12, names: ["Snot Drip","Slime Barf","Bug-Eyed","Zit Creeper","Zombie Stitch","Melting Pixels","Dangling Eye","X-Eyes Dead","Toothless Grin","Cyber Visor","Booger Snort","Acid Drool"] }],
      ["shirt", { kind: "index", size: 12, names: ["I ♥ ROT","Biohazard","Exposed Ribs","Sloppy Burger","ROTTEN Tee","Mega Band-Aid","Moldy Cheese","Silverfish Nest","Ooze Barrel","Worm Infested","Slime Splatter","Hazmat Suit"] }],
      ["head", { kind: "index", size: 9, names: ["Bald Scalp","Exposed Brain","Melting Slime","Toilet Plunger","Cracked Skull","Trash Can Lid","Spring Eyes","Cyber Mohawk","Garbage Bag"] }],
      ["body", { kind: "index", size: 6, names: ["Standard Blox","Tentacle Arm","Hollow Ribcage","Neck Bolts","Trash Bin Torso","Dripping Pixels"] }],
      ["flies", { kind: "bool" }], ["fumes", { kind: "bool" }] ] },
    "clowns": { title: "Clowns on the Block", seedMin: 0, seedMax: 9999999, fields: [
      ["skin", { kind: "index", size: 10, names: ["Chalk White","Grease Cream","Peach Block","Warm Tan","Cocoa Brick","Zombie Mint","Toxic Slime","Bubblegum","Ghost Blue","Asphalt Gray"] }],
      ["accent", { kind: "index", size: 8, names: ["Circus Red","Toxic Lime","Cyber Purple","Electric Cyan","Hot Magenta","Blaze Orange","Circus Gold","Cobalt Blue"] }],
      ["shirtColor", { kind: "index", size: 10, names: ["Arcade Black","Bulls-Eye Red","Block Yellow","Slime Green","Royal Purple","Street Blue","Traffic Orange","Neon Pink","Cloud White","Teal Turq"] }],
      ["pantsColor", { kind: "index", size: 8, names: ["Baggy Denim","Checker Purple","Clown Crimson","Mustard Baggy","Alley Charcoal","Acid Green","Bubble Pink","Subway Teal"] }],
      ["face", { kind: "index", size: 12, names: ["Manic Grin","Sad Trombone","Bug-Eyed","Paint Smear","Stitched Smile","Melting Makeup","Popped Eyeball","X-Eyes KO","Gap-Tooth Laugh","Neon Shades","Honk Snort","Dripping Grease"] }],
      ["shirt", { kind: "index", size: 12, names: ["Polka Riot","Stripes & Stars","Target Bulls-Eye","Boombox Crew","BLOCK KING Tee","Giant Bowtie","Confetti Splash","Chain & Ruff","Hazard Clown","Starburst","Paint Splatter","Street Suit"] }],
      ["head", { kind: "index", size: 9, names: ["Bald Block Dome","Rainbow Voxel Fro","Dunce / Party Cone","Top Hat","Propeller Beanie","Jester Horns","Spring Eyeballs","Mohawk Spikes","Bucket Hat"] }],
      ["body", { kind: "index", size: 6, names: ["Classic Block Rig","Balloon-Animal Arm","Giant Ruff Collar","Oversized Shoe Rig","Spring-Coil Torso","Dripping Paint FX"] }] ] },
    "gpk-blox": { title: "GPK Blox", seedMin: 1, seedMax: 9999999, fields: [
      ["skin", { kind: "hex", size: 10, hexes: ["#6DFF4F","#F5CD47","#86EFAC","#93C5FD","#FCA5A5","#D8B4FE","#FDBA74","#CBD5E1","#FDE047","#5EEAD4"] }],
      ["accent", { kind: "hex", size: 8, hexes: ["#6DFF4F","#22C55E","#EAB308","#EC4899","#06B6D4","#A855F7","#F97316","#EF4444"] }],
      ["shirtColor", { kind: "hex", size: 10, hexes: ["#1E293B","#7C3AED","#DC2626","#059669","#D97706","#2563EB","#DB2777","#334155","#4D7C0F","#0F172A"] }],
      ["pantsColor", { kind: "hex", size: 8, hexes: ["#0F172A","#1E3A8A","#3F6212","#7F1D1D","#4C1D95","#334155","#78350F","#111827"] }],
      ["face", { kind: "id", size: 12, ids: ["snot","barf","bugeyed","zit","rot","melt","dangle","xscream","toothless","wink","snort","drool"], names: ["Snot Rocket","Slime Barf","Bug-Eyed","Zit Volcano","Stitched Rot","Face Melt","Dangling Eye","X-Eyes Screamer","Toothless Grin","Fly-Swatter Wink","Booger Snort","Acid Drool"] }],
      ["shirt", { kind: "id", size: 12, ids: ["trash","bio","guts","burger","rotten","bandaid","cheese","roaches","barrel","worms","splatter","hazmat"], names: ["I ♥ TRASH","Biohazard","Exposed Guts","Sloppy Burger","ROTTEN Tee","Mega Band-Aid","Moldy Swiss","Roach Nest","Ooze Barrel","Worm Infested","Slime Splatter","Hazmat Suit"] }],
      ["head", { kind: "id", size: 9, ids: ["bald","brain","slime","plunger","cracked","trashlid","springs","mohawk","bag"], names: ["Bald Scalp","Swollen Brain","Melting Slime","Toilet Plunger","Cracked Skull","Trash Can Lid","Spring Eyeballs","Toxic Mohawk","Garbage Bag"] }],
      ["body", { kind: "id", size: 6, ids: ["normal","tentacle","ribs","bolts","trashbin","drips"], names: ["Normal Blox","Mutant Tentacle Arm","Exposed Ribs","Stitched Bolts","Trash Bin Torso","Slime Drips"] }],
      ["flies", { kind: "bool" }], ["fumes", { kind: "bool" }] ] }
  };
  var ENGINE_IDS = ["dirty-blocks", "clowns", "gpk-blox"];
  function engineDef(id) {
    return (typeof id === "string"
      && Object.prototype.hasOwnProperty.call(ENGINES, id))
      ? ENGINES[id] : null;
  }
  /* Verbose twin of the canonical validator (mirror of
   * validateEngineSpecVerbose in src/katlas-engines.js — the
   * two must agree field-for-field and reason-for-reason;
   * tests/katlas-engines.mjs asserts it). Names the FIRST
   * failing field so a rejected studio spec is never silent. */
  function validateEngineSpecVerbose(engineId, spec) {
    var e = engineDef(engineId);
    if (!e) return { ok: false, field: "engine",
      reason: 'unknown engine "' + String(engineId) + '"' };
    if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
      return { ok: false, field: "spec",
        reason: "spec is not an object" };
    }
    var allowed = { seed: 1 };
    e.fields.forEach(function (f) { allowed[f[0]] = 1; });
    for (var k of Object.keys(spec)) {
      if (!allowed[k]) return { ok: false, field: k,
        reason: 'unknown field "' + k + '" for ' + e.title };
    }
    if (!Number.isInteger(spec.seed) || spec.seed < e.seedMin
        || spec.seed > e.seedMax) {
      return { ok: false, field: "seed",
        reason: "seed must be an integer in " + e.seedMin + ".."
          + e.seedMax + ", got " + JSON.stringify(spec.seed) };
    }
    var out = { seed: spec.seed };
    for (var i = 0; i < e.fields.length; i++) {
      var key = e.fields[i][0], f = e.fields[i][1], v = spec[key];
      if (v === undefined) return { ok: false, field: key,
        reason: 'field "' + key + '" is missing' };
      if (f.kind === "index") {
        if (!Number.isInteger(v) || v < 0 || v >= f.size) {
          return { ok: false, field: key,
            reason: 'field "' + key + '" must be an integer in 0..'
              + (f.size - 1) + ", got " + JSON.stringify(v) };
        }
        out[key] = v;
      } else if (f.kind === "id") {
        if (typeof v !== "string" || f.ids.indexOf(v) < 0) {
          return { ok: false, field: key,
            reason: 'field "' + key + '" must be one of '
              + f.ids.join("/") + ", got " + JSON.stringify(v) };
        }
        out[key] = v;
      } else if (f.kind === "hex") {
        if (typeof v !== "string") {
          return { ok: false, field: key,
            reason: 'field "' + key + '" must be a palette colour string, got '
              + JSON.stringify(v) };
        }
        var up = v.toUpperCase();
        if (f.hexes.indexOf(up) < 0) {
          return { ok: false, field: key,
            reason: 'field "' + key + '" colour ' + v
              + " is not in the " + e.title + " palette" };
        }
        out[key] = up;
      } else if (f.kind === "bool") {
        if (typeof v !== "boolean") {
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
  function validateEngineSpec(engineId, spec) {
    var r = validateEngineSpecVerbose(engineId, spec);
    return r.ok ? r.spec : null;
  }
  function engineSpecKey(engineId, spec) {
    var s = validateEngineSpec(engineId, spec);
    return s ? "eng:" + engineId + ":" + JSON.stringify(s) : null;
  }
  function engineSummary(engineId, spec) {
    var e = engineDef(engineId);
    var s = validateEngineSpec(engineId, spec);
    if (!e || !s) return null;
    var parts = ["Seed " + s.seed];
    e.fields.forEach(function (f) {
      var key = f[0], d = f[1];
      if (d.kind === "index") parts.push(d.names[s[key]]);
      else if (d.kind === "id") parts.push(d.names[d.ids.indexOf(s[key])]);
      else if (d.kind === "hex") parts.push(s[key]);
      else if (d.kind === "bool" && s[key]) parts.push(key === "flies" ? "Flies" : "Fumes");
    });
    return parts.join(" · ");
  }
  function engineCombinations(engineId) {
    var e = engineDef(engineId);
    if (!e) return null;
    return e.fields.reduce(function (p, f) {
      return p * (f[1].kind === "bool" ? 1 : f[1].size);
    }, 1);
  }
  /* Deterministic voxel model — mirror of
   * buildCharacterModel in src/katlas-characters.js.
   * Returns [[x, y, z, "#rrggbb"], ...] sorted (y, z, x). */
  function charModel(spec) {
  var s = validateCharTraits(spec);
  if (!s) return null;
  var body = charOpt('body', s.body);
  var skin = charOpt('skin', s.skin).color;
  var hairStyle = s.hair;
  var hc = charOpt('hairColor', s.hairColor).color;
  var face = charOpt('face', s.face);
  var outfit = charOpt('outfit', s.outfit);
  var acc = s.accessory;
  var aura = charOpt('aura', s.aura);
  var gear = charGear(s);
  var head = gear.head, feet = gear.feet;
  var B = new Map();
  var put = (x, y, z, c) => {
    if (x < 0 || x > 7 || z < 0 || z > 3 || y < 0 || y > 26) return;
    B[x + "," + y + "," + z] = [x, y, z, c];
  };
  var legLen = body.legLen, torsoLen = body.torsoLen;
  var hipY = legLen;
  var torsoY0 = legLen + 1, torsoY1 = legLen + torsoLen;
  var neckY = torsoY1 + 1;
  var headY0 = neckY + 1, headY1 = headY0 + 4;
  var capY = headY1 + 1, topY = capY + 1;
  var tx0 = 4 - body.torsoW / 2, tx1 = 4 + body.torsoW / 2 - 1;
  var hx0 = 4 - body.hipW / 2, hx1 = 4 + body.hipW / 2 - 1;
  var sx0 = 4 - body.shoulderW / 2, sx1 = 4 + body.shoulderW / 2 - 1;
  var x, y, z;
  /* feet + legs: footwear rows (sole + toe cap forward at
   * z=3), then segmented pants with a darker knee seam; long
   * outfits drape a skirt over the top two leg rows. */
  var bare = !feet || feet.id === 'barefoot';
  var shoe = bare ? skin : feet.main;
  var sole = bare ? charShade(skin, 0.8) : feet.sole;
  for (x = 2; x <= 5; x++) {
    for (z = 0; z <= 2; z++) put(x, 0, z, z === 0 ? charShade(shoe, 0.7) : sole);
    put(x, 0, 3, shoe); /* toe cap */
    for (z = 0; z <= 2; z++) put(x, 1, z, shoe);
    if (!bare && feet.accent) put(x, 1, 2, feet.accent);
  }
  var kneeY = legLen - 2;
  for (y = 2; y < legLen; y++) {
    for (x = 2; x <= 5; x++) {
      for (z = 0; z <= 2; z++) {
        put(x, y, z, y === kneeY ? charShade(outfit.pants, 0.72) : outfit.pants);
      }
    }
    if (outfit.detail === 'rips' && y === kneeY) {
      put(2, y, 2, skin); put(5, y, 2, skin); /* ripped-jean skin flashes */
    }
  }
  if (outfit.long) {
    for (y = legLen - 2; y < legLen; y++) {
      for (x = tx0; x <= tx1; x++) {
        for (z = 0; z <= 2; z++) put(x, y, z, charShade(outfit.primary, 0.9));
      }
    }
  }
  /* hips + belt row */
  for (x = hx0; x <= hx1; x++) {
    for (z = 0; z <= 2; z++) put(x, hipY, z, charShade(outfit.primary, 0.92));
  }
  /* torso: tapered widths, belt at the bottom row, PROUD
   * front relief layer at z=3 with the outfit emblem. */
  for (y = torsoY0; y <= torsoY1; y++) {
    var w = y === torsoY0 ? body.hipW
      : (y === torsoY1 && body.shoulderW > body.torsoW)
        ? body.shoulderW : body.torsoW;
    var wx0 = 4 - w / 2, wx1 = 4 + w / 2 - 1;
    for (x = wx0; x <= wx1; x++) {
      for (z = 0; z <= 2; z++) {
        put(x, y, z, y === torsoY0 ? charShade(outfit.primary, 0.55)
          : outfit.primary);
      }
    }
    if (y === torsoY0) { put(3, y, 2, outfit.accent); put(4, y, 2, outfit.accent); }
    if (y > torsoY0) {
      for (x = wx0; x <= wx1; x++) put(x, y, 3, outfit.primary);
    }
  }
  /* chest emblem on the relief layer (top two torso rows) */
  var emb = outfit.emblem || null;
  if (emb === 'medallion') {
    put(3, torsoY1, 3, '#f4c542'); put(4, torsoY1, 3, '#f4c542');
    put(3, torsoY1 - 1, 3, '#f4c542'); put(4, torsoY1 - 1, 3, '#f4c542');
  } else if (emb === 'rune') {
    for (y = torsoY0 + 1; y <= torsoY1; y++) put(3, y, 3, outfit.accent);
    put(4, torsoY1, 3, outfit.accent); put(4, torsoY0 + 1, 3, outfit.accent);
  } else if (emb === 'wave') {
    put(2, torsoY1 - 1, 3, outfit.accent); put(3, torsoY1, 3, outfit.accent);
    put(4, torsoY1 - 1, 3, outfit.accent); put(5, torsoY1, 3, outfit.accent);
  } else if (emb === 'hammer') {
    put(3, torsoY1, 3, outfit.accent); put(4, torsoY1, 3, outfit.accent);
    put(3, torsoY1 - 1, 3, outfit.accent);
    put(4, torsoY1 - 2, 3, outfit.accent);
  } else {
    put(3, torsoY1, 3, outfit.accent); put(4, torsoY1, 3, outfit.accent);
    put(3, torsoY1 - 1, 3, outfit.accent); put(4, torsoY1 - 1, 3, outfit.accent);
  }
  /* arms: shoulder pad, sleeve rows, elbow seam, forearm by
   * sleeve style, skin hand at the bottom. */
  var ax0 = Math.max(0, tx0 - 1), ax1 = Math.min(7, tx1 + 1);
  for (y = hipY; y <= torsoY1; y++) {
    for (z = 0; z <= 1; z++) {
      var c;
      if (y === hipY) c = skin; /* hand */
      else if (y >= torsoY1 - 1) c = outfit.primary; /* sleeve cap */
      else if (y === torsoY1 - 2) c = charShade(outfit.primary, 0.7); /* elbow seam */
      else if (outfit.sleeve === 'short' || outfit.sleeve === 'vest') c = skin;
      else c = outfit.primary;
      put(ax0, y, z, c);
      put(ax1, y, z, c);
    }
  }
  /* neck + head: jaw row narrower, full rows above, ears,
   * nose proud at z=3. */
  for (x = 3; x <= 4; x++) {
    for (z = 0; z <= 2; z++) put(x, neckY, z, skin);
  }
  for (x = 2; x <= 5; x++) {
    for (z = 0; z <= 2; z++) put(x, headY0, z, charShade(skin, 0.94));
  }
  for (y = headY0 + 1; y <= headY1; y++) {
    for (x = 1; x <= 6; x++) {
      for (z = 0; z <= 2; z++) put(x, y, z, skin);
    }
  }
  put(0, headY0 + 2, 1, charShade(skin, 0.9));
  put(7, headY0 + 2, 1, charShade(skin, 0.9));
  put(3, headY0 + 1, 3, charShade(skin, 0.88));
  put(4, headY0 + 1, 3, charShade(skin, 0.88));
  /* face on the front relief plane (z=3): eyes row
   * headY0+3, brow row headY0+4, mouth at headY0+1. */
  put(2, headY0 + 3, 3, face.eye);
  put(5, headY0 + 3, 3, face.eye);
  put(2, headY0 + 3, 2, face.eye);
  put(5, headY0 + 3, 2, face.eye);
  if (face.brows) {
    put(1, headY0 + 4, 3, hc); put(2, headY0 + 4, 3, hc);
    put(5, headY0 + 4, 3, hc); put(6, headY0 + 4, 3, hc);
  }
  var my = headY0 + 1;
  if (face.mouthShape === 'grin') {
    put(2, my, 3, face.mouth);
    put(5, my, 3, face.mouth);
    if (face.teeth) { put(3, my, 3, '#f5f5f7'); put(4, my, 3, '#f5f5f7'); }
    else { put(3, my, 3, face.mouth); put(4, my, 3, face.mouth); }
  } else if (face.mouthShape === 'frown') {
    put(3, my, 3, face.mouth); put(4, my, 3, face.mouth);
    put(2, headY0, 3, face.mouth); put(5, headY0, 3, face.mouth);
  } else if (face.mouthShape === 'smirk') {
    put(4, my, 3, face.mouth); put(5, my, 3, face.mouth);
    put(5, my + 1, 3, face.mouth);
  } else if (face.mouthW === 2) {
    put(3, my, 3, face.mouth); put(4, my, 3, face.mouth);
  } else {
    put(3, my, 3, face.mouth);
  }
  if (face.blush) {
    put(1, headY0 + 1, 3, '#ff8fa3');
    put(6, headY0 + 1, 3, '#ff8fa3');
  }
  /* hair: cap + volume, with a darker under-layer at the
   * hairline (sides/back of the top head row). */
  var under = charShade(hc, 0.62);
  var hairline = () => {
    for (x = 2; x <= 5; x++) put(x, headY1, 0, under);
    put(1, headY1, 0, under); put(1, headY1, 1, under); put(1, headY1, 2, under);
    put(6, headY1, 0, under); put(6, headY1, 1, under); put(6, headY1, 2, under);
  };
  var capFull = () => {
    for (x = 1; x <= 6; x++) {
      for (z = 0; z <= 2; z++) put(x, capY, z, hc);
    }
  };
  switch (hairStyle) {
    case 'bald': break;
    case 'buzz': hairline(); capFull(); break;
    case 'fade':
      hairline(); capFull();
      put(1, headY1, 0, hc); put(1, headY1, 1, hc); put(1, headY1, 2, hc);
      put(6, headY1, 0, hc); put(6, headY1, 1, hc); put(6, headY1, 2, hc);
      break;
    case 'spikes':
      hairline(); capFull();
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
      hairline(); capFull();
      for (x = 1; x <= 6; x++) put(x, headY1, 2, hc);
      break;
    case 'bun':
      hairline(); capFull();
      put(3, topY, 0, hc); put(4, topY, 0, hc);
      put(3, topY, 1, hc); put(4, topY, 1, hc);
      break;
    case 'ponytail':
      hairline(); capFull();
      for (y = headY0; y <= headY1; y++) put(3, y, 0, hc);
      break;
    case 'braids':
      hairline(); capFull();
      for (y = headY0; y <= headY1; y++) {
        put(1, y, 2, hc); put(6, y, 2, hc);
      }
      break;
    case 'dreads':
      hairline(); capFull();
      for (y = headY0 + 1; y <= headY1; y++) {
        for (z = 0; z <= 2; z++) { put(1, y, z, hc); put(6, y, z, hc); }
      }
      for (y = headY0 + 2; y <= headY1; y++) {
        for (x = 2; x <= 5; x++) put(x, y, 0, hc);
      }
      break;
    case 'long':
      hairline(); capFull();
      for (y = headY0; y <= headY1; y++) {
        for (x = 1; x <= 6; x++) put(x, y, 0, hc);
        put(1, y, 1, hc); put(6, y, 1, hc);
      }
      for (y = torsoY0; y <= torsoY1; y++) {
        for (x = 2; x <= 5; x++) put(x, y, 0, hc);
      }
      break;
    case 'afro':
      hairline(); capFull();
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
  /* headwear (resolved piece; drawn over hair) */
  if (head && head.id !== 'none' && head.id !== 'auto') {
    var hm = head.main, ht = head.trim;
    if (head.kind === 'cap') {
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) put(x, capY, z, hm);
        put(x, headY1, 3, charShade(hm, 0.8)); /* brim */
      }
      put(3, topY, 1, ht); put(4, topY, 1, ht);
    } else if (head.kind === 'beanie') {
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) { put(x, capY, z, hm); put(x, headY1, z, hm); }
        put(x, headY1, 3, ht);
      }
    } else if (head.kind === 'bucket') {
      for (x = 0; x <= 7; x++) {
        for (z = 0; z <= 2; z++) put(x, capY, z, hm);
        put(x, headY1, 3, charShade(hm, 0.85));
      }
      put(0, headY1, 1, charShade(hm, 0.85)); put(7, headY1, 1, charShade(hm, 0.85));
      put(0, headY1, 2, charShade(hm, 0.85)); put(7, headY1, 2, charShade(hm, 0.85));
    } else if (head.kind === 'band' || head.kind === 'bandana') {
      for (x = 1; x <= 6; x++) { put(x, headY1, 2, hm); put(x, headY1, 0, hm); }
      put(1, headY1, 1, hm); put(6, headY1, 1, hm);
      if (head.kind === 'bandana') {
        put(6, headY0 + 3, 0, charShade(hm, 0.8));
        put(6, headY0 + 2, 0, charShade(hm, 0.8));
        put(3, headY1, 2, ht); put(4, headY1, 2, ht);
      }
    } else if (head.kind === 'hood') {
      for (y = headY0 + 2; y <= capY; y++) {
        for (x = 0; x <= 7; x++) put(x, y, 0, hm);
        put(0, y, 1, hm); put(7, y, 1, hm);
        put(0, y, 2, hm); put(7, y, 2, hm);
      }
      for (x = 0; x <= 7; x++) {
        for (z = 0; z <= 2; z++) put(x, capY, z, hm);
      }
      for (x = 1; x <= 6; x++) put(x, capY, 2, ht);
      for (x = 2; x <= 5; x++) {
        for (z = 0; z <= 2; z++) put(x, neckY, z, charShade(hm, 0.9));
      }
    } else if (head.kind === 'visor') {
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) put(x, headY1, z, hm);
        put(x, headY0 + 3, 3, ht); /* gold lens over the eyes */
      }
      put(1, headY0 + 3, 2, hm); put(6, headY0 + 3, 2, hm);
    } else if (head.kind === 'mask') {
      for (y = headY0; y <= headY0 + 2; y++) {
        for (x = 1; x <= 6; x++) put(x, y, 3, hm);
      }
      put(3, headY0 + 1, 3, ht); put(4, headY0 + 1, 3, ht);
      put(1, headY0 + 1, 1, hm); put(6, headY0 + 1, 1, hm);
    }
  }
  /* accessory */
  switch (acc) {
    case 'none': break;
    case 'chain': {
      var gold = '#f4c542';
      put(tx0, torsoY1, 3, gold); put(tx1, torsoY1, 3, gold);
      put(3, torsoY1 - 1, 3, gold); put(4, torsoY1 - 1, 3, gold);
      break;
    }
    case 'gold-medallion': {
      var gold = '#f4c542';
      put(tx0, torsoY1, 3, gold); put(tx1, torsoY1, 3, gold);
      put(3, torsoY1 - 1, 3, gold); put(4, torsoY1 - 1, 3, gold);
      put(3, torsoY1 - 2, 3, gold); put(4, torsoY1 - 2, 3, '#ffd94a');
      break;
    }
    case 'vinyl-charm':
      put(3, torsoY1 - 1, 3, '#17171a'); put(4, torsoY1 - 1, 3, '#17171a');
      put(3, torsoY1 - 2, 3, '#17171a'); put(4, torsoY1 - 2, 3, outfit.accent);
      break;
    case 'glow-wristband':
      put(ax1, hipY + 1, 1, '#39ff6a'); put(ax0, hipY + 1, 1, '#39ff6a');
      put(ax1, hipY + 1, 0, '#39ff6a'); put(ax0, hipY + 1, 0, '#39ff6a');
      break;
    case 'side-bag':
      put(ax0, hipY, 2, '#8a5a2b'); put(ax0, hipY, 3, '#8a5a2b');
      put(ax0, hipY + 1, 3, '#6b4a26');
      put(3, torsoY1 - 1, 3, '#8a5a2b');
      break;
    case 'scroll-case':
      put(3, torsoY0 + 1, 0, '#d9c9a3'); put(4, torsoY0 + 1, 0, '#d9c9a3');
      put(3, torsoY0 + 2, 0, '#d9c9a3'); put(4, torsoY0 + 2, 0, '#8a5a2b');
      break;
    case 'headphones': {
      var band = '#232733';
      put(0, headY0 + 1, 1, '#e10618'); put(0, headY0 + 2, 1, '#e10618');
      put(7, headY0 + 1, 1, '#e10618'); put(7, headY0 + 2, 1, '#e10618');
      for (x = 1; x <= 6; x++) put(x, topY, 1, band);
      break;
    }
    case 'crown': {
      var gold = '#f4c542';
      for (x = 1; x <= 6; x++) { put(x, topY, 0, gold); put(x, topY, 2, gold); }
      put(1, topY, 1, gold); put(6, topY, 1, gold);
      put(1, topY + 1, 0, gold); put(6, topY + 1, 0, gold);
      put(1, topY + 1, 2, gold); put(6, topY + 1, 2, gold);
      break;
    }
    case 'cap': {
      var cap = '#e10618';
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 2; z++) put(x, capY, z, cap);
        put(x, headY1, 2, cap);
      }
      break;
    }
    case 'shades':
      for (x = 1; x <= 6; x++) put(x, headY0 + 3, 3, '#101014');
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
      var gold = '#ffd94a';
      for (x = 2; x <= 5; x++) { put(x, topY + 1, 0, gold); put(x, topY + 1, 2, gold); }
      put(2, topY + 1, 1, gold); put(5, topY + 1, 1, gold);
      break;
    }
    case 'black-halo': {
      var dark = '#17171a';
      for (x = 2; x <= 5; x++) { put(x, topY + 1, 0, dark); put(x, topY + 1, 2, dark); }
      put(2, topY + 1, 1, dark); put(5, topY + 1, 1, dark);
      break;
    }
    case 'earrings':
      put(1, headY0 + 1, 3, '#f4c542');
      put(6, headY0 + 1, 3, '#f4c542');
      break;
    case 'bandana': {
      var bc = '#27408b';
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
  return Object.keys(B).map(function (k) { return B[k]; })
      .sort(function (a, b) {
        return (a[1] - b[1]) || (a[2] - b[2]) || (a[0] - b[0]);
      });
}
  function charModelHash(spec) {
    var model = charModel(spec);
    if (!model) return null;
    var text = JSON.stringify(model);
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8);
  }
  /* GUEST GHOST model — mirror of buildGhostModel in
   * src/katlas-characters.js (tests cross-check the hash).
   * A built-in constant: sheet ghost, soft white with shaded
   * sides/back, gold eyes + trim on the front face (z = 3).
   * Translucency is palette-level only (the city shader is
   * opaque RGB) — the ghost reads pale, never fake-alpha. */
  function ghostShade(hex, f) {
    var n = parseInt(String(hex).slice(1), 16);
    var c = function (v) {
      return Math.max(0, Math.min(255, Math.round(v * f)));
    };
    var r = c((n >> 16) & 255), g = c((n >> 8) & 255),
      b = c(n & 255);
    return "#" + ((r << 16) | (g << 8) | b).toString(16)
      .padStart(6, "0");
  }
  function ghostModel() {
    var main = "#f4f6ff";
    var side = ghostShade(main, 0.86);
    var back = ghostShade(main, 0.76);
    var gold = "#f4c542";
    var B = {};
    var put = function (x, y, z, c) {
      if (x < 0 || x > 7 || z < 0 || z > 3 || y < 0 || y > 26) return;
      B[x + "," + y + "," + z] = [x, y, z, c];
    };
    var tone = function (x, z) {
      return z === 0 ? back : (x === 1 || x === 6) ? side : main;
    };
    var x, y, z;
    [1, 2, 4, 5].forEach(function (hx) {
      for (z = 0; z <= 3; z++) put(hx, 0, z, tone(hx, z));
    });
    for (y = 1; y <= 7; y++) {
      for (x = 1; x <= 6; x++) {
        for (z = 0; z <= 3; z++) put(x, y, z, tone(x, z));
      }
    }
    for (y = 4; y <= 5; y++) {
      [0, 7].forEach(function (ax) {
        for (z = 1; z <= 2; z++) put(ax, y, z, side);
      });
    }
    for (y = 8; y <= 9; y++) {
      for (x = 2; x <= 5; x++) {
        for (z = 0; z <= 3; z++) put(x, y, z, tone(x, z));
      }
    }
    for (x = 3; x <= 4; x++) {
      for (z = 1; z <= 2; z++) put(x, 10, z, main);
    }
    put(2, 6, 3, gold); put(5, 6, 3, gold);
    put(2, 5, 3, gold); put(5, 5, 3, gold);
    put(3, 9, 3, gold); put(4, 9, 3, gold);
    return Object.keys(B).map(function (k) { return B[k]; })
      .sort(function (a, b) {
        return (a[1] - b[1]) || (a[2] - b[2]) || (a[0] - b[0]);
      });
  }
  function ghostModelHash() {
    var text = JSON.stringify(ghostModel());
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ("0000000" + (h >>> 0).toString(16)).slice(-8);
  }
  /* 2D isometric portrait of a character model — the
   * no-WebGL fallback render (never a blank card). Draws into
   * any 2D canvas; local projection state, does not touch the
   * plot viewer's globals. */
  function drawCharPortrait(cv, spec) {
    var ctx = cv && cv.getContext && cv.getContext("2d");
    if (!ctx) return false;
    var model = charModel(spec);
    var W = cv.width || 144, H = cv.height || 180;
    ctx.fillStyle = "#0a0a0c";
    ctx.fillRect(0, 0, W, H);
    if (!model) return false;
    var az = 0.72, cos = Math.cos(az), sin = Math.sin(az);
    var maxY = 0;
    model.forEach(function (b) { if (b[1] > maxY) maxY = b[1]; });
    var scale = Math.min(W / 11, H / (maxY + 3.4));
    var ox = W / 2, oy = H * 0.94;
    function iso(x, y, z) {
      var rx = (x - 3.5) * cos - (z - 1) * sin;
      var rz = (x - 3.5) * sin + (z - 1) * cos;
      return [ox + rx * scale, oy + rz * scale * 0.5 - y * scale];
    }
    function cube(b) {
      var x = b[0], y = b[1], z = b[2], col = b[3];
      var t = iso(x, y + 1, z), tr = iso(x + 1, y + 1, z),
        bt = iso(x + 1, y, z + 1), tl = iso(x, y + 1, z + 1);
      ctx.fillStyle = shade(col, 1.15);
      ctx.beginPath(); ctx.moveTo(t[0], t[1]); ctx.lineTo(tr[0], tr[1]);
      ctx.lineTo(bt[0], bt[1]); ctx.lineTo(tl[0], tl[1]);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(col, 0.75);
      ctx.beginPath(); ctx.moveTo(tl[0], tl[1]); ctx.lineTo(bt[0], bt[1]);
      ctx.lineTo(bt[0], bt[1] + scale); ctx.lineTo(tl[0], tl[1] + scale);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(col, 0.55);
      ctx.beginPath(); ctx.moveTo(tr[0], tr[1]); ctx.lineTo(bt[0], bt[1]);
      ctx.lineTo(bt[0], bt[1] + scale); ctx.lineTo(tr[0], tr[1] + scale);
      ctx.closePath(); ctx.fill();
    }
    var sorted = model.slice().sort(function (a, b) {
      return (a[0] + a[2] + a[1] * 0.01) - (b[0] + b[2] + b[1] * 0.01);
    });
    sorted.forEach(cube);
    return true;
  }

  function $(id) { return document.getElementById(id); }
  function gw() {
    try {
      if (typeof KAT_GATEWAY === "undefined" || !KAT_GATEWAY) return null;
      var u = new URL(KAT_GATEWAY);
      if (u.protocol !== "https:" || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/.test(u.hostname)) return null;
      return KAT_GATEWAY.replace(/\/$/, "");
    } catch (e) { return null; }
  }
  function get(path) {
    var g = gw();
    if (!g) return Promise.resolve({ status: 0, data: null });
    return fetch(g + path, { credentials: "omit", referrerPolicy: "no-referrer" })
      .then(function (r) {
        return r.json().catch(function () { return null; })
          .then(function (d) { return { status: r.status, data: d }; });
      })
      .catch(function () { return { status: 0, data: null }; });
  }
  function getContent(id) {
    var g = gw();
    if (!g) return Promise.resolve(null);
    return fetch(g + "/content/" + encodeURIComponent(id),
      { credentials: "omit", referrerPolicy: "no-referrer" })
      .then(function (r) {
        if (r.status !== 200) return null;
        return r.arrayBuffer();
      })
      .then(function (buf) {
        if (!buf) return null;
        try {
          return new TextDecoder("utf-8", { fatal: true })
            .decode(new Uint8Array(buf));
        } catch (e) { return null; }
      })
      .catch(function () { return null; });
  }
  function post(path, body) {
    var g = gw();
    if (!g) return Promise.resolve({ status: 0, data: null });
    return fetch(g + path, {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return null; })
        .then(function (d) { return { status: r.status, data: d }; });
    }).catch(function () { return { status: 0, data: null }; });
  }
  function account() {
    try {
      return window.__katWallet && window.__katWallet.account
        ? window.__katWallet.account() : null;
    } catch (e) { return null; }
  }
  function forgeRecovery() {
    try {
      return window.__katForge && window.__katForge.recovery
        ? window.__katForge.recovery() : null;
    } catch (e) { return null; }
  }
  function out(lines) {
    var el = $("ka-out");
    if (el) el.textContent = (Array.isArray(lines) ? lines : [lines]).join("\n");
  }
  /* Citizens-view claim feedback. #ka-out lives inside the Map
   * group, which is HIDDEN while the Citizens view is showing —
   * every claimCharacter / character forgeRun message routed
   * through out() alone was invisible from the generator's own
   * tab (DeWayn 2026-12-26 18:02: "push Claim — nothing
   * happens"). charOut writes to #ka-char-out, which sits
   * directly under the Claim button in the Citizens view, and
   * mirrors to #ka-out for the map view / expert log. */
  function charOut(lines) {
    var el = $("ka-char-out");
    if (el) el.textContent = (Array.isArray(lines) ? lines : [lines]).join("\n");
    out(lines);
  }
  function say(lines) {
    var el = $("ka-ed-out");
    if (el) el.textContent = (Array.isArray(lines) ? lines : [lines]).join("\n");
  }

  /* ---- unlock math (exact mirror of src/katlas.js) ---- */
  function ringOf(x, y) {
    var dx = Math.max(GLO - x, 0, x - GHI);
    var dy = Math.max(GLO - y, 0, y - GHI);
    return Math.max(dx, dy);
  }
  function rankOf(n) {
    var x = n % GRID, y = Math.floor(n / GRID), k = ringOf(x, y);
    if (k === 0) return (y - GLO) * 100 + (x - GLO);
    var before = (98 + 2 * k) * (98 + 2 * k);
    var x0 = GLO - k, x1 = GHI + k, y0 = GLO - k, y1 = GHI + k;
    var side = 100 + 2 * k, within;
    if (y === y0) within = x - x0;
    else if (y === y1) within = side + 2 * (side - 2) + (x - x0);
    else within = side + (y - y0 - 1) * 2 + (x === x1 ? 1 : 0);
    return before + within;
  }
  function unlockedCountAt(height) {
    if (!Number.isInteger(height)) return 0;
    var d = height - LAUNCH;
    if (d < 0) return 0;
    return Math.min(CAP, GENESIS_COUNT + d * PER_BLOCK);
  }
  function isUnlockedAt(n, height) {
    if (!Number.isInteger(height)) return false;
    return rankOf(n) < unlockedCountAt(height);
  }
  function unlockHeightOf(n) {
    var rank = rankOf(n);
    if (rank < GENESIS_COUNT) return LAUNCH;
    return LAUNCH + Math.floor((rank - GENESIS_COUNT) / PER_BLOCK) + 1;
  }
  function coordsOf(n) { return { x: n % GRID, y: Math.floor(n / GRID) }; }
  function plotNumber(x, y) { return y * GRID + x; }
  /* Districts: 100x100 tiles aligned so the genesis district
   * is exactly tile (0,0) covering X/Y 4950-5049. */
  function districtOf(x, y) {
    var dx = Math.floor((x - GLO) / 100), dy = Math.floor((y - GLO) / 100);
    return { dx: dx, dy: dy, x0: GLO + dx * 100, y0: GLO + dy * 100,
      name: (dx === 0 && dy === 0) ? "Genesis District"
        : "District " + dx + ", " + dy };
  }

  /* The 12 game-wave characters (Dec 26 game wave) — the
   * first collectible set. These are game-wave inscriptions,
   * NOT generator claims: they carry no trait spec and are
   * never presented as generator output. Numbers are the real
   * inscription numbers from the wave report. */
  var GW_CHARS = [
    { name: "THE GATEKEEPER", role: "Boss · Payola Boss", number: 559 },
    { name: "MAJOR LABEL GOLEM", role: "Boss · Contract Colossus", number: 565 },
    { name: "KOBALT", role: "Hero · Lyric Blade", number: 566 },
    { name: "ALGO-RHYTHM", role: "Boss · Stream Reaper", number: 569 },
    { name: "VYNIL VIXEN", role: "Hero · Scratch Rogue", number: 574 },
    { name: "BASSLINE BRUNO", role: "Hero · Sub Tank", number: 578 },
    { name: "SAMPLE SAGE", role: "Support · Loop Oracle", number: 581 },
    { name: "NEEDLE NYMPH", role: "Support · Vinyl Sprite", number: 587 },
    { name: "TEMPO TESS", role: "Hero · Rhythm Healer", number: 589 },
    { name: "ECHO ENGINEER", role: "Support · Mix Medic", number: 591 },
    { name: "STATIC JACK", role: "Rival · Noise Pirate", number: 593 },
    { name: "FEEDBACK FREYA", role: "Rival · Amp Witch", number: 594 }
  ];

  /* ---- inscription parsing (exact mirror of src/katlas.js) ---- */
  function ctBase(ct) {
    if (typeof ct !== "string") return null;
    return ct.split(";")[0].trim().toLowerCase();
  }
  function validateBuildData(data) {
    if (!Array.isArray(data)) return null;
    var byKey = {}, order = [];
    for (var i = 0; i < data.length; i++) {
      var e = data[i];
      if (!Array.isArray(e) || e.length !== 4) return null;
      var x = e[0], y = e[1], z = e[2], id = e[3];
      if (!Number.isInteger(x) || !Number.isInteger(y)
          || !Number.isInteger(z) || !Number.isInteger(id)) return null;
      if (x < 0 || x >= PLOT_W || z < 0 || z >= PLOT_W
          || y < 0 || y >= PLOT_H) return null;
      if (!BLOCK_IDS[id]) return null;
      var k = x + "," + y + "," + z;
      if (!(k in byKey)) order.push(k);
      byKey[k] = [x, y, z, id];
    }
    return order.map(function (k) { return byKey[k]; });
  }
  /* Parse inscription text as a KATLAS claim/build. Returns
   * {op:'claim',plot} | {op:'build',plot,v,data} | null.
   * Byte length is the raw content length (mirror: >65,000
   * rejects before parsing). */
  function parseInscription(contentType, text, byteLen) {
    var base = ctBase(contentType);
    if (base !== "application/json" && base !== "text/plain") return null;
    if (byteLen === null || byteLen === 0 || byteLen > MAX_BYTES) return null;
    if (typeof text !== "string") return null;
    var j;
    try { j = JSON.parse(text); } catch (e) { return null; }
    if (!j || typeof j !== "object" || Array.isArray(j)) return null;
    if (j.p !== "katlas") return null;
    var keys = Object.keys(j), i, k;
    if (j.op === "claim") {
      for (i = 0; i < keys.length; i++) {
        k = keys[i];
        if (k !== "p" && k !== "op" && k !== "plot") return null;
      }
      if (!Number.isInteger(j.plot) || j.plot < 0 || j.plot >= CAP) return null;
      return { op: "claim", plot: j.plot };
    }
    if (j.op === "build") {
      for (i = 0; i < keys.length; i++) {
        k = keys[i];
        if (k !== "p" && k !== "op" && k !== "plot" && k !== "v" && k !== "data") return null;
      }
      if (!Number.isInteger(j.plot) || j.plot < 0 || j.plot >= CAP) return null;
      if (!Number.isInteger(j.v) || j.v < 1 || j.v > 1000000) return null;
      var data = validateBuildData(j.data);
      if (data === null) return null;
      return { op: "build", plot: j.plot, v: j.v, data: data };
    }
    if (j.op === "svg-export") {
      for (i = 0; i < keys.length; i++) {
        k = keys[i];
        if (k !== "p" && k !== "op" && k !== "engine" && k !== "file"
            && k !== "sha256") return null;
      }
      if (!engineDef(j.engine)) return null;
      if (typeof j.file !== "string" || j.file.length < 1
          || j.file.length > 80 || /[^A-Za-z0-9._-]/.test(j.file)) return null;
      if (typeof j.sha256 !== "string"
          || !/^[0-9a-f]{64}$/.test(j.sha256)) return null;
      return { op: "svg-export", engine: j.engine, file: j.file,
        sha256: j.sha256 };
    }
    if (j.op === "character") {
      for (i = 0; i < keys.length; i++) {
        k = keys[i];
        if (k !== "p" && k !== "op" && k !== "traits" && k !== "name"
            && k !== "engine" && k !== "spec") return null;
      }
      /* Optional citizen name (label only, never spec
       * identity): blank = absent; malformed rejects. */
      var cname = null;
      if (j.name !== undefined) {
        if (typeof j.name !== "string") return null;
        if (j.name.trim().length > 0) {
          cname = validateCharName(j.name);
          if (cname === null) return null;
        }
      }
      /* Engine citizens (DeWayn's generators): 'engine' +
       * native 'spec', never mixed with voxel 'traits'.
       * Unknown engine / invalid spec rejects — fail closed,
       * mirror of src/katlas.js. */
      if (j.engine !== undefined) {
        if (!engineDef(j.engine)) return null;
        if (j.traits !== undefined) return null;
        var espec = validateEngineSpec(j.engine, j.spec);
        if (espec === null) return null;
        return { op: "character", engine: j.engine, spec: espec,
          name: cname };
      }
      if (j.spec !== undefined) return null;
      var traits = validateCharTraits(j.traits);
      if (traits === null) return null;
      return { op: "character", traits: traits, name: cname };
    }
    return null;
  }

  /* ---- local index ---- */
  /* v2 (2026-12-26 characters): v1 cached character
   * inscriptions as "not KATLAS" (the parser predates the
   * character op), so the key bumps to drop those nulls.
   * v3 (2026-12-26 gear + names): trait index arrays grew
   * from 8 to 10 layers and character records carry the
   * optional citizen name, so v2 entries are dropped too.
   * v4 (2026-12-26 engines): engine citizens (engine + native
   * spec) parse now; v3 cached them as "not KATLAS" nulls, so
   * v3 entries are dropped too. */
  var CACHE_KEY = "katlas_parse_v4";
  var idx = {
    ready: false, stale: false, error: null, scanning: false,
    height: null, registry: new Map(), scanned: 0, total: 0,
    claimedCount: 0, buildCount: 0, updatedAt: 0,
    pending: new Map(), pendingBuildCount: 0, rejectedCount: 0,
    contentFailed: 0,
    characters: new Map(), charPending: new Map(),
    charByOwner: new Map(), charCount: 0, byNumber: new Map(),
    exports: new Map(),
    listings: new Map(), trades: [], buildData: new Map()
  };
  var parseCache = null; /* id -> [sha256, opCache-or-null] */
  function loadParseCache() {
    if (parseCache) return parseCache;
    parseCache = {};
    try {
      var raw = window.localStorage
        ? window.localStorage.getItem(CACHE_KEY) : null;
      if (raw) {
        var j = JSON.parse(raw);
        if (j && typeof j === "object") parseCache = j;
      }
    } catch (e) { parseCache = {}; }
    return parseCache;
  }
  function saveParseCache() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(CACHE_KEY, JSON.stringify(parseCache));
      }
    } catch (e) { /* quota: cache is an optimisation only */ }
  }
  function opToCache(op) {
    if (!op) return null;
    if (op.op === "claim") return { o: "c", p: op.plot };
    if (op.op === "svg-export") {
      return { o: "x", g: op.engine, f: op.file, h: op.sha256 };
    }
    if (op.op === "character" && op.engine) {
      return { o: "e", g: op.engine, s: op.spec,
        n: op.name || undefined };
    }
    if (op.op === "character") {
      var t = [], ok = true;
      CHAR_LAYERS.forEach(function (layer) {
        var idx2 = -1;
        layer.options.forEach(function (o, i) {
          if (o.id === op.traits[layer.key]) idx2 = i;
        });
        if (idx2 < 0 && !CHAR_OPTIONAL[layer.key]) ok = false;
        t.push(idx2);
      });
      return ok ? { o: "h", t: t, n: op.name || undefined } : null;
    }
    return { o: "b", p: op.plot, v: op.v, c: op.data ? op.data.length : 0 };
  }
  function opFromCache(c, inscId) {
    if (!c) return null;
    if (c.o === "c") return { op: "claim", plot: c.p };
    if (c.o === "x" && typeof c.g === "string"
        && typeof c.f === "string" && typeof c.h === "string"
        && /^[0-9a-f]{64}$/.test(c.h)) {
      return { op: "svg-export", engine: c.g, file: c.f, sha256: c.h };
    }
    if (c.o === "e" && typeof c.g === "string") {
      var espec2 = validateEngineSpec(c.g, c.s);
      if (!espec2) return null;
      var enm = c.n !== undefined ? validateCharName(c.n) : null;
      if (c.n !== undefined && enm === null) return null;
      return { op: "character", engine: c.g, spec: espec2, name: enm };
    }
    if (c.o === "h" && Array.isArray(c.t)
        && c.t.length === CHAR_LAYERS.length) {
      var traits = {}, ok2 = true;
      CHAR_LAYERS.forEach(function (layer, i) {
        if (c.t[i] === -1 && CHAR_OPTIONAL[layer.key]) return;
        var o = layer.options[c.t[i]];
        if (!o) ok2 = false; else traits[layer.key] = o.id;
      });
      var spec = ok2 ? validateCharTraits(traits) : null;
      if (!spec) return null;
      var nm = c.n !== undefined ? validateCharName(c.n) : null;
      if (c.n !== undefined && nm === null) return null;
      return { op: "character", traits: spec, name: nm };
    }
    // Build data is not cached (size); it is refetched on
    // demand by buildDataFor(). The registry only needs the
    // envelope + block count until then.
    return { op: "build", plot: c.p, v: c.v, data: null,
      count: c.c || 0, id: inscId };
  }
  /* Mirror of katlasOwnerAtHeight (src/katlas.js): owner of an
   * inscription at a past height from its ownerHistory lineage.
   * undefined = no lineage recorded; null = lineage exists but
   * nobody owned it at that height; otherwise the address. */
  function ownerAtHeight(insc, height) {
    if (!insc || !Number.isInteger(height)) return undefined;
    var hist = insc.ownerHistory;
    if (!Array.isArray(hist) || !hist.length) return undefined;
    var owner = null, best = -1;
    for (var i = 0; i < hist.length; i++) {
      var pt = hist[i];
      if (!pt || !Number.isInteger(pt.height)) continue;
      if (pt.height <= height && pt.height >= best) {
        best = pt.height;
        owner = pt.owner != null ? pt.owner : null;
      }
    }
    return owner;
  }
  function liveOwner(entry) {
    var insc = entry.canonical.inscription;
    if (insc.unbound || insc.burned || insc.lostToFee) return null;
    return insc.owner || null;
  }
  /* Registry build — exact mirror of buildKatlasRegistry
   * (VALIDATED model): number order; a claim counts only when
   * CONFIRMED (integer block height), envelope-valid, and the
   * plot was unlocked AT THE CLAIM'S BLOCK HEIGHT — first
   * valid claim wins, later valid claims are duplicates,
   * locked-at-height claims are rejected (never claim, never
   * block), unconfirmed claims are PENDING (never claimed).
   * Builds count only when confirmed, parked then kept only
   * when the build's creator owned the plot AT THE BUILD'S
   * HEIGHT (claim ownerHistory lineage; builds travel with the
   * plot across sales — 2026-12-26 19:18 rule), sorted by
   * (v, number). Records with no lineage fall back to
   * creator == final live owner.
   * The returned Map carries .pendingClaims (plot -> list),
   * .pendingBuilds and .rejectedClaims like the canonical. */
  function buildRegistry(records, opsById) {
    var sorted = records.slice().sort(function (a, b) {
      var na = a.number, nb = b.number;
      if (na !== null && nb !== null && na !== nb) return na - nb;
      if (na !== null && nb === null) return -1;
      if (na === null && nb !== null) return 1;
      return ((a.height || 0) - (b.height || 0))
        || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    var registry = new Map(), parked = [];
    var pendingClaims = new Map(), pendingBuilds = [], rejectedClaims = [];
    sorted.forEach(function (insc) {
      var op = opsById[insc.id];
      if (!op) return;
      var confirmed = Number.isInteger(insc.height) && insc.height > 0;
      if (op.op === "character") return; /* buildCharRegistry handles it */
      if (op.op === "build") {
        if (!confirmed) { pendingBuilds.push({ inscription: insc, build: op }); return; }
        parked.push({ inscription: insc, build: op });
        return;
      }
      if (!confirmed) {
        if (!pendingClaims.has(op.plot)) pendingClaims.set(op.plot, []);
        pendingClaims.get(op.plot).push({ inscription: insc, claim: op });
        return;
      }
      if (!isUnlockedAt(op.plot, insc.height)) {
        rejectedClaims.push({ inscription: insc, claim: op,
          reason: "plot-locked-at-claim-height",
          claimHeight: insc.height, unlockHeight: unlockHeightOf(op.plot) });
        return;
      }
      var entry = registry.get(op.plot);
      if (!entry) {
        registry.set(op.plot, { plot: op.plot,
          canonical: { inscription: insc, claim: op },
          duplicates: [], builds: [] });
      } else entry.duplicates.push({ inscription: insc, claim: op });
    });
    parked.forEach(function (pb) {
      var entry = registry.get(pb.build.plot);
      if (!entry) return;
      var atHeight = ownerAtHeight(entry.canonical.inscription,
        pb.inscription.height);
      if (atHeight !== undefined) {
        // Lineage recorded: author must have owned the plot
        // when this build was inscribed; the build then stays
        // with the plot across later sales/transfers.
        if (!atHeight || pb.inscription.creator !== atHeight) return;
      } else {
        // No lineage on the record (index predates
        // ownerHistory): pre-2026-12-26 fallback rule.
        var owner = liveOwner(entry);
        if (!owner || pb.inscription.creator !== owner) return;
      }
      entry.builds.push(pb);
    });
    registry.forEach(function (entry) {
      entry.builds.sort(function (a, b) {
        return (a.build.v - b.build.v)
          || ((a.inscription.number || 0) - (b.inscription.number || 0));
      });
    });
    registry.pendingClaims = pendingClaims;
    registry.pendingBuilds = pendingBuilds;
    registry.rejectedClaims = rejectedClaims;
    return registry;
  }
  function liveOwnerOf(insc) {
    if (!insc || insc.unbound || insc.burned || insc.lostToFee) return null;
    return insc.owner || null;
  }
  /* Character registry — mirror of
   * buildKatlasCharacterRegistry (src/katlas.js): number
   * order; a character counts only when its claim inscription
   * is CONFIRMED and the trait spec validates; first confirmed
   * claim wins the exact combination, later confirmed claims
   * are duplicates; unconfirmed claims are PENDING. Returns a
   * Map specKey -> {spec, key, canonical:{inscription,
   * traits}, duplicates:[...]} carrying .pending (specKey ->
   * list) and .byOwner (address -> first canonical entry). */
  function buildCharRegistry(records, opsById) {
    var sorted = records.slice().sort(function (a, b) {
      var na = a.number, nb = b.number;
      if (na !== null && nb !== null && na !== nb) return na - nb;
      if (na !== null && nb === null) return -1;
      if (na === null && nb !== null) return 1;
      return ((a.height || 0) - (b.height || 0))
        || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
    var chars = new Map(), pending = new Map();
    var exps = new Map();
    sorted.forEach(function (insc) {
      var op = opsById[insc.id];
      if (op && op.op === "svg-export") {
        if (Number.isInteger(insc.height) && insc.height > 0
            && !exps.has(op.sha256)) {
          exps.set(op.sha256, { inscription: insc, engine: op.engine,
            file: op.file, owner: liveOwnerOf(insc) });
        }
        return;
      }
      if (!op || op.op !== "character") return;
      var isEng = typeof op.engine === "string";
      var key = isEng ? engineSpecKey(op.engine, op.spec)
        : charSpecKey(op.traits);
      if (key === null) return;
      var rec = isEng
        ? { inscription: insc, traits: null, engine: op.engine,
            spec: op.spec, name: op.name || null }
        : { inscription: insc, traits: op.traits, engine: null,
            spec: op.traits, name: op.name || null };
      var confirmed = Number.isInteger(insc.height) && insc.height > 0;
      if (!confirmed) {
        if (!pending.has(key)) pending.set(key, []);
        pending.get(key).push(rec);
        return;
      }
      var entry = chars.get(key);
      if (!entry) {
        chars.set(key, { spec: rec.spec, key: key,
          traits: rec.traits, engine: rec.engine,
          name: op.name || null,
          canonical: { inscription: insc, traits: rec.traits,
            engine: rec.engine, spec: rec.spec },
          duplicates: [] });
      } else {
        entry.duplicates.push(rec);
      }
    });
    var byOwner = new Map();
    chars.forEach(function (entry) {
      /* City avatar = VOXEL citizens only in this pass: the
       * city figure is built from the voxel trait model, and
       * an engine citizen must never be fake-mapped into it.
       * Engine citizens display through their own engine's
       * renderer (studio view + cards) instead. */
      if (entry.engine) return;
      var owner = liveOwnerOf(entry.canonical.inscription);
      if (owner && !byOwner.has(owner)) byOwner.set(owner, entry);
    });
    chars.pending = pending;
    chars.byOwner = byOwner;
    idx.exports = exps;
    return chars;
  }
  /* One spec's claim status against the local index:
   * claimed (with owner + claim inscription) | pending |
   * available. Mirrors katlasCharacterView. */
  function charSpecStatus(spec) {
    var traits = validateCharTraits(spec);
    if (!traits) return null;
    var key = charSpecKey(traits);
    var entry = idx.characters.get(key);
    if (entry) {
      return { status: "claimed", key: key, spec: traits, entry: entry,
        name: charDisplayName(entry.name), rawName: entry.name || null,
        owner: liveOwnerOf(entry.canonical.inscription),
        inscriptionId: entry.canonical.inscription.id,
        number: entry.canonical.inscription.number,
        height: entry.canonical.inscription.height || null,
        duplicateCount: entry.duplicates.length };
    }
    var pend = idx.charPending ? (idx.charPending.get(key) || []) : [];
    if (pend.length) {
      return { status: "pending", key: key, spec: traits, entry: null,
        name: charDisplayName(pend[0].name), rawName: pend[0].name || null,
        owner: null, inscriptionId: pend[0].inscription.id,
        number: pend[0].inscription.number, height: null,
        duplicateCount: 0, pendingCount: pend.length };
    }
    return { status: "available", key: key, spec: traits, entry: null,
      name: charDisplayName(null), rawName: null,
      owner: null, inscriptionId: null, number: null, height: null,
      duplicateCount: 0 };
  }
  /* One engine spec's claim status — mirror of
   * katlasEngineCharacterView (src/katlas.js). */
  function engineCharSpecStatus(engine, spec) {
    var s = validateEngineSpec(engine, spec);
    if (!s) return null;
    var key = engineSpecKey(engine, s);
    var entry = idx.characters.get(key);
    if (entry) {
      return { status: "claimed", key: key, engine: engine, spec: s,
        entry: entry, name: charDisplayName(entry.name),
        rawName: entry.name || null,
        owner: liveOwnerOf(entry.canonical.inscription),
        inscriptionId: entry.canonical.inscription.id,
        number: entry.canonical.inscription.number,
        height: entry.canonical.inscription.height || null,
        duplicateCount: entry.duplicates.length };
    }
    var pend = idx.charPending ? (idx.charPending.get(key) || []) : [];
    if (pend.length) {
      return { status: "pending", key: key, engine: engine, spec: s,
        entry: null, name: charDisplayName(pend[0].name),
        rawName: pend[0].name || null, owner: null,
        inscriptionId: pend[0].inscription.id,
        number: pend[0].inscription.number, height: null,
        duplicateCount: 0, pendingCount: pend.length };
    }
    return { status: "available", key: key, engine: engine, spec: s,
      entry: null, name: charDisplayName(null), rawName: null,
      owner: null, inscriptionId: null, number: null, height: null,
      duplicateCount: 0 };
  }
  function pendingCharTotal() {
    var n = 0;
    idx.charPending.forEach(function (list) { n += list.length; });
    return n;
  }
  function plotView(n) {
    if (!Number.isInteger(n) || n < 0 || n >= CAP) return null;
    var c = coordsOf(n), h = idx.height;
    var unlocked = h === null ? false : isUnlockedAt(n, h);
    var pendList = idx.pending ? (idx.pending.get(n) || []) : [];
    var pendFirst = pendList.length ? pendList[0].inscription : null;
    var base = { plot: n, x: c.x, y: c.y, ring: ringOf(c.x, c.y),
      unlocked: unlocked, unlockHeight: unlockHeightOf(n),
      district: districtOf(c.x, c.y).name,
      pendingInscriptionId: pendFirst ? pendFirst.id : null,
      pendingOwner: pendFirst ? liveOwnerOf(pendFirst) : null,
      pendingCount: pendList.length };
    var entry = idx.registry.get(n);
    if (!entry) {
      return Object.assign(base, { status: pendList.length ? "pending"
          : unlocked ? "available" : "locked",
        owner: null, claimInscriptionId: null, claimNumber: null,
        claimHeight: null, creator: null, burned: false,
        lostToFee: false, unbound: false, build: null,
        buildHistory: [], duplicateCount: 0 });
    }
    var insc = entry.canonical.inscription;
    var owner = liveOwner(entry);
    var status = insc.unbound ? "unbound" : insc.burned ? "burned"
      : insc.lostToFee ? "lost-to-fee" : owner ? "claimed" : "no-owner";
    var latest = entry.builds.length ? entry.builds[entry.builds.length - 1] : null;
    function buildSummary(b) {
      return { version: b.build.v, inscriptionId: b.inscription.id,
        number: b.inscription.number,
        height: b.inscription.height || null,
        blocks: b.build.data ? b.build.data.length : (b.build.count || 0) };
    }
    return Object.assign(base, { status: status, owner: owner,
      claimInscriptionId: insc.id, claimNumber: insc.number,
      claimHeight: insc.height || null, creator: insc.creator || null,
      burned: !!insc.burned, lostToFee: !!insc.lostToFee,
      unbound: !!insc.unbound,
      build: latest && owner ? buildSummary(latest) : null,
      buildHistory: owner ? entry.builds.map(buildSummary) : [],
      duplicateCount: entry.duplicates.length });
  }
  function ownerPlotsList(address) {
    var mine = [];
    idx.registry.forEach(function (entry) {
      if (liveOwner(entry) === address) mine.push(entry.plot);
    });
    mine.sort(function (a, b) { return a - b; });
    return mine.map(function (n) { return plotView(n); });
  }
  /* Latest build's full block data for viewer/editor: from
   * memory when this session fetched it, else one content
   * fetch of that build inscription. */
  function buildDataFor(n) {
    var entry = idx.registry.get(n);
    if (!entry || !liveOwner(entry) || !entry.builds.length) {
      return Promise.resolve(null);
    }
    var latest = entry.builds[entry.builds.length - 1];
    if (latest.build.data) {
      return Promise.resolve({ plot: n, version: latest.build.v,
        inscriptionId: latest.inscription.id, data: latest.build.data });
    }
    if (idx.buildData.has(latest.inscription.id)) {
      var cached = idx.buildData.get(latest.inscription.id);
      return Promise.resolve(cached ? { plot: n,
        version: latest.build.v, inscriptionId: latest.inscription.id,
        data: cached } : null);
    }
    return getContent(latest.inscription.id).then(function (text) {
      var op = text === null ? null
        : parseInscription(latest.inscription.contentType, text,
            latest.inscription.size);
      var data = op && op.op === "build" && op.plot === n ? op.data : null;
      idx.buildData.set(latest.inscription.id, data);
      if (data) latest.build.data = data;
      return data ? { plot: n, version: latest.build.v,
        inscriptionId: latest.inscription.id, data: data } : null;
    });
  }
  function isCandidate(rec) {
    var base = ctBase(rec.contentType);
    if (base !== "application/json" && base !== "text/plain") return false;
    if (rec.delegate) return false;
    if (rec.contentOversized) return false;
    return Number.isInteger(rec.size) && rec.size > 0 && rec.size <= MAX_BYTES;
  }
  function scanIndex() {
    if (idx.scanning) return idx.scanPromise || Promise.resolve(idx);
    if (!gw()) {
      idx.error = "gateway not configured";
      if (idx.ready) idx.stale = true;
      renderStatus();
      return Promise.resolve(idx);
    }
    idx.scanning = true;
    renderStatus();
    var p = (async function () {
      try {
        var sres = await get("/status");
        if (sres.status !== 200 || !sres.data) {
          throw new Error("status HTTP " + sres.status);
        }
        var height = Number.isInteger(sres.data.indexerHeight)
          ? sres.data.indexerHeight
          : (Number.isInteger(sres.data.height) ? sres.data.height : null);
        if (height === null) throw new Error("status carried no height");
        // Full pagination of the inscription list. The seen-id
        // guard stops the loop if a gateway ignores offset
        // (an unpatched list endpoint returns page 1 forever).
        var records = [], total = null, offset = 0, seenIds = {}, guard = 0;
        while ((total === null || offset < total) && guard++ < 100) {
          var res = await get("/inscriptions?limit=500&offset=" + offset);
          if (res.status !== 200 || !res.data
              || !Array.isArray(res.data.inscriptions)) {
            throw new Error("inscriptions HTTP " + res.status);
          }
          var page = res.data.inscriptions;
          total = Number.isInteger(res.data.total)
            ? res.data.total : res.data.inscriptionCount;
          if (!page.length) break;
          var fresh = 0;
          page.forEach(function (rec) {
            if (!seenIds[rec.id]) { seenIds[rec.id] = true; records.push(rec); fresh++; }
          });
          if (!fresh) break;
          offset += page.length;
          if (!res.data.hasMore && offset >= (total || 0)) break;
          if (page.length < 500 && offset >= (total || 0)) break;
        }
        // Content for candidates only; parse cache by id+sha.
        var cache = loadParseCache();
        var opsById = {}, jobs = [];
        records.forEach(function (rec) {
          if (!isCandidate(rec)) return;
          var hit = cache[rec.id];
          if (hit && hit[0] === rec.sha256) {
            var op = opFromCache(hit[1], rec.id);
            if (op) opsById[rec.id] = op;
            return;
          }
          jobs.push(rec);
        });
        var cursor = 0, contentFailed = 0;
        async function worker() {
          while (cursor < jobs.length) {
            var rec = jobs[cursor++];
            var text = await getContent(rec.id);
            if (text === null) {
              // Unreadable content is a coverage gap, never a
              // "not a KATLAS inscription" verdict: leave it
              // uncached so the next scan retries, and count it
              // for the coverage line.
              contentFailed++;
              continue;
            }
            var op = parseInscription(rec.contentType, text, rec.size);
            cache[rec.id] = [rec.sha256, opToCache(op)];
            if (op) {
              if (op.op === "build") idx.buildData.set(rec.id, op.data);
              opsById[rec.id] = op;
            }
          }
        }
        var workers = [];
        for (var w = 0; w < 6; w++) workers.push(worker());
        await Promise.all(workers);
        saveParseCache();
        idx.registry = buildRegistry(records, opsById);
        idx.characters = buildCharRegistry(records, opsById);
        idx.charPending = idx.characters.pending || new Map();
        idx.charByOwner = idx.characters.byOwner || new Map();
        idx.charCount = idx.characters.size;
        idx.byNumber = new Map();
        records.forEach(function (rec) {
          if (Number.isInteger(rec.number)) idx.byNumber.set(rec.number, rec);
        });
        idx.pending = idx.registry.pendingClaims || new Map();
        idx.pendingBuildCount = (idx.registry.pendingBuilds || []).length;
        idx.rejectedCount = (idx.registry.rejectedClaims || []).length;
        idx.contentFailed = contentFailed;
        idx.height = height;
        idx.scanned = records.length;
        idx.total = total === null ? records.length : total;
        idx.claimedCount = idx.registry.size;
        var bc = 0;
        idx.registry.forEach(function (e) { bc += e.builds.length; });
        idx.buildCount = bc;
        idx.ready = true; idx.stale = false; idx.error = null;
        idx.updatedAt = Date.now();
      } catch (e) {
        idx.error = (e && e.message) || "scan failed";
        if (idx.ready) idx.stale = true;
      }
      idx.scanning = false;
      renderStatus();
      drawMap();
      if (selected) renderPlotPanel();
      renderCharStatus();
      renderBrowse(); renderDistricts(); renderActivity();
      /* Citizens list + engine panel also depend on the
       * index: without these, a visitor who opened Citizens
       * during the first scan sat on "Indexing inscriptions…"
       * forever after the scan finished (found by the card
       * geometry harness, 2026-12-26). */
      renderCitizens();
      if (eng.id) renderEnginePanel();
      return idx;
    })();
    idx.scanPromise = p;
    return p;
  }
  function loadMarkets() {
    return Promise.all([
      get("/markets/listings"), get("/markets/trades")
    ]).then(function (rs) {
      var l = rs[0], t = rs[1];
      idx.listings = new Map();
      if (l.status === 200 && l.data && Array.isArray(l.data.listings)) {
        l.data.listings.forEach(function (x) {
          if (x && x.status === "active" && x.assetType === "inscription"
              && typeof x.assetId === "string") {
            idx.listings.set(x.assetId, x);
          }
        });
      }
      idx.trades = (t.status === 200 && t.data
        && Array.isArray(t.data.trades)) ? t.data.trades : [];
      renderBrowse(); renderActivity();
    });
  }
  function listingFor(view) {
    if (!view || !view.claimInscriptionId) return null;
    return idx.listings.get(view.claimInscriptionId) || null;
  }
  /* List-for-sale handoff (2026-12-26 trading): plots and
   * citizens list on the Marketplace as their claim
   * inscription — same signed-offer flow as any inscription.
   * Navigate to the Marketplace tab and prefill the list form;
   * nothing is listed until the owner sets a price and signs
   * there. The sale warnings below mirror the canonical texts
   * in src/markets-ui.js (asserted in tests/katlas-trading.mjs
   * via the built page). */
  var PLOT_SALE_WARNING = "Everything built on this plot goes with it — the buyer gets the land and the buildings, and can keep building on top of them. You are selling the plot's claim inscription; the builds stay on the plot for whoever owns it, and the buyer publishes the next versions. Your build inscriptions remain in your wallet as history, but once the plot is sold or transferred you can no longer publish new builds to it.";
  var CITIZEN_SALE_WARNING = "Citizens are avatars. If this citizen is the one standing on your plots as your city avatar, selling it makes it the buyer's avatar when the sale settles — and your next citizen (if you have one) becomes your avatar instead. The avatar follows whoever holds the character inscription.";
  function gotoMarketList(inscId, statusText) {
    var tab = document.getElementById("tab-marketplace");
    if (tab && tab.click) tab.click();
    setTimeout(function () {
      var t = document.querySelector('[data-koview="market"]');
      if (t && t.click) t.click();
      var ai = document.getElementById("kmkt-asset");
      if (ai) ai.value = String(inscId || "");
      var ty = document.getElementById("kmkt-type");
      if (ty) ty.value = "inscription";
      var st = document.getElementById("kmkt-status");
      if (st) st.textContent = statusText;
      var pr = document.getElementById("kmkt-price");
      if (pr && pr.focus) pr.focus();
    }, 140);
  }
  function fmtKat(sat) {
    var v = sat / 100000000;
    return (Math.round(v * 100000) / 100000).toLocaleString() + " KAT";
  }

  /* ---- state ---- */
  var view = { ox: 4930, oy: 4930, span: 141 };
  var selected = null;
  var sharePlotOpen = -1;
  var busy = false;
  var presenceId = "v" + Math.random().toString(36).slice(2, 10);
  var presenceTimer = null;
  var visitors = [];

  function honestySuffix() {
    return "unlock states computed from block height · claims indexed from inscriptions — "
      + idx.claimedCount.toLocaleString() + " plots indexed";
  }
  function pendingTotal() {
    var t = 0;
    idx.pending.forEach(function (list) { t += list.length; });
    return t;
  }
  function renderStatus() {
    var el = $("ka-status");
    if (!el) return;
    if (idx.ready) {
      var partial = idx.scanned < idx.total;
      el.textContent = "KATLAS · chain height " + idx.height.toLocaleString()
        + " · unlocked " + unlockedCountAt(idx.height).toLocaleString()
        + " / 100,000,000 plots · claimed " + idx.claimedCount.toLocaleString()
        + " · builds " + idx.buildCount
        + " · characters " + (idx.charCount || 0).toLocaleString()
        + (pendingCharTotal() ? " · " + pendingCharTotal()
          + " character claims pending confirmation" : "")
        + (pendingTotal() ? " · " + pendingTotal() + " claims pending confirmation" : "")
        + (idx.rejectedCount ? " · " + idx.rejectedCount
          + " invalid claims rejected (plot locked at claim height)" : "")
        + " · " + honestySuffix()
        + " · inscriptions scanned " + idx.scanned.toLocaleString()
        + " of " + idx.total.toLocaleString()
        + " · through block " + idx.height.toLocaleString()
        + (partial ? " · COVERAGE PARTIAL — plots beyond coverage are not yet indexed" : "")
        + (idx.contentFailed ? " · " + idx.contentFailed
          + " inscription contents unreadable — any claims in them are not yet indexed" : "")
        + (idx.stale ? " · STALE — last good scan kept; rescan failed: " + idx.error : "")
        + (idx.scanning ? " · rescanning…" : "")
        + " · testnet, no value";
    } else if (idx.scanning) {
      el.textContent = "KATLAS indexing — scanning inscriptions from the gateway…";
    } else {
      el.textContent = "KATLAS index unavailable — " + (idx.error || "not loaded yet")
        + ". Nothing is invented; press Refresh to retry.";
    }
  }

  /* ---- map ---- */
  function cellColor(n) {
    var entry = idx.registry.get(n);
    if (entry) {
      var me = account();
      return (me && liveOwner(entry) === me) ? COL.mine : COL.claimed;
    }
    if (idx.pending && idx.pending.has(n)) return COL.pending;
    if (idx.height !== null && rankOf(n) < unlockedCountAt(idx.height)) {
      return COL.open;
    }
    return COL.locked;
  }
  /* ---- map state language (2026-12-26 legibility pass) ----
   * One mapping, used by the map, the district mosaics and
   * the legend: colour is NEVER the only signal — pending
   * carries diagonal stripes, locked a faint hatch, claimed
   * a darker edge, yours is gold. Patterns are pre-rendered
   * tiles (one canvas pass, no per-cell DOM). */
  function cellState(n) {
    var entry = idx.registry.get(n);
    if (entry) {
      var me = account();
      return (me && liveOwner(entry) === me) ? "mine" : "claimed";
    }
    if (idx.pending && idx.pending.has(n)) return "pending";
    if (idx.height !== null && rankOf(n) < unlockedCountAt(idx.height)) {
      return "available";
    }
    return "locked";
  }
  var STATE_STYLE = {
    mine: { fill: "#f4c542", edge: "#8a6d1f", pattern: "none" },
    claimed: { fill: "#e10618", edge: "#6e0810", pattern: "edge" },
    available: { fill: "#2ee66b", edge: null, pattern: "none" },
    pending: { fill: "#ff8c1a", edge: null, pattern: "stripes" },
    locked: { fill: "#232c3d", edge: null, pattern: "hatch" }
  };
  var STATE_STYLE_DIM = {
    mine: { fill: "#f4c542", edge: "#8a6d1f", pattern: "none" },
    claimed: { fill: "#33141a", edge: null, pattern: "none" },
    available: { fill: "#2ee66b", edge: null, pattern: "none" },
    pending: { fill: "#33200c", edge: null, pattern: "none" },
    locked: { fill: "#12151d", edge: null, pattern: "none" }
  };
  function stateStyle(state, dim) {
    var t = dim ? STATE_STYLE_DIM : STATE_STYLE;
    return t[state] || STATE_STYLE.locked;
  }
  var availOnly = false;
  var patternCache = {};
  function patternTile(kind) {
    if (patternCache[kind]) return patternCache[kind];
    var t = document.createElement("canvas");
    t.width = 8; t.height = 8;
    var c = t.getContext && t.getContext("2d");
    if (!c) return null;
    if (kind === "stripes") {
      c.fillStyle = "#ff8c1a"; c.fillRect(0, 0, 8, 8);
      c.strokeStyle = "#a34d00"; c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(-2, 10); c.lineTo(10, -2);
      c.moveTo(-2, 2); c.lineTo(2, -2);
      c.moveTo(6, 10); c.lineTo(10, 6);
      c.stroke();
    } else { /* hatch */
      c.fillStyle = "#232c3d"; c.fillRect(0, 0, 8, 8);
      c.strokeStyle = "rgba(174,189,212,0.34)"; c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, 8); c.lineTo(8, 0);
      c.moveTo(0, 0); c.lineTo(0.7, 0); c.moveTo(8, 7.3); c.lineTo(8, 8);
      c.stroke();
    }
    patternCache[kind] = t;
    return t;
  }
  function paintCell(ctx, n, px, py, sz) {
    var st = cellState(n);
    var style = stateStyle(st, availOnly);
    if (style.pattern === "stripes" || style.pattern === "hatch") {
      var tile = patternTile(style.pattern);
      var pat = tile && ctx.createPattern ? ctx.createPattern(tile, "repeat") : null;
      ctx.fillStyle = pat || style.fill;
    } else {
      ctx.fillStyle = style.fill;
    }
    ctx.fillRect(px, py, sz, sz);
    if (style.edge && sz >= 4) {
      ctx.strokeStyle = style.edge;
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, sz - 1, sz - 1);
    }
    return st;
  }
  /* The next ring that has NOT started unlocking yet: its
   * first unlock height + blocks remaining. Ring r spans
   * ranks [(100+2(r-1))^2, (100+2r)^2); genesis = ring 0. */
  function ringStartHeight(r) {
    if (r <= 0) return LAUNCH;
    var prevArea = Math.pow(100 + 2 * (r - 1), 2);
    return LAUNCH + Math.floor((prevArea - GENESIS_COUNT) / PER_BLOCK) + 1;
  }
  function ringOfRank(rank) {
    if (rank < GENESIS_COUNT) return 0;
    var r = Math.ceil((Math.sqrt(rank + 1) - 100) / 2);
    return Math.max(1, r);
  }
  function nextRingInfo(height) {
    if (!Number.isInteger(height)) return null;
    var unlocked = unlockedCountAt(height);
    if (unlocked >= CAP) return null;
    var r = ringOfRank(unlocked);
    if (ringStartHeight(r) <= height) r += 1;
    var h = ringStartHeight(r);
    return { ring: r, height: h, blocksAway: h - height };
  }
  function legendCounts() {
    var h = idx.height;
    var unlocked = h === null ? 0 : unlockedCountAt(h);
    var claimed = idx.claimedCount || 0;
    var pendingTotal = 0, pendingUnlocked = 0;
    if (idx.pending) {
      idx.pending.forEach(function (list, n) {
        pendingTotal += list.length;
        if (!idx.registry.has(n) && h !== null
            && rankOf(n) < unlocked) pendingUnlocked++;
      });
    }
    var available = Math.max(0, unlocked - claimed - pendingUnlocked);
    return { height: h, claimed: claimed, available: available,
      pending: pendingTotal, locked: Math.max(0, CAP - unlocked),
      unlocked: unlocked, next: nextRingInfo(h) };
  }
  var legendTextCache = "";
  function renderLegend() {
    var box = $("ka-legend-counts");
    if (!box) return;
    var c = legendCounts();
    var text;
    if (!idx.ready || c.height === null) {
      text = "Index not loaded yet — counts unknown until the scan finishes.";
    } else {
      text = "Claimed " + c.claimed.toLocaleString()
        + " · Available " + c.available.toLocaleString()
        + " · Pending " + c.pending.toLocaleString()
        + " · Locked " + c.locked.toLocaleString()
        + (c.next ? " · Next unlock: ring " + c.next.ring
          + " from block " + c.next.height.toLocaleString()
          + " (~" + c.next.blocksAway.toLocaleString() + " blocks away)"
          : " · All plots unlocked");
    }
    if (text !== legendTextCache) {
      legendTextCache = text;
      box.textContent = text;
    }
  }
  function drawMap() {
    var cv = $("ka-map");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    if (!ctx) return;
    var W = cv.width, H = cv.height;
    var s = view.span, cell = W / s;
    ctx.fillStyle = "#0b0b0e";
    ctx.fillRect(0, 0, W, H);
    var step = s > 320 ? Math.ceil(s / 320) : 1;
    var frontier = nextRingInfo(idx.height);
    var frCells = [];
    for (var gy = view.oy; gy < view.oy + s; gy += step) {
      if (gy < 0 || gy >= GRID) continue;
      for (var gx = view.ox; gx < view.ox + s; gx += step) {
        if (gx < 0 || gx >= GRID) continue;
        var n = gy * GRID + gx;
        var px = (gx - view.ox) * cell, py = (gy - view.oy) * cell;
        var sz = Math.max(1, cell * step - (cell * step >= 4 ? 1 : 0));
        paintCell(ctx, n, px, py, sz);
        if (frontier && idx.height !== null
            && ringOf(gx, gy) === frontier.ring
            && !idx.registry.has(n)
            && rankOf(n) >= unlockedCountAt(idx.height)) {
          frCells.push([px, py, Math.max(sz, cell * step)]);
        }
      }
    }
    if (frCells.length && cell * step >= 2) {
      ctx.strokeStyle = "#eaffea";
      ctx.lineWidth = 2;
    }
    if (frCells.length && cell * step >= 2) {
      var fx0 = Infinity, fy0 = Infinity;
      frCells.forEach(function (fc) {
        ctx.strokeRect(fc[0] - 1, fc[1] - 1, fc[2] + 2, fc[2] + 2);
        if (fc[0] < fx0) fx0 = fc[0];
        if (fc[1] < fy0) fy0 = fc[1];
      });
      var flabel = "Unlocks from block " + frontier.height.toLocaleString();
      ctx.font = "bold 13px sans-serif";
      var tw = ctx.measureText ? ctx.measureText(flabel).width : flabel.length * 8;
      var lx = Math.max(2, Math.min(W - tw - 10, fx0));
      var ly = Math.max(2, fy0 - 20);
      ctx.fillStyle = "rgba(6,10,6,0.88)";
      ctx.fillRect(lx - 3, ly - 3, tw + 8, 19);
      ctx.fillStyle = "#eaffea";
      ctx.fillText(flabel, lx + 1, ly + 11);
    }
    renderLegend();
    if (selected) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect((selected.x - view.ox) * cell - 1,
        (selected.y - view.oy) * cell - 1, cell + 2, cell + 2);
    }
    var lbl = $("ka-map-label");
    if (lbl) {
      lbl.textContent = "Map: plots X " + Math.max(0, view.ox) + "–"
        + Math.min(GRID - 1, view.ox + s - 1) + ", Y " + Math.max(0, view.oy)
        + "–" + Math.min(GRID - 1, view.oy + s - 1)
        + " · gold = yours, red = claimed, bright green = available, orange stripes = claim pending, blue-grey hatch = locked"
        + (idx.ready ? " · " + honestySuffix()
          + (idx.stale ? " · STALE — rescan failed (" + idx.error
            + "); showing last good scan" : "")
          : " · indexing — states unknown until the first scan finishes");
    }
  }
  function setView(ox, oy, span) {
    /* Span capped at 180: at the 720px canvas that keeps a
     * plot cell >= 4px, so the state colours + patterns stay
     * readable at arm's length on a phone (legibility pass). */
    view.span = Math.max(10, Math.min(180, Math.round(span)));
    view.ox = Math.max(-view.span + 1, Math.min(GRID - 1, Math.round(ox)));
    view.oy = Math.max(-view.span + 1, Math.min(GRID - 1, Math.round(oy)));
    drawMap();
    renderBrowse();
  }
  function centerOn(x, y, span) {
    var s = span || view.span;
    setView(x - Math.floor(s / 2), y - Math.floor(s / 2), s);
  }
  function mapEventCell(ev) {
    var cv = $("ka-map");
    var r = cv.getBoundingClientRect();
    var sx = (ev.clientX - r.left) / r.width, sy = (ev.clientY - r.top) / r.height;
    var gx = Math.floor(view.ox + sx * view.span);
    var gy = Math.floor(view.oy + sy * view.span);
    if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) return null;
    return gy * GRID + gx;
  }
  function statusText(v) {
    if (!v) return "unknown";
    if (v.status === "claimed") return "claimed";
    if (v.status === "pending") return "claim pending — unconfirmed, not claimed yet";
    if (v.status === "available") return "unlocked — unclaimed";
    if (v.status === "locked") return "locked (unlocks at height "
      + v.unlockHeight.toLocaleString() + ")";
    return v.status;
  }
  function wireMap() {
    var cv = $("ka-map");
    if (!cv) return;
    var drag = null;
    cv.addEventListener("pointerdown", function (ev) {
      drag = { x: ev.clientX, y: ev.clientY, ox: view.ox, oy: view.oy, moved: false };
      if (cv.setPointerCapture) cv.setPointerCapture(ev.pointerId);
    });
    cv.addEventListener("pointermove", function (ev) {
      if (!drag) {
        var hn = mapEventCell(ev), hov = $("ka-hover");
        if (hov) {
          if (hn === null) hov.textContent = "Hover the map for coordinates.";
          else {
            var hv = plotView(hn), hc = coordsOf(hn);
            hov.textContent = "X " + hc.x.toLocaleString() + " · Y "
              + hc.y.toLocaleString() + " · Plot " + hn.toLocaleString()
              + " · " + statusText(hv)
              + (hv && hv.owner ? " · owner " + hv.owner : "");
          }
        }
        return;
      }
      var r = cv.getBoundingClientRect();
      var dx = Math.round((ev.clientX - drag.x) / r.width * view.span);
      var dy = Math.round((ev.clientY - drag.y) / r.height * view.span);
      if (Math.abs(ev.clientX - drag.x) + Math.abs(ev.clientY - drag.y) > 6) drag.moved = true;
      view.ox = Math.max(-view.span + 1, Math.min(GRID - 1, drag.ox - dx));
      view.oy = Math.max(-view.span + 1, Math.min(GRID - 1, drag.oy - dy));
      drawMap();
    });
    cv.addEventListener("pointerup", function (ev) {
      var wasDrag = drag && drag.moved;
      drag = null;
      if (wasDrag) { renderBrowse(); return; }
      var n = mapEventCell(ev);
      if (n !== null) selectPlot(n);
    });
    var zoom = function (f) {
      var cx = view.ox + view.span / 2, cy = view.oy + view.span / 2;
      var s = Math.max(10, Math.min(180, Math.round(view.span * f)));
      setView(cx - s / 2, cy - s / 2, s);
    };
    $("ka-zoom-in").addEventListener("click", function () { zoom(0.6); out("Zoomed in — map shows " + view.span + " plots across."); });
    $("ka-zoom-out").addEventListener("click", function () { zoom(1.7); out("Zoomed out — map shows " + view.span + " plots across."); });
    var stepPan = Math.max(1, Math.round(view.span / 4));
    function pan(dx, dy, label) {
      setView(view.ox + dx * Math.max(1, Math.round(view.span / 4)),
        view.oy + dy * Math.max(1, Math.round(view.span / 4)), view.span);
      out(label + " — map now at X " + view.ox + ", Y " + view.oy + ".");
    }
    void stepPan;
    $("ka-pan-w").addEventListener("click", function () { pan(-1, 0, "Panned west"); });
    $("ka-pan-e").addEventListener("click", function () { pan(1, 0, "Panned east"); });
    $("ka-pan-n").addEventListener("click", function () { pan(0, -1, "Panned north"); });
    $("ka-pan-s").addEventListener("click", function () { pan(0, 1, "Panned south"); });
    $("ka-goto-genesis").addEventListener("click", function () {
      setView(4930, 4930, 141);
      out("Centered on the genesis district window (plots X 4930–5070, Y 4930–5070).");
    });
    $("ka-goto-plot").addEventListener("click", function () {
      var v = Number(($("ka-plot-input") || {}).value);
      if (!Number.isInteger(v) || v < 0 || v >= CAP) {
        out("Enter a plot number 0 – 99,999,999 first. Nothing moved.");
        return;
      }
      var c = coordsOf(v);
      centerOn(c.x, c.y, Math.min(view.span, 141));
      selectPlot(v);
    });
    $("ka-refresh").addEventListener("click", function () {
      out("Refreshing KATLAS — rescanning inscriptions (only new ones are fetched)…");
      scanIndex().then(loadMarkets).then(function () {
        out(idx.ready
          ? "KATLAS refreshed. " + honestySuffix() + " at height "
            + idx.height.toLocaleString() + "."
          : "KATLAS refresh failed: " + (idx.error || "unknown")
            + " — showing last good data if any.");
      });
    });
  }

  /* ---- plot panel + claim ---- */
  function selectPlot(n) {
    selected = plotView(n);
    drawMap();
    renderPlotPanel();
    if (!selected) { out("Plot " + n + " is out of range. Nothing selected."); return selected; }
    out("Plot " + selected.plot.toLocaleString() + " — "
      + selected.status.toUpperCase() + " · X " + selected.x + ", Y " + selected.y
      + " · " + selected.district + " · ring " + selected.ring
      + (selected.owner ? " · owner " + selected.owner : "")
      + (selected.status === "locked" ? " · unlocks at height "
        + selected.unlockHeight.toLocaleString() : ""));
    return selected;
  }
  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text !== undefined) d.textContent = text;
    return d;
  }
  /* ---- plot sharing (2026-12-27): short link + QR + share sheet.
   * The short link lives on the portal's own domain:
   *   https://8ie8ieengine.xyz/p/?<plot>
   * website/p/index.html routes it to #katlas/plot/<plot> — the
   * exact view this panel shows. The QR encoder is the one the
   * portal already ships for domain sharing and wallet Receive
   * (window.__katQr, qrcode-generator 1.4.4) — reused here, so
   * this feature adds no encoder weight to the page. */
  function plotShortUrl(n) {
    var o = (typeof location !== "undefined" && location.origin
      && location.origin !== "null") ? location.origin
      : "https://8ie8ieengine.xyz";
    return o + "/p/?" + n;
  }
  function drawPlotShareQr(box, text) {
    box.textContent = "";
    var Q = typeof window !== "undefined" ? window.__katQr : null;
    if (!Q) {
      box.textContent = "QR unavailable on this device — copy the short link above instead.";
      return;
    }
    try {
      var qr = Q(0, "M"); qr.addData(text); qr.make();
      var n = qr.getModuleCount(), cv = document.createElement("canvas");
      cv.width = cv.height = (n + 8) * 6;
      cv.setAttribute("role", "img");
      cv.setAttribute("aria-label", "QR code for " + text);
      var ctx = cv.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = "#000";
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++)
        if (qr.isDark(r, c)) ctx.fillRect((c + 4) * 6, (r + 4) * 6, 6, 6);
      box.appendChild(cv);
    } catch (e) {
      box.textContent = "QR unavailable on this device — copy the short link above instead.";
    }
  }
  function renderShareCard(panel, s) {
    var card = el("div", "ka-share-card");
    card.id = "ka-share-card";
    var url = plotShortUrl(s.plot);
    card.appendChild(el("div", "ka-card-name",
      "Share Plot " + s.plot.toLocaleString()));
    card.appendChild(el("div", "ka-card-sub",
      "Short link — one neat line on 8ie8ieengine.xyz. It opens this exact plot."));
    var linkBox = el("div", "ka-share-link", url);
    linkBox.id = "ka-share-link";
    card.appendChild(linkBox);
    var qrBox = el("div", "ka-share-qr");
    qrBox.id = "ka-share-qr";
    card.appendChild(qrBox);
    drawPlotShareQr(qrBox, url);
    var status = el("div", "ka-share-status");
    status.id = "ka-share-status";
    status.setAttribute("aria-live", "polite");
    status.textContent = "Scan the QR with a phone camera, or copy the link.";
    var row = el("div", "ka-row");
    var copyBtn = document.createElement("button");
    copyBtn.type = "button"; copyBtn.className = "btn hot";
    copyBtn.id = "ka-share-copy";
    copyBtn.textContent = "Copy link";
    copyBtn.addEventListener("click", function () {
      var done = function (ok) {
        if (ok) {
          copyBtn.textContent = "Copied ✓";
          status.textContent = "Copied — the short link for Plot "
            + s.plot.toLocaleString()
            + " is on your clipboard, ready to paste anywhere.";
          setTimeout(function () { copyBtn.textContent = "Copy link"; }, 2400);
        } else {
          status.textContent = "Copy did not work on this device — long-press the link above and copy it by hand. Nothing else changed.";
        }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { done(true); },
          function () { done(false); });
      } else {
        try {
          var ta = document.createElement("textarea");
          ta.value = url; document.body.appendChild(ta); ta.select();
          var okCopy = document.execCommand
            && document.execCommand("copy");
          if (ta.remove) ta.remove();
          done(!!okCopy);
        } catch (e) { done(false); }
      }
    });
    row.appendChild(copyBtn);
    if (typeof navigator !== "undefined" && navigator.share) {
      var shBtn = document.createElement("button");
      shBtn.type = "button"; shBtn.className = "btn";
      shBtn.id = "ka-share-native";
      shBtn.textContent = "Share…";
      shBtn.addEventListener("click", function () {
        navigator.share({
          title: "KATLAS Plot " + s.plot.toLocaleString(),
          text: "KATLAS Plot " + s.plot.toLocaleString()
            + " (X " + s.x + ", Y " + s.y + ") on the KAT testnet — no value.",
          url: url
        }).then(function () {
          status.textContent = "Share sheet finished — Plot "
            + s.plot.toLocaleString() + " link sent your way.";
        }, function () {
          status.textContent = "Share cancelled — nothing was sent. The link and QR above still work.";
        });
      });
      row.appendChild(shBtn);
    }
    var closeBtn = document.createElement("button");
    closeBtn.type = "button"; closeBtn.className = "btn";
    closeBtn.textContent = "Close share card";
    closeBtn.addEventListener("click", function () {
      sharePlotOpen = -1; renderPlotPanel();
      out("Share card closed. Plot " + s.plot.toLocaleString()
        + " is still selected.");
    });
    row.appendChild(closeBtn);
    card.appendChild(row);
    card.appendChild(status);
    panel.appendChild(card);
  }
  function renderPlotPanel() {
    var panel = $("ka-plot");
    if (!panel) return;
    panel.textContent = "";
    if (!selected) {
      panel.textContent = "Tap a plot on the map (or enter its number) to see its status.";
      return;
    }
    var s = selected, me = account();
    panel.appendChild(el("div", null,
      "Plot " + s.plot.toLocaleString() + " · X " + s.x + " · Y " + s.y
      + " · " + s.district + " · ring " + s.ring));
    panel.appendChild(el("div", null,
      "Status: " + s.status.toUpperCase()
      + (s.status === "locked" ? " (unlocks at chain height "
        + s.unlockHeight.toLocaleString() + ")" : "")
      + (s.status === "available" ? " (unlocked, unclaimed)" : "")));
    if (s.owner) {
      panel.appendChild(el("div", null,
        "Owner: " + s.owner + (me && s.owner === me ? " (you)" : "")));
    }
    if (s.claimInscriptionId) {
      var line = el("div");
      line.appendChild(document.createTextNode(
        "Claim inscription: #" + s.claimNumber + " · "));
      var a = document.createElement("a");
      a.href = (gw() || "") + "/inscription/" + encodeURIComponent(s.claimInscriptionId);
      a.target = "_blank"; a.rel = "noopener";
      a.textContent = s.claimInscriptionId;
      line.appendChild(a);
      panel.appendChild(line);
    }
    if (s.status === "pending" && s.pendingInscriptionId) {
      var pline = el("div");
      pline.appendChild(document.createTextNode(
        "Pending claim inscription: "));
      var pa = document.createElement("a");
      pa.href = (gw() || "") + "/inscription/" + encodeURIComponent(s.pendingInscriptionId);
      pa.target = "_blank"; pa.rel = "noopener";
      pa.textContent = s.pendingInscriptionId;
      pline.appendChild(pa);
      pline.appendChild(document.createTextNode(
        " · by " + (s.pendingOwner || "unknown")
        + " — UNCONFIRMED (mempool). The plot is not claimed until it confirms"
        + " in a block where the plot is unlocked."));
      panel.appendChild(pline);
    }
    panel.appendChild(el("div", null,
      s.build ? "Build: v" + s.build.version + " · " + s.build.blocks + " blocks"
        : "Build: none yet"));
    /* Owner's claimed character (city avatar) as a portrait. */
    if (s.owner) {
      var ownerChar = idx.charByOwner.get(s.owner);
      if (ownerChar) {
        var ocLine = el("div", "ka-row");
        var ocCv = document.createElement("canvas");
        ocCv.width = 72; ocCv.height = 90;
        ocCv.style.cssText = "border:1px solid var(--line,#333);border-radius:8px;flex:none";
        drawCharPortrait(ocCv, ownerChar.spec);
        ocLine.appendChild(ocCv);
        var ocTxt = el("div", null, "Owner's character (city avatar): "
          + charSummary(ownerChar.spec)
          + " · claim inscription #" + ownerChar.canonical.inscription.number
          + (me && s.owner === me ? " — yours" : ""));
        ocLine.appendChild(ocTxt);
        var ocBtn = document.createElement("button");
        ocBtn.type = "button"; ocBtn.className = "btn";
        ocBtn.textContent = "Load in generator";
        (function (specCopy) {
          ocBtn.addEventListener("click", function () {
            noteCharReturn();
            showKaView("citizens");
            charLoadSpec(specCopy);
            var sec = $("ka-char-sec");
            if (sec && sec.scrollIntoView) sec.scrollIntoView();
          });
        })(ownerChar.spec);
        ocLine.appendChild(ocBtn);
        panel.appendChild(ocLine);
      }
    }
    var listing = listingFor(s);
    if (listing) {
      panel.appendChild(el("div", null,
        "Listed on the marketplace: " + fmtKat(listing.priceSat)
        + " (testnet, no value)"));
    }
    if (s.status === "claimed" && s.owner) {
      renderVisiting(panel, s, me);
    }
    var row = el("div", "ka-row");
    var rec = forgeRecovery();
    if (s.status === "available") {
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn hot";
      b.textContent = rec ? "RETRY REVEAL ONLY — finish funded claim"
        : "Claim this Plot — 1 KAT + inscription/network";
      b.addEventListener("click", claimSelected);
      row.appendChild(b);
    } else if (s.status === "locked") {
      var lb = document.createElement("button");
      lb.type = "button"; lb.className = "btn"; lb.disabled = true;
      lb.textContent = "Claim unavailable — locked until height "
        + s.unlockHeight.toLocaleString();
      row.appendChild(lb);
    } else if (s.status === "pending") {
      var pb = document.createElement("button");
      pb.type = "button"; pb.className = "btn"; pb.disabled = true;
      pb.textContent = "Claim unavailable — a claim is pending confirmation";
      row.appendChild(pb);
    } else if (s.status === "claimed") {
      var v = document.createElement("button");
      v.type = "button"; v.className = "btn hot";
      v.textContent = "View in 3D";
      v.addEventListener("click", function () { openViewer(s.plot); });
      row.appendChild(v);
      if (me && s.owner === me) {
        var e = document.createElement("button");
        e.type = "button"; e.className = "btn";
        e.textContent = rec ? "RETRY REVEAL ONLY — finish funded publish" : "Build on my plot";
        e.addEventListener("click", function () {
          if (forgeRecovery()) { retryRevealOnly("build"); return; }
          openEditor(s.plot);
        });
        row.appendChild(e);
        if (s.claimInscriptionId && !listing) {
          var lf = document.createElement("button");
          lf.type = "button"; lf.className = "btn";
          lf.textContent = "List for sale";
          lf.addEventListener("click", function () {
            out("List Plot " + s.x.toLocaleString() + ", " + s.y.toLocaleString()
              + " for sale — the Marketplace list form opens prefilled with its claim inscription. "
              + PLOT_SALE_WARNING
              + " Nothing is listed until you set a price and sign there.");
            gotoMarketList(s.claimInscriptionId,
              "List form prefilled with the claim inscription for Plot "
              + s.x.toLocaleString() + ", " + s.y.toLocaleString()
              + " (" + s.claimInscriptionId + "). Set your price and tap List — nothing is listed yet. "
              + PLOT_SALE_WARNING);
          });
          row.appendChild(lf);
        }
      }
    }
    var shareBtn = document.createElement("button");
    shareBtn.type = "button"; shareBtn.className = "btn";
    shareBtn.id = "ka-share-btn";
    shareBtn.textContent = sharePlotOpen === s.plot
      ? "Hide share card" : "Share this plot";
    shareBtn.addEventListener("click", function () {
      if (sharePlotOpen === s.plot) {
        sharePlotOpen = -1; renderPlotPanel();
        out("Share card hidden. Plot " + s.plot.toLocaleString()
          + " is still selected.");
      } else {
        sharePlotOpen = s.plot; renderPlotPanel();
        out("Share card open for Plot " + s.plot.toLocaleString()
          + " — short link " + plotShortUrl(s.plot)
          + " and its QR code are in the panel. Scan it or copy the link.");
        var cardEl = $("ka-share-card");
        if (cardEl && cardEl.scrollIntoView) {
          cardEl.scrollIntoView({ block: "nearest" });
        }
      }
    });
    row.appendChild(shareBtn);
    panel.appendChild(row);
    if (sharePlotOpen === s.plot) renderShareCard(panel, s);
    if (me && s.owner === me && s.status === "claimed" && s.build) {
      panel.appendChild(el("div", null,
        "Buildings on this plot: v" + s.build.version + " · " + s.build.blocks
        + " blocks. Everything built here goes with the plot if you sell or transfer it — the buyer gets the land and the buildings, and can keep building on top."));
    }
  }
  function refreshAfterForge() {
    return scanIndex().then(loadMarkets);
  }
  function forgeRun(payloadObj, extraFeeSat, title, doneMsg, sink) {
    var say = typeof sink === "function" ? sink : out;
    var payload = JSON.stringify(payloadObj);
    var bytes = new TextEncoder().encode(payload);
    if (bytes.length > MAX_BYTES) {
      say("Payload is " + bytes.length.toLocaleString() + " bytes — over the 65,000-byte cap. Nothing signed or charged.");
      return Promise.resolve(null);
    }
    busy = true;
    say("Preparing " + title + " via FORGE — the wallet asks for both approvals back-to-back (approval 1 of 2, then approval 2 of 2). After that everything is automatic: no more prompts after the wait, and the progress card stays on screen until it confirms.");
    return window.__katForge.prepare({
      kind: "inscribe-text", contentType: "application/json",
      payloadBytes: bytes, extraServiceFeeSat: extraFeeSat, title: title
    }).then(function () {
      var mirror = setInterval(function () {
        try {
          var st = window.__katForge.state();
          if (st && st.lines) say([title + " — FORGE stage " + st.stage].concat(st.lines));
        } catch (e) { /* noop */ }
      }, 1200);
      return window.__katForge.signAndBroadcast().then(function (st) {
        clearInterval(mirror); busy = false;
        var stage = st && st.stage ? st.stage : "UNKNOWN";
        say([title + " — FORGE stage " + stage].concat((st && st.lines) || [])
          .concat(stage === "INSCRIBED_CONFIRMED" ? [doneMsg]
            : ["Not confirmed yet — if the commit is funded, the button becomes RETRY REVEAL ONLY. Do NOT start a fresh one (double charge)."]));
        if (stage === "INSCRIBED_CONFIRMED") {
          setTimeout(function () {
            refreshAfterForge().then(function () {
              if (selected) { selected = plotView(selected.plot); renderPlotPanel(); }
            });
          }, 1500);
        }
        renderPlotPanel();
        return st;
      }, function (e) { clearInterval(mirror); busy = false; throw e; });
    }).catch(function (e) {
      busy = false;
      say(title + " FAILED: " + ((e && e.code) || (e && e.message) || "UNKNOWN")
        + " — if a commit was funded, use RETRY REVEAL ONLY; nothing new was charged by this failure.");
      renderPlotPanel();
      return null;
    });
  }
  function retryRevealOnly(kind, sink) {
    var say = typeof sink === "function" ? sink : out;
    if (busy) { say("FORGE already working — wait for the wallet prompt. Nothing new sent."); return; }
    if (!window.__katForge || !window.__katForge.signAndBroadcast) {
      say("FORGE signing unavailable in this build — nothing sent."); return;
    }
    busy = true;
    say("RETRY REVEAL ONLY — finishing the already-funded " + kind + ". Tiny network fee only; no new protocol/size fee.");
    window.__katForge.signAndBroadcast().then(function (st) {
      busy = false;
      var stage = st && st.stage ? st.stage : "UNKNOWN";
      say(["Retry reveal — FORGE stage " + stage].concat((st && st.lines) || []));
      if (stage === "INSCRIBED_CONFIRMED") {
        setTimeout(function () {
          refreshAfterForge().then(function () {
            if (selected) { selected = plotView(selected.plot); renderPlotPanel(); }
          });
        }, 1500);
      }
      renderPlotPanel();
    }, function (e) {
      busy = false;
      say("RETRY REVEAL FAILED: " + ((e && e.code) || (e && e.message) || "UNKNOWN") + " — commit stays funded; press RETRY REVEAL ONLY again.");
    });
  }
  function waitForClaimIndexed(n, tries) {
    var v = plotView(n);
    if (v && v.status === "claimed") {
      selected = v; drawMap(); renderPlotPanel(); renderBrowse();
      out("Plot " + n.toLocaleString() + " is CLAIMED in the local index — owner "
        + v.owner + " · claim inscription " + v.claimInscriptionId + ".");
      return Promise.resolve(v);
    }
    if (tries <= 0) {
      out("Reveal confirmed; the local index has not picked the claim up yet — press Refresh in a few seconds. Nothing to re-sign.");
      return Promise.resolve(v);
    }
    return new Promise(function (res) { setTimeout(res, 15000); })
      .then(function () { return scanIndex(); })
      .then(function () { return waitForClaimIndexed(n, tries - 1); });
  }
  function claimSelected() {
    if (forgeRecovery()) { retryRevealOnly("claim"); return; }
    if (busy) { out("Claim already working — wait for the FORGE stage. Nothing new sent."); return; }
    if (!selected) { out("Select a plot on the map first. Nothing claimed."); return; }
    var a = account();
    if (!a || !/^tkat1p[ac-hj-np-z02-9]{58}$/.test(a)) {
      out("WALLET NOT CONNECTED — connect/unlock a tkat1p testnet wallet, then press Claim again. Nothing sent.");
      try { if (window.__katWallet && window.__katWallet.openModal) window.__katWallet.openModal(); } catch (e) { /* noop */ }
      return;
    }
    if (!window.__katForge || !window.__katForge.prepare || !window.__katForge.signAndBroadcast) {
      out("FORGE signing unavailable in this build — nothing claimed."); return;
    }
    var n = selected.plot;
    out("Re-checking plot " + n.toLocaleString() + " — fresh inscription scan before signing…");
    scanIndex().then(function () {
      var d = plotView(n);
      if (!d || d.status !== "available") {
        out("Claim stopped — plot " + n + " is "
          + (d ? d.status.toUpperCase() : "UNKNOWN")
          + " on fresh local index check"
          + (d && d.status === "locked" ? " (unlocks at height "
            + d.unlockHeight.toLocaleString() + ")" : "")
          + (d && d.owner ? " · owner " + d.owner : "")
          + ". Nothing signed. Availability is never invented.");
        if (d) { selected = d; drawMap(); renderPlotPanel(); }
        return;
      }
      selected = d; drawMap(); renderPlotPanel();
      var payload = JSON.stringify({ p: "katlas", op: "claim", plot: n });
      var bytes = new TextEncoder().encode(payload).length;
      var sizeKat = (bytes * 0.00005).toFixed(5);
      if (!window.confirm("Claim KATLAS Plot " + n.toLocaleString() + " (X " + d.x + ", Y " + d.y + ") on KAT TESTNET?\n"
        + "Protocol fee: 1 KAT to the FORGE fee address\n"
        + "Inscription size fee: ~" + sizeKat + " KAT (0.05 KAT/KB, " + bytes + " bytes)\n"
        + "Plus network fee. First confirmed claim wins. Testnet, no value.\n"
        + "Both wallet approvals happen back-to-back up front (1 of 2, then 2 of 2) — after that the rest is automatic and the progress card stays on screen until it confirms.")) {
        out("Claim cancelled — nothing signed or broadcast.");
        return;
      }
      forgeRun({ p: "katlas", op: "claim", plot: n }, FEE_SAT,
        "Claim KATLAS Plot " + n.toLocaleString(),
        "Plot claimed — re-indexing so the map shows it as yours.")
        .then(function (st) {
          if (st && st.stage === "INSCRIBED_CONFIRMED") {
            return waitForClaimIndexed(n, 10);
          }
        });
    });
  }

  /* ---- beginner guided claim: "Claim a Plot" (DeWayn
   * 2026-12-26). The map flow above stays exactly as it is;
   * this is a second, simpler door into the same claim:
   * step 1 pick a plot (we pick the free plot nearest the
   * city centre, or a short list), step 2 one honest price
   * card before any wallet prompt, step 3 plain-language
   * progress through the same FORGE two-approval signing
   * the map flow uses. No new claim mechanics: the price
   * comes from the FORGE fee estimator FORGE itself will
   * use, the availability check is the same fresh-scan
   * check claimSelected makes, and a funded FORGE recovery
   * session is finished here (the RETRY REVEAL pattern),
   * never restarted or double-charged. Beginner copy only
   * on this path: plain words, no chain jargon. ---- */
  var guide = { step: 1, mode: "pick", pick: null, shown: {},
    notice: "", phase: "", forgeLines: [], result: null,
    failMsg: "", balanceTried: false, feeTried: false };
  var guidePoolCache = { key: "", views: [] };
  function fmtKatExact(sat) {
    var s = (sat / 100000000).toFixed(8).replace(/0+$/, "")
      .replace(/\.$/, ".0");
    return s + " KAT";
  }
  function gBtn(label, cls, fn) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "btn" + (cls ? " " + cls : "");
    b.textContent = label;
    b.addEventListener("click", fn);
    return b;
  }
  /* Free plots (unlocked at the current height, no confirmed
   * claim, no claim in line) sorted nearest-first to the
   * centre of the grid. Drawn ONLY from the local index's
   * validated state — the same registry/pending maps
   * plotView reads. Cached per index snapshot. */
  function guidePool() {
    if (!idx.ready || idx.height === null) return [];
    var key = idx.updatedAt + "|" + idx.height + "|"
      + idx.claimedCount + "|" + pendingTotal();
    if (guidePoolCache.key === key && guidePoolCache.views.length) {
      return guidePoolCache.views;
    }
    var maxRank = unlockedCountAt(idx.height);
    var cand = [];
    for (var k = 0; k <= 500; k++) {
      var minRank = k === 0 ? 0 : (98 + 2 * k) * (98 + 2 * k);
      if (minRank >= maxRank) break;
      var x0 = GLO - k, x1 = GHI + k, y0 = GLO - k, y1 = GHI + k;
      for (var y = y0; y <= y1; y++) {
        for (var x = x0; x <= x1; x++) {
          if (ringOf(x, y) !== k) continue;
          var n = plotNumber(x, y);
          if (rankOf(n) >= maxRank) continue;
          if (idx.registry.has(n)) continue;
          if (idx.pending && idx.pending.has(n)) continue;
          var dx = x - 4999.5, dy = y - 4999.5;
          cand.push({ n: n, d: dx * dx + dy * dy });
        }
      }
    }
    cand.sort(function (a, b) { return (a.d - b.d) || (a.n - b.n); });
    var views = [];
    for (var i = 0; i < cand.length && views.length < 60; i++) {
      var v = plotView(cand[i].n);
      if (v && v.status === "available") views.push(v);
    }
    guidePoolCache = { key: key, views: views };
    return views;
  }
  function guideNextPick() {
    var pool = guidePool();
    if (!pool.length) { guide.pick = null; return null; }
    for (var i = 0; i < pool.length; i++) {
      if (!guide.shown[pool[i].plot]) {
        guide.shown[pool[i].plot] = true;
        guide.pick = pool[i];
        return guide.pick;
      }
    }
    guide.shown = {};
    guide.shown[pool[0].plot] = true;
    guide.pick = pool[0];
    return guide.pick;
  }
  function guideDistanceText(v) {
    if (v.ring === 0) return "Right by the city centre — the Genesis District, where KATLAS began.";
    if (v.ring === 1) return "One ring out from the city centre.";
    return v.ring + " rings out from the city centre.";
  }
  function guideCard(v, withChoose) {
    var card = el("div", "ka-card");
    var cv = document.createElement("canvas");
    cv.width = 144; cv.height = 108; cv.className = "ka-thumb";
    cv.setAttribute("aria-label", "Plot pattern for " + v.x + ", " + v.y);
    card.appendChild(cv);
    drawThumb(cv, v);
    card.appendChild(el("div", "ka-card-name",
      "Plot " + v.x.toLocaleString() + ", " + v.y.toLocaleString()));
    card.appendChild(el("div", "ka-card-dist",
      "#" + v.plot.toLocaleString() + " · " + v.district));
    card.appendChild(el("div", "ka-card-sub", guideDistanceText(v)));
    card.appendChild(el("div", "ka-card-sub",
      "Free to claim — 1 KAT claim fee + small chain fees"));
    if (withChoose) {
      card.appendChild(gBtn("Choose this plot", "hot", function () {
        guideChoose(v.plot);
      }));
    }
    return card;
  }
  function guideChoose(n) {
    var v = plotView(n);
    if (!v) return;
    guide.pick = v;
    guide.shown[n] = true;
    guide.notice = "";
    guide.step = 2;
    guide.balanceTried = false;
    guide.feeTried = false;
    renderGuide();
  }
  function guideEstimate(n) {
    var F = window.__katForge;
    if (!F || !F.fees || !F.fees.estimateInscribe || !F.feeSelection) {
      return null;
    }
    var sel = null;
    try { sel = F.feeSelection(); } catch (e) { sel = null; }
    var rate = sel && typeof sel.rate === "number" && isFinite(sel.rate)
      ? sel.rate : null;
    if (rate === null) return { rate: null };
    var payload = JSON.stringify({ p: "katlas", op: "claim", plot: n });
    var bytes = new TextEncoder().encode(payload).length;
    var est = F.fees.estimateInscribe(bytes, rate);
    return { rate: rate, bytes: bytes, sizeSat: est.serviceFeeSat,
      networkSat: est.networkFeeSat, postageSat: est.postageSat,
      totalSat: FEE_SAT + est.totalSat };
  }
  function guideRefreshFees() {
    try {
      if (window.__katForge && window.__katForge.fees
          && window.__katForge.fees.refreshFeeTiers) {
        var p = window.__katForge.fees.refreshFeeTiers();
        if (p && typeof p.then === "function") {
          return p.then(function () {}, function () {});
        }
      }
    } catch (e) { /* noop */ }
    return Promise.resolve();
  }
  function guideBalanceKat() {
    try {
      var b = window.__katWallet && window.__katWallet.balance
        ? window.__katWallet.balance() : null;
      return (typeof b === "number" && isFinite(b)) ? b : null;
    } catch (e) { return null; }
  }
  function guideRefreshBalance() {
    try {
      if (window.__katWallet && window.__katWallet.refreshBalance) {
        var p = window.__katWallet.refreshBalance();
        if (p && typeof p.then === "function") {
          return p.then(function () {}, function () {});
        }
      }
    } catch (e) { /* noop */ }
    return Promise.resolve();
  }
  function guideConnect() {
    try {
      if (window.__katWallet && window.__katWallet.openModal) {
        window.__katWallet.openModal();
      }
    } catch (e) { /* noop */ }
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      if (account() || tries > 40) {
        clearInterval(iv);
        if (account()) renderGuide();
      }
    }, 1500);
  }
  function guideOpenFaucet() {
    var l = document.getElementById("faucet-link");
    if (l && l.click) { l.click(); return; }
    out("Get testnet KAT: open More (bottom bar) → Testnet Faucet — 10 free test KAT once a day.");
  }
  function openGuide() {
    var sec = $("ka-guide");
    if (sec) {
      sec.hidden = false;
      if (sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
    }
    if (forgeRecovery()) {
      guide.step = 3; guide.phase = "recover"; renderGuide();
      return;
    }
    if (guide.phase === "working1" || guide.phase === "working2"
        || guide.phase === "success" || guide.phase === "pending"
        || guide.phase === "failed") {
      guide.step = 3; renderGuide();
      return;
    }
    guide.step = 1;
    if (!guide.pick) guideNextPick();
    renderGuide();
    if (!idx.ready) {
      scanIndex().then(function () {
        if (!guide.pick) guideNextPick();
        if (guide.step === 1) renderGuide();
      });
    }
  }
  function closeGuide() {
    var sec = $("ka-guide");
    if (sec) sec.hidden = true;
  }
  function renderGuide() {
    var body = $("ka-guide-body");
    if (!body) return;
    body.textContent = "";
    var head = el("div", "ka-row");
    head.appendChild(el("div", "ka-card-name",
      "Claim a Plot — one step at a time"));
    head.appendChild(gBtn("Close", "", closeGuide));
    body.appendChild(head);
    body.appendChild(el("div", "ka-card-dist",
      guide.step === 1 ? "Step 1 of 3 · Pick your plot"
        : guide.step === 2 ? "Step 2 of 3 · Check the price"
        : "Step 3 of 3 · Make it yours"));
    if (guide.notice) {
      body.appendChild(el("div", "ka-guide-note", guide.notice));
    }
    if (guide.step === 1) renderGuidePick(body);
    else if (guide.step === 2) renderGuidePrice(body);
    else renderGuideClaim(body);
  }
  function renderGuidePick(body) {
    var modes = el("div", "ka-row");
    modes.appendChild(gBtn("Pick for me",
      guide.mode === "pick" ? "hot" : "", function () {
        guide.mode = "pick";
        if (!guide.pick) guideNextPick();
        renderGuide();
      }));
    modes.appendChild(gBtn("Choose from a list",
      guide.mode === "list" ? "hot" : "", function () {
        guide.mode = "list";
        renderGuide();
      }));
    modes.appendChild(gBtn("Pick on the map", "", function () {
      closeGuide();
      showKaView("map");
      var m = $("ka-map");
      if (m && m.scrollIntoView) m.scrollIntoView({ block: "start" });
      out("Pick on the map: tap any bright green plot, then tap Claim this Plot. Gold = yours, red = claimed, bright green = available, orange stripes = claim in line, blue-grey hatch = locked.");
    }));
    body.appendChild(modes);
    if (!idx.ready) {
      body.appendChild(el("div", "ka-guide-note",
        "Loading the free plots near the city centre…"));
      return;
    }
    if (guide.mode === "list") {
      var pool = guidePool().slice(0, 12);
      if (!pool.length) {
        body.appendChild(el("div", "ka-guide-note",
          "No free plots near the centre right now. More land unlocks with every new block — try again in a few minutes."));
        return;
      }
      body.appendChild(el("div", null,
        "The free plots closest to the city centre:"));
      var grid = el("div", "ka-cards");
      pool.forEach(function (v) { grid.appendChild(guideCard(v, true)); });
      body.appendChild(grid);
      return;
    }
    var v = guide.pick;
    if (!v) {
      body.appendChild(el("div", "ka-guide-note",
        "No free plots near the centre right now. More land unlocks with every new block — try again in a few minutes, or pick on the map."));
      return;
    }
    body.appendChild(el("div", null, "Here's a free plot picked for you:"));
    var wrap = el("div", "ka-cards");
    wrap.appendChild(guideCard(v, false));
    body.appendChild(wrap);
    var row = el("div", "ka-row");
    row.appendChild(gBtn("Show me another", "", function () {
      guideNextPick();
      renderGuide();
    }));
    row.appendChild(gBtn("This one — continue", "hot", function () {
      guideChoose(v.plot);
    }));
    body.appendChild(row);
  }
  function renderGuidePrice(body) {
    var v = guide.pick;
    if (!v) { guide.step = 1; renderGuide(); return; }
    body.appendChild(el("div", "ka-card-name",
      "Plot " + v.x.toLocaleString() + ", " + v.y.toLocaleString()));
    body.appendChild(el("div", "ka-card-dist",
      "#" + v.plot.toLocaleString() + " · " + v.district + " · "
      + guideDistanceText(v)));
    var backBtn = function () {
      return gBtn("Back", "", function () {
        guide.step = 1; renderGuide();
      });
    };
    var a = account();
    if (!a) {
      body.appendChild(el("div", "ka-guide-note",
        "First, connect your wallet — your plot will live in it, and only your wallet can prove the plot is yours."));
      var rowC = el("div", "ka-row");
      rowC.appendChild(gBtn("Connect wallet", "hot", guideConnect));
      rowC.appendChild(backBtn());
      body.appendChild(rowC);
      return;
    }
    var est = guideEstimate(v.plot);
    if (!est || est.rate === null) {
      body.appendChild(el("div", "ka-guide-note",
        guide.feeTried
          ? "The network fee estimate hasn't loaded yet — check your connection, then tap Try again. Nothing has been signed."
          : "Getting the current network fee…"));
      if (!guide.feeTried) {
        guide.feeTried = true;
        guideRefreshFees().then(function () { renderGuide(); });
      }
      var rowF = el("div", "ka-row");
      rowF.appendChild(gBtn("Try again", "hot", function () {
        guide.feeTried = false; renderGuide();
      }));
      rowF.appendChild(backBtn());
      body.appendChild(rowF);
      return;
    }
    var bal = guideBalanceKat();
    if (bal === null) {
      body.appendChild(el("div", "ka-guide-note",
        guide.balanceTried
          ? "We couldn't read your balance yet — check your connection, then tap Check again. Nothing has been signed."
          : "Reading your balance…"));
      if (!guide.balanceTried) {
        guide.balanceTried = true;
        guideRefreshBalance().then(function () { renderGuide(); });
      }
      var rowB = el("div", "ka-row");
      rowB.appendChild(gBtn("Check again", "hot", function () {
        guide.balanceTried = false; renderGuide();
      }));
      rowB.appendChild(backBtn());
      body.appendChild(rowB);
      return;
    }
    var priceBox = el("div", "ka-guide-price");
    priceBox.appendChild(el("div", "ka-guide-line", "Claim fee: 1 KAT"));
    priceBox.appendChild(el("div", "ka-guide-line",
      "Writing it on the chain: ~" + fmtKatExact(est.sizeSat) + " (by size)"));
    priceBox.appendChild(el("div", "ka-guide-line",
      "Network fee: ~" + fmtKatExact(est.networkSat) + " (for the miners)"));
    priceBox.appendChild(el("div", "ka-guide-line",
      "Postage: " + fmtKatExact(est.postageSat)
      + " — stays locked to your plot, still yours"));
    priceBox.appendChild(el("div", "ka-guide-total",
      "Total: ~" + fmtKatExact(est.totalSat)));
    priceBox.appendChild(el("div", "ka-guide-note",
      "Estimate — the network fee part can move a little before you approve. The claim fee never changes."));
    body.appendChild(priceBox);
    body.appendChild(el("div", "ka-guide-note",
      "You'll be asked to approve 2 times — that's normal, both are needed to put your name on the plot."));
    var balSat = Math.round(bal * 100000000);
    if (balSat < est.totalSat) {
      body.appendChild(el("div", "ka-guide-note",
        "Your balance is " + fmtKatExact(balSat) + " — this claim needs about "
        + fmtKatExact(est.totalSat)
        + ". The faucet gives 10 free test KAT, once a day."));
      var rowL = el("div", "ka-row");
      rowL.appendChild(gBtn("Get testnet KAT", "hot", guideOpenFaucet));
      rowL.appendChild(backBtn());
      body.appendChild(rowL);
      return;
    }
    body.appendChild(el("div", "ka-guide-note",
      "Your balance: " + fmtKatExact(balSat) + " — enough for this claim."));
    var row = el("div", "ka-row");
    row.appendChild(backBtn());
    row.appendChild(gBtn("Claim my plot", "hot", guideStartClaim));
    body.appendChild(row);
  }
  function renderGuideClaim(body) {
    if (guide.phase === "recover") {
      var rec = forgeRecovery();
      var m = rec && rec.title
        ? /Claim KATLAS Plot ([\d,]+)/.exec(rec.title) : null;
      if (!rec) {
        body.appendChild(el("div", "ka-guide-note",
          "Nothing left to finish — the earlier claim is done or was cleared."));
        body.appendChild(gBtn("Back to step 1", "", function () {
          guide.phase = ""; guide.step = 1; renderGuide();
        }));
        return;
      }
      if (!m) {
        body.appendChild(el("div", "ka-guide-note",
          "You have an unfinished payment in FORGE (\"" + (rec.title || "an earlier action")
          + "\"). Finish that first from its own screen — this guide can't finish it, and starting a new claim now could charge you twice."));
        body.appendChild(gBtn("Close", "", closeGuide));
        return;
      }
      body.appendChild(el("div", "ka-guide-note",
        "You already paid to reserve " + (m ? "Plot " + m[1] : "a plot")
        + " — the first step is done. Finish putting your name on it now. Finishing costs only a tiny network fee — never the claim fee again."));
      var rowR = el("div", "ka-row");
      rowR.appendChild(gBtn("Finish my claim", "hot", guideFinishRecovery));
      rowR.appendChild(gBtn("Close", "", closeGuide));
      body.appendChild(rowR);
      return;
    }
    if (guide.phase === "working1" || guide.phase === "working2") {
      var prog = el("div", "ka-guide-line");
      prog.id = "ka-guide-progress";
      prog.textContent = guide.phase === "working2"
        ? "Step 2 of 2 — putting your name on it…"
        : "Step 1 of 2 — reserving your plot…";
      body.appendChild(prog);
      body.appendChild(el("div", "ka-guide-note",
        guide.phase === "working2"
          ? "One more approval in your wallet — this is the second of the 2 approvals."
          : "Approve the request in your wallet — this is the first of the 2 approvals."));
      body.appendChild(el("div", "ka-guide-note",
        "Keep this page open — don't start the claim again."));
      return;
    }
    if (guide.phase === "pending") {
      var pv = guide.result || guide.pick;
      body.appendChild(el("div", "ka-card-name", "Your claim is in line"));
      if (pv) {
        body.appendChild(el("div", null,
          "Plot " + pv.x.toLocaleString() + ", " + pv.y.toLocaleString()
          + " — your name goes on it as soon as the chain confirms. It shows orange on the map while it waits, then turns gold."));
      }
      var rowP = el("div", "ka-row");
      rowP.appendChild(gBtn("See it on the map", "hot", function () {
        if (pv) {
          centerOn(pv.x, pv.y, Math.min(view.span, 141));
          selectPlot(pv.plot);
        }
        closeGuide();
        var mm = $("ka-map");
        if (mm && mm.scrollIntoView) mm.scrollIntoView({ block: "start" });
      }));
      rowP.appendChild(gBtn("Close", "", closeGuide));
      body.appendChild(rowP);
      return;
    }
    if (guide.phase === "success") {
      var sv = guide.result || guide.pick;
      if (sv) {
        var wrap = el("div", "ka-cards");
        wrap.appendChild(guideCard(sv, false));
        body.appendChild(wrap);
        body.appendChild(el("div", "ka-card-name",
          "Plot " + sv.x.toLocaleString() + ", " + sv.y.toLocaleString()
          + " is yours"));
        body.appendChild(el("div", "ka-guide-note",
          (sv.claimNumber !== null && sv.claimNumber !== undefined
            ? "Claim inscription #" + sv.claimNumber
              + " — that's your receipt. "
            : "Claim confirmed on the chain. ")
          + "The plot now lives in your wallet."));
        var rowS = el("div", "ka-row");
        rowS.appendChild(gBtn("See it in my wallet", "hot", function () {
          try {
            if (window.__katDrawer && window.__katDrawer.open) {
              window.__katDrawer.open();
              if (window.__katDrawer.setTab) {
                window.__katDrawer.setTab("plots");
              }
            } else {
              var l = document.getElementById("kw-drawer-link");
              if (l && l.click) l.click();
            }
          } catch (e) { /* noop */ }
        }));
        rowS.appendChild(gBtn("Build on it", "", function () {
          closeGuide();
          selectPlot(sv.plot);
          openEditor(sv.plot);
        }));
        rowS.appendChild(gBtn("Enter the city here", "", function () {
          closeGuide();
          centerOn(sv.x, sv.y, 71);
          selectPlot(sv.plot);
          openCity();
        }));
        body.appendChild(rowS);
        var rowS2 = el("div", "ka-row");
        rowS2.appendChild(gBtn("Claim another plot", "", function () {
          guide.pick = null; guide.shown = {}; guide.result = null;
          guide.phase = ""; guide.notice = ""; guide.step = 1;
          guide.mode = "pick";
          guideNextPick();
          renderGuide();
        }));
        rowS2.appendChild(gBtn("Close", "", closeGuide));
        body.appendChild(rowS2);
        return;
      }
    }
    if (guide.phase === "failed") {
      body.appendChild(el("div", "ka-card-name", "The claim didn't finish"));
      body.appendChild(el("div", "ka-guide-note", guide.failMsg
        || "Something stopped it — nothing new was charged by this failure."));
      var rowX = el("div", "ka-row");
      if (forgeRecovery()) {
        rowX.appendChild(gBtn("Finish my claim", "hot", function () {
          guide.phase = "recover"; renderGuide();
        }));
      } else {
        rowX.appendChild(gBtn("Start over", "hot", function () {
          guide.phase = ""; guide.step = 1; renderGuide();
        }));
      }
      rowX.appendChild(gBtn("Close", "", closeGuide));
      body.appendChild(rowX);
      return;
    }
    body.appendChild(el("div", "ka-guide-note", "Nothing is running right now."));
    body.appendChild(gBtn("Back to step 1", "", function () {
      guide.step = 1; renderGuide();
    }));
  }
  function guideProgressRender() {
    var prog = $("ka-guide-progress");
    if (prog) {
      prog.textContent = guide.phase === "working2"
        ? "Step 2 of 2 — putting your name on it…"
        : "Step 1 of 2 — reserving your plot…";
    }
  }
  function guideStartClaim() {
    if (busy) {
      guide.notice = "A claim is already running — keep this page open and wait for it.";
      renderGuide();
      return;
    }
    if (forgeRecovery()) {
      guide.step = 3; guide.phase = "recover"; renderGuide();
      return;
    }
    var a = account();
    if (!a || !/^tkat1p[ac-hj-np-z02-9]{58}$/.test(a)) {
      guide.step = 2;
      guide.notice = "Connect a tkat1p testnet wallet first — nothing was sent.";
      renderGuide();
      return;
    }
    if (!window.__katForge || !window.__katForge.prepare
        || !window.__katForge.signAndBroadcast) {
      guide.step = 3; guide.phase = "failed";
      guide.failMsg = "Signing isn't available in this build — nothing was sent or charged.";
      renderGuide();
      return;
    }
    if (!guide.pick) { guide.step = 1; renderGuide(); return; }
    var n = guide.pick.plot;
    guide.step = 3;
    guide.phase = "working1";
    guide.forgeLines = ["Checking the plot is still free…"];
    renderGuide();
    scanIndex().then(function () {
      var d = plotView(n);
      if (!d || d.status !== "available") {
        guideTakenReroute(d);
        return;
      }
      guide.pick = d;
      guideRunForge(n);
    });
  }
  function guideTakenReroute(d) {
    var old = guide.pick;
    guidePoolCache.key = "";
    guide.shown = {};
    var next = guideNextPick();
    guide.step = 1;
    guide.mode = "pick";
    guide.phase = "";
    guide.notice = "Plot " + (old ? old.x + ", " + old.y : "")
      + " was just taken"
      + (d && d.status === "pending"
        ? " — someone else's claim is in line for it."
        : d && d.status === "claimed"
          ? " — someone claimed it first."
          : " — it's not free any more.")
      + (next
        ? " Here's the next free plot near the centre."
        : " No other free plot near the centre right now — more land unlocks with every block.");
    renderGuide();
  }
  function guideForgeMirror(F) {
    var sawSecond = false;
    return setInterval(function () {
      try {
        var st = F.state && F.state();
        if (st) {
          if (st.lines) guide.forgeLines = st.lines;
          if (st.stage === "COMMIT_CONFIRMED"
              || st.stage === "COMMIT_UNCONFIRMED_REVEAL_PENDING"
              || st.stage === "REVEAL_BROADCAST_UNCONFIRMED") {
            sawSecond = true;
          }
          guide.phase = sawSecond ? "working2" : "working1";
          guideProgressRender();
        }
      } catch (e) { /* noop */ }
    }, 1000);
  }
  function guideRunForge(n) {
    busy = true;
    guide.phase = "working1";
    guide.forgeLines = ["Reserving your plot — approve the request in your wallet."];
    renderGuide();
    var F = window.__katForge;
    var payloadObj = { p: "katlas", op: "claim", plot: n };
    var bytes = new TextEncoder().encode(JSON.stringify(payloadObj));
    F.prepare({
      kind: "inscribe-text", contentType: "application/json",
      payloadBytes: bytes, extraServiceFeeSat: FEE_SAT,
      title: "Claim KATLAS Plot " + n.toLocaleString()
    }).then(function () {
      var mirror = guideForgeMirror(F);
      return F.signAndBroadcast().then(function (st) {
        clearInterval(mirror);
        busy = false;
        guideForgeDone(n, st);
      }, function (e) {
        clearInterval(mirror);
        busy = false;
        guideForgeFail(e);
      });
    }).catch(function (e) {
      busy = false;
      guideForgeFail(e);
    });
  }
  function guideFinishRecovery() {
    if (busy) return;
    var rec = forgeRecovery();
    if (!rec) {
      guide.phase = ""; guide.step = 1; renderGuide();
      return;
    }
    var n = null;
    var m = /Plot ([\d,]+)/.exec(rec.title || "");
    if (m) n = parseInt(m[1].replace(/,/g, ""), 10);
    busy = true;
    guide.step = 3;
    guide.phase = "working2";
    guide.forgeLines = ["Finishing your claim — putting your name on it…"];
    renderGuide();
    var F = window.__katForge;
    var mirror = guideForgeMirror(F);
    F.signAndBroadcast().then(function (st) {
      clearInterval(mirror);
      busy = false;
      if (n !== null && isFinite(n)) { guideForgeDone(n, st); return; }
      scanIndex().then(function () {
        var mine = ownerPlotsList(account());
        var best = null;
        mine.forEach(function (v) {
          if (!best || (v.claimHeight || 0) > (best.claimHeight || 0)) {
            best = v;
          }
        });
        if (best) { guideForgeDone(best.plot, st); return; }
        guide.phase = "pending";
        guide.result = guide.pick;
        renderGuide();
      });
    }, function (e) {
      clearInterval(mirror);
      busy = false;
      guideForgeFail(e);
    });
  }
  function guideForgeDone(n, st) {
    var stage = st && st.stage ? st.stage : "UNKNOWN";
    if (st && st.lines) guide.forgeLines = st.lines;
    if (stage === "INSCRIBED_CONFIRMED") {
      guideResolve(n, 10);
      return;
    }
    if (stage === "REVEAL_BROADCAST_UNCONFIRMED"
        || stage === "CONFIRMATION_PENDING"
        || stage === "BROADCAST_PENDING"
        || stage === "COMMIT_CONFIRMED"
        || stage === "COMMIT_UNCONFIRMED_REVEAL_PENDING") {
      guideResolve(n, 6);
      return;
    }
    guideForgeFail({ code: stage });
  }
  function guideResolve(n, tries) {
    scanIndex().then(function () {
      var v = plotView(n);
      if (v && v.status === "claimed") {
        guide.phase = "success";
        guide.result = v;
        selected = v;
        drawMap();
        renderPlotPanel();
        renderGuide();
        return;
      }
      if (v && v.status === "pending") {
        guide.phase = "pending";
        guide.result = v;
        renderGuide();
        return;
      }
      if (tries > 0) {
        setTimeout(function () { guideResolve(n, tries - 1); }, 5000);
        return;
      }
      guide.phase = "pending";
      guide.result = v || guide.pick;
      guide.notice = "Your claim went through — the map is still catching up. It will show the plot as yours in a moment.";
      renderGuide();
    });
  }
  function guideForgeFail(e) {
    guide.phase = "failed";
    /* Plain words in the guide; the technical code goes to
     * the log line under the map, where it belongs. */
    out("Guided claim stopped: "
      + ((e && e.code) || (e && e.message) || "UNKNOWN")
      + " — if a payment was funded, the guide offers Finish my claim; nothing new was charged by this failure.");
    guide.failMsg = "Something stopped it before it finished — nothing new was charged by this failure."
      + (forgeRecovery()
        ? " But the payment from this claim is already made — finish it below. Don't start over."
        : "");
    renderGuide();
  }

  /* ---- voxel character generator (DeWayn 2026-12-26) ----
   * Generate = free unlimited local rerolls with a live 3D
   * preview (rotate/zoom); manual mode = pick every layer.
   * Claim = FORGE inscribe of the trait envelope; fee is the
   * inscription size fee (0.05 KAT/KB) + network ONLY — no
   * protocol fee (DeWayn set none). Uniqueness comes from the
   * local index: confirmed spec = TAKEN, mempool spec =
   * PENDING, first confirmed claim wins the combination. */
  var gen = { spec: null, claiming: false };
  function charRandomSpec() {
    function rnd() {
      var spec = {};
      CHAR_LAYERS.forEach(function (layer) {
        spec[layer.key] = layer.options[Math.floor(Math.random()
          * layer.options.length)].id;
      });
      return spec;
    }
    for (var i = 0; i < 500; i++) {
      var spec = rnd();
      var st = charSpecStatus(spec);
      if (!st || st.status === "available") return spec;
    }
    return rnd();
  }
  function charLoadSpec(spec) {
    var s = validateCharTraits(spec);
    if (!s) return false;
    gen.spec = s;
    var pickers = $("ka-char-pickers");
    if (pickers && pickers.querySelectorAll) {
      var sels = pickers.querySelectorAll("select[data-char-layer]");
      for (var i = 0; i < sels.length; i++) {
        var k = sels[i].getAttribute("data-char-layer");
        if (k && s[k]) sels[i].value = s[k];
      }
    }
    renderCharPanel();
    return true;
  }
  function renderCharPickers() {
    var wrap = $("ka-char-pickers");
    if (!wrap || (wrap.children && wrap.children.length)) return;
    CHAR_LAYERS.forEach(function (layer) {
      var lab = el("label", "ka-char-lab");
      lab.appendChild(document.createTextNode(layer.name));
      var sel = document.createElement("select");
      sel.setAttribute("data-char-layer", layer.key);
      layer.options.forEach(function (o) {
        var opt = document.createElement("option");
        opt.value = o.id; opt.textContent = o.name;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", function () {
        if (!gen.spec) gen.spec = charRandomSpec();
        var next = {};
        CHAR_LAYERS.forEach(function (l2) { next[l2.key] = gen.spec[l2.key]; });
        next[layer.key] = sel.value;
        charLoadSpec(next);
      });
      lab.appendChild(sel);
      wrap.appendChild(lab);
    });
  }
  function renderCharPanel() {
    var combos = $("ka-char-combos");
    if (combos) {
      combos.textContent = CHAR_COMBINATIONS.toLocaleString()
        + " possible characters · " + CHAR_LAYERS.length + " trait layers"
        + " · Generate is free, forever · claiming costs inscription + network only";
    }
    if (!gen.spec) return;
    renderCharPickers();
    var sum = $("ka-char-summary");
    if (sum) {
      sum.textContent = charSummary(gen.spec)
        + " · voxel model #" + charModelHash(gen.spec);
    }
    var st = charSpecStatus(gen.spec);
    var statusEl = $("ka-char-status");
    if (statusEl) {
      if (!idx.ready) {
        statusEl.textContent = "Index not loaded yet — claim availability is unknown until the scan finishes. Generate and preview are free either way.";
      } else if (st && st.status === "claimed") {
        statusEl.textContent = "TAKEN — this exact combination is already claimed: inscription #"
          + st.number + " · " + st.inscriptionId + " · held by "
          + (st.owner || "unknown")
          + ". Generate another or change a trait — first confirmed claim wins.";
      } else if (st && st.status === "pending") {
        statusEl.textContent = "PENDING — a claim for this exact combination is in the mempool (inscription "
          + st.inscriptionId + "), unconfirmed. First confirmed claim wins — wait for it or pick another combination.";
      } else {
        statusEl.textContent = "Available — not claimed yet. First confirmed claim wins this exact combination.";
      }
    }
    var claimBtn = $("ka-char-claim");
    if (claimBtn) {
      /* Disabled ONLY for states where claiming is genuinely
       * impossible, and the button label itself carries the
       * reason (Taken / Pending / Working). "Index not ready"
       * deliberately does NOT disable: a disabled button is a
       * silent dead tap on a phone (DeWayn 2026-12-26 18:02).
       * Left enabled, the tap lands in claimCharacter, which
       * names the loading state in #ka-char-out and retries
       * the scan. */
      var blocked = gen.claiming
        || (st && st.status !== "available" && idx.ready);
      claimBtn.disabled = !!blocked;
      claimBtn.textContent = gen.claiming ? "Claim working — watch for the wallet prompts…"
        : (st && st.status === "claimed") ? "Taken — already claimed"
        : (st && st.status === "pending") ? "Pending — claim in mempool"
        : !idx.ready ? "Claim this character (index still loading — tap to check)"
        : "Claim this character";
    }
    var portrait = $("ka-char-portrait");
    if (portrait) drawCharPortrait(portrait, gen.spec);
    charGlSetModel(gen.spec);
  }
  function renderCharStatus() { renderCharPanel(); }
  function waitForCharacterIndexed(key, tries) {
    void key;
    var st = gen.spec ? charSpecStatus(gen.spec) : null;
    if (st && st.status === "claimed") {
      renderCharPanel(); renderBrowse();
      charOut("Character CLAIMED in the local index — inscription "
        + st.inscriptionId + " (#" + st.number + ") · owner " + st.owner
        + ". It stands as your avatar in the city.");
      return Promise.resolve(st);
    }
    if (tries <= 0) {
      charOut("Reveal confirmed; the local index has not picked the character up yet — press Refresh in a few seconds. Nothing to re-sign.");
      return Promise.resolve(st);
    }
    return new Promise(function (res) { setTimeout(res, 15000); })
      .then(function () { return scanIndex(); })
      .then(function () { return waitForCharacterIndexed(key, tries - 1); });
  }
  /* Plain-words reason the Claim tap cannot proceed, naming the
   * exact wallet state. Never returns an empty string. */
  function claimWalletBlockReason() {
    var W = window.__katWallet;
    if (!W || !W.account) {
      return "WALLET NOT FOUND IN THIS PAGE — reload the portal, then tap Claim again. Nothing sent.";
    }
    var mode = null, extPresent = null, lockedWeb = null;
    try { mode = W.mode ? W.mode() : null; } catch (e) { /* noop */ }
    try {
      extPresent = W.extensionPresent ? W.extensionPresent()
        : (W.providerDetected ? W.providerDetected() : null);
    } catch (e) { /* noop */ }
    try { lockedWeb = W.webLocked ? W.webLocked() : null; } catch (e) { /* noop */ }
    if (mode === "extension" || extPresent) {
      return "EXTENSION NOT CONNECTED — the KATORDINALS extension is there but no account is connected to this site yet. Open the extension (v0.5.5 or newer), connect this site, then tap Claim again. Nothing sent.";
    }
    if (lockedWeb) {
      return "BUILT-IN WALLET IS LOCKED — unlock it with your password, then tap Claim again. Nothing sent.";
    }
    return "WALLET NOT CONNECTED — no account is connected and no KATORDINALS extension was found in this browser. Tap Connect (opening now) and unlock the built-in wallet, or install/open the KATORDINALS extension v0.5.5 or newer, then tap Claim again. Nothing sent.";
  }
  function claimCharacter() {
    /* LOUD by construction (2026-12-26): every exit from this
     * handler writes a named reason to #ka-char-out in the
     * Citizens view, and the whole body is wrapped so an
     * unexpected exception surfaces as words, never as a
     * silent dead tap. */
    try {
      claimCharacterInner();
    } catch (e) {
      gen.claiming = false;
      try { renderCharPanel(); } catch (e2) { /* noop */ }
      charOut("CLAIM STOPPED — unexpected error before any wallet prompt: "
        + ((e && e.message) || "UNKNOWN")
        + ". Nothing was signed by this tap. Tap Claim again; if it repeats, reload the page.");
    }
  }
  function claimCharacterInner() {
    if (forgeRecovery()) {
      charOut("A funded commit from an earlier claim is still waiting — finishing that one first (RETRY REVEAL ONLY). No new charge.");
      retryRevealOnly("character claim", charOut);
      return;
    }
    if (busy || gen.claiming) {
      charOut("A FORGE flow is already working — wait for the wallet prompt. Nothing new sent.");
      return;
    }
    if (!gen.spec) { charOut("Generate a character first — there is nothing to claim yet."); return; }
    var a = account();
    if (!a || !/^tkat1p[ac-hj-np-z02-9]{58}$/.test(a)) {
      charOut(claimWalletBlockReason());
      try { if (window.__katWallet && window.__katWallet.openModal) window.__katWallet.openModal(); } catch (e) { /* noop */ }
      return;
    }
    if (!window.__katForge || !window.__katForge.prepare
        || !window.__katForge.signAndBroadcast) {
      charOut("FORGE SIGNING UNAVAILABLE IN THIS BUILD — reload the portal and tap Claim again. Nothing claimed.");
      return;
    }
    if (!idx.ready) {
      charOut("STILL LOADING THE CLAIM INDEX — the first scan on this device can take a little while. Checking again now; tap Claim once more when the line above the trait pickers says this combination is Available. Nothing signed.");
      scanIndex();
      return;
    }
    var spec = gen.spec;
    charOut("Re-checking this character — fresh inscription scan before signing…");
    scanIndex().then(function () {
      var st = charSpecStatus(spec);
      if (!st || st.status !== "available") {
        charOut("Claim stopped — this exact combination is "
          + (st ? st.status.toUpperCase() : "UNKNOWN")
          + (!idx.ready ? " because the claim index could not finish loading"
            + (idx.error ? " (" + idx.error + ")" : "")
            + " — check your connection and tap Claim again" : "")
          + (st && st.status === "claimed" ? " · claim inscription "
            + st.inscriptionId + " · owner " + (st.owner || "unknown") : "")
          + (st && st.status === "pending" ? " · pending inscription "
            + st.inscriptionId : "")
          + ". Nothing signed. Uniqueness is never invented.");
        renderCharPanel();
        return;
      }
      var nameEl = $("ka-char-name");
      var rawName = nameEl ? String(nameEl.value || "") : "";
      var citizenName = null;
      if (rawName.trim().length > 0) {
        citizenName = validateCharName(rawName);
        if (citizenName === null) {
          charOut("Citizen name not used — names are up to " + CHAR_NAME_MAX
            + " characters with no control characters. Fix the name or clear it for the default '"
            + CHAR_DEFAULT_NAME + "'. Nothing signed.");
          return;
        }
      }
      var envObj = { p: "katlas", op: "character", traits: spec };
      if (citizenName) envObj.name = citizenName;
      var payload = JSON.stringify(envObj);
      var bytes = new TextEncoder().encode(payload).length;
      var sizeKat = (bytes * 0.00005).toFixed(5);
      if (!window.confirm("Claim this KATLAS character on KAT TESTNET?\n"
        + charSummary(spec) + "\n"
        + "Citizen name: " + (citizenName || CHAR_DEFAULT_NAME + " (default)")
        + " — a label only; the name never changes which character this is.\n"
        + "Protocol fee: NONE — character claims carry no protocol fee.\n"
        + "Inscription size fee: ~" + sizeKat + " KAT (0.05 KAT/KB, "
        + bytes + " bytes)\n"
        + "Plus network fee. First confirmed claim wins this exact combination. Testnet, no value.\n"
        + "Both wallet approvals happen back-to-back up front (1 of 2, then 2 of 2) — after that the rest is automatic and the progress card stays on screen until it confirms.")) {
        charOut("Character claim cancelled at the confirm step — nothing signed or broadcast.");
        return;
      }
      gen.claiming = true; renderCharPanel();
      forgeRun(envObj, 0,
        "Claim KATLAS character",
        "Character claimed — re-indexing so the generator, the city and your wallet show it.",
        charOut)
        .then(function (st2) {
          gen.claiming = false; renderCharPanel();
          if (st2 && st2.stage === "INSCRIBED_CONFIRMED") {
            return waitForCharacterIndexed(charSpecKey(spec), 10);
          }
          if (!st2) {
            charOut("The claim did not finish — read the FORGE failure line above for the wallet's exact reason. If a commit was funded, tapping Claim again resumes it (RETRY REVEAL ONLY) instead of charging twice.");
          }
        })
        .catch(function (e) {
          gen.claiming = false; renderCharPanel();
          charOut("CLAIM STOPPED — " + ((e && e.code) || (e && e.message) || "UNKNOWN")
            + ". Nothing new was charged by this failure.");
        });
    }).catch(function (e) {
      charOut("CLAIM STOPPED — the pre-claim index check failed: "
        + ((e && e.message) || "UNKNOWN") + ". Nothing signed. Tap Claim again.");
    });
  }
  /* ---- DeWayn's engines in the Citizens tab (2026-12-26) ----
   * Style chooser: 'KATLAS Voxel' (the built-in generator) or
   * one of DeWayn's own studios — The Dirty Blocks / Clowns on
   * the Block / GPK Blox — running in a sandboxed iframe with
   * every dependency vendored (engines/<id>.html, no network).
   * A bridge script in each studio posts its current character
   * as a native engine spec; claiming inscribes
   * {p:'katlas', op:'character', engine, spec, name?} through
   * the SAME forgeRun flow as voxel citizens — inscription
   * size fee + network only, no protocol fee, first confirmed
   * claim wins the engine + spec combination. */
  /* Studio handshake state machine (2026-12-26 fix for
   * DeWayn's phone report: the claim button waited forever —
   * "Waiting for studio…" — because The Dirty Blocks' bridge
   * read its state out of an IIFE closure and every spec post
   * threw silently, and because this side never pinged, never
   * timed out and never said what was wrong). Phases:
   *   idle    — no engine selected
   *   loading — iframe src set, document not loaded yet
   *   waiting — document loaded, no valid spec received yet
   *   ready   — a valid spec is in hand; claim can run
   *   failed  — ENG_TIMEOUT_MS passed with no valid spec:
   *             the panel says exactly that and offers a
   *             working Reload. NEVER an eternal wait.
   * The spec itself persists in eng.saved per engine, so
   * switching engines or leaving Citizens never loses the
   * character the user rolled; the studio is fully unloaded
   * (src=about:blank — Babylon and its render loop die) so at
   * most ONE live WebGL context exists in the generator area:
   * the voxel preview OR a studio, never both (the preview's
   * RAF loop also hard-stops while an engine is selected —
   * see charGlFrame). */
  var ENG_TIMEOUT_MS = 20000, ENG_PING_MS = 2500;
  var eng = { id: null, spec: null, claiming: false, loadedFor: null,
    phase: "idle", since: 0, lastPing: 0, lastError: null,
    badSpec: null, saved: {}, restore: null, watch: 0 };
  /* The studio iframe is created dynamically, never static
   * markup (house rule: the page stays iframe-free in HTML;
   * dynamic previews build their frames in JS). */
  function engFrame() {
    var f = $("ka-eng-frame");
    if (f) return f;
    var slot = $("ka-eng-frame-slot");
    if (!slot) return null;
    f = document.createElement("iframe");
    f.id = "ka-eng-frame";
    f.title = "Character studio";
    f.setAttribute("sandbox", "allow-scripts");
    f.style.cssText = "width:100%;height:620px;border:1px solid #333;"
      + "border-radius:12px;background:#0b0e14";
    f.addEventListener("load", function () {
      if (eng.id && eng.loadedFor === eng.id
          && eng.phase === "loading") {
        eng.phase = "waiting";
        engPing();
        renderEnginePanel();
      }
    });
    slot.appendChild(f);
    return f;
  }
  function engPing() {
    var f = $("ka-eng-frame");
    if (!f || !f.contentWindow || !eng.id || eng.loadedFor !== eng.id) return;
    eng.lastPing = Date.now();
    try {
      f.contentWindow.postMessage(
        { katlasEngineBridge: 1, engine: eng.id, type: "get" }, "*");
    } catch (e) { /* a dead frame is the watchdog's job */ }
  }
  function engWatchStop() {
    if (eng.watch) { clearInterval(eng.watch); eng.watch = 0; }
  }
  function engWatchStart() {
    engWatchStop();
    eng.watch = setInterval(function () {
      if (!eng.id || eng.spec) { engWatchStop(); return; }
      if (eng.phase !== "loading" && eng.phase !== "waiting") {
        engWatchStop(); return;
      }
      if (Date.now() - eng.lastPing >= ENG_PING_MS) engPing();
      if (Date.now() - eng.since > ENG_TIMEOUT_MS) {
        eng.phase = "failed";
        engWatchStop();
        renderEnginePanel();
        engOut("The studio didn't answer — no character arrived from "
          + engineDef(eng.id).title + " after "
          + Math.round(ENG_TIMEOUT_MS / 1000) + " seconds"
          + (eng.lastError ? ". The studio reported: " + eng.lastError : "")
          + ". Tap Reload the studio (under the claim button) to load it again. Nothing was claimed.");
      }
    }, 500);
  }
  function engUnload() {
    engWatchStop();
    /* The frame ELEMENT is removed, not just re-srced: an
     * about:blank -> engines/... src swap on the same element
     * raced in Chromium (the navigation was dropped and the
     * studio never loaded — found by the switch repro,
     * 2026-12-26). A fresh element per load always navigates,
     * and removing the node kills Babylon + its render loop
     * outright. engFrame() recreates it on the next load. */
    var f = $("ka-eng-frame");
    if (f && f.parentNode) f.parentNode.removeChild(f);
    eng.loadedFor = null;
  }
  function engLoad(id) {
    engUnload();
    var frame = engFrame();
    if (!frame) return;
    eng.loadedFor = id;
    eng.phase = "loading";
    eng.since = Date.now();
    eng.lastPing = 0;
    eng.lastError = null;
    eng.badSpec = null;
    frame.src = "engines/" + id + ".html";
    engWatchStart();
  }
  function engReload() {
    if (!eng.id) return;
    var d = engineDef(eng.id);
    eng.restore = eng.spec || eng.saved[eng.id] || null;
    eng.spec = eng.restore;
    engLoad(eng.id);
    renderEnginePanel();
    engOut("Reloading the " + d.title + " studio — fresh copy, same saved character if you had one. Watch the line above the claim button; it names the character as soon as the studio answers.");
  }
  function engOut(lines) {
    var e1 = $("ka-eng-out");
    if (e1) e1.textContent = (Array.isArray(lines) ? lines : [lines]).join("\n");
    charOut(lines);
  }
  function setEngineMode(id) {
    /* the outgoing engine keeps its rolled character */
    if (eng.id && eng.spec) eng.saved[eng.id] = eng.spec;
    var next = id || null;
    if (eng.loadedFor && eng.loadedFor !== next) engUnload();
    eng.id = next;
    eng.spec = next ? (eng.saved[next] || null) : null;
    eng.restore = eng.spec;
    eng.lastError = null;
    eng.badSpec = null;
    eng.phase = !next ? "idle" : (eng.spec ? "ready" : "loading");
    var voxelIds = ["ka-char-wrap", "ka-char-portrait",
      "ka-char-pickers", "ka-char-summary", "ka-char-status"];
    voxelIds.forEach(function (x) {
      var n = $(x); if (n) n.style.display = eng.id ? "none" : "";
    });
    ["ka-char-gen", "ka-char-walk", "ka-char-claim"].forEach(function (x) {
      var n = $(x); if (n) n.style.display = eng.id ? "none" : "";
    });
    var nogl = $("ka-char-nogl");
    if (nogl && eng.id) nogl.hidden = true;
    var panel = $("ka-eng-panel");
    if (panel) panel.hidden = !eng.id;
    [["ka-eng-tab-voxel", null], ["ka-eng-tab-dirty-blocks", "dirty-blocks"],
     ["ka-eng-tab-clowns", "clowns"], ["ka-eng-tab-gpk-blox", "gpk-blox"]
    ].forEach(function (p) {
      var b = $(p[0]);
      if (b) b.setAttribute("aria-selected",
        eng.id === p[1] ? "true" : "false");
    });
    var combos = $("ka-char-combos");
    if (eng.id) {
      var d = engineDef(eng.id);
      if (combos) combos.textContent =
        engineCombinations(eng.id).toLocaleString()
        + " possible characters in " + d.title
        + " · Generate in the studio is free · claiming costs inscription + network only";
      if (eng.loadedFor !== eng.id) {
        engLoad(eng.id);
        engOut(d.title + " studio loading — it runs fully offline (Babylon.js vendored with the portal). If the studio stays blank, you are probably viewing a downloaded copy of this page: open the live portal at 8ie8ieengine.xyz and tap Citizens again.");
      }
      renderEnginePanel();
    } else {
      eng.phase = "idle";
      if (combos) combos.textContent = "";
      renderCharPanel();
    }
  }
  function renderEnginePanel() {
    var sum = $("ka-eng-summary"), st = $("ka-eng-status"),
      btn = $("ka-eng-claim"), rl = $("ka-eng-reload");
    if (!eng.id) return;
    var d = engineDef(eng.id);
    if (rl) rl.hidden = eng.phase !== "failed";
    if (!eng.spec) {
      if (sum) sum.textContent = d.title + " — no character read from the studio yet.";
      if (st) {
        if (eng.phase === "failed") {
          st.textContent = "The studio didn't answer"
            + (eng.lastError ? " — it reported: " + eng.lastError : "")
            + ". Tap Reload the studio below to load it again. Nothing was claimed.";
        } else if (eng.badSpec) {
          st.textContent = "The studio sent a spec this portal cannot claim — "
            + eng.badSpec.reason + ". Roll again in the studio; if it repeats, reload the studio.";
        } else if (eng.phase === "loading") {
          st.textContent = "Studio loading — Babylon and the studio code are on their way. The first load on a phone can take a few seconds; this line names the character the moment the studio answers.";
        } else {
          st.textContent = "Studio is running — waiting for it to hand over its character. Roll or pick traits in the studio; the exact character appears here, checked against the claim index before you sign anything.";
        }
      }
      if (btn) { btn.disabled = false; btn.textContent = "Claim this citizen (waiting for the studio)"; }
      return;
    }
    if (sum) sum.textContent = d.title + " · " + engineSummary(eng.id, eng.spec);
    var vst = engineCharSpecStatus(eng.id, eng.spec);
    if (st) {
      if (!idx.ready) st.textContent = "Index not loaded yet — claim availability is unknown until the scan finishes. Generating in the studio is free either way.";
      else if (vst && vst.status === "claimed") st.textContent = "TAKEN — this exact " + d.title + " combination is already claimed: inscription #" + vst.number + " · " + vst.inscriptionId + " · held by " + (vst.owner || "unknown") + ". Roll another in the studio — first confirmed claim wins.";
      else if (vst && vst.status === "pending") st.textContent = "PENDING — a claim for this exact combination is in the mempool (inscription " + vst.inscriptionId + "), unconfirmed. First confirmed claim wins — wait for it or roll another.";
      else st.textContent = "Available — not claimed yet. First confirmed claim wins this exact " + d.title + " combination.";
    }
    if (btn) {
      var blocked = eng.claiming
        || (vst && vst.status !== "available" && idx.ready);
      btn.disabled = !!blocked;
      btn.textContent = eng.claiming ? "Claim working — watch for the wallet prompts…"
        : (vst && vst.status === "claimed") ? "Taken — already claimed"
        : (vst && vst.status === "pending") ? "Pending — claim in mempool"
        : !idx.ready ? "Claim this citizen (index still loading — tap to check)"
        : "Claim this citizen";
    }
    if (!svgExpRecovered) {
      svgExpRecovered = true;
      maybeRecoverSvgExport();
    } else {
      renderSvgExportCard();
      var paidRec = svgExpRecord();
      if (paidRec && paidRec.stage === "paid") deliverSvgExport(paidRec);
    }
  }
  function claimEngineCharacter() {
    try {
      claimEngineCharacterInner();
    } catch (e) {
      eng.claiming = false;
      try { renderEnginePanel(); } catch (e2) { /* noop */ }
      engOut("CLAIM STOPPED — unexpected error before any wallet prompt: "
        + ((e && e.message) || "UNKNOWN")
        + ". Nothing was signed by this tap. Tap Claim again; if it repeats, reload the page.");
    }
  }
  function claimEngineCharacterInner() {
    if (forgeRecovery()) {
      engOut("A funded commit from an earlier claim is still waiting — finishing that one first (RETRY REVEAL ONLY). No new charge.");
      retryRevealOnly("character claim", engOut);
      return;
    }
    if (busy || gen.claiming || eng.claiming) {
      engOut("A FORGE flow is already working — wait for the wallet prompt. Nothing new sent.");
      return;
    }
    if (!eng.id || !eng.spec) {
      engOut("Generate a character in the studio first — there is nothing to claim yet.");
      return;
    }
    var a = account();
    if (!a || !/^tkat1p[ac-hj-np-z02-9]{58}$/.test(a)) {
      engOut(claimWalletBlockReason());
      try { if (window.__katWallet && window.__katWallet.openModal) window.__katWallet.openModal(); } catch (e) { /* noop */ }
      return;
    }
    if (!window.__katForge || !window.__katForge.prepare
        || !window.__katForge.signAndBroadcast) {
      engOut("FORGE SIGNING UNAVAILABLE IN THIS BUILD — reload the portal and tap Claim again. Nothing claimed.");
      return;
    }
    if (!idx.ready) {
      engOut("STILL LOADING THE CLAIM INDEX — the first scan on this device can take a little while. Checking again now; tap Claim once more when the line above says this combination is Available. Nothing signed.");
      scanIndex();
      return;
    }
    var engineId = eng.id, spec = eng.spec;
    var d = engineDef(engineId);
    engOut("Re-checking this character — fresh inscription scan before signing…");
    scanIndex().then(function () {
      var st = engineCharSpecStatus(engineId, spec);
      if (!st || st.status !== "available") {
        engOut("Claim stopped — this exact combination is "
          + (st ? st.status.toUpperCase() : "UNKNOWN")
          + (st && st.status === "claimed" ? " · claim inscription "
            + st.inscriptionId + " · owner " + (st.owner || "unknown") : "")
          + (st && st.status === "pending" ? " · pending inscription "
            + st.inscriptionId : "")
          + ". Nothing signed. Uniqueness is never invented.");
        renderEnginePanel();
        return;
      }
      var nameEl = $("ka-char-name");
      var rawName = nameEl ? String(nameEl.value || "") : "";
      var citizenName = null;
      if (rawName.trim().length > 0) {
        citizenName = validateCharName(rawName);
        if (citizenName === null) {
          engOut("Citizen name not used — names are up to " + CHAR_NAME_MAX
            + " characters with no control characters. Fix the name or clear it for the default '"
            + CHAR_DEFAULT_NAME + "'. Nothing signed.");
          return;
        }
      }
      var envObj = { p: "katlas", op: "character",
        engine: engineId, spec: spec };
      if (citizenName) envObj.name = citizenName;
      var payload = JSON.stringify(envObj);
      var bytes = new TextEncoder().encode(payload).length;
      var sizeKat = (bytes * 0.00005).toFixed(5);
      if (!window.confirm("Claim this " + d.title + " citizen on KAT TESTNET?\n"
        + engineSummary(engineId, spec) + "\n"
        + "Citizen name: " + (citizenName || CHAR_DEFAULT_NAME + " (default)")
        + " — a label only; the name never changes which character this is.\n"
        + "Protocol fee: NONE — character claims carry no protocol fee.\n"
        + "Inscription size fee: ~" + sizeKat + " KAT (0.05 KAT/KB, "
        + bytes + " bytes)\n"
        + "Plus network fee. First confirmed claim wins this exact combination. Testnet, no value.\n"
        + "Both wallet approvals happen back-to-back up front (1 of 2, then 2 of 2) — after that the rest is automatic and the progress card stays on screen until it confirms.")) {
        engOut("Citizen claim cancelled at the confirm step — nothing signed or broadcast.");
        return;
      }
      eng.claiming = true; renderEnginePanel();
      forgeRun(envObj, 0,
        "Claim KATLAS citizen — " + d.title,
        "Citizen claimed — re-indexing so the Citizens list and your wallet show it.",
        engOut)
        .then(function (st2) {
          eng.claiming = false; renderEnginePanel();
          if (st2 && st2.stage === "INSCRIBED_CONFIRMED") {
            return waitForEngineIndexed(engineSpecKey(engineId, spec), 10);
          }
          if (!st2) {
            engOut("The claim did not finish — read the FORGE failure line above for the wallet's exact reason. If a commit was funded, tapping Claim again resumes it (RETRY REVEAL ONLY) instead of charging twice.");
          }
        })
        .catch(function (e) {
          eng.claiming = false; renderEnginePanel();
          engOut("CLAIM STOPPED — " + ((e && e.code) || (e && e.message) || "UNKNOWN")
            + ". Nothing new was charged by this failure.");
        });
    }).catch(function (e) {
      engOut("CLAIM STOPPED — the pre-claim index check failed: "
        + ((e && e.message) || "UNKNOWN") + ". Nothing signed. Tap Claim again.");
    });
  }
  /* ============ studio file exports (bridge-mediated) =====
   * The studios run in sandboxed iframes WITHOUT
   * allow-downloads, so their own save buttons die in the
   * portal (DeWayn, 2026-12-26: 'can't save the SVG file').
   * Every studio export now posts {type:'export'} over the
   * bridge and the PORTAL performs the download from the top
   * frame. JSON exports deliver free. SVG exports cost
   * 8 KAT flat (DeWayn's lock, 2026-12-26), charged through
   * the FORGE inscribe path (extraServiceFeeSat =
   * 800,000,000 to the FORGE fee recipient) as a small
   * receipt inscription {p:'katlas', op:'svg-export', engine,
   * file, sha256}; the file is released ONLY after the
   * receipt confirms. A local record survives navigation:
   * a paid-but-undelivered export delivers on return, and
   * 'Check for my payment' re-reads the index for free —
   * RETRY DELIVERY ONLY, never a second charge for the
   * same file (same sha256). */
  var SVG_EXPORT_FEE_SAT = 800000000;
  var SVG_EXP_KEY = "kat_svg_export_v1";
  var svgExpDelivered = {}; /* sha256 -> true, this session */
  var svgExpRecovered = false; /* page-load recovery ran once */
  function svgExpRecord() {
    try {
      var r = JSON.parse(localStorage.getItem(SVG_EXP_KEY) || "null");
      return (r && typeof r.sha256 === "string" && typeof r.svg === "string"
        && typeof r.filename === "string") ? r : null;
    } catch (e) { return null; }
  }
  function svgExpSave(r) {
    try {
      if (r) localStorage.setItem(SVG_EXP_KEY, JSON.stringify(r));
      else localStorage.removeItem(SVG_EXP_KEY);
    } catch (e) { /* storage full/blocked: session flow still works */ }
  }
  function sha256Hex(text) {
    try {
      if (!window.crypto || !window.crypto.subtle
          || !window.crypto.subtle.digest) return Promise.resolve(null);
      return window.crypto.subtle.digest("SHA-256",
        new TextEncoder().encode(text)).then(function (buf) {
        var b = new Uint8Array(buf), s = "";
        for (var i = 0; i < b.length; i++) {
          s += (b[i] < 16 ? "0" : "") + b[i].toString(16);
        }
        return s;
      }).catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function portalDownloadFile(filename, text, mime) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function findSvgExport(sha) {
    return (idx.exports && idx.exports.get(sha)) || null;
  }
  function deliverSvgExport(rec) {
    if (!rec || rec.stage !== "paid") return false;
    if (svgExpDelivered[rec.sha256]) { renderSvgExportCard(); return false; }
    svgExpDelivered[rec.sha256] = true;
    rec.stage = "delivered";
    svgExpSave(rec);
    portalDownloadFile(rec.filename, rec.svg,
      "image/svg+xml;charset=utf-8");
    engOut("SVG export DELIVERED — " + rec.filename + " saved to this "
      + "device. Paid for by inscription " + (rec.inscriptionId || "?")
      + " (8 KAT export fee). The card below can download the same file "
      + "again free — it never charges twice for the same file.");
    renderSvgExportCard();
    return true;
  }
  function markSvgExportPaid(rec, found) {
    rec.stage = "paid";
    rec.inscriptionId = found && found.inscription
      ? found.inscription.id : (rec.inscriptionId || null);
    svgExpSave(rec);
    deliverSvgExport(rec);
  }
  function svgExpBtn(label, cls, onClick) {
    var b = document.createElement("button");
    b.type = "button"; b.className = cls;
    b.textContent = label;
    b.addEventListener("click", onClick);
    return b;
  }
  function svgExpDiv(cls, text) {
    var d = document.createElement("div");
    d.className = cls; d.textContent = text;
    return d;
  }
  /* DOM-built only — the portal code carries a standing
   * safe-DOM rule (check-site), this card included. */
  function renderSvgExportCard() {
    var box = $("ka-eng-export");
    if (!box) return;
    while (box.firstChild) box.removeChild(box.firstChild);
    var rec = svgExpRecord();
    if (!rec) { box.hidden = true; return; }
    box.hidden = false;
    box.appendChild(svgExpDiv("ka-card-name",
      "SVG export — 8 KAT + network"));
    box.appendChild(svgExpDiv("fg-help",
      rec.filename + " · " + (rec.svg.length / 1000).toFixed(1)
      + " KB · from the studio. The studio can't save files from "
      + "inside its sandbox, so the portal saves it: pay the 8 KAT "
      + "export fee through FORGE and the file downloads the moment "
      + "the payment confirms. Leave and come back — a paid export "
      + "still delivers, and checking is free: you are never charged "
      + "twice for the same file."));
    if (rec.stage === "awaiting-payment") {
      var row = document.createElement("div");
      row.className = "ka-row";
      row.appendChild(svgExpBtn(
        "Pay 8 KAT + network — release the file", "btn hot",
        paySvgExport));
      row.appendChild(svgExpBtn("Check for my payment (free)", "btn",
        checkSvgExportPaid));
      row.appendChild(svgExpBtn("Cancel — no file", "btn", function () {
        svgExpSave(null); renderSvgExportCard();
        engOut("SVG export cancelled — " + rec.filename
          + " was NOT saved and nothing was charged.");
      }));
      box.appendChild(row);
    } else if (rec.stage === "paying") {
      box.appendChild(svgExpDiv("out",
        "Payment in flight — follow the FORGE lines above. "
        + "Do not pay again."));
    } else if (rec.stage === "paid") {
      box.appendChild(svgExpDiv("out",
        "Paid — inscription " + (rec.inscriptionId || "?")
        + ". Your file is ready."));
      var row2 = document.createElement("div");
      row2.className = "ka-row";
      row2.appendChild(svgExpBtn("Download the SVG", "btn hot",
        function () {
          svgExpDelivered[rec.sha256] = false;
          deliverSvgExport(rec);
        }));
      box.appendChild(row2);
    } else { /* delivered */
      box.appendChild(svgExpDiv("out",
        "Delivered. Need the file again? Downloading the same file "
        + "is free — no new payment."));
      var row3 = document.createElement("div");
      row3.className = "ka-row";
      row3.appendChild(svgExpBtn(
        "Download the same file again — free", "btn", function () {
          portalDownloadFile(rec.filename, rec.svg,
            "image/svg+xml;charset=utf-8");
          engOut("Same file delivered again — " + rec.filename
            + ". No payment: the 8 KAT fee is paid once per file.");
        }));
      row3.appendChild(svgExpBtn("Done — clear this card", "btn",
        function () {
          svgExpSave(null); renderSvgExportCard();
          engOut("SVG export card cleared — " + rec.filename
            + " stays saved on this device.");
        }));
      box.appendChild(row3);
    }
  }
  function checkSvgExportPaid() {
    var rec = svgExpRecord();
    if (!rec) return;
    if (rec.stage === "paid") { deliverSvgExport(rec); return; }
    if (rec.stage === "delivered") { renderSvgExportCard(); return; }
    engOut("Checking the chain for your SVG export payment — free, "
      + "never charges…");
    scanIndex().then(function () {
      var rec2 = svgExpRecord();
      if (!rec2) return;
      var found = findSvgExport(rec2.sha256);
      var a = account();
      if (found && a && found.owner === a) {
        engOut("Payment FOUND — inscription " + found.inscription.id
          + ". Releasing the file now (no new charge).");
        markSvgExportPaid(rec2, found);
      } else if (found) {
        engOut("An export payment for this exact file exists (inscription "
          + found.inscription.id + ") but it belongs to a different "
          + "wallet (" + (found.owner || "unknown") + ") — this wallet "
          + "has not paid for it. Nothing was charged by checking.");
        renderSvgExportCard();
      } else {
        engOut("No confirmed payment found for " + rec2.filename
          + " yet. If you just paid, give the chain a block and check "
          + "again — checking never charges. If you never paid, use the "
          + "Pay button; an unpaid export releases no file.");
        renderSvgExportCard();
      }
    }).catch(function (e) {
      engOut("Payment check failed — " + ((e && e.message) || "UNKNOWN")
        + ". Nothing was charged; try the check again when the gateway "
        + "answers.");
    });
  }
  function waitForSvgExportIndexed(sha, tries) {
    var rec = svgExpRecord();
    if (!rec || rec.sha256 !== sha) return Promise.resolve(false);
    var found = findSvgExport(sha);
    var a = account();
    if (found && a && found.owner === a) {
      markSvgExportPaid(rec, found);
      return Promise.resolve(true);
    }
    if (tries <= 0) return Promise.resolve(false);
    return new Promise(function (res) { setTimeout(res, 3000); })
      .then(function () { return scanIndex(); })
      .then(function () { return waitForSvgExportIndexed(sha, tries - 1); })
      .catch(function () { return false; });
  }
  function paySvgExport() {
    var rec = svgExpRecord();
    if (!rec || rec.stage === "paid" || rec.stage === "delivered") return;
    if (forgeRecovery()) {
      engOut("A funded commit from an earlier flow is still waiting — "
        + "finishing that one first (RETRY REVEAL ONLY). No new charge.");
      retryRevealOnly("SVG export", engOut);
      return;
    }
    if (busy) {
      engOut("A FORGE flow is already working — wait for it to finish. "
        + "The export was not charged.");
      return;
    }
    var a = account();
    if (!a || !/^tkat1p[ac-hj-np-z02-9]{58}$/.test(a)) {
      engOut(claimWalletBlockReason());
      try { if (window.__katWallet && window.__katWallet.openModal) window.__katWallet.openModal(); } catch (e) { /* noop */ }
      return;
    }
    if (!window.__katForge || !window.__katForge.prepare
        || !window.__katForge.signAndBroadcast) {
      engOut("FORGE SIGNING UNAVAILABLE IN THIS BUILD — reload the "
        + "portal and try the export again. Nothing charged.");
      return;
    }
    var found = findSvgExport(rec.sha256);
    if (found && found.owner === a) {
      engOut("This file was already paid for — inscription "
        + found.inscription.id + ". Releasing it now, no new charge "
        + "(RETRY DELIVERY ONLY).");
      markSvgExportPaid(rec, found);
      return;
    }
    if (!window.confirm("Save this studio SVG on KAT TESTNET?\n"
      + rec.filename + " (" + rec.svg.length + " chars)\n"
      + "SVG export fee: 8 KAT flat (800,000,000 Katoshi) to the FORGE fee "
      + "recipient\nPlus the receipt inscription's size fee + network "
      + "fee. The file downloads the moment the payment confirms; a paid "
      + "export interrupted by leaving still delivers on return — never "
      + "charged twice for the same file. Testnet, no value.\n"
      + "Both wallet approvals happen back-to-back up front (1 of 2, "
      + "then 2 of 2).")) {
      engOut("SVG export cancelled at the confirm step — nothing signed "
        + "or broadcast, and no file was released.");
      return;
    }
    rec.stage = "paying"; svgExpSave(rec); renderSvgExportCard();
    var envObj = { p: "katlas", op: "svg-export", engine: rec.engine,
      file: rec.filename, sha256: rec.sha256 };
    forgeRun(envObj, SVG_EXPORT_FEE_SAT,
      "SVG export — " + rec.filename,
      "Export paid — releasing the file.", engOut)
      .then(function (st) {
        var rec2 = svgExpRecord();
        if (!rec2 || rec2.sha256 !== rec.sha256) return;
        if (st && st.stage === "INSCRIBED_CONFIRMED") {
          return waitForSvgExportIndexed(rec.sha256, 12).then(function (ok) {
            var rec3 = svgExpRecord();
            if (!rec3) return;
            if (ok) return; /* delivered inside markSvgExportPaid */
            rec3.stage = "paid"; rec3.inscriptionId = rec3.inscriptionId || null;
            svgExpSave(rec3); renderSvgExportCard();
            engOut("Export payment CONFIRMED but the receipt is not in "
              + "the local index yet — tap 'Download the SVG' on the "
              + "export card in a moment; it will not charge again.");
          });
        }
        rec2.stage = "awaiting-payment"; svgExpSave(rec2);
        renderSvgExportCard();
        engOut("SVG export NOT paid — FORGE stage "
          + (st && st.stage ? st.stage : "UNKNOWN")
          + ". No file was released. If the payment actually confirmed, "
          + "tap 'Check for my payment (free)' on the export card — "
          + "checking never charges.");
      })
      .catch(function (e) {
        var rec2 = svgExpRecord();
        if (rec2 && rec2.sha256 === rec.sha256
            && rec2.stage === "paying") {
          rec2.stage = "awaiting-payment"; svgExpSave(rec2);
        }
        renderSvgExportCard();
        engOut("SVG EXPORT STOPPED — "
          + ((e && e.code) || (e && e.message) || "UNKNOWN")
          + ". No file was released and nothing new was charged by this "
          + "failure. If a commit was funded, the export card's Check "
          + "button finds the payment for free.");
      });
  }
  function handleStudioExport(engine, d) {
    var kind = d.kind, content = d.content;
    if (typeof content !== "string" || content.length === 0) {
      engOut("STUDIO EXPORT REJECTED — the studio sent an empty file. "
        + "Nothing was charged or saved.");
      return;
    }
    if (content.length > 2000000) {
      engOut("STUDIO EXPORT REJECTED — the file is " + content.length
        + " chars, over the 2,000,000-char export cap. Nothing was "
        + "charged or saved.");
      return;
    }
    var filename = String(d.filename || "studio-export")
      .replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 80);
    if (kind === "json") {
      if (!/\.json$/i.test(filename)) filename += ".json";
      portalDownloadFile(filename, content, "application/json;charset=utf-8");
      engOut("JSON export delivered — " + filename + " (" + content.length
        + " chars) saved by the portal. JSON exports are free; only SVG "
        + "exports carry the 8 KAT fee.");
      return;
    }
    if (kind !== "svg") {
      engOut("STUDIO EXPORT REJECTED — unknown export kind '"
        + String(kind) + "'. Nothing was charged or saved.");
      return;
    }
    if (content.indexOf("<svg") < 0) {
      engOut("STUDIO EXPORT REJECTED — the payload is not an SVG "
        + "document. Nothing was charged or saved.");
      return;
    }
    if (!/\.svg$/i.test(filename)) filename += ".svg";
    sha256Hex(content).then(function (sha) {
      if (!sha) {
        engOut("SVG EXPORT STOPPED — this browser could not hash the "
          + "file for its payment receipt. Nothing was charged.");
        return;
      }
      var prev = svgExpRecord();
      if (prev && prev.sha256 !== sha && prev.stage === "paid") {
        engOut("SVG EXPORT HELD — an earlier paid export ("
          + prev.filename + ") is still waiting on its card below. "
          + "Download it first, then export again. Nothing was charged.");
        renderSvgExportCard();
        return;
      }
      if (prev && prev.sha256 === sha && prev.stage === "paid") {
        deliverSvgExport(prev);
        return;
      }
      if (prev && prev.sha256 === sha && prev.stage === "delivered") {
        renderSvgExportCard();
        engOut("That exact SVG was already paid for and delivered — "
          + "the card below downloads it again free. No new charge.");
        return;
      }
      svgExpSave({ engine: engine, filename: filename, svg: content,
        sha256: sha, stage: "awaiting-payment", ts: Date.now(),
        inscriptionId: null });
      renderSvgExportCard();
      engOut("SVG export ready — " + filename + " (" + content.length
        + " chars). It costs 8 KAT + network through FORGE; the file "
        + "downloads the moment the payment confirms. Use the export "
        + "card under the studio to pay, check a payment, or cancel.");
    });
  }
  function maybeRecoverSvgExport() {
    var rec = svgExpRecord();
    if (!rec) { renderSvgExportCard(); return; }
    if (rec.stage === "paying") {
      rec.stage = "awaiting-payment"; svgExpSave(rec);
      engOut("An SVG export payment (" + rec.filename + ") was in "
        + "flight when this page last closed. If it confirmed, 'Check "
        + "for my payment (free)' on the export card finds it and "
        + "releases the file — checking never charges.");
    }
    if (rec.stage === "paid") deliverSvgExport(rec);
    renderSvgExportCard();
  }
  function waitForEngineIndexed(key, tries) {
    var st = eng.spec ? engineCharSpecStatus(eng.id, eng.spec) : null;
    if (st && st.status === "claimed" && st.key === key) {
      renderEnginePanel(); renderCitizens();
      engOut("Citizen CLAIMED in the local index — inscription "
        + st.inscriptionId + " (#" + st.number + ") · owner " + st.owner
        + ". It is yours — find it under My Citizens and in your wallet.");
      return Promise.resolve(st);
    }
    if (tries <= 0) {
      engOut("Reveal confirmed; the local index has not picked the citizen up yet — press Refresh in a few seconds. Nothing to re-sign.");
      return Promise.resolve(st);
    }
    return new Promise(function (res) { setTimeout(res, 15000); })
      .then(function () { return scanIndex(); })
      .then(function () { return waitForEngineIndexed(key, tries - 1); });
  }
  /* Studio bridge (parent side): only the generator iframe's
   * own messages count, and every spec is re-validated here —
   * the iframe is never trusted. A spec that fails validation
   * is NOT dropped silently (the pre-fix behaviour): the
   * failing field is named in the Citizens feedback line and
   * on the panel. A bridge 'error' post (the studio could not
   * read its own state) is likewise named, and a 'ready' post
   * answers the portal's 'get' pings so the watchdog can tell
   * "still loading" from "never coming". */
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("message", function (ev) {
    var d = ev.data;
    if (!d || d.katlasEngineBridge !== 1) return;
    var frame = $("ka-eng-frame");
    if (!frame || ev.source !== frame.contentWindow) return;
    if (!eng.id || d.engine !== eng.id) return;
    if (d.type === "error") {
      eng.lastError = typeof d.error === "string"
        ? d.error.slice(0, 200) : "studio bridge error";
      if (!eng.spec) renderEnginePanel();
      return;
    }
    if (d.type === "ready") {
      if (eng.phase === "loading") eng.phase = "waiting";
      engPing();
      return;
    }
    if (d.type === "export") {
      try { handleStudioExport(d.engine, d); }
      catch (e) {
        engOut("STUDIO EXPORT FAILED — "
          + ((e && e.message) || "UNKNOWN")
          + ". Nothing was charged or saved.");
      }
      return;
    }
    if (!d.spec) return;
    var v = validateEngineSpecVerbose(d.engine, d.spec);
    if (!v.ok) {
      var sig = v.field + "|" + v.reason;
      if (!eng.badSpec || eng.badSpec.sig !== sig) {
        eng.badSpec = { sig: sig, field: v.field, reason: v.reason };
        engOut("STUDIO SPEC REJECTED — " + engineDef(d.engine).title
          + " sent a character this portal cannot claim: " + v.reason
          + ". Nothing claimed. Roll again in the studio; if it repeats, reload the studio.");
      }
      if (!eng.spec) renderEnginePanel();
      return;
    }
    eng.badSpec = null;
    eng.lastError = null;
    if (eng.restore
        && engineSpecKey(eng.id, eng.restore)
           !== engineSpecKey(eng.id, v.spec)) {
      /* the studio booted to its own default while the user
       * had a saved character here — hand the saved one back
       * and keep showing it; the studio's echo of the apply
       * clears eng.restore. */
      var keep = eng.restore;
      eng.spec = keep;
      eng.saved[eng.id] = keep;
      eng.phase = "ready";
      engWatchStop();
      try {
        frame.contentWindow.postMessage(
          { katlasEngineBridge: 1, engine: eng.id, type: "apply",
            spec: keep }, "*");
      } catch (e) { /* noop */ }
      renderEnginePanel();
      return;
    }
    eng.restore = null;
    eng.spec = v.spec;
    eng.saved[eng.id] = v.spec;
    eng.phase = "ready";
    engWatchStop();
    renderEnginePanel();
    });
  }
  function closeEngViewer() {
    var ov = $("ka-eng-viewer");
    if (ov) {
      ov.hidden = true;
      /* the overlay carries inline display:flex, which
       * defeats the hidden attribute — without this the
       * "closed" viewer stayed on screen intercepting every
       * tap (the trap DeWayn hit, 2026-12-26 22:55). */
      ov.style.display = "none";
    }
    var f = $("ka-eng-viewer-frame");
    if (f) f.src = "about:blank";
  }
  /* Full-screen studio viewer for a claimed engine citizen:
   * the character rendered by DeWayn's own engine, loaded with
   * the exact claimed spec (#spec= viewer mode). Close lives
   * at the TOP and the BOTTOM (DeWayn 2026-12-26 22:55 —
   * a full view he cannot close is a trap), plus Escape. */
  function openEngineViewer(engine, spec) {
    var ov = $("ka-eng-viewer");
    if (!ov) {
      ov = document.createElement("div");
      ov.id = "ka-eng-viewer";
      ov.style.cssText = "position:fixed;inset:0;z-index:9990;background:rgba(4,6,10,.94);display:flex;flex-direction:column;padding:10px";
      var bar = document.createElement("div");
      bar.className = "ka-row";
      var title = document.createElement("span");
      title.id = "ka-eng-viewer-title";
      title.className = "ka-card-name";
      var close = document.createElement("button");
      close.type = "button"; close.className = "btn hot";
      close.textContent = "Close";
      close.addEventListener("click", closeEngViewer);
      bar.appendChild(title); bar.appendChild(close);
      var fr = document.createElement("iframe");
      fr.id = "ka-eng-viewer-frame";
      fr.setAttribute("sandbox", "allow-scripts");
      fr.setAttribute("title", "Citizen studio viewer");
      fr.style.cssText = "flex:1;width:100%;border:1px solid #333;border-radius:12px;background:#0b0e14";
      ov.appendChild(bar); ov.appendChild(fr);
      var bar2 = document.createElement("div");
      bar2.className = "ka-row";
      bar2.style.cssText = "margin-top:8px";
      var close2 = document.createElement("button");
      close2.type = "button"; close2.className = "btn hot";
      close2.id = "ka-eng-viewer-close-bottom";
      close2.style.cssText = "flex:1 1 100%;min-height:48px";
      close2.textContent = "Close";
      close2.addEventListener("click", closeEngViewer);
      bar2.appendChild(close2);
      ov.appendChild(bar2);
      document.addEventListener("keydown", function (ev) {
        if (ev.key !== "Escape" || ov.hidden) return;
        var d = $("detail-overlay");
        if (d && !d.hidden) return;
        closeEngViewer();
      });
      document.body.appendChild(ov);
    }
    var t = $("ka-eng-viewer-title");
    if (t) t.textContent = engineDef(engine).title + " — "
      + engineSummary(engine, spec);
    var f2 = $("ka-eng-viewer-frame");
    if (f2) f2.src = "engines/" + engine + ".html#spec="
      + encodeURIComponent(JSON.stringify(spec));
    ov.style.display = "flex";
    ov.hidden = false;
  }
  /* Card for an engine citizen (Citizens list + Browse):
   * rendered honestly — DeWayn's engine title, his catalog
   * trait names, his palette colours as swatches, and the full
   * 3D character one tap away in his own studio. Never a fake
   * voxel portrait. */
  var ENG_SWATCH = {
    "dirty-blocks": {
      skin: ["#6aa84f","#8b9a46","#8e7cc3","#5da9a6","#d4b46a","#d99b72","#8d5524","#94a3b8","#84cc16","#c25959"],
      accent: ["#6dff4f","#facc15","#c084fc","#22d3ee","#f43f5e","#a3e635","#38bdf8","#f472b6"],
      shirtColor: ["#27272a","#0ea5e9","#cbd5e1","#eab308","#ea580c","#4d7c0f","#881337","#4338ca","#713f12","#10b981"],
      pantsColor: ["#1e3a8a","#57534e","#ca8a04","#18181b","#14532d","#581c87","#7c2d12","#475569"] },
    "clowns": {
      skin: ["#f8fafc","#fef3c7","#fed7aa","#d97706","#78350f","#a7f3d0","#bef264","#fbcfe8","#bae6fd","#94a3b8"],
      accent: ["#ef4444","#6dff4f","#a855f7","#06b6d4","#ec4899","#f97316","#facc15","#3b82f6"],
      shirtColor: ["#1e293b","#dc2626","#eab308","#16a34a","#7e22ce","#2563eb","#ea580c","#db2777","#f1f5f9","#0d9488"],
      pantsColor: ["#1d4ed8","#6b21a8","#b91c1c","#ca8a04","#0f172a","#4d7c0f","#be185d","#0f766e"] }
  };
  function engineSwatches(engine, spec) {
    var row = el("div", "ka-row");
    row.style.gap = "4px";
    var table = ENG_SWATCH[engine];
    ["skin", "accent", "shirtColor", "pantsColor"].forEach(function (k) {
      var chip = document.createElement("span");
      var hex = null;
      if (engine === "gpk-blox") hex = spec[k];
      else if (table && table[k]) hex = table[k][spec[k]];
      chip.style.cssText = "display:inline-block;width:22px;height:22px;border-radius:6px;border:1px solid #000;background:"
        + (hex || "#222");
      chip.title = k + ": " + (hex || "?");
      row.appendChild(chip);
    });
    return row;
  }
  function engineCharCard(spec, engine, insc, owner, pending, citizenName) {
    var card = el("div", "ka-card");
    /* the palette swatches are this card's media — they sit
     * in the same fixed-ratio media box as voxel portraits so
     * every citizen card has one uniform shape (2026-12-26
     * card-overflow fix). */
    var media = el("div", "ka-card-media");
    media.appendChild(engineSwatches(engine, spec));
    card.appendChild(media);
    card.appendChild(el("div", "ka-card-name", charDisplayName(citizenName)));
    card.appendChild(el("div", "ka-card-sub",
      engineDef(engine).title + " · Character #"
      + (insc.number !== null && insc.number !== undefined ? insc.number : "—")));
    card.appendChild(el("div", "ka-card-dist", engineSummary(engine, spec)));
    card.appendChild(el("div", pending ? "ka-card-sub pending" : "ka-card-sub gold",
      pending ? "PENDING — claim unconfirmed (mempool)"
        : "Claimed · owner " + (owner || "unknown")));
    var engListing = (!pending && insc && insc.id)
      ? (idx.listings.get(insc.id) || null) : null;
    if (engListing) {
      card.appendChild(el("div", "ka-card-price",
        fmtKat(engListing.priceSat) + " · listed on the Marketplace"));
    }
    var row = el("div", "ka-row");
    var view = document.createElement("button");
    view.type = "button"; view.className = "btn hot";
    view.textContent = "View in studio";
    view.addEventListener("click", function () {
      openEngineViewer(engine, spec);
    });
    row.appendChild(view);
    var viewBtn = document.createElement("button");
    viewBtn.type = "button"; viewBtn.className = "btn";
    viewBtn.textContent = "View claim";
    viewBtn.addEventListener("click", function () {
      if (typeof window.__katOpenInsc === "function") {
        window.__katOpenInsc(insc);
      } else if (typeof window.openInscDetail === "function") {
        window.openInscDetail(insc.id);
      } else {
        out("Citizen claim inscription " + insc.id + ".");
      }
    });
    row.appendChild(viewBtn);
    var me = account();
    if (!pending && owner && me && owner === me && !engListing) {
      var lf = document.createElement("button");
      lf.type = "button"; lf.className = "btn";
      lf.textContent = "List for sale";
      lf.addEventListener("click", function () {
        out("List " + charDisplayName(citizenName) + " for sale — the Marketplace list form opens prefilled with its citizen claim inscription. "
          + CITIZEN_SALE_WARNING
          + " Nothing is listed until you set a price and sign there.");
        gotoMarketList(insc.id,
          "List form prefilled with the citizen claim inscription for "
          + charDisplayName(citizenName) + " (" + insc.id + "). Set your price and tap List — nothing is listed yet. "
          + CITIZEN_SALE_WARNING);
      });
      row.appendChild(lf);
    }
    card.appendChild(row);
    return card;
  }
  function charCardFor(rec, insc, owner, pending) {
    if (rec.engine) {
      return engineCharCard(rec.spec, rec.engine, insc, owner,
        pending, rec.name);
    }
    return charBrowseCard(rec.traits, insc, owner, pending, rec.name);
  }

  function charAvatarFor(address) {
    if (!address) return null;
    var entry = idx.charByOwner.get(address);
    if (!entry) return null;
    var mine = ownerPlotsList(address);
    return { spec: entry.spec, entry: entry,
      plot: mine.length ? mine[0].plot : null,
      atSpawn: !mine.length };
  }
  /* Generator-jump return point (DeWayn 2026-12-26 22:55):
   * "Load in generator" (citizen cards, the plot panel's
   * owner-character row, wallet/city deep links) moves the
   * page to the generator at the top of the Citizens section
   * and left him there — no way back to the list he came
   * from. The first jump records view + scroll; the Back row
   * under the Citizens heading restores both exactly. A
   * manual sub-nav tap clears the return point. */
  var charReturn = null;
  function noteCharReturn() {
    if (!charReturn) {
      charReturn = { y: scrollPos(), view: kaView };
    }
    var row = $("ka-char-back-row");
    if (row) row.hidden = false;
  }
  function charGoBack() {
    var r = charReturn; charReturn = null;
    var row = $("ka-char-back-row");
    if (row) row.hidden = true;
    if (!r) return;
    if (r.view && r.view !== kaView) showKaView(r.view);
    scrollToPos(r.y || 0);
  }
  function clearCharReturn() {
    charReturn = null;
    var row = $("ka-char-back-row");
    if (row) row.hidden = true;
  }
  function openCharacterById(id) {
    noteCharReturn();
    var found = null;
    idx.characters.forEach(function (e) {
      if (e.canonical.inscription.id === id) found = e;
    });
    if (!found) {
      idx.charPending.forEach(function (list) {
        list.forEach(function (p) {
          if (p.inscription.id === id) found = p;
        });
      });
    }
    showKaView("citizens");
    var sec = $("ka-char-sec");
    if (sec && sec.scrollIntoView) sec.scrollIntoView();
    if (found && found.engine) {
      setEngineMode(found.engine);
      eng.spec = validateEngineSpec(found.engine, found.spec);
      if (eng.spec) {
        eng.saved[eng.id] = eng.spec;
        eng.restore = eng.spec;
        eng.phase = "ready";
      }
      renderEnginePanel();
      var fr = engFrame();
      if (fr && fr.contentWindow) {
        try { fr.contentWindow.postMessage({ katlasEngineBridge: 1,
          engine: found.engine,
          type: "apply", spec: found.spec }, "*"); } catch (e) { /* noop */ }
      }
      engOut("Citizen " + id + " — a " + engineDef(found.engine).title
        + " character (" + engineSummary(found.engine, found.spec)
        + "). Its studio above shows it rendered by DeWayn's own engine.");
    } else if (found) {
      setEngineMode(null);
      charLoadSpec(found.spec);
      charOut("Character " + id + " loaded in the generator — "
        + charSummary(found.spec) + ".");
    } else if (idx.ready) {
      charOut("Character inscription " + id
        + " is not in the local index — it may still be confirming. Generate below is free.");
    }
  }

  /* Live 3D preview: the same instanced WebGL2 tech as the
   * city viewer (shared shaders / geometry / texture helpers),
   * one instanced draw for the whole character. Drag rotates,
   * wheel zooms, idle auto-rotate. Adaptive pixel ratio +
   * honest FPS readout; without WebGL2 the 2D portrait canvas
   * stays as the preview (never blank). */
  var CHAR_PR_STEPS = [2, 1.5, 1.25, 1];
  var charGl = { gl: null, prog: null, vao: null, instBuf: null,
    tex: null, count: 0, yaw: 0.55, pitch: -0.14, dist: 15,
    dragging: false, px: 0, py: 0, started: false,
    frames: 0, fpsTs: 0, fps: 0, prLevel: 0, modelKey: null,
    walk: false, blocks: null, spec: null };
  function charGlInit() {
    var cv = $("ka-char-view");
    if (!cv || !cv.getContext) return false;
    if (charGl.gl) return true;
    var gl = null;
    try { gl = cv.getContext("webgl2", { antialias: true }); }
    catch (e) { gl = null; }
    if (!gl || !gl.createShader || !gl.createBuffer || !gl.createProgram) {
      var fb = $("ka-char-nogl");
      if (fb) fb.hidden = false;
      cv.hidden = true;
      return false;
    }
    var prog = cityProgram(gl, CITY_VS, CITY_FS);
    /* Plain near-white texture: the city texture is a building
     * facade (window grid) — a character must render in its
     * true trait colours, so the preview uses a flat texture
     * with the same shader. */
    var tex = null;
    try {
      var tc = document.createElement("canvas");
      tc.width = 4; tc.height = 4;
      var tctx = tc.getContext && tc.getContext("2d");
      if (tctx) {
        tctx.fillStyle = "#f2f2f2"; tctx.fillRect(0, 0, 4, 4);
        tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA,
          gl.UNSIGNED_BYTE, tc);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      }
    } catch (e) { tex = null; }
    if (!prog || !tex) {
      var fb2 = $("ka-char-nogl");
      if (fb2) fb2.hidden = false;
      cv.hidden = true;
      return false;
    }
    function attr(name, size, stride, off, divisor) {
      var loc = gl.getAttribLocation(prog, name);
      if (loc < 0) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
      if (divisor) gl.vertexAttribDivisor(loc, 1);
    }
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    var geo = cityBoxGeometry();
    var gb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, gb);
    gl.bufferData(gl.ARRAY_BUFFER, geo.verts, gl.STATIC_DRAW);
    var ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idxs, gl.STATIC_DRAW);
    attr("pos", 3, 32, 0, 0);
    attr("nor", 3, 32, 12, 0);
    attr("uv", 2, 32, 24, 0);
    var instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    attr("ipos", 3, 36, 0, 1);
    attr("iscale", 3, 36, 12, 1);
    attr("itint", 3, 36, 24, 1);
    gl.bindVertexArray(null);
    gl.useProgram(prog);
    gl.uniform3f(gl.getUniformLocation(prog, "sunDir"), -0.55, 0.62, -0.45);
    gl.uniform3f(gl.getUniformLocation(prog, "fogColor"), 0.10, 0.08, 0.16);
    gl.uniform1f(gl.getUniformLocation(prog, "fogDensity"), 0.0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(prog, "tex"), 0);
    gl.enable(gl.DEPTH_TEST);
    charGl.gl = gl; charGl.prog = prog; charGl.vao = vao;
    charGl.instBuf = instBuf; charGl.tex = tex;
    cv.addEventListener("pointerdown", function (e) {
      charGl.dragging = true; charGl.px = e.clientX; charGl.py = e.clientY;
      if (cv.setPointerCapture) {
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      }
    });
    cv.addEventListener("pointermove", function (e) {
      if (!charGl.dragging) return;
      charGl.yaw += (e.clientX - charGl.px) * 0.01;
      charGl.pitch = Math.max(-0.9, Math.min(0.6,
        charGl.pitch + (e.clientY - charGl.py) * 0.008));
      charGl.px = e.clientX; charGl.py = e.clientY;
    });
    ["pointerup", "pointercancel"].forEach(function (t) {
      cv.addEventListener(t, function () { charGl.dragging = false; });
    });
    cv.addEventListener("wheel", function (e) {
      e.preventDefault();
      charGl.dist = Math.max(9, Math.min(30, charGl.dist + e.deltaY * 0.02));
    }, { passive: false });
    return true;
  }
  function charGlSetModel(spec) {
    if (!spec) return;
    var key = charSpecKey(spec);
    if (!charGlInit()) return;
    if (key !== charGl.modelKey) {
      charGl.blocks = charModel(spec) || [];
      charGl.spec = spec;
      charGl.modelKey = key;
      charGlCompose(0);
    }
    if (!charGl.started) {
      charGl.started = true;
      charGl.fpsTs = 0;
      requestAnimationFrame(charGlFrame);
    }
  }
  /* Compose the instance buffer. Walk mode swings leg and
   * arm blocks around their hip / shoulder pivots (pendulum
   * offset by depth below the pivot, opposite phases per
   * side); idle mode is the static pose — the gentle bob
   * and slow turntable live in the frame loop's camera. */
  function charGlCompose(phase) {
    var gl = charGl.gl;
    if (!gl || !charGl.blocks) return;
    var body = null;
    for (var li = 0; li < CHAR_LAYERS.length; li++) {
      if (CHAR_LAYERS[li].key !== "body") continue;
      for (var oi = 0; oi < CHAR_LAYERS[li].options.length; oi++) {
        if (CHAR_LAYERS[li].options[oi].id === charGl.spec.body) {
          body = CHAR_LAYERS[li].options[oi];
        }
      }
    }
    var legLen = body ? body.legLen : 4;
    var shoulderY = legLen + (body ? body.torsoLen : 5);
    var list = [];
    list.push(0, -0.62, 0, 5.4, 0.24, 3.4, 0.16, 0.15, 0.22);
    charGl.blocks.forEach(function (b) {
      var dx = 0, dy = 0, dz = 0;
      if (charGl.walk) {
        var pivot = -1, side = -1;
        if (b[1] < legLen && b[0] >= 2 && b[0] <= 5 && b[2] <= 2) {
          pivot = legLen; side = b[0] < 4 ? 0 : 1;
        } else if (b[1] >= legLen && b[1] < shoulderY
            && (b[0] <= 1 || b[0] >= 6)) {
          pivot = shoulderY; side = b[0] < 4 ? 0 : 1;
        }
        if (pivot > 0) {
          var depth = Math.max(1, pivot - b[1]);
          var th = 0.55 * Math.sin(phase + (side ? Math.PI : 0));
          dz = Math.sin(th) * depth * 0.8;
          dy = (1 - Math.cos(th)) * depth * 0.45;
        }
      }
      var t = hexRgb(b[3]);
      list.push((b[0] - 3.5) * 0.55, (b[1] + dy) * 0.55,
        (b[2] + dz - 1) * 0.55,
        0.55, 0.55, 0.55, t[0], t[1], t[2]);
      void dx;
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, charGl.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW);
    charGl.count = list.length / 9;
  }
  function charGlFrame(ts) {
    var panel0 = $("panel-katlas");
    var charSec = $("ka-char-sec");
    if (eng.id || (charSec && charSec.hidden)
        || (panel0 && panel0.hidden)) {
      /* 2026-12-26 lag fix: this loop used to reschedule
       * itself BEFORE its hidden check, so it ran forever —
       * including while a Babylon studio was active in the
       * same view, two WebGL loops fighting over the phone's
       * GPU. Now it STOPS (no reschedule) whenever an engine
       * studio is selected, Citizens is left, or the panel
       * hides; charGlSetModel restarts it when the voxel
       * generator is on screen again. One live WebGL context
       * in the generator area at a time. */
      charGl.started = false;
      charGl.raf = 0;
      return;
    }
    charGl.raf = requestAnimationFrame(charGlFrame);
    var gl = charGl.gl, cv = $("ka-char-view");
    if (!gl || !cv) return;
    var panel = $("panel-katlas");
    if (panel && panel.hidden) return;
    charGl.frames++;
    if (ts - charGl.fpsTs >= 500) {
      charGl.fps = Math.round(charGl.frames * 1000
        / Math.max(1, ts - charGl.fpsTs));
      charGl.frames = 0; charGl.fpsTs = ts;
      var fe = $("ka-char-fps");
      if (fe) {
        fe.textContent = "FPS " + charGl.fps + " · " + charGl.count
          + " blocks · drag to rotate, scroll to zoom";
      }
      if (charGl.fps > 0 && charGl.fps < 45
          && charGl.prLevel < CHAR_PR_STEPS.length - 1) charGl.prLevel++;
    }
    if (!charGl.dragging) charGl.yaw += 0.004;
    if (charGl.walk) charGlCompose(ts * 0.0075);
    var w = cv.clientWidth || 300;
    var h = Math.round(w * 0.82);
    var pr = Math.min(window.devicePixelRatio || 1,
      CHAR_PR_STEPS[charGl.prLevel]);
    var bw = Math.max(2, Math.round(w * pr)), bh = Math.max(2, Math.round(h * pr));
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0.05, 0.04, 0.09, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    var cp = Math.cos(charGl.pitch), sp = Math.sin(charGl.pitch);
    var fx = Math.sin(charGl.yaw) * cp, fy = sp, fz = -Math.cos(charGl.yaw) * cp;
    var target = { x: 0, y: 5.2 + Math.sin(ts * 0.0016) * 0.07, z: 0 };
    var cam = { x: target.x - fx * charGl.dist,
      y: target.y - fy * charGl.dist, z: target.z - fz * charGl.dist,
      yaw: charGl.yaw, pitch: charGl.pitch };
    var viewM = cityMatView(new Float32Array(16), cam);
    var projM = cityMatPerspective(new Float32Array(16),
      0.9, cv.width / Math.max(1, cv.height), 0.1, 200);
    gl.useProgram(charGl.prog);
    gl.uniformMatrix4fv(gl.getUniformLocation(charGl.prog, "view"), false, viewM);
    gl.uniformMatrix4fv(gl.getUniformLocation(charGl.prog, "proj"), false, projM);
    gl.bindVertexArray(charGl.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, charGl.count);
  }
  function wireCharacters() {
    renderCharPickers();
    if (!gen.spec) gen.spec = charRandomSpec();
    var g = $("ka-char-gen");
    if (g) g.addEventListener("click", function () {
      gen.spec = charRandomSpec();
      charLoadSpec(gen.spec);
      charOut("Generated a new character — free reroll, nothing on chain. "
        + "Claim it only if you want this exact combination.");
    });
    var c = $("ka-char-claim");
    if (c) c.addEventListener("click", claimCharacter);
    [["ka-eng-tab-voxel", null], ["ka-eng-tab-dirty-blocks", "dirty-blocks"],
     ["ka-eng-tab-clowns", "clowns"], ["ka-eng-tab-gpk-blox", "gpk-blox"]
    ].forEach(function (p) {
      var b = $(p[0]);
      if (b) b.addEventListener("click", function () {
        setEngineMode(p[1]);
        var sec2 = $("ka-char-sec");
        if (sec2 && sec2.scrollIntoView) sec2.scrollIntoView();
      });
    });
    var ec = $("ka-eng-claim");
    if (ec) ec.addEventListener("click", claimEngineCharacter);
    var er = $("ka-eng-reload");
    if (er) er.addEventListener("click", engReload);
    var wk = $("ka-char-walk");
    if (wk) wk.addEventListener("click", function () {
      charGl.walk = !charGl.walk;
      wk.setAttribute("aria-pressed", charGl.walk ? "true" : "false");
      wk.textContent = charGl.walk ? "Stop walk preview" : "Walk preview";
      if (!charGl.walk) charGlCompose(0);
      charOut(charGl.walk
        ? "Walk preview on — the generator figure walks in place."
        : "Walk preview off.");
    });
    renderCharPanel();
  }

  /* ---- voxel viewer (2D canvas isometric, no WebGL needed) ---- */
  var viewer = { plot: null, build: [], neighbors: {}, az: 0.7, scale: 13, cx: 0, cy: 0 };
  function shade(hex, f) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    r = Math.max(0, Math.min(255, Math.round(r * f)));
    g = Math.max(0, Math.min(255, Math.round(g * f)));
    b = Math.max(0, Math.min(255, Math.round(b * f)));
    return "rgb(" + r + "," + g + "," + b + ")";
  }
  function iso(x, y, z) {
    var c = Math.cos(viewer.az), s = Math.sin(viewer.az);
    var rx = x * c - z * s, rz = x * s + z * c;
    return [viewer.cx + rx * viewer.scale, viewer.cy + rz * viewer.scale * 0.5 - y * viewer.scale];
  }
  function drawCube(ctx, x, y, z, color, ox, oz) {
    var S = viewer.scale;
    var t = iso(x + ox, y + 1, z + oz),
      r = iso(x + ox + 1, y, z + oz), b = iso(x + ox + 1, y, z + oz + 1),
      tl = iso(x + ox, y + 1, z + oz + 1), tr = iso(x + ox + 1, y + 1, z + oz);
    ctx.fillStyle = shade(color, 1.15);
    ctx.beginPath(); ctx.moveTo(t[0], t[1]); ctx.lineTo(tr[0], tr[1]); ctx.lineTo(b[0], b[1] - 0); ctx.lineTo(tl[0], tl[1]); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(color, 0.75);
    ctx.beginPath(); ctx.moveTo(tl[0], tl[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] + S); ctx.lineTo(tl[0], tl[1] + S); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(color, 0.55);
    ctx.beginPath(); ctx.moveTo(tr[0], tr[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] + S); ctx.lineTo(tr[0], tr[1] + S); ctx.closePath(); ctx.fill();
    void r;
  }
  function drawViewer() {
    var cv = $("ka-view");
    if (!cv) return;
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) {
      var fb = $("ka-view-fallback");
      if (fb) fb.hidden = false;
      return;
    }
    var W = cv.width, H = cv.height;
    ctx.fillStyle = "#0b0b10";
    ctx.fillRect(0, 0, W, H);
    if (viewer.plot === null) {
      ctx.fillStyle = "#9a9aa5";
      ctx.font = "14px sans-serif";
      ctx.fillText("Open a claimed plot to view its world.", 16, 28);
      return;
    }
    viewer.cx = W / 2; viewer.cy = H * 0.62;
    ctx.strokeStyle = "#233026";
    for (var i = 0; i <= PLOT_W; i += 4) {
      var a = iso(i, 0, 0), b = iso(i, 0, PLOT_W), c = iso(0, 0, i), d = iso(PLOT_W, 0, i);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
    }
    var entries = [];
    viewer.build.forEach(function (e) { entries.push({ e: e, ox: 0, oz: 0, dim: 1 }); });
    Object.keys(viewer.neighbors).forEach(function (key) {
      var nb = viewer.neighbors[key];
      nb.data.forEach(function (e) {
        entries.push({ e: e, ox: nb.dx * (PLOT_W + 2), oz: nb.dz * (PLOT_W + 2), dim: 0.55 });
      });
    });
    entries.sort(function (p, q) {
      var pp = (p.e[0] + p.ox) + (p.e[2] + p.oz) + p.e[1] * 0.01;
      var qq = (q.e[0] + q.ox) + (q.e[2] + q.oz) + q.e[1] * 0.01;
      return pp - qq;
    });
    entries.forEach(function (it) {
      drawCube(ctx, it.e[0], it.e[1], it.e[2],
        it.dim === 1 ? COLOR[it.e[3]] : shade(COLOR[it.e[3]], 0.6), it.ox, it.oz);
    });
    visitors.forEach(function (v) {
      var p = iso(v.x || 16, 0, v.z || 16);
      ctx.fillStyle = "#ffd54a";
      ctx.beginPath(); ctx.arc(p[0], p[1] - 8, 5, 0, 7); ctx.fill();
      ctx.fillStyle = "#e8e8ee";
      ctx.font = "11px sans-serif";
      ctx.fillText(String(v.name || "guest").slice(0, 18), p[0] + 8, p[1] - 6);
    });
    var info = $("ka-view-info");
    if (info) info.textContent = "Plot " + viewer.plot.toLocaleString()
      + " · " + viewer.build.length + " blocks"
      + (Object.keys(viewer.neighbors).length ? " · neighbors shown dimmed" : "")
      + " · drag to orbit · visitors are gateway-relay presence, NOT on-chain";
  }
  /* The portal scrolls inside <main id="main">, not the
   * window (body overflow is hidden) — scroll positions
   * live on that box. */
  function scrollBox() {
    var m = document.getElementById("main");
    if (m && m.scrollHeight > m.clientHeight + 4) return m;
    return null;
  }
  function scrollPos() {
    var b = scrollBox();
    return b ? b.scrollTop : (window.scrollY || 0);
  }
  function scrollToPos(y) {
    var b = scrollBox();
    if (b) b.scrollTop = y;
    window.scrollTo(0, y);
  }
  /* Plot viewer return point (DeWayn 2026-12-26 22:55):
   * opening the viewer scrolls the page to it; closing must
   * put him back at the exact scroll position he came from,
   * not leave him stranded at the bottom of the panel. The
   * first open records the position; re-opens while the
   * viewer is already up keep the original return point. */
  var viewerReturnY = null;
  function closeViewer() {
    stopPresence();
    var sec = $("ka-viewer-sec");
    if (sec) sec.hidden = true;
    out("Viewer closed — back where you were.");
    if (viewerReturnY !== null) {
      var y = viewerReturnY; viewerReturnY = null;
      scrollToPos(y);
    }
  }
  function openViewer(n) {
    var sec = $("ka-viewer-sec");
    if (sec && sec.hidden) viewerReturnY = scrollPos();
    if (sec) sec.hidden = false;
    viewer.plot = n; viewer.build = []; viewer.neighbors = {};
    drawViewer();
    out("Loading plot " + n.toLocaleString() + " build from the local index…");
    buildDataFor(n).then(function (res) {
      if (res && Array.isArray(res.data)) {
        viewer.build = res.data;
        out("Plot " + n.toLocaleString() + " build v" + res.version + " loaded — "
          + viewer.build.length + " blocks. Drag the viewer to orbit.");
      } else {
        viewer.build = [];
        out("Plot " + n.toLocaleString() + " has no build yet — showing the empty plot ground.");
      }
      drawViewer();
      loadNeighbors(n);
    });
    startPresence(n);
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
  }
  function loadNeighbors(n) {
    var x = n % GRID, y = Math.floor(n / GRID);
    var jobs = [];
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
      var nx = x + d[0], ny = y + d[1];
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) return;
      var nn = ny * GRID + nx;
      if (!idx.registry.has(nn)) return;
      jobs.push(buildDataFor(nn).then(function (res) {
        if (res && res.data && res.data.length) {
          viewer.neighbors[nn] = { dx: d[0], dz: d[1], data: res.data.slice(0, 800) };
        }
      }));
    });
    Promise.all(jobs).then(drawViewer);
  }
  function wireViewer() {
    var cv = $("ka-view");
    if (!cv) return;
    var drag = null;
    cv.addEventListener("pointerdown", function (ev) {
      drag = { x: ev.clientX, az: viewer.az };
      if (cv.setPointerCapture) cv.setPointerCapture(ev.pointerId);
    });
    cv.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      viewer.az = drag.az + (ev.clientX - drag.x) * 0.01;
      drawViewer();
    });
    cv.addEventListener("pointerup", function () { drag = null; });
    var vc = $("ka-view-close");
    if (vc) vc.addEventListener("click", closeViewer);
    var vct = $("ka-view-close-top");
    if (vct) vct.addEventListener("click", closeViewer);
  }

  /* ---- KATLAS City: sunset voxel city over the land grid ----
   * Raw WebGL2 instanced rendering (no library, single file):
   * ONE instanced draw for every building in the loaded chunks,
   * one procedural texture atlas, no shadows, no per-frame
   * allocations. Chunks are 4x4 plots around the camera (3x3
   * loaded, rebuilt only when the camera crosses a chunk edge),
   * pixelRatio capped at 2 with adaptive step-down under frame
   * pressure, real FPS readout, and a named 2D-map fallback when
   * WebGL is unavailable or FPS stays under 20 for 5 s.
   * Buildings derive from the local index: real build columns
   * when the build data is already in memory, a deterministic
   * default tower for claimed plots, an empty lot slab for
   * unclaimed; the connected wallet's plots get gold trim. */
  var CITY_CHUNK = 4;              /* plots per chunk edge */
  var CITY_WORLD = 32;             /* world units per plot */
  var city = {
    open: false, gl: null, prog: null, skyProg: null, tex: null,
    instBuf: null, instCount: 0, boxes: [], raf: 0,
    cam: { x: 0, y: 60, z: 0, yaw: 0, pitch: -0.42 },
    keys: {}, chunkKey: "", building: false,
    lastTs: 0, fps: 0, frames: 0, fpsTs: 0, lowTs: 0,
    pr: 1, prLevel: 0, stick: null, look: null, tap: null,
    draftPlot: null, draftData: null,
    center: { x: 5000, y: 5000 }
  };
  var CITY_PR_STEPS = [2, 1.5, 1.25, 1];
  function cityHash(n) {
    var h = (n >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
    h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  function cityOut(lines) {
    var e = $("ka-city-out");
    if (e) e.textContent = (Array.isArray(lines) ? lines : [lines]).join("\n");
  }
  function cityLoadNote(t) {
    var e = $("ka-city-load");
    if (e) e.textContent = t || "";
  }
  /* unit box: 24 verts (pos, normal, uv), 36 indices. Side
   * faces sample the facade half of the atlas, top/bottom the
   * roof half. */
  function cityBoxGeometry() {
    var F = [0.02, 0.02, 0.48, 0.98], R = [0.52, 0.02, 0.98, 0.98];
    var faces = [
      { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uv: F },
      { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uv: F },
      { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], uv: F },
      { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uv: F },
      { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], uv: R },
      { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], uv: R }
    ];
    var verts = [], idxs = [];
    faces.forEach(function (f, fi) {
      var uvs = [[f.uv[0], f.uv[1]], [f.uv[2], f.uv[1]],
        [f.uv[2], f.uv[3]], [f.uv[0], f.uv[3]]];
      f.c.forEach(function (p, i) {
        verts.push(p[0], p[1], p[2], f.n[0], f.n[1], f.n[2],
          uvs[i][0], uvs[i][1]);
      });
      var b = fi * 4;
      idxs.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    return { verts: new Float32Array(verts), idxs: new Uint16Array(idxs) };
  }
  function cityTexture(gl) {
    var cv = document.createElement("canvas");
    cv.width = 256; cv.height = 128;
    var c = cv.getContext && cv.getContext("2d");
    if (!c) return null;
    /* facade (left half): warm-dark wall, lit window grid */
    c.fillStyle = "#232733"; c.fillRect(0, 0, 128, 128);
    var rnd = rng(1234567);
    for (var wy = 0; wy < 10; wy++) {
      for (var wx = 0; wx < 6; wx++) {
        var lit = rnd();
        c.fillStyle = lit > 0.55 ? "#ffd9a0" : (lit > 0.3 ? "#8a5a30" : "#141821");
        c.fillRect(8 + wx * 20, 8 + wy * 12, 11, 7);
      }
    }
    /* roof (right half) */
    c.fillStyle = "#3b404c"; c.fillRect(128, 0, 128, 128);
    c.fillStyle = "#31363f"; c.fillRect(140, 12, 104, 104);
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA,
      gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  function cityShader(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
    return s;
  }
  function cityProgram(gl, vs, fs) {
    var p = gl.createProgram();
    var a = cityShader(gl, gl.VERTEX_SHADER, vs);
    var b = cityShader(gl, gl.FRAGMENT_SHADER, fs);
    if (!a || !b) return null;
    gl.attachShader(p, a); gl.attachShader(p, b);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    return p;
  }
  var CITY_VS = [
    "attribute vec3 pos; attribute vec3 nor; attribute vec2 uv;",
    "attribute vec3 ipos; attribute vec3 iscale; attribute vec3 itint;",
    "uniform mat4 view; uniform mat4 proj; uniform vec3 sunDir;",
    "varying vec2 vuv; varying vec3 vtint; varying float vlight;",
    "varying float vdist;",
    "void main(){ vec3 wp = ipos + pos * iscale;",
    "vec4 mv = view * vec4(wp, 1.0);",
    "gl_Position = proj * mv; vuv = uv; vtint = itint;",
    "vlight = 0.42 + 0.58 * max(dot(nor, sunDir), 0.0);",
    "vdist = -mv.z; }"
  ].join("\n");
  var CITY_FS = [
    "precision mediump float;",
    "varying vec2 vuv; varying vec3 vtint; varying float vlight;",
    "varying float vdist;",
    "uniform sampler2D tex; uniform vec3 fogColor; uniform float fogDensity;",
    "void main(){ vec4 t = texture2D(tex, vuv);",
    "vec3 col = t.rgb * vtint * vlight;",
    "float f = 1.0 - exp(-fogDensity * fogDensity * vdist * vdist);",
    "col = mix(col, fogColor, clamp(f, 0.0, 1.0));",
    "gl_FragColor = vec4(col, 1.0); }"
  ].join("\n");
  var CITY_SKY_VS = [
    "attribute vec2 spos;",
    "varying float vh;",
    "void main(){ gl_Position = vec4(spos, 0.999, 1.0); vh = spos.y; }"
  ].join("\n");
  var CITY_SKY_FS = [
    "precision mediump float;",
    "varying float vh;",
    "void main(){ vec3 top = vec3(0.13, 0.06, 0.28);",
    "vec3 mid = vec3(0.85, 0.32, 0.22);",
    "vec3 low = vec3(1.0, 0.62, 0.30);",
    "vec3 col = vh > 0.0 ? mix(mid, top, pow(vh, 0.62))",
    "  : mix(mid, low, pow(-vh, 0.7));",
    "gl_FragColor = vec4(col, 1.0); }"
  ].join("\n");
  function cityMatPerspective(out, fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) * nf; out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = 2 * far * near * nf; out[15] = 0;
    return out;
  }
  var cityViewM = new Float32Array(16), cityProjM = new Float32Array(16);
  function cityMatView(out, cam) {
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var fx = Math.sin(cam.yaw) * cp, fy = sp, fz = -Math.cos(cam.yaw) * cp;
    /* right = normalize(cross(forward, up)) */
    var rx = -fz, ry = 0, rz = fx;
    var rl = Math.sqrt(rx * rx + rz * rz) || 1; rx /= rl; rz /= rl;
    /* true up = cross(right, forward) */
    var ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    out[0] = rx; out[1] = ux; out[2] = -fx; out[3] = 0;
    out[4] = ry; out[5] = uy; out[6] = -fy; out[7] = 0;
    out[8] = rz; out[9] = uz; out[10] = -fz; out[11] = 0;
    out[12] = -(rx * cam.x + ry * cam.y + rz * cam.z);
    out[13] = -(ux * cam.x + uy * cam.y + uz * cam.z);
    out[14] = fx * cam.x + fy * cam.y + fz * cam.z;
    out[15] = 1;
    return out;
  }
  function hexRgb(hex) {
    return [parseInt(hex.slice(1, 3), 16) / 255,
      parseInt(hex.slice(3, 5), 16) / 255,
      parseInt(hex.slice(5, 7), 16) / 255];
  }
  /* Append one building instance (and its raycast box). */
  function cityPush(list, boxes, plot, wx, y0, wz, sx, sy, sz, tint) {
    list.push(wx, y0, wz, sx, sy, sz, tint[0], tint[1], tint[2]);
    boxes.push({ plot: plot, x0: wx, y0: y0, z0: wz,
      x1: wx + sx, y1: y0 + sy, z1: wz + sz });
  }
  function cityPlotInstances(list, boxes, n) {
    var c = coordsOf(n), wx = c.x * CITY_WORLD, wz = c.y * CITY_WORLD;
    var v = plotView(n), me = account();
    var mine = !!(me && v.owner === me);
    var entry = idx.registry.get(n);
    var built = null;
    if (city.draftPlot === n && city.draftData) {
      /* Editor "Preview in City": the unpublished draft stands
       * in for the published build on this plot only. */
      built = city.draftData;
    } else if (entry && entry.builds.length) {
      var latest = entry.builds[entry.builds.length - 1];
      if (latest.build.data) built = latest.build.data;
      else if (idx.buildData.has(latest.inscription.id)) {
        built = idx.buildData.get(latest.inscription.id);
      }
    }
    /* ground lot for every plot */
    var lotTint = v.status === "claimed" ? [0.32, 0.28, 0.26]
      : v.status === "pending" ? [0.36, 0.22, 0.10]
      : v.status === "available" ? [0.16, 0.24, 0.16] : [0.10, 0.10, 0.13];
    cityPush(list, boxes, n, wx + 1, -0.4, wz + 1, 30, 0.4, 30, lotTint);
    if (built && built.length) {
      var top = {};
      built.forEach(function (e) {
        var k = e[0] + "," + e[2];
        if (!top[k] || e[1] > top[k].y) top[k] = { y: e[1], id: e[3] };
      });
      var keys = Object.keys(top), stride = Math.max(1, Math.ceil(keys.length / 384));
      for (var i = 0; i < keys.length; i += stride) {
        var parts = keys[i].split(","), bx = Number(parts[0]), bz = Number(parts[1]);
        var cell = top[keys[i]];
        var tint = hexRgb(COLOR[cell.id] || "#8d8d93");
        if (mine) { tint[0] = Math.min(1, tint[0] + 0.25); tint[1] = Math.min(1, tint[1] + 0.18); }
        cityPush(list, boxes, n, wx + bx, 0, wz + bz, 1, cell.y + 1, 1, tint);
      }
      return;
    }
    if (v.status === "claimed") {
      var h = 6 + Math.floor(cityHash(n) * 15);
      var tint2 = mine ? [1.15, 0.92, 0.38] : [0.92, 0.80, 0.70];
      cityPush(list, boxes, n, wx + 7, 0, wz + 7, 18, h, 18, tint2);
      if (mine) cityPush(list, boxes, n, wx + 6, h, wz + 6, 20, 0.7, 20,
        [1.3, 1.05, 0.30]);
      return;
    }
    if (v.status === "pending") {
      cityPush(list, boxes, n, wx + 10, 0, wz + 10, 12, 3, 12,
        [1.1, 0.55, 0.12]);
    }
  }
  async function cityBuildChunks(force) {
    if (city.building || !city.gl) return;
    var camChunkX = Math.floor(city.cam.x / (CITY_CHUNK * CITY_WORLD));
    var camChunkZ = Math.floor(city.cam.z / (CITY_CHUNK * CITY_WORLD));
    var key = camChunkX + "," + camChunkZ;
    if (!force && key === city.chunkKey) return;
    city.building = true;
    var chunks = [];
    for (var dz = -1; dz <= 1; dz++) {
      for (var dx = -1; dx <= 1; dx++) chunks.push([camChunkX + dx, camChunkZ + dz]);
    }
    var list = [], boxes = [];
    for (var ci = 0; ci < chunks.length; ci++) {
      var cx = chunks[ci][0], cz = chunks[ci][1];
      var dName = districtOf(Math.max(0, Math.min(GRID - 1, cx * CITY_CHUNK)),
        Math.max(0, Math.min(GRID - 1, cz * CITY_CHUNK))).name;
      cityLoadNote("Loading chunk " + (ci + 1) + "/" + chunks.length + " — " + dName + "…");
      for (var pz = 0; pz < CITY_CHUNK; pz++) {
        for (var px = 0; px < CITY_CHUNK; px++) {
          var gx = cx * CITY_CHUNK + px, gy = cz * CITY_CHUNK + pz;
          if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
          cityPlotInstances(list, boxes, plotNumber(gx, gy));
        }
      }
      await new Promise(function (r) { setTimeout(r, 0); });
    }
    /* The connected wallet's claimed character stands as
     * their avatar on their first owned plot — or at spawn
     * (the genesis centre) when they own no plot. */
    city.avatar = null;
    city.avatarRange = null;
    var av = charAvatarFor(account());
    if (av && pres.active && av.entry
        && av.entry.canonical.inscription.id === pres.characterId) {
      /* my citizen renders live through presence instead */
      av = null;
    }
    if (av) {
      var avPlot = av.plot !== null && av.plot !== undefined
        ? av.plot : plotNumber(city.center.x, city.center.y);
      var ac = coordsOf(avPlot);
      var awx = ac.x * CITY_WORLD, awz = ac.y * CITY_WORLD;
      var avModel = charModel(av.spec) || [];
      var avStart = list.length / 9;
      avModel.forEach(function (b) {
        cityPush(list, boxes, avPlot,
          awx + 11 + (b[0] - 3.5) * 0.6, b[1] * 0.6,
          awz + 13 + (b[2] - 1) * 0.6,
          0.6, 0.6, 0.6, hexRgb(b[3]));
      });
      city.avatar = { plot: avPlot, blocks: avModel.length,
        atSpawn: av.atSpawn, spec: av.spec };
      city.avatarRange = { start: avStart, count: avModel.length,
        base: null };
    }
    var gl = city.gl;
    var data = new Float32Array(list);
    if (!city.instBuf) city.instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, city.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    city.instCount = data.length / 9;
    if (city.avatarRange) {
      city.avatarRange.base = data.slice(
        city.avatarRange.start * 9,
        (city.avatarRange.start + city.avatarRange.count) * 9);
    }
    city.boxes = boxes;
    city.chunkKey = key;
    city.building = false;
    cityLoadNote(chunks.length + " chunks · " + city.instCount.toLocaleString()
      + " buildings · " + districtOf(city.center.x, city.center.y).name);
  }
  function cityResize() {
    var cv = $("ka-city");
    if (!cv) return;
    var w = cv.clientWidth || 720;
    var h = Math.round(w * 9 / 16);
    var pr = Math.min(window.devicePixelRatio || 1, CITY_PR_STEPS[city.prLevel]);
    var bw = Math.max(2, Math.round(w * pr)), bh = Math.max(2, Math.round(h * pr));
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
  }
  function cityFrame(ts) {
    if (!city.open) return;
    city.raf = requestAnimationFrame(cityFrame);
    var gl = city.gl;
    if (!gl) return;
    var dt = city.lastTs ? Math.min(0.05, (ts - city.lastTs) / 1000) : 0.016;
    city.lastTs = ts;
    /* fps bookkeeping + adaptive quality (no allocs) */
    city.frames++;
    if (ts - city.fpsTs >= 500) {
      city.fps = Math.round(city.frames * 1000 / Math.max(1, ts - city.fpsTs));
      city.frames = 0; city.fpsTs = ts;
      var fe = $("ka-city-fps");
      if (fe) fe.textContent = "FPS " + city.fps + " · " + city.instCount.toLocaleString() + " buildings";
      if (city.fps > 0 && city.fps < 45 && city.prLevel < CITY_PR_STEPS.length - 1) {
        city.prLevel++; cityResize();
      }
      if (city.fps > 0 && city.fps < 20) {
        city.lowTs += 0.5;
        if (city.lowTs >= 5) {
          cityOut("Frame rate is under 20 FPS on this device — the city is heavy here. "
            + "Quality already stepped down. Use “Back to 2D map” for the full map "
            + "(gold = yours, red = claimed, green = unlocked, dark = locked, orange = pending).");
          city.lowTs = -100000; /* say it once */
        }
      } else city.lowTs = 0;
    }
    /* movement */
    var sp = ((city.keys.ShiftLeft || city.keys.ShiftRight) ? 78 : 30) * dt;
    var cp = Math.cos(city.cam.pitch);
    var fx = Math.sin(city.cam.yaw) * cp, fz = -Math.cos(city.cam.yaw) * cp;
    var rx = -fz, rz = fx;
    var mx = 0, mz = 0, my = 0;
    if (city.keys.KeyW || city.keys.ArrowUp) { mx += fx; mz += fz; }
    if (city.keys.KeyS || city.keys.ArrowDown) { mx -= fx; mz -= fz; }
    if (city.keys.KeyD || city.keys.ArrowRight) { mx += rx; mz += rz; }
    if (city.keys.KeyA || city.keys.ArrowLeft) { mx -= rx; mz -= rz; }
    if (city.keys.KeyR || city.keys.KeyE) my += 1;
    if (city.keys.KeyF || city.keys.KeyQ) my -= 1;
    if (city.stick) { mx += fx * -city.stick.dy + rx * city.stick.dx; mz += fz * -city.stick.dy + rz * city.stick.dx; }
    var ml = Math.sqrt(mx * mx + mz * mz);
    if (ml > 0.001) { city.cam.x += mx / ml * sp; city.cam.z += mz / ml * sp; }
    city.cam.y += my * sp;
    city.cam.x = Math.max(-64, Math.min(GRID * CITY_WORLD + 64, city.cam.x));
    city.cam.z = Math.max(-64, Math.min(GRID * CITY_WORLD + 64, city.cam.z));
    city.cam.y = Math.max(3, Math.min(400, city.cam.y));
    cityResize();
    cityBuildChunks(false);
    /* render: sky quad, then one instanced draw */
    var cv = $("ka-city");
    gl.viewport(0, 0, cv.width, cv.height);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(city.skyProg);
    gl.bindVertexArray(city.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(city.prog);
    gl.bindVertexArray(city.vao);
    cityMatView(cityViewM, city.cam);
    cityMatPerspective(cityProjM, 1.13, cv.width / Math.max(1, cv.height), 0.5, 1400);
    gl.uniformMatrix4fv(city.uView, false, cityViewM);
    gl.uniformMatrix4fv(city.uProj, false, cityProjM);
    /* Idle bob for the standing city avatar: only its own
     * instance range is re-uploaded (bufferSubData), the
     * buildings stay static. The avatar stands on its plot
     * (it does not walk in this build), so no limb swing
     * applies in the city — the walk cycle lives in the
     * generator preview. */
    if (city.avatarRange && city.avatarRange.base && city.instBuf) {
      var ar = city.avatarRange;
      var upd = Float32Array.from(ar.base);
      var bob = Math.sin(ts * 0.0016) * 0.12;
      for (var ai = 0; ai < ar.count; ai++) upd[ai * 9 + 1] += bob;
      gl.bindBuffer(gl.ARRAY_BUFFER, city.instBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, ar.start * 9 * 4, upd);
    }
    if (city.instCount) gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, city.instCount);
    presDrawCitizens(ts, dt);
  }
  function cityRaycast(clientX, clientY) {
    var cv = $("ka-city");
    if (!cv || !city.boxes.length) return;
    var r = cv.getBoundingClientRect();
    var nx = ((clientX - r.left) / r.width) * 2 - 1;
    var ny = 1 - ((clientY - r.top) / r.height) * 2;
    var cp = Math.cos(city.cam.pitch), sp2 = Math.sin(city.cam.pitch);
    var fx = Math.sin(city.cam.yaw) * cp, fy = sp2, fz = -Math.cos(city.cam.yaw) * cp;
    var rx = -fz, ry = 0, rz = fx;
    var rl = Math.sqrt(rx * rx + rz * rz) || 1; rx /= rl; rz /= rl;
    var ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    var t = Math.tan(1.13 / 2), asp = r.width / Math.max(1, r.height);
    var dx = fx + rx * nx * t * asp + ux * ny * t;
    var dy = fy + ry * nx * t * asp + uy * ny * t;
    var dz = fz + rz * nx * t * asp + uz * ny * t;
    var dl = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= dl; dy /= dl; dz /= dl;
    var ox = city.cam.x, oy = city.cam.y, oz = city.cam.z;
    var best = null, bestT = Infinity;
    for (var i = 0; i < city.boxes.length; i++) {
      var b = city.boxes[i], tmin = 0, tmax = Infinity, ok = true;
      var axes = [[ox, dx, b.x0, b.x1], [oy, dy, b.y0, b.y1], [oz, dz, b.z0, b.z1]];
      for (var a = 0; a < 3 && ok; a++) {
        var o = axes[a][0], d = axes[a][1], mn = axes[a][2], mx2 = axes[a][3];
        if (Math.abs(d) < 1e-8) { if (o < mn || o > mx2) ok = false; }
        else {
          var t1 = (mn - o) / d, t2 = (mx2 - o) / d;
          if (t1 > t2) { var tmp = t1; t1 = t2; t2 = tmp; }
          if (t1 > tmin) tmin = t1;
          if (t2 < tmax) tmax = t2;
          if (tmin > tmax) ok = false;
        }
      }
      if (ok && tmin > 0.5 && tmin < bestT) { bestT = tmin; best = b; }
    }
    if (!best) { cityOut("No building there — tap a building to open its plot card."); return; }
    var v = plotView(best.plot);
    var card = $("ka-city-card");
    if (!card || !v) return;
    card.textContent = "";
    card.appendChild(el("div", null,
      "Plot " + v.x.toLocaleString() + ", " + v.y.toLocaleString()
      + " · " + v.district));
    card.appendChild(el("div", null,
      "Status: " + statusText(v)
      + (v.owner ? " · owner " + v.owner : "")));
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn hot";
    btn.textContent = "Open plot card";
    btn.addEventListener("click", function () {
      closeCity();
      centerOn(v.x, v.y, Math.min(view.span, 141));
      selectPlot(v.plot);
      var m = $("ka-map");
      if (m && m.scrollIntoView) m.scrollIntoView({ block: "start" });
    });
    card.appendChild(btn);
    card.hidden = false;
  }
  function cityGlInit() {
    var cv = $("ka-city");
    if (!cv || !cv.getContext) return null;
    var gl = null;
    try { gl = cv.getContext("webgl2", { antialias: false, powerPreference: "high-performance" }); }
    catch (e) { gl = null; }
    if (!gl || !gl.createShader || !gl.createBuffer || !gl.createProgram) return null;
    return gl;
  }
  function openCity() {
    var sec = $("ka-city-sec");
    if (sec) sec.hidden = false;
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
    var gl = city.gl || cityGlInit();
    if (!gl) {
      cityOut("3D CITY UNAVAILABLE — WebGL2 is not supported on this device/browser, "
        + "so the city cannot render here. Nothing is blanked out on purpose: "
        + "use the 2D map above (gold = yours, red = claimed, green = unlocked, "
        + "dark = locked, orange = claim pending).");
      var cv0 = $("ka-city");
      if (cv0) cv0.style.display = "none";
      return;
    }
    var cv = $("ka-city");
    if (cv) cv.style.display = "";
    if (!city.prog) {
      city.gl = gl;
      city.prog = cityProgram(gl, CITY_VS, CITY_FS);
      city.skyProg = cityProgram(gl, CITY_SKY_VS, CITY_SKY_FS);
      city.tex = cityTexture(gl);
      if (!city.prog || !city.skyProg || !city.tex) {
        cityOut("3D CITY UNAVAILABLE — the graphics setup failed on this device. "
          + "Use the 2D map above; no plot data is affected.");
        city.gl = null;
        return;
      }
      function attr(prog, name, size, stride, off, divisor) {
        var loc = gl.getAttribLocation(prog, name);
        if (loc < 0) return;
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
        if (divisor) gl.vertexAttribDivisor(loc, 1);
      }
      /* city VAO: static box geometry + instanced attribs */
      city.vao = gl.createVertexArray();
      gl.bindVertexArray(city.vao);
      var geo = cityBoxGeometry();
      var gb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, gb);
      gl.bufferData(gl.ARRAY_BUFFER, geo.verts, gl.STATIC_DRAW);
      var ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idxs, gl.STATIC_DRAW);
      attr(city.prog, "pos", 3, 32, 0, 0);
      attr(city.prog, "nor", 3, 32, 12, 0);
      attr(city.prog, "uv", 2, 32, 24, 0);
      city.instBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, city.instBuf);
      attr(city.prog, "ipos", 3, 36, 0, 1);
      attr(city.prog, "iscale", 3, 36, 12, 1);
      attr(city.prog, "itint", 3, 36, 24, 1);
      /* sky VAO: one fullscreen triangle */
      city.skyVao = gl.createVertexArray();
      gl.bindVertexArray(city.skyVao);
      var sb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, sb);
      gl.bufferData(gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      attr(city.skyProg, "spos", 2, 0, 0, 0);
      gl.bindVertexArray(null);
      /* citizens VAO: same geometry, own instanced buffer */
      city.presVao = gl.createVertexArray();
      gl.bindVertexArray(city.presVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gb);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      attr(city.prog, "pos", 3, 32, 0, 0);
      attr(city.prog, "nor", 3, 32, 12, 0);
      attr(city.prog, "uv", 2, 32, 24, 0);
      city.presBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, city.presBuf);
      gl.bufferData(gl.ARRAY_BUFFER,
        new Float32Array(PRES_MAX_CITIZENS * PRES_SLOT_BLOCKS * 9),
        gl.DYNAMIC_DRAW);
      attr(city.prog, "ipos", 3, 36, 0, 1);
      attr(city.prog, "iscale", 3, 36, 12, 1);
      attr(city.prog, "itint", 3, 36, 24, 1);
      gl.bindVertexArray(null);
      city.uView = gl.getUniformLocation(city.prog, "view");
      city.uProj = gl.getUniformLocation(city.prog, "proj");
      gl.useProgram(city.prog);
      gl.uniform3f(gl.getUniformLocation(city.prog, "sunDir"), -0.55, 0.62, -0.45);
      gl.uniform3f(gl.getUniformLocation(city.prog, "fogColor"), 0.98, 0.48, 0.26);
      gl.uniform1f(gl.getUniformLocation(city.prog, "fogDensity"), 0.0016);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, city.tex);
      gl.uniform1i(gl.getUniformLocation(city.prog, "tex"), 0);
      gl.enable(gl.DEPTH_TEST);
    }
    /* camera over the district the map is centred on */
    var ccx = view.ox + Math.floor(view.span / 2);
    var ccy = view.oy + Math.floor(view.span / 2);
    var dist = districtOf(Math.max(0, Math.min(GRID - 1, ccx)),
      Math.max(0, Math.min(GRID - 1, ccy)));
    city.center = { x: dist.x0 + 50, y: dist.y0 + 50 };
    city.cam.x = city.center.x * CITY_WORLD;
    city.cam.z = city.center.y * CITY_WORLD + 150;
    city.cam.y = 52; city.cam.yaw = 0; city.cam.pitch = -0.42;
    city.open = true; city.chunkKey = ""; city.lowTs = 0;
    city.prLevel = 0; city.fpsTs = 0; city.frames = 0; city.lastTs = 0;
    cityOut("Entering the city over " + dist.name + " — chunks load around you. "
      + "Buildings: real build data when loaded, default towers for claimed plots, "
      + "empty lots otherwise. Testnet, no value.");
    cityResize();
    cityBuildChunks(true);
    cancelAnimationFrame(city.raf);
    city.raf = requestAnimationFrame(cityFrame);
  }
  function closeCity() {
    if (pres.active) presLeave();
    city.open = false;
    city.draftPlot = null; city.draftData = null; city.chunkKey = "";
    cancelAnimationFrame(city.raf);
    if (document.exitPointerLock) document.exitPointerLock();
    var sec = $("ka-city-sec");
    if (sec) sec.hidden = true;
    var card = $("ka-city-card");
    if (card) card.hidden = true;
    cityOut("City closed — back to the 2D map.");
  }
  function wireCity() {
    var enter = $("ka-city-enter");
    if (enter) enter.addEventListener("click", openCity);
    var joinBtn = $("ka-city-join");
    if (joinBtn) joinBtn.addEventListener("click", presJoin);
    var ghostBtn = $("ka-city-join-ghost");
    if (ghostBtn) ghostBtn.addEventListener("click", presGhostJoin);
    var genBtn = $("ka-city-gen-citizen");
    if (genBtn) genBtn.addEventListener("click", function () {
      showKaView("citizens");
    });
    var leaveBtn = $("ka-city-leave");
    if (leaveBtn) leaveBtn.addEventListener("click", function () {
      presLeave();
    });
    var close = $("ka-city-close");
    if (close) close.addEventListener("click", closeCity);
    wireWalk();
    var cv = $("ka-city");
    if (!cv) return;
    cv.addEventListener("pointerdown", function (ev) {
      city.tap = { x: ev.clientX, y: ev.clientY, ts: Date.now(), moved: false };
      if (ev.pointerType === "touch") {
        if (ev.clientX < cv.getBoundingClientRect().left + cv.clientWidth * 0.45
            && !city.stick) {
          var stick = $("ka-city-stick");
          var rect = cv.getBoundingClientRect();
          city.stick = { id: ev.pointerId, ox: ev.clientX, oy: ev.clientY, dx: 0, dy: 0 };
          if (stick) {
            stick.style.display = "block";
            stick.style.left = (ev.clientX - rect.left - 52) + "px";
            stick.style.top = (ev.clientY - rect.top - 52) + "px";
          }
        } else if (!city.look) {
          city.look = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
        }
      }
      if (cv.setPointerCapture) { try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ } }
    });
    cv.addEventListener("pointermove", function (ev) {
      if (city.tap && (Math.abs(ev.clientX - city.tap.x) + Math.abs(ev.clientY - city.tap.y)) > 8) {
        city.tap.moved = true;
      }
      if (city.stick && ev.pointerId === city.stick.id) {
        city.stick.dx = Math.max(-1, Math.min(1, (ev.clientX - city.stick.ox) / 46));
        city.stick.dy = Math.max(-1, Math.min(1, (ev.clientY - city.stick.oy) / 46));
        var nub = $("ka-city-nub");
        if (nub) nub.style.transform = "translate(" + (city.stick.dx * 28) + "px," + (city.stick.dy * 28) + "px)";
      } else if (city.look && ev.pointerId === city.look.id) {
        city.cam.yaw -= (ev.clientX - city.look.x) * 0.0052;
        city.cam.pitch = Math.max(-1.35, Math.min(1.35,
          city.cam.pitch - (ev.clientY - city.look.y) * 0.0052));
        city.look.x = ev.clientX; city.look.y = ev.clientY;
      }
    });
    function cityPointerEnd(ev) {
      if (city.stick && ev.pointerId === city.stick.id) {
        city.stick = null;
        var stick = $("ka-city-stick");
        if (stick) stick.style.display = "none";
        var nub = $("ka-city-nub");
        if (nub) nub.style.transform = "";
      }
      if (city.look && ev.pointerId === city.look.id) city.look = null;
      if (city.tap && ev.pointerId !== (city.stick && city.stick.id)) {
        var wasTap = !city.tap.moved && (Date.now() - city.tap.ts) < 350;
        var tx = city.tap.x, ty = city.tap.y;
        city.tap = null;
        if (wasTap && city.open && document.pointerLockElement !== cv) {
          cityRaycast(tx, ty);
        }
      }
    }
    cv.addEventListener("pointerup", cityPointerEnd);
    cv.addEventListener("pointercancel", cityPointerEnd);
    cv.addEventListener("click", function () {
      if (city.open && window.matchMedia
          && window.matchMedia("(pointer: fine)").matches
          && document.pointerLockElement !== cv
          && cv.requestPointerLock) {
        try { cv.requestPointerLock(); } catch (e) { /* noop */ }
      } else if (city.open && document.pointerLockElement === cv) {
        var r = cv.getBoundingClientRect();
        cityRaycast(r.left + r.width / 2, r.top + r.height / 2);
      }
    });
    document.addEventListener("mousemove", function (ev) {
      if (!city.open || document.pointerLockElement !== cv) return;
      city.cam.yaw -= (ev.movementX || 0) * 0.0026;
      city.cam.pitch = Math.max(-1.35, Math.min(1.35,
        city.cam.pitch - (ev.movementY || 0) * 0.0026));
    });
    document.addEventListener("keydown", function (ev) {
      if (!city.open) return;
      city.keys[ev.code] = true;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].indexOf(ev.code) >= 0) {
        ev.preventDefault();
      }
    });
    document.addEventListener("keyup", function (ev) {
      city.keys[ev.code] = false;
    });
  }

  /* ---- plot viewer presence (read-only) ----
   * The 2D plot viewer shows the citizens the VISITING relay
   * currently places on this plot. Read-only: nobody appears
   * here without a signed city session (below). */
  function startPresence(n) {
    stopPresence();
    var beat = function () {
      get("/katlas/presence?plot=" + n).then(function (res) {
        visitors = (res.data && res.data.visitors || [])
          .filter(function (v) { return v.id !== presenceId; });
        drawViewer();
      });
    };
    beat();
    presenceTimer = setInterval(beat, 5000);
  }
  function stopPresence() {
    if (presenceTimer) clearInterval(presenceTimer);
    presenceTimer = null;
    visitors = [];
  }

  /* ---- KATLAS VISITING / PRESENCE v1 (2026-12-26) ----
   * Mirror of src/katlas-presence.js (the gateway engine) and
   * src/web-wallet.js (the signer): the canonical signed
   * texts below must agree byte-for-byte with both — tests
   * cross-check. Live presence is OFF-CHAIN: the gateway
   * relays wallet-signed presence messages; it holds no keys
   * and writes nothing to the chain. Your citizen IS your
   * identity — the JOIN is signed by the wallet that owns the
   * character inscription and binds an ephemeral session key
   * (created inside the wallet wiring) that signs heartbeats.
   * Visits are FREE. Per-plot access (Open / Invite only /
   * Closed) is the owner's signed statement; unset = Open.
   * If the relay is unreachable the city still works and the
   * status line says so — citizens are never faked. */
  function presFmt(v) { return (Math.round(v * 1000) / 1000).toFixed(3); }
  function presJoinText(character, address, session, ts) {
    return ["KATLAS PRESENCE JOIN v1", "chain:kat-testnet",
      "character:" + character, "address:" + address,
      "session:" + session, "ts:" + ts].join("\n");
  }
  function presMoveText(session, seq, x, z, ts) {
    return ["KATLAS PRESENCE MOVE v1", "chain:kat-testnet",
      "session:" + session, "seq:" + seq,
      "x:" + presFmt(x), "z:" + presFmt(z), "ts:" + ts].join("\n");
  }
  function presLeaveText(session, seq, ts) {
    return ["KATLAS PRESENCE LEAVE v1", "chain:kat-testnet",
      "session:" + session, "seq:" + seq, "ts:" + ts].join("\n");
  }
  function presAccessText(plot, access, ts) {
    return ["KATLAS VISITING ACCESS v1", "chain:kat-testnet",
      "plot:" + plot, "access:" + access, "ts:" + ts].join("\n");
  }
  function presInviteText(plot, guest, expiresAt, nonce, ts) {
    return ["KATLAS VISITING INVITE v1", "chain:kat-testnet",
      "plot:" + plot, "guest:" + guest, "expiresAt:" + expiresAt,
      "nonce:" + nonce, "ts:" + ts].join("\n");
  }
  function presRevokeText(plot, inviteNonce, ts) {
    return ["KATLAS VISITING REVOKE v1", "chain:kat-testnet",
      "plot:" + plot, "inviteNonce:" + inviteNonce,
      "ts:" + ts].join("\n");
  }
  function presKickText(plot, character, ts) {
    return ["KATLAS VISITING KICK v1", "chain:kat-testnet",
      "plot:" + plot, "character:" + character,
      "ts:" + ts].join("\n");
  }
  function presGhostJoinText(address, session, ts) {
    return ["KATLAS PRESENCE GHOST JOIN v1", "chain:kat-testnet",
      "address:" + address, "session:" + session,
      "ts:" + ts].join("\n");
  }
  function presGuestKickText(plot, guest, ts) {
    return ["KATLAS VISITING GUEST-KICK v1", "chain:kat-testnet",
      "plot:" + plot, "guest:" + guest, "ts:" + ts].join("\n");
  }
  var pres = { active: false, joining: false, token: null, seq: 0,
    kind: null, sessionAddress: null, characterId: null,
    name: null, spec: null, x: 0, z: 0, plot: null, timer: 0,
    lastTxAt: 0, lastBeatOkAt: 0, downUntil: 0, down: false,
    others: {}, citizensHere: 0, guestsHere: 0, blocked: null,
    roomSig: "", passes: [], labelPool: [], signEl: null };
  /* the one presence status line: citizens and guests counted
   * separately, always naming the signed off-chain relay */
  function presStatusLine() {
    presStatus(pres.citizensHere + " citizen"
      + (pres.citizensHere === 1 ? "" : "s") + " · "
      + pres.guestsHere + " guest"
      + (pres.guestsHere === 1 ? "" : "s") + " here now · you are "
      + pres.name + " · signed gateway relay — off-chain only.");
  }
  function presShowGenCitizen() {
    var g = $("ka-city-gen-citizen");
    if (g) g.hidden = false;
  }
  function presStatus(t) {
    var e = $("ka-city-presence");
    if (e) e.textContent = t;
  }
  function presErrText(code) {
    var M = {
      NOT_CHARACTER_OWNER: "that citizen is not held by the connected account any more — ownership is read live from the chain",
      CHARACTER_NOT_FOUND: "your citizen is not in the index yet — let the KATLAS index finish, then try again",
      BAD_SIGNATURE: "the wallet signature did not verify — nothing was relayed",
      SESSION_NOT_FOUND: "the visiting session ended (the relay forgets fast) — enter again",
      HAS_CITIZEN: "this wallet owns a citizen — citizens enter as themselves, never as a Guest Ghost",
      PRESENCE_SIGNING_UNAVAILABLE: "this wallet cannot sign visiting statements yet — the built-in web wallet can"
    };
    return M[code] || null;
  }
  function presDown(code) {
    pres.down = true;
    pres.downUntil = Date.now() + 15000;
    pres.others = {};
    pres.citizensHere = 0;
    pres.guestsHere = 0;
    presStatus("Visiting is unavailable right now — the city still works. "
      + "The relay did not answer" + (code ? " (" + code + ")" : "")
      + "; your plots, citizens and builds are on-chain and untouched.");
  }
  function presSha256Hex(text) {
    var buf = new TextEncoder().encode(text);
    if (!(window.crypto && crypto.subtle && crypto.subtle.digest)) {
      return Promise.reject(new Error("PRESENCE_NO_SUBTLE_CRYPTO"));
    }
    return crypto.subtle.digest("SHA-256", buf).then(function (d) {
      return Array.prototype.map.call(new Uint8Array(d),
        function (b) { return b.toString(16).padStart(2, "0"); }).join("");
    });
  }
  function presSpecFor(characterId) {
    var found = null;
    idx.characters.forEach(function (e) {
      if (e.canonical.inscription.id === characterId) found = e.spec;
    });
    if (found) return found;
    var spec = {};
    CHAR_LAYERS.forEach(function (l) { spec[l.key] = l.options[0].id; });
    return spec;
  }
  function presStore(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* private mode */ }
  }
  function presRead(key, dflt) {
    try {
      var v = localStorage.getItem(key);
      return v ? JSON.parse(v) : dflt;
    } catch (e) { return dflt; }
  }
  function presLoadPasses() {
    var list = presRead("katlas_passes_v1", []);
    var now = Date.now();
    pres.passes = (Array.isArray(list) ? list : [])
      .filter(function (p) { return p && p.expiresAt > now; });
  }
  function presSavePasses() { presStore("katlas_passes_v1", pres.passes); }
  function presOwnerInvites() {
    return presRead("katlas_invites_v1", {});
  }
  function presWallet() {
    var W = window.__katWallet;
    return (W && typeof W.signPresence === "function"
      && typeof W.presenceSessionStart === "function"
      && typeof W.presenceSessionSign === "function") ? W : null;
  }
  function presJoin() {
    if (pres.active || pres.joining) return;
    var me = account();
    if (!me) {
      presStatus("Visiting: connect your wallet first — your citizen is your identity here, and only its owner can sign it in.");
      return;
    }
    var av = charAvatarFor(me);
    if (!av || !av.entry) {
      presStatus("Visiting: you don't have a citizen yet — you'll walk as a Guest Ghost if you enter as a guest. Or generate your own citizen: landless citizens are welcome too, you spawn at the Genesis plaza.");
      presShowGenCitizen();
      return;
    }
    var W = presWallet();
    if (!W) {
      presStatus("Visiting is unavailable right now — this wallet cannot sign visiting statements yet. The built-in web wallet can; the city still works.");
      return;
    }
    pres.joining = true;
    presStatus("Visiting: signing you in as your citizen (one wallet approval — off-chain, no fee)…");
    var characterId = av.entry.canonical.inscription.id;
    W.presenceSessionStart().then(function (sess) {
      pres.sessionAddress = sess.address;
      var ts = Date.now();
      return W.signPresence({ action: "join", character: characterId,
        address: me, session: sess.address, ts: ts })
        .then(function (sig) {
          if (sig.message !== presJoinText(characterId, me,
              sess.address, ts)) {
            throw new Error("PRESENCE_MESSAGE_MISMATCH — the wallet signed different words than the portal built; nothing was sent.");
          }
          return post("/katlas/presence/join", {
            characterId: characterId, address: me,
            sessionAddress: sess.address, ts: ts,
            message: sig.message, signatureHex: sig.signatureHex });
        });
    }).then(function (res) {
      pres.joining = false;
      if (!res.data || res.data.ok !== true) {
        var code = (res.data && res.data.error) || ("HTTP " + res.status);
        var plain = presErrText(code);
        if (plain) presStatus("Visiting: " + plain + ".");
        else presDown(code);
        return;
      }
      var d = res.data;
      pres.active = true; pres.down = false;
      pres.token = d.token; pres.seq = 0; pres.kind = "citizen";
      pres.characterId = characterId; pres.name = d.you.name;
      pres.spec = av.spec;
      pres.x = d.you.x; pres.z = d.you.z; pres.plot = d.you.plot;
      pres.citizensHere = d.citizensHere || 1;
      pres.guestsHere = d.guestsHere || 0;
      pres.lastTxAt = 0; pres.lastBeatOkAt = Date.now();
      var jb = $("ka-city-join"); if (jb) jb.hidden = true;
      var gb = $("ka-city-join-ghost"); if (gb) gb.hidden = true;
      var lb = $("ka-city-leave"); if (lb) lb.hidden = false;
      var wb2 = $("ka-city-walk"); if (wb2) wb2.hidden = false;
      city.cam.x = pres.x * CITY_WORLD;
      city.cam.z = pres.z * CITY_WORLD + 46;
      city.cam.y = 30; city.chunkKey = "";
      cityOut("You are " + pres.name + " — your citizen stands "
        + (d.spawn.atPlaza ? "at the Genesis plaza (you own no plot yet)"
          : "on your plot") + " and walks where your camera goes at ground level. "
        + "Other citizens appear live with their names. Visiting is free.");
      presStatusLine();
      presRebuildCitizens();
      /* present any saved invite passes */
      pres.passes.slice().forEach(function (p) {
        post("/katlas/presence/enter", { token: pres.token, invite: p })
          .then(function (r) {
            if (r.data && r.data.ok) {
              cityOut("Invite accepted: Plot "
                + coordsOf(p.plot).x + ", " + coordsOf(p.plot).y
                + " is open to you while the invite stands.");
            } else if (r.data && r.data.error === "INVITE_REVOKED") {
              pres.passes = pres.passes.filter(function (q) {
                return q.nonce !== p.nonce; });
              presSavePasses();
            }
          });
      });
      presReassertAccess();
      if (pres.timer) clearInterval(pres.timer);
      pres.timer = setInterval(presBeat, 1200);
      presBeat();
    }).catch(function (e) {
      pres.joining = false;
      presStatus("Visiting: sign-in stopped — "
        + ((e && e.message) || "UNKNOWN") + " Nothing was charged; visiting is free and off-chain.");
    });
  }
  /* GUEST GHOST join (DeWayn 2026-12-26 18:53): a wallet with
   * NO citizen walks as a Ghost — a friendly voxel spirit,
   * name 'Guest'. The join is signed by the wallet itself and
   * binds the same ephemeral session key; the gateway refuses
   * (HAS_CITIZEN) when the wallet owns a citizen, and this UI
   * refuses first — citizens never downgrade to ghosts.
   * Ghosts spawn at the Genesis plaza, walk public ground and
   * OPEN plots only, and present no invite passes. */
  function presGhostJoin() {
    if (pres.active || pres.joining) return;
    var me = account();
    if (!me) {
      presStatus("Visiting: connect your wallet first — even a Guest Ghost is signed in by its wallet, so nobody can fake one.");
      return;
    }
    presStatus("You don't have a citizen yet — you'll walk as a Guest Ghost.");
    presShowGenCitizen();
    var av = charAvatarFor(me);
    if (av && av.entry) {
      presStatus("Visiting: this wallet owns a citizen — enter as your citizen instead. Citizens never walk as ghosts.");
      return;
    }
    var W = presWallet();
    if (!W) {
      presStatus("Visiting is unavailable right now — this wallet cannot sign visiting statements yet. The built-in web wallet can; the city still works.");
      return;
    }
    pres.joining = true;
    presStatus("You don't have a citizen yet — you'll walk as a Guest Ghost. Signing you in (one wallet approval — off-chain, no fee)…");
    W.presenceSessionStart().then(function (sess) {
      pres.sessionAddress = sess.address;
      var ts = Date.now();
      return W.signPresence({ action: "ghost-join",
        address: me, session: sess.address, ts: ts })
        .then(function (sig) {
          if (sig.message !== presGhostJoinText(me,
              sess.address, ts)) {
            throw new Error("PRESENCE_MESSAGE_MISMATCH — the wallet signed different words than the portal built; nothing was sent.");
          }
          return post("/katlas/presence/ghostjoin", {
            address: me, sessionAddress: sess.address, ts: ts,
            message: sig.message, signatureHex: sig.signatureHex });
        });
    }).then(function (res) {
      pres.joining = false;
      if (!res.data || res.data.ok !== true) {
        var code = (res.data && res.data.error) || ("HTTP " + res.status);
        var plain = presErrText(code);
        if (plain) presStatus("Visiting: " + plain + ".");
        else presDown(code);
        return;
      }
      var d = res.data;
      pres.active = true; pres.down = false;
      pres.token = d.token; pres.seq = 0; pres.kind = "ghost";
      pres.characterId = null; pres.name = "Guest";
      pres.spec = null;
      pres.x = d.you.x; pres.z = d.you.z; pres.plot = d.you.plot;
      pres.citizensHere = d.citizensHere || 0;
      pres.guestsHere = d.guestsHere || 1;
      pres.lastTxAt = 0; pres.lastBeatOkAt = Date.now();
      var jb = $("ka-city-join"); if (jb) jb.hidden = true;
      var gb = $("ka-city-join-ghost"); if (gb) gb.hidden = true;
      var lb = $("ka-city-leave"); if (lb) lb.hidden = false;
      var wb2 = $("ka-city-walk"); if (wb2) wb2.hidden = false;
      city.cam.x = pres.x * CITY_WORLD;
      city.cam.z = pres.z * CITY_WORLD + 46;
      city.cam.y = 30; city.chunkKey = "";
      cityOut("You are a Guest Ghost at the Genesis plaza — a friendly spirit, no citizen yet. Streets and open plots welcome you; invite-only and closed plots stay closed to guests. Generate your Citizen any time to walk as yourself.");
      presStatusLine();
      presRebuildCitizens();
      presUpdateOthers(d.citizens || []);
      presReassertAccess();
      if (pres.timer) clearInterval(pres.timer);
      pres.timer = setInterval(presBeat, 1200);
      presBeat();
    }).catch(function (e) {
      pres.joining = false;
      presStatus("Visiting: guest sign-in stopped — "
        + ((e && e.message) || "UNKNOWN") + " Nothing was charged; visiting is free and off-chain.");
    });
  }
  function presReassertAccess() {
    /* Owner statements live in gateway memory; the portal
     * keeps the signed copies and re-offers the still-fresh
     * ones (10-minute window) after a join, so a gateway
     * restart does not silently reopen a closed plot while
     * the owner is around. Older choices are re-signed from
     * the plot panel — the panel says so, nothing is faked. */
    var mine = presRead("katlas_access_v1", {});
    Object.keys(mine).forEach(function (k) {
      var st = mine[k];
      if (!st || Date.now() - st.ts > 9 * 60 * 1000) return;
      post("/katlas/presence/access", { plot: st.plot,
        access: st.access, ts: st.ts, message: st.message,
        signatureHex: st.signatureHex });
    });
  }
  function presBeat() {
    if (!pres.active || (!city.open && !walk.open)) return;
    var now = Date.now();
    if (pres.down && now < pres.downUntil) return;
    var W = presWallet();
    if (!W) return;
    var tx = walk.open ? walk.x : city.cam.x / CITY_WORLD,
      tz = walk.open ? walk.z : city.cam.z / CITY_WORLD;
    var moved = Math.hypot(tx - pres.x, tz - pres.z) > 0.04;
    if (!moved && now - pres.lastTxAt < 5000) return;
    var seq = pres.seq + 1, ts = now;
    var text = presMoveText(pres.sessionAddress, seq, tx, tz, ts);
    presSha256Hex(text).then(function (h) {
      return W.presenceSessionSign(h);
    }).then(function (signatureHex) {
      return post("/katlas/presence/move", { token: pres.token,
        seq: seq, x: tx, z: tz, ts: ts, message: text,
        signatureHex: signatureHex });
    }).then(function (res) {
      if (!pres.active) return;
      if (!res.data || res.data.ok !== true) {
        var code = (res.data && res.data.error) || ("HTTP " + res.status);
        if (code === "SESSION_NOT_FOUND") {
          presStop("Your visiting session ended — the relay forgets after 20 quiet seconds. Enter as your citizen to rejoin.");
        } else if (code !== "PRESENCE_TOO_FAST") presDown(code);
        return;
      }
      pres.down = false;
      pres.seq = seq; pres.lastTxAt = now; pres.lastBeatOkAt = now;
      var you = res.data.you;
      pres.x = you.x; pres.z = you.z;
      var plotChanged = you.plot !== pres.plot;
      pres.plot = you.plot;
      if (walk.open) walkServerPos(you.x, you.z, you.blocked);
      if (you.kickedFrom !== null && you.kickedFrom !== undefined) {
        var kc = coordsOf(you.kickedFrom);
        cityOut("The owner of Plot " + kc.x + ", " + kc.y
          + " removed you from their plot. You are back on public ground.");
        if (walk.open) walkOut("The owner of Plot " + kc.x + ", "
          + kc.y + " removed you from their plot. You are back "
          + "on public ground.");
      }
      if (you.blocked) {
        var bc = coordsOf(you.blocked.plot);
        var words = you.blocked.reason === "closed"
          ? "Closed — only the owner goes in."
          : you.blocked.reason === "kicked"
            ? "The owner removed you from this plot."
            : "Private — invite only.";
        pres.blocked = { plot: you.blocked.plot,
          access: you.blocked.access, reason: you.blocked.reason,
          until: now + 4000 };
        if (!pres.blockedSaid || pres.blockedSaid !== you.blocked.plot) {
          pres.blockedSaid = you.blocked.plot;
          cityOut("Plot " + bc.x + ", " + bc.y + " · " + words
            + " Your citizen waits at the edge.");
        }
      } else if (pres.blockedSaid && !plotChanged) {
        pres.blockedSaid = null;
      }
      if (res.data.citizensHere !== pres.citizensHere
          || (res.data.guestsHere || 0) !== pres.guestsHere) {
        pres.citizensHere = res.data.citizensHere;
        pres.guestsHere = res.data.guestsHere || 0;
        presStatusLine();
      }
      presUpdateOthers(res.data.citizens || []);
      presRoomRender(res.data.citizens || []);
    }).catch(function () { if (pres.active) presDown("NETWORK"); });
  }
  function presUpdateOthers(list) {
    var seen = {};
    list.forEach(function (c) {
      var key = c.characterId || ("guest:" + c.guest);
      seen[key] = true;
      var o = pres.others[key];
      if (!o) {
        o = pres.others[key] = c.guest
          ? { guest: c.guest, kind: "ghost", name: "Guest",
              x: c.x, z: c.z, tx: c.x, tz: c.z, plot: c.plot,
              spec: null, model: null }
          : { characterId: c.characterId, kind: "citizen",
              name: c.name,
              x: c.x, z: c.z, tx: c.x, tz: c.z, plot: c.plot,
              spec: presSpecFor(c.characterId), model: null };
      } else {
        o.tx = c.x; o.tz = c.z; o.plot = c.plot; o.name = c.name;
      }
    });
    Object.keys(pres.others).forEach(function (id) {
      if (!seen[id]) delete pres.others[id];
    });
    presRebuildCitizens();
  }
  function presStop(reason) {
    if (walk.open) walkClose();
    if (pres.timer) clearInterval(pres.timer);
    pres.timer = 0;
    pres.active = false; pres.token = null; pres.seq = 0;
    pres.kind = null; pres.characterId = null; pres.spec = null;
    pres.others = {}; pres.blocked = null; pres.roomSig = "";
    var room = $("ka-city-room"); if (room) room.textContent = "";
    var W = presWallet();
    if (W && typeof W.presenceSessionEnd === "function") {
      try { W.presenceSessionEnd(); } catch (e) { /* noop */ }
    }
    var jb = $("ka-city-join"); if (jb) jb.hidden = false;
    var gb = $("ka-city-join-ghost"); if (gb) gb.hidden = false;
    var lb = $("ka-city-leave"); if (lb) lb.hidden = true;
    var wb = $("ka-city-walk"); if (wb) wb.hidden = true;
    presClearLabels();
    presRebuildCitizens();
    presStatus(reason || "Visiting: not entered. Enter as your citizen to see and be seen — or as a Guest Ghost if you have no citizen yet. Visiting is free, off-chain, and signed by your wallet.");
  }
  function presLeave() {
    if (!pres.active) { presStop(); return; }
    var W = presWallet();
    var token = pres.token, seq = pres.seq + 1, ts = Date.now();
    var wasGhost = pres.kind === "ghost";
    var text = presLeaveText(pres.sessionAddress, seq, ts);
    var done = function () {
      presStop(wasGhost
        ? "Visiting: you left. Your Guest Ghost is gone — plots and citizens on-chain are untouched."
        : "Visiting: you left. Your citizen is no longer in the city — plots and citizens on-chain are untouched.");
      cityOut("You left visiting. The city still works; re-enter any time.");
    };
    if (!W) { done(); return; }
    presSha256Hex(text).then(function (h) {
      return W.presenceSessionSign(h);
    }).then(function (signatureHex) {
      return post("/katlas/presence/leave", { token: token,
        seq: seq, ts: ts, message: text, signatureHex: signatureHex });
    }).then(done).catch(done);
    pres.active = false; /* stop beats immediately */
  }
  /* owner room panel: citizens standing on MY plot get a
   * Remove button (owner-signed kick) */
  function presRoomRender(citizens) {
    var room = $("ka-city-room");
    if (!room || !pres.active || pres.plot === null) return;
    var me = account();
    var v = plotView(pres.plot);
    if (!v || v.owner !== me) {
      if (pres.roomSig) { room.textContent = ""; pres.roomSig = ""; }
      return;
    }
    var here = citizens.filter(function (c) {
      return c.plot === pres.plot; });
    var sig = pres.plot + ":" + here.map(function (c) {
      return c.characterId || ("guest:" + c.guest); }).join(",");
    if (sig === pres.roomSig) return;
    pres.roomSig = sig;
    room.textContent = "";
    if (!here.length) return;
    var head = el("div", null, "On your plot right now:");
    room.appendChild(head);
    here.forEach(function (c) {
      var row = el("div", "ka-room-row");
      row.appendChild(el("span", null, c.name));
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "btn";
      btn.textContent = "Remove from my plot";
      btn.addEventListener("click", function () {
        if (c.guest) presKickGuest(c.guest, pres.plot, c.name);
        else presKick(c.characterId, pres.plot, c.name);
      });
      row.appendChild(btn);
      room.appendChild(row);
    });
  }
  /* owner removes a Guest Ghost from their plot (owner-signed
   * GUEST-KICK, keyed by the guest's wallet address) */
  function presKickGuest(guest, plot, name) {
    var W = presWallet(), me = account();
    if (!W || !me) {
      cityOut("Remove failed — connect the owner wallet first. Nothing signed.");
      return;
    }
    var ts = Date.now();
    W.signPresence({ action: "kick-guest", plot: plot,
      guest: guest, owner: me, ts: ts })
      .then(function (sig) {
        if (sig.message !== presGuestKickText(plot, guest, ts)) {
          throw new Error("PRESENCE_MESSAGE_MISMATCH");
        }
        return post("/katlas/presence/kickguest", { plot: plot,
          guest: guest, ts: ts, message: sig.message,
          signatureHex: sig.signatureHex });
      }).then(function (res) {
        if (res.data && res.data.ok) {
          cityOut("The Guest Ghost was removed from your plot (for up to an hour, or until the relay restarts).");
          pres.roomSig = "";
        } else {
          cityOut("Remove failed — the relay answered "
            + ((res.data && res.data.error) || ("HTTP " + res.status))
            + ". Nothing else changed.");
        }
      }).catch(function (e) {
        cityOut("Remove stopped — " + ((e && e.message) || "UNKNOWN"));
      });
  }
  function presKick(characterId, plot, name) {
    var W = presWallet(), me = account();
    if (!W || !me) {
      cityOut("Remove failed — connect the owner wallet first. Nothing signed.");
      return;
    }
    var ts = Date.now();
    W.signPresence({ action: "kick", plot: plot,
      character: characterId, owner: me, ts: ts })
      .then(function (sig) {
        if (sig.message !== presKickText(plot, characterId, ts)) {
          throw new Error("PRESENCE_MESSAGE_MISMATCH");
        }
        return post("/katlas/presence/kick", { plot: plot,
          characterId: characterId, ts: ts, message: sig.message,
          signatureHex: sig.signatureHex });
      }).then(function (res) {
        if (res.data && res.data.ok) {
          cityOut(name + " was removed from your plot (for up to an hour, or until the relay restarts).");
          pres.roomSig = "";
        } else {
          cityOut("Remove failed — the relay answered "
            + ((res.data && res.data.error) || ("HTTP " + res.status))
            + ". Nothing else changed.");
        }
      }).catch(function (e) {
        cityOut("Remove stopped — " + ((e && e.message) || "UNKNOWN"));
      });
  }

  /* ---- citizen rendering in the city (instanced) ----
   * Citizens draw into their own instanced buffer (same
   * program/geometry as the buildings): each citizen's voxel
   * model is generated once from its on-chain trait spec and
   * re-uploaded per frame at its smoothed position — the same
   * bufferSubData pattern as the standing avatar's idle bob,
   * extended to a slot per citizen. Movement between
   * heartbeats is interpolated, so citizens WALK smoothly;
   * the limb-swing cycle stays in the generator preview (the
   * city applies the idle bob, stronger while moving). */
  var PRES_MAX_CITIZENS = 16, PRES_SLOT_BLOCKS = 448;
  function presCitizenEntries() {
    var list = [];
    if (pres.active && pres.kind === "ghost") {
      list.push({ guest: account(), kind: "ghost", name: "Guest",
        spec: null, x: pres.x, z: pres.z, tx: pres.x,
        tz: pres.z, me: true });
    } else if (pres.active && pres.spec) {
      list.push({ characterId: pres.characterId, kind: "citizen",
        name: pres.name,
        spec: pres.spec, x: pres.x, z: pres.z, tx: pres.x,
        tz: pres.z, me: true });
    }
    Object.keys(pres.others).forEach(function (id) {
      list.push(pres.others[id]);
    });
    list.sort(function (a, b) {
      var da = Math.hypot(a.x - city.cam.x / CITY_WORLD,
        a.z - city.cam.z / CITY_WORLD);
      var db = Math.hypot(b.x - city.cam.x / CITY_WORLD,
        b.z - city.cam.z / CITY_WORLD);
      return da - db;
    });
    return list.slice(0, PRES_MAX_CITIZENS);
  }
  var presGhostModelCache = null;
  function presRebuildCitizens() {
    city.presList = presCitizenEntries().map(function (e, i) {
      var model = e.model || (e.kind === "ghost"
        ? (presGhostModelCache
          || (presGhostModelCache = ghostModel()))
        : charModel(e.spec)) || [];
      e.model = model;
      var base = new Float32Array(model.length * 9);
      model.forEach(function (b, bi) {
        var rgb = hexRgb(b[3]);
        base[bi * 9] = (b[0] - 3.5) * 0.6;
        base[bi * 9 + 1] = b[1] * 0.6;
        base[bi * 9 + 2] = (b[2] - 1) * 0.6;
        base[bi * 9 + 3] = 0.6; base[bi * 9 + 4] = 0.6;
        base[bi * 9 + 5] = 0.6;
        base[bi * 9 + 6] = rgb[0]; base[bi * 9 + 7] = rgb[1];
        base[bi * 9 + 8] = rgb[2];
      });
      return { entry: e, start: i * PRES_SLOT_BLOCKS,
        count: Math.min(model.length, PRES_SLOT_BLOCKS),
        base: base };
    });
    city.presCount = 0;
    city.presList.forEach(function (s) {
      city.presCount = Math.max(city.presCount,
        s.start + s.count);
    });
  }
  function presDrawCitizens(ts, dt) {
    var gl = city.gl;
    if (!gl || !city.presVao || !city.presBuf) return;
    var list = city.presList || [];
    var any = false;
    for (var i = 0; i < list.length; i++) {
      var s = list[i], e = s.entry;
      var k = Math.min(1, dt * 3.5);
      e.x += (e.tx - e.x) * k; e.z += (e.tz - e.z) * k;
      var speed = Math.hypot(e.tx - e.x, e.tz - e.z);
      /* ghosts HOVER: a lifted gentle sine, no walk cycle —
       * citizens idle-bob and bob harder while moving */
      var bob = e.kind === "ghost"
        ? 0.9 + Math.sin(ts * 0.0018 + s.start) * 0.22
        : Math.sin(ts * 0.0016 + s.start) * 0.1
          + (speed > 0.05
            ? Math.sin(ts * 0.011 + s.start) * 0.07 : 0);
      var wx = e.x * CITY_WORLD, wz = e.z * CITY_WORLD;
      var upd = Float32Array.from(s.base);
      for (var bi = 0; bi < s.count; bi++) {
        upd[bi * 9] += wx; upd[bi * 9 + 1] += bob;
        upd[bi * 9 + 2] += wz;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, city.presBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, s.start * 9 * 4,
        upd.subarray(0, s.count * 9));
      any = true;
    }
    if (any && city.presCount) {
      gl.bindVertexArray(city.presVao);
      gl.drawElementsInstanced(gl.TRIANGLES, 36,
        gl.UNSIGNED_SHORT, 0, city.presCount);
      gl.bindVertexArray(city.vao);
    }
    presDrawLabels(ts);
  }
  function presProject(wx, wy, wz, rect) {
    var vx = cityViewM[0] * wx + cityViewM[4] * wy
      + cityViewM[8] * wz + cityViewM[12];
    var vy = cityViewM[1] * wx + cityViewM[5] * wy
      + cityViewM[9] * wz + cityViewM[13];
    var vz = cityViewM[2] * wx + cityViewM[6] * wy
      + cityViewM[10] * wz + cityViewM[14];
    var vw = cityViewM[3] * wx + cityViewM[7] * wy
      + cityViewM[11] * wz + cityViewM[15];
    var cx = cityProjM[0] * vx + cityProjM[4] * vy
      + cityProjM[8] * vz + cityProjM[12] * vw;
    var cy = cityProjM[1] * vx + cityProjM[5] * vy
      + cityProjM[9] * vz + cityProjM[13] * vw;
    var cw = cityProjM[3] * vx + cityProjM[7] * vy
      + cityProjM[11] * vz + cityProjM[15] * vw;
    if (cw <= 0.1) return null;
    return { x: (cx / cw * 0.5 + 0.5) * rect.width,
      y: (1 - (cy / cw * 0.5 + 0.5)) * rect.height, dist: -vz };
  }
  function presLabelEl(cls) {
    var d = document.createElement("div");
    d.className = cls;
    return d;
  }
  function presClearLabels() {
    var layer = $("ka-city-labels");
    if (layer) layer.textContent = "";
    pres.labelPool = [];
    if (pres.signEl) { pres.signEl = null; }
  }
  function presDrawLabels(ts) {
    var layer = $("ka-city-labels");
    var cv = $("ka-city");
    if (!layer || !cv) return;
    var list = city.presList || [];
    var rect = cv.getBoundingClientRect();
    var need = 0;
    for (var i = 0; i < list.length; i++) {
      var e = list[i].entry;
      var p = presProject(e.x * CITY_WORLD, 5.2, e.z * CITY_WORLD,
        rect);
      if (!p || p.dist > 110) continue;
      var lab = pres.labelPool[need];
      if (!lab) {
        lab = pres.labelPool[need] = presLabelEl("ka-city-label");
        layer.appendChild(lab);
      }
      lab.style.display = "";
      lab.style.left = p.x + "px"; lab.style.top = p.y + "px";
      if (lab.textContent !== e.name) lab.textContent = e.name;
      need++;
    }
    for (var j = need; j < pres.labelPool.length; j++) {
      pres.labelPool[j].style.display = "none";
    }
    /* boundary sign for the plot that just stopped you */
    if (pres.blocked && pres.blocked.until > ts) {
      var bc = coordsOf(pres.blocked.plot);
      var sp = presProject((bc.x + 0.5) * CITY_WORLD, 13,
        (bc.y + 0.5) * CITY_WORLD, rect);
      if (sp) {
        if (!pres.signEl) {
          pres.signEl = presLabelEl("ka-city-sign");
          layer.appendChild(pres.signEl);
        }
        pres.signEl.style.display = "";
        pres.signEl.style.left = sp.x + "px";
        pres.signEl.style.top = sp.y + "px";
        var words = pres.blocked.reason === "closed"
          ? "Closed" : pres.blocked.reason === "kicked"
            ? "Owner removed you" : "Private — invite only";
        var txt = "Plot " + bc.x + ", " + bc.y + " · " + words;
        if (pres.signEl.textContent !== txt) {
          pres.signEl.textContent = txt;
        }
      } else if (pres.signEl) pres.signEl.style.display = "none";
    } else if (pres.signEl) pres.signEl.style.display = "none";
  }

  /* ---- KATLAS WALK VIEW (DeWayn 2026-12-26 23:03) ----
   * Ground-level visiting. When you enter as your citizen or
   * a Guest Ghost you can WALK the city at street level:
   * fullscreen with a named exit (button + Esc), THIRD PERSON
   * by default (you see your own character walking), FIRST
   * PERSON on the camera toggle, and person-scale avatars —
   * SCALE LOCKED (wave 2, DeWayn's own screenshots
   * 2026-12-27): an avatar is exactly 1.6 blocks tall — in
   * the real buildscape a house wall runs ~3 blocks, so 2.0
   * read nearly as tall as the wall; 1.6 puts a person at
   * roughly half the wall, the read he asked for. Nobody is
   * ever bigger than a building. Rendering reuses the build
   * editor's instanced WebGL2 voxel renderer (ED_VS / ED_FS
   * + the materials atlas): real build data from the local
   * index, the city default tower for a claimed plot whose
   * build is not loaded, grass ground elsewhere. Movement
   * rides the existing signed presence channel — presBeat
   * posts the walk position instead of the fly-camera
   * position while the walk is open (350 ms relay floor and
   * the 3.0 plots/sec clamp unchanged; walk speed is
   * 6 blocks/s, run 10 — far under the clamp). One live WebGL
   * context: opening the walk stops the city fly view's
   * render loop, and the walk canvas element is created
   * fresh on open and REMOVED on close, so its context is
   * destroyed with it; exiting returns to the city overview
   * with visiting still on. */
  var WALK_AVATAR_BLOCKS = 1.6;     /* person height: blocks */
  var WALK_SPEED = 6, WALK_RUN = 10;    /* blocks per second */
  /* wave 2 physics (DeWayn 2026-12-27): AABB collision
   * against the loaded scene's solid blocks (water, palette
   * 25, is NOT solid — you wade), ground following with
   * step-up <= 1 block, gravity + landing off edges, and a
   * jump whose apex is ~1.25 blocks: clears a 1-block step,
   * never a wall. Y is LOCAL ONLY — presence stays 2D and
   * the relay protocol is unchanged. */
  var WALK_BODY_HALF = 0.3;         /* body AABB half-width */
  var WALK_GRAV = 24;               /* blocks / s^2 */
  var WALK_JUMP_V = 7.75;   /* sqrt(2*24*1.25): apex 1.25 */
  var WALK_STRIDE = 2.4;    /* blocks per full gait cycle */
  var walk = { open: false, gl: null, prog: null, skyProg: null,
    tex: null, vao: null, skyVao: null, avVao: null, aLoc: null,
    sceneBuf: null, avBuf: null, opCount: 0, trCount: 0,
    x: 0, z: 0, y: 0, vy: 0, grounded: true, jumpQ: false,
    phase: 0, amp: 0,
    solids: null, solidKey: "",
    yaw: 0, pitch: -0.1, mode: "third",
    keys: {}, stick: null, look: null, raf: 0, lastTs: 0,
    sceneKey: "", building: false, dirty: true, moving: false,
    lastBeatTry: 0, fs: false, frames: 0, fpsTs: 0, fps: 0,
    pr: 1, hudTs: 0, labelPool: [] };
  var walkViewM = new Float32Array(16);
  var walkProjM = new Float32Array(16);
  var walkAvScratch = new Float32Array(30000 * 13);
  function walkOut(t) {
    var e = $("ka-walk-out"); if (e) e.textContent = t;
  }
  function walkFreshCanvas() {
    var wrap = $("ka-walk-wrap");
    if (!wrap) return null;
    var old = $("ka-walk");
    if (old) old.remove();
    var cv = document.createElement("canvas");
    cv.id = "ka-walk"; cv.width = 960; cv.height = 540;
    cv.setAttribute("aria-label", "Ground-level walk view");
    wrap.insertBefore(cv, wrap.firstChild);
    return cv;
  }
  function walkGlInit() {
    var cv = walkFreshCanvas();
    if (!cv || !cv.getContext) return false;
    var gl = null;
    try { gl = cv.getContext("webgl2", { antialias: true }); }
    catch (e) { gl = null; }
    if (!gl || !gl.createShader || !gl.createBuffer
        || !gl.createProgram) return false;
    var prog = cityProgram(gl, ED_VS, ED_FS);
    var skyProg = cityProgram(gl, CITY_SKY_VS, CITY_SKY_FS);
    var tex = edTexture(gl);
    if (!prog || !skyProg || !tex) return false;
    function attr(p, name, size, stride, off, divisor) {
      var loc = gl.getAttribLocation(p, name);
      if (loc < 0) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
      if (divisor) gl.vertexAttribDivisor(loc, 1);
    }
    var geo = edBoxGeometry();
    var gb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, gb);
    gl.bufferData(gl.ARRAY_BUFFER, geo.verts, gl.STATIC_DRAW);
    var ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idxs, gl.STATIC_DRAW);
    function instAttrs(buf) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      attr(prog, "ipos", 3, 52, 0, 1);
      attr(prog, "iscale", 3, 52, 12, 1);
      attr(prog, "itint", 3, 52, 24, 1);
      attr(prog, "iuv", 4, 52, 36, 1);
    }
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    attr(prog, "pos", 3, 32, 0, 0);
    attr(prog, "nor", 3, 32, 12, 0);
    attr(prog, "uv", 2, 32, 24, 0);
    var sceneBuf = gl.createBuffer();
    instAttrs(sceneBuf);
    var avVao = gl.createVertexArray();
    gl.bindVertexArray(avVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gb);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    attr(prog, "pos", 3, 32, 0, 0);
    attr(prog, "nor", 3, 32, 12, 0);
    attr(prog, "uv", 2, 32, 24, 0);
    var avBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, avBuf);
    gl.bufferData(gl.ARRAY_BUFFER,
      new Float32Array(30000 * 13), gl.DYNAMIC_DRAW);
    instAttrs(avBuf);
    var skyVao = gl.createVertexArray();
    gl.bindVertexArray(skyVao);
    var sb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    attr(skyProg, "spos", 2, 0, 0, 0);
    gl.bindVertexArray(null);
    walk.aLoc = {
      ipos: gl.getAttribLocation(prog, "ipos"),
      iscale: gl.getAttribLocation(prog, "iscale"),
      itint: gl.getAttribLocation(prog, "itint"),
      iuv: gl.getAttribLocation(prog, "iuv") };
    gl.useProgram(prog);
    gl.uniform3f(gl.getUniformLocation(prog, "sunDir"),
      -0.55, 0.62, -0.45);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(prog, "tex"), 0);
    gl.enable(gl.DEPTH_TEST);
    walk.gl = gl; walk.prog = prog; walk.skyProg = skyProg;
    walk.tex = tex; walk.vao = vao; walk.skyVao = skyVao;
    walk.avVao = avVao; walk.sceneBuf = sceneBuf;
    walk.avBuf = avBuf;
    return true;
  }
  function walkDestroyGl() {
    /* the canvas element itself is removed, so its WebGL
     * context is destroyed with it — nothing is parked */
    var cv = $("ka-walk");
    if (cv) cv.remove();
    walk.gl = null; walk.prog = null; walk.skyProg = null;
    walk.tex = null; walk.vao = null; walk.skyVao = null;
    walk.avVao = null; walk.sceneBuf = null; walk.avBuf = null;
    walk.opCount = 0; walk.trCount = 0;
  }
  function walkInstOffset(n) {
    var gl = walk.gl, L = walk.aLoc;
    if (!gl || !L) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, walk.sceneBuf);
    var base = n * 52;
    if (L.ipos >= 0) gl.vertexAttribPointer(L.ipos, 3,
      gl.FLOAT, false, 52, base);
    if (L.iscale >= 0) gl.vertexAttribPointer(L.iscale, 3,
      gl.FLOAT, false, 52, base + 12);
    if (L.itint >= 0) gl.vertexAttribPointer(L.itint, 3,
      gl.FLOAT, false, 52, base + 24);
    if (L.iuv >= 0) gl.vertexAttribPointer(L.iuv, 4,
      gl.FLOAT, false, 52, base + 36);
  }
  /* scene: ground + full builds for the 5x5 plots around the
   * walker, rebuilt when the walker crosses a plot edge or a
   * build finishes loading */
  function walkBuildScene() {
    if (walk.building || !walk.open || !walk.gl) return;
    walk.building = true; walk.dirty = false;
    var cx = Math.floor(walk.x), cz = Math.floor(walk.z);
    var op = [], tr = [], jobs = [], trimmed = 0;
    var solids = new Set();
    for (var dz = -2; dz <= 2; dz++) {
      for (var dx = -2; dx <= 2; dx++) {
        var gx = cx + dx, gy = cz + dz;
        if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID) continue;
        var n = plotNumber(gx, gy), c = coordsOf(n);
        var wx = c.x * 32, wz = c.y * 32, v = plotView(n);
        if (v.status === "claimed") {
          edPushInst(op, wx, -1, wz, 32, 1, 32, ED_TILE_PLAIN,
            1, 0, [0.32, 0.28, 0.26]);
        } else if (v.status === "pending") {
          edPushInst(op, wx, -1, wz, 32, 1, 32, ED_TILE_PLAIN,
            1, 0, [0.36, 0.22, 0.10]);
        } else {
          edPushInst(op, wx, -1, wz, 32, 1, 32,
            edBlockMeta(1).tile, 1, 0, [1, 1, 1]);
        }
        var built = null, entry = idx.registry.get(n);
        if (city.draftPlot === n && city.draftData) {
          built = city.draftData;
        } else if (entry && entry.builds.length) {
          var lt = entry.builds[entry.builds.length - 1];
          if (lt.build.data) built = lt.build.data;
          else if (idx.buildData.has(lt.inscription.id)) {
            built = idx.buildData.get(lt.inscription.id);
          } else {
            jobs.push(buildDataFor(n).then(function () {
              walk.dirty = true;
            }));
          }
        }
        if (built && built.length) {
          var cap = Math.min(built.length, 12000);
          if (built.length > cap) trimmed++;
          for (var bi = 0; bi < cap; bi++) {
            var b = built[bi], m = edBlockMeta(b[3]);
            edPushInst(m.alpha < 1 ? tr : op, wx + b[0], b[1],
              wz + b[2], 1, 1, 1, m.tile, m.alpha, m.water,
              [1, 1, 1]);
            /* collision mirrors the render exactly, except
             * water (palette 25): you wade through it, the
             * ground is the solid beneath */
            if (b[3] !== 25 && b[1] >= 0 && b[1] < 128) {
              solids.add(walkSolidKey(wx + b[0], b[1],
                wz + b[2]));
            }
          }
        } else if (v.status === "claimed") {
          var h = 6 + Math.floor(cityHash(n) * 15);
          edPushInst(op, wx + 7, 0, wz + 7, 18, h, 18,
            edBlockMeta(3).tile, 1, 0, [0.92, 0.80, 0.70]);
          for (var ty = 0; ty < h; ty++) {
            for (var tx = 7; tx < 25; tx++) {
              for (var tz = 7; tz < 25; tz++) {
                solids.add(walkSolidKey(wx + tx, ty, wz + tz));
              }
            }
          }
        } else if (v.status === "pending") {
          edPushInst(op, wx + 10, 0, wz + 10, 12, 3, 12,
            edBlockMeta(3).tile, 1, 0, [1.1, 0.55, 0.12]);
          for (var py = 0; py < 3; py++) {
            for (var px = 10; px < 22; px++) {
              for (var pz = 10; pz < 22; pz++) {
                solids.add(walkSolidKey(wx + px, py, wz + pz));
              }
            }
          }
        }
      }
    }
    var gl = walk.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, walk.sceneBuf);
    gl.bufferData(gl.ARRAY_BUFFER,
      new Float32Array(op.concat(tr)), gl.DYNAMIC_DRAW);
    walk.opCount = op.length / 13;
    walk.trCount = tr.length / 13;
    walk.solids = solids;
    walk.sceneKey = cx + "," + cz;
    walk.building = false;
    if (trimmed) {
      walkOut("A very large build nearby is shown trimmed to "
        + "its first 12,000 blocks so walking stays smooth — "
        + "nothing on-chain changes.");
    }
    if (jobs.length) {
      Promise.all(jobs).then(function () {
        if (walk.open) walk.dirty = true;
      });
    }
  }
  /* ---- walk physics: collision against the loaded scene --
   * The body is an AABB 0.6 blocks wide and WALK_AVATAR_BLOCKS
   * tall standing at (walk.x*32, walk.y, walk.z*32) in world
   * block units. The ground slab's top is y=0 everywhere;
   * build blocks sit on it. Water is never solid. */
  function walkSolidKey(bx, by, bz) {
    return (bx * 128 + by) * 1048576 + bz;
  }
  function walkSolidAt(bx, by, bz) {
    if (by < 0) return true;          /* below the slab */
    if (!walk.solids || by >= 128) return false;
    return walk.solids.has(walkSolidKey(bx, by, bz));
  }
  /* does the body AABB at world (x, y, z) touch any solid? */
  function walkBodyFree(x, y, z) {
    var hw = WALK_BODY_HALF, eps = 1e-4;
    var bx0 = Math.floor(x - hw + eps),
      bx1 = Math.floor(x + hw - eps);
    var by0 = Math.floor(y + eps),
      by1 = Math.floor(y + WALK_AVATAR_BLOCKS - eps);
    var bz0 = Math.floor(z - hw + eps),
      bz1 = Math.floor(z + hw - eps);
    for (var bx = bx0; bx <= bx1; bx++) {
      for (var by = by0; by <= by1; by++) {
        for (var bz = bz0; bz <= bz1; bz++) {
          if (walkSolidAt(bx, by, bz)) return false;
        }
      }
    }
    return true;
  }
  /* highest walkable top in one column at or below topLimit;
   * the slab top (0) is the floor of the world */
  function walkGroundAt(bx, bz, topLimit) {
    var y = Math.min(127, Math.floor(topLimit));
    for (; y >= 0; y--) {
      if (walkSolidAt(bx, y, bz)) return y + 1;
    }
    return 0;
  }
  /* support height under the whole body footprint: the
   * highest solid top at or below topLimit across the
   * columns the body covers */
  function walkBodyGround(x, z, topLimit) {
    var hw = WALK_BODY_HALF, eps = 1e-4, g = 0;
    var bx0 = Math.floor(x - hw + eps),
      bx1 = Math.floor(x + hw - eps);
    var bz0 = Math.floor(z - hw + eps),
      bz1 = Math.floor(z + hw - eps);
    for (var bx = bx0; bx <= bx1; bx++) {
      for (var bz = bz0; bz <= bz1; bz++) {
        var c = walkGroundAt(bx, bz, topLimit);
        if (c > g) g = c;
      }
    }
    return g;
  }
  /* one small horizontal substep (<= ~0.1 blocks) with
   * step-up: try the full move at foot height, then stepped
   * up onto any ledge <= 1 block in the way, then each axis
   * alone (wall slide). Applies the first that fits; returns
   * true if the walker moved. Step-up only while grounded —
   * mid-jump you rise or fall on your own arc. */
  function walkSubstep(dx, dz) {
    var wx = walk.x * 32, wz = walk.z * 32, wy = walk.y;
    var tries = [[wx + dx, wz + dz, wy]];
    if (walk.grounded) {
      var g = walkBodyGround(wx + dx, wz + dz, wy + 1.02);
      if (g > wy + 1e-6 && g - wy <= 1.02) {
        tries.push([wx + dx, wz + dz, g]);
      }
    }
    if (dx !== 0) tries.push([wx + dx, wz, wy]);
    if (dz !== 0) tries.push([wx, wz + dz, wy]);
    if (walk.grounded) {
      var gx = walkBodyGround(wx + dx, wz, wy + 1.02);
      if (gx > wy + 1e-6 && gx - wy <= 1.02) {
        tries.push([wx + dx, wz, gx]);
      }
      var gz = walkBodyGround(wx, wz + dz, wy + 1.02);
      if (gz > wy + 1e-6 && gz - wy <= 1.02) {
        tries.push([wx, wz + dz, gz]);
      }
    }
    for (var i = 0; i < tries.length; i++) {
      var t = tries[i];
      if (walkBodyFree(t[0], t[2], t[1])) {
        walk.x = t[0] / 32; walk.z = t[1] / 32;
        if (t[2] !== wy) walk.y = t[2];
        return true;
      }
    }
    return false;
  }
  /* vertical pass for one frame: support, step-down snap,
   * gravity, jump arc, landing. Runs after the horizontal
   * substeps; walk.y never enters the presence channel. */
  function walkVertical(dt, ts) {
    var wx = walk.x * 32, wz = walk.z * 32;
    var support = walkBodyGround(wx, wz, walk.y + 0.51);
    if (walk.grounded) {
      if (walk.jumpQ && ts - (walk.jumpQT || 0) <= 300) {
        walk.jumpQ = false;
        walk.grounded = false;
        walk.vy = WALK_JUMP_V;
        walk.y += walk.vy * dt;
        return;
      }
      walk.jumpQ = false;
      if (walk.y - support > 1.05) {
        walk.grounded = false;      /* walked off an edge */
        walk.vy = 0;
      } else {
        walk.y = support;           /* ground following */
        walk.vy = 0;
        return;
      }
    }
    if (!walk.grounded) {
      var prevY = walk.y;
      walk.vy -= WALK_GRAV * dt;
      walk.y += walk.vy * dt;
      var land = walkBodyGround(wx, wz, prevY + 0.51);
      if (walk.vy <= 0 && walk.y <= land) {
        walk.y = land;
        walk.vy = 0;
        walk.grounded = true;
      } else if (walk.y < 0) {
        walk.y = 0; walk.vy = 0; walk.grounded = true;
      }
    }
  }

  /* The walk renders a citizen WITHOUT its aura's ground
   * decoration (wave 2, DeWayn's photos 2026-12-27): the
   * aura ring='feet'/'posts' styles draw a bright ring and
   * corner posts around the feet — on his screen they read
   * as white brackets flanking both feet, and he wants them
   * GONE. The canonical model (and its hash, and every other
   * view) is untouched: here we compose the model from the
   * no-aura build (so shoe voxels the ring overwrote get
   * their true colours back) and add back ONLY the aura
   * voxels that float above y=2 — the top halo, which is
   * part of the citizen's look and nowhere near the feet. */
  function walkCitizenModel(spec) {
    var full = charModel(spec);
    if (!full) return null;
    if (!spec || !spec.aura || spec.aura === "none") return full;
    var bareSpec = {};
    for (var k in spec) bareSpec[k] = spec[k];
    bareSpec.aura = "none";
    var bare = charModel(bareSpec);
    if (!bare) return full;
    var have = {};
    bare.forEach(function (v) {
      have[v[0] + "," + v[1] + "," + v[2]] = 1;
    });
    var out = bare.slice();
    full.forEach(function (v) {
      if (v[1] > 2 && !have[v[0] + "," + v[1] + "," + v[2]]) {
        out.push(v);
      }
    });
    return out;
  }
  /* avatar model -> instance base scaled to person height:
   * the model's own height maps to exactly WALK_AVATAR_BLOCKS.
   * For citizens the base also carries walk-animation groups
   * (renderer-v2's segmented limbs, recovered by position):
   * 1/2 = left/right leg (feet + leg rows, split at the
   * model's centre), 3/4 = left/right arm (the arm columns
   * over the torso rows), each with a lever 0..1 (0 at the
   * pivot — hip or shoulder — 1 at the foot or hand) so the
   * compose step can shear-swing the limbs with distance
   * travelled. Instances are axis-aligned boxes, so the
   * swing is a shear: lower voxels travel further forward
   * and back. The Ghost has no limbs — groups stay 0 and it
   * animates by bob + sway instead. */
  function walkAvatarBase(model, spec) {
    var maxY = 0, i;
    for (i = 0; i < model.length; i++) {
      if (model[i][1] > maxY) maxY = model[i][1];
    }
    var s = WALK_AVATAR_BLOCKS / (maxY + 1);
    var base = new Float32Array(model.length * 13);
    var grp = null, lev = null;
    if (spec) {
      var body = charOpt("body", spec.body);
      if (body) {
        var legLen = body.legLen;
        var torsoY1 = body.legLen + body.torsoLen;
        var tx0 = 4 - body.torsoW / 2;
        var tx1 = 4 + body.torsoW / 2 - 1;
        var ax0 = Math.max(0, tx0 - 1), ax1 = Math.min(7, tx1 + 1);
        grp = new Int8Array(model.length);
        lev = new Float32Array(model.length);
        for (i = 0; i < model.length; i++) {
          var v = model[i], vx = v[0], vy = v[1], vz = v[2];
          if (vy < legLen && vx >= 2 && vx <= 5) {
            grp[i] = vx <= 3 ? 1 : 2;
            lev[i] = (legLen - vy) / legLen;
          } else if (vy >= legLen && vy <= torsoY1 && vz <= 1
              && (vx === ax0 || vx === ax1)) {
            grp[i] = vx === ax0 ? 3 : 4;
            lev[i] = (torsoY1 - vy + 1)
              / (torsoY1 - legLen + 1);
          }
        }
      }
    }
    for (i = 0; i < model.length; i++) {
      var b = model[i], rgb = hexRgb(b[3]), o = i * 13;
      base[o] = (b[0] - 3.5) * s; base[o + 1] = b[1] * s;
      base[o + 2] = (b[2] - 1.5) * s;
      base[o + 3] = s; base[o + 4] = s; base[o + 5] = s;
      base[o + 6] = rgb[0]; base[o + 7] = rgb[1];
      base[o + 8] = rgb[2];
      base[o + 9] = (ED_TILE_PLAIN % 8) * 0.125;
      base[o + 10] = Math.floor(ED_TILE_PLAIN / 8) * 0.25;
      base[o + 11] = 1; base[o + 12] = 0;
    }
    return { base: base, count: model.length,
      anim: grp ? { g: grp, l: lev } : null };
  }
  function walkMyBase() {
    if (walk._myBaseFor === pres.characterId + "|" + pres.kind) {
      return walk._myBase;
    }
    var model = pres.kind === "ghost" ? ghostModel()
      : walkCitizenModel(pres.spec);
    walk._myBase = model ? walkAvatarBase(model,
      pres.kind === "ghost" ? null : pres.spec) : null;
    walk._myBaseFor = pres.characterId + "|" + pres.kind;
    return walk._myBase;
  }
  /* compose every avatar (mine + the nearest visitors) into
   * the scratch buffer; returns the instance count and fills
   * walk._labelList with {name, x, y, z} head positions */
  function walkComposeAvatars(ts, dt) {
    var out = walkAvScratch, n = 0, labels = [];
    var cap = out.length / 13;
    /* anim = {phase, amp, sway}: citizens shear-swing their
     * limb groups along the facing axis (local +z maps to
     * the travel direction under this rotation); the Ghost
     * sways sideways instead. amp eases to 0 at rest, so the
     * figure settles to idle instead of freezing mid-stride. */
    function push(base, ax, ay, az, heading, bob, anim) {
      if (!base || n + base.count > cap) return;
      var cH = Math.cos(heading), sH = Math.sin(heading);
      var sw = anim && anim.amp > 0.003 ? anim : null;
      var s1 = sw ? Math.sin(sw.phase) : 0;
      var s2 = sw ? Math.sin(sw.phase + Math.PI) : 0;
      for (var i = 0; i < base.count; i++) {
        var b = base.base, o = (n + i) * 13, bo = i * 13;
        var lx = b[bo], lz = b[bo + 2];
        if (sw && base.anim) {
          var g = base.anim.g[i];
          if (g === 1) lz += s1 * 0.30 * sw.amp * base.anim.l[i];
          else if (g === 2) lz += s2 * 0.30 * sw.amp * base.anim.l[i];
          else if (g === 3) lz += s2 * 0.20 * sw.amp * base.anim.l[i];
          else if (g === 4) lz += s1 * 0.20 * sw.amp * base.anim.l[i];
        } else if (sw && sw.sway) {
          lx += s1 * 0.05 * sw.amp;
        }
        out[o] = ax + lx * cH + lz * sH;
        out[o + 1] = ay + b[bo + 1] + bob;
        out[o + 2] = az + lx * sH - lz * cH;
        for (var k = 3; k < 13; k++) out[o + k] = b[bo + k];
      }
      n += base.count;
    }
    /* the other visitors first (mine drawn last, on top) */
    var others = [];
    Object.keys(pres.others).forEach(function (id) {
      var o = pres.others[id];
      var d = Math.max(Math.abs(o.tx - walk.x),
        Math.abs(o.tz - walk.z));
      if (d <= 2.6) others.push({ o: o, d: d });
    });
    others.sort(function (a, b) { return a.d - b.d; });
    others.slice(0, 12).forEach(function (it) {
      var o = it.o;
      var k = Math.min(1, dt * 3.5);
      var pdx = o.tx - o.x, pdz = o.tz - o.z;
      o.x += pdx * k; o.z += pdz * k;
      if (pdx * pdx + pdz * pdz > 1e-6) {
        o.heading = Math.atan2(pdx, -pdz);
      }
      if (o.heading === undefined) o.heading = 0;
      if (!o._wbase) {
        var model = o.kind === "ghost" ? ghostModel()
          : walkCitizenModel(o.spec);
        o._wbase = model ? walkAvatarBase(model,
          o.kind === "ghost" ? null : o.spec) : null;
      }
      /* gait: phase advances with the distance actually
       * travelled this frame; amp follows the speed */
      var movedB = Math.hypot(pdx * k, pdz * k) * 32;
      o._phase = (o._phase || 0)
        + movedB * (2 * Math.PI / WALK_STRIDE);
      var spd = dt > 0 ? movedB / dt : 0;
      var ampT = movedB > 0.001
        ? Math.min(1, spd / WALK_SPEED) : 0;
      o._amp = (o._amp || 0)
        + (ampT - (o._amp || 0)) * Math.min(1, dt * 8);
      var gy = walkBodyGround(o.x * 32, o.z * 32, 96);
      var bob = o.kind === "ghost"
        ? 0.24 + Math.sin(ts * 0.0018 + o.x) * 0.06
        : Math.abs(Math.sin(o._phase)) * 0.05 * o._amp
          + Math.sin(ts * 0.0016 + o.x) * 0.02 * (1 - o._amp);
      var ax = o.x * 32, az = o.z * 32;
      push(o._wbase, ax, gy, az, o.heading, bob,
        { phase: o._phase || 0, amp: o._amp || 0,
          sway: o.kind === "ghost" });
      labels.push({ name: o.name || "Guest",
        x: ax, y: gy + WALK_AVATAR_BLOCKS + 0.4 + bob, z: az });
    });
    /* me */
    var my = walkMyBase();
    if (my && walk.mode !== "first") {
      var mbob = pres.kind === "ghost"
        ? 0.24 + Math.sin(ts * 0.0018) * 0.06
        : Math.abs(Math.sin(walk.phase)) * 0.05 * walk.amp
          + Math.sin(ts * 0.0016) * 0.02 * (1 - walk.amp);
      push(my, walk.x * 32, walk.y, walk.z * 32, walk.yaw,
        mbob, { phase: walk.phase, amp: walk.amp,
          sway: pres.kind === "ghost" });
      labels.push({ name: pres.name || "You",
        x: walk.x * 32,
        y: walk.y + WALK_AVATAR_BLOCKS + 0.4 + mbob,
        z: walk.z * 32 });
    }
    walk._labelList = labels;
    return n;
  }
  function walkProject(wx, wy, wz, rect) {
    var vx = walkViewM[0] * wx + walkViewM[4] * wy
      + walkViewM[8] * wz + walkViewM[12];
    var vy = walkViewM[1] * wx + walkViewM[5] * wy
      + walkViewM[9] * wz + walkViewM[13];
    var vz = walkViewM[2] * wx + walkViewM[6] * wy
      + walkViewM[10] * wz + walkViewM[14];
    var vw = walkViewM[3] * wx + walkViewM[7] * wy
      + walkViewM[11] * wz + walkViewM[15];
    var cx = walkProjM[0] * vx + walkProjM[4] * vy
      + walkProjM[8] * vz + walkProjM[12] * vw;
    var cy = walkProjM[1] * vx + walkProjM[5] * vy
      + walkProjM[9] * vz + walkProjM[13] * vw;
    var cw = walkProjM[3] * vx + walkProjM[7] * vy
      + walkProjM[11] * vz + walkProjM[15] * vw;
    if (cw <= 0.1) return null;
    return { x: (cx / cw * 0.5 + 0.5) * rect.width,
      y: (1 - (cy / cw * 0.5 + 0.5)) * rect.height,
      dist: -vz };
  }
  function walkDrawLabels() {
    var layer = $("ka-walk-labels"), cv = $("ka-walk");
    if (!layer || !cv) return;
    var rect = cv.getBoundingClientRect();
    var list = walk._labelList || [], need = 0;
    for (var i = 0; i < list.length; i++) {
      var p = walkProject(list[i].x, list[i].y, list[i].z, rect);
      if (!p || p.dist > 70) continue;
      var lab = walk.labelPool[need];
      if (!lab) {
        lab = walk.labelPool[need] = presLabelEl("ka-city-label");
        layer.appendChild(lab);
      }
      lab.style.display = "";
      lab.style.left = p.x + "px"; lab.style.top = p.y + "px";
      if (lab.textContent !== list[i].name) {
        lab.textContent = list[i].name;
      }
      need++;
    }
    for (var j = need; j < walk.labelPool.length; j++) {
      walk.labelPool[j].style.display = "none";
    }
  }
  function walkClearLabels() {
    var layer = $("ka-walk-labels");
    if (layer) layer.textContent = "";
    walk.labelPool = [];
  }
  /* the relay answered a move: if it clamped me (blocked /
   * evicted), my feet go where the relay says */
  function walkServerPos(x, z, blocked) {
    if (!walk.open) return;
    if (blocked) {
      var bc = coordsOf(blocked.plot);
      var words = blocked.reason === "closed"
        ? "Closed — only the owner goes in."
        : blocked.reason === "kicked"
          ? "The owner removed you from this plot."
          : "Private — invite only.";
      walkOut("Plot " + bc.x + ", " + bc.y + " · " + words
        + " You wait at the edge.");
    }
    if (Math.hypot(walk.x - x, walk.z - z) > 0.06) {
      walk.x = x; walk.z = z;
    }
  }
  function walkFrame(ts) {
    if (!walk.open) return;
    walk.raf = requestAnimationFrame(walkFrame);
    var gl = walk.gl, cv = $("ka-walk");
    if (!gl || !cv) return;
    var dt = walk.lastTs
      ? Math.min(0.25, (ts - walk.lastTs) / 1000) : 0.016;
    walk.lastTs = ts;
    walk.frames++;
    if (ts - walk.fpsTs >= 500) {
      walk.fps = Math.round(walk.frames * 1000
        / Math.max(1, ts - walk.fpsTs));
      walk.frames = 0; walk.fpsTs = ts;
      if (walk.fps > 0 && walk.fps < 45 && walk.pr > 1) {
        walk.pr = Math.max(1, walk.pr - 0.25);
      }
    }
    /* movement: keys + thumbstick, relative to look yaw —
     * resolved through collision substeps, so walls, houses
     * and terrain stop the body (wave 2: "don't allow them
     * to walk through nothing") */
    var fx = Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
    var rx = -fz, rz = fx;
    var mx = 0, mz = 0;
    if (walk.keys.KeyW || walk.keys.ArrowUp) { mx += fx; mz += fz; }
    if (walk.keys.KeyS || walk.keys.ArrowDown) { mx -= fx; mz -= fz; }
    if (walk.keys.KeyD || walk.keys.ArrowRight) { mx += rx; mz += rz; }
    if (walk.keys.KeyA || walk.keys.ArrowLeft) { mx -= rx; mz -= rz; }
    if (walk.stick) {
      mx += fx * -walk.stick.dy + rx * walk.stick.dx;
      mz += fz * -walk.stick.dy + rz * walk.stick.dx;
    }
    var ml = Math.sqrt(mx * mx + mz * mz);
    walk.moving = ml > 0.001;
    var movedB = 0;
    if (walk.moving) {
      var run = walk.keys.ShiftLeft || walk.keys.ShiftRight;
      var dist = (run ? WALK_RUN : WALK_SPEED) * dt;
      var dxw = mx / ml * dist, dzw = mz / ml * dist;
      var steps = Math.max(1, Math.ceil(dist / 0.08));
      var sx = walk.x, sz = walk.z;
      for (var si = 0; si < steps; si++) {
        if (!walkSubstep(dxw / steps, dzw / steps)) break;
      }
      walk.x = Math.max(0.02, Math.min(9999.98, walk.x));
      walk.z = Math.max(0.02, Math.min(9999.98, walk.z));
      movedB = Math.hypot(walk.x - sx, walk.z - sz) * 32;
    }
    /* gait: phase advances with the distance actually
     * travelled (pushing on a wall settles the legs) */
    walk.phase += movedB * (2 * Math.PI / WALK_STRIDE);
    var spdB = dt > 0 ? movedB / dt : 0;
    var ampT = movedB > 0.0005
      ? Math.min(1, spdB / WALK_SPEED) : 0;
    walk.amp += (ampT - walk.amp) * Math.min(1, dt * 8);
    /* vertical physics integrates in <=1/60s substeps so
     * the jump arc is identical at any frame rate — a
     * single 0.25s step (harness frame rates) overshot
     * the apex to 2.4 blocks; the wave-2 proof caught it */
    var vLeft = dt;
    while (vLeft > 0) {
      var vh = Math.min(vLeft, 1 / 60);
      walkVertical(vh, ts);
      vLeft -= vh;
    }
    if (!walk.building
        && (walk.dirty || walk.sceneKey
          !== Math.floor(walk.x) + "," + Math.floor(walk.z))) {
      walkBuildScene();
    }
    /* heartbeat through the existing presence channel */
    if (pres.active && Date.now() - walk.lastBeatTry >= 500
        && Math.hypot(walk.x - pres.x, walk.z - pres.z) > 0.03) {
      walk.lastBeatTry = Date.now();
      presBeat();
    }
    /* resize */
    var w = cv.clientWidth || 720, h = cv.clientHeight || 405;
    var pr = Math.min(window.devicePixelRatio || 1, walk.pr);
    var bw = Math.max(2, Math.round(w * pr));
    var bh = Math.max(2, Math.round(h * pr));
    if (cv.width !== bw || cv.height !== bh) {
      cv.width = bw; cv.height = bh;
    }
    gl.viewport(0, 0, cv.width, cv.height);
    /* camera */
    var ax = walk.x * 32, az = walk.z * 32;
    var cp = Math.cos(walk.pitch), spp = Math.sin(walk.pitch);
    var lx = fx * cp, ly = spp, lz = fz * cp;
    var cam;
    if (walk.mode === "first") {
      /* eye at head height of the 1.6-block figure */
      cam = { x: ax + lx * 0.3, y: walk.y + 1.3 + ly * 0.3,
        z: az + lz * 0.3, yaw: walk.yaw, pitch: walk.pitch };
    } else {
      var cyp = walk.y + 1.4 - ly * 7.5;
      cam = { x: ax - lx * 7.5,
        y: cyp < walk.y + 0.4 ? walk.y + 0.4 : cyp,
        z: az - lz * 7.5, yaw: walk.yaw, pitch: walk.pitch };
    }
    cityMatView(walkViewM, cam);
    cityMatPerspective(walkProjM, 1.15,
      cv.width / Math.max(1, cv.height), 0.1, 800);
    /* draw: sky, scene (opaque then transparent), avatars */
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(walk.skyProg);
    gl.bindVertexArray(walk.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.useProgram(walk.prog);
    gl.uniformMatrix4fv(
      gl.getUniformLocation(walk.prog, "view"), false, walkViewM);
    gl.uniformMatrix4fv(
      gl.getUniformLocation(walk.prog, "proj"), false, walkProjM);
    gl.uniform1f(gl.getUniformLocation(walk.prog, "uTime"),
      ts * 0.001);
    gl.bindVertexArray(walk.vao);
    gl.disable(gl.BLEND);
    if (walk.opCount) {
      gl.drawElementsInstanced(gl.TRIANGLES, 36,
        gl.UNSIGNED_SHORT, 0, walk.opCount);
    }
    if (walk.trCount) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      walkInstOffset(walk.opCount);
      gl.drawElementsInstanced(gl.TRIANGLES, 36,
        gl.UNSIGNED_SHORT, 0, walk.trCount);
      walkInstOffset(0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    var avN = walkComposeAvatars(ts, dt);
    if (avN) {
      gl.bindBuffer(gl.ARRAY_BUFFER, walk.avBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0,
        walkAvScratch.subarray(0, avN * 13));
      gl.bindVertexArray(walk.avVao);
      gl.drawElementsInstanced(gl.TRIANGLES, 36,
        gl.UNSIGNED_SHORT, 0, avN);
      gl.bindVertexArray(walk.vao);
    }
    walkDrawLabels();
    if (ts - walk.hudTs > 250) {
      walk.hudTs = ts;
      var pos = $("ka-walk-pos");
      if (pos) {
        pos.textContent = (pres.name || "You") + " · Plot "
          + Math.floor(walk.x) + ", " + Math.floor(walk.z)
          + " · " + (walk.mode === "first" ? "First" : "Third")
          + " person · FPS " + walk.fps;
      }
    }
  }
  function walkSyncCamBtn() {
    var b = $("ka-walk-cam");
    if (!b) return;
    b.textContent = walk.mode === "first"
      ? "Camera: First person" : "Camera: Third person";
    b.setAttribute("aria-pressed",
      walk.mode === "first" ? "true" : "false");
  }
  function walkToggleCam() {
    if (!walk.open) return;
    walk.mode = walk.mode === "first" ? "third" : "first";
    walkSyncCamBtn();
    walkOut(walk.mode === "first"
      ? "First person — you see through "
        + (pres.kind === "ghost" ? "your Ghost's" : "your citizen's")
        + " eyes now."
      : "Third person — you see "
        + (pres.kind === "ghost" ? "your Ghost" : "your citizen")
        + " walking again.");
  }
  function walkToggleFs() {
    if (!walk.open) return;
    var sec = $("ka-walk-sec");
    if (document.fullscreenElement) {
      document.exitFullscreen();
      walkOut("Fullscreen off — still walking in full-window "
        + "mode. Exit walk leaves the walk entirely.");
      return;
    }
    if (sec && sec.requestFullscreen) {
      var p = null;
      try { p = sec.requestFullscreen(); } catch (e) { p = null; }
      if (p && p.catch) {
        p.catch(function () {
          walkOut("Fullscreen was refused by this browser — "
            + "you are in full-window mode instead; Exit walk "
            + "still works.");
        });
      }
      walkOut("Fullscreen on — Esc or the fullscreen button "
        + "exits fullscreen (you stay in the walk).");
    } else {
      walkOut("Fullscreen is not available in this browser — "
        + "you are in full-window mode; Exit walk still works.");
    }
  }
  function walkOpen() {
    if (walk.open) return;
    if (!pres.active) {
      cityOut("Walk the city: enter as your citizen or as a "
        + "Guest Ghost first — the walk is part of visiting, "
        + "and your citizen (or Ghost) is who walks.");
      return;
    }
    if (editor.open) {
      cityOut("Walk the city: close the build editor first — "
        + "one 3D view at a time.");
      return;
    }
    /* the city fly view sleeps while you walk (its render
     * loop stops; the walk is the one live 3D view) */
    city.open = false;
    cancelAnimationFrame(city.raf);
    var cs = $("ka-city-sec");
    if (cs) cs.hidden = true;
    walk.x = pres.x; walk.z = pres.z;
    walk.y = 0; walk.vy = 0; walk.grounded = true;
    walk.jumpQ = false; walk.jumpQT = 0;
    walk.phase = 0; walk.amp = 0; walk.solids = null;
    walk.yaw = 0; walk.pitch = -0.1; walk.mode = "third";
    walk.keys = {}; walk.stick = null; walk.look = null;
    walk._myBase = null; walk._myBaseFor = null;
    walk.pr = 1.5; walk.lastTs = 0; walk.fpsTs = 0;
    walk.frames = 0; walk.fps = 0;
    var sec = $("ka-walk-sec");
    if (sec) sec.hidden = false;
    if (!walkGlInit()) {
      if (sec) sec.hidden = true;
      if (cs) cs.hidden = false;
      cityOut("WALK VIEW UNAVAILABLE — WebGL2 is not supported "
        + "on this device/browser, so ground-level walking "
        + "cannot render here. The city overview and the 2D "
        + "map still work, and visiting stays on.");
      return;
    }
    walk.open = true;
    walk.dirty = true; walk.sceneKey = "";
    walkSyncCamBtn();
    var fb = $("ka-walk-fs");
    if (fb) fb.textContent = "Go fullscreen";
    walkBuildScene();
    /* start standing on whatever is under the spawn point */
    walk.y = walkBodyGround(walk.x * 32, walk.z * 32, 96);
    walkOut("You are walking as " + pres.name + " at ground "
      + "level — third person, so you can see "
      + (pres.kind === "ghost" ? "your Ghost" : "your citizen")
      + ". You stand 1.6 blocks tall; a house wall runs "
      + "about 3 blocks. Walls and builds are solid — you "
      + "walk around them, not through them. WASD / arrows "
      + "or the thumbstick walk; drag to look; Shift runs; "
      + "Space or the Jump button hops a one-block step.");
    cancelAnimationFrame(walk.raf);
    walk.raf = requestAnimationFrame(walkFrame);
  }
  function walkClose() {
    if (!walk.open) return;
    walk.open = false;
    cancelAnimationFrame(walk.raf);
    if (document.fullscreenElement) {
      try { document.exitFullscreen(); } catch (e) { /* noop */ }
    }
    walkDestroyGl();
    walkClearLabels();
    var sec = $("ka-walk-sec");
    if (sec) sec.hidden = true;
    /* back to the city overview, visiting still on, camera
     * over where you stopped walking */
    openCity();
    city.cam.x = pres.x * 32;
    city.cam.z = pres.z * 32 + 46;
    city.cam.y = 30; city.chunkKey = "";
    cityOut("Back to the city overview — still visiting as "
      + (pres.name || "you") + ". Your "
      + (pres.kind === "ghost" ? "Ghost" : "citizen")
      + " stays where you left it.");
  }
  function wireWalk() {
    var wb = $("ka-city-walk");
    if (wb) wb.addEventListener("click", walkOpen);
    var exit = $("ka-walk-exit");
    if (exit) exit.addEventListener("click", walkClose);
    var cam = $("ka-walk-cam");
    if (cam) cam.addEventListener("click", walkToggleCam);
    var fs = $("ka-walk-fs");
    if (fs) fs.addEventListener("click", walkToggleFs);
    var jb = $("ka-walk-jump");
    if (jb) {
      var fireJump = function (ev) {
        if (ev) ev.preventDefault();
        if (!walk.open) return;
        walk.jumpQ = true;
        walk.jumpQT = performance.now();
      };
      jb.addEventListener("pointerdown", fireJump);
      jb.addEventListener("click", fireJump);
    }
    document.addEventListener("fullscreenchange", function () {
      walk.fs = !!document.fullscreenElement;
      var b = $("ka-walk-fs");
      if (b) {
        b.textContent = walk.fs
          ? "Exit fullscreen" : "Go fullscreen";
      }
    });
    var wrap = $("ka-walk-wrap");
    if (!wrap) return;
    wrap.addEventListener("pointerdown", function (ev) {
      var cv = $("ka-walk");
      if (!walk.open || !cv || ev.target !== cv) return;
      if (cv.setPointerCapture) {
        try { cv.setPointerCapture(ev.pointerId); }
        catch (e) { /* noop */ }
      }
      if (ev.pointerType === "touch"
          && ev.clientX < wrap.getBoundingClientRect().left
            + wrap.clientWidth * 0.45 && !walk.stick) {
        var stick = $("ka-walk-stick");
        var rect = wrap.getBoundingClientRect();
        walk.stick = { id: ev.pointerId, ox: ev.clientX,
          oy: ev.clientY, dx: 0, dy: 0 };
        if (stick) {
          stick.style.display = "block";
          stick.style.left = (ev.clientX - rect.left - 56) + "px";
          stick.style.top = (ev.clientY - rect.top - 56) + "px";
        }
      } else if (!walk.look) {
        walk.look = { id: ev.pointerId, x: ev.clientX,
          y: ev.clientY };
      }
    });
    wrap.addEventListener("pointermove", function (ev) {
      if (walk.stick && ev.pointerId === walk.stick.id) {
        walk.stick.dx = Math.max(-1, Math.min(1,
          (ev.clientX - walk.stick.ox) / 48));
        walk.stick.dy = Math.max(-1, Math.min(1,
          (ev.clientY - walk.stick.oy) / 48));
        var nub = $("ka-walk-nub");
        if (nub) {
          nub.style.transform = "translate("
            + (walk.stick.dx * 30) + "px,"
            + (walk.stick.dy * 30) + "px)";
        }
      } else if (walk.look && ev.pointerId === walk.look.id) {
        walk.yaw -= (ev.clientX - walk.look.x) * 0.0052;
        walk.pitch = Math.max(-0.55, Math.min(0.5,
          walk.pitch - (ev.clientY - walk.look.y) * 0.0052));
        walk.look.x = ev.clientX; walk.look.y = ev.clientY;
      }
    });
    function walkPointerEnd(ev) {
      if (walk.stick && ev.pointerId === walk.stick.id) {
        walk.stick = null;
        var stick = $("ka-walk-stick");
        if (stick) stick.style.display = "none";
        var nub = $("ka-walk-nub");
        if (nub) nub.style.transform = "";
      }
      if (walk.look && ev.pointerId === walk.look.id) {
        walk.look = null;
      }
    }
    wrap.addEventListener("pointerup", walkPointerEnd);
    wrap.addEventListener("pointercancel", walkPointerEnd);
    document.addEventListener("keydown", function (ev) {
      if (!walk.open) return;
      var t = ev.target;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA"
          || t.tagName === "SELECT")) return;
      if (ev.code === "Escape") {
        if (!document.fullscreenElement
            && !document.getElementById("kw-approve-modal")
            && !document.getElementById("kw-modal")) {
          walkClose();
        }
        return;
      }
      walk.keys[ev.code] = true;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
          "Space"].indexOf(ev.code) >= 0) ev.preventDefault();
      /* jump queues on the keydown EDGE, not the held
       * state: on a slow device a quick tap can fall
       * entirely between two frames and a held-state
       * check in the frame loop would never see it
       * (the wave-2 proof caught exactly that miss) */
      if (ev.code === "Space" && !ev.repeat) {
        walk.jumpQ = true;
        walk.jumpQT = performance.now();
      }
    });
    document.addEventListener("keyup", function (ev) {
      walk.keys[ev.code] = false;
    });
  }

  /* ---- plot panel: Visiting setting + invites ---- */
  var PRES_ACCESS_WORDS = {
    open: "Open — any citizen can walk in.",
    invite: "Invite only — citizens need your invite to come in.",
    closed: "Closed — only you go in."
  };
  function presAccessLineText(d) {
    return "Visiting: " + PRES_ACCESS_WORDS[d.access]
      + (d.source === "default"
        ? " (the default — the owner hasn't set it)" : "")
      + " Visiting is free — no door fee.";
  }
  function renderVisiting(panel, s, me) {
    var box = el("div");
    var line = el("div", null,
      "Visiting: loading the owner's setting…");
    box.appendChild(line);
    panel.appendChild(box);
    var plot = s.plot;
    get("/katlas/presence/access?plot=" + plot).then(function (res) {
      if (!selected || selected.plot !== plot) return;
      if (!res.data || res.data.ok !== true) {
        line.textContent = "Visiting: UNKNOWN — the gateway relay did not answer, so no setting is shown instead of a guessed one. Visiting itself is unavailable until the relay is deployed.";
        return;
      }
      line.textContent = presAccessLineText(res.data);
      if (me && s.owner === me) {
        presOwnerControls(box, line, plot, res.data.access);
      }
    });
  }
  function presOwnerControls(box, line, plot, current) {
    var row = el("div", "ka-row");
    [["open", "Open"], ["invite", "Invite only"],
     ["closed", "Closed"]].forEach(function (pair) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn";
      b.textContent = pair[1];
      if (pair[0] === current) b.className = "btn hot";
      b.addEventListener("click", function () {
        presSetAccess(plot, pair[0], line, box);
      });
      row.appendChild(b);
    });
    box.appendChild(row);
    var irow = el("div", "ka-row");
    var linkBtn = document.createElement("button");
    linkBtn.type = "button"; linkBtn.className = "btn";
    linkBtn.textContent = "Invite anyone — copy invite link";
    linkBtn.addEventListener("click", function () {
      presMakeInvite(plot, "any");
    });
    irow.appendChild(linkBtn);
    var guestBtn = document.createElement("button");
    guestBtn.type = "button"; guestBtn.className = "btn";
    guestBtn.textContent = "Invite a citizen…";
    guestBtn.addEventListener("click", function () {
      var g = window.prompt("Invite which citizen? Paste their character inscription id or their tkat address:");
      if (g && g.trim()) presMakeInvite(plot, g.trim());
    });
    irow.appendChild(guestBtn);
    box.appendChild(irow);
    var listBox = el("div");
    box.appendChild(listBox);
    presRenderInviteList(listBox, plot);
  }
  function presRenderInviteList(listBox, plot) {
    listBox.textContent = "";
    var mine = presOwnerInvites();
    var list = (mine[String(plot)] || []).filter(function (r) {
      return r && r.expiresAt > Date.now(); });
    list.forEach(function (rec) {
      var row = el("div", "ka-room-row");
      row.appendChild(el("span", null,
        "Invite · for " + (rec.guest === "any" ? "anyone"
          : String(rec.guest).slice(0, 18) + "…")
        + " · expires " + new Date(rec.expiresAt).toLocaleDateString()));
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn";
      b.textContent = "Revoke";
      b.addEventListener("click", function () {
        presRevokeInvite(plot, rec, listBox);
      });
      row.appendChild(b);
      listBox.appendChild(row);
    });
  }
  function presSetAccess(plot, level, line, box) {
    var W = presWallet(), me = account();
    if (!W || !me) {
      out("Visiting NOT changed — connect the owner wallet with visiting signing (the built-in web wallet can). Nothing signed.");
      return;
    }
    var ts = Date.now();
    W.signPresence({ action: "access", plot: plot, access: level,
      owner: me, ts: ts }).then(function (sig) {
        if (sig.message !== presAccessText(plot, level, ts)) {
          throw new Error("PRESENCE_MESSAGE_MISMATCH — the wallet signed different words than the portal built; nothing was sent.");
        }
        var all = presRead("katlas_access_v1", {});
        all[String(plot)] = { plot: plot, access: level, ts: ts,
          message: sig.message, signatureHex: sig.signatureHex };
        presStore("katlas_access_v1", all);
        return post("/katlas/presence/access", { plot: plot,
          access: level, ts: ts, message: sig.message,
          signatureHex: sig.signatureHex });
      }).then(function (res) {
        if (res.data && res.data.ok) {
          line.textContent = presAccessLineText(res.data);
          out("Visiting for Plot " + coordsOf(plot).x + ", "
            + coordsOf(plot).y + " is now "
            + level.toUpperCase() + " — set by your signed statement, no fee. "
            + "The relay keeps it in memory; if the relay restarts, re-apply from this panel (one signature).");
          var fresh = box.querySelectorAll("button");
          void fresh;
        } else {
          out("Visiting NOT changed — the relay answered "
            + ((res.data && res.data.error) || ("HTTP " + res.status))
            + ". Your signed statement is saved in this browser only.");
        }
      }).catch(function (e) {
        out("Visiting NOT changed — " + ((e && e.message) || "UNKNOWN"));
      });
  }
  function presRandomNonce() {
    var b = new Uint8Array(16);
    crypto.getRandomValues(b);
    return Array.prototype.map.call(b, function (x) {
      return x.toString(16).padStart(2, "0"); }).join("");
  }
  function presB64UrlEncode(text) {
    return btoa(unescape(encodeURIComponent(text)))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function presB64UrlDecode(s) {
    return decodeURIComponent(escape(atob(
      s.replace(/-/g, "+").replace(/_/g, "/"))));
  }
  function presMakeInvite(plot, guest) {
    var W = presWallet(), me = account();
    if (!W || !me) {
      out("Invite NOT made — connect the owner wallet with visiting signing (the built-in web wallet can). Nothing signed.");
      return;
    }
    var nonce = presRandomNonce();
    var expiresAt = Date.now() + 7 * 24 * 3600 * 1000;
    var ts = Date.now();
    W.signPresence({ action: "invite", plot: plot, guest: guest,
      expiresAt: expiresAt, nonce: nonce, owner: me, ts: ts })
      .then(function (sig) {
        if (sig.message !== presInviteText(plot, guest, expiresAt,
            nonce, ts)) {
          throw new Error("PRESENCE_MESSAGE_MISMATCH — the wallet signed different words than the portal built; nothing was sent.");
        }
        var pass = { plot: plot, guest: guest,
          expiresAt: expiresAt, nonce: nonce, ts: ts,
          message: sig.message, signatureHex: sig.signatureHex,
          owner: me };
        return post("/katlas/presence/invite", pass)
          .then(function (res) {
            if (!res.data || !res.data.ok) {
              out("Invite NOT registered — the relay answered "
                + ((res.data && res.data.error) || ("HTTP " + res.status))
                + ". The pass itself is still validly signed; the link below carries it, and the relay verifies it when your guest arrives.");
            }
            var mine = presOwnerInvites();
            var key = String(plot);
            mine[key] = (mine[key] || []).concat([{ nonce: nonce,
              guest: guest, expiresAt: expiresAt, pass: pass }]);
            presStore("katlas_invites_v1", mine);
            var link = location.href.split("#")[0]
              + "#katlas/visit/" + plot + "?inv="
              + presB64UrlEncode(JSON.stringify(pass));
            var done = function () {
              out("Invite link ready (expires in 7 days): " + link);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(link).then(function () {
                out("Invite link copied — send it to your guest. It opens this portal with the pass saved; when they enter the city as their citizen, Plot "
                  + coordsOf(plot).x + ", " + coordsOf(plot).y + " lets them in.");
              }).catch(done);
            } else done();
            var panel = $("ka-plot");
            if (panel && selected && selected.plot === plot) {
              selectPlot(plot);
            }
          });
      }).catch(function (e) {
        out("Invite NOT made — " + ((e && e.message) || "UNKNOWN"));
      });
  }
  function presRevokeInvite(plot, rec, listBox) {
    var W = presWallet(), me = account();
    if (!W || !me) {
      out("Revoke failed — connect the owner wallet first. Nothing signed.");
      return;
    }
    var ts = Date.now();
    W.signPresence({ action: "revoke", plot: plot,
      inviteNonce: rec.nonce, owner: me, ts: ts })
      .then(function (sig) {
        if (sig.message !== presRevokeText(plot, rec.nonce, ts)) {
          throw new Error("PRESENCE_MESSAGE_MISMATCH");
        }
        return post("/katlas/presence/revoke", { plot: plot,
          inviteNonce: rec.nonce, ts: ts, message: sig.message,
          signatureHex: sig.signatureHex });
      }).then(function (res) {
        if (res.data && res.data.ok) {
          var mine = presOwnerInvites();
          var key = String(plot);
          mine[key] = (mine[key] || []).filter(function (r) {
            return r.nonce !== rec.nonce; });
          presStore("katlas_invites_v1", mine);
          presRenderInviteList(listBox, plot);
          out("Invite revoked — that pass no longer admits anyone.");
        } else {
          out("Revoke failed — the relay answered "
            + ((res.data && res.data.error) || ("HTTP " + res.status)) + ".");
        }
      }).catch(function (e) {
        out("Revoke stopped — " + ((e && e.message) || "UNKNOWN"));
      });
  }
  /* invite link intake: the pass is public data + the owner's
   * signature; the gateway verifies it at the door. Stored in
   * this browser and presented when joining the city. */
  function presIntakeInvite(plot, encoded) {
    var pass;
    try { pass = JSON.parse(presB64UrlDecode(encoded)); }
    catch (e) { return false; }
    if (!pass || pass.plot !== plot
        || typeof pass.guest !== "string"
        || !Number.isSafeInteger(pass.expiresAt)
        || pass.expiresAt <= Date.now()
        || !/^[0-9a-f]{32}$/.test(pass.nonce || "")
        || !/^[0-9a-f]{128}$/.test(pass.signatureHex || "")
        || typeof pass.message !== "string"
        || !/^tkat1p/.test(pass.owner || "")) return false;
    presLoadPasses();
    if (!pres.passes.some(function (p) {
        return p.nonce === pass.nonce; })) {
      pres.passes.push(pass);
      presSavePasses();
    }
    var banner = $("ka-visit-banner");
    if (banner) {
      banner.textContent = "";
      var c = coordsOf(plot);
      banner.appendChild(el("div", null,
        String(pass.owner).slice(0, 14) + "… invited you to Plot "
        + c.x + ", " + c.y + ". The pass is saved in this browser — "
        + "enter the city as your citizen and the door opens for you."));
      var enter = document.createElement("button");
      enter.type = "button"; enter.className = "btn hot";
      enter.textContent = "Enter the city";
      enter.addEventListener("click", function () {
        banner.hidden = true;
        showKaView("map");
        openCity();
        presJoin();
      });
      banner.appendChild(enter);
      var dismiss = document.createElement("button");
      dismiss.type = "button"; dismiss.className = "btn";
      dismiss.textContent = "Dismiss (pass stays saved)";
      dismiss.addEventListener("click", function () {
        banner.hidden = true;
      });
      banner.appendChild(dismiss);
      banner.hidden = false;
    }
    return true;
  }

  /* ---- build editor (full-screen 3D workspace, rebuilt
   * 2026-12-26) ----
   * Entering Build takes over the screen: the 3D view IS the
   * workspace (same instanced renderer family as the city:
   * cityProgram + box geometry + per-instance attribs), with a
   * procedural materials atlas so grass reads as grass, water
   * as water (translucent, gently animated), trees as trees.
   * Every placement updates the SAME cell map the publish
   * envelope is built from — what you see while building is
   * exactly what publishes. Data model / envelope / fees are
   * unchanged from the shipped editor (sparse [x,y,z,blockId]
   * changes, size fee + network, no protocol fee, FORGE
   * recovery guard untouched). Drafts autosave to localStorage
   * (free until publish). Without WebGL2 the legacy 2D layer
   * grid remains as the named fallback — never a blank screen. */
  var ED_FOV = 1.05;
  var ED_TILE_PLAIN = 31;
  var ED_TOOLS = [
    { id: "grass", name: "Grass", block: 1 },
    { id: "dirt", name: "Dirt", block: 2 },
    { id: "stone", name: "Stone", block: 3 },
    { id: "wood", name: "Wood", block: 5 },
    { id: "glass", name: "Glass", block: 8 },
    { id: "water", name: "Water", block: 25 },
    { id: "tree", name: "Tree", block: 0 },
    { id: "erase", name: "Eraser", block: -1 }
  ];
  /* Per-block render metadata: atlas tile, opacity, water flag.
   * Tile index = blockId - 1 (atlas drawn in palette order). */
  function edBlockMeta(id) {
    if (id === 8) return { tile: 7, alpha: 0.45, water: 0 };
    if (id === 25) return { tile: 24, alpha: 0.78, water: 1 };
    return { tile: id - 1, alpha: 1, water: 0 };
  }
  var editor = {
    plot: null, cells: new Map(), nextVersion: 1, baseVersion: 0,
    tool: "grass", block: 1, mode: "build", layer: 0,
    undo: [], redo: [], open: false, legacy: false,
    gl: null, prog: null, skyProg: null, vao: null, skyVao: null,
    instBuf: null, tex: null, opCount: 0, trCount: 0, dirty: true,
    cam: { yaw: 0.75, pitch: -0.55, dist: 47, tx: 16, ty: 2, tz: 16 },
    aspect: 1, raf: 0, prLevel: 0, frames: 0, fpsTs: 0,
    hover: null, draftRestored: false, clearArm: 0, savedPitch: null
  };
  function cellKey(x, y, z) { return x + "," + y + "," + z; }
  function editorData() {
    return [...editor.cells.values()];
  }
  function edEnvelopeObj() {
    if (editor.plot === null) return null;
    return { p: "katlas", op: "build", plot: editor.plot,
      v: editor.nextVersion || 1, data: editorData() };
  }
  function editorBytes() {
    var o = edEnvelopeObj();
    if (!o) return 0;
    return new TextEncoder().encode(JSON.stringify(o)).length;
  }

  /* ---- materials atlas: 2048x512 canvas, 8x4 tiles of
   * 256x128; left half of a tile = side texture, right half =
   * top texture (matching edBoxGeometry UVs). Procedural pixel
   * patterns in each block's palette colour — original art,
   * drawn from the palette table only. NOTE: canvas textures
   * upload unflipped, so face v=1 (top) samples the canvas
   * BOTTOM — the grass side strip is drawn at the tile bottom
   * so it lands at the top of the face. ---- */
  function edTexture(gl) {
    var cv = document.createElement("canvas");
    cv.width = 2048; cv.height = 512;
    var c = cv.getContext && cv.getContext("2d");
    if (!c) return null;
    function tileXY(i) { return [(i % 8) * 256, Math.floor(i / 8) * 128]; }
    function speck(x0, y0, w, h, cols, n, seed, smin, smax) {
      var r = rng(seed);
      for (var i = 0; i < n; i++) {
        c.fillStyle = cols[Math.floor(r() * cols.length)];
        var s = smin + r() * (smax - smin);
        c.fillRect(x0 + r() * (w - s), y0 + r() * (h - s), s, s);
      }
    }
    function base(x0, y0, col) { c.fillStyle = col; c.fillRect(x0, y0, 128, 128); }
    PALETTE.forEach(function (p) {
      var id = p[0], col = p[2], t = tileXY(id - 1);
      var sx = t[0], tx = t[0] + 128, ty = t[1];
      base(sx, ty, col); base(tx, ty, col);
      var seed = 7000 + id * 131;
      if (id === 1) { /* Grass: dirt sides, green cap + top */
        base(sx, ty, "#8a5a2b"); base(tx, ty, "#4caf50");
        speck(sx, ty, 128, 128, ["#79512a", "#96652f", "#6e4520"], 260, seed, 3, 9);
        speck(tx, ty, 128, 128, ["#43a047", "#57bb5b", "#3d9142"], 320, seed + 1, 3, 8);
        c.fillStyle = "#4caf50"; c.fillRect(sx, ty + 96, 128, 32);
        speck(sx, ty + 92, 128, 36, ["#57bb5b", "#43a047"], 60, seed + 2, 3, 7);
      } else if (id === 2) { /* Dirt */
        speck(sx, ty, 128, 128, ["#79512a", "#96652f", "#6e4520", "#a06a35"], 420, seed, 3, 10);
        speck(tx, ty, 128, 128, ["#79512a", "#96652f", "#6e4520", "#a06a35"], 420, seed + 1, 3, 10);
      } else if (id === 3 || id === 11) { /* Stone / Concrete */
        speck(sx, ty, 128, 128, ["#7a7a80", "#9a9aa0", "#6c6c72"], 200, seed, 4, 12);
        speck(tx, ty, 128, 128, ["#7a7a80", "#9a9aa0", "#6c6c72"], 200, seed + 1, 4, 12);
      } else if (id === 4) { /* Cobble: rounded cell grid */
        [sx, tx].forEach(function (x0, k) {
          c.fillStyle = "#5a5a60"; c.fillRect(x0, ty, 128, 128);
          var r = rng(seed + k);
          for (var gy = 0; gy < 4; gy++) for (var gx = 0; gx < 4; gx++) {
            c.fillStyle = ["#76767c", "#82828a", "#6e6e74"][Math.floor(r() * 3)];
            c.fillRect(x0 + gx * 32 + 3, ty + gy * 32 + 3, 26, 26);
          }
        });
      } else if (id === 5) { /* Planks: boards + seams + nails */
        [sx, tx].forEach(function (x0) {
          for (var b = 0; b < 4; b++) {
            c.fillStyle = b % 2 ? "#a8843f" : "#b08954";
            c.fillRect(x0, ty + b * 32, 128, 32);
            c.fillStyle = "#6e4520"; c.fillRect(x0, ty + b * 32, 128, 3);
            c.fillStyle = "#54350f";
            c.fillRect(x0 + 8, ty + b * 32 + 13, 5, 5);
            c.fillRect(x0 + 115, ty + b * 32 + 13, 5, 5);
          }
          speck(x0, ty, 128, 128, ["#9c7a45", "#bb955c"], 90, seed, 3, 8);
        });
      } else if (id === 6) { /* Log: bark stripes side, rings top */
        var r6 = rng(seed);
        for (var s6 = 0; s6 < 9; s6++) {
          c.fillStyle = ["#5d3f20", "#75522a", "#4c3319"][Math.floor(r6() * 3)];
          c.fillRect(sx + s6 * 15, ty, 9 + r6() * 5, 128);
        }
        c.fillStyle = "#c8a165"; c.fillRect(tx, ty, 128, 128);
        c.strokeStyle = "#8a5a2b"; c.lineWidth = 4;
        [18, 34, 50].forEach(function (rr) {
          c.beginPath(); c.arc(tx + 64, ty + 64, rr, 0, 7); c.stroke();
        });
      } else if (id === 7) { /* Leaves */
        speck(sx, ty, 128, 128, ["#256b2a", "#35963c", "#1d571f", "#2e7d32"], 520, seed, 4, 11);
        speck(tx, ty, 128, 128, ["#256b2a", "#35963c", "#1d571f", "#2e7d32"], 520, seed + 1, 4, 11);
      } else if (id === 8) { /* Glass: pale + frame + shine */
        [sx, tx].forEach(function (x0) {
          c.fillStyle = "#dff6fa"; c.fillRect(x0, ty, 128, 128);
          c.fillStyle = "#a8ccd4"; c.fillRect(x0, ty, 128, 7);
          c.fillRect(x0, ty + 121, 128, 7); c.fillRect(x0, ty, 7, 128);
          c.fillRect(x0 + 121, ty, 7, 128);
          c.fillStyle = "rgba(255,255,255,0.75)";
          c.beginPath(); c.moveTo(x0 + 26, ty + 128);
          c.lineTo(x0 + 66, ty); c.lineTo(x0 + 88, ty);
          c.lineTo(x0 + 48, ty + 128); c.closePath(); c.fill();
        });
      } else if (id === 9) { /* Sand */
        speck(sx, ty, 128, 128, ["#d8cb8d", "#efe3ae", "#cbbd7c"], 380, seed, 2, 6);
        speck(tx, ty, 128, 128, ["#d8cb8d", "#efe3ae", "#cbbd7c"], 380, seed + 1, 2, 6);
      } else if (id === 10) { /* Brick courses */
        [sx, tx].forEach(function (x0, k) {
          c.fillStyle = "#7d7d84"; c.fillRect(x0, ty, 128, 128);
          for (var row = 0; row < 4; row++) {
            for (var colI = 0; colI < 2; colI++) {
              var off = row % 2 ? 32 : 0;
              c.fillStyle = ["#a34a3a", "#9c4436", "#ad5140"][(row + colI) % 3];
              c.fillRect(x0 + colI * 64 + off - (off && colI === 1 ? 64 : 0) + (off ? 0 : 0), ty + row * 32 + 3, 58, 26);
            }
            if (row % 2) { c.fillStyle = "#a34a3a"; c.fillRect(x0 + 96, ty + row * 32 + 3, 58, 26); }
          }
        });
      } else if (id === 12) { /* Obsidian */
        speck(sx, ty, 128, 128, ["#17131f", "#2e2440", "#241f31"], 200, seed, 3, 9);
        speck(tx, ty, 128, 128, ["#17131f", "#2e2440", "#241f31"], 200, seed + 1, 3, 9);
      } else if (id === 13 || id === 14) { /* Gold / Iron: shine band */
        [sx, tx].forEach(function (x0) {
          c.fillStyle = "rgba(255,255,255,0.35)";
          c.fillRect(x0 + 14, ty, 16, 128);
          speck(x0, ty, 128, 128, [col], 40, seed, 3, 7);
        });
      } else if (id >= 15 && id <= 20) { /* Neon: bright core */
        [sx, tx].forEach(function (x0) {
          c.fillStyle = "rgba(255,255,255,0.5)"; c.fillRect(x0 + 24, ty + 24, 80, 80);
          c.fillStyle = col; c.fillRect(x0 + 34, ty + 34, 60, 60);
        });
      } else if (id === 25) { /* Water: gradient + wave lines */
        [sx, tx].forEach(function (x0, k) {
          var g = c.createLinearGradient(0, ty, 0, ty + 128);
          g.addColorStop(0, "#4aa3e8"); g.addColorStop(1, "#1c5fb8");
          c.fillStyle = g; c.fillRect(x0, ty, 128, 128);
          c.strokeStyle = "rgba(220,245,255,0.65)"; c.lineWidth = 3;
          var rw = rng(seed + k);
          for (var wv = 0; wv < 5; wv++) {
            var wy = ty + 14 + wv * 24 + rw() * 6;
            c.beginPath(); c.moveTo(x0 + 6, wy);
            c.bezierCurveTo(x0 + 34, wy - 7, x0 + 62, wy + 7, x0 + 122, wy - 3);
            c.stroke();
          }
        });
      } else { /* flat colours with a whisper of noise */
        speck(sx, ty, 128, 128, [col], 60, seed, 3, 8);
        speck(tx, ty, 128, 128, [col], 60, seed + 1, 3, 8);
      }
    });
    /* plain tile (highlight / ghost plane / lot) */
    var pt = tileXY(ED_TILE_PLAIN);
    c.fillStyle = "#ffffff"; c.fillRect(pt[0], pt[1], 256, 128);
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA,
      gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  /* Box geometry with material UVs: side faces sample the
   * tile's left half, top/bottom the right half. */
  function edBoxGeometry() {
    var F = [0.0, 0.0, 0.5, 1.0], R = [0.5, 0.0, 1.0, 1.0];
    var faces = [
      { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uv: F },
      { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uv: F },
      { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], uv: F },
      { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uv: F },
      { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], uv: R },
      { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], uv: R }
    ];
    var verts = [], idxs = [];
    faces.forEach(function (f, fi) {
      var uvs = [[f.uv[0], f.uv[1]], [f.uv[2], f.uv[1]],
        [f.uv[2], f.uv[3]], [f.uv[0], f.uv[3]]];
      f.c.forEach(function (p, i) {
        verts.push(p[0], p[1], p[2], f.n[0], f.n[1], f.n[2],
          uvs[i][0], uvs[i][1]);
      });
      var b = fi * 4;
      idxs.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    return { verts: new Float32Array(verts), idxs: new Uint16Array(idxs) };
  }
  var ED_VS = [
    "attribute vec3 pos; attribute vec3 nor; attribute vec2 uv;",
    "attribute vec3 ipos; attribute vec3 iscale; attribute vec3 itint;",
    "attribute vec4 iuv;",
    "uniform mat4 view; uniform mat4 proj; uniform vec3 sunDir;",
    "varying vec2 vuv; varying vec3 vtint; varying float vlight;",
    "varying float valpha; varying float vflag; varying vec3 vwp;",
    "void main(){ vec3 wp = ipos + pos * iscale;",
    "vec4 mv = view * vec4(wp, 1.0);",
    "gl_Position = proj * mv;",
    "vuv = iuv.xy + uv * vec2(0.125, 0.25); vtint = itint;",
    "vlight = 0.42 + 0.58 * max(dot(nor, sunDir), 0.0);",
    "valpha = iuv.z; vflag = iuv.w; vwp = wp; }"
  ].join("\n");
  var ED_FS = [
    "precision mediump float;",
    "varying vec2 vuv; varying vec3 vtint; varying float vlight;",
    "varying float valpha; varying float vflag; varying vec3 vwp;",
    "uniform sampler2D tex; uniform float uTime;",
    "void main(){ vec4 t = texture2D(tex, vuv);",
    "vec3 col = t.rgb * vtint * vlight;",
    "float a = valpha;",
    "if (vflag > 0.5) {",
    "  float w = 0.5 + 0.5 * sin(uTime * 2.0 + vwp.x * 1.9 + vwp.z * 1.6);",
    "  a *= 0.80 + 0.16 * w; col += vec3(0.04, 0.07, 0.09) * w; }",
    "gl_FragColor = vec4(col, a); }"
  ].join("\n");

  /* ---- editor GL ---- */
  function edGlInit() {
    if (editor.gl) return true;
    var cv = $("ka-ed-canvas");
    if (!cv || !cv.getContext) return false;
    var gl = null;
    try { gl = cv.getContext("webgl2", { antialias: true }); }
    catch (e) { gl = null; }
    if (!gl || !gl.createShader || !gl.createBuffer || !gl.createProgram) return false;
    var prog = cityProgram(gl, ED_VS, ED_FS);
    var skyProg = cityProgram(gl, CITY_SKY_VS, CITY_SKY_FS);
    var tex = edTexture(gl);
    if (!prog || !skyProg || !tex) return false;
    function attr(p, name, size, stride, off, divisor) {
      var loc = gl.getAttribLocation(p, name);
      if (loc < 0) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
      if (divisor) gl.vertexAttribDivisor(loc, 1);
    }
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    var geo = edBoxGeometry();
    var gb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, gb);
    gl.bufferData(gl.ARRAY_BUFFER, geo.verts, gl.STATIC_DRAW);
    var ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.idxs, gl.STATIC_DRAW);
    attr(prog, "pos", 3, 32, 0, 0);
    attr(prog, "nor", 3, 32, 12, 0);
    attr(prog, "uv", 2, 32, 24, 0);
    var instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    attr(prog, "ipos", 3, 52, 0, 1);
    attr(prog, "iscale", 3, 52, 12, 1);
    attr(prog, "itint", 3, 52, 24, 1);
    attr(prog, "iuv", 4, 52, 36, 1);
    editor.aLoc = {
      ipos: gl.getAttribLocation(prog, "ipos"),
      iscale: gl.getAttribLocation(prog, "iscale"),
      itint: gl.getAttribLocation(prog, "itint"),
      iuv: gl.getAttribLocation(prog, "iuv")
    };
    var skyVao = gl.createVertexArray();
    gl.bindVertexArray(skyVao);
    var sb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    attr(skyProg, "spos", 2, 0, 0, 0);
    gl.bindVertexArray(null);
    gl.useProgram(prog);
    gl.uniform3f(gl.getUniformLocation(prog, "sunDir"), -0.55, 0.62, -0.45);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(prog, "tex"), 0);
    gl.enable(gl.DEPTH_TEST);
    editor.gl = gl; editor.prog = prog; editor.skyProg = skyProg;
    editor.vao = vao; editor.skyVao = skyVao;
    editor.instBuf = instBuf; editor.tex = tex;
    return true;
  }
  function edPushInst(list, x, y, z, sx, sy, sz, tile, alpha, flag, tint) {
    list.push(x, y, z, sx, sy, sz, tint[0], tint[1], tint[2],
      (tile % 8) * 0.125, Math.floor(tile / 8) * 0.25, alpha, flag);
  }
  function edCompose() {
    var op = [], tr = [];
    /* ground lot under the plot (flat dark slab, like the city) */
    edPushInst(op, 0, -1, 0, 32, 1, 32, ED_TILE_PLAIN, 1, 0, [0.20, 0.16, 0.13]);
    editor.cells.forEach(function (c) {
      var m = edBlockMeta(c[3]);
      edPushInst(m.alpha < 1 ? tr : op, c[0], c[1], c[2], 1, 1, 1,
        m.tile, m.alpha, m.water, [1, 1, 1]);
    });
    if (editor.layer > 0 && editor.mode === "build") {
      edPushInst(tr, 0, editor.layer - 0.03, 0, 32, 0.06, 32,
        ED_TILE_PLAIN, 0.13, 0, [1.0, 0.77, 0.26]);
    }
    if (editor.hover) {
      edPushInst(tr, editor.hover[0] - 0.03, editor.hover[1] - 0.03,
        editor.hover[2] - 0.03, 1.06, 1.06, 1.06,
        ED_TILE_PLAIN, 0.30, 0, [1, 1, 1]);
    }
    var gl = editor.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, editor.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER,
      new Float32Array(op.concat(tr)), gl.DYNAMIC_DRAW);
    editor.opCount = op.length / 13;
    editor.trCount = tr.length / 13;
    editor.dirty = false;
  }
  var ED_PR_STEPS = [2, 1.5, 1.25, 1];
  function edCamPos() {
    var c = editor.cam;
    var cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    var fx = Math.sin(c.yaw) * cp, fy = sp, fz = -Math.cos(c.yaw) * cp;
    return [c.tx - fx * c.dist, c.ty - fy * c.dist, c.tz - fz * c.dist];
  }
  function edRenderFrame(ts) {
    var gl = editor.gl, cv = $("ka-ed-canvas");
    if (!gl || !cv) return;
    var w = cv.clientWidth || 300, h = cv.clientHeight || 300;
    var pr = Math.min(window.devicePixelRatio || 1,
      ED_PR_STEPS[editor.prLevel]);
    var bw = Math.max(2, Math.round(w * pr)), bh = Math.max(2, Math.round(h * pr));
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    editor.aspect = cv.width / Math.max(1, cv.height);
    gl.viewport(0, 0, cv.width, cv.height);
    if (editor.dirty) edCompose();
    var pos = edCamPos();
    var cam = { x: pos[0], y: pos[1], z: pos[2],
      yaw: editor.cam.yaw, pitch: editor.cam.pitch };
    var viewM = cityMatView(new Float32Array(16), cam);
    var projM = cityMatPerspective(new Float32Array(16),
      ED_FOV, editor.aspect, 0.1, 400);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(editor.skyProg);
    gl.bindVertexArray(editor.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.useProgram(editor.prog);
    gl.uniformMatrix4fv(gl.getUniformLocation(editor.prog, "view"), false, viewM);
    gl.uniformMatrix4fv(gl.getUniformLocation(editor.prog, "proj"), false, projM);
    gl.uniform1f(gl.getUniformLocation(editor.prog, "uTime"), ts * 0.001);
    gl.bindVertexArray(editor.vao);
    gl.disable(gl.BLEND);
    if (editor.opCount) {
      gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, editor.opCount);
    }
    if (editor.trCount) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      edInstOffset(editor.opCount);
      gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT,
        0, editor.trCount);
      edInstOffset(0);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }
  /* Re-point the instanced attributes at instance n of the
   * shared buffer (drawElementsInstanced always starts at
   * instance 0, so the transparent range needs this). */
  function edInstOffset(n) {
    var gl = editor.gl, L = editor.aLoc;
    if (!L) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, editor.instBuf);
    var base = n * 52;
    if (L.ipos >= 0) gl.vertexAttribPointer(L.ipos, 3, gl.FLOAT, false, 52, base);
    if (L.iscale >= 0) gl.vertexAttribPointer(L.iscale, 3, gl.FLOAT, false, 52, base + 12);
    if (L.itint >= 0) gl.vertexAttribPointer(L.itint, 3, gl.FLOAT, false, 52, base + 24);
    if (L.iuv >= 0) gl.vertexAttribPointer(L.iuv, 4, gl.FLOAT, false, 52, base + 36);
  }
  function edFrame(ts) {
    if (!editor.open) return;
    editor.raf = requestAnimationFrame(edFrame);
    editor.frames++;
    if (ts - editor.fpsTs >= 500) {
      var fps = Math.round(editor.frames * 1000 / Math.max(1, ts - editor.fpsTs));
      editor.frames = 0; editor.fpsTs = ts;
      if (fps > 0 && fps < 45 && editor.prLevel < ED_PR_STEPS.length - 1) {
        editor.prLevel++;
      }
    }
    edRenderFrame(ts);
  }

  /* ---- picking: voxel DDA over the plot grid (same ray
   * construction as cityRaycast) ---- */
  function edRay(nx, ny) {
    var pos = edCamPos();
    var cp = Math.cos(editor.cam.pitch), sp = Math.sin(editor.cam.pitch);
    var fx = Math.sin(editor.cam.yaw) * cp, fy = sp, fz = -Math.cos(editor.cam.yaw) * cp;
    var rx = -fz, ry = 0, rz = fx;
    var rl = Math.sqrt(rx * rx + rz * rz) || 1; rx /= rl; rz /= rl;
    var ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    var t = Math.tan(ED_FOV / 2), asp = editor.aspect || 1;
    var dx = fx + rx * nx * t * asp + ux * ny * t;
    var dy = fy + ry * nx * t * asp + uy * ny * t;
    var dz = fz + rz * nx * t * asp + uz * ny * t;
    var dl = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    return { o: pos, d: [dx / dl, dy / dl, dz / dl] };
  }
  /* Returns {hx,hy,hz (hit cell or -1), px,py,pz (placement
   * cell), ground} or null. */
  function edPick(nx, ny) {
    var r = edRay(nx, ny), o = r.o, d = r.d;
    var mn = [0, 0, 0], mx = [PLOT_W, PLOT_H, PLOT_W];
    var tmin = 0, tmax = Infinity, nAxis = -1, nSign = 0, boxOk = true;
    for (var a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-9) {
        if (o[a] < mn[a] || o[a] >= mx[a]) boxOk = false;
      } else {
        var ta = (mn[a] - o[a]) / d[a], tb = (mx[a] - o[a]) / d[a];
        if (ta > tb) { var tmp = ta; ta = tb; tb = tmp; }
        if (ta > tmin) { tmin = ta; nAxis = a; nSign = d[a] > 0 ? -1 : 1; }
        if (tb < tmax) tmax = tb;
      }
    }
    var hit = null;
    if (boxOk && tmax >= Math.max(tmin, 0)) {
      var ex = o[0] + d[0] * tmin, ey = o[1] + d[1] * tmin, ez = o[2] + d[2] * tmin;
      var cx = Math.min(PLOT_W - 1, Math.max(0, Math.floor(ex + (nAxis === 0 ? (nSign < 0 ? 0.001 : -0.001) : 0))));
      var cy = Math.min(PLOT_H - 1, Math.max(0, Math.floor(ey + (nAxis === 1 ? (nSign < 0 ? 0.001 : -0.001) : 0))));
      var cz = Math.min(PLOT_W - 1, Math.max(0, Math.floor(ez + (nAxis === 2 ? (nSign < 0 ? 0.001 : -0.001) : 0))));
      var step = [0, 0, 0], td = [Infinity, Infinity, Infinity], tm = [Infinity, Infinity, Infinity];
      var cell = [cx, cy, cz];
      for (var b = 0; b < 3; b++) {
        if (Math.abs(d[b]) < 1e-9) continue;
        step[b] = d[b] > 0 ? 1 : -1;
        td[b] = Math.abs(1 / d[b]);
        var frac = (b === 0 ? ex : b === 1 ? ey : ez) - Math.floor(b === 0 ? ex : b === 1 ? ey : ez);
        tm[b] = (step[b] > 0 ? 1 - frac : frac) * td[b];
      }
      var norm = [0, 0, 0];
      if (nAxis >= 0) norm[nAxis] = nSign;
      var last = [cx, cy, cz], t = tmin;
      for (var i = 0; i < 220 && !hit; i++) {
        if (editor.cells.has(cellKey(cell[0], cell[1], cell[2]))) {
          hit = { hx: cell[0], hy: cell[1], hz: cell[2],
            px: last[0] + (i === 0 ? norm[0] : 0),
            py: last[1] + (i === 0 ? norm[1] : 0),
            pz: last[2] + (i === 0 ? norm[2] : 0), t: t, ground: false };
          if (i > 0) { hit.px = last[0]; hit.py = last[1]; hit.pz = last[2]; }
          break;
        }
        last = [cell[0], cell[1], cell[2]];
        var ax = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : (tm[1] < tm[2] ? 1 : 2);
        cell[ax] += step[ax];
        t = tmin + tm[ax];
        tm[ax] += td[ax];
        if (cell[0] < 0 || cell[0] >= PLOT_W || cell[1] < 0
            || cell[1] >= PLOT_H || cell[2] < 0 || cell[2] >= PLOT_W) break;
      }
    }
    var ground = null;
    if (Math.abs(d[1]) > 1e-9) {
      var tg = (editor.layer - o[1]) / d[1];
      if (tg > 0) {
        var gx = o[0] + d[0] * tg, gz = o[2] + d[2] * tg;
        if (gx >= 0 && gx < PLOT_W && gz >= 0 && gz < PLOT_W) {
          ground = { hx: -1, hy: -1, hz: -1,
            px: Math.floor(gx), py: editor.layer, pz: Math.floor(gz),
            t: tg, ground: true };
        }
      }
    }
    if (hit && (!ground || hit.t <= ground.t)) return hit;
    return ground;
  }
  function edProject(x, y, z) {
    var pos = edCamPos();
    var cam = { x: pos[0], y: pos[1], z: pos[2],
      yaw: editor.cam.yaw, pitch: editor.cam.pitch };
    var viewM = cityMatView(new Float32Array(16), cam);
    var projM = cityMatPerspective(new Float32Array(16),
      ED_FOV, editor.aspect || 1, 0.1, 400);
    var vx = viewM[0] * x + viewM[4] * y + viewM[8] * z + viewM[12];
    var vy = viewM[1] * x + viewM[5] * y + viewM[9] * z + viewM[13];
    var vz = viewM[2] * x + viewM[6] * y + viewM[10] * z + viewM[14];
    var cx2 = projM[0] * vx + projM[4] * vy + projM[8] * vz + projM[12];
    var cy2 = projM[1] * vx + projM[5] * vy + projM[9] * vz + projM[13];
    var cw = projM[3] * vx + projM[7] * vy + projM[11] * vz + projM[15];
    if (cw <= 0) return null;
    var cv = $("ka-ed-canvas");
    var w = cv ? cv.clientWidth || 300 : 300, h = cv ? cv.clientHeight || 300 : 300;
    return { x: (cx2 / cw * 0.5 + 0.5) * w, y: (0.5 - cy2 / cw * 0.5) * h };
  }
  function edDebugPixel(x, y, z) {
    if (!editor.gl) return null;
    edRenderFrame(performance.now());
    var p = edProject(x, y, z);
    var cv = $("ka-ed-canvas");
    if (!p || !cv) return null;
    var gl = editor.gl;
    var px = Math.round(p.x / cv.clientWidth * cv.width);
    var py = Math.round(cv.height - p.y / cv.clientHeight * cv.height);
    var buf = new Uint8Array(4);
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    return [buf[0], buf[1], buf[2], buf[3]];
  }

  /* ---- mutations (single path for taps, drags, stamps,
   * API calls and the 2D fallback — the envelope is built
   * from this same map) ---- */
  function edSet(x, y, z, id) {
    if (x < 0 || x >= PLOT_W || z < 0 || z >= PLOT_W || y < 0 || y >= PLOT_H) return false;
    var k = cellKey(x, y, z);
    if (id === 0 || id === null) {
      if (!editor.cells.has(k)) return false;
      editor.cells.delete(k);
    } else {
      if (editor.cells.get(k) === id) return false;
      editor.cells.set(k, [x, y, z, id]);
    }
    editor.dirty = true;
    return true;
  }
  function edPushUndo() {
    editor.undo.push(editorData());
    if (editor.undo.length > 60) editor.undo.shift();
    editor.redo = [];
  }
  function edRestore(data) {
    editor.cells = new Map();
    data.forEach(function (e) { editor.cells.set(cellKey(e[0], e[1], e[2]), e); });
    editor.dirty = true;
    edMeta(); edSaveDraftSoon();
  }
  function edUndo() {
    if (!editor.undo.length) { say("Nothing to undo."); return; }
    editor.redo.push(editorData());
    edRestore(editor.undo.pop());
    say("Undo — " + editor.cells.size + " blocks in draft.");
  }
  function edRedo() {
    if (!editor.redo.length) { say("Nothing to redo."); return; }
    editor.undo.push(editorData());
    edRestore(editor.redo.pop());
    say("Redo — " + editor.cells.size + " blocks in draft.");
  }
  function edTreeAt(x, y, z) {
    var n = 0;
    function put(bx, by, bz, id, force) {
      if (bx < 0 || bx >= PLOT_W || bz < 0 || bz >= PLOT_W || by < 0 || by >= PLOT_H) return;
      if (!force && editor.cells.has(cellKey(bx, by, bz))) return;
      if (edSet(bx, by, bz, id)) n++;
    }
    var t;
    for (t = 0; t < 4; t++) put(x, y + t, z, 6, true);
    var dx, dz;
    for (dx = -1; dx <= 1; dx++) for (dz = -1; dz <= 1; dz++) {
      if (dx || dz) put(x + dx, y + 2, z + dz, 7, false);
      put(x + dx, y + 3, z + dz, 7, false);
    }
    [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]].forEach(function (o) {
      put(x + o[0], y + 4, z + o[1], 7, false);
    });
    return n;
  }
  function edFillGround() {
    if (editor.plot === null) { say("Open the editor on one of your plots first."); return; }
    edPushUndo();
    var n = 0;
    for (var x = 0; x < PLOT_W; x++) for (var z = 0; z < PLOT_W; z++) {
      if (edSet(x, 0, z, 1)) n++;
    }
    edMeta(); edSaveDraftSoon();
    say("Grass floor laid — " + n + " cells filled at ground level. "
      + editor.cells.size + " blocks in draft.");
  }
  function edClearPlot() {
    if (editor.plot === null) return;
    var now = Date.now();
    if (now - editor.clearArm > 4000) {
      editor.clearArm = now;
      say("Clear the whole plot? Tap Clear plot again within 4 seconds to confirm. "
        + "Undo can still bring it back; nothing is published by clearing.");
      return;
    }
    editor.clearArm = 0;
    edPushUndo();
    var n = editor.cells.size;
    editor.cells = new Map();
    editor.dirty = true;
    edMeta(); edSaveDraftSoon();
    say("Plot cleared — " + n + " blocks removed from the draft. Undo brings them back.");
  }
  /* ---- build generator (2026-12-26): procedural style
   * families mirrored verbatim from src/katlas-generate.js
   * (GEN CORE). Same family + seed + settings reproduce the
   * identical draft; output lands in the same cells map the
   * publish envelope is built from. ---- */
  /* ==== GEN CORE — mirrored verbatim into src/katlas-ui.js ==== */
  var GEN_W = 32, GEN_H = 64, GEN_MAX_BYTES = 65000;
  /* Palette ids (mirror of src/katlas.js KATLAS_BLOCK_TYPES). */
  var GEN_BLOCKS = { grass: 1, dirt: 2, stone: 3, cobble: 4,
    planks: 5, log: 6, leaves: 7, glass: 8, sand: 9, brick: 10,
    concrete: 11, obsidian: 12, gold: 13, iron: 14, neonRed: 15,
    neonOrange: 16, neonGreen: 17, neonBlue: 18, neonPurple: 19,
    neonPink: 20, white: 21, black: 22, crimson: 23, royal: 24,
    water: 25 };
  var GEN_NEONS = [15, 16, 17, 18, 19, 20];
  var GEN_DENSITY_STEPS = 10, GEN_HEIGHT_STEPS = 3;
  /* Structures stop being added past this many non-floor blocks;
   * the byte-fit pass below is the hard guarantee. */
  var GEN_STRUCT_SOFT_CAP = 2900;

  function genRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function genRi(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
  function genPick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
  function genChance(r, p) { return r() < p; }
  function genShuffle(r, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function genKey(x, y, z) { return x + ',' + y + ',' + z; }

  function genScene() {
    var cells = new Map(), decor = [];
    var s = {
      cells: cells, decor: decor,
      set: function (x, y, z, id, dec) {
        if (x < 0 || x >= GEN_W || z < 0 || z >= GEN_W
            || y < 0 || y >= GEN_H || !id) return false;
        var k = genKey(x, y, z);
        if (!cells.has(k) && dec) decor.push(k);
        cells.set(k, [x, y, z, id]);
        return true;
      },
      get: function (x, y, z) {
        var c = cells.get(genKey(x, y, z));
        return c ? c[3] : 0;
      },
      has: function (x, y, z) { return cells.has(genKey(x, y, z)); },
      count: function () { return cells.size; },
    };
    return s;
  }
  function genFloor(s, fn) {
    for (var x = 0; x < GEN_W; x++) for (var z = 0; z < GEN_W; z++) {
      var id = fn(x, z);
      if (id) s.set(x, 0, z, id, false);
    }
  }
  function genBox(s, x0, y0, z0, x1, y1, z1, id) {
    for (var x = x0; x <= x1; x++) for (var z = z0; z <= z1; z++) {
      for (var y = y0; y <= y1; y++) s.set(x, y, z, id, false);
    }
  }
  function genCap(s, x0, z0, x1, z1, y, id) {
    for (var x = x0; x <= x1; x++) for (var z = z0; z <= z1; z++) {
      s.set(x, y, z, id, false);
    }
  }
  /* Perimeter walls of the rect, y0..y1. fn(x,z,y) may return a
   * block id, or 0 to leave a gap (doors / windows / damage). */
  function genWalls(s, x0, z0, x1, z1, y0, y1, fn) {
    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        var a = fn(x, z0, y); if (a) s.set(x, y, z0, a, false);
        var b = fn(x, z1, y); if (b) s.set(x, y, z1, b, false);
      }
      for (var z = z0 + 1; z <= z1 - 1; z++) {
        var c = fn(x0, z, y); if (c) s.set(x0, y, z, c, false);
        var d = fn(x1, z, y); if (d) s.set(x1, y, z, d, false);
      }
    }
  }
  function genBattlements(s, x0, z0, x1, z1, y, id) {
    for (var x = x0; x <= x1; x++) {
      if ((x + z0) % 2 === 0) s.set(x, y, z0, id, false);
      if ((x + z1) % 2 === 0) s.set(x, y, z1, id, false);
    }
    for (var z = z0 + 1; z <= z1 - 1; z++) {
      if ((x0 + z) % 2 === 0) s.set(x0, y, z, id, false);
      if ((x1 + z) % 2 === 0) s.set(x1, y, z, id, false);
    }
  }
  /* Gable roof over the rect at wall-top yTop (first roof row is
   * yTop+1). Ridge runs along x when axis==='x', else along z.
   * Ends are filled with endId up to the roof line. */
  function genGable(s, x0, z0, x1, z1, yTop, roofId, endId, axis) {
    var i, x, z, y;
    if (axis === 'x') {
      for (i = 0; z0 + i <= z1 - i; i++) {
        y = yTop + 1 + i;
        for (x = x0 - 1; x <= x1 + 1; x++) {
          s.set(x, y, z0 + i, roofId, false);
          if (z1 - i !== z0 + i) s.set(x, y, z1 - i, roofId, false);
        }
        if (endId) {
          for (z = z0 + i + 1; z <= z1 - i - 1; z++) {
            s.set(x0, y, z, endId, false); s.set(x1, y, z, endId, false);
          }
        }
      }
    } else {
      for (i = 0; x0 + i <= x1 - i; i++) {
        y = yTop + 1 + i;
        for (z = z0 - 1; z <= z1 + 1; z++) {
          s.set(x0 + i, y, z, roofId, false);
          if (x1 - i !== x0 + i) s.set(x1 - i, y, z, roofId, false);
        }
        if (endId) {
          for (x = x0 + i + 1; x <= x1 - i - 1; x++) {
            s.set(x, y, z0, endId, false); s.set(x, y, z1, endId, false);
          }
        }
      }
    }
  }
  /* The editor's tree shape: 4-high log trunk + leaf canopy. */
  function genTree(s, x, z, r, baseY, tall) {
    var th = tall ? genRi(r, 5, 6) : 4, t;
    for (t = 0; t < th; t++) s.set(x, baseY + t, z, GEN_BLOCKS.log, true);
    var dx, dz, top = baseY + th;
    for (dx = -1; dx <= 1; dx++) for (dz = -1; dz <= 1; dz++) {
      if (dx || dz) s.set(x + dx, baseY + th - 2, z + dz, GEN_BLOCKS.leaves, true);
      s.set(x + dx, baseY + th - 1, z + dz, GEN_BLOCKS.leaves, true);
    }
    [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]].forEach(function (o) {
      s.set(x + o[0], top, z + o[1], GEN_BLOCKS.leaves, true);
    });
  }
  /* A house: perimeter walls (door gap + glass windows), floor
   * slab inside, gable roof. doorSide: 0 = south (z1), 1 = north
   * (z0), 2 = west (x0), 3 = east (x1). */
  function genHouse(s, r, x0, z0, w, dpt, wallH, wallId, roofId,
      floorId, doorSide) {
    var x1 = x0 + w - 1, z1 = z0 + dpt - 1;
    genCap(s, x0, z0, x1, z1, 0, floorId);
    var dcx = x0 + Math.floor(w / 2), dcz = z0 + Math.floor(dpt / 2);
    genWalls(s, x0, z0, x1, z1, 0, wallH - 1, function (x, z, y) {
      var onDoor = (doorSide === 0 && z === z1 && x === dcx)
        || (doorSide === 1 && z === z0 && x === dcx)
        || (doorSide === 2 && x === x0 && z === dcz)
        || (doorSide === 3 && x === x1 && z === dcz);
      if (onDoor && y <= 1) return 0;
      var corner = (x === x0 || x === x1) && (z === z0 || z === z1);
      if (!corner && y === Math.min(2, wallH - 1)
          && ((x + z) % 3 === 0)) return GEN_BLOCKS.glass;
      return wallId;
    });
    genGable(s, x0, z0, x1, z1, wallH - 1, roofId, wallId,
      w >= dpt ? 'x' : 'z');
  }
  /* Lamp post: 2 logs + glowing top (decor). */
  function genLamp(s, x, z, topId) {
    s.set(x, 1, z, GEN_BLOCKS.log, true);
    s.set(x, 2, z, GEN_BLOCKS.log, true);
    s.set(x, 3, z, topId, true);
  }

  var GEN_FAMILIES = [
    { id: 'city', name: 'City',
      blurb: 'Towers and avenues',
      themes: [
        { name: 'Concrete & Glass', ground: 11, road: 4, wall: 11, win: 8, roof: 3, accent: 13 },
        { name: 'Brick District', ground: 4, road: 22, wall: 10, win: 8, roof: 22, accent: 16 },
        { name: 'Neon Night', ground: 22, road: 12, wall: 22, win: 8, roof: 12, accent: 0 },
        { name: 'Royal Stone', ground: 3, road: 4, wall: 3, win: 8, roof: 24, accent: 13 },
      ] },
    { id: 'town', name: 'Town',
      blurb: 'Houses around lanes and a well',
      themes: [
        { name: 'Plank & Brick', wall: 5, wallAlt: 10, roof: 10, roofAlt: 23, lane: 4, path: 2 },
        { name: 'Whitewash', wall: 21, wallAlt: 21, roof: 23, roofAlt: 24, lane: 4, path: 9 },
        { name: 'Log & Stone', wall: 6, wallAlt: 3, roof: 5, roofAlt: 22, lane: 2, path: 2 },
      ] },
    { id: 'houses', name: 'Houses',
      blurb: 'A homestead cluster with yards',
      themes: [
        { name: 'Farmstead', wall: 5, barn: 23, roof: 10, fence: 6, path: 2 },
        { name: 'Brick Manor', wall: 10, barn: 22, roof: 22, fence: 3, path: 4 },
        { name: 'Whitewash Farm', wall: 21, barn: 10, roof: 24, fence: 5, path: 9 },
      ] },
    { id: 'cabins', name: 'Log Cabins',
      blurb: 'Cabins in the woods, campfire lit',
      themes: [
        { name: 'Pine Woods', wall: 6, roof: 5, path: 2 },
        { name: 'Stone Chimney', wall: 6, roof: 22, path: 4 },
        { name: 'Ember Camp', wall: 6, roof: 10, path: 2 },
      ] },
    { id: 'cave', name: 'Cave',
      blurb: 'A hollow rock dwelling',
      themes: [
        { name: 'Stone Hollow', rock: 3, ore: 13, glow: 16, under: 2 },
        { name: 'Obsidian Deep', rock: 12, ore: 14, glow: 19, under: 22 },
        { name: 'Crystal Hollow', rock: 3, ore: 0, glow: 18, under: 3 },
      ] },
    { id: 'castle', name: 'Castle',
      blurb: 'Walls, towers, a keep and a gate',
      themes: [
        { name: 'Royal Stone', wall: 3, trim: 24, banner: 23, plaza: 9 },
        { name: 'Obsidian Dark', wall: 12, trim: 19, banner: 23, plaza: 22 },
        { name: 'Iron Keep', wall: 11, trim: 14, banner: 15, plaza: 4 },
      ] },
    { id: 'forest', name: 'Forest Village',
      blurb: 'Huts and lanterns under big trees',
      themes: [
        { name: 'Lantern Woods', wall: 5, roof: 7, accent: 13 },
        { name: 'Log Hamlet', wall: 6, roof: 5, accent: 16 },
        { name: 'Elven Green', wall: 21, roof: 7, accent: 17 },
      ] },
    { id: 'ruins', name: 'Ruins',
      blurb: 'Broken walls and a lost artifact',
      themes: [
        { name: 'Fallen Stone', wall: 3, alt: 4, accent: 13 },
        { name: 'Royal Fallen', wall: 3, alt: 24, accent: 13 },
        { name: 'Obsidian Fallen', wall: 12, alt: 22, accent: 19 },
      ] },
  ];
  function genFamily(id) {
    for (var i = 0; i < GEN_FAMILIES.length; i++) {
      if (GEN_FAMILIES[i].id === id) return GEN_FAMILIES[i];
    }
    return null;
  }
  /* Honest variation count, computed: every family's themes x
   * density steps x height steps x the full 32-bit seed space. */
  function genVariantCount() {
    var themeTotal = 0;
    GEN_FAMILIES.forEach(function (f) { themeTotal += f.themes.length; });
    return themeTotal * GEN_DENSITY_STEPS * GEN_HEIGHT_STEPS * 4294967296;
  }

  function genCity(s, r, P) {
    var th = P.th;
    genFloor(s, function (x, z) {
      if ((x >= 14 && x <= 17) || (z >= 14 && z <= 17)) return th.road;
      return th.ground;
    });
    var quads = [[1, 1], [19, 1], [1, 19], [19, 19]];
    var spots = [];
    quads.forEach(function (q) {
      [[1, 1], [7, 1], [1, 7], [7, 7]].forEach(function (o) {
        spots.push([q[0] + o[0], q[1] + o[1]]);
      });
    });
    spots = genShuffle(r, spots);
    var want = Math.round(9 * P.d);
    for (var i = 0; i < spots.length && i < want; i++) {
      if (s.count() > GEN_STRUCT_SOFT_CAP) break;
      var sx = spots[i][0], sz = spots[i][1];
      var w = genRi(r, 4, 6), dp = genRi(r, 4, 6);
      var h = Math.max(5, Math.round(genRi(r, 8, 24) * P.hs));
      var accent = th.accent || genPick(r, GEN_NEONS);
      (function (sx, sz, w, dp, h, accent) {
        genWalls(s, sx, sz, sx + w - 1, sz + dp - 1, 0, h - 1,
          function (x, z, y) {
            if (y > 0 && y % 3 === 2) return th.win;
            return th.wall;
          });
        genCap(s, sx, sz, sx + w - 1, sz + dp - 1, h, th.roof);
        if (genChance(r, 0.55)) {
          var bx = sx + Math.floor(w / 2), bz = sz + Math.floor(dp / 2);
          s.set(bx, h + 1, bz, accent, true);
          if (genChance(r, 0.4)) s.set(bx, h + 2, bz, accent, true);
        }
      })(sx, sz, w, dp, h, accent);
    }
    var lamp;
    for (lamp = 0; lamp < 4; lamp++) {
      genLamp(s, 12, 4 + lamp * 8, th.accent || 18);
      genLamp(s, 19, 4 + lamp * 8, th.accent || 18);
      genLamp(s, 4 + lamp * 8, 12, th.accent || 18);
      genLamp(s, 4 + lamp * 8, 19, th.accent || 18);
    }
  }

  function genTown(s, r, P) {
    var th = P.th;
    genFloor(s, function (x, z) {
      if (z >= 15 && z <= 16) return th.lane;
      if (x === 15 || x === 16) return th.path;
      return GEN_BLOCKS.grass;
    });
    var spots = genShuffle(r, [
      [2, 3], [10, 2], [20, 3], [26, 2], [3, 9], [22, 9], [26, 9],
      [2, 20], [9, 21], [20, 20], [26, 21], [4, 26], [22, 26],
    ]);
    var want = Math.round(7 * P.d), i;
    for (i = 0; i < spots.length && i < want; i++) {
      if (s.count() > GEN_STRUCT_SOFT_CAP) break;
      var sx = spots[i][0], sz = spots[i][1];
      var south = sz < 15;
      genHouse(s, r, sx, sz, genRi(r, 5, 6), genRi(r, 4, 5),
        Math.max(3, Math.round(3 * P.hs)),
        genChance(r, 0.5) ? th.wall : th.wallAlt,
        genChance(r, 0.5) ? th.roof : th.roofAlt,
        GEN_BLOCKS.planks, south ? 0 : 1);
    }
    /* the well at the crossing */
    genWalls(s, 14, 14, 17, 17, 1, 1, function () { return GEN_BLOCKS.cobble; });
    s.set(15, 0, 15, GEN_BLOCKS.water, false);
    s.set(16, 0, 15, GEN_BLOCKS.water, false);
    s.set(15, 0, 16, GEN_BLOCKS.water, false);
    s.set(16, 0, 16, GEN_BLOCKS.water, false);
    [[14, 14], [17, 14], [14, 17], [17, 17]].forEach(function (c) {
      s.set(c[0], 2, c[1], GEN_BLOCKS.log, true);
    });
    genCap(s, 14, 14, 17, 17, 3, GEN_BLOCKS.planks);
    var trees = Math.round(6 * P.d);
    for (i = 0; i < trees; i++) {
      var tx = genRi(r, 1, 30), tz = genRi(r, 1, 30);
      if (Math.abs(tx - 15) <= 3 && Math.abs(tz - 15) <= 3) continue;
      if (s.get(tx, 0, tz) === GEN_BLOCKS.grass && !s.has(tx, 1, tz)) {
        genTree(s, tx, tz, r, 0, false);
      }
    }
  }

  function genHouses(s, r, P) {
    var th = P.th;
    genFloor(s, function (x, z) {
      if (x >= 14 && x <= 17 && z >= 20) return th.path;
      return GEN_BLOCKS.grass;
    });
    var spots = genShuffle(r, [[2, 2], [19, 2], [3, 12], [21, 12]]);
    var want = Math.min(spots.length, Math.max(2, Math.round(3 * P.d)));
    for (var i = 0; i < want; i++) {
      if (s.count() > GEN_STRUCT_SOFT_CAP) break;
      genHouse(s, r, spots[i][0], spots[i][1], genRi(r, 7, 9),
        genRi(r, 6, 7), Math.max(3, Math.round(4 * P.hs)),
        th.wall, th.roof, GEN_BLOCKS.planks, 0);
    }
    /* barn: open-front crimson shed */
    if (s.count() < GEN_STRUCT_SOFT_CAP) {
      var bx = 20, bz = 22;
      genCap(s, bx, bz, bx + 6, bz + 5, 0, GEN_BLOCKS.planks);
      genWalls(s, bx, bz, bx + 6, bz + 5, 0, 3, function (x, z, y) {
        if (z === bz + 5 && y <= 2 && x > bx && x < bx + 6) return 0;
        return th.barn;
      });
      genGable(s, bx, bz, bx + 6, bz + 5, 3, GEN_BLOCKS.black, th.barn, 'x');
    }
    /* garden rows + a small pond */
    var gx, gz;
    for (gx = 3; gx <= 10; gx++) for (gz = 22; gz <= 27; gz++) {
      if ((gz - 22) % 2 === 0) s.set(gx, 0, gz, GEN_BLOCKS.dirt, true);
      else if (genChance(r, 0.7)) s.set(gx, 1, gz, GEN_BLOCKS.leaves, true);
    }
    for (gx = 2; gx <= 11; gx++) {
      s.set(gx, 1, 21, th.fence, true); s.set(gx, 1, 28, th.fence, true);
    }
    for (gx = 24; gx <= 29; gx++) for (gz = 3; gz <= 7; gz++) {
      var dx = (gx - 26.5) / 3, dz = (gz - 5) / 2.4;
      if (dx * dx + dz * dz <= 1) s.set(gx, 0, gz, GEN_BLOCKS.water, true);
    }
    var trees = Math.round(5 * P.d);
    for (var t = 0; t < trees; t++) {
      var tx = genRi(r, 1, 30), tz = genRi(r, 1, 30);
      if (s.get(tx, 0, tz) === GEN_BLOCKS.grass && !s.has(tx, 1, tz)) {
        genTree(s, tx, tz, r, 0, genChance(r, 0.3));
      }
    }
  }

  function genCabins(s, r, P) {
    var th = P.th;
    genFloor(s, function () { return GEN_BLOCKS.grass; });
    var spots = genShuffle(r, [[4, 4], [20, 5], [11, 19], [22, 21]]);
    var want = Math.min(spots.length, Math.max(2, Math.round(3 * P.d)));
    for (var i = 0; i < want; i++) {
      if (s.count() > GEN_STRUCT_SOFT_CAP) break;
      var sx = spots[i][0], sz = spots[i][1];
      var w = genRi(r, 5, 6), dp = genRi(r, 4, 5);
      genHouse(s, r, sx, sz, w, dp, 3, th.wall, th.roof,
        GEN_BLOCKS.planks, genRi(r, 0, 3));
      /* stone chimney up the back wall, past the roofline */
      var cx = sx + w - 1, cz = sz + Math.floor(dp / 2), cy;
      for (cy = 0; cy <= 6; cy++) s.set(cx, cy, cz, GEN_BLOCKS.stone, false);
      /* wood pile beside the cabin */
      s.set(sx + 1, 1, sz + dp + 1, GEN_BLOCKS.log, true);
      s.set(sx + 2, 1, sz + dp + 1, GEN_BLOCKS.log, true);
      s.set(sx + 1, 2, sz + dp + 1, GEN_BLOCKS.log, true);
    }
    /* campfire between the cabins */
    var fx = 15, fz = 14;
    genWalls(s, fx - 1, fz - 1, fx + 1, fz + 1, 1, 1,
      function () { return GEN_BLOCKS.stone; });
    s.set(fx, 1, fz, GEN_BLOCKS.neonOrange, true);
    s.set(fx, 0, fz, GEN_BLOCKS.cobble, false);
    [[fx - 3, fz], [fx + 3, fz], [fx, fz - 3], [fx, fz + 3]].forEach(
      function (c) { s.set(c[0], 1, c[1], GEN_BLOCKS.log, true); });
    /* woods: a loose ring + scatter */
    var trees = Math.round(15 * P.d), t;
    for (t = 0; t < trees; t++) {
      var onRing = t < trees * 0.6;
      var tx = onRing ? genPick(r, [1, 2, 29, 30]) : genRi(r, 1, 30);
      var tz = onRing ? genRi(r, 1, 30) : genPick(r, [1, 2, 29, 30]);
      if (s.get(tx, 0, tz) === GEN_BLOCKS.grass && !s.has(tx, 1, tz)) {
        genTree(s, tx, tz, r, 0, genChance(r, 0.4));
      }
    }
  }

  function genCave(s, r, P) {
    var th = P.th;
    var cx = 16, cz = 16;
    var R = 12 + genRi(r, 0, 2);
    var H = Math.max(7, Math.round(11 * P.hs));
    var dir = genRi(r, 0, 3); /* 0 south, 1 north, 2 west, 3 east */
    var oreId = th.ore || 0;
    function domeH(x, z) {
      var dx = x - cx, dz = z - cz;
      var q = (dx * dx + dz * dz) / (R * R);
      if (q >= 1) return -1;
      return Math.max(1, Math.round(H * (1 - q)));
    }
    function voidH(x, z) {
      var dx = x - cx, dz = z - cz;
      var rr = Math.sqrt(dx * dx + dz * dz);
      if (rr > R * 0.55) return 0;
      return Math.max(0, Math.round((H * 0.45) * (1 - (rr / (R * 0.55)) ** 2)));
    }
    function inTunnel(x, z) {
      var dx = x - cx, dz = z - cz;
      var along = dir === 0 ? dz : dir === 1 ? -dz : dir === 2 ? -dx : dx;
      var perp = (dir === 0 || dir === 1) ? dx : dz;
      return along >= R * 0.3 && along <= R + 2 && Math.abs(perp) <= 1;
    }
    genFloor(s, function (x, z) {
      return domeH(x, z) >= 0 ? th.under : GEN_BLOCKS.grass;
    });
    var x, z, y;
    for (x = 0; x < GEN_W; x++) for (z = 0; z < GEN_W; z++) {
      var h = domeH(x, z);
      if (h < 0) continue;
      var vh = voidH(x, z), tun = inTunnel(x, z);
      for (y = 1; y <= h; y++) {
        if (y <= vh) continue;               /* the hollow */
        if (tun && y <= 3) continue;         /* the entrance */
        var id = th.rock;
        var byVoid = (y === vh + 1 && vh > 0)
          || voidH(x + 1, z) < y || voidH(x - 1, z) < y
          || voidH(x, z + 1) < y || voidH(x, z - 1) < y;
        if (byVoid && vh >= 0 && genChance(r, 0.13)) {
          id = oreId || genPick(r, GEN_NEONS);
        } else if (y === h && genChance(r, 0.05)) {
          id = GEN_BLOCKS.cobble;
        }
        s.set(x, y, z, id, false);
      }
      /* entrance path */
      if (tun) s.set(x, 0, z, GEN_BLOCKS.dirt, false);
    }
    /* interior pool + glow crystals */
    var px = cx - 4, pz = cz + 3;
    for (x = px - 1; x <= px + 1; x++) for (z = pz - 1; z <= pz + 1; z++) {
      if (voidH(x, z) > 1) s.set(x, 0, z, GEN_BLOCKS.water, true);
    }
    var cry = Math.round(4 * P.d);
    for (var i = 0; i < cry; i++) {
      var ax = cx + genRi(r, -5, 5), az = cz + genRi(r, -5, 5);
      var vh2 = voidH(ax, az);
      if (vh2 < 3 || s.has(ax, 1, az)) continue;
      var ph = genRi(r, 1, 2);
      for (y = 1; y <= ph; y++) s.set(ax, y, az, GEN_BLOCKS.stone, true);
      s.set(ax, ph + 1, az, th.glow, true);
    }
    var trees = Math.round(4 * P.d);
    for (i = 0; i < trees; i++) {
      var tx = genRi(r, 0, 31), tz = genRi(r, 0, 31);
      if (domeH(tx, tz) < 0 && s.get(tx, 0, tz) === GEN_BLOCKS.grass
          && !s.has(tx, 1, tz)) genTree(s, tx, tz, r, 0, false);
    }
  }

  function genCastle(s, r, P) {
    var th = P.th;
    var plazaFull = genChance(r, 0.5);
    genFloor(s, function (x, z) {
      if (x >= 6 && x <= 25 && z >= 6 && z <= 25) {
        if (plazaFull || (x + z) % 2 === 0) return th.plaza;
        return GEN_BLOCKS.cobble;
      }
      if (x >= 14 && x <= 17) return GEN_BLOCKS.cobble;
      return GEN_BLOCKS.grass;
    });
    var wallH = Math.max(5, Math.round(6 * P.hs) + genRi(r, -1, 1));
    var x0 = 3, z0 = 3, x1 = 28, z1 = 28;
    genWalls(s, x0, z0, x1, z1, 0, wallH - 1, function (x, z, y) {
      if (z === z1 && x >= 14 && x <= 17 && y <= 3) return 0; /* gate */
      if (y === wallH - 1) return th.trim;
      return th.wall;
    });
    genBattlements(s, x0, z0, x1, z1, wallH, th.wall);
    for (var gx = 14; gx <= 17; gx++) s.set(gx, 4, z1, th.trim, false);
    /* corner towers */
    [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(function (c) {
      var tx0 = c[0] - 2, tz0 = c[1] - 2, tx1 = c[0] + 2, tz1 = c[1] + 2;
      var tH = wallH + 4 + genRi(r, -1, 2);
      genWalls(s, tx0, tz0, tx1, tz1, 0, tH - 1, function (x, z, y) {
        if (y === tH - 1) return th.trim;
        return th.wall;
      });
      genCap(s, tx0, tz0, tx1, tz1, tH, th.wall);
      genBattlements(s, tx0, tz0, tx1, tz1, tH + 1, th.wall);
      if (genChance(r, 0.4)) {
        s.set(c[0], tH + 1, c[1], GEN_BLOCKS.gold, true);
      }
      s.set(c[0], Math.floor(tH / 2), c[1] < 16 ? tz0 : tz1, th.banner, true);
      s.set(c[0] < 16 ? tx0 : tx1, Math.floor(tH / 2), c[1], th.banner, true);
    });
    /* the keep, north side */
    var kx0 = 11, kz0 = 6, kx1 = 20, kz1 = 14;
    var kH = Math.max(7, Math.round(10 * P.hs) + genRi(r, -2, 2));
    genWalls(s, kx0, kz0, kx1, kz1, 0, kH - 1, function (x, z, y) {
      if (z === kz1 && (x === 15 || x === 16) && y <= 2) return 0;
      if (z === kz1 && (y === 4 || y === 7) && x % 3 === 0) {
        return GEN_BLOCKS.glass;
      }
      if (y === kH - 1) return th.trim;
      return th.wall;
    });
    genCap(s, kx0, kz0, kx1, kz1, kH, th.wall);
    genBattlements(s, kx0, kz0, kx1, kz1, kH + 1, th.wall);
    [[kx0, kz0], [kx1, kz0], [kx0, kz1], [kx1, kz1]].forEach(function (c) {
      for (var y = 0; y <= kH + 2; y++) {
        s.set(c[0], y, c[1], th.wall, false);
      }
      s.set(c[0], kH + 3, c[1], GEN_BLOCKS.gold, true);
    });
    /* plaza centerpiece + lamps */
    genCap(s, 14, 18, 17, 21, 1, th.trim);
    s.set(15, 2, 19, th.wall, true); s.set(16, 2, 20, th.wall, true);
    s.set(15, 2, 20, th.wall, true); s.set(16, 2, 19, th.wall, true);
    s.set(15, 3, 19, genChance(r, 0.5) ? GEN_BLOCKS.gold : th.trim, true);
    var lampId = genPick(r, [GEN_BLOCKS.neonOrange, GEN_BLOCKS.gold,
      GEN_BLOCKS.neonBlue]);
    [[8, 18], [23, 18], [8, 24], [23, 24]].forEach(function (c) {
      genLamp(s, c[0], c[1], lampId);
    });
  }

  function genForest(s, r, P) {
    var th = P.th;
    genFloor(s, function () { return GEN_BLOCKS.grass; });
    /* pond */
    var px = genRi(r, 6, 10), pz = genRi(r, 20, 25), x, z;
    for (x = px - 4; x <= px + 4; x++) for (z = pz - 3; z <= pz + 3; z++) {
      var dx = (x - px) / 4.2, dz = (z - pz) / 3.2;
      if (dx * dx + dz * dz <= 1) s.set(x, 0, z, GEN_BLOCKS.water, true);
    }
    /* the great tree */
    var gx = 16, gz = 10, t;
    for (t = 0; t < 7; t++) {
      s.set(gx, t, gz, GEN_BLOCKS.log, false);
      s.set(gx + 1, t, gz, GEN_BLOCKS.log, false);
      s.set(gx, t, gz + 1, GEN_BLOCKS.log, false);
      s.set(gx + 1, t, gz + 1, GEN_BLOCKS.log, false);
    }
    var lx, lz, ly;
    for (lx = gx - 3; lx <= gx + 4; lx++) for (lz = gz - 3; lz <= gz + 4; lz++) {
      for (ly = 7; ly <= 9; ly++) {
        var ddx = lx - (gx + 0.5), ddz = lz - (gz + 0.5);
        if (ddx * ddx + ddz * ddz <= (ly === 8 ? 13 : 8)) {
          s.set(lx, ly, lz, GEN_BLOCKS.leaves, true);
        }
      }
    }
    /* huts under the trees */
    var spots = genShuffle(r, [[3, 3], [24, 3], [4, 22], [25, 20], [10, 24]]);
    var want = Math.min(spots.length, Math.max(3, Math.round(4 * P.d)));
    for (var i = 0; i < want; i++) {
      if (s.count() > GEN_STRUCT_SOFT_CAP) break;
      genHouse(s, r, spots[i][0], spots[i][1], genRi(r, 4, 5),
        genRi(r, 4, 5), 3, th.wall, th.roof, GEN_BLOCKS.planks,
        genRi(r, 0, 3));
    }
    var trees = Math.round(18 * P.d);
    for (t = 0; t < trees; t++) {
      var tx = genRi(r, 0, 31), tz = genRi(r, 0, 31);
      if (s.get(tx, 0, tz) === GEN_BLOCKS.grass && !s.has(tx, 1, tz)) {
        genTree(s, tx, tz, r, 0, genChance(r, 0.35));
      }
    }
    var lamps = Math.round(6 * P.d);
    for (t = 0; t < lamps; t++) {
      var ax = genRi(r, 2, 29), az = genRi(r, 2, 29);
      if (s.get(ax, 0, az) === GEN_BLOCKS.grass && !s.has(ax, 1, az)) {
        genLamp(s, ax, az, th.accent);
      }
    }
  }

  function genRuins(s, r, P) {
    var th = P.th;
    genFloor(s, function (x, z) {
      var v = r();
      if (v < 0.18) return 0;
      if (v < 0.3) return GEN_BLOCKS.dirt;
      if (v < 0.38) return th.alt;
      return GEN_BLOCKS.grass;
    });
    /* broken wall runs */
    var runs = Math.round(4 * P.d), i;
    for (i = 0; i < runs; i++) {
      if (s.count() > GEN_STRUCT_SOFT_CAP) break;
      var horiz = genChance(r, 0.5);
      var sx = genRi(r, 2, 24), sz = genRi(r, 2, 24);
      var len = genRi(r, 5, 10), j, y;
      for (j = 0; j < len; j++) {
        var wx = horiz ? sx + j : sx, wz = horiz ? sz : sz + j;
        if (wx > 30 || wz > 30) break;
        if (genChance(r, 0.18)) continue;      /* a fallen gap */
        var hh = Math.max(1, Math.round(genRi(r, 1, 5) * P.hs));
        for (y = 0; y < hh; y++) {
          s.set(wx, y, wz, genChance(r, 0.12) ? th.alt : th.wall, false);
        }
        if (genChance(r, 0.3)) {
          s.set(wx, hh, wz, GEN_BLOCKS.leaves, true);  /* vines */
        }
      }
    }
    /* the broken tower */
    var tx0 = genRi(r, 3, 22), tz0 = genRi(r, 3, 22);
    genWalls(s, tx0, tz0, tx0 + 4, tz0 + 4, 0, 8, function (x, z, y) {
      var jag = ((x * 7 + z * 13) % 5);
      if (y > 4 + jag) return 0;
      if (y === 2 && x === tx0 + 2 && z === tz0) return 0;  /* doorway */
      return genChance(r, 0.1) ? th.alt : th.wall;
    });
    /* fallen column */
    var fx = genRi(r, 4, 24), fz = genRi(r, 4, 24);
    for (i = 0; i < 5; i++) {
      s.set(fx + i, 0, fz, th.wall, true);
      if (i % 2 === 0) s.set(fx + i, 1, fz, th.wall, true);
    }
    /* the artifact pedestal */
    genCap(s, 14, 14, 17, 17, 1, th.wall);
    genCap(s, 15, 15, 16, 16, 2, th.alt);
    s.set(15, 3, 15, th.accent, true);
    s.set(16, 3, 16, th.accent, true);
    s.set(15, 4, 15, GEN_BLOCKS.gold, true);
    /* rubble + dead trees */
    var rub = Math.round(50 * P.d);
    for (i = 0; i < rub; i++) {
      var rx = genRi(r, 0, 31), rz = genRi(r, 0, 31);
      if (!s.has(rx, 1, rz) && genChance(r, 0.8)) {
        s.set(rx, 1, rz, genPick(r, [th.wall, th.alt, GEN_BLOCKS.cobble]), true);
      }
    }
    var dead = Math.round(3 * P.d);
    for (i = 0; i < dead; i++) {
      var ux = genRi(r, 1, 30), uz = genRi(r, 1, 30), uh = genRi(r, 3, 5);
      if (s.has(ux, 1, uz)) continue;
      for (var uy = 0; uy < uh; uy++) s.set(ux, uy, uz, GEN_BLOCKS.log, true);
    }
  }

  var GEN_BUILDERS = { city: genCity, town: genTown, houses: genHouses,
    cabins: genCabins, cave: genCave, castle: genCastle,
    forest: genForest, ruins: genRuins };

  function genSortedData(s) {
    var data = [...s.cells.values()];
    data.sort(function (a, b) {
      return (a[1] - b[1]) || (a[0] - b[0]) || (a[2] - b[2]);
    });
    return data;
  }
  /* Exact inscription bytes for the build envelope, measured
   * with the worst-case header (8-digit plot, 7-digit version)
   * so a scene that fits here fits any real publish. */
  function genEnvelopeBytes(data) {
    var o = { p: 'katlas', op: 'build', plot: 99999999, v: 1000000,
      data: data };
    return JSON.stringify(o).length;
  }
  /* Deterministic fit pass: decor first, then a checkerboard
   * thinning of the ground layer, then highest blocks last.
   * Returns true when anything was removed. */
  function genFit(s) {
    var data = genSortedData(s);
    if (genEnvelopeBytes(data) <= GEN_MAX_BYTES) return false;
    var drop = new Set(), i, e;
    for (i = s.decor.length - 1; i >= 0; i--) {
      drop.add(s.decor[i]);
      if (genEnvelopeBytes(data.filter(function (c) {
        return !drop.has(genKey(c[0], c[1], c[2]));
      })) <= GEN_MAX_BYTES) break;
    }
    data = data.filter(function (c) {
      return !drop.has(genKey(c[0], c[1], c[2]));
    });
    if (genEnvelopeBytes(data) > GEN_MAX_BYTES) {
      data = data.filter(function (c) {
        return !(c[1] === 0 && ((c[0] + c[2]) % 2 === 0));
      });
    }
    if (genEnvelopeBytes(data) > GEN_MAX_BYTES) {
      var byHeight = data.slice().sort(function (a, b) {
        return (b[1] - a[1]) || (a[0] - b[0]) || (a[2] - b[2]);
      });
      var cut = new Set();
      for (i = 0; i < byHeight.length; i++) {
        e = byHeight[i];
        cut.add(genKey(e[0], e[1], e[2]));
        if (genEnvelopeBytes(data.filter(function (c) {
          return !cut.has(genKey(c[0], c[1], c[2]));
        })) <= GEN_MAX_BYTES) break;
      }
      data = data.filter(function (c) {
        return !cut.has(genKey(c[0], c[1], c[2]));
      });
      data.sort(function (a, b) {
        return (a[1] - b[1]) || (a[0] - b[0]) || (a[2] - b[2]);
      });
    }
    s.cells = new Map(data.map(function (c) {
      return [genKey(c[0], c[1], c[2]), c];
    }));
    return true;
  }

  /* Generate one build. opts: {density: 1..10, height: 0|1|2,
   * theme: index}. Returns the draft data plus honest metadata:
   * the byte count is the worst-case envelope size, `trimmed`
   * flags the automatic density trim (never silent). */
  function katlasGenerateBuild(familyId, seed, opts) {
    var fam = genFamily(familyId);
    if (!fam) return null;
    opts = opts || {};
    var density = Math.max(1, Math.min(GEN_DENSITY_STEPS,
      Math.round(Number(opts.density) || 5)));
    var height = opts.height === undefined ? 1
      : Math.max(0, Math.min(GEN_HEIGHT_STEPS - 1,
        Math.round(Number(opts.height) || 0)));
    var themeIdx = Math.abs(Math.round(Number(opts.theme) || 0))
      % fam.themes.length;
    var sd = (Number(seed) >>> 0);
    var P = { d: 0.5 + density / 10, hs: [0.7, 1.0, 1.45][height],
      th: fam.themes[themeIdx] };
    var s = genScene();
    GEN_BUILDERS[fam.id](s, genRng(sd), P);
    /* Seed-derived whole-plot rotation (0/90/180/270 degrees):
     * every seed also picks an orientation, so fixed-geometry
     * families (Castle above all) never repeat the same facing. */
    var rot = Math.floor(genRng(sd ^ 0x85EBCA6B)() * 4);
    for (var ri = 0; ri < rot; ri++) {
      var rotated = new Map(), rDecor = [];
      s.cells.forEach(function (c) {
        rotated.set(genKey(GEN_W - 1 - c[2], c[1], c[0]),
          [GEN_W - 1 - c[2], c[1], c[0], c[3]]);
      });
      s.decor.forEach(function (k) {
        var p = k.split(',').map(Number);
        rDecor.push(genKey(GEN_W - 1 - p[2], p[1], p[0]));
      });
      s.cells = rotated; s.decor = rDecor;
    }
    var trimmed = genFit(s);
    var data = genSortedData(s);
    return { family: fam.id, familyName: fam.name, seed: sd,
      density: density, height: height, theme: themeIdx,
      themeName: fam.themes[themeIdx].name, data: data,
      blocks: data.length, bytes: genEnvelopeBytes(data),
      trimmed: trimmed };
  }

  /* ---- build generator panel: pick a family + seed, preview
   * the honest numbers, then drop the scene into the draft.
   * The generated scene REPLACES the draft (one Undo step, so
   * Undo brings back whatever was there) and from then on is
   * an ordinary draft: editable with every tool, autosaved,
   * published through the shipped price card + FORGE flow. */
  var edGen = { family: "castle", seed: 20261226, density: 5,
    height: 1, theme: 0, preview: null, wired: false };
  function edGenOpts() {
    return { density: edGen.density, height: edGen.height,
      theme: edGen.theme };
  }
  function edGenPreview() {
    var info = $("ka-ed-gen-info"), seedEl = $("ka-ed-gen-seed");
    var res = katlasGenerateBuild(edGen.family, edGen.seed, edGenOpts());
    edGen.preview = res;
    if (seedEl) seedEl.textContent = "Seed " + edGen.seed.toLocaleString();
    if (info) {
      info.textContent = res.familyName + " · " + res.themeName
        + " · " + res.blocks.toLocaleString() + " blocks · "
        + res.bytes.toLocaleString() + " / 65,000 bytes"
        + (res.trimmed
          ? " — AUTO-TRIMMED: the fullest version of this seed went over the 65,000-byte inscription cap, so decoration was trimmed until it fit. Nothing unpublishable is ever drafted."
          : " — fits the 65,000-byte inscription cap.")
        + "\n" + GEN_FAMILIES.length + " style families x seeds and settings = "
        + genVariantCount().toLocaleString()
        + " possible variations — every seed is a different build, counted from the code, not made up.";
    }
    return res;
  }
  function edGenApply(familyId, seed, opts) {
    if (editor.plot === null) {
      say("Open the editor on one of your plots first — nothing generated.");
      return null;
    }
    var res = katlasGenerateBuild(
      familyId || edGen.family,
      seed === undefined ? edGen.seed : seed,
      opts || edGenOpts());
    edPushUndo();
    editor.cells = new Map();
    res.data.forEach(function (e) {
      editor.cells.set(cellKey(e[0], e[1], e[2]), [e[0], e[1], e[2], e[3]]);
    });
    editor.dirty = true;
    if (editor.legacy) drawEditor();
    edMeta(); edSaveDraftSoon();
    var panel = $("ka-ed-genpanel");
    if (panel) panel.hidden = true;
    say("Generated " + res.familyName + " (" + res.themeName + ", seed "
      + res.seed.toLocaleString() + ") — " + res.blocks.toLocaleString()
      + " blocks drafted on your plot. Every block is editable; Undo brings back what you had. "
      + "Publish when ready — same price card as a hand-placed build."
      + (res.trimmed
        ? " Note: this seed was auto-trimmed to fit the 65,000-byte cap."
        : ""));
    return res;
  }
  function edGenSetFamily(id) {
    edGen.family = id; edGen.theme = 0;
    var fam = genFamily(id);
    var sel = $("ka-ed-gen-theme");
    if (sel && fam) {
      sel.textContent = "";
      fam.themes.forEach(function (t, i) {
        var o = document.createElement("option");
        o.value = String(i); o.textContent = t.name;
        sel.appendChild(o);
      });
      sel.value = "0";
    }
    var box = $("ka-ed-gen-families");
    if (box) {
      [...box.children].forEach(function (b) {
        b.setAttribute("aria-pressed",
          b.getAttribute("data-gen-family") === id ? "true" : "false");
      });
    }
    edGenPreview();
  }
  function edGenToggle() {
    var panel = $("ka-ed-genpanel");
    if (!panel) return;
    if (panel.hidden) {
      panel.hidden = false;
      edGenPreview();
      say("Generate a build — pick a style family, reroll the seed until one looks right, then [Build it on my plot]. It replaces the current draft; Undo brings the old one back.");
    } else {
      panel.hidden = true;
    }
  }
  function edGenWire() {
    if (edGen.wired) return;
    var box = $("ka-ed-gen-families");
    if (!box) return;
    edGen.wired = true;
    GEN_FAMILIES.forEach(function (f) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn ka-ed-genfam";
      b.setAttribute("data-gen-family", f.id);
      b.setAttribute("aria-pressed", f.id === edGen.family ? "true" : "false");
      var nm = document.createElement("span");
      nm.textContent = f.name;
      var bl = document.createElement("small");
      bl.textContent = f.blurb;
      b.appendChild(nm); b.appendChild(bl);
      b.addEventListener("click", function () { edGenSetFamily(f.id); });
      box.appendChild(b);
    });
    var fam0 = genFamily(edGen.family);
    var sel = $("ka-ed-gen-theme");
    if (sel && fam0) {
      fam0.themes.forEach(function (t, i) {
        var o = document.createElement("option");
        o.value = String(i); o.textContent = t.name;
        sel.appendChild(o);
      });
    }
    var den = $("ka-ed-gen-density");
    if (den) den.addEventListener("input", function () {
      edGen.density = Number(den.value) || 5; edGenPreview();
    });
    var hgt = $("ka-ed-gen-height");
    if (hgt) hgt.addEventListener("change", function () {
      edGen.height = Number(hgt.value) || 0; edGenPreview();
    });
    if (sel) sel.addEventListener("change", function () {
      edGen.theme = Number(sel.value) || 0; edGenPreview();
    });
    var rr = $("ka-ed-gen-reroll");
    if (rr) rr.addEventListener("click", function () {
      edGen.seed = Math.floor(Math.random() * 4294967296) >>> 0;
      edGenPreview();
    });
    var ap = $("ka-ed-gen-apply");
    if (ap) ap.addEventListener("click", function () { edGenApply(); });
    var cl = $("ka-ed-gen-close");
    if (cl) cl.addEventListener("click", function () {
      var p = $("ka-ed-genpanel"); if (p) p.hidden = true;
    });
    var gb = $("ka-ed-gen");
    if (gb) gb.addEventListener("click", edGenToggle);
  }

  /* ---- drafts: local to this device, free until publish ---- */
  function edDraftKey() { return "katlas_draft_v1_" + editor.plot; }
  var edSaveTimer = 0;
  function edSaveDraftSoon() {
    if (editor.plot === null) return;
    if (edSaveTimer) clearTimeout(edSaveTimer);
    edSaveTimer = setTimeout(edSaveDraftNow, 350);
  }
  function edSaveDraftNow() {
    if (editor.plot === null) return;
    try {
      if (editorBytes() > MAX_BYTES) return;
      window.localStorage.setItem(edDraftKey(), JSON.stringify({
        base: editor.baseVersion, v: editor.nextVersion,
        data: editorData(), at: Date.now()
      }));
    } catch (e) { /* storage unavailable: draft stays in memory */ }
  }
  function edReadDraft(n) {
    try {
      var raw = window.localStorage.getItem("katlas_draft_v1_" + n);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || !Array.isArray(d.data)) return null;
      return d;
    } catch (e) { return null; }
  }
  function edClearDraft() {
    try { window.localStorage.removeItem(edDraftKey()); } catch (e) { /* noop */ }
  }
  function edMeta() {
    var m = $("ka-ed-meta");
    if (!m) return;
    var bytes = editorBytes();
    m.textContent = editor.cells.size + " blocks in draft"
      + " · payload " + bytes.toLocaleString() + " / 65,000 bytes"
      + (bytes > MAX_BYTES ? " — OVER CAP, publish blocked" : "")
      + (editor.plot !== null ? " · build v" + editor.nextVersion + " on publish" : "");
  }
  function edToolName() {
    for (var i = 0; i < ED_TOOLS.length; i++) {
      if (ED_TOOLS[i].id === editor.tool) return ED_TOOLS[i].name;
    }
    return "Block";
  }
  function edSetTool(id) {
    editor.tool = id;
    if (id === "erase") editor.block = -1;
    else {
      for (var i = 0; i < ED_TOOLS.length; i++) {
        if (ED_TOOLS[i].id === id && ED_TOOLS[i].block > 0) editor.block = ED_TOOLS[i].block;
      }
    }
    var bar = $("ka-ed-tools");
    if (bar) {
      [...bar.children].forEach(function (b) {
        b.setAttribute("aria-pressed",
          b.getAttribute("data-ed-tool") === id ? "true" : "false");
      });
    }
    say(id === "erase"
      ? "Eraser — tap a block to remove it."
      : id === "tree"
        ? "Tree — tap the ground to plant a whole tree (trunk + leaves in one tap)."
        : edToolName() + " selected — tap the plot to place it. Tap the top of a block to stack.");
  }
  function edSetLayer(y) {
    editor.layer = Math.max(0, Math.min(PLOT_H - 1, Math.round(y) || 0));
    var lv = $("ka-ed-layer-val");
    if (lv) lv.textContent = "Layer " + editor.layer;
    var inp = $("ka-ed-layer");
    if (inp && Number(inp.value) !== editor.layer) inp.value = editor.layer;
    editor.dirty = true;
  }
  /* Apply the current tool at a pick. Returns true when the
   * draft changed. Stroke = one undo step (pushed by caller). */
  function edApplyPick(p, strokeKeys) {
    if (!p) return false;
    var changed = false;
    if (editor.tool === "erase") {
      var tx = p.hx >= 0 ? p.hx : p.px, ty = p.hx >= 0 ? p.hy : p.py,
        tz = p.hx >= 0 ? p.hz : p.pz;
      var ek = cellKey(tx, ty, tz);
      if (strokeKeys.has(ek)) return false;
      strokeKeys.add(ek);
      changed = edSet(tx, ty, tz, 0);
      if (changed) editor.hover = null;
      return changed;
    }
    var pk = cellKey(p.px, p.py, p.pz);
    if (strokeKeys.has(pk)) return false;
    strokeKeys.add(pk);
    if (editor.tool === "tree") {
      changed = edTreeAt(p.px, p.py, p.pz) > 0;
      return changed;
    }
    var id = editor.tool === "block" ? editor.block
      : (function () {
          for (var i = 0; i < ED_TOOLS.length; i++) {
            if (ED_TOOLS[i].id === editor.tool) return ED_TOOLS[i].block;
          }
          return editor.block;
        })();
    if (id > 0) changed = edSet(p.px, p.py, p.pz, id);
    return changed;
  }
  function edTapNdc(nx, ny) {
    if (editor.plot === null) return null;
    var p = edPick(nx, ny);
    if (!p) { say("Nothing there — tap on the plot itself."); return null; }
    edPushUndo();
    var keys = new Set();
    var changed = edApplyPick(p, keys);
    if (changed) {
      edMeta(); edSaveDraftSoon();
      say(edToolName() + " placed — " + editor.cells.size + " blocks in draft.");
    } else {
      editor.undo.pop();
      say("That spot is already taken — tap an empty spot or the top of a block to stack.");
    }
    return p;
  }
  /* ---- pointer handling: Build mode taps/drag-paints;
   * Look mode orbits; pinch zooms and two-finger drag pans in
   * both modes, so the camera never fights placement. ---- */
  var edPointers = new Map();
  var edStroke = null, edOrbit = null, edPinch = null;
  function edNdc(ev, cv) {
    var r = cv.getBoundingClientRect();
    return [((ev.clientX - r.left) / r.width) * 2 - 1,
      1 - ((ev.clientY - r.top) / r.height) * 2];
  }
  function edStrokeEnd() {
    if (!edStroke) return;
    var n = edStroke.count;
    if (n === 0 && edStroke.pushed) editor.undo.pop();
    edStroke = null;
    if (n > 0) {
      edMeta(); edSaveDraftSoon();
      say(editor.tool === "erase"
        ? "Erased " + n + (n === 1 ? " block" : " blocks") + " — " + editor.cells.size + " blocks in draft."
        : edToolName() + " placed — " + editor.cells.size + " blocks in draft. Draft saved on this device.");
    }
  }
  function edWireCanvas(cv) {
    cv.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    cv.addEventListener("pointerdown", function (ev) {
      if (editor.plot === null) return;
      if (cv.setPointerCapture) { try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ } }
      edPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (edPointers.size === 2) {
        edStrokeEnd();
        var pts = [...edPointers.values()];
        edPinch = { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
          mx: (pts[0].x + pts[1].x) / 2, my: (pts[0].y + pts[1].y) / 2 };
        edOrbit = null;
        return;
      }
      if (editor.mode === "look") {
        edOrbit = { x: ev.clientX, y: ev.clientY };
        return;
      }
      var ndc = edNdc(ev, cv);
      var p = edPick(ndc[0], ndc[1]);
      edStroke = { keys: new Set(), count: 0, pushed: false, lastGround: null };
      if (p) {
        edPushUndo(); edStroke.pushed = true;
        if (edApplyPick(p, edStroke.keys)) edStroke.count++;
        editor.hover = [p.px, p.py, p.pz]; editor.dirty = true;
        if (p.ground) edStroke.lastGround = [p.px, p.pz];
      }
    });
    cv.addEventListener("pointermove", function (ev) {
      if (!edPointers.has(ev.pointerId)) {
        if (editor.mode === "build" && editor.plot !== null && !editor.legacy) {
          var h = edNdc(ev, cv), hp = edPick(h[0], h[1]);
          editor.hover = hp ? [hp.px, hp.py, hp.pz] : null;
          editor.dirty = true;
        }
        return;
      }
      var prev = edPointers.get(ev.pointerId);
      var dx = ev.clientX - prev.x, dy = ev.clientY - prev.y;
      edPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (edPinch && edPointers.size === 2) {
        var pts = [...edPointers.values()];
        var nd = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        var nmx = (pts[0].x + pts[1].x) / 2, nmy = (pts[0].y + pts[1].y) / 2;
        if (edPinch.d > 0 && nd > 0) {
          editor.cam.dist = Math.max(16, Math.min(95,
            editor.cam.dist * edPinch.d / nd));
        }
        var wpp = 2 * editor.cam.dist * Math.tan(ED_FOV / 2)
          / Math.max(1, cv.clientHeight);
        var fx = Math.sin(editor.cam.yaw), fz = -Math.cos(editor.cam.yaw);
        var fl = Math.sqrt(fx * fx + fz * fz) || 1;
        var rx2 = -fz / fl, rz2 = fx / fl;
        var pdx = nmx - edPinch.mx, pdy = nmy - edPinch.my;
        editor.cam.tx = Math.max(-8, Math.min(40,
          editor.cam.tx + (-pdx * rx2 + pdy * (fx / fl)) * wpp));
        editor.cam.tz = Math.max(-8, Math.min(40,
          editor.cam.tz + (-pdx * rz2 + pdy * (fz / fl)) * wpp));
        edPinch = { d: nd, mx: nmx, my: nmy };
        return;
      }
      if (edOrbit) {
        editor.cam.yaw += dx * 0.01;
        editor.cam.pitch = Math.max(-1.5, Math.min(-0.05,
          editor.cam.pitch + dy * 0.008));
        return;
      }
      if (edStroke) {
        var ndc = edNdc(ev, cv);
        var p = edPick(ndc[0], ndc[1]);
        if (!p) return;
        if (p.ground && edStroke.lastGround
            && (Math.abs(p.px - edStroke.lastGround[0]) > 1
              || Math.abs(p.pz - edStroke.lastGround[1]) > 1)) {
          /* fill the gap so fast drags paint a unbroken line */
          var steps = Math.max(Math.abs(p.px - edStroke.lastGround[0]),
            Math.abs(p.pz - edStroke.lastGround[1]));
          for (var s = 1; s < steps; s++) {
            var ix = Math.round(edStroke.lastGround[0]
              + (p.px - edStroke.lastGround[0]) * s / steps);
            var iz = Math.round(edStroke.lastGround[1]
              + (p.pz - edStroke.lastGround[1]) * s / steps);
            if (edApplyPick({ hx: -1, hy: -1, hz: -1, px: ix,
                py: editor.layer, pz: iz, ground: true, t: 0 },
                edStroke.keys)) edStroke.count++;
          }
        }
        if (edApplyPick(p, edStroke.keys)) edStroke.count++;
        if (p.ground) edStroke.lastGround = [p.px, p.pz];
        editor.hover = [p.px, p.py, p.pz]; editor.dirty = true;
      }
    });
    function edPointerEnd(ev) {
      edPointers.delete(ev.pointerId);
      if (edPointers.size < 2) edPinch = null;
      if (!edPointers.size) { edOrbit = null; edStrokeEnd(); }
    }
    cv.addEventListener("pointerup", edPointerEnd);
    cv.addEventListener("pointercancel", edPointerEnd);
    cv.addEventListener("wheel", function (e) {
      e.preventDefault();
      editor.cam.dist = Math.max(16, Math.min(95,
        editor.cam.dist * (1 + e.deltaY * 0.001)));
    }, { passive: false });
  }

  /* ---- open / close ---- */
  function openEditor(n) {
    var sec = $("ka-editor-sec");
    var d = plotView(n);
    var me = account();
    if (!d || d.status !== "claimed" || !me || d.owner !== me) {
      if (sec) { sec.hidden = false; }
      say("EDITOR BLOCKED — the connected wallet does not own plot " + n.toLocaleString()
        + " (index owner: " + (d ? (d.owner || "none") : "UNKNOWN") + "). Nothing editable.");
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: "start" });
      return;
    }
    editor.plot = n; editor.cells = new Map();
    editor.undo = []; editor.redo = []; editor.hover = null;
    editor.baseVersion = d.build ? d.build.version : 0;
    editor.nextVersion = editor.baseVersion + 1;
    editor.layer = 0; edSetLayer(0);
    editor.cam = { yaw: 0.75, pitch: -0.55, dist: 47, tx: 16, ty: 2, tz: 16 };
    editor.draftRestored = false;
    var title = $("ka-ed-title");
    if (title) {
      var c = coordsOf(n);
      title.textContent = "Plot " + c.x.toLocaleString() + ", " + c.y.toLocaleString()
        + " · " + d.district;
    }
    if (sec) {
      sec.hidden = false;
      sec.classList.add("ka-ed-open");
    }
    document.body.style.overflow = "hidden";
    editor.open = true;
    editor.legacy = !edGlInit();
    var stage = $("ka-ed-stage");
    if (stage) stage.classList.toggle("ka-ed-legacy", editor.legacy);
    var disc = $("ka-ed-discard");
    if (disc) disc.hidden = true;
    var draft = edReadDraft(n);
    if (draft && draft.base === editor.baseVersion
        && Array.isArray(draft.data) && draft.data.length) {
      draft.data.forEach(function (e) {
        if (Array.isArray(e) && e.length === 4) {
          editor.cells.set(cellKey(e[0], e[1], e[2]), [e[0], e[1], e[2], e[3]]);
        }
      });
      editor.draftRestored = true;
      if (disc) disc.hidden = false;
      say("Draft saved on this device — free until you publish. Restored your unsaved build ("
        + editor.cells.size + " blocks). [Reset to published] starts over from the on-chain build"
        + (editor.baseVersion ? " v" + editor.baseVersion : "") + "."
        + (editor.legacy
          ? " 3D is unavailable on this device, so the 2D layer grid is your editor — same draft, same publish."
          : ""));
      edMeta();
      editor.dirty = true;
    } else {
      if (draft && draft.base !== editor.baseVersion) {
        say("A newer build (v" + editor.baseVersion + ") was published since your on-device draft — "
          + "the draft was set aside and the published build loaded instead.");
      }
      say("Loading your current build for plot " + n.toLocaleString() + "…");
      buildDataFor(n).then(function (res) {
        if (editor.plot !== n) return;
        if (res && Array.isArray(res.data)) {
          res.data.forEach(function (e) {
            editor.cells.set(cellKey(e[0], e[1], e[2]), [e[0], e[1], e[2], e[3]]);
          });
          say("Loaded build v" + res.version + " (" + editor.cells.size
            + " blocks). Publishing saves as v" + editor.nextVersion + ". "
            + (editor.legacy
              ? "3D is unavailable on this device, so the 2D layer grid is your editor — same draft, same publish."
              : "Tap the plot to place the selected block — you see every block the moment it lands."));
        } else {
          say("No build yet on plot " + n.toLocaleString()
            + " — empty plot. [Fill ground] lays a grass floor in one tap; "
            + "tap anywhere to start building. Publishing saves as v1.");
        }
        editor.dirty = true;
        edMeta();
        if (editor.legacy) drawEditor();
      });
    }
    if (editor.legacy) {
      if (!editor.draftRestored) {
        say("3D BUILD VIEW UNAVAILABLE — WebGL2 is not supported on this device/browser, "
          + "so the 2D layer grid is your editor. Same draft, same publish — nothing is hidden from you.");
      }
      drawEditor();
    } else {
      cancelAnimationFrame(editor.raf);
      editor.fpsTs = 0; editor.frames = 0;
      editor.raf = requestAnimationFrame(edFrame);
    }
    edMeta();
  }
  function closeEditor() {
    if (editor.plot === null) return;
    edSaveDraftNow();
    editor.open = false;
    cancelAnimationFrame(editor.raf);
    var sec = $("ka-editor-sec");
    if (sec) { sec.classList.remove("ka-ed-open"); sec.hidden = true; }
    document.body.style.overflow = "";
    var card = $("ka-ed-price");
    if (card) card.hidden = true;
    out("Build editor closed — your draft is saved on this device, free until you publish.");
  }
  function edResetToPublished() {
    if (editor.plot === null) return;
    var n = editor.plot;
    edClearDraft();
    editor.draftRestored = false;
    var disc = $("ka-ed-discard");
    if (disc) disc.hidden = true;
    edPushUndo();
    editor.cells = new Map();
    buildDataFor(n).then(function (res) {
      if (res && Array.isArray(res.data)) {
        res.data.forEach(function (e) {
          editor.cells.set(cellKey(e[0], e[1], e[2]), [e[0], e[1], e[2], e[3]]);
        });
      }
      editor.dirty = true;
      edMeta();
      if (editor.legacy) drawEditor();
      say("Reset to the published build" + (res ? " v" + res.version : "")
        + " — the on-device draft was discarded. Undo can still bring the draft back.");
    });
  }
  /* ---- publish: plain price card first, then the shipped
   * FORGE flow (recovery guard first, never double-charge) ---- */
  function edEstimateBuild() {
    var F = window.__katForge;
    if (!F || !F.fees || !F.fees.estimateInscribe || !F.feeSelection) return null;
    var sel = null;
    try { sel = F.feeSelection(); } catch (e) { sel = null; }
    var rate = sel && typeof sel.rate === "number" && isFinite(sel.rate)
      ? sel.rate : null;
    if (rate === null) return { rate: null };
    var est = F.fees.estimateInscribe(editorBytes(), rate);
    return { rate: rate, sizeSat: est.serviceFeeSat,
      networkSat: est.networkFeeSat, postageSat: est.postageSat,
      totalSat: est.totalSat };
  }
  function edShowPrice() {
    var card = $("ka-ed-price");
    if (!card) { edConfirmPublish(); return; }
    card.textContent = "";
    var c = coordsOf(editor.plot);
    card.appendChild(el("div", "ka-ed-ptitle",
      "Publish build v" + editor.nextVersion + " — Plot "
      + c.x.toLocaleString() + ", " + c.y.toLocaleString()));
    card.appendChild(el("div", "ka-guide-line",
      editor.cells.size + " blocks · " + editorBytes().toLocaleString() + " bytes"));
    var est = edEstimateBuild();
    function kat(sat) { return (sat / 100000000).toFixed(5) + " KAT"; }
    if (est && est.rate !== null) {
      card.appendChild(el("div", "ka-guide-line", "Writing it on the chain: ~" + kat(est.sizeSat)));
      card.appendChild(el("div", "ka-guide-line", "Network fee: ~" + kat(est.networkSat)));
      card.appendChild(el("div", "ka-guide-line", "Postage: " + kat(est.postageSat)));
      card.appendChild(el("div", "ka-guide-total", "Total: ~" + kat(est.totalSat)));
      card.appendChild(el("div", "ka-guide-note",
        "Estimate — the network fee part can move a little. No protocol fee for builds."));
    } else {
      card.appendChild(el("div", "ka-guide-line",
        "Writing it on the chain: " + kat(editorBytes() * 5000) + " (size fee)"));
      card.appendChild(el("div", "ka-guide-note",
        "Plus a small network fee — your wallet shows the exact total before you approve. "
        + "No protocol fee for builds."));
    }
    card.appendChild(el("div", "ka-guide-note",
      "You'll be asked to approve 2 times — that's normal, both are needed to put your build on the chain. "
      + "On-chain permanent — a newer version can replace it, old versions stay in history."));
    var row = el("div", "ka-row");
    var yes = el("button", "btn hot", "Publish build");
    yes.type = "button";
    yes.addEventListener("click", edConfirmPublish);
    var no = el("button", "btn", "Keep building");
    no.type = "button";
    no.addEventListener("click", function () {
      card.hidden = true;
      say("Publish cancelled — nothing signed or broadcast. Draft saved on this device.");
    });
    row.appendChild(yes); row.appendChild(no);
    card.appendChild(row);
    card.hidden = false;
  }
  function publishBuild() {
    if (forgeRecovery()) { retryRevealOnly("build"); return; }
    if (busy) { say("Publish already working — wait for the FORGE stage. Nothing new sent."); return; }
    if (editor.plot === null) { say("Open the editor on one of your plots first. Nothing published."); return; }
    var bytes = editorBytes();
    if (bytes > MAX_BYTES) {
      say("PUBLISH BLOCKED — draft payload is " + bytes.toLocaleString()
        + " bytes, over the 65,000-byte cap by " + (bytes - MAX_BYTES).toLocaleString()
        + " bytes. Remove blocks, then publish. Nothing signed or charged.");
      return;
    }
    if (!editor.cells.size) {
      say("PUBLISH BLOCKED — the draft is empty. Place at least one block. Nothing signed.");
      return;
    }
    var n = editor.plot, me = account();
    say("Re-checking ownership of plot " + n.toLocaleString() + " — fresh scan before the price card…");
    scanIndex().then(function () {
      var d = plotView(n);
      if (!d || d.status !== "claimed" || !me || d.owner !== me) {
        say("PUBLISH BLOCKED — connected wallet is not the current owner of plot "
          + n.toLocaleString() + " (index owner: " + (d ? (d.owner || "none") : "UNKNOWN") + "). Nothing signed.");
        return;
      }
      editor.baseVersion = d.build ? d.build.version : 0;
      editor.nextVersion = editor.baseVersion + 1;
      guideRefreshFees().then(function () { edShowPrice(); });
    });
  }
  function edConfirmPublish() {
    var card = $("ka-ed-price");
    if (card) card.hidden = true;
    if (editor.plot === null) return;
    var payloadObj = edEnvelopeObj();
    var n = editor.plot, v = editor.nextVersion;
    closeEditor();
    forgeRun(payloadObj, 0, "Publish KATLAS Plot " + n.toLocaleString() + " build v" + v,
      "Build published — the local index shows v" + v + " once the reveal confirms.")
      .then(function (st) {
        if (st && st.stage === "INSCRIBED_CONFIRMED") {
          try { window.localStorage.removeItem("katlas_draft_v1_" + n); } catch (e) { /* noop */ }
        }
      });
  }
  function edPreviewCity() {
    if (editor.plot === null) { say("No plot open in the editor. Nothing to preview."); return; }
    var n = editor.plot, c = coordsOf(n);
    city.draftPlot = n;
    city.draftData = editorData();
    closeEditor();
    setView(c.x - 35, c.y - 35, 71);
    selectPlot(n);
    openCity();
    cityOut("Previewing your UNPUBLISHED draft on Plot " + c.x.toLocaleString()
      + ", " + c.y.toLocaleString() + " — the city normally shows the published build. "
      + "Your draft is saved on this device; reopen Build to keep working.");
  }
  /* ---- legacy 2D fallback (no WebGL2): layer grid, same
   * cells map, same publish path ---- */
  function drawEditor() {
    var cv = $("ka-ed-grid");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var W = cv.width, cell = W / PLOT_W;
    ctx.fillStyle = "#101014";
    ctx.fillRect(0, 0, W, cv.height);
    for (var z = 0; z < PLOT_W; z++) {
      for (var x = 0; x < PLOT_W; x++) {
        var id = editor.cells.get(cellKey(x, editor.layer, z));
        ctx.fillStyle = id ? COLOR[id] : ((x + z) % 2 ? "#17171c" : "#1b1b21");
        ctx.fillRect(x * cell + 0.5, z * cell + 0.5, cell - 1, cell - 1);
      }
    }
    edMeta();
  }
  /* Test/automation entry: place the current tool at an exact
   * cell (the same stroke the tap path runs once it has resolved
   * its target cell). Tree = the stamp, Eraser = delete. */
  function edPlaceApi(x, y, z) {
    if (editor.plot === null || editor.busy) return 0;
    edStroke = { count: 0, pushed: true };
    edPushUndo();
    var n = 0;
    if (editor.tool === "tree") n = edTreeAt(x, y, z);
    else if (editor.tool === "erase") { if (edSet(x, y, z, null)) n = 1; }
    else if (edSet(x, y, z, editor.block)) n = 1;
    edStroke.count = n;
    edStrokeEnd();
    return n;
  }
  function edState() {
    return { plot: editor.plot, tool: editor.tool, block: editor.block,
      mode: editor.mode, layer: editor.layer, blocks: editor.cells.size,
      bytes: editorBytes(), nextVersion: editor.nextVersion,
      baseVersion: editor.baseVersion, legacy: editor.legacy,
      draftRestored: editor.draftRestored, open: editor.open,
      cam: { yaw: editor.cam.yaw, pitch: editor.cam.pitch,
        dist: editor.cam.dist, tx: editor.cam.tx, ty: editor.cam.ty,
        tz: editor.cam.tz } };
  }
  function wireEditor() {
    var pal = $("ka-ed-palette");
    if (pal) {
      PALETTE.forEach(function (p) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "btn ka-swatch";
        b.style.background = p[2];
        b.textContent = p[1];
        b.setAttribute("aria-label", "Block " + p[1]);
        b.addEventListener("click", function () {
          editor.tool = "block"; editor.block = p[0];
          var bar = $("ka-ed-tools");
          if (bar) [...bar.children].forEach(function (x) {
            x.setAttribute("aria-pressed", "false");
          });
          say("Selected block: " + p[1] + ". Tap the plot to place it"
            + (editor.legacy ? " at layer Y=" + editor.layer : "")
            + ".");
          if (editor.legacy) drawEditor();
        });
        pal.appendChild(b);
      });
    }
    var tools = $("ka-ed-tools");
    if (tools) {
      [...tools.children].forEach(function (b) {
        b.addEventListener("click", function () {
          edSetTool(b.getAttribute("data-ed-tool"));
        });
      });
    }
    var cv = $("ka-ed-canvas");
    if (cv) edWireCanvas(cv);
    var grid = $("ka-ed-grid");
    if (grid) {
      var paint = function (ev) {
        if (editor.plot === null) return;
        var r = grid.getBoundingClientRect();
        var x = Math.floor((ev.clientX - r.left) / r.width * PLOT_W);
        var z = Math.floor((ev.clientY - r.top) / r.height * PLOT_W);
        if (x < 0 || z < 0 || x >= PLOT_W || z >= PLOT_W) return;
        if (editor.tool === "erase") edSet(x, editor.layer, z, 0);
        else if (editor.tool === "tree") edTreeAt(x, editor.layer, z);
        else edSet(x, editor.layer, z, editor.block);
        drawEditor();
      };
      grid.addEventListener("pointerdown", function (ev) {
        edPushUndo();
        paint(ev);
        var move = function (e2) { paint(e2); };
        var up = function () {
          grid.removeEventListener("pointermove", move);
          grid.removeEventListener("pointerup", up);
          edMeta(); edSaveDraftSoon();
        };
        grid.addEventListener("pointermove", move);
        grid.addEventListener("pointerup", up);
      });
    }
    var layerInp = $("ka-ed-layer");
    if (layerInp) layerInp.addEventListener("input", function (ev) {
      edSetLayer(Number(ev.target.value) || 0);
      if (editor.legacy) drawEditor();
      say("Height layer " + editor.layer + " — ground taps now place at this height; "
        + "tapping the top of a block always stacks on it.");
    });
    var plus = $("ka-ed-plus");
    if (plus) plus.addEventListener("click", function () {
      edSetLayer(editor.layer + 1);
      say("Layer " + editor.layer + " — ground taps place at this height.");
    });
    var minus = $("ka-ed-minus");
    if (minus) minus.addEventListener("click", function () {
      edSetLayer(editor.layer - 1);
      say("Layer " + editor.layer + " — ground taps place at this height.");
    });
    var mb = $("ka-ed-mode-build");
    if (mb) mb.addEventListener("click", function () {
      editor.mode = "build";
      mb.setAttribute("aria-pressed", "true");
      var ml = $("ka-ed-mode-look");
      if (ml) ml.setAttribute("aria-pressed", "false");
      editor.dirty = true;
      say("Build mode — tap the plot to place blocks. Switch to Look to move the camera with one finger.");
    });
    var ml2 = $("ka-ed-mode-look");
    if (ml2) ml2.addEventListener("click", function () {
      editor.mode = "look";
      ml2.setAttribute("aria-pressed", "true");
      var mb2 = $("ka-ed-mode-build");
      if (mb2) mb2.setAttribute("aria-pressed", "false");
      editor.dirty = true;
      say("Look mode — drag to orbit the camera, pinch to zoom. Switch back to Build to place blocks.");
    });
    var tv = $("ka-ed-topview");
    if (tv) tv.addEventListener("click", function () {
      if (editor.savedPitch === null) {
        editor.savedPitch = { pitch: editor.cam.pitch, yaw: editor.cam.yaw };
        editor.cam.pitch = -1.45;
        tv.setAttribute("aria-pressed", "true");
        say("Top view — looking straight down, best for laying ground patterns. Tap Top view again to go back.");
      } else {
        editor.cam.pitch = editor.savedPitch.pitch;
        editor.cam.yaw = editor.savedPitch.yaw;
        editor.savedPitch = null;
        tv.setAttribute("aria-pressed", "false");
        say("Top view off — back to the angled view.");
      }
    });
    var fill = $("ka-ed-fill");
    if (fill) fill.addEventListener("click", edFillGround);
    edGenWire();
    var undoB = $("ka-ed-undo");
    if (undoB) undoB.addEventListener("click", edUndo);
    var redoB = $("ka-ed-redo");
    if (redoB) redoB.addEventListener("click", edRedo);
    var clearB = $("ka-ed-clear");
    if (clearB) clearB.addEventListener("click", edClearPlot);
    var disc = $("ka-ed-discard");
    if (disc) disc.addEventListener("click", edResetToPublished);
    var clearLayer = $("ka-ed-clear-layer");
    if (clearLayer) clearLayer.addEventListener("click", function () {
      if (editor.plot === null) { say("No plot open in the editor."); return; }
      edPushUndo();
      var n0 = editor.cells.size;
      [...editor.cells.keys()].forEach(function (k) {
        if (Number(k.split(",")[1]) === editor.layer) editor.cells.delete(k);
      });
      editor.dirty = true;
      edMeta(); edSaveDraftSoon();
      if (editor.legacy) drawEditor();
      say("Cleared layer Y=" + editor.layer + " (" + (n0 - editor.cells.size)
        + " blocks removed from the draft). Not published yet.");
    });
    var viewB = $("ka-ed-view");
    if (viewB) viewB.addEventListener("click", edPreviewCity);
    var pubB = $("ka-ed-publish");
    if (pubB) pubB.addEventListener("click", publishBuild);
    var closeB = $("ka-ed-close");
    if (closeB) closeB.addEventListener("click", closeEditor);
  }
  /* ---- my plots ---- */
  function loadMine() {
    var panel = $("ka-mine");
    if (!panel) return;
    var a = account();
    if (!a) {
      panel.textContent = "Connect a tkat1p wallet to see your KATLAS plots.";
      return;
    }
    panel.textContent = "";
    var mine = ownerPlotsList(a);
    if (!idx.ready) {
      panel.textContent = "Index not ready yet — press Refresh. Nothing invented.";
      return;
    }
    if (!mine.length) {
      panel.textContent = "No KATLAS plots owned by " + a + " yet — claim one from the map.";
      return;
    }
    mine.forEach(function (p) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn ka-item";
      b.textContent = "Plot " + p.plot.toLocaleString() + " (X " + p.x + ", Y " + p.y + ")"
        + (p.build ? " · build v" + p.build.version : " · no build");
      b.addEventListener("click", function () {
        centerOn(p.x, p.y, Math.min(view.span, 141));
        selectPlot(p.plot);
      });
      panel.appendChild(b);
    });
  }

  /* ---- browse: Bitmap-style cards, districts, activity ---- */
  var br = { tab: "all", q: "", filter: "all", sort: "coord-asc", shown: 24 };
  var BR_PAGE = 24;
  var THUMB_TONES = ["#f4c542", "#ffb020", "#ff7a00", "#c46a1b", "#6e4514"];
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /* Deterministic Bitmap-style thumbnail: gold/orange pattern
   * on near-black, unique per plot (seeded by coords + claim
   * id). When the plot's build data is already in memory, the
   * actual 32x32 footprint is rendered in gold tones scaled
   * by block height. */
  function drawThumb(cv, v) {
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) return;
    var W = cv.width, H = cv.height;
    ctx.fillStyle = "#0a0a0c";
    ctx.fillRect(0, 0, W, H);
    var entry = idx.registry.get(v.plot);
    var built = null;
    if (entry && entry.builds.length) {
      var latest = entry.builds[entry.builds.length - 1];
      if (latest.build.data) built = latest.build.data;
      else if (idx.buildData.has(latest.inscription.id)) {
        built = idx.buildData.get(latest.inscription.id);
      }
    }
    if (built) {
      var top = {};
      built.forEach(function (e) {
        var k = e[0] + "," + e[2];
        if (!top[k] || e[1] > top[k]) top[k] = e[1];
      });
      var cs = Math.min(W / PLOT_W, H / PLOT_W);
      Object.keys(top).forEach(function (k) {
        var parts = k.split(","), bx = Number(parts[0]), bz = Number(parts[1]);
        var tone = THUMB_TONES[Math.min(4, Math.floor(top[k] / PLOT_H * 5))];
        ctx.fillStyle = tone;
        ctx.fillRect(bx * cs + 0.5, bz * cs + 0.5, Math.max(1, cs - 1), Math.max(1, cs - 1));
      });
      return;
    }
    var seed = hashStr(v.x + "," + v.y + ":" + (v.claimInscriptionId || ""));
    var rand = rng(seed);
    var cols = 18, rows = 13, cw = W / cols, ch = H / rows;
    var density = v.status === "claimed" ? 0.5
      : v.status === "pending" ? 0.3
      : v.status === "available" ? 0.16 : 0.045;
    for (var gy = 0; gy < rows; gy++) {
      for (var gx = 0; gx < cols; gx++) {
        if (rand() > density) continue;
        ctx.fillStyle = THUMB_TONES[Math.floor(rand() * THUMB_TONES.length)];
        ctx.fillRect(gx * cw + 0.5, gy * ch + 0.5, Math.max(1, cw - 1), Math.max(1, ch - 1));
      }
    }
  }
  function browseUniverse() {
    var map = new Map(), me = account();
    idx.registry.forEach(function (entry, n) {
      if (br.tab === "listed" && !idx.listings.has(entry.canonical.inscription.id)) return;
      map.set(n, plotView(n));
    });
    if (br.tab === "all") {
      for (var gy = Math.max(0, view.oy); gy < Math.min(GRID, view.oy + view.span); gy++) {
        for (var gx = Math.max(0, view.ox); gx < Math.min(GRID, view.ox + view.span); gx++) {
          var n = gy * GRID + gx;
          if (!map.has(n)) map.set(n, plotView(n));
        }
      }
    }
    var list = [...map.values()];
    var q = br.q.trim();
    if (q) {
      var m = q.match(/^(\d{1,5})\s*,\s*(\d{1,5})$/);
      if (m) {
        var qn = plotNumber(Number(m[1]), Number(m[2]));
        list = [plotView(qn)];
      } else if (/^\d+$/.test(q) && Number(q) < CAP) {
        list = [plotView(Number(q))];
      } else {
        var ql = q.toLowerCase();
        list = list.filter(function (v) {
          return v.district.toLowerCase().indexOf(ql) >= 0
            || String(v.plot) === q;
        });
      }
    }
    if (br.filter !== "all") {
      list = list.filter(function (v) {
        if (br.filter === "yours") return !!(me && v.owner === me);
        if (br.filter === "claimed") return v.status === "claimed";
        if (br.filter === "unlocked") return v.status === "available";
        if (br.filter === "locked") return v.status === "locked";
        return true;
      });
    }
    list.sort(function (a, b) {
      if (br.sort === "coord-desc") return b.plot - a.plot;
      if (br.sort === "recent") {
        return ((b.claimHeight || 0) - (a.claimHeight || 0)) || (a.plot - b.plot);
      }
      return a.plot - b.plot;
    });
    return list;
  }
  function cardFor(v) {
    var card = el("div", "ka-card");
    var cv = document.createElement("canvas");
    cv.width = 144; cv.height = 108;
    cv.className = "ka-thumb";
    cv.setAttribute("aria-label", "Plot pattern for " + v.x + ", " + v.y);
    card.appendChild(cv);
    drawThumb(cv, v);
    card.appendChild(el("div", "ka-card-name",
      "Plot " + v.x.toLocaleString() + ", " + v.y.toLocaleString()));
    card.appendChild(el("div", "ka-card-dist", v.district + " · #" + v.plot.toLocaleString()));
    var me = account();
    var sub;
    if (v.status === "claimed") {
      sub = el("div", "ka-card-sub gold",
        "Inscription #" + v.claimNumber
        + (me && v.owner === me ? " · yours" : ""));
    } else if (v.status === "pending") {
      sub = el("div", "ka-card-sub pending",
        "Pending — unconfirmed claim" + (v.pendingCount > 1
          ? " (" + v.pendingCount + ")" : ""));
    } else if (v.status === "available") {
      sub = el("div", "ka-card-sub", "Unclaimed — 1 KAT");
    } else if (v.status === "locked") {
      sub = el("div", "ka-card-sub", "Locked — unlocks at height "
        + v.unlockHeight.toLocaleString());
    } else {
      sub = el("div", "ka-card-sub", v.status);
    }
    card.appendChild(sub);
    var listing = listingFor(v);
    if (listing) {
      card.appendChild(el("div", "ka-card-price",
        fmtKat(listing.priceSat) + " · listed"));
    }
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn" + (listing || v.status === "available" ? " hot" : "");
    if (listing) {
      btn.textContent = "Buy";
      btn.addEventListener("click", function () {
        var tab = document.getElementById("tab-marketplace");
        if (tab && tab.click) tab.click();
        out("Plot " + v.x + ", " + v.y + " is listed for " + fmtKat(listing.priceSat)
          + " — complete the buy in the Marketplace tab (listing "
          + listing.id + "). Nothing bought from the KATLAS tab.");
      });
    } else if (v.status === "available") {
      btn.textContent = "Claim";
      btn.addEventListener("click", function () {
        centerOn(v.x, v.y, Math.min(view.span, 141));
        selectPlot(v.plot);
        claimSelected();
      });
    } else {
      btn.textContent = "View";
      btn.addEventListener("click", function () {
        centerOn(v.x, v.y, Math.min(view.span, 141));
        selectPlot(v.plot);
        var m = $("ka-map");
        if (m && m.scrollIntoView) m.scrollIntoView({ block: "start" });
      });
    }
    card.appendChild(btn);
    return card;
  }
  /* Portrait into a card canvas, with the standing rule
   * enforced: a card shows the citizen's ACTUAL render or a
   * named "Portrait unavailable" state — never initials or
   * letter tiles (DeWayn, 2026-12-26). drawCharPortrait can
   * throw on a malformed stored spec; the card must say so
   * instead of leaving a blank canvas. */
  function drawCardPortrait(cv, spec) {
    var ok = false;
    try { ok = drawCharPortrait(cv, spec) !== false; }
    catch (e) { ok = false; }
    if (ok) return true;
    try {
      var ctx = cv.getContext && cv.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#141821";
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.fillStyle = "#f4c542";
        ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("Portrait unavailable", cv.width / 2, cv.height / 2 - 4);
        ctx.fillStyle = "#9aa3b2";
        ctx.font = "11px sans-serif";
        ctx.fillText("render failed for this spec", cv.width / 2, cv.height / 2 + 14);
      }
    } catch (e) { /* canvas itself unavailable */ }
    return false;
  }
  function charBrowseCard(spec, insc, owner, pending, citizenName) {
    var card = el("div", "ka-card");
    var media = el("div", "ka-card-media");
    var cv = document.createElement("canvas");
    cv.width = 144; cv.height = 180;
    cv.className = "ka-thumb";
    cv.setAttribute("aria-label", "Voxel character portrait");
    media.appendChild(cv);
    card.appendChild(media);
    drawCardPortrait(cv, spec);
    card.appendChild(el("div", "ka-card-name", charDisplayName(citizenName)));
    card.appendChild(el("div", "ka-card-sub",
      "Character #" + (insc.number !== null && insc.number !== undefined
        ? insc.number : "—")));
    card.appendChild(el("div", "ka-card-dist", charSummary(spec)));
    card.appendChild(el("div", pending ? "ka-card-sub pending" : "ka-card-sub gold",
      pending ? "PENDING — claim unconfirmed (mempool)"
        : "Claimed · owner " + (owner || "unknown")));
    var charListing = (!pending && insc && insc.id)
      ? (idx.listings.get(insc.id) || null) : null;
    if (charListing) {
      card.appendChild(el("div", "ka-card-price",
        fmtKat(charListing.priceSat) + " · listed on the Marketplace"));
    }
    var row = el("div", "ka-row");
    var load = document.createElement("button");
    load.type = "button"; load.className = "btn";
    load.textContent = "Load in generator";
    load.addEventListener("click", function () {
      noteCharReturn();
      showKaView("citizens");
      charLoadSpec(spec);
      var sec = $("ka-char-sec");
      if (sec && sec.scrollIntoView) sec.scrollIntoView();
    });
    row.appendChild(load);
    var viewBtn = document.createElement("button");
    viewBtn.type = "button"; viewBtn.className = "btn";
    viewBtn.textContent = "View claim";
    viewBtn.addEventListener("click", function () {
      if (typeof window.__katOpenInsc === "function") {
        window.__katOpenInsc(insc);
      } else if (typeof window.openInscDetail === "function") {
        window.openInscDetail(insc.id);
      } else {
        out("Character claim inscription " + insc.id + ".");
      }
    });
    row.appendChild(viewBtn);
    var me = account();
    if (!pending && owner && me && owner === me && !charListing) {
      var lf = document.createElement("button");
      lf.type = "button"; lf.className = "btn";
      lf.textContent = "List for sale";
      lf.addEventListener("click", function () {
        out("List " + charDisplayName(citizenName) + " for sale — the Marketplace list form opens prefilled with its character claim inscription. "
          + CITIZEN_SALE_WARNING
          + " Nothing is listed until you set a price and sign there.");
        gotoMarketList(insc.id,
          "List form prefilled with the character claim inscription for "
          + charDisplayName(citizenName) + " (" + insc.id + "). Set your price and tap List — nothing is listed yet. "
          + CITIZEN_SALE_WARNING);
      });
      row.appendChild(lf);
    }
    card.appendChild(row);
    return card;
  }
  function renderCharactersBrowse(grid, count, more) {
    grid.textContent = "";
    if (more) more.style.display = "none";
    /* DeWayn's ruling (2026-12-26 19:52): Browse → Characters
     * lists ONLY generator-claimed citizens, same as the
     * Citizens lists — the 12 game-wave characters are not
     * generator claims and no longer appear here. */
    var claimed = [];
    idx.characters.forEach(function (entry) { claimed.push(entry); });
    claimed.sort(function (a, b) {
      return (a.canonical.inscription.number || 0)
        - (b.canonical.inscription.number || 0);
    });
    claimed.forEach(function (entry) {
      grid.appendChild(charCardFor(entry,
        entry.canonical.inscription,
        liveOwnerOf(entry.canonical.inscription), false));
    });
    idx.charPending.forEach(function (list) {
      list.forEach(function (p) {
        grid.appendChild(charCardFor(p, p.inscription, null, true));
      });
    });
    if (count) {
      count.textContent = claimed.length.toLocaleString()
        + " generator-claimed characters · " + pendingCharTotal()
        + " pending";
    }
  }
  /* ---- KATLAS sub-views (2026-12-26): Map & Plots /
   * Citizens / Browse — one visible at a time inside the
   * KATLAS tab. The Citizens view is the generator's home:
   * "Generate your Citizen" + My Citizens / All Citizens. */
  var kaView = "map";
  var citMode = "all";
  function showKaView(v) {
    kaView = v;
    var g = $("ka-group-map"); if (g) g.hidden = v !== "map";
    var b = $("ka-browse-sec"); if (b) b.hidden = v !== "browse";
    var c = $("ka-char-sec"); if (c) c.hidden = v !== "citizens";
    [["ka-nav-map", "map"], ["ka-nav-citizens", "citizens"],
     ["ka-nav-browse", "browse"]].forEach(function (p) {
      var btn = $(p[0]);
      if (btn) btn.setAttribute("aria-selected",
        kaView === p[1] ? "true" : "false");
    });
    if (v !== "citizens") {
      /* leaving Citizens unloads the studio entirely (Babylon
       * + its render loop die) — the rolled spec survives in
       * eng.saved and is restored on return. */
      if (eng.loadedFor) engUnload();
      engWatchStop();
    } else if (eng.id && eng.loadedFor !== eng.id) {
      engLoad(eng.id);
      renderEnginePanel();
    }
    if (v === "citizens") { renderCharPanel(); renderCitizens(); }
    if (v === "browse") { renderBrowse(); renderDistricts(); }
    if (v === "map") drawMap();
  }
  function renderCitizens() {
    var grid = $("ka-citizens"), count = $("ka-citizens-count");
    if (!grid) return;
    var mineBtn = $("ka-cit-tab-mine"), allBtn = $("ka-cit-tab-all");
    if (mineBtn) mineBtn.setAttribute("aria-selected",
      citMode === "mine" ? "true" : "false");
    if (allBtn) allBtn.setAttribute("aria-selected",
      citMode === "all" ? "true" : "false");
    grid.textContent = "";
    if (!idx.ready) {
      if (count) count.textContent = idx.scanning
        ? "Indexing inscriptions…" : "Citizens load with the index.";
      return;
    }
    var me = account();
    var shown = 0;
    /* DeWayn's ruling (2026-12-26 19:52): the Citizens lists
     * show ONLY citizens that were actually generated and
     * claimed through a generator (voxel + the three engine
     * studios, confirmed + pending). The 12 game-wave
     * characters are NOT generator claims, so they no longer
     * appear here — they remain game-wave assets wherever the
     * games surface them. Display scope only; no chain data
     * touched, GW_CHARS itself is kept for the games. */
    var claimed = [];
    idx.characters.forEach(function (entry) { claimed.push(entry); });
    claimed.sort(function (a, b) {
      return (a.canonical.inscription.number || 0)
        - (b.canonical.inscription.number || 0);
    });
    claimed.forEach(function (entry) {
      var owner = liveOwnerOf(entry.canonical.inscription);
      if (citMode === "mine" && (!me || owner !== me)) return;
      grid.appendChild(charCardFor(entry,
        entry.canonical.inscription, owner, false));
      shown++;
    });
    idx.charPending.forEach(function (list) {
      list.forEach(function (p) {
        if (citMode === "mine"
            && (!me || (p.inscription.owner || null) !== me)) return;
        grid.appendChild(charCardFor(p, p.inscription, null, true));
        shown++;
      });
    });
    if (count) {
      count.textContent = citMode === "mine"
        ? (me ? shown.toLocaleString() + " citizen(s) held by your wallet"
          : "Connect a wallet to see your citizens.")
        : claimed.length.toLocaleString() + " generator-claimed citizens · "
          + pendingCharTotal() + " pending";
    }
    if (!shown && citMode === "mine") {
      grid.appendChild(el("div", "fg-help", me
        ? "No citizens held by this wallet yet — generate one above and claim it."
        : "Connect a tkat1p wallet to see your citizens."));
    }
  }
  function renderBrowse() {
    var grid = $("ka-cards"), count = $("ka-br-count"), more = $("ka-br-more");
    if (!grid) return;
    var act = $("ka-activity");
    if (br.tab === "characters") {
      grid.style.display = "";
      if (act) act.style.display = "none";
      if (!idx.ready) {
        grid.textContent = "";
        if (count) count.textContent = idx.scanning
          ? "Indexing inscriptions…" : "Index unavailable — " + (idx.error || "not loaded");
        if (more) more.style.display = "none";
        return;
      }
      renderCharactersBrowse(grid, count, more);
      return;
    }
    if (br.tab === "activity") {
      grid.style.display = "none";
      if (more) more.style.display = "none";
      if (act) act.style.display = "";
      if (count) count.textContent = "";
      renderActivity();
      return;
    }
    grid.style.display = "";
    if (act) act.style.display = "none";
    if (!idx.ready) {
      grid.textContent = "";
      if (count) count.textContent = idx.scanning
        ? "Indexing inscriptions…" : "Index unavailable — " + (idx.error || "not loaded");
      if (more) more.style.display = "none";
      return;
    }
    var list = browseUniverse();
    if (count) {
      count.textContent = list.length.toLocaleString() + " results"
        + (br.tab === "listed" ? " · listed plots only"
          : " · claimed plots + plots in the current map window");
    }
    grid.textContent = "";
    list.slice(0, br.shown).forEach(function (v) { grid.appendChild(cardFor(v)); });
    if (more) {
      more.style.display = list.length > br.shown ? "" : "none";
      more.textContent = "Show more (" + (list.length - br.shown).toLocaleString() + " more)";
    }
  }
  function districtsList() {
    var h = idx.height;
    var frontier = 0;
    if (h !== null) {
      var c = unlockedCountAt(h);
      frontier = Math.max(0, Math.ceil((Math.sqrt(c) - 100) / 2));
    }
    var xLo = GLO - frontier, xHi = GHI + frontier;
    var d0 = districtOf(Math.max(0, xLo), Math.max(0, xLo));
    var d1 = districtOf(Math.min(GRID - 1, xHi), Math.min(GRID - 1, xHi));
    var outList = [];
    for (var dy = d0.dy; dy <= d1.dy; dy++) {
      for (var dx = d0.dx; dx <= d1.dx; dx++) {
        var x0 = GLO + dx * 100, y0 = GLO + dy * 100;
        var claimed = 0;
        idx.registry.forEach(function (entry) {
          var c = coordsOf(entry.plot);
          if (c.x >= x0 && c.x < x0 + 100 && c.y >= y0 && c.y < y0 + 100) claimed++;
        });
        /* Unlocked count from the same validated pass: the
         * same height + rank math the parcels use, counted
         * plot by plot inside this district. */
        var unlockedInDistrict = 0;
        if (h !== null) {
          var uCount = unlockedCountAt(h);
          for (var uy = Math.max(0, y0); uy < Math.min(GRID, y0 + 100); uy++) {
            for (var ux = Math.max(0, x0); ux < Math.min(GRID, x0 + 100); ux++) {
              if (rankOf(plotNumber(ux, uy)) < uCount) unlockedInDistrict++;
            }
          }
        }
        var fullyUnlocked = h !== null
          && isUnlockedAt(plotNumber(Math.min(GRID - 1, x0 + 99), Math.min(GRID - 1, y0 + 99)), h)
          && isUnlockedAt(plotNumber(Math.max(0, x0), Math.max(0, y0)), h)
          && isUnlockedAt(plotNumber(Math.min(GRID - 1, x0 + 99), Math.max(0, y0)), h)
          && isUnlockedAt(plotNumber(Math.max(0, x0), Math.min(GRID - 1, y0 + 99)), h);
        var anyUnlocked = h !== null && [[x0, y0], [x0 + 99, y0], [x0, y0 + 99], [x0 + 99, y0 + 99]]
          .some(function (pt) {
            return pt[0] >= 0 && pt[1] >= 0 && pt[0] < GRID && pt[1] < GRID
              && isUnlockedAt(plotNumber(pt[0], pt[1]), h);
          });
        var pendingInDistrict = 0;
        if (idx.pending) {
          idx.pending.forEach(function (list, pn) {
            var pc = coordsOf(pn);
            if (pc.x >= x0 && pc.x < x0 + 100 && pc.y >= y0 && pc.y < y0 + 100
                && !idx.registry.has(pn)) pendingInDistrict += list.length;
          });
        }
        outList.push({ dx: dx, dy: dy, x0: x0, y0: y0,
          name: (dx === 0 && dy === 0) ? "Genesis District" : "District " + dx + ", " + dy,
          claimed: claimed, unlocked: unlockedInDistrict,
          pending: pendingInDistrict,
          available: Math.max(0, unlockedInDistrict - claimed - pendingInDistrict),
          locked: Math.max(0, 10000 - unlockedInDistrict),
          state: fullyUnlocked ? "Fully unlocked"
            : anyUnlocked ? "Unlocking — frontier ring" : "Locked" });
      }
    }
    return outList;
  }
  function drawDistrictThumb(cv, d) {
    var ctx = cv.getContext && cv.getContext("2d");
    if (!ctx) return;
    var W = cv.width, H = cv.height, S = 25;
    ctx.fillStyle = "#0a0a0c";
    ctx.fillRect(0, 0, W, H);
    var cw = W / S, ch = H / S, me = account();
    for (var gy = 0; gy < S; gy++) {
      for (var gx = 0; gx < S; gx++) {
        var x = d.x0 + gx * 4, y = d.y0 + gy * 4;
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        var n = plotNumber(x, y), entry = idx.registry.get(n);
        var col;
        if (entry) {
          col = (me && liveOwner(entry) === me) ? "#f4c542"
            : ["#e10618", "#b00515", "#c40d1d"][hashStr(String(n)) % 3];
        } else if (idx.pending && idx.pending.has(n)) {
          col = "#ff8c1a";
        } else if (idx.height !== null && rankOf(n) < unlockedCountAt(idx.height)) {
          col = "#1e9e4a";
        } else col = "#232c3d";
        ctx.fillStyle = col;
        ctx.fillRect(gx * cw + 0.5, gy * ch + 0.5, Math.max(1, cw - 1), Math.max(1, ch - 1));
      }
    }
  }
  function renderDistricts() {
    var grid = $("ka-districts");
    if (!grid) return;
    grid.textContent = "";
    if (!idx.ready) {
      grid.appendChild(el("div", "fg-help",
        idx.scanning ? "Indexing…" : "Districts load with the index."));
      return;
    }
    districtsList().forEach(function (d) {
      var card = el("div", "ka-card");
      var cv = document.createElement("canvas");
      cv.width = 144; cv.height = 108; cv.className = "ka-thumb";
      card.appendChild(cv);
      drawDistrictThumb(cv, d);
      card.appendChild(el("div", "ka-card-name", d.name));
      card.appendChild(el("div", "ka-card-sub",
        "Claimed " + d.claimed.toLocaleString()
        + " · Available " + d.available.toLocaleString()
        + " · Pending " + d.pending.toLocaleString()
        + " · Locked " + d.locked.toLocaleString()
        + " / 10,000 plots · " + d.state));
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn";
      b.textContent = "Open district";
      b.addEventListener("click", function () {
        setView(d.x0, d.y0, 100);
        out("Map jumped to " + d.name + " (plots X " + Math.max(0, d.x0)
          + "–" + (d.x0 + 99) + ", Y " + Math.max(0, d.y0) + "–" + (d.y0 + 99) + ").");
        var m = $("ka-map");
        if (m && m.scrollIntoView) m.scrollIntoView({ block: "start" });
      });
      card.appendChild(b);
      grid.appendChild(card);
    });
  }
  function renderActivity() {
    var box = $("ka-activity");
    if (!box) return;
    box.textContent = "";
    if (!idx.ready) {
      box.appendChild(el("div", "fg-help", "Activity loads with the index."));
      return;
    }
    var events = [];
    idx.registry.forEach(function (entry) {
      var insc = entry.canonical.inscription;
      var v = plotView(entry.plot);
      events.push({ h: insc.height || 0, text: "Claim · Plot " + v.x + ", " + v.y
        + " (#" + v.plot.toLocaleString() + ") claimed by " + (insc.owner || "unknown")
        + " · inscription #" + insc.number, id: insc.id });
      entry.builds.forEach(function (b) {
        events.push({ h: b.inscription.height || 0,
          text: "Build · Plot " + v.x + ", " + v.y + " build v" + b.build.v
          + " (" + (b.build.data ? b.build.data.length : b.build.count || 0)
          + " blocks) · inscription #" + b.inscription.number,
          id: b.inscription.id });
      });
    });
    idx.pending.forEach(function (list, n) {
      var v = plotView(n);
      list.forEach(function (p) {
        events.push({ h: (idx.height || 0) + 1,
          text: "Claim pending · Plot " + v.x + ", " + v.y
          + " (#" + n.toLocaleString() + ") claimed by "
          + (p.inscription.owner || "unknown")
          + " · inscription " + p.inscription.id + " · UNCONFIRMED",
          id: p.inscription.id });
      });
    });
    var byClaimId = {};
    idx.registry.forEach(function (entry) {
      byClaimId[entry.canonical.inscription.id] = entry.plot;
    });
    idx.listings.forEach(function (l, assetId) {
      if (!(assetId in byClaimId)) return;
      var v = plotView(byClaimId[assetId]);
      events.push({ h: idx.height || 0,
        text: "Listed · Plot " + v.x + ", " + v.y + " listed for "
          + fmtKat(l.priceSat) + " by " + l.sellerAddress, id: assetId });
    });
    idx.trades.forEach(function (t) {
      if (!t || !(t.assetId in byClaimId)) return;
      var v = plotView(byClaimId[t.assetId]);
      events.push({ h: idx.height || 0,
        text: "Sale · Plot " + v.x + ", " + v.y + " sold for "
          + fmtKat(t.priceSat || 0) + " · " + (t.sellerAddress || "?")
          + " → " + (t.buyerAddress || "?"), id: t.assetId });
    });
    events.sort(function (a, b) { return b.h - a.h; });
    if (!events.length) {
      box.appendChild(el("div", "fg-help",
        "No KATLAS activity yet — claims, builds, listings and sales will appear here from the local index and gateway trades."));
      return;
    }
    events.slice(0, 60).forEach(function (ev) {
      var row = el("div", "ka-act-row");
      row.appendChild(document.createTextNode(ev.text + " · "));
      var a = document.createElement("a");
      a.href = (gw() || "") + "/inscription/" + encodeURIComponent(ev.id);
      a.target = "_blank"; a.rel = "noopener";
      a.textContent = ev.id;
      row.appendChild(a);
      box.appendChild(row);
    });
  }
  function wireBrowse() {
    function tabBtn(id, tab) {
      var b = $(id);
      if (!b) return;
      b.addEventListener("click", function () {
        br.tab = tab; br.shown = BR_PAGE;
        ["ka-br-tab-all", "ka-br-tab-listed", "ka-br-tab-activity", "ka-br-tab-characters"].forEach(function (x) {
          var n = $(x);
          if (n) n.setAttribute("aria-selected", x === id ? "true" : "false");
        });
        renderBrowse();
        out("Browse tab: " + tab + ".");
      });
    }
    tabBtn("ka-br-tab-all", "all");
    tabBtn("ka-br-tab-listed", "listed");
    tabBtn("ka-br-tab-activity", "activity");
    tabBtn("ka-br-tab-characters", "characters");
    var search = $("ka-br-search");
    if (search) search.addEventListener("input", function () {
      br.q = search.value; br.shown = BR_PAGE; renderBrowse();
    });
    var filter = $("ka-br-filter");
    if (filter) filter.addEventListener("change", function () {
      br.filter = filter.value; br.shown = BR_PAGE; renderBrowse();
    });
    var sort = $("ka-br-sort");
    if (sort) sort.addEventListener("change", function () {
      br.sort = sort.value; br.shown = BR_PAGE; renderBrowse();
    });
    var more = $("ka-br-more");
    if (more) more.addEventListener("click", function () {
      br.shown += BR_PAGE; renderBrowse();
    });
  }

  /* Deep links (wallet Plots cards + extension View/Build):
   *   #katlas/plot/<n>         map centred, plot card open
   *   #katlas/plot/<n>/city    + city viewer spawned at the plot
   *   #katlas/plot/<n>/build   + build editor open for the plot
   * The hash carries ONLY public data (a plot number). Tab
   * switching goes through the portal's global select() when it
   * is present; selection re-applies after the first index scan
   * so the card shows indexed state, not a pre-scan guess. */
  var deepLinkPending = null;
  function deepLink() {
    var hash = (typeof location !== "undefined" && location.hash) || "";
    var vm = /^#katlas\/visit\/(\d{1,8})\?inv=([A-Za-z0-9_-]+)$/
      .exec(hash);
    if (vm) {
      var vn = Number(vm[1]);
      if (Number.isInteger(vn) && vn >= 0 && vn < CAP
          && presIntakeInvite(vn, vm[2])) {
        deepLinkPending = { plot: vn, mode: "" };
        applyDeepLink();
        return true;
      }
    }
    var cm = /^#katlas\/character\/([0-9a-f]{64}i\d+)$/.exec(hash);
    if (cm) {
      deepLinkPending = { characterId: cm[1] };
      applyDeepLink();
      return true;
    }
    var m = /^#katlas\/plot\/(\d{1,8})(?:\/(city|build))?$/
      .exec(hash);
    if (!m) { deepLinkPending = null; return false; }
    var n = Number(m[1]);
    if (!Number.isInteger(n) || n < 0 || n >= CAP) return false;
    deepLinkPending = { plot: n, mode: m[2] || "" };
    applyDeepLink();
    return true;
  }
  function applyDeepLink() {
    var d = deepLinkPending;
    if (!d) return;
    if (typeof window.select === "function") {
      try { window.select("katlas", false); } catch (e) { /* noop */ }
    }
    if (d.characterId) { openCharacterById(d.characterId); return; }
    var c = coordsOf(d.plot);
    setView(c.x - 35, c.y - 35, 71);
    selectPlot(d.plot);
    if (d.mode === "city") openCity();
    if (d.mode === "build") openEditor(d.plot);
  }
  if (typeof window.addEventListener === "function") {
    window.addEventListener("hashchange", deepLink);
  }

  function init() {
    if (!$("panel-katlas")) return;
    wireMap(); wireViewer(); wireEditor(); wireBrowse(); wireCity();
    wireCharacters();
    var mineBtn = $("ka-mine-btn");
    if (mineBtn) mineBtn.addEventListener("click", function () {
      loadMine();
      out("My Plots refreshed from the local index — tap one to jump to it on the map.");
    });
    var guideBtn = $("ka-guide-open");
    if (guideBtn) guideBtn.addEventListener("click", openGuide);
    var navMap = $("ka-nav-map");
    if (navMap) navMap.addEventListener("click", function () { clearCharReturn(); showKaView("map"); });
    var navCit = $("ka-nav-citizens");
    if (navCit) navCit.addEventListener("click", function () { clearCharReturn(); showKaView("citizens"); });
    var navBr = $("ka-nav-browse");
    if (navBr) navBr.addEventListener("click", function () { clearCharReturn(); showKaView("browse"); });
    var charBack = $("ka-char-back");
    if (charBack) charBack.addEventListener("click", charGoBack);
    var citMine = $("ka-cit-tab-mine");
    if (citMine) citMine.addEventListener("click", function () {
      citMode = "mine"; renderCitizens();
    });
    var citAll = $("ka-cit-tab-all");
    if (citAll) citAll.addEventListener("click", function () {
      citMode = "all"; renderCitizens();
    });
    var availOnlyBox = $("ka-avail-only");
    if (availOnlyBox) availOnlyBox.addEventListener("change", function () {
      availOnly = !!availOnlyBox.checked;
      drawMap();
      out(availOnly
        ? "Available only: claimed, pending and locked plots are dimmed so claimable plots stand out."
        : "Available only off — full map colours restored.");
    });
    renderStatus();
    drawMap();
    presLoadPasses();
    deepLink();
    scanIndex().then(function () {
      loadMarkets();
      if (deepLinkPending) applyDeepLink();
    });
    setInterval(function () {
      var p = $("panel-katlas");
      if (p && !p.hidden) scanIndex();
    }, 30000);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else init();
  window.__katKatlas = {
    scanIndex: scanIndex, plotView: plotView, selectPlot: selectPlot,
    drawThumb: drawThumb, deepLink: deepLink,
    claimSelected: claimSelected, openViewer: openViewer,
    closeViewer: closeViewer, closeEngViewer: closeEngViewer,
    charGoBack: charGoBack,
    charReturnPending: function () { return !!charReturn; },
    guide: { open: openGuide, close: closeGuide,
      choose: guideChoose, startClaim: guideStartClaim,
      finishRecovery: guideFinishRecovery,
      reroll: function () { var v = guideNextPick(); renderGuide(); return v; },
      pool: guidePool, estimate: guideEstimate,
      state: function () {
        return { step: guide.step, mode: guide.mode,
          phase: guide.phase, notice: guide.notice,
          pick: guide.pick ? guide.pick.plot : null,
          result: guide.result ? { plot: guide.result.plot,
            status: guide.result.status,
            claimNumber: guide.result.claimNumber,
            claimInscriptionId: guide.result.claimInscriptionId,
            owner: guide.result.owner } : null };
      } },
    openEditor: openEditor, loadMine: loadMine,
    editor: { open: openEditor, close: closeEditor, state: edState,
      data: editorData, envelope: edEnvelopeObj, setTool: edSetTool,
      setLayer: edSetLayer, tap: edTapNdc, project: edProject,
      pixel: edDebugPixel, fill: edFillGround, place: edPlaceApi, undo: edUndo,
      redo: edRedo, publish: publishBuild, confirm: edConfirmPublish,
      generate: edGenApply,
      genPreview: function (f, s, o) { return katlasGenerateBuild(f, s, o); },
      genFamilies: function () {
        return GEN_FAMILIES.map(function (f) {
          return { id: f.id, name: f.name, themes: f.themes.length };
        });
      },
      genVariations: function () { return genVariantCount(); },
      previewCity: edPreviewCity },
    parseInscription: parseInscription,
    unlockedCountAt: unlockedCountAt, isUnlockedAt: isUnlockedAt,
    unlockHeightOf: unlockHeightOf, rankOf: rankOf, ringOf: ringOf,
    districtOf: districtOf, setView: setView, drawMap: drawMap,
    cellColor: cellColor, browseUniverse: browseUniverse,
    cellState: cellState, stateStyle: stateStyle,
    frontier: nextRingInfo, legendCounts: legendCounts,
    renderLegend: renderLegend,
    view: { show: showKaView, current: function () { return kaView; },
      citizens: renderCitizens },
    districtsList: districtsList,
    city: { open: openCity, close: closeCity,
      info: function () {
        return { open: city.open, hasGl: !!city.gl,
          instances: city.instCount, fps: city.fps,
          chunkKey: city.chunkKey };
      },
      avatarInfo: function () { return city.avatar || null; } },
    walk: { open: walkOpen, close: walkClose,
      toggleCam: walkToggleCam, toggleFs: walkToggleFs,
      jump: function () {
        if (walk.open) {
          walk.jumpQ = true;
          walk.jumpQT = performance.now();
        }
      },
      avatarModel: function (spec) {
        return walkCitizenModel(spec);
      },
      look: function (y, p) {
        walk.yaw = y;
        if (p !== undefined) walk.pitch = p;
      },
      state: function () {
        return { open: walk.open, mode: walk.mode, fs: walk.fs,
          x: walk.x, z: walk.z, y: walk.y, vy: walk.vy,
          grounded: walk.grounded, phase: walk.phase,
          amp: walk.amp, yaw: walk.yaw,
          solids: walk.solids ? walk.solids.size : 0,
          avatarBlocks: WALK_AVATAR_BLOCKS,
          scene: walk.opCount + walk.trCount,
          hasGl: !!walk.gl };
      } },
    presence: { join: presJoin, ghostJoin: presGhostJoin,
      leave: presLeave,
      intake: presIntakeInvite,
      setAccess: function (plot, level) {
        var line = el("div");
        presSetAccess(plot, level, line, document.createElement("div"));
      },
      state: function () {
        return { active: pres.active, down: pres.down,
          kind: pres.kind,
          characterId: pres.characterId, name: pres.name,
          x: pres.x, z: pres.z, plot: pres.plot,
          citizensHere: pres.citizensHere,
          guestsHere: pres.guestsHere,
          others: Object.keys(pres.others).map(function (id) {
            var o = pres.others[id];
            return { characterId: o.characterId || null,
              guest: o.guest || null, kind: o.kind || "citizen",
              name: o.name,
              x: o.x, z: o.z, plot: o.plot };
          }),
          blocked: pres.blocked };
      } },
    characters: {
      layers: CHAR_LAYERS, combinations: CHAR_COMBINATIONS,
      validate: validateCharTraits, specKey: charSpecKey,
      buildModel: charModel, modelHash: charModelHash,
      summary: charSummary, statusFor: charSpecStatus,
      engines: ENGINES, validateEngineSpec: validateEngineSpec,
      validateEngineSpecVerbose: validateEngineSpecVerbose,
      engineSpecKey: engineSpecKey, engineSummary: engineSummary,
      engineStatusFor: engineCharSpecStatus,
      avatarFor: charAvatarFor, drawPortrait: drawCharPortrait,
      loadSpec: charLoadSpec, randomSpec: charRandomSpec,
      claim: claimCharacter, GAME_WAVE: GW_CHARS,
      indexInfo: function () {
        return { claimed: idx.charCount, pending: pendingCharTotal(),
          byOwner: idx.charByOwner.size };
      }
    },
    indexInfo: function () {
      return { ready: idx.ready, stale: idx.stale, error: idx.error,
        height: idx.height, scanned: idx.scanned, total: idx.total,
        claimedCount: idx.claimedCount, buildCount: idx.buildCount,
        charCount: idx.charCount, pendingCharCount: pendingCharTotal(),
        pendingCount: pendingTotal(), pendingBuildCount: idx.pendingBuildCount,
        rejectedCount: idx.rejectedCount, contentFailed: idx.contentFailed,
        listings: idx.listings.size };
    },
    COLORS: COL
  };
})();
