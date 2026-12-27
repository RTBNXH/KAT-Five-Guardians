/* KATLAS — inscription-based voxel land registry (gateway only).
 *
 * Pure module: no chain, network, filesystem, or Buffer access.
 * The gateway indexer feeds it inscription records; the registry
 * validates them (confirmed + envelope + plot unlocked at the
 * claim's block height — see buildKatlasRegistry) and derives
 * the canonical registry deterministically from them, so
 * a reorg/rebuild that replays the same inscriptions in number
 * order always derives the same registry. Nothing here signs,
 * broadcasts, or invents ownership. Mirrors src/kat-domains.js.
 *
 * Spec (locked by DeWayn 2026-12-26, DESIGN-TALK-2026-12-26.md):
 *   - 100,000,000 Plots hard cap. Plot n: X = n % 10000,
 *     Y = floor(n / 10000) on a 10000x10000 grid.
 *   - Unlock: genesis district = center 10,000 plots (X,Y in
 *     [4950,5049]) open from KATLAS_LAUNCH_HEIGHT; then +100
 *     plots per block in expanding square rings from the center
 *     (ring order: sort by ring, then Y, then X). Full unlock at
 *     launch + 999,900 blocks.
 *   - Plot size 32x32 blocks, build height 64.
 *   - Claim: inscription {"p":"katlas","op":"claim","plot":n},
 *     first confirmed claim wins, one plot per claim. Claim fee
 *     1 KAT to the FORGE fee recipient (portal-side; the indexer
 *     does not verify payments, same as domains).
 *   - Build: inscription {"p":"katlas","op":"build","plot":n,
 *     "v":<version>,"data":[[x,y,z,blockId],...]} — builds bind
 *     to the PLOT, not the creator (DeWayn 2026-12-26 19:18,
 *     reversing the same-day creator-bound rule): a build version
 *     counts only if its author owned the plot AT THE HEIGHT the
 *     version was inscribed, resolved against the claim
 *     inscription's owner lineage (ownerHistory from the
 *     indexer). Selling or transferring the plot moves the claim
 *     UTXO only — the validated build chain stays on the plot,
 *     renders for the new owner, and the new owner publishes the
 *     next versions. A stranger's build never attaches, before
 *     or after a sale. Latest valid version is the current
 *     world. Records that carry no lineage (an index predating
 *     ownerHistory) fall back to the pre-change rule (creator ==
 *     live owner) rather than hiding builds.
 *   - Character: inscription {"p":"katlas","op":"character",
 *     "traits":{...}} — a voxel character trait spec (see
 *     src/katlas-characters.js). First confirmed claim wins the
 *     exact combination (buildKatlasCharacterRegistry); the
 *     claim inscription's current holder owns the character.
 *     Claiming costs inscription + network only, no protocol
 *     fee.
 *   - Whole inscription payload capped at 65,000 bytes.
 * Ownership = current holder of the canonical claim inscription
 * UTXO, so transferring the claim inscription transfers the plot.
 * Burned/lost/unbound canonical claims fail closed (owner null,
 * plot never re-claimable), same as domains.
 */

import {
  validateCharacterTraits, characterSpecKey,
  validateCharacterName, characterDisplayName,
} from './katlas-characters.js';
import {
  katlasEngine, validateEngineSpec, engineSpecKey,
} from './katlas-engines.js';

export const KATLAS_GRID = 10000;
export const KATLAS_CAP = 100000000;
export const KATLAS_GENESIS_LO = 4950;
export const KATLAS_GENESIS_HI = 5049;
export const KATLAS_GENESIS_COUNT = 10000;
export const KATLAS_UNLOCK_PER_BLOCK = 100;
export const KATLAS_LAUNCH_HEIGHT = 2671; // testnet tip at build time (2026-12-26)
export const KATLAS_PLOT_W = 32;   // x and z extent
export const KATLAS_PLOT_H = 64;   // y extent
export const KATLAS_MAX_BYTES = 65000;
export const KATLAS_CLAIM_FEE_SAT = 100000000; // 1 KAT
export const KATLAS_FEE_RECIPIENT =
  'tkat1p7tcc4f0hgaxnta4c2lhmp44azwjerzcu9cnmzyxu0cmedwgcv7qqsmnajj';
export const KATLAS_MAP_CAP = 2000;
export const KATLAS_OWNER_CAP = 500;

/* Block palette (id 0 = air / remove, never stored). Colors are
 * the portal viewer/editor rendering colors. */
