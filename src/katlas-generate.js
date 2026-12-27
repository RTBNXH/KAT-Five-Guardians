/* KATLAS build generator (2026-12-26, DeWayn's order): one-tap
 * procedural generation of a whole plot build inside the build
 * editor — style families (City, Town, Houses, Log Cabins, Cave,
 * Castle, Forest Village, Ruins), each a deterministic layout
 * algorithm over the 32x32 footprint (height <= 64) using ONLY
 * the canonical palette blocks.
 *
 * A generation is fully described by (family, seed, density,
 * height, theme): same inputs reproduce the identical scene,
 * byte for byte. The output is a normal editor draft data array
 * ([[x,y,z,blockId],...]) — fully editable, published through
 * the existing build flow at the existing fees.
 *
 * The core between the GEN CORE markers is mirrored verbatim
 * into src/katlas-ui.js (the portal build); tests cross-check
 * that both produce byte-identical envelopes for a parameter
 * matrix, and that every scene passes validateKatlasBuildData
 * and fits the 65,000-byte inscription cap (worst-case plot /
 * version header). Variation count is computed in code:
 * families x themes x density steps x height steps x 2^32
 * seeds — labelled "possible variations", never hand-made
 * styles.
 */
import {
  KATLAS_PLOT_W, KATLAS_PLOT_H, KATLAS_MAX_BYTES,
} from './katlas.js';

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
/* ==== END GEN CORE ==== */

export const KATLAS_GEN_FAMILIES = GEN_FAMILIES;
export const KATLAS_GEN_VARIATIONS = genVariantCount();
export { katlasGenerateBuild, genVariantCount, genFamily,
  genEnvelopeBytes };

/* Module-level sanity: the mirror constants must match the
 * canonical model. */
if (GEN_W !== KATLAS_PLOT_W || GEN_H !== KATLAS_PLOT_H
    || GEN_MAX_BYTES !== KATLAS_MAX_BYTES) {
  throw new Error('katlas-generate: constants drifted from katlas.js');
}