export const KATLAS_BLOCK_TYPES = [
  { id: 1, name: 'Grass', color: '#4caf50' },
  { id: 2, name: 'Dirt', color: '#8a5a2b' },
  { id: 3, name: 'Stone', color: '#8d8d93' },
  { id: 4, name: 'Cobble', color: '#6e6e73' },
  { id: 5, name: 'Planks', color: '#b08954' },
  { id: 6, name: 'Log', color: '#6b4a26' },
  { id: 7, name: 'Leaves', color: '#2e7d32' },
  { id: 8, name: 'Glass', color: '#bfe9ef' },
  { id: 9, name: 'Sand', color: '#e3d9a0' },
  { id: 10, name: 'Brick', color: '#a34a3a' },
  { id: 11, name: 'Concrete', color: '#c9c9ce' },
  { id: 12, name: 'Obsidian', color: '#241f31' },
  { id: 13, name: 'Gold', color: '#f4c542' },
  { id: 14, name: 'Iron', color: '#d8d8dc' },
  { id: 15, name: 'Neon Red', color: '#ff1e2d' },
  { id: 16, name: 'Neon Orange', color: '#ff7a00' },
  { id: 17, name: 'Neon Green', color: '#39ff6a' },
  { id: 18, name: 'Neon Blue', color: '#29b6ff' },
  { id: 19, name: 'Neon Purple', color: '#b26bff' },
  { id: 20, name: 'Neon Pink', color: '#ff6bd5' },
  { id: 21, name: 'White', color: '#f5f5f7' },
  { id: 22, name: 'Black', color: '#17171a' },
  { id: 23, name: 'Crimson', color: '#9e1220' },
  { id: 24, name: 'Royal', color: '#27408b' },
  { id: 25, name: 'Water', color: '#2f7fe0' },
];
export const KATLAS_BLOCK_IDS = new Set(
  KATLAS_BLOCK_TYPES.map((b) => b.id));

/* ---- grid / unlock math (pure) ---- */

export function katlasPlotCoords(n) {
  if (!Number.isInteger(n) || n < 0 || n >= KATLAS_CAP) return null;
  return { x: n % KATLAS_GRID, y: Math.floor(n / KATLAS_GRID) };
}
export function katlasPlotNumber(x, y) {
  if (!Number.isInteger(x) || !Number.isInteger(y)
      || x < 0 || y < 0 || x >= KATLAS_GRID || y >= KATLAS_GRID) {
    return null;
  }
  return y * KATLAS_GRID + x;
}
/* Chebyshev distance from the genesis district edge: 0 inside
 * the district, k on the k-th square ring around it. */
export function katlasRingOf(x, y) {
  const dx = Math.max(KATLAS_GENESIS_LO - x, 0, x - KATLAS_GENESIS_HI);
  const dy = Math.max(KATLAS_GENESIS_LO - y, 0, y - KATLAS_GENESIS_HI);
  return Math.max(dx, dy);
}
/* Rank of a plot in unlock order (ring, then Y, then X).
 * Closed form: rings before k hold (100 + 2(k-1))^2 plots total;
 * within a ring, rows run top (low Y) to bottom, each row's
 * border cells run low X to high X. */
export function katlasRankOf(n) {
  const c = katlasPlotCoords(n);
  if (!c) return null;
  const { x, y } = c;
  const k = katlasRingOf(x, y);
  if (k === 0) return (y - KATLAS_GENESIS_LO) * 100
    + (x - KATLAS_GENESIS_LO);
  const before = (98 + 2 * k) * (98 + 2 * k); // (100+2(k-1))^2
  const x0 = KATLAS_GENESIS_LO - k, x1 = KATLAS_GENESIS_HI + k;
  const y0 = KATLAS_GENESIS_LO - k, y1 = KATLAS_GENESIS_HI + k;
  const side = 100 + 2 * k;
  let within;
  if (y === y0) within = x - x0;
  else if (y === y1) within = side + 2 * (side - 2) + (x - x0);
  else within = side + (y - y0 - 1) * 2 + (x === x1 ? 1 : 0);
  return before + within;
}
export function katlasUnlockedCount(height,
    launchHeight = KATLAS_LAUNCH_HEIGHT) {
  if (!Number.isInteger(height)) return 0;
  const d = height - launchHeight;
  if (d < 0) return 0;
  return Math.min(KATLAS_CAP,
    KATLAS_GENESIS_COUNT + d * KATLAS_UNLOCK_PER_BLOCK);
}
export function katlasIsUnlocked(n, height,
    launchHeight = KATLAS_LAUNCH_HEIGHT) {
  const rank = katlasRankOf(n);
  if (rank === null || !Number.isInteger(height)) return false;
  return rank < katlasUnlockedCount(height, launchHeight);
}
export function katlasUnlockHeight(n,
    launchHeight = KATLAS_LAUNCH_HEIGHT) {
  const rank = katlasRankOf(n);
  if (rank === null) return null;
  if (rank < KATLAS_GENESIS_COUNT) return launchHeight;
  return launchHeight
    + Math.floor((rank - KATLAS_GENESIS_COUNT)
      / KATLAS_UNLOCK_PER_BLOCK) + 1;
}

/* ---- inscription parsing ---- */

function contentTypeBase(ct) {
  if (typeof ct !== 'string') return null;
  return ct.split(';')[0].trim().toLowerCase();
}
function decodeContent(content) {
  if (typeof content === 'string') return content;
  if (content instanceof Uint8Array) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(content);
    } catch { return null; }
  }
  return null;
}
function contentByteLength(content) {
  if (typeof content === 'string') {
    return new TextEncoder().encode(content).length;
  }
  if (content instanceof Uint8Array) return content.length;
  return null;
}

const validPlotField = (n) => Number.isInteger(n)
  && n >= 0 && n < KATLAS_CAP;

/* Validate a build data array: [[x,y,z,blockId],...] with
 * x,z in [0,32), y in [0,64), blockId a known palette id.
 * Returns a deduped array (last write wins per coordinate) or
 * null when any entry is malformed. */
export function validateKatlasBuildData(data) {
  if (!Array.isArray(data)) return null;
  const byKey = new Map();
  for (const e of data) {
    if (!Array.isArray(e) || e.length !== 4) return null;
    const [x, y, z, id] = e;
    if (!Number.isInteger(x) || !Number.isInteger(y)
        || !Number.isInteger(z) || !Number.isInteger(id)) return null;
    if (x < 0 || x >= KATLAS_PLOT_W || z < 0 || z >= KATLAS_PLOT_W
        || y < 0 || y >= KATLAS_PLOT_H) return null;
    if (!KATLAS_BLOCK_IDS.has(id)) return null;
    byKey.set(x + ',' + y + ',' + z, [x, y, z, id]);
  }
  return [...byKey.values()];
}

/* Parse one inscription's content as a KATLAS claim, build or
 * character. JSON envelope only (application/json, or
 * text/plain carrying the JSON object, mirroring domains).
 * Unknown top-level keys reject (fail closed). Returns
 * {op:'claim',plot}, {op:'build',plot,v,data} or
 * {op:'character',traits} (traits = canonical spec) or null. */
export function parseKatlasInscription(contentType, content) {
  const base = contentTypeBase(contentType);
  if (base !== 'application/json' && base !== 'text/plain') return null;
  const bytes = contentByteLength(content);
  if (bytes === null || bytes === 0 || bytes > KATLAS_MAX_BYTES) {
    return null;
  }
  const text = decodeContent(content);
  if (text === null) return null;
  let j;
  try { j = JSON.parse(text); } catch { return null; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  if (j.p !== 'katlas') return null;
  if (j.op === 'claim') {
    for (const key of Object.keys(j)) {
      if (!['p', 'op', 'plot'].includes(key)) return null;
    }
    if (!validPlotField(j.plot)) return null;
    return { op: 'claim', plot: j.plot };
  }
  if (j.op === 'build') {
    for (const key of Object.keys(j)) {
      if (!['p', 'op', 'plot', 'v', 'data'].includes(key)) return null;
    }
    if (!validPlotField(j.plot)) return null;
    if (!Number.isInteger(j.v) || j.v < 1 || j.v > 1000000) return null;
    const data = validateKatlasBuildData(j.data);
    if (data === null) return null;
    return { op: 'build', plot: j.plot, v: j.v, data };
  }
  if (j.op === 'character') {
    for (const key of Object.keys(j)) {
      if (!['p', 'op', 'traits', 'name', 'engine', 'spec']
        .includes(key)) return null;
    }
    /* Optional citizen name: a LABEL on the envelope, never
     * part of the trait spec or its uniqueness key. Blank
     * string = no name; a present-but-malformed name (not a
     * string, > 24 chars trimmed, control characters) rejects
     * the envelope — strict as everything else here. */
    let name = null;
    if (j.name !== undefined) {
      if (typeof j.name !== 'string') return null;
      if (j.name.trim().length > 0) {
        name = validateCharacterName(j.name);
        if (name === null) return null;
      }
    }
    /* Engine citizens (2026-12-26): DeWayn's own character
     * generators (src/katlas-engines.js). An envelope carrying
     * 'engine' must carry that engine's native 'spec' and must
     * NOT carry voxel 'traits' — the two citizen kinds never
     * mix in one envelope. Unknown engines and invalid native
     * specs reject, fail closed. */
    if (j.engine !== undefined) {
      if (katlasEngine(j.engine) === null) return null;
      if (j.traits !== undefined) return null;
      const spec = validateEngineSpec(j.engine, j.spec);
      if (spec === null) return null;
      return { op: 'character', engine: j.engine, spec, name };
    }
    if (j.spec !== undefined) return null;
    const traits = validateCharacterTraits(j.traits);
    if (traits === null) return null;
    return { op: 'character', traits, name };
  }
  return null;
}

export function katlasOpFromInscription(insc) {
  if (!insc || !insc.content || insc.delegate) return null;
  return parseKatlasInscription(insc.contentType, insc.content);
}

/* ---- registry ---- */

const inscriptionNumberOf = (insc) => {
  const n = insc.number ?? insc.inscriptionNumber;
  return Number.isInteger(n) ? n : null;
};

/* Build the canonical registry from inscription records,
 * VALIDATED model (2026-12-26, Blockamoto-style evidence):
 *  - A claim counts only when CONFIRMED (integer block height),
 *    the envelope parses, and the plot was inside the unlocked
 *    set AT THE CLAIM'S BLOCK HEIGHT. First valid confirmed
 *    claim wins; later valid claims are duplicates.
 *  - A confirmed claim for a plot that was still locked at its
 *    height is REJECTED (recorded in registry.rejectedClaims);
 *    it never claims the plot and never blocks a later valid
 *    claim.
 *  - An unconfirmed (mempool, no block height) claim is
 *    PENDING (registry.pendingClaims): visible, never claimed.
 *  - Builds count only when confirmed; unconfirmed builds are
 *    registry.pendingBuilds and change nothing yet.
 *  - Build authorship (2026-12-26 19:18 rule): a build attaches
 *    to its plot only if the build's creator owned the plot at
 *    the build's block height, per the claim inscription's
 *    owner lineage (katlasOwnerAtHeight). Builds therefore stay
 *    with the plot across sales/transfers; versions inscribed
 *    by a non-owner at their height never attach. Claims whose
 *    record carries no lineage fall back to creator == live
 *    owner (the pre-change rule).
 * Returns a Map plot -> entry:
 * {plot, canonical:{inscription, claim}, duplicates:[...],
 *  builds:[{inscription, build}]} with builds pre-filtered to
 * author-validated ones (see above) and
 * sorted by (v, number). Builds for unclaimed plots are dropped;
 * builds on a plot whose claim is currently burned/lost/unbound
 * stay in the entry's history but every view gates them on a
 * live owner, so nothing renders for a dead plot.
 * opts.cache: optional parse memo Map (id+sha keyed).
 * opts.launchHeight overrides the unlock schedule origin. */
export function buildKatlasRegistry(inscriptions, opts = {}) {
  const cache = opts.cache instanceof Map ? opts.cache : null;
  const launchHeight = opts.launchHeight ?? KATLAS_LAUNCH_HEIGHT;
  const sorted = [...inscriptions].sort((a, b) => {
    const na = inscriptionNumberOf(a), nb = inscriptionNumberOf(b);
    if (na !== null && nb !== null && na !== nb) return na - nb;
    if (na !== null && nb === null) return -1;
    if (na === null && nb !== null) return 1;
    return ((a.height ?? 0) - (b.height ?? 0))
      || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  const registry = new Map();
  const parkedBuilds = [];
  const pendingClaims = new Map();
  const pendingBuilds = [];
  const rejectedClaims = [];
  for (const insc of sorted) {
    const base = contentTypeBase(insc.contentType);
    if (base !== 'application/json' && base !== 'text/plain') continue;
    if (!insc.content || insc.content.length > KATLAS_MAX_BYTES) continue;
    let op;
    const cacheKey = cache && insc.id
      ? insc.id + ':' + (insc.sha256 || '') + ':' + base : null;
    if (cacheKey && cache.has(cacheKey)) op = cache.get(cacheKey);
    else {
      op = katlasOpFromInscription(insc);
      if (cacheKey) cache.set(cacheKey, op);
    }
    if (!op) continue;
    /* Characters live in buildKatlasCharacterRegistry; they
     * are neither claims nor builds here. */
    if (op.op !== 'claim' && op.op !== 'build') continue;
    const confirmed = Number.isInteger(insc.height) && insc.height > 0;
    if (op.op === 'build') {
      if (!confirmed) { pendingBuilds.push({ inscription: insc, build: op }); continue; }
      parkedBuilds.push({ inscription: insc, build: op });
      continue;
    }
    if (!confirmed) {
      if (!pendingClaims.has(op.plot)) pendingClaims.set(op.plot, []);
      pendingClaims.get(op.plot).push({ inscription: insc, claim: op });
      continue;
    }
    if (!katlasIsUnlocked(op.plot, insc.height, launchHeight)) {
      rejectedClaims.push({ inscription: insc, claim: op,
        reason: 'plot-locked-at-claim-height',
        claimHeight: insc.height,
        unlockHeight: katlasUnlockHeight(op.plot, launchHeight) });
      continue;
    }
    const entry = registry.get(op.plot);
    if (!entry) {
      registry.set(op.plot, {
        plot: op.plot,
        canonical: { inscription: insc, claim: op },
        duplicates: [], builds: [],
      });
    } else {
      entry.duplicates.push({ inscription: insc, claim: op });
    }
  }
  for (const pb of parkedBuilds) {
    const entry = registry.get(pb.build.plot);
    if (!entry) continue;
    const claimInsc = entry.canonical.inscription;
    const atHeight = katlasOwnerAtHeight(claimInsc,
      pb.inscription.height);
    if (atHeight !== undefined) {
      /* Lineage recorded: the build counts only if its author
       * owned the plot when the build was inscribed. The build
       * then belongs to the plot — it survives later sales and
       * renders for whoever owns the plot now. */
      if (!atHeight || pb.inscription.creator !== atHeight) continue;
    } else {
      /* No lineage on this claim's record (the index predates
       * ownerHistory): fall back to the pre-2026-12-26 rule —
       * creator == live owner — instead of hiding builds the
       * index cannot judge. */
      const owner = liveOwner(entry);
      if (!owner || pb.inscription.creator !== owner) continue;
    }
    entry.builds.push(pb);
  }
  for (const entry of registry.values()) {
    entry.builds.sort((a, b) =>
      ((a.build.v - b.build.v)
        || ((inscriptionNumberOf(a.inscription) ?? 0)
          - (inscriptionNumberOf(b.inscription) ?? 0))));
  }
  registry.pendingClaims = pendingClaims;
  registry.pendingBuilds = pendingBuilds;
  registry.rejectedClaims = rejectedClaims;
  return registry;
}

/* Owner of an inscription at a past block height, from the
 * record's owner lineage (ownerHistory: [{height, owner}, ...]
 * change points recorded by the indexer; owner null from the
 * height an inscription was burned/lost). Returns:
 *   undefined — the record carries NO lineage (index predates
 *     ownerHistory); the caller decides the fallback.
 *   null — lineage exists but nobody owned it at that height
 *     (before the first point, or burned/lost by then).
 *   the owner address otherwise. Ties at one height resolve to
 *   the latest point at that height (indexer append order). */
export function katlasOwnerAtHeight(insc, height) {
  if (!insc || !Number.isInteger(height)) return undefined;
  const hist = insc.ownerHistory;
  if (!Array.isArray(hist) || !hist.length) return undefined;
  let owner = null, best = -1;
  for (const pt of hist) {
    if (!pt || !Number.isInteger(pt.height)) continue;
    if (pt.height <= height && pt.height >= best) {
      best = pt.height;
      owner = pt.owner ?? null;
    }
  }
  return owner;
}

/* Live owner of an arbitrary inscription record (same
 * fail-closed rules as a canonical claim). */
function liveOwnerOf(insc) {
  if (!insc || insc.unbound || insc.burned || insc.lostToFee) return null;
  return insc.owner ?? null;
}

function liveOwner(entry) {
  const insc = entry.canonical.inscription;
  if (insc.unbound || insc.burned || insc.lostToFee) return null;
  return insc.owner ?? null;
}

/* ---- views ---- */

export function katlasPlotView(registry, n, opts = {}) {
  const coords = katlasPlotCoords(n);
  if (!coords) return null;
  const height = Number.isInteger(opts.indexerHeight)
    ? opts.indexerHeight : null;
  const launchHeight = opts.launchHeight ?? KATLAS_LAUNCH_HEIGHT;
  const unlocked = height === null ? false
    : katlasIsUnlocked(n, height, launchHeight);
  const entry = registry.get(n);
  const pendList = registry.pendingClaims
    ? (registry.pendingClaims.get(n) || []) : [];
  const pendFirst = pendList.length ? pendList[0].inscription : null;
  const base = {
    plot: n, x: coords.x, y: coords.y,
    ring: katlasRingOf(coords.x, coords.y),
    unlocked,
    unlockHeight: katlasUnlockHeight(n, launchHeight),
    pendingInscriptionId: pendFirst ? pendFirst.id : null,
    pendingOwner: pendFirst ? liveOwnerOf(pendFirst) : null,
    pendingCount: pendList.length,
  };
  if (!entry) {
    return { ...base,
      status: pendList.length ? 'pending'
        : unlocked ? 'available' : 'locked',
      owner: null, claimInscriptionId: null, claimNumber: null,
      claimHeight: null, creator: null,
      burned: false, lostToFee: false, unbound: false,
      build: null, buildHistory: [], duplicateCount: 0 };
  }
  const insc = entry.canonical.inscription;
  const owner = liveOwner(entry);
  const status = insc.unbound ? 'unbound'
    : insc.burned ? 'burned'
    : insc.lostToFee ? 'lost-to-fee'
    : owner ? 'claimed' : 'no-owner';
  const latest = entry.builds.length
    ? entry.builds[entry.builds.length - 1] : null;
  return { ...base,
    status, owner,
    claimInscriptionId: insc.id,
    claimNumber: inscriptionNumberOf(insc),
    claimHeight: insc.height ?? null,
    creator: insc.creator ?? null,
    burned: !!insc.burned, lostToFee: !!insc.lostToFee,
    unbound: !!insc.unbound,
    build: latest && owner ? {
      version: latest.build.v,
      inscriptionId: latest.inscription.id,
      number: inscriptionNumberOf(latest.inscription),
      height: latest.inscription.height ?? null,
      blocks: latest.build.data.length,
    } : null,
    buildHistory: owner ? entry.builds.map((b) => ({
      version: b.build.v,
      inscriptionId: b.inscription.id,
      number: inscriptionNumberOf(b.inscription),
      height: b.inscription.height ?? null,
      blocks: b.build.data.length,
    })) : [],
    duplicateCount: entry.duplicates.length };
}

/* Latest build's full change data for the viewer/editor, or
 * null when the plot is unclaimed/unbuilt/ownerless. */
export function katlasBuildData(registry, n) {
  const entry = registry.get(n);
  if (!entry || !liveOwner(entry) || !entry.builds.length) return null;
  const latest = entry.builds[entry.builds.length - 1];
  return {
    plot: n, version: latest.build.v,
    inscriptionId: latest.inscription.id,
    data: latest.build.data,
  };
}

/* District view: a 100x100 tile aligned so the genesis district
 * is (0, 0). Stats derive from the SAME validated registry pass
 * as parcels — claimed from validated claims only, pending from
 * the pending map, unlocked from the height+rank math. */
export function katlasDistrictView(registry, dx, dy, opts = {}) {
  if (!Number.isInteger(dx) || !Number.isInteger(dy)) return null;
  const x0 = KATLAS_GENESIS_LO + dx * 100;
  const y0 = KATLAS_GENESIS_LO + dy * 100;
  if (x0 < 0 || y0 < 0 || x0 >= KATLAS_GRID || y0 >= KATLAS_GRID) return null;
  const height = opts.indexerHeight ?? opts.height ?? 0;
  const launchHeight = opts.launchHeight ?? KATLAS_LAUNCH_HEIGHT;
  const inTile = (n) => {
    const c = katlasPlotCoords(n);
    return c && c.x >= x0 && c.x < x0 + 100 && c.y >= y0 && c.y < y0 + 100;
  };
  let claimed = 0, pending = 0;
  for (const n of registry.keys()) if (inTile(n)) claimed++;
  if (registry.pendingClaims) {
    for (const n of registry.pendingClaims.keys()) if (inTile(n)) pending++;
  }
  let unlocked = 0;
  for (let y = y0; y < y0 + 100; y++) {
    for (let x = x0; x < x0 + 100; x++) {
      if (katlasIsUnlocked(katlasPlotNumber(x, y), height, launchHeight)) {
        unlocked++;
      }
    }
  }
  return {
    dx, dy, x0, y0, x1: x0 + 99, y1: y0 + 99,
    name: (dx === 0 && dy === 0) ? 'Genesis District' : `District ${dx}, ${dy}`,
    totalPlots: 10000, claimedCount: claimed, pendingCount: pending,
    unlockedCount: unlocked, height, launchHeight,
  };
}

export function katlasStatusView(registry, opts = {}) {
  const height = Number.isInteger(opts.indexerHeight)
    ? opts.indexerHeight : null;
  const launchHeight = opts.launchHeight ?? KATLAS_LAUNCH_HEIGHT;
  let buildCount = 0;
  for (const e of registry.values()) buildCount += e.builds.length;
  let pendingClaimCount = 0;
  if (registry.pendingClaims) {
    for (const list of registry.pendingClaims.values()) {
      pendingClaimCount += list.length;
    }
  }
  const view = {
    launchHeight,
    indexerHeight: height,
    cap: KATLAS_CAP,
    unlockedCount: height === null ? null
      : katlasUnlockedCount(height, launchHeight),
    claimedCount: registry.size,
    buildCount,
    pendingClaimCount,
    pendingBuildCount: registry.pendingBuilds
      ? registry.pendingBuilds.length : 0,
    rejectedClaimCount: registry.rejectedClaims
      ? registry.rejectedClaims.length : 0,
    plotSize: { w: KATLAS_PLOT_W, h: KATLAS_PLOT_H },
    claimFeeSat: KATLAS_CLAIM_FEE_SAT,
    feeRecipient: KATLAS_FEE_RECIPIENT,
  };
  /* Coverage honesty: what the indexer actually scanned, so
   * anything beyond it reads "not yet indexed", never empty. */
  if (opts.coverage) {
    view.coverage = {
      inscriptionsScanned: Number.isInteger(opts.coverage.scanned)
        ? opts.coverage.scanned : null,
      inscriptionsTotal: Number.isInteger(opts.coverage.total)
        ? opts.coverage.total : null,
      throughHeight: Number.isInteger(opts.coverage.throughHeight)
        ? opts.coverage.throughHeight : height,
    };
  }
  return view;
}

/* Claimed plots inside a rect (inclusive), capped. Rect is
 * clamped to the grid; an inverted/empty rect yields none. */
export function katlasMapView(registry, rect, opts = {}) {
  const x0 = Math.max(0, Math.min(KATLAS_GRID - 1, rect.x0 | 0));
  const y0 = Math.max(0, Math.min(KATLAS_GRID - 1, rect.y0 | 0));
  const x1 = Math.max(0, Math.min(KATLAS_GRID - 1, rect.x1 | 0));
  const y1 = Math.max(0, Math.min(KATLAS_GRID - 1, rect.y1 | 0));
  const plots = [];
  let total = 0, pendingTotal = 0;
  if (x1 >= x0 && y1 >= y0) {
    for (const entry of registry.values()) {
      const c = katlasPlotCoords(entry.plot);
      if (c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue;
      total++;
      if (plots.length < KATLAS_MAP_CAP) {
        const v = katlasPlotView(registry, entry.plot, opts);
        plots.push({ plot: v.plot, x: v.x, y: v.y,
          status: v.status, owner: v.owner,
          hasBuild: !!v.build,
          buildVersion: v.build ? v.build.version : null });
      }
    }
    if (registry.pendingClaims) {
      for (const [plot, list] of registry.pendingClaims) {
        if (registry.has(plot) || !list.length) continue;
        const c = katlasPlotCoords(plot);
        if (!c || c.x < x0 || c.x > x1 || c.y < y0 || c.y > y1) continue;
        pendingTotal++;
        if (plots.length < KATLAS_MAP_CAP) {
          plots.push({ plot, x: c.x, y: c.y, status: 'pending',
            owner: liveOwnerOf(list[0].inscription),
            hasBuild: false, buildVersion: null });
        }
      }
    }
  }
  plots.sort((a, b) => a.plot - b.plot);
  return { rect: { x0, y0, x1, y1 }, claimedInRect: total,
    pendingInRect: pendingTotal,
    plots, plotsTruncated: (total + pendingTotal) > plots.length };
}

/* ---- character registry ----
 * Canonical character claims from the same inscription
 * records, validated model like plots: a character counts
 * only when its claim inscription is CONFIRMED (integer block
 * height) and the trait spec validates. First confirmed claim
 * wins the exact combination (spec key); later confirmed
 * claims of the same spec are duplicates (the inscription is
 * still its holder's, it just is not the canonical claim).
 * Unconfirmed claims are PENDING (returned map's
 * .pendingCharacters: specKey -> [{inscription, traits}]).
 * The returned Map is specKey -> {spec, key,
 * canonical:{inscription, traits}, duplicates:[...]} and
 * carries .byOwner: Map owner address -> the owner's FIRST
 * canonical character entry (their city avatar). Ownership =
 * current holder of the canonical claim inscription UTXO,
 * fail-closed on burned/lost/unbound like plots. */
export function buildKatlasCharacterRegistry(inscriptions, opts = {}) {
  const cache = opts.cache instanceof Map ? opts.cache : null;
  const sorted = [...inscriptions].sort((a, b) => {
    const na = inscriptionNumberOf(a), nb = inscriptionNumberOf(b);
    if (na !== null && nb !== null && na !== nb) return na - nb;
    if (na !== null && nb === null) return -1;
    if (na === null && nb !== null) return 1;
    return ((a.height ?? 0) - (b.height ?? 0))
      || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  const characters = new Map();
  const pending = new Map();
  for (const insc of sorted) {
    const base = contentTypeBase(insc.contentType);
    if (base !== 'application/json' && base !== 'text/plain') continue;
    if (!insc.content || insc.content.length > KATLAS_MAX_BYTES) continue;
    let op;
    const cacheKey = cache && insc.id
      ? insc.id + ':' + (insc.sha256 || '') + ':' + base : null;
    if (cacheKey && cache.has(cacheKey)) op = cache.get(cacheKey);
    else {
      op = katlasOpFromInscription(insc);
      if (cacheKey) cache.set(cacheKey, op);
    }
    if (!op || op.op !== 'character') continue;
    /* Identity: voxel citizens key on their trait spec;
     * engine citizens (DeWayn's generators) key on engine +
     * native spec. The two key spaces can never collide
     * (engine keys carry the 'eng:' prefix). */
    const isEngine = typeof op.engine === 'string';
    const key = isEngine
      ? engineSpecKey(op.engine, op.spec)
      : characterSpecKey(op.traits);
    if (key === null) continue;
    const rec = isEngine
      ? { inscription: insc, traits: null, engine: op.engine,
          spec: op.spec, name: op.name ?? null }
      : { inscription: insc, traits: op.traits, engine: null,
          spec: op.traits, name: op.name ?? null };
    const confirmed = Number.isInteger(insc.height) && insc.height > 0;
    if (!confirmed) {
      if (!pending.has(key)) pending.set(key, []);
      pending.get(key).push(rec);
      continue;
    }
    const entry = characters.get(key);
    if (!entry) {
      characters.set(key, { spec: rec.spec, key,
        traits: rec.traits, engine: rec.engine,
        name: op.name ?? null,
        canonical: { inscription: insc, traits: rec.traits,
          engine: rec.engine, spec: rec.spec },
        duplicates: [] });
    } else {
      entry.duplicates.push(rec);
    }
  }
  const byOwner = new Map();
  for (const entry of characters.values()) {
    /* .byOwner is the CITY AVATAR lookup: voxel citizens only.
     * Engine citizens are never fake-mapped into the voxel
     * city figure; they render through their own engine. */
    if (entry.engine) continue;
    const owner = liveOwnerOf(entry.canonical.inscription);
    if (owner && !byOwner.has(owner)) byOwner.set(owner, entry);
  }
  characters.pendingCharacters = pending;
  characters.byOwner = byOwner;
  return characters;
}

/* One spec's status against a character registry:
 * {status:'claimed', entry, owner} | {status:'pending',
 * pending:[...]} | {status:'available'}. */
export function katlasCharacterView(characters, spec) {
  const traits = validateCharacterTraits(spec);
  if (traits === null) return null;
  const key = characterSpecKey(traits);
  const entry = characters.get(key);
  if (entry) {
    return { status: 'claimed', key, spec: traits, entry,
      name: characterDisplayName(entry.name),
      rawName: entry.name ?? null,
      owner: liveOwnerOf(entry.canonical.inscription),
      inscriptionId: entry.canonical.inscription.id,
      number: inscriptionNumberOf(entry.canonical.inscription),
      height: entry.canonical.inscription.height ?? null,
      duplicateCount: entry.duplicates.length };
  }
  const pend = characters.pendingCharacters
    ? (characters.pendingCharacters.get(key) || []) : [];
  if (pend.length) {
    return { status: 'pending', key, spec: traits, entry: null,
      name: characterDisplayName(pend[0].name),
      rawName: pend[0].name ?? null,
      owner: null,
      inscriptionId: pend[0].inscription.id,
      number: inscriptionNumberOf(pend[0].inscription),
      height: null, duplicateCount: 0, pendingCount: pend.length };
  }
  return { status: 'available', key, spec: traits, entry: null,
    name: characterDisplayName(null), rawName: null,
    owner: null, inscriptionId: null, number: null, height: null,
    duplicateCount: 0 };
}

/* One engine spec's status against a character registry —
 * the engine twin of katlasCharacterView. Same semantics:
 * first confirmed claim wins the engine + spec combination. */
export function katlasEngineCharacterView(characters, engine, spec) {
  const s = validateEngineSpec(engine, spec);
  if (s === null) return null;
  const key = engineSpecKey(engine, s);
  const entry = characters.get(key);
  if (entry) {
    return { status: 'claimed', key, engine, spec: s, entry,
      name: characterDisplayName(entry.name),
      rawName: entry.name ?? null,
      owner: liveOwnerOf(entry.canonical.inscription),
      inscriptionId: entry.canonical.inscription.id,
      number: inscriptionNumberOf(entry.canonical.inscription),
      height: entry.canonical.inscription.height ?? null,
      duplicateCount: entry.duplicates.length };
  }
  const pend = characters.pendingCharacters
    ? (characters.pendingCharacters.get(key) || []) : [];
  if (pend.length) {
    return { status: 'pending', key, engine, spec: s, entry: null,
      name: characterDisplayName(pend[0].name),
      rawName: pend[0].name ?? null,
      owner: null,
      inscriptionId: pend[0].inscription.id,
      number: inscriptionNumberOf(pend[0].inscription),
      height: null, duplicateCount: 0, pendingCount: pend.length };
  }
  return { status: 'available', key, engine, spec: s, entry: null,
    name: characterDisplayName(null), rawName: null,
    owner: null, inscriptionId: null, number: null, height: null,
    duplicateCount: 0 };
}

export function katlasOwnerPlots(registry, address, opts = {}) {
  const mine = [];
  for (const entry of registry.values()) {
    if (liveOwner(entry) === address) mine.push(entry.plot);
  }
  mine.sort((a, b) => a - b);
  return {
    address, plotCount: mine.length,
    plots: mine.slice(0, KATLAS_OWNER_CAP)
      .map((n) => katlasPlotView(registry, n, opts)),
    plotsTruncated: mine.length > KATLAS_OWNER_CAP,
  };
}
